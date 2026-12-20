// First-run scaffolding and a display-only reduction of a saved report.
import {mkdirSync, readFileSync, realpathSync, statSync, writeFileSync} from 'node:fs';
import {basename, dirname, join, resolve} from 'node:path';
import {clean, must} from './engine.mjs';
import {isCountSummary,savedClaimModel} from './saved-evidence.mjs';

const sample = s => typeof s==='string' && s.length<=200 &&
  !/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(s);
const json = v => JSON.stringify(v,null,2)+'\n';
export function initClaims(folder, custom, exportName='run') {
  // Single, explicit ESM export only. Never infer a file, property path or
  // command from the candidate. Keep the selected name in the checker hash.
  must(typeof exportName==='string' && /^[A-Za-z_$][A-Za-z0-9_$]{0,63}$/.test(exportName),
    'Use --export with one short ASCII function name, e.g. --export trimLabel.');
  const target=exportName==='run'?'subject.run':'subject['+JSON.stringify(exportName)+']';
  const [claim,input,expect] = custom??['Trim a label without changing its spelling.','  Mint  ','Mint'];
  must(clean(claim) && sample(input) && sample(expect),
    'Use a short claim and two short, non-secret example strings.');
  const requested=resolve(folder);
  const parent=dirname(requested);
  must(realpathSync(parent)===parent,'Choose a new folder under an existing, direct local path.');
  const dir=join(parent,basename(requested));
  mkdirSync(dir,{mode:0o700});
  const put=(name,body)=>writeFileSync(join(dir,name),body,{flag:'wx',mode:0o600});
  put('.gitignore','*\n');
  put('claims.json',json({schema:1,artifact:'candidate.mjs',checks:'checks.mjs',evidence:'run.json',
    claims:[{id:'first-check',claim,input,expect}]}));
  const runtime=new URL('./claims.mjs',import.meta.url).href;
  put('checks.mjs',[
    '// Run only after reviewing the candidate. No network or provider required.',
    '// This file points to the local source copy used to create this folder.',
    'import {record} from '+JSON.stringify(runtime)+';',
    "await record(import.meta.url, './candidate.mjs', subject => ({",
    "  'first-check': {",
    "    test: subject.selfTests?.['first-check'],",
    "    ...(typeof "+target+" === 'function' ? {",
    "      probe: input => "+target+"(input),",
    "      probeOrigin: \"application_call\",",
    "    } : {missingExport:true}),",
    "  },",
    '}));',
    '',
  ].join('\n'));
  put('START.md',[
    '# Your first local check / 最初の手元検証',
    '',
    'Node.js 22.13.0 or later in the 22.x line, or 24.0.0 or newer. Check with node --version.',
    'Node.js 22.13.0以降の22系、または24.0.0以上が必要です。node --version で確認してください。',
    '',
    'This folder is private. The setup did not run a test, create an app, or record evidence.',
    '試験結果はまだありません。実装も実行していません。最初のHOLDは正常です。',
    '',
    'From the source folder: node review.mjs --claims <this-folder>/claims.json',
    'For a check on your own code, put only your reviewed standalone module in candidate.mjs.',
    '確認する関数：'+exportName+'(input)。自己テスト：selfTests["first-check"]。',
    '指定した名前の関数がなければ未確認です。接続先を選び直すには新しいフォルダを作ります。',
    'The check calls '+exportName+'(input) and selfTests["first-check"]. No fallback to other exports.',
    'If this name is wrong, create a new folder with --export followed by the correct name.',
    'Review checks.mjs and the module first. Use synthetic values and no credentials.',
    '実行前に候補・検証コードを確認。隔離された、秘密のない環境でのみ実行してください。',
    'Only for a trusted sample in an isolated environment with no secrets, from this folder:',
    'node checks.mjs > run.json',
    'Use a new file only. This command executes the module with your current user permissions.',
    'Then run the same --claims command again. Leave the source CLI in place.',
    'The built-in no-argument case trims surrounding spaces; custom setup fixes your own strings.',
    '',
  ].join('\n'));
  return '準備のみ｜実行なし。確認する関数：'+exportName+'(input)。信頼済みの単体ファイルを candidate.mjs として置き、START.md を確認してください。';
}

export function readSavedResult(file) {
  let x;
  try {
    const stat=statSync(file);
    if (!stat.isFile() || stat.size>1024*1024) throw new Error();
    const source=readFileSync(file,'utf8').replace(/^\uFEFF/,'');
    x=JSON.parse(source);
    if(isCountSummary(x)){
      const seen=new Set(),colon=/\s*:/uy;
      for(const token of source.matchAll(/"(?:[^"\\]|\\[\s\S])*"/gu)){
        colon.lastIndex=token.index+token[0].length;
        if(!colon.test(source))continue;
        const key=JSON.parse(token[0]);
        if(seen.has(key))throw new Error();
        seen.add(key);
      }
    }
  } catch { throw new Error('Choose a readable saved result JSON up to 1 MiB.'); }
  return x;
}

export function readSummary(file) {
  return summarizeSaved(readSavedResult(file));
}

export function summarizeSaved(x) {
  return savedClaimModel(x).summary;
}

const notes={
  verified:['指定の確認範囲で合格しました。採用の判断は人が行います。','The saved result met its declared checks. A person still decides whether to accept it.'],
  permission:['必要な権限がありません。','A required permission is missing.'],
  evidence:['必要な証拠が揃っていません。','Required evidence is missing or does not match.'],
  adapter_error:['接続先が正常に終わりませんでした。','An adapter did not finish successfully.'],
  timeout:['時間上限に達しました。','The time limit was reached.'],
  scope_changed:['検証条件が変わりました。','The check scope changed.'],
  no_progress:['修正の進展を確認できませんでした。','The loop could not verify progress.'],
  repair_limit:['修正の上限に達しました。','The repair limit was reached.'],
  review:['要確認の項目があります。','Some checks need review.'],
};

export function summaryText(summary,en=false,saved=true) {
  const {pass,review,unverified}=summary.counts;
  const counts=en?pass+' passed, '+review+' need review, '+unverified+' unverified':
    '合格'+pass+'・要確認'+review+'・未確認'+unverified;
  const footer=saved
    ? (en?'Saved result only; no checks were rerun.':'保存済み結果の表示です。再検証はしていません。')
    : (en?'This run: '+summary.checks+' recorded checks and '+summary.repairs+' repair attempts.':
        '今回の有効な検証記録'+summary.checks+'回・修正試行'+summary.repairs+'回。');
  return [summary.status+' | '+counts, notes[summary.reason][en?1:0],footer].join('\n');
}

