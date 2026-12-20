// Closed offline demo. The acceptance scope is declared before running the
// narrower, unchanged fixed CSV checker. No content or program is supplied
// by the person running the command.
import {demo,runtimeProof} from './replay.mjs';
import {savedClaimModel} from '../../saved-evidence.mjs';

const plan=Object.freeze([
  Object.freeze({id:'blank-fields',label:'空欄が一部にある',expected:2,checked:true}),
  Object.freeze({id:'normal-fields',label:'空欄がない',expected:3,checked:true}),
  Object.freeze({id:'all-fields-blank',label:'すべて空欄',expected:0,checked:false}),
]);
const checkedPlan=plan.filter(entry=>entry.checked);
const missing=reason=>({status:'UNVERIFIED',reason});
const zero=()=>({pass:0,review:0,unverified:0});
function count(items) {
  const result=zero();
  for(const item of items)result[item.status.toLowerCase()]++;
  return result;
}
function validRound(row,artifact) {
  if(!row || row.artifactHash!==artifact || row.policyHash!==runtimeProof.policyHash ||
     row.checksHash!==runtimeProof.checksHash)return null;
  const items=[...row.verified,...row.differences];
  if(items.length!==checkedPlan.length ||
     !checkedPlan.every(claim=>items.some(item=>item.id===claim.id && item.expected===claim.expected)))return null;
  return new Map(items.map(item=>[item.id,item]));
}
function outcome(spec,round) {
  if(!spec.checked)return missing('not_checked_by_fixture');
  const item=round?.get(spec.id);
  if(!item || item.status==='UNVERIFIED')return missing('no_confirmed_observation');
  if(item.status==='PASS' && item.probe.status==='observed' && item.probe.value===spec.expected)
    return {status:'PASS',reason:'same_value',actual:spec.expected};
  if(item.status==='REVIEW' && item.probe.origin==='application_process' &&
      item.probe.error==='TypeError' && item.probe.exitCode===1)
    return {status:'REVIEW',reason:'application_exception',exitCode:1,error:'TypeError'};
  if(item.status==='REVIEW')return {status:'REVIEW',reason:'needs_review'};
  return missing('no_confirmed_observation');
}

export async function runCoverageDemo() {
  // This is a local, in-memory audit of pinned fixture processes, not JSON
  // supplied by a sender. The existing runner still stops on absent
  // independent evidence; this demo does not enable extra repair attempts.
  let before,after;
  try {
    const audit=await demo();
    savedClaimModel(audit);
    if(audit.demo===runtimeProof.tag){
      before=validRound(audit.history[0],runtimeProof.beforeHash);
      after=before&&validRound(audit.history[1],runtimeProof.afterHash);
    }
  } catch {
    // No local measured result is better than inferred or manufactured data.
  }
  const cases=plan.map(spec=>({id:spec.id,expected:spec.expected,
    before:outcome(spec,before),after:outcome(spec,after)}));
  const counts={before:count(cases.map(spec=>spec.before)),after:count(cases.map(spec=>spec.after))};
  const sameChecks=Boolean(before&&after);
  const overall=counts.after.pass===plan.length?'PASS':'HOLD';
  return {schema:1,example:'bundled_csv_declared_scope',overall,repair:'scripted',
    declared:plan.length,sameChecks,recorded:{before:Boolean(before),after:Boolean(after)},counts,cases,
    next:cases.filter(entry=>entry.after.status!=='PASS').map(entry=>entry.id),
    ...(sameChecks?{checkedRuleSha256:runtimeProof.policyHash,checksSha256:runtimeProof.checksHash,
      beforeFixtureSha256:runtimeProof.beforeHash,afterFixtureSha256:runtimeProof.afterHash}:{}),
  };
}

const complete=result=>result.sameChecks&&result.counts.after.pass===checkedPlan.length;
export function coverageText(result,en=false) {
  if(en)return [
    'Overall HOLD | '+(complete(result) ? '2 checked cases passed; 1 of 3 declared cases was not run.' :
      'The expected pair of checks was not recorded as passing.'),
    result.cases[0].before.reason==='application_exception'
      ? 'Before: the mixed-blank CSV raised TypeError (application exit 1).'
      : 'Before: no fixture TypeError can be confirmed.',
    'Next: check a CSV of only blank fields. It should exit normally and return 0; this case was not run.',
    'The only execution scope is the bundled fixture, with a scripted repair. No provider ran and no approval is implied.',
  ].join('\n');
  return [
    '全体は保留（HOLD）｜'+(complete(result)?'実施した2条件は合格、申告3件のうち1件は未確認。':
      '実施予定の2条件で、期待した合格の記録が揃いません。'),
    result.cases[0].before.reason==='application_exception'
      ? '修正前：空欄が一部にあるCSVで TypeError（アプリ終了1）。'
      : '修正前：付属CSVの TypeError は確認できていません。',
    '次の検査：すべて空欄なら正常終了して0件か。今回は実行していません。',
    '付属CSVのみ。修正役は台本で公式AI接続はなく、採用の判断は人が行います。',
  ].join('\n');
}

function cell(model,expected) {
  if(model.status==='PASS')return '<span class="pill good">合格</span><small>期待'+expected+'件／実測'+model.actual+'件</small>';
  if(model.reason==='application_exception')return '<span class="pill review">要確認</span><small>TypeError・アプリ終了1</small>';
  if(model.status==='REVIEW')return '<span class="pill review">要確認</span><small>結果の確認が必要</small>';
  return '<span class="pill">未確認</span><small>'+(model.reason==='not_checked_by_fixture'?'テスト未実施':'記録を確認できず')+'</small>';
}
export function coverageHTML(result) {
  const rows=plan.map((entry,i)=>'<tr><th scope="row">'+entry.label+'</th><td>'+cell(result.cases[i].before,entry.expected)+
    '</td><td>'+cell(result.cases[i].after,entry.expected)+'</td></tr>').join('\n');
  const verdict=complete(result)?'実施した2条件は合格。全体は保留。':'再試験の記録が揃わず、全体は保留。';
  const pair=result.sameChecks?'前後は同じ2条件・同じ独立チェッカー。':'同じチェッカーでの前後の記録は揃っていません。';
  return `<!doctype html>
<html lang="ja"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'">
<meta name="referrer" content="no-referrer">
<title>RunTheClaim｜実施2条件と申告3条件</title>
<style>
:root{color-scheme:light;--ink:#162b3d;--muted:#3e5367;--line:#d5e0ea;--hold:#683a10}
*{box-sizing:border-box}
body{margin:0;background:#f0f4f8;color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Hiragino Sans","Yu Gothic",Meiryo,sans-serif}
main{max-width:54rem;margin:auto;padding:clamp(.7rem,4vw,2rem)}
header,section{border:1px solid var(--line);border-radius:1.05rem;background:white;padding:clamp(.8rem,3.5vw,1.45rem)}
header{background:#183550;color:white;border-color:#183550}
header p{margin:.45rem 0 0}.context{color:#cde5f6;font-size:.82rem}
.status{display:inline-block;color:#301c09;background:#ffd994;padding:.14rem .5rem;border-radius:8px;font-weight:760;font-size:.82rem}
h1{font-size:clamp(1.36rem,4.8vw,2.16rem);line-height:1.35;margin:.55rem 0}
h2{font-size:1.13rem;margin:0 0 .5rem}p{margin:0}
section{margin-top:.75rem}
.gap strong{font-size:1.02rem;color:#fff0cd}.caveat{color:#cfe0ed;font-size:.83rem}
table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:.88rem}
th,td{text-align:left;vertical-align:top;padding:.42rem .25rem;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
tbody tr:last-child th,tbody tr:last-child td{border-bottom:none}
small{display:block;color:var(--muted);margin-top:.14rem;font-size:.78rem}
.pill{background:#eaf0f6;color:#25364a;border-radius:8px;padding:.12rem .35rem;font-weight:700}
.pill.good{background:#e4f4ea;color:#0d533a}.pill.review{background:#fff0d0;color:var(--hold)}
.note{font-size:.84rem;color:var(--muted);margin-top:.55rem}
footer{font-size:.81rem;color:var(--muted);margin:.75rem .25rem 0}
code{font: .84rem ui-monospace,monospace;overflow-wrap:anywhere}
</style></head><body><main>
<header><p class="context">RunTheClaim｜付属CSVの実行記録</p><p class="status">HOLD</p>
<h1>${verdict}</h1>
<p class="gap"><strong>すべて空欄のCSVは未確認。</strong>「正常終了して0件」を期待する3件目は、このデモでは実行しません。</p>
<p class="caveat">実行対象は付属の2条件だけ。修正役は台本で、公式AIには接続していません。</p></header>
<section aria-labelledby="result"><h2 id="result">事前に決めた3条件と、前後の記録</h2>
<table><thead><tr><th scope="col">条件</th><th scope="col">修正前</th><th scope="col">再試験</th></tr></thead>
<tbody>${rows}</tbody></table>
<p class="note">${pair} 未確認は未実装や失敗とは断定しません。</p></section>
<section aria-labelledby="next"><h2 id="next">次に確かめること</h2>
<p>空欄だけのCSVで、異常終了せずに0件になるか。条件を変えず、別の独立テストで確認します。</p>
<p class="note">この付属例を手元で再現：<br><code>node review.mjs --demo-coverage --report csv-coverage.html</code></p></section>
<footer>HTMLは表示だけで、開いても検査は実行しません。出所の証明、マージ、他の条件の合格を意味しません。</footer>
</main></body></html>
`;
}
