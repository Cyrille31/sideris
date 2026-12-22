// Soleil simulé : photosphère (assombrissement centre-bord, granulation, taches solaires et facules),
// chromosphère, protubérances et couronne (visible à la totalité d'une éclipse).
// Les taches sont tirées au sort jour par jour (reproductible : la même date donne les mêmes taches),
// suivent le cycle d'activité de 11 ans (cycle 25, maximum vers 2025) et la loi « papillon » (hautes
// latitudes en début de cycle, proches de l'équateur à la fin), vivent de quelques jours à quelques semaines
// et tournent avec la rotation différentielle du Soleil (25 jours à l'équateur, plus lent vers les pôles).
import * as THREE from 'three';
import { radecToLocal } from '../astro.js';
import { state } from '../state.js';

const D2R = Math.PI / 180;
const NSPOT = 40;
const NPROM = 16;

const NOISE = /* glsl */ `
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise2(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), u.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), u.x), u.y); }
float fbm2(vec2 p) { float v = 0.0, a = 0.5; for (int k = 0; k < 5; k++) { v += a * noise2(p); p = p * 2.07 + vec2(3.1, 1.7); a *= 0.5; } return v; }
`;

const discVS = /* glsl */ `
varying vec3 vN; varying vec3 vP; varying vec3 vL; varying vec3 vC;
void main() {
  vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vL = position;
  vC = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  gl_Position = projectionMatrix * (modelViewMatrix * vec4(position, 1.0));
}`;

const discFS = /* glsl */ `
uniform vec4 uSpots[${NSPOT}];
uniform vec4 uSpots2[${NSPOT}];
uniform vec3 uPole;
uniform float uT;      // heures (temps simulé), pour la granulation
uniform float uPx;     // rayon du disque en pixels
uniform float uBright; uniform float uCres;
uniform sampler2D uImg; uniform float uImgOn; uniform float uImgK; uniform float uImgNorm; uniform vec3 uPoleW;
varying vec3 vN; varying vec3 vP; varying vec3 vL; varying vec3 vC;
${NOISE}
void main() {
  vec3 n = normalize(vN);
  vec3 V = normalize(cameraPosition - vP);
  float mu = clamp(dot(n, V), 0.0, 1.0);
  // assombrissement centre-bord (et rougissement vers le bord)
  float I = 0.15 + 0.85 * pow(mu, 0.7);
  vec3 col = mix(vec3(1.0, 0.6, 0.3), vec3(1.0, 0.965, 0.9), pow(mu, 0.35));
  // granulation (cellules de ~1000 km, renouvelées en ~10 min) et supergranulation ; visibles quand on zoome
  vec3 q = normalize(vL);
  float gAmp = smoothstep(60.0, 500.0, uPx);
  float gr = noise3(q * 520.0 + vec3(uT * 4.0, 0.0, uT * 2.5));
  gr = gr * 0.65 + 0.35 * noise3(q * 1100.0 - vec3(0.0, uT * 5.0, 0.0));
  float sg = noise3(q * 38.0 + uT * 0.02);
  float tex = 1.0 + gAmp * (0.22 * (gr - 0.5) + 0.06 * (sg - 0.5));
  // taches : ombre (umbra) irrégulière, parfois fragmentée, pénombre à filaments radiaux ; facules autour
  float f = 1.0, fac = 0.0;
  for (int i = 0; i < ${NSPOT}; i++) {
    vec4 s = uSpots[i];
    if (s.w <= 0.0) continue;
    float c = dot(q, s.xyz);
    if (c < 0.96) continue;
    float r = s.w;
    vec3 t = q - s.xyz * c;
    float a = length(t);
    if (a > r * 3.0) continue;
    vec4 k = uSpots2[i];                 // graine, allongement est-ouest, part de l'ombre, pore
    fac += 0.4 * (1.0 - mu) * smoothstep(r * 3.0, r * 1.1, a) * (0.5 + 0.5 * noise3(q * 260.0 + k.x));
    if (a > r * 1.6) continue;
    vec3 ex = normalize(cross(uPole, s.xyz)); vec3 ny = cross(s.xyz, ex);
    vec2 xy = vec2(dot(t, ex) / k.y, dot(t, ny)) / r;
    float rho = length(xy);
    vec2 dir = xy / max(rho, 1e-5);
    // contour irrégulier (plusieurs échelles)
    float R = 1.0 + 0.55 * (noise3(vec3(dir * 1.3, k.x)) - 0.5) + 0.25 * (noise3(vec3(dir * 3.5, k.x + 7.0)) - 0.5);
    float rr = rho / R;
    if (rr > 1.25) continue;
    // ombre : noyaux irréguliers, parfois séparés par des ponts lumineux
    float uf = k.z * (0.7 + 0.65 * noise3(vec3(xy * 2.2, k.x + 3.0)));
    float umb = smoothstep(uf * 1.08, uf * 0.88, rho);
    float val;
    if (k.w > 0.5) {
      // pore : petite tache sombre sans pénombre
      val = mix(1.0, 0.3, smoothstep(1.05, 0.7, rr));
    } else {
      float fil = noise3(vec3(dir * 16.0, k.x + rr * 1.2)) * 0.7 + 0.3 * noise3(vec3(dir * 40.0, k.x - rr));
      float pen = mix(0.5 + 0.28 * fil, 1.0, smoothstep(0.9, 1.1, rr));
      val = mix(pen, 0.13 + 0.05 * noise3(vec3(xy * 9.0, k.x)), umb);
    }
    f = min(f, val);
  }
  vec3 outc = col * I * tex * f * uBright + vec3(1.0, 0.95, 0.85) * fac * I;
  // l'ombre des taches est plus rouge (plus froide)
  outc *= mix(vec3(1.0, 0.82, 0.7), vec3(1.0), smoothstep(0.2, 0.7, f));
  // vraie image (NASA SDO/HMI, lumière visible), nord solaire en haut, telle que vue de la Terre
  if (uImgOn > 0.0) {
    vec3 Vc = normalize(cameraPosition - vC);
    vec3 Np = normalize(uPoleW - dot(uPoleW, Vc) * Vc);
    vec3 Ep = cross(Np, Vc);
    vec2 uv = 0.5 + vec2(dot(n, Ep), dot(n, Np)) * uImgK;
    float lum = dot(texture2D(uImg, uv).rgb, vec3(0.299, 0.587, 0.114)) * uImgNorm;
    vec3 tint = mix(vec3(1.0, 0.62, 0.32), vec3(1.0, 0.965, 0.9), smoothstep(0.15, 0.8, lum));
    outc = mix(outc, tint * lum * uBright, uImgOn);
  }
  gl_FragColor = vec4(mix(outc, outc * 1.5 + vec3(0.75, 0.68, 0.52), uCres), 1.0); // éclipse partielle : le mince croissant reste éblouissant
}`;

const haloVS = /* glsl */ `
uniform vec3 uPoleW;
varying vec2 vQ;
void main() {
  vQ = position.xy;
  // panneau toujours face à l'observateur, son axe +y tourné vers le pôle nord solaire
  vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float R = length(modelMatrix[0].xyz);
  vec3 pv = mat3(viewMatrix) * uPoleW;
  vec2 up = length(pv.xy) > 1e-4 ? normalize(pv.xy) : vec2(0.0, 1.0);
  vec2 rt = vec2(up.y, -up.x);
  c.xy += (position.x * rt + position.y * up) * R;
  gl_Position = projectionMatrix * c;
}`;

const haloFS = /* glsl */ `
uniform float uT;       // heures
uniform float uCorona;  // 0..1 (totalité d'une éclipse)
uniform float uProm;    // visibilité des protubérances
uniform float uSeed;
uniform vec4 uPr[${NPROM}]; uniform vec4 uPr2[${NPROM}];
varying vec2 vQ;        // en rayons solaires ; +y = pôle nord solaire projeté
${NOISE}
float adiff(float a, float b) { return mod(a - b + 3.14159265, 6.2831853) - 3.14159265; }
// un « casque » : large à la base, qui se resserre en un long jet fin (ang, demi-largeur, courbure, éclat)
vec2 streamer(float th, float r, vec4 s) {
  float h = r - 1.0;
  float d = adiff(th, s.x + s.z * h / r);
  float w = s.y * (0.16 + 0.84 * exp(-h * h / 0.7));
  float e = abs(d) / w;
  return vec2(exp(-e * e * 1.4) * s.w, d / w);
}
// couronne solaire : jets en casque près de l'équateur, plumes fines aux pôles, filaments, boucles au pied des jets
vec3 corona(vec2 q, float r, float th) {
  float h = r - 1.0;
  float S = 0.0, warp = 0.0, loops = 0.0;
  for (int k = 0; k < 6; k++) {
    vec4 s = k == 0 ? vec4(1.18, 0.42, 0.16, 1.0) : k == 1 ? vec4(1.92, 0.36, -0.10, 0.85) : k == 2 ? vec4(4.36, 0.46, 0.14, 1.0)
           : k == 3 ? vec4(5.12, 0.34, -0.20, 0.8) : k == 4 ? vec4(0.52, 0.20, 0.10, 0.75) : vec4(3.72, 0.22, -0.08, 0.5);
    vec2 a = streamer(th, r, s);
    S += a.x;
    warp += a.y * s.y * exp(-a.y * a.y * 0.8) * smoothstep(0.0, 1.4, h) * 0.6;    // les filaments convergent vers l'axe du jet
    float e = length(vec2(a.y * 1.15, h / 0.42));                                 // boucles magnétiques emboîtées
    loops += s.w * exp(-e * e * 1.6) * (0.5 + 0.5 * sin(e * 26.0 + 3.0 * noise2(vec2(a.y * 3.0 + float(k) * 7.0, h * 6.0))));
  }
  float t2 = th + warp + 0.05 * (noise2(vec2(r * 1.7, uSeed)) - 0.5);
  vec2 u = vec2(cos(t2), sin(t2));
  // filaments radiaux, de plus en plus fins ; (bruit pris sur un cercle : pas de couture)
  float f1 = noise3(vec3(u * 7.0, h * 0.5 + uSeed));
  float f2 = noise3(vec3(u * 21.0, h * 0.7 + 5.0));
  float f3 = noise3(vec3(u * 58.0, h * 0.9 + 9.0));
  float f4 = noise3(vec3(u * 130.0, h * 1.2 + 14.0));
  float fil = 0.34 * f1 + 0.3 * f2 + 0.22 * f3 + 0.14 * f4;
  fil = mix(1.0, smoothstep(0.24, 0.78, fil) * 1.75, smoothstep(0.0, 0.35, h) * 0.8 + 0.12);
  float pol = pow(abs(cos(th)), 5.0);
  float plume = pol * pow(0.5 * f3 + 0.5 * f2, 2.0) * 2.2 * exp(-h * 0.95);
  float body = 0.95 * pow(r, -7.0) + 0.34 * pow(r, -2.6) * fil * (0.45 + 0.55 * min(S, 1.0));
  float jets = S * fil * (0.62 * exp(-h * 1.05) + 0.16 * pow(r, -1.3));
  float c = (body + jets + 0.42 * plume + 0.22 * loops * smoothstep(0.02, 0.1, h)) * smoothstep(4.95, 2.6, r);
  c = 1.0 - exp(-1.75 * c);                                                        // éclat comprimé : le détail reste visible près du bord
  return mix(vec3(0.80, 0.86, 1.0), vec3(1.0, 0.99, 0.97), c) * c;
}
void main() {
  float r = length(vQ);
  if (r < 0.998 || r > 4.95 || (uCorona <= 0.0 && r > 3.2)) discard;
  float th = atan(vQ.x, vQ.y);           // 0 = pôle nord
  float h = r - 1.0;
  vec3 col = vec3(0.0);
  // chromosphère : liseré rose
  col += vec3(1.0, 0.28, 0.38) * exp(-h / 0.006) * 0.9 * uProm;
  // protubérances (calculées en JS : angle au bord, largeur, hauteur, intensité ; type, graine, base, âge)
  for (int k = 0; k < ${NPROM}; k++) {
    vec4 a = uPr[k]; if (a.w <= 0.0) continue;
    vec4 b = uPr2[k];
    float d = th - a.x; d = mod(d + 3.14159265, 6.2831853) - 3.14159265;
    float x = d / a.y;
    float y = (h - b.z) / a.z;            // hauteur au-dessus de la base, en hauteurs de la protubérance
    if (abs(x) > 2.2 || y < -0.05 || y > 4.5) continue;
    float P = 0.0;
    if (b.x < 0.5) {
      // calme : haie de gaz à contour irrégulier, fils verticaux, matière qui retombe lentement
      float top = (0.45 + 0.75 * fbm2(vec2(x * 2.4 + b.y, uT * 0.03))) * exp(-x * x * 0.9);
      float env = smoothstep(top, top * 0.35, y) * smoothstep(-0.05, 0.08, y) * exp(-x * x * 0.6);
      vec2 qq = vec2(x * 3.0 + b.y, y * 2.4 + uT * 0.12);          // la matière retombe lentement
      float clumps = fbm2(qq) * 0.7 + 0.3 * fbm2(qq * 2.7 + 5.0);
      float threads = noise2(vec2(x * a.y * 260.0 + b.y, y * 1.2 + uT * 0.5));
      float gaps = smoothstep(0.15, 0.45, noise2(vec2(x * 3.5 + b.y * 2.0, 0.5))) * smoothstep(0.5, 0.0, y) + smoothstep(0.0, 0.5, y);
      P = env * smoothstep(0.3, 0.62, clumps) * (0.7 + 0.3 * threads) * mix(0.35, 1.0, gaps);
    } else if (b.x < 1.5) {
      // arche de boucles : arcs emboîtés, matière qui s'écoule le long des boucles
      float e = length(vec2(x, y * 1.05));
      float ang = atan(y, x);
      for (int j = 0; j < 3; j++) {
        float rj = 0.45 + 0.22 * float(j) + 0.05 * sin(uT * 0.4 + b.y + float(j));
        float band = exp(-pow((e - rj) / 0.07, 2.0));
        float flow = 0.4 + 0.6 * noise2(vec2(ang * 5.0 - uT * 2.0 * (mod(float(j), 2.0) - 0.5), b.y + float(j) * 4.0));
        P += band * flow * step(0.0, y);
      }
      P *= 0.8;
    } else {
      // éruption : bulle torsadée qui monte en accélérant et se dilue
      float pr = b.w;
      float yc = 0.5 + 6.0 * pr * pr;
      float sz = 0.6 + 2.2 * pr;
      vec2 rel = vec2(x / sz, (y - yc) / sz);
      float e = length(rel);
      float tw = noise2(vec2(atan(rel.y, rel.x) * 3.0 + b.y, e * 4.0 - uT * 3.0));
      P = exp(-pow((e - 0.75) / 0.28, 2.0)) * (0.4 + 0.6 * tw);
      // pieds reliés au bord au début
      P += smoothstep(0.35, 0.0, pr) * smoothstep(0.25, 0.0, abs(abs(x) - 0.6)) * smoothstep(yc, 0.0, y) * 0.7;
    }
    col += vec3(1.0, 0.3, 0.36) * P * a.w * 2.0 * uProm;
  }
  // spicules : fine frange au-dessus de la chromosphère
  float spic = smoothstep(0.012, 0.0, h) * (0.5 + 0.5 * noise2(vec2(th * 400.0, uT * 0.3)));
  col += vec3(1.0, 0.3, 0.38) * spic * 0.35 * uProm;
  if (uCorona > 0.0) col += corona(vQ, r, th) * uCorona * (1.0 - 0.85 * clamp(col.r * 1.3, 0.0, 1.0)); // les protubérances roses ressortent sur la couronne
  gl_FragColor = vec4(col, 1.0);
}`;

export class SunRender {
  constructor() {
    this.spots = Array.from({ length: NSPOT }, () => new THREE.Vector4(0, 0, 1, 0));
    this.spots2 = Array.from({ length: NSPOT }, () => new THREE.Vector4(0, 1, 0.4, 0));
    this.proms = Array.from({ length: NPROM }, () => new THREE.Vector4(0, 0.1, 0.1, 0));
    this.proms2 = Array.from({ length: NPROM }, () => new THREE.Vector4(0, 0, 0, 0));
    this.disc = new THREE.ShaderMaterial({
      vertexShader: discVS, fragmentShader: discFS, transparent: true,
      uniforms: { uSpots: { value: this.spots }, uSpots2: { value: this.spots2 }, uPole: { value: new THREE.Vector3(0, 1, 0) }, uT: { value: 0 }, uPx: { value: 1 }, uBright: { value: 1 }, uCres: { value: 0 },
        uImg: { value: null }, uImgOn: { value: 0 }, uImgK: { value: 0.234 }, uImgNorm: { value: 1 }, uPoleW: { value: new THREE.Vector3(0, 1, 0) } },
    });
    // panneau toujours tourné vers l'observateur, autour du disque : protubérances et couronne
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(9.9, 9.9), new THREE.ShaderMaterial({
      vertexShader: haloVS, fragmentShader: haloFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uCorona: { value: 0 }, uProm: { value: 1 }, uSeed: { value: 3.7 }, uPr: { value: this.proms }, uPr2: { value: this.proms2 }, uPoleW: { value: new THREE.Vector3(0, 1, 0) } },
    }));
    this.halo.renderOrder = 7.2; this.halo.frustumCulled = false;
    this.poleLocal = radecToLocal(286.13, 63.87); // pôle nord du Soleil (J2000)
    // méridien de référence : intersection de l'équateur solaire et de l'équateur céleste
    this.e0 = new THREE.Vector3(0, 1, 0).cross(this.poleLocal).normalize();
    this.e1 = this.poleLocal.clone().cross(this.e0).normalize();
    this.dayCache = -1; this.promDay = -1;
  }

  // Groupes de taches nés entre J-60 et J (tirage reproductible par jour de naissance). La taille de chaque
  // tache est ensuite calculée en continu (croissance rapide, lente décroissance) : en temps accéléré, on
  // les voit tourner avec le Soleil, grossir et se défaire.
  groups(day) {
    if (day === this.dayCache) return this.glist;
    this.dayCache = day;
    const out = [];
    for (let k = day - 60; k <= day; k++) {
      const year = 2000 + k / 365.25;
      const ph = (((year - 2019.9) / 11) % 1 + 1) % 1; // phase du cycle (0 = minimum)
      const act = 0.12 + 0.88 * Math.sin(Math.PI * ph) ** 2;
      const latMean = 30 - 22 * ph;
      let sd = (k * 2654435761) >>> 0;
      const rnd = () => { sd ^= sd << 13; sd >>>= 0; sd ^= sd >>> 17; sd ^= sd << 5; sd >>>= 0; return sd / 4294967296; };
      rnd(); rnd();
      const ng = rnd() < 0.7 * act ? (rnd() < 0.45 * act ? 2 : 1) : 0;
      for (let g = 0; g < ng; g++) {
        const sign = rnd() < 0.5 ? -1 : 1;
        const lat = sign * Math.max(3, latMean + (rnd() - 0.5) * 14) * D2R;
        const lon = rnd() * Math.PI * 2;
        const big = Math.pow(rnd(), 2.2);
        const r0 = (0.006 + 0.034 * big) * (0.6 + 0.4 * act);
        const life = 2 + 55 * big + rnd() * 6;
        const birth = k + rnd();
        // groupe bipolaire : tache de tête (vers l'ouest), suiveuses plus petites et plus éphémères, pores entre les deux
        const spots = [];
        const n = 1 + Math.floor(rnd() * (2 + 5 * big));
        const tilt = sign * (0.05 + 0.15 * rnd()); // loi de Joy : la tête est plus près de l'équateur
        for (let j = 0; j < n; j++) {
          const lead = j === 0;
          const dl = lead ? 0 : -(r0 * (1.2 + 2.2 * rnd()) + 0.004 * j);
          spots.push({ dlat: (lead ? 0 : -dl * tilt) + (rnd() - 0.5) * r0 * 0.8, dlon: dl, k: lead ? 1 : 0.35 + 0.5 * rnd(), lifeK: lead ? 1 : 0.4 + 0.4 * rnd(),
            seed: rnd() * 50, elong: 1 + 0.5 * rnd(), umb: lead ? 0.38 + 0.12 * rnd() : 0.3 + 0.15 * rnd() });
        }
        const np = Math.floor(rnd() * (3 + 6 * big));
        for (let j = 0; j < np; j++) spots.push({ dlat: (rnd() - 0.5) * r0 * 3, dlon: -rnd() * r0 * 4, k: 0.12 + 0.12 * rnd(), lifeK: 0.2 + 0.4 * rnd(), seed: rnd() * 50, elong: 1, umb: 1, pore: true });
        out.push({ lat, lon, r0, life, birth, spots });
      }
    }
    this.glist = out;
    return out;
  }

  // Protubérances nées entre J-12 et J : calmes (haies de gaz qui durent des jours, matière qui retombe,
  // hauteur qui ondule en quelques heures), arches de boucles au-dessus des régions actives, et éruptions
  // (bulle qui monte et s'évanouit en 1 à 4 heures). Elles tournent avec le Soleil : on les voit au bord.
  promList(day) {
    if (day === this.promDay) return this.plist;
    this.promDay = day;
    const out = [];
    for (let k = day - 12; k <= day; k++) {
      const year = 2000 + k / 365.25;
      const ph = (((year - 2019.9) / 11) % 1 + 1) % 1;
      const act = 0.12 + 0.88 * Math.sin(Math.PI * ph) ** 2;
      let sd = ((k + 7919) * 2246822519) >>> 0;
      const rnd = () => { sd ^= sd << 13; sd >>>= 0; sd ^= sd >>> 17; sd ^= sd << 5; sd >>>= 0; return sd / 4294967296; };
      rnd(); rnd();
      const n = Math.floor(rnd() * (1.5 + 4 * act) + 0.6);
      for (let j = 0; j < n; j++) {
        const u = rnd();
        const type = u < 0.55 ? 0 : u < 0.78 ? 1 : 2;
        const polar = type === 0 && rnd() < 0.3;
        const lat = (rnd() < 0.5 ? -1 : 1) * (polar ? 50 + 15 * rnd() : 5 + 35 * rnd()) * D2R;
        const birth = k + rnd();
        const life = type === 0 ? 1 + 9 * rnd() : type === 1 ? 0.3 + 1.2 * rnd() : (1 + 3 * rnd()) / 24;
        out.push({ type, lat, lon: rnd() * Math.PI * 2, birth, life,
          W: type === 0 ? 0.04 + 0.12 * rnd() : type === 1 ? 0.03 + 0.05 * rnd() : 0.03 + 0.04 * rnd(),
          H: type === 0 ? 0.03 + 0.07 * rnd() : type === 1 ? 0.025 + 0.04 * rnd() : 0.04 + 0.04 * rnd(),
          per: 4 + 14 * rnd(), seed: rnd() * 60, I: 0.6 + 0.6 * rnd() });
      }
    }
    this.plist = out;
    return out;
  }

  helio(lat, lon, D, out) {
    const P = this.poleLocal, sl = Math.sin(lat);
    const w = (14.713 - 2.396 * sl * sl - 1.787 * sl ** 4) * D2R; // rotation différentielle (sidérale, °/jour)
    const L = lon + w * D, c = Math.cos(lat);
    return out.copy(this.e0).multiplyScalar(c * Math.cos(L)).addScaledVector(this.e1, c * Math.sin(L)).addScaledVector(P, sl);
  }

  // D : jours depuis J2000 ; rot : rotation repère céleste -> monde ; pxR : rayon du disque en pixels ;
  // sunLocal : direction observateur -> Soleil (repère céleste local)
  update(D, rot, pxR, sunVis, sunLocal) {
    const P = this.poleLocal;
    const v = new THREE.Vector3();
    // taches
    const cand = [];
    for (const g of this.groups(Math.floor(D))) {
      const age = D - g.birth;
      if (age < 0 || age > g.life) continue;
      for (const sp of g.spots) {
        const life = g.life * sp.lifeK;
        if (age > life) continue;
        const grow = Math.min(1, age / (0.12 * life + 0.25));
        const kf = grow * Math.sqrt(Math.max(0, 1 - Math.max(0, age - 0.12 * life) / (0.88 * life)));
        const r = g.r0 * sp.k * kf;
        if (r < 0.0012) continue;
        cand.push({ lat: g.lat + sp.dlat, lon: g.lon + sp.dlon, r, sp });
      }
    }
    cand.sort((a, b) => b.r - a.r);
    for (let i = 0; i < NSPOT; i++) {
      const s = cand[i];
      if (!s) { this.spots[i].w = 0; continue; }
      this.helio(s.lat, s.lon, D, v);
      this.spots[i].set(v.x, v.y, v.z, s.r);
      this.spots2[i].set(s.sp.seed, s.sp.elong, s.sp.umb, s.sp.pore ? 1 : 0);
    }
    // protubérances au bord
    const w = sunLocal ? sunLocal.clone().normalize() : new THREE.Vector3(0, 0, -1);
    const N = P.clone().addScaledVector(w, -P.dot(w)).normalize();
    const Rt = new THREE.Vector3().crossVectors(w, N);
    let m = 0;
    for (const pr of this.promList(Math.floor(D))) {
      if (m >= NPROM) break;
      const age = D - pr.birth;
      if (age < 0 || age > pr.life) continue;
      this.helio(pr.lat, pr.lon, D, v);
      const mu = -v.dot(w); // > 0 : face à nous
      if (Math.abs(mu) > 0.35) continue;
      const pa = Math.atan2(v.dot(Rt), v.dot(N));
      const hb = Math.sqrt(Math.max(0, 1 - mu * mu)) - 1; // base cachée derrière le bord (ou devant le disque)
      const x = age / pr.life;
      let I = pr.I * Math.min(1, x / 0.1) * Math.min(1, (1 - x) / 0.15);
      let H = pr.H;
      if (pr.type === 0) H *= 0.75 + 0.35 * Math.sin((age * 24) / pr.per * 2 * Math.PI + pr.seed); // monte et redescend
      if (pr.type === 2) I = pr.I * Math.min(1, x / 0.05) * Math.max(0, 1 - x) ** 1.5;
      I *= Math.min(1, (0.35 - Math.abs(mu)) / 0.12);
      if (I <= 0.01) continue;
      this.proms[m].set(pa, pr.W, H, I);
      this.proms2[m].set(pr.type, pr.seed, hb, x);
      m++;
    }
    // éclipse totale : la Lune déborde un peu du disque ; quelques protubérances assez hautes pour dépasser
    if (sunVis < 0.01) {
      const day = Math.floor(D), rn = (k) => { const x = Math.sin(day * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
      for (let k = 0; k < 4 && m < NPROM; k++, m++) {
        const side = k % 2 ? 1 : -1;
        this.proms[m].set(side * (0.75 + 1.5 * rn(k)), 0.035 + 0.05 * rn(k + 10), 0.085 + 0.05 * rn(k + 20), 1);
        this.proms2[m].set(k === 1 ? 1 : 0, 60 * rn(k + 30), 0, 0.5);
      }
    }
    for (; m < NPROM; m++) this.proms[m].w = 0;

    const U = this.disc.uniforms;
    U.uPole.value.copy(P);
    const hours = (D % 3650) * 24;
    U.uT.value = hours % 2000;
    U.uPx.value = pxR;
    U.uCres.value = THREE.MathUtils.clamp((0.6 - sunVis) / 0.5, 0, 1);
    const H = this.halo.material.uniforms;
    H.uT.value = hours % 2000;
    H.uCorona.value = THREE.MathUtils.clamp(1 - (sunVis - 0.0005) / 0.004, 0, 1);
    this.poleWorld = (this.poleWorld || new THREE.Vector3()).copy(P).applyMatrix4(rot).normalize();
    U.uPoleW.value.copy(this.poleWorld);
  }

  // ---- vraies images du Soleil (Helioviewer : NASA SDO/HMI depuis 2010, SOHO/MDI de 1996 à 2010) ----
  // ms : date affichée ; want : zoom suffisant et option cochée ; angR : rayon apparent (rad)
  real(ms, want, angR, dt) {
    const U = this.disc.uniforms;
    this.ovWant = want;
    const now = Date.now();
    const ok = want && ms > Date.UTC(1996, 4, 1) && ms < now + 36 * 3600e3;
    const key = ok ? Math.round(Math.min(ms, now - 900e3) / 3600e3) : null; // une image par heure
    if (ok && key !== this.imgKey && !this.loading && !(this.failed && this.failed[key] > now - 600e3)) this.loadReal(key, ms < Date.UTC(2010, 4, 13));
    const target = ok && this.tex && this.texKey === key ? 1 : 0;
    U.uImgOn.value += (target - U.uImgOn.value) * Math.min(1, (dt || 0.016) * 3);
    if (U.uImgOn.value < 0.003) U.uImgOn.value = 0;
    if (this.tex) U.uImgK.value = (angR * 206264.8) / (this.scale * this.size); // rayon solaire dans l'image
    // taches simulées : masquées sous l'image réelle
    return U.uImgOn.value;
  }

  // Sources essayées dans l'ordre : Helioviewer (image de la date), puis, si la date est proche d'aujourd'hui,
  // la dernière image publiée par SDO ; chacune en direct puis via le relais de l'utilisateur s'il en a un
  // (même relais que pour les avions : tools/relais-avions-worker.js, qui accepte aussi ?url=…).
  loadReal(key, soho) {
    this.imgKey = key; this.loading = true;
    const d = new Date(key * 3600e3);
    const iso = d.toISOString().replace(/\.\d+Z$/, 'Z');
    const size = 1024, scale = soho ? 4.0 : 2.0; // secondes d'arc par pixel (MDI moins fin)
    const layer = soho ? '[SOHO,MDI,continuum,1,100]' : '[SDO,HMI,continuum,1,100]';
    const hv = `https://api.helioviewer.org/v2/takeScreenshot/?date=${iso}&imageScale=${scale}&layers=${encodeURIComponent(layer)}&x0=0&y0=0&width=${size}&height=${size}&display=true&watermark=false`;
    const px = (state.planeProxy || '').trim().replace(/\/+$/, '');
    const relay = /^https:\/\//.test(px) ? (u) => `${px}/?url=${encodeURIComponent(u)}` : null;
    const src = [{ url: hv, scale, what: soho ? 'SOHO/MDI' : 'SDO/HMI', exact: true }];
    if (Math.abs(key * 3600e3 - Date.now()) < 48 * 3600e3) src.push({ url: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_HMIIC.jpg', scale: 2.016, what: 'SDO/HMI (dernière image)', exact: false });
    const list = [];
    for (const s of src) { list.push({ ...s, via: '' }); if (relay) list.push({ ...s, url: relay(s.url), via: ' (relais)' }); }
    const errs = [];
    const tryOne = (k) => {
      if (k >= list.length) { this.loadOverlay(key, src, d); return; } // pas de CORS : image simplement affichée par-dessus
      const s = list[k];
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 40000);
      fetch(s.url, { mode: 'cors', signal: ctl.signal }).then((r) => {
        if (!r.ok) throw new Error(`erreur ${r.status}`);
        return r.blob();
      }).then((b) => new Promise((res, rej) => {
        if (!/^image\//.test(b.type) && b.size < 20000) { rej(new Error('pas une image')); return; }
        const img = new Image();
        img.onload = () => res(img); img.onerror = () => rej(new Error('image illisible'));
        img.src = URL.createObjectURL(b);
      })).then((img) => {
        clearTimeout(timer);
        const host = new URL(list[k].url.includes('?url=') ? decodeURIComponent(list[k].url.split('?url=')[1]) : list[k].url).host;
        // luminosité du centre du disque, pour normaliser l'image
        const c = document.createElement('canvas'); c.width = c.height = 64;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0, 64, 64);
        const pxl = g.getImageData(28, 28, 8, 8).data; let m = 0;
        for (let i = 0; i < pxl.length; i += 4) m += 0.299 * pxl[i] + 0.587 * pxl[i + 1] + 0.114 * pxl[i + 2];
        m /= (pxl.length / 4) * 255;
        if (m < 0.05) throw new Error(`${host} : image vide`);
        const tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
        if (this.tex) this.tex.dispose();
        this.tex = tex; this.texKey = key; this.size = img.width || size; this.scale = s.scale * (size / (img.width || size));
        const U = this.disc.uniforms; U.uImg.value = tex; U.uImgNorm.value = 0.97 / m;
        this.loading = false;
        this.onMsg && this.onMsg(`☀ Vrai Soleil : ${s.what} (NASA)${s.via}${s.exact ? `, image la plus proche du ${d.toLocaleDateString('fr-FR')} ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''}.`);
      }).catch((e) => {
        clearTimeout(timer);
        const host = s.via ? 'relais' : new URL(s.url).host;
        errs.push(`${host} : ${e.name === 'AbortError' ? 'pas de réponse' : /fetch|network|load/i.test(e.message) ? 'refusé ou injoignable' : e.message}`);
        tryOne(k + 1);
      });
    };
    tryOne(0);
  }

  // Sans autorisation CORS, une image d'un autre site ne peut pas servir de texture WebGL. On l'affiche
  // alors telle quelle dans une balise <img> posée sur le disque (sans fetch, sans crossOrigin, sans lire
  // ses pixels). En cas d'échec : Soleil simulé, sans message.
  loadOverlay(key, src, d) {
    const fail = () => { this.loading = false; this.failed = this.failed || {}; this.failed[key] = Date.now(); this.imgKey = null; };
    const tryOne = (k) => {
      if (k >= src.length) { fail(); return; }
      const s = src[k];
      const probe = new Image();
      probe.referrerPolicy = 'no-referrer';
      const timer = setTimeout(() => { probe.onload = probe.onerror = null; probe.src = ''; tryOne(k + 1); }, 60000);
      probe.onload = () => {
        clearTimeout(timer);
        if (this.imgKey !== key) { this.loading = false; return; } // une autre heure a été demandée entre-temps
        const im = this.ensureOv();
        im.src = s.url;
        this.ovKey = key; this.ovSize = probe.naturalWidth || 1024; this.ovScale = s.scale * (1024 / (probe.naturalWidth || 1024));
        this.loading = false;
        this.onMsg && this.onMsg(`☀ Vrai Soleil : ${s.what} (NASA)${s.exact ? `, image la plus proche du ${d.toLocaleDateString('fr-FR')} ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''}.`);
      };
      probe.onerror = () => { clearTimeout(timer); tryOne(k + 1); };
      probe.src = s.url;
    };
    tryOne(0);
  }

  ensureOv() {
    if (!this.ov) {
      const im = document.createElement('img');
      im.alt = ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.draggable = false;
      im.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;display:none;transform-origin:50% 50%;z-index:1;filter:sepia(0.45) saturate(1.5) brightness(1.03)';
      document.body.appendChild(im);
      this.ov = im;
    }
    return this.ov;
  }

  // place l'image sur le disque du Soleil vu par la caméra (2D seulement) : centre, taille, nord solaire
  placeOverlay(cam, sunMesh, angR, show) {
    const im = this.ov; if (!im) return;
    const hide = () => { if (im.style.display !== 'none') im.style.display = 'none'; };
    const texOn = this.tex && this.texKey === this.imgKey;
    if (!show || !this.ovWant || this.ovKey == null || this.ovKey !== this.imgKey || texOn || !this.poleWorld || !angR) { hide(); return; }
    const C = sunMesh.getWorldPosition(new THREE.Vector3());
    const Vc = C.clone().normalize(), P = this.poleWorld;
    const Np = P.clone().addScaledVector(Vc, -P.dot(Vc)).normalize();
    const L = C.clone().addScaledVector(Np, C.length() * Math.tan(angR));
    const a = C.clone().project(cam), b = L.project(cam);
    if (a.z > 1 || b.z > 1) { hide(); return; }
    const W = window.innerWidth, H = window.innerHeight;
    const sx = (a.x + 1) / 2 * W, sy = (1 - a.y) / 2 * H, tx = (b.x + 1) / 2 * W, ty = (1 - b.y) / 2 * H;
    const rpx = Math.hypot(tx - sx, ty - sy);
    const rimg = (angR * 206264.8) / this.ovScale; // rayon du disque dans l'image (pixels)
    const w = (this.ovSize * rpx) / rimg;
    if (w > 40000 || sx + w / 2 < 0 || sx - w / 2 > W || sy + w / 2 < 0 || sy - w / 2 > H) { hide(); return; }
    const ang = Math.atan2(tx - sx, -(ty - sy));
    const k = (rimg / (this.ovSize / 2)) * 100;
    const mask = `radial-gradient(circle closest-side, #000 ${(k - 0.4).toFixed(2)}%, transparent ${(k + 0.15).toFixed(2)}%)`;
    const st = im.style;
    if (st.display !== 'block') st.display = 'block';
    st.width = st.height = w.toFixed(1) + 'px';
    st.transform = `translate(${(sx - w / 2).toFixed(1)}px, ${(sy - w / 2).toFixed(1)}px) rotate(${ang.toFixed(4)}rad)`;
    if (st.maskImage !== mask) { st.maskImage = mask; st.webkitMaskImage = mask; }
  }
}
