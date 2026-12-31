// Soleil, Lune, Terre, planètes et satellites galiléens.
import * as THREE from 'three';
import * as A from 'astronomy-engine';
import { RADII, bodyOrientation, FR_NAMES, PLANETS, SHADOW_K } from '../astro.js';
import { RELIEF_GLSL, reliefF, makeStarMaterial, bvToRgb, skyUniforms, SKY_GLSL, SKY_COLOR_GLSL } from './common.js';
import { LabelSet } from './labels.js';
import { SunRender } from './sun.js';
import { Trails, T_END, NEAR_KM, depthOf } from './voyage.js';

const TEX = { Moon: 'moon.png', Mercury: 'mercury.png', Venus: 'venus.png', Mars: 'mars.png', Jupiter: 'jupiter.png', Saturn: 'saturn.png',
  Uranus: 'uranus.png', Neptune: 'neptune.png', Io: 'io.png', Europa: 'europa.png', Ganymede: 'ganymede.png', Callisto: 'callisto.png', Earth: 'earth.jpg',
  Mimas: 'mimas.png', Enceladus: 'enceladus.png', Tethys: 'tethys.png', Dione: 'dione.png', Rhea: 'rhea.png', Titan: 'titan.png', Iapetus: 'iapetus.png', Phobos: 'phobos.png', Deimos: 'deimos.png' };
const COLORS = { Sun: 0.65, Moon: 0.9, Mercury: 0.9, Venus: 0.8, Mars: 1.4, Jupiter: 0.85, Saturn: 1.0, Uranus: 0.55, Neptune: 0.4, Earth: 0.2, Io: 1.1, Europa: 0.8, Ganymede: 0.8, Callisto: 0.9, Mimas: 0.7, Enceladus: 0.6, Tethys: 0.7, Dione: 0.7, Rhea: 0.75, Titan: 1.3, Iapetus: 0.8, Phobos: 0.9, Deimos: 0.9 };
export const JOVIAN = ['Io', 'Europa', 'Ganymede', 'Callisto'];
// satellites naturels -> planète
export const MOON_OF = { Io: 'Jupiter', Europa: 'Jupiter', Ganymede: 'Jupiter', Callisto: 'Jupiter',
  Mimas: 'Saturn', Enceladus: 'Saturn', Tethys: 'Saturn', Dione: 'Saturn', Rhea: 'Saturn', Titan: 'Saturn', Iapetus: 'Saturn',
  Phobos: 'Mars', Deimos: 'Mars' };
export const SATS = Object.keys(MOON_OF);
export const ALL_BODIES = ['Sun', 'Moon', 'Earth', ...PLANETS, ...SATS];

const RELIEF_BASE = 1.8; // distance apparente de l'astre regardé, en mètres
// Anneaux de Saturne : opacité à r rayons de la planète (anneaux C, B, division de Cassini, A et sa fine division
// d'Encke) ; les détails plus fins que w (largeur d'un pixel) sont effacés : pas de moiré
const RING_GLSL = `float ringDensity(float r, float w) {
    float e = max(w, 0.004);
    float C = smoothstep(1.239 - e, 1.239 + e, r), B = smoothstep(1.527 - e, 1.527 + e, r), V = smoothstep(1.951 - e, 1.951 + e, r), A = smoothstep(2.027 - e, 2.027 + e, r), O = smoothstep(2.269 - e, 2.269 + e, r);
    float d = C * 0.2 + B * 0.74 - V * 0.86 + A * 0.62 - O * 0.7;
    d -= 0.45 * (1.0 - smoothstep(0.0, max(w, 0.005), abs(r - 2.214))) * min(1.0, 0.005 / e);
    float fine = 0.16 * sin(r * 61.0) * sin(r * 23.0) * exp(-pow(w * 61.0, 2.0)) + 0.1 * sin(r * 210.0 + 2.0 * sin(r * 47.0)) * exp(-pow(w * 210.0, 2.0));
    return clamp(d * (1.0 + fine), 0.0, 1.0);
  }`;
const planetVS = `${RELIEF_GLSL} varying vec3 vN; varying vec2 vUv; varying vec3 vW; varying vec3 vRel; varying vec3 vLoc;
  void main(){ vUv = uv; vRel = mat3(modelMatrix) * position; vLoc = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz;
  gl_Position = relief(projectionMatrix * (modelViewMatrix * vec4(position, 1.0)), vRel); } // modelView calculée en double précision : pas de tremblement aux très forts zooms`;
const planetFS = `${SKY_GLSL}${SKY_COLOR_GLSL}
  uniform sampler2D map; uniform sampler2D nightMap; uniform sampler2D normalMap; uniform vec3 uLight; uniform float uAmbient;
  uniform float uHasNight; uniform float uHasNormal; uniform float uLommel; uniform float uAtmoRim; uniform vec3 uTint; uniform float uEmissive;
  uniform float uEclOn; uniform vec3 uShAxis; uniform vec3 uMoonGeo; uniform vec3 uShK;
  uniform vec4 uSat[8]; uniform float uSatN; uniform float uSunAng; // satellites (position et rayon, en rayons de la planète), demi-angle du Soleil
  uniform float uRingShadow; uniform vec3 uPole;
  uniform sampler2D uHiA; uniform vec4 uBoxA; uniform float uGainA; uniform float uOnA; uniform float uFullLit;
  uniform sampler2D uHiB; uniform vec4 uBoxB; uniform float uOnB;
  varying vec3 vN; varying vec2 vUv; varying vec3 vW; varying vec3 vRel; varying vec3 vLoc;
  // carte haute résolution (LROC) dans une boîte longitude/latitude, fondue sur les bords
  vec3 hires(vec3 c, sampler2D t, vec4 box, float on, float gain, float lon, float lat) {
    vec2 u = vec2((lon - box.x) / (box.z - box.x), (lat - box.y) / (box.w - box.y));
    if (on <= 0.0 || u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) return c;
    vec3 h = texture2D(t, u).rgb;
    float ex = box.z - box.x > 6.28 ? 1.0 : min(u.x, 1.0 - u.x); // (bande tout autour de la Lune : pas de bord en longitude)
    float e = smoothstep(0.0, 0.04, min(ex, min(u.y, 1.0 - u.y)));
    float valid = step(0.0004, h.r + h.g + h.b); // pas de données = noir absolu seulement
    return mix(c, h * gain, on * e * valid); // réflectance WAC brute, étirée (même gain que les tuiles)
  }
  ${RING_GLSL}
  void main(){
    vec3 n = normalize(vN);
    if (uHasNormal > 0.5) {
      vec3 t = normalize(cross(vec3(0.0,1.0,0.0), n)); if (length(cross(vec3(0.0,1.0,0.0), n)) < 1e-3) t = vec3(1.0,0.0,0.0);
      vec3 b = cross(n, t);
      vec3 nm = texture2D(normalMap, vUv).xyz * 2.0 - 1.0;
      n = normalize(t * nm.x * 1.4 + b * nm.y * 1.4 + n * nm.z);
    }
    vec3 c = texture2D(map, vUv).rgb * uTint;
    if (uOnA > 0.0 || uOnB > 0.0) {
      vec3 q = normalize(vLoc);
      float lon = atan(-q.z, q.x), lat = asin(clamp(q.y, -1.0, 1.0));
      c = hires(c, uHiA, uBoxA, uOnA, uGainA, lon, lat);
      c = hires(c, uHiB, uBoxB, uOnB, 6.4, lon, lat);
    }
    float l = dot(n, normalize(uLight));
    float diff = max(l, 0.0);
    if (uLommel < 0.5) diff = pow(diff, 0.6);
    if (uLommel > 0.5) {
      // surface rocheuse (Lommel-Seeliger) : luminosité presque uniforme jusqu'au terminateur
      vec3 v = normalize(cameraPosition - vW);
      float mu = max(dot(normalize(vN), v), 0.0);
      diff = 2.0 * diff / (diff + mu + 1e-4) * smoothstep(0.0, 0.08, diff + 0.02) * 0.62 + diff * 0.4;
    }
    // planètes gazeuses : disque assombri vers le bord, ce qui lui donne son aspect de boule
    if (uLommel < 0.5 && uAtmoRim <= 0.0) diff *= mix(0.4, 1.0, pow(max(dot(normalize(vN), normalize(cameraPosition - vW)), 0.0), 0.65));
    if (uRingShadow > 0.5) {
      // ombre des anneaux sur Saturne : on suit le rayon solaire jusqu'au plan des anneaux
      vec3 Ls = normalize(uLight); vec3 P = vRel; float R = length(vRel);
      float dn = dot(Ls, uPole);
      if (abs(dn) > 1e-4) { float t = -dot(P, uPole) / dn; if (t > 0.0) diff *= 1.0 - 0.85 * ringDensity(length(P + Ls * t) / R, 0.035); }
    }
    // ombres des satellites sur leur planète : on suit le rayon solaire depuis le point de la surface
    if (uSatN > 0.0) {
      vec3 Ls = normalize(uLight), P = normalize(vRel);
      for (int k = 0; k < 8; k++) {
        if (float(k) >= uSatN) break;
        vec3 q = uSat[k].xyz - P; float t = dot(q, Ls), rm = uSat[k].w;
        if (t <= 0.0) continue;
        float pen = t * uSunAng, d = length(q - Ls * t);
        if (d > rm + pen) continue;
        float full = min(1.0, (rm * rm) / (pen * pen)); // satellite trop petit ou trop loin : pénombre seulement
        diff *= 1.0 - full * (1.0 - smoothstep(abs(rm - pen), rm + pen, d));
      }
    }
    diff = mix(diff, 1.0, uFullLit); // Lune plus grande que l'écran : photo pleinement éclairée
    vec3 col = c * (diff * 1.15 + uAmbient) + c * uEmissive;
    // éclipse de Lune : ombre de la Terre, point par point (bord de l'ombre qui avance sur le disque)
    if (uEclOn > 0.5) {
      vec3 P = uMoonGeo + normalize(vN) * 1737.4;
      float x = dot(P, uShAxis);
      if (x > 0.0) {
        float d = length(P - x * uShAxis);
        float rU = uShK.x - x * uShK.y, rP = uShK.x + x * uShK.z;
        if (d < rU) { float u = d / rU; col *= mix(vec3(0.16, 0.05, 0.018), vec3(0.34, 0.14, 0.06), u * u) + vec3(0.0, 0.01, 0.03) * smoothstep(0.85, 1.0, u); }
        else if (d < rP) col *= mix(0.3, 1.0, sqrt((d - rU) / (rP - rU)));
      }
    }
    if (uHasNight > 0.5) col += texture2D(nightMap, vUv).rgb * vec3(1.0,0.8,0.5) * (1.0 - smoothstep(-0.15, 0.05, dot(normalize(vN), normalize(uLight)))) * 0.8;
    if (uAtmoRim > 0.0) {
      vec3 v = normalize(cameraPosition - vW);
      float rim = pow(1.0 - max(dot(normalize(vN), v), 0.0), 3.0);
      col += vec3(0.3, 0.55, 1.0) * rim * uAtmoRim * smoothstep(-0.2, 0.3, dot(normalize(vN), normalize(uLight)));
    }
    // l'air éclairé est devant l'astre : son côté sombre se fond dans le ciel (Lune noire seulement si le ciel l'est)
    col += skyColor(normalize(vW - cameraPosition)) * mix(0.15, 1.0, smoothstep(0.0, 0.003, uSunVis)); // totalité : disque noir
    gl_FragColor = vec4(col, 1.0);
  }`;

const diskOf = (b, k) => b.angRadius * 2 * k; // diamètre à l'écran, en pixels

export class Bodies {
  constructor(base) {
    this.group = new THREE.Group();
    this.meshes = {};
    const loader = this.loader = new THREE.TextureLoader(); this.base = base;
    const load = (f) => { const t = loader.load(base + 'tex/' + f); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    const sphere = new THREE.SphereGeometry(1, 64, 32);
    for (const name of ALL_BODIES) {
      if (name === 'Sun') continue;
      const u = {
        map: { value: load(TEX[name]) }, nightMap: { value: null }, normalMap: { value: null },
        uLight: { value: new THREE.Vector3(1, 0, 0) }, uAmbient: { value: 0.015 }, uHasNight: { value: 0 }, uHasNormal: { value: 0 },
        uAtmoRim: { value: 0 }, uDp: { value: new THREE.Vector4() }, uDk: { value: 0 }, uLommel: { value: ['Moon','Mercury','Mars','Io','Europa','Ganymede','Callisto'].includes(name) ? 1 : 0 }, uSat: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uSatN: { value: 0 }, uSunAng: { value: 0 }, uRingShadow: { value: name === 'Saturn' ? 1 : 0 }, uHiA: { value: null }, uBoxA: { value: new THREE.Vector4() }, uOnA: { value: 0 }, uGainA: { value: 6.4 }, uFullLit: { value: 0 }, uHiB: { value: null }, uBoxB: { value: new THREE.Vector4() }, uOnB: { value: 0 }, uPole: { value: new THREE.Vector3(0, 1, 0) }, uTint: { value: new THREE.Color(1, 1, 1) }, uEmissive: { value: 0 }, uEclOn: { value: 0 }, uShAxis: { value: new THREE.Vector3(1, 0, 0) }, uMoonGeo: { value: new THREE.Vector3() }, uShK: { value: new THREE.Vector3(SHADOW_K.rE, SHADOW_K.ku, SHADOW_K.kp) },
      };
      if (name === 'Earth') { const n = loader.load(base + 'tex/earth_lights.png'); n.colorSpace = THREE.SRGBColorSpace; u.nightMap.value = n; u.uHasNight.value = 1; u.uAtmoRim.value = 0.8; }
      if (name === 'Moon') { u.normalMap.value = loader.load(base + 'tex/moon_normals.png'); u.uHasNormal.value = 1; u.uAmbient.value = 0.03; }
      Object.assign(u, skyUniforms);
      const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: planetVS, fragmentShader: planetFS, transparent: true, depthTest: true, depthWrite: true });
      const m = new THREE.Mesh(sphere, mat);
      m.renderOrder = MOON_OF[name] ? 7.2 : 7;
      if (MOON_OF[name]) mat.depthTest = false;
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      this.meshes[name] = m;
      this.group.add(m);
    }
    // anneaux de Saturne
    const ringGeo = new THREE.RingGeometry(1.24, 2.27, 256, 4);
    const pos = ringGeo.attributes.position; const uv = ringGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) { const r = Math.hypot(pos.getX(i), pos.getY(i)); uv.setXY(i, (r - 1.24) / (2.27 - 1.24), 0.5); }
    // Les distances sont énormes devant la taille de Saturne : le tampon de profondeur ne peut pas
    // séparer l'anneau de la planète. On calcule donc l'occultation et l'ombre analytiquement,
    // dans le repère centré sur Saturne (petits nombres, bonne précision).
    this.ring = new THREE.Mesh(ringGeo, new THREE.ShaderMaterial({
      uniforms: { uLight: { value: new THREE.Vector3(1, 0, 0) }, uR: { value: 1 }, uSt: skyUniforms.uSt, uDp: this.meshes.Saturn.material.uniforms.uDp, uDk: this.meshes.Saturn.material.uniforms.uDk },
      vertexShader: `${RELIEF_GLSL} varying vec2 vUv; varying vec3 vN; varying vec3 vRel; varying vec3 vToCam;
        void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vRel = mat3(modelMatrix) * position;
          vec4 w = modelMatrix * vec4(position, 1.0); vToCam = cameraPosition - w.xyz;
          gl_Position = relief(projectionMatrix * (modelViewMatrix * vec4(position, 1.0)), vRel); } // modelView calculée en double précision : pas de tremblement aux très forts zooms`,
      fragmentShader: `${RING_GLSL} uniform vec3 uLight; uniform float uR; varying vec2 vUv; varying vec3 vN; varying vec3 vRel; varying vec3 vToCam;
        // la demi-droite partant de P dans la direction d touche-t-elle la sphère de rayon R (centre 0) ?
        bool hits(vec3 P, vec3 d, float R) { float b = dot(P, d); float c = dot(P, P) - R * R; float h = b * b - c; return h > 0.0 && (-b + sqrt(h)) > 0.0 && (b < 0.0 || c < 0.0); }
        void main(){
          vec3 P = vRel;
          if (hits(P, normalize(vToCam), uR)) discard;           // derrière la planète
          float r = 1.24 + vUv.x * 1.03, dens = ringDensity(r, fwidth(r));
          vec3 n = normalize(vN), L = normalize(uLight);
          float l = dot(n, L) * dot(n, vToCam) > 0.0 ? 0.8 + 0.2 * abs(dot(n, L)) : 0.4; // face éclairée, ou vue par-dessous
          if (hits(P, normalize(uLight), uR)) l *= 0.08;         // ombre de Saturne sur l'anneau
          gl_FragColor = vec4(mix(vec3(0.72,0.66,0.58), vec3(1.0,0.92,0.78), smoothstep(0.2, 0.9, dens)) * l, dens); }`,
      transparent: true, side: THREE.DoubleSide, depthWrite: false, depthTest: false,
    }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.renderOrder = 7.5;
    this.meshes.Saturn.add(this.ring);
    this.meshes.Saturn.matrixAutoUpdate = false;

    // Soleil : disque + halo
    // Soleil simulé : taches, granulation, protubérances, couronne (sun.js)
    this.sunR = new SunRender();
    this.sun = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), this.sunR.disc);
    this.sun.renderOrder = 7; this.sun.frustumCulled = false;
    this.group.add(this.sun);
    this.sunHalo = this.sunR.halo;
    this.group.add(this.sunHalo);
    this.glare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glareTexture(), color: 0xfff0d0, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.glare.renderOrder = 8;
    this.group.add(this.glare);

    // points lumineux
    const n = ALL_BODIES.length;
    this.ptPos = new Float32Array(n * 3);
    this.ptMag = new Float32Array(n).fill(99);
    const col = new Float32Array(n * 3);
    ALL_BODIES.forEach((b, i) => col.set(bvToRgb(COLORS[b]), i * 3));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.ptPos, 3));
    g.setAttribute('aMag', new THREE.BufferAttribute(this.ptMag, 1));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    this.ptDq = new Float32Array(n); g.setAttribute('aDq', new THREE.BufferAttribute(this.ptDq, 1));
    this.ptGeo = g;
    this.points = new THREE.Points(g, makeStarMaterial());
    this.points.renderOrder = 7.8; this.points.frustumCulled = false;
    this.group.add(this.points);

    this.labels = new LabelSet(ALL_BODIES.map((b) => ({ text: FR_NAMES[b], color: MOON_OF[b] ? '#ffd9a0' : '#ffcc66', cat: MOON_OF[b] ? 1 : (b === 'Sun' || b === 'Moon' || b === 'Earth') ? 2 : 0, offset: [10, 0], pos: new THREE.Vector3() })), { renderOrder: 9 });
    this.group.add(this.labels.mesh);
  }

  // noms des satellites : au-dessus ou au-dessous d'eux, assez loin pour ne pas être sur la planète ni sur ses
  // anneaux, et sans se recouvrir. hide : planète la plus proche du centre ; hold : astre verrouillé (son nom est dessous)
  placeMoonNames(sky, rot, viewQ, fovRad, vh, hide, hold, dt = 0.016) {
    const L = this.labels, A = L.geometry.attributes, U = Math.max(0.2, L.uniforms.uScale.value), K = vh / 2 / Math.tan(fovRad / 2) / U, H = vh / 2 / U;
    const qi = viewQ.clone().invert(), v = new THREE.Vector3(), N = this.names2 || (this.names2 = {});
    const px = (l) => { v.copy(l).applyMatrix4(rot).applyQuaternion(qi); return v.z < -1e-6 ? [v.x / -v.z * K, v.y / -v.z * K] : null; };
    for (const P of ['Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']) {
      const b = sky.bodies[P], c = b && px(b.local); if (!c) continue;
      const r = b.angRadius * K, boxes = [], list = [];
      if (hold === P) boxes.push(r > 38 ? [c[0] - 20, c[1] - r * 1.15 - 22, 60, 14] : [c[0] + r * 1.15 + 105, c[1], 90, 12]); // nom de l'astre verrouillé
      let ring = null;
      if (P === 'Saturn') { // ellipse des anneaux à l'écran : grand axe (cos, sin), demi-axes a et b
        v.copy(this.meshes.Saturn.material.uniforms.uPole.value).applyQuaternion(qi);
        const h = Math.hypot(v.x, v.y) || 1; ring = { x: v.y / h, y: -v.x / h, a: 2.27 * r, b: 2.27 * r * Math.max(0.03, Math.abs(v.z)) };
      }
      // hauteur du bord (globe et anneaux) à l'abscisse x, du côté s
      const edge = (x, s) => {
        let e = Math.abs(x) < r ? Math.sqrt(r * r - x * x) : -1e9;
        if (ring && Math.abs(x) < 2.27 * r) {
          const q = 1 / ring.a ** 2, p = 1 / ring.b ** 2, a = ring.y ** 2 * q + ring.x ** 2 * p, B = 2 * x * ring.x * ring.y * (q - p), C = x * x * (ring.x ** 2 * q + ring.y ** 2 * p) - 1, d = B * B - 4 * a * C;
          if (d >= 0) e = Math.max(e, s * (-B + s * Math.sqrt(d)) / (2 * a));
        }
        return e;
      };
      for (const name of SATS) {
        if (MOON_OF[name] !== P) continue;
        const i = ALL_BODIES.indexOf(name), m = sky.bodies[name], q = m && L.visible[i] ? px(m.local) : null;
        if (!q) { delete N[name]; continue; }
        list.push({ name, i, x: q[0] - c[0], y: q[1] - c[1], r: m.angRadius * K });
      }
      for (const o of list) {
        const n = N[o.name], w = A.aSize.array[o.i * 2] / 2;
        let s = n ? n.s : o.y < 0 ? -1 : 1; if (Math.abs(o.y) > 6) s = Math.sign(o.y);
        const near = o.y + s * (o.r + 17); let y = near;
        for (const x of [-w, -w / 2, 0, w / 2, w]) y = s * Math.max(s * y, edge(o.x + x, s) + 13);
        if (Math.abs(c[1] + y) > H * 0.86) y = near; // planète plus grande que l'écran : le nom reste près du satellite
        const hit = () => boxes.some((k) => Math.abs(k[0] - c[0] - o.x) < k[2] + w && Math.abs(k[1] - c[1] - y) < k[3] + 8);
        for (let k = 0; k < 12 && hit(); k++) y += s * 9;
        boxes.push([c[0] + o.x, c[1] + y, w, 8]);
        const goal = y - o.y, f = n ? n.y + (goal - n.y) * (1 - Math.exp(-10 * dt)) : goal;
        N[o.name] = { s, y: f };
        A.aOff.array[o.i * 2] = -w; A.aOff.array[o.i * 2 + 1] = f;
      }
    }
    A.aOff.needsUpdate = true;
  }

  // vaisseau (Apollo 8) : Terre et Lune vues de très près, cartes plus fines et sphères plus lisses
  // ship.voyage : sortie du système solaire (sky/voyage.js), avec les trajectoires des planètes
  setShip(ship) {
    const on = !!ship, voy = !!(ship && ship.voyage);
    if (this.shipOn) { this.shipOn = false; this.restoreShip(); }
    if (this.trails) { this.group.remove(this.trails.mesh); this.trails.dispose(); this.trails = null; }
    this.voyage = voy ? ship : null;
    if (voy) { this.trails = new Trails(ship.timeOf(T_END)); this.group.add(this.trails.mesh); }
    this.meshes.Earth.material.uniforms.uAmbient.value = voy ? 0.16 : 0.015;
    this.shipOn = on;
    const E = this.meshes.Earth, M = this.meshes.Moon, um = M.material.uniforms, ue = E.material.uniforms;
    if (on) {
      const load = (f, mip) => { const t = this.loader.load(this.base + 'tex/' + f); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = mip ? 8 : 1; if (!mip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } return t; };
      this.shipKeep = { gE: E.geometry, map: ue.map.value, a: um.uHiA.value, box: um.uBoxA.value.clone(), on: um.uOnA.value };
      this.shipGeo = this.shipGeo || new THREE.SphereGeometry(1, 384, 192);
      E.geometry = M.geometry = this.shipGeo;
      ue.map.value = this.earthHi = load('earth_hi.jpg', true);
      ue.uTint.value.setScalar(1.9);
      um.uHiA.value = this.moonStrip = load('moon_strip.jpg', false);
      um.uBoxA.value.set(-Math.PI, -33.75 * Math.PI / 180, Math.PI, 33.75 * Math.PI / 180); um.uGainA.value = 1.6;
      um.uOnB.value = 0; um.uFullLit.value = 0; um.uOnA.value = 0;
    }
  }
  restoreShip() {
    const E = this.meshes.Earth, M = this.meshes.Moon, um = M.material.uniforms, ue = E.material.uniforms;
    if (this.shipKeep) {
      const k = this.shipKeep; this.shipKeep = null;
      E.geometry = M.geometry = k.gE; ue.map.value = k.map; ue.uTint.value.setScalar(1);
      um.uHiA.value = k.a; um.uBoxA.value.copy(k.box); um.uOnA.value = k.on; um.uGainA.value = 6.4;
      this.earthHi.dispose(); this.moonStrip.dispose();
    }
  }

  // Relief dans le casque : l'astre regardé (et sa famille) forme une maquette à 2,5 m, chaque satellite à sa
  // vraie place en profondeur, dans l'échelle apparente de l'image zoomée. key : astre visé, ou null.
  updateRelief(sky, key, zoom, dt) {
    const R = this.rel = this.rel || { key: null, k: 0 };
    if (!key || !sky.bodies[key]) key = null;
    if (R.key !== key && R.k <= 0) R.key = key;
    R.k = THREE.MathUtils.clamp(R.k + (key && R.key === key ? dt : -dt * 2), 0, 1); // l'effet monte et descend en douceur
    const A = R.key && sky.bodies[R.key], P = A && (MOON_OF[R.key] || R.key), k = R.k * R.k * (3 - 2 * R.k) / RELIEF_BASE;
    const rot = this.group.matrixWorld, v = new THREE.Vector3();
    // profondeur apparente par kilomètre. Aux proportions exactes, un globe qui n'occupe que 10 à 20° n'aurait
    // presque pas de relief sur l'écran d'un téléphone : on le creuse davantage.
    const a = A ? A.angRadius * zoom : 0, per = A ? Math.max(Math.min(1, a), 0.42 * (1 - Math.exp(-a / 0.08))) / RADII[R.key] : 0;
    R.deep = A ? per * RADII[R.key] : 0;
    ALL_BODIES.forEach((name, i) => {
      const b = sky.bodies[name], on = A && k > 0 && b && name !== 'Sun' && (name === P || MOON_OF[name] === P);
      const d = on ? (b.distKm - A.distKm) * per : 0, q = on ? k / reliefF(d) : 0;
      this.ptDq[i] = q; this.labels.depth[i] = q;
      if (name === 'Sun') return;
      const U = this.meshes[name].material.uniforms;
      U.uDk.value = on ? k : 0;
      if (!on) return;
      const s = v.setFromMatrixColumn(this.meshes[name].matrix, 0).length() || 1;
      v.copy(b.local).transformDirection(rot).multiplyScalar(per * RADII[name] / s);
      U.uDp.value.set(v.x, v.y, v.z, d);
    });
    this.ptGeo.attributes.aDq.needsUpdate = true;
    this.labels.geometry.attributes.aDq.needsUpdate = true;
  }

  // casque : distance apparente (m) de l'astre en relief sous la direction dir (monde) ; 0 si aucun
  reliefDist(sky, dir) {
    const R = this.rel, A = R && R.k > 0 && sky.bodies[R.key]; if (!A) return 0;
    const x = new THREE.Vector3().copy(A.local).transformDirection(this.group.matrixWorld).angleTo(dir) / A.angRadius;
    return x < 1 ? RELIEF_BASE * reliefF(-(R.deep || 0) * Math.sqrt(1 - x * x)) * 0.97 : x < 4 ? RELIEF_BASE : 0;
  }

  // distance de rendu (monotone avec la distance réelle) pour un ordre de profondeur correct
  static renderDist(km) { return 500 + 120 * Math.log10(Math.max(km, 1e4) / 1e4); }

  update(sky, celestial, { zoom, fovRad, viewportH, planetsOn, planetOnly, realSun, dt, viewQ, viewportW, hold, depthBase, still }) {
    const rot = new THREE.Matrix4().extractRotation(celestial.matrixWorld);
    const tmp = new THREE.Vector3();
    const base = this.voyage && sky.bodies.Sun ? depthBase || 0 : 0;
    const rd = (km) => (base ? depthOf(km / 149597870.7, sky.bodies.Sun.distKm / 149597870.7, base) : Bodies.renderDist(km));
    const pxPerRad = viewportH / fovRad;
    skyUniforms.uOcc.value.w = 2; // pas de Soleil : rien n'est occulté
    // vaisseau : l'astre survolé (Terre ou Lune) cache tout ce qui est derrière lui
    let big = null;
    if (this.shipOn) for (const k of ['Earth', 'Moon']) { const b = sky.bodies[k]; if (b && b.angRadius > 0.004 && (!big || b.angRadius > big.angRadius)) big = b; }
    ALL_BODIES.forEach((name, i) => {
      const b = sky.bodies[name];
      const isPlanet = PLANETS.includes(name) || !!MOON_OF[name];
      // voyage : à un mois par seconde, les satellites des planètes tourbillonneraient : masqués ; la Lune (un tour
      // par seconde) n'est visible que près de la Terre
      const show = !!b && !still && !(this.nakedEye && (name === 'Uranus' || name === 'Neptune' || name === 'Pluto' || MOON_OF[name])) && (!isPlanet || planetsOn || (planetOnly && (name === planetOnly || MOON_OF[name] === planetOnly))) && !(this.voyage && (MOON_OF[name] || (name === 'Moon' && sky.bodies.Earth.distKm > NEAR_KM)));
      const mesh = name === 'Sun' ? this.sun : this.meshes[name];
      mesh.visible = show;
      this.labels.setVisible(i, show);
      if (!show) { this.ptMag[i] = 99; return; }
      // derrière le disque du Soleil : caché (les objets plus proches, Lune, Mercure ou Vénus en transit, restent devant)
      const S = sky.bodies.Sun;
      if (name !== 'Sun' && S && b.distKm > S.distKm && b.local.angleTo(S.local) < S.angRadius + b.angRadius * 0.5) {
        mesh.visible = false; this.ptMag[i] = 99; this.labels.setVisible(i, false);
        return;
      }
      if (big && b !== big && b.distKm > big.distKm && b.local.angleTo(big.local) < big.angRadius - b.angRadius) {
        mesh.visible = false; this.ptMag[i] = 99; this.labels.setVisible(i, false);
        if (name === 'Sun') { this.sunHalo.visible = false; this.glareK = 0; }
        return;
      }
      const D = rd(b.distKm);
      const p = tmp.copy(b.local).multiplyScalar(D);
      const s = D * Math.sin(b.angRadius); // rayon d'une sphère vue sous ce demi-angle à la distance D
      if (name === 'Sun') {
        this.sun.position.copy(p); this.sun.scale.setScalar(s);
        // disque occultant pour les étoiles, points et étiquettes (common.js, labels.js)
        const dw = p.clone().applyMatrix4(rot).normalize();
        skyUniforms.uOcc.value.set(dw.x, dw.y, dw.z, Math.cos(b.angRadius * 0.995)); skyUniforms.uOccD.value = D;
        this.glare.position.copy(p).multiplyScalar(0.999);
        const g = D * 0.25 * (this.voyage ? Math.max(0.05, Math.min(1, (2 / this.voyage.info.sun) ** 0.8)) : 1); // (de loin, l'éclat du Soleil ne doit pas noyer les planètes)
        this.glare.scale.set(g, g, 1);
        const diskPxS = b.angRadius * 2 * pxPerRad;
        const vis = sky.sunVis ?? 1;
        this.sunR.update(sky.time.tt ?? sky.time.ut ?? 0, rot, diskPxS / 2, vis, b.local);
        this.sunR.real(sky.time.date ? sky.time.date.getTime() : Date.now(), realSun !== false && diskPxS > 0.25 * Math.min(viewportH, viewportW || viewportH) // seulement si l'on zoome sur le Soleil
          && (!viewQ || new THREE.Vector3(0, 0, -1).applyQuaternion(viewQ).angleTo(dw) < fovRad * 0.7 + b.angRadius), b.angRadius, dt);
        this.sunHalo.position.copy(p); this.sunHalo.scale.setScalar(s);
        this.sunHalo.material.uniforms.uPoleW.value.copy(this.sunR.poleWorld);
        // protubérances : visibles quand le disque est assez grand (sinon noyées dans l'éblouissement)
        this.sunHalo.visible = diskPxS > 40 || vis < 0.01;
        this.sunHalo.material.uniforms.uProm.value = Math.min(1, Math.max(0, (diskPxS - 40) / 160) + (vis < 0.01 ? 1 : 0))
          * (vis > 0.999 ? 1 : Math.min(1, Math.max(0, (0.004 - vis) / 0.003))); // éclipse partielle : noyées dans l'éclat du croissant
        // éblouissement : réduit quand on zoome (sinon il fait un rond au centre du disque) et pendant une éclipse
        this.glareK = Math.max(0, 1 - (diskPxS - 30) / 150) * Math.min(1, Math.sqrt(vis) * 1.2);
        // éclipse partielle : éblouissement réduit pour laisser voir le croissant
        if (vis < 0.999 && diskPxS > 10) this.glareK = Math.max(this.glareK * (1 - 0.88 * Math.min(1, (1 - vis) / 0.15)), diskPxS < 120 ? 0.12 * Math.min(1, vis / 0.002) : 0); // le dernier éclat reste visible
      } else {
        const m = new THREE.Matrix4();
        // (voyage : la Terre ferait 30 tours par seconde ; on la montre chaque jour à la même heure)
        bodyOrientation(MOON_OF[name] || name, this.voyage ? A.MakeTime(new Date((Math.floor(sky.time.date.getTime() / 864e5) + 0.5) * 864e5)) : sky.time, m);
        if (name === 'Moon' && this.moonQuat) { m.makeRotationFromQuaternion(this.moonQuat); this.labels.setVisible(i, false); } // globe 3D : tournée par l'utilisateur
        m.scale(new THREE.Vector3(s, s, s)).setPosition(p);
        mesh.matrix.copy(m);
        mesh.matrixWorldNeedsUpdate = true;
        const L = b.sunLocal.clone().applyMatrix4(rot);
        mesh.material.uniforms.uLight.value.copy(L);
        if (name === 'Saturn') {
          this.ring.material.uniforms.uLight.value.copy(L);
          this.ring.material.uniforms.uR.value = s;
          mesh.material.uniforms.uPole.value.set(0, 1, 0).applyMatrix4(new THREE.Matrix4().extractRotation(m)).applyMatrix4(rot).normalize();
        }
        // satellites dont l'ombre peut tomber sur la planète
        const kids = SATS.filter((k) => MOON_OF[k] === name && sky.bodies[k]);
        if (kids.length && diskOf(b, pxPerRad) > 8) {
          const U = mesh.material.uniforms, R = RADII[name], S0 = sky.bodies.Sun;
          const c0 = b.local.clone().multiplyScalar(b.distKm);
          const dSun = S0 ? S0.local.clone().multiplyScalar(S0.distKm).distanceTo(c0) : 1e12;
          let n = 0;
          for (const k of kids) {
            if (n >= 8) break;
            const q = sky.bodies[k], v = q.local.clone().multiplyScalar(q.distKm).sub(c0).divideScalar(R).applyMatrix4(rot);
            if (v.dot(L) <= 0 || Math.sqrt(Math.max(0, v.lengthSq() - v.dot(L) ** 2)) > 1.1) continue; // ombre à côté de la planète
            U.uSat.value[n++].set(v.x, v.y, v.z, RADII[k] / R);
          }
          U.uSatN.value = n; U.uSunAng.value = 696000 / dSun;
        }
        // satellites cachés derrière leur planète
        if (MOON_OF[name] && sky.bodies[MOON_OF[name]]) {
          const J = sky.bodies[MOON_OF[name]];
          if (b.distKm > J.distKm && b.local.angleTo(J.local) < J.angRadius) { mesh.visible = false; this.ptMag[i] = 99; p.toArray(this.ptPos, i * 3); this.labels.setPos(i, p); this.labels.setBehind(i, (b.distKm - J.distKm) / RADII[MOON_OF[name]]); return; } // (le nom reste : seule sa partie cachée s'efface, voir labels.js)
        }
        if (name === 'Moon') {
          const U = mesh.material.uniforms;
          if (this.shipOn) U.uOnA.value = this.moonStrip.image && b.angRadius > 0.1 ? Math.min(1, U.uOnA.value + (dt || 0)) : 0;
          U.uAmbient.value = this.shipOn ? 0.3 : sky.mode === 'earth' ? 0.012 : 0.0; // (vaisseau : côté nuit éclairé par le clair de Terre)
          // éclipse totale de Soleil : la pleine Terre éclaire le côté nuit de la Lune (lumière cendrée)
          const sv = sky.sunVis ?? 1;
          const ash = !this.shipOn && sky.mode === 'earth' ? Math.min(1, Math.max(0, (0.004 - sv) / 0.0035)) : 0;
          U.uAmbient.value += 1.05 * ash; U.uTint.value.setRGB(1 - 0.12 * ash, 1, 1 + 0.35 * ash); // légèrement bleutée
          // éclipse de Lune : axe de l'ombre et centre de la Lune (km, géocentrique), dans le repère du rendu
          U.uEclOn.value = sky.eclipseOn ? 1 : 0;
          if (sky.eclipseOn) { U.uShAxis.value.copy(sky.shadowAxisLocal).applyMatrix4(rot).normalize(); U.uMoonGeo.value.copy(sky.moonGeoKm).applyMatrix4(rot); }
        }
      }
      p.toArray(this.ptPos, i * 3);
      this.labels.setPos(i, p);
      const diskPx = b.angRadius * 2 * pxPerRad;
      // nom d'une planète : pas en travers de son disque ; nom d'un satellite : coupé par la planète s'il est derrière
      if ((PLANETS.includes(name) && diskPx > 40 || name === 'Moon' && diskPx > 120) && !this.shipOn || name === hold) this.labels.setVisible(i, false); // (astre verrouillé : son nom est déjà écrit avec le repère)
      const J = MOON_OF[name] && sky.bodies[MOON_OF[name]];
      this.labels.setBehind(i, J ? (b.distKm - J.distKm) / RADII[MOON_OF[name]] : -1e6);
      this.ptMag[i] = diskPx > (name === 'Sun' ? 6 : 2.5) ? 99 : !this.voyage ? b.mag : name === 'Sun' ? Math.max(b.mag, -7) : name === 'Earth' ? -2 : name === 'Moon' ? -0.5 : -1; // (voyage : planètes toujours visibles)
      // de très loin, les noms des planètes intérieures se superposent : on ne garde que la Terre
      if (this.voyage) { const d = this.voyage.info.sun; if ((d > 12 && ['Sun', 'Mercury', 'Venus', 'Mars'].includes(name))) this.labels.setVisible(i, false); }
    });
    // planète qui cache les noms de ses satellites : celle qui est la plus proche du centre de la vue
    let hide = null, near = Infinity;
    const fwd = new THREE.Vector3(0, 0, -1); if (viewQ) fwd.applyQuaternion(viewQ);
    for (const k of ['Mars', 'Jupiter', 'Saturn']) {
      if (!this.meshes[k].visible || !sky.bodies[k]) continue;
      const a = tmp.copy(sky.bodies[k].local).applyMatrix4(rot).angleTo(fwd);
      if (a < near) { near = a; hide = k; }
    }
    this.labels.setPlanet(hide && sky.bodies[hide].local.clone().multiplyScalar(rd(sky.bodies[hide].distKm)), hide ? sky.bodies[hide].angRadius : 0,
      hide === 'Saturn' ? this.meshes.Saturn.material.uniforms.uPole.value : null, hide ? this.ptDq[ALL_BODIES.indexOf(hide)] : 0);
    if (viewQ) this.placeMoonNames(sky, rot, viewQ, fovRad, viewportH, hide, hold, dt);
    if (this.trails) this.trails.update(sky, viewportW || viewportH, viewportH, skyUniforms.uPx.value, base);
    if (big) {
      const dw = big.local.clone().applyMatrix4(rot).normalize();
      skyUniforms.uOcc.value.set(dw.x, dw.y, dw.z, Math.cos(big.angRadius)); skyUniforms.uOccD.value = rd(big.distKm);
    }
    this.ptGeo.attributes.position.needsUpdate = true;
    this.ptGeo.attributes.aMag.needsUpdate = true;
    this.labels.uniforms.uCatOn.value[1] = zoom > 8 ? 1 : 0;
    // éblouissement : plus fort sans atmosphère
    this.glare.material.opacity = 0.9 * (this.glareK ?? 1);
    this.glare.visible = this.sun.visible && (this.glareK ?? 1) > 0.01;
  }
}

function glareTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.04, 'rgba(255,250,230,0.9)');
  grd.addColorStop(0.15, 'rgba(255,230,180,0.25)'); grd.addColorStop(0.5, 'rgba(255,200,150,0.05)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
