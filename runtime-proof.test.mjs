import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('.',import.meta.url));
const cli=join(root,'review.mjs');
function temp(t) {
  const path=realpathSync(mkdtempSync(join(tmpdir(),'rtc-proof-')));
  t.after(()=>rmSync(path,{force:true,recursive:true}));
  return path;
}
function run(cwd,args,want,{noChild=false}={}){
  const flags=noChild?['--permission','--allow-fs-read='+root,'--allow-fs-read='+cwd,'--allow-fs-write='+cwd]:[];
  const result=spawnSync(process.execPath,[...flags,cli,...args],{cwd,env:{},encoding:'utf8',timeout:15000});
  assert.ifError(result.error);
  assert.equal(result.status,want,result.stderr+result.stdout);
  return result;
}
const counts=(pass,review,unverified)=>({pass,review,unverified});
test('real extra measurement on the same fixed CSV is the only stage that closes the scope',t=>{
  const cwd=temp(t);
  const proof=JSON.parse(run(cwd,['--demo-proof','--json'],0).stdout);
  assert.equal(proof.declared,3);
  assert.equal(proof.repair,'scripted');
  assert.equal(proof.samePairChecks,true);
  assert.equal(proof.overall,'PASS');
  assert.deepEqual(Object.values(proof.stages).map(stage=>[stage.overall,stage.counts]),[
    ['HOLD',counts(1,1,1)],['HOLD',counts(2,0,1)],['HOLD',counts(2,0,1)],['PASS',counts(3,0,0)]]);
  assert.equal(proof.participation.evidenceAddedByStatement,false);
  assert.equal(proof.participation.priorPairRetained,true);
  assert.equal(proof.cases[0].before.error,'TypeError');
  assert.equal(proof.cases[0].before.exitCode,1);
  assert.equal(proof.cases[1].before.actual,3);
  for(const row of proof.cases.slice(0,2))assert.deepEqual(row.afterExtra,row.retest);
  assert.deepEqual(proof.cases[2].afterExtra,{status:'PASS',reason:'matched',actual:0,exitCode:0,assertions:1});
  const e=proof.evidence;
  assert.match(e.declaredScopeSha256,/^[a-f0-9]{64}$/);
  assert.equal(e.afterFixtureSha256,e.extraFixtureSha256);
  assert.notEqual(e.beforeFixtureSha256,e.afterFixtureSha256);
  assert.notEqual(e.originalChecksSha256,e.extraCheckerSha256);
  assert.notEqual(e.originalPolicySha256,e.declaredScopeSha256);
});

test('no extra run can neither use an author statement nor read the saved positive walkthrough',t=>{
  const cwd=temp(t);
  const held=JSON.parse(run(cwd,['--demo-proof','--hold-only','--json'],1).stdout);
  assert.deepEqual(held.stages.afterExtra.counts,counts(2,0,1));
  assert.equal(held.participation.extraAttempted,false);
  assert.equal(held.participation.extraObserved,false);
  assert.deepEqual(held.cases[2].afterExtra,{status:'UNVERIFIED',reason:'not_requested'});
  assert.equal(held.evidence.extraFixtureSha256,undefined);
  run(cwd,['--demo-proof','--hold-only','--report','hold.html'],1);
  const hold=readFileSync(join(cwd,'hold.html'),'utf8');
  assert.match(hold,/この出力は追加検査なしで作成/);
  assert.doesNotMatch(hold,/実測0件|追加したのは|条件のみ）：PASS|3\/3 条件合格/);
});
test('with process creation disabled no positive result will be recovered from the packaged HTML',t=>{
  const cwd=temp(t);
  const denied=JSON.parse(run(cwd,['--demo-proof','--json'],1,{noChild:true}).stdout);
  assert.deepEqual(denied.stages.afterExtra.counts,counts(0,0,3));
  assert.equal(denied.participation.extraAttempted,false);
  assert.equal(denied.participation.priorPairRetained,false);
  assert.equal(denied.participation.extraObserved,false);
  assert.equal(denied.evidence.afterFixtureSha256,undefined);
  assert.deepEqual(denied.cases[2].afterExtra,{status:'UNVERIFIED',reason:'prior_pair_not_confirmed'});
  run(cwd,['--demo-proof','--report','blocked.html'],1,{noChild:true});
  const html=readFileSync(join(cwd,'blocked.html'),'utf8');
  assert.match(html,/追加検査は行いませんでした/);
  assert.doesNotMatch(html,/実測0件|実測を保持|条件のみ）：PASS|付属例の試験だけを実行/);
});
test('browser HTML matches the bundled real run, with a native disclosure and no execution resources',t=>{
  const cwd=temp(t), name='証拠 の閲覧.html';
  run(cwd,['--demo-proof','--report',name],0);
  const html=readFileSync(join(cwd,name),'utf8');
  assert.equal(html,readFileSync(new URL('./docs/csv-proof-walkthrough.html',import.meta.url),'utf8'));
  const top=html.match(/<header>[\s\S]*?<\/header>/)[0];
  assert.match(top,/HOLD.*全件空欄はまだ未確認/s);
  assert.doesNotMatch(top,/>PASS<|実測0件/);
  assert.match(html,/<details id="extra-results"><summary[^>]*>保存済みの追加結果を見る/);
  assert.match(html,/期待0件。実測0件。/);
  assert.match(html,/script-src 'none'/);
  assert.doesNotMatch(html,/<(?:script|form|img|iframe|object|embed|link)\b|https?:\/\/|\b(?:src|action)\s*=/i);
  run(cwd,['--demo-proof','--report',name],2,{noChild:true});
  assert.equal(readFileSync(join(cwd,name),'utf8'),html);
});
test('argument errors produce no files and locale output stays distinct from evidence',t=>{
  const cwd=temp(t);
  assert.match(run(cwd,['--demo-proof','--en'],0).stdout,/same fixed version, normal exit, expected 0, got 0/);
  assert.match(run(cwd,['--help'],0,{noChild:true}).stdout,/--demo-proof \[--hold-only\]/);
  for(const args of [['--hold-only','--hold-only'],['--json','--hold-only'],['--en','--json'],
    ['--report','--json'],['--report','wrong.txt'],['--hold-only','--report','wrong.txt'],['other.json']]){
    assert.equal(run(cwd,['--demo-proof',...args],2,{noChild:true}).stdout,'');
  }
  assert.equal(existsSync(join(cwd,'wrong.txt')),false);
  writeFileSync(join(cwd,'keep.html'),'unchanged');
  run(cwd,['--demo-proof','--hold-only','--report','keep.html'],2,{noChild:true});
  assert.equal(readFileSync(join(cwd,'keep.html'),'utf8'),'unchanged');
});
