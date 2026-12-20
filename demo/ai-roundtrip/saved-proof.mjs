// Read only the exact .23 private synthetic proof archive from bytes supplied by
// the caller. Do not open a path, traverse a ZIP directory, or execute archive
// content. Offsets are defined for this exact, checksum-pinned ZIP only.
import {inflateRawSync} from 'node:zlib';
import {getScenario} from './scenarios.mjs';
import {digest,json,same} from './oracle.mjs';
export const knownArchiveSha='0bd02c93bcb8ccbe1ed73d8447c08a30602ba5ef07d13eadb344035e4f62ebdd';
export const knownArchiveSize=10563;
const knownArchiveFile='RunTheClaim-stdio.23-locker-roundtrip-evidence-private.zip';
const waitForInputMs=8000;
const sourceSha='6d455f4a8584edbe91357209e3755c467b685a92bdc9a950020229fc4d30f938';
const tgzSha='ee6d274d5d56aebadb6f0db0a6a26bc348a9ecce75d67d523066df864a36bf39';
const layout=Object.freeze({
  control:[2363,1008,2836],controlStatus:[3420,131,176],
  makerReply:[3602,263,422],makerRequest:[3918,871,1769],result:[4835,1181,3338],
  start:[6061,272,396],status:[6379,289,469],verifyReply:[6720,249,342],
  verifyRequest:[7023,620,1892],seal:[7691,406,660],summary:[8139,1568,3664],
});
const decoder=new TextDecoder('utf-8',{fatal:true});
const mode={mode:'ARCHIVED_V23_LOCKER_REPLAY',scenario:'locker',liveRoundtripStarted:false,
  providerCalls:0,officialProviderVerified:false,actorIdentityAuthenticated:false};
const inputProblems=new Set(['INTERACTIVE_STDIN','EMPTY_STDIN','INPUT_TIMED_OUT','COULD_NOT_READ_ARCHIVE']);
const hints=Object.freeze({
  INTERACTIVE_STDIN:'証拠ZIPが接続されていません。ファイルを展開せず、入力として渡してください。',
  EMPTY_STDIN:'入力が0バイトです。実証ZIPを展開せず、ファイルを渡してください。',
  INPUT_TIMED_OUT:'8秒以内に入力が終わりませんでした。待機するパイプではなく実証ZIPを直接渡してください。',
  COULD_NOT_READ_ARCHIVE:'入力を読み取れません。元の実証ZIPを保存してから渡してください。',
  INPUT_SIZE_MISMATCH:'データの長さが違います。.23の実証ZIPを展開・変換せずに渡してください。',
  INPUT_TOO_LARGE:'入力が上限を超えました。本体ZIPではなく.23の実証ZIPを渡してください。',
  DIFFERENT_ARCHIVE:'長さは同じですが内容が違います。.23の実証ZIPをダウンロードし直してください。',
  LOCAL_REPLAY_DID_NOT_MATCH:'ZIPは一致しましたが、この本体で再計算した結果が一致しません。信頼できる本体を展開し直してください。',
});
const expectedArchive=Object.freeze({filename:knownArchiveFile,bytes:knownArchiveSize});
const rejected=(reason,details={})=>({...mode,status:'ARCHIVE_NOT_VERIFIED',reason,expectedArchive,...details,nextStep:hints[reason]});
export const proofExitCode=result=>result.status==='ARCHIVED_PROOF_MATCH'?0:(inputProblems.has(result.reason)?2:1);
// Keep stdout machine-readable even when a parent shell decodes it as CP932.
// Do not set an encoding on stdin: the input must stay an exact binary archive.
// The regex intentionally matches UTF-16 code units, including both units of an astral character.
export const proofJSON=result=>JSON.stringify(result,null,2)
  .replace(/[\u0080-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))+'\n';

export function proofInputHint(result,invocation,terminal=process.stdout.isTTY){
 const exit=proofExitCode(result);
 if(exit===0)return null;
 if(exit===1)return terminal?'RunTheClaim: '+result.nextStep:null;
 const cli=invocation==='node review.mjs'?invocation:(invocation==='feature-evidence'?invocation:'runtheclaim');
 const win=process.platform==='win32';
 const show=path=>{
  const command=cli+' --verify-ai-evidence < '+path;
  return win?'cmd.exe /d /v:off /c "'+command+'"':command;
 };
 const lines=['RunTheClaim: '+result.nextStep];
 lines.push('別添の証拠ZIPを同じフォルダーに置いた場合: '+show(knownArchiveFile));
 return lines.join('\n');
}
function assert(ok){if(!ok)throw new Error('replay-mismatch');}
function entry(bytes,name){
 const [offset,length,size]=layout[name];
 const raw=inflateRawSync(bytes.subarray(offset,offset+length),{maxOutputLength:size});
 assert(raw.length===size);
 return {data:JSON.parse(decoder.decode(raw)),sha:digest(raw)};
}
function paired(out,role,request,reply,e1,e2){
 const q=request.data,x=reply.data;
 assert(q.kind===out.kind&&q.run===out.run&&x.run===q.run&&q.scenario==='locker'&&x.scenario===q.scenario&&
   q.role===role&&x.role===role&&x.nonce===q.nonce&&q.issued<=x.sent&&x.sent<=q.deadline&&
   request.sha===x.requestSha&&request.sha===e1.requestSha&&q.deadline===e1.deadline&&
   request.sha===e2.requestSha&&reply.sha===e2.replySha&&x.sent===e2.sent);
}
const tally=xs=>({pass:xs.filter(x=>x.state==='PASS').length,review:xs.filter(x=>x.state==='REVIEW').length,total:xs.length});
export function recheckArchive(bytes){
 if(!Buffer.isBuffer(bytes))return rejected('COULD_NOT_READ_ARCHIVE');
 if(bytes.length===0)return rejected('EMPTY_STDIN',{receivedBytes:0});
 if(bytes.length<knownArchiveSize)return rejected('INPUT_SIZE_MISMATCH',{receivedBytes:bytes.length});
 if(bytes.length>knownArchiveSize)return rejected('INPUT_TOO_LARGE');
 if(digest(bytes)!==knownArchiveSha)return rejected('DIFFERENT_ARCHIVE');
 try{
  const e=Object.fromEntries(Object.keys(layout).map(k=>[k,entry(bytes,k)]));
  const s=getScenario('locker');
  const out=e.result.data,t=e.start.data,v=e.verifyRequest.data.payload,c=e.control.data,
    seal=e.seal.data,summary=e.summary.data,q=e.makerRequest.data,st=e.status.data;
  assert(out.kind==='runtheclaim.ai-demo.23'&&out.release==='0.5.0-stdio.23'&&out.scenario==='locker'&&
    out.status==='PASS'&&out.providerCalls===0&&summary.providerCalls===0&&st.status===out.status&&st.run===out.run&&
    t.run===out.run&&q.run===out.run&&c.run!==out.run&&seal.scenario==='locker'&&
    seal.release===out.release&&seal.sourceArchive.sha256===sourceSha&&seal.npmArchive.sha256===tgzSha&&
    Date.parse(seal.sealedAtUTC)<t.started&&t.started<=q.issued&&
    [out,t,seal,c].every(x=>x.oracleSha===s.pin&&x.baseSha===s.baseSha)&&[out,t,st,c].every(x=>x.policySha===s.policySha));
  const phases=['before-review','maker-request','maker-accepted','fixed-retest','verify-request','verify-accepted','final'];
  const events=out.events;
  assert(same(events.map(x=>x.phase),phases)&&events.at(-1).status==='PASS');
  paired(out,'maker',e.makerRequest,e.makerReply,events[1],events[2]);
  paired(out,'verify',e.verifyRequest,e.verifyReply,events[4],events[5]);
  const times=events.map(x=>Date.parse(x.utc));
  assert(times.every((x,i)=>Number.isFinite(x)&&(i===0||x>=times[i-1]))&&
    e.makerReply.data.sent<=e.verifyRequest.data.issued&&
    q.nonce!==e.verifyRequest.data.nonce&&q.adapter!==e.verifyRequest.data.adapter);
  const before=s.audit(null);
  const plan=s.recipe(e.makerReply.data.output), after=s.audit(plan);
  assert(same(out.plan,plan)&&same(v.plan,plan)&&same(q.payload,s.visible(before))&&
    same(out.before,before)&&same(out.after,after)&&same(v.before,before)&&same(v.after,after));
  const b=tally(before),a=tally(after);
  assert(same(b,{pass:3,review:5,total:8})&&same(a,{pass:8,review:0,total:8})&&
    st.before.pass===b.pass&&st.before.total===b.total&&st.after.pass===a.pass&&st.after.total===a.total&&
    events[3].passed===a.pass&&events[3].total===a.total&&v.oracleSha===s.pin&&v.policySha===s.policySha&&
    e.verifyReply.data.output.decision==='confirm'&&e.verifyReply.data.output.evidenceSha===digest(json({
      scenario:'locker',inputPlanSha:digest(json(plan)),before,after,oracleSha:s.pin,policySha:s.policySha})));
  const ctrl=s.audit(s.recipe(c.plan)),cc=tally(ctrl);
  assert(same(c.before,before)&&same(c.after,ctrl)&&ctrl[0].state==='PASS'&&
    same(cc,{pass:6,review:2,total:8})&&c.status==='HOLD'&&c.reason==='fixed-checks-failed'&&c.providerCalls===0&&
    c.events.every(x=>!x.phase.startsWith('verify-'))&&e.controlStatus.data.status==='HOLD'&&
    summary.live.hashes.result===e.result.sha&&summary.scriptedControl.sha256===e.control.sha);
  return {...mode,status:'ARCHIVED_PROOF_MATCH',archiveSha256:knownArchiveSha,sourceArchiveSha256:sourceSha,
    fixedChecksRerun:true,recordedRoundtrip:{priorStatus:'PASS',before:b,after:a},
    recordedScriptedControl:{priorStatus:'HOLD',visibleExamplePassed:true,after:cc},
    note:'Downloaded synthetic proof rechecked against the frozen local oracle. Not a new AI run, actor identity verification or official provider connection.'};
 }catch{return rejected('LOCAL_REPLAY_DID_NOT_MATCH');}
}
export async function recheckFromStdin(input=process.stdin){
 if(input.isTTY)return rejected('INTERACTIVE_STDIN');
 let timedOut=false;
 const limit=setTimeout(()=>{timedOut=true;input.destroy(new Error('input-ended'));},waitForInputMs);
 const chunks=[];let length=0;
 try{
  for await(const chunk of input){
   length+=chunk.length;
   if(length>knownArchiveSize)return rejected('INPUT_TOO_LARGE');
   chunks.push(chunk);
  }
  if(timedOut)return rejected('INPUT_TIMED_OUT',{receivedBytes:length});
  return recheckArchive(Buffer.concat(chunks,length));
 }catch{
  return timedOut?rejected('INPUT_TIMED_OUT',{receivedBytes:length}):rejected('COULD_NOT_READ_ARCHIVE');
 }finally{clearTimeout(limit);}
}
