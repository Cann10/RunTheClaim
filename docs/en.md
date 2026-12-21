# RunTheClaim

**Don’t take “done” on faith.**

**AI builds. AI checks. You decide.**<br>
[日本語](../README.md)

Building solo and can't review every line? **Run the behavior and check the evidence, beyond reading a diff.** Tie each declared “done” claim to a check you control.

**Before running:** Use `--connect` only with a reviewed maker, candidate and fixed check in a disposable workspace without secrets. No shell and an explicit child environment do not mean OS or network isolation. Native Windows `--connect` was verified with the fixed local fixture in .29. This is not a new live provider integration. [Safety and logs](../SECURITY.md) · [Privacy and limits](privacy.md).

## Start here

- **Watch a 30-second example:** [recording of bundled tests](demo-ja.gif) (scripted maker and verifier; real test execution).
- **Try without Node.js:** [download the source ZIP](https://github.com/Cann10/RunTheClaim/archive/refs/heads/main.zip), extract it, and open `RunTheClaim-main/docs/compare-stateink-browser.html` in a JavaScript-enabled browser.
- **Read the limited live-provider evidence:** [Claude Code on Windows](claude-pilot.md) · [official Codex on Mac](codex-pilot.md). Both are narrow synthetic trials, not general repository repair.

## One missing check: see it without running anything

Download and extract the source ZIP above, then open `RunTheClaim-main/docs/csv-proof-walkthrough.html`. This [Japanese browser walkthrough](csv-proof-walkthrough.html) displays real saved results from the bundled CSV; the controls only reveal details. Two observed passes leave the third all-blank case unverified. An author's hypothetical “done” changes nothing. The exact same fixed version passes the declared three-case scope only after a separate run actually returns zero for the all-blank case.

```sh
node review.mjs --demo-proof --report csv-proof.html
```

Run from the extracted directory with Node.js 22.13.0+ in the 22.x line or 24.0.0+. No install or AI account. The repair is scripted. The last step adds only the third observation; it retains the earlier two observations on the same version. Omit the last run with `--demo-proof --hold-only` (HOLD, exit 1). Use `--demo-proof --en` for English console output. [Exact scope, files and exit codes](csv-proof.md).

Other example: [saved notes walkthrough](claim-coverage-try.html), display only.

## Run it locally: 2 passing checks can still mean HOLD

Use Node.js 22.13.0 or later in the 22.x line, or 24.0.0 or newer. In the extracted source folder, with no package install or AI account:

```sh
node review.mjs --demo-coverage --report csv-coverage.html
```

Open the generated Japanese `csv-coverage.html`. The original fixture raised a TypeError on a blank field, then both checks passed on a prepared version under the same checker. The third declared condition, **all fields blank returns 0**, was not tested, so the whole example stays **HOLD (exit 1)**. Exit 1 is the expected verdict even after successful export. The repair is scripted. For English console output, use `--demo-coverage --en`. [Scope and exit codes](coverage-demo.md).

Native Windows .28 reproduced the offline CSV HOLD (exit 1), the added-check PASS (exit 0), and the bundled offline smoke (exit 0). [Measured Windows scope and limits](windows-native-smoke.md). Live official Codex, Claude Code or Orca round trips for this CSV example remain unverified. Human time savings and full system safety have not been measured. For a three-file receipt covering only the two executed CSV cases, see [the separate reproduction command](reproduce-offline.md).

## Compare two original StateInk JSON exports

**Try without a file or terminal.** Open the standalone Japanese HTML, or extract the ZIP and open [docs/compare-stateink-browser.html](compare-stateink-browser.html). Select the bundled example, lock B → A, and compare the matching example. All three checks pass. Compare the same before export twice and one check instead needs review. This runs the same data comparison as the CLI on two bundled exports; it does not run StateInk or OCR.

**Compare your own exports.** Switch to your own files, select the before export, then lock one transition and the expected direction before choosing the after export. The endpoint menus keep the same name/ID order even when the arrow is reversed. The draft shows the recorded direction and your intended direction separately before you lock it. Switching modes clears the selection and result. A browser with JavaScript enabled is enough; no Node.js, AI account, uploads or persistent storage.

**Save a separate HTML report.** Use a compatible Node.js version. The ZIP also includes the original exports from StateInk's JSON download button. From the extracted source folder:

~~~sh
node review.mjs --compare-stateink demo/stateink-comparison/before-stateink.json demo/stateink-comparison/after-stateink.json --transition qa-link --expect qa-b qa-a --report stateink-comparison.html
~~~

Declare the intended **after** state IDs before comparing, in FROM TO order. A PASS is limited to one transition and three checks: original direction, final direction, and unchanged transition/event/endpoint states. Using the same file twice or swapping the pair stays on hold. Only the CLI needs Node.js. An exported result HTML is display-only; opening it does not run another comparison. No program from the input files, StateInk, OCR, or AI runs. [Scope and commands](stateink-compare.md) · [Saved Japanese report](stateink-comparison-demo.html).

## A public project example without running it: StateInk

```sh
node review.mjs --replay-stateink --report stateink-report.html
```

[StateInk PR #22](https://github.com/Cann10/StateInk/pull/22) had a successful CI workflow; the reported arrow directions were 1/3. Direction correction was outside that PR. The included, manually transcribed record yields 5 recorded matches, 1 needs review, and 1 unverified under **additional acceptance criteria**, so the overall result is HOLD (exit 1), even after a successful export. No StateInk, OCR, CI, GitHub request or AI is run by this command. [Read the saved report](stateink-pr22.html) or [see the evidence boundaries](stateink-pr22.md).

## Run two separate local roles on a fixed example

`node review.mjs --demo-ai-scenarios` lists the bundled tests. `node review.mjs --demo-ai-loop --case locker` starts the fictional pickup-locker example; omitting the case keeps the previous CSV example. The maker receives one mismatch and a restricted data format. On passing the preset checks, a separate verifier can recompute and confirm the findings. Without a valid reply or independent confirmation the result stays on hold; it never starts an AI provider. The role workflow does not support Windows. [Commands and boundaries (Japanese)](ai-roundtrip.md).

### Recheck the separate archived synthetic locker proof

Archived evidence replay requires an authorized copy of the original archive, which is not distributed with public source or npm. It does not run a model or authenticate the actors. [Commands and verdicts](archived-ai-evidence.md).

## Compare recorded evidence first, without running code

Use **Node.js 22.13.0 or later in the 22.x line, or 24.0.0 or newer**. Check with `node --version`. The CLI stops before any checks start if Node.js is unsupported. Run from the extracted folder:

```sh
node review.mjs --claims demo/claims/fixed/claims.json --en
```

This reads the bundled fictional record. It does not run the app or its checks. If you do not trust a candidate, do not run it and use comparison-only mode; inadequate evidence remains HOLD. Keep raw JSON private and use [the reduced summary](first-run.md) when sharing.

**See the report without running checks:** Extract the ZIP, open `docs/result-view.html` in your browser, and select the HOLD sample. It displays a saved result only.

**30-second demo: “Saved.” Reopen the app and the note is gone.**

> Final | 6 claims: 6 passed, 0 need review, 0 unverified<br>
> 1 repair, 2 checks. You decide whether to accept the result.<br>
> Demo: scripted roles, real local test runs.

From the extracted `runtheclaim` folder, with Node.js 22.13.0 or later in the 22.x line, or 24.0.0 or newer:

```sh
node review.mjs --demo --en
```

The bundled demo runs real local tests on the notes example and uses scripted roles and a prepared fix. No package install or paid API is needed.

![The verifier catches a missing note, sends the discrepancy back and retests the fix before reporting the result.](demo.gif)

*A 30-second recap of the audit log. The default demo prints just the three lines above.*

**Read a runtime result without reading a terminal log**

```sh
node review.mjs --demo-runtime --report run-report.html
```

Open the resulting Japanese report in a browser. The built-in blank CSV field raises a real `TypeError` (application exit code 1), then the same independent checks confirm two labels after the **scripted** repair. Both tested cases pass; this is not a guarantee about other inputs. The report has no scripts or remote assets. See the [example report](runtime-report.html) or [export a saved record without running it](report.md). Use `--demo-runtime --en` for English console output.

## Set up your first check

Keep the real name of an existing standalone export. Choose the claim, input and expected output:

```sh
node review.mjs --init-claims my-check --export trimLabel --case "Trim a label" "  Latte  " "Latte"
```

This is setup only. It does not look up or run your project. [Place one trusted standalone module and record a real check](first-run.md#english). A missing function is an unverified connection, not proof of an app error. A real exception or wrong value needs review. Even a matching value stays unverified without a recorded self-test. One matching sample cannot rule out a constant return or a meaningless self-test. Try another input with a different expected result.

## What earns a pass

1. **Run it:** check the declared behavior, beyond the maker's self-test.
2. **Match the claim:** compare expected and observed behavior on the exact artifact.
3. **Repeat the check:** keep the criteria unchanged after a repair.
4. **Keep it independent:** the maker does not control the checker or criteria.
5. **Keep a record:** retain artifact, checker and policy digests and the observed status.
6. **Keep gaps visible:** missing evidence stays unverified.

Three separate live-worker pilots retested real repairs: labels went from 3/4 to 4/4, expense CSV from 4/7 to 7/7, and room booking from 5/8 to 8/8. The packaged CLI did not launch these workers. [Results and limits](live-pilot.md)

## See what changed

To keep a record, supply a new filename when you run the demo. The terminal summary for this command is in Japanese. Existing files won't be overwritten.

```sh
node review.mjs --demo --audit audit.json
```

Open `audit.json` to trace how **1 pass, 4 to review and 1 unverified** became 6 passes. The verifier runs the same checks both times.

- **REVIEW: save.** The builder's test passes when it sees `Saved`. But when the verifier reopens the app with the same storage, it gets `null` instead of `mint`. It sends the discrepancy to the builder and confirms that the fixed version returns `mint`.
- **UNVERIFIED: clear.** The verifier found zero notes left, but the builder supplied no self-test. The builder adds one and the verifier checks again. Missing evidence doesn't prove missing functionality.
- **PASS: count.** Add two notes and the app reports two. A pass applies only to the condition tested.

<details>
<summary>See the three other findings and compare the recorded runs</summary>

- **Search**: Searching for `MINT` missed `mint`.
- **Export**: Calling `toMarkdown()` on a string threw a `TypeError`.
- **Pin**: The builder's test called a function but made zero tracked comparisons.

Run these separately to check the saved reports against each implementation. The first exits 1 (hold), the second 0 (pass). The `--claims` command doesn't run the app.

```sh
node review.mjs --claims demo/claims/broken/claims.json --en
node review.mjs --claims demo/claims/fixed/claims.json --en
```

</details>

## When does it stop?

The default is one initial check and up to three repairs and retests. This is a starting budget, not an optimum or a cap on a provider's bill. The loop returns **HOLD** for human review if it cannot verify the work. It stops earlier if:

- The same implementation returns, the findings persist without progress, or a resolved issue recurs.
- The verifier can't produce a behavior record or the agreed checks change.
- A required permission is missing, an adapter fails or time runs out.

## Connect your project

Swap the `maker` function in `runLoop` without changing the checker or criteria. [Two scripted builders](claims.md#handoff) pass the same six checks, one after a repair and one on its first attempt.

[Try the opt-in CLI connector](stdio.md) with a scripted local program and a real independent test, including a retry and a HOLD case. It writes candidate files only to a new staging workspace, not to your existing repository.

Follow the [integration guide](claims.md) to connect a builder and a verifier to `runLoop`. Decide upfront what counts as working. Checks can't find every stub or unavailable API in untested code. A pass doesn't merge or publish anything.

### All executed tests can pass while a claim remains unverified

Open `docs/claim-coverage-demo.html` in the extracted source. In the bundled notes example, five checked claims pass while the untested Clear All claim stays **UNVERIFIED**. The overall result is **HOLD**.

Run `node review.mjs --claim-report saved.json claim-report.html` to see the saved claim rows, or `node review.mjs --pr-summary saved.json --en` for copyable PR text. Neither reruns tests, authenticates the record, or posts anything. [Formats and privacy](claim-report.md).

### Before connecting Codex (optional)

From the extracted package, run `node review.mjs --codex-preflight --en`. It checks the bundled CSV report and test files against their reference bytes, not live connectivity. It never reads credentials/settings, launches the vendor CLI or contacts the provider. The connection remains **UNVERIFIED** (exit 1) even when all bundled files match. [What the preflight checks](codex-preflight.md).

### Cost and client connections

The tool is intended to be free. Local checks and results require no shared API key, developer-operated execution server or proxy. If you connect your own Claude Code, Codex or API client, your provider may charge for its use and receive the selected inputs. It handles its own credentials. Do not pass keys to this tool. Review what's sent before enabling a client. [Integration design](connect-local.md). No tested vendor adapter is bundled. Costs have not been measured. [What still blocks publication](publication-readiness.md).

Use the latest patch of a [supported Node.js LTS](https://nodejs.org/en/about/previous-releases). The 22.x minimum is set by the [stable permission flag](https://nodejs.org/download/release/v22.13.0/docs/api/cli.html#--permission). Earlier builds were checked on Linux with Node.js 22 and 24. See the [changelog](../CHANGELOG.md) for the tested scope. You don't have to upgrade the app being checked. Source is published on GitHub, not on npm.

<details>
<summary>Try the local npm package</summary>

Run this from the directory containing `runtheclaim-0.5.0-stdio.28.tgz`. To build it from source, run `npm pack` in the `runtheclaim` folder first.

```sh
npx --offline --yes --package=./runtheclaim-0.5.0-stdio.28.tgz runtheclaim --demo-coverage --en
```

Exit 1 means the bundled case correctly stays HOLD: two checks passed and the third was not run. For a local HTML report, replace `--en` with `--report csv-coverage.html`; this report mode does not accept `--en` in the same command. Check `node --version` before running: Node.js 22.12.0 is too old; use Node.js 22.13.0 or newer in the 22.x line, or Node.js 24 or newer. Use `runtheclaim` as the command. The old `feature-evidence` name is an alias in a local tarball. The tarball is for running the CLI. Use the source checkout for the viewer, GIFs and stable use of generated check files. The historical proof ZIP is not included.

</details>

Separate build review: [User observations](review.md) · [CI example](ci.md) · [Alternatives](alternatives.md)

AI assisted with implementation, tests and documentation.

## License and distribution status

The RunTheClaim license notice is [MIT (2026 Cann10)](../LICENSE). [Third-party terms](../THIRD-PARTY-NOTICES.md) are separate. Public source is available on GitHub. The package is not published on npm.

### Optional Codex pilot on Mac
See [the synthetic-only Codex pilot](codex-pilot.md) for the isolated, opt-in trial. Standard offline commands do not start a provider.
On 2026-12-20, the official Codex CLI 0.173.0 passed this one synthetic transition trial on an Apple Silicon Mac, including a separate review thread and a 3/3 deterministic recheck. This is separate from the Windows Claude Code trial and does not cover native Windows Codex or general repository repair.
