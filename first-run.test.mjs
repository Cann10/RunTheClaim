import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,realpathSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const cli=fileURLToPath(new URL('./review.mjs',import.meta.url));
function temp(t) {
  const cwd=mkdtempSync(join(realpathSync(tmpdir()),'feature-evidence-first-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  return cwd;
}
function call(cwd,args,exit=0,program=cli){
  const r=spawnSync(process.execPath,[program,...args],{cwd,encoding:'utf8',timeout:10000});
  assert.ifError(r.error);assert.equal(r.status,exit,r.stderr+r.stdout);
  return r.stdout;
}
const hold={schema:1,status:'HOLD',counts:{pass:0,review:0,unverified:1},reason:'evidence',repairs:null,checks:null};
const put=(file,x)=>writeFileSync(file,typeof x==='string'?x:JSON.stringify(x));
const read=file=>JSON.parse(readFileSync(file,'utf8'));

test('cold start from another cwd creates one new folder, zero code or records, and honest HOLD',t=>{
  const cwd=temp(t),base=join(cwd,'my review'),plan=join(base,'claims.json');
  const marker=join(cwd,'not-run');
  put(join(cwd,'candidate.mjs'),"import {writeFileSync} from 'node:fs';writeFileSync("+JSON.stringify(marker)+",'wrong');");
  call(cwd,['--init-claims','my review']);
  assert.deepEqual(readdirSync(base).sort(),['.gitignore','START.md','checks.mjs','claims.json']);
  assert.equal(existsSync(marker),false);
  const before=readFileSync(plan);
  call(cwd,['--init-claims','my review'],2);
  assert.deepEqual(readFileSync(plan),before);
  call(cwd,['--init-claims','candidate.mjs'],2);
  call(cwd,['--init-claims','absent/nested'],2);
  const raw=call(cwd,['--claims',plan,'--json'],1);
  assert.equal(JSON.parse(raw).items[0].reason,'missing_artifact');
  put(join(cwd,'report.json'),raw);
  assert.deepEqual(JSON.parse(call(cwd,['--summary','report.json','--json'])),hold);
  assert.match(call(cwd,['--summary','report.json','--en']),/no checks were rerun/);
});
test('custom string case needs no JSON editing; explicit trusted checker runs separately',t=>{
  const cwd=temp(t),root=join(cwd,'space here'),plan=join(root,'claims.json');
  call(cwd,['--init-claims',root,'--case','Case-insensitive label','mint','MINT']);
  assert.deepEqual(read(plan).claims,[{id:'first-check',claim:'Case-insensitive label',input:'mint',expect:'MINT'}]);
  const candidate=join(root,'candidate.mjs');
  put(candidate,"export const run=x=>x.toUpperCase();export const selfTests={'first-check':(t,x)=>t.equal(run(x),'MINT')};");
  assert.match(call(cwd,['--claims',plan],1),/記録なし/);
  const record=call(cwd,[],0,join(root,'checks.mjs'));
  put(join(root,'run.json'),record);
  assert.match(call(cwd,['--claims',plan]),/合格1・要確認0・未確認0/);
  put(join(cwd,'fresh.json'),call(cwd,['--claims',plan,'--json']));
  const display=JSON.parse(call(cwd,['--summary','fresh.json','--json']));
  assert.equal(display.status,'PASS');
  assert.equal(display.repairs,null);
  call(cwd,['--init-claims','bad','--case','PRIVATE','x'],2);
  assert.equal(existsSync(join(cwd,'bad')),false);
  call(cwd,['--init-claims','bad','--case','value','x','a'.repeat(201)],2);
  assert.equal(existsSync(join(cwd,'bad')),false);
});
test('symlink, preexisting file and invalid custom values create nothing in the wrong location',t=>{
  const cwd=temp(t);
  mkdirSync(join(cwd,'target'));
  if(process.platform!=='win32'){
    symlinkSync(join(cwd,'target'),join(cwd,'link'));
    call(cwd,['--init-claims','link/new'],2);
    call(cwd,['--init-claims',join(cwd,'link','new')],2);
    assert.deepEqual(readdirSync(join(cwd,'target')),[]);
    call(cwd,['--init-claims',join(cwd,'target','new')]);
    assert.ok(existsSync(join(cwd,'target','new','claims.json')));
  }
  put(join(cwd,'existing'),'integrity');
  call(cwd,['--init-claims','existing'],2);
  assert.equal(readFileSync(join(cwd,'existing'),'utf8'),'integrity');
});
test('saved audit reduction is allowlisted, private, and cannot report inconsistent PASS',t=>{
  const cwd=temp(t),file=join(cwd,'saved.json');
  const d='a'.repeat(64),secret='PRIVATE-SENTINEL-not-for-output';
  const record={id:'one',status:'PASS',reason:'matched',test:{status:'pass',assertions:1},
    probe:{status:'observed',value:secret},expected:secret,input:secret,path:'/home/test/'+secret};
  const row={round:0,artifactHash:d,policyHash:d,checksHash:d,counts:{pass:1,review:0,unverified:0},
    verified:[record],passed:[record.id],differences:[]};
  const audit={schema:1,status:'PASS',reason:'verified',repairs:0,history:[row],request:secret,provider:secret};
  put(file,audit);
  const dto=call(cwd,['--summary',file,'--json']);
  assert.deepEqual(JSON.parse(dto),{schema:1,status:'PASS',counts:{pass:1,review:0,unverified:0},reason:'verified',repairs:0,checks:1});
  assert.doesNotMatch(dto,RegExp(secret));
  const rendered=call(cwd,['--summary',file]);
  assert.doesNotMatch(rendered,/PRIVATE-SENTINEL|\/home\/test/);
  for (const change of [
    {repairs:4},{history:[]},{reason:'permission'},
    {history:[{...row,counts:{pass:1,review:1,unverified:0}}]},
    {history:[{...row,counts:{pass:-1,review:0,unverified:0}}]},
    {history:[{...row,artifactHash:'no-hash'}]},
  ]){
    put(file,{...audit,...change});
    call(cwd,['--summary',file,'--json'],2);
  }
  put(file,{schema:1,status:'HOLD',reason:'permission',repairs:0,history:[]});
  assert.deepEqual(JSON.parse(call(cwd,['--summary',file,'--json'])),{
    schema:1,status:'HOLD',counts:{pass:0,review:0,unverified:0},reason:'permission',repairs:0,checks:0
  });
  const held={...row,counts:{pass:0,review:1,unverified:0},verified:[],passed:[],
    differences:[{...record,status:'REVIEW',reason:'behavior_mismatch',probe:{status:'observed',value:'other'}}]};
  put(file,{schema:1,status:'HOLD',reason:'no_progress',repairs:1,history:[held,{...held,round:1}]});
  assert.equal(JSON.parse(call(cwd,['--summary',file,'--json'])).status,'HOLD');
  put(file,'bad json '+secret);
  const bad=spawnSync(process.execPath,[cli,'--summary',file],{cwd,encoding:'utf8'});
  assert.equal(bad.status,2);
  assert.doesNotMatch(bad.stderr,RegExp(secret));
});

