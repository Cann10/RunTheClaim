> This is the standalone diagnostic. In the [integrated review](review.md), both orders and at least four matched pairs per required cohort are mandatory when testing a repair.

# Check whether a specific repair changed what people did

Rather than asking for another opinion after changing the UI, define the same success criterion, run it on both builds, and line up the observations. This is **repair verification**, not proof of a causal effect.

## Collect

1. Use `demo/repair-plan.json` as the plan template. Set build IDs, commits and artifact digests for the before/after builds, environment, task text, ordered step IDs and success criterion. Do not revise the success criterion between variants.
2. Run `node repair.mjs plan.json --worksheet` before the first session. Put an unfamiliar participant in the same starting state on each build, note the task protocol identifier at both runs, and collect two separate results. Pick which build they do first in advance; alternate order when practical. Use neutral instructions and the same controlled rules for hints. Different stimuli should be comparable, e.g. two equally familiar pairs of shapes; do not change the task.
3. Capture one pair per participant **per task**. Use random private pair IDs, optional self-reported adult bands and pre-study experience; don’t record any name, exact age or other identifiers. Confirm both adult status and consent with `adult: true` and `consent: true` on each side. Use distinct anonymous evidence labels without spaces. Record both build identities, UTC times, settings and anonymous evidence references at run time. Keep the participant’s experience bucket the same even after their first trial.
4. Run `node repair.mjs plan.json pairs.json` and inspect what got excluded, the order split, the paired directions, and evidence for a concretely observed point of friction. No unmatched trial is treated as a failure or a success.

## File shape

`demo/repair-pairs.json` is a synthetic template with schema 1. A pair has `id`, `task`, `order` (`before-first` or `after-first`), and `before` and `after`. Each leg uses the [trial format](review.md#3-record-checks-and-real-sessions) **without** `id` and `task`, plus its own `protocolHash` from the worksheet. Record at observation time, not after editing the plan. Do not relabel old sessions with newly generated hashes. Two internally consistent records are not independent proof that someone actually ran the task; the tool checks the supplied metadata, not videos or device attestations.

## Interpreting the counts

A movement from abandoned → help → unaided counts as improved; a move down is worse. Identical outcomes count as same even if they made a different mistake: read the step notes. Counts are shown by age band and test order, not a ranking; **n=0 stays unverified**. Keep small cohorts and trial notes private.

A second run can be easier simply because the person learned the task. Counterbalancing orders makes that influence visible but does not erase it. Especially for first-time discoverability, use separate comparable first-time groups before making an improvement or audience claim. No retention, causality, or real participant results are claimed by this demo.

## The alternative is an AI prompt or a spreadsheet

Give an AI or a spreadsheet reviewer exactly this worksheet and the same evidence, without withholding errors from the baseline. Include complete, incomplete, older build, changed protocol/criterion, wrong device, contradictory order and synthetic pairs. Ask for matched IDs and results by outcome and cohort; compare denominator errors, false matched pairs, time and stable repeatability. An AI can help suggest why a step was difficult and write next-test ideas; the CLI gives a reproducible rule for which pairs can count. Neither can replace observation, and the proposed comparison has not been run.

