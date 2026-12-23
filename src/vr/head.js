// Orientation de la tête.
// Téléphone : fusion de deux sources
//   - une orientation « relative » rapide et sans bruit (gyroscope + accéléromètre) qui donne le mouvement ;
//   - une orientation « absolue » (boussole) qui sert seulement à recaler lentement le nord.
// Un filtre adaptatif supprime le tremblement quand la tête est immobile sans retarder les mouvements rapides.
// Ordinateur : souris (glisser) et flèches.
import * as THREE from 'three';

const zee = new THREE.Vector3(0, 0, 1);
const Y = new THREE.Vector3(0, 1, 0);
const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // repère capteur -> repère three (y en haut)
const euler = new THREE.Euler();
const q0 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
// angle de rotation autour de la verticale d'une rotation (presque) horizontale
function yawOf(q) { const v = new THREE.Vector3(1, 0, 0).applyQuaternion(q); return Math.atan2(-v.z, v.x); }

function fromEuler(out, alphaDeg, betaDeg, gammaDeg, screenOrient) {
  euler.set(THREE.MathUtils.degToRad(betaDeg || 0), THREE.MathUtils.degToRad(alphaDeg || 0), -THREE.MathUtils.degToRad(gammaDeg || 0), 'YXZ');
  out.setFromEuler(euler);
  out.multiply(q1);
  out.multiply(q0.setFromAxisAngle(zee, -screenOrient));
  return out;
}
// quaternion d'un capteur générique (repère « screen », x=est, y=nord, z=haut) -> three
function fromSensor(out, arr) {
  out.set(arr[0], arr[1], arr[2], arr[3]);
  return out.premultiply(q1);
}
// azimut du regard (radians, vers l'est positif), ou null si on regarde à la verticale
function azimuth(q) {
  const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  if (Math.hypot(f.x, f.z) < 0.35) return null;
  return Math.atan2(f.x, -f.z);
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class HeadTracker {
  constructor(dom) {
    this.quaternion = new THREE.Quaternion();
    this.raw = new THREE.Quaternion();
    this.rel = new THREE.Quaternion();
    this.abs = new THREE.Quaternion();
    this.hasRel = false; this.hasAbs = false;
    this.relT = 0; this.absT = 0;
    this.sensor = false;
    this.northOffset = null;   // écart filtré entre boussole et gyroscope (radians)
    this.yawOffset = 0;        // calage manuel du nord
    this.mouse = { yaw: 0, pitch: 0 };
    this.source = 'souris';
    this.screenOrient = 0;
    this.forceOrient = null; // image tournée d'un quart de tour (casque avec le téléphone en portrait)
    const so = () => { this.screenOrient = this.forceOrient ?? THREE.MathUtils.degToRad((screen.orientation && screen.orientation.angle) || window.orientation || 0); };
    this.updateOrient = so;
    so();
    window.addEventListener('orientationchange', so);
    screen.orientation && screen.orientation.addEventListener && screen.orientation.addEventListener('change', so);

    this.startSensors();

    // Souris (ordinateur) et doigts (mode 2D) :
    //  - un doigt / la souris : on fait glisser le ciel ;
    //  - deux doigts : pincer pour zoomer ;
    //  - toucher bref : clic à cet endroit (onTap).
    const ptrs = new Map();
    let pinch0 = null, mid0 = null, downT = 0, moved = 0, vel = null, multi = false;
    const two = () => { const [p, q] = [...ptrs.values()]; return { d: Math.hypot(p.x - q.x, p.y - q.y), x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; };
    dom.addEventListener('pointerdown', (e) => {
      if (e.button === 2) return; // clic droit : menu
      if (e.pointerType !== 'mouse' && !this.touchLook) return;
      clearTimeout(this.lpT);
      // doigt immobile une demi-seconde : même menu que le clic droit
      if (e.pointerType !== 'mouse') this.lpT = setTimeout(() => { if (ptrs.size === 1 && moved < 10 && !multi && !(this.noLongPress && this.noLongPress())) this.onLongPress && this.onLongPress(e.clientX, e.clientY); }, 550);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.touching = true;
      this.fling = null; // toucher le ciel arrête l'élan
      if (ptrs.size === 1) { downT = performance.now(); moved = 0; vel = { x: 0, y: 0, t: downT }; }
      if (ptrs.size === 2) { const t = two(); pinch0 = t.d; mid0 = t; multi = true; }
    });
    const up = (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId); clearTimeout(this.lpT);
      this.touching = ptrs.size > 0;
      if (ptrs.size < 2) { pinch0 = null; mid0 = null; }
      if (ptrs.size === 0 && moved < 10 && performance.now() - downT < 400) { this.dragged = false; this.onTap && this.onTap(e.clientX, e.clientY, e.pointerType); }
      else if (ptrs.size === 0) {
        this.dragged = true;
        // geste rapide d'un seul doigt : le ciel continue sur son élan en ralentissant
        const sp = vel ? Math.hypot(vel.x, vel.y) : 0;
        if (!multi && vel && sp > 200 && performance.now() - vel.t < 100) this.fling = { x: vel.x, y: vel.y };
      }
      if (ptrs.size === 0) multi = false;
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('pointermove', (e) => {
      const prev = ptrs.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      prev.x = e.clientX; prev.y = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved >= 10 && this.onDragStart) this.onDragStart();
      if (ptrs.size === 2 && pinch0) {
        // deux doigts : zoom (écartement) ET déplacement (milieu des doigts) en même temps
        const t = two();
        this.pan(t.x - mid0.x, t.y - mid0.y);
        mid0 = t;
        if (t.d > 10 && Math.abs(t.d / pinch0 - 1) > 0.002) { this.onPinch && this.onPinch(t.d / pinch0, t.x, t.y); pinch0 = t.d; }
        return;
      }
      if (ptrs.size !== 1) return;
      this.pan(dx, dy);
      // vitesse du doigt (pixels/s), lissée sur les derniers mouvements
      const now = performance.now(), dtm = Math.max(1, now - vel.t) / 1000, a = Math.min(1, dtm / 0.05);
      vel.x += (dx / dtm - vel.x) * a; vel.y += (dy / dtm - vel.y) * a; vel.t = now;
    });
    this.keys = new Set();
    window.addEventListener('keydown', (e) => { if (!/^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '') && !e.ctrlKey && !e.metaKey) this.keys.add(e.key.toLowerCase()); });
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
  }

  // on « attrape » le ciel : il suit le doigt
  pan(dx, dy) {
    if (this.panHook && this.panHook(dx, dy)) return;
    const k = (this.fovRad || 1.4) / (window.innerHeight || 800);
    if (this.sensor && this.hasRel && this.useSensors) this.yawOffset += dx * k;
    else {
      this.mouse.yaw += dx * k;
      this.mouse.pitch = THREE.MathUtils.clamp(this.mouse.pitch + dy * k, -1.55, 1.55);
    }
  }

  // zoom d'un facteur r autour du point (x, y) de l'écran : ce point reste sous les doigts / la souris
  // (fovRad est encore le champ d'avant le zoom)
  zoomAbout(x, y, r) {
    if (!(r > 0) || Math.abs(r - 1) < 1e-6 || (this.sensor && this.hasRel && this.useSensors)) return;
    const k = (this.fovRad || 1.4) / (window.innerHeight || 800);
    const f = 1 - 1 / r;
    this.mouse.yaw -= (x - window.innerWidth / 2) * k * f;
    this.mouse.pitch = THREE.MathUtils.clamp(this.mouse.pitch - (y - window.innerHeight / 2) * k * f, -1.55, 1.55);
  }

  // capteurs « repère écran » : si l'image est tournée (écran resté en portrait), on tourne aussi le repère
  forced(q) { if (this.forceOrient) q.multiply(q3.setFromAxisAngle(zee, -this.forceOrient)); return q; }

  startSensors() {
    // image tournée : de quel côté le téléphone est-il couché dans le casque ? (bord droit vers le haut :
    // comme le paysage normal, +90° ; bord gauche vers le haut : -90°). Détecté par la gravité.
    this.landSign = 1;
    window.addEventListener('devicemotion', (e) => {
      const g = e.accelerationIncludingGravity; if (!g || g.x === null) return;
      this.grav = { x: g.x, y: g.y, z: g.z };
      const sgn = g.x > 7 && Math.abs(g.x) > 1.5 * Math.abs(g.y) ? 1 : g.x < -7 && Math.abs(g.x) > 1.5 * Math.abs(g.y) ? -1 : 0;
      if (!sgn || sgn === this.landSign) { this.flipT = 0; return; }
      this.flipT = (this.flipT || 0) + 1;
      if (this.flipT > 30) { this.flipT = 0; this.landSign = sgn; }
    });
    // 1) API Generic Sensor (Chrome Android) : quaternions à 60 Hz
    let genericRel = false;
    try {
      if ('RelativeOrientationSensor' in window) {
        const s = new window.RelativeOrientationSensor({ frequency: 60, referenceFrame: 'screen' });
        s.addEventListener('reading', () => { fromSensor(this.rel, s.quaternion); this.forced(this.rel); this.hasRel = true; this.relT = performance.now(); this.sensor = true; this.relFromSensors = true; });
        s.addEventListener('error', () => { genericRel = false; });
        s.start(); genericRel = true;
      }
      if ('AbsoluteOrientationSensor' in window) {
        const a = new window.AbsoluteOrientationSensor({ frequency: 20, referenceFrame: 'screen' });
        a.addEventListener('reading', () => { fromSensor(this.abs, a.quaternion); this.forced(this.abs); this.hasAbs = true; this.absFromSensor = true; this.absT = performance.now(); });
        a.start();
      }
    } catch (e) { /* API indisponible */ }
    // le capteur « relatif à l'écran » suit l'orientation réelle de l'écran : inutilisable quand l'image est tournée
    this.genericRel = () => genericRel && performance.now() - this.relT < 500;

    // 2) événements DeviceOrientation (tous navigateurs, iOS compris)
    window.addEventListener('deviceorientation', (e) => {
      if (e.alpha === null) return;
      this.sensor = true;
      if (!this.genericRel()) { fromEuler(this.rel, e.alpha, e.beta, e.gamma, this.screenOrient); this.hasRel = true; this.relT = performance.now(); this.relFromSensors = true; }
      // iOS : cap de la boussole
      if (e.webkitCompassHeading !== undefined && e.webkitCompassAccuracy >= 0 && performance.now() - this.absT > 200 && !this.absFromSensor) {
        // alpha absolu = 360 - cap ; seul l'écart avec le gyroscope est utilisé, filtré plus bas
        fromEuler(this.abs, 360 - e.webkitCompassHeading, e.beta, e.gamma, this.screenOrient);
        this.hasAbs = true; this.absT = performance.now();
      }
    });
    window.addEventListener('deviceorientationabsolute', (e) => {
      if (e.alpha === null || (this.absFromSensor && performance.now() - this.absT < 300)) return;
      fromEuler(this.abs, e.alpha, e.beta, e.gamma, this.screenOrient);
      this.hasAbs = true; this.absT = performance.now();
    });
  }

  static async requestPermission() {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission();
      if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission();
    } catch (e) { console.warn('Permission capteurs refusée', e); }
    try {
      if (navigator.permissions) await Promise.all(['accelerometer', 'gyroscope', 'magnetometer'].map((n) => navigator.permissions.query({ name: n }).catch(() => null)));
    } catch (e) { /* ignore */ }
  }

  update(dt) {
    dt = Math.max(dt, 1 / 240);
    if (this.fling) {
      this.pan(this.fling.x * dt, this.fling.y * dt);
      const k = Math.exp(-dt * 2.5); // ralentissement (≈ 1 à 2 s)
      this.fling.x *= k; this.fling.y *= k;
      if (Math.hypot(this.fling.x, this.fling.y) < 15) this.fling = null;
    }
    const now = performance.now();
    let src = this.rel; // orientation « relative » (sans nord absolu)
    if (this.externalQ) { src = this.fuseCamera(dt); this.hasRel = true; this.sensor = true; } else { this.fused = null; this.camBad = false; }
    if (this.sensor && this.hasRel && this.useSensors !== false) {
      this.source = this.externalQ ? (this.camBad ? 'gyroscope (caméra en attente)' : 'caméra + capteurs (ARCore)') : this.genericRel() ? 'gyroscope (Sensor API)' : 'DeviceOrientation';
      // --- ralliement permanent au nord de la boussole, quelle que soit la position du téléphone ---
      // on compare les orientations complètes (boussole / gyroscope) : l'écart est une rotation autour
      // de la verticale, mesurable même en regardant le zénith ou le sol
      if (this.hasAbs && now - this.absT < 1000) {
        const e = q0.copy(this.abs).multiply(q2.copy(src).invert());
        const d = -yawOf(e);
        if (this.northOffset === null) this.northOffset = d;
        else {
          const err = wrap(d - this.northOffset);
          // les sauts brusques de la boussole (perturbations magnétiques) sont très atténués
          const tau = Math.abs(err) > 0.35 ? 25 : 4;
          this.northOffset = wrap(this.northOffset + err * (1 - Math.exp(-dt / tau)));
        }
        this.source += ' + boussole';
      }
      this.raw.copy(src);
      if (this.northOffset !== null) this.raw.premultiply(q0.setFromAxisAngle(Y, -this.northOffset));
      if (this.yawOffset) this.raw.premultiply(q0.setFromAxisAngle(Y, this.yawOffset));
      // rotation qui passe du repère de la caméra (ARCore) au monde : sert aux déplacements
      if (this.externalQ && this.fused) {
        const phi = yawOf(q0.copy(this.fused).multiply(q2.copy(this.externalQ).invert()));
        this.camYaw = (this.yawOffset || 0) - (this.northOffset || 0) + phi;
      }
      // --- filtre adaptatif (type « 1 € ») ---
      const ang = this.quaternion.angleTo(this.raw);
      if (ang > 0.6) this.quaternion.copy(this.raw); // grand saut : on suit directement
      else {
        const w = ang / dt; // vitesse angulaire (rad/s)
        const fc = 1.2 + 9 * w; // fréquence de coupure (Hz)
        const a = 1 / (1 + 1 / (2 * Math.PI * fc * dt));
        this.quaternion.slerp(this.raw, a);
      }
    } else {
      const k = 1.2 * dt * (this.zoomScale || 1);
      if (this.keys.has('arrowleft')) this.mouse.yaw += k;
      if (this.keys.has('arrowright')) this.mouse.yaw -= k;
      if (this.keys.has('arrowup')) this.mouse.pitch = Math.min(1.55, this.mouse.pitch + k);
      if (this.keys.has('arrowdown')) this.mouse.pitch = Math.max(-1.55, this.mouse.pitch - k);
      euler.set(this.mouse.pitch, this.mouse.yaw, 0, 'YXZ');
      this.quaternion.setFromEuler(euler);
      if (this.yawOffset) this.quaternion.premultiply(q0.setFromAxisAngle(Y, this.yawOffset));
    }
    return this.quaternion;
  }

  // Fusion caméra (ARCore) + gyroscope.
  // La caméra donne une orientation sans dérive tant qu'elle voit des détails ; face à un plafond uni,
  // vers le zénith ou quand le suivi est perdu, elle « décroche ». On intègre donc les petites rotations
  // d'une image à l'autre : celles de la caméra si elles sont cohérentes avec le gyroscope, sinon celles
  // du gyroscope. La verticale est recalée doucement (gravité), le nord par la boussole.
  fuseCamera(dt) {
    const cam = this.externalQ, now = performance.now();
    const gyroOk = this.relFromSensors && now - this.relT < 250;
    if (!this.fused) {
      this.fused = cam.clone(); this.prevCam = cam.clone(); this.prevGyro = this.rel.clone(); this.badT = 0;
      return this.fused;
    }
    const dCam = q0.copy(this.prevCam).invert().multiply(cam);
    const dGyro = q2.copy(this.prevGyro).invert().multiply(this.rel);
    // pas de la caméra incohérent avec le gyroscope (> 2,5° d'écart en une image) : saut de suivi
    const jump = gyroOk && q3.copy(dCam).invert().multiply(dGyro).w < Math.cos(0.022);
    const up = new THREE.Vector3(0, 0, -1).applyQuaternion(this.fused).y; // > 0 : on regarde vers le haut
    const bad = !this.camTracking || up > 0.8 || jump;
    this.badT = bad ? 0.6 : Math.max(0, this.badT - dt); // reste en mode gyroscope 0,6 s après un problème
    this.camBad = this.badT > 0 && gyroOk;
    this.fused.multiply(this.camBad ? dGyro : dCam).normalize();
    // recalage de la verticale (référence : caméra si fiable, sinon capteurs)
    const ref = this.camBad ? this.rel : cam;
    const e = q3.copy(ref).multiply(q0.copy(this.fused).invert());
    const v = Y.clone().applyQuaternion(e.invert());
    const T = q0.setFromUnitVectors(v, Y);
    this.fused.premultiply(q2.identity().slerp(T, 1 - Math.exp(-dt / 0.6))).normalize();
    this.prevCam.copy(cam); this.prevGyro.copy(this.rel);
    return this.fused;
  }

  // fait correspondre la direction actuelle du regard avec l'azimut donné (radians, 0 = nord)
  // « le nord au nord » : on oublie les glissements au doigt et les calages, la boussole refait foi ;
  // sans capteurs, la vue se tourne vers le nord
  trueNorth() {
    this.yawOffset = 0; this.fling = null;
    if (this.sensor && this.hasRel && this.useSensors !== false) this.northOffset = null; else this.mouse.yaw = 0;
  }
  // passage des capteurs au doigt : on garde la vue affichée
  takeOver(q) {
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    this.mouse.pitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(f.y, -1, 1)), -1.55, 1.55);
    if (Math.hypot(f.x, f.z) > 0.02) this.mouse.yaw = Math.atan2(-f.x, -f.z);
    this.yawOffset = 0; this.fling = null;
  }
  alignYawTo(azimuthTarget = 0) {
    if (!(this.sensor && this.hasRel && this.useSensors !== false)) { this.mouse.yaw = -azimuthTarget; this.yawOffset = 0; return; }
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.quaternion);
    const cur = Math.atan2(f.x, -f.z);
    this.yawOffset += cur - azimuthTarget;
  }
}

export function headYaw(q) { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q); return Math.atan2(-f.x, -f.z); }
export function headPitch(q) { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q); return Math.asin(THREE.MathUtils.clamp(f.y, -1, 1)); }
