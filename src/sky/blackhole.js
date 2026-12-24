// Balade « le trou noir central » : Sagittarius A* et les étoiles S, sur leurs orbites réelles.
// Repère de la scène : x = ouest, y = nord, z = vers la Terre (vue de départ : comme depuis la Terre). Unité : UA.
import * as THREE from 'three';
import { LabelSet } from './labels.js';

const RAD = Math.PI / 180, R0 = 8280;      // 1″ à 8 280 parsecs = 8 280 UA
export const RS = 0.0861;                  // rayon de l'horizon (UA) pour 4,36 millions de masses solaires
const YEAR = 365.25 * 86400;
// Gillessen et al. 2017 : a (″), e, i, Ω, ω (°), passage au plus près, période (ans), étoile « froide » (orangée)
const STARS = [
  ['S1', 0.595, 0.556, 119.14, 342.04, 122.3, 2001.8, 166], ['S2', 0.1255, 0.8839, 134.18, 226.94, 65.51, 2002.33, 16.0],
  ['S4', 0.357, 0.3905, 80.33, 258.84, 290.8, 1957.4, 77], ['S6', 0.6574, 0.84, 87.24, 85.07, 116.23, 2108.61, 192],
  ['S8', 0.4047, 0.8031, 74.37, 315.43, 346.7, 1983.64, 92.9], ['S9', 0.2724, 0.644, 82.41, 156.6, 150.6, 1976.71, 51.3],
  ['S12', 0.2987, 0.8883, 33.56, 230.1, 317.9, 1995.59, 58.9], ['S13', 0.2641, 0.425, 24.7, 74.5, 245.2, 2004.86, 49],
  ['S14', 0.2863, 0.9761, 100.59, 226.38, 334.59, 2000.12, 55.3], ['S17', 0.3559, 0.397, 96.83, 191.62, 326, 1991.19, 76.6, 1],
  ['S18', 0.2379, 0.471, 110.67, 49.11, 349.46, 1993.86, 41.9], ['S19', 0.52, 0.75, 71.96, 344.6, 155.2, 2005.39, 135],
  ['S21', 0.219, 0.764, 58.8, 259.64, 166.4, 2027.4, 37, 1], ['S29', 0.428, 0.728, 105.8, 161.96, 346.5, 2025.96, 101],
  ['S31', 0.449, 0.5497, 109.03, 137.16, 308, 2018.07, 108], ['S38', 0.1416, 0.8201, 171.1, 101.06, 17.99, 2003.19, 19.2, 1],
  ['S55', 0.1078, 0.7209, 150.1, 325.5, 331.5, 2009.34, 12.8],
];
const NT = 72, FAR = 700;
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

// position (UA) à l'anomalie excentrique E, dans le repère de la scène
function place(s, E, o) {
  const x = s.a * (Math.cos(E) - s.e), y = s.a * Math.sqrt(1 - s.e * s.e) * Math.sin(E);
  o[0] = -(s.B * x + s.G * y); o[1] = s.A * x + s.F * y; o[2] = -(s.C * x + s.H * y);
  return o;
}
function kepler(M, e) {
  M = Math.atan2(Math.sin(M), Math.cos(M));
  let E = e > 0.8 ? Math.PI * Math.sign(M || 1) : M;
  for (let k = 0; k < 30; k++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-9) break; }
  return E;
}

export class BlackHole {
  constructor() {
    this.hole = true; this.t = 0; this.fade = 0; this.az = 0; this.up = 0;
    this.cam = { d: 30000, el: 0, az: 0 }; this.from = null; this.goal = null;
    this.scene = new THREE.Scene();
    this.list = STARS.map(([name, a, e, i, O, w, T, P, cool]) => {
      const cO = Math.cos(O * RAD), sO = Math.sin(O * RAD), cw = Math.cos(w * RAD), sw = Math.sin(w * RAD), ci = Math.cos(i * RAD), si = Math.sin(i * RAD);
      return { name, a: a * R0, e, T, P, col: new THREE.Color(cool ? 0xffb070 : name === 'S2' ? 0xc8f0ff : 0x9fc0ff),
        A: cw * cO - sw * sO * ci, B: cw * sO + sw * cO * ci, F: -sw * cO - cw * sO * ci, G: -sw * sO + cw * cO * ci, C: sw * si, H: cw * si };
    });
    this.rot = new THREE.Matrix4();

    // --- fond étoilé, trou noir et disque : tracé des rayons lumineux ---
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthTest: false, depthWrite: false,
      uniforms: { uInv: { value: new THREE.Matrix3() }, uBase: { value: 2.5 }, uD: { value: 1e5 }, uFade: { value: 0 }, uT: { value: 0 }, uPix: { value: 0.002 }, uN: { value: new THREE.Vector3(0, 0.5, 0.866) } },
      vertexShader: 'varying vec3 vW; void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
      fragmentShader: /* glsl */`
        precision highp float;
        varying vec3 vW; uniform mat3 uInv; uniform float uBase, uD, uFade, uT, uPix; uniform vec3 uN;
        const float RB = 13.0, R1 = 3.0, R2 = 10.0; // en rayons de l'horizon : zone calculée, disque
        float h1(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        float vn(vec2 p, float per) { // bruit périodique en x
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          float x0 = mod(i.x, per), x1 = mod(i.x + 1.0, per);
          return mix(mix(h1(vec3(x0, i.y, 3.0)), h1(vec3(x1, i.y, 3.0)), f.x), mix(h1(vec3(x0, i.y + 1.0, 3.0)), h1(vec3(x1, i.y + 1.0, 3.0)), f.x), f.y);
        }
        vec3 starLayer(vec3 d, float N, float seed, float lum) {
          vec3 a = abs(d); vec2 p; float face;
          if (a.x > a.y && a.x > a.z) { p = d.yz / a.x; face = d.x > 0.0 ? 1.0 : 2.0; }
          else if (a.y > a.z) { p = d.xz / a.y; face = d.y > 0.0 ? 3.0 : 4.0; }
          else { p = d.xy / a.z; face = d.z > 0.0 ? 5.0 : 6.0; }
          vec2 g = p * N, c = floor(g); vec3 k = vec3(c + 200.0, face * 17.0 + seed);
          vec2 q = vec2(h1(k), h1(k + 7.7)) * 0.7 + 0.15;
          float m = h1(k + 3.1), w = max(uPix * N * 1.1, 0.02), r = length(g - c - q) / w;
          float t = h1(k + 5.3);
          vec3 col = t < 0.72 ? vec3(1.0, 0.78, 0.56) : t < 0.9 ? vec3(1.0, 0.95, 0.88) : vec3(0.7, 0.82, 1.0);
          return col * exp(-r * r) * pow(m, 12.0) * lum;
        }
        vec3 back(vec3 d) {
          vec3 c = starLayer(d, 26.0, 0.0, 2.0) + starLayer(d, 60.0, 40.0, 0.8);
          float b = exp(-pow(d.y * 0.8 + d.x * 0.6, 2.0) * 5.0); // la bande de la Voie lactée
          return c + vec3(0.035, 0.022, 0.016) * b + vec3(0.006, 0.005, 0.008);
        }
        vec4 disk(vec3 p, vec3 v) {
          float r = length(p); if (r < R1 || r > R2) return vec4(0.0);
          vec3 u = normalize(cross(uN, vec3(1.0, 0.0, 0.0))), w = cross(uN, u);
          float ph = atan(dot(p, w), dot(p, u)), om = sqrt(0.5 / (r * r * r));
          // gaz emporté par la rotation (deux textures en fondu : elles ne s'enroulent pas sans fin)
          const float T = 90.0; float n = 0.0;
          for (int k = 0; k < 2; k++) {
            float s = fract(uT / T + 0.5 * float(k)), a = (ph - om * s * T) / 6.2831853, q = 1.0 - abs(2.0 * s - 1.0);
            n += q * (0.65 * vn(vec2(a * 12.0, r * 2.6 + float(k) * 31.0), 12.0) + 0.35 * vn(vec2(a * 30.0, r * 7.0 + float(k) * 11.0), 30.0));
          }
          float beta = sqrt(0.5 / max(r - 1.0, 0.5)), mu = dot(normalize(cross(uN, p)), -v);
          float g = sqrt(1.0 - beta * beta) / (1.0 - beta * mu) * sqrt(max(1.0 - 1.0 / r, 0.02)); // côté qui approche : plus brillant
          float e = pow(R1 / r, 1.7) * smoothstep(R1, R1 + 0.5, r) * (1.0 - smoothstep(R2 * 0.55, R2, r));
          float I = e * (0.25 + 1.6 * n * n) * g * g * g * 2.6;
          vec3 c = mix(vec3(1.0, 0.36, 0.09), vec3(1.0, 0.86, 0.66), clamp(e * g * 1.1, 0.0, 1.0));
          return vec4(c * I, clamp(e * (0.4 + n) * 1.2, 0.0, 0.85));
        }
        void main() {
          vec3 dir = normalize(uInv * (vW - cameraPosition));
          vec3 o = uInv * (cameraPosition + vec3(0.0, 0.0, uBase)) * (uD / uBase); // observateur, depuis le trou noir
          vec3 col = vec3(0.0); float tr = 1.0;
          float tb = -dot(o, dir); vec3 pc = o + dir * tb; float b = length(pc);
          if (uD < 4000.0 && tb > 0.0 && b < RB) {
            float s = sqrt(RB * RB - b * b); vec3 p = pc - dir * s, v = dir;
            vec3 hh = cross(p, v); float h2 = dot(hh, hh); bool dead = false;
            for (int i = 0; i < 110; i++) {
              float r = length(p); if (r < 1.02) { dead = true; break; }
              if (r > RB + 0.01 && dot(p, v) > 0.0) break;
              float dt = clamp(0.11 * r, 0.05, 1.1);
              vec3 v2 = v - p * (1.5 * h2 / pow(r, 5.0)) * dt * 0.5, p2 = p + v2 * dt; float r2 = length(p2);
              vec3 v3 = v2 - p2 * (1.5 * h2 / pow(r2, 5.0)) * dt * 0.5;
              float a = dot(p, uN), c = dot(p2, uN);
              if (a * c < 0.0) { vec4 k = disk(mix(p, p2, a / (a - c)), normalize(v2)); col += tr * k.rgb; tr *= 1.0 - k.a; }
              p = p2; v = v3;
            }
            if (dead) tr = 0.0;
            dir = normalize(v);
          }
          if (tb > 0.0 && tr > 0.0 && b > 1.0) { // au loin du trou noir : déviation faible
            float u = b < RB ? sqrt(1.0 - b * b / (RB * RB)) : 0.0;
            dir = normalize(dir - pc / b * (2.0 / b) * (1.0 - 1.5 * u + 0.5 * u * u * u));
          }
          col += tr * back(dir);
          gl_FragColor = vec4((1.0 - exp(-col * 1.25)) * uFade, 1.0);
        }`,
    }));
    this.sky.frustumCulled = false; this.sky.renderOrder = 0;

    // --- traînées ---
    const n = this.list.length * (NT + 1);
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array((n + 1) * 4), 4, 1); this.buf.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aA', new THREE.InterleavedBufferAttribute(this.buf, 4, 0)); g.setAttribute('aB', new THREE.InterleavedBufferAttribute(this.buf, 4, 4));
    const col = new Float32Array(n * 3); for (let i = 0; i < n; i++) this.list[Math.floor(i / (NT + 1))].col.toArray(col, i * 3);
    g.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3)); g.instanceCount = n - 1;
    this.trail = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uView: { value: new THREE.Vector2(1, 1) }, uW: { value: 1.6 }, uFade: { value: 1 } },
      vertexShader: /* glsl */`
        attribute vec4 aA, aB; attribute vec3 aCol; uniform vec2 uView; uniform float uW; varying vec4 vC; varying float vS;
        void main() {
          vec4 a = projectionMatrix * viewMatrix * vec4(aA.xyz, 1.0), b = projectionMatrix * viewMatrix * vec4(aB.xyz, 1.0); float e = 0.05;
          vS = position.y; vC = vec4(0.0);
          if (aA.w < 0.0 || aB.w < 0.0 || (a.w < e && b.w < e)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          if (a.w < e) a = mix(b, a, (b.w - e) / (b.w - a.w)); else if (b.w < e) b = mix(a, b, (a.w - e) / (a.w - b.w));
          vec2 d = (b.xy / b.w - a.xy / a.w) * uView; float L = length(d); d = L > 1e-6 ? d / L : vec2(1.0, 0.0);
          vec4 p = position.x < 0.5 ? a : b; float k = position.x < 0.5 ? aA.w : aB.w;
          p.xy += vec2(-d.y, d.x) * position.y * uW / uView * 2.0 * p.w; gl_Position = p; vC = vec4(aCol, k);
        }`,
      fragmentShader: 'varying vec4 vC; varying float vS; uniform float uFade; void main() { gl_FragColor = vec4(vC.rgb * vC.a * uFade * 0.75 * (1.0 - smoothstep(0.3, 1.0, abs(vS))), 1.0); }',
    }));
    this.trail.frustumCulled = false; this.trail.renderOrder = 1;

    // --- étoiles (et lueur du trou noir, vu de loin) ---
    const m = this.list.length + 1, pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m * 3), 3));
    pg.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(m), 1)); pg.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(m * 3), 3));
    this.list.forEach((s, i) => s.col.toArray(pg.attributes.aCol.array, i * 3)); new THREE.Color(0xff8a3c).toArray(pg.attributes.aCol.array, (m - 1) * 3);
    this.points = new THREE.Points(pg, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPx: { value: 1 }, uFade: { value: 1 } },
      vertexShader: 'attribute float aS; attribute vec3 aCol; varying vec3 vC; uniform float uPx; void main() { vC = aCol; gl_Position = aS > 0.0 ? projectionMatrix * viewMatrix * vec4(position, 1.0) : vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = aS * uPx; }',
      fragmentShader: 'varying vec3 vC; uniform float uFade; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard; float c = exp(-r * 22.0); gl_FragColor = vec4((vC * (exp(-r * 5.0) * 0.55) * (1.0 - r) + vec3(c * 1.3)) * uFade, 1.0); }',
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 2;
    this.labels = new LabelSet([...this.list.map((s) => ({ text: s.name, color: '#cfe0ff', pos: new THREE.Vector3(0, 0, -1), offset: [9, 0] })), { text: 'Sagittarius A*', color: '#ffc08a', pos: new THREE.Vector3(0, 0, -1), offset: [12, -14] }], { renderOrder: 3 });
    this.scene.add(this.sky, this.trail, this.points, this.labels.mesh);
  }

  // comme un vaisseau (sky/ship.js) ; le ciel ordinaire n'est pas dessiné pendant cette scène
  at() { return { observerEqj: { x: 1, y: 0, z: 0 }, toWorld: (v) => new THREE.Vector3(v.x, v.z, -v.y) }; }
  turn(az, up) { this.az -= az; this.up = Math.max(-1.5, Math.min(1.5, this.up + up)); }
  // trajet de la caméra jusqu'à d (UA), hauteur el et azimut az (degrés), en dur secondes
  go(goal, dur, cut) { this.from = cut ? { ...cut } : { ...this.cam }; this.goal = goal; this.gt = 0; this.dur = dur; this.fadeTo = 1; }

  update(dt, simMs, { vw, vh, px, fovRad, base, paused, speed }) {
    const C = this.cam;
    if (this.goal && !paused) {
      this.gt += dt; const k = smooth(this.gt / this.dur), f = this.from, q = this.goal;
      C.d = Math.exp(Math.log(f.d) + (Math.log(q.d) - Math.log(f.d)) * k); C.el = f.el + (q.el - f.el) * k; C.az = f.az + (q.az - f.az) * k;
    }
    this.fade += ((this.fadeTo ?? 1) - this.fade) * (1 - Math.exp(-dt * 1.4));
    // gaz du disque : 41 s par unité de temps du trou noir ; vitesse bornée quand les années défilent
    if (!paused) this.t += dt * Math.min(speed, 260) / 43;
    const el = Math.max(-1.5, Math.min(1.5, C.el * RAD + this.up)), az = C.az * RAD + this.az;
    const R = this.rot.makeRotationX(el).multiply(new THREE.Matrix4().makeRotationY(-az)), e = R.elements, S = base / C.d;
    const su = this.sky.material.uniforms;
    su.uInv.value.setFromMatrix4(R).transpose(); su.uBase.value = base; su.uD.value = C.d / RS; su.uFade.value = this.fade; su.uT.value = this.t % 9000; su.uPix.value = fovRad / vh;
    const c3 = [0, 0, 0], w = [0, 0, 0];
    const world = (p) => { // scène -> monde (mètres apparents) ; très loin : ramené à FAR dans la même direction
      w[0] = (e[0] * p[0] + e[4] * p[1] + e[8] * p[2]) * S; w[1] = (e[1] * p[0] + e[5] * p[1] + e[9] * p[2]) * S; w[2] = (e[2] * p[0] + e[6] * p[1] + e[10] * p[2]) * S - base;
      const L = Math.hypot(w[0], w[1], w[2]); if (L > FAR) { const k = FAR / L; w[0] *= k; w[1] *= k; w[2] *= k; }
      return L;
    };
    const o = this.buf.array, pos = this.points.geometry.attributes.position, aS = this.points.geometry.attributes.aS, yr = 2000 + (simMs / 1000 - 946728000) / YEAR;
    const close = smooth(Math.log(C.d / 60) / Math.log(20)); // de tout près, les traînées s'effacent
    let q = 0;
    this.list.forEach((s, i) => {
      const E = kepler(2 * Math.PI * (yr - s.T) / s.P, s.e);
      const L = world(place(s, E, c3)), v = new THREE.Vector3(w[0], w[1], w[2]);
      // lumière déviée par le trou noir quand l'étoile passe derrière lui
      const D = C.d / RS, r = Math.hypot(...c3) / RS, th = Math.atan2(Math.hypot(w[0], w[1]), -w[2]);
      let hid = false;
      if (v.z < -base && D < 4000) { const t2 = 2 / D * r / (r + D), t = (th + Math.sqrt(th * th + 4 * t2)) / 2, k = Math.tan(Math.min(1.5, t)) / Math.max(1e-6, Math.tan(Math.min(1.5, th))); v.x *= k; v.y *= k; hid = t < 2.7 / D; }
      pos.array[i * 3] = v.x; pos.array[i * 3 + 1] = v.y; pos.array[i * 3 + 2] = v.z;
      const near = Math.min(1, Math.max(0, (L - 0.25) / 0.35)); // ne vient pas toucher l'observateur
      aS.array[i] = hid || near <= 0 ? 0 : (s.name === 'S2' ? 17 : 13) * Math.min(2.2, Math.max(0.55, (base / L) ** 0.7)) * near;
      this.labels.setPosRaw(i, v); this.labels.visible[i] = !hid && near > 0.5 && v.z < 0 && C.d < 12000 && (C.d > 400 || L < FAR) && close > 0.4 ? 1 : 0;
      // le dernier tiers de l'orbite, serré près de l'étoile
      for (let j = 0; j <= NT; j++) { const u = j / NT, l = world(place(s, E - u * 2.4, c3)); o[q++] = w[0]; o[q++] = w[1]; o[q++] = w[2]; o[q++] = (1 - u) ** 1.5 * close * Math.min(1, Math.max(0, (l - 0.25) / 0.5)); }
      o[q - 1] = -1;
    });
    this.buf.needsUpdate = true;
    const h = this.list.length, far = smooth(Math.log(C.d / 8) / Math.log(30));
    pos.array[h * 3] = 0; pos.array[h * 3 + 1] = 0; pos.array[h * 3 + 2] = -base; aS.array[h] = far > 0 ? 30 * far : 0;
    this.labels.setPosRaw(h, { x: 0, y: 0, z: -base }); this.labels.visible[h] = C.d < 12000 && C.d > 100 ? 1 : 0;
    pos.needsUpdate = aS.needsUpdate = true; this.labels.geometry.attributes.aPos.needsUpdate = this.labels.geometry.attributes.aVis.needsUpdate = true;
    this.trail.material.uniforms.uView.value.set(vw, vh); this.trail.material.uniforms.uW.value = 1.5 * px; this.trail.material.uniforms.uFade.value = this.fade;
    this.points.material.uniforms.uPx.value = px; this.points.material.uniforms.uFade.value = this.fade;
    this.labels.mesh.visible = this.fade > 0.6;
    // vitesse et distance de S2 (pour le panneau)
    const s = this.list[1], E = kepler(2 * Math.PI * (yr - s.T) / s.P, s.e), r = s.a * (1 - s.e * Math.cos(E));
    this.info = { yr, d: C.d, r, v: 29.785 * Math.sqrt(4.36e6 * (2 / r - 1 / s.a)) };
  }

  dispose() { for (const o of [this.sky, this.trail, this.points, this.labels.mesh]) { o.geometry.dispose(); o.material.dispose(); } this.labels.uniforms.map.value.dispose(); }
}
