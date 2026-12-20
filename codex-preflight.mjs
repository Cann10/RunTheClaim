import {closeSync,constants,fstatSync,lstatSync,openSync,readSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

// Only these fixed files in the distribution are inspected. No program,
// configuration, home directory, auth store, CLI or network is consulted.
const bundled = [
  ['claim-loop.mjs', 6941, '7de7b4b2db928a44877f82195a6ef6dfade6ebe92252381143f178262e7383a3'],
  ['demo/runtime/broken/checks.mjs', 3571, 'ae943a499b094bed60351effc5a1b0640224842ff4878b16dbfe7ab99ce080b8'],
  ['demo/runtime/broken/claims.json', 441, '10b28185dcbd02aeee6c1f42f47aa98cad082cf6ff1e808eb46be605eaf0415d'],
  ['demo/runtime/broken/labels.mjs', 402, '62e83e513082a56c2a2ddfa1995c21cd2b5d84cf1a71f0c5356e579c6f865d93'],
  ['demo/runtime/fixed/checks.mjs', 3571, 'ae943a499b094bed60351effc5a1b0640224842ff4878b16dbfe7ab99ce080b8'],
  ['demo/runtime/fixed/claims.json', 441, '10b28185dcbd02aeee6c1f42f47aa98cad082cf6ff1e808eb46be605eaf0415d'],
  ['demo/runtime/fixed/labels.mjs', 215, 'e481b12f02608b0572cc3c2a71b3ff03b7ec2737ae64f8fda38f838713f74e9a'],
  ['demo/runtime/protocol.mjs', 1714, 'd242a718cba5a40e2b5ce0d5e120fa58fcb81f748fd39eab6cabd7f7c9bbd52d'],
  ['demo/runtime/replay.mjs', 4289, '58d65835d2daeb0773dba9ed0405cf1d72865b3560d439a03690a4f7deb4a45c'],
  ['docs/runtime-report.html', 6263, '6af1199a43b3402104b3cd501823b6c2ebb9403bcc250eb5ee6cd6c8ea42fc8b'],
  ['report.mjs', 12531, '0ca05db633491c74668bc01a504a5db0f2401d45321a7ebc47e272897b5a813e'],
];
function matches([leaf,size,expected]) {
  try {
    const parts=leaf.split('/');
    for(let i=1;i<parts.length;i++){
      if(!lstatSync(new URL('./'+parts.slice(0,i).join('/'),import.meta.url)).isDirectory())return false;
    }
    const path=fileURLToPath(new URL('./'+leaf,import.meta.url));
    const before=lstatSync(path);
    if(!before.isFile()||before.nlink!==1||before.size!==size)return false;
    const fd=openSync(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0)|(constants.O_NONBLOCK??0));
    try {
      const info=fstatSync(fd);
      if(!info.isFile()||info.nlink!==1||info.size!==size||info.dev!==before.dev||info.ino!==before.ino)return false;
      const bytes=Buffer.alloc(size+1);
      let offset=0;
      while(offset<bytes.length){
        const n=readSync(fd,bytes,offset,bytes.length-offset,null);
        if(!n)break;
        offset+=n;
      }
      return offset===size&&createHash('sha256').update(bytes.subarray(0,size)).digest('hex')===expected;
    } finally { closeSync(fd); }
  } catch { return false; }
}

export function inspectCodexPreview() {
  const matched=bundled.filter(matches).length;
  const host=process.platform==='darwin'?'macos_pilot_scope':'outside_macos_pilot_scope';
  const status=matched===bundled.length?'MATCH':'MISMATCH';
  return {
    schema:1, kind:'runtheclaim.codex-preflight', scope:'offline_only',
    bundledEvidence:{status,matched,expected:bundled.length},
    officialCodex:{status:'UNVERIFIED',host,cli:'NOT_CHECKED',login:'NOT_CHECKED',model:'NOT_RUN'},
    nextStep:status==='MISMATCH'?'use_fresh_private_package':
      host==='macos_pilot_scope'?'verify_dedicated_sign_in_and_allowance_separately':'separate_macos_pilot_required',
  };
}

export function formatCodexPreview(result,en=false) {
  const {status,matched,expected}=result.bundledEvidence;
  const fraction=matched+'/'+expected;
  const mac=result.officialCodex.host==='macos_pilot_scope';
  if(en)return [
    'Codex preflight (offline only)',
    'Bundled report and test files: '+fraction+' match the reference.',
    'Official Codex: UNVERIFIED. This command did not launch the vendor CLI, sign in or run a model.',
    status==='MISMATCH'?'Next: re-extract a trusted copy of this private package before running a demo.':
      mac?'Next: confirm dedicated sign-in and allowance separately before any synthetic live trial.':
          'Next: official integration testing is a separate macOS pilot; use the bundled offline demo here.',
  ].join('\n');
  return [
    'Codex事前チェック（オフライン）',
    '同梱の実行レポート・検査ファイル：'+fraction+' 件が配布時の内容と一致。',
    '公式Codex：未確認。このコマンドでは、公式CLIの起動・サインイン・モデル実行は行いません。',
    status==='MISMATCH'?'次に：この非公開パッケージの信頼できるコピーを展開し直してください。':
      mac?'次に：合成データで実接続を試す前に、専用サインインの完了と利用枠を別に確認してください。':
          '次に：実接続は別途macOSで試験します。この環境では付属のオフラインデモを試せます。',
  ].join('\n');
}
