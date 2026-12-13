const { contextBridge, ipcRenderer: ipc } = require('electron');
contextBridge.exposeInMainWorld('umbra', {
  models: () => ipc.invoke('model:list'),
  download: (url) => ipc.invoke('model:download', url),
  importFile: () => ipc.invoke('model:import'),
  start: (model, ctx, threads) => ipc.invoke('engine:start', model, ctx, threads),
  device: () => ipc.invoke('device:info'),
  get: (url) => ipc.invoke('net:get', url),
  getBin: (url) => ipc.invoke('net:bin', url),
  sources: () => ipc.invoke('sources:get'),
  openSources: () => ipc.invoke('sources:open'),
  stop: () => ipc.invoke('engine:stop'),
  onProgress: (cb) => ipc.on('model:progress', (_, p) => cb(p)),
});
