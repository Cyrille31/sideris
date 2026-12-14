// « Ma pièce » : module de la base lunaire construit aux dimensions de la pièce réelle relevée avec la
// caméra (voir vr/roomscan.js), avec un meuble de la base à l'emplacement de chaque meuble réel.
// Il est accolé au nord du bâtiment principal. En casque avec suivi par la caméra (ARCore), la position
// réelle dans la pièce donne directement la position dans le module : on ne se cogne pas aux murs.
// Les meubles réels ne sont connus que par leur emprise et leur hauteur ; on choisit un meuble de la base
// de même encombrement :
//   < 0,3 m : caisse basse · 0,3–0,65 m : banquette · 0,65–1,05 m : table / paillasse
//   1,05–1,6 m : console d'équipement · > 1,6 m : armoire haute
import * as THREE from 'three';

const H = 2.6, WT = 0.2;

export function buildMyRoom(room, y0, X0, zSouth) {
  const g = new THREE.Group();
  const w = room.w, d = room.d;
  // repère : x monde = X0 + a ; z monde = Z0 + b (a, b : coordonnées de la pièce relevée)
  const Z0 = zSouth - d / 2;
  const M = {
    white: new THREE.MeshStandardMaterial({ color: 0xe9e7e2, roughness: 0.6, metalness: 0.05 }),
    inner: new THREE.MeshStandardMaterial({ color: 0xd8dde3, roughness: 0.8 }),
    floor: new THREE.MeshStandardMaterial({ map: gridTexture(), roughness: 0.75 }),
    grey: new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.5, metalness: 0.4 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.3, metalness: 0.7 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2b2e34, roughness: 0.6, metalness: 0.2 }),
    counter: new THREE.MeshStandardMaterial({ color: 0x3c4048, roughness: 0.35, metalness: 0.1 }),
    cabinet: new THREE.MeshStandardMaterial({ color: 0xf2f1ec, roughness: 0.5 }),
    sofa: new THREE.MeshStandardMaterial({ color: 0x5c6470, roughness: 0.95 }),
    fabric: new THREE.MeshStandardMaterial({ color: 0x3d5f8f, roughness: 0.95 }),
    crate: new THREE.MeshStandardMaterial({ color: 0xc9962e, roughness: 0.4, metalness: 0.5 }),
    screen: new THREE.MeshBasicMaterial({ map: screenTexture() }),
    light: new THREE.MeshBasicMaterial({ color: 0xfff6e0 }),
    red: new THREE.MeshBasicMaterial({ color: 0x40ff70 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fc3e6, roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false }),
    regolith: new THREE.MeshStandardMaterial({ color: 0x8e8a83, roughness: 1 }),
    sign: new THREE.MeshStandardMaterial({ map: signTexture('MODULE PERSONNEL'), roughness: 0.6 }),
  };
  M.floor.map.repeat.set(w * 2, d * 2);
  const rects = [];
  const meshes = [];
  // boîte par ses bornes, en coordonnées de la pièce (a, b) et hauteur au-dessus du plancher
  const box = (mat, a0, a1, h0, h1, b0, b1, solid = false) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.005, a1 - a0), Math.max(0.005, h1 - h0), Math.max(0.005, b1 - b0)), mat);
    m.position.set(X0 + (a0 + a1) / 2, y0 + (h0 + h1) / 2, Z0 + (b0 + b1) / 2);
    m.castShadow = mat !== M.light && mat !== M.glass && mat !== M.screen && mat !== M.red; m.receiveShadow = true;
    g.add(m); meshes.push(m);
    if (solid) rects.push({ x0: X0 + a0, x1: X0 + a1, z0: Z0 + b0, z1: Z0 + b1 });
    return m;
  };
  const A = w / 2, B = d / 2;
  // dalle, plancher, plafond, toit
  box(M.grey, -A - WT, A + WT, -0.4, -0.005, -B - WT, B + WT);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), M.floor);
  fl.position.set(X0, y0 + 0.005, Z0); fl.receiveShadow = true; g.add(fl);
  box(M.white, -A - WT, A + WT, H, H + 0.25, -B - WT, B + WT);
  box(M.regolith, -A, A, H + 0.25, H + 0.6, -B, B);
  // murs (le mur nord a une fenêtre si la pièce est assez large ; le mur sud, une écoutille fermée)
  box(M.inner, -A - WT, -A, 0, H, -B - WT, B + WT);
  box(M.inner, A, A + WT, 0, H, -B - WT, B + WT);
  box(M.inner, -A, A, 0, H, B, B + WT);
  if (w >= 2.2) {
    const ww = Math.min(1.6, w - 1.2);
    box(M.inner, -A, -ww / 2, 0, H, -B - WT, -B); box(M.inner, ww / 2, A, 0, H, -B - WT, -B);
    box(M.inner, -ww / 2, ww / 2, 0, 1.0, -B - WT, -B); box(M.inner, -ww / 2, ww / 2, 1.9, H, -B - WT, -B);
    box(M.glass, -ww / 2, ww / 2, 1.0, 1.9, -B - WT / 2 - 0.01, -B - WT / 2 + 0.01);
    box(M.grey, -ww / 2 - 0.05, ww / 2 + 0.05, 0.97, 1.02, -B - WT - 0.02, -B + 0.02);
    box(M.grey, -ww / 2 - 0.05, ww / 2 + 0.05, 1.88, 1.93, -B - WT - 0.02, -B + 0.02);
  } else box(M.inner, -A, A, 0, H, -B - WT, -B);
  // écoutille (décor) et enseigne sur le mur sud, côté intérieur
  const hx = 0;
  box(M.grey, hx - 0.5, hx + 0.5, 0.05, 2.0, B - 0.04, B);
  box(M.dark, hx - 0.42, hx + 0.42, 0.12, 1.93, B - 0.05, B - 0.04);
  box(M.red, hx + 0.3, hx + 0.36, 1.0, 1.06, B - 0.07, B - 0.05);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.26), M.sign);
  sign.position.set(X0 + hx, y0 + 2.2, Z0 + B - 0.01); sign.rotation.y = Math.PI; g.add(sign);
  // éclairage
  for (const [a, b] of lightSpots(w, d)) box(M.light, a - 0.5, a + 0.5, H - 0.03, H - 0.005, b - 0.2, b + 0.2);
  const lamp = new THREE.PointLight(0xfff0dc, 3.5, Math.max(w, d) * 2 + 3, 1.6);
  lamp.position.set(X0, y0 + H - 0.3, Z0); g.add(lamp);
  // plinthe
  box(M.dark, -A, A, 0, 0.08, -B, -B + 0.01); box(M.dark, -A, A, 0, 0.08, B - 0.01, B);
  box(M.dark, -A, -A + 0.01, 0, 0.08, -B, B); box(M.dark, A - 0.01, A, 0, 0.08, -B, B);

  // meubles
  for (const f of room.furniture) {
    const a0 = Math.max(-A, f.x - f.w / 2), a1 = Math.min(A, f.x + f.w / 2), b0 = Math.max(-B, f.z - f.d / 2), b1 = Math.min(B, f.z + f.d / 2);
    const h = Math.min(H - 0.1, f.h);
    rects.push({ x0: X0 + a0, x1: X0 + a1, z0: Z0 + b0, z1: Z0 + b1 });
    const ca = (a0 + a1) / 2, cb = (b0 + b1) / 2, sw = a1 - a0, sd = b1 - b0;
    if (h < 0.3) { // caisse basse
      box(M.crate, a0 + 0.02, a1 - 0.02, 0, h, b0 + 0.02, b1 - 0.02);
      box(M.dark, a0, a1, h - 0.03, h, b0, b1);
    } else if (h < 0.65) { // banquette
      box(M.sofa, a0, a1, 0, h - 0.1, b0, b1);
      box(M.fabric, a0 + 0.03, a1 - 0.03, h - 0.1, h, b0 + 0.03, b1 - 0.03);
    } else if (h < 1.05) { // table ou paillasse
      box(M.counter, a0, a1, h - 0.05, h, b0, b1);
      if (sw > 0.45 && sd > 0.45) {
        for (const [x, z] of [[a0 + 0.06, b0 + 0.06], [a1 - 0.06, b0 + 0.06], [a0 + 0.06, b1 - 0.06], [a1 - 0.06, b1 - 0.06]]) box(M.steel, x - 0.03, x + 0.03, 0, h - 0.05, z - 0.03, z + 0.03);
        box(M.cabinet, a0 + 0.1, a1 - 0.1, 0.1, 0.14, b0 + 0.1, b1 - 0.1); // tablette basse
      } else box(M.cabinet, a0 + 0.03, a1 - 0.03, 0, h - 0.05, b0 + 0.03, b1 - 0.03);
    } else if (h < 1.6) { // console d'équipement, écran sur le dessus incliné
      box(M.cabinet, a0, a1, 0, h - 0.08, b0, b1);
      box(M.dark, a0, a1, h - 0.08, h, b0, b1);
      box(M.screen, ca - Math.min(0.35, sw / 2 - 0.05), ca + Math.min(0.35, sw / 2 - 0.05), h + 0.001, h + 0.004, cb - Math.min(0.22, sd / 2 - 0.05), cb + Math.min(0.22, sd / 2 - 0.05));
    } else { // armoire haute
      box(M.cabinet, a0, a1, 0, h, b0, b1);
      const n = Math.max(1, Math.round(sw / 0.5));
      for (let i = 1; i < n; i++) { const x = a0 + (sw * i) / n; box(M.grey, x - 0.006, x + 0.006, 0.05, h - 0.05, b0 - 0.005, b1 + 0.005); }
      box(M.steel, a0, a1, h - 0.04, h, b0, b1);
    }
  }

  const inRoom = (x, z, m = 0) => x > X0 - A - m && x < X0 + A + m && z > Z0 - B - m && z < Z0 + B + m;
  return {
    group: g, w, d, X0, Z0,
    // position monde d'un point (a, b) de la pièce relevée
    toWorld(a, b) { return new THREE.Vector3(X0 + a, y0, Z0 + b); },
    floorAt(x, z) { return inRoom(x, z, WT) ? y0 : null; },
    isInside(x, z) { return inRoom(x, z); },
    collide(x, z, rad) {
      if (!inRoom(x, z, WT + rad)) return false;
      if (x < X0 - A + rad || x > X0 + A - rad || z < Z0 - B + rad || z > Z0 + B - rad) return true; // murs
      for (const r of rects) if (x > r.x0 - rad && x < r.x1 + rad && z > r.z0 - rad && z < r.z1 + rad) return true;
      return false;
    },
    dispose() {
      g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      for (const m of Object.values(M)) { if (m.map) m.map.dispose(); m.dispose && m.dispose(); }
    },
  };
}

function lightSpots(w, d) {
  const out = [];
  const na = Math.max(1, Math.round(w / 2.5)), nb = Math.max(1, Math.round(d / 2.5));
  for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) out.push([-w / 2 + (w * (i + 0.5)) / na, -d / 2 + (d * (j + 0.5)) / nb]);
  return out;
}

function canvasTex(wpx, hpx, draw) {
  const c = document.createElement('canvas'); c.width = wpx; c.height = hpx;
  draw(c.getContext('2d'), wpx, hpx);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function gridTexture() {
  const t = canvasTex(128, 128, (g, w) => {
    g.fillStyle = '#9da3a8'; g.fillRect(0, 0, w, w);
    g.strokeStyle = '#7d8388'; g.lineWidth = 3; g.strokeRect(0, 0, w, w);
    g.fillStyle = '#8f959a'; for (let i = 0; i < 40; i++) g.fillRect(Math.random() * w, Math.random() * w, 2, 2);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function screenTexture() {
  return canvasTex(256, 160, (g, w, h) => {
    g.fillStyle = '#06142a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#3fd0ff'; g.lineWidth = 3; g.beginPath();
    for (let x = 0; x <= w; x += 4) g.lineTo(x, h / 2 + Math.sin(x / 18) * 30 + Math.sin(x / 7) * 8);
    g.stroke();
    g.fillStyle = '#9fffb0'; g.font = 'bold 20px monospace'; g.fillText('O2 21,0 %  T 21 °C', 12, 26);
  });
}
function signTexture(text) {
  return canvasTex(512, 96, (g, w, h) => {
    g.fillStyle = '#1d3b78'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.font = 'bold 44px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 2);
  });
}
