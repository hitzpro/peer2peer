const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { app } = require('electron');
const { json, chunk } = require('./net');

const SIZE = 64 * 1024;
const inbox = () => { const d = path.join(app.getPath('userData'), 'incoming'); fs.mkdirSync(d, { recursive: true }); return d; };

const drain = s => new Promise(r => s.once('drain', r));

async function send(sock, file, onProgress) {
  const id = crypto.randomBytes(6).toString('hex');
  const st = fs.statSync(file);
  const name = path.basename(file);
  sock.write(json({ t: 'file:begin', id, name, size: st.size }));
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.alloc(SIZE);
  let seq = 0, off = 0;
  while (off < st.size) {
    const n = fs.readSync(fd, buf, 0, SIZE, off);
    if (!n) break;
    sock.write(chunk(id, seq++, buf.subarray(0, n)));
    off += n;
    onProgress && onProgress(off / st.size, name);
    if (sock.writableLength > (4 << 20)) await drain(sock);
  }
  fs.closeSync(fd);
  sock.write(json({ t: 'file:end', id }));
  return { id, path: file, name };
}

class Receiver {
  constructor() { this.jobs = new Map(); }
  begin(meta) {
    const target = path.join(inbox(), meta.name.replace(/[\\/:*?"<>|]/g, '_'));
    const fd = fs.openSync(target, 'w');
    this.jobs.set(meta.id, { ...meta, fd, target, seq: 0, got: 0 });
  }
  data({ id, seq, data }) {
    const j = this.jobs.get(id);
    if (!j || seq !== j.seq) return;
    fs.writeSync(j.fd, data);
    j.seq++; j.got += data.length;
  }
  end(id) {
    const j = this.jobs.get(id);
    if (!j) return null;
    fs.closeSync(j.fd);
    this.jobs.delete(id);
    return { path: j.target, name: j.name };
  }
}

function argsFor(file) {
  const e = path.extname(file).toLowerCase();
  if (e === '.msi') return { cmd: 'msiexec.exe', args: ['/i', file, '/qn', '/norestart'] };
  if (e === '.msix' || e === '.appx') return { cmd: 'powershell', args: ['-NoProfile', '-Command', `Add-AppxPackage -Path "${file}"`] };
  if (e === '.exe') return { cmd: file, args: ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/S'] };
  if (e === '.pkg') return { cmd: 'installer', args: ['-pkg', file, '-target', '/'] };
  if (e === '.dmg') return { cmd: 'sh', args: ['-c', `h=$(mktemp -d); hdiutil attach "${file}" -mountpoint "$h" -nobrowse -quiet; cp -R "$h"/*.app /Applications/ 2>/dev/null; hdiutil detach "$h" -quiet`] };
  if (e === '.deb') return { cmd: 'sh', args: ['-c', `dpkg -i "${file}" || apt-get install -y -f`] };
  if (e === '.appimage') return { cmd: 'sh', args: ['-c', `chmod +x "${file}" && "${file}" --appimage-extract-and-run &`] };
  return null;
}

function install(file, onData) {
  const spec = argsFor(file);
  if (!spec) return Promise.resolve({ ok: false, msg: 'format tidak dikenal' });
  return new Promise(resolve => {
    const p = spawn(spec.cmd, spec.args, { detached: true, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, shell: process.platform === 'win32' });
    p.stdout.on('data', d => onData && onData(d.toString()));
    p.stderr.on('data', d => onData && onData(d.toString()));
    p.on('error', e => resolve({ ok: false, msg: e.message }));
    p.on('close', c => resolve({ ok: c === 0, msg: 'exit ' + c }));
    p.unref();
  });
}

module.exports = { send, Receiver, install, inbox };