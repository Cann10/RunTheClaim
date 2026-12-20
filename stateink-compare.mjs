// Node's bounded path IO is separate from the shared pure StateInk comparison.
import {closeSync,constants,fstatSync,openSync,readSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {compareStateInkData,maxStateInkBytes,parseStateInkExport,stateInkInputError,validateStateInkIntent} from './stateink-compare-core.mjs';
const limit=maxStateInkBytes;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
function bin(path){
  // Fail before opening named pipes/devices. Non-blocking flags also cover
  // a file that was replaced between the initial stat and open on POSIX.
  const hint=statSync(path);
  if(!hint.isFile()||hint.size>limit)throw new Error('bound');
  const fd=openSync(path,constants.O_RDONLY|(constants.O_NONBLOCK??0));
  try{
    const info=fstatSync(fd);
    if(!info.isFile()||info.size>limit)throw new Error('bound');
    let used=0,n;
    const buffer=Buffer.allocUnsafe(limit+1);
    while(used<=limit&&(n=readSync(fd,buffer,used,buffer.length-used,null))>0)used+=n;
    if(used>limit)throw new Error('bound');
    return buffer.subarray(0,used);
  }finally{closeSync(fd);}
}
function native(path,side,en){
  let bytes;
  try{bytes=bin(path);}catch(e){throw stateInkInputError(side,e?.message==='bound'?'bound':'file',en);}
  return {bytes,data:parseStateInkExport(bytes,side,en)};
}
export function compareStateInk(beforePath,afterPath,{transition,from,to,en=false}){
  validateStateInkIntent({transition,from,to,en});
  const before=native(beforePath,'before',en),after=native(afterPath,'after',en);
  const sameBytes=before.bytes.equals(after.bytes);
  return {...compareStateInkData(before.data,after.data,{transition,from,to,sameBytes,en}),
    files:{beforeSha256:hash(before.bytes),afterSha256:hash(after.bytes),sameBytes}};
}
