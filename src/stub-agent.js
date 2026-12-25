const net = require('net');
const tls = require('tls');
const { MAGIC, json, Reader, pinHash, video } = require('../src/net');

const SALT = 'duarlink';
const [mode, a, b, c] = process.argv.slice(2);
const host = mode === '--ngrok' ? a : '127.0.0.1';
const port = mode === '--ngrok' ? 443 : 47830;
const token = mode === '--ngrok' ? b : a;
const pin = mode === '--ngrok' ? c : b;

if (!token || !pin) {
  console.log('pakai: node tools/stub-agent.js --local <token> <pin>');
  console.log('   atau: node tools/stub-agent.js --ngrok <host> <token> <pin>');
  process.exit(1);
}

const HEAD = `POST /agent HTTP/1.1\r\nHost: ${host}\r\nX-Duar-Token: ${token}\r\n`
  + `ngrok-skip-browser-warning: 1\r\nContent-Type: application/octet-stream\r\n`
  + `Content-Length: 1000000000\r\nConnection: keep-alive\r\n\r\n`;

const svg = t => {
  const x = (Date.now() / 12) % 560;
  const s = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360">`
    + `<rect width="640" height="360" fill="#101826"/>`
    + `<rect x="${x}" y="150" width="60" height="60" fill="#4f8cff"/>`
    + `<text x="20" y="40" fill="#e7ecf3" font-family="monospace" font-size="18">STUB ${t}</text></svg>`;
  return 'data:image/svg+xml;base64,' + Buffer.from(s).toString('base64');
};

let sock, r = null, ready = false, head = '', timer = null, n = 0;
const write = v => sock && !sock.destroyed && sock.write(v);

function start() {
  r = new Reader();
  r.on('hello', m => {
    if (m.magic !== MAGIC || m.hash !== pinHash(pin, SALT)) {
      console.log('hello DITOLAK (pin tidak cocok)');
      write(json({ t: 'denied' })); sock.end(); return;
    }
    console.log('hello ok — pin cocok, mulai kirim frame');
    write(json({ t: 'ok', name: 'stub' }));
    clearInterval(timer);
    timer = setInterval(() => write(video(svg(++n))), 200);
  });
  r.on('input', m => console.log('input', JSON.stringify(m)));
  r.on('clip', m => console.log('clip', m.v));
  r.on('sys', m => { console.log('sys', m.a, m.v); write(json({ t: 'sys', a: m.a, v: 'stub: ' + m.a })); });
  r.on('file:begin', m => console.log('file:begin', m.name, m.size));
  r.on('chunk', () => {});
  r.on('file:end', m => { console.log('file:end', m.id); write(json({ t: 'file:done', name: 'stub.bin' })); });
}

const onData = d => {
  if (!ready) {
    head += d.toString('latin1');
    const i = head.indexOf('\r\n\r\n');
    if (i < 0) return;
    const status = head.slice(0, head.indexOf('\r\n'));
    const rest = head.slice(i + 4); head = '';
    if (!/ 200 /.test(status)) { console.log('ditolak edge:', status); sock.destroy(); return; }
    ready = true;
    start();
    write(json({ t: 'hello', magic: MAGIC, hash: pinHash(pin, SALT), name: 'stub' }));
    if (rest) r.push(Buffer.from(rest, 'latin1'));
    return;
  }
  if (r) r.push(d);
};

if (mode === '--ngrok') {
  sock = tls.connect({ host, port, servername: host });
  sock.on('secureConnect', () => { console.log('TLS ok, kirim POST'); sock.write(HEAD); });
} else {
  sock = net.connect(port, host);
  sock.on('connect', () => { console.log('tersambung ke front lokal'); sock.write(HEAD); });
}

sock.setNoDelay(true);
sock.on('data', onData);
sock.on('error', e => console.log('error', e.code || e.message));
sock.on('close', () => { clearInterval(timer); console.log('tertutup'); process.exit(0); });
process.on('SIGINT', () => { try { sock.destroy(); } catch {} process.exit(0); });