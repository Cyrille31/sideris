// Photos de l'ESO (archive « Nébuleuses ») : data/eso.json donne la place de chacune dans le ciel (vérifiée sur les
// étoiles, tools/hd/eso-archive.md). L'image vient du site de l'ESO, seulement quand elle est assez grande à l'écran, et
// par paliers (700, 1280 puis 4000 pixels). Une seule photo par endroit : la mieux adaptée au zoom, ou celle choisie.
import * as THREE from 'three';
import { SKY_GLSL, skyUniforms } from './common.js';
import { SKY_R } from './stars.js';
import { radecToLocal } from '../astro.js';

const CDN = 'https://cdn.eso.org/images/', D = Math.PI / 180, R = SKY_R * 0.983, KEEP = 7;
const SIZES = [['thumb700x', 700], ['screen', 1280]];

export class EsoPhotos {
  async load(base) {
    const d = await fetch(base + 'data/eso.json').then((r) => r.json());
    this.list = d.map(([id, ra, dec, fw, fh, rot, w, big, auto, title, name, credit]) => {
      const dir = radecToLocal(ra, dec), east = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), north = dir.clone().cross(east);
      const c = Math.cos(rot * D), s = Math.sin(rot * D); // nord à « rot » degrés à gauche de la verticale
      return { id, dir, w, big, auto, title, name, credit, fw: fw * D, fh: fh * D, r: Math.max(fw, fh) * D / 2, a: 0, lv: -1,
        right: east.clone().multiplyScalar(-c).addScaledVector(north, -s), up: north.clone().multiplyScalar(c).addScaledVector(east, -s) };
    });
    this.group = new THREE.Group(); this.group.renderOrder = 2;
    this.loader = new THREE.TextureLoader(); this.loader.setCrossOrigin('anonymous');
    this.active = []; this.pin = null; this.clock = 1; this.pending = 0; this.credit = ''; this.main = null;
    return this;
  }

  get(id) { return this.list.find((o) => o.id === id); }

  // la direction d (repère local) est-elle dans la photo ? (marge : 1 = bord exact)
  holds(o, d, k = 1) {
    const z = d.dot(o.dir); if (z <= 0) return false;
    return Math.abs(d.dot(o.right) / z) < Math.tan(o.fw / 2) * k && Math.abs(d.dot(o.up) / z) < Math.tan(o.fh / 2) * k;
  }

  // photos d'un même endroit, de la plus large à la plus serrée
  at(d) { return this.list.filter((o) => this.holds(o, d, 0.9)).sort((a, b) => b.r - a.r); }

  build(o) {
    const N = 10, p = [], uv = [], idx = [], c = o.dir.clone().multiplyScalar(R), tx = Math.tan(o.fw / 2), ty = Math.tan(o.fh / 2);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const v = o.dir.clone().addScaledVector(o.right, (2 * i / N - 1) * tx).addScaledVector(o.up, (2 * j / N - 1) * ty).normalize().multiplyScalar(R).sub(c);
      p.push(v.x, v.y, v.z); uv.push(i / N, j / N);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = o.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...skyUniforms, map: { value: null }, uAlpha: { value: 0 }, uHi: { value: 0 }, uSize: { value: o.r * 2 }, uAsp: { value: new THREE.Vector2(o.fw / (2 * o.r), o.fh / (2 * o.r)) } },
      vertexShader: `${SKY_GLSL}
        uniform float uSize; varying float vK; varying vec2 vUv; varying float vVis; varying vec3 vW;
        void main(){ vUv = uv; vW = (modelMatrix * vec4(position, 1.0)).xyz; vec3 d = normalize(vW); vK = photoK(uSize);
          float skyMag = 26.33 - 2.5 * log(max(skyB(d) * uSkyDim, 0.05)) / log(10.0);
          vVis = clamp((skyMag - 5.0) / 6.0, 0.15, 1.0) * pow(10.0, -0.4 * extinction(d));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D map; uniform float uAlpha; uniform float uHi; uniform vec2 uAsp; uniform vec4 uOcc;
        varying float vK; varying vec2 vUv; varying float vVis; varying vec3 vW;
        void main(){ if (dot(normalize(vW), uOcc.xyz) > uOcc.w) discard; // derrière le disque du Soleil
          vec2 e = min(vUv, 1.0 - vUv) * uAsp; // distance aux bords : la photo se fond dans le ciel, coins arrondis
          vec2 q = max(0.13 - e, 0.0); float m = uAlpha * (1.0 - smoothstep(0.0, 0.13, length(q)));
          float k = vK * vVis; if (uHi > 0.5) k = max(k, 1.0);
          gl_FragColor = vec4(texture2D(map, vUv).rgb * k * m, m); }`,
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    m.position.copy(c); m.frustumCulled = false; m.visible = false; this.group.add(m);
  }

  fetch(o, lv) {
    if (o.busy || (o.fail && performance.now() < o.fail)) return;
    o.busy = true; this.pending++;
    const dir = lv < 2 ? SIZES[lv][0] : o.big === 2 ? 'publicationjpg' : 'large';
    this.loader.load(`${CDN}${dir}/${o.id}.jpg`, (t) => {
      o.busy = false; this.pending--;
      t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
      if (!o.mesh) this.build(o);
      const u = o.mesh.material.uniforms.map; if (u.value) u.value.dispose();
      u.value = t; o.lv = lv;
    }, undefined, () => { o.busy = false; this.pending--; o.fail = performance.now() + 60000; if (lv === 2) o.big = 0; });
  }

  drop(o) {
    if (!o.mesh) return;
    this.group.remove(o.mesh); const u = o.mesh.material.uniforms.map.value; if (u) u.dispose();
    o.mesh.geometry.dispose(); o.mesh.material.dispose(); o.mesh = null; o.lv = -1; o.a = 0;
  }

  // V : centre de la vue ; focus : direction de l'objet verrouillé ; busyAt(o) : une photo d'un autre télescope occupe déjà la place
  choose(V, half, px, minPx, focus, busyAt) {
    const c = [];
    for (const o of this.list) {
      const near = o.dir.angleTo(V); if (near > half + o.r) continue;
      const s = 2 * o.r / px, pin = o === this.pin; if (s < (pin || (focus && this.holds(o, focus)) ? 40 : 170)) continue;
      if (!pin && (!o.auto || busyAt(o))) continue;
      const q = s / minPx, f = focus && this.holds(o, focus, 0.8) ? o.dir.angleTo(focus) / o.r : near / half * 0.8 + 0.5;
      // (une photo plus large que l'écran vaut mieux qu'une petite vignette ; celle déjà affichée est préférée)
      c.push([pin ? -99 : Math.abs(Math.log(q / 0.95)) * (q > 1 ? 0.9 : 1.1) + f * 0.7 - Math.min(1, o.w / 4000) * 0.35 - (this.active.includes(o) ? 0.45 : 0) - (o.auto > 1 ? 0.6 : 0), o]);
    }
    c.sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const [, o] of c) { if (out.length > 3) break; if (out.every((x) => x.dir.angleTo(o.dir) > (x.r + o.r) * 0.95)) out.push(o); }
    this.active = out;
  }

  update(dt, { viewDirLocal: V, fovRad, viewportH, minPx, on, focus, busyAt }) {
    const px = fovRad / viewportH, half = fovRad * 0.6;
    if ((this.clock += dt) > 0.2) { this.clock = 0; if (on > 0) this.choose(V, half, px, minPx, focus, busyAt); else this.active = []; }
    const dpr = Math.min(2, window.devicePixelRatio || 1), cr = new Set(); let main = null;
    for (const o of this.list) {
      const act = this.active.includes(o); if (!act && !o.mesh) continue;
      if (act) {
        const s = 2 * o.r / px * dpr; o.used = performance.now();
        const want = s > 1500 && o.big && o.w > 1400 ? 2 : s > 760 && o.w > 750 ? 1 : 0;
        if (o.lv < 0) this.fetch(o, 0); else if (want > o.lv) this.fetch(o, want);
      }
      if (!o.mesh) continue;
      const w = act ? on : 0; o.a += THREE.MathUtils.clamp(w - o.a, -dt * 1.6, dt * 1.6); if (o.a < 0.002) o.a = 0;
      const u = o.mesh.material.uniforms; o.mesh.visible = o.a > 0; u.uAlpha.value = o.a; u.uHi.value = o === this.pin || (focus && this.holds(o, focus)) ? 1 : 0;
      o.mesh.renderOrder = 2.75 + (act ? 0.05 : 0) - o.r * 0.01;
      if (act && o.a > 0.3) { cr.add(o.credit); if (!main || o === this.pin || o.dir.angleTo(V) < main.dir.angleTo(V)) main = this.pin && main === this.pin ? main : o; }
    }
    const old = this.list.filter((o) => o.mesh && !o.a && !this.active.includes(o));
    if (old.length > KEEP) { old.sort((a, b) => a.used - b.used); for (const o of old.slice(0, old.length - KEEP)) this.drop(o); }
    this.credit = [...cr].join(' · '); this.main = main;
  }

  // une photo de l'ESO recouvre-t-elle cet objet (centre c) ?
  covers(c) { return Math.max(0, ...this.active.filter((o) => o.a > 0 && this.holds(o, c)).map((o) => o.a)); }
}
