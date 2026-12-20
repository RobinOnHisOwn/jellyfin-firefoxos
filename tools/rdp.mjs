// Firefox OS JSON packets are prefixed with their UTF-8 byte length, not JS string length.
export function transport(input, output, timeout = 30000) {
  let buffer = Buffer.alloc(0), pending;
  const controller = new AbortController();
  const { signal } = controller;

  function close(reason = Error('TV-Verbindung getrennt.')) {
    if (signal.aborted) return;
    if (pending) {
      clearTimeout(pending.timer);
      pending.reject(reason);
      pending = null;
    }
    controller.abort(reason);
  }

  function wait(actor, type) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => close(Error('Zeitüberschreitung: ' + type)), timeout);
      pending = {actor, type, resolve, reject, timer};
    });
  }

  const ready = wait('root', 'TV-Freigabe');
  input.on('end', () => close());
  input.on('close', () => close());
  input.on('error', () => close());
  output.on('error', () => close());
  input.on('data', chunk => {
    if (signal.aborted) return;
    buffer = Buffer.concat([buffer,chunk]);
    try {
      while (buffer.length) {
        const colon = buffer.indexOf(58);
        if (colon < 0 && buffer.length <= 8) return;
        if (colon < 1 || colon > 8) throw Error();
        const header = buffer.toString('latin1',0,colon);
        if (!/^[1-9]\d*$/.test(header) || Number(header) > 10000000) throw Error();
        const end = colon + 1 + Number(header);
        if (buffer.length < end) return;
        const packet = JSON.parse(buffer.toString('utf8',colon+1,end));
        buffer = buffer.subarray(end);
        if (typeof packet?.from !== 'string') throw Error();
        // Actor events may arrive between replies. Never print their payloads.
        if (!pending || packet.from !== pending.actor || packet.type) continue;
        const current = pending;
        pending = null;
        clearTimeout(current.timer);
        if (packet.error) current.reject(Error('TV lehnt Anfrage ab: ' + current.type));
        else current.resolve(packet);
      }
    } catch {
      close(Error('Ungültige TV-Antwort.'));
    }
  });

  async function call(to, type, args = {}) {
    signal.throwIfAborted();
    if (pending) throw Error('TV-Anfrage läuft bereits.');
    const packet = JSON.stringify({to, type, ...args});
    const reply = wait(to, type);
    output.write(Buffer.byteLength(packet) + ':' + packet);
    return reply;
  }
  return {ready, call, close, signal};
}
