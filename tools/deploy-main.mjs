import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { setTimeout as pause } from 'node:timers/promises';
import { checkMainPush } from './github.mjs';
import { transport } from './rdp.mjs';
import { deployMain, tvHost, validateManifest } from './rollout.mjs';

async function main() {
  const {TV_ZIP, TV_SHA256, TV_VERSION} = process.env;
  if (!process.env.GH_TOKEN || !TV_ZIP || !TV_VERSION || !/^[a-f0-9]{64}$/.test(TV_SHA256)) {
    throw Error('Unvollständiger Rollout-Auftrag.');
  }
  const host = tvHost();
  const checkHead = () => checkMainPush(process.env);
  checkHead();
  const bytes = readFileSync(TV_ZIP);
  if (createHash('sha256').update(bytes).digest('hex') !== TV_SHA256) {
    throw Error('ZIP-Prüfsumme weicht vom geprüften Build ab.');
  }
  const manifest = execFileSync('unzip', ['-p', TV_ZIP, 'manifest.webapp'], {
    env:{PATH:process.env.PATH}, stdio:['ignore','pipe','pipe'], timeout:5000
  });
  const version = validateManifest(JSON.parse(manifest));
  if (version !== TV_VERSION) throw Error('ZIP-Version weicht vom geprüften Build ab.');

  console.log('Jellyfin TV ' + version + ': eigene Debugger-Anfrage jetzt am TV bestätigen (30 Sekunden).');
  const socket = createConnection({host, port:52222});
  const link = transport(socket, socket);
  try {
    await link.ready;
    await deployMain(link.call, {bytes, version}, console.log, pause, checkHead);
  } finally {
    link.close();
    socket.destroy();
  }
}

main().catch(error => {
  console.error('Rollout gestoppt:', error.message);
  process.exitCode = 1;
});
