import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluate,markdown,normalized,playwright} from './engine.mjs';

const build={id:'R2',commit:'a'.repeat(40),sha256:'b'.repeat(64)};
const phone={kind:'physical',platform:'iOS',osVersion:'17.7',device:'iPhone SE',runtime:'native'};
const browser={kind:'browser',platform:'Linux',osVersion:'6.10',device:'CI runner',runtime:'Chromium'};
const example={gate:'first-launch',kind:'manual',status:'pass',build,environment:phone,reviewer:'Tester',reference:'local/video.mp4#t=15',observedAt:'2026-01-10T08:00:00Z'};
const plan={schema:1,release:'R2',build,gates:[{id:'first-launch',category:'behavior',priority:1,scenario:'First launch works.',environment:phone,sources:['manual','xctest-manual']}]};
const web={...plan,gates:[{...plan.gates[0],environment:browser,sources:['playwright']}]};
const from=(...records)=>normalized({schema:1,records});
const scored=(...records)=>evaluate(plan,from(...records)).gates[0];
function report(events=['passed'],expectedStatus='passed',errors=[]){
  return {config:{projects:[{name:'Chrome',id:'chrome'}],metadata:{releaseEvidence:{build,environment:browser,project:'Chrome'}}},
    stats:{startTime:example.observedAt},errors,
    suites:[{specs:[{title:'[gate:first-launch] fixture',file:'demo.spec.mjs',line:1,
    tests:[{projectName:'Chrome',projectId:'chrome',expectedStatus,status:'expected',
      results:events.map((status,retry)=>({status,retry,duration:3,startTime:example.observedAt}))}]}]}]};
}
test('same-build admissible evidence can pass, and observed failure blocks',()=>{
  assert.equal(scored(example).status,'PASS');
  assert.equal(scored({...example,status:'fail'}).status,'FAIL');
  assert.equal(evaluate(plan,from(example)).gateStatus,'GATES PASS');
  assert.equal(evaluate(plan,[]).gateStatus,'HOLD');
});
test('same display version but different commit or artifact digest is never accepted',()=>{
  for(const delta of [{sha256:'0'.repeat(64)},{commit:'0'.repeat(40)},{id:'R1'}]){
    const g=scored({...example,build:{...build,...delta}});
    assert.equal(g.status,'UNVERIFIED');
    assert.equal(g.evidence[0].reason,'stale or different build');
  }
});
test('simulator-only and wrong OS are unverified; order of environment keys is irrelevant',()=>{
  assert.equal(scored({...example,environment:{...phone,kind:'simulator'}}).status,'UNVERIFIED');
  assert.equal(scored({...example,environment:{...phone,osVersion:'17.6'}}).status,'UNVERIFIED');
  const reversed=Object.fromEntries(Object.entries(phone).reverse());
  assert.equal(scored({...example,environment:reversed}).status,'PASS');
});
test('contradiction, skips, and AI guesses never pass',()=>{
  assert.equal(scored(example,{...example,status:'fail'}).reason,'conflicting PASS and FAIL');
  assert.equal(scored(example,{...example,status:'skip'}).status,'UNVERIFIED');
  assert.equal(scored({...example,kind:'ai'}).status,'UNVERIFIED');
  assert.equal(scored({...example,kind:'unity-manual'}).status,'UNVERIFIED');
});
test('old verdicts cannot overrule exact evidence; minimum observation timestamp supported',()=>{
  const stale={...example,status:'fail',build:{...build,id:'R1'}};
  assert.equal(scored(stale,example).status,'PASS');
  const recent={...plan,gates:[{...plan.gates[0],notBefore:'2026-01-11T00:00:00Z'}]};
  assert.equal(evaluate(recent,from(example)).gates[0].status,'UNVERIFIED');
});
test('invalid input is not silently ignored',()=>{
  for(const r of [{...example,reference:''},{...example,reviewer:''},{...example,observedAt:'yesterday'},
    {...example,environment:{...phone,device:'unknown'}},{...example,status:'ok'},{...example,kind:'playwright'}]){
    assert.throws(()=>from(r));
  }
  assert.throws(()=>evaluate({...plan,gates:[...plan.gates,...plan.gates]},[]));
  assert.throws(()=>playwright({}));
});
test('native reports use individual attempts with fail-closed retry handling',()=>{
  for(const [events,expected,errors,result] of [
    [['passed'],'passed',[],'PASS'],[['failed','passed'],'passed',[],'FAIL'],
    [['skipped'],'passed',[],'UNVERIFIED'],[[],'passed',[],'UNVERIFIED'],
    [['failed'],'failed',[],'UNVERIFIED'],[['passed'],'failed',[],'FAIL'],
    [['interrupted'],'passed',[],'UNVERIFIED'],[['passed'],'passed',[{message:'worker error'}],'UNVERIFIED']
  ])assert.equal(evaluate(web,playwright(report(events,expected,errors))).gates[0].status,result);
});
test('wrong Playwright project is ignored; browser evidence cannot impersonate physical device',()=>{
  const other=report();
  other.suites[0].specs[0].tests[0].projectName='Other';
  assert.deepEqual(playwright(other),[]);
  const truncated=report();
  delete truncated.suites[0].specs[0].tests[0].results[0].retry;
  assert.throws(()=>playwright(truncated),/Malformed Playwright attempt/);
  const fake=report();
  fake.config.metadata.releaseEvidence.environment=phone;
  assert.throws(()=>playwright(fake));
});
test('deterministic report order and counts',()=>{
  const x={...example,reference:'new.mp4'};
  const y={...example,status:'fail'};
  const first=markdown(evaluate(plan,from(x,y)));
  assert.equal(first,markdown(evaluate(plan,from(y,x))));
  assert.match(first,/HOLD/);
  assert.match(first,/conflicting/);
});

