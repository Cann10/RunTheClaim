import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawn,spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
const cli=process.env.RTC_QA_PACKED_ENTRY??fileURLToPath(new URL('./review.mjs',import.meta.url));
const supported=['linux','darwin'].includes(process.platform);
const maker='--demo-ai-maker', verify='--demo-ai-verifier', status='--demo-ai-status';
const good={schema:1,steps:['split_comma','trim_edges','drop_empty','fold_lower','count_unique']};
const wrong={schema:1,steps:['split_comma','count_all']};
const allow=(t,body)=>test(t,{skip:!supported},body);
async function start(t,ms=2400,id){
  const cwd=mkdtempSync(join(tmpdir(),'rtc26-cli-consumer-'));
  const cwdSentinel=join(cwd,'original.txt');writeFileSync(cwdSentinel,'existing');
  const env={HOME:cwd,CODEX_HOME:cwd,PATH:dirname(process.execPath),LANG:'C.UTF-8',TEMP:cwd,TMPDIR:cwd};
  const p=spawn(process.execPath,[cli,'--demo-ai-loop','--wait-ms',String(ms),...(id?['--case',id]:[])],{cwd,env,stdio:['ignore','pipe','pipe']});
  const done=new Promise((res,rej)=>{p.on('error',rej);p.on('close',res);});let raw='',err='',dir,rows=[];
  p.stdout.setEncoding('utf8').on('data',s=>{raw+=s;rows=raw.trimEnd().split('\n').flatMap(l=>{try{return [JSON.parse(l)];}catch{return [];}});});
  p.stderr.setEncoding('utf8').on('data',s=>err+=s);
  async function wait(phase){for(let i=0;i<260;i++){let row=rows.find(x=>x.phase===phase);if(row)return row;if(p.exitCode!==null)break;await sleep(15);}throw Error('Missing stage '+phase+' exit '+p.exitCode+' '+err);}
  t.after(async()=>{if(p.exitCode===null){p.kill('SIGKILL');await done;}if(dir&&/\/runtheclaim-ai26-[a-zA-Z0-9]{6}$/.test(dir))rmSync(dir,{recursive:true,force:true});rmSync(cwd,{recursive:true,force:true});});
  dir=(await wait('maker-request')).directory;
  const c=(args,want,input)=>{const r=spawnSync(process.execPath,[cli,...args],{cwd,env,encoding:'utf8',input:input===undefined?undefined:JSON.stringify(input),timeout:4500});assert.ifError(r.error);assert.equal(r.status,want,r.stdout+r.stderr);return r;};
  const rawCall=(args,input)=>spawnSync(process.execPath,[cli,...args],{cwd,env,encoding:'utf8',input,timeout:4500});
  return {dir,cwd,done,c,rawCall,wait,clean:()=>{assert.deepEqual(readdirSync(cwd),['original.txt']);assert.equal(readFileSync(cwdSentinel,'utf8'),'existing');}};
}
allow('standard CLI runs both local roles; status independently checks saved receipts',async t=>{
 const a=await start(t);
 assert.equal(JSON.parse(a.c([status,a.dir],1).stdout).status,'RUNNING');
 const initial=JSON.parse(a.c([maker,'inspect',a.dir],0).stdout).onlyVisibleEvidence;
 assert.deepEqual(Object.keys(initial),['task','example','recipe']);
 a.c([verify,'inspect',a.dir],2);
 a.c([maker,'submit',a.dir],0,good);await a.wait('verify-request');
 assert.equal(JSON.parse(a.c([status,a.dir],1).stdout).status,'RUNNING');
 const row=JSON.parse(a.c([verify,'inspect',a.dir],0).stdout).independentLocalReplay;
 assert.equal(row.before.filter(x=>x.state==='PASS').length,1);
 assert.equal(row.after.length,5);
 assert.ok(row.after.every(x=>x.state==='PASS'));
 a.c([verify,'submit',a.dir],0,{decision:'confirm'});
 assert.equal(await a.done,0);
 const x=JSON.parse(a.c([status,a.dir],0).stdout);
 assert.deepEqual(x.after,{pass:5,total:5});assert.equal(x.providerCalls,0);
 a.c([maker,'submit',a.dir],2,good);
 a.clean();
});
allow('wrong but allowed data cannot pass checks or request a verifier',async t=>{
 const a=await start(t);
 a.c([maker,'submit',a.dir],0,wrong);
 assert.equal(await a.done,1);
 assert.equal(JSON.parse(a.c([status,a.dir],1).stdout).reason,'fixed-checks-failed');
 assert.ok(!existsSync(join(a.dir,'verify.request.json')));
 a.clean();
});
allow('the missing maker and late replies remain HOLD',async t=>{
 const a=await start(t,380);
 assert.equal(await a.done,1);
 assert.equal(JSON.parse(a.c([status,a.dir],1).stdout).reason,'maker-timeout');
 a.c([maker,'submit',a.dir],2,good);a.clean();
});
allow('the missing verifier cannot promote all fixed PASS observations',async t=>{
 const a=await start(t,850);
 a.c([maker,'submit',a.dir],0,good);await a.wait('verify-request');
 assert.equal(await a.done,1);
 assert.equal(JSON.parse(a.c([status,a.dir],1).stdout).reason,'verify-timeout');
 a.clean();
});
allow('abort invalid data or unrelated workspaces without touching the consumer',async t=>{
 const a=await start(t,560);
 a.c([maker,'submit',a.dir],2,{schema:1,steps:['split_comma','execute','count_all']});
 a.c([status,a.cwd],2);
 a.c(['--demo-ai-loop',a.cwd],2);
 assert.equal(await a.done,1);a.clean();
});
allow('a disagreeing verifier prevents PASS; no default approval',async t=>{
 const a=await start(t);
 a.c([maker,'submit',a.dir],0,good);await a.wait('verify-request');
 a.c([verify,'submit',a.dir],0,{decision:'hold'});
 assert.equal(await a.done,1);
 assert.equal(JSON.parse(a.c([status,a.dir],1).stdout).reason,'verification-not-confirmed');
 a.clean();
});
allow('changed report cannot create PASS when independently reopened',async t=>{
 const a=await start(t);
 a.c([maker,'submit',a.dir],0,good);await a.wait('verify-request');
 a.c([verify,'submit',a.dir],0,{decision:'confirm'});
 assert.equal(await a.done,0);
 const f=join(a.dir,'result.json'), r=JSON.parse(readFileSync(f));
 r.after[0].actual=42;
 writeFileSync(f,JSON.stringify(r));
 assert.doesNotMatch(a.c([status,a.dir],2).stdout,/"status":\s*"PASS"/);
 a.clean();
});

allow('malformed role inputs never echo or save their raw contents',async t=>{
 const a=await start(t,950), marker='SYNTHETIC_SECRET_SENTINEL_621';
 const bad=a.rawCall([maker,'submit',a.dir],'{bad '+marker);
 assert.equal(bad.status,2);
 assert.match(bad.stderr,/invalid-role-json/);
 assert.ok(!(bad.stdout+bad.stderr).includes(marker));
 assert.ok(!existsSync(join(a.dir,'maker.reply.json')));
 assert.equal(await a.done,1);
 for(const file of readdirSync(a.dir))assert.ok(!readFileSync(join(a.dir,file),'utf8').includes(marker));
 a.clean();
});

const lockerRule={
 schema:1,filter:[['locker.state','eq','free'],['locker.width','gte','parcel.width'],['locker.height','gte','parcel.height']],
 orderBy:[['locker.area','asc'],['locker.id','asc']],
};
const oneExampleOnly={
 schema:1,filter:[['locker.width','gte','parcel.width'],['locker.height','gte','parcel.height']],
 orderBy:[],
};
test('catalog lists only the two built-in scenarios and launching is not implied',()=>{
 const r=spawnSync(process.execPath,[cli,'--demo-ai-scenarios'],{encoding:'utf8'});
 assert.ifError(r.error);assert.equal(r.status,0,r.stderr);
 const catalog=JSON.parse(r.stdout);
 assert.deepEqual(catalog.scenarios.map(x=>x.id),['csv','locker']);
 assert.equal(catalog.modelLaunch,false);
});
test('an unknown, missing, or repeated case is an input error before a run is emitted',()=>{
 for(const extra of [['--case','sample.json'],['--case'],['--case','csv','--case','locker'],['--wait-ms','400','--wait-ms','300']]){
   const r=spawnSync(process.execPath,[cli,'--demo-ai-loop',...extra],{encoding:'utf8'});
   assert.equal(r.status,2,r.stderr);
   assert.equal(r.stdout,'');
 }
});
allow('another geometry/state/ordering problem reuses the actual maker and verifier entry',async t=>{
 const a=await start(t,2500,'locker');
 const r=JSON.parse(a.c([maker,'inspect',a.dir],0).stdout);
 assert.equal(r.scenario,'locker');
 assert.deepEqual(Object.keys(r.onlyVisibleEvidence),['task','example','recipe']);
 assert.deepEqual(r.onlyVisibleEvidence.example.observed,{id:'upright-exact-fit',expected:'L-05',actual:'L-01',state:'REVIEW'});
 assert.ok(!JSON.stringify(r).includes('equal-area-lexical-id'));
 // This test worker is scripted and does not claim to be an AI.
 a.c([maker,'submit',a.dir],0,lockerRule);await a.wait('verify-request');
 const v=JSON.parse(a.c([verify,'inspect',a.dir],0).stdout).independentLocalReplay;
 assert.equal(v.scenario,'locker');
 assert.equal(v.before.filter(x=>x.state==='PASS').length,3);
 assert.deepEqual(v.after.map(x=>x.actual),['L-05','L-09','L-10','L-02',null,'L-12','L-10',null]);
 a.c([verify,'submit',a.dir],0,{decision:'confirm'});
 assert.equal(await a.done,0);
 const summary=JSON.parse(a.c([status,a.dir],0).stdout);
 assert.equal(summary.scenario,'locker');
 assert.deepEqual(summary.before,{pass:3,total:8});
 assert.deepEqual(summary.after,{pass:8,total:8});
 assert.equal(summary.providerCalls,0);
 a.clean();
});
allow('fixing only the visible example cannot pass the independent unseen cases',async t=>{
 const a=await start(t,2500,'locker');
 a.c([maker,'submit',a.dir],0,oneExampleOnly);
 assert.equal(await a.done,1);
 const result=JSON.parse(readFileSync(join(a.dir,'result.json'),'utf8'));
 assert.equal(result.after[0].state,'PASS');
 assert.ok(result.after.slice(1).some(x=>x.state==='REVIEW'));
 assert.ok(!existsSync(join(a.dir,'verify.request.json')));
 assert.equal(JSON.parse(a.c([status,a.dir],1).stdout).reason,'fixed-checks-failed');
 a.clean();
});
allow('a former CSV plan or locker template with arbitrary fields is not a locker reply',async t=>{
 const a=await start(t,850,'locker');
 a.c([maker,'submit',a.dir],2,good);
 a.c([maker,'submit',a.dir],2,{schema:1,filter:[['locker.owner','eq','free']],orderBy:[]});
 assert.ok(!existsSync(join(a.dir,'maker.reply.json')));
 assert.equal(await a.done,1);
 assert.equal(JSON.parse(a.c([status,a.dir],1).stdout).reason,'maker-timeout');
 a.clean();
});
allow('all locker tests passing is still HOLD until a separate verifier replies',async t=>{
 const a=await start(t,850,'locker');
 a.c([maker,'submit',a.dir],0,lockerRule);await a.wait('verify-request');
 const waiting=JSON.parse(a.c([status,a.dir],1).stdout);
 assert.equal(waiting.scenario,'locker');assert.equal(waiting.status,'RUNNING');
 assert.equal(await a.done,1);
 const r=JSON.parse(readFileSync(join(a.dir,'result.json'),'utf8'));
 assert.equal(r.after.filter(x=>x.state==='PASS').length,8);
 assert.equal(JSON.parse(a.c([status,a.dir],1).stdout).reason,'verify-timeout');
 a.clean();
});
allow('a completed record from a different fixed scenario is not a PASS',async t=>{
 const a=await start(t,2400,'locker');
 a.c([maker,'submit',a.dir],0,lockerRule);await a.wait('verify-request');
 a.c([verify,'submit',a.dir],0,{decision:'confirm'});
 assert.equal(await a.done,0);
 const f=join(a.dir,'result.json'), old=JSON.parse(readFileSync(f,'utf8'));
 writeFileSync(f,JSON.stringify({...old,scenario:'csv'}));
 assert.doesNotMatch(a.c([status,a.dir],2).stdout,/"status":\s*"PASS"/);
 a.clean();
});
