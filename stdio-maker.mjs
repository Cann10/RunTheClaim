// One opt-in caller-owned process adapter. No provider integration is bundled.
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {closeSync, fstatSync, mkdirSync, openSync, readFileSync, realpathSync,
  statSync, writeFileSync} from 'node:fs';
import {basename, dirname, isAbsolute, join, parse, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runLoop} from './claim-loop.mjs';
import {scope, snapshot} from './claims.mjs';
import {digest} from './review-policy.mjs';
import {id, must} from './engine.mjs';
import {summarizeSaved, summaryText} from './first-run.mjs';

const exact=(x,ks)=>x && typeof x==='object' && !Array.isArray(x) &&
  Object.keys(x).length===ks.length && ks.every(k=>Object.hasOwn(x,k));
const optsOnly=(x,ks)=>x && typeof x==='object' && !Array.isArray(x) &&
  Object.keys(x).every(k=>ks.includes(k));
const bounded=(s,n)=>typeof s==='string' && Buffer.byteLength(s)<=n && !s.includes('\0');
const shortPath=s=>bounded(s,2048)&&s.length>0&&!/[\x00-\x1f\x7f]/u.test(s);
const lit=x=>x===null || typeof x==='boolean' || Number.isFinite(x) ||
  (bounded(x,400)&&x.length<=200&&!/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(x));
const halt=blocked=>({blocked});
const hold=reason=>({schema:1,makerId:'local-stdio',status:'HOLD',reason,repairs:0,history:[]});
const policyError='Use a reviewed config with an approved manifest, new workspace and fixed local program.';
const sha=text=>createHash('sha256').update(text).digest('hex');
const json=x=>JSON.stringify(x,null,2)+'\n';
const UTF8=new TextDecoder('utf-8',{fatal:true});

function readFile(file,max) {
  const stat=statSync(file);
  if (!stat.isFile() || stat.size>max) throw new Error('Expected a small regular file.');
  const fd=openSync(file,'r');
  try {
    if (!fstatSync(fd).isFile()) throw new Error('Expected a regular file.');
    const b=readFileSync(fd);
    if (b.length>max) throw new Error('File exceeded its size limit.');
    return UTF8.decode(b);
  } finally { closeSync(fd); }
}

function load(file) {
  let cfg, absolute;
  try {
    absolute=realpathSync(file);
    cfg=JSON.parse(readFile(absolute,65536));
  } catch { throw new Error(policyError); }
  const keys=['schema','task','manifest','workspace','maker','maxRepairs','timeoutMs','publicSamples'];
  must(optsOnly(cfg,keys)&&cfg.schema===1&&bounded(cfg.task,8192)&&cfg.task.trim()&&
    shortPath(cfg.manifest)&&shortPath(cfg.workspace)&&
    exact(cfg.maker,['executable','args'])&&shortPath(cfg.maker.executable)&&
    isAbsolute(cfg.maker.executable)&&Array.isArray(cfg.maker.args)&&cfg.maker.args.length<=16&&
    cfg.maker.args.every(a=>bounded(a,2048)&&!/^(?:--?)(?:api[-_]?key|token|password|secret|credentials?)(?:=|$)/i.test(a)),policyError);
  const {maxRepairs=3,timeoutMs=10000,publicSamples=[]}=cfg;
  must(Number.isSafeInteger(maxRepairs)&&maxRepairs>=0&&maxRepairs<=3&&
    Number.isSafeInteger(timeoutMs)&&timeoutMs>=100&&timeoutMs<=600000&&
    Array.isArray(publicSamples)&&publicSamples.length<=50&&publicSamples.every(lit),policyError);
  const dir=dirname(absolute);
  return {...cfg, maxRepairs, timeoutMs, publicSamples,
    manifest:resolve(dir,cfg.manifest),workspace:resolve(dir,cfg.workspace)};
}
function put(dir,name,data) { writeFileSync(join(dir,name),data,{flag:'wx',mode:0o600}); }
function pinExe(file) {
  const path=realpathSync(file);
  const named=basename(path);
  if (!statSync(path).isFile() || /\.(?:bat|cmd|ps1)$/i.test(named) ||
      /^(?:sh|bash|dash|ash|zsh|fish|ksh|csh|tcsh|pwsh|powershell|cmd)(?:\.exe)?$/i.test(named))
    throw new Error('Expected a trusted executable, not a shell or shell script.');
  return path;
}
// libuv fills these Windows variables from the parent if they are absent.
// Explicitly provide a minimal OS context and an isolated workspace as HOME/TEMP.
// Do not inherit PATH, account names, logon server, provider keys or arbitrary variables.
function childEnvironment(cwd, env) {
  if (process.platform!=='win32') return env;
  const configuredRoot=process.env.SystemRoot;
  if (!configuredRoot||!isAbsolute(configuredRoot)) throw new Error('Windows system directory is unavailable.');
  const osRoot=realpathSync(configuredRoot);
  const homeRoot=parse(cwd).root, systemRoot=parse(osRoot).root;
  if (!/^[A-Za-z]:\\$/.test(homeRoot)||!/^[A-Za-z]:\\$/.test(systemRoot)||
      osRoot===systemRoot||!statSync(osRoot).isDirectory()) throw new Error('Invalid Windows system directory or work drive.');
  return {
    HOMEDRIVE:homeRoot.slice(0,2),HOMEPATH:cwd.slice(2),LOGONSERVER:'',
    PATH:'',SYSTEMDRIVE:systemRoot.slice(0,2),SYSTEMROOT:osRoot,
    TEMP:cwd,TMP:cwd,USERDOMAIN:'',USERNAME:'',USERPROFILE:cwd,WINDIR:osRoot,
    ...env,
  };
}
function childJSON(executable,args,{cwd,input,env={},signal,cap=128*1024}) {
  if (signal?.aborted) return Promise.resolve(halt('evidence'));
  return new Promise(done=>{
    let child;
    try { child=spawn(executable,args,{cwd,env:childEnvironment(cwd,env),shell:false,windowsHide:true,stdio:['pipe','pipe','ignore']}); }
    catch { done(halt('permission')); return; }
    let size=0, closed=false;
    const chunks=[];
    const finish=value=>{
      if (closed) return;
      closed=true;
      signal?.removeEventListener('abort',stop);
      done(value);
    };
    const stop=()=>{
      child.kill('SIGKILL'); child.stdin.destroy(); child.stdout.destroy();
      finish(halt('evidence'));
    };
    signal?.addEventListener('abort',stop,{once:true});
    child.once('error',e=>finish(halt(['ENOENT','EACCES','EPERM'].includes(e?.code)?'permission':'evidence')));
    child.stdin.on('error',()=>{ /* an early exit is handled below, never log the stream */ });
    child.stdout.on('data',b=>{
      size+=b.length;
      if (size>cap) stop();
      else chunks.push(b);
    });
    child.stdout.on('error',stop);
    child.once('close',(code,exitedOn)=>{
      if (closed) return;
      if (code!==0||exitedOn||!size) { finish(halt('evidence')); return; }
      try { finish(JSON.parse(UTF8.decode(Buffer.concat(chunks)))); }
      catch { finish(halt('evidence')); }
    });
    child.stdin.end(input);
  });
}
function direct(file) {
  const dir=dirname(file);
  must(realpathSync(dir)===dir,'Use a direct, existing parent directory.');
  return file;
}

async function runConnected(cfg,progress) {
  let approved,planText,checkerText,source=null;
  try {
    approved=scope(cfg.manifest);
    const p=approved.plan;
    // The first-run scaffold is the single supported staging format.
    if (basename(approved.input)!=='claims.json'||p.artifact!=='candidate.mjs'||
        p.checks!=='checks.mjs'||p.evidence!=='run.json'||
        approved.checks!==join(approved.root,'checks.mjs')||p.claims.length!==1) return hold('evidence');
    planText=readFile(approved.input,65536);
    checkerText=readFile(approved.checks,65536);
    const local=scope(cfg.manifest);
    if (digest(local.seal)!==digest(approved.seal)||digest(JSON.parse(planText))!==approved.seal.policyHash||
        sha(checkerText)!==approved.seal.checksHash)
      return hold('scope_changed');
    try {
      const present=snapshot(cfg.manifest);
      if (present.artifact!==join(approved.root,'candidate.mjs')) return hold('evidence');
      source=readFile(present.artifact,65536);
      if (sha(source)!==present.seal.artifactHash) return hold('evidence');
    } catch (e) { if (e.code!=='ENOENT') return hold('evidence'); }
  } catch { return hold('evidence'); }
  let executable;
  try {
    executable=pinExe(cfg.maker.executable);
    mkdirSync(direct(cfg.workspace),{mode:0o700});
    put(cfg.workspace,'.gitignore','*\n');
  } catch { return hold('permission'); }
  const args=cfg.maker.args.slice(), ids=approved.plan.claims.map(x=>x.id).sort();
  const stage=new Map();
  const modules=['claims.mjs','engine.mjs','review-policy.mjs','study-engine.mjs','repair-engine.mjs'];
  const runtimeRead=modules.map(name=>'--allow-fs-read='+fileURLToPath(new URL('./'+name,import.meta.url)));
  return runLoop({
    request:cfg.task,manifest:cfg.manifest,maxRepairs:cfg.maxRepairs,timeoutMs:cfg.timeoutMs,
    publicSamples:cfg.publicSamples,makerId:'local-stdio',
    async maker({request,round,feedback,signal}) {
      progress(round===0?'starting':'repair',round);
      const cwd=join(cfg.workspace,'maker-'+round);
      mkdirSync(cwd,{mode:0o700});
      const reply=await childJSON(executable,args,{cwd,signal,
        input:json({schema:1,task:request,round,feedback,source,claimed:ids})});
      if (exact(reply,['blocked'])&&['permission','evidence'].includes(reply.blocked)) return reply;
      if (!exact(reply,['claimed','source'])||!Array.isArray(reply.claimed)||
          reply.claimed.length!==ids.length||!reply.claimed.every(id)||
          digest([...reply.claimed].sort())!==digest(ids)||
          !bounded(reply.source,65536)||!reply.source.trim()) return halt('evidence');
      const dir=join(cfg.workspace,'round-'+round);
      mkdirSync(dir,{mode:0o700});
      put(dir,'claims.json',planText);
      put(dir,'checks.mjs',checkerText);
      put(dir,'candidate.mjs',reply.source);
      const manifest=join(dir,'claims.json');
      stage.set(round,manifest);
      source=reply.source;
      return {manifest,claimed:ids};
    },
    async checker({manifest,challenge,round,signal}) {
      if (stage.get(round)!==manifest) return halt('permission');
      progress('checking',round);
      const dir=dirname(manifest);
      return childJSON(process.execPath,[
        '--permission','--max-old-space-size=96','--allow-fs-read='+dir,...runtimeRead,join(dir,'checks.mjs'),
      ],{cwd:dir,signal,env:{FE_CLAIM_CHALLENGE:challenge},cap:512*1024});
    }
  });
}

export async function connect(configFile, flags) {
  const options=new Set();
  let dest;
  for (let i=0;i<flags.length;i++) {
    const flag=flags[i];
    must(['--allow-local-maker','--progress','--json','--en','--audit'].includes(flag)&&!options.has(flag),
      'Use --allow-local-maker, optionally --progress, --json or --en, and --audit with a new filename.');
    options.add(flag);
    if (flag==='--audit') {
      const name=flags[++i];
      must(shortPath(name)&&!name.startsWith('-'),'Choose a new audit filename.');
      dest=resolve(name);
    }
  }
  must(!(options.has('--json')&&options.has('--en')),'Choose JSON or English.');
  let result;
  if (!options.has('--allow-local-maker')) result=hold('permission');
  else {
    const cfg=load(configFile);
    const progress=(state,round)=>{
      if (options.has('--progress')) process.stderr.write(JSON.stringify({schema:1,state,round})+'\n');
    };
    let fd;
    try {
      if (dest) {
        try { fd=openSync(direct(dest),'wx',0o600); }
        catch { throw new Error('Choose a new audit file in an existing local folder.'); }
      }
      result=await runConnected(cfg,progress);
      if (fd!==undefined) writeFileSync(fd,json(result));
    } finally { if (fd!==undefined) closeSync(fd); }
  }
  const output=options.has('--json')?json(result):summaryText(summarizeSaved(result),options.has('--en'),false)+'\n';
  return {result,output};
}

