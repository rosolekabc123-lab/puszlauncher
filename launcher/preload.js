const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  state: () => ipcRenderer.invoke('state'),
  login: () => ipcRenderer.invoke('login'),
  logout: () => ipcRenderer.invoke('logout'),
  play: (profileId) => ipcRenderer.invoke('play', profileId),
  stop: () => ipcRenderer.invoke('stop'),
  saveSettings: (s) => ipcRenderer.invoke('saveSettings', s),
  saveProfile: (p) => ipcRenderer.invoke('saveProfile', p),
  deleteProfile: (id) => ipcRenderer.invoke('deleteProfile', id),
  openFolder: (what) => ipcRenderer.invoke('openFolder', what),
  listMods: () => ipcRenderer.invoke('listMods'),
  serverStatus: (host) => ipcRenderer.invoke('serverStatus', host),
  on: (ch, fn) => ipcRenderer.on(ch, (_e, ...a) => fn(...a)),
});
