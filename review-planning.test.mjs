import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {review,reviewMarkdown,compile} from './review-engine.mjs';
import {lockName,verdict} from './review-policy.mjs';
import {bundle,files,hashFile} from './fixture.test-support.mjs';

const source=new URL('./demo/planning.bundle.json',import.meta.url);
const manifest=JSON.parse(readFileSync(source));
const unexpected=()=>assert.fail('No evidence may be opened in planning mode.');
const checkHolds=r=>{
  assert.equal(r.status,'HOLD');
  assert.equal(r.mode,'planning');
  assert.equal(r.evidenceEvaluated,false);
  assert.deepEqual(r.items,[]); // no outcome rows for planned checks
  assert.deepEqual(r.targets,[]);
};

test('planning sorts required checks including an adult cohort and paired retest; evaluates no evidence',()=>{
  const r=review(manifest,unexpected,unexpected);
  checkHolds(r);
  assert.deepEqual(r.checks.map(c=>[c.priority,c.kind,c.id]),[
    [1,'technical','focus-preview'],[1,'technical','keep-draft'],
    [2,'feature','open-first-note'],[2,'repair','find-preview-again']]);
  const out=reviewMarkdown(r);
  assert.match(out,/Planning only\. No evidence evaluated/);
  assert.match(out,/Evidence required after the candidate is fixed/);
  assert.match(out,/60\+ · first-time · minimum 4 observations/);
  assert.match(out,/minimum 4 matched pairs, with both orders/);
  assert.doesNotMatch(out,/READY|VERIFIED|PASS/);
});
test('old reports, release bypasses and unsupported fields are not allowed in planning bundles',()=>{
  for(const patch of [
    {mode:undefined},{technical:{manual:['old-pass.json']}},{artifacts:[{}]},{targets:[{}]},{checks:[]},
    {schema:'1'},{release:''},{checks:[...manifest.checks,manifest.checks[0]]},{checks:[null]},
    {checks:[{...manifest.checks[0],evidence:'prior-run'}]},
    {checks:[{...manifest.checks[0],required:false}]},
    {checks:[{...manifest.checks[0],priority:'1'}]},
    {checks:[{...manifest.checks[0],age:'12-17'}]},
    {checks:[{...manifest.checks[0],minObserved:1}]},
    {checks:[{...manifest.checks[0],kind:'questionable'}]}
  ]){
    const r=review({...manifest,...patch},unexpected,unexpected);
    assert.equal(r.status,'HOLD');
    assert.equal(r.checks,undefined);
    assert.match(reviewMarkdown(r),/No case evaluated/);
  }
});
test('trusted lock but unavailable or incorrect bytes switches to planning without reading even accurate prior reports',()=>{
  const lock=compile(bundle,path=>files[path]).lock;
  for(const hash of [()=>{throw new Error('Candidate unavailable');},()=> '0'.repeat(64)]){
    const calls=[];
    const r=review(bundle,p=>{calls.push(p);return p===lockName?lock:files[p];},hash);
    checkHolds(r);
    assert.deepEqual(new Set(calls),new Set(['tech','study','repair',lockName]));
    assert.deepEqual(r.checks.map(x=>x.kind),['technical','feature','repair']);
    assert.match(reviewMarkdown(r),/Candidate unavailable|Local candidate hash mismatch/);
  }
  const ok=review(bundle,p=>p===lockName?lock:files[p],hashFile);
  assert.equal(ok.status,verdict);
});
test('changed frozen requirements never appear as a validated checklist',()=>{
  const lock=compile(bundle,path=>files[path]).lock;
  const changed={...bundle,features:bundle.features.map(x=>({...x,minObserved:8}))};
  const r=review(changed,p=>p===lockName?lock:files[p],unexpected);
  assert.equal(r.status,'HOLD');
  assert.equal(r.checks,undefined);
  assert.match(reviewMarkdown(r),/frozen scope/);
});
test('README planning invocation exits HOLD, exposes the same ordering in JSON and cannot generate a lock',()=>{
  const cli=fileURLToPath(new URL('./review.mjs',import.meta.url));
  const sample=fileURLToPath(source);
  for(const arg of [[],['--json']]){
    const r=spawnSync(process.execPath,[cli,sample,...arg],{encoding:'utf8'});
    assert.equal(r.status,1,r.stdout+'\n'+r.stderr);
    if(arg.length)checkHolds(JSON.parse(r.stdout));
    else assert.match(r.stdout,/P1 · technical · focus-preview/);
  }
  for(const flag of ['--prepare','--forms']){
    const r=spawnSync(process.execPath,[cli,flag,sample],{encoding:'utf8'});
    assert.equal(r.status,2,r.stdout+'\n'+r.stderr);
  }
});
