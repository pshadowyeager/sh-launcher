'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('setup', {
  onInit: cb => ipcRenderer.on('init', (_e, d) => cb(d)), onProgress: cb => ipcRenderer.on('progress', (_e, d) => cb(d)),
  retry: () => ipcRenderer.send('retry'), close: () => ipcRenderer.send('close'), minimize: () => ipcRenderer.send('min'),
});
