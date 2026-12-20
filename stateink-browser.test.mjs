// Confirm the actual offline document contains the very same decision code,
// policy hash and validated fixture semantics as the CLI. The real focus,
// file-picker and keyboard flows are also exercised separately in native WebKit.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {compareStateInkData,parseStateInkExport} from './stateink-compare-core.mjs';
import {stateInkPairPresentation} from './stateink-pair-presentation.mjs';

const html=readFileSync(new URL('./docs/compare-stateink-browser.html',import.meta.url),'utf8');
const getScript=()=>html.match(/<script>([\s\S]*?)<\/script>/)[1];
const original=['before','after'].map(k=>readFileSync(new URL('./demo/stateink-comparison/'+k+'-stateink.json',import.meta.url)));
const spec={transition:'qa-link',from:'qa-b',to:'qa-a'};
const canonical=obj=>JSON.parse(JSON.stringify(obj));

test('the offline HTML is reproducibly bundled and pins its only script; no network or external assets',()=>{
  const path=fileURLToPath(new URL('./scripts/build-stateink-browser.mjs',import.meta.url));
  execFileSync(process.execPath,[path,'--check'],{env:{},timeout:5000});
  const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length,1);
  const pin=createHash('sha256').update(scripts[0][1]).digest('base64');
  assert.ok(html.includes("script-src 'sha256-"+pin+"'"));
  assert.ok(html.includes("default-src 'none'")&&html.includes("connect-src 'none'")&&html.includes("form-action 'none'"));
  assert.doesNotMatch(html,/<(?:iframe|object|embed|form|link)\b|https?:\/\/|\b(?:src|action)\s*=/i);
  assert.doesNotMatch(html,/\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB)\s*(?:\(|\.)/);
  assert.match(html,/StateInk|RunTheClaim/);
  assert.ok(html.indexOf('id="result-next"')<html.indexOf('id="result-rows"'));
  assert.ok(html.indexOf('id="sample-result-actions"')<html.indexOf('id="result-rows"'));
});

test('actual embedded comparator/presentation agree with shared Node logic for both exports, swaps and missing evidence',()=>{
  const script=getScript(),marker='/* RTC_DOM_BINDINGS */';
  assert.equal(script.split(marker).length,2);
  const corePortion=script.split(marker)[0]+'\nreturn {rtcCore,rtcView,rtcSamples};})()';
  const {rtcCore,rtcView,rtcSamples}=runInNewContext(corePortion,{Uint8Array,TextDecoder},{timeout:2000});
  assert.equal(rtcCore.maxStateInkBytes,1048576);
  assert.deepEqual(Buffer.from(rtcSamples.before,'base64'),original[0]);
  assert.deepEqual(Buffer.from(rtcSamples.after,'base64'),original[1]);
  const missing=JSON.parse(original[1]);
  missing.transitions=[];
  const changed=JSON.parse(original[1]);
  changed.transitions[0].event='別の操作例';
  for(const [a,b,want] of [
    [original[0],original[1],{pass:3,review:0,unverified:0}],
    [original[1],original[0],{pass:1,review:2,unverified:0}],
    [original[0],original[0],{pass:2,review:1,unverified:0}],
    [original[0],Buffer.from(JSON.stringify(missing)),{pass:1,review:0,unverified:2}],
    [original[0],Buffer.from(JSON.stringify(changed)),{pass:2,review:1,unverified:0}],
  ]){
    const options={...spec,sameBytes:a.equals(b)};
    const actual=rtcCore.compareStateInkData(
      rtcCore.parseStateInkExport(Uint8Array.from(a),'before'),
      rtcCore.parseStateInkExport(Uint8Array.from(b),'after'),options);
    const expected=compareStateInkData(parseStateInkExport(a,'before'),parseStateInkExport(b,'after'),options);
    assert.deepEqual(canonical(actual),expected);
    assert.deepEqual(expected.counts,want);
    assert.deepEqual(canonical(rtcView.stateInkPairPresentation(actual,false)),stateInkPairPresentation(expected,false));
    assert.doesNotMatch(JSON.stringify(actual),/qa-link|qa_step|qa-a|qa-b|別の操作例/);
  }
  for(const made of [Buffer.from('plain text'),Buffer.from('{"states": [],"states":[],"transitions":[]}')]){
    assert.throws(()=>rtcCore.parseStateInkExport(Uint8Array.from(made),'after'));
  }
});

// A controllable File promise makes an otherwise timing-dependent UI race
// deterministic. The browser smoke pass covers the real UI separately.
function localDocument(){
  class Element {
    constructor(fragment=false){
      this.fragment=fragment; this.children=[]; this.dataset={}; this.attributes={};
      this.handlers={};this.files=[];this.rawValue='';this.textContent='';this.disabled=false;this.hidden=false;
    }
    get value(){return this.rawValue;}
    set value(text){this.rawValue=text;if(text==='')this.files=[];}
    append(...nodes){this.children.push(...nodes.flatMap(n=>n.fragment?n.children:[n]));}
    replaceChildren(...nodes){this.children=[];this.append(...nodes);}
    setAttribute(name,value){this.attributes[name]=value;}
    removeAttribute(name){delete this.attributes[name];}
    addEventListener(name,fn){this.handlers[name]=fn;}
    focus(options){this.focused=true;this.focusOptions=options;}
    scrollIntoView(options){this.scrollOptions=options;}
    trigger(name){this.handlers[name]?.();}
  }
  const ids=new Map();
  return {getElementById(id){if(!ids.has(id))ids.set(id,new Element());return ids.get(id);},
    createElement:()=>new Element(),createDocumentFragment:()=>new Element(true)};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('browser requires an independent expectation and ignores an old result arriving after the lock changes',async()=>{
  const doc=localDocument();
  const $=id=>doc.getElementById(id);
  // Initial visibility comes from the verified HTML. The DOM mock only starts
  // with the same initial markers and controllable selections.
  $('app').hidden=true;$('fallback').hidden=false;$('workflow').hidden=true;$('result').hidden=true;
  runInNewContext(getScript(),{document:doc,Uint8Array,TextDecoder,atob},{timeout:2000});
  assert.equal($('app').hidden,false);
  assert.equal($('fallback').hidden,true);
  assert.equal($('workflow').hidden,true);
  $('mode-own').trigger('click');
  assert.equal($('workflow').hidden,false);
  assert.equal($('after').disabled,true);
  let reads=0;
  function choose(id,bytes,wait){
    const el=$(id);
    el.value='synthetic-file.json';
    el.files=[{size:bytes.length,arrayBuffer:async()=>{reads++; if(wait)await wait;return Uint8Array.from(bytes).buffer;}}];
    el.trigger('change');
  }
  choose('after',original[1]);
  await tick();
  assert.equal(reads,0,'no after-file access before the choice is fixed');
  choose('before',original[0]);
  await tick();
  assert.equal($('transition').value,'');
  $('transition').value='qa-link'; $('transition').trigger('change');
  assert.equal($('expect-from').value,'');
  assert.equal($('expect-to').value,'');
  assert.equal($('lock').disabled,true);
  $('expect-from').value='qa-b'; $('expect-from').trigger('change');
  $('expect-to').value='qa-a'; $('expect-to').trigger('change');
  assert.equal($('after').disabled,true);
  $('lock').trigger('click');
  assert.equal($('after').disabled,false);
  choose('after',original[1]);
  await tick();
  assert.equal($('result').hidden,false);
  assert.equal($('count-pass').textContent,'3');
  assert.equal($('result-title').focused,true);
  assert.equal($('result').scrollOptions.block,'start');
  assert.equal($('result-origin').textContent,'自分のファイル');
  assert.equal($('result-observed').hidden,true);
  assert.equal($('sample-result-actions').hidden,true);
  assert.doesNotMatch($('result-next').textContent,/qa-link|qa_step|qa-a|qa-b/);
  choose('after',original[0]);
  assert.equal($('result').hidden,true,'clears the old positive before reading the next file');
  await tick();
  assert.equal($('count-pass').textContent,'2');
  assert.equal($('count-review').textContent,'1');

  let release;
  const slow=new Promise(resolve=>{release=resolve;});
  choose('after',original[1],slow);
  assert.equal($('result').hidden,true);
  $('unlock').trigger('click');
  assert.equal($('after').disabled,true);
  release();
  await tick();
  assert.equal($('result').hidden,true,'the old File completion never restores a result');
  assert.equal($('count-pass').textContent,'');

  $('lock').trigger('click');
  choose('after',Buffer.from('a non-JSON file'));
  await tick();
  assert.equal($('result').hidden,true);
  assert.match($('status').textContent,/後.*JSON/);
  $('reset').trigger('click');
  assert.equal($('after').disabled,true);
  assert.equal($('result').hidden,true);
  assert.equal($('expect-from').value,'');
});


test('the no-file walkthrough executes only the selected fixed pair after a person locks the expectation',()=>{
  const doc=localDocument();
  const $=id=>doc.getElementById(id);
  $('workflow').hidden=true;$('result').hidden=true;
  const decoded=[];
  runInNewContext(getScript(),{document:doc,Uint8Array,TextDecoder,
    atob(data){decoded.push(Buffer.from(data,'base64'));return atob(data);}}, {timeout:2000});
  assert.equal(decoded.length,0);
  $('mode-sample').trigger('click');
  assert.equal($('mode-sample').attributes['aria-pressed'],'true');
  assert.equal($('mode-own').attributes['aria-pressed'],'false');
  assert.equal($('before-own').hidden,true);
  assert.equal($('after-own').hidden,true);
  assert.match($('sample-before-direction').textContent,/A → B/);
  assert.equal($('sample-after-pair').disabled,true);
  assert.equal($('sample-after-same').disabled,true);
  $('sample-after-pair').trigger('click');
  assert.deepEqual(decoded,[original[0]],'nothing reads an after sample before the explicit condition');
  assert.equal($('result').hidden,true);
  $('sample-expect-reverse').trigger('click');
  assert.equal($('sample-after-pair').disabled,false);
  assert.match($('locked-scope').textContent,/B → A/);
  $('sample-after-pair').trigger('click');
  assert.equal($('result').hidden,false);
  assert.equal($('result-origin').textContent,'付属の見本');
  assert.equal($('sample-result-actions').hidden,false);
  assert.deepEqual(decoded,[original[0],original[1]]);
  assert.match($('result-observed').textContent,/期待：B → A。保存データの向き：前 A → B ／ 後 B → A/);
  const counts=()=>['pass','review','unverified'].map(k=>Number($('count-'+k).textContent));
  assert.deepEqual(counts(),[3,0,0]);
  $('sample-compare-again').trigger('click');
  assert.equal($('sample-actions').scrollOptions.block,'start');
  $('sample-after-same').trigger('click');
  assert.deepEqual(decoded,[original[0],original[1],original[0]]);
  assert.deepEqual(counts(),[2,1,0]);
  assert.match($('result-next').textContent,/組になる見本.*JSONの用意は不要/);
  $('sample-swap').trigger('click');
  assert.equal($('result').hidden,true);
  assert.equal($('result-observed').textContent,'');
  assert.equal($('sample-after-pair').disabled,true);
  assert.match($('sample-before-direction').textContent,/B → A/);
  $('sample-expect-reverse').trigger('click');
  $('sample-after-pair').trigger('click');
  assert.deepEqual(decoded,[original[0],original[1],original[0],original[1],original[0]]);
  assert.deepEqual(counts(),[1,2,0]);
  assert.match($('result-next').textContent,/順序が逆.*前後を元に戻す/);
  assert.equal($('sample-compare-again').textContent,'前後を元に戻す');
  $('sample-compare-again').trigger('click');
  assert.equal($('result').hidden,true);
  assert.equal($('sample-after-pair').disabled,true);
  assert.match($('sample-before-direction').textContent,/A → B/);
  $('sample-expect-reverse').trigger('click');
  $('sample-after-pair').trigger('click');
  assert.deepEqual(counts(),[3,0,0]);
  $('sample-to-own').trigger('click');
  assert.equal($('mode-own').attributes['aria-pressed'],'true');
  assert.equal($('before-own').hidden,false);
  assert.equal($('sample-actions').hidden,true);
  assert.equal($('result').hidden,true);
  assert.equal($('result-origin').textContent,'');
  assert.equal($('after').disabled,true);
  $('mode-sample').trigger('click');
  assert.match($('sample-before-direction').textContent,/A → B/);
  assert.equal($('sample-after-pair').disabled,true);
  $('sample-expect-forward').trigger('click');
  $('sample-after-pair').trigger('click');
  assert.deepEqual(counts(),[1,2,0], 'choosing the opposite expectation changes the proof on the same inputs');
  assert.equal($('sample-compare-again').textContent,'期待する向きを選び直す');
  $('sample-compare-again').trigger('click');
  assert.equal($('result').hidden,true);
  assert.equal($('sample-after-pair').disabled,true);
  assert.equal($('sample-expect-reverse').focused,true);
});

test('a remaining custom-file read cannot override a new sample-mode result in either phase',async()=>{
  const doc=localDocument();
  const $=id=>doc.getElementById(id);
  runInNewContext(getScript(),{document:doc,Uint8Array,TextDecoder,atob},{timeout:2000});
  function select(id,bytes,waiting){
    $(id).files=[{size:bytes.length,arrayBuffer:async()=>{
      if(waiting)await waiting;
      return Uint8Array.from(bytes).buffer;
    }}];
    $(id).trigger('change');
  }
  function sample(){
    $('mode-sample').trigger('click');
    $('sample-expect-reverse').trigger('click');
    $('sample-after-same').trigger('click');
  }
  function frozenOwn(){
    $('transition').value='qa-link';$('transition').trigger('change');
    $('expect-from').value='qa-b';$('expect-from').trigger('change');
    $('expect-to').value='qa-a';$('expect-to').trigger('change');
    $('lock').trigger('click');
  }
  for (const side of ['before','after']) {
    $('mode-own').trigger('click');
    let release;
    let wait=new Promise(resolve=>{release=resolve;});
    if (side==='after'){
      select('before',original[0]);
      await tick();
      frozenOwn();
    }
    select(side,original[side==='before'?0:1],wait);
    sample();
    release();
    await tick();
    assert.equal($('count-pass').textContent,'2');
    assert.equal($('count-review').textContent,'1');
    assert.equal($('result-origin').textContent,'付属の見本');
    assert.equal($('before').files.length,0);
    assert.equal($('after').files.length,0);
    assert.equal($('before').attributes['aria-busy'],undefined);
    assert.equal($('after').attributes['aria-busy'],undefined);
    assert.match($('result-observed').textContent,/前 A → B ／ 後 A → B/);
    $('mode-own').trigger('click');
    assert.equal($('result').hidden,true);
    assert.equal($('transition').value,'');
    assert.equal($('after').disabled,true);
  }
});

test('own-file mode has stable endpoint labels in either orientation and never preselects an expectation',async()=>{
  const doc=localDocument();
  const $=id=>doc.getElementById(id);
  runInNewContext(getScript(),{document:doc,Uint8Array,TextDecoder,atob},{timeout:2000});
  $('mode-own').trigger('click');
  function options(id){return $(id).children.map(el=>[el.value,el.textContent]);}
  async function before(bytes){
    $('before').files=[{size:bytes.length,arrayBuffer:async()=>Uint8Array.from(bytes).buffer}];
    $('before').trigger('change');
    await tick();
    $('transition').value='qa-link';
    $('transition').trigger('change');
  }
  const reversedStates=JSON.parse(original[1]);
  reversedStates.states.reverse();
  const sameLabel=JSON.parse(original[1]);
  sameLabel.states.reverse();
  sameLabel.states.forEach(state=>{state.name='同じ名前';});
  for(const [bytes,nameA,nameB] of [
    [original[0],'A','B'],[original[1],'A','B'],[Buffer.from(JSON.stringify(reversedStates)),'A','B'],
    [Buffer.from(JSON.stringify(sameLabel)),'同じ名前','同じ名前']
  ]){
    await before(bytes);
    const expected=[['qa-a',nameA+'（ID: qa-a）'],['qa-b',nameB+'（ID: qa-b）']];
    for(const id of ['expect-from','expect-to']){
      assert.deepEqual(options(id).slice(1),expected);
      assert.equal($(id).value,'','do not choose an intention on behalf of the user');
    }
    assert.equal($('lock').disabled,true);
    assert.equal($('after').disabled,true);
  }
});

test('the draft distinguishes observed before from explicit intent, including a useful same-direction control',async()=>{
  const doc=localDocument();
  const $=id=>doc.getElementById(id);
  runInNewContext(getScript(),{document:doc,Uint8Array,TextDecoder,atob},{timeout:2000});
  const choose=async (id,bytes)=>{
    $(id).files=[{size:bytes.length,arrayBuffer:async()=>Uint8Array.from(bytes).buffer}];
    $(id).trigger('change');
    await tick();
  };
  const change=(id,value)=>{$(id).value=value;$(id).trigger('change');};
  const counts=()=>['pass','review','unverified'].map(k=>Number($('count-'+k).textContent));
  $('mode-own').trigger('click');
  for(const [before,after,expected,same] of [
    [original[0],original[1],[3,0,0],false],[original[1],original[0],[1,2,0],true]
  ]){
    await choose('before',before);
    change('transition','qa-link');
    assert.equal($('scope-preview').hidden,true);
    assert.equal($('after').disabled,true);
    change('expect-from','qa-b');
    assert.equal($('scope-preview').hidden,true);
    change('expect-to','qa-a');
    assert.equal($('scope-preview').hidden,false);
    assert.match($('scope-preview').textContent,/前のJSONで読んだ向き：.*固定前の期待：B.*→ A/);
    assert.equal($('scope-preview').dataset.tone,same?'check':'');
    assert.equal($('scope-preview').textContent.includes('前と同じ向き'),same);
    assert.equal($('after').disabled,true);
    assert.equal($('lock').disabled,false,'show the issue but preserve explicit choice');
    $('lock').trigger('click');
    assert.equal($('scope-preview').hidden,true);
    assert.match($('locked-scope').textContent,/固定した期待：B.*→ A/);
    assert.equal($('after').disabled,false);
    await choose('after',after);
    assert.deepEqual(counts(),expected);
    $('unlock').trigger('click');
    assert.equal($('result').hidden,true);
    assert.equal($('scope-preview').hidden,false);
    assert.equal($('after').disabled,true);
  }
  $('mode-sample').trigger('click');
  assert.equal($('scope-preview').hidden,true);
});
