#!/bin/sh
export PATH=@path@ HOME=/root DISPLAY=:0 FONTCONFIG_FILE=/etc/fonts.conf
export MOZ_CRASHREPORTER_DISABLE=1
mount -t proc proc /proc
mount -t sysfs sys /sys
mount -t devtmpfs dev /dev
mkdir /dev/shm
echo 'root:x:0:0:root:/root:/bin/sh' > /etc/passwd
echo '127.0.0.1 localhost' > /etc/hosts
for m in @drivers@; do
  insmod "/drivers/$m.ko"
done
mount -t ext4 /dev/vda /root/profile || poweroff -f
cp /etc/user.js /root/profile/user.js || poweroff -f
if [ -e /sys/class/net/eth0 ]; then
  ip link set eth0 up
  ip addr add 10.0.2.15/24 dev eth0
fi
ip link set lo up
if grep -qw smoke /proc/cmdline; then
  # Keep the temporary Firefox profiles off the nearly full initramfs.
  mount -t tmpfs -o size=256m tmpfs /tmp || poweroff -f
  sleep 2
  echo ping | timeout 6 nc 10.0.2.100 52222 | grep -q ping || { echo FORWARD_FAILED; poweroff -f; }
  echo FORWARD_OK
fi
Xorg :0 vt1 -nolisten tcp -config /etc/xorg.conf -modulepath @modules@ -extension GLX &
xorg=$!
for i in $(seq 1 30); do
  if ! kill -0 "$xorg" 2>/dev/null; then
    cat /proc/fb /proc/bus/input/devices /var/log/Xorg.0.log
    poweroff -f
  fi
  [ -S /tmp/.X11-unix/X0 ] && break
  sleep 1
done
openbox &
export LD_LIBRARY_PATH=/firefox:@libs@
/firefox/firefox -version
if grep -qw preview /proc/cmdline; then
  /firefox/firefox -no-remote -profile /root/profile -width 1280 -height 960 file:///app/client.html
  umount /root/profile
  poweroff -f
fi
/firefox/firefox -no-remote -profile /root/profile -chrome chrome://webide/content/webide.xul &
browser=$!
if grep -qw smoke /proc/cmdline; then
  # Let WebIDE finish its first launch before starting another Firefox profile.
  timeout 45 xdotool search --sync --onlyvisible --name WebIDE >/dev/null || { echo WEBIDE_FAILED; poweroff -f; }
  mkdir /tmp/test
  cp /etc/user.js /tmp/test/
  cp -R /app /tmp/probe
  cat /smoke.html >> /tmp/probe/index.html
  /firefox/firefox -no-remote -profile /tmp/test file:///tmp/probe/index.html &
  for i in $(seq 1 30); do
    kill -0 "$browser" || break
    if [ "$i" = 25 ]; then
      xdotool search --onlyvisible --name . getwindowname %@
    fi
    if xdotool search --onlyvisible --name WebIDE >/dev/null &&
       xdotool search --onlyvisible --name PROBE_OK >/dev/null; then
      echo PROBE_OK
      mkdir /tmp/client-profile
      cp /etc/user.js /tmp/client-profile/user.js
      cat /smoke.html >> /tmp/probe/client.html
      /firefox/firefox -no-remote -profile /tmp/client-profile -width 1280 -height 960 file:///tmp/probe/client.html &
      for j in $(seq 1 25); do
        if xdotool search --onlyvisible --name SMOKE_WAIT_FOCUS >/dev/null; then
          xdotool search --onlyvisible --name SMOKE_WAIT_FOCUS windowactivate %1 || true
        fi
        if xdotool search --onlyvisible --name CLIENT_OK >/dev/null; then
          echo CLIENT_OK
          break
        fi
        if xdotool search --onlyvisible --name SMOKE_ERROR >/dev/null; then
          xdotool search --onlyvisible --name SMOKE_ERROR getwindowname %@
          poweroff -f
        fi
        sleep 1
      done
      xdotool search --onlyvisible --name CLIENT_OK >/dev/null || { echo CLIENT_FAILED; poweroff -f; }
      echo WEBIDE_READY
      break
    fi
    sleep 1
  done
else
  wait "$browser"
  umount /root/profile
fi
poweroff -f
