import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=dirname(fileURLToPath(import.meta.url)),cli=join(root,'review.mjs');
const full=join(root,'demo/claims/fixed/claims.json'),partial=join(root,'demo/claims/partial/claims.json');
function temp(t){
  const dir=realpathSync(mkdtempSync(join(tmpdir(),'rtc-saved-consistency-')));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function start(dir,args,exit,displayOnly=false){
  const permissions=displayOnly?['--permission','--allow-fs-read='+root,'--allow-fs-read='+dir,'--allow-fs-write='+dir]:[];
  const child=spawnSync(process.execPath,[...permissions,cli,...args],{cwd:dir,env:{},encoding:'utf8',timeout:15000});
  assert.ifError(child.error);
  assert.equal(child.status,exit,child.stderr+child.stdout);
  return child;
}
const raw=(dir,fixture,code)=>JSON.parse(start(dir,['--claims',fixture,'--json'],code).stdout);
const runAudit=dir=>JSON.parse(start(dir,['--demo-runtime','--json'],0).stdout);
const save=(dir,obj)=>writeFileSync(join(dir,'saved.json'),JSON.stringify(obj));
const modes=[
  ['--summary','saved.json','--json'],
  ['--report','saved.json','plain.html'],
  ['--claim-report','saved.json','detail.html'],
  ['--pr-summary','saved.json'],
];
function refuse(dir,v){
  save(dir,v);
  const original=readFileSync(join(dir,'saved.json'));
  for(const args of modes){
    const p=start(dir,args,2,true);
    assert.equal(p.stdout,'');
    assert.match(p.stderr,/RunTheClaim: /);
  }
  assert.ok(!existsSync(join(dir,'plain.html'))&&!existsSync(join(dir,'detail.html')));
  assert.deepEqual(readFileSync(join(dir,'saved.json')),original);
}
function show(dir,v,verdict,count){
  save(dir,v);
  const compact=JSON.parse(start(dir,modes[0],0,true).stdout);
  assert.equal(compact.status,verdict);
  assert.deepEqual(compact.counts,count);
  start(dir,modes[1],0,true);
  start(dir,modes[2],0,true);
  const pr=start(dir,modes[3],0,true).stdout;
  if(verdict==='PASS'){
    assert.match(readFileSync(join(dir,'plain.html'),'utf8'),/記録された条件は合格/);
    assert.match(readFileSync(join(dir,'detail.html'),'utf8'),/限定範囲で合格/);
    assert.match(pr,/限定範囲で合格/);
  }else{
    assert.match(readFileSync(join(dir,'plain.html'),'utf8'),/判定は保留/);
    assert.match(readFileSync(join(dir,'detail.html'),'utf8'),/全体は保留/);
    assert.match(pr,/保留（HOLD）/);
  }
  return compact;
}

test('all saved-result views preserve complete real stored claim counts',t=>{
  const dir=temp(t), good=raw(dir,full,0);
  show(dir,good,'PASS',{pass:6,review:0,unverified:0});
});

test('a coherent partial check remains HOLD and can still be summarized',t=>{
  const dir=temp(t), held=raw(dir,partial,1);
  const aggregate=show(dir,held,'HOLD',{pass:5,review:0,unverified:1});
  writeFileSync(join(dir,'summary.json'),JSON.stringify(aggregate));
  start(dir,['--report','summary.json','from-summary.html'],0,true);
  const html=readFileSync(join(dir,'from-summary.html'),'utf8');
  assert.match(html,/判定は保留/);
  assert.match(html,/保存ファイルの表示/);
});

test('a completed-looking aggregate cannot cover a missing or contradictory saved observation',t=>{
  const dir=temp(t), good=raw(dir,full,0);
  for(const adjust of [
    r=>{delete r.probe;},
    r=>{r.probe={status:'missing'};},
    r=>{r.test={status:'pass',assertions:0};},
    r=>{r.probe.value='different-note';},
  ]){
    const x=structuredClone(good);adjust(x.items[0]);refuse(dir,x);
  }
});

test('a repeated saved claim or changing verification conditions stops all exports',t=>{
  const dir=temp(t), a=raw(dir,full,0), audit=runAudit(dir);
  a.items[0].id=a.items[1].id;
  refuse(dir,a);
  audit.history[1].checksHash='a'.repeat(64);
  refuse(dir,audit);
});

test('history cannot continue after a completed pass or treat a repeated version as a pass',t=>{
  const dir=temp(t), good=runAudit(dir);
  assert.equal(good.history.length,2);
  const same=structuredClone(good);
  same.history[1].artifactHash=same.history[0].artifactHash;
  refuse(dir,same);
  const afterPass=structuredClone(good);
  const [before,after]=afterPass.history;
  afterPass.history[0]={...after,round:0,artifactHash:before.artifactHash};
  refuse(dir,afterPass);
});

test('a genuine no-progress HOLD with the repeated final record remains displayable',t=>{
  const dir=temp(t), good=runAudit(dir);
  const first=good.history[0], held={...good,status:'HOLD',reason:'no_progress',
    history:[first,{...first,round:1}]};
  show(dir,held,'HOLD',{pass:1,review:1,unverified:0});
});

test('a saved missing-check description cannot replace observed difference or explicit test failure',t=>{
  const dir=temp(t), saved=raw(dir,partial,1);
  const blank=saved.items.find(x=>x.id==='clear');
  assert.equal(blank.status,'UNVERIFIED');
  assert.equal(blank.reason,'missing_test');
  for(const adjust of [
    r=>{r.probe={status:'observed',value:'not the expected value'};},
    r=>{r.test={status:'fail',assertions:1}; r.reason='missing_probe';},
  ]){
    const next=structuredClone(saved);
    adjust(next.items.find(x=>x.id==='clear'));
    refuse(dir,next);
  }
  blank.probe={status:'missing',cause:'runner_timeout'};
  blank.reason='runner_timeout';
  show(dir,saved,'HOLD',{pass:5,review:0,unverified:1});
});

test('a redacted recorded mismatch stays reportable without comparing private values',t=>{
  const dir=temp(t);
  const child=start(dir,['--demo','--json'],0);
  const saved=JSON.parse(child.stdout);
  const initial=saved.history[0].differences.find(r=>r.reason==='behavior_mismatch');
  initial.expected=initial.probe.value='[private]';
  show(dir,saved,'PASS',{pass:6,review:0,unverified:0});
});

test('impossible repair and check totals are declined before writing in all result views',t=>{
  const dir=temp(t);
  refuse(dir,{schema:1,status:'HOLD',reason:'timeout',repairs:2,history:[]});
  const compact={schema:1,status:'HOLD',reason:'timeout',repairs:2,checks:0,
    counts:{pass:0,review:0,unverified:0}};
  save(dir,compact);
  start(dir,['--report','saved.json','bad-total.html'],2,true);
  assert.equal(existsSync(join(dir,'bad-total.html')),false);
  show(dir,{schema:1,status:'HOLD',reason:'timeout',repairs:0,history:[]},'HOLD',
    {pass:0,review:0,unverified:0});
});

test('count-only HTML matches browser for BOM and duplicate summary keys',t=>{
  const dir=temp(t),saved=raw(dir,partial,1);
  save(dir,saved);
  const clean=start(dir,modes[0],0,true).stdout;
  writeFileSync(join(dir,'bom.json'),'\uFEFF'+clean);
  writeFileSync(join(dir,'duplicate.json'),clean.replace('"status":','"status":"HOLD","status":'));
  writeFileSync(join(dir,'renamed-key.json'),clean.replace('"pass":','"p\\u0061ss":5,"pass":'));
  const base=['--report','clean.json','summary.html'];
  writeFileSync(join(dir,'clean.json'),clean);
  start(dir,base,0,true);
  start(dir,['--report','bom.json','b.html'],0,true);
  assert.deepEqual(readFileSync(join(dir,'b.html')),readFileSync(join(dir,'summary.html')));
  for(const file of ['duplicate.json','renamed-key.json'])
    start(dir,['--report',file,'never.html'],2,true);
  assert.equal(existsSync(join(dir,'never.html')),false);
});
