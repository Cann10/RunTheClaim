import {build,env,id,clean,must,md,by,iso} from './engine.mjs';
import {study,taskHash as protocol} from './study-engine.mjs';

const orderKeys=['before-first','after-first'];
const cohorts=['18-24','25-39','40-59','60+','unknown'];
const ladder=['abandoned','help','unaided'];
const fields=['id','task','order','before','after'];
const shape=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k));

function setup(plan){
  must(plan?.schema===1&&clean(plan.release),'Invalid repair plan');
  const before=build(plan.before),after=build(plan.after);
  must(before[2]!==after[2],'Before and after must identify different artifacts');
  study({...plan,build:plan.after},{schema:1,trials:[]}); // validates tasks, environment and window
}
export function worksheet(plan){
  setup(plan);
  const rows=['# '+md(plan.release)+' / Observer worksheet','','Verify adult status and consent. Give each consenting adult the same goal and starting state on both builds. Agree how and when to offer help before testing. Alternate the order in advance when practical. Reset app state between runs. Use a different arbitrary pair ID for each person and task; store the link privately if needed. No names or contact details.','',
    'Builds: '+md(plan.before.id)+' / '+md(plan.after.id),'',
    'Environment: '+Object.entries(JSON.parse(env(plan.environment)).reduce((a,[k,v])=>({...a,[k]:v}),{})).map(([k,v])=>md(k)+'='+md(v)).join(', '),''];
  for(const t of plan.tasks)rows.push('## '+md(t.id),'','Task: '+md(t.task),'','Success: '+md(t.success),'',
    'Protocol identifier to record **during** each run: `'+protocol(t)+'`','',
    '- Pair ID / chosen order / optional age band and prior experience:',
    '- For each build: observe time in UTC and record an anonymous evidence reference:',
    ...t.steps.map(s=>'- '+md(s.id)+': '+md(s.action)+' | Before outcome/evidence: ___ | After outcome/evidence: ___'),
    '- Optional: What did they think happened? Did they say it was useful? Would they try it again?','');
  return rows.join('\n');
}
export function compare(plan,data){
  setup(plan);
  must(data?.schema===1&&Array.isArray(data.pairs),'Invalid repair pairs');
  const task=new Map(plan.tasks.map(t=>[t.id,t]));
  const collisions=new Map(),references=new Map();
  const excluded={};
  const count=message=>excluded[message]=(excluded[message]??0)+1;
  for(const p of data.pairs)if(id(p?.id)){
    collisions.set(p.id,(collisions.get(p.id)??0)+1);
    for(const x of [p.before,p.after])if(id(x?.reference))references.set(x.reference,(references.get(x.reference)??0)+1);
  }
  const matched=[];
  for(const p of data.pairs){
    try{
      must(shape(p,fields)&&id(p.id)&&task.has(p.task)&&orderKeys.includes(p.order),'invalid pair identity or order');
      must(collisions.get(p.id)===1,'duplicate pair ID');
      must(p.before&&p.after,'missing before or after');
      const t=task.get(p.task);
      const both=[];
      for(const side of ['before','after']){
        const {protocolHash,...trial}=p[side];
        must(protocolHash===protocol(t),'different or missing task/success protocol');
        must(trial.source==='observed'&&trial.consent===true,'not consented real observations on both sides');
        must(references.get(trial.reference)===1,'duplicate or missing observation reference');
        must(!Object.hasOwn(trial,'id')&&!Object.hasOwn(trial,'task'),'identity belongs on the pair, not individual trials');
        const validated=study({...plan,build:plan[side],requireProtocol:false},{schema:1,trials:[{...trial,id:p.id,task:p.task}]});
        must(validated.rows.length===1,'invalid '+side+': '+(Object.keys(validated.excluded)[0]??'missing observation'));
        both.push(validated.rows[0]);
      }
      const [a,b]=both;
      must(a.cohort===b.cohort&&a.prior===b.prior,'cohort or prior experience changed; no imputation');
      const before=Date.parse(p.before.observedAt),after=Date.parse(p.after.observedAt);
      must(iso(p.before.observedAt)&&iso(p.after.observedAt)&&(p.order==='before-first'?before<after:after<before),'recorded timestamps do not confirm the stated order');
      const delta=ladder.indexOf(b.outcome)-ladder.indexOf(a.outcome);
      matched.push({id:p.id,task:p.task,order:p.order,age:a.cohort,prior:a.prior,
        direction:delta>0?'improved':delta<0?'worse':'same',before:a,after:b});
    }catch(e){count(e.message);}
  }
  return {release:plan.release,beforeId:plan.before.id,afterId:plan.after.id,tasks:plan.tasks.map(t=>t.id),
    matched:matched.sort((a,b)=>by(a.id,b.id)),excluded};
}
const split=rows=>rows.length===0?'n=0 · UNVERIFIED':(['improved','worse','same'].map(k=>k+' '+rows.filter(r=>r.direction===k).length+'/'+rows.length).join(' · '));
export function repairMarkdown(r){
  const lines=['# '+md(r.release)+' / Repair verification','', 'Before: '+md(r.beforeId)+' · After: '+md(r.afterId),'',
    'Counts are matched task records, not a unique-person total. Improvement means a movement on this task’s outcome ladder (abandoned < help < unaided), not an opinion score or evidence of causality/retention. Repeating a task may teach it. Do not share small-cell data.','',
    '- Matched pairs: '+r.matched.length,
    ...Object.entries(r.excluded).sort(([a],[b])=>by(a,b)).map(([why,n])=>'- Excluded: '+md(why)+' ('+n+')'),''];
  for(const t of r.tasks){
    const rows=r.matched.filter(p=>p.task===t);
    lines.push('## '+md(t), '', '- Overall: '+split(rows));
    for(const age of cohorts)lines.push('- Age '+age+': '+split(rows.filter(p=>p.age===age)));
    for(const order of orderKeys)lines.push('- Order '+order+': '+split(rows.filter(p=>p.order===order)));
    if(!orderKeys.every(o=>rows.some(x=>x.order===o)))lines.push('- At least one order has no observations. Do not read outcome differences as the effect of this repair.');
    for(const p of rows){
      lines.push('- Pair '+md(p.id)+' ('+p.age+', '+p.prior+', '+p.order+'): '+p.before.outcome+' → '+p.after.outcome+
        ' · evidence '+md(p.before.reference)+' → '+md(p.after.reference));
      for(const [side,leg] of [['before',p.before],['after',p.after]])
        for(const f of leg.friction)lines.push('  - '+side+' / '+md(f.step)+': '+md(f.note));
    }
    lines.push('');
  }
  return lines.join('\n');
}
