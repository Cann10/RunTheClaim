// The model supplies fixed statuses and reason strings, not raw input.
import {stateInkPairPresentation} from './stateink-pair-presentation.mjs';
export function stateInkPairText(x,en=false){
  const v=stateInkPairPresentation(x,en),c=v.counts;
  const count=en?c.pass+' passed, '+c.review+' need review, '+c.unverified+' unverified':
    '合格'+c.pass+'・要確認'+c.review+'・未確認'+c.unverified;
  return ['StateInk'+(en?' | ':'｜')+v.scope,x.status+(en?' | ':'｜')+v.heading+' '+count,
    ...v.rows.map(row=>row.name+(en?': ':'：')+row.statusLabel+(en?'. ':'。')+row.reason),
    v.next.label+(en?' ':'')+v.next.message,
    en?'File origin, screen interactions and rendering are not verified.':'ファイルの出所、画面操作・描画は確認していません。',
  ].join('\n');
}
export function stateInkPairHTML(x){
  const v=stateInkPairPresentation(x);
  const rows=v.rows.map(row=>'<li><h3>'+row.name+'</h3><p><strong class="'+row.status.toLowerCase()+
    '">'+row.statusLabel+'</strong> '+row.reason+'</p></li>').join('\n');
  const c=v.counts;
  return [
    '<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>RunTheClaim｜StateInkの2ファイル照合</title>',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="referrer" content="no-referrer">',
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'none\'; style-src \'unsafe-inline\'; connect-src \'none\'; base-uri \'none\'; form-action \'none\'; object-src \'none\'">',
    '<style>',
    ':root{color-scheme:light;--ink:#142b3b;--sub:#414f5d;--line:#ccd9df}*{box-sizing:border-box}',
    'body{margin:0;background:#edf3f6;color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Hiragino Sans","Yu Gothic",Meiryo,sans-serif}',
    'main{max-width:48rem;margin:auto;padding:clamp(.65rem,4vw,1.8rem)}header,section{border-radius:.95rem;border:1px solid var(--line);background:white;padding:clamp(.88rem,4vw,1.5rem)}',
    'header{background:#19374d;color:#fff;border-color:#19374d}.top{color:#d8e8f3;font-size:.87rem}p{margin:.4rem 0}',
    'h1{font-size:clamp(1.45rem,5vw,2.15rem);line-height:1.3;margin:.55rem 0}.badge{display:inline-block;border-radius:8px;padding:.1rem .55rem;background:#ffdda5;color:#492b0c;font-weight:780;font-size:.84rem}.good{background:#dff6eb;color:#104b39}',
    '.total{font-size:.84rem;color:#dbedf6}.next{color:#fff2d0;line-height:1.45;font-size:.92rem;border-top:1px solid #658196;padding-top:.54rem;margin-top:.65rem}',
    'section{margin-top:.7rem}h2{font-size:1.13rem;margin:0}h3{font-size:.96rem;margin:0}ol{list-style-position:inside;margin:.45rem 0 0;padding:0;list-style:none}ol li{padding:.56rem 0;border-top:1px solid var(--line)}ol li:last-child{padding-bottom:0}',
    'li p{color:var(--sub);font-size:.88rem}li strong{border-radius:6px;padding:.1rem .3rem;font-size:.8rem;white-space:nowrap}',
    '.pass{background:#dff5ea;color:#114d3c}.review{background:#fff0d1;color:#6c3b14}.unverified{background:#ecf1f4;color:#263d4d}',
    'footer{margin:.65rem .2rem;font-size:.81rem;color:var(--sub)}',
    '</style></head><body><main>',
    '<header><p class="top">RunTheClaim｜'+v.scope+'</p>',
    '<p class="badge'+(x.status==='PASS'?' good':'')+'">'+x.status+'</p><h1>'+v.heading+'</h1>',
    '<p class="total">合格 '+c.pass+' ／ 要確認 '+c.review+' ／ 未確認 '+c.unverified+'</p>',
    '<p class="next"><strong>次にすること：</strong>'+v.next.message+'</p></header>',
    '<section aria-labelledby="checks"><h2 id="checks">1本の矢印について照合したこと</h2><ol>'+rows+'</ol></section>',
    '<footer>このHTMLは照合済みの結果を表示するだけです。開くだけでは比較や再実行はしません。'+v.limit+'</footer>',
    '</main></body></html>','',
  ].join('\n');
}
