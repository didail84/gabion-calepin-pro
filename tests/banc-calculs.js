/* Banc d'essai des calculs de Gabion Calepin Pro — « npm test » (ou node tests/banc-calculs.js).
   A. valeurs de référence calculées à la main (Rankine, Coulomb, tables usuelles) ;
   B. double calcul : chaque résultat important refait ici par une autre méthode ;
   C. cohérence (sens de variation).
   Un seul cas faux = code de sortie 1 : la version ne peut pas être fabriquée.
   GABION_FAUX=1 fausse volontairement un cas pour vérifier que le banc le détecte. */
'use strict';
const path = require('path'), fs = require('fs');
const GE = require(path.join(__dirname, '..', 'app', 'engine.js'));
const FAUX = process.env.GABION_FAUX === '1';
let ok = 0, ko = 0; const echecs = [];
function cas(groupe, nom, obtenu, attendu, tol) {
  const bon = typeof attendu === 'number' ? Math.abs(obtenu - attendu) <= (tol == null ? 1e-9 : tol) : JSON.stringify(obtenu) === JSON.stringify(attendu);
  if (bon) ok++; else { ko++; echecs.push(`${groupe} ${nom} : obtenu ${JSON.stringify(obtenu)}, attendu ${JSON.stringify(attendu)}`); }
  console.log(`  ${bon ? '✔' : '✘'} ${groupe} ${nom}${bon ? '' : ` — obtenu ${JSON.stringify(obtenu)}, attendu ${JSON.stringify(attendu)}`}`);
}
const vrai = (g, n, c) => cas(g, n, !!c, true);
const RAD = Math.PI / 180;
const A0 = {x: 0, z: 0}, B3 = {x: 0, z: 3};
const sol = (o) => Object.assign({phi: 30, delta: 0, i: 0, gamma: 18, hw: 0}, o);

console.log('A. Poussée des terres — valeurs calculées à la main');
/* Rankine, mur vertical lisse, terrain horizontal : Ka = tan²(45 − φ/2) = 1/3 ; Pa = ½ Ka γ H² = ½ × 1/3 × 18 × 3² = 27 kN/ml */
let p;
/* poussee n'est pas exportée : on la reprend par stabilite (cas D) et on teste la formule interne par un mur type */
const src = fs.readFileSync(path.join(__dirname, '..', 'app', 'engine.js'), 'utf8');
const pousseeFn = new Function('RAD', 'polyArea', 'clipBelow', src.match(/function poussee\([\s\S]*?\n}\n/)[0] + '; return poussee;')(
  RAD,
  (P) => { let a = 0, cx = 0, cz = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], k = p.x * q.z - q.x * p.z; a += k; cx += (p.x + q.x) * k; cz += (p.z + q.z) * k; } a /= 2; return {a: Math.abs(a), cx: a ? cx / (6 * a) : 0, cz: a ? cz / (6 * a) : 0}; },
  (P, zc, below) => { const out = [], ins = (p) => below ? p.z <= zc : p.z >= zc; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ia = ins(a), ib = ins(b); if (ia) out.push(a); if (ia !== ib) { const t = (zc - a.z) / (b.z - a.z); out.push({x: a.x + t * (b.x - a.x), z: zc}); } } return out; }
);
p = pousseeFn(A0, B3, sol(), 0, 0, 0);
cas('A1', 'Rankine φ 30° H 3 m : Pa = 27,0 kN/ml', +p.Pa.toFixed(2), FAUX ? 28 : 27, 0.05);
cas('A2', 'Plan de rupture à 45° + φ/2 = 60°', p.rho, 60, 0.5);
const pq = pousseeFn(A0, B3, sol(), 10, 0, 0);
cas('A3', 'Surcharge 10 kPa : + Ka q H = 10,0 kN/ml', +(pq.Pa - p.Pa).toFixed(2), 10, 0.05);
/* Coulomb, δ = 2/3 φ = 20° : Ka = 0,297 (tables usuelles, Costet-Sanglerat) → Pa = ½ × 0,297 × 18 × 9 = 24,1 kN/ml */
const pd = pousseeFn(A0, B3, sol({delta: 2 / 3}), 0, 0, 0);
cas('A4', 'Coulomb φ 30° δ 20° : Pa ≈ 24,1 kN/ml (Ka 0,297)', +pd.Pa.toFixed(1), 24.1, 0.15);
/* Terrain en pente 10°, δ = 0 : Ka = 0,374 → Pa = ½ × 0,374 × 18 × 9 = 30,3 kN/ml */
const pi = pousseeFn(A0, B3, sol({i: 10}), 0, 0, 0);
cas('A5', 'Talus amont 10° : Pa ≈ 30,3 kN/ml (Ka 0,374)', +pi.Pa.toFixed(1), 30.3, 0.15);
cas('A6', 'Rankine φ 35° : Ka = tan²(27,5°) = 0,271 → Pa = 21,95 kN/ml', +pousseeFn(A0, B3, sol({phi: 35}), 0, 0, 0).Pa.toFixed(2), 21.95, 0.05);

console.log('\nB. Double calcul — formules de Coulomb écrites à part');
function kaCoulomb(phi, delta, i) { // mur vertical
  phi *= RAD; delta *= RAD; i *= RAD;
  const r = Math.sqrt(Math.sin(phi + delta) * Math.sin(phi - i) / (Math.cos(delta) * Math.cos(i)));
  return Math.cos(phi) ** 2 / (Math.cos(delta) * (1 + r) ** 2);
}
[[28, 0, 0], [30, 2 / 3, 0], [32, 0.5, 5], [36, 2 / 3, 15], [25, 0, 0]].forEach(([phi, dr, i]) => {
  const ka = kaCoulomb(phi, dr * phi, i), H = 2.5, pa = 0.5 * ka * 18 * H * H;
  const e = pousseeFn(A0, {x: 0, z: H}, sol({phi, delta: dr, i}), 0, 0, 0);
  cas('B1', `Coulomb φ ${phi}° δ ${Math.round(dr * phi)}° talus ${i}° : Pa = ${pa.toFixed(2)} kN/ml`, e.Pa, pa, pa * 0.003);
});

/* calepinage */
const sum = (a) => a.reduce((s, x) => s + x.l, 0);
[[1000, 200], [1050, 200], [1237, 200], [880, 150], [3000, 300]].forEach(([L, pref]) => {
  const d = GE.decompose(L, [100, 150, 200, 300, 400], pref, false);
  cas('B2', `Calepinage ${L} cm : somme des cages = longueur`, sum(d), L);
});
cas('B3', 'Calepinage 1000 cm, module 200 : 5 cages de 2 m sans coupe', GE.decompose(1000, [100, 150, 200, 300, 400], 200, false).map((x) => x.l), [200, 200, 200, 200, 200]);
const d1237 = GE.decompose(1237, [100, 150, 200, 300, 400], 200, false);
cas('B4', 'Calepinage 1237 cm : une seule cage recoupée de 37 cm', d1237.filter((x) => x.cut).map((x) => x.l), [37]);
cas('B5', 'Harpage : longueur conservée (1000 cm)', sum(GE.decompose(1000, [100, 150, 200, 300, 400], 200, true)), 1000);
cas('B6', 'Largeur 150 cm en DT : 100 + 50', GE.decomposeLargeur(150, [50, 100]).map((x) => x.w), [100, 50]);

/* quantités : volume et pierre refaits à partir de la section */
const cat = GE.defaultCatalogue(), rat = GE.defaultRatios();
['soutenement', 'berge', 'cloture', 'seuil'].forEach((t) => {
  const o = GE.newOuvrage(t, cat);
  const Q = GE.quantites(o, cat, rat);
  const V = GE.totalLength(o) / 100 * o.section.reduce((s, r) => s + r.b * r.h, 0) / 1e4;
  cas('B7', `${t} : volume de gabions = L × Σ(b × h) = ${V.toFixed(2)} m³`, Q.V, +V.toFixed(2), 0.011);
  const tp = (Q.V + Q.renoV) * rat.densiteRoche * (1 - rat.porosite) * (1 + rat.pertePierre / 100);
  cas('B8', `${t} : pierre = V × 2,6 × (1 − 0,35) × 1,05 = ${tp.toFixed(1)} t`, Q.tPierre, +tp.toFixed(1), 0.11);
  const C = GE.chiffrage(o, cat, rat, Q);
  const s = C.lignes.reduce((a, l) => a + l.total, 0);
  cas('B9', `${t} : total sec = somme des lignes`, C.sec, +s.toFixed(2), 0.011);
  const ht = s * (1 - (o.prix.coefRemise || 0) / 100) * (1 + o.prix.marge / 100);
  cas('B10', `${t} : HT = sec × (1 + marge 15 %) ; TTC = HT × 1,2`, [C.ht, C.ttc], [+ht.toFixed(2), +(ht * 1.2).toFixed(2)]);
  vrai('B11', `${t} : chaque ligne = quantité affichée × prix affiché, au centime`, C.lignes.every((l) => Math.abs(l.total - Math.round(l.qte * l.pu * 100) / 100) < 0.005));
});

console.log('\nC. Stabilité d’un mur type — vérifiée à la main');
/* Mur de 2 m : rang bas 1,5 × 1 m, rang haut 1 × 1 m aligné en façade (gradin côté terre rempli de terre).
   γ gabion = 2,6 × 0,65 × 9,81 = 16,58 kN/m³ ; sol φ 30°, δ 0, q 0 ; fondation φ 30°.
   Poussée sur le dos virtuel (x = 1,5 m, H = 2 m) : Pa = ½ × 1/3 × 18 × 4 = 12,0 kN/ml, à H/3.
   N = 16,58 × (1,5 + 1,0) + 18 × 0,5 × 1 = 50,45 kN/ml → glissement : 50,45 × tan 30° / 12 = 2,43.
   M stab = 16,58 × (1,5 × 0,75 + 1 × 0,5) + 9 × 1,25 = 38,19 ; M renv = 12 × 2/3 = 8,0 → 4,77. */
function murType(sol2, sec) {
  const o = GE.newOuvrage('soutenement', cat);
  o.fruit = 0; o.encastrement = 0; o.redans = 'interieur';
  o.section = sec || [{b: 150, h: 100, av: 0}, {b: 100, h: 100, av: 0}];
  Object.assign(o.sol, {gamma: 18, phi: 30, c: 0, i: 0, q: 0, delta: 0, phiF: 30, cF: 0, qadm: 0, hw: 0, kh: 0, kv: 0, methode: 'globale'}, sol2 || {});
  return GE.stabilite(o, cat, rat);
}
const st = murType();
const v = (n) => st.verifs.find((x) => x.nom === n);
cas('C1', 'Effort horizontal T = 12,0 kN/ml', +st.base.T.toFixed(2), 12, 0.05);
cas('C2', 'Effort normal N = 50,45 kN/ml', +st.base.N.toFixed(2), 50.45, 0.05);
cas('C3', 'Glissement : coefficient 2,43', v('Glissement sur la base').val, 2.43, 0.011);
cas('C4', 'Renversement : coefficient 4,77', v('Renversement').val, 4.77, 0.02);
const e = 1.5 / 2 - (38.19 - 8.0) / 50.45;
cas('C5', 'Excentricité e = B/2 − (Ms − Mr)/N = 0,15 m', v('Excentricité (base comprimée)').val, +e.toFixed(2), 0.011);
/* Facteurs de portance EC7 annexe D pour φ 30° : Nq = 18,40 ; Nγ = 2 (Nq − 1) tan φ = 20,09 */
const Nq = Math.exp(Math.PI * Math.tan(30 * RAD)) * Math.tan((45 + 15) * RAD) ** 2;
cas('C6', 'Facteur de portance Nq (φ 30°) = 18,40', +Nq.toFixed(2), 18.40, 0.01);
cas('C7', 'Facteur Nγ = 2 (Nq − 1) tan φ = 20,09', +(2 * (Nq - 1) * Math.tan(30 * RAD)).toFixed(2), 20.09, 0.01);

/* Cas ajoutés par la série commune (test du test du 09/12/2026) : la cohésion du sol de fondation, la largeur
   comprimée B' et la portance n'étaient pas vérifiées par des valeurs (c = 0 partout).
   Même mur, sol de fondation c' = 5 kPa : B' = B − 2e = 1,5 − 2 × 0,15 = 1,20 m ;
   glissement = (N tan φ + c B') / T = (50,45 × 0,5774 + 5 × 1,20) / 12 = (29,13 + 6,00) / 12 = 2,93. */
const stC = murType({cF: 5});
cas('C8', 'Glissement avec cohésion 5 kPa : (N tan φ + c B′) / T = 2,93', stC.verifs.find((x) => x.nom === 'Glissement sur la base').val, 2.93, 0.011);
/* Portance (Meyerhof, EC7 annexe D) du mur sans cohésion, sans encastrement, sol de fondation γF = 19 kN/m³ (valeur par défaut) :
   e = 0,75 − (38,19 − 8,0) / 50,45 = 0,1516 m → B′ = 1,5 − 2 × 0,1516 = 1,1968 m ; q réf = 50,45 / 1,1968 = 42,15 kPa ;
   inclinaison : 1 − T/N = 1 − 12 / 50,45 = 0,7621 → iγ = 0,7621³ = 0,4427 ;
   q ult = ½ γF B′ Nγ iγ = 0,5 × 19 × 1,1968 × 20,09 × 0,4427 = 101,1 kPa → coefficient 101,1 / 42,15 = 2,40 */
cas('C9', 'Portance : q ult / q réf = 2,40 (Meyerhof, B′ = 1,20 m, γF 19)', v('Portance (poinçonnement)').val, 2.40, 0.011);
/* Contrainte maximale sous la base (e = 0,1516 ≤ B/6 = 0,25) : σ = N/B (1 + 6e/B) = 50,45 / 1,5 × (1 + 0,6064) = 54,0 kPa */
cas('C10', 'Contrainte maximale sous la base σ = N/B (1 + 6e/B) = 54,0 kPa', +((v('Excentricité (base comprimée)').detail.match(/σ max = ([\d,]+)/) || [0, '0'])[1].replace(',', '.')), 54.0, 0.06);

console.log('\nD. Cohérence (sens de variation)');
const st10 = murType({q: 10});
vrai('D1', 'Une surcharge diminue le coefficient au glissement', st10.verifs[0].val < st.verifs[0].val);
const stL = murType(null, [{b: 200, h: 100, av: 0}, {b: 100, h: 100, av: 0}]);
vrai('D2', 'Une base plus large augmente le renversement', stL.verifs.find((x) => x.nom === 'Renversement').val > v('Renversement').val);
const stF = murType({phiF: 35});
vrai('D3', 'Un meilleur sol de fondation augmente le glissement', stF.verifs[0].val > st.verifs[0].val);
const stE = murType({hw: 100});
vrai('D4', 'De l’eau derrière le mur diminue le glissement', stE.verifs[0].val < st.verifs[0].val);
const o12 = GE.newOuvrage('soutenement', cat), o24 = GE.newOuvrage('soutenement', cat);
o24.segments = [{l: 2400, angle: 0}];
vrai('D5', 'Double longueur : double volume', Math.abs(GE.quantites(o24, cat, rat).V - 2 * GE.quantites(o12, cat, rat).V) < 0.02);

const res = {logiciel: 'Gabion Calepin Pro', version: GE.VERSION, date: new Date().toISOString(), ok: ko === 0, justes: ok, faux: ko, echecs};
fs.writeFileSync(path.join(__dirname, '..', 'controle-calculs.json'), JSON.stringify(res, null, 1));
console.log(`\n${ko ? '❌' : '✅'} Banc des calculs de Gabion Calepin Pro ${GE.VERSION} : ${ok} cas justes, ${ko} faux`);
process.exit(ko ? 1 : 0);
