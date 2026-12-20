# Standalone technical checks

**A simulator result is not a physical-device result. A passing test on yesterday’s binary is not evidence for today’s.** This diagnostic is a local CLI that compares existing test results and manual sign-offs with a release checklist. It lists failures and missing evidence by priority. No accounts, network service, external data, LLM, or code-review scoring.

The standalone CLI checks declared metadata, not local binary bytes. For the stricter combined report and new source/protocol fields, use the [integrated review](review.md).

## Try it

- **Supported Node.js only (22.13.0+ in the 22.x line, or 24+):** `npm test` runs the core tests with Node’s built-in runner, without installing packages.
- **Real browser demo:** `npm ci`, then `npx playwright install chromium` once (on Linux, use `npx playwright install --with-deps chromium` if system browser libraries are missing). Run **`npm run demo:browser`**. It produces `demo-output/plan.json`, `playwright.json`, `synthetic.json`, and `review.md`.

The demo opens a fictional notebook in real Chromium. Save migration and first link pass; a deliberately mouse-only preview fails the keyboard test. Two physical-device checks remain unverified: one has only a **simulated fixture** of a simulator result; the other only has a prior-build fixture and an AI observation. `npm run demo:browser` verifies that those distinctions survive conversion and produces HOLD. Those device records are illustrative, not measurements. The command treats the intentional browser test failure as expected; an actual browser startup or regression still fails the demo checks. No actual product assets are included.

## Use your own data

```sh
node cli.mjs plan.json --playwright results.json --evidence manual.json
```

Use `--out review.md` to write a **new** file, or redirect stdout. Exit codes: **0** all declared gates PASS; **1** HOLD; **2** invalid input or I/O error. Repeat either evidence flag for additional records. Same input bytes and CLI version produce the same report, with no report-generation timestamp. Files are read locally. Use anonymous references and reviewer roles. Keep the report private.

### Checklist format (schema 1)

```json
{
  "schema": 1,
  "release": "Preview 9",
  "build": {
    "id": "preview-9",
    "commit": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "sha256": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
  },
  "gates": [{
    "id": "first-link",
    "category": "behavior",
    "priority": 1,
    "scenario": "Install fresh, open the Travel link, and see the notebook.",
    "environment": {
      "kind": "browser", "platform": "Linux", "osVersion": "6.10",
      "device": "CI x64", "runtime": "Chromium 155"
    },
    "sources": ["playwright"],
    "notBefore": "2026-01-01T00:00:00Z"
  }]
}
```

- Categories: `behavior` (visible regression), `spec` (functions and rules), `ux` (interaction and accessibility), `performance`, `save` (migration/upgrade). Priority 1 is highest; define these with the release owner. Every declared gate is blocking. Keep the acceptance condition checkable; for performance, define units, measurement protocol, and pass threshold in the scenario or linked plan.
- Replace the example identities with an immutable build ID, source commit, and SHA-256 from the exact artifact or a trusted build manifest. Use a gate-level `build` override for platform-specific binaries. `notBefore` is optional. The supplied observation timestamp must be UTC.
- Environment fields are explicit: `kind` is `browser`, `physical`, `simulator`, or `desktop`; also specify `platform`, `osVersion`, `device` and `runtime`. Extra string fields (browser channel, viewport, locale, build mode, device generation) are compared exactly too. An iPhone Playwright emulation project cannot count as a physical iPhone.

### Native Playwright JSON

Label each checked test title with `[gate:first-link] ...`. Configure Playwright `metadata.releaseEvidence = { build, environment, project }` from the **tested** artifact and runner, not from the release you later want to approve. Environment kind must be `browser`, and project must match the specific Playwright project by name. Run with the [JSON reporter](https://playwright.dev/docs/test-reporters#json-reporter) and pass its untouched JSON. One metadata/runner fingerprint per report; produce separate reports for distinct environments. The adapter uses individual attempts. A failure before a passing retry remains a failure. Skipped/expected-failing/interrupted/incomplete runs do not establish PASS. Use one mandatory tagged test per gate and project. Represent each additional test as its own gate; the adapter cannot infer undisclosed tests omitted by grep or sharding.

### Manual checks and external tools

Write `{ "schema":1, "records":[...] }`. Each record contains **gate** (id), **kind**, **status**, **build**, **environment**, **observedAt**, **reviewer**, and **reference**. For a diagnostic example, see the generated `synthetic.json` for shape. Status is `pass`, `fail`, or `skip`. Use `manual` for a human measurement and `xctest-manual` or `unity-manual` when a human transfers an observed native result. Reference a specific test record, video timestamp, or profiler capture; treat missing evidence as no record, not a pass. **This version does not parse .xcresult, Unity XML, JUnit, video, or profiler files.** `ai` is always excluded.

### What the decision means

- **PASS:** only matching admissible evidence, no unresolved failure or incomplete run. **FAIL:** observed matching failure. **UNVERIFIED:** missing, wrong build/environment, stale observation window, skipped, timing incomplete, or contradictory PASS/FAIL. All but PASS hold the release; don't resolve contradictions by choosing the latest file.
- This tool checks consistency of assertions. It does **not** hash a binary on your behalf, authenticate a report or physical device, open evidence refs, establish causality, or automatically say a build is safe. Record actual artifact hashing in your workflow (e.g. `sha256sum path-to-binary` or PowerShell `Get-FileHash -Algorithm SHA256`), protect result files, and have a reviewer check originals. The fictional browser demo hashes its actual HTML, but its commit value is synthetic.

## Release handoff template

```
Release/artifact and target environments:
Observed regression: steps, expected vs observed, evidence link + timestamp
Priority and why a user is affected:
Hypothesis (not verified):
Still unverified: device/build, missing evidence, who can run it
Out of scope for this review:
Human release decision / reviewer:
```

See [alternatives and the proposed evaluation](alternatives.md). This diagnostic does not validate local bytes or a frozen cohort policy. Use the [integrated review](review.md) for those checks. AI assistance was used in creating the code, tests, and docs; generated reports are deterministic and do not use an AI judge.

