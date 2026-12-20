import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { runLoop } from './claim-loop.mjs';

const manifestFor = variant => fileURLToPath(new URL(`./demo/claims/${variant}/claims.json`, import.meta.url));
const broken = manifestFor('broken');
const fixed = manifestFor('fixed');
const claimed = () => ['save', 'search', 'export', 'pin', 'clear', 'count'];
const make = manifest => ({ manifest, claimed: claimed() });
const privateDiagnostic = 'PRIVATE-CHECK-DIAGNOSTIC-1905';
const validCheck = ({ manifest, challenge }) => {
  const child = spawnSync(process.execPath, ['checks.mjs'], {
    cwd: dirname(manifest),
    env: { FE_CLAIM_CHALLENGE: challenge },
    encoding: 'utf8',
    maxBuffer: 1024 * 1024,
    timeout: 6000
  });
  assert.ifError(child.error);
  assert.equal(child.status, 0, child.stderr);
  return JSON.parse(child.stdout);
};
const blockedCall = calls => () => { calls.push('unexpected adapter call'); };
const start = adapters => runLoop({
  request: 'Check the six frozen notebook claims.',
  manifest: broken,
  maxRepairs: 3,
  timeoutMs: 10000,
  ...adapters
});
function terminal(result, status, reason) {
  assert.equal(result.status, status);
  assert.equal(result.reason, reason);
  assert.ok(Number.isInteger(result.repairs) && result.repairs >= 0 && result.repairs <= 3);
  assert.ok(Array.isArray(result.history));
}
function auditRound(entry, round) {
  assert.equal(entry.round, round);
  for (const key of ['artifactHash', 'checksHash', 'policyHash']) {
    assert.match(entry[key], /^[a-f0-9]{64}$/);
  }
  assert.ok(Array.isArray(entry.differences));
  for (const key of ['pass', 'review', 'unverified']) {
    assert.ok(Number.isInteger(entry.counts[key]) && entry.counts[key] >= 0);
  }
}

test('maker rejection stops before checker, with no invented audit or unsanitized error', async () => {
  const calls = [];
  const result = await start({
    maker: async () => { calls.push('maker'); throw new Error(privateDiagnostic); },
    checker: blockedCall(calls)
  });
  terminal(result, 'HOLD', 'adapter_error');
  assert.deepEqual(calls, ['maker']);
  assert.deepEqual(result.history, []);
  assert.doesNotMatch(JSON.stringify(result), new RegExp(privateDiagnostic));
});

test('checker rejection cannot advance the maker or create a completed round', async () => {
  const calls = [];
  const result = await start({
    maker: async () => { calls.push('maker'); return make(broken); },
    checker: async () => { calls.push('checker'); throw new Error(privateDiagnostic); }
  });
  terminal(result, 'HOLD', 'adapter_error');
  assert.deepEqual(calls, ['maker', 'checker']);
  assert.deepEqual(result.history, []);
  assert.doesNotMatch(JSON.stringify(result), new RegExp(privateDiagnostic));
});

for (const stage of ['maker', 'checker']) {
  test(`${stage} timeout aborts and cannot be overturned by a late adapter result`, { timeout: 4000 }, async () => {
    const calls = [];
    let signal, release;
    const neverUntilReleased = context => {
      calls.push(stage);
      signal = context.signal;
      return new Promise(resolve => { release = resolve; });
    };
    const result = await start({
      timeoutMs: 100,
      maker: stage === 'maker' ? neverUntilReleased : async () => { calls.push('maker'); return make(broken); },
      checker: stage === 'checker' ? neverUntilReleased : blockedCall(calls)
    });
    terminal(result, 'HOLD', 'timeout');
    assert.ok(signal?.aborted, 'adapter signal should have aborted');
    assert.deepEqual(calls, stage === 'maker' ? ['maker'] : ['maker', 'checker']);
    assert.deepEqual(result.history, []);
    const snapshot = JSON.stringify(result);
    release(stage === 'maker' ? make(fixed) : { status: 'PASS' });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(JSON.stringify(result), snapshot);
    assert.deepEqual(calls, stage === 'maker' ? ['maker'] : ['maker', 'checker']);
  });
}

for (const reason of ['permission', 'evidence']) {
  for (const stage of ['maker', 'checker']) {
    test(`${stage} can stop at the ${reason} boundary without additional calls`, async () => {
      const calls = [];
      const result = await start({
        maker: async () => {
          calls.push('maker');
          return stage === 'maker' ? { blocked: reason } : make(broken);
        },
        checker: async () => { calls.push('checker'); return { blocked: reason }; }
      });
      terminal(result, 'HOLD', reason);
      assert.deepEqual(calls, stage === 'maker' ? ['maker'] : ['maker', 'checker']);
      assert.deepEqual(result.history, []);
    });
  }
}

test('bare PASS from checker, without verified receipts, stops before making a patch', async () => {
  const calls = [];
  const result = await start({
    maker: async () => { calls.push('maker'); return make(fixed); },
    checker: async () => { calls.push('checker'); return { status: 'PASS' }; }
  });
  terminal(result, 'HOLD', 'evidence');
  assert.deepEqual(calls, ['maker', 'checker']);
});

test('unchanged verified mismatches cannot consume three repairs', async () => {
  const calls = [];
  let feedback;
  const result = await start({
    maker: async context => { calls.push('maker'); feedback = context.feedback; return make(broken); },
    checker: async context => { calls.push('checker'); return validCheck(context); }
  });
  terminal(result, 'HOLD', 'no_progress');
  assert.ok(result.history.length >= 1 && result.history.length <= 2);
  assert.equal(calls.filter(stage => stage === 'maker').length, 2);
  assert.equal(result.repairs, 1);
  assert.equal(calls[0], 'maker');
  auditRound(result.history[0], 0);
  assert.ok(result.history[0].counts.review > 0);
  assert.deepEqual(feedback.differences, result.history[0].differences);
});

test('second checker cannot clear failures by replaying the first receipt', async () => {
  const calls = [];
  const challenges = [];
  let prior;
  const result = await start({
    maker: async ({ feedback }) => { calls.push('maker'); return make(feedback ? fixed : broken); },
    checker: async context => {
      calls.push('checker');
      challenges.push(context.challenge);
      if (!prior) prior = validCheck(context);
      return prior;
    }
  });
  terminal(result, 'HOLD', 'evidence');
  assert.deepEqual(calls, ['maker', 'checker', 'maker', 'checker']);
  assert.notEqual(challenges[0], challenges[1]);
  assert.ok(result.history.length >= 1);
  auditRound(result.history[0], 0);
  assert.ok(result.history[0].counts.review > 0, 'the initial failure was real');
  assert.ok(result.history.every(round => round.differences.length > 0));
});

test('rejecting a check after a verified mismatch retains only the completed audit', async () => {
  const calls = [];
  let checkCount = 0;
  const result = await start({
    maker: async ({ feedback }) => { calls.push('maker'); return make(feedback ? fixed : broken); },
    checker: async context => {
      calls.push('checker');
      if (checkCount++ === 0) return validCheck(context);
      throw new Error(privateDiagnostic);
    }
  });
  terminal(result, 'HOLD', 'adapter_error');
  assert.deepEqual(calls, ['maker', 'checker', 'maker', 'checker']);
  assert.equal(result.history.length, 1);
  auditRound(result.history[0], 0);
  assert.ok(result.history[0].counts.review > 0);
  assert.doesNotMatch(JSON.stringify(result), new RegExp(privateDiagnostic));
});

test('verified differences route to maker, then switch to a new verified artifact', async () => {
  const calls = [];
  const challenges = [];
  let feedback;
  const result = await start({
    maker: async context => {
      calls.push('maker');
      feedback = context.feedback;
      return { ...make(feedback ? fixed : broken), diagnostics: privateDiagnostic };
    },
    checker: async context => {
      calls.push('checker');
      challenges.push(context.challenge);
      return validCheck(context);
    }
  });
  terminal(result, 'PASS', 'verified');
  assert.deepEqual(calls, ['maker', 'checker', 'maker', 'checker']);
  assert.equal(result.repairs, 1);
  assert.ok(result.history.length === 2);
  const [before, after] = result.history;
  auditRound(before, 0);
  auditRound(after, 1);
  assert.ok(before.counts.review > 0);
  assert.deepEqual(feedback.differences, before.differences);
  assert.deepEqual(after.differences, []);
  assert.deepEqual(after.counts, { pass: claimed().length, review: 0, unverified: 0 });
  assert.notEqual(before.artifactHash, after.artifactHash);
  assert.equal(before.policyHash, after.policyHash);
  assert.equal(before.checksHash, after.checksHash);
  assert.notEqual(challenges[0], challenges[1]);
  assert.doesNotMatch(JSON.stringify(result), new RegExp(privateDiagnostic));
});

test('zero repairs still checks the initial candidate and stops', async () => {
  const calls = [];
  const result = await start({
    maxRepairs: 0,
    maker: async () => { calls.push('maker'); return make(broken); },
    checker: async context => { calls.push('checker'); return validCheck(context); }
  });
  terminal(result, 'HOLD', 'repair_limit');
  assert.equal(result.repairs, 0);
  assert.deepEqual(calls, ['maker', 'checker']);
  assert.equal(result.history.length, 1);
  auditRound(result.history[0], 0);
  assert.ok(result.history[0].counts.review > 0);
});

test('configuring more than three repairs is rejected before any adapter calls', async () => {
  const calls = [];
  await assert.rejects(async () => await start({
    maxRepairs: 4, maker: blockedCall(calls), checker: blockedCall(calls)
  }));
  assert.deepEqual(calls, []);
});

const read = path => readFileSync(path, 'utf8');
function fixtureFactory(t) {
  const scratch = mkdtempSync(join(tmpdir(), 'feature-evidence-loop-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const implementation = dirname(realpathSync(fileURLToPath(new URL('./claim-loop.mjs', import.meta.url))));
  for (const file of ['claims.mjs', 'engine.mjs', 'review-policy.mjs', 'repair-engine.mjs', 'study-engine.mjs']) {
    copyFileSync(join(implementation, file), join(scratch, file));
  }
  return function fixture(name, {
    artifact = read(join(dirname(broken), 'notes.mjs')),
    checks = read(join(dirname(broken), 'checks.mjs')),
    manifest = read(broken)
  } = {}) {
    const directory = join(scratch, 'demo', 'claims', name);
    mkdirSync(directory, { recursive: true });
    for (const [file, text] of [['notes.mjs', artifact], ['checks.mjs', checks], ['claims.json', manifest]]) {
      if (text !== null) writeFileSync(join(directory, file), text, { flag: 'wx' });
    }
    return join(directory, 'claims.json');
  };
}

test('one omitted reviewer record prevents PASS even when the other five agree', async () => {
  const calls = [];
  const result = await start({
    maker: async () => { calls.push('maker'); return make(fixed); },
    checker: async context => {
      calls.push('checker');
      const run = validCheck(context);
      run.records = run.records.filter(row => row.id !== 'pin');
      return run;
    }
  });
  terminal(result, 'HOLD', 'evidence');
  assert.deepEqual(calls, ['maker', 'checker']);
  assert.equal(result.history.length, 1);
  const [audit] = result.history;
  auditRound(audit, 0);
  assert.deepEqual(audit.counts, { pass: 5, review: 0, unverified: 1 });
  assert.equal(audit.differences[0].id, 'pin');
  assert.equal(audit.differences[0].status, 'UNVERIFIED');
});

test('same passing artifact still requires a new checker challenge', async () => {
  let savedRun;
  const first = await start({
    maker: async () => make(fixed),
    checker: async context => (savedRun = validCheck(context))
  });
  terminal(first, 'PASS', 'verified');
  const replay = await start({
    maker: async () => make(fixed),
    checker: async context => {
      assert.notEqual(context.challenge, savedRun.challenge);
      return savedRun;
    }
  });
  terminal(replay, 'HOLD', 'evidence');
});

test('cosmetic changes and a reversed report cannot turn the same findings into progress', async t => {
  const fixture = fixtureFactory(t);
  const artifact = read(join(dirname(broken), 'notes.mjs'));
  const changed = fixture('cosmetic', { artifact: artifact + '\n// Nonfunctional comment.\n' });
  let callCount = 0;
  const result = await start({
    maker: async ({ feedback }) => make(feedback ? changed : broken),
    checker: async context => {
      callCount++;
      const run = validCheck(context);
      if (callCount === 2) run.records.reverse();
      return run;
    }
  });
  terminal(result, 'HOLD', 'no_progress');
  assert.equal(callCount, 2);
  assert.equal(result.history.length, 2);
  const [before, after] = result.history;
  assert.notEqual(before.artifactHash, after.artifactHash);
  assert.deepEqual(before.differences, after.differences);
});

test('three real partial fixes are attempted and reviewed, then the remainder stays HOLD', async t => {
  const fixture = fixtureFactory(t);
  let artifact = read(join(dirname(broken), 'notes.mjs'));
  const variants = [broken];
  const patches = [
    ["notes.push(text);", "notes.push(text);\n      storage.set('notes', [...notes]);"],
    ["n.includes(text)", "n.toLowerCase().includes(text.toLowerCase())"],
    ["notes.at(-1).toMarkdown()", "'# ' + notes.at(-1)"]
  ];
  for (const [before, after] of patches) {
    assert.ok(artifact.includes(before), 'fixture did not contain the intended repair');
    artifact = artifact.replace(before, after);
    variants.push(fixture('patch-' + variants.length, { artifact }));
  }
  const calls = [];
  const result = await start({
    maker: async ({ round }) => { calls.push('maker-' + round); return make(variants[round]); },
    checker: async context => { calls.push('checker-' + context.round); return validCheck(context); }
  });
  terminal(result, 'HOLD', 'repair_limit');
  assert.equal(result.repairs, 3);
  assert.deepEqual(calls, ['maker-0','checker-0','maker-1','checker-1','maker-2','checker-2','maker-3','checker-3']);
  assert.deepEqual(result.history.map(a => a.counts.pass), [1, 2, 3, 4]);
  assert.equal(new Set(result.history.map(a => a.artifactHash)).size, 4);
  assert.equal(new Set(result.history.map(a => a.checksHash)).size, 1);
  assert.equal(new Set(result.history.map(a => a.policyHash)).size, 1);
  assert.deepEqual(result.history.at(-1).differences.map(row => row.id).sort(), ['clear','pin']);
});

test('a changed checker file or reduced frozen scope stops before running checker', async t => {
  const fixture = fixtureFactory(t);
  const changed = fixture('changed-checker', {
    checks: read(join(dirname(broken), 'checks.mjs')) + '\n// Reviewer script changed.\n'
  });
  const plan = JSON.parse(read(broken));
  plan.claims.pop();
  const narrowed = fixture('changed-scope', { manifest: JSON.stringify(plan) });
  for (const candidate of [changed, narrowed]) {
    const calls = [];
    const result = await start({
      maker: async () => { calls.push('maker'); return make(candidate); },
      checker: blockedCall(calls)
    });
    terminal(result, 'HOLD', 'scope_changed');
    assert.deepEqual(calls, ['maker']);
    assert.equal(result.history.length, 0);
  }
});

test('checker evidence fed back to maker is cloned and safely redacted by default', async () => {
  let callbacks = 0;
  const result = await start({
    maker: async ({ feedback }) => {
      callbacks++;
      if (!feedback) return make(broken);
      const row = feedback.differences.find(item => item.id === 'save');
      assert.equal(row.input, '[private]');
      assert.equal(row.expected, '[private]');
      assert.deepEqual(row.probe, { status: 'observed', value: '[private]' });
      row.id = 'different-local-id';
      feedback.differences.length = 0;
      return make(fixed);
    },
    checker: async context => validCheck(context)
  });
  terminal(result, 'PASS', 'verified');
  assert.equal(callbacks, 2);
  assert.equal(result.history[0].differences[0].id, 'save');
  assert.equal(result.history[0].differences[0].expected, '[private]');
  assert.ok(result.history[0].differences.length > 0);
  assert.deepEqual(result.history[1].differences, []);
});

test('a regression in a previously passing claim stops even when net PASS increases', async t => {
  const fixture = fixtureFactory(t);
  const artifact = read(join(dirname(broken), 'notes.mjs'));
  const initial = fixture('one-fixed', {
    artifact: artifact.replace("notes.push(text);", "notes.push(text);\n      storage.set('notes', [...notes]);")
  });
  const tradeoff = fixture('repair-regression', {
    artifact: artifact
      .replace("n.includes(text)", "n.toLowerCase().includes(text.toLowerCase())")
      .replace("notes.at(-1).toMarkdown()", "'# ' + notes.at(-1)")
  });
  const calls = [];
  const result = await start({
    maker: async context => { calls.push('maker'); return make(context.feedback ? tradeoff : initial); },
    checker: async context => { calls.push('checker'); return validCheck(context); }
  });
  terminal(result, 'HOLD', 'no_progress');
  assert.deepEqual(calls, ['maker','checker','maker','checker']);
  assert.deepEqual(result.history.map(row => row.counts.pass), [2, 3]);
  assert.ok(result.history[0].passed.includes('save'));
  assert.ok(!result.history[1].passed.includes('save'));
});

test('changing only the candidate bytes during a successful check makes its receipt stale', async t => {
  const fixture = fixtureFactory(t);
  const consistent = fixture('transient', {
    artifact: read(join(dirname(fixed), 'notes.mjs'))
  });
  const result = await start({
    maker: async () => make(consistent),
    checker: async context => {
      const result = validCheck(context);
      assert.ok(result.records.length === claimed().length);
      const path = join(dirname(consistent), 'notes.mjs');
      writeFileSync(path, read(path) + '\n// Artifact changed after measurement.\n');
      return result;
    }
  });
  terminal(result, 'HOLD', 'evidence');
  assert.deepEqual(result.history, []);
});

test('returning to a previously measured artifact halts after that retest', async t => {
  const fixture = fixtureFactory(t);
  const artifact = read(join(dirname(broken), 'notes.mjs'));
  const improved = fixture('saved-only', {
    artifact: artifact.replace("notes.push(text);", "notes.push(text);\n      storage.set('notes', [...notes]);")
  });
  const variants = [broken, improved, broken];
  const challenges = [];
  const result = await start({
    maker: async ({ round }) => make(variants[round]),
    checker: async context => { challenges.push(context.challenge); return validCheck(context); }
  });
  terminal(result, 'HOLD', 'no_progress');
  assert.equal(result.repairs, 2);
  assert.equal(result.history.length, 3);
  assert.equal(new Set(challenges).size, 3);
  assert.equal(result.history[0].artifactHash, result.history[2].artifactHash);
  assert.notEqual(result.history[0].artifactHash, result.history[1].artifactHash);
});

test('previously cured behavior that breaks under a new failure reason still stops', async t => {
  const fixture = fixtureFactory(t);
  const artifact = read(join(dirname(broken), 'notes.mjs'));
  const improved = fixture('previously-cleared', {
    artifact: artifact.replace("notes.push(text);", "notes.push(text);\n      storage.set('notes', [...notes]);")
  });
  const later = fixture('return-of-save-defect', {
    artifact: artifact
      .replace("n.includes(text)", "n.toLowerCase().includes(text.toLowerCase())")
      .replace("notes.at(-1).toMarkdown()", "'# ' + notes.at(-1)")
      .replace("return 'Saved';", "return 'Unstored';")
  });
  const variants = [broken, improved, later];
  const calls = [];
  const result = await start({
    maker: async ({ round }) => { calls.push('maker-' + round); return make(variants[round]); },
    checker: async context => { calls.push('checker-' + context.round); return validCheck(context); }
  });
  terminal(result, 'HOLD', 'no_progress');
  assert.deepEqual(calls, ['maker-0','checker-0','maker-1','checker-1','maker-2','checker-2']);
  assert.deepEqual(result.history.map(row => row.counts.pass), [1, 2, 3]);
  assert.equal(result.history[0].differences.find(row => row.id === 'save').reason, 'behavior_mismatch');
  assert.ok(result.history[1].passed.includes('save'));
  assert.equal(result.history[2].differences.find(row => row.id === 'save').reason, 'test_failed');
});

test('a third repair can still earn PASS if all real checks agree', async t => {
  const fixture = fixtureFactory(t);
  const artifact = read(join(dirname(broken), 'notes.mjs'));
  const first = artifact.replace("notes.push(text);", "notes.push(text);\n      storage.set('notes', [...notes]);");
  const second = first.replace("n.includes(text)", "n.toLowerCase().includes(text.toLowerCase())");
  const variants = [broken, fixture('third-pass-one', { artifact:first }), fixture('third-pass-two', { artifact:second }), fixed];
  const result = await start({
    maker: async ({ round }) => make(variants[round]),
    checker: async context => validCheck(context)
  });
  terminal(result, 'PASS', 'verified');
  assert.equal(result.repairs, 3);
  assert.deepEqual(result.history.map(a => a.counts.pass), [1, 2, 3, 6]);
  assert.deepEqual(result.history[3].differences, []);
});

test('a blocking checker returning a valid receipt after deadline cannot earn PASS', { timeout: 4000 }, async () => {
  const calls = [];
  let checkerSignal;
  const result = await start({
    timeoutMs: 10,
    maker: async () => { calls.push('maker'); return make(fixed); },
    checker: async context => {
      calls.push('checker');
      checkerSignal = context.signal;
      // A short, synchronous stand-in for a blocking adapter. No outside effects.
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 35);
      return validCheck(context);
    }
  });
  terminal(result, 'HOLD', 'timeout');
  assert.deepEqual(calls, ['maker','checker']);
  assert.ok(checkerSignal?.aborted);
  assert.deepEqual(result.history, []);
});

test('reviewer scope can be locked before the maker has created any artifact', async t => {
  const fixture = fixtureFactory(t);
  const approvedOnly = fixture('review-approved-template', { artifact: null });
  const calls = [];
  const result = await start({
    manifest: approvedOnly,
    maker: async ({ feedback }) => {
      assert.equal(feedback, null);
      calls.push('maker');
      return make(fixed);
    },
    checker: async context => { calls.push('checker'); return validCheck(context); }
  });
  terminal(result, 'PASS', 'verified');
  assert.equal(result.repairs, 0);
  assert.deepEqual(calls, ['maker', 'checker']);
  assert.equal(result.history.length, 1);
  assert.equal(result.history[0].counts.pass, 6);
});
