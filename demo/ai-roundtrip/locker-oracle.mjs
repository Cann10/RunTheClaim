import {readFileSync} from 'node:fs';
import {digest,json,keys} from './oracle.mjs';
import {selectLocker} from './locker-app.mjs';

export const baseSha='2ca55f73b99492bb532bf79f6c61abdec2226ae9d6b6a0717b954f3dd48ce580';
export const oracleSha=()=>digest(readFileSync(new URL('./locker-oracle.mjs',import.meta.url)));
const appSha=()=>digest(readFileSync(new URL('./locker-app.mjs',import.meta.url)));
const types=Object.freeze({
  'locker.width':'length','locker.height':'length','locker.area':'area','locker.state':'state',
  'parcel.width':'length','parcel.height':'length',
  free:'state',held:'state',offline:'state',
});
const left=Object.freeze(['locker.width','locker.height','locker.area','locker.state']);
const rightWhileNumeric=Object.freeze(['parcel.width','parcel.height','locker.width','locker.height','locker.area']);
const operator=Object.freeze(['eq','gte','gt','lte','lt']);
const states=Object.freeze(['free','held','offline']);
const order=Object.freeze(['locker.id','locker.width','locker.height','locker.area']);
const directions=Object.freeze(['asc','desc']);
const grammar=Object.freeze({
  schema:1,
  form:'{"schema":1,"filter":[[left,operator,right],...],"orderBy":[[field,direction],...]}',
  left, numericRight:rightWhileNumeric, operators:operator, stateLiterals:states,
  orderFields:order, directions,
  filterBounds:[1,5], orderBounds:[0,3],
  notes:'State comparison only permits eq against a state literal. Numeric comparisons require the same unit. All filter clauses must be true. Sort by orderBy left to right. No orderBy leaves input order. locker.area = locker.width * locker.height. The first matching locker ID is returned, or null.',
});
function sample(id,width,height,values,expected){
  return Object.freeze({id,parcel:Object.freeze({width,height}),expected,lockers:Object.freeze(
    values.map(([id,width,height,state])=>Object.freeze({id,width,height,state})))});
}
const cases=Object.freeze([
  sample('upright-exact-fit',30,25,[['L-01',32,24,'free'],['L-05',30,25,'free'],['L-07',45,40,'free']],'L-05'),
  sample('unavailable-identical-fit',20,18,[['L-01',20,18,'held'],['L-02',21,18,'offline'],['L-09',24,20,'free']],'L-09'),
  sample('smallest-area-not-first',25,22,[['L-25',50,40,'free'],['L-20',25,30,'free'],['L-10',29,22,'free']],'L-10'),
  sample('equal-area-lexical-id',18,10,[['L-09',24,15,'free'],['L-02',20,18,'free'],['L-01',24,16,'free']],'L-02'),
  sample('no-upright-fit',21,30,[['L-10',30,21,'free'],['L-20',20,30,'free'],['L-60',30,30,'held']],null),
  sample('large-but-too-narrow',25,30,[['L-01',24,80,'free'],['L-12',26,32,'free']],'L-12'),
  sample('reordering-does-not-change-answer',25,22,[['L-10',29,22,'free'],['L-20',25,30,'free'],['L-25',50,40,'free']],'L-10'),
  sample('empty-inventory',19,17,[],null),
]);
export const policySha=digest(json({schema:1,cases,grammar,baseSha}));
export function recipe(x){
  if(!keys(x,['schema','filter','orderBy'])||x.schema!==1||
     !Array.isArray(x.filter)||x.filter.length<1||x.filter.length>5||
     !Array.isArray(x.orderBy)||x.orderBy.length>3)throw Error('invalid-recipe');
  for(const row of x.filter){
    if(!Array.isArray(row)||row.length!==3)throw Error('invalid-recipe');
    const [a,op,b]=row;
    if(!left.includes(a)||!operator.includes(op)||
       !(types[a]==='state'?op==='eq'&&states.includes(b):rightWhileNumeric.includes(b)&&types[a]===types[b]))throw Error('invalid-recipe');
  }
  if(new Set(x.filter.map(row=>json(row))).size!==x.filter.length)throw Error('invalid-recipe');
  for(const row of x.orderBy){
    if(!Array.isArray(row)||row.length!==2||!order.includes(row[0])||!directions.includes(row[1]))throw Error('invalid-recipe');
  }
  if(new Set(x.orderBy.map(([key])=>key)).size!==x.orderBy.length)throw Error('invalid-recipe');
  return {schema:1,filter:x.filter.map(row=>row.slice()),orderBy:x.orderBy.map(row=>row.slice())};
}
export function audit(candidate){
  if(appSha()!==baseSha)throw Error('baseline-pin');
  const plan=candidate?recipe(candidate):undefined;
  return cases.map(({id,parcel,lockers,expected})=>{
    try{
      const actual=selectLocker({parcel,lockers},plan);
      return {id,expected,actual,state:actual===expected?'PASS':'REVIEW'};
    }catch{return {id,expected,actual:null,state:'REVIEW',cause:'execution_error'};}
  });
}
export function visible(before){
  const {parcel,lockers,expected}=cases[0];
  return {
    task:'Fictional pickup desk: only consider free lockers that fit the parcel kept upright (door width AND height must each be at least the parcel value; exact fit is OK; no rotation). Choose the smallest door area, then the lexicographically smallest locker ID if areas tie. If nothing fits, return null. Write a selection rule, not source code or just an answer for the one example.',
    example:{input:{parcel,lockers},expected,observed:before[0]},
    recipe:grammar,
  };
}
