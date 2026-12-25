(function (root) {
  'use strict';
  var ticks = 10000000;
  var MiB = 1024 * 1024;
  var partLimit = 8 * MiB;
  var windowLimit = 104 * MiB;
  var batchLimit = 16 * MiB;
  var id = /^[a-z0-9_-]{1,128}$/i;
  var profiles = [
    { width: 3840, height: 2160, level: 51, bitrate: 15000000 },
    { width: 1920, height: 1080, level: 40, bitrate: 3000000 },
    { width: 1280, height: 720, level: 31, bitrate: 2000000 }
  ];
  function mimeType(profile) {
    return 'video/mp4; codecs="avc1.42E0' + profile.level.toString(16).toUpperCase() + ', mp4a.40.2"';
  }
  function supported(profile) {
    return root.MediaSource && root.MediaSource.isTypeSupported && root.MediaSource.isTypeSupported(mimeType(profile));
  }

  // Jellyfin v12.4 DynamicHlsPlaylistGenerator only. Never fetch playlist URLs:
  // the server can include credentials, absolute paths or unrelated parameters.
  function parsePlaylist(body) {
    if (typeof body !== 'string' || body.length > 8388608) return null;
    var lines = body.trim().split(/\r?\n/);
    if (lines[0] !== '#EXTM3U' || lines[lines.length - 1] !== '#EXT-X-ENDLIST') return null;
    var segments = [], total = 0, init = false, duration = 0;
    for (var i = 1; i < lines.length - 1; i++) {
      var line = lines[i];
      if (/^#EXT-X-MAP:URI="hls1\/main\/-1\.mp4(?:\?[^"\s]*)?"$/.test(line)) {
        if (init) return null;
        init = true;
      } else if (line.indexOf('#EXTINF:') === 0) {
        if (!init || duration) return null;
        duration = Math.round(Number(line.slice(8).split(',')[0]) * ticks);
        if (!(duration > 0 && duration <= 15 * ticks)) return null;
      } else if (line && line.charAt(0) !== '#') {
        if (!duration || line.split('?')[0] !== 'hls1/main/' + segments.length + '.mp4') return null;
        segments.push({ start: total, length: duration });
        total += duration;
        duration = 0;
      } else if (/^#EXT-X-(?:KEY|MAP|BYTERANGE|DISCONTINUITY|STREAM-INF|ENDLIST)/.test(line)) return null;
    }
    return segments.length && !duration ? { segments: segments, duration: total / ticks } : null;
  }
  // Jellyfin fMP4: ordinary box sizes, one moof, no sidx. Validate both
  // tracks before touching tfdt; preserve payload, sample duration and A/V skew.
  function boxes(view, from, end) {
    var list = [];
    while (from < end) {
      if (end - from < 8 || list.length >= 1024) throw Error('box count');
      var size = view.getUint32(from), type = '';
      if (size < 8 || size > end - from) throw Error('box size');
      for (var j = 4; j < 8; j++) type += String.fromCharCode(view.getUint8(from + j));
      list.push({ type: type, at: from + 8, end: from + size });
      from += size;
    }
    return list;
  }
  function one(list, type) {
    var matches = list.filter(function (b) { return b.type === type; });
    if (matches.length !== 1) throw Error(type);
    return matches[0];
  }
  function field(view, box, offset) {
    if (box.at + offset + 4 > box.end) throw Error(box.type);
    return view.getUint32(box.at + offset);
  }
  function version(view, box) {
    var v = field(view, box, 0) >>> 24;
    if (v > 1) throw Error(box.type);
    return v;
  }
  function trackScales(bytes) {
    var view = new DataView(bytes), moov = one(boxes(view, 0, view.byteLength), 'moov');
    var scales = {};
    boxes(view, moov.at, moov.end).forEach(function (track) {
      if (track.type !== 'trak') return;
      var children = boxes(view, track.at, track.end);
      var tkhd = one(children, 'tkhd'), mdia = one(children, 'mdia');
      var mdhd = one(boxes(view, mdia.at, mdia.end), 'mdhd');
      var trackId = field(view, tkhd, version(view, tkhd) ? 20 : 12);
      var scale = field(view, mdhd, version(view, mdhd) ? 20 : 12);
      if (!trackId || !scale || scales[trackId]) throw Error('track');
      scales[trackId] = scale;
    });
    if (!Object.keys(scales).length || Object.keys(scales).length > 2) throw Error('tracks');
    return scales;
  }
  function rebase(bytes, scales, origin, initial) {
    var base = origin;
    var view = new DataView(bytes), top = boxes(view, 0, view.byteLength);
    if (top.some(function (box) { return box.type === 'sidx'; })) throw Error('sidx');
    var moof = one(top, 'moof'), writes = [], seen = {}, word = 4294967296;
    boxes(view, moof.at, moof.end).forEach(function (track) {
      if (track.type !== 'traf') return;
      var children = boxes(view, track.at, track.end);
      var trackId = field(view, one(children, 'tfhd'), 4), scale = scales[trackId];
      if (!scale || seen[trackId]) throw Error('track');
      seen[trackId] = true;
      var tfdt = one(children, 'tfdt'), wide = version(view, tfdt);
      var value = field(view, tfdt, 4);
      if (wide) value = value * word + field(view, tfdt, 8);
      if (value > 9007199254740991) throw Error('timestamp');
      // FFmpeg can start AAC just before the keyframe. Shift both tracks together.
      if (value < Math.round(origin * scale)) {
        if (!initial || value / scale < origin - 0.05) throw Error('timestamp');
        base = Math.min(base, value / scale);
      }
      writes.push({ at: tfdt.at + 4, wide: wide, value: value, scale: scale });
    });
    if (writes.length !== Object.keys(scales).length) throw Error('tracks');
    writes.forEach(function (write) {
      write.value -= Math.round(base * write.scale);
      if (write.wide) view.setUint32(write.at, Math.floor(write.value / word));
      view.setUint32(write.at + 4 * write.wide, write.value % word);
    });
    return base;
  }

  function clock(seconds) {
    function two(n) { return n < 10 ? '0' + n : String(n); }
    return Math.floor(seconds / 3600) + ':' + two(Math.floor(seconds / 60) % 60) + ':' + two(Math.floor(seconds) % 60);
  }

  // Width also identifies widescreen releases with the letterbox bars cropped.
  root.TVSourceHeight = function (item) {
    var streams = Array.isArray(item.MediaStreams) ? item.MediaStreams : [];
    for (var i = 0; i < streams.length; i++) {
      var track = streams[i];
      if (!track || track.Type !== 'Video' || track.IsExternal || track.IsAttachedPic) continue;
      var w = track.Width, h = track.Height;
      if (!(typeof w === 'number' && w > 0 && isFinite(w))) w = 0;
      if (!(typeof h === 'number' && h > 0 && isFinite(h))) h = 0;
      if (w || h) return Math.max(h, w * 9 / 16);
    }
    return null;
  };

  root.JellyfinPlayer = function (client, item, start, video, status, finish, selection) {
    selection = selection || {};
    var auto, available, profile, uhd, mime;
    var tracks = { Audio: [], Subtitle: [] };
    var base = '/Videos/' + item.Id + '/';
    var options = {
      deviceId: client.deviceId, segmentContainer: 'mp4', segmentLength: 4,
      videoCodec: 'h264', profile: 'baseline', maxVideoBitDepth: 8, maxFramerate: 30,
      audioCodec: 'aac', maxAudioChannels: 2, audioBitRate: 128000,
      allowVideoStreamCopy: false, allowAudioStreamCopy: false, enableAutoStreamCopy: false
    };
    function selectProfile() {
      var limit = Math.max(720, root.TVSourceHeight(item) || 2160);
      auto = selection.height === 'auto' || selection.height === undefined || selection.height > limit;
      available = profiles.filter(function (p) {
        return auto ? p.height <= Math.min(limit, selection.autoMax || 2160) && supported(p) : p.height === selection.height;
      });
      profile = available[0];
      if (!profile || !supported(profile)) return false;
      uhd = profile.height === 2160;
      mime = mimeType(profile);
      options.level = String(profile.level);
      options.maxWidth = profile.width;
      options.maxHeight = profile.height;
      options.videoBitRate = profile.bitrate;
      return true;
    }
    if (selection.audio !== undefined) options.audioStreamIndex = selection.audio;
    if (selection.subtitle >= 0) {
      options.subtitleStreamIndex = selection.subtitle;
      options.subtitleMethod = 'Encode';
      options.alwaysBurnInSubtitleWhenTranscoding = true;
    }
    var playlist, media, buffer, url, pending, watchdog, hide, retryTimer, requestId = 0;
    var closed = false, started = false, initialized = false, busy = false;
    var next = -1, target = start, lastReport = 0, seekTo = null, keepPaused = !!selection.paused;
    var state = '', progressTimer, pollMs, observed = null, stalledMs = 0;
    var appended = 0, appending = false, pendingStart = false, initBytes = null, handoff = null;
    var worker, script, ackTimer, spent, batch = 0;
    var first = 0, retired = 0;
    function fitsBuffer(size) {
      // Credit whole fragments only when the device still covers the playhead.
      var ranges = video.buffered, time = video.currentTime;
      if (ranges.length === 1 && ranges.start(0) <= time && time < ranges.end(0)) {
        var head = (origin + ranges.start(0)) * ticks;
        while (first < next) {
          var old = playlist.segments[first];
          if (!(old.start + old.length <= head)) break;
          retired += old.bytes;
          first++;
        }
      }
      return appended - retired + size <= windowLimit;
    }
    function disposeWorker() {
      root.clearTimeout(ackTimer);
      if (worker) {
        worker.onmessage = worker.onerror = null;
        worker.terminate(); worker = null;
      }
      if (script) { root.URL.revokeObjectURL(script); script = null; }
      batch = 0;
    }
    // Gecko copies into MSE, but completed XHR buffers can stay resident until GC.
    // Wait for updateend, then transfer one at a time and retire the worker in batches.
    function releasePart(bytes) {
      var size = bytes.byteLength, settled = false;
      function complete(event) {
        if (closed || settled) return;
        settled = true;
        root.clearTimeout(ackTimer);
        if (!event || event.data !== size || bytes.byteLength !== 0) {
          stop('Worker-Transfer fehlgeschlagen.'); return;
        }
        worker.onmessage = worker.onerror = null;
        batch += size;
        if (batch === batchLimit) disposeWorker();
        updated();
      }
      if (batch + size > batchLimit) disposeWorker();
      try {
        if (!worker) {
          script = root.URL.createObjectURL(new root.Blob([
            'onmessage=function(e){postMessage(e.data.byteLength);};'
          ], { type: 'application/javascript' }));
          worker = new root.Worker(script);
        }
        worker.onmessage = worker.onerror = complete;
        ackTimer = root.setTimeout(complete, 1500);
        worker.postMessage(bytes, [bytes]);
      } catch (e) { complete(); return; }
      if (bytes.byteLength !== 0) complete();
    }
    // Only the media element and buffered ranges use source-local seconds.
    var origin = 0, scales, draining = false;
    var preroll = null, forwardTarget = null;
    function setMuted(value) {
      if (preroll) preroll.muted = value;
      else video.muted = value;
    }
    function reveal() {
      if (!preroll) return;
      video.muted = preroll.muted;
      video.style.visibility = preroll.visibility;
      preroll = null;
    }
    function position() {
      if (seekTo !== null) return seekTo;
      if (preroll) return preroll.target;
      return target !== null ? target : Math.max(start, forwardTarget || 0, origin + video.currentTime);
    }
    function duration() { return playlist ? playlist.duration : 0; }
    function detach() {
      disposeWorker(); spent = null;
      buffer = null; media = null;
      video.pause();
      video.removeAttribute('src'); video.load();
      if (url) { root.URL.revokeObjectURL(url); url = null; }
    }
    var closing = null;
    function cancelCloseWait() {
      if (closing) closing.removeEventListener('sourceclose', resumeAfterClose);
      closing = null;
    }
    function resumeAfterClose() {
      if (closed || this !== closing) return;
      cancelCloseWait();
      createMedia();
    }
    function rebuild(seconds, paused) {
      forwardTarget = null;
      prepareStart(seconds);
      draining = false;
      keepPaused = paused;
      initialized = busy = appending = pendingStart = false; next = -1;
      root.clearTimeout(progressTimer); progressTimer = null;
      observed = null; stalledMs = 0;
      var rate = video.playbackRate;
      video.defaultPlaybackRate = rate;
      // Gecko queues sourceclose during load(). Do not attach in the same teardown call.
      closing = media;
      closing.addEventListener('sourceclose', resumeAfterClose);
      detach();
      video.playbackRate = rate;
      waiting();
    }
    // Keep only the latest automatic handoff for debug stream. Clock samples are not frames.
    var lastClock = 0, lastMs = null;
    function resetTiming(time) {
      observed = null; stalledMs = 0;
      lastClock = time; lastMs = null;
      video.jellyfinTransition = null;
    }
    function sampleClock(time) {
      // One flickering frame is not proof that the buffered seek took.
      if (forwardTarget !== null && !video.seeking && origin + time >= forwardTarget + 0.1) forwardTarget = null;
      if (!root.performance || typeof root.performance.now !== 'function') return;
      if (video.seeking || (video.paused && !video.ended) || !(time > lastClock)) return;
      lastClock = time;
      lastMs = root.performance.now();
      var transition = video.jellyfinTransition;
      if (transition && transition.firstMs === null) transition.firstMs = lastMs;
    }
    function continueStream() {
      var boundary = playlist.segments[next].start / ticks;
      var ranges = video.buffered;
      // This TV sometimes stops just short of the end without firing ended.
      if (media.readyState !== 'ended' || video.error || video.seeking || ranges.length !== 1 ||
          !isFinite(video.duration) || Math.abs(video.duration - ranges.end(0)) > 0.05 ||
          Math.abs(origin + video.duration - boundary) > 0.25 ||
          !isFinite(video.currentTime) || Math.abs(video.currentTime - video.duration) > 0.25 ||
          Math.abs(position() - boundary) > 0.25) return false;
      video.jellyfinTransition = lastMs === null ? null : {
        boundary: boundary, ended: video.ended,
        lastMs: lastMs, switchMs: root.performance.now(), firstMs: null
      };
      lastMs = null;
      rebuild(boundary, false);
      return true;
    }
    function scheduleProgress() {
      pollMs = draining ? 250 : 1000;
      progressTimer = root.setTimeout(checkProgress, pollMs);
    }
    function checkProgress() {
      if (closed) return;
      scheduleProgress();
      var time = video.currentTime, active = ready();
      if (active) sampleClock(time);
      // A seek can stick even with buffered data, including with seeking still true.
      if (active && forwardTarget !== null && !video.paused && !video.ended && video.playbackRate > 0) {
        if (stalledMs >= 2000) seek(forwardTarget, true);
        else stalledMs += pollMs;
        return;
      }
      if (!active || video.paused || video.seeking || video.ended || video.playbackRate <= 0) {
        observed = null; stalledMs = 0; return;
      }
      // Gecko alternated between two frames after a seek. Keep the high-water
      // mark for continuous playback, but require identical clocks for handoffs.
      if (observed === null || (draining ? time !== observed : time > observed)) {
        observed = time; stalledMs = 0; return;
      }
      stalledMs += pollMs;
      if (stalledMs >= 45000) { stop('Kein Wiedergabefortschritt.'); return; }
      if (stalledMs < 2 * pollMs || busy || buffer.updating) return;
      try {
        if (draining && continueStream()) return;
        if (stalledMs < 2000) return;
        for (var i = 0; i < video.buffered.length; i++) {
          var begin = video.buffered.start(i), end = video.buffered.end(i);
          if (begin <= time && time < end) return;
          if (begin <= time) continue;
          stop('Abspielposition nicht mehr im Videopuffer.'); return;
        }
      } catch (e) { stop('Videoposition nicht verfügbar.'); }
    }
    function timeLabel() {
      status.textContent = state + (playlist ? ' · ' + clock(position()) + ' / ' + clock(playlist.duration) : '');
    }
    function show(message) {
      state = message;
      root.clearTimeout(hide);
      status.parentNode.style.display = 'block';
      timeLabel();
      if (message === 'Wiedergabe') hide = root.setTimeout(function () { status.parentNode.style.display = 'none'; }, 3000);
    }
    function waiting() {
      if (closed || (started && video.paused && seekTo === null && target === null)) return;
      show('Laden …');
      root.clearTimeout(watchdog);
      watchdog = root.setTimeout(function () {
        stop(closing ? 'Alte Quelle nicht geschlossen.' : 'Kein Wiedergabefortschritt.');
      }, 45000);
    }
    function report(event, failed) {
      lastReport = Date.now();
      var data = {
        ItemId: item.Id, MediaSourceId: options.mediaSourceId, PlaySessionId: options.playSessionId,
        PositionTicks: Math.round(position() * ticks)
      };
      if (event === '/Stopped') data.Failed = failed;
      else {
        data.PlayMethod = 'Transcode'; data.IsPaused = video.paused; data.CanSeek = true;
        data.AudioStreamIndex = options.audioStreamIndex;
        data.SubtitleStreamIndex = options.subtitleStreamIndex === undefined ? -1 : options.subtitleStreamIndex;
        data.IsMuted = video.muted;
      }
      client.request('POST', '/Sessions/Playing' + event, {}, data, function () {});
    }
    function stop(error, ended, lowerQuality) {
      if (closed) return;
      closed = true;
      // Only decoder/buffer failures may step Auto down, never auth, network or parsing errors.
      var fallback = error && lowerQuality && auto && available[1] ? {
        height: available[1].height,
        position: position(),
        paused: !started || target !== null || seekTo !== null ? keepPaused : video.paused
      } : null;
      root.clearTimeout(watchdog); root.clearTimeout(hide);
      root.clearTimeout(retryTimer); root.clearTimeout(progressTimer);
      cancelCloseWait();
      initBytes = handoff = null;
      if (pending) pending.abort();
      if (started) {
        report('/Stopped', !!error);
        item.UserData = item.UserData || {};
        item.UserData.PlaybackPositionTicks = ended ? 0 : Math.round(position() * ticks);
      }
      if (options.playSessionId) {
        client.request('DELETE', '/Videos/ActiveEncodings', {
          deviceId: client.deviceId, playSessionId: options.playSessionId
        }, null, function () {});
      }
      detach(); reveal();
      if (error && uhd) error += ' Bei 4K-Problemen Qualität auf 1080p stellen.';
      finish(error, ended, fallback);
    }
    function play() {
      var current = media;
      function rejected() { if (!closed && current === media && video.paused) stop('Wiedergabe vom Gerät abgelehnt.'); }
      try {
        var result = video.play();
        if (result && result.catch) result.catch(rejected);
      } catch (e) { rejected(); }
    }
    function request(path, type, body, accept, attempt) {
      var id = ++requestId;
      attempt = attempt || 0;
      pending = client.request(body ? 'POST' : 'GET', path, body ? {} : options, body, function (error, data) {
        if (closed || id !== requestId) return;
        pending = null;
        // Retry only idempotent HLS reads, never PlaybackInfo or session writes.
        if (error && !body && attempt < 2 && (error.code === 'network' || error.code === 'timeout' ||
            [500, 502, 503, 504].indexOf(error.status) >= 0)) {
          show('Verbindung unterbrochen · neuer Versuch ' + (attempt + 1) + '/2');
          retryTimer = root.setTimeout(function () {
            if (closed || id !== requestId) return;
            retryTimer = null;
            request(path, type, body, accept, attempt + 1);
          }, 1000 * (attempt + 1));
          return;
        }
        if (error) { stop(error.message); return; }
        if (attempt) show(started ? (video.paused ? 'Pause' : 'Wiedergabe') : 'Laden …');
        accept(data);
      }, false, type);
      if (pending && type === 'arraybuffer') pending.onprogress = function (event) {
        if (!closed && id === requestId && event.loaded > partLimit) stop('Videosegment überschreitet Pufferlimit.');
      };
    }
    function seekTarget(seconds) {
      return Math.max(0, Math.min(playlist.duration - 0.1, seconds));
    }
    function segmentAt(seconds) {
      var index = 0, time = Math.round(seconds * ticks);
      while (index + 1 < playlist.segments.length && playlist.segments[index + 1].start <= time) index++;
      return index;
    }
    function skipBlocks(back) {
      if (closed || !playlist) return;
      var time = position(), segments = playlist.segments;
      var index = Math.max(0, Math.min(segments.length - 1, segmentAt(time) + (back ? -3 : 3)));
      // A tiny final fragment can start past the seek limit. Never clamp into a block.
      var limit = seekTarget(playlist.duration);
      while (index > 0 && segments[index].start / ticks > limit) index--;
      var destination = segments[index].start / ticks;
      if (back ? destination < time : destination > time) seek(destination);
    }
    function prepareStart(seconds) {
      // Keep automatic boundaries exact, even for a very short last fragment.
      start = target = seconds;
      first = segmentAt(seconds);
      origin = playlist.segments[first].start / ticks;
      if (seconds <= origin) { reveal(); return; }
      // Hidden preroll stalled on the Panasonic. Decode visibly from the keyframe.
      if (!preroll) preroll = { muted: video.muted, visibility: video.style.visibility };
      preroll.target = seconds;
      video.muted = true; video.style.visibility = 'visible';
    }
    function loadPart(accept) {
      // The playlist has a single EXT-X-MAP; reuse the pair only on automatic continuation.
      if (handoff && next === -1 && initBytes.byteLength) { accept(initBytes); return; }
      var saved = handoff;
      handoff = null;
      if (saved && saved.index === next) { accept(saved.bytes); return; }
      request(base + 'hls1/main/' + next + '.mp4', 'arraybuffer', null, accept);
    }
    function pump() {
      if (closed || busy || pendingStart || !buffer || buffer.updating || media.readyState === 'closed') return;
      var ranges = video.buffered, time = video.currentTime;
      try {
        if (seekTo !== null) {
          var requested = seekTo;
          seekTo = null;
          handoff = null;
          rebuild(requested, keepPaused);
          return;
        }
        if (draining || media.readyState !== 'open') return;
        if (next === playlist.segments.length) { media.endOfStream(); return; }
        if (initialized && target === null) {
          // Keep fewer high-bitrate 4K fragments in the TV's MSE buffer.
          if (playlist.segments[next].start / ticks >= origin + time + (uhd ? 8 : 20)) return;
          for (var i = 0; i < ranges.length; i++) {
            if (ranges.start(i) <= time && ranges.end(i) >= time + 16) return;
          }
        }
        var part = playlist.segments[next];
        options.runtimeTicks = part ? part.start : 0;
        options.actualSegmentLengthTicks = part ? part.length : 0;
        busy = true;
        loadPart(function (bytes) {
          if (!bytes || !bytes.byteLength) { stop('Leeres Videosegment.'); return; }
          if (bytes.byteLength > partLimit) { stop('Videosegment überschreitet Pufferlimit.'); return; }
          if (seekTo !== null) { busy = false; pump(); return; }
          if (!fitsBuffer(bytes.byteLength)) {
            var time = position();
            if (target !== null || !isFinite(time) || Math.abs(time - start) < 1) {
              stop('Pufferlimit ohne Wiedergabefortschritt erreicht.'); return;
            }
            // Finish the already buffered data. Leave next at the first unappended fragment.
            if (initBytes && initBytes.byteLength) {
              handoff = { index: next, bytes: bytes };
            }
            busy = false; draining = true;
            // Sample faster only while draining; keep failure budgets in ms.
            observed = null; stalledMs = 0;
            root.clearTimeout(progressTimer); scheduleProgress();
            try { media.endOfStream(); }
            catch (e) { stop('Videopuffer konnte nicht abgeschlossen werden.'); }
            return;
          }
          if (origin) {
            try {
              if (next === -1) scales = trackScales(bytes);
              else origin = rebase(bytes, scales, origin, target !== null);
            } catch (e) { stop('Nicht unterstützte fMP4-Zeitachse.'); return; }
          }
          if (next === -1) initBytes = bytes.byteLength <= 64 * 1024 ? bytes : null;
          try {
            buffer.appendBuffer(bytes);
            appending = true;
            appended += bytes.byteLength;
            if (part) {
              part.bytes = bytes.byteLength;
              spent = bytes;
            }
          } catch (e) { stop('Videopuffer konnte nicht gefüllt werden.', false, true); }
        });
      } catch (e) { stop('Fehler im Videopuffer.'); }
    }
    function updated() {
      if (closed) return;
      if (spent) {
        var bytes = spent;
        spent = null;
        releasePart(bytes); return;
      }
      busy = false;
      try {
        if (!initialized) {
          initialized = true;
          media.duration = playlist.duration - origin;
          next = first;
        } else {
          next++;
          if (target !== null && seekTo === null) {
            // A leading audio track can extend the local timeline slightly.
            if (media.duration < playlist.duration - origin) media.duration = playlist.duration - origin;
            pendingStart = true;
            startBuffered(); return;
          }
        }
        pump();
      } catch (e) { stop('Videoposition nicht verfügbar.'); }
    }
    function startBuffered() {
      if (closed || !pendingStart || video.readyState === 0) return;
      try {
        // Never seek before play: every fresh decoder timeline starts at zero.
        if ((video.buffered.length && video.buffered.start(0) > 0.05) || video.currentTime > 0.05) {
          stop('Ungültiger Start der Zeitachse.'); return;
        }
        lastClock = video.currentTime;
        target = null; pendingStart = false;
        if (!progressTimer) scheduleProgress();
        if (!keepPaused) play();
        else { root.clearTimeout(watchdog); show('Pause'); }
        pump();
      } catch (e) { stop('Videoposition nicht verfügbar.'); }
    }
    video.onloadedmetadata = startBuffered;
    function attach(body) {
      playlist = parsePlaylist(body);
      if (!playlist) { stop('Keine unterstützte fMP4-Playlist.'); return; }
      prepareStart(start >= playlist.duration ? 0 : seekTarget(start));
      createMedia();
    }
    function createMedia() {
      try {
        var current = media = new root.MediaSource();
        appended = retired = 0;
        media.addEventListener('sourceopen', function () {
          if (closed || current !== media || buffer) return;
          var currentBuffer;
          try { currentBuffer = buffer = media.addSourceBuffer(mime); }
          catch (e) { stop('H.264/AAC-Puffer nicht verfügbar.', false, true); return; }
          buffer.addEventListener('error', function () {
            if (currentBuffer === buffer) stop('Videosegment nicht lesbar.', false, true);
          });
          buffer.addEventListener('updateend', function () {
            if (currentBuffer !== buffer || buffer.updating) return;
            // A duration change can also queue updateend during an XHR or transfer.
            if (!appending) { pump(); return; }
            appending = false;
            updated();
          });
          pump();
        });
        url = root.URL.createObjectURL(media);
        video.src = url;
      } catch (e) { stop('MediaSource nicht verfügbar.'); }
    }
    function open() {
      if (typeof root.Worker !== 'function' || typeof root.Blob !== 'function') {
        stop('Wiedergabe erfordert Worker und Blob.'); return;
      }
      if (!selectProfile()) {
        uhd = selection.height === 2160;
        stop('Gerät meldet keine MSE-Unterstützung für H.264/AAC.'); return;
      }
      if (typeof item.Id !== 'string' || !id.test(item.Id)) { stop('Ungültiger Titel.'); return; }
      waiting();
      request('/Items/' + item.Id + '/PlaybackInfo', null, {
        UserId: client.user.Id, EnableDirectPlay: false, EnableDirectStream: false,
        EnableTranscoding: true, AllowVideoStreamCopy: false, AllowAudioStreamCopy: false,
        MaxStreamingBitrate: options.videoBitRate + options.audioBitRate, MaxAudioChannels: 2,
        MediaSourceId: selection.sourceId, AudioStreamIndex: options.audioStreamIndex,
        SubtitleStreamIndex: options.subtitleStreamIndex === undefined ? -1 : options.subtitleStreamIndex,
        AlwaysBurnInSubtitleWhenTranscoding: !!options.subtitleMethod,
        DeviceProfile: {
          Name: 'Firefox OS TV', DirectPlayProfiles: [],
          TranscodingProfiles: [{ Type: 'Video', Protocol: 'hls', Container: 'mp4',
            Context: 'Streaming', VideoCodec: 'h264', AudioCodec: 'aac', MaxAudioChannels: '2', SegmentLength: 4 }]
        }
      }, function (info) {
        var source = info && info.MediaSources && info.MediaSources[0];
        // v12.4 can set TranscodingUrl without updating the protocol enum.
        var hls = source && (source.TranscodingSubProtocol === 'hls' ||
          /^\/videos\/[a-z0-9_-]+\/master\.m3u8(?:\?|$)/i.test(source.TranscodingUrl));
        if (!hls || info.ErrorCode || source.SupportsTranscoding !== true ||
            typeof source.Id !== 'string' || !id.test(source.Id) ||
            typeof info.PlaySessionId !== 'string' || !id.test(info.PlaySessionId)) {
          stop('Server bietet kein passendes HLS-Transcoding an.'); return;
        }
        var streams = Array.isArray(source.MediaStreams) ? source.MediaStreams : [];
        if (root.TVSourceHeight(source) !== null) {
          item.MediaStreams = streams;
          if (!selectProfile()) { stop('Gerät meldet keine MSE-Unterstützung für H.264/AAC.'); return; }
        }
        streams.forEach(function (stream) {
          if (!stream || (stream.Type !== 'Audio' && stream.Type !== 'Subtitle') ||
              typeof stream.Index !== 'number' || stream.Index < 0 || stream.Index % 1 !== 0) return;
          tracks[stream.Type].push({ value: stream.Index,
            label: stream.DisplayTitle || stream.Language || stream.Title || 'Spur ' + stream.Index });
        });
        function hasTrack(type, index) {
          return tracks[type].some(function (track) { return track.value === index; });
        }
        if ((selection.sourceId && selection.sourceId !== source.Id) ||
            (selection.audio !== undefined && !hasTrack('Audio', selection.audio)) ||
            (options.subtitleMethod && !hasTrack('Subtitle', selection.subtitle))) {
          stop('Die gewählte Quelle oder Spur ist nicht mehr verfügbar.'); return;
        }
        if (selection.audio === undefined && hasTrack('Audio', source.DefaultAudioStreamIndex)) {
          options.audioStreamIndex = source.DefaultAudioStreamIndex;
        }
        tracks.audio = options.audioStreamIndex;
        tracks.sourceId = source.Id;
        options.mediaSourceId = source.Id;
        options.playSessionId = info.PlaySessionId;
        request(base + 'main.m3u8', 'text', null, attach);
      });
    }
    video.onerror = function () { stop('Videofehler ' + (video.error ? video.error.code : '?') + ' (H.264/AAC).', false,
      video.error && (video.error.code === 3 || video.error.code === 4)); };
    video.onended = function () {
      if (!ready() || !video.ended) return;
      if (!draining) { stop(null, true); return; }
      if (!continueStream()) stop('Ungültiges Ende des Videopuffers.');
    };
    video.onwaiting = waiting;
    video.onplaying = function () {
      if (!ready()) return;
      root.clearTimeout(watchdog);
      if (preroll) return;
      show('Wiedergabe');
      report(started ? '/Progress' : ''); started = true;
    };
    video.onpause = function () {
      if (!ready() || video.ended) return;
      if (video.paused) resetTiming(video.currentTime);
      root.clearTimeout(watchdog); show('Pause');
      if (started && !preroll) report('/Progress');
    };
    video.ontimeupdate = function () {
      if (!ready()) return;
      if (preroll) {
        if (!(origin + video.currentTime >= preroll.target)) { pump(); return; }
        reveal();
        show('Wiedergabe');
        report(started ? '/Progress' : ''); started = true;
      }
      if (!started) return;
      sampleClock(video.currentTime);
      timeLabel();
      if (Date.now() - lastReport >= 10000) report('/Progress');
      pump();
    };
    function ready() { return !closed && initialized && target === null && seekTo === null; }
    // Detaching pauses the element even when the viewer still wants playback.
    function paused() { return ready() ? video.paused : keepPaused; }
    function seek(seconds, restart) {
      if (closed || !playlist || !isFinite(seconds)) return false;
      var requested = seekTarget(seconds);
      try {
        var local = requested - origin;
        resetTiming(local);
        if (ready()) {
          if (!restart && requested === position()) return true;
          // Only a warm, buffered forward seek can reuse the decoder.
          if (!restart && !preroll && !video.paused && requested > position()) {
            for (var i = 0; i < video.buffered.length; i++) {
              if (video.buffered.start(i) <= local && local < video.buffered.end(i)) {
                try { video.currentTime = local; } catch (e) { break; }
                forwardTarget = requested;
                show('Wiedergabe');
                return true;
              }
            }
          }
          keepPaused = video.paused;
        }
        forwardTarget = null;
        handoff = null;
        if (!buffer) {
          // More key presses while waiting for sourceclose/sourceopen replace the target.
          prepareStart(requested);
          waiting();
          return true;
        }
        seekTo = requested;
        pendingStart = false;
        if (pending || retryTimer) {
          // Invalidate before abort: XHR can call onabort synchronously.
          requestId++;
          root.clearTimeout(retryTimer); retryTimer = null;
          if (pending) pending.abort();
          pending = null;
          busy = false;
        }
        waiting();
        pump();
      } catch (e) { stop('Sprung nicht möglich.'); }
      return true;
    }
    function key(code, name) {
      if (code === 8 || code === 27 || code === 461 || code === 178 || /^(Escape|Backspace|BrowserBack|Back|MediaStop)$/.test(name)) {
        stop(); return true;
      }
      var toggle = code === 13 || code === 179 || name === 'Enter' || name === 'MediaPlayPause';
      var back = code === 37 || name === 'ArrowLeft' || name === 'MediaRewind';
      if (back || code === 39 || name === 'ArrowRight' || name === 'MediaFastForward') {
        skipBlocks(back);
        return true;
      }
      if (!toggle) return false;
      if (!ready()) keepPaused = !keepPaused;
      else if (video.paused) play(); else video.pause();
      return true;
    }
    return { open: open, key: key, stop: stop, seek: seek, setMuted: setMuted, ready: ready, paused: paused, position: position, duration: duration, tracks: tracks, get height() { return profile && profile.height; } };
  };
}(window));
