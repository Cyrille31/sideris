// Grilles graduées (équatoriale en heures / degrés, azimutale en degrés).
// Les lignes sont calculées dans un shader : l'espacement s'adapte au zoom et des sous-graduations
// apparaissent en fondu quand on grossit (jusqu'à la seconde d'arc). Les valeurs sont écrites le long
// des lignes proches du centre de la vue.
import * as THREE from 'three';
import { SKY_R } from './stars.js';
import { state } from '../state.js';

const R = SKY_R * 0.97;
const D = Math.PI / 180;
// pas possibles (degrés), du plus grossier au plus fin
const STEPS = {
  eqLon: [15, 7.5, 2.5, 1.25, 0.25, 0.125, 1 / 24, 1 / 48, 1 / 240], // 1 h, 30 min, 10 min, 5 min, 1 min, 30 s, 10 s, 5 s, 1 s
  lat: [10, 5, 1, 0.5, 1 / 6, 1 / 12, 1 / 60, 1 / 120, 1 / 360, 1 / 3600],
  azLon: [15, 5, 1, 0.5, 1 / 6, 1 / 12, 1 / 60, 1 / 120, 1 / 360, 1 / 3600],
};

const VS = /* glsl */`varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FS = /* glsl */`
  precision highp float;
  varying vec3 vP;
  uniform vec3 uColor, uEqColor;
  uniform float uOpacity, uPx, uLon0, uLat0, uLonMaj, uLonMin, uLatMaj, uLatMin, uMinA, uW;
  const float PI = 3.14159265;
  float wrapA(float a) { return a - 2.0 * PI * floor((a + PI) / (2.0 * PI)); }
  // couverture d'une ligne de largeur w pixels, à la distance angulaire d (radians)
  float line(float d, float w) { float p = d / uPx; return 1.0 - smoothstep(w * 0.5, w * 0.5 + 1.0, p); }
  float near(float x, float s) { return abs(x - s * floor(x / s + 0.5)); }
  void main() {
    vec3 d = normalize(vP);
    float lat = asin(clamp(d.y, -1.0, 1.0));
    float cl = max(cos(lat), 1e-4);
    float lon = wrapA(atan(-d.z, d.x) - uLon0);   // relatif au centre de la vue : bonne précision
    float la = lat - uLat0;
    // méridiens : estompés quand ils se resserrent près des pôles
    float spMaj = uLonMaj * cl / uPx, spMin = uLonMin * cl / uPx;
    float a = line(near(lon, uLonMaj) * cl, uW) * smoothstep(6.0, 18.0, spMaj) * 0.55;
    a = max(a, line(near(lon, uLonMin) * cl, uW * 0.8) * uMinA * smoothstep(6.0, 18.0, spMin) * 0.35);
    // parallèles
    a = max(a, line(near(la, uLatMaj), uW) * 0.55);
    a = max(a, line(near(la, uLatMin), uW * 0.8) * uMinA * 0.35);
    // équateur / horizon
    float e = line(abs(lat), uW * 1.8) * 0.85;
    vec3 col = mix(uColor * a, uEqColor * e, step(a, e));
    float A = max(a, e) * uOpacity;
    if (A < 0.004) discard;
    gl_FragColor = vec4(col / max(max(a, e), 1e-3) * A, 1.0);
  }`;

// étiquettes dynamiques : chacune a sa petite texture redessinée quand le texte change
class DynLabels {
  constructor(n, color) {
    this.group = new THREE.Group();
    this.shared = { uViewport: { value: new THREE.Vector2(1000, 1000) }, uScale: { value: 1 }, uOpacity: { value: 1 }, uRot: { value: 0 } };
    this.uniforms = this.shared; // compatibilité avec LabelSet (setViewport / uScale)
    this.slots = [];
    const geo = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0);
    for (let i = 0; i < n; i++) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 40;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
      const u = { ...this.shared, map: { value: tex }, uPos: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector2(100, 20) } };
      const mat = new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: /* glsl */`
          uniform vec3 uPos; uniform vec2 uSize, uViewport; uniform float uScale, uRot; varying vec2 vUv;
          void main() {
            vec4 clip = projectionMatrix * modelViewMatrix * vec4(uPos, 1.0);
            if (clip.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            vec2 px = (position.xy * uSize + vec2(5.0, -9.0)) * uScale;
            // image tournée d'un quart de tour (casque, écran en portrait) : le texte tourne avec elle
          if (uRot > 0.5) px = vec2(px.y, -px.x); else if (uRot < -0.5) px = vec2(-px.y, px.x);
          clip.xy += px * 2.0 / uViewport * clip.w;
            gl_Position = clip; vUv = uv;
          }`,
        fragmentShader: /* glsl */`
          uniform sampler2D map; uniform float uOpacity; varying vec2 vUv;
          void main() { vec4 t = texture2D(map, vUv); if (t.a < 0.02) discard; gl_FragColor = vec4(t.rgb, t.a * 0.9 * uOpacity); }`,
        transparent: true, depthTest: false, depthWrite: false,
      });
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false; m.renderOrder = 9; m.visible = false;
      this.group.add(m);
      this.slots.push({ m, c, tex, u, text: '' });
    }
    this.color = color;
  }
  setViewport(w, h) { this.shared.uViewport.value.set(w, h); }
  set(i, text, pos) {
    const s = this.slots[i];
    if (s.text !== text) {
      s.text = text;
      const ctx = s.c.getContext('2d');
      ctx.clearRect(0, 0, 256, 40);
      ctx.font = '600 22px system-ui, sans-serif'; ctx.textBaseline = 'middle';
      const w = Math.min(250, Math.ceil(ctx.measureText(text).width) + 8);
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.strokeText(text, 4, 20);
      ctx.fillStyle = this.color; ctx.fillText(text, 4, 20);
      s.tex.needsUpdate = true;
      s.w = w;
      // la texture fait 256 px de large : on n'en affiche que la partie utile
      s.u.uSize.value.set(256 * 0.62, 40 * 0.62);
    }
    s.u.uPos.value.copy(pos);
    s.m.visible = true;
  }
  hideFrom(i) { for (let k = i; k < this.slots.length; k++) this.slots[k].m.visible = false; }
}

const pad = (n) => String(n).padStart(2, '0');
function fmtDeg(deg, step, signed) {
  const sg = deg < -1e-9 ? '−' : signed && deg > 1e-9 ? '+' : '';
  let s = Math.round(Math.abs(deg) * 3600);
  const d = Math.floor(s / 3600); s -= d * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  if (step >= 1) return `${sg}${d}°`;
  if (step >= 1 / 60) return `${sg}${d}°${pad(m)}′`;
  return `${sg}${d}°${pad(m)}′${pad(s)}″`;
}
function fmtHours(deg, step) {
  let s = Math.round((((deg % 360) + 360) % 360) / 15 * 3600) % 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  if (step >= 15) return `${h}h`;
  if (step >= 0.25) return m ? `${h}h${pad(m)}m` : `${h}h`;
  return `${h}h${pad(m)}m${pad(s)}s`;
}
const CARD = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SO', 270: 'O', 315: 'NO' };
function fmtAz(lonDeg, step) {
  const az = ((90 - lonDeg) % 360 + 360) % 360;
  const r = Math.round(az * 3600) / 3600;
  if (step >= 1 && CARD[Math.round(r)] !== undefined && Math.abs(r - Math.round(r)) < 1e-6) return `${CARD[Math.round(r)]} ${Math.round(r)}°`;
  return fmtDeg(r, step, false);
}

export class AdaptiveGrid {
  constructor({ kind = 'eq', color = 0x3a6fb0, equatorColor = 0x5fa0ff, labelColor = '#9cc4ff' } = {}) {
    this.kind = kind;
    this.group = new THREE.Group();
    this.u = {
      uColor: { value: new THREE.Color(color) }, uEqColor: { value: new THREE.Color(equatorColor) },
      uOpacity: { value: 1 }, uPx: { value: 0.003 }, uLon0: { value: 0 }, uLat0: { value: 0 },
      uLonMaj: { value: 15 * D }, uLonMin: { value: 5 * D }, uLatMaj: { value: 10 * D }, uLatMin: { value: 5 * D }, uMinA: { value: 0 }, uW: { value: 1.3 },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: FS, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
    // l'opacité du matériau sert au fondu d'affichage (voir App.updateFades)
    mat.opacity = 1;
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 48), mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
    this.labels = new DynLabels(36, labelColor);
    this.group.add(this.mesh, this.labels.group);
    this.clock = 0;
    this._m = new THREE.Matrix4(); this._v = new THREE.Vector3(); this._w = new THREE.Vector3();
  }

  // qView : orientation de la vue ; fovRad : champ vertical ; vh, vw : taille de la vue en pixels
  update(qView, fovRad, vh, vw) {
    const u = this.u;
    u.uOpacity.value = this.mesh.material.opacity;
    this.labels.shared.uOpacity.value = this.mesh.material.opacity;
    const pxAng = fovRad / Math.max(1, vh);
    u.uPx.value = pxAng;
    u.uW.value = 1.3 * Math.max(1, vh / 900);
    // direction de la vue dans le repère de la grille
    const inv = this._m.extractRotation(this.group.matrixWorld).invert();
    const f = this._v.set(0, 0, -1).applyQuaternion(qView).applyMatrix4(inv).normalize();
    const lat0 = Math.asin(THREE.MathUtils.clamp(f.y, -1, 1));
    const lon0 = Math.atan2(-f.z, f.x);
    const cl0 = Math.max(Math.cos(lat0), 0.25);
    const pick = (list, scale, min) => {
      let maj = list[0];
      for (const s of list) { if ((s * D * scale) / pxAng >= min) maj = s; else break; }
      const i = list.indexOf(maj);
      const mn = list[Math.min(list.length - 1, i + 1)];
      return { maj, min: mn, minA: mn === maj ? 0 : THREE.MathUtils.smoothstep((mn * D * scale) / pxAng, 35, 80) };
    };
    const lonList = this.kind === 'eq' ? STEPS.eqLon : STEPS.azLon;
    const L = pick(lonList, cl0, 110), P = pick(STEPS.lat, 1, 110);
    u.uLonMaj.value = L.maj * D; u.uLonMin.value = L.min * D;
    u.uLatMaj.value = P.maj * D; u.uLatMin.value = P.min * D;
    u.uMinA.value = Math.min(L.minA, P.minA);
    // centre (multiple du pas principal) : calcul relatif dans le shader
    u.uLon0.value = Math.round(lon0 / (L.maj * D)) * L.maj * D;
    u.uLat0.value = Math.round(lat0 / (P.maj * D)) * P.maj * D;

    // étiquettes (rafraîchies quelques fois par seconde)
    this.clock += 1;
    if (this.clock % 6 !== 1 && this.lastFov === fovRad) return;
    this.lastFov = fovRad;
    const lab = this.labels;
    const toV = (lon, lat, out) => out.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)).multiplyScalar(R);
    const hideGround = state.mode === 'moon' || (state.ground && (state.groundAlpha ?? 1) >= 0.6);
    const wm = this.group.matrixWorld;
    const below = (p) => hideGround && this._w.copy(p).applyMatrix4(wm).y < -0.5;
    let n = 0;
    const p = new THREE.Vector3();
    // Valeurs écrites là où les lignes rencontrent les bords de l'écran (en retrait des boutons)
    const latStep = P.maj * D, lonStep = L.maj * D;
    const latTxt = (lat) => fmtDeg(lat / D, P.maj, this.kind === 'eq');
    const lonTxt = (lon) => (this.kind === 'eq' ? fmtHours(lon / D, L.maj) : fmtAz(lon / D, L.maj));
    const qi = qView.clone().invert();
    const tanV = Math.tan(Math.min(fovRad, 3.1) / 2), asp = vw / Math.max(1, vh);
    const q = new THREE.Vector3();
    const proj = (lon, lat) => {
      toV(lon, lat, p);
      q.copy(p).applyMatrix4(wm).normalize().applyQuaternion(qi);
      if (q.z > -1e-6) return null;
      return [q.x / -q.z / (tanV * asp), q.y / -q.z / tanV];
    };
    const bottomPx = state.stereo ? 20 : 120, topPx = state.stereo ? 20 : 58;
    const x0 = -1 + 16 / vw, x1 = 1 - 180 / vw, y0 = -1 + (2 * bottomPx) / vh, y1 = 1 - (2 * topPx) / vh;
    const inside = (c) => !!c && c[0] >= x0 && c[0] <= x1 && c[1] >= y0 && c[1] <= y1;
    const spanD = Math.min(Math.PI / 2, Math.atan(tanV * Math.sqrt(1 + asp * asp)) * 1.15);
    // f(t) -> [lon, lat] ; une étiquette à chaque entrée ou sortie de la zone visible
    const edges = (f, a, b, text) => {
      const N = 72;
      let prevT = a, prevIn = inside(proj(...f(a)));
      for (let k = 1; k <= N && n < lab.slots.length; k++) {
        const t = a + ((b - a) * k) / N;
        const cIn = inside(proj(...f(t)));
        if (cIn !== prevIn) {
          let ti = prevIn ? prevT : t, to = prevIn ? t : prevT;
          for (let it = 0; it < 14; it++) { const m = (ti + to) / 2; if (inside(proj(...f(m)))) ti = m; else to = m; }
          const [lo, la] = f(ti);
          toV(lo, la, p);
          if (!below(p)) lab.set(n++, text, p);
        }
        prevT = t; prevIn = cIn;
      }
    };
    // parallèles (déclinaison / hauteur)
    for (let k = Math.ceil((lat0 - spanD) / latStep); k * latStep <= lat0 + spanD && n < lab.slots.length; k++) {
      const lat = k * latStep;
      if (Math.abs(lat) >= Math.PI / 2 - 1e-6) continue;
      const half = Math.min(Math.PI, spanD / Math.max(Math.cos(lat), 0.05));
      edges((t) => [t, lat], lon0 - half, lon0 + half, latTxt(lat));
    }
    // méridiens (ascension droite / azimut)
    const poleIn = Math.abs(lat0) + spanD > Math.PI / 2 - 0.02;
    const halfL = poleIn ? Math.PI : Math.min(Math.PI, spanD / Math.max(Math.cos(Math.abs(lat0) + spanD * 0.5), 0.05));
    const la0 = Math.max(-Math.PI / 2 + 1e-4, lat0 - spanD), la1 = Math.min(Math.PI / 2 - 1e-4, lat0 + spanD);
    for (let k = Math.ceil((lon0 - halfL) / lonStep); k * lonStep <= lon0 + halfL + 1e-9 && n < lab.slots.length; k++) {
      const lon = k * lonStep;
      if (poleIn && k * lonStep > lon0 - halfL + 2 * Math.PI - 1e-6) break;
      edges((t) => [lon, t], la0, la1, lonTxt(lon));
    }
    lab.hideFrom(n);
  }
}
