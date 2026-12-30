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
import { interiorEnvironment, interiorMaterials, Kit, furnish, hangSuit } from './interior.js';
import { makeCrew } from './crew.js';

const FLOOR = 0.15;   // épaisseur de la dalle
const H = 2.7;        // hauteur sous plafond
const WT = 0.2;       // épaisseur des murs
// emprise : bâtiment principal et sas
const MAIN = { x0: -11, x1: 13, z0: -4, z1: 4 };
const LOCK = { x0: -1.5, x1: 1.5, z0: 4, z1: 7.5 };

export function buildStation(renderer) {
  const g = new THREE.Group();
  const base = heightAt(0, 0);
  const y0 = base + FLOOR; // niveau du plancher
  // intérieur (mobilier, parements, équipage) : affiché seulement quand on est à proximité
  const inner = new THREE.Group(); g.add(inner);
  const env = interiorEnvironment(renderer), MI = interiorMaterials(env), K = new Kit(MI);

  // ---------- matériaux ----------
  const M = {
    white: new THREE.MeshStandardMaterial({ color: 0xe9e7e2, roughness: 0.6, metalness: 0.05 }),
    grey: new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.5, metalness: 0.4 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.3, metalness: 0.7, envMapIntensity: 0.6 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2b2e34, roughness: 0.6, metalness: 0.2 }),
    black: new THREE.MeshStandardMaterial({ color: 0x111215, roughness: 0.5 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xc9962e, roughness: 0.35, metalness: 0.6, emissive: 0x1a1000 }),
    panel: new THREE.MeshStandardMaterial({ color: 0x1b2f6b, roughness: 0.25, metalness: 0.6, emissive: 0x020410 }),
    regolith: new THREE.MeshStandardMaterial({ color: 0x8e8a83, roughness: 1 }),
    light: new THREE.MeshBasicMaterial({ color: 0xfff6e0 }),
    green: new THREE.MeshBasicMaterial({ color: 0x40ff70 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fc3e6, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false }),
    sign: new THREE.MeshStandardMaterial({ map: signTexture('BASE SIDERIS', '#1d3b78'), roughness: 0.6 }),
    signLock: new THREE.MeshStandardMaterial({ map: signTexture('SAS — AIRLOCK', '#8a1c1c'), roughness: 0.6 }),
    poster: new THREE.MeshStandardMaterial({ map: posterTexture(), roughness: 0.8 }),
    flag: new THREE.MeshStandardMaterial({ map: flagTexture(), side: THREE.DoubleSide, roughness: 0.8 }),
  };
  const NO_SHADOW = new Set([M.light, M.green, M.glass]);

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
  // plancher
  K.p(MI.floor, MAIN.x1 - MAIN.x0, MAIN.z1 - MAIN.z0, (MAIN.x0 + MAIN.x1) / 2, y0 + 0.01, 0, -Math.PI / 2);
  K.p(MI.floor, LOCK.x1 - LOCK.x0, LOCK.z1 - LOCK.z0, 0, y0 + 0.01, (LOCK.z0 + LOCK.z1) / 2, -Math.PI / 2);
  // plafond
  K.p(MI.ceiling, MAIN.x1 - MAIN.x0, MAIN.z1 - MAIN.z0, (MAIN.x0 + MAIN.x1) / 2, y0 + H - 0.006, 0, Math.PI / 2);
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
  const wall = (alongX, fixed, a0, a1, openings = [], mat = M.white, lock = false) => {
    const ops = openings.map(([c, w, b, t]) => ({ s: c - w / 2, e: c + w / 2, b, t })).sort((p, q) => p.s - q.s);
    const piece = (s, e, ya, yb) => {
      if (e - s < 1e-3 || yb - ya < 1e-3) return;
      if (alongX) box(mat, s, e, ya, yb, fixed - WT / 2, fixed + WT / 2);
      else box(mat, fixed - WT / 2, fixed + WT / 2, ya, yb, s, e);
      if (mat === M.white && !lock) { // parement intérieur des murs de façade
        const q = -Math.sign(fixed - (alongX ? 0 : 1)) * (WT / 2 + 0.012), w = e - s, h = yb - ya, c = (s + e) / 2, m = y0 + (ya + yb) / 2;
        alongX ? K.b(MI.wall, w, h, 0.024, c, m, fixed + q, 0) : K.b(MI.wall, 0.024, h, w, fixed + q, m, c, 0);
      }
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
  wall(false, -6, MAIN.z0, MAIN.z1, [D(2, 1.5), D(-2, 1.5)], MI.wall);
  wall(true, 0, MAIN.x0, -6, [], MI.wall);
  wall(false, 6, MAIN.z0, MAIN.z1, [D(0, 1.7)], MI.wall);
  // sas
  wall(false, LOCK.x0, LOCK.z0, LOCK.z1 + WT / 2, [], M.white, true);
  wall(false, LOCK.x1, LOCK.z0, LOCK.z1 + WT / 2, [], M.white, true);
  wall(true, LOCK.z1, LOCK.x0, LOCK.x1, [D(0, 1.6)], M.white, true);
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
  for (const [x, z] of [[0, 5.8]]) ceilLight(x, z);
  const lights = [];
  for (const [x, z, i] of [[0, 0.4, 3.2], [-8.5, 0, 2.6], [9.6, -0.9, 3.4], [0, 5.7, 2.5]]) {
    const l = new THREE.PointLight(0xfff0dc, i, 9, 1.6);
    l.position.set(x, y0 + H - 0.75, z); g.add(l); lights.push(l);
  }
  // projecteur extérieur au-dessus de la porte
  const lamp = new THREE.PointLight(0xffe4b5, 5, 12, 2);
  lamp.position.set(0, y0 + H, LOCK.z1 + 0.6); g.add(lamp);
  box(M.light, -0.15, 0.15, H - 0.45, H - 0.38, LOCK.z1 + WT / 2, LOCK.z1 + WT / 2 + 0.15);

  // ---------- mobilier : cuisine, salon, serre, chambres, laboratoire (interior.js) ----------
  furnish(K, { y0, H, solid });
  put(new THREE.PlaneGeometry(0.9, 1.2), M.poster, -10.87, y0 + 1.7, -2.3, 0, Math.PI / 2, 0);
  put(new THREE.PlaneGeometry(0.9, 1.2), M.poster, -10.87, y0 + 1.7, 2.3, 0, Math.PI / 2, 0);

  // ---------- sas : scaphandres suspendus, banc ----------
  box(M.steel, -1.4, -1.1, 0, 0.45, 4.3, 7.2); solid(-1.45, -1.05, 4.25, 7.25);
  for (const z of [4.9, 6.4]) {
    hangSuit(K, 1.12, y0 + 0.1, z, -Math.PI / 2);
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

  K.finish(inner);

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
  slider(-6, 2, false, 1.5, MI.ivory); slider(-6, -2, false, 1.5, MI.ivory);
  slider(6, 0, false, 1.7, MI.ivory);

  // ---------- équipage ----------
  const crew = [
    makeCrew({ name: 'Malik', role: 'ingénieur de la base', file: 'malik', sit: false, pos: [-2.4, -2.55], face: 0.5, envMap: env, hello: "Salut ! Je suis l'ingénieur de la base. Un café ?" }),
    makeCrew({ name: 'Léa', role: 'géologue', file: 'lea', sit: true, pos: [8.3, -2.75], face: Math.PI, envMap: env, hello: 'Bonjour ! J\'analyse les basaltes de la dernière sortie.' }),
  ];
  for (const c of crew) { c.group.position.y = y0; inner.add(c.group); circles.push({ x: c.x, z: c.z, r: 0.35 }); }

  // ---------- fonctions ----------
  const inRect = (x, z, r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
  return {
    group: g, inner, arrays, base, lights, doors, crew,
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
      inner.visible = player.x > MAIN.x0 - 22 && player.x < MAIN.x1 + 22 && Math.abs(player.z) < 28;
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

// ---------- textures dessinées ----------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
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
