// Orientation de la tête : capteurs du téléphone (DeviceOrientation) ou souris/clavier sur ordinateur.
import * as THREE from 'three';

const zee = new THREE.Vector3(0, 0, 1);
const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
const euler = new THREE.Euler();
const q0 = new THREE.Quaternion();

export class HeadTracker {
  constructor(dom) {
    this.quaternion = new THREE.Quaternion();
    this.sensor = false;
    this.absolute = false;
    this.yawOffset = 0;      // radians, appliqué autour de Y
    this.compassOffset = null;
    this.mouse = { yaw: 0, pitch: 0 };
    this.last = null;
    this.screenOrient = 0;
    const so = () => { this.screenOrient = THREE.MathUtils.degToRad((screen.orientation && screen.orientation.angle) || window.orientation || 0); };
    so();
    window.addEventListener('orientationchange', so);
    screen.orientation && screen.orientation.addEventListener && screen.orientation.addEventListener('change', so);

    const onAbs = (e) => { if (e.alpha === null) return; this.absolute = true; this.last = e; this.sensor = true; };
    const onRel = (e) => {
      if (e.alpha === null) return;
      if (this.absolute) return;
      if (e.webkitCompassHeading !== undefined && this.compassOffset === null && e.webkitCompassAccuracy >= 0) {
        this.compassOffset = e.alpha - (360 - e.webkitCompassHeading);
      }
      this.last = e; this.sensor = true;
    };
    if ('ondeviceorientationabsolute' in window) window.addEventListener('deviceorientationabsolute', onAbs);
    window.addEventListener('deviceorientation', onRel);

    // souris (glisser) pour tester sur ordinateur
    let drag = null;
    dom.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') drag = { x: e.clientX, y: e.clientY }; });
    window.addEventListener('pointerup', () => { drag = null; });
    window.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const k = 0.0035 * (this.zoomScale || 1);
      this.mouse.yaw -= (e.clientX - drag.x) * k;
      this.mouse.pitch = THREE.MathUtils.clamp(this.mouse.pitch - (e.clientY - drag.y) * k, -1.55, 1.55);
      drag = { x: e.clientX, y: e.clientY };
      this.dragged = true;
    });
    this.keys = new Set();
    window.addEventListener('keydown', (e) => this.keys.add(e.key.toLowerCase()));
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
  }

  static async requestPermission() {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission();
      if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission();
    } catch (e) { console.warn('Permission capteurs refusée', e); }
  }

  update(dt) {
    if (this.sensor && this.last) {
      const e = this.last;
      let alpha = e.alpha || 0;
      if (!this.absolute && this.compassOffset !== null) alpha -= this.compassOffset;
      const a = THREE.MathUtils.degToRad(alpha), b = THREE.MathUtils.degToRad(e.beta || 0), g = THREE.MathUtils.degToRad(e.gamma || 0);
      euler.set(b, a, -g, 'YXZ');
      this.quaternion.setFromEuler(euler);
      this.quaternion.multiply(q1);
      this.quaternion.multiply(q0.setFromAxisAngle(zee, -this.screenOrient));
    } else {
      const k = 1.2 * dt * (this.zoomScale || 1);
      if (this.keys.has('arrowleft')) this.mouse.yaw += k;
      if (this.keys.has('arrowright')) this.mouse.yaw -= k;
      if (this.keys.has('arrowup')) this.mouse.pitch = Math.min(1.55, this.mouse.pitch + k);
      if (this.keys.has('arrowdown')) this.mouse.pitch = Math.max(-1.55, this.mouse.pitch - k);
      euler.set(this.mouse.pitch, this.mouse.yaw, 0, 'YXZ');
      this.quaternion.setFromEuler(euler);
    }
    if (this.yawOffset) this.quaternion.premultiply(q0.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yawOffset));
    return this.quaternion;
  }

  // fait correspondre la direction actuelle du regard avec l'azimut donné (radians, 0 = nord)
  alignYawTo(azimuth = 0) {
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.quaternion);
    const cur = Math.atan2(f.x, -f.z); // azimut actuel (vers l'est positif)
    this.yawOffset += cur - azimuth;
  }
}

export function headYaw(q) { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q); return Math.atan2(-f.x, -f.z); }
export function headPitch(q) { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q); return Math.asin(THREE.MathUtils.clamp(f.y, -1, 1)); }
