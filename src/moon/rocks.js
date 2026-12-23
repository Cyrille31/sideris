// Cailloux, rochers et blocs dispersés de façon déterministe (plus nombreux près des cratères).
import * as THREE from 'three';
import { heightAt, rockiness } from './terrain.js';
import { lunarize } from './materials.js';
import { rockTextures } from './textures.js';
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Tirage pseudo-aléatoire (0 à 1) de la pierre n° k d'une cellule : chaque entrée est bien mélangée avant la
// suivante, sinon les positions x et z d'une même pierre sont liées et les pierres s'alignent.
export function rnd(ix, iz, s) {
  let h = 0x9e3779b9;
  for (const v of [ix, iz, s]) {
    h = Math.imul(h ^ v, 0x85ebca6b); h ^= h >>> 15;
    h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 13;
  }
  h = Math.imul(h, 0x27d4eb2f); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// Forme de roche : sphère bosselée (bruit sur plusieurs octaves), tronquée par des plans de fracture,
// arêtes légèrement émoussées (normales lissées) comme les roches érodées par les micrométéorites.
function rockGeometry(seed, detail = 2) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const planes = [];
  const nPlanes = 6 + (seed * 7 % 4 | 0);
  for (let f = 0; f < nPlanes; f++) {
    const a = seed * 7.1 + f * 2.3, b = seed * 3.7 + f * 1.9;
    planes.push([new THREE.Vector3(Math.cos(a) * Math.sin(b), Math.cos(b) * 0.8, Math.sin(a) * Math.sin(b)).normalize(), 0.48 + 0.32 * Math.abs(Math.sin(seed * 5 + f))]);
  }
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let k = 1;
    for (let o = 0, f = 1.7, amp = 0.2; o < 4; o++, f *= 2.1, amp *= 0.45) {
      k += amp * Math.sin(v.x * f + seed * (o + 1)) * Math.sin(v.y * f * 1.13 + seed * 2.3) * Math.sin(v.z * f * 0.91 + seed * 0.7 * (o + 2));
    }
    v.multiplyScalar(k);
    for (const [pn, lim] of planes) { const dd = v.dot(pn); if (dd > lim) v.addScaledVector(pn, lim - dd); }
    if (v.y < -0.3) v.y = -0.3 + (v.y + 0.3) * 0.25; // base aplatie (enfouie)
    p.setXYZ(i, v.x, v.y, v.z);
  }
  // arêtes vives aux cassures, surfaces lissées ailleurs
  return toCreasedNormals(g, 0.45);
}

// Matériau de roche : texture (brèche ou basalte) plaquée en projection triplanaire,
// poussière de régolithe sur les faces tournées vers le haut et à la base.
function rockMaterial(type) {
  const { map, normalMap } = rockTextures(type);
  const mat = new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.93, metalness: 0, envMapIntensity: 0.15 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTP; varying vec3 vTN; varying vec3 vIX; varying vec3 vIY; varying vec3 vIZ; varying float vWUp; varying float vLow;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float sc = 1.0;
          #ifdef USE_INSTANCING
            sc = length(instanceMatrix[0].xyz);
            mat3 im = mat3(instanceMatrix);
          #else
            mat3 im = mat3(1.0);
          #endif
          vTP = position * max(sc, 0.2) * 1.1 + vec3(sc * 13.1);
          vTN = normal;
          mat3 nm = normalMatrix * im;
          vIX = nm[0]; vIY = nm[1]; vIZ = nm[2];
          vWUp = normalize(mat3(modelMatrix) * im * normal).y;
          vLow = position.y; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTP; varying vec3 vTN; varying vec3 vIX; varying vec3 vIY; varying vec3 vIZ; varying float vWUp; varying float vLow;')
      .replace('#include <map_fragment>', `
        vec3 bw = pow(abs(normalize(vTN)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
        vec4 tcol = texture2D(map, vTP.yz) * bw.x + texture2D(map, vTP.zx) * bw.y + texture2D(map, vTP.xy) * bw.z;
        diffuseColor *= tcol;
        // poussière : sur le dessus et au ras du sol
        float dust = smoothstep(0.55, 0.98, vWUp) * 0.3 + (1.0 - smoothstep(-0.3, -0.15, vLow)) * 0.45;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.48, 0.45), clamp(dust, 0.0, 0.6));`)
      .replace('#include <normal_fragment_maps>', `
        {
          vec3 nO = normalize(vTN);
          vec3 tx = texture2D(normalMap, vTP.yz).xyz * 2.0 - 1.0;
          vec3 ty = texture2D(normalMap, vTP.zx).xyz * 2.0 - 1.0;
          vec3 tz = texture2D(normalMap, vTP.xy).xyz * 2.0 - 1.0;
          vec3 s = sign(nO);
          vec3 nx = vec3(tx.xy * vec2(s.x, 1.0) + nO.zy, abs(tx.z) * nO.x);
          vec3 ny = vec3(ty.xy * vec2(s.y, 1.0) + nO.xz, abs(ty.z) * nO.y);
          vec3 nz = vec3(tz.xy * vec2(-s.z, 1.0) + nO.xy, abs(tz.z) * nO.z);
          vec3 nObj = normalize(nx.zyx * bw.x + ny.xzy * bw.y + nz.xyz * bw.z);
          normal = normalize(mat3(vIX, vIY, vIZ) * nObj);
        }`);
  };
  return lunarize(mat, 0.5);
}

const CLASSES = [
  // rayon d'apparition, taille de cellule, nombre de base, taille min/max, détail, ombres
  { name: 'pebble', radius: 26, cell: 3, base: 12, smin: 0.02, smax: 0.16, detail: 2, max: 9000, cast: true, regen: 5 },
  { name: 'rock', radius: 90, cell: 8, base: 2.2, smin: 0.12, smax: 0.55, detail: 3, max: 3000, cast: true, regen: 12 },
  { name: 'boulder', radius: 650, cell: 45, base: 0.5, smin: 0.7, smax: 3.2, detail: 4, max: 600, cast: true, regen: 120 },
];

export class Rocks {
  constructor() {
    this.group = new THREE.Group();
    // roches anguleuses : brèches claires et basaltes sombres
    const mat = rockMaterial('breccia');
    const matDark = rockMaterial('basalt');
    this.sets = CLASSES.map((cl, ci) => {
      const meshes = [0, 1, 2, 3].map((k) => {
        const m = new THREE.InstancedMesh(rockGeometry(ci * 10 + k * 3.7 + 1, cl.detail), k % 2 ? matDark : mat, cl.max);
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
        if (r.done) { s.job = null; this.rebuildColliders(); this.changed = true; }
        if (performance.now() - t0 > budgetMs) return;
      }
    }
  }
  finish() { for (const s of this.sets) while (s.job) { if (s.job.next().done) s.job = null; } this.rebuildColliders(); this.changed = true; }
  // hauteur d'une pierre sous le point (x, z) — pour que les roues de la jeep montent dessus
  bumpAt(x, z) {
    const g = this.bumpGrid;
    if (!g) return 0;
    const k = `${Math.floor(x / 2)},${Math.floor(z / 2)}`;
    const cell = g.get(k);
    if (!cell) return 0;
    let b = 0;
    for (const c of cell) {
      const d2 = ((x - c.x) ** 2 + (z - c.z) ** 2) / (c.r * c.r);
      if (d2 < 1) b = Math.max(b, (c.top - c.base) * (1 - d2));
    }
    return b;
  }

  rebuildColliders() {
    // grille des pierres franchissables (10 à 60 cm) pour bumpAt
    this.bumpGrid = new Map();
    for (const s of this.sets) for (const c of s.list || []) {
      if (c.s < 0.06 || c.s > 0.6) continue;
      for (let gx = Math.floor((c.x - c.r) / 2); gx <= Math.floor((c.x + c.r) / 2); gx++) for (let gz = Math.floor((c.z - c.r) / 2); gz <= Math.floor((c.z + c.r) / 2); gz++) {
        const k = `${gx},${gz}`; if (!this.bumpGrid.has(k)) this.bumpGrid.set(k, []); this.bumpGrid.get(k).push(c);
      }
    }
    this.colliders = [];
    for (const s of this.sets.slice(1)) for (const c of s.list || []) if (c.s > 0.3) this.colliders.push(c);
  }

  * fill(s, px, pz, avoid) {
    const { cl } = s;
    const counts = [0, 0, 0, 0];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    const list = [];
    const mats = [[], [], [], []];
    const gx0 = Math.floor((px - cl.radius) / cl.cell), gx1 = Math.floor((px + cl.radius) / cl.cell);
    const gz0 = Math.floor((pz - cl.radius) / cl.cell), gz1 = Math.floor((pz + cl.radius) / cl.cell);
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
      const cx = (gx + 0.5) * cl.cell, cz = (gz + 0.5) * cl.cell;
      if (Math.hypot(cx - px, cz - pz) > cl.radius) continue;
      yield;
      const rk = rockiness(cx, cz);
      const R = (j) => rnd(gx, gz, j + cl.cell * 100000);
      const n = Math.floor(cl.base * rk * (0.5 + R(900)) * 2 + R(901));
      for (let k = 0; k < n; k++) {
        const x = (gx + R(k * 9)) * cl.cell, z = (gz + R(k * 9 + 1)) * cl.cell;
        if (avoid && avoid(x, z)) continue;
        const r = R(k * 9 + 2);
        const size = cl.smin + (cl.smax - cl.smin) * r * r * r;
        const v = Math.floor(R(2000 + k) * 4);
        if (counts[v] >= cl.max) continue;
        const h = heightAt(x, z);
        e.set(R(k * 9 + 3) * 6.3, R(k * 9 + 4) * 6.3, R(k * 9 + 5) * 6.3);
        q.setFromEuler(e);
        sc.set(size * (0.85 + 0.3 * R(k * 9 + 6)), size * (0.6 + 0.35 * R(k * 9 + 7)), size * (0.85 + 0.3 * R(k * 9 + 8)));
        p.set(x, h + sc.y * 0.18, z); // en partie enfoui dans le régolithe
        m4.compose(p, q, sc);
        mats[v].push(m4.clone()); counts[v]++;
        list.push({ x, z, r: Math.max(sc.x, sc.z) * 0.9, s: size, top: h + sc.y * 1.15, base: h });
      }
    }
    s.meshes.forEach((m, i) => { mats[i].forEach((mm, k) => m.setMatrixAt(k, mm)); m.count = counts[i]; m.instanceMatrix.needsUpdate = true; });
    s.list = list;
    s.center.set(px, pz);
  }
}
