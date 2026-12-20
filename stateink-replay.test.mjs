import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cpSync,existsSync,mkdtempSync,readFileSync,realpathSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const root=realpathSync(fileURLToPath(new URL('.',import.meta.url)));
function work(t){
  const cwd=realpathSync(mkdtempSync(join(tmpdir(),'rtc16-replay-')));
  t.after(()=>rmSync(cwd,{force:true,recursive:true}));
  return cwd;
}
function call(cwd,args,code,{src=root,write=false}={}){
  const p=spawnSync(process.execPath,['--permission','--allow-fs-read='+src,'--allow-fs-read='+cwd,
    ...(write?['--allow-fs-write='+cwd]:[]),join(src,'review.mjs'),...args],{
      cwd,env:{},encoding:'utf8',timeout:12000,
    });
  assert.ifError(p.error);
  assert.equal(p.status,code,p.stderr+p.stdout);
  return p;
}
test('the public example replays the real claim comparator without any child or writes',t=>{
  const cwd=work(t);
  const observed=JSON.parse(call(cwd,['--replay-stateink','--json'],1).stdout);
  const manifest=join(root,'demo/stateink-pr22/claims.json');
  const normal=JSON.parse(call(cwd,['--claims',manifest,'--json'],1).stdout);
  assert.deepEqual(observed.items,normal.items.map(({id,status,reason})=>({id,status,reason})));
  assert.deepEqual(observed.counts,{pass:5,review:1,unverified:1});
  assert.equal(observed.verdict,'HOLD');
  assert.equal(observed.stateInkExecuted,false);
  assert.equal(observed.ocrExecuted,false);
  assert.equal(observed.githubContacted,false);
  assert.equal(observed.historicalCheckoutVerified,false);
  assert.equal(observed.historicalWorkflow,'success');
  assert.equal(observed.prHead,'fec4052ec9a2866e4a94a6696185f0670d7e7011');
  assert.equal(observed.mainIntegration,'c259428ce82db17e373d3e0067105dd9f1a04c91');
  assert.equal(observed.origin,'manual_public_record_transcription');
  assert.deepEqual(observed.direction,{recorded:1,expected:3,status:'REVIEW',historicalTest:'XFAIL'});
  assert.equal(observed.manualExport.status,'UNVERIFIED');
  assert.deepEqual(readdirSync(cwd),[]);
});

test('JA, EN and HTML clearly disclose saved data and the separate historical decision',t=>{
  const cwd=work(t);
  assert.match(call(cwd,['--replay-stateink'],1).stdout,/StateInk・OCRは未実行/);
  assert.match(call(cwd,['--replay-stateink','--en'],1).stdout,/Manual public-record replay only/);
  const args=['--replay-stateink','--report','照合結果.html'];
  const written=call(cwd,args,1,{write:true});
  assert.match(written.stdout,/StateInk・OCRは実行していません/);
  const html=readFileSync(join(cwd,'照合結果.html'),'utf8');
  assert.equal(html,readFileSync(join(root,'docs/stateink-pr22.html'),'utf8'));
  assert.match(html,/<a href="#details">判定の内訳へ<\/a>/);
  assert.match(html,/id="details" tabindex="-1"/);
  assert.match(html,/<header>[\s\S]*?手動で直した後、正しい向きで出力されるかは未確認/);
  assert.match(html,/script-src 'none'.*connect-src 'none'/);
  assert.doesNotMatch(html,/<(?:script|iframe|object|embed|img|form)\b/i);
  const refused=call(cwd,args,2,{write:true});
  assert.match(refused.stderr,/上書きしません/);
  assert.equal(html,readFileSync(join(cwd,'照合結果.html'),'utf8'));
});

test('incomplete bundled data and invalid options cannot produce a report',t=>{
  const cwd=work(t);
  for(const args of [['--json','--en'],['--report','--en'],['other.json'],['--report','invalid.txt']]){
    const bad=call(cwd,['--replay-stateink',...args],2,{write:true});
    assert.equal(bad.stdout,'');
  }
  const copy=join(cwd,'private-copy');
  cpSync(root,copy,{recursive:true,filter:file=>!['node_modules','.git'].includes(file.split(/[/\\]/).at(-1))});
  const input=join(copy,'demo/stateink-pr22/run.json');
  const initial=readFileSync(input);
  for(const change of [
    ()=>writeFileSync(input,Buffer.from(initial.toString().replace('"value": 1','"value": 2'))),
    ()=>rmSync(input),
  ]){
    change();
    const bad=call(cwd,['--replay-stateink','--report','never.html'],2,{src:copy,write:true});
    assert.equal(bad.stdout,'');
    assert.match(bad.stderr,/配布版と一致しません/);
    assert.equal(existsSync(join(cwd,'never.html')),false);
  }
});
