// One extra observation on the unchanged, bundled fixed CSV. Not a public
// adapter: this checker accepts no file, executable, input or shell from callers.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {observeChild} from '../protocol.mjs';

const assetURL=new URL('./labels.mjs',import.meta.url);
const expectedSha='e481b12f02608b0572cc3c2a71b3ff03b7ec2737ae64f8fda38f838713f74e9a';
export const allBlank=Object.freeze({id:'all-fields-blank',input:' , , ',expect:0});
const missing=cause=>({id:allBlank.id,test:{status:'skipped',assertions:0},probe:{status:'missing',cause}});

export function checkAllBlank() {
  let bytes;
  try {
    const info=statSync(assetURL);
    if(!info.isFile()||info.size>4096)return missing('runner_protocol');
    bytes=readFileSync(assetURL);
  } catch { return missing('runner_unavailable'); }
  if(bytes.length>4096 || createHash('sha256').update(bytes).digest('hex')!==expectedSha)
    return missing('runner_protocol');
  // Import the checked bytes, not an independently reopened target file.
  // Can start only this built-in, permission-restricted Node fixture.
  const wrapper=[
    'const app=await import('+JSON.stringify('data:text/javascript;base64,'+bytes.toString('base64'))+');',
    'if(typeof app.countLabels!=="function")throw new Error("Expected fixed label counter");',
    'try { const value=await app.countLabels(process.argv[1]); process.stdout.write(JSON.stringify({kind:"value",value})); }',
    'catch(e) {',
    '  if(["EPERM","EACCES","ERR_ACCESS_DENIED"].includes(e?.code)){',
    '    process.stdout.write(JSON.stringify({kind:"not_observed",cause:"runner_permission"})); process.exitCode=2;',
    '  } else {',
    '    const error=["TypeError","RangeError","SyntaxError","ReferenceError"].includes(e?.name)?e.name:"Error";',
    '    process.stdout.write(JSON.stringify({kind:"application_exception",error})); process.exitCode=1;',
    '  }',
    '}',
  ].join('\n');
  const result=spawnSync(process.execPath,['--permission','--input-type=module','--eval',wrapper,allBlank.input],{
    cwd:fileURLToPath(new URL('.',import.meta.url)),env:{},shell:false,windowsHide:true,
    stdio:['ignore','pipe','ignore'],encoding:'utf8',timeout:1600,killSignal:'SIGKILL',maxBuffer:4096,
  });
  const probe=observeChild(result);
  return {id:allBlank.id,probe,test:probe.status==='observed'
    ? {status:probe.value===allBlank.expect?'pass':'fail',assertions:1}
    : {status:'skipped',assertions:0}};
}
