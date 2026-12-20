// Creates the offline connector example without running a maker or checker.
import {mkdirSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {initClaims} from '../../first-run.mjs';
const [name,mode='repair',...extra]=process.argv.slice(2);
if (!name || name.startsWith('--') || extra.length || !['repair','repeat'].includes(mode))
  throw new Error('Choose a new demo folder and optionally repeat.');
const root=resolve(name);
if(realpathSync(dirname(root))!==dirname(root)) throw new Error('Choose a direct local parent folder.');
mkdirSync(root,{mode:0o700});
const put=(f,x)=>writeFileSync(join(root,f),x,{flag:'wx',mode:0o600});
put('.gitignore','*\n');
initClaims(join(root,'approved'));
put('approved/candidate.mjs',[
  'export const run = input => input;',
  'export const selfTests = {"first-check":(t,input)=>t.equal(typeof run(input),"string")};',
  '',
].join('\n'));
put('config.json',JSON.stringify({
  schema:1,task:'Trim the synthetic label without changing its spelling.',
  manifest:'approved/claims.json',workspace:'staged',
  maker:{executable:process.execPath,
    args:[fileURLToPath(new URL('./stub.mjs',import.meta.url)),mode,'fixed literal ; never a shell']},
  publicSamples:['  Mint  ','Mint'], maxRepairs:3,timeoutMs:10000,
},null,2)+'\n');
console.log('Local stub configuration created. Nothing was executed.');

