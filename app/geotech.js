/* Gabion Calepin Pro — module géotechnique 2.2
   Stratigraphie multicouche, terrain arrière quelconque, surcharges en bandes, butée, nappe,
   Eurocode 7 (approches 1, 2, 3 ; ELU durable, accidentel sismique, ELS ; EQU),
   stabilité interne (joints + grillage), semelle béton, phases, stabilité générale (Bishop + Spencer),
   tassements, durabilité, géogrilles, optimisation.
   Pré-dimensionnement : ne remplace pas une note de calcul de bureau d'études. */
(function (root) {
'use strict';
const G = root.GE || (typeof require !== 'undefined' ? require('./engine.js') : null);
const RAD = Math.PI / 180, GW = 9.81;
const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;

/* ---------------------------------------------------------------- catalogues */
const TYPES_SOL = {
  remblai: { nom: 'Remblai courant', gamma: 18, phi: 30, c: 0, E: 15 },
  argile: { nom: 'Argile', gamma: 19, phi: 22, c: 5, E: 6 },
  limon: { nom: 'Limon', gamma: 18, phi: 27, c: 2, E: 10 },
  sable: { nom: 'Sable', gamma: 18, phi: 32, c: 0, E: 30 },
  grave: { nom: 'Grave', gamma: 20, phi: 36, c: 0, E: 80 },
  marne: { nom: 'Marne', gamma: 20, phi: 25, c: 15, E: 40 },
  roche: { nom: 'Roche altérée', gamma: 22, phi: 40, c: 20, E: 300 },
  drainant: { nom: 'Matériau drainant', gamma: 19, phi: 38, c: 0, E: 60 }
};
const APPROCHES = {
  FR: { nom: 'France — NF P94-281 (approche 2 ; stabilité générale en approche 3)', combis: ['DA2'], glob: 'DA3' },
  DA1: { nom: 'Approche 1 (combinaisons 1 et 2)', combis: ['DA1-1', 'DA1-2'], glob: 'DA1-2' },
  DA2: { nom: 'Approche 2', combis: ['DA2'], glob: 'DA2' },
  DA3: { nom: 'Approche 3', combis: ['DA3'], glob: 'DA3' }
};
// A : actions (G défavorable, G favorable, Q) — M : matériaux (tanφ, c) — R : résistances (glissement, portance, butée)
const COMBIS = {
  'DA1-1': { nom: 'DA1 combinaison 1 (A1+M1+R1)', gG: 1.35, gGf: 1.0, gQ: 1.5, mPhi: 1, mC: 1, rH: 1, rV: 1, rE: 1, gGstruct: 1.35 },
  'DA1-2': { nom: 'DA1 combinaison 2 (A2+M2+R1)', gG: 1.0, gGf: 1.0, gQ: 1.3, mPhi: 1.25, mC: 1.25, rH: 1, rV: 1, rE: 1, gGstruct: 1.0 },
  'DA2': { nom: 'Approche 2 (A1+M1+R2)', gG: 1.35, gGf: 1.0, gQ: 1.5, mPhi: 1, mC: 1, rH: 1.1, rV: 1.4, rE: 1.4, gGstruct: 1.35 },
  'DA3': { nom: 'Approche 3 (A1*/A2+M2+R3)', gG: 1.0, gGf: 1.0, gQ: 1.3, mPhi: 1.25, mC: 1.25, rH: 1, rV: 1, rE: 1, gGstruct: 1.35 },
  'G': { nom: 'Coefficients globaux', gG: 1, gGf: 1, gQ: 1, mPhi: 1, mC: 1, rH: 1, rV: 1, rE: 1, gGstruct: 1 }
};
// durée de vie indicative (années) des revêtements selon l'exposition — à confirmer avec la fiche fabricant
const DURABILITE = {
  expositions: { sec: 'Terre / air sec (C2)', humide: 'Humide, eau douce, berge (C3)', marin: 'Eau de mer, embruns (C4-C5)', agressif: 'Sol agressif, pollué, pH < 5 ou > 10', abrasion: 'Charriage, abrasion par la rivière' },
  vie: { 'Galvanisé classe A': { sec: 50, humide: 25, marin: 10, agressif: 8, abrasion: 8 }, 'Galfan (Zn-Al) classe A': { sec: 120, humide: 60, marin: 30, agressif: 20, abrasion: 20 }, 'Galfan + PVC ou PA6': { sec: 120, humide: 120, marin: 120, agressif: 60, abrasion: 50 }, 'Plastique recyclé': { sec: 80, humide: 80, marin: 60, agressif: 50, abrasion: 30 } }
};
function revetementDe(prod) { const t = (prod.revetement || '') + ' ' + prod.nom; if (/PVC|PA6|polym/i.test(t)) return 'Galfan + PVC ou PA6'; if (/plastique|PEHD/i.test(t)) return 'Plastique recyclé'; if (/Galfan|Zn-?Al/i.test(t)) return 'Galfan (Zn-Al) classe A'; return 'Galvanisé classe A'; }
function tmGrillage(prod) { // résistance en traction du grillage (kN/m), indicative
  if (prod.tm) return +prod.tm;
  if (prod.famille === 'es') return Math.round(100 / prod.mx * Math.PI * prod.fil * prod.fil / 4 * 0.5);
  if (prod.famille === 'pl') return 20;
  return prod.fil >= 3 ? 53 : prod.fil >= 2.7 ? 50 : prod.fil >= 2.4 ? 42 : 35;
}

/* ---------------------------------------------------------------- outils géométriques */
function rot(p, b) { const c = Math.cos(b), s = Math.sin(b); return { x: p.x * c + p.z * s, z: p.z * c - p.x * s }; }
function aire(P) { let a = 0, cx = 0, cz = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], k = p.x * q.z - q.x * p.z; a += k; cx += (p.x + q.x) * k; cz += (p.z + q.z) * k; } a /= 2; return { a: Math.abs(a), cx: a ? cx / (6 * a) : 0, cz: a ? cz / (6 * a) : 0 }; }
function clipZ(P, zc, below) { const out = [], ins = p => below ? p.z <= zc : p.z >= zc; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ia = ins(a), ib = ins(b); if (ia) out.push(a); if (ia !== ib) { const t = (zc - a.z) / (b.z - a.z); out.push({ x: a.x + t * (b.x - a.x), z: zc }); } } return out; }
function bande(P, zb, zt) { let q = clipZ(P, zt, true); if (q.length < 3) return []; q = clipZ(q, zb, false); return q.length < 3 ? [] : q; }

/* ---------------------------------------------------------------- contexte de calcul */
function contexte(o, cat, ratios) {
  const s = o.sol, sec = o.section, m = x => x / 100;
  const beta = (+o.fruit || 0) * RAD;
  const gG = ratios.densiteRoche * (1 - ratios.porosite) * GW;
  const gg = o.geogrille && o.geogrille.actif ? o.geogrille : null; const Lg = gg ? m(+gg.longueur || 0) : 0;
  const rowsG = []; let z = 0;
  // matelas sous le mur : rang de base mince, agrafé aux gabions (le tablier devant est négligé, sécurité)
  const rs = G.renoSous && G.renoSous(o) ? { ep: +o.reno.ep, l: G.renoEmprise(o) } : null;
  if (rs) { rowsG.push({ x0: 0, x1: m(rs.l), z0: 0, z1: m(rs.ep), reno: true }); z = rs.ep; }
  sec.forEach(r => { rowsG.push({ x0: m(r.av), x1: m(r.av + r.b), z0: m(z), z1: m(z + r.h) }); z += r.h; });
  const H = m(z), xback = Math.max(...rowsG.map(r => r.x1)), xheel = xback + Lg;
  const B = rot({ x: xheel, z: H }, beta), A = rot({ x: xheel, z: 0 }, beta);
  // stratigraphie (cotes absolues)
  let strat = (s.stratPerso && s.strat && s.strat.length) ? s.strat : [{ nom: 'Remblai', ep: H, gamma: s.gamma, phi: s.phi, c: s.c, E: 15 }, { nom: 'Sol de fondation', ep: 30, gamma: s.gammaF, phi: s.phiF, c: s.cF, E: s.EF || 20 }];
  let zt = B.z; const L = strat.map((c, i) => { const l = { nom: c.nom, gamma: +c.gamma, phi: +c.phi, c: +c.c, E: +c.E || 15, zt, zb: i === strat.length - 1 ? -1e3 : zt - (+c.ep || 1) }; zt = l.zb; return l; });
  const couche = zz => L.find(l => zz <= l.zt + 1e-9 && zz > l.zb) || (zz > L[0].zt ? L[0] : L[L.length - 1]);
  const solBase = couche(Math.min(0, A.z) - 0.01);
  // terrain arrière (relatif à B)
  let terr = (s.terrainPerso && s.terrain && s.terrain.length) ? [{ x: 0, z: 0 }].concat(s.terrain.map(p => ({ x: +p.x, z: +p.z })).filter(p => p.x > 0).sort((a, b) => a.x - b.x)) : [{ x: 0, z: 0 }, { x: 3 * H, z: 3 * H * Math.tan((+s.i || 0) * RAD) }];
  const surfArr = xa => { const xr = xa - B.x; if (xr <= 0) return B.z; for (let i = 1; i < terr.length; i++) if (xr <= terr[i].x) { const a = terr[i - 1], b = terr[i]; return B.z + a.z + (xr - a.x) / (b.x - a.x) * (b.z - a.z); } return B.z + terr[terr.length - 1].z; };
  const D = m(+o.encastrement || 0);
  const zwAm = A.z + m(+s.hw || 0), zwAv = m(+s.hwAval || 0);
  const nappe = s.hw > 0 ? (xa => xa >= A.x ? zwAm : xa <= 0 ? zwAv : zwAv + (zwAm - zwAv) * xa / A.x) : null;
  const bandes = (s.bandes || []).map(b => ({ x0: +b.x0, x1: +b.x1, q: +b.q })).filter(b => b.x1 > b.x0 && b.q);
  const prod = G.produit(cat, o.produitId);
  const fd = o.fondation || { type: 'aucune' };
  return { o, s, sec, beta, gG, rs, rowsG, H, xback, xheel, Lg, gg, A, B, L, couche, solBase, terr, surfArr, D, nappe, zwAm, zwAv, bandes, prod, fd, Tm: tmGrillage(prod) };
}

/* ---------------------------------------------------------------- poussée (méthode des coins généralisée) */
function poussee(cx, A, B, f, charges) {
  // f : facteurs matériaux { mPhi, mC } ; charges : { q, bandes, kh, kv }
  const delta = (+cx.s.delta || 0.67);
  const t = { x: B.x - A.x, z: B.z - A.z }, Lt = Math.hypot(t.x, t.z); t.x /= Lt; t.z /= Lt;
  const n = { x: -t.z, z: t.x };
  const phiDos = Math.atan(Math.tan(cx.couche((A.z + B.z) / 2).phi * RAD) / f.mPhi);
  const dl = delta * phiDos;
  const d = { x: n.x * Math.cos(dl) - t.x * Math.sin(dl), z: n.z * Math.cos(dl) - t.z * Math.sin(dl) };
  const zw = cx.nappe ? cx.zwAm : -1e9;
  let best = { Pa: 0, rho: 45, C: B };
  for (let rd = 12; rd <= 82; rd += 0.5) {
    const rho = rd * RAD, tr = Math.tan(rho);
    // intersection de la ligne de rupture avec le terrain arrière
    let C = null, prevX = B.x;
    const pts = [B];
    for (let i = 1; i <= cx.terr.length; i++) {
      const p = i < cx.terr.length ? { x: B.x + cx.terr[i].x, z: B.z + cx.terr[i].z } : { x: B.x + 1e4, z: B.z + cx.terr[cx.terr.length - 1].z };
      const q = pts[pts.length - 1];
      const fq = q.z - (A.z + (q.x - A.x) * tr), fp = p.z - (A.z + (p.x - A.x) * tr);
      if (fq >= -1e-9 && fp <= 0) { const k = fq / (fq - fp); C = { x: q.x + k * (p.x - q.x), z: q.z + k * (p.z - q.z) }; break; }
      pts.push(p);
    }
    if (!C) continue;
    const P = [A].concat(pts).concat([C]);
    let W = 0;
    cx.L.forEach(l => { const top = Math.min(l.zt, 1e9), bot = l.zb; if (zw > bot && zw < top) { W += aire(bande(P, zw, top)).a * l.gamma + aire(bande(P, bot, zw)).a * (l.gamma + 2 - GW); } else W += aire(bande(P, bot, top)).a * (zw >= top ? l.gamma + 2 - GW : l.gamma); });
    W += (charges.q || 0) * (C.x - B.x);
    (charges.bandes || []).forEach(b => { const a = Math.max(B.x, B.x + b.x0), c2 = Math.min(C.x, B.x + b.x1); if (c2 > a) W += b.q * (c2 - a); });
    // résistance sur le plan : φ équivalent et cohésion par couche
    const Lp = Math.hypot(C.x - A.x, C.z - A.z); let sumT = 0, K = 0;
    cx.L.forEach(l => { const ov = Math.max(0, Math.min(l.zt, C.z) - Math.max(l.zb, A.z)); if (ov <= 0) return; const li = Lp * ov / Math.max(1e-6, C.z - A.z); sumT += li * Math.tan(l.phi * RAD) / f.mPhi; K += li * l.c / f.mC; });
    const phi = Math.atan(sumT / Lp);
    const kh = charges.kh || 0, kv = charges.kv || 0;
    const Wv = { x: -kh * W, z: -(1 - kv) * W };
    const sv = { x: Math.cos(rho), z: Math.sin(rho) }, mm = { x: -Math.sin(rho), z: Math.cos(rho) };
    const r = { x: mm.x * Math.cos(phi) + sv.x * Math.sin(phi), z: mm.z * Math.cos(phi) + sv.z * Math.sin(phi) };
    // -Pa d + R r + K s + W = 0
    const bx = -(Wv.x + K * sv.x), bz = -(Wv.z + K * sv.z);
    const det = (-d.x) * r.z - r.x * (-d.z); if (Math.abs(det) < 1e-9) continue;
    const Pa = (bx * r.z - r.x * bz) / det;
    if (Pa > best.Pa) best = { Pa, rho: rd, C };
  }
  // poussée minimale de dimensionnement (σ ≥ 0,2 γ z)
  const g0 = cx.L[0].gamma, Hp = B.z - A.z, Pmin = 0.2 * 0.5 * g0 * Hp * Hp;
  if (best.Pa < Pmin) best = Object.assign({}, best, { Pa: Pmin, min: true });
  const Kaeq = best.Pa / (0.5 * g0 * Hp * Hp);
  return Object.assign(best, { d, n, t, Kaeq, H: Hp });
}

/* ---------------------------------------------------------------- équilibre du mur pour une combinaison */
function equilibre(cx, f, opt) {
  // opt : { kRow (rang de base), q, bandes, kh, kv, eau, butee, semelle, kRowTop (phases) }
  const kRow = opt.kRow || 0, rows = cx.rowsG.slice(kRow, opt.kRowTop || cx.rowsG.length);
  const zb = rows[0].z0, xToe = rows[0].x0;
  const xh = Math.max(...rows.map(r => r.x1)) + cx.Lg; // massif renforcé : les géogrilles solidarisent parement et remblai à chaque niveau
  const R = p => rot({ x: p.x - xToe, z: p.z - zb }, cx.beta);
  const forces = [];
  const sol = cx.L[0];
  rows.forEach((r, i) => {
    const A = (r.x1 - r.x0) * (r.z1 - r.z0), W = cx.gG * A, c = R({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });
    forces.push({ nom: `Poids gabions R${kRow + i + 1}`, Fx: -opt.kh * W * f.gGf, Fz: -(1 - opt.kv) * W * f.gGf, x: c.x, z: c.z, fav: true, type: 'G' });
    const ws = xh - r.x1; if (ws > 0.001) { const Wt = sol.gamma * ws * (r.z1 - r.z0), ct = R({ x: (r.x1 + xh) / 2, z: (r.z0 + r.z1) / 2 }); forces.push({ nom: `Terre sur gradin / sol renforcé R${kRow + i + 1}`, Fx: -opt.kh * Wt * f.gGf, Fz: -(1 - opt.kv) * Wt * f.gGf, x: ct.x, z: ct.z, fav: true, type: 'G' }); }
  });
  const ztop = rows[rows.length - 1].z1;
  const A = R({ x: xh, z: zb }), B = R({ x: xh, z: ztop });
  const cxl = Object.assign({}, cx, { A, B, nappe: opt.eau ? cx.nappe : null });
  const p0 = poussee(cxl, A, B, f, { q: 0, bandes: [] });
  const pq = (opt.q || (opt.bandes || []).length) ? poussee(cxl, A, B, f, { q: opt.q, bandes: opt.bandes }) : p0;
  const pe = (opt.kh || opt.kv) ? poussee(cxl, A, B, f, { q: opt.q, bandes: opt.bandes, kh: opt.kh, kv: opt.kv }) : null;
  const add = (P, frac, nom, g) => { if (P <= 0.001) return; const pt = { x: A.x + (B.x - A.x) * frac, z: A.z + (B.z - A.z) * frac }; forces.push({ nom, Fx: P * p0.d.x * g, Fz: P * p0.d.z * g, x: pt.x, z: pt.z, fav: false, type: 'P' }); };
  add(p0.Pa, 1 / 3, 'Poussée des terres', f.gG);
  add(pq.Pa - p0.Pa, 1 / 2, 'Poussée des surcharges', f.gQ);
  if (pe) add(pe.Pa - pq.Pa, 0.6, 'Surpoussée sismique', 1);
  if (opt.eau && cx.nappe && kRow === 0) {
    const hw = Math.max(0, cx.zwAm - A.z), hav = Math.max(0, cx.zwAv), Pw = 0.5 * GW * (hw * hw - hav * hav) * f.gG;
    if (Pw > 0) forces.push({ nom: 'Poussée de l’eau (différentielle)', Fx: -Pw, Fz: 0, x: A.x, z: A.z + hw / 3, fav: false, type: 'W' });
    const Bw = Math.hypot(A.x, A.z), U = 0.5 * GW * (hw + hav) * Bw * f.gG;
    if (U > 0) forces.push({ nom: 'Sous-pression sous la base', Fx: 0, Fz: U, x: A.x * (hw + 2 * hav) / (3 * Math.max(1e-6, hw + hav)) * 0 + A.x * (2 * hw + hav) / (3 * Math.max(1e-6, hw + hav)), z: 0, fav: false, type: 'W' });
  }
  // butée en pied
  let butee = 0;
  if (kRow === 0 && opt.butee && opt.butee.mode !== 'aucune' && cx.D > 0) {
    const sb = cx.couche(-0.01), phi = Math.atan(Math.tan(sb.phi * RAD) / f.mPhi), c = sb.c / f.mC;
    const K = opt.butee.mode === 'repos' ? 1 - Math.sin(phi) : Math.pow(Math.tan(Math.PI / 4 + phi / 2), 2) * (opt.butee.mode === 'reduite' ? (+opt.butee.reduc || 0.5) : 1);
    butee = (0.5 * sb.gamma * cx.D * cx.D * K + 2 * c * Math.sqrt(K) * cx.D * (opt.butee.mode === 'repos' ? 0 : 1)) / f.rE;
    if (butee > 0) forces.push({ nom: 'Butée des terres en pied', Fx: butee, Fz: 0, x: 0, z: cx.D / 3, fav: true, type: 'Bu' });
  }
  let Fx = 0, Fz = 0, Ms = 0, Mr = 0;
  forces.forEach(F => { Fx += F.Fx; Fz += F.Fz; F.M = F.x * F.Fz - F.z * F.Fx; [F.x * F.Fz, -F.z * F.Fx].forEach(mm => { if (mm > 0) Mr += mm; else Ms -= mm; }); });
  const u = { x: Math.cos(cx.beta), z: -Math.sin(cx.beta) }, nb = { x: Math.sin(cx.beta), z: Math.cos(cx.beta) };
  const N = -(Fx * nb.x + Fz * nb.z), T = -(Fx * u.x + Fz * u.z);
  const Bw = Math.hypot(A.x, A.z), sPos = N > 0 ? (Ms - Mr) / N : 0, e = Bw / 2 - sPos;
  return { forces, N, T, Ms, Mr, Bw, e, sPos, A, B, Pa: p0.Pa, Paq: pq.Pa, Pae: pe ? pe.Pa : 0, rho: pq.rho, Kaeq: p0.Kaeq, KaeqQ: pq.Kaeq, pmin: !!p0.min, butee, zb };
}
function portance(cx, eq, f, largeur) {
  const sb = cx.couche(-0.01), phi = Math.atan(Math.tan(sb.phi * RAD) / f.mPhi), c = sb.c / f.mC;
  const Bt = largeur || eq.Bw, Bp = Math.max(0.05, Bt - 2 * Math.abs(eq.e));
  const Nq = Math.exp(Math.PI * Math.tan(phi)) * Math.pow(Math.tan(Math.PI / 4 + phi / 2), 2);
  const Nc = phi > 1e-3 ? (Nq - 1) / Math.tan(phi) : 5.14, Ng = 2 * (Nq - 1) * Math.tan(phi);
  const ratio = eq.N > 0 ? Math.max(0, 1 - Math.max(0, eq.T - eq.butee) / (eq.N + Bp * c / Math.max(Math.tan(phi), 1e-3))) : 0;
  const iq = ratio * ratio, ig = ratio * ratio * ratio, ic = phi > 1e-3 ? iq - (1 - iq) / (Nc * Math.tan(phi)) : 1;
  const qult = c * Nc * ic + sb.gamma * cx.D * Nq * iq + 0.5 * sb.gamma * Bp * Ng * ig;
  return { qult, qref: eq.N / Bp, Bp, Nq, Nc, Ng, iq };
}
const comprimee = (e, B) => Math.max(0, Math.min(1, 3 * (0.5 - Math.abs(e) / B)));

/* ---------------------------------------------------------------- stabilité générale : Bishop (cercles) et Spencer (surfaces quelconques) */
function prepGlobal(cx, chg, f) {
  const rws = cx.gg ? cx.rowsG.map(r => Object.assign({}, r, { x1: r.x1 + cx.Lg })) : cx.rowsG;
  const inWall = (x, z) => rws.some(r => x > r.x0 + 1e-6 && x < r.x1 - 1e-6 && z > r.z0 + 1e-6 && z < r.z1 - 1e-6);
  const H = cx.H, xh = cx.xheel;
  const surface = x => { if (x < 0) return cx.D; if (x <= xh) { let t = -1e9; rws.forEach(r => { if (x >= r.x0 && x <= r.x1) t = Math.max(t, r.z1); }); return Math.max(t, H); } return cx.surfArr(x + (cx.B.x - xh)); };
  const dz = 0.1;
  const colonne = (x, zb) => { let w = 0; const top = surface(x); for (let z = zb + dz / 2; z < top; z += dz) w += (inWall(x, z) ? cx.gG : cx.couche(z).gamma) * dz; let q = 0; if (x > xh) { q = chg.q || 0; (chg.bandes || []).forEach(b => { if (x - xh >= b.x0 && x - xh <= b.x1) q += b.q; }); } return w + q * f.gQ; };
  const pore = (x, zb) => cx.nappe ? Math.max(0, cx.nappe(x) - zb) * GW : 0;
  return { inWall, surface, colonne, pore, H, xh };
}
function tranches(g, pts, n, f) {
  // pts : surface de rupture (polyligne, x croissant). Renvoie les tranches ou null si inadmissible
  const x0 = pts[0].x, x1 = pts[pts.length - 1].x; if (x1 - x0 < 0.3) return null;
  const zAt = x => { for (let i = 1; i < pts.length; i++) if (x <= pts[i].x) { const a = pts[i - 1], b = pts[i]; return a.z + (x - a.x) / (b.x - a.x) * (b.z - a.z); } return pts[pts.length - 1].z; };
  const b = (x1 - x0) / n, sl = [];
  for (let k = 0; k < n; k++) {
    const xa = x0 + k * b, xb = xa + b, x = xa + b / 2, za = zAt(xa), zbb = zAt(xb), z = (za + zbb) / 2;
    if (g.inWall(x, z) || z > g.surface(x) + 0.01) return null;
    const alpha = Math.atan2(zbb - za, b);
    const c = g.inWall(x, z + 0.05) ? null : null; // la base ne traverse pas le mur (vérifié ci-dessus)
    const lay = { phi: 0, c: 0 }; const L = g.couche ? g.couche(z) : null;
    sl.push({ x, z, b, alpha, W: g.colonne(x, z) * b, u: g.pore(x, z) });
  }
  return sl;
}
function attacheSol(cx, sl, f) { sl.forEach(s => { const l = cx.couche(s.z); s.tp = Math.tan(l.phi * RAD) / f.mPhi; s.c = l.c / f.mC; }); return sl; }
function bishopF(sl, xc, zc, R, kh) {
  let drive = 0; sl.forEach(q => { const sa = (q.x - xc) / R; drive += q.W * sa + kh * q.W * (zc - q.z) / R; }); if (drive <= 0.05) return null;
  let F = 1.5;
  for (let it = 0; it < 40; it++) { let res = 0; sl.forEach(q => { const sa = (q.x - xc) / R, ca = Math.sqrt(Math.max(1e-6, 1 - sa * sa)); const ma = ca + sa * q.tp / F; res += (q.c * q.b + (q.W - q.u * q.b) * q.tp) / Math.max(ma, 0.2); }); const Fn = res / drive; if (Math.abs(Fn - F) < 1e-4) { F = Fn; break; } F = Fn; }
  return F > 0 ? F : null;
}
function spencerF(sl, kh, x0, z0) {
  x0 = x0 || 0; z0 = z0 || 0; // moments pris autour d'un point au-dessus de la surface (centre du cercle critique)
  // équilibre de chaque tranche (masse se déplaçant vers −x) : W + N·n + S·e + Q·d = 0, S = (c·l + N′·tanφ)/F
  const Qs = (F, th) => sl.map(q => { const ca = Math.cos(q.alpha), l = q.b / Math.max(0.05, ca), U = q.u * l, a = q.c * l / F, m = q.tp / F, W = q.W, kh2 = kh * W;
    const amt = q.alpha - th, c1 = Math.cos(amt), s1 = Math.sin(amt);
    const Np = (W * Math.cos(th) - kh2 * Math.sin(th) - U * c1 - a * s1) / Math.max(0.05, c1 + m * s1);
    const S = a + m * Math.max(0, Np);
    return kh2 * Math.cos(th) + W * Math.sin(th) + (Np + U) * s1 - S * c1; });
  const sumF = (F, th) => Qs(F, th).reduce((s, v) => s + v, 0);
  const sumM = (F, th) => { const Q = Qs(F, th); return Q.reduce((s, v, i) => s + v * ((sl[i].x - x0) * Math.sin(th) - (sl[i].z - z0) * Math.cos(th)), 0); };
  const racine = (fn) => { let a = 0.3, b = 8, fa = fn(a), fb = fn(b); if (fa * fb > 0) return null; for (let i = 0; i < 50; i++) { const c = (a + b) / 2, fc = fn(c); if (fa * fc <= 0) { b = c; fb = fc; } else { a = c; fa = fc; } } return (a + b) / 2; };
  let best = null, prev = null;
  for (let th = -0.35; th <= 0.75; th += 0.05) {
    const Ff = racine(F => sumF(F, th)), Fm = racine(F => sumM(F, th));
    if (Ff == null || Fm == null) { prev = null; continue; }
    const d = Ff - Fm;
    if (prev && prev.d * d <= 0) { const t = prev.d / (prev.d - d); return { F: prev.Ff + t * (Ff - prev.Ff), theta: prev.th + t * (th - prev.th) }; }
    if (!best || Math.abs(d) < Math.abs(best.d)) best = { d, Ff, th };
    prev = { d, Ff, th };
  }
  return best ? { F: best.Ff, theta: best.th, approx: true } : null;
}
function stabiliteGenerale(cx, f, chg, opts) {
  const g = prepGlobal(cx, chg, f); g.couche = cx.couche;
  const H = cx.H, xh = cx.xheel, kh = chg.kh || 0, rapide = opts && opts.rapide;
  let best = null;
  const essai = (xc, zc, zt) => {
    const R = zc - zt; if (R <= 0) return;
    const xs = []; for (let k = 0; k <= 300; k++) { const x = xc - R + 2 * R * k / 300; const za = zc - Math.sqrt(Math.max(0, R * R - (x - xc) ** 2)); if (za < g.surface(x) - 0.01) xs.push(x); }
    if (xs.length < 4) return; const x0 = xs[0], x1 = xs[xs.length - 1]; if (x1 - x0 < 0.5 * H) return;
    const pts = []; for (let k = 0; k <= 30; k++) { const x = x0 + (x1 - x0) * k / 30; pts.push({ x, z: zc - Math.sqrt(Math.max(0, R * R - (x - xc) ** 2)) }); }
    const sl = tranches(g, pts, rapide ? 20 : 30, f); if (!sl) return; attacheSol(cx, sl, f);
    const F = bishopF(sl, xc, zc, R, kh); if (F && (!best || F < best.F)) best = { F, xc, zc, R, x0, x1, pts };
  };
  const st = Math.max(0.25, H / (rapide ? 5 : 8));
  for (let xc = -H; xc <= xh + H; xc += st) for (let zc = H * 0.8; zc <= H * 2.6; zc += st) for (const k of [0.15, 0.35, 0.6, 1.0]) essai(xc, zc, -k * H);
  if (best && !rapide) { const b0 = best; const s2 = st / 4; for (let xc = b0.xc - st; xc <= b0.xc + st; xc += s2) for (let zc = b0.zc - st; zc <= b0.zc + st; zc += s2) for (let dzt = -0.2 * H; dzt <= 0.2 * H; dzt += 0.05 * H) essai(xc, zc, b0.zc - b0.R + dzt); }
  let spencer = null;
  if (best && !rapide) {
    // Spencer : sur le cercle critique, puis surfaces non circulaires obtenues par perturbation
    const base = []; for (let k = 0; k <= 10; k++) base.push(best.pts[k * 3]);
    const evalS = pts => { const sl = tranches(g, pts, 30, f); if (!sl) return null; attacheSol(cx, sl, f); const r = spencerF(sl, kh, best.xc, best.zc); return r && !r.approx && r.F > 0.2 ? r.F : null; };
    let cur = base.map(p => ({ x: p.x, z: p.z })), Fc = evalS(cur);
    if (!Fc) { cur = best.pts.map(p => ({ x: p.x, z: p.z })); Fc = evalS(cur); }
    if (Fc) {
      spencer = { F: Fc, pts: cur, cercle: Fc };
      let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let it = 0; it < 300; it++) {
        const cand = cur.map((p, i) => (i === 0 || i === cur.length - 1) ? { x: p.x + (rnd() - 0.5) * 0.06 * H, z: p.z } : { x: p.x, z: p.z + (rnd() - 0.5) * 0.06 * H });
        cand[0].z = g.surface(cand[0].x); cand[cand.length - 1].z = g.surface(cand[cand.length - 1].x);
        let ok = true; for (let i = 1; i < cand.length; i++) if (cand[i].x <= cand[i - 1].x) ok = false;
        for (let i = 1; i < cand.length - 1 && ok; i++) { const a1 = Math.atan2(cand[i].z - cand[i - 1].z, cand[i].x - cand[i - 1].x), a2 = Math.atan2(cand[i + 1].z - cand[i].z, cand[i + 1].x - cand[i].x); if (a2 < a1 - 0.02) ok = false; }
        if (!ok) continue; const F = evalS(cand); if (F && F < Fc) { Fc = F; cur = cand; }
      }
      spencer.F = Fc; spencer.pts = cur;
    }
  }
  return { bishop: best, spencer };
}

/* ---------------------------------------------------------------- tassements (méthode œdométrique simplifiée, diffusion 2:1) */
function tassement(cx, eqELS) {
  const B = eqELS.Bw, e = eqELS.e, N = eqELS.N; const sb = cx.couche(-0.01);
  const qmoy = N / B, qnet = Math.max(0, qmoy - sb.gamma * cx.D);
  const qmax = e <= B / 6 ? qmoy * (1 + 6 * e / B) : 2 * N / (3 * (B / 2 - e)), qmin = e <= B / 6 ? qmoy * (1 - 6 * e / B) : 0;
  const s = q => { let tot = 0; const dz = 0.25; for (let z = dz / 2; z < 3 * B; z += dz) { const lay = cx.couche(-z); const ds = Math.max(0, q - sb.gamma * cx.D) * B / (B + z); const sv0 = lay.gamma * (cx.D + z); if (ds < 0.1 * sv0) break; tot += ds * dz / (Math.max(1, lay.E) * 1000); } return tot; };
  const sm = s(qmoy), sAv = s(qmax), sAr = s(qmin);
  return { s: sm * 1000, sToe: sAv * 1000, sHeel: sAr * 1000, tilt: (sAv - sAr) / B * 100, qnet };
}

/* ---------------------------------------------------------------- semelle béton non armée (EC2 §12.9.3) */
function semelle(cx, eqELU) {
  const fd = cx.fd; if (fd.type !== 'beton') return null;
  const a = (+fd.debord || 0) / 100, h = (+fd.ep || 0) / 100, Bf = eqELU.Bw + 2 * a;
  const sgd = eqELU.N / Math.max(0.05, Bf - 2 * Math.abs(eqELU.e)) / 1000; // MPa
  const fctd = 0.8 * 1.8 / 1.5; // C25/30
  const hmin = a > 0 ? 0.85 * a * Math.sqrt(3 * sgd / fctd) : 0;
  const glisGabBeton = eqELU.T > 0 ? eqELU.N * Math.tan(30 * RAD) / eqELU.T : 99; // gabion sur béton : frottement ≈ 30°
  return { Bf, a, h, hmin, sgd, ok: h >= hmin, glis: glisGabBeton };
}

/* ---------------------------------------------------------------- géogrilles (nappe par nappe) */
function geogrilles(cx, f, chg) {
  const gg = cx.gg; if (!gg) return null;
  const sol = cx.L[0], phi = Math.atan(Math.tan(sol.phi * RAD) / f.mPhi), Ka = Math.pow(Math.tan(Math.PI / 4 - phi / 2), 2);
  const Sv = (+gg.espacement || 50) / 100, H = cx.H, Lg = cx.Lg, Ci = +gg.ci || 0.8, Td = +gg.Tadm || 25;
  const out = []; const n = Math.max(1, Math.floor((H * 100 - 1) / (+gg.espacement || 50)));
  for (let i = 1; i <= n; i++) {
    const z = H - i * Sv; const prof = H - z; const sv = sol.gamma * prof + (chg.q || 0) * f.gQ / f.gG;
    const T = Ka * sv * Sv * f.gG;
    const Lact = Math.max(0, z) * Math.tan(Math.PI / 4 - phi / 2); const Le = Math.max(0, Lg + cx.xback - cx.xback - Lact);
    const Pr = 2 * Le * sol.gamma * prof * Math.tan(phi) * Ci;
    out.push({ i, z: r2(z), T: r1(T), Td, fsR: r2(Td / Math.max(T, 0.01)), Le: r2(Le), Pr: r1(Pr), fsA: r2(Pr / Math.max(T, 0.01)) });
  }
  // glissement direct sur la nappe la plus basse
  const zl = H - n * Sv, Wb = sol.gamma * (H - zl) * Lg, Pal = 0.5 * Ka * sol.gamma * (H - zl) ** 2 * f.gG;
  const glis = Wb * Math.tan(phi) * (+gg.cds || 0.8) / Math.max(Pal, 0.01);
  return { nappes: out, Ka: r2(Ka), glissementDirect: r2(glis) };
}

/* ---------------------------------------------------------------- calcul complet */
function stabilite2(o, cat, ratios, opts) {
  opts = opts || {};
  if (o.mur === false || !o.section.length || !['soutenement', 'berge', 'seuil', 'renforce'].includes(o.type)) return null;
  const s = o.sol, cx = contexte(o, cat, ratios);
  const ec7 = s.methode === 'ec7'; const app = APPROCHES[s.approche || 'FR'] || APPROCHES.FR;
  const FS = +ratios.fsMin || 1.5, FSP = +ratios.fsPortance || 3;
  const chg = { q: +s.q || 0, bandes: cx.bandes };
  const butee = { mode: s.butee || 'aucune', reduc: +s.buteeReduc || 0.5 };
  const sit = [];
  const verifSit = (id, nom, f, extra) => {
    const eq = equilibre(cx, f, Object.assign({ q: chg.q, bandes: chg.bandes, kh: 0, kv: 0, eau: true, butee }, extra));
    const largeur = cx.fd.type === 'beton' ? eq.Bw + 2 * (+cx.fd.debord || 0) / 100 : eq.Bw;
    const pt = portance(cx, eq, f, largeur);
    const sb = cx.couche(-0.01), phiB = Math.atan(Math.tan(sb.phi * RAD) / f.mPhi), cB = sb.c / f.mC;
    const Rg = (eq.N * Math.tan(phiB) + cB * pt.Bp) / f.rH + eq.butee;
    const Tdrive = eq.T + eq.butee; // T est déjà diminuée de la butée (force favorable) : on la rajoute ici pour l'afficher en résistance
    const V = [];
    if (id === 'ELS') {
      const fr = comprimee(eq.e, eq.Bw);
      V.push({ nom: 'Excentricité — base entièrement comprimée (ELS quasi-permanent)', val: r2(fr * 100), seuil: 100, unite: '%', ok: fr >= 0.999, detail: `e = ${r2(eq.e)} m ; B/6 = ${r2(eq.Bw / 6)} m` });
      return { id, nom, verifs: V, eq, pt };
    }
    if (ec7 || id === 'ACC') {
      V.push({ nom: 'Glissement sur la base', val: r2(Rg / Math.max(Tdrive, 0.01)), seuil: 1, ok: Rg >= Tdrive, detail: `Hd = ${r1(Tdrive)} kN/ml ; Rd = (N·tanφ + c·B')/${f.rH}${eq.butee ? ' + butée ' + r1(eq.butee) : ''} = ${r1(Rg)} kN/ml` });
      const Rv = pt.qult * pt.Bp / f.rV, qadm = +s.qadm > 0 ? +s.qadm * pt.Bp : null;
      V.push({ nom: 'Portance (poinçonnement)', val: r2((qadm || Rv) / Math.max(eq.N, 0.01)), seuil: 1, ok: (qadm || Rv) >= eq.N, detail: `Vd = ${r1(eq.N)} kN/ml ; ${qadm ? 'q adm saisie × B′ = ' + r1(qadm) : 'Rd = q ult·B′/' + f.rV + ' = ' + r1(Rv)} kN/ml (B′ = ${r2(pt.Bp)} m)` });
      const fr = comprimee(eq.e, eq.Bw); V.push({ nom: 'Surface comprimée de la base', val: r2(fr * 100), seuil: id === 'ACC' ? 10 : 10, unite: '%', ok: fr >= 0.1, detail: `e = ${r2(eq.e)} m sur B = ${r2(eq.Bw)} m (critère usuel NF P94-261 : ≥ 10 % à l’ELU)` });
    } else {
      V.push({ nom: 'Glissement sur la base', val: r2(Rg / Math.max(Tdrive, 0.01)), seuil: FS, ok: Rg / Math.max(Tdrive, 0.01) >= FS, detail: `T = ${r1(Tdrive)} kN/ml ; résistance ${r1(Rg)} kN/ml` });
      V.push({ nom: 'Renversement', val: r2(eq.Mr > 0 ? eq.Ms / eq.Mr : 99), seuil: FS, ok: (eq.Mr > 0 ? eq.Ms / eq.Mr : 99) >= FS, detail: `M stab ${r1(eq.Ms)} ; M renv ${r1(eq.Mr)} kN·m/ml` });
      const fsp = +s.qadm > 0 ? +s.qadm / pt.qref : pt.qult / pt.qref;
      V.push({ nom: 'Portance (poinçonnement)', val: r2(fsp), seuil: +s.qadm > 0 ? 1 : FSP, ok: fsp >= (+s.qadm > 0 ? 1 : FSP), detail: `q réf ${r1(pt.qref)} kPa ; q ult ${r1(pt.qult)} kPa (B′ = ${r2(pt.Bp)} m)` });
      V.push({ nom: 'Excentricité (base comprimée)', val: r2(eq.e), seuil: r2(eq.Bw / 6), inverse: true, ok: Math.abs(eq.e) <= eq.Bw / 6 + 1e-6, detail: `e = ${r2(eq.e)} m ; B/6 = ${r2(eq.Bw / 6)} m` });
    }
    return { id, nom, verifs: V, eq, pt };
  };
  // ELU durable
  const combis = ec7 ? app.combis : ['G'];
  combis.forEach(k => sit.push(verifSit('ELU', ec7 ? 'ELU durable — ' + COMBIS[k].nom : 'Situation durable (coefficients globaux)', COMBIS[k], {})));
  // EQU (renversement selon EC7)
  if (ec7) {
    const fE = { gG: 1.1, gGf: 0.9, gQ: 1.5, mPhi: 1.25, mC: 1.25, rH: 1, rV: 1, rE: 1 };
    const eq = equilibre(cx, fE, { q: chg.q, bandes: chg.bandes, kh: 0, kv: 0, eau: true, butee: { mode: 'aucune' } });
    sit[0].verifs.splice(1, 0, { nom: 'Renversement (EQU)', val: r2(eq.Mr > 0 ? eq.Ms / eq.Mr : 99), seuil: 1, ok: eq.Ms >= eq.Mr, detail: `Mstb,d = ${r1(eq.Ms)} ≥ Mdst,d = ${r1(eq.Mr)} kN·m/ml (γG,dst 1,1 ; γG,stb 0,9 ; γQ 1,5 ; tanφ/1,25)` });
  }
  // accidentel sismique
  if (+s.kh > 0 || +s.kv > 0) sit.push(verifSit('ACC', 'ELU accidentel sismique (pseudo-statique)', COMBIS.G, { kh: +s.kh, kv: +s.kv, q: chg.q * 0.2 }));
  // ELS
  sit.push(verifSit('ELS', 'ELS quasi-permanent', COMBIS.G, { q: chg.q * 0.3 }));
  const main = sit[0], eqC = verifSit('C', 'caractéristique', COMBIS.G, {}).eq;
  // stabilité interne : joints + grillage
  const gt = cx.gG / GW, phiStar = 25 * gt - 10, sigAdm = (50 * gt - 30) * GW;
  const fJ = ec7 ? COMBIS[combis[0]] : COMBIS.G;
  const joints = [];
  for (let k = 1; k < cx.rowsG.length; k++) {
    const a = equilibre(cx, fJ, { kRow: k, q: chg.q, bandes: chg.bandes, kh: 0, kv: 0, eau: false, butee: { mode: 'aucune' } });
    const ov = Math.min(cx.rowsG[k].x1, cx.rowsG[k - 1].x1) - Math.max(cx.rowsG[k].x0, cx.rowsG[k - 1].x0);
    const Rf = a.N * Math.tan(phiStar * RAD), Rm = cx.Tm;
    const fsG = a.T > 0 ? (Rf + Rm) / a.T : 99, fsF = a.T > 0 ? Rf / a.T : 99;
    const sig = a.N / Math.max(0.05, Math.min(ov, a.Bw - 2 * Math.abs(a.e)));
    const seuil = ec7 ? 1.1 : FS;
    joints.push({ niveau: r2(cx.rowsG[k].z0), T: r1(a.T), N: r1(a.N), FSg: r2(fsG), FSfrot: r2(fsF), sig: r1(sig), sigAdm: r1(sigAdm), grillage: r1(Math.max(0, a.T * seuil - Rf)), ok: fsG >= seuil && sig <= sigAdm });
  }
  // stabilité générale
  const fGl = ec7 ? COMBIS[app.glob] : COMBIS.G;
  const glob = stabiliteGenerale(cx, fGl, { q: chg.q, bandes: chg.bandes, kh: 0 }, opts);
  const seuilGl = ec7 ? 1.0 : FS;
  const gV = [];
  if (glob.bishop) gV.push({ nom: `Stabilité générale — Bishop (cercles)${ec7 ? ', ' + app.glob : ''}`, val: r2(glob.bishop.F), seuil: seuilGl, ok: glob.bishop.F >= seuilGl, detail: `cercle critique : centre (${r2(glob.bishop.xc)} ; ${r2(glob.bishop.zc)}) m, rayon ${r2(glob.bishop.R)} m${ec7 ? ' — résistances divisées par 1,25 (M2)' : ''}` });
  if (glob.spencer) gV.push({ nom: 'Stabilité générale — Spencer (surface quelconque)', val: r2(glob.spencer.F), seuil: seuilGl, ok: glob.spencer.F >= seuilGl, detail: `surface non circulaire optimisée (cercle seul : ${r2(glob.spencer.cercle)})` });
  if (+s.kh > 0) { const ga = stabiliteGenerale(cx, COMBIS.G, { q: chg.q * 0.2, bandes: chg.bandes, kh: +s.kh }, { rapide: true }); if (ga.bishop) gV.push({ nom: 'Stabilité générale sismique — Bishop', val: r2(ga.bishop.F), seuil: 1, ok: ga.bishop.F >= 1, detail: `kh = ${s.kh}` }); }
  main.verifs.push(...gV);
  // géogrilles
  const geo = geogrilles(cx, ec7 ? COMBIS[combis[0]] : COMBIS.G, chg);
  if (geo) {
    const sR = ec7 ? 1 : FS, worstR = Math.min(...geo.nappes.map(n => n.fsR)), worstA = Math.min(...geo.nappes.map(n => n.fsA));
    main.verifs.push({ nom: 'Géogrilles : rupture des nappes', val: r2(worstR), seuil: sR, ok: worstR >= sR, detail: `nappe la plus chargée ; résistance de calcul ${cx.gg.Tadm} kN/m` });
    main.verifs.push({ nom: 'Géogrilles : arrachement', val: r2(worstA), seuil: ec7 ? 1.3 : FS, ok: worstA >= (ec7 ? 1.3 : FS), detail: 'longueur d’ancrage au-delà du coin de Rankine' });
    main.verifs.push({ nom: 'Géogrilles : glissement direct', val: geo.glissementDirect, seuil: ec7 ? 1.1 : FS, ok: geo.glissementDirect >= (ec7 ? 1.1 : FS), detail: 'massif renforcé glissant sur la nappe la plus basse' });
  }
  // semelle, tassements, phases, durabilité, remplissage
  const sem = semelle(cx, main.eq);
  if (sem) main.verifs.push({ nom: 'Semelle béton non armée (épaisseur)', val: r2(sem.h), seuil: r2(sem.hmin), ok: sem.ok, detail: `débord ${r2(sem.a)} m, σ = ${r2(sem.sgd)} MPa → h mini ${r2(sem.hmin)} m (EC2 §12.9.3, C25/30) ; sinon armer la semelle` });
  const els = sit.find(x => x.id === 'ELS');
  const tas = tassement(cx, els.eq);
  const phases = [];
  for (let k = 1; k <= cx.rowsG.length; k++) {
    const eq = equilibre(cx, COMBIS.G, { kRow: 0, kRowTop: k, q: 5, bandes: [], kh: 0, kv: 0, eau: false, butee: { mode: 'aucune' } });
    const sb = cx.couche(-0.01);
    const fsg = eq.T > 0 ? eq.N * Math.tan(sb.phi * RAD) / eq.T : 99, fsr = eq.Mr > 0 ? eq.Ms / eq.Mr : 99;
    phases.push({ k, h: r2(cx.rowsG[k - 1].z1), fsg: r2(fsg), fsr: r2(fsr), ok: fsg >= 1.3 && fsr >= 1.3 });
  }
  const rev = revetementDe(cx.prod), expo = o.durabilite && o.durabilite.exposition || 'sec', vise = +(o.durabilite && o.durabilite.duree) || 50;
  const vie = (DURABILITE.vie[rev] || {})[expo] || 0;
  const dur = { revetement: rev, exposition: expo, expoNom: DURABILITE.expositions[expo], duree: vise, vie, ok: vie >= vise, conseil: Object.entries(DURABILITE.vie).filter(([k, v]) => v[expo] >= vise).map(([k]) => k)[0] || 'aucun revêtement standard : protection spéciale' };
  const remp = [];
  if (ratios.densiteRoche < 2.4) remp.push('Masse volumique de la roche < 2,4 t/m³ : poids du mur trop faible, pierre à éviter.');
  if (ratios.porosite > 0.4) remp.push('Porosité > 40 % : remplissage trop lâche (déformations).');
  if (ratios.porosite < 0.3) remp.push('Porosité < 30 % : valeur optimiste, vérifie le remplissage réel.');
  if (o.remplissage && +o.remplissage.LA > 40) remp.push(`Coefficient Los Angeles ${o.remplissage.LA} > 40 : pierre trop tendre.`);
  if (o.remplissage && o.remplissage.gelif) remp.push('Pierre gélive : à proscrire en zone de gel.');
  if (tas.s > 50) remp.push(`Tassement estimé ${r1(tas.s)} mm : préférer des gabions souples et consulter un bureau d’études.`);
  const verifsTous = sit.flatMap(x => x.verifs);
  const ok = verifsTous.every(v => v.ok) && joints.every(j => j.ok) && (!sem || sem.ok) && phases.every(p => p.ok);
  const conseil = ok ? 'Section satisfaisante au stade du pré-dimensionnement.' : 'Pistes : élargir la base, ajouter un fruit de 6°, des redans côté terre, une butée, ou lancer l’optimisation automatique.';
  return {
    v2: true, H: cx.H, B: cx.xheel, gG: r2(cx.gG), rows: cx.rowsG, fruit: o.fruit || 0, methode: ec7 ? 'Eurocode 7 — ' + app.nom : 'Coefficients de sécurité globaux',
    situations: sit, verifs: main.verifs, base: Object.assign({}, eqC, { Paq: eqC.Paq }), forces: eqC.forces, joints, phiStar: r1(phiStar), sigAdm: r1(sigAdm), Tm: cx.Tm,
    glob: glob.bishop, spencer: glob.spencer, geogrilles: geo, semelle: sem, tassement: tas, phases, durabilite: dur, remplissage: remp,
    strat: cx.L, terrain: cx.terr, ok, conseil, qult: r1(main.pt.qult), qref: r1(main.pt.qref), Bp: r2(main.pt.Bp), Kaeq: r2(eqC.Kaeq), pmin: eqC.pmin
  };
}

/* ---------------------------------------------------------------- optimisation de la section */
function optimiser(o, cat, ratios, onProgress) {
  const res = []; const ratiosB = [0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.8, 0.9, 1.0], fruits = [0, 6, 10], redans = ['exterieur', 'interieur'];
  const cands = []; ratiosB.forEach(rb => fruits.forEach(fr => redans.forEach(rd => cands.push({ rb, fr, rd }))));
  let i = 0; const vus = new Set();
  return new Promise(resolve => {
    const pas = () => {
      const t0 = Date.now();
      while (i < cands.length && Date.now() - t0 < 60) {
        const c = cands[i++]; const v = G.clone(o); v.ratioBase = c.rb; v.fruit = c.fr; v.redans = c.rd; v.sectionAutoOff = false; v.manuel = {}; v.section = G.sectionAuto(v, cat);
        const sig = JSON.stringify([v.section, c.fr]); if (vus.has(sig)) continue; vus.add(sig);
        const st = stabilite2(v, cat, ratios, { rapide: true }); if (!st) continue;
        const Q = G.quantites(v, cat, ratios); const p = G.chiffrage(v, cat, ratios, Q);
        res.push({ ratioBase: c.rb, fruit: c.fr, redans: c.rd, ok: st.ok, ht: p.ht, V: Q.V, B: Q.Bbase, nok: st.verifs.filter(x => !x.ok).length + st.joints.filter(j => !j.ok).length });
      }
      if (onProgress) onProgress(i / cands.length);
      if (i < cands.length) setTimeout(pas, 0); else { res.sort((a, b) => (b.ok - a.ok) || a.ht - b.ht || a.nok - b.nok); resolve(res); }
    };
    pas();
  });
}

const API = { _int: { prepGlobal, tranches, attacheSol, bishopF, spencerF, stabiliteGenerale }, TYPES_SOL, APPROCHES, COMBIS, DURABILITE, stabilite2, optimiser, tmGrillage, revetementDe, contexte };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else { root.GEO = API; if (root.GE) { root.GE.stabiliteV1 = root.GE.stabilite; root.GE.stabilite = (o, c, r) => stabilite2(o, c, r); } }
})(this);
