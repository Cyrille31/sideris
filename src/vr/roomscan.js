// Relevé de la pièce réelle avec la caméra du téléphone (WebXR « immersive-ar » + profondeur ARCore).
// On se place au POINT DE DÉPART (le même que plus tard pour entrer dans « ma pièce » de la station),
// téléphone devant soi, puis on fait le tour de la pièce en filmant les murs, le sol et les meubles.
// La profondeur (distance de chaque point de l'image) remplit une carte vue de dessus, par carreaux de 10 cm :
// sol vu, ou obstacle et sa hauteur. À la fin, on en déduit le rectangle de la pièce (murs) et les meubles
// (groupes d'obstacles, classés par hauteur). Le résultat est gardé sur l'appareil.
import * as THREE from 'three';

const CELL = 0.1;            // carreau de 10 cm
const N = 200;               // ±10 m autour du point de départ
const Y0 = -2.2, NB = 48;    // tranches de hauteur de 10 cm, de −2,2 m à +2,6 m (repère de la session)
const KEY = 'sideris.room.v1';

export function loadRoom() {
  try { const r = JSON.parse(localStorage.getItem(KEY) || 'null'); return r && r.v === 1 ? r : null; } catch (e) { return null; }
}
export function clearRoom() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } }
function saveRoom(r) { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch (e) { /* ignore */ } }

// rotation autour de la verticale (même convention que three.js applyAxisAngle(Y, a))
const rotY = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
export const yawOfQuat = (q) => { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q); return Math.atan2(-f.x, -f.z); };

export class RoomScan {
  constructor(app) {
    this.app = app;
    this.bins = new Uint16Array(N * N * NB);
  }

  static async supported() {
    try { return !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-ar')); } catch (e) { return false; }
  }

  // ---------- interface (par-dessus l'image de la caméra) ----------
  buildUI() {
    const root = document.createElement('div');
    root.id = 'roomScan';
    root.innerHTML = `
      <div class="rsTop"><b>📏 Relevé de la pièce</b>
        <div class="rsMsg">Au point de départ, téléphone devant vous à hauteur des yeux, regardez dans la direction de référence (par exemple dos à la porte). Puis faites lentement le tour de la pièce en filmant le sol, le bas des murs et les meubles.</div>
        <div class="rsStat"></div></div>
      <canvas class="rsMap" width="600" height="600"></canvas>
      <div class="rsBtns"><button class="rsDone">Terminer</button><button class="rsSave" style="display:none">✔ Enregistrer</button><button class="rsMore" style="display:none">Continuer le relevé</button><button class="rsCancel">Annuler</button></div>`;
    document.body.append(root);
    this.ui = {
      root, msg: root.querySelector('.rsMsg'), stat: root.querySelector('.rsStat'), map: root.querySelector('.rsMap'),
      done: root.querySelector('.rsDone'), save: root.querySelector('.rsSave'), more: root.querySelector('.rsMore'), cancel: root.querySelector('.rsCancel'),
    };
    // (les touches sur l'interface ne doivent pas déclencher de « select » dans la session AR)
    root.addEventListener('beforexrselect', (e) => e.preventDefault());
    this.ui.done.onclick = () => { this.result = this.analyze(); this.showResult(); };
    this.ui.more.onclick = () => { this.result = null; this.showResult(); };
    this.ui.save.onclick = () => { if (this.result) { saveRoom(this.result); this.saved = true; } this.stop(); };
    this.ui.cancel.onclick = () => this.stop();
  }

  showResult() {
    const r = this.result, u = this.ui;
    const scanning = !r || r.error;
    u.done.style.display = scanning ? '' : 'none';
    u.save.style.display = scanning ? 'none' : '';
    u.more.style.display = scanning ? 'none' : '';
    if (r && r.error) u.msg.textContent = r.error;
    else if (r) u.msg.textContent = `Pièce de ${fmt(r.w)} × ${fmt(r.d)} m, ${r.furniture.length} meuble${r.furniture.length > 1 ? 's' : ''} ou obstacle${r.furniture.length > 1 ? 's' : ''}. Enregistrer, ou continuer le relevé pour compléter.`;
    else u.msg.textContent = 'Continuez : sol, bas des murs, meubles. Les zones vues apparaissent sur la carte.';
  }

  // ---------- session ----------
  async start() {
    const app = this.app, r = app.renderer, gl = r.getContext();
    this.bins.fill(0);
    this.s0 = null; this.result = null; this.saved = false; this.nPts = 0;
    this.buildUI();
    let session;
    try {
      session = await navigator.xr.requestSession('immersive-ar', {
        requiredFeatures: ['depth-sensing'],
        optionalFeatures: ['local-floor', 'dom-overlay'],
        domOverlay: { root: this.ui.root },
        depthSensing: { usagePreference: ['cpu-optimized'], dataFormatPreference: ['luminance-alpha', 'float32'] },
      });
    } catch (e) {
      this.ui.root.remove();
      throw new Error('La mesure de profondeur (ARCore) n’est pas disponible sur cet appareil ou ce navigateur.');
    }
    if (session.depthUsage && session.depthUsage !== 'cpu-optimized') { session.end(); this.ui.root.remove(); throw new Error('Profondeur disponible seulement pour la carte graphique : relevé impossible.'); }
    await gl.makeXRCompatible();
    const layer = new XRWebGLLayer(session, gl, { alpha: true, antialias: false });
    session.updateRenderState({ baseLayer: layer });
    let space;
    try { space = await session.requestReferenceSpace('local-floor'); } catch (e) { space = await session.requestReferenceSpace('local'); }
    this.session = session;
    r.setAnimationLoop(null);
    const inv = new THREE.Matrix4(), M = new THREE.Matrix4(), v4 = new THREE.Vector4();
    let lastDraw = 0;
    const loop = (t, frame) => {
      if (!this.session) return;
      session.requestAnimationFrame(loop);
      const bl = session.renderState.baseLayer;
      gl.bindFramebuffer(gl.FRAMEBUFFER, bl.framebuffer);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const pose = frame.getViewerPose(space);
      if (!pose || pose.emulatedPosition) return;
      const tp = pose.transform.position, to = pose.transform.orientation;
      const q = new THREE.Quaternion(to.x, to.y, to.z, to.w);
      if (!this.s0) this.s0 = { x: tp.x, y: tp.y, z: tp.z, yaw: yawOfQuat(q) };
      this.cur = { ...rotYObj(tp.x - this.s0.x, tp.z - this.s0.z, -this.s0.yaw), yaw: yawOfQuat(q) - this.s0.yaw };
      if (!this.result) {
        const view = pose.views[0];
        let depth = null;
        try { depth = frame.getDepthInformation(view); } catch (e) { depth = null; }
        if (depth) {
          inv.fromArray(view.projectionMatrix).invert();
          M.fromArray(view.transform.matrix);
          // 28 × 20 points répartis sur l'image
          for (let j = 0; j < 20; j++) for (let i = 0; i < 28; i++) {
            const x = (i + 0.5) / 28, y = (j + 0.5) / 20;
            let d;
            try { d = depth.getDepthInMeters(x, y); } catch (e) { continue; }
            if (!(d > 0.2 && d < 7)) continue;
            v4.set(2 * x - 1, 1 - 2 * y, -1, 1).applyMatrix4(inv);
            const k = d / (-v4.z / v4.w);
            const px = (v4.x / v4.w) * k, py = (v4.y / v4.w) * k, pz = -d;
            const e = M.elements;
            const wx = e[0] * px + e[4] * py + e[8] * pz + e[12];
            const wy = e[1] * px + e[5] * py + e[9] * pz + e[13];
            const wz = e[2] * px + e[6] * py + e[10] * pz + e[14];
            this.add(wx, wy, wz);
          }
        }
      }
      if (t - lastDraw > 250) { lastDraw = t; this.draw(); }
    };
    session.requestAnimationFrame(loop);
    session.addEventListener('end', () => {
      this.session = null;
      if (this.ui) { this.ui.root.remove(); this.ui = null; }
      r.resetState();
      app.start();
      if (this.onEnd) this.onEnd(this.saved ? this.result : null);
    });
    return true;
  }

  stop() { if (this.session) this.session.end(); }

  add(wx, wy, wz) {
    const [x, z] = rotY(wx - this.s0.x, wz - this.s0.z, -this.s0.yaw);
    const ci = Math.floor(x / CELL) + N / 2, cj = Math.floor(z / CELL) + N / 2;
    const b = Math.floor((wy - Y0) / 0.1);
    if (ci < 0 || cj < 0 || ci >= N || cj >= N || b < 0 || b >= NB) return;
    const k = (cj * N + ci) * NB + b;
    if (this.bins[k] < 65000) this.bins[k]++;
    this.nPts++;
  }

  // ---------- analyse ----------
  // niveau du sol : la tranche la plus touchée, nettement sous les yeux
  floorBin() {
    const H = new Float64Array(NB);
    for (let c = 0; c < N * N; c++) for (let b = 0; b < NB; b++) H[b] += this.bins[c * NB + b];
    const eye = this.s0 ? Math.floor((this.s0.y - Y0) / 0.1) : NB;
    let best = -1, bv = 0;
    for (let b = 0; b < Math.min(NB, eye - 6); b++) if (H[b] > bv) { bv = H[b]; best = b; }
    return best;
  }

  // classes des carreaux : 0 inconnu, 1 sol vu, 2 obstacle (hauteur en m dans h[])
  classify(fb) {
    const cls = new Uint8Array(N * N), h = new Float32Array(N * N);
    for (let c = 0; c < N * N; c++) {
      const o = c * NB;
      let fl = 0, top = -1, obs = 0;
      for (let b = Math.max(0, fb - 1); b <= Math.min(NB - 1, fb + 1); b++) fl += this.bins[o + b];
      for (let b = fb + 2; b <= Math.min(NB - 1, fb + 22); b++) { const n = this.bins[o + b]; obs += n; if (n >= 2) top = b; }
      if (top >= 0 && obs >= 3) { cls[c] = 2; h[c] = (top - fb + 0.5) * 0.1; } else if (fl > 0) cls[c] = 1;
    }
    return { cls, h };
  }

  analyze() {
    if (!this.s0 || this.nPts < 3000) return { error: 'Pas encore assez de mesures : continuez à filmer le sol et les murs.' };
    const fb = this.floorBin();
    if (fb < 0) return { error: 'Le sol n’a pas été trouvé : filmez davantage le sol.' };
    const { cls, h } = this.classify(fb);
    const all = [], free = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const c = j * N + i; if (!cls[c]) continue;
      const p = [(i - N / 2 + 0.5) * CELL, (j - N / 2 + 0.5) * CELL];
      all.push(p); if (cls[c] === 1) free.push(p);
    }
    if (free.length < 80) return { error: 'Trop peu de sol vu : filmez le sol de toute la pièce.' };
    // orientation des murs : rectangle d'aire minimale (centiles 1–99 %, insensible aux points isolés)
    const pct = (arr, q) => { const s = Float64Array.from(arr).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))]; };
    const boundsAt = (pts, phi, lo, hi) => {
      const A = [], B = [];
      for (const [x, z] of pts) { A.push(x * Math.cos(phi) - z * Math.sin(phi)); B.push(x * Math.sin(phi) + z * Math.cos(phi)); }
      return [pct(A, lo), pct(A, hi), pct(B, lo), pct(B, hi)];
    };
    const area = (b) => (b[1] - b[0]) * (b[3] - b[2]);
    let best = 0, ba = Infinity;
    for (let a = 0; a < 90; a += 2) { const v = area(boundsAt(all, a * Math.PI / 180, 0.01, 0.99)); if (v < ba) { ba = v; best = a; } }
    for (let a = best - 2; a <= best + 2; a += 0.25) { const v = area(boundsAt(all, a * Math.PI / 180, 0.01, 0.99)); if (v < ba) { ba = v; best = a; } }
    const phi = best * Math.PI / 180;
    // murs : limites du sol vu (le sol se voit jusqu'au pied des murs)
    const [a0, a1, b0, b1] = boundsAt(free, phi, 0.005, 0.995);
    const w = Math.max(1.5, a1 - a0 + CELL), d = Math.max(1.5, b1 - b0 + CELL);
    const ca = (a0 + a1) / 2, cb = (b0 + b1) / 2;
    // centre dans le repère du point de départ : p = ca·u + cb·v, u = (cos φ, −sin φ), v = (sin φ, cos φ)
    const cx = ca * Math.cos(phi) + cb * Math.sin(phi), cz = -ca * Math.sin(phi) + cb * Math.cos(phi);
    const loc = (x, z) => [(x - cx) * Math.cos(phi) - (z - cz) * Math.sin(phi), (x - cx) * Math.sin(phi) + (z - cz) * Math.cos(phi)];
    // meubles : obstacles à l'intérieur (à plus de 20 cm des murs), regroupés par voisinage
    const inner = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const c = j * N + i; if (cls[c] !== 2) continue;
      const [a, b] = loc((i - N / 2 + 0.5) * CELL, (j - N / 2 + 0.5) * CELL);
      if (Math.abs(a) < w / 2 - 0.2 && Math.abs(b) < d / 2 - 0.2) inner[c] = 1;
    }
    const seen = new Uint8Array(N * N), furniture = [];
    for (let c0 = 0; c0 < N * N; c0++) {
      if (!inner[c0] || seen[c0]) continue;
      const stack = [c0], cells = []; seen[c0] = 1;
      while (stack.length) {
        const c = stack.pop(); cells.push(c);
        const i = c % N, j = (c / N) | 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
          const k = jj * N + ii; if (inner[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
        }
      }
      if (cells.length < 3) continue;
      let mina = Infinity, maxa = -Infinity, minb = Infinity, maxb = -Infinity;
      const hs = [];
      for (const c of cells) {
        const [a, b] = loc((c % N - N / 2 + 0.5) * CELL, (((c / N) | 0) - N / 2 + 0.5) * CELL);
        mina = Math.min(mina, a); maxa = Math.max(maxa, a); minb = Math.min(minb, b); maxb = Math.max(maxb, b);
        hs.push(h[c]);
      }
      const ht = pct(hs, 0.8);
      // marge de sécurité de 5 cm ; un meuble contre un mur va jusqu'au mur
      mina -= CELL / 2 + 0.05; maxa += CELL / 2 + 0.05; minb -= CELL / 2 + 0.05; maxb += CELL / 2 + 0.05;
      if (mina < -w / 2 + 0.35) mina = -w / 2; if (maxa > w / 2 - 0.35) maxa = w / 2;
      if (minb < -d / 2 + 0.35) minb = -d / 2; if (maxb > d / 2 - 0.35) maxb = d / 2;
      furniture.push({ x: r2((mina + maxa) / 2), z: r2((minb + maxb) / 2), w: r2(Math.max(0.2, maxa - mina)), d: r2(Math.max(0.2, maxb - minb)), h: r2(Math.max(0.15, ht)) });
    }
    return { v: 1, w: r2(w), d: r2(d), cx: r2(cx), cz: r2(cz), phi, furniture, t: Date.now() };
  }

  // ---------- carte vue de dessus ----------
  draw() {
    const u = this.ui; if (!u) return;
    const g = u.map.getContext('2d'), S = 600, sc = S / 12; // 12 m de côté
    g.clearRect(0, 0, S, S);
    g.fillStyle = 'rgba(8,12,24,0.72)'; g.fillRect(0, 0, S, S);
    const fb = this.floorBin();
    if (fb >= 0) {
      const { cls, h } = this.classify(fb);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const c = j * N + i; if (!cls[c]) continue;
        const x = (i - N / 2) * CELL, z = (j - N / 2) * CELL;
        const X = S / 2 + x * sc, Y = S / 2 + z * sc;
        if (X < 0 || Y < 0 || X > S || Y > S) continue;
        g.fillStyle = cls[c] === 1 ? 'rgba(170,180,200,0.55)' : h[c] < 0.6 ? '#4aa3ff' : h[c] < 1.1 ? '#4cd07a' : h[c] < 1.7 ? '#ffb347' : '#ff6a5a';
        g.fillRect(X, Y, sc * CELL + 0.5, sc * CELL + 0.5);
      }
    }
    // rectangle de la pièce (après « Terminer »)
    const r = this.result;
    if (r && !r.error) {
      g.save(); g.translate(S / 2 + r.cx * sc, S / 2 + r.cz * sc); g.rotate(-r.phi);
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(-r.w / 2 * sc, -r.d / 2 * sc, r.w * sc, r.d * sc);
      g.strokeStyle = '#ffe28a'; g.lineWidth = 2;
      for (const f of r.furniture) g.strokeRect((f.x - f.w / 2) * sc, (f.z - f.d / 2) * sc, f.w * sc, f.d * sc);
      g.restore();
    }
    // point de départ et position actuelle
    g.fillStyle = '#fff'; g.beginPath(); g.arc(S / 2, S / 2, 5, 0, 7); g.fill();
    if (this.cur) {
      const X = S / 2 + this.cur.x * sc, Y = S / 2 + this.cur.z * sc;
      g.save(); g.translate(X, Y); g.rotate(-this.cur.yaw);
      g.fillStyle = '#ffd54a'; g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 8); g.lineTo(-8, 8); g.closePath(); g.fill(); g.restore();
    }
    let n = 0; if (fb >= 0) { const { cls } = this.classify(fb); for (let c = 0; c < N * N; c++) if (cls[c]) n++; }
    u.stat.textContent = `${(n * CELL * CELL).toFixed(1).replace('.', ',')} m² relevés · bleu : bas · vert : table · orange : haut · rouge : très haut`;
  }
}

function rotYObj(x, z, a) { const [X, Z] = rotY(x, z, a); return { x: X, z: Z }; }
const r2 = (x) => Math.round(x * 100) / 100;
const fmt = (x) => x.toFixed(1).replace('.', ',');
