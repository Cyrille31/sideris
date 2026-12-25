// Vraies photographies de galaxies, nébuleuses et amas (collection de Stellarium : Adam Block,
// ESO, Hubble, DSS, SDSS, astrophotographes amateurs…). Chaque image est placée exactement sur
// le ciel par les coordonnées de ses 4 coins. Elles ne sont téléchargées qu'au moment où l'objet
// devient assez grand à l'écran, puis gardées en mémoire (au plus MAX_LOADED à la fois).
import * as THREE from 'three';
import { SKY_GLSL, skyUniforms } from './common.js';
import { SKY_R } from './stars.js';
import { radecToLocal } from '../astro.js';

const MAX_LOADED = 60;
const R = SKY_R * 0.984;

export class Photos {
  async load(base) {
    const d = await fetch(base + 'data/nebulae.json').then((r) => r.json());
    this.base = d.base;
    this.group = new THREE.Group();
    this.group.renderOrder = 2;
    this.loader = new THREE.TextureLoader();
    this.loader.setCrossOrigin('anonymous');
    this.tiles = d.tiles.map((t) => {
      const corners = t.c.map(([ra, dec]) => radecToLocal(((ra % 360) + 360) % 360, dec));
      const center = corners.reduce((a, v) => a.add(v), new THREE.Vector3()).normalize();
      const radius = Math.max(...corners.map((v) => v.angleTo(center)));
      return { ...t, corners, center, radius, mesh: null, state: 'idle', alpha: 0, used: 0 };
    });
    // mosaïques (plusieurs photos jointives pour un même objet) : bords droits ; sinon bords ronds estompés
    const count = new Map(); for (const t of this.tiles) count.set(t.n, (count.get(t.n) || 0) + 1);
    for (const t of this.tiles) t.mosaic = count.get(t.n) > 1;
    // diamètre de l'objet entier (toutes ses photos)
    const grp = new Map(); for (const t of this.tiles) { const g = t.n || t.u; if (!grp.has(g)) grp.set(g, []); grp.get(g).push(t); }
    for (const l of grp.values()) { const c = l.reduce((a, t) => a.add(t.center), new THREE.Vector3()).normalize(), D = 2 * Math.max(...l.map((t) => t.center.angleTo(c) + t.radius * 0.7)); for (const t of l) t.size = D; }
    this.byKey = new Map();
    for (const t of this.tiles) if (t.k) { if (!this.byKey.has(t.k)) this.byKey.set(t.k, []); this.byKey.get(t.k).push(t); }
    this.loaded = 0;
    this.clock = 0;
    return this;
  }

  makeMesh(t, tex) {
    // quadrilatère subdivisé posé sur la sphère céleste
    const N = t.radius > 0.05 ? 10 : 3;
    const pos = [], uv = [], idx = [];
    const [c0, c1, c2, c3] = t.corners; // (0,0) (1,0) (1,1) (0,1)
    const v = new THREE.Vector3();
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const u = i / N, w = j / N;
      v.set(0, 0, 0)
        .addScaledVector(c0, (1 - u) * (1 - w)).addScaledVector(c1, u * (1 - w))
        .addScaledVector(c2, u * w).addScaledVector(c3, (1 - u) * w).normalize().multiplyScalar(R);
      pos.push(v.x, v.y, v.z); uv.push(u, w);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, e = c + 1;
      idx.push(a, b, c, b, e, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...skyUniforms, map: { value: tex }, uAlpha: { value: 0 }, uHi: { value: 0 }, uDim: { value: 1 }, uMaxB: { value: t.mb }, uSize: { value: t.size }, uRound: { value: t.mosaic ? 0 : 1 } },
      vertexShader: `${SKY_GLSL}
        uniform float uMaxB; uniform float uSize; varying float vK; varying vec2 vUv; varying float vVis; varying vec3 vW;
        void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vec3 d = normalize(w.xyz); vW = w.xyz;
          vK = photoK(uSize);
          float B = skyB(d) * uSkyDim;
          float skyMag = 26.33 - 2.5 * log(max(B, 0.05)) / log(10.0);
          // contraste avec le fond du ciel (pollution lumineuse, Lune, crépuscule)
          vVis = clamp((skyMag - uMaxB + 8.0) / 6.0, 0.15, 1.0) * pow(10.0, -0.4 * extinction(d));
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform sampler2D map; uniform float uAlpha; uniform float uHi; uniform float uDim; varying float vK; uniform float uRound; uniform vec4 uOcc; varying vec2 vUv; varying float vVis; varying vec3 vW;
        void main(){ if (dot(normalize(vW), uOcc.xyz) > uOcc.w) discard; // derrière le disque du Soleil
          vec3 c = texture2D(map, vUv).rgb;
          c = pow(c, vec3(0.8)) * 1.45; // éclairci
          // bords adoucis pour que l'image se fonde dans le ciel : en disque estompé (photo isolée)
          // ou juste sur les bords (mosaïque, pour que les photos voisines se raccordent)
          vec2 e = min(vUv, 1.0 - vUv); float edge = smoothstep(0.0, 0.08, min(e.x, e.y));
          if (uRound > 0.5) { float r = length(vUv - 0.5) * 2.0; edge = 1.0 - smoothstep(0.55, 1.0, r); edge *= edge; }
          float k = vK * vVis;
          if (uHi > 0.5) k = max(k, 1.0); // objet verrouillé : bien visible quel que soit le réglage, sans brûler les détails
          gl_FragColor = vec4(c * k * uAlpha * edge * uDim, 1.0); }`,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    m.frustumCulled = false;
    m.renderOrder = 2.5;
    return m;
  }

  request(t) {
    if (t.state !== 'idle' || this.loaded >= MAX_LOADED + 8) return;
    t.state = 'loading';
    this.loader.load(this.base + t.u, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      t.mesh = this.makeMesh(t, tex);
      this.group.add(t.mesh);
      t.state = 'ready';
      this.loaded++;
    }, undefined, () => { t.state = 'error'; });
  }

  evict() {
    if (this.loaded <= MAX_LOADED) return;
    const ready = this.tiles.filter((t) => t.state === 'ready' && t.alpha === 0).sort((a, b) => a.used - b.used);
    for (const t of ready.slice(0, this.loaded - MAX_LOADED)) {
      this.group.remove(t.mesh);
      t.mesh.geometry.dispose(); t.mesh.material.uniforms.map.value.dispose(); t.mesh.material.dispose();
      t.mesh = null; t.state = 'idle'; this.loaded--;
    }
  }

  // viewDirLocal : direction de la vue dans le repère céleste local ; fovRad, viewportH : pour la taille à l'écran
  update(dt, { viewDirLocal, fovRad, viewportH, on: onAll, only }) {
    this.clock += dt;
    const pxPerRad = viewportH / fovRad;
    const visLimit = fovRad * 0.9;
    const now = performance.now();
    for (const t of this.tiles) {
      let want = 0;
      const on = onAll < 1 && only && only(t) ? 1 : onAll; // photo de l'objet demandé, même si les photos sont décochées
      if (on > 0) {
        const sizePx = t.radius * 2 * pxPerRad;
        const off = t.center.angleTo(viewDirLocal) - t.radius;
        if (off < visLimit && sizePx > 18) {
          want = THREE.MathUtils.smoothstep(sizePx, 18, 60) * on;
          if (t.state === 'idle') this.request(t);
          t.used = now;
        }
      }
      if (t.state === 'ready') {
        t.alpha += THREE.MathUtils.clamp(want - t.alpha, -dt * 1.5, dt * 1.5);
        if (t.alpha < 0.002) t.alpha = 0;
        t.mesh.visible = t.alpha > 0;
        t.mesh.material.uniforms.uAlpha.value = t.alpha;
      }
    }
    if (this.clock > 2) { this.clock = 0; this.evict(); }
  }

  // opacité de la photo d'un objet de notre catalogue (pour effacer son dessin procédural)
  photoAlpha(o) {
    const list = this.byKey.get(o.id) || (o.ngc && this.byKey.get(o.ngc.replace(/\s+/g, ' '))) || null;
    if (!list) return 0;
    return Math.max(...list.map((t) => (t.state === 'ready' ? t.alpha : 0)));
  }
}
