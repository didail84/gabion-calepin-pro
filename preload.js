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

/* Socle 2.0 : base commune, liens entre logiciels, sauvegardes du socle */

contextBridge.exposeInMainWorld('socleDisque', {
  electron: true,
  listerSauvegardes: (l) => ipcRenderer.invoke('socle:listerSauvegardes', l),
  ecrireSauvegarde: (l, f, t, m) => ipcRenderer.invoke('socle:ecrireSauvegarde', l, f, t, m),
  lireSauvegarde: (l, id) => ipcRenderer.invoke('socle:lireSauvegarde', l, id),
  supprimerSauvegarde: (l, id) => ipcRenderer.invoke('socle:supprimerSauvegarde', l, id),
  copierVers: (d, l, f, t) => ipcRenderer.invoke('socle:copierVers', d, l, f, t),
  choisirDossier: () => ipcRenderer.invoke('socle:choisirDossier'),
  lireBase: () => ipcRenderer.invoke('socle:lireBase'),
  ecrireBase: (t) => ipcRenderer.invoke('socle:ecrireBase', t),
  enregistrerSous: (n, c) => ipcRenderer.invoke('socle:enregistrerSous', n, c),
  ouvrirExterne: (u) => ipcRenderer.invoke('socle:ouvrirExterne', u),
  notifier: (t, x) => ipcRenderer.invoke('socle:notifier', t, x),
  ouvrirLien: (u) => ipcRenderer.invoke('socle:ouvrirLien', u),
  surLien: (fn) => ipcRenderer.on('socle:lien', (e, url) => fn(url))
});
