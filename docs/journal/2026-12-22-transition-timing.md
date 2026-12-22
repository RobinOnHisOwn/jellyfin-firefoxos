# Automatic source changes: separate the wait from startup

**2026-12-22 · Ticket 02 · local 0.6.5, not installed.** The [previous Panasonic run](2026-12-21-nonzero-mse-start.md#2026-12-22--three-automatic-transitions-on-the-tv) showed visible stutter at 72, 116 and 160 s. Host observations spanned 4.685, 3.567 and 4.515 s respectively. Those intervals did not identify when the player decided to switch.

## Controlled comparison

Baseline 0.6.5 (before the 0.6.6 changes below). The 72 s comparison in `tests/mse-buffer.mjs` uses the real player with synthetic fragments and a controlled clock. Same fixed 2160p profile, 32 MiB cap per source, no partial removal, overlap or automatic seek. Both cases start the replacement clock at zero and supply its first advance 400 ms after the switch. Only delivery of `ended` at the boundary differs.

| At 72 s | Last advance → switch | Switch → first new advance |
| --- | ---: | ---: |
| Immediate `ended` | 0 ms | 400 ms (input) |
| No `ended`, next poll after 500 ms | 2,500 ms | 400 ms (input) |

Without `ended`, the first poll sees the final position and the next two one-second polls confirm no movement. The guard alone therefore accounts for 2.5 s **in this model**. The first poll's phase and event-loop delays matter. A second test forces all three boundaries, with the old clock stopping 160 ms short each time. It stops deliberately at 160.2 s of film time and checks the Jellyfin stop report. Neither case decodes the reference film.

## Panasonic run — 2026-12-22, 16:03:50–16:05:57 UTC

One approved connection, no installation. Verified Viera/Gecko 34, installed 0.6.4 and matching player and controls. Armed at 16:04:26.129 UTC for one start from zero with the 0.6.5 player in RAM. Fixed 2160p profile, reported video 1920 × 1080. The installed client and API remained 0.6.4.

- Last observed old position: 71.920022 s, buffered 0–72 s. The player chose the stationary-clock path, not `ended`. Its monotonic timestamps were 205874.489 ms (last advance) and 207875.584 ms (switch): **2,001.095 ms before rebuilding**. This confirms a real guard delay, not the total perceptible pause.
- At 16:05:55.955 UTC the replacement clock read zero, readyState 0, no buffered range, first progress still unknown. The next sample at 16:05:56.919 reported `player-finished` with no video. **Not the 180 s cutoff.** No sampled media error, but the wrapper did not classify the finish callback. **Viewer confirmed playback stopped without any interaction.** This rules out a manual stop. The trace alone cannot distinguish a player error, premature title end or another programmatic stop. The observed 2 s wait does not explain the exit.
- No measured post-switch interval or data at 116/160 s. Constructor restored, video absent, marker removed, process and debugger connection gone; no reconnect. Temporary allowlisted capture: `/tmp/jffos-timing.FubAbPhy/result.jsonl`.

## Offline follow-up

The temporary wrapper recorded every controls finish callback as `player-finished`, regardless of cause. A simulated invalid replacement fragment reproduced that ambiguous label; this does **not** establish a malformed fragment on the TV. The revised one-shot observer in `/tmp/jffos-finish.d4Z5lQEO` captures the player callback before controls discard the end flag. It retains the last handoff timing after the video disappears and reports only allowlisted categories, never raw errors. Local tests distinguished timeline, media, buffer and HTTP errors, unknown error, title end and plain stop. No TV access during preparation.

## Panasonic repeat — 2026-12-22, 16:09:41–16:12:12 UTC

One separately approved 120 s run, same installed 0.6.4 and temporary 0.6.5 player; no installation. Armed 16:09:44.744 UTC, start from zero, fixed 2160p profile, reported video 1920 × 1080. Last old position 71.880022 s, buffered to 72 s. The player switched on a stationary clock, not `ended`.

| App clock sample | Monotonic time (ms) | Since previous sample (ms) |
| --- | ---: | ---: |
| Last advance on old source | 540614.854 | — |
| Switch at film boundary 72 s | 542658.784 | 2043.930 |
| First advance on new source | 544505.158 | 1846.374 |

The combined **3.890 s between observed advances** is not a measurement of silence or frozen frames. Neither network nor decoder latency was isolated. The previous automatic exit did not recur; its cause remains unknown. No sampled media error. **Viewer confirmed that both picture and audio froze briefly at the transition.** Seamless playback fails; the viewer did not measure the perceptible duration.

This time the stop was deliberate (`diagnostic-limit`): 112.520022 s film time, before the 116 s boundary. The 120 s budget includes startup and waits. Cleanup confirmed original constructor, no video, marker removed, process and debugger connection gone; no reconnect. Temporary allowlisted capture: `/tmp/jffos-finish.d4Z5lQEO/result.jsonl`.

## 0.6.6 candidate — local checks (2026-12-22)

- Without `ended`, poll every 250 ms while draining rather than every second. Still require two unchanged intervals and the same end checks. The model at 71.880022 s takes 500–750 ms depending on polling phase, not a bound on TV timers. Normal gap repair still waits two seconds and an eventless stall still has a 45 s budget. A pause or seek resets stationary evidence.
- The [single HLS map](https://www.rfc-editor.org/rfc/rfc8216#section-4.3.2.5) applies to the whole accepted playlist. Keep the initialization (≤64 KiB) and the one unappended fragment (≤8 MiB) until automatic continuation, not a second decoder. The original source still has a 32 MiB append cap. The extra JS retention is bounded, not an RSS guarantee. A larger pair uses the old download path. No server, transcoding profile or track changes.
- Pinned `devenv test`, `./tv check`, Firefox 45 `./tv smoke` and 42 MSE model cases passed. ZIP SHA-256: `ec053ff1560b6bb47834a60f47dc9363058329c0d8a368773f74f38342fc8baa`.
- Independent synthetic check: 76 s H.264/AAC fMP4, four-second segments. With free-box padding to 6 MiB, the three replacements at 20/40/60 s started without re-fetching either input. With 10 MiB padding, all six replacements fetched both again and completed. With padding removed, FFmpeg frame hashes for the 6 MiB case matched separately decoded reference groups (1,900 video frames, 3,564 audio blocks). This checks payload preservation, not perceptual continuity across decoder restarts.
- Temporary one-shot runner in `/tmp/jffos-candidate.qnwBR4dO`: ES5 and local simulation passed, including eight automatic handoffs to 600 s and cleanup. No connection or installation during local verification. This candidate still rebuilds the decoder; neither seamless playback nor resolution of the intermittent stop is established.

## Panasonic 0.6.6 candidate — incomplete, black screen (2026-12-22, 16:24:49–16:29:51 UTC)

One approved session. Installed 0.6.4, temporary 0.6.6 player, no install or reconnect. Armed at 16:24:52.134 UTC. Fixed 2160p, playback from zero, reported 1920 × 1080. All four recorded switches followed a stationary clock, not `ended`.

| Film boundary | Before switch (ms) | Until new progress (ms) | Combined (ms) |
| --- | ---: | ---: | ---: |
| 72 s | 717 | 609 | 1,326 |
| 116 s | 501 | 679 | 1,180 |
| 160 s | 737 | 678 | 1,414 |
| 212 s | 501 | 1,655 | 2,156 |

At 72 s the measured interval was shorter than the previous 3.890 s. This does not establish seamless playback. The last successful sample at 16:29:20.629 UTC showed 247.880022 s absolute, 35.880022 s local on the source starting at 212 s, buffered 0.010666–36 s, readyState 3, not paused or seeking. No media error was sampled across 417 video observations. The next debugger evaluation timed out after 30 s. No fifth transition, finish callback or cutoff was confirmed. The viewer reported a black screen. This is a failed ten-minute check, not proof of a crash or a specific decoder failure.

**Recovery:** the original controls constructor was restored before playback. The host exited and its debugger socket closed, but TV-side cleanup was not confirmed. The 12 s observer lease and 660 s safety timer require a responsive JS runtime. The viewer confirmed Home responded and reported exiting and restarting Jellyfin. No independent post-restart check was performed. Fresh authorization required. Temporary allowlisted capture: `/tmp/jffos-candidate.qnwBR4dO/result.jsonl`.

## 0.6.7 — isolate automatic detach and attach (local checks, 2026-12-22)

**Hypothesis, not a diagnosis.** 0.6.6 called `load()` to detach the old source and created its successor in the same JS stack. In upstream B2G 34, [HTMLMediaElement::AbortExistingLoads](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/content/html/content/src/HTMLMediaElement.cpp) shuts down the old decoder and detaches the MediaSource. [MediaSource::Detach and SetReadyState](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/content/media/mediasource/MediaSource.cpp) queue `sourceclose` on the main thread. This is a lifecycle signal, **not** proof that a hardware decoder has released all resources. The last 0.6.6 sample did not prove that the fifth detach even started.

- Register before detaching, create the next MediaSource only from the old one's `sourceclose` event. Automatic transitions only. No fixed sleep, quality change, second decoder, partial buffer removal or new seek. Stop cancels the listener. If the event never comes, the existing 45 s watchdog reports the missing closure; a blocked JS thread cannot run it.
- Keeping a single MSE indefinitely is not a verified alternative: [B2G 34 SourceBuffer](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/content/media/mediasource/SourceBuffer.cpp) uses a 75 MiB eviction threshold, above our 32 MiB limit, and the [Panasonic A/B](2026-12-21-stall-inside-buffer.md) saw unplayed ranges disappear with partial removal. A direct [progressive video URL](https://github.com/jellyfin/jellyfin/blob/v12.4/Jellyfin.Api/Controllers/VideosController.cs) has no verified way here to preserve header-only authentication on a native video element. Neither alternative was enabled.
- `tests/mse-buffer.mjs`: synthetic sizes reproduce the four observed ends and force a fifth at 248 s. 0.6.6 created the next URL before close at 72 s. With the new ordering, five delayed notifications allow progress to 248.2 s, no extra native seek, correct absolute stop report. Missing notification and Stop before delivery are separate cases. This tests ordering, **not** reproduction of the black screen.
- 45 MSE cases, stall and client tests, pinned `devenv test`, `./tv check` and `./tv smoke` passed. A separate disposable copy of the isolated Firefox 45.9.0 VM exercised six real `sourceopen` → `endOfStream()` → detach/load/revoke → asynchronous `sourceclose` cycles on one video element (`MSE_ASYNC_CLOSE_6`, no media bytes). Not a Panasonic decoder test. Repeated the synthetic FFmpeg payload comparison above with the new event ordering: hashes still match. ZIP SHA-256 `7cd8e2336c220ee1e20f8dde2d8a304349cea7716f901f5ae04a225661bf36ec`.
- One-shot runner prepared offline in `/tmp/jffos-retire.1bpLt0D3`. It timestamps the return from revoking the old URL and creation of its successor without logging URLs. Check this interval separately from subsequent startup. ES5 and local lifecycle simulations passed. No device access or installation. A repeated ten-minute comparison needs fresh approval and viewer observations; do not assume waiting for close removes a perceptible restart gap.

## Panasonic 0.6.7 — nine transitions, host idle sleep (2026-12-22, 16:48:26–16:58:16 UTC)

One approved session verified installed **0.6.4**. Temporary 0.6.7 player only; no installation. Fixed 2160p from zero, reported video 1920 × 1080. All nine transitions used the stationary clock path. The source at 248 s made progress, unlike the lost observation near that point in the previous run. This does not establish a fix for the black screen.

| Film time (s) | Guard (ms) | Switch to old URL revoked (ms) | Revoked to new URL created (ms) | New URL to first advance (ms) | Total (ms) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 72 | 738 | 22 | 1.3 | 1706 | 2467 |
| 116 | 535 | 19 | 1.6 | 1658 | 2214 |
| 160 | 501 | 17 | 1.0 | 1562 | 2081 |
| 212 | 501 | 17 | 1.1 | 664 | 1184 |
| 248 | 502 | 17 | 1.1 | 672 | 1192 |
| 292 | 543 | 18 | 19.7 | 713 | 1294 |
| 348 | 635 | 14 | 1.1 | 653 | 1303 |
| 412 | 501 | 18 | 1.3 | 1665 | 2185 |
| 448 | 502 | 19 | 26.0 | 653 | 1200 |

Rounding is independent. The interval including the wait for `sourceclose` and creation of the new URL was 1–26 ms. The larger startup interval (653–1,706 ms) followed URL creation. This includes attachment, buffering, playback start and clock sampling; it is not solely decoder time. **Viewer observation:** both picture and sound were interrupted. This run fails seamless playback regardless of the separate host sleep issue. The viewer did not time the interruptions.

**Incomplete, not a confirmed player failure.** No sampled media error, seek or absolute regression over 1 ms in 800 video samples. Last sample 16:57:10.481 UTC at 478.480022 s (30.480022 local, buffered 0–40, readyState 3). Host `kern.sleeptime` / `kern.waketime` show sleep 16:57:11.255–16:58:15.920 UTC; `pmset -g log` identified Idle Sleep. Next event 66.019 s after the last sample: `guard-or-cancel`, then cleanup returned no confirmation. The original constructor was restored during playback; the missing diagnostic marker does not verify video removal. Host process and socket gone; no reconnect. Capture: `/tmp/jffos-retire.1bpLt0D3/result.jsonl`. No Mac sleep was logged during the earlier 0.6.6 black screen.

**Offline replay:** a 66.019 s observer gap lets the 12 s fail-safe stop the player once and delete the marker, reproducing null status and the unconfirmed cleanup response. Consistent with this run, not direct proof of what happened on the TV. For any freshly approved repeat, use `/usr/bin/caffeinate -i` scoped to the runner process. Verified the idle-sleep assertion exists only during the command and reran the offline simulations with it. No persistent power setting changes. Keep the 600 s film / 660 s elapsed cutoff and the 12 s fail-safe. The next offline-tested observer (`/tmp/jffos-awake.Mab1rVfI`) also records the first `loadedmetadata` and `playing` event timestamps per replacement. Neither event verifies actual picture or sound.

## Panasonic 0.6.7 — ten minutes with startup events (2026-12-22, 17:04:45–17:15:38 UTC)

One approved connection, installed 0.6.4 verified, same temporary 0.6.7 player, no install. Fixed 2160p from zero, reported 1920 × 1080. The Mac held a process-scoped idle sleep assertion. All 12 switches followed a stationary clock without `ended`. No sampled seek, media error or film-time regression over 1 ms across 998 video observations.

**On-device intervals (ms):** guard = last old clock advance to switch; URL = switch to replacement URL creation; metadata = URL creation to `loadedmetadata`; playing = metadata to `playing`; advance = playing to first observed new clock advance. Total is the full interval between clock samples, not the duration of a visible or audible freeze. The last column is a separate host estimate described below.

| Boundary (s) | Guard | URL | Metadata | Playing | Advance | Total | Host excess ±4 s |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 72 | 599 | 19 | 56 | 0.3 | 1662 | 2337 | 1774 |
| 116 | 527 | 25 | 66 | 0.3 | 1591 | 2209 | 1536 |
| 160 | 735 | 40 | 53 | 58.6 | 540 | 1428 | 1187 |
| 212 | 505 | 22 | 70 | 0.4 | 1571 | 2170 | 1743 |
| 248 | 669 | 17 | 65 | 63.5 | 539 | 1354 | 1077 |
| 292 | 593 | 17 | 48 | 71.2 | 537 | 1266 | 630 |
| 348 | 501 | 3 | 46 | 25.9 | 602 | 1178 | 993 |
| 412 | 501 | 21 | 43 | 25.1 | 601 | 1190 | 509 |
| 448 | 501 | 19 | 46 | 22.6 | 1575 | 2164 | 1529 |
| 496 | 668 | 18 | 51 | 0.3 | 1582 | 2318 | 1772 |
| 536 | 727 | 24 | 73 | 0.3 | 1613 | 2437 | 1856 |
| 572 | 501 | 17 | 66 | 0.4 | 1502 | 2086 | 1695 |

- The player reported `playing` 69–152 ms after starting each switch. The next observed clock advance took a further 537–602 ms (five switches) or 1,502–1,662 ms (seven). Neither early metadata nor `playing` establishes continuous output. These timings do not separate actual decoding, buffering and JS event scheduling.
- **Independent host check:** from 1.200022 to 601.560022 s film time, 617.118 s elapsed for 600.360 s of progress, a difference of **16.758 s**. For each boundary, subtract film progress from elapsed host time between the last advancing-source sample at or before boundary − 4 s and the first on the successor at or after boundary + 4 s. The 12 disjoint windows account for **16.301 s** of that difference. Repeating at ±2 s and ±8 s yields 16.299 and 16.787 s. Sampling and transport jitter affect these estimates. The delay clusters around replacement; this is not a measurement of lost audio or frozen frames.
- **Planned stop:** samples straddled 600 s at 599.960022 and 601.560022 s. The first above the threshold triggered `diagnostic-limit` at 17:15:38.426 UTC, before the 660 s safety deadline. Cleanup confirmed original controls, absent video and marker removal; disconnected 17:15:38.570. Verified host process, debugger socket and idle assertion gone. No reconnect. Temporary allowlisted capture: `/tmp/jffos-awake.Mab1rVfI/result.jsonl`.
- **Acceptance:** ten-minute stability check completed, not proof of seamless playback or native 4K. The viewer confirmed picture and sound interruptions on the preceding 0.6.7 run. No separate viewer report yet for this repeat.

## Measurement limits

The player samples advancing `currentTime` on `timeupdate` and existing progress polls, and timestamps the switch just before rebuilding, all with the app's `performance.now()`. This excludes host polling latency but not sample spacing. It does not time the last displayed frame, first audible sample, network or decoder individually. A long `davor` with `Stillstand` implicates the guard; a long `danach` still needs startup investigation. The two 0.6.5 device runs did not change playback thresholds, server configuration or other clients.
