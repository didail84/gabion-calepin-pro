// Gabion Calepin Pro — application de bureau (Electron)
const { app, BrowserWindow, ipcMain, shell, Menu, dialog, net, Notification } = require('electron');
const { execFile } = require('child_process');
const path = require('path');
/* Banc d'essai (npm test) : données dans un dossier temporaire vide */
const BANC = process.argv.includes('--banc-essai');
if (BANC) app.setPath('userData', path.join(require('os').tmpdir(), 'gabion-calepin-pro-banc-' + process.pid));
const fs = require('fs');

// Réglages de démarrage (fichier config.json à côté des données)
const CFG_FILE = () => path.join(app.getPath('userData'), 'config.json');
function lireCfg() { try { return JSON.parse(fs.readFileSync(CFG_FILE(), 'utf8')); } catch (e) { return {}; } }
// Vieux Mac (2011) : le rendu par la carte graphique peut planter, on passe en logiciel sauf si l'utilisateur l'active.
if (process.platform === 'darwin' && !lireCfg().gpu) app.disableHardwareAcceleration();
// 3D : autoriser le rendu logiciel (SwiftShader) quand la carte graphique n'est pas utilisée
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
app.commandLine.appendSwitch('ignore-gpu-blocklist');

const DATA_DIR = () => app.getPath('userData');
const DATA_FILE = () => path.join(DATA_DIR(), 'donnees.json');
const BACKUP_DIR = () => path.join(DATA_DIR(), 'sauvegardes');

ipcMain.on('lire-sauvegarde', e => {
  try { e.returnValue = fs.existsSync(DATA_FILE()) ? fs.readFileSync(DATA_FILE(), 'utf8') : null; } catch (err) { e.returnValue = null; }
});
ipcMain.on('sauvegarder', (e, json) => {
  try {
    fs.mkdirSync(BACKUP_DIR(), { recursive: true });
    const tmp = DATA_FILE() + '.tmp';
    fs.writeFileSync(tmp, json, 'utf8'); fs.renameSync(tmp, DATA_FILE());
    const jour = path.join(BACKUP_DIR(), new Date().toISOString().slice(0, 10) + '.json');
    fs.writeFileSync(jour, json, 'utf8');
    const old = fs.readdirSync(BACKUP_DIR()).filter(f => f.endsWith('.json')).sort();
    while (old.length > 30) fs.unlinkSync(path.join(BACKUP_DIR(), old.shift()));
  } catch (err) { console.error('Sauvegarde impossible', err); }
});
ipcMain.on('ouvrir-dossier-donnees', () => shell.openPath(DATA_DIR()));
ipcMain.on('cfg-get', e => { e.returnValue = lireCfg(); });
ipcMain.on('cfg-set', (e, obj) => { try { fs.mkdirSync(DATA_DIR(), { recursive: true }); fs.writeFileSync(CFG_FILE(), JSON.stringify(Object.assign(lireCfg(), obj || {}), null, 1)); } catch (err) { } });
// Copie vers le NAS (ou tout dossier partagé)
const NAS_FILE = 'gabion-calepin-pro.json';
ipcMain.on('copie-nas', (e, dir, json) => {
  try { if (!fs.existsSync(dir)) throw new Error('dossier introuvable'); const f = path.join(dir, NAS_FILE); fs.writeFileSync(f + '.tmp', json, 'utf8'); fs.renameSync(f + '.tmp', f); e.returnValue = true; }
  catch (err) { e.returnValue = err.message; }
});
ipcMain.on('lire-nas', (e, dir) => {
  try { const f = path.join(dir, NAS_FILE); if (!fs.existsSync(f)) { e.returnValue = null; return; } e.returnValue = { json: fs.readFileSync(f, 'utf8'), date: fs.statSync(f).mtimeMs }; }
  catch (err) { e.returnValue = null; }
});
ipcMain.handle('choisir-dossier', async () => {
  const r = await dialog.showOpenDialog({ title: 'Dossier du NAS', properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
// Accès Internet pour les données publiques (IGN, Géorisques, BRGM) sans blocage du navigateur
ipcMain.handle('http-get', async (e, url, mode) => {
  try {
    if (!/^https:\/\/(data\.geopf\.fr|georisques\.gouv\.fr|www\.georisques\.gouv\.fr|geoservices\.brgm\.fr)\//.test(url)) return { ok: false, error: 'adresse non autorisée' };
    const r = await net.fetch(url, { headers: { 'User-Agent': 'GabionCalepinPro/' + app.getVersion() } });
    if (!r.ok) return { ok: false, status: r.status };
    if (mode === 'dataurl') { const b = Buffer.from(await r.arrayBuffer()); return { ok: true, data: 'data:' + (r.headers.get('content-type') || 'image/jpeg') + ';base64,' + b.toString('base64') }; }
    return { ok: true, data: await r.text() };
  } catch (err) { return { ok: false, error: err.message }; }
});
// Images (photos de visite et de pose) : un fichier par image dans le dossier des données
const IMG_DIR = () => path.join(DATA_DIR(), 'images');
ipcMain.on('img-save', (e, id, data) => { try { if (!/^img_[a-z0-9]+$/.test(id)) return; fs.mkdirSync(IMG_DIR(), { recursive: true }); fs.writeFileSync(path.join(IMG_DIR(), id + '.txt'), data, 'utf8'); } catch (err) { } });
ipcMain.on('img-load', (e, id) => { try { const f = path.join(IMG_DIR(), String(id).replace(/[^a-z0-9_]/g, '') + '.txt'); e.returnValue = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; } catch (err) { e.returnValue = null; } });
// Ouvrir un autre logiciel de la Suite Chantier s'il est installé
ipcMain.on('ouvrir-app', (e, nom) => {
  try {
    if (process.platform === 'darwin') {
      const p = path.join('/Applications', nom + '.app');
      if (!fs.existsSync(p)) { e.returnValue = false; return; }
      execFile('open', ['-a', p]); e.returnValue = true; return;
    }
    const dossier = path.join(process.env.LOCALAPPDATA || '', nom.replace(/[^A-Za-z0-9]/g, ''));
    const exe = path.join(dossier, nom + '.exe');
    if (!fs.existsSync(exe)) { e.returnValue = false; return; }
    shell.openPath(exe); e.returnValue = true;
  } catch (err) { e.returnValue = false; }
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 900, minHeight: 600,
    title: 'Gabion Calepin Pro', backgroundColor: '#263238',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, spellcheck: false }
  });
  if (BANC) require('./tests/demarrage.js')(win, app);
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
}

const menu = [
  ...(process.platform === 'darwin' ? [{ label: 'Gabion Calepin Pro', submenu: [{ role: 'about', label: 'À propos' }, { type: 'separator' }, { role: 'hide', label: 'Masquer' }, { role: 'quit', label: 'Quitter' }] }] : []),
  { label: 'Fichier', submenu: [{ label: 'Ouvrir le dossier des données', click: () => shell.openPath(DATA_DIR()) }, { type: 'separator' }, process.platform === 'darwin' ? { role: 'close', label: 'Fermer la fenêtre' } : { role: 'quit', label: 'Quitter' }] },
  { label: 'Édition', submenu: [{ role: 'undo', label: 'Annuler' }, { role: 'redo', label: 'Rétablir' }, { type: 'separator' }, { role: 'cut', label: 'Couper' }, { role: 'copy', label: 'Copier' }, { role: 'paste', label: 'Coller' }, { role: 'selectAll', label: 'Tout sélectionner' }] },
  { label: 'Affichage', submenu: [{ role: 'reload', label: 'Recharger' }, { role: 'resetZoom', label: 'Taille réelle' }, { role: 'zoomIn', label: 'Zoom avant' }, { role: 'zoomOut', label: 'Zoom arrière' }, { type: 'separator' }, { role: 'togglefullscreen', label: 'Plein écran' }, { role: 'toggleDevTools', label: 'Outils de développement' }] },
  { label: 'Aide', submenu: [{ label: 'Page du logiciel sur GitHub', click: () => shell.openExternal('https://github.com/didail84/gabion-calepin-pro') }, { label: 'Obtenir une clé Gemini', click: () => shell.openExternal('https://aistudio.google.com/apikey') }] }
];

app.whenReady().then(() => {
  require('./socle-main.js').installer({ app, ipcMain, shell, dialog, Notification, PKG: require('./package.json'), fenetre: () => BrowserWindow.getAllWindows()[0] });
  Menu.setApplicationMenu(Menu.buildFromTemplate(menu));
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
