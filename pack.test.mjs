// Run via npm run test:pack. This test needs the local npm CLI, never the
// registry. The disposable consumer has neither a checkout nor node_modules.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join,dirname} from 'node:path';
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
const root=dirname(fileURLToPath(import.meta.url));
const pkg=JSON.parse(readFileSync(join(root,'package.json'),'utf8'));
test('pack exact allowlist, then invoke the private tarball offline in a new consumer',t=>{
  const base=mkdtempSync(join(tmpdir(),'feature-evidence-pack-'));
  t.after(()=>rmSync(base,{recursive:true,force:true}));
  const other=join(base,'consumer app');
  mkdirSync(other);
  function npm(cwd,args,want=0) {
    const binary=process.env.npm_execpath;
    const command=binary?process.execPath:'npm';
    const env={...process.env,GITHUB_STEP_SUMMARY:join(base,'test-summary.md'),npm_config_offline:'true',npm_config_cache:join(base,'cache'),
      npm_config_ignore_scripts:'true',npm_config_audit:'false',npm_config_fund:'false',
      npm_config_update_notifier:'false'};
    const child=spawnSync(command,[...(binary?[binary]:[]),...args],{cwd,env,encoding:'utf8',timeout:30000});
    assert.ifError(child.error);
    assert.equal(child.status,want,child.stderr+child.stdout);
    return child.stdout;
  }
  assert.equal(pkg.private,true);
  assert.equal(pkg.license,'MIT');
  const lock=JSON.parse(readFileSync(join(root,'package-lock.json'),'utf8'));
  assert.equal(lock.packages[''].license,'MIT');
  const license=readFileSync(join(root,'LICENSE'));
  assert.equal(createHash('sha256').update(license).digest('hex'),'93f0425b3793f870157841d7e35c03409c63536003068f004a04be2fc6114dac');
  assert.match(readFileSync(join(root,'THIRD-PARTY-NOTICES.md'),'utf8'),/Apache-2\.0/);
  assert.equal(pkg.engines.node,'^22.13.0 || >=24.0.0');
  assert.equal(pkg.name,'runtheclaim');
  assert.deepEqual(pkg.bin,{'runtheclaim':'review.mjs','feature-evidence':'review.mjs'});
  for(const deps of ['dependencies','optionalDependencies','peerDependencies','bundledDependencies'])
    assert.equal(pkg[deps],undefined);
  const [tar]=JSON.parse(npm(root,['pack','--json','--offline','--ignore-scripts','--pack-destination',other]));
  assert.deepEqual(tar.files.map(f=>f.path).sort(),[...pkg.files,'package.json','README.md'].sort());
  assert.deepEqual(tar.bundled,[]);
  assert.equal(tar.filename,pkg.name+'-'+pkg.version+'.tgz');
  const binary=(args,want,bin='runtheclaim')=>npm(other,['exec','--offline','--yes','--package=./'+tar.filename,'--',bin,...args],want);
  assert.equal(binary(['--version']).trim(),'RunTheClaim '+pkg.version);
  assert.equal(binary(['--version'],0,'feature-evidence').trim(),'RunTheClaim '+pkg.version);
  const scenarios=JSON.parse(binary(['--demo-ai-scenarios']));
  assert.deepEqual(scenarios.scenarios.map(row=>row.id),['csv','locker']);
  assert.equal(scenarios.modelLaunch,false);
  const preflight=JSON.parse(binary(['--codex-preflight','--json'],1));
  assert.deepEqual(preflight.bundledEvidence,{status:'MATCH',matched:11,expected:11});
  assert.equal(preflight.officialCodex.status,'UNVERIFIED');
  assert.equal(preflight.officialCodex.model,'NOT_RUN');
  assert.match(binary(['--codex-preflight','--en'],1,'feature-evidence'),/Official Codex: UNVERIFIED/);
  const incomplete=join(root,'demo/claims/partial/claims.json');
  const partial=JSON.parse(binary(['--claims',incomplete,'--json'],1));
  assert.deepEqual(partial.counts,{pass:5,review:0,unverified:1});
  writeFileSync(join(other,'partial.json'),JSON.stringify(partial));
  binary(['--claim-report','partial.json','claims.html']);
  assert.match(readFileSync(join(other,'claims.html'),'utf8'),/全体は保留（HOLD）/);
  assert.match(binary(['--pr-summary','partial.json','--en'],0,'feature-evidence'),/HOLD.*1 unverified/);
  assert.match(binary(['--quickstart']),/合格5・要確認0・未確認1。全体は保留/);
  assert.match(binary(['--quickstart','--en'],0,'feature-evidence'),/Overall: HOLD/);
  binary(['--quickstart','--report','first-run.html']);
  const preview=readFileSync(join(other,'first-run.html'),'utf8');
  assert.equal(preview,readFileSync(join(root,'docs/claim-coverage-demo.html'),'utf8'));
  binary(['--quickstart','--report','first-run.html'],2);
  assert.equal(readFileSync(join(other,'first-run.html'),'utf8'),preview);



  const replay=JSON.parse(binary(['--demo','--json']));
  assert.equal(replay.status,'PASS');
  const legacy=JSON.parse(binary(['--demo','--json'],0,'feature-evidence'));
  assert.deepEqual(legacy.history.map(row=>row.counts),replay.history.map(row=>row.counts));
  assert.equal(legacy.status,replay.status);
  if(process.platform!=='win32'){
    assert.match(binary(['--help']),/^Usage: runtheclaim --demo/);
    assert.match(binary(['--help'],0,'feature-evidence'),/^Usage: feature-evidence --demo/);
  }
  assert.deepEqual(replay.history.map(row=>row.counts.pass),[1,6]);
  assert.match(binary(['--demo-runtime']),/CSVに空欄.+TypeError/);
  const runtime=JSON.parse(binary(['--demo-runtime','--json']));
  assert.deepEqual(runtime.history.map(row=>row.counts.pass),[1,2]);
  assert.equal(runtime.history[0].differences[0].probe.exitCode,1);
  binary(['--demo-runtime','--report','bundled-report.html']);
  const live = readFileSync(join(other,'bundled-report.html'),'utf8');
  assert.match(live,/期待2件、実測2件/);
  assert.match(live,/script-src 'none'/);
  assert.doesNotMatch(live,/<script|https?:/);
  binary(['--demo-runtime','--report','bundled-report.html'],2);
  assert.equal(readFileSync(join(other,'bundled-report.html'),'utf8'),live);
  const proofHost=join(base,'proof consumer');
  mkdirSync(proofHost);
  writeFileSync(join(proofHost,'package.json'),'{"private":true}');
  npm(proofHost,['install','--offline','--ignore-scripts','--no-audit','--no-save','--package-lock=false',join(other,tar.filename)]);
  const installed=join(proofHost,'node_modules','runtheclaim');
  const checkedDocs=new Set(), todoDocs=['README.md'];
  while(todoDocs.length){
    const doc=todoDocs.pop();
    if(checkedDocs.has(doc))continue;
    checkedDocs.add(doc);
    const prose=readFileSync(join(installed,doc),'utf8').replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1\s*$/gm,'');
    for(const m of prose.matchAll(/\]\(([^)]+)\)/g)){
      const link=m[1].split('#')[0];
      if(!link||/^(https?:|mailto:|data:)/.test(link))continue;
      const path=join(dirname(doc),link);
      assert.ok(!path.startsWith('..'));
      readFileSync(join(installed,path));
      if(path.endsWith('.md'))todoDocs.push(path);
    }
  }
  assert.ok(checkedDocs.has(join('docs','first-run.md'))&&checkedDocs.has(join('docs','archived-ai-evidence.md')));
  const recheck=spawnSync(process.execPath,[join(installed,'review.mjs'),'--verify-ai-evidence'],{
     cwd:proofHost,env:{},input:Buffer.alloc(10563,0x41),encoding:'utf8',timeout:12000});
  assert.ifError(recheck.error);assert.equal(recheck.status,1,recheck.stderr);
  assert.equal(JSON.parse(recheck.stdout).status,'ARCHIVE_NOT_VERIFIED');
  const helper=join(proofHost,'node_modules','runtheclaim','scripts','reproduce-offline.mjs');
  const proof=spawnSync(process.execPath,[helper,'--out','demo-evidence'],{cwd:proofHost,env:{},encoding:'utf8',timeout:14000});
  assert.ifError(proof.error);
  assert.equal(proof.status,0,proof.stderr+proof.stdout);
  assert.equal(readFileSync(join(proofHost,'demo-evidence','runtime-report.html'),'utf8'),live);
  const recorded=JSON.parse(readFileSync(join(proofHost,'demo-evidence','manifest.json'),'utf8'));
  assert.equal(recorded.packageVersion,pkg.version);
  assert.equal(recorded.verdict,'PASS');
  assert.equal(recorded.files['runtime-report.html'],createHash('sha256').update(live).digest('hex'));

  const declared=JSON.parse(binary(['--demo-coverage','--json'],1));
  assert.equal(declared.overall,'HOLD');
  assert.equal(declared.sameChecks,true);
  assert.deepEqual(declared.counts.after,{pass:2,review:0,unverified:1});
  binary(['--demo-coverage','--report','scope-proof.html'],1,'feature-evidence');
  const scopeHTML=readFileSync(join(other,'scope-proof.html'),'utf8');
  assert.match(scopeHTML,/すべて空欄のCSVは未確認/);
  assert.match(scopeHTML,/実施した2条件は合格。全体は保留/);
  binary(['--demo-coverage','--report','scope-proof.html'],2);
  assert.equal(scopeHTML,readFileSync(join(other,'scope-proof.html'),'utf8'));

  const expanded=JSON.parse(binary(['--demo-proof','--json']));
  assert.equal(expanded.stages.afterExtra.overall,'PASS');
  assert.equal(expanded.cases[2].afterExtra.actual,0);
  const held=JSON.parse(binary(['--demo-proof','--hold-only','--json'],1,'feature-evidence'));
  assert.equal(held.participation.extraAttempted,false);
  assert.equal(held.stages.afterExtra.counts.unverified,1);
  binary(['--demo-proof','--report','csv-proof.html']);
  assert.equal(readFileSync(join(other,'csv-proof.html'),'utf8'),readFileSync(join(root,'docs/csv-proof-walkthrough.html'),'utf8'));
  const historical=JSON.parse(binary(['--replay-stateink','--json'],1));
  assert.deepEqual(historical.counts,{pass:5,review:1,unverified:1});
  assert.equal(historical.stateInkExecuted,false);
  binary(['--replay-stateink','--report','stateink-report.html'],1,'feature-evidence');
  assert.equal(readFileSync(join(other,'stateink-report.html'),'utf8'),readFileSync(join(root,'docs/stateink-pr22.html'),'utf8'));
  const pairFiles=['before-stateink.json','after-stateink.json'].map(n=>
    join(root,'demo','stateink-comparison',n));
  const pairIntent=['--transition','qa-link','--expect','qa-b','qa-a'];
  const comparison=JSON.parse(binary(['--compare-stateink',...pairFiles,...pairIntent,'--json']));
  assert.deepEqual(comparison.counts,{pass:3,review:0,unverified:0});
  const reversed=JSON.parse(binary(['--compare-stateink',...pairFiles.toReversed(),...pairIntent,'--json'],1,'feature-evidence'));
  assert.deepEqual(reversed.counts,{pass:1,review:2,unverified:0});
  binary(['--compare-stateink',...pairFiles,...pairIntent,'--report','pair.html']);
  assert.equal(readFileSync(join(other,'pair.html'),'utf8'),readFileSync(join(root,'docs','stateink-comparison-demo.html'),'utf8'));
  const packedBrowser=readFileSync(join(proofHost,'node_modules','runtheclaim','docs','compare-stateink-browser.html'),'utf8');
  assert.equal(packedBrowser,readFileSync(join(root,'docs','compare-stateink-browser.html'),'utf8'));
  assert.match(packedBrowser,/connect-src 'none'/);
  binary(['--demo-runtime','--audit','runtime-audit.json']);
  binary(['--report','runtime-audit.json','from-saved.html']);
  assert.match(readFileSync(join(other,'from-saved.html'),'utf8'),/保存ファイルの表示/);
  assert.doesNotMatch(readFileSync(join(other,'from-saved.html'),'utf8'),/TypeError/);
  assert.match(binary(['--demo-runtime','--en'],0,'feature-evidence'),/same checks: 2\/2 passed/);
  binary(['--demo-runtime','--always-pass'],2);
  const check=(release,exit)=>JSON.parse(binary(['--claims',join(root,'demo/claims',release,'claims.json'),'--json'],exit));
  assert.equal(check('fixed',0).status,'PASS');
  assert.deepEqual(check('broken',1).counts,{pass:1,review:4,unverified:1});
  assert.equal(JSON.parse(binary(['--template'])).schema,1);
  binary(['--init','local-data']);
  assert.deepEqual(JSON.parse(readFileSync(join(other,'local-data','trials.json'),'utf8')).trials,[]);
  binary([join(root,'demo/review.bundle.json'),'--ci'],1);
  binary(['--claims','missing.json'],2);
});

