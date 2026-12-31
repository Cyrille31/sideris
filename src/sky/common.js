// Uniformes et GLSL partagés : modèle de luminance du ciel (pollution, Lune, Soleil),
// magnitude limite et extinction atmosphérique.
import * as THREE from 'three';

export const skyUniforms = {
  uSunDir: { value: new THREE.Vector3(0, -1, 0) },
  uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
  uMoonPhase: { value: 180 },
  uSkyB: { value: 60 },        // luminance du ciel noir local (nL) selon Bortle
  uAtmo: { value: 1 },         // 1 = atmosphère terrestre, 0 = aucune (Lune)
  uMagGain: { value: 0 },      // gain de magnitude dû au zoom
  uPx: { value: 1 },           // facteur taille de point (pixel ratio)
  uZoom: { value: 1 },
  uSt: { value: new THREE.Vector2() }, // relief (casque) : décalage de l'image de cet œil pour un objet à 1 m (0 : pas de relief)
  uOcc: { value: new THREE.Vector4(0, 0, 1, 2) }, // disque du Soleil (direction monde, cos du rayon) : ce qui est derrière est caché
  uOccD: { value: 1e9 },        // distance de rendu du Soleil
  uSkyDim: { value: 1 },       // assombrissement du fond de ciel quand on zoome
  uNoGround: { value: 0 },
  uSunVis: { value: 1 },       // éclipse de Soleil : fraction du disque visible
  uMoonLight: { value: 1 },    // éclipse de Lune : lumière reçue par la Lune
  uStarSize: { value: 0.7 }, uStarBlur: { value: 1 }, uPhotoB: { value: 1 }, uFit: { value: 1 },   // diamètre apparent des étoiles (réglage)     // 1 = sol masqué : les astres sous l'horizon restent visibles
};

const SQM = [21.99, 21.89, 21.69, 21.25, 20.49, 19.5, 18.94, 18.38, 17.8];
export function bortleToNl(b) {
  const i = Math.max(0, Math.min(7.999, b - 1));
  const s = SQM[Math.floor(i)] * (1 - (i % 1)) + SQM[Math.floor(i) + 1] * (i % 1);
  return 3.393e10 * Math.pow(10, -0.4 * s);
}

export const SKY_GLSL = /* glsl */`
uniform vec4 uOcc; uniform float uOccD;
bool occulted(vec3 wp) { float l = length(wp); return l > uOccD * 0.95 && abs(l - uOccD) > uOccD * 2e-5 && dot(wp / l, uOcc.xyz) > uOcc.w; } // (le Soleil lui-même n'est pas caché)
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform float uMoonPhase;
uniform float uSkyB;
uniform float uAtmo;
uniform float uMagGain;
uniform float uPx;
uniform float uZoom;
uniform float uSkyDim;
uniform float uNoGround;
uniform float uStarSize;
uniform float uPhotoB;
uniform float uFit; // plus petite dimension du champ (radians)
// luminosité d'une photo de diamètre D (radians) : le réglage, puis, s'il est inférieur à 1, remontée progressive
// jusqu'à 1 quand l'objet occupe l'écran (seulement si l'on a zoomé : champ de moins de 14°, complet sous 7°)
float photoK(float D) { return uPhotoB >= 1.0 ? uPhotoB : pow(max(uPhotoB, 0.01), 1.0 - clamp(log(max(D / uFit, 1e-6) / 0.05) / log(0.55 / 0.05), 0.0, 1.0) * (1.0 - smoothstep(0.122, 0.244, uFit))); }
uniform float uSunVis;
uniform float uMoonLight;
float altY(vec3 d) { return uNoGround > 0.5 ? abs(d.y) : d.y; }
const float NAT_B = 54.0;
float airmass(float sinAlt) { float s = max(sinAlt, 0.0); return min(1.0 / (s + 0.025 * exp(-11.0 * s)), 40.0); }
float ksScatter(float rho) {
  float c = cos(radians(rho));
  return 229086.8 * (1.06 + c * c) + pow(10.0, 6.15 - rho / 40.0);
}
float skyB(vec3 d) {
  if (uAtmo < 0.5) return 0.0;
  const float k = 0.172;
  float sAlt = altY(d);
  float X = airmass(sAlt);
  float scat = 1.0 - pow(10.0, -0.4 * k * X);
  float B = NAT_B + max(uSkyB - NAT_B, 0.0) * (1.0 + 2.0 * pow(1.0 - max(sAlt, 0.0), 4.0));
  float mAlt = uMoonDir.y;
  if (mAlt > -0.03) {
    float rho = degrees(acos(clamp(dot(d, uMoonDir), -1.0, 1.0)));
    float a = uMoonPhase;
    float I = pow(10.0, -0.4 * (3.84 + 0.026 * a + 4e-9 * a * a * a * a));
    B += ksScatter(max(rho, 1.0)) * I * uMoonLight * pow(10.0, -0.4 * k * airmass(mAlt)) * scat * smoothstep(-0.03, 0.02, mAlt);
  }
  float sunAlt = degrees(asin(clamp(uSunDir.y, -1.0, 1.0)));
  float rhoS = degrees(acos(clamp(dot(d, uSunDir), -1.0, 1.0)));
  // éclipse : la lumière du jour suit la part visible du disque (couronne à la totalité : ~3e-5)
  float sv = max(uSunVis, 3e-5);
  if (sunAlt > -1.0) {
    B += sv * ksScatter(max(rhoS, 1.0)) * 11694.8 * pow(10.0, -0.4 * k * airmass(uSunDir.y)) * scat * smoothstep(-1.0, 2.0, sunAlt);
  }
  if (sunAlt < 4.0 && sunAlt > -19.0) {
    float L = pow(10.0, 2.5 + 0.45 * min(sunAlt, 0.0)) / 3.183e-6;
    float dirf = 1.0 + 3.0 * exp(-rhoS / 35.0);
    float hor = 1.0 + 1.5 * pow(1.0 - max(sAlt, 0.0), 3.0);
    B += sv * L * dirf * hor * (1.0 - smoothstep(0.0, 4.0, sunAlt));
  }
  return B;
}
float limMag(float B) {
  float c1 = B < 1500.0 ? 1.585e-10 : 4.467e-9;
  float c2 = B < 1500.0 ? 0.012589 : 1.2589e-6;
  float s = 1.0 + sqrt(c2 * B);
  float I = c1 * s * s;
  return -16.57 - 2.5 * log(I) / log(10.0) + 0.6 + uMagGain;
}
float extinction(vec3 d) {
  if (uAtmo < 0.5) return 0.0;
  return 0.2 * (airmass(altY(d)) - 1.0) * uSkyDim; // s'estompe en zoomant, comme la pollution
}
`;

// couleur affichée du ciel dans une direction (à placer après SKY_GLSL)
export const SKY_COLOR_GLSL = /* glsl */ `
vec3 skyColor(vec3 d) {
  if (uAtmo < 0.5) return vec3(0.0);
  vec3 dd = vec3(d.x, uNoGround > 0.5 ? abs(d.y) : max(d.y, 0.0), d.z); dd = normalize(dd);
  float B = skyB(dd);
  float Bp = NAT_B + max(uSkyB - NAT_B, 0.0) * (1.0 + 2.0 * pow(1.0 - max(dd.y, 0.0), 4.0));
  float scatFrac = clamp((B - Bp) / max(B, 1.0), 0.0, 1.0);
  float disp = clamp(log(max(B, 1.0) / 40.0) / log(10.0) / 7.2, 0.0, 1.0);
  float L = pow(disp, 1.6) * 1.15;
  vec3 cp = vec3(0.17, 0.25, 0.52); // ciel pollué : bleu nuit
  vec3 cb = vec3(0.30, 0.50, 1.0);
  vec3 col = normalize(mix(cp, cb, scatFrac)) * 1.25;
  float sunAlt = degrees(asin(clamp(uSunDir.y, -1.0, 1.0)));
  float tw = smoothstep(-12.0, -2.0, sunAlt) * (1.0 - smoothstep(4.0, 12.0, sunAlt));
  vec2 hs = normalize(uSunDir.xz + 1e-5); vec2 hd = normalize(dd.xz + 1e-5);
  float az = max(dot(hs, hd), 0.0);
  float low = pow(1.0 - dd.y, 6.0);
  col = mix(col, vec3(1.25, 0.55, 0.22), tw * low * (0.3 + 0.7 * az * az));
  return col * L * uSkyDim;
}
`;

// Couleur d'une étoile à partir de l'indice B-V
export function bvToRgb(bv) {
  bv = Math.max(-0.4, Math.min(2.0, bv));
  const t = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
  // approximation du corps noir (Tanner Helland)
  const T = t / 100;
  let r, g, b;
  if (T <= 66) { r = 255; g = 99.47 * Math.log(T) - 161.12; b = T <= 19 ? 0 : 138.52 * Math.log(T - 10) - 305.04; }
  else { r = 329.7 * Math.pow(T - 60, -0.1332); g = 288.12 * Math.pow(T - 60, -0.0755); b = 255; }
  const c = (x) => Math.max(0, Math.min(255, x)) / 255;
  // désaturation légère : l'œil perçoit les étoiles peu colorées
  const R = c(r), G = c(g), B = c(b);
  const m = (R + G + B) / 3;
  const s = 0.75;
  return [m + (R - m) * s, m + (G - m) * s, m + (B - m) * s];
}

// Relief des planètes (casque) : profondeur propre du sommet le long de la visée (uDp.xyz · v + uDp.w, en
// unités de la distance apparente), comprimée pour rester confortable, puis décalage de l'image de chaque œil.
export const RELIEF_GLSL = /* glsl */`
  uniform vec2 uSt; uniform vec4 uDp; uniform float uDk;
  vec4 relief(vec4 p, vec3 v) {
    float d = dot(uDp.xyz, v) + uDp.w, q = d / (d < 0.0 ? 0.45 : 2.0), f = 1.0 + d / sqrt(1.0 + q * q);
    p.xy += uSt * uDk / f * p.w; return p;
  }`;
export const reliefF = (d) => 1 + d / Math.hypot(1, d / (d < 0 ? 0.45 : 2));

// Matériau « point lumineux » (étoiles, planètes vues comme points, satellites de Jupiter)
export function makeStarMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...skyUniforms, uMagCap: { value: 99 } },
    vertexShader: /* glsl */`
      ${SKY_GLSL}
      attribute float aKeep; // 1 = étoile gardée malgré cette limite (balades des saisons)
      uniform float uMagCap; // limite imposée par « nombre maximum d'étoiles à l'écran »
      attribute float aMag;
      attribute float aDq; uniform vec2 uSt; // relief : 1 / distance apparente (0 = à l'infini)
      attribute vec3 aColor;
      varying vec3 vColor;
      varying float vAlpha;
      uniform float uStarBlur;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec3 d = normalize(wp.xyz - cameraPosition * 0.0);
        float B = skyB(d) * uSkyDim; // zoom : fond de ciel assombri, les étoiles brillantes ressortent (même de jour)
        float m = aMag + extinction(d);
        float lim = limMag(B);
        float delta = lim - m;
        vColor = aColor;
        if (occulted(wp.xyz)) delta = 0.0; // derrière le disque du Soleil
        if (delta <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vAlpha = 0.0; return; }
        float size = 2.4 + 0.9 * delta + 0.16 * delta * delta;
        size = min(size, 30.0) * uStarSize * (1.0 + 0.5 * max(uStarBlur - 1.0, 0.0));
        vAlpha = clamp(delta / 1.2, 0.0, 1.0) * max(aKeep, clamp((uMagCap - aMag) / 0.3 + 0.5, 0.0, 1.0));
        if (vAlpha <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
        gl_PointSize = size * uPx;
        gl_Position = projectionMatrix * viewMatrix * wp;
        gl_Position.xy += uSt * aDq * gl_Position.w;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vColor;
      varying float vAlpha;
      uniform float uStarBlur; // flou : 0 = petit disque net, 1 = normal, 2 = grand halo
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(p, p);
        if (r2 > 1.0) discard;
        float core = exp(-r2 * 7.0);
        float k = max(uStarBlur, 1.0), halo = exp(-r2 * 2.2 / k) * 0.4 * k * (k > 1.0 ? 1.0 - r2 * r2 * min(k - 1.0, 1.0) : 1.0);
        float r = sqrt(r2), w = max(fwidth(r), 0.03), disc = 1.3 * (1.0 - smoothstep(0.42 - w, 0.42 + w, r));
        float a = mix(disc, core * 1.4 + halo, min(uStarBlur, 1.0)) * vAlpha;
        gl_FragColor = vec4(vColor * a, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
}

// Même calcul que SKY_GLSL, côté JavaScript (satellites : magnitude limite à leur position)
const NAT_B_JS = 54;
const airmassJs = (s) => { s = Math.max(s, 0); return Math.min(1 / (s + 0.025 * Math.exp(-11 * s)), 40); };
const ksJs = (rho) => { const c = Math.cos(rho * Math.PI / 180); return 229086.8 * (1.06 + c * c) + Math.pow(10, 6.15 - rho / 40); };
export function skyBAt(d) {
  const U = skyUniforms;
  if (U.uAtmo.value < 0.5) return 0;
  const k = 0.172, sAlt = U.uNoGround.value > 0.5 ? Math.abs(d.y) : d.y;
  const X = airmassJs(sAlt), scat = 1 - Math.pow(10, -0.4 * k * X);
  let B = NAT_B_JS + Math.max(U.uSkyB.value - NAT_B_JS, 0) * (1 + 2 * Math.pow(1 - Math.max(sAlt, 0), 4));
  const md = U.uMoonDir.value, sd = U.uSunDir.value;
  if (md.y > -0.03) {
    const rho = Math.acos(Math.max(-1, Math.min(1, d.dot(md)))) * 180 / Math.PI, a = U.uMoonPhase.value;
    const I = Math.pow(10, -0.4 * (3.84 + 0.026 * a + 4e-9 * a ** 4));
    const sm = Math.min(1, Math.max(0, (md.y + 0.03) / 0.05));
    B += ksJs(Math.max(rho, 1)) * I * U.uMoonLight.value * Math.pow(10, -0.4 * k * airmassJs(md.y)) * scat * sm * sm * (3 - 2 * sm);
  }
  const sunAlt = Math.asin(Math.max(-1, Math.min(1, sd.y))) * 180 / Math.PI;
  const rhoS = Math.acos(Math.max(-1, Math.min(1, d.dot(sd)))) * 180 / Math.PI;
  const sv = Math.max(U.uSunVis.value, 3e-5);
  if (sunAlt > -1) { const t = Math.min(1, Math.max(0, (sunAlt + 1) / 3)); B += sv * ksJs(Math.max(rhoS, 1)) * 11694.8 * Math.pow(10, -0.4 * k * airmassJs(sd.y)) * scat * t * t * (3 - 2 * t); }
  if (sunAlt < 4 && sunAlt > -19) {
    const L = Math.pow(10, 2.5 + 0.45 * Math.min(sunAlt, 0)) / 3.183e-6, t = Math.min(1, Math.max(0, sunAlt / 4));
    B += sv * L * (1 + 3 * Math.exp(-rhoS / 35)) * (1 + 1.5 * Math.pow(1 - Math.max(sAlt, 0), 3)) * (1 - t * t * (3 - 2 * t));
  }
  return B * U.uSkyDim.value;
}
export function limMagAt(d) {
  const B = skyBAt(d);
  const c1 = B < 1500 ? 1.585e-10 : 4.467e-9, c2 = B < 1500 ? 0.012589 : 1.2589e-6;
  const s = 1 + Math.sqrt(c2 * B);
  return -16.57 - 2.5 * Math.log10(c1 * s * s) + 0.6 + skyUniforms.uMagGain.value;
}
export function extinctionAt(d) {
  if (skyUniforms.uAtmo.value < 0.5) return 0;
  return 0.2 * (airmassJs(skyUniforms.uNoGround.value > 0.5 ? Math.abs(d.y) : d.y) - 1) * skyUniforms.uSkyDim.value;
}
