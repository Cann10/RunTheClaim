import * as csv from './oracle.mjs';
import * as locker from './locker-oracle.mjs';
import {pinnedOracle} from './pin.mjs';

export const currentRelease='0.5.0-stdio.26';
export const baselineRelease='0.5.0-stdio.25';
export const baselineTgz='ea6e0cadaed236d0f5c8c2d6d1440173bbaf72b5793e3ac976c9cd71d22cd7a4';
export const defaultScenario='csv';
const catalog=Object.freeze([
  Object.freeze({id:'csv',title:'架空CSVのラベル集計',summary:'空欄・大文字小文字・ラベル内の空白を区別する。'}),
  Object.freeze({id:'locker',title:'架空の受け取りロッカー割当',summary:'空き・縦横・最小面積・同率の順序を固定条件で照合する。'}),
]);
const values=Object.freeze([
  Object.freeze({...csv,id:'csv',pin:pinnedOracle}),
  Object.freeze({...locker,id:'locker',pin:'b9392811ee7fbc2f0fe688f364a8636f0da1cdb16d4ae7e791f2d9ca66172c0b'}),
]);
export const scenarioCatalog=()=>catalog;
export function getScenario(id=defaultScenario){
  const found=values.find(x=>x.id===id);
  if(!found)throw Error('unknown-ai-scenario');
  if(found.oracleSha()!==found.pin)throw Error('oracle-pin');
  return found;
}
