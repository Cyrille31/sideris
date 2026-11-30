// Cailloux, rochers et blocs dispersés de façon déterministe (plus nombreux près des cratères).
import * as THREE from 'three';
import { heightAt, rockiness, hash2 } from './terrain.js';
import { lunarize } from './materials.js';

function rockGeometry(seed, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 3.1 + seed) * Math.sin(v.y * 2.7 + seed * 2) * Math.sin(v.z * 3.3 + seed * 3);
    const n2 = Math.sin(v.x * 7.3 + seed * 5) * Math.sin(v.y * 6.1) * Math.sin(v.z * 8.7 + seed);
    let k = 1 + 0.22 * n + 0.08 * n2;
    v.multiplyScalar(k);
    // plans de fracture : on tronque la forme par quelques plans aléatoires
    for (let f = 0; f < 5; f++) {
      const a = seed * 7.1 + f * 2.3, b = seed * 3.7 + f * 1.9;
      const pn = new THREE.Vector3(Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b));
      const lim = 0.62 + 0.25 * Math.abs(Math.sin(seed * 5 + f));
      const dd = v.dot(pn);
      if (dd > lim) v.addScaledVector(pn, lim - dd);
    }
    if (v.y < -0.3) v.y = -0.3 + (v.y + 0.3) * 0.3; // base aplatie (enfouie)
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g.toNonIndexed();
}

const CLASSES = [
  // rayon d'apparition, taille de cellule, nombre de base, taille min/max, détail, ombres
  { name: 'pebble', radius: 26, cell: 3, base: 12, smin: 0.02, smax: 0.16, detail: 1, max: 9000, cast: false, regen: 5 },
  { name: 'rock', radius: 90, cell: 8, base: 2.2, smin: 0.12, smax: 0.55, detail: 2, max: 3000, cast: true, regen: 12 },
  { name: 'boulder', radius: 650, cell: 45, base: 0.5, smin: 0.7, smax: 3.2, detail: 3, max: 600, cast: true, regen: 120 },
];

export class Rocks {
  constructor() {
    this.group = new THREE.Group();
    // roches anguleuses : brèches claires et basaltes sombres
    const mat = lunarize(new THREE.MeshStandardMaterial({ color: 0x948e85, roughness: 0.9, metalness: 0, flatShading: true }), 0.8);
    const matDark = lunarize(new THREE.MeshStandardMaterial({ color: 0x6b665f, roughness: 0.85, metalness: 0, flatShading: true }), 0.8);
    this.sets = CLASSES.map((cl, ci) => {
      const meshes = [0, 1].map((k) => {
        const m = new THREE.InstancedMesh(rockGeometry(ci * 10 + k * 3.7 + 1, cl.detail), k ? matDark : mat, cl.max);
        m.castShadow = cl.cast; m.receiveShadow = true; m.count = 0; m.frustumCulled = false;
        this.group.add(m);
        return m;
      });
      return { cl, meshes, center: new THREE.Vector2(1e9, 1e9) };
    });
    this.colliders = []; // {x, z, r}
  }

  // lance les régénérations nécessaires ; le travail est ensuite étalé par work()
  update(px, pz, avoid) {
    for (const s of this.sets) {
      if (s.job || Math.hypot(px - s.center.x, pz - s.center.y) < s.cl.regen) continue;
      s.job = this.fill(s, px, pz, avoid);
    }
  }
  work(budgetMs) {
    const t0 = performance.now();
    for (const s of this.sets) {
      while (s.job) {
        const r = s.job.next();
        if (r.done) { s.job = null; this.rebuildColliders(); }
        if (performance.now() - t0 > budgetMs) return;
      }
    }
  }
  finish() { for (const s of this.sets) while (s.job) { if (s.job.next().done) s.job = null; } this.rebuildColliders(); }
  rebuildColliders() {
    this.colliders = [];
    for (const s of this.sets.slice(1)) for (const c of s.list || []) if (c.s > 0.3) this.colliders.push(c);
  }

  * fill(s, px, pz, avoid) {
    const { cl } = s;
    const counts = [0, 0];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    const list = [];
    const mats = [[], []];
    const gx0 = Math.floor((px - cl.radius) / cl.cell), gx1 = Math.floor((px + cl.radius) / cl.cell);
    const gz0 = Math.floor((pz - cl.radius) / cl.cell), gz1 = Math.floor((pz + cl.radius) / cl.cell);
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
      const cx = (gx + 0.5) * cl.cell, cz = (gz + 0.5) * cl.cell;
      if (Math.hypot(cx - px, cz - pz) > cl.radius) continue;
      yield;
      const rk = rockiness(cx, cz);
      const n = Math.floor(cl.base * rk * (0.5 + hash2(gx, gz, 900 + cl.cell)) * 2 + hash2(gx, gz, 77));
      for (let k = 0; k < n; k++) {
        const x = (gx + hash2(gx, gz, k * 3 + 1)) * cl.cell, z = (gz + hash2(gx, gz, k * 3 + 2)) * cl.cell;
        if (avoid && avoid(x, z)) continue;
        const r = hash2(gx, gz, k * 3 + 3);
        const size = cl.smin + (cl.smax - cl.smin) * r * r * r;
        const v = k & 1;
        if (counts[v] >= cl.max) continue;
        const h = heightAt(x, z);
        e.set(hash2(gx, gz, k + 50) * 6.3, hash2(gx, gz, k + 51) * 6.3, hash2(gx, gz, k + 52) * 6.3);
        q.setFromEuler(e);
        sc.set(size * (0.8 + 0.5 * hash2(gx, gz, k + 53)), size * (0.55 + 0.3 * hash2(gx, gz, k + 54)), size * (0.8 + 0.5 * hash2(gx, gz, k + 55)));
        p.set(x, h + sc.y * 0.12, z); // en partie enfoui dans le régolithe
        m4.compose(p, q, sc);
        mats[v].push(m4.clone()); counts[v]++;
        list.push({ x, z, r: Math.max(sc.x, sc.z) * 0.9, s: size, top: h + sc.y });
      }
    }
    s.meshes.forEach((m, i) => { mats[i].forEach((mm, k) => m.setMatrixAt(k, mm)); m.count = counts[i]; m.instanceMatrix.needsUpdate = true; });
    s.list = list;
    s.center.set(px, pz);
  }
}
