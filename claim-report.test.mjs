import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,realpathSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {verify} from './claims.mjs';

const root=dirname(fileURLToPath(import.meta.url)), cli=join(root,'review.mjs');
const partial=join(root,'demo/claims/partial'), claims=join(partial,'claims.json');
const fixed=join(root,'demo/claims/fixed/claims.json');
const example=join(root,'docs/claim-coverage-demo.html');
const canary='PRIVATE-CANARY-path-raw-日本<&>';
function start(t){
  const cwd=mkdtempSync(join(realpathSync(tmpdir()),'rtc-claims-report-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  return cwd;
}
function launch(cwd,args,exit=0,entry=cli,options=[]){
  const p=spawnSync(process.execPath,[...options,entry,...args],{cwd,
    env:{GITHUB_STEP_SUMMARY:join(cwd,'unexpected-ci.md')},encoding:'utf8',timeout:15000});
  assert.ifError(p.error);
  assert.equal(p.status,exit,p.stdout+p.stderr);
  assert.ok(!existsSync(join(cwd,'unexpected-ci.md')));
  return p;
}
function record(cwd,data){
  writeFileSync(join(cwd,'result.json'),JSON.stringify(data));
}
function render(cwd,name='view.html',ids=false){
  launch(cwd,['--claim-report','result.json',name,...(ids?['--show-ids']:[])]);
  const html=readFileSync(join(cwd,name),'utf8');
  assert.match(html,/Content-Security-Policy.*default-src 'none'.*script-src 'none'.*connect-src 'none'/);
  assert.doesNotMatch(html,/<(?:script|iframe|object|embed|img|link|form|input)\b|https?:\/\/|@@import|\burl\s*\(|PRIVATE-CANARY|artifactHash|observedAt|checksHash/);
  return html;
}
function notesAudit(cwd){
  launch(cwd,['--demo','--audit','loop.json']);
  return JSON.parse(readFileSync(join(cwd,'loop.json'),'utf8'));
}

test('all executed fixed notes tests pass but the declared Clear All claim keeps HOLD',t=>{
  const cwd=start(t);
  const saved=JSON.parse(launch(cwd,[],0,join(partial,'checks.mjs')).stdout);
  assert.deepEqual(saved.records.map(r=>r.test.status),['pass','pass','pass','pass','missing','pass']);
  assert.deepEqual(saved.records.filter(r=>r.probe.status==='missing').map(r=>r.id),['clear']);
  const computed=verify(claims,saved);
  const emitted=JSON.parse(launch(cwd,['--claims',claims,'--json'],1).stdout);
  assert.deepEqual(computed.items,emitted.items);
  assert.deepEqual(emitted.counts,{pass:5,review:0,unverified:1});
  assert.equal(emitted.status,'HOLD');
  record(cwd,emitted);
  const html=render(cwd,'shown.html',true);
  const beforeTable=html.split('<table>')[0];
  assert.match(beforeTable,/未確認：clear/);
  assert.match(beforeTable,/自己テスト・独立した動作確認ともに記録なし/);
  launch(cwd,['--quickstart','--report','bundled.html']);
  const sample=readFileSync(join(cwd,'bundled.html'),'utf8');
  assert.equal(sample,readFileSync(example,'utf8'));
  assert.match(sample.split('<table>')[0],/未確認：全削除/);
  assert.match(sample.split('<table>')[0],/自己テスト・独立した動作確認ともに記録なし/);
  assert.doesNotMatch(sample,/<code>clear<\/code>/);
  assert.match(html,/全体は保留（HOLD）/);
  assert.match(html,/<code>clear<\/code>.+未確認.+自己テスト・独立した動作確認ともに記録なし/);
  if(process.platform!=='win32')assert.equal(statSync(join(cwd,'shown.html')).mode&0o077,0);
  const ja=launch(cwd,['--pr-summary','result.json']).stdout.trim();
  const en=launch(cwd,['--pr-summary','result.json','--en']).stdout.trim();
  assert.match(ja,/保留.*合格5・要確認0・未確認1/);
  assert.match(en,/HOLD.*5 passed \/ 0 need review \/ 1 unverified/);
  assert.match(en,/not rerun or independently authenticated/);
  assert.doesNotMatch(ja+'\n'+en,/\bclear\b|\bmint\b/);
});

test('saved valid PASS names its limited scope and omits raw values and IDs by default',t=>{
  const cwd=start(t);
  const data=JSON.parse(launch(cwd,['--claims',fixed,'--json']).stdout);
  const key='private-claim-canary-abc';
  data.items[0].id=key;
  data.items[0].input=canary;
  data.items[0].expected=canary;
  data.items[0].probe.value=canary;
  data.internal={token:canary};
  record(cwd,data);
  const local=render(cwd);
  assert.match(local,/限定範囲で合格（PASS）/);
  assert.match(local,/申告IDは表示していません/);
  assert.doesNotMatch(local,new RegExp(key));
  const explicit=render(cwd,'with-ids.html',true);
  assert.match(explicit,new RegExp('<code>'+key+'</code>'));
  assert.match(explicit,/共有する前に/);
  const snippet=launch(cwd,['--pr-summary','result.json']).stdout;
  assert.doesNotMatch(snippet,new RegExp(key+'|PRIVATE-CANARY'));
});

test('trusted demo shows first and last records without calling saved data a new run',t=>{
  const cwd=start(t),data=notesAudit(cwd);
  assert.deepEqual(data.history.map(r=>r.counts),[{pass:1,review:4,unverified:1},{pass:6,review:0,unverified:0}]);
  record(cwd,data);
  const html=render(cwd,'previous.html',true);
  assert.match(html,/初回の記録/);
  assert.match(html,/<code>save<\/code>.+要確認.+合格/);
  assert.match(html,/<code>clear<\/code>.+未確認.+合格/);
  assert.match(html,/アプリの再実行、記録の出所・改変の確認はしていません/);
});

test('observed mismatches lead over other review items; a second unknown does not disappear',t=>{
  const cwd=start(t),broken=join(root,'demo/claims/broken/claims.json');
  const observed=JSON.parse(launch(cwd,['--claims',broken,'--json'],1).stdout);
  assert.deepEqual(observed.counts,{pass:1,review:4,unverified:1});
  record(cwd,observed);
  const top=render(cwd).split('<table>')[0];
  assert.match(top,/要確認の例：申告 [0-9]+/);
  assert.match(top,/動作が期待と不一致/);
  assert.match(top,/未確認も1件あります。未確認は未実装・不具合と断定しません/);
  assert.doesNotMatch(top,/<code>save|<code>clear/);
});

test('an interrupted latest attempt exposes previous records without presenting approval',t=>{
  const cwd=start(t),x=notesAudit(cwd);
  record(cwd,{...x,status:'HOLD',reason:'timeout',history:x.history.slice(0,1)});
  const html=render(cwd);
  assert.match(html,/全体は保留（HOLD）/);
  assert.match(html,/直近の試行は記録なし/);
  assert.match(html,/合格1・要確認4・未確認1/);
  assert.doesNotMatch(html,/限定範囲で合格（PASS）/);
  assert.match(launch(cwd,['--pr-summary','result.json']).stdout,/件数は最後に記録できた検証/);
});

test('an audit without records does not print a fake all-zero scope or any rows',t=>{
  const cwd=start(t);
  record(cwd,{schema:1,status:'HOLD',reason:'permission',repairs:0,history:[]});
  const html=render(cwd);
  assert.match(html,/有効な検証記録なし/);
  assert.doesNotMatch(html,/<table|申告0件/);
  assert.match(launch(cwd,['--pr-summary','result.json','--en']).stdout,/no usable check record/);
});

test('false green labels, missing raw observations and malformed row counts are refused',t=>{
  const cwd=start(t), data=JSON.parse(launch(cwd,['--claims',fixed,'--json']).stdout);
  const changes=[
    r=>{r.test.assertions=0;},
    r=>{r.test.status='missing';r.test.assertions=0;},
    r=>{r.probe={status:'missing'};},
    r=>{r.probe={status:'observed'};},
    r=>{r.probe.value='different-from-expected';},
    r=>{r.reason='missing_probe';},
    r=>{r.id='private<script>inject';},
  ];
  for(const mutate of changes){
    const x=structuredClone(data);
    mutate(x.items[0]);
    record(cwd,x);
    const e=launch(cwd,['--claim-report','result.json','false.html'],2);
    assert.ok(!existsSync(join(cwd,'false.html')));
    assert.doesNotMatch(e.stderr,/private<script>/);
    assert.equal(launch(cwd,['--pr-summary','result.json'],2).stdout,'');
  }
  const audit=notesAudit(cwd);
  const observed=audit.history.at(-1).verified[0];
  observed.expected='[private]';
  observed.probe.value='[private]';
  record(cwd,audit);
  assert.match(launch(cwd,['--pr-summary','result.json']).stdout,/限定範囲で合格/);
  observed.probe.value='not-the-same-mask';
  record(cwd,audit);
  launch(cwd,['--claim-report','result.json','false.html'],2);
  assert.ok(!existsSync(join(cwd,'false.html')));
});

test('corrupt scope, mismatched round count or duplicate ID cannot form before/after rows',t=>{
  const cwd=start(t),data=notesAudit(cwd);
  for(const mutate of [
    x=>{x.history[1].policyHash='0'.repeat(64);},
    x=>{x.history[1].checksHash='0'.repeat(64);},
    x=>{x.history[1].verified[1].id=x.history[1].verified[0].id;},
    x=>{x.history[0].verified[0].status='UNVERIFIED';},
    x=>{x.history[0].counts.review=3;},
    x=>{x.history[1].passed=[];},
  ]){
    const x=structuredClone(data);mutate(x);record(cwd,x);
    launch(cwd,['--claim-report','result.json','invalid.html'],2);
    assert.ok(!existsSync(join(cwd,'invalid.html')));
  }
});

test('counts-only input remains on the old report path and cannot invent claim rows',t=>{
  const cwd=start(t);
  writeFileSync(join(cwd,'result.json'),launch(cwd,['--claims',fixed,'--json']).stdout);
  const aggregate=launch(cwd,['--summary','result.json','--json']).stdout;
  writeFileSync(join(cwd,'counts.json'),aggregate);
  launch(cwd,['--claim-report','counts.json','no.html'],2);
  launch(cwd,['--pr-summary','counts.json'],2);
  launch(cwd,['--report','counts.json','legacy.html']);
  assert.ok(existsSync(join(cwd,'legacy.html')));
  assert.ok(!existsSync(join(cwd,'no.html')));
});

test('invalid flags and existing files never overwrite or trigger a summary write',t=>{
  const cwd=start(t);
  writeFileSync(join(cwd,'result.json'),launch(cwd,['--claims',fixed,'--json']).stdout);
  writeFileSync(join(cwd,'exists.html'),'ORIGINAL');
  const wrong=[
    ['--claim-report','result.json','exists.html'],
    ['--claim-report','result.json','unexpected.html','--ci'],
    ['--claim-report','result.json','unexpected.html','--show-ids','--show-ids'],
    ['--pr-summary','result.json','--show-ids'],
    ['--pr-summary','result.json','--ci'],
  ];
  for(const args of wrong)launch(cwd,args,2);
  assert.equal(readFileSync(join(cwd,'exists.html'),'utf8'),'ORIGINAL');
  assert.ok(!existsSync(join(cwd,'unexpected.html')));
});

test('short PR text does not need write permission, child processes or any project input',t=>{
  const cwd=start(t);
  writeFileSync(join(cwd,'result.json'),launch(cwd,['--claims',claims,'--json'],1).stdout);
  const p=launch(cwd,['--pr-summary','result.json'],0,cli,['--permission','--allow-fs-read='+root,'--allow-fs-read='+cwd]);
  assert.match(p.stdout,/未確認1/);
});
