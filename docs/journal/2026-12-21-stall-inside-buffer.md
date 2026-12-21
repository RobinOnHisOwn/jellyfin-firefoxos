# 0.6.1 recurrence: stalled inside buffered data — 2026-12-21

## Scope and verified rollout

Owner reports another freeze at the same position, with fixed 4K selected. This investigation is separate from the earlier small-gap correction. New isolated worktree `fix-tv-resume-stall`, based on main `4fd171404075f13cb4ce6018b42c6ff51cbf6bde`. No app fix, publication, TV mutation or quality change in this investigation.

[Main workflow 50780834344](https://github.com/RobinOnHisOwn/jellyfin-firefoxos/actions/runs/50780834344) confirms 0.6.0 → 0.6.1 install/launch at 10:34:25 UTC. Jellyfin journal confirms 0.6.1 stopping at position 20.2 seconds at 10:36:04. The matching 10:34:48 FFmpeg log reports 1920×1080 input/output, H.264 baseline Level 5.1, 309 seconds encoded at 4.21× real time by clean exit (code 0). Thus fixed 4K was the requested profile ceiling, not actual 4K decode. These are observations of that earlier attempt, not a throughput measurement of the later reproduction.

## Read-only observations

One authorized follow-up connection first found only the existing `Kein Wiedergabefortschritt` message and no video throughout 100 samples. No playback was started during that observation. It was closed normally, without reconnect. This did not capture a freeze.

After the owner reported an active attempt and the repeated freeze, one newly authorized read-only connection verified the exact app/version and fresh actors. The task-local reader used the existing repository RDP transport, never old actor IDs. From **10:51:15.192 to 10:51:31.762 UTC**, nine samples consistently reported:

- `currentTime=20.200022`, `buffered=[[20.010666,32]]`.
- `paused=false`, `seeking=false`, `ended=false`, playback rate 1.
- `readyState=3`, `networkState=2`, `error=null`, actual dimensions 1920×1080.
- Status did not indicate loading. Frame counters were zero (one painted frame); reliability of firmware counters remains unknown.

At **10:51:33.829 UTC** the video element disappeared and the app showed `Kein Wiedergabefortschritt`. The remaining samples retained that terminal state. The clock was already frozen when observation began, so these 18 seconds do not measure the timeout's full duration. Connection closed normally after the bounded 100-sample run; no page/seek/play/stop/storage/credential mutation or automatic reconnect.

Sanitized temporary data: `/tmp/tv-read.i0BN0P3g/session-061-repeat.jsonl`. Only aggregate evidence is retained here, not raw logs or user/media identifiers.

## Third 20-second recurrence at 10:58–10:59 UTC

After owner reported playback was running and said it hung again at 20 seconds, read-only compute journaling shows a new transcoding session started at **10:58:04** and stopped at **10:59:17**; Jellyfin records client **0.6.1** stopping again at `20200ms`. Thus the repeat is not just the old stopped session being inspected. Its command has `-start_number 0`, no `-ss` argument and outputs 1920×1080 H.264 baseline Level 5.1 plus AAC from a 1920×1080 H.264 High/E-AC-3 source. FFmpeg emits up to media time 6:46 in 73 seconds (~5.54×), clean exit 0. No FFmpeg error markers were found. The session cache, including the target fragments, had already been removed on clean stop, so no segment-level analysis is possible for this attempt.

This confirms the application/session stop repeats at 20.2 with a new transcode from the beginning and the server encoder continues well beyond that timestamp. It does **not** show whether the owner chose the explicit From-start action in this attempt, or distinguish a TV decoder fault from a player/MSE issue. I did not start another debugger connection or claim this recurrence was captured live on the device.

## Full from-start capture at 11:05–11:06 UTC

Owner confirmed **Von vorn**. A new explicitly authorized read-only connection was attached before playback, with passive WebConsole NetworkActivity metadata and one-second video-state samples. Only endpoint kinds, segment indices, status/timing and video state were retained; no raw URL, token, headers or bodies. The same connection waited for the owner and remained open through the attempt, then stopped NetworkActivity and disconnected normally at **11:06:16.172 UTC**, with no reconnect or application mutation. Temporary sanitized capture: `/tmp/jffos-capture-1102/capture.jsonl`.

The video started at zero (11:05:02.456 UTC) and progressed normally. Buffer evolution:

| UTC | Playhead | Buffered range |
| --- | ---: | --- |
| 11:05:06.534 | 1.280022 | 0–12.010666 |
| 11:05:11.053 | 5.840022 | 0–16 |
| 11:05:14.113 | 8.880022 | 0–20.010666 |
| **11:05:18.172** | **12.840022** | **20.010666–24** |
| 11:05:22.234 | 17.000022 | 20.010666–28.010666 |
| 11:05:27.316 | 19.978022 | 20.010666–28.010666 |
| 11:05:29.368 | 20.010666 | 20.010666–28.010666 |
| 11:05:30.482 onward | 20.200022 (frozen) | 20.010666–32 |

Init and segments 0 through 7 all receive HTTP 200; corresponding 204 events are CORS preflights, not failed segments. Media-read total times were roughly 0.36–1.46 seconds for four-second fragments. Segment 5 completed at 11:05:17.771 (479 ms), immediately before the first observed buffer jump. No failed HLS read is present. The small-gap recovery advances the playhead near 20 s but does not restore continuing playback. The app eventually displays the no-progress error and removes the video.

**Verified:** actual playback from zero now rules out a problem exclusive to resuming at 20.2. Already downloaded but unplayed data disappears from the reported range while the playhead is only around 12.8; the 20-second end-state alone hid this preceding event.

**Strong candidate, not proven:** `player.js::pump()` calls partial `buffer.remove(0,time-5)` once the selected UHD profile's ten-second back-buffer threshold is exceeded, before fetching the next segment. That timing fits the first buffer jump. The reader did not intercept SourceBuffer calls, so whether this is the explicit removal, implicit browser eviction or fragment/decoder interpretation still needs discrimination.

Primary upstream check: [B2G 34 v2.1 SourceBuffer.cpp](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/content/media/mediasource/SourceBuffer.cpp) has an unimplemented coded-frame removal TODO in `Remove()`, plus a byte-threshold eviction path in `AppendData()`. Thus modern standards behavior cannot be assumed, but that source also does **not** prove Panasonic's vendor implementation removes too much. Do not turn the correlation into a proven `remove()` bug.

**Proposed next discriminator:** a separately authorized short in-memory A/B test with only the partial back-buffer-cleanup branch suppressed, keeping title/quality/start and forward-buffer limit unchanged. Bound duration and stop/restore explicitly: disabling cleanup is not an acceptable production fix because it permits growing memory usage. No temporary TV patch had been made at this point; the subsequent authorized attempt is recorded below.

## Authorized bounded RAM-test preparation; connection timed out

Owner approved a short RAM-only test suppressing only partial back-buffer cleanup. Task-local probe source is `/tmp/jffos-buffer-ab.w9VB2Kat/{probe,selftest,run}.mjs`. Offline VM tests verify the exact-source/idle gates, unchanged manual-seek removal, one test player instance, immediate restoration of the global constructor on first play, 35-second scoped player stop/cleanup, 180-second unused-arm expiry and idempotent restoration. These checks do **not** prove device behavior. No tracked app source changed.

The single new connection attempt at approximately 11:12:32 UTC received no root greeting/firmware approval and ended at 11:13:02 with `Zeitüberschreitung: TV-Freigabe`. The process disconnected normally and exited; it never reached app inspection or patch evaluation. Therefore **no RAM patch, media action or device-side diagnostic timer was activated**. No automatic reconnect. Await the owner's explicit readiness for a new attempt; the previous approval does not mean the test ran.

## Deliberate retry: source-representation guard stopped before patch

Owner requested another attempt. At approximately 11:14:25–11:14:26 UTC the new connection was approved, verified the device/app, but the probe returned `armed:false, reason:source-mismatch` before creating a marker, timer or patched constructor. NetworkActivity was stopped and the connection closed normally. No media or application mutation occurred, and the helper exited.

The initial guard compared Gecko's function-source representation against Node's `Function.toString()` result. Their equality is not a verified cross-engine invariant; this mismatch alone does not establish a deployed-source difference. Prepared a guard that compiles the original reviewed source into an isolated plain namespace **in the same device engine**, comparing its constructor representation with the installed one before changing window.JellyfinPlayer. The isolated namespace does not touch the live app or execute a player. Distinct/unexpected source still rejects. Offline lifecycle/mismatch/idle/35-second-stop/expiry/restoration tests pass again. The revised guard was first tested on the TV in the following separately authorized attempt.

## Bounded RAM test passed the former stall point (11:18–11:19 UTC)

After fresh owner authorization, the same-engine check passed on 0.6.1. Only the partial back-buffer removal branch in `pump()` was omitted for one playback; the forward limit and full removal on manual seek remained intact. The global constructor was restored for subsequent sessions. No package or installation changed.

| Playhead | Buffered range (seconds) |
| ---: | --- |
| 8.800022 | 0–20.010666 |
| 12.960022 | 0–24 |
| 19.960022 | 0–28.010666 |
| 21.040022 | 0–32 |
| 31.200022 | 0–40 |

The clock advanced from zero through the former 20.200022 stall. Video was 1920×1080 during playback; no sampled media error. Init and segments 0–9 each received HTTP 200. The owner observed playback continuing and then ending. The recorded reason was **35-second-limit** (timer from player creation, including startup; not 35 seconds of media), not a stall or media error. At 11:19:01 UTC the helper confirmed the original constructor, no remaining video, diagnostic marker removed and disconnection without reconnect. Sanitized capture: `/tmp/jffos-buffer-ab.w9VB2Kat/ready-result.jsonl`.

**Interpretation:** This A/B result strongly implicates partial cleanup as the trigger on this TV. It does not establish a specific firmware defect, long-play memory behavior or the safety of disabling cleanup indefinitely. A durable fix must still bound memory; the installed 0.6.1 retains its original behavior.

## 0.6.2: bounded MediaSource lifetime (local implementation)

Owner requested the durable fix. Scope: `app/player.js`, the manifest/API version pair, one new `tests/mse-buffer.mjs` check wired into `devenv.nix`, README/reference and this journal. Existing client/controls callers and APIs remain unchanged. No deployment, publication, TV connection or infrastructure change.

### Evidence and choice

- **Verified on this TV:** the bounded cleanup-disabled A/B passes the old 20.2 s point, retaining the reported old data. Simply keeping all fragments forever is rejected because of unbounded resource growth.
- **Documented pattern, not Panasonic proof:** [hls.js v1.6.13 `recoverMediaError()`](https://github.com/video-dev/hls.js/blob/v1.6.13/src/hls.ts) captures the playhead, detaches/reattaches media and starts loading at that position. Reuse this lifecycle pattern with the existing ES5 player rather than introducing a modern hls.js dependency. Its **proactive byte-budget use is our adaptation**, not an upstream claim.
- [HTMLMediaElement.load](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/load) resets the media resource and can reject outstanding play promises; [revokeObjectURL](https://developer.mozilla.org/en-US/docs/Web/API/URL/revokeObjectURL_static) releases the object-URL reference. Hence detach/load/revoke plus stale-source/play-promise guards, not just a source assignment.
- **Policy choice:** 32 MiB appended compressed data per MediaSource including init. This is below the unmodified B2G 34 source's 75 MiB eviction threshold, but neither number is a verified Panasonic memory quota. It bounds accepted appended input, **not process RSS**; decoder/browser data and one outstanding request are additional. Hardware sizing remains open.

### Implementation

Automatic partial `remove(0,time-margin)` is gone. Before a fragment would cross the append budget, retire the old source, clear its polling state, revoke its URL, create a fresh MediaSource and load init/current fragments using the retained parsed playlist and the same session/source/track options. Restore the current position, pause intent and playback rate. No PlaybackInfo or explicit encoding restart is requested for this cycle. Existing full removal for an explicit out-of-buffer seek is retained; accounting stays conservative across such seeks.

Reject a single fragment above the budget, both at XHR progress and before append. If initial data cannot fit or the position has changed by less than a second since the preceding source began, fail once instead of a zero-progress reset loop. Oversize/guard failures do not trigger Auto quality changes. SourceBuffer callbacks, sourceopen and rejected play promises from detached sources cannot mutate the new pipeline. Stop during attachment reports the retained target, not load()'s temporary zero. Cleanup also deletes the scoped encoding session if a new MediaSource allocation fails; Auto fallback during a failed attachment keeps the owner's prior pause intent rather than the temporary detach pause.

**Known trade-off:** this breaks continuous buffering with a possible short loading transition at the byte boundary. It is not a seamless playback claim, not network ABR and not a timed session/quality-restart loop. The RAM A/B did not exercise this lifecycle; it remains a separate hardware acceptance requirement.

### Regression evidence

`tests/mse-buffer.mjs` was run **red before the production edits**: partial removal still occurred, lifetime stayed unbounded, and no new transfer/budget guards existed. Then green after implementation. Additional review found missing encoding cleanup on allocation failure and incorrect Auto pause intent during a failed reset; each received a failing regression before its fix.

The 14 model cases cover the measured cleanup trigger, repeated 2160p/1080p epochs, same-session/track/profile preservation, exact modeled position, pause/rate/mute, obsolete buffer/source/play callbacks, stop while attaching, oversized responses/transfers, failed allocation cleanup, Auto pause intent (playing/paused), no-progress exhaustion, and a watchdog for an unopened replacement source in both playing and paused states. These are deterministic JS state models, not video decoding or physical RAM measurement.

### Final verification after the last production edit

- `direnv exec . devenv --no-tui test`: passed, including the immutable-package API/client/stall/session and 14 MSE regression cases, CLI tests and FFmpeg probe decoding.
- `direnv exec . ./tv check`: passed; 0.6.2, 664123 bytes, `/nix/store/w7ahzdhq961p7smv80sxddy25nbniwi9-jellyfin-tv-probe/application.zip`, SHA-256 `c603605f01668dc5245d3e028ae121b129f1a02b6bbf6d3847476afef4119278`.
- `direnv exec . ./tv smoke`: passed in isolated Firefox 45.9.0, `PROBE_OK`, `CLIENT_OK`, `WEBIDE_READY`; VM powered down. This is UI/runtime smoke, not Panasonic MSE decoding.
- `git diff --check`: passed. Self-review included stale events, in-flight stop, allocation failure and Auto fallback state. No delegated review, new dependency or Chrome check.

**Open hardware acceptance:** fresh authorized TV test through at least one 32 MiB lifecycle boundary (not just 20.2 s), pause/seek/stop around a boundary, and longer playback with memory/decoder observations. Budget and transition duration are not hardware calibrated. At the end of the implementation step, nothing had been committed, pushed, installed or activated.

### Publish review

Owner subsequently requested publication of the feature branch. Review found that the existing `waiting()` guard treated the temporary detach pause like an owner pause and could skip the attachment watchdog. Added two failing cases (playing/paused), then restricted that exemption to an already-established position (`target === null`). The replacement source now times out if it never opens. Re-review found no remaining actionable local findings; all final checks above were rerun after this production edit. Publication authorizes the feature PR, not merging, activation or a new TV connection.

## Earlier interpretation and discriminator (superseded by full capture)

**Verified:** this time the clock is **inside** available buffered data, not before its start. The earlier 19.978 ms gap is not the measured condition. The 0.6.1 no-progress termination operates, but small-gap recovery deliberately does not blindly seek within a buffered range. Do not remove that guard or add automatic restart/nudge loops without establishing the cause. Buffered data does not prove that the hardware decoded it successfully.

**Unknown:** whether playback began at zero and reached 20.2, or resumed/seeks began there; whether the underlying issue is nonzero-start MSE handling, codec/profile support, decoder initialization or another stream property. Current observations do not distinguish these. `app/client.js::detail()` defaults the focused action to **Fortsetzen** when a saved position exists; **Von vorn** is a distinct action passing start=0. A repeated saved start can resemble freezing at an identical media defect, but this is only a hypothesis here.

**Next controlled check:** explicitly select **Von vorn**, keeping title and fixed quality unchanged and avoiding seeking. Record whether the clock starts at zero and advances past 20.2 seconds. This changes only the starting position. A subsequent TV connection still requires its applicable authorization; do not silently reopen a consumed single-connection grant. No additional Chrome tests or speculative app change.
