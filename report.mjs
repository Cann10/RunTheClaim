// Render a closed report model, never the submitted JSON, program output or paths.
import {lstatSync,writeFileSync} from 'node:fs';
import {must} from './engine.mjs';
import {summarizeSaved,summaryText} from './first-run.mjs';
import {isCountSummary,recordedRoundsOK} from './saved-evidence.mjs';
import {runtimeProof} from './demo/runtime/replay.mjs';

const countKeys=['pass','review','unverified'];
const reasons=new Set(['verified','permission','evidence','adapter_error','timeout','scope_changed','no_progress','repair_limit','review']);
const labels={pass:'合格',review:'要確認',unverified:'未確認'};
const escape=text=>String(text).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const exact=(obj,keys)=>obj && typeof obj==='object' && !Array.isArray(obj) &&
  Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k));
const total=counts=>countKeys.reduce((a,k)=>a+counts[k],0);
const countOK=counts=>exact(counts,countKeys)&&countKeys.every(k=>Number.isSafeInteger(counts[k])&&counts[k]>=0)&&total(counts)<=100;
const passed=counts=>counts.pass>0&&counts.review===0&&counts.unverified===0;

function safeModel(audit) {
  if (isCountSummary(audit)) {
    const {schema,status,counts,reason,repairs,checks}=audit;
    const auditTotals = recordedRoundsOK(repairs,checks);
    const verdictOK=countOK(counts)&&(status==='PASS'?
      reason==='verified'&&passed(counts)&&(checks===null||checks===repairs+1):
      reason!=='verified');
    must(schema===1&&['PASS','HOLD'].includes(status)&&reasons.has(reason)&&countOK(counts)&&verdictOK&&
      (auditTotals||(repairs===null&&checks===null))&&
      (checks!==0||total(counts)===0), '保存済みの判定・件数・実行回数が一致しません。');
    return {status,counts,reason,repairs,checks,rounds:[]};
  }
  const summary=summarizeSaved(audit);
  const rounds=Array.isArray(audit.history)?audit.history.map(e=>e.counts):[];
  must(rounds.every(r=>countOK(r)&&total(r)===total(summary.counts)&&total(r)>0),
    '保存した各回の件数が一致しません。');
  return {...summary,rounds};
}

export function newReportPath(file) {
  must(typeof file==='string'&&/^[^-\x00-\x1f\x7f][^\x00-\x1f\x7f]*\.html$/iu.test(file),
    '保存先に未使用の .html ファイル名を指定してください。');
  try { lstatSync(file); }
  catch(error) {
    if (error.code==='ENOENT') return file;
    throw new Error('HTMLを保存できません。書き込みできるフォルダと新しい名前を選んでください。');
  }
  throw new Error('既存のHTMLは上書きしません。新しい名前を指定してください。');
}

function measuredFixture(audit,model) {
  if (audit?.demo!==runtimeProof.tag || model.status!=='PASS' ||
      model.repairs!==1 || model.rounds.length!==2) return null;
  const [before,after]=audit.history;
  if ([before,after].some(r=>r.policyHash!==runtimeProof.policyHash||r.checksHash!==runtimeProof.checksHash) ||
      before.artifactHash!==runtimeProof.beforeHash || after.artifactHash!==runtimeProof.afterHash ||
      before.counts.pass!==1 || before.counts.review!==1 || total(before.counts)!==2 ||
      after.counts.pass!==2 || total(after.counts)!==2 ||
      !Array.isArray(before.differences) || !Array.isArray(before.verified) || !Array.isArray(after.verified)) return null;
  const problem=before.differences.find(i=>i?.id==='blank-fields'&&i.status==='REVIEW'&&i.reason==='execution_error');
  const success=(items,id,n)=>items.find(i=>i?.id===id&&i.status==='PASS'&&
      i.expected===n&&i.probe?.status==='observed'&&i.probe.value===n&&i.test?.assertions===1);
  const blank=success(after.verified,'blank-fields',2);
  const normal=success(after.verified,'normal-fields',3);
  if (problem?.probe?.error!=='TypeError'||problem.probe.origin!=='application_process'||problem.probe.exitCode!==1||
      !success(before.verified,'normal-fields',3)||!blank||!normal) return null;
  return {error:problem.probe.error,exit:problem.probe.exitCode,blank:[blank.expected,blank.probe.value],
    normal:[normal.expected,normal.probe.value]};
}

const styles=`
:root{color-scheme:light;--ink:#142338;--dim:#43546b;--stroke:#d9e1ea;--blue:#174986;--panel:#fff;
--mint:#07583f;--mint-bg:#e7f7ef;--warn:#7b3e06;--warn-bg:#fff2dc;--gray:#eaf0f6}
*{box-sizing:border-box} body{margin:0;background:#f0f4f8;color:var(--ink);font:16px/1.65 -apple-system,BlinkMacSystemFont,"Hiragino Sans","Yu Gothic",Meiryo,system-ui,sans-serif}
main{max-width:62rem;margin:auto;padding:clamp(.8rem,4vw,2.1rem)}
.hero{background:#152d49;color:#f7fbff;border-radius:1.25rem;padding:clamp(1rem,4vw,2.05rem);overflow:hidden}
.brand,.context,.run-label{font-size:.84rem;font-weight:690;letter-spacing:.045em;margin:0}
.brand{display:flex;gap:.55rem;align-items:center;font-size:.98rem;letter-spacing:.02em}
.brand-icon{display:inline-grid;place-items:center;width:1.65rem;height:1.65rem;border:1px solid #688cab;
border-radius:.49rem;color:#d5eeff;font:700 1rem system-ui;margin-right:.14rem}
.source{margin:.8rem 0 .2rem;color:#c3ddf4;line-height:1.45}
h1{font-size:clamp(1.55rem,4.9vw,2.48rem);line-height:1.25;letter-spacing:-.025em;margin:.28rem 0 .56rem}
.hero-copy{margin:0;max-width:40rem;color:#dfeaf5;font-size:clamp(.86rem,2.2vw,1rem)}
.totals{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(.32rem,1.7vw,.7rem);margin:1.1rem 0 0;padding:0;list-style:none}
.totals li{min-width:0;background:#223d59;border-radius:.72rem;padding:.48rem clamp(.4rem,2vw,.85rem);color:#f7fbff}
.totals span{display:block;color:#d0deeb;font-size:.79rem;font-weight:650}.totals strong{display:block;font:740 1.6rem/1.01 system-ui;letter-spacing:-.03em}
.totals em{font-size:.76rem;font-style:normal;color:#d0deeb;margin-left:.25rem}
.panel{padding:clamp(.85rem,3.6vw,1.4rem);background:var(--panel);border:1px solid var(--stroke);border-radius:1.15rem;margin-top:.85rem}
h2{font-size:clamp(1.07rem,2.8vw,1.38rem);line-height:1.4;margin:0 0 .62rem;letter-spacing:-.02em}
h3{font-size:clamp(.93rem,3vw,1.08rem);line-height:1.38;margin:.44rem 0 .15rem}
.story{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.63rem}
.story article{min-width:0;padding:clamp(.52rem,2.35vw,.9rem);border:1px solid var(--stroke);border-radius:.75rem}
.story p{font-size:clamp(.79rem,2.7vw,.93rem);line-height:1.5;margin:.25rem 0 0;overflow-wrap:anywhere}
small,.copy,.guide,footer{color:var(--dim)}
.pill{display:inline-block;font-size:.76rem;font-weight:700;padding:.06rem .43rem;border-radius:12px;background:var(--gray);color:var(--ink)}
.pill.red{background:var(--warn-bg);color:var(--warn)}.pill.green{background:var(--mint-bg);color:var(--mint)}
.proof{margin:.68rem 0 0;font-size:.88rem;font-weight:680;color:var(--blue)}
table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:.84rem}
td,th{border-bottom:1px solid var(--stroke);padding:.37rem .2rem;text-align:center;overflow-wrap:anywhere}
th:first-child,td:first-child{text-align:left} tbody tr:last-child td,tbody tr:last-child th{border:0}
.copy,.guide{font-size:.86rem;margin:.45rem 0 0}.copy{margin:0}.guide{overflow-wrap:anywhere}
code{font:690 .94em ui-monospace,Menlo,Consolas,monospace} footer{padding:.82rem .28rem 0;font-size:.79rem;line-height:1.5}
details{margin-top:.66rem;font-size:.83rem;color:var(--dim)} summary{cursor:pointer;font-weight:675;color:var(--blue)}
summary:focus-visible{outline:2px solid #1465ab;outline-offset:3px}
@media(max-width:24rem){.run-label{font-size:.76rem}.hero .source{margin-top:.6rem}.totals{margin-top:.73rem}}
@media print{main{max-width:none;padding:0}.hero{background:white;color:black;border:1px solid var(--stroke)}
.hero p,.hero span,.hero em{color:#27394e}.totals li{background:white;color:black;border:1px solid var(--stroke)}.panel{break-inside:avoid}}
`;

function detailHTML(detail) {
  const [expected,value]=detail.blank, [controlExpected,controlValue]=detail.normal;
  return `<section class="panel" aria-labelledby="observations">
      <h2 id="observations">同じテストで、どこが変わった？</h2>
      <div class="story">
        <article><span class="pill red">修正前・要確認</span>
          <h3>空欄を入れると停止</h3>
          <p><code>${escape(detail.error)}</code><br>アプリ終了コード${detail.exit}</p></article>
        <article><span class="pill green">修正後・合格</span>
          <h3>期待${expected}件、実測${value}件</h3>
          <p>空欄があっても集計。空欄なしも期待${controlExpected}件・実測${controlValue}件。</p></article>
      </div>
      <p class="proof">独立チェックと合格条件は同じ。実装が変わった版で再試験しました。</p>
      <details><summary>修正と検証の回数</summary><p>修正1回・検証2回。用意済みの修正版を使い、別の入力に対する動作は調べていません。</p></details>
    </section>`;
}

function roundHTML(model) {
  if (!model.rounds.length) return '';
  const rows=model.rounds.map((r,i)=>`<tr><th scope="row">${i===0?'初回':'再検証 '+i}</th>${countKeys.map(k=>`<td>${r[k]}</td>`).join('')}</tr>`).join('');
  return `<section class="panel" aria-labelledby="rounds"><h2 id="rounds">検証の記録</h2>
  <table><thead><tr><th scope="col">各回</th>${countKeys.map(k=>`<th scope="col">${labels[k]}</th>`).join('')}</tr></thead>
  <tbody>${rows}</tbody></table></section>`;
}

export function renderReport(audit,currentDemo=false) {
  const model=safeModel(audit);
  const detail=currentDemo===true?measuredFixture(audit,model):null;
  const isPass=model.status==='PASS';
  const known=total(model.counts);
  const source=currentDemo===true?'付属CSVデモ｜修正役は台本':'保存済みの記録';
  const heading=(known===0?'判定は保留：有効な記録なし':
    detail?'試した2条件は合格':
    isPass?'記録された条件は合格':'判定は保留');
  const statusText=detail?'この記録を作る際に付属アプリを実際に動かしました。HTMLを開くだけでは再実行しません。':
    currentDemo===true?'付属デモの検証結果です。確かめられない項目は合格に数えません。':
    '保存ファイルの表示です。アプリの再実行も、記録の発行元や改変の確認もしていません。';
  const totalHTML=known===0?'':`<ul class="totals" aria-label="判定の内訳">${countKeys.map(k=>`<li><span>${labels[k]}</span><strong>${model.counts[k]}<em>件</em></strong></li>`).join('')}</ul>`;
  const note=summaryText(model).split('\n')[1];
  return `<!doctype html>
<html lang="ja"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'">
<meta name="referrer" content="no-referrer">
<title>RunTheClaim｜実行結果レポート</title><style>${styles}</style></head>
<body><main>
<header class="hero"><p class="brand"><span class="brand-icon" aria-hidden="true">R</span>RunTheClaim</p>
<p class="run-label source">${source}</p><h1>${heading}</h1><p class="hero-copy">${statusText}</p>${totalHTML}</header>
${detail?detailHTML(detail):roundHTML(model)}
<section class="panel" aria-labelledby="scope"><h2 id="scope">この結果の範囲</h2>
<p class="copy">${escape(note)} ${known===0?'今回は判定に使える証拠がありません。アプリの不具合とは断定しません。':'合格は、この記録で試した条件だけです。'}</p>
${detail?'<p class="guide">再現：<code>node review.mjs --demo-runtime --report run-report.html</code>。出力には新しいファイル名を使ってください。</p>':''}
</section><footer>このHTMLを開いても通信や再実行は行いません。元の監査ログ、設定やパスは含めていません。</footer>
</main></body></html>
`;
}

export function writeReport(file,audit,currentDemo=false) {
  newReportPath(file);
  const html=renderReport(audit,currentDemo);
  try { writeFileSync(file,html,{flag:'wx',mode:0o600}); }
  catch(error) {
    if(error.code==='EEXIST')throw new Error('既存のHTMLは上書きしません。新しい名前を指定してください。');
    throw new Error('HTMLを保存できません。書き込みできるフォルダと新しい名前を選んでください。');
  }
}

