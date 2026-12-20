import assert from 'node:assert/strict';
import {test} from 'node:test';
import {compare,worksheet,repairMarkdown} from './repair-engine.mjs';
const before={id:'v1',commit:'a'.repeat(40),sha256:'b'.repeat(64)};
const after={id:'v2',commit:'b'.repeat(40),sha256:'c'.repeat(64)};
const environment={kind:'physical',platform:'iOS',osVersion:'18.5',device:'fake phone model',runtime:'native'};
const tasks=[{id:'try',task:'Put two items in the box',success:'Two items appear after confirmation',steps:[{id:'select',action:'Choose two'},{id:'confirm',action:'Confirm'}]}];
const plan={schema:1,release:'Test repair',before,after,environment,tasks};
const protocolHash=worksheet(plan).match(/[a-f0-9]{64}/)[0];
const common={source:'observed',adult:true,consent:true,age:'25-39',experience:'first-time',environment,protocolHash};
const good=[{id:'select',outcome:'unaided'},{id:'confirm',outcome:'unaided'}];
const helped=[{id:'select',outcome:'help',note:'First selected one then stopped'},{id:'confirm',outcome:'unaided'}];
const p={id:'p1',task:'try',order:'before-first',
 before:{...common,steps:helped,reference:'anon-A',observedAt:'2026-01-01T01:00:00Z',build:before},
 after:{...common,steps:good,reference:'anon-B',observedAt:'2026-01-01T02:00:00Z',build:after}};
const result=(...pairs)=>compare(plan,{schema:1,pairs});
test('worksheet freezes success and generates stable task protocol',()=>{
  assert.match(worksheet(plan),/Two items appear after confirmation/);
  assert.equal(worksheet(plan),worksheet(plan));
  const different={...plan,tasks:[{...tasks[0],success:'Any number of items appears'}]};
  assert.notEqual(worksheet(different).match(/[a-f0-9]{64}/)[0],protocolHash);
  assert.equal(compare(different,{schema:1,pairs:[p]}).matched.length,0);
});
test('opposite orders are valid and outcome directions are before to after',()=>{
  const second={...p,id:'p2',order:'after-first',
    before:{...p.before,reference:'anon-C',steps:good,observedAt:p.after.observedAt,age:'unknown'},
    after:{...p.after,reference:'anon-D',steps:helped,observedAt:p.before.observedAt,age:'unknown'}};
  const third={...p,id:'p3',before:{...p.before,reference:'anon-E',steps:good},after:{...p.after,reference:'anon-F'}};
  const r=result(second,p,third);
  assert.deepEqual(r.matched.map(x=>x.direction),['improved','worse','same']);
  const md=repairMarkdown(r);
  assert.match(md,/Age unknown: improved 0\/1 · worse 1\/1/);
  assert.match(md,/Order after-first: improved 0\/1 · worse 1\/1/);
  assert.match(md,/before \/ select: First selected one then stopped/);
  assert.equal(md,repairMarkdown(result(p,third,second)));
});
test('same environment and release required independently for each observation',()=>{
  for(const [patch,reason] of [
    [{environment:{...environment,kind:'simulator'}},'invalid after: different environment'],
    [{build:{...after,sha256:'e'.repeat(64)}},'invalid after: different build'],
    [{steps:[good[0]]},'invalid after: incomplete step record'],
    [{consent:false},'not consented real observations on both sides'],
    [{source:'ai'},'not consented real observations on both sides']
  ]){
    const r=result({...p,after:{...p.after,...patch}});
    assert.equal(r.matched.length,0);
    assert.equal(r.excluded[reason],1);
  }
});
test('missing, duplicate or incorrectly specified order stays out',()=>{
  assert.equal(result({...p,after:undefined}).excluded['missing before or after'],1);
  assert.equal(result(p,p).excluded['duplicate pair ID'],2);
  assert.equal(result({...p,order:'after-first'}).excluded['recorded timestamps do not confirm the stated order'],1);
  assert.equal(result({...p,after:{...p.after,age:'unknown'}}).excluded['cohort or prior experience changed; no imputation'],1);
  assert.match(repairMarkdown(result()),/n=0 · UNVERIFIED/);
});

