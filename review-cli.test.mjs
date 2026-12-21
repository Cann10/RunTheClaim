import {spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verdict} from './review-policy.mjs';
import {bundle,files,bytes} from './fixture.test-support.mjs';

const entry=fileURLToPath(new URL('./review.mjs',import.meta.url));
const demo=fileURLToPath(new URL('./demo/review.bundle.json',import.meta.url));
function invoke(...args){
  const result=spawnSync(process.execPath,[entry,...args],{encoding:'utf8'});
  assert.equal(result.error,undefined);
  return result;
}
function workspace(t){
  const dir=mkdtempSync(join(realpathSync(tmpdir()),'feature-evidence-unit-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true})); // this test's own fresh temporary directory only
  const resolve=p=>join(dir,p);
  const write=(name,x)=>writeFileSync(resolve(name),typeof x==='string'?x:JSON.stringify(x));
  const install=()=>{
    for(const [name,data] of Object.entries({...files,...bytes,'bundle.json':bundle}))write(name,data);
  };
  return {dir,resolve,write,install,input:resolve('bundle.json')};
}

test('no-install offline replay finds the keyboard issue and exactly two unknown adult groups',()=>{
  const result=invoke(demo);
  assert.equal(result.status,1,result.stderr);
  assert.match(result.stdout.split('\n')[2],/P1 · keyboard-preview.*native button/);
  assert.match(result.stdout,/1 failed · 2 unverified · 2 verified · 2 excluded/);
  assert.doesNotMatch(result.stdout,/0\/0/);
  for(const age of ['18-24','60+'])assert.ok(result.stdout.includes('Feature / '+age));
  assert.equal(result.stdout,invoke(demo).stdout);
  const json=JSON.parse(invoke(demo,'--json').stdout);
  assert.equal(json.items[0].id,'keyboard-preview');
  assert.match(json.items[0].refs[0],/notebook\.spec\.mjs:17/);
});
test('a new project starts empty; no overwriting or accidental credit',t=>{
  const {resolve}=workspace(t);
  const folder=resolve('private');
  assert.equal(invoke('--init',folder).status,0);
  assert.equal(invoke('--init',folder).status,2);
  assert.deepEqual(JSON.parse(readFileSync(join(folder,'trials.json'))).trials,[]);
  assert.equal(invoke(join(folder,'bundle.json')).status,1);
  assert.equal(invoke('--prepare',join(folder,'bundle.json')).status,2);
  assert.equal(existsSync(join(folder,'review.lock.json')),false);
});
test('end-to-end frozen scoped readiness, stale bytes, new criterion, missing evidence, output protection',t=>{
  const {resolve,input,write,install}=workspace(t);
  install();
  assert.equal(invoke(input).status,1);
  const prep=invoke('--prepare',input);
  assert.equal(prep.status,0,prep.stderr);
  assert.equal(invoke('--prepare',input).status,2);
  const forms=JSON.parse(invoke('--forms',input).stdout);
  assert.equal(forms.studies[0].trial.adult,false);
  assert.equal(forms.studies[0].trial.consent,false);
  assert.equal(forms.studies[0].trial.source,'synthetic');
  assert.equal(forms.studies[0].trial.protocolHash,files.trials.trials[0].protocolHash);
  assert.equal(forms.repairs[0].pair.before.protocolHash,files.pairs.pairs[0].before.protocolHash);
  assert.equal(forms.manual[0].record.protocolHash,files.manual.records[0].protocolHash);
  const ok=invoke(input,'--json');
  assert.equal(ok.status,0,ok.stdout+ok.stderr);
  assert.equal(JSON.parse(ok.stdout).status,verdict);
  assert.equal(invoke(input,'--out',resolve('report.md')).status,0);
  assert.equal(invoke(input,'--out',resolve('report.md')).status,2);
  write('candidate.bin','changed bytes');
  assert.equal(invoke(input).status,1);
  write('candidate.bin',bytes['candidate.bin']);
  write('study',{...files.study,tasks:[{...files.study.tasks[0],success:'Changed'}]});
  assert.match(invoke(input).stdout,/same goal, success criterion/);
  write('repair',{...files.repair,tasks:[{...files.repair.tasks[0],success:'Changed'}]});
  assert.match(invoke(input).stdout,/frozen scope/);
  write('repair',files.repair);
  write('study',files.study);
  write('trials','invalid data');
  assert.equal(invoke(input).status,1);
  write('bundle.json','not valid JSON');
  assert.equal(invoke(input).status,2);
});
test('relative inputs cannot escape the bundle directory',t=>{
  const {resolve,input,write,install}=workspace(t);
  install();
  for(const file of ['../outside','/outside','a/../../other','back\\slash']){
    write('bundle.json',{...bundle,artifacts:[{id:'candidate',file}]});
    assert.equal(invoke('--prepare',input).status,2);
    assert.equal(invoke(input).status,1);
  }
});

test('another option is not an output filename and cannot trigger an implicit CI write',t=>{
  const {dir,resolve}=workspace(t);
  const steps=resolve('step summary.md');
  writeFileSync(steps,'preserved');
  const run=(...args)=>spawnSync(process.execPath,[entry,...args],{cwd:dir,encoding:'utf8',
    env:{GITHUB_STEP_SUMMARY:steps},timeout:12000});
  for(const args of [
    ['--init','--version'],['--init','-h'],['--prepare','--version'],['--hash','--version'],
    [demo,'--out','--json'],[demo,'--out','--ci'],['--demo-runtime','--audit','-h'],
  ]){
    const bad=run(...args);
    assert.ifError(bad.error);
    assert.equal(bad.status,2);
    assert.equal(bad.stdout,'');
    assert.match(bad.stderr,/Usage:/);
  }
  assert.equal(readFileSync(steps,'utf8'),'preserved');
  for(const bad of ['--version','--json','--ci','-h'])assert.equal(existsSync(resolve(bad)),false);
  assert.equal(run('--init','./--intended dir').status,0);
  assert.equal(run(demo,'--out','./--意図した出力.md').status,1);
  assert.ok(existsSync(resolve('--intended dir/bundle.json')));
  assert.ok(existsSync(resolve('--意図した出力.md')));
});

test('an existing demo audit is refused before the demonstration starts',t=>{
  const {dir,resolve,write}=workspace(t);
  write('existing.json','preserved');
  const source=fileURLToPath(new URL('.',import.meta.url));
  const result=spawnSync(process.execPath,['--permission','--allow-fs-read='+source,
    '--allow-fs-read='+dir,entry,'--demo-runtime','--audit','existing.json'],{cwd:dir,env:{},
    encoding:'utf8',timeout:5000});
  assert.ifError(result.error);
  assert.equal(result.status,2,result.stderr);
  assert.equal(result.stdout,'');
  assert.match(result.stderr,/Choose a new audit filename/);
  assert.doesNotMatch(result.stderr,/permission|ChildProcess/);
  assert.equal(readFileSync(resolve('existing.json'),'utf8'),'preserved');
});
