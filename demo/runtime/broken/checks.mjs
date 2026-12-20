// Independent checker for exactly two frozen, non-networked example builds.
// A caller cannot supply a target, executable, shell text or replacement module.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {snapshot} from '../../../claims.mjs';

const at = s => new URL(s,import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const policy = '4f82498e24d1ba89861c5583f150a3b3b93c1df2493221965aafeb702669da39';
const known = new Set(['62e83e513082a56c2a2ddfa1995c21cd2b5d84cf1a71f0c5356e579c6f865d93','e481b12f02608b0572cc3c2a71b3ff03b7ec2737ae64f8fda38f838713f74e9a']);
const expectedHelper = 'd242a718cba5a40e2b5ce0d5e120fa58fcb81f748fd39eab6cabd7f7c9bbd52d';
const challenge = process.env.FE_CLAIM_CHALLENGE;
if (typeof challenge!=='string'||!/^[a-f0-9-]{36}$/i.test(challenge))
  throw new Error('Use the bundled --demo-runtime entry point.');
const manifest = fileURLToPath(at('./claims.json'));
const snap = snapshot(manifest);
const {artifact,plan,root,seal} = snap;
if (seal.policyHash!==policy||!known.has(seal.artifactHash)||artifact!==fileURLToPath(at('./labels.mjs')))
  throw new Error('Expected a bundled run-time fixture.');
const asset = readFileSync(artifact);
const helper = readFileSync(at('../protocol.mjs'));
if (asset.length>4096||sha(asset)!==seal.artifactHash||helper.length>4096||sha(helper)!==expectedHelper)
  throw new Error('The bundled verification bytes changed.');
const asData = bytes => 'data:text/javascript;base64,'+bytes.toString('base64');
const {observeChild}=await import(asData(helper));
// Captured, hash-matched bytes, not a path reopened by the child. Syntax, import
// and launch failures outside the named call cannot be reported as application errors.
const wrapper = [
  'const app = await import('+JSON.stringify(asData(asset))+');',
  'if (typeof app.countLabels!=="function") throw new Error("Expected named fixture export");',
  'let value;',
  'try { value=await app.countLabels(process.argv[1]); } catch (error) {',
  '  const code=error?.code;',
  '  if (["EPERM","EACCES","ERR_ACCESS_DENIED"].includes(code)) {',
  '    process.stdout.write(JSON.stringify({kind:"not_observed",cause:"runner_permission"}));',
  '    process.exitCode=2;',
  '  } else {',
  '    const kinds=["TypeError","RangeError","SyntaxError","ReferenceError"];',
  '    process.stdout.write(JSON.stringify({kind:"application_exception",error:kinds.includes(error?.name)?error.name:"Error"}));',
  '    process.exitCode=1;',
  '  }',
  '}',
  'if (process.exitCode===undefined) process.stdout.write(JSON.stringify({kind:"value",value}));',
].join('\n');
const records = plan.claims.map(({id,input,expect})=>{
  const observation = spawnSync(process.execPath, ['--permission','--input-type=module','--eval',wrapper,input], {
    cwd:root, env:{}, timeout:1600, killSignal:'SIGKILL', shell:false,
    stdio:['ignore','pipe','ignore'], maxBuffer:4096, encoding:'utf8', windowsHide:true,
  });
  const probe = observeChild(observation);
  const test = probe.status==='observed' ? {status:probe.value===expect?'pass':'fail',assertions:1} :
    {status:'skipped',assertions:0};
  return {id,test,probe};
});
if (Object.keys(seal).some(k=>snapshot(manifest).seal[k]!==seal[k]))
  throw new Error('The bundled verification bytes changed.');
process.stdout.write(JSON.stringify({schema:1,source:'feature-evidence/check-v1',
  challenge,observedAt:new Date().toISOString(),...seal,records})+'\n');
