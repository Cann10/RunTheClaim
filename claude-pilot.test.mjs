import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {pilot} from './claude-pilot.mjs';
const auth={loggedIn:true,authMethod:'claude.ai',subscriptionType:'max',apiProvider:'firstParty'};
const reply=(id,value,opts={})=>[
  {type:'system',subtype:'init',apiKeySource:'none',tools:[],mcp_servers:[],served_by_anthropic:true,session_id:id,...opts.init},
  {type:'rate_limit_event',rate_limit_info:{isUsingOverage:false,overageStatus:'rejected',...opts.rate}},
  {type:'result',session_id:id,is_error:false,num_turns:1,terminal_reason:'completed',result:value}
].map(JSON.stringify).join('\n');
const fixed='{"from":"B","to":"A","event":"step"}';
function runWith(maker,review,account=auth){
  let n=0;
  const result=pilot({confirmed:true,env:{},run(bin,args,opts){
    assert.match(bin,/^claude(?:\.exe)?$/);assert.equal(opts.shell,false);
    assert.equal(opts.env.CLAUDE_CODE_DISABLE_AUTO_MEMORY,'1');
    if(n===0)assert.deepEqual(args,['auth','status','--json']);
    else {assert.ok(args.includes('--safe-mode'));assert.equal(args[args.indexOf('--tools')+1],'');assert.ok(opts.input.includes('synthetic')||opts.input.includes('Synthetic'))}
    return {status:0,stdout:[JSON.stringify(account),maker,review][n++]};
  }});
  return {result,n};
}
test('product entry refuses without plan attestation',()=>{
  const r=spawnSync(process.execPath,['review.mjs','--claude-pilot'],{encoding:'utf8'});
  assert.equal(r.status,1);assert.equal(JSON.parse(r.stdout).maker,'NOT_RUN');
});
test('auth then two independent sessions and actual retest',()=>{
  const {result,n}=runWith(reply('m',fixed),reply('v','PASS'));
  assert.equal(n,3);assert.deepEqual([result.before,result.after,result.reviewer,result.status],['HOLD','PASS','PASS','PASS']);
});
test('model approval cannot override deterministic retest',()=>{
  const {result}=runWith(reply('m','{"from":"A","to":"B","event":"step"}'),reply('v','PASS'));
  assert.equal(result.after,'HOLD');assert.equal(result.status,'HOLD');
});
test('duplicate fields, overage, tools, missing transcript fail closed',()=>{
  for(const m of [reply('m','{"from":"A","from":"B","to":"A","event":"step"}'),reply('m',fixed,{rate:{isUsingOverage:true}}),reply('m',fixed,{init:{tools:['Bash']}}),'']){
    const {result,n}=runWith(m,reply('v','PASS'));assert.equal(result.status,'HOLD');assert.equal(n,2);
  }
});
test('same reviewer session and reviewer refusal never pass',()=>{
  for(const v of [reply('m','PASS'),reply('v','HOLD')])assert.equal(runWith(reply('m',fixed),v).result.status,'HOLD');
});
test('alternate auth stops before either session',()=>{
  assert.equal(runWith('','',{...auth,apiProvider:'bedrock'}).n,1);
  assert.equal(pilot({confirmed:true,env:{ANTHROPIC_API_KEY:'synthetic'},run(){throw Error('must not execute')}}).reason,'conflicting_environment');
});
