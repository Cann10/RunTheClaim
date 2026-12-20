import {test} from 'node:test';
import assert from 'node:assert/strict';
import {study,studyMarkdown} from './study-engine.mjs';

const build={id:'demo',commit:'a'.repeat(40),sha256:'b'.repeat(64)};
const environment={kind:'physical',platform:'iOS',osVersion:'18.2',device:'demo phone',runtime:'native'};
const plan={schema:1,release:'Test Study',build,environment,tasks:[
  {id:'combine',task:'Combine two shapes',success:'Both shapes appear in one box',steps:[{id:'choose',action:'Choose two shapes'},{id:'confirm',action:'Confirm'}]}
]};
const trial={id:'r01',source:'observed',adult:true,consent:true,task:'combine',age:'18-24',experience:'first-time',build,environment,
  reference:'local-r01',observedAt:'2026-01-02T12:00:00Z',steps:[{id:'choose',outcome:'unaided'},{id:'confirm',outcome:'unaided'}]};
const read=(...trials)=>study(plan,{schema:1,trials});
test('outcomes and demographics are raw counts with unknown kept separate',()=>{
  const r2={...trial,id:'r02',reference:'local-r02',age:'25-39',comprehension:'misconception',usefulness:'not-useful',returnIntent:'unsure',
    steps:[trial.steps[0],{id:'confirm',outcome:'help',note:'Looked for a separate save button'}]};
  const r3={...trial,id:'r03',reference:'local-r03',age:undefined,steps:[{id:'choose',outcome:'abandoned'},{id:'confirm',outcome:'unreached'}]};
  const out=read(trial,r2,r3);
  assert.deepEqual(out.rows.map(r=>r.outcome),['unaided','help','abandoned']);
  const md=studyMarkdown(out);
  for(const s of [/18-24: unaided 1\/1/,/25-39: unaided 0\/1 · help 1\/1/,/unknown:.*abandoned 1\/1/,/60\+: n=0 · UNVERIFIED/,/r02\/confirm/,/Usefulness \(self-reported\)/])assert.match(md,s);
});
test('no wrong build, wrong environment, unconsented or invented participant goes into counts',()=>{
  const cases=[
    ['different build',{build:{...build,sha256:'0'.repeat(64)}}],
    ['different environment',{environment:{...environment,kind:'simulator'}}],
    ['synthetic only',{source:'synthetic'}],
    ['ai only',{source:'ai'}],
    ['no consent',{consent:false}],
    ['incomplete identity or reference',{reference:''}],
    ['unrecognized cohort',{age:22}]
  ];
  for(const [why,patch] of cases){const r=read({...trial,...patch});assert.equal(r.rows.length,0);assert.equal(r.excluded[why],1);}
});
test('partial or contradictory trial steps do not count',()=>{
  assert.equal(read({...trial,steps:[trial.steps[0]]}).rows.length,0);
  assert.equal(read({...trial,steps:[{id:'choose',outcome:'abandoned'},trial.steps[1]]}).rows.length,0);
});
test('duplicate records and extra personal fields do not count',()=>{
  assert.equal(read(trial,trial).excluded['duplicate ID'],2);
  assert.equal(read({...trial,birthdate:'1999-01-01',email:'invalid@example.test'}).rows.length,0);
  assert.equal(read({...trial,steps:[{...trial.steps[0],name:'Example'},trial.steps[1]]}).rows.length,0);
});
test('recommendations cite actual observed friction only and remain hypotheses',()=>{
  const record={...trial,steps:[{...trial.steps[0],note:'Selected only one shape'},trial.steps[1]]};
  const out=study(plan,{schema:1,trials:[record,{...record,id:'r02',source:'ai'}],
    hypotheses:[{id:'selection-count',text:'Retest a visible selection count',basis:['r01/choose','r02/choose']}]});
  assert.deepEqual(out.hypotheses[0].basis,['r01/choose']);
  assert.match(studyMarkdown(out),/not verified findings/);
  assert.equal(studyMarkdown(out),studyMarkdown(study(plan,{schema:1,trials:[{...record,id:'r02',source:'ai'},record],
    hypotheses:[{id:'selection-count',text:'Retest a visible selection count',basis:['r01/choose','r02/choose']}]})));
});

