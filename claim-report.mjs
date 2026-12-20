// Closed model for a saved claim result. Never runs a check or prints its payload.
import {writeFileSync} from 'node:fs';
import {summaryText} from './first-run.mjs';
import {savedClaimModel} from './saved-evidence.mjs';
import {newReportPath} from './report.mjs';

const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const type={PASS:'pass',REVIEW:'review',UNVERIFIED:'unverified'};
const labels={PASS:'合格',REVIEW:'要確認',UNVERIFIED:'未確認'};
const guidance={
  matched:['PASS','指定条件でテスト・動作が一致'],
  execution_error:['REVIEW','検証時の例外。原因はこの記録だけでは判定できません'],
  test_failed:['REVIEW','自己テストが失敗'],
  behavior_mismatch:['REVIEW','動作が期待と不一致'],
  zero_tracked_assertions:['REVIEW','テストに有効な比較がない'],
  missing_test:['UNVERIFIED','自己テストの記録なし'],
  missing_probe:['UNVERIFIED','独立した動作確認の記録なし'],
  missing_export:['UNVERIFIED','指定した関数につながっていない'],
  missing_artifact:['UNVERIFIED','候補の実装ファイルなし'],
  missing_report:['UNVERIFIED','検証記録なし'],
  untrusted_source:['UNVERIFIED','認識できない記録形式'],
  invalid_evidence:['UNVERIFIED','証拠の形式または件数が不整合'],
  stale_evidence:['UNVERIFIED','証拠と実装・検証条件の版が不一致'],
  runner_timeout:['UNVERIFIED','検証が時間切れ'],
  runner_permission:['UNVERIFIED','検証に必要な権限が不足'],
  runner_unavailable:['UNVERIFIED','検証を完了できなかった'],
  runner_protocol:['UNVERIFIED','実行結果を判定できなかった'],
};
const message='個別の記録・件数・検証範囲が不足、または不整合です。保存した --audit または --claims ... --json を指定してください。件数のみの表示は --report を使ってください。';
export function claimDetails(saved) {
  try {
    const {summary,...detail}=savedClaimModel(saved);
    return {...summary,...detail};
  } catch { throw new Error(message); }
}

function prText(m,en) {
  const {pass,review,unverified}=m.counts;
  const n=pass+review+unverified;
  const lead=m.status==='PASS'?(en?'PASS (tested scope only)':'限定範囲で合格（PASS）'):(en?'HOLD':'保留（HOLD）');
  const compact=en?pass+' passed / '+review+' need review / '+unverified+' unverified':
    '合格'+pass+'・要確認'+review+'・未確認'+unverified;
  const outcome=n>0?(en?n+' claims: '+compact:'申告'+n+'件：'+compact):
    (en?'no usable check record':'有効な検証記録なし');
  const stop=m.unrecorded&&n>0?
    (en?'The latest attempt has no usable record. Counts are from the last recorded check.':
      '直近の試行は記録なし。件数は最後に記録できた検証の内訳です。'):
    unverified>0?(en?'Unverified claims are not counted as passed.':'未確認は合格に数えていません。'):'';
  const foot=en?'Saved result only; not rerun or independently authenticated. Not merge approval.':
    '保存した判定の要約です。再実行・出所の確認・マージ承認ではありません。';
  return ['RunTheClaim｜'+lead+'｜'+outcome,stop,foot].filter(Boolean).join('\n');
}
export const printPrSummary=(saved,en=false)=>prText(claimDetails(saved),en);

const demoNames=Object.freeze({
  save:'保存後に開き直す',search:'大文字小文字を区別しない検索',export:'Markdownで書き出す',
  pin:'ピン留め',clear:'全削除',count:'メモの件数を数える',
});
const reasonText=row=>row.reason==='missing_test'&&row.unobserved?
  '自己テスト・独立した動作確認ともに記録なし':guidance[row.reason][1];
const visibleName=(row,i,showIds,synthetic)=>synthetic&&Object.hasOwn(demoNames,row.id)?demoNames[row.id]:
  showIds?row.id:'申告 '+(i+1);

function foldReason(model,showIds,synthetic) {
  if(model.status!=='HOLD'||model.unrecorded)return '';
  const preferred=model.counts.review>0?'REVIEW':'UNVERIFIED';
  const reviewOrder=['behavior_mismatch','execution_error','test_failed','zero_tracked_assertions'];
  const i=preferred==='REVIEW'?reviewOrder.map(reason=>model.rows.findIndex(({now})=>now.reason===reason)).find(index=>index>=0):
    model.rows.findIndex(({now})=>now.status===preferred);
  if(i===undefined||i<0)return '';
  const row=model.rows[i].now;
  const suffix=model.counts[type[preferred]]>1?'の例':'';
  const more=preferred==='REVIEW'&&model.counts.unverified>0?
    `<p>未確認も${model.counts.unverified}件あります。未確認は未実装・不具合と断定しません。</p>`:'';
  return `<div class="notice fold-reason" aria-label="最初に確認したい項目"><strong>${labels[preferred]}${suffix}：${esc(visibleName(row,i,showIds,synthetic))}</strong>
  <p>${esc(reasonText(row))}。${preferred==='UNVERIFIED'?'未確認は合格に数えず、未実装・不具合とも断定しません。':''}</p>${more}</div>`;
}
function resultCell(row, includeReason=false) {
  const reason=reasonText(row);
  return `<span class="pill ${type[row.status]}">${labels[row.status]} <small>${row.status}</small></span>`+
    (includeReason?`<div class="why">${esc(reason)}</div>`:'');
}
const styles=`
:root{color-scheme:light;--ink:#16263d;--sub:#475872;--line:#dbe4ef;--paper:#fff;--link:#1b4b85;--back:#eef3f8}
*{box-sizing:border-box}body{margin:0;background:var(--back);color:var(--ink);font:16px/1.6 system-ui,"Hiragino Sans",Meiryo,sans-serif}
main{max-width:62rem;margin:auto;padding:clamp(.75rem,4vw,2rem)}
header,section{background:var(--paper);border:1px solid var(--line);border-radius:1.12rem;padding:clamp(.74rem,4vw,1.6rem);margin-bottom:.8rem}
header{border-top:.34rem solid #9b5918}header.pass{border-top-color:#137054}
.brand{margin:0;color:var(--link);font-weight:740;letter-spacing:.02em}h1{font-size:clamp(1.45rem,5vw,2.2rem);line-height:1.2;margin:.2rem 0}
h2{font-size:1.18rem;margin:0 0 .5rem}.meta,p{margin:.35rem 0}.meta,.why,footer{color:var(--sub)}.why{margin-top:.17rem;font-size:.88rem}
.counts{font-weight:710;line-height:1.4;margin:.6rem 0}.notice{background:#fff1dd;color:#693800;padding:.6rem;border-radius:.58rem;font-size:.9rem}
.fold-reason{margin:.6rem 0;overflow-wrap:anywhere}.fold-reason p{margin:.14rem 0 0}
table{width:100%;table-layout:fixed;border-collapse:collapse;text-align:left;overflow-wrap:anywhere}caption{text-align:left;font-size:.88rem;color:var(--sub);padding-bottom:.3rem}
td,th{border-bottom:1px solid var(--line);padding:.55rem .3rem;vertical-align:top;}th[scope=col]:first-child{width:25%}
th[scope=col].before{width:30%}tbody tr:last-child th,tbody tr:last-child td{border:0}.pill{display:inline-block;padding:.14rem .45rem;border-radius:.5rem;font-weight:720;font-size:.85rem;color:#133355;background:#e9eff6}
.pill.pass{background:#ddf5e9;color:#0e543c}.pill.review{background:#fff0db;color:#763901}
.pill small{font-size:.7rem;overflow-wrap:anywhere}.pr-copy{border:1px solid var(--line);border-radius:.6rem;padding:.7rem;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;font:inherit;background:#f4f8fc}
.pr-copy:focus-visible{outline:2px solid #1b58a4;outline-offset:2px}
footer{font-size:.85rem;padding:.2rem .3rem}code{overflow-wrap:anywhere}
@media(max-width:28rem){td,th{padding:.46rem .18rem}th[scope=col]:first-child{width:23%}.pill{padding:.11rem .24rem}.pill small{display:block}}
@media print{body{background:#fff}main{padding:0}header,section{break-inside:avoid}}
`;

export function renderClaimReport(saved,showIds=false,synthetic=false) {
  const m=claimDetails(saved),hasRows=m.rows.length>0,split=m.rounds>1;
  const {pass,review,unverified}=m.counts,n=pass+review+unverified;
  const header= m.status==='PASS'?'限定範囲で合格（PASS）':hasRows?'全体は保留（HOLD）':'全体は保留：有効な検証記録なし';
  const summary=hasRows?`<p class="counts">申告${n}件｜合格${pass}・要確認${review}・未確認${unverified}</p>`:'';
  const notice=m.unrecorded&&hasRows?'直近の試行は記録なし。個別の表示は最後に記録できた検証までです。':
    m.status==='HOLD'&&hasRows?'個別に合格があっても、全体が合格したことにはなりません。':'';
  const primary=foldReason(m,showIds,synthetic);
  const description=split?'最初の記録と最後に記録できた検証を、同じ申告ごとに比較しています。':
    m.mode==='claims'?'保存した照合結果は1回分です。前後の記録はありません。':
    '有効な検証の記録は1回です。比較できる前後の記録はありません。';
  const items=hasRows?`<section aria-labelledby="items"><h2 id="items">申告ごとの判定</h2>
    <table><caption>${description}</caption><thead><tr><th scope="col">申告</th>${split?'<th class="before" scope="col">初回の記録</th>':''}<th scope="col">最後の記録・理由</th></tr></thead>
    <tbody>${m.rows.map(({now,before},i)=>`<tr><th scope="row">${showIds?`<code>${esc(visibleName(now,i,showIds,synthetic))}</code>`:esc(visibleName(now,i,showIds,synthetic))}</th>${split?`<td>${resultCell(before)}</td>`:''}<td>${resultCell(now,true)}</td></tr>`).join('')}</tbody></table>
    ${synthetic?'<p class="meta">固定の架空例の申告名のみ表示しています。</p>':
      showIds?'<p class="meta">申告IDを表示しています。このHTMLを共有する前に確認してください。</p>':
      '<p class="meta">番号はこの表示内の並び順です。申告IDは表示していません。</p>'}
    </section>`:'';
  const reason=esc(summaryText(m).split('\n')[1]);
  return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'">
<meta name="referrer" content="no-referrer">
<title>RunTheClaim｜申告ごとの判定</title><style>${styles}</style></head>
<body><main>
<header class="${m.status==='PASS'?'pass':'hold'}"><p class="brand">RunTheClaim　${synthetic?'付属メモの見本':'保存済みの記録'}</p><h1>${header}</h1>
<p class="meta">表示のみ。アプリの再実行、記録の出所・改変の確認はしていません。</p>${summary}
${primary||(notice?`<p class="notice">${notice}</p>`:'')}<p>${reason}</p></header>
${items}
<section aria-labelledby="pr"><h2 id="pr">PRに貼る短文</h2><p class="meta">選んでコピーできます。自動投稿はしません。短文に申告ID・値・ログは含みません。</p>
<pre class="pr-copy" tabindex="0">${esc(prText(m,false))}</pre></section>
<footer>合格は記録の条件に限ります。採用やマージは人が判断します。このHTMLを開いても通信も再実行もありません。</footer>
</main></body></html>
`;
}
export function saveClaimReport(file,saved,showIds=false,synthetic=false) {
  newReportPath(file);
  const html=renderClaimReport(saved,showIds,synthetic);
  try { writeFileSync(file,html,{flag:'wx',mode:0o600}); }
  catch(err) {
    if(err.code==='EEXIST')throw new Error('既存のHTMLは上書きしません。新しい名前を指定してください。');
    throw new Error('HTMLを保存できません。新しい名前を書き込み可能なフォルダで指定してください。');
  }
}
