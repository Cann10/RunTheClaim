// Two replaceable, scripted stand-ins. Neither adapter starts a model,
// executes a command nor changes the reviewer rules or check results.
import {fileURLToPath} from 'node:url';
const broken = fileURLToPath(new URL('./broken/claims.json',import.meta.url));
const fixed = fileURLToPath(new URL('./fixed/claims.json',import.meta.url));
const claimed = Object.freeze(['save','search','export','pin','clear','count']);

// This maker is a deterministic stand-in, not a model call. It selects the
// prepared repair only when the actual first checker returns these issues.
export function repairMaker({feedback}) {
  if (!feedback) return {manifest:broken,claimed};
  const reasons = feedback.differences.map(x=>x.id+':'+x.reason);
  if (reasons.join(',') !== 'save:behavior_mismatch,search:test_failed,export:execution_error,pin:zero_tracked_assertions,clear:missing_test') {
    return {blocked:'evidence'};
  }
  return {manifest:fixed,claimed};
}

// A second builder presents the already-correct sample on the first attempt.
export function firstTryMaker() {
  return {manifest:fixed,claimed};
}

