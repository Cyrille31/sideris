// Aménagement intérieur de la base : matières, textures dessinées et mobilier détaillé
// (cuisine, coin repas, salon, serre, chambres, laboratoire). Tout est fusionné par matériau.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rockTextures } from './textures.js';

const BASE = import.meta.env?.BASE_URL || '/';
const rng = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function cv(w, h, draw, { srgb = true, rep = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const grain = (g, w, h, n, a, r, s = 1.5) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * a})`; g.fillRect(r() * w, r() * h, s, s); } };

// ---------- éclairage d'ambiance : une pièce claire à plafonniers, pour les reflets et la lumière diffuse ----------
export function interiorEnvironment(renderer) {
  const s = new THREE.Scene(), geo = new THREE.BoxGeometry(1, 1, 1), add = (c, w, h, d, x, y, z, side = THREE.FrontSide) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, side })); m.material.color.multiplyScalar(c.k || 1); m.scale.set(w, h, d); m.position.set(x, y, z); s.add(m); return m; };
  const col = (r, g, b) => new THREE.Color(r, g, b);
  add(col(0.40, 0.385, 0.36), 9, 3, 7, 0, 0, 0, THREE.BackSide); add(col(0.10, 0.105, 0.115), 8.9, 0.1, 6.9, 0, -1.45, 0); add(col(0.62, 0.6, 0.57), 8.9, 0.05, 6.9, 0, 1.45, 0);
  for (const x of [-2.6, 0, 2.6]) for (const z of [-1.6, 1.6]) add(col(9, 8.6, 7.9), 1.3, 0.05, 0.35, x, 1.4, z);
  for (const [x, z] of [[-4.4, 0], [4.4, 1]]) add(col(0.9, 1.1, 1.5), 0.05, 0.8, 1.2, x, 0.2, z);
  for (const x of [-3, 0.5, 3]) add(col(0.12, 0.12, 0.13), 1.4, 1, 0.5, x, -0.9, -3.1);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, 0.03, 0.1, 20).texture; pm.dispose(); geo.dispose(); return t;
}

// ---------- textures ----------
const wallTex = () => { // panneaux capitonnés de 1,2 m : joints creux, vis, légères salissures
  const r = rng(4), W = 1024, map = cv(W, W, (g) => {
    g.fillStyle = '#d6d3cb'; g.fillRect(0, 0, W, W); grain(g, W, W, 26000, 0.035, r);
    for (let i = 0; i < 26; i++) { const y = r() * W, x = r() * W, k = g.createRadialGradient(x, y, 0, x, y, 90 + r() * 120); k.addColorStop(0, `rgba(120,112,98,${0.03 + r() * 0.03})`); k.addColorStop(1, 'rgba(120,112,98,0)'); g.fillStyle = k; g.fillRect(0, 0, W, W); }
    g.strokeStyle = 'rgba(60,58,54,0.6)'; g.lineWidth = 5; g.strokeRect(0, 0, W, W); g.beginPath(); g.moveTo(0, W * 0.62); g.lineTo(W, W * 0.62); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; g.strokeRect(5, 5, W - 10, W * 0.62 - 9); g.strokeRect(5, W * 0.62 + 5, W - 10, W * 0.38 - 10);
    for (const y of [26, W * 0.62 - 26, W * 0.62 + 26, W - 26]) for (const x of [26, W / 2, W - 26]) { g.fillStyle = '#8d8b86'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.strokeStyle = '#55534f'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 5, y - 2); g.lineTo(x + 5, y + 2); g.stroke(); }
    g.fillStyle = 'rgba(70,70,72,0.75)'; g.font = '600 15px sans-serif'; g.fillText('MOD-07 / PNL 114', 52, W * 0.62 - 20);
  }, { rep: true });
  const bump = cv(512, 512, (g) => {
    g.fillStyle = '#b0b0b0'; g.fillRect(0, 0, 512, 512); grain(g, 512, 512, 9000, 0.05, r);
    for (const [y, h] of [[0, 317], [317, 195]]) for (let k = 0; k < 9; k++) { g.strokeStyle = `rgba(20,20,20,${0.5 - k * 0.05})`; g.lineWidth = 1.4; g.strokeRect(k * 1.2, y + k * 1.2, 512 - k * 2.4, h - k * 2.4); }
  }, { srgb: false, rep: true });
  return { map, bumpMap: bump, bumpScale: 1.6 };
};
const floorTex = () => { // dalles antidérapantes de 60 cm
  const r = rng(9), W = 1024, N = 2, map = cv(W, W, (g) => {
    g.fillStyle = '#70757b'; g.fillRect(0, 0, W, W);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.05})`; g.fillRect(i * W / N, j * W / N, W / N, W / N); }
    grain(g, W, W, 42000, 0.11, r, 1.8);
    for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${r() > 0.5 ? '210,215,220' : '25,27,30'},${0.05 + r() * 0.08})`; g.lineWidth = 0.8 + r(); g.beginPath(); const x = r() * W, y = r() * W, a = r() * 6.3; g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * 40, y + Math.sin(a) * 40, x + Math.cos(a + 0.3) * 110, y + Math.sin(a + 0.3) * 110); g.stroke(); }
    // un peu de poussière lunaire ramenée du dehors
    for (let i = 0; i < 18; i++) { const x = r() * W, y = r() * W, q = 60 + r() * 130, k = g.createRadialGradient(x, y, 0, x, y, q); k.addColorStop(0, 'rgba(155,150,142,0.10)'); k.addColorStop(1, 'rgba(155,150,142,0)'); g.fillStyle = k; g.fillRect(x - q, y - q, 2 * q, 2 * q); }
    g.strokeStyle = 'rgba(22,24,27,0.85)'; g.lineWidth = 5; for (let i = 0; i <= N; i++) { g.beginPath(); g.moveTo(i * W / N, 0); g.lineTo(i * W / N, W); g.moveTo(0, i * W / N); g.lineTo(W, i * W / N); g.stroke(); }
  }, { rep: true });
  const bump = cv(512, 512, (g) => { g.fillStyle = '#808080'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#b8b8b8'; for (let y = 8; y < 512; y += 16) for (let x = (y % 32 ? 8 : 16); x < 512; x += 16) { g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill(); } g.strokeStyle = '#101010'; g.lineWidth = 4; for (const k of [0, 256, 512]) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 512); g.moveTo(0, k); g.lineTo(512, k); g.stroke(); } }, { srgb: false, rep: true });
  return { map, bumpMap: bump, bumpScale: 1.2 };
};
const speckle = (base, cols, n, seed) => cv(512, 512, (g, w, h) => { const r = rng(seed); g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { g.fillStyle = cols[(r() * cols.length) | 0]; g.beginPath(); g.ellipse(r() * w, r() * h, 0.6 + r() * 1.7, 0.5 + r(), r() * 3, 0, 7); g.fill(); } }, { rep: true });
const brushed = () => cv(256, 256, (g, w, h) => { const r = rng(12); g.fillStyle = '#c4c6c8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '40,42,46'},${r() * 0.035})`; g.fillRect(0, r() * h, w, 0.7 + r()); } }, { rep: true });
const fabric = (c) => cv(256, 256, (g, w, h) => { const r = rng(21); g.fillStyle = c; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { const o = ((x + y) / 4) % 2; g.fillStyle = `rgba(${o ? '255,255,255' : '0,0,0'},${0.05 + r() * 0.1})`; g.fillRect(x, y, 3.4, 3.4); } }, { rep: true });
const woodTex = () => cv(512, 512, (g, w, h) => { const r = rng(33); g.fillStyle = '#a47c55'; g.fillRect(0, 0, w, h); for (let i = 0; i < 240; i++) { const y = r() * h; g.strokeStyle = `rgba(${r() > 0.4 ? '70,42,22' : '215,175,130'},${0.05 + r() * 0.14})`; g.lineWidth = 0.6 + r() * 2.4; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.012 + i) * (2 + r() * 3)); g.stroke(); } }, { rep: true });

const FONT = 'Inter, Roboto, system-ui, sans-serif';
const screen = (draw, w = 1024, h = 576) => cv(w, h, (g) => { g.fillStyle = '#0a1018'; g.fillRect(0, 0, w, h); draw(g, w, h); });
const head = (g, w, t, s) => { g.fillStyle = '#122030'; g.fillRect(0, 0, w, 52); g.fillStyle = '#e4eef8'; g.font = `600 25px ${FONT}`; g.textAlign = 'left'; g.fillText(t, 22, 35); g.fillStyle = '#7f9ab5'; g.font = `18px ${FONT}`; g.textAlign = 'right'; g.fillText(s, w - 22, 34); g.textAlign = 'left'; };
const spectrumScreen = () => screen((g, w, h) => { // spectre de fluorescence X d'un basalte de mare
  head(g, w, 'Fluorescence X — échantillon B-114', 'basalte de mare · 20 kV');
  const X = (e) => 80 + e * 118, Y0 = h - 62; g.strokeStyle = '#1c2d3f'; g.lineWidth = 1; g.fillStyle = '#7f9ab5'; g.font = `17px ${FONT}`; g.textAlign = 'center';
  for (let e = 0; e <= 7; e++) { g.beginPath(); g.moveTo(X(e), 80); g.lineTo(X(e), Y0); g.stroke(); g.fillText(e + '', X(e), Y0 + 26); } g.fillText('énergie (keV)', X(3.5), Y0 + 50);
  for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(80, Y0 - k * 92); g.lineTo(w - 40, Y0 - k * 92); g.stroke(); }
  const pk = [['O', 0.52, 0.5], ['Mg', 1.25, 0.3], ['Al', 1.49, 0.34], ['Si', 1.74, 0.95], ['Ca', 3.69, 0.6], ['Ti', 4.51, 0.36], ['Cr', 5.41, 0.09], ['Fe', 6.4, 0.86]], r = rng(5);
  g.beginPath(); g.moveTo(X(0.1), Y0); for (let e = 0.1; e < 7.6; e += 0.012) { let v = 0.05 * Math.exp(-((e - 2.4) ** 2) / 6) + r() * 0.012; for (const [, c, a] of pk) v += a * Math.exp(-((e - c) ** 2) / 0.0042) + a * 0.12 * Math.exp(-((e - c * 1.09) ** 2) / 0.006); g.lineTo(X(e), Y0 - v * 370); }
  g.lineTo(X(7.6), Y0); g.fillStyle = 'rgba(64,190,220,0.25)'; g.fill(); g.strokeStyle = '#5fd6f2'; g.lineWidth = 2.4; g.stroke(); g.fillStyle = '#ffcf80'; g.font = `600 21px ${FONT}`; for (const [n, c, a] of pk) g.fillText(n, X(c), Y0 - a * 370 - 26);
});
const mapScreen = () => screen((g, w, h) => { // coupe d'une carotte et sismogramme
  head(g, w, 'Forage F-03 — coupe et sismique', 'profondeur 2,4 m'); const r = rng(8);
  let y = 78; const L = [['Régolithe fin', '#8b867d', 78], ['Verre orange', '#b0703a', 42], ['Brèche', '#6f6a63', 104], ['Régolithe ancien', '#7e7a72', 74], ['Fragments de basalte', '#45434a', 130]];
  for (const [n, c, k] of L) { g.fillStyle = c; g.fillRect(40, y, 120, k); for (let i = 0; i < k * 3; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.3})`; g.fillRect(40 + r() * 118, y + r() * k, 2 + r() * 4, 1.5 + r() * 3); } g.fillStyle = '#d7e3ef'; g.font = `19px ${FONT}`; g.fillText(n, 182, y + k / 2 + 6); y += k + 3; }
  for (let c = 0; c < 3; c++) { const y0 = 140 + c * 145; g.strokeStyle = '#1c2d3f'; g.strokeRect(430, y0 - 58, 560, 118); g.strokeStyle = ['#7ee0a0', '#f2c063', '#ef8f8f'][c]; g.lineWidth = 1.6; g.beginPath(); for (let x = 0; x < 560; x++) { const a = x < 90 ? 2 : 48 * Math.exp(-(x - 90) / (150 + c * 60)); g.lineTo(430 + x, y0 + (r() - 0.5) * 2 * a * Math.sin(x * (0.5 + c * 0.13))); } g.stroke(); g.fillStyle = '#9db4ca'; g.font = `17px ${FONT}`; g.fillText('voie ' + 'XYZ'[c], 440, y0 - 38); }
});
const statusScreen = () => screen((g, w, h) => { // état de la base
  head(g, w, 'Base Sideris — supports de vie', 'nominal'); const it = [['Pression', '101,3 kPa', 0.8], ['Oxygène', '20,9 %', 0.7], ['CO₂', '0,31 %', 0.22], ['Température', '21,5 °C', 0.55], ['Humidité', '44 %', 0.44], ['Batteries', '87 %', 0.87], ['Eau', '1 240 L', 0.62], ['Radiations', '0,4 µSv/h', 0.12]];
  it.forEach(([n, v, k], i) => { const x = 30 + (i % 2) * 495, y = 78 + (i >> 1) * 120; g.fillStyle = '#101c2a'; g.beginPath(); g.roundRect(x, y, 470, 104, 10); g.fill(); g.fillStyle = '#8fa9c2'; g.font = `19px ${FONT}`; g.fillText(n, x + 20, y + 34); g.fillStyle = '#f0f6fc'; g.font = `600 31px ${FONT}`; g.fillText(v, x + 20, y + 72); g.fillStyle = '#22354a'; g.fillRect(x + 235, y + 50, 210, 12); g.fillStyle = '#56c98a'; g.fillRect(x + 235, y + 50, 210 * k, 12); });
});
const noteScreen = () => screen((g, w, h) => { head(g, w, 'Carnet de terrain', 'sortie 27'); g.font = `21px ${FONT}`; ['B-112  basalte vésiculaire, 412 g', 'B-113  brèche, clastes clairs, 958 g', 'B-114  basalte à olivine, 303 g', 'S-041  sol de surface, tamisé 1 mm', 'F-03   carotte double, 2,4 m'].forEach((t, i) => { g.fillStyle = i === 2 ? '#ffd58a' : '#c8d7e6'; g.fillText(t, 40, 108 + i * 48); }); g.strokeStyle = '#2b4259'; g.lineWidth = 2; g.strokeRect(610, 84, 370, 420); g.strokeStyle = '#8fd0ff'; const r = rng(2); for (let k = 0; k < 9; k++) { g.beginPath(); for (let a = 0; a <= 6.3; a += 0.2) g.lineTo(795 + Math.cos(a) * (25 + k * 17) * (1 + 0.09 * Math.sin(a * 3 + k)), 294 + Math.sin(a) * (22 + k * 16) * (1 + 0.08 * Math.cos(a * 2 + k))); g.stroke(); } g.fillStyle = '#ff8f6b'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(660 + r() * 270, 130 + r() * 330, 6, 0, 7); g.fill(); } });
const keysTex = () => cv(512, 180, (g, w, h) => { g.fillStyle = '#17181b'; g.fillRect(0, 0, w, h); for (let j = 0; j < 5; j++) for (let i = 0; i < 15; i++) { if (j === 4 && i > 4 && i < 10) { if (i === 5) { g.fillStyle = '#303338'; g.beginPath(); g.roundRect(8 + 5 * 33, 8 + j * 34, 5 * 33 - 4, 29, 5); g.fill(); } continue; } g.fillStyle = '#303338'; g.beginPath(); g.roundRect(8 + i * 33, 8 + j * 34, 29, 29, 5); g.fill(); g.fillStyle = 'rgba(230,235,240,0.7)'; g.font = '11px sans-serif'; g.fillText('AZERTYUIOPQSDFGHJKLMWXCVBN123456789'[(i + j * 11) % 35], 13 + i * 33, 21 + j * 34); } });
// étiquettes : un atlas de 4 × 8 bandes
const LABELS = ['B-112', 'B-113', 'B-114', 'S-041', 'F-03', 'EAU', 'OUTILS', 'FILTRES', 'BRÈCHES', 'BASALTES', 'SOLS', 'VERRES', 'ARGON', 'AZOTE', 'O₂', 'ISOPROPANOL', 'CAFÉ', 'THÉ', 'RIZ', 'FARINE', 'EXTINCTEUR', '1ERS SECOURS', 'SORTIE', 'DANGER', 'CARGO 04', 'CARGO 11', 'PIÈCES', 'CÂBLES', 'GANTS', 'STÉRILE', 'LABO', 'SERRE'];
const labelTex = () => cv(1024, 512, (g) => LABELS.forEach((t, i) => { const x = (i % 4) * 256, y = (i >> 2) * 64, c = i === 20 || i === 23 ? '#b3261e' : i === 21 || i === 22 ? '#1f7a43' : i > 29 ? '#243a5e' : '#f1efe8'; g.fillStyle = c; g.fillRect(x, y, 256, 64); g.fillStyle = c === '#f1efe8' ? '#1c1f24' : '#ffffff'; g.font = `700 ${t.length > 9 ? 27 : 34}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + 128, y + 28); if (c === '#f1efe8') { let q = x + 40; const r = rng(i + 1); while (q < x + 210) { const k = 1 + r() * 4; g.fillRect(q, y + 50, k, 9); q += k + 1 + r() * 4; } } }));

function earthScreen() { // la Terre vue de la Lune, tirée de la carte de l'application
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576; const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const back = () => { g.fillStyle = '#010206'; g.fillRect(0, 0, 1024, 576); const r = rng(3); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${r() ** 3})`; g.fillRect(r() * 1024, r() * 576, 1.6, 1.6); } g.fillStyle = '#cfe0f2'; g.font = `600 24px ${FONT}`; g.fillText('TERRE EN DIRECT', 30, 44); g.fillStyle = '#89a3bd'; g.font = `19px ${FONT}`; g.fillText('384 400 km · retard 1,3 s', 30, 74); };
  back(); const im = new Image(); im.onload = () => {
    const W = 1024, H = 512, s = document.createElement('canvas'); s.width = W; s.height = H; const q = s.getContext('2d', { willReadFrequently: true }); q.drawImage(im, 0, 0, W, H); const d = q.getImageData(0, 0, W, H).data, R = 235, o = g.createImageData(2 * R, 2 * R);
    for (let y = -R; y < R; y++) for (let x = -R; x < R; x++) { const u = x / R, v = y / R, k = 1 - u * u - v * v; if (k <= 0) continue; const z = Math.sqrt(k), lat = Math.asin(-v), lon = Math.atan2(u, z) + 0.2, i = (((H * (0.5 - lat / Math.PI)) | 0) * W + (((lon / 6.2832 + 0.5) * W + W) % W | 0)) * 4, L = Math.max(0, z * 0.75 - u * 0.65) ** 0.8, f = (1 - z) ** 3 * 0.8 * L, j = ((y + R) * 2 * R + x + R) * 4; o.data[j] = d[i] * L * 1.2 + 90 * f; o.data[j + 1] = d[i + 1] * L * 1.2 + 150 * f; o.data[j + 2] = d[i + 2] * L * 1.2 + 255 * f; o.data[j + 3] = 255 * Math.min(1, z * 14); }
    const m = document.createElement('canvas'); m.width = m.height = 2 * R; m.getContext('2d').putImageData(o, 0, 0); g.drawImage(m, 590 - R, 300 - R); t.needsUpdate = true;
  }; im.src = `${BASE}tex/earth.jpg`; return t;
}

export function interiorMaterials(env) {
  const S = (o, wuv) => { const m = new THREE.MeshStandardMaterial({ envMap: env, ...o }); m.envMapIntensity *= m.metalness > 0.5 ? 1 : 1.4; // éclairage d'ambiance généreux, comme dans un vrai labo
    if (wuv) m.userData.wuv = wuv; return m; };
  const rk = (t) => { const r = rockTextures(t); return r.isTexture ? { map: r } : { map: r.map, ...(r.normalMap ? { normalMap: r.normalMap } : r.bumpMap ? { bumpMap: r.bumpMap, bumpScale: 2 } : {}) }; };
  const B = (map) => new THREE.MeshBasicMaterial({ map });
  return {
    wall: S({ ...wallTex(), roughness: 0.72, envMapIntensity: 0.9 }, 1.2), floor: S({ ...floorTex(), roughness: 0.42, envMapIntensity: 0.75 }, 1.2),
    ceiling: S({ color: 0xd9d6cf, roughness: 0.9, emissive: 0x8f8c86 }), ivory: S({ color: 0xe6e3da, roughness: 0.38, envMapIntensity: 0.85 }), white: S({ color: 0xf0f0ee, roughness: 0.3, envMapIntensity: 0.85 }),
    grey: S({ color: 0x8d939a, roughness: 0.45, envMapIntensity: 0.9 }), dark: S({ color: 0x24262b, roughness: 0.42 }), black: S({ color: 0x0c0d0f, roughness: 0.28 }), rubber: S({ color: 0x17181a, roughness: 0.85 }), gap: S({ color: 0x08080a, roughness: 1, envMapIntensity: 0.15 }),
    counter: S({ map: speckle('#2c2f34', ['#4b5057', '#1b1d20', '#6a7078', '#3a3e44'], 5200, 17), roughness: 0.22, envMapIntensity: 0.9 }, 0.6), stone: S({ map: speckle('#b8b4aa', ['#8e8a80', '#d8d5cc', '#6f6a60', '#efece4'], 5200, 18), roughness: 0.25 }, 0.6),
    steel: S({ map: brushed(), roughness: 0.32, metalness: 0.9, envMapIntensity: 1.25 }, 0.5), chrome: S({ color: 0xdfe3e6, roughness: 0.1, metalness: 1, envMapIntensity: 1.3 }), brass: S({ color: 0xc79a45, roughness: 0.28, metalness: 0.95, envMapIntensity: 1.3 }),
    wood: S({ map: woodTex(), roughness: 0.45 }, 0.9), blue: S({ map: fabric('#33527f'), roughness: 0.95 }, 0.12), redCloth: S({ map: fabric('#a0453a'), roughness: 0.95 }, 0.12), green: S({ map: fabric('#4a6f55'), roughness: 0.95 }, 0.12), sofa: S({ map: fabric('#565e6a'), roughness: 0.95 }, 0.12), linen: S({ map: fabric('#ddd9cf'), roughness: 0.95 }, 0.12),
    orange: S({ color: 0xd0661c, roughness: 0.4 }), redP: S({ color: 0xb3201a, roughness: 0.3 }), blueP: S({ color: 0x2b5fa8, roughness: 0.35 }), yellow: S({ color: 0xe0ac1f, roughness: 0.4 }), pvc: S({ color: 0x9fb7c9, roughness: 0.35 }),
    basalt: S({ ...rk('basalt'), roughness: 0.95, envMapIntensity: 0.8 }, 0.14), breccia: S({ ...rk('breccia'), roughness: 0.95, envMapIntensity: 0.8 }, 0.14),
    leaf: S({ color: 0x5b9a3c, roughness: 0.6, side: THREE.DoubleSide, emissive: 0x0c1c06 }), leaf2: S({ color: 0x7a3246, roughness: 0.6, side: THREE.DoubleSide, emissive: 0x14060a }), soil: S({ color: 0x3a2f27, roughness: 1 }),
    glass: new THREE.MeshStandardMaterial({ envMap: env, color: 0xcfe2ee, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.17, depthWrite: false, envMapIntensity: 1.6, side: THREE.DoubleSide }),
    liqA: S({ color: 0x3d8fc4, roughness: 0.1, transparent: true, opacity: 0.75 }), liqB: S({ color: 0xc8862a, roughness: 0.1, transparent: true, opacity: 0.8 }),
    label: S({ map: labelTex(), roughness: 0.55 }), keys: S({ map: keysTex(), roughness: 0.55 }),
    light: new THREE.MeshBasicMaterial({ color: 0xfffaf0 }), pink: new THREE.MeshBasicMaterial({ color: 0xffb3e6 }), ledG: new THREE.MeshBasicMaterial({ color: 0x48ff80 }), ledR: new THREE.MeshBasicMaterial({ color: 0xff4030 }), ledB: new THREE.MeshBasicMaterial({ color: 0x59b8ff }),
    scrSpec: B(spectrumScreen()), scrMap: B(mapScreen()), scrStat: B(statusScreen()), scrNote: B(noteScreen()), scrEarth: B(earthScreen()),
    ao: new THREE.MeshBasicMaterial({ map: cv(128, 128, (g) => { const d = g.createImageData(128, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const a = Math.min(1, Math.min(x, 127 - x) / 40), b = Math.min(1, Math.min(y, 127 - y) / 40), k = (a * a * (3 - 2 * a)) * (b * b * (3 - 2 * b)); d.data[(y * 128 + x) * 4 + 3] = 255 * k; } g.putImageData(d, 0, 0); }), transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    aoEdge: new THREE.MeshBasicMaterial({ map: cv(4, 64, (g) => { const k = g.createLinearGradient(0, 0, 0, 64); k.addColorStop(0, 'rgba(0,0,0,0)'); k.addColorStop(1, 'rgba(0,0,0,0.34)'); g.fillStyle = k; g.fillRect(0, 0, 4, 64); }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }),
  };
}

// ---------- atelier de géométrie : pièces posées dans un repère local, fusionnées par matériau ----------
export class Kit {
  constructor(M) { this.M = M; this.parts = new Map(); this.m = new THREE.Matrix4(); this.st = []; this.o = new THREE.Object3D(); }
  at(x, y, z, ry, fn, rx = 0, rz = 0) { this.st.push(this.m.clone()); this.o.position.set(x, y, z); this.o.rotation.set(rx, ry || 0, rz, 'YXZ'); this.o.scale.set(1, 1, 1); this.o.updateMatrix(); this.m.multiply(this.o.matrix); fn(); this.m = this.st.pop(); }
  add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    this.o.position.set(x, y, z); this.o.rotation.set(rx, ry, rz, 'XYZ'); Array.isArray(s) ? this.o.scale.set(...s) : this.o.scale.set(s, s, s); this.o.updateMatrix();
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(this.o.matrix).applyMatrix4(this.m); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.clearGroups();
    if (!this.parts.has(mat)) this.parts.set(mat, []); this.parts.get(mat).push(g);
  }
  // boîte aux arêtes adoucies, centrée ; r = 0 : arêtes vives
  b(mat, w, h, d, x, y, z, r = 0.005, rx = 0, ry = 0, rz = 0) {
    if (mat === this.M.gap && h > 0.1) { w -= 0.008; h -= 0.004; d -= 0.004; } // fond noir des joints : en retrait des flancs, sinon les deux faces confondues clignotent
    r = Math.min(r, w / 2.01, h / 2.01, d / 2.01); this.add(r > 0 ? new RoundedBoxGeometry(w, h, d, r > 0.02 ? 3 : 1, r) : new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz); }
  c(mat, r1, r2, h, x, y, z, seg = 20, rx = 0, rz = 0) { this.add(new THREE.CylinderGeometry(r1, r2, h, seg), mat, x, y, z, rx, 0, rz); }
  l(mat, pts, x, y, z, seg = 24, rx = 0, rz = 0) { this.add(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg), mat, x, y, z, rx, 0, rz); }
  t(mat, pts, r, seg = 24, rs = 8) { this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rs), mat); }
  s(mat, r, x, y, z, k = 1, seg = 16) { this.add(new THREE.SphereGeometry(r, seg, seg * 0.7 | 0), mat, x, y, z, 0, 0, 0, k); }
  p(mat, w, h, x, y, z, rx = 0, ry = 0, rz = 0) { this.add(new THREE.PlaneGeometry(w, h), mat, x, y, z, rx, ry, rz); }
  label(txt, w, h, x, y, z, rx = 0, ry = 0) { const i = LABELS.indexOf(txt), g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let k = 0; k < 4; k++) u.setXY(k, ((i % 4) + 0.02 + u.getX(k) * 0.96) / 4, 1 - ((i >> 2) + 1 - u.getY(k)) / 8); this.add(g, this.M.label, x, y, z, rx, ry); }
  // ombre de contact au sol ou sur un plan de travail ; et le long des murs
  ao(x0, x1, z0, z1, y, m = 0.12) { this.p(this.M.ao, x1 - x0 + 2 * m, z1 - z0 + 2 * m, (x0 + x1) / 2, y + 0.004, (z0 + z1) / 2, -Math.PI / 2); }
  finish(group) {
    for (const [mat, list] of this.parts) {
      const geo = mergeGeometries(list, false); for (const g of list) g.dispose(); if (!geo) continue;
      if (mat.userData.wuv) { // texture à l'échelle réelle, projetée selon la face
        const p = geo.attributes.position, uv = geo.attributes.uv, k = 1 / mat.userData.wuv, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
        for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c); const x = Math.abs(b.x), y = Math.abs(b.y), z = Math.abs(b.z); for (let j = i; j < i + 3; j++) { const X = p.getX(j), Y = p.getY(j) - (this.y0 || 0), Z = p.getZ(j); x >= y && x >= z ? uv.setXY(j, Z * k, Y * k) : y >= z ? uv.setXY(j, X * k, Z * k) : uv.setXY(j, X * k, Y * k); } }
      }
      const m = new THREE.Mesh(geo, mat); m.receiveShadow = !mat.isMeshBasicMaterial && !mat.transparent; if (mat.transparent) m.renderOrder = mat.isMeshBasicMaterial ? 1 : 2; group.add(m);
    }
  }
}

// caillou crédible : sphère bosselée, facettes d'éclats
function rockGeo(seed, d = 3) {
  const g = new THREE.IcosahedronGeometry(1, d), p = g.attributes.position, r = rng(seed), v = new THREE.Vector3(), cut = Array.from({ length: 9 }, () => [new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), 0.62 + r() * 0.3]), f = [r() * 9, r() * 9, r() * 9], sx = [0.8 + r() * 0.5, 0.6 + r() * 0.35, 0.75 + r() * 0.4];
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + 0.09 * Math.sin(v.x * 4 + f[0]) * Math.sin(v.y * 4.7 + f[1]) + 0.05 * Math.sin(v.z * 9 + f[2] + v.x * 6) + 0.02 * Math.sin(v.y * 23 + v.x * 17); v.multiplyScalar(n); for (const [c, h] of cut) { const q = v.dot(c) - h; if (q > 0) v.addScaledVector(c, -q * 0.92); } p.setXYZ(i, v.x * sx[0], v.y * sx[1], v.z * sx[2]); }
  g.computeVertexNormals(); return g;
}

export function furnish(K, { y0, H, solid }) {
  const M = K.M, P = Math.PI, rocks = [0, 1, 2, 3, 4, 5].map((i) => rockGeo(i * 7 + 3)), Rn = rng(77); K.y0 = y0;
  const rock = (r, x, y, z, i, mat) => K.add(rocks[i % 6], mat || (i % 3 === 1 ? M.breccia : M.basalt), x, y + r * 0.6, z, 0, i * 1.7, 0, r);
  // --- meubles bas : caisson, plinthe en retrait, portes et tiroirs à joints fins, poignées ---
  const bar = (x, y, z, w, v) => { v ? K.c(M.chrome, 0.006, 0.006, w, x, y, z + 0.028, 8) : K.c(M.chrome, 0.006, 0.006, w, x, y, z + 0.028, 8, 0, P / 2); for (const s of [-1, 1]) K.c(M.chrome, 0.005, 0.005, 0.028, v ? x : x + s * w * 0.42, v ? y + s * w * 0.42 : y, z + 0.014, 6, P / 2); };
  // repère : façade vers +z, origine au milieu du bas de la façade
  const cabinets = (w, d, h, units, top) => {
    const n = units.length, u = w / n;
    units.forEach((k, i) => {
      const x = -w / 2 + (i + 0.5) * u; if (k === ' ') return;
      K.b(M.gap, u, h - 0.1, d - 0.03, x, 0.1 + (h - 0.1) / 2, -d / 2 - 0.015, 0); K.b(M.rubber, u - 0.008, 0.1, d - 0.08, x, 0.05, -d / 2 - 0.04, 0);
      const f = (y, q) => { K.b(M.ivory, u - 0.006, q - 0.006, 0.02, x, y, -0.002, 0.004); };
      if (k === 'd') { let y = 0.1; for (const q of [0.36, 0.24, 0.16]) { const e = q * (h - 0.1) / 0.76; f(y + e / 2, e); bar(x, y + e - 0.045, 0.008, u * 0.5); y += e; } } else { f(0.1 + (h - 0.1) / 2, h - 0.1); bar(x + (i % 2 ? -1 : 1) * (u / 2 - 0.05), h - 0.17, 0.008, 0.16, true); }
      if (units[i - 1] === ' ' || i === 0) K.b(M.ivory, 0.018, h, d, x - u / 2 + 0.009, h / 2, -d / 2, 0.003); if (units[i + 1] === ' ' || i === n - 1) K.b(M.ivory, 0.018, h, d, x + u / 2 - 0.009, h / 2, -d / 2, 0.003);
    });
    K.b(top, w + 0.06, 0.045, d + 0.06, 0, h + 0.0225, -d / 2 + 0.03, 0.012); K.b(top, w + 0.06, 0.1, 0.015, 0, h + 0.095, -d + 0.008, 0.004);
  };
  const monitor = (scr, w, x, y, z, ry = 0, stand = true) => K.at(x, y, z, ry, () => { const h = w * 0.5625, c = stand ? h / 2 + 0.13 : 0; K.b(M.black, w + 0.024, h + 0.03, 0.022, 0, c, 0, 0.006); K.b(M.dark, w * 0.6, h * 0.6, 0.03, 0, c, -0.022, 0.012); K.p(scr, w, h, 0, c + 0.003, 0.0118); K.s(M.ledG, 0.002, w / 2 - 0.02, c - h / 2 - 0.007, 0.012, 1, 6); if (stand) { K.b(M.grey, 0.045, 0.2, 0.014, 0, 0.11, -0.045, 0.004); K.b(M.grey, 0.24, 0.012, 0.17, 0, 0.006, -0.03, 0.005); K.ao(-0.12, 0.12, -0.115, 0.055, 0, 0.03); } });
  const keyboard = (x, y, z, ry = 0) => K.at(x, y, z, ry, () => { K.b(M.dark, 0.43, 0.016, 0.15, 0, 0.01, 0, 0.005, 0.05); K.p(M.keys, 0.415, 0.138, 0, 0.0195, 0, -P / 2 + 0.05); K.add(new THREE.SphereGeometry(0.03, 14, 8, 0, 6.3, 0, P / 2), M.dark, 0.29, 0, 0.01, 0, 0, 0, [1, 0.9, 1.7]); K.ao(-0.22, 0.32, -0.08, 0.08, 0, 0.03); });
  const stool = (x, z, foot = false) => K.at(x, y0, z, 0, () => { K.l(M.dark, [[0, 0], [0.17, 0], [0.185, 0.015], [0.187, 0.045], [0.17, 0.066], [0, 0.07]], 0, 0.6, 0, 32); K.c(M.chrome, 0.024, 0.024, 0.24, 0, 0.49, 0, 16); K.c(M.dark, 0.034, 0.038, 0.3, 0, 0.24, 0, 16); K.t(M.chrome, [[0.06, 0.56, 0.02], [0.16, 0.575, 0.05], [0.21, 0.57, 0.06]], 0.005, 8, 6); if (foot) { K.add(new THREE.TorusGeometry(0.245, 0.011, 10, 48), M.chrome, 0, 0.25, 0, P / 2); for (let i = 0; i < 3; i++) K.at(0, 0.25, 0, i * 2.094, () => K.c(M.chrome, 0.007, 0.007, 0.21, 0.14, 0, 0, 8, 0, P / 2)); } for (let i = 0; i < 5; i++) { const a = i * 1.2566; K.at(0, 0, 0, a, () => { K.b(M.steel, 0.25, 0.026, 0.036, 0.14, 0.085, 0, 0.008, 0, 0, -0.1); K.c(M.rubber, 0.026, 0.026, 0.02, 0.25, 0.026, 0.011, 14, P / 2); K.c(M.rubber, 0.026, 0.026, 0.02, 0.25, 0.026, -0.013, 14, P / 2); }); } K.ao(-0.26, 0.26, -0.26, 0.26, 0.012, 0.05); });
  const jar = (x, y, z, r, h, txt, lid = M.dark, fill) => { K.l(M.glass, [[r * 0.9, 0], [r, 0.01], [r, h * 0.85], [r * 0.8, h]], x, y, z, 18); if (fill) K.c(fill, r * 0.93, r * 0.93, h * 0.62, x, y + h * 0.32, z, 16); K.c(lid, r * 0.86, r * 0.86, h * 0.13, x, y + h * 1.04, z, 18); if (txt) K.label(txt, r * 1.5, r * 0.5, x, y + h * 0.45, z + r * 1.01); };
  const mug = (x, y, z, mat) => { K.l(mat, [[0, 0.004], [0.034, 0], [0.038, 0.008], [0.04, 0.09], [0.036, 0.092], [0.034, 0.012], [0, 0.012]], x, y, z, 24); K.c(M.soil, 0.034, 0.034, 0.002, x, y + 0.072, z, 20); K.add(new THREE.TorusGeometry(0.024, 0.0055, 8, 16, P), mat, x + 0.038, y + 0.046, z, 0, 0, -P / 2); K.ao(x - 0.035, x + 0.035, z - 0.035, z + 0.035, y, 0.02); };

  // ========== toute la base : plafonniers, chemins de câbles, gaine, joints d'ombre, prises, signalétique ==========
  const lampBox = (x, z, w = 1.24, d = 0.34) => { K.b(M.white, w + 0.06, 0.05, d + 0.06, x, y0 + H - 0.025, z, 0.012); K.b(M.light, w, 0.012, d, x, y0 + H - 0.052, z, 0.004); for (const s of [-1, 0, 1]) K.b(M.white, 0.012, 0.016, d, x + s * w / 3, y0 + H - 0.054, z, 0.002); };
  for (const [x, z] of [[-3, -1.5], [-3, 1.5], [3, -1.5], [3, 1.5], [-8.5, 2], [-8.5, -2], [8, -1.7], [11, -1.7], [8, 1.7], [11, 1.7]]) lampBox(x, z);
  const duct = (x0, x1, z, r = 0.15) => { K.c(M.steel, r, r, x1 - x0, (x0 + x1) / 2, y0 + H - r - 0.05, z, 28, 0, P / 2); for (let x = x0 + 0.5; x < x1; x += 1.1) { K.add(new THREE.TorusGeometry(r + 0.004, 0.009, 8, 32), M.grey, x, y0 + H - r - 0.05, z, 0, P / 2); K.b(M.grey, 0.02, 0.06, 0.02, x, y0 + H - 0.025, z, 0.002); } for (let x = x0 + 1.05; x < x1; x += 2.2) { K.b(M.dark, 0.36, 0.02, 0.12, x, y0 + H - 2 * r - 0.052, z, 0.004); for (let i = -4; i < 5; i++) K.b(M.grey, 0.006, 0.014, 0.11, x + i * 0.038, y0 + H - 2 * r - 0.062, z, 0, 0, 0, 0.5); } };
  duct(6.12, 12.88, 0); duct(-5.88, 5.88, 3.55, 0.12);
  const tray = (x0, x1, z) => { const y = y0 + H - 0.2; K.b(M.grey, x1 - x0, 0.004, 0.2, (x0 + x1) / 2, y, z, 0); for (const s of [-1, 1]) K.b(M.grey, x1 - x0, 0.04, 0.004, (x0 + x1) / 2, y + 0.02, z + s * 0.1, 0); [M.rubber, M.blueP, M.rubber, M.orange, M.grey, M.rubber].forEach((m, i) => K.c(m, 0.011, 0.011, x1 - x0, (x0 + x1) / 2, y + 0.014 + (i % 2) * 0.01, z - 0.075 + i * 0.03, 8, 0, P / 2)); for (let x = x0 + 0.4; x < x1; x += 1.3) for (const s of [-1, 1]) K.c(M.chrome, 0.004, 0.004, 0.2, x, y + 0.1, z + s * 0.09, 6); };
  tray(6.12, 12.88, -3.55); tray(-5.88, 5.88, -3.6);
  const edge = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(z1 - z0, x1 - x0); K.at((x0 + x1) / 2, y0, (z0 + z1) / 2, -a, () => { K.p(M.aoEdge, L, 0.35, 0, 0.187, 0.012); K.p(M.aoEdge, L, 0.32, 0, 0.014, 0.16, P / 2); K.p(M.aoEdge, L, 0.3, 0, H - 0.152, 0.012, 0, 0, P); K.b(M.grey, L, 0.1, 0.014, 0, 0.05, 0.007, 0.003); }); };
  // (contour de chaque pièce, sauf devant les portes)
  const wz = 3.875, room = (x0, x1, z0, z1, gapS = [], gapN = [], gapW = [], gapE = []) => {
    const run = (a, b, gs, f) => { let c = a; for (const [s, e] of [...gs].sort((p, q) => p[0] - q[0])) { if (s > c) f(c, s); c = e; } if (b > c) f(c, b); };
    run(x0, x1, gapN, (a, b) => edge(a, z0, b, z0)); run(x0, x1, gapS, (a, b) => edge(b, z1, a, z1)); run(z0, z1, gapW, (a, b) => edge(x0, b, x0, a)); run(z0, z1, gapE, (a, b) => edge(x1, a, x1, b));
  };
  room(-5.9, 5.9, -wz, wz, [[-0.85, 0.85]], [], [[1.2, 2.8], [-2.8, -1.2]], [[-0.9, 0.9]]); room(6.1, 12.875, -wz, wz, [], [], [[-0.9, 0.9]]); room(-10.875, -6.1, 0.1, wz, [], [], [], [[1.2, 2.8]]); room(-10.875, -6.1, -wz, -0.1, [], [], [], [[-2.8, -1.2]]);
  // encadrements de porte, commandes et voyants
  const frame = (x, z, w, alongX, side) => K.at(x, y0, z, alongX ? (side > 0 ? 0 : P) : side * P / 2, () => { for (const s of [-1, 1]) K.b(M.grey, 0.09, 2.2, 0.03, s * (w / 2 + 0.045), 1.1, 0.11, 0.008); K.b(M.grey, w + 0.18, 0.1, 0.03, 0, 2.15, 0.11, 0.008); K.b(M.dark, 0.09, 0.15, 0.02, w / 2 + 0.2, 1.15, 0.108, 0.006); K.b(M.ledG, 0.05, 0.02, 0.004, w / 2 + 0.2, 1.19, 0.119, 0.001); K.c(M.redP, 0.017, 0.017, 0.012, w / 2 + 0.2, 1.12, 0.12, 14, P / 2); });
  frame(6, 0, 1.7, false, 1); frame(6, 0, 1.7, false, -1); for (const z of [2, -2]) { frame(-6, z, 1.5, false, 1); frame(-6, z, 1.5, false, -1); } frame(0, 4, 1.6, true, -1);
  K.label('LABO', 0.5, 0.125, 5.885, y0 + 2.34, 0, 0, -P / 2); K.label('SORTIE', 0.5, 0.125, 0, y0 + 2.34, 3.87, 0, P); K.label('SORTIE', 0.5, 0.125, 6.115, y0 + 2.34, 0, 0, P / 2);
  const outlets = (x, y, z, n, ry = 0) => K.at(x, y, z, ry, () => { K.b(M.white, n * 0.085 + 0.03, 0.09, 0.02, 0, 0, 0.01, 0.005); for (let i = 0; i < n; i++) { const q = (i - (n - 1) / 2) * 0.085; K.b(M.grey, 0.07, 0.07, 0.004, q, 0, 0.021, 0.003); K.c(M.gap, 0.022, 0.022, 0.003, q, 0, 0.0235, 16, P / 2); } });
  const extinguisher = (x, z, ry) => K.at(x, y0, z, ry, () => { K.l(M.redP, [[0, 0], [0.07, 0], [0.075, 0.02], [0.075, 0.36], [0.05, 0.42], [0.022, 0.44], [0, 0.44]], 0, 0.35, 0.09, 24); K.c(M.brass, 0.018, 0.018, 0.05, 0, 0.81, 0.09, 12); K.b(M.dark, 0.03, 0.02, 0.13, 0, 0.85, 0.11, 0.006, 0.2); K.t(M.rubber, [[0.02, 0.8, 0.09], [0.1, 0.78, 0.1], [0.11, 0.6, 0.1], [0.095, 0.45, 0.1]], 0.009, 16, 8); K.b(M.grey, 0.17, 0.025, 0.02, 0, 0.6, 0.01, 0.004); K.label('EXTINCTEUR', 0.24, 0.06, 0, 1.05, 0.012); });
  extinguisher(5.9, 1.35, -P / 2); extinguisher(6.1, -1.45, P / 2);
  K.at(5.9, y0 + 1.5, 2.1, -P / 2, () => { K.b(M.white, 0.36, 0.42, 0.12, 0, 0, 0.06, 0.02); K.b(M.ledG, 0.13, 0.04, 0.004, 0, 0.05, 0.121, 0.001); K.b(M.ledG, 0.04, 0.13, 0.004, 0, 0.05, 0.121, 0.001); K.label('1ERS SECOURS', 0.28, 0.07, 0, -0.12, 0.1215); });

  // ========== laboratoire ==========
  // paillasse nord (place libre pour les jambes devant le microscope)
  K.at(9.8, y0, -3.2, 0, () => cabinets(5.8, 0.68, 0.875, ['p', ' ', 'd', 'd', 'p', 'p', 'd'], M.counter)); K.ao(6.9, 7.73, -3.9, -3.2, y0 + 0.012); K.ao(8.55, 12.7, -3.9, -3.2, y0 + 0.012); solid(6.8, 12.8, -3.95, -3.1);
  const T = y0 + 0.92;
  for (const [x, n] of [[7.35, 2], [9.35, 4], [10.45, 3]]) outlets(x, T + 0.2, -3.885, n);
  // microscope trinoculaire, tourné vers la chaise de Léa (+z)
  K.at(8.28, T, -3.38, 0, () => {
    K.ao(-0.1, 0.1, -0.2, 0.1, 0, 0.04); K.b(M.white, 0.2, 0.05, 0.3, 0, 0.025, -0.05, 0.02); K.b(M.dark, 0.16, 0.01, 0.14, 0, 0.052, 0.02, 0.004); K.c(M.light, 0.022, 0.022, 0.006, 0, 0.058, 0.01, 20); K.c(M.dark, 0.032, 0.036, 0.02, 0, 0.062, 0.01, 24);
    K.t(M.white, [[0, 0.04, -0.15], [0, 0.16, -0.165], [0, 0.29, -0.14], [0, 0.34, -0.06], [0, 0.345, 0.03]], 0.033, 24, 14); K.b(M.dark, 0.19, 0.014, 0.16, 0, 0.155, 0.01, 0.004); K.b(M.steel, 0.12, 0.008, 0.05, 0.02, 0.166, 0.01, 0.002); K.b(M.glass, 0.075, 0.002, 0.026, 0, 0.171, 0.01, 0); K.b(M.breccia, 0.02, 0.001, 0.016, 0, 0.172, 0.01, 0);
    K.c(M.dark, 0.026, 0.02, 0.035, 0, 0.125, 0.01, 20); K.c(M.dark, 0.04, 0.036, 0.024, 0, 0.3, 0.02, 24, 0.22);
    [[0, 0.2, 0.012, M.chrome, 0.2], [0.03, 0.21, 0.04, M.chrome, 0.35], [-0.03, 0.21, 0.04, M.brass, 0.35], [0, 0.215, 0.058, M.chrome, 0.5]].forEach(([x, , z, m], i) => K.add(new THREE.CylinderGeometry(0.011, 0.007 + i * 0.001, 0.07, 14), m, x, 0.258 - (i ? 0 : 0.012), z, i === 3 ? -0.5 : 0, 0, i === 1 ? 0.45 : i === 2 ? -0.45 : 0));
    K.b(M.white, 0.09, 0.06, 0.12, 0, 0.375, 0.05, 0.02); K.c(M.dark, 0.02, 0.02, 0.09, 0, 0.44, 0.01, 18); K.b(M.dark, 0.05, 0.045, 0.05, 0, 0.5, 0.01, 0.008);
    for (const s of [-1, 1]) K.at(s * 0.031, 0.405, 0.12, 0, () => { K.c(M.white, 0.017, 0.019, 0.07, 0, 0, 0, 18); K.c(M.dark, 0.0165, 0.0165, 0.05, 0, 0.055, 0, 18); K.c(M.rubber, 0.02, 0.0165, 0.018, 0, 0.086, 0, 18); K.c(M.black, 0.011, 0.011, 0.002, 0, 0.096, 0, 14); }, P / 3);
    for (const s of [-1, 1]) { K.c(M.dark, 0.03, 0.03, 0.03, s * 0.055, 0.1, -0.12, 24, 0, P / 2); K.c(M.steel, 0.017, 0.017, 0.022, s * 0.08, 0.1, -0.12, 20, 0, P / 2); }
    K.t(M.rubber, [[0, 0.03, -0.2], [0.1, 0.008, -0.3], [0.5, 0.008, -0.42], [0.85, 0.05, -0.49], [0.93, 0.2, -0.5]], 0.004, 30, 6);
  });
  // tablette, carnet, crayon, coupelles près du microscope
  K.at(8.6, T, -3.33, -0.25, () => { K.b(M.dark, 0.25, 0.01, 0.18, 0, 0.02, 0, 0.004, 0.12); K.p(M.scrNote, 0.232, 0.13, 0, 0.0262, 0, -P / 2 + 0.12); K.ao(-0.12, 0.12, -0.09, 0.09, 0, 0.02); });
  K.at(7.98, T, -3.28, 0.2, () => { K.b(M.blueP, 0.15, 0.012, 0.21, 0, 0.006, 0, 0.003); K.b(M.linen, 0.142, 0.004, 0.2, 0.002, 0.0135, 0, 0.001); K.c(M.yellow, 0.0035, 0.0035, 0.14, 0.02, 0.019, 0.02, 8, P / 2, 0.5); K.ao(-0.075, 0.075, -0.1, 0.1, 0, 0.02); });
  for (let i = 0; i < 3; i++) { K.l(M.glass, [[0, 0], [0.036, 0], [0.038, 0.012], [0.036, 0.013]], 8.02 + i * 0.09, T, -3.62 - (i % 2) * 0.05, 20); K.add(rocks[i], M.basalt, 8.02 + i * 0.09, T + 0.008, -3.62 - (i % 2) * 0.05, 0, i, 0, 0.012); }
  // centrifugeuse
  K.at(7.3, T, -3.55, 0.12, () => { K.ao(-0.2, 0.2, -0.23, 0.23, 0, 0.05); K.b(M.white, 0.42, 0.24, 0.48, 0, 0.135, 0, 0.045); K.l(M.white, [[0.19, 0], [0.19, 0.03], [0.165, 0.065], [0.09, 0.08], [0, 0.082]], 0, 0.25, -0.03, 36); K.c(M.black, 0.075, 0.08, 0.004, 0, 0.333, -0.03, 28); K.add(new THREE.TorusGeometry(0.19, 0.006, 8, 40), M.dark, 0, 0.252, -0.03, P / 2); K.b(M.black, 0.36, 0.085, 0.01, 0, 0.13, 0.238, 0.008, -0.05); K.p(M.scrStat, 0.12, 0.062, -0.09, 0.131, 0.2445, -0.05); for (let i = 0; i < 3; i++) K.c(i ? M.grey : M.ledG, 0.011, 0.011, 0.006, 0.03 + i * 0.045, 0.13, 0.245, 14, P / 2); for (const [x, z] of [[-0.16, -0.18], [0.16, -0.18], [-0.16, 0.18], [0.16, 0.18]]) K.c(M.rubber, 0.018, 0.018, 0.02, x, 0.01, z, 12); });
  // portoir de tubes, béchers, flacons
  K.at(8.98, T, -3.68, 0, () => { K.b(M.blueP, 0.24, 0.012, 0.075, 0, 0.055, 0, 0.003); K.b(M.blueP, 0.24, 0.012, 0.075, 0, 0.012, 0, 0.003); for (const s of [-1, 1]) K.b(M.blueP, 0.008, 0.075, 0.075, s * 0.118, 0.037, 0, 0.002); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const x = -0.09 + i * 0.036, z = s * 0.018; K.c(M.glass, 0.007, 0.006, 0.1, x, 0.06, z, 10); K.c(i % 3 ? M.liqB : M.liqA, 0.0058, 0.005, 0.03 + 0.012 * (i % 3), x, 0.03, z, 8); K.c([M.redP, M.white, M.blueP][i % 3], 0.0082, 0.0082, 0.014, x, 0.114, z, 10); } K.ao(-0.12, 0.12, -0.04, 0.04, 0, 0.03); });
  const beaker = (x, z, r, h, liq) => { K.l(M.glass, [[0, 0.002], [r * 0.94, 0], [r, 0.006], [r, h], [r * 1.05, h + 0.004]], x, T, z, 26); K.c(liq, r * 0.95, r * 0.95, h * 0.45, x, T + h * 0.23, z, 22); K.ao(x - r, x + r, z - r, z + r, T, 0.02); };
  beaker(9.24, -3.72, 0.042, 0.115, M.liqA); beaker(9.35, -3.66, 0.03, 0.08, M.liqB); jar(9.5, T, -3.74, 0.045, 0.17, 'ISOPROPANOL', M.redP, M.liqA); jar(9.62, T, -3.76, 0.04, 0.15, 'EAU', M.blueP);
  // plateaux d'échantillons étiquetés, cube d'échelle, loupe, sachets
  for (const [x, tags] of [[9.25, ['B-112', 'B-113', 'B-114']], [9.98, ['BASALTES', 'BRÈCHES', 'SOLS']]]) K.at(x, T, -3.4, 0, () => {
    K.ao(-0.3, 0.3, -0.14, 0.14, 0, 0.04); K.b(M.steel, 0.6, 0.006, 0.28, 0, 0.006, 0, 0.002); for (const s of [-1, 1]) { K.b(M.steel, 0.6, 0.03, 0.005, 0, 0.018, s * 0.14, 0.002); K.b(M.steel, 0.005, 0.03, 0.28, s * 0.3, 0.018, 0, 0.002); } for (const s of [-1, 1]) K.b(M.white, 0.004, 0.024, 0.27, s * 0.1, 0.018, 0, 0);
    tags.forEach((t, i) => { const c = -0.2 + i * 0.2; K.at(c, 0.012, 0.115, 0, () => K.label(t, 0.1, 0.027, 0, 0.012, 0, -0.7)); if (i === 2 && x > 9.5) { K.add(new THREE.ConeGeometry(0.07, 0.035, 26), M.breccia, c, 0.026, -0.03); } else { rock(0.052 - i * 0.006, c - 0.02, 0.01, -0.045, i + (x > 9.5 ? 3 : 0), i === 1 ? M.breccia : M.basalt); rock(0.026, c + 0.05, 0.01, 0.035, i + 2, i === 1 ? M.breccia : M.basalt); rock(0.018, c - 0.045, 0.01, 0.05, i + 4, i === 1 ? M.breccia : M.basalt); } });
  });
  K.b(M.dark, 0.03, 0.03, 0.03, 9.6, T + 0.016, -3.3, 0.001, 0, 0.4); K.label('B-114', 0.026, 0.01, 9.6, T + 0.018, -3.279);
  // boîte à gants
  K.at(11.65, T, -3.52, 0, () => {
    const w = 1.66, h = 0.8; K.ao(-w / 2, w / 2, -0.32, 0.28, 0, 0.05); K.b(M.white, w, 0.07, 0.62, 0, 0.045, 0, 0.015); K.b(M.white, w, 0.05, 0.42, 0, h, -0.1, 0.015); K.b(M.steel, w - 0.06, h - 0.1, 0.012, 0, h / 2 + 0.03, -0.3, 0.002); for (const s of [-1, 1]) { K.b(M.white, 0.04, h - 0.06, 0.4, s * (w / 2 - 0.02), h / 2 + 0.02, -0.1, 0.012); K.at(s * (w / 2 - 0.03), h / 2 + 0.03, 0.2, 0, () => K.b(M.white, 0.055, h - 0.03, 0.05, 0, 0, 0, 0.012), -0.27); }
    K.at(0, h / 2 + 0.03, 0.2, 0, () => { K.b(M.glass, w - 0.08, h - 0.08, 0.012, 0, 0, 0, 0); for (const x of [-0.52, -0.18, 0.2, 0.54]) { K.add(new THREE.TorusGeometry(0.1, 0.016, 12, 36), M.black, x, -0.09, 0.012); K.add(new THREE.TorusGeometry(0.118, 0.006, 8, 36), M.chrome, x, -0.09, 0.008); for (let i = 0; i < 6; i++) K.c(M.chrome, 0.005, 0.005, 0.008, x + Math.cos(i * 1.047) * 0.118, -0.09 + Math.sin(i * 1.047) * 0.118, 0.013, 8, P / 2); } }, -0.27);
    for (const [x, q] of [[-0.52, 0.06], [-0.18, -0.05], [0.2, 0.05], [0.54, -0.06]]) { K.t(M.rubber, [[x, 0.33, 0.22], [x + q * 0.3, 0.3, 0.14], [x + q, 0.21, 0.05], [x + q * 1.3, 0.14, -0.02]], 0.05, 16, 12); K.s(M.rubber, 0.05, x + q * 1.4, 0.125, -0.05, [0.9, 0.55, 1.2], 12); for (let f = 0; f < 4; f++) K.add(new THREE.CapsuleGeometry(0.0105, 0.05, 3, 8), M.rubber, x + q * 1.4 - 0.03 + f * 0.02, 0.105, -0.12, P / 2 - 0.25); }
    K.b(M.steel, 0.9, 0.012, 0.22, 0, 0.09, -0.17, 0.004); for (let i = 0; i < 6; i++) rock(0.03 + 0.012 * (i % 3), -0.36 + i * 0.14, 0.094, -0.18 + (i % 2) * 0.05, i); K.b(M.light, w - 0.3, 0.012, 0.05, 0, h - 0.03, -0.12, 0.003);
    K.c(M.steel, 0.15, 0.15, 0.13, -w / 2 - 0.05, 0.36, -0.08, 32, 0, P / 2); K.c(M.white, 0.165, 0.165, 0.025, -w / 2 - 0.12, 0.36, -0.08, 32, 0, P / 2); K.b(M.dark, 0.02, 0.05, 0.22, -w / 2 - 0.145, 0.36, -0.08, 0.008, 0.6);
    for (const [x, m] of [[0.5, M.ledG], [0.62, M.ledG]]) { K.c(M.white, 0.045, 0.045, 0.03, x, h + 0.06, 0.02, 26, P / 2); K.c(M.chrome, 0.048, 0.048, 0.02, x, h + 0.06, 0.012, 26, P / 2); K.b(M.redP, 0.003, 0.03, 0.002, x + 0.006, h + 0.068, 0.037, 0, 0, 0, -0.5); void m; }
    K.t(M.pvc, [[-0.4, h, -0.2], [-0.4, h + 0.2, -0.22], [-0.42, h + 0.45, -0.3]], 0.016, 16, 10); K.t(M.orange, [[-0.3, h, -0.2], [-0.3, h + 0.15, -0.25], [-0.32, h + 0.45, -0.3]], 0.009, 16, 8);
  });
  // écrans muraux
  K.at(7.95, y0 + 1.86, -3.8, 0, () => { K.b(M.grey, 0.3, 0.3, 0.06, 0, 0, -0.05, 0.01); }); monitor(M.scrSpec, 1.4, 7.95, y0 + 1.86, -3.75, 0, false); K.b(M.grey, 0.26, 0.26, 0.06, 9.75, y0 + 1.86, -3.85, 0.01); monitor(M.scrMap, 1.4, 9.75, y0 + 1.86, -3.75, 0, false);
  for (const x of [7.95, 9.75]) K.t(M.rubber, [[x, y0 + 1.5, -3.8], [x + 0.03, y0 + 1.35, -3.87], [x + 0.02, y0 + 1.14, -3.875]], 0.006, 12, 6);
  stool(8.3, -2.75, true); stool(10.35, -2.7); stool(9.2, 2.65);
  // paillasse sud : imprimante 3D, postes de travail
  K.at(9.65, y0, 3.2, P, () => cabinets(4.7, 0.68, 0.875, ['d', 'p', ' ', 'd', 'p', 'p'], M.counter)); K.ao(7.3, 12, 3.2, 3.9, y0 + 0.012); solid(7.2, 12.1, 3.1, 3.95);
  K.at(8.0, T, 3.55, P, () => { // imprimante 3D
    K.ao(-0.27, 0.27, -0.25, 0.25, 0, 0.05); K.b(M.dark, 0.54, 0.07, 0.5, 0, 0.045, 0, 0.012); K.b(M.dark, 0.54, 0.03, 0.5, 0, 0.6, 0, 0.01); for (const x of [-1, 1]) for (const z of [-1, 1]) K.b(M.steel, 0.028, 0.54, 0.028, x * 0.25, 0.33, z * 0.23, 0.003); K.b(M.glass, 0.47, 0.5, 0.004, 0, 0.335, 0.235, 0); K.b(M.glass, 0.004, 0.5, 0.43, 0.255, 0.335, 0, 0); K.b(M.glass, 0.004, 0.5, 0.43, -0.255, 0.335, 0, 0);
    K.b(M.steel, 0.32, 0.01, 0.32, 0, 0.14, 0, 0.003); K.b(M.black, 0.3, 0.004, 0.3, 0, 0.147, 0, 0.001); for (const z of [-0.012, 0.012]) K.c(M.chrome, 0.005, 0.005, 0.48, 0, 0.36, z, 10, 0, P / 2); K.b(M.orange, 0.07, 0.08, 0.07, 0.04, 0.35, 0, 0.01); K.c(M.brass, 0.002, 0.006, 0.02, 0.04, 0.3, 0, 10); K.l(M.orange, [[0.06, 0], [0.065, 0.01], [0.04, 0.05], [0.055, 0.11], [0.05, 0.13], [0.035, 0.05], [0.055, 0.008]], 0.02, 0.15, 0, 28);
    K.t(M.white, [[0.04, 0.4, 0], [0.1, 0.55, -0.1], [0.05, 0.7, -0.15]], 0.003, 14, 6); K.add(new THREE.TorusGeometry(0.07, 0.022, 10, 30), M.orange, 0.02, 0.72, -0.12, 0, P / 2); for (const s of [-1, 1]) K.c(M.dark, 0.1, 0.1, 0.004, 0.02 + s * 0.028, 0.72, -0.12, 30, 0, P / 2); K.p(M.scrStat, 0.1, 0.05, 0.17, 0.048, 0.2512); K.b(M.light, 0.4, 0.006, 0.02, 0, 0.582, 0.15, 0.001);
  });
  monitor(M.scrStat, 0.62, 10.0, T, 3.66, P + 0.22); monitor(M.scrMap, 0.62, 10.68, T, 3.66, P - 0.22); keyboard(10.3, T, 3.36, P); monitor(M.scrNote, 0.55, 11.6, T, 3.64, P - 0.1); keyboard(11.55, T, 3.36, P); mug(9.45, T, 3.35, M.blueP);
  K.at(9.0, T, 3.68, P, () => { K.b(M.redP, 0.42, 0.13, 0.2, 0, 0.07, 0, 0.012); K.b(M.dark, 0.43, 0.05, 0.21, 0, 0.16, 0, 0.012); K.b(M.dark, 0.2, 0.02, 0.03, 0, 0.215, 0, 0.008); for (const s of [-1, 1]) { K.b(M.dark, 0.02, 0.05, 0.03, s * 0.1, 0.195, 0, 0.005); K.b(M.chrome, 0.03, 0.05, 0.008, s * 0.13, 0.135, 0.104, 0.002); } K.label('OUTILS', 0.16, 0.04, 0, 0.07, 0.1015); K.ao(-0.21, 0.21, -0.1, 0.1, 0, 0.04); });
  // tableau d'outils au mur sud, entre la fenêtre et le mur
  K.at(11.45, y0 + 1.72, 3.885, P, () => { K.b(M.grey, 1.3, 0.6, 0.015, 0, 0, 0.008, 0.003); for (let i = 0; i < 6; i++) { const x = -0.5 + i * 0.12; K.c(M.chrome, 0.006, 0.006, 0.18, x, -0.03, 0.03, 8); K.c(i % 2 ? M.redP : M.yellow, 0.014, 0.012, 0.1, x, 0.1, 0.03, 12); } for (let i = 0; i < 4; i++) { const x = 0.24 + i * 0.1, q = 0.24 - i * 0.035; K.b(M.steel, 0.018, q, 0.006, x, 0.02, 0.025, 0.002); for (const s of [-1, 1]) K.add(new THREE.TorusGeometry(0.018, 0.006, 6, 16, 5), M.steel, x, 0.02 + s * (q / 2 + 0.012), 0.025, 0, 0, s > 0 ? 2.2 : -0.95); } });
  // étagères à l'est : bacs, bocaux et caisses étiquetés
  K.at(12.6, y0, 0, -P / 2, () => {
    K.ao(-2, 2, -0.25, 0.25, 0.012, 0.1); for (const x of [-1.98, -0.66, 0.66, 1.98]) for (const z of [-0.22, 0.22]) { K.b(M.steel, 0.035, 2.12, 0.035, x, 1.06, z, 0.003); } for (const y of [0.18, 0.66, 1.14, 1.62, 2.1]) { K.b(M.grey, 3.98, 0.025, 0.47, 0, y, 0, 0.004); K.b(M.steel, 3.98, 0.045, 0.012, 0, y - 0.008, 0.238, 0.002); }
    const L = ['BASALTES', 'BRÈCHES', 'SOLS', 'VERRES', 'GANTS', 'FILTRES', 'CÂBLES', 'PIÈCES', 'STÉRILE', 'CARGO 04', 'CARGO 11', 'OUTILS'], cols = [M.blueP, M.grey, M.white, M.orange]; let q = 0;
    [0.193, 0.673, 1.153, 1.633].forEach((y, r) => { for (let b = 0; b < 3; b++) { const c = -1.32 + b * 1.32; if ((r + b) % 3 === 1) { for (let i = 0; i < 5; i++) { const x = c - 0.48 + i * 0.24, h = 0.2 + 0.05 * (i % 3); K.l(M.steel, [[0, 0], [0.085, 0], [0.09, 0.012], [0.09, h - 0.02], [0.084, h], [0, h]], x, y, 0.06, 28); K.c(M.dark, 0.093, 0.093, 0.022, x, y + h + 0.01, 0.06, 28); K.label(['B-112', 'S-041', 'F-03', 'B-113', 'B-114'][i], 0.09, 0.03, x, y + h * 0.5, 0.152); } } else for (let i = 0; i < 2; i++) { const x = c - 0.3 + i * 0.6, h = 0.27 + 0.04 * ((q * 7) % 3), m = cols[q % 4]; K.b(m, 0.52, h, 0.38, x, y + h / 2, 0, 0.022); K.b(M.dark, 0.54, 0.035, 0.4, x, y + h + 0.012, 0, 0.01); for (const s of [-1, 1]) K.b(M.dark, 0.05, 0.05, 0.012, x + s * 0.17, y + h - 0.02, 0.198, 0.004); K.label(L[q % L.length], 0.2, 0.05, x, y + h * 0.45, 0.192); q++; } } });
  }); solid(12.3, 12.9, -2.05, 2.05);
  // îlot : tiroirs des deux côtés, carottes de forage dans leurs gouttières, lampe-loupe
  for (const s of [0, P]) K.at(9.6, y0, s ? -0.45 : 0.45, s, () => { for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { K.b(M.ivory, 0.488, 0.246, 0.02, -0.75 + i * 0.5, 0.226 + j * 0.252, 0, 0.004); bar(-0.75 + i * 0.5, 0.31 + j * 0.252, 0.01, 0.22); } });
  K.b(M.gap, 1.99, 0.77, 0.89, 9.6, y0 + 0.485, 0, 0); K.b(M.rubber, 1.94, 0.1, 0.82, 9.6, y0 + 0.05, 0, 0); for (const s of [-1, 1]) K.b(M.ivory, 0.02, 0.78, 0.92, 9.6 + s * 1.0, y0 + 0.49, 0, 0.004); K.b(M.stone, 2.12, 0.045, 1.02, 9.6, y0 + 0.897, 0, 0.014); K.ao(8.6, 10.6, -0.45, 0.45, y0 + 0.012, 0.16); solid(8.5, 10.7, -0.55, 0.55);
  for (let i = 0; i < 4; i++) K.at(9.5, T, -0.3 + i * 0.17, 0, () => { K.ao(-0.6, 0.6, -0.05, 0.05, 0, 0.03); K.add(new THREE.CylinderGeometry(0.046, 0.046, 1.2, 20, 1, true, -P / 2, P), M.pvc, 0, 0.048, 0, P / 2, 0, P / 2); K.add(new THREE.CylinderGeometry(0.044, 0.044, 1.198, 20, 1, true, -P / 2, P), M.white, 0, 0.048, 0, P / 2, 0, P / 2, [-1, 1, 1]); let x = -0.57; const r = rng(i + 40); while (x < 0.55) { const q = 0.06 + r() * 0.22, e = Math.min(q, 0.57 - x); K.c(r() > 0.5 ? M.breccia : M.basalt, 0.036, 0.036, e - 0.006, x + e / 2, 0.046, 0, 22, 0, P / 2); x += e; } for (const s of [-1, 1]) K.c(M.redP, 0.047, 0.047, 0.014, s * 0.6, 0.048, 0, 20, 0, P / 2); K.label('F-03', 0.07, 0.02, -0.5, 0.03, 0.047); });
  K.b(M.yellow, 1.2, 0.004, 0.03, 9.5, T + 0.002, 0.33, 0); for (let i = 0; i <= 24; i++) K.b(M.black, 0.002, 0.001, i % 2 ? 0.01 : 0.018, 8.9 + i * 0.05, T + 0.0045, 0.324, 0);
  K.at(10.42, T, -0.3, 0, () => { K.c(M.dark, 0.075, 0.08, 0.02, 0, 0.01, 0, 30); K.ao(-0.08, 0.08, -0.08, 0.08, 0, 0.03); K.t(M.white, [[0, 0.02, 0], [0.01, 0.2, 0], [0.06, 0.38, 0.02]], 0.009, 16, 10); K.s(M.dark, 0.016, 0.06, 0.38, 0.02); K.t(M.white, [[0.06, 0.38, 0.02], [-0.12, 0.45, 0.08], [-0.33, 0.4, 0.14]], 0.008, 16, 10); K.at(-0.38, 0.37, 0.16, 0, () => { K.add(new THREE.TorusGeometry(0.075, 0.014, 10, 32), M.white, 0, 0, 0, P / 2); K.c(M.glass, 0.066, 0.066, 0.008, 0, 0, 0, 28); K.add(new THREE.TorusGeometry(0.066, 0.004, 6, 32), M.light, 0, -0.012, 0, P / 2); }, 0.25, 0.15); });
  rock(0.09, 10.38, T, 0.12, 5, M.breccia); K.ao(10.3, 10.46, 0.05, 0.19, T, 0.04); K.label('B-113', 0.08, 0.025, 10.38, T + 0.014, 0.225, -0.7); K.at(10.22, T, 0.3, 0.7, () => { K.c(M.wood, 0.011, 0.013, 0.2, 0, 0.018, 0, 12, 0, P / 2); K.b(M.steel, 0.022, 0.022, 0.12, 0.11, 0.018, 0, 0.004); });
  // bouteilles de gaz sanglées, coin nord-ouest
  [[6.32, 'ARGON', M.blueP], [6.58, 'AZOTE', M.grey]].forEach(([x, t, m]) => { K.l(m, [[0, 0], [0.105, 0], [0.11, 0.02], [0.11, 1.12], [0.09, 1.22], [0.035, 1.28], [0.03, 1.33], [0, 1.33]], x, y0, -3.72, 28); K.c(M.brass, 0.018, 0.022, 0.07, x, y0 + 1.36, -3.72, 14); K.c(M.chrome, 0.04, 0.04, 0.012, x, y0 + 1.41, -3.72, 18); K.c(M.white, 0.028, 0.028, 0.02, x + 0.05, y0 + 1.36, -3.68, 20, P / 2); K.label(t, 0.14, 0.04, x, y0 + 0.85, -3.608); K.t(M.steel, [[x, y0 + 1.36, -3.75], [x, y0 + 1.7, -3.83], [x + 0.1, y0 + 2.45, -3.84]], 0.006, 18, 6); K.ao(x - 0.1, x + 0.1, -3.83, -3.61, y0 + 0.012, 0.06); });
  for (const y of [0.45, 1.0]) K.b(M.dark, 0.52, 0.03, 0.008, 6.45, y0 + y, -3.602, 0.002); solid(6.15, 6.75, -3.9, -3.58);

  // ========== pièce de vie ==========
  K.at(-3.6, y0, -3.3, 0, () => { cabinets(4.0, 0.6, 0.875, ['p', 'd', 'p', 'p', 'd', 'p', 'p'], M.stone); K.at(0, 1.55, -0.24, 0, () => { K.b(M.ivory, 4, 0.72, 0.33, 0, 0.36, -0.18, 0.006); for (let i = 0; i < 7; i++) { K.b(M.ivory, 4 / 7 - 0.006, 0.714, 0.02, -2 + (i + 0.5) * 4 / 7, 0.36, -0.004, 0.004); K.b(M.chrome, 0.16, 0.006, 0.016, -2 + (i + 0.5) * 4 / 7, 0.008, 0.012, 0.002); } K.b(M.light, 3.6, 0.008, 0.025, 0, -0.004, -0.1, 0.002); });
    K.b(M.steel, 0.62, 0.006, 0.42, -0.35, 0.922, -0.29, 0.002); K.b(M.gap, 0.54, 0.004, 0.34, -0.35, 0.9245, -0.28, 0.001); K.b(M.steel, 0.5, 0.003, 0.3, -0.35, 0.926, -0.28, 0.001); K.t(M.chrome, [[-0.35, 0.92, -0.53], [-0.35, 1.15, -0.53], [-0.35, 1.22, -0.44], [-0.35, 1.16, -0.35], [-0.35, 1.12, -0.35]], 0.011, 24, 12); K.b(M.chrome, 0.08, 0.012, 0.014, -0.28, 0.96, -0.53, 0.004);
    K.b(M.black, 0.62, 0.008, 0.48, 1.1, 0.924, -0.29, 0.003); for (const [x, z, r] of [[-0.15, 0.1, 0.09], [0.15, 0.1, 0.07], [-0.15, -0.12, 0.07], [0.15, -0.12, 0.09]]) K.add(new THREE.TorusGeometry(r, 0.0015, 4, 40), M.grey, 1.1 + x, 0.929, -0.29 + z, P / 2); K.l(M.steel, [[0, 0], [0.09, 0], [0.095, 0.01], [0.095, 0.12], [0.098, 0.122]], 0.95, 0.93, -0.4, 30); K.b(M.dark, 0.16, 0.014, 0.022, 0.78, 1.03, -0.4, 0.005);
    ['CAFÉ', 'THÉ', 'RIZ', 'FARINE'].forEach((t, i) => jar(-1.75 + i * 0.15, 0.92, -0.45, 0.055, 0.15 + 0.03 * (i % 2), t, M.wood, [M.soil, M.leaf2, M.linen, M.white][i]));
    K.at(-0.98, 0.92, -0.36, 0, () => { K.b(M.dark, 0.24, 0.34, 0.14, 0, 0.17, -0.1, 0.015); K.b(M.dark, 0.24, 0.09, 0.3, 0, 0.3, 0, 0.018); K.b(M.steel, 0.22, 0.03, 0.26, 0, 0.018, 0, 0.006); K.c(M.chrome, 0.022, 0.018, 0.03, 0, 0.245, 0.06, 18); K.b(M.dark, 0.022, 0.018, 0.13, 0, 0.245, 0.14, 0.006); K.s(M.ledB, 0.005, 0.08, 0.31, 0.151, 1, 8); K.ao(-0.12, 0.12, -0.17, 0.13, 0, 0.04); }); mug(-0.98, 0.955, -0.3, M.redP); mug(-0.76, 0.92, -0.25, M.white); for (const x of [-1.4, 0.25, 1.7]) outlets(x, 1.18, -0.585, 2);
  }); K.ao(-5.6, -1.6, -3.9, -3.3, y0 + 0.012, 0.14); solid(-5.7, -0.65, -3.95, -3.2);
  K.at(-1.07, y0, -3.24, 0, () => { K.b(M.steel, 0.76, 1.95, 0.64, 0, 0.985, -0.33, 0.012); for (const [y, h] of [[0.42, 0.76], [1.385, 1.14]]) { K.b(M.steel, 0.75, h, 0.05, 0, y, 0.005, 0.014); K.b(M.chrome, 0.018, h * 0.55, 0.018, -0.32, y, 0.06, 0.006); } K.b(M.black, 0.14, 0.2, 0.004, 0.16, 1.45, 0.0312, 0.004); K.b(M.ledB, 0.05, 0.016, 0.002, 0.16, 1.5, 0.034, 0); K.b(M.yellow, 0.09, 0.09, 0.002, -0.12, 1.55, 0.031, 0, 0, 0, 0.08); K.b(M.linen, 0.12, 0.16, 0.002, 0.02, 1.2, 0.031, 0, 0, 0, -0.05); K.ao(-0.38, 0.38, -0.65, 0.03, 0.012, 0.12); });
  // table, chaises coques, couverts
  K.b(M.wood, 1.84, 0.035, 0.94, -3.3, y0 + 0.745, 0.6, 0.016); K.b(M.dark, 1.5, 0.04, 0.06, -3.3, y0 + 0.71, 0.6, 0.004); for (const s of [-1, 1]) K.at(-3.3 + s * 0.7, y0, 0.6, 0, () => { K.b(M.dark, 0.05, 0.7, 0.05, 0, 0.36, 0, 0.006); K.b(M.dark, 0.06, 0.03, 0.72, 0, 0.02, 0, 0.01); K.b(M.dark, 0.05, 0.03, 0.7, 0, 0.71, 0, 0.008); }); K.ao(-4.1, -2.5, 0.2, 1.0, y0 + 0.012, 0.35);
  const chair = (x, z, ry, mat = M.blue) => K.at(x, y0, z, ry, () => { K.b(mat, 0.44, 0.06, 0.43, 0, 0.46, 0, 0.028); K.at(0, 0.7, -0.215, 0, () => K.b(mat, 0.42, 0.42, 0.045, 0, 0.03, 0, 0.021), -0.14); K.t(M.steel, [[-0.17, 0.44, -0.12], [-0.17, 0.52, -0.2], [-0.17, 0.72, -0.245]], 0.01, 8, 8); K.t(M.steel, [[0.17, 0.44, -0.12], [0.17, 0.52, -0.2], [0.17, 0.72, -0.245]], 0.01, 8, 8); for (const a of [-1, 1]) for (const b of [-1, 1]) { K.t(M.steel, [[a * 0.16, 0.43, b * 0.15], [a * 0.21, 0.01, b * 0.21]], 0.011, 2, 8); K.c(M.rubber, 0.015, 0.015, 0.012, a * 0.21, 0.012, b * 0.21, 10); } K.ao(-0.2, 0.2, -0.2, 0.2, 0.012, 0.12); });
  chair(-3.8, -0.15, 0); chair(-2.8, -0.15, 0.15); chair(-3.8, 1.35, P); chair(-2.8, 1.35, P - 0.1); solid(-3.3 - 0.9, -2.4, 0.15, 1.05); solid(-4.1, -2.5, -0.4, 1.6);
  const Y = y0 + 0.763; for (const [x, z] of [[-3.8, 0.35], [-2.8, 0.85]]) { K.l(M.white, [[0, 0.004], [0.075, 0.003], [0.13, 0.016], [0.128, 0.019], [0.075, 0.007], [0, 0.007]], x, Y, z, 36); K.ao(x - 0.1, x + 0.1, z - 0.1, z + 0.1, Y, 0.03); K.b(M.chrome, 0.015, 0.003, 0.17, x + 0.17, Y + 0.004, z, 0.001); K.b(M.chrome, 0.015, 0.003, 0.17, x - 0.17, Y + 0.004, z, 0.001); K.l(M.glass, [[0, 0.002], [0.03, 0], [0.034, 0.1]], x + 0.16, Y, z - 0.17, 20); }
  K.l(M.glass, [[0, 0.003], [0.055, 0], [0.065, 0.03], [0.055, 0.14], [0.035, 0.18], [0.045, 0.22]], -3.3, Y, 0.55, 28); K.l(M.liqA, [[0, 0.004], [0.052, 0.004], [0.061, 0.03], [0.055, 0.11], [0, 0.11]], -3.3, Y, 0.55, 24); K.l(M.wood, [[0, 0], [0.07, 0], [0.13, 0.055], [0.125, 0.057], [0.065, 0.012], [0, 0.01]], -3.3, Y, 0.85, 32); for (let i = 0; i < 5; i++) K.s([M.redP, M.orange, M.yellow, M.redP, M.leaf][i], 0.034, -3.3 + Math.cos(i * 1.26) * 0.05, Y + 0.045 + (i === 4 ? 0.03 : 0), 0.85 + Math.sin(i * 1.26) * 0.05, [1, 0.92, 1], 14);
  // salon
  K.at(3.5, y0, 1.75, P, () => { K.ao(-1.33, 1.33, -0.42, 0.45, 0.012, 0.18); K.b(M.sofa, 2.6, 0.26, 0.84, 0, 0.2, 0, 0.05); for (const s of [-1, 0, 1]) { K.b(M.sofa, 0.735, 0.17, 0.66, s * 0.74, 0.4, 0.09, 0.055); K.at(s * 0.74, 0.66, -0.27, 0, () => K.b(M.sofa, 0.73, 0.42, 0.18, 0, 0, 0, 0.075), -0.16); } for (const s of [-1, 1]) K.b(M.sofa, 0.2, 0.52, 0.86, s * 1.24, 0.33, 0, 0.07); K.b(M.sofa, 2.6, 0.66, 0.14, 0, 0.42, -0.38, 0.05); K.at(0.85, 0.63, -0.05, 0.3, () => K.b(M.redCloth, 0.42, 0.4, 0.13, 0, 0, 0, 0.062), -0.35); K.at(-0.9, 0.63, -0.05, -0.25, () => K.b(M.linen, 0.42, 0.4, 0.13, 0, 0, 0, 0.062), -0.35); for (const a of [-1, 1]) for (const b of [-1, 1]) K.c(M.dark, 0.02, 0.016, 0.08, a * 1.15, 0.04, b * 0.34, 12); }); solid(2.1, 4.9, 1.25, 2.2);
  K.b(M.wood, 1.2, 0.03, 0.66, 3.5, y0 + 0.4, 0.45, 0.014); K.b(M.wood, 1.0, 0.02, 0.5, 3.5, y0 + 0.17, 0.45, 0.009); for (const a of [-1, 1]) for (const b of [-1, 1]) K.c(M.dark, 0.014, 0.011, 0.39, 3.5 + a * 0.53, y0 + 0.195, 0.45 + b * 0.27, 12); K.ao(2.95, 4.05, 0.15, 0.75, y0 + 0.012, 0.15); solid(2.9, 4.1, 0.1, 0.8);
  K.at(3.25, y0 + 0.416, 0.4, 0.3, () => { K.b(M.blueP, 0.2, 0.018, 0.27, 0, 0.009, 0, 0.003); K.b(M.linen, 0.192, 0.013, 0.262, 0.002, 0.0095, 0, 0); K.b(M.redP, 0.19, 0.016, 0.25, 0.01, 0.027, 0.005, 0.003, 0, 0.2); }); mug(3.8, y0 + 0.416, 0.5, M.green);
  K.b(M.black, 1.86, 1.06, 0.045, 3.5, y0 + 1.6, -3.84, 0.008); K.p(M.scrEarth, 1.82, 1.02, 3.5, y0 + 1.603, -3.8165); K.b(M.ivory, 2.2, 0.34, 0.36, 3.5, y0 + 0.36, -3.7, 0.01); for (const s of [-1, 0, 1]) K.b(M.ivory, 0.72, 0.31, 0.02, 3.5 + s * 0.73, y0 + 0.36, -3.514, 0.004); K.b(M.dark, 1.1, 0.07, 0.09, 3.5, y0 + 0.565, -3.62, 0.03); K.ao(2.4, 4.6, -3.88, -3.52, y0 + 0.012, 0.12); solid(2.35, 4.65, -3.95, -3.45);
  // tapis
  K.b(M.green, 2.6, 0.012, 1.5, 3.5, y0 + 0.017, 0.35, 0.005);
  // serre hydroponique : salades et herbes sous lampes roses
  K.at(5.62, y0, -2.4, -P / 2, () => {
    K.ao(-1.28, 1.28, -0.25, 0.25, 0.012, 0.12); for (const x of [-1.27, 0, 1.27]) for (const z of [-0.23, 0.23]) K.b(M.steel, 0.03, 2.08, 0.03, x, 1.04, z, 0.003); K.label('SERRE', 0.36, 0.09, 0, 2.13, 0.25); K.b(M.steel, 2.57, 0.03, 0.49, 0, 2.065, 0, 0.004);
    const leaf = new THREE.PlaneGeometry(1, 1, 3, 5), lp = leaf.attributes.position; for (let i = 0; i < lp.count; i++) { const x = lp.getX(i), y = lp.getY(i) + 0.5; lp.setXYZ(i, x * Math.sin(Math.min(1, y * 1.05 + 0.12) * 2.75) * 0.75, y - 0.25 * y * y, 0.42 * y * y + 0.3 * x * x + 0.04 * Math.sin(x * 14 + y * 9)); } leaf.computeVertexNormals();
    for (const [r, y] of [0.12, 0.6, 1.08, 1.56].entries()) { K.b(M.white, 2.5, 0.09, 0.42, 0, y + 0.045, 0, 0.012); K.b(M.dark, 2.46, 0.03, 0.44, 0, y + 0.462, 0, 0.004); for (const z of [-0.1, 0.1]) K.b(M.pink, 2.4, 0.008, 0.03, 0, y + 0.443, z, 0.002); for (let i = 0; i < 10; i++) for (const z of [-0.1, 0.1]) { const x = -1.12 + i * 0.249, s = 0.12 + 0.05 * Rn(), n = r === 3 ? 11 : 9, m = (r + (i >> 2)) % 3 === 2 ? M.leaf2 : M.leaf; K.c(M.rubber, 0.03, 0.026, 0.02, x, y + 0.095, z, 12); for (let k = 0; k < n; k++) K.add(leaf, m, x, y + 0.095, z, 0.15 + (k % 3) * 0.28, k * 2.4 + i, 0, [s * 0.75, s * (0.75 + 0.3 * (k % 2)), s]); } K.t(M.pvc, [[-1.25, y + 0.05, -0.22], [-1.32, y - 0.05, -0.2], [-1.32, Math.max(0.05, y - 0.35), -0.2]], 0.012, 10, 8); }
  }); solid(5.3, 5.95, -3.75, -1.05);
  // vélo d'exercice
  K.at(4.9, y0, 3.05, 0, () => { K.ao(-0.5, 0.5, -0.12, 0.12, 0.012, 0.12); for (const x of [-0.45, 0.45]) { K.b(M.dark, 0.07, 0.05, 0.46, x, 0.035, 0, 0.018); for (const s of [-1, 1]) K.c(M.rubber, 0.03, 0.03, 0.05, x, 0.03, s * 0.24, 14, P / 2); } K.t(M.white, [[-0.45, 0.06, 0], [0, 0.17, 0], [0.45, 0.06, 0]], 0.028, 20, 12); K.t(M.white, [[-0.02, 0.18, 0], [-0.16, 0.75, 0]], 0.026, 4, 12); K.t(M.chrome, [[-0.155, 0.72, 0], [-0.2, 0.92, 0]], 0.017, 4, 12); K.b(M.dark, 0.27, 0.055, 0.19, -0.2, 0.95, 0, 0.026, 0, 0, 0.04); K.t(M.white, [[0.15, 0.15, 0], [0.34, 1.05, 0]], 0.028, 4, 12); K.c(M.steel, 0.22, 0.22, 0.035, 0.27, 0.34, 0, 44, P / 2); K.add(new THREE.TorusGeometry(0.22, 0.016, 10, 48), M.dark, 0.27, 0.34, 0); K.c(M.redP, 0.07, 0.07, 0.045, 0.27, 0.34, 0, 24, P / 2); K.c(M.dark, 0.09, 0.09, 0.05, 0, 0.32, 0, 28, P / 2); for (const s of [-1, 1]) { K.b(M.chrome, 0.018, 0.17, 0.014, s * 0.05, 0.32 - s * 0.07, s * 0.065, 0.004, 0, 0, s * 0.65); K.b(M.dark, 0.09, 0.022, 0.07, s * 0.105, 0.32 - s * 0.14, s * 0.11, 0.006); } K.t(M.dark, [[0.22, 1.1, -0.22], [0.34, 1.08, -0.18], [0.36, 1.06, 0], [0.34, 1.08, 0.18], [0.22, 1.1, 0.22]], 0.016, 24, 10); K.at(0.36, 1.16, 0, -P / 2, () => { K.b(M.black, 0.24, 0.15, 0.02, 0, 0, 0, 0.008); K.p(M.scrStat, 0.22, 0.125, 0, 0, 0.0105); }, -0.4); }); solid(4.35, 5.45, 2.8, 3.3);

  // ========== chambres ==========
  for (const s of [1, -1]) {
    const mat = s > 0 ? M.blue : M.redCloth, zb = s * 3.38, zp = s * 0.1;
    K.at(-9.87, y0, zb, 0, () => { K.ao(-1.02, 1.02, -0.48, 0.48, 0.012, 0.14); K.b(M.ivory, 2.06, 0.26, 0.96, 0, 0.17, 0, 0.012); for (const x of [-0.5, 0.5]) { K.b(M.ivory, 0.96, 0.2, 0.02, x, 0.17, -s * 0.485, 0.004); K.b(M.chrome, 0.2, 0.012, 0.014, x, 0.22, -s * 0.5, 0.004); } K.b(M.linen, 2.0, 0.19, 0.92, 0, 0.39, 0, 0.06); K.b(mat, 1.42, 0.09, 0.98, 0.31, 0.46, 0, 0.042); K.b(M.linen, 0.16, 0.095, 0.985, -0.36, 0.462, 0, 0.042); K.b(M.linen, 0.38, 0.13, 0.62, -0.76, 0.52, 0, 0.062, 0, 0.05, 0.1); K.b(M.ivory, 0.04, 0.75, 0.96, -1.01, 0.42, 0, 0.012); K.b(M.light, 0.012, 0.03, 0.3, -0.985, 0.74, 0, 0.004); }); solid(-10.95, -8.8, Math.min(s * 2.87, s * 3.85), Math.max(s * 2.87, s * 3.85));
    K.at(-8.9, y0, zp, s > 0 ? 0 : P, () => { K.b(M.wood, 1.42, 0.03, 0.62, 0, 0.745, 0.33, 0.012); for (const x of [-0.66, 0.66]) { K.b(M.dark, 0.03, 0.73, 0.5, x, 0.365, 0.33, 0.004); } K.ao(-0.7, 0.7, 0.02, 0.62, 0.012, 0.12); K.at(-0.05, 0.761, 0.3, 0, () => { K.b(M.grey, 0.34, 0.014, 0.23, 0, 0.007, 0, 0.005); K.p(M.keys, 0.29, 0.1, 0, 0.0145, -0.03, -P / 2); K.at(0, 0.01, -0.115, 0, () => { K.b(M.grey, 0.34, 0.22, 0.008, 0, 0.11, 0, 0.003); K.p(M.scrNote, 0.32, 0.19, 0, 0.112, 0.0045); }, -0.25); K.ao(-0.17, 0.17, -0.12, 0.12, 0, 0.03); }); K.t(M.white, [[0.55, 0.76, 0.12], [0.55, 1.05, 0.1], [0.42, 1.18, 0.2]], 0.008, 16, 8); K.c(M.white, 0.075, 0.075, 0.02, 0.55, 0.768, 0.12, 26); K.add(new THREE.ConeGeometry(0.07, 0.09, 26, 1, true), M.white, 0.39, 1.17, 0.23, 0.4); K.s(M.light, 0.024, 0.39, 1.15, 0.23, 1, 12); mug(-0.5, 0.761, 0.35, mat === M.blue ? M.redP : M.blueP); K.b(M.wood, 1.2, 0.025, 0.2, 0, 1.55, 0.11, 0.006); for (let i = 0; i < 13; i++) K.b([M.redP, M.blueP, M.linen, M.green, M.yellow, M.dark][(i * 5 + (s > 0 ? 0 : 2)) % 6], 0.026 + 0.012 * (i % 3), 0.17 + 0.035 * ((i * 3) % 4), 0.14, -0.52 + i * 0.045, 1.65 + 0.017 * ((i * 3) % 4), 0.11, 0.003); K.s(M.basalt, 0.05, 0.4, 1.61, 0.11, [1, 0.85, 1], 14); });
    solid(-9.65, -8.15, Math.min(zp, s * 0.75), Math.max(zp, s * 0.75)); chair(-8.95, s * 1.05, s > 0 ? P : 0, mat);
    K.at(-10.62, y0, s * 0.62, P / 2, () => { K.b(M.ivory, 1.02, 2.02, 0.56, 0, 1.01, 0, 0.01); for (const x of [-0.255, 0.255]) { K.b(M.ivory, 0.5, 1.94, 0.02, x, 1.03, 0.285, 0.005); bar(x - Math.sign(x) * 0.2, 1.05, 0.295, 0.3, true); } K.ao(-0.5, 0.5, -0.28, 0.3, 0.012, 0.12); }); solid(-11, -10.3, Math.min(zp, s * 1.15), Math.max(zp, s * 1.15));
    K.b(M.green, 1.5, 0.012, 1.1, -8.2, y0 + 0.017, s * 2.0, 0.005);
  }
}

// scaphandre suspendu dans le sas (repère local, face vers +z)
export function hangSuit(K, x, y, z, ry) {
  const M = K.M, P = Math.PI;
  K.at(x, y, z, ry, () => {
    const ring = (r, X, Y, Z, rx = P / 2, rz = 0, m = M.redP) => K.add(new THREE.TorusGeometry(r, 0.012, 8, 28), m, X, Y, Z, rx, 0, rz);
    for (const s of [-1, 1]) { K.l(M.linen, [[0.085, 0], [0.095, 0.06], [0.088, 0.2], [0.1, 0.32], [0.092, 0.42], [0.115, 0.55], [0.13, 0.75], [0.12, 0.85]], s * 0.125, 0.14, 0, 22); ring(0.095, s * 0.125, 0.2, 0, P / 2, 0, M.grey); K.b(M.dark, 0.14, 0.05, 0.3, s * 0.125, 0.03, 0.05, 0.02); K.b(M.white, 0.13, 0.12, 0.26, s * 0.125, 0.1, 0.04, 0.05); K.t(M.linen, [[s * 0.23, 1.42, 0], [s * 0.36, 1.25, 0.02], [s * 0.4, 1.02, 0.08], [s * 0.38, 0.82, 0.14]], 0.075, 20, 14); ring(0.08, s * 0.395, 0.96, 0.1, P / 2 - 0.3); K.s(M.grey, 0.065, s * 0.375, 0.74, 0.17, [0.8, 1.25, 0.9], 14); }
    K.l(M.linen, [[0, 0], [0.19, 0], [0.225, 0.08], [0.215, 0.2], [0.235, 0.36], [0.25, 0.5], [0.2, 0.6], [0.14, 0.64]], 0, 0.9, 0, 30); ring(0.225, 0, 1.0, 0, P / 2, 0, M.grey); K.c(M.chrome, 0.155, 0.165, 0.05, 0, 1.55, 0, 30);
    K.s(M.white, 0.185, 0, 1.72, -0.01, [1, 1.05, 1.02], 28); K.add(new THREE.SphereGeometry(0.178, 28, 20, P * 0.12, P * 0.76, P * 0.3, P * 0.36), M.brass, 0, 1.72, 0.022, 0, 0, 0);
    K.b(M.white, 0.5, 0.72, 0.22, 0, 1.25, -0.3, 0.04); K.b(M.grey, 0.3, 0.17, 0.09, 0, 1.24, 0.24, 0.02); K.b(M.black, 0.12, 0.045, 0.004, -0.06, 1.27, 0.286, 0.002); for (let i = 0; i < 3; i++) K.c([M.redP, M.blueP, M.yellow][i], 0.011, 0.011, 0.016, 0.04 + i * 0.035, 1.21, 0.288, 12, P / 2);
    for (const s of [-1, 1]) K.t(s > 0 ? M.blueP : M.redP, [[s * 0.1, 1.16, 0.27], [s * 0.24, 1.05, 0.24], [s * 0.3, 1.1, 0], [s * 0.24, 1.12, -0.22]], 0.013, 22, 8);
  });
}
