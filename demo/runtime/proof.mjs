// The walkthrough compares four fixed views. The last view may use one new
// observation on the same fixed artifact; an author's words never add a row.
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {snapshot,verify} from '../../claims.mjs';
import {runCoverageDemo} from './coverage.mjs';
import {runtimeProof} from './replay.mjs';

const manifest=fileURLToPath(new URL('./fixed/proof-claims.json',import.meta.url));
const pins=Object.freeze({
  policyHash:'b7fc07f73c0505a03789f71428a9b358f0ecc375c3fa9a41f4c1a995c36d675c',
  checksHash:'5030070013c92a5414702297cdc92530137590b21e609e7de13799d4ec8ed983',
  artifactHash:runtimeProof.afterHash,
});
const protocolHash='d242a718cba5a40e2b5ce0d5e120fa58fcb81f748fd39eab6cabd7f7c9bbd52d';
const extraId='all-fields-blank';
const pending=reason=>({status:'UNVERIFIED',reason});
function checkBundle(){
  let fixed;
  try{
    fixed=snapshot(manifest);
    const protocol=readFileSync(new URL('./protocol.mjs',import.meta.url));
    if(Object.keys(pins).some(key=>pins[key]!==fixed.seal[key]) ||
        createHash('sha256').update(protocol).digest('hex')!==protocolHash)throw new Error();
  }catch{
    throw new Error('付属検証のファイルが不足または変更されています。元の配布物を展開し直してください。');
  }
}
function aggregate(items) {
  const counts={pass:0,review:0,unverified:0};
  for(const item of items)counts[item.status.toLowerCase()]++;
  return {overall:counts.pass===items.length?'PASS':'HOLD',counts};
}
async function extraCheck(){
  try{
    const {checkAllBlank}=await import('./fixed/proof-check.mjs');
    const challenge=randomUUID();
    const record=checkAllBlank();
    const result=verify(manifest,{schema:1,source:'feature-evidence/check-v1',challenge,
      observedAt:new Date().toISOString(),...pins,records:[record]},challenge);
    const item=result.items.find(row=>row.id===extraId);
    if(!result.observedAt || !item || item.status==='UNVERIFIED')return pending('no_extra_observation');
    if(item.probe.status==='observed')return {status:item.status,reason:item.reason,
      actual:item.probe.value,exitCode:0,assertions:item.test.assertions};
    if(item.probe.origin==='application_process')return {status:'REVIEW',reason:item.reason,
      error:item.probe.error,exitCode:item.probe.exitCode};
  }catch{
    // Launch or collection failure is not a passing observation.
  }
  return pending('no_extra_observation');
}

export async function runCsvProof({holdOnly=false}={}) {
  checkBundle(); // freeze the three-claim scope before any fixture process starts
  const older=await runCoverageDemo();
  const comparablePair=older.sameChecks && older.counts.after.pass===2 &&
    older.afterFixtureSha256===pins.artifactHash;
  const extra=holdOnly ? pending('not_requested') :
    comparablePair ? await extraCheck() : pending('prior_pair_not_confirmed');
  const cases=older.cases.map(item=>({id:item.id,expected:item.expected,before:item.before,
    retest:item.after,claimOnly:item.after,afterExtra:item.id===extraId?extra:item.after}));
  const stages=Object.fromEntries(['before','retest','claimOnly','afterExtra']
    .map(key=>[key,aggregate(cases.map(row=>row[key]))]));
  return {schema:1,example:'bundled_csv_add_missing_evidence',declared:3,repair:'scripted',
    participation:{authorStatement:'hypothetical_only',evidenceAddedByStatement:false,
      extraRequested:!holdOnly,extraAttempted:!holdOnly&&comparablePair,extraObserved:extra.exitCode!==undefined,
      priorPairRetained:comparablePair},samePairChecks:older.sameChecks,overall:stages.afterExtra.overall,
    evidence:{declaredScopeSha256:pins.policyHash,
      ...(older.sameChecks?{originalPolicySha256:older.checkedRuleSha256,
        originalChecksSha256:older.checksSha256,beforeFixtureSha256:older.beforeFixtureSha256,
        afterFixtureSha256:older.afterFixtureSha256}:{}),
      ...(extra.exitCode!==undefined?{extraCheckerSha256:pins.checksHash,
        extraFixtureSha256:pins.artifactHash}:{}),
    },stages,cases};
}

export function proofText(result,en=false){
  const {stages,cases,overall}=result;
  const third=cases[2].afterExtra;
  const count=key=>stages[key].counts.pass+'/3';
  const failure=cases[0].before.reason==='application_exception';
  if(en)return [
    'Bundled CSV only. Scripted repair; no external AI. Same 3 declared conditions.',
    'Before '+count('before')+(failure?' | mixed blanks raised TypeError (application exit 1).':'.'),
    'Retest '+count('retest')+' HOLD | all-blank evidence is still missing.',
    'Claim alone '+count('claimOnly')+' HOLD | a hypothetical “done” adds no observation.',
    'With the extra check: '+count('afterExtra')+' '+overall+(third.status==='PASS'
      ? ' | same fixed version, normal exit, expected 0, got 0.'
      : third.status==='REVIEW'?' | the extra execution needs review.':' | no verified extra observation.'),
    'Only the fixed scope is compared. The prior two observations are retained, not rerun in the extra step. No merge is implied.',
  ].join('\n');
  return [
    '付属CSVのみ｜申告は最初から同じ3条件。修正役は台本。外部AIなし。',
    '修正前：'+count('before')+' 合格'+(failure?'｜一部空欄で TypeError（アプリ終了1）。':'。'),
    '再試験：'+count('retest')+' 合格、全体は保留｜全件空欄はまだ未確認。',
    '申告だけ：'+count('claimOnly')+' 合格、全体は保留｜仮に「できた」と伝えても証拠は増えません。',
    '追加検査：'+count('afterExtra')+' 合格、全体 '+overall+(third.status==='PASS'
      ? '｜同じ修正版が正常終了。期待0件／実測0件。'
      : third.status==='REVIEW'?'｜追加の実行結果は要確認。':'｜追加の実測は確認できません。'),
    '合格は付属例の条件だけ。追加検査では先の2件の実測を再利用し、採用やマージはしません。',
  ].join('\n');
}
