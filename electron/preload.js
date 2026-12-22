const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('playerPlusDesktop', {
  isDesktop: true,
  minimize: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  toggleFullscreen: () => ipcRenderer.invoke('window:toggle-fullscreen'),
  setAlwaysOnTop: (flag) => ipcRenderer.invoke('window:set-always-on-top', flag),
  openMediaDialog: () => ipcRenderer.invoke('dialog:open-media'),
  openFolderDialog: () => ipcRenderer.invoke('dialog:open-folder'),
  openSubtitleDialog: () => ipcRenderer.invoke('dialog:open-subtitle'),
  readFileBytes: (filePath) => ipcRenderer.invoke('fs:read-file-bytes', filePath),
  findCompanionSubs: (mediaPath) => ipcRenderer.invoke('fs:find-companion-subs', mediaPath),
  getAppInfo: () => ipcRenderer.invoke('app:get-info'),
  onMaximized: (cb) => ipcRenderer.on('window:maximized', (_e, val) => cb(val)),
  onFullscreen: (cb) => ipcRenderer.on('window:fullscreen', (_e, val) => cb(val)),
  onOpenFiles: (cb) => ipcRenderer.on('app:open-files', (_e, files) => cb(files))
});
