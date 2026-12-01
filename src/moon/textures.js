// Textures procédurales (canvas) des matériaux du rover lunaire et des roches.
// Chaque fonction renvoie { map, normalMap } (ou des variantes) prêtes pour MeshStandardMaterial.
import * as THREE from 'three';
import { heightCanvasToNormal } from './materials.js';

function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) ^ Math.imul(s ^ (s >>> 13), 3266489917), (s >>>= 0) / 4294967296)); }
function tex(c, { srgb = true, repeat = null } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(...repeat);
  t.anisotropy = 8;
  return t;
}
function nrm(t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
function noiseFill(g, w, h, base, amp, n, r) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const v = (r() - 0.5) * amp;
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
}

// Pneu du LRV : maille tressée de fils d'acier zingués (on voit à travers)
export function wireMeshTexture() {
  const S = 256;
  const [c, g] = canvas(S);
  g.clearRect(0, 0, S, S);
  g.lineCap = 'round';
  const N = 16;
  for (const dir of [1, -1]) {
    for (let i = -N; i < 2 * N; i++) {
      g.strokeStyle = 'rgba(40,40,40,0.9)'; g.lineWidth = 3.4;
      g.beginPath(); g.moveTo((i / N) * S, 0); g.lineTo((i / N) * S + dir * S, S); g.stroke();
      g.strokeStyle = 'rgba(205,208,212,1)'; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo((i / N) * S, 0); g.lineTo((i / N) * S + dir * S, S); g.stroke();
    }
  }
  // un peu de poussière grise accrochée dans la maille
  const r = rng(7);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(140,135,128,${0.25 + r() * 0.4})`; g.fillRect(r() * S, r() * S, 2, 2); }
  return tex(c, { repeat: [10, 1] });
}

// Couverture thermique en tissu bêta (blanc cassé, matelassé, cousu)
export function betaClothTextures() {
  const S = 256, r = rng(11);
  const [c, g] = canvas(S);
  noiseFill(g, S, S, '#e9e6de', 0.08, 6000, r);
  const [hc, hg] = canvas(S);
  noiseFill(hg, S, S, '#808080', 0.12, 4000, r);
  // coutures du matelassage
  for (const [cc, col] of [[g, 'rgba(120,115,105,0.35)'], [hg, '#3a3a3a']]) {
    cc.strokeStyle = col; cc.lineWidth = 2; cc.setLineDash([5, 4]);
    for (let k = 0; k <= 4; k++) { cc.beginPath(); cc.moveTo(0, (k * S) / 4); cc.lineTo(S, (k * S) / 4); cc.stroke(); cc.beginPath(); cc.moveTo((k * S) / 4, 0); cc.lineTo((k * S) / 4, S); cc.stroke(); }
    cc.setLineDash([]);
  }
  // léger gonflement des carreaux
  const grd = (x, y) => { const gr = hg.createRadialGradient(x, y, 4, x, y, 40); gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); hg.fillStyle = gr; hg.fillRect(x - 40, y - 40, 80, 80); };
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) grd((i + 0.5) * S / 4, (j + 0.5) * S / 4);
  return { map: tex(c), normalMap: nrm(heightCanvasToNormal(hc, 2.5)) };
}

// Feuille d'isolant doré (Kapton aluminisé) froissée
export function goldFoilTextures() {
  const S = 256, r = rng(23);
  const [hc, hg] = canvas(S);
  hg.fillStyle = '#808080'; hg.fillRect(0, 0, S, S);
  for (let i = 0; i < 180; i++) {
    hg.strokeStyle = r() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)';
    hg.lineWidth = 1 + r() * 3;
    hg.beginPath(); const x = r() * S, y = r() * S, a = r() * Math.PI; const l = 20 + r() * 70;
    hg.moveTo(x, y); hg.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); hg.stroke();
  }
  hg.filter = 'blur(1.5px)'; hg.drawImage(hc, 0, 0);
  const [c, g] = canvas(S);
  g.drawImage(hc, 0, 0);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = '#d9a640'; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'source-over';
  return { map: tex(c), normalMap: nrm(heightCanvasToNormal(hc, 4)) };
}

// Panneau de plancher en aluminium à nervures embouties
export function beadedPanelTextures() {
  const S = 256, r = rng(31);
  const [c, g] = canvas(S);
  noiseFill(g, S, S, '#b8bbbf', 0.06, 5000, r);
  const [hc, hg] = canvas(S);
  hg.fillStyle = '#606060'; hg.fillRect(0, 0, S, S);
  for (let k = 0; k < 8; k++) {
    const x = (k + 0.5) * S / 8;
    const gr = hg.createLinearGradient(x - 9, 0, x + 9, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    hg.fillStyle = gr; hg.fillRect(x - 9, 10, 18, S - 20);
  }
  // rivets du pourtour
  hg.fillStyle = '#ffffff';
  for (let k = 0; k < 16; k++) { hg.beginPath(); hg.arc((k + 0.5) * S / 16, 4, 2, 0, 7); hg.fill(); hg.beginPath(); hg.arc((k + 0.5) * S / 16, S - 4, 2, 0, 7); hg.fill(); }
  // poussière lunaire déposée
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(120,115,108,${r() * 0.35})`; g.fillRect(r() * S, r() * S, 2, 2); }
  return { map: tex(c), normalMap: nrm(heightCanvasToNormal(hc, 3)) };
}

// Sangles tissées des sièges
export function webbingTexture() {
  const S = 128, r = rng(41);
  const [c, g] = canvas(S);
  noiseFill(g, S, S, '#8a96a3', 0.1, 1500, r);
  g.strokeStyle = 'rgba(40,50,60,0.45)'; g.lineWidth = 1;
  for (let y = 0; y < S; y += 4) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
  g.strokeStyle = 'rgba(30,35,40,0.9)'; g.lineWidth = 3;
  for (let x = 0; x <= S; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke(); }
  return tex(c, { repeat: [1, 1] });
}

// Console de commande : panneau noir et cadrans
export function consoleTexture() {
  const W = 512, H = 384;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#16181b'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#444'; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6);
  const gauge = (x, y, r, label) => {
    g.fillStyle = '#0b0b0b'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.strokeStyle = '#d9d9d9'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8); g.lineTo(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95); g.stroke(); }
    g.strokeStyle = '#f0f0f0'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r * 0.6, y - r * 0.4); g.stroke();
    g.fillStyle = '#e8e8e8'; g.font = '600 18px sans-serif'; g.textAlign = 'center'; g.fillText(label, x, y + r + 22);
  };
  gauge(128, 110, 62, 'HEADING'); gauge(384, 110, 62, 'BEARING');
  gauge(80, 270, 38, 'PITCH'); gauge(190, 270, 38, 'ROLL'); gauge(320, 270, 38, 'SPEED'); gauge(432, 270, 38, 'POWER');
  g.fillStyle = '#e8e8e8'; g.font = '700 16px sans-serif'; g.textAlign = 'left'; g.fillText('LRV  NAV', 16, 28);
  // interrupteurs
  for (let k = 0; k < 10; k++) { g.fillStyle = '#cfcfcf'; g.fillRect(30 + k * 46, 356, 8, 18); }
  return tex(c);
}

// --- Roches lunaires ---
// type 'breccia' : brèche claire, fragments anguleux ; type 'basalt' : basalte sombre vésiculé.
export function rockTextures(type) {
  const S = 512, r = rng(type === 'basalt' ? 97 : 53);
  const [c, g] = canvas(S);
  const [hc, hg] = canvas(S);
  const base = type === 'basalt' ? [78, 75, 72] : [128, 123, 116];
  g.fillStyle = `rgb(${base})`; g.fillRect(0, 0, S, S);
  hg.fillStyle = '#7a7a7a'; hg.fillRect(0, 0, S, S);
  // grain fin
  for (let i = 0; i < 40000; i++) {
    const v = (r() - 0.5) * 60;
    g.fillStyle = `rgba(${base.map((x) => Math.max(0, Math.min(255, x + v))).join(',')},0.6)`;
    const x = r() * S, y = r() * S; g.fillRect(x, y, 1.5, 1.5);
    hg.fillStyle = `rgba(${v > 0 ? '255,255,255' : '0,0,0'},${Math.abs(v) / 200})`; hg.fillRect(x, y, 1.5, 1.5);
  }
  if (type === 'breccia') {
    // fragments anguleux (clastes) clairs et sombres dans une matrice
    for (let i = 0; i < 260; i++) {
      const x = r() * S, y = r() * S, rad = 2 + Math.pow(r(), 3) * 26, n = 4 + Math.floor(r() * 4), a0 = r() * 6.3;
      const dark = r() < 0.35;
      const col = dark ? 60 + r() * 40 : 175 + r() * 55;
      const path = () => { const p = new Path2D(); for (let k = 0; k < n; k++) { const a = a0 + (k / n) * Math.PI * 2 + (r() - 0.5) * 0.6; const rr = rad * (0.6 + r() * 0.5); k ? p.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : p.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } p.closePath(); return p; };
      const pth = path();
      g.fillStyle = `rgb(${col},${col * 0.98},${col * 0.95})`; g.fill(pth);
      hg.fillStyle = 'rgba(255,255,255,0.55)'; hg.fill(pth);
    }
  } else {
    // vésicules (bulles de gaz figées) : petits trous sombres à bord éclairé
    for (let i = 0; i < 420; i++) {
      const x = r() * S, y = r() * S, rad = 0.8 + Math.pow(r(), 2.5) * 6;
      g.fillStyle = 'rgba(25,24,23,0.85)'; g.beginPath(); g.ellipse(x, y, rad, rad * (0.7 + r() * 0.3), r() * 3, 0, 7); g.fill();
      hg.fillStyle = '#000'; hg.beginPath(); hg.arc(x, y, rad, 0, 7); hg.fill();
    }
    // plagioclases clairs en baguettes
    for (let i = 0; i < 900; i++) {
      const x = r() * S, y = r() * S, a = r() * Math.PI, l = 1.5 + r() * 4;
      g.strokeStyle = `rgba(200,198,190,${0.35 + r() * 0.4})`; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  }
  // micro-cratères d'impact (« zap pits ») à halo clair
  for (let i = 0; i < 40; i++) {
    const x = r() * S, y = r() * S, rad = 1 + r() * 2.5;
    g.fillStyle = 'rgba(220,215,205,0.5)'; g.beginPath(); g.arc(x, y, rad * 2.2, 0, 7); g.fill();
    g.fillStyle = 'rgba(40,38,36,0.8)'; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
    hg.fillStyle = '#000'; hg.beginPath(); hg.arc(x, y, rad, 0, 7); hg.fill();
  }
  // fractures
  for (let i = 0; i < 14; i++) {
    let x = r() * S, y = r() * S, a = r() * 6.3;
    g.strokeStyle = 'rgba(30,28,26,0.55)'; hg.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = hg.lineWidth = 1 + r();
    g.beginPath(); hg.beginPath(); g.moveTo(x, y); hg.moveTo(x, y);
    for (let k = 0; k < 8; k++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 12; y += Math.sin(a) * 12; g.lineTo(x, y); hg.lineTo(x, y); }
    g.stroke(); hg.stroke();
  }
  hg.filter = 'blur(0.6px)'; hg.drawImage(hc, 0, 0);
  return { map: tex(c), normalMap: nrm(heightCanvasToNormal(hc, type === 'basalt' ? 5 : 3.5)) };
}
