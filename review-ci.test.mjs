import {mkdtempSync,rmSync,mkdirSync,cpSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {bundle,files,bytes} from './fixture.test-support.mjs';

const root=fileURLToPath(new URL('.',import.meta.url));
const workflow=readFileSync(new URL('./examples/github-actions/runtheclaim.yml',import.meta.url),'utf8');
const command=workflow.split('\n').find(x=>x.trimStart().startsWith('run: ')).trimStart().slice(5).split(' ');
function adopter(t){
  const dir=mkdtempSync(join(tmpdir(),'feature-evidence-adopter-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true})); // test's own fresh directory only
  const vendors=join(dir,'tools','runtheclaim');
  mkdirSync(vendors,{recursive:true});
  cpSync(root,vendors,{recursive:true,filter:p=>!['node_modules','demo-output','.git','private-data'].includes(p.split(/[/\\]/).at(-1))});
  assert.equal(existsSync(join(vendors,'node_modules')),false);
  assert.equal(existsSync(join(dir,'package.json')),false);
  const run=(args=command.slice(1),summary)=>{
    const env={...process.env};
    delete env.GITHUB_STEP_SUMMARY;
    if(summary)env.GITHUB_STEP_SUMMARY=summary;
    const r=spawnSync(process.execPath,args,{cwd:dir,env,encoding:'utf8'});
    assert.equal(r.error,undefined);
    return r;
  };
  return {dir,run,entry:command[1],demo:command[2]};
}

test('the supplied CI workflow statically uses read-only permissions and pinned actions',()=>{
  assert.match(workflow,/permissions:\n  contents: read\n/);
  assert.match(workflow,/persist-credentials: false/);
  assert.match(workflow,/package-manager-cache: false/);
  assert.match(workflow,/\n  pull_request:\n/);
  assert.doesNotMatch(workflow,/pull_request_target|\$\{\{|secrets:|:\s+write\b|npm |continue-on-error/);
  assert.equal((workflow.match(/uses: actions\/[\w-]+@[a-f0-9]{40}/g)??[]).length,2);
  assert.deepEqual(command,['node','tools/runtheclaim/review.mjs','tools/runtheclaim/demo/review.bundle.json','--ci']);
});
test('vendored CLI works in a blank repository without installing packages and preserves prior summaries',t=>{
  const {dir,run,entry,demo}=adopter(t);
  const expected=run();
  assert.equal(expected.status,1,expected.stderr);
  assert.match(expected.stdout,/RunTheClaim: HOLD/);
  assert.match(expected.stdout,/Interaction or accessibility \(P1\)/);
  assert.match(expected.stdout,/Next:/);
  const summary=join(dir,'step summary.md');
  writeFileSync(summary,'## Previous step\n');
  const r=run(undefined,summary);
  assert.equal(r.status,1,r.stderr);
  assert.equal(r.stdout,'');
  assert.equal(readFileSync(summary,'utf8'),'## Previous step\n\n'+expected.stdout);
  assert.equal(run([entry,demo,'--ci'],dir).status,2); // invalid output location, even on HOLD
});
test('normal pass, mismatch, invalid JSON and missing input keep their exit codes without leaking identifiers',t=>{
  const {dir,run,entry}=adopter(t),data=join(dir,'private-input-TEST-MARKER');
  mkdirSync(data);
  const write=(name,value)=>writeFileSync(join(data,name),typeof value==='string'?value:JSON.stringify(value));
  for(const [name,value] of Object.entries({...files,...bytes,'bundle.json':{
    ...bundle,release:'Private build TEST-MARKER',scope:'Contact TEST-MARKER@example.invalid for context.'
  }}))write(name,value);
  const file=join(data,'bundle.json'),args=[entry,file,'--ci'];
  assert.equal(run([entry,'--prepare',file]).status,0);
  const step=join(dir,'ci summary.md');
  const same=run(args,step);
  assert.equal(same.status,0,same.stderr);
  assert.equal(same.stdout,'');
  assert.match(readFileSync(step,'utf8'),/READY FOR DECLARED SCOPE/);
  assert.equal(run(args,dir).status,2); // summary failure cannot make READY green
  write('candidate.bin','Mismatched bytes');
  const stale=run(args,step);
  assert.equal(stale.status,1,stale.stdout+stale.stderr);
  assert.match(readFileSync(step,'utf8'),/restore matching build files/);
  write('bundle.json','Not JSON: TEST-MARKER');
  assert.equal(run(args,step).status,2);
  assert.equal(run([entry,file+'.missing','--ci'],step).status,2);
  const text=readFileSync(step,'utf8');
  assert.equal((text.match(/RunTheClaim: ERROR/g)??[]).length,2);
  assert.doesNotMatch(text,/TEST-MARKER|candidate\.bin|fixture reviewer|before-[1-4]|25-39|test\.log|test model|qualified|review\.lock\.json/);
});
test('planning and malformed CI invocation block, never publish private planning inputs',t=>{
  const {dir,run,entry,demo}=adopter(t);
  const plan=[entry,demo.replace('review.bundle','planning.bundle'),'--ci'];
  const r=run(plan);
  assert.equal(r.status,1,r.stderr);
  assert.match(r.stdout,/No evidence evaluated/);
  assert.doesNotMatch(r.stdout,/18-24|60\+|keep-draft|notebook/);
  const summary=join(dir,'err.md');
  const bad=run([entry,demo,'--ci','--json'],summary);
  assert.equal(bad.status,2);
  assert.equal(bad.stdout+bad.stderr,'');
  assert.match(readFileSync(summary,'utf8'),/RunTheClaim: ERROR/);
});

test('summary tells observed failure apart from missing or conflicting evidence in the same area',t=>{
  const {dir,run,entry}=adopter(t);
  for(const [name,value] of Object.entries({...files,...bytes,'bundle.json':bundle}))
    writeFileSync(join(dir,name),typeof value==='string'?value:JSON.stringify(value));
  assert.equal(run([entry,'bundle.json','--prepare']).status,2); // helper flags are positional
  assert.equal(run([entry,'--prepare','bundle.json']).status,0);
  const gate=files.manual.records[0];
  const scenarios=[
    {records:[{...gate,status:'fail'}],finding:'Observed failure or missed threshold.'},
    {records:[],finding:'Matching evidence is missing, incomplete or conflicting.'},
    {records:[gate,{...gate,status:'fail'}],finding:'Matching evidence is missing, incomplete or conflicting.'}
  ];
  for(const {records,finding} of scenarios){
    writeFileSync(join(dir,'manual'),JSON.stringify({schema:1,records}));
    const r=run([entry,'bundle.json','--ci']);
    assert.equal(r.status,1);
    assert.match(r.stdout,/User-facing regression \(P1\)/);
    assert.ok(r.stdout.includes(finding));
    if(!finding.startsWith('Observed'))assert.match(r.stdout,/Collect or reconcile matching evidence/);
    assert.doesNotMatch(r.stdout,/test\.log|fixture reviewer|candidate\.bin/);
  }
});
