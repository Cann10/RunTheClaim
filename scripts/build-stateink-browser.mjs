// Bundle the trusted local source into one offline browser file. No packages,
// app entry points or downloads. The only data inputs are two pinned bundled exports.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const output=new URL('../docs/compare-stateink-browser.html',import.meta.url);
const template=read('browser/stateink-compare.template.html');
const ui=read('browser/stateink-compare-ui.js');
function localClosure(path,binding,exports){
  let src=read(path);
  for(const name of exports){
    const declaration=new RegExp('^export (function|const) '+name+'\\b','m');
    assert.match(src,declaration,'Expected an explicitly permitted module export.');
    src=src.replace(declaration,'$1 '+name);
  }
  assert.doesNotMatch(src,/^\s*(?:import|export)\s/m,'Only the audited pure module is embedded.');
  return 'const '+binding+' = (() => {\n'+src+'\nreturn Object.freeze({'+exports.join(',')+'});\n})();';
}
const core=localClosure('stateink-compare-core.mjs','rtcCore',
  ['maxStateInkBytes','stateInkInputError','parseStateInkExport','validateStateInkIntent','compareStateInkData']);
const view=localClosure('stateink-pair-presentation.mjs','rtcView',['stateInkPairPresentation']);
// Base64 preserves the exact source downloads, including their whitespace.
const fixtures={
  before:'883f85e6fc30fcb6ae95a5ac44e5092749e31366cb4a3043b82a7c57edf12067',
  after:'2c327ab3ae2b4f92d251099bb124276f920e87bc044012b16dab3f88cd780595'
};
const sampleEntries=Object.entries(fixtures).map(([side,expected])=>{
  const data=readFileSync(new URL('../demo/stateink-comparison/'+side+'-stateink.json',import.meta.url));
  assert.equal(createHash('sha256').update(data).digest('hex'),expected,
    'The bundled sample export must match the original download.');
  return [side,data.toString('base64')];
});
const samples='const rtcSamples=Object.freeze('+JSON.stringify(Object.fromEntries(sampleEntries))+');';
const script='\n(()=>{\n\'use strict\';\n'+core+'\n'+view+'\n'+samples+'\n/* RTC_DOM_BINDINGS */\n'+ui+'\n})();\n';
assert.doesNotMatch(script,/<\/script\b/i);
assert.doesNotMatch(template,/<script\b|https?:\/\/|<form\b|\bon\w+\s*=/i);
assert.equal(template.split('<!-- RTC_SCRIPT -->').length,2);
assert.equal(template.split('RTC_SCRIPT_SHA').length,2);
const pin=createHash('sha256').update(script).digest('base64');
const html=template.replace('RTC_SCRIPT_SHA',pin).replace('<!-- RTC_SCRIPT -->',()=>'<script>'+script+'</script>');
const [mode,extra]=process.argv.slice(2);
if(mode==='--check'&&!extra)assert.equal(readFileSync(output,'utf8'),html,'Regenerate the offline browser tool from its bundled sources.');
else if(!mode)writeFileSync(output,html,{mode:0o644});
else throw new Error('Use node scripts/build-stateink-browser.mjs [--check].');
console.log('StateInk offline browser tool | shared comparator bundle and script hash match.');
