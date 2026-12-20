// Pure reduction. The included checker supplies the reply; this cannot run a process.
const causes = {
  timeout:{status:'missing',cause:'runner_timeout'},
  unavailable:{status:'missing',cause:'runner_unavailable'},
  permission:{status:'missing',cause:'runner_permission'},
  inconclusive:{status:'missing',cause:'runner_protocol'},
};
const kinds = ['TypeError','RangeError','SyntaxError','ReferenceError','Error'];
const exact = (x,keys) => x && typeof x==='object' && !Array.isArray(x) &&
  Object.keys(x).length===keys.length && keys.every(key=>Object.hasOwn(x,key));

export function observeChild(result) {
  const {error,signal,status,stdout}=result;
  if (error?.code==='ETIMEDOUT') return {...causes.timeout};
  if (['EACCES','EPERM','ERR_ACCESS_DENIED'].includes(error?.code)) return {...causes.permission};
  if (error||signal||!Number.isSafeInteger(status)) return {...causes.unavailable};
  if (typeof stdout!=='string'||Buffer.byteLength(stdout)>2048) return {...causes.inconclusive};
  let message;
  try { message=JSON.parse(stdout); } catch { return {...causes.inconclusive}; }
  if (status===0 && exact(message,['kind','value']) && message.kind==='value' &&
      Number.isSafeInteger(message.value) && message.value>=0)
    return {status:'observed',value:message.value};
  if (status===1 && exact(message,['kind','error']) && message.kind==='application_exception' && kinds.includes(message.error))
    return {status:'error',origin:'application_process',error:message.error,exitCode:status};
  if (status===2 && exact(message,['kind','cause']) && message.kind==='not_observed' &&
      message.cause==='runner_permission') return {...causes.permission};
  return {...causes.inconclusive};
}
