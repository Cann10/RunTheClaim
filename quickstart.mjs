// First-run preview: the only input is the exact, distributed sample.
import {createHash} from 'node:crypto';
import {closeSync,constants,fstatSync,lstatSync,openSync,readSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {verify} from './claims.mjs';
import {saveClaimReport} from './claim-report.mjs';
import {newReportPath} from './report.mjs';

const folder=fileURLToPath(new URL('./demo/claims/partial',import.meta.url));
const fixture=[
  ['checks.mjs',1187,'16d8dd68e9d2e7cab3515ccfa384ed1b65d5180c7d70927277a053c26cc67281'],
  ['claims.json',728,'a20de8a660cd7e0890dc9f9958767843a900b10cbd43c25414ac638e0434b822'],
  ['notes.mjs',1353,'c62174961de38b51711124a601993791782985091a2af98fd4ff114517518c38'],
  ['run.json',1525,'9b9bc1e8a445a3fbaec4e468ad10833c9d86551832d2175881b9660e0de2032c'],
];

function pinned([name,size,want]){
  const path=join(folder,name),before=lstatSync(path);
  if(!before.isFile()||before.nlink!==1||before.size!==size)return false;
  const fd=openSync(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0)|(constants.O_NONBLOCK??0));
  try {
    const after=fstatSync(fd);
    if(!after.isFile()||after.nlink!==1||after.size!==size||after.dev!==before.dev||after.ino!==before.ino)return false;
    const bytes=Buffer.alloc(size+1);
    let at=0;
    while(at<bytes.length) {
      const n=readSync(fd,bytes,at,bytes.length-at,null);
      if(n===0)break;
      at+=n;
    }
    return at===size&&createHash('sha256').update(bytes.subarray(0,size)).digest('hex')===want;
  } finally { closeSync(fd); }
}

function readPreview(en) {
  try {
    if(realpathSync(folder)!==folder||!fixture.every(pinned))throw new Error();
    const result=verify(join(folder,'claims.json')); // Verifies stored evidence; record() is never invoked.
    const clear=result.items.find(row=>row.id==='clear');
    const {pass,review,unverified}=result.counts;
    if(result.status!=='HOLD'||pass!==5||review!==0||unverified!==1||
        clear?.status!=='UNVERIFIED'||clear.reason!=='missing_test'||clear.test.status!=='missing'||clear.probe.status!=='missing')
      throw new Error();
    return result;
  } catch {
    throw new Error(en?'Cannot verify the bundled example. Re-extract a trusted copy of this private package.':
      '付属の見本を確認できません。信頼できる非公開ZIPを展開し直してください。');
  }
}

export function quickstart({en=false,report}={}) {
  if(report)newReportPath(report);
  const result=readPreview(en);
  if(report)saveClaimReport(report,result,false,true); // Natural labels for the pinned sample only.
  const {pass,review,unverified}=result.counts,n=pass+review+unverified;
  return (en?[
    'RunTheClaim | Preview displayed. No tests were rerun.',
    'Bundled notes example: '+n+' claims, '+pass+' passed, '+review+' need review, '+unverified+' unverified. Overall: HOLD.',
    'Clear All has no recorded self-test or independent observation.',
  ]:[
    'RunTheClaim｜見本を表示しました。アプリや検査は再実行していません。',
    '付属メモアプリ：申告'+n+'件、合格'+pass+'・要確認'+review+'・未確認'+unverified+'。全体は保留です。',
    '全削除は、自己テストも独立した動作確認も記録がありません。',
    ...(report?['HTMLを保存しました。ブラウザーで開いて確認できます。']:[]),
  ]).join('\n');
}
