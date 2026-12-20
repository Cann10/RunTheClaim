import {spawnSync} from 'node:child_process';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runLoop} from '../../claim-loop.mjs';
import {snapshot} from '../../claims.mjs';

const manifest = v=>fileURLToPath(new URL('./'+v+'/claims.json',import.meta.url));
const broken = manifest('broken');
const fixed = manifest('fixed');
const claims = Object.freeze(['blank-fields','normal-fields']);
const builds = new Map([[broken,'62e83e513082a56c2a2ddfa1995c21cd2b5d84cf1a71f0c5356e579c6f865d93'],[fixed,'e481b12f02608b0572cc3c2a71b3ff03b7ec2737ae64f8fda38f838713f74e9a']]);
const policyHash = '4f82498e24d1ba89861c5583f150a3b3b93c1df2493221965aafeb702669da39';
const checksHash = 'ae943a499b094bed60351effc5a1b0640224842ff4878b16dbfe7ab99ce080b8';

// Labels displayed in the detailed offline example are released only when
// a result matches this already-pinned benign case and both measured rounds.
export const runtimeProof=Object.freeze({
  tag:'scripted_repair_real_local_application_process', policyHash, checksHash,
  beforeHash:builds.get(broken), afterHash:builds.get(fixed),
});

function checker({manifest,challenge}) {
  if (!builds.has(manifest)) return {blocked:'permission'};
  const {seal,checks}=snapshot(manifest);
  if (seal.policyHash!==policyHash||seal.checksHash!==checksHash||seal.artifactHash!==builds.get(manifest))
    return {blocked:'evidence'};
  const result=spawnSync(process.execPath,[checks],{
    cwd:dirname(manifest),env:{FE_CLAIM_CHALLENGE:challenge},shell:false,
    stdio:['ignore','pipe','ignore'],timeout:4500,killSignal:'SIGKILL',maxBuffer:32*1024,encoding:'utf8',windowsHide:true,
  });
  if (result.error||result.signal||result.status!==0) return {blocked:'evidence'};
  try { return JSON.parse(result.stdout); }
  catch { return {blocked:'evidence'}; }
}
function maker({feedback}) {
  if (!feedback) return {manifest:broken,claimed:claims};
  if (feedback.differences.length!==1||feedback.differences[0].id!=='blank-fields' ||
      feedback.differences[0].reason!=='execution_error' ||
      feedback.differences[0].probe.origin!=='application_process')
    return {blocked:'evidence'};
  return {manifest:fixed,claimed:claims};
}
export async function demo() {
  const result=await runLoop({
    request:'Count normalized distinct CSV labels; blank fields should be skipped.',
    manifest:broken,makerId:'scripted-runtime-repair',maker,checker,maxRepairs:1,timeoutMs:6000,
    publicSamples:[2,3],
  });
  return {...result,demo:runtimeProof.tag};
}
export function summary(audit,en=false) {
  const first=audit.history[0], last=audit.history.at(-1);
  const defect=first?.differences.find(item=>item.probe.origin==='application_process');
  const repaired=last?.verified.find(item=>item.id===defect?.id);
  const lines=[];
  if (defect) lines.push(en?
    'Before | blank CSV fields raised '+defect.probe.error+' (application exit '+defect.probe.exitCode+').' :
    '修正前｜CSVに空欄 → '+defect.probe.error+'（アプリ終了コード'+defect.probe.exitCode+'）');
  if (audit.status==='PASS'&&repaired) lines.push(en?
    'After | same checks: '+last.counts.pass+'/2 passed. Blank fields: expected '+repaired.expected+', got '+repaired.probe.value+'.' :
    '修正後｜同じ独立チェックで'+last.counts.pass+'/2合格。空欄ケース：期待'+repaired.expected+'件、実測'+repaired.probe.value+'件。');
  if (audit.status!=='PASS') lines.push(en?
    'HOLD | Application evidence is incomplete or did not pass; no acceptance.' :
    'HOLD｜証拠が揃わないか、確認を通過しませんでした。採用は保留です。');
  const observed = audit.history.some(round=>round.verified.length ||
    round.differences.some(item=>item.probe.origin==='application_process'||item.probe.status==='observed'));
  lines.push(en ?
    (observed?'Bundled demo: scripted repair, real local application runs. Approval stays with you.' :
      'Bundled demo: scripted repair. No application run was verified.') :
    (observed?'付属デモ：修正役は台本。アプリは実際に実行しました。採用は人が判断します。' :
      '付属デモ：修正役は台本。検証できたアプリの実行記録はありません。'));
  return lines.join('\n');
}
