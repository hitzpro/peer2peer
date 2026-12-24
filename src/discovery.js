const dgram = require('dgram');

const PORT = 47822;
let sock = null;

function start(info) {
  if (sock) return;
  sock = dgram.createSocket('udp4');
  sock.on('message', (msg, r) => {
    if (msg.toString() !== 'DUAR?') return;
    const i = info();
    sock.send(Buffer.from(`DUAR|${i.ip}|${i.port}|${i.pin}|${i.name}`), r.port, r.address);
  });
  sock.on('error', () => {});
  sock.bind(PORT, () => { try { sock.setBroadcast(true); } catch {} });
}

function stop() { if (sock) { try { sock.close(); } catch {} sock = null; } }

module.exports = { start, stop, PORT };