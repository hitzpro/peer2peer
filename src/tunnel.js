const { spawn } = require('child_process');
const { EventEmitter } = require('events');

class Tunnel extends EventEmitter {
  constructor(bin) { super(); this.bin = bin; this.proc = null; this.timer = null; }

  start(port, domain, token) {
    this.stop();
    if (!token) { this.emit('fail', 'authtoken ngrok belum diisi'); return; }
    if (!domain) { this.emit('fail', 'domain statis ngrok belum diisi'); return; }

    const args = ['http', String(port), '--log', 'stdout', '--log-format', 'json'];
    args.push('--authtoken', token, '--url', `https://${domain}`);

    try {
      this.proc = spawn(this.bin, args, { windowsHide: true });
    } catch (e) {
      this.emit('fail', 'ngrok tidak bisa dijalankan: ' + e.message);
      return;
    }

    this.proc.on('error', e => this.emit('fail', 'gagal spawn ngrok: ' + e.message));

    this.proc.stdout.on('data', d => {
      for (const l of String(d).split('\n')) {
        if (!l.trim()) continue;
        try {
          const j = JSON.parse(l);
          if (j.url && /^https:/.test(j.url)) { clearTimeout(this.timer); this.emit('url', j.url.replace(/\/$/, '')); }
        } catch {}
      }
    });

    this.proc.stderr.on('data', d => {
      const t = String(d).trim();
      if (!t) return;
      const m = t.match(/ERR_NGROK_\d+/);
      if (m) { clearTimeout(this.timer); this.emit('fail', m[0] + ' — ' + t.split('\n')[0].slice(0, 160)); }
    });

    this.proc.on('exit', c => { clearTimeout(this.timer); this.proc = null; this.emit('down', c); });

    this.timer = setTimeout(() => this.emit('fail', 'tidak ada URL setelah 25 detik'), 25000);
  }

  stop() {
    clearTimeout(this.timer);
    if (this.proc) { try { this.proc.kill(); } catch {} }
    this.proc = null;
  }
}

module.exports = Tunnel;