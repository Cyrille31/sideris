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
    if (r.x > 0.3) continue;
    vec2 ctr = (c + 0.25 + 0.5 * rh2(c + 7.3)) * cell;
    float rad = cell * (0.12 + 0.3 * r.y * r.y);
    float d = length(p - ctr) / rad;
    if (d < 1.0) h += (d*d - 1.0) * rad * 0.22 + pow(d, 8.0) * rad * 0.05;
    else h += exp(-(d-1.0)*(d-1.0)/0.08) * rad * 0.05;
  }
  return h;
}
float microH(vec2 p){
  return mcrat(p, 1.3) + mcrat(p + 31.0, 0.45) * 0.9 + (rfbm(p * 3.0) - 0.5) * 0.035 + (rn(p * 22.0) - 0.5) * 0.006;
}
`;

export function regolithMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0x9a968f, roughness: 1, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\n' + NOISE_GLSL)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 wp = vWPos.xz;
        float alb = 0.82 + 0.22 * rfbm(wp * 0.05) + 0.12 * (rfbm(wp * 0.6) - 0.5) + 0.06 * (rn(wp * 9.0) - 0.5);
        diffuseColor.rgb *= alb;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float dist = length(vWPos - cameraPosition);
          float fade = 1.0 - smoothstep(15.0, 70.0, dist);
          if (fade > 0.0) {
            float e = 0.02;
            float h0 = microH(wp);
            float hx = microH(wp + vec2(e, 0.0)) - h0;
            float hz = microH(wp + vec2(0.0, e)) - h0;
            vec3 pw = vec3(-hx / e, 0.0, -hz / e) * fade;
            normal = normalize(normal + mat3(viewMatrix) * pw);
          }
        }`);
  };
  return mat;
}

// Génère une texture de hauteur sur canvas puis la carte de normales correspondante.
function heightCanvasToNormal(canvas, strength) {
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
  return new THREE.MeshStandardMaterial({
    color: 0x8a8781, roughness: 1, metalness: 0, normalMap: normal, normalScale: new THREE.Vector2(2.2, 2.2),
    alphaMap: alpha, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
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
  return new THREE.MeshStandardMaterial({
    color: 0x7f7c76, roughness: 1, metalness: 0, normalMap: normal, normalScale: new THREE.Vector2(1.5, 1.5),
    transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}
