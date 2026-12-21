// Only used for the fixed, distributed samples; callers check their allowed directories.
// Compare full-width file IDs and hash the contents of the same open descriptor.
import {createHash} from 'node:crypto';
import {closeSync,constants,fstatSync,lstatSync,openSync,readSync,realpathSync} from 'node:fs';
import {dirname} from 'node:path';

const big={bigint:true};
const flags=constants.O_RDONLY|(constants.O_NOFOLLOW??0)|(constants.O_NONBLOCK??0);
const legacyWindows=process.platform==='win32'&&/^1\.(49|50)\./.test(process.versions.uv);

// Older Windows libuv can give path stats zero or a wider volume serial than
// handle stats (libuv/libuv@82cdfb7). Zero is never a substitute for a handle's
// volume: require the containing directory's independently opened, nonzero one.
export function samePinnedId(entry,opened,parentVolume=null) {
  if(entry.ino===0n||entry.ino!==opened.ino)return false;
  if(parentVolume===null)return entry.dev===opened.dev;
  if(parentVolume===0n||opened.dev!==parentVolume)return false;
  return entry.dev===opened.dev||entry.dev===0n||
    (entry.dev>0xffffffffn&&BigInt.asUintN(32,entry.dev)===opened.dev);
}

export function matchesPinnedFile(path,size,expected) {
  const length=BigInt(size);
  let parentFd;
  try{
    let parentVolume=null;
    if(legacyWindows){
      const dir=dirname(path);
      if(realpathSync(dir)!==dir)return false;
      const entry=lstatSync(dir,big);
      if(!entry.isDirectory())return false;
      parentFd=openSync(dir,flags);
      const parent=fstatSync(parentFd,big);
      if(!parent.isDirectory()||!samePinnedId(entry,parent,parent.dev))return false;
      parentVolume=parent.dev;
    }
    const before=lstatSync(path,big);
    const ordinary=s=>s.isFile()&&s.nlink===1n&&s.size===length;
    if(!ordinary(before))return false;
    const fd=openSync(path,flags);
    try{
      const file=fstatSync(fd,big);
      if(!ordinary(file)||!samePinnedId(before,file,parentVolume))return false;
      // Re-check the direct directory entry after opening; never follow a link
      // as a stand-in for the shipped file, or treat an unknown file ID as equal.
      const current=lstatSync(path,big);
      if(!ordinary(current)||!samePinnedId(current,file,parentVolume))return false;
      const bytes=Buffer.alloc(size+1);
      let offset=0;
      while(offset<bytes.length){
        const n=readSync(fd,bytes,offset,bytes.length-offset,null);
        if(!n)break;
        offset+=n;
      }
      return offset===size&&createHash('sha256').update(bytes.subarray(0,size)).digest('hex')===expected;
    } finally {closeSync(fd);}
  } finally {if(parentFd!==undefined)closeSync(parentFd);}
}
