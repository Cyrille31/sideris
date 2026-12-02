// Lune en très haute résolution : mosaïque LROC WAC « Nearside no-slew » (24 000 × 24 000 pixels,
// NASA/GSFC/Arizona State University), servie par morceaux par le serveur de cartes Lunaserv.
// On ne charge jamais l'image entière :
//  - niveau A : toute la face visible en 2048 × 2048 dès que la Lune est assez grande à l'écran ;
//  - niveau B : uniquement la zone regardée, à la résolution de l'écran, aux forts zooms.
import * as THREE from 'three';

const WMS = 'https://wms.im-ldi.com/?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=luna_wac_nearside_noslew&STYLES=&SRS=EPSG:4326&FORMAT=image/jpeg';
const D2R = Math.PI / 180;
const MOON_KM = 1737.4;

function loadTex(url) {
  return new Promise((ok, ko) => {
    new THREE.TextureLoader().setCrossOrigin('anonymous').load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; ok(t); }, undefined, ko);
  });
}

export class MoonHiRes {
  constructor(app) {
    this.app = app;
    this.clock = 0;
    this.A = { state: 'idle', on: 0 };
    this.B = { state: 'idle', on: 0, box: null, pending: null, stableT: 0 };
  }

  update(dt, { fovRad, viewportW, viewportH }) {
    const app = this.app, mesh = app.bodies.meshes.Moon, b = app.sky.bodies.Moon;
    const u = mesh.material.uniforms;
    if (!b || !mesh.visible) { u.uOnA.value = u.uOnB.value = 0; return; }
    const diskPx = b.angRadius * 2 * (viewportH / fovRad);
    // niveau A
    if (diskPx > 350 && this.A.state === 'idle') {
      this.A.state = 'loading';
      loadTex(`${WMS}&BBOX=-90,-90,90,90&WIDTH=2048&HEIGHT=2048`).then((t) => {
        u.uHiA.value = t; u.uBoxA.value.set(-90 * D2R, -90 * D2R, 90 * D2R, 90 * D2R); this.A.state = 'ready';
      }).catch(() => { this.A.state = 'error'; });
    }
    if (this.A.state === 'ready') this.A.on += THREE.MathUtils.clamp((diskPx > 300 ? 1 : 0) - this.A.on, -dt, dt);
    u.uOnA.value = this.A.on;
    // niveau B : zone regardée
    this.clock += dt;
    if (this.clock > 0.25) {
      this.clock = 0;
      const want = diskPx > 2500 ? this.visibleBox(mesh, b, fovRad, viewportW / viewportH) : null;
      const B = this.B;
      if (want && B.state !== 'loading' && (!B.box || this.differs(B.box, want))) {
        // on attend que la vue soit stable ~0,5 s avant de demander
        if (B.pending && !this.differs(B.pending, want, 0.15)) B.stableT += 0.25; else { B.pending = want; B.stableT = 0; }
        if (B.stableT >= 0.5) {
          B.state = 'loading';
          const [x0, y0, x1, y1] = want;
          const W = 1024, H = Math.round(1024 * Math.min(2, Math.max(0.5, (y1 - y0) / (x1 - x0))));
          loadTex(`${WMS}&BBOX=${x0.toFixed(4)},${y0.toFixed(4)},${x1.toFixed(4)},${y1.toFixed(4)}&WIDTH=${W}&HEIGHT=${H}`).then((t) => {
            if (u.uHiB.value) u.uHiB.value.dispose();
            u.uHiB.value = t; u.uBoxB.value.set(x0 * D2R, y0 * D2R, x1 * D2R, y1 * D2R);
            B.box = want; B.state = 'ready'; B.on = 0;
          }).catch(() => { B.state = 'idle'; });
        }
      }
      B.visible = !!want;
    }
    const B = this.B;
    if (B.state === 'ready') B.on += THREE.MathUtils.clamp((B.visible ? 1 : 0) - B.on, -dt * 2, dt * 2);
    u.uOnB.value = B.on;
  }

  differs(a, b, tol = 0.25) {
    const wa = a[2] - a[0], wb = b[2] - b[0];
    return Math.abs(wa - wb) / wb > tol || Math.abs((a[0] + a[2]) - (b[0] + b[2])) / 2 > wa * tol || Math.abs((a[1] + a[3]) - (b[1] + b[3])) / 2 > (a[3] - a[1]) * tol;
  }

  // boîte longitude/latitude (degrés) visible autour du centre de la vue
  visibleBox(mesh, b, fovRad, aspect) {
    const app = this.app;
    const inv = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
    const o = new THREE.Vector3().setFromMatrixPosition(app.skyCam.matrixWorld).applyMatrix4(inv);
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(app.qView).transformDirection(inv);
    // intersection rayon / sphère unité (repère de la Lune)
    const bb = o.dot(d), c = o.dot(o) - 1, h = bb * bb - c;
    if (h < 0) return null;
    const p = o.clone().addScaledVector(d, -bb - Math.sqrt(h));
    const lon = Math.atan2(-p.z, p.x) / D2R, lat = Math.asin(THREE.MathUtils.clamp(p.y, -1, 1)) / D2R;
    if (lon < -90 || lon > 90) return null; // mosaïque de la face visible seulement
    // demi-largeur visible (degrés sélénographiques), avec une marge
    const half = Math.min(25, (fovRad / 2) * Math.max(1, aspect) * (b.distKm / MOON_KM) / D2R * 1.35);
    const hx = Math.min(60, half / Math.max(0.2, Math.cos(lat * D2R)));
    return [Math.max(-90, lon - hx), Math.max(-90, lat - half), Math.min(90, lon + hx), Math.min(90, lat + half)];
  }
}
