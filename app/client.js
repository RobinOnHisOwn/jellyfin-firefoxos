(function () {
  'use strict';
  var configKey = 'jellyfin.config';
  var api = null;
  var root = document.getElementById('root');
  var generation = 0;
  var activeRequest = null;
  var quickExpiry = null;
  var player = null;

  function text(id, value) { var node = document.getElementById(id); if (node) node.textContent = value; }
  function fail(error) { text('message', error && error.message ? error.message : 'Unbekannter Fehler'); }
  function save(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }
  function load(key) {
    try { return JSON.parse(window.localStorage.getItem(key) || 'null'); }
    catch (e) { return null; }
  }
  function config() { return load(configKey) || { server: '' }; }
  function ensureApi() {
    var settings = config();
    if (!api || api.base !== settings.server) api = new window.Jellyfin(settings.server, 'panasonic-tx-55exw584-firefoxos');
    return api;
  }
  function node(tag, name, label, action) {
    var result = document.createElement(tag);
    if (name) result.className = name;
    if (label !== undefined) result.textContent = label;
    if (action) result.addEventListener('click', action);
    return result;
  }
  var lastField = null;
  var editHeight = 0;
  function selectable(input, label) {
    // Native input focus opens the TV keyboard. Navigate on the wrapper instead.
    var field = node('div', 'field');
    var current = generation;
    field.tabIndex = 0;
    field.setAttribute('role', 'group');
    field.setAttribute('aria-label', label + ' – OK zum Bearbeiten');
    input.tabIndex = -1;
    field.appendChild(input);
    field.onclick = function () { input.focus(); };
    input.onfocus = function () { lastField = field; editHeight = window.innerHeight; };
    input.onblur = function () {
      if (current !== generation) return;
      window.setTimeout(function () {
        if (current === generation && (!document.activeElement || document.activeElement === document.body)) field.focus();
      }, 0);
    };
    return field;
  }
  window.addEventListener('resize', function () {
    var active = document.activeElement;
    if (!lastField || !active || active.parentNode !== lastField) return;
    // Some keyboards restore the viewport without blurring the native input.
    if (window.innerHeight > editHeight) lastField.focus();
    editHeight = window.innerHeight;
  });
  function clear(title, back) {
    generation++;
    lastField = null;
    if (quickExpiry !== null) { window.clearTimeout(quickExpiry); quickExpiry = null; }
    if (activeRequest && activeRequest.abort) activeRequest.abort();
    activeRequest = null;
    root.innerHTML = '';
    var header = node('header', 'top');
    var brand = node('strong', 'brand', 'Jellyfin');
    var titleNode = node('span', 'title', title);
    var settingsButton = node('button', 'navbutton', 'Server', settings);
    header.appendChild(brand); header.appendChild(titleNode); header.appendChild(settingsButton);
    root.appendChild(header);
    var status = node('div', 'message', ''); status.id = 'message'; root.appendChild(status);
    var content = node('main', 'content'); content.id = 'content'; root.appendChild(content);
    var footer = node('footer', 'help', 'Pfeile: Auswählen  ·  OK: Öffnen oder bearbeiten  ·  Zurück: Eingabe beenden oder zurück'); root.appendChild(footer);
    if (back) root._back = back; else root._back = home;
    settingsButton.focus();
    return content;
  }
  function settings(address) {
    var c = config(); var content = clear('Server verbinden', home);
    var current = generation;
    content.appendChild(node('p', 'loginHint', 'Nur die Serveradresse wird gespeichert. Anmeldung per Quick Connect oder Passwort.'));
    var diagnostics = node('button', 'button', 'Offline-Gerätetest');
    diagnostics.onclick = function () { window.location.href = '/index.html'; };
    var form = node('form', 'settings');
    var url = node('input'); url.id = 'server'; url.value = typeof address === 'string' ? address : c.server; url.type = 'url'; url.setAttribute('autocomplete', 'url'); url.setAttribute('aria-label', 'Jellyfin-Server-URL');
    var probe = node('button', 'button', 'Verbindung testen'); probe.type = 'button';
    var quick = node('button', 'button', 'Quick Connect'); quick.id = 'quick'; quick.type = 'button';
    quick.onclick = function () {
      var base;
      try { base = window.Jellyfin.normalize(url.value); } catch (e) { fail(e); return; }
      password.value = '';
      quickConnect(base);
    };
    var user = node('input'); user.id = 'username'; user.type = 'text'; user.setAttribute('autocomplete', 'username'); user.setAttribute('aria-label', 'Benutzername');
    var password = node('input'); password.id = 'password'; password.type = 'password'; password.setAttribute('autocomplete', 'current-password'); password.setAttribute('aria-label', 'Passwort');
    var login = node('button', 'button primary', 'Anmelden'); login.type = 'submit';
    var serverLabel = node('label', '', 'Serveradresse'); serverLabel.setAttribute('for', 'server');
    var userLabel = node('label', '', 'Benutzername'); userLabel.setAttribute('for', 'username');
    var passwordLabel = node('label', '', 'Passwort'); passwordLabel.setAttribute('for', 'password');
    url.placeholder = 'https://jellyfin.example.org';
    var serverField = selectable(url, serverLabel.textContent);
    [serverLabel, serverField, probe, quick, userLabel, selectable(user, userLabel.textContent),
      passwordLabel, selectable(password, passwordLabel.textContent), login].forEach(function (item) { form.appendChild(item); });
    content.appendChild(form);
    content.appendChild(diagnostics);
    probe.onclick = function () {
      var base;
      try { base = window.Jellyfin.normalize(url.value); }
      catch (e) { fail(e); return; }
      var test = new window.Jellyfin(base, 'panasonic-tx-55exw584-firefoxos');
      text('message', 'Prüfe Verbindung …'); activeRequest = test.publicInfo(function (error, info) {
        if (current !== generation) return;
        if (error) { fail(error); return; }
        if (!save(configKey, { server: base })) { fail(new Error('Speicher nicht verfügbar.')); return; }
        api = test; text('message', (info.ProductName || 'Jellyfin') + ' ' + (info.Version || '') + ' erreichbar.');
      });
    };
    form.onsubmit = function (event) {
      event.preventDefault(); var base;
      try { base = window.Jellyfin.normalize(url.value); } catch (e) { fail(e); return false; }
      var candidate = new window.Jellyfin(base, 'panasonic-tx-55exw584-firefoxos');
      text('message', 'Anmeldung …'); activeRequest = candidate.login(user.value, password.value, function (error) {
        password.value = '';
        if (current !== generation) return;
        if (error) { fail(error); return; }
        signedIn(candidate);
      }); return false;
    };
    serverField.focus();
  }
  function signedIn(candidate) {
    if (!save(configKey, { server: candidate.base })) {
      candidate.token = ''; candidate.user = null;
      fail(new Error('Serveradresse kann nicht gespeichert werden.')); return;
    }
    api = candidate;
    home();
  }
  function quickConnect(base) {
    function back() { settings(base); }
    var content = clear('Quick Connect', back);
    var current = generation;
    var client = new window.Jellyfin(base, 'panasonic-tx-55exw584-firefoxos');
    var cancel = node('button', 'button', 'Abbrechen'); cancel.onclick = back;
    var panel = node('div', 'pairing'); content.appendChild(panel);
    content.appendChild(cancel); cancel.focus();
    text('message', 'Code wird angefordert …');
    activeRequest = client.startQuickConnect(function (error, ticket) {
      if (current !== generation) return;
      if (error) { back(); fail(error); return; }
      text('message', base);
      panel.appendChild(node('p', '', 'Öffne auf einem angemeldeten Gerät dein Jellyfin-Profil → Quick Connect. Gib diesen Code dort ein und bestätige ihn.'));
      var code = node('strong', 'code', ticket.Code); code.id = 'quickCode'; panel.appendChild(code);
      var approved = node('button', 'button primary', 'Ich habe den Code bestätigt');
      approved.id = 'approved'; panel.appendChild(approved); approved.focus();
      quickExpiry = window.setTimeout(function () {
        if (current !== generation) return;
        back(); text('message', 'Code abgelaufen. Bitte Quick Connect erneut öffnen.');
      }, 600000);
      var busy = false;
      approved.onclick = function () {
        if (busy || current !== generation) return;
        busy = true;
        text('message', 'Freigabe wird geprüft …');
        activeRequest = client.finishQuickConnect(ticket.Secret, function (err) {
          if (current !== generation) return;
          busy = false;
          if (err && err.status === 404) {
            text('message', 'Noch nicht freigegeben oder Code abgelaufen. Bitte prüfen und erneut bestätigen.'); return;
          }
          if (err) { fail(err); return; }
          signedIn(client);
        });
      };
    });
  }
  function authenticated(callback) {
    var client;
    try { client = ensureApi(); } catch (e) { fail(e); return; }
    if (!client.token || !client.user) { settings(); return; }
    var current = generation; callback(client, current);
  }
  function image(item, width) {
    if (!api || !item || !item.Id || !item.ImageTags || !item.ImageTags.Primary) return '';
    return api.base + '/Items/' + encodeURIComponent(item.Id) + '/Images/Primary?maxWidth=' + width +
      '&tag=' + encodeURIComponent(item.ImageTags.Primary);
  }
  function card(item, label, action) {
    var button = node('button', 'card'); button.type = 'button';
    var source = image(item, 400);
    if (source) {
      var poster = node('img'); poster.src = source; poster.alt = '';
      poster.onerror = function () { this.style.display = 'none'; }; button.appendChild(poster);
    }
    button.appendChild(node('strong', 'cardtitle', item.Name || 'Ohne Titel'));
    button.appendChild(node('span', 'cardmeta', label || item.ProductionYear || item.Type || ''));
    button.onclick = function () { action(item); };
    return button;
  }
  function rows(container, title, items, label, action) {
    if (!items || !items.length) return;
    container.appendChild(node('h2', '', title));
    var row = node('section', 'row');
    items.forEach(function (item) { row.appendChild(card(item, label, action)); });
    container.appendChild(row);
  }
  function fetchItems(client, current, path, values, callback) {
    return client.get(path, values, function (error, result) {
      if (current !== generation) return;
      if (error) { fail(error); return; }
      callback(result && result.Items || []);
    });
  }
  function home() {
    authenticated(function (client, current) {
      var content = clear('Start · ' + (client.user.Name || ''), settings);
      current = generation;
      text('message', 'Bibliotheken werden geladen …');
      activeRequest = client.get('/UserViews', { userId: client.user.Id }, function (error, data) {
        if (current !== generation) return;
        if (error) { fail(error); return; }
        var views = data && data.Items || [];
        text('message', views.length ? 'Bibliotheken · ' + views.length : 'Noch keine Bibliotheken');
        rows(content, 'Bibliotheken', views, 'Öffnen', function (view) { browse(view); });
      });
      fetchItems(client, current, '/UserItems/Resume', { userId: client.user.Id, limit: 12, fields: 'PrimaryImageAspectRatio,Overview' }, function (items) {
        rows(content, 'Weiterschauen', items, 'Weiter', detail);
      });
      fetchItems(client, current, '/Users/' + encodeURIComponent(client.user.Id) + '/Items', { limit: 12, recursive: true, includeItemTypes: 'Movie,Series', sortBy: 'DateCreated', sortOrder: 'Descending', fields: 'PrimaryImageAspectRatio,Overview' }, function (items) {
        rows(content, 'Zuletzt hinzugefügt', items, '', detail);
      });
      var search = node('button', 'button', 'Suche'); search.onclick = function () { searchView(); }; content.appendChild(search);
      var logout = node('button', 'button', 'Benutzer wechseln');
      logout.onclick = function () { client.logout(function () {}); settings(); };
      content.appendChild(logout);
    });
  }
  function browse(view) {
    authenticated(function (client, current) {
      var content = clear(view.Name, home);
      current = generation;
      var types = view.CollectionType === 'tvshows' ? 'Series' : view.CollectionType === 'movies' ? 'Movie' : 'Movie,Series';
      text('message', 'Inhalte werden geladen …');
      activeRequest = fetchItems(client, current, '/Users/' + encodeURIComponent(client.user.Id) + '/Items', { parentId: view.Id, recursive: true, includeItemTypes: types, sortBy: 'SortName', sortOrder: 'Ascending', limit: 100, fields: 'PrimaryImageAspectRatio,Overview' }, function (items) {
        text('message', items.length ? items.length + ' Titel' : 'Keine Titel');
        rows(content, view.Name, items, '', detail);
      });
    });
  }
  function detail(item) {
    authenticated(function (client, current) {
      var content = clear(item.Name, home);
      current = generation;
      var body = item.Overview ? item.Overview.replace(/<[^>]*>/g, ' ') : '';
      content.appendChild(node('p', 'overview', body));
      content.appendChild(node('p', 'cardmeta', [item.ProductionYear, item.CommunityRating ? '★ ' + item.CommunityRating : '', item.RunTimeTicks ? Math.round(item.RunTimeTicks / 600000000) + ' min' : ''].filter(Boolean).join(' · ')));
      var imageUrl = image(item, 1000);
      if (imageUrl) content.style.backgroundImage = 'linear-gradient(90deg,#0b1020 15%,rgba(11,16,32,.65)),url("' + imageUrl.replace(/"/g, '') + '")';
      if (item.Type === 'Series') {
        activeRequest = fetchItems(client, current, '/Shows/' + encodeURIComponent(item.Id) + '/Seasons', { userId: client.user.Id }, function (seasons) {
          rows(content, 'Staffeln', seasons, '', episodes);
        });
      } else if (item.Type === 'Season') episodes(item);
      else if (item.Type === 'Movie' || item.Type === 'Episode') {
        var resume = item.UserData && item.UserData.PlaybackPositionTicks / 10000000;
        var start = resume > 0 && isFinite(resume) ? resume : 0;
        var play = node('button', 'button primary', start ? 'Fortsetzen' : 'Abspielen');
        play.id = 'play';
        play.onclick = function () { launch(client, item, start); };
        content.appendChild(play);
        if (start) {
          var restart = node('button', 'button', 'Von vorn');
          restart.onclick = function () { launch(client, item, 0); };
          content.appendChild(restart);
        }
        play.focus();
      }
    });
  }
  function launch(client, item, start) {
    if (player) return;
    generation++;
    root.innerHTML = '';
    var screen = node('div', 'player');
    var video = node('video');
    var controls = node('div', 'controls');
    var status = node('strong');
    controls.appendChild(status);
    controls.appendChild(node('span', '', 'OK: Pause / Weiter  ·  ← / →: 10 s  ·  Zurück: Beenden'));
    screen.appendChild(video); screen.appendChild(controls); root.appendChild(screen);
    screen.tabIndex = -1; screen.focus();
    player = window.JellyfinPlayer(client, item, start, video, status, function (error) {
      player = null;
      detail(item);
      if (error) text('message', error);
    });
    player.open();
  }
  window.addEventListener('pagehide', function () { if (player) player.stop(); });
  function episodes(season) {
    authenticated(function (client, current) {
      var content = document.getElementById('content');
      fetchItems(client, current, '/Shows/' + encodeURIComponent(season.SeriesId) + '/Episodes', { userId: client.user.Id, seasonId: season.Id, fields: 'PrimaryImageAspectRatio,Overview' }, function (items) {
        rows(content, 'Episoden · ' + season.Name, items, '', detail);
      });
    });
  }
  function searchView() {
    authenticated(function (client) {
      var content = clear('Suche', home);
      var current = generation;
      var field = node('input'); field.type = 'search'; field.setAttribute('aria-label', 'Filme und Serien suchen');
      field.placeholder = 'Filme und Serien suchen';
      var searchField = selectable(field, field.placeholder); content.appendChild(searchField);
      var results = node('div', 'results'); content.appendChild(results);
      var timer = null;
      field.addEventListener('input', function () {
        window.clearTimeout(timer); timer = window.setTimeout(function () {
          var value = field.value.replace(/[\\%]/g, '');
          if (value.length < 2) { results.innerHTML = ''; return; }
          activeRequest = client.get('/Users/' + encodeURIComponent(client.user.Id) + '/Items', { searchTerm: value, recursive: true, includeItemTypes: 'Movie,Series,Episode', limit: 50, fields: 'PrimaryImageAspectRatio,Overview' }, function (error, data) {
            if (error) { fail(error); return; }
            results.innerHTML = '';
            (data.Items || []).forEach(function (item) { results.appendChild(card(item, '', detail)); });
          });
        }, 350);
      }); searchField.focus();
    });
  }
  function moveFocus(direction) {
    var controls = root.querySelectorAll('button,.field');
    var active = document.activeElement;
    if (!active || active === document.body) active = lastField;
    var origin = active && active.getBoundingClientRect();
    var horizontal = direction === 37 || direction === 39;
    var forward = direction === 39 || direction === 40;
    var best = null; var bestScore = Infinity; var first = null; var found = false;
    for (var i = 0; i < controls.length; i++) {
      var candidate = controls[i];
      var box = candidate.getBoundingClientRect();
      if (candidate.disabled || !box.width || !box.height) continue;
      if (!first) first = candidate;
      if (candidate === active) { found = true; continue; }
      if (!origin) continue;
      var dx = (box.left + box.right - origin.left - origin.right) / 2;
      var dy = (box.top + box.bottom - origin.top - origin.bottom) / 2;
      var along = horizontal ? dx : dy;
      var across = horizontal ? dy : dx;
      if ((forward ? along : -along) <= 1) continue;
      var score = along * along + 4 * across * across;
      if (score < bestScore) { best = candidate; bestScore = score; }
    }
    if (!found) best = first;
    if (best) best.focus();
  }
  var directions = ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'];
  document.addEventListener('keydown', function (event) {
    var key = event.key; var code = event.keyCode;
    if (player) {
      if (player.key(code, key)) event.preventDefault();
      return;
    }
    var active = document.activeElement;
    var ok = key === 'Enter' || code === 13;
    var back = key === 'Escape' || key === 'BrowserBack' || code === 27 || code === 461;
    if (active && active.tagName === 'INPUT') {
      if ((ok || back) && !event.isComposing && code !== 229) {
        event.preventDefault(); active.parentNode.focus();
      }
      return;
    }
    if (back || key === 'Backspace' || code === 8) {
      event.preventDefault(); if (root._back) root._back(); return;
    }
    if ((key === 'MediaPlayPause' || code === 179) && document.getElementById('play')) {
      event.preventDefault(); document.getElementById('play').click(); return;
    }
    if (ok && active && (active.tagName === 'BUTTON' || active.className === 'field')) {
      event.preventDefault(); active.click(); return;
    }
    var direction = directions.indexOf(key);
    if (direction !== -1) code = direction + 37;
    if (code >= 37 && code <= 40) {
      event.preventDefault(); moveFocus(code);
    }
  });
  window.JellyfinClient = { showSettings: settings, showHome: home };
  settings();
}());
