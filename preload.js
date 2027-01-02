const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  call: (ch, ...a) => ipcRenderer.invoke(ch, ...a),
  send: (ch, ...a) => { if (['frame', 'media-cmd', 'media-status', 'ready', 'enc-data', 'rtc', 'room-rtc', 'hall-state'].includes(ch)) ipcRenderer.send(ch, ...a); },
  on: (ch, fn) => { if (['frame', 'media-cmd', 'media-status', 'remote', 'out-closed', 'displays', 'encoder', 'rtc', 'room-rtc', 'hall-state', 'update', 'media-new'].includes(ch)) ipcRenderer.on(ch, (_e, v) => fn(v)); }
});
