const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dl', {
  sources: () => ipcRenderer.invoke('sources'),
  net: () => ipcRenderer.invoke('net'),
  grab: id => ipcRenderer.invoke('grab-frame', id),
  pick: () => ipcRenderer.invoke('pick'),
  dir: () => ipcRenderer.invoke('dir'),
  push: d => ipcRenderer.invoke('push', d),

  hostStart: p => ipcRenderer.send('host:start', p),
  controlStart: (host, pin) => ipcRenderer.send('control:start', { host, pin }),
  stop: () => ipcRenderer.send('stop'),
  panel: () => ipcRenderer.send('panel'),
  sys: m => ipcRenderer.send('sys', m),
  frame: d => ipcRenderer.send('frame', d),
  input: m => ipcRenderer.send('input', m),
  clip: v => ipcRenderer.send('clip', v),

  svcStart: () => ipcRenderer.invoke('svc:start'),
  svcStop: () => ipcRenderer.invoke('svc:stop'),
  svcUrl: () => ipcRenderer.invoke('svc:url'),

  tList: () => ipcRenderer.invoke('t:list'),
  tAdd: n => ipcRenderer.invoke('t:add', n),
  tDel: id => ipcRenderer.invoke('t:del', id),
  tOpen: tok => ipcRenderer.send('t:open', tok),
  tStat: () => ipcRenderer.invoke('t:stat'),

  cfgGet: k => ipcRenderer.invoke('cfg:get', k),
  cfgSet: (k, v) => ipcRenderer.invoke('cfg:set', k, v),

  clientHas: () => ipcRenderer.invoke('client:has'),
  clientGen: d => ipcRenderer.invoke('client:gen', d),
  clientQr: (ip, port, pin) => ipcRenderer.invoke('client:qr', ip, port, pin),

  on: (ch, fn) => ipcRenderer.on(ch, (_e, ...a) => fn(...a))
});