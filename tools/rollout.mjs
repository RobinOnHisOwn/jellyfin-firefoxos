import { isTV } from './webide.mjs';

const host = process.env.TV_IP;
const id = process.env.TV_APP_ID;
const manifestURL = 'app://' + id + '/manifest.webapp';

export function tvHost() {
  if (!isTV(host) || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) {
    throw Error('TV_IP (private IPv4) und TV_APP_ID (UUID der installierten App) festlegen.');
  }
  return host;
}

export function validateManifest(manifest) {
  if (manifest?.name !== 'Jellyfin für Panasonic TV' || manifest.type !== 'web' ||
      manifest.launch_path !== '/client.html' || 'origin' in manifest || 'permissions' in manifest ||
      typeof manifest.version !== 'string' || !/^(?:0|[1-9]\d{0,7})(?:\.(?:0|[1-9]\d{0,7})){2}$/.test(manifest.version)) {
    throw Error('Unerwartetes App-Manifest, Berechtigungen oder Versionsformat.');
  }
  return manifest.version;
}

export const commands = 'status  |  debug stream  |  debug series  |  debug seek  |  deploy --dry-run  |  deploy  |  help  |  quit';

function actor(name) {
  if (typeof name !== 'string' || !name || name === 'root') throw Error('TV-Dienst fehlt.');
  return name;
}

async function running(call, apps) {
  const reply = await call(apps, 'listRunningApps');
  if (!Array.isArray(reply.apps)) throw Error('Laufstatus unbekannt.');
  return reply.apps.includes(manifestURL);
}

async function installed(call, apps) {
  const {app} = await call(apps, 'getApp', {manifestURL});
  if (app?.id !== id || app.manifestURL !== manifestURL || app.kind !== 'packaged' ||
      app.sideloaded !== true || app.removable !== true || app.installState !== 'installed') {
    throw Error('Ziel ist nicht die installierte, entfernbare Jellyfin-App.');
  }
  return validateManifest(app.manifest);
}

async function inspect(call) {
  const tabs = await call('root', 'listTabs');
  const apps = actor(tabs.webappsActor);
  const {value} = await call(actor(tabs.deviceActor), 'getDescription');
  if (!/^34\.\d+$/.test(value?.geckoversion) || !/viera/i.test(value?.useragent)) {
    throw Error('Kein bekanntes Viera-Gerät mit Gecko 34.');
  }
  return {apps, device:tabs.deviceActor, memory:tabs.memoryActor, version:await installed(call, apps), active:await running(call, apps)};
}

// Fixed ES5 probe: never read URLs from the video, page text or credentials.
const streamProbe = `(function () {
  if (location.href !== 'app://${id}/client.html') return false;
  var v = document.querySelector('video');
  if (!v) return 'idle';
  var t = v.currentTime, ranges = v.buffered, start = -1, end = -1;
  for (var i = 0; i < ranges.length; i++) {
    if (ranges.end(i) > t) {
      start = ranges.start(i);
      end = ranges.end(i);
      break;
    }
  }
  var decoded = -1, dropped = -1;
  try {
    if (typeof v.mozDecodedFrames === 'number') decoded = v.mozDecodedFrames;
    if (v.getVideoPlaybackQuality) {
      var quality = v.getVideoPlaybackQuality();
      if (typeof quality.droppedVideoFrames === 'number') dropped = quality.droppedVideoFrames;
    }
  } catch (e) { /* Optional counters vary by firmware. */ }
  var fields = [t, start, end, v.videoWidth, v.videoHeight, v.readyState, v.networkState,
    v.error ? v.error.code : 0, v.paused ? 1 : 0, v.seeking ? 1 : 0, v.ended ? 1 : 0,
    decoded, dropped];
  var change = v.jellyfinTransition;
  if (change) fields.push(change.boundary, change.ended ? 1 : 0, change.lastMs, change.switchMs,
    change.firstMs === null ? -1 : change.firstMs);
  return JSON.stringify(fields);
})()`;

function streamStatus({result, exception}) {
  const invalid = Error('Stream-Diagnose nicht verfügbar.');
  if (exception || typeof result !== 'string' || result.length > 512) throw invalid;
  if (result === 'idle') return 'Kein Video – warte auf Wiedergabe …';
  let fields;
  try { fields = JSON.parse(result); } catch { throw invalid; }
  if (!Array.isArray(fields) || ![13,18].includes(fields.length) || !fields.every(Number.isFinite)) throw invalid;
  const [time,start,end,width,height,ready,network,error,paused,seeking,ended,decoded,dropped,
    boundary,fromEnd,lastMs,switchMs,firstMs] = fields;
  let transition = '';
  if (boundary !== undefined) {
    if (boundary <= 0 || ![0,1].includes(fromEnd) || lastMs < 0 || switchMs < lastMs ||
        (firstMs !== -1 && firstMs < switchMs)) throw invalid;
    const after = firstMs === -1 ? 'offen' : Math.round(firstMs - switchMs) + ' ms';
    transition = ` · Wechsel ${boundary} s (${fromEnd ? 'ended' : 'Stillstand'})` +
      ` · davor ${Math.round(switchMs - lastMs)} ms · danach ${after}`;
  }
  const state = ended ? 'Ende' : seeking ? 'Sprung' : paused ? 'Pause' : ready < 3 ? 'Laden' : 'Wiedergabe';
  const ahead = start <= time && time < end ? end - time : 0;
  const range = start < 0 ? '-' : start.toFixed(1) + '–' + end.toFixed(1);
  return `${state} · ${time.toFixed(1)} s · Puffer ${ahead.toFixed(1)} s · Bereich ${range} · ${width}×${height}` +
    ` · ready=${ready} network=${network} Fehler=${error} · decoded=${decoded < 0 ? '-' : decoded} dropped=${dropped < 0 ? '-' : dropped}` + transition;
}

async function debugStream(call, apps, ask, log, pause) {
  const target = await call(apps, 'getAppActor', {manifestURL});
  const consoleActor = actor(target.actor?.consoleActor);
  log('Stream-Diagnose · Enter zum Beenden');
  let input, failure;
  ask('').then(line => { input = line; }, error => { failure = error; });
  do {
    const reply = await call(consoleActor, 'evaluateJS', {text:streamProbe});
    log(new Date().toISOString().slice(11,19) + 'Z ' + streamStatus(reply));
    if (input === undefined && !failure) await pause(1000);
  } while (input === undefined && !failure);
  if (failure) throw failure;
  return input.trim();
}

async function update(call, before, pkg, log, pause, checkHead = () => {}) {
  const {apps, version} = before;
  async function unchanged() {
    if (await installed(call, apps) !== version) throw Error('Zielversion hat sich geändert.');
  }
  async function waitFor(active) {
    for (let n = 0; n < 20; n++) {
      if (await running(call, apps) === active) return;
      await pause(300);
    }
    throw Error(active ? 'App-Start nicht bestätigt.' : 'Alte App läuft noch.');
  }

  checkHead();
  await unchanged();
  log('Übertrage geprüftes Paket …');
  const upload = actor((await call(apps, 'uploadPackage', {bulk:false})).actor);
  if (upload === apps) throw Error('Ungültiger Upload-Dienst.');
  try {
    for (let offset = 0; offset < pkg.bytes.length; offset += 16384) {
      const chunk = pkg.bytes.subarray(offset, offset + 16384);
      const reply = await call(upload, 'chunk', {chunk:chunk.toString('latin1')});
      if (reply.written !== chunk.length) throw Error('Unvollständige Übertragung.');
    }
    await call(upload, 'done');
    checkHead();
    await unchanged();
    if (await running(call, apps)) {
      log('Schließe nur Jellyfin TV …');
      await call(apps, 'close', {manifestURL});
      await waitFor(false);
    }
    await unchanged();
  } catch (error) {
    // Only the temporary upload, never an installed app.
    try { await call(upload, 'remove'); }
    catch { log('Temporärer Upload konnte nicht sicher entfernt werden.'); }
    throw error;
  }

  log('Installiere unter derselben App-ID …');
  try {
    const result = await call(apps, 'install', {appId:id, upload});
    if (result.appId !== id || await installed(call, apps) !== pkg.version) {
      throw Error('App-ID oder Version weicht ab.');
    }
  } catch (error) {
    throw Error('Installation nicht bestätigt. Vor erneutem Versuch Status prüfen. ' + error.message);
  }
  log('Installation bestätigt. Starte Jellyfin TV …');
  try {
    await call(apps, 'launch', {manifestURL});
    await waitFor(true);
  } catch (error) {
    throw Error('Installiert, aber Start nicht bestätigt. ' + error.message);
  }
  log('Jellyfin TV ' + pkg.version + ' läuft laut TV. Bild und Bedienung am Gerät prüfen.');
}

function requireUpgrade(pkg, before) {
  if (pkg.version.localeCompare(before.version, 'en', {numeric:true}) <= 0) {
    throw Error('Kein Upgrade: gleiche oder ältere Version.');
  }
}

// Only the main push job uses this entry point. The TV still authorizes RDP.
export async function deployMain(call, pkg, log, pause, checkHead) {
  const before = await inspect(call);
  if (before.version === pkg.version) {
    log('Version ' + pkg.version + ' bereits installiert. Keine Änderungen.');
    return;
  }
  requireUpgrade(pkg, before);
  log('Automatisches Update ' + before.version + ' → ' + pkg.version);
  await update(call, before, pkg, log, pause, checkHead);
}

export async function runSession(call, ask, check, log, pause, once) {
  let seriesUsed = false;
  if (!once) log(commands);
  do {
    const command = once ?? (await ask('tv> ')).trim();
    if (command === 'quit') return;
    if (!once && (command === 'debug series' || command === 'debug seek')) {
      const seek = command === 'debug seek';
      if (seriesUsed) { log('Testserie bereits verbraucht.'); continue; }
      log(seek ? 'Doku ab Anfang · 4K-Profil · Worker · Vorlauf sichtbar und stumm · Vergleichssprung 84 → 74 s, weiter bis 1.800 s (max. 1.980 s / 1.408 MiB).' :
        'Aktuelle Doku ab Anfang · 4K-Profil · Referenz und Worker je 180 s (max. 210 s / 128 MiB je Lauf).');
      log('Ändert die Jellyfin-Abspielposition. Nur im vereinbarten rolloutfreien Zeitfenster starten.');
      if (await ask('Testserie mit START bestätigen: ') !== 'START') continue;
      seriesUsed = true;
      const before = await inspect(call);
      if (!before.active || !['0.6.7','0.6.8','0.6.9','0.6.10','0.6.11','0.6.12','0.6.13','0.6.14','0.6.15','0.6.16','0.6.17','0.6.18'].includes(before.version)) throw Error('Jellyfin TV 0.6.7 bis 0.6.18 öffnen.');
      const {runSeries} = await import('./series.mjs');
      if (await runSeries(call, before, manifestURL, ask, log, pause, {seek}) === 'quit') return;
      continue;
    }
    if (!['status','debug stream','deploy --dry-run','deploy'].includes(command)) {
      log(commands);
      continue;
    }
    const pkg = command.startsWith('deploy') ? check() : null;
    const before = await inspect(call);
    log(host + ' · Viera/Gecko 34 · Jellyfin TV ' + before.version + (before.active ? ' läuft' : ' gestoppt'));
    if (command === 'debug stream' && once && !before.active) throw Error('Jellyfin TV zuerst starten.');
    if (command === 'debug stream' && before.active) {
      if (await debugStream(call, before.apps, ask, log, pause) === 'quit') return;
    }
    if (!pkg) continue;
    log('Update ' + before.version + ' → ' + pkg.version + ' · App-ID ' + id);
    requireUpgrade(pkg, before);
    if (command === 'deploy --dry-run') {
      log('Probelauf abgeschlossen. Keine Änderungen am TV.');
      continue;
    }
    log('Die App wird neu gestartet. Laufende Wiedergabe endet; erneute Anmeldung kann nötig sein.');
    const confirmation = 'UPDATE ' + pkg.version;
    if (await ask('Zur Bestätigung „' + confirmation + '“ eingeben: ') !== confirmation) {
      const message = 'Abgebrochen. Keine Änderungen am TV.';
      if (once) throw Error(message);
      log(message);
      continue;
    }
    await update(call, before, pkg, log, pause);
  } while (!once);
}
