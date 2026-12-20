import {createHash} from 'node:crypto';
import {taskHash} from './review-engine.mjs';
import {gateHash} from './review-policy.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
const bytes={'candidate.bin':'controlled test build','before.bin':'controlled initial build'};
const hashFile=p=>hash(bytes[p]);
const build={id:'candidate',commit:'c'.repeat(40),sha256:hashFile('candidate.bin')};
const baseline={id:'old',commit:'a'.repeat(40),sha256:hashFile('before.bin')};
const env={kind:'physical',platform:'iOS',osVersion:'18.5',device:'test model',runtime:'native'};
const task={id:'box',task:'Put two items into the box',success:'Two objects appear in one box',steps:[{id:'select',action:'Select two items'}]};
const spec={id:'launch',required:true,category:'behavior',priority:1,scenario:'Launch opens.',environment:env,sources:['manual']};
const pass={source:'observed',protocolHash:gateHash(spec,build),gate:'launch',kind:'manual',status:'pass',build,environment:env,observedAt:'2026-01-01T00:00:00Z',reviewer:'fixture reviewer',reference:'test.log'};
const files={
  'tech':{schema:1,release:'fixture',build,gates:[spec]},
  'manual':{schema:1,records:[pass]},
  'study':{schema:1,release:'fixture',build,environment:env,tasks:[task]},
  'trials':{schema:1,trials:[1,2,3].map(x=>({
    id:'r'+x,task:'box',source:'observed',adult:true,consent:true,comprehension:'understood',age:'25-39',experience:'first-time',protocolHash:taskHash(task),
    build,environment:env,observedAt:'2026-01-01T00:00:00Z',reference:'fixture-'+x,steps:[{id:'select',outcome:'unaided'}]
  }))},
  'repair':{schema:1,release:'fixture',before:baseline,after:build,environment:env,tasks:[task]},
  'pairs':{schema:1,pairs:[1,2,3,4].map(x=>{
    const common={source:'observed',adult:true,consent:true,comprehension:'understood',age:'25-39',experience:'first-time',protocolHash:taskHash(task),environment:env};
    const early='2026-01-01T00:00:00Z',late='2026-01-01T01:00:00Z';
    return {id:'p'+x,task:'box',order:x%2?'before-first':'after-first',
      before:{...common,reference:'before-'+x,build:baseline,observedAt:x%2?early:late,steps:[{id:'select',outcome:'help'}]},
      after:{...common,reference:'after-'+x,build,observedAt:x%2?late:early,steps:[{id:'select',outcome:'unaided'}]}};
  })}
};
const feature={id:'box-25-39',study:'s',task:'box',age:'25-39',experience:'first-time',priority:1,owner:'Study owner',
  required:true,minObserved:3,minUnderstoodRate:.67,minUnaidedRate:.67,maxAbandonedRate:.1,repair:{mode:'required',minPairs:4,minImprovedRate:.5,maxWorseRate:.25,plan:'repair',pairs:'pairs',beforeArtifact:'before.bin'}};
const bundle={schema:1,release:'fixture',scope:'One adult use case on a specified test device.',notBefore:'2025-12-31T00:00:00Z',targets:[build],artifacts:[{id:'candidate',file:'candidate.bin'}],
  technical:{owner:'QA owner',plan:'tech',playwright:[],manual:['manual']},
  assumptions:[],studies:[{id:'s',plan:'study',trials:'trials',owner:'Study owner'}],features:[feature]};

export {bundle,files,bytes,hashFile,hash,build,baseline,env,task,spec,pass,feature};
