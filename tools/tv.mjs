import { execFileSync, spawn } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { setTimeout as pause } from 'node:timers/promises';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { tvHost, commands, runSession, validateManifest } from './rollout.mjs';
import { transport } from './rdp.mjs';
import { verifyRun } from './github.mjs';

const help = `Jellyfin TV – Aufruf im Projekt:
  ./tv check             Tests, ZIP, Version und SHA-256
  ./tv verify RUN_ID     GitHub-Artefakt mit lokalem ZIP vergleichen (ohne TV)
  ./tv rollout RUN_ID    Erst vergleichen, dann interaktive TV-Sitzung öffnen
  ./tv preview           Offline-Vorschau ohne TV
  ./tv smoke             Isolierter Firefox-45-Test
  ./tv connect           Eine Verbindung für mehrere Befehle (für KI bevorzugt)
  ./tv debug stream      Live-Diagnose bis Enter, dann trennen
  ./tv deploy --dry-run  Update nur prüfen, dann trennen
  ./tv deploy            Update mit Bestätigung, dann trennen

Ziel über TV_IP und TV_APP_ID festlegen (nur im vertrauten LAN). Offene Sitzung weiterverwenden.

In der Sitzung: ${commands}
Nur deploy mit Bestätigung aktualisiert die installierte App. Keine Neuinstallation.`;

function checkedPackage() {
  // The devenv launcher builds the checks and ZIP before entering this snapshot.
  const dir = process.env.TV_PACKAGE;
  if (!dir) throw Error('Bitte den geprüften Launcher ./tv verwenden.');
  console.log('App und Rollout-CLI: Nix-Prüfungen bestanden.');
  const path = dir + '/application.zip';
  const version = validateManifest(JSON.parse(execFileSync('unzip', ['-p', path, 'manifest.webapp'], {encoding:'utf8'})));
  const bytes = readFileSync(path);
  const digest = createHash('sha256').update(bytes).digest('hex');
  console.log(`Jellyfin TV ${version} · ${bytes.length} Bytes\n${path}\nSHA-256 ${digest}`);
  return {version, bytes, digest};
}

async function session(check, once) {
  const host = tvHost();
  console.log('Bitte nur die eigene Debugger-Anfrage am TV bestätigen (30 Sekunden).');
  const nc = spawn(process.env.TV_NC, [host, '52222'], {stdio:['pipe','pipe','inherit']});
  const link = transport(nc.stdout, nc.stdin);
  const rl = createInterface({input:process.stdin, output:process.stdout, historySize:0});
  nc.on('error', () => link.close(Error('TV-Transport nicht verfügbar.')));
  rl.on('SIGINT', () => rl.close());
  rl.on('close', () => link.close());
  try {
    await link.ready;
    const ask = async (prompt, cancel) => {
      const signal = cancel ? AbortSignal.any([link.signal, cancel]) : link.signal;
      try { return await rl.question(prompt, {signal}); }
      catch (error) { throw link.signal.reason ?? error; }
    };
    await runSession(link.call, ask, check, console.log, pause, once);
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
  const connect = action === 'connect' && (args.length === 1 || (args.length === 2 && address === process.env.TV_IP));
  const direct = (action === 'deploy' && args.length === 1) ||
    (args.length === 2 && ((action === 'debug' && address === 'stream') ||
      (action === 'deploy' && address === '--dry-run')));
  const github = args.length === 2 && ['verify','rollout'].includes(action);
  if (!connect && !direct && !github) throw Error(help);
  if (action !== 'verify' && (!process.stdin.isTTY || !process.stdout.isTTY)) {
    throw Error('Interaktives Terminal erforderlich.');
  }
  if (connect || direct) return session(checkedPackage, direct ? args.join(' ') : undefined);
  const pkg = checkedPackage();
  const sha = verifyRun(address, pkg);
  console.log('GitHub-Lauf ' + address + ' · main ' + sha + ' · ZIP stimmt überein.');
  if (action === 'rollout') await session(() => pkg);
}

main(process.argv.slice(2)).catch(error => {
  console.error('Fehler:', error.message);
  process.exitCode = 1;
});
