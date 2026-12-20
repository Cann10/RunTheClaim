import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {read,filename,verify,parseRecord,readSession,validRequest,validReply} from './mailbox.mjs';
import {digest,json,keys,same} from './oracle.mjs';
import {currentRelease,baselineRelease,baselineTgz} from './scenarios.mjs';
const exactPhases=['before-review','maker-request','maker-accepted','fixed-retest','verify-request','verify-accepted','final'];
function assert(ok){if(!ok)throw Error('audit-not-verifiable');}
const hashAdapter=f=>digest(readFileSync(new URL(f,import.meta.url)));
function historicalReply(dir,start,role,event,requested){
 const qr=read(filename(dir,role,'request')),xr=read(filename(dir,role,'reply'),8192);
 const q=parseRecord(qr),x=parseRecord(xr),requestSha=digest(qr);
 assert(validRequest(q,start,role)&&validReply(x,q,requestSha)&&requestSha===event.requestSha&&
  requestSha===requested.requestSha&&requested.deadline===q.deadline&&digest(xr)===event.replySha&&x.sent===event.sent);
 return [q,x];
}
export function showStatus(dir){
 const {start,configuration:s}=readSession(dir);
 const base={kind:start.kind,run:start.run,scenario:start.scenario,providerCalls:0};
 let x;
 try{x=parseRecord(read(join(dir,'result.json')));}
 catch(e){
  if(e.code!=='ENOENT')throw e;
  const expired=Date.now()>start.expires;
  return {...base,status:expired?'HOLD':'RUNNING',reason:expired?'ended-without-report':'waiting-for-local-roles'};
 }
 assert(x.kind===start.kind&&x.run===start.run&&x.scenario===start.scenario&&x.oracleSha===s.pin&&x.policySha===s.policySha&&x.baseSha===s.baseSha&&x.providerCalls===0);
 if(x.status==='HOLD')return {...base,status:'HOLD',reason:/^[a-z0-9_-]{1,60}$/.test(x.reason)?x.reason:'invalid-local-response'};
 const ev=x.events;
 assert(x.status==='PASS'&&x.reason==='deterministic-retest-and-independent-confirmation'&&
  x.release===currentRelease&&x.baselineRelease===baselineRelease&&x.baselineTgz===baselineTgz&&
  Array.isArray(ev)&&same(ev.map(e=>e.phase),exactPhases)&&ev.at(-1).status==='PASS'&&ev.at(-1).reason===x.reason);
 const [m,mr]=historicalReply(dir,start,'maker',ev[2],ev[1]);
 const [v,vr]=historicalReply(dir,start,'verify',ev[5],ev[4]);
 const plan=s.recipe(mr.output),before=s.audit(null),after=s.audit(plan);
 const ad=[hashAdapter('./maker-entry.mjs'),hashAdapter('./verify-entry.mjs')];
 assert(same(x.roleIds,[m.adapter,v.adapter])&&same(x.adapterDigests,ad)&&ad[0]!==ad[1]&&m.nonce!==v.nonce&&m.adapter!==v.adapter&&
  mr.sent<=v.issued&&same(m.payload,s.visible(before))&&same(plan,x.plan)&&same(v.payload.plan,plan)&&same(x.before,before)&&same(x.after,after)&&
  ev[3].total===after.length&&ev[3].passed===after.length&&after.every(y=>y.state==='PASS')&&
  keys(vr.output,['decision','evidenceSha'])&&vr.output.decision==='confirm'&&vr.output.evidenceSha===digest(json(verify(v))));
 return {...base,status:'PASS',reason:x.reason,before:{pass:before.filter(x=>x.state==='PASS').length,total:before.length},after:{pass:after.length,total:after.length},oracleSha:s.pin,policySha:s.policySha};
}
