import { spawnSync } from 'node:child_process';
import { constants, copyFileSync, chmodSync, mkdirSync, lstatSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { isIPv4 } from 'node:net';
import { pathToFileURL } from 'node:url';

export function isTV(ip) {
  return isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
}

export function network(target, nc = 'nc') {
  if (target === '--preview') return 'none';
  const nic = 'user,model=e1000,restrict=on,ipv6=off,guestfwd=tcp:10.0.2.100:52222-cmd:';
  if (target === '--smoke') return nic + 'cat';
  if (!isTV(target)) throw new Error('Expected private IPv4 address of TV');
  return nic + nc + ' ' + target + ' 52222';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , qemu, kernel, initrd, template, nc, target, ...extra] = process.argv;
  if (extra.length || (!isTV(target) && target !== '--smoke' && target !== '--preview')) {
    console.error('Usage: devenv shell -- webide <private IPv4 of TV> | --smoke | --preview');
    process.exit(2);
  }
  const smoke = target === '--smoke';
  const preview = target === '--preview';
  let disk = template;
  if (!smoke && !preview) {
    const dir = join(homedir(), '.local/state/jellyfin-firefoxos');
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    disk = join(dir, 'webide-45.img');
    try {
      copyFileSync(template, disk, constants.COPYFILE_EXCL);
      chmodSync(disk, 0o600);
    } catch (err) {
      if (err.code !== 'EEXIST' || !lstatSync(disk).isFile()) throw err;
    }
    console.log('WebIDE → Remote Runtime: 10.0.2.100:52222');
  }
  const result = spawnSync(qemu, [
    '-drive', 'if=virtio,format=raw,file=' + disk.replaceAll(',', ',,') + (smoke || preview ? ',snapshot=on' : ''),
    '-m', '3072', '-cpu', 'max', '-no-reboot', '-monitor', 'none', '-serial', 'stdio',
    '-nic', network(target, nc), '-kernel', kernel, '-initrd', initrd,
    '-append', 'console=ttyS0 quiet vga=0x344 panic=1' + (smoke ? ' smoke' : preview ? ' preview' : ''),
    ...(smoke ? ['-display', 'none'] : [])
  ], smoke ? { encoding: 'utf8', timeout: 180000 } : { stdio: 'inherit' });
  if (smoke) {
    process.stdout.write(result.stdout || '');
    process.stderr.write(result.stderr || '');
    if (!result.stdout?.includes('WEBIDE_READY') || !result.stdout?.includes('CLIENT_OK')) {
      throw new Error('WebIDE or Jellyfin client did not start in the isolated VM');
    }
  }
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
