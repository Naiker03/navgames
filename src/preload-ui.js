const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nav', {
  etat: () => ipcRenderer.invoke('etat'),
  envoyer: (canal, ...a) => ipcRenderer.send(canal, ...a),
  affiches: () => ipcRenderer.invoke('affiches'),
  cache: () => ipcRenderer.invoke('cache'),
  effacer: (tout) => ipcRenderer.invoke('effacer', tout),
  icone: (url) => ipcRenderer.invoke('icone', url),
  surAffiche: (f) => ipcRenderer.on('affiche', (_e, url, image) => f(url, image)),
  surEtat: (f) => ipcRenderer.on('etat', (_e, s) => f(s)),
  surErreur: (f) => ipcRenderer.on('erreur', (_e, m) => f(m)),
});
