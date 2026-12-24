const { BrowserWindow, ipcMain } = require('electron');
const path = require('path');

let win = null;
let sink = null;

ipcMain.on('cam:frame', (_e, d) => sink && sink(d));
ipcMain.on('cam:ok', () => sink && sink({ ok: true }));
ipcMain.on('cam:err', (_e, m) => sink && sink({ err: m }));

function start(cb) {
  if (win) return;
  sink = cb;
  win = new BrowserWindow({
    width: 1, height: 1, show: false, skipTaskbar: true, frame: false,
    webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false }
  });
  win.loadFile(path.join(__dirname, 'camera.html'));
  win.on('closed', () => { win = null; });
}

function stop() {
  if (!win) return;
  win.webContents.send('cam:stop');
  setTimeout(() => { win && win.destroy(); win = null; sink = null; }, 300);
}

module.exports = { start, stop, get running() { return !!win; } };