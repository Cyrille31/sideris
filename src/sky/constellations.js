import * as THREE from 'three';
import { SKY_R } from './stars.js';
import { radecToLocal } from '../astro.js';

export class Constellations {
  async load(base, stars) {
    const data = await fetch(base + 'data/constellations.json').then((r) => r.json());
    this.data = data.constellations;
    this.stars = stars;
    this.buildLines();
    await this.buildArt(base, data.atlas);
    // centres pour les étiquettes
    for (const c of this.data) {
      if (c.center) c.local = radecToLocal((c.center[0] + 360) % 360, c.center[1]);
      else c.local = this.centroid(c);
    }
    stars.onRelief = () => this.updateLines();
    return this;
  }

  centroid(c) {
    const v = new THREE.Vector3();
    for (const l of c.lines) for (const h of l) { const i = this.stars.hipIndex.get(h); if (i !== undefined) v.add(this.stars.dir(i)); }
    return v.normalize();
  }

  buildLines() {
    const pairs = [], own = [];
    for (const [ci, c] of this.data.entries()) for (const l of c.lines) for (let k = 0; k < l.length - 1; k++) {
      const a = this.stars.hipIndex.get(l[k]), b = this.stars.hipIndex.get(l[k + 1]);
      if (a !== undefined && b !== undefined) { pairs.push(a, b); own.push(ci, ci); }
    }
    this.pairs = pairs;
    this.linePos = new Float32Array(pairs.length * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.linePos, 3));
    // une intensité par constellation (balades des saisons)
    this.lineOwn = own; geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(own.length * 3).fill(1), 3));
    this.lineGeo = geo;
    this.lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({
      color: 0x4f86c6, vertexColors: true, transparent: true, opacity: 0.55, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 5;
    this.updateLines();
  }

  // intensité (0..1) des lignes et des dessins de chaque constellation
  mask(L, A) {
    const c = this.lineGeo.attributes.color; this.lineOwn.forEach((k, i) => c.setXYZ(i, L[k], L[k], L[k])); c.needsUpdate = true;
    const a = this.art.geometry.attributes.aOn; this.artOwn.forEach((k, i) => a.setX(i, A[k])); a.needsUpdate = true;
  }

  // lignes d'une seule constellation (-1 : toutes)
  only(i) { const c = this.lineGeo.attributes.color; this.lineOwn.forEach((k, j) => { const v = i < 0 || k === i ? 1 : 0; c.setXYZ(j, v, v, v); }); c.needsUpdate = true; }

  updateLines() {
    // on raccourcit légèrement chaque segment pour ne pas toucher les étoiles
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
    for (let k = 0; k < this.pairs.length; k += 2) {
      this.stars.pos(this.pairs[k], a); this.stars.pos(this.pairs[k + 1], b);
      d.subVectors(b, a);
      const len = d.length();
      const shrink = Math.min(0.15, (0.006 * SKY_R) / Math.max(len, 1e-6));
      a.addScaledVector(d, shrink); b.addScaledVector(d, -shrink);
      a.toArray(this.linePos, k * 3); b.toArray(this.linePos, k * 3 + 3);
    }
    this.lineGeo.attributes.position.needsUpdate = true;
  }

  async buildArt(base, atlasSize) {
    const tex = await new THREE.TextureLoader().loadAsync(base + 'data/art_atlas.jpg');
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const N = 6;
    const pos = [], uv = [], idx = [], own = [];
    const [AW, AH] = atlasSize;
    for (const [ci, c] of this.data.entries()) {
      if (!c.art) continue;
      const an = c.art.anchors.map(([px, py, hip]) => ({ px, py, i: this.stars.hipIndex.get(hip) })).filter((x) => x.i !== undefined);
      if (an.length < 3) continue;
      // plan tangent au barycentre des ancres
      const cen = new THREE.Vector3();
      an.forEach((x) => cen.add(this.stars.dir(x.i)));
      cen.normalize();
      const up0 = Math.abs(cen.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const e = new THREE.Vector3().crossVectors(up0, cen).normalize();
      const nn = new THREE.Vector3().crossVectors(cen, e).normalize();
      const proj = (v) => { const k = v.dot(cen); return [v.dot(e) / k, v.dot(nn) / k]; };
      const P = an.slice(0, 3).map((x) => ({ px: x.px, py: x.py, uv: proj(this.stars.dir(x.i)) }));
      // affine : [u v] = M [px py 1]
      const M = solveAffine(P);
      if (!M) continue;
      const [w, h] = c.art.size;
      const [tx, ty, tw, th] = c.art.tile;
      const base0 = pos.length / 3;
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
        const px = (i / N) * w, py = (j / N) * h;
        const u = M[0] * px + M[1] * py + M[2];
        const v = M[3] * px + M[4] * py + M[5];
        const d = new THREE.Vector3().copy(cen).addScaledVector(e, u).addScaledVector(nn, v).normalize().multiplyScalar(SKY_R * 0.98);
        pos.push(d.x, d.y, d.z); own.push(ci);
        uv.push((tx + (i / N) * tw) / AW, 1 - (ty + (j / N) * th) / AH);
      }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const a = base0 + j * (N + 1) + i, b = a + 1, c2 = a + N + 1, d2 = c2 + 1;
        idx.push(a, c2, b, b, c2, d2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.artOwn = own; geo.setAttribute('aOn', new THREE.BufferAttribute(new Float32Array(own.length).fill(1), 1));
    geo.setIndex(idx);
    this.art = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uOpacity: { value: 1.0 } },
      vertexShader: `attribute float aOn; varying float vOn; varying vec2 vUv; void main(){ vUv = uv; vOn = aOn; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform sampler2D map; uniform float uOpacity; varying float vOn; varying vec2 vUv;
        void main(){ float l = pow(texture2D(map, vUv).r, 0.7); gl_FragColor = vec4(vec3(0.62,0.78,1.0) * l * uOpacity * vOn * 0.85, 1.0); }`,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    this.art.frustumCulled = false;
    this.art.renderOrder = 3;
  }
}

export function solveAffine(P) {
  // résout u = a*px + b*py + c pour 3 points (idem v)
  const m = P.map((p) => [p.px, p.py, 1]);
  const det = (A) => A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
  const D = det(m);
  if (Math.abs(D) < 1e-9) return null;
  const solve = (rhs) => [0, 1, 2].map((col) => det(m.map((row, r) => row.map((x, c) => (c === col ? rhs[r] : x)))) / D);
  const a = solve(P.map((p) => p.uv[0]));
  const b = solve(P.map((p) => p.uv[1]));
  return [...a, ...b];
}
