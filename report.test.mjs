import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=dirname(fileURLToPath(import.meta.url));
const cli=join(root,'review.mjs');
const fixture=join(root,'docs/runtime-report.html');
const raw=join(root,'demo/claims/fixed/claims.json');
const secret='PRIVATE-CANARY<&"\'/非公開>';
function tmp(t){
  const path=mkdtempSync(join(tmpdir(),'runtheclaim-offline-report-'));
  t.after(()=>rmSync(path,{recursive:true,force:true}));
  return path;
}
function run(cwd,args,status=0,path=cli){
  const p=spawnSync(process.execPath,[path,...args],{cwd,env:{},encoding:'utf8',timeout:15000});
  assert.ifError(p.error);
  assert.equal(p.status,status,p.stderr+p.stdout);
  return p;
}
function staticOnly(html){
  assert.match(html,/^<!doctype html>/);
  assert.match(html,/<html lang="ja">/);
  assert.match(html,/Content-Security-Policy.*default-src 'none'.*script-src 'none'.*connect-src 'none'/);
  assert.doesNotMatch(html,/<(?:script|iframe|object|embed|img|link|form|input)\b|https?:\/\/|@\s*import|\burl\s*\(/i);
  assert.doesNotMatch(html,/PRIVATE-CANARY|非公開>|\/workspace\/|\/home\/|artifactHash|policyHash|observedAt|checksHash/);
}
test('real CLI run produces a portable report backed by the bundled red and green checks',t=>{
  const dir=tmp(t), p=join(dir,'a report.html');
  const stdout=run(dir,['--demo-runtime','--report','a report.html']).stdout;
  const exists=readFileSync(p,'utf8');
  staticOnly(exists);
  assert.equal(exists,readFileSync(fixture,'utf8'),'the distributed example is real output from the same fixed check');
  assert.match(stdout,/2\/2合格/);
  assert.match(stdout,/HTMLを保存/);
  assert.match(exists,/修正役は台本/);
  assert.match(exists,/TypeError/);
  assert.match(exists,/アプリ終了コード1/);
  assert.match(exists,/試した2条件は合格/);
  assert.match(exists,/期待2件、実測2件/);
  assert.match(exists,/空欄なしも期待3件・実測3件/);
  assert.match(exists,/独立チェックと合格条件は同じ/);
  if(process.platform!=='win32')assert.equal(statSync(p).mode&0o077,0);
});
test('saved demo JSON is only a saved summary; its tag is not live provenance',t=>{
  const cwd=tmp(t);
  const before=run(cwd,['--demo-runtime','--audit','first.json']).stdout;
  assert.match(before,/TypeError/);
  const data=JSON.parse(readFileSync(join(cwd,'first.json'),'utf8'));
  data.comment=secret;
  data.history[0].differences[0].input=secret;
  writeFileSync(join(cwd,'first.json'),JSON.stringify(data));
  run(cwd,['--report','first.json','saved.html']);
  const html=readFileSync(join(cwd,'saved.html'),'utf8');
  staticOnly(html);
  assert.match(html,/アプリの再実行も、記録の発行元や改変の確認もしていません/);
  assert.match(html,/初回/);
  assert.match(html,/再検証 1/);
  assert.doesNotMatch(html,/TypeError|修正役は台本|実測2件|アプリは実際に実行/);
});
test('generic PASS and HOLD keep useful counts and omit opaque inputs and claim identifiers',t=>{
  const cwd=tmp(t);
  const good=JSON.parse(run(cwd,['--claims',raw,'--json']).stdout);
  good.items[0]={...good.items[0],id:'private-claim-sentinel',expected:secret,input:secret,
    probe:{status:'observed',value:secret},trace:'./secret/readme.txt'};
  writeFileSync(join(cwd,'record.json'),JSON.stringify(good));
  run(cwd,['--report','record.json','pass.html']);
  const pass=readFileSync(join(cwd,'pass.html'),'utf8');
  staticOnly(pass);
  assert.match(pass,/記録された条件は合格/);
  assert.doesNotMatch(pass,/secret\/readme|private-claim-sentinel|<script/);
  const partial=join(root,'demo/claims/partial/claims.json');
  const unresolved=JSON.parse(run(cwd,['--claims',partial,'--json'],1).stdout);
  unresolved.items[0].input=secret;
  writeFileSync(join(cwd,'record.json'),JSON.stringify(unresolved));
  const record=run(cwd,['--report','record.json','hold.html']);
  assert.match(record.stdout,/再検証はしていません/);
  const hold=readFileSync(join(cwd,'hold.html'),'utf8');
  staticOnly(hold);
  assert.match(hold,/判定は保留/);
  assert.match(hold,/未確認<\/span><strong>1/);
  assert.doesNotMatch(hold,/アプリは実際に実行/);
  const safe=run(cwd,['--summary','record.json','--json']).stdout;
  writeFileSync(join(cwd,'safe.json'),safe);
  run(cwd,['--report','safe.json','summary.html']);
  const summary=readFileSync(join(cwd,'summary.html'),'utf8');
  assert.equal(summary,hold);
});
test('unknown or contradictory results and existing paths do not produce an erroneous or overwritten report',t=>{
  const cwd=tmp(t);
  const blank={schema:1,status:'HOLD',reason:'permission',repairs:0,history:[]};
  writeFileSync(join(cwd,'blank.json'),JSON.stringify(blank));
  run(cwd,['--report','blank.json','blank.html']);
  const blankHtml=readFileSync(join(cwd,'blank.html'),'utf8');
  assert.match(blankHtml,/有効な記録なし/);
  assert.match(blankHtml,/不具合とは断定しません/);
  for(const value of [
    'malformed',
    {schema:1,status:'PASS',reason:'verified',counts:{pass:0,review:0,unverified:0},repairs:0,checks:0},
    {schema:1,status:'PASS',reason:'permission',counts:{pass:2,review:0,unverified:0},repairs:1,checks:2},
    {schema:1,status:'PASS',reason:'verified',counts:null,repairs:1,checks:2},
    {schema:1,status:'HOLD',reason:'evidence',counts:{pass:0,review:0,unverified:10000},repairs:null,checks:null},
  ]){
    writeFileSync(join(cwd,'bad.json'),typeof value==='string'?value:JSON.stringify(value));
    run(cwd,['--report','bad.json','good.html'],2);
    assert.equal(existsSync(join(cwd,'good.html')),false);
  }
  for(const args of [['--demo-runtime','--report','blank.html'],['--report','blank.json','blank.html'],
    ['--demo-runtime','--report','bad.txt'],['--demo','--report','demo-old.html']]){
    const refusal=run(cwd,args,2);
    assert.doesNotMatch(refusal.stdout,/TypeError|実際に実行/,'invalid destination is checked before a demo');
  }
  assert.equal(readFileSync(join(cwd,'blank.html'),'utf8'),blankHtml);
});
test('a missing bundled runtime fixture produces a HOLD report, never invented red or green evidence',t=>{
  const cwd=tmp(t), copy=join(cwd,'package');
  const files=JSON.parse(readFileSync(join(root,'package.json'),'utf8')).files;
  mkdirSync(copy);
  for(const f of files){
    if(f==='demo/runtime/broken/labels.mjs')continue;
    cpSync(join(root,f),join(copy,f),{recursive:true});
  }
  run(cwd,['--demo-runtime','--report','not-verified.html'],1,join(copy,'review.mjs'));
  const html=readFileSync(join(cwd,'not-verified.html'),'utf8');
  staticOnly(html);
  assert.match(html,/判定は保留/);
  assert.doesNotMatch(html,/TypeError|実測2件|アプリは実際に実行/);
});

