import * as THREE from 'three';
import { SKY_GLSL, SKY_COLOR_GLSL, skyUniforms } from './common.js';

// Fond de ciel : couleur et luminosité issues du modèle de luminance.
export function buildSkyDome() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...skyUniforms },
    vertexShader: `varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `${SKY_GLSL}${SKY_COLOR_GLSL}
      varying vec3 vW;
      void main(){
        vec3 d = normalize(vW);
        if (uAtmo < 0.5) { gl_FragColor = vec4(0.0,0.0,0.0,1.0); return; }
        gl_FragColor = vec4(skyColor(d), 1.0);
      }`,
    side: THREE.BackSide, depthTest: false, depthWrite: false, transparent: true,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1500, 64, 32), mat);
  m.renderOrder = 0; m.frustumCulled = false;
  return m;
}
