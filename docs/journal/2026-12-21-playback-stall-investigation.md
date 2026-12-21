# Playback stall investigation — 2026-12-21

## Scope

Owner reports playback freezes even with the fixed 1080p selection. Investigate before attributing this to Internet upload capacity or changing buffer/bitrate settings. Isolated worktree `fix-playback-stall`, based on current main `05cf3bbef9c1b8827f01a27a2b74cc5b3312a4c1`. Initial server inspection was followed by one explicitly authorized read-only TV debugger connection (see below). No TV update, configuration change, production write, commit or publication in this investigation.

## Verified observations

Read-only SSH, service journal and privileged FFmpeg-log/cache inspection on compute, around 09:47–09:52 UTC:

- Jellyfin receives playback from Firefox OS client 0.6.0. The main workflow run [50771677527](https://github.com/RobinOnHisOwn/jellyfin-firefoxos/actions/runs/50771677527) succeeded. The local reviewed `app/player.js` matches current main byte for byte.
- Recent matching FFmpeg sessions encode approximately 5.2–7.5 times real time and complete with exit code 0 when stopped. The ongoing session was encoding at approximately 5.8 times real time. These samples do not support encoder throughput below real time as the cause of those stalls.
- For these 1920×1080 inputs, the 3 Mbit/s / Level 4.0 requests actually produce 1280×720 H.264 and stereo AAC. The client's selection supplies maximum dimensions, not a guarantee of output resolution. This observation alone does not establish a resolution-selection defect or explain the freezes.
- Read-only ffprobe of init plus each of the first seven cached fragments of the ongoing session reports consecutive four-second video intervals (0–28s), 100 frames per fragment at 25fps, and no ffprobe error. The observed AAC packet timestamps are continuous to timebase rounding across these boundaries. Fragment sizes are approximately 0.33–1.10 MB. This is not a Panasonic decoder test or a complete-stream validation.
- Traefik is a native service, not `podman-traefik.service`; its current config contains no access-log configuration. No recent matching error/timeout lines were found in its journal. Without access logs this does not establish successful segment delivery or bandwidth to the TV.
- Python is not on remote sudo's PATH. An existing `/nix/store/6j4fwnfn6bnhg870srjlzpji09scqsfk-python3-3.12.16/bin/python3` was verified (3.12.16) and used without installing packages.

## Initial open boundary (superseded by TV evidence below)

Before the TV measurement, the root cause remained **unknown**. Server success does not prove client request completion, buffer append completion or decoder progress. The previous synthetic Chrome decoder test exercises only a few seconds of actual playback with resume/seeks; it does not prove long-play stability on Gecko 34.

Asked whether only video freezes while audio continues, or audio/video/time all stop. Need a fresh, explicitly authorized read-only TV debugger session to sample video currentTime, paused/seeking/readyState/networkState, error code, buffered intervals, decoded/dropped frames where available, and request/append progress around the freeze. Do not dump app storage, tokens, request authentication headers or arbitrary page globals. No old RDP actors/helpers, automatic reconnects or installation attempts. No speculative quality, TLS, firewall or production-logging changes.

## Authorized TV observation: small buffer gap

Owner explicitly approved one read-only debugger connection. A new task-local script reused the repository's byte-framed `transport()` over one `/usr/bin/nc` connection, verified Viera/Gecko 34 and the exact installed removable app ID/version 0.6.0, and obtained fresh actor IDs. It did not reuse old helper processes or actors. No launch, pause, seek, install, storage/credential access, event-listener injection or application mutation was performed.

From **09:54:38.703 to 09:56:09.661 UTC**, 45 samples approximately two seconds apart consistently reported:

- `currentTime = 47.980022`, `buffered = [[48, 68.010666]]`.
- `paused=false`, `seeking=false`, `ended=false`, `readyState=3`, `networkState=2`, `error=null`.
- Actual video dimensions `1280×720`; the controls' status text did not indicate loading.
- Frame counters remained zero (one painted frame reported by the legacy counter); reliability of firmware counters is unknown, so this is not proof that no frames had previously decoded.

The observed playhead is **19.978 ms before available data**, with about twenty seconds of content already buffered ahead. This identifies a concrete client-side stall condition; lowering Internet bitrate is not a remedy for this measured gap. It does not prove how the gap originated, rule out other stalls, or establish that a nudge will work on Panasonic hardware. The existing waiting-event watchdog did not end this observed 91-second stall. A full event trace was not recorded. Resource timing was not exposed in these samples, so no request/append timing claim is made.

The connection closed normally after sampling; the script exited, with no automatic reconnect or remaining task reader. Devtools can be disabled again.

## Local correction prepared as 0.6.1

Established reference: [hls.js v1.6.13 GapController](https://github.com/video-dev/hls.js/blob/v1.6.13/src/controller/gap-controller.ts) polls real playhead progress and skips small buffer holes by seeking slightly into the next buffered range (`SKIP_BUFFER_RANGE_START=0.05`). The full hls.js library is not a verified Gecko 34 fit; this client retains its existing ES5 MSE implementation and adapts only that small-gap recovery principle.

A one-second progress check starts after the first media append. After two stationary intervals it may move 50 ms into the next already-loaded range only if the gap is at most 250 ms and at least 100 ms of data follows. At most two corrections at the same range start; persistent failure ends visibly rather than looping. No repair during pause, seeking, ended state, zero playback rate, incomplete startup, in-flight segment request or SourceBuffer append. No blind nudging within buffered data or skipping large holes. A separate ~45-second no-progress limit also handles eventless stalls. Stop/error/session transitions cancel the poll. No extra transcoding session, network retry or Auto-quality fallback is introduced by this repair.

`tests/stall.mjs` reproduces the exact measured state with the actual player and a deterministic timer/MSE adapter. It **failed before the change** at the expected small-gap assertion and passes afterward. It also checks pause/seeking/end, pending append, large-gap/in-buffer stalls, normal progress, two-attempt limits, server-session count and timer cleanup. The test is wired into the immutable package's Nix checks. API/manifest versions advance together to 0.6.1 for a future normal update, not an in-place TV patch.

## Verification and remaining blocker

- Passed: new stall regressions, existing client/session tests, `devenv test`, `./tv check`, `git diff --check`.
- Passed: isolated Firefox 45 `./tv smoke`, reporting `PROBE_OK`, `CLIENT_OK`, `WEBIDE_READY`.
- Package: **663683 bytes**, SHA-256 `7da900e1274bf3281186bcf7a5b7b51fa4f9702f41459446a8cc5bc1b8a7f678`.
- **Optional real Chrome decoder check did not pass:** two runs timed out before receiving a result. A diagnostic copy logged no loopback HTTP request at all; the unchanged previous 0.6.0 package fails the same way. Chrome reports version 159.0.8154.108 and emits a shutdown-watchdog message. This isolates the failure before fixture loading, not to the app delta, but the browser-startup cause is unknown. No persistent Chrome flags/security policies or user profiles were changed, and this is not counted as a decoder success. Publication preflight additionally reproduced startup failure with an isolated `about:blank --dump-dom` invocation; a separate disposable probe with GPU disabled and a minimal environment also timed out. These probes made no fixture request or app execution possible. Task-created processes/profiles were cleaned up; no user browser process was stopped.
- Publication preflight verified the isolated feature branch, private origin, active GitHub account, clean fork from freshly fetched main and whitespace checks. Review found no additional actionable app issue. Publication was initially paused at the optional decoder-check gate; the subsequent explicit removal request below supersedes that gate.
- The correction has **not** been installed or confirmed to resume playback on the Panasonic. A further device write/test needs explicit authorization; do not silently reuse the read-only approval or reopen the closed session.

## Follow-up: remove Chrome from the project checks

Owner explicitly requested removing Chrome, not another browser-startup workaround. Removed the Chrome-only `tests/playback.mjs`, its `decoder-test` devenv command and active README/reference instructions. No host browser was uninstalled or reconfigured. Historical journals/plans retain their original test evidence; Firefox's `chrome://` WebIDE URL is unrelated to Google Chrome and remains intact.

A small build regression first failed with the old file present and now confirms both script and devenv entry are absent. Retained the player/session/stall regressions, isolated Firefox 45 smoke, FFmpeg probeclip validation and immutable package/CLI checks. There is deliberately no substitute claim of automated browser-based media decoding: actual MSE decoding, long-play stability and small-gap recovery on the Panasonic still need hardware acceptance. Final post-removal `devenv test`, `./tv check` and `./tv smoke` passed (`PROBE_OK`, `CLIENT_OK`, `WEBIDE_READY`); no active Chrome command or dependency remains in devenv, CI or the current usage guides. Package bytes/hash above are unchanged. Final review found no unresolved actionable findings. Publication proceeds on the feature branch only; human integration and Panasonic acceptance remain separate.
