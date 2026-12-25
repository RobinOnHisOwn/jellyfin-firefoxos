(function (root) {
  'use strict';
  var ticks = 10000000;
  var segmentNames = { Intro: 'Intro', Outro: 'Abspann', Recap: 'Rückblick', Preview: 'Vorschau', Commercial: 'Werbung' };
  function choice(value, label) { return { value: value, label: label }; }
  root.TVQualities = [choice('auto', 'Auto'), choice(1080, '1080p'), choice(720, '720p'), choice(2160, '4K · 2160p')];
  root.TVQualitiesFor = function (item) {
    var limit = root.TVSourceHeight(item);
    return root.TVQualities.filter(function (q) { return q.value === 'auto' || q.value <= limit; });
  };
  function validTime(value) { return typeof value === 'number' && isFinite(value) && value >= 0; }

  // One overlay per stream. The catalogue owns session preferences, not track IDs.
  root.TVControls = function (client, item, start, screen, node, prefs, selection, finish, remember) {
    var video = node('video');
    var controls = node('div', 'controls');
    var status = node('strong');
    var timeline = node('progress');
    var seekBar = node('button', 'seekBar');
    var bar = node('div', 'transport'), shortcuts = node('div', 'shortcuts');
    var transport = [], links = [], focused = null, toggle, idle;
    var menu = node('div', 'playerMenu');
    var info = node('div', 'streamInfo');
    var resolution = node('div', 'resolution');
    var skip = node('div', 'skipSegment');
    var rows = [], cursor = 0, requests = [], chapters = [], segments = [];
    var closed = false, previous, next, transition, activeSegment;
    var endMode = item.Type === 'Episode' ? 'afterEpisode' : 'after';
    var title = (item.SeriesName ? item.SeriesName + ' · ' : '') + (item.Name || 'Jellyfin');
    var heading = node('div', 'nowPlaying', title);
    controls.appendChild(resolution);
    controls.appendChild(heading);
    controls.appendChild(status);
    timeline.setAttribute('aria-label', 'Fortschritt');
    seekBar.id = 'seekBar';
    seekBar.setAttribute('aria-label', 'Position · links/rechts etwa 12 Sekunden springen');
    seekBar.appendChild(timeline);
    controls.appendChild(seekBar);
    controls.appendChild(bar);
    controls.appendChild(shortcuts);
    skip.id = 'skipSegment';
    skip.style.display = menu.style.display = 'none';
    screen.appendChild(video); screen.appendChild(controls); screen.appendChild(skip); screen.appendChild(menu);
    screen.tabIndex = -1; screen.focus();
    function preference(choices) {
      return choices.some(function (q) { return q.value === prefs.height; }) ? prefs.height : 'auto';
    }
    selection.height = preference(root.TVQualitiesFor(item));
    var stream = root.JellyfinPlayer(client, item, start, video, status, function (error, ended, fallback) {
      closed = true;
      root.clearTimeout(idle);
      requests.forEach(function (xhr) { if (xhr && xhr.abort) xhr.abort(); });
      if (fallback) {
        selection.autoMax = fallback.height;
        selection.paused = fallback.paused;
        selection.sourceId = stream.tracks.sourceId;
        transition = { item: item, start: fallback.position, selection: selection };
      }
      if (ended && prefs[endMode] === 'Wiederholen') {
        delete selection.autoMax;
        selection.paused = false;
        transition = { item: item, start: 0, selection: selection };
      }
      if (ended && prefs[endMode] === 'Nächste Folge' && next) transition = { item: next, start: 0 };
      finish(fallback ? null : error, transition);
    }, selection);

    function update() {
      if (closed) return;
      var time = stream.position(), duration = stream.duration();
      var size = video.videoWidth && video.videoHeight ? video.videoWidth + '×' + video.videoHeight : 'Auflösung unbekannt';
      if (resolution.textContent !== size) {
        resolution.textContent = size;
        info.textContent = 'Wiedergabe: ' + size + ' · H.264/AAC';
      }
      if (duration > 0) {
        timeline.max = duration;
        timeline.value = time;
      }
      activeSegment = null;
      for (var i = 0; i < segments.length; i++) {
        if (segments[i].StartTicks <= time * ticks && time * ticks < segments[i].EndTicks) {
          activeSegment = segments[i]; break;
        }
      }
      if (focused && toggle) {
        var label = stream.paused() ? 'Weiter' : 'Pause';
        if (toggle.textContent !== label) {
          toggle.textContent = label;
          toggle.className = stream.paused() ? 'play' : 'pause';
          toggle.setAttribute('aria-label', label);
        }
      }
      skip.style.display = activeSegment && !rows.length && !focused ? 'block' : 'none';
      skip.textContent = activeSegment ? '↑ ' + segmentNames[activeSegment.Type] + ' überspringen' : '';
    }
    function metadata(path, params, accept) {
      requests.push(client.get(path, params, function (error, data) {
        if (!closed && !error && data) accept(data);
      }));
    }
    video.addEventListener('timeupdate', update);
    video.addEventListener('resize', update);
    video.addEventListener('playing', function () { if (!closed && focused) { update(); resetIdle(); } });
    video.addEventListener('loadedmetadata', function () {
      update();
      if (closed || requests.length) return;
      metadata('/Items/' + item.Id, { userId: client.user.Id }, function (data) {
        if (!Array.isArray(data.Chapters)) return;
        data.Chapters.forEach(function (chapter, index) {
          if (chapter && validTime(chapter.StartPositionTicks)) {
            chapters.push(choice(chapter.StartPositionTicks / ticks, chapter.Name || 'Kapitel ' + (index + 1)));
          }
        });
      });
      metadata('/MediaSegments/' + item.Id, {}, function (data) {
        if (!Array.isArray(data.Items)) return;
        segments = data.Items.filter(function (part) {
          return part && Object.prototype.hasOwnProperty.call(segmentNames, part.Type) &&
            validTime(part.StartTicks) && validTime(part.EndTicks) && part.EndTicks > part.StartTicks;
        });
        update();
      });
      if (item.Type === 'Episode' && item.SeriesId && /^[a-z0-9_-]+$/i.test(item.SeriesId)) {
        metadata('/Shows/' + item.SeriesId + '/Episodes', {
          userId: client.user.Id, adjacentTo: item.Id, isMissing: false, fields: 'Overview,MediaStreams'
        }, function (data) {
          if (!Array.isArray(data.Items)) return;
          var episodes = data.Items.filter(function (episode) {
            return episode && episode.Type === 'Episode' && episode.SeriesId === item.SeriesId &&
              typeof episode.Id === 'string' && /^[a-z0-9_-]+$/i.test(episode.Id);
          });
          episodes.forEach(function (episode, i) {
            if (episode.Id === item.Id) { previous = episodes[i - 1]; next = episodes[i + 1]; }
          });
        });
      }
    });
    function changeEpisode(episode) {
      if (!episode) return;
      transition = { item: episode, start: 0 };
      stream.stop();
    }
    function savePreference() {
      if (remember) heading.textContent = remember() ? title : 'Einstellung nur bis zum Neustart · ' + title;
    }
    function restart() {
      selection.sourceId = stream.tracks.sourceId;
      selection.paused = stream.paused();
      transition = { item: item, start: stream.position(), selection: selection };
      stream.stop();
    }
    function hideBar() {
      root.clearTimeout(idle);
      focused = null;
      controls.className = 'controls';
      controls.style.display = 'none';
      screen.focus(); update();
    }
    function resetIdle() {
      root.clearTimeout(idle);
      if (focused && !rows.length && !stream.paused()) {
        idle = root.setTimeout(function () { if (!closed && !stream.paused()) hideBar(); }, 5000);
      }
    }
    function focusButton(button) {
      focused = button;
      controls.className = 'controls interactive';
      update();
      focused.focus(); resetIdle();
    }
    function chapterJump(direction) {
      var time = stream.position(), target;
      chapters.forEach(function (chapter) {
        if (direction < 0 && chapter.value < time - 0.1) target = chapter;
        if (direction > 0 && chapter.value > time + 0.1 && !target) target = chapter;
      });
      if (target) stream.seek(target.value);
    }
    function openBar() {
      bar.innerHTML = shortcuts.innerHTML = '';
      transport = []; links = [];
      function button(label, text, run) {
        var btn = node('button', '', text);
        btn.setAttribute('aria-label', label);
        btn.onclick = run;
        bar.appendChild(btn); transport.push(btn);
        return btn;
      }
      if (chapters.length) button('Vorheriges Kapitel', '|◀', function () { chapterJump(-1); });
      button('Etwa 12 Sekunden zurück', '−12 s', function () { stream.key(37); });
      toggle = button('Wiedergabe oder Pause', '', function () { stream.key(179); });
      toggle.id = 'togglePlayback';
      button('Etwa 12 Sekunden vor', '+12 s', function () { stream.key(39); });
      if (chapters.length) button('Nächstes Kapitel', '▶|', function () { chapterJump(1); });
      function shortcut(label) {
        var btn = node('button', '', label);
        btn.onclick = function () { openMenu(label); };
        shortcuts.appendChild(btn); links.push(btn);
      }
      if (stream.tracks.Audio.length > 1) shortcut('Tonspur');
      if (stream.tracks.Subtitle.length) shortcut('Untertitel');
      shortcut('Qualität'); shortcut('Menü');
      focusButton(toggle);
    }
    function barKey(code) {
      var onLinks = links.indexOf(focused) >= 0;
      var line = onLinks ? links : transport;
      if (code === 13) {
        if (focused === seekBar) focusButton(toggle);
        else focused.click();
      } else if (code === 38) focusButton(onLinks ? toggle : seekBar);
      else if (code === 40) {
        if (!onLinks) focusButton(focused === seekBar ? toggle : links[0]);
      }
      else if (focused === seekBar) stream.key(code);
      else focusButton(line[line.indexOf(focused) + (code === 37 ? -1 : 1)] || focused);
      if (!closed) { update(); resetIdle(); }
    }
    function closeMenu() {
      rows = []; menu.innerHTML = ''; menu.style.display = 'none';
      if (focused) focusButton(focused);
      else { controls.className = 'controls'; screen.focus(); update(); }
    }
    function row(name, values, current, apply) {
      var button = node('button');
      var index = 0;
      values.forEach(function (option, i) { if (option.value === current) index = i; });
      function render() {
        var label = values[index].label;
        button.textContent = name + (values.length > 1 ? '  ‹ ' + label + ' ›' : label ? ': ' + label : '');
      }
      button.onclick = function () {
        closeMenu();
        apply(values[index].value);
      };
      rows.push({ button: button, step: function (delta) {
        index = (index + delta + values.length) % values.length;
        render();
      } });
      render(); menu.appendChild(button);
    }
    function action(name, run) { row(name, [choice(null, '')], null, run); }
    function focusRow(index) {
      cursor = (index + rows.length) % rows.length;
      rows[cursor].button.focus();
    }
    function openMenu(label) {
      root.clearTimeout(idle);
      var tracks = stream.tracks;
      update();
      controls.className = 'controls withMenu';
      menu.style.display = 'block';
      menu.appendChild(node('strong', '', '↑ ↓ Auswahl  ·  ← → Ändern  ·  OK Übernehmen  ·  Zurück Abbrechen'));
      menu.appendChild(info);
      var choices = root.TVQualitiesFor(item);
      row('Qualität · Limit', choices, preference(choices), function (height) {
        if (prefs.height !== height) {
          prefs.height = height; delete selection.autoMax;
          savePreference(); restart();
        }
      });
      if (tracks.Audio.length > 1) {
        row('Tonspur', tracks.Audio, tracks.audio, function (index) { if (index !== tracks.audio) { selection.audio = index; restart(); } });
      }
      if (tracks.Subtitle.length) {
        var selected = selection.subtitle === undefined ? -1 : selection.subtitle;
        row('Untertitel', [choice(-1, 'Aus')].concat(tracks.Subtitle), selected,
          function (index) { if (index !== selected) { selection.subtitle = index; restart(); } });
      }
      if (chapters.length) {
        var chapter = chapters[0];
        chapters.forEach(function (entry) { if (entry.value <= stream.position()) chapter = entry; });
        row('Kapitel', chapters, chapter.value, stream.seek);
      }
      var positions = [];
      for (var percent = 0; percent < 100; percent += 5) positions.push(choice(percent, percent + ' %'));
      row('Position', positions, Math.min(95, Math.floor(stream.position() / timeline.max * 20) * 5),
        function (value) { stream.seek(timeline.max * value / 100); });
      if (previous) action('Vorherige Folge: ' + previous.Name, function () { changeEpisode(previous); });
      if (next) action('Nächste Folge: ' + next.Name, function () { changeEpisode(next); });
      var after = [choice('Stopp', 'Stopp'), choice('Wiederholen', 'Wiederholen')];
      if (item.Type === 'Episode') after.push(choice('Nächste Folge', 'Nächste Folge'));
      row('Am Ende', after, prefs[endMode], function (mode) { prefs[endMode] = mode; savePreference(); });
      if ('playbackRate' in video) {
        row('Tempo', [0.5, 0.75, 1, 1.25, 1.5, 2].map(function (rate) { return choice(rate, rate + '×'); }),
          prefs.rate, function (value) { video.playbackRate = value; prefs.rate = value; savePreference(); });
      }
      row('Stumm', [choice(false, 'Nein'), choice(true, 'Ja')], prefs.muted, function (value) { prefs.muted = value; stream.setMuted(value); });
      row('Zoom', [choice(1, 'Original'), choice(1.25, '125 %'), choice(1.5, '150 %')], prefs.zoom,
        function (value) { prefs.zoom = value; savePreference(); video.style.transform = 'scale(' + value + ')'; });
      action('Von vorn', function () { stream.seek(0); });
      action('Beenden', function () { stream.stop(); });
      var initial = 0;
      rows.forEach(function (row, index) {
        if (label && row.button.textContent.indexOf(label) === 0) initial = index;
      });
      update(); focusRow(initial);
    }
    function key(code, name) {
      var direction = ['Left', 'Up', 'Right', 'Down'].indexOf((name || '').replace(/^Arrow/, ''));
      if (direction >= 0) code = direction + 37;
      if (name === 'Enter' || name === 'Accept') code = 13;
      if (code === 179 || name === 'MediaPlayPause' || name === 'MediaPlay' || name === 'MediaPause') {
        if (name === 'MediaPlay' || name === 'MediaPause') {
          if (stream.paused() === (name === 'MediaPlay')) stream.key(179);
        } else stream.key(179);
        if (focused && !closed) { update(); resetIdle(); }
        return true;
      }
      var back = code === 8 || code === 27 || code === 461 || /^(Escape|Backspace|BrowserBack|Back)$/.test(name);
      if (rows.length) {
        if (back) closeMenu();
        else if (code === 38 || code === 40) focusRow(cursor + (code === 38 ? -1 : 1));
        else if (code === 37 || code === 39) rows[cursor].step(code === 37 ? -1 : 1);
        else if (code === 13) rows[cursor].button.click();
        else return stream.key(code, name);
        return true;
      }
      if (focused && back) { hideBar(); return true; }
      if (focused && (code === 13 || code >= 37 && code <= 40)) {
        if (code !== 13 || stream.ready() || transport.indexOf(focused) >= 0) barKey(code);
        return true;
      }
      if (code === 13 || code === 37 || code === 39) return stream.key(code, name);
      if (code === 38) {
        if (stream.ready() && activeSegment) stream.seek(activeSegment.EndTicks / ticks);
        else openBar();
        return true;
      }
      if (!stream.ready()) return stream.key(code, name);
      if (code === 40) openMenu();
      else if (code === 176 || name === 'MediaTrackNext') changeEpisode(next);
      else if (code === 177 || name === 'MediaTrackPrevious') changeEpisode(previous);
      else return stream.key(code, name);
      return true;
    }
    video.muted = prefs.muted;
    video.style.transform = 'scale(' + prefs.zoom + ')';
    if ('playbackRate' in video) video.defaultPlaybackRate = video.playbackRate = prefs.rate;
    return { open: stream.open, stop: stream.stop, key: key };
  };
}(window));
