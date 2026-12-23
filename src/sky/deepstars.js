// Étoiles faibles (magnitude 7,5 à 10,5, 575 000) : le ciel est découpé en 320 tuiles (tools/build-deepstars.py),
// chargées et dessinées seulement quand on zoome au-delà de 100 %, là où l'on regarde.
import * as THREE from 'three';
import { bvToRgb, makeStarMaterial } from './common.js';
import { SKY_R } from './stars.js';

const RAD = 0.125;        // rayon d'une tuile (radians)
const KEEP = 60, MAX = 40; // tuiles gardées en mémoire ; tuiles affichées à la fois
export const DEEP_MAG = 10.5;

export class DeepStars {
  constructor(base, stars, binaries) {
    this.base = base + 'data/deep/'; this.stars = stars;
    this.avoid = binaries ? binaries.list.map((s) => s.ia) : [];
    this.group = new THREE.Group(); this.group.visible = false;
    this.tiles = new Map(); this.pending = 0; this.shown = [];
    const m = this.material = makeStarMaterial();
    m.uniforms.uExtra = { value: 0 }; m.uniforms.uFade = { value: 0 };
    // au télescope on voit plus faible : entre 7,5 et la limite, les éclats sont resserrés (continuité à 7,5)
    m.vertexShader = m.vertexShader.replace('uniform float uMagCap;', 'uniform float uMagCap; uniform float uExtra; uniform float uFade;')
      .replace('float delta = lim - m;', 'if (lim > 7.5) m = 7.5 + (m - 7.5) * (lim - 7.5) / (lim + uExtra - 7.5);\n        float delta = lim - m;')
      .replace('if (vAlpha <= 0.0)', 'vAlpha *= uFade;\n        if (vAlpha <= 0.0)');
  }
  async index() {
    this.idx = 'wait';
    try { const r = await fetch(this.base + 'index.bin'); if (!r.ok) throw 0; this.idx = new Float32Array(await r.arrayBuffer()); } catch (e) { this.idx = null; this.retry = performance.now() + 15000; }
  }
  async load(z) {
    const t = { z, state: 'wait', used: performance.now() }; this.tiles.set(z, t); this.pending++;
    try {
      const r = await fetch(`${this.base}${z}.bin`); if (!r.ok) throw 0;
      this.build(t, await r.arrayBuffer());
    } catch (e) { t.state = 'error'; t.retry = performance.now() + 15000; }
    this.pending--;
  }
  build(t, ab) {
    const h = new Float32Array(ab, 0, 10), b = new Uint8Array(ab, 40), n = b.length >> 3, s = h[9] / 8388607;
    const pos = new Float32Array(n * 3), mag = new Float32Array(n), col = new Float32Array(n * 3), rgb = [];
    const d0 = this.stars.dirs, near = this.avoid.filter((i) => d0[i * 3] * h[0] + d0[i * 3 + 2] * -h[1] + d0[i * 3 + 1] * h[2] > 0.98);
    for (let i = 0; i < n; i++) {
      const k = i * 8, u = ((b[k] | b[k + 1] << 8 | b[k + 2] << 16) << 8 >> 8) * s, v = ((b[k + 3] | b[k + 4] << 8 | b[k + 5] << 16) << 8 >> 8) * s;
      const x = h[0] + u * h[3] + v * h[6], y = h[1] + u * h[4] + v * h[7], z = h[2] + u * h[5] + v * h[8], L = 1 / Math.hypot(x, y, z);
      const X = x * L, Y = z * L, Z = -y * L; // repère local three : (X, Z, −Y)
      pos[i * 3] = X * SKY_R; pos[i * 3 + 1] = Y * SKY_R; pos[i * 3 + 2] = Z * SKY_R;
      mag[i] = 7 + b[k + 6] / 60;
      for (const j of near) if (Math.hypot(d0[j * 3] - X, d0[j * 3 + 1] - Y, d0[j * 3 + 2] - Z) < 1.7e-4) mag[i] = 99; // composante déjà dessinée par binaries.js
      const c = b[k + 7]; col.set(rgb[c] || (rgb[c] = bvToRgb(c / 50 - 0.5)), i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aMag', new THREE.BufferAttribute(mag, 1)); g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    t.points = new THREE.Points(g, this.material); t.points.frustumCulled = false; t.points.renderOrder = 5.9; t.points.visible = false;
    t.pos = pos; t.mag = mag; t.n = n; t.state = 'ok'; this.group.add(t.points);
  }
  // ratio : zoom / zoom 100 % ; viewLocal : direction de la vue (repère local) ; half : demi-diagonale du champ (radians)
  update(on, ratio, viewLocal, half, stereo) {
    const fade = on ? Math.min(1, Math.max(0, (ratio - 1.05) / 0.6)) : 0;
    this.group.visible = fade > 0; this.shown.length = 0;
    this.extra = fade > 0 ? (stereo ? 1.7 * Math.log10(ratio) : 0.8 + 2.5 * Math.log10(ratio)) : 0; // (casque : le champ est plus large, on en montre moins)
    if (!fade) return;
    const now = performance.now(), I = this.idx;
    if (!I && !(now < this.retry)) this.index();
    if (!I || I === 'wait') return;
    this.material.uniforms.uExtra.value = this.extra; this.material.uniforms.uFade.value = fade;
    const want = [];
    for (let z = 0; z < 320; z++) {
      const a = Math.acos(Math.min(1, I[z * 3] * viewLocal.x - I[z * 3 + 1] * viewLocal.z + I[z * 3 + 2] * viewLocal.y));
      if (a < half + RAD) want.push([a, z]);
    }
    want.sort((p, q) => p[0] - q[0]); want.length = Math.min(want.length, MAX);
    for (const t of this.tiles.values()) if (t.points) t.points.visible = false;
    for (const [, z] of want) {
      let t = this.tiles.get(z);
      if (t && t.state === 'error' && now > t.retry) { this.tiles.delete(z); t = null; }
      if (!t) { if (this.pending < 4) this.load(z); continue; }
      t.used = now;
      if (t.points) { t.points.visible = true; this.shown.push(t); }
    }
    if (this.tiles.size > KEEP) {
      const old = [...this.tiles.values()].filter((t) => t.state !== 'wait').sort((p, q) => p.used - q.used)[0];
      if (old && old.used !== now) { if (old.points) { this.group.remove(old.points); old.points.geometry.dispose(); } this.tiles.delete(old.z); }
    }
  }
  // magnitude limite pour n'ajouter que « room » étoiles à l'écran (même calcul que Stars.capFor)
  capFor(room, M, tx, ty, Mw, ground) {
    if (room <= 0) return 0;
    const e = M.elements, w = Mw.elements, m = [];
    for (const t of this.shown) for (let i = 0; i < t.n; i++) {
      const x = t.pos[i * 3], y = t.pos[i * 3 + 1], z = t.pos[i * 3 + 2], cz = -(e[2] * x + e[6] * y + e[10] * z);
      if (cz <= 0 || t.mag[i] > 50 || Math.abs(e[0] * x + e[4] * y + e[8] * z) > tx * cz || Math.abs(e[1] * x + e[5] * y + e[9] * z) > ty * cz) continue;
      if (ground && w[1] * x + w[5] * y + w[9] * z < -0.01 * SKY_R) continue;
      m.push(t.mag[i]);
    }
    if (m.length <= room) return 99;
    const v = Float32Array.from(m).sort(); return (v[room - 1] + v[room]) / 2;
  }
}
