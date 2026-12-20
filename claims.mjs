// Read-only comparison and an opt-in recorder for reviewer-owned JS checks.
// The CLI's --claims path only calls verify(), never record().
import {createHash, randomUUID} from 'node:crypto';
import {readFileSync, realpathSync, statSync} from 'node:fs';
import {dirname, isAbsolute, join, relative} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {id, iso, clean, must, decide, unsupportedNode} from './engine.mjs';
import {digest, required} from './review-policy.mjs';

const source = 'feature-evidence/check-v1';
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const exact = (value, keys) => object(value) && required(value, keys) && keys.every(k => Object.hasOwn(value, k));
const scalar = x => (x === null || typeof x === 'boolean' || Number.isFinite(x) ||
  (typeof x === 'string' && x.length <= 200 && !/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(x)));
const validRef = ref => typeof ref === 'string' && ref.length <= 200 &&
  ref.split('/').every(part => /^[a-z0-9_][a-z0-9_.-]*$/i.test(part));
const hash = data => createHash('sha256').update(data).digest('hex');
function local(root, ref) {
  must(validRef(ref), 'Use relative names under the claim folder.');
  const file = realpathSync(join(root, ref));
  const path = relative(root, file);
  must(!isAbsolute(path) && !/^(\.\.([/\\]|$))/.test(path) && statSync(file).isFile(),
    'Expected a local file inside the claim folder.');
  return file;
}
function jsonFile(file) {
  const info = statSync(file);
  must(info.isFile() && info.size <= 1024 * 1024, 'Expected a JSON file up to 1 MiB.');
  return JSON.parse(readFileSync(file,'utf8'));
}
function fileHash(file) {
  must(statSync(file).size <= 64 * 1024 * 1024, 'Use a standalone artifact up to 64 MiB.');
  return hash(readFileSync(file));
}

export function scope(manifest) {
  const input = realpathSync(manifest);
  const root = dirname(input);
  const plan = jsonFile(input);
  must(exact(plan, ['schema','artifact','checks','evidence','claims']) && plan.schema === 1 &&
    [plan.artifact,plan.checks,plan.evidence].every(validRef) &&
    new Set([plan.artifact,plan.checks,plan.evidence]).size === 3 &&
    Array.isArray(plan.claims) && plan.claims.length > 0 && plan.claims.length <= 100 &&
    plan.claims.every(c => exact(c,['id','claim','input','expect']) && id(c.id) && clean(c.claim) &&
      scalar(c.input) && scalar(c.expect)) &&
    new Set(plan.claims.map(c => c.id)).size === plan.claims.length,
    'Invalid claims.json. Use distinct claim IDs and reviewer-approved expectations.');
  const checks = local(root,plan.checks);
  return {plan,root,input,checks,seal:{policyHash:digest(plan),checksHash:fileHash(checks)}};
}
function attachArtifact(base) {
  const {plan,root,input,checks,seal:policy} = base;
  const artifact = local(root,plan.artifact);
  must(artifact !== checks && checks !== input && artifact !== input, 'Use separate local files.');
  const seal = {...policy,artifactHash:fileHash(artifact)};
  return {plan, root, artifact, checks, seal};
}
export function snapshot(manifest) { return attachArtifact(scope(manifest)); }

const errorKinds = ['TypeError','RangeError','SyntaxError','ReferenceError','AssertionError','ModuleNotFound','Error'];

// One priority order for actual claim verification and saved explanations.
export const runnerCauses = Object.freeze(['runner_timeout','runner_permission','runner_unavailable','runner_protocol']);
export const blockedReasons = Object.freeze(['missing_artifact','missing_report','untrusted_source','invalid_evidence','stale_evidence']);

export function observationReason(test,probe,different) {
  if (probe.status==='missing' && runnerCauses.includes(probe.cause)) return probe.cause;
  if (probe.status==='error' || test.status==='error') return 'execution_error';
  if (test.status==='fail') return 'test_failed';
  if (probe.status==='observed' && different) return 'behavior_mismatch';
  if (test.status==='pass' && test.assertions===0) return 'zero_tracked_assertions';
  if (probe.status==='missing' && probe.cause==='missing_export') return 'missing_export';
  if (test.status!=='pass') return 'missing_test';
  if (probe.status!=='observed') return 'missing_probe';
  return 'matched';
}

function runnerCause(error) {
  const code = error?.code;
  if (['ERR_ACCESS_DENIED','EPERM','EACCES'].includes(code)) return 'runner_permission';
  if (['ETIMEDOUT','ERR_SCRIPT_EXECUTION_TIMEOUT'].includes(code)) return 'runner_timeout';
  if (['ERR_MODULE_NOT_FOUND','MODULE_NOT_FOUND','EIO','EMFILE','ENFILE','ENOSPC','ERR_WORKER_OUT_OF_MEMORY'].includes(code))
    return 'runner_unavailable';
  return null;
}
function errorKind(error) {
  if (['ERR_MODULE_NOT_FOUND','MODULE_NOT_FOUND'].includes(error?.code)) return 'ModuleNotFound';
  const name = error?.name;
  return errorKinds.includes(name) ? name : 'Error';
}
async function checkRow(claim, entry) {
  let assertions = 0, mismatch = false;
  let test = {status:'missing',assertions:0};
  if (typeof entry?.test === 'function') {
    try {
      const tracked = Object.freeze({equal(actual, expected) {
        assertions++;
        if (actual !== expected) mismatch = true;
      }});
      await entry.test(tracked,claim.input);
      test = {status:mismatch?'fail':'pass',assertions};
    } catch (error) {
      const cause = runnerCause(error);
      // If the trusted environment could not run the check, do not guess that
      // the application failed or retry the same privileged operation.
      if (cause) return {id:claim.id,test:{status:'skipped',assertions:0},probe:{status:'missing',cause}};
      test = {status:'error',assertions,error:errorKind(error)};
    }
  }
  // Only the generated checker distinguishes a missing export. No name or
  // raw error text is added to the report. A called function may still throw.
  let probe = entry?.missingExport===true && typeof entry.probe!=='function'
    ? {status:'missing',cause:'missing_export'} : {status:'missing'};
  if (typeof entry?.probe === 'function') {
    try {
      const value = await entry.probe(claim.input);
      if (scalar(value)) probe = {status:'observed', value};
    } catch (error) {
      const cause = runnerCause(error);
      probe = cause ? {status:'missing',cause} : {
        status:'error',error:errorKind(error),
        ...(entry.probeOrigin==='application_call' ? {origin:'application_call'} : {}),
      };
    }
  }
  return {id:claim.id, test, probe};
}

// Call this only from a separately trusted script. The artifact selection is
// supplied in that script; a changed manifest cannot substitute a new import.
export async function record(checksURL, artifactRef, setup) {
  const upgrade = unsupportedNode(process.versions.node,true);
  if (upgrade) throw new Error(upgrade);
  const checks = realpathSync(fileURLToPath(checksURL));
  const manifest = join(dirname(checks),'claims.json');
  const {seal, plan, artifact, checks: pinned} = snapshot(manifest);
  must(checks === pinned && artifactRef === './'+plan.artifact, 'Checker or artifact mismatch.');
  const challenge = process.env.FE_CLAIM_CHALLENGE || randomUUID();
  const entryURL = pathToFileURL(artifact);
  entryURL.searchParams.set('run',randomUUID()); // prevent entry-module reuse by a long-lived caller
  const subject = await import(entryURL.href);
  const entries = await setup(subject);
  must(object(entries) && Object.keys(entries).every(k => plan.claims.some(c => c.id === k)),
    'Check IDs must match the approved scope.');
  const records = [];
  for (const claim of plan.claims) {
    const entry = Object.hasOwn(entries,claim.id) ? entries[claim.id] : undefined;
    records.push(await checkRow(claim,entry));
  }
  must(digest(seal) === digest(snapshot(manifest).seal),'Inputs changed during the run.');
  const report = {schema:1,source,challenge,observedAt:new Date().toISOString(),...seal,records};
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
}

function validRow(row) {
  if (!exact(row,['id','test','probe']) || !id(row.id)) return false;
  const {test,probe} = row;
  if (!Number.isSafeInteger(test?.assertions) || test.assertions < 0) return false;
  const validTest = test.status === 'error' ?
    exact(test,['status','assertions','error']) && errorKinds.includes(test.error) :
    exact(test,['status','assertions']) && ['pass','fail','missing','skipped'].includes(test.status) &&
    (!['missing','skipped'].includes(test.status) || test.assertions === 0);
  const validProbe = (probe?.status === 'observed' && exact(probe,['status','value']) && scalar(probe.value)) ||
    (probe?.status === 'error' && errorKinds.includes(probe.error) && (
      exact(probe,['status','error']) ||
      (exact(probe,['status','error','origin']) && probe.origin==='application_call') ||
      (exact(probe,['status','error','origin','exitCode']) && probe.origin==='application_process' && probe.exitCode===1)
    )) ||
    (probe?.status === 'missing' && (exact(probe,['status']) ||
      (exact(probe,['status','cause']) && ['missing_export',...runnerCauses].includes(probe.cause))));
  return validTest && validProbe;
}

function assess(claim, row, blocked) {
  const {test,probe} = row ?? {test:{status:'missing', assertions:0},probe:{status:'missing'}};
  const reason = blocked || observationReason(test,probe,probe.value!==claim.expect);
  const review = ['execution_error','test_failed','behavior_mismatch','zero_tracked_assertions'].includes(reason);
  const signal = review ? 'fail' : reason === 'matched' ? 'pass' : 'skip';
  const decision = decide([signal]);
  return {id:claim.id,status:decision.status==='FAIL'?'REVIEW':decision.status,reason,
    input:claim.input,expected:claim.expect,test,probe};
}

// A supplied report is never proof of its author. The loop additionally
// requires the challenge issued to its own trusted checker for this attempt.
export function verify(manifest, supplied, challenge) {
  const base=scope(manifest);
  const {plan,root}=base;
  let seal, blocked='';
  try { ({seal}=attachArtifact(base)); }
  catch (e) {
    if (e.code!=='ENOENT') throw e;
    blocked='missing_artifact';
    seal={...base.seal,artifactHash:null};
  }
  let report = supplied;
  if (!blocked && arguments.length === 1) {
    try { report = jsonFile(local(root,plan.evidence)); }
    catch (e) { if (e.code !== 'ENOENT') throw new Error('Unreadable or invalid local evidence.'); }
  }
  if (blocked) report=null;
  else if (!report) blocked = 'missing_report';
  else if (report.source !== source) blocked = 'untrusted_source';
  else if (!exact(report,['schema','source','challenge','observedAt','artifactHash','checksHash','policyHash','records']) ||
           report.schema !== 1 || !id(report.challenge) || !iso(report.observedAt) ||
           Date.parse(report.observedAt) > Date.now() ||
           (challenge !== undefined && report.challenge !== challenge) ||
           !Array.isArray(report.records) || report.records.length > plan.claims.length ||
           !report.records.every(r => validRow(r) && plan.claims.some(c => c.id === r.id)) ||
           new Set(report.records.map(r=>r.id)).size !== report.records.length) blocked = 'invalid_evidence';
  else if (Object.keys(seal).some(k => seal[k] !== report[k])) blocked = 'stale_evidence';
  else if (!report.records.length) blocked = 'missing_report';
  const records = blocked ? [] : report.records;
  const items = plan.claims.map(c => assess(c,records.find(r=>r.id===c.id),blocked));
  const count = kind => items.filter(item => item.status===kind).length;
  const counts = {pass:count('PASS'),review:count('REVIEW'),unverified:count('UNVERIFIED')};
  return {status:counts.pass === items.length ? 'PASS':'HOLD',counts,...seal,
    observedAt: blocked?null:report.observedAt,items};
}

const labels = {
  execution_error:['実行時の例外（アプリ側かは未確認）','exception during verification (application origin unverified)'],
  runner_timeout:['検証が時間切れ。アプリ側の不具合とは判定しません。','The check timed out; the application outcome is unknown.'],
  runner_permission:['検証に必要な権限が不足。アプリ側の不具合とは判定しません。','The check lacked permission; the application outcome is unknown.'],
  runner_unavailable:['検証を完了できませんでした。アプリ側の不具合とは判定しません。','The check could not complete; the application outcome is unknown.'],
  runner_protocol:['終了結果を判定できませんでした。アプリ側の不具合とは判定しません。','The process result was inconclusive; the application outcome is unknown.'],
  test_failed:['自己テスト失敗','self-test failed'],
  behavior_mismatch:['動作の実測が期待値と異なる','behavior differs from expectation'],
  zero_tracked_assertions:['追跡できた比較が0件','no tracked assertions'],
  missing_test:['自己テストの記録なし','self-test missing or skipped'],
  missing_probe:['動作の記録なし','no behavior check'],
  missing_export:['指定した関数につなげません。関数名を確かめ、新しいフォルダで --export を指定してください。','No callable export connected. Check the export name and use --export in a new folder.'],
  missing_report:['記録なし','no run report'],
  missing_artifact:['候補ファイルなし','candidate file missing'],
  untrusted_source:['対象外の記録形式','unsupported source'],
  invalid_evidence:['記録が不正か矛盾している','invalid or conflicting evidence'],
  stale_evidence:['実装・検証コード・条件のいずれかが異なる','implementation, check or rule changed'],
};
export function format(result,en=false) {
  const {pass,review,unverified} = result.counts;
  const summary = en ? 'Final | '+(pass+review+unverified)+' claims: '+pass+' passed, '+review+' need review, '+unverified+' unverified'
    : '最終結果｜申告'+(pass+review+unverified)+'件：合格'+pass+'・要確認'+review+'・未確認'+unverified;
  const lines = [summary];
  if (result.items.length===1 && pass===1)
    lines.push(en?'This pass covers one example, not other inputs or the quality of the self-test.'
      :'合格は指定の1例のみ。ほかの入力や自己テストの質は未確認です。');
  for (const item of result.items.filter(i=>i.status!=='PASS')) {
    const label = en ? item.status : item.status==='REVIEW'?'要確認':'未確認';
    const observed = item.reason==='missing_test' && item.probe.status==='observed'
      ? (en?'Observed behavior matched; ':'動作は期待どおり。') : '';
    const runtime = item.reason==='execution_error' && item.probe.origin ?
      (en?'application runtime error: ':'アプリの実行時エラー：')+item.probe.error : null;
    lines.push(label+' '+item.id+' | '+observed+(runtime??labels[item.reason][en?1:0]));
  }
  return lines.join('\n');
}

