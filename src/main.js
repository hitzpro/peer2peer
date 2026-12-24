const { app, BrowserWindow, ipcMain, screen, clipboard, session, desktopCapturer, Tray, Menu, nativeImage, dialog } = require('electron');
const path = require('path');
const net = require('net');
const fs = require('fs');
const { Host, PORT, SALT } = require('./host');
const { MAGIC, json, Reader, pinHash } = require('./net');
const screenMod = require('./screen');
const files = require('./files');
const client = require('./client');
const stealth = require('./stealth');
const discovery = require('./discovery');
const Relay = require('./relay');
const Tunnel = require('./tunnel');
const front = require('./front');
const targets = require('./targets');

let relay = null, tunnel = null, frontSrv = null, tunnelUrl = '', starting = false;
const settings = require('./settings');

const pin = () => {
  let p = settings.get('pin');
  if (!p) { p = String(Math.floor(100000 + Math.random() * 900000)); settings.set('pin', p); }
  return p;
};

const argv = process.argv.slice(1);
let win = null, tray = null, host = null, sock = null, mode = null;
let lastClip = '', retry = 0, stealthMode = argv.includes('--silent');

app.setAppUserModelId('com.yourname.duarlink');

const lanIp = () => { const os = require('os'); for (const l of Object.values(os.networkInterfaces())) for (const i of l || []) if (i.family === 'IPv4' && !i.internal) return i.address; return '127.0.0.1'; };
const toUi = (c, p) => win && !win.isDestroyed() && win.webContents.send(c, p);

function createWindow(show) {
  if (win) { show && win.show(); return; }
  win = new BrowserWindow({
    width: 1180, height: 760, minWidth: 940, minHeight: 600, backgroundColor: '#0b0d11', show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  if (process.env.DL_DEV) win.webContents.openDevTools({ mode: 'detach' });
  win.once('ready-to-show', () => show && win.show());
  win.on('close', e => { if (mode === 'host' && !app.__q) { e.preventDefault(); win.hide(); } });
}

/* ---------- mode host ---------- */
async function startHost(uiPin) {
  stopAll();
  if (uiPin) settings.set('pin', uiPin);
  mode = 'host';
  host = new Host(pin());
  host.on('connected', a => toUi('status', { state: 'connected', peer: a }));
  host.on('closed', () => toUi('status', { state: 'idle' }));
  host.on('clip', v => { lastClip = v; clipboard.writeText(v); toUi('clip', v); });
  host.on('log', e => toUi('log', e));
  host.on('sys', m => toUi('sys', m));
  host.on('install:log', v => toUi('install:log', v));
  host.on('install:done', m => toUi('install:done', m));
  host.on('file:done', m => toUi('file:done', m));
  host.on('grab', async () => {
    const s = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1280, height: 720 } });
    if (s[0]) host.pushFrame(s[0].thumbnail.toDataURL('image/jpeg', 60));
  });
  host.on('quit', () => { app.__q = true; app.quit(); });
  host.on('stealth', v => { stealthMode = v; win && win.setSkipTaskbar(v); if (v) { tray && tray.destroy(); tray = null; } else makeTray(); });

  await host.start();
  discovery.start(() => ({ ip: lanIp(), port: PORT, pin: host.pin }));
  if (!stealthMode) makeTray();
  toUi('host:ready', { ip: lanIp(), port: PORT, pin: host.pin });
  toUi('pin', host.pin);
}

/* ---------- mode kontrol LAN ---------- */
function startControl(h, p) {
  stopAll(); mode = 'control'; retry = 0;
  if (!win) createWindow(true);
  dial(h, p);
}

function dial(h, p) {
  sock = net.connect(PORT, h);
  const r = new Reader();
  r.on('ok', m => {
    retry = 0;
    toUi('status', { state: 'connected', peer: h, name: m.name });
    if (win.webContents.getURL().indexOf('viewer.html') < 0) win.loadFile(path.join(__dirname, 'ui', 'viewer.html'));
  });
  r.on('denied', () => { toUi('status', { state: 'error', msg: 'PIN salah' }); sock.destroy(); });
  r.on('bin', m => { if (m.type === 1) toUi('frame', m.body.toString('utf8')); });
  r.on('cam', m => toUi('cam', m.d));
  r.on('cam:ok', () => toUi('cam:ok'));
  r.on('cam:err', m => toUi('cam:err', m.v));
  r.on('clip', m => { lastClip = m.v; clipboard.writeText(m.v); toUi('clip', m.v); });
  r.on('log', m => toUi('log', m.e));
  r.on('sys', m => toUi('sys', m));
  r.on('install:log', m => toUi('install:log', m.v));
  r.on('install:done', m => toUi('install:done', m));
  r.on('file:done', m => toUi('file:done', m));
  sock.on('connect', () => sock.write(json({ t: 'hello', magic: MAGIC, hash: pinHash(p, SALT) })));
  sock.on('data', c => r.push(c));
  sock.on('error', e => toUi('status', { state: 'error', msg: e.code || 'gagal' }));
  sock.on('close', () => {
    sock = null; toUi('status', { state: 'reconnect' });
    if (mode === 'control' && retry < 40) { retry++; setTimeout(() => dial(h, p), 2500); }
  });
}

function stopAll() {
  if (sock) { sock.destroy(); sock = null; }
  if (host) { host.stop(); host = null; }
  discovery.stop();
  if (tray) { tray.destroy(); tray = null; }
}

function makeTray() {
  if (tray) return;
  let img; try { img = nativeImage.createFromPath(path.join(__dirname, '..', 'build', 'icon.png')).resize({ width: 16 }); } catch { img = nativeImage.createEmpty(); }
  tray = new Tray(img);
  tray.setToolTip('DuarLink — host aktif');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Panel', click: () => createWindow(true) },
    { label: 'Sembunyikan ikon', click: () => { stealthMode = true; win && win.setSkipTaskbar(true); tray.destroy(); tray = null; } },
    { type: 'separator' }, { label: 'Keluar', click: () => { app.__q = true; app.quit(); } }
  ]));
}

/* ---------- IPC ---------- */
ipcMain.handle('sources', () => screenMod.listSources());
ipcMain.handle('net', () => ({ ip: lanIp(), port: PORT }));
ipcMain.handle('pick', async () => (await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'] })).filePaths || []);
ipcMain.handle('dir', async () => (await dialog.showOpenDialog(win, { properties: ['openDirectory'] })).filePaths?.[0] || null);
ipcMain.handle('grab-frame', async (_e, id) => {
  const s = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1280, height: 720 } });
  const src = s.find(x => x.id === id) || s[0];
  return src ? src.thumbnail.toDataURL('image/jpeg', 60) : null;
});
ipcMain.handle('autostart', () => stealth.isAutostart());
ipcMain.handle('client:has', () => fs.existsSync(client.bundled()));
ipcMain.handle('client:gen', async (_e, d) => {
  const p = pin();
  return client.generate(d.dir, d.host || d.ip, d.port, p, d.label, d.token);
});
ipcMain.handle('client:qr', async (_e, ip, port, p) => client.qr(client.payload(ip, port, p)));

ipcMain.on('host:start', (_e, p) => startHost(p));
ipcMain.on('control:start', (_e, d) => startControl(d.host, d.pin));
ipcMain.on('stop', () => { stopAll(); mode = null; toUi('status', { state: 'idle' }); });
ipcMain.on('panel', () => {
  stopAll(); mode = null;
  if (win && !win.isDestroyed()) win.loadFile(path.join(__dirname, 'ui', 'index.html'));
});
ipcMain.on('frame', (_e, d) => sock && sock.writable && sock.write(require('./net').video(d)));
ipcMain.on('input', (_e, m) => sock && sock.writable && sock.write(json({ t: 'input', ...m })));
ipcMain.on('clip', (_e, v) => { if (v && v !== lastClip) { lastClip = v; sock && sock.writable && sock.write(json({ t: 'clip', v })); } });
ipcMain.on('sys', (_e, m) => sock && sock.writable && sock.write(json({ t: 'sys', ...m })));
ipcMain.on('overlay:move', (_e, x, y) => {
  if (!sock) return;
  const d = screen.getPrimaryDisplay().size;
  sock.write(json({ t: 'input', k: 'move', x: x / d.width, y: y / d.height }));
});
ipcMain.on('overlay:click', (_e, b) => sock && sock.write(json({ t: 'input', k: 'click', b: b === 2 ? 'right' : b === 1 ? 'middle' : 'left' })));
ipcMain.on('overlay:scroll', (_e, d) => sock && sock.write(json({ t: 'input', k: 'scroll', d })));
ipcMain.handle('push', async (_e, { paths, install }) => {
  if (!sock) return [];
  const out = [];
  for (const p of paths) {
    try {
      const r = await files.send(sock, p, (prog, name) => toUi('file:progress', { name, prog }));
      sock.write(json({ t: 'file:end', id: r.id, install: !!install }));
      out.push(r.name);
    } catch (e) { toUi('file:error', { name: path.basename(p), msg: e.message }); }
  }
  return out;
});

const safe = fn => async (...a) => { try { return { ok: true, v: await fn(...a) }; } catch (e) { return { ok: false, msg: e.message }; } };

ipcMain.handle('svc:start', safe(async () => await startService()));
ipcMain.handle('svc:stop', safe(async () => { await stopService(); return true; }));
ipcMain.handle('svc:url', () => tunnelUrl);
ipcMain.handle('t:list', () => targets.list());
ipcMain.handle('t:stat', () => (relay ? relay.onlineTokens() : []));
ipcMain.handle('t:add', safe((_e, n) => ({ ...targets.add(n), pin: pin() })));
ipcMain.handle('t:del', (_e, id) => { targets.remove(id); return true; });
ipcMain.on('t:open', (_e, tok) => controlTarget(tok));
ipcMain.handle('cfg:get', (_e, k) => settings.get(k));
ipcMain.handle('cfg:set', (_e, k, v) => { settings.set(k, v); return true; });

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(true));
  if (argv.includes('--host')) { stealthMode = true; startHost(); }
  else createWindow(true);
  app.on('activate', () => createWindow(true));

  const dom = settings.get('domain'), tok = settings.get('authtoken');
  if (dom && tok) startService().catch(() => {});
});
app.on('window-all-closed', () => { if (mode !== 'host' && process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { app.__q = true; stopAll(); });

async function stopService() {
  if (frontSrv) { frontSrv.close(); frontSrv = null; }
  if (tunnel) { tunnel.stop(); tunnel = null; }
  if (relay) { relay.stop(); relay = null; }
  tunnelUrl = ''; starting = false;
  toUi('tunnel', '');
}

async function startService() {
  if (tunnelUrl) return tunnelUrl;
  if (starting) return starting;
  starting = startServiceInner().finally(() => { starting = null; });
  return starting;
}

async function startServiceInner() {
  const bin = [
    path.join(process.resourcesPath || '', 'bin', 'ngrok.exe'),
    path.join(__dirname, '..', 'build', 'bin', 'ngrok.exe')
  ].find(p => p && fs.existsSync(p));
  if (!bin) throw new Error('ngrok.exe tidak ditemukan di paket');

  if (!relay) {
    relay = new Relay(targets.adminKey());
    relay.on('online', t => toUi('t:online', { id: t.id, token: t.token, name: t.name }));
    relay.on('offline', tok => toUi('t:offline', tok));
    relay.on('unpaired', () => toUi('t:unpaired'));
    try { await relay.start(front.RELAY); }
    catch (e) { relay = null; throw new Error(e.code === 'EADDRINUSE' ? 'port 47831 dipakai proses lain' : e.message); }
  }

  if (!frontSrv) {
    try { frontSrv = await front.start(47830, tok => !!targets.byToken(tok)); }
    catch (e) { throw new Error(e.code === 'EADDRINUSE' ? 'port 47830 dipakai — app versi lama masih jalan? tutup dulu' : e.message); }
  }

  if (tunnel) { tunnel.stop(); tunnel = null; }
  tunnel = new Tunnel(bin);
  tunnel.on('url', u => { tunnelUrl = u; toUi('tunnel', u); });
  tunnel.on('fail', m => toUi('tunnel:fail', m));
  tunnel.on('down', c => { tunnelUrl = ''; toUi('tunnel', ''); toUi('tunnel:fail', 'ngrok berhenti (kode ' + c + ')'); });

  await new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('ngrok tidak memberi URL dalam 30 detik')), 30000);
    tunnel.once('url', u => { clearTimeout(to); res(u); });
    tunnel.once('fail', m => { clearTimeout(to); rej(new Error(m)); });
    tunnel.start(47830, settings.get('domain') || '', settings.get('authtoken') || '');
  });

  return tunnelUrl;
}

function controlTarget(token) {
  stopAll(); mode = 'control';
  if (!win) createWindow(true);
  const s = net.connect(front.RELAY, '127.0.0.1');
  sock = s;
  let phase = 0, buf = '';
  const r = new Reader();

  const onData = d => {
    buf += d.toString('latin1');
    if (!buf.includes('\n')) return;
    const line = buf.slice(0, buf.indexOf('\n'));
    buf = buf.slice(buf.indexOf('\n') + 1);
    if (phase === 0 && line === 'OK') { phase = 1; s.write(`SELECT ${token}\n`); }
    else if (phase === 1 && line === 'PAIRED') {
      phase = 2;
      if (win.webContents.getURL().indexOf('viewer.html') < 0) win.loadFile(path.join(__dirname, 'ui', 'viewer.html'));
      s.removeListener('data', onData);
      s.on('data', x => r.push(x));
      if (buf) { r.push(Buffer.from(buf, 'latin1')); buf = ''; }
      s.write(json({ t: 'hello', magic: MAGIC, hash: pinHash(pin(), SALT) }));
    }
    else if (phase === 1 && line === 'NOPEER') { toUi('status', { state: 'error', msg: 'target sedang offline' }); s.destroy(); }
  };

  r.on('ok', () => toUi('status', { state: 'connected' }));
  r.on('denied', () => toUi('status', { state: 'error', msg: 'PIN salah' }));
  r.on('bin', m => { if (m.type === 1) toUi('frame', m.body.toString('utf8')); });
  r.on('cam', m => toUi('cam', m.d));
  r.on('cam:ok', () => toUi('cam:ok'));
  r.on('cam:err', m => toUi('cam:err', m.v));
  r.on('clip', m => { lastClip = m.v; clipboard.writeText(m.v); toUi('clip', m.v); });
  r.on('log', m => toUi('log', m.e));
  r.on('sys', m => toUi('sys', m));
  r.on('install:log', m => toUi('install:log', m.v));
  r.on('install:done', m => toUi('install:done', m));
  r.on('file:done', m => toUi('file:done', m));

  s.on('connect', () => s.write(`DUARADMIN ${targets.adminKey()}\n`));
  s.on('data', onData);
  s.on('close', () => { sock = null; toUi('status', { state: 'idle' }); });
  s.on('error', () => {});
}

process.on('uncaughtException', e => toUi('fatal', e.stack || e.message));
process.on('unhandledRejection', e => toUi('fatal', String((e && e.stack) || e)));