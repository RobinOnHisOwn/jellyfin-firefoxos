{ pkgs, guest, app }:
let
  inherit (guest) busybox;
  kernel = guest.linuxPackages.kernel;
  firefox = pkgs.fetchurl {
    url = "https://archive.mozilla.org/pub/firefox/releases/45.9.0esr/linux-x86_64/en-US/firefox-45.9.0esr.tar.bz2";
    hash = "sha512-zydDMgeYdsXc3NRRDbt9PoGyPntDXCyJc0SyRrlr0GpuGrLm52Q/I4KXTbqSkisJKEXD//d/5xCAsvBiW2C0KA==";
  };
  libs = with guest; [
    gtk2 dbus-glib dbus.lib alsa-lib fontconfig.lib freetype stdenv.cc.cc.lib
    libxt libxrender libxcomposite libxdamage libxfixes libx11 libxext
    glib cairo gdk-pixbuf pango at-spi2-core
  ];
  modules = with guest; [ xorg-server xf86inputevdev xf86videofbdev ];
  bins = with guest; [ busybox xorg-server xkbcomp openbox xdotool ];
  closure = pkgs.closureInfo { rootPaths = map pkgs.lib.getLib libs ++ modules ++ map pkgs.lib.getBin bins ++ [ guest.dejavu_fonts ]; };
  drivers = "evdev serio libps2 vivaldi-fmap i8042 atkbd psmouse e1000 virtio_ring virtio virtio_pci_legacy_dev virtio_pci_modern_dev virtio_pci virtio_blk crc16 mbcache jbd2 ext4";
  profile = pkgs.runCommand "blank-webide-profile.img" { } ''
    ${pkgs.lib.getBin pkgs.e2fsprogs}/bin/mke2fs -q -t ext4 -F "$out" 64M
  '';
  initrd = pkgs.runCommand "webide-initrd" { nativeBuildInputs = [ pkgs.cpio pkgs.xz ]; } ''
    mkdir -p dev sys proc tmp var/log etc run root/profile lib64 bin drivers
    ln -s ${busybox}/bin/sh bin/sh
    ln -s ${guest.glibc}/lib/ld-linux-x86-64.so.2 lib64/
    tar xf ${firefox}
    cp -R ${app}/app ./app
    cp ${./user.js} etc/user.js
    cp ${../tests/smoke.html} smoke.html
    cp ${./xorg.conf} etc/xorg.conf
    echo '<fontconfig><dir>${guest.dejavu_fonts}/share/fonts</dir><cachedir>/tmp/fonts</cachedir></fontconfig>' > etc/fonts.conf
    for m in ${drivers}; do
      xz -dc "$(find ${kernel.modules}/lib/modules -name "$m.ko.xz" -print -quit)" > "drivers/$m.ko"
    done
    substitute ${./init.sh} init \
      --replace-fail @drivers@ '${drivers}' \
      --replace-fail @path@ '${pkgs.lib.makeBinPath bins}' \
      --replace-fail @libs@ '${pkgs.lib.makeLibraryPath libs}' \
      --replace-fail @modules@ '${pkgs.lib.concatMapStringsSep "," (p: "${p}/lib/xorg/modules") modules}'
    chmod +x init
    # Pack only the guest closure, never expose the host store or home directory.
    mkdir -p nix/store
    find . -print0 | cpio --null -o -H newc --reproducible > "$out"
    cd /
    while read -r p; do find "''${p#/}" -print0; done < ${closure}/store-paths |
      cpio --null -o -H newc --reproducible >> "$out"
  '';
in pkgs.writeShellScriptBin "webide" ''
  export PATH=${pkgs.coreutils}/bin:$PATH
  exec ${pkgs.nodejs}/bin/node ${./webide.mjs} ${pkgs.qemu}/bin/qemu-system-x86_64 \
    ${kernel}/bzImage ${initrd} ${profile} ${if pkgs.stdenv.isDarwin then "/usr/bin/nc" else "${pkgs.netcat-openbsd}/bin/nc"} "$@"
''
