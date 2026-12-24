const http = require('http');
const net = require('net');

const RELAY = 47831;

const head200 = [
  'HTTP/1.1 200 OK',
  'Content-Type: application/octet-stream',
  'Content-Length: 1000000000',
  'Cache-Control: no-store',
  'Connection: keep-alive',
  'X-Accel-Buffering: no',
  '', ''
].join('\r\n');

function bridge(req, res, isKnown) {
  const tok = String(req.headers['x-duar-token'] || '').trim();
  if (!tok) { res.writeHead(400, { 'Content-Type': 'text/plain' }); return res.end('token kosong\n'); }
  if (!isKnown(tok)) { res.writeHead(403, { 'Content-Type': 'text/plain' }); return res.end('token tidak dikenal\n'); }

  const up = net.connect(RELAY, '127.0.0.1');
  let buf = '', open = false;

  const onData = d => {
    buf += d.toString('latin1');
    const i = buf.indexOf('\n');
    if (i < 0) { if (buf.length > 4096) up.destroy(); return; }
    up.removeListener('data', onData);
    const line = buf.slice(0, i), rest = buf.slice(i + 1);
    if (line !== 'OK') {
      res.writeHead(409, { 'Content-Type': 'text/plain' }); res.end('relay menolak\n'); up.destroy(); return;
    }
    open = true;
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Length': '1000000000',
      'Cache-Control': 'no-store',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.flushHeaders();
    if (rest) res.write(Buffer.from(rest, 'latin1'));
    up.pipe(res);
    req.pipe(up);
  };

  up.on('data', onData);
  up.on('connect', () => { up.setNoDelay(true); up.write(`DUARAGENT ${tok}\n`); });
  up.on('error', () => { if (!open) { try { res.writeHead(502); res.end('relay mati\n'); } catch {} } });
  up.on('close', () => { if (open) { try { res.end(); } catch {} } });
  req.on('error', () => up.destroy());
  res.on('close', () => up.destroy());
}

function start(port, isKnown) {
  const srv = http.createServer((req, res) => bridge(req, res, isKnown));
  srv.keepAliveTimeout = 0;
  srv.headersTimeout = 0;
  srv.requestTimeout = 0;
  return new Promise((res, rej) => {
    srv.once('error', rej);
    srv.listen(port, '127.0.0.1', () => res(srv));
  });
}

module.exports = { start, RELAY, head200 };