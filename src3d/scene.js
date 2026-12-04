// Gabion Calepin Pro — vue 3D photoréaliste (three.js)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from './textures.js';
import * as M from './models.js';

const RAD = Math.PI / 180;
export const QUALITES = {
  econome: { nom: 'Économe (vieux ordinateur)', pr: 1, shadow: 1024, ao: false, smaa: false, msaa: 0, stones: 1, tufts: 4000, agrafes: false, treeline: 50, budget: 15000 },
  haute: { nom: 'Haute', pr: 1.5, shadow: 2048, ao: true, smaa: true, msaa: 4, stones: 1, tufts: 16000, agrafes: true, treeline: 140, budget: 45000 },
  maximale: { nom: 'Maximale', pr: 2, shadow: 4096, ao: true, smaa: true, msaa: 4, stones: 2, tufts: 60000, agrafes: true, treeline: 240, budget: 140000 }
};
export function infoGPU() {
  try { const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl'); if (!gl) return null; const e = gl.getExtension('WEBGL_debug_renderer_info'); return { webgl2: !!c.getContext('webgl2') || gl instanceof WebGL2RenderingContext, nom: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) }; } catch (e) { return null; }
}
export function disponible() { return !!infoGPU(); }
export function qualiteAuto() { const i = infoGPU(); if (!i) return 'econome'; if (/swiftshader|llvmpipe|software|basic render/i.test(i.nom) || !i.webgl2) return 'econome'; return 'haute'; }

// ------------------------------------------------------------- soleil (heure légale française)
const JOURS = { printemps: 105, ete: 172, automne: 266, hiver: 355 };
export function heureDe(sc, or) { if (sc.heure != null && sc.heure !== '') return +sc.heure; const S0 = soleil((or && or.lat) || 44, (or && or.lon) != null ? or.lon : 5.4, sc.saison || 'ete', 12); return sc.ciel === 'soir' ? S0.coucher - 0.4 : 15; }
export function soleil(lat, lon, saison, heureLegale) {
  const jour = JOURS[saison] || 172, ete = jour >= 88 && jour <= 300, dec = 23.44 * Math.sin(2 * Math.PI * (284 + jour) / 365) * RAD, la = lat * RAD;
  const decal = (ete ? 2 : 1) - lon / 15; // heure légale = heure solaire + décalage
  const hs = heureLegale - decal, Hh = (hs - 12) * 15 * RAD;
  const el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(Hh));
  const A = Math.atan2(Math.sin(Hh), Math.cos(Hh) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) + Math.PI;
  const c0 = (Math.sin(-0.833 * RAD) - Math.sin(la) * Math.sin(dec)) / (Math.cos(la) * Math.cos(dec)), H0 = Math.acos(Math.max(-1, Math.min(1, c0))) / RAD / 15;
  return { el, A, lever: 12 - H0 + decal, coucher: 12 + H0 + decal, midi: 12 + decal, heure: heureLegale };
}

// ------------------------------------------------------------- géométrie de l'ouvrage (repère local → scène)
function frames(o) { const fr = []; let x = 0, y = 0, a = 0; (o.segments || []).forEach(s => { a += (+s.angle || 0) * RAD; fr.push({ x, y, a, l: +s.l }); x += s.l * Math.cos(a); y += s.l * Math.sin(a); }); return fr; }
function geom(ctx) {
  const o = ctx.o, R = ctx.R, fr = frames(o), segs = R.cal.segs || [];
  const S = fr.map((f, i) => { const ca = Math.cos(f.a), sa = Math.sin(f.a); return { i, x0: segs[i] ? segs[i].x0 / 100 : 0, l: f.l / 100, ox: f.x / 100, oz: -f.y / 100, eu: new THREE.Vector3(ca, 0, -sa), ev: new THREE.Vector3(-sa, 0, -ca) }; });
  const P = (s, u, v, z) => new THREE.Vector3(s.ox + s.eu.x * u + s.ev.x * v, z, s.oz + s.eu.z * u + s.ev.z * v);
  const local = (X, Z) => { let best = null; for (const s of S) { const dx = X - s.ox, dz = Z - s.oz; const u = dx * s.eu.x + dz * s.eu.z, v = dx * s.ev.x + dz * s.ev.z; const uc = Math.max(0, Math.min(s.l, u)); const d = Math.hypot(u - uc, v); if (!best || d < best.d) best = { s, u, v, d }; } return best; };
  const sec = o.section && o.section.length && o.mur !== false ? o.section : [];
  const H = sec.reduce((t, r) => t + r.h, 0) / 100;
  const Bmax = sec.length ? Math.max(...sec.map(r => r.av + r.b)) / 100 : 0;
  const top = sec.length ? sec[sec.length - 1] : null; // section : du bas vers le haut
  const vsTop = top ? top.av / 100 : 0, bTop = top ? top.b / 100 : 1;
  const retient = ['soutenement', 'berge', 'seuil', 'renforce'].includes(o.type) && sec.length > 0;
  const renoSous = !!(o.reno && o.reno.actif && o.mur !== false && sec.length && (o.reno.sousMur ?? (o.type === 'berge')));
  const epR = renoSous ? (+o.reno.ep || 23) / 100 : 0, radier = o.reno && o.reno.actif ? (+o.reno.radier || 0) / 100 : 0;
  const D = (+o.encastrement || 0) / 100, fd = o.fondation || { type: 'aucune' }, fdEp = fd.type !== 'aucune' ? (+fd.ep || 0) / 100 : 0;
  const sc = o.scene3d || {};
  const eau = sc.eau === 'aucune' ? false : sc.eau === 'riviere' ? true : ['berge', 'seuil'].includes(o.type);
  const Wr = 9, wl = Math.max(0.3, ((+o.sol.hwAval || 0) / 100) || 0.35);
  const bankV = -(radier + (renoSous ? 0.4 : 1.2));
  // profil devant le mur (v < 0)
  const front = v => {
    if (o.mur === false && o.type === 'revetement') return v < 0 ? 0 : null;
    if (eau) { const a = bankV, b = a - 2.2, c = b - Wr, d = c - 4; if (v > a) return renoSous && v > -radier - 0.05 ? -0.02 : D; if (v > b) return D + (v - a) / (b - a) * (-0.9 - D); if (v > c) return -0.9; if (v > d) return -0.9 + (v - c) / (d - c) * (0.9 + Math.max(D, wl) + 0.5); return Math.max(D, wl) + 0.5; }
    if (renoSous && v > -radier - 0.05 && v < Bmax + 0.1) return -0.02;
    return D;
  };
  // terrain derrière
  const s = o.sol || {}, terr = s.terrainPerso && s.terrain && s.terrain.length ? [{ x: 0, z: 0 }].concat(s.terrain.map(p => ({ x: +p.x, z: +p.z }))).sort((a, b) => a.x - b.x) : null, ti = Math.tan((+s.i || 0) * RAD);
  const prof = d => { if (d <= 0) return 0; if (terr) { for (let k = 1; k < terr.length; k++) if (d <= terr[k].x) { const a = terr[k - 1], b = terr[k]; return a.z + (d - a.x) / (b.x - a.x || 1) * (b.z - a.z); } return terr[terr.length - 1].z; } return Math.min(d, 30) * ti; };
  let backFn = null;
  if (retient) { const vs = vsTop + Math.min(0.45, bTop * 0.45); const dH = Math.max(0.3, H - D), Tr = 1.5 * dH + 0.6;
    backFn = (u, v, L) => { // talus naturel qui prolonge le terrain au-delà des extrémités du mur (retour progressif)
      const top = H + prof(Math.max(0, v - Bmax)); if (v >= vs) return top; const out = Math.max(0, -u, u - L); if (out === 0) return -1e9;
      const k = Math.min(1, out / Tr), vtoe = vs - k * 1.5 * dH - (1 - k) * 0.05; if (v <= vtoe) return -1e9; return H - (vs - v) / (vs - vtoe) * dH; }; }
  if (o.mur === false && o.type === 'revetement' && o.reno) { const n = +o.reno.penteH || 2, rampe = (+o.reno.rampant || 0) / 100, ht = rampe / Math.hypot(n, 1); backFn = (u, v, L) => { const d = Math.max(0, -u, u - L); return Math.min(ht, Math.max(0, v) / n) + (v > rampe * n / Math.hypot(n, 1) ? prof(v - rampe * n / Math.hypot(n, 1)) : 0) - d / 1.5; }; }
  const groundY = (X, Z) => { const lc = local(X, Z); if (!lc) return 0; let y = front(lc.v); if (y == null) y = 0; if (backFn) for (const sg of S) { const dx = X - sg.ox, dz = Z - sg.oz; const u = dx * sg.eu.x + dz * sg.eu.z, v = dx * sg.ev.x + dz * sg.ev.z; y = Math.max(y, backFn(u, v, sg.l)); } return y; };
  // emprise
  const pts = []; S.forEach(sg => { pts.push(P(sg, 0, 0, 0), P(sg, sg.l, 0, 0), P(sg, 0, Bmax, 0), P(sg, sg.l, Bmax, 0)); });
  const box = new THREE.Box3().setFromPoints(pts.length ? pts : [new THREE.Vector3()]); const ctr = box.getCenter(new THREE.Vector3()); ctr.y = H / 2;
  const Ltot = S.reduce((t, x) => t + x.l, 0);
  return { o, S, P, local, H, Bmax, retient, renoSous, epR, radier, D, fd, fdEp, eau, wl, front, backFn, groundY, box, ctr, Ltot, bankV, Wr, vsTop };
}

// ------------------------------------------------------------- matériaux de terrain (herbe + terre selon pente et lit)
function terrainMaterial(saison, ambiance) {
  const g = ambiance === 'chantier' ? T.soil('terre') : T.grass(saison), s = T.soil(ambiance === 'chantier' ? 'gravier' : ambiance === 'berge' ? 'boue' : 'terre');
  const m = new THREE.MeshStandardMaterial({ map: g.map, normalMap: g.normalMap, roughness: 0.95, normalScale: new THREE.Vector2(0.8, 0.8) });
  m.onBeforeCompile = sh => {
    sh.uniforms.soilMap = { value: s.map }; sh.uniforms.macroMap = { value: T.macro() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float soil;\nvarying float vSoil;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvSoil = soil;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D soilMap;\nuniform sampler2D macroMap;\nvarying float vSoil;')
      .replace('#include <map_fragment>', '#ifdef USE_MAP\n vec4 sampledDiffuseColor = mix(texture2D(map, vMapUv), texture2D(soilMap, vMapUv * 1.7), clamp(vSoil, 0.0, 1.0));\n float mc = texture2D(macroMap, vMapUv * 0.031).r; float mc2 = texture2D(macroMap, vMapUv * 0.0071 + 0.3).r;\n sampledDiffuseColor.rgb *= 0.72 + 0.5 * mc; sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, sampledDiffuseColor.rgb * vec3(1.12, 1.04, 0.82), smoothstep(0.55, 0.8, mc2));\n diffuseColor *= sampledDiffuseColor;\n#endif');
  };
  return m;
}

// ------------------------------------------------------------- VISIONNEUSE
export class Viewer {
  constructor(opts = {}) {
    this.opts = opts; this.q = opts.qualite && QUALITES[opts.qualite] ? opts.qualite : qualiteAuto(); this.Q = QUALITES[this.q];
    const dom = this.dom = document.createElement('div'); dom.className = 'g3d'; dom.tabIndex = 0;
    dom.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden;outline:none;background:#cfd8dc;touch-action:none';
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: !this.Q.ao, preserveDrawingBuffer: true, alpha: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.Q.pr)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.62; r.outputColorSpace = THREE.SRGBColorSpace; r.localClippingEnabled = true;
    T.setAniso(Math.min(8, r.capabilities.getMaxAnisotropy()));
    dom.appendChild(r.domElement); r.domElement.style.cssText = 'display:block;width:100%;height:100%';
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(38, 1, 0.08, 6000);
    this.controls = new OrbitControls(this.camera, r.domElement); this.controls.enableDamping = true; this.controls.dampingFactor = 0.08; this.controls.maxPolarAngle = 89 * RAD; this.controls.screenSpacePanning = true;
    this.controls.addEventListener('change', () => this.dirty = true);
    // ciel, lumières
    this.sky = new Sky(); this.sky.scale.setScalar(4500); this.scene.add(this.sky);
    this.sun = new THREE.DirectionalLight('#fff4e0', 3.2); this.sun.castShadow = true; this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight('#cfe3ff', '#5a5040', 0.35); this.scene.add(this.hemi);
    this.pmrem = new THREE.PMREMGenerator(r);
    this.groups = {}; for (const k of ['ouvrage', 'terrain', 'decor', 'extras', 'outils']) { this.groups[k] = new THREE.Group(); this.scene.add(this.groups[k]); }
    // calques de l'interface : boussole + infos
    this.ui = document.createElement('div'); this.ui.style.cssText = 'position:absolute;inset:0;pointer-events:none;font:12px Inter,Arial,sans-serif;color:#fff';
    this.ui.innerHTML = `<div data-k="rose" style="position:absolute;right:12px;top:12px;width:54px;height:54px;border-radius:50%;background:rgba(20,28,31,.55);box-shadow:0 2px 8px rgba(0,0,0,.25)"><svg viewBox="-27 -27 54 54" width="54" height="54"><g data-k="aig"><path d="M0-21L6 0L0-4L-6 0Z" fill="#ff5f1f"/><path d="M0 21L6 0L0 4L-6 0Z" fill="#e8eef0"/><text y="-9" x="0" text-anchor="middle" font-size="9" font-weight="700" fill="#fff" transform="translate(0,-14)">N</text></g></svg></div><div data-k="info" style="position:absolute;left:12px;bottom:10px;background:rgba(20,28,31,.6);padding:4px 8px;border-radius:6px;display:none"></div><div data-k="prog" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:rgba(20,28,31,.85);padding:14px 18px;border-radius:10px;display:none;font-size:14px;min-width:220px;text-align:center"></div>`;
    dom.appendChild(this.ui); this.uiK = k => this.ui.querySelector(`[data-k="${k}"]`);
    this.ray = new THREE.Raycaster(); this.mouse = new THREE.Vector2(); this.t0 = performance.now();
    this.mode = { edit: false, mesure: false }; this.undo = []; this.redo = []; this.mesurePts = [];
    this._events(); this._composer();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(dom);
    this.running = true; this.dirty = true; this._loop();
  }
  _composer() {
    if (this.composer) { this.composer.dispose(); this.composer = null; }
    if (!this.Q.ao) return;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.Q.msaa });
    const c = this.composer = new EffectComposer(this.renderer, rt);
    c.addPass(new RenderPass(this.scene, this.camera));
    const ao = this.ao = new GTAOPass(this.scene, this.camera, 4, 4); ao.output = GTAOPass.OUTPUT.Default; ao.blendIntensity = 0.9;
    ao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.4, thickness: 1.2, scale: 1.0, samples: this.q === 'maximale' ? 24 : 12 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    c.addPass(ao); this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.15, 0.5, 0.95); c.addPass(this.bloom); c.addPass(new OutputPass()); if (this.Q.smaa) c.addPass(new SMAAPass());
    this.resize();
  }
  setQualite(q) { if (!QUALITES[q] || q === this.q) return; this.q = q; this.Q = QUALITES[q]; this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.Q.pr)); this._composer(); if (this.ctx) { const c = this.ctx; this.ctx = null; this.charger(c, true); } }
  resize() {
    const w = Math.max(10, this.dom.clientWidth || this.opts.w || 800), h = Math.max(10, this.dom.clientHeight || this.opts.h || 500);
    this.w = w; this.h = h; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.composer) { const pr = this.renderer.getPixelRatio(); this.composer.setPixelRatio(pr); this.composer.setSize(w, h); }
    this.dirty = true;
  }
  // ----------------------------------------------------------- chargement
  charger(ctx, force) {
    const sc = Object.assign({}, ctx.o.scene3d || {}); const objs = sc.objets; delete sc.objets;
    const gk = JSON.stringify([ctx.o.id, ctx.o.type, ctx.o.mur, ctx.o.section, ctx.o.segments, ctx.o.reno, ctx.o.sol, ctx.o.fondation, ctx.o.encastrement, ctx.o.geogrille, ctx.o.drain, ctx.o.geoArriere, ctx.o.famille, ctx.produit, ctx.mode, ctx.mode === 'etat' ? ctx.o.pose : 0, (ctx.R.cal.cages || []).length, (ctx.R.ren.nappes || []).length, sc.ambiance, sc.saison, sc.eau, this.q]);
    const sd = Object.assign({}, sc); delete sd.heure; delete sd.ciel; const dk = JSON.stringify([sd, objs, ctx.orient]); const lk = this._lkOf(ctx);
    const first = !this.ctx || this.ctx.o.id !== ctx.o.id;
    this.ctx = ctx;
    if (force || gk !== this.gk) { this.gk = gk; this.G = geom(ctx); this._clear('ouvrage'); this._clear('terrain'); this._clear('extras'); this._buildOuvrage(); this._buildTerrain(); this.dk = null; }
    if (force || dk !== this.dk) { this.dk = dk; this._buildDecor(); this.lk = null; }
    if (force || lk !== this.lk) { this.lk = lk; this._lumiere(); }
    if (first) this.vue('perspective', true);
    this.dirty = true;
  }
  _clear(k) { const g = this.groups[k]; while (g.children.length) { const c = g.children.pop(); c.traverse(m => { if (m.geometry) m.geometry.dispose(); }); } }
  // ----------------------------------------------------------- soleil, ciel, ambiance
  _soleil() {
    const sc = this.ctx.o.scene3d || {}, or = this.ctx.orient || {};
    const S = soleil(or.lat || 44, or.lon != null ? or.lon : 5.4, sc.saison || 'ete', heureDe(sc, or));
    const az = or.az != null ? or.az : 180; S.dir = b => new THREE.Vector3(-Math.sin(b - az * RAD), 0, Math.cos(b - az * RAD)); return S;
  }
  _lumiere(live) {
    const sc = this.ctx.o.scene3d || {}, cv = sc.ciel === 'couvert', S = this._soleil(), elD = S.el / RAD;
    const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const dayF = sm(-5, 6, elD), nightF = 1 - sm(-14, -3, elD), gold = (1 - sm(4, 22, elD)) * dayF, blue = sm(-9, -1, elD) * (1 - dayF);
    this.nightF = nightF;
    const sunV = S.dir(S.A).multiplyScalar(Math.cos(S.el)); sunV.y = Math.sin(S.el); sunV.normalize();
    // ciel : position réelle du soleil (même sous l'horizon)
    const U = this.sky.material.uniforms; U.sunPosition.value.copy(sunV).multiplyScalar(4000);
    U.turbidity.value = cv ? 14 : 3.5 + gold * 4; U.rayleigh.value = cv ? 3 : 1.2 + gold * 1.8 + blue * 1.5; U.mieCoefficient.value = cv ? 0.02 : 0.005 + gold * 0.004; U.mieDirectionalG.value = 0.8;
    U.cloudCoverage.value = cv ? 0.85 : 0.3; U.cloudDensity.value = cv ? 0.9 : 0.45; U.showSunDisc.value = dayF > 0.05 ? 1 : 0;
    // lumière principale : soleil le jour, lune la nuit
    let d, col, inten;
    if (dayF > 0.12 || nightF < 0.5) { const el = Math.max(2 * RAD, S.el); d = S.dir(S.A).multiplyScalar(Math.cos(el)); d.y = Math.sin(el); d.normalize(); const w = Math.max(0, 1 - (elD - 2) / 24); col = new THREE.Color().setRGB(1, 0.93 - w * 0.36, 0.84 - w * 0.6); inten = (cv ? 1.2 : 4.6) * dayF * (0.35 + 0.65 * sm(0, 25, elD)) + 0.05; }
    else { const mA = S.A + Math.PI, me = 38 * RAD; d = S.dir(mA).multiplyScalar(Math.cos(me)); d.y = Math.sin(me); d.normalize(); col = new THREE.Color('#9fb4ff'); inten = cv ? 0.06 : 0.22 * nightF; }
    this.sunDir = d; this.north = S.dir(0); this.sun.color.copy(col); this.sun.intensity = inten;
    this.hemi.color.set(new THREE.Color('#cfe3ff').lerp(new THREE.Color('#2c3e6c'), nightF)); this.hemi.groundColor.set(new THREE.Color('#5a5040').lerp(new THREE.Color('#101014'), nightF));
    this.hemi.intensity = (cv ? 0.9 : 0.35) * (1 - nightF) + 0.3 * nightF + 0.25 * blue;
    this.renderer.toneMappingExposure = (cv ? 0.7 : 0.62) + gold * 0.18 + blue * 0.45 + nightF * 0.6;
    this.scene.environmentIntensity = (cv ? 0.9 : 0.5) + gold * 0.3 + nightF * 0.35;
    // brouillard couleur horizon
    const hz = new THREE.Color().setRGB(cv ? 0.72 : 0.74, cv ? 0.74 : 0.8, cv ? 0.76 : 0.88).lerp(new THREE.Color('#e0a070'), gold * 0.55).lerp(new THREE.Color('#3a4870'), blue * 0.6).lerp(new THREE.Color('#0a0e18'), nightF);
    this.scene.fog = new THREE.Fog(hz, nightF > 0.5 ? 60 : 120, nightF > 0.5 ? 500 : 900);
    // étoiles
    if (!this.etoiles) { const r = T.rng(8), p = []; for (let i = 0; i < 2500; i++) { const u = r() * 2 - 1, t = r() * 6.28, rr = Math.sqrt(1 - u * u); const y = Math.abs(u); p.push(rr * Math.cos(t) * 3000, y * 3000, rr * Math.sin(t) * 3000); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); this.etoiles = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false })); this.etoiles.renderOrder = -1; this.scene.add(this.etoiles); }
    this.etoiles.material.opacity = cv ? 0 : Math.max(0, nightF - 0.2) * 1.1; this.etoiles.visible = this.etoiles.material.opacity > 0.02; if (this.G) this.etoiles.position.copy(this.G.ctr);
    // lumières artificielles (fenêtres, lampadaires, spots des gabions)
    this._nuit(nightF, blue);
    if (this.bloom) { this.bloom.strength = nightF * 0.6 + gold * 0.08; this.bloom.threshold = nightF > 0.3 ? 0.75 : 1.2; this.bloom.enabled = this.bloom.strength > 0.03; }
    // environnement (éclairage du ciel) : régénéré au plus toutes les 0,4 s pendant un glissement
    const env = () => { const tmp = new THREE.Scene(), sk = new Sky(); sk.scale.setScalar(4500); for (const k in U) if (sk.material.uniforms[k]) sk.material.uniforms[k].value = U[k].value && U[k].value.clone ? U[k].value.clone() : U[k].value; sk.material.uniforms.showSunDisc.value = 0; tmp.add(sk); if (nightF > 0.4) { tmp.remove(sk); tmp.background = new THREE.Color().setRGB(0.012, 0.018, 0.04); } const old = this.envRT; this.envRT = this.pmrem.fromScene(tmp, 0.02); this.scene.environment = this.envRT.texture; if (old) old.dispose(); sk.geometry.dispose(); sk.material.dispose(); this.dirty = true; };
    clearTimeout(this._envT); if (live) this._envT = setTimeout(env, 400); else env();
    this._ombres(); this.soleilInfo = S; this.dirty = true;
  }
  _nuit(nightF, blue) {
    const k = Math.max(nightF, blue * 0.6);
    (this.nuitMats || []).forEach(m => { m.emissiveIntensity = m.userData.nuit * k; });
    (this.nuitLights || []).forEach(l => { l.intensity = l.userData.nuit * k; l.visible = k > 0.02; });
  }
  setHeure(h, live) { const sc = this.ctx.o.scene3d = Object.assign({}, this.ctx.o.scene3d || {}, { heure: +h }); if (sc.ciel === 'soir') sc.ciel = 'jour'; this._lumiere(live); this.lk = this._lkOf(this.ctx); }
  _lkOf(ctx) { const sc = ctx.o.scene3d || {}; return JSON.stringify([sc.ciel, sc.heure, sc.saison, ctx.orient]); }
  defiler(on, onTick) {
    this._defile = !!on; if (!on) return;
    const S = this._soleil(), h0 = Math.max(0, S.lever - 0.8), h1 = Math.min(24, S.coucher + 1.8); let h = h0, last = 0;
    const step = now => { if (!this._defile || !this.running) return; if (now - last > 90) { last = now; h += 0.12; if (h > h1) h = h0; this.setHeure(+h.toFixed(2), true); if (onTick) onTick(h); } requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  _ombres() {
    const G = this.G; if (!G) return; const sz = Math.max(18, G.Ltot * 0.75 + 22, G.H * 5);
    const s = this.sun, c = G.ctr.clone(); s.target.position.copy(c); s.position.copy(c).addScaledVector(this.sunDir, 120);
    const cam = s.shadow.camera; cam.left = cam.bottom = -sz; cam.right = cam.top = sz; cam.near = 1; cam.far = 260; cam.updateProjectionMatrix();
    if (s.shadow.mapSize.x !== this.Q.shadow) { s.shadow.mapSize.set(this.Q.shadow, this.Q.shadow); if (s.shadow.map) { s.shadow.map.dispose(); s.shadow.map = null; } }
    s.shadow.bias = -0.0003; s.shadow.normalBias = 0.025; s.shadow.radius = 3; this.dirty = true;
  }
  // ----------------------------------------------------------- OUVRAGE
  _buildOuvrage() {
    const ctx = this.ctx, G = this.G, o = ctx.o, R = ctx.R, grp = this.groups.ouvrage, prod = ctx.produit || {};
    const fam = o.famille, mode = ctx.mode || 'reel', pvc = /pvc/i.test(prod.revetement || prod.nom || '');
    const teinte = (o.scene3d && o.scene3d.pierre) || 'calcaire';
    // ------ boîtes (cages puis matelas)
    const boxes = [];
    const cages = R.cal.cages || [], bySR = new Map();
    cages.forEach(c => { const k = c.seg + '_' + c.j; if (!bySR.has(k)) bySR.set(k, []); bySR.get(k).push(c); });
    const ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > 1;
    const retient = G.retient;
    cages.forEach(c => {
      const s = G.S[c.seg], sg = R.cal.segs[c.seg]; if (!s) return; const u0 = (c.x - sg.x0) / 100;
      const same = bySR.get(c.seg + '_' + c.j) || [], up = bySR.get(c.seg + '_' + (c.j + 1)) || [];
      const vis = {
        front: !same.some(d => d !== c && Math.abs(d.y + d.w - c.y) < 1 && ov(d.x, d.x + d.l, c.x, c.x + c.l)),
        back: !retient && !same.some(d => d !== c && Math.abs(c.y + c.w - d.y) < 1 && ov(d.x, d.x + d.l, c.x, c.x + c.l)),
        left: !same.some(d => d !== c && Math.abs(d.x + d.l - c.x) < 1 && ov(d.y, d.y + d.w, c.y, c.y + c.w)),
        right: !same.some(d => d !== c && Math.abs(c.x + c.l - d.x) < 1 && ov(d.y, d.y + d.w, c.y, c.y + c.w)),
        top: true
      };
      const covered = (a, w) => up.some(d => (c.x + a * 100) > d.x + 2 && (c.x + a * 100) < d.x + d.l - 2 && (c.y + w * 100) > d.y + 2 && (c.y + w * 100) < d.y + d.w - 2);
      const st = (o.pose || {})[c.id], etat = st && st.etat;
      boxes.push({ id: c.id, kind: 'cage', o: G.P(s, u0, c.y / 100, c.z / 100), eu: s.eu, eh: new THREE.Vector3(0, 1, 0), ev: s.ev, L: c.l / 100, Hh: c.h / 100, W: c.w / 100, vis, covered, etat, fmt: `${c.fromL}×${c.fromW}×${c.h}`, cut: c.cut });
    });
    // matelas
    const ren = R.ren || { nappes: [] };
    (ren.nappes || []).forEach(m => {
      const ep = m.ep / 100, segAt = x => { for (const s of G.S) if (x >= s.x0 - 1e-6 && x <= s.x0 + s.l + 1e-6) return s; return G.S[G.S.length - 1]; };
      const s = segAt(m.x / 100 + 0.01); if (!s) return; const u0 = m.x / 100 - s.x0, Lm = Math.min(m.w / 100, s.l - u0 + 0.001);
      const add = (orig, eh, ev, W, part) => boxes.push({ id: m.id + part, mid: m.id, kind: 'reno', o: orig, eu: s.eu, eh, ev, L: Lm, Hh: ep, W, vis: { front: true, back: true, left: true, right: true, top: true }, covered: () => false, etat: ((o.pose || {})[m.id] || {}).etat });
      const y0 = m.y / 100, y1 = (m.y + m.l) / 100;
      if (G.renoSous) { const v0 = y0 - G.radier; add(G.P(s, u0, v0, -ep), new THREE.Vector3(0, 1, 0), s.ev, y1 - y0, ''); }
      else if (o.mur !== false) { const v0 = -G.radier + y0; add(G.P(s, u0, v0, G.D), new THREE.Vector3(0, 1, 0), s.ev, y1 - y0, ''); }
      else { // revêtement : radier plat puis rampant
        const n = +o.reno.penteH || 2, th = Math.atan(1 / n), rad = G.radier;
        if (y0 < rad) { const a = y0, b = Math.min(y1, rad); add(G.P(s, u0, a - rad, 0), new THREE.Vector3(0, 1, 0), s.ev, b - a, 'a'); }
        if (y1 > rad) { const a = Math.max(0, y0 - rad), b = y1 - rad; const ev = s.ev.clone().multiplyScalar(Math.cos(th)).add(new THREE.Vector3(0, Math.sin(th), 0)).normalize(); const eh = new THREE.Vector3().crossVectors(ev, s.eu).negate(); if (eh.y < 0) eh.negate(); add(G.P(s, u0, a * Math.cos(th), a * Math.sin(th) - ep * Math.cos(th)), eh, ev, b - a, 'b'); }
      }
    });
    this.boxes = boxes;
    // ------ grillage, pierres, remplissage
    const wtex = fam === 'es' ? T.wireES(prod.fil || 4, prod.mx || 10, prod.my || 10, pvc) : T.wireDT(prod.fil || 2.7, prod.mx || 8, pvc);
    const wreno = T.wireDT(2.2, 6, pvc);
    const wireMat = tx => new THREE.MeshStandardMaterial({ map: tx.map, normalMap: tx.normalMap, alphaTest: 0.5, side: THREE.DoubleSide, metalness: pvc ? 0.05 : 0.85, roughness: pvc ? 0.55 : 0.32, color: '#ffffff', normalScale: new THREE.Vector2(1.2, 1.2) });
    const sw = T.stoneWall(teinte, 6), fillMat = new THREE.MeshStandardMaterial({ map: sw.map, normalMap: sw.normalMap, roughness: 0.92, color: this.Q.stones ? '#6e675c' : '#ffffff' });
    const faceQuads = { wire: [], wreno: [], fill: [] };
    const quad = (arr, p0, ea, eb, la, lb, tw, th, inset, nrm) => { // rectangle p0 + ea*la + eb*lb, uv métriques
      const off = nrm.clone().multiplyScalar(-inset), a = p0.clone().add(off), b = a.clone().addScaledVector(ea, la), c2 = b.clone().addScaledVector(eb, lb), d = a.clone().addScaledVector(eb, lb);
      arr.push({ v: [a, b, c2, d], uv: [[0, 0], [la / tw, 0], [la / tw, lb / th], [0, lb / th]], n: nrm });
    };
    const faces = bx => { // faces visibles : origine, axes, dimensions, normale
      const { o: O, eu, eh, ev, L, Hh, W, vis } = bx, F = [];
      if (vis.front) F.push({ k: 'front', p: O, a: eu, b: eh, la: L, lb: Hh, n: ev.clone().negate() });
      if (vis.back) F.push({ k: 'back', p: O.clone().addScaledVector(ev, W), a: eu, b: eh, la: L, lb: Hh, n: ev.clone() });
      if (vis.top) F.push({ k: 'top', p: O.clone().addScaledVector(eh, Hh), a: eu, b: ev, la: L, lb: W, n: eh.clone() });
      if (vis.left) F.push({ k: 'left', p: O, a: ev, b: eh, la: W, lb: Hh, n: eu.clone().negate() });
      if (vis.right) F.push({ k: 'right', p: O.clone().addScaledVector(eu, L), a: ev, b: eh, la: W, lb: Hh, n: eu.clone() });
      return F;
    };
    const showStones = bx => mode === 'reel' || (mode === 'etat' && bx.etat === 'remplie');
    const showFill = bx => mode !== 'etat' || bx.etat === 'remplie' || bx.etat === 'montee';
    boxes.forEach(bx => {
      const F = faces(bx); bx.F = F; const isR = bx.kind === 'reno', tx = isR ? wreno : wtex;
      F.forEach(f => {
        quad(isR ? faceQuads.wreno : faceQuads.wire, f.p, f.a, f.b, f.la, f.lb, tx.tileW, tx.tileH, 0, f.n);
        if (showFill(bx) && mode !== 'format') quad(faceQuads.fill, f.p, f.a, f.b, f.la, f.lb, 1.1, 1.1, this.Q.stones ? 0.09 : 0.012, f.n);
      });
    });
    const quadsToGeo = list => { if (!list.length) return null; const pos = [], uv = [], nor = [], idx = []; list.forEach((q, i) => { q.v.forEach((p, k) => { pos.push(p.x, p.y, p.z); uv.push(q.uv[k][0], q.uv[k][1]); nor.push(q.n.x, q.n.y, q.n.z); }); const b = i * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g; };
    const addMesh = (g, m, cast = true) => { if (!g) return null; const x = new THREE.Mesh(g, m); x.castShadow = cast; x.receiveShadow = true; grp.add(x); return x; };
    if (mode === 'format') {
      const cols = ctx.couleurs || {}; boxes.forEach(bx => { const g = new THREE.BoxGeometry(bx.L, bx.Hh, bx.W); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: bx.kind === 'reno' ? '#c9c1b0' : (cols[bx.fmt] || '#b9b2a6'), roughness: 0.6 })); const c = bx.o.clone().addScaledVector(bx.eu, bx.L / 2).addScaledVector(bx.eh, bx.Hh / 2).addScaledVector(bx.ev, bx.W / 2); m.position.copy(c); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(bx.eu, bx.eh, bx.ev.clone().negate())); m.castShadow = m.receiveShadow = true; grp.add(m); const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: bx.cut ? '#e11d48' : '#3a3a36' })); e.position.copy(c); e.quaternion.copy(m.quaternion); grp.add(e); });
    } else {
      addMesh(quadsToGeo(faceQuads.fill), fillMat);
      const wm = addMesh(quadsToGeo(faceQuads.wire), wireMat(wtex)); if (wm) wm.castShadow = true;
      addMesh(quadsToGeo(faceQuads.wreno), wireMat(wreno));
      if (mode === 'etat') boxes.filter(b => b.etat === 'montee').forEach(bx => { const g = new THREE.BoxGeometry(bx.L * 0.98, bx.Hh * 0.98, bx.W * 0.98), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#f7a34b', transparent: true, opacity: 0.28, depthWrite: false })); m.position.copy(bx.o.clone().addScaledVector(bx.eu, bx.L / 2).addScaledVector(bx.eh, bx.Hh / 2).addScaledVector(bx.ev, bx.W / 2)); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(bx.eu, bx.eh, bx.ev.clone().negate())); grp.add(m); });
      // ------ pierres
      if (this.Q.stones) this._pierres(boxes.filter(showStones), teinte, fam);
      // ------ lisières (arêtes) et agrafes
      this._aretes(boxes, fam, pvc);
    }
    // ------ fondation, drain, géotextile, géogrilles (visibles surtout en coupe)
    G.S.forEach(s => {
      if (G.fd.type !== 'aucune' && G.Bmax) { const deb = (+G.fd.debord || 0) / 100, ep = G.fdEp, top = -G.epR; const g = new THREE.BoxGeometry(s.l + 2 * deb, ep, G.Bmax + 2 * deb); const tx = G.fd.type === 'beton' ? T.concrete() : T.soil('gravier'); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tx.map, normalMap: tx.normalMap, roughness: 0.9 })); m.position.copy(G.P(s, s.l / 2, G.Bmax / 2, top - ep / 2)); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(s.eu, new THREE.Vector3(0, 1, 0), s.ev.clone().negate())); m.receiveShadow = true; this.groups.extras.add(m); }
      if (o.drain && G.retient) { const g = new THREE.CylinderGeometry(0.05, 0.05, s.l, 16); const m = new THREE.Mesh(g, M.mat('#f2c230', 0.5)); m.position.copy(G.P(s, s.l / 2, G.Bmax + 0.2, 0.08)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), s.eu); this.groups.extras.add(m); }
      if (o.geoArriere && G.retient) { const gt = T.geotextile(); const g = new THREE.PlaneGeometry(s.l, G.H); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: gt.map, side: THREE.DoubleSide, roughness: 1 })); m.position.copy(G.P(s, s.l / 2, G.Bmax + 0.015, G.H / 2)); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(s.eu, new THREE.Vector3(0, 1, 0), s.ev.clone().negate())); this.groups.extras.add(m); }
      const gg = o.geogrille; if (gg && gg.actif && G.retient) { const Lg = (+gg.longueur || 0) / 100, esp = (+gg.espacement || 50) / 100, tx = T.geogrid(); for (let z = esp; z < G.H - 0.05; z += esp) { const g = new THREE.PlaneGeometry(s.l, Lg); const t2 = tx.map.clone(); t2.repeat.set(s.l / 0.25, Lg / 0.25); t2.needsUpdate = true; const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t2, alphaMap: t2, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.7 })); m.position.copy(G.P(s, s.l / 2, G.Bmax + Lg / 2, z)); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(s.eu, s.ev, new THREE.Vector3(0, 1, 0))); this.groups.extras.add(m); } }
    });
    // ------ cages sélectionnables (boîtes invisibles)
    const pg = new THREE.BoxGeometry(1, 1, 1), pm = new THREE.MeshBasicMaterial({ visible: false });
    const im = new THREE.InstancedMesh(pg, pm, Math.max(1, boxes.length)); const mt = new THREE.Matrix4();
    boxes.forEach((bx, i) => { const c = bx.o.clone().addScaledVector(bx.eu, bx.L / 2).addScaledVector(bx.eh, bx.Hh / 2).addScaledVector(bx.ev, bx.W / 2); mt.makeBasis(bx.eu.clone().multiplyScalar(bx.L), bx.eh.clone().multiplyScalar(bx.Hh), bx.ev.clone().multiplyScalar(-bx.W)); mt.setPosition(c); im.setMatrixAt(i, mt); });
    im.count = boxes.length; im.userData.proxy = true; this.proxies = im; grp.add(im);
  }
  _pierres(boxes, teinte, fam) {
    const rk = T.rock(teinte), lvl = this.Q.stones, det = lvl >= 2 ? 2 : 1;
    const NV = 7, geos = []; for (let k = 0; k < NV; k++) { const g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position, n = T.noise3(100 + k), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const f = 1 + 0.28 * n(v.x * 1.6 + k, v.y * 1.6, v.z * 1.6) + 0.1 * n(v.x * 4, v.y * 4 + k, v.z * 4); v.multiplyScalar(f); // facettes de cassure
          v.x = Math.sign(v.x) * Math.min(Math.abs(v.x), 0.92 + 0.05 * n(k, 0, 1)); v.y = Math.sign(v.y) * Math.min(Math.abs(v.y), 0.8 + 0.1 * n(k, 2, 0)); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); geos.push(g); }
    const mat = new THREE.MeshStandardMaterial({ map: rk.map, normalMap: rk.normalMap, roughness: 0.88, normalScale: new THREE.Vector2(1.3, 1.3) });
    // taille des pierres : granulométrie conseillée (1,5 à 2 × la maille)
    const prod = this.ctx.produit || {}, mx = (prod.mx || 8) / 100;
    const sizeFor = bx => bx.kind === 'reno' ? Math.min(0.13, bx.Hh * 0.55) : Math.max(0.13, Math.min(0.24, mx * 2));
    const list = []; const r = T.rng(77);
    const budget = this.Q.budget || 40000;
    let totalArea = 0; boxes.forEach(bx => bx.F.forEach(f => totalArea += f.la * f.lb));
    const sBase = Math.max(...boxes.map(sizeFor), 0.1), estN = totalArea / (sBase * sBase) * (lvl >= 2 ? 1.6 : 1); const kSpace = estN > budget ? Math.sqrt(estN / budget) : 1;
    const qtn = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), col = new THREE.Color();
    const TEINTES = { calcaire: ['#d8cdb6', '#c9bca2', '#e4dccb', '#bfb39a', '#d0c4ac'], granit: ['#a9a6a2', '#8e8b88', '#c2bdb6', '#9b968e'], gres: ['#c99a6a', '#b88456', '#d8ae80', '#a8764c'], basalte: ['#5a5a5c', '#6c6a68', '#4c4c4e'] }[teinte] || ['#d8cdb6'];
    boxes.forEach(bx => {
      const s0 = sizeFor(bx) * kSpace;
      bx.F.forEach(f => {
        if (f.k === 'back' && this.G.retient) return;
        const nu = Math.max(1, Math.round(f.la / s0)), nv = Math.max(1, Math.round(f.lb / (s0 * 0.8))), du = f.la / nu, dv = f.lb / nv;
        for (let layer = 0; layer < (lvl >= 2 ? 2 : 1); layer++) for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
          const a = (i + 0.5 + (layer ? 0.5 : 0) + (r() - 0.5) * 0.35) * du, b = (j + 0.5 + (layer ? 0.5 : 0) + (r() - 0.5) * 0.35) * dv; if (a > f.la || b > f.lb) continue;
          if (f.k === 'top' && bx.covered(a, b)) continue;
          const sz = Math.min(du, dv * 1.25) * (0.5 + r() * 0.16), depth = sz * (0.52 + layer * 0.55);
          const p = f.p.clone().addScaledVector(f.a, a).addScaledVector(f.b, b).addScaledVector(f.n, -depth);
          e.set(r() * 6.28, r() * 6.28, r() * 6.28); qtn.setFromEuler(e); sv.set(sz * (0.85 + r() * 0.35), sz * (0.55 + r() * 0.25), sz * (0.75 + r() * 0.3));
          list.push({ k: Math.floor(r() * NV), m: new THREE.Matrix4().compose(p, qtn, sv), c: col.set(TEINTES[Math.floor(r() * TEINTES.length)]).multiplyScalar(0.82 + r() * 0.28).clone() });
        }
      });
    });
    for (let k = 0; k < NV; k++) { const L = list.filter(x => x.k === k); if (!L.length) continue; const im = new THREE.InstancedMesh(geos[k], mat, L.length); L.forEach((x, i) => { im.setMatrixAt(i, x.m); im.setColorAt(i, x.c); }); im.castShadow = true; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true; this.groups.ouvrage.add(im); }
    this.nbPierres = list.length;
  }
  _aretes(boxes, fam, pvc) {
    const segs = []; const seen = new Set(); const key = (a, b) => [a, b].map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`).sort().join('|');
    boxes.forEach(bx => bx.F.forEach(f => { const c = [f.p, f.p.clone().addScaledVector(f.a, f.la), f.p.clone().addScaledVector(f.a, f.la).addScaledVector(f.b, f.lb), f.p.clone().addScaledVector(f.b, f.lb)]; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4], k = key(a, b); if (!seen.has(k)) { seen.add(k); segs.push([a, b]); } } }));
    if (!segs.length) return;
    const rad = fam === 'es' ? 0.0035 : 0.0028, g = new THREE.CylinderGeometry(rad, rad, 1, 6, 1, true), m = M.mat(pvc ? '#4a544e' : '#c8ccce', pvc ? 0.5 : 0.3, pvc ? 0.05 : 0.9);
    const im = new THREE.InstancedMesh(g, m, segs.length), mt = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    segs.forEach(([a, b], i) => { const d = b.clone().sub(a), L = d.length(); q.setFromUnitVectors(up, d.normalize()); mt.compose(a.clone().lerp(b, 0.5), q, new THREE.Vector3(1, L, 1)); im.setMatrixAt(i, mt); });
    im.castShadow = false; this.groups.ouvrage.add(im);
    if (!this.Q.agrafes || this.ctx.o.liaison === 'spirales') return;
    const pas = 0.15, pts = []; segs.forEach(([a, b]) => { const L = a.distanceTo(b), n = Math.floor(L / pas); for (let i = 1; i < n; i++) pts.push({ p: a.clone().lerp(b, i / n), d: b.clone().sub(a).normalize() }); });
    if (!pts.length || pts.length > 60000) return;
    const tg = new THREE.TorusGeometry(0.011, 0.0018, 5, 10), tm = M.mat('#d4d8da', 0.25, 0.95), ti = new THREE.InstancedMesh(tg, tm, pts.length), z = new THREE.Vector3(0, 0, 1);
    pts.forEach((x, i) => { q.setFromUnitVectors(z, x.d); mt.compose(x.p, q, new THREE.Vector3(1, 1, 1)); ti.setMatrixAt(i, mt); });
    this.agrafes = ti; this.groups.ouvrage.add(ti);
  }
  // ----------------------------------------------------------- TERRAIN, EAU, HORIZON
  _buildTerrain() {
    const G = this.G, sc = this.ctx.o.scene3d || {}, amb = sc.ambiance || 'auto', saison = sc.saison || 'ete', grp = this.groups.terrain;
    const ambiance = amb === 'auto' ? (G.eau ? 'berge' : 'pelouse') : amb;
    const size = Math.max(G.box.max.x - G.box.min.x, G.box.max.z - G.box.min.z) + 90, step = Math.max(0.3, size / 420), n = Math.ceil(size / step);
    const geo = new THREE.PlaneGeometry(size, size, n, n); geo.rotateX(-Math.PI / 2); geo.translate(G.ctr.x, 0, G.ctr.z);
    const p = geo.attributes.position, nz = T.makeFbm(5, 4, 5), soil = new Float32Array(p.count), uv = geo.attributes.uv;
    this.terrainSize = size; const edgeRef = G.retient ? Math.max(0.6, G.H * 0.5) : 0.6; this.edgeY = edgeRef;
    for (let i = 0; i < p.count; i++) {
      const X = p.getX(i), Z = p.getZ(i), lc = G.local(X, Z); let y = G.groundY(X, Z);
      const nearWall = lc && lc.v > -(G.radier + 2.5) && lc.v < G.Bmax + 2.5 && lc.u > -3 && lc.u < lc.s.l + 3;
      const dist = Math.hypot(X - G.ctr.x, Z - G.ctr.z);
      if (!nearWall) y += (nz(((X / 80) % 1 + 1) % 1, ((Z / 80) % 1 + 1) % 1) - 0.5) * Math.min(1.2, 0.05 + dist / 120) * 1.4;
      if (dist > size * 0.38) y += (dist - size * 0.38) * 0.05;
      if (dist > size * 0.45) y = Math.max(y, edgeRef);
      p.setY(i, y); uv.setXY(i, X / 2.2, Z / 2.2);
      soil[i] = G.eau && lc && lc.v < G.bankV - 0.8 && lc.v > G.bankV - 2.2 - G.Wr - 3 ? 1 : 0;
    }
    geo.computeVertexNormals(); const nrm = geo.attributes.normal;
    for (let i = 0; i < p.count; i++) soil[i] = Math.max(soil[i], Math.min(1, Math.max(0, (0.68 - nrm.getY(i)) * 4)));
    if (ambiance === 'chantier') for (let i = 0; i < p.count; i++) soil[i] = Math.max(soil[i], 0.2);
    geo.setAttribute('soil', new THREE.BufferAttribute(soil, 1));
    const tm = terrainMaterial(saison, ambiance); const terrain = new THREE.Mesh(geo, tm); terrain.receiveShadow = true; terrain.userData.sol = true; grp.add(terrain); this.terrain = terrain;
    // eau
    this.water = null;
    if (G.eau) {
      const wn = T.waterNormal(); wn.repeat.set(size / 6, size / 6);
      const wm = new THREE.MeshPhysicalMaterial({ color: '#1e3328', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.93, normalMap: wn, normalScale: new THREE.Vector2(0.3, 0.3), envMapIntensity: 0.55, clearcoat: 0.4 });
      const w = new THREE.Mesh(new THREE.PlaneGeometry(size, size, 1, 1).rotateX(-Math.PI / 2), wm); w.position.set(G.ctr.x, G.wl, G.ctr.z); w.receiveShadow = true; grp.add(w); this.water = w;
    }
    // herbe en touffes
    if (this.Q.tufts && ambiance !== 'chantier') this._herbe(saison, size);
    // horizon : rideau d'arbres et collines
    this._horizon(saison);
    // plan récepteur d'ombre (rendus sur fond blanc / transparent)
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.28 })); sh.position.set(G.ctr.x, 0.002, G.ctr.z); sh.receiveShadow = true; sh.visible = false; this.shadowCatcher = sh; this.groups.extras.add(sh);
  }
  _herbe(saison, size) {
    const G = this.G, r = T.rng(9), tuft = []; const b = 5;
    for (let k = 0; k < b; k++) { const a = k / b * Math.PI * 2 + 0.3, h = 0.09 + (k % 3) * 0.04, w = 0.012, lean = 0.05; const g = new THREE.BufferGeometry(); const x = Math.cos(a) * 0.03, z = Math.sin(a) * 0.03; const tx = x + Math.cos(a) * lean, tz = z + Math.sin(a) * lean; const px = -Math.sin(a) * w, pz = Math.cos(a) * w; g.setAttribute('position', new THREE.Float32BufferAttribute([x - px, 0, z - pz, x + px, 0, z + pz, tx, h, tz], 3)); g.setAttribute('color', new THREE.Float32BufferAttribute([0.35, 0.45, 0.2, 0.35, 0.45, 0.2, 0.75, 0.85, 0.45], 3)); g.computeVertexNormals(); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); tuft.push(g); }
    const geo = mergeGeometries(tuft); const col = { printemps: '#7fb24a', ete: '#6e9a3c', automne: '#9a9a48', hiver: '#8c9068' }[saison] || '#6e9a3c';
    const m = new THREE.MeshStandardMaterial({ color: col, vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
    const N = this.Q.tufts, im = new THREE.InstancedMesh(geo, m, N), mt = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pos = new THREE.Vector3(); let c = 0;
    const R0 = Math.min(size * 0.35, Math.max(14, G.Ltot * 0.6 + 10));
    for (let i = 0; i < N * 3 && c < N; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R0, X = G.ctr.x + Math.cos(a) * d, Z = G.ctr.z + Math.sin(a) * d, lc = G.local(X, Z);
      if (lc && lc.v > -(G.radier + 0.3) && lc.v < G.Bmax + 0.3 && lc.u > -0.3 && lc.u < lc.s.l + 0.3) continue;
      const y = G.groundY(X, Z); if (G.eau && y < G.wl + 0.05) continue;
      pos.set(X, y, Z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28); const k = 0.5 + r() * 0.55; s.set(k, k * (0.7 + r() * 0.5), k); mt.compose(pos, q, s); im.setMatrixAt(c++, mt);
    }
    im.count = c; im.receiveShadow = true; im.castShadow = false; this.groups.terrain.add(im);
  }
  _horizon(saison) {
    const G = this.G, r = T.rng(31), grp = this.groups.terrain, half = this.terrainSize / 2;
    // sol lointain (prolonge le terrain jusqu'à l'horizon)
    const gt = T.grass(saison); const fm = new THREE.MeshStandardMaterial({ map: gt.map, color: '#a9b49a', roughness: 1 }); fm.map = gt.map.clone(); fm.map.repeat.set(220, 220); fm.map.needsUpdate = true;
    const far = new THREE.Mesh(new THREE.RingGeometry(half * 0.9, 2600, 96, 1).rotateX(-Math.PI / 2), fm); far.position.set(G.ctr.x, this.edgeY - 0.15, G.ctr.z); far.receiveShadow = false; grp.add(far);
    // arbres réels en couronne proche
    const nNear = this.q === 'econome' ? 10 : this.q === 'maximale' ? 46 : 28, kinds = G.eau ? ['saule', 'feuillu', 'bouleau', 'saule'] : ['feuillu', 'sapin', 'bouleau', 'feuillu', 'fruitier'];
    const protos = kinds.map((k, i) => M.creer(k, { seed: 50 + i, saison }));
    for (let i = 0; i < nNear; i++) { const a = r() * Math.PI * 2, d = half * 0.72 + r() * half * 0.5, X = G.ctr.x + Math.cos(a) * d, Z = G.ctr.z + Math.sin(a) * d; const t = protos[i % protos.length].clone(); t.position.set(X, d > half * 0.95 ? this.edgeY - 0.15 : G.groundY(X, Z) + Math.max(0, (d - half * 0.38 * 2) * 0.12), Z); t.rotation.y = r() * 6.28; t.scale.setScalar(0.8 + r() * 0.5); t.traverse(m => { m.castShadow = false; }); grp.add(t); }
    // rideau d'arbres lointain (instancié)
    const N = this.Q.treeline, lv = T.leaves(saison === 'hiver' ? 'automne' : saison);
    const g = new THREE.IcosahedronGeometry(1, 2), m = new THREE.MeshStandardMaterial({ map: lv.map, color: '#62735a', roughness: 1 });
    const im = new THREE.InstancedMesh(g, m, N), mt = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < N; i++) { const a = r() * Math.PI * 2, d = half * 1.4 + 60 + r() * 380, k = 4 + r() * 5; const X = G.ctr.x + Math.cos(a) * d, Z = G.ctr.z + Math.sin(a) * d; mt.compose(new THREE.Vector3(X, this.edgeY + k * 0.9, Z), q, new THREE.Vector3(k, k * 1.25, k)); im.setMatrixAt(i, mt); }
    im.castShadow = false; grp.add(im);
  }
  // ----------------------------------------------------------- DÉCOR
  decorAuto() {
    const G = this.G, o = this.ctx.o, sc = o.scene3d || {}, r = T.rng((+sc.graine || 1) * 977), L = G.Ltot;
    const amb = sc.ambiance === 'auto' || !sc.ambiance ? (G.eau ? 'berge' : 'pelouse') : sc.ambiance;
    const nA = sc.nArbres ?? 6, nP = sc.nPers ?? 3, nAn = sc.nAnim ?? 3, nV = sc.nVeh ?? 1;
    const out = []; let id = 1;
    const add = (type, u, v, rot, extra = {}) => { const s = G.S[0]; if (!s) return; const segs = G.S; let rest = u, sg = segs[0]; for (const x of segs) { if (rest <= x.l || x === segs[segs.length - 1]) { sg = x; break; } rest -= x.l; } const P = G.P(sg, rest, v, 0); out.push(Object.assign({ id: 'd' + (id++), type, x: +P.x.toFixed(2), z: +P.z.toFixed(2), rot: +(rot ?? r() * 6.28).toFixed(2), s: 1, seed: Math.floor(r() * 1000) + 1 }, extra)); };
    const behind = (a, b) => G.Bmax + a + r() * (b - a), frontV = (a, b) => G.eau ? behind(1 + a * 0.5, 2 + b * 0.6) : -(a + r() * (b - a));
    const farBank = () => G.bankV - 2.2 - G.Wr - 1.5 - r() * 8;
    const uR = (m = 4) => -m + r() * (L + 2 * m);
    const retient = G.retient;
    // arbres
    for (let i = 0; i < nA; i++) {
      const kind = G.eau ? (r() < 0.5 ? 'saule' : r() < 0.5 ? 'feuillu' : 'bouleau') : (r() < 0.6 ? 'feuillu' : r() < 0.5 ? 'sapin' : r() < 0.5 ? 'bouleau' : 'fruitier');
      const v = G.eau ? (r() < 0.55 ? behind(3, 14) : farBank()) : retient ? (r() < 0.7 ? behind(3, 16) : frontV(7, 16)) : (r() < 0.5 ? behind(5, 15) : frontV(6, 15));
      add(kind, uR(8), v);
    }
    // haie, maison, fleurs
    if (sc.haies !== false && !G.eau && amb !== 'chantier' && L > 3) for (let u = 0; u < L; u += 4.2) add('haie', u + 2.1, retient ? G.Bmax + 1.6 : G.Bmax + 6, null, {}), out[out.length - 1].rot = Math.atan2(-G.S[0].eu.z, G.S[0].eu.x);
    if (sc.maison !== false && amb !== 'chantier' && !G.eau) add('maison', L / 2 + (r() - 0.5) * 4, retient ? behind(11, 15) : 13, Math.atan2(G.S[0].ev.x, G.S[0].ev.z) + Math.PI);
    if (sc.fleurs !== false && amb !== 'chantier') for (let i = 0; i < 4; i++) add(r() < 0.5 ? 'fleurs' : 'massif', uR(1), retient ? behind(0.8, 3) : frontV(1.5, 4));
    // personnages
    for (let i = 0; i < nP; i++) { const ch = amb === 'chantier' ? 'ouvrier' : r() < 0.25 ? 'enfant' : 'adulte'; const v = G.eau ? (r() < 0.6 ? behind(1.2, 5) : farBank()) : frontV(1.8, 7); add(ch, uR(2), v); }
    // animaux
    const anim = G.eau ? ['canard', 'canard', 'heron', 'canard', 'chien'] : amb === 'prairie' ? ['mouton', 'vache', 'mouton', 'chien'] : ['chien', 'chat', 'poule', 'poule'];
    for (let i = 0; i < nAn; i++) { const t = anim[i % anim.length]; if (t === 'canard') add(t, uR(0), G.bankV - 2.2 - r() * G.Wr); else if (t === 'heron') add(t, uR(0), G.bankV - 1.2 - r() * 0.6); else add(t, uR(2), G.eau ? behind(1.5, 6) : frontV(2, 6)); }
    if (G.eau) for (let i = 0; i < Math.max(2, Math.round(L / 3)); i++) add('roseaux', uR(1), r() < 0.5 ? G.bankV - 1.0 - r() * 0.6 : G.bankV - 2.2 - G.Wr - r());
    // véhicules et engins
    for (let i = 0; i < nV; i++) { if (amb === 'chantier') add(i % 2 ? 'camion' : 'minipelle', uR(4), frontV(5, 9)); else add('voiture', L + 4 + i * 5, retient ? frontV(6, 8) : frontV(5, 8)); }
    if (amb === 'chantier') { for (let u = -6; u < L + 6; u += 3.6) add('barriere', u + 1.8, -9 - G.radier, Math.atan2(-G.S[0].eu.z, G.S[0].eu.x)); add('brouette', uR(1), frontV(2, 3)); }
    if (amb !== 'chantier') { const nl = Math.max(1, Math.min(3, Math.round(L / 8))); for (let i = 0; i < nl; i++) add('lampadaire', (i + 0.5) * L / nl, retient ? behind(1.2, 1.8) : frontV(2.5, 3.2)); }
    if (!G.eau && amb !== 'chantier' && r() < 0.6) add('banc', uR(1), frontV(2.5, 3.5), Math.atan2(G.S[0].ev.x, G.S[0].ev.z) + Math.PI);
    if (amb === 'chantier' || G.eau) for (let i = 0; i < 3; i++) add('rocher', uR(4), G.eau ? farBank() : frontV(4, 12), null, { s: 0.6 + r() * 0.6 });
    return out;
  }
  _buildDecor() {
    this._clear('decor'); this.sel = null; this._selHelper(); const sc = this.ctx.o.scene3d || {};
    if (sc.decor === false) { this.objets = []; return; }
    this.objets = (sc.objets && sc.objets.length ? sc.objets : this.decorAuto()).map(x => Object.assign({}, x));
    this.objets.forEach(d => this._poser(d));
    this._eclairage(); this._collecteNuit();
  }
  _collecteNuit() { const mats = new Set(), lights = []; this.groups.decor.traverse(o => { if (o.material && o.material.userData && o.material.userData.nuit) mats.add(o.material); if (o.isLight && o.userData.nuit) lights.push(o); }); this.nuitMats = [...mats]; this.nuitLights = lights; if (this.nightF != null) this._nuit(this.nightF, 0); }
  _eclairage() { // spots au pied du mur (éclairage de nuit)
    const sc = this.ctx.o.scene3d || {}, G = this.G; if (!sc.eclairage || sc.eclairage === 'aucun' || !G.S.length || !G.H) return;
    const n = Math.min(10, Math.max(2, Math.round(G.Ltot / 2.5))), pas = G.Ltot / n, coul = sc.eclairage === 'froid' ? '#dfe8ff' : '#ffd29a';
    const boit = M.mat('#22262a', 0.4, 0.7), lentille = new THREE.MeshStandardMaterial({ color: '#222', emissive: coul, emissiveIntensity: 0 }); lentille.userData.nuit = 6;
    for (let i = 0; i < n; i++) { let u = (i + 0.5) * pas, s = G.S[0]; for (const x of G.S) { s = x; if (u <= x.l) break; u -= x.l; }
      const haut = G.eau; const p = haut ? G.P(s, u, G.vsTop + 0.12, G.H + 0.02) : G.P(s, u, -0.45, Math.max(0, G.D) + 0.02), t = haut ? G.P(s, u, -1.2, 0) : G.P(s, u, 0.4, G.H * 0.9);
      const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 16), boit); b.position.copy(p).add(new THREE.Vector3(0, 0.04, 0)); const l = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16).rotateX(-Math.PI / 2), lentille); l.position.copy(p).add(new THREE.Vector3(0, 0.081, 0)); g.add(b, l);
      const sp = new THREE.SpotLight(coul, 0, 9, 0.5, 0.65, 1.6); sp.position.copy(p).add(new THREE.Vector3(0, 0.1, 0)); sp.target.position.copy(t); sp.userData.nuit = 26; sp.castShadow = false; g.add(sp, sp.target); this.groups.decor.add(g); }
  }
  _poser(d) {
    const sc = this.ctx.o.scene3d || {}; const g = M.creer(d.type, { seed: d.seed, saison: sc.saison || 'ete' }); if (!g) return null;
    g.userData.decorId = d.id; const y = d.type === 'canard' && this.G.eau ? this.G.wl : this.G.groundY(d.x, d.z);
    g.position.set(d.x, y, d.z); g.rotation.y = d.rot || 0; g.scale.setScalar(d.s || 1); this.groups.decor.add(g); return g;
  }
  _objetDe(id) { return this.groups.decor.children.find(c => c.userData.decorId === id); }
  _commit(push = true) {
    if (push) { this.undo.push(this._snapPrev); if (this.undo.length > 60) this.undo.shift(); this.redo = []; }
    const sc = Object.assign({}, this.ctx.o.scene3d || {}, { objets: this.objets.map(x => Object.assign({}, x)) });
    this.ctx.o.scene3d = sc; const s2 = Object.assign({}, sc); const objs = s2.objets; delete s2.objets; delete s2.heure; delete s2.ciel; this.dk = JSON.stringify([s2, objs, this.ctx.orient]);
    if (this.opts.onChange) this.opts.onChange(sc); this.dirty = true;
  }
  _snap() { this._snapPrev = JSON.stringify(this.objets); }
  annuler() { if (!this.undo.length) return; this.redo.push(JSON.stringify(this.objets)); this.objets = JSON.parse(this.undo.pop()); this._rebuildObjets(); this._commit(false); }
  retablir() { if (!this.redo.length) return; this.undo.push(JSON.stringify(this.objets)); this.objets = JSON.parse(this.redo.pop()); this._rebuildObjets(); this._commit(false); }
  _rebuildObjets() { const id = this.sel && this.sel.userData.decorId; this._clear('decor'); this.objets.forEach(d => this._poser(d)); this.sel = id ? this._objetDe(id) : null; this._selHelper(); }
  ajouter(type, at) {
    if (!this.G) return; this._snap(); const p = at || this._solAuCentre(); const d = { id: 'd' + Date.now().toString(36), type, x: +p.x.toFixed(2), z: +p.z.toFixed(2), rot: 0, s: 1, seed: Math.floor(Math.random() * 1000) + 1 };
    const cam = this.camera.position; d.rot = +Math.atan2(cam.x - d.x, cam.z - d.z).toFixed(2);
    this.modeDecor(true); this.objets.push(d); const g = this._poser(d); this.sel = g; this._selHelper(); this._commit();
  }
  action(act) {
    if (!this.sel) return; const id = this.sel.userData.decorId, d = this.objets.find(x => x.id === id); if (!d) return; this._snap();
    if (act === 'tourner') d.rot = +((d.rot || 0) + Math.PI / 12).toFixed(3); if (act === 'tourner-') d.rot = +((d.rot || 0) - Math.PI / 12).toFixed(3);
    if (act === 'plus') d.s = Math.min(1.8, +((d.s || 1) * 1.1).toFixed(2)); if (act === 'moins') d.s = Math.max(0.5, +((d.s || 1) / 1.1).toFixed(2));
    if (act === 'modele') d.seed = (d.seed || 1) + 1;
    if (act === 'dupliquer') { const n = Object.assign({}, d, { id: 'd' + Date.now().toString(36), x: d.x + 1, z: d.z + 0.5 }); this.objets.push(n); this._rebuildObjets(); this.sel = this._objetDe(n.id); this._selHelper(); this._commit(); return; }
    if (act === 'supprimer') { this.objets = this.objets.filter(x => x.id !== id); this.sel = null; }
    this._rebuildObjets(); this._commit();
  }
  remplacerDecor(auto) { this._snap(); this.objets = auto ? this.decorAuto() : []; this._rebuildObjets(); this._commit(); }
  selection() { if (!this.sel) return null; const d = this.objets.find(x => x.id === this.sel.userData.decorId); return d ? { type: d.type, nom: M.NOMS[d.type] || d.type } : null; }
  _selHelper() { if (this.selBox) { this.groups.outils.remove(this.selBox); this.selBox.geometry.dispose(); this.selBox = null; } if (this.sel) { this.selBox = new THREE.BoxHelper(this.sel, 0xff5f1f); this.groups.outils.add(this.selBox); } if (this.opts.onSelDecor) this.opts.onSelDecor(this.selection()); this.dirty = true; }
  modeDecor(on) { if (!!on === this.mode.edit) return; this.mode.edit = !!on; if (on) this.mode.mesure = false; if (!on) { this.sel = null; this._selHelper(); } this.dom.style.cursor = on ? 'grab' : ''; this.dirty = true; }
  _solAuCentre() { this.ray.setFromCamera(new THREE.Vector2(0, 0), this.camera); const h = this.ray.intersectObject(this.terrain, false)[0]; return h ? h.point : this.G.ctr.clone(); }
  // ----------------------------------------------------------- VUES, COUPE, MESURE
  vue(nom, instant) {
    const G = this.G; if (!G) return; const s = G.S[0], c = G.ctr.clone(), L = Math.max(G.Ltot, 4), d = Math.max(L * 1.05, G.H * 4.5, 9) * Math.max(1, 1.7 / (this.camera.aspect || 1.7));
    const fwd = s ? s.ev.clone().negate() : new THREE.Vector3(0, 0, 1), side = s ? s.eu.clone() : new THREE.Vector3(1, 0, 0);
    let pos;
    if (nom === 'face') pos = c.clone().addScaledVector(fwd, d).add(new THREE.Vector3(0, G.H * 0.3, 0));
    else if (nom === 'arriere') pos = c.clone().addScaledVector(fwd, -d).add(new THREE.Vector3(0, G.H + 2, 0));
    else if (nom === 'gauche') pos = c.clone().addScaledVector(side, -d * 0.8).addScaledVector(fwd, d * 0.15).add(new THREE.Vector3(0, G.H * 0.6, 0));
    else if (nom === 'droite') pos = c.clone().addScaledVector(side, d * 0.8).addScaledVector(fwd, d * 0.15).add(new THREE.Vector3(0, G.H * 0.6, 0));
    else if (nom === 'dessus') pos = c.clone().add(new THREE.Vector3(0, d * 1.2, 0)).addScaledVector(fwd, 0.01);
    else pos = c.clone().addScaledVector(fwd, d * 0.85).addScaledVector(side, -d * 0.42).add(new THREE.Vector3(0, d * 0.16 + G.H * 0.35 + 1, 0));
    this._tween(pos, c, instant ? 0 : 700);
  }
  _tween(pos, tgt, ms) {
    const p0 = this.camera.position.clone(), t0 = this.controls.target.clone(), start = performance.now();
    if (!ms) { this.camera.position.copy(pos); this.controls.target.copy(tgt); this.controls.update(); this.dirty = true; return; }
    this.anim = now => { const k = Math.min(1, (now - start) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; this.camera.position.lerpVectors(p0, pos, e); this.controls.target.lerpVectors(t0, tgt, e); this.controls.update(); this.dirty = true; if (k >= 1) this.anim = null; };
  }
  coupe(pos) { // pos : 0..1 le long de l'ouvrage, null = sans coupe
    if (pos === this._coupe && this._coupeGk === this.gk) return; this._coupe = pos; this._coupeGk = this.gk;
    this.groups.outils.children.filter(c => c.userData.cap).forEach(c => { this.groups.outils.remove(c); c.geometry.dispose(); });
    if (pos == null) { this._clipMats(null); this.dirty = true; return; }
    const G = this.G; let u = pos * G.Ltot, s = G.S[0]; for (const x of G.S) { s = x; if (u <= x.l) break; u -= x.l; } u = Math.max(0.01, Math.min(s.l - 0.01, u));
    const v0 = -(G.radier + 7), v1 = G.Bmax + 9;
    const pl = [new THREE.Plane().setFromNormalAndCoplanarPoint(s.eu.clone(), G.P(s, u, 0, 0)), new THREE.Plane().setFromNormalAndCoplanarPoint(s.ev.clone().negate(), G.P(s, u, v0, 0)), new THREE.Plane().setFromNormalAndCoplanarPoint(s.ev.clone(), G.P(s, u, v1, 0))];
    this._clipMats(pl);
    // tranche de terre
    const shape = new THREE.Shape(), vs = [], bot = -3.5; const under = -(G.epR + G.fdEp);
    for (let v = v0; v <= v1; v += 0.25) { const P = G.P(s, u, v, 0); let y = G.groundY(P.x, P.z); if (v > -0.001 && v < G.Bmax + 0.001 && G.Bmax) y = Math.min(y, under); if (G.renoSous && v > -G.radier && v < 0) y = Math.min(y, -G.epR); vs.push([v, y]); }
    shape.moveTo(v0, bot); vs.forEach(([v, y]) => shape.lineTo(v, y)); shape.lineTo(v1, bot); shape.lineTo(v0, bot);
    const g = new THREE.ShapeGeometry(shape), pa = g.attributes.position, uv = new Float32Array(pa.count * 2), yTop = Math.max(...vs.map(x => x[1]));
    for (let i = 0; i < pa.count; i++) { uv[i * 2] = pa.getX(i) / 2; uv[i * 2 + 1] = (pa.getY(i) - bot) / (yTop - bot); }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d'); const yb = y => 256 - (y - bot) / (yTop - bot) * 256;
    x.fillStyle = '#6b4a2e'; x.fillRect(0, 0, 64, 256); x.fillStyle = '#9a7650'; x.fillRect(0, 0, 64, yb(0)); x.fillStyle = '#4a7a2c'; x.fillRect(0, 0, 64, 4);
    this._capFinish = () => { const rr = T.rng(4); for (let i = 0; i < 900; i++) { const v = 60 + rr() * 90; x.fillStyle = `rgba(${v},${v * 0.8 | 0},${v * 0.6 | 0},0.5)`; x.fillRect(rr() * 64, rr() * 256, 1 + rr() * 2, 1 + rr() * 2); } };
    const strat = this.ctx.strat; if (strat && strat.length) { const pal = ['#a07c54', '#7a5a3a', '#b0965e', '#5e4a36', '#8a6c4a']; strat.forEach((l, k) => { x.fillStyle = pal[k % pal.length]; const a = yb(Math.min(l.zt, yTop)), b = yb(Math.max(l.zb, bot)); x.fillRect(0, a, 64, b - a); }); }
    this._capFinish(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: 1, side: THREE.DoubleSide }));
    m.matrixAutoUpdate = false; const ev = s.ev, up = new THREE.Vector3(0, 1, 0), w = new THREE.Vector3().crossVectors(ev, up); m.matrix.makeBasis(ev, up, w); m.matrix.setPosition(G.P(s, u + 0.003, 0, 0)); m.userData.cap = true; this.groups.outils.add(m);
    this.dirty = true;
  }
  _clipMats(pl) {
    for (const k of ['ouvrage', 'terrain', 'extras', 'decor']) this.groups[k].traverse(o => { if (!o.material) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.clippingPlanes = pl; m.clipIntersection = !!pl; m.needsUpdate = true; }); });
  }
  mesure(on) { if (!!on === this.mode.mesure) return; this.mode.mesure = !!on; if (on) this.mode.edit = false; this.mesurePts = []; this.groups.outils.children.filter(c => c.userData.mes).forEach(c => this.groups.outils.remove(c)); this.dom.style.cursor = on ? 'crosshair' : ''; this.dirty = true; }
  _mesureClic(p) {
    this.mesurePts.push(p.clone()); const dot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshBasicMaterial({ color: '#ff5f1f', depthTest: false })); dot.position.copy(p); dot.userData.mes = true; dot.renderOrder = 998; this.groups.outils.add(dot);
    if (this.mesurePts.length === 2) { const [a, b] = this.mesurePts; const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: '#ff5f1f', depthTest: false })); l.userData.mes = true; l.renderOrder = 998; this.groups.outils.add(l); const d = a.distanceTo(b), dh = Math.abs(a.y - b.y); const sp = T.textSprite(`${d.toFixed(2).replace('.', ',')} m${dh > 0.05 ? ` · ΔH ${dh.toFixed(2).replace('.', ',')} m` : ''}`); sp.position.copy(a).lerp(b, 0.5); sp.userData.mes = true; this.groups.outils.add(sp); this.mesurePts = []; }
    this.dirty = true;
  }
  // ----------------------------------------------------------- ÉVÉNEMENTS
  _pick(e, objs, rec = true) { const r = this.renderer.domElement.getBoundingClientRect(); this.mouse.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); this.ray.setFromCamera(this.mouse, this.camera); return this.ray.intersectObjects(objs, rec); }
  _events() {
    const el = this.renderer.domElement; let down = null, drag = null;
    el.addEventListener('pointerdown', e => {
      this.dom.focus({ preventScroll: true }); down = { x: e.clientX, y: e.clientY };
      if (this.mode.edit && e.button === 0) {
        const h = this._pick(e, this.groups.decor.children)[0];
        if (h) { let ob = h.object; while (ob.parent && !ob.userData.decorId) ob = ob.parent; this.sel = ob; this._selHelper(); this._snap(); drag = { rot: e.altKey, x0: e.clientX, r0: ob.rotation.y }; this.controls.enabled = false; el.setPointerCapture(e.pointerId); this.dom.style.cursor = 'grabbing'; }
      }
    });
    el.addEventListener('pointermove', e => {
      if (!drag || !this.sel) return;
      if (drag.rot) { this.sel.rotation.y = drag.r0 + (e.clientX - drag.x0) * 0.012; }
      else { const h = this._pick(e, [this.terrain], false)[0]; if (h) { const d = this.objets.find(x => x.id === this.sel.userData.decorId); const y = d && d.type === 'canard' && this.G.eau ? this.G.wl : this.G.groundY(h.point.x, h.point.z); this.sel.position.set(h.point.x, y, h.point.z); } }
      this.selBox && this.selBox.update(); this.dirty = true;
    });
    el.addEventListener('pointerup', e => {
      if (drag && this.sel) { const d = this.objets.find(x => x.id === this.sel.userData.decorId); if (d) { d.x = +this.sel.position.x.toFixed(2); d.z = +this.sel.position.z.toFixed(2); d.rot = +this.sel.rotation.y.toFixed(3); } drag = null; this.controls.enabled = true; this.dom.style.cursor = 'grab'; this._commit(); return; }
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return;
      if (this.mode.mesure) { const h = this._pick(e, [this.groups.ouvrage, this.groups.terrain, this.groups.decor, this.groups.extras]).find(x => !x.object.userData.proxy && x.object.visible); if (h) this._mesureClic(h.point); return; }
      if (this.mode.edit) { const h = this._pick(e, this.groups.decor.children)[0]; if (!h) { this.sel = null; this._selHelper(); } return; }
      if (this.proxies) { const h = this._pick(e, [this.proxies], false)[0]; const bx = h && this.boxes[h.instanceId]; if (this.opts.onSelect) this.opts.onSelect(bx ? (bx.mid || bx.id) : null); }
    });
    this.dom.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? this.retablir() : this.annuler(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); this.retablir(); return; }
      if (e.key === 'Escape') { if (this.mode.mesure) this.mesure(false); else if (this.mode.edit) this.modeDecor(false); return; }
      if (!this.mode.edit || !this.sel) return;
      const d = this.objets.find(x => x.id === this.sel.userData.decorId); if (!d) return;
      const st = e.shiftKey ? 1 : 0.1, cam = this.camera.getWorldDirection(new THREE.Vector3()); cam.y = 0; cam.normalize(); const rt = new THREE.Vector3(-cam.z, 0, cam.x);
      let mv = null; if (e.key === 'ArrowUp') mv = cam.multiplyScalar(st); if (e.key === 'ArrowDown') mv = cam.multiplyScalar(-st); if (e.key === 'ArrowLeft') mv = rt.multiplyScalar(-st); if (e.key === 'ArrowRight') mv = rt.multiplyScalar(st);
      if (mv) { e.preventDefault(); this._snap(); d.x = +(d.x + mv.x).toFixed(2); d.z = +(d.z + mv.z).toFixed(2); this._rebuildObjets(); this._commit(); }
      if (e.key === 'r' || e.key === 'R') this.action(e.shiftKey ? 'tourner-' : 'tourner');
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.action('supprimer'); }
    });
    this.dom.addEventListener('dragover', e => { if ([...(e.dataTransfer.types || [])].includes('text/g3d')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    this.dom.addEventListener('drop', e => { const t = e.dataTransfer.getData('text/g3d'); if (!t) return; e.preventDefault(); const h = this._pick(e, [this.terrain], false)[0]; this.ajouter(t, h ? h.point : null); });
  }
  // ----------------------------------------------------------- RENDU
  _loop() {
    if (!this.running) return; requestAnimationFrame(() => this._loop());
    const now = performance.now(); if (this.anim) this.anim(now); this.controls.update();
    const t = (now - this.t0) / 1000;
    const anime = this.water && this.q !== 'econome' && !this.busy;
    if (anime && (!this._lastW || now - this._lastW > 50)) { this._lastW = now; this.water.material.normalMap.offset.set(t * 0.012, t * 0.008); this.sky.material.uniforms.time.value = t; this.dirty = true; }
    if (this.agrafes) { const d = this.camera.position.distanceTo(this.controls.target); const v = d < 9; if (this.agrafes.visible !== v) { this.agrafes.visible = v; this.dirty = true; } }
    // boussole
    if (this.north) { const cd = this.camera.getWorldDirection(new THREE.Vector3()); cd.y = 0; cd.normalize(); const a = Math.atan2(cd.x * this.north.z - cd.z * this.north.x, cd.x * this.north.x + cd.z * this.north.z); const g = this.uiK('aig'); if (g) g.setAttribute('transform', `rotate(${(-a / RAD).toFixed(1)})`); }
    if (!this.dirty || this.busy || this.dom.offsetParent === null && !this.opts.offscreen) return;
    this.dirty = false; this._render();
  }
  _render() { if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera); }
  infos() { return { qualite: this.q, gpu: (infoGPU() || {}).nom, pierres: this.nbPierres || 0, objets: (this.objets || []).length }; }
  // ----------------------------------------------------------- RENDU PHOTO (accumulation : anticrénelage et ombres douces)
  async photo(opt = {}) {
    const ech = opt.ech || 2, N = opt.n || 48, fond = opt.fond || 'decor';
    let w = Math.round(this.w * ech), h = Math.round(this.h * ech); const mx = Math.min(4096, this.renderer.capabilities.maxTextureSize); if (w > mx || h > mx) { const k = mx / Math.max(w, h); w = Math.round(w * k); h = Math.round(h * k); }
    this.busy = true; const prog = this.uiK('prog'); const show = t => { if (!opt.silencieux) { prog.style.display = 'block'; prog.innerHTML = t; } if (opt.onProgress) opt.onProgress(t); };
    const keep = { pr: this.renderer.getPixelRatio(), sz: this.sun.shadow.mapSize.x, bg: this.scene.background, fog: this.scene.fog, clear: this.renderer.getClearAlpha() };
    const vis = []; const hide = o => { if (o && o.visible) { vis.push(o); o.visible = false; } };
    if (fond !== 'decor') { hide(this.sky); hide(this.groups.decor); hide(this.groups.terrain); this.shadowCatcher.visible = true; this.scene.fog = null; if (this.selBox) hide(this.selBox); }
    if (fond === 'blanc') this.scene.background = new THREE.Color('#ffffff'); if (fond === 'transparent') { this.scene.background = null; this.renderer.setClearColor(0x000000, 0); }
    hide(this.selBox);
    try {
      this.renderer.setPixelRatio(1); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
      const sizeShadow = Math.min(8192, this.renderer.capabilities.maxTextureSize, this.q === 'econome' ? 2048 : 4096); this.sun.shadow.mapSize.set(sizeShadow, sizeShadow); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
      // passes : rendu de la scène (avec occlusion si dispo) dans une cible, puis moyenne
      const rtOpts = { type: THREE.HalfFloatType, samples: 0 };
      let comp = null; if (this.Q.ao || this.q === 'econome') { comp = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 })); comp.renderToScreen = false; comp.addPass(new RenderPass(this.scene, this.camera)); const ao = new GTAOPass(this.scene, this.camera, w, h); ao.blendIntensity = 0.9; ao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.4, thickness: 1.2, samples: 16 }); ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 }); comp.addPass(ao); const bl = new UnrealBloomPass(new THREE.Vector2(w, h), (this.nightF || 0) * 0.6, 0.5, (this.nightF || 0) > 0.3 ? 0.75 : 1.2); bl.enabled = (this.nightF || 0) > 0.05; comp.addPass(bl); comp.addPass(new OutputPass()); comp.setPixelRatio(1); comp.setSize(w, h); }
      const A = new THREE.WebGLRenderTarget(w, h, rtOpts), B = new THREE.WebGLRenderTarget(w, h, rtOpts);
      const acc = new ShaderPass({ uniforms: { tAcc: { value: null }, tCur: { value: null }, k: { value: 1 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'uniform sampler2D tAcc; uniform sampler2D tCur; uniform float k; varying vec2 vUv; void main(){ gl_FragColor = mix(texture2D(tAcc, vUv), texture2D(tCur, vUv), k); }' });
      const copy = new ShaderPass({ uniforms: { t: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = texture2D(t, vUv); }' });
      const cur = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
      const sunPos = this.sun.position.clone(), base = this.sunDir.clone(), r = T.rng(3);
      let src = A, dst = B;
      for (let i = 0; i < N; i++) {
        if (opt.annule && opt.annule()) throw new Error('annulé');
        const jx = r() - 0.5, jy = r() - 0.5; this.camera.setViewOffset(w, h, jx, jy, w, h);
        const a = r() * 6.28, rr = Math.sqrt(r()) * 0.75 * RAD; const t1 = new THREE.Vector3().crossVectors(base, new THREE.Vector3(0, 1, 0)).normalize(), t2 = new THREE.Vector3().crossVectors(base, t1);
        const dd = base.clone().addScaledVector(t1, Math.cos(a) * rr).addScaledVector(t2, Math.sin(a) * rr).normalize(); this.sun.position.copy(this.sun.target.position).addScaledVector(dd, 120);
        let tex; if (comp) { comp.render(); tex = comp.readBuffer.texture; } else { this.renderer.setRenderTarget(cur); this.renderer.render(this.scene, this.camera); tex = cur.texture; }
        acc.uniforms.tAcc.value = src.texture; acc.uniforms.tCur.value = tex; acc.uniforms.k.value = 1 / (i + 1); acc.render(this.renderer, dst, null); [src, dst] = [dst, src];
        if (i % 2 === 1 || i === N - 1) { show(`Rendu photo ${w} × ${h} px<br><b>${Math.round((i + 1) / N * 100)} %</b>`); await new Promise(res => setTimeout(res, 0)); }
      }
      this.camera.clearViewOffset(); this.sun.position.copy(sunPos);
      // sortie : copie vers l'écran (sans correction car déjà sortie de OutputPass) puis lecture
      const tm = this.renderer.toneMapping; if (!comp) { /* rendu direct : la cible contient du linéaire, on applique la sortie */ }
      copy.uniforms.t.value = src.texture; this.renderer.setRenderTarget(null);
      if (!comp) { const op = new OutputPass(); op.renderToScreen = true; op.render(this.renderer, null, src); op.dispose(); } else { copy.renderToScreen = true; copy.render(this.renderer, null, null); }
      const url = this.renderer.domElement.toDataURL(fond === 'transparent' ? 'image/png' : (opt.jpeg ? 'image/jpeg' : 'image/png'), 0.92);
      [A, B, cur].forEach(x => x.dispose()); if (comp) comp.dispose(); acc.dispose(); copy.dispose(); this.renderer.toneMapping = tm;
      return { url, w, h };
    } finally {
      vis.forEach(o => o.visible = true); this.shadowCatcher && (this.shadowCatcher.visible = false); this.scene.background = keep.bg; this.scene.fog = keep.fog; this.renderer.setClearColor(0x000000, keep.clear);
      this.sun.shadow.mapSize.set(keep.sz, keep.sz); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
      this.renderer.setPixelRatio(keep.pr); this.camera.clearViewOffset(); this.resize(); prog.style.display = 'none'; this.busy = false; this.dirty = true;
    }
  }
  async exportGLB() {
    const ex = new GLTFExporter(), root = new THREE.Group(); root.name = (this.ctx.o.nom || 'ouvrage');
    const add = (g, nom) => { const c = new THREE.Group(); c.name = nom; g.children.forEach(x => { if (x.userData.proxy || x.isInstancedMesh && x.count > 60000) return; c.add(x.clone()); }); root.add(c); };
    add(this.groups.ouvrage, 'Gabions'); add(this.groups.extras, 'Fondation et accessoires'); const t = new THREE.Group(); t.name = 'Terrain'; if (this.terrain) t.add(this.terrain.clone()); if (this.water) t.add(this.water.clone()); root.add(t); add(this.groups.decor, 'Décor');
    const res = await ex.parseAsync(root, { binary: true, onlyVisible: true });
    return new Blob([res], { type: 'model/gltf-binary' });
  }
  pleinEcran() { const el = this.dom.closest('[data-g3dhost]') || this.dom; if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen(); }
  presentation(on) { if (!!on === this.controls.autoRotate) return; this.controls.autoRotate = !!on; this.controls.autoRotateSpeed = 0.6; this.dirty = true; if (on) { const tick = () => { if (!this.controls.autoRotate || !this.running) return; this.dirty = true; requestAnimationFrame(tick); }; tick(); } }
  dispose() { this.running = false; this.ro.disconnect(); this.controls.dispose(); if (this.composer) this.composer.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss && this.renderer.forceContextLoss(); this.dom.remove(); }
}

// image fixe pour les PDF
export async function instantane(ctx, opt = {}) {
  const w = opt.w || 1400, h = opt.h || 800, host = document.createElement('div'); host.style.cssText = `position:fixed;left:-${w + 50}px;top:0;width:${w}px;height:${h}px`; document.body.appendChild(host);
  const v = new Viewer({ qualite: opt.qualite, offscreen: true, w, h }); host.appendChild(v.dom); v.resize();
  try { v.charger(ctx, true); if (opt.vue) v.vue(opt.vue, true); await new Promise(r => setTimeout(r, 30)); const r = await v.photo({ ech: 1, n: opt.n || 8, fond: opt.fond || 'decor', silencieux: true, jpeg: true }); return r.url; }
  finally { v.dispose(); host.remove(); }
}
export const CATALOGUE = Object.fromEntries(Object.entries(M.CATALOGUE).map(([k, c]) => [k, { nom: c.nom, items: Object.fromEntries(Object.entries(c.items).map(([i, v]) => [i, v[0]])) }]));
