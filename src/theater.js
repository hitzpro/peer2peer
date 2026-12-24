const { BrowserWindow, screen } = require('electron');
const path = require('path');

let win = null;

function show(phase) {
  if (!win) {
    const d = screen.getPrimaryDisplay();
    win = new BrowserWindow({
      x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height,
      frame: false, alwaysOnTop: true, skipTaskbar: true, backgroundColor: '#000',
      focusable: false, fullscreenable: false,
      focusable: true, fullscreenable: false,
      webPreferences: { preload: path.join(__dirname, 'agent', 'theaterPreload.js'), contextIsolation: true }
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setIgnoreMouseEvents(true);
    if (process.platform !== 'linux') win.setContentProtection(true);
    win.loadFile(path.join(__dirname, 'agent', 'theater.html'));
    win.on('closed', () => { win = null; });
  }
  win.webContents.once('did-finish-load', () => win && win.webContents.send('phase', phase));
  if (win.webContents.isLoading()) return;
  win.webContents.send('phase', phase);
}

function set(phase) { if (win) win.webContents.send('phase', phase); }
function hide() { if (win) { win.destroy(); win = null; } }
const running = () => !!win;

module.exports = { show, set, hide, running };