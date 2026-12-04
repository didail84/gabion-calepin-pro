// Modèles du décor : personnages, végétaux, animaux, véhicules, mobilier (géométrie procédurale, matériaux PBR)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from './textures.js';

const MC = new Map();
export function mat(color, rough = 0.7, metal = 0, extra = {}) {
  const tx = extra.map || extra.normalMap, k = color + '|' + rough + '|' + metal + '|' + (tx ? '' : JSON.stringify(extra));
  if (!tx && MC.has(k)) return MC.get(k);
  const m = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, extra)); if (!tx) MC.set(k, m); return m;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function mesh(g, m, sh = true) { const o = new THREE.Mesh(g, m); o.castShadow = sh; o.receiveShadow = true; return o; }
function at(o, x, y, z, rx = 0, ry = 0, rz = 0, s) { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); if (s) Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); return o; }
// segment arrondi entre deux points
function limb(a, b, r, m) {
  const d = new THREE.Vector3().subVectors(b, a), L = d.length();
  const o = mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, L), 4, 10), m);
  o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o;
}
function box(w, h, d, m, r = 0.02) { return mesh(r > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)) : new THREE.BoxGeometry(w, h, d), m); }
function blob(r, seed, amp = 0.25, det = 3, sy = 1) { // sphère bosselée (feuillage, laine, rochers)
  const g = new THREE.IcosahedronGeometry(r, det), p = g.attributes.position, n = T.noise3(seed), v = new THREE.Vector3();
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const k = 1 + amp * (n(v.x * 2.2 / r + seed, v.y * 2.2 / r, v.z * 2.2 / r) + 0.5 * n(v.x * 5 / r, v.y * 5 / r + 7, v.z * 5 / r));
    v.multiplyScalar(k); v.y *= sy; p.setXYZ(i, v.x, v.y, v.z);
    const ao = 0.55 + 0.45 * Math.min(1, Math.max(0, (v.y / (r * sy) + 1) / 1.6)); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
const R = (seed) => T.rng(seed * 7919 + 13);
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];

// ------------------------------------------------------------- PERSONNAGES
const PEAUX = ['#f1c7a5', '#e0ac85', '#c68b62', '#8d5a3b', '#f4d2b8'];
const CHEVEUX = ['#2b1d14', '#5a3a22', '#a8743c', '#d9b56a', '#7a7a7a', '#141414'];
const HAUTS = ['#3b5b8c', '#b03a2e', '#e8e4da', '#2f6b4f', '#d79a2b', '#6d4c8d', '#1f2a36', '#c96f8a'];
const BAS = ['#2c3e5c', '#3a3a3a', '#6b5844', '#1f2a44', '#8a8f96', '#c8b89a'];
export function personne(o = {}) {
  const r = R(o.seed || 1), g = new THREE.Group(), enf = !!o.enfant, ouv = !!o.ouvrier;
  const H = (enf ? 1.05 + r() * 0.3 : 1.62 + r() * 0.22), k = H / 1.75;
  const peau = mat(pick(r, PEAUX), 0.6), haut = mat(ouv ? '#e86a1c' : pick(r, HAUTS), 0.85), bas = mat(ouv ? '#2f3b46' : pick(r, BAS), 0.9), chaus = mat(ouv ? '#3a2a1c' : pick(r, ['#222', '#eee', '#5a4030', '#334']), 0.6);
  const marche = o.pose === 'marche' || (o.pose == null && r() < 0.4), sw = marche ? 0.32 : 0.04;
  const hip = 0.92 * k, sh = 1.42 * k, legR = 0.065 * k, armR = 0.047 * k;
  // jambes
  for (const s of [-1, 1]) {
    const a = s * sw; const knee = V(s * 0.1 * k, 0.5 * k, Math.sin(a) * 0.22 * k), foot = V(s * 0.1 * k, 0.09 * k, Math.sin(a) * 0.44 * k);
    g.add(limb(V(s * 0.1 * k, hip, 0), knee, legR * 1.1, bas), limb(knee, foot, legR, bas));
    g.add(at(box(0.11 * k, 0.08 * k, 0.26 * k, chaus, 0.03), foot.x, 0.04 * k, foot.z + 0.05 * k));
  }
  // bassin + tronc
  g.add(at(mesh(new THREE.CapsuleGeometry(0.16 * k, 0.08 * k, 4, 12), bas), 0, hip + 0.02 * k, 0, 0, 0, Math.PI / 2, [1, 0.95, 0.75]));
  const tr = at(mesh(new THREE.CapsuleGeometry(0.17 * k, 0.32 * k, 4, 14), haut), 0, (hip + sh) / 2 + 0.03 * k, 0, 0, 0, 0, [1.12, 1, 0.72]); g.add(tr);
  if (ouv) { // gilet haute visibilité
    const gil = at(mesh(new THREE.CapsuleGeometry(0.178 * k, 0.26 * k, 4, 14), mat('#d4ff2a', 0.5, 0, { emissive: '#3a4a00' })), 0, (hip + sh) / 2 + 0.06 * k, 0, 0, 0, 0, [1.15, 1, 0.76]); g.add(gil);
    g.add(at(box(0.36 * k, 0.03 * k, 0.28 * k, mat('#c9ccd0', 0.3, 0.6), 0.01), 0, (hip + sh) / 2 - 0.02 * k, 0));
  }
  // bras
  for (const s of [-1, 1]) {
    const a = -s * sw * 0.9, sP = V(s * 0.22 * k, sh - 0.04 * k, 0), el = V(s * 0.25 * k, sh - 0.32 * k, Math.sin(a) * 0.16 * k), ha = V(s * 0.24 * k, sh - 0.6 * k, Math.sin(a) * 0.3 * k + 0.04 * k);
    g.add(limb(sP, el, armR * 1.15, haut), limb(el, ha, armR, o.manches === false ? peau : haut));
    g.add(at(mesh(new THREE.SphereGeometry(0.045 * k, 10, 8), peau), ha.x, ha.y - 0.04 * k, ha.z));
  }
  // cou, tête, cheveux
  g.add(limb(V(0, sh, 0), V(0, sh + 0.08 * k, 0), 0.05 * k, peau));
  const tete = at(mesh(new THREE.SphereGeometry(0.105 * k * (enf ? 1.18 : 1), 20, 16), peau), 0, sh + 0.2 * k, 0.01, 0, 0, 0, [0.9, 1.08, 1]); g.add(tete);
  g.add(at(mesh(new THREE.SphereGeometry(0.012 * k, 6, 5), mat('#2a1d16', 0.4)), -0.035 * k, sh + 0.215 * k, 0.098 * k), at(mesh(new THREE.SphereGeometry(0.012 * k, 6, 5), mat('#2a1d16', 0.4)), 0.035 * k, sh + 0.215 * k, 0.098 * k));
  if (ouv) {
    const c = mesh(new THREE.SphereGeometry(0.125 * k, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(r() < 0.5 ? '#f2c400' : '#f4f4f0', 0.35)); g.add(at(c, 0, sh + 0.24 * k, 0.01, 0, 0, 0, [1, 0.85, 1.08]));
    g.add(at(mesh(new THREE.CylinderGeometry(0.15 * k, 0.15 * k, 0.012 * k, 24), c.material), 0, sh + 0.245 * k, 0.03 * k, 0, 0, 0, [1, 1, 1.05]));
  } else {
    const long = !enf && r() < 0.45; const chev = mat(pick(r, CHEVEUX), 0.75);
    g.add(at(mesh(new THREE.SphereGeometry(0.113 * k, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), chev), 0, sh + 0.215 * k, -0.005, -0.25, 0, 0, [0.95, 1.08, 1.05]));
    if (long) g.add(at(mesh(new THREE.CapsuleGeometry(0.09 * k, 0.14 * k, 4, 10), chev), 0, sh + 0.11 * k, -0.06 * k, 0.1, 0, 0, [1.1, 1, 0.6]));
    if (r() < 0.15) g.add(at(mesh(new THREE.CylinderGeometry(0.12 * k, 0.12 * k, 0.03 * k, 20), mat('#2d3a4a', 0.8)), 0, sh + 0.3 * k, 0.02 * k));
  }
  g.userData.h = H; return g;
}

// ------------------------------------------------------------- VÉGÉTAUX
function cartes(nb, centre, rx, ry, rz, taille, r, opts = {}) { // nuage de cartes de feuillage croisées
  const gs = []; const q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < nb; i++) {
    let x, y, z; do { x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1; } while (x * x + y * y + z * z > 1);
    const s = taille * (0.7 + r() * 0.6);
    for (let k = 0; k < 2; k++) { const g = new THREE.PlaneGeometry(s, s); e.set((r() - 0.5) * 1.2, r() * 6.28 + k * Math.PI / 2, (r() - 0.5) * 0.6); g.applyQuaternion(q.setFromEuler(e)); if (opts.pend) g.translate(0, -s * 0.35, 0); g.translate(centre.x + x * rx, centre.y + y * ry, centre.z + z * rz);
      const sh = 0.55 + 0.45 * (y + 1) / 2, col = new Float32Array(4 * 3).fill(sh); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); gs.push(g); }
  }
  return mergeGeometries(gs);
}
function feuillageMat(tx, color = '#ffffff') {
  const m = new THREE.MeshStandardMaterial({ map: tx.map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, vertexColors: true, color });
  return m;
}
function feuillageMesh(g, m) { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; o.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.map, alphaTest: 0.45 }); return o; }
export function arbre(o = {}) {
  const r = R(o.seed || 3), g = new THREE.Group(), kind = o.kind || 'feuillu', saison = o.saison || 'ete';
  const H = o.h || (kind === 'sapin' ? 8 + r() * 6 : kind === 'saule' ? 6 + r() * 3 : 6 + r() * 5);
  const bk = T.bark(), trM = new THREE.MeshStandardMaterial({ map: bk.map, normalMap: bk.normalMap, roughness: 0.95, color: kind === 'bouleau' ? '#e8e4dc' : '#ffffff' });
  bk.map.repeat.set(1, 3);
  if (kind === 'sapin') {
    g.add(at(mesh(new THREE.CylinderGeometry(0.06 * H / 8, 0.22 * H / 8, H, 10), trM), 0, H / 2, 0));
    const lc = T.leafCard(saison, 'sapin'), fm = feuillageMat(lc, '#d8e0d0'); const gs = [];
    const nw = 14; for (let w = 0; w < nw; w++) { const t = w / nw, y = H * (0.18 + t * 0.8), L = (1 - t) * H * 0.3 + 0.4, nb = 7 + Math.floor((1 - t) * 5);
      for (let i = 0; i < nb; i++) { const a = i / nb * 6.28 + r() * 0.5 + w, tilt = -0.3 - r() * 0.35, sh = 0.45 + 0.55 * t;
        for (const rx of [0, Math.PI / 2]) { const pg = new THREE.PlaneGeometry(L, L * 0.6); pg.translate(L / 2, 0, 0); pg.rotateX(rx); pg.rotateZ(tilt); pg.rotateY(a); pg.translate(0, y, 0); pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(sh), 3)); gs.push(pg); } } }
    g.add(feuillageMesh(mergeGeometries(gs), fm));
    g.add(at(mesh(new THREE.ConeGeometry(H * 0.11, H * 0.75, 10), mat('#1a2c1c', 1)), 0, H * 0.55, 0));
  } else {
    const tH = kind === 'saule' ? H * 0.36 : H * 0.42, tR = 0.1 + H * 0.022;
    const tg = new THREE.CylinderGeometry(tR * 0.55, tR, tH, 12, 6); const tp = tg.attributes.position, nz = T.noise3(o.seed || 2); for (let j = 0; j < tp.count; j++) { const y = tp.getY(j); tp.setX(j, tp.getX(j) + nz(0, y * 0.8, 1) * 0.1); tp.setZ(j, tp.getZ(j) + nz(3, y * 0.8, 0) * 0.1); } tg.computeVertexNormals();
    g.add(at(mesh(tg, trM), 0, tH / 2, 0));
    const cr = kind === 'saule' ? H * 0.36 : H * 0.3, cy = tH + cr * 0.75;
    const nb = 4 + Math.floor(r() * 3); for (let i = 0; i < nb; i++) { const a = i / nb * 6.28 + r(), e1 = V(Math.cos(a) * cr * 0.55, tH + cr * (0.3 + r() * 0.5), Math.sin(a) * cr * 0.55), e2 = e1.clone().multiply(V(1.5, 1, 1.5)).add(V(0, cr * 0.4, 0)); g.add(limb(V(0, tH * 0.9, 0), e1, tR * 0.32, trM), limb(e1, e2, tR * 0.18, trM)); }
    if (!(saison === 'hiver' && kind !== 'sapin')) {
      const lc = T.leafCard(saison, kind === 'saule' ? 'saule' : kind === 'bouleau' ? 'bouleau' : 'feuillu'), fm = feuillageMat(lc);
      const nCards = kind === 'saule' ? 220 : 170;
      g.add(feuillageMesh(cartes(nCards, V(0, cy, 0), cr, cr * (kind === 'saule' ? 0.9 : 0.72), cr, cr * 0.75, r, { pend: kind === 'saule' }), fm));
      g.add(at(mesh(blob(cr * 0.62, (o.seed || 1) * 7, 0.2, 2, 0.75), mat(saison === 'automne' ? '#6a3a14' : '#1e3018', 1, 0, { vertexColors: true })), 0, cy, 0));
      if (kind === 'fruitier') for (let i = 0; i < 25; i++) { const a = r() * 6.28, d = cr * (0.6 + r() * 0.3), y = cy + (r() - 0.5) * cr * 0.8; g.add(at(mesh(new THREE.SphereGeometry(0.05, 8, 6), mat(r() < 0.5 ? '#c8261c' : '#e0a020', 0.4)), Math.cos(a) * d, y, Math.sin(a) * d)); }
    }
  }
  g.userData.h = H; return g;
}
export function haie(o = {}) {
  const L = o.l || 4, g = new THREE.Group(), r = R(o.seed || 1), lc = T.leafCard(o.saison || 'ete'), fm = feuillageMat(lc, '#c8d4b8');
  g.add(feuillageMesh(cartes(Math.round(L * 120), V(0, 0.85, 0), L / 2, 0.78, 0.45, 0.4, r), fm));
  g.add(at(box(L * 0.94, 1.2, 0.42, mat('#16240f', 1), 0.15), 0, 0.72, 0));
  return g;
}
export function buisson(o = {}) {
  const r = R(o.seed || 4), g = new THREE.Group(), fm = feuillageMat(T.leafCard(o.saison || 'ete'), '#d0dcc0');
  g.add(feuillageMesh(cartes(60, V(0, 0.45, 0), 0.6, 0.42, 0.6, 0.42, r), fm)); g.add(at(mesh(blob(0.42, (o.seed || 1) * 17, 0.2, 2, 0.75), mat('#1e3018', 1, 0, { vertexColors: true })), 0, 0.42, 0));
  if (o.fleurs) for (let i = 0; i < 30; i++) { const a = r() * 6.28, d = 0.35 + r() * 0.35; g.add(at(mesh(new THREE.SphereGeometry(0.04, 6, 5), mat(o.fleurs, 0.5)), Math.cos(a) * d, 0.3 + r() * 0.45, Math.sin(a) * d)); }
  return g;
}
export function fleurs(o = {}) {
  const r = R(o.seed || 5), g = new THREE.Group(), cols = ['#e63946', '#f4a261', '#f1fa8c', '#bd93f9', '#ffffff', '#ff79c6', '#e9c46a'];
  const tige = mat('#3d7a2c', 0.8), feuil = mat('#4f8f36', 0.8);
  for (let i = 0; i < 40; i++) { const x = (r() - 0.5) * 1.4, z = (r() - 0.5) * 1, h = 0.18 + r() * 0.3; g.add(at(mesh(new THREE.CylinderGeometry(0.006, 0.008, h, 4), tige, false), x, h / 2, z)); g.add(at(mesh(new THREE.SphereGeometry(0.035 + r() * 0.025, 8, 6), mat(pick(r, cols), 0.55)), x, h, z, 0, 0, 0, [1, 0.6, 1])); }
  g.add(at(mesh(blob(0.45, (o.seed || 1) + 5, 0.35, 2, 0.3), mat('#2f5a22', 0.95, 0, { vertexColors: true })), 0, 0.02, 0, 0, 0, 0, [1.2, 1, 0.9]));
  return g;
}
export function roseaux(o = {}) {
  const r = R(o.seed || 6), g = new THREE.Group(), m = mat('#7c8f4a', 0.8), mt = mat('#6a4a2a', 0.9);
  const n = 40; for (let i = 0; i < n; i++) { const x = (r() - 0.5) * 1.2, z = (r() - 0.5) * 0.8, h = 1.1 + r() * 0.9, a = (r() - 0.5) * 0.25; const s = at(mesh(new THREE.CylinderGeometry(0.005, 0.012, h, 4), m), x, h / 2, z, a, 0, (r() - 0.5) * 0.25); g.add(s); if (r() < 0.4) g.add(at(mesh(new THREE.CapsuleGeometry(0.02, 0.12, 3, 6), mt), x + Math.sin(-a) * 0, h + 0.02, z)); }
  for (let i = 0; i < 14; i++) { const x = (r() - 0.5) * 1.2, z = (r() - 0.5) * 0.8, h = 0.7 + r() * 0.5; const lf = mesh(new THREE.PlaneGeometry(0.04, h), new THREE.MeshStandardMaterial({ color: '#8aa25a', side: THREE.DoubleSide, roughness: 0.8 })); g.add(at(lf, x, h / 2, z, (r() - 0.5) * 0.6, r() * 3, 0)); }
  return g;
}
export function rocher(o = {}) {
  const s = o.s || 0.8, rk = T.rock(o.teinte || 'calcaire'); const m = new THREE.MeshStandardMaterial({ map: rk.map, normalMap: rk.normalMap, roughness: 0.9, vertexColors: true, color: '#d8d2c8' });
  const g = new THREE.Group(); g.add(at(mesh(blob(s, (o.seed || 1) * 3 + 1, 0.4, 3, 0.65), m), 0, s * 0.35, 0)); return g;
}

// ------------------------------------------------------------- ANIMAUX
function quadrupede(o) { // base commune : corps, pattes, tête
  const g = new THREE.Group(), k = o.k, cM = o.mat;
  g.add(at(mesh(o.corpsGeo || new THREE.CapsuleGeometry(0.22 * k, 0.5 * k, 6, 14), cM), 0, o.hy, 0, Math.PI / 2, 0, 0, o.corpsScale || [1, 1, 0.9]));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(limb(V(x * 0.12 * k, o.hy - 0.05 * k, z * 0.28 * k), V(x * 0.12 * k, 0.03, z * 0.3 * k), 0.045 * k * (o.patte || 1), o.patteMat || cM));
  const tete = new THREE.Group(); tete.position.set(0, o.hy + 0.18 * k, 0.48 * k); g.add(tete);
  tete.add(at(mesh(new THREE.SphereGeometry(0.15 * k, 16, 12), o.teteMat || cM), 0, 0, 0, 0, 0, 0, [0.85, 0.9, 1.05]));
  tete.add(at(mesh(new THREE.CapsuleGeometry(0.075 * k, 0.12 * k, 4, 10), o.teteMat || cM), 0, -0.04 * k, 0.15 * k, Math.PI / 2));
  tete.add(at(mesh(new THREE.SphereGeometry(0.03 * k, 8, 6), mat('#1a1a1a', 0.3)), 0, -0.02 * k, 0.25 * k));
  for (const s of [-1, 1]) tete.add(at(mesh(new THREE.SphereGeometry(0.018 * k, 8, 6), mat('#111', 0.2)), s * 0.06 * k, 0.04 * k, 0.11 * k));
  g.userData.tete = tete; return g;
}
export function chien(o = {}) {
  const r = R(o.seed || 7), k = 0.9 + r() * 0.5, m = mat(pick(r, ['#c8a06a', '#3a2a1e', '#f2eee6', '#8a5a2e', '#1c1c1c']), 0.85);
  const g = quadrupede({ k, mat: m, hy: 0.42 * k }); const t = g.userData.tete;
  for (const s of [-1, 1]) t.add(at(mesh(new THREE.SphereGeometry(0.06 * k, 10, 8), m), s * 0.1 * k, 0.02 * k, -0.02 * k, 0, 0, s * 0.3, [0.5, 1.2, 0.8]));
  g.add(limb(V(0, 0.5 * k, -0.4 * k), V(0, 0.68 * k, -0.55 * k), 0.03 * k, m)); return g;
}
export function chat(o = {}) {
  const r = R(o.seed || 8), k = 0.45, m = mat(pick(r, ['#9a9a9a', '#e8a060', '#222', '#f4f0ea']), 0.9);
  const g = quadrupede({ k, mat: m, hy: 0.42 * k }); const t = g.userData.tete;
  for (const s of [-1, 1]) t.add(at(mesh(new THREE.ConeGeometry(0.05 * k, 0.1 * k, 4), m), s * 0.08 * k, 0.13 * k, 0));
  g.add(limb(V(0, 0.45 * k, -0.4 * k), V(0, 0.95 * k, -0.6 * k), 0.025 * k, m)); return g;
}
export function mouton(o = {}) {
  const k = 1, laine = new THREE.MeshStandardMaterial({ color: '#efeae0', roughness: 1, vertexColors: true });
  const g = quadrupede({ k, mat: laine, hy: 0.55, corpsGeo: blob(0.4, (o.seed || 1) * 5, 0.18, 3, 0.85), corpsScale: [1, 1.4, 1], teteMat: mat('#2a2622', 0.8), patteMat: mat('#2a2622', 0.8), patte: 0.8 });
  g.children[0].rotation.set(0, 0, 0); g.children[0].scale.set(0.95, 1, 1.45); return g;
}
export function vache(o = {}) {
  const k = 1.6, c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#f4f2ee'; x.fillRect(0, 0, 128, 128); const r = R(o.seed || 9); x.fillStyle = '#1e1a18'; for (let i = 0; i < 7; i++) { x.beginPath(); x.ellipse(r() * 128, r() * 128, 10 + r() * 22, 8 + r() * 16, r() * 3, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
  const g = quadrupede({ k, mat: m, hy: 0.85, corpsScale: [1.05, 1.2, 1] });
  for (const s of [-1, 1]) g.userData.tete.add(at(mesh(new THREE.ConeGeometry(0.02 * k, 0.12 * k, 6), mat('#e8e0cc', 0.5)), s * 0.1 * k, 0.12 * k, -0.02, 0, 0, -s * 0.6));
  return g;
}
export function poule(o = {}) {
  const r = R(o.seed || 10), g = new THREE.Group(), m = mat(pick(r, ['#8a4a20', '#f2eee4', '#222', '#c07a3a']), 0.9);
  g.add(at(mesh(new THREE.SphereGeometry(0.15, 14, 10), m), 0, 0.26, 0, 0, 0, 0, [0.8, 0.85, 1.15]));
  g.add(at(mesh(new THREE.SphereGeometry(0.075, 12, 8), m), 0, 0.42, 0.13));
  g.add(at(mesh(new THREE.ConeGeometry(0.02, 0.05, 6), mat('#e0a020', 0.5)), 0, 0.41, 0.21, Math.PI / 2));
  g.add(at(mesh(new THREE.SphereGeometry(0.03, 8, 6), mat('#d0201a', 0.5)), 0, 0.5, 0.13, 0, 0, 0, [0.5, 1, 1.3]));
  g.add(at(mesh(new THREE.ConeGeometry(0.08, 0.16, 6), m), 0, 0.36, -0.15, -0.9));
  for (const s of [-1, 1]) g.add(limb(V(s * 0.05, 0.15, 0), V(s * 0.05, 0.01, 0.02), 0.01, mat('#d8a030', 0.6)));
  return g;
}
export function canard(o = {}) {
  const g = new THREE.Group(), r = R(o.seed || 11), male = r() < 0.5;
  g.add(at(mesh(new THREE.SphereGeometry(0.16, 16, 12), mat(male ? '#8a7a66' : '#8a6a44', 0.7)), 0, 0.08, 0, 0, 0, 0, [0.8, 0.6, 1.3]));
  g.add(at(mesh(new THREE.SphereGeometry(0.075, 12, 10), mat(male ? '#1f5a3a' : '#7a5a3a', 0.4)), 0, 0.24, 0.16));
  g.add(at(mesh(new THREE.BoxGeometry(0.05, 0.015, 0.08), mat('#e0b020', 0.5)), 0, 0.22, 0.24));
  g.add(at(mesh(new THREE.ConeGeometry(0.06, 0.12, 6), mat('#5a4a3a', 0.7)), 0, 0.14, -0.2, -1.2));
  return g;
}
export function heron(o = {}) {
  const g = new THREE.Group(), m = mat('#9aa0a6', 0.8), b = mat('#e8e8e4', 0.8);
  g.add(at(mesh(new THREE.SphereGeometry(0.2, 14, 10), m), 0, 0.85, 0, 0, 0, 0, [0.7, 0.8, 1.4]));
  for (const s of [-1, 1]) g.add(limb(V(s * 0.05, 0.75, 0), V(s * 0.06, 0, 0.02), 0.012, mat('#5a5040', 0.6)));
  const cou = [V(0, 0.95, 0.2), V(0, 1.2, 0.22), V(0, 1.35, 0.3)]; g.add(limb(cou[0], cou[1], 0.04, b), limb(cou[1], cou[2], 0.035, b));
  g.add(at(mesh(new THREE.SphereGeometry(0.06, 10, 8), b), 0, 1.38, 0.32));
  g.add(at(mesh(new THREE.ConeGeometry(0.02, 0.22, 6), mat('#d8b030', 0.5)), 0, 1.37, 0.46, Math.PI / 2));
  g.add(at(mesh(new THREE.ConeGeometry(0.12, 0.35, 6), m), 0, 0.82, -0.3, -1.3));
  return g;
}

// ------------------------------------------------------------- VÉHICULES ET ENGINS
function roue(rad, w, m) { const g = new THREE.Group(); g.add(at(mesh(new THREE.CylinderGeometry(rad, rad, w, 24), mat('#1b1b1b', 0.85)), 0, 0, 0, 0, 0, Math.PI / 2)); g.add(at(mesh(new THREE.CylinderGeometry(rad * 0.6, rad * 0.6, w * 1.02, 16), m || mat('#b8bcc0', 0.25, 0.9)), 0, 0, 0, 0, 0, Math.PI / 2)); return g; }
export function voiture(o = {}) {
  const r = R(o.seed || 12), g = new THREE.Group(), col = o.couleur || pick(r, ['#9b1c1c', '#1f3a5f', '#e8e8e8', '#2b2b2b', '#6c7a89', '#3a5f3a', '#c2a35a']);
  const car = new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.25, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.08 });
  const vit = new THREE.MeshPhysicalMaterial({ color: '#101820', roughness: 0.05, metalness: 0.2, clearcoat: 1 });
  const s = new THREE.Shape(); s.moveTo(-2.1, 0.3); s.lineTo(2.05, 0.3); s.quadraticCurveTo(2.25, 0.32, 2.22, 0.62); s.lineTo(2.0, 0.82); s.lineTo(0.95, 0.9); s.lineTo(0.45, 1.38); s.lineTo(-1.25, 1.4); s.lineTo(-1.95, 0.98); s.quadraticCurveTo(-2.15, 0.9, -2.15, 0.6); s.lineTo(-2.1, 0.3);
  const body = new THREE.ExtrudeGeometry(s, { depth: 1.62, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 4, steps: 1 }); body.translate(0, 0, -0.81); body.rotateY(-Math.PI / 2);
  g.add(mesh(body, car));
  const w = new THREE.Shape(); w.moveTo(0.85, 0.92); w.lineTo(0.4, 1.33); w.lineTo(-1.2, 1.35); w.lineTo(-1.82, 0.98); w.lineTo(0.85, 0.92);
  const wg = new THREE.ExtrudeGeometry(w, { depth: 1.66, bevelEnabled: false }); wg.translate(0, 0, -0.83); wg.rotateY(-Math.PI / 2); wg.scale(1, 1, 1); g.add(mesh(wg, vit));
  for (const [x, z] of [[-0.78, 1.35], [0.78, 1.35], [-0.78, -1.3], [0.78, -1.3]]) g.add(at(roue(0.32, 0.22), x, 0.32, z));
  const phare = new THREE.MeshStandardMaterial({ color: '#fffbe8', roughness: 0.1, emissive: '#fff4d0', emissiveIntensity: 0 }); phare.userData.nuit = 5; for (const x of [-0.6, 0.6]) { g.add(at(mesh(new THREE.BoxGeometry(0.3, 0.1, 0.05), phare), x, 0.72, 2.2)); g.add(at(mesh(new THREE.BoxGeometry(0.3, 0.08, 0.05), mat('#a01010', 0.2)), x, 0.78, -2.12)); }
  return g;
}
export function camion(o = {}) {
  const g = new THREE.Group(), cab = new THREE.MeshPhysicalMaterial({ color: o.couleur || '#e8e8e8', roughness: 0.3, metalness: 0.4, clearcoat: 0.8 }), benne = mat('#e0a020', 0.5, 0.4), chs = mat('#2a2a2a', 0.6, 0.5);
  g.add(at(box(2.4, 0.3, 7.2, chs, 0.03), 0, 0.75, 0));
  g.add(at(box(2.45, 2.3, 1.9, cab, 0.12), 0, 1.95, 2.55));
  const vt = new THREE.MeshPhysicalMaterial({ color: '#0e161c', roughness: 0.05, clearcoat: 1 }); g.add(at(box(2.3, 0.9, 0.06, vt, 0.02), 0, 2.45, 3.52)); for (const s of [-1, 1]) g.add(at(box(0.06, 0.8, 1.1, vt, 0.02), s * 1.23, 2.45, 2.75));
  g.add(at(box(2.2, 0.35, 0.08, mat('#2a2a2a', 0.5, 0.5), 0.02), 0, 1.05, 3.5));
  const b = new THREE.Group(); b.add(at(box(2.4, 0.15, 4.6, benne, 0.03), 0, 0, 0)); for (const s of [-1, 1]) b.add(at(box(0.08, 1.1, 4.6, benne, 0.02), s * 1.18, 0.55, 0)); b.add(at(box(2.4, 1.1, 0.08, benne, 0.02), 0, 0.55, 2.27), at(box(2.4, 1.1, 0.08, benne, 0.02), 0, 0.55, -2.27));
  g.add(at(b, 0, 1.05, -1.2));
  for (const z of [2.6, -0.6, -2.0]) for (const s of [-1, 1]) g.add(at(roue(0.52, 0.4), s * 1.05, 0.52, z));
  return g;
}
export function minipelle(o = {}) {
  const g = new THREE.Group(), jaune = mat('#f0b400', 0.45, 0.2), noir = mat('#1c1c1c', 0.8), acier = mat('#6a6e72', 0.4, 0.8);
  for (const s of [-1, 1]) { g.add(at(box(0.35, 0.42, 2.0, noir, 0.15), s * 0.75, 0.21, 0)); }
  g.add(at(box(1.1, 0.25, 1.4, acier, 0.03), 0, 0.5, 0));
  const tour = new THREE.Group(); tour.position.y = 0.62; tour.rotation.y = o.rot || 0.3; g.add(tour);
  tour.add(at(box(1.5, 0.55, 1.8, jaune, 0.12), 0, 0.3, -0.1));
  tour.add(at(box(0.95, 1.25, 0.9, jaune, 0.06), 0.25, 1.15, 0.05));
  tour.add(at(box(0.85, 1.0, 0.05, new THREE.MeshPhysicalMaterial({ color: '#1a2630', roughness: 0.05, transparent: true, opacity: 0.6 }), 0.01), 0.25, 1.2, 0.52));
  tour.add(at(box(1.5, 0.12, 0.6, noir, 0.03), 0, 0.62, -0.75));
  const fl = new THREE.Group(); fl.position.set(-0.35, 0.55, 0.75); tour.add(fl);
  fl.add(limb(V(0, 0, 0), V(0, 1.4, 1.1), 0.09, jaune)); fl.add(limb(V(0, 1.4, 1.1), V(0, 0.4, 2.1), 0.07, jaune));
  fl.add(at(box(0.45, 0.35, 0.35, acier, 0.04), 0, 0.25, 2.2, 0.5));
  g.add(at(box(1.6, 0.3, 0.12, jaune, 0.03), 0, 0.3, 1.1));
  return g;
}
export function brouette() {
  const g = new THREE.Group(), cuve = mat('#2e7d3a', 0.45, 0.3), tube = mat('#333', 0.5, 0.6);
  const cg = new THREE.CylinderGeometry(0.42, 0.28, 0.32, 18, 1, true); g.add(at(mesh(cg, new THREE.MeshStandardMaterial({ color: '#2e7d3a', roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide })), 0, 0.55, 0, 0, 0, 0, [1, 1, 1.4]));
  g.add(at(roue(0.18, 0.08), 0, 0.18, 0.62));
  for (const s of [-1, 1]) { g.add(limb(V(s * 0.25, 0.42, 0.55), V(s * 0.3, 0.62, -0.85), 0.018, tube)); g.add(limb(V(s * 0.25, 0.4, -0.2), V(s * 0.25, 0, -0.25), 0.015, tube)); }
  return g;
}
export function barriere(o = {}) {
  const g = new THREE.Group(), L = 3.5, h = 2, hr = T.heras(); hr.map.repeat.set(L / 0.6, h / 0.6);
  const grille = new THREE.MeshStandardMaterial({ map: hr.map, alphaMap: hr.map, transparent: true, opacity: 1, depthWrite: false, metalness: 0.8, roughness: 0.35, side: THREE.DoubleSide });
  g.add(at(mesh(new THREE.PlaneGeometry(L, h), grille), 0, h / 2 + 0.1, 0));
  const t = mat('#c8cccf', 0.35, 0.8); for (const x of [-L / 2, L / 2]) g.add(limb(V(x, 0.1, 0), V(x, h + 0.1, 0), 0.02, t)); g.add(limb(V(-L / 2, h + 0.1, 0), V(L / 2, h + 0.1, 0), 0.02, t), limb(V(-L / 2, 0.12, 0), V(L / 2, 0.12, 0), 0.02, t));
  const pl = mat('#d43a1e', 0.6); for (const x of [-L / 2, L / 2]) g.add(at(box(0.25, 0.14, 0.65, pl, 0.03), x, 0.07, 0));
  return g;
}
export function banc() {
  const g = new THREE.Group(), bois = mat('#8a5a32', 0.7), fer = mat('#2a2e30', 0.4, 0.7);
  for (let i = 0; i < 4; i++) g.add(at(box(1.8, 0.04, 0.09, bois, 0.01), 0, 0.45, -0.18 + i * 0.12));
  for (let i = 0; i < 3; i++) g.add(at(box(1.8, 0.09, 0.035, bois, 0.01), 0, 0.62 + i * 0.12, -0.26, -0.15));
  for (const x of [-0.75, 0.75]) { g.add(at(box(0.05, 0.45, 0.5, fer, 0.01), x, 0.22, -0.02)); g.add(at(box(0.05, 0.45, 0.05, fer, 0.01), x, 0.68, -0.28, -0.15)); }
  return g;
}
export function cloture(o = {}) {
  const L = o.l || 4, g = new THREE.Group(), b = mat('#9a7650', 0.8); const n = Math.round(L / 2);
  for (let i = 0; i <= n; i++) g.add(at(box(0.1, 1.2, 0.1, b, 0.01), -L / 2 + i * L / n, 0.6, 0));
  for (const y of [0.35, 0.75, 1.1]) g.add(at(box(L, 0.1, 0.03, b, 0.01), 0, y, 0.05));
  return g;
}
export function maison(o = {}) {
  const g = new THREE.Group(), r = R(o.seed || 13), W = 9 + r() * 3, D = 8, H = 5.6;
  const fa = T.facade(); fa.map.repeat.set(W / 3, H / 3); const mur = new THREE.MeshStandardMaterial({ map: fa.map, normalMap: fa.normalMap, roughness: 0.92, color: o.couleur || pick(r, ['#f2e6d0', '#e8d8b8', '#f4efe6', '#e6cfae']) });
  g.add(at(mesh(new THREE.BoxGeometry(W, H, D), mur), 0, H / 2, 0));
  const tu = T.tiles(); tu.map.repeat.set(W / 2, 3); const toit = new THREE.MeshStandardMaterial({ map: tu.map, normalMap: tu.normalMap, roughness: 0.75 });
  const rh = 2.2, sl = Math.hypot(D / 2 + 0.5, rh);
  for (const s of [-1, 1]) { const p = at(mesh(new THREE.BoxGeometry(W + 0.8, 0.12, sl), toit), 0, H + rh / 2, s * (D / 4 + 0.12), s * Math.atan2(rh, D / 2 + 0.5)); g.add(p); }
  const pig = new THREE.Shape(); pig.moveTo(-D / 2, 0); pig.lineTo(D / 2, 0); pig.lineTo(0, rh); pig.lineTo(-D / 2, 0);
  for (const s of [-1, 1]) { const pg = new THREE.ExtrudeGeometry(pig, { depth: 0.05, bevelEnabled: false }); const pm = mesh(pg, mur); pm.rotation.y = Math.PI / 2; pm.position.set(s * W / 2 - (s > 0 ? 0.05 : 0), H, 0); g.add(pm); }
  const vit = new THREE.MeshPhysicalMaterial({ color: '#1c2a36', roughness: 0.04, metalness: 0.1, clearcoat: 1, emissive: '#ffbf66', emissiveIntensity: 0 }); vit.userData.nuit = 2.2; const cadre = mat('#f5f5f2', 0.5), volet = mat(pick(r, ['#3f6e8c', '#6f8a4a', '#9a4a3a', '#7a7a7a']), 0.6);
  const fen = (x, y, z, ry) => { const f = new THREE.Group(); f.add(at(box(1.2, 1.4, 0.08, cadre, 0.01), 0, 0, 0)); f.add(at(box(1.04, 1.24, 0.04, vit, 0), 0, 0, 0.03)); for (const s of [-1, 1]) f.add(at(box(0.6, 1.4, 0.05, volet, 0.01), s * 0.92, 0, 0.04)); f.position.set(x, y, z); f.rotation.y = ry; g.add(f); };
  for (const x of [-W / 3, 0, W / 3]) { fen(x, 1.6, D / 2 + 0.02, 0); fen(x, 4.0, D / 2 + 0.02, 0); fen(x, 1.6, -D / 2 - 0.02, Math.PI); fen(x, 4.0, -D / 2 - 0.02, Math.PI); }
  for (const z of [-D / 4, D / 4]) { fen(W / 2 + 0.02, 1.6, z, Math.PI / 2); fen(-W / 2 - 0.02, 1.6, z, -Math.PI / 2); fen(W / 2 + 0.02, 4.0, z, Math.PI / 2); fen(-W / 2 - 0.02, 4.0, z, -Math.PI / 2); }
  g.add(at(box(1.1, 2.2, 0.1, mat('#5a3a22', 0.6), 0.02), W / 3 + 1.4 > W / 2 ? 0 : W / 3 + 1.4, 1.1, D / 2 + 0.03));
  g.add(at(box(1.0, 1.4, 1.0, mat('#c8b8a0', 0.8), 0.02), W / 2 - 1.5, H + rh * 0.7, -D / 6));
  return g;
}
export function lampadaire() { const g = new THREE.Group(), m = mat('#2c3236', 0.4, 0.7); g.add(limb(V(0, 0, 0), V(0, 4, 0), 0.05, m)); g.add(at(box(0.5, 0.12, 0.25, m, 0.03), 0.18, 4, 0)); const lm = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffd59a', emissiveIntensity: 0 }); lm.userData.nuit = 8; g.add(at(mesh(new THREE.BoxGeometry(0.4, 0.02, 0.18), lm, false), 0.18, 3.93, 0)); const l = new THREE.PointLight('#ffd59a', 0, 16, 1.6); l.position.set(0.18, 3.8, 0); l.userData.nuit = 60; g.add(l); return g; }
export function parasol() { const g = new THREE.Group(); g.add(limb(V(0, 0, 0), V(0, 2.3, 0), 0.025, mat('#ddd', 0.4, 0.6))); g.add(at(mesh(new THREE.ConeGeometry(1.4, 0.5, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#e8e2d0', side: THREE.DoubleSide, roughness: 0.9 })), 0, 2.2, 0)); g.add(at(mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 20), mat('#888', 0.5, 0.5)), 0, 0.03, 0)); return g; }
export function table() { const g = new THREE.Group(), b = mat('#a07a50', 0.7); g.add(at(box(1.6, 0.05, 0.9, b, 0.01), 0, 0.75, 0)); for (const [x, z] of [[-0.7, -0.35], [0.7, -0.35], [-0.7, 0.35], [0.7, 0.35]]) g.add(at(box(0.06, 0.75, 0.06, b, 0.01), x, 0.375, z)); return g; }

// ------------------------------------------------------------- CATALOGUE
export const CATALOGUE = {
  personnes: { nom: 'Personnes', items: { adulte: ['Adulte', o => personne(o)], enfant: ['Enfant', o => personne(Object.assign({ enfant: true }, o))], ouvrier: ['Ouvrier (casque, gilet)', o => personne(Object.assign({ ouvrier: true }, o))] } },
  vegetaux: { nom: 'Arbres et plantes', items: { feuillu: ['Arbre feuillu', o => arbre(Object.assign({ kind: 'feuillu' }, o))], fruitier: ['Arbre fruitier', o => arbre(Object.assign({ kind: 'fruitier', h: 4 }, o))], bouleau: ['Bouleau', o => arbre(Object.assign({ kind: 'bouleau' }, o))], sapin: ['Sapin', o => arbre(Object.assign({ kind: 'sapin' }, o))], saule: ['Saule (berge)', o => arbre(Object.assign({ kind: 'saule' }, o))], haie: ['Haie', o => haie(o)], buisson: ['Buisson', o => buisson(o)], massif: ['Buisson fleuri', o => buisson(Object.assign({ fleurs: '#e86fa0' }, o))], fleurs: ['Fleurs', o => fleurs(o)], roseaux: ['Roseaux', o => roseaux(o)], rocher: ['Rocher', o => rocher(o)] } },
  animaux: { nom: 'Animaux', items: { chien: ['Chien', o => chien(o)], chat: ['Chat', o => chat(o)], poule: ['Poule', o => poule(o)], mouton: ['Mouton', o => mouton(o)], vache: ['Vache', o => vache(o)], canard: ['Canard (sur l’eau)', o => canard(o)], heron: ['Héron', o => heron(o)] } },
  vehicules: { nom: 'Véhicules et engins', items: { voiture: ['Voiture', o => voiture(o)], camion: ['Camion benne', o => camion(o)], minipelle: ['Mini-pelle', o => minipelle(o)], brouette: ['Brouette', () => brouette()], barriere: ['Barrière de chantier', o => barriere(o)] } },
  mobilier: { nom: 'Maison et mobilier', items: { maison: ['Maison', o => maison(o)], banc: ['Banc', () => banc()], table: ['Table', () => table()], parasol: ['Parasol', () => parasol()], cloture: ['Clôture bois', o => cloture(o)], lampadaire: ['Lampadaire', () => lampadaire()] } }
};
export function creer(type, opts = {}) {
  for (const c of Object.values(CATALOGUE)) if (c.items[type]) { const g = c.items[type][1](opts); g.userData.type = type; g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return g; }
  return null;
}
export const NOMS = Object.fromEntries(Object.values(CATALOGUE).flatMap(c => Object.entries(c.items).map(([k, v]) => [k, v[0]])));
