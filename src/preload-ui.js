const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nav', {
  etat: () => ipcRenderer.invoke('etat'),
  envoyer: (canal, ...a) => ipcRenderer.send(canal, ...a),
  surEtat: (f) => ipcRenderer.on('etat', (_e, s) => f(s)),
  surErreur: (f) => ipcRenderer.on('erreur', (_e, m) => f(m)),
});
