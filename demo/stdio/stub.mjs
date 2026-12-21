// Offline self-test stand-in. No model, credentials or network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'node:path';
const [mode,fixed]=process.argv.slice(2);
assert.ok(['repair','repeat','blocked','bad','noise','oversize','timeout','write'].includes(mode));
assert.equal(fixed,'fixed literal ; never a shell');
// macOS may synthesize this locale variable even for spawn({env:{}}).
// All inherited credentials and any other environment values remain forbidden.
const keys=Object.keys(process.env);
if (process.platform==='win32') {
  const cwd=process.cwd(), root=parse(cwd).root;
  assert.deepEqual(keys.sort(),['HOMEDRIVE','HOMEPATH','LOGONSERVER','PATH','SYSTEMDRIVE','SYSTEMROOT','TEMP','TMP','USERDOMAIN','USERNAME','USERPROFILE','WINDIR'].sort());
  assert.equal(process.env.HOMEDRIVE,root.slice(0,2));
  assert.equal(process.env.HOMEPATH,cwd.slice(2));
  for (const key of ['TEMP','TMP','USERPROFILE']) assert.equal(process.env[key],cwd);
  for (const key of ['LOGONSERVER','PATH','USERDOMAIN','USERNAME']) assert.equal(process.env[key],'');
  assert.equal(process.env.WINDIR,process.env.SYSTEMROOT);
  assert.equal(process.env.SYSTEMDRIVE,parse(process.env.SYSTEMROOT).root.slice(0,2));
} else assert.deepEqual(keys.filter(key=>!(process.platform==='darwin'&&key==='__CF_USER_TEXT_ENCODING')),[]);
const request=JSON.parse(readFileSync(0,'utf8'));
assert.deepEqual(Object.keys(request).sort(),['claimed','feedback','round','schema','source','task']);
assert.equal(request.schema,1);
assert.deepEqual(request.claimed,['first-check']);
if (request.round===0) assert.equal(request.feedback,null);
else {
  assert.equal(request.feedback.differences[0].id,'first-check');
  assert.equal(request.feedback.differences[0].reason,'behavior_mismatch');
}
const patched=[
  'export const run = input => input.trim();',
  'export const selfTests = {"first-check":(t,input)=>t.equal(run(input),"Mint")};',
].join('\n');
if (mode==='timeout') await new Promise(done=>setTimeout(done,8000));
if (mode==='blocked') console.log(JSON.stringify({blocked:'permission'}));
else if(mode==='bad') console.log(JSON.stringify({claimed:request.claimed,source:patched,command:'arbitrary reply field'}));
else if(mode==='noise') { console.log('MODEL_OUTPUT_PRIVATE_SENTINEL'); console.error('MODEL_ERROR_PRIVATE_SENTINEL'); }
else if(mode==='oversize') process.stdout.write('a'.repeat(150000));
else if(mode==='write') console.log(JSON.stringify({claimed:request.claimed,source:
  "import {writeFileSync} from 'node:fs';\nexport const run = input => {writeFileSync('not-created','no');return input.trim()};\nexport const selfTests = {'first-check':(t,input)=>t.equal(run(input),'Mint')};"}));
else console.log(JSON.stringify({claimed:request.claimed,source:request.round>0&&mode==='repair'?patched:request.source}));

