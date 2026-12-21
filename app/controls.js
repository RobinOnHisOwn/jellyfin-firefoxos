(function (root) {
  'use strict';
  var ticks = 10000000;
  var segmentNames = { Intro: 'Intro', Outro: 'Abspann', Recap: 'Rückblick', Preview: 'Vorschau', Commercial: 'Werbung' };
  function choice(value, label) { return { value: value, label: label }; }
  root.TVQualities = [choice('auto', 'Auto · höchste Qualität'), choice(1080, '1080p'), choice(720, '720p'), choice(2160, '4K · 2160p')];
  function validTime(value) { return typeof value === 'number' && isFinite(value) && value >= 0; }

  // One overlay per stream. The catalogue owns session preferences, not track IDs.
  root.TVControls = function (client, item, start, screen, node, prefs, selection, finish, remember) {
    var video = node('video');
    var controls = node('div', 'controls');
    var status = node('strong');
    var timeline = node('progress');
    var menu = node('div', 'playerMenu');
    var skip = node('div', 'skipSegment');
    var rows = [], cursor = 0, requests = [], chapters = [], segments = [];
    var closed = false, previous, next, transition, activeSegment;
    var title = (item.SeriesName ? item.SeriesName + ' · ' : '') + (item.Name || 'Jellyfin');
    var heading = node('div', 'nowPlaying', title);
    controls.appendChild(heading);
    controls.appendChild(status);
    timeline.setAttribute('aria-label', 'Fortschritt');
    controls.appendChild(timeline);
    controls.appendChild(node('span', '', 'OK: Pause / Weiter  ·  ← / →: 10 s  ·  ↓: Menü  ·  Zurück: Beenden'));
    skip.id = 'skipSegment';
    skip.style.display = menu.style.display = 'none';
    screen.appendChild(video); screen.appendChild(controls); screen.appendChild(skip); screen.appendChild(menu);
    screen.tabIndex = -1; screen.focus();
    selection.height = prefs.height;
    var stream = root.JellyfinPlayer(client, item, start, video, status, function (error, ended, fallback) {
      closed = true;
      requests.forEach(function (xhr) { if (xhr && xhr.abort) xhr.abort(); });
      if (fallback) {
        selection.autoMax = fallback.height;
        selection.paused = fallback.paused;
        selection.sourceId = stream.tracks.sourceId;
        transition = { item: item, start: fallback.position, selection: selection };
      }
      if (ended && prefs.after === 'Wiederholen') {
        delete selection.autoMax;
        selection.paused = false;
        transition = { item: item, start: 0, selection: selection };
      }
      if (ended && prefs.after === 'Nächste Folge' && next) transition = { item: next, start: 0 };
      finish(fallback ? null : error, transition);
    }, selection);

    function update() {
      if (closed) return;
      var time = video.currentTime || 0;
      if (isFinite(video.duration) && video.duration > 0) {
        timeline.max = video.duration;
        timeline.value = time;
      }
      activeSegment = null;
      for (var i = 0; i < segments.length; i++) {
        if (segments[i].StartTicks <= time * ticks && time * ticks < segments[i].EndTicks) {
          activeSegment = segments[i]; break;
        }
      }
      skip.style.display = activeSegment && !rows.length ? 'block' : 'none';
      skip.textContent = activeSegment ? '↑ ' + segmentNames[activeSegment.Type] + ' überspringen' : '';
    }
    function metadata(path, params, accept) {
      requests.push(client.get(path, params, function (error, data) {
        if (!closed && !error && data) accept(data);
      }));
    }
    video.addEventListener('timeupdate', update);
    video.addEventListener('loadedmetadata', function () {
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
          userId: client.user.Id, adjacentTo: item.Id, isMissing: false, fields: 'Overview'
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
      selection.paused = video.paused;
      transition = { item: item, start: video.currentTime, selection: selection };
      stream.stop();
    }
    function closeMenu() {
      rows = []; menu.innerHTML = ''; menu.style.display = 'none';
      controls.className = 'controls';
      screen.focus(); update();
    }
    function row(name, values, current, apply) {
      var button = node('button');
      var index = 0;
      values.forEach(function (option, i) { if (option.value === current) index = i; });
      function render() {
        button.textContent = name + (values.length > 1 ? '  ‹ ' + values[index].label + ' ›' : '');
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
    function openMenu() {
      var tracks = stream.tracks;
      update();
      controls.className = 'controls withMenu';
      menu.style.display = 'block';
      menu.appendChild(node('strong', '', '↑ ↓ Auswahl  ·  ← → Ändern  ·  OK Übernehmen  ·  Zurück Abbrechen'));
      row('Qualität', root.TVQualities, prefs.height, function (height) {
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
        chapters.forEach(function (entry) { if (entry.value <= video.currentTime) chapter = entry; });
        row('Kapitel' + (chapters.length === 1 ? ': ' + chapter.label : ''), chapters, chapter.value, stream.seek);
      }
      var positions = [];
      for (var percent = 0; percent < 100; percent += 5) positions.push(choice(percent, percent + ' %'));
      row('Position', positions, Math.min(95, Math.floor(video.currentTime / timeline.max * 20) * 5),
        function (value) { stream.seek(timeline.max * value / 100); });
      if (previous) action('Vorherige Folge: ' + previous.Name, function () { changeEpisode(previous); });
      if (next) action('Nächste Folge: ' + next.Name, function () { changeEpisode(next); });
      var after = [choice('Stopp', 'Stopp'), choice('Wiederholen', 'Wiederholen')];
      if (item.Type === 'Episode') after.push(choice('Nächste Folge', 'Nächste Folge'));
      row('Am Ende', after, item.Type !== 'Episode' && prefs.after === 'Nächste Folge' ? 'Stopp' : prefs.after, function (mode) { prefs.after = mode; savePreference(); });
      if ('playbackRate' in video) {
        row('Tempo', [0.5, 0.75, 1, 1.25, 1.5, 2].map(function (rate) { return choice(rate, rate + '×'); }),
          prefs.rate, function (value) { video.playbackRate = value; prefs.rate = value; savePreference(); });
      }
      row('Stumm', [choice(false, 'Nein'), choice(true, 'Ja')], video.muted, function (value) { video.muted = prefs.muted = value; });
      row('Zoom', [choice(1, 'Original'), choice(1.25, '125 %'), choice(1.5, '150 %')], prefs.zoom,
        function (value) { prefs.zoom = value; savePreference(); video.style.transform = 'scale(' + value + ')'; });
      action('Von vorn', function () { stream.seek(0); });
      action('Beenden', function () { stream.stop(); });
      menu.appendChild(node('div', 'streamInfo', (prefs.height === 'auto' ? 'Auto → ' + stream.height + 'p · ' : '') +
        'HLS · H.264/AAC · Transcoding · ' +
        (video.videoWidth ? video.videoWidth + '×' + video.videoHeight : 'Auflösung unbekannt')));
      update(); focusRow(0);
    }
    function key(code, name) {
      var direction = ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].indexOf(name);
      if (direction >= 0) code = direction + 37;
      if (rows.length) {
        if (code === 8 || code === 27 || code === 461 || /^(Escape|Backspace|BrowserBack|Back)$/.test(name)) closeMenu();
        else if (code === 38 || code === 40) focusRow(cursor + (code === 38 ? -1 : 1));
        else if (code === 37 || code === 39) rows[cursor].step(code === 37 ? -1 : 1);
        else if (code === 13 || name === 'Enter') rows[cursor].button.click();
        else return stream.key(code, name);
        return true;
      }
      if (stream.ready()) {
        if (code === 38 && activeSegment) stream.seek(activeSegment.EndTicks / ticks);
        else if (code === 38 || code === 40) openMenu();
        else if (code === 176 || name === 'MediaTrackNext') changeEpisode(next);
        else if (code === 177 || name === 'MediaTrackPrevious') changeEpisode(previous);
        else if (name === 'MediaRewind' || name === 'MediaFastForward') stream.seek(video.currentTime + (name === 'MediaRewind' ? -10 : 10));
        else if (name === 'MediaPlay' || name === 'MediaPause') {
          if (video.paused === (name === 'MediaPlay')) stream.key(179);
        } else return stream.key(code, name);
        return true;
      }
      return stream.key(code, name);
    }
    video.muted = prefs.muted;
    video.style.transform = 'scale(' + prefs.zoom + ')';
    if ('playbackRate' in video) video.defaultPlaybackRate = video.playbackRate = prefs.rate;
    return { open: stream.open, stop: stream.stop, key: key };
  };
}(window));
