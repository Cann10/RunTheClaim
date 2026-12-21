import {test} from 'node:test';
import assert from 'node:assert/strict';
import {closeSync,existsSync,mkdtempSync,openSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {proofJSON,proofInputHint} from './demo/ai-roundtrip/saved-proof.mjs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
const cli=process.env.RTC_QA_PACKED_ENTRY??fileURLToPath(new URL('./review.mjs',import.meta.url));
const archive=new URL('./test-fixtures/RunTheClaim-stdio.23-locker-roundtrip-evidence-private.zip',import.meta.url);
const fixture=existsSync(archive)?readFileSync(archive):null;
const privateOnly=fixture?false:'Original private archive is not distributed';
const wrongArchive=Buffer.alloc(10563,0x41);
const mode='--verify-ai-evidence';
const parseMachineJson=stdout=>{
 assert.doesNotMatch(stdout,/[\u0080-\uffff]/);
 const decoded=new TextDecoder('shift_jis',{fatal:true}).decode(Buffer.from(stdout,'utf8'));
 return JSON.parse(decoded);
};

const run=(t,input,extra=[])=>{
 const dir=mkdtempSync(join(tmpdir(),'rtcae-consumer-'));
 writeFileSync(join(dir,'existing.txt'),'unchanged');
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const env={HOME:dir,TEMP:dir,TMPDIR:dir,LANG:'C.UTF-8'};
 const stdin=typeof input==='number'?{stdio:[input,'pipe','pipe']}:{input};
 const r=spawnSync(process.execPath,[cli,mode,...extra],{cwd:dir,env,...stdin,encoding:'utf8',timeout:12000});
 assert.ifError(r.error);
 assert.deepEqual(readdirSync(dir),['existing.txt']);
 assert.equal(readFileSync(join(dir,'existing.txt'),'utf8'),'unchanged');
 return r;
};
test('cold CLI reads and recomputes only the exact recorded .23 synthetic evidence',{skip:privateOnly},t=>{
 const {status,stdout,stderr}=run(t,fixture);
 assert.equal(status,0,stderr);assert.equal(stderr,'');
 const r=parseMachineJson(stdout);
 assert.equal(createHash('sha256').update(stdout).digest('hex'),'6420960fb47502a176ee48f7df6c7de3c6c5e3c2f80ed956a617c3e451ae2dc9');
 assert.equal(r.status,'ARCHIVED_PROOF_MATCH');
 assert.equal(r.fixedChecksRerun,true);
 assert.deepEqual(r.recordedRoundtrip,{priorStatus:'PASS',before:{pass:3,review:5,total:8},after:{pass:8,review:0,total:8}});
 assert.deepEqual(r.recordedScriptedControl,{priorStatus:'HOLD',visibleExamplePassed:true,after:{pass:6,review:2,total:8}});
 for(const key of ['liveRoundtripStarted','officialProviderVerified','actorIdentityAuthenticated'])assert.equal(r[key],false);
 assert.equal(r.providerCalls,0);
});
test('zero bytes are a missing input, not a different successful-looking archive',t=>{
 const r=run(t,Buffer.alloc(0));
 assert.equal(r.status,2,r.stderr);
 const x=parseMachineJson(r.stdout);
 assert.equal(x.status,'ARCHIVE_NOT_VERIFIED');assert.equal(x.reason,'EMPTY_STDIN');
 assert.equal(x.nextStep,'入力が0バイトです。実証ZIPを展開せず、ファイルを渡してください。');
 assert.match(r.stderr,/入力が0バイトです/);
 assert.equal(x.receivedBytes,0);
 assert.deepEqual(x.expectedArchive,{filename:'RunTheClaim-stdio.23-locker-roundtrip-evidence-private.zip',bytes:10563});
 assert.match(r.stderr,/--verify-ai-evidence < RunTheClaim-stdio\.23-locker-roundtrip-evidence-private\.zip/);
});
test('short, modified, and excess bytes report specific archive mismatches',t=>{
 const bad=Buffer.from(fixture??wrongArchive);bad[bad.length-24]^=1;
 for(const [input,reason,received] of [
   [wrongArchive.subarray(0,wrongArchive.length-1),'INPUT_SIZE_MISMATCH',10562],
   [bad,'DIFFERENT_ARCHIVE',undefined],
   [Buffer.concat([wrongArchive,Buffer.alloc(1)]),'INPUT_TOO_LARGE',undefined],
 ]){
  const r=run(t,input);
  assert.equal(r.status,1,r.stderr);
  const x=parseMachineJson(r.stdout);
  assert.equal(x.status,'ARCHIVE_NOT_VERIFIED');
  assert.equal(x.reason,reason);
  assert.equal(x.receivedBytes,received);
  assert.equal(x.expectedArchive.bytes,10563);
  if(reason==='INPUT_SIZE_MISMATCH')assert.equal(x.nextStep,'データの長さが違います。.23の実証ZIPを展開・変換せずに渡してください。');
  assert.equal(r.stderr,'');
  assert.doesNotMatch(r.stdout,/ARCHIVED_PROOF_MATCH|recordedRoundtrip|fixedChecksRerun/);
 }
});
test('never accept even the exact complete ZIP bytes while input is still open',{timeout:15000,skip:privateOnly},async t=>{
 const dir=mkdtempSync(join(tmpdir(),'rtcae-noeof-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const started=performance.now();
 const child=spawn(process.execPath,[cli,mode],{cwd:dir,env:{HOME:dir,LANG:'C.UTF-8'},stdio:['pipe','pipe','pipe']});
 const closed=once(child,'close');
 const watchdog=setTimeout(()=>child.kill(),12500);
 let stdout='',stderr='';
 child.stdout.setEncoding('utf8').on('data',s=>stdout+=s);
 child.stderr.setEncoding('utf8').on('data',s=>stderr+=s);
 child.stdin.on('error',()=>{});
 try{
  child.stdin.write(fixture); // deliberately do not deliver EOF
  const [exit,signal]=await closed;
  assert.equal(signal,null);assert.equal(exit,2,stdout+stderr);
  const result=parseMachineJson(stdout);
  assert.equal(result.reason,'INPUT_TIMED_OUT');
  assert.equal(result.receivedBytes,10563);
  assert.equal(result.status,'ARCHIVE_NOT_VERIFIED');
  assert.ok(performance.now()-started>=7000,'positive or error was emitted before the bounded wait');
  assert.match(stderr,/--verify-ai-evidence </);
  assert.deepEqual(readdirSync(dir),[]);
 }finally{clearTimeout(watchdog);child.stdin.destroy();}
});
test('this mode rejects filenames/options and never echoes unknown input bytes',t=>{
 const unwanted='SYNTHETIC-DO-NOT-LOG';
 const raw=run(t,Buffer.from(unwanted));
 assert.equal(raw.status,1);
 assert.ok(!(raw.stdout+raw.stderr).includes(unwanted));
 // Match the documented `< archive.zip`. The CLI must reject bad arguments
 // without reading stdin; spawnSync's own pipe writer can legitimately get EPIPE.
 const dir=mkdtempSync(join(tmpdir(),'rtcae-input-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const data=Buffer.from(wrongArchive);data.write(unwanted);
 const source=join(dir,'input.zip');writeFileSync(source,data);
 const fd=openSync(source,'r');
 try{
  const args=run(t,fd,['../../outside.zip']);
  assert.equal(args.status,2);assert.equal(args.signal,null);assert.equal(args.stdout,'');
  assert.match(args.stderr,/--verify-ai-evidence < archive\.zip/);assert.ok(!args.stderr.includes(unwanted));
  assert.deepEqual(readFileSync(fd),data,'redirected stdin must remain completely unread');
 }finally{closeSync(fd);}
});

test('a bad evidence option exits without waiting for a pipe producer to send EOF',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'rtcae-invalid-pipe-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const unknown='--SYNTHETIC-UNKNOWN-OPTION';
 const child=spawn(process.execPath,[cli,mode,unknown],{cwd:dir,env:{HOME:dir,TEMP:dir,TMPDIR:dir,LANG:'C.UTF-8'},
  stdio:['pipe','pipe','pipe'],timeout:6000}); // shorter than the valid-input timeout of 8 s
 const closed=once(child,'close');
 let stdout='',stderr='';
 child.stdout.setEncoding('utf8').on('data',s=>stdout+=s);
 child.stderr.setEncoding('utf8').on('data',s=>stderr+=s);
 try{
  // Keep the writer open: argument rejection must not depend on data or EOF.
  const [exit,signal]=await closed;
  assert.equal(signal,null);assert.equal(exit,2);assert.equal(stdout,'');
  assert.match(stderr,/--verify-ai-evidence < archive\.zip/);assert.ok(!stderr.includes(unknown));assert.deepEqual(readdirSync(dir),[]);
 }finally{child.stdin.destroy();}
});

test('machine escapes preserve BMP and astral text, and terminal guidance stays readable',()=>{
 const text='証拠が一致しません 🧪';
 assert.deepEqual(parseMachineJson(proofJSON({nextStep:text})),{nextStep:text});
 const neg={status:'ARCHIVE_NOT_VERIFIED',reason:'DIFFERENT_ARCHIVE',nextStep:text};
 assert.equal(proofInputHint(neg,'node review.mjs',true),'RunTheClaim: '+text);
 assert.equal(proofInputHint(neg,'node review.mjs',false),null);
});
