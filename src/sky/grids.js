import * as THREE from 'three';
import { SKY_R } from './stars.js';

function lineMat(color, opacity) {
  return new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
}

// Grille sphérique : axe polaire = y local. Méridiens tous les stepLon°, parallèles tous les stepLat°.
export function sphereGrid({ stepLon, stepLat, color, opacity, r = SKY_R * 0.97, equatorColor }) {
  const pts = [];
  const seg = 120;
  const toV = (lon, lat) => new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)).multiplyScalar(r);
  for (let lon = 0; lon < 360; lon += stepLon) {
    for (let k = 0; k < seg; k++) {
      const a = THREE.MathUtils.degToRad(-90 + (180 * k) / seg), b = THREE.MathUtils.degToRad(-90 + (180 * (k + 1)) / seg);
      const L = THREE.MathUtils.degToRad(lon);
      pts.push(toV(L, a), toV(L, b));
    }
  }
  for (let lat = -90 + stepLat; lat < 90; lat += stepLat) {
    if (lat === 0 && equatorColor) continue;
    for (let k = 0; k < seg * 2; k++) {
      const L = THREE.MathUtils.degToRad(lat);
      pts.push(toV((2 * Math.PI * k) / (seg * 2), L), toV((2 * Math.PI * (k + 1)) / (seg * 2), L));
    }
  }
  const g = new THREE.Group();
  const grid = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat(color, opacity));
  grid.frustumCulled = false; grid.renderOrder = 4;
  g.add(grid);
  if (equatorColor) {
    const eq = greatCircle(new THREE.Vector3(0, 1, 0), equatorColor, 0.8, r);
    g.add(eq);
  }
  return g;
}

export function greatCircle(normal, color, opacity, r = SKY_R * 0.97) {
  const n = normal.clone().normalize();
  const a = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(n, a).normalize();
  const v = new THREE.Vector3().crossVectors(n, u);
  const pts = [];
  for (let k = 0; k <= 360; k++) {
    const t = (k * Math.PI) / 180;
    pts.push(u.clone().multiplyScalar(Math.cos(t) * r).addScaledVector(v, Math.sin(t) * r));
  }
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat(color, opacity));
  line.frustumCulled = false; line.renderOrder = 4;
  return line;
}

// Écliptique J2000 dans le repère local céleste (x=X, y=Z, z=-Y)
export function eclipticLine() {
  const eps = THREE.MathUtils.degToRad(23.4392911);
  // pôle de l'écliptique en équatorial : (0, -sin e, cos e) -> local (0, cos e, sin e)
  return greatCircle(new THREE.Vector3(0, Math.cos(eps), Math.sin(eps)), 0xe0b040, 0.8);
}
