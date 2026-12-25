# First TV installation — 2026-12-20

## Verified on TX-55EXW584

User authorized deployment. Plain TCP Firefox Remote Debugging Protocol on
port 52222 returned operating-system root, webapps and device actors.
`getDescription`: B2G 2.1.0.0, Gecko 34.0, build 20230604011423,
FreeBSD/Viera user agent, ARM/eabi, 1920×1080 at DPR 1.

The ZIP built at commit c34e999 was uploaded with `uploadPackage` (JSON,
16 KiB Latin-1 chunks), `done`, then `install` with a fresh UUID. Installation
and `launch` returned success. `listRunningApps` and `getAppActor` confirmed
this project's app was running at its own index.html. No existing app was
modified or removed.

**Preserve the installed ID for subsequent updates; do not generate another app.**
The device-specific UUID in `app://<UUID>/manifest.webapp` is omitted here.
Use the installed UUID as `TV_APP_ID`.
First deployment was via a temporary Node RDP client using `/usr/bin/nc`
as transport. Direct Node TCP returned EHOSTUNREACH; nc worked. Protocol
operations were checked against Firefox 45 ESR's bundled webapps actor.
An attempted reusable command was removed in favor of continuing the already-active RDP session; it should not start a second TV connection per deployment.

The app's own DOM reported XHR, WebSocket, readable localStorage, MSE,
Promise, Map, Array.from and arrow functions. Fetch was absent. MP4 AVC,
AAC, WebM VP9 and MP4 HEVC returned `probably` and MSE true; HLS returned
`maybe` and MSE false. These are advertisements, **not playback proof**.
The first button had focus. Physical remote operation remains unconfirmed.

## Client update — 2026-12-20

The ES5 client slice was uploaded over the already-active RDP connection using the same app UUID. Firefox reported successful install/launch; `getAll` confirmed the removable app still has that UUID and now reports name `Jellyfin für Panasonic TV`, version 0.2.0 and launch path `/client.html`. `listRunningApps` includes its manifest URL. After an explicit close and relaunch, however, `getAppActor` reported `about:blank`, not `client.html`; the renderer/UI launch is therefore unresolved and not claimed as working on the TV. No new TV approval was requested intentionally; no system app was touched.

The client and API unit tests, package/probe checks and isolated Firefox 45 VM smoke test pass. The server address is configurable and is not embedded in the app. A public-info XHR from the TV reports a Gecko same-origin/CORS error; a Mac request to the same Jellyfin host returned HTTP 200. No login, library access, or TV streaming is verified. Authentication tokens remain runtime-only and the password field is cleared after the attempt.

## Local-only UI iteration — owner feedback

The owner subsequently confirms that a login page is visible on the TV, but its layout is broken and arrow navigation is unusable. This resolves the earlier uncertainty about whether any UI appeared, not login or playback support. The owner requests continuing development locally to avoid repeated TV checks. No TV calls, new connections or deployments were made in this iteration.

Code inspection found CSS Grid, gap, min()/fit-content sizing and a fixed +/-3 DOM-index jump for vertical navigation. Replaced these with block/inline-block layout, explicit margins, labels and position-based directional navigation. New screens receive focus, Enter activates buttons and text editing retains Left/Right and Backspace. Poster URLs no longer carry API tokens; denied unauthenticated poster requests retain the existing hide-on-error fallback. Authenticated image delivery is not verified.

Regression evidence: the Node navigation test initially failed because Down jumped from server URL to password. The expanded Firefox 45 smoke test caught footer overlap in a small default browser window; test window dimensions are now explicit (1280×960 outer size). It checks actual control geometry, labels, directional movement, Enter, a synthetic login, library cards and Back. These checks passed after the fixes; this is Linux Firefox 45 evidence, not Gecko 34 acceptance.

Added `--preview` to the existing VM launcher: no network device, snapshot-only profile, local client instead of WebIDE. Launcher tests verify its generated QEMU arguments and absence of persistent TV-profile writes; interactive preview behavior remains separate from the automated smoke run. For untracked development sources, explicit `path:.` flake references work directly; no scratch Git copy is required.

## TV retest and Quick Connect — 2026-12-20

The owner requested a TV update. Reused the persistent connection and same removable package ID. Verified 0.2.0 rendered all five controls on one line (y=326–327). Closed only this app and confirmed it stopped. Installed 0.2.1 and verified the manifest, launch and actual client DOM, despite `getAppActor` still reporting `about:blank`. At 1920×1080, the five controls now begin at y=280, 355, 469, 581 and 656. Synthetic Down and Up traversed all controls and Enter on the connection test triggered empty-address validation. This is not a physical remote test.

At 1920×585 the fixed footer began at y=530 while the submit button ended at y=548. Reproduced the overlap in the isolated Firefox smoke test and changed the short-screen footer to normal flow. Did not restart again over a non-empty form. The TV remains on 0.2.1.

0.3.0 is local only. The server's anonymous `/QuickConnect/Enabled` returned true from the Mac. Verified the two POST routes against the 12.4.0 OpenAPI document. Manual confirmation uses `/Users/AuthenticateWithQuickConnect` with the secret in the body instead of polling `/QuickConnect/Connect?secret=…`. See upstream [controller](https://github.com/jellyfin/jellyfin/blob/master/Jellyfin.Api/Controllers/UserController.cs) and [manager](https://github.com/jellyfin/jellyfin/blob/master/Emby.Server.Implementations/QuickConnect/QuickConnectManager.cs) for the authorized-result lookup and ten-minute lifetime. The initiating POST supplies client metadata. Node fixtures cover disabled, malformed, expired, pending, cancellation, duplicate confirmation and success. Firefox 45 smoke checks the simulated approval, catalogue transition and 585px layout. No live pairing initiated; proxy behavior, real approval and Gecko 34 remain unverified.

## Text entry and HTTPS diagnosis — 2026-12-20

Owner reports that input focus opens the keyboard immediately and closing it resets selection to the first menu item. Local change only: navigate focusable field containers, enter the native input on OK, restore the same selection on Done/Back or blur, and handle viewport restoration without blur. Node and isolated Firefox 45 tests cover passing over fields without native input focus, explicit editing and return. The TV firmware's actual keyboard events are still unverified.

Owner also reports the generic XHR error after entering the server address. The Mac reached the configured host with certificate-verified TLS 1.2 and HTTP/1.1. GET `/System/Info/Public` with the app origin returned 200 and `Access-Control-Allow-Origin: *`. OPTIONS for both Quick Connect POSTs returned 204 with the requested method and headers for both app and null origins. These are server responses from the Mac, not evidence that the TV can reach or trust the host.

The observed chain ends at ISRG Root X1 via YR1 and Root YR. Offline OpenSSL verification of the same captured chain with hostname and server purpose, using only certificates extracted from upstream Mozilla [Firefox 34](https://hg.mozilla.org/releases/mozilla-release/raw-file/FIREFOX_34_0_RELEASE/security/nss/lib/ckfw/builtins/certdata.txt) failed at depth 2 (error 20, missing local issuer; 194 certificates). [Firefox 52](https://hg.mozilla.org/releases/mozilla-release/raw-file/FIREFOX_52_0_RELEASE/security/nss/lib/ckfw/builtins/certdata.txt) (192 certificates) and the Mac's current store passed. This compares certificate inventories, not NSS trust flags or actual Panasonic firmware. [Let's Encrypt](https://letsencrypt.org/docs/certificate-compatibility/) lists Firefox 50+ for X1. An outdated TV trust store is plausible but not proven; DNS, routing and the exact device-side network error remain unknown. No TV access, trust, firewall or server changes in this iteration. No authentication attempted.

## 0.3.0 rollout — 2026-12-20

Owner explicitly authorized rolling out the latest version. Fresh package/API/client/launcher checks passed. Built application ZIP SHA-256: `72e396854f4933a17346b775271de21c438633465e39bdf90f630d4fa7bdcd56`. Source app files matched the built package. Reused the existing persistent RDP connection, verified the removable sideloaded app identity and previous version 0.2.1, closed only that app and waited until stopped, installed 0.3.0 to the same UUID and launched it. The TV's installed manifest confirms 0.3.0; its running-app list includes the existing manifest URL. The live DOM confirms `/client.html`, complete/visible state, three selectable field wrappers and the Quick Connect button; the native input did not hold focus at inspection. No input values or authentication tokens were inspected.

Quick Connect, the short-screen footer and OK-to-edit changes are now installed. Physical remote and keyboard-close behavior, HTTPS connectivity and real pairing are not verified by this rollout. No server, firewall or certificate trust changes; no new debugger connection or approval, system-app changes, Git publication or live authentication.

## TV clock ruled out — 2026-12-20

Owner reports the same generic network error in 0.3.0 and cannot find the TV time settings. Read-only evaluation through the same persistent session returned `2026-12-20T17:53:00.205Z`, timezone offset -60 (UTC+1), matching the Mac's UTC time. A fresh TLS-1.2 public-info GET from the Mac returned HTTP 200, CORS allow-origin `*`, server Date `17:53:09 GMT`. No clock adjustment is needed; incorrect TV time is not the observed cause. Cached app PageError messages provided no diagnostic code. An outdated TV trust store remains a hypothesis, not a confirmed device-side TLS error. No app, clock, certificate or server settings changed and no credentials inspected.

## Firefox OS 2.1 trust model — 2026-12-20

The installed `type: web` app cannot select a CA bundle for native HTTPS requests. Upstream B2G 34 v2.1 [XMLHttpRequest](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/dom/webidl/XMLHttpRequest.webidl) exposes no such parameter; `mozSystem` concerns same-origin policy, not TLS. The [permission table](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/dom/apps/PermissionsTable.jsm) denies `systemXHR` to web apps and restricts Wi-Fi management to certified apps. [Gecko's verifier](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/security/certverifier/NSSCertDBTrustDomain.cpp) checks NSS certificate database trust, not app ZIP contents.

Fresh TLS 1.2 capture: Jellyfin → YR1 → Root YR → ISRG Root X1. Matched [upstream B2G certdata](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/security/nss/lib/ckfw/builtins/certdata.txt) by certificate fingerprint to all 155 `CKA_TRUST_SERVER_AUTH` trusted delegator records (203 certificates total). No ISRG root; DigiCert Global Root G2 is among the trusted records. OpenSSL 3.6.2 hostname/server verification of the same chain passed with local defaults and failed with only those 155 roots (error 20 at depth 2). Not a Panasonic store dump or NSS runtime test. Proposed: correlate a public-info request with proxy TLS/HTTP logs before testing another chain. No infrastructure or device change.

## Panasonic root import check — 2026-12-20

No user-facing CA import documented in the TX-55EXW584 [eHELP (mirrored)](https://www.bedienungsanleitu.ng/panasonic/tx-55exw584/anleitung?p=1) network, USB, system and help sections (pp. 10–11, 175, 203, 306, 314, 327–329), or the [generic VIERA browser help](https://av.jpn.support.panasonic.com/support/global/cs/viera_connect/web_browser/index.html), which does not cover every toolbar. USB exchange on p. 328 concerns DVB-S channel lists. [Panasonic firmware 3.242](https://av.jpn.support.panasonic.com/support/global/cs/tv/download/fw/eu_2017/down_eu_uk_cis_02.html) (2023-07-18) mentions network apps, not specific root changes. Installed Panasonic software version unknown; Help → System Information is the documented check.

Upstream Gecko has a [CA download handler](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/security/manager/ssl/src/nsNSSModule.cpp) for `application/x-x509-ca-cert` and a [confirmation dialog](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/security/manager/pki/src/nsNSSDialogs.cpp) with a website trust choice. This does not establish access to the dialog in Panasonic's browser or a shared trust store with the app. No import attempted. Offline A/B: same captured Jellyfin chain, hostname and SSL server purpose, no fallback stores: 155 upstream B2G TLS roots failed (error 20); adding only [ISRG Root X1](https://letsencrypt.org/certificates/) to a temporary copy passed. No device-side cause proven or trust settings changed.

## Unresolved blockers

- Packaged H.264/AAC synthetic clip: readyState 0, error 4. XHR retrieved
  the expected 629006 bytes and ftyp/isom prefix, but response MIME was
  application/xml. Loading the same bytes via a video/mp4 Blob also failed;
  therefore MIME alone is not an established explanation.
- HTTP playback from the Mac could not be tested: macOS firewall reports
  'blocking all non-essential incoming connections'. Test servers received
  no requests. Firewall was not changed. All task-created LAN listeners
  were stopped.
- A close/launch request pair returned success, but an immediate running-app
  query still listed the app after close. This does **not** prove a cold
  relaunch. Launcher visibility, physical remote operation, persistence,
  shutdown/reboot and operation without Devtools need TV-owner checks.
- The previous RDP session stopped responding during the import check. Local IPC socket and helper still present, but no original nc transport observed. Do not reconnect automatically.
- 0.3.0 is installed; actual Quick Connect authentication and firmware keyboard behavior remain unverified.
- TV-side trust and network cause, physical D-pad text entry after the local changes and cold launch remain unknown. Do not bypass TLS or browser security.

No server URL is embedded in the app and no media profile is selected.
The TV installation is a compatibility probe, not the finished client.
