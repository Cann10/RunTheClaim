import {lstatSync,mkdtempSync,realpathSync} from 'node:fs';
import {basename,dirname,isAbsolute,join} from 'node:path';
export const kind='runtheclaim.ai-demo.26';
export const prefix='runtheclaim-ai26-';
export function tempRoot(){
  if (!['linux','darwin'].includes(process.platform)) throw Error('The isolated AI demo currently supports Linux and macOS only.');
  return realpathSync('/tmp');
}
export function newSession(){return mkdtempSync(join(tempRoot(),prefix));}
export function sessionDir(path){
  if(typeof path!=='string'||!isAbsolute(path)||dirname(path)!==tempRoot()||!/^runtheclaim-ai26-[a-zA-Z0-9]{6}$/.test(basename(path)))throw Error('Choose the exact temporary directory printed by --demo-ai-loop.');
  const info=lstatSync(path);
  if(!info.isDirectory()||info.isSymbolicLink()||realpathSync(path)!==path||info.uid!==process.getuid()||(info.mode&0o077)!==0)
    throw Error('Not a private AI demo session directory.');
  return path;
}
