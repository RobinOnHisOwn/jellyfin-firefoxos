import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { isTV, network } from '../tools/webide.mjs';

for (const ip of ['10.0.0.1', '172.16.0.2', '172.31.0.3', '192.168.1.10']) assert.ok(isTV(ip));
for (const ip of ['172.32.0.1', '127.0.0.1', '192.168.0.999', '10.example.com', '8.8.8.8', '10.0.0.1:42']) assert.ok(!isTV(ip));
const prefs = readFileSync(new URL('../tools/user.js', import.meta.url), 'utf8');
for (const key of ['app.update.enabled', 'app.update.auto', 'extensions.update.enabled']) {
  assert.ok(prefs.includes('user_pref("' + key + '", false);'));
}
assert.equal(network('--preview'), 'none', 'local preview has no network device or TV forwarding');
assert.match(network('--smoke'), /restrict=on,ipv6=off,guestfwd=tcp:10.0.2.100:52222-cmd:cat$/);
assert.match(network('10.0.0.1'), /restrict=on,ipv6=off,guestfwd=tcp:10.0.2.100:52222-cmd:\S+ 10.0.0.1 52222$/);
assert.throws(() => network('10.0.0.1,restrict=off'));
const temporary = mkdtempSync('/tmp/jffos-preview-test-');
try {
  const qemu = join(temporary, 'qemu');
  writeFileSync(qemu, '#!' + process.execPath + '\nconsole.log(JSON.stringify(process.argv.slice(2)));\n', {mode:0o700});
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('../tools/webide.mjs', import.meta.url)), qemu, 'kernel', 'initrd', 'template', 'nc', '--preview'], {encoding:'utf8', env:{...process.env,HOME:temporary}});
  assert.equal(run.status, 0, run.stderr);
  const args = JSON.parse(run.stdout);
  assert.equal(args[args.indexOf('-nic')+1], 'none');
  assert.match(args[args.indexOf('-drive')+1], /snapshot=on$/);
  assert.match(args[args.indexOf('-append')+1], / preview$/);
  assert.equal(existsSync(join(temporary, '.local')), false, 'preview does not modify the TV debugger profile');
} finally { rmSync(temporary, {recursive:true,force:true}); }
