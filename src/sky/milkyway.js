// Voie lactée : polygones d3-celestial (5 niveaux d'opacité) rastérisés en texture équirectangulaire.
import * as THREE from 'three';
import { SKY_GLSL, skyUniforms } from './common.js';
import { SKY_R } from './stars.js';

export async function buildMilkyWay(base) {
  const levels = await fetch(base + 'data/milkyway.json').then((r) => r.json());
  const W = 2048, H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.filter = 'blur(3px)';
  ctx.globalCompositeOperation = 'lighter';
  const X = (ra) => (ra / 360) * W;
  const Y = (dec) => ((90 - dec) / 180) * H;
  for (const multi of levels) {
    ctx.fillStyle = 'rgba(255,255,255,0.19)';
    for (const poly of multi) {
      for (const shift of [-W, 0, W]) {
        ctx.beginPath();
        for (const ring of poly) {
          let prev = null;
          ring.forEach(([lon, lat], k) => {
            let ra = (lon + 360) % 360;
            if (prev !== null) { while (ra - prev > 180) ra -= 360; while (ra - prev < -180) ra += 360; }
            prev = ra;
            const x = X(ra) + shift, y = Y(lat);
            if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          });
          ctx.closePath();
        }
        ctx.fill('evenodd');
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  const geo = new THREE.SphereGeometry(SKY_R * 0.99, 96, 48);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...skyUniforms, map: { value: tex }, uGain: { value: 1 } },
    vertexShader: `varying vec3 vLocal; varying vec3 vWorld;
      void main(){ vLocal = position; vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${SKY_GLSL}
      uniform sampler2D map; uniform float uGain; varying vec3 vLocal; varying vec3 vWorld;
      void main(){
        vec3 l = normalize(vLocal);
        float ra = atan(-l.z, l.x); if (ra < 0.0) ra += 6.2831853;
        float dec = asin(clamp(l.y, -1.0, 1.0));
        vec2 uv = vec2(ra / 6.2831853, 0.5 + dec / 3.14159265);
        float v = texture2D(map, uv).r;
        vec3 d = normalize(vWorld);
        if (dot(d, uOcc.xyz) > uOcc.w) discard; // derrière le disque du Soleil
        float B = skyB(d) * uSkyDim;
        float contrast = 1.0 / (1.0 + B / 70.0);
        float ext = pow(10.0, -0.4 * extinction(d));
        float a = v * contrast * ext * uGain * 0.42 * pow(uSkyDim, 0.25); // (au fort zoom : pas de voile gris uniforme)
        gl_FragColor = vec4(vec3(0.82, 0.86, 1.0) * a, 1.0);
      }`,
    side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 1;
  mesh.frustumCulled = false;
  return mesh;
}
