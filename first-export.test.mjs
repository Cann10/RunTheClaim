import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {verify} from './claims.mjs';

const cli=fileURLToPath(new URL('./review.mjs',import.meta.url));
const caseArgs=['--case','Trim a label','  Latte  ','Latte'];
const select=['--export','trimLabel'];
const trim='export const trimLabel = text => text.trim();\n';
const self="export const selfTests = {'first-check': t => t.equal(trimLabel(' Ice Tea '),'Ice Tea')};\n";
function run(program,args,cwd,expect=0) {
  const p=spawnSync(process.execPath,[program,...args],{encoding:'utf8',cwd,timeout:10000});
  assert.ifError(p.error);
  assert.equal(p.status,expect,p.stderr+p.stdout);
  return p.stdout;
}
function newDir(t) {
  const cwd=mkdtempSync(join(realpathSync(tmpdir()),'feature-evidence-named-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  return cwd;
}
function fixture(t,code,named=select) {
  const cwd=newDir(t), dir=join(cwd,'検証 1');
  const file=name=>join(dir,name);
  const manifest=file('claims.json'), checker=file('checks.mjs');
  run(cli,['--init-claims',dir,...named,...caseArgs],cwd);
  writeFileSync(file('candidate.mjs'),code);
  const receipt=JSON.parse(run(checker,[],cwd));
  writeFileSync(file('run.json'),JSON.stringify(receipt));
  const serialized=run(cli,['--claims',manifest,'--json'],cwd,verify(manifest).status==='PASS'?0:1);
  const report=JSON.parse(serialized);
  return {cwd,manifest,file,report,item:report.items[0],receipt};
}

test('a named existing function needs no rename or wrapper; only explicit recording can pass',t=>{
  const {report,item,file,manifest,cwd}=fixture(t,trim+self);
  assert.equal(report.status,'PASS');
  assert.equal(item.probe.value,'Latte');
  assert.equal(item.test.assertions,1);
  assert.match(run(cli,['--claims',manifest],cwd),/合格は指定の1例のみ/);
  assert.match(run(cli,['--claims',manifest,'--en'],cwd),/one example/);
  assert.equal(readFileSync(file('candidate.mjs'),'utf8'),trim+self);
  assert.match(readFileSync(file('START.md'),'utf8'),/trimLabel\(input\)/);
  assert.doesNotMatch(readFileSync(file('checks.mjs'),'utf8'),/Latte/);
  writeFileSync(file('checks.mjs'),'\n// changed connector\n',{flag:'a'});
  assert.equal(JSON.parse(run(cli,['--claims',manifest,'--json'],cwd,1)).items[0].reason,'stale_evidence');
});
test('a valid export with no self-test is observed but never passed',t=>{
  const {report,item,cwd,manifest}=fixture(t,trim);
  assert.match(run(cli,['--claims',manifest],cwd,1),/動作は期待どおり。自己テストの記録なし/);
  assert.equal(item.probe.value,'Latte');
  assert.equal(item.reason,'missing_test');
  assert.deepEqual(report.counts,{pass:0,review:0,unverified:1});
});
test('a missing default run is not a runtime failure; show the next step without disclosing samples',t=>{
  const {cwd,manifest,item,report}=fixture(t,trim,[]);
  assert.equal(item.reason,'missing_export');
  assert.deepEqual(item.probe,{status:'missing',cause:'missing_export'});
  assert.equal(item.test.status,'missing');
  assert.deepEqual(report.counts,{pass:0,review:0,unverified:1});
  for(const flags of [[],['--en']]){
    const text=run(cli,['--claims',manifest,...flags],cwd,1);
    assert.match(text,/--export/);
    assert.doesNotMatch(text,/Latte|TypeError|実行時エラー|runtime error/);
  }
});
test('missing and non-callable named exports never fall back to run, even if a self-test passes',t=>{
  for(const declaration of ['', 'export const trimLabel = "not a function";']){
    const {item}=fixture(t,declaration+
      "export const run=x=>x.trim(); export const selfTests={'first-check':t=>t.equal(run(' Tea '),'Tea')};");
    assert.equal(item.test.status,'pass');
    assert.equal(item.reason,'missing_export');
    assert.equal(item.status,'UNVERIFIED');
  }
});
test('actual application exceptions and wrong observed output still need review',t=>{
  const {item}=fixture(t,"export async function trimLabel(x){throw new TypeError('private detail');}");
  assert.deepEqual(item.probe,{status:'error',error:'TypeError',origin:'application_call'});
  assert.equal(item.status,'REVIEW');
  assert.equal(item.reason,'execution_error');
  assert.doesNotMatch(JSON.stringify(item),/private detail/);
  const mismatch=fixture(t,"export const trimLabel = x=>x;").item;
  assert.equal(mismatch.reason,'behavior_mismatch');
  assert.equal(mismatch.status,'REVIEW');
});
test('an actual failing or empty self-test keeps priority over a missing export',t=>{
  for(const [body,reason] of [["t.equal(' A ','A')",'test_failed'],["throw new Error('detail')",'execution_error'],['','zero_tracked_assertions']]){
    const {item}=fixture(t,"export const selfTests={'first-check':t=>{"+body+"}};");
    assert.equal(item.reason,reason);
    assert.equal(item.status,'REVIEW');
  }
});
test('diagnostics accept only allowlisted causes; old missing probes stay generic',t=>{
  const {receipt,manifest}=fixture(t,trim+self);
  const row=receipt.records[0];
  const reason=probe=>verify(manifest,{...receipt,records:[{...row,probe}]}).items[0].reason;
  assert.equal(reason({status:'missing'}),'missing_probe');
  assert.equal(reason({status:'missing',cause:'runner_permission'}),'runner_permission');
  assert.equal(reason({status:'missing',cause:'something_else'}),'invalid_evidence');
  assert.equal(reason({status:'missing',cause:'missing_export',value:'Latte'}),'invalid_evidence');
  assert.equal(reason({...row.probe,cause:'missing_export'}),'invalid_evidence');
});
test('one short export name only; invalid setups create no folder and cannot overwrite',t=>{
  const cwd=newDir(t),target=join(cwd,'new');
  for(const args of [['--export'],['--export',''],['--export','nested.name'],['--export','folder/run'],
      ['--export','123'],['--export','s'.repeat(65)],['--export','two names'],[...select,'--case','x','y'],
      [...select,...select],[...caseArgs,...select]]){
    run(cli,['--init-claims',target,...args],cwd,2);
    assert.equal(existsSync(target),false);
  }
  run(cli,['--init-claims',target,...select],cwd);
  const checker=join(target,'checks.mjs'), original=readFileSync(checker,'utf8');
  run(cli,['--init-claims',target,'--export','run'],cwd,2);
  assert.equal(readFileSync(checker,'utf8'),original);
  assert.equal(existsSync(join(target,'candidate.mjs')),false);
  assert.equal(existsSync(join(target,'run.json')),false);
});
test('without a connected behavior the maker is not asked to repair evidence',t=>{
  const cwd=newDir(t);
  run(cli,['--init-claims','approved',...select,...caseArgs],cwd);
  writeFileSync(join(cwd,'maker.mjs'),"process.stdin.resume();process.stdin.on('end',()=>process.stdout.write(JSON.stringify({claimed:['first-check'],source:'export const another=x=>x.trim();'})));");
  writeFileSync(join(cwd,'config.json'),JSON.stringify({
    schema:1,task:'Trim a label',manifest:'approved/claims.json',workspace:'stage',
    maker:{executable:process.execPath,args:[join(cwd,'maker.mjs')]},maxRepairs:3
  }));
  const args=['--connect','config.json','--json'];
  assert.equal(JSON.parse(run(cli,args,cwd,1)).reason,'permission');
  assert.equal(existsSync(join(cwd,'stage')),false);
  const audit=JSON.parse(run(cli,[...args,'--allow-local-maker'],cwd,1));
  assert.equal(audit.status,'HOLD');
  assert.equal(audit.reason,'evidence');
  assert.equal(audit.repairs,0);
  assert.equal(audit.history.length,1);
  assert.equal(audit.history[0].differences[0].reason,'missing_export');
  assert.doesNotMatch(JSON.stringify(audit),/Latte|trimLabel/);
  assert.equal(existsSync(join(cwd,'stage','maker-1')),false);
});
