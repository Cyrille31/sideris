// Jeep lunaire : Lunar Roving Vehicle des missions Apollo 15, 16 et 17, modélisé d'après les
// photographies prises sur la Lune : dimensions réelles (empattement 2,29 m, voie 1,83 m,
// roues de 81,8 cm), pneus en maille d'acier gris sombre à chevrons de titane, grands disques
// de moyeu clairs, garde-boue en fibre de verre orange-brun cabossés (rallonge réparée au
// ruban adhésif), sièges à larges sangles noires (un dossier un peu tordu), console poussiéreuse,
// manche orange, caméra de télévision en feuille dorée, antenne « parapluie » dorée sur un grand
// mât (toujours pointée vers la Terre), antenne blanche, porte-outils arrière, câbles pendants,
// bandes de repérage sur le châssis et voile de poussière lunaire partout.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { heightAt } from './terrain.js';
import { goldFoilTextures, beadedPanelTextures, consoleTexture, fenderTexture, tireTexture, hubTexture, strapTexture, chassisPanelTexture, dirtyWhiteTexture, wireMeshTexture } from './textures.js';

export const WHEELBASE = 2.29, TRACK = 1.83, WHEEL_R = 0.409;

// Voile de poussière : le matériau est mélangé à la couleur du régolithe selon un bruit
// (taches, traînées), davantage sur les faces tournées vers le haut et vers le bas du véhicule.
function dusty(mat, amount = 0.35) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDW; varying vec3 vDN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvDW = (modelMatrix * vec4(transformed, 1.0)).xyz; vDN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vDW; varying vec3 vDN;
        float dh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float dn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(dh(i), dh(i + vec3(1,0,0)), f.x), mix(dh(i + vec3(0,1,0)), dh(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(dh(i + vec3(0,0,1)), dh(i + vec3(1,0,1)), f.x), mix(dh(i + vec3(0,1,1)), dh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          float n = dn(vDW * 7.0) * 0.6 + dn(vDW * 23.0) * 0.4;
          float d = ${amount.toFixed(2)} * (0.45 + 0.9 * n) + max(vDN.y, 0.0) * ${(amount * 0.6).toFixed(2)};
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.53, 0.5, 0.46), clamp(d, 0.0, 0.85));
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 1.0, ${(amount * 0.8).toFixed(2)});`);
  };
  return mat;
}

let MAT = null;
function materials() {
  if (MAT) return MAT;
  const gold = goldFoilTextures(), bead = beadedPanelTextures();
  const std = (o, dust = 0.3) => dusty(new THREE.MeshStandardMaterial(o), dust);
  const tire = tireTexture(); tire.repeat.set(1, 1);
  MAT = {
    alu: std({ color: 0xbdbfc2, metalness: 0.7, roughness: 0.45 }, 0.35),
    aluDull: std({ color: 0xa3a5a8, metalness: 0.5, roughness: 0.6 }, 0.4),
    white: std({ map: dirtyWhiteTexture(111), roughness: 0.85 }, 0.25),
    box: std({ map: dirtyWhiteTexture(222), roughness: 0.85 }, 0.3),
    gold: std({ map: gold.map, normalMap: gold.normalMap, metalness: 0.85, roughness: 0.35 }, 0.15),
    floor: std({ map: bead.map, normalMap: bead.normalMap, metalness: 0.55, roughness: 0.55 }, 0.45),
    black: std({ color: 0x1f2022, roughness: 0.6, metalness: 0.2 }, 0.25),
    fender: std({ map: fenderTexture(), roughness: 0.65, metalness: 0, side: THREE.DoubleSide }, 0.18),
    tape: std({ color: 0x8b8d90, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }, 0.3),
    mirror: std({ color: 0xdcdee2, metalness: 1, roughness: 0.2 }, 0.3),
    titanium: std({ color: 0x8e9196, metalness: 0.7, roughness: 0.5 }, 0.3),
    tire: std({ map: tire, alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.7 }, 0.25),
    hub: std({ map: hubTexture(), metalness: 0.45, roughness: 0.55 }, 0.12),
    straps: std({ map: strapTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }, 0.2),
    panel: std({ map: chassisPanelTexture(), roughness: 0.8 }, 0.2),
    console: std({ map: consoleTexture(), roughness: 0.6, metalness: 0.1 }, 0.35),
    orange: std({ color: 0xa8552c, roughness: 0.6 }, 0.2),
    dishMesh: std({ color: 0xc9b37a, map: wireMeshTexture(), alphaTest: 0.2, side: THREE.DoubleSide, metalness: 0.8, roughness: 0.4 }, 0.15),
    lens: new THREE.MeshStandardMaterial({ color: 0x0a0c12, metalness: 0.9, roughness: 0.08 }),
    cable: std({ color: 0x3a3a3c, roughness: 0.7 }, 0.2),
  };
  MAT.dishMesh.map.repeat.set(5, 5);
  return MAT;
}

// --- aides de construction ---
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
  const m = mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 8), mat, parent);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(_up, B.clone().sub(A).normalize());
  return m;
}
// câble souple qui pend entre deux points
function cable(parent, mat, a, b, sag = 0.12, r = 0.0045) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const pts = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(A.clone().lerp(B, t).add(new THREE.Vector3(0, -sag * 4 * t * (1 - t), 0))); }
  return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, r, 5), mat, parent);
}
// petites bosses et déformations (pièces cabossées)
function dent(geo, amp, seed) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 23 + seed) * Math.sin(v.y * 19 + seed * 2) * Math.sin(v.z * 29 + seed * 3);
    v.multiplyScalar(1 + amp * n);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildWheel(M, side) {
  const w = new THREE.Group();
  const R = WHEEL_R, W = 0.23;
  // pneu : maille tressée serrée avec chevrons (texture), légèrement bombée
  const tire = new THREE.CylinderGeometry(R, R, W, 64, 4, true);
  { const p = tire.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / (W / 2); const k = 1 + 0.02 * (1 - y * y); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } tire.computeVertexNormals(); }
  mesh(tire, M.tire, w, 0, 0, 0, 0, 0, Math.PI / 2);
  // flancs en maille (côtés du pneu)
  for (const s of [-1, 1]) mesh(new THREE.RingGeometry(0.33, R * 1.01, 48, 1), M.tire, w, s * W / 2, 0, 0, 0, s * Math.PI / 2, 0);
  // chevrons en relief
  const parts = [];
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(0.11, 0.008, 0.024); g.rotateY(s * 0.5); g.translate(s * 0.045, R * 1.02 + 0.004, 0); g.rotateX(a); parts.push(g); }
  }
  mesh(mergeGeometries(parts), M.titanium, w);
  // grand disque de moyeu clair (côté extérieur) et moteur de roue (intérieur)
  mesh(new THREE.CircleGeometry(0.335, 40), M.hub, w, side * 0.105, 0, 0, 0, side * Math.PI / 2, 0);
  mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.05, 16), M.aluDull, w, side * 0.12, 0, 0, 0, 0, Math.PI / 2);
  mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.14, 20), M.black, w, -side * 0.08, 0, 0, 0, 0, Math.PI / 2);
  return w;
}

function buildHighGainAntenna(M, parent) {
  // antenne « parapluie » : maille dorée de 91 cm, 10 baleines, sous-réflecteur au bout d'une tige
  const g = new THREE.Group(); parent.add(g);
  const dish = new THREE.Group(); g.add(dish);
  const Rd = 0.455, prof = [];
  for (let i = 0; i <= 16; i++) { const r = (i / 16) * Rd; prof.push(new THREE.Vector2(r, (r * r) / (4 * 0.28))); }
  mesh(new THREE.LatheGeometry(prof, 10), M.dishMesh, dish); // 10 pans comme un parapluie
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const pts = prof.map((p) => new THREE.Vector3(Math.sin(a) * p.x, p.y + 0.004, Math.cos(a) * p.x));
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.005, 4), M.alu, dish);
  }
  tube(dish, M.alu, [0, 0, 0], [0, 0.42, 0], 0.007);
  mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.06, 10), M.white, dish, 0, 0.44, 0);
  mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 12), M.alu, dish, 0, 0.475, 0);
  mesh(new THREE.BoxGeometry(0.1, 0.08, 0.08), M.alu, dish, 0, -0.03, 0); // cardan
  return { group: g, dish };
}

export class Rover {
  constructor() {
    const M = materials();
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    const B = this.body;
    const yF = 0.48;

    // ---- châssis ----
    for (const x of [-0.56, 0.56]) {
      tube(B, M.alu, [x, yF, -1.45], [x, yF, 1.45], 0.024);
      // panneau latéral avec bandes de repérage noires et blanches
      mesh(new THREE.PlaneGeometry(2.0, 0.075), M.panel, B, x * 1.005, yF - 0.04, 0, 0, Math.sign(x) * Math.PI / 2, 0);
    }
    for (const z of [-1.45, -0.62, 0.62, 1.45]) tube(B, M.alu, [-0.56, yF, z], [0.56, yF, z], 0.02);
    mesh(new THREE.BoxGeometry(1.1, 0.012, 1.22), M.floor, B, 0, yF + 0.012, 0);
    for (const x of [-0.33, 0.33]) mesh(new THREE.BoxGeometry(0.42, 0.01, 0.3), M.floor, B, x, yF + 0.06, -0.47, 0.35, 0, 0);
    // boîtiers sous le plancher central (électronique de commande)
    mesh(new THREE.BoxGeometry(0.9, 0.1, 0.5), M.box, B, 0, yF - 0.07, 0.1);

    // ---- avant : batteries et électronique (blanc sali), radiateurs ----
    for (const x of [-0.26, 0.26]) {
      mesh(new THREE.BoxGeometry(0.44, 0.18, 0.6), M.box, B, x, yF + 0.1, -1.0);
      mesh(new THREE.BoxGeometry(0.4, 0.008, 0.5), M.mirror, B, x, yF + 0.195, -1.0);
    }
    // capots anti-poussière relevés
    for (const x of [-0.26, 0.26]) { const cv = new THREE.Group(); cv.position.set(x, yF + 0.2, -0.72); cv.rotation.x = 1.05 + x * 0.1; B.add(cv); mesh(new THREE.BoxGeometry(0.42, 0.01, 0.5), M.white, cv, 0, 0, -0.25); }
    // ---- mât de l'antenne grand gain (avant gauche), avec la caméra TV dorée et le LCRU ----
    const mx = -0.42, mz = -1.42;
    tube(B, M.alu, [mx, yF, mz], [mx, yF + 1.45, mz], 0.017);
    tube(B, M.alu, [mx + 0.06, yF + 0.2, mz], [mx + 0.02, yF + 1.2, mz], 0.009);
    const hga = buildHighGainAntenna(M, B);
    hga.group.position.set(mx, yF + 1.5, mz);
    this.hga = hga;
    // LCRU : boîtier blanc sali, au pied du mât
    mesh(new THREE.BoxGeometry(0.36, 0.26, 0.24), M.box, B, mx + 0.12, yF + 0.32, mz + 0.05);
    mesh(new THREE.BoxGeometry(0.36, 0.01, 0.24), M.mirror, B, mx + 0.12, yF + 0.455, mz + 0.05);
    // caméra de télévision (GCTA) dans sa feuille dorée froissée
    const cam = new THREE.Group(); cam.position.set(mx - 0.05, yF + 0.7, mz - 0.1); cam.rotation.y = 0.35; B.add(cam);
    mesh(new THREE.BoxGeometry(0.16, 0.36, 0.2), M.gold, cam);
    mesh(new THREE.BoxGeometry(0.12, 0.1, 0.12), M.gold, cam, 0, 0.21, 0.02);
    mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.09, 14), M.black, cam, 0, 0.05, -0.14, Math.PI / 2);
    mesh(new THREE.CircleGeometry(0.035, 14), M.lens, cam, 0, 0.05, -0.186, Math.PI);
    // rallonge de garde-boue avant arrachée/rafistolée (Apollo 17 : cartes et ruban adhésif)
    const patch = mesh(dent(new THREE.PlaneGeometry(0.3, 0.24, 6, 6), 0.06, 3), M.tape, B, -TRACK / 2 - 0.02, WHEEL_R + 0.18, -WHEELBASE / 2 - 0.5, -0.9, 0.15, 0.2);
    void patch;

    // ---- console de commande (poussiéreuse), antenne basse blanche, manche orange ----
    tube(B, M.alu, [0, yF, -0.62], [0, yF + 0.36, -0.62], 0.022);
    const con = new THREE.Group(); con.position.set(0, yF + 0.5, -0.64); con.rotation.x = -0.5; B.add(con);
    mesh(new THREE.BoxGeometry(0.46, 0.34, 0.14), M.box, con);
    mesh(new THREE.PlaneGeometry(0.42, 0.3), M.console, con, 0, 0, 0.071);
    mesh(new THREE.BoxGeometry(0.01, 0.07, 0.01), M.black, con, 0.15, 0.2, 0.05); // ombre solaire
    // antenne basse : cylindre blanc au bout d'un mât, derrière la console
    tube(B, M.alu, [0.2, yF + 0.36, -0.68], [0.2, yF + 1.05, -0.68], 0.012);
    mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 14), M.white, B, 0.2, yF + 1.14, -0.68);
    mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 14), M.white, B, 0.2, yF + 1.04, -0.68);
    // manche en T (poignée orangée)
    tube(B, M.black, [0, yF + 0.06, -0.22], [0, yF + 0.3, -0.26], 0.02);
    tube(B, M.orange, [-0.07, yF + 0.31, -0.265], [0.07, yF + 0.31, -0.265], 0.018);
    mesh(new THREE.BoxGeometry(0.12, 0.08, 0.12), M.box, B, 0, yF + 0.05, -0.22);

    // ---- sièges : cadres tubulaires, larges sangles noires ; un dossier un peu tordu ----
    for (const x of [-0.33, 0.33]) {
      const s = new THREE.Group(); s.position.set(x, yF + 0.12, 0.1); B.add(s);
      const w = 0.46, d = 0.46;
      tube(s, M.alu, [-w / 2, 0, -d / 2], [w / 2, 0, -d / 2]); tube(s, M.alu, [-w / 2, 0, d / 2], [w / 2, 0, d / 2]);
      tube(s, M.alu, [-w / 2, 0, -d / 2], [-w / 2, 0, d / 2]); tube(s, M.alu, [w / 2, 0, -d / 2], [w / 2, 0, d / 2]);
      mesh(new THREE.PlaneGeometry(w - 0.02, d - 0.02), M.straps, s, 0, 0.005, 0, -Math.PI / 2);
      const back = new THREE.Group(); back.position.set(0, 0, d / 2);
      back.rotation.set(x < 0 ? -0.18 : -0.27, 0, x < 0 ? 0 : 0.05); // le dossier droit est légèrement de travers
      s.add(back);
      tube(back, M.alu, [-w / 2, 0, 0], [-w / 2, 0.62, 0]); tube(back, M.alu, [w / 2, 0, 0], [w / 2 + (x > 0 ? 0.03 : 0), 0.62, 0]);
      tube(back, M.alu, [-w / 2, 0.62, 0], [w / 2 + (x > 0 ? 0.03 : 0), 0.62, 0]);
      mesh(new THREE.PlaneGeometry(w - 0.02, 0.58), M.straps, back, 0, 0.31, 0.004);
      const sx = Math.sign(x) * (w / 2 + 0.02);
      tube(s, M.alu, [sx, 0.22, -0.18], [sx, 0.22, 0.2], 0.012); tube(s, M.alu, [sx, 0, -0.18], [sx, 0.22, -0.18], 0.012);
      // ceinture qui pend
      cable(s, M.black, [-Math.sign(x) * 0.2, 0.22, 0.2], [-Math.sign(x) * 0.12, 0.02, -0.15], 0.06, 0.012);
      for (const zz of [-d / 2, d / 2]) tube(s, M.alu, [0, 0, zz], [0, -0.12, zz], 0.014);
    }

    // ---- arrière : porte-outils haut, panneau nervuré incliné, outils, sacs ----
    const P = new THREE.Group(); P.position.set(0, yF, 1.08); B.add(P);
    mesh(new THREE.BoxGeometry(0.95, 0.62, 0.5), M.box, P, 0, 0.36, 0.05);
    for (const x of [-0.48, 0.48]) for (const z of [-0.2, 0.3]) tube(P, M.alu, [x, 0, z], [x, 0.7, z], 0.014);
    const ribbed = mesh(new THREE.BoxGeometry(0.5, 0.012, 0.42), M.floor, P, -0.18, 0.82, 0.0, -0.75, 0, 0);
    void ribbed;
    mesh(new THREE.BoxGeometry(0.3, 0.26, 0.22), M.gold, P, 0.25, 0.8, 0.05);
    const tools = [[-0.42, 1.0, -0.22, 0.2], [0.42, 0.95, -0.22, -0.15], [0.36, 1.05, 0.33, 0.1], [-0.36, 0.9, 0.33, -0.2]];
    for (const [x, len, z, tilt] of tools) tube(P, M.aluDull, [x, 0.1, z], [x + Math.sin(tilt) * 0.15, 0.1 + len, z], 0.011);
    mesh(new THREE.BoxGeometry(0.12, 0.005, 0.08), M.aluDull, P, -0.42, 1.12, -0.22);
    for (let k = 0; k < 3; k++) mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 10), M.alu, P, -0.05 + k * 0.05, 0.85, 0.3);

    // ---- câbles qui pendent ----
    cable(B, M.cable, [mx + 0.02, yF + 1.1, mz], [0, yF + 0.5, -0.66], 0.18);        // antenne -> console
    cable(B, M.cable, [0.2, yF + 0.95, -0.68], [0.05, yF + 0.45, -0.62], 0.05);    // antenne basse -> console
    cable(B, M.cable, [mx - 0.05, yF + 0.55, mz - 0.05], [mx + 0.12, yF + 0.2, mz + 0.05], 0.06); // caméra -> LCRU
    cable(B, M.cable, [0.3, yF + 0.12, -0.75], [0.45, yF + 0.6, 0.85], 0.25);      // le long du châssis

    // ---- roues, suspensions, garde-boue orange-brun cabossés ----
    this.wheels = [];
    for (const [x, z] of [[-TRACK / 2, -WHEELBASE / 2], [TRACK / 2, -WHEELBASE / 2], [-TRACK / 2, WHEELBASE / 2], [TRACK / 2, WHEELBASE / 2]]) {
      const side = Math.sign(x);
      const pivot = new THREE.Group(); pivot.position.set(x, WHEEL_R, z); B.add(pivot);
      const w = buildWheel(M, side); pivot.add(w);
      for (const [dy, dz] of [[0.08, 0.16], [-0.06, 0.16]]) {
        tube(B, M.alu, [side * 0.56, yF + dy * 0.3, z - dz], [x - side * 0.16, WHEEL_R + dy, z], 0.014);
        tube(B, M.alu, [side * 0.56, yF + dy * 0.3, z + dz], [x - side * 0.16, WHEEL_R + dy, z], 0.014);
      }
      tube(B, M.black, [side * 0.5, yF + 0.18, z + (z < 0 ? 0.25 : -0.25)], [x - side * 0.16, WHEEL_R + 0.05, z], 0.02);
      // garde-boue : arc au-dessus de la roue + bord intérieur, un peu cabossé
      const fg = dent(new THREE.CylinderGeometry(WHEEL_R + 0.08, WHEEL_R + 0.08, 0.34, 32, 2, true, Math.PI * 1.05, Math.PI * 0.9), 0.012, x * 3 + z);
      mesh(fg, M.fender, B, x, WHEEL_R, z, 0, 0, -Math.PI / 2);
      const lip = new THREE.CylinderGeometry(WHEEL_R + 0.08, WHEEL_R + 0.08, 0.025, 32, 1, true, Math.PI * 1.05, Math.PI * 0.9);
      mesh(lip, M.fender, B, x + side * 0.17, WHEEL_R, z, 0, 0, -Math.PI / 2);
      this.wheels.push({ pivot, w, x, z, front: z < 0 });
    }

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
    this._dt = dt;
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
      return this.groundAt ? this.groundAt(x, z) : heightAt(x, z);
    });
    const front = (pts[0] + pts[1]) / 2, back = (pts[2] + pts[3]) / 2;
    const left = (pts[0] + pts[2]) / 2, right = (pts[1] + pts[3]) / 2;
    const pitch = Math.atan2(front - back, WHEELBASE);
    const rollA = Math.atan2(left - right, TRACK);
    // suspension et gravité lunaire (1,62 m/s²) : sur une pierre, la jeep est projetée et retombe lentement
    const target = (pts[0] + pts[1] + pts[2] + pts[3]) / 4;
    const dt = this._dt || 0;
    if (this.vy === undefined || dt === 0) { this.vy = 0; this.pos.y = target; }
    else {
      const rise = (target - (this._lastTarget ?? target)) / dt;
      if (this.pos.y <= target + 0.005) { this.pos.y = target; this.vy = rise > 0.4 ? rise * 0.85 : 0; }
      else { this.vy -= 1.62 * dt; this.pos.y = Math.max(target, this.pos.y + this.vy * dt); if (this.pos.y === target) this.vy = 0; }
      if (this.vy > 0 && this.pos.y >= target) this.pos.y += this.vy * dt;
    }
    this._lastTarget = target;
    this.group.position.copy(this.pos);
    this.group.rotation.set(pitch, this.heading, -rollA, 'YXZ');
    this.group.updateMatrixWorld(true);
    for (const w of this.wheels) {
      w.w.rotation.x = -this.roll;
      w.pivot.rotation.y = (w.front ? -1 : 1) * this.steer * 0.4; // braquer à droite : roues avant vers la droite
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
