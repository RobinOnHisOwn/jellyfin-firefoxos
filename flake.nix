{
  description = "Panasonic Firefox OS TV compatibility probe";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.05";

  outputs = { nixpkgs, ... }:
    let
      inherit (nixpkgs) lib;
      systems = [ "aarch64-darwin" "x86_64-darwin" "x86_64-linux" "aarch64-linux" ];
      eachSystem = f: lib.genAttrs systems (s: f nixpkgs.legacyPackages.${s});

      guest = nixpkgs.legacyPackages.x86_64-linux;
    in {
      packages = eachSystem (pkgs: {
        webide = import ./tools/vm.nix { inherit pkgs guest; };
      });

      devShells = eachSystem (pkgs: {
        default = pkgs.mkShell { packages = [ pkgs.nodejs ]; };
      });

      checks = eachSystem (pkgs: {
        launcher = pkgs.runCommand "check-webide" { } ''
          cd ${./.}
          ${pkgs.nodejs}/bin/node tests/webide.mjs
          touch "$out"
        '';
      });
    };
}
