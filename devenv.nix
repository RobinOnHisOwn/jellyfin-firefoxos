{ pkgs, lib, inputs, ... }:
let
  app = pkgs.runCommand "jellyfin-tv-probe" {
    nativeBuildInputs = [ pkgs.ffmpeg pkgs.librsvg pkgs.zip ];
  } ''
    mkdir -p "$out/app"
    cp ${./app}/* "$out/app/"
    cd "$out/app"
    for size in 128 354; do
      rsvg-convert -w "$size" -h "$size" ${./assets/icon.svg} > "icon$size.png"
    done
    ffmpeg -v error -f lavfi -i testsrc2=size=640x360:rate=25 \
      -f lavfi -i sine=frequency=440:sample_rate=48000 -t 6 \
      -c:v libx264 -threads:v 1 -profile:v baseline -level 3.0 -pix_fmt yuv420p \
      -c:a aac -af volume=0.25 -movflags +faststart clip.mp4
    export TZ=UTC LC_ALL=C
    chmod 644 *
    touch -t 200001010000 *
    zip -Xq ../application.zip *
  '';
  source = lib.fileset.toSource {
    root = ./.;
    fileset = lib.fileset.unions [
      ./app ./assets ./tools ./tests ./tv ./README.md ./.github/workflows
      ./devenv.nix ./devenv.yaml ./devenv.lock
    ];
  };
  probe = pkgs.runCommand "check-probe" {
    nativeBuildInputs = [ pkgs.unzip pkgs.nodejs pkgs.ffmpeg ];
  } ''
    unzip -q ${app}/application.zip
    node ${./tests/probe.mjs} .
    export JELLYFIN_TEST_APP=${app}/app
    node ${./tests/api.mjs}
    node ${./tests/client.mjs}
    node ${./tests/session.mjs}
    ffmpeg -v error -xerror -i clip.mp4 -map 0:v -map 0:a -f null -
    touch "$out"
  '';
  launcher = pkgs.runCommand "check-webide" { nativeBuildInputs = [ pkgs.nodejs pkgs.actionlint pkgs.zip pkgs.unzip ]; } ''
    cd ${source}
    node tests/webide.mjs
    node tests/rollout.mjs
    node tests/build.mjs
    node tests/github.mjs
    node tests/auto-main.mjs
    actionlint .github/workflows/*.yml
    touch "$out"
  '';
  tv = pkgs.writeShellScriptBin "tv" ''
    # Build dependencies bind passing checks and the ZIP to the same snapshot.
    test -e ${probe} && test -e ${launcher} || exit 1
    cd ${source} || exit 1
    export PATH=${pkgs.unzip}/bin:${pkgs.gh}/bin:$PATH
    export TV_PACKAGE=${app}
    export TV_NC=${if pkgs.stdenv.isDarwin then "/usr/bin/nc" else "${pkgs.netcat-openbsd}/bin/nc"}
    exec ${pkgs.nodejs}/bin/node tools/tv.mjs "$@"
  '';
in {
  dotenv.enable = false;
  # The v2.4.0 tag still reports latest-version 2.3.1; use require_version + lock.
  devenv.warnOnNewVersion = false;
  packages = [ pkgs.nodejs pkgs.ffmpeg pkgs.unzip ];
  outputs = {
    inherit app probe launcher tv;
    webide = import ./tools/vm.nix {
      inherit pkgs app;
      guest = inputs.nixpkgs.legacyPackages.x86_64-linux;
    };
  };

  scripts.tv.exec = ''
    if [ "$#" -eq 1 ]; then
      case "$1" in
        preview|smoke) exec webide "--$1" ;;
      esac
    fi
    exec ${tv}/bin/tv "$@"
  '';
  scripts.webide.exec = ''
    set -o pipefail
    path=$(devenv -q build outputs.webide | ${pkgs.jq}/bin/jq -er '."outputs.webide"') || exit 1
    exec "$path/bin/webide" "$@"
  '';
  scripts.decoder-test.exec = ''
    export JELLYFIN_TEST_APP=${app}/app
    exec node ${./tests/playback.mjs}
  '';
  enterTest = ''
    test -e ${probe}
    test -e ${launcher}
    echo "Packaged app, decoder fixture and launcher checks passed."
  '';
}
