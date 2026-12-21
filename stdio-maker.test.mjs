import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,readdirSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const cli=fileURLToPath(new URL('./review.mjs',import.meta.url));
const setup=fileURLToPath(new URL('./demo/stdio/setup.mjs',import.meta.url));
const PRIVATE='DO-NOT-INHERIT-or-print-123';
const read=f=>JSON.parse(readFileSync(f,'utf8'));
function invoke(cwd, program,args,want) {
  const result=spawnSync(process.execPath,[program,...args],{encoding:'utf8',cwd,timeout:15000,
    env:{...process.env,FAKE_TEST_CREDENTIAL:PRIVATE,...(process.platform==='win32'?{PATH:PRIVATE,LOGONSERVER:PRIVATE,USERDOMAIN:PRIVATE,USERNAME:PRIVATE}:{})}});
  assert.ifError(result.error);
  assert.equal(result.status,want,result.stderr+result.stdout);
  return result;
}
function trial(t) {
  const tmp=mkdtempSync(join(realpathSync(tmpdir()),'feature-evidence-stdio-'));
  t.after(()=>rmSync(tmp,{recursive:true,force:true}));
  const root=join(tmp,'個人用 作業');
  invoke(tmp,setup,[root],0);
  const cfg=join(root,'config.json'),staged=join(root,'staged');
  const update=fn=>writeFileSync(cfg,JSON.stringify(fn(read(cfg)),null,2));
  const run=(args=[],want=0,enable=true)=>invoke(tmp,cli,[
    '--connect',cfg,...(enable?['--allow-local-maker']:[]),'--json',...args,
  ],want);
  const approved=join(root,'approved');
  return {tmp,root,cfg,staged,update,run,approved};
}

test('stdin redacted boundary, explicit fixed program, real checker, repair, same scope, isolated files, and separate progress',t=>{
  const {tmp,root,approved,staged,run}=trial(t);
  // Check the real verifier as well as the maker. The verifier must receive the
  // challenge, but not even the parent's automatic Windows account/path values.
  const checks=join(approved,'checks.mjs');
  const checkEnv=[
    "import assert from 'node:assert/strict';",
    "assert.ok(process.env.FE_CLAIM_CHALLENGE);",
    "assert.equal(process.env.FAKE_TEST_CREDENTIAL,undefined);",
    "if(process.platform==='win32'){",
    "  assert.deepEqual(Object.keys(process.env).sort(),['FE_CLAIM_CHALLENGE','HOMEDRIVE','HOMEPATH','LOGONSERVER','PATH','SYSTEMDRIVE','SYSTEMROOT','TEMP','TMP','USERDOMAIN','USERNAME','USERPROFILE','WINDIR'].sort());",
    "  for(const k of ['PATH','LOGONSERVER','USERDOMAIN','USERNAME']) assert.equal(process.env[k],'');",
    "  for(const k of ['TEMP','TMP','USERPROFILE']) assert.equal(process.env[k],process.cwd());",
    "} else assert.deepEqual(Object.keys(process.env).filter(k=>!(process.platform==='darwin'&&k==='__CF_USER_TEXT_ENCODING')),['FE_CLAIM_CHALLENGE']);",
    "",
  ].join('\n');
  writeFileSync(checks,checkEnv+readFileSync(checks,'utf8'));
  const stable=Object.fromEntries(readdirSync(approved).map(n=>[n,readFileSync(join(approved,n),'utf8')]));
  const auditFile=join(root,'audit.json');
  const {stdout,stderr}=run(['--progress','--audit',auditFile]);
  const audit=JSON.parse(stdout);
  assert.deepEqual(audit,read(auditFile));
  assert.equal(audit.status,'PASS');
  assert.equal(audit.reason,'verified');
  assert.equal(audit.repairs,1);
  assert.deepEqual(audit.history.map(x=>x.counts.pass),[0,1]);
  assert.equal(audit.history[0].checksHash,audit.history[1].checksHash);
  assert.equal(audit.history[0].policyHash,audit.history[1].policyHash);
  assert.notEqual(audit.history[0].artifactHash,audit.history[1].artifactHash);
  assert.equal(audit.history[0].differences[0].reason,'behavior_mismatch');
  assert.equal(audit.history[0].differences[0].probe.value,'  Mint  ');
  assert.equal(audit.history[1].verified[0].probe.value,'Mint');
  assert.deepEqual(stderr.trim().split('\n').map(line=>JSON.parse(line)),[
    {schema:1,state:'starting',round:0},{schema:1,state:'checking',round:0},
    {schema:1,state:'repair',round:1},{schema:1,state:'checking',round:1},
  ]);
  assert.notEqual(readFileSync(join(staged,'round-1','candidate.mjs'),'utf8'),stable['candidate.mjs']);
  for(const [n,bytes] of Object.entries(stable)) assert.equal(readFileSync(join(approved,n),'utf8'),bytes);
  assert.deepEqual(readdirSync(join(staged,'round-1')).sort(),['candidate.mjs','checks.mjs','claims.json']);
  const safe=JSON.parse(invoke(tmp,cli,['--summary',auditFile,'--json'],0).stdout);
  assert.deepEqual(safe,{schema:1,status:'PASS',counts:{pass:1,review:0,unverified:0},reason:'verified',repairs:1,checks:2});
  for(const stream of [stdout,stderr]) {
    assert.ok(!stream.includes(tmp));
    assert.ok(!stream.includes(PRIVATE));
    assert.ok(!stream.includes('export const'));
  }
});

test('no opt-in, configured path failure, and refusing overwrite never start an adapter',t=>{
  const {cfg,root,staged,update,run}=trial(t);
  const auditFile=join(root,'audit.json');
  writeFileSync(auditFile,'existing document');
  assert.equal(JSON.parse(run(['--audit',auditFile],1,false).stdout).reason,'permission');
  assert.equal(existsSync(staged),false);
  run(['--audit',auditFile],2);
  assert.equal(existsSync(staged),false);
  assert.equal(readFileSync(auditFile,'utf8'),'existing document');
  update(o=>({...o,maker:{...o.maker,executable:join(root,'no-such-maker')}}));
  assert.equal(JSON.parse(run([],1).stdout).reason,'permission');
  assert.equal(existsSync(staged),false);
  assert.ok(existsSync(cfg));
});

test('scoped wire refuses arbitrary fields, oversized or non-JSON output, blocked responses, and model-less repeats',t=>{
  for(const [mode,reason] of [['bad','evidence'],['noise','evidence'],['oversize','evidence'],['blocked','permission'],['repeat','no_progress']]){
    const {staged,update,run}=trial(t);
    update(o=>({...o,maker:{...o.maker,args:[o.maker.args[0],mode,o.maker.args[2]]}}));
    const {stdout,stderr}=run([],1);
    const audit=JSON.parse(stdout);
    assert.equal(audit.reason,reason);
    assert.equal(existsSync(join(staged,'round-0')),mode==='repeat');
    assert.equal(audit.history.length,mode==='repeat'?2:0);
    assert.doesNotMatch(stdout+stderr,/PRIVATE_SENTINEL|arbitrary reply field/);
  }
});

test('adapter timeout ends without evidence or a candidate, and fixed tests do not write a file',t=>{
  const cfg=trial(t);
  cfg.update(o=>({...o,timeoutMs:400,
    maker:{...o.maker,args:[o.maker.args[0],'timeout',o.maker.args[2]]}}));
  const audit=JSON.parse(cfg.run([],1).stdout);
  assert.equal(audit.reason,'timeout');
  assert.deepEqual(audit.history,[]);
  assert.equal(existsSync(join(cfg.staged,'round-0')),false);
  const safe=trial(t);
  safe.update(o=>({...o,maxRepairs:3,maker:{...o.maker,args:[o.maker.args[0],'write',o.maker.args[2]]}}));
  const denied=JSON.parse(safe.run([],1).stdout);
  assert.equal(denied.reason,'evidence');
  assert.equal(denied.repairs,0);
  assert.equal(denied.history[0].differences[0].reason,'runner_permission');
  assert.equal(denied.history[0].differences[0].repair,undefined);
  assert.equal(existsSync(join(safe.staged,'maker-1')),false);
  assert.equal(existsSync(join(safe.staged,'round-0','not-created')),false);
});

