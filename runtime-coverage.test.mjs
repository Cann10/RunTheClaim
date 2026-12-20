import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('.',import.meta.url));
const cli=join(root,'review.mjs');
function temp(t){
  const cwd=realpathSync(mkdtempSync(join(tmpdir(),'rtc-coverage-')));
  t.after(()=>rmSync(cwd,{force:true,recursive:true}));
  return cwd;
}
function run(cwd,args,code,{noChild=false}={}){
  const limits=noChild?['--permission','--allow-fs-read='+root,'--allow-fs-read='+cwd]:[];
  const result=spawnSync(process.execPath,[...limits,cli,...args],{cwd,env:{},encoding:'utf8',timeout:15000});
  assert.ifError(result.error);
  assert.equal(result.status,code,result.stderr+result.stdout);
  return result;
}

test('a real CSV exception and two verified cases still leave the wider declared scope on hold',t=>{
  const cwd=temp(t);
  const narrow=JSON.parse(run(cwd,['--demo-runtime','--json'],0).stdout);
  const declared=JSON.parse(run(cwd,['--demo-coverage','--json'],1).stdout);
  assert.equal(declared.overall,'HOLD');
  assert.equal(declared.repair,'scripted');
  assert.equal(declared.declared,3);
  assert.equal(declared.sameChecks,true);
  assert.deepEqual(declared.recorded,{before:true,after:true});
  assert.deepEqual(declared.counts,{
    before:{pass:1,review:1,unverified:1},after:{pass:2,review:0,unverified:1},
  });
  assert.equal(declared.cases[0].before.error,'TypeError');
  assert.equal(declared.cases[0].before.exitCode,1);
  assert.deepEqual(declared.cases.slice(0,2).map(entry=>[entry.expected,entry.after.actual]),[[2,2],[3,3]]);
  const extra=declared.cases.at(-1);
  assert.deepEqual([extra.id,extra.expected],['all-fields-blank',0]);
  assert.deepEqual(extra.after,{status:'UNVERIFIED',reason:'not_checked_by_fixture'});
  assert.deepEqual(declared.next,['all-fields-blank']);
  assert.equal(narrow.history[0].checksHash,declared.checksSha256);
  assert.equal(narrow.history[1].checksHash,declared.checksSha256);
  assert.equal(narrow.history[0].policyHash,declared.checkedRuleSha256);
  assert.equal(narrow.history[1].policyHash,declared.checkedRuleSha256);
  assert.equal(narrow.history[0].artifactHash,declared.beforeFixtureSha256);
  assert.equal(narrow.history[1].artifactHash,declared.afterFixtureSha256);
  assert.notEqual(declared.beforeFixtureSha256,declared.afterFixtureSha256);
});

test('static HTML reveals the reason beside HOLD and never runs or loads another resource',t=>{
  const cwd=temp(t), file='CSV 確認結果.html';
  const result=run(cwd,['--demo-coverage','--report',file],1);
  assert.match(result.stdout,/全体は保留（HOLD）｜実施した2条件は合格/);
  assert.match(result.stdout,/HTMLを保存/);
  const html=readFileSync(join(cwd,file),'utf8');
  const hero=html.match(/<header>[\s\S]*?<\/header>/)[0];
  assert.match(hero,/実施した2条件は合格。全体は保留/);
  assert.match(hero,/すべて空欄のCSVは未確認/);
  assert.match(html,/TypeError・アプリ終了1/);
  assert.match(html,/期待2件／実測2件/);
  assert.match(html,/期待3件／実測3件/);
  assert.equal((html.match(/テスト未実施/g)??[]).length,2);
  assert.match(html,/正常終了して0件/);
  assert.match(html,/修正役は台本/);
  for(const directive of ["default-src 'none'","script-src 'none'","connect-src 'none'"])
    assert.ok(html.includes(directive));
  assert.doesNotMatch(html,/<(?:script|iframe|object|embed|form|img|link)\b|https?:\/\/|\b(?:src|action)\s*=/i);
  const blocked=run(cwd,['--demo-coverage','--report',file],2,{noChild:true});
  assert.equal(blocked.stdout,'');
  assert.match(blocked.stderr,/既存のHTMLは上書きしません/);
  assert.equal(readFileSync(join(cwd,file),'utf8'),html);
});

test('an unobserved run under a no-child policy does not inherit any positive result',t=>{
  const cwd=temp(t);
  const result=run(cwd,['--demo-coverage','--json'],1,{noChild:true});
  const data=JSON.parse(result.stdout);
  assert.equal(data.overall,'HOLD');
  assert.deepEqual(data.recorded,{before:false,after:false});
  assert.equal(data.sameChecks,false);
  assert.deepEqual(data.counts.after,{pass:0,review:0,unverified:3});
  assert.equal(data.checksSha256,undefined);
  assert.equal(existsSync(join(cwd,'csv-coverage.html')),false);
});

test('English, help and invalid invocations stay distinct from a coverage result',t=>{
  const cwd=temp(t);
  assert.match(run(cwd,['--demo-coverage','--en'],1).stdout,/Overall HOLD \| 2 checked cases passed; 1 of 3 declared cases was not run/);
  assert.match(run(cwd,['--help'],0,{noChild:true}).stdout,/--demo-coverage.*HOLD is expected/);
  for(const args of [['--json','--en'],['--report','--json'],['--report','bad.txt'],['external.json']]){
    const p=run(cwd,['--demo-coverage',...args],2,{noChild:true});
    assert.equal(p.stdout,'');
  }
  assert.equal(existsSync(join(cwd,'bad.txt')),false);
});
