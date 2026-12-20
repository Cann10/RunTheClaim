// Tiny, explicit, local orchestration API. No default model, network, shell,
// auto-accept or release step. Both adapters must be supplied and trusted.
import {randomUUID} from 'node:crypto';
import {must, id} from './engine.mjs';
import {digest} from './review-policy.mjs';
import {scope, snapshot, verify} from './claims.mjs';

const repair = {
  test_failed:'fix_failing_test_or_implementation',
  execution_error:'resolve_runtime_error',
  behavior_mismatch:'fix_behavior_not_just_the_success_message',
  zero_tracked_assertions:'add_a_measurable_assertion',
  missing_test:'supply_and_run_the_missing_test',
  missing_probe:'obtain_independent_behavior_evidence',
};
const timeout = Symbol('timeout');
async function call(adapter, params, timeoutMs) {
  const controller = new AbortController();
  const started = performance.now();
  let timer;
  const deadline = new Promise((_,reject)=>{
    timer = setTimeout(()=>{ reject(timeout); controller.abort(); },timeoutMs);
  });
  try {
    const value = await Promise.race([deadline,
      Promise.resolve().then(()=>adapter({...params,signal:controller.signal}))]);
    if (performance.now()-started>=timeoutMs) { controller.abort(); throw timeout; }
    return value;
  } finally { clearTimeout(timer); }
}
function blocked(result) {
  if (!result || typeof result !== 'object' || Array.isArray(result)) return 'adapter_error';
  if (!Object.hasOwn(result,'blocked')) return '';
  return ['permission','evidence'].includes(result.blocked) ? result.blocked : 'adapter_error';
}
function describe(item, publicSamples) {
  // No exception messages, commands, paths, arbitrary text, prompts or traces.
  // Only explicit public example literals may be repeated in audit/feedback.
  const show = value => publicSamples.includes(value) ? value : '[private]';
  const probe = item.probe.status === 'observed' ?
    {status:'observed',value:show(item.probe.value)} : {...item.probe};
  const remedy = item.reason==='execution_error' && !['application_call','application_process'].includes(probe.origin)
    ? null : repair[item.reason];
  return {id:item.id,status:item.status,reason:item.reason,
    input:show(item.input),expected:show(item.expected),test:{...item.test},probe,
    ...(!remedy ? {} : {repair:remedy,retest:'rerun_all_original_checks_on_the_new_artifact'})};
}

/**
 * @typedef {{manifest:string, claimed:string[]}|{blocked:'permission'|'evidence'}} MakerResult
 * @typedef {(args:{request:string,round:number,feedback:object|null,signal:AbortSignal}) =>
 *   MakerResult|Promise<MakerResult>} Maker
 *
 * Caller-owned adapter seam. Supply an approved maker function, never a command
 * or module name from an AI reply. The public makerId is for auditing only;
 * its value cannot select code, alter the budget or relax any check.
 * @param {{request:string, manifest:string, maker:Maker, makerId?:string,
 *   checker:Function, maxRepairs?:number, timeoutMs?:number, publicSamples?:Array}} options
 */
export async function runLoop({request,manifest,maker,makerId='local',checker,maxRepairs=3,timeoutMs=10000,publicSamples=[]}) {
  must(typeof request==='string' && request.trim() && typeof manifest==='string' &&
    typeof maker==='function' && id(makerId) && typeof checker==='function' &&
    Number.isInteger(maxRepairs) && maxRepairs>=0 && maxRepairs<=3 &&
    Number.isSafeInteger(timeoutMs) && timeoutMs>0 && timeoutMs<=600000 &&
    Array.isArray(publicSamples) && publicSamples.length<=100,
    'Provide a task, trusted scope, maker and checker, 0–3 repairs and a finite time limit.');
  let repairs = 0;
  const history = [], seen = new Set(), samples = publicSamples.slice();
  const issueSets = new Set(), artifacts = new Set();
  const finish = reason => ({schema:1,makerId,status:reason==='verified'?'PASS':'HOLD',reason,repairs,history});
  let baseline;
  try { baseline = scope(manifest); } catch { return finish('evidence'); }
  const ids = baseline.plan.claims.map(c=>c.id).sort();
  let feedback = null;
  try {
    for (let round=0; round<=maxRepairs; round++) {
      repairs = round;
      const made = await call(maker,{request,feedback:structuredClone(feedback),round},timeoutMs);
      if (blocked(made)) return finish(blocked(made));
      const path = made.manifest;
      if (typeof path!=='string' || !Array.isArray(made.claimed) || !made.claimed.every(id)) return finish('adapter_error');
      if (digest([...made.claimed].sort()) !== digest(ids)) return finish('scope_changed');
      let before;
      try { before = snapshot(path); } catch { return finish('evidence'); }
      if (before.seal.policyHash !== baseline.seal.policyHash ||
          before.seal.checksHash !== baseline.seal.checksHash) return finish('scope_changed');
      const challenge = randomUUID();
      const start = Date.now();
      const report = await call(checker,{manifest:path,challenge,round},timeoutMs);
      if (blocked(report)) return finish(blocked(report));
      let result;
      try { result = verify(path,report,challenge); } catch { return finish('evidence'); }
      if (!result.observedAt || Date.parse(result.observedAt)<start ||
          Object.keys(before.seal).some(k=>before.seal[k]!==result[k])) return finish('evidence');
      const differences = result.items.filter(i=>i.status!=='PASS').map(i=>describe(i,samples));
      const verified = result.items.filter(i=>i.status==='PASS').map(i=>describe(i,samples));
      const audit = {round,...before.seal,observedAt:result.observedAt,counts:result.counts,
        passed:verified.map(item=>item.id),verified,differences};
      history.push(audit);
      if (artifacts.has(audit.artifactHash)) return finish('no_progress');
      artifacts.add(audit.artifactHash);
      if (result.status==='PASS') return finish('verified');
      // A missing self-test can be repaired alongside a real observation.
      // Missing reviewer evidence is not something the maker may invent.
      if (differences.some(d => d.probe.status==='missing' || !d.repair)) return finish('evidence');
      const issues = differences.map(d=>d.id+':'+d.reason);
      const set = digest([...issues].sort());
      const previous = history.at(-2);
      const again = issues.some(key => seen.has(key));
      const returned = previous && issues.some(key => seen.has(key) &&
        !previous.differences.some(d => d.id+':'+d.reason===key));
      const regressed = previous?.passed.some(id=>!audit.passed.includes(id));
      if (issueSets.has(set) || returned || regressed || (again && previous && audit.counts.pass <= previous.counts.pass)) {
        return finish('no_progress');
      }
      issueSets.add(set);
      for (const key of issues) seen.add(key);
      if (round===maxRepairs) return finish('repair_limit');
      feedback = {round,artifactHash:result.artifactHash,differences};
    }
  } catch (e) { return finish(e===timeout?'timeout':'adapter_error'); }
  return finish('repair_limit');
}

