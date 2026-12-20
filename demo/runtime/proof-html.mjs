// Inert browser report built from the bounded demo result, never from user
// uploads/raw logs. Opening it changes the presentation, not the evidence.
const labels=['一部が空欄','空欄なし','すべて空欄'];
const term={PASS:'合格',REVIEW:'要確認',UNVERIFIED:'未確認'};
const pill=item=>'<span class="pill '+item.status.toLowerCase()+'">'+term[item.status]+'</span>';
function cell(item,expected){
  let detail='検査記録なし';
  if(Number.isSafeInteger(item.actual))detail='期待'+expected+'件・実測'+item.actual+'件';
  else if(item.reason==='application_exception')detail='TypeError・終了1';
  else if(item.status==='REVIEW')detail='実行結果を確認';
  return pill(item)+'<small>'+detail+'</small>';
}
export function proofHTML(result){
  const {stages,cases}=result, extra=cases[2].afterExtra;
  const pass=extra.status==='PASS';
  const pair=stages.retest.counts.pass===2;
  const rows=cases.map((row,index)=>'<tr><th scope="row">'+labels[index]+'</th><td>'+
    cell(row.before,row.expected)+'</td><td>'+cell(row.retest,row.expected)+'</td></tr>').join('\n');
  const before=stages.before.counts, retest=stages.retest.counts, end=stages.afterExtra.counts;
  const title=pair?'2条件は合格。全体は保留。':'必要な実行記録がなく、全体は保留。';
  const resultLine=pass?'期待0件。実測0件。':'追加の合格は確認できません。';
  const summary=result.participation.extraAttempted?'保存済みの追加結果を見る':'追加検査が未確認の理由を見る';
  const lastWhy=pass?'同じ修正版に空白だけの3項目を渡すと、正常終了して0件を返しました。':
    extra.reason==='not_requested'?'この出力は追加検査なしで作成しました。':
    extra.reason==='prior_pair_not_confirmed'?'先の2条件を同じ修正版で確認できず、追加検査は行いませんでした。':
    extra.status==='REVIEW'?'追加検査の結果に見直す点があります。':'追加検査を試しましたが、必要な実測は確認できませんでした。';
  return [
    '<!doctype html><html lang="ja"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'none\'; style-src \'unsafe-inline\'; connect-src \'none\'; base-uri \'none\'; form-action \'none\'; object-src \'none\'">',
    '<meta name="referrer" content="no-referrer"><title>RunTheClaim｜最後の1件を確かめる</title>',
    '<style>',
    ':root{color-scheme:light;--ink:#13293a;--muted:#455565;--line:#d0dae2;--off:#eff3f6}',
    '*{box-sizing:border-box}body{margin:0;background:#eaf0f4;color:var(--ink);font:16px/1.57 system-ui,-apple-system,"Hiragino Sans","Yu Gothic",Meiryo,sans-serif}',
    'main{max-width:48rem;margin:auto;padding:clamp(.55rem,4vw,1.8rem)}header,details,section{padding:clamp(.82rem,3.6vw,1.32rem);border:1px solid var(--line);border-radius:.95rem;background:#fff}',
    'header{background:#19374e;color:#fff;border-color:#19374e}.eyebrow{font-size:.79rem;color:#d5e6f1}',
    'p{margin:.38rem 0}h1{font-size:clamp(1.45rem,5vw,2.25rem);line-height:1.28;margin:.5rem 0}h2{font-size:1.13rem;margin:0 0 .35rem}h3{font-size:1rem;margin:.5rem 0}',
    '.badge{display:inline-block;font-size:.78rem;font-weight:780;border-radius:8px;background:#ffe1a7;color:#4c2d08;padding:.12rem .5rem}',
    '.badge.good{background:#e2f3eb;color:#134d3a}.hint{color:#d6e6ef;font-size:.83rem}.emphasis{color:#ffe9b8}',
    'details,section{margin-top:.65rem}details{border-color:#aac5d4;background:#f5fafc}summary{cursor:pointer;font-weight:760;color:#143a55;min-block-size:44px;padding-block:.38rem}',
    'summary:focus-visible{outline:2px solid #176694;outline-offset:4px;border-radius:2px}summary::marker{color:#246993}',
    '.step{border-top:1px solid var(--line);margin:.7rem 0 0;padding-top:.65rem}.note{font-size:.83rem;color:var(--muted)}',
    'table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:.86rem}th,td{text-align:left;vertical-align:top;padding:.42rem .19rem;border-bottom:1px solid var(--line);overflow-wrap:anywhere}',
    'td:last-child,th:last-child{padding-right:0}th[scope="col"]{font-size:.82rem}small{display:block;color:var(--muted);font-size:.76rem;margin-top:.15rem}',
    '.pill{font-size:.79rem;font-weight:730;padding:.1rem .28rem;border-radius:7px;white-space:nowrap}.pass{background:#e2f3eb;color:#134d3a}.review{background:#fff0d0;color:#5a3109}.unverified{background:#e9eef2;color:#254051}',
    'code{font-size:.81rem;overflow-wrap:anywhere}footer{color:var(--muted);font-size:.82rem;margin:.65rem .2rem}',
    '</style></head><body><main>',
    '<header><p class="eyebrow">RunTheClaim｜付属CSVの実行記録 · ブラウザーは表示のみ</p>',
    '<p class="badge">再試験の時点：HOLD</p><h1>'+title+'</h1>',
    '<p><strong class="emphasis">全件空欄はまだ未確認。</strong> 申告3条件のうち、この時点で合格は '+retest.pass+' 条件。申告だけでは保留のままです。</p>',
    '<p class="hint">修正役は台本。実行対象は付属例の試験だけ。外部AIは使っていません。</p></header>',
    '<details id="extra-results"><summary id="see-extra">'+summary+'</summary>',
    '<div class="step"><p class="badge'+(result.overall==='PASS'?' good':'')+'">追加後の判定（この3条件のみ）：'+result.overall+'</p>',
    '<h2>'+end.pass+'/3 条件合格｜'+resultLine+'</h2><p>'+lastWhy+'</p>',
     '<p class="note">'+(result.participation.priorPairRetained?'先の2件は同じ修正版の実測を保持。追加の対象は全件空欄だけです。':'先の2件の実測を確認できていません。')+' 開閉しても実行や判定は変わりません。</p></div></details>', 
    '<section aria-labelledby="before-after"><h2 id="before-after">同じ試験で、修正前と再試験を比べる</h2>',
    '<p>修正前 '+before.pass+'/3 条件合格 → 再試験 '+retest.pass+'/3 条件合格。</p>',
    '<table><thead><tr><th scope="col">事前に決めた条件</th><th scope="col">修正前</th><th scope="col">再試験</th></tr></thead><tbody>'+rows+'</tbody></table>',
    '<p class="note">'+(result.samePairChecks?'前後とも同じ2条件・同じチェッカー。':'前後とも同じチェッカーで確認できた記録は揃っていません。')+' 未確認は、失敗や未実装とは別です。</p></section>',
    '<section aria-labelledby="not-proof"><h2 id="not-proof">「できた」という一文だけなら？</h2>',
    '<p>作者が仮に「全件空欄も対応した」と書いても、新しい実測は増えません。判定は '+stages.claimOnly.counts.pass+'/3 条件合格、全体は保留のままです。</p></section>',
    '<footer>付属例だけを再現：<br><code>node review.mjs --demo-proof --report csv-proof.html</code><br>',
    'このHTMLは作成時の記録を表示するだけです。公式AIの接続、他の条件の合格、マージ、記録の発行元は証明しません。</footer>',
    '</main></body></html>','',
  ].join('\n');
}
