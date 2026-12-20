import {mkdirSync, writeFileSync, readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {plan,synthetic} from './model.mjs';
import {evaluate,normalized,playwright,markdown} from '../engine.mjs';
mkdirSync('demo-output',{recursive:true});
for(const [name,data] of [['plan',plan],['synthetic',synthetic]])writeFileSync('demo-output/'+name+'.json',JSON.stringify(data,null,2)+'\n');
const cli=fileURLToPath(new URL('../node_modules/@playwright/test/cli.js',import.meta.url));
const run=spawnSync(process.execPath,[cli,'test'],{stdio:'inherit'});
if(run.error)throw run.error;
assert.equal(run.status,1,'Expected one browser failure from the intentionally mouse-only demo control.');
const browser=playwright(JSON.parse(readFileSync('demo-output/playwright.json','utf8')));
const report=evaluate(plan,[...browser,...normalized(synthetic)]);
assert.deepEqual(Object.fromEntries(report.gates.map(g=>[g.id,g.status])),{
  'first-link':'PASS','save-migration':'PASS','physical-feedback':'UNVERIFIED','keyboard-preview':'FAIL','phone-latency':'UNVERIFIED'
});
assert.equal(report.gates.find(g=>g.id==='physical-feedback').evidence[0].reason,'different environment');
assert.ok(report.gates.find(g=>g.id==='phone-latency').evidence.some(e=>e.reason==='stale or different build'));
assert.equal(report.gateStatus,'HOLD');
const body=markdown(report);
writeFileSync('demo-output/review.md',body);
console.log('\nVerified synthetic HOLD. See demo-output/review.md. The Playwright failure above is intentional.');

