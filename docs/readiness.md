# Is this useful enough to release?

This is an acceptance checklist for the project, not a score for a user's app. A working demo is not evidence of adoption.

| Check | Evidence needed | Status of this private candidate |
|---|---|---|
| Cold first use | A developer using a supported Node.js version (22.13.0+ in the 22.x line, or 24+) unpacks the archive and, using only the README, identifies the blocker and an unknown cohort within five minutes without a repository, account or dependency installation. | Offline CLI test included. A fresh human first-use session remains unverified. |
| Honest replay | A real local browser run on the packaged fixture confirms the failure and both positive results. The projection reproduces the same decision and fictional observations count as zero. | Captured replay and rerun command included. |
| No false green on the test matrix | Run the regression suite from a clean extract, repeat the demo, and verify altered bytes, edited policy, wrong environments, synthetic records, missing cohorts and partial retests all block. A controlled complete case must succeed. | Automated tests included. The finite matrix is not a universal guarantee. |
| Make a useful PR check | A clean repository can use the vendored files with Node alone. Success, HOLD, malformed input and summary-write failure return the intended statuses without leaking private detail. | Local runner simulation only; no hosted Actions run. |
| Better than the current workflow | Compare the same evidence with a [manual and AI baseline](alternatives.md). No additional false approvals, and less wasted review effort after accounting for setup. | Not measured. |
| Real decision | A maintainer records one real application decision changed by the report: the check that had been missed, exact build, fix or delay and retest result. Keep the record private. | Not measured. The notebook intentionally contains a defect. |
| Repeat use | A separate consenting maintainer voluntarily uses it on two actual releases, and can explain why they returned. | Not measured. No recruitment, installation counts or adoption claims. |
| Publication | Review licensing, ownership, private-data boundaries, release scope and the above results with the owner. Obtain explicit approval before publishing. | Private, not published. |

For a pilot, ask: “Which action would you have taken without the report? What did you do instead? Which step cost more time than it saved?” A decision to stop using the tool is useful evidence too. Stars are not an acceptance test.
