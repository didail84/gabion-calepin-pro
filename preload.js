const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('gabionAPI', {
  bureau: true,
  lireSauvegarde: () => ipcRenderer.sendSync('lire-sauvegarde'),
  sauvegarder: json => ipcRenderer.send('sauvegarder', json),
  ouvrirDossierDonnees: () => ipcRenderer.send('ouvrir-dossier-donnees'),
  copieNas: (dir, json) => ipcRenderer.sendSync('copie-nas', dir, json),
  lireNas: dir => ipcRenderer.sendSync('lire-nas', dir),
  choisirDossier: () => ipcRenderer.invoke('choisir-dossier'),
  ouvrirApp: nom => ipcRenderer.sendSync('ouvrir-app', nom),
  httpGet: (url, mode) => ipcRenderer.invoke('http-get', url, mode),
  imgSave: (id, data) => ipcRenderer.send('img-save', id, data),
  imgLoad: id => ipcRenderer.sendSync('img-load', id),
  cfgGet: () => ipcRenderer.sendSync('cfg-get'),
  cfgSet: obj => ipcRenderer.send('cfg-set', obj)
});
