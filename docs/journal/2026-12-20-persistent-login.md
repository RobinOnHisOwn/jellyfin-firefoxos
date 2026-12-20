# Persistent login storage preflight — 2026-12-20

The owner authorized investigating and implementing persistent authentication after being told that protected storage must be checked first. At preflight, no persistent token implementation was added: the no-plaintext-credentials constraint required a storage decision first. The later explicit exception is recorded below. Current TV login remains in memory.

## Verified source evidence, not Panasonic runtime evidence

The app manifest has `type: web`, no privileged permissions. The upstream B2G 2.1 [permissions table](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/dom/apps/PermissionsTable.jsm) grants storage/persistent IndexedDB, not an assurance of encrypted credential storage. No protected credential-store interface was identified in the inspected [Navigator WebIDL](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/dom/webidl/Navigator.webidl).

WebCrypto is enabled by default in upstream [all.js](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/modules/libpref/init/all.js), with [SubtleCrypto](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/dom/webidl/SubtleCrypto.webidl). This does not establish support in Panasonic firmware. Critically, [CryptoKey::WriteStructuredClone](https://hg.mozilla.org/releases/mozilla-b2g34_v2_1/raw-file/tip/dom/crypto/CryptoKey.cpp) serializes symmetric key bytes raw. Saving an encrypted token plus a CryptoKey in IndexedDB is therefore not verified protected storage, even with extractable=false; do not describe it as such. No cryptographic attack or device data extraction performed.

## Initial decision gate

There is no verified platform-backed secure store accessible to this ordinary app. Do not silently use localStorage for the token, change app privileges, embed an encryption key, or save the Jellyfin password. Either the owner explicitly accepts unencrypted app-local token storage (ideally a dedicated non-admin TV account), or evaluate native WebCrypto with a separately entered unlock passphrase. The latter requires a later firmware capability test and still needs interaction at launch. No device connection, real credentials or storage migration was performed.

## Explicit exception and local implementation

The owner then explicitly instructed storing the token in localStorage when encrypted storage is unavailable. This resolves the decision gate for this app only, not for passwords, logs, URLs, source files or other tools. No protected credential store has been verified for this type:web environment; the implementation makes no encryption claim.

The local app now stores one `jellyfin.config` record with `server` and `token` after password or Quick Connect authentication. Startup validates the HTTPS address and token shape, then uses authenticated `GET /Users/Me` before opening the catalogue. This route was verified in the official Jellyfin 12.4 OpenAPI. Server 401/403 responses clear the local token. Network, timeout, malformed proxy responses and 5xx keep it for a user-triggered retry. Generation checks prevent a cancelled/late restore from changing screens. A successful public probe to a different address removes the prior token; probing the same address preserves it.

Abmelden clears local credentials before attempting POST /Sessions/Logout. It reports failed local erasure or an unconfirmed server logout rather than claiming success. removeItem is a fallback if overwriting storage fails. Newly issued sessions are logged out best-effort if persistence fails. Passwords and pairing secrets remain transient.

Verification: `tests/session.mjs` failed first because no startup token request existed; it now passes cold-context restore, legacy settings, invalid/insecure records, network and HTTP errors, cancellation, same/different server, logout during restore, blocked storage and quota fallback. It runs in Nix checks. Packaged session/client tests, Nix build/rebuild and flake checks on aarch64-darwin passed. Isolated Firefox 45 smoke confirms native localStorage contains only the synthetic server/token after login, not the pairing secret/password, and layout/navigation still pass. The synthetic 1080p Chrome playback check also passed. No real credentials, production session, TV connection or installation.

The current 0.3.0 TV login is RAM-only and cannot be carried across an app restart/update without reading it; no such reading was done. One fresh login after the first update will be required. Preservation over a physical Panasonic update, cold boot or power loss remains unverified.
