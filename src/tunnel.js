const { spawn } = require('child_process');
const { EventEmitter } = require('events');

const normDomain = raw => {
  let d = String(raw || '').trim().toLowerCase();
  d = d.replace(/^[a-z]+:\/\//, '').replace(/\/.*$/, '').replace(/:\d+$/, '');
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) ? d : '';
};

const HINT = {
  ERR_NGROK_105: 'format domain salah — tulis tanpa https:// dan tanpa path',
  ERR_NGROK_108: 'sesi ngrok lain masih jalan — tutup dulu atau restart aplikasi',
  ERR_NGROK_320: 'domain tidak terdaftar di akun pemilik token ini',
  ERR_NGROK_4018: 'authtoken salah atau sudah dicabut',
  ERR_NGROK_8012: 'tidak bisa menyambung ke ngrok — cek internet/proxy'
};

class Tunnel extends EventEmitter {
  constructor(bin) { super(); this.bin = bin; this.proc = null; this.timer = null; this.url = ''; }

  start(port, domain, token) {
    this.stop();
    if (!token) { this.emit('fail', 'authtoken ngrok belum diisi'); return; }
    const dom = normDomain(domain);
    if (!dom) { this.emit('fail', 'domain ngrok tidak valid (contoh: xxxx.ngrok-free.dev)'); return; }

    const args = [
      'http', String(port),
      '--log', 'stdout', '--log-format', 'json',
      '--authtoken', token,
      '--domain', dom,
      '--request-header-add', 'ngrok-skip-browser-warning: 1',
      '--inspect', 'false'
    ];

    try { this.proc = spawn(this.bin, args, { windowsHide: true }); }
    catch (e) { this.emit('fail', 'ngrok tidak bisa dijalankan: ' + e.message); return; }

    this.proc.on('error', e => this.emit('fail', 'gagal spawn ngrok: ' + e.message));

    this.proc.stdout.on('data', d => {
      for (const l of String(d).split('\n')) {
        if (!l.trim()) continue;
        try {
          const j = JSON.parse(l);
          const u = j.url || (j.obj && j.obj.url);
          if (u && /^https:/.test(u)) { clearTimeout(this.timer); this.url = u.replace(/\/$/, ''); this.emit('url', this.url); }
        } catch {}
      }
    });

    this.proc.stderr.on('data', d => {
      const t = String(d).trim();
      const m = t.match(/ERR_NGROK_\d+/);
      if (m) { clearTimeout(this.timer); this.emit('fail', m[0] + ' — ' + (HINT[m[0]] || t.split('\n')[0].slice(0, 160))); }
    });

    this.proc.on('exit', c => { clearTimeout(this.timer); this.proc = null; this.url = ''; this.emit('down', c); });

    this.timer = setTimeout(() => this.emit('fail', 'tidak ada URL setelah 25 detik'), 25000);
  }

  stop() { clearTimeout(this.timer); this.url = ''; if (this.proc) { try { this.proc.kill(); } catch {} } this.proc = null; }
}

module.exports = Tunnel;
module.exports.normDomain = normDomain;