# Panasonic rollout CLI — 2026-12-20

Implemented the [rollout plan](../plans/2026-12-20-tv-rollout.md) in the app worktree. See the [operator guide](../../README.md#vorhandene-tv-app-aktualisieren) for commands and recovery. No deployment, device connection, real credentials or changes to the TV app package.

## Evidence

- Reused the Nix build and Firefox VM. The launcher executes Node from a Nix source snapshot; the checked ZIP is taken from the build output, not the existing result link. The only configured destination is the known TV; no daemon, open debug console or reconnect loop.
- The previous approved update and upstream B2G 2.1 [device](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/toolkit/devtools/server/actors/device.js) and [webapps](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/toolkit/devtools/server/actors/webapps.js) actor sources inform the protocol. The new implementation has not contacted the Panasonic. A runtime or manifest mismatch must stop deployment; do not bypass the guard.
- Verified on aarch64-darwin: CLI syntax and help, negative arguments, packaged Nix checks, rebuild and ZIP integrity. The unchanged 0.5.0 package is 661415 bytes, SHA-256 `91cea4f6c4e96a2acf15f414d15d01cf1eb3da9de5dafd2d0d4b91f00fef7230`.
- `tests/rollout.mjs` covers partial Unicode frames, events, redaction, malformed input, disconnects, timeout, read-only dry run, cancellation, wrong targets, changed versions, numeric version ordering, upload counts, stop timeout, installation and launch failures. Additionally ran the real interactive Node CLI in a local pseudo-terminal with a synthetic stdio process **instead of nc**, including status, dry run and simulated 0.3.0 → 0.5.0 update. The fake receiver compared the reassembled upload byte-for-byte to the Nix ZIP.
- Reproduced the previous intermittent smoke failure: server field selected but windowFocus=false, outline 0px. The test now waits at most five seconds for document focus, requesting activation of only the waiting VM window via Openbox/xdotool. Focus and style assertions remain in place. Two consecutive `./tv smoke` runs passed after this change. Not a guarantee against all VM scheduling issues.
- The workspace spec validator targets the separate home-manager checkout (six ADR filename errors and two missing PRD fields), not this app. Checked the app plan and relative links separately.

## Boundaries

The debugger uses plaintext on the trusted LAN; the version and identity checks are safeguards, not device authentication. Interrupted installs have unknown state until inspected. The CLI never retries an install or rolls back. Startup checks the running list, not renderer visibility or playback. Data retention, approval timing, real actor responses and the app's first login after upgrade still need a separately approved device test.
