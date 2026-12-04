// Textures procédurales (aucun fichier image : tout fonctionne hors ligne)
import * as THREE from 'three';

export function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// bruit de valeur périodique (texture raccordable)
function lattice(n, r) { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r(); return a; }
export function makeFbm(seed, base = 4, oct = 5) {
  const r = rng(seed), L = []; for (let o = 0; o < oct; o++) { const n = base << o; L.push({ n, v: lattice(n, r) }); }
  const sm = t => t * t * (3 - 2 * t);
  return (x, y) => { // x, y dans [0,1)
    let s = 0, amp = 1, tot = 0;
    for (const { n, v } of L) {
      const fx = x * n, fy = y * n, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
      const i0 = ((x0 % n) + n) % n, j0 = ((y0 % n) + n) % n, i1 = (i0 + 1) % n, j1 = (j0 + 1) % n;
      const a = v[j0 * n + i0], b = v[j0 * n + i1], c = v[j1 * n + i0], d = v[j1 * n + i1];
      s += amp * (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty); tot += amp; amp *= 0.5;
    }
    return s / tot;
  };
}
export function noise3(seed) { // bruit 3D simple pour déformer les géométries
  const r = rng(seed), P = new Float32Array(512); for (let i = 0; i < 512; i++) P[i] = r() * 2 - 1;
  const h = (x, y, z) => P[((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 511];
  const sm = t => t * t * (3 - 2 * t);
  return (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = sm(x - X), v = sm(y - Y), w = sm(z - Z);
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(h(X, Y, Z), h(X + 1, Y, Z), u), l(h(X, Y + 1, Z), h(X + 1, Y + 1, Z), u), v), l(l(h(X, Y, Z + 1), h(X + 1, Y, Z + 1), u), l(h(X, Y + 1, Z + 1), h(X + 1, Y + 1, Z + 1), u), v), w);
  };
}

const C = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
const cache = new Map();
let ANISO = 4;
export function setAniso(a) { ANISO = a; }
function tex(canvas, color = true, rep = 1) {
  const t = new THREE.CanvasTexture(canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep);
  t.anisotropy = ANISO; if (color) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
// carte de normales à partir d'une carte de hauteur (Float32Array n×n)
function normalFromHeight(h, n, force = 2) {
  const c = C(n), ctx = c.getContext('2d'), im = ctx.createImageData(n, n), d = im.data;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const g = (i, j) => h[((j + n) % n) * n + ((i + n) % n)];
    const dx = (g(x + 1, y) - g(x - 1, y)) * force, dy = (g(x, y + 1) - g(x, y - 1)) * force;
    const l = Math.hypot(dx, dy, 1), k = (y * n + x) * 4;
    d[k] = (-dx / l * 0.5 + 0.5) * 255; d[k + 1] = (dy / l * 0.5 + 0.5) * 255; d[k + 2] = (1 / l * 0.5 + 0.5) * 255; d[k + 3] = 255;
  }
  ctx.putImageData(im, 0, 0); return tex(c, false);
}
function paint(n, fn) { // fn(x,y) -> [r,g,b,(a)] et hauteur
  const c = C(n), ctx = c.getContext('2d'), im = ctx.createImageData(n, n), d = im.data, h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = fn(x / n, y / n), k = (y * n + x) * 4; d[k] = v[0]; d[k + 1] = v[1]; d[k + 2] = v[2]; d[k + 3] = v[4] == null ? 255 : v[4]; h[y * n + x] = v[3] || 0; }
  ctx.putImageData(im, 0, 0); return { c, h, ctx };
}
const mix = (a, b, t) => a + (b - a) * t;
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

function memo(k, f) { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); }

// ---------- herbe (couleur saison)
export function grass(saison = 'ete') {
  return memo('grass' + saison, () => {
    const n = 512, f = makeFbm(11, 4, 6), g = makeFbm(12, 32, 3);
    const pal = { printemps: [[66, 104, 40], [108, 140, 62], [146, 150, 86]], ete: [[64, 102, 36], [104, 140, 52], [150, 150, 78]], automne: [[92, 104, 44], [132, 128, 60], [160, 132, 70]], hiver: [[88, 98, 66], [120, 124, 86], [148, 140, 108]] }[saison] || [[64, 102, 36], [104, 140, 52], [150, 150, 78]];
    const { c, h, ctx } = paint(n, (x, y) => { const a = f(x, y), b = g(x, y); let col = mixc(pal[0], pal[1], cl((a - 0.35) * 2.4)); col = mixc(col, pal[2], cl((b - 0.62) * 3) * 0.6); const s = 0.85 + b * 0.3; return [col[0] * s, col[1] * s, col[2] * s, a * 0.5 + b * 0.5]; });
    // brins
    const r = rng(5); ctx.lineCap = 'round';
    for (let i = 0; i < 9000; i++) {
      const x = r() * n, y = r() * n, l = 4 + r() * 10, a = -Math.PI / 2 + (r() - 0.5) * 1.2, k = r();
      const col = mixc(pal[0], pal[2], k); ctx.strokeStyle = `rgba(${col[0] * 1.05 | 0},${col[1] * 1.05 | 0},${col[2] | 0},${0.18 + r() * 0.3})`;
      ctx.lineWidth = 0.8 + r() * 1.2; for (const ox of [0, n, -n]) for (const oy of [0, n, -n]) { ctx.beginPath(); ctx.moveTo(x + ox, y + oy); ctx.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); ctx.stroke(); }
    }
    return { map: tex(c), normalMap: normalFromHeight(h, n, 3) };
  });
}
// ---------- terre / boue / gravier
export function soil(kind = 'terre') {
  return memo('soil' + kind, () => {
    const n = 512, f = makeFbm(21, 4, 6), g = makeFbm(22, 64, 2), r = rng(23);
    const P = kind === 'boue' ? [[70, 62, 48], [96, 84, 64]] : kind === 'gravier' ? [[128, 122, 112], [176, 170, 158]] : [[104, 80, 56], [146, 116, 84]];
    const { c, h, ctx } = paint(n, (x, y) => { const a = f(x, y), b = g(x, y); const col = mixc(P[0], P[1], cl((a - 0.3) * 2)); const s = 0.8 + b * 0.35; return [col[0] * s, col[1] * s, col[2] * s, a + b * 0.4]; });
    const nb = kind === 'gravier' ? 4000 : 900;
    for (let i = 0; i < nb; i++) { const x = r() * n, y = r() * n, rad = kind === 'gravier' ? 1.5 + r() * 3.5 : 1 + r() * 2.5, v = 110 + r() * 90; ctx.fillStyle = `rgba(${v},${v * 0.95 | 0},${v * 0.88 | 0},0.9)`; ctx.beginPath(); ctx.ellipse(x, y, rad, rad * (0.6 + r() * 0.4), r() * 3, 0, 7); ctx.fill(); }
    return { map: tex(c), normalMap: normalFromHeight(h, n, 4) };
  });
}
// ---------- pierre (calcaire clair) pour les galets des gabions
export function rock(teinte = 'calcaire') {
  return memo('rock' + teinte, () => {
    const n = 256, f = makeFbm(31, 4, 6), g = makeFbm(32, 48, 2);
    const P = { calcaire: [[150, 140, 122], [204, 196, 178]], granit: [[110, 108, 106], [176, 170, 164]], gres: [[150, 112, 80], [200, 160, 116]], basalte: [[60, 60, 62], [110, 108, 104]] }[teinte] || [[150, 140, 122], [204, 196, 178]];
    const { c, h } = paint(n, (x, y) => { const a = f(x, y), b = g(x, y); const col = mixc(P[0], P[1], cl((a - 0.25) * 1.8)); const s = 0.82 + (b > 0.8 ? 0.25 : b * 0.2); return [col[0] * s, col[1] * s, col[2] * s, a * 0.7 + b * 0.3]; });
    return { map: tex(c), normalMap: normalFromHeight(h, n, 5) };
  });
}
// ---------- mur de pierres (Voronoï) : remplissage vu à travers le grillage en qualité économe
export function stoneWall(teinte = 'calcaire', cell = 6) {
  return memo('stonewall' + teinte + cell, () => {
    const n = 512, r = rng(41), pts = []; const N = cell * cell;
    for (let i = 0; i < N; i++) pts.push([((i % cell) + 0.2 + r() * 0.6) / cell, (Math.floor(i / cell) + 0.2 + r() * 0.6) / cell, 0.75 + r() * 0.5]);
    const f = makeFbm(42, 8, 4), base = { calcaire: [186, 176, 156], granit: [150, 146, 142], gres: [180, 140, 100], basalte: [92, 92, 92] }[teinte] || [186, 176, 156];
    const { c, h } = paint(n, (x, y) => {
      let d1 = 9, d2 = 9, k = 0;
      for (let i = 0; i < N; i++) { let dx = Math.abs(x - pts[i][0]); dx = Math.min(dx, 1 - dx); let dy = Math.abs(y - pts[i][1]); dy = Math.min(dy, 1 - dy); const d = Math.hypot(dx, dy * 1.25); if (d < d1) { d2 = d1; d1 = d; k = i; } else if (d < d2) d2 = d; }
      const e = cl((d2 - d1) * cell * 2.2), s = pts[k][2] * (0.8 + f(x, y) * 0.35), hh = Math.sqrt(e);
      const shade = 0.12 + 0.88 * Math.pow(hh, 1.4) * (0.75 + 0.25 * (1 - Math.hypot(x - pts[k][0], y - pts[k][1]) * cell));
      return [base[0] * s * shade, base[1] * s * shade, base[2] * s * shade, hh];
    });
    return { map: tex(c), normalMap: normalFromHeight(h, n, 6) };
  });
}
// ---------- écorce
export function bark() {
  return memo('bark', () => {
    const n = 256, f = makeFbm(51, 4, 5), g = makeFbm(52, 16, 3);
    const { c, h } = paint(n, (x, y) => { const v = f(x * 3 % 1, y * 0.5); const s = Math.abs(Math.sin((x * 18 + g(x, y) * 3) * Math.PI)); const k = 0.5 + 0.5 * s * v; return [74 * k + 20, 60 * k + 16, 46 * k + 12, k]; });
    return { map: tex(c), normalMap: normalFromHeight(h, n, 6) };
  });
}
// ---------- feuillage (masse) selon la saison
export function leaves(saison = 'ete', kind = 'feuillu') {
  return memo('leaves' + saison + kind, () => {
    const n = 256, f = makeFbm(61, 8, 4), r = rng(62);
    const P = kind === 'sapin' ? [[30, 58, 34], [58, 92, 52]] : kind === 'saule' ? [[96, 124, 60], [150, 170, 92]] : ({ printemps: [[70, 120, 40], [140, 186, 76]], ete: [[40, 66, 32], [88, 112, 56]], automne: [[150, 78, 24], [214, 150, 50]], hiver: [[96, 84, 64], [130, 116, 88]] }[saison] || [[42, 82, 30], [96, 138, 52]]);
    const { c, h, ctx } = paint(n, (x, y) => { const a = f(x, y); const col = mixc(P[0], P[1], a); return [col[0] * 0.7, col[1] * 0.7, col[2] * 0.7, a * 0.3]; });
    for (let i = 0; i < 2600; i++) { const x = r() * n, y = r() * n, s = 2 + r() * 4, col = mixc(P[0], P[1], r()); const l = 0.8 + r() * 0.45; ctx.fillStyle = `rgb(${col[0] * l | 0},${col[1] * l | 0},${col[2] * l | 0})`; ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.55, r() * 6.3, 0, 7); ctx.fill(); }
    const hh = new Float32Array(n * n); const d = ctx.getImageData(0, 0, n, n).data; for (let i = 0; i < hh.length; i++) hh[i] = d[i * 4 + 1] / 255;
    return { map: tex(c), normalMap: normalFromHeight(hh, n, 3) };
  });
}
// ---------- grillage double torsion (hexagonal) : couleur, alpha, normales — tuile de 2 × 2 mailles
export function wireDT(fil = 2.7, mx = 8, pvc = false) {
  return memo('dt' + fil + mx + pvc, () => {
    const n = 512, W = n / 2, H = n / 2, t = H * 0.16; // tuile 2 mailles x 2 mailles
    const lw = Math.max(3, (fil + (pvc ? 1 : 0)) / (mx * 10) * W * 1.25);
    const segs = [];
    for (let i = -1; i <= 2; i++) for (let j = -1; j <= 2; j++) {
      const x = i * W, y = j * H;
      segs.push([x, y, x, y + t, 2]); // torsion
      segs.push([x, y + t, x + W / 2, y + H / 2, 1]); segs.push([x, y + t, x - W / 2, y + H / 2, 1]);
      segs.push([x + W / 2, y + H / 2, x + W / 2, y + H / 2 + t, 2]);
      segs.push([x + W / 2, y + H / 2 + t, x + W, y + H, 1]); segs.push([x + W / 2, y + H / 2 + t, x, y + H, 1]);
    }
    const hc = C(n), hx = hc.getContext('2d'); hx.lineCap = 'round';
    for (const [k, g] of [[1, 0.35], [0.72, 0.65], [0.42, 1]]) { hx.strokeStyle = `rgb(${g * 255},${g * 255},${g * 255})`; for (const s of segs) { hx.lineWidth = lw * k * (s[4] === 2 ? 1.9 : 1); hx.beginPath(); hx.moveTo(s[0], s[1]); hx.lineTo(s[2], s[3]); hx.stroke(); } }
    // stries de torsion
    hx.strokeStyle = 'rgba(0,0,0,0.55)'; hx.lineWidth = 1.2;
    for (const s of segs) if (s[4] === 2) for (let k = 0; k < 4; k++) { const yy = s[1] + (k + 0.5) * (s[3] - s[1]) / 4; hx.beginPath(); hx.moveTo(s[0] - lw * 0.9, yy - lw * 0.4); hx.lineTo(s[0] + lw * 0.9, yy + lw * 0.4); hx.stroke(); }
    const hd = hx.getImageData(0, 0, n, n).data, h = new Float32Array(n * n);
    const cc = C(n), cx = cc.getContext('2d'), im = cx.createImageData(n, n), d = im.data, base = pvc ? [74, 84, 78] : [196, 200, 202];
    for (let i = 0; i < n * n; i++) { const v = hd[i * 4] / 255; h[i] = v; const s = 0.6 + 0.5 * v; d[i * 4] = base[0] * s; d[i * 4 + 1] = base[1] * s; d[i * 4 + 2] = base[2] * s; d[i * 4 + 3] = v > 0.05 ? 255 : 0; }
    cx.putImageData(im, 0, 0);
    return { map: tex(cc), normalMap: normalFromHeight(h, n, 9), tileW: 2 * mx / 100, tileH: 2 * mx * 1.25 / 100 };
  });
}
// ---------- panneau électrosoudé (maille rectangulaire, soudures)
export function wireES(fil = 4, mx = 10, my = 10, pvc = false) {
  return memo('es' + fil + mx + my + pvc, () => {
    const n = 256, lw = Math.max(3, fil / (mx * 10) * n * 1.15);
    const hc = C(n), hx = hc.getContext('2d'); hx.lineCap = 'butt';
    for (const [k, g] of [[1, 0.35], [0.7, 0.7], [0.4, 1]]) { hx.strokeStyle = `rgb(${g * 255},${g * 255},${g * 255})`; hx.lineWidth = lw * k; for (const p of [0, n]) { hx.beginPath(); hx.moveTo(p, 0); hx.lineTo(p, n); hx.stroke(); hx.beginPath(); hx.moveTo(0, p); hx.lineTo(n, p); hx.stroke(); } }
    hx.fillStyle = '#fff'; for (const [x, y] of [[0, 0], [n, 0], [0, n], [n, n]]) { hx.beginPath(); hx.arc(x, y, lw * 0.75, 0, 7); hx.fill(); }
    const hd = hx.getImageData(0, 0, n, n).data, h = new Float32Array(n * n);
    const cc = C(n), cx = cc.getContext('2d'), im = cx.createImageData(n, n), d = im.data, base = pvc ? [64, 74, 70] : [190, 194, 196];
    for (let i = 0; i < n * n; i++) { const v = hd[i * 4] / 255; h[i] = v; const s = 0.6 + 0.5 * v; d[i * 4] = base[0] * s; d[i * 4 + 1] = base[1] * s; d[i * 4 + 2] = base[2] * s; d[i * 4 + 3] = v > 0.05 ? 255 : 0; }
    cx.putImageData(im, 0, 0);
    return { map: tex(cc), normalMap: normalFromHeight(h, n, 8), tileW: mx / 100, tileH: my / 100 };
  });
}
// ---------- eau (normales animées)
export function waterNormal() {
  return memo('water', () => { const n = 256, f = makeFbm(71, 4, 5); const h = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = f(x / n, y / n); const t = normalFromHeight(h, n, 14); return t; });
}
export function concrete() {
  return memo('beton', () => { const n = 256, f = makeFbm(81, 8, 5), r = rng(82); const { c, h, ctx } = paint(n, (x, y) => { const a = f(x, y); const v = 150 + a * 40; return [v, v * 0.99, v * 0.96, a]; }); for (let i = 0; i < 500; i++) { ctx.fillStyle = `rgba(80,80,80,${r() * 0.4})`; ctx.fillRect(r() * n, r() * n, 1.5, 1.5); } return { map: tex(c), normalMap: normalFromHeight(h, n, 2) }; });
}
export function tiles() {
  return memo('tuiles', () => { const n = 256, r = rng(91), f = makeFbm(92, 8, 3); const { c, h } = paint(n, (x, y) => { const row = Math.floor(y * 8), yy = (y * 8) % 1, off = row % 2 ? 0.5 / 6 : 0, xx = ((x + off) * 6) % 1; const s = 0.55 + 0.45 * Math.sin(xx * Math.PI) * (0.6 + 0.4 * yy); const v = f(x, y) * 0.3 + 0.7; return [168 * s * v, 74 * s * v, 46 * s * v, s * (yy)]; }); return { map: tex(c), normalMap: normalFromHeight(h, n, 5) }; });
}
export function facade() {
  return memo('facade', () => { const n = 256, f = makeFbm(101, 8, 5); const { c, h } = paint(n, (x, y) => { const a = f(x, y); return [222 + a * 20, 204 + a * 18, 170 + a * 14, a]; }); return { map: tex(c), normalMap: normalFromHeight(h, n, 1.5) }; });
}
export function geotextile() {
  return memo('geotex', () => { const n = 128, f = makeFbm(111, 32, 3); const { c } = paint(n, (x, y) => { const v = 40 + f(x, y) * 40; return [v, v, v * 1.05]; }); return { map: tex(c) }; });
}
export function geogrid() {
  return memo('geogrid', () => { const n = 128, c = C(n), x = c.getContext('2d'); x.strokeStyle = '#d9c23c'; x.lineWidth = 10; x.strokeRect(0, 0, n, n); x.lineWidth = 6; x.beginPath(); x.moveTo(n / 2, 0); x.lineTo(n / 2, n); x.stroke(); return { map: tex(c), tileW: 0.04, tileH: 0.04 }; });
}
export function heras() {
  return memo('heras', () => { const n = 128, c = C(n), x = c.getContext('2d'); x.strokeStyle = '#cfd3d4'; x.lineWidth = 3; for (let i = 0; i <= n; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, n); x.stroke(); } for (let i = 0; i <= n; i += 32) { x.beginPath(); x.moveTo(0, i); x.lineTo(n, i); x.stroke(); } return { map: tex(c) }; });
}
export function textSprite(txt, color = '#fff', bg = 'rgba(28,39,43,.85)') {
  const c = document.createElement('canvas'), x = c.getContext('2d'); x.font = 'bold 40px Inter, Arial'; const w = x.measureText(txt).width + 36; c.width = w; c.height = 64;
  const y = c.getContext('2d'); y.fillStyle = bg; y.beginPath(); y.roundRect(0, 0, w, 64, 14); y.fill(); y.font = 'bold 40px Inter, Arial'; y.fillStyle = color; y.textBaseline = 'middle'; y.fillText(txt, 18, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, sizeAttenuation: false })); s.scale.set(w / 64 * 0.045, 0.045, 1); s.renderOrder = 999; return s;
}

// ---------- grappe de feuilles avec transparence (cartes de feuillage) et branche de conifère
export function leafCard(saison = 'ete', kind = 'feuillu') {
  return memo('card' + saison + kind, () => {
    const n = 512, c = C(n), x = c.getContext('2d'), r = rng(kind.length * 7 + saison.length);
    const P = kind === 'saule' ? [[86, 112, 52], [150, 168, 90]] : kind === 'bouleau' ? [[90, 120, 46], [160, 176, 86]] : ({ printemps: [[64, 110, 38], [136, 172, 74]], ete: [[34, 60, 26], [92, 118, 54]], automne: [[150, 70, 20], [222, 160, 52]], hiver: [[100, 86, 60], [140, 120, 86]] }[saison] || [[34, 60, 26], [92, 118, 54]]);
    if (kind === 'sapin') { // branche : axe + aiguilles
      x.lineCap = 'round'; for (let b = 0; b < 3; b++) { const y0 = n * (0.3 + b * 0.2); x.strokeStyle = '#4a3a28'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, n / 2); x.quadraticCurveTo(n * 0.5, y0, n, y0 + 10); x.stroke();
        for (let i = 0; i < 260; i++) { const t2 = r(), px = t2 * n, py = n / 2 + (y0 - n / 2) * (2 * t2 - t2 * t2) + 10 * t2 * t2, a = (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.6), L = 18 + r() * 26 * (1 - t2 * 0.5); const col = mixc([22, 46, 28], [64, 96, 56], r()); x.strokeStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`; x.lineWidth = 2.2; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * L * 0.4, py + Math.sin(a) * L); x.stroke(); } }
    } else {
      x.lineCap = 'round'; x.strokeStyle = '#4a3a28'; x.lineWidth = 6; for (let b = 0; b < 5; b++) { x.beginPath(); x.moveTo(n / 2, n); x.quadraticCurveTo(n / 2 + (r() - 0.5) * 200, n * 0.6, n * (0.15 + r() * 0.7), n * (0.1 + r() * 0.35)); x.stroke(); }
      const nb = kind === 'saule' ? 420 : 300;
      for (let i = 0; i < nb; i++) {
        const a = r() * 6.28, d = Math.sqrt(r()) * n * 0.44, px = n / 2 + Math.cos(a) * d, py = n * 0.45 + Math.sin(a) * d * 0.9, L = kind === 'saule' ? 26 + r() * 20 : 16 + r() * 14, W = kind === 'saule' ? L * 0.18 : L * 0.55;
        const k = r(), col = mixc(P[0], P[1], k), lit = 0.75 + r() * 0.5; x.save(); x.translate(px, py); x.rotate(kind === 'saule' ? Math.PI / 2 + (r() - 0.5) * 0.5 : r() * 6.28);
        x.fillStyle = `rgb(${col[0] * lit | 0},${col[1] * lit | 0},${col[2] * lit | 0})`; x.beginPath(); x.ellipse(0, 0, W, L, 0, 0, 7); x.fill();
        x.strokeStyle = `rgba(0,0,0,0.25)`; x.lineWidth = 1; x.beginPath(); x.moveTo(0, -L * 0.9); x.lineTo(0, L * 0.9); x.stroke(); x.restore();
      }
    }
    return { map: tex(c) };
  });
}
export function macro() { return memo('macro', () => { const n = 256, f = makeFbm(301, 3, 4); const { c } = paint(n, (x, y) => { const v = f(x, y) * 255; return [v, v, v]; }); return tex(c, false); }); }
