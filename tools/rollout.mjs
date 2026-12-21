export const host = '192.168.178.63';
const id = '378b2631-dae7-4da9-95a8-1395ba2c4b8e';
const manifestURL = 'app://' + id + '/manifest.webapp';

export function validateManifest(manifest) {
  if (manifest?.name !== 'Jellyfin für Panasonic TV' || manifest.type !== 'web' ||
      manifest.launch_path !== '/client.html' || 'origin' in manifest || 'permissions' in manifest ||
      typeof manifest.version !== 'string' || !/^(?:0|[1-9]\d{0,7})(?:\.(?:0|[1-9]\d{0,7})){2}$/.test(manifest.version)) {
    throw Error('Unerwartetes App-Manifest, Berechtigungen oder Versionsformat.');
  }
  return manifest.version;
}

export const commands = 'status  |  deploy --dry-run  |  deploy  |  help  |  quit';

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
  return {apps, version:await installed(call, apps), active:await running(call, apps)};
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

// Only the dedicated LAN runner uses this entry point. The TV still authorizes RDP.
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

export async function runSession(call, ask, check, log, pause) {
  log(commands);
  while (true) {
    const command = (await ask('tv> ')).trim();
    if (command === 'quit') return;
    if (!['status','deploy --dry-run','deploy'].includes(command)) {
      log(commands);
      continue;
    }
    const pkg = command === 'status' ? null : check();
    const before = await inspect(call);
    log(host + ' · Viera/Gecko 34 · Jellyfin TV ' + before.version + (before.active ? ' läuft' : ' gestoppt'));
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
      log('Abgebrochen. Keine Änderungen am TV.');
      continue;
    }
    await update(call, before, pkg, log, pause);
  }
}
