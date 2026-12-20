import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {cpSync,existsSync,mkdtempSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {verify} from './claims.mjs';
import {runLoop} from './claim-loop.mjs';
import {observeChild} from './demo/runtime/protocol.mjs';

const root=dirname(fileURLToPath(import.meta.url));
const cli=join(root,'review.mjs');
const manifest=(which)=>join(root,'demo/runtime',which,'claims.json');
const checked=(which)=>join(root,'demo/runtime',which,'checks.mjs');
const claims=['blank-fields','normal-fields'];
const claimManifest=manifest('broken');
const known=Object.freeze({kind:'application_exception',error:'TypeError'});
const good=Object.freeze({kind:'value',value:2});
const as=(status,msg,patch={})=>({status,signal:null,stdout:JSON.stringify(msg),...patch});
const blocked=(cause)=>({status:'missing',cause});
function tmp(t){
  const path=mkdtempSync(join(tmpdir(),'runtheclaim-runtime-'));
  t.after(()=>rmSync(path,{recursive:true,force:true}));
  return path;
}
function run(program,args,cwd,expect=0,env={}){
  const p=spawnSync(process.execPath,[program,...args],{cwd,env,encoding:'utf8',timeout:15000,windowsHide:true});
  assert.ifError(p.error);
  assert.equal(p.status,expect,p.stderr+p.stdout);
  return p;
}
function check({manifest,challenge}){
  const folder=dirname(manifest);
  return JSON.parse(run(join(folder,'checks.mjs'),[],folder,0,{FE_CLAIM_CHALLENGE:challenge}).stdout);
}

test('offline CLI: real child exits 1 on the reviewed call, then same checks recover 2/2',t=>{
  const cwd=tmp(t);
  const audit=JSON.parse(run(cli,['--demo-runtime','--json'],cwd).stdout);
  const [red,green]=audit.history;
  assert.equal(audit.status,'PASS');
  assert.equal(audit.repairs,1);
  assert.deepEqual(red.counts,{pass:1,review:1,unverified:0});
  assert.deepEqual(green.counts,{pass:2,review:0,unverified:0});
  assert.notEqual(red.artifactHash,green.artifactHash);
  assert.equal(red.policyHash,green.policyHash);
  assert.equal(red.checksHash,green.checksHash);
  assert.deepEqual(red.passed,['normal-fields']);
  assert.equal(red.differences[0].reason,'execution_error');
  assert.equal(red.differences[0].repair,'resolve_runtime_error');
  assert.deepEqual(red.differences[0].probe, {status:'error',origin:'application_process',error:'TypeError',exitCode:1});
  assert.deepEqual(green.verified[0].probe,{status:'observed',value:2});
  assert.equal(green.verified[0].expected,2);
  assert.equal(green.verified[1].probe.value,3);
  assert.doesNotMatch(JSON.stringify(audit),/normalizedLabel|file:\/|\/workspace\/|cwd|Mint,LIME/);
  const ja=run(cli,['--demo-runtime'],cwd);
  assert.match(ja.stdout,/修正前.+TypeError.+終了コード1/);
  assert.match(ja.stdout,/同じ独立チェックで2\/2合格/);
  assert.match(ja.stdout,/期待2件、実測2件/);
  assert.equal(ja.stderr,'');
  const en=run(cli,['--demo-runtime','--en'],cwd);
  assert.match(en.stdout,/application exit 1/);
  assert.match(en.stdout,/scripted repair, real local application runs/);
  assert.equal(en.stderr,'');
  assert.equal(existsSync(join(cwd,'run.json')),false);
});
test('runtime audit is exclusive and summary reads it without rerunning',t=>{
  const cwd=tmp(t), fname='first report.json', destination=join(cwd,fname);
  run(cli,['--demo-runtime','--audit',fname],cwd);
  const bytes=readFileSync(destination);
  if(process.platform!=='win32')assert.equal(statSync(destination).mode&0o077,0);
  run(cli,['--demo-runtime','--audit',fname],cwd,2);
  assert.deepEqual(readFileSync(destination),bytes);
  const reduced=JSON.parse(run(cli,['--summary',fname,'--json'],cwd).stdout);
  assert.deepEqual(reduced,{schema:1,status:'PASS',counts:{pass:2,review:0,unverified:0},reason:'verified',repairs:1,checks:2});
  assert.doesNotMatch(JSON.stringify(reduced),/TypeError|artifactHash|blank-fields/);
  for(const args of [['bad-arg'],['--en','--json'],['--ci'],['--audit','--json']])
    run(cli,['--demo-runtime',...args],cwd,2);
});
test('exit code, packet and origin must agree; failures never reuse successful output',()=>{
  assert.deepEqual(observeChild(as(1,known)),{status:'error',origin:'application_process',error:'TypeError',exitCode:1});
  assert.deepEqual(observeChild(as(0,good)),{status:'observed',value:2});
  assert.deepEqual(observeChild(as(2,{kind:'not_observed',cause:'runner_permission'})),blocked('runner_permission'));
  for(const result of [as(0,known),as(2,known),as(1,good),as(1,{}),as(0,{...good,detail:'private'}),
    as(0,{...good,value:-1}),as(0,good,{stdout:'some extra output\n'+JSON.stringify(good)}),
    as(1,{...known,error:'private TypeError: /path'}),as(1,{...known,details:'private'}),as(0,good,{stdout:'x'.repeat(3000)})])
    assert.deepEqual(observeChild(result),blocked('runner_protocol'));
  for(const result of [as(null,good,{signal:'SIGTERM'}),as(0,good,{error:{code:'ENOBUFS'}}),
    as(null,known,{error:{code:'ENOENT'}})])
    assert.deepEqual(observeChild(result),blocked('runner_unavailable'));
  assert.deepEqual(observeChild(as(null,good,{error:{code:'EACCES'}})),blocked('runner_permission'));
});
test('an actual local deadline stays unverified, not crash or successful output',()=>{
  const p=spawnSync(process.execPath,['--eval','setTimeout(() => process.stdout.write(\'{"kind":"value","value":2}\'), 1500)'],
    {env:{},timeout:70,killSignal:'SIGKILL',encoding:'utf8',stdio:['ignore','pipe','ignore']});
  assert.equal(p.error?.code,'ETIMEDOUT');
  assert.deepEqual(observeChild(p),blocked('runner_timeout'));
});
test('infrastructure or unproven check error does not ask a maker for a repair',async()=>{
  for(const kind of ['runner_timeout','runner_permission','runner_unavailable','runner_protocol','legacy_probe','self_test']){
    const calls=[];
    const audit=await runLoop({
      request:'Benign bundled fixture only',manifest:claimManifest,
      maker:({round})=>{calls.push(round); return {manifest:claimManifest,claimed:claims};},
      checker(args){
        const reply=check(args);
        if(kind==='legacy_probe') reply.records[0].probe={status:'error',error:'TypeError'};
        else if(kind==='self_test') reply.records[0]={
          ...reply.records[0],probe:{status:'observed',value:2},test:{status:'error',assertions:0,error:'TypeError'},
        };
        else reply.records[0].probe=blocked(kind);
        return reply;
      },
    });
    assert.equal(audit.status,'HOLD');
    assert.equal(audit.reason,'evidence');
    assert.deepEqual(calls,[0]);
    assert.equal(audit.history.length,1);
    const row=audit.history[0].differences[0];
    assert.equal(row.status,kind.startsWith('runner_')?'UNVERIFIED':'REVIEW');
    assert.equal(row.reason,kind.startsWith('runner_')?kind:'execution_error');
    assert.equal(row.repair,undefined);
  }
});
test('runtime metadata and stale evidence do not override the runtime verdict',()=>{
  const tag='82f0b7cb-28d6-4d86-ad82-7560e584a38f';
  const red=check({manifest:claimManifest,challenge:tag});
  assert.equal(verify(claimManifest,red,tag).items[0].reason,'execution_error');
  const current=verify(manifest('fixed'),red,tag);
  assert.equal(current.status,'HOLD');
  assert.ok(current.items.every(i=>i.reason==='stale_evidence'));
  for(const probe of [{...red.records[0].probe,exitCode:0},{...red.records[0].probe,exitCode:9},
    {...red.records[0].probe,origin:'tester'},{...red.records[0].probe,stack:'private'}]){
    const bad=verify(claimManifest,{...red,records:[{...red.records[0],probe},red.records[1]]},tag);
    assert.equal(bad.status,'HOLD');
    assert.ok(bad.items.every(i=>i.reason==='invalid_evidence'));
  }
});
test('fixed demo rejects altered target or check bytes before claiming any output',t=>{
  const cwd=tmp(t), copied=join(cwd,'copy');
  const include=name=>cpSync(join(root,name),join(copied,name),{recursive:true});
  const packFiles=JSON.parse(readFileSync(join(root,'package.json'),'utf8')).files;
  for(const name of packFiles)include(name);
  const moved=join(copied,'review.mjs');
  const altered=join(copied,'demo/runtime/broken/labels.mjs');
  const original=readFileSync(altered);
  for (const target of [altered,join(copied,'demo/runtime/broken/checks.mjs'),join(copied,'demo/runtime/protocol.mjs')]){
    const bytes=readFileSync(target);
    writeFileSync(target,'\n// harmless changed marker\n',{flag:'a'});
    const result=run(moved,['--demo-runtime','--json'],cwd,1);
    const data=JSON.parse(result.stdout);
    assert.equal(data.status,'HOLD');
    assert.equal(data.repairs,0);
    assert.deepEqual(data.history,[]);
    assert.equal(result.stderr,'');
    assert.doesNotMatch(run(moved,['--demo-runtime'],cwd,1).stdout,/実際に実行しました/);
    writeFileSync(target,bytes);
  }
  assert.deepEqual(readFileSync(altered),original);
});
