// Compare only a manually transcribed, pinned public record. No app or OCR runs.
import {lstatSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verify} from './claims.mjs';

const root='./demo/stateink-pr22/';
const pins={
  scope:["./demo/stateink-pr22/claims.json", 1768, "ed048cbb4ac031ec56a8a36155641ca07de524c7f2e48e5d984b4983fa83aa57"],
  reference:["./demo/stateink-pr22/head-context.txt", 558, "56812b2a3b5f7e6a4038f2f2ba75574a7a8d9e571ba0b400ddc490a8050b90d2"],
  checks:["./demo/stateink-pr22/manual-provenance.txt", 650, "597f0f57d663f113f6f80a2130a56b17b73a6caa25e3a42181e551787a73ad96"],
  record:["./demo/stateink-pr22/run.json", 1629, "5913bbe39a8ecf76487d2ddd851b10b761b236a1100c69e1967dbae1cc8a5285"],
  provenance:["./demo/stateink-pr22/provenance.json", 4591, "08f6b950049fdd6fec49e2d259eb79936eb0b197679d8246d57048b192825714"],
  html:["./docs/stateink-pr22.html", 9200, "6b9a260cf4be246a5011466e4a5978e127ac93fc6fc0ac5b62f0be10c8457b49"],
};
const invalid='付属のStateInk公開記録が不足しているか、配布版と一致しません。信頼できるコピーから展開し直してください。';
function readPinned([name,length,sha]){
  const file=new URL(name,import.meta.url), info=lstatSync(file);
  if(!info.isFile()||info.size!==length)throw new Error(invalid);
  const bytes=readFileSync(file);
  if(bytes.length!==length||createHash('sha256').update(bytes).digest('hex')!==sha)throw new Error(invalid);
  return bytes;
}
export function replayStateInk(){
  try {
    if(!lstatSync(new URL(root,import.meta.url)).isDirectory())throw new Error(invalid);
    const accepted=Object.fromEntries(Object.entries(pins).map(([key,pin])=>[key,readPinned(pin)]));
    const result=verify(fileURLToPath(new URL(root+'claims.json',import.meta.url)),JSON.parse(accepted.record));
    const direction=result.items.find(item=>item.id==='arrow-direction');
    const manual=result.items.find(item=>item.id==='manual-fix-export');
    if(result.status!=='HOLD'||result.counts.pass!==5||result.counts.review!==1||result.counts.unverified!==1||
      direction?.reason!=='behavior_mismatch'||direction.probe.value!==1||direction.expected!==3||
      manual?.status!=='UNVERIFIED'||manual.probe.status!=='missing')throw new Error(invalid);
    const source=JSON.parse(accepted.provenance);
    return {data:{schema:1,example:'stateink_pr22_public_record',origin:'manual_public_record_transcription',
      stateInkExecuted:false,ocrExecuted:false,githubContacted:false,historicalCheckoutVerified:false,
      prHead:source.pr_head_sha,referenceBase:source.base_reference_sha,mainIntegration:source.main_integration_sha,
      historicalWorkflow:source.published_summary.workflow.conclusion.toLowerCase(),verdict:result.status,scope:'additional_acceptance_criteria',counts:result.counts,
      direction:{recorded:direction.probe.value,expected:direction.expected,status:direction.status,historicalTest:'XFAIL'},
      manualExport:{status:manual.status,reason:'no_published_confirmation_replayed'},
      items:result.items.map(({id,status,reason})=>({id,status,reason})),
    },html:accepted.html};
  } catch { throw new Error(invalid); }
}

export function stateInkReplayText(x,en=false){
  return (en?[
    'StateInk PR #22 | Manual public-record replay only; no StateInk or OCR was run.',
    'Historical CI: Success. Additional acceptance scope: HOLD (exit 1).',
    'Recorded matches: '+x.counts.pass+'; needs review: '+x.counts.review+'; unverified: '+x.counts.unverified+'.',
    'Correct arrow directions in the record: '+x.direction.recorded+'/'+x.direction.expected+' (known XFAIL). The output after manual correction was not verified.',
    'No project execution, live GitHub check, or merge approval.',
  ]:[
    'StateInk PR #22｜手で転記した公開記録の照合。StateInk・OCRは未実行。',
    '当時のCIは成功。向きまで含む追加の受入案は保留（HOLD／終了1）。',
    '記録上の合格'+x.counts.pass+'・要確認'+x.counts.review+'・未確認'+x.counts.unverified+'。',
    '記録では向き'+x.direction.recorded+'/'+x.direction.expected+'（既知のXFAIL）。手動で直した後、正しい向きで出力されるかは未確認。',
    '元の試験の再実行・GitHub連携・マージ判断ではありません。',
  ]).join('\n');
}
