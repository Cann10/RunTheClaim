import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFileSync,existsSync,mkdtempSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {verify} from './claims.mjs';

const path = name => fileURLToPath(new URL(name,import.meta.url));
const read = file => JSON.parse(readFileSync(file,'utf8'));
const script = path('review.mjs');
function temp(t) {
  const dir=mkdtempSync(join(tmpdir(),'feature-evidence-claims-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function cli(cwd,...args) {
  const child = spawnSync(process.execPath,[script,...args],{cwd,encoding:'utf8',timeout:15000,env:{...process.env,GITHUB_STEP_SUMMARY:join(cwd,'test-summary.md')}});
  assert.ifError(child.error);
  return child;
}
function clone(t,version='fixed') {
  const dir=temp(t), file=name=>join(dir,name);
  for(const name of ['claims.json','run.json','checks.mjs','notes.mjs'])
    copyFileSync(path('demo/claims/'+version+'/'+name),file(name));
  return {dir,file,manifest:file('claims.json')};
}
test('fresh automatic demo replays real receipts, preserves scope and exposes the repaired value',t=>{
  const dir=temp(t);
  const human=cli(dir,'--demo');
  assert.equal(human.status,0,human.stderr);
  assert.match(human.stdout,/合格6・要確認0・未確認0/);
  assert.doesNotMatch(human.stdout,/mint|save|TypeError|history|artifactHash/);
  assert.match(cli(dir,'--demo','--en').stdout,/1 repair, 2 checks/);
  const demo=cli(dir,'--demo','--json');
  assert.equal(demo.status,0);
  const {history,status,repairs}=JSON.parse(demo.stdout);
  assert.equal(status,'PASS');assert.equal(repairs,1);
  assert.deepEqual(history.map(r=>r.counts),[{pass:1,review:4,unverified:1},{pass:6,review:0,unverified:0}]);
  const [before,after]=history;
  assert.deepEqual(before.passed,['count']);
  assert.equal(before.policyHash,after.policyHash);
  assert.equal(before.checksHash,after.checksHash);
  assert.notEqual(before.artifactHash,after.artifactHash);
  const save=before.differences.find(i=>i.id==='save');
  assert.equal(save.test.status,'pass');assert.equal(save.probe.value,null);
  assert.equal(after.verified.find(i=>i.id==='save').probe.value,'mint');
  assert.deepEqual(before.differences.map(i=>i.reason),
    ['behavior_mismatch','test_failed','execution_error','zero_tracked_assertions','missing_test']);
  assert.equal(before.differences.find(i=>i.id==='export').probe.error,'TypeError');
  assert.equal(before.differences.find(i=>i.id==='pin').test.assertions,0);
  assert.equal(before.differences.find(i=>i.id==='clear').probe.value,0);
  assert.doesNotMatch(demo.stdout,/\/workspace\/|\/Users\/|\/home\/|private-diagnostic|FE_CLAIM_CHALLENGE/);
});
test('audit is private, opt-in and exclusive, and cannot replace an existing file',t=>{
  const dir=temp(t),audit=join(dir,'audit.json');
  assert.equal(cli(dir,'--demo','--audit',audit).status,0);
  const bytes=readFileSync(audit,'utf8');
  assert.equal(JSON.parse(bytes).history.length,2);
  if(process.platform!=='win32')assert.equal(statSync(audit).mode&0o077,0);
  assert.equal(cli(dir,'--demo','--audit',audit).status,2);
  assert.equal(readFileSync(audit,'utf8'),bytes);
});
test('claim-only comparison handles failing, passing, missing and malformed inputs from a separate cwd',t=>{
  const dir=temp(t);
  const broken=cli(dir,'--claims',path('demo/claims/broken/claims.json'));
  assert.equal(broken.status,1);
  assert.match(broken.stdout,/要確認 save/);
  assert.doesNotMatch(broken.stdout,/count/);
  const fixed=cli(dir,'--claims',path('demo/claims/fixed/claims.json'),'--json');
  assert.equal(fixed.status,0);assert.equal(JSON.parse(fixed.stdout).items.length,6);
  const {file,manifest}=clone(t);
  const plan=read(manifest);
  writeFileSync(manifest,JSON.stringify({...plan,evidence:'missing.json'}));
  assert.equal(verify(manifest).counts.unverified,6);
  writeFileSync(manifest,'not json');
  assert.equal(cli(dir,'--claims',manifest).status,2);
});
test('AI-only, contradictory, skipped, invalid, duplicate and stale records cannot pass',t=>{
  const {manifest,file}=clone(t), report=read(file('run.json'));
  const check=changed=>assert.equal(verify(manifest,changed).status,'HOLD');
  check({...report,source:'ai'});
  check({...report,records:[]});
  check({...report,records:report.records.slice(1)});
  check({...report,records:[report.records[0],...report.records]});
  check({...report,observedAt:'2099-01-01T00:00:00Z'});
  check({...report,records:[{...report.records[0],extra:'ignore'},...report.records.slice(1)]});
  for(const test of [{status:'skipped',assertions:0},{status:'pass',assertions:0},
    {status:'missing',assertions:0},{status:'fail',assertions:1},{status:'pass',assertions:-1}]) {
    check({...report,records:[{...report.records[0],test},...report.records.slice(1)]});
  }
  for(const probe of [{status:'missing'},{status:'observed',value:null},{status:'error',error:'TypeError'}])
    check({...report,records:[{...report.records[0],probe},...report.records.slice(1)]});
  for(const key of ['artifactHash','checksHash','policyHash'])check({...report,[key]:'0'.repeat(64)});
});
test('changing the implementation, reviewer checks or a claim invalidates the receipt',t=>{
  for(const name of ['notes.mjs','checks.mjs','claims.json']){
    const {manifest,file}=clone(t);
    if(name==='claims.json'){
      const plan=read(manifest);plan.claims[0].expect='new';
      writeFileSync(manifest,JSON.stringify(plan));
    }else writeFileSync(file(name),'\n// newer\n',{flag:'a'});
    assert.equal(verify(manifest).counts.unverified,6);
  }
});
test('reading a claim never imports the claimed implementation, script or command',t=>{
  const {dir,manifest,file}=clone(t);
  const marker=file('must-not-run');
  const sideEffect="import {writeFileSync} from 'node:fs';writeFileSync("+JSON.stringify(marker)+",'ran');\n";
  for(const name of ['notes.mjs','checks.mjs'])writeFileSync(file(name),sideEffect);
  assert.equal(cli(dir,'--claims',manifest).status,1);
  const plan=read(manifest);
  for(const extra of [{artifact:'../outside.mjs'},{command:'node notes.mjs'},
    {checks:'./checks.mjs'},{claims:[plan.claims[0],plan.claims[0]]}]){
    writeFileSync(manifest,JSON.stringify({...plan,...extra}));
    assert.equal(cli(dir,'--claims',manifest).status,2);
  }
  assert.equal(existsSync(marker),false);
  for(const args of [['--demo','--ci'],['--demo','--json','--en'],['--claims',manifest,'--ci']])
    assert.equal(cli(dir,...args).status,2);
});
test('a reused host process cannot attach old module results to the new entry hash',t=>{
  const {dir,manifest,file}=clone(t);
  const skeleton=readFileSync(file('checks.mjs'),'utf8').replace('../../../claims.mjs',pathToFileURL(path('claims.mjs')).href);
  writeFileSync(file('checks.mjs'),skeleton);
  const code=[
    "import {copyFileSync} from 'node:fs';",
    "await import('./checks.mjs?first');",
    "copyFileSync("+JSON.stringify(path('demo/claims/broken/notes.mjs'))+",'./notes.mjs');",
    "await import('./checks.mjs?next');"
  ].join('\n');
  const child=spawnSync(process.execPath,['--input-type=module','-e',code],{cwd:dir,encoding:'utf8',timeout:5000});
  assert.equal(child.status,0,child.stderr);
  const second=JSON.parse(child.stdout.slice(child.stdout.indexOf('\n{')+1));
  assert.deepEqual(verify(manifest,second).counts,{pass:1,review:4,unverified:1});
});


test('swap only the maker: same frozen scope, checks and final artifact, different paths to PASS',async()=>{
  const {demo}=await import('./demo/claims/replay.mjs');
  const {repairMaker,firstTryMaker}=await import('./demo/claims/makers.mjs');
  const repaired=await demo({maker:repairMaker});
  const direct=await demo({maker:firstTryMaker});
  assert.equal(repaired.makerId,'scripted-repair');
  assert.equal(direct.makerId,'scripted-first-try');
  assert.deepEqual(repaired.history.map(r=>r.counts.pass),[1,6]);
  assert.deepEqual(direct.history.map(r=>r.counts.pass),[6]);
  assert.equal(repaired.repairs,1);
  assert.equal(direct.repairs,0);
  for(const outcome of [repaired,direct])assert.equal(outcome.status,'PASS');
  for(const field of ['policyHash','checksHash','artifactHash'])
    assert.equal(repaired.history.at(-1)[field],direct.history[0][field]);
  assert.deepEqual(repaired.history.at(-1).verified,direct.history[0].verified);
});
test('swapped maker cannot declare its own PASS or override the checker',async()=>{
  const {demo}=await import('./demo/claims/replay.mjs');
  const {repairMaker}=await import('./demo/claims/makers.mjs');
  const b=await demo({maker:()=>({...repairMaker({feedback:null}),status:'PASS',checker:()=>true})});
  assert.equal(b.status,'HOLD');
  assert.equal(b.reason,'no_progress');
  assert.deepEqual(b.history.map(round=>round.counts.pass),[1,1]);
  assert.equal(b.makerId,'custom');
});

