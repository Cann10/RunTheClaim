import {constants,closeSync,fstatSync,openSync,readSync,linkSync,unlinkSync,writeFileSync} from 'node:fs';
import {join,basename} from 'node:path';
import {randomUUID} from 'node:crypto';
import {digest,json,keys,same} from './oracle.mjs';
import {kind,sessionDir} from './locations.mjs';
import {getScenario} from './scenarios.mjs';
export const parseRecord=raw=>{try{return JSON.parse(raw);}catch{throw Error('invalid-local-json');}};
const safeRole=r=>{if(!['maker','verify'].includes(r))throw Error('unknown-role');return r;};
export const filename=(run,role,type)=>join(run,safeRole(role)+'.'+type+'.json');
export function read(path,limit=24000){
 let f=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const stat=fstatSync(f);
  if(!stat.isFile()||stat.size>limit)throw Error('message-bounds');
  const b=Buffer.alloc(stat.size+1);
  let n=0;
  while(n<b.length){const got=readSync(f,b,n,b.length-n,null);if(!got)break;n+=got;}
  if(n!==stat.size)throw Error('message-changed');
  return b.subarray(0,n).toString('utf8');
 }finally{closeSync(f);}
}
export function exclusive(path,object){
 const pending=path+'.pending-'+randomUUID();
 try{writeFileSync(pending,json(object),{flag:'wx',mode:0o600});linkSync(pending,path);}
 finally{try{unlinkSync(pending);}catch(e){if(e.code!=='ENOENT')throw e;}}
}
const shape=(x,fields)=>keys(x,fields);
export const roleIdOk=x=>typeof x==='string'&&/^[a-z0-9_-]{1,60}$/.test(x);
export const nonceOk=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
export const waitOk=x=>Number.isSafeInteger(x)&&x>=80&&x<=120000;
export function readSession(dir){
 dir=sessionDir(dir);
 const start=parseRecord(read(join(dir,'start.json')));
 if(!shape(start,['schema','kind','run','scenario','started','waitMs','expires','oracleSha','policySha','baseSha'])||
    start.schema!==1||start.kind!==kind||start.run!==basename(dir)||typeof start.scenario!=='string'||
    !Number.isSafeInteger(start.started)||!waitOk(start.waitMs)||start.expires!==start.started+start.waitMs*2+3000)throw Error('session-invalid');
 const configuration=getScenario(start.scenario);
 if(start.oracleSha!==configuration.pin||start.policySha!==configuration.policySha||start.baseSha!==configuration.baseSha)throw Error('session-invalid');
 return {dir,start,configuration};
}
export function validRequest(q,start,role){
 return shape(q,['schema','kind','run','scenario','role','adapter','nonce','issued','deadline','payload'])&&
  q.schema===1&&q.kind===kind&&q.run===start.run&&q.scenario===start.scenario&&q.role===role&&roleIdOk(q.adapter)&&nonceOk(q.nonce)&&
  Number.isSafeInteger(q.issued)&&Number.isSafeInteger(q.deadline)&&q.issued>=start.started&&
  q.deadline-q.issued===start.waitMs&&q.deadline<=start.expires;
}
export function validReply(x,q,rawRequestSha){
 return shape(x,['schema','run','scenario','role','nonce','requestSha','sent','output'])&&x.schema===1&&
  x.run===q.run&&x.scenario===q.scenario&&x.role===q.role&&x.nonce===q.nonce&&x.requestSha===rawRequestSha&&
  Number.isSafeInteger(x.sent)&&x.sent>=q.issued&&x.sent<=q.deadline;
}
export function request(run,role){
 const {dir,start,configuration}=readSession(run);
 const raw=read(filename(dir,role,'request'));
 const q=parseRecord(raw),now=Date.now();
 if(!validRequest(q,start,role)||q.issued>now||q.deadline<now)throw Error('request-expired-or-invalid');
 return [q,digest(raw),configuration];
}
export function readReply(run,q){
 const raw=read(filename(run,q.role,'reply'),8192);
 const x=parseRecord(raw),rawRequest=read(filename(run,q.role,'request'));
 const rqSha=digest(rawRequest);
 if(rqSha!==digest(json(q)))throw Error('request-changed');
 if(!validReply(x,q,rqSha)||Date.now()>q.deadline)throw Error('reply-mismatch');
 return {output:x.output,sha:digest(raw),requestSha:x.requestSha,sent:x.sent};
}
export function verify(q){
 const s=getScenario(q.scenario), p=q.payload;
 if(!keys(p,['plan','oracleSha','policySha','before','after'])||p.policySha!==s.policySha||p.oracleSha!==s.pin)throw Error('cannot-confirm');
 const actual=s.audit(s.recipe(p.plan)),before=s.audit(null);
 if(!same(p.before,before)||!same(p.after,actual)||!actual.every(x=>x.state==='PASS')||!before.some(x=>x.state==='REVIEW'))throw Error('cannot-confirm');
 return {scenario:s.id,inputPlanSha:digest(json(p.plan)),before,after:actual,oracleSha:p.oracleSha,policySha:p.policySha};
}
async function stdin(deadline){
 let n=0;const chunks=[];
 const cap=setTimeout(()=>process.stdin.destroy(Error('expired')),Math.max(0,deadline-Date.now()));
 try{
  for await(const bytes of process.stdin){n+=bytes.length;if(n>8192)throw Error('input-bounds');chunks.push(bytes);}
  try{return parseRecord(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));}catch{throw Error('invalid-role-json');}
 }finally{clearTimeout(cap);}
}
export async function actor(role,args){
 const [cmd,run]=args;if(args.length!==2||!run||!['inspect','submit'].includes(cmd))throw Error('inspect/submit RUN_DIR');
 const [q,requestSha,configuration]=request(run,role);
 if(cmd==='inspect'){console.log(JSON.stringify(role==='maker'?{run:q.run,scenario:q.scenario,requestSha,onlyVisibleEvidence:q.payload}:{run:q.run,scenario:q.scenario,requestSha,independentLocalReplay:verify(q)},null,2));return;}
 const x=await stdin(q.deadline);
 let output;
 if(role==='maker')output=configuration.recipe(x);
 else{
  if(!keys(x,['decision'])||!['confirm','hold'].includes(x.decision))throw Error('invalid-review');
  output={decision:x.decision, evidenceSha:x.decision==='confirm'?digest(json(verify(q))):null};
 }
 const response={schema:1,run:q.run,scenario:q.scenario,role,nonce:q.nonce,requestSha,sent:Date.now(),output};
 if(response.sent>q.deadline)throw Error('expired');
 try{read(join(run,'result.json'));throw Error('session-finished');}catch(e){if(e.code!=='ENOENT')throw e;}
 exclusive(filename(run,role,'reply'),response);
 console.log(JSON.stringify({scenario:q.scenario,role,requestSha,replySha:digest(json(response)),sent:response.sent}));
}
