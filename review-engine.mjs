import {by,clean,evaluate,id,md,must,normalized,playwright} from './engine.mjs';
import {study} from './study-engine.mjs';
import {compare} from './repair-engine.mjs';
import {planningManifest,planningFromReview,planningMarkdown} from './review-planning.mjs';
import {checkBytes,compile,digest,environment,label,lockName,required,timeStart,verdict} from './review-policy.mjs';

export {taskHash} from './study-engine.mjs';
export {compile} from './review-policy.mjs';

const blocked=i=>i.status==='FAIL'||i.status==='UNVERIFIED';
const rank={FAIL:0,UNVERIFIED:1,VERIFIED:2,DECLARED:3,EXCLUDED:4};
const short=e=>clean(e?.message)?e.message:'Invalid or missing review input.';
const summarize=x=>Object.entries(x).map(([k,n])=>k+' ('+n+')').join('; ');
const target=(b,env)=>({build:b,environment:environment(env)});
const counts=(n,total)=>total?n+'/'+total:'not observed';
const describe=(a,n)=>n===1?'1 '+a:n+' '+a+'s';

function addTechnical(bundle,plans,read,through,add){
  const a=bundle.technical,records=[];
  for(const [refs,adapter] of [[a.playwright,playwright],[a.manual,normalized]]){
    for(const path of refs){
      try{
        const file=read(path);
        if(adapter===playwright){
          const p=file?.config?.metadata?.releaseEvidence;
          must(required(p,['build','environment','project','source','protocols'])&&p.source==='playwright','Missing or inconsistent Playwright origin.');
        }else must(required(file,['schema','records']),'Unsupported manual evidence fields.');
        const batch=adapter(file,path);
        for(const r of batch){
          if(r.kind==='ai')continue;
          must(r.source===(r.kind==='playwright'?'playwright':'observed'),'A non-AI check requires an explicit observed or Playwright source.');
          must(id(r.gate)&&Object.hasOwn(plans.lock.gates,r.gate)&&plans.lock.gates[r.gate]===r.protocolHash,'Unmapped or stale technical check definition.');
          must(Date.parse(r.observedAt)<=Date.parse(through),'Observation is in the future.');
          if(r.kind!=='playwright')must(id(r.reference),'Use an anonymous manual evidence reference, not a path or contact detail.');
        }
        records.push(...batch);
      }catch(e){
        add('technical-input','Technical','UNVERIFIED',1,a.owner,short(e),'Check the named report and record the original run against the frozen gate.',[path]);
      }
    }
  }
  const plan={...plans.tech,gates:plans.tech.gates.map(g=>({...g,notBefore:timeStart(g.notBefore,bundle.notBefore)}))};
  const result=evaluate(plan,records);
  if(result.unknownGateIds.length)add('unmapped','Technical','UNVERIFIED',1,a.owner,'Unmapped gate IDs in the supplied reports.',
    'Use a report for this release or review the missing requirements.');
  for(const g of result.gates){
    const status=g.status==='PASS'?'VERIFIED':g.status;
    const action=status==='VERIFIED'?'No open check for this scenario.':(status==='FAIL'?plan.gates.find(rule=>rule.id===g.id).next:undefined)??
      ((status==='FAIL'?'Reproduce, fix and rerun: ':'Collect or reconcile evidence: ')+g.scenario);
    const priority=g.status==='FAIL'&&g.category==='save'?1:g.priority;
    add(g.id,'Technical / '+g.category,status,priority,a.owner,g.scenario+' Finding: '+g.reason+'.',
      action,g.evidence.map(e=>e.reason?'Not counted: '+e.reason+' · '+e.reference:
        e.source+' '+e.status+' · '+e.reference+' · '+e.observedAt),target(g.build,g.environment));
  }
}

function addStudies(bundle,plans,read,through,add,limits){
  const data=new Map();
  for(const s of bundle.studies){
    const plan=plans.studies.get(s.id);
    try{
      const input=read(s.trials);
      must(required(input,['schema','trials','hypotheses']),'Unknown trial-file fields.');
      const out=study({...plan,notBefore:timeStart(plan.notBefore,bundle.notBefore),through,requireProtocol:true},input);
      const excluded=Object.fromEntries(Object.entries(out.excluded).filter(([k])=>!['no consent','synthetic only','ai only'].includes(k)));
      if(Object.keys(excluded).length)add(s.id,'Observation inputs','UNVERIFIED',1,s.owner,summarize(excluded),
        'Recheck unusable records on the exact target. Do not relabel old sessions.',[s.trials]);
      if(Object.keys(out.excluded).length)limits.push(s.id+' excluded: '+summarize(out.excluded)+'.');
      data.set(s.id,out);
    }catch(e){
      add(s.id,'Observation inputs','UNVERIFIED',1,s.owner,short(e),'Supply this study’s private observation file.',[s.trials]);
    }
  }
  return data;
}

function inspectSteps(task,rows){
  return task.steps.map((s,i)=>{
    const count=state=>rows.filter(r=>r.steps[i].outcome===state).length;
    const help=count('help'),abandoned=count('abandoned'),reached=rows.length-count('unreached');
    const notes=rows.filter(r=>r.friction.some(n=>n.step===s.id)).length;
    const text=s.id+' · '+s.action+' — reached '+reached+', help '+help+', abandoned '+abandoned+', notes '+notes;
    return {id:s.id,action:s.action,help,abandoned,notes,text};
  }).filter(x=>x.help+x.abandoned+x.notes>0)
    .sort((a,b)=>b.abandoned-a.abandoned||b.help-a.help||b.notes-a.notes);
}
function featureResult(f,a,task,rows,add){
  const n=rows.length,how=(k,v)=>rows.filter(x=>x[k]===v).length;
  const unaided=how('outcome','unaided'),abandoned=how('outcome','abandoned'),answered=n-how('comprehension','not-asked');
  const understood=how('comprehension','understood'),useful=n-how('usefulness','not-asked');
  const status=n<f.minObserved||answered!==n?'UNVERIFIED':
    unaided/n<f.minUnaidedRate||abandoned/n>f.maxAbandonedRate||understood/n<f.minUnderstoodRate?'FAIL':'VERIFIED';
  const title='Feature / '+f.age+(f.experience?' / '+f.experience:' / all experience levels');
  const scope=task.id+' · '+f.age+(f.experience?' · '+f.experience:'');
  const summary=task.task+' Success: '+task.success+' '+n+' observed (minimum '+f.minObserved+'); unaided '+counts(unaided,n)+
    ' (min '+f.minUnaidedRate+'); abandoned '+counts(abandoned,n)+' (max '+f.maxAbandonedRate+'); demonstrated understanding '+
    counts(understood,answered)+' (min '+f.minUnderstoodRate+', not asked '+(n-answered)+').';
  const details=inspectSteps(task,rows),friction=details[0];
  const next=n<f.minObserved?'Observe at least '+describe('more consenting adult',f.minObserved-n)+' for '+scope+'.':
    answered!==n?'Check demonstrated understanding for '+scope+'; do not assume an unasked answer.':
    status==='VERIFIED'?'No open threshold for '+scope+'.':friction?
    'Retest '+scope+' at '+friction.id+': '+friction.action:'Retest '+scope+' using the same success criterion; ask participants to show what happened.';
  const insights=details.map(x=>x.text);
  if(n)insights.push('Self-reported usefulness (not a gate): useful '+counts(how('usefulness','useful'),useful)+
    ', not useful '+how('usefulness','not-useful')+', unclear '+how('usefulness','unclear')+', not asked '+(n-useful)+'.');
  add(f.id,title,status,f.priority,f.owner,summary,next,rows.map(x=>x.id+' @ '+x.reference),target(a.build,a.environment),insights);
}

function repairResult(bundle,f,a,plan,studyData,cohort,read,through,add){
  const p=f.repair;
  if(!plan){
    add(f.id,'Repair scope','EXCLUDED',f.priority,f.owner,'Single-build only: '+p.assumption+'.','No improvement claim.',[],target(a.build,a.environment));
    return;
  }
  try{
    const input=read(p.pairs);
    must(required(input,['schema','pairs'])&&input.schema===1&&Array.isArray(input.pairs),'Invalid pair file.');
    const data=compare({...plan,notBefore:timeStart(bundle.notBefore,a.notBefore,plan.notBefore),through},input);
    const seen=new Set(studyData.rows.map(r=>r.reference));
    const reused=data.matched.some(x=>seen.has(x.after.reference)||seen.has(x.before.reference));
    const pairs=data.matched.filter(cohort);
    const n=pairs.length,improved=pairs.filter(x=>x.direction==='improved').length,worse=pairs.filter(x=>x.direction==='worse').length;
    const first=pairs.filter(x=>x.order==='before-first').length;
    const issues=Object.keys(data.excluded).length>0||reused;
    const status=issues||!first||first===n||n<p.minPairs?'UNVERIFIED':
      improved/n<p.minImprovedRate||worse/n>p.maxWorseRate?'FAIL':'VERIFIED';
    const reason='Before '+label(plan.before)+': '+n+' matched (minimum '+p.minPairs+'); improved '+counts(improved,n)+
      ' (min '+p.minImprovedRate+'); worse '+counts(worse,n)+' (max '+p.maxWorseRate+'); same '+(n-improved-worse)+
      '; before first '+first+'; after first '+(n-first)+'.'+
      (reused?' Separate trial and pair evidence references required.':'')+
      (Object.keys(data.excluded).length?' Excluded: '+summarize(data.excluded)+'.':'');
    const next=status==='VERIFIED'?'Observed threshold met, not a causal claim.':status==='FAIL'?
      'Review worse or unchanged pairs for '+f.task+' and retest the change.':
      'Verify '+f.task+' with separate, eligible pairs from both orders in '+f.age+'; resolve any excluded rows first.';
    add(f.id,'Repair / '+f.age+(f.experience?' / '+f.experience:''),status,f.priority,f.owner,reason,next,
      pairs.map(x=>x.id+' · '+x.direction+' · '+x.before.reference+' → '+x.after.reference),target(a.build,a.environment));
  }catch(e){add(f.id,'Repair','UNVERIFIED',f.priority,f.owner,short(e),'Provide both observations with the unchanged task on the declared devices.',[p.pairs]);}
}

export function review(bundle,read,hashFile){
  const items=[],limits=[],coverage=[],cautions=[];
  const add=(id,group,status,priority,owner,reason,next,refs=[],target=null,insights=[])=>{
    items.push({id,group,status,priority,owner,reason,next,refs,target,insights});
  };
  const through=new Date().toISOString();
  let plans;
  try{
    if(bundle?.mode==='planning')return planningManifest(bundle);
    plans=compile(bundle,read);
    must(Date.parse(bundle.notBefore)<=Date.parse(through),'The review window has not started.');
    must(digest(read(lockName))===digest(plans.lock),'The frozen scope does not match. Restore the original requirements or plan a new review.');
  }catch(e){
    add('scope','Scope / artifact','UNVERIFIED',1,'Release owner',short(e),
      'Check the scope, local candidate and review.lock.json before using any result.');
    return {status:'HOLD',release:clean(bundle?.release)?bundle.release:'Review',scope:'Not established.',items,targets:[],limits:['No case evaluated.'],opinions:[]};
  }
  try{
    checkBytes(bundle,plans,hashFile);
  }catch(e){
    return planningFromReview(bundle,plans,short(e));
  }
  addTechnical(bundle,plans,read,through,add);
  const data=addStudies(bundle,plans,read,through,add,limits);
  for(const f of bundle.features){
    const a=plans.studies.get(f.study),out=data.get(f.study);
    coverage.push({study:f.study,task:f.task,age:f.age,experience:f.experience??'all',candidate:a.build.id,environment:environment(a.environment)});
    if(!out)continue;
    const matches=r=>r.task===f.task&&(r.cohort??r.age)===f.age&&(f.experience===undefined||r.prior===f.experience);
    const task=a.tasks.find(t=>t.id===f.task);
    const rows=out.rows.filter(matches);
    const value=rows.filter(r=>r.usefulness!=='not-asked');
    const negative=value.filter(r=>r.usefulness==='not-useful').length;
    const uncertain=value.filter(r=>r.usefulness==='unclear').length;
    if(negative||uncertain)cautions.push(f.id+': '+negative+'/'+value.length+' respondents said “not useful”; '+uncertain+
      ' were unsure. Self-report, not a gate. Check whether the feature solves the right problem.');
    if(rows.length&&!value.length)cautions.push(f.id+': usefulness was not asked. Finishing the task does not prove its value.');
    featureResult(f,a,task,rows,add);
    repairResult(bundle,f,a,plans.repairs.get(f.id),out,matches,read,through,add);
  }
  for(const a of bundle.assumptions)add(a.id,'Assumption',a.state==='confirmed'?'DECLARED':'UNVERIFIED',1,a.owner,
    a.text,a.state==='confirmed'?'Owner statement, not test evidence.':'Confirm this requirement or limitation with the release owner.');
  const titles={behavior:'user-facing regression',spec:'functional rules',save:'saved data and upgrades',ux:'interaction and accessibility',performance:'performance'};
  const absent=Object.entries(titles).filter(([k])=>!plans.tech.gates.some(g=>g.category===k)).map(([,t])=>t);
  if(absent.length)limits.push('No technical gate declared for: '+absent.join(', ')+'.');
  if(!plans.tech.gates.some(g=>g.environment.kind==='physical'))limits.push('No physical-device check declared.');
  if(!plans.repairs.size)limits.push('No before/after comparison declared.');
  limits.push('Only the named tasks, cohorts and checks are covered. No general safety, accessibility conformance, retention or causal claim.');
  limits.push('Counts are adult task records, not a claim about an age group. Anonymous references and producer statements are not authenticated.');
  const order=x=>x.group.startsWith('Technical')?0:x.group.startsWith('Repair')?2:1;
  items.sort((a,b)=>Number(blocked(b))-Number(blocked(a))||a.priority-b.priority||rank[a.status]-rank[b.status]||order(a)-order(b)||by(a.id,b.id)||by(a.group,b.group));
  return {status:items.some(blocked)?'HOLD':verdict,release:bundle.release,scope:bundle.scope,targets:bundle.targets,items,limits,
    opinions:bundle.opinions??[],policyHash:plans.lock.policyHash,coverage,cautions};
}

export function reviewMarkdown(r){
  if(r.mode==='planning')return planningMarkdown(r);
  const pending=r.items.filter(blocked),first=pending[0];
  const count=k=>r.items.filter(i=>i.status===k).length;
  const lines=['# '+md(r.release)+' / '+r.status,'',
    first?'**Next · P'+first.priority+' · '+md(first.id)+' · '+md(first.owner)+'**: '+md(first.next):
      '**Next**: inspect the original evidence and decide whether this declared scope is sufficient. This is not release approval.',
    ...(first?.target?['- On: '+md(label(first.target.build))+' · '+md(first.target.environment)]:[]),
    '- '+count('FAIL')+' failed · '+count('UNVERIFIED')+' unverified · '+count('VERIFIED')+' verified · '+count('EXCLUDED')+' excluded',
    ...(r.cautions??[]).map(x=>'- **Value check**: '+md(x)),
    ...(r.coverage??[]).map(x=>'- Required: '+md(x.candidate)+' / '+md(x.study)+' / '+md(x.task)+' · '+md(x.age)+' · '+md(x.experience)),
    '- Owner description (not verified): '+md(r.scope),'',
    '## Not established by this review','',...r.limits.map(x=>'- '+md(x)),''];
  for(const [heading,rows] of [['Blocking findings',pending],['Verified checks',r.items.filter(i=>i.status==='VERIFIED')],
    ['Owner statements and exclusions',r.items.filter(i=>['DECLARED','EXCLUDED'].includes(i.status))]]){
    if(!rows.length)continue;
    lines.push('## '+heading,'');
    for(const i of rows){
      lines.push('### P'+i.priority+' · '+i.status+' · '+md(i.id)+' · '+md(i.group),'',md(i.reason),
        '- Owner / next: '+md(i.owner)+' / '+md(i.next));
      if(i.target)lines.push('- Target: '+md(i.target.build.id)+' · '+md(i.target.environment));
      for(const d of i.insights)lines.push('- '+md(d));
      for(const ref of i.refs)lines.push('- Evidence: '+md(ref));
      lines.push('');
    }
  }
  if(r.opinions.length)lines.push('## Opinions and hypotheses (not evidence)','',...r.opinions.map(o=>'- '+md(o.author)+': '+md(o.text)),'');
  if(r.targets.length)lines.push('## Byte-checked candidates','',...r.targets.map(t=>'- '+md(t.id)+' · commit '+t.commit+' · SHA-256 '+t.sha256),'- Policy digest: '+r.policyHash,'');
  return lines.join('\n')+'\n';
}
