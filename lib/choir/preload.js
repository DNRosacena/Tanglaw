const { contextBridge, ipcRenderer, webUtils } = require('electron');
const ALLOWED = ['start', 'pick', 'read', 'stop', 'list', 'load', 'save', 'remove', 'picture', 'video-start', 'video-frame', 'video-end', 'show', 'score', 'score-pdf', 'score-file'];
contextBridge.exposeInMainWorld('choir', {
  call: (ch, ...a) => { if (!ALLOWED.includes(ch)) throw new Error('Not allowed'); return ipcRenderer.invoke('choir-' + ch, ...a); },
  on: fn => ipcRenderer.on('choir', (_e, v) => fn(v)),
  path: f => webUtils.getPathForFile(f)
});
