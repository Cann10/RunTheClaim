import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compile,review,reviewMarkdown,taskHash} from './review-engine.mjs';
import {lockName,verdict} from './review-policy.mjs';
import {bundle,files,bytes,hashFile,hash,build,baseline,env,task,spec,pass,feature} from './fixture.test-support.mjs';

const make=(config=bundle,FS=files)=>compile(config,p=>FS[p]).lock;
const frozen=make();
const run=(patch={},inputs={},lock=frozen,hash=hashFile)=>{
  const set={...files,...inputs,[lockName]:lock};
  return review({...bundle,...patch},path=>{
    if(!Object.hasOwn(set,path))throw new Error('Missing '+path);
    return set[path];
  },hash);
};
const hold=report=>assert.equal(report.status,'HOLD',JSON.stringify(report));
const trialInput=trials=>({trials:{schema:1,trials}});
const pairsInput=pairs=>({pairs:{schema:1,pairs}});
const manual=(...records)=>({manual:{schema:1,records}});
const trials=files.trials.trials,pairs=files.pairs.pairs;
const forEachTrial=patch=>trialInput(trials.map(t=>({...t,...patch})));

test('controlled fixture meets only its declared scope and is reproducible',()=>{
  const r=run();
  assert.equal(r.status,verdict,JSON.stringify(r));
  assert.deepEqual(r.items.map(x=>x.status),['VERIFIED','VERIFIED','VERIFIED']);
  assert.equal(reviewMarkdown(r),reviewMarkdown(run()));
  assert.match(reviewMarkdown(r),/not release approval/);
});
test('zero, missing, or optional-only planning cannot silently pass',()=>{
  for(const p of [{studies:[]},{features:[]},{technical:undefined},{targets:[]},{artifacts:[]},{notBefore:undefined},
    {features:[{...feature,required:false}]},{features:[{...feature,optional:true}]}])hold(run(p));
  for(const g of [[],[{...spec,required:false}],[{...spec,optional:true}],[{...spec,required:undefined}]]){
    assert.throws(()=>make(bundle,{...files,tech:{...files.tech,gates:g}}));
  }
});
test('frozen coverage catches a dropped cohort, changed threshold, and missing lock',()=>{
  const both={...bundle,features:[feature,{...feature,id:'sixty',age:'60+'}]};
  hold(run({}, {},make(both)));
  hold(run({features:[{...feature,minUnaidedRate:.25}]}));
  hold(run({}, {},null));
  hold(run({}, {},{...frozen,policyHash:''}));
  assert.equal(run({opinions:[{author:'AI',text:'Unverified idea.'}]}).status,verdict);
});
test('local candidate and paired baseline bytes must match even when every producer reports a pass',()=>{
  for(const changed of Object.keys(bytes)){
    const out=run({}, {},frozen,ref=>ref===changed?hash('changed'):hashFile(ref));
    hold(out);assert.match(reviewMarkdown(out),/hash mismatch/);
    assert.ok(out.items.every(i=>i.status!=='VERIFIED'));
  }
});
test('same build does not let a browser check cover physical UX; all targets require coverage',()=>{
  const tech={...files.tech,gates:[{...spec,environment:{...env,kind:'browser'}}]};
  assert.throws(()=>make(bundle,{...files,tech}),/exact candidate and environment/);
  assert.throws(()=>make({...bundle,targets:[build,baseline],artifacts:[...bundle.artifacts,{id:'old',file:'before.bin'}]}),/Every candidate/);
});
test('manual source, mandatory criterion, build identity and environment cannot be spoofed by stray fields',()=>{
  for(const delta of [{source:'synthetic'},{source:'ai'},{source:undefined},{synthetic:true},{kind:'ai',source:'ai'},
    {protocolHash:'stale'},{build:baseline},{build:{...build,sha256:baseline.sha256}},{environment:{...env,kind:'simulator'}},
    {build:{...build,id:'next'}},{build:{...build,commit:baseline.commit}},{observedAt:'2025-01-01T00:00:00Z'},
    {observedAt:'2999-01-01T00:00:00Z'},{status:'skip'}]){
    hold(run({},manual({...pass,...delta})));
  }
  const changed={...files,tech:{...files.tech,gates:[{...spec,scenario:'Do something else.'}]}};
  hold(run({},changed,make(bundle,changed)));
});
test('AI and synthetic trial records are not observed adults',()=>{
  for(const source of ['synthetic','ai']){
    const r=run({opinions:[{author:'AI',text:'Everything looks fine'}]},forEachTrial({source}));
    hold(r);assert.match(reviewMarkdown(r),/0 observed/);
  }
});
test('unconfirmed adult, no consent, wrong cohort and PII fields do not become evidence',()=>{
  for(const d of [{adult:false},{adult:undefined},{consent:false},{consent:'true'},{age:'17'},{age:17},{age:'unknown'},
    {age:undefined},{experience:'regular'},{email:'example@invalid.test'},{reference:'a@b.test'}]){
    const result=run({},forEachTrial(d));hold(result);
    assert.doesNotMatch(reviewMarkdown(result),/@invalid\.test|a@b\.test/);
  }
});
test('unknown age stays distinct and still needs explicit adult confirmation',()=>{
  const revised={...bundle,features:[{...feature,age:'unknown'}]},lock=make(revised);
  const inputs={...forEachTrial({age:undefined}),...pairsInput(pairs.map(p=>({...p,before:{...p.before,age:undefined},after:{...p.after,age:'unknown'}})))};
  assert.equal(run(revised,inputs,lock).status,verdict);
  hold(run(revised,{...inputs,...forEachTrial({age:undefined,adult:false})},lock));
});
test('empty, small, duplicated, stale, invalid, different or changed-protocol study records block',()=>{
  for(const rows of [[],trials.slice(0,2),[...trials,trials[0]],trials.map(t=>({...t,reference:'same'}))])hold(run({},trialInput(rows)));
  for(const p of [{build:baseline},{environment:{...env,kind:'simulator'}},{protocolHash:undefined},
    {observedAt:'2025-01-01T00:00:00Z'},{observedAt:'2999-01-01T00:00:00Z'},{steps:[]},{comprehension:'not-asked'}])hold(run({},forEachTrial(p)));
  const changed={...files,study:{...files.study,tasks:[{...task,success:'One object is enough'}]}};
  hold(run({},changed));
  hold(run({},{trials:null}));
});
test('age-specific help and confusion reports identify the problem step without printing raw notes',()=>{
  const r=run({},forEachTrial({steps:[{id:'select',outcome:'help',note:'Private moderator note'}],comprehension:'misconception',usefulness:'not-useful'}));
  hold(r);assert.equal(r.items[0].status,'FAIL');
  const report=reviewMarkdown(r);
  for(const pattern of [/Retest box · 25-39 · first-time at select/,/help 3/,/understanding 0\/3/,/not useful 3/])assert.match(report,pattern);
  assert.doesNotMatch(report,/Private moderator note/);
});
test('self-reports remain visible, not a claim of utility or adoption',()=>{
  const r=run({},forEachTrial({usefulness:'not-useful'}));
  assert.equal(r.status,verdict);
  assert.match(reviewMarkdown(r),/Self-reported usefulness \(not a gate\).*not useful 3/);
});
test('repair cannot borrow discovery trials, duplicate evidence or count only one order',()=>{
  const changed=pairs.map(x=>({...x,after:{...x.after,reference:'same'}}));
  const reused=structuredClone(pairs);reused[1].after.reference=trials[1].reference;
  const oneOrder=pairs.map(x=>({...x,order:'before-first',before:{...x.before,observedAt:pairs[0].before.observedAt},after:{...x.after,observedAt:pairs[0].after.observedAt}}));
  for(const p of [[],changed,reused,oneOrder,[...pairs,pairs[1]]])hold(run({},pairsInput(p)));
});
test('a newer study window also constrains both repair legs',()=>{
  const changed={...files,study:{...files.study,notBefore:'2026-01-02T00:00:00Z'},...forEachTrial({observedAt:'2026-01-03T00:00:00Z'})};
  const r=run({},changed,make(bundle,changed));
  hold(r);assert.match(reviewMarkdown(r),/outside study window/);
});
test('mismatched cohort, stale baseline, simulated pair, future leg and repeated protocol fail closed',()=>{
  for(const d of [{age:'60+'},{build:baseline},{source:'synthetic'},{source:'ai'},{protocolHash:'stale'},{observedAt:'2999-01-01T00:00:00Z'},
    {environment:{...env,kind:'simulator'}}]){
    hold(run({},pairsInput(pairs.map(p=>({...p,after:{...p.after,...d}})))));
  }
  hold(run({},{repair:{...files.repair,after:baseline,before:build}}));
});
test('a warning is not silently resolved by choosing the latest pass',()=>{
  const r=run({},manual(pass,{...pass,status:'fail'}));
  hold(r);assert.match(reviewMarkdown(r),/conflicting PASS and FAIL/);
  assert.equal(r.items[0].status,'UNVERIFIED');
});
test('scope exclusions require an owner declaration; assumptions are never marked verified',()=>{
  const approved={id:'nr',owner:'Release owner',text:'Single build only',state:'confirmed'};
  const b={...bundle,features:[{...feature,repair:{mode:'not-in-scope',assumption:'nr'}}],assumptions:[approved]};
  const r=run(b,{},make(b));assert.equal(r.status,verdict);
  assert.deepEqual(r.items.filter(i=>['Assumption','Repair scope'].includes(i.group)).map(x=>x.status).sort(),['DECLARED','EXCLUDED']);
  hold(run({...b,assumptions:[{...approved,state:'pending'}]}));
});



test('two cohorts: the report finds the observed step, not an age stereotype',t=>{
  const bands=['18-24','60+'];
  const cfg={...bundle,assumptions:[{id:'single',owner:'QA',text:'One task on one build.',state:'confirmed'}],
    features:bands.map((age,i)=>({...feature,id:'group-'+i,age,minObserved:5,repair:{mode:'not-in-scope',assumption:'single'}}))};
  const tsk={...task,steps:[{id:'locate',action:'Find the box.'},...task.steps]};
  const study={...files.study,tasks:[tsk]};
  const lock=make(cfg,{...files,study});
  // Only unit-test fixtures model observed rows. Never include them in a real review.
  for(const struggling of bands){
    const rows=bands.flatMap((age,i)=>Array.from({length:5},(_,n)=>{
      const outcome=age!==struggling||n===0?'unaided':n===4?'abandoned':'help';
      return {...trials[0],age,id:'r'+i+n,reference:'ref-'+i+n,protocolHash:taskHash(tsk),
        steps:[{id:'locate',outcome},{id:'select',outcome:outcome==='abandoned'?'unreached':'unaided'}]};
    }));
    const out=run(cfg,{study,...trialInput(rows)},lock);
    hold(out);
    const issue=out.items[0];
    assert.equal(issue.status,'FAIL');
    assert.ok(issue.group.includes(struggling));
    assert.match(issue.next,/at locate/);
    assert.match(issue.reason,/unaided 1\/5/);
    assert.match(issue.insights[0],/help 3, abandoned 1/);
    assert.ok(out.items.some(i=>i.status==='VERIFIED'&&i.reason.includes('unaided 5/5')));
    t.diagnostic('TEST FIXTURES ONLY · '+struggling+': locate → help 3, abandoned 1, unaided 1/5. Other group: unaided 5/5.');
  }
});
