import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {countLabels} from '../runtime/broken/labels.mjs';
export const digest=x=>createHash('sha256').update(x).digest('hex');
export const json=x=>JSON.stringify(x)+'\n';
const ours=()=>readFileSync(new URL('./oracle.mjs',import.meta.url));
const baseline=()=>readFileSync(new URL('../runtime/broken/labels.mjs',import.meta.url));
export const baseSha='62e83e513082a56c2a2ddfa1995c21cd2b5d84cf1a71f0c5356e579c6f865d93';
export const oracleSha=()=>digest(ours());
const examples=Object.freeze([
 ['empty-field','  mint, ,MINT,Lime,,',2],
 ['ordinary','Mint,LIME,mint, Rice',3],
 ['all-empty',' , ,, ',0],
 ['internal-whitespace','sea salt, SEA  SALT ,SEA SALT,,',2],
 ['one-variant','  PEA  ,pea, PeA ,,',1],
].map(Object.freeze));
export const ops=Object.freeze(['count_all','fold_upper','split_comma','collapse_inside','count_unique','drop_empty','fold_lower','trim_edges','deduplicate']);
export const policySha=digest(json({schema:1,examples,ops}));
export const same=(a,b)=>json(a)===json(b);
export function keys(x,fields){return !!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===fields.length&&fields.every(k=>Object.hasOwn(x,k));}
export function recipe(x){
 if(!keys(x,['schema','steps'])||x.schema!==1||!Array.isArray(x.steps)||x.steps.length<2||x.steps.length>8||new Set(x.steps).size!==x.steps.length||!x.steps.every(y=>ops.includes(y))||x.steps[0]!=='split_comma'||!['count_all','count_unique'].includes(x.steps.at(-1))||x.steps.slice(1,-1).some(y=>['split_comma','count_all','count_unique'].includes(y)))throw Error('invalid-recipe');
 return {schema:1, steps:x.steps.slice()};
}
function evaluate(input,plan){
 let v=input;
 for(const k of recipe(plan).steps){
  if(k==='split_comma')v=v.split(',');
  else if(k==='drop_empty')v=v.filter(x=>x!=='');
  else if(k==='trim_edges')v=v.map(x=>x.trim());
  else if(k==='fold_lower')v=v.map(x=>x.toLowerCase());
  else if(k==='fold_upper')v=v.map(x=>x.toUpperCase());
  else if(k==='collapse_inside')v=v.map(x=>x.replace(/ +/g,' '));
  else if(k==='deduplicate')v=[...new Set(v)];
  else if(k==='count_unique')return new Set(v).size;
  else if(k==='count_all')return v.length;
 }
 throw Error('no-result');
}
export function audit(candidate){
 if(digest(baseline())!==baseSha)throw Error('baseline-pin');
 return examples.map(([id,input,expected])=>{
  try {const actual=candidate?evaluate(input,candidate):countLabels(input);return {id,expected,actual,state:actual===expected?'PASS':'REVIEW'};}
  catch{return {id,expected,actual:null,state:'REVIEW',cause:'execution_error'};}
 });
}
export function visible(before){
 const c=examples[0];
 return {task:'Count distinct labels in comma-separated text, ignoring empty fields, surrounding whitespace and letter case. Internal whitespace is meaningful.',example:{input:c[1],expected:c[2],observed:before[0]},recipe:{schema:1,form:'{"schema":1,"steps":[operation names]}',max:8,first:'split_comma',last:['count_all','count_unique'],operations:ops}};
}
