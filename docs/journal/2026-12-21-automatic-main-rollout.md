# Automatic main rollout — 2026-12-21

## Correction after PR #2: allow explicit reruns

[Main run 50760679390](https://github.com/RobinOnHisOwn/jellyfin-firefoxos/actions/runs/50760679390), attempt 1, ran deploy on github-runner/compute. Artifact download and digest validation succeeded. At 08:33:42 UTC the script requested TV authorization; at 08:34:12 it failed with `Zeitüberschreitung: TV-Freigabe`, before `link.ready` and before any upload. By attempt 3 the run was green because deploy was skipped, not because installation succeeded.

The first-attempt restriction in both workflow and checkMainPush was wrong. Explicit reruns now pass, with a positive attempt value and all existing current-main, runner, package and device checks intact. No automatic reconnect or installation retry was added. Re-run failed jobs reuses the successful check job's artifact ID/file/digest outputs; re-run all jobs rebuilds first. Same installed version remains a no-op, not an app-start recovery action. Unknown installation results still need status inspection.

Attempt 2/3/12 regressions failed with the old guard and pass with the fix, including stale-head rejection on reruns and fake-socket entry tests using the same ZIP. The build test also forbids first-attempt scheduling gates. No TV access or Actions rerun was performed for this fix. Historical runs keep the workflow at their original SHA: integrate the change and use the new main run, not the old run, to exercise this behavior.

Primary reference: [GitHub reruns](https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/re-running-workflows-and-jobs), which documents retained outputs for jobs not rerun and the original SHA/ref.

## Correction after PR #1: use the existing organization runner

This section supersedes the initial activation requirements below. [PR #1](https://github.com/RobinOnHisOwn/jellyfin-firefoxos/pull/1) merged as a872655. [Main run 50756991328](https://github.com/RobinOnHisOwn/jellyfin-firefoxos/actions/runs/50756991328) passed check and skipped deploy before scheduling. Main was unprotected, no repository variable supplied the group, and a second attempt was also ineligible. A skipped job is not evidence that the runner was unavailable.

Verified on 2026-12-21 via read-only organization runner access: Default admits all repositories, including public ones, with no workflow restriction. github-runner was online (self-hosted, Linux, X64). The empty repository runner list does not include that organization runner. On compute, the service has Nix and jq, not node, gh or unzip. A route exists; no TCP probe or device access was performed.

The fix uses those labels and checks RUNNER_NAME before checkout and in checkMainPush. Neither the workflow nor the main-head API check requires branch protection. The exact private repo, first main push attempt, current SHA, artifact and device checks remain. Anyone able to change main can run code on the shared host; runner name is not an authorization boundary. No access policy changed.

The new unprotected-main regression failed against the old guard. The workflow bootstrap ran over SSH on compute with the service PATH and simulated Actions variables: Node 24.22.3, gh 2.108.0, unzip 6.00 and passing GitHub and rollout simulations. This was not a runner job. A fresh main push after integration is required to verify scheduling, artifact handoff and TV authorization.

## Original implementation

## Intent and activation boundary

Owner explicitly requested automatic rollout on main after the initial interactive Actions handoff. This supersedes its no-push-installation design, not firmware authorization, fixed-device scope, update-only policy, no reconnect/retry/rollback or the ban on agent publication to main. No actual installation, settings mutation, push or dispatch was performed.

Live read-only preflight still finds private RobinOnHisOwn/jellyfin-firefoxos, unprotected main at 5c38a02, zero repository runners and no repository variables/environments. Organization runner API returns 403. No LAN host, safe runner-group restriction or usable runner is verified. Therefore deployment remains disabled pending the original setup; merely merging these files is not activation.

## Implementation and review

- Push builds use the Mac ARM hosted runner, run package/CLI checks and isolated Firefox smoke, then upload the raw ZIP with digest. PRs stay on hosted Ubuntu; manual dispatch builds artifacts only.
- Deploy needs a successful build, exact private repository, main push, protected ref, first attempt and explicit TV_RUNNER_GROUP. It selects a Linux/X64 self-hosted runner in that configured group. Administrators must restrict group access to this private repo and the exact tv.yml@refs/heads/main workflow; labels and environment checks alone are not authorization.
- SHA-pinned raw artifact download by ID, no extraction, mismatch is an error. Read-only token, no saved checkout credential. Per-device concurrency never cancels an active deployment; job-created download directory is cleaned on completion/failure. Runner needs existing Node >=24, gh and unzip, no Nix/bootstrap/root setup.
- deploy-main.mjs checks Actions origin metadata and protected/current main using GitHub, verifies ZIP bytes and manifest before a socket, then opens exactly one connection to the fixed device. Calls shared deployMain/update code, retaining identity, manifest, byte counts, unchanged target, install and launch checks. Checks main before upload and again after upload before closing the app. No atomic GitHub-ref/TV transaction is claimed.
- Same version is a read-only no-op; older packages fail. No typed prompt in this CI-only entry; the TV still authorizes the debugger handshake. Metadata gates are guardrails, not a local execution sandbox or protection against a malicious authorized workflow author.
- Re-runs skip deploy to avoid repeating an uncertain installation. New main push can try again, so after an unknown result inspect the device before another push. Timeout/manual cancellation can still leave unknown state; no rollback.

## Verification

New regressions failed first for missing deployMain/checkMainPush exports, then passed. Shared simulations cover automatic upload/close/install/start, identical-version no-op, downgrade/wrong-device/changed-target refusal and main becoming stale before or after upload. New entry-point subprocess tests use a synthetic ZIP, fake GitHub reply and a socket stub: valid inputs reach only that stub; bad checksum/version, absent token, rerun, unprotected/foreign ref or hosted runner are rejected before it. No network or real credentials in those tests.

Actionlint, Node regressions and full devenv test passed locally on aarch64-darwin, including packaged application checks. The Nix build's launcher tests use the pinned Node, zip and unzip packages. App source and reviewed package are unchanged.

Final pre-publication review found no unresolved actionable findings for the single-TV scope. Fresh local devenv test (including actionlint and deployment regressions), check, Firefox smoke, synthetic Chrome 1080p decoder, reproducible app rebuild, ZIP integrity, shell syntax and 22 relative documentation links passed. App sources and package digest are unchanged from the reviewed 0.5.0 package.

Not run on GitHub, Linux LAN runner or TV. Live runner admission, branch rules, hosted timing, download metadata and actual device acceptance remain unverified. Historical journals describe their original runs and are superseded here where behavior changed.

Primary references: GitHub runner selection (group + labels), workflow concurrency, runner context/variables and branch API documentation; actions/download-artifact v8.0.2 action.yml/source verifies skip-decompress and digest-mismatch:error. Actions runner GitHubContext.cs/RunnerContext.cs confirms exported origin metadata names. All inspected read-only; no runner or role was created.
