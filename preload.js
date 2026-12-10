const { contextBridge, ipcRenderer: ipc } = require('electron');
contextBridge.exposeInMainWorld('umbra', {
  models: () => ipc.invoke('model:list'),
  download: (url) => ipc.invoke('model:download', url),
  importFile: () => ipc.invoke('model:import'),
  start: (model, ctx) => ipc.invoke('engine:start', model, ctx),
  device: () => ipc.invoke('device:info'),
  stop: () => ipc.invoke('engine:stop'),
  onProgress: (cb) => ipc.on('model:progress', (_, p) => cb(p)),
});
