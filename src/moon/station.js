// Base lunaire habitable : un bâtiment modulaire dans lequel on peut entrer.
//  - sas (deux portes coulissantes automatiques, scaphandres suspendus) ;
//  - pièce de vie (cuisine, table, canapé, écran, culture hydroponique) ;
//  - deux chambres ;
//  - laboratoire (paillasses, boîte à gants, microscope, échantillons, écrans) ;
//  - deux membres d'équipage animés qui vous regardent et vous saluent.
// Les éléments fixes sont fusionnés par matériau (peu d'appels de dessin) ; murs, meubles et personnes
// ont des collisions ; le plancher est légèrement surélevé.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { heightAt } from './terrain.js';

const FLOOR = 0.15;   // épaisseur de la dalle
const H = 2.7;        // hauteur sous plafond
const WT = 0.2;       // épaisseur des murs
// emprise : bâtiment principal et sas
const MAIN = { x0: -11, x1: 13, z0: -4, z1: 4 };
const LOCK = { x0: -1.5, x1: 1.5, z0: 4, z1: 7.5 };

export function buildStation() {
  const g = new THREE.Group();
  const base = heightAt(0, 0);
  const y0 = base + FLOOR; // niveau du plancher

  // ---------- matériaux ----------
  const M = {
    white: new THREE.MeshStandardMaterial({ color: 0xe9e7e2, roughness: 0.6, metalness: 0.05 }),
    inner: new THREE.MeshStandardMaterial({ color: 0xdcd8cf, roughness: 0.8, envMapIntensity: 0.35 }),
    grey: new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.5, metalness: 0.4 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.3, metalness: 0.7, envMapIntensity: 0.6 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2b2e34, roughness: 0.6, metalness: 0.2 }),
    black: new THREE.MeshStandardMaterial({ color: 0x111215, roughness: 0.5 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.7 }),
    counter: new THREE.MeshStandardMaterial({ color: 0x3c4048, roughness: 0.35, metalness: 0.1 }),
    cabinet: new THREE.MeshStandardMaterial({ color: 0xf2f1ec, roughness: 0.5, envMapIntensity: 0.4 }),
    fabricBlue: new THREE.MeshStandardMaterial({ color: 0x3d5f8f, roughness: 0.95 }),
    fabricRed: new THREE.MeshStandardMaterial({ color: 0xa8483e, roughness: 0.95 }),
    fabricGreen: new THREE.MeshStandardMaterial({ color: 0x4f7a5a, roughness: 0.95 }),
    sofa: new THREE.MeshStandardMaterial({ color: 0x5c6470, roughness: 0.95 }),
    pillow: new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.9 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x4caf50, roughness: 0.8, emissive: 0x0b2a0d }),
    gold: new THREE.MeshStandardMaterial({ color: 0xc9962e, roughness: 0.35, metalness: 0.6, emissive: 0x1a1000 }),
    panel: new THREE.MeshStandardMaterial({ color: 0x1b2f6b, roughness: 0.25, metalness: 0.6, emissive: 0x020410 }),
    regolith: new THREE.MeshStandardMaterial({ color: 0x8e8a83, roughness: 1 }),
    rock: new THREE.MeshStandardMaterial({ color: 0x6f6b66, roughness: 0.95, flatShading: true }),
    light: new THREE.MeshBasicMaterial({ color: 0xfff6e0 }),
    pinkLed: new THREE.MeshBasicMaterial({ color: 0xff6ad5 }),
    green: new THREE.MeshBasicMaterial({ color: 0x40ff70 }),
    red: new THREE.MeshBasicMaterial({ color: 0xff3020 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fc3e6, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false }),
    floor: new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.75, envMapIntensity: 0.4 }),
    earthScreen: new THREE.MeshBasicMaterial({ map: earthTexture() }),
    plotScreen: new THREE.MeshBasicMaterial({ map: plotTexture() }),
    codeScreen: new THREE.MeshBasicMaterial({ map: codeTexture() }),
    sign: new THREE.MeshStandardMaterial({ map: signTexture('BASE ASTROLUNE', '#1d3b78'), roughness: 0.6 }),
    signLock: new THREE.MeshStandardMaterial({ map: signTexture('SAS — AIRLOCK', '#8a1c1c'), roughness: 0.6 }),
    poster: new THREE.MeshStandardMaterial({ map: posterTexture(), roughness: 0.8 }),
    flag: new THREE.MeshStandardMaterial({ map: flagTexture(), side: THREE.DoubleSide, roughness: 0.8 }),
  };
  M.floor.map.repeat.set(24, 8);
  const NO_SHADOW = new Set([M.light, M.pinkLed, M.green, M.red, M.glass, M.earthScreen, M.plotScreen, M.codeScreen]);

  // ---------- accumulation des géométries fixes, fusionnées par matériau ----------
  const parts = new Map();
  const tmp = new THREE.Object3D();
  const put = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    tmp.position.set(x, y, z); tmp.rotation.set(rx, ry, rz); tmp.scale.set(sx, sy, sz); tmp.updateMatrix();
    const gg = geo.index ? geo.toNonIndexed() : geo.clone(); // tout en non indexé : fusion possible
    gg.applyMatrix4(tmp.matrix);
    if (!parts.has(mat)) parts.set(mat, []);
    parts.get(mat).push(gg);
  };
  // boîte par ses bornes (coordonnées locales, y relatif au plancher)
  const box = (mat, x0, x1, ya, yb, z0, z1) => put(new THREE.BoxGeometry(x1 - x0, yb - ya, z1 - z0), mat, (x0 + x1) / 2, y0 + (ya + yb) / 2, (z0 + z1) / 2);
  const cyl = (mat, r, h, x, y, z, seg = 16, rx = 0, rz = 0) => put(new THREE.CylinderGeometry(r, r, h, seg), mat, x, y0 + y, z, rx, 0, rz);
  const sph = (mat, r, x, y, z, seg = 16) => put(new THREE.SphereGeometry(r, seg, Math.max(6, seg / 2)), mat, x, y0 + y, z);

  // ---------- collisions ----------
  const segs = [];   // murs : segments 2D
  const rects = [];  // meubles : rectangles
  const circles = []; // poteaux, personnes
  const solid = (x0, x1, z0, z1) => rects.push({ x0, x1, z0, z1 });

  // ---------- dalle, socle, plafond, toit ----------
  put(new THREE.BoxGeometry(MAIN.x1 - MAIN.x0 + 0.3, FLOOR + 0.25, MAIN.z1 - MAIN.z0 + 0.3), M.grey, (MAIN.x0 + MAIN.x1) / 2, base + (FLOOR - 0.25) / 2, 0);
  put(new THREE.BoxGeometry(LOCK.x1 - LOCK.x0 + 0.3, FLOOR + 0.25, LOCK.z1 - LOCK.z0 + 0.3), M.grey, 0, base + (FLOOR - 0.25) / 2, (LOCK.z0 + LOCK.z1) / 2);
  // plancher (texture en grille)
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(MAIN.x1 - MAIN.x0, MAIN.z1 - MAIN.z0).rotateX(-Math.PI / 2), M.floor);
  fl.position.set((MAIN.x0 + MAIN.x1) / 2, y0 + 0.01, 0); fl.receiveShadow = true; g.add(fl);
  const fl2 = new THREE.Mesh(new THREE.PlaneGeometry(LOCK.x1 - LOCK.x0, LOCK.z1 - LOCK.z0).rotateX(-Math.PI / 2), M.dark);
  fl2.position.set(0, y0 + 0.01, (LOCK.z0 + LOCK.z1) / 2); fl2.receiveShadow = true; g.add(fl2);
  // marche devant le sas
  put(new THREE.BoxGeometry(2.1, FLOOR * 0.5, 0.6), M.grey, 0, base + FLOOR * 0.25, LOCK.z1 + 0.4);
  // toit : dalle + couche de régolithe (protection contre les radiations), sacs empilés sur les bords
  box(M.white, MAIN.x0 - 0.15, MAIN.x1 + 0.15, H, H + 0.25, MAIN.z0 - 0.15, MAIN.z1 + 0.15);
  box(M.white, LOCK.x0 - 0.15, LOCK.x1 + 0.15, H - 0.3, H - 0.05, LOCK.z0, LOCK.z1 + 0.15);
  box(M.regolith, MAIN.x0 + 0.2, MAIN.x1 - 0.2, H + 0.25, H + 0.75, MAIN.z0 + 0.2, MAIN.z1 - 0.2);
  box(M.regolith, MAIN.x0 + 0.9, MAIN.x1 - 0.9, H + 0.75, H + 1.0, MAIN.z0 + 0.9, MAIN.z1 - 0.9);
  {
    const bag = new THREE.CapsuleGeometry(0.17, 0.5, 4, 8).rotateZ(Math.PI / 2);
    for (let x = MAIN.x0 + 0.5; x < MAIN.x1 - 0.3; x += 0.78) for (const z of [MAIN.z0 + 0.32, MAIN.z1 - 0.32])
      put(bag, M.regolith, x + (z > 0 ? 0.2 : 0), y0 + H + 0.42, z, 0, (Math.sin(x * 7.1) * 0.08), 0, 1, 0.75, 1);
  }

  // ---------- murs avec ouvertures (portes et fenêtres) ----------
  const DOOR = { b: 0, t: 2.1 };
  const WIN = { b: 1.0, t: 1.9 };
  // mur le long de x (z fixe) ou de z (x fixe) ; ouvertures : [centre, largeur, bas, haut]
  const wall = (alongX, fixed, a0, a1, openings = [], mat = M.white) => {
    const ops = openings.map(([c, w, b, t]) => ({ s: c - w / 2, e: c + w / 2, b, t })).sort((p, q) => p.s - q.s);
    const piece = (s, e, ya, yb) => {
      if (e - s < 1e-3 || yb - ya < 1e-3) return;
      if (alongX) box(mat, s, e, ya, yb, fixed - WT / 2, fixed + WT / 2);
      else box(mat, fixed - WT / 2, fixed + WT / 2, ya, yb, s, e);
    };
    let cur = a0;
    for (const o of ops) {
      piece(cur, o.s, 0, H);
      piece(o.s, o.e, 0, o.b);    // allège
      piece(o.s, o.e, o.t, H);    // linteau
      if (o.b > 0) { // fenêtre : vitre et encadrement
        const gl = alongX ? new THREE.BoxGeometry(o.e - o.s, o.t - o.b, 0.02) : new THREE.BoxGeometry(0.02, o.t - o.b, o.e - o.s);
        put(gl, M.glass, alongX ? (o.s + o.e) / 2 : fixed, y0 + (o.b + o.t) / 2, alongX ? fixed : (o.s + o.e) / 2);
        const fr = (s2, e2, ya, yb) => (alongX ? box(M.grey, s2, e2, ya, yb, fixed - WT / 2 - 0.03, fixed + WT / 2 + 0.03) : box(M.grey, fixed - WT / 2 - 0.03, fixed + WT / 2 + 0.03, ya, yb, s2, e2));
        // l'encadrement déborde de 3 cm dans l'ouverture : aucune face confondue avec celles du mur
        // (sinon les deux surfaces se disputent l'affichage et le pourtour scintille)
        fr(o.s - 0.06, o.e + 0.06, o.b - 0.06, o.b + 0.03); fr(o.s - 0.06, o.e + 0.06, o.t - 0.03, o.t + 0.06);
        fr(o.s - 0.06, o.s + 0.03, o.b + 0.03, o.t - 0.03); fr(o.e - 0.03, o.e + 0.06, o.b + 0.03, o.t - 0.03);
      }
      cur = o.e;
    }
    piece(cur, a1, 0, H);
    // collisions : tout sauf les portes
    let c2 = a0;
    for (const o of ops) {
      if (o.b === 0) { segs.push(alongX ? [c2, fixed, o.s, fixed] : [fixed, c2, fixed, o.s]); c2 = o.e; }
    }
    segs.push(alongX ? [c2, fixed, a1, fixed] : [fixed, c2, fixed, a1]);
  };
  const D = (c, w = 1.0) => [c, w, DOOR.b, DOOR.t];
  const W = (c, w = 1.4) => [c, w, WIN.b, WIN.t];
  // façade sud (côté arrivée) : fenêtres et porte intérieure du sas
  wall(true, MAIN.z1, MAIN.x0 - WT / 2, MAIN.x1 + WT / 2, [W(-8.5), W(-4), D(0, 1.6), W(4), W(9.5)]);
  // façade nord
  wall(true, MAIN.z0, MAIN.x0 - WT / 2, MAIN.x1 + WT / 2, [W(-8.5), W(3.5, 1.0)]);
  wall(false, MAIN.x0, MAIN.z0, MAIN.z1);
  wall(false, MAIN.x1, MAIN.z0, MAIN.z1, [W(0, 1.8)]);
  // cloisons
  wall(false, -6, MAIN.z0, MAIN.z1, [D(2, 1.5), D(-2, 1.5)], M.inner);
  wall(true, 0, MAIN.x0, -6, [], M.inner);
  wall(false, 6, MAIN.z0, MAIN.z1, [D(0, 1.7)], M.inner);
  // sas
  wall(false, LOCK.x0, LOCK.z0, LOCK.z1 + WT / 2);
  wall(false, LOCK.x1, LOCK.z0, LOCK.z1 + WT / 2);
  wall(true, LOCK.z1, LOCK.x0, LOCK.x1, [D(0, 1.6)]);
  // nervures extérieures et plinthe
  // (pas de nervure sur une fenêtre ni derrière l'enseigne)
  for (let x = MAIN.x0 + 2; x < MAIN.x1; x += 2) {
    if (Math.abs(x) < 2) continue;
    if (![-8.5, -4, 4, 9.5].some((c) => Math.abs(x - c) < 0.9) && !(x > 5 && x < 9)) box(M.grey, x - 0.05, x + 0.05, 0, H, MAIN.z1 + WT / 2, MAIN.z1 + WT / 2 + 0.06);
    if (![-8.5, 3.5].some((c) => Math.abs(x - c) < 0.9)) box(M.grey, x - 0.05, x + 0.05, 0, H, MAIN.z0 - WT / 2 - 0.06, MAIN.z0 - WT / 2);
  }
  // enseignes
  put(new THREE.PlaneGeometry(3.2, 0.55), M.sign, 7, y0 + 2.35, MAIN.z1 + WT / 2 + 0.03);
  put(new THREE.PlaneGeometry(1.6, 0.32), M.signLock, 0, y0 + 2.35, LOCK.z1 + WT / 2 + 0.03);
  sph(M.green, 0.05, 0.7, 2.25, LOCK.z1 + WT / 2 + 0.03, 8);
  sph(M.green, 0.05, 0.7, 2.25, LOCK.z0 + WT / 2 + 0.03, 8);

  // ---------- éclairage intérieur : plafonniers + lampes ----------
  const ceilLight = (x, z, w = 1.2, d = 0.4) => box(M.light, x - w / 2, x + w / 2, H - 0.04, H - 0.005, z - d / 2, z + d / 2);
  for (const [x, z] of [[-3, -1.5], [-3, 1.5], [3, -1.5], [3, 1.5], [-8.5, 2], [-8.5, -2], [8, 0], [11, 0], [0, 5.8]]) ceilLight(x, z);
  const lights = [];
  for (const [x, z, i] of [[0, 0, 5], [-8.5, 0, 4], [9.5, 0, 5], [0, 5.7, 2.5]]) {
    const l = new THREE.PointLight(0xfff0dc, i, 9, 1.6);
    l.position.set(x, y0 + H - 0.35, z); g.add(l); lights.push(l);
  }
  // projecteur extérieur au-dessus de la porte
  const lamp = new THREE.PointLight(0xffe4b5, 5, 12, 2);
  lamp.position.set(0, y0 + H, LOCK.z1 + 0.6); g.add(lamp);
  box(M.light, -0.15, 0.15, H - 0.45, H - 0.38, LOCK.z1 + WT / 2, LOCK.z1 + WT / 2 + 0.15);

  // ---------- pièce de vie ----------
  // cuisine (mur nord, partie ouest)
  box(M.cabinet, -5.6, -1.6, 0, 0.86, -3.9, -3.3);
  box(M.counter, -5.65, -1.55, 0.86, 0.92, -3.9, -3.22);
  box(M.steel, -4.2, -3.6, 0.92, 0.93, -3.8, -3.4);     // évier
  box(M.dark, -2.8, -2.2, 0.93, 0.95, -3.8, -3.35);     // plaque de cuisson
  box(M.cabinet, -5.6, -1.6, 1.55, 2.25, -3.9, -3.55);  // placards hauts
  for (let x = -5.1; x < -1.6; x += 0.8) box(M.steel, x - 0.12, x + 0.12, 1.6, 1.62, -3.56, -3.54);
  box(M.steel, -1.45, -0.7, 0, 1.95, -3.9, -3.25);      // réfrigérateur
  box(M.dark, -1.42, -1.38, 0.9, 1.5, -3.26, -3.22);
  solid(-5.7, -0.65, -3.95, -3.2);
  put(new THREE.CylinderGeometry(0.05, 0.04, 0.1, 10), M.fabricRed, -2.0, y0 + 0.97, -3.5); // tasse
  // table et chaises
  const table = (cx, cz, w, d, mat = M.wood) => {
    box(mat, cx - w / 2, cx + w / 2, 0.72, 0.76, cz - d / 2, cz + d / 2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(M.steel, cx + sx * (w / 2 - 0.08) - 0.025, cx + sx * (w / 2 - 0.08) + 0.025, 0, 0.72, cz + sz * (d / 2 - 0.08) - 0.025, cz + sz * (d / 2 - 0.08) + 0.025);
    solid(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2);
  };
  const chair = (cx, cz, [bx, bz], mat = M.fabricBlue) => { // (bx, bz) : côté du dossier
    box(mat, cx - 0.22, cx + 0.22, 0.43, 0.49, cz - 0.22, cz + 0.22);
    const hx = bx ? 0.025 : 0.22, hz = bz ? 0.025 : 0.22, ox = cx + bx * 0.2, oz = cz + bz * 0.2;
    box(mat, ox - hx, ox + hx, 0.49, 0.95, oz - hz, oz + hz);
    box(M.steel, cx - 0.03, cx + 0.03, 0, 0.43, cz - 0.03, cz + 0.03);
    box(M.steel, cx - 0.2, cx + 0.2, 0, 0.03, cz - 0.03, cz + 0.03);
  };
  table(-3.3, 0.6, 1.8, 0.9);
  chair(-3.8, -0.15, [0, -1]); chair(-2.8, -0.15, [0, -1]); chair(-3.8, 1.35, [0, 1]); chair(-2.8, 1.35, [0, 1]);
  solid(-4.1, -2.5, -0.4, 1.6);
  // assiettes et carafe
  for (const [x, z] of [[-3.8, 0.35], [-2.8, 0.85]]) put(new THREE.CylinderGeometry(0.12, 0.1, 0.015, 16), M.pillow, x, y0 + 0.77, z);
  put(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 12), M.glass, -3.3, y0 + 0.87, 0.6);
  // coin salon : canapé face à l'écran (mur nord)
  box(M.sofa, 2.3, 4.7, 0, 0.42, 1.3, 2.1);
  box(M.sofa, 2.3, 4.7, 0.42, 0.85, 1.85, 2.15);
  box(M.sofa, 2.15, 2.35, 0, 0.62, 1.3, 2.15); box(M.sofa, 4.65, 4.85, 0, 0.62, 1.3, 2.15);
  box(M.pillow, 2.6, 3.0, 0.42, 0.72, 1.65, 1.82); box(M.fabricRed, 4.0, 4.4, 0.42, 0.72, 1.65, 1.82);
  solid(2.1, 4.9, 1.25, 2.2);
  box(M.wood, 2.9, 4.1, 0.35, 0.4, 0.1, 0.8); box(M.steel, 3.45, 3.55, 0, 0.35, 0.4, 0.5); solid(2.9, 4.1, 0.1, 0.8);
  box(M.black, 2.6, 4.4, 1.05, 2.1, -3.9, -3.86);
  put(new THREE.PlaneGeometry(1.72, 0.97), M.earthScreen, 3.5, y0 + 1.575, -3.855);
  // culture hydroponique (mur est de la pièce de vie)
  box(M.steel, 5.8, 5.88, 0, 2.05, -3.7, -1.1);
  for (const z of [-3.7, -1.15]) for (const x of [5.37, 5.83]) box(M.steel, x - 0.025, x + 0.025, 0, 2.05, z - 0.025, z + 0.025);
  for (const yy of [0.35, 0.85, 1.35, 1.85]) {
    box(M.white, 5.4, 5.85, yy - 0.04, yy, -3.65, -1.15);
    box(M.pinkLed, 5.45, 5.8, yy + 0.42, yy + 0.44, -3.6, -1.2);
    for (let z = -3.5; z < -1.2; z += 0.22) put(new THREE.IcosahedronGeometry(0.1 + 0.03 * Math.sin(z * 13 + yy * 7), 0), M.leaf, 5.62, y0 + yy + 0.1, z, z, yy, 0, 1, 0.8, 1);
  }
  solid(5.3, 5.95, -3.75, -1.05);
  // vélo d'exercice
  box(M.dark, 4.4, 5.4, 0, 0.08, 2.9, 3.2); cyl(M.dark, 0.25, 0.08, 4.5, 0.35, 3.05, 20, 0, Math.PI / 2);
  box(M.steel, 4.85, 4.9, 0.08, 0.95, 3.02, 3.08); box(M.dark, 4.75, 5.05, 0.95, 1.0, 2.95, 3.15); box(M.steel, 4.5, 4.55, 0.08, 1.15, 3.02, 3.08);
  box(M.dark, 4.4, 4.65, 1.12, 1.16, 2.85, 3.25); solid(4.35, 5.45, 2.8, 3.3);

  // ---------- chambres (x de -11 à -6) ----------
  const bedroom = (zs, blanket) => { // zs : +1 chambre sud, -1 chambre nord
    const zw = zs * 3.85, zp = zs * 0.15; // côté mur extérieur / côté cloison
    const bz0 = Math.min(zw, zw - zs * 0.98), bz1 = Math.max(zw, zw - zs * 0.98);
    box(M.steel, -10.9, -8.85, 0, 0.32, bz0, bz1);
    box(M.pillow, -10.88, -8.87, 0.32, 0.5, bz0 + 0.02, bz1 - 0.02);
    box(blanket, -10.2, -8.84, 0.5, 0.56, bz0, bz1);
    box(M.pillow, -10.8, -10.35, 0.5, 0.62, bz0 + 0.12, bz1 - 0.12);
    solid(-10.95, -8.8, bz0, bz1);
    // bureau, chaise, ordinateur, casier
    const dz0 = Math.min(zp, zp + zs * 0.6), dz1 = Math.max(zp, zp + zs * 0.6);
    box(M.wood, -9.6, -8.2, 0.72, 0.76, dz0, dz1);
    box(M.steel, -9.55, -9.5, 0, 0.72, dz0 + 0.05, dz0 + 0.1); box(M.steel, -8.3, -8.25, 0, 0.72, dz0 + 0.05, dz0 + 0.1);
    box(M.steel, -9.55, -9.5, 0, 0.72, dz1 - 0.1, dz1 - 0.05); box(M.steel, -8.3, -8.25, 0, 0.72, dz1 - 0.1, dz1 - 0.05);
    solid(-9.65, -8.15, dz0, dz1);
    box(M.dark, -9.1, -8.7, 0.76, 0.78, zp + zs * 0.25 - 0.14, zp + zs * 0.25 + 0.14);
    put(new THREE.BoxGeometry(0.4, 0.26, 0.012), M.codeScreen, -8.9, y0 + 0.92, zp + zs * 0.12, -zs * 0.25 * 0 , zs > 0 ? 0 : Math.PI, 0);
    chair(-8.9, zp + zs * 0.95, [0, zs], blanket);
    box(M.cabinet, -10.95, -10.35, 0, 2.0, Math.min(zp, zp + zs * 1.0), Math.max(zp, zp + zs * 1.0));
    solid(-11, -10.3, Math.min(zp, zp + zs * 1.0), Math.max(zp, zp + zs * 1.0));
    box(M.fabricGreen, -9.0, -7.6, 0.005, 0.012, Math.min(zw - zs * 1.2, zw - zs * 2.6), Math.max(zw - zs * 1.2, zw - zs * 2.6)); // tapis
  };
  bedroom(1, M.fabricBlue);
  bedroom(-1, M.fabricRed);
  put(new THREE.PlaneGeometry(0.9, 1.2), M.poster, -10.89, y0 + 1.55, -2.3, 0, Math.PI / 2, 0);
  put(new THREE.PlaneGeometry(0.9, 1.2), M.poster, -10.89, y0 + 1.55, 2.3, 0, Math.PI / 2, 0);

  // ---------- laboratoire (x de 6 à 13) ----------
  // paillasse nord
  box(M.cabinet, 6.9, 12.7, 0, 0.86, -3.9, -3.2); box(M.counter, 6.85, 12.75, 0.86, 0.92, -3.92, -3.15);
  solid(6.8, 12.8, -3.95, -3.1);
  // boîte à gants
  box(M.steel, 10.8, 12.5, 0.92, 0.98, -3.85, -3.25);
  box(M.glass, 10.8, 12.5, 0.98, 1.75, -3.27, -3.25); box(M.steel, 10.8, 12.5, 1.75, 1.82, -3.85, -3.25);
  box(M.white, 10.8, 12.5, 0.98, 1.75, -3.87, -3.83); box(M.steel, 10.78, 10.82, 0.98, 1.75, -3.85, -3.25); box(M.steel, 12.48, 12.52, 0.98, 1.75, -3.85, -3.25);
  for (const x of [11.3, 12.0]) put(new THREE.TorusGeometry(0.1, 0.025, 8, 16), M.black, x, y0 + 1.3, -3.24);
  for (let i = 0; i < 5; i++) put(new THREE.DodecahedronGeometry(0.05 + 0.02 * (i % 3), 0), M.rock, 11.0 + i * 0.3, y0 + 1.03, -3.55, i, i * 2, 0);
  // microscope
  box(M.dark, 8.0, 8.35, 0.92, 0.96, -3.75, -3.45); box(M.dark, 8.14, 8.22, 0.96, 1.35, -3.72, -3.64);
  put(new THREE.CylinderGeometry(0.035, 0.035, 0.28, 12), M.black, 8.18, y0 + 1.3, -3.55, 0.5, 0, 0);
  box(M.steel, 8.05, 8.3, 1.06, 1.08, -3.62, -3.45);
  // plateaux d'échantillons
  for (const [x, n] of [[9.0, 6], [9.7, 5]]) {
    box(M.white, x - 0.25, x + 0.25, 0.92, 0.95, -3.75, -3.4);
    for (let i = 0; i < n; i++) put(new THREE.DodecahedronGeometry(0.035 + 0.012 * ((i * 7) % 3), 0), M.rock, x - 0.18 + (i % 3) * 0.18, y0 + 0.98, -3.68 + Math.floor(i / 3) * 0.17, i, i, 0);
  }
  // centrifugeuse
  cyl(M.white, 0.2, 0.25, 7.4, 1.05, -3.6, 20); cyl(M.dark, 0.17, 0.02, 7.4, 1.18, -3.6, 20);
  // écrans au mur
  box(M.black, 7.2, 8.8, 1.45, 2.3, -3.9, -3.86); put(new THREE.PlaneGeometry(1.52, 0.8), M.plotScreen, 8.0, y0 + 1.875, -3.855);
  box(M.black, 9.0, 10.4, 1.45, 2.3, -3.9, -3.86); put(new THREE.PlaneGeometry(1.32, 0.8), M.codeScreen, 9.7, y0 + 1.875, -3.855);
  // tabourets
  for (const x of [10.1]) { cyl(M.dark, 0.2, 0.05, x, 0.62, -2.75, 16); cyl(M.steel, 0.03, 0.6, x, 0.31, -2.75, 8); cyl(M.steel, 0.2, 0.03, x, 0.015, -2.75, 16); }
  // paillasse sud : ordinateurs et imprimante 3D
  box(M.cabinet, 7.3, 12.0, 0, 0.86, 3.2, 3.9); box(M.counter, 7.25, 12.05, 0.86, 0.92, 3.15, 3.92); solid(7.2, 12.1, 3.1, 3.95);
  box(M.dark, 7.8, 8.6, 0.92, 1.45, 3.4, 3.85); box(M.glass, 7.82, 8.58, 1.0, 1.42, 3.38, 3.4);
  for (const x of [10.1, 11.2]) { box(M.black, x - 0.35, x + 0.35, 1.0, 1.45, 3.7, 3.74); put(new THREE.PlaneGeometry(0.66, 0.41), x > 11 ? M.plotScreen : M.codeScreen, x, y0 + 1.225, 3.695, 0, Math.PI, 0); box(M.steel, x - 0.03, x + 0.03, 0.92, 1.0, 3.72, 3.78); }
  // étagère (mur est)
  box(M.steel, 12.35, 12.85, 0, 2.1, -2.0, 2.0); solid(12.3, 12.9, -2.05, 2.05);
  for (const yy of [0.4, 0.9, 1.4, 1.9]) {
    box(M.white, 12.38, 12.84, yy - 0.03, yy, -1.95, 1.95);
    for (let z = -1.8; z < 1.8; z += 0.32) put(new THREE.CylinderGeometry(0.09, 0.09, 0.2 + 0.08 * Math.sin(z * 5 + yy), 12), (Math.round(z * 3 + yy * 2) % 3 === 0) ? M.gold : M.white, 12.6, y0 + yy + 0.12, z);
  }
  // îlot central avec carottes de forage
  box(M.cabinet, 8.6, 10.6, 0, 0.86, -0.45, 0.45); box(M.counter, 8.55, 10.65, 0.86, 0.9, -0.5, 0.5); solid(8.5, 10.7, -0.55, 0.55);
  for (let i = 0; i < 4; i++) put(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 10), M.rock, 9.6, y0 + 0.95, -0.3 + i * 0.2, 0, 0, Math.PI / 2);

  // ---------- sas : scaphandres suspendus, banc ----------
  box(M.steel, -1.4, -1.1, 0, 0.45, 4.3, 7.2); solid(-1.45, -1.05, 4.25, 7.25);
  for (const z of [4.9, 6.4]) {
    const suit = buildSuit(M);
    suit.position.set(1.15, y0 + 0.08, z); suit.rotation.y = -Math.PI / 2;
    suit.updateMatrixWorld(true);
    suit.traverse((o) => { if (o.isMesh) { const gg = o.geometry.toNonIndexed().applyMatrix4(o.matrixWorld); if (!parts.has(o.material)) parts.set(o.material, []); parts.get(o.material).push(gg); } });
    solid(0.85, 1.45, z - 0.35, z + 0.35);
  }

  // ---------- extérieur : antenne, radiateurs, panneaux solaires, caisses, drapeau ----------
  box(M.grey, 10, 10.15, H + 1.0, H + 3.4, -2.0, -1.85);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.9, 24, 12, 0, Math.PI * 2, 0, 0.6), new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.4, side: THREE.DoubleSide }));
  dish.position.set(10.07, y0 + H + 3.6, -1.9); dish.rotation.set(-0.9, 0.6, 0); dish.castShadow = true; dish.receiveShadow = true; g.add(dish);
  for (const x of [-9, -5]) box(new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.3, metalness: 0.2 }), x - 1.5, x + 1.5, H + 1.2, H + 1.25, -2.5, -0.9);
  const arrays = [];
  for (const [x, z] of [[17, -4.5], [20.5, -4.5], [17, 4.5], [20.5, 4.5]]) {
    put(new THREE.CylinderGeometry(0.09, 0.12, 3.2, 8), M.grey, x, base + 1.6, z);
    put(new THREE.CylinderGeometry(0.4, 0.45, 0.08, 12), M.grey, x, base + 0.04, z);
    const pv = new THREE.Group();
    pv.position.set(x, base + 3.3, z);
    const p = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.06, 2.0), M.panel);
    p.castShadow = true; p.receiveShadow = true;
    const fr = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.05, 0.06), M.grey);
    fr.position.z = 1.0; pv.add(p, fr);
    g.add(pv); arrays.push(pv);
    circles.push({ x, z, r: 0.3 });
  }
  // câble vers le bâtiment
  put(new THREE.BoxGeometry(4.0, 0.05, 0.08), M.dark, 15.0, base + 0.03, 0);
  for (let i = 0; i < 6; i++) {
    const x = -6.5 + (i % 3) * 0.9, z = 6.2 + Math.floor(i / 3) * 0.8;
    put(new THREE.BoxGeometry(0.8, 0.6, 0.6), i % 2 ? M.gold : M.white, x, base + 0.3, z, 0, i * 0.3, 0);
  }
  circles.push({ x: -5.6, z: 6.6, r: 1.3 });
  // drapeau à la manière d'Apollo : pas de vent sur la Lune, la toile est tendue par une traverse et garde ses plis
  put(new THREE.CylinderGeometry(0.0125, 0.0125, 1.35, 12), M.grey, -3.5, base + 2.0, 8.0);
  put(new THREE.CylinderGeometry(0.018, 0.018, 1.4, 12), M.grey, -3.5, base + 0.65, 8.0);
  put(new THREE.CylinderGeometry(0.024, 0.024, 0.05, 12), M.steel, -3.5, base + 1.34, 8.0);
  put(new THREE.SphereGeometry(0.022, 12, 8), M.steel, -3.5, base + 2.68, 8.0);
  put(new THREE.CylinderGeometry(0.009, 0.009, 1.32, 8), M.grey, -2.84, base + 2.64, 8.0, 0, 0, Math.PI / 2 - 0.012);
  put(flagCloth(1.35, 0.9), M.flag, -3.485, base + 2.645, 8.0);
  circles.push({ x: -3.5, z: 8.0, r: 0.1 });

  // ---------- fusion ----------
  for (const [mat, list] of parts) {
    const geo = mergeGeometries(list.map((x) => (x.index ? x : x)), false);
    for (const x of list) x.dispose();
    if (!geo) continue;
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = !NO_SHADOW.has(mat); m.receiveShadow = mat !== M.glass;
    if (mat === M.glass) m.renderOrder = 2;
    g.add(m);
  }

  // ---------- portes coulissantes ----------
  const doors = [];
  // (deux battants qui s'écartent, pour des ouvertures larges)
  const slider = (x, z, alongX, W2, mat) => { for (const side of [-1, 1]) leaf(x + (alongX ? side * W2 / 4 : 0), z + (alongX ? 0 : side * W2 / 4), alongX, W2 / 2, mat, side, x, z); };
  const leaf = (x, z, alongX, w, mat, side, cx, cz) => {
    const m = new THREE.Mesh(alongX ? new THREE.BoxGeometry(w, DOOR.t, 0.06) : new THREE.BoxGeometry(0.06, DOOR.t, w), mat);
    m.castShadow = true; m.receiveShadow = true;
    m.position.set(x, y0 + DOOR.t / 2, z); g.add(m);
    const win = new THREE.Mesh(alongX ? new THREE.BoxGeometry(w * 0.4, 0.4, 0.07) : new THREE.BoxGeometry(0.07, 0.4, w * 0.4), M.glass);
    win.position.y = 0.45; m.add(win);
    doors.push({ m, x, z, alongX, w, x0: x, z0: z, open: 0, side, cx, cz });
  };
  const doorMat = new THREE.MeshStandardMaterial({ color: 0xc7ccd3, roughness: 0.45, metalness: 0.5 });
  slider(0, LOCK.z1, true, 1.6, doorMat);       // porte extérieure du sas
  slider(0, LOCK.z0, true, 1.6, doorMat);       // porte intérieure
  slider(-6, 2, false, 1.5, M.inner); slider(-6, -2, false, 1.5, M.inner);
  slider(6, 0, false, 1.7, M.inner);

  // ---------- équipage ----------
  const crew = [
    makeCrew({ name: 'Malik', role: 'ingénieur de la base', suit: 0x2f5d8a, skin: 0x8d5a3b, hair: 0x15100c, pose: 'stand',
      pos: [-2.4, -2.55], face: 0.5, hello: "Salut ! Je suis l'ingénieur de la base. Un café ?" }),
    makeCrew({ name: 'Léa', role: 'géologue', suit: 0x5b7f3a, skin: 0xe8c2a0, hair: 0x6b3b1e, pose: 'sit',
      pos: [8.3, -2.75], face: Math.PI, hello: 'Bonjour ! J\'analyse les basaltes de la dernière sortie.' }),
  ];
  for (const c of crew) { c.group.position.y = y0; g.add(c.group); circles.push({ x: c.x, z: c.z, r: 0.35 }); }

  // ---------- fonctions ----------
  const inRect = (x, z, r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
  return {
    group: g, arrays, base, lights, doors, crew,
    spawn: new THREE.Vector3(0, 0, 11.5),
    inside: new THREE.Vector3(0, 0, 2.5), // point d'arrivée « dans la station »
    // niveau du sol (plancher) à l'intérieur, ou null dehors
    floorAt(x, z) {
      if (inRect(x, z, { x0: MAIN.x0 - WT / 2, x1: MAIN.x1 + WT / 2, z0: MAIN.z0 - WT / 2, z1: MAIN.z1 + WT / 2 })) return y0;
      if (inRect(x, z, { x0: LOCK.x0 - WT / 2, x1: LOCK.x1 + WT / 2, z0: LOCK.z0, z1: LOCK.z1 + 0.15 })) return y0;
      if (inRect(x, z, { x0: -1.05, x1: 1.05, z0: LOCK.z1, z1: LOCK.z1 + 0.7 })) return base + FLOOR * 0.5;
      return null;
    },
    isInside(x, z) { return inRect(x, z, MAIN) || inRect(x, z, LOCK); },
    collide(x, z, rad) {
      for (const [ax, az, bx, bz] of segs) {
        const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
        const t = L2 > 0 ? THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / L2, 0, 1) : 0;
        if (Math.hypot(x - (ax + dx * t), z - (az + dz * t)) < rad + WT / 2) return true;
      }
      for (const r of rects) if (x > r.x0 - rad && x < r.x1 + rad && z > r.z0 - rad && z < r.z1 + rad) return true;
      for (const c of circles) if (Math.hypot(x - c.x, z - c.z) < c.r + rad) return true;
      return false;
    },
    // portes automatiques, équipage ; renvoie true si quelque chose a bougé (ombres à recalculer)
    update(dt, t, player, eyeY, say) {
      let moved = false;
      for (const d of doors) {
        const near = Math.hypot(player.x - d.cx, player.z - d.cz) < 2.2;
        const o = THREE.MathUtils.clamp(d.open + (near ? dt : -dt) * 1.6, 0, 1);
        if (o !== d.open) {
          d.open = o; moved = true;
          const s = THREE.MathUtils.smoothstep(o, 0, 1) * (d.w * 0.95) * d.side;
          if (d.alongX) d.m.position.x = d.x0 + s; else d.m.position.z = d.z0 + s;
        }
      }
      // l'équipage est à l'intérieur, à l'abri du Soleil : inutile de recalculer les ombres pour lui
      for (const c of crew) c.update(dt, t, player, eyeY, say);
      return moved;
    },
  };
}

// ---------- scaphandre suspendu (sas) ----------
function buildSuit(M) {
  const g = new THREE.Group();
  const white = M.cabinet;
  const add = (geo, mat, x, y, z, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); g.add(m); return m; };
  for (const x of [-0.12, 0.12]) { add(new THREE.CapsuleGeometry(0.1, 0.6, 4, 10), white, x, 0.5, 0); add(new THREE.BoxGeometry(0.16, 0.12, 0.28), M.dark, x, 0.08, 0.04); }
  add(new THREE.CapsuleGeometry(0.24, 0.35, 4, 12), white, 0, 1.2, 0);
  add(new THREE.BoxGeometry(0.5, 0.65, 0.26), white, 0, 1.25, -0.3);
  add(new THREE.SphereGeometry(0.19, 18, 12), M.glass, 0, 1.68, 0);
  add(new THREE.SphereGeometry(0.16, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), M.gold, 0, 1.69, 0.04, 1.2, 0);
  for (const s of [-1, 1]) { add(new THREE.CapsuleGeometry(0.075, 0.5, 4, 8), white, s * 0.33, 1.1, 0.02, 0, s * 0.15); add(new THREE.SphereGeometry(0.08, 10, 8), M.grey, s * 0.37, 0.78, 0.02); }
  add(new THREE.BoxGeometry(0.26, 0.12, 0.08), M.grey, 0, 1.25, 0.24);
  return g;
}

// ---------- membre d'équipage animé ----------
function makeCrew({ name, role, suit, skin, hair, pose, pos, face, hello }) {
  const group = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: suit, roughness: 0.9 });
  const skinM = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.75 });
  const hairM = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.95 });
  const shoe = new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.8 });
  const patch = new THREE.MeshStandardMaterial({ color: 0xd8b04a, roughness: 0.6 });
  const mk = (geo, mat, parent, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const sit = pose === 'sit';
  const hipY = sit ? 0.66 : 0.9;
  const body = new THREE.Group(); group.add(body);
  // jambes : cuisse + genou + tibia + chaussure
  const legs = [-0.1, 0.1].map((x) => {
    const hip = new THREE.Group(); hip.position.set(x, hipY, 0); body.add(hip);
    mk(new THREE.CapsuleGeometry(0.075, 0.3, 4, 10), cloth, hip, 0, -0.22, 0);
    const knee = new THREE.Group(); knee.position.y = -0.44; hip.add(knee);
    mk(new THREE.CapsuleGeometry(0.065, 0.3, 4, 10), cloth, knee, 0, -0.22, 0);
    mk(new THREE.BoxGeometry(0.1, 0.08, 0.24), shoe, knee, 0, -0.44, 0.05);
    if (sit) { hip.rotation.x = -Math.PI / 2; knee.rotation.x = Math.PI / 2; }
    return hip;
  });
  // torse, ceinture, écusson
  const torso = mk(new THREE.CapsuleGeometry(0.17, 0.36, 4, 14), cloth, body, 0, hipY + 0.3, 0);
  torso.scale.set(1.12, 1, 0.72);
  mk(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 14), shoe, body, 0, hipY + 0.05, 0).scale.set(1.12, 1, 0.72);
  mk(new THREE.CircleGeometry(0.04, 12), patch, body, -0.09, hipY + 0.45, 0.125);
  // tête
  const head = new THREE.Group(); head.position.set(0, hipY + 0.66, 0); body.add(head);
  mk(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 10), skinM, head, 0, -0.08, 0);
  mk(new THREE.SphereGeometry(0.11, 18, 14), skinM, head, 0, 0.06, 0).scale.set(0.92, 1.08, 1);
  mk(new THREE.SphereGeometry(0.117, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairM, head, 0, 0.075, -0.012).rotation.x = -0.35;
  for (const s of [-1, 1]) mk(new THREE.SphereGeometry(0.014, 8, 6), shoe, head, s * 0.04, 0.08, 0.098);
  mk(new THREE.SphereGeometry(0.018, 8, 6), skinM, head, 0, 0.045, 0.11);
  // bras : épaule + coude
  const arms = [-1, 1].map((s) => {
    const sh = new THREE.Group(); sh.position.set(s * 0.23, hipY + 0.5, 0); body.add(sh);
    mk(new THREE.CapsuleGeometry(0.055, 0.22, 4, 8), cloth, sh, 0, -0.15, 0);
    const el = new THREE.Group(); el.position.y = -0.3; sh.add(el);
    mk(new THREE.CapsuleGeometry(0.048, 0.2, 4, 8), cloth, el, 0, -0.13, 0);
    mk(new THREE.SphereGeometry(0.05, 10, 8), skinM, el, 0, -0.29, 0);
    sh.rotation.z = s * 0.08;
    return { sh, el, s };
  });
  if (sit) { // tabouret sous la personne
    mk(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 16), shoe, group, 0, 0.62, -0.05);
  }
  const [x, z] = pos;
  group.position.set(x, 0, z);
  group.rotation.y = face;
  let headYaw = 0, greeted = false, phase = Math.random() * 10;
  const c = {
    group, x, z, name, role,
    // appelé chaque image : renvoie true si la silhouette a bougé
    update(dt, t, player, eyeY, say) {
      phase += dt;
      // regarde le visiteur s'il est proche, sinon regarde son travail / autour de lui
      const dx = player.x - x, dz = player.z - z, dist = Math.hypot(dx, dz);
      let want = 0;
      if (dist < 6) {
        const a = Math.atan2(dx, dz) - face;
        want = THREE.MathUtils.clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.2, 1.2);
      } else want = Math.sin(phase * 0.23) * 0.5 * (sit ? 0.3 : 1);
      headYaw += (want - headYaw) * Math.min(1, dt * 3);
      head.rotation.y = headYaw;
      head.rotation.x = sit && dist >= 6 ? 0.35 : dist < 6 ? -0.08 * (eyeY - (group.position.y + hipY + 0.7)) : 0;
      torso.scale.y = 1 + 0.012 * Math.sin(phase * 1.6);
      if (sit) { // travaille à la paillasse (pipette)
        for (const a of arms) { a.sh.rotation.x = -1.0 + 0.06 * Math.sin(phase * 2 + a.s); a.el.rotation.x = -0.9 + (a.s > 0 ? 0.25 * Math.max(0, Math.sin(phase * 1.3)) : 0); }
      } else { // debout : bras le long du corps, salue de la main quand on arrive
        const wave = dist < 3.5 && !greeted ? 1 : 0;
        for (const a of arms) {
          const up = a.s > 0 ? wave : 0;
          a.sh.rotation.x = up ? -0.2 : 0.05 * Math.sin(phase * 0.8 + a.s);
          a.sh.rotation.z = a.s * (0.08 + up * 2.4);
          a.el.rotation.x = up ? 0 : -0.15;
          a.el.rotation.z = up ? a.s * 0.3 * Math.sin(phase * 9) : 0;
        }
      }
      for (const l of legs) void l;
      if (dist < 3.2 && !greeted) { greeted = true; setTimeout(() => { greeted = 'done'; }, 2500); say && say(`${name} (${role}) : « ${hello} »`); }
      if (dist > 8 && greeted === 'done') greeted = false;
      return dist < 30;
    },
  };
  return c;
}

// ---------- textures dessinées ----------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function floorTexture() {
  const t = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#8f9399'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},255,0.03)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    g.strokeStyle = '#6c7076'; g.lineWidth = 3; g.strokeRect(1, 1, w - 2, h - 2);
    g.fillStyle = '#5d6166'; for (const [x, y] of [[10, 10], [w - 10, 10], [10, h - 10], [w - 10, h - 10]]) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function earthTexture() {
  return canvasTex(512, 288, (g, w, h) => {
    g.fillStyle = '#02040a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.7})`; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
    const r = 105, cx = w / 2, cy = h / 2;
    const gr = g.createRadialGradient(cx - 30, cy - 30, 10, cx, cy, r);
    gr.addColorStop(0, '#6fb4ff'); gr.addColorStop(0.7, '#1f5fb0'); gr.addColorStop(1, '#0b2246');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
    g.fillStyle = 'rgba(90,140,70,0.9)';
    for (const [x, y, a, b] of [[-30, -20, 38, 22], [25, 15, 30, 40], [-45, 40, 20, 18], [50, -45, 25, 14]]) { g.beginPath(); g.ellipse(cx + x, cy + y, a, b, x * 0.02, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(cx + (Math.random() - 0.5) * 170, cy + (Math.random() - 0.5) * 170, 25, 6, Math.random(), 0, 7); g.fill(); }
    g.globalCompositeOperation = 'destination-in'; g.beginPath(); g.rect(0, 0, w, h); g.fill(); g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.arc(cx + 40, cy, r + 1, -Math.PI / 2, Math.PI / 2); g.ellipse(cx + 40, cy, 60, r + 1, 0, Math.PI / 2, -Math.PI / 2); g.fill();
    g.fillStyle = '#cfe3ff'; g.font = '600 18px sans-serif'; g.fillText('TERRE — 384 400 km', 14, 26);
  });
}
function plotTexture() {
  return canvasTex(256, 144, (g, w, h) => {
    g.fillStyle = '#071423'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#1e3a5a'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (const [col, f] of [['#4fd1ff', 0.06], ['#ffb347', 0.11]]) {
      g.strokeStyle = col; g.lineWidth = 2; g.beginPath();
      for (let x = 0; x < w; x++) { const y = h / 2 + Math.sin(x * f) * 30 * Math.exp(-x / 200) + Math.sin(x * 0.4) * 4; x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    }
    g.fillStyle = '#9fd3ff'; g.font = '11px monospace'; g.fillText('FeO 14.2%  TiO2 3.1%  sismique', 6, 13);
  });
}
function codeTexture() {
  return canvasTex(256, 160, (g, w, h) => {
    g.fillStyle = '#0d1117'; g.fillRect(0, 0, w, h);
    const cols = ['#7ee787', '#79c0ff', '#ffa657', '#d2a8ff', '#c9d1d9'];
    for (let y = 12; y < h; y += 11) { let x = 6 + (Math.random() * 3 | 0) * 12; while (x < w - 20 && Math.random() > 0.15) { const l = 10 + Math.random() * 40; g.fillStyle = cols[(Math.random() * cols.length) | 0]; g.fillRect(x, y - 6, l, 5); x += l + 6; } }
  });
}
function signTexture(text, col) {
  return canvasTex(512, 96, (g, w, h) => {
    g.fillStyle = col; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#ffffff'; g.font = '700 50px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2);
  });
}
function posterTexture() {
  return canvasTex(256, 340, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#050816'); gr.addColorStop(1, '#1a2a55');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${Math.random()})`; g.fillRect(Math.random() * w, Math.random() * h * 0.7, 1.5, 1.5); }
    g.fillStyle = '#d9d4c8'; g.beginPath(); g.arc(w / 2, h * 0.95, w * 0.75, Math.PI, 0); g.fill();
    g.fillStyle = '#3f7fd6'; g.beginPath(); g.arc(w * 0.7, h * 0.3, 30, 0, 7); g.fill();
    g.fillStyle = '#ffffff'; g.font = '700 28px sans-serif'; g.textAlign = 'center'; g.fillText('APOLLO 11', w / 2, 44);
    g.font = '16px sans-serif'; g.fillText('20 juillet 1969', w / 2, 68);
  });
}
// toile : origine en haut côté hampe ; plis verticaux qui partent de la traverse et s'ouvrent vers le bas,
// côté libre un peu affaissé, marques du pliage de transport
function flagCloth(W, H) {
  const g = new THREE.PlaneGeometry(W, H, 90, 48), p = g.attributes.position;
  const crease = (t) => Math.exp(-((t - Math.round(t)) ** 2) * 900) * 0.006;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / W + 0.5, v = 0.5 - p.getY(i) / H; // u : hampe -> bord libre ; v : haut -> bas
    const amp = (0.012 + 0.04 * v ** 0.8) * Math.min(1, u * 5) * (0.75 + 0.45 * u);
    let z = amp * (Math.sin(u * 21 + 0.7 + 1.3 * v) + 0.5 * Math.sin(u * 37 - 2.2 * v + 2) + 0.25 * Math.sin(u * 63 + 4 * v));
    z += 0.012 * Math.sin(v * 9 + u * 5) * u;
    if (u > 0.02 && u < 0.98) z += crease(u * 4) - crease(v * 3 + 0.0);
    const x = u * W * (0.965 + 0.012 * Math.sin(v * 7)), sag = 0.02 * u + 0.014 * v * Math.sin(u * 16 + 1) + 0.03 * v * u * u;
    p.setXYZ(i, x, -v * H - sag, z);
  }
  g.computeVertexNormals();
  return g;
}
function flagTexture() {
  return canvasTex(768, 512, (g, w, h) => {
    ['#1b2f7d', '#e9e6df', '#c8252f'].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * w / 3, 0, w / 3 + 1, h); });
    // trame du nylon, coutures, ourlets
    g.globalAlpha = 0.05; g.fillStyle = '#000';
    for (let x = 0; x < w; x += 3) g.fillRect(x, 0, 1, h);
    for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
    g.globalAlpha = 0.16; for (const x of [w / 3, 2 * w / 3]) g.fillRect(x - 2, 0, 4, h);
    g.fillRect(0, 0, w, 14); g.fillRect(0, h - 9, w, 9); g.fillRect(w - 9, 0, 9, h); g.fillRect(0, 0, 14, h);
    g.globalAlpha = 0.35; g.strokeStyle = '#fff'; g.setLineDash([5, 4]); g.lineWidth = 1.2;
    for (const y of [15, h - 10]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (const x of [15, w - 10]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    // marques de pliage et poussière au bas de la toile
    g.setLineDash([]); g.globalAlpha = 0.1; g.fillStyle = '#000';
    for (const k of [1, 2, 3]) g.fillRect(w * k / 4 - 1, 0, 3, h);
    for (const k of [1, 2]) g.fillRect(0, h * k / 3 - 1, w, 3);
    const d = g.createLinearGradient(0, h * 0.7, 0, h); d.addColorStop(0, 'rgba(120,112,100,0)'); d.addColorStop(1, 'rgba(120,112,100,0.5)');
    g.globalAlpha = 0.6; g.fillStyle = d; g.fillRect(0, 0, w, h);
  });
}
