import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {cpSync,existsSync,linkSync,mkdtempSync,mkdirSync,readFileSync,realpathSync,renameSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {samePinnedId} from './pinned-bundle.mjs';

const source=dirname(fileURLToPath(import.meta.url));
function lab(t){
  const base=realpathSync(mkdtempSync(join(tmpdir(),'rtc-offline-preflight-')));
  t.after(()=>rmSync(base,{recursive:true,force:true}));
  const root=join(base,'preview'),home=join(base,'separate-home'),state=join(home,'isolated-state');
  cpSync(source,root,{recursive:true,filter:path=>!path.includes('/node_modules')&&!path.includes('/.git/')});
  mkdirSync(state,{recursive:true});
  const canary='synthetic-auth-not-for-output-お試し';
  for(const folder of [home,state])writeFileSync(join(folder,'auth.json'),canary);
  return {root,home,state,canary,summary:join(home,'step-summary.txt')};
}
function run(lab,...args){
  // The new option also runs with FS reads limited to the trusted package,
  // and without child process, worker or file write permissions.
  const p=spawnSync(process.execPath,['--permission','--allow-fs-read='+lab.root,
    join(lab.root,'review.mjs'),'--codex-preflight',...args],{
    cwd:lab.home,
    env:{HOME:lab.home,CODEX_HOME:lab.state,GITHUB_STEP_SUMMARY:lab.summary},
    encoding:'utf8',timeout:10000,
  });
  assert.ifError(p.error);
  for(const forbidden of [lab.canary,lab.home,lab.state])assert.ok(!(p.stdout+p.stderr).includes(forbidden));
  assert.ok(!existsSync(lab.summary));
  for(const folder of [lab.home,lab.state])assert.equal(readFileSync(join(folder,'auth.json'),'utf8'),lab.canary);
  return p;
}
function parsed(lab,exit,matched){
  const child=run(lab,'--json');
  assert.equal(child.status,exit,child.stderr);
  assert.equal(child.stderr,'');
  const found=JSON.parse(child.stdout);
  assert.equal(found.schema,1);
  assert.equal(found.scope,'offline_only');
  assert.deepEqual(found.bundledEvidence,{status:exit===1?'MATCH':'MISMATCH',matched,expected:11});
  assert.deepEqual(found.officialCodex,{status:'UNVERIFIED',
    host:process.platform==='win32'&&process.arch==='x64'?'windows_x64_pilot_scope':process.platform==='darwin'?'macos_pilot_scope':'outside_macos_pilot_scope',
    cli:'NOT_CHECKED',login:'NOT_CHECKED',model:'NOT_RUN'});
  return found.nextStep;
}

test('offline, pinned files match; official connection remains unverified',t=>{
  const fixture=lab(t);
  assert.equal(parsed(fixture,1,11),(process.platform==='darwin'||process.platform==='win32'&&process.arch==='x64')?
    'verify_dedicated_sign_in_and_allowance_separately':'separate_macos_pilot_required');
});
test('Japanese and English both make the reason for HOLD clear',t=>{
  const fixture=lab(t);
  const ja=run(fixture),en=run(fixture,'--en');
  assert.equal(ja.status,1);assert.equal(en.status,1);
  assert.match(ja.stdout,/11\/11.+一致/);assert.match(ja.stdout,/公式Codex：未確認/);
  assert.match(en.stdout,/11\/11 match/);assert.match(en.stdout,/Official Codex: UNVERIFIED/);
});
test('a missing report is not a clean offline result',t=>{
  const fixture=lab(t);
  rmSync(join(fixture.root,'docs/runtime-report.html'));
  assert.equal(parsed(fixture,2,10),'use_fresh_private_package');
});
test('same-length edits are detected, without showing interpolated input',t=>{
  const fixture=lab(t),path=join(fixture.root,'report.mjs');
  const buf=readFileSync(path);buf[buf.length-1]^=1;writeFileSync(path,buf);
  assert.equal(parsed(fixture,2,10),'use_fresh_private_package');
});
test('the checker does not follow an alternate directory or file by link',{skip:process.platform==='win32'},t=>{
  const fixture=lab(t),good=join(fixture.root,'demo/runtime/fixed');
  renameSync(good,good+'-other');
  symlinkSync('fixed-other',good,'dir');
  const report=join(fixture.root,'docs/runtime-report.html');
  renameSync(report,report+'.other');
  symlinkSync('runtime-report.html.other',report,'file');
  assert.equal(parsed(fixture,2,7),'use_fresh_private_package');
});
test('a hard link is not accepted as a pinned bundled file',t=>{
  const fixture=lab(t),report=join(fixture.root,'docs/runtime-report.html');
  const alias=join(fixture.home,'report-link.html');
  linkSync(report,alias);
  assert.equal(parsed(fixture,2,10),'use_fresh_private_package');
});
test('preflight rejects other modes and paths without writing a CI summary',t=>{
  const fixture=lab(t);
  for(const args of [['--json','--en'],['--ci'],['--connect'],['--audit','elsewhere.json'],['auth.json']]){
    const p=run(fixture,...args);
    assert.equal(p.status,2,p.stderr);
    assert.equal(p.stdout,'');
    assert.match(p.stderr,/Usage:/);
  }
  assert.ok(!existsSync(join(fixture.home,'elsewhere.json')));
});

test('legacy Windows volume fallback needs the containing handle and an exact full-width file ID',()=>{
  const ino=9007199254740993n,file={dev:73n,ino};
  assert.equal(samePinnedId({dev:73n,ino},file),true);
  assert.equal(samePinnedId({dev:0n,ino},file),false);
  assert.equal(samePinnedId({dev:0n,ino},file,73n),true);
  assert.equal(samePinnedId({dev:(1n<<40n)+73n,ino},file,73n),true);
  assert.equal(samePinnedId({dev:0n,ino},file,72n),false);
  assert.equal(samePinnedId({dev:74n,ino},file,73n),false);
  assert.equal(samePinnedId({dev:0n,ino:ino-1n},file,73n),false);
  assert.equal(samePinnedId({dev:0n,ino},{dev:0n,ino},0n),false);
});
