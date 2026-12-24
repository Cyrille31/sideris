// Balades des saisons : constellations, noms et tracés de repérage affichés ou effacés un par un, en fondu.
// L = lignes, N = noms, A = dessins (par abréviation : Ori, UMa…) ; S = noms d'étoiles ; G = alignements dorés
// d'étoile en étoile (« Merak>Dubhe>Polaris »), qui se dessinent progressivement ; T = tache pâle (galaxie d'Andromède
// telle qu'on la devine à l'œil nu, un peu renforcée pour l'écran).
import * as THREE from 'three';
import { SKY_R } from './stars.js';
import { radecToLocal } from '../astro.js';

const POINTS = { M31: [10.685, 41.27], muAnd: [14.188, 38.5] };

// étoiles en plus : les Pléiades avec le Taureau, Alcor avec Mizar, les deux étoiles qui mènent à la galaxie d'Andromède
const PLEIADES = [17702, 17847, 17499, 17573, 17608, 17531, 17851];
const EXTRA = { Tau: PLEIADES, Alcyone: PLEIADES, Mizar: [65477], UMa: [65477], M31: [4436, 3881] };

export class SkyGuide {
  constructor(app, before) {
    this.app = app;
    const n = app.cons.data.length;
    this.idx = new Map(app.cons.data.map((c, i) => [c.abbr, i]));
    // ce qui était affiché s'efface en fondu ; le reste part de zéro
    this.cur = { L: new Float32Array(n).fill(before.constLines ? 1 : 0), A: new Float32Array(n).fill(before.constArt ? 1 : 0), N: new Float32Array(n).fill(before.constNames ? 1 : 0) };
    this.want = this.empty();
    const by = new Map(app.cons.data.map((c, i) => [c.fr, i]));
    this.nameLi = []; this.starLi = new Map(); this.starCur = new Map();
    const lim = before.starNames ? app.celLabels.uniforms.uCatMag.value[0] : -9;
    this.star = new Map(app.stars.names.map((s) => [s[1], s[0]]));
    const first = app.starLabelIdx.length; // (les noms des constellations suivent ceux des étoiles)
    app.cons.data.forEach((c, i) => { this.nameLi[by.get(c.fr)] = first + i; });
    const mags = new Map(app.stars.names.map((s) => [s[0], s[2]])), nm = new Map(app.stars.names.map((s) => [s[0], s[1]]));
    for (const [li, i] of app.starLabelIdx) { this.starLi.set(li, nm.get(i)); this.starCur.set(li, mags.get(i) <= lim ? 1 : 0); }
    // les photos de nébuleuses ne se voient pas à l'œil nu (la tache pâle des galaxies et des amas reste)
    if (app.photos) app.photos.group.visible = false;
    this.arcs = new Map();
    this.group = new THREE.Group();
    app.celestial.add(this.group);
    this.push();
  }

  empty() { return { L: new Set(), N: new Set(), A: new Set(), S: new Set(), G: new Set(), T: new Set(), K: new Set() }; }

  // « +C Ori CMa » (C = lignes et nom), « -A » (tout effacer)…
  apply(cmd) {
    const m = /^([+-])([A-Z])\s*(.*)$/.exec(cmd.trim()); if (!m) return;
    const ks = m[2] === 'C' ? ['L', 'N'] : [m[2]], items = m[3].split(/\s+/).filter(Boolean);
    for (const k of ks) {
      const s = this.want[k];
      if (m[1] === '-' && !items.length) s.clear();
      for (const x of items) if (m[1] === '+') { s.add(x); this.want.K.add(x); } else s.delete(x);
    }
  }

  // peu d'étoiles à l'écran : celles des constellations et des tracés déjà présentés restent visibles, même faibles
  keepStars() {
    const st = this.app.stars, out = new Set(), hip = (h) => { const i = st.hipIndex.get(h); if (i !== undefined) out.add(i); };
    for (const k of this.want.K) for (const x of k.split('>')) {
      const c = this.idx.get(x);
      if (c !== undefined) for (const l of this.app.cons.data[c].lines) l.forEach(hip);
      else if (this.star.has(x)) out.add(this.star.get(x));
      for (const h of EXTRA[x] || []) hip(h);
    }
    return out;
  }

  dir(name) {
    if (POINTS[name]) return radecToLocal(...POINTS[name]).normalize();
    const c = this.idx.get(name);
    if (c !== undefined) return this.app.cons.centroid(this.app.cons.data[c]);
    const i = this.star.get(name);
    return i === undefined ? null : this.app.stars.dir(i).clone().normalize();
  }

  // centre et rayon (radians) d'un ensemble de constellations et d'étoiles
  frame(list) {
    const pts = [];
    for (const x of list.split(',')) {
      const c = this.idx.get(x);
      if (c !== undefined) for (const l of this.app.cons.data[c].lines) for (const h of l) { const i = this.app.stars.hipIndex.get(h); if (i !== undefined) pts.push(this.app.stars.dir(i).clone().normalize()); }
      if (c === undefined) { const d = this.dir(x); if (d) pts.push(d); }
    }
    const v = new THREE.Vector3(); for (const p of pts) v.add(p); v.normalize();
    // recentrage : le plus petit cercle, à peu près
    for (let k = 0; k < 60; k++) { let far = pts[0]; for (const p of pts) if (p.angleTo(v) > far.angleTo(v)) far = p; v.lerp(far, 0.3 / (k + 3)).normalize(); }
    return { dir: v, r: Math.max(...pts.map((p) => p.angleTo(v))) };
  }

  arc(id) {
    const P = id.split('>').map((x) => this.dir(x)).filter(Boolean), pos = [], t = [];
    let tot = 0; const L = []; for (let i = 1; i < P.length; i++) { const a = P[i - 1].angleTo(P[i]); L.push(a); tot += a; }
    const step = THREE.MathUtils.clamp(tot / 110, 0.006, 0.014), gap = Math.min(0.012, tot / P.length / 6);
    let s = 0;
    for (let i = 1; i < P.length; i++) {
      const a = L[i - 1], ax = new THREE.Vector3().crossVectors(P[i - 1], P[i]).normalize(), n = Math.max(2, Math.round((a - 2 * gap) / step));
      for (let k = 0; k <= n; k++) { const u = gap + (a - 2 * gap) * k / n, p = P[i - 1].clone().applyAxisAngle(ax, u).multiplyScalar(SKY_R * 0.96); pos.push(p.x, p.y, p.z); t.push((s + u) / tot); }
      s += a;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aT', new THREE.Float32BufferAttribute(t, 1));
    const m = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: { uP: { value: 0 }, uA: { value: 1 }, uPx: { value: 4 } },
      vertexShader: 'attribute float aT; uniform float uP, uPx; varying float vA; void main(){ vA = smoothstep(0.0, 0.03, uP * 1.03 - aT); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = uPx; }',
      fragmentShader: 'uniform float uA; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.76, 0.3) * smoothstep(0.5, 0.22, d) * uA * vA, 1.0); }',
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    m.frustumCulled = false; m.renderOrder = 6; m.userData.dur = THREE.MathUtils.clamp(tot * 1.8, 1, 3.5);
    this.group.add(m);
    return m;
  }

  smudge(name) {
    const d = this.dir(name).multiplyScalar(SKY_R * 0.96), geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([d.x, d.y, d.z], 3));
    const m = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: { uP: { value: 1 }, uA: { value: 0 }, uPx: { value: 20 } },
      vertexShader: 'uniform float uPx; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = uPx; }',
      fragmentShader: 'uniform float uA; void main(){ vec2 p = gl_PointCoord - 0.5; p = vec2(p.x + p.y, (p.y - p.x) * 2.2) * 0.7071; float d = dot(p, p) * 4.0; gl_FragColor = vec4(vec3(0.75, 0.82, 0.95) * uA * 0.42 * (exp(-d * 7.0) + 0.8 * exp(-d * 60.0)), 1.0); }',
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    m.frustumCulled = false; m.renderOrder = 6; m.userData = { dur: 1, deg: 3.2 };
    this.group.add(m);
    return m;
  }

  push() {
    const { cons, celLabels } = this.app;
    cons.mask(this.cur.L, this.cur.A);
    this.nameLi.forEach((li, i) => celLabels.setVisible(li, this.cur.N[i]));
    for (const [li, v] of this.starCur) celLabels.setVisible(li, v);
  }

  tick(dt) {
    let ch = false;
    const go = (v, on) => { const w = THREE.MathUtils.clamp(v + (on ? 1 : -1) * dt / 1.2, 0, 1); if (w !== v) ch = true; return w; };
    const all = this.ending;
    for (const k of ['L', 'A', 'N']) for (const [ab, i] of this.idx) if (!all || all[k]) this.cur[k][i] = go(this.cur[k][i], all || this.want[k].has(ab));
    for (const [li, v] of this.starCur) { const w = go(v, all || this.want.S.has(this.starLi.get(li))); if (w !== v) this.starCur.set(li, w); }
    if (ch) this.push();
    const a = this.app.stars.geometry.attributes.aKeep, keep = all ? null : this.keepStars();
    this.kept = this.kept || new Map(); if (keep) for (const i of keep) if (!this.kept.has(i)) this.kept.set(i, 0);
    let kc = false;
    for (const [i, v] of this.kept) { const w = THREE.MathUtils.clamp(v + (keep && keep.has(i) ? 1 : -1) * dt / 1.2, 0, 1); if (w !== v) { this.kept.set(i, w); a.setX(i, w); kc = true; } }
    if (kc) a.needsUpdate = true;
    for (const id of this.want.G) if (!this.arcs.has(id) && !all) this.arcs.set(id, this.arc(id));
    for (const id of this.want.T) if (!this.arcs.has('T' + id) && !all) this.arcs.set('T' + id, this.smudge(id));
    const pxRad = this.app.skyCam.projectionMatrix.elements[5] * this.app.renderer.domElement.height / 2;
    const px = this.app.renderer.getPixelRatio() * 3.2;
    for (const [id, m] of this.arcs) {
      const U = m.material.uniforms, deg = m.userData.deg, on = !all && (deg ? this.want.T.has(id.slice(1)) : this.want.G.has(id));
      U.uPx.value = deg ? Math.max(14, deg * Math.PI / 180 * pxRad) : px; U.uA.value = THREE.MathUtils.clamp(U.uA.value + (on ? 1 : -1) * dt / 0.8, 0, 1);
      if (on) U.uP.value = Math.min(1, U.uP.value + dt / m.userData.dur);
      if (!on && U.uA.value === 0) { this.group.remove(m); m.geometry.dispose(); m.material.dispose(); this.arcs.delete(id); }
    }
  }

  // fin de la balade : l'affichage habituel revient en fondu
  end(state) {
    this.ending = { L: state.constLines, A: state.constArt, N: state.constNames };
    const t0 = performance.now(); let last = t0;
    const f = () => {
      if (this.dead) return;
      const n = performance.now(); this.tick(Math.min(0.1, (n - last) / 1000)); last = n;
      if (n - t0 < 2600) requestAnimationFrame(f); else this.dispose();
    };
    f();
  }

  dispose() {
    if (this.dead) return; this.dead = true;
    for (const k of ['L', 'A', 'N']) this.cur[k].fill(1);
    for (const li of this.starCur.keys()) this.starCur.set(li, 1);
    this.push();
    const a = this.app.stars.geometry.attributes.aKeep; a.array.fill(0); a.needsUpdate = true;
    for (const m of this.arcs.values()) { m.geometry.dispose(); m.material.dispose(); }
    this.app.celestial.remove(this.group);
    if (this.app.photos) this.app.photos.group.visible = true;
  }
}
