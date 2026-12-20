import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isTV, network } from '../tools/webide.mjs';

for (const ip of ['10.0.0.1', '172.16.0.2', '172.31.0.3', '192.168.1.10']) assert.ok(isTV(ip));
for (const ip of ['172.32.0.1', '127.0.0.1', '192.168.0.999', '10.example.com', '8.8.8.8', '10.0.0.1:42']) assert.ok(!isTV(ip));
const prefs = readFileSync(new URL('../tools/user.js', import.meta.url), 'utf8');
for (const key of ['app.update.enabled', 'app.update.auto', 'extensions.update.enabled']) {
  assert.ok(prefs.includes('user_pref("' + key + '", false);'));
}
assert.match(network('--smoke'), /restrict=on,ipv6=off,guestfwd=tcp:10.0.2.100:52222-cmd:\/bin\/cat$/);
assert.match(network('10.0.0.1'), /restrict=on,ipv6=off,guestfwd=tcp:10.0.2.100:52222-cmd:\S+ 10.0.0.1 52222$/);
assert.throws(() => network('10.0.0.1,restrict=off'));
