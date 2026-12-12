const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('pondsDesktop', {
  printStrip: image => ipcRenderer.invoke('ponds:print-strip', image),
});
