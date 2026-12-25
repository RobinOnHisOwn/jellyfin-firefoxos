# Panasonic: frozen picture after pause (2026-12-25)

**Owner observation.** The picture stayed frozen after resuming. Skipping backward or forward restored playback. No observation about sound or the media clock was reported.

**Server evidence.** Jellyfin logged a playback start with 0.6.17 at 16:39:45 UTC. This does not identify a key press, decoder state or the cause of the freeze. No TV connection was used for this investigation.

**Local model.** Using the MSE fixture from `tests/mse-buffer.mjs`, pause at 54.5 s (origin 48 s), press OK again, and hold the original decoder clock stationary even though `play()` reports success. Supply clock progress only to replacement sources. In 0.6.17 the original source remained attached until the 45 s stall timeout and reported a failed stop at 54.5 s. A manual skip in either direction after five polls instead replaced the source. This reproduces the application response to an assumed stall, not the underlying hardware fault.

**0.6.18.** After the local clock has advanced, resume uses the same restart as a skip but keeps the absolute position. In this example the new decoder starts at segment 13 (52 s), plays the first 2.5 s visibly but muted, and restores the requested sound setting at the target. A source held at local zero can still start directly. The player neither seeks natively nor opens another Jellyfin playback session.

**Still unknown.** Check actual loading time, picture, sound and repeated pause/resume on the Panasonic. A moving clock alone would not demonstrate recovery.
