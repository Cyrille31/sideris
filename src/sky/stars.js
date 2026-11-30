import * as THREE from 'three';
import { bvToRgb, makeStarMaterial } from './common.js';

export const SKY_R = 1000;

export class Stars {
  async load(base) {
    const [bin, hipBin, names] = await Promise.all([
      fetch(base + 'data/stars.bin').then((r) => r.arrayBuffer()),
      fetch(base + 'data/stars_hip.bin').then((r) => r.arrayBuffer()),
      fetch(base + 'data/starnames.json').then((r) => r.json()),
    ]);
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
    this.hip = new Int32Array(hipBin);
    this.hipIndex = new Map();
    for (let i = 0; i < n; i++) if (this.hip[i]) this.hipIndex.set(this.hip[i], i);
    this.names = names; // [index, nom, mag, bayer]
    this.positions = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('aMag', new THREE.BufferAttribute(this.mags, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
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

  dir(i, out = new THREE.Vector3()) { return out.fromArray(this.dirs, i * 3); }
  pos(i, out = new THREE.Vector3()) { return out.fromArray(this.positions, i * 3); }
}
