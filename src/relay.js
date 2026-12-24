const net = require('net');
const { EventEmitter } = require('events');

class Relay extends EventEmitter {
  constructor(key) { super(); this.key = key; this.server = null; this.admin = null; this.agents = new Map(); this.pair = null; }

  start(port = 47831) {
    this.server = net.createServer(s => this.attach(s));
    return new Promise((res, rej) => {
      this.server.once('error', rej);
      this.server.listen(port, '127.0.0.1', () => res(port));
    });
  }

  attach(s) {
    s.setNoDelay(true);
    s._mode = 'line'; s._buf = ''; s._role = null; s._token = null;
    s.on('data', d => this.onData(s, d));
    s.on('close', () => this.drop(s));
    s.on('error', () => this.drop(s));
  }

  peerOf(s) { return s._role === 'admin' ? this.pair && this.pair.agent : this.pair && this.pair.admin; }

  onData(s, d) {
    if (s._mode === 'raw') { const o = this.peerOf(s); if (o && o.writable) o.write(d); return; }
    s._buf += d.toString('latin1');
    let i;
    while ((i = s._buf.indexOf('\n')) >= 0) {
      const line = s._buf.slice(0, i); s._buf = s._buf.slice(i + 1);
      this.onLine(s, line);
      if (s._mode === 'raw') {
        if (s._buf) { const o = this.peerOf(s); if (o) o.write(Buffer.from(s._buf, 'latin1')); s._buf = ''; }
        return;
      }
    }
  }

  onLine(s, line) {
    const [cmd, arg] = line.split(' ');

    if (cmd === 'DUARADMIN') {
      if (arg !== this.key) return s.destroy();
      if (this.admin) this.admin.destroy();
      this.admin = s; s._role = 'admin';
      s.write('OK\n');
      return;
    }

    if (cmd === 'DUARAGENT') {
      const t = require('./targets').byToken(arg);
      if (!t) return s.destroy();
      s._role = 'agent'; s._token = t.token;
      const old = this.agents.get(t.token);
      if (old) old.destroy();
      this.agents.set(t.token, s);
      s.write('OK\n');
      this.emit('online', t);
      return;
    }

    if (cmd === 'LIST') {
      return s.write(JSON.stringify([...this.agents.keys()].map(tok => {
        const t = require('./targets').byToken(tok);
        return { id: t && t.id, name: t && t.name, token: tok };
      })) + '\n');
    }

    if (cmd === 'SELECT') {
      const agent = this.agents.get(arg);
      if (!agent) return s.write('NOPEER\n');
      this.unpair();
      this.pair = { admin: s, agent, token: arg };
      s._mode = 'raw'; agent._mode = 'raw';
      s._buf = ''; agent._buf = '';
      s.write('PAIRED\n'); agent.write('PAIRED\n');
      this.emit('paired', arg);
      return;
    }

    if (cmd === 'PING') return s.write('PONG\n');
  }

  unpair() {
    if (!this.pair) return;
    const { admin, agent } = this.pair;
    this.pair = null;
    for (const s of [admin, agent]) if (s && !s.destroyed) s.destroy();
    this.emit('unpaired');
  }

  drop(s) {
    if (s._role === 'agent' && s._token) {
      if (this.agents.get(s._token) === s) { this.agents.delete(s._token); this.emit('offline', s._token); }
      if (this.pair && this.pair.agent === s) this.unpair();
    }
    if (s === this.admin) { this.admin = null; this.unpair(); }
  }

  onlineTokens() { return [...this.agents.keys()]; }

  stop() {
    this.unpair();
    for (const s of this.agents.values()) { try { s.destroy(); } catch {} }
    this.agents.clear();
    if (this.admin) { try { this.admin.destroy(); } catch {} this.admin = null; }
    if (this.server) this.server.close();
    this.server = null;
  }
}

module.exports = Relay;