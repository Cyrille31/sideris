// Mode rouge : tout l'écran (ciel, menus, cartes) en rouge et noir, pour garder les yeux habitués à la nuit.
import * as THREE from 'three';
import { state, onState } from '../state.js';

let key = '';
export function initRedMode() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', 0); svg.setAttribute('height', 0); svg.style.position = 'absolute';
  svg.innerHTML = '<filter id="redNight" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%"><feColorMatrix type="matrix"/></filter>';
  document.body.appendChild(svg);
  const upd = () => {
    const k = `${!!state.redMode}|${state.redLevel}`; if (k === key) return; key = k;
    // la clarté de chaque couleur (le bleu compris) passe dans le rouge ; ni vert ni bleu
    const L = state.redLevel ?? 0.7, r = (x) => (x * L).toFixed(3);
    svg.querySelector('feColorMatrix').setAttribute('values', `${r(0.45)} ${r(0.45)} ${r(0.3)} 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0`);
    document.documentElement.classList.toggle('redNight', !!state.redMode);
  };
  onState(upd); upd();
}

// image envoyée directement au casque (suivi par la caméra) : le filtre de la page ne s'y applique pas, on ne garde que le rouge
let quad = null;
export function redPass(renderer) {
  if (!quad) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true,
      uniforms: { uL: { value: 1 } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform float uL; void main() { gl_FragColor = vec4(uL, 0.0, 0.0, 1.0); }' }));
    m.frustumCulled = false; quad = { s: new THREE.Scene(), c: new THREE.Camera(), m }; quad.s.add(m);
  }
  quad.m.material.uniforms.uL.value = state.redLevel ?? 0.7;
  renderer.render(quad.s, quad.c);
}
