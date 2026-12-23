// Balade « sortie du système solaire » : l'observateur part de la Terre, s'éloigne vers l'extérieur puis au-dessus du
// plan des planètes, s'arrête à 5 fois la distance Soleil-Neptune et revient. Il regarde toujours la Terre, les épaules
// parallèles au plan de l'écliptique. Même interface que Apollo8 (sky/ship.js) : at(date) donne sa position et son repère.
import * as THREE from 'three';
import * as A from 'astronomy-engine';
import { eqToLocal } from '../astro.js';

export const MONTH = 30.4375 * 86400e3; // 1 mois par seconde
const AU_KM = 149597870.7, EPS = 23.4392911 * Math.PI / 180, RAD = Math.PI / 180;
export const T_END = 92;               // durée du voyage (mois) : aller 42, arrêt 8, retour 42
const T_OUT = 10, T_FAR = 42;          // la Terre passe du côté du départ à 10 mois (et 6 ans plus tard, au retour)
const D0 = 3.4 * 6371 / AU_KM, DFAR = 5 * 30.07; // UA
const EX = new THREE.Vector3(1, 0, 0), EY = new THREE.Vector3(0, Math.cos(EPS), Math.sin(EPS)), EN = new THREE.Vector3(0, -Math.sin(EPS), Math.cos(EPS));
const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const herm = (u, p0, m0, p1, m1) => { const u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * p1 + (u3 - u2) * m1; };

// distance (UA) après x mois : départ arrêté, accélération, puis ralentissement jusqu'à l'arrêt au loin
export function distAt(x) {
  x = Math.max(0, Math.min(T_FAR, Math.min(x, T_END - x)));
  // (on s'attarde un peu à la distance où l'on voit la Lune tourner autour de la Terre)
  const k = 0.36, a = Math.log(0.0045), b = Math.log(0.016), v = 0.3;
  const l = x < 2.5 ? herm(x / 2.5, Math.log(D0), 0, a, v * 2.5) : x < 6 ? herm((x - 2.5) / 3.5, a, v * 3.5, b, v * 3.5) : x < T_OUT ? herm((x - 6) / (T_OUT - 6), b, v * (T_OUT - 6), 0, k * (T_OUT - 6)) : herm((x - T_OUT) / (T_FAR - T_OUT), 0, k * (T_FAR - T_OUT), Math.log(DFAR), 0);
  return Math.exp(l);
}

export class Voyage {
  constructor(startMs) {
    this.voyage = true; this.t0 = startMs; this.az = 0; this.up = 0; // point de vue choisi au doigt, autour de la Terre
    const e = A.HelioVector('Earth', A.MakeTime(new Date(startMs + T_OUT * MONTH))), v = new THREE.Vector3(e.x, e.y, e.z);
    this.lon = Math.atan2(v.dot(EY), v.dot(EX));
  }
  turn(az, up) { this.az += az; this.up = Math.max(-2.4, Math.min(1.5, this.up + up)); }
  timeOf(months) { return this.t0 + months * MONTH; }

  at(date) {
    const D = distAt((date.getTime() - this.t0) / MONTH), l = Math.log(D);
    // de plus en plus vers le haut
    const el = (6 + 48 * smooth(l, Math.log(1.2), Math.log(DFAR))) * RAD;
    const dir = EX.clone().multiplyScalar(Math.cos(this.lon) * Math.cos(el)).addScaledVector(EY, Math.sin(this.lon) * Math.cos(el)).addScaledVector(EN, Math.sin(el));
    // près de la Terre on l'accompagne ; plus loin, la trajectoire est rapportée au Soleil
    const s = A.GeoVector('Sun', A.MakeTime(date), true), w = smooth(l, Math.log(0.6), Math.log(4));
    const P = new THREE.Vector3(s.x, s.y, s.z).multiplyScalar(w).addScaledVector(dir, D);
    if (this.az || this.up) {
      const r = P.length(), la = Math.asin(Math.max(-1, Math.min(1, P.dot(EN) / r))), lo = Math.atan2(P.dot(EY), P.dot(EX)) + this.az;
      const b = Math.max(-1.54, Math.min(1.54, la + this.up)); this.up = b - la;
      P.copy(EX).multiplyScalar(r * Math.cos(b) * Math.cos(lo)).addScaledVector(EY, r * Math.cos(b) * Math.sin(lo)).addScaledVector(EN, r * Math.sin(b));
    }
    const f = P.clone().negate().normalize(), r = new THREE.Vector3().crossVectors(f, EN).normalize(), u = new THREE.Vector3().crossVectors(r, f);
    const inv = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, u, f.clone().negate())).invert();
    this.info = { sun: Math.hypot(P.x - s.x, P.y - s.y, P.z - s.z), earth: P.length() };
    return { observerEqj: { x: P.x, y: P.y, z: P.z }, toWorld: (v) => new THREE.Vector3(v.x, v.y, v.z).applyQuaternion(inv) };
  }
}

// trajectoires : derrière chaque planète, les deux derniers tiers de son orbite, lumineux à la planète et s'estompant
const ORB = [['Mercury', 87.97, 0xb9b2a8], ['Venus', 224.7, 0xffe3a0], ['Earth', 365.256, 0x5fb0ff], ['Mars', 686.98, 0xff7a4a],
  ['Jupiter', 4332.6, 0xf0c090], ['Saturn', 10759.2, 0xf2dc8c], ['Uranus', 30688.5, 0x8fe8e8], ['Neptune', 60182, 0x5b7cff]];
const N = 200, TAB = 360, R = 600;

// relief (casque) : le système solaire est une maquette dont le Soleil est à « base » mètres de l'observateur, toutes les
// distances étant à l'échelle ; ce qui passe tout près est retenu à 0,6 × base pour ne pas faire loucher
// (de très loin, tout serait presque à la même distance : le relief est accentué jusqu'à 3 fois)
export const depthOf = (au, sunAu, base) => base * Math.hypot((au / Math.max(1e-6, sunAu)) ** (1 + 2 * smooth(sunAu, 20, 150)), 0.6);

export const NEAR_KM = 6e7; // en deçà, la Lune est visible à côté de la Terre

export class Trails {
  constructor(endMs) {
    this.moon = new Float64Array(180);
    this.end = endMs / 86400e3;
    // une révolution complète, tabulée jusqu'à la fin du voyage
    this.tab = ORB.map(([name, per]) => {
      const a = new Float64Array(TAB * 3);
      for (let i = 0; i < TAB; i++) { const h = A.HelioVector(name, A.MakeTime(new Date((this.end - per * (1 - i / TAB)) * 86400e3))), v = eqToLocal(h); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; }
      return a;
    });
    const n = (ORB.length + 1) * (N + 1); // + la Lune autour de la Terre
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array((n + 1) * 4), 4, 1); this.buf.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aA', new THREE.InterleavedBufferAttribute(this.buf, 4, 0));
    g.setAttribute('aB', new THREE.InterleavedBufferAttribute(this.buf, 4, 4));
    const col = new Float32Array(n * 3), c = new THREE.Color();
    for (let i = 0; i < n; i++) c.set((ORB[Math.floor(i / (N + 1))] || [0, 0, 0xd8d8e0])[2]).toArray(col, i * 3);
    g.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3));
    g.instanceCount = n - 1;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uView: { value: new THREE.Vector2(1, 1) }, uW: { value: 2.6 } },
      vertexShader: /* glsl */`
        attribute vec4 aA, aB; attribute vec3 aCol; uniform vec2 uView; uniform float uW; varying vec4 vC; varying float vS;
        void main() {
          vec4 a = projectionMatrix * modelViewMatrix * vec4(aA.xyz, 1.0), b = projectionMatrix * modelViewMatrix * vec4(aB.xyz, 1.0);
          float e = 0.05;
          vS = position.y;
          if (aA.w < 0.0 || aB.w < 0.0 || (a.w < e && b.w < e)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vC = vec4(0.0); return; }
          if (a.w < e) a = mix(b, a, (b.w - e) / (b.w - a.w)); else if (b.w < e) b = mix(a, b, (a.w - e) / (a.w - b.w)); // passe derrière l'observateur
          vec2 d = (b.xy / b.w - a.xy / a.w) * uView; float L = length(d); d = L > 1e-6 ? d / L : vec2(1.0, 0.0);
          vec4 p = position.x < 0.5 ? a : b; float k = position.x < 0.5 ? aA.w : aB.w;
          p.xy += vec2(-d.y, d.x) * position.y * uW * (0.55 + 0.45 * k) / uView * 2.0 * p.w;
          gl_Position = p; vC = vec4(aCol, k);
        }`,
      fragmentShader: /* glsl */`varying vec4 vC; varying float vS; void main() { float s = 1.0 - smoothstep(0.35, 1.0, abs(vS)); gl_FragColor = vec4(vC.rgb * vC.a * s, 1.0); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6.8;
  }

  update(sky, vw, vh, px, base = 0) {
    const S = sky.bodies.Sun; if (!S) return;
    const day = sky.time.date.getTime() / 86400e3, o = this.buf.array;
    const sun = S.local.clone().multiplyScalar(S.distKm / AU_KM);
    const dS = S.distKm / AU_KM;
    const w = [0, 0, 0, 0], at = [0, 0, 0];
    const look = (T, x) => { // interpolation cubique dans la table
      x = ((x % 1) + 1) % 1 * TAB; const i = Math.floor(x), f = x - i, f2 = f * f, f3 = f2 * f;
      w[0] = (-f3 + 2 * f2 - f) / 2; w[1] = (3 * f3 - 5 * f2 + 2) / 2; w[2] = (-3 * f3 + 4 * f2 + f) / 2; w[3] = (f3 - f2) / 2;
      at[0] = at[1] = at[2] = 0;
      for (let k = 0; k < 4; k++) { const j = ((i + k - 1 + TAB) % TAB) * 3; at[0] += w[k] * T[j]; at[1] += w[k] * T[j + 1]; at[2] += w[k] * T[j + 2]; }
    };
    let q = 0;
    ORB.forEach(([name, per], n) => {
      const b = sky.bodies[name], T = this.tab[n], x0 = (day - this.end) / per;
      look(T, x0);
      // la tête du tracé est exactement sur la planète
      const h = b ? b.local.clone().multiplyScalar(b.distKm / AU_KM).sub(sun) : null;
      const dx = h ? h.x - at[0] : 0, dy = h ? h.y - at[1] : 0, dz = h ? h.z - at[2] : 0;
      for (let i = 0; i <= N; i++) {
        const u = (i / N) ** 2.5, c = Math.exp(-u * 12);
        look(T, x0 - u * 2 / 3);
        const x = at[0] + dx * c + sun.x, y = at[1] + dy * c + sun.y, z = at[2] + dz * c + sun.z, h3 = Math.max(1e-12, Math.hypot(x, y, z)), k = (base ? depthOf(h3, dS, base) : R) / h3;
        o[q++] = x * k; o[q++] = y * k; o[q++] = z * k; o[q++] = b ? (1 - u) ** 1.2 : -1;
      }
      // coupure entre deux planètes : le dernier point (transparent) n'est pas relié au suivant
      o[q - 1] = -1;
    });
    // Lune : tracé rapporté à la Terre, seulement quand on en est proche
    const E = sky.bodies.Earth, L = sky.bodies.Moon, show = E && L && E.distKm < NEAR_KM, M = 60;
    if (show) {
      const c = E.local.clone().multiplyScalar(E.distKm / AU_KM);
      for (let i = 0; i < M; i++) { const g = eqToLocal(A.GeoMoon(A.MakeTime(new Date((day - 27.32 * i / M) * 86400e3)))); this.moon[i * 3] = g.x; this.moon[i * 3 + 1] = g.y; this.moon[i * 3 + 2] = g.z; }
      for (let i = 0; i <= N; i++) {
        const u = i / N * 2 / 3 * M, j = Math.floor(u), f = u - j, f2 = f * f, f3 = f2 * f, m = this.moon, p = [0, 0, 0];
        const W = [(-f3 + 2 * f2 - f) / 2, (3 * f3 - 5 * f2 + 2) / 2, (-3 * f3 + 4 * f2 + f) / 2, (f3 - f2) / 2];
        for (let k = 0; k < 4; k++) { const e = ((j + k - 1 + M) % M) * 3; p[0] += W[k] * m[e]; p[1] += W[k] * m[e + 1]; p[2] += W[k] * m[e + 2]; }
        const x = p[0] + c.x, y = p[1] + c.y, z = p[2] + c.z, h3 = Math.max(1e-12, Math.hypot(x, y, z)), k = (base ? depthOf(h3, dS, base) : R) / h3;
        o[q++] = x * k; o[q++] = y * k; o[q++] = z * k; o[q++] = (1 - i / N) ** 1.2;
      }
    } else for (let i = 0; i <= N; i++) { q += 3; o[q++] = -1; }
    this.buf.needsUpdate = true;
    const U = this.mesh.material.uniforms; U.uView.value.set(vw, vh); U.uW.value = 1.3 * px;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
