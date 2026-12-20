// Source-release smoke. Runs the project's two pinned fictional demos only;
// no arbitrary entrypoint, provider, npm network operation, or user config.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const cli=fileURLToPath(new URL('../review.mjs',import.meta.url));
const cwd=mkdtempSync(join(tmpdir(),'rtc-offline-smoke-'));
function run(args,status){
  const c=spawnSync(process.execPath,[cli,...args],{cwd,env:{},stdio:['ignore','pipe','pipe'],encoding:'utf8',timeout:15000});
  assert.ifError(c.error);
  assert.equal(c.status,status,c.stderr+c.stdout);
  return c.stdout;
}
try {
  const preview=run(['--quickstart','--report','preview.html'],0);
  assert.match(preview,/合格5・要確認0・未確認1。全体は保留/);
  assert.deepEqual(readFileSync(join(cwd,'preview.html')),readFileSync(new URL('../docs/claim-coverage-demo.html',import.meta.url)));
  console.log('OK 初回の見本：表示成功、申告6件のうち5件合格・1件未確認で保留');
  const notes=JSON.parse(run(['--demo','--json'],0));
  assert.equal(notes.status,'PASS');
  assert.deepEqual(notes.history.map(r=>r.counts.pass),[1,6]);
  console.log('OK 付属メモ実演：同じ範囲の検査 1/6 → 6/6');
  const csv=JSON.parse(run(['--demo-runtime','--json'],0));
  assert.equal(csv.status,'PASS');
  assert.deepEqual(csv.history.map(r=>r.counts.pass),[1,2]);
  assert.equal(csv.history[0].differences[0].probe.error,'TypeError');
  assert.equal(csv.history[0].differences[0].probe.exitCode,1);
  console.log('OK 付属CSV実演：TypeErrorの記録 → 同じ検査 2/2');
  const declared=JSON.parse(run(['--demo-coverage','--json'],1));
  assert.equal(declared.overall,'HOLD');
  assert.equal(declared.sameChecks,true);
  assert.deepEqual(declared.counts.after,{pass:2,review:0,unverified:1});
  assert.deepEqual(declared.next,['all-fields-blank']);
  console.log('OK 付属CSVの申告範囲：同じ2条件は合格、残る全項目空欄は未確認で総合HOLD');
  const expanded=JSON.parse(run(['--demo-proof','--json'],0));
  assert.deepEqual(Object.values(expanded.stages).map(s=>s.counts.pass),[1,2,2,3]);
  assert.equal(expanded.evidence.afterFixtureSha256,expanded.evidence.extraFixtureSha256);
  const withoutExtra=JSON.parse(run(['--demo-proof','--hold-only','--json'],1));
  assert.equal(withoutExtra.participation.extraAttempted,false);
  assert.equal(withoutExtra.stages.afterExtra.counts.unverified,1);
  const visual=run(['--demo-proof','--report','csv-proof.html'],0);
  assert.match(visual,/期待0件／実測0件/);
  assert.deepEqual(readFileSync(join(cwd,'csv-proof.html')),readFileSync(new URL('../docs/csv-proof-walkthrough.html',import.meta.url)));
  console.log('OK CSV追加検査：同じ修正版で全件空欄を実測したときだけ3/3');
  const replay=JSON.parse(run(['--replay-stateink','--json'],1));
  assert.equal(replay.origin,'manual_public_record_transcription');
  assert.equal(replay.stateInkExecuted,false);
  assert.deepEqual(replay.counts,{pass:5,review:1,unverified:1});
  console.log('OK StateInk公開記録の照合：本体やOCRは未実行、追加7条件はHOLD');
  const inputs=['before-stateink.json','after-stateink.json'].map(n=>
    fileURLToPath(new URL('../demo/stateink-comparison/'+n,import.meta.url)));
  const intent=['--transition','qa-link','--expect','qa-b','qa-a'];
  const pair=JSON.parse(run(['--compare-stateink',...inputs,...intent,'--json'],0));
  assert.deepEqual(pair.counts,{pass:3,review:0,unverified:0});
  const reversed=JSON.parse(run(['--compare-stateink',...inputs.toReversed(),...intent,'--json'],1));
  assert.deepEqual(reversed.counts,{pass:1,review:2,unverified:0});
  run(['--compare-stateink',...inputs,...intent,'--report','local-json-pair.html'],0);
  assert.deepEqual(readFileSync(join(cwd,'local-json-pair.html')),readFileSync(new URL('../docs/stateink-comparison-demo.html',import.meta.url)));
  console.log('OK StateInkの正規JSONを未編集で直接照合：指定1本は合格、前後入替は総合HOLD');
  const webBuild=fileURLToPath(new URL('./build-stateink-browser.mjs',import.meta.url));
  const browser=spawnSync(process.execPath,[webBuild,'--check'],{cwd,env:{},encoding:'utf8',timeout:10000});
  assert.ifError(browser.error);
  assert.equal(browser.status,0,browser.stderr+browser.stdout);
  console.log('OK 端末内StateInk比較ページ：CLIと同じ比較核、未編集の見本JSONをピン留めした単体HTML');
  const prep=JSON.parse(run(['--codex-preflight','--json'],1));
  assert.equal(prep.bundledEvidence.matched,11);
  assert.equal(prep.officialCodex.status,'UNVERIFIED');
  assert.equal(prep.officialCodex.model,'NOT_RUN');
  console.log('OK 同梱物照合：11/11。公式Codex接続は未確認');
} finally { rmSync(cwd,{recursive:true,force:true}); }
