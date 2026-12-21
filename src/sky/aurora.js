// Aurore boréale : rideaux lumineux vers le nord, animés au rythme du temps simulé
// (plis qui dérivent en quelques minutes, rayons qui scintillent en quelques secondes ; en accéléré quand
// le temps défile vite). Repère « monde » (horizon) : x = est, y = haut, -z = nord.
import * as THREE from 'three';
import { SKY_R } from './stars.js';

const vert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// Rendu volumique : on suit le rayon de vue à travers la couche aurorale (90 à 330 km d'altitude, Terre ronde)
// et on additionne la lumière émise couche par couche. Les rideaux sont des nappes verticales (alignées sur le
// champ magnétique) le long de lignes ondulées au nord : vus en perspective, leurs rayons convergent vers le
// haut, ils s'arquent au-dessus de l'horizon et semblent plus brillants quand on les voit par la tranche.
// Couleurs selon l'altitude : vert (oxygène, 557,7 nm) de 100 à 200 km, rouge (630 nm) au-dessus, liseré
// rose-violet (azote) au bas des rideaux actifs.
const frag = /* glsl */ `
uniform float uTime;   // secondes (temps simulé)
uniform float uAlpha;
uniform float uSeed;
uniform float uAct[3];
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
const float RE = 6371.0;
// distance le long du rayon jusqu'à l'altitude h (observateur au sol, direction d)
float tAt(float dy, float h) { float b = RE * dy; float R = RE + h; return -b + sqrt(b * b + R * R - RE * RE); }

// ligne au sol d'un rideau (z vers le nord, km) en fonction de x (est), et abscisse « déformée » sx
float sxOf(float x, float z, float fk, float t) { return x + 25.0 * sin(z * 0.02 + t * 0.07 + fk); }
float zcOf(float sx, float fk, float t) {
  float z0 = 230.0 + fk * 260.0 + 60.0 * sin(uSeed + fk * 2.1);
  // grandes ondulations qui dérivent (minutes), vagues qui courent le long du rideau
  return z0 + 220.0 * (noise(vec2(sx * 0.0045 + t * 0.0012 + fk * 7.0, fk)) - 0.5)
            + 80.0 * (noise(vec2(sx * 0.013 - t * 0.004, fk + 3.0)) - 0.5)
            + 9.0 * sin(sx * 0.045 - t * 0.35 + fk * 4.0);
}

void main() {
  vec3 d = normalize(vDir);
  if (d.y < -0.02 || d.z > 0.45) discard;   // (rien vers le sud)
  float southFade = smoothstep(0.45, 0.1, d.z);
  float dy = max(d.y, 0.0);
  float hz = max(length(d.xz), 1e-4);
  float hx = d.x / hz, hn = -d.z / hz;      // direction horizontale du regard (est, nord)
  float t = uTime;
  // portion du rayon dans la couche aurorale (90 à 330 km), en distance au sol
  float s0 = tAt(dy, 90.0) * hz, s1 = min(tAt(dy, 330.0) * hz, 1700.0);
  if (s0 > 1700.0) discard;
  float farFade = smoothstep(1700.0, 1300.0, s0);
  vec3 col = vec3(0.0);
  // Les rideaux sont des nappes verticales minces : on cherche où le rayon les traverse (changement de signe
  // de z - zc(x) le long du rayon), puis on calcule la lumière émise à l'altitude de ce point.
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    if (uAct[k] < 0.02) continue;
    const int M = 28;
    float sp = s0;
    float fp = sp * hn - zcOf(sxOf(sp * hx, sp * hn, fk, t), fk, t);
    for (int i = 1; i <= M; i++) {
      float sc = s0 + (s1 - s0) * float(i) / float(M);
      float fc = sc * hn - zcOf(sxOf(sc * hx, sc * hn, fk, t), fk, t);
      if (fp * fc <= 0.0) {
        float sx0 = sp + (sc - sp) * fp / (fp - fc);   // point de traversée
        float x = sx0 * hx, z = sx0 * hn;
        float sx = sxOf(x, z, fk, t);
        float tt = sx0 / hz;
        float h = sqrt(pow(tt * dy + RE, 2.0) + tt * tt * hz * hz) - RE;
        // pente du rideau : vu par la tranche, il paraît plus lumineux
        float g = (zcOf(sx + 2.0, fk, t) - zcOf(sx - 2.0, fk, t)) / 4.0;
        vec2 nrm = normalize(vec2(-g, 1.0));
        float cosi = abs(dot(vec2(hx, hn) * hz, nrm));
        float edge = 1.0 / max(cosi, 0.25);
        // rayons (1 à 5 km) qui scintillent et glissent le long du rideau ; tronçons qui s'allument
        float r = noise(vec2(sx * 0.32 + t * 0.6, t * 0.9 + fk * 11.0));
        float r2 = noise(vec2(sx * 1.1 - t * 1.4, fk * 5.0));
        float rays = 0.15 + 0.85 * r * r * (0.6 + 0.4 * r2);
        float seg = smoothstep(0.28, 0.7, noise(vec2(sx * 0.006 - t * 0.003, fk * 9.0 + 2.0)));
        float bottom = 100.0 + 10.0 * sin(sx * 0.02 + fk) - 7.0 * uAct[k] + 6.0 * (noise(vec2(sx * 0.08, t * 0.05)) - 0.5);
        float hb = h - bottom;
        float lower = smoothstep(-2.5, 1.5, hb);               // bord inférieur net
        float green = exp(-max(hb, 0.0) / (60.0 + 50.0 * r)) * lower * (0.45 + 1.3 * exp(-max(hb, 0.0) / 14.0)); // bas du rideau plus vif
        float red = smoothstep(140.0, 220.0, h) * exp(-max(h - 220.0, 0.0) / 80.0) * (0.5 + 0.5 * seg);
        float purple = smoothstep(-2.5, 0.0, hb) * smoothstep(7.0, 1.0, hb) * smoothstep(0.5, 0.9, uAct[k]);
        vec3 e = vec3(0.16, 1.0, 0.42) * green * rays + vec3(0.9, 0.12, 0.28) * red * 0.12 + vec3(0.8, 0.15, 0.7) * purple * rays * 0.8;
        col += e * seg * uAct[k] * edge;
      }
      sp = sc; fp = fc;
    }
  }
  // extinction près de l'horizon
  float air = exp(-0.1 / max(dy + 0.02, 0.02));
  col *= air * 1.4 * southFade * farFade;
  col = col / (1.0 + 0.4 * col);
  gl_FragColor = vec4(col * uAlpha, 1.0);
}`;

export class Aurora {
  constructor() {
    // bande de sphère : élévation -2° .. 80°, tout l'azimut
    const g = new THREE.SphereGeometry(SKY_R * 0.92, 192, 48, 0, Math.PI * 2, (10 / 180) * Math.PI, (82 / 180) * Math.PI);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: true,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: Math.random() * 1000 }, uAlpha: { value: 0 }, uSeed: { value: Math.random() * 6.28 }, uAct: { value: [1, 0.8, 0.6] } },
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.renderOrder = 2;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.t = Math.random() * 1000;
  }

  // dtSim : secondes de temps simulé écoulées depuis l'image précédente ; sunAltDeg : hauteur du Soleil
  update(on, dtSim, sunAltDeg) {
    const night = THREE.MathUtils.smoothstep(-sunAltDeg, 4, 12); // invisible de jour, pleine à -12°
    const a = on ? night : 0;
    this.mesh.visible = a > 0.01;
    if (!this.mesh.visible) return;
    // (saut de date : on ne fait pas défiler des heures d'un coup)
    if (Number.isFinite(dtSim)) this.t += Math.abs(dtSim) > 7200 ? 0 : dtSim;
    this.t = ((this.t % 50000) + 50000) % 50000;
    this.mat.uniforms.uTime.value = this.t;
    // activité de chaque rideau : calme, puis sursauts (sous-orages) de quelques minutes
    const A = this.mat.uniforms.uAct.value;
    for (let k = 0; k < 3; k++) {
      const u = this.t / 240 + k * 1.7;
      const v = 0.5 + 0.25 * Math.sin(u) + 0.25 * Math.sin(u * 2.31 + 1.3);
      A[k] = (0.35 + 0.65 * THREE.MathUtils.smoothstep(v, 0.35, 0.85)) * (1 - 0.2 * k);
    }
    this.mat.uniforms.uAlpha.value = a;
  }
}
