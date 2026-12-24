(function (root) {
  'use strict';
  function failure(code, message, status) {
    var error = new Error(message);
    error.code = code;
    error.status = status || 0;
    return error;
  }
  function normalize(value) {
    if (typeof value !== 'string' || /[\s\\\\?#@%]/.test(value)) {
      throw failure('url', 'Nur eine HTTP(S)-Serveradresse ohne Zugangsdaten, Query oder Fragment eingeben.');
    }
    var match = /^(https?):\/\/([a-z0-9.-]+|\[[a-f0-9:]+\])(?::([0-9]+))?(\/[^?#]*)?$/i.exec(value);
    if (!match || (match[3] && (+match[3] < 1 || +match[3] > 65535)) ||
        /(?:^|\/)\.{1,2}(?:\/|$)/.test(match[4] || '')) {
      throw failure('url', 'Ungültige Serveradresse.');
    }
    return value.replace(/\/+$/, '');
  }
  function query(values) {
    var parts = [];
    Object.keys(values || {}).forEach(function (key) {
      if (values[key] !== undefined && values[key] !== null) {
        parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(values[key]));
      }
    });
    return parts.length ? '?' + parts.join('&') : '';
  }
  function quoted(value) {
    return String(value).replace(/[\r\n"\\\\]/g, '');
  }
  function Jellyfin(base, deviceId) {
    this.base = normalize(base);
    this.deviceId = quoted(deviceId);
    this.token = '';
    this.user = null;
  }
  Jellyfin.normalize = normalize;
  Jellyfin.prototype.request = function (method, path, values, body, callback, publicRequest, responseType) {
    if (!/^\/[A-Za-z0-9_{}\/-]+(?:\.(?:mp4|m3u8))?$/.test(path) || path.indexOf('//') !== -1) {
      throw failure('path', 'Ungültiger API-Pfad.');
    }
    if (!publicRequest && !/^https:\/\//i.test(this.base)) {
      callback(failure('url', 'Anmeldung und Wiedergabe erfordern HTTPS.'));
      return null;
    }
    var self = this;
    var xhr = new root.XMLHttpRequest();
    var finished = false;
    function done(error, data) {
      if (finished) return;
      finished = true;
      callback(error, data);
    }
    xhr.open(method, self.base + path + query(values), true);
    xhr.timeout = responseType ? 30000 : 12000;
    if (responseType) xhr.responseType = responseType;
    if (!publicRequest) {
      var auth = 'MediaBrowser Client="Jellyfin Firefox OS", Device="Panasonic TV", DeviceId="' +
        self.deviceId + '", Version="0.6.10"';
      if (self.token) auth += ', Token="' + quoted(self.token) + '"';
      xhr.setRequestHeader('Authorization', auth);
    }
    if (body !== null) xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.onload = function () {
      if (xhr.status < 200 || xhr.status >= 300) {
        done(failure('http', 'Serverantwort HTTP ' + xhr.status, xhr.status));
        return;
      }
      if (responseType) { done(null, xhr.response); return; }
      var data = null;
      try { data = xhr.responseText ? JSON.parse(xhr.responseText) : null; }
      catch (e) { done(failure('json', 'Keine Jellyfin-JSON-Antwort. Proxy oder Anmeldeseite prüfen.')); return; }
      done(null, data);
    };
    xhr.onerror = function () { done(failure('network', 'Keine Serverantwort lesbar. Ursache unbekannt (Netzwerk, Zertifikat oder CORS). Serveradresse und TV-Uhrzeit prüfen.')); };
    xhr.ontimeout = function () { done(failure('timeout', 'Zeitüberschreitung bei der Serveranfrage.')); };
    xhr.onabort = function () { done(failure('abort', 'Anfrage abgebrochen.')); };
    try { xhr.send(body === null ? null : JSON.stringify(body)); }
    catch (e) { done(failure('network', 'Anfrage konnte nicht gesendet werden.')); }
    return xhr;
  };
  Jellyfin.prototype.publicInfo = function (callback) {
    return this.request('GET', '/System/Info/Public', {}, null, function (error, info) {
      if (!error && (!info || typeof info.ProductName !== 'string' || !info.ProductName.trim())) {
        error = failure('json', 'Keine gültige Jellyfin-Serverantwort.');
      }
      callback(error, error ? null : info);
    }, true);
  };
  Jellyfin.prototype.get = function (path, values, callback) {
    return this.request('GET', path, values, null, callback);
  };
  Jellyfin.prototype.startQuickConnect = function (callback) {
    return this.request('POST', '/QuickConnect/Initiate', {}, null, function (error, ticket) {
      if (error && error.status === 401) error = failure('disabled', 'Quick Connect ist auf diesem Server deaktiviert.', 401);
      if (!error && (!ticket || typeof ticket.Code !== 'string' || !/^\d{6}$/.test(ticket.Code) ||
          typeof ticket.Secret !== 'string' || !ticket.Secret || ticket.Secret === ticket.Code)) {
        error = failure('auth', 'Unvollständige Quick-Connect-Antwort.');
      }
      callback(error, error ? null : ticket);
    });
  };
  Jellyfin.prototype.login = function (username, password, callback) {
    return authenticate(this, '/Users/AuthenticateByName', { Username: username, Pw: password }, callback);
  };
  Jellyfin.prototype.finishQuickConnect = function (secret, callback) {
    // Manual confirmation avoids putting the secret in the polling endpoint's URL.
    return authenticate(this, '/Users/AuthenticateWithQuickConnect', { Secret: secret }, callback);
  };
  function authenticate(self, path, body, callback) {
    return self.request('POST', path, {}, body,
      function (error, data) {
        if (!error && (!data || !data.User || !data.User.Id || typeof data.AccessToken !== 'string' || !data.AccessToken)) {
          error = failure('auth', 'Unvollständige Jellyfin-Anmeldung.');
        }
        if (!error) { self.token = data.AccessToken; self.user = data.User; }
        callback(error, data);
      });
  }
  Jellyfin.prototype.restore = function (token, callback) {
    var self = this;
    if (typeof token !== 'string' || !/^[a-z0-9._~-]{1,4096}$/i.test(token)) {
      callback(failure('auth', 'Ungültige gespeicherte Anmeldung.'));
      return null;
    }
    self.token = token; self.user = null;
    return self.get('/Users/Me', {}, function (error, user) {
      if (!error && (!user || typeof user.Id !== 'string' || !user.Id)) {
        error = failure('auth', 'Keine gültige Benutzerantwort vom Server.');
      }
      if (error) self.token = '';
      else self.user = user;
      callback(error);
    });
  };
  Jellyfin.prototype.logout = function (callback) {
    var request;
    try { request = this.request('POST', '/Sessions/Logout', {}, null, callback); }
    finally { this.token = ''; this.user = null; }
    return request;
  };
  root.Jellyfin = Jellyfin;
}(window));
