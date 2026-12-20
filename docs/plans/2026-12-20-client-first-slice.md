# Jellyfin client: first vertical slice

**Goal:** Add TV-only server configuration, login and library browsing while keeping playback behind the live compatibility gate.

**Verified:** Packaged app installation, Gecko 34 DOM and ES5, XHR, WebSocket; public Jellyfin endpoint responds from Mac. Server HTTPS transport from TV and actual video decoding remain unresolved. Never disable certificate validation or infer codec profiles from canPlayType.

1. Add tests for URL validation, callback-once XHR handling, timeouts, JSON errors and in-memory authentication. Implement `app/api.js` against the official Jellyfin stable OpenAPI schema and controller source. Do not copy upstream UI or add dependencies.
2. Add `client.html`, `client.css`, `client.js`: explicit server connection test, on-screen D-pad keyboard, username/password entry, libraries, resume, latest items, search, details and series navigation. Keep tokens out of URLs, logs and storage. Explicitly label playback unavailable until a media profile is tested.
3. Keep the offline probe as a separate page. Test both pages and controller keyboard behavior locally and on the TV. Update the existing app ID over the persistent debugging session, never replace system apps. Record live transport and UI evidence, commit the slice.
4. After the TV reaches the selected server and a test stream decodes, implement negotiated playback, streams, progress and Session API controls as the next slice. No speculative profiles or claims of finished client functionality.

## Implementation status — 2026-12-20

The API transport/authentication and client UI code are implemented and covered by local Node tests; the package and isolated Firefox 45 smoke test pass. The server address field starts empty and stores only the entered URL. Playback remains disabled. The upload to the TV reused the same app UUID and the TV accepted the updated manifest, but `getAppActor` returned `about:blank` after the update rather than `/client.html`. TV display, D-pad text entry, real server reachability, login, and playback are **not verified**. Next action: ask the TV owner what screen is visible; do not make a new debugging connection until they confirm.
