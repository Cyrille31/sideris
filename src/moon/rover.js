// Jeep lunaire (inspirée des rovers lunaires) : modèle, physique simple et suivi du terrain.
import * as THREE from 'three';
import { heightAt } from './terrain.js';

export const WHEELBASE = 2.3, TRACK = 1.8, WHEEL_R = 0.41;

export class Rover {
  constructor() {
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    const alu = new THREE.MeshStandardMaterial({ color: 0xb9bcc2, roughness: 0.45, metalness: 0.5 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x33363b, roughness: 0.8, metalness: 0.3 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xc9962e, roughness: 0.35, metalness: 0.5, emissive: 0x1a1000 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x5a6b7a, roughness: 0.9 });
    const mesh = (geo, mat, x, y, z, parent = this.body) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
    };
    // châssis
    mesh(new THREE.BoxGeometry(1.5, 0.08, 2.9), alu, 0, 0.72, 0);
    for (const x of [-0.75, 0.75]) mesh(new THREE.BoxGeometry(0.06, 0.12, 3.0), alu, x, 0.7, 0);
    mesh(new THREE.BoxGeometry(1.4, 0.3, 0.5), gold, 0, 0.9, -1.25); // batterie avant
    mesh(new THREE.BoxGeometry(1.3, 0.25, 0.6), alu, 0, 0.88, 1.2);   // coffre arrière
    // sièges
    for (const x of [-0.38, 0.38]) {
      mesh(new THREE.BoxGeometry(0.5, 0.06, 0.5), seatMat, x, 0.95, 0.15);
      mesh(new THREE.BoxGeometry(0.5, 0.55, 0.06), seatMat, x, 1.2, 0.42);
      for (const s of [-0.24, 0.24]) mesh(new THREE.BoxGeometry(0.03, 0.03, 0.5), alu, x + s, 1.12, 0.15);
    }
    // console et manche
    mesh(new THREE.BoxGeometry(0.35, 0.3, 0.12), dark, 0, 1.15, -0.45);
    mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.35, 6), alu, 0, 1.0, -0.2);
    mesh(new THREE.BoxGeometry(0.28, 0.2, 0.04), new THREE.MeshBasicMaterial({ color: 0x223355 }), 0, 1.2, -0.52);
    // antenne grand gain
    mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 6), alu, -0.5, 1.4, -1.1);
    const dish = mesh(new THREE.SphereGeometry(0.45, 20, 8, 0, Math.PI * 2, 0, 0.5), new THREE.MeshStandardMaterial({ color: 0xeeeeee, side: THREE.DoubleSide, roughness: 0.4 }), -0.5, 1.95, -1.1);
    dish.rotation.x = -1.1;
    mesh(new THREE.ConeGeometry(0.06, 0.3, 8), alu, 0.5, 1.4, -1.1); // antenne basse
    // caméra TV
    mesh(new THREE.BoxGeometry(0.15, 0.15, 0.3), gold, 0.45, 1.2, -1.5);
    // garde-boue et roues
    this.wheels = [];
    const tire = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.23, 28, 1, true);
    const wireMat = new THREE.MeshStandardMaterial({ color: 0x8c8f94, roughness: 0.6, metalness: 0.5, wireframe: false });
    const hubGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.25, 12);
    for (const [x, z] of [[-TRACK / 2, -WHEELBASE / 2], [TRACK / 2, -WHEELBASE / 2], [-TRACK / 2, WHEELBASE / 2], [TRACK / 2, WHEELBASE / 2]]) {
      const pivot = new THREE.Group(); pivot.position.set(x, WHEEL_R, z); this.body.add(pivot);
      const w = new THREE.Group(); pivot.add(w);
      const t = new THREE.Mesh(tire, wireMat); t.rotation.z = Math.PI / 2; t.castShadow = true; w.add(t);
      // chevrons de bande de roulement
      for (let k = 0; k < 18; k++) {
        const ch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.05), dark);
        const a = (k / 18) * Math.PI * 2;
        ch.position.set(0, Math.cos(a) * (WHEEL_R + 0.01), Math.sin(a) * (WHEEL_R + 0.01));
        ch.rotation.x = -a; ch.castShadow = true; w.add(ch);
      }
      const hub = new THREE.Mesh(hubGeo, alu); hub.rotation.z = Math.PI / 2; w.add(hub);
      for (let k = 0; k < 6; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.02, WHEEL_R * 2 - 0.05, 0.02), alu); sp.rotation.x = (k / 6) * Math.PI; w.add(sp); }
      const fender = mesh(new THREE.CylinderGeometry(WHEEL_R + 0.08, WHEEL_R + 0.08, 0.3, 16, 1, true, -Math.PI / 2.2, Math.PI / 1.1), alu, x, WHEEL_R, z);
      fender.rotation.z = Math.PI / 2; fender.material = new THREE.MeshStandardMaterial({ color: 0xb9bcc2, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide });
      this.wheels.push({ pivot, w, x, z, front: z < 0 });
    }
    // état
    this.pos = new THREE.Vector3(6, 0, 12);
    this.heading = -0.6; // radians (rotation autour de Y)
    this.speed = 0;
    this.steer = 0;
    this.roll = 0;
    this.quat = new THREE.Quaternion();
    this.place();
  }

  forward(out = new THREE.Vector3()) { return out.set(-Math.sin(this.heading), 0, -Math.cos(this.heading)); }

  // throttle, steer ∈ [-1, 1]
  update(dt, throttle, steer, collide) {
    const vmax = 3.6;
    const target = throttle * vmax;
    const acc = Math.abs(target) > Math.abs(this.speed) ? 1.3 : 2.5;
    this.speed += THREE.MathUtils.clamp(target - this.speed, -acc * dt, acc * dt);
    this.steer += (steer - this.steer) * Math.min(1, dt * 4);
    const yawRate = (this.speed * Math.tan(this.steer * 0.45)) / WHEELBASE;
    this.heading -= yawRate * dt;
    const f = this.forward();
    const nx = this.pos.x + f.x * this.speed * dt, nz = this.pos.z + f.z * this.speed * dt;
    if (collide && collide(nx, nz, 1.6)) { this.speed *= -0.2; }
    else { this.pos.x = nx; this.pos.z = nz; }
    this.roll += (this.speed * dt) / WHEEL_R;
    this.place();
  }

  place() {
    // suivi du terrain : hauteur aux 4 roues
    const f = this.forward(), r = new THREE.Vector3(-f.z, 0, f.x);
    const pts = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => {
      const x = this.pos.x + r.x * sx * TRACK / 2 - f.x * sz * WHEELBASE / 2;
      const z = this.pos.z + r.z * sx * TRACK / 2 - f.z * sz * WHEELBASE / 2;
      return heightAt(x, z);
    });
    const front = (pts[0] + pts[1]) / 2, back = (pts[2] + pts[3]) / 2;
    const left = (pts[0] + pts[2]) / 2, right = (pts[1] + pts[3]) / 2;
    const pitch = Math.atan2(front - back, WHEELBASE);
    const rollA = Math.atan2(left - right, TRACK);
    this.pos.y = (pts[0] + pts[1] + pts[2] + pts[3]) / 4;
    this.group.position.copy(this.pos);
    this.group.rotation.set(pitch, this.heading, -rollA, 'YXZ');
    this.group.updateMatrixWorld(true);
    for (const w of this.wheels) {
      w.w.rotation.x = -this.roll;
      w.pivot.rotation.y = (w.front ? 1 : -1) * this.steer * 0.45;
    }
  }

  // position monde des points de contact gauche/droite (pour les traces)
  contacts() {
    return [-TRACK / 2, TRACK / 2].map((x) => new THREE.Vector3(x, 0.02, WHEELBASE / 2).applyMatrix4(this.group.matrixWorld));
  }
  seatEye(out = new THREE.Vector3()) { return out.set(-0.38, 1.62, 0.15).applyMatrix4(this.group.matrixWorld); }
}
