/* Gabion Calepin Pro — interface */
{
const G = window.GE;
const KEY = 'gabion-calepin-pro-v1';
const DESK = !!window.gabionAPI;
let MODE = DESK ? 'bureau' : (window.claude ? 'page' : 'navigateur');
const majMode = () => { if (!DESK && window.claude) MODE = 'page'; };
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fm = (x, d = 2) => Number(x || 0).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const f0 = x => fm(x, 0), f1 = x => fm(x, 1), fe = x => fm(x, 2) + ' €', mm = x => fm(x / 100, 2);
const today = () => new Date().toLocaleDateString('fr-FR');

/* ---------------------------------------------------------------- ÉTAT */
let S;
function freshState() {
  const cat = G.defaultCatalogue();
  const ch = { id: G.uid(), nom: 'Lotissement Les Vignes', client: 'Commune exemple', adresse: '', ref: 'CH-001', date: today(), ouvrages: [] };
  const o1 = G.newOuvrage('soutenement', cat); o1.nom = 'Talus nord'; o1.segments = [{ l: 1250, angle: 0 }, { l: 600, angle: 30 }]; o1.H = 250; o1.section = G.sectionAuto(o1, cat);
  const o2 = G.newOuvrage('cloture', cat); o2.nom = 'Clôture en façade';
  const o3 = G.newOuvrage('berge', cat); o3.nom = 'Berge du ruisseau';
  ch.ouvrages.push(o1, o2, o3);
  return { v: G.VERSION, chantiers: [ch], catalogue: cat, ratios: G.defaultRatios(), reglages: defReglages(),
    cur: { ch: ch.id, ou: o1.id, view: 'accueil', tab: 'def', vue: 'elev', couleur: 'format', setSec: 'entreprise' } };
}
function defReglages() {
  return {
    entreprise: { nom: 'Mon entreprise', adresse: '', tel: '', mail: '', siret: '', logo: '', conditions: '30 jours fin de mois', numeroAuto: true, prochainNumero: 1, afficherLogo: true },
    calcul: { methode: 'globale', harpage: true, mutualiser: true, seisme: false, kh: 0.1 },
    tarifs: { remise: 0, marge: 15, tva: 20, arrondir: true, alerteMois: 6, dateTarif: '' },
    unites: { decimales: 2, cotesCumulees: false },
    gemini: '', modele: 'gemini-2.5-flash', modeleImage: 'gemini-2.5-flash-image', iaPhoto: true, iaHorsLigne: true,
    theme: 'auto', taille: 'normale', modeChantierAuto: false, calme: false,
    nas: { dossier: '', actif: false, heure: 2, dernier: '', synchro: false },
    maj: { canal: 'stable', auto: true, nouveautes: true }, majAuto: true,
    vue3d: { qualite: 'auto', pdf: true, photoN: 48, photoEch: 2 },
    suite: [{ nom: 'PhytoQuant', app: 'PhytoQuant' }, { nom: 'Berge & Bois', app: 'Berge & Bois' }, { nom: 'Bassin Métré Pro', app: 'Bassin Métré Pro' }, { nom: 'Pointage chantier', app: 'Pointage chantier' }]
  };
}
function deepMerge(def, cur) { const o = Object.assign({}, def); Object.keys(cur || {}).forEach(k => { o[k] = (def[k] && typeof def[k] === 'object' && !Array.isArray(def[k]) && cur[k] && typeof cur[k] === 'object') ? deepMerge(def[k], cur[k]) : cur[k]; }); return o; }
function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { }
  if (!raw && DESK && window.gabionAPI.lireSauvegarde) raw = window.gabionAPI.lireSauvegarde();
  try { S = raw ? JSON.parse(raw) : freshState(); } catch (e) { S = freshState(); }
  load2();
}
let saveT = null;
let lastSave = null;
function save() {
  lastSave = 'enreg';
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    S.savedAt = Date.now();
    const json = JSON.stringify(S);
    try { localStorage.setItem(KEY, json); } catch (e) { }
    if (DESK && window.gabionAPI.sauvegarder) window.gabionAPI.sauvegarder(json);
    lastSave = new Date();
    nasCopie(false);
    renderStatus();
  }, 400);
  renderStatus();
}
const undoStack = [];
function snap() { undoStack.push(JSON.stringify({ chantiers: S.chantiers, catalogue: S.catalogue, ratios: S.ratios })); if (undoStack.length > 60) undoStack.shift(); }
function undo() { const s = undoStack.pop(); if (!s) return toast('Rien à annuler'); Object.assign(S, JSON.parse(s)); save(); render(); toast('Modification annulée'); }

const CH = () => S.chantiers.find(c => c.id === S.cur.ch) || S.chantiers[0];
const OU = () => { const c = CH(); return c && (c.ouvrages.find(o => o.id === S.cur.ou) || null); };
/* Socle 3.0 : le Carrefour lit l'ouvrage ouvert pour l'envoyer vers Roseau Gestion */
window.GabionCalepin = { chantier: () => CH(), ouvrage: () => OU(), calcul: (o) => calc(o) };

/* ---------------------------------------------------------------- CALCULS (cache) */
let cacheK = '', cacheV = null;
function calc(o) {
  const k = JSON.stringify([o, S.catalogue, S.ratios]);
  if (k === cacheK && cacheV) return cacheV;
  const cal = G.calepiner(o, S.catalogue), ren = G.calepinerReno(o, S.catalogue);
  const Q = G.quantites(o, S.catalogue, S.ratios, cal, ren);
  let st = null; try { st = G.stabilite(o, S.catalogue, S.ratios); } catch (e) { console.error(e); }
  const prix = G.chiffrage(o, S.catalogue, S.ratios, Q);
  applyOverrides(o, prix);
  const cmd = G.commande(S.catalogue, prix.lignes);
  cacheK = k; cacheV = { cal, ren, Q, st, prix, cmd };
  return cacheV;
}
function calcFree(o) { // sans cache (récap chantier)
  const cal = G.calepiner(o, S.catalogue), ren = G.calepinerReno(o, S.catalogue);
  const Q = G.quantites(o, S.catalogue, S.ratios, cal, ren); const prix = G.chiffrage(o, S.catalogue, S.ratios, Q); applyOverrides(o, prix);
  let st = null; try { st = G.stabilite(o, S.catalogue, S.ratios); } catch (e) { }
  return { cal, ren, Q, prix, st, cmd: G.commande(S.catalogue, prix.lignes) };
}
function applyOverrides(o, prix) {
  const ov = o.puOverride || {};
  prix.lignes.forEach(l => { if (ov[l.des] != null && ov[l.des] !== '') { l.pu = +ov[l.des]; l.total = Math.round(l.pu * l.qte * 100) / 100; l.ov = true; } });
  prix.sec = prix.lignes.reduce((s, l) => s + l.total, 0);
  prix.remise = prix.sec * (+o.prix.coefRemise || 0) / 100;
  prix.ht = (prix.sec - prix.remise) * (1 + (+o.prix.marge || 0) / 100);
  prix.tva = prix.ht * (+o.prix.tva || 0) / 100; prix.ttc = prix.ht + prix.tva;
}

/* ---------------------------------------------------------------- RENDU GÉNÉRAL */
function applyTheme() { const t = S.reglages.theme; if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t); }
function render() {
  majMode();
  applyTheme();
  const rg = S.reglages;
  document.documentElement.style.setProperty('--fs', { petite: '14px', normale: '15px', grande: '17px' }[rg.taille] || '15px');
  document.body.classList.toggle('calme', !!rg.calme);
  document.body.classList.toggle('chantier', S.cur.view === 'modeChantier');
  $('#ver').textContent = 'Suite Chantier · v' + G.VERSION;
  renderNav(); renderTree(); renderStatus();
  const v = S.cur.view, m = $('#main'), sc = m.scrollTop;
  const views = { accueil: viewAccueil, chantiers: viewChantiers, chantier: viewChantier, devis: viewDevis, visite: viewVisite, catalogue: viewCatalogue, reglages: viewReglages, normes: viewNormes, ia: viewIA, nouveau: viewNouveau, modeChantier: viewModeChantier, comparer: viewComparer };
  if (views[v]) m.innerHTML = views[v]();
  else if (!OU()) { S.cur.view = 'accueil'; m.innerHTML = viewAccueil(); }
  else m.innerHTML = viewOuvrage();
  m.scrollTop = sc;
  $('#side').classList.remove('open');
  afterRender();
}
const NAV = [
  ['accueil', 'Accueil', '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'],
  ['chantiers', 'Chantiers', '<rect x="3" y="7" width="18" height="13" rx="1"/><path d="M8 7V4h8v3"/>'],
  ['ouvrage', 'Calepinage', '<path d="M3 20h18M3 20v-6h7v-5h11v11M10 14h11M7 14v6M15 9v11"/>'],
  ['visite', 'Visite de site', '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'],
  ['devis', 'Devis et commandes', '<path d="M4 6h16M4 12h16M4 18h10"/>'],
  ['catalogue', 'Catalogue fournisseurs', '<path d="M5 3h14v18H5zM9 7h6M9 11h6M9 15h3"/>'],
  ['ia', 'Assistant IA', '<path d="M12 3l2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z"/>']
];
function renderNav() {
  const v = S.cur.view;
  const cur = k => k === v || (k === 'ouvrage' && v === 'ouvrage') || (k === 'chantiers' && v === 'chantier');
  $('#mainnav').innerHTML = NAV.map(([k, l, ic]) => `<button data-go="${k}" class="${cur(k) ? 'on' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true">${ic}</svg>${l}</button>`).join('');
  document.querySelectorAll('.mainnav.bottom button').forEach(b => b.classList.toggle('on', b.dataset.go === v));
  $('#suite').innerHTML = (S.reglages.suite || []).map((s, i) => `<button data-a="suiteApp" data-x="${i}">${esc(s.nom)}</button>`).join('');
}
function renderTree() {
  $('#tree').innerHTML = S.chantiers.map(c => `<button class="chhead ${c.id === S.cur.ch && S.cur.view === 'chantier' ? 'on' : ''}" data-a="openCh" data-x="${c.id}"><span>${esc(c.nom)}</span></button>` +
    (c.id === S.cur.ch ? c.ouvrages.map(o => `<button class="ou ${o.id === S.cur.ou && S.cur.view === 'ouvrage' ? 'on' : ''}" data-a="openOu" data-x="${c.id}|${o.id}" title="${esc(o.nom)}">${esc(o.nom)}</button>`).join('') : '')).join('');
}
function renderStatus() {
  const el = $('#status'); if (!el || !S) return;
  const t = lastSave === 'enreg' ? 'Enregistrement…' : lastSave ? 'Enregistré à ' + lastSave.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : 'Données chargées';
  const ia = MODE === 'page' ? 'IA : Claude' : S.reglages.gemini ? 'IA : Gemini' : 'IA : conseiller hors ligne';
  const nas = DESK && S.reglages.nas.actif && S.reglages.nas.dossier ? 'NAS : ' + (S.reglages.nas.dernier ? new Date(S.reglages.nas.dernier).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'en attente') : 'NAS : non configuré';
  el.innerHTML = `<span><span class="dot"></span>${t}</span><span>${navigator.onLine ? 'En ligne' : 'Hors ligne : tout fonctionne'}</span><span>${ia}</span><span>${nas}</span><button class="btn sm ghost" data-a="undo" title="Ctrl Z">↶ Annuler</button><span class="r">v${G.VERSION} · ${MODE === 'page' ? 'page Claude (mode réduit)' : MODE === 'bureau' ? 'application' : 'navigateur'}${majInfo ? ' · ' + esc(majInfo) : ''}</span>`;
}
/* ---------------------------------------------------------------- CHAMPS */
function fld(label, path, val, opt = {}) {
  const u = opt.u || ''; const t = opt.t || 'num';
  let v = val; if (u === 'm' && v !== '' && v != null) v = Math.round(v) / 100;
  const help = opt.help ? `<small class="muted">${opt.help}</small>` : '';
  if (opt.options) return `<label class="f"><span>${label}</span><select data-b="${path}" data-t="${t}">${opt.options.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(val) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>${help}</label>`;
  if (t === 'bool') return `<label class="c"><input type="checkbox" data-b="${path}" data-t="bool" ${val ? 'checked' : ''}> ${label}</label>`;
  if (t === 'txt') return `<label class="f"><span>${label}</span><textarea rows="${opt.rows || 3}" data-b="${path}" data-t="str">${esc(val)}</textarea>${help}</label>`;
  return `<label class="f"><span>${label}${u ? ` <em class="muted">(${u})</em>` : opt.unit ? ` <em class="muted">(${opt.unit})</em>` : ''}</span><input ${t === 'num' ? 'type="number" step="any" inputmode="decimal"' : 'type="text"'} data-b="${path}" data-t="${t}" data-u="${u}" value="${esc(v)}" ${opt.ph ? `placeholder="${esc(opt.ph)}"` : ''}>${help}</label>`;
}
function getP(path) {
  const [root, ...rest] = path.split('.'); let obj = root === 'o' ? OU() : root === 'c' ? CH() : S;
  for (let i = 0; i < rest.length - 1; i++) obj = obj[rest[i]];
  return [obj, rest[rest.length - 1]];
}
function onBind(el) {
  const path = el.dataset.b, t = el.dataset.t, u = el.dataset.u;
  let v = t === 'bool' ? el.checked : el.value;
  if (t === 'num') { v = parseFloat(String(v).replace(',', '.')); if (isNaN(v)) v = 0; if (u === 'm') v = Math.round(v * 100); }
  if (path.startsWith('cfg.')) { if (window.gabionAPI && gabionAPI.cfgSet) gabionAPI.cfgSet({ [path.slice(4)]: v }); toast('Réglage enregistré : redémarre l’application pour l’appliquer'); return; }
  snap();
  const [obj, k] = getP(path); obj[k] = v;
  const o = OU();
  if (path.startsWith('o.scene3d.') && ['ambiance', 'eau', 'nArbres', 'nPers', 'nAnim', 'nVeh', 'haies', 'fleurs', 'maison', 'saison'].includes(k) && !o.scene3d.fige) o.scene3d.objets = null;
  if (path === 'reglages.vue3d.qualite' && V3) V3.setQualite(v === 'auto' ? G3D.qualiteAuto() : v);
  if (path.startsWith('o.')) {
    if (k === 'famille') { const p = S.catalogue.produits.find(p => p.famille === v); if (p) o.produitId = p.id; o.liaison = v === 'es' ? 'spirales' : (v === 'pl' ? 'colliers' : 'agrafes'); const fam = S.catalogue.familles[v]; if (!fam.longueurs.includes(o.modulePref)) o.modulePref = fam.longueurs[Math.floor(fam.longueurs.length / 2)]; o.manuel = {}; }
    if (['H', 'rangH', 'redans', 'ratioBase', 'largeur', 'famille', 'redanPas', 'mur'].includes(k) && o.sectionAutoOff !== true) o.section = G.sectionAuto(o, S.catalogue);
    if (['H', 'rangH', 'famille', 'modulePref', 'harpage', 'coupe', 'modeHauteur'].includes(k) || path.includes('segments')) o.manuel = {};
  }
  if (path === 'reglages.theme') applyTheme();
  save(); render();
}

/* ---------------------------------------------------------------- NOUVEL OUVRAGE */
function viewNouveau() {
  return `<div class="page"><div class="phead"><div><h1>Nouvel ouvrage</h1><p>Chantier : ${esc(CH().nom)}. Choisis la situation : tout est préréglé, tu ajustes ensuite.</p></div></div>
  <div class="tiles">${TILES.map(t => tile(t)).join('')}</div></div>`;
}
const TILES = [
  ['soutenement', 'Soutènement de talus', 'Souple ou rigide', [40, 30, 20, 10]],
  ['cloture', 'Clôture / muret', 'Rigide 0,3 m', [30, 30, 30, 30]],
  ['berge', 'Protection de berge', 'Gabions + matelas', [36, 24], 1],
  ['revetement', 'Talus, fossé, canal', 'Matelas Reno', [8, 14, 20, 26]],
  ['seuil', 'Seuil en rivière', 'Gabions + radier', [12, 30, 30, 12], 1],
  ['bassin', 'Bassin / phyto', 'Plastique recyclé', [30, 10, 10, 30]],
  ['mobilier', 'Mobilier, escalier', 'Rigide', [10, 20, 30, 40]],
  ['renforce', 'Mur renforcé', 'Gabions + géogrilles', [40, 40, 40, 40]]
];
function tile(t) { return `<button data-a="creer" data-x="${t[0]}"><span class="pict" aria-hidden="true">${t[3].map(h => `<i style="height:${h}px"></i>`).join('')}${t[4] ? '<i class="eau"></i>' : ''}</span><b>${t[1]}</b><small>${t[2]}</small></button>`; }
/* ---------------------------------------------------------------- OUVRAGE */
const TABS = [['def', '1 Définition'], ['cal', '2 Calepinage'], ['qte', '3 Quantités'], ['stab', '4 Stabilité'], ['prix', '5 Devis'], ['cmd', '6 Commande'], ['pose', '7 Suivi de pose']];
function viewOuvrage() {
  const o = OU(), c = CH(), R = calc(o);
  const tab = S.cur.tab || 'def';
  const fam = S.catalogue.familles[o.famille], prod = G.produit(S.catalogue, o.produitId);
  const pp = poseStats(o, R);
  const head = `<div class="ohead"><div class="crumbs"><button data-go="accueil">Accueil</button>/<button data-a="openCh" data-x="${c.id}">${esc(c.nom)}</button>/
    <input class="title" data-b="o.nom" data-t="str" value="${esc(o.nom)}" aria-label="Nom de l'ouvrage">
    <span class="acts"><button class="btn ghost sm" data-a="modeChantier">Mode chantier</button><button class="btn ghost sm" data-a="comparer">Comparer des variantes</button><button class="btn ghost sm" data-a="dupOu">Dupliquer</button><button class="btn ghost sm" data-a="delOu">Supprimer</button><button class="btn p sm" data-a="exportMenu">Exporter</button></span></div>
    <div class="small" style="color:#B9C7CB">${esc(G.TYPES[o.type].nom)} · ${esc(fam.court)} — ${esc(prod.nom)} · ${mm(G.totalLength(o))} m · ${f0(R.Q.nCages + R.Q.nNappes)} éléments · ${fm(R.Q.Vtot)} m³ · ${pp.pct} % posé${o.variante ? ' · variante ' + esc(o.variante) : ''}</div>
    <nav class="tabs" aria-label="Étapes">${TABS.map(([k, l]) => `<button data-a="tab" data-x="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</nav></div>`;
  let body = '';
  if (tab === 'def') body = tabDef(o, R); else if (tab === 'cal') body = tabCal(o, R); else if (tab === 'qte') body = tabQte(o, R);
  else if (tab === 'stab') body = tabStab(o, R); else if (tab === 'prix') body = tabPrix(o, R); else if (tab === 'pose') body = tabPose(o, R); else body = tabCmd(o, R);
  return head + `<div class="page">${body}</div>`;
}
function tabDef(o, R) {
  const cat = S.catalogue, fam = cat.familles[o.famille];
  const famOpts = Object.entries(cat.familles).map(([k, f]) => [k, f.nom + ' — ' + f.norme]);
  const prodOpts = cat.produits.filter(p => p.famille === o.famille).map(p => [p.id, p.nom]);
  const segRows = o.segments.map((s, i) => `<tr><td>S${i + 1}</td><td><input type="number" step="any" data-b="o.segments.${i}.l" data-t="num" data-u="m" value="${s.l / 100}"></td><td>${i ? `<input type="number" step="any" data-b="o.segments.${i}.angle" data-t="num" value="${s.angle}">` : '<span class="muted">départ</span>'}</td><td>${o.segments.length > 1 ? `<button class="btn sm ghost" data-a="delSeg" data-x="${i}">✕</button>` : ''}</td></tr>`).join('');
  const profRows = (o.profil || []).map((p, i) => `<tr><td><input type="number" step="any" data-b="o.profil.${i}.x" data-t="num" data-u="m" value="${p.x / 100}"></td><td><input type="number" step="any" data-b="o.profil.${i}.terrain" data-t="num" data-u="m" value="${p.terrain / 100}"></td><td><input type="number" step="any" data-b="o.profil.${i}.tete" data-t="num" data-u="m" value="${p.tete / 100}"></td><td><button class="btn sm ghost" data-a="delProf" data-x="${i}">✕</button></td></tr>`).join('');
  const secRows = o.section.map((r, i) => `<tr><td>R${i + 1}</td><td><input type="number" step="any" data-b="o.section.${i}.b" data-t="num" data-u="m" value="${r.b / 100}" data-sec="1"></td><td><input type="number" step="any" data-b="o.section.${i}.h" data-t="num" data-u="m" value="${r.h / 100}" data-sec="1"></td><td><input type="number" step="any" data-b="o.section.${i}.av" data-t="num" data-u="m" value="${r.av / 100}" data-sec="1"></td><td><button class="btn sm ghost" data-a="delRang" data-x="${i}">✕</button></td></tr>`).reverse().join('');
  const mur = o.mur !== false;
  return `<div class="grid g3">
  <div class="card"><h3>Type et produit</h3>
    ${fld('Situation', 'o.type', o.type, { t: 'str', options: Object.entries(G.TYPES).map(([k, t]) => [k, t.nom]) })}
    ${fld('Famille de gabion', 'o.famille', o.famille, { t: 'str', options: famOpts })}
    ${fld('Produit (maille, fil, revêtement)', 'o.produitId', o.produitId, { t: 'str', options: prodOpts })}
    ${fld('Mur en gabions dans cet ouvrage', 'o.mur', mur, { t: 'bool' })}
    <p class="small muted">Granulométrie conseillée : ${esc(R.Q.granulometrie)}${R.Q.granReno ? '<br>' + esc(R.Q.granReno) : ''}</p>
  </div>
  <div class="card"><h3>Tracé <small>longueurs développées, angles en degrés (+ à droite)</small></h3>
    <div class="scroll"><table><thead><tr><th>Tronçon</th><th>Longueur (m)</th><th>Angle (°)</th><th></th></tr></thead><tbody>${segRows}</tbody></table></div>
    <div class="row" style="margin-top:8px"><button class="btn sm" data-a="addSeg">+ Tronçon</button><button class="btn sm ghost" data-a="addSeg" data-x="90">+ Retour à 90°</button><button class="btn sm ghost" data-a="courbe">+ Courbe…</button></div>
    <p class="small muted">Total ${mm(G.totalLength(o))} m · ${R.Q.nAngles} angle(s). Une courbe est approchée par des tronçons de 1 à 2 m.</p>
  </div>
  <div class="card"><h3>Hauteur</h3>
    ${fld('Mode', 'o.modeHauteur', o.modeHauteur, { t: 'str', options: [['constante', 'Hauteur constante'], ['profil', 'Profil variable (terrain en pente, hauteur qui varie)']] })}
    ${o.modeHauteur === 'profil' ? `${fld('Hauteur des rangs', 'o.rangH', o.rangH, { u: 'm' })}${fld('Hauteur maxi (pour la section type)', 'o.H', o.H, { u: 'm' })}
      <div class="scroll"><table><thead><tr><th>Abscisse (m)</th><th>Terrain (m)</th><th>Tête de mur (m)</th><th></th></tr></thead><tbody>${profRows}</tbody></table></div>
      <div class="row" style="margin-top:8px"><button class="btn sm" data-a="addProf">+ Point</button><label class="btn sm ghost">Importer CSV<input type="file" accept=".csv,.txt" data-a="csvProf" hidden></label></div>
      <p class="small muted">CSV : abscisse;terrain;tête en mètres, une ligne par point. Les fondations suivent le terrain en escalier.</p>`
      : `${fld('Hauteur totale', 'o.H', o.H, { u: 'm' })}${fld('Hauteur de rang préférée', 'o.rangH', o.rangH, { u: 'm', t: 'num', options: fam.hauteurs.map(h => [h, mm(h) + ' m']) })}`}
  </div>
  ${mur ? `<div class="card"><h3>Section type <small>rangs du haut vers le bas</small></h3>
    ${o.type === 'soutenement' || o.type === 'berge' || o.type === 'seuil' ? `<div class="grid g2">${fld('Redans', 'o.redans', o.redans, { t: 'str', options: [['exterieur', 'Extérieurs (façade en gradins)'], ['interieur', 'Intérieurs (façade droite)'], ['mixte', 'Mixtes']] })}${fld('Largeur de base / H', 'o.ratioBase', o.ratioBase, { help: '0,5 à 0,7 selon talus et surcharge' })}</div>${fld('Fruit (inclinaison vers le talus)', 'o.fruit', o.fruit, { unit: '°', help: '6° courant (≈ 10 %)' })}` : fld('Épaisseur du mur', 'o.largeur', o.largeur, { u: 'm', t: 'num', options: fam.largeurs.map(w => [w, mm(w) + ' m']) })}
    <div class="scroll"><table><thead><tr><th>Rang</th><th>Largeur b (m)</th><th>Hauteur (m)</th><th>Retrait façade (m)</th><th></th></tr></thead><tbody>${secRows}</tbody></table></div>
    <div class="row" style="margin-top:8px"><button class="btn sm" data-a="addRang">+ Rang en tête</button><button class="btn sm ghost" data-a="regenSec">Recalculer automatiquement</button></div>
    ${o.sectionAutoOff ? '<p class="small muted">Section modifiée à la main (le recalcul automatique est suspendu).</p>' : ''}
  </div>` : ''}
  ${mur ? `<div class="card"><h3>Calepinage</h3>
    ${fld('Module préféré (longueur)', 'o.modulePref', o.modulePref, { options: fam.longueurs.map(l => [l, mm(l) + ' m']) })}
    ${fld('Joints décalés d’un rang à l’autre (harpage)', 'o.harpage', o.harpage, { t: 'bool' })}
    ${fld('Position des cages à recouper', 'o.coupe', o.coupe, { t: 'str', options: [['fin', 'En bout de tronçon'], ['debut', 'En début de tronçon'], ['milieu', 'Au milieu']] })}
    ${fld('Faces vues', 'o.facesVues', o.facesVues, { options: [[1, '1 face (soutènement)'], [2, '2 faces (clôture, muret)']] })}
    ${fld('Parement en pierre choisie sur la face vue', 'o.parement', o.parement, { t: 'bool' })}
  </div>
  <div class="card"><h3>Liaisons et accessoires</h3>
    ${fld('Assemblage', 'o.liaison', o.liaison, { t: 'str', options: o.famille === 'es' ? [['spirales', 'Spirales'], ['agrafes', 'Agrafes']] : o.famille === 'pl' ? [['colliers', 'Colliers / clips fabricant'], ['agrafes', 'Agrafes']] : [['agrafes', 'Agrafes (pince)'], ['fil', 'Fil de ligature']] })}
    ${fld('Type d’agrafe', 'o.agrafeType', o.agrafeType, { t: 'str', options: [['agrafe', 'Galva / Galfan'], ['agrafeInox', 'Inox']] })}
    ${o.famille === 'es' ? fld('Panneaux mutualisés entre cages voisines', 'o.mutualiser', o.mutualiser, { t: 'bool', help: 'Une seule grille pour la paroi commune' }) : ''}
    <p class="small muted">Pas des agrafes ${S.ratios.agrafePas} cm, tirants ${o.famille === 'es' ? S.ratios.tirantsES + ' / m² de face vue' : S.ratios.tirantsParRang + ' par cellule et par rang'} — réglables dans Réglages.</p>
  </div>
  <div class="card"><h3>Fondation et drainage</h3>
    ${fld('Assise', 'o.fondation.type', o.fondation.type, { t: 'str', options: [['grave', 'Grave compactée'], ['beton', 'Semelle béton'], ['aucune', 'Sur le sol en place']] })}
    <div class="grid g2">${fld('Épaisseur', 'o.fondation.ep', o.fondation.ep, { u: 'm' })}${fld('Débord', 'o.fondation.debord', o.fondation.debord, { u: 'm' })}</div>
    ${fld('Encastrement (pied enterré)', 'o.encastrement', o.encastrement, { u: 'm' })}
    ${fld('Géotextile côté terre', 'o.geoArriere', o.geoArriere, { t: 'bool' })}${fld('Géotextile en fond de fouille', 'o.geoFond', o.geoFond, { t: 'bool' })}${fld('Drain en pied, côté terre', 'o.drain', o.drain, { t: 'bool' })}
  </div>` : ''}
  ${o.type === 'cloture' || o.type === 'mobilier' || o.poteaux.actif ? `<div class="card"><h3>Poteaux (clôture)</h3>
    ${fld('Poteaux', 'o.poteaux.actif', o.poteaux.actif, { t: 'bool' })}
    <div class="grid g2">${fld('Entraxe', 'o.poteaux.entraxe', o.poteaux.entraxe, { u: 'm' })}${fld('Ancrage', 'o.poteaux.ancrage', o.poteaux.ancrage, { u: 'm' })}</div>
    ${fld('Pose', 'o.poteaux.pose', o.poteaux.pose, { t: 'str', options: [['scelle', 'Scellés béton'], ['platine', 'Sur platine (dalle)']] })}</div>` : ''}
  <div class="card"><h3>Matelas Reno</h3>
    ${fld('Matelas dans cet ouvrage', 'o.reno.actif', o.reno.actif, { t: 'bool' })}
    ${o.reno.actif ? `${fld('Produit', 'o.reno.produitId', o.reno.produitId, { t: 'str', options: cat.produits.filter(p => p.famille === 'reno').map(p => [p.id, p.nom]) })}
    ${fld('Épaisseur', 'o.reno.ep', o.reno.ep, { options: cat.familles.reno.hauteurs.map(h => [h, mm(h) + ' m']) })}
    ${o.mur !== false ? fld('Matelas posé sous le mur (gabions agrafés dessus)', 'o.reno.sousMur', G.renoSous(o), { t: 'bool' }) : ''}
    ${G.renoSous(o) ? `<div class="grid g2">${fld('Débord du matelas derrière le mur', 'o.reno.debordArriere', o.reno.debordArriere || 0, { u: 'm' })}<span></span></div><p class="small muted">Le matelas couvre l’emprise du mur (${mm(G.renoEmprise(o))} m) + le tablier devant ; il est rempli et fermé avant de poser le 1er rang de gabions, agrafé sur son couvercle (bords avant, arrière et extrémités) : ${R.Q.agrafesLiaisonReno} agrafes de liaison.</p>` : ''}
    <div class="grid g2">${fld('Longueur rampante de talus', 'o.reno.rampant', o.reno.rampant, { u: 'm' })}${fld(G.renoSous(o) ? 'Tablier devant le mur (anti-affouillement)' : 'Radier / tapis en pied', 'o.reno.radier', o.reno.radier, { u: 'm' })}</div>
    <div class="grid g2">${fld('Pente du talus (H pour 1 V)', 'o.reno.penteH', o.reno.penteH)}${fld('Vitesse du courant', 'o.reno.vitesse', o.reno.vitesse, { unit: 'm/s' })}</div>
    <p class="small muted">Limite indicative pour ${o.reno.ep} cm : ${G.renoVitesse(+o.reno.ep).lim} m/s. Matelas posés dans le sens de la pente, longueur 2 m en travers.</p>` : ''}
  </div>
  ${o.type === 'renforce' || (o.geogrille && o.geogrille.actif) ? `<div class="card"><h3>Géogrilles (sol renforcé)</h3>
    ${fld('Nappes de géogrilles derrière le parement', 'o.geogrille.actif', o.geogrille.actif, { t: 'bool' })}
    ${fld('Produit', 'o.geogrille.nom', o.geogrille.nom, { t: 'str' })}
    <div class="grid g2">${fld('Longueur des nappes', 'o.geogrille.longueur', o.geogrille.longueur, { u: 'm', help: '≈ 0,7 H mini' })}${fld('Espacement vertical', 'o.geogrille.espacement', o.geogrille.espacement, { u: 'm' })}${fld('Résistance de calcul', 'o.geogrille.Tadm', o.geogrille.Tadm, { unit: 'kN/m' })}${fld('Prix', 'o.geogrille.prixM2', o.geogrille.prixM2, { unit: '€/m²' })}</div>
    <p class="small muted">${R.Q.nNappesGeo} nappes · ${fm(R.Q.geoGrilleS)} m² · remblai renforcé ${fm(R.Q.remblaiRenf)} m³. Vérifié dans l’onglet Stabilité.</p></div>` : ''}
  <div class="card"><h3>Tracé depuis un plan</h3><p class="small muted">Importe une image de plan pour cliquer le mur dessus, ou un DXF pour reprendre la polyligne.</p><button class="btn" data-a="importPlan">Importer un plan</button></div>
  <div class="card"><h3>Notes</h3>${fld('Notes de chantier', 'o.notes', o.notes, { t: 'txt', rows: 6 })}</div>
  </div>`;
}

/* ---------------------------------------------------------------- DESSINS SVG */
const PAL = ['#b9b2a6', '#9fb3a8', '#cbb48f', '#a9abc6', '#c79f93', '#8fb2c6', '#b7c28f', '#c6a3c1'];
function fmtColors(cages) { const keys = [...new Set(cages.map(c => `${c.fromL}×${c.fromW}×${c.h}`))]; const m = {}; keys.forEach((k, i) => m[k] = PAL[i % PAL.length]); return m; }
const defs = print => print ? '' : `<defs><pattern id="stone" width="40" height="30" patternUnits="userSpaceOnUse"><path d="M2 3l12-1 3 9-9 5-7-4zM19 2l14 2-1 10-11 1zM4 19l10-2 5 9-12 2zM21 17l12 1 4 9-15 1zM35 3l5 1v10l-5-1z" fill="#000" fill-opacity=".12"/></pattern><pattern id="hatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v12" stroke="#e11d48" stroke-width="3"/></pattern></defs>`;
function svgElevation(o, R, opt = {}) {
  const cal = R.cal, L = G.totalLength(o); if (!cal.cages.length) return '<p class="muted">Pas de gabions dans cet ouvrage.</p>';
  const zmin = Math.min(0, ...cal.cages.map(c => c.z), ...(o.modeHauteur === 'profil' ? o.profil.map(p => p.terrain) : [0]));
  const zmax = Math.max(...cal.cages.map(c => c.z + c.h), ...(o.modeHauteur === 'profil' ? o.profil.map(p => p.tete) : [0]));
  const pad = Math.max(60, L * 0.03), W = L + 2 * pad, Hh = zmax - zmin + 2 * pad + 40;
  const fs = Math.max(9, Math.min(26, L / 70));
  const col = fmtColors(cal.cages); const sel = opt.sel || {};
  const parEtat = opt.couleur === 'etat';
  const etatCol = { montee: '#F7C58B', remplie: '#9CC4A8' };
  let s = `<svg viewBox="${-pad} ${-zmax - pad} ${W} ${Hh}" xmlns="http://www.w3.org/2000/svg" font-family="Inter,Arial,sans-serif" id="${opt.print ? '' : 'svgElev'}">${defs(opt.print)}`;
  if (o.modeHauteur === 'profil') {
    const pts = o.profil.slice().sort((a, b) => a.x - b.x);
    s += `<polyline points="${pts.map(p => `${p.x},${-p.terrain}`).join(' ')}" fill="none" stroke="#6b4f2a" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
    s += `<polyline points="${pts.map(p => `${p.x},${-p.tete}`).join(' ')}" fill="none" stroke="#ff5f1f" stroke-dasharray="6 4" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
  } else s += `<line x1="${-pad}" x2="${L + pad}" y1="0" y2="0" stroke="#6b4f2a" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
  cal.cages.filter(c => c.si === 0).forEach(c => {
    const k = `${c.fromL}×${c.fromW}×${c.h}`, isSel = sel.key === c.key && sel.pi === c.pi;
    const st = (o.pose || {})[c.id]; const fill = parEtat ? (st && etatCol[st.etat] || '#E7E3DB') : col[k];
    s += `<g data-k="${c.key}" data-pi="${c.pi}" style="cursor:pointer"><rect x="${c.x}" y="${-c.z - c.h}" width="${c.l}" height="${c.h}" fill="${fill}" stroke="${isSel ? '#ff5f1f' : '#3a3a36'}" stroke-width="${isSel ? 3.5 : 1}" vector-effect="non-scaling-stroke"/>`;
    if (!opt.print) s += `<rect x="${c.x}" y="${-c.z - c.h}" width="${c.l}" height="${c.h}" fill="url(#stone)" pointer-events="none"/>`;
    if (c.cut) s += `<rect x="${c.x}" y="${-c.z - c.h}" width="${c.l}" height="${c.h}" fill="${opt.print ? 'none' : 'url(#hatch)'}" fill-opacity=".35" stroke="#e11d48" stroke-width="2" vector-effect="non-scaling-stroke" pointer-events="none"/>`;
    if (parEtat && st && st.photo) s += `<circle cx="${c.x + c.l - fs * 0.7}" cy="${-c.z - c.h + fs * 0.7}" r="${fs * 0.35}" fill="#1C272B" pointer-events="none"/>`;
    if (c.l > fs * 4.6 && c.h > fs * 1.3) s += `<text x="${c.x + c.l / 2}" y="${-c.z - c.h / 2 + fs * 0.35}" font-size="${fs}" text-anchor="middle" fill="#1b1b1b" pointer-events="none">${c.id}</text>`;
    s += `</g>`;
  });
  cal.segs.forEach((sg, i) => {
    if (i) s += `<line x1="${sg.x0}" x2="${sg.x0}" y1="${-zmax - pad * 0.6}" y2="${-zmin + 20}" stroke="#ff5f1f" stroke-dasharray="8 6" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
    if (sg.x1 - sg.x0 > fs * 9) s += `<text x="${(sg.x0 + sg.x1) / 2}" y="${-zmax - pad * 0.35}" font-size="${fs * 1.05}" text-anchor="middle" fill="currentColor" font-weight="700">S${i + 1} — ${mm(sg.x1 - sg.x0)} m${i ? ' · ' + sg.angle + '°' : ''}</text>`;
  });
  const yb = -zmin + pad * 0.55;
  s += `<line x1="0" x2="${L}" y1="${yb}" y2="${yb}" stroke="currentColor" vector-effect="non-scaling-stroke"/><line x1="0" x2="0" y1="${yb - 10}" y2="${yb + 10}" stroke="currentColor" vector-effect="non-scaling-stroke"/><line x1="${L}" x2="${L}" y1="${yb - 10}" y2="${yb + 10}" stroke="currentColor" vector-effect="non-scaling-stroke"/><text x="${L / 2}" y="${yb + fs * 1.3}" font-size="${fs}" text-anchor="middle" fill="currentColor">${mm(L)} m</text>`;
  if (S.reglages.unites.cotesCumulees) cal.segs.forEach((sg, i) => { if (i) s += `<text x="${sg.x0}" y="${yb - 6}" font-size="${fs * 0.8}" text-anchor="middle" fill="currentColor">${mm(sg.x0)}</text>`; });
  s += `<text x="${-pad * 0.5}" y="${-zmax / 2}" font-size="${fs}" text-anchor="middle" fill="currentColor" transform="rotate(-90 ${-pad * 0.5} ${-zmax / 2})">H ${mm(zmax - Math.min(0, zmin))} m</text>`;
  return s + '</svg>';
}
function segFrames(o) { const fr = []; let x = 0, y = 0, a = 0; o.segments.forEach((s, i) => { a += (+s.angle || 0) * Math.PI / 180; fr.push({ x, y, a, l: +s.l }); x += s.l * Math.cos(a); y += s.l * Math.sin(a); }); return fr; }
function svgPlan(o, R, opt = {}) {
  const cal = R.cal, fr = segFrames(o), col = fmtColors(cal.cages);
  const jmin = cal.cages.length ? Math.min(...cal.cages.map(c => c.j)) : 0, jmax = cal.cages.length ? Math.max(...cal.cages.map(c => c.j)) : 0;
  const P = []; const polys = [];
  const tf = (f, u, v) => [f.x + u * Math.cos(f.a) - v * Math.sin(f.a), f.y + u * Math.sin(f.a) + v * Math.cos(f.a)];
  cal.cages.filter(c => c.j === jmin || c.j === jmax).forEach(c => {
    const f = fr[c.seg], sg = cal.segs[c.seg], u0 = c.x - sg.x0;
    const pts = [[u0, c.y], [u0 + c.l, c.y], [u0 + c.l, c.y + c.w], [u0, c.y + c.w]].map(([u, v]) => tf(f, u, v));
    pts.forEach(p => P.push(p)); polys.push({ c, pts, top: c.j === jmax && jmax !== jmin });
  });
  // matelas (radier devant le mur, côté v négatif)
  (R.ren.nappes || []).forEach(m => {
    let rest = m.x, si = 0; while (si < fr.length - 1 && rest > fr[si].l) { rest -= fr[si].l; si++; }
    const f = fr[si]; const pts = [[rest, -m.y], [rest + m.w, -m.y], [rest + m.w, -m.y - m.l], [rest, -m.y - m.l]].map(([u, v]) => tf(f, u, v));
    pts.forEach(p => P.push(p)); polys.push({ m, pts });
  });
  fr.forEach(f => { P.push([f.x, f.y]); P.push(tf(f, f.l, 0)); });
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const fs = Math.max(12, Math.min(60, (x1 - x0) / 40)), pad = Math.max(60, (x1 - x0) * 0.04, fs * 3);
  let s = `<svg viewBox="${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}" xmlns="http://www.w3.org/2000/svg" font-family="Archivo,Arial,sans-serif">${defs(opt.print)}`;
  polys.filter(p => !p.top).forEach(p => {
    if (p.m) s += `<polygon points="${p.pts.map(q => q.join(',')).join(' ')}" fill="#d8d0bd" stroke="#6b665c" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
    else s += `<polygon points="${p.pts.map(q => q.join(',')).join(' ')}" fill="${col[`${p.c.fromL}×${p.c.fromW}×${p.c.h}`]}" stroke="${p.c.cut ? '#e11d48' : '#3a3a36'}" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
  });
  polys.filter(p => p.top).forEach(p => { s += `<polygon points="${p.pts.map(q => q.join(',')).join(' ')}" fill="none" stroke="#ff5f1f" stroke-dasharray="5 4" stroke-width="1.2" vector-effect="non-scaling-stroke"/>`; });
  fr.forEach((f, i) => { const [ax, ay] = tf(f, f.l / 2, -fs * 1.5); s += `<text x="${ax}" y="${ay}" font-size="${fs}" text-anchor="middle" fill="currentColor" font-weight="700">S${i + 1}</text>`; if (i) s += `<circle cx="${f.x}" cy="${f.y}" r="${fs * 0.5}" fill="#ff5f1f"/>`; });
  return s + '</svg>';
}
function svgCoupeV1(o, R, opt = {}) {
  if (o.mur === false || !o.section.length) {
    if (!o.reno.actif) return '';
    const ep = +o.reno.ep, ram = +o.reno.rampant, rad = +o.reno.radier, n = +o.reno.penteH || 2;
    const dx = ram * n / Math.hypot(n, 1), dz = ram / Math.hypot(n, 1);
    const W = rad + dx + 200, Hh = dz + 200;
    return `<svg viewBox="-100 ${-dz - 100} ${W + 100} ${Hh}" xmlns="http://www.w3.org/2000/svg" font-family="Archivo,Arial,sans-serif"><polygon points="0,0 ${rad},0 ${rad + dx},${-dz} ${rad + dx + 100},${-dz} ${rad + dx + 100},80 0,80" fill="#d9c9a8"/><polyline points="0,${-ep} ${rad},${-ep} ${rad + dx},${-dz - ep}" fill="none" stroke="#6b665c" stroke-width="${ep}" stroke-opacity=".7"/><text x="${rad / 2}" y="${-ep - 20}" font-size="${Math.max(14, W / 50)}" text-anchor="middle" fill="currentColor">radier ${mm(rad)} m</text><text x="${rad + dx / 2}" y="${-dz / 2 - 40}" font-size="${Math.max(14, W / 50)}" text-anchor="middle" fill="currentColor">talus ${mm(ram)} m · ${n}/1</text></svg>`;
  }
  const sec = o.section, beta = (+o.fruit || 0) * Math.PI / 180, st = opt.st;
  const rot = (x, z) => [x * Math.cos(beta) + z * Math.sin(beta), z * Math.cos(beta) - x * Math.sin(beta)];
  const RS = G.renoSous(o), epR = RS ? +o.reno.ep : 0, empR = RS ? G.renoEmprise(o) : 0;
  const B = Math.max(...sec.map(r => r.av + r.b), empR), H = sec.reduce((t, r) => t + r.h, 0) + epR;
  const fd = o.fondation, D = +o.encastrement || 0, ti = Math.tan((+o.sol.i || 0) * Math.PI / 180);
  const ext = Math.max(B * 1.2, H * 1.2);
  const fs = Math.max(8, Math.min(H / 14, (B + ext) / 22));
  const radier = o.reno && o.reno.actif ? +o.reno.radier || 0 : 0;
  const X0 = -Math.max(120, B * 0.6, Math.min(radier, B * 3) + 60), X1 = B + ext, Z0 = -(fd.type !== 'aucune' ? fd.ep : 0) - 60, Z1 = H + ext * ti + 80;
  const top = rot(B, H);
  let s = `<svg viewBox="${X0} ${-Z1} ${X1 - X0} ${Z1 - Z0}" xmlns="http://www.w3.org/2000/svg" font-family="Archivo,Arial,sans-serif">${defs(opt.print)}`;
  const retient = ['soutenement', 'berge', 'seuil'].includes(o.type);
  // terrain arrière et avant
  if (retient) s += `<polygon points="${top[0]},${-top[1]} ${X1},${-(top[1] + (X1 - top[0]) * ti)} ${X1},${-Z0} ${rot(B, 0)[0]},${-Z0} ${rot(B, 0)[0]},${-rot(B, 0)[1]}" fill="#d9c9a8"/>`;
  else s += `<polygon points="${B},${-D} ${X1},${-D} ${X1},${-Z0} ${B},${-Z0}" fill="#d9c9a8"/>`;
  s += `<polygon points="${X0},${-D} 0,${-D} 0,${-Z0} ${X0},${-Z0}" fill="#d9c9a8"/>`;
  s += `<rect x="0" y="0" width="${rot(B, 0)[0]}" height="${-Z0}" fill="#d9c9a8"/>`;
  if (fd.type !== 'aucune') s += `<rect x="${-fd.debord}" y="0" width="${B + 2 * fd.debord}" height="${fd.ep}" fill="${fd.type === 'beton' ? '#bfc4c6' : '#a89f8c'}" stroke="#555" vector-effect="non-scaling-stroke"/>`;
  if (RS) { const rl = Math.min(radier, -X0 - 20), pr = `${-rl},${-epR} ${empR},${-epR} ${empR},0 ${-rl},0`;
    s += `<polygon points="${pr}" fill="#c9c1b0" stroke="#3a3a36" stroke-width="1.2" vector-effect="non-scaling-stroke"/>${opt.print ? '' : `<polygon points="${pr}" fill="url(#stone)"/>`}<text x="${-rl + fs * 0.5}" y="${-epR - fs * 0.6}" font-size="${fs}" text-anchor="start" fill="currentColor">matelas ${mm(+o.reno.ep)} m sous le mur${radier ? ' + tablier ' + mm(radier) + ' m' : ''}</text>`;
    const r0 = sec[0], a0 = rot(r0.av, epR), b0 = rot(r0.av + r0.b, epR);
    [a0, b0].forEach(p => { s += `<path d="M${p[0] - 6} ${-p[1] - 7}l6 7l6 -7" fill="none" stroke="#ff5f1f" stroke-width="2" vector-effect="non-scaling-stroke"/>`; });
    s += `<text x="${a0[0] - 10}" y="${-a0[1] - 10}" font-size="${fs * 0.85}" fill="#ff5f1f" text-anchor="end">agrafé</text>`;
  } else if (radier) { const ep = +o.reno.ep, rl = Math.min(radier, -X0 - 20); s += `<rect x="${-rl}" y="${-D - ep}" width="${rl}" height="${ep}" fill="#b9b2a6" stroke="#3a3a36" vector-effect="non-scaling-stroke"/><text x="${-rl / 2}" y="${-D - ep - 8}" font-size="${fs}" text-anchor="middle" fill="currentColor">matelas ${mm(radier)} m</text>`; }
  let z = epR;
  sec.forEach((r, i) => {
    const pts = [[r.av, z], [r.av + r.b, z], [r.av + r.b, z + r.h], [r.av, z + r.h]].map(([x, y]) => rot(x, y));
    s += `<polygon points="${pts.map(p => `${p[0]},${-p[1]}`).join(' ')}" fill="#b9b2a6" stroke="#3a3a36" stroke-width="1.2" vector-effect="non-scaling-stroke"/>`;
    if (!opt.print) s += `<polygon points="${pts.map(p => `${p[0]},${-p[1]}`).join(' ')}" fill="url(#stone)"/>`;
    const c = rot(r.av + r.b / 2, z + r.h / 2); s += `<text x="${c[0]}" y="${-c[1] + fs * 0.35}" font-size="${fs}" text-anchor="middle" fill="#1b1b1b">R${i + 1} · ${mm(r.b)}</text>`;
    z += r.h;
  });
  if (o.geoArriere) { const a = rot(B + 4, 0), b = rot(B + 4, H); s += `<line x1="${a[0]}" y1="${-a[1]}" x2="${b[0]}" y2="${-b[1]}" stroke="#ff5f1f" stroke-width="2.5" stroke-dasharray="7 4" vector-effect="non-scaling-stroke"/>`; }
  if (o.drain) { const a = rot(B + 15, 12); s += `<circle cx="${a[0]}" cy="${-a[1]}" r="9" fill="#fff" stroke="#2563eb" stroke-width="2" vector-effect="non-scaling-stroke"/>`; }
  if (retient && +o.sol.q) { for (let k = 0; k < 5; k++) { const x = top[0] + 30 + k * ext / 6, zz = top[1] + (x - top[0]) * ti; s += `<line x1="${x}" x2="${x}" y1="${-zz - 50}" y2="${-zz - 4}" stroke="#c01c28" stroke-width="1.5" vector-effect="non-scaling-stroke" marker-end=""/><path d="M${x - 6} ${-zz - 14}L${x} ${-zz - 3}L${x + 6} ${-zz - 14}" fill="#c01c28"/>`; } s += `<text x="${top[0] + ext / 2}" y="${-(top[1] + ext / 2 * ti) - 58}" font-size="${fs}" fill="#c01c28" text-anchor="middle">q = ${o.sol.q} kPa</text>`; }
  if (st && st.glob) { const g = st.glob; s += `<circle cx="${g.xc * 100}" cy="${-g.zc * 100}" r="${g.R * 100}" fill="none" stroke="#7c3aed" stroke-width="1.5" stroke-dasharray="6 5" vector-effect="non-scaling-stroke"/><text x="${g.xc * 100}" y="${-g.zc * 100}" font-size="${fs}" fill="#7c3aed">F = ${fm(g.F)}</text>`; }
  if (st) { // poussée
    const b = st.base, mid = { x: (b.A.x + b.B.x) / 2 * 100, z: (b.A.z + b.B.z) / 2 * 100 };
    const lx = mid.x + 90, lz = mid.z + 30;
    s += `<line x1="${lx}" y1="${-lz}" x2="${mid.x + 8}" y2="${-mid.z}" stroke="#c01c28" stroke-width="3" vector-effect="non-scaling-stroke"/><text x="${lx + 6}" y="${-lz}" font-size="${fs}" fill="#c01c28">Pa ${fm(b.Paq, 1)} kN/ml</text>`;
    const sp = b.sPos * 100, base = rot(sp, 0); s += `<path d="M${base[0] - 8} ${-base[1] + 22}L${base[0]} ${-base[1] + 4}L${base[0] + 8} ${-base[1] + 22}z" fill="#137a3a"/><text x="${base[0]}" y="${-base[1] + 22 + fs}" font-size="${fs}" fill="#137a3a" text-anchor="middle">R (e = ${fm(b.e)} m)</text>`;
  }
  s += `<text x="${X0 + 10}" y="${-Math.max(D, epR) - (RS ? fs * 2.2 : 10)}" font-size="${fs}" fill="currentColor">côté vue</text><text x="${X1 - 10}" y="${-(top[1] + (X1 - top[0]) * ti) - 10}" font-size="${fs}" fill="currentColor" text-anchor="end">${retient ? 'talus' + (o.sol.i ? ' ' + o.sol.i + '°' : '') : ''}</text>`;
  return s + '</svg>';
}
function svgReno(o, R, opt = {}) {
  const n = R.ren.nappes; if (!n.length) return '';
  const L = R.ren.L, Rr = R.ren.R, pad = Math.max(40, L * 0.03), fs = Math.max(9, Math.min(22, L / 70));
  let s = `<svg viewBox="${-pad} ${-pad} ${L + 2 * pad} ${Rr + 2 * pad}" xmlns="http://www.w3.org/2000/svg" font-family="Archivo,Arial,sans-serif">`;
  n.forEach(m => { s += `<rect x="${m.x}" y="${m.y}" width="${m.w}" height="${m.l}" fill="#d8d0bd" stroke="${m.cut ? '#e11d48' : '#555'}" stroke-width="1" vector-effect="non-scaling-stroke"/>`; if (m.w > fs * 3) s += `<text x="${m.x + m.w / 2}" y="${m.y + m.l / 2}" font-size="${fs}" text-anchor="middle" fill="#222">${m.id} · ${mm(m.l)}</text>`; });
  if (R.ren.sousMur) { const y0 = +o.reno.radier || 0; s += `<rect x="0" y="${y0}" width="${L}" height="${R.ren.sousMur}" fill="#ff5f1f" fill-opacity=".12" stroke="#ff5f1f" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"/><text x="${L / 2}" y="${y0 + R.ren.sousMur / 2 + fs * 1.6}" font-size="${fs}" text-anchor="middle" fill="#c2410c" font-weight="700">emprise du mur : gabions posés et agrafés sur le matelas</text>`; }
  if (o.reno.radier && o.reno.rampant) s += `<line x1="${-pad / 2}" x2="${L + pad / 2}" y1="${o.reno.radier}" y2="${o.reno.radier}" stroke="#ff5f1f" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"/>`;
  return s + '</svg>';
}

let SEL = {};
function tabCal(o, R) {
  const cal = R.cal, col = fmtColors(cal.cages), vue = S.cur.vue || 'elev', coul = S.cur.couleur || 'format';
  const counts = {}; cal.cages.filter(c => c.si === 0).forEach(c => { const k = `${c.fromL}×${c.fromW}×${c.h}`; counts[k] = (counts[k] || 0) + 1; });
  const manuels = Object.keys(o.manuel || {}).length;
  let dessin = '', leg = '';
  if (vue === 'elev') {
    dessin = svgElevation(o, R, { sel: SEL, couleur: coul });
    leg = coul === 'etat' ? `<span><i style="background:#E7E3DB"></i>à poser</span><span><i style="background:#F7C58B"></i>montée</span><span><i style="background:#9CC4A8"></i>remplie</span>` :
      Object.entries(counts).map(([k, n]) => `<span><i style="background:${col[k]}"></i>${k.split('×').map(v => mm(+v)).join(' × ')} m : ${n}</span>`).join('') + '<span><i style="background:#FBD5DD;border-color:#E11D48"></i>à recouper</span>';
  } else if (vue === 'plan') dessin = svgPlan(o, R);
  else if (vue === 'coupe') dessin = svgCoupe(o, R);
  else dessin = vue3dHtml(o, R);
  const vues = [['elev', 'Élévation'], ['plan', 'Plan'], ['coupe', 'Coupe'], ['3d', '3D']];
  return `${R.Q.alertes.map(a => `<div class="alert">${esc(a)}</div>`).join('')}
  <div class="split"><div class="grow">
  ${o.mur !== false && cal.cages.length ? `<div class="draw"><div class="drawbar"><div class="seg" role="group" aria-label="Vue">${vues.map(([k, l]) => `<button class="${vue === k ? 'on' : ''}" data-a="vue" data-x="${k}">${l}</button>`).join('')}</div>
    ${vue === 'elev' ? `<div class="seg" role="group" aria-label="Couleurs"><button class="${coul === 'format' ? 'on' : ''}" data-a="couleur" data-x="format">Par format</button><button class="${coul === 'etat' ? 'on' : ''}" data-a="couleur" data-x="etat">Par état de pose</button></div>` : ''}
    ${vue === '3d' ? barre3D() : ''}
    <span class="small muted" style="margin-left:auto">${vue === 'elev' ? 'Clique une cage · glisse-la sur une autre pour échanger' + (manuels ? ' · ' + manuels + ' rang(s) modifié(s)' : '') : ''}</span><button class="btn sm ghost" data-a="${vue === '3d' && v3ok() ? 'v3plein' : 'zoom'}" data-x="${vue}">Plein écran</button></div>
    <div class="drawin">${dessin}${leg ? `<div class="legend">${leg}</div>` : ''}</div></div>` : `<div class="draw"><div class="drawbar"><div class="seg" role="group" aria-label="Vue"><button class="${vue !== '3d' ? 'on' : ''}" data-a="vue" data-x="coupe">Coupe</button>${R.ren.nappes.length ? `<button class="${vue === '3d' ? 'on' : ''}" data-a="vue" data-x="3d">3D</button>` : ''}</div>${vue === '3d' && R.ren.nappes.length ? barre3D() : ''}</div><div class="drawin">${vue === '3d' && R.ren.nappes.length ? vue3dHtml(o, R) : svgCoupe(o, R)}</div></div>`}
  ${R.ren.nappes.length ? `<div class="draw"><div class="drawbar"><b>Matelas Reno (développé)</b><span class="small muted">${R.ren.nappes.length} matelas · ${fm(R.ren.surface)} m² · colonnes de 2 m</span></div><div class="drawin">${svgReno(o, R)}</div></div>` : ''}
  <details class="card"><summary><b>Liste des cages numérotées (${cal.cages.length})</b></summary><div class="scroll"><table><thead><tr><th>N°</th><th>Tronçon</th><th>Rang</th><th class="n">Abscisse (m)</th><th class="n">L × l × h (m)</th><th>Format commandé</th><th>État</th></tr></thead><tbody>
  ${cal.cages.map(c => `<tr><td>${c.id}${c.nStrips > 1 ? '.' + (c.si + 1) : ''}</td><td>S${c.seg + 1}</td><td>R${c.j + 1}</td><td class="n">${mm(c.x - cal.segs[c.seg].x0)}</td><td class="n">${mm(c.l)} × ${mm(c.w)} × ${mm(c.h)}</td><td>${mm(c.fromL)} × ${mm(c.fromW)} × ${mm(c.h)}</td><td>${c.cut ? '<span class="tag ko">à recouper</span> ' : ''}${c.manuel ? '<span class="tag">manuel</span> ' : ''}${etatTag(o, c.id)}</td></tr>`).join('')}
  </tbody></table></div></details>
  </div><aside class="side">${panneauCage(o, R)}${vue === '3d' && v3ok() ? panneauDecor(o) : ''}</aside></div>`;
}
function tabQte(o, R) {
  const Q = R.Q, fam = S.catalogue.familles[o.famille], prod = G.produit(S.catalogue, o.produitId);
  const k = (v, l, acc) => `<div class="kpi ${acc ? 'acc' : ''}"><b>${v}</b><span>${l}</span></div>`;
  const fmts = Object.values(Q.formats);
  const es = o.famille === 'es';
  return `<div class="kpis">
    ${k(f0(Q.nCages), 'cages gabions', true)}${Q.nNappes ? k(f0(Q.nNappes), 'matelas Reno') : ''}${es ? k(f0(Q.nPanneaux), 'grilles (panneaux) à commander') : ''}${k(fm(Q.Vtot), 'm³ de gabions')}
    ${k(f1(Q.tPierre), 't de pierre (' + f1(Q.m3Pierre) + ' m³ vrac)')}${k(f0(Q.agrafes), es && o.liaison !== 'agrafes' ? 'agrafes de liaison' : 'agrafes')}${k(f0(Q.tirants + Q.tirantsAngle), 'tirants')}${k(f0(Q.acier), 'kg d’acier')}
  </div>
  ${Q.alertes.map(a => `<div class="alert">${esc(a)}</div>`).join('')}
  <div class="grid g2">
  ${fmts.length ? `<div class="card"><h3>Gabions par format <small>${esc(prod.nom)} — ${esc(fam.norme)}</small></h3><div class="scroll"><table><thead><tr><th>Format L × l × h (m)</th><th class="n">Quantité</th><th class="n">dont à recouper</th><th class="n">Diaphragmes / u</th><th class="n">Volume (m³)</th></tr></thead><tbody>
    ${fmts.map(f => `<tr><td style="white-space:nowrap">${mm(f.L)} × ${mm(f.W)} × ${mm(f.H)}</td><td class="n">${f.n}</td><td class="n">${f.coupes || ''}</td><td class="n">${Math.max(0, Math.ceil(f.L / 100 - 0.01) - 1)}</td><td class="n">${fm(f.vol)}</td></tr>`).join('')}
    </tbody><tfoot><tr><td>Total</td><td class="n">${Q.nCages}</td><td class="n">${Q.nCoupes || ''}</td><td class="n">${Q.diaph}</td><td class="n">${fm(Q.V)}</td></tr></tfoot></table></div>
    <p class="small muted">${f0(Q.nCellules)} cellules de 1 m · ${fm(Q.surfGrillage)} m² de grillage · face vue ${fm(Q.faceVue)} m²</p></div>` : ''}
  ${Object.keys(Q.renoFormats).length ? `<div class="card"><h3>Matelas Reno</h3><table><thead><tr><th>Format (m)</th><th class="n">Quantité</th><th class="n">à recouper</th><th class="n">Volume (m³)</th></tr></thead><tbody>${Object.values(Q.renoFormats).map(f => `<tr><td>${mm(f.L)} × 2,00 × ${mm(f.H)}</td><td class="n">${f.n}</td><td class="n">${f.coupes || ''}</td><td class="n">${fm(f.vol)}</td></tr>`).join('')}</tbody></table><p class="small muted">${fm(Q.renoS)} m² revêtus${Q.piquets ? ' · ' + Q.piquets + " piquets d'ancrage" : ''}</p></div>` : ''}
  ${es ? `<div class="card"><h3>Grilles (panneaux électrosoudés) <small>${o.mutualiser ? 'parois communes mutualisées' : 'en cages complètes'}</small></h3><div class="scroll"><table><thead><tr><th>Panneau (cm)</th><th class="n">Mutualisé</th><th class="n">En kits</th></tr></thead><tbody>
    ${Object.keys(Q.panneauxKit).map(kk => `<tr><td>${esc(kk)}</td><td class="n">${Q.panneaux[kk] || 0}</td><td class="n">${Q.panneauxKit[kk]}</td></tr>`).join('')}
    </tbody><tfoot><tr><td>Total</td><td class="n">${Q.nPanneaux}</td><td class="n">${Q.nPanneauxKit}</td></tr></tfoot></table></div>
    <p class="small muted">Mutualiser économise ${Q.nPanneauxKit - (o.mutualiser ? Q.nPanneaux : Q.nPanneauxKit) > 0 ? Q.nPanneauxKit - Q.nPanneaux : 0} grilles. Masse treillis ${fm(G.kgm2(prod))} kg/m².</p></div>` : ''}
  <div class="card"><h3>Accessoires</h3><table><tbody>
    ${Q.agrafes ? `<tr><td>${esc((S.catalogue.accessoires[o.agrafeType] || S.catalogue.accessoires.agrafe).nom)} (pas ${S.ratios.agrafePas} cm)</td><td class="n">${f0(Q.agrafes)} u</td></tr>` : ''}
    ${Q.agrafesLiaisonReno ? `<tr><td class="muted">dont liaison gabions / matelas (1er rang agrafé sur le couvercle)</td><td class="n">${f0(Q.agrafesLiaisonReno)} u</td></tr>` : ''}
    ${Object.entries(Q.spirales).map(([l, n]) => `<tr><td>Spirales ${l} cm</td><td class="n">${n} u</td></tr>`).join('')}
    ${Q.filKg ? `<tr><td>Fil de ligature ${S.ratios.filDiam} mm</td><td class="n">${f1(Q.filKg)} kg</td></tr>` : ''}
    ${Q.tirants ? `<tr><td>Tirants / raidisseurs (faces vues)</td><td class="n">${Q.tirants} u</td></tr>` : ''}
    ${Q.tirantsAngle ? `<tr><td>Tirants d'angle (${Q.nAngles} angle(s))</td><td class="n">${Q.tirantsAngle} u</td></tr>` : ''}
    ${Q.piquets ? `<tr><td>Piquets d'ancrage matelas</td><td class="n">${Q.piquets} u</td></tr>` : ''}
    ${Q.poteaux ? `<tr><td>Poteaux de clôture (${o.poteaux.pose === 'platine' ? 'sur platine' : 'scellés'})</td><td class="n">${Q.poteaux} u</td></tr>` : ''}
    <tr><td>Longueur d'arêtes à assembler</td><td class="n">${f1(Q.edgeTotal)} ml</td></tr>
  </tbody></table></div>
  <div class="card"><h3>Matériaux et terrassement</h3><table><tbody>
    <tr><td>Pierre de remplissage (γ gabion ${fm(Q.gammaG)} t/m³, pertes ${S.ratios.pertePierre} %)</td><td class="n">${f1(Q.tPierre)} t</td></tr>
    <tr><td>soit en volume vrac (${S.ratios.densiteVrac} t/m³)</td><td class="n">${f1(Q.m3Pierre)} m³</td></tr>
    ${Q.tParement ? `<tr><td>dont pierre de parement (face vue)</td><td class="n">${f1(Q.tParement)} t</td></tr>` : ''}
    <tr><td>Granulométrie</td><td class="n small">${esc(Q.granulometrie.split(' (')[0])}</td></tr>
    ${Q.geoS ? `<tr><td>Géotextile (recouvrements ${S.ratios.recouvrementGeo} %)</td><td class="n">${f1(Q.geoS)} m²</td></tr>` : ''}
    ${Q.drainL ? `<tr><td>Drain Ø100</td><td class="n">${f1(Q.drainL)} ml</td></tr>` : ''}
    ${Q.drainantT ? `<tr><td>Matériau drainant derrière le mur</td><td class="n">${f1(Q.drainantT)} t</td></tr>` : ''}
    ${Q.fondV ? `<tr><td>${Q.fondType === 'beton' ? 'Béton de semelle' : 'Grave d’assise'}</td><td class="n">${fm(Q.fondV)} m³</td></tr>` : ''}
    ${Q.scellV ? `<tr><td>Béton de scellement des poteaux</td><td class="n">${fm(Q.scellV)} m³</td></tr>` : ''}
    <tr><td>Déblais estimés</td><td class="n">${f1(Q.deblai)} m³</td></tr>
  </tbody></table></div>
  <div class="card"><h3>Bilan carbone <small>estimation</small></h3>
    <p style="font-size:28px;margin:0;font-weight:800">${fm(Q.co2 / 1000, 1)} t CO₂e</p>
    <p class="small muted">Acier ${f0(Q.acier)} kg, pierre ${f1(Q.tPierre)} t sur ${S.ratios.distanceCarriere} km. Mur équivalent en béton armé ≈ ${fm(Q.co2Beton / 1000, 1)} t CO₂e (${Q.co2Beton ? f0((1 - Q.co2 / Q.co2Beton) * 100) : 0} % d’écart). Facteurs réglables.</p></div>
  </div>`;
}

function tabPrix(o, R) {
  const P = R.prix, lots = [...new Set(P.lignes.map(l => l.lot))];
  return `<div class="kpis">${[['Déboursé sec', fe(P.sec)], ['Total HT', fe(P.ht)], ['TVA', fe(P.tva)], ['Total TTC', fe(P.ttc)], ['Prix au m³ HT', R.Q.Vtot ? fe(P.ht / R.Q.Vtot) : '—'], ['Prix au ml HT', fe(P.ht / Math.max(0.01, R.Q.Lw))]].map(([l, v], i) => `<div class="kpi ${i === 1 ? 'acc' : ''}"><b>${v}</b><span>${l}</span></div>`).join('')}</div>
  <div class="grid g4">${fld('Marge', 'o.prix.marge', o.prix.marge, { unit: '%' })}${fld('Remise fournisseur', 'o.prix.coefRemise', o.prix.coefRemise, { unit: '%' })}${fld('TVA', 'o.prix.tva', o.prix.tva, { unit: '%' })}${fld('Transport (forfait)', 'o.prix.transport', o.prix.transport, { unit: '€' })}${fld('Divers (forfait)', 'o.prix.divers', o.prix.divers, { unit: '€' })}${fld('Jours d’engin en plus', 'o.prix.jours', o.prix.jours, { unit: 'j' })}</div>
  <div class="card"><h3>Détail du chiffrage <small>prix unitaires modifiables (vide = catalogue)</small></h3><div class="scroll"><table><thead><tr><th>Désignation</th><th class="n">Qté</th><th>U</th><th class="n">PU HT</th><th class="n">Total</th></tr></thead><tbody>
  ${lots.map(lot => `<tr><td colspan="5"><b>${esc(lot)}</b></td></tr>` + P.lignes.map((l, i) => l.lot !== lot ? '' : `<tr><td>${esc(l.des)}</td><td class="n">${fm(l.qte)}</td><td>${esc(l.unite)}</td><td class="n"><input style="width:100px;text-align:right" type="number" step="any" data-pu="${i}" value="${l.ov ? l.pu : ''}" placeholder="${fm(l.pu)}"></td><td class="n">${fe(l.total)}</td></tr>`).join('')).join('')}
  </tbody><tfoot><tr><td colspan="4">Déboursé sec</td><td class="n">${fe(P.sec)}</td></tr>${P.remise ? `<tr><td colspan="4">Remise</td><td class="n">− ${fe(P.remise)}</td></tr>` : ''}<tr><td colspan="4">Total HT (marge ${o.prix.marge} %)</td><td class="n">${fe(P.ht)}</td></tr></tfoot></table></div>
  <div class="row" style="margin-top:10px"><button class="btn p" data-a="pdfDevis">Devis PDF</button><button class="btn" data-a="xlsOu">Excel</button><button class="btn ghost" data-a="csvOu">CSV</button></div></div>`;
}
function tabCmd(o, R) {
  const C = R.cmd, P = R.prix, maxj = Math.max(...P.planning.map(t => t.j), 1);
  return `<div class="grid g2"><div class="card"><h3>Bon de commande <small>arrondi aux conditionnements</small></h3>
  ${Object.entries(C).map(([f, items]) => `<h3 style="margin-top:12px">${esc(f)}</h3><div class="scroll"><table><thead><tr><th>Article</th><th class="n">Besoin</th><th>Conditionnement</th><th class="n">À commander</th></tr></thead><tbody>${items.map(it => `<tr><td>${esc(it.des)}</td><td class="n">${fm(it.qte)} ${esc(it.unite)}</td><td>${it.nCond} × ${esc(it.condNom)}</td><td class="n">${fm(it.cmd, it.cond === 1 ? 2 : 0)} ${esc(it.unite)}</td></tr>`).join('')}</tbody></table></div>`).join('')}
  <div class="row" style="margin-top:10px"><button class="btn p" data-a="pdfCmd">Bon de commande PDF</button></div></div>
  <div class="card"><h3>Planning estimé <small>${P.jours} jour(s) au total, 1 équipe</small></h3><div class="gantt">${P.planning.map(t => `<div><span>${esc(t.tache)}</span><i style="width:${Math.max(4, t.j / maxj * 100)}%"></i><span class="n">${fm(t.j, 1)} j</span></div>`).join('')}</div>
  <p class="small muted">Rendements réglables dans Réglages : ${S.ratios.rendementDT} m³/j (souple), ${S.ratios.rendementES} m³/j (rigide), ${S.ratios.rendementReno} m²/j (matelas).</p>
  <h3 style="margin-top:16px">Conseils de pose</h3><ul class="small">${conseilsPose(o, R).map(c => `<li>${esc(c)}</li>`).join('')}</ul></div></div>`;
}
function conseilsPose(o, R) {
  const L = [];
  if (o.famille === 'dt') L.push('Déplier et assembler les cages à plat, lever les faces et diaphragmes, ligaturer les arêtes avant mise en place.', 'Tendre les cages (tire-fort ou barre) avant remplissage pour une face bien plane.', 'Remplir par couches de 1/3 de la hauteur : poser 2 tirants par cellule à 1/3 et 2/3 sur chaque face vue.');
  if (o.famille === 'es') L.push('Assembler les panneaux avec spirales (ou agrafes au pas de 15 cm maxi).', 'Poser les raidisseurs/tirants à ~4 par m² de face vue avant remplissage, et des tirants d’angle aux coins.');
  if (o.famille === 'reno') L.push('Poser les matelas dans le sens de la pente, les ancrer en tête et en pied ; piqueter si la pente dépasse 1/2.');
  if (G.renoSous(o)) L.push('Commencer par le matelas : le poser sur le géotextile sous toute l’emprise du mur et le tablier, le remplir et fermer son couvercle.', `Poser ensuite le 1er rang de gabions sur le matelas et l’agrafer au couvercle sur les bords avant et arrière et aux extrémités de chaque cage (pas ${S.ratios.agrafePas} cm, ${R.Q.agrafesLiaisonReno} agrafes) : gabions et matelas travaillent ensemble.`, 'Le tablier devant le mur doit pouvoir suivre l’affouillement : ne pas le bloquer, le prolonger au-delà de la profondeur d’affouillement prévisible.');
  L.push(`Pierre dure, non gélive, granulométrie ${R.Q.granulometrie.split(' (')[0]} ; pierres choisies à la main sur la face vue.`);
  L.push('Ne pas remplir une cage d’un coup : remplir les cellules voisines en parallèle (écart maxi 30 cm) pour ne pas déformer les diaphragmes.');
  L.push('Fermer les couvercles en les tendant, agrafer sur tout le périmètre et sur les diaphragmes.');
  if (o.harpage) L.push('Décaler les joints verticaux d’un rang à l’autre (harpage), comme indiqué sur l’élévation.');
  if (o.geoArriere) L.push('Géotextile entre gabions et terrain pour éviter l’entraînement des fines ; remblai compacté par couches de 30 cm.');
  if (R.Q.nAngles) L.push('Aux angles, croiser les cages des rangs successifs et ajouter des tirants d’angle.');
  return L;
}

/* ---------------------------------------------------------------- CHANTIER (récap) */
function viewChantier() {
  const c = CH(); if (!c) return '<div class="page">Aucun chantier.</div>';
  const res = c.ouvrages.map(o => ({ o, R: calcFree(o) }));
  const tot = res.reduce((t, { o, R }) => { const p = poseStats(o, R); t.cages += R.Q.nCages + R.Q.nNappes; t.posees += p.remplies; t.V += R.Q.Vtot; t.pierre += R.Q.tPierre; t.ht += R.prix.ht; t.ttc += R.prix.ttc; t.j += R.prix.jours; t.grilles += R.Q.nPanneaux; return t; }, { cages: 0, posees: 0, V: 0, pierre: 0, ht: 0, ttc: 0, j: 0, grilles: 0 });
  return `<div class="page"><div class="phead"><div style="flex:1 1 400px"><input class="title" style="font:800 30px Archivo,Inter,sans-serif;border:1px solid transparent;background:transparent;padding:0 4px" data-b="c.nom" data-t="str" value="${esc(c.nom)}" aria-label="Nom du chantier"><p>${c.ouvrages.length} ouvrage(s) · ${esc(c.client || 'client non renseigné')}</p></div>
   <div class="row"><button class="btn p" data-a="nouveau">+ Ouvrage</button><button class="btn s" data-a="visite">Visite de site${(c.visite && c.visite.photos.length) ? ' (' + c.visite.photos.length + ' photos)' : ''}</button><button class="btn ghost" data-a="pdfCh">Dossier chantier PDF</button><button class="btn ghost" data-a="xlsCh">Excel</button><button class="btn ghost" data-a="suiteExport">Envoyer à la Suite Chantier</button><button class="btn ghost" data-a="dupCh">Dupliquer</button><button class="btn ghost" data-a="delCh">Supprimer</button></div></div>
  <div class="kpis">${[['éléments', f0(tot.cages)], ['posés', tot.cages ? f0(tot.posees / tot.cages * 100) + ' %' : '—'], ['m³ de gabions', fm(tot.V)], ['t de pierre', f1(tot.pierre)], ['jours', fm(tot.j, 1)], ['Total HT', fe(tot.ht)]].map(([l, v], i) => `<div class="kpi ${i === 5 ? 'acc' : ''}"><b>${v}</b><span>${l}</span></div>`).join('')}</div>
  <div class="split"><div class="grow"><div class="card"><h3>Ouvrages</h3><div class="scroll"><table><thead><tr><th>Ouvrage</th><th class="n">Long. (m)</th><th class="n">m³</th><th>Pose</th><th>Stabilité</th><th>Devis</th><th class="n">HT</th></tr></thead><tbody>${res.map(({ o, R }) => `<tr><td><a href="#" data-a="openOu" data-x="${c.id}|${o.id}">${esc(o.nom)}</a>${o.variante ? ` <span class="tag">${esc(o.variante)}</span>` : ''}${o.retenue ? ' <span class="tag ok">retenue</span>' : ''}</td><td class="n">${fm(R.Q.Lw)}</td><td class="n">${fm(R.Q.Vtot)}</td><td>${poseStats(o, R).pct} %</td><td>${R.st ? `<span class="tag ${R.st.ok ? 'ok' : 'ko'}">${R.st.ok ? 'OK' : 'à revoir'}</span>` : '<span class="muted">—</span>'}</td><td>${devisTag(o)}</td><td class="n">${fe(R.prix.ht)}</td></tr>`).join('')}</tbody></table></div></div></div>
  <aside class="side"><div class="card"><h3>Informations</h3>${fld('Client', 'c.client', c.client, { t: 'str' })}${fld('Adresse du chantier', 'c.adresse', c.adresse, { t: 'str' })}<div class="grid g2">${fld('Référence', 'c.ref', c.ref, { t: 'str' })}${fld('Date', 'c.date', c.date, { t: 'str' })}</div></div></aside></div></div>`;
}
/* ---------------------------------------------------------------- CATALOGUE */
function viewCatalogue() {
  const cat = S.catalogue, rg = S.reglages.tarifs;
  const famRows = Object.entries(cat.familles).map(([k, f]) => `<tr><td><b>${esc(f.nom)}</b><br><small class="muted">${esc(f.norme)}</small></td>${['longueurs', 'largeurs', 'hauteurs'].map(a => `<td><input data-list="${k}.${a}" value="${f[a].map(v => fm(v / 100)).join(' ; ')}" aria-label="${a}"></td>`).join('')}</tr>`).join('');
  const prodRows = cat.produits.map((p, i) => `<tr><td><select data-b="catalogue.produits.${i}.famille" data-t="str" aria-label="Famille">${Object.keys(cat.familles).map(k => `<option ${k === p.famille ? 'selected' : ''} value="${k}">${esc(cat.familles[k].court)}</option>`).join('')}</select></td><td><input data-b="catalogue.produits.${i}.nom" data-t="str" value="${esc(p.nom)}" aria-label="Nom"></td><td><input data-b="catalogue.produits.${i}.mx" data-t="num" value="${p.mx}" style="width:64px" aria-label="Maille x"></td><td><input data-b="catalogue.produits.${i}.my" data-t="num" value="${p.my}" style="width:64px" aria-label="Maille y"></td><td><input data-b="catalogue.produits.${i}.fil" data-t="num" value="${p.fil}" style="width:64px" aria-label="Fil"></td><td><input data-b="catalogue.produits.${i}.revetement" data-t="str" value="${esc(p.revetement)}" aria-label="Revêtement"></td><td><input data-b="catalogue.produits.${i}.kgm2" data-t="num" value="${p.kgm2}" style="width:72px" aria-label="kg/m²"></td><td><input data-b="catalogue.produits.${i}.prixM2" data-t="num" value="${p.prixM2}" style="width:84px" aria-label="Prix au m²"></td><td class="n">${p.prixFormat ? Object.keys(p.prixFormat).length + ' prix' : '—'}</td><td><input data-b="catalogue.produits.${i}.fournisseur" data-t="str" value="${esc(p.fournisseur)}" aria-label="Fournisseur"></td><td><button class="btn sm ghost" data-a="delProd" data-x="${i}" aria-label="Supprimer">✕</button></td></tr>`).join('');
  const accRows = grp => Object.entries(cat[grp]).map(([k, a]) => `<tr><td><input data-b="catalogue.${grp}.${k}.nom" data-t="str" value="${esc(a.nom)}" aria-label="Article"></td><td>${esc(a.unite)}</td><td><input data-b="catalogue.${grp}.${k}.prix" data-t="num" value="${a.prix}" style="width:90px" aria-label="Prix"></td><td><input data-b="catalogue.${grp}.${k}.cond" data-t="num" value="${a.cond}" style="width:80px" aria-label="Conditionnement"></td><td><input data-b="catalogue.${grp}.${k}.condNom" data-t="str" value="${esc(a.condNom)}" aria-label="Libellé"></td><td><input data-b="catalogue.${grp}.${k}.fournisseur" data-t="str" value="${esc(a.fournisseur)}" aria-label="Fournisseur"></td></tr>`).join('');
  const vieux = rg.dateTarif && (Date.now() - new Date(rg.dateTarif)) / 2.63e9 > (+rg.alerteMois || 6);
  return `<div class="page"><div class="phead"><div><h1>Catalogue fournisseurs</h1><p>Produits, formats, prix et conditionnements. ${rg.dateTarif ? 'Dernier tarif importé le ' + new Date(rg.dateTarif).toLocaleDateString('fr-FR') + '.' : 'Prix de départ indicatifs : importe ton tarif.'}</p></div>
  <div class="row"><label class="btn p">Importer un tarif Excel<input type="file" accept=".xlsx,.xls,.csv" data-a="tarifXls" hidden></label><button class="btn ghost" data-a="addProd">+ Produit</button><button class="btn ghost" data-a="resetCat">Catalogue de départ</button></div></div>
  ${vieux ? `<div class="alert">Ton dernier tarif a plus de ${rg.alerteMois} mois : pense à demander le nouveau à ton fournisseur.</div>` : ''}
  <div class="card"><h3>Formats disponibles <small>en mètres, séparés par « ; »</small></h3><div class="scroll"><table><thead><tr><th>Famille</th><th>Longueurs</th><th>Largeurs</th><th>Hauteurs / épaisseurs</th></tr></thead><tbody>${famRows}</tbody></table></div></div>
  <div class="card"><h3>Grillages <small>maille en cm, fil en mm, kg/m² (0 = calculé), prix au m² ; « prix » = tarifs par format importés</small></h3><div class="scroll"><table><thead><tr><th>Famille</th><th>Nom</th><th>Maille x</th><th>Maille y</th><th>Fil</th><th>Revêtement</th><th>kg/m²</th><th>€/m²</th><th class="n">Tarif</th><th>Fournisseur</th><th></th></tr></thead><tbody>${prodRows}</tbody></table></div></div>
  <div class="grid g2"><div class="card"><h3>Accessoires</h3><div class="scroll"><table><thead><tr><th>Article</th><th>U</th><th>Prix HT</th><th>Cond.</th><th>Libellé</th><th>Fournisseur</th></tr></thead><tbody>${accRows('accessoires')}</tbody></table></div></div>
  <div class="card"><h3>Matériaux</h3><div class="scroll"><table><thead><tr><th>Article</th><th>U</th><th>Prix HT</th><th>Cond.</th><th>Libellé</th><th>Fournisseur</th></tr></thead><tbody>${accRows('materiaux')}</tbody></table></div></div></div></div>`;
}
/* ---------------------------------------------------------------- RÉGLAGES */
function viewReglages() {
  const rg = S.reglages, r = S.ratios, e = rg.entreprise;
  const ra = (k, l, u, h) => fld(l, 'ratios.' + k, r[k], { unit: u, help: h });
  const SEC = [
    ['entreprise', 'E', 'Entreprise', 'En-tête, logo, mentions', () => `<div class="grid g2">${fld('Raison sociale', 'reglages.entreprise.nom', e.nom, { t: 'str' })}${fld('Adresse', 'reglages.entreprise.adresse', e.adresse, { t: 'str' })}${fld('Téléphone', 'reglages.entreprise.tel', e.tel, { t: 'str' })}${fld('E-mail', 'reglages.entreprise.mail', e.mail, { t: 'str' })}${fld('SIRET', 'reglages.entreprise.siret', e.siret, { t: 'str' })}${fld('Conditions de paiement', 'reglages.entreprise.conditions', e.conditions, { t: 'str' })}</div>
      ${fld('Afficher le logo sur les PDF', 'reglages.entreprise.afficherLogo', e.afficherLogo, { t: 'bool' })}${fld('Numéroter les devis automatiquement (DEV-' + new Date().getFullYear() + '-001)', 'reglages.entreprise.numeroAuto', e.numeroAuto, { t: 'bool' })}${fld('Prochain numéro', 'reglages.entreprise.prochainNumero', e.prochainNumero)}
      <label class="f"><span>Logo (image)</span><input type="file" accept="image/*" data-a="logo"></label>${e.logo ? `<div class="row"><img src="${esc(e.logo)}" alt="Logo" style="max-height:60px"><button class="btn sm ghost" data-a="noLogo">Retirer</button></div>` : ''}`],
    ['vue3d', '3', 'Vue 3D', 'Qualité du rendu, images dans les PDF', () => { const gi = window.G3D ? G3D.infoGPU() : null, v3 = rg.vue3d; return `<p class="small muted">Carte graphique détectée : <b>${esc(gi ? gi.nom : 'aucune (3D indisponible)')}</b>${window.G3D && gi ? ' — qualité conseillée : ' + esc(G3D.QUALITES[G3D.qualiteAuto()].nom) : ''}.</p><div class="grid g2">${fld('Qualité de la vue 3D', 'reglages.vue3d.qualite', v3.qualite, { t: 'str', options: [['auto', 'Automatique'], ['econome', 'Économe (vieux ordinateur)'], ['haute', 'Haute'], ['maximale', 'Maximale']] })}${fld('Image 3D dans les PDF (devis, étude, note de calcul)', 'reglages.vue3d.pdf', v3.pdf, { t: 'bool' })}${fld('Rendu photo : passes de calcul', 'reglages.vue3d.photoN', v3.photoN, { t: 'str', options: [['16', '16 (rapide)'], ['48', '48 (conseillé)'], ['128', '128 (très fin)']] })}${fld('Rendu photo : résolution', 'reglages.vue3d.photoEch', v3.photoEch, { t: 'str', options: [['1', 'Taille de l’écran'], ['2', '× 2 (haute définition)'], ['4', '× 4 (≈ 4K)']] })}</div>${MODE === 'bureau' && window.gabionAPI && gabionAPI.cfgGet ? `${fld('Utiliser la carte graphique (Mac : à essayer si la 3D est lente ; redémarrer l’application)', 'cfg.gpu', !!(gabionAPI.cfgGet() || {}).gpu, { t: 'bool' })}<p class="small muted">Sur le MacBook Pro 2011, la carte graphique est coupée par défaut pour éviter les plantages : la 3D passe alors par le processeur (plus lent, mode Économe conseillé).</p>` : ''}`; }],
    ['calcul', 'N', 'Calcul et normes', 'Méthode, coefficients, ratios', () => `<p class="small muted">Valeurs par défaut des nouveaux ouvrages ; chaque ouvrage peut les changer.</p><div class="grid g2">${fld('Méthode de stabilité', 'reglages.calcul.methode', rg.calcul.methode, { t: 'str', options: [['globale', 'Coefficients globaux'], ['ec7', 'Eurocode 7 (NF P94-281)']] })}${ra('fsMin', 'Fs mini (glissement, renversement, Bishop)', '')}${ra('fsPortance', 'Fs mini portance', '')}${fld('kh si séisme', 'reglages.calcul.kh', rg.calcul.kh)}</div>
      ${fld('Harpage automatique des joints', 'reglages.calcul.harpage', rg.calcul.harpage, { t: 'bool' })}${fld('Mutualiser les grilles électrosoudées', 'reglages.calcul.mutualiser', rg.calcul.mutualiser, { t: 'bool' })}${fld('Alerter si base < 0,5 H', 'ratios.alerteBase', r.alerteBase, { t: 'bool' })}${fld('Prendre en compte le séisme', 'reglages.calcul.seisme', rg.calcul.seisme, { t: 'bool' })}
      <h3 style="margin-top:14px">Accessoires</h3><div class="grid g2">${ra('agrafePas', 'Pas des agrafes', 'cm', 'NF EN 10223-3 : 10 à 15 cm')}${ra('coefLiaison', 'Part des contacts agrafés', '')}${ra('tirantsParRang', 'Tirants souples / cellule / rang', 'u')}${ra('tirantsES', 'Tirants rigides / m² face vue', 'u')}${ra('filSpires', 'Fil : coefficient de spires', '')}${ra('filDiam', 'Diamètre fil de ligature', 'mm')}${ra('piquetsM2', 'Piquets matelas / m²', 'u')}${ra('recouvrementGeo', 'Recouvrement géotextile', '%')}</div>
      <h3 style="margin-top:14px">Pierre et terrassement</h3><div class="grid g2">${ra('densiteRoche', 'Masse volumique roche', 't/m³')}${ra('porosite', 'Porosité du remplissage', '', '0,30 à 0,40')}${ra('densiteVrac', 'Densité vrac camion', 't/m³')}${ra('pertePierre', 'Pertes pierre', '%')}${ra('epDrainant', 'Épaisseur drainante', 'cm')}${ra('margeTravail', 'Surlargeur de fouille', 'cm')}</div>
      <h3 style="margin-top:14px">Temps et carbone</h3><div class="grid g2">${ra('rendementDT', 'Rendement souple', 'm³/j')}${ra('rendementES', 'Rendement rigide', 'm³/j')}${ra('rendementReno', 'Rendement matelas', 'm²/j')}${ra('tauxEquipe', 'Coût équipe', '€/j')}${ra('pelle', 'Pelle + chauffeur', '€/j')}${ra('distanceCarriere', 'Distance carrière', 'km')}${ra('co2Acier', 'CO₂ acier', 'kg/kg')}${ra('co2Beton', 'CO₂ béton armé', 'kg/m³')}</div>
      <button class="btn ghost" data-a="resetRatios">Valeurs d’origine</button>`],
    ['tarifs', '€', 'Tarifs et fournisseurs', 'Prix, conditionnements, remises', () => `<div class="grid g2">${fld('Remise négociée par défaut', 'reglages.tarifs.remise', rg.tarifs.remise, { unit: '%' })}${fld('Marge par défaut', 'reglages.tarifs.marge', rg.tarifs.marge, { unit: '%' })}${fld('TVA par défaut', 'reglages.tarifs.tva', rg.tarifs.tva, { unit: '%' })}${fld('Alerte tarif ancien après', 'reglages.tarifs.alerteMois', rg.tarifs.alerteMois, { unit: 'mois' })}</div>${fld('Arrondir les commandes aux conditionnements', 'reglages.tarifs.arrondir', rg.tarifs.arrondir, { t: 'bool' })}<div class="row"><label class="btn p">Importer un tarif Excel<input type="file" accept=".xlsx,.xls,.csv" data-a="tarifXls" hidden></label><button class="btn ghost" data-go="catalogue">Voir le catalogue</button></div>`],
    ['unites', 'm', 'Unités et arrondis', 'Cotes, décimales', () => `${fld('Décimales des cotes', 'reglages.unites.decimales', rg.unites.decimales, { options: [[1, '1 décimale'], [2, '2 décimales'], [3, '3 décimales']] })}${fld('Afficher les cotes cumulées sur l’élévation', 'reglages.unites.cotesCumulees', rg.unites.cotesCumulees, { t: 'bool' })}<p class="small muted">Longueurs en mètres, pierre en tonnes et m³ vrac, prix en euros HT.</p>`],
    ['ia', 'IA', 'Intelligence artificielle', 'Gemini, Claude, conseiller', () => (MODE === 'page' ? '<p>Dans la page Claude, l’assistant utilise Claude (une autorisation est demandée au premier usage).</p>' : `${fld('Clé API Gemini', 'reglages.gemini', rg.gemini, { t: 'str', ph: 'AIza…' })}<p class="small">Clé gratuite : <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> → « Create API key », puis colle-la ici.</p>${fld('Modèle (texte et photos)', 'reglages.modele', rg.modele, { t: 'str' })}${fld('Modèle pour le rendu réaliste (images)', 'reglages.modeleImage', rg.modeleImage, { t: 'str' })}<button class="btn" data-a="testIA">Tester la clé</button>`) + `${fld('Analyse des photos de site', 'reglages.iaPhoto', rg.iaPhoto, { t: 'bool' })}${fld('Conseiller hors ligne si pas d’IA', 'reglages.iaHorsLigne', rg.iaHorsLigne, { t: 'bool' })}<p class="small muted">Les réponses de l’IA sont toujours marquées « estimation ».</p>`],
    ['apparence', 'A', 'Apparence', 'Thème, taille, mode chantier', () => `${fld('Thème', 'reglages.theme', rg.theme, { t: 'str', options: [['auto', 'Automatique'], ['light', 'Clair'], ['dark', 'Sombre']] })}${fld('Taille du texte', 'reglages.taille', rg.taille, { t: 'str', options: [['petite', 'Petite'], ['normale', 'Normale'], ['grande', 'Grande']] })}${fld('Ouvrir en mode chantier au démarrage (tablette)', 'reglages.modeChantierAuto', rg.modeChantierAuto, { t: 'bool' })}${fld('Réduire les animations', 'reglages.calme', rg.calme, { t: 'bool' })}<p class="small muted">Couleur d’accent de la Suite Chantier : orange.</p>`],
    ['sauvegarde', 'S', 'Sauvegarde et NAS', 'Copies, export, synchro', () => `<p class="small">Sauvegarde automatique à chaque modification${DESK ? ', avec une copie par jour gardée 30 jours' : ' dans ce navigateur'}.</p>
      ${DESK ? `<div class="grid g2">${fld('Dossier du NAS (ou dossier partagé)', 'reglages.nas.dossier', rg.nas.dossier, { t: 'str', ph: '/Volumes/chantiers ou \\\\NAS\\chantiers' })}${fld('Heure de la copie', 'reglages.nas.heure', rg.nas.heure, { unit: 'h' })}</div><div class="row" style="margin-bottom:8px"><button class="btn sm" data-a="choisirNas">Choisir le dossier…</button><button class="btn sm ghost" data-a="nasMaintenant">Copier maintenant</button><button class="btn sm ghost" data-a="nasCharger">Charger depuis le NAS</button></div>${fld('Copier vers le NAS chaque jour', 'reglages.nas.actif', rg.nas.actif, { t: 'bool' })}${fld('Synchroniser Mac et PC par le NAS (charger la version la plus récente au démarrage)', 'reglages.nas.synchro', rg.nas.synchro, { t: 'bool' })}${rg.nas.dernier ? `<p class="small muted">Dernière copie : ${new Date(rg.nas.dernier).toLocaleString('fr-FR')}</p>` : ''}` : '<p class="small muted">La copie vers le NAS se règle dans l’application installée.</p>'}
      <div class="row"><button class="btn p" data-a="exportJSON">Exporter la sauvegarde</button><label class="btn">Importer une sauvegarde<input type="file" accept=".json" data-a="importJSON" hidden></label>${DESK ? '<button class="btn ghost" data-a="ouvrirDonnees">Ouvrir le dossier des données</button>' : ''}</div><button class="btn sm ghost" data-a="resetAll" style="margin-top:10px">Tout effacer (repartir de l’exemple)</button>`],
    ['maj', 'R', 'Mises à jour', 'Relais, GitHub', () => `<p>Version ${G.VERSION} installée.${majInfo ? ' ' + esc(majInfo) + '.' : ''}</p>${fld('Canal', 'reglages.maj.canal', rg.maj.canal, { t: 'str', options: [['stable', 'Stable'], ['test', 'Test (versions d’essai)']] })}${fld('Vérifier au démarrage', 'reglages.majAuto', rg.majAuto, { t: 'bool' })}${fld('Me prévenir des nouvelles fonctions', 'reglages.maj.nouveautes', rg.maj.nouveautes, { t: 'bool' })}<div class="row">${MODE === 'bureau' ? '<button class="btn p" data-a="maj">Vérifier maintenant</button>' : ''}<a class="btn ghost" href="https://github.com/didail84/gabion-calepin-pro/releases" target="_blank" rel="noopener">Notes de version</a></div><p class="small muted">Relais (ton centre de mises à jour) lit le fichier relais.json livré avec l’application.</p>`],
    ['raccourcis', 'K', 'Raccourcis clavier', 'Ctrl K, annuler, vues', () => `<table><tbody>${[['Recherche partout', 'Ctrl K'], ['Annuler', 'Ctrl Z'], ['Vue élévation / plan / coupe / 3D', '1 / 2 / 3 / 4 (onglet Calepinage)'], ['Cage précédente / suivante', 'Flèche gauche / droite'], ['État de pose : à poser / montée / remplie', 'A / M / R'], ['Fermer une fenêtre', 'Échap']].map(([a, k]) => `<tr><td>${a}</td><td class="n"><kbd>${k}</kbd></td></tr>`).join('')}</tbody></table>`]
  ];
  const q = (S.cur.setQ || '').toLowerCase();
  const list = SEC.filter(s => !q || (s[2] + ' ' + s[3]).toLowerCase().includes(q));
  const cur = SEC.find(s => s[0] === S.cur.setSec) || SEC[0];
  return `<div class="page"><div class="phead"><h1>Réglages</h1><input id="setQ" placeholder="Chercher un réglage…" value="${esc(S.cur.setQ || '')}" style="max-width:320px" aria-label="Chercher un réglage"></div>
  <div class="split"><nav class="setnav" aria-label="Sections">${list.map(s => `<button class="${s === cur ? 'on' : ''}" data-a="setSec" data-x="${s[0]}"><i>${s[1]}</i><span><b>${s[2]}</b><small>${s[3]}</small></span></button>`).join('')}</nav>
  <section class="card grow" style="flex:999 1 560px"><h2 style="margin:0 0 12px;font-size:24px">${cur[2]}</h2>${cur[4]()}</section></div></div>`;
}
/* ---------------------------------------------------------------- NORMES & AIDE */
function viewNormesV1() {
  return `<div class="top"><h1>Normes, règles de l’art et aide</h1><div class="sub">Références à vérifier dans leur version en vigueur.</div></div>
  <div class="page prose">
  <h2>Normes produits</h2><ul>
  <li><b>NF EN 10223-3</b> — grillages à mailles hexagonales double torsion : gabions souples et matelas Reno (mailles, diamètres de fil, lisières, tolérances).</li>
  <li><b>NF EN 10223-8 (2014, indice NF E84-011)</b> — gabions à mailles soudées : caractéristiques mécaniques, dimensions, revêtements, contrôle et livraison ; couvre aussi les accessoires (spirales, anneaux, fil de ligature, tirants, entretoises).</li>
  <li><b>NF EN 10244-2</b> — revêtements zinc et zinc-aluminium (Galfan) des fils, classes de revêtement (classe A pour les ouvrages).</li>
  <li><b>NF EN 10245</b> — revêtements organiques (PVC) des fils.</li>
  <li><b>NF EN 13383-1</b> — enrochements (référence pour la qualité de la pierre : dureté, non-gélivité).</li>
  <li><b>NF EN 13251 / 13252</b> — géotextiles pour ouvrages de soutènement et de drainage.</li></ul>
  <h2>Conception et calcul</h2><ul>
  <li><b>NF EN 1997-1 (Eurocode 7)</b> et sa norme d’application <b>NF P94-281</b> (murs de soutènement) : glissement, portance, renversement / excentricité, stabilité générale.</li>
  <li><b>NF EN 1998-5 (Eurocode 8)</b> : méthode pseudo-statique (kh, kv) pour les zones sismiques.</li>
  <li><b>NF P94-500</b> : missions géotechniques (G2 pour dimensionner l’ouvrage).</li></ul>
  <h2>Règles de l’art intégrées</h2><ul>
  <li>Pierre de 1,25 à 2 fois la plus grande maille ; matelas : pierres ≤ 2/3 de l’épaisseur.</li>
  <li>Diaphragme tous les mètres ; tirants à 1/3 et 2/3 de la hauteur (2 par cellule et par rang sur faces vues) en souple ; ~4 par m² de face vue en rigide.</li>
  <li>Agrafes tous les 10 à 15 cm sur toutes les arêtes et entre cages voisines.</li>
  <li>Base ≈ 0,5 à 0,7 H, fruit de 6° courant, redans de 0,5 m ; joints verticaux décalés d’un rang à l’autre.</li>
  <li>Stabilité interne : φ* = 25 γg − 10 (°), σ adm = 50 γg − 30 (t/m²) — formules usuelles des fabricants.</li>
  <li>Matelas : vitesses indicatives (limite) 4,2 m/s (17 cm), 5,5 m/s (23 cm), 6,4 m/s (30 cm), 7,6 m/s (gabion 50 cm).</li></ul>
  <h2>Ce que font les logiciels du marché, et ce qui est repris ici</h2>
  <table><thead><tr><th>Logiciel</th><th>Points forts</th><th>Dans Gabion Calepin Pro</th></tr></thead><tbody>
  <tr><td>GawacWin / Gawac 3.0 (Maccaferri)</td><td>Stabilité des murs gabions (équilibre limite, Rankine, Meyerhof, Bishop), export DXF de la coupe, optimisation carbone</td><td>Oui : coins de Coulomb, Meyerhof, Bishop, joints internes, DXF, bilan carbone</td></tr>
  <tr><td>MacStARS (Maccaferri)</td><td>Murs et talus renforcés, stabilité interne et globale</td><td>Oui : stabilité générale (Bishop) et mur renforcé par géogrilles (traction et ancrage des nappes)</td></tr>
  <tr><td>GEO5 Mur gabion</td><td>Vérifications EC7, séisme, joints entre rangs</td><td>Oui : EC7 approche 2, séisme pseudo-statique, joints</td></tr>
  <tr><td>GGU-Gabion</td><td>EC7 / DIN 1054, géogrilles</td><td>Oui : EC7 et géogrilles</td></tr>
  <tr><td>MACRA (Maccaferri)</td><td>Hydraulique des seuils et revêtements</td><td>Contrôle de vitesse des matelas ; calcul hydraulique complet : non</td></tr>
  <tr><td>—</td><td>Aucun ne fait le calepinage cage par cage, les grilles, agrafes, tirants, le devis et le bon de commande</td><td><b>C’est le cœur de ce logiciel</b></td></tr>
  </tbody></table>
  <h2>Mode d’emploi rapide</h2><ol><li>Crée un chantier puis un ouvrage en choisissant la situation.</li><li>Onglet 1 : tracé, hauteur (ou profil), section, options.</li><li>Onglet 2 : contrôle le calepinage, clique une cage pour la modifier.</li><li>Onglets 3 à 6 : quantités, stabilité, devis, commande, planning ; exports PDF, Excel, DXF.</li><li>Avant un chantier : <b>Visite de site</b> — importe les photos (JPEG avec GPS), trace le mur sur la carte, calcule le profil IGN et les risques, lance l’analyse, puis crée l’avant-projet, le photomontage et l’étude préliminaire PDF.</li></ol>
  <p class="small muted">Les calculs de stabilité sont un pré-dimensionnement : ils ne remplacent pas une étude géotechnique.</p></div>`;
}

/* ---------------------------------------------------------------- IA */
let CHAT = [];
function viewIA() {
  const o = OU();
  return `<div class="top"><h1>Assistant IA</h1><div class="sub">${MODE === 'page' ? 'Répond avec Claude' : (S.reglages.gemini ? 'Répond avec Gemini (' + esc(S.reglages.modele) + ')' : 'Pas de clé Gemini : le conseiller hors ligne répond')} · contexte : ${o ? esc(o.nom) : 'aucun ouvrage'}</div></div>
  <div class="page grid g2"><div class="card"><h3>Questions sur l’ouvrage</h3><div class="chat" id="chat">${CHAT.map(m => `<div class="msg ${m.me ? 'me' : ''}">${m.est ? '<span class="est">' + esc(m.est) + '</span><br>' : ''}${esc(m.t)}</div>`).join('') || '<p class="muted">Exemples : « Le mur tient-il avec une surcharge de 20 kPa ? », « Souple ou rigide pour ce talus ? », « Comment réduire le nombre de cages à recouper ? »</p>'}</div>
  <div class="row" style="margin-top:10px"><textarea id="q" rows="2" style="flex:1" placeholder="Pose ta question…"></textarea><button class="btn p" data-a="ask">Envoyer</button></div>
  <div class="row" style="margin-top:8px"><button class="btn sm ghost" data-a="regles">Conseiller hors ligne</button><button class="btn sm ghost" data-a="clearChat">Effacer</button></div></div>
  <div class="card"><h3>Analyse d’une photo du site</h3><p class="small">Envoie une photo du talus, de la berge ou du mur existant : l’IA décrit la situation et propose un type d’ouvrage et des points de vigilance.</p>
  <label class="btn">Choisir une photo<input type="file" accept="image/*" data-a="photo" hidden></label><div id="photoRes" class="small" style="margin-top:10px"></div></div></div>`;
}
function contexte(o) {
  if (!o) return 'Aucun ouvrage sélectionné.';
  const R = calc(o);
  return JSON.stringify({ ouvrage: o.nom, situation: G.TYPES[o.type].nom, famille: S.catalogue.familles[o.famille].nom, produit: G.produit(S.catalogue, o.produitId).nom, longueur_m: R.Q.Lw, hauteur_m: R.Q.Hmax, base_m: R.Q.Bbase, fruit_deg: o.fruit, section: o.section.map(r => ({ largeur_m: r.b / 100, hauteur_m: r.h / 100, retrait_m: r.av / 100 })), sol: o.sol, cages: R.Q.formats, grilles: R.Q.panneaux, volume_m3: R.Q.Vtot, pierre_t: R.Q.tPierre, agrafes: R.Q.agrafes, tirants: R.Q.tirants, stabilite: R.st ? R.st.verifs.map(v => ({ v: v.nom, valeur: v.val, seuil: v.seuil, ok: v.ok })) : 'non calculée', alertes: R.Q.alertes, total_HT: Math.round(R.prix.ht) });
}
async function askAI(prompt, images) {
  majMode();
  if (MODE === 'page') {
    const sample = await window.claude.use('sample');
    if (!sample) throw new Error('L’IA Claude n’est pas disponible dans cette vue.');
    const r = await sample(prompt, images && images.length ? { images } : {});
    return r.text;
  }
  const key = S.reglages.gemini; if (!key) throw new Error('Pas de clé Gemini : ajoute-la dans Réglages (lien fourni), ou utilise le conseiller hors ligne.');
  const parts = [{ text: prompt }];
  for (const b of images || []) { const b64 = await blobB64(b); parts.push({ inline_data: { mime_type: b.type || 'image/jpeg', data: b64 } }); }
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(S.reglages.modele || 'gemini-2.5-flash')}:generateContent?key=${encodeURIComponent(key)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts }] }) });
  const j = await r.json(); if (!r.ok) throw new Error('Gemini : ' + (j.error && j.error.message || r.status));
  return (j.candidates && j.candidates[0] && j.candidates[0].content.parts.map(p => p.text || '').join('')) || '(pas de réponse)';
}
const blobB64 = b => new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(b); });
const SYS = 'Tu es un ingénieur travaux spécialiste des gabions (souples double torsion NF EN 10223-3, électrosoudés NF EN 10223-8, matelas Reno), du génie civil et de l’Eurocode 7. Réponds en français, de façon concrète et courte, pour un chef de chantier. Signale clairement ce qui est une estimation et rappelle qu’une étude géotechnique valide l’ouvrage quand c’est pertinent. Données de l’ouvrage (JSON) : ';
function conseilsRegles(o) {
  if (!o) return 'Sélectionne un ouvrage.';
  const R = calc(o), L = [];
  if (o.type === 'soutenement' || o.type === 'berge') {
    L.push(o.famille === 'dt' ? 'Gabion souple : bon choix pour un soutènement sur sol compressible ou en zone humide (il accepte les tassements).' : 'Gabion rigide : finition plus nette, mais moins tolérant aux tassements ; à réserver aux sols stables.');
    if (R.Q.Bbase < 0.5 * R.Q.Hmax) L.push(`Base ${fm(R.Q.Bbase)} m pour ${fm(R.Q.Hmax)} m : viser au moins 0,5 H, plutôt 0,6 H avec surcharge.`);
    if (!+o.fruit) L.push('Ajouter un fruit de 6° améliore nettement le renversement et le glissement.');
  }
  if (R.st) R.st.verifs.filter(v => !v.ok).forEach(v => L.push(`${v.nom} non vérifié (${typeof v.val === 'number' ? fm(v.val) : v.val}) : ${R.st.conseil}`));
  if (R.Q.nCoupes) L.push(`${R.Q.nCoupes} cage(s) à recouper : ajuster la longueur du tronçon à un multiple de 0,5 m ou changer le module préféré.`);
  if (R.cal.jointsAlignes) L.push('Joints alignés : activer le harpage.');
  if (o.reno.actif && +o.reno.vitesse > G.renoVitesse(+o.reno.ep).lim) L.push(`Vitesse trop forte pour ${o.reno.ep} cm : passer à une épaisseur supérieure ou à des gabions de 0,5 m.`);
  if (o.famille === 'es' && !o.mutualiser) L.push('Mutualiser les panneaux économiserait des grilles.');
  if (!o.geoArriere && (o.type === 'soutenement' || o.type === 'berge')) L.push('Prévoir un géotextile côté terre pour éviter l’entraînement des fines.');
  return L.length ? L.map(x => '• ' + x).join('\n') : 'Rien à signaler selon les règles de l’art intégrées.';
}

/* ---------------------------------------------------------------- EXPORTS */
let dlNS;
async function saveBlob(name, blob) {
  majMode();
  if (MODE === 'page') {
    if (dlNS === undefined) dlNS = await window.claude.use('downloads');
    if (dlNS) { try { await dlNS.save({ filename: name, data: blob }); toast('Fichier enregistré'); } catch (e) { toast(e && e.code === 'declined' ? 'Téléchargement annulé' : 'Téléchargement impossible ici (' + (e && e.code || 'erreur') + ')'); } return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('Fichier prêt : ' + name);
}
const slug = s => String(s || 'export').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
function enTete(titre) {
  const e = S.reglages.entreprise, c = CH();
  return `<div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #ff5f1f;padding-bottom:8px;margin-bottom:14px"><div>${e.logo ? `<img src="${esc(e.logo)}" style="max-height:48px;display:block;margin-bottom:4px">` : ''}<b style="font-size:16px">${esc(e.nom)}</b><br><span style="font-size:11px">${esc(e.adresse)} ${e.tel ? '· ' + esc(e.tel) : ''} ${e.mail ? '· ' + esc(e.mail) : ''} ${e.siret ? '· SIRET ' + esc(e.siret) : ''}</span></div><div style="text-align:right;font-size:12px"><b style="font-size:18px">${esc(titre)}</b><br>${esc(c.nom)}<br>${esc(c.client)} · ${esc(c.ref)} · ${esc(c.date)}</div></div>`;
}
const tbl = (head, rows, foot) => `<table style="width:100%;border-collapse:collapse;font-size:11px">${head ? `<thead><tr>${head.map(h => `<th style="text-align:left;border-bottom:1.5px solid #333;padding:4px">${h}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td style="border-bottom:1px solid #ddd;padding:3px 4px;${i && typeof c === 'string' && /^(<b>)?[−\-\d]/.test(c) ? 'text-align:right;white-space:nowrap' : ''}">${c}</td>`).join('')}</tr>`).join('')}</tbody>${foot ? `<tfoot><tr>${foot.map(c => `<td style="padding:4px;font-weight:700;border-top:1.5px solid #333">${c}</td>`).join('')}</tr></tfoot>` : ''}</table>`;
function chunks(head, rows, n, title, foot) { const out = []; for (let i = 0; i < rows.length || i === 0; i += n) { out.push((i === 0 && title ? `<h3 style="margin:10px 0 6px;font-size:14px">${title}</h3>` : '') + tbl(head, rows.slice(i, i + n), i + n >= rows.length ? foot : null)); if (!rows.length) break; } return out; }
function blocsOuvrage(o, R, parts) {
  const B = [], Q = R.Q, P = R.prix;
  const h2 = t => `<h2 style="font-size:17px;margin:14px 0 6px;border-left:4px solid #ff5f1f;padding-left:8px">${esc(t)}</h2>`;
  B.push(h2(o.nom) + `<p style="font-size:12px">${esc(G.TYPES[o.type].nom)} · ${esc(S.catalogue.familles[o.famille].nom)} (${esc(S.catalogue.familles[o.famille].norme)}) — ${esc(G.produit(S.catalogue, o.produitId).nom)}<br>Longueur ${fm(Q.Lw)} m · hauteur maxi ${fm(Q.Hmax)} m · base ${fm(Q.Bbase)} m · ${Q.nCages} cages · ${Q.nNappes} matelas · ${fm(Q.Vtot)} m³ · ${f1(Q.tPierre)} t de pierre</p>`);
  if (parts.plans) {
    if (R.cal.cages.length) B.push(`<h3 style="font-size:13px;margin:6px 0">Élévation développée</h3><div style="border:1px solid #ccc;padding:4px">${svgElevation(o, R, { print: true })}</div>`);
    B.push(`<div style="display:flex;gap:8px;margin-top:8px"><div style="flex:1;border:1px solid #ccc;padding:4px"><b style="font-size:12px">Vue en plan</b>${svgPlan(o, R, { print: true })}</div><div style="flex:1;border:1px solid #ccc;padding:4px"><b style="font-size:12px">Coupe type</b>${svgCoupe(o, R, { print: true, st: R.st })}</div></div>`);
    if (R.ren.nappes.length) B.push(`<h3 style="font-size:13px;margin:6px 0">Matelas Reno</h3><div style="border:1px solid #ccc;padding:4px">${svgReno(o, R, { print: true })}</div>`);
  }
  if (parts.qte) {
    const rows = Object.values(Q.formats).map(f => [`Gabion ${mm(f.L)} × ${mm(f.W)} × ${mm(f.H)} m`, String(f.n), f.coupes ? String(f.coupes) : '', fm(f.vol)]).concat(Object.values(Q.renoFormats).map(f => [`Matelas ${mm(f.L)} × 2,00 × ${mm(f.H)} m`, String(f.n), f.coupes ? String(f.coupes) : '', fm(f.vol)]));
    B.push(...chunks(['Élément', 'Qté', 'à recouper', 'm³'], rows, 30, 'Quantitatif des gabions'));
    if (o.famille === 'es') B.push(...chunks(['Grille (panneau)', 'Qté'], Object.entries(Q.panneaux).map(([k, n]) => [esc(k), String(n)]), 30, 'Grilles électrosoudées', ['Total', String(Q.nPanneaux)]));
    const acc = [];
    if (Q.agrafes) acc.push(['Agrafes', f0(Q.agrafes) + ' u']); Object.entries(Q.spirales).forEach(([l, n]) => acc.push([`Spirales ${l} cm`, n + ' u']));
    if (Q.filKg) acc.push(['Fil de ligature', f1(Q.filKg) + ' kg']); if (Q.tirants) acc.push(['Tirants', Q.tirants + ' u']); if (Q.tirantsAngle) acc.push(["Tirants d'angle", Q.tirantsAngle + ' u']);
    if (Q.piquets) acc.push(['Piquets', Q.piquets + ' u']); if (Q.poteaux) acc.push(['Poteaux', Q.poteaux + ' u']);
    acc.push(['Pierre de remplissage', f1(Q.tPierre) + ' t'], ['Granulométrie', esc(Q.granulometrie.split(' (')[0])]); if (Q.geoS) acc.push(['Géotextile', f1(Q.geoS) + ' m²']); if (Q.drainL) acc.push(['Drain', f1(Q.drainL) + ' ml']);
    if (Q.fondV) acc.push([Q.fondType === 'beton' ? 'Béton de semelle' : 'Grave d’assise', fm(Q.fondV) + ' m³']); acc.push(['Acier', f0(Q.acier) + ' kg'], ['Bilan carbone (estimation)', fm(Q.co2 / 1000, 1) + ' t CO₂e']);
    B.push(...chunks(['Accessoires et matériaux', 'Quantité'], acc, 30, 'Accessoires et matériaux'));
  }
  if (parts.stab && R.st) {
    B.push(`<h3 style="font-size:14px;margin:10px 0 6px">Stabilité — ${esc(R.st.methode)}</h3>` + tbl(['Vérification', 'Valeur', 'Seuil', 'Résultat'], R.st.verifs.map(v => [esc(v.nom), typeof v.val === 'number' ? fm(v.val) : esc(v.val), fm(v.seuil), v.ok ? 'OK' : 'NON'])) + `<p style="font-size:10px">Sol : γ ${o.sol.gamma} kN/m³, φ ${o.sol.phi}°, i ${o.sol.i}°, q ${o.sol.q} kPa ; fondation φ ${o.sol.phiF}°, c ${o.sol.cF} kPa. Pré-dimensionnement indicatif à faire valider par un bureau d’études (mission G2).</p>`);
  }
  if (parts.devis) {
    const rows = P.lignes.map(l => [esc(l.des), fm(l.qte), esc(l.unite), fm(l.pu), fm(l.total)]);
    B.push(...chunks(['Désignation', 'Qté', 'U', 'PU HT €', 'Total HT €'], rows, 26, 'Détail estimatif'));
    B.push(tbl(null, [['Déboursé sec', fe(P.sec)], ...(P.remise ? [['Remise', '− ' + fe(P.remise)]] : []), ['Total HT', fe(P.ht)], [`TVA ${o.prix.tva} %`, fe(P.tva)], ['<b>Total TTC</b>', '<b>' + fe(P.ttc) + '</b>']]));
  }
  if (parts.cmd) {
    Object.entries(R.cmd).forEach(([f, items]) => B.push(...chunks(['Article', 'Besoin', 'Conditionnement', 'À commander'], items.map(it => [esc(it.des), fm(it.qte) + ' ' + esc(it.unite), it.nCond + ' × ' + esc(it.condNom), fm(it.cmd, it.cond === 1 ? 2 : 0) + ' ' + esc(it.unite)]), 28, 'Fournisseur : ' + esc(f))));
  }
  return B;
}
async function makePDF(titre, blocs, filename) {
  if (!window.jspdf || !window.html2canvas) return toast('Bibliothèque PDF absente');
  toast('Création du PDF…');
  const zone = $('#printzone'); zone.innerHTML = '';
  const PW = 794, PH = 1123, PAD = 40;
  const pages = [];
  const newPage = () => { const p = document.createElement('div'); p.style.cssText = `width:${PW}px;height:${PH}px;padding:${PAD}px;box-sizing:border-box;background:#fff;color:#111;font-family:Archivo,Arial,sans-serif;position:relative;overflow:hidden`; p.innerHTML = enTete(titre); const body = document.createElement('div'); p.appendChild(body); zone.appendChild(p); pages.push(p); return body; };
  let body = newPage();
  for (const b of blocs) {
    const d = document.createElement('div'); d.innerHTML = b;
    body.appendChild(d);
    d.querySelectorAll('svg').forEach(s => { s.setAttribute('color', '#111'); s.style.width = '100%'; s.style.display = 'block'; const vb = s.viewBox && s.viewBox.baseVal; const w = s.parentNode.getBoundingClientRect().width || 700; const h = vb && vb.width ? Math.min(400, w * vb.height / vb.width) : 300; s.setAttribute('width', w); s.setAttribute('height', h); s.style.height = h + 'px'; });
    if (body.getBoundingClientRect().bottom - body.parentNode.getBoundingClientRect().top > PH - 50 && body.children.length > 1) { body.removeChild(d); body = newPage(); body.appendChild(d); }
  }
  pages.forEach((p, i) => { const f = document.createElement('div'); f.style.cssText = 'position:absolute;bottom:16px;left:40px;right:40px;font-size:10px;color:#666;display:flex;justify-content:space-between'; f.innerHTML = `<span>Gabion Calepin Pro v${G.VERSION}</span><span>Page ${i + 1} / ${pages.length}</span>`; p.appendChild(f); });
  const pdf = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' });
  for (let i = 0; i < pages.length; i++) {
    const cv = await window.html2canvas(pages[i], { scale: 2, backgroundColor: '#ffffff', logging: false });
    if (i) pdf.addPage();
    pdf.addImage(cv.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, 595.28, 841.89);
  }
  zone.innerHTML = '';
  await saveBlob(filename, pdf.output('blob'));
}
function xlsOuvrages(list, filename) {
  if (!window.XLSX) return toast('Bibliothèque Excel absente');
  const wb = XLSX.utils.book_new();
  list.forEach(({ o, R }, idx) => {
    const pre = list.length > 1 ? (idx + 1) + ' ' : '';
    const Q = R.Q;
    const q = [['Ouvrage', o.nom], ['Type', G.TYPES[o.type].nom], ['Produit', G.produit(S.catalogue, o.produitId).nom], [], ['Élément', 'Quantité', 'Unité', 'Dont à recouper', 'Volume m³']];
    Object.values(Q.formats).forEach(f => q.push([`Gabion ${f.L / 100} x ${f.W / 100} x ${f.H / 100} m`, f.n, 'u', f.coupes, +f.vol.toFixed(3)]));
    Object.values(Q.renoFormats).forEach(f => q.push([`Matelas ${f.L / 100} x 2 x ${f.H / 100} m`, f.n, 'u', f.coupes, +f.vol.toFixed(3)]));
    Object.entries(Q.panneaux).forEach(([k, n]) => q.push(['Grille ' + k, n, 'u']));
    if (Q.agrafes) q.push(['Agrafes', Q.agrafes, 'u']); Object.entries(Q.spirales).forEach(([l, n]) => q.push(['Spirales ' + l + ' cm', n, 'u']));
    if (Q.filKg) q.push(['Fil de ligature', Q.filKg, 'kg']); if (Q.tirants) q.push(['Tirants', Q.tirants, 'u']); if (Q.tirantsAngle) q.push(["Tirants d'angle", Q.tirantsAngle, 'u']); if (Q.piquets) q.push(['Piquets', Q.piquets, 'u']); if (Q.poteaux) q.push(['Poteaux', Q.poteaux, 'u']);
    q.push(['Pierre', Q.tPierre, 't'], ['Pierre (vrac)', Q.m3Pierre, 'm³'], ['Géotextile', Q.geoS, 'm²'], ['Drain', Q.drainL, 'ml'], ['Fondation', Q.fondV, 'm³'], ['Déblais', Q.deblai, 'm³'], ['Acier', Q.acier, 'kg'], ['CO2e (estimation)', Q.co2, 'kg']);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(q), (pre + 'Quantités').slice(0, 31));
    const c = [['N°', 'Tronçon', 'Rang', 'Abscisse (m)', 'Longueur (m)', 'Largeur (m)', 'Hauteur (m)', 'Format commandé', 'À recouper', 'État de pose']];
    R.cal.cages.forEach(k => c.push([k.id + (k.nStrips > 1 ? '.' + (k.si + 1) : ''), 'S' + (k.seg + 1), 'R' + (k.j + 1), (k.x - R.cal.segs[k.seg].x0) / 100, k.l / 100, k.w / 100, k.h / 100, `${k.fromL / 100} x ${k.fromW / 100} x ${k.h / 100}`, k.cut ? 'oui' : '', ({ montee: 'montée', remplie: 'remplie' })[((o.pose || {})[k.id] || {}).etat] || 'à poser']));
    R.ren.nappes.forEach(m => c.push([m.id, 'matelas', '', m.x / 100, m.l / 100, m.w / 100, m.ep / 100, `${m.fromL / 100} x 2 x ${m.ep / 100}`, m.cut ? 'oui' : '']));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(c), (pre + 'Calepinage').slice(0, 31));
    const d = [['Lot', 'Désignation', 'Quantité', 'Unité', 'PU HT', 'Total HT']];
    R.prix.lignes.forEach(l => d.push([l.lot, l.des, l.qte, l.unite, l.pu, { f: `C${d.length + 1}*E${d.length + 1}` }]));
    const n = d.length; d.push([], ['', 'Déboursé sec', '', '', '', { f: `SUM(F2:F${n})` }], ['', 'Marge %', '', '', o.prix.marge], ['', 'Total HT', '', '', '', { f: `F${n + 2}*(1-${(+o.prix.coefRemise || 0) / 100})*(1+E${n + 3}/100)` }], ['', 'TVA %', '', '', o.prix.tva, { f: `F${n + 4}*E${n + 5}/100` }], ['', 'Total TTC', '', '', '', { f: `F${n + 4}+F${n + 5}` }]);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(d), (pre + 'Devis').slice(0, 31));
    if (R.st) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Vérification', 'Valeur', 'Seuil', 'OK', 'Détail'], ...R.st.verifs.map(v => [v.nom, v.val, v.seuil, v.ok ? 'oui' : 'non', v.detail])]), (pre + 'Stabilité').slice(0, 31));
  });
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  saveBlob(filename, new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
}

/* ---------------------------------------------------------------- ACTIONS */
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 2600); }
function resetBox() { const b = $('.mbox'); b.className = 'mbox'; b.style.maxWidth = ''; }
function modal(html) { resetBox(); $('#mbody').innerHTML = html + '<div class="row" style="margin-top:12px;justify-content:flex-end"><button class="btn" data-a="closeModal">Fermer</button></div>'; $('#modal').hidden = false; }
function ask(html, onOk) { resetBox(); $('#mbody').innerHTML = html + '<div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn" data-a="closeModal">Annuler</button><button class="btn p" id="okBtn">Valider</button></div>'; $('#modal').hidden = false; $('#okBtn').onclick = () => { onOk(); $('#modal').hidden = true; }; }
function setManual(o, key, pieces) { o.manuel = o.manuel || {}; o.manuel[key] = pieces.map(p => ({ l: p.l, cut: !!p.cut, from: p.from })); }
function rowPieces(o, key) { const R = calc(o); return R.cal.cages.filter(c => c.key === key && c.si === 0).sort((a, b) => a.pi - b.pi).map(c => ({ l: c.l, cut: c.cut, from: c.cut ? c.fromL : undefined })); }
function relayout(o, key, keep) {
  const R = calc(o), fam = S.catalogue.familles[o.famille];
  const cs = R.cal.cages.filter(c => c.key === key && c.si === 0); const total = cs.reduce((s, c) => s + c.l, 0);
  const used = keep.reduce((s, p) => s + p.l, 0);
  const rest = total - used;
  const tail = rest > 4 ? G.decompose(rest, fam.longueurs, R.cal.pref, false) : [];
  return keep.concat(tail);
}
const A = {
  openCh: x => { S.cur.ch = x; S.cur.view = 'chantier'; SEL = {}; },
  openOu: x => { const [c, o] = x.split('|'); S.cur.ch = c; S.cur.ou = o; S.cur.view = 'ouvrage'; SEL = {}; },
  nouveau: () => { S.cur.view = 'nouveau'; },
  creer: t => { snap(); const o = G.newOuvrage(t, S.catalogue); CH().ouvrages.push(o); S.cur.ou = o.id; S.cur.view = 'ouvrage'; S.cur.tab = 'def'; },
  newCh: () => { snap(); const c = { id: G.uid(), nom: 'Nouveau chantier', client: '', adresse: '', ref: '', date: today(), ouvrages: [] }; S.chantiers.push(c); S.cur.ch = c.id; S.cur.view = 'nouveau'; },
  dupCh: () => { snap(); const c = G.clone(CH()); c.id = G.uid(); c.nom += ' (copie)'; c.ouvrages.forEach(o => o.id = G.uid()); S.chantiers.push(c); S.cur.ch = c.id; },
  delCh: () => ask(`<p>Supprimer le chantier « ${esc(CH().nom)} » et ses ouvrages ?</p>`, () => { snap(); S.chantiers = S.chantiers.filter(c => c.id !== S.cur.ch); if (!S.chantiers.length) S.chantiers.push({ id: G.uid(), nom: 'Nouveau chantier', client: '', adresse: '', ref: '', date: today(), ouvrages: [] }); S.cur.ch = S.chantiers[0].id; S.cur.view = 'chantier'; save(); render(); }),
  dupOu: () => { snap(); const o = G.clone(OU()); o.id = G.uid(); o.nom += ' (copie)'; CH().ouvrages.push(o); S.cur.ou = o.id; },
  delOu: () => ask(`<p>Supprimer l’ouvrage « ${esc(OU().nom)} » ?</p>`, () => { snap(); const c = CH(); c.ouvrages = c.ouvrages.filter(o => o.id !== S.cur.ou); S.cur.view = 'chantier'; save(); render(); }),
  tab: x => { S.cur.tab = x; },
  addSeg: x => { snap(); OU().segments.push({ l: 500, angle: +x || 0 }); OU().manuel = {}; },
  delSeg: i => { snap(); OU().segments.splice(+i, 1); OU().manuel = {}; },
  courbe: () => ask(`<h3>Ajouter une courbe</h3><div class="grid g3"><label class="f"><span>Rayon (m)</span><input id="cR" type="number" value="10"></label><label class="f"><span>Angle total (°)</span><input id="cA" type="number" value="90"></label><label class="f"><span>Longueur des tronçons (m)</span><input id="cC" type="number" value="2"></label></div><p class="small muted">Angle positif : virage à droite. Les tronçons font une longueur de cage entière ; les vides en V côté extérieur se remplissent de pierre.</p>`, () => {
    snap(); const Rr = +$('#cR').value * 100, Ang = +$('#cA').value, cm = +$('#cC').value * 100; if (!(Rr > cm / 2)) return toast('Rayon trop petit pour cette corde'); const dd = 2 * Math.asin(cm / (2 * Rr)) * 180 / Math.PI; const n = Math.max(1, Math.round(Math.abs(Ang) / dd)); const d = Math.sign(Ang) * dd; const ch = cm;
    const o = OU(); for (let k = 0; k < n; k++) o.segments.push({ l: Math.round(ch), angle: k === 0 ? d / 2 : d }); o.manuel = {}; save(); render(); }),
  addProf: () => { snap(); const o = OU(); const L = G.totalLength(o); o.profil.push({ x: L, terrain: 0, tete: o.H }); o.profil.sort((a, b) => a.x - b.x); },
  delProf: i => { snap(); OU().profil.splice(+i, 1); },
  addRang: () => { snap(); const o = OU(); const t = o.section[o.section.length - 1] || { b: 100, h: 100, av: 0 }; o.section.push({ b: t.b, h: t.h, av: t.av }); o.sectionAutoOff = true; o.manuel = {}; },
  delRang: i => { snap(); const o = OU(); o.section.splice(+i, 1); o.sectionAutoOff = true; o.manuel = {}; },
  regenSec: () => { snap(); const o = OU(); o.sectionAutoOff = false; o.section = G.sectionAuto(o, S.catalogue); o.manuel = {}; },
  mv: d => { const o = OU(); const p = rowPieces(o, SEL.key); const i = SEL.pi, j = i + (+d); if (j < 0 || j >= p.length) return; snap(); [p[i], p[j]] = [p[j], p[i]]; setManual(o, SEL.key, p); SEL.pi = j; },
  split: () => { const o = OU(), fam = S.catalogue.familles[o.famille]; const p = rowPieces(o, SEL.key); const c = p[SEL.pi]; const half = fam.longueurs.filter(l => l <= c.l / 2 + 1).sort((a, b) => b - a)[0]; if (!half) return toast('Cage trop petite pour être coupée'); snap(); const rest = c.l - half; const mods = fam.longueurs; p.splice(SEL.pi, 1, { l: half }, mods.includes(rest) ? { l: rest } : { l: rest, cut: true, from: mods.slice().sort((a, b) => a - b).find(x => x >= rest) }); setManual(o, SEL.key, p); },
  merge: () => { const o = OU(), fam = S.catalogue.familles[o.famille]; const p = rowPieces(o, SEL.key); if (SEL.pi >= p.length - 1) return toast('Pas de cage suivante'); const sum = p[SEL.pi].l + p[SEL.pi + 1].l; const max = Math.max(...fam.longueurs); if (sum > max) return toast(`Trop long : ${mm(sum)} m > ${mm(max)} m`); snap(); p.splice(SEL.pi, 2, fam.longueurs.includes(sum) ? { l: sum } : { l: sum, cut: true, from: fam.longueurs.slice().sort((a, b) => a - b).find(x => x >= sum) }); setManual(o, SEL.key, p); },
  resetRow: () => { snap(); delete OU().manuel[SEL.key]; },
  unsel: () => { SEL = {}; },
  zoom: x => { const o = OU(), R = calc(o); modal(`<div style="min-width:min(1200px,90vw)">${x === 'elev' ? svgElevation(o, R, { couleur: S.cur.couleur }) : x === 'plan' ? svgPlan(o, R) : x === '3d' ? svg3D(o, R, S.cur.couleur) : svgCoupe(o, R, { st: R.st })}</div>`); $('#modal .mbox').style.maxWidth = '96vw'; return 'norender'; },
  closeModal: () => { $('#modal').hidden = true; return 'norender'; },
  pdfOu: async () => { const o = OU(), R = calc(o); await makePDF('Dossier ouvrage', await avec3D(blocsOuvrage(o, R, { plans: 1, qte: 1, stab: 1, devis: 1, cmd: 1 }), o, R), `${slug(o.nom)}-dossier.pdf`); return 'norender'; },
  pdfDevis: async () => { const o = OU(), R = calc(o); await makePDF('Devis', await avec3D(blocsOuvrage(o, R, { devis: 1 }), o, R), `${slug(o.nom)}-devis.pdf`); return 'norender'; },
  pdfCmd: async () => { const o = OU(), R = calc(o); await makePDF('Bon de commande', blocsOuvrage(o, R, { cmd: 1 }), `${slug(o.nom)}-commande.pdf`); return 'norender'; },
  pdfCh: async () => { const c = CH(); const blocs = []; c.ouvrages.forEach(o => blocs.push(...blocsOuvrage(o, calcFree(o), { plans: 1, qte: 1, stab: 1, devis: 1 }))); await makePDF('Dossier chantier', blocs, `${slug(c.nom)}-dossier.pdf`); return 'norender'; },
  xlsOu: () => { const o = OU(); xlsOuvrages([{ o, R: calc(o) }], `${slug(o.nom)}.xlsx`); return 'norender'; },
  xlsCh: () => { const c = CH(); xlsOuvrages(c.ouvrages.map(o => ({ o, R: calcFree(o) })), `${slug(c.nom)}.xlsx`); return 'norender'; },
  csvOu: () => { const o = OU(), R = calc(o); const rows = [['Lot', 'Désignation', 'Quantité', 'Unité', 'PU HT', 'Total HT']].concat(R.prix.lignes.map(l => [l.lot, l.des, fm(l.qte), l.unite, fm(l.pu), fm(l.total)])); saveBlob(`${slug(o.nom)}.csv`, new Blob(['﻿' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n')], { type: 'text/csv' })); return 'norender'; },
  dxfOu: () => { const o = OU(), R = calc(o); saveBlob(`${slug(o.nom)}${MODE === 'page' ? '.dxf.txt' : '.dxf'}`, new Blob([G.dxf(o, S.catalogue, R.cal)], { type: 'application/dxf' })); if (MODE === 'page') setTimeout(() => toast('Renomme le fichier en .dxf pour l’ouvrir dans AutoCAD'), 2800); return 'norender'; },
  exportJSON: () => { saveBlob(`gabion-calepin-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`, new Blob([JSON.stringify(bundle())], { type: 'application/json' })); return 'norender'; },
  addProd: () => { snap(); S.catalogue.produits.push({ id: G.uid(), famille: 'dt', nom: 'Nouveau produit', mx: 8, my: 10, fil: 2.7, revetement: 'Galfan', kgm2: 1.4, prixM2: 5, fournisseur: '' }); },
  delProd: i => { if (S.catalogue.produits.length < 2) return; snap(); S.catalogue.produits.splice(+i, 1); },
  resetCat: () => ask('<p>Remplacer ton catalogue par le catalogue de départ ?</p>', () => { snap(); S.catalogue = G.defaultCatalogue(); save(); render(); }),
  resetRatios: () => { snap(); S.ratios = G.defaultRatios(); },
  resetAll: () => ask('<p>Effacer toutes les données et repartir de l’exemple ? Pense à exporter une sauvegarde avant.</p>', () => { S = freshState(); save(); render(); }),
  noLogo: () => { S.reglages.entreprise.logo = ''; },
  ask: async () => { const q = $('#q').value.trim(); if (!q) return 'norender'; CHAT.push({ me: 1, t: q }); render(); const o = OU(); try { const t = await askAI(SYS + contexte(o) + '\n\nQuestion : ' + q); CHAT.push({ t, est: 'Réponse IA — estimation à vérifier' }); } catch (e) { CHAT.push({ t: e.message }); } render(); return 'norender'; },
  regles: () => { CHAT.push({ t: conseilsRegles(OU()), est: 'Conseiller hors ligne (règles de l’art)' }); },
  clearChat: () => { CHAT = []; },
  maj: () => { checkUpdate(true); return 'norender'; }
};
async function onFile(el) {
  const f = el.files && el.files[0]; if (!f) return;
  const a = el.dataset.a;
  if (a === 'importJSON') { try { const d = JSON.parse(await f.text()); if (!d.chantiers) throw 0; snap(); S = unbundle(d); load2(); save(); render(); toast('Sauvegarde importée'); } catch (e) { toast('Fichier de sauvegarde invalide'); } }
  if (a === 'logo') { const b64 = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); }); S.reglages.entreprise.logo = b64; save(); render(); }
  if (a === 'csvProf') { const t = await f.text(); const pts = t.split(/\r?\n/).map(l => l.split(/[;\t,]/).map(v => parseFloat(v.replace(',', '.')))).filter(r => r.length >= 3 && r.every(v => !isNaN(v))); if (!pts.length) return toast('Aucun point lisible (abscisse;terrain;tête)'); snap(); OU().profil = pts.map(([x, te, he]) => ({ x: Math.round(x * 100), terrain: Math.round(te * 100), tete: Math.round(he * 100) })); OU().manuel = {}; save(); render(); toast(pts.length + ' points importés'); }
  if (a === 'photo') { const out = $('#photoRes'); out.textContent = 'Analyse en cours…'; try { const t = await askAI(SYS + contexte(OU()) + '\n\nAnalyse cette photo de site : décris la situation (talus, berge, hauteur estimée, sol, eau), propose le type d’ouvrage en gabions adapté, la famille (souple, rigide, matelas) et 5 points de vigilance.', [f]); out.innerHTML = '<span class="est tag" style="background:#ff5f1f;color:#fff">Estimation IA</span><div class="msg" style="margin-top:6px"></div>'; out.querySelector('.msg').textContent = t; } catch (e) { out.textContent = e.message; } }
  if (['importJSON', 'logo', 'csvProf', 'photo'].includes(a)) el.value = '';
}
function load2() {
  const def = G.defaultCatalogue();
  S.catalogue = S.catalogue || def;
  Object.keys(def.accessoires).forEach(k => { if (!S.catalogue.accessoires[k]) S.catalogue.accessoires[k] = def.accessoires[k]; });
  Object.keys(def.materiaux).forEach(k => { if (!S.catalogue.materiaux[k]) S.catalogue.materiaux[k] = def.materiaux[k]; });
  S.ratios = Object.assign(G.defaultRatios(), S.ratios || {});
  S.reglages = deepMerge(defReglages(), S.reglages || {});
  S.cur = Object.assign({ view: 'accueil', tab: 'def', vue: 'elev', couleur: 'format', setSec: 'entreprise' }, S.cur || {});
  if (!S.chantiers || !S.chantiers.length) S.chantiers = freshState().chantiers;
  S.chantiers.forEach(c => c.ouvrages.forEach(o => { const n = G.newOuvrage(o.type, S.catalogue); Object.keys(n).forEach(k => { if (o[k] === undefined) o[k] = n[k]; }); }));
  if (!CH()) S.cur.ch = S.chantiers[0].id;
  if (S.v !== G.VERSION) { S.v = G.VERSION; S.cur.view = 'accueil'; }
}
/* ---------------------------------------------------------------- ÉVÉNEMENTS */
document.addEventListener('click', async e => {
  const nav = e.target.closest('[data-go]'); if (nav) { S.cur.view = nav.dataset.go; save(); render(); return; }
  if (e.target.id === 'undoBtn') return undo();
  const g = e.target.closest('#svgElev g[data-k]');
  if (g && !dragMoved) { SEL = { key: g.dataset.k, pi: +g.dataset.pi }; render(); setTimeout(() => { const p = $('#selpanel'); if (p) p.scrollIntoView({ block: 'nearest' }); }, 0); return; }
  const b = e.target.closest('[data-a]'); if (!b || b.tagName === 'INPUT' || b.tagName === 'SELECT') return;
  if (b.tagName === 'A') e.preventDefault();
  const fn = A[b.dataset.a]; if (!fn) return;
  const r = await fn(b.dataset.x);
  if (r !== 'norender') { save(); render(); }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.type === 'file' && el.dataset.a) return onFile(el);
  if (el.dataset.b) { if (el.dataset.sec) { const o = OU(); o.sectionAutoOff = true; o.manuel = {}; } return onBind(el); }
  if (el.dataset.pu != null) { const o = OU(), R = calc(o); const l = R.prix.lignes[+el.dataset.pu]; snap(); o.puOverride = o.puOverride || {}; if (el.value === '') delete o.puOverride[l.des]; else o.puOverride[l.des] = parseFloat(el.value.replace(',', '.')); save(); render(); return; }
  if (el.dataset.list) { const [k, a] = el.dataset.list.split('.'); const v = el.value.split(/[;\s]+/).map(x => Math.round(parseFloat(x.replace(',', '.')) * 100)).filter(x => x > 0).sort((p, q) => p - q); if (!v.length) return render(); snap(); S.catalogue.familles[k][a] = v; save(); render(); return; }
  if (el.dataset.a2 === 'setLen') {
    const o = OU(); let v = el.value;
    const go = l => { snap(); const p = rowPieces(o, SEL.key); const keep = p.slice(0, SEL.pi).concat([{ l, cut: !S.catalogue.familles[o.famille].longueurs.includes(l), from: S.catalogue.familles[o.famille].longueurs.slice().sort((a, b) => a - b).find(x => x >= l) }]); setManual(o, SEL.key, relayout(o, SEL.key, keep)); save(); render(); };
    if (v === 'custom') ask('<label class="f"><span>Longueur sur mesure (m)</span><input id="cl" type="number" step="0.05" value="1.25"></label>', () => go(Math.round(+$('#cl').value * 100)));
    else go(+v);
  }
});
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName) && !document.activeElement.closest('.g3d')) { e.preventDefault(); undo(); } if (e.key === 'Escape') $('#modal').hidden = true; if (e.key === 'Enter' && e.target.id === 'q' && !e.shiftKey) { e.preventDefault(); A.ask(); } });
// glisser-déposer d'une cage sur une autre (même rang) : échange
let dragFrom = null, dragMoved = false;
document.addEventListener('pointerdown', e => { const g = e.target.closest('#svgElev g[data-k]'); dragFrom = g ? { key: g.dataset.k, pi: +g.dataset.pi, x: e.clientX } : null; dragMoved = false; });
document.addEventListener('pointermove', e => { if (dragFrom && Math.abs(e.clientX - dragFrom.x) > 8) dragMoved = true; });
document.addEventListener('pointerup', e => {
  if (!dragFrom || !dragMoved) { dragFrom = null; setTimeout(() => dragMoved = false, 0); return; }
  const el = document.elementFromPoint(e.clientX, e.clientY); const g = el && el.closest && el.closest('#svgElev g[data-k]');
  if (g && g.dataset.k === dragFrom.key && +g.dataset.pi !== dragFrom.pi) { const o = OU(); const p = rowPieces(o, dragFrom.key); const i = dragFrom.pi, j = +g.dataset.pi; snap(); [p[i], p[j]] = [p[j], p[i]]; setManual(o, dragFrom.key, p); SEL = { key: dragFrom.key, pi: j }; save(); render(); toast('Cages échangées'); }
  dragFrom = null; setTimeout(() => dragMoved = false, 50);
});
function afterRender() { monter3D(); if ($('#vimg')) drawAnnot(); if ($('#mtimg') || $('#avapR')) setupMontage(); const c = $('#chat'); if (c) c.scrollTop = c.scrollHeight; const q = $('#setQ'); if (q && S.cur.setQFocus) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); S.cur.setQFocus = false; } }
/* ---------------------------------------------------------------- MISES À JOUR (GitHub / Relais) */
const DEPOT = 'didail84/gabion-calepin-pro';
const cmpV = (a, b) => { const p = s => String(s).replace(/^v/i, '').split('.').map(Number); const x = p(a), y = p(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) > (y[i] || 0)) return 1; if ((x[i] || 0) < (y[i] || 0)) return -1; } return 0; };
let majInfo = '';
async function checkUpdate(manual) {
  if (MODE !== 'bureau') return;
  try {
    const url = S.reglages.maj.canal === 'test' ? `https://api.github.com/repos/${DEPOT}/releases?per_page=5` : `https://api.github.com/repos/${DEPOT}/releases/latest`;
    const r = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error(r.status === 404 ? 'aucune version publiée' : 'GitHub ' + r.status);
    let j = await r.json(); if (Array.isArray(j)) j = j[0]; if (!j) throw new Error('aucune version publiée');
    if (cmpV(j.tag_name, G.VERSION) > 0) { majInfo = 'version ' + j.tag_name + ' disponible'; const b = $('#banner'); b.innerHTML = `Nouvelle version ${esc(j.tag_name)} disponible. <a href="${esc(j.html_url)}" target="_blank" rel="noopener" style="color:#fff;font-weight:700">Télécharger</a> <button class="btn sm" style="margin-left:auto" onclick="this.parentNode.hidden=true">Plus tard</button>`; b.hidden = false; }
    else { majInfo = 'à jour'; if (manual) toast('Tu as la dernière version (' + G.VERSION + ')'); }
    renderStatus();
  } catch (e) { if (manual) toast('Vérification impossible : ' + e.message); }
}
/* ================================================================ VERSION 2.0 */
const etatNom = { montee: 'montée', remplie: 'remplie' };
function etatTag(o, id) { const st = (o.pose || {})[id]; if (!st || !st.etat) return '<span class="tag">à poser</span>'; return `<span class="tag ${st.etat === 'remplie' ? 'ok' : 'info'}">${etatNom[st.etat]}</span>`; }
function poseStats(o, R) {
  const ids = R.cal.cages.filter(c => c.si === 0).map(c => c.id).concat(R.ren.nappes.map(m => m.id));
  let montees = 0, remplies = 0; ids.forEach(id => { const st = (o.pose || {})[id]; if (st && st.etat === 'montee') montees++; if (st && st.etat === 'remplie') remplies++; });
  return { total: ids.length, montees, remplies, pct: ids.length ? Math.round(remplies / ids.length * 100) : 0 };
}
function devisTag(o) { const d = o.devis || {}; const st = d.statut || 'brouillon'; const c = { brouillon: '', envoye: 'info', accepte: 'ok', refuse: 'ko' }[st]; const l = { brouillon: 'brouillon', envoye: 'envoyé', accepte: 'accepté', refuse: 'refusé' }[st]; return `<span class="tag ${c}">${l}${d.numero ? ' · ' + esc(d.numero) : ''}</span>`; }
function qrSvg(text, cell) { try { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: cell || 3, margin: 0, scalable: false }); } catch (e) { return ''; } }
function cageQR(o, id) { const c = CH(); return `GCP|${c.ref || c.nom}|${o.nom}|${id}`; }
function panneauCage(o, R) {
  const sc = R.cal.cages.find(c => c.key === SEL.key && c.pi === SEL.pi && c.si === 0);
  if (!sc) { const p = poseStats(o, R); return `<div class="card"><h3>Aucune cage sélectionnée</h3><p class="small muted">Clique une cage sur l’élévation pour la modifier, suivre sa pose, imprimer son étiquette ou ajouter une photo.</p><div class="kpis" style="grid-template-columns:1fr 1fr"><div class="kpi"><b>${p.remplies}</b><span>remplies</span></div><div class="kpi"><b>${p.total - p.remplies}</b><span>restantes</span></div></div><div class="row" style="margin-top:12px"><button class="btn" data-a="etiquettes">Étiquettes QR (PDF)</button></div></div>`; }
  const fam = S.catalogue.familles[o.famille], st = (o.pose || {})[sc.id] || {};
  return `<div class="card" id="selpanel"><div class="small muted">Cage sélectionnée</div><div class="disp" style="font:800 26px Archivo,Inter,sans-serif">${esc(sc.id)}</div>
    <div class="small muted">${mm(sc.l)} × ${mm(sc.w)}${sc.nStrips > 1 ? ' (+' + (sc.nStrips - 1) + ' en épaisseur)' : ''} × ${mm(sc.h)} m${sc.cut ? ' · à recouper dans une ' + mm(sc.fromL) + ' m' : ''}</div>
    <label class="f" style="margin-top:12px"><span>Longueur</span><select data-a2="setLen">${fam.longueurs.map(l => `<option value="${l}" ${l === sc.l ? 'selected' : ''}>${mm(l)} m</option>`).join('')}${fam.longueurs.includes(sc.l) ? '' : `<option selected>${mm(sc.l)} m (sur mesure)</option>`}<option value="custom">Sur mesure…</option></select></label>
    <div class="grid g2" style="gap:8px"><button class="btn sm" data-a="mv" data-x="-1">◀ Échanger</button><button class="btn sm" data-a="mv" data-x="1">Échanger ▶</button><button class="btn sm" data-a="split">Couper en deux</button><button class="btn sm" data-a="merge">Fusionner</button></div>
    <div class="row" style="margin-top:8px"><button class="btn sm ghost" data-a="resetRow">Réinitialiser le rang</button><button class="btn sm ghost" data-a="unsel">Fermer</button></div>
    <hr style="border:0;border-top:1px solid var(--line);margin:14px 0">
    <b>Suivi de pose</b>
    <div class="seg st" role="group" aria-label="État" style="display:flex;margin:8px 0">${[['', 'À poser'], ['montee', 'Montée'], ['remplie', 'Remplie']].map(([k, l]) => `<button style="flex:1" class="${(st.etat || '') === k ? 'on' : ''}" data-a="etat" data-x="${k}">${l}</button>`).join('')}</div>
    ${st.date ? `<p class="small muted">Mis à jour le ${new Date(st.date).toLocaleString('fr-FR')}</p>` : ''}
    <div class="row" style="align-items:flex-start;flex-wrap:nowrap"><div class="qr">${qrSvg(cageQR(o, sc.id), 3)}</div><p class="small muted" style="margin:0">Étiquette à coller sur la cage. En mode chantier, scanne-la (ou tape son numéro) pour la retrouver et changer son état.</p></div>
    ${st.photo ? `<img class="photo" src="${esc(imgGet(st.photo))}" alt="Photo de la cage ${esc(sc.id)}" style="margin-top:10px"><button class="btn sm ghost" data-a="delPhoto" style="margin-top:6px">Retirer la photo</button>` : ''}
    <label class="btn ghost" style="margin-top:10px;width:100%;justify-content:center">+ ${st.photo ? 'Remplacer' : 'Ajouter'} une photo<input type="file" accept="image/*" capture="environment" data-a="photoCage" hidden></label>
    <label class="f" style="margin-top:10px"><span>Remarque</span><input data-note="1" value="${esc(st.note || '')}" placeholder="ex. pierre de parement à reprendre"></label></div>`;
}
function avantApres(o) {
  const v = CH().visite; const av = v ? v.photos.filter(p => p.phase !== 'apres') : [], ap = v ? v.photos.filter(p => p.phase === 'apres') : [];
  const pend = Object.entries(o.pose || {}).filter(([k, x]) => x.photo).slice(0, 4);
  if (!av.length && !pend.length && !ap.length) return '';
  const col = (t, imgs) => `<div><b class="small">${t}</b><div class="grid g2" style="gap:6px;margin-top:6px">${imgs.slice(0, 4).map(([src, l]) => `<figure style="margin:0"><img src="${esc(src)}" alt="${esc(l)}" style="width:100%;height:110px;object-fit:cover;border-radius:6px"><figcaption class="small muted">${esc(l)}</figcaption></figure>`).join('') || '<p class="small muted">—</p>'}</div></div>`;
  return `<div class="card"><h3>Avant / pendant / après</h3><div class="grid g3">${col('Avant travaux (visite)', av.map(p => [imgGet(p.img), p.nom]))}${col('Pendant (suivi de pose)', pend.map(([k, x]) => [imgGet(x.photo), k]))}${col('Après travaux', ap.map(p => [imgGet(p.img), p.nom]))}</div><button class="btn sm ghost" data-a="addApres" style="margin-top:8px">+ Photos après travaux</button></div>`;
}
function tabPose(o, R) {
  const p = poseStats(o, R);
  const rows = {}; R.cal.cages.filter(c => c.si === 0).forEach(c => { const k = 'S' + (c.seg + 1) + ' · rang ' + (c.j + 1); (rows[k] = rows[k] || []).push(c); });
  return `<div class="kpis"><div class="kpi acc"><b>${p.pct} %</b><span>remplies</span></div><div class="kpi"><b>${p.remplies}</b><span>remplies</span></div><div class="kpi"><b>${p.montees}</b><span>montées, à remplir</span></div><div class="kpi"><b>${p.total - p.remplies - p.montees}</b><span>à poser</span></div></div>
  <div class="row"><button class="btn p" data-a="modeChantier">Ouvrir le mode chantier</button><button class="btn" data-a="etiquettes">Imprimer les étiquettes QR</button><button class="btn ghost" data-a="pdfPose">Rapport d’avancement PDF</button><button class="btn ghost" data-a="poseReset">Tout remettre « à poser »</button></div>
  ${R.cal.cages.length ? `<div class="draw"><div class="drawbar"><b>Avancement sur l’élévation</b><span class="small muted">clique une cage pour changer son état</span></div><div class="drawin">${svgElevation(o, R, { sel: SEL, couleur: 'etat' })}<div class="legend"><span><i style="background:#E7E3DB"></i>à poser</span><span><i style="background:#F7C58B"></i>montée</span><span><i style="background:#9CC4A8"></i>remplie</span><span><i style="background:#1C272B;border-radius:50%"></i>photo</span></div></div></div>` : ''}
  ${avantApres(o)}
  <div class="split"><div class="grow"><div class="card"><h3>Par rang</h3>${Object.entries(rows).map(([k, cs]) => { const n = cs.filter(c => ((o.pose || {})[c.id] || {}).etat === 'remplie').length; return `<div class="row" style="justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line)"><span>${k}</span><span class="row" style="flex:1;max-width:340px"><span class="bar"><i style="width:${n / cs.length * 100}%"></i></span><span class="small">${n} / ${cs.length}</span><button class="btn sm ghost" data-a="rangRempli" data-x="${esc(k)}">Tout rempli</button></span></div>`; }).join('')}
  ${R.ren.nappes.length ? `<h3 style="margin-top:14px">Matelas</h3><div class="row">${R.ren.nappes.map(m => `<button class="btn sm ${((o.pose || {})[m.id] || {}).etat === 'remplie' ? 'p' : 'ghost'}" data-a="etatId" data-x="${m.id}">${m.id}</button>`).join('')}</div>` : ''}</div></div>
  <aside class="side">${panneauCage(o, R)}</aside></div>`;
}
/* ---- 3D (projection axonométrique, peintre) */
let ROT3D = 1;
function svg3D(o, R, coul) {
  const fr = segFrames(o), cal = R.cal, col = fmtColors(cal.cages);
  const az = (ROT3D * 45 + 20) * Math.PI / 180, el = 28 * Math.PI / 180;
  const P = (x, y, z) => { const xr = x * Math.cos(az) - y * Math.sin(az), yr = x * Math.sin(az) + y * Math.cos(az); return [xr, -(z * Math.cos(el) + yr * Math.sin(el)), yr * Math.cos(el) - z * Math.sin(el)]; };
  const etatCol = { montee: '#F7C58B', remplie: '#9CC4A8' };
  const faces = [];
  const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); const f = c => Math.max(0, Math.min(255, Math.round(c * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
  cal.cages.forEach(c => {
    const f = fr[c.seg], sg = cal.segs[c.seg], u0 = c.x - sg.x0, ca = Math.cos(f.a), sa = Math.sin(f.a);
    const W = (u, v) => [f.x + u * ca - v * sa, f.y + u * sa + v * ca];
    const pts = [[u0, c.y], [u0 + c.l, c.y], [u0 + c.l, c.y + c.w], [u0, c.y + c.w]].map(([u, v]) => W(u, v));
    const st = (o.pose || {})[c.id]; const base = coul === 'etat' ? (st && etatCol[st.etat] || '#E7E3DB') : col[`${c.fromL}×${c.fromW}×${c.h}`];
    const z0 = c.z, z1 = c.z + c.h;
    const quad = (a, b, cc, d, k) => { const q = [a, b, cc, d].map(p => P(p[0], p[1], p[2])); faces.push({ q, d: q.reduce((s, p) => s + p[2], 0) / 4 - (k > 1 ? 0.5 : 0), fill: shade(base.startsWith('#') ? base : '#B9B2A6', k), cut: c.cut }); };
    const [A, B, C, D] = pts;
    quad([A[0], A[1], z1], [B[0], B[1], z1], [C[0], C[1], z1], [D[0], D[1], z1], 1.08);
    quad([A[0], A[1], z0], [B[0], B[1], z0], [B[0], B[1], z1], [A[0], A[1], z1], 0.92);
    quad([B[0], B[1], z0], [C[0], C[1], z0], [C[0], C[1], z1], [B[0], B[1], z1], 0.78);
    quad([C[0], C[1], z0], [D[0], D[1], z0], [D[0], D[1], z1], [C[0], C[1], z1], 0.92);
    quad([D[0], D[1], z0], [A[0], A[1], z0], [A[0], A[1], z1], [D[0], D[1], z1], 0.78);
  });
  if (G.renoSous(o)) { // matelas sous le mur + tablier, en colonnes de 2 m
    const ep = +o.reno.ep, v0 = -(+o.reno.radier || 0), v1 = G.renoEmprise(o);
    const box = (Wf, u0, u1, k0) => { const pts = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => Wf(u, v)); const [A, B, C, D] = pts;
      const quad = (a, b, cc, d, k) => { const q = [a, b, cc, d].map(p => P(p[0], p[1], p[2])); faces.push({ q, d: q.reduce((t, p) => t + p[2], 0) / 4 + 1e4 * (k === 1.08 ? 0 : 0) + 50, fill: shade('#C9C1B0', k), cut: false }); };
      quad([A[0], A[1], 0], [B[0], B[1], 0], [C[0], C[1], 0], [D[0], D[1], 0], 1.08);
      quad([A[0], A[1], -ep], [B[0], B[1], -ep], [B[0], B[1], 0], [A[0], A[1], 0], 0.92);
      quad([B[0], B[1], -ep], [C[0], C[1], -ep], [C[0], C[1], 0], [B[0], B[1], 0], 0.78);
      quad([D[0], D[1], -ep], [A[0], A[1], -ep], [A[0], A[1], 0], [D[0], D[1], 0], 0.78); };
    cal.segs.forEach((sg, i) => { const f = fr[i], ca = Math.cos(f.a), sa = Math.sin(f.a), Wf = (u, v) => [f.x + u * ca - v * sa, f.y + u * sa + v * ca]; const Ls = sg.x1 - sg.x0; for (let u = 0; u < Ls - 1; u += 200) box(Wf, u, Math.min(Ls, u + 200)); });
  }
  faces.sort((a, b) => b.d - a.d);
  if (!faces.length) return '<p class="muted">Rien à afficher.</p>';
  const xs = faces.flatMap(f => f.q.map(p => p[0])), ys = faces.flatMap(f => f.q.map(p => p[1]));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), pad = (x1 - x0) * 0.04 + 20;
  return `<svg viewBox="${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Vue 3D de l’ouvrage">${faces.map(f => `<polygon points="${f.q.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="${f.fill}" stroke="${f.cut ? '#E11D48' : '#3A3A36'}" stroke-width="1" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`).join('')}</svg>`;
}
/* ---- ACCUEIL */
function alertesGlobales() {
  const L = [];
  S.chantiers.forEach(c => c.ouvrages.forEach(o => { const R = calcFree(o); if (R.st) R.st.verifs.filter(v => !v.ok).forEach(v => L.push({ ko: true, c, o, t: `${v.nom} : ${typeof v.val === 'number' ? fm(v.val) : v.val} (seuil ${fm(v.seuil)})` })); R.Q.alertes.forEach(a => L.push({ ko: false, c, o, t: a })); }));
  return L;
}
function miniSvg(o, R) {
  const cs = R.cal.cages.filter(c => c.si === 0); if (!cs.length) return '<svg viewBox="0 0 10 10"></svg>';
  const L = G.totalLength(o), zmax = Math.max(...cs.map(c => c.z + c.h)), zmin = Math.min(0, ...cs.map(c => c.z));
  return `<svg viewBox="0 ${-zmax} ${L} ${zmax - zmin}" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${cs.map(c => { const st = (o.pose || {})[c.id]; const f = st && st.etat === 'remplie' ? '#9CC4A8' : st && st.etat === 'montee' ? '#F7C58B' : '#B9B2A6'; return `<rect x="${c.x}" y="${-c.z - c.h}" width="${c.l}" height="${c.h}" fill="${f}" stroke="#3A3A36" stroke-width="1" vector-effect="non-scaling-stroke"/>`; }).join('')}</svg>`;
}
function viewAccueil() {
  const all = []; S.chantiers.forEach(c => c.ouvrages.forEach(o => all.push({ c, o, R: calcFree(o) })));
  const enCours = all.filter(x => { const p = poseStats(x.o, x.R); return p.pct < 100; });
  const aPoser = enCours.reduce((s, x) => s + x.R.Q.Vtot * (1 - poseStats(x.o, x.R).pct / 100), 0);
  const attente = all.filter(x => (x.o.devis || {}).statut === 'envoye');
  const alertes = alertesGlobales();
  const h = new Date().getHours(), bonjour = h < 18 ? 'Bonjour' : 'Bonsoir';
  const f = S.cur.filtre || 'tous';
  const liste = all.filter(x => f === 'tous' || (f === 'cours' && poseStats(x.o, x.R).pct > 0 && poseStats(x.o, x.R).pct < 100) || (f === 'chiffrer' && !['envoye', 'accepte'].includes((x.o.devis || {}).statut))).sort((a, b) => (b.o.maj || 0) - (a.o.maj || 0)).slice(0, 8);
  const cmd = []; all.forEach(x => { if ((x.o.devis || {}).statut === 'accepte' && poseStats(x.o, x.R).pct < 100) Object.values(x.R.cmd).flat().slice(0, 3).forEach(it => cmd.push({ x, it })); });
  return `<div class="page">
  <div class="phead"><div><h1>${bonjour}${S.reglages.entreprise.nom && S.reglages.entreprise.nom !== 'Mon entreprise' ? '' : ''}</h1><p>${new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} · ${all.length} ouvrage(s) dans ${S.chantiers.length} chantier(s)</p></div></div>
  <div class="kpis"><div class="kpi acc"><b>${enCours.length}</b><span>ouvrages en cours</span></div><div class="kpi"><b>${f0(aPoser)} m³</b><span>de gabions encore à poser</span></div><div class="kpi"><b>${fe(attente.reduce((s, x) => s + x.R.prix.ht, 0)).replace(',00', '')}</b><span>${attente.length} devis en attente de réponse</span></div><div class="kpi ${alertes.some(a => a.ko) ? 'alert' : ''}"><b>${alertes.filter(a => a.ko).length}</b><span>alertes de stabilité</span></div></div>
  <section><h2 style="margin:0 0 10px;font-size:20px">Démarrer un ouvrage</h2><div class="tiles"><button data-a="visite" style="background:var(--steel);color:#fff;border-color:var(--steel)"><span class="pict" aria-hidden="true"><svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="#FF8A57" stroke-width="2"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></span><b>Visite de site</b><small style="color:#B9C7CB">Photos → avant-projet + devis</small></button>${TILES.map(t => tile(t)).join('')}</div></section>
  <div class="split"><section class="grow"><div class="row" style="justify-content:space-between"><h2 style="margin:0;font-size:20px">Ouvrages récents</h2><div class="seg" role="group" aria-label="Filtrer">${[['tous', 'Tous'], ['cours', 'En cours'], ['chiffrer', 'À chiffrer']].map(([k, l]) => `<button class="${f === k ? 'on' : ''}" data-a="filtre" data-x="${k}">${l}</button>`).join('')}</div></div>
    ${liste.length ? liste.map(({ c, o, R }) => { const p = poseStats(o, R); return `<button class="chcard" data-a="openOu" data-x="${c.id}|${o.id}"><span class="mini">${miniSvg(o, R)}</span><span style="flex:1 1 220px;display:flex;flex-direction:column;gap:6px;min-width:0"><span class="row"><b style="font-size:16px">${esc(o.nom)}</b>${R.st ? `<span class="tag ${R.st.ok ? 'ok' : 'ko'}">${R.st.ok ? 'stable' : 'stabilité à revoir'}</span>` : ''}${devisTag(o)}</span><span class="small muted">${esc(c.nom)} · ${esc(S.catalogue.familles[o.famille].court)} · ${mm(G.totalLength(o))} m · ${R.Q.nCages + R.Q.nNappes} éléments</span><span class="row"><span class="bar"><i style="width:${p.pct}%"></i></span><span class="small">${p.remplies} / ${p.total} posés</span></span></span><span style="text-align:right"><b class="disp" style="font:800 20px Archivo,Inter,sans-serif">${fe(R.prix.ht).replace(',00', '')}</b><br><span class="small muted">HT</span></span></button>`; }).join('') : '<p class="muted">Aucun ouvrage dans ce filtre.</p>'}
  </section>
  <aside class="side"><div class="card"><h3>À surveiller</h3>${alertes.length ? `<ul class="watch">${alertes.slice(0, 6).map(a => `<li class="${a.ko ? 'ko' : ''}"><span><a href="#" data-a="openOu" data-x="${a.c.id}|${a.o.id}"><b>${esc(a.o.nom)}</b></a> — ${esc(a.t)}</span></li>`).join('')}</ul>` : '<p class="muted small">Rien à signaler.</p>'}</div>
    <div class="card"><h3>Commandes à passer</h3>${cmd.length ? cmd.slice(0, 6).map(({ x, it }) => `<div class="row" style="justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line);font-size:14px"><span>${esc(it.des.split(' — ')[0])}</span><b>${fm(it.cmd, 0)} ${esc(it.unite)}</b></div>`).join('') : '<p class="muted small">Les commandes apparaissent ici quand un devis est accepté.</p>'}</div>
    <div class="card dark"><h3>Suite Chantier</h3><p class="small" style="color:#B9C7CB">Envoie un chantier vers PhytoQuant, Berge & Bois ou le devis global au format commun.</p><button class="btn p" data-go="chantiers">Voir les chantiers</button></div></aside></div></div>`;
}
function viewChantiers() {
  return `<div class="page"><div class="phead"><div><h1>Chantiers</h1><p>${S.chantiers.length} chantier(s)</p></div><button class="btn p" data-a="newCh">+ Nouveau chantier</button></div>
  <div class="grid g3">${S.chantiers.map(c => { const res = c.ouvrages.map(o => ({ o, R: calcFree(o) })); const ht = res.reduce((s, x) => s + x.R.prix.ht, 0); const tot = res.reduce((s, x) => s + poseStats(x.o, x.R).total, 0), pos = res.reduce((s, x) => s + poseStats(x.o, x.R).remplies, 0);
    return `<button class="chcard" style="flex-direction:column;align-items:stretch" data-a="openCh" data-x="${c.id}"><span class="row" style="justify-content:space-between"><b style="font-size:17px">${esc(c.nom)}</b><span class="tag">${esc(c.ref || '')}</span></span><span class="small muted">${esc(c.client || '')} · ${c.ouvrages.length} ouvrage(s) · ${esc(c.date || '')}</span><span class="row"><span class="bar"><i style="width:${tot ? pos / tot * 100 : 0}%"></i></span><span class="small">${tot ? Math.round(pos / tot * 100) : 0} %</span></span><b class="disp" style="font:800 22px Archivo,Inter,sans-serif">${fe(ht)} HT</b></button>`; }).join('')}</div></div>`;
}
function viewDevis() {
  const rows = []; S.chantiers.forEach(c => c.ouvrages.forEach(o => rows.push({ c, o, R: calcFree(o) })));
  const sum = st => rows.filter(x => ((x.o.devis || {}).statut || 'brouillon') === st).reduce((s, x) => s + x.R.prix.ht, 0);
  return `<div class="page"><div class="phead"><div><h1>Devis et commandes</h1><p>Tous les devis de tous les chantiers.</p></div></div>
  <div class="kpis">${[['brouillon', 'en brouillon'], ['envoye', 'envoyés, en attente'], ['accepte', 'acceptés'], ['refuse', 'refusés']].map(([k, l], i) => `<div class="kpi ${i === 2 ? 'acc' : ''}"><b>${fe(sum(k)).replace(',00', '')}</b><span>${l}</span></div>`).join('')}</div>
  <div class="card"><div class="scroll"><table><thead><tr><th>N°</th><th>Chantier</th><th>Ouvrage</th><th>Statut</th><th class="n">HT</th><th class="n">TTC</th><th></th></tr></thead><tbody>${rows.map(({ c, o, R }, i) => `<tr><td>${esc((o.devis || {}).numero || '—')}</td><td>${esc(c.nom)}</td><td><a href="#" data-a="openOu" data-x="${c.id}|${o.id}">${esc(o.nom)}</a></td><td><select data-devis="${c.id}|${o.id}" aria-label="Statut du devis">${[['brouillon', 'Brouillon'], ['envoye', 'Envoyé'], ['accepte', 'Accepté'], ['refuse', 'Refusé']].map(([k, l]) => `<option value="${k}" ${((o.devis || {}).statut || 'brouillon') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></td><td class="n">${fe(R.prix.ht)}</td><td class="n">${fe(R.prix.ttc)}</td><td><button class="btn sm ghost" data-a="pdfDevisDe" data-x="${c.id}|${o.id}">PDF</button></td></tr>`).join('')}</tbody></table></div></div>
  <p class="small muted">Un devis accepté fait apparaître ses commandes sur l’accueil. La numérotation automatique se règle dans Réglages › Entreprise.</p></div>`;
}
/* ---- MODE CHANTIER */
let mcQ = '';
function viewModeChantier() {
  const o = OU(); if (!o) return '<div class="mc"><h1>Choisis d’abord un ouvrage.</h1></div>';
  const R = calc(o), p = poseStats(o, R);
  const rows = {}; R.cal.cages.filter(c => c.si === 0).forEach(c => { const k = 'S' + (c.seg + 1) + ' · rang ' + (c.j + 1); (rows[k] = rows[k] || []).push(c); });
  const sc = R.cal.cages.find(c => c.key === SEL.key && c.pi === SEL.pi && c.si === 0);
  const hasDet = 'BarcodeDetector' in window && navigator.mediaDevices;
  return `<div class="mc"><div class="row" style="justify-content:space-between"><div><h1>${esc(o.nom)}</h1><p class="big muted" style="margin:4px 0 0">${p.remplies} / ${p.total} remplies · ${p.montees} montées</p></div><button class="btn big" data-a="quitterMC">Quitter le mode chantier</button></div>
  <div class="row"><input id="mcq" class="big" style="max-width:340px;min-height:60px;font-size:20px" placeholder="N° de cage (ex. S1-R2-04)" value="${esc(mcQ)}" aria-label="Numéro de cage"><button class="btn big" data-a="mcFind">Trouver</button>${hasDet ? '<button class="btn big p" data-a="scan">Scanner une étiquette</button>' : ''}</div>
  <div id="scanzone"></div>
  ${sc ? `<div class="card" style="border:3px solid var(--acc)"><div class="row" style="justify-content:space-between"><b style="font:800 30px Archivo,Inter,sans-serif">${esc(sc.id)}</b><span class="big">${mm(sc.l)} × ${mm(sc.w)} × ${mm(sc.h)} m${sc.cut ? ' · à recouper' : ''}</span></div>
    <div class="row" style="margin-top:12px">${[['', 'À poser'], ['montee', 'Montée'], ['remplie', 'Remplie']].map(([k, l]) => `<button class="btn big ${(((o.pose || {})[sc.id] || {}).etat || '') === k ? 'p' : ''}" style="flex:1" data-a="etat" data-x="${k}">${l}</button>`).join('')}<label class="btn big" style="flex:1;justify-content:center">Photo<input type="file" accept="image/*" capture="environment" data-a="photoCage" hidden></label></div></div>` : ''}
  ${Object.entries(rows).reverse().map(([k, cs]) => `<div><div class="muted" style="margin-bottom:6px">${k}</div><div class="mcrow">${cs.map(c => { const st = ((o.pose || {})[c.id] || {}).etat || ''; return `<button class="mccage ${st} ${c.cut ? 'cut' : ''}" data-a="mcSel" data-x="${c.key}|${c.pi}" style="${sc && sc.id === c.id ? 'outline:4px solid var(--acc)' : ''}">${esc(c.id.split('-').slice(-1)[0])}<small>${mm(c.l)} m · ${st ? etatNom[st] : 'à poser'}</small></button>`; }).join('')}</div></div>`).join('')}
  </div>`;
}
let scanStream = null;
async function startScan() {
  const z = $('#scanzone'); if (!z) return;
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    z.innerHTML = '<video id="scanv" autoplay playsinline style="width:100%;max-width:480px;border-radius:12px"></video><button class="btn big" data-a="stopScan">Arrêter</button>';
    const v = $('#scanv'); v.srcObject = scanStream;
    const det = new BarcodeDetector({ formats: ['qr_code'] });
    const loop = async () => { if (!scanStream) return; try { const r = await det.detect(v); if (r.length) { const id = String(r[0].rawValue).split('|').pop(); stopScan(); mcQ = id; A.mcFind(); render(); return; } } catch (e) { } requestAnimationFrame(loop); };
    loop();
  } catch (e) { toast('Caméra indisponible : tape le numéro de la cage'); }
}
function stopScan() { if (scanStream) { scanStream.getTracks().forEach(t => t.stop()); scanStream = null; } const z = $('#scanzone'); if (z) z.innerHTML = ''; }
/* ---- VARIANTES */
function viewComparer() {
  const o = OU(); if (!o) return viewAccueil();
  const g = o.groupe || o.id; const vs = CH().ouvrages.filter(x => x.id === g || x.groupe === g);
  const res = vs.map(x => ({ x, R: calcFree(x) }));
  const best = k => Math.min(...res.map(r => k(r)));
  return `<div class="page"><div class="phead"><div><h1>Comparer des variantes</h1><p>${esc(o.nom.replace(/ \(variante.*\)$/, ''))} — même ouvrage, chiffré plusieurs fois.</p></div><div class="row"><button class="btn p" data-a="newVariante">+ Créer une variante</button><button class="btn ghost" data-a="openOu" data-x="${CH().id}|${o.id}">Retour à l’ouvrage</button></div></div>
  ${vs.length < 2 ? '<div class="alert">Crée une variante (par exemple en rigide, ou avec une base plus large), modifie-la, puis reviens ici pour comparer.</div>' : ''}
  <div class="card"><div class="scroll"><table><thead><tr><th>Variante</th><th>Gabion</th><th class="n">Base</th><th class="n">m³</th><th class="n">Prix HT</th><th class="n">Délai</th><th class="n">CO₂</th><th>Stabilité</th><th></th></tr></thead><tbody>
  ${res.map(({ x, R }) => `<tr style="${x.retenue ? 'background:var(--okbg)' : ''}"><td><a href="#" data-a="openOu" data-x="${CH().id}|${x.id}"><b>${esc(x.variante || 'A')}</b> · ${esc(x.nom)}</a></td><td>${esc(G.produit(S.catalogue, x.produitId).nom)}</td><td class="n">${fm(R.Q.Bbase)} m</td><td class="n">${fm(R.Q.Vtot)}</td><td class="n" style="${R.prix.ht === best(r => r.R.prix.ht) ? 'font-weight:700;color:var(--ok)' : ''}">${fe(R.prix.ht)}</td><td class="n">${R.prix.jours} j</td><td class="n">${fm(R.Q.co2 / 1000, 1)} t</td><td>${R.st ? `<span class="tag ${R.st.ok ? 'ok' : 'ko'}">${R.st.ok ? 'OK' : (R.st.verifs.find(v => !v.ok) ? esc(R.st.verifs.find(v => !v.ok).nom.split(' ')[0].toLowerCase() + ' ' + fm(R.st.verifs.find(v => !v.ok).val)) : 'interne')}</span>` : '—'}</td><td><button class="btn sm ${x.retenue ? 'p' : 'ghost'}" data-a="retenir" data-x="${x.id}">${x.retenue ? 'Retenue' : 'Retenir'}</button></td></tr>`).join('')}
  </tbody></table></div></div></div>`;
}
/* ---- PALETTE Ctrl K */
let PAL_SEL = 0;
function openPalette() {
  $('#mbody').innerHTML = `<div class="palette"><input id="palq" placeholder="Chercher un chantier, un ouvrage, une cage, un article, une action…" aria-label="Recherche" autocomplete="off"><ul id="palres"></ul></div>`;
  $('#modal').hidden = false; $('.mbox').classList.add('palette'); const q = $('#palq'); q.focus(); PAL_SEL = 0; paletteRes('');
}
function paletteItems(q) {
  q = q.toLowerCase().trim(); const R = [];
  const act = [['Nouvel ouvrage', 'nouveau'], ['Nouveau chantier', 'newCh'], ['Mode chantier', 'modeChantier'], ['Importer un plan', 'importPlan'], ['Exporter la sauvegarde', 'exportJSON'], ['Étiquettes QR', 'etiquettes']].map(([l, a]) => ({ l, t: 'action', a }));
  const go = [['Accueil', 'accueil'], ['Réglages', 'reglages'], ['Catalogue', 'catalogue'], ['Devis et commandes', 'devis'], ['Assistant IA', 'ia'], ['Normes et aide', 'normes']].map(([l, g]) => ({ l, t: 'aller', g }));
  S.chantiers.forEach(c => { R.push({ l: c.nom, t: 'chantier', a: 'openCh', x: c.id }); c.ouvrages.forEach(o => R.push({ l: o.nom, t: c.nom, a: 'openOu', x: c.id + '|' + o.id })); });
  const o = OU(); if (o && q.length >= 2) calc(o).cal.cages.filter(c => c.si === 0).forEach(c => R.push({ l: c.id, t: 'cage · ' + o.nom, cage: c }));
  S.catalogue.produits.forEach(p => R.push({ l: p.nom, t: 'catalogue', g: 'catalogue' }));
  const all = act.concat(go, R);
  return (q ? all.filter(i => (i.l + ' ' + i.t).toLowerCase().includes(q)) : act.concat(go, R.slice(0, 6))).slice(0, 14);
}
function paletteRes(q) { const it = paletteItems(q); PAL_SEL = Math.min(PAL_SEL, it.length - 1); $('#palres').innerHTML = it.map((i, k) => `<li><button class="${k === PAL_SEL ? 'on' : ''}" data-pal="${k}">${esc(i.l)}<small>${esc(i.t)}</small></button></li>`).join('') || '<li class="muted" style="padding:10px">Aucun résultat</li>'; paletteRes.items = it; }
async function paletteGo(k) {
  const i = (paletteRes.items || [])[k]; if (!i) return; $('#modal').hidden = true; $('.mbox').classList.remove('palette');
  if (i.cage) { SEL = { key: i.cage.key, pi: i.cage.pi }; S.cur.view = 'ouvrage'; S.cur.tab = 'cal'; S.cur.vue = 'elev'; }
  else if (i.g) S.cur.view = i.g;
  else if (i.a) { const r = await A[i.a](i.x); if (r === 'norender') return; }
  save(); render();
}
/* ---- IMPORT DE PLAN (image à calquer) ET DXF */
let TR = null;
function openTrace(src, nom) {
  TR = { src, nom, mode: 'cal', calib: [], pts: [], dist: 10 };
  drawTrace();
}
function drawTrace() {
  const t = TR;
  $('#mbody').innerHTML = `<h2 style="margin:0 0 6px">Tracer sur le plan</h2>
  <p class="small muted">${t.mode === 'cal' ? '1. Clique deux points dont tu connais la distance (une cote du plan), puis saisis-la.' : '2. Clique les points du mur dans l’ordre. « Valider » remplace le tracé de l’ouvrage.'}</p>
  <div class="row" style="margin-bottom:8px">${t.mode === 'cal' ? `<label class="f" style="margin:0;width:200px"><span>Distance entre les 2 points (m)</span><input id="trd" type="number" step="any" value="${t.dist}"></label><button class="btn p" data-a="trCal" ${t.calib.length < 2 ? 'disabled' : ''}>Étalonner</button>` : `<span class="tag ok">Échelle : 1 m = ${fm(t.ppm, 1)} px</span><button class="btn" data-a="trUndo">Retirer le dernier point</button><button class="btn p" data-a="trOk" ${t.pts.length < 2 ? 'disabled' : ''}>Valider le tracé (${t.pts.length} points)</button>`}<button class="btn ghost" data-a="closeModal">Annuler</button></div>
  <div class="trace" id="trace"><img src="${t.src}" alt="Plan importé ${esc(t.nom)}" id="trimg"><svg id="trsvg"></svg></div>`;
  $('#modal').hidden = false; $('.mbox').style.maxWidth = '96vw';
  const img = $('#trimg'); const upd = () => { const W = img.naturalWidth, H = img.naturalHeight; const sv = $('#trsvg'); sv.setAttribute('viewBox', `0 0 ${W} ${H}`); const r = Math.max(4, W / 200);
    sv.innerHTML = t.calib.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="${r}" fill="#2563EB"/>`).join('') + (t.calib.length === 2 ? `<line x1="${t.calib[0][0]}" y1="${t.calib[0][1]}" x2="${t.calib[1][0]}" y2="${t.calib[1][1]}" stroke="#2563EB" stroke-width="${r / 2}"/>` : '') +
      (t.pts.length ? `<polyline points="${t.pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="#FF5F1F" stroke-width="${r * 0.8}"/>` + t.pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="${r}" fill="#FF5F1F"/>`).join('') : ''); };
  if (img.complete) upd(); else img.onload = upd;
  $('#trace').onclick = ev => { const rc = img.getBoundingClientRect(); const x = (ev.clientX - rc.left) * img.naturalWidth / rc.width, y = (ev.clientY - rc.top) * img.naturalHeight / rc.height; if (t.mode === 'cal') { if (t.calib.length >= 2) t.calib = []; t.calib.push([x, y]); } else t.pts.push([x, y]); const d = $('#trd'); if (d) t.dist = +d.value || t.dist; drawTrace(); };
}
function ptsToSegments(pts) {
  const segs = []; let prev = null;
  for (let i = 1; i < pts.length; i++) { const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1]; const l = Math.round(Math.hypot(dx, dy)); if (l < 5) continue; const a = Math.atan2(dy, dx) * 180 / Math.PI; let turn = prev === null ? 0 : a - prev; while (turn > 180) turn -= 360; while (turn < -180) turn += 360; segs.push({ l, angle: Math.round(turn * 10) / 10 }); prev = a; }
  return segs;
}
function parseDXF(txt) {
  const L = txt.split(/\r?\n/).map(s => s.trim()); const polys = []; let i = 0;
  while (i < L.length) {
    if (L[i] === '0' && (L[i + 1] === 'LWPOLYLINE' || L[i + 1] === 'LINE')) {
      const type = L[i + 1]; const pts = []; let x = null, x2 = null; i += 2;
      while (i < L.length && L[i] !== '0') { const c = L[i], v = parseFloat(L[i + 1]); if (c === '10') x = v; if (c === '20' && x !== null) { pts.push([x, v]); x = null; } if (c === '11') x2 = v; if (c === '21' && x2 !== null) { pts.push([x2, v]); x2 = null; } i += 2; }
      if (pts.length >= 2) polys.push({ type, pts });
    } else i++;
  }
  return polys;
}
/* ---- IMPORT TARIF EXCEL */
function importTarif(rows) {
  const out = [];
  const num = v => { if (typeof v === 'number') return v; const m = String(v || '').replace(/\s/g, '').replace(',', '.').match(/^-?\d+(\.\d+)?/); return m ? +m[0] : NaN; };
  rows.forEach(r => {
    const txt = r.map(c => String(c ?? '')).join(' ');
    const m = txt.match(/(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)/i); if (!m) return;
    let d = [m[1], m[2], m[3]].map(v => parseFloat(v.replace(',', '.')));
    if (d.every(v => v < 10)) d = d.map(v => Math.round(v * 100)); else d = d.map(v => Math.round(v));
    const prices = r.map(num).filter(v => !isNaN(v) && v > 0.5 && v < 100000); if (!prices.length) return;
    out.push({ txt: txt.slice(0, 80), L: d[0], W: d[1], H: d[2], prix: prices[prices.length - 1] });
  });
  return out;
}
/* ---- ÉTIQUETTES */
async function etiquettesPDF(o, R) {
  const ids = R.cal.cages.filter(c => c.si === 0).map(c => ({ id: c.id, t: `${mm(c.l)} × ${mm(c.w)} × ${mm(c.h)} m`, cut: c.cut })).concat(R.ren.nappes.map(m => ({ id: m.id, t: `matelas ${mm(m.l)} × 2,00 × ${mm(m.ep)} m`, cut: m.cut })));
  const blocs = [];
  for (let i = 0; i < ids.length; i += 21) {
    blocs.push(`<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">${ids.slice(i, i + 21).map(x => `<div style="border:1px dashed #999;border-radius:6px;padding:6px;display:flex;gap:8px;align-items:center;height:118px;box-sizing:border-box">${qrSvg(cageQR(o, x.id), 3)}<div style="font-size:11px;line-height:1.3"><b style="font-size:17px;font-family:Archivo,Arial">${esc(x.id)}</b><br>${esc(x.t)}${x.cut ? '<br><b style="color:#E11D48">à recouper</b>' : ''}<br><span style="color:#555">${esc(o.nom).slice(0, 34)}</span></div></div>`).join('')}</div>`);
  }
  await makePDF('Étiquettes de cages', blocs, `${slug(o.nom)}-etiquettes.pdf`);
}
/* ---- NAS */
function nasCopie(force) {
  const n = S.reglages.nas; if (!DESK || !window.gabionAPI.copieNas || !n.dossier || (!n.actif && !force)) return;
  const last = n.dernier ? new Date(n.dernier) : null, now = new Date();
  const due = force || !last || (now - last > 20 * 3600e3 && now.getHours() >= (+n.heure || 0));
  if (!due) return;
  const r = window.gabionAPI.copieNas(n.dossier, JSON.stringify(bundle()));
  if (r === true) { n.dernier = now.toISOString(); if (force) toast('Copie faite sur le NAS'); } else if (force) toast('Copie impossible : ' + r);
}
/* ---- actions v2 */
Object.assign(A, {
  undo: () => { undo(); return 'norender'; },
  vue: x => { S.cur.vue = x; },
  couleur: x => { S.cur.couleur = x; },
  rot3d: d => { ROT3D = (ROT3D + (+d) + 8) % 8; },
  filtre: x => { S.cur.filtre = x; },
  setSec: x => { S.cur.setSec = x; },
  etat: x => { const o = OU(), R = calc(o); const sc = R.cal.cages.find(c => c.key === SEL.key && c.pi === SEL.pi && c.si === 0); if (!sc) return; snap(); o.pose = o.pose || {}; o.pose[sc.id] = Object.assign({}, o.pose[sc.id], { etat: x, date: Date.now() }); o.maj = Date.now(); toast(sc.id + ' : ' + (x ? etatNom[x] : 'à poser')); },
  etatId: id => { const o = OU(); snap(); o.pose = o.pose || {}; const cur = (o.pose[id] || {}).etat; o.pose[id] = Object.assign({}, o.pose[id], { etat: cur === 'remplie' ? '' : 'remplie', date: Date.now() }); },
  rangRempli: k => { const o = OU(), R = calc(o); snap(); o.pose = o.pose || {}; R.cal.cages.filter(c => c.si === 0 && 'S' + (c.seg + 1) + ' · rang ' + (c.j + 1) === k).forEach(c => o.pose[c.id] = Object.assign({}, o.pose[c.id], { etat: 'remplie', date: Date.now() })); o.maj = Date.now(); },
  poseReset: () => ask('<p>Remettre toutes les cages « à poser » ? Les photos sont gardées.</p>', () => { snap(); const o = OU(); Object.values(o.pose || {}).forEach(p => p.etat = ''); save(); render(); }),
  delPhoto: () => { const o = OU(), R = calc(o); const sc = R.cal.cages.find(c => c.key === SEL.key && c.pi === SEL.pi && c.si === 0); if (sc && o.pose[sc.id]) { snap(); delete o.pose[sc.id].photo; } },
  etiquettes: async () => { const o = OU(); if (!o) return 'norender'; await etiquettesPDF(o, calc(o)); return 'norender'; },
  pdfPose: async () => { const o = OU(), R = calc(o), p = poseStats(o, R); const photos = Object.entries(o.pose || {}).filter(([k, v]) => v.photo); const B = [`<h2 style="font-size:18px;margin:0 0 6px">${esc(o.nom)} — avancement ${p.pct} %</h2><p style="font-size:12px">${p.remplies} remplies, ${p.montees} montées, ${p.total - p.remplies - p.montees} à poser · ${new Date().toLocaleDateString('fr-FR')}</p>`, `<div style="border:1px solid #ccc;padding:4px">${svgElevation(o, R, { print: true, couleur: 'etat' })}</div>`]; photos.forEach(([id, v]) => B.push(`<div style="display:flex;gap:10px;margin-top:8px"><img src="${imgGet(v.photo)}" style="width:300px;height:200px;object-fit:cover;border-radius:6px"><div style="font-size:12px"><b style="font-size:16px">${esc(id)}</b><br>${esc(etatNom[v.etat] || 'à poser')}<br>${v.date ? new Date(v.date).toLocaleString('fr-FR') : ''}<br>${esc(v.note || '')}</div></div>`)); await makePDF('Rapport d’avancement', B, `${slug(o.nom)}-avancement.pdf`); return 'norender'; },
  modeChantier: () => { if (!OU()) return toast('Choisis un ouvrage'); S.cur.view = 'modeChantier'; },
  quitterMC: () => { stopScan(); S.cur.view = 'ouvrage'; S.cur.tab = 'pose'; },
  mcSel: x => { const [k, pi] = x.split('|'); SEL = { key: k, pi: +pi }; },
  mcFind: () => { const q = ($('#mcq') ? $('#mcq').value : mcQ).trim().toUpperCase(); mcQ = q; const o = OU(), R = calc(o); const c = R.cal.cages.find(c => c.si === 0 && (c.id === q || c.id.endsWith(q))); if (c) SEL = { key: c.key, pi: c.pi }; else toast('Cage introuvable : ' + q); },
  scan: () => { startScan(); return 'norender'; },
  stopScan: () => { stopScan(); return 'norender'; },
  comparer: () => { S.cur.view = 'comparer'; },
  newVariante: () => { const o = OU(); snap(); const g = o.groupe || o.id; if (!o.variante) o.variante = 'A'; const vs = CH().ouvrages.filter(x => x.id === g || x.groupe === g); const n = G.clone(o); n.id = G.uid(); n.groupe = g; n.retenue = false; n.variante = String.fromCharCode(65 + vs.length); n.nom = o.nom.replace(/ \(variante.*\)$/, '') + ' (variante ' + n.variante + ')'; n.pose = {}; n.devis = {}; o.groupe = g; CH().ouvrages.push(n); S.cur.ou = n.id; S.cur.view = 'ouvrage'; S.cur.tab = 'def'; toast('Variante ' + n.variante + ' créée : modifie-la puis compare'); },
  retenir: id => { const o = OU(); const g = o.groupe || o.id; snap(); CH().ouvrages.filter(x => x.id === g || x.groupe === g).forEach(x => x.retenue = x.id === id); },
  exportMenu: () => { modal(`<h2 style="margin:0 0 12px">Exporter</h2><div class="grid g2"><button class="btn p" data-a="pdfOu">Dossier complet PDF</button><button class="btn" data-a="pdfDevis">Devis PDF</button><button class="btn" data-a="pdfCmd">Bon de commande PDF</button><button class="btn" data-a="pdfPose">Rapport d’avancement PDF</button><button class="btn" data-a="etiquettes">Étiquettes QR PDF</button><button class="btn" data-a="xlsOu">Excel</button><button class="btn" data-a="csvOu">CSV du devis</button><button class="btn" data-a="dxfOu">DXF (AutoCAD)</button></div>`); return 'norender'; },
  importPlan: () => { if (!OU()) { toast('Ouvre d’abord un ouvrage'); return 'norender'; } modal(`<h2 style="margin:0 0 8px">Importer un plan</h2><p class="small muted">Une image (photo du plan, capture, PNG, JPG) pour tracer le mur dessus, ou un fichier DXF pour reprendre directement la polyligne.</p><div class="row"><label class="btn p">Image du plan<input type="file" accept="image/*" data-a="planImg" hidden></label><label class="btn">Fichier DXF<input type="file" accept=".dxf" data-a="planDxf" hidden></label></div><p class="small muted">Un plan PDF : fais-en une capture d’écran, puis importe l’image.</p>`); return 'norender'; },
  trCal: () => { const d = +($('#trd').value || 0); if (!(d > 0) || TR.calib.length < 2) return 'norender'; const px = Math.hypot(TR.calib[1][0] - TR.calib[0][0], TR.calib[1][1] - TR.calib[0][1]); TR.ppm = px / d; TR.mode = 'pts'; drawTrace(); return 'norender'; },
  trUndo: () => { TR.pts.pop(); drawTrace(); return 'norender'; },
  trOk: () => { const pts = TR.pts.map(p => [p[0] / TR.ppm * 100, p[1] / TR.ppm * 100]); const segs = ptsToSegments(pts); if (!segs.length) return 'norender'; snap(); const o = OU(); o.segments = segs; o.manuel = {}; o.pose = {}; $('#modal').hidden = true; toast(segs.length + ' tronçon(s) tracé(s) : ' + mm(segs.reduce((s, g) => s + g.l, 0)) + ' m'); },
  suiteApp: i => { const s = S.reglages.suite[+i]; if (DESK && window.gabionAPI.ouvrirApp) { const r = window.gabionAPI.ouvrirApp(s.app); if (r !== true) toast(s.nom + ' n’est pas installé sur cet ordinateur'); } else toast(s.nom + ' s’ouvre depuis l’application installée'); return 'norender'; },
  suiteExport: () => { const c = CH(); const data = { format: 'suite-chantier/1', source: 'Gabion Calepin Pro', version: G.VERSION, date: new Date().toISOString(), chantier: { nom: c.nom, client: c.client, adresse: c.adresse, ref: c.ref }, lignes: [] };
    c.ouvrages.forEach(o => { const R = calcFree(o); R.prix.lignes.forEach(l => data.lignes.push({ ouvrage: o.nom, lot: l.lot, designation: l.des, quantite: l.qte, unite: l.unite, pu_ht: l.pu, total_ht: l.total })); });
    saveBlob(`${slug(c.nom)}-suite-chantier.json`, new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' })); return 'norender'; },
  pdfDevisDe: async x => { const [c, o] = x.split('|'); S.cur.ch = c; S.cur.ou = o; await A.pdfDevis(); return 'norender'; },
  testIA: async () => { try { const t = await askAI('Réponds juste « OK ».'); toast('IA : ' + t.slice(0, 40)); } catch (e) { toast(e.message); } return 'norender'; },
  choisirNas: async () => { if (!window.gabionAPI.choisirDossier) return 'norender'; const d = await window.gabionAPI.choisirDossier(); if (d) { S.reglages.nas.dossier = d; save(); render(); } return 'norender'; },
  nasMaintenant: () => { nasCopie(true); save(); },
  nasCharger: () => { const n = S.reglages.nas; const r = window.gabionAPI.lireNas && window.gabionAPI.lireNas(n.dossier); if (!r || !r.json) return toast('Aucune sauvegarde sur le NAS'); ask(`<p>Charger la sauvegarde du NAS du ${new Date(r.date).toLocaleString('fr-FR')} ? Tes données actuelles seront remplacées (tu peux annuler avec Ctrl Z).</p>`, () => { snap(); S = unbundle(JSON.parse(r.json)); load2(); save(); render(); toast('Sauvegarde du NAS chargée'); }); return 'norender'; },
  ouvrirDonnees: () => { window.gabionAPI.ouvrirDossierDonnees && window.gabionAPI.ouvrirDossierDonnees(); return 'norender'; }
});
// création : réglages par défaut
const creerV1 = A.creer;
A.creer = t => { creerV1(t); const o = OU(), rg = S.reglages; o.harpage = rg.calcul.harpage && o.type !== 'cloture'; o.mutualiser = rg.calcul.mutualiser; o.sol.methode = rg.calcul.methode; if (rg.calcul.seisme) o.sol.kh = +rg.calcul.kh || 0; o.prix.marge = +rg.tarifs.marge; o.prix.tva = +rg.tarifs.tva; o.prix.coefRemise = +rg.tarifs.remise; o.maj = Date.now(); };
// numérotation automatique des devis
const pdfDevisV1 = A.pdfDevis;
A.pdfDevis = async () => { const o = OU(), e = S.reglages.entreprise; o.devis = o.devis || {}; if (e.numeroAuto && !o.devis.numero) { o.devis.numero = `DEV-${new Date().getFullYear()}-${String(e.prochainNumero || 1).padStart(3, '0')}`; e.prochainNumero = (+e.prochainNumero || 1) + 1; o.devis.date = today(); save(); } await pdfDevisV1(); return 'norender'; };
/* ---- événements v2 */
document.addEventListener('click', e => {
  if (e.target.closest('#searchBtn')) return openPalette();
  if (e.target.closest('#menuBtn')) return $('#side').classList.toggle('open');
  const pal = e.target.closest('[data-pal]'); if (pal) return paletteGo(+pal.dataset.pal);
  if (e.target.id === 'modal') { $('#modal').hidden = true; $('.mbox').classList.remove('palette'); }
}, true);
document.addEventListener('input', e => {
  if (e.target.id === 'palq') { PAL_SEL = 0; paletteRes(e.target.value); }
  if (e.target.id === 'setQ') { S.cur.setQ = e.target.value; S.cur.setQFocus = true; render(); }
});
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
  if (e.target.id === 'palq') { const n = (paletteRes.items || []).length; if (e.key === 'ArrowDown') { PAL_SEL = (PAL_SEL + 1) % n; paletteRes(e.target.value); e.preventDefault(); } if (e.key === 'ArrowUp') { PAL_SEL = (PAL_SEL - 1 + n) % n; paletteRes(e.target.value); e.preventDefault(); } if (e.key === 'Enter') { e.preventDefault(); paletteGo(PAL_SEL); } return; }
  if (e.target.id === 'mcq' && e.key === 'Enter') { A.mcFind(); render(); return; }
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || !$('#modal').hidden) return;
  if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.g3d')) return;
  if (S.cur.view === 'ouvrage' && S.cur.tab === 'cal' && ['1', '2', '3', '4'].includes(e.key)) { S.cur.vue = ['elev', 'plan', 'coupe', '3d'][+e.key - 1]; render(); }
  if ((S.cur.view === 'ouvrage' || S.cur.view === 'modeChantier') && SEL.key) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const R = calc(OU()); const cs = R.cal.cages.filter(c => c.si === 0); const i = cs.findIndex(c => c.key === SEL.key && c.pi === SEL.pi); const n = cs[Math.max(0, Math.min(cs.length - 1, i + (e.key === 'ArrowRight' ? 1 : -1)))]; if (n) { SEL = { key: n.key, pi: n.pi }; render(); } }
    const m = { a: '', m: 'montee', r: 'remplie' }[e.key.toLowerCase()]; if (m !== undefined && !e.ctrlKey && !e.metaKey) { A.etat(m); save(); render(); }
  }
});
document.addEventListener('change', async e => {
  const el = e.target;
  if (el.dataset.devis) { const [c, o] = el.dataset.devis.split('|'); const ou = S.chantiers.find(x => x.id === c).ouvrages.find(x => x.id === o); snap(); ou.devis = Object.assign({}, ou.devis, { statut: el.value }); save(); render(); return; }
  if (el.dataset.note) { const o = OU(), R = calc(o); const sc = R.cal.cages.find(c => c.key === SEL.key && c.pi === SEL.pi && c.si === 0); if (sc) { o.pose = o.pose || {}; o.pose[sc.id] = Object.assign({}, o.pose[sc.id], { note: el.value }); save(); } return; }
  const a = el.dataset && el.dataset.a; if (el.type !== 'file' || !el.files || !el.files[0]) return;
  const f = el.files[0];
  if (a === 'photoCage') { const o = OU(), R = calc(o); const sc = R.cal.cages.find(c => c.key === SEL.key && c.pi === SEL.pi && c.si === 0); if (!sc) return; const url = await reduireImage(f, 900); snap(); o.pose = o.pose || {}; o.pose[sc.id] = Object.assign({}, o.pose[sc.id], { photo: imgPut(url), date: Date.now() }); save(); render(); toast('Photo ajoutée à ' + sc.id); }
  if (a === 'planImg') { const url = await reduireImage(f, 2400); openTrace(url, f.name); }
  if (a === 'planDxf') { const polys = parseDXF(await f.text()); if (!polys.length) { toast('Aucune ligne ou polyligne trouvée dans ce DXF'); return; } const p = polys.filter(x => x.type === 'LWPOLYLINE').sort((a, b) => b.pts.length - a.pts.length)[0] || { pts: polys.map(x => x.pts).flat() };
    ask(`<h3>Unité du DXF</h3><label class="f"><span>1 unité du dessin =</span><select id="dxu"><option value="100">1 m</option><option value="0.1">1 mm</option><option value="1">1 cm</option></select></label><p class="small muted">${p.pts.length} points trouvés. Le tracé de l’ouvrage sera remplacé.</p>`, () => { const k = +$('#dxu').value; const segs = ptsToSegments(p.pts.map(q => [q[0] * k, -q[1] * k])); snap(); const o = OU(); o.segments = segs; o.manuel = {}; o.pose = {}; save(); render(); toast(segs.length + ' tronçon(s) importé(s)'); }); }
  if (a === 'tarifXls') { try { const wb = XLSX.read(await f.arrayBuffer()); const rows = []; wb.SheetNames.forEach(n => rows.push(...XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1 }))); const lst = importTarif(rows); if (!lst.length) { toast('Aucun format L × l × h avec un prix trouvé dans ce fichier'); return; }
      ask(`<h3>Tarif : ${lst.length} prix trouvés</h3><label class="f"><span>Appliquer au produit</span><select id="tprod">${S.catalogue.produits.map(p => `<option value="${p.id}">${esc(p.nom)}</option>`).join('')}</select></label><div class="scroll" style="max-height:40vh"><table><thead><tr><th>Format (cm)</th><th class="n">Prix HT</th><th>Ligne lue</th></tr></thead><tbody>${lst.map(x => `<tr><td>${x.L} × ${x.W} × ${x.H}</td><td class="n">${fe(x.prix)}</td><td class="small muted">${esc(x.txt)}</td></tr>`).join('')}</tbody></table></div>`, () => { const p = S.catalogue.produits.find(p => p.id === $('#tprod').value); snap(); p.prixFormat = p.prixFormat || {}; lst.forEach(x => p.prixFormat[`${x.L}x${x.W}x${x.H}`] = x.prix); S.reglages.tarifs.dateTarif = new Date().toISOString(); save(); render(); toast(lst.length + ' prix enregistrés pour ' + p.nom); });
    } catch (err) { toast('Fichier illisible : ' + err.message); } }
  if (['photoCage', 'planImg', 'planDxf', 'tarifXls'].includes(a)) el.value = '';
});
function reduireImage(f, max) { return new Promise(res => { const fr = new FileReader(); fr.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)); const cv = document.createElement('canvas'); cv.width = im.width * k; cv.height = im.height * k; cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); res(cv.toDataURL('image/jpeg', 0.82)); }; im.src = fr.result; }; fr.readAsDataURL(f); }); }
window.addEventListener('online', renderStatus); window.addEventListener('offline', renderStatus);

/* ================================================================ VERSION 2.1 — VISITE DE SITE */
/* ---- stockage des images (hors sauvegarde principale) */
const IMG = new Map();
let idb = null;
function idbOpen() { return new Promise(res => { try { const r = indexedDB.open('gabion-images', 1); r.onupgradeneeded = () => r.result.createObjectStore('img'); r.onsuccess = () => { idb = r.result; res(idb); }; r.onerror = () => res(null); } catch (e) { res(null); } }); }
function idbPut(id, v) { if (!idb) return; try { idb.transaction('img', 'readwrite').objectStore('img').put(v, id); } catch (e) { } }
function idbAll() { return new Promise(res => { if (!idb) return res(); try { const st = idb.transaction('img').objectStore('img'); const rq = st.openCursor(); rq.onsuccess = () => { const c = rq.result; if (c) { IMG.set(c.key, c.value); c.continue(); } else res(); }; rq.onerror = () => res(); } catch (e) { res(); } }); }
function imgSet(id, data) { IMG.set(id, data); if (DESK && window.gabionAPI.imgSave) window.gabionAPI.imgSave(id, data); else idbPut(id, data); return id; }
function imgPut(data) { return imgSet('img_' + G.uid() + G.uid(), data); }
function imgGet(ref) { if (!ref) return ''; if (ref.startsWith('data:')) return ref; if (IMG.has(ref)) return IMG.get(ref); if (DESK && window.gabionAPI.imgLoad) { const v = window.gabionAPI.imgLoad(ref); if (v) { IMG.set(ref, v); return v; } } return ''; }
function bundle() { const json = JSON.stringify(S); const ids = [...new Set(json.match(/img_[a-z0-9]+/g) || [])]; const images = {}; ids.forEach(id => { const v = imgGet(id); if (v) images[id] = v; }); return Object.assign(JSON.parse(json), { images }); }
function unbundle(d) { if (d.images) { Object.entries(d.images).forEach(([k, v]) => imgSet(k, v)); delete d.images; } return d; }

/* ---- accès Internet (application : par le processus principal, sans blocage CORS) */
async function httpGet(url, mode) {
  if (DESK && window.gabionAPI.httpGet) { const r = await window.gabionAPI.httpGet(url, mode || 'text'); if (!r || !r.ok) throw new Error(r && r.error ? r.error : 'HTTP ' + (r && r.status)); return r.data; }
  if (MODE === 'page') throw new Error('disponible dans l’application installée');
  const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
  if (mode === 'dataurl') { const b = await r.blob(); return await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); }); }
  return await r.text();
}

/* ---- EXIF (JPEG) : date, GPS, altitude, direction */
function lireExif(buf) {
  const v = new DataView(buf); if (v.getUint16(0) !== 0xFFD8) return null;
  let o = 2;
  while (o < v.byteLength - 4) {
    const m = v.getUint16(o); const len = v.getUint16(o + 2);
    if (m === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) return tiff(v, o + 10);
    if ((m & 0xFF00) !== 0xFF00) break; o += 2 + len;
  }
  return null;
}
function tiff(v, t) {
  const le = v.getUint16(t) === 0x4949; const u16 = p => v.getUint16(p, le), u32 = p => v.getUint32(p, le);
  const rat = p => { const a = u32(p), b = u32(p + 4); return b ? a / b : 0; };
  const ifd = (p) => { const n = u16(p), out = {}; for (let i = 0; i < n; i++) { const e = p + 2 + i * 12; out[u16(e)] = { type: u16(e + 2), cnt: u32(e + 4), off: e + 8 }; } return out; };
  const val = (en) => { if (!en) return null; const size = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 10: 8 }[en.type] || 1; const p = size * en.cnt > 4 ? t + u32(en.off) : en.off;
    if (en.type === 2) { let s = ''; for (let i = 0; i < en.cnt - 1; i++) s += String.fromCharCode(v.getUint8(p + i)); return s; }
    if (en.type === 5 || en.type === 10) { const a = []; for (let i = 0; i < en.cnt; i++) a.push(rat(p + i * 8)); return en.cnt === 1 ? a[0] : a; }
    if (en.type === 3) return u16(p); if (en.type === 4) return u32(p); if (en.type === 1) return v.getUint8(p); return null; };
  const i0 = ifd(t + u32(t + 4)); const r = {};
  if (i0[0x8769]) { const ex = ifd(t + val(i0[0x8769])); r.date = val(ex[0x9003]) || null; }
  if (!r.date && i0[0x0132]) r.date = val(i0[0x0132]);
  if (i0[0x8825]) {
    const g = ifd(t + val(i0[0x8825])); const dms = a => a && a.length === 3 ? a[0] + a[1] / 60 + a[2] / 3600 : null;
    const la = dms(val(g[2])), lo = dms(val(g[4]));
    if (la != null && lo != null) { r.lat = (val(g[1]) === 'S' ? -1 : 1) * la; r.lon = (val(g[3]) === 'W' ? -1 : 1) * lo; }
    const al = val(g[6]); if (al != null) r.alt = (val(g[5]) === 1 ? -1 : 1) * al;
    const d = val(g[0x11]); if (d != null) r.dir = d;
  }
  if (r.date) { const m = String(r.date).match(/(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/); if (m) r.date = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]).getTime(); }
  return r;
}

/* ---- géométrie */
const RADV = Math.PI / 180;
const merc = (lat, lon, z) => { const n = 256 * Math.pow(2, z); const s = Math.sin(lat * RADV); return [(lon + 180) / 360 * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n]; };
const imerc = (x, y, z) => { const n = 256 * Math.pow(2, z); const lon = x / n * 360 - 180; const k = Math.PI - 2 * Math.PI * y / n; return [Math.atan(Math.sinh(k)) / RADV, lon]; };
const distM = (a, b) => { const R = 6371000, dl = (b.lat - a.lat) * RADV, dn = (b.lon - a.lon) * RADV; const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * RADV) * Math.cos(b.lat * RADV) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const cap = (a, b) => { const y = Math.sin((b.lon - a.lon) * RADV) * Math.cos(b.lat * RADV), x = Math.cos(a.lat * RADV) * Math.sin(b.lat * RADV) - Math.sin(a.lat * RADV) * Math.cos(b.lat * RADV) * Math.cos((b.lon - a.lon) * RADV); return (Math.atan2(y, x) / RADV + 360) % 360; };
const deplace = (p, brg, d) => { const R = 6371000, la = p.lat * RADV, lo = p.lon * RADV, b = brg * RADV, k = d / R; const la2 = Math.asin(Math.sin(la) * Math.cos(k) + Math.cos(la) * Math.sin(k) * Math.cos(b)); const lo2 = lo + Math.atan2(Math.sin(b) * Math.sin(k) * Math.cos(la), Math.cos(k) - Math.sin(la) * Math.sin(la2)); return { lat: la2 / RADV, lon: lo2 / RADV }; };
const ROSE = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];
const roseNom = a => ROSE[Math.round(((a % 360) + 360) % 360 / 45) % 8];

/* ---- état de la visite */
function VIS() { const c = CH(); if (!c.visite) c.visite = { photos: [], trace: [], cote: 'auto', terrain: null, risques: null, geol: null, analyse: null, montage: null, manuel: { pente: 0, hauteur: 0, altitude: 0, zone: 0, argiles: '' } }; return c.visite; }
let VTAB = 'photos', VPH = null, VTOOL = null, VPTS = [];
const TILES_CACHE = new Map();

function viewVisite() {
  const c = CH(), v = VIS();
  const tabs = [['photos', '1 Photos'], ['mesures', '2 Mesures'], ['terrain', '3 Terrain'], ['orient', '4 Orientation'], ['ia', '5 Analyse'], ['prop', '6 Proposition'], ['montage', '7 Avant-projet'], ['etude', '8 Devis et étude']];
  const body = { photos: vPhotos, mesures: vMesures, terrain: vTerrain, orient: vOrient, ia: vIA, prop: vProp, montage: vMontage, etude: vEtude }[VTAB] || vPhotos;
  return `<div class="ohead"><div class="crumbs"><button data-go="accueil">Accueil</button>/<button data-a="openCh" data-x="${c.id}">${esc(c.nom)}</button>/<b style="font:800 24px Archivo,Inter,sans-serif;color:#fff">Visite de site</b>
    <span class="acts"><label class="btn ghost sm">+ Photos<input type="file" accept="image/jpeg,image/png,image/*" multiple data-a="visPhotos" hidden></label><button class="btn p sm" data-a="etudePDF">Étude préliminaire PDF</button></span></div>
    <div class="small" style="color:#B9C7CB">${v.photos.length} photo(s) · ${v.photos.filter(p => p.lat != null).length} avec GPS · ${v.trace.length >= 2 ? 'tracé du mur ' + fm(traceLong(v), 1) + ' m' : 'tracé du mur à placer'}${v.analyse ? ' · analysée' : ''}</div>
    <nav class="tabs" aria-label="Étapes de la visite">${tabs.map(([k, l]) => `<button data-a="vtab" data-x="${k}" class="${VTAB === k ? 'on' : ''}">${l}</button>`).join('')}</nav></div><div class="page">${body(c, v)}</div>`;
}
const traceLong = v => v.trace.reduce((s, p, i) => i ? s + distM(v.trace[i - 1], p) : 0, 0);
function centre(v) { const pts = v.trace.concat(v.photos.filter(p => p.lat != null)); if (!pts.length) return null; return { lat: pts.reduce((s, p) => s + p.lat, 0) / pts.length, lon: pts.reduce((s, p) => s + p.lon, 0) / pts.length }; }

/* 1. Photos */
function vPhotos(c, v) {
  return `${v.photos.length ? '' : `<div class="card"><h3>Commence par importer les photos du site</h3><p class="small">Prends des photos d’ensemble et de détail : talus de face et de profil, pied, haut, sol à nu, venues d’eau, accès. Mets un jalon ou une mire de 1 m dans le champ : il servira à mesurer.</p><p class="small muted">Photos d’iPhone : laisse la localisation activée pour l’appareil photo, et transfère-les en JPEG (Réglages iPhone › Appareil photo › Formats › « Le plus compatible »). Le format HEIC n’est pas lu.</p><label class="btn p">Importer des photos<input type="file" accept="image/*" multiple data-a="visPhotos" hidden></label></div>`}
  <div class="split"><div class="grow"><div class="grid g3">${v.photos.map((p, i) => `<div class="card" style="padding:10px"><button style="border:0;padding:0;background:none;cursor:pointer;width:100%" data-a="vSel" data-x="${p.id}" aria-label="Annoter la photo ${i + 1}"><img src="${esc(imgGet(p.img))}" alt="Photo ${i + 1} du site" style="width:100%;height:170px;object-fit:cover;border-radius:8px;display:block"></button>
    <div class="row" style="justify-content:space-between;margin-top:6px"><b class="small">${esc(p.nom)}</b><select data-vph="${p.id}" data-k="phase" style="width:auto;min-height:30px;padding:2px 6px;font-size:12px" aria-label="Phase"><option value="avant" ${p.phase !== 'apres' ? 'selected' : ''}>avant travaux</option><option value="apres" ${p.phase === 'apres' ? 'selected' : ''}>après travaux</option></select></div>
    <div class="small muted">${p.date ? new Date(p.date).toLocaleString('fr-FR') : 'date inconnue'} · ${p.lat != null ? `GPS ${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}${p.alt != null ? ' · ' + f0(p.alt) + ' m' : ''}${p.dir != null ? ' · vers le ' + roseNom(p.dir) + ' (' + f0(p.dir) + '°)' : ''}` : 'sans GPS'}</div>
    <input data-vph="${p.id}" data-k="note" value="${esc(p.note || '')}" placeholder="Note (ex. venue d’eau en pied)" style="margin-top:6px;min-height:34px;font-size:13px">
    <div class="row" style="margin-top:6px"><button class="btn sm ghost" data-a="vSel" data-x="${p.id}">Annoter / mesurer</button><button class="btn sm ghost" data-a="vDel" data-x="${p.id}" aria-label="Supprimer la photo">✕</button></div></div>`).join('')}</div></div>
  <aside class="side"><div class="card"><h3>Carte des prises de vue</h3>${carteSvg(v, false)}<p class="small muted">${MODE === 'bureau' ? 'Fond : orthophoto IGN (si Internet).' : 'Fond de carte disponible dans l’application installée.'} Flèches : direction de chaque photo.</p></div></aside></div>`;
}
function carteSvg(v, edit) {
  const pts = v.photos.filter(p => p.lat != null), tr = v.trace;
  let ctr = centre(v); if (!ctr) return `<div class="small muted" style="padding:20px;text-align:center;background:var(--card2);border-radius:10px">Aucune position GPS.${edit ? '' : ' Place le site dans l’onglet Terrain.'}</div>`;
  const Z = 19; const c0 = merc(ctr.lat, ctr.lon, Z); const OX = Math.floor(c0[0] / 512) * 512, OY = Math.floor(c0[1] / 512) * 512; const M = (la, lo) => { const q = merc(la, lo, Z); return [q[0] - OX, q[1] - OY]; }; const all = pts.concat(tr); const P = all.map(p => M(p.lat, p.lon));
  let x0 = Math.min(...P.map(p => p[0])), x1 = Math.max(...P.map(p => p[0])), y0 = Math.min(...P.map(p => p[1])), y1 = Math.max(...P.map(p => p[1]));
  const pad = 120; const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; const half = Math.max(x1 - x0, y1 - y0, 200) / 2 + pad;
  const vb = [cx - half, cy - half, 2 * half, 2 * half];
  let bg = '';
  if (MODE === 'bureau') {
    const tz = 18, k = 2; // tuiles z18 affichées à l'échelle z19
    const tx0 = Math.floor((vb[0] + OX) / k / 256), tx1 = Math.floor((vb[0] + vb[2] + OX) / k / 256), ty0 = Math.floor((vb[1] + OY) / k / 256), ty1 = Math.floor((vb[1] + vb[3] + OY) / k / 256);
    if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) <= 25) for (let tx = tx0; tx <= tx1; tx++) for (let ty = ty0; ty <= ty1; ty++) {
      const key = `${tz}/${tx}/${ty}`; const d = TILES_CACHE.get(key);
      if (d && d !== 'wait' && d !== 'err') bg += `<image href="${d}" x="${tx * 256 * k - OX}" y="${ty * 256 * k - OY}" width="${256 * k}" height="${256 * k}"/>`;
      else if (!d) { TILES_CACHE.set(key, 'wait'); httpGet(`https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX=${tz}&TILEROW=${ty}&TILECOL=${tx}&FORMAT=image/jpeg`, 'dataurl').then(u => { TILES_CACHE.set(key, u); clearTimeout(carteSvg.t); carteSvg.t = setTimeout(() => render(), 300); }).catch(() => TILES_CACHE.set(key, 'err')); }
    }
  }
  const mpp = 156543.03 * Math.cos(ctr.lat * RADV) / Math.pow(2, Z);
  const bar = 10 / mpp; const sw = vb[2] / 300;
  let s = `<svg viewBox="${vb.join(' ')}" xmlns="http://www.w3.org/2000/svg" ${edit ? 'id="vmap" style="cursor:crosshair"' : ''} role="img" aria-label="Carte du site" style="width:100%;height:auto;border-radius:10px;background:#DCE3DC;display:block">${bg}`;
  if (tr.length) { const T = tr.map(p => M(p.lat, p.lon)); s += `<polyline points="${T.map(p => p.join(',')).join(' ')}" fill="none" stroke="#FF5F1F" stroke-width="${sw * 3}" stroke-linecap="round"/>` + T.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${sw * 3.5}" fill="#fff" stroke="#FF5F1F" stroke-width="${sw * 1.5}"/><text x="${p[0] + sw * 5}" y="${p[1] - sw * 4}" font-size="${sw * 9}" fill="#fff" stroke="#000" stroke-width="${sw * 0.6}" paint-order="stroke" font-family="Inter,sans-serif">${i + 1}</text>`).join(''); }
  pts.forEach((p, i) => { const [x, y] = M(p.lat, p.lon); s += `<circle cx="${x}" cy="${y}" r="${sw * 4}" fill="#2563EB" stroke="#fff" stroke-width="${sw}"/>`; if (p.dir != null) { const a = p.dir * RADV, L = sw * 18; s += `<line x1="${x}" y1="${y}" x2="${x + Math.sin(a) * L}" y2="${y - Math.cos(a) * L}" stroke="#2563EB" stroke-width="${sw * 2}" marker-end=""/><circle cx="${x + Math.sin(a) * L}" cy="${y - Math.cos(a) * L}" r="${sw * 2}" fill="#2563EB"/>`; } s += `<text x="${x + sw * 6}" y="${y + sw * 3}" font-size="${sw * 9}" fill="#fff" stroke="#000" stroke-width="${sw * 0.6}" paint-order="stroke" font-family="Inter,sans-serif">P${v.photos.indexOf(p) + 1}</text>`; });
  s += `<g transform="translate(${vb[0] + sw * 10} ${vb[1] + vb[3] - sw * 12})"><rect x="${-sw * 4}" y="${-sw * 12}" width="${bar + sw * 8}" height="${sw * 18}" fill="#fff" opacity=".8" rx="${sw * 2}"/><line x1="0" x2="${bar}" y1="0" y2="0" stroke="#000" stroke-width="${sw * 2}"/><text x="${bar / 2}" y="${-sw * 3}" font-size="${sw * 8}" text-anchor="middle" font-family="Inter,sans-serif">10 m</text></g>`;
  s += `<g transform="translate(${vb[0] + vb[2] - sw * 16} ${vb[1] + sw * 18})"><circle r="${sw * 10}" fill="#fff" opacity=".85"/><path d="M0 ${-sw * 8}L${sw * 4} ${sw * 4}L0 ${sw * 1}L${-sw * 4} ${sw * 4}z" fill="#C2410C"/><text y="${sw * 9}" font-size="${sw * 6}" text-anchor="middle" font-family="Inter,sans-serif">N</text></g>`;
  s += `<desc>${JSON.stringify({ Z, OX, OY })}</desc>`;
  return s + '</svg>';
}

/* 2. Mesures et croquis sur photo */
function vMesures(c, v) {
  const p = v.photos.find(x => x.id === VPH) || v.photos[0];
  if (!p) return '<div class="card"><p>Importe d’abord des photos (onglet 1).</p></div>';
  VPH = p.id;
  const e = p.echelle; const ppm = e && e.m ? Math.hypot(e.p2[0] - e.p1[0], e.p2[1] - e.p1[1]) / e.m : 0;
  const outils = [['echelle', 'Échelle (2 points + longueur connue)'], ['long', 'Mesurer une longueur'], ['haut', 'Mesurer une hauteur'], ['pente', 'Mesurer une pente'], ['croquis', 'Croquis à main levée']];
  return `<div class="row" style="overflow-x:auto;flex-wrap:nowrap">${v.photos.map((x, i) => `<button data-a="vSel" data-x="${x.id}" style="border:3px solid ${x.id === p.id ? 'var(--acc)' : 'transparent'};padding:0;border-radius:8px;cursor:pointer;flex:none" aria-label="Photo ${i + 1}"><img src="${esc(imgGet(x.img))}" alt="" style="width:110px;height:74px;object-fit:cover;border-radius:6px;display:block"></button>`).join('')}</div>
  <div class="split"><div class="grow"><div class="draw"><div class="drawbar"><div class="seg" role="group" aria-label="Outil">${outils.map(([k, l]) => `<button class="${VTOOL === k ? 'on' : ''}" data-a="vTool" data-x="${k}">${l}</button>`).join('')}</div>${VTOOL ? `<span class="small muted">${VTOOL === 'croquis' ? 'Dessine en maintenant le clic' : VTOOL === 'echelle' ? 'Clique les 2 extrémités de l’objet connu (jalon, mire, porte…)' : 'Clique 2 points'}</span>` : ''}</div>
    <div class="trace" id="vphoto" style="background:#111"><img src="${esc(imgGet(p.img))}" alt="Photo annotée" id="vimg" draggable="false"><svg id="vsvg"></svg></div></div></div>
  <aside class="side"><div class="card"><h3>Mesures de la photo</h3>
    ${ppm ? `<p class="small"><span class="tag ok">Échelle : ${fm(e.m)} m = ${f0(Math.hypot(e.p2[0] - e.p1[0], e.p2[1] - e.p1[1]))} px</span></p>` : '<p class="small muted">Pas encore d’échelle : outil « Échelle » sur un objet de longueur connue.</p>'}
    ${(p.mesures || []).length ? `<table><tbody>${p.mesures.map((m, i) => `<tr><td>${{ long: 'Longueur', haut: 'Hauteur', pente: 'Pente' }[m.type]}</td><td class="n"><b>${m.type === 'pente' ? fm(m.val, 1) + '° (' + f0(Math.tan(m.val * RADV) * 100) + ' %)' : (ppm ? fm(m.val / ppm) + ' m' : f0(m.val) + ' px')}</b></td><td><button class="btn sm ghost" data-a="vDelMes" data-x="${i}" aria-label="Supprimer">✕</button></td></tr>`).join('')}</tbody></table>` : '<p class="small muted">Aucune mesure.</p>'}
    <div class="row" style="margin-top:8px">${(p.croquis || []).length ? '<button class="btn sm ghost" data-a="vClearCroquis">Effacer le croquis</button>' : ''}</div>
    <p class="small muted">L’échelle n’est juste que dans le plan de l’objet de référence, photo prise bien de face et à niveau. Pour une pente, photographie le talus de profil.</p></div>
    <div class="card"><h3>Retenu pour le projet</h3>${fld('Hauteur du talus / mur', 'c.visite.manuel.hauteur', v.manuel.hauteur, { unit: 'm' })}${fld('Pente du talus', 'c.visite.manuel.pente', v.manuel.pente, { unit: '°' })}${fld('Longueur du mur', 'c.visite.manuel.longueur', v.manuel.longueur || 0, { unit: 'm' })}<button class="btn sm" data-a="vReprendre">Reprendre les mesures de la photo</button></div></aside></div>`;
}
function drawAnnot() {
  const img = $('#vimg'), sv = $('#vsvg'); if (!img || !sv) return;
  const v = VIS(), p = v.photos.find(x => x.id === VPH); if (!p) return;
  const go = () => { const W = img.naturalWidth, H = img.naturalHeight; sv.setAttribute('viewBox', `0 0 ${W} ${H}`); const r = Math.max(4, W / 160), fs = Math.max(14, W / 45);
    let s = (p.croquis || []).map(l => `<polyline points="${l.map(q => q.join(',')).join(' ')}" fill="none" stroke="#FF3B30" stroke-width="${r * 0.8}" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
    const e = p.echelle; const ppm = e && e.m ? Math.hypot(e.p2[0] - e.p1[0], e.p2[1] - e.p1[1]) / e.m : 0;
    const seg = (a, b, col, lab) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${col}" stroke-width="${r * 0.9}"/><circle cx="${a[0]}" cy="${a[1]}" r="${r}" fill="${col}"/><circle cx="${b[0]}" cy="${b[1]}" r="${r}" fill="${col}"/><text x="${(a[0] + b[0]) / 2 + r * 2}" y="${(a[1] + b[1]) / 2}" font-size="${fs}" fill="#fff" stroke="#000" stroke-width="${fs / 8}" paint-order="stroke" font-family="Inter,sans-serif" font-weight="700">${lab}</text>`;
    if (e && e.p1) s += seg(e.p1, e.p2, '#2563EB', e.m ? 'réf. ' + fm(e.m) + ' m' : 'référence');
    (p.mesures || []).forEach(m => s += seg(m.p1, m.p2, '#FF9F0A', m.type === 'pente' ? fm(m.val, 1) + '°' : ppm ? fm(m.val / ppm) + ' m' : f0(m.val) + ' px'));
    VPTS.forEach(q => s += `<circle cx="${q[0]}" cy="${q[1]}" r="${r}" fill="#FF9F0A"/>`);
    sv.innerHTML = s; };
  if (img.complete) go(); else img.onload = go;
  const box = $('#vphoto'); const pos = ev => { const rc = img.getBoundingClientRect(); return [(ev.clientX - rc.left) * img.naturalWidth / rc.width, (ev.clientY - rc.top) * img.naturalHeight / rc.height]; };
  let dessin = null;
  box.onpointerdown = ev => { if (VTOOL !== 'croquis') return; dessin = [pos(ev)]; p.croquis = p.croquis || []; p.croquis.push(dessin); box.setPointerCapture(ev.pointerId); };
  box.onpointermove = ev => { if (dessin) { dessin.push(pos(ev).map(Math.round)); go(); } };
  box.onpointerup = () => { if (dessin) { dessin = null; save(); } };
  box.onclick = ev => {
    if (!VTOOL || VTOOL === 'croquis') return; VPTS.push(pos(ev)); if (VPTS.length < 2) return go();
    const [a, b] = VPTS; VPTS = []; snap();
    if (VTOOL === 'echelle') { ask('<label class="f"><span>Longueur réelle de l’objet (m)</span><input id="vlen" type="number" step="any" value="1"></label>', () => { p.echelle = { p1: a, p2: b, m: +$('#vlen').value || 1 }; save(); render(); }); return; }
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const val = VTOOL === 'pente' ? Math.abs(Math.atan2(-dy, Math.abs(dx)) / RADV) : VTOOL === 'haut' ? Math.abs(dy) : Math.hypot(dx, dy);
    (p.mesures = p.mesures || []).push({ type: VTOOL, p1: a, p2: b, val }); save(); render();
  };
}

/* 3. Terrain : position, tracé, profil IGN, risques, géologie */
function vTerrain(c, v) {
  const t = v.terrain, ctr = centre(v), net = MODE !== 'page';
  return `<div class="split"><div class="grow"><div class="card"><h3>Position du site et tracé du mur</h3>
    <div class="row">${net ? `<input id="vadr" placeholder="Adresse ou commune (si pas de GPS)" style="flex:1 1 260px" value="${esc(c.adresse || '')}"><button class="btn" data-a="vGeocode">Chercher</button>` : ''}<input id="vlatlon" placeholder="ou latitude, longitude" style="flex:1 1 200px"><button class="btn ghost" data-a="vSetLL">Placer</button></div>
    <div class="row" style="margin:10px 0"><button class="btn ${VTOOL === 'trace' ? 'p' : ''}" data-a="vTool" data-x="trace">${VTOOL === 'trace' ? 'Clique les points du mur sur la carte…' : 'Tracer le mur sur la carte'}</button>${v.trace.length ? '<button class="btn ghost" data-a="vTraceUndo">Retirer le dernier point</button><button class="btn ghost" data-a="vTraceClear">Effacer le tracé</button>' : ''}</div>
    ${ctr ? carteSvg(v, true) : '<p class="muted small">Importe des photos avec GPS, ou saisis une adresse ou des coordonnées.</p>'}
    ${v.trace.length >= 2 ? `<p class="small">Mur : <b>${fm(traceLong(v), 1)} m</b> en ${v.trace.length - 1} tronçon(s), orientation ${f0(cap(v.trace[0], v.trace[v.trace.length - 1]))}°.</p>` : ''}</div>
    <div class="card"><h3>Profil du terrain <small>altimétrie IGN (RGE ALTI)</small></h3>
    ${net ? `<div class="row"><button class="btn p" data-a="vProfil" ${v.trace.length >= 2 ? '' : 'disabled'}>Calculer le profil et la pente du talus</button><span class="small muted">profil le long du mur + coupes perpendiculaires</span></div>` : '<p class="small muted">Le calcul automatique se fait dans l’application installée. Ici, saisis la pente et la hauteur dans l’onglet Mesures.</p>'}
    ${t ? `${profilSvg(t)}<div class="kpis" style="margin-top:10px"><div class="kpi"><b>${fm(t.denivele, 1)} m</b><span>dénivelé le long du mur</span></div><div class="kpi"><b>${fm(t.talusPente, 1)}°</b><span>pente du talus (${f0(Math.tan(t.talusPente * RADV) * 100)} %)</span></div><div class="kpi"><b>${fm(t.talusH, 1)} m</b><span>hauteur du talus sur ${t.talusL} m</span></div><div class="kpi"><b>${f0(t.alt)} m</b><span>altitude</span></div></div><p class="small muted">Coupes vers le côté ${esc(t.coteNom)} du tracé. MNT au pas de 1 m : précision de l’ordre de quelques dizaines de cm, sans les remblais récents.</p>` : ''}</div></div>
  <aside class="side"><div class="card"><h3>Risques du terrain <small>Géorisques</small></h3>${net ? `<button class="btn" data-a="vRisques" ${ctr ? '' : 'disabled'}>Interroger Géorisques</button>` : ''}
    ${v.risques ? risquesHtml(v.risques) : ''}
    ${ctr ? `<p class="small"><a href="https://georisques.gouv.fr/api/v1/rapport_pdf?latlon=${ctr.lon.toFixed(5)},${ctr.lat.toFixed(5)}" target="_blank" rel="noopener">Rapport officiel Géorisques (PDF)</a></p>` : ''}
    <div class="grid g2">${fld('Zone sismique (1 à 5)', 'c.visite.manuel.zone', v.manuel.zone, { options: [[0, 'inconnue'], [1, '1 très faible'], [2, '2 faible'], [3, '3 modérée'], [4, '4 moyenne'], [5, '5 forte']] })}${fld('Argiles (retrait-gonflement)', 'c.visite.manuel.argiles', v.manuel.argiles, { t: 'str', options: [['', 'inconnu'], ['faible', 'faible'], ['moyen', 'moyen'], ['fort', 'fort']] })}</div></div>
  <div class="card"><h3>Géologie probable <small>BRGM, indicatif</small></h3>${net ? `<button class="btn" data-a="vGeol" ${ctr ? '' : 'disabled'}>Interroger la carte géologique</button>` : ''}${v.geol ? `<p class="small" style="white-space:pre-wrap">${esc(v.geol.txt)}</p>` : ''}${ctr ? `<p class="small"><a href="https://infoterre.brgm.fr/" target="_blank" rel="noopener">Ouvrir InfoTerre (BRGM)</a></p>` : ''}</div></aside></div>`;
}
function profilSvg(t) {
  const P = t.profil; if (!P || P.length < 2) return '';
  const W = 700, H = 200, zmin = Math.min(...P.map(p => p.z)), zmax = Math.max(...P.map(p => p.z)), dmax = P[P.length - 1].d, dz = Math.max(1, zmax - zmin);
  const X = d => 40 + d / dmax * (W - 60), Y = z => H - 30 - (z - zmin) / dz * (H - 60);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Profil du terrain le long du mur" style="width:100%;height:auto;display:block"><polygon points="${X(0)},${H - 30} ${P.map(p => X(p.d) + ',' + Y(p.z)).join(' ')} ${X(dmax)},${H - 30}" fill="#D9C9A8"/><polyline points="${P.map(p => X(p.d) + ',' + Y(p.z)).join(' ')}" fill="none" stroke="#6B4F2A" stroke-width="2"/><line x1="40" x2="${W - 20}" y1="${H - 30}" y2="${H - 30}" stroke="currentColor"/><text x="40" y="${H - 10}" font-size="12" fill="currentColor">0 m</text><text x="${W - 20}" y="${H - 10}" font-size="12" text-anchor="end" fill="currentColor">${fm(dmax, 1)} m</text><text x="6" y="${Y(zmax) + 4}" font-size="12" fill="currentColor">${fm(zmax, 1)}</text><text x="6" y="${Y(zmin) + 4}" font-size="12" fill="currentColor">${fm(zmin, 1)}</text></svg>`;
}
function risquesHtml(r) {
  if (r.erreur) return `<p class="small muted">Géorisques n’a pas répondu (${esc(r.erreur)}). Utilise le rapport PDF ci-dessous et saisis les valeurs.</p>`;
  return `<ul class="watch" style="margin:10px 0">${(r.items || []).map(i => `<li class="${i.present ? 'ko' : ''}" style="${i.present ? '' : 'opacity:.75'}"><span><b>${esc(i.nom)}</b> : ${esc(i.txt)}</span></li>`).join('') || '<li>Aucun risque recensé à cette adresse.</li>'}</ul><p class="small muted">Interrogé le ${new Date(r.date).toLocaleDateString('fr-FR')}.</p>`;
}

/* 4. Orientation et ensoleillement */
function faceAzimut(v) {
  if (v.trace.length < 2) { const d = v.photos.find(p => p.dir != null); return d ? (d.dir + 180) % 360 : null; }
  const b = cap(v.trace[0], v.trace[v.trace.length - 1]);
  const g = (b + 270) % 360, dr = (b + 90) % 360;
  if (v.cote === 'gauche') return g; if (v.cote === 'droite') return dr;
  const d = v.photos.find(p => p.dir != null); if (d) { const vue = (d.dir + 180) % 360; const diff = a => Math.abs(((a - vue + 540) % 360) - 180); return diff(g) < diff(dr) ? g : dr; }
  return dr;
}
function soleil(lat, jour, az) {
  const decl = 23.44 * Math.sin(2 * Math.PI * (284 + jour) / 365) * RADV, la = lat * RADV; let h = 0;
  for (let t = 0; t < 24; t += 1 / 6) { const H = (t - 12) * 15 * RADV; const alt = Math.asin(Math.sin(la) * Math.sin(decl) + Math.cos(la) * Math.cos(decl) * Math.cos(H)); if (alt <= 0.03) continue;
    let A = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(la) - Math.tan(decl) * Math.cos(la)) / RADV + 180; const diff = Math.abs(((A - az + 540) % 360) - 180); if (diff < 85) h += 1 / 6; }
  return h;
}
function vOrient(c, v) {
  const az = faceAzimut(v), ctr = centre(v); const alt = (v.terrain && v.terrain.alt) || (v.photos.find(p => p.alt != null) || {}).alt || +v.manuel.altitude || 0;
  if (az == null || !ctr) return `<div class="card"><h3>Orientation</h3><p>Il faut le tracé du mur (onglet Terrain) ou au moins une photo avec la boussole.</p>${fld('Altitude du site (si connue)', 'c.visite.manuel.altitude', v.manuel.altitude, { unit: 'm' })}</div>`;
  const nom = roseNom(az), hiv = soleil(ctr.lat, 355, az), eq = soleil(ctr.lat, 80, az), ete = soleil(ctr.lat, 172, az);
  const froid = alt > 500 || /nord/.test(nom) && !/est|ouest/.test(nom) || nom === 'nord';
  const conseils = [];
  if (/nord/.test(nom)) conseils.push('Face peu ensoleillée : humidité, mousses et gel plus longs. Pierre non gélive (essai gel-dégel NF EN 1367-1) et bon drainage.', 'Végétalisation : plantes d’ombre (lierre, fougères, mousses).');
  if (/sud/.test(nom)) conseils.push('Face très ensoleillée : la pierre chauffe, évite le revêtement PVC sombre ; végétalisation avec des plantes de rocaille sèches.', 'Bonne face pour un muret de jardin ou une banquette.');
  if (/est|ouest/.test(nom) && !/nord|sud/.test(nom)) conseils.push('Exposition intermédiaire : soleil une moitié de journée.');
  if (alt > 500) conseils.push(`Altitude ${f0(alt)} m : hiver rigoureux, fondation hors gel et pierre non gélive indispensables.`);
  if (v.risques && (v.risques.items || []).some(i => /inond/i.test(i.nom) && i.present)) conseils.push('Zone inondable : grillage Galfan + PVC conseillé, et vérifier la vitesse de l’eau pour les matelas.');
  return `<div class="grid g2"><div class="card"><h3>Face vue tournée vers le ${nom}</h3>
    <svg viewBox="-110 -110 220 220" role="img" aria-label="Boussole : face du mur vers le ${nom}" style="width:240px;display:block;margin:auto"><circle r="100" fill="var(--card2)" stroke="var(--line)"/>${ROSE.map((n, i) => `<text x="${Math.sin(i * 45 * RADV) * 86}" y="${-Math.cos(i * 45 * RADV) * 86 + 4}" font-size="11" text-anchor="middle" fill="currentColor">${['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][i]}</text>`).join('')}<line x1="${-Math.cos(az * RADV) * 60}" y1="${-Math.sin(az * RADV) * 60}" x2="${Math.cos(az * RADV) * 60}" y2="${Math.sin(az * RADV) * 60}" stroke="#8D877C" stroke-width="14"/><line x1="0" y1="0" x2="${Math.sin(az * RADV) * 70}" y2="${-Math.cos(az * RADV) * 70}" stroke="#FF5F1F" stroke-width="4" marker-end=""/><circle cx="${Math.sin(az * RADV) * 70}" cy="${-Math.cos(az * RADV) * 70}" r="6" fill="#FF5F1F"/></svg>
    <p class="small muted" style="text-align:center">Azimut de la face : ${f0(az)}°. Trait gris : le mur ; flèche : le côté vu.</p>
    ${fld('Côté vu du mur par rapport au tracé', 'c.visite.cote', v.cote, { t: 'str', options: [['auto', 'Automatique (d’après les photos)'], ['gauche', 'À gauche du tracé'], ['droite', 'À droite du tracé']] })}</div>
  <div class="card"><h3>Ensoleillement de la face <small>soleil direct, ciel dégagé</small></h3>
    <div class="kpis"><div class="kpi"><b>${fm(hiv, 1)} h</b><span>au solstice d’hiver</span></div><div class="kpi"><b>${fm(eq, 1)} h</b><span>à l’équinoxe</span></div><div class="kpi"><b>${fm(ete, 1)} h</b><span>au solstice d’été</span></div></div>
    <p class="small">${froid ? '<span class="tag ko">face froide</span>' : '<span class="tag ok">face tempérée</span>'} · latitude ${fm(ctr.lat, 3)}° · altitude ${f0(alt)} m</p>
    <h3 style="margin-top:12px">Conseils</h3><ul class="small">${conseils.map(x => `<li>${esc(x)}</li>`).join('') || '<li>Pas de contrainte particulière.</li>'}</ul></div></div>`;
}

/* 5. Analyse IA */
const SCHEMA_IA = `{"sol":{"type":"argile|limon|sable|grave|roche|remblai","confiance":"faible|moyenne|forte","indices":"..."},"humidite":"sec|humide|venues d'eau|eau courante","vegetation":"...","arbres_a_abattre":0,"stabilite":{"etat":"stable|signes d'instabilité|instable","indices":"..."},"acces_engins":"facile|moyen|difficile","acces_detail":"...","reseaux_visibles":"...","hauteur_estimee_m":0,"longueur_estimee_m":0,"pente_estimee_deg":0,"cours_eau":false,"ouvrage_conseille":{"type":"soutenement|berge|revetement|cloture|seuil|renforce","famille":"dt|es|reno","justification":"..."},"contraintes":["..."],"points_vigilance":["..."]}`;
function vIA(c, v) {
  const a = v.analyse;
  return `<div class="split"><div class="grow"><div class="card"><h3>Analyse des photos</h3><p class="small">L’IA regarde jusqu’à 6 photos « avant travaux » et les données du terrain, puis estime le sol, l’eau, la végétation, la stabilité apparente, l’accès et l’ouvrage adapté.</p>
    <div class="row"><button class="btn p" data-a="vAnalyse" ${v.photos.length ? '' : 'disabled'}>Analyser avec ${MODE === 'page' ? 'Claude' : 'Gemini'}</button><button class="btn ghost" data-a="vRegles">Conseiller hors ligne</button></div><div id="vIAwait" class="small muted" style="margin-top:8px"></div></div>
  ${a ? `<div class="card"><h3>${a.source === 'regles' ? 'Conseiller hors ligne' : 'Résultat'} <span class="est">${a.source === 'regles' ? 'règles de l’art' : 'Estimation IA'}</span> <small>${new Date(a.date).toLocaleString('fr-FR')}</small></h3>${analyseHtml(a.r)}</div>` : ''}</div>
  <aside class="side"><div class="card"><h3>Corriger les estimations</h3><p class="small muted">Ce que tu vois sur place prime : corrige avant la proposition.</p>
    ${fld('Type de sol', 'c.visite.manuel.sol', v.manuel.sol || (a && a.r.sol && a.r.sol.type) || '', { t: 'str', options: [['', '—']].concat(Object.entries(G.SOLS).map(([k, s]) => [k, s.nom])) })}
    ${fld('Eau', 'c.visite.manuel.eau', v.manuel.eau || (a && a.r.humidite) || '', { t: 'str', options: [['', '—'], ['sec', 'Sec'], ['humide', 'Humide'], ['venues d\'eau', 'Venues d’eau'], ['eau courante', 'Cours d’eau']] })}
    ${fld('Accès des engins', 'c.visite.manuel.acces', v.manuel.acces || (a && a.r.acces_engins) || '', { t: 'str', options: [['', '—'], ['facile', 'Facile'], ['moyen', 'Moyen'], ['difficile', 'Difficile']] })}
    ${fld('Arbres à abattre', 'c.visite.manuel.arbres', v.manuel.arbres != null ? v.manuel.arbres : (a ? a.r.arbres_a_abattre || 0 : 0))}
    ${fld('Réseaux à proximité', 'c.visite.manuel.reseaux', !!v.manuel.reseaux, { t: 'bool' })}</div></aside></div>`;
}
function analyseHtml(r) {
  if (!r) return '';
  const L = (k, val) => val == null || val === '' ? '' : `<tr><td class="muted">${k}</td><td>${esc(typeof val === 'object' ? Object.values(val).filter(Boolean).join(' — ') : val)}</td></tr>`;
  return `<table><tbody>${L('Sol', r.sol)}${L('Eau', r.humidite)}${L('Végétation', r.vegetation)}${L('Arbres à abattre', r.arbres_a_abattre)}${L('Stabilité apparente', r.stabilite)}${L('Accès engins', [r.acces_engins, r.acces_detail].filter(Boolean).join(' — '))}${L('Réseaux visibles', r.reseaux_visibles)}${L('Hauteur estimée', r.hauteur_estimee_m ? fm(r.hauteur_estimee_m, 1) + ' m' : '')}${L('Longueur estimée', r.longueur_estimee_m ? fm(r.longueur_estimee_m, 1) + ' m' : '')}${L('Pente estimée', r.pente_estimee_deg ? fm(r.pente_estimee_deg, 0) + '°' : '')}${L('Ouvrage conseillé', r.ouvrage_conseille ? `${(G.TYPES[r.ouvrage_conseille.type] || {}).nom || r.ouvrage_conseille.type} — ${r.ouvrage_conseille.justification || ''}` : '')}</tbody></table>
  ${(r.contraintes || []).length ? `<h3 style="margin-top:12px">Contraintes</h3><ul class="small">${r.contraintes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${(r.points_vigilance || []).length ? `<h3>Points de vigilance</h3><ul class="small">${r.points_vigilance.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`;
}
function contexteVisite(c, v) {
  const ctr = centre(v), t = v.terrain;
  return JSON.stringify({ chantier: c.nom, adresse: c.adresse, gps: ctr, altitude_m: t && t.alt, longueur_trace_m: v.trace.length >= 2 ? Math.round(traceLong(v) * 10) / 10 : null, denivele_le_long_du_mur_m: t && t.denivele, pente_talus_deg: t ? t.talusPente : (+v.manuel.pente || null), hauteur_talus_m: t ? t.talusH : (+v.manuel.hauteur || null), face_vers: faceAzimut(v) != null ? roseNom(faceAzimut(v)) : null, risques: v.risques && v.risques.items ? v.risques.items.filter(i => i.present).map(i => i.nom + ' : ' + i.txt) : null, geologie: v.geol && v.geol.txt.slice(0, 400), notes_photos: v.photos.map((p, i) => 'P' + (i + 1) + ' : ' + (p.note || '')).filter(x => x.length > 6) });
}
function reglesVisite(v) {
  const t = v.terrain, m = v.manuel, H = +m.hauteur || (t && t.talusH) || 0, pente = +m.pente || (t && t.talusPente) || 0;
  const eau = /eau courante/.test(m.eau || '') || v.photos.some(p => /rivi|ruisseau|berge|cours d/i.test(p.note || ''));
  const type = eau ? 'berge' : H < 0.8 && pente < 10 ? 'cloture' : pente > 0 && H < 0.6 ? 'revetement' : 'soutenement';
  return { sol: { type: m.sol || (v.geol && /argil/i.test(v.geol.txt) ? 'argile' : 'limon'), confiance: 'faible', indices: 'déduit des données saisies et de la géologie' }, humidite: m.eau || (eau ? 'eau courante' : 'sec'), arbres_a_abattre: +m.arbres || 0, stabilite: { etat: pente > 35 ? "signes d'instabilité" : 'stable', indices: pente ? `pente de ${f0(pente)}°` : 'pente inconnue' }, acces_engins: m.acces || 'moyen', hauteur_estimee_m: H, pente_estimee_deg: pente, longueur_estimee_m: v.trace.length >= 2 ? traceLong(v) : +m.longueur || 0, cours_eau: eau,
    ouvrage_conseille: { type, famille: type === 'cloture' ? 'es' : 'dt', justification: eau ? 'présence d’eau : pied de mur et matelas anti-affouillement' : type === 'soutenement' ? 'talus à retenir : mur poids en gabions souples, tolérants aux tassements' : 'faible hauteur' },
    contraintes: [], points_vigilance: ['Faire confirmer la nature du sol (sondage ou étude G2).', 'Déclarer les travaux (DT-DICT) avant de terrasser.'].concat(pente > 33 ? ['Talus raide : terrasser par passes courtes, risque d’éboulement.'] : []) };
}

/* 6. Proposition */
function vProp(c, v) {
  const a = v.analyse ? v.analyse.r : reglesVisite(v), m = v.manuel, t = v.terrain;
  const o = c.ouvrages.find(x => x.id === (v.proposition || {}).ouvrageId); if (o) S.cur.ou = o.id;
  const H = +m.hauteur || (t && t.talusH) || a.hauteur_estimee_m || 0, L = v.trace.length >= 2 ? traceLong(v) : (+m.longueur || a.longueur_estimee_m || 0);
  const solK = m.sol || (a.sol && a.sol.type) || 'limon', sol = G.SOLS[solK] || G.SOLS.limon;
  return `<div class="grid g2"><div class="card"><h3>Ce que le logiciel va créer</h3><table><tbody>
    <tr><td class="muted">Ouvrage</td><td><b>${esc((G.TYPES[(a.ouvrage_conseille || {}).type] || G.TYPES.soutenement).nom)}</b></td></tr>
    <tr><td class="muted">Gabions</td><td>${esc(S.catalogue.familles[(a.ouvrage_conseille || {}).famille || 'dt'].nom)}</td></tr>
    <tr><td class="muted">Longueur</td><td>${L ? fm(L, 1) + ' m' : '<span class="tag ko">inconnue</span> — trace le mur ou saisis-la'}${v.trace.length >= 2 ? ' (tracé GPS, ' + (v.trace.length - 1) + ' tronçon(s))' : ''}</td></tr>
    <tr><td class="muted">Hauteur</td><td>${H ? fm(H, 2) + ' m' : '<span class="tag ko">inconnue</span> — mesure-la ou calcule le profil'}${t && t.profil && t.denivele > 0.4 ? ' · profil variable IGN' : ''}</td></tr>
    <tr><td class="muted">Sol (calcul)</td><td>${esc(sol.nom)} : γ ${sol.gamma} kN/m³, φ ${sol.phi}°, c ${sol.c} kPa <span class="est">estimation</span></td></tr>
    <tr><td class="muted">Talus derrière</td><td>${t || m.pente ? fm(Math.min(+m.pente || (t && t.talusPente) || 0, sol.phi - 2), 0) + '°' : 'horizontal'}</td></tr>
    <tr><td class="muted">Séisme</td><td>${+m.zone ? 'zone ' + m.zone + ' → kh = ' + G.KH_ZONE[+m.zone] : 'non pris en compte'}</td></tr>
    <tr><td class="muted">Drainage</td><td>${sol.drain || /eau/.test(a.humidite || '') ? 'drain + géotextile (sol peu drainant ou humide)' : 'géotextile'}</td></tr></tbody></table>
    <div class="row" style="margin-top:12px"><button class="btn p" data-a="vProposer" ${L && H ? '' : 'disabled'}>${o ? 'Recréer l’ouvrage proposé' : 'Créer l’ouvrage proposé'}</button>${o ? `<button class="btn" data-a="openOu" data-x="${c.id}|${o.id}">Ouvrir « ${esc(o.nom)} »</button>` : ''}</div>
    <p class="small muted">L’ouvrage arrive dans les onglets habituels (calepinage, stabilité, devis) : tu corriges ce que tu veux.</p></div>
  <div class="card"><h3>Aléas à chiffrer <small>plus-values du devis</small></h3>${aleasForm(o, a)}</div></div>`;
}
function aleasDefaut(a, m) {
  return { roche: { on: (m.sol || (a.sol || {}).type) === 'roche', pu: 35 }, nappe: { on: /venues|courante/.test(m.eau || a.humidite || ''), jours: 3, pu: 180 }, arbres: { on: (+m.arbres || a.arbres_a_abattre || 0) > 0, n: +m.arbres || a.arbres_a_abattre || 1, pu: 350 }, acces: { on: (m.acces || a.acces_engins) === 'difficile', pct: 15 }, evac: { on: true, pu: 28 }, reseaux: { on: !!m.reseaux, pu: 450 }, imprevus: { on: true, pct: 5 } };
}
function aleasForm(o, a) {
  if (!o) return '<p class="small muted">Crée d’abord l’ouvrage proposé.</p>';
  const al = o.aleas || {}; const k = (id, l, extra) => `<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)">${fld(l, `o.aleas.${id}.on`, al[id] && al[id].on, { t: 'bool' })}<span style="margin-left:auto" class="row">${extra}</span></div>`;
  const inp = (path, val, u) => `<label class="small muted row" style="gap:4px"><input type="number" step="any" data-b="${path}" data-t="num" value="${val ?? ''}" style="width:86px;min-height:34px">${u}</label>`;
  return `<div data-ouvrage="${o.id}">${k('roche', 'Terrain rocheux (BRH)', inp('o.aleas.roche.pu', (al.roche || {}).pu, '€/m³'))}${k('nappe', 'Pompage / rabattement de nappe', inp('o.aleas.nappe.jours', (al.nappe || {}).jours, 'j') + inp('o.aleas.nappe.pu', (al.nappe || {}).pu, '€/j'))}${k('arbres', 'Abattage, dessouchage', inp('o.aleas.arbres.n', (al.arbres || {}).n, 'u') + inp('o.aleas.arbres.pu', (al.arbres || {}).pu, '€/u'))}${k('acces', 'Accès difficile', inp('o.aleas.acces.pct', (al.acces || {}).pct, '%'))}${k('evac', 'Évacuation des déblais', inp('o.aleas.evac.pu', (al.evac || {}).pu, '€/m³'))}${k('reseaux', 'Réseaux (DT-DICT, sondages)', inp('o.aleas.reseaux.pu', (al.reseaux || {}).pu, '€'))}${k('imprevus', 'Provision pour imprévus', inp('o.aleas.imprevus.pct', (al.imprevus || {}).pct, '%'))}</div>`;
}
function proposer(c, v) {
  const a = v.analyse ? v.analyse.r : reglesVisite(v), m = v.manuel, t = v.terrain;
  const type = (a.ouvrage_conseille || {}).type && G.TYPES[a.ouvrage_conseille.type] ? a.ouvrage_conseille.type : 'soutenement';
  const o = G.newOuvrage(type, S.catalogue);
  const fam = (a.ouvrage_conseille || {}).famille; if (fam && S.catalogue.familles[fam] && type !== 'revetement') { o.famille = fam; const p = S.catalogue.produits.find(p => p.famille === fam); if (p) o.produitId = p.id; o.liaison = fam === 'es' ? 'spirales' : 'agrafes'; }
  const H = +m.hauteur || (t && t.talusH) || a.hauteur_estimee_m || 1;
  o.nom = G.TYPES[type].nom.split(' (')[0] + ' — avant-projet';
  if (v.trace.length >= 2) { const segs = []; let prev = null; for (let i = 1; i < v.trace.length; i++) { const b = cap(v.trace[i - 1], v.trace[i]); let turn = prev == null ? 0 : b - prev; while (turn > 180) turn -= 360; while (turn < -180) turn += 360; segs.push({ l: Math.round(distM(v.trace[i - 1], v.trace[i]) * 100), angle: Math.round(turn) }); prev = b; } o.segments = segs; }
  else o.segments = [{ l: Math.round((+m.longueur || a.longueur_estimee_m || 10) * 100), angle: 0 }];
  if (type !== 'revetement') { o.H = Math.max(50, Math.round(H * 2) * 50); o.section = G.sectionAuto(o, S.catalogue); }
  else { o.reno.rampant = Math.round(H / Math.max(0.2, Math.sin(((+m.pente || (t && t.talusPente) || 30)) * RADV)) * 100); }
  if (t && t.profil && t.profil.length > 2 && type !== 'revetement' && t.denivele > 0.4) {
    const L = G.totalLength(o), dmax = t.profil[t.profil.length - 1].d, zmin = Math.min(...t.profil.map(p => p.z));
    o.modeHauteur = 'profil'; o.rangH = S.catalogue.familles[o.famille].hauteurs.includes(100) ? 100 : o.section[0].h;
    o.profil = t.profil.filter((p, i) => i % Math.max(1, Math.floor(t.profil.length / 12)) === 0 || i === t.profil.length - 1).map(p => ({ x: Math.round(p.d / dmax * L), terrain: Math.round((p.z - zmin) * 100), tete: Math.round((p.z - zmin) * 100 + o.H) }));
  }
  const sol = G.SOLS[m.sol || (a.sol || {}).type] || G.SOLS.limon;
  Object.assign(o.sol, { gamma: sol.gamma, phi: sol.phi, c: 0, gammaF: sol.gamma, phiF: sol.phi, cF: sol.c, i: Math.round(Math.min(+m.pente || (t && t.talusPente) || 0, sol.phi - 2)), kh: G.KH_ZONE[+m.zone] || 0, methode: S.reglages.calcul.methode });
  if (sol.drain || /eau/.test(a.humidite || '')) { o.drain = true; o.geoArriere = true; }
  if (/courante/.test(a.humidite || '')) { o.reno.actif = true; o.produitId = (S.catalogue.produits.find(p => /PVC/.test(p.nom) && p.famille === o.famille) || { id: o.produitId }).id; }
  if (m.argiles === 'fort') o.fondation = { type: 'grave', ep: 30, debord: 30 };
  o.aleas = aleasDefaut(a, m); o.aleas.evac.m3 = 0;
  o.harpage = S.reglages.calcul.harpage && type !== 'cloture'; o.prix.marge = +S.reglages.tarifs.marge; o.prix.tva = +S.reglages.tarifs.tva;
  o.hypotheses = [`Longueur ${fm(G.totalLength(o) / 100, 1)} m ${v.trace.length >= 2 ? '(tracé GPS sur orthophoto)' : '(mesure / estimation)'}`, `Hauteur ${fm(o.H / 100, 2)} m ${+m.hauteur ? '(mesurée)' : t ? '(MNT IGN)' : '(estimation IA)'}`, `Sol supposé : ${sol.nom} (γ ${sol.gamma}, φ ${sol.phi}°) — à confirmer par étude G2`, `Pente du talus ${o.sol.i}°, surcharge ${o.sol.q} kPa`].concat(+m.zone ? [`Zone sismique ${m.zone}`] : []).concat(m.argiles ? [`Argiles : aléa ${m.argiles}`] : []);
  o.visite = true; o.maj = Date.now();
  const old = c.ouvrages.findIndex(x => x.id === (v.proposition || {}).ouvrageId); if (old >= 0) c.ouvrages.splice(old, 1, Object.assign(o, { id: c.ouvrages[old].id })); else c.ouvrages.push(o);
  v.proposition = { ouvrageId: o.id, date: Date.now() }; S.cur.ou = o.id;
  return o;
}

/* 7. Avant-projet : photomontage */
function vMontage(c, v) {
  const o = c.ouvrages.find(x => x.id === (v.proposition || {}).ouvrageId);
  if (!o) return '<div class="card"><p>Crée d’abord l’ouvrage proposé (onglet 6).</p></div>';
  const mt = v.montage || {}; const p = v.photos.find(x => x.id === mt.photo) || v.photos.find(x => x.phase !== 'apres');
  if (!p) return '<div class="card"><p>Il faut une photo « avant travaux ».</p></div>';
  const res = mt.img ? imgGet(mt.img) : '';
  return `<div class="row" style="overflow-x:auto;flex-wrap:nowrap">${v.photos.filter(x => x.phase !== 'apres').map((x, i) => `<button data-a="vMtPhoto" data-x="${x.id}" style="border:3px solid ${x.id === p.id ? 'var(--acc)' : 'transparent'};padding:0;border-radius:8px;cursor:pointer;flex:none" aria-label="Photo ${i + 1}"><img src="${esc(imgGet(x.img))}" alt="" style="width:110px;height:74px;object-fit:cover;border-radius:6px;display:block"></button>`).join('')}</div>
  <div class="split"><div class="grow">
  ${res && !mt.edit ? `<div class="draw"><div class="drawbar"><b>Avant / après</b><span class="small muted">glisse le curseur</span><button class="btn sm ghost" data-a="vMtEdit">Recaler le mur</button></div><div style="position:relative" id="avap"><img src="${esc(imgGet(p.img))}" alt="Photo avant travaux" style="width:100%;display:block"><div id="apres" style="position:absolute;inset:0;clip-path:inset(0 0 0 50%)"><img src="${esc(res)}" alt="Photomontage après travaux" style="width:100%;display:block"></div></div><input type="range" min="0" max="100" value="50" id="avapR" aria-label="Avant / après" style="width:100%;min-height:30px"></div>
    ${mt.rendu ? `<div class="draw" style="margin-top:14px"><div class="drawbar"><b>Rendu réaliste</b><span class="est">Image IA — illustration, pas à l’échelle</span></div><img src="${esc(imgGet(mt.rendu))}" alt="Rendu réaliste par IA" style="width:100%;display:block"></div>` : ''}`
  : `<div class="draw"><div class="drawbar"><b>Caler le mur sur la photo</b><span class="small muted">Clique 4 points dans l’ordre : bas gauche, bas droit, haut droit, haut gauche du futur mur (${VPTS.length}/4)</span>${VPTS.length ? '<button class="btn sm ghost" data-a="vMtReset">Recommencer</button>' : ''}</div><div class="trace" id="mtbox"><img src="${esc(imgGet(p.img))}" alt="Photo du site" id="mtimg" draggable="false"><svg id="mtsvg"></svg></div></div>`}
  </div><aside class="side"><div class="card"><h3>Photomontage</h3><p class="small">Le mur calepiné de « ${esc(o.nom)} » (${fm(G.totalLength(o) / 100, 1)} m × ${fm(calc(o).Q.Hmax, 2)} m) est projeté en perspective dans le cadre que tu as cliqué. C’est fidèle aux dimensions si le cadre correspond au futur mur.</p>
  <div class="row">${res ? `<button class="btn" data-a="vMtPNG">Enregistrer l’image</button>` : ''}${MODE !== 'page' && res ? '<button class="btn p" data-a="vRendu">Rendu réaliste (IA)</button>' : ''}</div><div id="vRwait" class="small muted" style="margin-top:6px"></div>
  ${MODE !== 'page' ? `<p class="small muted">Rendu IA : modèle « ${esc(S.reglages.modeleImage || 'gemini-2.5-flash-image')} » (Réglages › IA). Selon ton compte Gemini gratuit, il peut être limité.</p>` : ''}</div></aside></div>`;
}
function setupMontage() {
  const r = $('#avapR'); if (r) r.oninput = () => { $('#apres').style.clipPath = `inset(0 0 0 ${r.value}%)`; };
  const img = $('#mtimg'), sv = $('#mtsvg'); if (!img) return;
  const draw = () => { sv.setAttribute('viewBox', `0 0 ${img.naturalWidth} ${img.naturalHeight}`); const rr = Math.max(5, img.naturalWidth / 140); sv.innerHTML = (VPTS.length > 1 ? `<polygon points="${VPTS.map(q => q.join(',')).join(' ')}" fill="rgba(255,95,31,.25)" stroke="#FF5F1F" stroke-width="${rr / 2}"/>` : '') + VPTS.map((q, i) => `<circle cx="${q[0]}" cy="${q[1]}" r="${rr}" fill="#FF5F1F"/><text x="${q[0] + rr * 1.5}" y="${q[1] - rr}" font-size="${rr * 3}" fill="#fff" stroke="#000" stroke-width="${rr / 3}" paint-order="stroke">${['bas G', 'bas D', 'haut D', 'haut G'][i]}</text>`).join(''); };
  if (img.complete) draw(); else img.onload = draw;
  $('#mtbox').onclick = async ev => { const rc = img.getBoundingClientRect(); VPTS.push([(ev.clientX - rc.left) * img.naturalWidth / rc.width, (ev.clientY - rc.top) * img.naturalHeight / rc.height]); draw(); if (VPTS.length === 4) { const quad = VPTS; VPTS = []; await faireMontage(quad); } };
}
function homographie(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) { const [x, y] = src[i], [u, w] = dst[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u); A.push([0, 0, 0, x, y, 1, -w * x, -w * y]); b.push(w); }
  for (let i = 0; i < 8; i++) { let m = i; for (let k = i + 1; k < 8; k++) if (Math.abs(A[k][i]) > Math.abs(A[m][i])) m = k; [A[i], A[m]] = [A[m], A[i]]; [b[i], b[m]] = [b[m], b[i]]; for (let k = i + 1; k < 8; k++) { const f = A[k][i] / A[i][i]; for (let j = i; j < 8; j++) A[k][j] -= f * A[i][j]; b[k] -= f * b[i]; } }
  const h = new Array(8); for (let i = 7; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < 8; j++) s -= A[i][j] * h[j]; h[i] = s / A[i][i]; }
  return (x, y) => { const d = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / d, (h[3] * x + h[4] * y + h[5]) / d]; };
}
function canvasMur(o) {
  const R = calc(o), cs = R.cal.cages.filter(c => c.si === 0); const L = G.totalLength(o);
  const zmin = Math.min(0, ...cs.map(c => c.z)), zmax = Math.max(...cs.map(c => c.z + c.h)); const k = Math.min(3, 3000 / L);
  const cv = document.createElement('canvas'); cv.width = Math.round(L * k); cv.height = Math.round((zmax - zmin) * k); const g = cv.getContext('2d');
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  cs.forEach(c => { const x = c.x * k, y = (zmax - c.z - c.h) * k, w = c.l * k, h = c.h * k;
    g.fillStyle = '#8E877B'; g.fillRect(x, y, w, h);
    const n = Math.max(6, Math.round(w * h / (14 * k) / (14 * k) * 1.6));
    for (let i = 0; i < n; i++) { const cx = x + rnd() * w, cy = y + rnd() * h, rr = (6 + rnd() * 7) * k; const t = 150 + Math.round(rnd() * 70); g.fillStyle = `rgb(${t},${t - 8},${t - 22})`; g.beginPath(); for (let a = 0; a < 6; a++) { const an = a / 6 * Math.PI * 2 + rnd() * .5, ra = rr * (0.7 + rnd() * 0.4); g.lineTo(cx + Math.cos(an) * ra, cy + Math.sin(an) * ra * 0.8); } g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = k * 0.6; g.stroke(); }
    g.strokeStyle = 'rgba(210,215,215,.85)'; g.lineWidth = Math.max(1, k * 0.5); const mail = 9 * k; for (let gx = x; gx <= x + w; gx += mail) { g.beginPath(); g.moveTo(gx, y); g.lineTo(gx, y + h); g.stroke(); } for (let gy = y; gy <= y + h; gy += mail) { g.beginPath(); g.moveTo(x, gy); g.lineTo(x + w, gy); g.stroke(); }
    g.strokeStyle = 'rgba(40,40,40,.9)'; g.lineWidth = Math.max(1.5, k * 1.2); g.strokeRect(x, y, w, h); });
  return cv;
}
async function faireMontage(quad) {
  const c = CH(), v = VIS(), o = c.ouvrages.find(x => x.id === v.proposition.ouvrageId);
  const mt = v.montage = v.montage || {}; const p = v.photos.find(x => x.id === mt.photo) || v.photos.find(x => x.phase !== 'apres'); mt.photo = p.id; mt.quad = quad;
  const photo = await new Promise(res => { const im = new Image(); im.onload = () => res(im); im.src = imgGet(p.img); });
  const out = document.createElement('canvas'); out.width = photo.naturalWidth; out.height = photo.naturalHeight; const g = out.getContext('2d'); g.drawImage(photo, 0, 0);
  const mur = canvasMur(o), W = mur.width, H = mur.height;
  const Hm = homographie([[0, H], [W, H], [W, 0], [0, 0]], quad);
  const nx = 24, ny = 10;
  // ombre portée au pied
  g.save(); g.beginPath(); const [a, b] = [quad[0], quad[1]]; g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(b[0], b[1] + (b[1] - quad[2][1]) * 0.06); g.lineTo(a[0], a[1] + (a[1] - quad[3][1]) * 0.06); g.closePath(); g.fillStyle = 'rgba(0,0,0,.28)'; g.fill(); g.restore();
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const s = [[i * W / nx, j * H / ny], [(i + 1) * W / nx, j * H / ny], [(i + 1) * W / nx, (j + 1) * H / ny], [i * W / nx, (j + 1) * H / ny]]; const d = s.map(q => Hm(q[0], q[1]));
    [[0, 1, 2], [0, 2, 3]].forEach(([p0, p1, p2]) => tri(g, mur, s[p0], s[p1], s[p2], d[p0], d[p1], d[p2]));
  }
  mt.img = imgPut(out.toDataURL('image/jpeg', 0.88)); mt.edit = false; mt.rendu = null; save(); render(); toast('Photomontage prêt');
}
function tri(g, img, s0, s1, s2, d0, d1, d2) {
  const cx = (d0[0] + d1[0] + d2[0]) / 3, cy = (d0[1] + d1[1] + d2[1]) / 3; const ex = p => [p[0] + (p[0] - cx) * 0.02, p[1] + (p[1] - cy) * 0.02];
  const e0 = ex(d0), e1 = ex(d1), e2 = ex(d2);
  g.save(); g.beginPath(); g.moveTo(e0[0], e0[1]); g.lineTo(e1[0], e1[1]); g.lineTo(e2[0], e2[1]); g.closePath(); g.clip();
  const den = (s1[0] - s0[0]) * (s2[1] - s0[1]) - (s2[0] - s0[0]) * (s1[1] - s0[1]); if (!den) { g.restore(); return; }
  const a = ((d1[0] - d0[0]) * (s2[1] - s0[1]) - (d2[0] - d0[0]) * (s1[1] - s0[1])) / den, b = ((d1[1] - d0[1]) * (s2[1] - s0[1]) - (d2[1] - d0[1]) * (s1[1] - s0[1])) / den;
  const c2 = ((d2[0] - d0[0]) * (s1[0] - s0[0]) - (d1[0] - d0[0]) * (s2[0] - s0[0])) / den, d = ((d2[1] - d0[1]) * (s1[0] - s0[0]) - (d1[1] - d0[1]) * (s2[0] - s0[0])) / den;
  g.transform(a, b, c2, d, d0[0] - a * s0[0] - c2 * s0[1], d0[1] - b * s0[0] - d * s0[1]); g.drawImage(img, 0, 0); g.restore();
}
async function renduIA() {
  const v = VIS(), mt = v.montage; const w = $('#vRwait'); if (w) w.textContent = 'Rendu en cours (30 s à 1 min)…';
  try {
    const key = S.reglages.gemini; if (!key) throw new Error('clé Gemini absente (Réglages › IA)');
    const b64 = imgGet(mt.img).split(',')[1];
    const body = { contents: [{ parts: [{ text: 'Rends cette photo de chantier réaliste : le mur en gabions (cages grillagées remplies de pierres) est déjà dessiné à sa place et à sa taille. Garde exactement le cadrage, le mur, ses dimensions et le paysage ; améliore seulement l’éclairage, les ombres et la texture des pierres et du grillage pour un rendu photographique crédible. Ne rajoute rien d’autre.' }, { inline_data: { mime_type: 'image/jpeg', data: b64 } }] }], generationConfig: { responseModalities: ['IMAGE', 'TEXT'] } };
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(S.reglages.modeleImage || 'gemini-2.5-flash-image')}:generateContent?key=${encodeURIComponent(key)}`;
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json();
    if (!r.ok) throw new Error((j.error && j.error.message) || r.status);
    const part = ((j.candidates || [])[0] || { content: { parts: [] } }).content.parts.find(x => x.inlineData || x.inline_data);
    if (!part) throw new Error('aucune image renvoyée');
    const d = part.inlineData || part.inline_data; mt.rendu = imgPut(`data:${d.mimeType || d.mime_type || 'image/png'};base64,${d.data}`); save(); render(); toast('Rendu réaliste prêt');
  } catch (e) { if (w) w.textContent = 'Rendu impossible : ' + e.message; }
}

/* 8. Devis et étude */
function vEtude(c, v) {
  const o = c.ouvrages.find(x => x.id === (v.proposition || {}).ouvrageId); if (o) S.cur.ou = o.id;
  if (!o) return '<div class="card"><p>Crée d’abord l’ouvrage proposé (onglet 6).</p></div>';
  const R = calc(o), P = R.prix;
  return `<div class="kpis"><div class="kpi acc"><b>${fe(P.ht)}</b><span>total HT de l’avant-projet</span></div><div class="kpi"><b>${fe(P.ttc)}</b><span>TTC</span></div><div class="kpi"><b>${fe(P.lignes.filter(l => l.lot === 'Aléas et plus-values').reduce((s, l) => s + l.total, 0))}</b><span>dont aléas et plus-values</span></div><div class="kpi"><b>${P.jours} j</b><span>durée estimée</span></div></div>
  <div class="split"><div class="grow"><div class="card"><h3>Hypothèses du chiffrage</h3><ul class="small">${(o.hypotheses || []).map(h => `<li>${esc(h)}</li>`).join('')}</ul><p class="small muted">Devis estimatif d’avant-projet : à confirmer après étude de sol (mission G2) et relevé précis.</p></div>
  <div class="card"><h3>Détail</h3><div class="scroll"><table><thead><tr><th>Désignation</th><th class="n">Qté</th><th>U</th><th class="n">PU HT</th><th class="n">Total</th></tr></thead><tbody>${P.lignes.map(l => `<tr><td>${esc(l.des)}</td><td class="n">${fm(l.qte)}</td><td>${esc(l.unite)}</td><td class="n">${fe(l.pu)}</td><td class="n">${fe(l.total)}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="4">Total HT (marge ${o.prix.marge} %)</td><td class="n">${fe(P.ht)}</td></tr></tfoot></table></div></div></div>
  <aside class="side"><div class="card dark"><h3>Étude préliminaire</h3><p class="small" style="color:#B9C7CB">Dossier PDF pour le client : photos, carte, profil, risques, orientation, analyse, photomontage avant / après, hypothèses et devis.</p><button class="btn p" data-a="etudePDF">Créer le PDF</button></div>
  <div class="card"><h3>Aléas</h3>${aleasForm(o)}</div><button class="btn" data-a="openOu" data-x="${c.id}|${o.id}">Ouvrir l’ouvrage complet</button></aside></div>`;
}
async function etudePDF() {
  const c = CH(), v = VIS(), o = c.ouvrages.find(x => x.id === (v.proposition || {}).ouvrageId);
  const B = [], h2 = t => `<h2 style="font-size:17px;margin:14px 0 6px;border-left:4px solid #ff5f1f;padding-left:8px">${esc(t)}</h2>`;
  B.push(`<h1 style="font-size:26px;margin:0 0 4px;font-family:Archivo,Arial">Étude préliminaire</h1><p style="font-size:13px;margin:0">${esc(c.nom)} — ${esc(c.adresse || '')}<br>Visite : ${v.photos[0] && v.photos[0].date ? new Date(v.photos[0].date).toLocaleDateString('fr-FR') : today()} · ${v.photos.length} photo(s)</p>`);
  const ph = v.photos.filter(p => p.phase !== 'apres');
  for (let i = 0; i < ph.length; i += 4) B.push((i ? '' : h2('Photos du site')) + `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${ph.slice(i, i + 4).map(p => `<div><img src="${imgGet(p.img)}" style="width:100%;height:220px;object-fit:cover;border-radius:6px"><div style="font-size:10px">P${v.photos.indexOf(p) + 1} ${esc(p.note || '')}${p.dir != null ? ' · vers le ' + roseNom(p.dir) : ''}</div></div>`).join('')}</div>`);
  if (centre(v)) B.push(h2('Plan de situation') + `<div style="width:420px">${carteSvg(v, false)}</div>`);
  if (v.terrain) B.push(h2('Profil du terrain (IGN)') + profilSvg(v.terrain) + `<p style="font-size:11px">Dénivelé ${fm(v.terrain.denivele, 1)} m · pente du talus ${fm(v.terrain.talusPente, 1)}° · hauteur ${fm(v.terrain.talusH, 1)} m · altitude ${f0(v.terrain.alt)} m</p>`);
  if (v.risques && v.risques.items) B.push(h2('Risques (Géorisques)') + `<ul style="font-size:11px">${v.risques.items.map(i => `<li><b>${esc(i.nom)}</b> : ${esc(i.txt)}</li>`).join('')}</ul>`);
  const az = faceAzimut(v); if (az != null && centre(v)) B.push(h2('Orientation') + `<p style="font-size:12px">Face vue tournée vers le ${roseNom(az)} (${f0(az)}°). Soleil direct : ${fm(soleil(centre(v).lat, 355, az), 1)} h en hiver, ${fm(soleil(centre(v).lat, 172, az), 1)} h en été.</p>`);
  if (v.analyse) B.push(h2(v.analyse.source === 'regles' ? 'Analyse (règles de l’art)' : 'Analyse des photos (estimation IA)') + analyseHtml(v.analyse.r).replace(/<table>/, '<table style="font-size:11px;width:100%">'));
  if (v.montage && v.montage.img) { const p = v.photos.find(x => x.id === v.montage.photo); B.push(h2('Avant-projet : photomontage') + `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div><img src="${imgGet(p.img)}" style="width:100%"><div style="font-size:10px">Avant</div></div><div><img src="${imgGet(v.montage.img)}" style="width:100%"><div style="font-size:10px">Après (photomontage à l’échelle)</div></div></div>`); if (v.montage.rendu) B.push(`<img src="${imgGet(v.montage.rendu)}" style="width:100%;max-height:420px;object-fit:contain"><div style="font-size:10px">Rendu réaliste par IA — illustration non contractuelle</div>`); }
  if (o) { B.push(h2('Hypothèses') + `<ul style="font-size:11px">${(o.hypotheses || []).map(h => `<li>${esc(h)}</li>`).join('')}</ul><p style="font-size:10px">Devis estimatif d’avant-projet, à confirmer après étude géotechnique (mission G2, NF P94-500) et relevé précis.</p>`); B.push(...blocsOuvrage(o, calc(o), { plans: 1, devis: 1 })); }
  await makePDF('Étude préliminaire', o ? await avec3D(B, o, calc(o), 'Vue 3D de l’avant-projet') : B, `${slug(c.nom)}-etude-preliminaire.pdf`);
}

/* ---- actions */
Object.assign(A, {
  visite: () => { S.cur.view = 'visite'; },
  vtab: x => { VTAB = x; VTOOL = null; VPTS = []; },
  vSel: id => { VPH = id; VTAB = 'mesures'; VPTS = []; },
  vDel: id => ask('<p>Supprimer cette photo de la visite ?</p>', () => { snap(); const v = VIS(); v.photos = v.photos.filter(p => p.id !== id); save(); render(); }),
  vTool: x => { VTOOL = VTOOL === x ? null : x; VPTS = []; },
  vDelMes: i => { const p = VIS().photos.find(x => x.id === VPH); snap(); p.mesures.splice(+i, 1); },
  vClearCroquis: () => { const p = VIS().photos.find(x => x.id === VPH); snap(); p.croquis = []; },
  vReprendre: () => { const v = VIS(), p = v.photos.find(x => x.id === VPH); const e = p.echelle, ppm = e && e.m ? Math.hypot(e.p2[0] - e.p1[0], e.p2[1] - e.p1[1]) / e.m : 0; snap();
    (p.mesures || []).forEach(m => { if (m.type === 'pente') v.manuel.pente = Math.round(m.val); else if (ppm && m.type === 'haut') v.manuel.hauteur = Math.round(m.val / ppm * 100) / 100; else if (ppm && m.type === 'long') v.manuel.longueur = Math.round(m.val / ppm * 10) / 10; }); toast('Mesures reprises'); },
  vTraceUndo: () => { snap(); VIS().trace.pop(); },
  vTraceClear: () => { snap(); VIS().trace = []; VIS().terrain = null; },
  vSetLL: () => { const m = ($('#vlatlon').value || '').replace(/,(?=\s*-?\d+\.\d)/, ';').split(/[;\s]+/).map(x => parseFloat(x.replace(',', '.'))).filter(x => !isNaN(x)); if (m.length < 2) return toast('Format : 43.8765, 5.3921'); snap(); const v = VIS(); if (!v.trace.length) v.trace = [{ lat: m[0], lon: m[1] }]; v.traceOk = false; VTOOL = 'trace'; toast('Site placé : clique les points du mur'); },
  vGeocode: async () => { const q = $('#vadr').value.trim(); if (!q) return 'norender'; try { const j = JSON.parse(await httpGet('https://data.geopf.fr/geocodage/search?limit=1&q=' + encodeURIComponent(q))); const f = (j.features || [])[0]; if (!f) throw new Error('adresse introuvable'); snap(); const v = VIS(); CH().adresse = CH().adresse || f.properties.label; v.trace = [{ lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }]; v.traceOk = false; VTOOL = 'trace'; save(); render(); toast('Adresse trouvée : ' + f.properties.label + ' — clique les points du mur'); } catch (e) { toast('Recherche impossible : ' + e.message); } return 'norender'; },
  vProfil: async () => {
    const v = VIS(); toast('Calcul du profil…');
    try {
      const L = traceLong(v), n = Math.min(60, Math.max(8, Math.round(L))); const pts = [];
      let acc = 0; const seg = []; for (let i = 1; i < v.trace.length; i++) { const d = distM(v.trace[i - 1], v.trace[i]); seg.push({ a: v.trace[i - 1], b: v.trace[i], d0: acc, d }); acc += d; }
      for (let k = 0; k <= n; k++) { const d = L * k / n; const sg = seg.find(s => d <= s.d0 + s.d + 1e-6) || seg[seg.length - 1]; const t = sg.d ? (d - sg.d0) / sg.d : 0; pts.push({ d, lat: sg.a.lat + (sg.b.lat - sg.a.lat) * t, lon: sg.a.lon + (sg.b.lon - sg.a.lon) * t }); }
      const az = faceAzimut(v), dos = (az + 180) % 360; const coupes = []; const lg = 15;
      [0.25, 0.5, 0.75].forEach(f => { const base = pts[Math.round(f * n)]; for (let m = 0; m <= lg; m += 3) coupes.push(Object.assign(deplace(base, dos, m), { m, f })); });
      const all = pts.concat(coupes); const zs = [];
      for (let i = 0; i < all.length; i += 50) { const ch = all.slice(i, i + 50); const url = `https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?lon=${ch.map(p => p.lon.toFixed(7)).join('|')}&lat=${ch.map(p => p.lat.toFixed(7)).join('|')}&resource=ign_rge_alti_wld&zonly=true`; const j = JSON.parse(await httpGet(url)); const e = j.elevations || []; e.forEach(x => zs.push(typeof x === 'number' ? x : x.z)); }
      all.forEach((p, i) => p.z = zs[i]);
      const prof = pts.map(p => ({ d: Math.round(p.d * 10) / 10, z: p.z })).filter(p => p.z > -1000);
      const talus = [0.25, 0.5, 0.75].map(f => { const cs = coupes.filter(c => c.f === f && c.z > -1000); if (cs.length < 2) return null; const z0 = cs[0].z, zm = Math.max(...cs.map(c => c.z)); const im = cs.findIndex(c => c.z === zm); const h = zm - z0; const dist = cs[im].m || 1; return { h, pente: Math.atan2(Math.max(0, h), dist) / RADV, dist }; }).filter(Boolean);
      const tH = talus.length ? Math.max(...talus.map(t => t.h)) : 0, tP = talus.length ? Math.max(...talus.map(t => t.pente)) : 0;
      snap(); v.terrain = { profil: prof, denivele: Math.max(...prof.map(p => p.z)) - Math.min(...prof.map(p => p.z)), talusH: Math.max(0, Math.round(tH * 10) / 10), talusPente: Math.round(tP * 10) / 10, talusL: lg, alt: prof.reduce((s, p) => s + p.z, 0) / prof.length, coteNom: roseNom(dos), date: Date.now() };
      if (!+v.manuel.hauteur) v.manuel.hauteur = v.terrain.talusH; if (!+v.manuel.pente) v.manuel.pente = Math.round(v.terrain.talusPente);
      save(); render(); toast('Profil calculé');
    } catch (e) { toast('Profil impossible : ' + e.message); }
    return 'norender';
  },
  vRisques: async () => {
    const v = VIS(), ctr = centre(v), ll = `${ctr.lon.toFixed(5)},${ctr.lat.toFixed(5)}`; toast('Interrogation de Géorisques…');
    const items = []; let err = null;
    try { const j = JSON.parse(await httpGet('https://georisques.gouv.fr/api/v1/resultats_rapport_risque?latlon=' + ll));
      const walk = (o, grp) => { Object.entries(o || {}).forEach(([k, x]) => { if (x && typeof x === 'object' && ('present' in x || 'libelle' in x)) items.push({ nom: x.libelle || k, present: !!x.present, txt: x.present ? (x.libelleStatutCommune || x.libelleStatutAdresse || 'présent') : 'non recensé' }); else if (x && typeof x === 'object' && !Array.isArray(x)) walk(x, k); }); };
      walk(j.risquesNaturels || j);
    } catch (e) { err = e.message; }
    try { const z = JSON.parse(await httpGet('https://georisques.gouv.fr/api/v1/zonage_sismique?latlon=' + ll)); const d = (z.data || [])[0]; if (d) { const zn = parseInt(String(d.code_zone || d.zone_sismicite || '').replace(/\D/g, '')) || 0; items.push({ nom: 'Zone sismique', present: zn >= 2, txt: d.zone_sismicite || ('zone ' + zn) }); if (zn) v.manuel.zone = zn; } } catch (e) { }
    try { const g = JSON.parse(await httpGet('https://georisques.gouv.fr/api/v1/rga?latlon=' + ll)); const t = g.exposition || g.libelle || (g.data && g.data[0] && (g.data[0].exposition || g.data[0].libelle)); if (t) { items.push({ nom: 'Retrait-gonflement des argiles', present: /moyen|fort/i.test(t), txt: t }); v.manuel.argiles = /fort/i.test(t) ? 'fort' : /moyen/i.test(t) ? 'moyen' : 'faible'; } } catch (e) { }
    snap(); v.risques = items.length ? { items, date: Date.now() } : { erreur: err || 'aucune donnée', date: Date.now() }; save(); render(); return 'norender';
  },
  vGeol: async () => {
    const v = VIS(), c = centre(v), d = 0.0005; toast('Interrogation du BRGM…');
    try { const url = `https://geoservices.brgm.fr/geologie?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetFeatureInfo&LAYERS=SCAN_H_GEOL50&QUERY_LAYERS=SCAN_H_GEOL50&STYLES=&INFO_FORMAT=text/plain&CRS=EPSG:4326&BBOX=${c.lat - d},${c.lon - d},${c.lat + d},${c.lon + d}&WIDTH=101&HEIGHT=101&I=50&J=50`;
      const t = (await httpGet(url)).replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
      snap(); v.geol = { txt: t.slice(0, 1500) || 'Pas d’information à cet endroit.', date: Date.now() }; save(); render();
    } catch (e) { toast('Carte géologique indisponible : ' + e.message); }
    return 'norender';
  },
  vAnalyse: async () => {
    const c = CH(), v = VIS(); const w = $('#vIAwait'); if (w) w.textContent = 'Analyse en cours…';
    try {
      const ph = v.photos.filter(p => p.phase !== 'apres').slice(0, 6);
      const blobs = await Promise.all(ph.map(async p => { const r = await fetch(imgGet(p.img)); return await r.blob(); }));
      const prompt = `${SYS}\n\nVisite de site avant travaux pour un ouvrage en gabions. Données terrain (JSON) : ${contexteVisite(c, v)}\n\nAnalyse les ${ph.length} photos jointes (dans l'ordre P1, P2…). Réponds UNIQUEMENT avec un JSON valide, sans texte autour, de la forme : ${SCHEMA_IA}. Les valeurs numériques sont des estimations ; mets 0 si tu ne peux pas estimer.`;
      const txt = await askAI(prompt, blobs);
      const m = txt.match(/\{[\s\S]*\}/); if (!m) throw new Error('réponse illisible');
      const r = JSON.parse(m[0]); snap(); v.analyse = { r, date: Date.now(), source: MODE === 'page' ? 'claude' : 'gemini' }; save(); render();
    } catch (e) { if (w) w.textContent = 'Analyse impossible : ' + e.message + '. Le conseiller hors ligne reste disponible.'; }
    return 'norender';
  },
  vRegles: () => { const v = VIS(); snap(); v.analyse = { r: reglesVisite(v), date: Date.now(), source: 'regles' }; },
  vProposer: () => { const c = CH(), v = VIS(); snap(); const o = proposer(c, v); toast('Ouvrage proposé : ' + o.nom); },
  vMtPhoto: id => { const v = VIS(); v.montage = Object.assign(v.montage || {}, { photo: id, edit: true }); VPTS = []; },
  vMtEdit: () => { VIS().montage.edit = true; VPTS = []; },
  vMtReset: () => { VPTS = []; },
  vMtPNG: () => { const d = imgGet(VIS().montage.img); fetch(d).then(r => r.blob()).then(b => saveBlob(slug(CH().nom) + '-avant-projet.jpg', b)); return 'norender'; },
  vRendu: () => { renduIA(); return 'norender'; },
  etudePDF: async () => { await etudePDF(); return 'norender'; },
  addApres: () => { VTAB = 'photos'; S.cur.view = 'visite'; toast('Importe les photos après travaux, puis choisis « après travaux »'); }
});
/* ---- événements visite */
document.addEventListener('change', async e => {
  const el = e.target;
  if (el.dataset.vph) { const p = VIS().photos.find(x => x.id === el.dataset.vph); if (p) { p[el.dataset.k] = el.value; save(); } return; }
  if (el.dataset.a !== 'visPhotos' || !el.files || !el.files.length) return;
  const files = [...el.files]; el.value = ''; toast('Lecture de ' + files.length + ' photo(s)…'); let ko = 0;
  const v = VIS(); snap();
  for (const f of files) {
    if (/hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name)) { ko++; continue; }
    let ex = null; try { ex = lireExif(await f.arrayBuffer()); } catch (er) { }
    const url = await reduireImage(f, 1600);
    v.photos.push(Object.assign({ id: G.uid(), img: imgPut(url), nom: f.name.replace(/\.[^.]+$/, ''), phase: 'avant', note: '', mesures: [], croquis: [] }, ex || {}, { date: (ex && ex.date) || f.lastModified }));
  }
  save(); render(); toast(files.length - ko + ' photo(s) importée(s)' + (ko ? ` · ${ko} HEIC ignorée(s) : exporte-les en JPEG` : ''));
});
document.addEventListener('click', e => {
  const svg = e.target.closest('#vmap'); if (!svg || VTOOL !== 'trace') return;
  const info = JSON.parse(svg.querySelector('desc').textContent); const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(svg.getScreenCTM().inverse());
  const [lat, lon] = imerc(q.x + info.OX, q.y + info.OY, info.Z); const v = VIS(); snap();
  if (v.trace.length === 1 && !v.traceOk) { v.trace = []; v.traceOk = true; }
  v.trace.push({ lat, lon }); v.terrain = null; save(); render();
});


/* ---------------------------------------------------------------- DÉMARRAGE */
load();
if (!S.cur.ch || !CH()) S.cur.ch = S.chantiers[0].id;
if (!DESK) idbOpen().then(idbAll).then(() => { if (IMG.size) render(); });
if (['modeChantier'].includes(S.cur.view)) S.cur.view = 'accueil';
if (S.reglages.modeChantierAuto && matchMedia('(pointer:coarse)').matches && OU()) S.cur.view = 'modeChantier';
render();
if (DESK && S.reglages.nas.synchro && S.reglages.nas.dossier && window.gabionAPI.lireNas) { const r = window.gabionAPI.lireNas(S.reglages.nas.dossier); if (r && r.json && r.date > (S.savedAt || 0) + 60000) ask(`<p>Le NAS contient une sauvegarde plus récente (${new Date(r.date).toLocaleString('fr-FR')}), sans doute faite sur l’autre ordinateur. La charger ?</p>`, () => { S = unbundle(JSON.parse(r.json)); load2(); save(); render(); toast('Sauvegarde du NAS chargée'); }); }
save();
if (S.reglages.majAuto) setTimeout(() => checkUpdate(false), 3000);
window.__gabion = { S: () => S, render, A, calc, OU };

/* ================================================================ 2.2 — géotechnique */
/* Gabion Calepin Pro 2.2 — interface géotechnique « comme un bureau d'études »
   Onglet Stabilité refondu, optimisation de la section, note de calcul PDF, dossier BE (DXF + Excel).
   Chargé après app.js : remplace tabStab et complète svgCoupe, viewNormes et les actions. */

/* ---------------------------------------------------------------- mémoire des calculs (listes, accueil) */
(function () {
  const brut = G.stabilite, memo = new Map();
  G.stabilite = (o, c, r) => {
    const p = G.produit(c, o.produitId) || {};
    const k = JSON.stringify([o.type, o.mur, o.section, o.sol, o.fruit, o.encastrement, o.fondation, o.geogrille, o.produitId, p.fil, p.mx, p.tm, p.revetement, o.durabilite, o.remplissage, r]);
    if (memo.has(k)) return memo.get(k);
    const v = brut(o, c, r); memo.set(k, v); if (memo.size > 80) memo.delete(memo.keys().next().value); return v;
  };
})();

const GX = window.GEO;
const vOK = v => `<span class="tag ${v ? 'ok' : 'ko'}">${v ? 'OK' : 'NON'}</span>`;
function verifHtml(v) { return `<div class="verif"><span>${esc(v.nom)} ${vOK(v.ok)}</span><b>${typeof v.val === 'number' ? fm(v.val) : esc(v.val)}${v.unite ? ' ' + esc(v.unite) : ''}<small class="muted" style="font-size:12px;font-weight:400"> ${v.inverse ? '≤' : '≥'} ${fm(v.seuil)}${v.unite ? ' ' + esc(v.unite) : ''}</small></b><small>${esc(v.detail)}</small></div>`; }
const numIn = (path, val, w = 70, lab = '') => `<input type="number" step="any" inputmode="decimal" data-b="${path}" data-t="num" value="${esc(val)}" style="width:${w}px" aria-label="${esc(lab || path)}">`;
const strIn = (path, val, w = 120, lab = '') => `<input type="text" data-b="${path}" data-t="str" value="${esc(val)}" style="width:${w}px" aria-label="${esc(lab || path)}">`;

function prepSol(o) {
  const s = o.sol; o.remplissage = o.remplissage || {}; o.durabilite = o.durabilite || {};
  if (s.stratPerso && !(s.strat && s.strat.length)) s.strat = [{ nom: 'Remblai', ep: Math.round(o.section.reduce((t, r) => t + r.h, 0) / 10) / 10 || 2, gamma: s.gamma, phi: s.phi, c: s.c, E: 15 }, { nom: 'Sol de fondation', ep: 10, gamma: s.gammaF, phi: s.phiF, c: s.cF, E: s.EF || 20 }];
  if (s.terrainPerso && !(s.terrain && s.terrain.length)) s.terrain = [{ x: 3, z: 3 * Math.tan((+s.i || 0) * Math.PI / 180) }, { x: 10, z: 10 * Math.tan((+s.i || 0) * Math.PI / 180) }];
  if (!s.bandes) s.bandes = [];
}

/* ---------------------------------------------------------------- ONGLET STABILITÉ */
function tabStab(o, R) {
  const st = R.st, s = o.sol;
  if (!st) return `<div class="card"><h3>Stabilité</h3><p>La vérification de stabilité concerne les murs de soutènement, les protections de berge, les seuils et les murs renforcés. Pour cet ouvrage (${esc(G.TYPES[o.type].nom)}), elle n'est pas calculée.</p>${o.reno.actif ? `<p>Matelas : vitesse ${o.reno.vitesse} m/s, limite indicative ${G.renoVitesse(+o.reno.ep).lim} m/s pour ${o.reno.ep} cm — <span class="tag ${+o.reno.vitesse <= G.renoVitesse(+o.reno.ep).lim ? 'ok' : 'ko'}">${+o.reno.vitesse <= G.renoVitesse(+o.reno.ep).lim ? 'correct' : 'insuffisant'}</span></p>` : ''}</div>`;
  prepSol(o);
  const ec7 = s.methode === 'ec7', prodIdx = S.catalogue.produits.findIndex(p => p.id === o.produitId);
  const dur = o.durabilite || {}, rem = o.remplissage || {};
  // ---- saisie
  const cMeth = `<div class="card"><h3>Méthode et normes</h3>
    ${fld('Méthode', 'o.sol.methode', s.methode, { t: 'str', options: [['globale', 'Coefficients de sécurité globaux (Fs)'], ['ec7', 'Eurocode 7 — coefficients partiels']] })}
    ${ec7 ? fld('Approche de calcul', 'o.sol.approche', s.approche || 'FR', { t: 'str', options: Object.entries(GX.APPROCHES).map(([k, a]) => [k, a.nom]) }) : ''}
    <div class="grid g2">${fld('Fruit du mur', 'o.fruit', o.fruit, { unit: '°' })}${fld('Encastrement (fiche)', 'o.encastrement', o.encastrement || 0, { u: 'm' })}
    ${fld('Butée en pied', 'o.sol.butee', s.butee || 'aucune', { t: 'str', options: [['aucune', 'Négligée (sécurité)'], ['repos', 'Terres au repos K0'], ['reduite', 'Butée réduite'], ['passive', 'Butée complète Kp']] })}
    ${s.butee === 'reduite' ? fld('Part de Kp mobilisée', 'o.sol.buteeReduc', s.buteeReduc ?? 0.5, { help: '0,5 usuel' }) : fld('δ / φ (frottement mur-sol)', 'o.sol.delta', s.delta)}
    ${fld('q admissible (0 = calculée)', 'o.sol.qadm', s.qadm, { unit: 'kPa' })}${fld('E sol de fondation', 'o.sol.EF', s.EF ?? 20, { unit: 'MPa', help: 'tassements' })}</div>
    <p class="small muted">Fondation : ${o.fondation.type === 'aucune' ? 'directe sur le sol' : o.fondation.type === 'beton' ? `semelle béton ${o.fondation.ep} cm, débord ${o.fondation.debord} cm` : `grave ${o.fondation.ep} cm`} (onglet Définition).</p></div>`;
  const cSol = `<div class="card"><h3>Sols <small>stratigraphie</small></h3>
    ${fld('Plusieurs couches de sol', 'o.sol.stratPerso', s.stratPerso, { t: 'bool' })}
    ${s.stratPerso ? `<div class="scroll"><table><thead><tr><th>Couche</th><th>Type</th><th class="n">Ép. (m)</th><th class="n">γ</th><th class="n">φ (°)</th><th class="n">c (kPa)</th><th class="n">E (MPa)</th><th></th></tr></thead><tbody>${s.strat.map((l, i) => `<tr><td>${strIn(`o.sol.strat.${i}.nom`, l.nom, 110, 'Nom de la couche')}</td><td><select data-preset="${i}" aria-label="Type de sol"><option value="">—</option>${Object.entries(GX.TYPES_SOL).map(([k, t]) => `<option value="${k}">${esc(t.nom)}</option>`).join('')}</select></td><td class="n">${i === s.strat.length - 1 ? '<span class="muted">∞</span>' : numIn(`o.sol.strat.${i}.ep`, l.ep, 60, 'Épaisseur')}</td><td class="n">${numIn(`o.sol.strat.${i}.gamma`, l.gamma, 56, 'γ')}</td><td class="n">${numIn(`o.sol.strat.${i}.phi`, l.phi, 56, 'φ')}</td><td class="n">${numIn(`o.sol.strat.${i}.c`, l.c, 56, 'c')}</td><td class="n">${numIn(`o.sol.strat.${i}.E`, l.E, 56, 'E')}</td><td>${s.strat.length > 1 ? `<button class="btn sm ghost" data-a="geoDelCouche" data-x="${i}" aria-label="Supprimer la couche">✕</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
      <div class="row"><button class="btn sm" data-a="geoAddCouche">+ Couche</button></div><p class="small muted">Couches comptées depuis le haut du terrain derrière le mur ; la dernière se prolonge en profondeur. Le mur est fondé dans la couche située sous sa base.</p>`
    : `<div class="grid g2">${fld('γ remblai', 'o.sol.gamma', s.gamma, { unit: 'kN/m³' })}${fld('φ remblai', 'o.sol.phi', s.phi, { unit: '°' })}${fld('c remblai', 'o.sol.c', s.c, { unit: 'kPa' })}<span></span>${fld('γ fondation', 'o.sol.gammaF', s.gammaF, { unit: 'kN/m³' })}${fld('φ fondation', 'o.sol.phiF', s.phiF, { unit: '°' })}${fld('c fondation', 'o.sol.cF', s.cF, { unit: 'kPa' })}</div>`}</div>`;
  const cTer = `<div class="card"><h3>Terrain, charges, eau, séisme</h3>
    ${fld('Terrain arrière brisé (points)', 'o.sol.terrainPerso', s.terrainPerso, { t: 'bool' })}
    ${s.terrainPerso ? `<table><thead><tr><th>Point</th><th class="n">Distance derrière (m)</th><th class="n">Hauteur (m)</th><th></th></tr></thead><tbody>${s.terrain.map((p, i) => `<tr><td>P${i + 1}</td><td class="n">${numIn(`o.sol.terrain.${i}.x`, p.x, 70, 'Distance')}</td><td class="n">${numIn(`o.sol.terrain.${i}.z`, p.z, 70, 'Hauteur')}</td><td><button class="btn sm ghost" data-a="geoDelPt" data-x="${i}" aria-label="Supprimer">✕</button></td></tr>`).join('')}</tbody></table><div class="row"><button class="btn sm" data-a="geoAddPt">+ Point</button></div><p class="small muted">Mesuré depuis l’arrière du haut du mur (talus, banquette, rupture de pente…).</p>` : fld('Pente du talus i', 'o.sol.i', s.i, { unit: '°' })}
    <div class="grid g2">${fld('Surcharge uniforme q', 'o.sol.q', s.q, { unit: 'kPa', help: '10 jardin, 20 voirie' })}${fld('Nappe derrière (hauteur)', 'o.sol.hw', s.hw, { u: 'm' })}${fld('Eau devant le mur', 'o.sol.hwAval', s.hwAval || 0, { u: 'm' })}${fld('kh (séisme)', 'o.sol.kh', s.kh, { help: 'EC8 pseudo-statique' })}${fld('kv', 'o.sol.kv', s.kv)}</div>
    <h3 style="margin-top:8px">Surcharges en bandes <small>route, stock, bâtiment</small></h3>
    ${s.bandes.length ? `<table><thead><tr><th class="n">De (m)</th><th class="n">À (m)</th><th class="n">q (kPa)</th><th></th></tr></thead><tbody>${s.bandes.map((b, i) => `<tr><td class="n">${numIn(`o.sol.bandes.${i}.x0`, b.x0, 64, 'Début')}</td><td class="n">${numIn(`o.sol.bandes.${i}.x1`, b.x1, 64, 'Fin')}</td><td class="n">${numIn(`o.sol.bandes.${i}.q`, b.q, 64, 'Charge')}</td><td><button class="btn sm ghost" data-a="geoDelBande" data-x="${i}" aria-label="Supprimer">✕</button></td></tr>`).join('')}</tbody></table>` : '<p class="small muted">Aucune.</p>'}
    <button class="btn sm" data-a="geoAddBande">+ Bande de charge</button></div>`;
  const cMat = `<div class="card"><h3>Grillage, pierre, durabilité</h3>
    <div class="grid g2">${prodIdx >= 0 ? fld('Résistance du grillage Tm', `catalogue.produits.${prodIdx}.tm`, S.catalogue.produits[prodIdx].tm || '', { unit: 'kN/m', help: `vide = ${GX.tmGrillage(Object.assign({}, S.catalogue.produits[prodIdx], { tm: 0 }))} (fiche fabricant)` }) : ''}${fld('Los Angeles de la pierre', 'o.remplissage.LA', rem.LA || '', { help: '≤ 40 ; ≤ 30 en rivière' })}</div>
    ${fld('Pierre gélive', 'o.remplissage.gelif', rem.gelif, { t: 'bool' })}
    <div class="grid g2">${fld('Exposition', 'o.durabilite.exposition', dur.exposition || 'sec', { t: 'str', options: Object.entries(GX.DURABILITE.expositions) })}${fld('Durée de vie visée', 'o.durabilite.duree', dur.duree || 50, { unit: 'ans' })}</div></div>`;
  // ---- résultats
  const sits = st.situations.map(x => `<div class="card"><h3>${esc(x.nom)}</h3>${(x === st.situations[0] ? st.verifs : x.verifs).map(verifHtml).join('')}${x.id !== 'ELS' ? `<p class="small muted">N = ${fm(x.eq.N, 1)} kN/ml · T = ${fm(x.eq.T, 1)} kN/ml · e = ${fm(x.eq.e)} m · B′ = ${fm(x.pt.Bp)} m · q ult = ${fm(x.pt.qult, 0)} kPa</p>` : ''}</div>`).join('');
  const J = st.joints.length ? `<div class="scroll"><table><thead><tr><th>Joint (m)</th><th class="n">N</th><th class="n">T</th><th class="n">Fs total</th><th class="n">Fs frottement seul</th><th class="n">Grillage sollicité</th><th class="n">σ / σ adm (kPa)</th><th></th></tr></thead><tbody>${st.joints.map(j => `<tr><td>${fm(j.niveau)}</td><td class="n">${fm(j.N, 1)}</td><td class="n">${fm(j.T, 1)}</td><td class="n">${fm(j.FSg)}</td><td class="n">${fm(j.FSfrot)}</td><td class="n">${j.grillage ? fm(j.grillage, 1) + ' / ' + fm(st.Tm, 0) + ' kN/m' : '—'}</td><td class="n">${fm(j.sig, 0)} / ${fm(j.sigAdm, 0)}</td><td>${vOK(j.ok)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Un seul rang : pas de joint.</p>';
  const geo = st.geogrilles ? `<div class="card"><h3>Géogrilles <small>nappe par nappe — Ka ${fm(st.geogrilles.Ka)}</small></h3><div class="scroll"><table><thead><tr><th>Nappe</th><th class="n">Cote (m)</th><th class="n">T (kN/m)</th><th class="n">Fs rupture</th><th class="n">Ancrage Le (m)</th><th class="n">Fs arrachement</th></tr></thead><tbody>${st.geogrilles.nappes.map(n => `<tr><td>${n.i}</td><td class="n">${fm(n.z)}</td><td class="n">${fm(n.T, 1)}</td><td class="n">${fm(n.fsR)}</td><td class="n">${fm(n.Le)}</td><td class="n">${fm(n.fsA)}</td></tr>`).join('')}</tbody></table></div><div class="grid g2" style="margin-top:8px">${fld('Interaction Ci', 'o.geogrille.ci', o.geogrille.ci ?? 0.8)}${fld('Glissement direct Cds', 'o.geogrille.cds', o.geogrille.cds ?? 0.8)}</div></div>` : '';
  const T = st.tassement, sem = st.semelle, D = st.durabilite;
  const autres = `<div class="card"><h3>Tassements <small>œdométrique, diffusion 2:1</small></h3>
    <table><tbody><tr><td>Tassement moyen</td><td class="n"><b>${fm(T.s, 0)} mm</b></td></tr><tr><td>En pied (avant)</td><td class="n">${fm(T.sToe, 0)} mm</td></tr><tr><td>En talon (arrière)</td><td class="n">${fm(T.sHeel, 0)} mm</td></tr><tr><td>Basculement</td><td class="n">${fm(T.tilt, 2)} %</td></tr></tbody></table>
    <p class="small muted">Module E de chaque couche (ou E fondation). Les gabions souples acceptent des tassements différentiels importants ; au-delà de 50 mm, consulter un bureau d’études.</p>
    ${sem ? `<h3 style="margin-top:10px">Semelle béton non armée</h3><table><tbody><tr><td>Largeur / débord</td><td class="n">${fm(sem.Bf)} / ${fm(sem.a)} m</td></tr><tr><td>Contrainte de calcul</td><td class="n">${fm(sem.sgd, 3)} MPa</td></tr><tr><td>Épaisseur mini (EC2 §12.9.3)</td><td class="n">${fm(sem.hmin)} m ${vOK(sem.ok)}</td></tr><tr><td>Glissement gabion / béton</td><td class="n">${fm(sem.glis)}</td></tr></tbody></table>` : ''}</div>
    <div class="card"><h3>Phases de construction <small>chaque rang posé, surcharge de chantier 5 kPa</small></h3><table><thead><tr><th>Rangs posés</th><th class="n">Hauteur</th><th class="n">Fs glissement</th><th class="n">Fs renversement</th><th></th></tr></thead><tbody>${st.phases.map(p => `<tr><td>${p.k}</td><td class="n">${fm(p.h)} m</td><td class="n">${fm(p.fsg)}</td><td class="n">${fm(p.fsr)}</td><td>${vOK(p.ok)}</td></tr>`).join('')}</tbody></table><p class="small muted">Remblayer derrière au fur et à mesure (critère 1,3 en phase provisoire).</p></div>
    <div class="card"><h3>Durabilité et remplissage</h3><table><tbody><tr><td>Revêtement</td><td class="n">${esc(D.revetement)}</td></tr><tr><td>Exposition</td><td class="n">${esc(D.expoNom)}</td></tr><tr><td>Durée de vie indicative</td><td class="n"><b>${D.vie} ans</b> pour ${D.duree} visés ${vOK(D.ok)}</td></tr></tbody></table>${D.ok ? '' : `<div class="alert ko" style="margin-top:8px">Revêtement insuffisant : choisir au minimum <b>${esc(D.conseil)}</b>.</div>`}
    ${st.remplissage.length ? `<ul class="small">${st.remplissage.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p class="small muted">Remplissage : aucune remarque.</p>'}<p class="small muted">Durées indicatives (EN 10223-3/-8, fiches fabricants) à confirmer selon le produit.</p></div>`;
  const forces = `<details class="card"><summary><b>Table des forces</b> <span class="small muted">combinaison caractéristique, par mètre linéaire, origine au pied avant</span></summary><div class="scroll"><table><thead><tr><th>Force</th><th class="n">Fx (kN)</th><th class="n">Fz (kN)</th><th class="n">x (m)</th><th class="n">z (m)</th><th class="n">Moment (kN·m)</th></tr></thead><tbody>${st.forces.map(F => `<tr><td>${esc(F.nom)}</td><td class="n">${fm(F.Fx, 1)}</td><td class="n">${fm(F.Fz, 1)}</td><td class="n">${fm(F.x)}</td><td class="n">${fm(F.z)}</td><td class="n">${fm(F.M, 1)}</td></tr>`).join('')}</tbody></table></div>
    <p class="small muted">Poussée par la méthode des coins généralisée (couches, terrain, bandes, eau) : Ka équivalent ${fm(st.Kaeq)}${st.pmin ? ' (poussée minimale 0,2 γz retenue)' : ''}, plan de rupture ${fm(st.base.rho, 1)}°.${st.base.Pae ? ' Surpoussée sismique (Mononobe-Okabe généralisé) ' + fm(st.base.Pae - st.base.Paq, 1) + ' kN/ml.' : ''}</p></details>`;
  return `<div class="alert ${st.ok ? 'ok' : 'ko'}"><b>${st.ok ? 'Toutes les vérifications sont satisfaites' : 'Au moins une vérification n’est pas satisfaite'}</b> — ${esc(st.conseil)}<br><span class="small">${esc(st.methode)}. Pré-dimensionnement : l’ouvrage doit être validé par un bureau d’études géotechniques (mission G2 – NF P94-500).</span></div>
  <div class="row" style="margin:0 0 12px"><button class="btn p" data-a="geoOptim">Optimiser la section</button><button class="btn" data-a="geoNote">Note de calcul PDF</button><button class="btn" data-a="geoDossierBE">Dossier bureau d’études (DXF + Excel)</button><button class="btn ghost" data-a="zoom" data-x="coupe">Agrandir la coupe</button></div>
  <div class="grid g2">${cMeth}${cSol}${cTer}${cMat}</div>
  <div class="draw" style="margin:16px 0"><div class="drawbar"><b>Coupe de calcul</b><span class="small muted">couches, nappe, charges, poussée, résultante, cercle de Bishop (violet) et surface de Spencer (orange)</span></div><div style="padding:10px">${svgCoupe(o, R, { st })}</div></div>
  <div class="grid g2">${sits}</div>
  <div class="card"><h3>Stabilité interne <small>joints entre rangs, frottement + résistance du grillage</small></h3>${J}<p class="small muted">φ* gabion/gabion = 25 γg − 10 = ${fm(st.phiStar, 1)}° ; σ adm = 50 γg − 30 (t/m²) ; Tm = ${fm(st.Tm, 0)} kN/m (traction du grillage).</p></div>
  ${geo}<div class="grid g3">${autres}</div>${forces}`;
}

/* ---------------------------------------------------------------- COUPE enrichie */
function svgCoupe(o, R, opt = {}) {
  let s = svgCoupeV1(o, R, opt); const st = opt.st;
  if (!st || !st.v2 || !s) return s;
  const H = st.H, Bk = st.base.B, Ak = st.base.A, terr = st.terrain || [{ x: 0, z: 0 }];
  const surf = xr => { if (xr <= 0) return Bk.z; for (let i = 1; i < terr.length; i++) if (xr <= terr[i].x) { const a = terr[i - 1], b = terr[i]; return Bk.z + a.z + (xr - a.x) / (b.x - a.x) * (b.z - a.z); } return Bk.z + terr[terr.length - 1].z; };
  const vb = (s.match(/viewBox="([^"]+)"/) || [])[1].split(' ').map(Number);
  let [x0, y0, w, h] = vb; const maxZ = Math.max(...terr.map(p => Bk.z + p.z)) * 100 + 90;
  const ext = Math.max(x0 + w, (Bk.x + Math.max(3, terr[terr.length - 1].x)) * 100 + 40);
  if (-maxZ < y0) { h += y0 + maxZ; y0 = -maxZ; }
  w = ext - x0;
  const fs = Math.max(8, Math.min(H * 100 / 14, w / 30));
  let add = '', under = '';
  const X1 = x0 + w, ZB = -(y0 + h);
  if (o.sol.terrainPerso) {
    const pts = terr.map(p => `${(Bk.x + p.x) * 100},${-(Bk.z + p.z) * 100}`);
    under += `<polygon points="${Bk.x * 100},${-Bk.z * 100} ${pts.join(' ')} ${X1},${-surf(X1 / 100 - Bk.x) * 100} ${X1},${-ZB * 100 + 10} ${Bk.x * 100},${-ZB * 100 + 10}" fill="#d9c9a8" stroke="#8a7a5a" vector-effect="non-scaling-stroke"/>`;
  }
  // couches
  const L = st.strat || [];
  L.forEach((l, i) => { if (i === L.length - 1) return; const z = l.zb * 100; under += `<line x1="${x0}" x2="${X1}" y1="${-z}" y2="${-z}" stroke="#7a5c2e" stroke-width="1" stroke-dasharray="10 6" vector-effect="non-scaling-stroke"/>`; });
  L.forEach(l => { const zt = Math.min(l.zt, maxZ / 100), zb = Math.max(l.zb, ZB); if (zt - zb < 0.15) return; add += `<text x="${X1 - 8}" y="${-((zt + zb) / 2) * 100}" font-size="${fs * 0.8}" fill="#6b4f22" text-anchor="end">${esc(l.nom)} · γ ${l.gamma} · φ ${l.phi}° · c ${l.c}</text>`; });
  // eau
  if (+o.sol.hw > 0) { const zw = (Ak.z + (+o.sol.hw) / 100) * 100; add += `<line x1="${Bk.x * 100}" x2="${X1}" y1="${-zw}" y2="${-zw}" stroke="#2563eb" stroke-width="2" vector-effect="non-scaling-stroke"/><path d="M${X1 - 60} ${-zw - 14}l8 12l8 -12z" fill="#2563eb"/><text x="${X1 - 75}" y="${-zw - 4}" font-size="${fs * 0.8}" fill="#2563eb" text-anchor="end">nappe</text>`; }
  if (+o.sol.hwAval > 0) { const zv = (+o.sol.hwAval); under += `<rect x="${x0}" y="${-zv}" width="${-x0}" height="${zv}" fill="#60a5fa" fill-opacity=".35"/>`; }
  // bandes
  (o.sol.bandes || []).forEach(b => { if (!(+b.x1 > +b.x0) || !+b.q) return; for (let x = +b.x0; x <= +b.x1 + 1e-6; x += Math.max(0.25, (b.x1 - b.x0) / 6)) { const X = (Bk.x + x) * 100, Z = surf(x) * 100; add += `<line x1="${X}" x2="${X}" y1="${-Z - 45}" y2="${-Z - 4}" stroke="#b45309" stroke-width="1.5" vector-effect="non-scaling-stroke"/><path d="M${X - 5} ${-Z - 13}L${X} ${-Z - 3}L${X + 5} ${-Z - 13}" fill="#b45309"/>`; } add += `<text x="${(Bk.x + (+b.x0 + +b.x1) / 2) * 100}" y="${-surf((+b.x0 + +b.x1) / 2) * 100 - 52}" font-size="${fs * 0.85}" fill="#b45309" text-anchor="middle">${b.q} kPa</text>`; });
  // Spencer
  if (st.spencer && st.spencer.pts) add += `<polyline points="${st.spencer.pts.map(p => `${p.x * 100},${-p.z * 100}`).join(' ')}" fill="none" stroke="#ea580c" stroke-width="2" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>${(() => { const q = st.spencer.pts.reduce((a, b) => b.z < a.z ? b : a); return `<text x="${q.x * 100}" y="${-q.z * 100 + fs * 1.3}" font-size="${fs}" fill="#ea580c" text-anchor="middle">Spencer ${fm(st.spencer.F)}</text>`; })()}`;
  s = s.replace(/viewBox="[^"]+"/, `viewBox="${x0} ${y0} ${w} ${h}"`);
  // terrain, couches et eau aval sous les gabions ; le reste par-dessus
  const k = s.indexOf('fill="#b9b2a6"'), cut = k > 0 ? s.lastIndexOf('<', k) : s.lastIndexOf('</svg>');
  return s.slice(0, cut) + under + s.slice(cut, s.lastIndexOf('</svg>')) + add + '</svg>';
}

/* ---------------------------------------------------------------- NORMES : comparatif bureaux d'études */
function viewNormes() {
  const add = `<h2>Ce que font les logiciels des bureaux d’études — et ce que fait Gabion Calepin Pro</h2>
  <table><thead><tr><th>Fonction</th><th>GEO5 Gabion</th><th>Talren v6</th><th>Gawac / MacStARS</th><th>Gabion Calepin Pro 2.2</th></tr></thead><tbody>
  ${[['Poussée multicouche, terrain quelconque', '✓', '✓', '✓', '✓ méthode des coins généralisée'], ['Surcharges uniformes et en bandes', '✓', '✓', '✓', '✓'], ['Nappe amont / aval, sous-pressions', '✓', '✓', '✓', '✓'], ['Eurocode 7 (DA1, DA2, DA3), NF P94-281', '✓', '✓', 'partiel', '✓ (FR : DA2 + DA3 en stabilité générale)'], ['Séisme pseudo-statique (EC8-5)', '✓', '✓', '✓', '✓ Mononobe-Okabe généralisé'], ['Stabilité interne joints + grillage', '✓', '—', '✓', '✓ frottement φ* + Tm du grillage'], ['Stabilité générale Bishop', '✓', '✓', '✓', '✓ recherche automatique'], ['Surfaces non circulaires (Spencer)', '✓', '✓ (Perturbations)', '✓', '✓ optimisation de la surface'], ['Géogrilles nappe par nappe', '—', '✓', '✓ (MacStARS)', '✓ rupture, arrachement, glissement direct'], ['Tassements', '✓', '—', '—', '✓ œdométrique simplifié'], ['Phases de construction', '✓', '✓', '—', '✓ rang par rang'], ['Optimisation de la section', '—', '—', '—', '✓ base, fruit, redans au coût mini'], ['Calepinage, quantités, devis, commande', '—', '—', '—', '✓'], ['Note de calcul et export DXF', '✓', '✓', '✓', '✓ PDF + DXF + Excel']].map(r => `<tr>${r.map((c, i) => `<td>${i ? esc(c) : '<b>' + esc(c) + '</b>'}</td>`).join('')}</tr>`).join('')}</tbody></table>
  <p><b>Limites assumées :</b> pas d’éléments finis (Plaxis), pas de calcul en contraintes effectives transitoires, pas de méthode des perturbations certifiée. Gabion Calepin Pro donne un <b>pré-dimensionnement</b> et un dossier prêt à transmettre ; la note opposable reste celle du bureau d’études (mission G2 AVP/PRO puis G3/G4 selon NF P94-500).</p>
  <h2>Méthodes de calcul utilisées (version 2.2)</h2><ul>
  <li><b>Poussée</b> : méthode des coins de Coulomb généralisée (couches, cohésion, terrain brisé, bandes, eau, séisme) avec poussée minimale 0,2 γ z.</li>
  <li><b>Eurocode 7</b> (NF EN 1997-1 et NF P94-281 « murs ») : approche 2 pour le glissement et la portance, approche 3 pour la stabilité générale ; EQU pour le renversement ; ELS quasi-permanent : base entièrement comprimée ; ELU : surface comprimée ≥ 10 %.</li>
  <li><b>Portance</b> : formule générale (Nc, Nq, Nγ) avec largeur effective B′ = B − 2e et coefficients d’inclinaison.</li>
  <li><b>Stabilité générale</b> : Bishop simplifié (cercles, grille + affinage) et Spencer (équilibre des forces et des moments) sur surfaces non circulaires.</li>
  <li><b>Semelle béton non armée</b> : NF EN 1992-1-1 §12.9.3, béton C25/30.</li>
  <li><b>Tassements</b> : intégration œdométrique (module E) avec diffusion 2:1 jusqu’à 3 B.</li></ul>`;
  return viewNormesV1().replace(/<\/div>\s*$/, add + '</div>');
}

/* ---------------------------------------------------------------- OPTIMISATION */
let OPT = null;
function htmlOpt(o) {
  if (!OPT) return '';
  const lst = OPT.slice(0, 10);
  return `<h2 style="margin:0 0 6px">Optimisation de la section</h2><p class="small muted">${OPT.length} sections différentes testées (largeur de base 0,4 à 1,0 H, fruit 0, 6 ou 10°, redans avant ou arrière), classées par prix HT. Calcul rapide : vérifie ensuite la section retenue dans l’onglet.</p>
  <div class="scroll"><table><thead><tr><th>Base / H</th><th>Fruit</th><th>Redans</th><th class="n">Base (m)</th><th class="n">m³</th><th class="n">Prix HT</th><th>Stabilité</th><th></th></tr></thead><tbody>${lst.map((r, i) => `<tr style="${i === 0 && r.ok ? 'background:var(--okbg)' : ''}"><td>${fm(r.ratioBase)}</td><td>${r.fruit}°</td><td>${r.redans === 'exterieur' ? 'côté vue' : 'côté terre'}</td><td class="n">${fm(r.B)}</td><td class="n">${fm(r.V)}</td><td class="n">${fe(r.ht)}</td><td>${r.ok ? '<span class="tag ok">OK</span>' : `<span class="tag ko">${r.nok} non vérifiée(s)</span>`}</td><td><button class="btn sm ${i === 0 ? 'p' : 'ghost'}" data-a="geoOptApply" data-x="${i}">Appliquer</button></td></tr>`).join('')}</tbody></table></div>
  ${OPT.some(r => r.ok) ? '' : '<div class="alert ko">Aucune section ne satisfait toutes les vérifications : augmente la hauteur des rangs du bas, ajoute une butée/encastrement, un drainage (nappe) ou passe en mur renforcé.</div>'}`;
}

/* ---------------------------------------------------------------- NOTE DE CALCUL (style bureau d'études) */
function blocsNote(o, R) {
  const st = R.st, s = o.sol, B = [], c = CH();
  const h2 = t => `<h2 style="font-size:16px;margin:14px 0 6px;border-left:4px solid #ff5f1f;padding-left:8px">${esc(t)}</h2>`;
  const p = t => `<p style="font-size:11px;line-height:1.45;margin:4px 0">${t}</p>`;
  const prod = G.produit(S.catalogue, o.produitId), fam = S.catalogue.familles[o.famille];
  const ec7 = s.methode === 'ec7', app = GX.APPROCHES[s.approche || 'FR'];
  B.push(h2('1. Objet et références') + p(`La présente note justifie au stade du <b>pré-dimensionnement</b> l’ouvrage « ${esc(o.nom)} » (${esc(G.TYPES[o.type].nom)}) du chantier ${esc(c.nom)}${c.adresse ? ', ' + esc(c.adresse) : ''}. Ouvrage en ${esc(fam.nom)} — ${esc(prod.nom)}.`) +
    p('<b>Références :</b> NF EN 1997-1 (Eurocode 7) et son annexe nationale ; NF P94-281 (murs de soutènement) ; NF P94-500 (missions géotechniques) ; NF EN 10223-3 / NF EN 10223-8 (gabions) ; NF EN 10244-2 (revêtements)' + (+s.kh ? ' ; NF EN 1998-5 (séisme)' : '') + (o.fondation.type === 'beton' ? ' ; NF EN 1992-1-1 §12.9.3 (semelle non armée)' : '') + '.') +
    p(`<b>Méthode :</b> ${esc(st.methode)}${ec7 ? '' : ` — coefficients de sécurité minimaux ${fm(+S.ratios.fsMin)} (glissement, renversement, stabilité générale) et ${fm(+S.ratios.fsPortance)} (portance)`}.`));
  // géométrie
  const rows = st.rows.map((r, i) => [`R${i + 1}`, fm(r.x1 - r.x0), fm(r.z1 - r.z0), fm(r.x0), fm(r.z0)]);
  B.push(h2('2. Géométrie') + p(`Hauteur ${fm(st.H)} m · base ${fm(st.rows[0].x1 - st.rows[0].x0)} m${st.geogrilles ? ' (massif renforcé ' + fm(st.B) + ' m)' : ''} · fruit ${o.fruit || 0}° · encastrement ${fm((+o.encastrement || 0) / 100)} m · fondation : ${o.fondation.type === 'aucune' ? 'directe' : o.fondation.type === 'beton' ? 'semelle béton ' + o.fondation.ep + ' cm' : 'grave ' + o.fondation.ep + ' cm'} · poids volumique des gabions γg = ${fm(st.gG, 1)} kN/m³ (roche ${S.ratios.densiteRoche} t/m³, porosité ${fm(S.ratios.porosite * 100, 0)} %).`) + tbl(['Rang', 'Largeur (m)', 'Hauteur (m)', 'Retrait avant (m)', 'Cote base (m)'], rows));
  B.push(`<div style="border:1px solid #ccc;padding:4px"><b style="font-size:12px">Coupe de calcul</b>${svgCoupe(o, R, { print: true, st })}</div>`);
  // sols
  B.push(h2('3. Sols et eau') + tbl(['Couche', 'Toit (m)', 'Base (m)', 'γ (kN/m³)', 'φ′ (°)', 'c′ (kPa)', 'E (MPa)'], st.strat.map(l => [esc(l.nom), fm(l.zt), l.zb < -100 ? '—' : fm(l.zb), fm(l.gamma, 1), fm(l.phi, 1), fm(l.c, 1), fm(l.E, 0)])) +
    p(`Terrain derrière le mur : ${s.terrainPerso ? 'profil brisé — ' + st.terrain.slice(1).map(t => `(${fm(t.x)} ; ${fm(t.z)})`).join(' ') + ' m' : 'pente ' + (s.i || 0) + '°'}. Nappe : ${+s.hw ? fm(s.hw / 100) + ' m au-dessus de la base côté terre' : 'absente (drainage efficace supposé)'}${+s.hwAval ? ', ' + fm(s.hwAval / 100) + ' m côté aval' : ''}. Frottement mur-sol δ = ${s.delta} φ.`) +
    p('<i>Les paramètres de sol sont des hypothèses à confirmer par une étude géotechnique (sondages, essais).</i>'));
  // charges
  const cb = ec7 ? app.combis.concat([app.glob]) : ['G'];
  B.push(h2('4. Actions et combinaisons') + p(`Surcharge uniforme q = ${s.q} kPa${(s.bandes || []).length ? ' ; bandes : ' + s.bandes.map(b => `${b.q} kPa de ${b.x0} à ${b.x1} m`).join(', ') : ''}${+s.kh ? ` ; séisme kh = ${s.kh}, kv = ${s.kv || 0}` : ''}. Butée : ${({ aucune: 'négligée', repos: 'terres au repos', reduite: 'butée réduite (' + (s.buteeReduc ?? 0.5) + ' Kp)', passive: 'butée complète' })[s.butee || 'aucune']}.`) +
    tbl(['Combinaison', 'γG déf.', 'γG fav.', 'γQ', 'γφ′', 'γc′', 'γR;h', 'γR;v'], [...new Set(cb)].map(k => { const f = GX.COMBIS[k]; return [esc(f.nom), fm(f.gG), fm(f.gGf), fm(f.gQ), fm(f.mPhi), fm(f.mC), fm(f.rH), fm(f.rV)]; })));
  B.push(h2('5. Poussée des terres') + p(`Méthode des coins de Coulomb généralisée, recherche du plan de rupture le plus défavorable : plan à ${fm(st.base.rho, 1)}° ; poussée des terres ${fm(st.base.Pa, 1)} kN/ml ; avec surcharges ${fm(st.base.Paq, 1)} kN/ml${st.base.Pae ? ' ; avec séisme ' + fm(st.base.Pae, 1) + ' kN/ml' : ''}. Coefficient équivalent Ka = ${fm(st.Kaeq)}${st.pmin ? ' (poussée minimale 0,2 γ z retenue)' : ''}.`) +
    tbl(['Force (caractéristique)', 'Fx (kN)', 'Fz (kN)', 'x (m)', 'z (m)', 'M/pied (kN·m)'], st.forces.map(F => [esc(F.nom), fm(F.Fx, 1), fm(F.Fz, 1), fm(F.x), fm(F.z), fm(F.M, 1)])));
  st.situations.forEach((x, i) => B.push((i === 0 ? h2('6. Vérifications de stabilité externe') : '') + `<h3 style="font-size:13px;margin:8px 0 4px">${esc(x.nom)}</h3>` + tbl(['Vérification', 'Valeur', 'Seuil', 'Résultat', 'Détail'], (i === 0 ? st.verifs : x.verifs).map(v => [esc(v.nom), (typeof v.val === 'number' ? fm(v.val) : esc(v.val)) + (v.unite ? ' ' + v.unite : ''), (v.inverse ? '≤ ' : '≥ ') + fm(v.seuil), v.ok ? 'OK' : '<b>NON</b>', `<span style="font-size:9.5px">${esc(v.detail)}</span>`]))));
  B.push(h2('7. Stabilité interne') + (st.joints.length ? tbl(['Joint (m)', 'N (kN)', 'T (kN)', 'Fs total', 'Fs frottement', 'Grillage (kN/m)', 'σ (kPa)', 'σ adm', 'Résultat'], st.joints.map(j => [fm(j.niveau), fm(j.N, 1), fm(j.T, 1), fm(j.FSg), fm(j.FSfrot), fm(j.grillage, 1), fm(j.sig, 0), fm(j.sigAdm, 0), j.ok ? 'OK' : '<b>NON</b>'])) : p('Un seul rang.')) + p(`Frottement gabion/gabion φ* = 25 γg − 10 = ${fm(st.phiStar, 1)}° ; contrainte admissible σ adm = 50 γg − 30 (t/m²) ; résistance du grillage Tm = ${fm(st.Tm, 0)} kN/m.`));
  if (st.geogrilles) B.push(h2('7 bis. Renforcement par géogrilles') + tbl(['Nappe', 'Cote (m)', 'T (kN/m)', 'Fs rupture', 'Le (m)', 'Pr (kN/m)', 'Fs arrachement'], st.geogrilles.nappes.map(n => [String(n.i), fm(n.z), fm(n.T, 1), fm(n.fsR), fm(n.Le), fm(n.Pr, 1), fm(n.fsA)])) + p(`Ka = ${fm(st.geogrilles.Ka)} ; glissement direct sur la nappe basse : Fs = ${fm(st.geogrilles.glissementDirect)}.`));
  B.push(h2('8. Stabilité générale') + p(`${st.glob ? `Bishop simplifié : F = <b>${fm(st.glob.F)}</b>, cercle critique de centre (${fm(st.glob.xc)} ; ${fm(st.glob.zc)}) m et de rayon ${fm(st.glob.R)} m.` : 'Aucun cercle admissible trouvé.'} ${st.spencer ? `Spencer (surface non circulaire optimisée) : F = <b>${fm(st.spencer.F)}</b> (sur le cercle critique : ${fm(st.spencer.cercle)}).` : ''} ${ec7 ? 'Paramètres de sol divisés par 1,25 (M2) ; F ≥ 1,0 requis.' : 'F ≥ ' + fm(+S.ratios.fsMin) + ' requis.'}`));
  const T = st.tassement, sem = st.semelle;
  B.push(h2('9. Tassements, semelle, phases, durabilité') + p(`Tassement moyen ${fm(T.s, 0)} mm (pied ${fm(T.sToe, 0)} mm, talon ${fm(T.sHeel, 0)} mm, basculement ${fm(T.tilt, 2)} %).${sem ? ` Semelle non armée : épaisseur ${fm(sem.h)} m pour ${fm(sem.hmin)} m requis (débord ${fm(sem.a)} m, σ ${fm(sem.sgd, 3)} MPa) — ${sem.ok ? 'satisfaisant' : '<b>insuffisant</b>'}.` : ''}`) +
    tbl(['Phase (rangs posés)', 'Hauteur (m)', 'Fs glissement', 'Fs renversement', 'Résultat'], st.phases.map(x => [String(x.k), fm(x.h), fm(x.fsg), fm(x.fsr), x.ok ? 'OK' : '<b>NON</b>'])) +
    p(`Durabilité : ${esc(st.durabilite.revetement)} en exposition « ${esc(st.durabilite.expoNom)} » — durée de vie indicative ${st.durabilite.vie} ans pour ${st.durabilite.duree} ans visés : ${st.durabilite.ok ? 'satisfaisant' : '<b>insuffisant, prévoir ' + esc(st.durabilite.conseil) + '</b>'}.`) + (st.remplissage.length ? p('Remplissage : ' + st.remplissage.map(esc).join(' ')) : ''));
  const ko = st.verifs.filter(v => !v.ok).map(v => v.nom).concat(st.joints.filter(j => !j.ok).map(j => 'joint à ' + fm(j.niveau) + ' m'), st.phases.filter(x => !x.ok).map(x => 'phase ' + x.k));
  B.push(h2('10. Conclusion et réserves') + p(st.ok ? '<b>Au stade du pré-dimensionnement, toutes les vérifications sont satisfaites.</b>' : `<b>Vérifications non satisfaites :</b> ${ko.map(esc).join(', ')}. ${esc(st.conseil)}`) +
    p('Réserves : hypothèses de sol à confirmer par une mission G2 (NF P94-500) ; drainage à assurer derrière l’ouvrage ; pierre dure, non gélive (LA ≤ 40) ; mise en œuvre selon les règles de l’art et les fiches du fabricant. Cette note ne se substitue pas à la note de calcul d’exécution d’un bureau d’études (GEO5, Talren, MacStARS…).') +
    p(`<span style="font-size:9.5px;color:#666">Calcul : Gabion Calepin Pro ${G.VERSION}, le ${new Date().toLocaleDateString('fr-FR')}.</span>`));
  return B;
}

/* ---------------------------------------------------------------- DXF de la coupe (calques) */
function dxfCoupe(o, R) {
  const st = R.st, out = ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '6', '0', 'ENDSEC', '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', '8'];
  const lay = { GABIONS: 8, TERRAIN: 32, COUCHES: 34, NAPPE: 5, BISHOP: 6, SPENCER: 30, POUSSEE: 1, TEXTES: 7 };
  Object.entries(lay).forEach(([n, c]) => out.push('0', 'LAYER', '2', n, '70', '0', '62', String(c), '6', 'CONTINUOUS'));
  out.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');
  const f = x => (Math.round(x * 1000) / 1000).toString();
  const line = (l, a, b) => out.push('0', 'LINE', '8', l, '10', f(a.x), '20', f(a.z), '30', '0', '11', f(b.x), '21', f(b.z), '31', '0');
  const poly = (l, pts, closed) => { for (let i = 1; i < pts.length; i++) line(l, pts[i - 1], pts[i]); if (closed) line(l, pts[pts.length - 1], pts[0]); };
  const text = (l, p, h, t) => out.push('0', 'TEXT', '8', l, '10', f(p.x), '20', f(p.z), '30', '0', '40', f(h), '1', t);
  const b = (+o.fruit || 0) * Math.PI / 180, rot = (x, z) => ({ x: x * Math.cos(b) + z * Math.sin(b), z: z * Math.cos(b) - x * Math.sin(b) });
  st.rows.forEach((r, i) => { poly('GABIONS', [rot(r.x0, r.z0), rot(r.x1, r.z0), rot(r.x1, r.z1), rot(r.x0, r.z1)], true); const c = rot((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2); text('TEXTES', c, 0.12, `R${i + 1} ${fm(r.x1 - r.x0)} x ${fm(r.z1 - r.z0)}`); });
  const Bk = st.base.B, terr = st.terrain, xmax = Bk.x + Math.max(3 * st.H, terr[terr.length - 1].x + 2);
  const tp = terr.map(p => ({ x: Bk.x + p.x, z: Bk.z + p.z })); tp.push({ x: xmax, z: tp[tp.length - 1].z }); poly('TERRAIN', tp);
  const D = (+o.encastrement || 0) / 100; line('TERRAIN', { x: -3, z: D }, { x: 0, z: D });
  st.strat.forEach((l, i) => { if (i < st.strat.length - 1) line('COUCHES', { x: -3, z: l.zb }, { x: xmax, z: l.zb }); text('TEXTES', { x: xmax - 2.5, z: Math.min(l.zt, Bk.z) - 0.3 }, 0.12, `${l.nom} g=${l.gamma} phi=${l.phi} c=${l.c}`); });
  if (+o.sol.hw > 0) { const zw = st.base.A.z + o.sol.hw / 100; line('NAPPE', { x: Bk.x, z: zw }, { x: xmax, z: zw }); }
  if (st.glob && st.glob.pts) { poly('BISHOP', st.glob.pts); text('TEXTES', { x: st.glob.xc, z: st.glob.zc }, 0.15, `Bishop F=${fm(st.glob.F)}`); out.push('0', 'POINT', '8', 'BISHOP', '10', f(st.glob.xc), '20', f(st.glob.zc), '30', '0'); }
  if (st.spencer && st.spencer.pts) { poly('SPENCER', st.spencer.pts); text('TEXTES', st.spencer.pts[0], 0.15, `Spencer F=${fm(st.spencer.F)}`); }
  const m = { x: (st.base.A.x + Bk.x) / 2, z: (st.base.A.z + Bk.z) / 3 }; line('POUSSEE', { x: m.x + 1, z: m.z + 0.3 }, m); text('POUSSEE', { x: m.x + 1.05, z: m.z + 0.35 }, 0.12, `Pa=${fm(st.base.Paq, 1)} kN/ml`);
  text('TEXTES', { x: 0, z: -1 }, 0.2, `${o.nom} - coupe de calcul (m) - Gabion Calepin Pro ${G.VERSION}`);
  out.push('0', 'ENDSEC', '0', 'EOF');
  return out.join('\r\n');
}
function xlsBE(o, R) {
  const st = R.st, wb = XLSX.utils.book_new(), s = o.sol;
  const sh = (n, a) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a), n);
  sh('Géométrie', [['Ouvrage', o.nom], ['Type', G.TYPES[o.type].nom], ['Produit', G.produit(S.catalogue, o.produitId).nom], ['Hauteur (m)', st.H], ['Fruit (°)', +o.fruit || 0], ['Encastrement (m)', (+o.encastrement || 0) / 100], ['γ gabions (kN/m³)', st.gG], [], ['Rang', 'x avant (m)', 'x arrière (m)', 'z base (m)', 'z haut (m)'], ...st.rows.map((r, i) => ['R' + (i + 1), r.x0, r.x1, r.z0, r.z1])]);
  sh('Sols', [['Couche', 'Toit (m)', 'Base (m)', 'γ (kN/m³)', 'φ (°)', 'c (kPa)', 'E (MPa)'], ...st.strat.map(l => [l.nom, l.zt, l.zb < -100 ? '' : l.zb, l.gamma, l.phi, l.c, l.E]), [], ['Terrain arrière x (m)', 'z (m)'], ...st.terrain.map(p => [p.x, p.z]), [], ['Nappe amont (m)', (+s.hw || 0) / 100], ['Eau aval (m)', (+s.hwAval || 0) / 100]]);
  sh('Charges', [['Surcharge uniforme (kPa)', +s.q || 0], ['kh', +s.kh || 0], ['kv', +s.kv || 0], ['Butée', s.butee || 'aucune'], ['Méthode', st.methode], [], ['Bande de (m)', 'à (m)', 'q (kPa)'], ...(s.bandes || []).map(b => [+b.x0, +b.x1, +b.q])]);
  sh('Forces', [['Force', 'Fx (kN)', 'Fz (kN)', 'x (m)', 'z (m)', 'Moment (kN.m)'], ...st.forces.map(F => [F.nom, +F.Fx.toFixed(2), +F.Fz.toFixed(2), +F.x.toFixed(3), +F.z.toFixed(3), +F.M.toFixed(2)])]);
  sh('Résultats', [['Situation', 'Vérification', 'Valeur', 'Seuil', 'OK', 'Détail'], ...st.situations.flatMap((x, i) => (i === 0 ? st.verifs : x.verifs).map(v => [x.nom, v.nom, v.val, v.seuil, v.ok ? 'oui' : 'non', v.detail]))]);
  sh('Joints', [['Joint (m)', 'N', 'T', 'Fs total', 'Fs frottement', 'Grillage (kN/m)', 'σ (kPa)', 'σ adm', 'OK'], ...st.joints.map(j => [j.niveau, j.N, j.T, j.FSg, j.FSfrot, j.grillage, j.sig, j.sigAdm, j.ok ? 'oui' : 'non'])]);
  sh('Phases et tassements', [['Rangs posés', 'Hauteur', 'Fs glissement', 'Fs renversement', 'OK'], ...st.phases.map(p => [p.k, p.h, p.fsg, p.fsr, p.ok ? 'oui' : 'non']), [], ['Tassement moyen (mm)', +st.tassement.s.toFixed(1)], ['Pied (mm)', +st.tassement.sToe.toFixed(1)], ['Talon (mm)', +st.tassement.sHeel.toFixed(1)], ['Basculement (%)', +st.tassement.tilt.toFixed(3)]]);
  if (st.geogrilles) sh('Géogrilles', [['Nappe', 'z (m)', 'T (kN/m)', 'Fs rupture', 'Le (m)', 'Pr (kN/m)', 'Fs arrachement'], ...st.geogrilles.nappes.map(n => [n.i, n.z, n.T, n.fsR, n.Le, n.Pr, n.fsA])]);
  if (st.glob) sh('Stabilité générale', [['Méthode', 'F', 'xc (m)', 'zc (m)', 'R (m)'], ['Bishop', +st.glob.F.toFixed(3), +st.glob.xc.toFixed(3), +st.glob.zc.toFixed(3), +st.glob.R.toFixed(3)], ...(st.spencer ? [['Spencer', +st.spencer.F.toFixed(3)], [], ['Surface Spencer x (m)', 'z (m)'], ...st.spencer.pts.map(p => [+p.x.toFixed(3), +p.z.toFixed(3)])] : [])]);
  return new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/* ---------------------------------------------------------------- ACTIONS */
Object.assign(A, {
  geoAddCouche: () => { const o = OU(); snap(); const t = GX.TYPES_SOL.argile; o.sol.strat.push({ nom: t.nom, ep: 2, gamma: t.gamma, phi: t.phi, c: t.c, E: t.E }); },
  geoDelCouche: x => { const o = OU(); snap(); o.sol.strat.splice(+x, 1); },
  geoAddPt: () => { const o = OU(); snap(); const last = o.sol.terrain[o.sol.terrain.length - 1] || { x: 0, z: 0 }; o.sol.terrain.push({ x: +last.x + 3, z: +last.z }); },
  geoDelPt: x => { const o = OU(); snap(); o.sol.terrain.splice(+x, 1); if (!o.sol.terrain.length) o.sol.terrainPerso = false; },
  geoAddBande: () => { const o = OU(); snap(); o.sol.bandes = o.sol.bandes || []; o.sol.bandes.push({ x0: 1, x1: 4, q: 20 }); },
  geoDelBande: x => { const o = OU(); snap(); o.sol.bandes.splice(+x, 1); },
  geoOptim: async () => {
    const o = OU(); OPT = null;
    modal(`<h2 style="margin:0 0 8px">Optimisation de la section</h2><p>Essai des sections possibles…</p><div class="bar" style="width:100%"><i id="optBar" style="width:0%"></i></div>`);
    OPT = await GX.optimiser(o, S.catalogue, S.ratios, p => { const b = document.getElementById('optBar'); if (b) b.style.width = Math.round(p * 100) + '%'; });
    modal(htmlOpt(o)); $('#modal .mbox').style.maxWidth = '980px'; return 'norender';
  },
  geoOptApply: x => { const o = OU(), r = OPT && OPT[+x]; if (!r) return 'norender'; snap(); o.ratioBase = r.ratioBase; o.fruit = r.fruit; o.redans = r.redans; o.sectionAutoOff = false; o.manuel = {}; o.section = G.sectionAuto(o, S.catalogue); $('#modal').hidden = true; toast(`Section appliquée : base ${fm(r.B)} m, fruit ${r.fruit}°`); },
  geoNote: async () => { const o = OU(), R = calc(o); if (!R.st) { toast('Pas de calcul de stabilité pour cet ouvrage'); return 'norender'; } await makePDF('Note de calcul — pré-dimensionnement', await avec3D(blocsNote(o, R), o, R), `${slug(o.nom)}-note-de-calcul.pdf`); return 'norender'; },
  geoDossierBE: async () => {
    const o = OU(), R = calc(o); if (!R.st) { toast('Pas de calcul de stabilité pour cet ouvrage'); return 'norender'; }
    await saveBlob(`${slug(o.nom)}-coupe-calcul${MODE === 'page' ? '.dxf.txt' : '.dxf'}`, new Blob([dxfCoupe(o, R)], { type: 'application/dxf' }));
    if (window.XLSX) setTimeout(() => saveBlob(`${slug(o.nom)}-donnees-BE.xlsx`, xlsBE(o, R)), 600); else toast('Bibliothèque Excel absente');
    return 'norender';
  }
});
document.addEventListener('change', e => {
  const el = e.target; if (el.dataset.preset == null || !el.value) return;
  const o = OU(), t = GX.TYPES_SOL[el.value], l = o.sol.strat[+el.dataset.preset]; if (!t || !l) return;
  snap(); Object.assign(l, { nom: t.nom, gamma: t.gamma, phi: t.phi, c: t.c, E: t.E }); save(); render();
});


/* ================================================================ 2.3 — vue 3D photoréaliste */
let V3 = null, V3SEL = null;
const v3ok = () => !!(window.G3D && G3D.disponible()) && !S.cur.v3simple;
function qual3D() { const q = S.reglages.vue3d.qualite; return q === 'auto' ? G3D.qualiteAuto() : q; }
function orient3D() {
  const c = CH(), v = c && c.visite; if (!v) return null;
  try { const az = faceAzimut(v), ct = centre(v); if (az == null) return ct ? { az: null, lat: ct.lat, lon: ct.lon } : null; return { az, lat: ct ? ct.lat : 44, lon: ct ? ct.lon : 5.4 }; } catch (e) { return null; }
}
function ctx3D(o, R) { return { o, R: { cal: R.cal, ren: R.ren }, produit: G.produit(S.catalogue, o.produitId), couleurs: fmtColors(R.cal.cages), mode: S.cur.couleur3d || 'reel', orient: orient3D(), strat: R.st && R.st.strat }; }
function vue3dHtml(o, R) {
  if (!v3ok()) return `${!window.G3D || !G3D.disponible() ? '<div class="alert">La 3D réaliste n’est pas disponible sur cet ordinateur (pas d’accélération WebGL) : vue simplifiée.</div>' : '<div class="row" style="margin-bottom:6px"><button class="btn sm" data-a="v3simple">Revenir à la 3D réaliste</button></div>'}${svg3D(o, R, S.cur.couleur)}`;
  o.scene3d = o.scene3d || {};
  return `<div id="g3dhost" data-g3dhost style="position:relative;height:min(70vh,660px);min-height:380px;border-radius:10px;overflow:hidden;background:#cfd8dc"></div>
  ${S.cur.v3coupe != null ? `<div class="row" style="margin-top:8px;align-items:center"><span class="small">Coupe le long de l’ouvrage</span><input type="range" min="0" max="1000" value="${Math.round(S.cur.v3coupe * 1000)}" data-g3dcoupe style="flex:1" aria-label="Position de la coupe"></div>` : ''}
  <p class="small muted" style="margin:6px 0 0">Clic gauche : tourner · clic droit : déplacer · molette : zoom${S.cur.v3decor ? ' · <b>Décor</b> : glisser un objet pour le déplacer, Alt + glisser ou R pour le tourner, flèches pour l’ajuster, Suppr pour l’enlever, Ctrl+Z pour annuler' : ' · clic sur une cage : sa fiche'}.</p>`;
}
function barre3D() {
  if (!v3ok()) return `<div class="seg"><button data-a="rot3d" data-x="-1" aria-label="Tourner à gauche">↺</button><button data-a="rot3d" data-x="1" aria-label="Tourner à droite">↻</button></div>`;
  const c = S.cur.couleur3d || 'reel', on = b => b ? 'on' : '';
  return `<div class="seg" role="group" aria-label="Rendu"><button class="${on(c === 'reel')}" data-a="couleur3d" data-x="reel">Réaliste</button><button class="${on(c === 'format')}" data-a="couleur3d" data-x="format">Par format</button><button class="${on(c === 'etat')}" data-a="couleur3d" data-x="etat">État de pose</button></div>
  <div class="seg" role="group" aria-label="Vues">${[['perspective', '3/4'], ['face', 'Face'], ['gauche', 'Gauche'], ['droite', 'Droite'], ['dessus', 'Dessus'], ['arriere', 'Arrière']].map(([k, l]) => `<button data-a="v3vue" data-x="${k}">${l}</button>`).join('')}</div>
  <div class="seg" role="group" aria-label="Outils"><button class="${on(S.cur.v3decor)}" data-a="v3decor">Décor</button><button class="${on(S.cur.v3mesure)}" data-a="v3mesure">Mesurer</button><button class="${on(S.cur.v3coupe != null)}" data-a="v3coupe">Coupe</button><button class="${on(S.cur.v3pres)}" data-a="v3pres">Présentation</button></div>
  <button class="btn sm p" data-a="v3photo">Rendu photo HD</button><button class="btn sm ghost" data-a="v3glb">Export 3D</button><button class="btn sm ghost" data-a="v3simple">3D simple</button>`;
}
function panneauDecor(o) {
  const sc = o.scene3d || {}, cat = G3D.CATALOGUE, sel = V3SEL;
  const opt = (k, l, val, options, extra) => fld(l, 'o.scene3d.' + k, val, Object.assign({ t: 'str', options }, extra || {}));
  return `<div class="card" id="g3dsel" style="${sel ? '' : 'display:none'}">${sel ? selDecorHtml(sel) : ''}</div>
  <div class="card"><h3>Décor de la scène</h3>
    ${heureHtml(o)}
    <div class="grid g2">${opt('ambiance', 'Ambiance', sc.ambiance || 'auto', [['auto', 'Automatique'], ['pelouse', 'Jardin, pelouse'], ['prairie', 'Prairie'], ['berge', 'Bord de rivière'], ['chantier', 'Chantier en cours']])}${opt('ciel', 'Ciel', sc.ciel === 'couvert' ? 'couvert' : 'jour', [['jour', 'Dégagé'], ['couvert', 'Couvert']])}
    ${opt('saison', 'Saison', sc.saison || 'ete', [['printemps', 'Printemps (mi-avril)'], ['ete', 'Été (21 juin)'], ['automne', 'Automne (fin septembre)'], ['hiver', 'Hiver (21 décembre)']])}${opt('eclairage', 'Éclairage de nuit du mur', sc.eclairage || 'aucun', [['aucun', 'Aucun'], ['chaud', 'Spots blanc chaud'], ['froid', 'Spots blanc froid']])}
    ${opt('eau', 'Eau', sc.eau || 'auto', [['auto', 'Selon l’ouvrage'], ['riviere', 'Rivière devant'], ['aucune', 'Aucune']])}${opt('pierre', 'Pierre de remplissage', sc.pierre || 'calcaire', [['calcaire', 'Calcaire clair'], ['granit', 'Granit gris'], ['gres', 'Grès ocre'], ['basalte', 'Basalte sombre']])}
    ${fld('Arbres', 'o.scene3d.nArbres', sc.nArbres ?? 6)}${fld('Personnages', 'o.scene3d.nPers', sc.nPers ?? 3)}${fld('Animaux', 'o.scene3d.nAnim', sc.nAnim ?? 3)}${fld('Véhicules, engins', 'o.scene3d.nVeh', sc.nVeh ?? 1)}</div>
    ${fld('Haies', 'o.scene3d.haies', sc.haies !== false, { t: 'bool' })}${fld('Fleurs et massifs', 'o.scene3d.fleurs', sc.fleurs !== false, { t: 'bool' })}${fld('Maison en fond', 'o.scene3d.maison', sc.maison !== false, { t: 'bool' })}${fld('Figer le décor (ne plus le replacer)', 'o.scene3d.fige', !!sc.fige, { t: 'bool' })}
    <div class="row" style="margin-top:8px"><button class="btn sm" data-a="v3tirage">Nouveau tirage</button><button class="btn sm ghost" data-a="v3auto">Replacer automatiquement</button><button class="btn sm ghost" data-a="v3vider">Retirer tout</button></div>
    <p class="small muted">${(sc.objets || []).length ? 'Décor personnalisé (' + sc.objets.length + ' objets), enregistré avec l’ouvrage.' : 'Décor placé automatiquement.'}</p></div>
  <div class="card"><h3>Bibliothèque <small>clique ou glisse dans la 3D</small></h3>${Object.values(cat).map(c => `<div class="small muted" style="margin:8px 0 4px">${esc(c.nom)}</div><div class="row" style="gap:6px;flex-wrap:wrap">${Object.entries(c.items).map(([k, l]) => `<button class="btn sm ghost" draggable="true" data-g3dtype="${k}" data-a="v3add" data-x="${k}">${esc(l)}</button>`).join('')}</div>`).join('')}</div>`;
}
function selDecorHtml(sel) { return `<div class="small muted">Objet sélectionné</div><div style="font:800 20px Archivo,Inter,sans-serif;margin:2px 0 8px">${esc(sel.nom)}</div><div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm" data-a="v3act" data-x="tourner-">↺ 15°</button><button class="btn sm" data-a="v3act" data-x="tourner">↻ 15°</button><button class="btn sm" data-a="v3act" data-x="moins">− taille</button><button class="btn sm" data-a="v3act" data-x="plus">+ taille</button><button class="btn sm" data-a="v3act" data-x="modele">Autre modèle</button><button class="btn sm" data-a="v3act" data-x="dupliquer">Dupliquer</button><button class="btn sm ghost" data-a="v3act" data-x="supprimer">Supprimer</button></div><div class="row" style="margin-top:6px"><button class="btn sm ghost" data-a="v3annuler">Annuler</button><button class="btn sm ghost" data-a="v3retablir">Rétablir</button></div>`; }
function monter3D() {
  const host = $('#g3dhost'); if (!host || !window.G3D) return;
  const o = OU(); if (!o) return; const R = calc(o);
  try {
    if (!V3) V3 = new G3D.Viewer({ qualite: qual3D(), onChange: sc => { const ou = OU(); if (ou) { ou.scene3d = sc; save(); } }, onSelect: id => { const ou = OU(), Rr = calc(ou), c = Rr.cal.cages.find(x => x.id === id); SEL = c ? { key: c.key, pi: c.pi } : {}; render(); setTimeout(() => { const p = $('#selpanel'); if (p) p.scrollIntoView({ block: 'nearest' }); }, 0); }, onSelDecor: sel => { V3SEL = sel; const b = $('#g3dsel'); if (b) { b.style.display = sel ? '' : 'none'; b.innerHTML = sel ? selDecorHtml(sel) : ''; } } });
    if (V3.dom.parentNode !== host) host.appendChild(V3.dom);
    V3.resize(); V3.charger(ctx3D(o, R));
    V3.modeDecor(!!S.cur.v3decor); V3.mesure(!!S.cur.v3mesure); V3.presentation(!!S.cur.v3pres);
    V3.coupe(S.cur.v3coupe != null ? S.cur.v3coupe : null);
  } catch (e) { console.error(e); host.innerHTML = `<div class="alert">Vue 3D indisponible : ${esc(e.message)}. Utilise « 3D simple ».</div>`; }
}
document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.g3dcoupe != null) { S.cur.v3coupe = +e.target.value / 1000; if (V3) V3.coupe(S.cur.v3coupe); } });
document.addEventListener('dragstart', e => { const t = e.target.closest && e.target.closest('[data-g3dtype]'); if (t) { e.dataTransfer.setData('text/g3d', t.dataset.g3dtype); e.dataTransfer.effectAllowed = 'copy'; } });
async function avec3D(B, o, R, titre) {
  if (!S.reglages.vue3d.pdf || !window.G3D || !G3D.disponible() || !o || (o.mur === false && !(R.ren && R.ren.nappes.length)) || !(R.cal.cages.length || R.ren.nappes.length)) return B;
  try { toast('Image 3D pour le PDF…'); const url = await G3D.instantane(ctx3D(o, R), { w: 1500, h: 820, n: qual3D() === 'econome' ? 4 : 10, qualite: qual3D() }); const bl = `<div style="margin:6px 0 10px"><div style="font:700 13px Archivo,Arial;margin-bottom:4px">${esc(titre || 'Vue 3D de l’ouvrage')}</div><img src="${url}" style="width:100%;border-radius:6px" alt="Vue 3D"><div style="font-size:9px;color:#777">Image de synthèse indicative (décor d’illustration).</div></div>`; const out = B.slice(); out.splice(Math.min(1, out.length), 0, bl); return out; }
  catch (e) { console.warn('Image 3D impossible', e); return B; }
}
Object.assign(A, {
  couleur3d: x => { S.cur.couleur3d = x; },
  v3vue: x => { if (V3) V3.vue(x); return 'norender'; },
  v3decor: () => { S.cur.v3decor = !S.cur.v3decor; if (S.cur.v3decor) S.cur.v3mesure = false; },
  v3mesure: () => { S.cur.v3mesure = !S.cur.v3mesure; if (S.cur.v3mesure) S.cur.v3decor = false; },
  v3coupe: () => { S.cur.v3coupe = S.cur.v3coupe != null ? null : 0.5; },
  v3pres: () => { S.cur.v3pres = !S.cur.v3pres; if (S.cur.v3pres && V3) V3.vue('perspective'); },
  v3plein: () => { if (V3) V3.pleinEcran(); return 'norender'; },
  v3simple: () => { S.cur.v3simple = !S.cur.v3simple; },
  v3add: x => { if (!V3) return 'norender'; S.cur.v3decor = true; V3.ajouter(x); return; },
  v3act: x => { if (V3) V3.action(x); return 'norender'; },
  v3annuler: () => { if (V3) V3.annuler(); return 'norender'; },
  v3retablir: () => { if (V3) V3.retablir(); return 'norender'; },
  v3tirage: () => { const o = OU(); snap(); o.scene3d = Object.assign({}, o.scene3d, { graine: (+(o.scene3d || {}).graine || 1) + 1, objets: null }); save(); },
  v3auto: () => { const o = OU(); snap(); o.scene3d = Object.assign({}, o.scene3d, { objets: null }); save(); },
  v3vider: () => { if (V3) V3.remplacerDecor(false); },
  v3glb: async () => { if (!V3) return 'norender'; try { toast('Export 3D en cours…'); const b = await V3.exportGLB(); await saveBlob(`${slug(OU().nom)}-3d.glb`, b); } catch (e) { toast('Export impossible : ' + e.message); } return 'norender'; },
  v3photo: () => {
    if (!V3) return 'norender'; const v3 = S.reglages.vue3d;
    modal(`<h2 style="margin:0 0 8px">Rendu photo haute définition</h2><p class="small muted">Le rendu additionne plusieurs passes pour lisser les contours et adoucir les ombres, comme un appareil photo. Plus de passes = plus fin et plus long.</p>
    <div class="grid g3"><label class="f"><span>Résolution</span><select id="phEch"><option value="1" ${+v3.photoEch === 1 ? 'selected' : ''}>Taille de l’écran</option><option value="2" ${+v3.photoEch === 2 ? 'selected' : ''}>× 2 (haute définition)</option><option value="4" ${+v3.photoEch === 4 ? 'selected' : ''}>× 4 (≈ 4K)</option></select></label>
    <label class="f"><span>Passes</span><select id="phN"><option value="16" ${+v3.photoN === 16 ? 'selected' : ''}>16 (rapide)</option><option value="48" ${+v3.photoN === 48 ? 'selected' : ''}>48 (conseillé)</option><option value="128" ${+v3.photoN === 128 ? 'selected' : ''}>128 (très fin)</option></select></label>
    <label class="f"><span>Fond</span><select id="phFond"><option value="decor">Avec le décor</option><option value="blanc">Ouvrage seul, fond blanc</option><option value="transparent">Ouvrage seul, fond transparent</option></select></label></div>
    <div class="row" style="margin-top:10px"><button class="btn p" data-a="v3photoGo">Lancer le rendu</button></div><div id="phRes"></div>`);
    $('#modal .mbox').style.maxWidth = '980px'; return 'norender';
  },
  v3photoGo: async () => {
    const ech = +$('#phEch').value, n = +$('#phN').value, fond = $('#phFond').value, out = $('#phRes');
    let stop = false; out.innerHTML = `<p id="phProg" class="small">Préparation…</p><button class="btn sm ghost" id="phStop">Arrêter</button>`; $('#phStop').onclick = () => { stop = true; };
    try { const r = await V3.photo({ ech, n, fond, annule: () => stop, onProgress: t => { const p = $('#phProg'); if (p) p.innerHTML = t; } });
      const nom = `${slug(OU().nom)}-rendu-3d.${fond === 'transparent' ? 'png' : 'png'}`; RENDU3D = { url: r.url, nom };
      out.innerHTML = `<p class="small">Image ${r.w} × ${r.h} px.</p><img src="${r.url}" style="width:100%;border-radius:8px;${fond === 'transparent' ? 'background:repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/20px 20px' : ''}" alt="Rendu 3D"><div class="row" style="margin-top:8px"><button class="btn p" data-a="v3photoSave">Enregistrer l’image</button></div>`;
    } catch (e) { out.innerHTML = `<p class="small">${e.message === 'annulé' ? 'Rendu arrêté.' : 'Rendu impossible : ' + esc(e.message)}</p>`; }
    return 'norender';
  },
  v3photoSave: async () => { if (!RENDU3D) return 'norender'; const b = await (await fetch(RENDU3D.url)).blob(); await saveBlob(RENDU3D.nom, b); return 'norender'; }
});
let RENDU3D = null;


/* ================================================================ 2.3.1 — heures du jour et de la nuit */
const hhmm = h => { h = ((h % 24) + 24) % 24; const H = Math.floor(h), M = Math.round((h - H) * 60); return `${M === 60 ? H + 1 : H} h ${String(M === 60 ? 0 : M).padStart(2, '0')}`; };
function infoSoleil(o) { const sc = o.scene3d || {}, or = orient3D() || {}; const h = G3D.heureDe(sc, or); return Object.assign(G3D.soleil(or.lat || 44, or.lon != null ? or.lon : 5.4, sc.saison || 'ete', h), { h }); }
function momentNom(S, h) { const e = S.el * 180 / Math.PI; if (e < -12) return 'Nuit'; if (e < -0.8) return h < S.midi ? 'Aube (avant le lever)' : 'Crépuscule'; if (e < 8) return h < S.midi ? 'Lever du soleil' : 'Coucher du soleil'; if (Math.abs(h - S.midi) < 1.2) return 'Midi'; return h < S.midi ? 'Matin' : 'Après-midi'; }
function presetsHeure(S) { return [['Aube', S.lever - 0.45], ['Lever', S.lever + 0.2], ['Matin', S.lever + 2.5], ['Midi', S.midi], ['Après-midi', S.midi + 3], ['Coucher', S.coucher - 0.25], ['Crépuscule', S.coucher + 0.45], ['Nuit', Math.min(23.75, S.coucher + 2.5)]]; }
function heureHtml(o) {
  const S = infoSoleil(o), h = S.h;
  return `<div style="margin:2px 0 10px"><div class="row" style="justify-content:space-between;align-items:baseline"><b>Heure de la journée</b><span id="g3dheureLab" class="small"><b>${hhmm(h)}</b> · ${esc(momentNom(S, h))}</span></div>
  <input type="range" min="0" max="24" step="0.05" value="${h}" data-g3dheure style="width:100%" aria-label="Heure de la journée">
  <div class="small muted" style="display:flex;justify-content:space-between"><span>0 h</span><span>☀ lever ${hhmm(S.lever)}</span><span>midi ${hhmm(S.midi)}</span><span>coucher ${hhmm(S.coucher)} ☾</span><span>24 h</span></div>
  <div class="row" style="gap:5px;flex-wrap:wrap;margin-top:6px">${presetsHeure(S).map(([l, v]) => `<button class="btn sm ghost" data-a="v3heure" data-x="${v.toFixed(2)}">${l}</button>`).join('')}</div>
  <div class="row" style="gap:6px;margin-top:6px"><button class="btn sm" data-a="v3defile">${DEFILE ? '■ Arrêter le défilement' : '▶ Faire défiler la journée'}</button><button class="btn sm" data-a="v3planche">Planche du lever à la nuit</button></div>
  <p class="small muted" style="margin:4px 0 0">Heure légale française, à la date de la saison choisie${orient3D() && orient3D().az != null ? ', orientation réelle du mur (Visite de site)' : ' ; trace le mur dans la Visite de site pour l’orientation réelle'}.</p></div>`;
}
let DEFILE = false;
function majHeureLab(h) { const o = OU(); if (!o) return; const S = infoSoleil(o); const l = $('#g3dheureLab'); if (l) l.innerHTML = `<b>${hhmm(h)}</b> · ${esc(momentNom(S, h))}`; const r = $('[data-g3dheure]'); if (r && document.activeElement !== r) r.value = h; }
document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.g3dheure != null && V3) { const h = +e.target.value; V3.setHeure(h, true); majHeureLab(h); } });
document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.g3dheure != null && V3) { V3.setHeure(+e.target.value, false); const o = OU(); o.scene3d = V3.ctx.o.scene3d; save(); } });
Object.assign(A, {
  v3heure: x => { if (!V3) return 'norender'; const h = Math.max(0, Math.min(24, +x)); V3.setHeure(h, false); const o = OU(); o.scene3d = V3.ctx.o.scene3d; save(); majHeureLab(h); return 'norender'; },
  v3defile: () => { DEFILE = !DEFILE; if (V3) V3.defiler(DEFILE, h => majHeureLab(h)); if (!DEFILE && V3) { const o = OU(); o.scene3d = V3.ctx.o.scene3d; save(); } },
  v3planche: async () => {
    if (!V3) return 'norender'; const o = OU(), S = infoSoleil(o), h0 = S.h, L = [['Lever du soleil', S.lever + 0.2], ['Matin', S.lever + 2.5], ['Midi', S.midi], ['Après-midi', S.midi + 3], ['Coucher du soleil', S.coucher - 0.25], ['Nuit', Math.min(23.75, S.coucher + 2.5)]];
    DEFILE = false; V3.defiler(false);
    modal(`<h2 style="margin:0 0 8px">Planche du lever à la nuit</h2><p id="plProg" class="small">Préparation…</p><div id="plRes"></div>`); $('#modal .mbox').style.maxWidth = '1100px';
    const imgs = [];
    try {
      for (let i = 0; i < L.length; i++) { const p = $('#plProg'); if (p) p.textContent = `Rendu ${i + 1} / ${L.length} : ${L[i][0]} (${hhmm(L[i][1])})…`; V3.setHeure(L[i][1], false); await new Promise(r => setTimeout(r, 60)); const r = await V3.photo({ ech: 1, n: qual3D() === 'econome' ? 6 : 12, silencieux: true }); imgs.push(r); }
    } finally { V3.setHeure(h0, false); }
    const w = 640, hh = Math.round(w * imgs[0].h / imgs[0].w), cv = document.createElement('canvas'); cv.width = w * 3 + 40; cv.height = (hh + 36) * 2 + 70; const x = cv.getContext('2d');
    x.fillStyle = '#1c272b'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#fff'; x.font = '700 26px Archivo, Arial'; x.fillText(`${o.nom} — du lever à la nuit (${{ printemps: 'printemps', ete: 'été', automne: 'automne', hiver: 'hiver' }[(o.scene3d || {}).saison || 'ete']})`, 12, 38);
    for (let i = 0; i < imgs.length; i++) { const im = new Image(); im.src = imgs[i].url; await im.decode(); const cx = 10 + (i % 3) * (w + 10), cy = 60 + Math.floor(i / 3) * (hh + 36); x.drawImage(im, cx, cy, w, hh); x.fillStyle = '#fff'; x.font = '600 18px Inter, Arial'; x.fillText(`${L[i][0]} — ${hhmm(L[i][1])}`, cx + 2, cy + hh + 24); }
    const url = cv.toDataURL('image/jpeg', 0.92); RENDU3D = { url, nom: `${slug(o.nom)}-lever-a-la-nuit.jpg` };
    const p = $('#plProg'); if (p) p.textContent = 'Terminé.'; const res = $('#plRes'); if (res) res.innerHTML = `<img src="${url}" style="width:100%;border-radius:8px" alt="Planche du lever à la nuit"><div class="row" style="margin-top:8px"><button class="btn p" data-a="v3photoSave">Enregistrer la planche</button></div>`;
    return 'norender';
  }
});

}
