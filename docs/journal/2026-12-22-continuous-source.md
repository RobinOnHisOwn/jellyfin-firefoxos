# Full HD: compare continuous input with independent restarts

**2026-12-22 · Ticket 03 · local comparison and one temporary Panasonic test.** The [ten-minute Panasonic run](2026-12-22-transition-timing.md) lost most of its elapsed time near source replacements. This comparison removes application-initiated replacement for a short window. It does not change the packaged 0.6.7 player or its 32 MiB limit.

## Decode comparison

Pinned FFmpeg 8.1.3, synthetic 160 s test pattern and 440 Hz tone. H.264 Constrained Baseline Level 5.1, 1920×1080 at 25 fps, x264 veryfast, 4,700 kbit/s target, 7,209,746 bit/s maximum, closed GOP 100 with scene cuts disabled. Stereo AAC-LC, 48 kHz, 128 kbit/s. HLS VOD fMP4, four-second segments, `frag_discont+skip_sidx`. Not the reference film or the server encoder.

Fed the actual init and unpadded segments through the player using a simulated media element. Captured bytes at `appendBuffer`, not just the input downloads. Decoded each resulting source separately with FFmpeg `-copyts` and `framemd5`. Compared by track and frame index with one uninterrupted HLS decode. Added each source origin to its presentation timestamps (1/25 video, 1/48000 audio). Do not restart the reference decoder at each boundary: that would hide the difference.

| Input | Result against uninterrupted decode |
| --- | --- |
| 0.6.7: four sources, switches at 52, 104 and 156 s | All 4,000 video frames, both tracks' frame counts and all presentation timestamps match. Of 7,501 decoded audio blocks only the first after **each** restart differs. |
| One source: init + first 33 fragments, 79,744,614 bytes | Input byte-identical through fragment 32. All 3,300 video frames and 6,189 audio blocks match, including timestamps. This covers the first two baseline switches, not the third. |

Each differing PCM block spans 1,024 samples per channel (21.33 ms). A different checksum does not establish how many samples changed, silence or audibility. This result is consistent with a loss of decoder history; it does not explain seconds of elapsed-time loss. The offline decoder processes all captured data, including buffered media beyond the simulated playhead. It does not measure rendered playback.

## What one source does and does not guarantee

- **Observed locally:** isolated Firefox 45.9.0, silent VP8/WebM, 1,890,746 bytes in 15 fragments. At a 100 MiB threshold the buffered range stayed 0–15 s; at 768 KiB it advanced to 5–15 s. The latter reached 14.02 s without a seek or post-start waiting event. This demonstrates browser eviction under those preferences, not H.264/AAC support or a Panasonic quota.
- **Upstream only:** B2G 34 [SourceBuffer.cpp](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/content/media/mediasource/SourceBuffer.cpp) requests eviction above 75 MiB on the **current decoder resource**, not on the sum of all appends. Its MP4 parser uses track ID zero and one timescale. [MoofParser.cpp](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/media/libstagefright/binding/MoofParser.cpp) combines samples across tracks. An apparent overlap (`start <= mLastParsedTimestamp`) can create a new internal decoder even without replacing the MediaSource.
- **Model, not firmware evidence:** the first 33 synthetic fragments have 12,800 video ticks/s and 48,000 audio ticks/s. Applying that single-scale comparison to their `tfdt`, default durations and sample counts flags all 32 joins (first: 51,474 ≤ 193,536 raw ticks). Thus even exceeding 75 MiB cumulatively may not exercise eviction. Neither a moving range start nor a stable clock proves a bound on process memory or uninterrupted output.

## Hardware control — agreed limits

One separately approved, temporary session. Same film from the start, fixed 2160p selection, unchanged bitrate, observe actual dimensions. No partial removal, repair seek or app-initiated handoff. Watch picture and sound especially near 72 and 116 s if reached. Record clock, buffered ranges, cumulative bytes and optional [Gecko frame counters](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/content/html/content/src/HTMLVideoElement.cpp); zero can also mean disabled statistics.

Reject responses above 8 MiB before append. Stop fetching after the first append above 75 MiB, at most 83 MiB cumulative including init. Stop at the first sample four film seconds later or at 160 s film time, whichever comes first, with a 180 s playback deadline and 12 s observer lease. No credit for apparent eviction. These are input and timer limits, not a RAM cap or protection against a frozen device. Use process-scoped idle-sleep prevention. Verify teardown and disconnect; no retry. A short positive result would still require a separately validated long-running memory strategy and a viewer-confirmed ten-minute run.

## Panasonic — one continuous source, 19:12:48–19:15:08 UTC

**Viewer:** reported smooth playback until the abrupt stop. No separate frame-by-frame or audio-sync assessment. The stop was the planned byte cutoff, not a sampled playback failure.

**Measurements:** installed 0.6.4, temporary probe only, fixed 2160p selection, decoded 1920×1080. One application source (origin zero). No sampled media error, seek or backward clock step across 215 video observations. The first positive clock sample was already 5.000022 s; this run does not establish correct first-frame playback. Decoded/presented/painted counters stayed at 0/0/1 during progress and cannot verify output cadence.

Host elapsed minus movie progress in milliseconds, using the last sample at or before each lower bound and first at or after the upper bound. Negative differences reflect observation granularity, not evidence of faster playback.

| Film interval | 0.6.7 with replacements | Continuous probe |
| --- | ---: | ---: |
| 68–76 s | +1,774 | +138 |
| 112–120 s | +1,536 | −202 |
| 10–120 s | +3,484 | −144 |

The earlier multi-second deficits disappeared at both known boundaries. This supports avoiding app-initiated replacement; it does not demonstrate a single hardware decoder or native 4K. A longer host sample interval near 100 s was followed by catch-up.

**Byte limit:** first observed above 32 MiB at 64.640022 s (34,905,386 bytes). At 124.760022 s the counter reached 79,424,328 bytes (75.74 MiB) and stayed there. All 206 positive-clock samples still showed a buffered start of zero, including the last range [0, 136]. No visible evidence of old ranges being evicted; retained memory is unknown. Do not extrapolate this to a full film or raise the shipped 32 MiB limit.

**Teardown:** at 129.160022 s the observer reported `byte-limit`. Cleanup confirmed restored controls, absent video and marker removal. Disconnected at 19:15:08.682 UTC; runner, debugger socket and process-scoped idle assertion gone. No installation or reconnect. Temporary allowlisted capture: `/tmp/jffos-native.JgKZehVy/probe/result.jsonl`.

## Next discriminator — private resident memory, local preparation only

B2G 34 [registers a tab memory actor](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/toolkit/devtools/server/main.js). Its [residentUnique](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/toolkit/devtools/server/actors/memory.js) request returns [process USS in bytes](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/file/tip/xpcom/base/nsIMemoryReporter.idl), not a buffer size, total RAM or shared decoder memory. Panasonic support is unknown. Use only the actor returned for the application, never the global actor; if unavailable or invalid, stop before arming. No debugger attachment, heap snapshot or forced garbage collection.

Offline replay of the 215 video observations with a simulated memory actor verified measurement before arming, at first input and roughly 8 MiB increments, on the 75 MiB crossing and two seconds after cleanup. The replay caught a missed final measurement when the next regular step would be 80 MiB. The corrected probe also tested invalid responses and cleanup on a rejected measurement. A fresh approved run with unchanged input and time limits would test whether private memory tracks appended bytes. Even a flat trend over this short window cannot establish long-term safety.
