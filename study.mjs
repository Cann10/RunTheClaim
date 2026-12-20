import {readFileSync,writeFileSync} from 'node:fs';
import {study,studyMarkdown} from './study-engine.mjs';
const usage='Usage: node study.mjs tasks.json trials.json [--out feature-review.md]';
try{
  const [plan,data,flag,out,...rest]=process.argv.slice(2);
  if(plan==='--help'&&!data)console.log(usage);
  else{
    if(!plan||!data||rest.length||(flag&&flag!=='--out')||!!flag!==!!out)throw new Error(usage);
    const read=f=>JSON.parse(readFileSync(f,'utf8'));
    const report=studyMarkdown(study(read(plan),read(data)));
    if(out)writeFileSync(out,report,{flag:'wx'});
    else process.stdout.write(report);
  }
}catch(e){console.error('RunTheClaim: '+e.message);process.exitCode=2;}
