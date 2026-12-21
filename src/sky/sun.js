// Soleil simulé : photosphère (assombrissement centre-bord, granulation, taches solaires et facules),
// chromosphère, protubérances et couronne (visible à la totalité d'une éclipse).
// Les taches sont tirées au sort jour par jour (reproductible : la même date donne les mêmes taches),
// suivent le cycle d'activité de 11 ans (cycle 25, maximum vers 2025) et la loi « papillon » (hautes
// latitudes en début de cycle, proches de l'équateur à la fin), vivent de quelques jours à quelques semaines
// et tournent avec la rotation différentielle du Soleil (25 jours à l'équateur, plus lent vers les pôles).
import * as THREE from 'three';
import { radecToLocal } from '../astro.js';

const D2R = Math.PI / 180;
const NSPOT = 40;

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
uniform vec3 uPole;
uniform float uT;      // heures (temps simulé), pour la granulation
uniform float uPx;     // rayon du disque en pixels
uniform float uBright;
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
  // taches : ombre (umbra), pénombre filamenteuse ; facules brillantes autour, surtout près du bord
  float f = 1.0, fac = 0.0;
  for (int i = 0; i < ${NSPOT}; i++) {
    vec4 s = uSpots[i];
    if (s.w <= 0.0) continue;
    float c = dot(q, s.xyz);
    if (c < 0.9) continue;
    float a = acos(clamp(c, -1.0, 1.0));
    float r = s.w;
    if (a < r * 2.8) fac += 0.35 * (1.0 - mu) * smoothstep(r * 2.8, r * 1.1, a) * (0.6 + 0.4 * noise3(q * 300.0));
    if (a < r * 1.15) {
      vec3 t = q - s.xyz * c;
      vec3 e1 = normalize(cross(s.xyz, uPole)); vec3 e2 = cross(s.xyz, e1);
      float ang = atan(dot(t, e2), dot(t, e1));
      float fil = 0.85 + 0.15 * noise3(vec3(ang * 7.0, a / r * 2.0, float(i)));
      float wob = 1.0 + 0.12 * (noise3(vec3(ang * 2.0, float(i) * 3.1, 0.5)) - 0.5);
      float rr = a / (r * wob);
      float pen = mix(0.62 * fil, 1.0, smoothstep(0.92, 1.12, rr));
      float umb = mix(0.16, pen, smoothstep(0.36, 0.48, rr));
      f = min(f, umb);
    }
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
  gl_FragColor = vec4(outc, 1.0);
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
varying vec2 vQ;        // en rayons solaires ; +y = pôle nord solaire projeté
${NOISE}
void main() {
  float r = length(vQ);
  if (r < 0.998) discard;
  float th = atan(vQ.x, vQ.y);           // 0 = pôle nord
  float h = r - 1.0;
  vec3 col = vec3(0.0);
  // chromosphère : liseré rose
  col += vec3(1.0, 0.28, 0.38) * exp(-h / 0.006) * 0.9 * uProm;
  // protubérances : nuages et arches de gaz, plus fréquents aux basses latitudes, qui évoluent en quelques heures
  float lat = abs(cos(th));               // 1 aux pôles
  float zone = smoothstep(0.98, 0.55, lat);
  // quelques protubérances isolées (nuages de gaz en suspension, arches), plus nombreuses aux basses latitudes
  float A = smoothstep(0.54, 0.68, fbm2(vec2(th * 3.2 + uSeed, uT * 0.006))) * zone;
  float H = 0.05 + 0.15 * fbm2(vec2(th * 4.0 - uSeed, uT * 0.005 + 7.0));
  float cloud = fbm2(vec2(th * 22.0 + uSeed, h * 26.0 - uT * 0.04));
  float dens = cloud * 1.25 - h / H * 0.75;
  float P = A * smoothstep(0.38, 0.62, dens) * smoothstep(-0.002, 0.003, h);
  P *= 0.75 + 0.25 * noise2(vec2(th * 90.0, h * 60.0));
  // spicules : fine frange au-dessus de la chromosphère
  float spic = smoothstep(0.012, 0.0, h) * (0.5 + 0.5 * noise2(vec2(th * 400.0, uT * 0.3)));
  col += vec3(1.0, 0.3, 0.38) * spic * 0.35 * uProm;
  col += vec3(1.0, 0.3, 0.36) * P * 2.2 * uProm;
  // couronne : très lumineuse près du disque, jets plus longs vers l'équateur solaire
  if (uCorona > 0.0) {
    float eq = 1.0 - lat;
    float streams = 0.55 + 0.45 * fbm2(vec2(th * 6.0 + uSeed, 3.0)) + 0.6 * pow(eq, 3.0);
    float plumes = 0.15 * pow(lat, 6.0) * (0.5 + 0.5 * noise2(vec2(th * 40.0, 1.0)));
    float c = (0.65 * pow(r, -6.0) + 0.3 * pow(r, -3.0) * streams * mix(0.6, 1.0, eq) + plumes * pow(r, -2.5)) * smoothstep(3.2, 1.6, r);
    col += vec3(0.95, 0.95, 1.0) * c * 1.8 * uCorona;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

export class SunRender {
  constructor() {
    this.spots = Array.from({ length: NSPOT }, () => new THREE.Vector4(0, 0, 1, 0));
    this.disc = new THREE.ShaderMaterial({
      vertexShader: discVS, fragmentShader: discFS, transparent: true,
      uniforms: { uSpots: { value: this.spots }, uPole: { value: new THREE.Vector3(0, 1, 0) }, uT: { value: 0 }, uPx: { value: 1 }, uBright: { value: 1 },
        uImg: { value: null }, uImgOn: { value: 0 }, uImgK: { value: 0.234 }, uImgNorm: { value: 1 }, uPoleW: { value: new THREE.Vector3(0, 1, 0) } },
    });
    // panneau toujours tourné vers l'observateur, autour du disque : protubérances et couronne
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), new THREE.ShaderMaterial({
      vertexShader: haloVS, fragmentShader: haloFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uCorona: { value: 0 }, uProm: { value: 1 }, uSeed: { value: 3.7 }, uPoleW: { value: new THREE.Vector3(0, 1, 0) } },
    }));
    this.halo.renderOrder = 7.2; this.halo.frustumCulled = false;
    this.poleLocal = radecToLocal(286.13, 63.87); // pôle nord du Soleil (J2000)
    // méridien de référence : intersection de l'équateur solaire et de l'équateur céleste
    this.e0 = new THREE.Vector3(0, 1, 0).cross(this.poleLocal).normalize();
    this.e1 = this.poleLocal.clone().cross(this.e0).normalize();
    this.dayCache = -1;
    this.list = [];
  }

  // taches présentes au jour D (jours depuis J2000) : tirage reproductible par jour de naissance
  spotList(D) {
    const day = Math.floor(D);
    if (day === this.dayCache) return this.list;
    this.dayCache = day;
    const year = 2000 + D / 365.25;
    const ph = (((year - 2019.9) / 11) % 1 + 1) % 1; // phase du cycle (0 = minimum)
    const act = 0.12 + 0.88 * Math.sin(Math.PI * ph) ** 2;
    const latMean = 30 - 22 * ph;
    const out = [];
    for (let k = day - 60; k <= day; k++) {
      let s = (k * 2654435761) >>> 0;
      const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
      rnd(); rnd();
      const groups = rnd() < 0.7 * act ? (rnd() < 0.45 * act ? 2 : 1) : 0;
      for (let g = 0; g < groups; g++) {
        const sign = rnd() < 0.5 ? -1 : 1;
        const lat = sign * Math.max(3, latMean + (rnd() - 0.5) * 14) * D2R;
        const lon = rnd() * Math.PI * 2;
        const big = Math.pow(rnd(), 2.2);
        const r0 = (0.006 + 0.034 * big) * (0.6 + 0.4 * act);
        const life = 2 + 55 * big + rnd() * 6;
        const age = D - k;
        if (age > life) continue;
        const grow = Math.min(1, age / (0.12 * life + 0.3));
        const decay = Math.sqrt(Math.max(0, 1 - Math.max(0, age - 0.12 * life) / (0.88 * life)));
        const kf = grow * decay;
        if (kf <= 0.05) continue;
        // groupe : tache de tête, puis des suiveuses plus petites vers l'est solaire
        const n = 1 + Math.floor(rnd() * (2 + 5 * big));
        for (let j = 0; j < n; j++) {
          const rr = r0 * (j === 0 ? 1 : 0.35 + 0.5 * rnd()) * kf;
          if (rr < 0.0015) continue;
          out.push({ lat: lat + (rnd() - 0.5) * 0.02, lon: lon - j * (0.012 + 0.02 * rnd()) - (j ? r0 : 0), r: rr });
        }
      }
    }
    out.sort((a, b) => b.r - a.r);
    this.list = out.slice(0, NSPOT);
    return this.list;
  }

  // D : jours depuis J2000 ; rot : rotation repère céleste -> monde ; pxR : rayon du disque en pixels
  update(D, rot, pxR, sunVis) {
    const P = this.poleLocal, e0 = this.e0, e1 = this.e1;
    const list = this.spotList(D);
    const v = new THREE.Vector3();
    for (let i = 0; i < NSPOT; i++) {
      const s = list[i];
      if (!s) { this.spots[i].w = 0; continue; }
      const sl = Math.sin(s.lat), w = (14.713 - 2.396 * sl * sl - 1.787 * sl ** 4) * D2R; // rotation différentielle (sidérale)
      const L = s.lon + w * D;
      const c = Math.cos(s.lat);
      v.copy(e0).multiplyScalar(c * Math.cos(L)).addScaledVector(e1, c * Math.sin(L)).addScaledVector(P, sl);
      // (le disque n'est pas tourné : ses coordonnées sont celles du repère céleste local)
      this.spots[i].set(v.x, v.y, v.z, s.r);
    }
    const U = this.disc.uniforms;
    U.uPole.value.copy(P);
    const hours = (D % 3650) * 24;
    U.uT.value = hours % 2000;
    U.uPx.value = pxR;
    const H = this.halo.material.uniforms;
    H.uT.value = hours % 20000;
    H.uCorona.value = THREE.MathUtils.clamp(1 - (sunVis - 0.0005) / 0.004, 0, 1);
    this.poleWorld = (this.poleWorld || new THREE.Vector3()).copy(P).applyMatrix4(rot).normalize();
    U.uPoleW.value.copy(this.poleWorld);
  }

  // ---- vraies images du Soleil (Helioviewer : NASA SDO/HMI depuis 2010, SOHO/MDI de 1996 à 2010) ----
  // ms : date affichée ; want : zoom suffisant et option cochée ; angR : rayon apparent (rad)
  real(ms, want, angR, dt) {
    const U = this.disc.uniforms;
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

  loadReal(key, soho) {
    this.imgKey = key; this.loading = true;
    const d = new Date(key * 3600e3);
    const iso = d.toISOString().replace(/\.\d+Z$/, 'Z');
    const size = 1024, scale = soho ? 4.0 : 2.0; // secondes d'arc par pixel (MDI moins fin)
    const layer = soho ? '[SOHO,MDI,continuum,1,100]' : '[SDO,HMI,continuum,1,100]';
    const url = `https://api.helioviewer.org/v2/takeScreenshot/?date=${iso}&imageScale=${scale}&layers=${encodeURIComponent(layer)}&x0=0&y0=0&width=${size}&height=${size}&display=true&watermark=false`;
    const img = new Image(); img.crossOrigin = 'anonymous';
    const fail = (why) => {
      this.loading = false; this.failed = this.failed || {}; this.failed[key] = Date.now(); this.imgKey = null;
      if (!this.warned) { this.warned = true; this.onMsg && this.onMsg(`Image NASA du Soleil indisponible (${why}) : Soleil simulé.`); }
    };
    const timer = setTimeout(() => { img.src = ''; fail('pas de réponse'); }, 45000);
    img.onerror = () => { clearTimeout(timer); fail('serveur Helioviewer injoignable'); };
    img.onload = () => {
      clearTimeout(timer);
      try {
        // luminosité du centre du disque, pour normaliser l'image
        const c = document.createElement('canvas'); c.width = c.height = 64;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0, 64, 64);
        const px = g.getImageData(28, 28, 8, 8).data; let m = 0;
        for (let i = 0; i < px.length; i += 4) m += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
        m /= (px.length / 4) * 255;
        if (m < 0.05) { fail('image vide'); return; }
        const tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
        if (this.tex) this.tex.dispose();
        this.tex = tex; this.texKey = key; this.size = size; this.scale = scale;
        const U = this.disc.uniforms; U.uImg.value = tex; U.uImgNorm.value = 0.97 / m;
        this.loading = false;
        this.onMsg && this.onMsg(`☀ Vrai Soleil : image ${soho ? 'SOHO/MDI' : 'SDO/HMI'} (NASA/ESA) la plus proche du ${d.toLocaleDateString('fr-FR')} ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}.`);
      } catch (e) { fail('accès refusé par le navigateur'); }
    };
    img.src = url;
  }
}
