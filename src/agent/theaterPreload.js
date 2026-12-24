const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('th', { on: fn => ipcRenderer.on('phase', (_e, p) => fn(p)) });