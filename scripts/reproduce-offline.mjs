// A single opt-in run of the pinned CSV fixture, not an arbitrary runner.
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {unsupportedNode} from '../engine.mjs';

const usage='使い方: node scripts/reproduce-offline.mjs --out demo-evidence\n付属CSVだけを再検証し、指定した新しいフォルダ名に保存します。';
const absent=()=>({schema:1,status:'HOLD',reason:'evidence',repairs:0,history:[]});
const hash=text=>createHash('sha256').update(text,'utf8').digest('hex');
const resultCounts=({pass,review,unverified})=>({pass,review,unverified});
const finiteReasons=new Set(['verified','permission','evidence','adapter_error','timeout',
  'scope_changed','no_progress','repair_limit','review']);

function proofComplete(audit,pin) {
  if(audit.status!=='PASS'||audit.reason!=='verified'||audit.demo!==pin.tag||
    audit.repairs!==1||audit.history.length!==2)return false;
  const [before,after]=audit.history;
  const pass=(r,id,value)=>r.verified.some(i=>i.id===id&&i.status==='PASS'&&
    i.expected===value&&i.probe.status==='observed'&&i.probe.value===value&&i.test.assertions===1);
  return [before,after].every(r=>r.policyHash===pin.policyHash&&r.checksHash===pin.checksHash&&r.counts.unverified===0)&&
    before.artifactHash===pin.beforeHash&&after.artifactHash===pin.afterHash&&
    before.counts.pass===1&&before.counts.review===1&&after.counts.pass===2&&after.counts.review===0&&
    before.differences.some(i=>i.id==='blank-fields'&&i.status==='REVIEW'&&i.reason==='execution_error'&&
      i.probe.origin==='application_process'&&i.probe.error==='TypeError'&&i.probe.exitCode===1)&&
    pass(before,'normal-fields',3)&&pass(after,'blank-fields',2)&&pass(after,'normal-fields',3);
}
const summaryFor=pass=>[
  pass?'RunTheClaim｜付属CSVの再現：試した2条件は合格（PASS）':'RunTheClaim｜付属CSVの再現：保留（HOLD）',
  pass?'修正前：空欄で TypeError（アプリ終了1）。修正後：同じ独立検査で空欄ありは期待2・実測2、空欄なしは期待3・実測3。':
    '必要な比較を再現できませんでした。未確認の項目を合格には数えません。',
  '付属CSVだけの結果です。修正役は台本。公式AIへの接続、採用やマージの承認ではありません。',
  '',
].join('\n');

async function main(args) {
  if(args.length===0||(args.length===1&&args[0]==='--help')){
    console.log(usage);
    return 0;
  }
  if(args.length!==2||args[0]!=='--out'||!/^[a-zA-Z][a-zA-Z0-9_-]{0,55}$/.test(args[1])||
    /^(?:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])$/i.test(args[1])) {
    console.error(usage+'\n空いているフォルダ名を半角英数字・ハイフン・下線で指定してください。');
    return 2;
  }
  const upgrade=unsupportedNode(process.versions.node,false);
  if(upgrade){console.error('RunTheClaim: '+upgrade);return 2;}
  const out=args[1];
  try { mkdirSync(out,{mode:0o700}); }
  catch {
    console.error('出力先を作れません。既存のファイルやフォルダは上書きしません。新しい名前を指定してください。');
    return 2;
  }

  let report,pin,audit=absent(),complete=false,version;
  try {
    version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version;
    if(!/^\d+\.\d+\.\d+(?:-[a-z0-9.]+)?$/i.test(version))throw new Error();
    const runtime=await import('../demo/runtime/replay.mjs');
    pin=runtime.runtimeProof;
    const {renderReport}=await import('../report.mjs');
    try {
      const observed=await runtime.demo();
      complete=proofComplete(observed,pin);
      if(complete||(observed.status==='HOLD'&&finiteReasons.has(observed.reason)))audit=observed;
      report=renderReport(audit,true);
    } catch {
      audit=absent();complete=false;
      report=renderReport(audit,true);
    }
  } catch {
    console.error('同梱の再現用ファイルを読み込めません。出力は完了していません。');
    return 2;
  }
  const summary=summaryFor(complete);
  const manifest={
    schema:1,
    packageVersion:version,
    example:'bundled_csv_only',
    origin:'local_fixture_attempt_not_illustration',
    repair:'scripted',
    verdict:complete?'PASS':'HOLD',
    reason:audit.reason,
    recordedRounds:audit.history.map(r=>resultCounts(r.counts)),
    sameIndependentChecks:complete,
    ...(complete?{testRuleSha256:pin.policyHash,checkerSha256:pin.checksHash,
      beforeFixtureSha256:pin.beforeHash,afterFixtureSha256:pin.afterHash}:{}),
    notVerified:['native_windows','official_codex_claude_code_orca','other_projects_or_inputs','human_time_saved'],
    files:{'runtime-report.html':hash(report),'review-summary.txt':hash(summary)},
  };
  try {
    writeFileSync(join(out,'runtime-report.html'),report,{flag:'wx',mode:0o600});
    writeFileSync(join(out,'review-summary.txt'),summary,{flag:'wx',mode:0o600});
    writeFileSync(join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx',mode:0o600});
  } catch {
    console.error('出力を完了できませんでした。ファイルは上書きしていません。別のフォルダ名で試してください。');
    return 2;
  }
  console.log(complete?'付属CSVの再現：試した2条件は合格。':'付属CSVの再現：保留（期待した証拠が揃いません）。');
  console.log('runtime-report.html・review-summary.txt・manifest.json を保存しました。');
  return complete?0:1;
}
process.exitCode=await main(process.argv.slice(2));
