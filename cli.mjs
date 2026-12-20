#!/usr/bin/env node
import {readFileSync,writeFileSync} from 'node:fs';
import {evaluate,markdown,normalized,playwright} from './engine.mjs';
const usage='Usage: node cli.mjs plan.json [--playwright report.json] [--evidence manual.json] [--out review.md]\nExit: 0 all gates PASS, 1 HOLD, 2 invalid input. Repeat evidence options as needed.';
try{
  const args=process.argv.slice(2);
  if(args.length===1&&args[0]==='--help')console.log(usage);
  else{
    const [planFile,...options]=args;
    if(!planFile||options.length%2)throw new Error(usage);
    const parse=p=>JSON.parse(readFileSync(p,'utf8'));
    const plan=parse(planFile),records=[];
    let output;
    for(let i=0;i<options.length;i+=2){
      const [flag,value]=options.slice(i,i+2);
      if(flag==='--playwright')records.push(...playwright(parse(value),value));
      else if(flag==='--evidence')records.push(...normalized(parse(value)));
      else if(flag==='--out'&&!output)output=value;
      else throw new Error('Unknown or repeated option: '+flag);
    }
    const report=evaluate(plan,records);
    const body=markdown(report);
    if(output)writeFileSync(output,body,{encoding:'utf8',flag:'wx'});
    else process.stdout.write(body);
    if(report.gateStatus==='HOLD')process.exitCode=1;
  }
}catch(e){console.error('Release Evidence: '+e.message);process.exitCode=2;}

