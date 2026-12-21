# GitHub Actions and interactive rollout — 2026-12-20

## Decision and evidence

Use hosted builds and a local, interactive LAN handoff, not a remote debugger port or an unattended installation. The existing [update protocol](2026-12-20-tv-rollout.md) requires physical approval plus a typed version. GitHub does not get TV credentials, a tunnel or an installation command. The direct developer workflow remains separate; GitHub verification is not a global enforcement boundary.

Read-only GitHub checks found RobinOnHisOwn/jellyfin-firefoxos private, Actions enabled, main at 5c38a02 and not protected, no workflows, environments or repository runners. This supersedes older notes about a missing remote. Organization runner visibility returned 403; availability and LAN access are unknown. No settings changed. A trusted reviewer still needs to check main and the workflow: the artifact digest establishes byte equality, not author identity.

- [Workflow](../../.github/workflows/tv.yml): SHA-pinned checkout, install-nix-action and upload-artifact; contents read only. CLI 2.4.0 from pinned nixpkgs, app inputs from devenv.lock. PRs targeting main and pushes to main run on Ubuntu. Only explicit dispatch on private main with the matching version also runs the isolated Firefox smoke on macOS ARM and uploads one unwrapped ZIP for seven days. The final step compares the upload digest with the file and prints the run-specific operator commands.
- [GitHub verifier](../../tools/github.mjs): fixed github.com repository, successful manual run, exact workflow, private source, current main SHA and current run attempt. Require one live raw artifact with matching versioned filename, size and SHA-256. Never unpack or execute downloaded code. The local CLI holds the matching checked bytes in memory for the session. A new run or main change after session entry is not polled. Reopen to recheck.
- [Instructions](../../README.md#github-actions--tv): verify is read-only and never opens a TV session. Rollout repeats verification before connecting; it does not deploy until the normal TV and operator confirmations.

## Local verification

Actionlint 1.7.12, devenv test, CLI help/check, isolated Firefox smoke, git diff whitespace and app-source checks passed on aarch64-darwin. Ran the version, packaging and summary shell steps locally with synthetic Actions variables: wrong version and upload digest rejected, expected ZIP byte-identical to the reviewed 0.5.0 package. No lock drift. GitHub fixtures reject wrong run/source/ref/attempt, stale main, expired, missing, duplicate or mismatched artifacts. A local PTY test used a fake gh and a stdio fixture instead of nc for verify, dry run and typed 0.3.0 → 0.5.0 update, comparing all received bytes to the ZIP. No TV access.

Not executed on GitHub, Linux or real hardware. Hosted capacity, macOS minutes and live artifact metadata remain to be checked after human integration. Dispatch requires the workflow on the default branch. No push, dispatch, runner registration or actual installation.

References: [manual dispatch](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow), [hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners), [secure use](https://docs.github.com/en/actions/reference/security/secure-use), [devenv CI](https://devenv.sh/integrations/github-actions/), [raw uploads](https://github.com/actions/upload-artifact/tree/cf430e030ddbb5b0abf93d22962f4752f3646cd9), [artifact metadata](https://docs.github.com/en/rest/actions/artifacts).
