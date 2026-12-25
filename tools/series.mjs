import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {checkRolloutWindow} from './github.mjs';

// Sent to Gecko 34. Keep the item identity and all Jellyfin data inside the app.
function arm(root, install, token, plan) {
  'use strict';
  var original = root.JellyfinPlayer, controls = root.TVControls;
  var page, button, title, itemId, stream, lease, deadline;
  var commandAt = 0, sought = 0, revealed = 0, delay = 0, extra = 0, base = 0, fragment = 0;
  var clock = [], updates = 0, updateTime = 0, updateAt = 0, eligible = 0;
  var phase = 'ready', bytes = 0, rejected = 0, index = 0, last = 0, acknowledgements = 0;
  if (root.jellyfinSeries || typeof original !== 'function' || typeof root.TVControls !== 'function' ||
      typeof root.Worker !== 'function' || typeof root.Blob !== 'function' ||
      (plan.seek && (!root.performance || typeof root.performance.now !== 'function'))) return false;

  function idle() {
    return !document.hidden && !document.querySelector('video') && root.JellyfinPlayer === original && root.TVControls === controls;
  }
  function startButton() {
    var p = document.getElementById('content'), q = document.getElementById('quality'), found, heading;
    if (!idle() || !p || p.parentNode !== document.getElementById('root') || p.className !== 'content detail' || !q || q.parentNode !== p ||
        q.textContent !== 'Qualität: 4K · 2160p') return null;
    for (var i = 0; i < p.children.length; i++) {
      var child = p.children[i];
      if (child.tagName === 'H1') {
        if (heading || !child.textContent) return null;
        heading = child.textContent;
      }
      if (child.tagName === 'BUTTON' && (child.textContent === 'Von vorn' ||
          (child.id === 'play' && child.textContent === 'Abspielen'))) {
        if (found || child.disabled) return null;
        found = child;
      }
    }
    if (!heading || (title && heading !== title)) return null;
    title = heading;
    return found || null;
  }
  function bind() {
    page = document.getElementById('content');
    button = startButton();
    return !!button;
  }
  if (!bind()) return false;
  var env = {
    Worker:root.Worker, Blob:root.Blob, URL:root.URL, MediaSource:root.MediaSource, performance:root.performance,
    setTimeout:function (fn, ms) { return root.setTimeout(fn, ms); },
    clearTimeout:function (id) { root.clearTimeout(id); },
    acknowledged:function () { acknowledgements++; },
    unrelated:function () { extra++; },
    source:function (origin) {
      base = Math.round(origin * 1000);
      fragment = updates = updateTime = updateAt = eligible = 0;
    },
    attempt:function (next, origin) { fragment = next + 1; base = Math.round(origin * 1000); },
    sampleClock:sampleClock,
    timeupdate:function (time, ready) {
      updates++;
      updateTime = Math.round(time * 1000);
      updateAt = root.performance.now();
      eligible = ready ? 1 : 0;
    },
    reveal:function (time) {
      revealed = Math.round(time * 1000);
      delay = Math.round(root.performance.now() - commandAt);
    },
    charge:function (n) {
      if (n > 8 * 1048576) return 'Videosegment überschreitet Pufferlimit.';
      if (bytes + n > plan.mib * 1048576) {
        rejected = n;
        return 'Gesamtbudget überschritten.';
      }
      bytes += n;
      return null;
    }
  };
  function sampleClock(v) {
    // position() holds the seek target during preroll. Read the element independently.
    try {
      clock = [Math.round(v.currentTime * 1000), v.readyState, v.paused ? 1 : 0,
        v.seeking ? 1 : 0, v.ended ? 1 : 0, updates, updateTime,
        updates ? Math.round(root.performance.now() - updateAt) : 0, eligible];
    } catch (e) {
      // The host rejects a missing sample. Never let a failed read prevent stop().
      clock = [];
    }
  }
  install(env);
  if (controls.toString() !== env.TVControls.toString()) return false;
  var candidate = env.JellyfinPlayer;
  env.JellyfinPlayer = function (client, item, startAt, video, status, finish, selection) {
    stream = candidate(client, item, startAt, video, status, finish, selection);
    return stream;
  };
  function cleanup() {
    root.clearTimeout(lease);
    root.clearTimeout(deadline);
    if (stream) stream.stop();
    delete root.jellyfinSeries;
    return !stream && idle() && !root.jellyfinSeries;
  }
  function renew(ms) {
    root.clearTimeout(lease);
    lease = root.setTimeout(cleanup, ms);
  }
  function start(run) {
    if (run !== index + 1 || phase !== 'ready' || index >= plan.runs || page !== document.getElementById('content') ||
        button !== startButton()) return false;
    phase = 'playing'; bytes = rejected = last = acknowledgements = 0;
    index++;
    renew(12000);
    deadline = root.setTimeout(cleanup, plan.wall * 1000);
    // Only the synchronous click may use our constructor. Never hook a later user action.
    root.TVControls = function (client, item, startAt, screen, node, prefs, selection, finish, remember) {
      if (stream || startAt !== 0 || prefs.height !== 2160 || prefs.rate !== 1 ||
          !item || typeof item.Id !== 'string' || !item.Id || (index === 2 && item.Id !== itemId)) {
        phase = 'refused';
        return {open:function () { finish('Teststart abgelehnt.'); }};
      }
      itemId = item.Id;
      env.reference = !plan.seek && index === 1;
      var view = env.TVControls(client, item, 0, screen, node, prefs, selection, function (error) {
        stream = null;
        root.clearTimeout(deadline);
        if (error) {
          if (/^Videosegment nicht lesbar/.test(error)) phase = 'sourcebuffer';
          else if (/^Videopuffer konnte nicht gefüllt/.test(error)) phase = 'append';
          else if (/^Fehler im Videopuffer/.test(error)) phase = 'pump';
          else if (/^H\.264\/AAC-Puffer/.test(error)) phase = 'buffer-create';
          else if (/^Videopuffer konnte nicht abgeschlossen/.test(error)) phase = 'buffer-end';
          else if (/^Worker-Transfer fehlgeschlagen\./.test(error)) phase = 'worker-failure';
          else if (/^Videosegment überschreitet Pufferlimit\./.test(error)) phase = 'limit-part';
          else if (/^Pufferfenster überschritten\./.test(error)) phase = 'limit-window';
          else if (/^Gesamtbudget überschritten\./.test(error)) phase = 'limit-total';
          else if (/^Nicht unterstützte fMP4/.test(error)) phase = 'timeline';
          else if (/^Kein Wiedergabefortschritt/.test(error)) phase = 'stalled';
          else if (/^Videofehler /.test(error)) phase = 'media';
          else phase = 'error';
        } else if (phase === 'playing') phase = 'stopped';
        finish(error);
        if (phase === 'complete' && !bind()) phase = 'refused';
      }, remember);
      // A remote action ends the experiment; never let the menu start a successor.
      view.key = function () { view.stop(); return true; };
      return view;
    };
    try { button.click(); } finally { root.TVControls = controls; }
    return !!stream;
  }
  function sample(run) {
    if (run !== index) return false;
    var v = document.querySelector('video');
    if (stream) {
      if (!v || document.hidden) return false;
      if (plan.seek) sampleClock(v);
      if (stream.ready()) {
        last = stream.position();
        if (plan.seek && v.currentTime > 1 && (v.buffered.length !== 1 ||
            v.buffered.start(0) > v.currentTime + 0.05 || v.buffered.end(0) < v.currentTime - 0.05)) {
          phase = 'range';
          stream.stop();
        }
      }
      if (stream && plan.seek && !sought && last >= 84) {
        if (last >= 87 || v.paused || v.seeking || v.buffered.length !== 1 ||
            v.buffered.start(0) > last - 10 || v.buffered.end(0) < last) return false;
        sought = Math.round(last * 1000);
        commandAt = root.performance.now();
        // Keep the 84 → 74 s preroll comparison independent of block-aligned remote keys.
        if (!stream.seek(last - 10)) return false;
      }
      if (stream && last >= plan.goal) {
        phase = 'complete';
        stream.stop();
      }
    }
    renew(stream ? 12000 : 60000);
    return JSON.stringify([phase, last, bytes, v ? v.videoWidth : 0, v ? v.videoHeight : 0, index, acknowledgements,
      sought, revealed, delay, extra, base, fragment].concat(clock, rejected));
  }
  root.jellyfinSeries = {token:token, start:start, sample:sample, cleanup:cleanup, next:function () {
    if (plan.seek || index !== 1 || phase !== 'complete' || stream || !idle()) return false;
    phase = 'ready';
    return true;
  }};
  renew(60000);
  return true;
}

// Instrument the checked snapshot only, never a file path or script supplied at the prompt.
function instrument(seek) {
  let src = readFileSync(new URL('../app/player.js', import.meta.url), 'utf8');
  function insert(anchor, guard) {
    if (src.split(anchor).length !== 2) throw Error('Player für Testserie nicht erkannt.');
    src = src.replace(anchor, guard);
  }
  insert('function createMedia() {', 'function createMedia() { root.source(origin);');
  if (seek) {
    // Capture the terminal clock before detach() resets the video between polls.
    insert('closed = true;', 'closed = true; root.sampleClock(video);');
    insert('video.ontimeupdate = function () {',
      'video.ontimeupdate = function () { root.timeupdate(video.currentTime, ready());');
  }
  insert('buffer.appendBuffer(bytes);', `
    root.attempt(next, origin);
    var refusal = root.charge(bytes.byteLength);
    if (refusal) { stop(refusal); return; }
    buffer.appendBuffer(bytes);`);
  insert('if (!appending) { pump(); return; }', 'if (!appending) { root.unrelated(); pump(); return; }');
  insert('reveal();\n        show(', 'root.reveal(origin + video.currentTime); reveal();\n        show(');
  insert('batch += size;', 'root.acknowledged(); batch += size;');
  // The bounded comparison exists only in this isolated diagnostic, never in the app.
  insert('function fitsBuffer(size) {', `function fitsBuffer(size) {
      if (root.reference) return appended + size <= 32 * MiB;`);
  insert('if (part) {', 'if (part && !root.reference) {');
  insert('if (!fitsBuffer(bytes.byteLength)) {', `if (!fitsBuffer(bytes.byteLength)) {
            if (!root.reference) { stop('Pufferfenster überschritten.'); return; }`);
  return src + '\n' + readFileSync(new URL('../app/controls.js', import.meta.url), 'utf8');
}

function readSample(result, run, plan) {
  const invalid = Error('Ungültige Testmessung.');
  if (typeof result !== 'string' || result.length > 256) throw invalid;
  let row;
  try { row = JSON.parse(result); } catch { throw invalid; }
  const worker = plan.seek || run === 2;
  if (!Array.isArray(row) || row.length !== (plan.seek ? 23 : 14) || row[5] !== run || (!worker && row[6] !== 0) ||
      (row[7] && (!plan.seek || row[7] < 84000 || row[7] > 87000)) ||
      (row[8] && (!row[7] || row[8] < row[7]-10000 || row[8] > row[7]-9000)) ||
      (row[0] === 'complete' && (row[1] < plan.goal || !row[2] || (worker && !row[6]) ||
        (plan.seek && !row[8]))) ||
      !['playing','complete','refused','stopped','limit-total','limit-part','limit-window','worker-failure','sourcebuffer','append','pump','buffer-create','buffer-end','timeline','stalled','media','range','error'].includes(row[0]) ||
      !Number.isFinite(row[1]) || row[1] < 0 || row[1] > 86400 ||
      !row.slice(2).every(n => Number.isSafeInteger(n) && n >= 0) || row[2] > plan.mib * 1048576 ||
      row[3] > 16384 || row[4] > 16384) throw invalid;
  const rejected = row.at(-1);
  if (row[0] === 'limit-total') {
    if (rejected > 8 * 1048576 || row[2] + rejected <= plan.mib * 1048576) throw invalid;
  } else if (rejected !== 0) throw invalid;
  if (plan.seek) {
    const [local,state,paused,seeking,ended,count,event,age,eligible] = row.slice(13);
    if (local > 86400000 || state > 4 || count > 10000000 || Math.max(paused,seeking,ended,eligible) > 1 ||
        event > 86400000 || age > plan.wall * 1000 || (!count && (event || age || eligible))) throw invalid;
  }
  return row;
}

function clockStatus([local,state,paused,seeking,ended,count,event,age,eligible]) {
  const update = count ? '#' + count + ' bei ' + event + ' ms vor ' + age + ' ms' +
    (eligible ? '' : ' (Player nicht bereit)') : '—';
  return `lokal ${local} ms · readyState ${state}${paused ? ' Pause' : ''}${seeking ? ' Suche' : ''}${ended ? ' Ende' : ''} · timeupdate ${update}`;
}

export async function runSeries(call, target, manifestURL, ask, log, pause, {preflight = checkRolloutWindow, seek = false} = {}) {
  const plan = seek ? {seek:true, runs:1, goal:1800, wall:1980, mib:1408} :
    {seek:false, runs:2, goal:180, wall:210, mib:128};
  const {actor} = await call(target.apps, 'getAppActor', {manifestURL});
  const consoleActor = actor?.consoleActor, memory = actor?.memoryActor;
  if ([consoleActor,memory].some(a => typeof a !== 'string' || !a || ['root',target.apps,target.memory,target.device].includes(a)) ||
      memory === consoleActor) throw Error('App-Diagnose nicht verfügbar.');
  const url = JSON.stringify(manifestURL.replace(/manifest\.webapp$/, 'client.html'));
  const token = JSON.stringify(randomUUID());
  const setup = `(${arm})(window,function(window){${instrument(seek)}\n},${token},${JSON.stringify(plan)})`;
  async function evaluate(expression) {
    const {result,exception} = await call(consoleActor,'evaluateJS',{text:`location.href===${url} && (${expression})`});
    if (exception) throw Error('TV-Test nicht ausführbar.');
    return result;
  }
  function command(name, run = '') {
    return evaluate(`window.jellyfinSeries && window.jellyfinSeries.token===${token} && window.jellyfinSeries.${name}(${run})`);
  }
  async function measure(limit) {
    const {value} = await call(memory,'residentUnique');
    if (!Number.isSafeInteger(value) || value <= 0 || value >= limit * 1048576) throw Error('Speicherschutz der Testserie.');
    return (value / 1048576).toFixed(1);
  }
  const input = new AbortController();
  let cancelled = false, armed = false, failed = false;
  const cancel = line => { cancelled = line === 'quit' ? 'quit' : 'cancel'; };
  ask('Enter bricht die Serie ab.\n',input.signal).then(cancel,cancel);
  try {
    await measure(80);
    if (cancelled) return cancelled;
    if (await evaluate(setup) !== true) throw Error('Titelseite mit festem 2160p-Profil erforderlich.');
    armed = true;
    for (let run=1; run<=plan.runs; run++) {
      const mode = seek ? 'Rücksprung' : run === 1 ? 'Referenz' : 'Worker';
      if (cancelled) return cancelled;
      await preflight();
      if (cancelled) return cancelled;
      log(mode + ' · vorher ' + await measure(80) + ' MiB privat');
      if (run === 2 && await command('next') !== true) throw Error('Voriger Lauf nicht bereinigt.');
      log(mode + ' · Messung bereit');
      if (cancelled) return cancelled;
      if (await command('start',run) !== true) throw Error('Teststart abgelehnt.');
      const begin = performance.now();
      for (let i=0; ; i++) {
        if (cancelled) return cancelled;
        if (i && i % 60 === 0) await preflight();
        if (cancelled) return cancelled;
        const row = readSample(await command('sample',run),run,plan);
        const rejected = row.pop();
        const [phase,time,bytes,width,height,,acks,from,shown,delay,extra,base,part,...clock] = row;
        const uss = await measure(208).catch(error => {
          // A separate memory RPC can fail after the TV has already reported its stop.
          log(`${mode} · ${phase} · ${time.toFixed(2)} s · ohne Speichermessung`);
          throw error;
        });
        log(`${mode} · ${phase} · +${Math.round(performance.now()-begin)} ms · ${time.toFixed(2)} s · ${width}×${height} · ${bytes} Bytes · ${acks} Worker-Quittungen · ${uss} MiB privat` +
          (seek ? ` · ab ${from} ms · Ziel ${from ? from-10000 : '—'} ms · Freigabe ${shown} ms nach ${delay} ms` +
            ` · weitere Events ${extra} · Basis ${base} ms · Teil ${part-1} · ${clockStatus(clock)}` : '') +
          (rejected ? ` · ${rejected} Bytes abgelehnt · ${plan.mib * 1048576 - bytes} Bytes übrig` : ''));
        if (phase === 'complete') break;
        if (phase !== 'playing' || i >= plan.wall * 2) throw Error('Testserie gestoppt: ' + phase);
        await pause(500);
      }
      for (let i=0; i<20; i++) {
        if (cancelled) return cancelled;
        await pause(1000);
        if (cancelled) return cancelled;
        if ([1,9,19].includes(i)) log(mode + ' · +' + (i+1) + ' s · ' + await measure(208) + ' MiB privat');
      }
    }
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    input.abort();
    if (armed) {
      const clean = await command('cleanup').catch(() => false) === true;
      if (!clean && !failed) throw Error('Bereinigung nicht bestätigt.');
      log(clean ? 'Testserie bereinigt.' : 'Bereinigung nicht bestätigt.');
    }
  }
}
