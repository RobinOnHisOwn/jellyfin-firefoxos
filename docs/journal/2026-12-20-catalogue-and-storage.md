# Catalogue, playback recovery and storage — 2026-12-20

## Implementation and evidence

- Jellyfin 12.4.0 OpenAPI lists GET /Items with userId, startIndex, limit and enableTotalRecordCount; the old /Users/{userId}/Items path was absent. Use the documented route for recent titles, search and browsing. Replace rather than append pages of 24 cards to bound the number of images kept for that page. Requests from old search terms cannot overwrite newer results. Direct detail navigation restores the page and selection.
- GET /Items/{itemId}/Images/Primary uses the authenticated XHR client and a temporary Blob URL. Cancel outstanding downloads and release URLs when leaving the view. Upstream B2G 2.1 [XHR](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/dom/webidl/XMLHttpRequest.webidl) and [URL](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/dom/webidl/URL.webidl) define these APIs. No real poster or device access in this test.
- Retry only failed HLS reads, at most twice, within the existing stall watchdog. Never retry session creation, auth errors, invalid playlists or decoder failures. The same segment and parameters are reused.
- Store quality, speed, zoom and end mode separately from credentials. One preference record is scoped to the most recent writer's server and user ID. Never persist mute or track IDs. No local metadata database until the TV capability and need are established.
- The offline probe uses a separate IndexedDB database with one synthetic value, reads it in a subsequent transaction and waits for database deletion before showing OK. See [IDBFactory](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/dom/webidl/IDBFactory.webidl). It does not read authentication data or measure free space.

## Verification and limits

Tests failed first for the old poster URL, missing preference restore, page return, absent IndexedDB result and missing HLS retry. Packaged Node tests, Nix checks/build/rebuild on aarch64-darwin, app file comparison and synthetic Chrome 1080p playback passed. The isolated Firefox 45.9 ESR smoke now requires actual IndexedDB write/read/delete and remote-key pagination. First run passed the probe but failed an existing focus-style assertion. Added diagnostic detail without changing the assertion. Two consecutive reruns passed. Cause of the intermittent focus failure unknown.

No TV connection or installation. Gecko 34 storage support, available quota, authenticated images, real Jellyfin transcoding, CORS, network recovery on hardware and persistence across power cycles remain unverified.
