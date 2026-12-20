import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {cpSync,existsSync,mkdtempSync,readFileSync,readdirSync,realpathSync,renameSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=dirname(fileURLToPath(import.meta.url));
const sample=join(root,'docs/claim-coverage-demo.html');
const source=JSON.parse(readFileSync(join(root,'package.json'),'utf8')).files;
function start(t){
  const p=realpathSync(mkdtempSync(join(tmpdir(),'rtc-quickstart-test-')));
  t.after(()=>rmSync(p,{recursive:true,force:true}));
  return p;
}
function run(cwd,args,exit=0,checkout=root,permitWrite=false) {
  const c=spawnSync(process.execPath,['--permission','--allow-fs-read='+checkout,'--allow-fs-read='+cwd,
    ...(permitWrite?['--allow-fs-write='+cwd]:[]),join(checkout,'review.mjs'),'--quickstart',...args],
    {cwd,env:{HOME:cwd,CODEX_HOME:cwd,GITHUB_STEP_SUMMARY:join(cwd,'summary.md')},encoding:'utf8',timeout:12000});
  assert.ifError(c.error);
  assert.equal(c.status,exit,c.stderr+c.stdout);
  assert.ok(!existsSync(join(cwd,'summary.md')));
  return c;
}
function clone(cwd) {
  const packageRoot=join(cwd,'package');
  for(const ref of source)cpSync(join(root,ref),join(packageRoot,ref));
  cpSync(join(root,'package.json'),join(packageRoot,'package.json'));
  return packageRoot;
}

test('quickstart in a blank directory needs no filesystem writes, child, account or input bundle',t=>{
  const cwd=start(t);
  const p=run(cwd,[]);
  assert.match(p.stdout,/見本を表示.*再実行していません/);
  assert.match(p.stdout,/合格5・要確認0・未確認1。全体は保留/);
  assert.match(p.stdout,/全削除.*自己テスト.*記録がありません/);
  assert.equal(p.stderr,'');
  assert.deepEqual(readdirSync(cwd),[]);
  const en=run(cwd,['--en']);
  assert.match(en.stdout,/5 passed, 0 need review, 1 unverified. Overall: HOLD/);
  assert.match(en.stdout,/No tests were rerun/);
  assert.deepEqual(readdirSync(cwd),[]);
});
test('one command writes exactly the bundled report to a new path',t=>{
  const cwd=start(t),name='メモの見本 preview.html';
  const p=run(cwd,['--report',name],0,root,true);
  assert.match(p.stdout,/全体は保留/);assert.match(p.stdout,/HTMLを保存/);
  assert.deepEqual(readFileSync(join(cwd,name)),readFileSync(sample));
  const before=readFileSync(join(cwd,name));
  const refusal=run(cwd,['--report',name],2,root,true);
  assert.equal(refusal.stdout,'');
  assert.deepEqual(readFileSync(join(cwd,name)),before);
});
test('missing or same-length altered bundled files cannot display a green or fabricated preview',t=>{
  const cwd=start(t);
  const p=clone(cwd),receipt=join(p,'demo/claims/partial/run.json');
  const b=readFileSync(receipt);b[b.length-1]^=1;writeFileSync(receipt,b);
  for(let i=0;i<2;i++){
    const e=run(cwd,['--report','no.html'],2,p,true);
    assert.match(e.stderr,/付属の見本を確認できません/);
    assert.equal(e.stdout,'');assert.ok(!existsSync(join(cwd,'no.html')));
    if(i===0)rmSync(receipt);
  }
});
test('a matching sample directory reached by a symlink is not accepted',{skip:process.platform==='win32'},t=>{
  const cwd=start(t),p=clone(cwd),dir=join(p,'demo/claims/partial');
  renameSync(dir,dir+'-other');
  symlinkSync('partial-other',dir,'dir');
  assert.equal(run(cwd,[],2,p).stdout,'');
});
test('quickstart has no CI, command, user-selected fixture or combined flags mode',t=>{
  const cwd=start(t);
  for(const args of [['--ci'],['--en','--report','x.html'],['external.json'],['--connect'],['--report','x.txt']]){
    assert.equal(run(cwd,args,2,root,true).stdout,'');
  }
  assert.deepEqual(readdirSync(cwd),[]);
});
