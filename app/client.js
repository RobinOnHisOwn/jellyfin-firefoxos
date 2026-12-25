(function () {
  'use strict';
  var configKey = 'jellyfin.config';
  var api = null;
  var root = document.getElementById('root');
  var generation = 0;
  var activeRequest = null;
  var quickExpiry = null;
  var player = null;
  var playback;
  var images = [];
  var searchTimer;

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
  function config() {
    var c = load(configKey);
    return c && typeof c.server === 'string' ? c : { server: '' };
  }
  function forget(server) {
    if (save(configKey, { server: server })) return true;
    try { window.localStorage.removeItem(configKey); return true; }
    catch (e) { return false; }
  }
  function useSession(candidate) {
    api = candidate;
    var saved = load('jellyfin.playback');
    if (!saved || saved.server !== api.base || saved.userId !== api.user.Id) saved = {};
    playback = {
      height: window.TVQualities.some(function (q) { return q.value === saved.height; }) ? saved.height : 'auto',
      rate: [0.5, 0.75, 1, 1.25, 1.5, 2].indexOf(saved.rate) >= 0 ? saved.rate : 1,
      zoom: [1.25, 1.5].indexOf(saved.zoom) >= 0 ? saved.zoom : 1,
      after: saved.after === 'Wiederholen' ? 'Wiederholen' : 'Stopp',
      // Older versions saved the global Stopp default even on quality-only changes.
      afterEpisode: ['Stopp', 'Wiederholen'].indexOf(saved.afterEpisode) >= 0 ? saved.afterEpisode : 'Nächste Folge',
      muted: false
    };
    home();
  }
  function rememberPlayback() {
    return save('jellyfin.playback', {
      server: api.base, userId: api.user.Id, height: playback.height,
      rate: playback.rate, zoom: playback.zoom, after: playback.after, afterEpisode: playback.afterEpisode
    });
  }
  function restore() {
    var c = config();
    if (c.token === undefined) { settings(); return; }
    var candidate;
    try {
      candidate = new window.Jellyfin(c.server, 'panasonic-tx-55exw584-firefoxos');
      if (!/^https:\/\//i.test(candidate.base) || candidate.base !== c.server ||
          typeof c.token !== 'string' || !/^[a-z0-9._~-]{1,4096}$/i.test(c.token)) throw new Error();
    } catch (e) {
      var removed = forget(c.server);
      settings();
      text('message', removed ? 'Gespeicherte Anmeldung ungültig. Bitte neu anmelden.' : 'Gespeicherte Anmeldung ungültig; Speicher kann nicht gelöscht werden.');
      return;
    }
    var content = clear('Anmeldung prüfen', settings);
    content.className = 'content connection';
    var current = generation;
    var retry = node('button', 'button', 'Erneut versuchen', restore);
    retry.disabled = true;
    content.appendChild(retry);
    content.appendChild(node('button', 'button', 'Abmelden', signOut));
    content.appendChild(node('button', 'button', 'Andere Anmeldung', settings));
    text('message', 'Gespeicherte Anmeldung wird geprüft …');
    activeRequest = candidate.restore(c.token, function (error) {
      if (current !== generation) return;
      if (!error) { useSession(candidate); return; }
      if (error.status === 401 || error.status === 403) {
        var cleared = forget(c.server);
        settings();
        text('message', cleared ? 'Anmeldung abgelaufen oder widerrufen. Bitte neu anmelden.' : 'Anmeldung ungültig; Speicher kann nicht gelöscht werden.');
        return;
      }
      // A network/proxy failure is not proof that the token has been revoked.
      retry.disabled = false;
      fail(error);
      retry.focus();
    });
  }
  function signOut() {
    var c = config(), client = api;
    if ((!client || !client.token) && typeof c.token === 'string') {
      try {
        client = new window.Jellyfin(c.server, 'panasonic-tx-55exw584-firefoxos');
        client.token = c.token;
      } catch (e) { client = null; }
    }
    var removed = forget(c.server);
    api = null;
    settings();
    var current = generation;
    if (!removed) text('message', 'Lokale Anmeldung konnte nicht aus dem Speicher gelöscht werden.');
    if (client && client.token) client.logout(function (error) {
      if (current !== generation || !removed) return;
      if (error) text('message', 'Lokal abgemeldet. Serverabmeldung nicht bestätigt.');
    });
  }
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
  function clear(title, back, isHome) {
    generation++;
    clearImages();
    window.clearTimeout(searchTimer);
    lastField = null;
    if (quickExpiry !== null) { window.clearTimeout(quickExpiry); quickExpiry = null; }
    if (activeRequest && activeRequest.abort) activeRequest.abort();
    activeRequest = null;
    root.innerHTML = '';
    var header = node('header', 'top');
    var brand = node('strong', 'brand', 'Jellyfin');
    var titleNode = node('span', 'title', title);
    var nav = node('nav', 'navigation');
    var settingsButton = node('button', 'navbutton', 'Server', settings);
    if (isHome) {
      header.className += ' home';
      nav.appendChild(node('button', 'navbutton', 'Suche', function () { catalogue(); }));
    }
    nav.appendChild(settingsButton);
    if (isHome) nav.appendChild(node('button', 'navbutton', 'Abmelden', signOut));
    header.appendChild(brand); header.appendChild(titleNode); header.appendChild(nav);
    root.appendChild(header);
    var status = node('div', 'message', ''); status.id = 'message'; root.appendChild(status);
    var content = node('main', 'content'); content.id = 'content'; root.appendChild(content);
    var footer = node('footer', 'help', 'Pfeile: Auswählen  ·  OK: Öffnen oder bearbeiten  ·  Zurück: Eingabe beenden oder zurück'); root.appendChild(footer);
    if (back) root._back = back; else root._back = home;
    nav.children[0].focus();
    return content;
  }
  function settings(address) {
    var c = config(); var content = clear('Server verbinden', home);
    var current = generation;
    content.className = 'content connection';
    content.appendChild(node('p', 'loginHint', 'Angemeldet bleiben: Der Token wird unverschlüsselt auf diesem TV gespeichert, nie das Passwort. Abmelden löscht ihn.'));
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
      if (activeRequest) activeRequest.abort();
      text('message', 'Prüfe Verbindung …'); activeRequest = test.publicInfo(function (error, info) {
        if (current !== generation) return;
        if (error) { fail(error); return; }
        var same = config().server === base;
        if (!same && !forget(base)) { fail(new Error('Serverwechsel nicht gespeichert; Speicher nicht verfügbar.')); return; }
        if (!same || !api) api = test;
        text('message', (info.ProductName || 'Jellyfin') + ' ' + (info.Version || '') + ' erreichbar.');
      });
    };
    form.onsubmit = function (event) {
      event.preventDefault(); var base;
      try { base = window.Jellyfin.normalize(url.value); } catch (e) { fail(e); return false; }
      var candidate = new window.Jellyfin(base, 'panasonic-tx-55exw584-firefoxos');
      var username = user.value, secret = password.value;
      password.value = '';
      if (activeRequest) activeRequest.abort();
      text('message', 'Anmeldung …'); activeRequest = candidate.login(username, secret, function (error) {
        if (current !== generation) return;
        if (error) { fail(error); return; }
        signedIn(candidate);
      }); return false;
    };
    serverField.focus();
  }
  function signedIn(candidate) {
    if (!save(configKey, { server: candidate.base, token: candidate.token })) {
      candidate.logout(function () {});
      fail(new Error('Anmeldung kann nicht gespeichert werden. Speicher prüfen und erneut anmelden.'));
      return;
    }
    useSession(candidate);
  }
  function quickConnect(base) {
    function back() { settings(base); }
    var content = clear('Quick Connect', back);
    content.className = 'content connection';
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
  function clearImages() {
    images.forEach(function (image) {
      image.closed = true;
      if (image.xhr) image.xhr.abort();
      if (image.url) window.URL.revokeObjectURL(image.url);
    });
    images = [];
  }
  function image(item, width, show, landscape) {
    var backdrop = landscape && item.BackdropImageTags && item.BackdropImageTags[0];
    var tag = backdrop || (item.ImageTags && item.ImageTags.Primary);
    if (!tag || !/^[a-z0-9_-]+$/i.test(item.Id || '') || !window.URL || !window.URL.createObjectURL) return;
    var image = {};
    images.push(image);
    image.xhr = api.request('GET', '/Items/' + item.Id + '/Images/' + (backdrop ? 'Backdrop/0' : 'Primary'),
      { maxWidth: width, maxHeight: width * 1.5, tag: tag }, null, function (error, blob) {
        image.xhr = null;
        if (image.closed || error || !blob || !blob.size || !/^image\/(jpeg|png|webp|gif)$/i.test(blob.type)) return;
        try { image.url = window.URL.createObjectURL(blob); }
        catch (e) { return; }
        show(image.url, backdrop);
      }, false, 'blob');
  }
  function card(item, layout, action) {
    var button = node('button', 'card'); button.type = 'button';
    var title = item.Name || 'Ohne Titel';
    var library = layout === 'library';
    var wide = library || layout === 'resume' || item.Type === 'Episode';
    var art = node('span', wide ? 'art wide' : 'art');
    if (!library || item.ImageTags && item.ImageTags.Primary) button.appendChild(art);
    image(item, wide ? 640 : 400, function (url, backdrop) {
      // Jellyfin can draw the name into library art. Never crop it or put text over it.
      if (library || wide && !backdrop && item.PrimaryImageAspectRatio < 1) art.style.backgroundSize = 'contain';
      art.style.backgroundImage = 'url("' + url + '")';
    }, wide && !library);
    if (!library) {
      var data = item.UserData || {};
      var percent = data.PlayedPercentage || data.PlaybackPositionTicks / item.RunTimeTicks * 100;
      if (data.Played) art.appendChild(node('span', 'watched', '✓'));
      else if (isFinite(percent) && percent > 0) {
        var progress = node('progress');
        progress.setAttribute('aria-label', 'Fortschritt');
        progress.max = 100; progress.value = Math.min(100, percent);
        art.appendChild(progress);
      }
    }
    button.appendChild(node('strong', 'cardtitle', title));
    if (!library) button.appendChild(node('span', 'cardmeta', item.SeriesName || item.ProductionYear || ''));
    button.onclick = function () { action(item); };
    return button;
  }
  function rows(container, title, items, layout, action) {
    if (!items || !items.length) return;
    container.appendChild(node('h2', '', title));
    var row = node('section', 'row');
    items.forEach(function (item) { row.appendChild(card(item, layout, action)); });
    container.appendChild(row);
    return row.children[0];
  }
  function fetchItems(client, current, path, values, callback) {
    return client.get(path, values, function (error, result) {
      if (current !== generation) return;
      if (error) { fail(error); return; }
      callback(result && Array.isArray(result.Items) ? result.Items : []);
    });
  }
  function home() {
    authenticated(function (client, current) {
      var content = clear(client.user.Name || '', settings, true);
      var initial = document.activeElement;
      // Preserve rail order even when the requests finish out of order.
      var libraries = node('div', 'libraries'), resume = node('div', 'resume'), latest = node('div', 'latest');
      content.appendChild(libraries); content.appendChild(resume); content.appendChild(latest);
      current = generation;
      text('message', 'Bibliotheken werden geladen …');
      activeRequest = client.get('/UserViews', { userId: client.user.Id }, function (error, data) {
        if (current !== generation) return;
        if (error) { fail(error); return; }
        var views = data && data.Items || [];
        text('message', views.length ? '' : 'Noch keine Bibliotheken');
        var first = rows(libraries, 'Bibliotheken', views, 'library', function (view) { catalogue(view); });
        if (first && document.activeElement === initial) first.focus();
      });
      fetchItems(client, current, '/UserItems/Resume', { userId: client.user.Id, limit: 12, fields: 'PrimaryImageAspectRatio,Overview,MediaStreams' }, function (items) {
        rows(resume, 'Weiterschauen', items, 'resume', detail);
      });
      fetchItems(client, current, '/Items', { userId: client.user.Id, limit: 12, recursive: true, includeItemTypes: 'Movie,Series', sortBy: 'DateCreated', sortOrder: 'Descending', fields: 'PrimaryImageAspectRatio,Overview,MediaStreams' }, function (items) {
        rows(latest, 'Zuletzt hinzugefügt', items, '', detail);
      });
    });
  }
  function catalogue(view, offset, selected, query) {
    var client = api, field, searchField;
    var content = clear(view ? view.Name : 'Suche', home);
    if (!view) {
      field = node('input'); field.type = 'search'; field.setAttribute('aria-label', 'Filme und Serien suchen');
      field.placeholder = 'Filme und Serien suchen';
      field.value = query || '';
      searchField = selectable(field, field.placeholder); content.appendChild(searchField);
    }
    var current = generation, sequence = 0, limit = 24;
    var results = node('section', 'results');
    content.appendChild(results);
    function page(offset, focusId) {
      var request = ++sequence;
      if (activeRequest) activeRequest.abort();
      var params = { userId: client.user.Id, recursive: true, fields: 'PrimaryImageAspectRatio,Overview,MediaStreams',
        startIndex: offset, limit: limit, enableTotalRecordCount: true };
      if (field) {
        params.searchTerm = field.value.replace(/[\\%]/g, '');
        params.includeItemTypes = 'Movie,Series,Episode';
        if (params.searchTerm.length < 2) return;
      } else {
        params.parentId = view.Id;
        params.includeItemTypes = view.CollectionType === 'tvshows' ? 'Series' : view.CollectionType === 'movies' ? 'Movie' : 'Movie,Series';
        params.sortBy = 'SortName'; params.sortOrder = 'Ascending';
      }
      text('message', 'Inhalte werden geladen …');
      activeRequest = client.get('/Items', params, function (error, data) {
        if (current !== generation || request !== sequence) return;
        if (error) { fail(error); return; }
        if (!data || !Array.isArray(data.Items)) { text('message', 'Keine gültige Titelliste.'); return; }
        clearImages();
        results.innerHTML = '';
        results.scrollLeft = 0;
        var items = data.Items, end = offset + items.length, total = data.TotalRecordCount;
        var known = typeof total === 'number' && total >= end;
        text('message', items.length ? (offset + 1) + '–' + end + (known ? ' von ' + total : '') : 'Keine Titel');
        var previous, first;
        if (offset > 0) {
          previous = node('button', 'button', 'Vorherige Seite', function () { page(Math.max(0, offset - limit)); });
          results.appendChild(previous);
        }
        items.forEach(function (item) {
          var entry = card(item, '', function () {
            detail(item, function () { catalogue(view, offset, item.Id, params.searchTerm); });
          });
          results.appendChild(entry);
          if (!first || item.Id === focusId) first = entry;
        });
        if (items.length && (known ? end < total : items.length === limit)) {
          results.appendChild(node('button', 'button', 'Nächste Seite', function () { page(end); }));
        }
        if ((!field || document.activeElement !== field && document.activeElement !== field.parentNode) && (first || previous)) {
          (first || previous).focus();
        }
      });
    }
    if (view || query) page(offset || 0, selected);
    if (!field) return;
    if (!query) searchField.focus();
    field.addEventListener('input', function () {
      sequence++;
      window.clearTimeout(searchTimer);
      if (activeRequest) activeRequest.abort();
      clearImages();
      results.innerHTML = '';
      text('message', '');
      searchTimer = window.setTimeout(function () { if (current === generation) page(0); }, 350);
    });
  }
  function resumeSeconds(item) {
    var position = item.UserData && item.UserData.PlaybackPositionTicks / 10000000;
    return position > 0 && isFinite(position) ? position : 0;
  }
  function playableEpisode(episode, seriesId) {
    return episode && episode.Type === 'Episode' && episode.SeriesId === seriesId &&
      !episode.IsMissing && episode.LocationType !== 'Virtual' &&
      typeof episode.Id === 'string' && /^[a-z0-9_-]+$/i.test(episode.Id);
  }
  function showEpisodes(client, current, content, parent, back) {
    var initial = document.activeElement;
    var button = node('button', 'button primary');
    button.style.display = 'none';
    content.appendChild(button);
    function openChild(child) {
      detail(child, function () { detail(parent, back); });
    }
    function offer(episode, label, start) {
      if (typeof episode.ParentIndexNumber === 'number') label += ' · S' + episode.ParentIndexNumber;
      if (typeof episode.IndexNumber === 'number') label += ' E' + episode.IndexNumber;
      button.textContent = label + (episode.Name ? ' · ' + episode.Name : '');
      button.id = 'play';
      button.onclick = function () { launch(client, episode, start, null, parent); };
      button.style.display = '';
      if (document.activeElement === initial) button.focus();
    }
    if (parent.Type === 'Season') {
      activeRequest = fetchItems(client, current, '/Shows/' + encodeURIComponent(parent.SeriesId) + '/Episodes', {
        userId: client.user.Id, seasonId: parent.Id, enableUserData: true,
        fields: 'PrimaryImageAspectRatio,Overview,MediaStreams'
      }, function (items) {
        var list = items.filter(function (episode) {
          return playableEpisode(episode, parent.SeriesId) && (!episode.SeasonId || episode.SeasonId === parent.Id);
        });
        if (!list.length) { text('message', 'Keine abspielbaren Folgen in dieser Staffel.'); return; }
        var next, partial;
        list.forEach(function (episode) {
          if (episode.UserData && episode.UserData.Played) return;
          if (!next) next = episode;
          if (!partial && resumeSeconds(episode)) partial = episode;
        });
        if (partial) offer(partial, 'Weiterschauen', resumeSeconds(partial));
        else if (next) offer(next, next === list[0] ? 'Abspielen' : 'Weiterschauen', 0);
        else offer(list[0], 'Erneut abspielen', 0);
        rows(content, 'Episoden', list, '', openChild);
      });
      return;
    }
    function offerSeries(episode, label) {
      if (current === generation && playableEpisode(episode, parent.Id)) offer(episode, label, resumeSeconds(episode));
    }
    client.get('/Shows/NextUp', {
      seriesId: parent.Id, userId: client.user.Id, limit: 1, enableResumable: true,
      enableUserData: true, fields: 'MediaStreams'
    }, function (error, data) {
      if (current !== generation || error || !data || !Array.isArray(data.Items)) return;
      if (data.Items.length) { offerSeries(data.Items[0], 'Weiterschauen'); return; }
      client.get('/Shows/' + encodeURIComponent(parent.Id) + '/Episodes', {
        userId: client.user.Id, limit: 1, isMissing: false, enableUserData: true, fields: 'MediaStreams'
      }, function (err, result) {
        if (!err && result && Array.isArray(result.Items)) offerSeries(result.Items[0], 'Abspielen');
      });
    });
    activeRequest = fetchItems(client, current, '/Shows/' + encodeURIComponent(parent.Id) + '/Seasons', { userId: client.user.Id }, function (seasons) {
      rows(content, 'Staffeln', seasons, '', openChild);
    });
  }
  function detail(item, back) {
    authenticated(function (client, current) {
      var content = clear(item.SeriesName || 'Details', back || home);
      content.className = 'content detail';
      current = generation;
      var body = item.Overview ? item.Overview.replace(/<[^>]*>/g, ' ') : '';
      content.appendChild(node('h1', '', item.Name || 'Ohne Titel'));
      content.appendChild(node('p', 'cardmeta', [item.ProductionYear, item.CommunityRating ? '★ ' + item.CommunityRating : '', item.RunTimeTicks ? Math.round(item.RunTimeTicks / 600000000) + ' min' : ''].filter(Boolean).join(' · ')));
      if (body) content.appendChild(node('p', 'overview', body));
      image(item, 1600, function (url) {
        content.style.backgroundImage = 'linear-gradient(90deg,#101014 5%,rgba(16,16,20,.84) 52%,rgba(16,16,20,.3)),url("' + url + '")';
      }, true);
      if (item.Type === 'Series' || item.Type === 'Season') {
        showEpisodes(client, current, content, item, back);
      } else if (item.Type === 'Movie' || item.Type === 'Episode') {
        var start = resumeSeconds(item);
        var play = node('button', 'button primary', start ? 'Fortsetzen' : 'Abspielen');
        play.id = 'play';
        play.onclick = function () { launch(client, item, start); };
        content.appendChild(play);
        if (start) {
          var restart = node('button', 'button', 'Von vorn');
          restart.onclick = function () { launch(client, item, 0); };
          content.appendChild(restart);
        }
        var choices = window.TVQualitiesFor(item), index = 0;
        choices.forEach(function (q, i) { if (q.value === playback.height) index = i; });
        var quality = node('button', 'button', 'Qualität: ' + choices[index].label);
        quality.id = 'quality';
        quality.disabled = choices.length === 1;
        quality.onclick = function () {
          index = (index + 1) % choices.length;
          playback.height = choices[index].value;
          quality.textContent = 'Qualität: ' + choices[index].label;
          if (!rememberPlayback()) text('message', 'Einstellung gilt nur bis zum Neustart.');
        };
        content.appendChild(quality);
        play.focus();
      }
    });
  }
  function launch(client, item, start, selection, returnItem) {
    if (player) return;
    generation++;
    clearImages();
    root.innerHTML = '';
    var screen = node('div', 'player');
    root.appendChild(screen);
    selection = selection || {};
    player = window.TVControls(client, item, start, screen, node, playback, selection, function (error, transition) {
      player = null;
      if (!error && transition) {
        launch(client, transition.item, transition.start, transition.selection, returnItem);
        return;
      }
      detail(returnItem || item, root._back);
      if (error) text('message', error);
    }, rememberPlayback);
    player.open();
  }
  window.addEventListener('pagehide', function () { if (player) player.stop(); });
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
      // Wrapped captions change centers, not the row a control belongs to.
      if (active.parentNode && /^(row|results|navigation)$/.test(active.parentNode.className)) {
        var sameRow = candidate.parentNode === active.parentNode;
        if (horizontal !== sameRow) continue;
      }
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
  // Keep the entire selection ring visible inside media rails and the viewport.
  document.addEventListener('focus', function (event) {
    var active = event.target;
    if (!active.getBoundingClientRect || active.className === 'player') return;
    var box = active.getBoundingClientRect();
    var parent = active.parentNode;
    while (parent && parent !== root) {
      if (/^(row|results|playerMenu)$/.test(parent.className)) {
        var area = parent.getBoundingClientRect();
        if (box.left < area.left + 8) parent.scrollLeft -= area.left + 8 - box.left;
        if (box.right > area.right - 8) parent.scrollLeft += box.right - area.right + 8;
        if (parent.className === 'playerMenu') {
          if (box.top < area.top + 8) parent.scrollTop -= area.top + 8 - box.top;
          if (box.bottom > area.bottom - 8) parent.scrollTop += box.bottom - area.bottom + 8;
          return;
        }
      }
      parent = parent.parentNode;
    }
    box = active.getBoundingClientRect();
    var inset = Math.ceil(window.innerHeight * 0.06);
    if (box.top < inset) window.scrollBy(0, box.top - inset);
    else if (box.bottom > window.innerHeight - inset) window.scrollBy(0, box.bottom - window.innerHeight + inset);
  }, true);
  var directions = ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'];
  // Gecko can activate the newly focused button again on Enter keypress.
  document.addEventListener('keypress', function (event) {
    if (player && (event.keyCode === 13 || event.key === 'Enter' || event.key === 'Accept')) event.preventDefault();
  });
  document.addEventListener('keydown', function (event) {
    var key = event.key; var code = event.keyCode;
    var ok = key === 'Enter' || key === 'Accept' || code === 13;
    if (player) {
      if (event.repeat && (ok || code === 179 || key === 'MediaPlayPause')) { event.preventDefault(); return; }
      if (player.key(code, key)) event.preventDefault();
      return;
    }
    var active = document.activeElement;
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
  restore();
}());
