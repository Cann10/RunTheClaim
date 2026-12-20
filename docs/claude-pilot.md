# Optional synthetic Claude Code pilot

RunTheClaim can request one toy transition repair, ask a fresh Claude Code session for a verdict, and independently recheck the replacement with its StateInk comparison engine. It does not execute model output, send project files, or act on real repositories. It sends only generated toy data, twice at most. Default product commands remain offline.

1. Use a trusted native Claude Code executable on PATH (not a shell wrapper). Verify the selected Claude account is your personal Max subscription and confirm in Claude settings that Extra Usage is off. No API keys or alternate providers are accepted. The command line flag is your attestation, not an automatic billing-settings lookup.
2. From the unpacked candidate run `node review.mjs --claude-pilot --confirm-max-no-extra-usage`. Omitting confirmation returns HOLD without starting a provider. The adapter checks native auth status and verifies no tools, separate session IDs, and no overage in the captured successful transcripts. It neither changes billing settings nor retries.
3. PASS means the initial toy edge did not satisfy the requested reversal, the reviewer approved the replacement, and deterministic comparison passed. HOLD, including a missing transcript or unsupported CLI, means do not accept it. No general code repair or Codex integration is claimed.

The targeted CLI contract is Claude Code 2.1.332. The bundled tests use local mock transcripts. Live validation is separate.
