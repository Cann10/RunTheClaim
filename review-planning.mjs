import {by,clean,id,md,must} from './engine.mjs';
import {environment,required} from './review-policy.mjs';

const kinds=['technical','feature','repair'];
const ages=['18-24','25-39','40-59','60+','unknown'];
const experience=['first-time','occasional','regular','unknown'];
function summary(release,scope,checks,reason){
  return {
    mode:'planning',
    status:'HOLD',
    release,
    scope,
    targets:[],
    items:[],
    reason,
    evidenceEvaluated:false,
    checks:[...checks].sort((a,b)=>a.priority-b.priority||
      kinds.indexOf(a.kind)-kinds.indexOf(b.kind)||by(a.id,b.id))
  };
}

export function planningManifest(bundle){
  must(required(bundle,['schema','mode','release','scope','checks'])&&bundle.schema===1&&bundle.mode==='planning'&&
    clean(bundle.release)&&clean(bundle.scope)&&Array.isArray(bundle.checks)&&bundle.checks.length>0,
    'Invalid planning bundle. Use the planning schema; evidence and artifact fields are not allowed.');
  const ids=new Set();
  for(const c of bundle.checks){
    const base=['id','kind','required','priority','owner','what','target'];
    const cohort=['age','experience',c?.kind==='repair'?'minPairs':'minObserved'];
    must(required(c,c?.kind==='technical'?base:[...base,...cohort])&&id(c.id)&&!ids.has(c.id)&&
      kinds.includes(c.kind)&&c.required===true&&[1,2,3].includes(c.priority)&&clean(c.owner)&&clean(c.what)&&clean(c.target),
      'Every planning check needs a unique ID, required: true, priority, owner, description and intended environment.');
    if(c.kind!=='technical'){
      const n=c.kind==='feature'?c.minObserved:c.minPairs;
      must(ages.includes(c.age)&&(c.experience===undefined||experience.includes(c.experience))&&
        Number.isSafeInteger(n)&&n>=(c.kind==='feature'?3:4),'A planned human check needs an adult cohort and a valid sample floor.');
    }
    ids.add(c.id);
  }
  return summary(bundle.release,bundle.scope,bundle.checks,'No exact candidate file and identity have been fixed.');
}

// Called only after the ordinary bundle and its lock match, but the bytes cannot
// be verified. No report, trial file, or pair has been opened at this point.
export function planningFromReview(bundle,plans,reason){
  const checks=plans.tech.gates.map(g=>({
    id:g.id,kind:'technical',required:true,priority:g.priority,owner:bundle.technical.owner,
    what:g.scenario,target:(g.build??plans.tech.build).id+' · '+environment(g.environment)
  }));
  for(const f of bundle.features){
    const s=plans.studies.get(f.study),task=s.tasks.find(x=>x.id===f.task);
    const shared={id:f.id,required:true,priority:f.priority,owner:f.owner,target:s.build.id+' · '+environment(s.environment),
      age:f.age,experience:f.experience};
    checks.push({...shared,kind:'feature',what:task.task+' Success: '+task.success,minObserved:f.minObserved});
    if(plans.repairs.has(f.id)){
      checks.push({...shared,kind:'repair',what:'Repeat the same task before and after, in both orders: '+task.task,minPairs:f.repair.minPairs});
    }
  }
  return summary(bundle.release,bundle.scope,checks,reason);
}

export function planningMarkdown(r){
  const lines=['# '+md(r.release)+' / HOLD','','**Planning only. No evidence evaluated.**',
    '- Target: '+md(r.reason),
    '- Next: fix the candidate file, build ID, source commit and SHA-256, then verify the checks below on the stated environments.',
    '- Owner description (not verified): '+md(r.scope),'',
    '## Evidence required after the candidate is fixed',''];
  for(const c of r.checks){
    lines.push('### P'+c.priority+' · '+c.kind+' · '+md(c.id),'',md(c.what),
      '- Owner / intended environment: '+md(c.owner)+' / '+md(c.target));
    if(c.kind!=='technical')lines.push('- Consenting adults: '+md(c.age)+(c.experience?' · '+md(c.experience):'')+
      ' · minimum '+(c.kind==='feature'?c.minObserved+' observations':c.minPairs+' matched pairs, with both orders'));
    lines.push('');
  }
  lines.push('An older result or a planned check does not verify this release.','');
  return lines.join('\n');
}
