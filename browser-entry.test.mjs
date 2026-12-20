import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {verify} from './claims.mjs';

const site=new URL('./docs/claim-coverage-try.html',import.meta.url);
const receipt=new URL('./demo/claims/partial/run.json',import.meta.url);
const plan=new URL('./demo/claims/partial/claims.json',import.meta.url);
const read=url=>readFileSync(url,'utf8');
const attribute=(tag,name)=>tag.match(new RegExp('\\b'+name+'="([^"]*)"','i'))?.[1];
function parts(){
  const html=read(site),body=html.split(/<body>/i)[1];
  assert.ok(body);
  return {html,body};
}

test('browser walkthrough covers exactly the claims and verdicts in the saved fixture',()=>{
  const {html,body}=parts(),result=verify(fileURLToPath(plan));
  const sha=createHash('sha256').update(readFileSync(receipt)).digest('hex');
  assert.match(sha,/^[a-f0-9]{64}$/);
  assert.ok(html.includes('<meta name="rtc-demo-fixture-sha256" content="'+sha+'">'));
  assert.equal(result.status,'HOLD');
  assert.deepEqual(result.counts,{pass:5,review:0,unverified:1});
  const tags=[...body.matchAll(/<details\b[^>]*\bdata-claim="[^"]+"[^>]*>/g)].map(r=>r[0]);
  assert.equal(tags.length,result.items.length);
  const grades=tags.map(t=>[attribute(t,'data-claim'),attribute(t,'data-status')]).sort();
  assert.deepEqual(grades,result.items.map(r=>[r.id,r.status]).sort());
  const clear=result.items.find(r=>r.id==='clear');
  assert.equal(clear.test.status,'missing');
  assert.equal(clear.probe.status,'missing');
});

test('both scope views leave the overall HOLD and missing evidence visible in the hero',()=>{
  const {body}=parts(),hero=body.match(/<header\b[\s\S]*?<\/header>/)?.[0];
  assert.ok(hero);
  const tested=hero.slice(hero.indexOf('id="result-tested"'),hero.indexOf('id="result-all"'));
  const all=hero.slice(hero.indexOf('id="result-all"'),hero.indexOf('id="gap-title"'));
  assert.match(tested,/5件中\s*5件合格[\s\S]*全体は保留（HOLD）/);
  assert.match(all,/合格5件・未確認1件[\s\S]*全体は保留（HOLD）/);
  assert.match(hero,/id="gap-title">全削除は未確認/);
  assert.match(hero,/自己テストも、独立した動作確認も記録なし/);
  assert.match(hero,/アプリ・テストの再実行はしません/);
});

test('standalone preview has no executable script, network references or arbitrary input',()=>{
  const {html,body}=parts();
  for(const policy of ["default-src 'none'","script-src 'none'","connect-src 'none'","form-action 'none'","base-uri 'none'"])
    assert.ok(html.includes(policy));
  assert.match(html,/<meta\s+http-equiv="Content-Security-Policy"/i);
  assert.doesNotMatch(html,/<(?:script|iframe|frame|object|embed|img|link|form|video|audio|source|base|textarea)\b|\b(?:src|srcset|action|formaction|ping|on[a-z]+)\s*=|https?:\/\/|@import|\burl\s*\(/i);
  for(const link of html.matchAll(/\bhref\s*=\s*("[^"]*"|'[^']*')/gi))assert.match(link[1],/^(?:"#[a-z0-9-]+"|'#[a-z0-9-]+')$/i);
  const inputs=[...body.matchAll(/<input\b[^>]*>/gi)].map(r=>r[0]);
  assert.equal(inputs.length,2);
  assert.deepEqual(inputs.map(t=>attribute(t,'type')),['radio','radio']);
  assert.deepEqual(inputs.map(t=>attribute(t,'name')),['scope','scope']);
  assert.deepEqual(inputs.map(t=>attribute(t,'id')),['scope-tested','scope-all']);
  assert.match(inputs[0],/\bchecked\b/);
  for(const name of ['scope-tested','scope-all'])assert.ok(body.includes('<label for="'+name+'">'));
});

test('copy block never changes scope to PASS or includes the synthetic raw values',()=>{
  const {body}=parts();
  const copy=body.match(/<pre\b[^>]*class="copy-line"[^>]*>([\s\S]*?)<\/pre>/)?.[1];
  assert.ok(copy);
  assert.match(copy,/保留（HOLD）.*合格5・要確認0・未確認1/);
  assert.match(copy,/全削除.*確認ともに記録なし/);
  assert.doesNotMatch(copy,/\bmint\b|\bclear\b|artifactHash|policyHash|checksHash|observedAt/);
  assert.match(body,/クリップボードへの自動書き込みや投稿はしません/);
  assert.match(read(new URL('./README.md',import.meta.url)),/docs\/claim-coverage-try\.html/);
});

test('summary viewer supplies a static fallback without changing its offline policy',()=>{
  const html=read(new URL('./docs/result-view.html',import.meta.url));
  assert.match(html,/<p id="viewer-fallback" class="feedback">[\s\S]*?JavaScriptが必要[\s\S]*?href="claim-coverage-try.html"/);
  assert.match(html,/<section class="openbox" id="drop"[^>]* hidden>/);
  assert.match(html,/<div class="toolbar" id="viewer-toolbar" hidden>/);
  assert.match(html,/byId\('viewer-fallback'\).hidden = true;[\s\S]*?byId\('viewer-toolbar'\).hidden = false;/);
  const hash=text=>createHash('sha256').update(text).digest('base64');
  for(const [part,kind] of [['script','script'],['style','style']]){
    const block=html.match(new RegExp('<'+part+'>([\\s\\S]*?)</'+part+'>'))[1];
    assert.ok(html.includes(kind+"-src 'sha256-"+hash(block)+"'"));
  }
  assert.match(html,/connect-src 'none'/);
});
