import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=dirname(fileURLToPath(import.meta.url));
const sample=join(root,'docs/runtime-report.html');
function start(t){
  const path=realpathSync(mkdtempSync(join(tmpdir(),'rtc-replay-proof-')));
  t.after(()=>rmSync(path,{recursive:true,force:true}));
  return path;
}
function run(cwd,args,exit=0,checkout=root,permissions=[]){
  const processEnv={RTC_FAKE_TEST_SECRET:'sensitive-canary-never-copied',CODEX_HOME:join(cwd,'unreadable-test-home')};
  const p=spawnSync(process.execPath,[...permissions,join(checkout,'scripts/reproduce-offline.mjs'),...args],
    {cwd,env:processEnv,encoding:'utf8',timeout:16000});
  assert.ifError(p.error);assert.equal(p.status,exit,p.stdout+p.stderr);
  assert.doesNotMatch(p.stdout+p.stderr,/sensitive-canary-never-copied/);
  return p;
}
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function readProof(cwd,leaf){
  const dir=join(cwd,leaf);
  const html=readFileSync(join(dir,'runtime-report.html'));
  const summary=readFileSync(join(dir,'review-summary.txt'));
  const manifest=JSON.parse(readFileSync(join(dir,'manifest.json'),'utf8'));
  assert.deepEqual(readdirSync(dir).sort(),['manifest.json','review-summary.txt','runtime-report.html']);
  assert.deepEqual(manifest.files,{'runtime-report.html':digest(html),'review-summary.txt':digest(summary)});
  const text=html.toString()+summary.toString()+JSON.stringify(manifest);
  for(const forbidden of [cwd,'sensitive-canary-never-copied','unreadable-test-home','artifactHash','observedAt','stackTrace','Authorization:'])
    assert.ok(!text.includes(forbidden),forbidden);
  assert.match(html.toString(),/Content-Security-Policy.*default-src 'none'.*script-src 'none'.*connect-src 'none'/);
  assert.doesNotMatch(html.toString(),/<(?:script|iframe|object|embed|img|link|form|input)\b|https?:\/\/|@import|\burl\s*\(/i);
  return {dir,html,summary:summary.toString(),manifest};
}
test('run once: one coherent proof with valid checksums and existing two-case HTML',t=>{
  const cwd=start(t);
  const p=run(cwd,['--out','demo-evidence']);
  assert.match(p.stdout,/試した2条件は合格/);
  const {html,summary,manifest}=readProof(cwd,'demo-evidence');
  assert.deepEqual(html,readFileSync(sample));
  assert.match(html.toString(),/付属CSVデモ｜修正役は台本/);
  assert.match(html.toString(),/合格は、この記録で試した条件だけ/);
  assert.match(summary,/期待2・実測2.*期待3・実測3/);
  assert.match(summary,/修正役は台本。公式AIへの接続.*承認ではありません/);
  assert.equal(manifest.packageVersion,JSON.parse(readFileSync(join(root,'package.json'))).version);
  assert.equal(manifest.verdict,'PASS');assert.equal(manifest.sameIndependentChecks,true);
  assert.deepEqual(manifest.recordedRounds,[{pass:1,review:1,unverified:0},{pass:2,review:0,unverified:0}]);
  assert.match(manifest.checkerSha256,/^[a-f0-9]{64}$/);
  assert.notEqual(manifest.beforeFixtureSha256,manifest.afterFixtureSha256);
  assert.deepEqual(manifest.notVerified,['native_windows','official_codex_claude_code_orca','other_projects_or_inputs','human_time_saved']);
});
test('no arguments, help and invalid arguments cannot write a file or start a child',t=>{
  const cwd=start(t), restricted=['--permission','--allow-fs-read='+root,'--allow-fs-read='+cwd];
  for(const params of [[],['--help']])assert.match(run(cwd,params,0,root,restricted).stdout,/使い方/);
  for(const params of [['--out'],['--out','../escape'],['--out',cwd],['--out','x space'],['--out','NUL'],
    ['--out','x','--runner']])assert.match(run(cwd,params,2,root,restricted).stderr,/半角/);
  assert.deepEqual(readdirSync(cwd),[]);
});
test('a repeat and pre-existing file are refused without changing any bytes',t=>{
  const cwd=start(t);
  run(cwd,['--out','once']);
  const before=readProof(cwd,'once');
  const exact=readFileSync(join(before.dir,'manifest.json'));
  writeFileSync(join(cwd,'sentinel'),'original');
  const noChildren=['--permission','--allow-fs-read='+root,'--allow-fs-read='+cwd,'--allow-fs-write='+cwd];
  for(const name of ['once','sentinel'])assert.match(run(cwd,['--out',name],2,root,noChildren).stderr,/上書きしません/);
  const after=readProof(cwd,'once');
  assert.deepEqual(after.html,before.html);
  assert.equal(after.summary,before.summary);
  assert.deepEqual(readFileSync(join(after.dir,'manifest.json')),exact);
  assert.equal(readFileSync(join(cwd,'sentinel'),'utf8'),'original');
});
test('a pre-existing symlink is not followed', {skip:process.platform==='win32'},t=>{
  const cwd=start(t);
  mkdirSync(join(cwd,'target'));
  symlinkSync(join(cwd,'target'),join(cwd,'linked'),'dir');
  run(cwd,['--out','linked'],2,root,['--permission','--allow-fs-read='+root,'--allow-fs-read='+cwd,'--allow-fs-write='+cwd]);
  assert.deepEqual(readdirSync(join(cwd,'target')),[]);
});
test('unavailable fixture produces complete safe HOLD files, never a mocked PASS',t=>{
  const cwd=start(t), checkout=join(cwd,'isolated');
  const pkg=JSON.parse(readFileSync(join(root,'package.json')));
  for(const ref of [...pkg.files,'package.json']){
    if(ref!=='demo/runtime/broken/labels.mjs')cpSync(join(root,ref),join(checkout,ref));
  }
  run(cwd,['--out','partial-proof'],1,checkout);
  const {html,summary,manifest}=readProof(cwd,'partial-proof');
  assert.equal(manifest.verdict,'HOLD');assert.equal(manifest.sameIndependentChecks,false);
  assert.equal(Object.hasOwn(manifest,'checkerSha256'),false);
  assert.match(html.toString(),/有効な記録なし/);
  assert.doesNotMatch(html.toString(),/TypeError|試した2条件は合格/);
  assert.match(summary,/保留（HOLD）/);
});
test('disabled child processes preserve an unverified comparison rather than inventing results',t=>{
  const cwd=start(t);
  const restrictions=['--permission','--allow-fs-read='+root,'--allow-fs-read='+cwd,'--allow-fs-write='+cwd];
  const result=run(cwd,['--out','blocked'],1,root,restrictions);
  assert.match(result.stdout,/保留/);
  const {manifest}=readProof(cwd,'blocked');
  assert.equal(manifest.verdict,'HOLD');
  assert.deepEqual(manifest.recordedRounds,[]);
  assert.equal(Object.hasOwn(manifest,'checkerSha256'),false);
  assert.ok(existsSync(join(cwd,'blocked','review-summary.txt')));
});
