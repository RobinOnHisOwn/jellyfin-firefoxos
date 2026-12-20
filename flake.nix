{
  description = "Panasonic Firefox OS TV compatibility probe";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.05";

  outputs = { self, nixpkgs }:
    let
      inherit (nixpkgs) lib;
      systems = [ "aarch64-darwin" "x86_64-darwin" "x86_64-linux" "aarch64-linux" ];
      eachSystem = f: lib.genAttrs systems (s: f nixpkgs.legacyPackages.${s});

      guest = nixpkgs.legacyPackages.x86_64-linux;
    in {
      packages = eachSystem (pkgs: rec {
        default = pkgs.runCommand "jellyfin-tv-probe" {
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
        webide = import ./tools/vm.nix { inherit pkgs guest; app = default; };
        tv = pkgs.writeShellScriptBin "tv" ''
          cd ${./.} || exit 1
          export PATH=${pkgs.unzip}/bin:$PATH
          export TV_NC=${if pkgs.stdenv.isDarwin then "/usr/bin/nc" else "${pkgs.netcat-openbsd}/bin/nc"}
          exec ${pkgs.nodejs}/bin/node tools/tv.mjs "$@"
        '';
      });

      devShells = eachSystem (pkgs: {
        default = pkgs.mkShell { packages = [ pkgs.nodejs ]; };
      });

      checks = eachSystem (pkgs: {
        probe = pkgs.runCommand "check-probe" {
          nativeBuildInputs = [ pkgs.unzip pkgs.nodejs pkgs.ffmpeg ];
        } ''
          unzip -q ${self.packages.${pkgs.stdenv.hostPlatform.system}.default}/application.zip
          node ${./tests/probe.mjs} .
          JELLYFIN_TEST_APP=${./app} node ${./tests/api.mjs}
          JELLYFIN_TEST_APP=${./app} node ${./tests/client.mjs}
          JELLYFIN_TEST_APP=${./app} node ${./tests/session.mjs}
          ffmpeg -v error -xerror -i clip.mp4 -map 0:v -map 0:a -f null -
          touch "$out"
        '';
        launcher = pkgs.runCommand "check-webide" { } ''
          cd ${./.}
          ${pkgs.nodejs}/bin/node tests/webide.mjs
          ${pkgs.nodejs}/bin/node tests/rollout.mjs
          touch "$out"
        '';
      });
    };
}
