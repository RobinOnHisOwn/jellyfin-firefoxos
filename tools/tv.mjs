import { execFileSync, spawn } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { setTimeout as pause } from 'node:timers/promises';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { host, commands, runSession, validateManifest } from './rollout.mjs';
import { transport } from './rdp.mjs';

const help = `Jellyfin TV – Aufruf im Projekt:
  ./tv check             Tests, ZIP, Version und SHA-256
  ./tv preview           Offline-Vorschau ohne TV
  ./tv smoke             Isolierter Firefox-45-Test
  ./tv connect ${host}   Eine interaktive TV-Sitzung (nur im vertrauten LAN)

In der Sitzung: ${commands}
Nur deploy mit Bestätigung aktualisiert die installierte App. Keine Neuinstallation.`;

function checkedPackage() {
  // The Nix launcher fixes cwd to one immutable source snapshot, including the tests.
  console.log('Prüfe App und Rollout-CLI …');
  execFileSync('nix', ['--quiet', 'flake', 'check', 'path:.'], {stdio:'inherit'});
  const dir = execFileSync('nix', ['build', '--no-link', '--print-out-paths', 'path:.'],
    {encoding:'utf8', stdio:['ignore','pipe','inherit']}).trim();
  const path = dir + '/application.zip';
  const version = validateManifest(JSON.parse(execFileSync('unzip', ['-p', path, 'manifest.webapp'], {encoding:'utf8'})));
  const bytes = readFileSync(path);
  const digest = createHash('sha256').update(bytes).digest('hex');
  console.log(`Jellyfin TV ${version} · ${bytes.length} Bytes\n${path}\nSHA-256 ${digest}`);
  return {version, bytes};
}

async function session() {
  console.log('Bitte nur die eigene Debugger-Anfrage am TV bestätigen (30 Sekunden).');
  const nc = spawn(process.env.TV_NC, [host, '52222'], {stdio:['pipe','pipe','inherit']});
  const link = transport(nc.stdout, nc.stdin);
  const rl = createInterface({input:process.stdin, output:process.stdout, historySize:0});
  nc.on('error', () => link.close(Error('TV-Transport nicht verfügbar.')));
  rl.on('SIGINT', () => rl.close());
  rl.on('close', () => link.close());
  try {
    await link.ready;
    const ask = async prompt => {
      try { return await rl.question(prompt, {signal:link.signal}); }
      catch (error) { throw link.signal.reason ?? error; }
    };
    await runSession(link.call, ask, checkedPackage, console.log, pause);
  } finally {
    rl.close();
    link.close();
    nc.kill();
  }
}

async function main(args) {
  const [action, address] = args;
  if (!args.length || (args.length === 1 && ['--help','help','-h'].includes(action))) return console.log(help);
  if (args.length === 1 && action === 'check') return checkedPackage();
  if (args.length === 1 && ['preview','smoke'].includes(action)) {
    return execFileSync('nix', ['run', 'path:.#webide', '--', '--' + action], {stdio:'inherit'});
  }
  if (args.length !== 2 || action !== 'connect' || address !== host) throw Error(help);
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw Error('Interaktives Terminal erforderlich.');
  await session();
}

main(process.argv.slice(2)).catch(error => {
  console.error('Fehler:', error.message);
  process.exitCode = 1;
});
