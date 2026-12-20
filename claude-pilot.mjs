import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseStateInkExport,compareStateInkData} from './stateink-compare-core.mjs';

const original={id:'toy-step',from:'A',to:'B',event:'step'};
const intent={transition:'toy-step',from:'B',to:'A'};
const states=['A','B'].map((id,x)=>({id,name:id,position:{x,y:0},initial:x===0,final:x===1}));
const snapshot=edge=>new TextEncoder().encode(JSON.stringify({states,transitions:[edge]}));
const verify=edge=>compareStateInkData(parseStateInkExport(snapshot(original),'before'),parseStateInkExport(snapshot(edge),'after'),intent).status;
const flags=['-p','--safe-mode','--disable-slash-commands','--no-session-persistence','--strict-mcp-config','--setting-sources','','--tools','','--permission-mode','dontAsk','--max-turns','1','--output-format','stream-json','--verbose'];
const forbidden=/^(ANTHROPIC_|CLAUDE_(?:CODE_USE_|CODE_OAUTH_|CODE_API_|CONFIG_DIR)|NODE_OPTIONS$|(?:HTTPS?|ALL)_PROXY$)/i;
const envOverrides={CLAUDE_CODE_DISABLE_CLAUDE_MDS:'1',CLAUDE_CODE_DISABLE_AUTO_MEMORY:'1',CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1',DISABLE_AUTOUPDATER:'1'};
const fail=reason=>{throw new Error(reason)};
const edgePattern=/^\{\s*"from"\s*:\s*"([AB])"\s*,\s*"to"\s*:\s*"([AB])"\s*,\s*"event"\s*:\s*"(step|other)"\s*\}$/;
function parseReply(stdout) {
  const records=stdout.trim().split(/\r?\n/).map(line=>JSON.parse(line));
  const only=(test)=>{const rows=records.filter(test);if(rows.length!==1) fail('unexpected_transcript');return rows[0]};
  const init=only(x=>x.type==='system'&&x.subtype==='init');
  const result=only(x=>x.type==='result');
  const rate=records.filter(x=>x.type==='rate_limit_event').map(x=>x.rate_limit_info);
  if(init.apiKeySource!=='none'||init.served_by_anthropic!==true||!Array.isArray(init.tools)||init.tools.length||!Array.isArray(init.mcp_servers)||init.mcp_servers.length)fail('provider_boundary_unconfirmed');
  if(!rate.length||rate.some(x=>x?.isUsingOverage!==false||x?.overageStatus!=='rejected'))fail('plan_usage_unconfirmed');
  if(!init.session_id||result.session_id!==init.session_id||result.is_error!==false||result.num_turns!==1||result.terminal_reason!=='completed'||typeof result.result!=='string')fail('provider_incomplete');
  return {session:init.session_id,value:result.result.trim()};
}
export function pilot({confirmed,env=process.env,run}={}) {
  const output={status:'HOLD',scope:'synthetic_one_transition',before:verify(original),maker:'NOT_RUN',reviewer:'NOT_RUN',after:'NOT_RUN'};
  if(!confirmed)return {...output,reason:'confirm_current_Max_account_and_extra_usage_off'};
  if(Object.keys(env).some(k=>forbidden.test(k)&&env[k]))return {...output,reason:'conflicting_environment'};
  let cwd;
  try{
    cwd=mkdtempSync(join(tmpdir(),'rtc-claude-pilot-'));
    const call=(args,input)=>{const r=(run??spawnSync)(process.platform==='win32'?'claude.exe':'claude',args,{cwd,env:{...env,...envOverrides},shell:false,input,encoding:'utf8',windowsHide:true,timeout:60000,maxBuffer:262144});
      if(r.error||r.status!==0||typeof r.stdout!=='string')fail('provider_unavailable_or_timed_out');return r.stdout;};
    const auth=JSON.parse(call(['auth','status','--json']));
    if(auth.loggedIn!==true||auth.authMethod!=='claude.ai'||auth.subscriptionType!=='max'||auth.apiProvider!=='firstParty')fail('Max_account_unconfirmed');
    const mk=parseReply(call(flags,'Synthetic toy data only. Repair the transition '+JSON.stringify(original)+' by reversing direction only. Output a bare JSON object in this exact key order: from, to, event. Preserve event; no tools.'));
    const m=edgePattern.exec(mk.value);if(!m)fail('invalid_maker_reply');
    const repaired={id:original.id,from:m[1],to:m[2],event:m[3]};
    output.maker='RECEIVED';
    const rv=parseReply(call(flags,'Independently review these synthetic transitions. Original: '+JSON.stringify(original)+' Candidate: '+JSON.stringify(repaired)+'. Return exactly PASS if candidate reverses direction and preserves id and event, otherwise HOLD. No tools.'));
    if(rv.session===mk.session||!['PASS','HOLD'].includes(rv.value))fail('invalid_independent_review');
    output.reviewer=rv.value;
    output.after=verify(repaired);
    if(output.before==='HOLD'&&output.after==='PASS'&&output.reviewer==='PASS')output.status='PASS';
    else output.reason='review_or_retest_not_passed';
  } catch(e){
    output.reason=['provider_unavailable_or_timed_out','Max_account_unconfirmed','unexpected_transcript','provider_boundary_unconfirmed','plan_usage_unconfirmed','provider_incomplete','invalid_maker_reply','invalid_independent_review'].includes(e.message)?e.message:'pilot_input_or_output_invalid';
  } finally {if(cwd)try{rmSync(cwd,{recursive:true,force:true})}catch{}}
  return output;
}
