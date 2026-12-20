// Pure structural checks for all saved-result views; no I/O or execution.
import {id,must} from './engine.mjs';
import {blockedReasons,observationReason,runnerCauses} from './claims.mjs';

const type={PASS:'pass',REVIEW:'review',UNVERIFIED:'unverified'};

const reasonStatus={
  matched:'PASS',
  execution_error:'REVIEW',
  test_failed:'REVIEW',
  behavior_mismatch:'REVIEW',
  zero_tracked_assertions:'REVIEW',
  missing_test:'UNVERIFIED',
  missing_probe:'UNVERIFIED',
  missing_export:'UNVERIFIED',
  missing_artifact:'UNVERIFIED',
  missing_report:'UNVERIFIED',
  untrusted_source:'UNVERIFIED',
  invalid_evidence:'UNVERIFIED',
  stale_evidence:'UNVERIFIED',
  runner_timeout:'UNVERIFIED',
  runner_permission:'UNVERIFIED',
  runner_unavailable:'UNVERIFIED',
  runner_protocol:'UNVERIFIED',
};

const message='個別の記録と件数が一致しないか、必要な証拠がありません。元の --audit または --claims ... --json の結果を取り直してください。';

const exact = (x,ks) => x && typeof x==='object' && !Array.isArray(x) &&
  Object.keys(x).length===ks.length && ks.every(k=>Object.hasOwn(x,k));

const enums=['verified','permission','evidence','adapter_error','timeout',
  'scope_changed','no_progress','repair_limit','review'];
const keys=['pass','review','unverified'];
export const isCountSummary=x=>exact(x,['schema','status','counts','reason','repairs','checks']);
export const recordedRoundsOK=(repairs,checks)=>Number.isSafeInteger(repairs)&&repairs>=0&&repairs<=3&&
  Number.isSafeInteger(checks)&&checks>=repairs&&checks<=repairs+1;
const empty=()=>({pass:0,review:0,unverified:0});
const countOK=x=>exact(x,keys) &&
  keys.every(k=>Number.isSafeInteger(x[k])&&x[k]>=0&&x[k]<=100) &&
  keys.reduce((s,k)=>s+x[k],0)<=100;
const digestOK=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const unlocked=x=>!x.review&&!x.unverified&&x.pass>0;

function summaryShape(x) {
  must(x&&['PASS','HOLD'].includes(x.status),'Expected a saved PASS or HOLD result.');
  let counts,reason,repairs=null,checks=null;
  if (Array.isArray(x.history)) {
    must(x.schema===1&&recordedRoundsOK(x.repairs,x.history.length)&&x.history.every((entry,i)=>entry?.round===i&&
        countOK(entry.counts)&&digestOK(entry.policyHash)&&digestOK(entry.checksHash)&&
        digestOK(entry.artifactHash))&&
      enums.includes(x.reason)&&(x.reason==='verified')===(x.status==='PASS'),
      'Expected a recorded audit with valid round totals.');
    counts=x.history.at(-1)?.counts??empty();
    repairs=x.repairs;
    checks=x.history.length;
    reason=x.reason;
    must(x.status!=='PASS'||(unlocked(counts)&&checks===repairs+1),'PASS requires a completed checked round.');
  } else {
    must(Array.isArray(x.items)&&x.items.length>0&&x.items.length<=100&&
      x.items.every(item=>Object.hasOwn({PASS:1,REVIEW:1,UNVERIFIED:1},item?.status))&&
      countOK(x.counts)&&digestOK(x.policyHash)&&digestOK(x.checksHash)&&
      (digestOK(x.artifactHash)||(x.artifactHash===null&&x.status==='HOLD')),
      'Expected a saved --claims --json result with valid counts.');
    counts=empty();
    for (const item of x.items) counts[{PASS:'pass',REVIEW:'review',UNVERIFIED:'unverified'}[item.status]]++;
    must(keys.every(k=>counts[k]===x.counts[k])&&
      (x.status==='PASS')===unlocked(counts),'Saved status and counts disagree.');
    reason=x.status==='PASS'?'verified':counts.review?'review':'evidence';
  }
  return {schema:1,status:x.status,counts:{...counts},reason,repairs,checks};
}

const own=(map,key)=>typeof key==='string'&&Object.hasOwn(map,key);
const countsOf=rows=>{
  const counts={pass:0,review:0,unverified:0};
  for(const row of rows)counts[type[row.status]]++;
  return counts;
};
const sameCounts=(a,b)=>Object.keys(a).every(k=>a[k]===b[k]);

const evidenceScalar=x=>x===null||typeof x==='boolean'||Number.isFinite(x)||
  (typeof x==='string'&&x.length<=200);
function project(row, expected, redacted=false) {
  const status=row?.status,reason=row?.reason,test=row?.test,probe=row?.probe;
  must(id(row?.id)&&own(type,status)&&(!expected||status===expected)&&own(reasonStatus,reason)&&reasonStatus[reason]===status&&
    ['pass','fail','error','missing','skipped'].includes(test?.status)&&Number.isSafeInteger(test.assertions)&&test.assertions>=0&&
    (!['missing','skipped'].includes(test.status)||test.assertions===0)&&['observed','error','missing'].includes(probe?.status),message);
  if(probe.status==='observed')must(Object.hasOwn(probe,'value')&&evidenceScalar(probe.value)&&
    Object.hasOwn(row,'expected')&&evidenceScalar(row.expected),message);
  if(Object.hasOwn(probe,'cause'))must(probe.status==='missing'&&
    ['missing_export',...runnerCauses].includes(probe.cause),message);
  const different=probe.value!==row.expected;
  const masked=redacted&&probe.status==='observed'&&[row.expected,probe.value].includes('[private]');
  if(blockedReasons.includes(reason)) {
    // A discarded source supplies no observation. A loop cannot record a round
    // for one of these labels; it has no current verified checker record.
    must(!redacted&&test.status==='missing'&&probe.status==='missing'&&!Object.hasOwn(probe,'cause'),message);
  } else {
    must(reason===observationReason(test,probe,different)||
      (masked&&reason===observationReason(test,probe,!different)),message);
  }
  if(status==='PASS')must(!different,message);
  return {id:row.id,status,reason,unobserved:test.status==='missing'&&probe.status==='missing'};
}

function unique(rows) {
  must(rows.length>0&&rows.length<=100&&new Set(rows.map(r=>r.id)).size===rows.length,message);
  return rows;
}

export function savedClaimModel(saved) {
  const summary=summaryShape(saved);
  if(!Array.isArray(saved.history)) {
    const rows=unique(saved.items.map(item=>project(item)));
    return {summary,rows:rows.map(now=>({now})),rounds:1,unrecorded:false,mode:'claims'};
  }
  const history=saved.history;
  if(!history.length)return {summary,rows:[],rounds:0,unrecorded:true,mode:'audit'};
  let first;
  const artifacts=new Set();
  const rounds=history.map((entry,i)=>{
    const last=i===history.length-1, seen=artifacts.has(entry.artifactHash);
    // An actual loop stops at a complete pass or the first repeated artifact.
    // Repetition can be the final recorded row of a no-progress HOLD.
    must((last||!unlocked(entry.counts))&&
      (!seen||(last&&summary.status==='HOLD'&&summary.reason==='no_progress')),message);
    artifacts.add(entry.artifactHash);
    must(Array.isArray(entry.verified)&&Array.isArray(entry.differences)&&Array.isArray(entry.passed)&&
      entry.verified.length+entry.differences.length<=100 &&
      entry.policyHash===history[0].policyHash&&entry.checksHash===history[0].checksHash,message);
    const verified=entry.verified.map(r=>project(r,'PASS',true));
    const differences=entry.differences.map(r=>{
      const p=project(r,null,true);must(p.status!=='PASS',message);return p;
    });
    must(entry.passed.length===verified.length&&new Set(entry.passed).size===verified.length&&
      verified.every(r=>entry.passed.includes(r.id)),message);
    const rows=unique([...verified,...differences]);
    must(sameCounts(countsOf(rows),entry.counts),message);
    const byId=new Map(rows.map(r=>[r.id,r]));
    if(i===0)first=byId;
    else must(byId.size===first.size&&[...first.keys()].every(key=>byId.has(key)),message);
    return byId;
  });
  const last=rounds.at(-1);
  return {summary,rows:[...first.keys()].map(key=>({now:last.get(key),before:rounds.length>1?first.get(key):null})),
    rounds:rounds.length,unrecorded:history.length<summary.repairs+1,mode:'audit'};
}
