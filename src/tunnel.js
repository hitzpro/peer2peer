const { spawn } = require('child_process');
const { EventEmitter } = require('events');

class Tunnel extends EventEmitter {
  constructor(bin) { super(); this.bin = bin; this.proc = null; }

  start(port, domain, token) {
    const args = ['http', String(port), '--log', 'stdout', '--log-format', 'json'];
    if (token) args.push('--authtoken', token);
    if (domain) args.push('--url', `https://${domain}`);
    this.proc = spawn(this.bin, args, { windowsHide: true });
    this.proc.stdout.on('data', d => {
      for (const l of String(d).split('\n')) {
        if (!l.trim()) continue;
        try { const j = JSON.parse(l); if (j.url && /^https:/.test(j.url)) this.emit('url', j.url.replace(/\/$/, '')); } catch {}
      }
    });
    this.proc.on('exit', () => { this.proc = null; this.emit('down'); });
  }

  stop() { if (this.proc) this.proc.kill(); this.proc = null; }
}

module.exports = Tunnel;