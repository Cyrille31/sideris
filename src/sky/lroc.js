// Lune en très haute résolution : images de la sonde LRO (NASA/GSFC/Arizona State University).
// Source principale : les tuiles précalculées de Lunar QuickMap (Applied Coherent Technology / LROC),
// 512 × 512 pixels, réparties sur un réseau de diffusion : 0,1 à 2 s par tuile, jusqu'à 0,5 m par pixel.
// Secours, si QuickMap ne répond pas : le serveur Lunaserv, qui calcule chaque image à la demande (lent).
//  - niveau A : toute la face visible en 2048 × 2048 dès que la Lune est assez grande à l'écran ;
//  - tuiles : uniquement la zone regardée, à la résolution de l'écran.
import * as THREE from 'three';
import { RELIEF_GLSL } from './common.js';

const WMS0 = 'https://wms.im-ldi.com/?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&STYLES=&SRS=EPSG:4326&FORMAT=image/jpeg&LAYERS=';
// base : mosaïque WAC globale (toute la Lune, face cachée comprise, 100 m/pixel) ;
// très forts zooms : images NAC (caméra haute résolution, ~0,5 à 1,5 m/pixel) là où elles existent
const WAC = WMS0 + 'luna_wac_global';
// face visible : mosaïque « Nearside no-slew » (24 000 × 24 000 pixels), servie beaucoup plus vite
const NEAR = WMS0 + 'luna_wac_nearside_noslew';
const NAC = WMS0 + 'luna_pds_nac_stamp';
// QuickMap : mosaïque WAC, puis images NAC et mosaïques NAC là où elles existent. Tuile z/x/y : 360/2^z degrés,
// origine à −180° de longitude et +90° de latitude.
const QM = 'https://lroc-tiles.quickmap.io/tiles/wac_nac_nacroi/lunar-fulleqc/';
const NAC_LEVEL = 9;  // secours : tuiles de moins de 0,4° (512 px) demandées en images NAC
const MAX_LEVEL = 16; // 0,16 m par pixel : les pixels des images NAC (≈ 0,5 m) y sont entiers
const D2R = Math.PI / 180;
export const WAC_GAIN = 7.5;
const QM_GAIN = 6.4;
const MOON_KM = 1737.4;
const TILE = 512;      // côté des tuiles (pixels)
const MAX_TILES = 160; // mémoire : au plus 160 tuiles de 512 px

// Les images WAC sont des réflectances brutes, très sombres (moyenne ~35/255) : on les étire pour retrouver
// la luminosité de la Lune vue à l'œil. Les images NAC, d'exposition variable, sont normalisées une à une.
const TARGET = 0.16; // luminosité moyenne visée (linéaire), celle de la carte de base
// Téléchargement avec délai maximal : un serveur qui ne répond pas ne bloque plus la file d'attente
// (la tuile est redemandée au passage suivant).
function loadTex(url, measure = false, timeoutMs = 15000, ctl = new AbortController()) {
  const tm = setTimeout(() => ctl.abort(), timeoutMs);
  return fetch(url, { signal: ctl.signal, mode: 'cors' })
    .then((r) => { if (!r.ok || !/image/.test(r.headers.get('content-type') || 'image')) throw new Error('tuile'); return r.blob(); })
    .then((b) => new Promise((ok, ko) => {
      const img = new Image(), u = URL.createObjectURL(b);
      img.onload = () => { URL.revokeObjectURL(u); ok(img); };
      img.onerror = () => { URL.revokeObjectURL(u); ko(new Error('image')); };
      img.src = u;
    }))
    .finally(() => clearTimeout(tm))
    .then((img) => {
      const t = new THREE.Texture(img);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.needsUpdate = true;
      if (measure) {
        try {
          const c = document.createElement('canvas'); c.width = c.height = 24;
          const g = c.getContext('2d'); g.drawImage(img, 0, 0, 24, 24);
          const d = g.getImageData(0, 0, 24, 24).data;
          let sum = 0, n = 0;
          for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i + 1] + d[i + 2]) / 765; if (v > 0.01 && v < 0.985) { sum += Math.pow(v, 2.2); n++; } }
          t.userData.meanLin = n ? sum / n : 0;
        } catch (e) { /* pas de mesure possible */ }
      }
      return t;
    });
}

export class MoonHiRes {
  constructor(app) {
    this.app = app;
    this.clock = 0;
    this.A = { state: 'idle', on: 0 };
    this.uFull = { value: 0 };
    this.B = { state: 'idle', on: 0, box: null, pending: null, stableT: 0 };
  }

  update(dt, { fovRad, viewportW, viewportH }) {
    const app = this.app, mesh = app.bodies.meshes.Moon, b = app.sky.bodies.Moon;
    const u = mesh.material.uniforms;
    if (!b || !mesh.visible) { u.uOnA.value = u.uOnB.value = 0; this.progress = null; return; }
    const diskPx = b.angRadius * 2 * (viewportH / fovRad);
    // la Lune est-elle dans la vue ? (le sablier n'apparaît que dans ce cas)
    this.inView = new THREE.Vector3(0, 0, -1).applyQuaternion(app.qView).angleTo(app.sky.localToWorldDir(b.local)) < fovRad * 0.9 + b.angRadius;
    // niveau A
    if (diskPx > 350 && this.A.state === 'idle') {
      this.A.state = 'loading';
      this.loadNearSide().then((t) => {
        u.uHiA.value = t; u.uBoxA.value.set(-90 * D2R, -90 * D2R, 90 * D2R, 90 * D2R); this.A.state = 'ready';
      }).catch(() => { this.A.state = 'wait'; setTimeout(() => { this.A.state = 'idle'; }, 5000); }); // réessai plus tard
    }
    // Lune plus grande que l'écran : on montre la photo pleinement éclairée (même à la nouvelle lune)
    const globe = app.globe && (app.globe.on || (app.tours && app.tours.tour && app.tours.tour.lunar)); // globe 3D : toujours éclairé, tuiles partout (face cachée comprise)
    const fullT = globe ? 1 : THREE.MathUtils.smoothstep(diskPx / Math.max(viewportW, viewportH), 0.95, 1.4);
    this.uFull.value += THREE.MathUtils.clamp(fullT - this.uFull.value, -dt * 1.5, dt * 1.5);
    u.uFullLit.value = this.uFull.value;
    if (this.A.state === 'ready') this.A.on += THREE.MathUtils.clamp((diskPx > 300 ? 1 : 0) - this.A.on, -dt, dt);
    u.uOnA.value = this.A.on;
    // tuiles de détail (comme une carte en ligne) au-delà de la résolution du niveau A
    this.updateTiles(dt, mesh, b, fovRad, viewportH, viewportW);
  }

  // face visible entière : 4 × 4 tuiles QuickMap assemblées (secours : une seule image Lunaserv)
  async loadNearSide() {
    if (!this.qmDown()) {
      try {
        const c = document.createElement('canvas'); c.width = c.height = 4 * TILE;
        const g = c.getContext('2d'), jobs = [];
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++)
          jobs.push(loadTex(`${QM}3/${x + 2}/${y}.jpg`, false, 12000).then((t) => { g.drawImage(t.image, x * TILE, y * TILE); t.dispose(); }));
        await Promise.all(jobs);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
        return t;
      } catch (e) { /* secours ci-dessous */ }
    }
    return loadTex(`${NEAR}&BBOX=-90,-90,90,90&WIDTH=2048&HEIGHT=2048`, false, 30000);
  }

  // page QuickMap centrée sur la zone regardée (null si aucune tuile QuickMap n'est affichée)
  quickMapUrl() {
    if (!this.progress || !this.inView || !this.viewCenter || !this.viewSpan || !this.tiles) return null;
    let on = false;
    for (const t of this.tiles.values()) if (t.qm && t.mesh && t.alpha > 0) { on = true; break; }
    if (!on) return null;
    const [lon, lat] = this.viewCenter, h = this.viewSpan / 2, k = Math.max(3, Math.ceil(-Math.log10(h)) + 2);
    return `https://quickmap.lroc.im-ldi.com/?extent=${[lon - h, lat - h, lon + h, lat + h].map((v) => v.toFixed(k)).join(',')}`;
  }

  // QuickMap muet (plusieurs échecs de suite) : serveur de secours pendant une minute, puis nouvel essai
  qmDown() { return performance.now() < (this.qmUntil || 0); }

  tileMaterial(tex, gain, nac = false, qm = false) {
    const { uLight, uSt, uDp, uDk } = this.app.bodies.meshes.Moon.material.uniforms;
    return new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uLight, uSt, uDp, uDk, uFull: this.uFull, uAlpha: { value: 0 }, uGain: { value: gain }, uNac: { value: nac ? 1 : 0 }, uQm: { value: qm ? 1 : 0 }, uC: { value: new THREE.Vector3() } },
      vertexShader: `${RELIEF_GLSL} uniform vec3 uC; varying vec2 vUv; varying vec3 vN; varying vec3 vW;
        void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * (uC + position)); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = relief(projectionMatrix * (modelViewMatrix * vec4(position, 1.0)), mat3(modelMatrix) * (uC + position)); } // modelView calculée en double précision : pas de tremblement aux très forts zooms`,
      fragmentShader: `uniform sampler2D map; uniform vec3 uLight; uniform float uAlpha; uniform float uGain; uniform float uNac; uniform float uQm; uniform float uFull; varying vec2 vUv; varying vec3 vN; varying vec3 vW;
        void main(){
          vec3 h = texture2D(map, vUv).rgb;
          if (h.r + h.g + h.b < 0.0004) discard;
          if (uNac > 0.5 && min(h.r, min(h.g, h.b)) > 0.93) discard; // NAC : zones sans image = blanc
          h *= uGain;
          h = mix(h, h * 1.15 / (1.0 + h * 1.3), uQm); // QuickMap : courbe douce, pas de blancs brûlés
          vec3 n = normalize(vN);
          float mu0 = max(dot(n, normalize(uLight)), 0.0), mu = max(dot(n, normalize(cameraPosition - vW)), 0.0);
          float diff = 2.0 * mu0 / (mu0 + mu + 1e-4) * smoothstep(0.0, 0.08, mu0 + 0.02) * 0.62 + mu0 * 0.4;
          diff = mix(diff, 1.0, uFull);
          vec3 c = h * (diff * 1.15 + 0.02);
          c = mix(c, 0.75 + (c - 0.75) * 0.35, step(0.75, c)); // épaule douce : pas de blancs brûlés
          vec2 e = min(vUv, 1.0 - vUv); float edge = mix(smoothstep(0.0, 0.01, min(e.x, e.y)), 1.0, uQm); // QuickMap : tuiles jointives, sans fondu au bord
          gl_FragColor = vec4(c, uAlpha * edge);
        }`,
      transparent: true, depthTest: false, depthWrite: false,
    });
  }

  tileGeometry(lon0, lat0, lon1, lat1, r) {
    // sommets repérés depuis le centre de la tuile : la carte graphique calcule en simple précision, qui ne suffit
    // plus aux très forts zooms (10 cm près) si l'on part du centre de la Lune
    const cl = (lon0 + lon1) / 2 * D2R, cb = (lat0 + lat1) / 2 * D2R;
    const c = new THREE.Vector3(r * Math.cos(cb) * Math.cos(cl), r * Math.sin(cb), -r * Math.cos(cb) * Math.sin(cl));
    const N = lon1 - lon0 > 10 ? 24 : 8, pos = [], uv = [], idx = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const lon = (lon0 + (lon1 - lon0) * i / N) * D2R, lat = (lat0 + (lat1 - lat0) * j / N) * D2R;
      pos.push(r * Math.cos(lat) * Math.cos(lon) - c.x, r * Math.sin(lat) - c.y, -r * Math.cos(lat) * Math.sin(lon) - c.z);
      uv.push(i / N, j / N);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.userData.c = c;
    return g;
  }

  updateTiles(dt, mesh, b, fovRad, viewportH, viewportW) {
    this.tiles = this.tiles || new Map();
    this.tileClock = (this.tileClock || 0) + dt;
    // pixels d'écran par degré sélénographique
    const pxPerDeg = (viewportH / fovRad) * (MOON_KM * D2R / b.distKm);
    this.viewSpan = Math.min(60, Math.min(viewportW, viewportH) / pxPerDeg); // degrés visibles
    // niveau dont les tuiles de TILE pixels ont à peu près la résolution de l'écran (arrondi au plus proche :
    // arrondir au-dessus donnait des tuiles deux fois trop fines, donc quatre fois plus nombreuses)
    let L = Math.round(Math.log2((180 * pxPerDeg) / TILE));
    const active = pxPerDeg > 4096 / 360 || !!(this.app.globe && (this.app.globe.on || (this.app.tours && this.app.tours.tour && this.app.tours.tour.lunar)));
    // plafond : au-delà, en zoomant, les tuiles grandissent à l'écran et il en faut de moins en moins
    L = Math.min(MAX_LEVEL, Math.max(2, L));
    const rawL = L;
    L = Math.max(2, Math.min(L, this.capL ?? 99)); // près des pôles : les tuiles y sont trop étroites
    // niveau stable depuis 0,4 s : on ne télécharge pas les niveaux qu'on ne fait que traverser en zoomant
    if (L !== this.lastL) { this.lastL = L; this.stableT = 0; } else this.stableT = (this.stableT || 0) + dt;
    if (this.tileClock > 0.3) {
      this.tileClock = 0;
      this.wanted = new Set();
      const box = active ? this.visibleBox(mesh) : null;
      if (box) {
        // trop de tuiles (pôle dans la vue) : niveau moins fin
        let cap = rawL;
        while (cap > 2 && ((box[2] - box[0]) / (180 / 2 ** cap) + 1) * ((box[3] - box[1]) / (180 / 2 ** cap) + 1) > 160) cap--;
        this.capL = cap < rawL ? cap : undefined; L = Math.max(2, cap);
        // niveau demandé + un niveau trois fois plus grossier : une ou deux tuiles qui donnent tout de suite un aperçu
        const levels = L >= 5 ? [L - 3, L] : [L];
        // centre de l'écran sur la Lune (sinon centre de la zone visible)
        const [x0, y0, x1, y1] = box, cx = this.viewCenter ? this.viewCenter[0] : (x0 + x1) / 2, cy = this.viewCenter ? this.viewCenter[1] : (y0 + y1) / 2;
        const todo = [];
        for (const LL of levels) {
          const span = 180 / 2 ** LL;
          for (let ty = Math.floor((y0 + 90) / span); ty <= Math.floor((y1 + 90 - 1e-9) / span); ty++)
            for (let ux = Math.floor((x0 + 180) / span); ux <= Math.floor((x1 + 180 - 1e-9) / span); ux++) {
              const nx = 2 ** (LL + 1), tx = ((ux % nx) + nx) % nx; // la boîte peut dépasser ±180°
              if (ty < 0 || ty >= 2 ** LL) continue;
              // seulement les tuiles qui recouvrent vraiment l'écran (la vue est souvent tournée par rapport aux méridiens)
              if (!this.tileOnScreen(mesh, -180 + tx * span, -90 + ty * span, span)) continue;
              const key = `${LL}/${tx}/${ty}`;
              this.wanted.add(key);
              if (!this.tiles.has(key)) {
                // priorité : niveau grossier d'abord (rapide), puis les tuiles du centre de la vue
                const d = Math.hypot(-180 + (ux + 0.5) * span - cx, -90 + (ty + 0.5) * span - cy) / span;
                todo.push([LL * 1000 + d, key, LL, tx, ty, span]);
              }
            }
        }
        todo.sort((a, b) => a[0] - b[0]);
        // on attend que le zoom soit arrivé (et stable) : rien n'est demandé pour les niveaux traversés
        const app = this.app, settled = Math.abs(Math.log(app.zoom / Math.max(1e-6, app.zoomTarget))) < 0.03;
        if (this.stableT >= 0.2 && settled) for (const [, key, LL, tx, ty, span] of todo) this.loadTile(mesh, key, LL, tx, ty, span);
      }
      // téléchargements devenus inutiles (hors de la vue depuis plus de 1,5 s) : annulés
      for (const [k, t] of this.tiles) {
        if (t.mesh || !t.ctl) continue;
        t.away = this.wanted.has(k) ? 0 : (t.away || 0) + 0.3;
        if (t.away > 1.5) { t.ctl.cancelled = true; t.ctl.abort(); this.tiles.delete(k); }
      }
      // mémoire : au plus MAX_TILES tuiles
      let used = this.tiles.size;
      if (used > MAX_TILES) {
        const old = [...this.tiles.entries()].filter(([k]) => !this.wanted.has(k)).sort((a, c) => a[1].used - c[1].used);
        for (const [k, t] of old) {
          if (used <= MAX_TILES) break;
          if (t.mesh) { mesh.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh.material.uniforms.map.value.dispose(); t.mesh.material.dispose(); }
          else if (t.ctl) (t.ctl.cancelled = true, t.ctl.abort());
          used--; this.tiles.delete(k);
        }
      }
    }
    // avancement du chargement (sablier) : tuiles voulues déjà reçues
    {
      let tot = 0, ok = 0;
      if (active && this.wanted) for (const k of this.wanted) { tot++; const t = this.tiles.get(k); if (t && t.mesh) ok++; }
      if (this.A.state === 'loading' && this.inView) { tot++; } // seulement si la Lune est dans la vue
      this.progress = { total: tot, done: ok };
    }
    // fondu : tuiles voulues visibles, les autres s'effacent (les niveaux plus grossiers restent dessous)
    const now = performance.now();
    for (const [k, t] of this.tiles) {
      if (!t.mesh) continue;
      const want = active && this.wanted && (this.wanted.has(k) || (t.L < L && this.covers(t, L)));
      if (want) t.used = now;
      t.alpha = THREE.MathUtils.clamp(t.alpha + (want ? dt * 3 : -dt * 3), 0, 1);
      t.mesh.visible = t.alpha > 0;
      t.mesh.material.uniforms.uAlpha.value = t.alpha;
    }
  }

  covers(t, L) { // tuile plus grossière qui contient une tuile voulue du niveau L
    for (const k of this.wanted) {
      const [l, x, y] = k.split('/').map(Number);
      if (l === L && Math.floor(x / 2 ** (L - t.L)) === t.tx && Math.floor(y / 2 ** (L - t.L)) === t.ty) return true;
    }
    return false;
  }

  loadTile(mesh, key, L, tx, ty, span) {
    const t = { L, tx, ty, alpha: 0, used: performance.now(), mesh: null, ctl: new AbortController() };
    this.tiles.set(key, t);
    const lon0 = -180 + tx * span, lat0 = -90 + ty * span, lon1 = lon0 + span, lat1 = lat0 + span;
    const qm = t.qm = !this.qmDown();
    const nac = !qm && L >= NAC_LEVEL;
    const near = !nac && Math.abs(lon0) <= 85 && Math.abs(lon1) <= 85 && Math.abs(lat0) <= 85 && Math.abs(lat1) <= 85;
    const url = qm ? `${QM}${L + 1}/${tx}/${2 ** L - 1 - ty}.jpg`
      : `${nac ? NAC : near ? NEAR : WAC}&BBOX=${lon0.toFixed(6)},${lat0.toFixed(6)},${lon1.toFixed(6)},${lat1.toFixed(6)}&WIDTH=${TILE}&HEIGHT=${TILE}`;
    this.queue = this.queue || { qm: 0, nac: 0, wac: 0 };
    const kind = qm ? 'qm' : nac ? 'nac' : 'wac', maxQ = qm ? 12 : nac ? 2 : 8;
    if (this.queue[kind] >= maxQ) { this.tiles.delete(key); return; } // redemandée au prochain passage
    this.queue[kind]++;
    loadTex(url, nac, qm ? 15000 : nac ? 120000 : 20000, t.ctl).finally(() => { this.queue[kind]--; }).then((tex) => {
      if (qm) this.qmFail = 0;
      if (this.tiles.get(key) !== t) { tex.dispose(); return; }
      const ml = tex.userData.meanLin;
      const gain = qm ? QM_GAIN : nac ? THREE.MathUtils.clamp(ml > 0 ? TARGET / ml : 1, 0.2, 12) : near ? WAC_GAIN * 0.85 : WAC_GAIN;
      const m = new THREE.Mesh(this.tileGeometry(lon0, lat0, lon1, lat1, 1), this.tileMaterial(tex, gain, nac, qm));
      m.position.copy(m.geometry.userData.c); m.material.uniforms.uC.value.copy(m.position);
      if (L >= 14) { tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true; } // pixels nets, sans lissage
      m.renderOrder = 7.05 + L * 0.01;
      m.frustumCulled = false;
      m.visible = false;
      mesh.add(m);
      t.mesh = m;
    }).catch(() => {
      if (this.tiles.get(key) === t) this.tiles.delete(key);
      if (qm && !t.ctl.cancelled && (this.qmFail = (this.qmFail || 0) + 1) >= 6) { this.qmFail = 0; this.qmUntil = performance.now() + 60000; }
    });
  }

  differs(a, b, tol = 0.25) {
    const wa = a[2] - a[0], wb = b[2] - b[0];
    return Math.abs(wa - wb) / wb > tol || Math.abs((a[0] + a[2]) - (b[0] + b[2])) / 2 > wa * tol || Math.abs((a[1] + a[3]) - (b[1] + b[3])) / 2 > (a[3] - a[1]) * tol;
  }

  // boîte longitude/latitude (degrés) réellement visible : on lance des rayons à travers une grille de
  // points de l'écran et l'on garde ceux qui touchent la Lune
  visibleBox(mesh) {
    const cam = this.app.skyCam;
    cam.updateMatrixWorld();
    const inv = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
    const o = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld).applyMatrix4(inv);
    const oW = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
    const d = new THREE.Vector3(), p = new THREE.Vector3();
    let x0 = 999, y0 = 999, x1 = -999, y1 = -999, hits = 0, center = null, ref = null;
    const pts = [];
    const N = 6;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      d.set(-1 + (2 * i) / N, -1 + (2 * j) / N, 0.5).unproject(cam).sub(oW).transformDirection(inv);
      const bb = o.dot(d), c = o.dot(o) - 1, h = bb * bb - c;
      if (h < 0) continue;
      p.copy(o).addScaledVector(d, -bb - Math.sqrt(h));
      const lon = Math.atan2(-p.z, p.x) / D2R, lat = Math.asin(THREE.MathUtils.clamp(p.y, -1, 1)) / D2R;
      pts.push([lon, lat]); hits++;
      if (i === N / 2 && j === N / 2) center = [lon, lat];
    }
    this.viewCenter = center;
    if (!hits) return null;
    // longitudes comptées à partir du centre de la vue : pas de coupure à ±180°
    ref = center || pts[0];
    for (const [lon, lat] of pts) {
      const l = ref[0] + ((((lon - ref[0]) % 360) + 540) % 360) - 180;
      x0 = Math.min(x0, l); x1 = Math.max(x1, l); y0 = Math.min(y0, lat); y1 = Math.max(y1, lat);
    }
    // globe 3D, bord de la Lune visible : tout l'hémisphère (les tuiles de l'arrière sont écartées ensuite)
    if (this.app.globe && this.app.globe.on && hits < (N + 1) ** 2) { x0 = ref[0] - 180; x1 = ref[0] + 180; y0 = -90; y1 = 90; }
    // pôle dans la vue : toutes les longitudes
    for (const s of [1, -1]) {
      p.set(0, s, 0); if (p.dot(o) < 1) continue; // de l'autre côté
      p.applyMatrix4(mesh.matrixWorld).project(cam);
      if (Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1) { x0 = ref[0] - 180; x1 = ref[0] + 180; if (s > 0) y1 = 90; else y0 = -90; }
    }
    // petite marge (une fraction de l'étendue visible) pour anticiper les petits mouvements
    const mx = (x1 - x0) * 0.08 + 1e-4, my = (y1 - y0) * 0.08 + 1e-4;
    let X0 = x0 - mx, X1 = x1 + mx;
    if (X1 - X0 >= 360) { X0 = ref[0] - 180; X1 = X0 + 360 - 1e-7; }
    return [X0, Math.max(-90, y0 - my), X1, Math.min(90, y1 + my)];
  }

  // la tuile (coin lon0, lat0, côté span en degrés) recouvre-t-elle l'écran ? (projection de 9 points)
  tileOnScreen(mesh, lon0, lat0, span) {
    const cam = this.app.skyCam, v = this._tv || (this._tv = new THREE.Vector3());
    let ax = 9, ay = 9, bx = -9, by = -9, front = 0;
    const eye = this._eye || (this._eye = new THREE.Vector3());
    eye.setFromMatrixPosition(cam.matrixWorld).applyMatrix4((this._inv || (this._inv = new THREE.Matrix4())).copy(mesh.matrixWorld).invert());
    let facing = false;
    for (let j = 0; j <= 2; j++) for (let i = 0; i <= 2; i++) {
      const lon = (lon0 + (span * i) / 2) * D2R, lat = (lat0 + (span * j) / 2) * D2R;
      v.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
      if (v.dot(eye) > 1) facing = true; // tournée vers nous
      v.applyMatrix4(mesh.matrixWorld).project(cam);
      if (v.z > 1 || v.z < -1) continue;
      front++;
      ax = Math.min(ax, v.x); bx = Math.max(bx, v.x); ay = Math.min(ay, v.y); by = Math.max(by, v.y);
    }
    if (!front || !facing) return false;
    const m = 0.02;
    return bx > -1 - m && ax < 1 + m && by > -1 - m && ay < 1 + m;
  }
}
