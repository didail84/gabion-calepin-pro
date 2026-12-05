/* Gabion Calepin Pro — moteur de calcul (calepinage, quantités, grilles, stabilité, chiffrage)
   Unités internes : géométrie en cm, efforts en kN/ml, contraintes en kPa. */
(function (root) {
'use strict';
const VERSION = '2.5.0';
const RAD = Math.PI / 180;
const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100, r3 = x => Math.round(x * 1000) / 1000;
const uid = () => Math.random().toString(36).slice(2, 10);
const clone = o => JSON.parse(JSON.stringify(o));

/* ------------------------------------------------------------------ CATALOGUE */
function defaultCatalogue() {
  return {
    familles: {
      dt:   { nom: 'Gabion souple (double torsion)', court: 'Souple DT', norme: 'NF EN 10223-3', longueurs: [100,150,200,300,400], largeurs: [50,100], hauteurs: [50,100], diaph: 100, vente: 'cage' },
      es:   { nom: 'Gabion rigide (électrosoudé)', court: 'Rigide ES', norme: 'NF EN 10223-8', longueurs: [50,100,150,200,300], largeurs: [20,30,50,100], hauteurs: [30,50,100], diaph: 100, vente: 'panneaux' },
      reno: { nom: 'Matelas Reno', court: 'Matelas Reno', norme: 'NF EN 10223-3', longueurs: [300,400,500,600], largeurs: [200], hauteurs: [17,23,30], diaph: 100, vente: 'cage' },
      pl:   { nom: 'Gabion plastique recyclé', court: 'Plastique', norme: 'Fiche fabricant', longueurs: [100,200], largeurs: [30], hauteurs: [100], diaph: 100, vente: 'cage' }
    },
    produits: [
      { id: 'dt68-22', famille: 'dt', nom: 'DT 6×8 fil 2,2 Galfan', mx: 6, my: 8, fil: 2.2, lisiere: 2.7, revetement: 'Galfan (Zn-Al) classe A', kgm2: 1.15, prixM2: 4.2, fournisseur: 'Fournisseur gabions' },
      { id: 'dt810-27', famille: 'dt', nom: 'DT 8×10 fil 2,7 Galfan', mx: 8, my: 10, fil: 2.7, lisiere: 3.4, revetement: 'Galfan (Zn-Al) classe A', kgm2: 1.40, prixM2: 4.8, fournisseur: 'Fournisseur gabions' },
      { id: 'dt810-27p', famille: 'dt', nom: 'DT 8×10 fil 2,7 Galfan + PVC', mx: 8, my: 10, fil: 2.7, lisiere: 3.4, revetement: 'Galfan + PVC (NF EN 10245-2)', kgm2: 1.50, prixM2: 6.1, fournisseur: 'Fournisseur gabions' },
      { id: 'dt810-30', famille: 'dt', nom: 'DT 8×10 fil 3,0 Galfan', mx: 8, my: 10, fil: 3.0, lisiere: 3.9, revetement: 'Galfan (Zn-Al) classe A', kgm2: 1.75, prixM2: 5.6, fournisseur: 'Fournisseur gabions' },
      { id: 'dt1012-30', famille: 'dt', nom: 'DT 10×12 fil 3,0 Galfan', mx: 10, my: 12, fil: 3.0, lisiere: 3.9, revetement: 'Galfan (Zn-Al) classe A', kgm2: 1.50, prixM2: 5.0, fournisseur: 'Fournisseur gabions' },
      { id: 'es1010-4', famille: 'es', nom: 'ES 10×10 fil 4 Galfan', mx: 10, my: 10, fil: 4.0, revetement: 'Galfan 350 g/m² (NF EN 10244-2)', kgm2: 0, prixM2: 7.5, fournisseur: 'Fournisseur gabions' },
      { id: 'es510-4', famille: 'es', nom: 'ES 5×10 fil 4 Galfan', mx: 5, my: 10, fil: 4.0, revetement: 'Galfan 350 g/m² (NF EN 10244-2)', kgm2: 0, prixM2: 10.5, fournisseur: 'Fournisseur gabions' },
      { id: 'es510-45', famille: 'es', nom: 'ES 5×10 fil 4,5 Galfan', mx: 5, my: 10, fil: 4.5, revetement: 'Galfan 350 g/m² (NF EN 10244-2)', kgm2: 0, prixM2: 12.5, fournisseur: 'Fournisseur gabions' },
      { id: 'es55-4', famille: 'es', nom: 'ES 5×5 fil 4 Galfan', mx: 5, my: 5, fil: 4.0, revetement: 'Galfan 350 g/m² (NF EN 10244-2)', kgm2: 0, prixM2: 15, fournisseur: 'Fournisseur gabions' },
      { id: 'es7575-5', famille: 'es', nom: 'ES 7,5×7,5 fil 5 Galfan', mx: 7.5, my: 7.5, fil: 5.0, revetement: 'Galfan 350 g/m² (NF EN 10244-2)', kgm2: 0, prixM2: 15.5, fournisseur: 'Fournisseur gabions' },
      { id: 'es205-5', famille: 'es', nom: 'ES 20×5 fil 5 Galfan (clôture)', mx: 20, my: 5, fil: 5.0, revetement: 'Galfan 350 g/m² (NF EN 10244-2)', kgm2: 0, prixM2: 12, fournisseur: 'Fournisseur gabions' },
      { id: 'reno68-22', famille: 'reno', nom: 'Reno 6×8 fil 2,2 Galfan', mx: 6, my: 8, fil: 2.2, lisiere: 2.7, revetement: 'Galfan (Zn-Al) classe A', kgm2: 1.15, prixM2: 4.0, fournisseur: 'Fournisseur gabions' },
      { id: 'reno68-22p', famille: 'reno', nom: 'Reno 6×8 fil 2,2 Galfan + PVC', mx: 6, my: 8, fil: 2.2, lisiere: 2.7, revetement: 'Galfan + PVC', kgm2: 1.25, prixM2: 5.2, fournisseur: 'Fournisseur gabions' },
      { id: 'pl-1003', famille: 'pl', nom: 'Gabion plastique recyclé 1 × 0,3 m', mx: 5, my: 5, fil: 0, revetement: 'PEHD recyclé', kgm2: 2.2, prixM2: 0, fournisseur: 'Fabricant phyto', prixFormat: { '100x30x100': 38, '200x30x100': 70 } }
    ],
    accessoires: {
      agrafe:      { nom: 'Agrafes galva (pince pneumatique)', unite: 'u', prix: 0.04, cond: 1000, condNom: 'boîte de 1000', fournisseur: 'Fournisseur gabions' },
      agrafeInox:  { nom: 'Agrafes inox', unite: 'u', prix: 0.09, cond: 1000, condNom: 'boîte de 1000', fournisseur: 'Fournisseur gabions' },
      spirale:     { nom: 'Spirales de liaison (ES)', unite: 'u', prix: 1.6, cond: 50, condNom: 'botte de 50', fournisseur: 'Fournisseur gabions', longueurs: [30,50,100,150,200] },
      fil:         { nom: 'Fil de ligature 2,2 mm Galfan', unite: 'kg', prix: 3.2, cond: 25, condNom: 'bobine de 25 kg', fournisseur: 'Fournisseur gabions' },
      tirant:      { nom: 'Tirants / raidisseurs (crochets)', unite: 'u', prix: 0.55, cond: 100, condNom: 'paquet de 100', fournisseur: 'Fournisseur gabions' },
      tirantAngle: { nom: "Tirants d'angle (contreventement)", unite: 'u', prix: 0.7, cond: 50, condNom: 'paquet de 50', fournisseur: 'Fournisseur gabions' },
      piquet:      { nom: "Piquets d'ancrage (matelas)", unite: 'u', prix: 2.5, cond: 50, condNom: 'botte de 50', fournisseur: 'Fournisseur gabions' },
      poteau:      { nom: 'Poteaux clôture acier galva', unite: 'u', prix: 28, cond: 1, condNom: 'unité', fournisseur: 'Fournisseur clôture' },
      platine:     { nom: 'Platines + chevilles (pose sur dalle)', unite: 'u', prix: 14, cond: 1, condNom: 'unité', fournisseur: 'Fournisseur clôture' },
      geotextile:  { nom: 'Géotextile non tissé (NF EN 13251)', unite: 'm²', prix: 1.1, cond: 525, condNom: 'rouleau 5,25 × 100 m', fournisseur: 'Négoce TP' },
      drain:       { nom: 'Drain agricole Ø100 + chaussette', unite: 'ml', prix: 2.4, cond: 50, condNom: 'couronne de 50 m', fournisseur: 'Négoce TP' }
    },
    materiaux: {
      pierre:   { nom: 'Pierre de remplissage (calcaire dur, non gélif)', unite: 't', prix: 32, cond: 28, condNom: 'semi de 28 t', fournisseur: 'Carrière' },
      parement: { nom: 'Pierre de parement (face vue, choix)', unite: 't', prix: 55, cond: 28, condNom: 'semi de 28 t', fournisseur: 'Carrière' },
      beton:    { nom: 'Béton C25/30 (semelle, scellements)', unite: 'm³', prix: 145, cond: 1, condNom: 'm³', fournisseur: 'Centrale béton' },
      grave:    { nom: 'Grave 0/31,5 (assise)', unite: 't', prix: 22, cond: 28, condNom: 'semi de 28 t', fournisseur: 'Carrière' },
      drainant: { nom: 'Matériau drainant 20/40 (remblai)', unite: 't', prix: 26, cond: 28, condNom: 'semi de 28 t', fournisseur: 'Carrière' }
    }
  };
}

function defaultRatios() {
  return {
    agrafePas: 15,          // cm — pas entre agrafes sur une arête
    coefLiaison: 0.5,       // part du périmètre de contact entre cages à agrafer
    filSpires: 2.5,         // longueur de fil / longueur d'arête (ligature DT)
    filDiam: 2.2,           // mm
    tirantsParRang: 2,      // DT : tirants par cellule de 1 m et par rang
    tirantsES: 4,           // ES : tirants par m² de face vue
    piquetsM2: 1,           // matelas sur talus raide : piquets par m²
    densiteRoche: 2.6,      // t/m³
    porosite: 0.35,         // vides dans le gabion
    densiteVrac: 1.55,      // t/m³ (camion)
    pertePierre: 5,         // %
    recouvrementGeo: 15,    // %
    epDrainant: 40,         // cm de matériau drainant derrière le mur
    margeTravail: 50,       // cm de surlargeur de fouille de chaque côté
    rendementDT: 8,         // m³ posés / jour / équipe (souple, remplissage pelle + main)
    rendementES: 14,        // m³ / jour / équipe (rigide)
    rendementReno: 25,      // m² / jour / équipe (matelas)
    tauxEquipe: 950,        // € / jour équipe (3 personnes)
    pelle: 520,             // € / jour pelle + chauffeur
    fsMin: 1.5,             // coefficient de sécurité mini (glissement, renversement, stabilité générale)
    fsPortance: 3,          // coefficient mini en portance (méthode globale)
    alerteBase: true,       // alerte si base < 0,5 H
    co2Acier: 2.4,          // kgCO2e / kg acier galvanisé
    co2Pierre: 0.006,       // kgCO2e / kg pierre (extraction)
    co2Transport: 0.09,     // kgCO2e / t.km
    co2Beton: 300,          // kgCO2e / m³ béton armé (mur équivalent)
    distanceCarriere: 40    // km
  };
}

/* ------------------------------------------------------------------ OUVRAGES (préréglages) */
const TYPES = {
  soutenement: { nom: 'Mur de soutènement de talus', famille: 'dt', produit: 'dt810-27', H: 200, rangH: 100 },
  cloture:     { nom: 'Mur de clôture / muret', famille: 'es', produit: 'es510-4', H: 100, rangH: 100, largeur: 30 },
  berge:       { nom: 'Protection de berge (pied de mur + matelas)', famille: 'dt', produit: 'dt810-27', H: 200, rangH: 100 },
  revetement:  { nom: 'Revêtement de talus / fossé / canal (matelas Reno)', famille: 'reno', produit: 'reno68-22', H: 0 },
  seuil:       { nom: 'Seuil en rivière (gabions + radier)', famille: 'dt', produit: 'dt810-27', H: 150, rangH: 50 },
  bassin:      { nom: 'Bassin / phyto-épuration (plastique recyclé)', famille: 'pl', produit: 'pl-1003', H: 100, rangH: 100, largeur: 30 },
  mobilier:    { nom: 'Mobilier, banc, escalier, tête d’aqueduc', famille: 'es', produit: 'es1010-4', H: 50, rangH: 50, largeur: 50 },
  renforce:    { nom: 'Mur renforcé par géogrilles (parement gabions)', famille: 'dt', produit: 'dt810-27', H: 400, rangH: 50, largeur: 100 }
};

function sectionAuto(o, cat) {
  // Génère la section (rangs bas → haut) pour une hauteur H
  const fam = cat.familles[o.famille], H = o.H, h = o.rangH || fam.hauteurs[fam.hauteurs.length - 1];
  const rows = [];
  let n = Math.max(1, Math.round(H / h));
  const heights = [];
  if (o.mur === false || H <= 0) return rows;
  if (o.type === 'cloture' || o.type === 'bassin' || o.type === 'mobilier' || o.type === 'renforce') {
    // muret : rangs de même largeur, hauteurs combinées au plus juste
    const hs = fam.hauteurs.slice().sort((a, b) => b - a);
    decompose(H, hs, hs[0], false).sort((a, b) => b.l - a.l).forEach(p => heights.push(p.l));
    const b = o.largeur || fam.largeurs[0];
    heights.forEach(hh => rows.push({ b, h: hh, av: 0 }));
    return rows;
  }
  let rest = H; const hs = fam.hauteurs.slice().sort((a, b) => b - a);
  // rangs de hauteur h, dernier rang ajusté avec la hauteur disponible la plus proche
  while (rest > 4) { let hh = rest >= h ? h : (hs.find(x => x <= rest + 4) || hs[hs.length - 1]); heights.push(hh); rest -= hh; }
  n = heights.length;
  const k = o.ratioBase || 0.55;                     // base ≈ 0,55 H (talus horizontal) — à vérifier par le calcul
  const pas = 50, wmin = Math.min(...fam.largeurs.filter(w => w >= 50).concat([100]));
  const B = Math.max(100, Math.ceil((k * H) / pas) * pas);
  const top = Math.max(wmin, 100);
  const redanPas = o.redanPas || 0;
  for (let i = 0; i < n; i++) {
    let b = n === 1 ? B : B - (B - top) * i / (n - 1);
    b = Math.max(top, Math.round(b / pas) * pas);
    rows.push({ b, h: heights[i], av: 0 });
  }
  // redans
  const xb = rows[0].b;
  rows.forEach((r, i) => {
    if (o.redans === 'exterieur') r.av = xb - r.b;                    // face arrière droite, façade en gradins
    else if (o.redans === 'interieur') r.av = 0;                      // façade droite, arrière en gradins
    else r.av = Math.round((xb - r.b) / 2 / pas) * pas;               // mixte
    if (redanPas && o.redans === 'exterieur') r.av = Math.min(xb - r.b, i * redanPas);
  });
  return rows;
}

function newOuvrage(type, cat) {
  const t = TYPES[type] || TYPES.soutenement;
  const o = {
    id: uid(), nom: t.nom, type, mur: type !== 'revetement', famille: t.famille, produitId: t.produit,
    segments: [{ l: type === 'cloture' ? 1500 : 1200, angle: 0 }],
    modeHauteur: 'constante', H: t.H, rangH: t.rangH || 100, largeur: t.largeur || 100,
    profil: [{ x: 0, terrain: 0, tete: t.H }, { x: 1200, terrain: 0, tete: t.H }],
    redans: 'exterieur', ratioBase: 0.55, fruit: type === 'soutenement' ? 6 : 0,
    section: [],
    harpage: true, modulePref: 200, coupe: 'fin', liaison: t.famille === 'es' ? 'spirales' : (t.famille === 'pl' ? 'colliers' : 'agrafes'),
    agrafeType: 'agrafe', mutualiser: true, facesVues: type === 'cloture' || type === 'mobilier' ? 2 : 1, parement: true,
    geoArriere: type === 'soutenement' || type === 'berge', geoFond: type === 'berge' || type === 'seuil', drain: type === 'soutenement',
    fondation: { type: type === 'cloture' ? 'beton' : 'grave', ep: 20, debord: 20 }, encastrement: type === 'soutenement' ? 30 : 0,
    poteaux: { actif: type === 'cloture', entraxe: 200, ancrage: 60, pose: 'scelle' },
    reno: { actif: type === 'revetement' || type === 'berge' || type === 'seuil', produitId: 'reno68-22', ep: type === 'seuil' ? 30 : 23,
      rampant: type === 'revetement' ? 600 : 0, radier: type === 'berge' ? 400 : (type === 'seuil' ? 500 : 0), penteH: 2, vitesse: 3, sousMur: type === 'berge', debordArriere: 0 },
    sol: { gamma: 18, phi: 30, c: 0, i: 0, q: 10, delta: 0.67, gammaF: 19, phiF: 30, cF: 0, qadm: 0, hw: 0, kh: 0, kv: 0, methode: 'globale' },
    prix: { coefRemise: 0, transport: 0, marge: 15, tva: 20, jours: 0, divers: 0 },
    manuel: {}, notes: '', pose: {}, groupe: null, variante: '', retenue: false, fond: null,
    geogrille: { actif: type === 'renforce', longueur: Math.round((t.H || 300) * 0.7 / 10) * 10, espacement: t.rangH || 50, Tadm: 25, nom: 'Géogrille PEHD uniaxiale 35 kN/m', prixM2: 3.6 }
  };
  if (type === 'revetement') { o.segments = [{ l: 2000, angle: 0 }]; }
  if (type === 'seuil') { o.segments = [{ l: 800, angle: 0 }]; o.redans = 'interieur'; o.modulePref = 200; }
  if (type === 'bassin') { o.segments = [{ l: 600, angle: 0 }, { l: 400, angle: 90 }, { l: 600, angle: 90 }, { l: 400, angle: 90 }]; o.modulePref = 200; }
  if (type === 'mobilier') { o.segments = [{ l: 300, angle: 0 }]; o.modulePref = 100; }
  if (type === 'cloture') { o.modulePref = 200; o.harpage = false; }
  if (type === 'renforce') { o.segments = [{ l: 2000, angle: 0 }]; o.fruit = 0; o.geoArriere = true; o.drain = true; o.encastrement = 40; }
  o.section = sectionAuto(o, cat);
  return o;
}

/* ------------------------------------------------------------------ CALEPINAGE D'UNE LONGUEUR */
function gcd(a, b) { return b ? gcd(b, a % b) : a; }
function decompose(L, mods, pref, offset) {
  // L en cm ; mods longueurs disponibles ; pref module préféré ; offset = harpage (1re pièce demi-module)
  mods = mods.slice().sort((a, b) => b - a);
  const pieces = []; let rest = Math.round(L);
  if (rest <= 0) return pieces;
  if (offset && rest > Math.min(...mods) * 1.5) {
    const target = pref / 2;
    const m = mods.filter(x => x < rest).sort((a, b) => Math.abs(a - target) - Math.abs(b - target))[0];
    if (m && m < pref) { pieces.push({ l: m }); rest -= m; }
  }
  const step = mods.reduce(gcd);
  const n = Math.floor(rest / step);
  // DP : nombre mini de cages, puis maxi de modules préférés
  const best = new Array(n + 1).fill(null); best[0] = { c: 0, p: 0, prev: -1, m: 0 };
  for (let k = 1; k <= n; k++) {
    for (const m of mods) {
      const u = m / step; if (u > k || !best[k - u]) continue;
      const b = best[k - u], c = b.c + (m === pref ? 1 : 1.5 + 1.2 * Math.abs(m - pref) / pref), p = b.p + (m === pref ? 1 : 0);
      const cur = best[k];
      if (!cur || c < cur.c - 1e-9 || (Math.abs(c - cur.c) < 1e-9 && p > cur.p)) best[k] = { c, p, prev: k - u, m };
    }
  }
  let k = n; while (k > 0 && !best[k]) k--;
  const seq = []; let j = k; while (j > 0) { seq.push(best[j].m); j = best[j].prev; }
  // modules préférés d'abord, petits en bout
  seq.sort((a, b) => (b === pref) - (a === pref) || b - a);
  seq.forEach(m => pieces.push({ l: m }));
  const left = rest - k * step;
  if (left >= 5) {
    const from = mods.slice().sort((a, b) => a - b).find(x => x >= left) || mods[0];
    pieces.push({ l: left, cut: true, from });
  }
  return pieces;
}
function decomposeLargeur(b, widths) {
  widths = widths.slice().sort((a, b) => b - a);
  const out = []; let rest = b;
  while (rest > 2) {
    const w = widths.find(x => x <= rest + 2);
    if (!w) { out.push({ w: rest, cut: true, from: widths[widths.length - 1] }); break; }
    out.push({ w }); rest -= w;
  }
  return out;
}

/* ------------------------------------------------------------------ RANGS (constante ou profil variable) */
function totalLength(o) { return o.segments.reduce((s, g) => s + (+g.l || 0), 0); }
function interp(prof, x, key) {
  const p = prof.slice().sort((a, b) => a.x - b.x);
  if (!p.length) return 0;
  if (x <= p[0].x) return +p[0][key];
  for (let i = 1; i < p.length; i++) if (x <= p[i].x) {
    const a = p[i - 1], b = p[i], t = (x - a.x) / ((b.x - a.x) || 1);
    return +a[key] + t * (b[key] - a[key]);
  }
  return +p[p.length - 1][key];
}
function buildRows(o) {
  // Renvoie une liste de rangs : {j, z, h, intervals:[{x0,x1,b,av}]} sur la longueur développée
  if (o.mur === false || !o.section.length) return [];
  const sec = o.section;
  const L = totalLength(o);
  const rows = [];
  if (o.modeHauteur !== 'profil') {
    let z = 0;
    sec.forEach((r, j) => { rows.push({ j, z, h: r.h, intervals: [{ x0: 0, x1: L, b: r.b, av: r.av }] }); z += r.h; });
    return rows;
  }
  const h = o.rangH || sec[0].h, N = sec.length, G = 50;
  const prof = o.profil || [];
  const z0 = Math.floor(Math.min(...prof.map(p => +p.terrain), 0) / h) * h;
  const cells = [];
  for (let x = 0; x < L; x += G) {
    const x1 = Math.min(L, x + G);
    const g = Math.min(interp(prof, x, 'terrain'), interp(prof, x1, 'terrain'));
    const t = Math.max(interp(prof, x, 'tete'), interp(prof, x1, 'tete'));
    const jmin = Math.floor((g - z0 + 0.01) / h);
    const jmax = Math.max(jmin, Math.ceil((t - z0 - h * 0.2) / h) - 1);
    cells.push({ x, x1, jmin, jmax });
  }
  const jTop = Math.max(...cells.map(c => c.jmax));
  for (let j = 0; j <= jTop; j++) {
    const iv = [];
    cells.forEach(c => {
      if (j < c.jmin || j > c.jmax) return;
      const n = c.jmax - c.jmin + 1;
      const idx = Math.max(0, Math.min(N - 1, N - n + (j - c.jmin)));
      const s = sec[idx];
      const last = iv[iv.length - 1];
      if (last && last.x1 === c.x && last.b === s.b && last.av === s.av) last.x1 = c.x1;
      else iv.push({ x0: c.x, x1: c.x1, b: s.b, av: s.av });
    });
    if (iv.length) rows.push({ j, z: z0 + j * h, h, intervals: iv });
  }
  return rows;
}

/* ------------------------------------------------------------------ CALEPINAGE COMPLET */
function calepiner(o, cat) {
  const fam = cat.familles[o.famille];
  const rows = buildRows(o);
  const segs = []; let acc = 0;
  o.segments.forEach((s, i) => { segs.push({ i, x0: acc, x1: acc + (+s.l || 0), angle: +s.angle || 0 }); acc += +s.l || 0; });
  const cages = [], prevJoints = {};
  const pref = fam.longueurs.includes(+o.modulePref) ? +o.modulePref : fam.longueurs[Math.floor(fam.longueurs.length / 2)];
  rows.forEach(row => {
    row.intervals.forEach(iv => {
      segs.forEach(sg => {
        const x0 = Math.max(iv.x0, sg.x0), x1 = Math.min(iv.x1, sg.x1);
        if (x1 - x0 < 5) return;
        const key = `${sg.i}_${row.j}_${Math.round(x0)}`;
        const offset = o.harpage && (row.j % 2 === 1);
        let pieces = o.manuel && o.manuel[key] ? clone(o.manuel[key]) : decompose(x1 - x0, fam.longueurs, pref, offset);
        if (!o.manuel || !o.manuel[key]) {
          if (o.coupe === 'debut') { const c = pieces.filter(p => p.cut), r = pieces.filter(p => !p.cut); pieces = c.concat(r); }
          else if (o.coupe === 'milieu') { const c = pieces.filter(p => p.cut), r = pieces.filter(p => !p.cut); const m = Math.floor(r.length / 2); pieces = r.slice(0, m).concat(c, r.slice(m)); }
          // harpage : on choisit l'ordre des cages qui aligne le moins de joints avec le rang inférieur
          const below = prevJoints[sg.i + '_' + (row.j - 1)];
          if (o.harpage && below && below.length && pieces.length > 1) {
            const score = arr => { let x = x0, n = 0; arr.slice(0, -1).forEach(p => { x += p.l; if (below.some(b => Math.abs(b - x) < 15)) n++; }); return n; };
            const cut = pieces.filter(p => p.cut), full = pieces.filter(p => !p.cut);
            const odd = full.filter(p => p.l !== pref), main = full.filter(p => p.l === pref);
            const cands = [pieces, pieces.slice().reverse(), odd.concat(main, cut), main.slice(0, 1).concat(odd, main.slice(1), cut), cut.concat(main, odd), odd.slice(0, 1).concat(main, odd.slice(1), cut)];
            if (o.coupe === 'fin') cands.forEach((c, i) => { if (cut.length && c[c.length - 1] !== cut[cut.length - 1]) cands[i] = c.filter(p => !p.cut).concat(cut); });
            let best = pieces, bs = score(pieces);
            cands.forEach(c => { const sc = score(c); if (sc < bs) { bs = sc; best = c; } });
            pieces = best;
          }
        }
        { let xx = x0; const js = []; pieces.slice(0, -1).forEach(p => { xx += p.l; js.push(xx); }); const k2 = sg.i + '_' + row.j; prevJoints[k2] = (prevJoints[k2] || []).concat(js); }
        const strips = decomposeLargeur(iv.b, fam.largeurs);
        let x = x0;
        pieces.forEach((p, pi) => {
          let y = iv.av;
          strips.forEach((st, si) => {
            cages.push({
              id: '', seg: sg.i, j: row.j, key, pi, si, nStrips: strips.length,
              x, l: p.l, y, w: st.w, z: row.z, h: row.h,
              cut: !!(p.cut || st.cut), fromL: p.cut ? p.from : p.l, fromW: st.cut ? st.from : st.w, manuel: !!(o.manuel && o.manuel[key])
            });
            y += st.w;
          });
          x += p.l;
        });
      });
    });
  });
  // numérotation S1-R1-01
  const counters = {};
  cages.sort((a, b) => a.seg - b.seg || a.j - b.j || a.x - b.x || a.y - b.y);
  cages.forEach(c => { const k = `S${c.seg + 1}-R${c.j + 1}`; counters[k] = (counters[k] || 0) + 1; c.id = `${k}-${String(counters[k]).padStart(2, '0')}`; });
  // joints alignés (harpage)
  let jointsAlignes = 0;
  const jointsBy = {};
  cages.forEach(c => { if (c.si !== 0) return; const k = c.seg + '_' + c.j; (jointsBy[k] = jointsBy[k] || []).push(c.x); });
  Object.keys(jointsBy).forEach(k => {
    const [s, j] = k.split('_').map(Number); const below = jointsBy[s + '_' + (j - 1)]; if (!below) return;
    const xsMin = Math.min(...jointsBy[k]);
    jointsBy[k].forEach(x => { if (x === xsMin) return; if (below.some(b => Math.abs(b - x) < 10)) jointsAlignes++; });
  });
  return { rows, segs, cages, jointsAlignes, pref };
}

/* ------------------------------------------------------------------ MATELAS RENO */
// Matelas posé SOUS le mur (berge, seuil) : emprise du mur + débord arrière + tablier devant ; gabions posés et agrafés dessus.
function renoSous(o) { return !!(o.reno && o.reno.actif && o.mur !== false && o.section && o.section.length && (o.reno.sousMur ?? (o.type === 'berge'))); }
function renoEmprise(o) { if (!renoSous(o)) return 0; return Math.max(...o.section.map(r => r.av + r.b)) + (+o.reno.debordArriere || 0); }
function calepinerReno(o, cat) {
  if (!o.reno || !o.reno.actif) return { nappes: [], surface: 0 };
  const fam = cat.familles.reno, R = (+o.reno.rampant || 0) + (+o.reno.radier || 0) + renoEmprise(o);
  const L = totalLength(o), larg = fam.largeurs[0];
  const nappes = [];
  if (R <= 0 || L <= 0) return { nappes, surface: 0 };
  const cols = Math.ceil(L / larg - 0.02);
  const maxL = Math.max(...fam.longueurs), seul = fam.longueurs.slice().sort((a, b) => a - b).find(l => l >= R - 1);
  // une seule nappe (recoupée si besoin) dès que la longueur le permet : pas de bande étroite inutilisable
  const pieces = R <= maxL ? [seul >= R + 1 ? { l: R, cut: true, from: seul } : { l: seul }] : decompose(R, fam.longueurs, fam.longueurs.includes(500) ? 500 : fam.longueurs[0], false);
  for (let c = 0; c < cols; c++) {
    const w = Math.min(larg, L - c * larg); let y = 0;
    pieces.forEach((p, i) => {
      nappes.push({ id: `M${c + 1}-${i + 1}`, col: c, x: c * larg, w, y, l: p.l, ep: +o.reno.ep, cut: !!p.cut || w < larg - 2, fromL: p.cut ? p.from : p.l });
      y += p.l;
    });
  }
  return { nappes, surface: L * R / 1e4, R, L, sousMur: renoEmprise(o) };
}

/* ------------------------------------------------------------------ QUANTITÉS */
function produit(cat, id) { return cat.produits.find(p => p.id === id) || cat.produits[0]; }
function kgm2(p) {
  if (p.kgm2 > 0) return p.kgm2;
  // treillis soudé : masse = (1/sx + 1/sy) × section × 7850
  const s = Math.PI * Math.pow(p.fil / 2000, 2) * 7850; // kg/m
  return (100 / p.mx + 100 / p.my) * s;
}
function addEdge(edges, len) { if (len > 0.5) edges.push(len); }
function quantites(o, cat, ratios, cal, ren) {
  cal = cal || calepiner(o, cat); ren = ren || calepinerReno(o, cat);
  const fam = cat.familles[o.famille], prod = produit(cat, o.produitId);
  const Q = { formats: {}, panneaux: {}, panneauxKit: {}, spirales: {}, lignes: [], alertes: [] };
  let V = 0, faceVue = 0, dosArriere = 0, surfGrillage = 0, nCellules = 0, tirants = 0, tirantsAngle = 0, diaph = 0, nCoupes = 0;
  const edges = []; const faces = new Map();
  const sideIdx = {}; // stries max par rang/segment
  cal.cages.forEach(c => { const k = c.seg + '_' + c.j + '_' + c.x; sideIdx[k] = Math.max(sideIdx[k] || 0, c.si); });
  const faceKey = (t, a, b1, b2, c1, c2) => `${t}|${Math.round(a)}|${Math.round(b1)}|${Math.round(b2)}|${Math.round(c1)}|${Math.round(c2)}`;
  const addFace = (k, d1, d2, kind) => {
    const dims = [Math.round(d1), Math.round(d2)].sort((a, b) => b - a).join(' × ');
    if (!faces.has(k)) faces.set(k, { dims, kind, n: 0 });
    faces.get(k).n++;
    const kk = dims + ' cm (' + kind + ')'; Q.panneauxKit[kk] = (Q.panneauxKit[kk] || 0) + 1;
  };
  cal.cages.forEach(c => {
    const L = c.fromL, W = c.fromW, H = c.h;
    const fk = `${L}×${W}×${H}`;
    const f = Q.formats[fk] = Q.formats[fk] || { L, W, H, n: 0, coupes: 0, vol: 0 };
    f.n++; if (c.cut) { f.coupes++; nCoupes++; }
    const vol = c.l * c.w * c.h / 1e6; f.vol += vol; V += vol;
    const nd = Math.max(0, Math.ceil(c.l / fam.diaph - 0.01) - 1); diaph += nd;
    const cells = nd + 1; nCellules += cells;
    surfGrillage += (2 * (L * W + L * H + W * H) + nd * W * H) / 1e4;
    const front = c.si === 0, back = c.si === c.nStrips - 1;
    const exposedFaces = (front ? 1 : 0) + (o.facesVues === 2 && back ? 1 : 0);
    if (front) faceVue += c.l * c.h / 1e4;
    if (o.facesVues === 2 && back) faceVue += c.l * c.h / 1e4;
    if (back) dosArriere += c.l * c.h / 1e4;
    // tirants
    if (o.famille === 'dt' || o.famille === 'pl') {
      const rangs = H >= 75 ? 2 : (H >= 40 ? 1 : 0);
      // 2 tirants par cellule de 1 m et par rang (1/3 et 2/3 de la hauteur) sur chaque face vue
      if (o.famille === 'dt') tirants += exposedFaces * cells * rangs * ratios.tirantsParRang;
    } else if (o.famille === 'es') {
      tirants += exposedFaces ? Math.ceil(c.l * c.h / 1e4 * ratios.tirantsES) : 0;
    }
    // arêtes d'assemblage de la cage
    if (o.famille === 'es') {
      [L, L, L, L].forEach(e => addEdge(edges, e)); [W, W, W, W].forEach(e => addEdge(edges, e)); [H, H, H, H].forEach(e => addEdge(edges, e));
      for (let d = 0; d < nd; d++) { addEdge(edges, H); addEdge(edges, H); addEdge(edges, W); addEdge(edges, W); }
    } else {
      [H, H, H, H].forEach(e => addEdge(edges, e)); [L, L, W, W].forEach(e => addEdge(edges, e));
      for (let d = 0; d < nd; d++) { addEdge(edges, H); addEdge(edges, H); addEdge(edges, W); }
    }
    // panneaux (ES) — faces dédoublonnées si mutualisées
    if (o.famille === 'es') {
      const x0 = c.x, x1 = c.x + c.l, y0 = c.y, y1 = c.y + c.w, z0 = c.z, z1 = c.z + c.h, sx = c.seg;
      addFace(faceKey('Z' + sx, z0, x0, x1, y0, y1), c.l, c.w, 'fond/couvercle');
      addFace(faceKey('Z' + sx, z1, x0, x1, y0, y1), c.l, c.w, 'fond/couvercle');
      addFace(faceKey('Y' + sx, y0, x0, x1, z0, z1), c.l, c.h, 'face');
      addFace(faceKey('Y' + sx, y1, x0, x1, z0, z1), c.l, c.h, 'face');
      addFace(faceKey('X' + sx, x0, y0, y1, z0, z1), c.w, c.h, 'bout');
      addFace(faceKey('X' + sx, x1, y0, y1, z0, z1), c.w, c.h, 'bout');
      for (let d = 1; d <= nd; d++) addFace(faceKey('D' + sx, x0 + d * fam.diaph, y0, y1, z0, z1) + c.id, c.w, c.h, 'diaphragme');
    }
  });
  // liaisons entre cages voisines (contacts)
  const bySegRow = {};
  cal.cages.forEach(c => { const k = c.seg + '_' + c.j; (bySegRow[k] = bySegRow[k] || []).push(c); });
  let liaisonLen = 0;
  Object.values(bySegRow).forEach(list => {
    list.forEach(a => list.forEach(b => {
      if (a === b || a.id > b.id) return;
      if (Math.abs(a.x + a.l - b.x) < 1 || Math.abs(b.x + b.l - a.x) < 1) { // bout à bout
        const ov = Math.min(a.y + a.w, b.y + b.w) - Math.max(a.y, b.y); if (ov > 1) liaisonLen += (2 * ov + 2 * a.h);
      } else if (Math.abs(a.y + a.w - b.y) < 1 || Math.abs(b.y + b.w - a.y) < 1) { // côte à côte (épaisseur)
        const ov = Math.min(a.x + a.l, b.x + b.l) - Math.max(a.x, b.x); if (ov > 1) liaisonLen += (2 * ov + 2 * a.h);
      }
    }));
  });
  Object.keys(bySegRow).forEach(k => {  // rangs superposés
    const [s, j] = k.split('_').map(Number); const up = bySegRow[s + '_' + (j + 1)]; if (!up) return;
    bySegRow[k].forEach(a => up.forEach(b => {
      const ox = Math.min(a.x + a.l, b.x + b.l) - Math.max(a.x, b.x), oy = Math.min(a.y + a.w, b.y + b.w) - Math.max(a.y, b.y);
      if (ox > 1 && oy > 1) liaisonLen += 2 * ox + 2 * oy;
    }));
  });
  // angles : tirants de contreventement et liaisons
  const nAngles = o.segments.filter((s, i) => i > 0 && Math.abs(+s.angle) > 1).length;
  tirantsAngle = nAngles * cal.rows.length * (o.famille === 'es' ? 2 : 4);
  liaisonLen *= ratios.coefLiaison;
  const pas = ratios.agrafePas;
  let agrafes = 0; edges.forEach(e => { agrafes += Math.ceil(e / pas) + 1; });
  agrafes += Math.ceil(liaisonLen / pas);
  const edgeTotal = edges.reduce((s, e) => s + e, 0) + liaisonLen; // cm
  // spirales (ES)
  if (o.famille === 'es') {
    const lens = cat.accessoires.spirale.longueurs.slice().sort((a, b) => a - b);
    edges.concat([liaisonLen > 0 ? 0 : 0]).forEach(e => {
      if (!e) return; let rest = e;
      while (rest > 2) { const l = lens.find(x => x >= rest) || lens[lens.length - 1]; Q.spirales[l] = (Q.spirales[l] || 0) + 1; rest -= l; }
    });
    // liaisons entre cages : spirales de hauteur de rang
    const nb = Math.ceil(liaisonLen / 100); if (nb) { const l = lens.find(x => x >= 100) || 100; Q.spirales[l] = (Q.spirales[l] || 0) + nb; }
  }
  // panneaux mutualisés
  if (o.famille === 'es') {
    faces.forEach(f => { const kk = f.dims + ' cm (' + f.kind + ')'; Q.panneaux[kk] = (Q.panneaux[kk] || 0) + (o.mutualiser ? 1 : f.n); });
  }
  const nPanneaux = Object.values(Q.panneaux).reduce((s, n) => s + n, 0), nPanneauxKit = Object.values(Q.panneauxKit).reduce((s, n) => s + n, 0);
  if (o.famille === 'es') { // surface de treillis réelle
    surfGrillage = 0; faces.forEach(f => { const [a, b] = f.dims.split(' × ').map(Number); surfGrillage += a * b / 1e4 * (o.mutualiser ? 1 : f.n); });
  }
  // matelas
  let renoV = 0, renoS = 0, renoGrill = 0, renoDiaph = 0, renoEdges = 0;
  const renoFormats = {};
  const prodR = produit(cat, (o.reno && o.reno.produitId) || 'reno68-22');
  ren.nappes.forEach(m => {
    const k = `${m.fromL}×200×${m.ep}`; const f = renoFormats[k] = renoFormats[k] || { L: m.fromL, W: 200, H: m.ep, n: 0, coupes: 0, vol: 0 };
    f.n++; if (m.cut) f.coupes++;
    const v = m.l * m.w * m.ep / 1e6; f.vol += v; renoV += v; renoS += m.l * m.w / 1e4;
    const nd = Math.max(0, Math.ceil(m.l / 100 - 0.01) - 1); renoDiaph += nd;
    renoGrill += (2 * m.fromL * 200 + 2 * (m.fromL + 200) * m.ep + nd * 200 * m.ep) / 1e4;
    renoEdges += 2 * (m.l + m.w) + 4 * m.ep + nd * (m.w + 2 * m.ep) + (m.l + m.w); // couvercle + liaisons
  });
  if (renoEdges) { agrafes += Math.ceil(renoEdges / pas) + ren.nappes.length * 8; }
  // liaison des gabions du 1er rang sur le couvercle du matelas : bords avant et arrière + extrémités de chaque cage
  let agrafesLiaisonReno = 0;
  if (renoSous(o)) {
    const j0 = Math.min(...cal.cages.map(c => c.j)), base = cal.cages.filter(c => c.j === j0);
    const lenLiaison = base.reduce((t, c) => t + 2 * c.l + 2 * c.w, 0) * (o.famille === 'es' ? 1 : 1);
    agrafesLiaisonReno = Math.ceil(lenLiaison / pas) + base.length * 2;
    agrafes += agrafesLiaisonReno;
  }
  const piquets = (o.reno && o.reno.actif && +o.reno.penteH > 0 && +o.reno.penteH <= 2) ? Math.ceil((o.reno.rampant || 0) * totalLength(o) / 1e4 * ratios.piquetsM2) : 0;
  // matériaux
  const Lw = totalLength(o) / 100;
  const sec = o.section.length && o.mur !== false ? o.section : [{ b: 0, h: 0, av: 0 }];
  const Bbase = Math.max(...sec.map(r => r.av + r.b)) / 100;
  const Hmax = cal.rows.reduce((m, r) => Math.max(m, r.z + r.h), 0) / 100 - Math.min(0, ...cal.rows.map(r => r.z)) / 100;
  const gammaG = ratios.densiteRoche * (1 - ratios.porosite); // t/m³
  const Vtot = V + renoV;
  const tPierre = Vtot * gammaG * (1 + ratios.pertePierre / 100);
  const tParement = o.parement && (o.famille === 'dt' || o.famille === 'es') ? Math.min(faceVue * 0.3, V * 0.5) * gammaG : 0;
  const geoS = ((o.geoArriere ? dosArriere : 0) + (o.geoFond ? ((renoSous(o) ? 0 : cal.rows.filter(r => r.j === Math.min(...cal.rows.map(x => x.j))).reduce((s, r) => s + r.intervals.reduce((t, iv) => t + (iv.x1 - iv.x0) * iv.b, 0), 0) / 1e4) + renoS) : 0)) * (1 + ratios.recouvrementGeo / 100);
  const drainL = o.drain ? Lw : 0;
  const fd = o.fondation || { type: 'aucune' };
  const fondV = fd.type === 'aucune' ? 0 : Lw * (Bbase + 2 * fd.debord / 100) * fd.ep / 100;
  const deblai = Lw * (Bbase + 2 * ratios.margeTravail / 100) * ((+o.encastrement || 0) + (fd.type === 'aucune' ? 0 : +fd.ep)) / 100 + (o.type === 'soutenement' ? Lw * Hmax * Hmax * 0.3 : 0);
  const drainantV = (o.type === 'soutenement' || o.type === 'berge') ? Lw * Hmax * ratios.epDrainant / 100 : 0;
  // poteaux clôture
  let poteaux = 0, scellV = 0;
  if (o.poteaux && o.poteaux.actif) {
    o.segments.forEach((s, i) => { poteaux += Math.ceil((+s.l || 0) / o.poteaux.entraxe) + (i === 0 ? 1 : 0); });
    if (o.segments.length > 1 && Math.abs(+o.segments[0].angle) < 1) { /* tracé ouvert */ }
    poteaux *= o.facesVues === 2 ? 2 : 1;
    if (o.poteaux.pose === 'scelle') scellV = poteaux * 0.3 * 0.3 * (o.poteaux.ancrage / 100 + 0.1);
  }
  const gg = o.geogrille && o.geogrille.actif && o.mur !== false ? o.geogrille : null;
  const nNappesGeo = gg ? Math.max(1, Math.floor((Hmax * 100 - 1) / (+gg.espacement || 50))) : 0;
  const geoGrilleS = gg ? Lw * (+gg.longueur / 100) * nNappesGeo * (1 + ratios.recouvrementGeo / 100) : 0;
  const remblaiRenf = gg ? Lw * (+gg.longueur / 100) * Hmax : 0;
  const acier = surfGrillage * kgm2(prod) + renoGrill * kgm2(prodR);
  const filKg = (o.liaison === 'fil') ? edgeTotal / 100 * ratios.filSpires * Math.PI * Math.pow(ratios.filDiam / 2000, 2) * 7850 : 0;
  // granulométrie conseillée
  const mMax = Math.max(prod.mx, prod.my) * 10; // mm
  const gran = o.famille === 'reno' || (o.reno && o.reno.actif)
    ? `Matelas : ${Math.round(Math.max(prodR.mx, prodR.my) * 10 * 1.25)} à ${Math.round(Math.min(+(o.reno && o.reno.ep || 23) * 10 * 2 / 3, 150))} mm (≤ 2/3 de l'épaisseur)`
    : '';
  const granG = `${Math.round(mMax * 1.25 / 10) * 10} à ${Math.round(mMax * 2 / 10) * 10} mm (1,25 à 2 × la plus grande maille de ${mMax} mm)`;
  Object.assign(Q, {
    V: r2(V), renoV: r2(renoV), Vtot: r2(Vtot), renoS: r2(renoS), renoFormats, agrafesLiaisonReno, renoSousMur: renoSous(o), renoDiaph, nCages: cal.cages.length, nNappes: ren.nappes.length, nCoupes,
    faceVue: r2(faceVue), dosArriere: r2(dosArriere), surfGrillage: r2(surfGrillage + renoGrill), nCellules, diaph: diaph + renoDiaph,
    tirants: Math.ceil(tirants), tirantsAngle, agrafes: o.liaison === 'agrafes' || o.famille !== 'es' ? agrafes : Math.ceil(liaisonLen / pas), filKg: r1(filKg),
    edgeTotal: r1(edgeTotal / 100), piquets, nPanneaux, nPanneauxKit, gammaG: r2(gammaG),
    tPierre: r1(tPierre), m3Pierre: r1(tPierre / ratios.densiteVrac), tParement: r1(tParement), geoS: r1(geoS), drainL: r1(drainL),
    fondV: r2(fondV), fondType: fd.type, deblai: r1(deblai), drainantT: r1(drainantV * 1.7), poteaux, scellV: r2(scellV),
    nNappesGeo, geoGrilleS: r1(geoGrilleS), remblaiRenf: r1(remblaiRenf),
    acier: Math.round(acier), Lw: r2(Lw), Hmax: r2(Hmax), Bbase: r2(Bbase), granulometrie: granG, granReno: gran, nAngles
  });
  // CO2
  const co2Gab = acier * ratios.co2Acier + tPierre * 1000 * ratios.co2Pierre + tPierre * ratios.distanceCarriere * ratios.co2Transport;
  const co2Beton = V * 0.55 * ratios.co2Beton; // mur béton armé ≈ 55 % du volume d'un mur poids en gabions
  Q.co2 = Math.round(co2Gab); Q.co2Beton = Math.round(co2Beton);
  if (cal.jointsAlignes > 0) Q.alertes.push(`${cal.jointsAlignes} joint(s) vertical(aux) aligné(s) d'un rang à l'autre : activer le harpage ou modifier le rang.`);
  if (nCoupes) Q.alertes.push(`${nCoupes} cage(s) à recouper / sur mesure (repérées en rouge).`);
  if (ratios.alerteBase !== false && o.type === 'soutenement' && Bbase < 0.5 * Hmax) Q.alertes.push(`Base de ${Bbase} m pour ${Hmax} m de haut (< 0,5 H) : vérifier la stabilité.`);
  if (o.reno && o.reno.actif && o.reno.vitesse) { const vr = renoVitesse(+o.reno.ep); if (+o.reno.vitesse > vr.lim) Q.alertes.push(`Vitesse ${o.reno.vitesse} m/s > limite indicative ${vr.lim} m/s pour un matelas de ${o.reno.ep} cm.`); }
  return Q;
}

/* vitesses indicatives (valeurs fabricants usuelles, à confirmer) */
function renoVitesse(ep) {
  const t = [[17, 3.5, 4.2], [23, 4.2, 5.5], [30, 5.0, 6.4], [50, 5.8, 7.6]];
  let best = t[0]; t.forEach(r => { if (ep >= r[0]) best = r; });
  return { ep: best[0], crit: best[1], lim: best[2] };
}

/* ------------------------------------------------------------------ STABILITÉ (pré-dimensionnement) */
function rot(p, b) { const c = Math.cos(b), s = Math.sin(b); return { x: p.x * c + p.z * s, z: p.z * c - p.x * s }; }
function polyArea(P) { let a = 0, cx = 0, cz = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], k = p.x * q.z - q.x * p.z; a += k; cx += (p.x + q.x) * k; cz += (p.z + q.z) * k; } a /= 2; return { a: Math.abs(a), cx: a ? cx / (6 * a) : 0, cz: a ? cz / (6 * a) : 0 }; }
function clipBelow(P, zc, below) { // Sutherland-Hodgman sur z = zc
  const out = [], inside = p => below ? p.z <= zc : p.z >= zc;
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length];
    const ia = inside(a), ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) { const t = (zc - a.z) / (b.z - a.z); out.push({ x: a.x + t * (b.x - a.x), z: zc }); } }
  return out;
}
function poussee(A, B, s, q, kh, kv) {
  // Méthode des coins (Coulomb généralisé) — A pied du dos virtuel, B tête. s = sol. Renvoie {Pa, rho}
  const phi = s.phi * RAD, delta = s.delta * s.phi * RAD, i = s.i * RAD, gw = 9.81;
  const t = { x: B.x - A.x, z: B.z - A.z }, Lt = Math.hypot(t.x, t.z); t.x /= Lt; t.z /= Lt;
  const n = { x: -t.z, z: t.x }; // normale vers le mur
  const d = { x: n.x * Math.cos(delta) - t.x * Math.sin(delta), z: n.z * Math.cos(delta) - t.z * Math.sin(delta) };
  const zw = A.z + (s.hw || 0);
  let best = { Pa: 0, rho: 45 };
  for (let rd = 15; rd <= 80; rd += 0.5) {
    const rho = rd * RAD; if (rho <= i + 0.01) continue;
    const tr = Math.tan(rho), ti = Math.tan(i);
    // intersection de la ligne de rupture depuis A avec le terrain z = B.z + (x - B.x) ti
    const xC = (B.z - A.z - B.x * ti + A.x * tr) / (tr - ti); const C = { x: xC, z: A.z + (xC - A.x) * tr };
    if (C.x < B.x - 1e-6) continue;
    const P = [A, B, C];
    let W;
    if (s.hw > 0) { const below = polyArea(clipBelow(P, zw, true)).a, above = polyArea(clipBelow(P, zw, false)).a; W = s.gamma * above + (s.gamma + 2 - gw) * below; }
    else W = s.gamma * polyArea(P).a;
    W += q * (C.x - B.x);
    const Wv = { x: -kh * W, z: -(1 - kv) * W };
    const sv = { x: Math.cos(rho), z: Math.sin(rho) }, m = { x: -Math.sin(rho), z: Math.cos(rho) };
    const r = { x: m.x * Math.cos(phi) + sv.x * Math.sin(phi), z: m.z * Math.cos(phi) + sv.z * Math.sin(phi) };
    // -Pa d + R r = -W  → [ -d  r ] [Pa R]^T = -W
    const det = (-d.x) * r.z - r.x * (-d.z);
    if (Math.abs(det) < 1e-9) continue;
    const Pa = ((-Wv.x) * r.z - r.x * (-Wv.z)) / det;
    if (Pa > best.Pa) best = { Pa, rho: rd };
  }
  return { Pa: best.Pa, rho: best.rho, d, n, t, L: Lt };
}
function stabilite(o, cat, ratios) {
  if (o.mur === false || !o.section.length || !['soutenement', 'berge', 'seuil', 'renforce'].includes(o.type)) return null;
  const s = Object.assign({}, o.sol);
  const sec = o.section.length ? o.section : [{ b: 100, h: 100, av: 0 }];
  const beta = (+o.fruit || 0) * RAD;
  const gG = ratios.densiteRoche * (1 - ratios.porosite) * 9.81; // kN/m³
  const m = x => x / 100;
  const gg = o.geogrille && o.geogrille.actif ? o.geogrille : null;
  const Lg = gg ? m(+gg.longueur || 0) : 0;
  const xheel = m(Math.max(...sec.map(r => r.av + r.b))) + Lg;
  const H = m(sec.reduce((t, r) => t + r.h, 0));
  const rowsG = []; let z = 0;
  sec.forEach(r => { rowsG.push({ x0: m(r.av), x1: m(r.av + r.b), z0: m(z), z1: m(z + r.h) }); z += r.h; });
  const ec7 = s.methode === 'ec7';
  const gamG = ec7 ? 1.35 : 1, gamQ = ec7 ? 1.5 : 1;
  const RES = { H, B: xheel, gG: r2(gG), rows: rowsG, fruit: o.fruit || 0, methode: ec7 ? 'Eurocode 7 – approche 2 (NF P94-281)' : 'Coefficients de sécurité globaux' };
  function analyse(kRow) {
    // kRow : indice du rang de base considéré (0 = fondation ; >0 = joint interne)
    const rws = rowsG.slice(kRow), zb = rws[0].z0;
    const xToe = rws[0].x0; // pied du bloc étudié (avant rotation)
    const xh = Math.max(...rws.map(r => r.x1)) + (kRow === 0 ? Lg : 0);
    const forces = []; // {Fx,Fz,x,z,type}
    const toe0 = { x: xToe, z: zb };
    const R = p => { const q = rot({ x: p.x - toe0.x, z: p.z - toe0.z }, beta); return q; };
    rws.forEach(r => {
      const A = (r.x1 - r.x0) * (r.z1 - r.z0), W = gG * A, c = R({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });
      forces.push({ Fx: -s.kh * W, Fz: -(1 - s.kv) * W, x: c.x, z: c.z, t: 'poids', fav: true });
      const ws = (xh - r.x1); // terre sur gradins
      if (ws > 0.001) { const Wt = s.gamma * ws * (r.z1 - r.z0), ct = R({ x: (r.x1 + xh) / 2, z: (r.z0 + r.z1) / 2 }); forces.push({ Fx: -s.kh * Wt, Fz: -(1 - s.kv) * Wt, x: ct.x, z: ct.z, t: 'terre', fav: true }); }
    });
    const Hb = rws[rws.length - 1].z1 - zb;
    const A = R({ x: xh, z: zb }), B = R({ x: xh, z: rws[rws.length - 1].z1 });
    const p0 = poussee(A, B, s, 0, 0, 0), pq = poussee(A, B, s, s.q, 0, 0);
    const pe = (s.kh || s.kv) ? poussee(A, B, s, s.q, s.kh, s.kv) : null;
    const add = (P, frac, type, g) => { if (P <= 0) return; const pt = { x: A.x + (B.x - A.x) * frac, z: A.z + (B.z - A.z) * frac }; forces.push({ Fx: P * p0.d.x * g, Fz: P * p0.d.z * g, x: pt.x, z: pt.z, t: type, fav: false }); };
    add(p0.Pa, 1 / 3, 'poussée terres', gamG);
    add(pq.Pa - p0.Pa, 1 / 2, 'poussée surcharge', gamQ);
    if (pe) add(pe.Pa - pq.Pa, 0.6, 'surpoussée sismique', 1);
    if (s.hw > 0 && kRow === 0) {
      const hw = Math.min(m(s.hw), Hb), Pw = 0.5 * 9.81 * hw * hw * gamG;
      forces.push({ Fx: -Pw, Fz: 0, x: A.x, z: A.z + hw / 3, t: 'eau', fav: false });
      const Bw = Math.hypot(A.x, A.z), U = 0.5 * 9.81 * hw * Bw * gamG; // sous-pression triangulaire
      forces.push({ Fx: U * Math.sin(beta) * 0, Fz: U, x: A.x * 2 / 3, z: A.z * 2 / 3, t: 'sous-pression', fav: false });
    }
    // résultantes
    let Fx = 0, Fz = 0, Ms = 0, Mr = 0;
    forces.forEach(f => {
      Fx += f.Fx; Fz += f.Fz;
      const mz = f.x * f.Fz, mx = -f.z * f.Fx; // moment / pied, + = renversant
      [mz, mx].forEach(mm => { if (mm > 0) Mr += mm; else Ms += -mm; });
    });
    const u = { x: Math.cos(beta), z: -Math.sin(beta) }, nb = { x: Math.sin(beta), z: Math.cos(beta) };
    const N = -(Fx * nb.x + Fz * nb.z), T = -(Fx * u.x + Fz * u.z); // T > 0 : vers l'avant
    const Bw = Math.hypot(A.x, A.z);
    const sPos = N > 0 ? (Ms - Mr) / N : 0, e = Bw / 2 - sPos;
    return { forces, N, T, Ms, Mr, Bw, e, sPos, A, B, Pa: p0.Pa, Paq: pq.Pa, Pae: pe ? pe.Pa : 0, rho: pq.rho, Hb, toe0 };
  }
  const base = analyse(0);
  const phiF = s.phiF * RAD, cF = s.cF;
  const FS = +ratios.fsMin || 1.5, FSP = +ratios.fsPortance || 3;
  const Bp = Math.max(0.01, base.Bw - 2 * Math.abs(base.e));
  // glissement
  const Rg = base.N * Math.tan(phiF) + cF * Bp;
  const FSg = base.T > 0 ? Rg / base.T : 99;
  // renversement
  const FSr = base.Mr > 0 ? base.Ms / base.Mr : 99;
  // portance (EC7 annexe D)
  const Nq = Math.exp(Math.PI * Math.tan(phiF)) * Math.pow(Math.tan(Math.PI / 4 + phiF / 2), 2);
  const Nc = phiF > 0 ? (Nq - 1) / Math.tan(phiF) : 5.14, Ng = 2 * (Nq - 1) * Math.tan(phiF);
  const ratioI = base.N > 0 ? Math.max(0, 1 - base.T / (base.N + Bp * cF / Math.max(Math.tan(phiF), 1e-3))) : 0;
  const iq = Math.pow(ratioI, 2), ig = Math.pow(ratioI, 3), ic = phiF > 0 ? iq - (1 - iq) / (Nc * Math.tan(phiF)) : 1;
  const D = m(+o.encastrement || 0);
  const qult = cF * Nc * ic + s.gammaF * D * Nq * iq + 0.5 * s.gammaF * Bp * Ng * ig;
  const qref = base.N / Bp;
  const qadm = s.qadm > 0 ? s.qadm : qult / (ec7 ? 1.4 : 3);
  const FSp = qref > 0 ? (s.qadm > 0 ? s.qadm * (ec7 ? 1 : 1) / qref : qult / qref) : 99;
  const sigMax = base.e <= base.Bw / 6 ? base.N / base.Bw * (1 + 6 * base.e / base.Bw) : 2 * base.N / (3 * Math.max(0.01, base.Bw / 2 - base.e));
  const verifs = [];
  if (ec7) {
    verifs.push({ nom: 'Glissement sur la base', val: r2(Rg / 1.1 / base.T), seuil: 1, ok: Rg / 1.1 >= base.T, detail: `Hd = ${r1(base.T)} kN/ml ; Rd = N·tanφ/γR;h = ${r1(Rg / 1.1)} kN/ml (γR;h = 1,1)` });
    verifs.push({ nom: 'Portance (poinçonnement)', val: r2(s.qadm > 0 ? s.qadm / qref : qult / 1.4 / qref), seuil: 1, ok: (s.qadm > 0 ? s.qadm : qult / 1.4) >= qref, detail: `q réf = ${r1(qref)} kPa (B' = ${r2(Bp)} m) ; ${s.qadm > 0 ? 'q adm saisie = ' + s.qadm : 'q ult/1,4 = ' + r1(qult / 1.4)} kPa` });
  } else {
    verifs.push({ nom: 'Glissement sur la base', val: r2(FSg), seuil: FS, ok: FSg >= FS, detail: `T = ${r1(base.T)} kN/ml ; résistance N·tanφ + c·B' = ${r1(Rg)} kN/ml` });
    verifs.push({ nom: 'Portance (poinçonnement)', val: r2(FSp), seuil: s.qadm > 0 ? 1 : FSP, ok: FSp >= (s.qadm > 0 ? 1 : FSP), detail: `q réf = ${r1(qref)} kPa (Meyerhof, B' = ${r2(Bp)} m) ; q ult = ${r1(qult)} kPa${s.qadm > 0 ? ' ; q adm saisie = ' + s.qadm + ' kPa' : ''}` });
  }
  verifs.splice(1, 0, { nom: 'Renversement', val: r2(FSr), seuil: FS, ok: FSr >= FS, detail: `M stab = ${r1(base.Ms)} ; M renv = ${r1(base.Mr)} kN·m/ml` });
  verifs.push({ nom: 'Excentricité (base comprimée)', val: r2(base.e), seuil: r2(base.Bw / 6), ok: Math.abs(base.e) <= base.Bw / 6 + 1e-6, inverse: true, detail: `e = ${r2(base.e)} m ; B/6 = ${r2(base.Bw / 6)} m ; σ max = ${r1(sigMax)} kPa` });
  // stabilité interne (joints entre rangs) — formules usuelles des fabricants
  const gt = gG / 9.81, phiStar = 25 * gt - 10, sigAdm = (50 * gt - 30) * 9.81;
  const joints = [];
  for (let k = 1; k < rowsG.length; k++) {
    const a = analyse(k);
    const ov = Math.min(rowsG[k].x1, rowsG[k - 1].x1) - Math.max(rowsG[k].x0, rowsG[k - 1].x0);
    const fsG = a.T > 0 ? a.N * Math.tan(phiStar * RAD) / a.T : 99;
    const sig = a.N / Math.max(0.05, Math.min(ov, a.Bw - 2 * Math.abs(a.e)));
    joints.push({ niveau: r2(rowsG[k].z0), FSg: r2(fsG), sig: r1(sig), sigAdm: r1(sigAdm), ok: fsG >= 1.5 && sig <= sigAdm });
  }
  // géogrilles : traction de la nappe la plus chargée (Rankine) et ancrage
  if (gg) {
    const Sv = m(+gg.espacement || 50), Ka = Math.pow(Math.tan(Math.PI / 4 - s.phi * RAD / 2), 2);
    const Tmax = Ka * (s.gamma * H + s.q) * Sv * (ec7 ? 1.35 : 1);
    const Le = Math.max(0, Lg - (H * Math.tan(Math.PI / 4 - s.phi * RAD / 2)) * 0.3);
    const Tarr = 2 * Le * s.gamma * (H / 2) * Math.tan(s.phi * RAD) * 0.8;
    verifs.push({ nom: 'Géogrilles : rupture de la nappe', val: r1(Tmax), seuil: +gg.Tadm, ok: Tmax <= +gg.Tadm, inverse: true, detail: `T max = Ka (γ H + q) Sv = ${r1(Tmax)} kN/m ; résistance de calcul saisie ${gg.Tadm} kN/m` });
    verifs.push({ nom: 'Géogrilles : ancrage (arrachement)', val: r2(Tmax > 0 ? Tarr / Tmax : 99), seuil: FS, ok: Tarr / Math.max(Tmax, 0.01) >= FS, detail: `longueur d'ancrage utile ${r2(Le)} m ; résistance ${r1(Tarr)} kN/m` });
  }
  // stabilité générale (Bishop simplifié)
  const glob = bishop(gg ? rowsG.map(r => Object.assign({}, r, { x1: r.x1 + Lg, renf: true })) : rowsG, H, xheel, s, gG, D);
  verifs.push({ nom: 'Stabilité générale (Bishop)', val: glob ? r2(glob.F) : '—', seuil: FS, ok: glob ? glob.F >= FS : true, detail: glob ? `cercle critique : centre (${r2(glob.xc)} ; ${r2(glob.zc)}) m, rayon ${r2(glob.R)} m` : 'aucun cercle valide trouvé' });
  Object.assign(RES, { base, verifs, joints, phiStar: r1(phiStar), sigAdm: r1(sigAdm), qult: r1(qult), qref: r1(qref), Bp: r2(Bp), glob, ok: verifs.every(v => v.ok) && joints.every(j => j.ok) });
  // proposition de largeur de base
  RES.conseil = RES.ok ? 'Section satisfaisante au stade du pré-dimensionnement.' : 'Section insuffisante : élargir la base (ex. +0,5 m), ajouter un fruit de 6°, des redans côté terre, ou réduire la surcharge.';
  return RES;
}
function bishop(rowsG, H, xheel, s, gG, D) {
  const inWall = (x, z) => rowsG.some(r => x > r.x0 + 1e-6 && x < r.x1 - 1e-6 && z > r.z0 + 1e-6 && z < r.z1 - 1e-6);
  const wallTop = x => { let t = -Infinity; rowsG.forEach(r => { if (x >= r.x0 && x <= r.x1) t = Math.max(t, r.z1); }); return t; };
  const ti = Math.tan(s.i * RAD);
  const surf = x => { if (x < 0) return D; const wt = wallTop(x); if (wt > -Infinity && x <= xheel) return Math.max(wt, x >= xheel - 1e-6 ? H : wt); if (x <= xheel) return H; return Math.min(H + (x - xheel) * ti, H + 2 * H * ti + 0.0001 + (ti ? 0 : 0)); };
  const surface = x => { if (x < 0) return D; if (x <= xheel) { const wt = wallTop(x); return wt > -Infinity ? Math.max(wt, H) : H; } return H + Math.min((x - xheel), 2 * H) * ti; };
  let best = null;
  const dz = 0.1;
  const colW = (x, zb) => { let w = 0; const top = surface(x); for (let z = zb + dz / 2; z < top; z += dz) { w += (inWall(x, z) ? gG : (z < 0 ? s.gammaF : s.gamma)) * dz; } return w + (x > xheel ? s.q : 0); };
  for (let xc = -H; xc <= xheel + H; xc += Math.max(0.25, H / 8)) {
    for (let zc = H * 0.8; zc <= H * 2.6; zc += Math.max(0.25, H / 8)) {
      for (const zt of [-0.15 * H, -0.35 * H, -0.6 * H, -1.0 * H]) {
        const Rr = zc - zt; if (Rr <= 0) continue;
        // sous le mur, l'arc doit passer sous la base
        let ok = true; const xs = [];
        const n = 40, xl = xc - Rr, xr = xc + Rr;
        for (let k = 0; k <= 400; k++) { const x = xl + (xr - xl) * k / 400; const za = zc - Math.sqrt(Math.max(0, Rr * Rr - (x - xc) * (x - xc))); if (za < surface(x) - 0.01) xs.push(x); }
        if (xs.length < 4) continue;
        const x0 = xs[0], x1 = xs[xs.length - 1];
        if (x1 - x0 < 0.5 * H) continue;
        const b = (x1 - x0) / n; const sl = [];
        for (let k = 0; k < n; k++) {
          const x = x0 + (k + 0.5) * b; const za = zc - Math.sqrt(Math.max(0, Rr * Rr - (x - xc) * (x - xc)));
          if (inWall(x, za)) { ok = false; break; }
          const W = colW(x, za) * b; const sa = (x - xc) / Rr, ca = Math.sqrt(Math.max(1e-6, 1 - sa * sa));
          const phi = (za < 0 ? s.phiF : s.phi) * RAD, c = za < 0 ? s.cF : s.c;
          sl.push({ W, sa, ca, tp: Math.tan(phi), c, b });
        }
        if (!ok || !sl.length) continue;
        const drive = sl.reduce((t, q) => t + q.W * q.sa, 0); if (drive <= 0.1) continue;
        let F = 1.5;
        for (let it = 0; it < 30; it++) { let res = 0; sl.forEach(q => { const ma = q.ca + q.sa * q.tp / F; res += (q.c * q.b + q.W * q.tp) / Math.max(ma, 0.2); }); const Fn = res / drive; if (Math.abs(Fn - F) < 1e-4) { F = Fn; break; } F = Fn; }
        if (F > 0 && (!best || F < best.F)) best = { F, xc, zc, R: Rr, x0, x1 };
      }
    }
  }
  return best;
}

/* ------------------------------------------------------------------ CHIFFRAGE */
function prixCage(cat, prod, f) {
  const k = `${f.L}x${f.W}x${f.H}`;
  if (prod.prixFormat && prod.prixFormat[k] != null) return +prod.prixFormat[k];
  const nd = Math.max(0, Math.ceil(f.L / 100 - 0.01) - 1);
  return (2 * (f.L * f.W + f.L * f.H + f.W * f.H) + nd * f.W * f.H) / 1e4 * prod.prixM2;
}
function chiffrage(o, cat, ratios, Q) {
  const prod = produit(cat, o.produitId), prodR = produit(cat, (o.reno && o.reno.produitId) || 'reno68-22');
  const A = cat.accessoires, M = cat.materiaux, lignes = [];
  const add = (lot, des, qte, unite, pu, art) => { if (qte > 0.0001) lignes.push({ lot, des, qte: r2(qte), unite, pu: r2(pu), total: r2(r2(qte) * r2(pu)), art: art || null }); }; // total = quantité affichée × prix affiché (au centime)
  if (o.famille === 'es') {
    Object.entries(Q.panneaux).forEach(([k, n]) => { const [a, b] = k.split(' cm')[0].split(' × ').map(Number); add('Fournitures gabions', `Panneau ${k} — ${prod.nom}`, n, 'u', a * b / 1e4 * prod.prixM2, 'panneau'); });
  } else {
    Object.values(Q.formats).forEach(f => add('Fournitures gabions', `Gabion ${f.L / 100}×${f.W / 100}×${f.H / 100} m — ${prod.nom}${f.coupes ? ' (dont ' + f.coupes + ' à recouper)' : ''}`, f.n, 'u', prixCage(cat, prod, f), 'cage'));
  }
  Object.values(Q.renoFormats || {}).forEach(f => add('Fournitures gabions', `Matelas Reno ${f.L / 100}×2×${f.H / 100} m — ${prodR.nom}`, f.n, 'u', prixCage(cat, prodR, f), 'reno'));
  const ag = A[o.agrafeType] || A.agrafe;
  if (Q.agrafes && (o.liaison === 'agrafes' || o.famille !== 'es')) add('Accessoires', ag.nom, Q.agrafes, 'u', ag.prix, o.agrafeType || 'agrafe');
  Object.entries(Q.spirales || {}).forEach(([l, n]) => add('Accessoires', `Spirale ${l} cm`, n, 'u', A.spirale.prix * (+l / 100 + 0.3), 'spirale'));
  if (Q.filKg) add('Accessoires', A.fil.nom, Q.filKg, 'kg', A.fil.prix, 'fil');
  if (Q.tirants) add('Accessoires', A.tirant.nom, Q.tirants, 'u', A.tirant.prix, 'tirant');
  if (Q.tirantsAngle) add('Accessoires', A.tirantAngle.nom, Q.tirantsAngle, 'u', A.tirantAngle.prix, 'tirantAngle');
  if (Q.piquets) add('Accessoires', A.piquet.nom, Q.piquets, 'u', A.piquet.prix, 'piquet');
  if (Q.poteaux) { add('Clôture', A.poteau.nom, Q.poteaux, 'u', A.poteau.prix, 'poteau'); if (o.poteaux.pose === 'platine') add('Clôture', A.platine.nom, Q.poteaux, 'u', A.platine.prix, 'platine'); }
  add('Matériaux', M.pierre.nom + ` (${Q.granulometrie.split(' (')[0]})`, Q.tPierre - Q.tParement, 't', M.pierre.prix, 'pierre');
  if (Q.tParement) add('Matériaux', M.parement.nom, Q.tParement, 't', M.parement.prix, 'parement');
  if (Q.geoS) add('Matériaux', A.geotextile.nom, Q.geoS, 'm²', A.geotextile.prix, 'geotextile');
  if (Q.drainL) add('Matériaux', A.drain.nom, Q.drainL, 'ml', A.drain.prix, 'drain');
  if (Q.drainantT) add('Matériaux', M.drainant.nom, Q.drainantT, 't', M.drainant.prix, 'drainant');
  if (Q.fondV) { if (Q.fondType === 'beton') add('Matériaux', M.beton.nom + ' — semelle', Q.fondV, 'm³', M.beton.prix, 'beton'); else add('Matériaux', M.grave.nom + ' — assise', Q.fondV * 2.1, 't', M.grave.prix, 'grave'); }
  if (Q.scellV) add('Matériaux', M.beton.nom + ' — scellements poteaux', Q.scellV, 'm³', M.beton.prix, 'beton');
  if (Q.geoGrilleS) { add('Géogrilles', `${o.geogrille.nom} — ${Q.nNappesGeo} nappes de ${r2(o.geogrille.longueur / 100)} m`, Q.geoGrilleS, 'm²', +o.geogrille.prixM2, 'geogrille'); add('Géogrilles', M.drainant.nom + ' — remblai renforcé compacté', Q.remblaiRenf * 1.9, 't', M.drainant.prix, 'drainant'); }
  // main-d'œuvre & engins
  const rend = o.famille === 'es' ? ratios.rendementES : ratios.rendementDT;
  const joursPose = Q.V / rend + (Q.renoS ? Q.renoS / ratios.rendementReno : 0);
  const joursTerr = Q.deblai / 120 + (Q.fondV ? 0.5 : 0) + (Q.drainantT ? Q.drainantT / 150 : 0) + (Q.remblaiRenf ? Q.remblaiRenf / 60 : 0);
  const jours = Math.max(0.5, Math.ceil((joursPose + joursTerr) * 2) / 2) + (+o.prix.jours || 0);
  add("Main-d'œuvre", `Équipe de pose (rendement ${rend} m³/j${Q.renoS ? ', matelas ' + ratios.rendementReno + ' m²/j' : ''})`, Math.ceil(joursPose * 2) / 2, 'j', ratios.tauxEquipe);
  add("Main-d'œuvre", 'Terrassement, fondation, remblai', Math.ceil(joursTerr * 2) / 2, 'j', ratios.tauxEquipe * 0.6);
  add('Engins', 'Pelle + chauffeur (remplissage, terrassement)', jours, 'j', ratios.pelle);
  // aléas et plus-values (avant-projet)
  const al = o.aleas || {};
  if (al.roche && al.roche.on) add('Aléas et plus-values', 'Plus-value terrassement en terrain rocheux (BRH)', +al.roche.qte || Q.deblai, 'm³', +al.roche.pu || 35);
  if (al.nappe && al.nappe.on) add('Aléas et plus-values', 'Rabattement de nappe / pompage (pompe + surveillance)', +al.nappe.jours || 3, 'j', +al.nappe.pu || 180);
  if (al.arbres && al.arbres.on) add('Aléas et plus-values', 'Abattage, dessouchage et évacuation d’arbres', +al.arbres.n || 1, 'u', +al.arbres.pu || 350);
  if (al.evac && al.evac.on) add('Aléas et plus-values', 'Évacuation des déblais en décharge', +al.evac.m3 || Q.deblai, 'm³', +al.evac.pu || 28);
  if (al.reseaux && al.reseaux.on) add('Aléas et plus-values', 'Repérage et protection des réseaux (DT-DICT, sondages)', 1, 'forfait', +al.reseaux.pu || 450);
  if (+o.prix.transport) add('Divers', 'Transport / livraison', 1, 'forfait', +o.prix.transport);
  if (+o.prix.divers) add('Divers', 'Divers (installation de chantier, etc.)', 1, 'forfait', +o.prix.divers);
  if (al.acces && al.acces.on) { const mo = lignes.filter(l => l.lot === "Main-d'œuvre" || l.lot === 'Engins').reduce((s, l) => s + l.total, 0); add('Aléas et plus-values', `Accès difficile : majoration main-d’œuvre et engins ${+al.acces.pct || 15} %`, 1, 'forfait', mo * (+al.acces.pct || 15) / 100); }
  if (al.imprevus && al.imprevus.on) { const t = lignes.reduce((s, l) => s + l.total, 0); add('Aléas et plus-values', `Provision pour imprévus ${+al.imprevus.pct || 5} %`, 1, 'forfait', t * (+al.imprevus.pct || 5) / 100); }
  const sec = lignes.reduce((s, l) => s + l.total, 0);
  const remise = sec * (+o.prix.coefRemise || 0) / 100;
  const ht = (sec - remise) * (1 + (+o.prix.marge || 0) / 100);
  const tva = ht * (+o.prix.tva || 0) / 100;
  const planning = [
    { tache: 'Implantation, terrassement, fouille', j: r1(Math.max(0.5, Q.deblai / 120)) },
    { tache: 'Fondation (assise / semelle) et géotextile', j: Q.fondV || Q.geoS ? r1(Math.max(0.5, (Q.fondV ? 0.5 : 0) + Q.geoS / 600)) : 0 },
    ...(Q.renoSousMur ? [{ tache: 'Matelas Reno sous le mur et tablier (posés, remplis, fermés)', j: r1(Q.renoS / ratios.rendementReno) }] : []),
    { tache: Q.renoSousMur ? 'Montage des cages, pose et agrafage sur le matelas' : 'Montage et pose des cages, ligature', j: r1(Q.V / rend * 0.35) },
    { tache: 'Remplissage par couches de 1/3 avec tirants', j: r1(Q.V / rend * 0.65) },
    ...(Q.renoSousMur ? [] : [{ tache: 'Matelas Reno', j: Q.renoS ? r1(Q.renoS / ratios.rendementReno) : 0 }]),
    { tache: 'Drain, remblai drainant, compactage', j: Q.drainantT || Q.drainL ? r1(Math.max(0.5, Q.drainantT / 150)) : 0 },
    { tache: 'Clôture : poteaux, scellements', j: Q.poteaux ? r1(Math.max(0.5, Q.poteaux / 20)) : 0 },
    { tache: 'Géogrilles et remblai renforcé', j: Q.remblaiRenf ? r1(Math.max(0.5, Q.remblaiRenf / 60)) : 0 }
  ].filter(t => t.j > 0);
  return { lignes, sec: r2(sec), remise: r2(remise), ht: r2(ht), tva: r2(tva), ttc: r2(ht + tva), jours, planning };
}
function commande(cat, lignes) {
  const items = {};
  const src = Object.assign({ geogrille: { fournisseur: 'Négoce TP', cond: 200, condNom: 'rouleau de 200 m²' } }, cat.accessoires, cat.materiaux);
  lignes.forEach(l => {
    if (!l.art) return;
    const a = src[l.art];
    const four = a ? a.fournisseur : 'Fournisseur gabions';
    const cond = a ? a.cond : 1, condNom = a ? a.condNom : 'unité';
    (items[four] = items[four] || []).push({ des: l.des, qte: l.qte, unite: l.unite, cond, condNom, nCond: Math.ceil(l.qte / cond - 1e-9), cmd: Math.ceil(l.qte / cond - 1e-9) * cond });
  });
  return items;
}

/* ------------------------------------------------------------------ DXF */
function dxf(o, cat, cal) {
  const L = []; const p = (...a) => L.push(...a.map(String));
  p('0', 'SECTION', '2', 'ENTITIES');
  const line = (x1, y1, x2, y2, layer) => p('0', 'LINE', '8', layer, '10', r3(x1), '20', r3(y1), '30', 0, '11', r3(x2), '21', r3(y2), '31', 0);
  const txt = (x, y, h, t, layer) => p('0', 'TEXT', '8', layer, '10', r3(x), '20', r3(y), '30', 0, '40', h, '1', t);
  const rect = (x, y, w, h, layer) => { line(x, y, x + w, y, layer); line(x + w, y, x + w, y + h, layer); line(x + w, y + h, x, y + h, layer); line(x, y + h, x, y, layer); };
  // élévation développée (m), plan décalé dessous
  cal.cages.filter(c => c.si === 0).forEach(c => { rect(c.x / 100, c.z / 100, c.l / 100, c.h / 100, c.cut ? 'GABION_COUPE' : 'GABION'); txt(c.x / 100 + 0.05, c.z / 100 + 0.05, 0.08, c.id, 'NUMEROS'); });
  // plan (rang de base)
  let ox = 0, oy = -3, ang = 0;
  const jmin = Math.min(...cal.cages.map(c => c.j));
  cal.segs.forEach((sg, i) => {
    ang += (+o.segments[i].angle || 0) * RAD; const ca = Math.cos(ang), sa = Math.sin(ang);
    cal.cages.filter(c => c.seg === i && c.j === jmin).forEach(c => {
      const P = [[c.x - sg.x0, c.y], [c.x - sg.x0 + c.l, c.y], [c.x - sg.x0 + c.l, c.y + c.w], [c.x - sg.x0, c.y + c.w]].map(([u, v]) => [ox + (u * ca + v * sa) / 100, oy + (u * sa - v * ca) / 100]);
      for (let k = 0; k < 4; k++) line(P[k][0], P[k][1], P[(k + 1) % 4][0], P[(k + 1) % 4][1], 'PLAN');
    });
    ox += (sg.x1 - sg.x0) / 100 * ca; oy += (sg.x1 - sg.x0) / 100 * sa;
  });
  p('0', 'ENDSEC', '0', 'EOF');
  return L.join('\r\n');
}

/* caractéristiques indicatives des sols (pré-dimensionnement, à confirmer par étude G2) */
const SOLS = {
  argile:  { nom: 'Argile', gamma: 19, phi: 22, c: 5, drain: true },
  limon:   { nom: 'Limon / terre végétale', gamma: 18, phi: 27, c: 2, drain: true },
  sable:   { nom: 'Sable', gamma: 18, phi: 32, c: 0, drain: false },
  grave:   { nom: 'Grave / cailloux', gamma: 20, phi: 36, c: 0, drain: false },
  roche:   { nom: 'Roche altérée / rocher', gamma: 22, phi: 40, c: 10, drain: false },
  remblai: { nom: 'Remblai hétérogène', gamma: 17, phi: 28, c: 0, drain: true }
};
const KH_ZONE = { 1: 0, 2: 0.04, 3: 0.07, 4: 0.1, 5: 0.15 };
const API = { renoSous, renoEmprise, VERSION, SOLS, KH_ZONE, defaultCatalogue, defaultRatios, TYPES, newOuvrage, sectionAuto, decompose, decomposeLargeur, buildRows, calepiner, calepinerReno, quantites, stabilite, chiffrage, commande, renoVitesse, produit, kgm2, dxf, totalLength, uid, clone, r1, r2 };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.GE = API;
})(this);
