const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('pondsDesktop', {
  showPhonePrint: () => ipcRenderer.invoke('ponds:phone-print'),
  printStrip: image => ipcRenderer.invoke('ponds:print-strip', image),
});
