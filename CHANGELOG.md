# Changelog

## 0.5.0-stdio.29 — Windows local connector

- Fix the native Windows fixed local subprocess connector without inheriting the parent PATH or account fields; check both maker and verifier with synthetic credentials.
- Verify native Windows Node 24.22.3; keep live AI provider verification and OS isolation out of scope.


## 0.5.0-stdio.26 (Private preview)

- Serialize archived-proof JSON as ASCII-safe escapes so PowerShell can parse the Japanese error guidance even when the native stdout decoder uses CP932. Parsed text, exit codes and the matching proof's output bytes are unchanged. Keep human guidance in Japanese on stderr.


## 0.5.0-stdio.25 (Private preview)

- Distinguish an interactive terminal, an empty/unfinished stream and a mismatched archive when replaying the fixed .23 proof. Empty/open input cannot be mistaken for a verified replay; the exact archive still has to reach EOF within eight seconds.
- Give explicit Windows PowerShell and Command Prompt steps, including where to extract the source and what exit codes mean. Keep stdin-only, no provider calls or output files and the Windows live-role guard.

## 0.5.0-stdio.24 (Private preview)

- Verify the exact separately downloadable .23 fictional locker proof from standard input. Recalculate both saved outcomes using the pinned oracle in memory; no file argument, extraction, new AI session, or provider call. A matching archive is not an identity or live-connection proof.
- Include the Readme’s linked documentation, screenshots and documented example assets in the private npm archive so the cold entry points resolve. Keep the existing live demo scope and the Windows guard.

## 0.5.0-stdio.23 (Private preview)

- Added a second local maker/verifier example: a fictional pickup locker selected by fit, availability and stable ordering, with a separately pinned eight-case oracle. Both cases launch through the same CLI; the CSV remains the default.
- Bind requests, replies and status to the selected scenario and release; a reply for the earlier example or a fix that passes just the visible example is not enough. No provider or arbitrary candidate source is executed; the Windows guard remains.

## 0.5.0-stdio.22 (Private preview)

- Added an opt-in CLI for one bounded synthetic CSV exchange with separate local maker and verifier roles. No provider is started.
- Missing or mismatched replies and incomplete evidence stay on HOLD; no writes outside the new OS temporary session. Existing offline demos remain distinct.

Private candidates only. Changelog entries do not announce a publication or tag.

## Unreleased

### 0.5.0-stdio.21 (private, predictable direction selection)

- Keep the same state order in both direction selectors even when the before export is reversed or lists states in a different order. Sort by the displayed name, then the raw ID. Keep expectations blank until the user chooses.
- Before locking, distinguish the observed direction from the intended direction. Warn when they are the same without blocking that explicit choice. The bundled examples, shared comparison rules, and offline boundary are unchanged.
- Separate recorded .20 Windows Edge browser checks from the still-unverified Windows-native CLI and version-specific checks.

### 0.5.0-stdio.20 (private, file-free first comparison)

- A standalone browser page compares the original bundled sample exports without picking a file. An explicit final-direction choice comes first. On the same B-to-A expectation, the matching pair passes; a repeated export or reversed order remains on hold.
- Mark sample and own-file evidence separately. Changing mode erases selections and results, including pending local file reads. The result puts the next action and entry for a user's own files in reach.
- Keep the original two-file browser workflow, shared decision and CLI. Only the CLI export needs Node.js. The page reads fixed data locally and does not execute StateInk, OCR, input code or any service.

### 0.5.0-stdio.19 (private offline StateInk browser flow)

- Open a standalone offline HTML to choose the before JSON, one transition, and its expected final direction using the original labels. Lock that expectation before choosing the after JSON. Changing the earlier selection discards the previous result.
- Share the exact same bounded parser, three decisions, and messages with .18's CLI. No upload, external resources, persistent storage, automatic expectation, or provider.
- Preserve .18's one-command export comparison, report, evidence and older demos. Only the selected arrow and the two saved files are in scope. No live or public integration.

### 0.5.0-stdio.18 (private StateInk export comparison)

- Compare a declared transition across two native JSON downloads directly. No custom receipt or preprocessing is required; confirm the expected after direction before reading the pair.
- Show the before direction, after direction, and preserved transition/event/endpoint attributes separately. Swapping the files, repeating one file, or lacking the selected evidence cannot produce PASS. Reject ambiguous duplicate IDs and unsupported files with an actionable diagnostic.
- Include two original synthetic-fixture downloads from the pinned StateInk UI and a static report. The CLI only reads exported data; it never launches StateInk, OCR, GitHub, a provider, or a candidate.
- Keep .17 demos, the historical PR replay, MIT and private distribution. No release or live integration.

### 0.5.0-stdio.17 (private evidence walkthrough)

- Add a fixed CSV walkthrough: 1/3 on the initial fixture, 2/3 after the scripted fix, still 2/3 for a hypothetical author statement, and 3/3 only if the separate all-blank check on the same fixed bytes records zero.
- `--demo-proof --hold-only` leaves the third check unstarted. The standalone Japanese HTML shows those stages in an offline native disclosure; opening the HTML does not run anything.
- Preserve the prior CSV missing-condition demo, StateInk public-record replay, MIT notice and private package. No provider or publication.

### 0.5.0-stdio.16 (private public-record walkthrough)

- Add one bounded StateInk PR #22 replay as an alternative to the live bundled CSV demo. `--replay-stateink` reads only the included manual transcription; it never runs StateInk, OCR, external services or the archived CI.
- A successful historical CI run is separate from the broader example HOLD (five recorded matches, one observed mismatch, one unverified). The offline report puts the missing condition and a keyboard-accessible detail link on the first screen. It does not judge the historical merge.
- Keep the .15 execution, claims evaluation, loop, and local permission boundary. No publication, model connection, Windows-native validation or competitor outperformance is implied.

### 0.5.0-stdio.15 (private declared-scope demo)

- Run the same trusted fixed CSV fixture checks, grade them against a wider three-claim scope declared before execution, and report the real before/after counts. The actual results go from 1 pass / 1 needs review / 1 unverified to 2 pass / 0 need review / 1 unverified. The all-blank case stays untested and the overall verdict is HOLD.
- `--demo-coverage` provides concise reporting, JSON or one static shareable HTML view. It runs only the included fixture. It does not run the third check, authenticate a sender, run a provider or change the existing repair loop.
- Show a static fallback in the summary viewer until JavaScript has initialized its local controls; do not rely on browser-specific detection of disabled scripts.

### 0.5.0-stdio.14 (private functional-debug candidate)

- Use the same reason order when evaluating observations and reading their saved descriptions. Do not display a known mismatch or explicit test failure as a missing check. Preserve valid unverified runner outcomes, partial data, and appropriately redacted observations.
- Refuse impossible repair/recorded-check totals consistently. The count-only CLI HTML export now matches the browser for UTF-8 BOM and duplicate summary keys. This does not authenticate any stored result.
- Do not accept another option name as a positional file or folder name. Use an explicit relative or absolute path for a name beginning with a dash. A misplaced CI flag does not append to the step summary. The offline summary viewer warns when JavaScript is disabled and points to the static sample.

### 0.5.0-stdio.13 (private saved-evidence consistency fix)

- Use the same saved-record consistency checks in summary, HTML and per-claim views. A missing observation or inconsistent totals in a full saved record now stop export instead of looking like a pass. A history cannot continue beyond an all-pass round or display a repeated version as a new pass.
- Preserve the output format for coherent older records and the display-only path for count-only summaries. This is an internal consistency check, not authentication or re-execution.

### 0.5.0-stdio.12 (final private offline candidate)

- Separate the saved browser walkthrough from the reproducible local CSV demo at the top of the directions.
- An explicit new output folder captures one reproduction as a static report, a short review summary, and a file-comparison manifest. The default and help paths do not run or write. Repeat names never overwrite evidence.
- Do not change the checker, fixtures, existing CLI, browser walkthrough, or MIT notice. Native Windows and official AI round trips remain unverified; no release or time-saving claim is implied.

### 0.5.0-stdio.11 (private MIT candidate)

- Add the approved RunTheClaim MIT license notice for 2026 Cann10, record third-party terms separately, and use the SPDX identifier `MIT` in package metadata. The source ZIP and local tarball include the license.
- Keep this candidate private. No registry publication, repository publication, tags or live provider changes. Commands, fixtures, checks and browser walkthrough are unchanged from the clean .10 RC1.

### 0.5.0-stdio.10 (private offline release candidate)

- Add a browser-first Japanese walkthrough of the fixed saved notes result. Native radio buttons switch between the five checked and six declared claims without JavaScript. Both views retain overall HOLD and the missing evidence for Clear All.
- Move the most useful nonpassing reason to the top of saved claim reports. A recorded mismatch takes priority in a mixed result; unverified counts remain visible. Named labels in the bundled report are for its fixed synthetic example only; private IDs stay hidden by default.
- Add an offline release check for the fixture-derived browser entry, trusted local demos, and a clean local package. Prepare contribution/issue/privacy guidance and a dormant Windows/Linux sample. No hosted workflow, license adoption, public release, or live provider integration is implied.

### 0.5.0-stdio.9 (private quickstart candidate)

- Start with `--quickstart` and the exact bundled notes coverage record. This is read-only; it does not run the app, check, or vendor CLI. Exit 0 is a successful preview, while the example still has 5 passing claims, 1 unverified claim, and an overall HOLD.
- Add `--quickstart --report new-file.html` to save the same static Japanese report without preparing JSON. Refuse changed or missing example bytes and never replace an existing file.
- Add a source-only offline release smoke for the preview, two fixed local demos, and offline Codex preflight. A test or package pass is not permission to publish, nor proof of provider integration.

- Frozen .9: Linux/Node 22.22.0 (npm 10.9.4) and 24.24.0 (npm 11.21.3), each 141 tests, one pack test and four fixture smoke checks. A separate macOS arm64 check used Node 26.13.1 for the direct CLI and bundled HTML; it is not a macOS npm cold install. No Windows native, hosted CI or live provider test is implied.

### 0.5.0-stdio.8 (private per-claim report preview)

- Add a static per-claim HTML view for saved claim results and loop audits, including first and last recorded results when the checks and declared scope agree. A recorded pass only covers that claim and tested scope.
- Add copyable PR text without IDs, inputs, logs or any posting. The full HTML hides claim IDs unless explicitly requested for local viewing. Saved data is not rerun or authenticated.
- The bundled coverage example runs five passing checks; one declared claim is left unverified, so the result is HOLD. Keep the previous notes/CSV demos, count-only report and offline Codex preflight unchanged.

### 0.5.0-stdio.7 (private Codex preflight preview)

- Add an opt-in `--codex-preflight`: compare 11 bundled report and test files with the .6 reference bytes. This offline check never starts Codex or checks sign-in, account allowance, or live connectivity.
- Keep official Codex explicitly UNVERIFIED even when bundled files match (exit 1); missing or changed files exit 2. Preserve the .6 fixtures, checks, scripted demo, HTML and packaged aliases.
- The dedicated macOS initialization was verified separately with networking blocked. The official sign-in and real model round trip were not confirmed for that route; the active trial adapter is not bundled.

### 0.5.0-stdio.6 (private offline-report candidate)

- Export the real bundled CSV run as a one-file, Japanese before/after HTML report. The fixture and independent checks are unchanged, and the repair is scripted.
- Turn a saved result into an offline summary without rerunning it or claiming it is authentic. General input contributes only bounded counts and status; no raw evidence, identifiers, program output or paths are rendered.
- Reports use no scripts, external assets or web requests. Existing report files are never replaced; command exit behavior distinguishes a completed export from a verified run.

### 0.5.0-stdio.5 (private compatibility correction)

- Fix the declared Node.js minimum: 22.13.0+ in the 22.x line, or 24.0.0+. A Mac trial on 22.12.0 showed that the previous version's stable permission flag was not available there. Node.js documents the [stable flag starting at 22.13.0](https://nodejs.org/download/release/v22.13.0/docs/api/cli.html#--permission).
- Reject unsupported Node.js before opening a manifest, starting a check or creating an audit. No fallback changes the existing permissions. Use `node --version` to check the runtime, and `node review.mjs --version` to identify the package.
- Exercise version boundaries in the test suite and include the declared 22.x minimum and Node.js 24 in the CI matrix. The workflow has not been run on GitHub.

### 0.5.0-stdio.4 (private runtime candidate)

- Added `--demo-runtime`: a bounded offline example records a real child process exception and nonzero exit; a prepared fix passes both original checks on a different artifact.
- Transport errors, missing dependencies, restricted permission, ambiguous exits and timeouts remain unverified rather than becoming an automatic repair request.
- New trusted checks report when a named application function was called versus when a check failed without clear provenance. Older records can still be read; an older or ambiguous exception no longer triggers automatic repair. Nothing changes the permissions of the existing stdio checker.
- Same private package and alias; no npm registry, external model integration or telemetry.

### 0.5.0-stdio.3 (private candidate)

- RunTheClaim is the display name. The local tarball and primary command use runtheclaim; feature-evidence remains a compatibility alias.
- Renamed the example workflow and editor task labels. No format, test policy, demo assets or previously captured evidence changed.
- Verified in fresh Linux workspaces with Node.js 22.22.0 and 24.24.0: 104 tests, the offline package smoke test, and the local .tgz demo. This is not a hosted CI run, a vendor integration or a public release.
- Retains private and UNLICENSED settings. The source copyright owner and publication license have not been decided.

### 0.5.0-stdio.2 (private candidate)

- `--init-claims` accepts an optional `--export` before `--case`. New checkers can target a named function, even when there is no `run` wrapper. Setup never imports a project.
- New checkers annotate an absent or non-callable export with `probe: {status:"missing", cause:"missing_export"}`. The optional cause is the only new field accepted for missing probes in schema 1. Old evidence still reads; older readers will hold this new diagnostic as invalid rather than passing it. Recreate old scaffolds in a fresh folder to pick up the new behavior. No evidence is migrated or reused across changed checks.
- A real exception stays REVIEW, a match without a self-test stays UNVERIFIED, and a missing behavior connection stops before any repair request. A single pass now calls out its limited scope.
- Tested offline on Linux with Node.js 24, including the original 95 tests and nine new cases. No live AI client or human-trial claim.

### 0.5.0-stdio.1 (private candidate)

- Added explicit local stdio execution, a scripted smoke example, and optional progress separate from the saved audit. Vendor connections are not bundled or confirmed.

- Document the bring-your-own-client boundary and three live-worker pilots. The shipped demo is still scripted.
- Clarify Node.js support, the repair budget, early HOLD and what the audit retains.
- Prepare contribution and issue-report templates. Added private claim setup and a saved-result summary. No dependency changes.

## 0.5.0 (private candidate)

- Added claim checks against an independent observation and a bounded repair loop with a replaceable maker.
- Added a Japanese-first demo with English output, opt-in local audit, and a locally packable CLI.

## 0.4.0 (private candidate)

- Added a scoped build-review CLI and a read-only CI summary with evidence details kept local.
- Retained explicit HOLD for missing or stale evidence.

