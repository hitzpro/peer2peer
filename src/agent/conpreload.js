const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('con', {
  on: fn => ipcRenderer.on('line', (_e, d) => fn(d))
});