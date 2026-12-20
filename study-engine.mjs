import {createHash} from 'node:crypto';
import {build,env,iso,clean,id,must,md,by} from './engine.mjs';

export function taskHash(t){
  return createHash('sha256').update(JSON.stringify([t.id,t.task,t.success,t.steps.map(s=>[s.id,s.action])])).digest('hex');
}
const ages=['18-24','25-39','40-59','60+','unknown'];
const experience=['first-time','occasional','regular','unknown'];
const outcomes=['unaided','help','abandoned','unreached'];
const answers={
  comprehension:['understood','misconception','not-asked'],
  usefulness:['useful','not-useful','unclear','not-asked'],
  returnIntent:['would-return','would-not-return','unsure','not-asked']
};
const categories={
  comprehension:'Comprehension (demonstrated)',usefulness:'Usefulness (self-reported)',
  returnIntent:'Return intent (self-reported, not retention)'
};
const shape=(o,fields)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>fields.includes(k));

export function study(plan,data){
  must(plan?.schema===1&&clean(plan.release)&&Array.isArray(plan.tasks)&&plan.tasks.length,'Invalid study');
  const target=JSON.stringify(build(plan.build)),environment=env(plan.environment);
  if(plan.notBefore!==undefined)must(iso(plan.notBefore),'Invalid study notBefore timestamp');
  const tasks=new Map();
  for(const t of plan.tasks){
    must(id(t.id)&&!tasks.has(t.id)&&clean(t.task)&&clean(t.success)&&Array.isArray(t.steps)&&t.steps.length,'Invalid/duplicate task');
    must(t.steps.every(s=>id(s.id)&&clean(s.action))&&new Set(t.steps.map(s=>s.id)).size===t.steps.length,'Invalid/duplicate step');
    tasks.set(t.id,t);
  }
  must(data?.schema===1&&Array.isArray(data.trials),'Invalid trial file');
  const excluded={};
  const count=why=>excluded[why]=(excluded[why]??0)+1;
  const collisions=new Map(),references=new Map();
  for(const r of data.trials)if(r?.source==='observed'&&r.consent===true&&id(r.id)){
    collisions.set(r.id,(collisions.get(r.id)??0)+1);
    if(id(r.reference))references.set(r.reference,(references.get(r.reference)??0)+1);
  }
  const rows=[];
  for(const r of data.trials){
    if(r?.source==='synthetic'||r?.source==='ai'){count(r.source+' only');continue;}
    if(r?.source!=='observed'){count('invalid or missing source');continue;}
    if(r.consent!==true){count('no consent');continue;}
    if(r.adult!==true){count('adult status not confirmed');continue;}
    if(collisions.get(r.id)>1){count('duplicate ID');continue;}
    try{
      must(shape(r,['id','source','adult','protocolHash','consent','task','age','experience','observedAt','reference','build','environment','steps','comprehension','usefulness','returnIntent'])&&
        id(r.id)&&iso(r.observedAt)&&id(r.reference)&&tasks.has(r.task),'incomplete identity or reference');
      must(references.get(r.reference)===1,'duplicate evidence reference');
      if(plan.requireProtocol||r.protocolHash!==undefined)must(r.protocolHash===taskHash(tasks.get(r.task)),'different or missing task protocol');
      if(JSON.stringify(build(r.build))!==target){count('different build');continue;}
      if(env(r.environment)!==environment){count('different environment');continue;}
      if((plan.notBefore&&Date.parse(r.observedAt)<Date.parse(plan.notBefore))||(plan.through&&Date.parse(r.observedAt)>Date.parse(plan.through))){count('outside study window');continue;}
      const t=tasks.get(r.task);
      const cohort=r.age??'unknown',prior=r.experience??'unknown';
      must(ages.includes(cohort)&&experience.includes(prior),'unrecognized cohort');
      must(Object.entries(answers).every(([k,vals])=>vals.includes(r[k]??'not-asked')),'invalid optional response');
      must(Array.isArray(r.steps)&&t.steps.length===r.steps.length,'incomplete step record');
      let stopped=false,help=false;
      const friction=[];
      r.steps.forEach((s,i)=>{
        must(shape(s,['id','outcome','note'])&&s.id===t.steps[i].id&&outcomes.includes(s.outcome),'invalid step order or outcome');
        must(stopped===(s.outcome==='unreached'),'incomplete or contradictory step record');
        if(s.outcome==='abandoned')stopped=true;
        if(s.outcome==='help')help=true;
        if(s.note!==undefined){must(!['unreached'].includes(s.outcome)&&clean(s.note),'invalid observation note');friction.push({step:s.id,note:s.note});}
      });
      rows.push({id:r.id,task:r.task,cohort,prior,outcome:stopped?'abandoned':help?'help':'unaided',
        reference:r.reference,friction,steps:r.steps.map(({id,outcome})=>({id,outcome})),...Object.fromEntries(Object.keys(answers).map(k=>[k,r[k]??'not-asked']))});
    }catch(e){count(e.message);}
  }
  rows.sort((a,b)=>by(a.id,b.id));
  const related=new Set(rows.flatMap(r=>r.friction.map(s=>r.id+'/'+s.step)));
  function proposal(h){
    must(id(h.id)&&clean(h.text)&&Array.isArray(h.basis)&&h.basis.every(clean),'Invalid hypothesis');
    return {id:h.id,text:h.text,basis:[...new Set(h.basis.filter(k=>related.has(k)))].sort(by),missing:h.basis.some(k=>!related.has(k))};
  }
  const hypotheses=(data.hypotheses??[]).map(proposal).sort((a,b)=>by(a.id,b.id));
  return {release:plan.release,build:plan.build,environment:Object.fromEntries(JSON.parse(environment)),
    tasks:[...tasks.values()],rows,excluded,hypotheses};
}

function summary(rows,k,labels){return labels.map(v=>v+' '+rows.filter(r=>r[k]===v).length+'/'+rows.length).join(' · ');}
export function studyMarkdown(result){
  const lines=['# '+md(result.release)+' / Feature usability evidence','',
    'Counts describe these trials only. No ranking, age inference, or population/retention claim.',
    'Unknown age is its own cohort. Only consenting adults with matching observed trials count. Do not publish trial notes or evidence references without permission.','',
    '- Included observation records: '+result.rows.length,
    '- Build: '+md(result.build.id)+' · '+result.build.commit+' · SHA-256 '+result.build.sha256,
    '- Target: '+Object.entries(result.environment).map(([k,v])=>md(k)+'='+md(v)).join(', '),
    ...(Object.entries(result.excluded).sort(([a],[b])=>by(a,b)).map(([k,v])=>'- Excluded: '+md(k)+' ('+v+')')),''];
  for(const t of result.tasks){
    const set=result.rows.filter(r=>r.task===t.id);
    lines.push('## '+md(t.id)+' (observed n='+set.length+')','','- Task: '+md(t.task),'- Success: '+md(t.success),'');
    lines.push('### Outcome by age band','');
    for(const a of ages){
      const rows=set.filter(r=>r.cohort===a);
      lines.push('- '+a+': '+(rows.length?summary(rows,'outcome',['unaided','help','abandoned']):'n=0 · UNVERIFIED'));
      for(const p of experience){
        const local=rows.filter(r=>r.prior===p);
        if(local.length)lines.push('  - Experience '+p+': '+summary(local,'outcome',['unaided','help','abandoned']));
      }
      if(rows.length)for(const [k,labels] of Object.entries(answers))lines.push('  - '+categories[k]+': '+summary(rows,k,labels));
    }
    lines.push('','### Observed friction by step','');
    for(const s of t.steps){
      lines.push('- '+md(s.id)+': '+md(s.action));
      const notices=set.flatMap(r=>r.friction.filter(f=>f.step===s.id).map(f=>({r,f})));
      if(!notices.length)lines.push('  - No friction note recorded; this does not establish ease of use.');
      for(const {r,f} of notices)lines.push('  - '+md(r.id+'/'+s.id)+' ('+r.cohort+', '+r.prior+'): '+md(f.note)+' · '+md(r.reference));
    }
    lines.push('');
  }
  lines.push('## Proposed changes / hypotheses (not verified findings)','');
  for(const h of result.hypotheses)lines.push('- '+md(h.id)+': '+md(h.text)+
    (h.basis.length?' · Observations to retest: '+h.basis.map(md).join(', '):' · No matching observed evidence')+
    (h.missing?' (unverified basis reference omitted)':''));
  if(!result.hypotheses.length)lines.push('- None entered.');
  return lines.join('\n')+'\n';
}
