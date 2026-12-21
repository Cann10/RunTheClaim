# Optional Codex pilot: Mac and one native Windows x64 configuration

This opt-in trial sends only one built-in toy StateInk transition to official Codex. A second isolated Codex thread reviews the proposal and a local deterministic comparator checks it. No project files are sent or modified. This is not general Codex integration or automatic repository repair.

Supported pilot installations:

- Apple Silicon macOS: official CLI 0.173.0 in the standard arm64 npm location under `/opt/homebrew`.
- Native Windows x64: official npm CLI 0.172.0 installed alongside the running Node binary. The launcher checks the exact native executable's content against a pin recorded from the valid OpenAI OpCo Authenticode-signed file, and checks its reported version. It does not use a `.cmd`/PowerShell shim, search PATH, install the CLI, or silently accept an update. Other Windows versions, architectures or layouts are not verified.

Confirm that its current login is your own personal ChatGPT Plus account, that its included quota can cover both calls, and that extra usage and automatic replenishment are off. Use the existing login; the pilot does not sign you in or read tokens.

```sh
node review.mjs --codex-pilot --confirm-plus-no-extra-usage
```

The flag attests those account and billing settings. The app-server separately checks first-party Plus and requires backend confirmation of included usage, available five-hour and weekly windows, no credit balance and no available reset credits before each turn. It does not buy, reset, or change anything. Omit the flag to see HOLD without starting the provider. Unsupported platforms or native executable layouts return HOLD. If the account, execution boundary, notification, model response, second review, or local comparator cannot be confirmed, HOLD is the intended result. No retry or fallback is attempted after a model call. Standard RunTheClaim commands remain offline.

## Observed result

On 2026-12-20, the RunTheClaim .28 CLI completed this one synthetic round trip on an Apple Silicon Mac with official Codex CLI 0.173.0. The original was HOLD; the maker proposal was received, a separate isolated Codex thread approved it while keeping the untested case at HOLD, and local comparison passed 3/3. Included usage was checked before each of the two turns; no additional credits were used. This historical Mac result does not cover Windows, real repositories, or generalized automatic repair.

On 2026-12-21, in an isolated checkout based on `6ed65dd`, a native Windows x64 candidate completed a separate real run with official CLI 0.172.0 and Node 24.22.3. Two distinct ephemeral Codex threads received only the built-in transition; the proposal reversed `A → B` to `B → A` without changing `step`. The review classified the unchanged transition and the untested claim as HOLD; the proposal and all three local comparisons passed. Exactly two turn requests and two immediately preceding allowance checks were recorded. The unmodified `6ed65dd` on that same machine correctly returned `unsupported_platform` and requested no turns. This is one live fixture run, **not** Windows-wide compatibility, provider availability, repository editing, or a blanket release approval. Only aggregate results are published; no raw provider payloads or personal account data are included.
