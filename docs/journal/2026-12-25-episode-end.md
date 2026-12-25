# Episode end without an ended event (2026-12-25)

**Owner report.** Playback did not automatically advance to the next episode.

**Server evidence.** Jellyfin session logs for 0.6.16 show playback starting at 15:58:16.573 UTC and stopping at 16:19:12.280 UTC at 1,208.48 s. No subsequent 0.6.16 start was visible in the inspected logs. FFmpeg had exited with code 0 at 16:02:02.034 UTC. Elapsed time minus reported position is 47.227 s. That difference is consistent with the 45 s stall timeout, but pauses, seeks and playback speed are unknown.

**Local reproduction.** In the MSE model, use a synthetic 1,208.60 s playlist (302 four-second segments plus 0.60 s). Let the clock reach 1,208.48 s and withhold the video element's `ended` event after MSE end-of-stream. The final duration and the missing event are test inputs, not TV measurements. 0.6.16 reported a failure on poll 46. The internal handoff logic already handled a stationary clock, but the final source depended on the event.

**0.6.17.** Reuse the source-boundary checks only after all segments have been appended. Two unchanged one-second intervals near the verified title end complete the title on poll three in this model. The real event still works immediately. See `tests/mse-buffer.mjs` for completion after an internal switch, `tests/stall.mjs` for false-positive guards and `tests/client.mjs` for the resulting request for the next episode across seasons.

**Unknowns.** The server logs do not establish the TV's final clock, duration, event delivery, saved end mode or adjacent-episode response. This is a reproduced failure mode, not a confirmed hardware diagnosis. Check those values and the actual start of the next episode on a separately approved TV session.
