import {readFileSync} from 'node:fs';
import {join,basename} from 'node:path';
import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {setTimeout as sleep} from 'node:timers/promises';
import {digest,json,keys} from './oracle.mjs';
import {exclusive,filename,readReply,verify,roleIdOk,waitOk,validRequest} from './mailbox.mjs';
import {kind,newSession} from './locations.mjs';
import {getScenario,defaultScenario,currentRelease,baselineRelease,baselineTgz} from './scenarios.mjs';
const hashfile=f=>digest(readFileSync(new URL(f,import.meta.url)));
export async function run(ms=70000,makers=['maker-local','review-local'],id=defaultScenario){
 if(!waitOk(ms)||!Array.isArray(makers)||makers.length!==2||new Set(makers).size!==2||!makers.every(roleIdOk))throw Error('invalid-role-config');
 const ad=[hashfile('./maker-entry.mjs'),hashfile('./verify-entry.mjs')];
 if(ad[0]===ad[1])throw Error('same-role-adapter');
 const setup=getScenario(id),{audit,baseSha,oracleSha,policySha,recipe,visible}=setup;
 const dir=newSession(),started=Date.now();
 const log={schema:1,kind,run:basename(dir),scenario:id,release:currentRelease,baselineRelease,baselineTgz,
  baseSha,oracleSha:oracleSha(),policySha,roleIds:makers,adapterDigests:ad,events:[],before:null,after:null,providerCalls:0};
 const start={schema:1,kind,run:log.run,scenario:id,started,waitMs:ms,expires:started+ms*2+3000,oracleSha:log.oracleSha,policySha,baseSha};
 exclusive(join(dir,'start.json'),start);
 const stage=(phase,data={})=>{const rec={phase,utc:new Date().toISOString(),...data};log.events.push(rec);console.log(JSON.stringify({directory:dir,scenario:id,...rec}));};
 const samePolicy=()=>{if(log.oracleSha!==oracleSha()||log.policySha!==policySha)throw Error('oracle-changed');};
 const ask=async(role,payload)=>{
  const issued=Date.now(), mono=performance.now()+ms; const q={schema:1,kind,run:log.run,scenario:id,role,adapter:makers[role==='maker'?0:1],nonce:randomUUID(),issued,deadline:issued+ms,payload};
  if(!validRequest(q,start,role))throw Error(role+'-timeout');
  exclusive(filename(dir,role,'request'),q);stage(role+'-request',{requestSha:digest(json(q)),deadline:q.deadline});
  while(performance.now()<mono&&Date.now()<=q.deadline){
   let reply;try{reply=readReply(dir,q);}catch(e){if(e.code!=='ENOENT')throw e;}
   if(reply){if(performance.now()>=mono)throw Error(role+'-timeout');stage(role+'-accepted',{requestSha:reply.requestSha,replySha:reply.sha,sent:reply.sent}); return [reply.output,q];}
   await sleep(45);
  }
  throw Error(role+'-timeout');
 };
 try{
  samePolicy();log.before=audit(null);
  if(!log.before.some(x=>x.state==='REVIEW'))throw Error('no-initial-difference');
  stage('before-review');
  const [x]=await ask('maker',visible(log.before));
  log.plan=recipe(x);samePolicy();log.after=audit(log.plan);
  stage('fixed-retest',{passed:log.after.filter(x=>x.state==='PASS').length,total:log.after.length});
  if(!log.after.every(x=>x.state==='PASS'))throw Error('fixed-checks-failed');
  const [v,q]=await ask('verify',{plan:log.plan,oracleSha:log.oracleSha,policySha,before:log.before,after:log.after});
  samePolicy();
  if(!keys(v,['decision','evidenceSha'])||v.decision!=='confirm'||v.evidenceSha!==digest(json(verify(q))))throw Error('verification-not-confirmed');
  log.status='PASS';log.reason='deterministic-retest-and-independent-confirmation';
 }catch(e){log.status='HOLD';log.reason=/^[a-z0-9_-]{1,60}$/.test(e.message)?e.message:'invalid-local-response';}
 const final={phase:'final',utc:new Date().toISOString(),status:log.status,reason:log.reason};
 log.events.push(final);
 exclusive(join(dir,'result.json'),log);
 console.log(JSON.stringify({directory:dir,scenario:id,...final}));
 return {dir,log};
}
