# When to use something else

RunTheClaim is a local consistency check for an exact release, a small study and an optional paired retest. It is not the first way to combine evidence or set a release rule. These are comparisons with documented features, not a head-to-head speed or accuracy benchmark.

| If the problem is… | Consider | What this CLI adds, if anything |
|---|---|---|
| Running and debugging browser tests | [Playwright's reporters](https://playwright.dev/docs/test-reporters#json-reporter) and [Trace Viewer](https://playwright.dev/docs/trace-viewer) | Keep the runner. The CLI reads tagged JSON results alongside observations from the same declared candidate. It can't replace a trace. |
| Enforcing CI conditions | [Allure Report 3 quality gates](https://allurereport.org/docs/quality-gate/) support environment requirements, metrics and custom rules. | Extend Allure if that suits your team. Here you get a specific local policy for artifact bytes, required cohorts and paired task outcomes without writing a custom integration. |
| Recruiting or recording a study | [Maze panel filters](https://help.maze.co/articles/7642199056-available-targeting-filters-when-recruiting-participants-from-the-maze-panel) and [Maze App Tests](https://help.maze.co/articles/2710830818-app-tests) cover recruitment targeting and mobile session recording, including beta apps. | Use Maze for those needs. This CLI assumes you already have consented observations. It needs no recording app and stays local. It does not recruit, record or infer demographics. |
| Interpreting confusing behavior | A reviewer, a spreadsheet or a careful AI prompt | A human can ask follow-ups. An AI can suggest hypotheses. The CLI makes the denominator, failed prerequisites, device and protocol rules reproducible. No superiority over an equivalent script or prompt has been measured. |

## Fair comparison

Give a spreadsheet reviewer and an AI reviewer the same anonymized fictional cases, manifest, expected gate definitions, output format and evidence. Include a changed binary under the same version, a simulator result for a physical target, AI-only “participants”, duplicate references, one missing age band, an edited goal, a skipped attempt, contradictory results, a true scoped pass and an actual failure. Randomize order. Do not send private participant data to an AI service.

A useful baseline prompt:

> You are reviewing this candidate for the listed requirements only. Match exact build, environment, time window and task protocol. Exclude synthetic, AI, unconsented and duplicate records. Keep age unknown separate. Identify the first blocking check, affected step, evidence reference and next action. Report what remains unverified; do not approve release.

Compare first the number of false approvals, misses, incorrect denominators and references that cannot locate the deciding item. Then measure elapsed reviewer time, including setup, evidence preparation and corrections. Use another release to check whether the workflow is worth repeating. No baseline timings, product outcomes or adoption results are claimed.
