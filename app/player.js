(function (root) {
  'use strict';
  var ticks = 10000000;
  var mime = 'video/mp4; codecs="avc1.42E01F, mp4a.40.2"';
  var id = /^[a-z0-9_-]{1,128}$/i;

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

  root.JellyfinPlayer = function (client, item, start, video, status, finish) {
    var base = '/Videos/' + item.Id + '/';
    var options = {
      deviceId: client.deviceId, segmentContainer: 'mp4', segmentLength: 4,
      videoCodec: 'h264', profile: 'baseline', level: '31', maxVideoBitDepth: 8,
      maxWidth: 1280, maxHeight: 720, maxFramerate: 30, videoBitRate: 3000000,
      audioCodec: 'aac', maxAudioChannels: 2, audioBitRate: 128000,
      allowVideoStreamCopy: false, allowAudioStreamCopy: false, enableAutoStreamCopy: false
    };
    var playlist, media, buffer, url, pending, watchdog, hide;
    var closed = false, started = false, initialized = false, busy = false;
    var next = -1, target = start, lastReport = 0, seekTo = null, keepPaused = false;
    function show(message) {
      root.clearTimeout(hide);
      status.parentNode.style.display = 'block';
      status.textContent = message + (playlist ? ' · ' + clock(target === null ? video.currentTime : target) + ' / ' + clock(playlist.duration) : '');
      if (message === 'Wiedergabe') hide = root.setTimeout(function () { status.parentNode.style.display = 'none'; }, 3000);
    }
    function waiting() {
      if (closed || (started && video.paused && seekTo === null)) return;
      show('Laden …');
      root.clearTimeout(watchdog);
      watchdog = root.setTimeout(function () { stop('Kein Wiedergabefortschritt.'); }, 45000);
    }
    function report(event, failed) {
      lastReport = Date.now();
      var data = {
        ItemId: item.Id, MediaSourceId: options.mediaSourceId, PlaySessionId: options.playSessionId,
        PositionTicks: Math.round(video.currentTime * ticks)
      };
      if (event === '/Stopped') data.Failed = failed;
      else { data.PlayMethod = 'Transcode'; data.IsPaused = video.paused; data.CanSeek = true; }
      client.request('POST', '/Sessions/Playing' + event, {}, data, function () {});
    }
    function stop(error) {
      if (closed) return;
      closed = true;
      root.clearTimeout(watchdog); root.clearTimeout(hide);
      if (pending) pending.abort();
      if (started) {
        report('/Stopped', !!error);
        item.UserData = item.UserData || {};
        item.UserData.PlaybackPositionTicks = video.ended ? 0 : Math.round(video.currentTime * ticks);
      }
      if (media) {
        client.request('DELETE', '/Videos/ActiveEncodings', {
          deviceId: client.deviceId, playSessionId: options.playSessionId
        }, null, function () {});
      }
      video.pause();
      video.removeAttribute('src'); video.load();
      if (url) root.URL.revokeObjectURL(url);
      finish(error);
    }
    function play() {
      function rejected() { if (!closed && video.paused) stop('Wiedergabe vom Gerät abgelehnt.'); }
      try {
        var result = video.play();
        if (result && result.catch) result.catch(rejected);
      } catch (e) { rejected(); }
    }
    function request(path, type, body, accept) {
      pending = client.request(body ? 'POST' : 'GET', path, body ? {} : options, body, function (error, data) {
        pending = null;
        if (closed) return;
        if (error) { stop(error.message); return; }
        accept(data);
      }, false, type);
    }
    function jump(seconds) {
      target = Math.max(0, Math.min(playlist.duration - 0.1, seconds));
      next = 0;
      while (next + 1 < playlist.segments.length && playlist.segments[next + 1].start <= target * ticks) next++;
    }
    function pump() {
      if (closed || busy || !buffer || buffer.updating || media.readyState === 'closed') return;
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
          if (playlist.segments[next].start / ticks >= time + 20) return;
          if (ranges.length && ranges.start(0) < time - 30) { buffer.remove(0, time - 15); return; }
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
          try { buffer.appendBuffer(bytes); }
          catch (e) { stop('Videopuffer konnte nicht gefüllt werden.'); }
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
            // AAC priming can place the first sample just past the segment boundary.
            var rangeStart = video.buffered.length ? video.buffered.start(0) : 0;
            video.currentTime = Math.max(target, rangeStart);
            target = null;
            if (!keepPaused) play();
            else { root.clearTimeout(watchdog); show('Pause'); }
          }
        }
        pump();
      } catch (e) { stop('Videoposition nicht verfügbar.'); }
    }
    function attach(body) {
      playlist = parsePlaylist(body);
      if (!playlist) { stop('Keine unterstützte fMP4-Playlist.'); return; }
      try {
        media = new root.MediaSource();
        media.addEventListener('sourceopen', function () {
          if (closed || buffer) return;
          try { buffer = media.addSourceBuffer(mime); }
          catch (e) { stop('H.264/AAC-Puffer nicht verfügbar.'); return; }
          buffer.addEventListener('error', function () { stop('Videosegment nicht lesbar.'); });
          buffer.addEventListener('updateend', updated);
          pump();
        });
        url = root.URL.createObjectURL(media);
        video.src = url;
      } catch (e) { stop('MediaSource nicht verfügbar.'); }
    }
    function open() {
      if (!root.MediaSource || !root.MediaSource.isTypeSupported || !root.MediaSource.isTypeSupported(mime)) {
        stop('Gerät meldet keine MSE-Unterstützung für H.264/AAC.'); return;
      }
      if (typeof item.Id !== 'string' || !id.test(item.Id)) { stop('Ungültiger Titel.'); return; }
      waiting();
      request('/Items/' + item.Id + '/PlaybackInfo', null, {
        UserId: client.user.Id, EnableDirectPlay: false, EnableDirectStream: false,
        EnableTranscoding: true, AllowVideoStreamCopy: false, AllowAudioStreamCopy: false,
        MaxStreamingBitrate: 3128000, MaxAudioChannels: 2, SubtitleStreamIndex: -1,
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
        options.mediaSourceId = source.Id;
        options.playSessionId = info.PlaySessionId;
        request(base + 'main.m3u8', 'text', null, attach);
      });
    }
    video.onerror = function () { stop('Videofehler ' + (video.error ? video.error.code : '?') + ' (H.264/AAC).'); };
    video.onended = function () { stop(); };
    video.onwaiting = waiting;
    video.onplaying = function () {
      if (closed) return;
      root.clearTimeout(watchdog);
      show('Wiedergabe');
      report(started ? '/Progress' : ''); started = true;
    };
    video.onpause = function () {
      if (closed || video.ended) return;
      root.clearTimeout(watchdog); show('Pause');
      if (started) report('/Progress');
    };
    video.ontimeupdate = function () {
      if (closed || !started) return;
      if (Date.now() - lastReport >= 10000) report('/Progress');
      pump();
    };
    function key(code, name) {
      if (code === 8 || code === 27 || code === 461 || code === 178 || /^(Escape|Backspace|BrowserBack|Back|MediaStop)$/.test(name)) {
        stop(); return true;
      }
      var toggle = code === 13 || code === 179 || name === 'Enter' || name === 'MediaPlayPause';
      var skip = code === 37 || code === 39 || name === 'ArrowLeft' || name === 'ArrowRight';
      if (!toggle && !skip) return false;
      if (!initialized || target !== null || seekTo !== null) return true;
      if (toggle) {
        if (video.paused) play(); else video.pause();
      } else {
        var delta = code === 37 || name === 'ArrowLeft' ? -10 : 10;
        var position = Math.max(0, Math.min(playlist.duration - 0.1, video.currentTime + delta));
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
      }
      return true;
    }
    return { open: open, key: key, stop: stop };
  };
}(window));
