// Station spatiale internationale : maquette simplifiée à l'échelle (mètres), affichée à sa vraie distance,
// avec sa vraie orientation (vol en attitude LVLH : avant = sens de la marche, bas = vers la Terre)
// et éclairée par le Soleil. Repère de la maquette : X = sens de la marche, Y = tribord, Z = nadir (vers la Terre).
import * as THREE from 'three';

const M = {
  module: new THREE.MeshStandardMaterial({ color: 0xe8e6e0, roughness: 0.55, metalness: 0.15 }),
  ru: new THREE.MeshStandardMaterial({ color: 0xd9d6cc, roughness: 0.6, metalness: 0.1 }),
  truss: new THREE.MeshStandardMaterial({ color: 0x9a9a98, roughness: 0.5, metalness: 0.6 }),
  array: new THREE.MeshStandardMaterial({ color: 0x8a5a22, roughness: 0.35, metalness: 0.35, side: THREE.DoubleSide, emissive: 0x000000 }),
  arrayRu: new THREE.MeshStandardMaterial({ color: 0x1d2b55, roughness: 0.35, metalness: 0.3, side: THREE.DoubleSide }),
  radiator: new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.7, metalness: 0.05, side: THREE.DoubleSide }),
  frame: new THREE.MeshStandardMaterial({ color: 0x55534d, roughness: 0.6, metalness: 0.4 }),
};

// cylindre d'axe donné ('x' ou 'y'), centre (x, y, z), longueur L, diamètre D
function cyl(g, axis, x, y, z, L, D, mat = M.module) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(D / 2, D / 2, L, 20), mat);
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
function box(g, x, y, z, sx, sy, sz, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

export class IssModel {
  constructor() {
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(10, 1, 1, 10);
    this.cam.matrixAutoUpdate = true;
    this.root = new THREE.Group();
    this.root.matrixAutoUpdate = false;
    this.scene.add(this.root);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.scene.add(this.sun, this.sun.target);
    this.amb = new THREE.AmbientLight(0x8899bb, 0.12);
    this.scene.add(this.amb);
    this.arrays = [];
    this.build();
    this.visible = false;
  }

  build() {
    const g = this.root;
    const zT = -3.2; // poutre au-dessus (côté zénith) des modules
    // poutre principale (109 m)
    box(g, 0, 0, zT, 3.0, 109, 2.6, M.truss);
    // segment américain (à l'avant) : Harmony, Destiny, Unity
    cyl(g, 'x', 16, 0, 0, 7.2, 4.4);            // Harmony (nœud 2)
    cyl(g, 'x', 7.5, 0, 0, 8.5, 4.3);           // Destiny
    cyl(g, 'x', 1.0, 0, 0, 5.5, 4.6);           // Unity (nœud 1)
    cyl(g, 'x', 21.5, 0, 0, 3.5, 1.8);          // adaptateur d'amarrage (avant)
    cyl(g, 'y', 16, 6.5, 0, 6.9, 4.5);          // Columbus (tribord)
    cyl(g, 'y', 16, -8.5, 0, 11.2, 4.4);        // Kibo (bâbord)
    box(g, 16, -16.5, 0, 4, 5, 0.6, M.frame);   // plateforme extérieure de Kibo
    cyl(g, 'y', 1.0, -4.8, 0, 4.0, 4.0);        // Quest (sas)
    cyl(g, 'y', 1.0, 4.8, 0, 6.7, 4.4);         // Tranquility + Cupola (vers la Terre)
    cyl(g, 'x', 1.0, 6.8, 2.6, 1.5, 2.9);       // Cupola
    // segment russe (à l'arrière) : Zarya, Zvezda
    cyl(g, 'x', -9.5, 0, 0, 12.6, 4.1, M.ru);   // Zarya
    cyl(g, 'x', -22.5, 0, 0, 13.1, 4.15, M.ru); // Zvezda
    cyl(g, 'x', -30.5, 0, 0, 3.0, 2.2, M.ru);   // vaisseau amarré à l'arrière
    cyl(g, 'y', -16.5, 0, -3.5, 1, 2.6, M.ru);  // Poisk (zénith)
    cyl(g, 'x', -16.5, 0, 4.5, 7, 2.6, M.ru);   // Prichal / Nauka (nadir)
    // petits panneaux russes (Zvezda, Zarya)
    for (const [x, len] of [[-24, 14.5], [-10, 10.7]]) {
      for (const sgn of [-1, 1]) box(g, x, sgn * (2.3 + len / 2), 0, 3.0, len, 0.05, M.arrayRu);
    }
    // radiateurs principaux (S1 / P1), pendants vers la Terre
    for (const sgn of [-1, 1]) {
      for (let k = 0; k < 3; k++) box(g, -3 + k * 0.05, sgn * (13 + k * 2.2), zT + 1.3 + 11.5, 0.05, 1.2, 23, M.radiator).rotation.y = 0.0;
      box(g, 0, sgn * 15, zT + 1.3 + 11.5, 11, 0.05, 23, M.radiator);
    }
    // radiateurs des panneaux (petits, sur P4 / S4 / P6 / S6)
    // 8 ailes de panneaux solaires (4 groupes de 2), tournant autour de l'axe de la poutre pour viser le Soleil
    for (const y of [-49, -36, 36, 49]) {
      const a = new THREE.Group();
      a.position.set(0, y, zT);
      for (const sgn of [-1, 1]) {
        box(a, 0, 0, sgn * (1.5 + 17.5), 0.08, 11.6, 35, M.array);
        box(a, 0, 0, sgn * (1.5 + 17.5), 0.3, 0.3, 35, M.frame); // mât
      }
      box(a, 0, 0, 0, 1.6, 2.5, 3.2, M.frame); // boîtier du joint
      g.add(a);
      this.arrays.push(a);
    }
    // panneaux iROSA (ajoutés devant une partie des grandes ailes)
    for (const a of this.arrays) {
      for (const sgn of [-1, 1]) box(a, 0.6, 0, sgn * (1.5 + 9.5), 0.05, 6, 19, M.array);
    }
  }

  // sat : satellite (s.ecf, s.vel en km, km/s) ; site : {lat, lon} ; sunEcef : direction du Soleil
  // world = (Est, Haut, -Nord) du lieu ; retourne la distance en mètres
  update(sat, site, sunEcef) {
    if (!sat || !sat.ecf || !sat.vel || !sat.world) return null;
    const la = site.lat * Math.PI / 180, lo = site.lon * Math.PI / 180;
    const sl = Math.sin(la), cl = Math.cos(la), so = Math.sin(lo), co = Math.cos(lo);
    const E = [-so, co, 0], N = [-sl * co, -sl * so, cl], U = [cl * co, cl * so, sl];
    const dot = (a, b) => a[0] * b.x + a[1] * b.y + a[2] * b.z;
    const toW = (v) => new THREE.Vector3(dot(E, v), dot(U, v), -dot(N, v));
    const r = sat.ecf;
    // vitesse dans le repère inertiel ≈ vitesse terrestre + rotation de la Terre (ω × r)
    const w = 7.2921159e-5;
    const vin = { x: sat.vel.x - w * r.y, y: sat.vel.y + w * r.x, z: sat.vel.z };
    const rW = toW(r).normalize();
    const nadir = rW.clone().negate();
    let fwd = toW(vin);
    fwd.addScaledVector(rW, -fwd.dot(rW)).normalize();
    const star = new THREE.Vector3().crossVectors(nadir, fwd).normalize(); // Y = Z × X
    const range = sat.range * 1000;
    const pos = sat.world.clone().normalize().multiplyScalar(range);
    const m = new THREE.Matrix4().makeBasis(fwd, star, nadir);
    m.setPosition(pos);
    this.root.matrix.copy(m);
    this.root.matrixWorldNeedsUpdate = true;
    // Soleil : direction dans le repère du lieu, puis dans celui de la maquette
    const sunW = toW(sunEcef).normalize();
    this.sun.position.copy(pos).addScaledVector(sunW, 1000);
    this.sun.target.position.copy(pos);
    this.sun.target.updateMatrixWorld();
    this.sun.intensity = sat.lit ? 3.2 : 0;
    this.amb.intensity = sat.lit ? 0.12 : 0.05;
    // les ailes tournent autour de la poutre (axe Y) : leur normale (X local) vers le Soleil projeté
    const sb = new THREE.Vector3(sunW.dot(fwd), sunW.dot(star), sunW.dot(nadir));
    const th = Math.atan2(-sb.z, sb.x);
    for (const a of this.arrays) a.rotation.y = th;
    return range;
  }

  // rendu après le ciel, avec la même caméra (orientation et champ), plage de profondeur autour de la station
  render(r, skyCam, range) {
    const c = this.cam;
    c.position.set(0, 0, 0);
    c.quaternion.copy(skyCam.quaternion);
    c.updateMatrixWorld();
    c.projectionMatrix.copy(skyCam.projectionMatrix);
    const n = Math.max(1, range - 200), f = range + 200, e = c.projectionMatrix.elements;
    e[10] = -(f + n) / (f - n); e[14] = (-2 * f * n) / (f - n);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    r.clearDepth();
    r.render(this.scene, c);
  }
}

// longueur de la station (m) pour le cadrage « zoom sur l'ISS »
export const ISS_SPAN = 109;
