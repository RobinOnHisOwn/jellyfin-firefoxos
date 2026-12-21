(function (root) {
  'use strict';
  var ticks = 10000000;
  var bufferLimit = 32 * 1024 * 1024;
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
  function clock(seconds) {
    function two(n) { return n < 10 ? '0' + n : String(n); }
    return Math.floor(seconds / 3600) + ':' + two(Math.floor(seconds / 60) % 60) + ':' + two(Math.floor(seconds) % 60);
  }

  root.JellyfinPlayer = function (client, item, start, video, status, finish, selection) {
    selection = selection || {};
    var auto = selection.height === 'auto' || selection.height === undefined;
    var available = auto ? profiles.filter(function (p) {
      return p.height <= (selection.autoMax || 2160) && supported(p);
    }) : [];
    var profile = available[0] || profiles[1];
    if (!auto) profiles.forEach(function (p) { if (p.height === selection.height) profile = p; });
    var uhd = profile.height === 2160;
    var mime = mimeType(profile);
    var tracks = { Audio: [], Subtitle: [] };
    var base = '/Videos/' + item.Id + '/';
    var options = {
      deviceId: client.deviceId, segmentContainer: 'mp4', segmentLength: 4,
      videoCodec: 'h264', profile: 'baseline', level: String(profile.level), maxVideoBitDepth: 8,
      maxWidth: profile.width, maxHeight: profile.height, maxFramerate: 30, videoBitRate: profile.bitrate,
      audioCodec: 'aac', maxAudioChannels: 2, audioBitRate: 128000,
      allowVideoStreamCopy: false, allowAudioStreamCopy: false, enableAutoStreamCopy: false
    };
    if (selection.audio !== undefined) options.audioStreamIndex = selection.audio;
    if (selection.subtitle >= 0) {
      options.subtitleStreamIndex = selection.subtitle;
      options.subtitleMethod = 'Encode';
      options.alwaysBurnInSubtitleWhenTranscoding = true;
    }
    var playlist, media, buffer, url, pending, watchdog, hide, retryTimer;
    var closed = false, started = false, initialized = false, busy = false;
    var next = -1, target = start, lastReport = 0, seekTo = null, keepPaused = !!selection.paused;
    var state = '', progressTimer, observed = null, stalled = 0, lastGap = null, gapAttempts = 0;
    var appended = 0, epochStart = start, pendingStart = false;
    function position() { return seekTo !== null ? seekTo : target !== null ? target : video.currentTime; }
    function detach() {
      buffer = null; media = null;
      video.pause();
      video.removeAttribute('src'); video.load();
      if (url) { root.URL.revokeObjectURL(url); url = null; }
    }
    function rebuild(seconds, paused) {
      start = target = epochStart = seconds;
      keepPaused = paused;
      initialized = busy = pendingStart = false; next = -1;
      root.clearTimeout(progressTimer); progressTimer = null;
      observed = lastGap = null; stalled = gapAttempts = 0;
      var rate = video.playbackRate;
      video.defaultPlaybackRate = rate;
      detach();
      video.playbackRate = rate;
      waiting(); createMedia();
    }
    function checkProgress() {
      if (closed) return;
      progressTimer = root.setTimeout(checkProgress, 1000);
      var time = video.currentTime;
      if (!ready() || video.paused || video.seeking || video.ended || video.playbackRate === 0 || time !== observed) {
        observed = time; stalled = 0; return;
      }
      if (++stalled >= 45) { stop('Kein Wiedergabefortschritt.'); return; }
      if (stalled < 2 || busy || buffer.updating) return;
      try {
        for (var i = 0; i < video.buffered.length; i++) {
          var begin = video.buffered.start(i), end = video.buffered.end(i);
          if (begin <= time && time < end) return;
          if (begin <= time) continue;
          // Gecko 34 can stop just before buffered data without firing waiting/error.
          if (begin - time > 0.25 || end - begin < 0.1) return;
          if (begin !== lastGap) { lastGap = begin; gapAttempts = 0; }
          if (gapAttempts >= 2) { stop('Wiedergabe hängt an einer Pufferlücke.'); return; }
          gapAttempts++;
          video.currentTime = begin + 0.05;
          observed = video.currentTime; stalled = 0;
          return;
        }
      } catch (e) { stop('Videoposition nicht verfügbar.'); }
    }
    function timeLabel() {
      status.textContent = state + (playlist ? ' · ' + clock(target === null ? video.currentTime : target) + ' / ' + clock(playlist.duration) : '');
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
      watchdog = root.setTimeout(function () { stop('Kein Wiedergabefortschritt.'); }, 45000);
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
      detach();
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
      attempt = attempt || 0;
      pending = client.request(body ? 'POST' : 'GET', path, body ? {} : options, body, function (error, data) {
        pending = null;
        if (closed) return;
        // Retry only idempotent HLS reads, never PlaybackInfo or session writes.
        if (error && !body && attempt < 2 && (error.code === 'network' || error.code === 'timeout' ||
            [500, 502, 503, 504].indexOf(error.status) >= 0)) {
          show('Verbindung unterbrochen · neuer Versuch ' + (attempt + 1) + '/2');
          retryTimer = root.setTimeout(function () {
            if (!closed) request(path, type, body, accept, attempt + 1);
          }, 1000 * (attempt + 1));
          return;
        }
        if (error) { stop(error.message); return; }
        if (attempt) show(started ? (video.paused ? 'Pause' : 'Wiedergabe') : 'Laden …');
        accept(data);
      }, false, type);
      if (pending && type === 'arraybuffer') pending.onprogress = function (event) {
        if (!closed && event.loaded > bufferLimit) stop('Videosegment überschreitet Pufferlimit.');
      };
    }
    function jump(seconds) {
      target = Math.max(0, Math.min(playlist.duration - 0.1, seconds));
      next = 0;
      while (next + 1 < playlist.segments.length && playlist.segments[next + 1].start <= target * ticks) next++;
    }
    function pump() {
      if (closed || busy || pendingStart || !buffer || buffer.updating || media.readyState === 'closed') return;
      var ranges = video.buffered, time = video.currentTime;
      try {
        // remove() reopens an ended MediaSource. Wait for updateend before appending.
        if (seekTo !== null) {
          jump(seekTo);
          seekTo = null;
          buffer.remove(0, media.duration);
          return;
        }
        if (media.readyState !== 'open') return;
        if (next === playlist.segments.length) { media.endOfStream(); return; }
        if (initialized && target === null) {
          // Keep fewer high-bitrate 4K fragments in the TV's MSE buffer.
          if (playlist.segments[next].start / ticks >= time + (uhd ? 8 : 20)) return;
          for (var i = 0; i < ranges.length; i++) {
            if (ranges.start(i) <= time && ranges.end(i) >= time + 16) return;
          }
        }
        var part = playlist.segments[next];
        options.runtimeTicks = part ? part.start : 0;
        options.actualSegmentLengthTicks = part ? part.length : 0;
        busy = true;
        request(base + 'hls1/main/' + next + '.mp4', 'arraybuffer', null, function (bytes) {
          if (!bytes || !bytes.byteLength) { stop('Leeres Videosegment.'); return; }
          if (bytes.byteLength > bufferLimit) { stop('Videosegment überschreitet Pufferlimit.'); return; }
          if (appended + bytes.byteLength > bufferLimit) {
            var time = video.currentTime;
            if (target !== null || !isFinite(time) || Math.abs(time - epochStart) < 1) {
              stop('Pufferlimit ohne Wiedergabefortschritt erreicht.'); return;
            }
            // Partial remove() discards unplayed data on the Panasonic; retire the whole source instead.
            rebuild(time, video.paused); return;
          }
          try { buffer.appendBuffer(bytes); appended += bytes.byteLength; }
          catch (e) { stop('Videopuffer konnte nicht gefüllt werden.', false, true); }
        });
      } catch (e) { stop('Fehler im Videopuffer.'); }
    }
    function updated() {
      if (closed) return;
      if (!busy) { pump(); return; }
      busy = false;
      try {
        if (!initialized) {
          initialized = true;
          media.duration = playlist.duration;
          jump(start >= playlist.duration ? 0 : start);
        } else {
          next++;
          if (target !== null) {
            pendingStart = true;
            startBuffered(); return;
          }
        }
        pump();
      } catch (e) { stop('Videoposition nicht verfügbar.'); }
    }
    function startBuffered() {
      // Gecko 34 rejects currentTime before metadata, even after SourceBuffer.updateend.
      if (closed || !pendingStart || video.readyState === 0) return;
      try {
        var rangeStart = video.buffered.length ? video.buffered.start(0) : 0;
        video.currentTime = Math.max(target, rangeStart);
        target = null; pendingStart = false;
        if (!progressTimer) progressTimer = root.setTimeout(checkProgress, 1000);
        if (!keepPaused) play();
        else { root.clearTimeout(watchdog); show('Pause'); }
        pump();
      } catch (e) { stop('Videoposition nicht verfügbar.'); }
    }
    video.onloadedmetadata = startBuffered;
    function attach(body) {
      playlist = parsePlaylist(body);
      if (!playlist) { stop('Keine unterstützte fMP4-Playlist.'); return; }
      createMedia();
    }
    function createMedia() {
      try {
        var current = media = new root.MediaSource();
        appended = 0;
        media.addEventListener('sourceopen', function () {
          if (closed || current !== media || buffer) return;
          var currentBuffer;
          try { currentBuffer = buffer = media.addSourceBuffer(mime); }
          catch (e) { stop('H.264/AAC-Puffer nicht verfügbar.', false, true); return; }
          buffer.addEventListener('error', function () {
            if (currentBuffer === buffer) stop('Videosegment nicht lesbar.', false, true);
          });
          buffer.addEventListener('updateend', function () { if (currentBuffer === buffer) updated(); });
          pump();
        });
        url = root.URL.createObjectURL(media);
        video.src = url;
      } catch (e) { stop('MediaSource nicht verfügbar.'); }
    }
    function open() {
      if (!supported(profile)) {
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
    video.onended = function () { if (ready()) stop(null, true); };
    video.onwaiting = waiting;
    video.onplaying = function () {
      if (!ready()) return;
      root.clearTimeout(watchdog);
      show('Wiedergabe');
      report(started ? '/Progress' : ''); started = true;
    };
    video.onpause = function () {
      if (!ready() || video.ended) return;
      root.clearTimeout(watchdog); show('Pause');
      if (started) report('/Progress');
    };
    video.ontimeupdate = function () {
      if (!ready() || !started) return;
      timeLabel();
      if (Date.now() - lastReport >= 10000) report('/Progress');
      pump();
    };
    function ready() { return !closed && initialized && target === null && seekTo === null; }
    function seek(seconds) {
      if (!ready() || !isFinite(seconds)) return false;
      var position = Math.max(0, Math.min(playlist.duration - 0.1, seconds));
      try {
        video.currentTime = position;
        for (var i = 0; i < video.buffered.length; i++) {
          if (video.buffered.start(i) <= position && position < video.buffered.end(i)) {
            show(video.paused ? 'Pause' : 'Wiedergabe');
            return true;
          }
        }
        keepPaused = video.paused;
        seekTo = position;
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
      var skip = code === 37 || code === 39 || name === 'ArrowLeft' || name === 'ArrowRight';
      if (!toggle && !skip) return false;
      if (!ready()) return true;
      if (toggle) {
        if (video.paused) play(); else video.pause();
      } else {
        var delta = code === 37 || name === 'ArrowLeft' ? -10 : 10;
        seek(video.currentTime + delta);
      }
      return true;
    }
    return { open: open, key: key, stop: stop, seek: seek, ready: ready, tracks: tracks, height: profile.height };
  };
}(window));
