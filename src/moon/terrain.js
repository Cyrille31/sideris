// Relief lunaire procédural : ondulations + champs de cratères à plusieurs échelles + courbure.
import * as THREE from 'three';

export const MOON_R = 1737400;

function hash2(ix, iz, s = 0) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(s + 1, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export { hash2 };

function vnoise(x, z, s) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, s), b = hash2(ix + 1, iz, s), c = hash2(ix, iz + 1, s), d = hash2(ix + 1, iz + 1, s);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

// échelles de cratères : taille de cellule (m), probabilité, rayon min/max (fraction de cellule)
const LEVELS = [
  { cell: 420, p: 0.55, rmin: 0.18, rmax: 0.42, s: 11 },
  { cell: 120, p: 0.6, rmin: 0.15, rmax: 0.4, s: 12 },
  { cell: 36, p: 0.6, rmin: 0.12, rmax: 0.38, s: 13 },
  { cell: 11, p: 0.55, rmin: 0.1, rmax: 0.35, s: 14 },
  { cell: 3.5, p: 0.45, rmin: 0.1, rmax: 0.3, s: 15 },
];

function craterAt(lv, cx, cz) {
  const h = hash2(cx, cz, lv.s);
  if (h > lv.p) return null;
  const r = lv.cell * (lv.rmin + (lv.rmax - lv.rmin) * hash2(cx, cz, lv.s + 100) ** 2);
  const x = (cx + 0.2 + 0.6 * hash2(cx, cz, lv.s + 200)) * lv.cell;
  const z = (cz + 0.2 + 0.6 * hash2(cx, cz, lv.s + 300)) * lv.cell;
  const age = hash2(cx, cz, lv.s + 400); // cratères anciens plus érodés
  return { x, z, r, depth: r * (0.12 + 0.12 * (1 - age)), rim: r * 0.05 * (1 - age * 0.7) };
}

// zone aplanie autour de la station
export const FLAT = { x: 0, z: 0, r: 30 };

export function heightAt(x, z) {
  let h = 0;
  // ondulations douces
  h += (vnoise(x / 260, z / 260, 1) - 0.5) * 14;
  h += (vnoise(x / 70, z / 70, 2) - 0.5) * 3.2;
  h += (vnoise(x / 17, z / 17, 3) - 0.5) * 0.6;
  h += (vnoise(x / 4, z / 4, 4) - 0.5) * 0.12;
  // cratères
  for (const lv of LEVELS) {
    const gx = Math.floor(x / lv.cell), gz = Math.floor(z / lv.cell);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const c = craterAt(lv, gx + dx, gz + dz);
      if (!c) continue;
      const d = Math.hypot(x - c.x, z - c.z) / c.r;
      if (d > 2.2) continue;
      if (d < 1) h += c.depth * (d * d - 1) + c.rim * d ** 6;
      else h += c.rim * Math.exp(-((d - 1) * (d - 1)) / 0.12);
    }
  }
  // zone de la station : aplanie
  const ds = Math.hypot(x - FLAT.x, z - FLAT.z);
  if (ds < FLAT.r * 1.6) {
    const t = THREE.MathUtils.smoothstep(ds, FLAT.r, FLAT.r * 1.6);
    h = h * t + baseAtStation() * (1 - t);
  }
  // courbure de la Lune
  h -= (x * x + z * z) / (2 * MOON_R);
  return h;
}
let _base = null;
function baseAtStation() {
  if (_base === null) _base = (vnoise(0, 0, 1) - 0.5) * 14 + (vnoise(0, 0, 2) - 0.5) * 3.2;
  return _base;
}

// pente locale (normale)
export function normalAt(x, z, e = 0.4, out = new THREE.Vector3()) {
  const hx = heightAt(x + e, z) - heightAt(x - e, z);
  const hz = heightAt(x, z + e) - heightAt(x, z - e);
  return out.set(-hx, 2 * e, -hz).normalize();
}

// « densité de rochers » : plus forte près des rebords des cratères récents
export function rockiness(x, z) {
  let k = 0.15;
  for (const lv of LEVELS.slice(0, 3)) {
    const gx = Math.floor(x / lv.cell), gz = Math.floor(z / lv.cell);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const c = craterAt(lv, gx + dx, gz + dz);
      if (!c) continue;
      const d = Math.hypot(x - c.x, z - c.z) / c.r;
      k += Math.exp(-((d - 1.05) ** 2) / 0.05) * (c.rim / c.r) * 18;
    }
  }
  return Math.min(1.5, k);
}

// Grille de terrain recentrable
export class TerrainPatch {
  constructor(size, cells, material, { skipInner = 0, drop = 0 } = {}) {
    this.size = size; this.cells = cells; this.step = size / cells;
    this.skipInner = skipInner; this.drop = drop;
    const g = new THREE.PlaneGeometry(size, size, cells, cells);
    g.rotateX(-Math.PI / 2);
    this.geometry = g;
    this.base = Float32Array.from(g.attributes.position.array);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.center = new THREE.Vector2(1e9, 1e9);
  }
  recenter(x, z, inner = null) {
    const snap = this.step * 4;
    const cx = Math.round(x / snap) * snap, cz = Math.round(z / snap) * snap;
    if (cx === this.center.x && cz === this.center.y) return false;
    this.center.set(cx, cz);
    const pos = this.geometry.attributes.position;
    const a = pos.array;
    for (let i = 0; i < pos.count; i++) {
      const wx = this.base[i * 3] + cx, wz = this.base[i * 3 + 2] + cz;
      let h = heightAt(wx, wz);
      if (inner && Math.abs(wx - inner.x) < inner.half - this.step && Math.abs(wz - inner.y) < inner.half - this.step) h -= this.drop;
      a[i * 3] = wx; a[i * 3 + 1] = h; a[i * 3 + 2] = wz;
    }
    pos.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingSphere();
    return true;
  }
}
