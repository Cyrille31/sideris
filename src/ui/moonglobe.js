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
    this.off = { x: 0, y: 0 }; // place du centre de la Lune à l'écran (à côté du texte pendant une balade)
    this.flight = null; this.marks = []; this.markBox = document.getElementById('lunarMarks');
    const b = this.btn = document.getElementById('globeBtn');
    if (b) b.onclick = () => this.quit();
  }

  can() { const a = this.app; return state.mode === 'earth' && !state.stereo && !a.ship && !(a.tours && a.tours.tour && !a.tours.tour.lunar) && !!a.sky.bodies.Moon; }
  celQ() { return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(this.app.sky.celestialMatrix)); }
  tanV(zoom) { return Math.tan((this.app.baseFov() * D2R) / 2) / zoom; }

  // point du globe (vecteur unité depuis son centre, repère caméra) vu en (px, py) ; null à côté du disque
  // (limb : le point du bord le plus proche, pour pouvoir attraper le globe par l'extérieur)
  hit(px, py, zoom, limb = false, centre = this.off) {
    const W = window.innerWidth, H = window.innerHeight, t = this.tanV(zoom), asp = W / Math.max(1, H);
    const a = V(((2 * px) / W - 1) * t * asp, (1 - (2 * py) / H) * t, -1).normalize();
    const c = V(centre.x * t * asp, centre.y * t, -1).normalize();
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
    if (!(app.tours && app.tours.tour)) app.showToast('Globe 3D : faites glisser la Lune pour la tourner. Cliquez à côté pour en sortir.', 5000);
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
  stop() { this.on = false; this.anim = this.flight = null; this.off = { x: 0, y: 0 }; this.setMarks([]); }

  // balade : vol jusqu'à un point [lon, lat], nord en haut, en montrant w km (0 : la Lune entière)
  flyTo(p, w, wide, off) {
    const app = this.app, L = p[0] * D2R, B = p[1] * D2R, z = V(Math.cos(B) * Math.cos(L), Math.sin(B), -Math.cos(B) * Math.sin(L));
    const x = V(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x);
    const q1 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)).invert();
    // partie de l'écran libre à côté du texte
    const W = window.innerWidth, H = Math.max(1, window.innerHeight), t = this.tanV(1), b = app.sky.bodies.Moon;
    const free = Math.min((1 - Math.abs(off.x)) * (W / H), (1 - Math.abs(off.y)) * 0.88), all = (t * free) / (Math.tan(b.angRadius) * 1.12);
    const z1 = w ? Math.min(app.maxZoom(), (t * free) / (w / 2 / (b.distKm - 1737.4))) : all, z0 = app.zoom, ang = this.G.angleTo(q1);
    const zm = Math.min(z0, z1, wide ? all : all * Math.max(1, 2 / Math.max(ang, 1e-3)));
    const out = Math.log(z0 / zm), inn = Math.log(z1 / zm);
    this.anim = null; app.fly = null; app.zoomUser = false;
    this.flight = { t: 0, q0: this.G.clone(), q1, z0, zm, z1, o0: { ...this.off }, o1: off, a: out > 0.05 ? 0.6 + out * 0.32 : 0, b: 0.8 + ang * 1.2, c: inn > 0.05 ? 0.8 + inn * 0.65 : 0 };
  }
  stepFlight(dt) {
    const f = this.flight, app = this.app, s = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
    f.t += dt; app.lastInput = performance.now();
    const e1 = f.a ? s(f.t / f.a) : 1, e2 = s((f.t - f.a) / f.b), e3 = f.c ? s((f.t - f.a - f.b) / f.c) : 1;
    app.zoom = app.manualZoom = app.zoomTarget = f.t < f.a ? f.z0 * (f.zm / f.z0) ** e1 : f.zm * (f.z1 / f.zm) ** e3;
    this.G.copy(f.q0).slerp(f.q1, e2);
    this.off = { x: f.o0.x + (f.o1.x - f.o0.x) * e2, y: f.o0.y + (f.o1.y - f.o0.y) * e2 };
    if (f.t >= f.a + f.b + f.c) this.flight = null;
  }

  // noms posés sur la Lune : [texte, lon, lat, m/px min, m/px max]
  setMarks(list) {
    if (!this.markBox || (!list.length && !this.marks.length)) return;
    this.markBox.replaceChildren();
    this.marks = list.map(([t, lon, lat, lo = 0, hi = 1e9, up]) => {
      const el = document.createElement('span'); el.textContent = t; el.style.display = 'none'; this.markBox.append(el);
      return { el, lo, hi, up, site: lo > 0 || hi < 10, p: V(Math.cos(lat * D2R) * Math.cos(lon * D2R), Math.sin(lat * D2R), -Math.cos(lat * D2R) * Math.sin(lon * D2R)) };
    });
    for (const m of this.marks) if (m.site) m.el.className = m.up ? 'site up' : 'site';
  }
  drawMarks() {
    if (!this.marks.length) return;
    const W = window.innerWidth, H = window.innerHeight, t = this.tanV(this.app.zoom), asp = W / Math.max(1, H), s = Math.sin(this.app.sky.bodies.Moon.angRadius);
    const c = V(this.off.x * t * asp, this.off.y * t, -1).normalize(), mpx = this.app.moonMetersPerPx();
    for (const m of this.marks) {
      const v = m.p.clone().applyQuaternion(this.G), front = v.z > 0.15; v.multiplyScalar(s).add(c);
      let x = (v.x / -v.z / (t * asp) + 1) / 2 * W; const y = (1 - v.y / -v.z / t) / 2 * H;
      const on = front && mpx >= m.lo && mpx <= m.hi && x > 0 && x < W && y > 0 && y < H, d = on ? 'block' : 'none';
      if (m.el.style.display !== d) m.el.style.display = d;
      if (on && !m.site) { m.w = m.w || m.el.offsetWidth; x = Math.max(m.w / 2 + 4, Math.min(W - m.w / 2 - 4, x)); } // nom entier, même au bord de l'écran
      if (on) m.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, ${m.up ? 'calc(-100% - 12px)' : m.site ? '14px' : '-50%'})`;
    }
  }

  // formation lunaire demandée : le globe tourne jusqu'à elle, même sur la face cachée
  goTo(f) {
    const L = f.lon * D2R, B = f.lat * D2R;
    const to = V(Math.cos(B) * Math.cos(L), Math.sin(B), -Math.cos(B) * Math.sin(L)), from = this.ground(FRONT);
    this.anim = { t: 0, dur: 0.8 + from.angleTo(to) * 0.4, from, q: new THREE.Quaternion().setFromUnitVectors(from, to) };
  }

  drag(dx, dy) {
    const p = this.app.lastPx || { x: window.innerWidth / 2, y: window.innerHeight / 2 }, z = this.app.zoom;
    this.anim = this.flight = null;
    this.G.premultiply(new THREE.Quaternion().setFromUnitVectors(this.hit(p.x - dx, p.y - dy, z, true), this.hit(p.x, p.y, z, true))).normalize();
  }
  // zoom d'un facteur k déjà appliqué : le point du sol visé reste sous le doigt ou la souris, la Lune reste centrée
  zoomed(px, py, k) {
    this.flight = null;
    if (this.anim) return;
    const z = this.app.zoom, a = this.hit(px, py, z / k), b = this.hit(px, py, z);
    if (a && b) this.G.premultiply(new THREE.Quaternion().setFromUnitVectors(a, b)).normalize();
  }

  // début d'image : place du globe à l'écran
  pre(dt) {
    const app = this.app, h = app.heldObject();
    if (this.on && (!this.can() || !h || h.key !== 'Moon')) this.stop();
    if (this.btn) { const d = this.on && !(app.tours && app.tours.tour) ? 'block' : 'none'; if (this.btn.style.display !== d) this.btn.style.display = d; }
    if (!this.on) return;
    if (this.flight) this.stepFlight(dt);
    const a = this.anim;
    if (a) a.t = Math.min(1, a.t + dt / a.dur);
    if (app.track) {
      const e = a && a.n0 ? 1 - a.t * a.t * (3 - 2 * a.t) : 0;
      app.trackCenter = false;
      app.trackNdc = { obj: app.track, x: this.off.x + (e ? (a.n0.x - this.off.x) * e : 0), y: this.off.y + (e ? (a.n0.y - this.off.y) * e : 0) };
    }
  }
  // casque, face cachée : la Lune tourne pour présenter le point p (fixe dans le ciel, la tête reste libre)
  turnTo(p) {
    this.vr = p && { p, t: 0, q0: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(this.app.bodies.meshes.Moon.matrix)), last: performance.now() };
  }
  vrQuat() {
    const v = this.vr, b = this.app.sky.bodies.Moon; if (!v || !b || !state.stereo) return null;
    const now = performance.now(); v.t = Math.min(1, v.t + Math.min(0.1, (now - v.last) / 1000) / 3); v.last = now;
    const base = (z) => { const x = V(0, 1, 0).cross(z).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z)); };
    const L = v.p[0] * D2R, B = v.p[1] * D2R;
    const q = base(b.local.clone().normalize().negate()).multiply(base(V(Math.cos(B) * Math.cos(L), Math.sin(B), -Math.cos(B) * Math.sin(L))).invert());
    return v.q0.clone().slerp(q, v.t * v.t * (3 - 2 * v.t));
  }
  // juste avant le dessin : orientation de la Lune dans le repère céleste (null : la vraie)
  quat() {
    if (!this.on) return this.vrQuat();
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
