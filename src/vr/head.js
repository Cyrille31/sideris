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
const q0 = new THREE.Quaternion();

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
    const so = () => { this.screenOrient = THREE.MathUtils.degToRad((screen.orientation && screen.orientation.angle) || window.orientation || 0); };
    so();
    window.addEventListener('orientationchange', so);
    screen.orientation && screen.orientation.addEventListener && screen.orientation.addEventListener('change', so);

    this.startSensors();

    // Souris (ordinateur) et doigts (mode 2D) :
    //  - un doigt / la souris : on fait glisser le ciel ;
    //  - deux doigts : pincer pour zoomer ;
    //  - toucher bref : clic à cet endroit (onTap).
    const ptrs = new Map();
    let pinch0 = null, downT = 0, moved = 0;
    dom.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' && !this.touchLook) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) { downT = performance.now(); moved = 0; }
      if (ptrs.size === 2) { const [p, q] = [...ptrs.values()]; pinch0 = Math.hypot(p.x - q.x, p.y - q.y); }
    });
    const up = (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch0 = null;
      if (ptrs.size === 0 && moved < 10 && performance.now() - downT < 400) { this.dragged = false; this.onTap && this.onTap(e.clientX, e.clientY, e.pointerType); }
      else if (ptrs.size === 0) this.dragged = true;
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('pointermove', (e) => {
      const prev = ptrs.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      prev.x = e.clientX; prev.y = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (ptrs.size === 2 && pinch0) {
        const [p, q] = [...ptrs.values()];
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d > 10) { this.onPinch && this.onPinch(d / pinch0); pinch0 = d; }
        return;
      }
      if (ptrs.size !== 1) return;
      // on « attrape » le ciel : il suit le doigt
      const k = (this.fovRad || 1.4) / (window.innerHeight || 800);
      if (this.sensor && this.hasRel && this.useSensors) this.yawOffset += dx * k;
      else {
        this.mouse.yaw += dx * k;
        this.mouse.pitch = THREE.MathUtils.clamp(this.mouse.pitch + dy * k, -1.55, 1.55);
      }
    });
    this.keys = new Set();
    window.addEventListener('keydown', (e) => this.keys.add(e.key.toLowerCase()));
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
  }

  startSensors() {
    // 1) API Generic Sensor (Chrome Android) : quaternions à 60 Hz
    let genericRel = false;
    try {
      if ('RelativeOrientationSensor' in window) {
        const s = new window.RelativeOrientationSensor({ frequency: 60, referenceFrame: 'screen' });
        s.addEventListener('reading', () => { fromSensor(this.rel, s.quaternion); this.hasRel = true; this.relT = performance.now(); this.sensor = true; });
        s.addEventListener('error', () => { genericRel = false; });
        s.start(); genericRel = true;
      }
      if ('AbsoluteOrientationSensor' in window) {
        const a = new window.AbsoluteOrientationSensor({ frequency: 20, referenceFrame: 'screen' });
        a.addEventListener('reading', () => { fromSensor(this.abs, a.quaternion); this.hasAbs = true; this.absFromSensor = true; this.absT = performance.now(); });
        a.start();
      }
    } catch (e) { /* API indisponible */ }
    this.genericRel = () => genericRel && performance.now() - this.relT < 500;

    // 2) événements DeviceOrientation (tous navigateurs, iOS compris)
    window.addEventListener('deviceorientation', (e) => {
      if (e.alpha === null) return;
      this.sensor = true;
      if (!this.genericRel()) { fromEuler(this.rel, e.alpha, e.beta, e.gamma, this.screenOrient); this.hasRel = true; this.relT = performance.now(); }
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
    if (this.externalQ) { this.rel.copy(this.externalQ); this.hasRel = true; this.sensor = true; this.relT = performance.now(); }
    if (this.sensor && this.hasRel && this.useSensors !== false) {
      this.source = this.externalQ ? 'caméra + capteurs (ARCore)' : this.genericRel() ? 'gyroscope (Sensor API)' : 'DeviceOrientation';
      // --- recalage lent du nord par la boussole ---
      if (this.hasAbs && performance.now() - this.absT < 1000) {
        const ar = azimuth(this.rel), aa = azimuth(this.abs);
        if (ar !== null && aa !== null) {
          const d = wrap(aa - ar);
          if (this.northOffset === null) this.northOffset = d;
          else {
            const err = wrap(d - this.northOffset);
            // les sauts brusques de la boussole (perturbations magnétiques) sont très atténués
            const tau = Math.abs(err) > 0.35 ? 25 : 4;
            this.northOffset = wrap(this.northOffset + err * (1 - Math.exp(-dt / tau)));
          }
        }
        this.source += ' + boussole';
      }
      this.raw.copy(this.rel);
      if (this.northOffset !== null) this.raw.premultiply(q0.setFromAxisAngle(Y, -this.northOffset));
      if (this.yawOffset) this.raw.premultiply(q0.setFromAxisAngle(Y, this.yawOffset));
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

  // fait correspondre la direction actuelle du regard avec l'azimut donné (radians, 0 = nord)
  alignYawTo(azimuthTarget = 0) {
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.quaternion);
    const cur = Math.atan2(f.x, -f.z);
    this.yawOffset += cur - azimuthTarget;
  }
}

export function headYaw(q) { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q); return Math.atan2(-f.x, -f.z); }
export function headPitch(q) { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q); return Math.asin(THREE.MathUtils.clamp(f.y, -1, 1)); }
