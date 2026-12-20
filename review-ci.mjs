import {appendFileSync} from 'node:fs';

const technical={
  behavior:['User-facing regression','Repeat the named behavior on the exact build and device.'],
  spec:['Functional requirement','Repeat the declared rule and verify the expected result.'],
  ux:['Interaction or accessibility','Repeat the required interaction on the exact build and environment.'],
  save:['Saved data or upgrade','Repeat the required save, migration or recovery check using test data.'],
  performance:['Performance','Measure again on the required device using the declared method and threshold.']
};
const fixed={
  feature:['Feature usability','Review the blocked task locally. Collect eligible adult observations or retest the point of friction.'],
  repair:['Before/after check','Repeat the same task on both verified builds and record the results in both orders.'],
  assumption:['Pending owner decision','Confirm the scope or exclusion with the release owner.'],
  input:['Evidence input','Check that the original report is readable and matches the frozen rule.'],
  scope:['Review scope','Fix the local policy, required targets or frozen scope before rerunning.']
};

function classified(group){
  if(group?.startsWith('Technical / ')){
    const key=group.slice('Technical / '.length);
    if(Object.hasOwn(technical,key))return technical[key];
  }
  if(group?.startsWith('Feature / '))return fixed.feature;
  if(group==='Repair'||group?.startsWith('Repair / '))return fixed.repair;
  if(group==='Assumption')return fixed.assumption;
  if(group==='Observation inputs'||group==='Technical')return fixed.input;
  return fixed.scope;
}

// Deliberately do not copy fields from a bundle to a repository-visible summary.
// Only status, allowlisted categories and a validated priority can affect output.
export function ciSummary(result,code){
  const headline='## RunTheClaim: ';
  const footer='\n\nInspect the detailed review in your trusted local environment. No participant or evidence details are included here.\n';
  if(code===2)return headline+'ERROR\n\nThe review could not run. Check the invocation and input file locally.\n';
  if(code===0)return headline+'READY FOR DECLARED SCOPE\n\nAll declared checks met their rules. A human still decides whether the scope is sufficient for this release.'+footer;
  if(result?.mode==='planning')return headline+'HOLD\n\n- No evidence evaluated: the exact candidate or required baseline is not verified.\n'+
    '- Next: restore matching build files. If identities change, start a new locked review before gathering evidence.'+footer;
  const first=result?.items?.find(i=>i.status==='FAIL'||i.status==='UNVERIFIED');
  const [title,action]=classified(first?.group);
  const priority=[1,2,3].includes(first?.priority)?' (P'+first.priority+')':'';
  const observed=first?.status==='FAIL';
  const scope=[fixed.scope[0],fixed.assumption[0]].includes(title);
  const finding=observed?'Observed failure or missed threshold.':scope?
    'Required scope is not established.':'Matching evidence is missing, incomplete or conflicting.';
  const next=observed||scope?action:'Collect or reconcile matching evidence on the exact build and environment.';
  return headline+'HOLD\n\n- First blocker: '+title+priority+'.\n- Finding: '+finding+'\n- Next: '+next+footer;
}
export function finishCI(result,code){
  const body=ciSummary(result,code);
  try{
    const destination=process.env.GITHUB_STEP_SUMMARY;
    if(destination)appendFileSync(destination,'\n'+body,{encoding:'utf8',mode:0o600});
    else process.stdout.write(body);
    process.exitCode=code;
  }catch{
    console.error('RunTheClaim: could not write the step summary.');
    process.exitCode=2;
  }
}
