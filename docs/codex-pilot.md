# Optional Codex pilot for Mac

This opt-in trial sends only one built-in toy StateInk transition to official Codex. A second isolated Codex thread reviews the proposal and a local deterministic comparator checks it. No project files are sent or modified. This is not general Codex integration or automatic repository repair.

Use Apple Silicon macOS with the official Codex CLI 0.173.0 installed in the standard arm64 npm location under /opt/homebrew. Confirm that its current login is your own personal ChatGPT Plus account, that its included quota can cover both calls, and that extra usage and automatic replenishment are off. Use the existing login; the pilot does not sign you in or read tokens.

```sh
node review.mjs --codex-pilot --confirm-plus-no-extra-usage
```

The flag attests those account and billing settings. The app-server separately checks first-party Plus and requires backend confirmation of included usage, available five-hour and weekly windows, no credit balance and no available reset credits before each turn. It does not buy, reset, or change anything. Omit the flag to see HOLD without starting the provider. Windows and other unverified layouts return HOLD. If the account, execution boundary, notification, model response, second review, or local comparator cannot be confirmed, HOLD is the intended result. No retry or fallback is attempted after a model call. Standard RunTheClaim commands remain offline.

## Observed result

On 2026-12-20, the RunTheClaim .28 CLI completed this one synthetic round trip on an Apple Silicon Mac with official Codex CLI 0.173.0. The original was HOLD; the maker proposal was received, a separate isolated Codex thread approved it while keeping the untested case at HOLD, and local comparison passed 3/3. Included usage was checked before each of the two turns; no additional credits were used. This result does not cover Windows native Codex, real repositories, or generalized automatic repair.
