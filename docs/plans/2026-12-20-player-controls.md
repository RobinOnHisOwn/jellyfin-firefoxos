# Jellyfin VOD Controls Implementation Plan

> **REQUIRED SUB-SKILL:** Use the executing-plans skill to implement this plan task-by-task.

**Goal:** Port the relevant Jellyfin movie and episode controls to a physical D-pad. No real account, TV access or installation for this iteration.

**Architecture:** Keep `app/player.js` responsible for one HLS session and MSE. `app/controls.js` owns the on-screen display, optional item metadata and remote menu. Changing stream settings closes the old player before opening a new session at the current position. Never pass through server-provided URLs. Settings live in memory only.

**Tech Stack:** ES5, Gecko DOM, Jellyfin v12.4, FFmpeg and Nix.

---

### Task 1: Requests and session lifecycle

1. In `tests/client.mjs`, add failing tests for quality selection, resume during stream changes, track indices, paused state, Back and stale events. Run `node tests/client.mjs`.
2. In `app/player.js`, parameterize H.264 level and dimensions, pass selected indices to PlaybackInfo, HLS and session reporting, support burn-in for selected subtitles, expose a guarded seek and playback status. Keep the existing default 1080p and header-only credential handling.

### Task 2: TV controls

1. In `app/client.js`, `app/client.html`, `app/client.css` and `app/controls.js`, provide quality before playback, an in-player menu, title, progress, segment skipping, chapter selection, rate, mute, zoom, repeat, adjacent episodes, optional autoplay and playback details. Preserve OK, ±10s and Back. Test metadata absence and returning to details.
2. Check `node tests/client.mjs`, `nix flake check path:.`, `nix build path:.`, `node tests/playback.mjs`, `nix run path:.#webide -- --smoke`. Extend `tests/smoke.html` for the TV menu with synthetic responses. Document what actually ran in `docs/journal/` and `README.md`.

### References and boundaries

- [Android TV 0.20.2 transport actions](https://github.com/jellyfin/jellyfin-androidtv/blob/v0.20.2/app/src/main/java/org/jellyfin/androidtv/ui/playback/overlay/CustomPlaybackTransportControlGlue.java), [Web v12.4 video OSD](https://github.com/jellyfin/jellyfin-web/blob/v12.4/src/apps/legacy/controllers/playback/video/index.html), [settings](https://github.com/jellyfin/jellyfin-web/blob/v12.4/src/components/playback/playersettingsmenu.js), [skip segments](https://github.com/jellyfin/jellyfin-web/blob/v12.4/src/components/playback/skipsegment.ts). Independent code, not an upstream UI bundle.
- [HLS parameters](https://github.com/jellyfin/jellyfin/blob/v12.4/Jellyfin.Api/Controllers/DynamicHlsController.cs), [adjacent episodes](https://github.com/jellyfin/jellyfin/blob/v12.4/Jellyfin.Api/Controllers/TvShowsController.cs) and Jellyfin 12.4 OpenAPI. Live TV, tuner recording, casting, PiP, general playlist management and local subtitle timing are outside this VOD slice. Verify real media, encoders and physical keys separately before claiming TV compatibility.
