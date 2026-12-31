// Étoiles doubles : dès que le zoom les sépare, l'étoile unique du catalogue est remplacée par ses deux composantes,
// qui tournent autour de leur centre de gravité à la date affichée.
import * as THREE from 'three';
import { bvToRgb, makeStarMaterial } from './common.js';
import { SKY_R } from './stars.js';
import { LabelSet } from './labels.js';
import { BINARIES, relOrbit } from './binarydata.js';

const AS = Math.PI / 180 / 3600; // seconde d'arc
const NP = 240;                  // points par orbite dessinée

export class Binaries {
  constructor(app) {
    this.app = app;
    const st = app.stars;
    this.years = 0; this.active = null;
    this.byIdx = new Map();
    this.list = [];
    for (const d of BINARIES) {
      const ia = st.hipIndex.get(d.hip); if (ia === undefined) continue;
      const s = { ...d, ia, f: d.M[1] / (d.M[0] + d.M[1]), hide: [ia] };
      // l'autre composante a parfois sa propre entrée au catalogue : on la remplace aussi
      const a = new THREE.Vector3().fromArray(st.dirs0, ia * 3), ib = st.hipIndex.get(d.also);
      for (let i = 0; i < st.count; i++) if (i !== ia && (i === ib || (!st.hip[i] && a.distanceTo(new THREE.Vector3().fromArray(st.dirs0, i * 3)) < 35 * AS))) s.hide.push(i);
      // trajectoire apparente, points répartis en anomalie (plus serrés au périastre) ; plus grand écart
      s.path = []; s.max = 0;
      for (let k = 0; k <= NP; k++) {
        const E = (k / NP) * 2 * Math.PI, r = relOrbit(d, d.T + d.P * (E - d.e * Math.sin(E)) / (2 * Math.PI));
        s.path.push(r); s.max = Math.max(s.max, Math.hypot(r.n, r.e));
      }
      s.r0 = relOrbit(d, 2000); // à J2000, l'étoile A est à sa position de catalogue
      for (const i of s.hide) if (i === ia || i === ib) this.byIdx.set(i, s);
      this.list.push(s);
    }
    st.bin = this;

    this.group = new THREE.Group(); this.group.visible = false;
    const geo = new THREE.BufferGeometry();
    for (const [n, k] of [['position', 3], ['aMag', 1], ['aColor', 3]]) geo.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k));
    const mat = makeStarMaterial();
    // positions données par rapport au couple (matrice calculée en double précision) : pas de tremblement
    mat.vertexShader = mat.vertexShader.replace('projectionMatrix * viewMatrix * wp', 'projectionMatrix * modelViewMatrix * vec4(position, 1.0)');
    this.points = new THREE.Points(geo, mat); this.points.renderOrder = 6;
    const line = (color) => {
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array((NP + 1) * 3), 3));
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.45, depthTest: false, depthWrite: false })); l.renderOrder = 5; return l;
    };
    this.lines = [line(0xffd28a), line(0x8ab8ff)];
    this.group.add(...this.lines, this.points);
    for (const o of [this.points, ...this.lines]) o.frustumCulled = false;
    this.labels = new LabelSet(this.list.flatMap((s) => ['A', 'B'].map((c, k) => ({ text: `${s.name} ${c}`, color: k ? '#bcd4ff' : '#ffe6bd', offset: k ? [10, 12] : [12, -12], pos: new THREE.Vector3() }))).concat(this.list.filter((s) => s.C).map((s) => ({ text: `${s.name} C`, color: '#dfe6f5', offset: [10, 12], pos: new THREE.Vector3() }))), { renderOrder: 9 });
    this.list.filter((s) => s.C).forEach((s, i) => { s.liC = this.list.length * 2 + i; this.labels.setVisible(s.liC, false); });
    this.list.forEach((s, i) => { this.labels.setVisible(i * 2, false); this.labels.setVisible(i * 2 + 1, false); });
  }

  // centre de gravité (repère céleste local, unitaire) avec le mouvement propre exact, et axes nord / est
  frame(s) {
    const Y = this.posYears ?? this.years;
    if (s._y === Y) return s;
    const st = this.app.stars, k = s.ia * 3, D = st.dist0[s.ia], v = st.vel;
    const c = new THREE.Vector3(st.dirs0[k] * D + v[k] * Y, st.dirs0[k + 1] * D + v[k + 1] * Y, st.dirs0[k + 2] * D + v[k + 2] * Y).normalize();
    s.E = new THREE.Vector3(0, 1, 0).cross(c).normalize(); // pôle nord céleste : +y
    s.N = c.clone().cross(s.E);
    s.c = c.addScaledVector(s.N, s.f * s.r0.n * AS).addScaledVector(s.E, s.f * s.r0.e * AS).normalize();
    s._y = Y;
    return s;
  }
  byName(n) { return this.list.find((s) => n === s.name || n.startsWith(s.name + ' ') || this.app.stars.names.some(([i, m]) => m === n && this.byIdx.get(i) === s)); }
  dir(i) { const s = this.byIdx.get(i); return s ? this.frame(s).c : null; }
  // champ à montrer pour voir toute l'orbite (null : étoile simple)
  fit(i) { const s = this.byIdx.get(i); return s ? s.max * AS * 2.3 * Math.max(1, window.innerHeight / window.innerWidth) : null; }
  sepNow(s) { const r = relOrbit(s, 2000 + this.years); return Math.hypot(r.n, r.e); }
  // rayon du repère de verrouillage : il entoure les deux orbites au lieu de les recouvrir
  markRadius(i) { const s = this.byIdx.get(i); return s && s === this.active ? s.max * AS * 0.9 : 0.003; }
  period(s) { return s.P < 2 ? `${Math.round(s.P * 365.25)} jours` : `${s.P.toLocaleString('fr-FR', { maximumFractionDigits: s.P < 100 ? 1 : 0 })} ans`; }
  info(i) {
    const s = this.byIdx.get(i); if (!s) return null;
    const x = this.sepNow(s);
    return `à ${(this.app.stars.dist[i] * 3.2616).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} a.-l. · ${s.C ? 'triple : A et B' : 'double :'} ${this.period(s)}, écart ${x.toLocaleString('fr-FR', { maximumFractionDigits: x < 1 ? 2 : 1 })}″`;
  }

  // viewLocal : direction de la vue (repère local) ; pxRad : taille d'un pixel (radians)
  update(years, viewLocal, upLocal, fovRad, pxRad, showOrbits, showNames) {
    this.years = years;
    let best = null, ba = Math.max(fovRad * 1.5, 1e-6);
    if (fovRad < 0.02) for (const s of this.list) {
      if (s.max * AS < pxRad * 6) continue;
      const a = viewLocal.distanceTo(this.frame(s).c); if (a < ba) { ba = a; best = s; }
    }
    if (best !== this.active) this.swap(best);
    this.group.visible = !!best;
    if (!best) return;
    const s = this.frame(best), st = this.app.stars, k = this.list.indexOf(s) * 2;
    for (const li of s.lbl) if (this.app.celLabels.visible[li]) this.app.celLabels.setVisible(li, false);
    for (const i of s.hide) if (st.mags[i] !== 99) { s.saved.set(i, st.mags[i]); st.mags[i] = 99; st.geometry.attributes.aMag.needsUpdate = true; } // (recalculées par setEpoch)
    const put = (arr, o, r, f) => { for (let a = 0; a < 3; a++) arr[o + a] = (s.N.getComponent(a) * r.n + s.E.getComponent(a) * r.e) * f * AS * SKY_R; };
    const r = relOrbit(s, 2000 + years), pos = this.points.geometry.attributes.position;
    this.group.position.copy(s.c).multiplyScalar(SKY_R); this.group.updateMatrix(); this.group.matrixWorldNeedsUpdate = true;
    put(pos.array, 0, r, -s.f); put(pos.array, 3, r, 1 - s.f);
    if (s.C) { // C ne tourne pas : elle suit A telle qu'elle était à J2000
      put(pos.array, 6, { n: s.C.n - s.f * s.r0.n, e: s.C.e - s.f * s.r0.e }, 1);
      this.labels.setVisible(s.liC, showNames); this.labels.setPos(s.liC, new THREE.Vector3().fromArray(pos.array, 6).add(this.group.position));
    }
    pos.needsUpdate = true;
    this.lines.forEach((l, j) => {
      l.visible = showOrbits; if (!showOrbits) return;
      const p = l.geometry.attributes.position; s.path.forEach((q, n) => put(p.array, n * 3, q, j ? 1 - s.f : -s.f)); p.needsUpdate = true;
    });
    const wide = Math.hypot(r.n, r.e) * AS > pxRad * 14; // noms : seulement si les deux étoiles sont bien écartées
    const hi = new THREE.Vector3().fromArray(pos.array, 0).dot(upLocal) > new THREE.Vector3().fromArray(pos.array, 3).dot(upLocal) ? 0 : 1; // étoile la plus haute à l'écran : nom au-dessus
    const off = this.labels.geometry.attributes.aOff;
    for (let j = 0; j < 2; j++) {
      off.setXY(k + j, 10, j === hi ? 15 : -15); off.needsUpdate = true;
      this.labels.setVisible(k + j, showNames && wide);
      this.labels.setPos(k + j, new THREE.Vector3().fromArray(pos.array, j * 3).add(this.group.position));
    }
  }

  swap(s) {
    const st = this.app.stars, old = this.active, L = this.app.labelOfStar, C = this.app.celLabels;
    if (old) {
      for (const [i, m] of old.saved) st.mags[i] = m;
      const k = this.list.indexOf(old) * 2; this.labels.setVisible(k, false); this.labels.setVisible(k + 1, false); if (old.C) this.labels.setVisible(old.liC, false); for (const li of old.lbl) if (li !== this.app._hidLbl) C.setVisible(li, true);
    }
    this.active = s;
    if (s) {
      s.saved = new Map(); s.lbl = st.names.filter(([i, n]) => s.hide.includes(i) && L.has(n)).map(([, n]) => L.get(n));
      const g = this.points.geometry.attributes;
      for (let j = 0; j < 2; j++) { g.aMag.array[j] = s.m[j]; g.aColor.array.set(bvToRgb(s.bv[j]), j * 3); }
      g.aMag.array[2] = s.C ? s.C.m : 99; g.aColor.array.set([0.9, 0.95, 1], 6);
      g.aMag.needsUpdate = g.aColor.needsUpdate = true;
      if (!s.told && !(this.app.tours && this.app.tours.tour)) { s.told = true; this.app.showToast(`${s.name} : étoile ${s.C ? 'triple. C est un peu plus loin (dézoomez) ; A et B font' : 'double,'} un tour en ${this.period(s)}. Pour la voir tourner, touchez la vitesse du temps et choisissez ${s.P < 2 ? '1 j/s' : s.P < 200 ? '1 an/s' : '10 ans/s'}.`, 7000); }
    }
    st.geometry.attributes.aMag.needsUpdate = true;
  }
}
