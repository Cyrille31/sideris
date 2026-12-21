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

const frag = /* glsl */ `
uniform float uTime;
uniform float uAlpha;
uniform float uLow;
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int k = 0; k < 4; k++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}
void main() {
  vec3 d = normalize(vDir);
  float el = degrees(asin(clamp(d.y, -1.0, 1.0)));
  float az = atan(d.x, -d.z);            // 0 = nord, + vers l'est
  float edge = smoothstep(1.95, 1.2, abs(az));
  if (edge <= 0.0 || el < -2.0) discard;
  float t = uTime;
  float x = az;
  // grands plis du rideau : dérive lente (minutes)
  float fold = fbm(vec2(x * 1.3 + t * 0.0035, t * 0.0011));
  // bas de l'arc : plus haut au nord, plus bas vers l'est et l'ouest (arc lointain vu en perspective)
  float base = uLow + 6.0 * cos(az * 0.85) + 16.0 * (fold - 0.5) + 4.0 * (fbm(vec2(x * 6.0 + t * 0.012, 3.3)) - 0.5);
  float h = el - base;
  float lower = smoothstep(-1.2, 0.6, h);               // bord inférieur net
  float vertical = exp(-max(h, 0.0) / 13.0);
  // rideaux : plis vus par la tranche plus brillants
  float curtain = fbm(vec2(x * 4.0 + 2.5 * fold + t * 0.006, 1.7 + t * 0.002));
  curtain = smoothstep(0.32, 0.78, curtain);
  // rayons verticaux qui scintillent (secondes)
  float rays = noise(vec2(x * 140.0 + 8.0 * fold, t * 0.28));
  rays = 0.4 + 0.6 * pow(rays, 1.4);
  float rays2 = noise(vec2(x * 320.0 - 5.0 * fold, t * 0.55 + 3.0));
  rays *= 0.75 + 0.25 * rays2;
  // pulsations lentes de luminosité
  float puls = 0.7 + 0.3 * sin(t * 0.45 + x * 7.0 + fold * 6.0);
  // bord inférieur plus vif (comme les vraies aurores)
  float rim = 1.0 + 1.6 * exp(-max(h, 0.0) / 2.2);
  float I = lower * vertical * curtain * rays * puls * edge * rim;
  vec3 green = vec3(0.22, 1.0, 0.45);
  vec3 red = vec3(0.85, 0.12, 0.38);
  float redAmt = smoothstep(9.0, 28.0, h);
  vec3 col = mix(green, red, redAmt * 0.85) * I;
  // liseré rose-violet au bas des rideaux les plus actifs
  col += vec3(0.75, 0.15, 0.55) * smoothstep(1.4, -0.4, h) * lower * curtain * rays * 0.6 * edge;
  // lueur diffuse au-dessus (rouge en altitude)
  float glow = smoothstep(-2.0, 5.0, h) * exp(-max(h, 0.0) / 28.0) * smoothstep(0.25, 0.7, fbm(vec2(x * 2.0 - t * 0.002, 5.0))) * edge;
  col += (vec3(0.55, 0.08, 0.22) * smoothstep(12.0, 32.0, h) + green * 0.18) * glow * 0.45;
  gl_FragColor = vec4(col * uAlpha * 1.5, 1.0);
}`;

export class Aurora {
  constructor() {
    // bande de sphère : élévation -3° .. 70°, tout l'azimut (le shader ne garde que le nord)
    const g = new THREE.SphereGeometry(SKY_R * 0.92, 192, 48, 0, Math.PI * 2, (20 / 180) * Math.PI, (73 / 180) * Math.PI);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: true,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: Math.random() * 1000 }, uAlpha: { value: 0 }, uLow: { value: 4 } },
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
    this.t = ((this.t % 20000) + 20000) % 20000;
    this.mat.uniforms.uTime.value = this.t;
    this.mat.uniforms.uAlpha.value = a;
  }
}
