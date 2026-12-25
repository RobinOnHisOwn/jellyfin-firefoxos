# Jellyfin for Panasonic Firefox OS

## Development and verification

- Target Gecko 34 / B2G 2.1. Keep production app scripts ES5-compatible; Node tooling runs separately. Use the pinned [Nix/devenv workflow](README.md#entwickeln-bauen-testen), not npm or a host browser.
- For app changes run `devenv test`, `./tv check` and `./tv smoke`. Firefox 45 checks the UI, not Panasonic decoding. Before an app release, update `app/manifest.webapp` and `app/api.js` together. Do not bump versions for documentation or tooling alone.

## Playback

- Before changing buffering, seeking or source transitions, read the [Panasonic investigation](docs/journal/2026-12-21-nonzero-mse-start.md), especially the final TV measurements. Partial buffer removal lost unplayed data; an automatic seek on a replacement source coincided with a freeze. Preserve the bounded, no-seek handoff as a comparison baseline.
- Keep decoder time and buffered ranges local to the source; use absolute film time for controls and Jellyfin reports. An internal source end is not title completion. Cover repeated switches in `tests/mse-buffer.mjs` and stalls in `tests/stall.mjs`.
- Seamless playback means no perceptible interruption in picture **or** sound. Clock progress alone is insufficient. Do not lower quality to mask stalls. Distinguish the requested profile, decoded resolution and native panel output.

## TV CLI

One explicit approval covers one connection. After a disconnect, obtain fresh approval and new actors. Testing does not authorize installation. Only maintainer pushes to upstream `main` changing `app/` or `assets/icon.svg` deploy automatically. Public deployments require the collaborators-only PR policy. TV commands require the operator's `TV_IP` and installed `TV_APP_ID`. Never infer these from history or commit device values.

For authorized TV work, prefer one interactive `./tv connect` session. Reuse your open `tv>` prompt for `status`, `debug stream` and explicitly requested deployments. Press Enter to stop streaming; use `quit` when finished. Do not start a parallel connection or reconnect automatically.

Use direct commands only for a requested one-off action. Never bypass TV approval or the typed update confirmation. See [TV connection modes](README.md#tv-verbindung-wählen).

For temporary playback tests, agree on the cutoff, confirm the probe is armed before asking the user to start, then verify cleanup and disconnection. Record measurements, user observations and remaining unknowns separately in `docs/journal/`. Log only allowlisted diagnostics, never credentials, request headers, payloads or raw media URLs. Keep TLS verification enabled.

## Agent skills

### Issue tracker

Issues are tracked locally in Markdown. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the five canonical triage labels. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context repository. See `docs/agents/domain.md`.
