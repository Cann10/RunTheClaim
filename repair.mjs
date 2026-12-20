import {readFileSync,writeFileSync} from 'node:fs';
import {worksheet,compare,repairMarkdown} from './repair-engine.mjs';
const usage='Usage: node repair.mjs repair-plan.json (--worksheet | pairs.json) [--out file.md]';
try{
  const [plan,source,flag,out,...tail]=process.argv.slice(2);
  if(plan==='--help'&&!source)console.log(usage);
  else{
    if(!plan||!source||tail.length||(flag&&flag!=='--out')||!!flag!==!!out)throw new Error(usage);
    const read=p=>JSON.parse(readFileSync(p,'utf8'));
    const content=source==='--worksheet'?worksheet(read(plan)):repairMarkdown(compare(read(plan),read(source)));
    if(out)writeFileSync(out,content,{flag:'wx'});else process.stdout.write(content);
  }
}catch(e){console.error('RunTheClaim: '+e.message);process.exitCode=2;}

