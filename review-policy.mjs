import {createHash} from 'node:crypto';
import {build,env,id,iso,clean,must,by,evaluate} from './engine.mjs';
import {study,taskHash} from './study-engine.mjs';
import {worksheet} from './repair-engine.mjs';

export {taskHash};
export const lockName='review.lock.json';
export const verdict='READY FOR DECLARED SCOPE';
export const buildKey=b=>JSON.stringify(build(b));
export const environment=e=>JSON.parse(env(e)).map(([k,v])=>k+'='+v).join(', ');
export const label=b=>b.id+' @ '+b.sha256.slice(0,12);
export const required=(v,list)=>v&&typeof v==='object'&&!Array.isArray(v)&&
  Object.keys(v).every(k=>list.includes(k));
const unique=(rows,k)=>Array.isArray(rows)&&rows.length&&rows.every(r=>id(r?.[k]))&&new Set(rows.map(r=>r[k])).size===rows.length;
const ratio=n=>Number.isFinite(n)&&n>=0&&n<=1;
const file=x=>clean(x)&&/^[a-z0-9_.-]+(?:\/[a-z0-9_.-]+)*$/i.test(x)&&!x.split('/').some(s=>s==='.'||s==='..');
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?
  Object.fromEntries(Object.keys(x).sort(by).map(k=>[k,canonical(x[k])])):x;
export const digest=x=>createHash('sha256').update(JSON.stringify(canonical(x))).digest('hex');
export const gateHash=(g,b)=>digest({id:g.id,category:g.category,scenario:g.scenario,
  environment:g.environment,build:g.build??b,sources:[...g.sources].sort(by),notBefore:g.notBefore??null});
export const timeStart=(...times)=>times.filter(Boolean).sort((a,b)=>Date.parse(b)-Date.parse(a))[0];

function policyScope(bundle){
  must(required(bundle,['schema','release','scope','targets','artifacts','notBefore','assumptions','technical','studies','features','opinions'])&&
    bundle.schema===1&&clean(bundle.release)&&clean(bundle.scope)&&iso(bundle.notBefore),
    'Use bundle schema 1 with a named release, scope and UTC notBefore. Unknown options are not accepted.');
  must(unique(bundle.targets,'id')&&unique(bundle.artifacts,'id')&&bundle.targets.length===bundle.artifacts.length,
    'Provide one local artifact per distinct candidate ID.');
  const candidates=new Map(bundle.targets.map(b=>[buildKey(b),b]));
  must(new Set(bundle.targets.map(t=>t.sha256)).size===bundle.targets.length,'Candidate binaries must be distinct.');
  must(bundle.artifacts.every(a=>required(a,['id','file'])&&file(a.file)&&bundle.targets.some(t=>t.id===a.id)),'Invalid local candidate mapping.');
  must(Array.isArray(bundle.assumptions)&&(!bundle.assumptions.length||unique(bundle.assumptions,'id'))&&
    bundle.assumptions.every(a=>required(a,['id','owner','state','text'])&&clean(a.owner)&&clean(a.text)&&['confirmed','pending'].includes(a.state)),
    'Invalid owner assumptions.');
  const opinions=bundle.opinions??[];
  must(Array.isArray(opinions)&&opinions.every(o=>required(o,['author','text'])&&clean(o.author)&&clean(o.text)),'Invalid opinion.');
  const tech=bundle.technical;
  must(required(tech,['owner','plan','playwright','manual'])&&clean(tech.owner)&&file(tech.plan)&&
    [tech.playwright,tech.manual].every(a=>Array.isArray(a)&&a.every(file)),'Declare the mandatory technical plan, owner and evidence paths.');
  must(unique(bundle.studies,'id')&&unique(bundle.features,'id'),'Declare at least one named mandatory study and required feature/cohort.');
  return candidates;
}

function validateTech(plan,candidates){
  must(required(plan,['schema','release','build','gates'])&&candidates.has(buildKey(plan.build)),
    'Technical plan must use a declared candidate.');
  evaluate(plan,[]);
  const covered=new Set();
  for(const g of plan.gates){
    must(required(g,['id','category','scenario','priority','environment','sources','build','notBefore','required','next'])&&g.required===true&&
      (g.next===undefined||clean(g.next)),'Each technical check must say required: true. Remove unknown or optional flags.');
    const key=buildKey(g.build??plan.build);
    must(candidates.has(key),'Technical gate uses a different build.');
    must(!g.sources.includes('playwright')||g.environment.kind==='browser','Playwright cannot provide native or physical-device evidence.');
    covered.add(key+'|'+env(g.environment));
  }
  return covered;
}

function checkTaskShape(plan){
  must(plan.tasks.every(t=>required(t,['id','task','success','steps'])&&t.steps.every(s=>required(s,['id','action']))),'Unexpected task/step fields.');
}

function validateRepair(p,a,task,bundle,read){
  if(p?.mode==='not-in-scope'){
    must(required(p,['mode','assumption'])&&bundle.assumptions.some(x=>x.id===p.assumption&&x.state==='confirmed'),
      'A single-build review needs a named, confirmed assumption for the repair exclusion.');
    return null;
  }
  must(required(p,['mode','plan','pairs','beforeArtifact','minPairs','minImprovedRate','maxWorseRate'])&&p.mode==='required'&&
    file(p.plan)&&file(p.pairs)&&file(p.beforeArtifact)&&Number.isSafeInteger(p.minPairs)&&p.minPairs>=4&&
    ratio(p.minImprovedRate)&&p.minImprovedRate>0&&ratio(p.maxWorseRate),
    'Specify a required repair with a baseline file, evidence, at least 4 pairs and explicit improvement/regression thresholds.');
  const plan=read(p.plan);
  must(required(plan,['schema','release','before','after','environment','tasks','notBefore'])&&buildKey(plan.after)===buildKey(a.build)&&
    env(plan.environment)===env(a.environment),'Repair candidate and environment must match the feature study.');
  worksheet(plan);
  checkTaskShape(plan);
  must(plan.tasks.some(t=>t.id===task.id&&taskHash(t)===taskHash(task)),'Repair and study must use the same goal, success criterion and step list.');
  return plan;
}

// Coverage is frozen separately from observations. Changing even one declared cohort
// invalidates the lock. This is accidental-drift protection, not a signed audit log.
export function compile(bundle,read){
  const candidates=policyScope(bundle);
  const tech=read(bundle.technical.plan);
  const covered=validateTech(tech,candidates);
  const studies=new Map(),repairs=new Map(),used=new Set(),listed=new Set();
  for(const a of bundle.studies){
    must(required(a,['id','owner','plan','trials'])&&clean(a.owner)&&file(a.plan)&&file(a.trials),'Invalid study declaration.');
    const plan=read(a.plan);
    must(required(plan,['schema','release','build','environment','notBefore','tasks'])&&candidates.has(buildKey(plan.build)),
      'Study is not for a declared candidate.');
    study(plan,{schema:1,trials:[]});
    checkTaskShape(plan);
    const key=buildKey(plan.build);
    must(covered.has(key+'|'+env(plan.environment)),
      'No mandatory technical check matches the exact candidate and environment for study '+a.id+'.');
    used.add(key);
    studies.set(a.id,plan);
  }
  must(used.size===candidates.size,'Every candidate needs a study and a mandatory check for the same environment.');
  for(const f of bundle.features){
    must(required(f,['id','study','task','age','experience','priority','owner','required','minObserved','minUnaidedRate',
      'minUnderstoodRate','maxAbandonedRate','repair'])&&f.required===true&&clean(f.owner)&&[1,2,3].includes(f.priority),
      'Each feature needs a priority, an owner and required: true. Unknown or optional flags are not allowed.');
    const a=studies.get(f.study),task=a?.tasks.find(t=>t.id===f.task);
    must(task&&['18-24','25-39','40-59','60+','unknown'].includes(f.age)&&
      (f.experience===undefined||['first-time','occasional','regular','unknown'].includes(f.experience)),'Invalid feature task, self-reported adult age band or experience group.');
    must(Number.isSafeInteger(f.minObserved)&&f.minObserved>=3&&ratio(f.minUnaidedRate)&&f.minUnaidedRate>0&&
      ratio(f.maxAbandonedRate)&&ratio(f.minUnderstoodRate)&&f.minUnderstoodRate>0,
      'Set a sample floor of at least 3 and explicit unaided, abandonment and demonstrated understanding thresholds.');
    listed.add(f.study+'/'+f.task);
    const repair=validateRepair(f.repair,a,task,bundle,read);
    if(repair)repairs.set(f.id,repair);
  }
  for(const [s,p] of studies)for(const t of p.tasks)must(listed.has(s+'/'+t.id),'Missing required cohort for '+s+'/'+t.id+'.');
  const {opinions,...policy}=bundle;
  const lock={schema:1,policyHash:digest([policy,tech,[...studies],[...repairs]]),
    gates:Object.fromEntries(tech.gates.map(g=>[g.id,gateHash(g,tech.build)])),
    tasks:Object.fromEntries([...studies].map(([k,s])=>[k,Object.fromEntries(s.tasks.map(t=>[t.id,taskHash(t)]))]))};
  return {lock,tech,studies,repairs};
}

export function checkBytes(bundle,plans,hashFile){
  must(typeof hashFile==='function','Candidate bytes are required. Supply the local build file.');
  for(const t of bundle.targets){
    const ref=bundle.artifacts.find(x=>x.id===t.id).file;
    must(hashFile(ref)===t.sha256,'Local candidate hash mismatch: '+t.id+'. Do not reuse earlier results.');
  }
  for(const f of bundle.features){
    const p=plans.repairs.get(f.id);
    if(p)must(hashFile(f.repair.beforeArtifact)===p.before.sha256,'Baseline hash mismatch for '+f.id+'.');
  }
}
