#!/usr/bin/env node
import {closeSync,mkdirSync,openSync,lstatSync,readFileSync,readSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {basename,dirname,isAbsolute,join,relative} from 'node:path';
import {review,reviewMarkdown} from './review-engine.mjs';
import {unsupportedNode} from './engine.mjs';
import {finishCI} from './review-ci.mjs';
import {forms} from './review-forms.mjs';
import {checkBytes,compile,digest,lockName,taskHash,verdict} from './review-policy.mjs';

const readJson=file=>JSON.parse(readFileSync(file,'utf8'));
const json=x=>JSON.stringify(x,null,2)+'\n';
const binaryName = basename(process.argv[1]).replace(/\.(?:cmd|ps1)$/i,'');
const invocation = ['runtheclaim','feature-evidence'].includes(binaryName) ? binaryName : 'node review.mjs';
const usage=[
  'Usage: node review.mjs --demo [--en | --json | --audit new-file.json]  (run only the bundled example)',
  '       node review.mjs --quickstart [--en | --report new-file.html]  (bundled preview only; exit 0 does not mean PASS)',
  '       node review.mjs --demo-runtime [--en | --json | --audit new-file.json | --report new-file.html]',
  '       node review.mjs --demo-coverage [--en | --json | --report new-file.html]  (fixed CSV scope example; HOLD is expected)',
  '       node review.mjs --demo-proof [--hold-only] [--en | --json | --report new-file.html]  (run the same CSV; optionally check the missing condition)',
  '       node review.mjs --compare-stateink before.json after.json --transition ID --expect AFTER_FROM AFTER_TO [--en | --json | --report new-file.html]  (one saved StateInk transition; no execution)',
  '       node review.mjs --replay-stateink [--en | --json | --report new-file.html]  (public records only; no StateInk or OCR)',
  '       node review.mjs --demo-ai-scenarios  (list fixed local scenarios; no writes)',
  '       node review.mjs --demo-ai-loop [--case csv|locker] [--wait-ms N]  (fixed synthetic data; no model launch)',
  '       node review.mjs --demo-ai-maker inspect|submit RUN_DIR  (data-only local maker)',
  '       node review.mjs --demo-ai-verifier inspect|submit RUN_DIR  (independent local check)',
  '       node review.mjs --demo-ai-status RUN_DIR  (local read-only status)',
  '       node review.mjs --codex-pilot --confirm-plus-no-extra-usage  (optional synthetic-only Codex trial on Mac)',
  '       node review.mjs --claude-pilot --confirm-max-no-extra-usage  (optional synthetic-only Claude Code trial)',
  '       node review.mjs --verify-ai-evidence < .23-locker-proof.zip  (read-only archived proof replay; no model launch)',
  '       node review.mjs --codex-preflight [--en | --json]  (offline only, no provider calls)',
  '       node review.mjs --report saved-result.json new-file.html  (display only, no checks)',
  '       node review.mjs --claim-report saved-result.json new-file.html [--show-ids]  (local saved claims only)',
  '       node review.mjs --pr-summary saved-result.json [--en]  (copy text only; no posting)',
  '       node review.mjs --claims claims.json [--json | --en]  (compare only)',
  '       node review.mjs --init-claims new-private-folder [--export functionName] [--case claim input expected]',
  '       node review.mjs --summary saved-result.json [--json | --en]  (display only)',
  '       node review.mjs --connect trusted-config.json --allow-local-maker [--progress] [--json | --en] [--audit new.json]',
  '       node review.mjs bundle.json [--out new-review.md | --json | --ci]',
  '       node review.mjs --init new-private-folder',
  '       node review.mjs --prepare bundle.json',
  '       node review.mjs --forms bundle.json',
  '       node review.mjs --protocols study-plan.json',
  '       node review.mjs --template',
  '       node review.mjs --hash candidate-file',
  '       node review.mjs --version | --help',
  'For a path that starts with a dash, specify it explicitly with ./ or an absolute path.',
  'Node.js: 22.13.0 or later in the 22.x line, or 24.0.0 or newer.',
  'Exit: 0 scoped criteria met or helper succeeded · 1 HOLD · 2 unsupported Node.js or invalid invocation/file.',
].join('\n').replaceAll('node review.mjs',invocation);

function sha256(path){
  if(!statSync(path).isFile())throw new Error('Specify an actual artifact file.');
  const hash=createHash('sha256'),buffer=Buffer.alloc(1024*1024);
  const fd=openSync(path,'r');
  try{
    let bytes;
    while((bytes=readSync(fd,buffer,0,buffer.length,null)))hash.update(buffer.subarray(0,bytes));
  }finally{closeSync(fd);}
  return hash.digest('hex');
}
function localInputs(dir){
  const cache=new Map(),hashes=new Map();
  function inside(ref){
    if(typeof ref!=='string'||!ref||isAbsolute(ref)||ref.split(/[\\/]/).includes('..'))throw new Error('Inputs must stay inside the bundle directory.');
    const path=realpathSync(join(dir,ref)),rel=relative(dir,path);
    if(rel==='..'||rel.startsWith('../')||rel.startsWith('..\\')||isAbsolute(rel)||!statSync(path).isFile())throw new Error('Invalid file.');
    return path;
  }
  const read=ref=>{
    if(!cache.has(ref)){
      try{cache.set(ref,readJson(inside(ref)));}
      catch{throw new Error('Missing, invalid or out-of-bundle JSON: '+ref);}
    }
    return cache.get(ref);
  };
  const hashFile=ref=>{
    if(!hashes.has(ref)){
      try{hashes.set(ref,sha256(inside(ref)));}
      catch{throw new Error('Missing, invalid or out-of-bundle artifact: '+ref);}
    }
    return hashes.get(ref);
  };
  return {read,hashFile};
}
function init(folder){
  const load=file=>readJson(new URL('./demo/'+file,import.meta.url));
  const bundle=load('review.bundle.json'),tech=load('review-technical.json'),study=load('review-study.json');
  delete bundle.opinions;
  bundle.release=tech.release=study.release='Replace this release and these illustrative rules';
  bundle.scope='Replace with the user goal, device and intended adult audience.';
  bundle.notBefore=new Date().toISOString();
  bundle.technical.playwright=[];
  bundle.technical.manual=['manual.json'];
  bundle.studies[0].trials='trials.json';
  bundle.artifacts[0].file='candidate.bin';
  bundle.features=bundle.features.slice(0,1);
  tech.gates=tech.gates.filter(g=>g.id==='keyboard-preview').map(g=>({...g,sources:['manual']}));
  mkdirSync(folder,{mode:0o700});
  const files={'bundle.json':bundle,'review-technical.json':tech,'review-study.json':study,
    'manual.json':{schema:1,records:[]},'trials.json':{schema:1,trials:[]}};
  for(const [name,x] of Object.entries(files))writeFileSync(join(folder,name),json(x),{flag:'wx',mode:0o600});
  writeFileSync(join(folder,'.gitignore'),'*'+'\n',{flag:'wx'});
  console.log('New private starter. Replace the example rules, candidate.bin and identities. No evidence was created.');
  console.log('Then run: '+invocation+' --prepare "'+join(folder,'bundle.json')+'"');
}
const pathOperand=s=>typeof s==='string'&&s.length>0&&!s.startsWith('-');
const args=process.argv.slice(2);
const upgrade=unsupportedNode(process.versions.node,args.includes('--en'));
if (upgrade) {
  // Reject before opening a manifest, creating an audit or starting a child.
  console.error('RunTheClaim: '+upgrade);
  process.exitCode=2;
} else await main(args);

async function main(args) {
const ciRequested=pathOperand(args[0])&&args[1]==='--ci';
try{
  const [a,b,c,...rest]=args;
  if((rest.length&&a!=='--connect'&&a!=='--init-claims'&&a!=='--claim-report'&&a!=='--demo-proof'&&a!=='--compare-stateink'&&a!=='--demo-ai-loop')||(ciRequested&&args.length!==2))throw new Error(usage);
  const reportDemo=a==='--demo-runtime'&&b==='--report'&&args.length===3&&pathOperand(c);
  if(['--demo','--demo-runtime'].includes(a) && (args.length===1 || (args.length===2 && ['--en','--json'].includes(b)) ||
      (args.length===3 && b==='--audit' && pathOperand(c)) || reportDemo)) {
    const report=reportDemo?await import('./report.mjs'):null;
    if(report)report.newReportPath(c);
    if(b==='--audit') {
      try { lstatSync(c); throw new Error('Choose a new audit filename; existing files are not overwritten.'); }
      catch(error) { if(error.code!=='ENOENT')throw error; }
    }
    const {demo,summary}=a==='--demo-runtime' ? await import('./demo/runtime/replay.mjs') : await import('./demo/claims/replay.mjs');
    const result=await demo();
    if(b==='--audit')writeFileSync(c,json(result),{flag:'wx',mode:0o600});
    if(report)report.writeReport(c,result,true);
    process.stdout.write(b==='--json'?json(result):summary(result,b==='--en')+'\n');
    if(report)console.log('HTMLを保存しました。指定したファイルをブラウザーで開いてください。');
    process.exitCode=result.status==='PASS'?0:1;
  }
  else if(a==='--demo-coverage') {
    const save=args.length===3&&b==='--report'&&pathOperand(c);
    if(args.length!==1&&!(args.length===2&&['--en','--json'].includes(b))&&!save)throw new Error(usage);
    if(save){
      const {newReportPath}=await import('./report.mjs');
      newReportPath(c);
    }
    const {runCoverageDemo,coverageText,coverageHTML}=await import('./demo/runtime/coverage.mjs');
    const result=await runCoverageDemo();
    if(save)writeFileSync(c,coverageHTML(result),{flag:'wx',mode:0o600});
    process.stdout.write(b==='--json'?json(result):coverageText(result,b==='--en')+'\n');
    if(save)console.log('HTMLを保存しました。指定したファイルをブラウザーで開いてください。');
    process.exitCode=result.overall==='PASS'?0:1; // The frozen plan deliberately leaves a third claim untested.
  }
  else if(a==='--demo-proof') {
    const holdOnly=b==='--hold-only';
    const opts=args.slice(holdOnly?2:1);
    const [mode,path]=opts;
    const save=opts.length===2&&mode==='--report'&&pathOperand(path);
    if(opts.length!==0&&!(opts.length===1&&['--en','--json'].includes(mode))&&!save)throw new Error(usage);
    if(save){
      const {newReportPath}=await import('./report.mjs');
      newReportPath(path);
    }
    const {runCsvProof,proofText}=await import('./demo/runtime/proof.mjs');
    const result=await runCsvProof({holdOnly});
    if(save){
      const {proofHTML}=await import('./demo/runtime/proof-html.mjs');
      writeFileSync(path,proofHTML(result),{flag:'wx',mode:0o600});
    }
    process.stdout.write(mode==='--json'?json(result):proofText(result,mode==='--en')+'\n');
    if(save)console.log('HTMLを保存しました。開くだけでは試験は実行されません。');
    process.exitCode=result.overall==='PASS'?0:1;
  }
  else if(a==='--compare-stateink') {
    const [select,transition,expected,from,to,mode,path]=rest;
    const save=args.length===10&&mode==='--report'&&pathOperand(path);
    if(!pathOperand(b)||!pathOperand(c)||select!=='--transition'||!pathOperand(transition)||
        expected!=='--expect'||!pathOperand(from)||!pathOperand(to)||
        (args.length!==8&&!(args.length===9&&['--en','--json'].includes(mode))&&!save))throw new Error(usage);
    if(save){
      const {newReportPath}=await import('./report.mjs');
      newReportPath(path);
    }
    const {compareStateInk}=await import('./stateink-compare.mjs');
    const result=compareStateInk(b,c,{transition,from,to,en:mode==='--en'});
    if(mode==='--json')process.stdout.write(json(result));
    else{
      const {stateInkPairText,stateInkPairHTML}=await import('./stateink-pair-report.mjs');
      if(save){
        try{writeFileSync(path,stateInkPairHTML(result),{flag:'wx',mode:0o600});}
        catch{throw new Error('HTMLを保存できません。書き込みできるフォルダと新しい名前を選んでください。');}
      }
      console.log(stateInkPairText(result,mode==='--en'));
    }
    if(save)console.log('照合結果をHTMLに保存しました。開くだけでは比較しません。');
    process.exitCode=result.status==='PASS'?0:1;
  }
  else if(a==='--replay-stateink') {
    const save=args.length===3&&b==='--report'&&pathOperand(c);
    if(args.length!==1&&!(args.length===2&&['--en','--json'].includes(b))&&!save)throw new Error(usage);
    if(save){
      const {newReportPath}=await import('./report.mjs');
      newReportPath(c);
    }
    const {replayStateInk,stateInkReplayText}=await import('./stateink-replay.mjs');
    const {data,html}=replayStateInk();
    if(save)writeFileSync(c,html,{flag:'wx',mode:0o600});
    process.stdout.write(b==='--json'?json(data):stateInkReplayText(data,b==='--en')+'\n');
    if(save)console.log('公開記録の照合をHTMLに保存しました。StateInk・OCRは実行していません。');
    process.exitCode=1;
  }
  else if(a==='--quickstart') {
    const save=args.length===3&&b==='--report'&&pathOperand(c);
    if(args.length!==1&&!(args.length===2&&b==='--en')&&!save)throw new Error(usage);
    const {quickstart}=await import('./quickstart.mjs');
    console.log(quickstart({en:b==='--en',report:save?c:undefined}));
  }
  else if(a==='--demo-ai-scenarios') {
    if(args.length!==1)throw new Error(usage);
    const {scenarioCatalog}=await import('./demo/ai-roundtrip/scenarios.mjs');
    process.stdout.write(json({scenarios:scenarioCatalog(),modelLaunch:false}));
  }
  else if(a==='--demo-ai-loop') {
    const {run}=await import('./demo/ai-roundtrip/pilot.mjs');
    const {defaultScenario}=await import('./demo/ai-roundtrip/scenarios.mjs');
    const seen=new Set();
    let which=defaultScenario,wait=70000;
    for(let ix=1;ix<args.length;ix+=2){
      const [flag,value]=args.slice(ix,ix+2);
      if(seen.has(flag)||value===undefined)throw new Error(usage);
      seen.add(flag);
      if(flag==='--case'&&['csv','locker'].includes(value))which=value;
      else if(flag==='--wait-ms'&&/^[1-9][0-9]{1,5}$/.test(value))wait=Number(value);
      else throw new Error(usage);
    }
    const {log}=await run(wait,undefined,which);
    process.exitCode=log.status==='PASS'?0:1;
  }
  else if(a==='--demo-ai-maker'||a==='--demo-ai-verifier') {
    if(args.length!==3||!['inspect','submit'].includes(b)||!pathOperand(c))throw new Error(usage);
    const handler=a==='--demo-ai-maker'?(await import('./demo/ai-roundtrip/maker-entry.mjs')).handleMaker:
      (await import('./demo/ai-roundtrip/verify-entry.mjs')).handleVerifier;
    await handler([b,c]);
  }
  else if(a==='--demo-ai-status') {
    if(args.length!==2||!pathOperand(b))throw new Error(usage);
    const {showStatus}=await import('./demo/ai-roundtrip/status.mjs');
    const state=showStatus(b);
    process.stdout.write(json(state));
    process.exitCode=state.status==='PASS'?0:1;
  }
  else if(a==='--codex-pilot') {
    if(args.length>2 || (b!==undefined && b!=='--confirm-plus-no-extra-usage'))throw new Error(usage);
    const {codexPilot}=await import('./codex-pilot.mjs');
    const result=await codexPilot({confirmed:b==='--confirm-plus-no-extra-usage'});
    process.stdout.write(json(result));
    process.exitCode=result.status==='PASS'?0:1;
  }
  else if(a==='--claude-pilot') {
    if(args.length>2 || (b!==undefined && b!=='--confirm-max-no-extra-usage'))throw new Error(usage);
    const {pilot}=await import('./claude-pilot.mjs');
    const result=pilot({confirmed:b==='--confirm-max-no-extra-usage'});
    process.stdout.write(json(result));
    process.exitCode=result.status==='PASS'?0:1;
  }
  else if(a==='--verify-ai-evidence') {
    if(args.length!==1)throw new Error('Usage: '+invocation+' --verify-ai-evidence < archive.zip\nPass the ZIP on stdin, not as a filename or option. No input was read.');
    const {recheckFromStdin,proofExitCode,proofInputHint,proofJSON}=await import('./demo/ai-roundtrip/saved-proof.mjs');
    const result=await recheckFromStdin();
    process.stdout.write(proofJSON(result));
    const hint=proofInputHint(result,invocation);
    if(hint)console.error(hint);
    process.exitCode=proofExitCode(result);
  }
  else if(a==='--codex-preflight') {
    if(args.length!==1 && !(args.length===2 && ['--en','--json'].includes(b)))throw new Error(usage);
    const {inspectCodexPreview,formatCodexPreview}=await import('./codex-preflight.mjs');
    const result=inspectCodexPreview();
    process.stdout.write(b==='--json'?json(result):formatCodexPreview(result,b==='--en')+'\n');
    process.exitCode=result.bundledEvidence.status==='MATCH'?1:2;
  }
  else if(a==='--report' && args.length===3 && pathOperand(b) && pathOperand(c)){
    const {readSavedResult}=await import('./first-run.mjs');
    const {newReportPath,writeReport}=await import('./report.mjs');
    newReportPath(c);
    writeReport(c,readSavedResult(b));
    console.log('保存済みの記録をHTMLにしました。再検証はしていません。');
  }
  else if(a==='--claim-report' && pathOperand(b)&&pathOperand(c)&&
          (rest.length===0||(rest.length===1&&rest[0]==='--show-ids'))){
    const {readSavedResult}=await import('./first-run.mjs');
    const {newReportPath}=await import('./report.mjs');
    const {saveClaimReport}=await import('./claim-report.mjs');
    newReportPath(c);
    saveClaimReport(c,readSavedResult(b),rest.length===1);
    console.log('保存した判定をHTMLにしました。再検証も投稿もしていません。');
  }
  else if(a==='--pr-summary' && pathOperand(b)&&(args.length===2||(args.length===3&&c==='--en'))){
    const {readSavedResult}=await import('./first-run.mjs');
    const {printPrSummary}=await import('./claim-report.mjs');
    console.log(printPrSummary(readSavedResult(b),c==='--en'));
  }
  else if(a==='--claims' && pathOperand(b) &&
          (args.length===2 || (args.length===3 && ['--json','--en'].includes(c)))) {
    const {verify,format}=await import('./claims.mjs');
    const result=verify(b);
    process.stdout.write(c==='--json'?json(result):format(result,c==='--en')+'\n');
    process.exitCode=result.status==='PASS'?0:1;
  }
  else if(a==='--init-claims') {
    const named=c==='--export';
    const tail=args.slice(named?4:2);
    if(!pathOperand(b) || (named && !args[3]) ||
        (tail.length && !(tail.length===4 && tail[0]==='--case'))) throw new Error(usage);
    const {initClaims}=await import('./first-run.mjs');
    console.log(initClaims(b,tail.length?tail.slice(1):undefined,named?args[3]:undefined));
  }
  else if(a==='--summary' && pathOperand(b) &&
          (args.length===2 || (args.length===3&&['--json','--en'].includes(c)))) {
    const {readSummary,summaryText}=await import('./first-run.mjs');
    const display=readSummary(b);
    process.stdout.write(c==='--json'?json(display):summaryText(display,c==='--en')+'\n');
  }
  else if(a==='--connect' && pathOperand(b)) {
    const {connect}=await import('./stdio-maker.mjs');
    const {result,output}=await connect(b,args.slice(2));
    process.stdout.write(output);
    process.exitCode=result.status==='PASS'?0:1;
  }
  else if(a==='--help'&&!b)console.log(usage);
  else if(a==='--version'&&!b)console.log('RunTheClaim '+readJson(new URL('./package.json',import.meta.url)).version);
  else if(a==='--init'&&pathOperand(b)&&!c)init(b);
  else if(a==='--hash'&&pathOperand(b)&&!c)console.log(sha256(b));
  else if(a==='--template'&&!b)process.stdout.write(readFileSync(new URL('./demo/review.bundle.json',import.meta.url)));
  else if(a==='--protocols'&&pathOperand(b)&&!c)console.log(json(Object.fromEntries(readJson(b).tasks.map(t=>[t.id,taskHash(t)]))).trimEnd());
  else{
    const prepare=a==='--prepare'||a==='--forms';
    if(prepare?(!pathOperand(b)||c):(!pathOperand(a)||!((!b&&!c)||(['--json','--ci'].includes(b)&&!c)||(b==='--out'&&pathOperand(c)))))throw new Error(usage);
    const input=realpathSync(prepare?b:a),dir=dirname(input);
    const {read,hashFile}=localInputs(dir);
    let bundle;
    try{bundle=readJson(input);}catch{throw new Error('Unreadable or invalid bundle JSON.');}
    if(prepare){
      const plans=compile(bundle,read);
      checkBytes(bundle,plans,hashFile);
      if(a==='--forms'){
        if(digest(read(lockName))!==digest(plans.lock))throw new Error('The frozen scope does not match.');
        process.stdout.write(json(forms(bundle,plans)));
      }else{
        writeFileSync(join(dir,lockName),json(plans.lock),{flag:'wx',mode:0o600});
        console.log('Created '+lockName+'. Record these protocol hashes at collection time. No evidence was evaluated.');
      }
    }else{
      const result=review(bundle,read,hashFile);
      const code=result.status===verdict?0:result.status==='HOLD'?1:2;
      if(ciRequested)finishCI(result,code);
      else{
        const output=b==='--json'?json(result):reviewMarkdown(result);
        if(c)writeFileSync(c,output,{flag:'wx',mode:0o600});else process.stdout.write(output);
        process.exitCode=code;
      }
    }
  }
}catch(e){
  if(ciRequested)finishCI(null,2);
  else{console.error('RunTheClaim: '+e.message);process.exitCode=2;}
}
}
