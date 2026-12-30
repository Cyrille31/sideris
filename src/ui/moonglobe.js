// « Globe 3D » : la Lune, tenue au centre de l'écran, tourne sous le doigt ou la souris (comme la vue « Lunar Globe »
// de QuickMap) au lieu de se déplacer avec le ciel. On peut ainsi voir les pôles et la face cachée.
// L'orientation G est exprimée dans le repère de la caméra : le globe reste immobile quand le temps passe.
import * as THREE from 'three';
import { state, setState } from '../state.js';

const D2R = Math.PI / 180;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const FRONT = V(0, 0, 1); // point du globe tourné vers l'observateur (repère de la caméra)

export class MoonGlobe {
  constructor(app) {
    this.app = app; this.on = false; this.G = new THREE.Quaternion(); this.anim = null;
    const b = this.btn = document.getElementById('globeBtn');
    if (b) b.onclick = () => this.quit();
  }

  can() { const a = this.app; return state.mode === 'earth' && !state.stereo && !a.ship && !(a.tours && a.tours.tour) && !!a.sky.bodies.Moon; }
  celQ() { return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(this.app.sky.celestialMatrix)); }
  tanV(zoom) { return Math.tan((this.app.baseFov() * D2R) / 2) / zoom; }

  // point du globe (vecteur unité depuis son centre, repère caméra) vu en (px, py) ; null à côté du disque
  // (limb : le point du bord le plus proche, pour pouvoir attraper le globe par l'extérieur)
  hit(px, py, zoom, limb = false, centre = null) {
    const W = window.innerWidth, H = window.innerHeight, t = this.tanV(zoom), asp = W / Math.max(1, H);
    const a = V(((2 * px) / W - 1) * t * asp, (1 - (2 * py) / H) * t, -1).normalize();
    const c = centre ? V(centre.x * t * asp, centre.y * t, -1).normalize() : V(0, 0, -1);
    const s = Math.sin(this.app.sky.bodies.Moon.angRadius), h = s * s - a.clone().cross(c).lengthSq();
    if (h < 0) return limb ? V(a.x - c.x, a.y - c.y, 0).normalize() : null;
    return a.multiplyScalar(a.dot(c) - Math.sqrt(h)).sub(c).divideScalar(s).normalize();
  }
  // amène le point P du sol (repère lunaire) à la position S (repère caméra), par la plus petite rotation
  bring(P, S) { this.G.premultiply(new THREE.Quaternion().setFromUnitVectors(P.clone().applyQuaternion(this.G), S)).normalize(); }
  ground(S) { return S.clone().applyQuaternion(this.G.clone().invert()).normalize(); }

  start() {
    if (this.on) return true;
    if (!this.can()) return false;
    const app = this.app, mesh = app.bodies.meshes.Moon, b = app.sky.bodies.Moon;
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(mesh.matrix));
    const inv = app.qView.clone().invert();
    this.G.copy(inv).multiply(this.celQ()).multiply(q).normalize();
    // capteurs : le doigt doit pouvoir tourner le globe ; ils reviennent en le quittant
    if (state.sensors2d) { app.head.takeOver(app.qView); app.prevSensors = true; setState({ sensors2d: false }); }
    const c = app.sky.localToWorldDir(b.local).applyQuaternion(inv), t = this.tanV(app.zoom), asp = window.innerWidth / Math.max(1, window.innerHeight);
    const n0 = c.z < 0 ? { x: c.x / -c.z / (t * asp), y: c.y / -c.z / t } : null;
    const S = n0 && this.hit(window.innerWidth / 2, window.innerHeight / 2, app.zoom, false, n0);
    const small = b.angRadius / this.baseHalf() < 0.45 / app.zoom; // Lune petite à l'écran : on la cadre
    if (!app.holdObject(app.bodyTarget('Moon'), small, true)) return false;
    // centre de la Lune hors de l'écran (zoom sur un cratère) : pas de vol jusqu'à lui, le globe se recentre tout seul
    if (!app.track) { const z = app.fly && app.fly.zoomTo; app.track = (app.fly && app.fly.target) || app.holdObj; app.fly = null; app.holdObj = null; app.manualZoom = app.zoomTarget = z || app.zoom; }
    this.on = true;
    this.anim = app.track && n0 ? { t: 0, dur: 0.7, n0, P: !small && S ? this.ground(S) : null } : null;
    app.showToast('Globe 3D : faites glisser la Lune pour la tourner. Touchez « 🌐 Quitter le globe » pour revenir à la vue normale.', 5000);
    return true;
  }
  baseHalf() { return (this.app.baseFov() * D2R / 2) * Math.min(1, window.innerWidth / Math.max(1, window.innerHeight)); }
  // retour à la Lune telle qu'on la voit de la Terre : elle reste verrouillée, entière à l'écran
  quit() {
    if (!this.on) return false;
    this.stop();
    const f = this.app.fitOf(this.app.bodyTarget('Moon')), z = f && (this.app.baseFov() * D2R * 0.9) / f;
    if (z && this.app.zoom > z) this.app.setZoomAt(z);
    this.app.showToast('La Lune telle qu\'on la voit de la Terre. Touchez l\'écran pour la déverrouiller.', 3000);
    return true;
  }
  stop() { this.on = false; this.anim = null; }

  // formation lunaire demandée : le globe tourne jusqu'à elle, même sur la face cachée
  goTo(f) {
    const L = f.lon * D2R, B = f.lat * D2R;
    const to = V(Math.cos(B) * Math.cos(L), Math.sin(B), -Math.cos(B) * Math.sin(L)), from = this.ground(FRONT);
    this.anim = { t: 0, dur: 0.8 + from.angleTo(to) * 0.4, from, q: new THREE.Quaternion().setFromUnitVectors(from, to) };
  }

  drag(dx, dy) {
    const p = this.app.lastPx || { x: window.innerWidth / 2, y: window.innerHeight / 2 }, z = this.app.zoom;
    this.anim = null;
    this.G.premultiply(new THREE.Quaternion().setFromUnitVectors(this.hit(p.x - dx, p.y - dy, z, true), this.hit(p.x, p.y, z, true))).normalize();
  }
  // zoom d'un facteur k déjà appliqué : le point du sol visé reste sous le doigt ou la souris, la Lune reste centrée
  zoomed(px, py, k) {
    if (this.anim) return;
    const z = this.app.zoom, a = this.hit(px, py, z / k), b = this.hit(px, py, z);
    if (a && b) this.G.premultiply(new THREE.Quaternion().setFromUnitVectors(a, b)).normalize();
  }

  // début d'image : place du globe à l'écran
  pre(dt) {
    const app = this.app, h = app.heldObject();
    if (this.on && (!this.can() || !h || h.key !== 'Moon')) this.stop();
    if (this.btn) { const d = this.on ? 'block' : 'none'; if (this.btn.style.display !== d) this.btn.style.display = d; }
    if (!this.on) return;
    const a = this.anim;
    if (a) a.t = Math.min(1, a.t + dt / a.dur);
    if (app.track) {
      const e = a && a.n0 ? 1 - a.t * a.t * (3 - 2 * a.t) : 0;
      app.trackCenter = false;
      app.trackNdc = { obj: app.track, x: e ? a.n0.x * e : 0, y: e ? a.n0.y * e : 0 };
    }
  }
  // juste avant le dessin : orientation de la Lune dans le repère céleste (null : la vraie)
  quat() {
    if (!this.on) return null;
    const a = this.anim, app = this.app;
    if (a) {
      const e = a.t * a.t * (3 - 2 * a.t);
      if (a.q) this.bring(a.from.clone().applyQuaternion(new THREE.Quaternion().slerp(a.q, e)).normalize(), FRONT);
      else if (a.P) { const S = this.hit(window.innerWidth / 2, window.innerHeight / 2, app.zoom, true, app.trackNdc); this.bring(a.P, S); }
      if (a.t >= 1) this.anim = null;
    }
    return this.celQ().invert().multiply(app.qView).multiply(this.G).normalize();
  }
}
