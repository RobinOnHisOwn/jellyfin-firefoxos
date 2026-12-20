(function () {
  'use strict';
  function byId(id) { return document.getElementById(id); }
  var video = byId('video');
  var buttons = [byId('play'), byId('skip'), byId('reset')];
  var focus = 0;
  var mse = window.MediaSource;
  var mp4 = 'video/mp4; codecs="avc1.42E01E"';

  function yes(value) { return value ? 'ja' : 'nein'; }
  function status(message) { byId('status').textContent = message; }
  function codec(name, type) {
    var supported = '?';
    try {
      if (mse && mse.isTypeSupported) supported = yes(mse.isTypeSupported(type));
      return name + ': ' + (video.canPlayType(type) || '–') + ' / ' + supported;
    } catch (e) { return name + ': Fehler'; }
  }
  function storage() {
    try {
      window.localStorage.getItem('probe');
      return true;
    } catch (e) { return false; }
  }
  byId('details').textContent = [
    navigator.userAgent,
    window.innerWidth + ' × ' + window.innerHeight + ' · DPR ' + window.devicePixelRatio,
    'XHR: ' + yes(window.XMLHttpRequest) + ' · Fetch: ' + yes(window.fetch) +
      ' · WS: ' + yes(window.WebSocket),
    'Storage lesen: ' + yes(storage()) + ' · MSE: ' + yes(mse),
    'Promise: ' + yes(window.Promise) + ' · Map: ' + yes(window.Map) +
      ' · Array.from: ' + yes(Array.from),
    'JS-Pfeilfunktion: ' + yes(window.arrowOK),
    '',
    'Format: canPlayType / MSE',
    codec('MP4 AVC', mp4),
    codec('AAC', 'audio/mp4; codecs="mp4a.40.2"'),
    codec('WebM VP9', 'video/webm; codecs="vp9"'),
    codec('MP4 HEVC', 'video/mp4; codecs="hvc1.1.6.L93.B0"'),
    codec('HLS', 'application/vnd.apple.mpegurl')
  ].join('\n');

  function probeDatabase() {
    var details = byId('details'), original = details.textContent;
    var name = 'jellyfin-probe-' + Date.now(), factory, opening;
    function result(value) { details.textContent = original + '\nIndexedDB: ' + value; }
    function failed() { result('Fehler'); }
    function cleanup(db, ok) {
      db.close();
      try {
        var removal = factory.deleteDatabase(name);
        removal.onsuccess = function () { result(ok ? 'OK (Schreiben, Lesen, Löschen)' : 'Fehler'); };
        removal.onerror = removal.onblocked = failed;
      } catch (e) { failed(); }
    }
    try {
      factory = window.indexedDB;
      if (!factory) { result('nein'); return; }
      result('prüfe …');
      opening = factory.open(name, 1);
      opening.onerror = opening.onblocked = failed;
      opening.onupgradeneeded = function () {
        opening.result.createObjectStore('probe').put('ok', 1);
      };
      opening.onsuccess = function () {
        var db = opening.result;
        try {
          var transaction = db.transaction('probe', 'readonly');
          var read = transaction.objectStore('probe').get(1);
          transaction.oncomplete = function () { cleanup(db, read.result === 'ok'); };
          transaction.onabort = function () { cleanup(db, false); };
        } catch (e) { cleanup(db, false); }
      };
    } catch (e) { failed(); }
  }
  probeDatabase();

  function mediaError() {
    status('Videofehler · Code ' + (video.error ? video.error.code : '?'));
  }
  video.addEventListener('error', mediaError);
  if (video.error) mediaError();
  video.addEventListener('playing', function () { status('Wiedergabe · Bild und Ton prüfen'); });
  video.addEventListener('pause', function () { status('Pause'); });
  video.addEventListener('ended', function () { status('Test beendet'); });

  function execute(action) {
    try {
      if (action === 0) {
        if (!video.paused) { video.pause(); return; }
        var result = video.play();
        if (result && result.then) result.then(null, mediaError);
      } else if (isFinite(video.duration)) {
        video.currentTime = action === 1 ? Math.min(video.currentTime + 2, video.duration) : 0;
      } else {
        status('Noch keine Videodaten');
      }
    } catch (e) { mediaError(); }
  }

  buttons.forEach(function (button, index) {
    button.onfocus = function () { focus = index; };
    button.onclick = function () { execute(index); };
  });
  buttons[0].focus();
  document.addEventListener('keydown', function (event) {
    var key = event.key;
    var code = event.keyCode;
    byId('key').textContent = (key || '?') + ' · ' + code;
    if (code === 37 || code === 38 || /^(Arrow)?(Left|Up)$/.test(key)) {
      focus = (focus + buttons.length - 1) % buttons.length;
    } else if (code === 39 || code === 40 || /^(Arrow)?(Right|Down)$/.test(key)) {
      focus = (focus + 1) % buttons.length;
    } else if (code === 13 || key === 'Enter' || key === 'Accept') {
      execute(focus);
    } else if (key === 'MediaPlayPause') {
      execute(0);
    } else if (key === 'MediaPlay' || key === 'MediaPause') {
      if ((key === 'MediaPlay') === video.paused) execute(0);
    } else {
      return; // Back/Exit and unknown keys belong to the TV.
    }
    event.preventDefault();
    buttons[focus].focus();
  });
}());
