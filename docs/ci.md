# A read-only GitHub check

**Use the CLI's existing exit code. Send a short next action to the GitHub job summary, not the full review.** The command needs Node.js 22.13.0 or later in the 22.x line, or 24.0.0 or newer, with no installed npm packages.

## 1. Run from a different repository

Unzip RunTheClaim, then copy its entire inner `runtheclaim` folder into your repository as `tools/runtheclaim`. From the repository root:

```sh
node tools/runtheclaim/review.mjs tools/runtheclaim/demo/review.bundle.json --ci
```

It prints:

```text
## RunTheClaim: HOLD

- First blocker: Interaction or accessibility (P1).
- Finding: Observed failure or missed threshold.
- Next: Repeat the required interaction on the exact build and environment.
```

The fictional browser fixture has one intentional keyboard failure and no actual study participants. HOLD (1) is correct. There is no package install, persistence service or AI account.

To simulate the GitHub step summary locally with a fresh temporary file (POSIX shell):

```sh
summary="$(mktemp)"
GITHUB_STEP_SUMMARY="$summary" node tools/runtheclaim/review.mjs tools/runtheclaim/demo/review.bundle.json --ci
# The command above returns 1 for this fixture.
cat "$summary"
```

On PowerShell, use `$env:GITHUB_STEP_SUMMARY = (New-TemporaryFile).FullName`, run the same Node command, then inspect `$LASTEXITCODE` and `Get-Content $env:GITHUB_STEP_SUMMARY`. Remove the environment variable afterward if you want local stdout again.

## 2. Copy the workflow when you can review it

Copy [the example](../examples/github-actions/runtheclaim.yml) to `.github/workflows/runtheclaim.yml` in **your** repository. The sample uses the bundled fixture. It deliberately starts red. Don't make it a required merge check until you have a reviewed policy and the right evidence staged by a trusted pipeline.

The workflow uses `pull_request` and manual dispatch, grants only read access to contents, disables persisted Git credentials and does not install npm packages or use a cache. The Node command has literal paths, not user-controlled shell expressions. The example pins [checkout v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1) and [setup-node v7.2.0](https://github.com/actions/setup-node/releases/tag/v7.2.0) to their release commits. These are GitHub Actions dependencies, not dependencies of the CLI. Check availability before adapting the sample to other runners.

When [GitHub provides the step summary file](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-commands#adding-a-job-summary), the CLI appends one small Markdown summary. Without that environment variable, the same summary goes to stdout. The status is not swallowed:

| Exit | Status | What the check means |
|---|---|---|
| 0 | READY FOR DECLARED SCOPE | The checks defined in the frozen policy met their criteria. The release still needs a human decision. |
| 1 | HOLD | A reported failure, a missing/unverified result, a policy problem or a candidate/baseline mismatch. Planning mode is also HOLD. |
| 2 | ERROR | The invocation or bundle could not be read, or writing the summary failed. Also a failed step. |

The summary deliberately avoids names, build IDs, paths, test details, age bands, small-cell counts, notes and evidence references. It shows a category and next action. Get specific evidence locally by running the CLI without `--ci`.

## 3. Decide where actual evidence belongs

**Do not commit real participant observations, recordings or internal artifacts to a public repository.** A small summary does not keep a sensitive bundle or artifact safe if the runner can read it. This PR sample is for fictional or publication-safe inputs. For your actual release, use your local machine or a trusted pipeline that stages authorized evidence outside untrusted PR jobs, then call the same flag. Do not use the workflow with secrets or `pull_request_target` on untrusted pull requests.

A PR author can change proposed code, workflows and policy files. Review policy/lock/workflow changes and use existing CI and review controls; this tool is not a tamper-proof or supply-chain attestation. It won't fetch, build or test your product by itself.

This CLI flag and the cold-start layout were tested locally with simulated summary files. The example workflow was not executed on hosted GitHub Actions. [Allure already supports quality gates](https://allurereport.org/docs/quality-gate/). The reason to use this flag is a specific release workflow: byte-checked criteria plus behavioral observations and retest evidence, summarized without exporting the full notes. It does not establish adoption or speed relative to other tooling.
