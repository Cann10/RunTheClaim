import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {SUPPORTED_NODE_RANGE,supportsNode} from './engine.mjs';

const cli=new URL('./review.mjs',import.meta.url);
function temp(t) {
  const dir=mkdtempSync(join(realpathSync(tmpdir()),'runtheclaim-floor-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function run(file,args,dir,pretend) {
  // This exercises the decision boundary only. The old executable is
  // independently checked separately on the Mac, not simulated here.
  const url=file instanceof URL ? file : new URL(file,'file:///');
  const source=[
    'Object.defineProperty(process.versions,"node",{value:'+JSON.stringify(pretend)+'});',
    'process.argv='+JSON.stringify([process.execPath,fileURLToPath(url),...args])+';',
    'await import('+JSON.stringify(url.href)+');'
  ].join(' ');
  const argv=pretend?['--input-type=module','--eval',source]:[fileURLToPath(url),...args];
  const child=spawnSync(process.execPath,argv,{cwd:dir,env:{},encoding:'utf8',timeout:10000});
  assert.ifError(child.error);
  return child;
}

test('documented stable node floor and range have exact boundary behavior',()=>{
  const load=url=>JSON.parse(readFileSync(new URL(url,import.meta.url),'utf8'));
  assert.equal(load('./package.json').engines.node,SUPPORTED_NODE_RANGE);
  assert.equal(load('./package-lock.json').packages[''].engines.node,SUPPORTED_NODE_RANGE);
  for(const ver of ['22.13.0','22.13.1','22.99.99','24.0.0','26.13.1']) assert.equal(supportsNode(ver),true,ver);
  for(const ver of ['20.20.0','22.0.0','22.12.0','22.12.99','23.0.0','23.5.0','24.0.0-pre','v24.0.0','24.0','24.0.a','bad'])
    assert.equal(supportsNode(ver),false,ver);
});

test('unsupported runtime stops before config access, child launch, audit or setup',t=>{
  const dir=temp(t);
  for(const [args,language] of [
    [['--demo-runtime','--json'],'ja'],
    [['--demo-runtime','--audit','fresh-audit.json'],'ja'],
    [['--demo-runtime','--en'],'en'],
    [['--connect','never-open.json','--allow-local-maker','--audit','fresh-audit.json'],'ja'],
    [['--init-claims','never-create'],'ja'],
    [['--claims','never-open.json'],'ja'],
    [['--codex-preflight','--json'],'ja'],
    [['--codex-preflight','--en'],'en'],
    [['--quickstart','--report','never-preview.html'],'ja'],
    [['--quickstart','--en'],'en'],
  ]){
    const p=run(cli,args,dir,'22.12.0');
    assert.equal(p.status,2,p.stderr);
    assert.equal(p.stdout,'');
    assert.match(p.stderr,/22\.13\.0/);
    assert.match(p.stderr,/24\.0\.0/);
    assert.match(p.stderr,/v22\.12\.0/);
    assert.match(p.stderr,/node --version/);
    assert.match(p.stderr,language==='en'?/no checks were started/:/検証は開始していません/);
    assert.doesNotMatch(p.stderr,/never-open|HOLD|TypeError/);
    assert.equal(existsSync(join(dir,'fresh-audit.json')),false);
    assert.equal(existsSync(join(dir,'never-create')),false);
    assert.equal(existsSync(join(dir,'never-preview.html')),false);
  }
  const supported=run(cli,['--help'],dir,'22.13.0');
  assert.equal(supported.status,0);
  assert.match(supported.stdout,/22\.13\.0/);
  const version=run(cli,['--version'],dir);
  const pkg=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8'));
  assert.equal(version.stdout.trim(),'RunTheClaim '+pkg.version);
});

test('a prepared local checker on an older runtime aborts before loading the artifact',t=>{
  const dir=temp(t), project=join(dir,'approved');
  const created=run(cli,['--init-claims',project],dir);
  assert.equal(created.status,0,created.stderr);
  assert.match(readFileSync(join(project,'START.md'),'utf8'),/22\.13\.0/);
  writeFileSync(join(project,'candidate.mjs'),"throw new Error('CANDIDATE_MUST_NOT_START');");
  const url=pathToFileURL(join(project,'checks.mjs'));
  const p=run(url,[],dir,'22.12.0');
  assert.notEqual(p.status,0);
  assert.equal(p.stdout,'');
  assert.match(p.stderr,/22\.13\.0/);
  assert.doesNotMatch(p.stderr,/CANDIDATE_MUST_NOT_START/);
});
