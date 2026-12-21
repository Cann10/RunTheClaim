import {spawn,execFileSync} from 'node:child_process';
import {closeSync,fstatSync,mkdtempSync,openSync,readSync,realpathSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {parseStateInkExport,compareStateInkData} from './stateink-compare-core.mjs';

const disabled='shell_tool unified_exec apps plugins hooks browser_use browser_use_external in_app_browser computer_use image_generation multi_agent multi_agent_v2 skill_search skill_mcp_dependency_install request_permissions_tool view_image tool_suggest remote_plugin external_agent_memory_import memories goals code_mode code_mode_only code_mode_host sleep_tool'.split(' ');
const route=/^(?:OPENAI_(?:API_KEY|BASE_URL|API_BASE|ORGANIZATION|PROJECT|ACCESS_TOKEN)|AZURE_OPENAI_.*|CODEX_(?:API_KEY|BASE_URL|ACCESS_TOKEN|HOME)|NODE_OPTIONS|(?:HTTPS?|ALL)_PROXY)$/i;
const coreArgs=['app-server','--stdio','-c','mcp_servers={}','-c','web_search="disabled"','-c','approval_policy="never"','-c','model_provider="openai"',...disabled.flatMap(x=>['--disable',x])];
const requireThat=(x,reason)=>{if(!x)throw new Error(reason)};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const original={from:'A',to:'B',event:'step'};
const states=['A','B'].map((id,x)=>({id,name:id,position:{x,y:0},initial:x===0,final:x===1}));
const snapshot=edge=>new TextEncoder().encode(JSON.stringify({states,transitions:[{id:'toy-step',...edge}]}));
const compare=edge=>compareStateInkData(parseStateInkExport(snapshot(original),'before'),parseStateInkExport(snapshot(edge),'after'),{transition:'toy-step',from:'B',to:'A'});
const inert=new Set(['thread/started','thread/status/changed','thread/readState/changed','thread/tokenUsage/updated','thread/settings/updated','mcpServer/startupStatus/updated','warning','configWarning','deprecationNotice','model/verification','model/safetyBuffering/updated','turn/moderationMetadata','turn/plan/updated']);
function notification(m){
  if(m.method==='remoteControl/status/changed'){
    requireThat(m.params?.status==='disabled','config_boundary_unconfirmed');
  } else if(m.method==='account/updated'){
    requireThat(m.params?.authMode==='chatgpt'&&m.params.planType==='plus'&&m.params.reason==='workspaceRoutingReady','plus_account_unconfirmed');
  } else if(m.method==='account/rateLimits/updated'){
    const s=m.params?.rateLimits;
    requireThat(object(s)&&!s.rateLimitReachedType&&s.spendControlReached!==true&&s.credits?.hasCredits!==true&&s.credits?.unlimited!==true&&[s.primary,s.secondary].every(w=>!w||(Number.isInteger(w.usedPercent)&&w.usedPercent>=0&&w.usedPercent<100)),'included_usage_unconfirmed');
  } else requireThat(inert.has(m.method),'unknown_notification');
}
const empty=x=>Array.isArray(x)&&x.length===0;
const schema=shape=>({type:'object',properties:Object.fromEntries(Object.entries(shape).map(([k,v])=>[k,{type:'string',enum:v}])),required:Object.keys(shape),additionalProperties:false});
const maker={from:['A','B'],to:['A','B'],event:['step']};
const reviewer={original:['PASS','HOLD'],candidate:['PASS','HOLD'],unrun:['PASS','HOLD']};
function reply(text,shape){
  requireThat(typeof text==='string'&&text.length<=180,'invalid_reply');
  const data=JSON.parse(text);
  const keys=Object.keys(shape);
  // Enumerated ASCII fields only: count keys before JSON parsing can collapse duplicates.
  requireThat(object(data)&&Object.keys(data).length===keys.length&&[...text.matchAll(/"[^"]+"\s*:/g)].length===keys.length&&keys.every(k=>Object.hasOwn(data,k)&&shape[k].includes(data[k])),'invalid_reply');
  return data;
}
function macBinary(){
  const executable=realpathSync('/opt/homebrew/lib/node_modules/@openai/codex/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex');
  requireThat(executable.startsWith('/opt/homebrew/lib/node_modules/@openai/codex/node_modules/@openai/codex-darwin-arm64/'),'native_cli_unconfirmed');
  return executable;
}

const winDigest='3f42b12274b353ecb3ec555e6c8d0a43f6c6cb29c3a546179bc12dee4855deb6';
function windowsBinary(){
  requireThat(process.arch==='x64','native_cli_unconfirmed');
  // Only the official npm sibling installation of this Node binary. Never invoke a shim or search PATH.
  const bin=realpathSync(join(dirname(process.execPath),'node_modules','@openai','codex','node_modules','@openai','codex-win32-x64','vendor','x86_64-pc-windows-msvc','bin','codex.exe'));
  const fd=openSync(bin,'r'),digest=createHash('sha256'),buf=Buffer.alloc(1024*1024);
  try{
    const file=fstatSync(fd);requireThat(file.isFile()&&file.size>0&&file.size<=512*1024*1024,'native_cli_unconfirmed');
    let n;while((n=readSync(fd,buf,0,buf.length,null))>0)digest.update(buf.subarray(0,n));
  }finally{closeSync(fd)}
  // Pinned from the OpenAI OpCo Authenticode-verified Windows x64 native executable.
  requireThat(digest.digest('hex')===winDigest,'native_cli_unconfirmed');
  return bin;
}
function windowsEnv(src){
  const keys=['SystemRoot','WINDIR','TEMP','TMP','USERPROFILE','HOMEDRIVE','HOMEPATH','LOCALAPPDATA','APPDATA','PROGRAMDATA'];
  const env=Object.fromEntries(keys.filter(k=>src[k]).map(k=>[k,src[k]]));
  requireThat(typeof env.SystemRoot==='string'&&env.SystemRoot,'native_cli_unconfirmed');
  return {...env,PATH:join(env.SystemRoot,'System32')};
}
function open(args,cwd,env){
  const win=process.platform==='win32';
  const executable=win?windowsBinary():macBinary();
  if(win)env=windowsEnv(env);
  const expected=win?'codex-cli 0.172.0':'codex-cli 0.173.0';
  requireThat(execFileSync(executable,['--version'],{cwd,env,encoding:'utf8',timeout:5000,maxBuffer:4096,windowsHide:true,stdio:['ignore','pipe','ignore']}).trim()===expected,'native_cli_unconfirmed');
  const fixedArgs=win?[...args,'-c','chatgpt_base_url="https://chatgpt.com/backend-api/"']:args;
  const child=spawn(executable,fixedArgs,{cwd,env,shell:false,windowsHide:true,stdio:['pipe','pipe','ignore']});
  let buffer='', bytes=0, bad=false, waiter, queue=[];
  const wake=()=>{if(waiter){const w=waiter;waiter=undefined;w()}};
  const stop=()=>{bad=true;wake()};
  child.on('error',stop);child.stdin.on('error',stop);child.stdout.on('error',stop);child.stdout.on('end',stop);
  child.stdout.setEncoding('utf8').on('data',chunk=>{
    bytes+=Buffer.byteLength(chunk);buffer+=chunk;
    if(bytes>2*1024*1024){queue=[];stop();child.kill();return}
    let idx;while((idx=buffer.indexOf('\n'))>=0){queue.push(buffer.slice(0,idx));buffer=buffer.slice(idx+1)}
    wake();
  });
  return {
    send(x){requireThat(!bad,'transport_failed');child.stdin.write(JSON.stringify(x)+'\n')},
    async receive(ms){
      if(!queue.length&&!bad)await new Promise(resolve=>{const t=setTimeout(()=>{waiter=undefined;resolve()},ms);waiter=()=>{clearTimeout(t);resolve()}});
      requireThat(queue.length>0,bad?'transport_failed':'timeout');
      try{return JSON.parse(queue.shift())}catch{throw new Error('bad_protocol')}
    },
    close(){child.kill();child.stdin.destroy();child.stdout.destroy()}
  };
}
function protocol(wire) {
  let id=0;
  function send(method,params){wire.send({id:++id,method,params});return id}
  async function recv(deadline){
    const ms=deadline-Date.now();requireThat(ms>0,'timeout');
    const msg=await wire.receive(ms);requireThat(object(msg),'bad_protocol');
    requireThat(!(Object.hasOwn(msg,'id')&&msg.method),'unexpected_server_request');
    return msg;
  }
  async function call(method,params){
    const sequence=send(method,params),deadline=Date.now()+15000;
    while(true){const m=await recv(deadline);if(m.id===sequence){requireThat(!m.error&&object(m.result),'rpc_failed');return m.result}
      requireThat(!Object.hasOwn(m,'id'),'unexpected_response');
      notification(m);
    }
  }
  async function turn(tid,prompt,shape){
    const sequence=send('turn/start',{threadId:tid,input:[{type:'text',text:prompt}],environments:[],runtimeWorkspaceRoots:[],approvalPolicy:'never',serviceTierForTurn:'default',effort:'low',outputSchema:schema(shape)});
    const deadline=Date.now()+75000;let turnId, observedId, answer;
    while(true){
      const m=await recv(deadline);
      if(Object.hasOwn(m,'id')){
        requireThat(m.id===sequence&&!turnId&&!m.error&&typeof m.result?.turn?.id==='string','turn_not_started');
        turnId=m.result.turn.id;requireThat(!observedId||observedId===turnId,'wrong_turn');continue;
      }
      const p=m.params??{};
      if(/^item\//.test(m.method??'')){
        requireThat(p.threadId===tid&&typeof p.turnId==='string','wrong_turn');
        requireThat(!observedId||observedId===p.turnId,'wrong_turn');observedId=p.turnId;
        requireThat(!turnId||turnId===p.turnId,'wrong_turn');
        if(m.method==='item/started'||m.method==='item/completed'){
          requireThat(['userMessage','agentMessage','reasoning','plan'].includes(p.item?.type),'unexpected_tool_or_item');
          if(m.method==='item/completed'&&p.item.type==='agentMessage'){requireThat(answer===undefined&&typeof p.item.text==='string','invalid_reply');answer=p.item.text}
        } else requireThat(['item/agentMessage/delta','item/reasoning/summaryTextDelta','item/reasoning/summaryPartAdded','item/reasoning/textDelta','item/plan/delta'].includes(m.method),'unexpected_tool_or_item');
      }
      if(m.method==='turn/started'){
        requireThat(p.threadId===tid&&typeof p.turn?.id==='string'&&(!turnId||p.turn.id===turnId)&&(!observedId||p.turn.id===observedId),'wrong_turn');
        observedId=p.turn.id;continue;
      }
      if(m.method==='turn/completed'){
        requireThat(turnId&&p.threadId===tid&&p.turn?.id===turnId&&p.turn.status==='completed','turn_incomplete');
        return reply(answer,shape);
      }
      if(!/^item\//.test(m.method??''))notification(m);
    }
  }
  return {send,call,turn};
}
const reasons=new Set('native_cli_unconfirmed unsupported_platform plus_account_unconfirmed config_boundary_unconfirmed invalid_mcp_name thread_boundary_unconfirmed mcp_boundary_unconfirmed same_thread included_usage_unconfirmed invalid_reply transport_failed timeout unexpected_server_request unexpected_response bad_protocol unknown_notification rpc_failed unexpected_tool_or_item turn_not_started wrong_turn turn_incomplete review_or_retest_not_passed'.split(' '));
export async function codexPilot({confirmed,env=process.env,platform=process.platform,launch=open}={}){
  const result={status:'HOLD',scope:'synthetic_one_transition',before:compare(original).status,maker:'NOT_RUN',reviewer:'NOT_RUN',after:'NOT_RUN'};
  if(platform==='win32'){result.quotaChecksPassed=0;result.modelTurnsRequested=0}
  if(!confirmed)return {...result,reason:'confirm_personal_Plus_quota_and_no_extra_usage'};
  if(!['darwin','win32'].includes(platform))return {...result,reason:'unsupported_platform'};
  if(Object.keys(env).some(k=>route.test(k)&&env[k]))return {...result,reason:'conflicting_environment'};
  let cwd,wire;
  try{
    cwd=realpathSync(mkdtempSync(join(tmpdir(),'rtc-codex-pilot-')));
    async function configure(names=[]){
      wire=launch([...coreArgs,...names.flatMap(n=>['-c','mcp_servers.'+n+'.enabled=false'])],cwd,env);
      const rpc=protocol(wire);
      await rpc.call('initialize',{clientInfo:{name:'runtheclaim-codex-pilot',version:'0.5.0'},capabilities:{experimentalApi:true}});
      wire.send({method:'initialized'});
      const {account:a}=await rpc.call('account/read',{refreshToken:false});
      requireThat(a?.type==='chatgpt'&&a.planType==='plus'&&!a.workspaceName,'plus_account_unconfirmed');
      const {config:c}=await rpc.call('config/read',{cwd,includeLayers:false});
      requireThat(object(c)&&c.web_search==='disabled'&&c.model_provider==='openai'&&!c.openai_base_url&&(!c.chatgpt_base_url||c.chatgpt_base_url==='https://chatgpt.com/backend-api/')&&!c.model_providers?.openai&&!c.developer_instructions&&disabled.every(k=>c.features?.[k]===false),'config_boundary_unconfirmed');
      return {rpc,accountEmail:a.email,enabled:Object.entries(c.mcp_servers??{}).filter(([,s])=>s?.enabled!==false).map(([n])=>n)};
    }
    let config=await configure();
    if(config.enabled.length){
      requireThat(config.enabled.length<=100&&config.enabled.every(x=>/^[A-Za-z0-9_-]{1,80}$/.test(x)),'invalid_mcp_name');
      wire.close();config=await configure(config.enabled);
    }
    requireThat(!config.enabled.length,'config_boundary_unconfirmed');
    const {rpc}=config;
    async function thread(){
      const t=await rpc.call('thread/start',{cwd,environments:[],selectedCapabilityRoots:[],runtimeWorkspaceRoots:[cwd],dynamicTools:[],ephemeral:true,approvalPolicy:'never',sandbox:'read-only',modelProvider:'openai',serviceTier:'default',baseInstructions:'Answer only the supplied synthetic fixture in JSON. Do not use any tools.',developerInstructions:'No local data, no external calls or tools.'});
      const a=t.thread;
      requireThat(typeof a?.id==='string'&&a.id&&a.ephemeral===true&&empty(a.environments)&&empty(t.instructionSources)&&(empty(t.runtimeWorkspaceRoots)||t.runtimeWorkspaceRoots?.length===1&&t.runtimeWorkspaceRoots[0]===cwd)&&t.cwd===cwd&&t.modelProvider==='openai'&&t.approvalPolicy==='never'&&t.sandbox?.type==='readOnly'&&t.serviceTier==='default','thread_boundary_unconfirmed');
      const m=await rpc.call('mcpServerStatus/list',{threadId:a.id,limit:100});
      requireThat(Array.isArray(m.data)&&!m.nextCursor&&m.data.every(x=>Object.keys(x.tools??{}).length===0&&Object.keys(x.resources??{}).length===0&&Object.keys(x.resourceTemplates??{}).length===0&&(x.runtimeStatus?.type??x.runtimeStatus)==='disabled'),'mcp_boundary_unconfirmed');
      return a.id;
    }
    async function includedUsage(){
      const {account:a}=await rpc.call('account/read',{refreshToken:false});
      requireThat(a?.type==='chatgpt'&&a.planType==='plus'&&!a.workspaceName&&a.email===config.accountEmail,'plus_account_unconfirmed');
      const r=await rpc.call('account/rateLimits/read',{});
      const b=r.rateLimitsByLimitId?.codex??r.rateLimits;
      const cr=b?.credits;
      const openWindow=(w,minutes)=>w?.windowDurationMins===minutes&&Number.isInteger(w.usedPercent)&&w.usedPercent>=0&&w.usedPercent<100;
      requireThat(r.ordinaryUsageAllowed===true&&b?.planType==='plus'&&b.limitId==='codex'&&r.rateLimitResetCredits?.availableCount===0&&openWindow(b?.primary,300)&&openWindow(b?.secondary,10080)&&b.rateLimitReachedType===null&&b.spendControlReached===false&&cr?.hasCredits===false&&cr.unlimited===false&&typeof cr.balance==='string'&&/^0+(?:\.0+)?$/.test(cr.balance),'included_usage_unconfirmed');
    }
    const m=await thread(),v=await thread();requireThat(m!==v,'same_thread');
    await includedUsage();
    if(platform==='win32'){result.quotaChecksPassed++;result.modelTurnsRequested++}
    const candidate=await rpc.turn(m,'Synthetic fixture only. A toy state machine has initial state A and state B. Its only transition labeled step currently goes from A to B. New required behavior: labels and initial state stay unchanged; only direction of step is reversed. Return JSON fields from, to, event for corrected transition. No tools.',maker);
    result.maker='RECEIVED';
    await includedUsage();
    if(platform==='win32'){result.quotaChecksPassed++;result.modelTurnsRequested++}
    const decision=await rpc.turn(v,'Independently review this synthetic state machine. Only transition step originally A to B. Required behavior: reverse only direction to B to A, preserve label and state. Compare original unchanged, proposed transition '+JSON.stringify(candidate)+', and a third untested check with no evidence. For each use PASS only if required behavior was verified, HOLD if wrong or untested. Return JSON fields original,candidate,unrun. No tools.',reviewer);
    const checked=compare(candidate);
    result.after=checked.status;result.deterministicPassed=checked.counts.pass;
    result.reviewer=decision.original==='HOLD'&&decision.candidate==='PASS'&&decision.unrun==='HOLD'?'PASS':'HOLD';
    if(result.reviewer==='PASS'&&result.after==='PASS'&&result.before==='HOLD')result.status='PASS';
    else result.reason='review_or_retest_not_passed';
  }catch(e){result.reason=reasons.has(e.message)?e.message:'pilot_input_or_output_invalid'}
  finally{wire?.close();if(cwd)try{rmSync(cwd,{recursive:true,force:true})}catch{}}
  return result;
}
