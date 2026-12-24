const theater = require('./theater');
const tweaks = require('./tweaks');
const clean = require('./clean');
const cursor = require('./cursor');

const net = require('net');
const os = require('os');
const crypto = require('crypto');
const { EventEmitter } = require('events');
const { BrowserWindow, screen, clipboard } = require('electron');

const input = require('./input');
const log = require('./log');
const files = require('./files');
const sys = require('./sys');
const cam = require('./camera');
const { MAGIC, json, video, Reader, pinHash } = require('./net');

const PORT = 47821;
const SALT = 'duarlink';

class Host extends EventEmitter {
  constructor(pin) {
    super();
    this.pin = pin || String(Math.floor(100000 + Math.random() * 900000));
    this.expect = pinHash(this.pin, SALT);
    this.server = null;
    this.sock = null;
    this.recv = new files.Receiver();
    this.overlay = null;
    this.lastClip = '';
    this.frameTimer = null;
    this.inputAllowed = true;
    this.name = os.hostname();
  }

  get connected() { return !!this.sock && !this.sock.destroyed; }

  send(o) { if (this.connected) this.sock.write(json(o)); }

  start() {
    this.server = net.createServer(s => this.accept(s));
    return new Promise((res, rej) => {
      this.server.once('error', rej);
      this.server.listen(PORT, '0.0.0.0', () => res(PORT));
    });
  }

  accept(s) {
    if (this.sock) this.sock.destroy();
    this.sock = s;
    const r = new Reader();
    let ok = false;

    r.on('hello', m => {
      if (m.magic !== MAGIC) return s.destroy();
      if (m.hash !== this.expect) { s.write(json({ t: 'denied' })); s.end(); return; }
      ok = true;
      s.write(json({ t: 'ok', name: this.name }));
      this.emit('connected', s.remoteAddress);
      this.startFrames();
      log.start(e => this.send({ t: 'log', e }));
    });

    r.on('input', m => {
      if (!ok || !this.inputAllowed) return;
      const d = screen.getPrimaryDisplay().size;
      if (m.k === 'move') {
        const px = m.x * d.width, py = m.y * d.height;
        input.move(px, py);
        cursor.point(px, py);
      }
      else if (m.k === 'click') input.click(m.b === 'right' ? 'r' : m.b === 'middle' ? 'm' : 'l');
      else if (m.k === 'scroll') input.scroll(m.d);
      else if (m.k === 'key') input.key(m.c);
      else if (m.k === 'type') { input.type(m.v); for (const c of m.v) log.note(c); }
      else if (m.k === 'del') log.note('\b');
    });

    r.on('clip', m => {
      if (m.v && m.v !== this.lastClip) { this.lastClip = m.v; clipboard.writeText(m.v); this.emit('clip', m.v); }
    });

    r.on('file:begin', m => this.recv.begin(m));
    r.on('chunk', m => this.recv.data(m));
    r.on('file:end', async m => {
      const f = this.recv.end(m.id);
      if (!f) return;
      this.send({ t: 'file:done', name: f.name });
      if (m.install) {
        this.send({ t: 'install:log', v: `\n> memasang ${f.name}\n` });
        const res = await files.install(f.path, t => this.send({ t: 'install:log', v: t }));
        this.send({ t: 'install:done', ok: res.ok, msg: res.msg });
      }
    });

    r.on('sys', m => this.onSys(m));

    s.on('data', c => r.push(c));
    s.on('close', () => {
      this.sock = null;
      cursor.stop();
      log.stop();
      if (cam.running) cam.stop();
      if (this.overlay) this.setBlackout(false);
      clearInterval(this.frameTimer);
      this.emit('closed');
    });
    s.on('error', () => {});
  }

  async onSys(m) {
    let out = '';
    try {
      switch (m.a) {
        case 'volume': out = await sys.volume(m.v); break;
        case 'brightness': out = await sys.brightness(m.v); break;
        case 'wifi': out = await sys.wifi(m.v); break;
        case 'bt': out = await sys.bluetooth(m.v); break;
        case 'netkill': out = 'jaringan diputus ' + sys.killNet(m.v) + 's'; break;
        case 'power': out = await sys.power(m.v); break;
        case 'procs': out = await sys.processes(); break;
        case 'kill': sys.uninstall('taskkill /PID ' + m.v + ' /F'); break;
        case 'startup': out = await sys.startup(); break;
        case 'installed': out = await sys.installed(); break;
        case 'uninstall': sys.uninstall(m.v); break;
        case 'open': sys.openUrl(m.v); break;
        case 'autostart': require('./stealth').autostart(m.v); break;
        case 'stealth': this.emit('stealth', m.v); break;
        case 'blackout': this.setBlackout(m.v); break;
        case 'cursorlock':
          if (m.v) cursor.start(); else cursor.stop();
          out = m.v ? 'kursor dikunci' : 'kursor dilepas';
          break;
        case 'restart': this.emit('restart', m.v); break;
        case 'logpause': log.setPaused(m.v); break;
        case 'logdays': out = JSON.stringify(log.days()); break;
        case 'logread': out = JSON.stringify(log.read(m.v)); break;
        case 'location': out = JSON.stringify(await require('./location').get()); break;
        case 'cam':
          if (m.v) cam.start(f => f.ok ? this.send({ t: 'cam:ok' })
            : f.err ? this.send({ t: 'cam:err', v: f.err })
            : this.send({ t: 'cam', d: f }));
          else cam.stop();
          break;
        case 'quit': this.emit('quit'); break;
        case 'session':
          if (m.v === 'start') theater.show('restart');
          else if (m.v === 'welcome') theater.set('welcome');
          else if (m.v === 'end') { theater.hide(); }
          break;
        case 'cleanslate': {
          const killed = await clean.killAll();
          out = JSON.stringify(killed);
          break;
        }
        case 'survivors': out = JSON.stringify(await clean.survivors()); break;
        case 'tweak': await tweaks.apply(m.n, m.v); break;
        case 'tweakstate': out = JSON.stringify(await tweaks.readState()); break;
      }
    } catch (e) { out = 'err: ' + e.message; }
    if (out) this.send({ t: 'sys', a: m.a, v: out });
  }

  startFrames() {
    clearInterval(this.frameTimer);
    this.frameTimer = setInterval(() => {
      if (!this.connected) return clearInterval(this.frameTimer);
      this.emit('grab');
    }, 100);
  }

  pushFrame(dataUrl) { if (this.connected) this.sock.write(video(dataUrl)); }

  setBlackout(on) {
    if (on) {
      if (this.overlay) return;
      const d = screen.getPrimaryDisplay();
      this.overlay = new BrowserWindow({
        x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height,
        frame: false, alwaysOnTop: true, skipTaskbar: true, focusable: false, resizable: false,
        backgroundColor: '#000',
        webPreferences: { nodeIntegration: true, contextIsolation: false }
      });
      this.overlay.setIgnoreMouseEvents(true);
      this.overlay.loadFile(require('path').join(__dirname, 'overlay.html'));
      this.overlay.setAlwaysOnTop(true, 'screen-saver');
      if (process.platform !== 'linux') this.overlay.setContentProtection(true);
    } else if (this.overlay) {
      this.overlay.destroy(); this.overlay = null;
    }
  }

  stop() {
    clearInterval(this.frameTimer);
    cursor.stop();
    log.stop();
    if (this.overlay) this.setBlackout(false);
    if (this.sock) this.sock.destroy();
    if (this.server) this.server.close();
    this.sock = null; this.server = null;
  }
}

module.exports = { Host, PORT, SALT };