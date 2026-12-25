// Balade « voyage intergalactique » : de la Terre au Groupe local (« amas local »), en une seule scène.
// Repère : équatorial J2000 de l'application (x, y = pôle nord, z), origine = la Terre, unité : kiloparsec (double précision).
// L'observateur est à la distance C.d d'un point visé ; la scène est ramenée à « base » mètres devant lui (relief dans le casque).
import * as THREE from 'three';
import * as A from 'astronomy-engine';
import { LabelSet } from './labels.js';
import { bodyOrientation } from '../astro.js';

const RAD = Math.PI / 180, FAR = 700;
export const KM = 1 / 3.0856775815e16, AU = 1 / 2.0626480625e8, PC = 1e-3, LY = 1 / 3261.56;
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const dirOf = (ra, de) => new THREE.Vector3(Math.cos(de * RAD) * Math.cos(ra * RAD), Math.sin(de * RAD), -Math.cos(de * RAD) * Math.sin(ra * RAD));
const eq = (v, k = 1) => new THREE.Vector3(v.x * k, v.z * k, -v.y * k);

// nom, ascension droite, déclinaison (°), distance (kpc), rayon montré (kpc), genre : e = vieille et jaunâtre, i = jeune et bleutée, étiquette
// (positions et distances : d'après McConnachie 2012, arrondies)
const DWARFS = [
  ['Naine du Sagittaire', 283.83, -30.55, 26, 1.6, 'e', 0], ['Naine de la Petite Ourse', 227.29, 67.22, 76, 0.5, 'e', 0], ['Naine du Dragon', 260.05, 57.92, 76, 0.4, 'e', 0],
  ['Naine du Sculpteur', 15.04, -33.71, 86, 0.6, 'e', 0], ['Naine du Sextant', 153.26, -1.61, 86, 0.8, 'e', 0], ['Naine de la Carène', 100.4, -50.97, 105, 0.5, 'e', 0],
  ['Naine du Fourneau', 40, -34.45, 147, 1, 'e', 1], ['Naine Lion II', 168.37, 22.15, 233, 0.4, 'e', 0], ['Naine Lion I', 152.12, 12.31, 254, 0.5, 'e', 1],
  ['Naine du Phénix', 27.78, -44.44, 415, 0.5, 'i', 1], ['Naine Lion T', 143.72, 17.05, 417, 0.2, 'i', 0], ['Galaxie de Barnard (NGC 6822)', 296.24, -14.79, 459, 1.2, 'i', 1],
  ['NGC 185 (naine)', 9.74, 48.34, 617, 0.9, 'e', 0], ['NGC 147 (naine)', 8.3, 48.51, 676, 1, 'e', 0], ['M32 (naine)', 10.674, 40.865, 805, 0.5, 'e', 0], ['M110 (naine)', 10.092, 41.685, 824, 2, 'e', 0],
  ['Naine Andromède I', 11.42, 38.04, 745, 0.7, 'e', 0], ['Naine Andromède II', 19.12, 33.42, 652, 1, 'e', 0], ['Naine Andromède III', 8.89, 36.5, 748, 0.5, 'e', 0], ['Naine Andromède VII', 351.63, 50.68, 762, 0.8, 'e', 0],
  ['IC 10 (naine)', 5.07, 59.3, 794, 1, 'i', 1], ['IC 1613 (naine)', 16.2, 2.12, 755, 1.6, 'i', 1], ['LGS 3 (naine)', 15.98, 21.88, 769, 0.4, 'i', 0], ['Naine de la Baleine', 6.55, -11.04, 755, 0.8, 'e', 1],
  ['Naine de Pégase', 352.15, 14.74, 920, 0.8, 'i', 1], ['Naine Lion A', 149.86, 30.75, 798, 0.8, 'i', 1], ['WLM (naine)', 0.49, -15.46, 933, 1.6, 'i', 1], ['Naine du Verseau', 311.72, -12.85, 1072, 0.4, 'i', 1],
  ['Naine du Toucan', 340.46, -64.42, 887, 0.4, 'e', 1], ['Naine irrégulière du Sagittaire', 292.5, -17.68, 1067, 0.5, 'i', 0],
];
const MAIN = {
  MW: { pos: dirOf(266.405, -28.936).multiplyScalar(8.2), n: dirOf(192.859, 27.128) },
  M31: { ra: 10.6847, de: 41.2691, d: 783, inc: 77, pa: 38 }, M33: { ra: 23.4621, de: 30.6602, d: 830, inc: 54, pa: 23 },
  LMC: { ra: 80.894, de: -69.756, d: 50, inc: 32, pa: 130 }, SMC: { ra: 13.187, de: -72.829, d: 62, inc: 60, pa: 45 },
};
for (const k in MAIN) {
  const g = MAIN[k]; if (g.pos) continue;
  const r = dirOf(g.ra, g.de), E = new THREE.Vector3(0, 1, 0).cross(r).normalize(), N = r.clone().cross(E), p = g.pa * RAD, i = g.inc * RAD;
  // grand axe à l'angle de position ; le bord nord-ouest est le plus proche de nous (vrai pour Andromède)
  const a = N.clone().multiplyScalar(Math.cos(p)).addScaledVector(E, Math.sin(p)), b = N.clone().multiplyScalar(Math.sin(p)).addScaledVector(E, -Math.cos(p));
  g.pos = r.clone().multiplyScalar(g.d); g.n = a.cross(b.multiplyScalar(Math.cos(i)).addScaledVector(r, -Math.sin(i))).normalize();
}

function rng(seed) { let s = seed; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// nuage de points d'une galaxie, dans son plan (x, z), en kpc : bulbe, barre, disque, bras spiraux, régions roses
function galaxyCloud(o) {
  const R = rng(o.seed), G = () => Math.sqrt(-2 * Math.log(R() + 1e-12)) * Math.cos(6.2831853 * R()), n = o.n;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), siz = new Float32Array(n), tp = Math.tan(o.pitch * RAD);
  for (let i = 0; i < n; i++) {
    let x, y, z, c, s = 0.3 + 0.35 * R(), q = R(), L = 1;
    if (q < o.bulge) {
      const w = R() < 0.45; x = G() * (w ? o.rb * 0.5 : o.rb * o.bar); z = G() * o.rb * (w ? 0.5 : 0.42); y = G() * o.rb * 0.36;
      const a = o.barA || 0, x2 = x * Math.cos(a) - z * Math.sin(a); z = x * Math.sin(a) + z * Math.cos(a); x = x2; c = [1, 0.8, 0.55]; L = 0.55;
    } else {
      let r; do r = -o.rd * Math.log(R() * R() + 1e-9) * 0.8; while (r > o.rmax || r < o.rb * 0.5);
      let th;
      if (q < o.bulge + o.arms) {
        const k = Math.floor(R() * o.na), wd = (0.32 + 0.02 * r) * (o.loose || 1);
        th = Math.log(Math.max(r, 0.3) / o.r0) / tp + (k * 6.2831853) / o.na + (G() * wd * (R() < 0.6 ? 0.45 : 1)) / Math.max(1, r * 0.22); const b = R();
        c = b < 0.05 ? [1, 0.36, 0.5] : b < 0.62 ? [0.55, 0.7, 1] : [0.85, 0.88, 1];
        if (b < 0.05) { s = 0.16 + 0.12 * R(); L = 2.2; } else if (b > 0.9) { s = 0.1; L = 2.5; } else L = 1.05;
        if (k % 2 && o.na === 4) L *= 0.75;
      } else { th = R() * 6.2831853; c = [0.95, 0.82, 0.68]; s += 0.2; L = 0.55; }
      if (o.ring && R() < 0.22) r = o.ring + G() * 0.7;
      x = r * Math.cos(th); z = r * Math.sin(th); y = G() * o.h * (1 + r * 0.02);
      L *= Math.min(1, (o.rmax - r) / (o.rmax * 0.25) + 0.15);
    }
    pos.set([x, y, z], i * 3); col.set(c.map((v) => v * L), i * 3); siz[i] = s * (o.sz || 1);
  }
  return { pos, col, siz };
}
function blob(seed, n, r, kind) {
  const R = rng(seed), G = () => Math.sqrt(-2 * Math.log(R() + 1e-12)) * Math.cos(6.2831853 * R()), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), siz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const bar = kind === 'lmc' && R() < 0.4, k = r * 0.45;
    pos.set([G() * k * (bar ? 0.9 : 1), G() * k * (kind ? 0.25 : 0.7), G() * k * (bar ? 0.2 : 0.8)], i * 3);
    const p = R(); col.set(kind ? (p < 0.06 ? [2, 0.7, 1] : p < 0.6 ? [0.6, 0.74, 1] : [0.95, 0.9, 0.85]) : [1, 0.85, 0.65], i * 3); siz[i] = r * (0.07 + 0.07 * R());
  }
  return { pos, col, siz };
}

// galaxie naine, assez détaillée pour qu'on s'en approche : boule d'étoiles vieilles et jaunes, ou nuage irrégulier, bleu, avec des pouponnières roses
function dwarf(seed, n, r, irr) {
  const R = rng(seed), G = () => Math.sqrt(-2 * Math.log(R() + 1e-12)) * Math.cos(6.2831853 * R()), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), siz = new Float32Array(n), k = r * 0.42;
  const knots = Array.from({ length: 9 }, () => [G() * k * 0.9, G() * k * 0.25, G() * k * 0.6, r * (0.03 + 0.06 * R())]);
  for (let i = 0; i < n; i++) {
    const q = R(), fine = R() < 0.7; let c, s = fine ? 0.006 + 0.012 * R() : 0.05 + 0.06 * R(), L = fine ? 5 : 0.7, p;
    if (irr && q < 0.3) {
      const K = knots[Math.floor(R() * 9)], pink = R() < 0.4; p = [K[0] + G() * K[3], K[1] + G() * K[3], K[2] + G() * K[3]];
      c = pink ? [1, 0.36, 0.52] : [0.6, 0.76, 1]; if (pink) { s = 0.03 + 0.03 * R(); L = 1.2; }
    } else {
      const bar = irr && q < 0.55; p = [G() * k * (bar ? 1.1 : 1), G() * k * (irr ? 0.3 : 0.75), G() * k * (bar ? 0.25 : 0.8)];
      const w = R(); c = irr ? (w < 0.5 ? [0.7, 0.8, 1] : [1, 0.88, 0.7]) : w < 0.25 ? [1, 0.68, 0.42] : [1, 0.87, 0.68];
    }
    pos.set(p, i * 3); col.set(c.map((v) => v * L), i * 3); siz[i] = s * r;
  }
  return { pos, col, siz };
}

const CLAMP = `vec4 place(vec3 p, mat3 m, vec3 o) { vec3 w = m * p + o; float l = length(w); if (l > ${FAR}.0) w *= ${FAR}.0 / l; return vec4(w, l); }`;
const GLOW = 'varying vec3 vC; uniform float uFade; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard; gl_FragColor = vec4(vC * (exp(-r * 3.5) - 0.03) * uFade, 1.0); }';
const ADD = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending };

export class LocalGroup {
  constructor(app) {
    this.hole = true; this.cosmos = true; this.fade = 0; this.az = 0; this.up = 0; this.from = this.goal = null; this.gt = 0; this.dur = 1;
    this.scene = new THREE.Scene(); this.clouds = [];
    this.fr = {
      ecl: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 23.4393 * RAD), // axe vertical = pôle de l'écliptique
      gal: new THREE.Quaternion(),
    };
    { const y = MAIN.MW.n.clone(), x = MAIN.M31.pos.clone().addScaledVector(y, -MAIN.M31.pos.dot(y)).normalize(), z = x.clone().cross(y); this.fr.gal.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }
    this.cam = { d: 25000 * KM, el: 10, az: 0, at: [0, 0, 0], f: 'ecl' };

    // --- lointaines galaxies du fond (inventées) ---
    {
      const R = rng(5), n = 1500, p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const u = 2 * R() - 1, a = 6.2831853 * R(), k = Math.sqrt(1 - u * u), b = 0.1 + 0.55 * R() ** 5, w = R();
        p.set([650 * k * Math.cos(a), 650 * u, 650 * k * Math.sin(a)], i * 3); c.set([b, b * (0.82 + 0.1 * w), b * (0.65 + 0.4 * w)], i * 3); s[i] = 1.6 + 2.4 * R() ** 4;
      }
      this.back = this.pts({ pos: p, col: c, siz: s }, 'attribute float aS; attribute vec3 aCol; varying vec3 vC; uniform float uPx; uniform mat3 uM; void main() { vC = aCol; gl_Position = projectionMatrix * viewMatrix * vec4(uM * position + cameraPosition, 1.0); gl_PointSize = aS * uPx; }', GLOW, 0);
    }
    // --- galaxies ---
    const cloud = (name, data, pos, n, a, ref) => {
      const m = this.pts(data, `attribute float aS; attribute vec3 aCol; varying vec3 vC; uniform mat3 uM; uniform vec3 uO; uniform float uS, uK, uPx, uA, uMin; ${CLAMP}
        void main() {
          vec4 w = place(position, uM, uO); gl_Position = projectionMatrix * viewMatrix * vec4(w.xyz, 1.0);
          float p = 2.6 * aS * uS / max(w.w, 1e-9) * uK, q = clamp(p, uMin, 15.0 * uPx); float f = min(1.0, p / uMin);
          vC = aCol * uA * f * f * smoothstep(0.25, 0.7, w.w); gl_PointSize = q;
        }`, GLOW, 1);
      const y = n.clone().normalize(), t = Math.abs(y.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), x = ref ? ref.clone().addScaledVector(y, -ref.dot(y)).normalize() : t.cross(y).normalize();
      const c = { name, m, pos, B: new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))), ny: y, n: data.siz.length, a, r: ref ? 0.45 : 0.3 };
      this.clouds.push(c); return c;
    };
    const sun = MAIN.MW.pos.clone().negate(); // x du disque : du centre vers le Soleil
    cloud('MW', galaxyCloud({ seed: 11, n: 30000, bulge: 0.1, rb: 1.7, bar: 1.35, barA: 0.47, arms: 0.55, na: 4, pitch: 12.5, r0: 4.6, rd: 3.1, rmax: 16, h: 0.16 }), MAIN.MW.pos, MAIN.MW.n, 0.034, sun);
    cloud('M31', galaxyCloud({ seed: 23, n: 20000, bulge: 0.12, rb: 2.3, bar: 0.9, arms: 0.48, na: 2, pitch: 8, r0: 5, rd: 5.2, rmax: 23, h: 0.2, ring: 10.5, sz: 1.35 }), MAIN.M31.pos, MAIN.M31.n, 0.036);
    cloud('M33', galaxyCloud({ seed: 37, n: 9000, bulge: 0.05, rb: 0.5, bar: 1, arms: 0.68, na: 2, pitch: 27, r0: 1, rd: 1.9, rmax: 9, h: 0.15, loose: 1.6, sz: 0.8 }), MAIN.M33.pos, MAIN.M33.n, 0.045);
    cloud('LMC', blob(41, 2600, 4.6, 'lmc'), MAIN.LMC.pos, MAIN.LMC.n, 0.05); cloud('SMC', blob(43, 1300, 2.6, 'smc'), MAIN.SMC.pos, MAIN.SMC.n, 0.05);
    DWARFS.forEach((g, i) => cloud(g[0], dwarf(100 + i, 2600, g[4], g[5] === 'i'), dirOf(g[1], g[2]).multiplyScalar(g[3]), new THREE.Vector3(Math.sin(i * 2.4), Math.cos(i * 1.7), 0.4), 0.08));

    // --- vraies étoiles autour du Soleil (catalogue de l'application), à leur distance ---
    {
      const S = app.stars, P = [], C = [], M = [], src = S.geometry.attributes.aColor.array;
      for (let i = 0; i < S.count; i++) { const D = S.dist0[i]; if (!(D > 0) || D > 3000) continue; P.push(S.dirs0[i * 3] * D, S.dirs0[i * 3 + 1] * D, S.dirs0[i * 3 + 2] * D); C.push(src[i * 3], src[i * 3 + 1], src[i * 3 + 2]); M.push(S.mags0[i] - 5 * Math.log10(D / 10)); }
      this.stars = this.pts({ pos: new Float32Array(P), col: new Float32Array(C), siz: new Float32Array(M) }, `attribute float aS; attribute vec3 aCol; varying vec3 vC; uniform mat3 uM; uniform vec3 uO; uniform float uS, uPx; ${CLAMP}
        void main() {
          vec4 w = place(position, uM, uO); float d = 6.8 - (aS + 5.0 * log(max(w.w / uS, 1e-4) / 10.0) / 2.302585);
          if (d <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          gl_Position = projectionMatrix * viewMatrix * vec4(w.xyz, 1.0); gl_PointSize = min(2.2 + 0.9 * d, 13.0) * uPx; vC = aCol * clamp(d / 2.5, 0.0, 1.4) * smoothstep(0.1, 0.4, w.w);
        }`, GLOW, 2);
      const star = (hip) => { const i = S.hipIndex.get(hip), D = i === undefined ? 0 : S.dist0[i]; return D > 0 ? new THREE.Vector3().fromArray(S.dirs0, i * 3).multiplyScalar(D * PC) : null; };
      this.near = [['Alpha du Centaure', 71683], ['Sirius', 32349], ['Véga', 91262], ['Arcturus', 69673], ['Aldébaran', 21421]].map(([t, h]) => [t, star(h)]).filter((x) => x[1]);
    }

    // --- système solaire : orbites à l'instant de la balade ---
    const now = new Date(app.simTime), helio = (b, t) => A.HelioVector(b, t), e0 = helio('Earth', now), at = (v) => eq({ x: v.x - e0.x, y: v.y - e0.y, z: v.z - e0.z }, AU);
    this.sun = eq(e0, -AU); this.moon = eq(A.GeoMoon(now), AU);
    this.planets = [['Mercure', 'Mercury', 88, 0xb9a48c], ['Vénus', 'Venus', 224.7, 0xffe2a8], ['', 'Earth', 365.25, 0x7db4ff], ['Mars', 'Mars', 687, 0xff9468], ['Jupiter', 'Jupiter', 4332.6, 0xffd2a0], ['Saturne', 'Saturn', 10759, 0xf2dc9a], ['Uranus', 'Uranus', 30687, 0xa8ecf0], ['Neptune', 'Neptune', 60190, 0x7f9dff]].map(([t, b, P, c]) => {
      const N = 128, p = new Float32Array((N + 1) * 3), col = new THREE.Color(c); // orbite relative au Soleil, en UA (l'arrivée est raccordée au départ)
      const v0 = helio(b, now), v1 = helio(b, new Date(+now - P * 864e5));
      for (let i = 0; i <= N; i++) { const v = helio(b, new Date(+now - (P * 864e5 * i) / N)), u = i / N; p.set([v.x + (v0.x - v1.x) * u, v.z + (v0.z - v1.z) * u, -(v.y + (v0.y - v1.y) * u)], i * 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      const line = new THREE.Line(g, new THREE.ShaderMaterial({ ...ADD, uniforms: { uM: { value: new THREE.Matrix3() }, uO: { value: new THREE.Vector3() }, uC: { value: col }, uA: { value: 1 } },
        vertexShader: `uniform mat3 uM; uniform vec3 uO; ${CLAMP} void main() { gl_Position = projectionMatrix * viewMatrix * vec4(place(position, uM, uO).xyz, 1.0); }`, fragmentShader: 'uniform vec3 uC; uniform float uA; void main() { gl_FragColor = vec4(uC * uA, 1.0); }' }));
      line.frustumCulled = false; line.renderOrder = 3; this.scene.add(line);
      return { t, p: at(v0), col, line };
    });

    // --- repères : astres et galaxies vus comme des points ---
    this.marks = [
      { t: 'Soleil', p: this.sun, c: 0xffe9b0, lo: 1.2e6 * KM, hi: 90, s: 13, lc: '#ffe6a0', big: 2 }, { t: 'Lune', p: this.moon, c: 0xd8d8d8, lo: 0, hi: 6e6 * KM, s: 7 }, { t: 'Terre', p: new THREE.Vector3(), c: 0x7db4ff, lo: 4e5 * KM, hi: 12 * AU, s: 8 },
      ...this.planets.filter((q) => q.t).map((q) => ({ t: q.t, p: q.p, c: q.col.getHex(), lo: q.t === 'Uranus' || q.t === 'Neptune' || q.t === 'Saturne' || q.t === 'Jupiter' ? 3 * AU : 3e6 * KM, hi: q.t.length < 5 || q.t === 'Vénus' || q.t === 'Mercure' ? 9 * AU : 400 * AU, s: 8 })),
      ...this.near.map(([t, p]) => ({ t, p, c: 0, lo: 0.6 * PC, hi: 90 * PC, s: 0 })),
      { t: 'Voie lactée', p: MAIN.MW.pos, c: 0, lo: 20, hi: 1e9, s: 0, lc: '#ffd98a', big: 1, r: 15 }, { t: "Galaxie d'Andromède", p: MAIN.M31.pos, c: 0xffe0b8, lo: 30, hi: 1e9, s: 5, lc: '#ffd98a', big: 1, r: 21 },
      { t: 'Galaxie du Triangle', p: MAIN.M33.pos, c: 0xc8d8ff, lo: 20, hi: 1e9, s: 5, lc: '#ffd98a', big: 1, r: 8 }, { t: 'Grand Nuage de Magellan', p: MAIN.LMC.pos, c: 0xc8d8ff, lo: 70, hi: 420, s: 5, r: 3.5 }, { t: 'Petit Nuage de Magellan', p: MAIN.SMC.pos, c: 0xc8d8ff, lo: 70, hi: 420, s: 5, r: 2 },
      ...DWARFS.map((g) => ({ t: g[0], p: dirOf(g[1], g[2]).multiplyScalar(g[3]), c: g[5] === 'i' ? 0xa8c4ff : 0xffd9a8, g: 1, r0: g[4], lo: g[3] < 30 ? 1e9 : g[3] < 300 ? 80 : 50, hi: g[3] < 300 ? (g[6] ? 1e9 : 330) : 1e9, s: 5, quiet: !g[6], dw: 1 })),
    ];
    const n = this.marks.length, mc = new Float32Array(n * 3); this.marks.forEach((k, i) => new THREE.Color(k.c).toArray(mc, i * 3));
    this.dots = this.pts({ pos: new Float32Array(n * 3), col: mc, siz: new Float32Array(n) }, 'attribute float aS; attribute vec3 aCol; varying vec3 vC; uniform float uPx; void main() { vC = aCol; gl_Position = aS > 0.0 ? projectionMatrix * viewMatrix * vec4(position, 1.0) : vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = aS * uPx; }',
      'varying vec3 vC; uniform float uFade; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard; gl_FragColor = vec4((vC * exp(-r * 4.0) * 0.8 * (1.0 - r) + vC * exp(-r * 20.0)) * uFade, 1.0); }', 4);
    this.labels = new LabelSet(this.marks.map((k) => ({ text: k.t, color: k.lc || (k.dw ? '#a9bbe6' : '#cfe0ff'), pos: new THREE.Vector3(0, 0, -1), offset: [9, 0], size: k.dw ? 0.85 : k.big === 1 ? 1.15 : 1 })), { renderOrder: 6 });

    // --- la Terre ---
    const tex = new THREE.TextureLoader().load(app.base + 'tex/earth.jpg'); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    // (transparent : true, pour être dessinée après les étoiles et les cacher — les objets opaques passent toujours en premier)
    this.earth = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false,
      uniforms: { map: { value: tex }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uFade: { value: 1 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vN, vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform sampler2D map; uniform vec3 uSun; uniform float uFade; varying vec2 vUv; varying vec3 vN, vW;
        void main() {
          vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float l = dot(n, uSun), d = smoothstep(-0.08, 0.35, l) * (0.35 + 0.75 * max(l, 0.0)), r = pow(1.0 - max(dot(n, v), 0.0), 2.5);
          vec3 c = texture2D(map, vUv).rgb * (d * 1.25 + 0.012) + vec3(0.25, 0.5, 1.0) * r * smoothstep(-0.15, 0.4, l) * 0.8; gl_FragColor = vec4(c * uFade, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    this.earthQ = bodyOrientation('Earth', A.MakeTime(now)); this.earth.matrixAutoUpdate = false; this.earth.frustumCulled = false; this.earth.renderOrder = 5;
    this.scene.add(this.earth, this.labels.mesh);
    // départ et arrivée : côté éclairé de la Terre, le Soleil un peu sur le côté
    const s = this.sun.clone().normalize().applyQuaternion(this.fr.ecl.clone().invert()); this.sunAz = Math.atan2(s.x, s.z) / RAD;
    // milieu de la Voie lactée et d'Andromède
    this.places = { terre: [0, 0, 0], soleil: this.sun.toArray(), vl: MAIN.MW.pos.toArray(), m31: MAIN.M31.pos.toArray(), m33: MAIN.M33.pos.toArray(), barnard: dirOf(296.24, -14.79).multiplyScalar(459).toArray(), groupe: MAIN.M31.pos.clone().multiplyScalar(0.5).toArray() };
  }

  pts(data, vs, fs, order) {
    const g = new THREE.BufferGeometry(), u = { uM: { value: new THREE.Matrix3() }, uO: { value: new THREE.Vector3() }, uS: { value: 1 }, uK: { value: 1 }, uPx: { value: 1 }, uA: { value: 1 }, uMin: { value: 1.5 }, uFade: { value: 1 } };
    g.setAttribute('position', new THREE.BufferAttribute(data.pos, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(data.col, 3)); g.setAttribute('aS', new THREE.BufferAttribute(data.siz, 1));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ ...ADD, uniforms: u, vertexShader: vs, fragmentShader: fs }));
    m.frustumCulled = false; m.renderOrder = order; this.scene.add(m); return m;
  }

  // comme un vaisseau (sky/ship.js) ; le ciel ordinaire n'est pas dessiné pendant cette scène
  at() { return { observerEqj: { x: 1, y: 0, z: 0 }, toWorld: (v) => new THREE.Vector3(v.x, v.z, -v.y) }; }
  // on « attrape » la scène : elle suit le doigt ; le trajet attend pendant ce temps
  turn(az, up) { const e = this.cam.el * RAD; this.az += az; this.up = Math.max(-1.5, Math.min(1.5, e + this.up + up)) - e; this.touchT = performance.now(); }

  // étape { at, d, el, az, f } : lieu visé, distance (kpc), hauteur et azimut (degrés), repère ; dur en secondes
  go(goal, dur, cut) {
    const fix = (c) => ({ d: c.d, el: c.el, az: c.sun ? this.sunAz + c.az : c.az, at: Array.isArray(c.at) ? c.at : this.places[c.at], f: c.f || 'gal', q: c.q });
    // (point de vue tourné au doigt : on repart de là)
    this.cam.az += this.az / RAD; this.cam.el += this.up / RAD; this.az = this.up = 0; this.visit = null;
    this.from = cut ? fix(cut) : { ...this.cam, at: [...this.cam.at], q: this.cam.q.clone() }; if (!this.from.q) this.from.q = this.fr[this.from.f].clone();
    const g = this.goal = fix(goal); g.q = this.fr[g.f].clone();
    // galaxie vue de face, un peu inclinée (tilt, en degrés)
    if (goal.face) {
      const v = MAIN[goal.face].n.clone().applyQuaternion(g.q.clone().invert()); if (v.y < 0) v.negate();
      g.el = Math.max(4, Math.asin(v.y) / RAD - goal.tilt); g.az = Math.atan2(v.x, v.z) / RAD;
    }
    // (azimut libre : on prend le chemin le plus court)
    if (goal.near) g.az = this.from.az + ((((g.az - this.from.az) % 360) + 540) % 360) - 180;
    this.gt = 0; this.dur = dur; this.fadeTo = 1; this.move(0);
  }

  // galaxie touchée à l'écran (point ou nom) ; cam : caméra du dernier dessin, x, y en pixels
  pick(cam, x, y) {
    const v = new THREE.Vector3(), a = this.dots.geometry.attributes.position.array; let best = null, bd = 1e9;
    this.marks.forEach((m, i) => {
      if (m.lo < 20 || this.labels.visible[i] < 0.5 && !(m.g && this.cam.d > 80 && this.dots.geometry.attributes.aS.array[i] > 0)) return;
      v.fromArray(a, i * 3).project(cam); if (v.z > 1) return;
      const X = (v.x + 1) / 2 * window.innerWidth, Y = (1 - v.y) / 2 * window.innerHeight, W = this.labels.visible[i] > 0.5 ? m.t.length * 8 + 12 : 0, dx = x < X ? X - x : Math.max(0, x - X - W), d = Math.hypot(dx, (y - Y) * 1.3) + Math.abs(x - X) * 0.02;
      if (d < 26 && d < bd) { bd = d; best = m; }
    });
    return best;
  }
  // s'approcher d'une galaxie
  approach(m, far = 1) {
    const s = { 'Voie lactée': 40, "Galaxie d'Andromède": 66, 'Galaxie du Triangle': 25, 'Grand Nuage de Magellan': 13, 'Petit Nuage de Magellan': 8 }[m.t] || m.r0 * 3.6;
    this.go({ at: m.p.toArray(), d: s * far, el: 28, az: this.cam.az + this.az / RAD + 25 }, 8); this.visit = m;
  }

  move(t) {
    const C = this.cam, f = this.from, g = this.goal, k = smooth(t), D = Math.hypot(g.at[0] - f.at[0], g.at[1] - f.at[1], g.at[2] - f.at[2]), big = f.d > g.d * 3 || g.d > f.d * 3;
    C.d = Math.exp(Math.log(f.d) + (Math.log(g.d) - Math.log(f.d)) * k);
    // changement d'échelle : le point visé glisse à proportion de la distance ; sinon on prend du recul en chemin
    if (!big) C.d += 0.75 * D * Math.sin(Math.PI * k) ** 2;
    const u = k >= 1 ? 0 : k <= 0 ? 1 : big ? (C.d - g.d) / (f.d - g.d) : 1 - k; // 1 = départ, 0 = arrivée
    C.at = g.at.map((v, i) => (u === 1 ? f.at[i] : v + (f.at[i] - v) * u));
    C.el = f.el + (g.el - f.el) * k; C.az = f.az + (g.az - f.az) * k; C.q = f.q.clone().slerp(g.q, k); C.f = g.f;
  }

  update(dt, simMs, { vw, vh, px, fovRad, base, paused }) {
    const C = this.cam;
    if (this.goal && !paused && this.gt < this.dur && performance.now() - (this.touchT || -1e9) > 500) { this.gt = Math.min(this.dur, this.gt + dt); this.move(this.gt / this.dur); }
    this.fade += ((this.fadeTo ?? 1) - this.fade) * (1 - Math.exp(-dt * 1.4));
    const el = Math.max(-1.5, Math.min(1.5, C.el * RAD + this.up)), az = C.az * RAD + this.az, S = base / C.d;
    const R4 = new THREE.Matrix4().makeRotationX(el).multiply(new THREE.Matrix4().makeRotationY(-az)).multiply(new THREE.Matrix4().makeRotationFromQuaternion((C.q || this.fr.gal).clone().invert()));
    const e = R4.elements, R = new THREE.Matrix3().setFromMatrix4(R4), at = C.at, K = vh / (2 * Math.tan(fovRad / 2)); // pixels par unité d'angle
    const w = new THREE.Vector3();
    const world = (p) => { // position (kpc) -> monde ; renvoie la distance apparente (m), ramenée à FAR pour le dessin
      const x = p.x - at[0], y = p.y - at[1], z = p.z - at[2];
      w.set((e[0] * x + e[4] * y + e[8] * z) * S, (e[1] * x + e[5] * y + e[9] * z) * S, (e[2] * x + e[6] * y + e[10] * z) * S - base);
      const L = w.length(); this.raw = L; if (L > FAR) w.multiplyScalar(FAR / L);
      return L;
    };
    const off = (p, o) => { const x = p.x - at[0], y = p.y - at[1], z = p.z - at[2]; o.set((e[0] * x + e[4] * y + e[8] * z) * S, (e[1] * x + e[5] * y + e[9] * z) * S, (e[2] * x + e[6] * y + e[10] * z) * S - base); };

    // galaxies : agrandies 2,5 fois à l'échelle du Groupe local (sinon, de simples points)
    const Z = this.info && this.info.d > 15 ? Math.max(C.d, this.info.d) : C.d; // loin de la Terre, même tout près d'une petite galaxie
    const G = 1 + 1.5 * smooth(Math.log(C.d / 130) / Math.log(6)); this.G = G;
    for (const c of this.clouds) {
      const U = c.m.material.uniforms, sc = S * G; off(c.pos, U.uO.value);
      const L = Math.max(0.05, U.uO.value.length()); U.uM.value.copy(R).multiply(c.B).multiplyScalar(sc); U.uS.value = sc; U.uK.value = K; U.uPx.value = px; U.uFade.value = this.fade;
      const min = U.uMin.value = 1.5 * px, p = 2.6 * c.r * sc / L * K, f = Math.min(1, (p / min) ** 2), n = Math.min(c.n, Math.max(60, Math.ceil(c.n * Math.max(f, 0.01))));
      // de loin, moins de points mais plus lumineux : même éclat total. De l'intérieur (près du Soleil), voile plus discret
      c.m.geometry.setDrawRange(0, n); // vue par la tranche, une galaxie empile ses étoiles : on l'assombrit pour garder ses détails
      const tilt = c.name.length < 4 && c.name !== 'MW' || (c.name === 'MW' && Z > 20) ? 0.12 + 0.88 * Math.abs(c.ny.clone().applyMatrix3(R).dot(U.uO.value) / L) : 1;
      U.uA.value = c.a * (c.n / n) * tilt * (c.name === 'MW' ? 0.6 + 0.4 * smooth(Math.log(Z / 0.5) / Math.log(40)) : 1);
    }
    { const U = this.stars.material.uniforms; off({ x: 0, y: 0, z: 0 }, U.uO.value); U.uM.value.copy(R).multiplyScalar(S * PC); U.uS.value = S * PC; U.uPx.value = px; U.uFade.value = this.fade; this.stars.visible = C.d < 6; }
    { const U = this.back.material.uniforms; U.uM.value.copy(R); U.uPx.value = px; U.uFade.value = this.fade * smooth(Math.log(Z / 8) / Math.log(12)); this.back.visible = Z > 8; }
    const ss = smooth(Math.log(C.d / (4e5 * KM)) / Math.log(40)) * (1 - smooth(Math.log(C.d / (150 * AU)) / Math.log(20)));
    for (const q of this.planets) { q.line.visible = ss > 0.01; if (!q.line.visible) continue; const U = q.line.material.uniforms; off(this.sun, U.uO.value); U.uM.value.copy(R).multiplyScalar(S * AU); U.uA.value = 0.42 * ss * this.fade; }

    // points et noms ; un nom qui en toucherait un autre, plus important, est masqué
    const P = this.dots.geometry.attributes, order = this.order || (this.order = this.marks.map((_, i) => i).sort((a, b) => (this.marks[b].big || 0) - (this.marks[a].big || 0))), used = [];
    this.dots.material.uniforms.uPx.value = px; this.dots.material.uniforms.uFade.value = this.fade;
    const lead = MAIN.MW.pos, eD = world({ x: 0, y: 0, z: 0 }), eR = Math.min(6371 * KM * S, eD * 0.999), eW = w.clone().normalize();
    for (const i of order) {
      const m = this.marks[i];
      let p = m.p; if (m.t === 'Soleil' && G > 1) p = lead.clone().addScaledVector(lead, -G); // (dans la Voie lactée agrandie)
      const L = world(p); w.toArray(P.position.array, i * 3);
      const here = m === this.visit, ok = here || (C.d > m.lo && C.d < m.hi) || (m.big === 1 && Z > 30), near = Math.min(1, Math.max(0, (L - 0.3) / 0.4)), wide = m.s > 0 && ok;
      const inG = m.lo >= 20; // galaxie : le point s'efface quand on la voit en détail
      P.aS.array[i] = wide && !(here && C.d < m.r0 * 12) ? m.s * near * (inG ? Math.min(1, L / (base * 0.35)) : 1) : 0;
      if (here && m.g) w.y -= m.r0 * 0.9 * S;
      if (m.r) w.y -= m.r * 0.75 * S * G * (w.z < 0 ? Math.min(1, FAR / L) : 0); // (nom d'une galaxie : sous son disque)
      let show = ok && near > 0.4 && w.z < -0.05 && !(m.quiet && C.d > 260 && L > base * 0.5);
      if (show && eR > 0 && L > eD && w.x * eW.x + w.y * eW.y + w.z * eW.z > w.length() * Math.sqrt(eD * eD - eR * eR)) show = false; // derrière la Terre
      if (show) {
        const x = (w.x / -w.z) * K / px, y = (w.y / -w.z) * K / px, W = m.t.length * 8.5 + 14;
        if (used.some((u) => x < u[0] + u[2] && u[0] < x + W && Math.abs(y - u[1]) < 17)) show = false; else used.push([x, y, W]);
      }
      const v = this.labels.visible[i], to = show ? 1 : 0; this.labels.setPosRaw(i, w); this.labels.visible[i] = Math.max(0, Math.min(1, v + Math.sign(to - v) * dt * 3));
    }
    P.position.needsUpdate = P.aS.needsUpdate = true; this.labels.geometry.attributes.aPos.needsUpdate = this.labels.geometry.attributes.aVis.needsUpdate = true; this.labels.mesh.visible = this.fade > 0.6;

    const rE = 6371 * KM * S; this.earth.visible = rE * K / base > 0.4;
    if (this.earth.visible) {
      world({ x: 0, y: 0, z: 0 }); this.earth.matrix.copy(R4).multiply(this.earthQ).scale(new THREE.Vector3(rE, rE, rE)).setPosition(w); this.earth.matrixWorldNeedsUpdate = true;
      const U = this.earth.material.uniforms; U.uSun.value.copy(this.sun).normalize().applyMatrix3(R); U.uFade.value = this.fade;
    }

    // distance de la Terre, pour le panneau
    const o = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)], q = new THREE.Vector3(...o).applyQuaternion(C.q || this.fr.gal).multiplyScalar(C.d);
    const D = Math.hypot(at[0] + q.x, at[1] + q.y, at[2] + q.z), n = (x, k = 0) => x.toLocaleString('fr-FR', { maximumFractionDigits: k }), r2 = (x) => +x.toPrecision(2), al = D / LY;
    this.info = { d: D, txt: 'Terre à ' + (al > 1e6 ? `${n(r2(al / 1e6), 1)} million${al >= 2e6 ? 's' : ''} d'années-lumière` : al > 1 ? `${n(r2(al), 1)} années-lumière` : D > 0.5 * AU ? `${n(r2(D / AU), 1)} fois la distance du Soleil` : `${n(r2(D / KM))} km`) + (G > 1.05 ? ` · galaxies grossies ×${n(G, 1)}` : '') };
  }

  dispose() {
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    this.labels.uniforms.map.value.dispose(); this.earth.material.uniforms.map.value.dispose();
  }
}
