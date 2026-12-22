# Panasonic 0.6.3: clock stops inside the replacement buffer — 2026-12-21

**Current status (2026-12-22 10:00 UTC):** [Three automatic transitions on the TV](#2026-12-22--three-automatic-transitions-on-the-tv) using the 0.6.4 player and controls in RAM on installed 0.6.3. The owner confirmed playback through the planned cutoff, with a visible stall at every switch. Not seamless; no installation.

**Hardware result (2026-12-22 09:33 UTC):** first verified real-film clock progression on a replacement source. The 2160p-profile probe drained to 71.960022 s, continued from fragment 18 on a zero-based timeline without a replacement seek, and stopped by design at 84.160022 s. Jellyfin logged 84,160 ms. The owner confirmed that both picture and sound resumed after the pause at 1:12 for the first time. This verifies one transition, not seamless or long-running playback.

**0.6.3 trigger:** [Film-specific reproduction and boundary control](#film-specific-reproduction-and-boundary-control). The 0.6.3 client retires a source with nearly eight seconds left, then requests a native seek on its replacement. The 32 MiB trigger is reproducible with the actual encoder and input. Native failure mode still unverified.

**Current recovery status:** after the 15:21 UTC experiment's unconfirmed teardown, the owner explicitly confirmed fully closing the Jellyfin app (“Hab ich gemacht”). This is owner-reported recovery, not remote verification of namespace/resource disposal. No further TV connection or test is authorized by that confirmation; do not reconnect automatically. The original failed-cleanup evidence remains below.

**Initial scope:** diagnosis only. [PR #7](https://github.com/RobinOnHisOwn/jellyfin-firefoxos/pull/7) reached main at `4c32fe3`; [rollout](https://github.com/RobinOnHisOwn/jellyfin-firefoxos/actions/runs/50805580939) passed. The authorized CLI session confirmed a running 0.6.3 on Viera/Gecko 34. Initial scope was offline diagnosis only; later owner-authorized experiments and their bounded connections are documented below. No installation or production-player change during those experiments.

## Verified on the TV

One-second passive CLI samples (UTC; values rounded to 0.1 s). The CLI label “Wiedergabe” means not ended, seeking or paused and readyState ≥3, **not** that frames are being presented. See [streamStatus](../../tools/rollout.mjs#L72).

| UTC | currentTime | reported range | observation |
| --- | ---: | --- | --- |
| 13:08:10 | 0.0 | — | start |
| 13:09:17 | 63.1 | 0–72 | advancing |
| 13:09:18 | 64.2 | 0–72 | already reached the eventual freeze position |
| 13:09:19 | 64.0 | 64–72 | range changes, brief clock regression |
| 13:09:20–13:10:04 | 64.2 | 64–76 | 42 stationary samples, 11.8 s ahead |
| 13:10:05 | — | — | video element gone |

1920×1080, ready=3, network=2, error=0 through the sampled transition. Decoded/dropped counters read zero **also while the film advanced**. Neither proves decoder failure. This CLI does not record source IDs, network responses, app error text or every event. The roughly 45 s interval fits the progress watchdog but does not identify which stop path ran. Server inspection timed out; no current request or packet evidence for the film is claimed. Sanitized trace: `/tmp/jffos-cli-063.EfLGInj8/session.log`.

Unlike [0.6.2's immediate position error](2026-12-21-stall-inside-buffer.md), the range now grows again. [0.6.3 player.js](https://github.com/RobinOnHisOwn/jellyfin-firefoxos/blob/4c32fe32b279c3c9a8cd4f22d32155ec9a873e78/app/player.js#L214) blocks subsequent appends until the target assignment has returned. This is strong evidence for a later failure. The 0.6.1 incident at 20.200022 with range 20.010666–32 followed range loss, not a known source replacement. The similar distance from the left edge is a clue, not proof: 64.2 was already the clock before replacement, so it need not represent 200 ms of decoded playback.

## Why this position recurs

The 32 MiB counter measures cumulative **appended** bytes, not retained RAM. On overflow the player discards the incoming fragment, detaches, selects a fragment by cumulative EXTINF and seeks to the saved **absolute** time. With the 8-second lookahead branch and four-second segments, segment 18 (starts at 72) first becomes eligible just after 64. Re-entering at 64.2 starts at segment 16. The actual byte count/profile was not logged.

**Offline replay, not an independent hardware reproduction:** using the existing [fixture](../../tests/mse-buffer.mjs#L7) with 1.75 MiB synthetic fragments and 1 KiB init, advancing 63.1 → 64.2 produced exactly 0–72 → 64–76 and requests 18 → init → 16 → 17 → 18. With 1.5 MiB it produced 0–76 without replacement. Holding the fake clock stationary produced the progress error on poll 46 (baseline plus 45). The fixture sets currentTime itself and simulates playing synchronously. Its green long-run tests cannot establish decoder liveness. This explains the trigger and possible termination, not the freeze.

## Research and competing explanations

1. **Non-zero timeline origin: directly relevant precedent, not a confirmed firmware defect.** [Mozilla 1089480, comments 3–6](https://bugzilla.mozilla.org/show_bug.cgi?id=1089480#c3) traces a 40 s MSE seek turning into 70.042 s when the first samples start at 30.042. [B2G 34](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/content/media/MediaDecoderStateMachine.cpp#l2074) can take the earliest decoded sample as origin, [add it to the seek](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/content/media/MediaDecoderStateMachine.cpp#l1598), and [wait for that target](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/content/media/mediasource/MediaSourceReader.cpp#l419). With a 64 s origin this would mean ~128.2, not buffered here. [Firefox 36 explicitly uses zero for MSE](https://hg.mozilla.org/releases/mozilla-release/file/FIREFOX_36_0_RELEASE/dom/media/mediasource/MediaSourceReader.h#l84). **Counterevidence:** our samples show seeking=false, unlike a persistently blocked [upstream seek](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/content/media/MediaDecoder.cpp#l856). Panasonic may have backports or a different decoder. Never just subtract 64 from currentTime while leaving absolute buffers.
2. **Decoder reattachment / A/V clock:** a loaded buffer is not proof that the clock runs. [Gecko's clock](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/content/media/MediaDecoderStateMachine.cpp#l2691) can follow the audio sink. Compare fresh playback against reusing the video element, independent of start time. [hls.js 1.6.13](https://github.com/video-dev/hls.js/blob/v1.6.13/src/hls.ts#L656) uses detach/reattach for media **error recovery**, not as evidence for periodic rotation. Its [support matrix](https://github.com/video-dev/hls.js/blob/v1.6.13/README.md#L295) does not cover Gecko 34.
3. **Fragment independence / timestamps:** [HLS](https://www.rfc-editor.org/rfc/rfc8216#section-3) and [MSE ISO BMFF](https://www.w3.org/TR/mse-byte-stream-format-isobmff/#iso-random-access-points) distinguish playable random access from a nominal playlist boundary. [Mozilla 1268868](https://bugzilla.mozilla.org/show_bug.cgi?id=1268868#c5) documents a DTS gap despite reported buffer. Verify real segments 15–18 with the matching init: first independently decodable frame, per-track DTS/PTS continuity, AAC start, and decode from 16 vs 15. [Shaka v4.16](https://github.com/shaka-project/shaka-player/blob/v4.16.0/lib/media/streaming_engine.js#L1775) may fetch a preceding segment to tolerate drift; this is not a fix for a doubled timeline.
4. **Continuous source is the control.** [MSE eviction](https://www.w3.org/TR/2016/REC-media-source-20161117/#sourcebuffer-coded-frame-eviction) is implementation-specific. [B2G 34 SourceBuffer](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/content/media/mediasource/SourceBuffer.cpp#l391) leaves coded removal unfinished; append uses a 75 MiB threshold with [read-offset limits](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/content/media/mediasource/ResourceQueue.h#l108). Not a Panasonic memory guarantee. No unlimited buffering, larger guessed budget, blind seeks, timeout or quality changes.

## Verified offline discriminator

Project FFmpeg 8.1.3, synthetic 76 s test pattern and sine, 640×360/25 H.264 baseline, closed 100-frame GOP, AAC stereo 48 kHz, independent four-second fMP4 HLS ([muxer docs](https://ffmpeg.org/ffmpeg-formats.html#hls-2)). With the same init, fragments 16–18 decode alone: all 300 video frames match continuous playback. Only the first of 563 common audio blocks differed; with fragment 15 pre-roll none differed. This does not account for a 45-second freeze.

For a **controlled time-origin pair**, keep init, payloads, ordering and durations unchanged. Subtract exactly 64 seconds in each track's own timescale from the synthetic fragments' tfdt and sidx presentation times. This follows the general pattern of [historical hls.js 1.4.14 offsetStartDTS](https://github.com/video-dev/hls.js/blob/v1.4.14/src/utils/mp4-tools.ts#L552), not a proposal to ship a custom parser. Simple FFmpeg remuxes with and without copyts had different init edit lists and were rejected as controls.

- Verified via ffprobe: all 300 video and 563 audio packet payload hashes, durations and flags identical, PTS and DTS differences exactly 819200/12800 and 3072000/48000 seconds respectively. First video/audio timestamps 64.021016/64.021333 vs 0.021016/0.021333.
- FFmpeg decoded both with no errors and identical per-frame video and audio checksums. **No Gecko decoder test.** Temporary fixture and probes: `/tmp/jffos-evidence.We01BhyG/{16.mp4,shifted.mp4,shift-fixture.mjs,replay.mjs}`. Do not treat these as actual Jellyfin segments.

## Proposed acceptance experiment (first attempt below)

Use the identical synthetic payloads above with sufficient finite duration and unchanged event order. Compare first attachment vs replacement on the same element, each with absolute 64.2 vs local 0.2 position; use the same warm-up for both replacement cases. Keep A/V, append order, dimensions and requested relative sample constant. Record exact target, buffered ranges, readyState, seeking/seeked, waiting/playing/error, wall-clock progression and observable picture/sound. Require at least 8 s of real advancement across two fragment boundaries, repeat in reverse order. Stop if the fresh local control fails. No installation, runtime playback test or new connection is authorized by this analysis.

- Only nonzero variants fail: investigate a zero-based media timeline, translating position, progress, seek and duration consistently. Do not rely on timestampOffset without a behavior test (the B2G 34 setter stores it but the inspected append path does not apply it).
- Only replacements fail: prioritize continuous playback with measured, bounded eviction; isolate decoder reuse before designing another reset.
- Only absolute replacement fails: interaction, not a single-factor result. If all pass, inspect the real fragments, memory pressure and actual event order before selecting a fix. Require repeated real rotations and a longer real-film run before release.

## First authorized synthetic trial — 13:39 UTC

The owner subsequently requested the four-way test. The idle TV CLI could only inspect existing playback; it was closed before a single newly approved test connection. Verified running 0.6.3, Viera/Gecko 34 and no active video. The probe used a private temporary video element with the synthetic clips only. No credentials, Jellyfin stream requests, persistent player changes or installation.

Control A (fresh, local) reported init updateend at 6 ms and first fragment updateend at 8 ms; 640×360, readyState 3, no visible buffered range yet. Setting 0.2 returned with seeking=true. At 11 ms the update-handler catch fired with paused=false, seeking=true, error=0. The trial ended after 13 ms. **This is not a measured playback freeze:** the first harness did not distinguish a synchronous play-path exception from a subsequent append failure. B–D and reverse order did not run. The guard stopped the experiment; cleanup and namespace removal confirmed, disconnected 13:39:57.723 UTC with no reconnect. Sanitized trace: `/tmp/jffos-abcd.0YhxoM5x/results.jsonl`.

Revised the temporary harness only. It distinguishes seek, play and individual appends with allowlisted exception categories and state flags. Subsequent fragments are submitted on a later timer tick when not updating, rather than inside the play call's turn. Offline injected failures first reproduced the ambiguous result; now play and append failures are distinct. Model checks for both event orders, ordered trials, idle guard, stop on failed A, key abort, lost heartbeat and cleanup passed. The revised probe is **not hardware-tested**. A new one-off connection requires fresh approval.

## Second explicitly authorized attempt — 14:31–14:32 UTC

Owner requested a restart. No established local TV debugger socket before launch; one connection, no retries. The revised probe confirmed Viera/Gecko 34, installed/running 0.6.3, idle app and matching fixture hashes. Sanitized capture: `/tmp/jffos-abcd.0YhxoM5x/results-retry.jsonl`.

A (fresh element/source, local 0.2 target) no longer threw in the setup/play/append path:

- First fragment updateend at 10 ms, readyState 3; currentTime assignment 0.2 returned at 11 ms, play returned at 12 ms.
- Media append #2 completed at 43 ms **while seeking was still true**.
- Seeked at 120 ms with position **0.021333**, not the requested 0.2; range 0.021333–4.032.
- Media append #3 completed at 182 ms, range 0.021333–4.0. All three media updateends plus init were recorded, but the reported buffer never became twelve seconds.
- Position reached **0.200022**, then remained stationary through the ~17 s deadline. Paused=false, seeking=false, readyState 3, error=0. A native stalled event at 3191 ms does not itself identify the cause.
- A ended as **timeout** after 17281 ms. B–D and reverse order were deliberately not run. Cleanup/namespace removal confirmed and disconnected at **14:32:06.375 UTC**; no local established TV socket afterward.

**Interpretation:** a fresh, locally timed entry can exhibit a similar clock freeze. This is not a clean successful baseline and cannot select a production fix, prove the 64 s timeline hypothesis, or establish that a replacement is necessary for the symptom. In particular, the harness still appends during the initial seek and uses a rebased midstream clip, not an untouched normal-from-zero startup. Verify a known-good unmodified startup/control and the seek/append order before another four-way comparison. Reported buffered coverage and updateend are not decoder-liveness or twelve-second-coverage guarantees.

No app source or installed package change. Only the research journal and temporary test files/logs were changed; no publication or new TV attempt beyond this consumed approval.

## Offline continuation: parser audit and limits of the control

Owner requested continued analysis, not a new connection. No TV access was initiated. The following are observations of public upstream source and local synthetic files, **not an execution of Panasonic's native parser**.

### A concrete mixed-track parsing hazard in the versioned source

[MP4ContainerParser](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/content/media/mediasource/SourceBuffer.cpp#l190) constructs a new MoofParser on each call and carries only one mdhd timescale forward. [ParseMdia](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/media/libstagefright/binding/MoofParser.cpp#l84) overwrites that value for each selected track. The header [explicitly calls the all-track composition-range workaround incomplete](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/media/libstagefright/binding/include/mp4_demuxer/MoofParser.h#l129). In our fixed synthetic init, the video timescale is 12800, audio 48000, with audio last. Per-media-call parsing with track selection zero then uses the retained 48000 to convert both tracks.

A bounded read-only BMFF inspection of the unchanged files, with inline assertions against the inspected SourceBuffer logic, gives:

| Original-from-zero fragment | Raw per-track media intervals | Single-timescale composition extent |
| --- | --- | --- |
| 0 | video 0–4; audio 0–4.032 | 0–4.032 |
| 1 | video 4–8; audio 4.032–8.021333 | **1.066666–8.021333** |
| 2 | video 8–12; audio 8.021333–12.032 | **2.133333–12.032** |

These are raw fragment times, before MP4 edit-list adjustments used by ffprobe's displayed packet timeline. The same calculation produces backwards extents for rebased 16–18 and absolute 16–18. The [SourceBuffer overlap branch](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/content/media/mediasource/SourceBuffer.cpp#l586) discards/recreates a decoder when start ≤ prior end. This is a plausible way for harmless-looking appends to cause hidden decoder churn. It is not proof of the hardware's branch, nor a prediction that only mixed tracks trigger that branch: its equality test also treats touching intervals as overlap.

The [reported buffered implementation](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/content/media/mediasource/SourceBuffer.cpp#l282) explicitly has TODOs about active decoders and per-track intersection and unions child-decoder ranges. Reader selection [skips discarded decoders](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/content/media/mediasource/MediaSourceReader.cpp#l239). Thus a reported range and usable decoder data are not equivalent, even in this source's concrete implementation.

Verified locally: `/tmp/jffos-evidence.We01BhyG/inspect-bmff.mjs`, output `inspect-bmff-results.txt`; source-shape, known track/timebase, bounded box/trun and expected legacy-branch assertions pass. This reproduces the relevant arithmetic only. It does not compile the browser, reproduce the TV's four-second range, or prove that its actual film has these timescales.

### Related upstream fix, with an important mismatch

[Mozilla 1183196](https://bugzilla.mozilla.org/show_bug.cgi?id=1183196#c10) includes a reported stall involving multiplexed audio/video. The [reviewed patch](https://github.com/mozilla/gecko-dev/commit/b2e8611aaad6f7e88ae6f5d4f41f37d3f9dae0e9) corrects track selection; target milestone Firefox 42. **Do not identify this as our bug:** [comment 22](https://bugzilla.mozilla.org/show_bug.cgi?id=1183196#c22) says that case involved separate audio-only and video-only moofs; our synthetic moof contains both tracks. It establishes a relevant compatibility problem family, not a ready client-side fix or proof that splitting buffers solves this firmware.

Likewise, [AudioSink's 200 ms startup threshold](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/content/media/AudioSink.cpp#l360) makes the audio clock worth investigating, but does not diagnose the 0.200022 stop: 0.2 was also the requested seek. Gecko version alone does not establish which Panasonic patches/backends are present.

### Corrected next decision

The A–D matrix is blocked by its failed control. Do not select a production zero-timestamp patch, buffer budget, quality reduction or periodic seek from these results. Existing model tests are state-machine tests, FFmpeg is an independent decoder, and hls.js's modern compatibility is not Gecko-34 hardware evidence.

Before repeating a four-way test, establish an unchanged **true-from-zero** finite control: original init plus original early fragments, no seek, honest duration/end handling, no overlapping updates, and actual sustained progression. The attempted A used edited midstream fragments, a 0.2 seek before buffered coverage was visible, an append during seeking, and duration 180 without endOfStream for a twelve-second fixture. These are material confounders. A new video/MediaSource also does not establish a cold application/codec state.

Only after that control works, vary one factor: the same data with a seek after coverage and update completion, with no append during the seek. If the no-seek control fails too, isolate audio/video track packaging rather than infer an origin or replacement failure. Any additional hardware test or app restart needs its own explicit authorization and connection approval. No such test or production change was performed here.

## Authorized true-from-zero control — 15:05 UTC

Owner said “go on” after the proposed control. Announced the scope and firmware approval; opened exactly one new connection at 15:05:02 UTC, approved and identity-checked as running 0.6.3/Viera34. No existing established TV debugger socket. No reconnect, app restart, Jellyfin API call, installation or production-player modification.

### Different, explicit control construction

Used **unchanged** init plus original fragments 0–2, byte-for-byte identical to the first 1493665 bytes of the synthetic original-from-zero file. SHA-256 `eeeb6f209595410289a65d873b40f02fe975ac8c472470cb1ba2d18c70594210`. Same 640×360/25 constrained-baseline H.264 and stereo AAC. ffprobe reports video 12.021406 s/audio 12.032 s; project FFmpeg decodes both without errors.

All these bytes are submitted in **one complete append**, not three streaming media appends. This deliberately establishes the simpler [MDN finite-stream sequence](https://developer.mozilla.org/en-US/docs/Web/API/MediaSource/endOfStream): append, updateend, endOfStream, play. No manually invented duration. This changes granularity and EOF handling relative to the old A; its success is not a one-variable explanation of that old failure.

G does not assign currentTime at all. S uses identical bytes in a fresh video/source after G cleanup, waits for complete append, metadata and visible coverage, calls EOF, assigns 0.2 while paused and waits for seeking to clear before play. No concurrent append/seek. This ordering differs from the production player's immediate play request after position assignment.

Temporary harness and sanitized log: `/tmp/jffos-zero.fjJi4u3T/{fixture,run,test}.mjs`, `results.jsonl`, `control.mp4`. Its mock regression failed against the earlier harness (the first control assigned currentTime). New mock checks pass for exact bytes, early/late metadata, no seek in G, EOF before play, post-append seek in S, no second trial after failure, stopped clocks, play/append faults, implausible clock jumps, key abort, lost heartbeat and cleanup. These check protocol behavior, not hardware decoding.

### Hardware observations

| Case | Observed result |
| --- | --- |
| G, no seek | One append complete at 45 ms, metadata 46 ms, buffered 0–12.032. EOF at 76 ms, play at 96 ms. Clock advances through 4 and 8 s, finishing **8.040022 at 8676 ms**. Both video and SourceBuffer ranges stay 0–12.032; duration 12.032; media error 0. |
| S, seek before first play | One append complete 28 ms, metadata 29 ms, full range 0–12.032. EOF 201 ms, target 0.2 at 202 ms. Seeking event 203 ms changes readyState 3→1. Remains **0.2, seeking=true, paused=true, readyState=1** until **22002 ms timeout**, still full buffer/duration and media error 0. No seeked event and **no play call** for S. |

G is the first successful **measured media-clock** control. No owner confirmation of visible picture/audible sound or meaningful hardware frame counters was collected; do not broaden that acceptance claim. A native stalled event at G 3203 ms occurred at clock 2.640022 and did not stop subsequent progress. Thus that network-facing event alone must not be used as evidence of a playback freeze.

### What this does and does not distinguish

Verified: these unmodified early fragments, combined A/V MIME and basic MSE startup can sustain clock progression on the TV. The tested **paused seek-before-play after EOF** fails to complete even when metadata and the full short buffer are visible. Therefore the next investigation should target seek lifecycle/decoder state, not just HTTP delivery or a blanket “Gecko cannot play this fixture” assumption.

Not verified: that seeking alone causes the production 64.2 freeze. S was second, after a previous decoder, and used an ended finite source; the production rebuild is generally open and requests play without waiting for seeked. The previous synthetic failure had seeking=false after initially completing a seek. Keep these differences explicit. There is still no absolute-vs-local or fresh-vs-reused-source matrix result.

A minimal next discriminator would keep the **same successfully playing element and source**, then pause and seek back after measured progress, rather than introduce another attachment. This can separate pre-first-play seeking from a seek in an already running decoder without changing payload/EOF. It is proposed, not executed; another connection requires fresh approval. No production fix is justified yet.

Both trials' resources/listeners/timer/blob URLs and private namespace were removed and verified. Disconnected **15:05:43.532 UTC**, no established local TV debugger socket afterward. Research files only; no commit, publication, installation or app source change.

## Authorized same-source warm seek — 15:12–15:13 UTC

Owner confirmed the proposed same-source experiment. One newly approved connection, running 0.6.3/Viera34 verified, idle/MIME/fixture guards unchanged. No pre-existing local established TV debugger socket, app restart, installation or Jellyfin request.

The same untouched 1493665-byte fixture and full-append/EOF sequence were reused. G must first achieve eight measured seconds with no seek. On G pass, **retain that video element, MediaSource, SourceBuffer and listeners**; pause it, request 0.2 and wait for seeked before requesting play again. No second attachment, URL allocation, append, metadata barrier or EOF call between G and W. Model regression fails against the old two-element harness; new tests assert exactly one video, MediaSource, append and EOF, plus late/early metadata, eight-second precondition, paused/non-updating seek, failure guards, a stalled warm seek, interruption and cleanup.

Temporary probe/log: `/tmp/jffos-warm.0prHhmM9/{fixture,run,test}.mjs`, `results.jsonl`. Host timestamps **15:12:55.603–15:13:35.379 UTC**.

- G: full 0–12.032 range, metadata at 52 ms, EOF 243 ms, play 249 ms. Clock reaches **8.160022 at 8643 ms**, media error 0. Again a native stalled event does not prevent progress.
- W: pause returns at clock 8.160022, readyState 3. Target 0.2 set at W 200 ms; seeking at 204 ms, readyState becomes 1.
- W remains **0.2 / seeking=true / paused=true / readyState=1** until **22199 ms timeout**, with both reported ranges 0–12.032, duration 12.032, SourceBuffer not updating and media error 0.
- Exactly one append and one play call in the complete trace; no seeked event. No post-seek play request was made because the harness waits for completion.
- Cleanup and namespace removal verified; disconnected **15:13:35.379 UTC**, no established local TV debugger socket afterward. No reconnect.

**Narrower conclusion:** the paused seek-after-EOF failure also occurs on the very same source that just advanced eight seconds. It is not confined to seeking before first play or to a second JavaScript-level attachment. This does **not** establish that the internal native decoder was unchanged: a seek can flush/reinitialize it, which this instrumentation cannot observe. Nor does it prove the production 64.2 freeze; production requests play immediately after assignment and generally has an open stream.

**Next discriminator, not executed:** preserve this single-element protocol but match production's currentTime assignment followed immediately by play, recording seekable ranges as well as buffered ranges. A success would identify a limitation of the paused wait-for-seeked protocol, not an app fix. Continued failure still requires separating EOF/open-source behavior and inspecting the native seek path before claiming causality. Do not prescribe “wait for first playback before seeking” as a fix: the warm paused case already fails. New TV access requires another explicit approval.

No confirmation of picture/sound from the owner was received; success remains measured-clock acceptance only. No app code, release, commit, publication or installation.

## Authorized same-source seek with immediate play — 15:20–15:21 UTC

Owner requested continuation. Exactly one newly approved connection, running 0.6.3/Viera34 verified. Same unchanged fixture hash, one video/MediaSource/SourceBuffer/append and EOF. G again advances eight seconds; I then pauses, assigns currentTime 0.2 and calls play **in the same callback**, without waiting for seeked. The probe now records video.seekable and requires target coverage before assignment. No production-player mutation, installation, Jellyfin request or reconnect.

Local regression against the previous warm harness fails because that harness waits for completion; the new async mock requires the second play while seeking is still true. Green checks retain single-instance/append/EOF, byte identity, early/late metadata, no seek during G, no jumping-clock false pass, frozen seek/fault/abort/heartbeat behavior and refusal to seek outside reported seekability. These are protocol checks only. Probe and sanitized capture: `/tmp/jffos-playseek.97Cm2CWJ/{fixture,run,test}.mjs`, `results.jsonl`.

### Observed before the transport failure

- Connection starts **15:20:45.750 UTC**; running guard passes at 15:20:50.187.
- G metadata at 49 ms, EOF 115 ms, play 121 ms; pass **8.040022 at 8715 ms**.
- I pause at 8.040022; target 0.2 assigned at I **209 ms**, play returns at **211 ms** with paused=false and seeking=true.
- A native playing event at 215 ms still has readyState=1/seeking=true: playing is not a liveness proof.
- Through the last sample, **I 21799 ms / 15:21:24.529 UTC**, position stays **0.2**, readyState=1, paused=false, seeking=true, error=0. Video/SourceBuffer buffered and video seekable all report **0–12.032**; SourceBuffer not updating, duration 12.032, MediaSource ended.
- No seeked event, second metadata event or new append. Thus neither waiting for play nor an unreported/out-of-range seek target explains this observed failure. EOF remains a material difference from the production mid-film stream.

### Cleanup is NOT verified

No final I result or end marker was received. At **15:21:54.957 UTC** the host reports observe/link-closed, then **cleanup=false** and disconnect. It exits 1. There was no established local debugger socket afterward and no reconnect.

The last observation-to-close interval is **30428 ms**, consistent with the RDP library's configured 30000 ms per-request deadline. The loss of replies begins near the probe's planned 22 s finish/teardown boundary. A blocking native call during finish or pause/remove-src/load is plausible, but **not localized or proven**: finish reads native properties before releasing the element and cannot deliver queued results until the JS turn returns. A transport failure cannot identify the exact blocked operation. Do not report a confirmed I timeout result or successful automatic removal.

Owner was immediately warned and asked to close the app fully if the test picture remains. No owner confirmation yet. Do not rely on heartbeat/safety timers to remove a helper if the JS/native media thread is blocked, and do not open a second connection to recover it without fresh explicit authorization.

**Conclusion:** immediate play does not clear the measured seek stall in this finite ended-source case; the issue is not merely the test awaiting seeked. The production 64.2 case still differs in EOF/state and reports seeking=false. Stop additional hardware variants until the app state is recovered. Any later diagnostic should separate result delivery from individual native teardown calls so an unresponsive load/pause cannot hide the last outcome; this is proposed, not hardware-verified. No production fix or new release selected.

## Film-specific reproduction and boundary control

**2026-12-21, 15:26–15:42 UTC.** SSH access recovered. Matched the 0.6.3 film run to Jellyfin's **13:08:13–13:10:07 UTC** session and single corresponding transcode. The server recorded **64200 ms** at stop. The stop request preceded a clean FFmpeg exit (media time 10:16.93, 5.37×, exit 0). All nine compared transcodes from 10:34 through 13:10 had the same input and encoder arguments up to the output paths and no input seek. Four 0.6.1 runs stopped at 20200 ms, its no-partial-removal control at 31400 ms (test limit); three 0.6.2 runs at 64200, 64200 and 64960 ms. Do not equate server stop reports with a native stack trace.

### Observed server data vs reconstruction

No original MP4 fragments remained in the transcode cache. Re-encoded **the same source**, not a test pattern, twice with the running container's FFmpeg 8.1.3-Jellyfin, matching encoder/muxer options to the logged command. Output only to fresh private temporary directories as UID 1000 with reduced priority, input read-only, no API sessions or configuration changes. Removed both temporary directories and verified absence. No media or identifiers in the repository.

1920×1080 at 25 fps, x264 baseline Level 5.1, closed GOP, forced keys every 4 s, AAC via libfdk_aac at 48 kHz, HLS fMP4, copyts and frag_discont+skip_sidx. The two re-encodes are **not byte-identical**. They agree on the decisive boundary:

| Reconstruction | Bytes through segment 17 including init | First rejected segment | Start |
| --- | ---: | ---: | ---: |
| 84 s | 33,279,377 | 18 | 72 s |
| 180 s | 33,262,006 | 18 | 72 s |

In the first run, segment 18 adds 1,635,947 bytes → **34,915,324**, exceeding **33,554,432**. In [pump](../../app/player.js) the selected top profile prefetches when next.start < currentTime + 8. Therefore 72 becomes eligible just **after 64**, not at 72. At response time the code calls rebuild with the current clock, not with the next segment start. At 64.2 it detaches with **7.8 seconds already buffered**, then requests init, 16, 17, 18 and assigns 64.2 to currentTime. On upstream [MediaDecoder::Seek](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/content/media/MediaDecoder.cpp#l628) currentTime is set before completion; seeing the requested number again proves no playback by itself.

**Executable counterfactual:** [tests/mse-buffer.mjs](../../tests/mse-buffer.mjs) now supplies actual reconstructed sizes to the unchanged 0.6.3 player. At 64.0 there is one source, 0–72. At simulated 64.2:

| Segment 18 | Sources | Requests from that point |
| --- | ---: | --- |
| 1,635,947 B (re-encode) | 2 | 18 → init → 16 → 17 → 18 |
| 275,055 B (exact fit) | 1 | 18 |
| 275,056 B (one byte over) | 2 | 18 → init → 16 → 17 → 18 |

Only the incoming length changes in the last two rows. A separate local diagnostic distinguished clock movement from currentTime assignments: initial 0 and replacement 64.2, with a 0–72 → 64–76 transition. This **reproduces the client-side cause of the discontinuity**, not a native hang. The model advances a fake clock and intentionally does not assert that re-fetching played segments is desirable. Original TV logs do not directly expose the counter, individual 0.6.3 responses or a decoder trace. No evidence that this is a physical memory limit, a corrupt sample at 64.2, or a 64-second server timeout.

### Decoding and bounded alternative

Init plus 16–18 alone: first video and audio PTS/DTS **64.000000**; first video packet flagged key. No DTS gaps in the inspected tracks of 0, 15, 16, 17, 18. Video spans 60–64–68–72–76; audio spans 60.010667–64–68.010667–72–76.010667. All 300 decoded video frames match continuous decoding. One of 563 audio blocks differs when starting directly at 16; including 15 eliminates it. This does not account for a persistent stall in FFmpeg. It is not a test of the Panasonic decoder.

**Proposed, not deployed:** keep the existing byte limit; let buffered data play out before continuing at the first unappended fragment, rather than detaching early and seeking back into an overlapping range. A zero-based new source needs per-track timestamp adjustment, not just changing currentTime: the [Jellyfin v12.4 controller](https://github.com/jellyfin/jellyfin/blob/v12.4/Jellyfin.Api/Controllers/DynamicHlsController.cs#L1429) rejects nonzero startTimeTicks from the client and [uses copyts](https://github.com/jellyfin/jellyfin/blob/v12.4/Jellyfin.Api/Controllers/DynamicHlsController.cs#L1642). On this logged format there is no sidx; use the **init track timescales**, not a hardcoded common scale. See [hls.js offsetStartDTS](https://github.com/video-dev/hls.js/blob/v1.4.14/src/utils/mp4-tools.ts#L552).

In the 180 s re-encode, simulated drain boundaries were **72, 116 and 160 s** (segments 18, 29, 40). At each, compared three fragments plus original init with the same bytes after subtracting the boundary in the two tfdt timescales (12800, 48000). Verified exact PTS/DTS shifts, identical packet hashes, durations and flags. Decoded frame checksums were identical before/after shifting for **900 video frames and 1688 audio blocks** across these three windows. Video begins at 0 each time; audio begins at 0, 0.010667, 0 respectively, preserving inter-track skew. This checks timestamp translation, **not** a seamless splice or playback of an entire film. Any implementation must also translate UI/session/seek times and distinguish internal source completion from title completion. Do not increase the budget, claim firmware compatibility or ship a generic MP4 rewrite from these measurements.

**Verification:** 21 MSE model cases passed with the project Node 24.22.3 executable, including both sides of the one-byte boundary. `devenv --no-tui test` passed package and launcher checks; `git diff --check` passed. No hardware decode assertion from these tests.

**One remaining causal control:** prepared a local-only, bounded diagnostic in `/tmp/jffos-repro.KviYU9q1/{drain,test-drain}.mjs`. For one from-start playback, keep the same checks and reject the overflow as before, but hold the old source without another append, rebuild or seek. Record crossing index, prior bytes, incoming bytes, playhead and buffered end. Stop deliberately at 70 s, before the 72 s buffer end, or at the safety deadline. The model verifies constructor restoration, no extra append/source/seek, stop and cleanup. The 0.6.3 player source matches the immutable rollout ZIP. **Not run on the TV.** If the same film advances past 64.2 to 70 on that existing buffer, it directly implicates the discarded-source path rather than segment 16 decoding in place. If it stalls without detaching, the reset alone is insufficient to explain the failure. No new TV access, app change, installation or publication in this investigation.

### Owner-approved bounded test not started (15:47 UTC)

Owner replied “ok” to the one-run hold-buffer control. The runner waited for one TV approval; it did not reuse actors or connect in parallel. The device/installed-app/version/running-app identity guard did not pass after approval. The probe was never armed or uploaded, no video element/test overlay or playback/Jellyfin session was created, and no TV-side change was made. Runner exited at **15:47 UTC** with no reconnect; no established debugger socket afterward. The owner had previously confirmed fully closing Jellyfin to recover the prior test, so leaving it closed was respected. Proposed control itself remains unrun. To run it, owner must launch the Jellyfin app and grant a fresh TV connection approval. This is the one real blocker, not missing code: the offline reproduction and production-trigger regression are available and green.

### Corrected retry: armed, but no observed playback (16:13–16:16 UTC)

Owner explicitly requested another attempt. Before opening the connection, inspected and corrected the film runner: it still contained an obsolete synthetic-fixture put/start/poll protocol although the prepared probe exposes arm/status/cleanup. It could not have executed that film control correctly. **The previous 15:47 attempt only logged identify/guard-or-cancel, so the specific “app closed” cause claimed then was not established.** Its installed/running substage was not recorded. Do not retain that attribution as a verified fact.

New local runner tests reproduce the obsolete-protocol defect and verify a single arm/status/cleanup execution, identity refusal before mutation, safe status allowlisting, same-connection wait for an app to open and cleanup. An additional red/green check fixed the /tmp vs /private/tmp CLI entry-point comparison on macOS before any connection. The native teardown is now a separate host request: the probe records reaching 70 and pauses; only after the host receives that result does it call stop/cleanup. The model confirms result availability before teardown. Production files and installation remain unchanged.

Host PID 15919 opened **one** approved connection at **16:13:46.648 UTC**. Verified device, installed 0.6.3, running app and fresh console actor; armed at **16:13:51.725**. Owner was immediately told to start the same film with From-start and matching quality, then reminded while the same connection remained open. Every sample stayed phase=armed, started=null, video=false, crossing=null. The wrapper was never invoked in the observed app context. No native seek, media append, playback session or test overlay was initiated by the diagnostic.

At the predeclared 180 s arm expiry, phase becomes restored/done, reason **not-started**, original constructor equality true. Final cleanup confirms restored=true, video=false, markerRemoved=true. Disconnected **16:16:52.059 UTC**, no live host process or local debugger socket afterward. No reconnect. Read-only server logs also show no Firefox OS session entry in 16:13–16:17, which is consistent but not independent proof of owner input. The playback-vs-no-reset causal control remains **unrun**, not failed. Do not blame an app-closed guard or claim the owner attempted playback without asking what was visible.

Current files: `/tmp/jffos-repro.KviYU9q1/run-drain.mjs`, `drain.mjs`, `test-runner.mjs`, `test-drain.mjs`, sanitized `result-drain-retry.jsonl`. No new consent can be inferred from this expired connection.

### Timing mismatch resolved against server logs

Owner reports starting the film and seeing the normal failure. Checked timestamps before attributing this to an incorrect actor/global: probe restoration/disconnect **16:16:52.059**, first matching server transcode activity **16:17:34**, FFmpeg start **16:17:35**, Playing report **16:17:37**, Stopped **64200 ms at 16:19:29**. The server/host clock difference is bounded within roughly **−0.21 to +0.73 s**, far less than the 42 s separation. The re-try transcode input and encoder arguments up to output paths match the earlier 13:08 attempt exactly, with no input seek.

Thus the reported movie playback was **after** the diagnostic's three-minute arm expiry. It ran the restored original player. There is no observed armed/active overlap to support either “hold-buffer failed” or “the debugger looked at the wrong document.” Initial suspicion of an observer-context fault is not established by this attempt. [TVControls](../../app/controls.js#L31) resolves window.JellyfinPlayer when constructing a stream; the local one-shot wrapper follows that call path.

Corrected the **test coordination only**:
- While the host actively polls an armed diagnostic, renew its **12 s observer lease** instead of expiring merely because three minutes passed. Loss of the observer still restores the original constructor within the lease, subject to normal JS timer execution.
- Host limits pre-play wait to **10 minutes**; the existing **105 s bound from player construction** remains unchanged. This is not a playback watchdog increase.
- Host logs playback-confirmed only after a nonpaused/nonseeking media clock ≥1 s with data. Result-at-70 is still delivered before separate native teardown.
- Fixed another pre-hardware runner defect caught by realistic tests: started is a Unix-millisecond timestamp (~1.8×10^12), not a <10^9 media-time value. It now has separate safe-integer timestamp validation. Realistic-epoch, delayed-start, arm-timeout, lease-renewal and observer-loss cases pass.
- Added an end-to-end **local** host/probe integration test using the probe's actual JSON, reconstructed fragment lengths and modeled source lifecycle. It covers actual status validation, first crossing, held source, reached-70 observation and scoped cleanup. Native rendering is not modeled.

Files remain `/tmp/jffos-repro.KviYU9q1/{drain,run-drain,test-drain,test-runner,test-integration}.mjs`. All local protocol/model/integration checks pass. No connection/retry, playback mutation, deployment or installation in this timing investigation. A new approved connection is required to exercise the corrected operator coordination on the TV.

### Same film, different profile (16:29–16:31 UTC)

- **Verified TV:** the approved one-shot session armed at 16:29:51.642; the operator selected 1080p. Across 189 samples from 1 s onward, the TV reported 1280×720 and no media error or pending seek. At 63.960022 and 64.560022 s the original failure position was crossed. Final sample: 101.720022 s, buffered 0–120 s. No overflow was observed, so the hold branch never executed. Stop reason was `diagnostic-limit` (105 s timer from construction, not media time); restored constructor, absent video, marker removal and disconnect confirmed at 16:31:48.968. Server reported Stopped at 101920 ms. Evidence: `/tmp/jffos-repro.KviYU9q1/result-drain-lease.jsonl`.
- **Verified server:** same input, 1920×1080 at 25 fps, video bitrate 7,209,746 bit/s. The lower run used 3,000,000 bit/s maxrate and a 1280-wide scale cap. The prior 2160-profile run used 7,209,746 bit/s maxrate, a 3840×2160 ceiling and 1920×1080 output. Neither profile guarantees its named resolution.
- **Explanation (Jellyfin v12.4):** [player](../../app/player.js) sets maxFramerate 30. [TargetFramerate](https://github.com/jellyfin/jellyfin/blob/v12.4/MediaBrowser.Controller/MediaEncoding/EncodingJobInfo.cs#L304) uses this request cap on transcodes, **not** the input's 25 fps. [StreamingHelpers](https://github.com/jellyfin/jellyfin/blob/v12.4/Jellyfin.Api/Helpers/StreamingHelpers.cs#L200-L245) calls [ScaleBitrate](https://github.com/jellyfin/jellyfin/blob/v12.4/MediaBrowser.Controller/MediaEncoding/EncodingHelper.cs#L2818-L2849), doubling 3 Mbit/s for the resolution calculation only. [ResolutionNormalizer](https://github.com/jellyfin/jellyfin/blob/v12.4/MediaBrowser.Model/Dlna/ResolutionNormalizer.cs) maps the inclusive 6 Mbit/s reference threshold to 1280 pixels, i.e. 720p here. When output bitrate equals input, the requested ceilings are retained; the observed 4K scale filter does not upscale this film.
- **Not established:** passing 64.2 s with a different transcode and prefetch window does not isolate source replacement or establish long-run stability. No change to production profiles, limits or player. The temporary runner now waits for the explicit 4K · 2160p details button on the same connection, then rechecks selection at construction. Wrong-profile playback is not taken over. Delayed selection, wrong-profile timeout, selection race, 70 s hold and cleanup passed locally, as did `tests/mse-buffer.mjs`. No new connection since 16:31.

## Authorized film-profile held-source control — 17:33–17:35 UTC

Owner authorized a fresh one-shot connection and confirmed the app request. The first request had expired before approval and was verified closed; no overlapping connection. Second request connected at 17:33:56.927 UTC. Device/app/0.6.3 and the explicitly selected “4K · 2160p” profile all passed before the one-shot constructor wrapper armed at 17:33:57.138. From-start playback was confirmed at 17:34:10.661 with currentTime 1.080022, 1920×1080, readyState 3, not paused/seeking, error null.

Server independently logged the same-source 1920×1080/25 transcode with maxrate 7,209,746 bit/s. Reconstructed first-18 byte boundary matches: at media time **64.880022**, fragment 18 (start 72) was requested, cumulative previous appends were **33,278,288 B**, incoming fragment **1,635,947 B**, buffered range **0–72 s**. The production overflow branch normally detaches/rebuilds/seeks here. The diagnostic skipped only that rebuild; it made no additional append, source replacement, or seek. (A separate model regression asserts the no-extra-request/source/seek behavior; the TV allowlisted status exposes the actual crossing, clock and ranges.)

With this source retained, the measured clock advanced from **64.880022 to 70.280022 s** over approximately 5.7 wall-clock seconds, at readyState 3, with error null, seeking=false and buffered 0–72. This crosses the former **64.2 s** stopping point and a later media-segment boundary. At the explicit 70 s safety boundary the diagnostic itself paused video and the host called scoped cleanup; constructor restoration, absent video, marker removal and disconnect were confirmed at 17:35:20.104. Jellyfin logged Stopped at 70,280 ms about two seconds later, matching our deliberate cleanup. This was a planned test stop, not an observed spontaneous playback failure; no owner report of a new abort followed this run. The earlier owner wording concerned the lower-profile 16:31 run. No live debugger socket remained.

**Interpretation:** strong evidence that the player’s early source-retirement/rebuild path (or its immediate consequences) causes the abrupt 64.2 behavior: retaining the source played past that point on the matching 4K profile. This does **not** locate the native failure (decoder reattachment, timestamps, track selection, etc.), prove the rebuild alone is the only factor, or establish stability beyond 70.28: only 5.4 media seconds were observed after the overflow crossing, not the predefined eight-second/two-boundary acceptance interval. Production code/profiles/32 MiB limit were not changed. The probe stopped before testing beyond that boundary.

Locally, realistic model, host/probe integration, runner and repository MSE regressions pass. These do not simulate native decoding. See the continuation attempt below for the buffer-end limitation and the later, explicitly experimental protocol.

## Authorized EOF/zero-origin continuation attempt — 17:54–17:56 UTC

The proposed longer hold alone cannot supply eight seconds beyond the measured ~64.8 s crossing: the old source ends at 72 s. **Correction:** the eight-second/two-boundary criterion came from the earlier synthetic matrix; failing to meet it does not invalidate the 70 s hold control. Extending useful playback requires a new continuation experiment, not merely a later safety deadline.

Announced a bounded diagnostic: keep the original 32 MiB ceiling; on overflow close the current MSE stream, let it drain, then on its ended event create a zero-origin source for segment 18. Subtract 72 s from each track’s tfdt using init-derived timescales; do not make a native seek on the replacement. Stop at absolute 84 s or the unchanged 105 s test timer. No production modification, new package or installation.

Local prototype: `/tmp/jffos-continue.r0U5BfY7/`. The narrow ES5 MP4 helper checks box bounds, two track IDs/scales, tfdt versions/underflow and rejects sidx; validates before writing. Synthetic moofs match the previously independently shifted fixture byte-for-byte, including preserved A/V skew. Models check fixed byte ceiling, one internal EOF, no replacement seek, same Jellyfin session, absolute stop reporting, malformed input cleanup, delayed metadata and no premature title completion. Parser/protocol tests and injected-script ES5 parsing pass; none establishes native decoding.

### Actual TV result

Exactly one newly approved connection, armed **17:54:31.297 UTC**, matching device/app/version and explicit 2160p selection. Playback confirmed **17:54:59.364**, 1920×1080 at 1.120022 s. Server confirms the original film input, maxrate **7,209,746** bit/s and 1920×1080 output.

At overflow: `[18,33275825,1635947,64.720022,72]`. After endOfStream returned without a caught error, the existing source advanced to **71.920022** (about 7.2 s after crossing) and then remained stationary, paused=false, seeking=false, readyState=3, error null, buffered 0–72. **origin stayed zero throughout**. The intended handoff handler did not run; no second source, rebased append or replacement seek was attempted. No direct duration/ended-state telemetry was collected in this first variant, so its native cause remains unknown; do not label it a proven EOS firmware defect. Do not treat this as failure of the zero-origin decoder path—it was never reached.

The 105 s diagnostic timer ended the test, with constructor restoration/video removal/marker deletion verified. Disconnected **17:56:39.809 UTC**; no host process or established TV debugger socket afterward. Server Stopped at **71,920 ms** at 17:56:42. Log: `result-continuation.jsonl`. `live-v1-reconstructed.mjs` reconstructs the recorded pre-run generator; explicitly not an original immutable snapshot.

### Offline correction, NOT tested on TV

Added a regression for the measured clock stuck at 71.920022 without an ended event; it fails against the old trigger. The candidate now accepts the bounded end-edge after two stationary progress checks, only with an ended MediaSource, before the original 45-poll watchdog. An actual ended event still works. It does not force a moving clock to jump or increase the buffer/deadline. At most the final <100 ms of reported coverage is unobserved, and a short pause is expected; **not a seamless production splice**.

The host first receives a `handoff/boundary-ready` result, then performs native detach/rebuild in a separate `advance` RPC. Thus a native reattachment block cannot erase the preceding edge result. Added source-ended/duration telemetry to distinguish missing-event vs duration behavior. Local no-ended regression, full host/probe integration (including result delivery before rebuild), delayed metadata, malformed input and ES5 checks all pass. The candidate’s second source and normalization remain hardware-unverified. No new connection/retry was opened for this correction; next native attempt requires fresh approval.

## 2026-12-22 — confirmed end of source, missed handoff

The previous temporary directory was gone. Restored the one-shot generator and runner from recorded tool calls and source excerpts in a private scratch directory, `/tmp/jffos-edge.E1CHk1mI/`. Verified the 0.6.3 player hash, local host/probe and ES5 checks. The old independent synthetic media files were unavailable; the rerun used modeled fragments, not a new independent decode. The running variant is preserved under `captured/`; the root scripts are the subsequent revision.

**TV and server:** one approved connection, same input, 2160p profile, 1920×1080 at 7,209,746 bit/s maxrate. The diagnostic rejected fragment 18 at **64.640022 s** (33,275,627 bytes appended, 1,635,947 incoming, buffered through 72). Immediately after endOfStream the MediaSource reported ended and video.duration was **72**. The media clock advanced to **71.840022**. 57 consecutive samples over 29.142 s stayed there, readyState 3, not paused or seeking, no error, buffer 0–72. This is not a trace of the video element's ended flag. Server stop 71,840 ms. The diagnostic limit stopped the run; cleanup confirmed restoration, video removal and marker deletion. Disconnected 09:28:26.307 UTC, no remaining host process or established debugger socket. No reconnect.

**Diagnostic fault:** 71.840022 is ~160 ms before the reported end; the preceding run stopped ~80 ms short. The old 100 ms condition rejected this run on both TV and host. No handoff was observed, so the proposed 72→84 s zero-origin continuation is still untested, not a demonstrated decoder failure. This does not explain why the native clock stops short.

**Local revision only:** reproduced the 71.840022 miss in the model. The probe and host now share one check for the final 250 ms of this specific 72 s source. For the no-event path, require two unchanged progress intervals after an observed position, ended MediaSource, matching buffered end and duration, and no pause, seek or error. Recheck the position and conditions before the separate advance call. A native ended event is also accepted. This experiment may omit up to 250 ms of the reported tail and introduce a pause; not a production splice. No increase to the 32 MiB cap or the 105 s test timer.

Both measured positions and a simulated continuation to 84.2 pass locally. The integration case uses the last position from `result-edge.jsonl`, not a recording of native playback after 72. Negative checks include a moving clock, a single stationary interval, pause before detach, seek, error, open source, duration mismatch and early stall. Host/runner tests, ES5 parsing, repository MSE regressions and diff checks pass. No app, installation or deployment changes. A fresh approved TV connection is required.

## 2026-12-22 — first measured continuation beyond 72 s

**Hardware, one approved connection.** The 0.6.3 diagnostic used the explicit 2160p selection. Jellyfin confirmed the same input as the original freeze, 1920×1080 output and 7,209,746 bit/s maxrate. The 32 MiB cap was unchanged: at 64.720022 s the prior 33,276,889 bytes plus the incoming 1,635,947 bytes of fragment 18 exceeded it. The old source ended with duration and buffered end 72 s.

- 09:33:25.122 UTC: first sample at 71.960022. At 09:33:28.263 the host received boundary-ready at that position, 40 ms short of the nominal edge.
- The separate advance request returned in 31 ms. The diagnostic used fragment 18 as the first media fragment after the new init, shifting tfdt by 72 seconds in each track’s timescale. The second-source path did not assign currentTime. At 09:33:28.810 the local clock was zero, buffered 0–8. First positive sample: 0.960022 at 09:33:30.739. The 5.617 s between first observing the old final clock and first observing movement on the new one includes polling and the deliberate wait. It is not a measurement of visible or audible interruption.
- **24 samples, 22 distinct nondecreasing local clock readings** on the replacement, through 12.160022 s. Buffered end grew to 20.010666 s. No sampled seeking or media error. Only the planned final pause was seen on the replacement. The host received drain-complete at **84.160022 s absolute**, before cleanup. Jellyfin logged one start at 09:32:12 and a stop at 09:33:42 for **84,160 ms**, not 12,160. This verifies the reported stop position, not persisted resume after a restart.
- Constructor restoration, video removal, marker deletion and disconnect confirmed at 09:33:42.054. No helper process or established TV debugger socket remained. No reconnect, installation or production change. Sanitized capture: `/tmp/jffos-edge.E1CHk1mI/result-next.jsonl`, using the root diagnostic scripts, not the earlier `captured/` version.

**Interpretation:** reattaching a MediaSource is not invariably fatal on this TV. Delayed replacement, a non-overlapping fragment, per-track time rebasing and omitting the new native seek worked together once. This does not isolate a single native defect. The owner’s observation confirms actual audio and video after the switch, not just clock progression. Gap length, A/V sync, repeated transitions, title-end handling, UI and resume/seek behavior still require independent checks. The fixed 72 s experiment is not a production player.

## 2026-12-22 — 0.6.4 local player

**Implemented in the worktree, not installed.** The 32 MiB cap, quality profiles and server session are unchanged. When the next response would exceed the cap, the player discards that response, ends the current MediaSource, and lets it play out. It re-requests the init and the first unappended fragment, not the fragment containing the playhead. No second decoder or extra retained fragment. The network round trip and the two stationary one-second polls when Gecko omits ended may cause a visible pause.

- A real ended event or a stationary clock near both the actual source end and the playlist boundary can trigger an internal transition. Require a completed source and a single matching buffered range; do not treat an internal end as title completion. Do not apply a user-seek clamp to the start of a short final fragment.
- `app/player.js` validates ordinary-size fMP4 boxes, one or two tracks, a single moof with matching track IDs, and safe version 0/1 decode times before modifying any tfdt. It subtracts the same playlist origin in each track’s timescale, without independently zeroing tracks. Unsupported layouts (including sidx) or timestamp underflow fail closed. No native seek on an automatic replacement. Manual seek and initial resume can still use native currentTime.
- Player status, controls, chapters, segment skip, track changes, Auto fallback and server reports use the absolute position. Decoder ranges and the existing CLI stream diagnostic remain local to the source.

**Verified locally:** 33 MSE model cases, including the measured byte crossing and both early stops at 71.920022 and 71.840022, repeated rotations under both 2160p and 1080p profiles, one session, pause, stale events, pending requests, metadata order, fractional durations, short tail, malformed timestamps and true EOF. UI tests contrast local and absolute time. Firefox 45.9 initially failed menu focus because its stub lacked the two new clock methods. After updating the stub, the smoke test also checks 84 / 120 s → 70%. Final `devenv --no-tui test`, `./tv check`, `./tv smoke` (PROBE_OK, CLIENT_OK, WEBIDE_READY), ES5 parsing of the three changed app scripts and `git diff --check` passed. ZIP: 665692 bytes, SHA-256 `726e982707fcb3ca25bfd34f08254aba6342fcb4cee3181e0a6968f6cc916b54`.

**Independent decode check:** generated 44 s of synthetic 320×180/25 Baseline H.264 and 48 kHz stereo AAC with pinned FFmpeg 8.1.3, four-second HLS fMP4 fragments, frag_discont + skip_sidx. Padded each response to 10 MiB with a free box to force the unchanged production budget in the model. Three stationary transitions at 12, 24 and 36 s; each fragment appended once, only the initial currentTime assignment (0.02140625 s, the first video timestamp). Removed test padding and decoded each replacement and its corresponding unshifted group separately. Matching framemd5 hashes: 300/562, 300/563 and 200/375 video frames/audio blocks. This tests rebasing, not continuous decoder state across a splice.

**At build time:** no publication, installation or TV connection during implementation. Subsequent authorized hardware test below.

## 2026-12-22 — three automatic transitions on the TV

**Scope:** one approved connection, no reconnect, 09:56–10:00 UTC. Verified installed 0.6.3, both original constructors and idle 2160p detail page. Temporarily wrapped TVControls for one start from zero. Used unchanged player.js and controls.js from the 0.6.4 Nix app above in an isolated object; the rest of the app, including API version, remained 0.6.3. No host handoff command, altered playback thresholds or installation. Earlier playback reported by the owner preceded arming at 09:56:55.706 and was not part of this test. Server transcode log matched the earlier film input and maxrate 7,209,746 bit/s; TV reported 1920×1080.

| Film boundary | Old final clock (absolute) | First observed there (UTC) | New local zero (UTC) | First positive new clock (UTC) | Observation interval |
| --- | ---: | --- | --- | --- | ---: |
| 72 s | 72.000022 | 09:58:33.100 | 09:58:36.207 | 09:58:37.785 | 4.685 s |
| 116 s | 115.840022 | 09:59:21.308 | 09:59:23.403 | 09:59:24.875 | 3.567 s |
| 160 s | 159.840022 | 10:00:08.221 | 10:00:11.200 | 10:00:12.736 | 4.515 s |

These are host sample intervals, not perceptual measurements. About 2.1–3.1 s elapsed between first observing the final old clock and observing the new zero, then 1.47–1.58 s until the first observed positive clock. These include polling, the stationary-clock guard, loading and decoder startup; they do not isolate network or decoder latency. The first handoff rounded 72.000022 back to 72 s (22 microseconds); no sustained clock regression. Across 316 video samples there were no sampled media errors or seeks. Nine distinct positive clock readings on the fourth source, through 5.360022 local.

**Planned stop, not another freeze:** last armed sample 09:57:17.460, first active 09:57:17.980; diagnostic-limit at 10:00:16.948, 178.968 s after first active sample. Compare host times only, not the TV’s separate Date.now clock. Stopped at **165.360022 s absolute** with 16 s locally buffered, readyState 3, not paused. Jellyfin logged **165,360 ms** at 10:00:17. Constructor restored, video gone, marker removed, disconnected 10:00:17.103. Host process and debugger socket absent. Sanitized capture: `/tmp/jffos-multi.nAc7Uw0i/result.jsonl` (temporary).

**Owner observation:** successful through cutoff, video stuttered at every switch. Interruption remains a reproducible defect. Sync, exact visible pause duration, long-run stability, user seeks, persisted resume and real title completion remain unverified. Any additional connection or installation needs fresh approval.
