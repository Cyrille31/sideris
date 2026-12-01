// Jeep lunaire : modèle détaillé du Lunar Roving Vehicle des missions Apollo 15, 16 et 17,
// d'après ses dimensions réelles (empattement 2,29 m, voie 1,83 m, roues de 81,8 cm,
// longueur 3,1 m), ses matériaux (châssis en tubes d'aluminium, plancher nervuré, pneus en
// maille de fils d'acier à chevrons de titane, garde-boue en fibre de verre, couvertures
// thermiques en tissu bêta, isolant doré, console noire à cadrans, sièges à sangles,
// antenne grand gain « parapluie », antenne hélicoïdale, caméra de télévision, porte-outils),
// plus une physique simple et le suivi du terrain.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { heightAt } from './terrain.js';
import { wireMeshTexture, betaClothTextures, goldFoilTextures, beadedPanelTextures, webbingTexture, consoleTexture } from './textures.js';

export const WHEELBASE = 2.29, TRACK = 1.83, WHEEL_R = 0.409;

let MAT = null;
function materials() {
  if (MAT) return MAT;
  const beta = betaClothTextures(), gold = goldFoilTextures(), bead = beadedPanelTextures();
  const web = webbingTexture();
  MAT = {
    alu: new THREE.MeshStandardMaterial({ color: 0xc3c6ca, metalness: 0.85, roughness: 0.38 }),
    aluDull: new THREE.MeshStandardMaterial({ color: 0xa6a9ae, metalness: 0.6, roughness: 0.55 }),
    beta: new THREE.MeshStandardMaterial({ map: beta.map, normalMap: beta.normalMap, roughness: 0.92, metalness: 0 }),
    gold: new THREE.MeshStandardMaterial({ map: gold.map, normalMap: gold.normalMap, metalness: 0.9, roughness: 0.32 }),
    floor: new THREE.MeshStandardMaterial({ map: bead.map, normalMap: bead.normalMap, metalness: 0.7, roughness: 0.45 }),
    black: new THREE.MeshStandardMaterial({ color: 0x1d1e20, roughness: 0.55, metalness: 0.2 }),
    fender: new THREE.MeshStandardMaterial({ color: 0xcdc9c0, roughness: 0.72, metalness: 0, side: THREE.DoubleSide }),
    mirror: new THREE.MeshStandardMaterial({ color: 0xe4e6ea, metalness: 1, roughness: 0.12 }),
    titanium: new THREE.MeshStandardMaterial({ color: 0x8e9196, metalness: 0.8, roughness: 0.42 }),
    tire: new THREE.MeshStandardMaterial({ map: wireMeshTexture(), alphaTest: 0.35, transparent: false, side: THREE.DoubleSide, metalness: 0.7, roughness: 0.45 }),
    webbing: new THREE.MeshStandardMaterial({ map: web, roughness: 0.85, side: THREE.DoubleSide }),
    console: new THREE.MeshStandardMaterial({ map: consoleTexture(), roughness: 0.5, metalness: 0.1 }),
    dishMesh: new THREE.MeshStandardMaterial({ color: 0xd6cfb2, map: wireMeshTexture(), alphaTest: 0.25, side: THREE.DoubleSide, metalness: 0.9, roughness: 0.35 }),
    white: new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.75 }),
    lens: new THREE.MeshStandardMaterial({ color: 0x0a0c12, metalness: 0.9, roughness: 0.08 }),
  };
  MAT.dishMesh.map.repeat.set(6, 6);
  return MAT;
}

// --- petites aides de construction ---
function mesh(geo, mat, parent, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
const _up = new THREE.Vector3(0, 1, 0);
function tube(parent, mat, a, b, r = 0.016) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const m = mesh(new THREE.CylinderGeometry(r, r, len, 8), mat, parent);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(_up, B.clone().sub(A).normalize());
  return m;
}

function buildWheel(M, side) {
  const w = new THREE.Group();
  const R = WHEEL_R, W = 0.23;
  // pneu : maille tressée (transparente) + cadre intérieur anti-choc
  mesh(new THREE.CylinderGeometry(R, R, W, 56, 1, true), M.tire, w, 0, 0, 0, 0, 0, Math.PI / 2);
  mesh(new THREE.CylinderGeometry(R * 0.995, R * 0.995, W * 0.98, 56, 1, true), M.tire, w, 0, 0, 0, 0, Math.PI / 56, Math.PI / 2);
  mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.16, 32, 1, true), M.aluDull, w, 0, 0, 0, 0, 0, Math.PI / 2);
  // chevrons de titane rivetés sur la bande de roulement (50 % de la surface)
  const parts = [];
  const N = 24;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2;
    for (const s of [-1, 1]) {
      const g = new THREE.BoxGeometry(0.125, 0.006, 0.026);
      g.rotateY(s * 0.55);
      g.translate(s * 0.05, 0, s * 0.0);
      g.translate(0, R + 0.004, 0);
      g.rotateX(a);
      parts.push(g);
    }
  }
  mesh(mergeGeometries(parts), M.titanium, w);
  // moyeu en aluminium repoussé (côté extérieur) et moteur de roue (côté intérieur)
  const prof = [];
  for (let i = 0; i <= 12; i++) { const r = (i / 12) * 0.31; prof.push(new THREE.Vector2(r, 0.04 * (r / 0.31) ** 2)); }
  const hub = mesh(new THREE.LatheGeometry(prof, 32), M.alu, w, side * 0.1, 0, 0, 0, 0, side * -Math.PI / 2);
  hub.material = M.alu;
  mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.14, 20), M.black, w, -side * 0.09, 0, 0, 0, 0, Math.PI / 2);
  mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12), M.aluDull, w, side * 0.125, 0, 0, 0, 0, Math.PI / 2);
  for (let k = 0; k < 6; k++) { // rivets du moyeu
    const a = (k / 6) * Math.PI * 2;
    mesh(new THREE.SphereGeometry(0.012, 6, 4), M.aluDull, w, side * 0.12, Math.cos(a) * 0.08, Math.sin(a) * 0.08);
  }
  return w;
}

function buildHighGainAntenna(M, parent) {
  // antenne grand gain : parabole « parapluie » en maille dorée de 91 cm sur mât
  const g = new THREE.Group();
  parent.add(g);
  const prof = [];
  const Rd = 0.455;
  for (let i = 0; i <= 16; i++) { const r = (i / 16) * Rd; prof.push(new THREE.Vector2(r, (r * r) / (4 * 0.32))); }
  const dish = new THREE.Group();
  g.add(dish);
  mesh(new THREE.LatheGeometry(prof, 48), M.dishMesh, dish);
  for (let k = 0; k < 12; k++) { // nervures
    const a = (k / 12) * Math.PI * 2;
    const pts = prof.map((p) => new THREE.Vector3(Math.cos(a) * p.x, p.y + 0.003, Math.sin(a) * p.x));
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.004, 4), M.alu, dish);
  }
  tube(dish, M.alu, [0, 0, 0], [0, 0.32, 0], 0.006); // support du cornet
  mesh(new THREE.ConeGeometry(0.035, 0.07, 10), M.white, dish, 0, 0.32, 0, Math.PI);
  return { group: g, dish };
}

export class Rover {
  constructor() {
    const M = materials();
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    const B = this.body;
    const yF = 0.5; // hauteur du plancher

    // ---- châssis en tubes d'aluminium (avant, centre, arrière) ----
    for (const x of [-0.56, 0.56]) tube(B, M.alu, [x, yF, -1.42], [x, yF, 1.42], 0.022);
    for (const z of [-1.42, -0.62, 0.62, 1.42]) tube(B, M.alu, [-0.56, yF, z], [0.56, yF, z], 0.02);
    for (const z of [-1.0, 1.0]) tube(B, M.alu, [-0.56, yF - 0.03, z], [0.56, yF - 0.03, z], 0.016);
    // plancher central nervuré
    mesh(new THREE.BoxGeometry(1.1, 0.012, 1.22), M.floor, B, 0, yF + 0.012, 0);
    // repose-pieds inclinés
    for (const x of [-0.33, 0.33]) mesh(new THREE.BoxGeometry(0.42, 0.01, 0.32), M.floor, B, x, yF + 0.07, -0.48, 0.35, 0, 0);

    // ---- avant : batteries, électronique, radiateurs, LCRU ----
    for (const x of [-0.26, 0.26]) {
      mesh(new THREE.BoxGeometry(0.44, 0.2, 0.62), M.beta, B, x, yF + 0.12, -1.0);
      // radiateur miroir et capot anti-poussière relevé
      mesh(new THREE.BoxGeometry(0.4, 0.008, 0.5), M.mirror, B, x, yF + 0.225, -1.0);
      const cover = new THREE.Group(); cover.position.set(x, yF + 0.23, -0.72); cover.rotation.x = 1.15; B.add(cover);
      mesh(new THREE.BoxGeometry(0.42, 0.012, 0.52), M.beta, cover, 0, 0, -0.26);
    }
    mesh(new THREE.BoxGeometry(1.04, 0.06, 0.12), M.gold, B, 0, yF + 0.04, -1.36); // isolant doré à l'avant
    // LCRU (relais de communication) sur son support
    tube(B, M.alu, [0, yF, -1.38], [0, yF + 0.32, -1.38], 0.018);
    mesh(new THREE.BoxGeometry(0.46, 0.26, 0.3), M.beta, B, 0, yF + 0.46, -1.38);
    mesh(new THREE.BoxGeometry(0.46, 0.012, 0.3), M.mirror, B, 0, yF + 0.595, -1.38);
    // antenne grand gain (orientée vers la Terre)
    tube(B, M.alu, [-0.36, yF + 0.6, -1.32], [-0.36, yF + 1.32, -1.32], 0.016);
    const hga = buildHighGainAntenna(M, B);
    hga.group.position.set(-0.36, yF + 1.36, -1.32);
    this.hga = hga;
    // antenne basse (hélice)
    tube(B, M.alu, [0.36, yF + 0.6, -1.32], [0.36, yF + 0.95, -1.32], 0.012);
    const helix = []; for (let i = 0; i <= 90; i++) { const t = i / 90; helix.push(new THREE.Vector3(Math.cos(t * 28) * 0.035, t * 0.55, Math.sin(t * 28) * 0.035)); }
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix), 300, 0.004, 4), M.alu, B, 0.36, yF + 0.95, -1.32);
    // caméra de télévision couleur (GCTA) sur son mât, à l'avant
    tube(B, M.alu, [0.12, yF + 0.6, -1.55], [0.12, yF + 0.98, -1.55], 0.018);
    const cam = new THREE.Group(); cam.position.set(0.12, yF + 1.06, -1.55); cam.rotation.y = 0.25; B.add(cam);
    mesh(new THREE.BoxGeometry(0.17, 0.16, 0.3), M.gold, cam);
    mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 16), M.black, cam, 0, 0, -0.19, Math.PI / 2);
    mesh(new THREE.CircleGeometry(0.04, 16), M.lens, cam, 0, 0, -0.241, Math.PI);
    mesh(new THREE.BoxGeometry(0.19, 0.012, 0.32), M.mirror, cam, 0, 0.086, 0);

    // ---- console de commande et manche ----
    tube(B, M.alu, [0, yF, -0.6], [0, yF + 0.38, -0.6], 0.02);
    const con = new THREE.Group(); con.position.set(0, yF + 0.48, -0.62); con.rotation.x = -0.45; B.add(con);
    mesh(new THREE.BoxGeometry(0.44, 0.32, 0.06), M.black, con);
    mesh(new THREE.PlaneGeometry(0.42, 0.3), M.console, con, 0, 0, 0.031);
    mesh(new THREE.BoxGeometry(0.008, 0.06, 0.008), M.black, con, 0, 0.19, 0.0); // ombre solaire (cadran solaire)
    // manche en T entre les sièges
    tube(B, M.black, [0, yF + 0.05, -0.2], [0, yF + 0.28, -0.24], 0.018);
    tube(B, M.black, [-0.06, yF + 0.29, -0.245], [0.06, yF + 0.29, -0.245], 0.014);

    // ---- sièges : cadres tubulaires et sangles ----
    for (const x of [-0.33, 0.33]) {
      const s = new THREE.Group(); s.position.set(x, yF + 0.13, 0.12); B.add(s);
      const w = 0.46, d = 0.46;
      tube(s, M.alu, [-w / 2, 0, -d / 2], [w / 2, 0, -d / 2]); tube(s, M.alu, [-w / 2, 0, d / 2], [w / 2, 0, d / 2]);
      tube(s, M.alu, [-w / 2, 0, -d / 2], [-w / 2, 0, d / 2]); tube(s, M.alu, [w / 2, 0, -d / 2], [w / 2, 0, d / 2]);
      mesh(new THREE.PlaneGeometry(w - 0.02, d - 0.02), M.webbing, s, 0, 0.005, 0, -Math.PI / 2);
      const back = new THREE.Group(); back.position.set(0, 0, d / 2); back.rotation.x = -0.28; s.add(back);
      tube(back, M.alu, [-w / 2, 0, 0], [-w / 2, 0.5, 0]); tube(back, M.alu, [w / 2, 0, 0], [w / 2, 0.5, 0]); tube(back, M.alu, [-w / 2, 0.5, 0], [w / 2, 0.5, 0]);
      mesh(new THREE.PlaneGeometry(w - 0.02, 0.46), M.webbing, back, 0, 0.25, 0.005);
      // accoudoir extérieur et ceinture
      const sx = Math.sign(x) * (w / 2 + 0.02);
      tube(s, M.alu, [sx, 0.2, -0.15], [sx, 0.2, 0.2], 0.012); tube(s, M.alu, [sx, 0, -0.15], [sx, 0.2, -0.15], 0.012);
      mesh(new THREE.BoxGeometry(0.04, 0.003, 0.5), M.white, s, -Math.sign(x) * 0.12, 0.12, 0.05, 0.6, 0, 0);
      // pieds du siège
      for (const zz of [-d / 2, d / 2]) tube(s, M.alu, [0, 0, zz], [0, -0.12, zz], 0.014);
    }

    // ---- arrière : porte-outils et sacs d'échantillons ----
    const P = new THREE.Group(); P.position.set(0, yF, 1.05); B.add(P);
    for (const x of [-0.45, 0.45]) for (const z of [-0.28, 0.28]) tube(P, M.alu, [x, 0, z], [x, 0.55, z], 0.014);
    for (const z of [-0.28, 0.28]) tube(P, M.alu, [-0.45, 0.55, z], [0.45, 0.55, z], 0.014);
    for (const x of [-0.45, 0.45]) tube(P, M.alu, [x, 0.55, -0.28], [x, 0.55, 0.28], 0.014);
    mesh(new THREE.BoxGeometry(0.9, 0.02, 0.56), M.floor, P, 0, 0.12, 0);
    mesh(new THREE.BoxGeometry(0.34, 0.3, 0.26), M.gold, P, -0.2, 0.28, 0.05); // distributeur de sacs
    mesh(new THREE.BoxGeometry(0.3, 0.22, 0.24), M.beta, P, 0.22, 0.24, -0.05);
    // outils : pelle, râteau, pinces, tubes de carottage, gnomon
    const tools = [[-0.38, 0.95, -0.1, 0.25], [-0.3, 1.0, 0.12, -0.2], [0.38, 0.9, 0.1, 0.3], [0.3, 1.05, -0.15, -0.15]];
    for (const [x, len, z, tilt] of tools) tube(P, M.aluDull, [x, 0.12, z], [x + Math.sin(tilt) * 0.2, 0.12 + len, z], 0.011);
    mesh(new THREE.BoxGeometry(0.12, 0.005, 0.08), M.aluDull, P, -0.36, 1.08, -0.1); // pelle
    for (let k = 0; k < 6; k++) tube(P, M.aluDull, [-0.27 + k * 0.012, 1.12, 0.12], [-0.27 + k * 0.012, 1.2, 0.12], 0.003); // râteau
    for (let k = 0; k < 3; k++) mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.38, 10), M.alu, P, 0.05 + k * 0.05, 0.32, 0.22);
    // gnomon (trépied coloré pour l'échelle des photos)
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; tube(P, M.aluDull, [0.25 + Math.cos(a) * 0.05, 0.55, -0.2 + Math.sin(a) * 0.05], [0.25, 0.7, -0.2], 0.004); }
    tube(P, M.black, [0.25, 0.7, -0.2], [0.25, 0.85, -0.2], 0.005);

    // ---- roues, suspensions et garde-boue ----
    this.wheels = [];
    for (const [x, z] of [[-TRACK / 2, -WHEELBASE / 2], [TRACK / 2, -WHEELBASE / 2], [-TRACK / 2, WHEELBASE / 2], [TRACK / 2, WHEELBASE / 2]]) {
      const side = Math.sign(x);
      const pivot = new THREE.Group(); pivot.position.set(x, WHEEL_R, z); B.add(pivot);
      const w = buildWheel(M, side); pivot.add(w);
      // double triangle de suspension (barres de torsion)
      for (const [dy, dz] of [[0.08, 0.16], [-0.06, 0.16]]) {
        tube(B, M.alu, [side * 0.56, yF + dy * 0.3, z - dz], [x - side * 0.17, WHEEL_R + dy, z], 0.014);
        tube(B, M.alu, [side * 0.56, yF + dy * 0.3, z + dz], [x - side * 0.17, WHEEL_R + dy, z], 0.014);
      }
      // amortisseur
      tube(B, M.black, [side * 0.5, yF + 0.18, z + (z < 0 ? 0.25 : -0.25)], [x - side * 0.17, WHEEL_R + 0.05, z], 0.02);
      // garde-boue en fibre de verre, fixé au châssis (ne braque pas)
      // arc de cylindre au-dessus de la roue (axe = essieu)
      const fg = new THREE.CylinderGeometry(WHEEL_R + 0.075, WHEEL_R + 0.075, 0.33, 28, 1, true, Math.PI * 1.07, Math.PI * 0.86);
      mesh(fg, M.fender, B, x, WHEEL_R, z, 0, 0, -Math.PI / 2);
      this.wheels.push({ pivot, w, x, z, front: z < 0 });
    }

    // poussière : un voile gris sur tout le bas du véhicule est déjà donné par les textures
    this.group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

    // état
    this.pos = new THREE.Vector3(6, 0, 12);
    this.heading = -0.6;
    this.speed = 0;
    this.steer = 0;
    this.roll = 0;
    this.earthDir = null;
    this.place();
  }

  forward(out = new THREE.Vector3()) { return out.set(-Math.sin(this.heading), 0, -Math.cos(this.heading)); }

  // throttle, steer ∈ [-1, 1]
  update(dt, throttle, steer, collide) {
    const vmax = 3.6; // ≈ 13 km/h, vitesse maximale du LRV
    const target = throttle * vmax;
    const acc = Math.abs(target) > Math.abs(this.speed) ? 1.3 : 2.5;
    this.speed += THREE.MathUtils.clamp(target - this.speed, -acc * dt, acc * dt);
    this.steer += (steer - this.steer) * Math.min(1, dt * 4);
    // les 4 roues braquent (en sens opposé avant/arrière) : rayon de braquage ≈ 3 m
    const yawRate = (this.speed * 2 * Math.tan(this.steer * 0.4)) / WHEELBASE;
    this.heading -= yawRate * dt;
    const f = this.forward();
    const nx = this.pos.x + f.x * this.speed * dt, nz = this.pos.z + f.z * this.speed * dt;
    if (collide && collide(nx, nz, 1.6)) { this.speed *= -0.2; }
    else { this.pos.x = nx; this.pos.z = nz; }
    this.roll += (this.speed * dt) / WHEEL_R;
    this.place();
  }

  place() {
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
      w.pivot.rotation.y = (w.front ? 1 : -1) * this.steer * 0.4;
    }
    // l'antenne grand gain reste pointée vers la Terre
    if (this.earthDir && this.hga) {
      const g = this.hga.group;
      const target = g.getWorldPosition(new THREE.Vector3()).add(this.earthDir);
      g.lookAt(target);
      this.hga.dish.rotation.set(Math.PI / 2, 0, 0);
    }
  }

  contacts() {
    return [-TRACK / 2, TRACK / 2].map((x) => new THREE.Vector3(x, 0.02, WHEELBASE / 2).applyMatrix4(this.group.matrixWorld));
  }
  seatEye(out = new THREE.Vector3()) { return out.set(-0.33, 1.48, 0.12).applyMatrix4(this.group.matrixWorld); }
}
