// Matériaux lunaires : régolithe procédural (albédo + micro-relief + micro-cratères),
// empreintes de bottes et traces de roues (cartes de normales générées).
import * as THREE from 'three';

const NOISE_GLSL = /* glsl */`
float rh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 rh2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float rn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(rh(i), rh(i+vec2(1,0)), u.x), mix(rh(i+vec2(0,1)), rh(i+vec2(1,1)), u.x), u.y); }
float rfbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * rn(p); p = p * 2.07 + 13.1; a *= 0.5; } return s; }
// micro-cratères : renvoie la hauteur
float mcrat(vec2 p, float cell){
  vec2 g = floor(p / cell); float h = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++){
    vec2 c = g + vec2(float(i), float(j));
    vec2 r = rh2(c);
    if (r.x > 0.32) continue;
    vec2 ctr = (c + 0.2 + 0.6 * rh2(c + 7.3)) * cell;
    float rad = cell * (0.1 + 0.35 * r.y * r.y * r.y);
    float d = length(p - ctr) / rad;
    float fr = rh(c + 3.1); fr = fr * fr * fr;           // fraîcheur
    if (d < 1.0) h -= pow(1.0 - d*d, 1.5) * rad * (0.06 + 0.16 * fr);
    h += exp(-(d-1.0)*(d-1.0)/(0.06 + 0.1 * (1.0 - fr))) * rad * (0.01 + 0.04 * fr);
  }
  return h;
}
float microH(vec2 p){
  // cratères décimétriques à métriques + régolithe grumeleux + grain fin
  return mcrat(p, 2.6) + mcrat(p + 31.0, 0.8) + mcrat(p - 17.0, 0.25) * 0.8
       + (rfbm(p * 1.3) - 0.5) * 0.06 + (rfbm(p * 7.0) - 0.5) * 0.018 + (rn(p * 40.0) - 0.5) * 0.004;
}
`;

// Photométrie du régolithe (photos Apollo) : loi de Lommel-Seeliger (pas d'assombrissement vers les bords
// des reliefs) et forte « opposition » : le sol paraît beaucoup plus clair en regardant dos au Soleil,
// plus sombre et plus contrasté face au Soleil.
export const lunarUniforms = { uSunW: { value: new THREE.Vector3(0, 1, 0) } };
export function lunarize(mat, strength = 1) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev && prev.call(mat, sh, r);
    Object.assign(sh.uniforms, lunarUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvLWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLWPos;\nuniform vec3 uSunW;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          vec3 Lw = normalize(uSunW), Vw = normalize(cameraPosition - vLWPos);
          vec3 Nw = inverseTransformDirection(normal, viewMatrix);
          float mu0 = max(dot(Nw, Lw), 0.0), mu = max(dot(Nw, Vw), 0.05);
          float g = degrees(acos(clamp(dot(Lw, Vw), -1.0, 1.0)));
          float ls = 1.25 / (mu0 + mu + 0.08);
          float opp = 1.0 + 0.8 * exp(-g / 5.0) + 0.45 * exp(-g / 25.0) - 0.25 * smoothstep(90.0, 170.0, g);
          reflectedLight.directDiffuse *= mix(1.0, ls * opp, ${strength.toFixed(2)});
        }`);
  };
  return mat;
}

export function regolithMaterial(hole = null) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x938d84, roughness: 1, metalness: 0, envMapIntensity: 0.15 });
  // clé de cache distincte : sinon three.js réutilise le même shader pour le terrain proche et
  // le terrain lointain, et le « trou » du terrain lointain sous le joueur disparaît
  // (il recouvrait alors le sol proche : plus d'ombres ni de petits cailloux au premier plan)
  mat.customProgramCacheKey = () => (hole ? 'regolith-far' : 'regolith-near');
  mat.onBeforeCompile = (sh) => {
    if (hole) Object.assign(sh.uniforms, hole);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;' + (hole ? '\nuniform vec2 uNearC; uniform float uNearHalf;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + (hole ? `
        { vec2 dd = abs((modelMatrix * vec4(transformed, 1.0)).xz - uNearC); if (max(dd.x, dd.y) < uNearHalf - 2.0) transformed.y -= 3.0; }` : ''))
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\n' + NOISE_GLSL)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 wp = vWPos.xz;
        float alb = 0.86 + 0.16 * (rfbm(wp * 0.03) - 0.5) + 0.1 * (rfbm(wp * 0.4) - 0.5) + 0.07 * (rn(wp * 13.0) - 0.5) + 0.05 * (rn(wp * 61.0) - 0.5);
        diffuseColor.rgb *= alb;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float dist = length(vWPos - cameraPosition);
          float fade = 1.0 - smoothstep(25.0, 90.0, dist);
          if (fade > 0.0) {
            float e = 0.01;
            float h0 = microH(wp);
            float hx = microH(wp + vec2(e, 0.0)) - h0;
            float hz = microH(wp + vec2(0.0, e)) - h0;
            vec3 pw = vec3(-hx / e, 0.0, -hz / e) * fade;
            normal = normalize(normal + mat3(viewMatrix) * pw);
          }
        }`);
  };
  return lunarize(mat);
}

// Génère une texture de hauteur sur canvas puis la carte de normales correspondante.
export function heightCanvasToNormal(canvas, strength) {
  const w = canvas.width, h = canvas.height;
  const src = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const oc = out.getContext('2d');
  const img = oc.createImageData(w, h);
  const H = (x, y) => src[(Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const n = new THREE.Vector3(-dx, dy, 1).normalize();
    const i = (y * w + x) * 4;
    img.data[i] = (n.x * 0.5 + 0.5) * 255; img.data[i + 1] = (n.y * 0.5 + 0.5) * 255; img.data[i + 2] = (n.z * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  oc.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(out);
  return t;
}

// Empreinte de botte (semelle à crampons). Hauteur : blanc = haut, noir = creux.
export function footprintMaterial() {
  const W = 128, H = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  // bourrelet autour
  g.filter = 'blur(6px)';
  g.fillStyle = '#ffffff';
  g.filter = 'blur(3px)';
  g.fillStyle = '#5a5a5a';
  sole(g, W, H, 0);
  g.filter = 'none';
  // crampons (barres en chevron)
  g.fillStyle = '#2a2a2a';
  for (let y = 30; y < H - 24; y += 17) {
    g.save(); g.translate(W / 2, y);
    g.fillRect(-36, -3, 30, 7); g.fillRect(6, -3, 30, 7);
    g.restore();
  }
  g.filter = 'blur(1px)'; g.drawImage(c, 0, 0); g.filter = 'none';
  const normal = heightCanvasToNormal(c, 6);
  // alpha / couleur : fondu sur les bords
  const a = document.createElement('canvas'); a.width = W; a.height = H;
  const ag = a.getContext('2d');
  ag.fillStyle = '#000'; ag.fillRect(0, 0, W, H);
  ag.filter = 'blur(8px)'; ag.fillStyle = '#fff'; sole(ag, W, H, 8);
  const alpha = new THREE.CanvasTexture(a);
  return lunarize(new THREE.MeshStandardMaterial({
    color: 0x8a847b, roughness: 1, metalness: 0, normalMap: normal, normalScale: new THREE.Vector2(0.9, 0.9),
    alphaMap: alpha, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
}
function sole(g, W, H, grow) {
  g.beginPath();
  g.ellipse(W / 2, H * 0.3, 40 + grow, 62 + grow, 0, 0, Math.PI * 2);
  g.ellipse(W / 2, H * 0.76, 33 + grow, 48 + grow, 0, 0, Math.PI * 2);
  g.fill();
  g.fillRect(W / 2 - 30 - grow, H * 0.3, 60 + grow * 2, H * 0.46);
}

// Trace de roue (motif en chevrons répété)
export function trackMaterial() {
  const W = 64, H = 128;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#2c2c2c';
  for (let y = 0; y < H; y += 16) {
    g.beginPath(); g.moveTo(4, y); g.lineTo(W / 2, y + 7); g.lineTo(W - 4, y); g.lineTo(W - 4, y + 5); g.lineTo(W / 2, y + 12); g.lineTo(4, y + 5); g.closePath(); g.fill();
  }
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 3, H); g.fillRect(W - 3, 0, 3, H);
  g.filter = 'blur(1px)'; g.drawImage(c, 0, 0);
  const normal = heightCanvasToNormal(c, 5);
  normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
  return lunarize(new THREE.MeshStandardMaterial({
    color: 0x7c766e, roughness: 1, metalness: 0, normalMap: normal, normalScale: new THREE.Vector2(1.5, 1.5),
    transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
}
