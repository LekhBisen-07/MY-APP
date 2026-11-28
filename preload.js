const { contextBridge, ipcRenderer } = require('electron');

// The only functions the web page can call. Nothing else from Node is exposed.
contextBridge.exposeInMainWorld('api', {
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  checkForUpdates: () => ipcRenderer.invoke('updates:check'),
  installUpdate: () => ipcRenderer.invoke('updates:install'),
  openExternal: url => ipcRenderer.invoke('shell:open-external', url),
  openLogFolder: () => ipcRenderer.invoke('app:open-log'),
  showAbout: () => ipcRenderer.invoke('app:about'),
  onUpdateStatus: callback => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('update-status', listener);
    return () => ipcRenderer.removeListener('update-status', listener);
  }
});
