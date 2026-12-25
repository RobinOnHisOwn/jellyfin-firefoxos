# Panasonic: buffered forward skips (2026-12-25)

**TV measurements — 0.6.14, 1280×720.** Read-only `debug stream` on the existing connection. Times are UTC; the video clock is local to the current source, not the title.

- 15:07:53: clock 52.0 s. From 15:07:54 to 15:08:00 it read 52.2 s, with up to 19.8 s buffered, readyState 3 and no media error. At 15:08:01–03 the element reported seeking at 64.0 s, followed by local 0.0 and 1.3 s.
- 15:08:11: clock 12.0 s. At 15:08:12–14 it read 12.2 s with 19.8 s buffered. At 15:08:15–16 it reported seeking at 24.0 s.

**Owner observation.** Picture and sound froze after the first forward press until the next press.

**Local replay.** With the 0.6.14 player and the MSE fixture, a buffered jump from 40 to 52 s wrote `currentTime`. Supplying 52.2 s cleared the pending target (100 ms success threshold); six further polls at 52.2 s did not restart playback. A second jump stuck at 64 s with `seeking=true` replaced the source on the third poll. This explains the missed recovery, not the native freeze.

**0.6.15 change.** Use the rewind path in both directions. The regression in `tests/mse-buffer.mjs` requires the first press to replace the source at segment 13 (52 s), local time zero, without writing `currentTime` or waiting for the stall timer. The fixture supplies subsequent clock progress; it does not decode media.

**Unknowns.** The TV samples do not reveal the underlying Gecko or hardware fault. Startup latency and actual picture and sound after a single press with 0.6.15 still need a TV test.
