import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {codexPilot} from './codex-pilot.mjs';
const normal={ordinaryUsageAllowed:true,rateLimitResetCredits:{availableCount:0},rateLimits:{limitId:'codex',planType:'plus',primary:{windowDurationMins:300,usedPercent:10},secondary:{windowDurationMins:10080,usedPercent:20},credits:{balance:'0',hasCredits:false,unlimited:false},spendControlReached:false,rateLimitReachedType:null}};
const fixed='{"from":"B","to":"A","event":"step"}';
const correct='{"original":"HOLD","candidate":"PASS","unrun":"HOLD"}';
const mock=(override={})=>{
  const stats={launches:0,turns:0,rates:0,closed:0,threads:0};
  const launch=(args,cwd)=>{
    ++stats.launches;
    const q=[];
    return {
      send({id,method,params}){
        if(!id)return;
        const respond=result=>q.push({id,result});
        const note=(method,params)=>q.push({method,params});
        switch(method){
        case 'initialize':note('remoteControl/status/changed',{status:override.remote??'disabled'});note('account/updated',{authMode:'chatgpt',planType:override.startupPlan??'plus',reason:'workspaceRoutingReady'});respond({});break;
        case 'account/read':respond({account:{type:'chatgpt',planType:override.plan??'plus',email:override.switchAccount&&stats.turns?'changed':'initial'}});break;
        case 'config/read':{
          const features=Object.fromEntries(args.flatMap((f,i)=>f==='--disable'?[[args[i+1],false]]:[]));
          respond({config:{features,web_search:'disabled',model_provider:'openai',chatgpt_base_url:override.base??'https://chatgpt.com/backend-api/',mcp_servers:override.mcp?{custom:{enabled:!args.includes('mcp_servers.custom.enabled=false')}}:{}}});break;
        }
        case 'thread/start':{
          const id=String(++stats.threads);
          respond({thread:{id,ephemeral:true,environments:[]},cwd,modelProvider:'openai',approvalPolicy:'never',serviceTier:override.tier??'default',sandbox:{type:'readOnly'},instructionSources:[],runtimeWorkspaceRoots:[]});
          break;
        }
        case 'mcpServerStatus/list':respond({data:override.tools?[{runtimeStatus:{type:'disabled'},tools:{bad:{}}}]:[]});break;
        case 'account/rateLimits/read':respond(++stats.rates===override.badRate?{...normal,ordinaryUsageAllowed:null}:normal);break;
        case 'turn/start':{
          ++stats.turns;const threadId=params.threadId,turnId='turn'+stats.turns;
          respond({turn:{id:turnId}});
          if(override.unexpected)q.push(override.unexpected);
          note('turn/started',{threadId,turn:{id:turnId}});
          note('item/completed',{threadId,turnId,item:{type:'agentMessage',text:stats.turns===1?(override.maker??fixed):(override.review??correct)}});
          note('turn/completed',{threadId,turn:{id:turnId,status:'completed'}});
          break;
        }
        default:throw new Error('bad_protocol');
        }
      },
      receive(){return q.shift()},close(){++stats.closed}
    }
  };
  return {stats,run:opts=>codexPilot({confirmed:true,env:{},platform:'darwin',launch,...opts})};
};
test('CLI no opt in holds and never starts provider',()=>{
  const r=spawnSync(process.execPath,['review.mjs','--codex-pilot'],{encoding:'utf8'});
  assert.equal(r.status,1);assert.equal(JSON.parse(r.stdout).maker,'NOT_RUN');
});
test('two isolated mock threads, two quota checks, pure retest',async()=>{
  const m=mock({mcp:true}); const r=await m.run();
  assert.deepEqual([r.before,r.maker,r.reviewer,r.after,r.deterministicPassed,r.status],['HOLD','RECEIVED','PASS','PASS',3,'PASS']);
  assert.deepEqual(m.stats,{launches:2,turns:2,rates:2,closed:2,threads:2});
});
test('bad role, tier, provider or empty quota stops before next inference',async()=>{
  for(const [o,turns] of [[{remote:'connected'},0],[{startupPlan:'pro'},0],[{plan:'pro'},0],[{tier:'fast'},0],[{base:'https://example.invalid/'},0],[{tools:true},0],[{badRate:1},0],[{badRate:2},1],[{switchAccount:true},1],[{maker:'{"from":"A","from":"B","to":"A","event":"step"}'},1]]){
    const m=mock(o);assert.equal((await m.run()).status,'HOLD');assert.equal(m.stats.turns,turns);
  }
});
test('provider requests, tool attempts, unknown events and exceeded usage hold',async()=>{
  for(const unexpected of [
    {id:99,method:'item/commandExecution/requestApproval'},
    {method:'item/started',params:{threadId:'1',turnId:'turn1',item:{type:'commandExecution'}}},
    {method:'made/up'},
    {method:'account/rateLimits/updated',params:{rateLimits:{primary:{usedPercent:100}}}}
  ]){const m=mock({unexpected});assert.equal((await m.run()).status,'HOLD');assert.equal(m.stats.turns,1)}
});
test('neither agreement with an incorrect repair nor approval of missing evidence passes',async()=>{
  for(const o of [{maker:'{"from":"A","to":"B","event":"step"}'},{review:'{"original":"HOLD","candidate":"PASS","unrun":"PASS"}'}])assert.equal((await mock(o).run()).status,'HOLD');
});
test('unsupported platforms and alternate providers do not launch',async()=>{
  const m=mock();assert.equal((await m.run({platform:'linux'})).reason,'unsupported_platform');assert.equal((await m.run({env:{OPENAI_API_KEY:'toy'}})).reason,'conflicting_environment');assert.equal(m.stats.launches,0);
});

test('Windows candidate keeps two independent quota and role gates',async()=>{
  const a=mock(),r=await a.run({platform:'win32'});
  assert.equal(r.status,'PASS');assert.equal(r.quotaChecksPassed,2);assert.equal(r.modelTurnsRequested,2);assert.equal(a.stats.threads,2);
  const b=mock({badRate:2}),s=await b.run({platform:'win32'});
  assert.equal(s.status,'HOLD');assert.equal(s.quotaChecksPassed,1);assert.equal(s.modelTurnsRequested,1);assert.equal(b.stats.turns,1);
  const c=mock();assert.equal((await c.run({platform:'win32',env:{OPENAI_API_KEY:'toy'}})).reason,'conflicting_environment');assert.equal(c.stats.launches,0);
});

test('Windows candidate preserves HOLD for changed account, endpoint, invalid or unsupported claims',async()=>{
  for(const [input,turns] of [[{switchAccount:true},1],[{base:'https://example.invalid/'},0],[{tools:true},0],[{startupPlan:'pro'},0],[{review:'{"original":"HOLD","candidate":"PASS","unrun":"PASS"}'},2],[{maker:'{"from":"A","to":"B","event":"step"}'},2]]){
    const w=mock(input);const r=await w.run({platform:'win32'});assert.equal(r.status,'HOLD');assert.equal(w.stats.turns,turns);
  }
});
