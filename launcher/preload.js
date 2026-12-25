'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const on = (ch, cb) => { const f = (_e, d) => cb(d); ipcRenderer.on(ch, f); return () => ipcRenderer.removeListener(ch, f); };
contextBridge.exposeInMainWorld('shl', {
  state: () => ipcRenderer.invoke('state'),
  play: id => ipcRenderer.invoke('play', id),
  minimize: () => ipcRenderer.send('win:min'),
  close: () => ipcRenderer.send('win:close'),
  set: (k, v) => ipcRenderer.invoke('set', k, v),
  clearData: id => ipcRenderer.invoke('clear-data', id),
  ping: id => ipcRenderer.invoke('ping', id),
  saveApp: (id, data) => ipcRenderer.invoke('app:save', id, data),
  setNote: (id, text) => ipcRenderer.invoke('app:note', id, text),
  setOrder: ids => ipcRenderer.invoke('app:order', ids),
  removeApp: id => ipcRenderer.invoke('app:remove', id),
  openShots: () => ipcRenderer.invoke('open-shots'),
  onStats: cb => on('stats', cb),
  checkUpdate: () => ipcRenderer.invoke('upd:check'),
  installUpdate: () => ipcRenderer.invoke('upd:install'),
  openLogs: () => ipcRenderer.invoke('open-logs'),
  uninstall: () => ipcRenderer.invoke('uninstall'),
  onUpdate: cb => on('upd', cb), onRunning: cb => on('running', cb),
});
