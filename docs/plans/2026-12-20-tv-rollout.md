# Panasonic TV rollout CLI implementation plan

> **REQUIRED SUB-SKILL:** Use the executing-plans skill to implement this plan task-by-task.

**Goal:** Replace one-off update scripts with one project entry point for local checks and an explicitly opened, operator-confirmed, update-only TV session.

**Architecture:** Keep the existing Nix ZIP, tests, and isolated WebIDE preview/smoke. Use one foreground Node process and one nc transport for the session, not a daemon, IPC bridge or arbitrary debugger shell. Pin checks and ZIP to the same immutable Nix source snapshot; never accept an arbitrary archive or trust an old result link.

**Tech Stack:** Nix, Node built-ins, platform nc, Firefox OS B2G 2.1 webapps actor. No client-side changes.

---

### Task 1: Local workflow

1. Add failing command, package and validation tests in `tests/rollout.mjs`. Verify with `node tests/rollout.mjs`.
2. Add `./tv`, `tools/tv.mjs`, and the CLI package/check in `flake.nix`. Expose help, check, preview and smoke. Reject unknown syntax before opening a transport. Report the checked ZIP path, byte count, SHA-256 and version; validate the unprivileged manifest and launch path.
3. Run the tests and `./tv check`. Only the local Nix store may be used for artifacts. No host credentials, TV, changes to the existing result link or changes to the installed app.

### Task 2: One explicit connection

1. Test the transport in `tests/rollout.mjs` with in-memory streams: split frames, Unicode, notifications, remote errors, malformed lengths, disconnect and timeout. No live socket in tests.
2. Implement bounded, serial JSON frames and timeout/exit handling in `tools/rdp.mjs`. Only `./tv connect 192.168.178.63` from an interactive terminal may open one nc connection to the recorded TV on port 52222. No reconnect, credential inspection, raw packets in logs or second connection per command. Close on error, EOF, interrupt or quit.
3. Read the device description, get just the fixed app by manifest URL and check running status. Require the documented Viera/Gecko runtime and removable, sideloaded, installed packaged Jellyfin web app. Never enumerate other apps for display.

### Task 3: Update only

1. Simulate status, dry-run, cancellation, stale target, same/older version, short write, failed install and failed launch before implementing `tools/rollout.mjs`.
2. Support `status`, `deploy --dry-run`, `deploy`, help and quit in the session. Dry-run has no TV writes. Show the planned versions, package digest and potential session loss. Require explicit typed confirmation and recheck identity and version before writing. No unattended flag.
3. Upload the checked bytes in 16 KiB chunks, verify write counts and finalize before closing only our app. Bound stop/start polling. Recheck the target before installing to the same UUID. Confirm installed manifest and running list separately. Report partial failure; never retry install, reinstall, uninstall, change privileges or promise rollback.

### Task 4: Acceptance

1. Document the commands and failure recovery in `README.md`; record evidence in `docs/journal/2026-12-20-tv-rollout.md`.
2. Run `./tv check`, `./tv smoke`, CLI negative tests, simulator and ZIP/source checks. Keep deployment and hardware acceptance for separate authorization. No commit, publication or device connection in this task.

Reference: [first installation and update evidence](../journal/2026-12-20-first-tv-install.md), upstream B2G [device](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/toolkit/devtools/server/actors/device.js) and [webapps](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/toolkit/devtools/server/actors/webapps.js) actors. The firmware's debug channel is plaintext and does not authenticate the device cryptographically. Use only a trusted LAN with local confirmation.
