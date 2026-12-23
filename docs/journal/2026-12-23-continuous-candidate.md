# Continuous MSE candidate — 2026-12-23

## Device evidence, not a 0.6.8 acceptance test

The installed 0.6.7 player still interrupted playback during [bounded handoffs](2026-12-22-transition-timing.md).
In a separate, temporary ten-minute Panasonic experiment over 0.6.7, the viewer confirmed
uninterrupted picture and sound through 600.16 s, including all twelve former handoff points.
Requested profile: 2160p. Reported video: 1920×1080. The worker acknowledged 152 media
fragments (413,925,047 bytes). Private residency peaked at 142.25 MiB and returned to
41.03 MiB at +20 s, versus 36.75 MiB before the run. Six automatic range advances, five
complete intervals. Neither a full film nor virtual address consumption was measured.

Rechecking the 954 positive-clock samples: for all 953 adjacent pairs, the later single
range included the previous playhead through the previous buffered end. At the six start
advances the minimum history before the previous playhead was 12.109 s. This rules out
sampled loss of unplayed coverage, not transient loss between samples or dropped frames.
A no-worker run reached the 208 MiB diagnostic stop at 285.32 s. Different initial
conditions preclude a causal estimate.

## Initial local 0.6.8 candidate

Only explicit player selection (`continuous: true`) enables the trial. No UI or stored
preference enabled it at this stage. Keep 0.6.7's 32 MiB reference as the default until ticket 15
qualifies the route for integration. One 16 MiB worker batch at a time; require sender
detachment and matching length within 1.5 s. No init segment, headers, URLs or request
objects enter the worker. On failure, stop using workers for this player. Drain if the
next append would exceed the reference cap, without changing quality.

Unlike the timed experiment, reject an append *before* exceeding 104 MiB estimated
input remaining in the source. Keep init and partially evicted fragments charged.
This is not a measurement of decoder memory. The 8 MiB trial part limit selects the
reference path; the existing 32 MiB individual download guard still applies. No
debugger-only memory threshold or ten-minute total-input cutoff in the app.

The packaged player fed a mock SourceBuffer the same 96,715,242 bytes as the synthetic
160 s HLS input, including init. Seven Node worker threads ran the embedded worker body
with a browser-message adapter. FFmpeg 8.1.3 framemd5 output, including timestamps,
matched a single uninterrupted decode of the HLS reference: 4,000 H.264 frames
(1920×1080, 25 fps) and 7,501 AAC blocks. Both scripts parsed as ES5. This checks
stream preservation, not Panasonic rendering or real-title frame rate.

`tests/mse-buffer.mjs` covers the default path, transfer order, acknowledgement failure,
timeout, pause/resume, 84→74 s reporting, seek during transfer, error and Stop cleanup,
bounded fallback and repeated modeled eviction. Before integration, verify the real
title's cadence/quality and the packaged candidate's behavior on the TV. No TV access,
installation or server changes for this local check.

## Panasonic 30-minute attempt — stopped after the seek (13:43–13:46 UTC)

One approved session, temporary instrumented 0.6.8 player over installed 0.6.7.
The ten-minute experiment above never sought. This time the test used the player's
pause key at 84.000022 s, then resume and left in the same evaluation ~2.47 s
later. The target 74.000022 s appeared only with seeking=true. The next sample
was 72 s, then 72.200022 s and later repeated alternation with 84.200022 s.
The viewer confirmed that the picture jumped between two frames. Audio not assessed.

For 83 samples after the target, through +47.745 s: range [0,96], readyState 3,
no reported pause, seek or media error. No source switch. 24 worker acknowledgements,
none pending, peak sampled private residency 101.99 MiB. The MP4 video track had
2,300 samples over 92 s of decode timestamps (25 samples/s), not a measurement
of rendered cadence. Reported 1920×1080 with fixed 2160p profile.

The progress check resets its timer on any change of currentTime, including backwards
movement. This explains why alternating values can evade stall detection, not why
the decoder alternated. The harness stopped the trial; controls restored, video and
marker removed, connection closed. No post-stop memory sampling on cancellation.
No installation or reconnect. The 30-minute goal and seek acceptance failed.
Isolate resume timing from the buffered seek before any further integration.

## Local follow-up: distinguish oscillation from progress

Replayed the last available TV sample at each second for 47 seconds after the
seek, then extended the two-value oscillation synthetically. The old guard
did not stop after 90 additional simulated seconds. The candidate now counts
only a new maximum during active continuous playback. It stopped after nine
additional simulated seconds (45 since the last new maximum). This does not
fix the decoder or establish what caused the oscillation. The reference
handoff still requires identical clock samples, not merely a lack of new highs.

A second regression covers stale currentTime while seeking: a new seek must
not retain the previous maximum and incorrectly stop normal playback below it.
## Panasonic seek without pause — 14:36–14:39 UTC

One approved temporary run over installed 0.6.7. Same fixed 2160p profile,
reported 1920×1080. One left-key command at 84.080022 s, no pause/resume.
74.080022 s appeared only with seeking=true. The next 79 video observations
showed 72 s then 72.200022 s, not the two-clock oscillation seen previously.
All 79 reported readyState 3, not paused, no active seek or media error, and
buffered end 92.010666 s. The viewer confirmed a stall. Track cadence was
unavailable in this run. No source switch, 23 worker acknowledgements, none
pending, maximum acknowledgement 38 ms.

The 45 s guard ended playback with no-progress, observed 46.099 s after the
seek sample. This verifies automatic shutdown for a stationary clock, not the
oscillation case on hardware. Private residency: 39.84 MiB before, sampled
peak 105.96 MiB, 49.05 MiB at +20 s. Controls restored, video and marker
removed, runner, socket and idle assertion gone. No installation or reconnect.

A preceding pause is not necessary to reproduce a stall. The requested target
was buffered; that does not prove the decoder can resume there. Neither the
ten-second seek nor the thirty-minute acceptance passed. The native cause
remains unknown.

## Offline alternative: decode from the preceding keyframe (2026-12-23)

The synthetic 25 fps fixture has an I-frame at 72.021406 s, P-frames around
74 s and the next I-frame at 76.021406 s. Merely shifting fragment 18 by
74 s fails timestamp validation. Nor is changing only runtimeTicks a reliable
way to cut a new fragment: Jellyfin can serve a cached segment by index before
deciding whether to restart FFmpeg ([v12.4 controller](https://github.com/jellyfin/jellyfin/blob/83d0d0e7f76e23e2e085c8ff67d28b772d35967d/Jellyfin.Api/Controllers/DynamicHlsController.cs#L1454-L1518)).

Applied the packaged player's existing rebase to six fragments (72–96 s)
and decoded once from local zero with FFmpeg 8.1.3. After restoring the
72 s offset, all 600 video frames and all 1,125 audio blocks had matching
timestamps against the uninterrupted decode. Only the very first AAC block
differed in content; no difference at or after 74 s.

A disposable ES5 player variant waits for sourceclose on a deliberate jump,
restarts at the fragment boundary without assigning currentTime, and hides
and mutes output until timeupdate reaches the target. During this interval
the model holds the requested position for the UI and Stop. Paused playback
waits for resume. Offline checks covered repeat jumps, mute restoration,
errors, cleanup, observer loss and a 30-minute model with one deliberate
rebuild and 459 transfers. The model exposed a timing limit: with timeupdate
at local 2.05 and 2.20 s, a 74.080022 s target was revealed ~120 ms late.
This is not a frame-accurate solution or evidence of hardware output.
Actual decode while hidden, first visible/audible sample and total delay
(including fetching and ~2 s decoding at 1×) need separate TV verification.
Not enabled in the package. No TV access for the offline tests.

## Panasonic preroll attempt — 14:59–15:05 UTC

One approved temporary run over 0.6.7. Fixed 2160p profile, reported
1920×1080. The left-key command at 84.720022 s requested 74.720022 s.
The next status 606 ms later reported source origin 72, error-buffer and
restored controls. The reveal callback never ran. The requested position
in the first sample was not evidence of playback there.

Total appended input increased by 1,637,310 bytes during the transition.
Worker acknowledgements went from 23 to 24 (45,169,564 acknowledged bytes
at exit). The diagnostic groups multiple buffer errors, so it cannot identify
the failing operation. Distinguish asynchronous SourceBuffer error, synchronous
append failure and pump errors before retrying. No evidence that hidden
playback itself was the cause. Private residency 36.05 MiB before, sampled
peak 92.07 MiB, 42.64 MiB after 2, 10 and 20 seconds. Restored controls,
removed video and marker, disconnected; process, socket and idle assertion
gone. No installation or reconnect.

## Offline automation check — 2026-12-23

The interactive `debug series` command uses one existing debugger transport
and two fixed runs (see README, “Automatischer Vergleich”). No generic
script input, reconnect or installation. The first run uses the local
0.6.8 reference path, not a new measurement of installed 0.6.7. The
second explicitly selects the continuous candidate. Neither run seeks.

`tests/series.mjs` advances a simulated media clock for two 180 s runs,
using stub media and one media transfer, not a decoder. Checks include
a different ID under the same heading, navigation, remote intervention,
loss of observation, invalid memory samples, failed teardown, malformed
telemetry and a conflicting main workflow. A separate disposable check
used the packaged 0.6.7 client, controls and API with mock XHR and MSE:
two starts from zero despite saved progress, two stop requests, transfer
only in the second run. The injected expressions parsed as ES5.
Local package tests and Firefox 45 smoke passed. No TV session. These
checks do not confirm server-side cleanup, playback quality or TV timing.

## Panasonic: first automated comparison — 15:45–15:53 UTC

One approved interactive connection to installed 0.6.7. No concurrent
debugger or pending main workflow at preflight. Both local 0.6.8 variants
started from zero automatically on the selected title, fixed 2160p at 1×.
The second start followed the first stop and 20 s of follow-up measurements,
without another connection. No deliberate seek. Both stopped on the first
observed sample at or beyond 180 s. No installation or reconnect.

| Measurement | 32 MiB reference | Continuous Worker |
| --- | ---: | ---: |
| Samples (including stop) | 313 | 309 |
| Final film time (s) | 180.40 | 181.32 |
| Cumulative bytes charged before append | 108,825,484 | 112,172,304 |
| Worker acknowledgements at stop | 0 | 47 |
| Sampled private memory before / peak (MiB) | 43.9 / 126.5 | 74.9 / 129.1 |
| Private memory +2 / +10 / +20 s (MiB) | 74.9 / 74.9 / 74.9 | 47.1 / 47.1 / 47.1 |
| Elapsed minus film time, bracketing 10–176 s (ms) | +3,513 | −112 |
| Same, bracketing 68–76 / 112–120 / 156–164 s (ms) | +1,321 / +1,647 / +1,241 | +28 / −10 / +32 |

Each interval uses the last sample at or before the lower bound and the
first at or after the upper bound. Overall endpoints were 9.84–177.00 s
and 9.96–176.52 s respectively. Host times include RPC latency and
film times are rounded to 0.01 s. Largest positive-clock sampling gaps
were 1,413 and 1,555 ms. Small negative differences are not evidence of
faster playback. The reference clock repeated at 71.84 and 115.92 s, both
with a transient 0×0 reading. All 300 positive-clock Worker observations
before stop advanced at reported 1920×1080. The terminal 0×0 readings
were taken on teardown. No proof of rendered cadence or native 4K.
Different starting memory and total bytes; not a controlled memory comparison.
Final charged bytes do not establish that the last transfer was acknowledged.

The viewer confirmed uninterrupted picture and sound throughout the second
(Worker) run. No separate viewer assessment of the first run was given.
The CLI confirmed cleanup, quit exited 0 and
the local debugger socket and idle assertion were gone. No direct verification
of server-side cleanup. The failed backward seek remains unresolved.

## Offline: extra updateend during the 84.72 → 74.72 s jump (2026-12-23)

In the failed preroll capture, the final 1,637,310 newly appended bytes
equal the earlier initialization (1,363) plus fragment 18 (1,635,947).
The extra worker acknowledgement accounted for exactly the old source's
last 2,181,727 bytes. The replacement's pre-append counters (100 video
samples, 4 s span) had already seen two media fragments. That is consistent
with an attempt at fragment 19 before acknowledgement of 18, not a proof
of the native event order.

The old player used one busy flag across downloads, appends and transfers.
A synthetic extra updateend during the download of 18 made it request
19 in parallel. Rejecting that second append while the buffer was updating
reproduced the buffer failure, 46,808,237 accepted bytes and 24 worker
acknowledgements totalling 45,169,564 bytes. Without the extra event the
model continued. Upstream B2G 34 can generate a separate updateend when
duration shrinks: [MediaSource::DurationChange](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/content/media/mediasource/MediaSource.cpp)
calls [SourceBufferList::Remove](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/content/media/mediasource/SourceBufferList.cpp)
and [SourceBuffer::StopUpdating](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/content/media/mediasource/SourceBuffer.cpp)
queues updateend. We did not observe a duration decrease or this event on
the TV. The injected busy-buffer exception models an asynchronous append;
upstream Gecko 34 can finish an append synchronously.

The player now distinguishes a submitted append from the surrounding
download and worker transfer. Only the continuous candidate rebuilds on
buffered backward seeks, waits for sourceclose, and decodes hidden and
muted from the segment boundary without a native seek. The target stays
absolute until reveal. The reference keeps its previous seek strategy.
The corrected model requested only 18 until its append and transfer
completed. The 30-minute model passed with one intentional restart and
14 simulated range advances. This is not a Panasonic result.

Earlier hidden-preroll 0.6.8 ZIP SHA-256 `b7fe6f92962caf00b4d06bea57e49627cf8b294ab4055039e21f84d7b91c09dc`.
Synthetic 1080p H.264/AAC with Node worker threads and FFmpeg: all 4,000
video frames and 7,501 audio blocks matched uninterrupted playback. After
the simulated jump, captured replacement appends 18–23 matched all 551
frames and 1,032 audio blocks at or after 74 s, including timestamps.
Only the first AAC block near 72 s differed, before release. Local ES5,
69 MSE tests, packaged checks and Firefox 45 smoke passed.

Next hardware check: interactive `debug seek` per README, one new approval,
one automatic start, one backward jump, continue to 30:00 within bounds.
Telemetry distinguishes append, sourcebuffer, pump, buffer-create and
buffer-end failures and reports extra events and last attempted fragment.
Check actual output and latency with the viewer. No installation.

## Panasonic: automatic seek stalled before reveal — 16:19–16:22 UTC

One approved interactive connection, installed 0.6.7, temporary candidate
from the package above. No concurrent debugger or pending main workflow
at preflight. Idle prevention active. Automatic start from zero, 2160p
profile, reported 1920×1080. The 30-minute test **failed**.

| Host elapsed (ms) | Event | Charged bytes | Worker acknowledgements | Extra updateend count |
| ---: | --- | ---: | ---: | ---: |
| 2,882 | First initialization | 1,363 | 0 | 1 |
| 88,071 | Left at 84.20 s, target 74.20 s | 43,000,371 | 23 | 1 |
| 88,624 | New origin 72 s, fragment 18 | 44,637,681 | 24 | 2 |
| 89,169 | Fragment 19 | 44,717,641 | 25 | 2 |
| 89,709 | Fragment 20 | 46,297,712 | 26 | 2 |
| 135,844 | Automatic stop: stalled | 46,297,712 | 26 | 2 |

The guard observed updateend without an outstanding append on both
sources. This does not identify the event producer or prove the cause
of the previous attempt. Unlike that attempt, acknowledgements progressed
through 18–20. No buffer error was reported. This jump also started with
one fewer acknowledged old-source fragment, so it was not an exact replay.

The app never signalled release of picture and sound. During hidden
preroll, position() deliberately holds the requested target. The repeated
74.20 s is **not** a decoder clock reading. The log lacks source-local
currentTime and timeupdate timing, so it cannot identify where the decoder
stopped or whether hidden rendering was a factor. Capture both before
another attempt. The watchdog reported stalled 47.773 s after the command
sample. The viewer did not observe the jump; no picture or sound assessment.

238 samples, largest gap 1,166 ms. App private residency 48.0 MiB before,
108.0 MiB peak, 44.1 MiB in the terminal sample. No delayed post-stop
readings on failure. CLI confirmed cleanup, exited 1 for the failed test,
and disconnected. Local socket, runner and idle assertion gone. No
installation or reconnect.

## Offline: separate the media clock from preroll progress

Only the temporary `debug seek` probe measures source-local currentTime
and timeupdate count, local event time and event age. Each new source
resets the counters. The last event also records whether the player's
ready check passed. The stop hook captures the clock before detach, even
when the player fails between host polls. No extra RPC or timer.

In a simulated 84.72 → 74.72 s jump with origin 72 s, three watchdog
stops all showed 74.72 s as the held position. The new fields distinguished:

| Simulated behavior | Local time at stop | Last timeupdate |
| --- | ---: | --- |
| Frozen clock, continued events | 200 ms | #93 at 200 ms, age 0 ms |
| Clock passed target, no further event | 3,200 ms | #1 at 200 ms, age 48 s |
| Frozen clock and no further event | 200 ms | #1 at 200 ms, age 46 s |

The independent successful simulated run released at 74.80 s and reached
30:00. These are synthetic inputs, not a reconstruction of the unobserved
TV clock. No device access or playback change for this follow-up.

## Panasonic: local clock stalls at 72.20 s — 16:32–16:34 UTC

One approved connection, installed 0.6.7, temporary 0.6.8 Worker route,
2160p profile at 1×, observed 1920×1080. No pending main workflow or
other debugger at preflight. The automated test started once from zero.

| Host elapsed (ms) | Observation |
| ---: | --- |
| 87,939 | Left at 84.32 s → target 74.32 s; 212 timeupdates, 23 Worker acknowledgements |
| 88,672 | New source, origin 72 s, local 0 ms; no timeupdate yet |
| 89,750 | Fragment 20, 26 acknowledgements, local 204 ms; event #2 at 204 ms |
| 91,368 | Local 220 ms; event #6 at 220 ms passed the player readiness check |
| 91,902 | Local 200 ms; no new event |
| 136,021 | Watchdog stopped playback; pre-detach local 200 ms; event #6 aged 44,460 ms on the TV |

All 82 samples from +91,902 ms through stop reported local 200 ms,
readyState 3, not paused, seeking or ended. The last event and every
sampled time were short of the required 2,320 ms on the new source.
The held position of 74.32 s did not reflect progress. Missing callbacks
alone cannot explain the sampled clock; polling it instead would not
have released output at the target. No evidence yet distinguishing
visibility, mute, timestamps or decoder state. No viewer assessment.

239 samples, maximum host gap 1,216 ms. Charged 46,320,098 bytes; two
extra updateend events across the two sources. Private residency
46.2 MiB before, 101.4 peak, 48.4 terminal. No delayed follow-up on
failure. Host interval from command to stalled sample: 48.082 s.
CLI confirmed cleanup and disconnected. No remaining
debugger socket, runner or idle assertion. No installation or retry.

## Offline: visibility and mute during replacement (2026-12-23)

The earlier in-buffer seek also stalled at 72.200022 s without the
preroll code setting either flag. Conversely, the [0.6.7 reference](2026-12-22-transition-timing.md)
advanced after a handoff at 72 s: the saved samples include local
0.960022, 1.560022 and 2.360022 s. That was a drained source, not a
backward jump. Neither run isolates visibility or mute on this TV.

In upstream B2G 34 [HTMLMediaElement.cpp](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/content/html/content/src/HTMLMediaElement.cpp#l1757),
content mute sets effective volume to zero; the audio-channel suspension
flag is distinct. Document activity and document visibility inform
suspension (lines 3493–3520). [nsVideoFrame](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/layout/generic/nsVideoFrame.cpp#l429)
checks visibility for painting. [GetClock](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/content/media/MediaDecoderStateMachine.cpp#l2676)
can still follow the audio clock. None documents the Panasonic decoder.

Isolated Firefox 45.9.0, no NIC, disposable profiles, synthetic WebM.
For each track set, start normally, then replace the playing source on
the same video element four times, waiting for sourceclose. Apply the
flags before detaching, keep the document visible, and check local time
on timeupdate until at least 2,320 ms. One pass in the order below.
Cells are local milliseconds at threshold crossing / event count.

| Video element | muted | VP8 + Vorbis | VP8 only |
| --- | --- | ---: | ---: |
| visible | false | 2,369 / 10 | 2,558 / 10 |
| hidden | false | 2,439 / 10 | 2,491 / 10 |
| hidden | true | 2,565 / 11 | 2,381 / 10 |
| visible | true | 2,323 / 10 | 2,578 / 10 |

Initial fixtures failed even before the first replacement. Removing
the WebM Tags block before the first cluster made the split input play;
FFmpeg decoded frame checksums matched the original for both track sets.
This fixture adjustment is not an fMP4 workaround. All eight replacements
crossed the threshold; this tests neither audible output nor Panasonic
H.264/AAC playback. A device comparison should vary only visibility
first, keeping mute, target reporting and all stop guards unchanged.

## Panasonic: visible, muted preroll — 16:56–17:26 UTC

One approved connection, installed 0.6.7, temporary Worker candidate,
fixed 2160p at 1× from zero. No pending main workflow or other debugger
at preflight. Only the diagnostic changed the preroll CSS from hidden
to visible. The packaged player still hid it at the time.

**Viewer observation:** “Ich hab nicht gemerkt, dass es geruckelt hat.”
The viewer noticed no stutter. Audio continuity and the jump itself
were not assessed separately.

- Left at 84.24 s, target 74.24 s, new origin 72 s. Local samples advanced
  through 1.00, 1.56 and 2.16 s. Event #6 reached 2.56 s, versus 0.22 s
  at event #6 with hidden preroll. The app restored the previous mute
  setting at 74.56 s, 320 ms past target. Its timer reported 3,896 ms.
  Host log spacing to first observed release was 3,420 ms; these are
  different clocks and the host logs after RPCs. Neither measures silence.
- All 2,644 active samples from the first observed release showed
  1920×1080, readyState 3, no pause, seek or ended flag. All 2,643
  consecutive pairs advanced. From 74.76 to 1,736.28 s the host interval
  exceeded film progress by 69 ms in aggregate. The maximum gap across
  all 2,800 observations was 1,697 ms. Not perceptual or cadence evidence.
- 441 Worker acknowledgements, last attempted append index 435, two
  extra updateend events. Private residency 50.9 MiB before, 152.5 MiB
  peak, 114.0 MiB last active, 54.2 MiB terminal. No delayed follow-up.
- Automatic **limit** stop, not stalled. The last active position was
  28:56.28; the pre-detach clock reached 72 + 1,665.52 = **28:57.52**.
  Only 326,619 bytes remained after charging 1,308,296,229 of
  1,308,622,848 bytes. The next fragment likely exceeded that remainder,
  but the code also maps part, window and Worker fallback guards to
  limit. The rejected size and exact branch were not recorded.
  The input budget is cumulative, not resident memory.

CLI confirmed cleanup and disconnected. No debugger socket, runner or
idle assertion remained. No installation or retry. This is one successful
clock recovery, not proof of causation: the two attempts differed in
timing, target and bytes. The 30:00 target was missed by 62.48 s.

## Offline: separate diagnostic stop reasons (2026-12-23)

The temporary CLI now reports limit-part, limit-window, limit-total or
worker-failure instead of treating distinct guards as one limit. See
[README](../../README.md) and tests/series.mjs. With simulated eviction,
the 128 MiB comparison accepted 125,830,144 bytes, then rejected 8,388,608
bytes with 8,387,584 left. Without eviction the same fragment sequence
stopped at the estimated window instead. No limit or app package changed.
These tests cannot retrospectively classify the TV stop.

For a repeat, a proposed 1,408 MiB cumulative cap would allow 20 further
8 MiB inputs from the observed final charge. The remaining 62.48 s span
about 16 four-second fragments. This is headroom, not a guarantee of
identical input sizes, and does not change the memory guards.

## Panasonic: last confirmed position 29:59.60 — 17:35–18:06 UTC

One approved connection, installed 0.6.7 and the temporary visible,
muted preroll comparison. Only the cumulative seek-test input budget
increased to 1,408 MiB. The 8 MiB part, 104 MiB estimated window,
80/208 MiB private residency, 12 s lease and 1,980 s deadline stayed
unchanged. No competing debugger or pending main workflow at preflight.

- One automatic Left at 84.28 s, target 74.28 s, origin 72 s. The sixth
  timeupdate reached 2.52 s. The app restored the previous mute setting
  at 74.52 s (240 ms past target; app timer 3,993 ms). This is the second
  measured recovery with visible preroll, not a measure of audible output.
- All 2,695 samples from first observed release reported 1920×1080 at
  the requested 2160p profile, readyState 3, not paused, seeking or ended.
  All 2,694 adjacent pairs advanced. From 74.72 to 1,799.60 s, the host
  interval exceeded film progress by 95 ms. Maximum gap between the
  2,849 logged samples: 2,220 ms. No viewer assessment of picture or sound.
- 457 Worker acknowledgements, index 451, 1,363,973,433 bytes charged,
  112,421,575 bytes left. Private residency 56.5 MiB before, 157.1 MiB
  peak, 108.3 MiB last active. No budget or stall error was logged.
- Last row: playing at 1,799.60 s, not complete. The CLI then reported
  **Bereinigung nicht bestätigt** and exited 1. No terminal or post-stop
  readings. Local connection, runner and sleep assertion gone; no retry
  or installation. TV-side stop and cleanup, the original error and
  crossing 30:00 are unknown. Do not infer a decoder crash or a pass.
- The viewer reported that the TV was switched off and could not confirm
  a return to the detail page. The timing relative to the loss of telemetry
  is unknown, so the switch-off cannot be assigned as the cause.

Offline regression: a simulated final memory RPC failure after the TV
returned complete, followed by unconfirmed cleanup, used to hide both
the validated sample and the initial error. The CLI now logs the last
validated phase and position if memory sampling fails, preserves the
original error and reports unconfirmed cleanup separately. This models
a diagnostic gap, not a reconstruction of the actual failure.

## 0.6.8 test version — ordinary client, offline verification

Local ZIP (667,904 bytes), SHA-256 `ba0b8ffe7c03ed34c69c82de2fa102a693481154df2d838d793f257e0e5324c1`.

On Worker/Blob-capable devices the detail page now offers **Player: Standard**
or **Player: Kontinuierlich (Test)**. New sessions default to Standard; the
switch is not saved. Resume and start-over pass the same selection. The
continuous player uses visible, muted preroll itself; `debug seek` no longer
overrides visibility. This supersedes the earlier diagnostic-only setup.

- Firefox 45.9.0 VM: remote navigation to the selector, focus after switching,
  switch back and return to Play passed. Local models covered paused and
  playing jumps, repeated jumps, Stop, fallback and a simulated 30-minute run.
- Packaged player with real Node workers and synthetic H.264/AAC: all 4,000
  video frames and 7,501 audio blocks matched the continuous FFmpeg reference.
  After restarting from 72 s, the first AAC block differed before the target;
  all 551 frames and 1,032 audio blocks checked from 74 s onward matched.
- No new Panasonic connection, installation or qualification. The temporary
  device runs above do not establish full-film stability, audible seek timing
  or native 4K output for this package.
