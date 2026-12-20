# Review a build with your own evidence

This CLI is for teams that can specify a release scope and gather real checks. You need the local build artifact, a source revision, one or more checkable tasks, and consented observations. A URL, screenshots or an AI review by themselves are insufficient.

## Before the build is fixed

If you don't have build identities yet, copy [the planning template](../demo/planning.bundle.json). This is a separate checklist, not a results bundle:

```sh
node review.mjs demo/planning.bundle.json
```

Set `mode: "planning"`, `schema: 1`, a release title, scope and required check list. Every check has its own ID, kind (`technical`, `feature`, or `repair`), priority 1–3, `required: true`, owner, expected action or outcome (`what`) and intended environment (`target`). Observation/retest checks also state an adult age band, optional experience group, and `minObserved` or `minPairs`. This is a statement of what to gather, not an assessment of evidence. Do not add artifacts, historical reports, or trial files. The command returns HOLD (exit 1) and cannot produce VERIFIED or READY. To review the actual candidate, transfer the same requirements to an ordinary bundle using the steps below.

If the normal bundle and its lock match but candidate/baseline bytes are missing or do not match, the reviewer can list the checks from that validated policy, without reading evidence files. A malformed plan or modified lock cannot be used as a checklist.

## 1. Define the scope before collecting evidence

```sh
node review.mjs --init private-data
# Put an exact copy of your build in private-data/candidate.bin.
node review.mjs --hash private-data/candidate.bin
```

Use a new folder for each review. The starter contains no records, no account setup and no secrets. Change the sample text and identities in these files:

- **bundle.json:** release name, scope, UTC `notBefore`, targets and relative artifact files, paths to evidence files, required task/cohort rows, owners by role, thresholds and assumptions. Each candidate needs its own SHA-256, ID and source commit. Do not invent a commit: use the revision from a trusted build process.
- **review-technical.json:** copy the same build identity and define at least one required assertion per feature-study environment. Give each a stable ID, category (`behavior`, `spec`, `ux`, `save`, `performance`), priority 1–3, observable scenario and accepted sources. `next` is an optional **human-written** fix/retest hint, displayed on failure. Create different gates for independent mandatory checks. Allowed sources within a single gate are alternatives, not separate requirements.
- **review-study.json:** use the same exact build and environment. Define what someone wants to do, what counts as success and the ordered actions to observe. Avoid hints in the task itself. The [shape task cards](../demo/shape-study.json) show other examples for a separate fictional product.

Specify environment `kind` (browser, physical, simulator, desktop), `platform`, `osVersion`, `device` (model, not serial number) and `runtime`. Additional string fields such as locale must match exactly. Use a separate study per environment. All declared candidates need technical and observation coverage. For multiple binaries set each gate's `build` when it differs from the technical plan default.

All gates and feature rows must explicitly say `"required": true`. A feature points to a study ID, task ID, adult age band, optional pre-study experience, minimum sample, minimum unaided rate, minimum demonstrated-understanding rate and maximum abandonment rate. Use one row for every intended combination. Omitted experience pools all experience levels; `"unknown"` selects only unknown experience. The scope paragraph isn't parsed. The structured rows are what the tool actually checks.

Set realistic rules with the release owner. Three observations and four pairs are **input floors**, not statistical evidence that a feature is good. The demo thresholds aren't recommendations. Pending assumptions block. Single-build reviews use a named, owner-confirmed exclusion for a before/after claim. To require a retest, use [the paired configuration below](#5-verify-a-repair).

## 2. Bind the policy to the intended build

```sh
node review.mjs --prepare private-data/bundle.json
node review.mjs --forms private-data/bundle.json
```

The first command hashes the local candidate, checks the declared scope, and writes a new `review.lock.json` with the policy digest, gate fingerprints and per-task protocol hashes. Keep a reviewed copy alongside the policy in protected **private** version control or storage. Changing a threshold or dropping an age band without changing the lock produces HOLD. Never re-create the lock just to clear a failure. Start a new review when requirements really change.

The lock detects drift. It does not authenticate the person who wrote a file, prove that the code produced that binary, or stop someone changing both the policy and lock. The review reads local files and does not dereference evidence labels or inspect recordings. Use a trusted pipeline and check the original results.

`--forms` prints blank JSON rows with the right build, environment, steps and hashes. Copy **individual records**, not the whole output, to the arrays below as you collect evidence. They default to non-evidence. Leave an array empty if there are no observations; never convert synthetic examples into participants.

## 3. Record checks and real sessions

**manual.json → records.** Copy `manual[].record`. Use `source: "observed"` only for a real measurement. Fill in `status` (`pass`, `fail`, `skip`), role-based reviewer, UTC `observedAt` and an opaque evidence reference. Manual kinds are `manual`, `xctest-manual`, `unity-manual`. Native result formats are not parsed; the reviewer records the outcome. Measurements such as latency need a unit, protocol, device and acceptance threshold in the scenario. The CLI doesn't independently calculate performance from raw traces.

**Playwright option.** Put a native JSON reporter path in `technical.playwright`. Before running, label each required test `[gate:ID]` and set `metadata.releaseEvidence` in your project config to `{build,environment,source:'playwright',project,protocols}`. Use the build and browser fingerprint actually under test; `project` is the exact Playwright project name and `protocols` is the gate ID → hash map from `review.lock.json`. See the [example](../playwright.config.mjs). Use one mandatory test per gate, one project/environment per input, and the [JSON reporter](https://playwright.dev/docs/test-reporters#json-reporter). A failed first attempt stays a failure. Skips, interruptions, mismatches and contradictory matching results do not establish success. The tool cannot infer tests or requirements left out of the plan.

**trials.json → trials.** Copy `studies[].trial` for one adult's first attempt on one task. Never enter names, email, exact age, account IDs, ad IDs, contact details, face images or identifiable notes. Do not include minors. Confirm adult status separately from the optional age band. Require `adult: true`, `consent: true` and `source: "observed"` at observation time. Keep each ID and evidence reference random, short, unique and unrelated to the person. Use ASCII letters, digits, periods, underscores and hyphens; start with a letter or digit. Use a new reference for every observation, including each side of a pair.

- Times: UTC such as `2026-01-01T12:00:00Z`. The latest applicable start time wins. Future observations are rejected against the reviewer's clock. Keep clocks aligned.
- Age: self-reported `18-24`, `25-39`, `40-59`, `60+`, or `unknown`. Unknown age never counts toward a named band. Experience: `first-time`, `occasional`, `regular`, or `unknown`. Never infer age from a voice or appearance.
- Steps: `unaided`, `help`, `abandoned`; explicitly mark every later step `unreached` after abandonment. A partial record is unknown, not abandonment. Optional notes should describe an action, not a person. Keep notes private.
- `comprehension`: ask them to show or explain what changed; record `understood`, `misconception`, or `not-asked`. Unasked responses leave the corresponding check unverified.
- `usefulness`: `useful`, `not-useful`, `unclear`, `not-asked`. The review flags concerns separately. `returnIntent`: `would-return`, `would-not-return`, `unsure`, `not-asked`. These are optional self-reports, not adoption, retention, or evidence of general sentiment.

Use one trial per person per task in each study. IDs and references catch obvious duplication, **not identity fraud**. Counts are records, not unique people across tasks. Minimize retention, avoid sharing small cells and keep all outputs private. There is no general PII detector or safe-publication mode.

## 4. Review the evidence

```sh
node review.mjs private-data/bundle.json
node review.mjs private-data/bundle.json --json
node review.mjs private-data/bundle.json --out private-data/review.md
```

The default is Markdown to stdout. `--out` never overwrites. Input paths use simple relative names below the bundle directory. No external URL fetches. Put the build and reports in that private folder, not a public repository.

Read the highest-priority unresolved item first. **FAIL** means a matching failure or missed threshold. **UNVERIFIED** means you need more or different evidence. Both cause **HOLD**. A declaration or exclusion is not a passed test. **READY FOR DECLARED SCOPE** only describes the encoded rules. An owner still needs to check omitted risks. A changed artifact requires new proof, even under the same release label.

For the detailed private age/step report use `node study.mjs private-data/review-study.json private-data/trials.json`. It includes raw observations and suggestions, not a release decision. The [standalone technical check](release-gates.md) and [standalone paired analysis](repair.md) are diagnostics, not substitutes for this review.

## 5. Verify a repair

Before preparation, replace the feature's single-build exclusion with a requirement like:

```json
{
  "mode": "required",
  "plan": "repair-plan.json",
  "pairs": "pairs.json",
  "beforeArtifact": "before.bin",
  "minPairs": 4,
  "minImprovedRate": 0.5,
  "maxWorseRate": 0.25
}
```

Copy [the sample repair plan](../demo/repair-plan.json) and adapt it. Provide different original and candidate artifacts. Both files are hashed. The task, success criterion, steps and environment must match the study, and the after build must match the candidate. Both observations must fall within the review, study and repair windows. Use fresh observations of the two builds for a comparison. Save a schema-1 file with a `pairs` array, using `repairs[].pair` from `--forms`.

Record a random ID per adult and task, fixed pre-study experience and the order (`before-first` or `after-first`). Include both orders. Reset the starting state between trials. Don't reuse the separate discovery sample. Incomplete, mixed, duplicated or changed pairs remain unverified. A change from abandonment to help, or help to unaided, is an improvement on this task. Practice can change performance; don't treat this as proof of a causal effect, especially for first-use discovery.

## Rerun the browser fixture

```sh
npm test
npm ci
npx playwright install chromium
npm run demo:browser
node review.mjs demo-output/offline-example/review.bundle.json
```

The tests and default replay need no dependency installation. The separate live demo requires the Playwright dependency and a browser. On supported Linux setups missing system libraries, use Playwright's documented installation process. The fixture is served via local interception. The runner expects one intentional keyboard failure. It checks the machine-readable results and writes a fresh offline example. The final command deliberately returns 1.

The packaged replay is a reduced projection of a real run. [capture.mjs](../demo/capture.mjs) checks that the technical decision on the projection matches the raw report and omits absolute paths, stacks and attachments. The historical browser environment is recorded in the replay and is **not** your local machine. No real participants were recorded.
