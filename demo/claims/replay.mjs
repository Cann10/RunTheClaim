import {execFileSync} from 'node:child_process';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runLoop} from '../../claim-loop.mjs';
import {repairMaker,firstTryMaker} from './makers.mjs';
import {snapshot, format} from '../../claims.mjs';

const policyHash = 'b6aa743ce884a4f193c1376b02d9173d10945e1f2dde6900f6be261d935bf1a7';
const checksHash = '5f671efc1be46bb3cc6547e980c0fd608ebf99348f207a60b6538560cb977a99';
const builds = new Map([
  [fileURLToPath(new URL('./broken/claims.json',import.meta.url)), 'e1548c28a55ff8e06fb532431ae964b6b4154c4ad4184c1e6d70e47ee87aae52'],
  [fileURLToPath(new URL('./fixed/claims.json',import.meta.url)), 'c62174961de38b51711124a601993791782985091a2af98fd4ff114517518c38'],
]);
const [broken] = builds.keys();

// No path, command or program is taken from user text, JSON or shell input.
function checker({manifest,challenge}) {
  if (!builds.has(manifest)) return {blocked:'permission'};
  const {seal} = snapshot(manifest);
  if (seal.policyHash!==policyHash || seal.checksHash!==checksHash ||
      seal.artifactHash!==builds.get(manifest)) return {blocked:'evidence'};
  const folder = dirname(manifest);
  return JSON.parse(execFileSync(process.execPath,[join(folder,'checks.mjs')],{
    cwd:folder, encoding:'utf8', stdio:['ignore','pipe','pipe'], shell:false,
    timeout:5000, maxBuffer:1024*1024, env:{FE_CLAIM_CHALLENGE:challenge},
  }));
}

export async function demo({maker=repairMaker}={}) {
  const makerId = maker===repairMaker ? 'scripted-repair' : maker===firstTryMaker ? 'scripted-first-try' : 'custom';
  const audit = await runLoop({
    request:'Build a notes app with save, search, export, pin, clear and count.',
    manifest:broken,maker,makerId,checker,publicSamples:['mint','MINT','# mint',null,true,0,1,2],
  });
  return {...audit,demo:'scripted_roles_real_local_checks'};
}

export function summary(audit,en) {
  const lines = [], last = audit.history.at(-1);
  if (audit.status==='HOLD') lines.push('HOLD | '+audit.reason);
  if (last) lines.push(format({counts:last.counts,items:last.differences},en));
  const n = audit.repairs, k = audit.history.length;
  lines.push(en ? n+' repair'+(n===1?'':'s')+', '+k+' check'+(k===1?'':'s')+'. You decide whether to accept the result.'
    : '修正'+n+'回・検証'+k+'回。採用するかは人が判断します。');
  lines.push(en ? (k>0?'Demo: scripted roles, real local test runs.':'Demo: scripted roles, no verified test record.') :
    k>0 ? 'デモ：作成・検証役は台本。付属テストは実行しました。' : 'デモ：作成・検証役は台本。検証記録を取得できませんでした。');
  return lines.join('\n');
}

