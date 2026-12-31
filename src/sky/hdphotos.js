// Photos haute définition (Hubble, Euclid, ESO, James Webb, DESI, DSS…) : relevés « HiPS » du CDS de
// Strasbourg, découpés en tuiles HEALPix. Rien n'est inclus dans le logiciel : en zoomant sur un objet de
// data/hd.json (choisis un par un, tools/hd-photos.md), seules les tuiles visibles sont téléchargées, à la finesse de l'écran.
import * as THREE from 'three';
import { SKY_GLSL, skyUniforms } from './common.js';
import { SKY_R } from './stars.js';
import { radecToLocal } from '../astro.js';

const HOSTS = ['https://alasky.cds.unistra.fr/', 'https://alaskybis.cds.unistra.fr/'];
const R = SKY_R * 0.984, KEEP = 90, MAX = 44, PARALLEL = 6;
const JR = [2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4], JP = [1, 3, 5, 7, 0, 2, 4, 6, 1, 3, 5, 7];

// point (x, y ∈ [0, 1]) d'une face HEALPix → direction (repère local three)
function healpix(f, x, y) {
  const j = JR[f] - x - y;
  let nr = 1, z, s;
  if (j < 1) { nr = j; const e = nr * nr / 3; z = 1 - e; s = Math.sqrt(e * (2 - e)); }
  else if (j > 3) { nr = 4 - j; const e = nr * nr / 3; z = e - 1; s = Math.sqrt(e * (2 - e)); }
  else { z = (2 - j) * 2 / 3; s = Math.sqrt(1 - z * z); }
  const p = nr > 1e-12 ? Math.PI / 4 * (JP[f] * nr + x - y) / nr : 0;
  return new THREE.Vector3(s * Math.cos(p), z, -s * Math.sin(p));
}

// Carré rouge (MWC 922) : dessin d'après l'image infrarouge de P. Tuthill et J. Lloyd (Palomar et Keck, 2007) :
// losange aux quatre pointes effilées, cœur orangé, croix blanche et fins barreaux. Une unité = 11,5″.
function redSquare() {
  const N = 640, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'), im = g.createImageData(N, N), G = (x, s) => Math.exp(-x * x / (2 * s * s));
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const T = [[0.75, 0.085], [0.04, 0.68], [-0.71, -0.055], [-0.035, -0.70]]; // pointes : droite, bas, gauche, haut
  const RAMP = [[0, 0, 0, 0], [0.18, 70, 3, 0], [0.4, 165, 22, 4], [0.6, 235, 85, 12], [0.78, 255, 165, 45], [0.92, 255, 235, 170], [1, 255, 255, 255]];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / N * 2 - 1, y = j / N * 2 - 1, r = Math.hypot(x, y);
    // secteur entre deux pointes : (a, b) = coordonnées le long de chacune ; a + b = 1 sur le côté du losange
    let a = 0, b = 0, q = 0;
    for (let k = 0; k < 4; k++) {
      const [ax, ay] = T[k], [bx, by] = T[(k + 1) % 4], d = ax * by - ay * bx, u = (x * by - y * bx) / d, v = (ax * y - ay * x) / d;
      if (u >= 0 && v >= 0) { a = u; b = v; q = k; break; }
    }
    const e = a + b + 0.1 * Math.min(a, b), arm = Math.min(a, b) * 0.7, long = Math.max(a, b); // côtés un peu creusés
    const inn = e / 0.4, cone = q % 2;
    let f = 0.36 * (1 - sm(0.5, 1.02, e)) * (0.62 + 0.38 * G(e - 0.5, 0.35));
    f += 0.13 * G(arm, 0.012 + 0.02 * long) * (1 - sm(0.8, 1.02, long));                                  // arêtes, jusqu'aux pointes
    for (const c of [0.5, 0.6, 0.7, 0.8, 0.9]) f += 0.035 * G(a + b - c, 0.007) * (cone ? 1 : 0.35);         // barreaux
    f += 0.36 * (1 - sm(0.86, 1.1, inn)) + 0.1 * G(inn - 0.95, 0.07);                                    // losange intérieur
    f += 0.4 * G(arm, 0.007) * (1 - sm(0.1, 0.42, long)) + 0.55 * G(r, 0.035) + 0.12 * G(r, 0.12);        // croix et étoile
    f = Math.min(1, f); let k = 1; while (f > RAMP[k][0]) k++;
    const A = RAMP[k - 1], B = RAMP[k], w = (f - A[0]) / (B[0] - A[0]), o = (j * N + i) * 4;
    for (let c = 0; c < 3; c++) im.data[o + c] = A[c + 1] + (B[c + 1] - A[c + 1]) * w;
    im.data[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return new THREE.CanvasTexture(cv);
}

export class HdPhotos {
  async load(base) {
    const d = await fetch(base + 'data/hd.json').then((r) => r.json());
    this.src = d.sources;
    this.list = d.objects.map(([s, ra, dec, r, name, alias, info, black, tour]) => ({ s, black, tour, name, alias, info, r: r * Math.PI / 180, dir: radecToLocal(ra, dec), a: 0, tiles: new Map() }));
    this.group = new THREE.Group(); this.group.renderOrder = 2; // même rang que les anciennes photos : les tuiles passent dessus
    this.loader = new THREE.TextureLoader(); this.loader.setCrossOrigin('anonymous');
    this.count = 0; this.pending = 0; this.progress = { done: 0, total: 0 }; this.credit = '';
    return this;
  }

  // tuiles d'ordre k qui touchent le cône (dir, ang) et l'objet
  cover(o, k, dir, ang) {
    const out = [], walk = (f, l, ix, iy) => {
      const n = 2 ** l, c = healpix(f, (ix + 0.5) / n, (iy + 0.5) / n), a = c.angleTo(dir);
      const rad = l < 3 ? 1.2 / n : 1.04 * Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => c.angleTo(healpix(f, (ix + i) / n, (iy + j) / n))));
      if (l && (a > ang + rad || c.angleTo(o.dir) > o.r + rad)) return;
      if (l === k) { out.push({ f, k, ix, iy, c, a }); return; }
      for (let q = 0; q < 4; q++) walk(f, l + 1, ix * 2 + (q & 1), iy * 2 + (q >> 1));
    };
    for (let f = 0; f < 12; f++) walk(f, 0, 0, 0);
    return out;
  }

  request(o, t) {
    const S = this.src[o.s]; let p = 0;
    for (let b = t.k - 1; b >= 0; b--) p = p * 4 + (Math.floor(t.ix / 2 ** b) % 2) + 2 * (Math.floor(t.iy / 2 ** b) % 2);
    p += t.f * 4 ** t.k;
    t.state = 'loading'; this.pending++;
    const go = (h) => this.loader.load(`${HOSTS[h]}${S.path}/Norder${t.k}/Dir${Math.floor(p / 10000) * 10000}/Npix${p}.${S.ext}`, (tex) => {
      this.pending--; if (!h) this.alive = true; // (le serveur principal répond : une tuile absente est hors de l'image)
      if (t.dead) { tex.dispose(); return; }
      tex.colorSpace = THREE.NoColorSpace; tex.premultiplyAlpha = true; tex.anisotropy = 4;
      this.build(o, t, tex); t.state = 'ready';
    }, undefined, () => {
      if (h + 1 < HOSTS.length && !t.dead && !this.alive) { go(h + 1); return; } // serveur miroir
      this.pending--; t.state = 'none'; t.retry = performance.now() + 120000; // (hors de l'image, ou réseau coupé)
    });
    go(0);
  }

  build(o, t, tex) {
    const N = t.k < 6 ? 8 : t.k < 9 ? 4 : 2, n = 2 ** t.k, S = this.src[o.s], pos = [], uv = [], q = [], idx = [];
    // écran du télescope : positions relatives au centre de la tuile, en double précision (sinon l'image tremble)
    const c = t.c.clone().multiplyScalar(R), ax = new THREE.Vector3(0, 1, 0).cross(o.dir).normalize(), ay = o.dir.clone().cross(ax);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const v = t.quad ? o.dir.clone().addScaledVector(ax, (1 - 2 * j / N) * o.r).addScaledVector(ay, (1 - 2 * i / N) * o.r).normalize() : healpix(t.f, (t.ix + i / N) / n, (t.iy + j / N) / n), e = v.clone().sub(o.dir);
      q.push(e.dot(ax) / o.r, e.dot(ay) / o.r);
      v.multiplyScalar(R).sub(c); pos.push(v.x, v.y, v.z); uv.push(j / N, 1 - i / N);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 2)); g.setIndex(idx);
    const m = t.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...skyUniforms, map: { value: tex }, uAlpha: { value: 0 }, uHi: { value: 0 }, uSize: { value: o.r * 2 }, uGain: { value: S.gain || 1 }, uBlack: { value: o.black || 0 } },
      vertexShader: `${SKY_GLSL}
        attribute vec2 aQ; uniform float uSize; varying float vK; varying vec2 vUv; varying vec2 vQ; varying float vVis; varying vec3 vW;
        void main(){ vUv = uv; vQ = aQ; vW = (modelMatrix * vec4(position, 1.0)).xyz; vec3 d = normalize(vW);
          vK = photoK(uSize);
          float skyMag = 26.33 - 2.5 * log(max(skyB(d) * uSkyDim, 0.05)) / log(10.0);
          vVis = clamp((skyMag - 5.0) / 6.0, 0.15, 1.0) * pow(10.0, -0.4 * extinction(d));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D map; uniform float uAlpha; uniform float uHi; uniform float uGain; uniform float uBlack; uniform vec4 uOcc;
        varying float vK; varying vec2 vUv; varying vec2 vQ; varying float vVis; varying vec3 vW;
        void main(){ if (dot(normalize(vW), uOcc.xyz) > uOcc.w) discard; // derrière le disque du Soleil
          vec4 c = texture2D(map, vUv);
          float m = uAlpha * (1.0 - smoothstep(0.72, 1.0, length(vQ))), k = vK * vVis; // bord fondu dans le ciel
          if (uHi > 0.5) k = max(k, 1.0);
          gl_FragColor = vec4(max(c.rgb - uBlack * c.a, 0.0) * uGain * k * m, c.a * m); }`,
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendEquation: o.black ? THREE.MaxEquation : THREE.AddEquation,
    }));
    m.position.copy(c); m.frustumCulled = false;
    m.renderOrder = 2.6 + (S.z || 0) * 0.02 + t.k * 0.001; // les tuiles fines couvrent les grossières
    t.a = 0; this.group.add(m); this.count++;
  }

  drop(o, key, t) {
    t.dead = true; o.tiles.delete(key);
    if (t.mesh) { this.group.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh.material.uniforms.map.value.dispose(); t.mesh.material.dispose(); this.count--; }
  }

  update(dt, { viewDirLocal: V, fovRad, viewportH, on, only, src, mute }) {
    const px = fovRad / viewportH, half = fovRad * 0.75, now = performance.now();
    let done = 0, total = 0; const cr = new Set(), all = [];
    // (balade : une grande image qui entoure le petit objet montré ne s'affiche pas)
    const least = src && only ? Math.min(...this.list.filter((o) => o.s === src && only(o)).map((o) => o.r)) : 0;
    for (const o of this.list) {
      const near = o.dir.angleTo(V) < o.r + half, size = 2 * o.r / px;
      // balade d'une seule source (src) : ses images seulement ; « tour » : images réservées à ces balades
      const w = near && (src ? o.s === src && !(only && o.r > least * 4 && only(o)) : !o.tour) && (on > 0 || (only && only(o))) ? (only && only(o) ? THREE.MathUtils.smoothstep(size, 40, 90) : THREE.MathUtils.smoothstep(size, 150, 250)) : 0;
      if (!w && !o.a && !o.tiles.size) continue;
      const veil = mute ? mute(o) : 0; // une photo entière de l'ESO recouvre l'assemblage
      o.a += THREE.MathUtils.clamp(w - o.a, -dt * 1.5, dt * 1.5); if (o.a < 0.002) o.a = 0;
      if (this.src[o.s].draw) { // dessin (aucune photo libre) : une seule image, faite ici
        const key = 'd'; let e = o.tiles.get(key);
        if (!e) { e = { k: 0, c: o.dir.clone(), quad: true, state: 'ready' }; o.tiles.set(key, e); this.build(o, e, redSquare()); this.count--; }
        e.a = 1; e.mesh.visible = o.a > 0; e.mesh.material.uniforms.uAlpha.value = o.a; e.mesh.material.uniforms.uHi.value = only && only(o) ? 1 : 0;
        if (w) cr.add(this.src[o.s].credit);
        continue;
      }
      const keep = new Set(), d0 = done, t0 = total;
      if (w && veil < 0.99) {
        const S = this.src[o.s], k = THREE.MathUtils.clamp(Math.ceil(Math.log2(1.0233 / (512 * (window.devicePixelRatio > 1.5 ? 2 : 1.6) * px))), 3, S.order);
        // une vue d'ensemble grossière d'abord, puis les détails, du centre vers les bords
        const lists = [this.cover(o, Math.max(3, k - 2), V, half), this.cover(o, k, V, half).sort((a, b) => a.a - b.a).slice(0, MAX)];
        for (const t of lists.flat()) {
          const key = `${t.k}/${t.f}/${t.ix}/${t.iy}`; if (keep.has(key)) continue;
          // les détails attendent la tuile grossière qui les contient ; si elle n'existe pas, il n'y a rien à charger
          const up = t.k - Math.max(3, k - 2), pa = up > 0 && o.tiles.get(`${t.k - up}/${t.f}/${t.ix >> up}/${t.iy >> up}`);
          if (up > 0 && (!pa || pa.state !== 'ready')) { if (!pa || pa.state === 'loading') total++; continue; }
          keep.add(key);
          let e = o.tiles.get(key);
          if (e && e.state === 'none' && now > e.retry) { o.tiles.delete(key); e = null; }
          if (!e) { if (this.pending >= PARALLEL) { total++; continue; } o.tiles.set(key, e = t); this.request(o, e); }
          e.used = now; total++; if (e.state !== 'loading') done++;
          if (e.state === 'ready' && veil < 0.9) cr.add(S.credit);
        }
      }
      const hi = only && only(o) ? 1 : 0; o.shown = 0;
      for (const [key, t] of o.tiles) {
        if (t.mesh) {
          t.a = Math.min(1, t.a + dt * 2.5);
          // (les tuiles du zoom précédent restent affichées jusqu'à l'arrivée des nouvelles, puis en mémoire, cachées)
          const show = o.a > 0 && (keep.has(key) || !w || done - d0 < total - t0); t.mesh.visible = show; if (show) o.shown = Math.max(o.shown, t.a * o.a);
          t.mesh.material.uniforms.uAlpha.value = t.a * o.a * (1 - veil); t.mesh.material.uniforms.uHi.value = hi;
        }
        if (t.state !== 'loading' && !keep.has(key)) all.push([t.used, o, key, t]);
      }
    }
    if (this.count > KEEP) { all.sort((a, b) => a[0] - b[0]); for (const [, o, key, t] of all.slice(0, this.count - KEEP)) this.drop(o, key, t); }
    this.progress = { done, total }; this.credit = [...cr].join(' · ');
  }
}
