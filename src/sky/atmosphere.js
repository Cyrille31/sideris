import * as THREE from 'three';
import { SKY_GLSL, skyUniforms } from './common.js';

// Fond de ciel : couleur et luminosité issues du modèle de luminance.
export function buildSkyDome() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...skyUniforms },
    vertexShader: `varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `${SKY_GLSL}
      varying vec3 vW;
      void main(){
        vec3 d = normalize(vW);
        if (uAtmo < 0.5) { gl_FragColor = vec4(0.0,0.0,0.0,1.0); return; }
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
        gl_FragColor = vec4(col * L * uSkyDim, 1.0);
      }`,
    side: THREE.BackSide, depthTest: false, depthWrite: false, transparent: true,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1500, 64, 32), mat);
  m.renderOrder = 0; m.frustumCulled = false;
  return m;
}
