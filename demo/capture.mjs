// Create a relocatable snapshot of this fixture's real Playwright run.
// No paths, logs, screenshots, error stacks or attachments leave the run directory.
import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {build,browser,rules,protocols} from './model.mjs';
import {compile,lockName} from '../review-policy.mjs';
import {playwright,evaluate} from '../engine.mjs';
const output='demo-output/offline-example';
mkdirSync(output,{recursive:true});
const save=(name,data)=>writeFileSync(join(output,name),JSON.stringify(data,null,2)+'\n');
const raw=JSON.parse(readFileSync('demo-output/playwright.json','utf8'));
const {config,stats,suites,errors}=raw;
const src=config.metadata.releaseEvidence;
assert.deepEqual(src,{build,environment:browser,source:'playwright',project:'chromium',protocols});
assert.equal(errors.length,0);
const trimmed={
  config:{metadata:{releaseEvidence:src},projects:config.projects.map(({id,name})=>({id,name})),version:config.version},
  stats,errors,
  suites:suites.map(({specs})=>({specs:specs.map(({title,file,line,tests})=>({title,file,line,
    tests:tests.map(({projectId,projectName,expectedStatus,status,results})=>({projectId,projectName,expectedStatus,status,
      results:results.map(({retry,startTime,duration,status,errors})=>({retry,startTime,duration,status,
        errors:errors.map(()=>({message:'See the intentional keyboard failure in notebook.spec.mjs.'}))}))}))}))}))
};
const release='Notebook · offline Chromium replay';
const tech={schema:1,release,build,gates:rules};
const original=evaluate(tech,playwright(raw)),projected=evaluate(tech,playwright(trimmed));
assert.deepEqual(original,projected);
assert.equal(projected.gates.filter(g=>g.status==='PASS').length,2);
assert.equal(projected.gates.find(g=>g.id==='keyboard-preview').status,'FAIL');
const steps=[{id:'find-preview',action:'Locate the preview control.'},{id:'activate',action:'Activate the preview and check the confirmation.'}];
const study={schema:1,release,build,environment:browser,tasks:[{
  id:'preview',task:'Try the paper preview without leaving the notebook.',
  success:'Activate the preview and show that the status changed to Preview played.',steps
}]};
const bundle={schema:1,release,scope:'Packaged web fixture, captured Chromium run and two adult first-use cohorts. No real participants or physical devices.',
  notBefore:stats.startTime,targets:[build],artifacts:[{id:build.id,file:'fixture.html'}],
  technical:{owner:'QA',plan:'review-technical.json',playwright:['captured-browser.json'],manual:[]},
  studies:[{id:'desktop',owner:'Moderator',plan:'review-study.json',trials:'review-unverified.json'}],
  features:['18-24','60+'].map((age,i)=>({id:i?'preview-60-plus':'preview-18-24',required:true,study:'desktop',task:'preview',age,
    experience:'first-time',priority:2,owner:'Moderator',minObserved:4,minUnaidedRate:.75,minUnderstoodRate:.75,maxAbandonedRate:.25,
    repair:{mode:'not-in-scope',assumption:'no-change-claim'}})),
  assumptions:[{id:'no-change-claim',owner:'Release lead',state:'confirmed',text:'Single-build review. No evidence of an improvement is claimed.'}],
  opinions:[{author:'Unverified design idea',text:'Try a clearer label and observe whether first-time participants recognize the preview.'}]};
const inputs={'review-technical.json':tech,'review-study.json':study};
const {lock}=compile(bundle,name=>inputs[name]);
assert.deepEqual(lock.gates,protocols);
const trials={schema:1,trials:['synthetic','ai'].map((source,i)=>({id:'fiction-'+i,source,adult:false,consent:false,reference:'demo-'+i,
  task:'preview',age:i?'60+':'18-24',experience:'first-time',build,environment:browser,protocolHash:lock.tasks.desktop.preview,
  observedAt:stats.startTime,steps:steps.map(({id})=>({id,outcome:'unaided'})),comprehension:'understood'}))};
for(const [name,data] of Object.entries({...inputs,'review.bundle.json':bundle,'captured-browser.json':trimmed,
  'review-unverified.json':trials,[lockName]:lock}))save(name,data);
copyFileSync('demo/fixture.html',join(output,'fixture.html'));
assert.equal(createHash('sha256').update(readFileSync(join(output,'fixture.html'))).digest('hex'),build.sha256);
console.log('Prepared the private offline replay in '+output);
