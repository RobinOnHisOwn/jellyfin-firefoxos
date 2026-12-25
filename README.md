# Jellyfin for Panasonic Firefox OS TV

An unofficial Jellyfin client for the **Panasonic TX-55EXW584** (Gecko 34 / B2G 2.1), controlled with the TV remote. Browse libraries, search, resume films and watch series with automatic next-episode playback.

**Playback is experimental.** It requires server-side transcoding to H.264/AAC; there is no Direct Play, live TV or casting. Buffer transitions can interrupt playback. Uninterrupted full-film playback and native 4K output have not been verified.

## Try it locally

Requires **Nix** and **devenv ≥ 2.4**. Tested locally on Apple Silicon/macOS. No npm install or host browser needed.

```sh
./tv check
./tv preview
```

`check` builds and validates the package. `preview` opens an offline Firefox 45 VM with a temporary profile—use test data, not real credentials. It previews the UI, not the TV's decoder.

<a id="erstinstallation-mit-webide"></a>
<a id="vorhandene-tv-app-aktualisieren"></a>
<a id="tv-verbindung-wählen"></a>

## Install on your TV

- **First install:** use [WebIDE](docs/tv-guide.md#erstinstallation-mit-webide). The CLI only updates an existing app.
- **Updates:** follow the [TV update guide](docs/tv-guide.md#vorhandene-tv-app-aktualisieren). Supply your own `TV_IP` and installed `TV_APP_ID`; keep the same app ID to preserve app data.
- **Diagnostics:** see [connection modes and commands](docs/tv-guide.md#tv-verbindung-wählen), or run `./tv --help` without connecting.

Use a trusted LAN. Enable TV Devtools only while needed, approve each new connection on the TV, and disconnect before entering credentials. Never expose the debugger to the internet. Updates require a typed version confirmation; do not reconnect or retry automatically after a failure.

<a id="github-actions--tv"></a>

The original repository also has a [maintainer-only automatic rollout](docs/tv-guide.md#github-actions--automatischer-tv-rollout) for app changes on `main`. Feature branches and PRs do not install anything.

## Using the app

Enter your Jellyfin server's **HTTPS** address and sign in with a password or Quick Connect. Use a dedicated account without administrator rights. The login token is stored **unencrypted** in the app's local storage; the password is not saved. Do not disable TLS verification if login fails.

| Remote | Action during playback, with controls hidden |
| --- | --- |
| OK / Play-Pause | Pause or resume |
| ← / → | Skip three segments, roughly 12 seconds |
| ↑ | Skip the offered section, otherwise show controls |
| ↓ | Open playback settings |
| Back / Stop | Stop playback |

With controls open, arrows navigate and OK selects; Back closes them first. Resuming or seeking can take a moment and may briefly show earlier frames without sound.

<a id="entwickeln-bauen-testen"></a>

## Development

```sh
devenv shell
devenv test
./tv check
./tv smoke
```

Keep app scripts **ES5-compatible** for Gecko 34. `devenv build outputs.app` produces the app directory and `application.zip`. Firefox 45 smoke tests check the UI, not Panasonic decoding—real playback still needs testing on the TV.

## More details

The existing detailed guides are in German:

- [TV installation, updates, CI and diagnostics](docs/tv-guide.md)
- [Controls, player limitations and login storage](docs/reference.md)
- [Playback investigations and TV measurements](docs/journal/)

[GPL-2.0-only](LICENSE). Not affiliated with Jellyfin or Panasonic.
