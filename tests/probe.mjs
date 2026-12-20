import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const dir = process.argv[2] || 'app';
const read = file => readFileSync(dir + '/' + file, 'utf8');
assert.ok(existsSync(dir + '/manifest.webapp'), 'packaged app needs a manifest');
const manifest = JSON.parse(read('manifest.webapp'));
assert.equal(manifest.fullscreen, true);
assert.equal(manifest.type, 'web');
assert.equal(manifest.permissions, undefined);
const html = read('index.html');
for (const [, file] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  assert.ok(existsSync(dir + '/' + file), file);
}
for (const [size, file] of Object.entries(manifest.icons)) {
  const png = readFileSync(dir + file);
  assert.equal(png.readUInt32BE(16), Number(size));
  assert.equal(png.readUInt32BE(20), Number(size));
}

// No fetch, promises, MSE, storage or WebSocket. Must still handle the remote.
const nodes = {};
const handlers = {};
for (const [, id] of html.matchAll(/id="([^"]+)"/g)) nodes[id] = { focus() { document.activeElement = this; } };
const video = nodes.video;
Object.assign(video, {
  paused: true, currentTime: 0, duration: 6,
  canPlayType: () => '',
  play() { this.paused = false; },
  pause() { this.paused = true; },
  addEventListener(name, fn) { handlers[name] = fn; }
});
const document = {
  getElementById: id => nodes[id],
  addEventListener(name, fn) { handlers[name] = fn; }
};
vm.runInNewContext(read('probe.js'), { document, navigator: { userAgent: 'test' }, window: {} });
const key = (keyCode, key) => {
  let handled = false;
  handlers.keydown({ keyCode, key, preventDefault() { handled = true; } });
  return handled;
};
assert.match(nodes.details.textContent, /MSE: nein/);
assert.match(nodes.details.textContent, /IndexedDB: nein/);
assert.ok(key(13));
assert.equal(video.paused, false);
key(0, 'MediaPlayPause');
assert.equal(video.paused, true);
key(39);
assert.equal(document.activeElement, nodes.skip);
key(13);
assert.equal(video.currentTime, 2);
assert.equal(key(8, 'Backspace'), false);
assert.match(nodes.key.textContent, /Backspace/);
video.error = { code: 4 };
handlers.error();
assert.match(nodes.status.textContent, /4/);
