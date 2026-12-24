import * as THREE from 'three';
import { bvToRgb, makeStarMaterial } from './common.js';

export const SKY_R = 1000;

export class Stars {
  async load(base) {
    const [bin, hipBin, names, velBin] = await Promise.all([
      fetch(base + 'data/stars.bin').then((r) => r.arrayBuffer()),
      fetch(base + 'data/stars_hip.bin').then((r) => r.arrayBuffer()),
      fetch(base + 'data/starnames.json').then((r) => r.json()),
      fetch(base + 'data/stars_vel.bin').then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null),
    ]);
    // vitesses dans l'espace (pc/an), repère local three
    this.vel = new Float32Array((bin.byteLength / 24) * 3);
    if (velBin) {
      const v = new Float32Array(velBin);
      for (let i = 0; i < v.length / 3; i++) { this.vel[i * 3] = v[i * 3]; this.vel[i * 3 + 1] = v[i * 3 + 2]; this.vel[i * 3 + 2] = -v[i * 3 + 1]; }
    }
    this.epoch = 0;
    const f = new Float32Array(bin);
    const n = f.length / 6;
    this.count = n;
    this.dirs = new Float32Array(n * 3);
    this.mags = new Float32Array(n);
    this.dist = new Float32Array(n);
    const colors = new Float32Array(n * 3);
    this.ci = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = f[i * 6], y = f[i * 6 + 1], z = f[i * 6 + 2];
      // repère local three : (X, Z, -Y)
      this.dirs[i * 3] = x; this.dirs[i * 3 + 1] = z; this.dirs[i * 3 + 2] = -y;
      this.mags[i] = f[i * 6 + 3];
      this.ci[i] = f[i * 6 + 4];
      const c = bvToRgb(f[i * 6 + 4]);
      colors.set(c, i * 3);
      this.dist[i] = f[i * 6 + 5];
    }
    this.dirs0 = Float32Array.from(this.dirs);
    this.dist0 = Float32Array.from(this.dist);
    this.mags0 = Float32Array.from(this.mags);
    this.hip = new Int32Array(hipBin);
    this.hipIndex = new Map();
    for (let i = 0; i < n; i++) if (this.hip[i]) this.hipIndex.set(this.hip[i], i);
    this.names = names; // [index, nom, mag, bayer]
    this.positions = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('aMag', new THREE.BufferAttribute(this.mags, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aKeep', new THREE.BufferAttribute(new Float32Array(n), 1));
    this.geometry = geo;
    this.points = new THREE.Points(geo, makeStarMaterial());
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    this.setRelief(0);
    return this;
  }

  radiusFor(i, relief) {
    const d = this.dist[i];
    if (!(d > 0) || relief <= 0) return SKY_R;
    const r = Math.min(SKY_R, 4 * Math.pow(d / 1.3, 0.55));
    return SKY_R + (r - SKY_R) * relief;
  }

  setRelief(relief) {
    this.relief = relief;
    for (let i = 0; i < this.count; i++) {
      const r = this.radiusFor(i, relief);
      this.positions[i * 3] = this.dirs[i * 3] * r;
      this.positions[i * 3 + 1] = this.dirs[i * 3 + 1] * r;
      this.positions[i * 3 + 2] = this.dirs[i * 3 + 2] * r;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.onRelief && this.onRelief();
  }

  // mouvement propre : position des étoiles « years » ans après J2000 (mouvement rectiligne dans l'espace)
  setEpoch(years) {
    if (Math.abs(years - this.epoch) < 1e-6) return;
    this.epoch = years;
    const d0 = this.dirs0, v = this.vel;
    for (let i = 0; i < this.count; i++) {
      const D = this.dist0[i];
      if (!(D > 0) || (v[i * 3] === 0 && v[i * 3 + 1] === 0 && v[i * 3 + 2] === 0)) continue;
      const x = d0[i * 3] * D + v[i * 3] * years, y = d0[i * 3 + 1] * D + v[i * 3 + 1] * years, z = d0[i * 3 + 2] * D + v[i * 3 + 2] * years;
      const L = Math.hypot(x, y, z);
      this.dirs[i * 3] = x / L; this.dirs[i * 3 + 1] = y / L; this.dirs[i * 3 + 2] = z / L;
      this.dist[i] = L;
      this.mags[i] = this.mags0[i] + 5 * Math.log10(L / D); // une étoile qui s'approche devient plus brillante
    }
    this.geometry.attributes.aMag.needsUpdate = true;
    this.setRelief(this.relief);
  }

  // magnitude de la N-ième étoile la plus brillante dans le champ de la caméra (au-dessus de l'horizon si sol)
  // M : matrice (rotation) repère local des étoiles -> repère caméra ; tx, ty : demi-ouvertures (tangentes)
  // free : [bas, haut] de la partie du champ à compter (−1…1) ; les étoiles gardées (aKeep) y sont comprises dans N
  capFor(N, M, tx, ty, Mw, ground, free = null) {
    const e = M.elements, w = Mw.elements;
    const buf = this._capBuf || (this._capBuf = new Float32Array(this.count));
    const d = this.dirs, m = this.mags;
    const K = this.geometry.attributes.aKeep.array, y0 = free ? free[0] : -1, y1 = free ? free[1] : 1;
    let n = 0, kept = 0;
    for (let i = 0; i < this.count; i++) {
      const x = d[i * 3], y = d[i * 3 + 1], z = d[i * 3 + 2];
      const cz = -(e[2] * x + e[6] * y + e[10] * z);
      if (cz <= 0) continue;
      const cx = e[0] * x + e[4] * y + e[8] * z, cy = e[1] * x + e[5] * y + e[9] * z;
      if (Math.abs(cx) > tx * cz || cy < y0 * ty * cz || cy > y1 * ty * cz) continue;
      if (ground && w[1] * x + w[5] * y + w[9] * z < -0.01) continue;
      if (free && K[i] > 0) { kept++; continue; }
      buf[n++] = m[i];
    }
    this.inView = n;
    if (free) N = Math.max(12, N - kept); // (toujours quelques étoiles autour des constellations)
    if (N >= n) return 99;
    // magnitude exacte de la N-ième étoile la plus brillante du champ (de 1 étoile à toutes, en continu)
    const v = buf.subarray(0, n).sort();
    return (v[N - 1] + v[N]) / 2; // à mi-chemin entre la N-ième et la suivante
  }

  dir(i, out = new THREE.Vector3()) { const b = this.bin && this.bin.dir(i); return b ? out.copy(b) : out.fromArray(this.dirs, i * 3); }
  pos(i, out = new THREE.Vector3()) { return out.fromArray(this.positions, i * 3); }
}
