const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  quit: () => ipcRenderer.send('quit'),
  setFullScreen: (on) => ipcRenderer.send('full-screen', !!on),
  onFullScreen: (tell) => ipcRenderer.on('full-screen', (_event, on) => tell(on)),
});
