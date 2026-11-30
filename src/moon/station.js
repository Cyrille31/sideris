// Base lunaire : module d'habitation, sas (porte ouverte), dôme, panneaux solaires, antenne.
import * as THREE from 'three';
import { heightAt } from './terrain.js';

export function buildStation() {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xe6e4df, roughness: 0.55, metalness: 0.1 });
  const grey = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.5, metalness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.6, metalness: 0.3 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9962e, roughness: 0.35, metalness: 0.5, emissive: 0x1a1000 });
  const panel = new THREE.MeshStandardMaterial({ color: 0x1b2f6b, roughness: 0.25, metalness: 0.6, emissive: 0x020410 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff1c8 });
  const red = new THREE.MeshBasicMaterial({ color: 0xff3020 });
  const regolith = new THREE.MeshStandardMaterial({ color: 0x8e8a83, roughness: 1 });
  const base = heightAt(0, 0);
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, base + y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = cast; m.receiveShadow = true;
    g.add(m); return m;
  };
  // module principal (axe x)
  add(new THREE.CylinderGeometry(2.2, 2.2, 10, 40), white, 0, 2.7, 0, 0, 0, Math.PI / 2);
  for (const x of [-5, 5]) add(new THREE.SphereGeometry(2.2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), white, x, 2.7, 0, 0, 0, x < 0 ? Math.PI / 2 : -Math.PI / 2);
  for (const x of [-3.3, -1.1, 1.1, 3.3]) add(new THREE.TorusGeometry(2.22, 0.06, 8, 40), grey, x, 2.7, 0, 0, Math.PI / 2, 0);
  // pieds
  for (const x of [-4, 0, 4]) for (const z of [-1.4, 1.4]) {
    add(new THREE.CylinderGeometry(0.1, 0.12, 1.2, 8), grey, x, 0.6, z);
    add(new THREE.CylinderGeometry(0.4, 0.45, 0.08, 12), grey, x, 0.04, z);
  }
  // hublots éclairés
  for (const x of [-3.8, -2.2, 2.2, 3.8]) {
    add(new THREE.CircleGeometry(0.28, 20), dark, x, 3.0, 2.19, 0, 0, 0, false);
    add(new THREE.CircleGeometry(0.22, 20), glow, x, 3.0, 2.2, 0, 0, 0, false);
  }
  // sas vers +z
  add(new THREE.CylinderGeometry(1.25, 1.25, 3.2, 28, 1, true), white, 0, 2.2, 3.0, Math.PI / 2, 0, 0);
  add(new THREE.CylinderGeometry(1.2, 1.2, 3.2, 28, 1, true), new THREE.MeshBasicMaterial({ color: 0x7a6d58, side: THREE.BackSide }), 0, 2.2, 3.0, Math.PI / 2, 0, 0, false);
  add(new THREE.CircleGeometry(1.2, 28), new THREE.MeshBasicMaterial({ color: 0xcdb98f }), 0, 2.2, 1.45, 0, 0, 0, false);
  add(new THREE.TorusGeometry(1.27, 0.08, 8, 30), grey, 0, 2.2, 4.55, 0, 0, 0);
  // porte ouverte : intérieur éclairé
  add(new THREE.RingGeometry(1.0, 1.27, 28), grey, 0, 2.2, 4.6, 0, 0, 0, false);
  add(new THREE.PlaneGeometry(0.9, 1.7), new THREE.MeshBasicMaterial({ color: 0xffe9b0 }), 0, 2.15, 1.5, 0, 0, 0, false);
  add(new THREE.BoxGeometry(2.0, 0.06, 3.0), grey, 0, 1.2, 3.0, 0, 0, 0, false);
  const door = add(new THREE.CylinderGeometry(1.05, 1.05, 0.12, 28), grey, 1.1, 2.2, 5.2, Math.PI / 2, 0, 0);
  door.rotation.set(Math.PI / 2, 0, Math.PI / 2.4);
  add(new THREE.SphereGeometry(0.08, 8, 8), red, 1.3, 3.55, 4.6, 0, 0, 0, false);
  // rampe
  const ramp = add(new THREE.BoxGeometry(1.4, 0.08, 3.4), grey, 0, 0.62, 6.1, 0.38, 0, 0);
  for (const s of [-0.7, 0.7]) add(new THREE.BoxGeometry(0.05, 0.6, 3.4), grey, s, 0.95, 6.1, 0.38, 0, 0);
  void ramp;
  // dôme gonflable relié par un tunnel
  add(new THREE.SphereGeometry(3.6, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.85 }), -12, 0, 0);
  add(new THREE.CylinderGeometry(0.9, 0.9, 3.6, 20), white, -7.6, 1.2, 0, 0, 0, Math.PI / 2);
  add(new THREE.CylinderGeometry(3.7, 3.9, 0.6, 40), regolith, -12, 0.2, 0); // berme
  // antenne parabolique
  add(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8), grey, 2.5, 5.9, -0.5);
  const dish = add(new THREE.SphereGeometry(0.9, 24, 12, 0, Math.PI * 2, 0, 0.6), white, 2.5, 7.2, -0.5, -0.9, 0.6, 0);
  dish.material = new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.4, side: THREE.DoubleSide });
  // radiateurs
  add(new THREE.BoxGeometry(3.2, 0.04, 1.4), new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.3, metalness: 0.2 }), -1.5, 5.2, -1.2, 0.25, 0, 0);
  // panneaux solaires
  const arrays = [];
  for (const [x, z] of [[10, -4], [14, -4], [10, 4], [14, 4]]) {
    add(new THREE.CylinderGeometry(0.09, 0.12, 3.2, 8), grey, x, 1.6, z);
    const pv = new THREE.Group();
    pv.position.set(x, base + 3.3, z);
    const p = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.05, 2.2), panel);
    p.castShadow = true; p.receiveShadow = true;
    const fr = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.04, 0.06), grey);
    fr.position.z = 1.1; pv.add(p, fr);
    g.add(pv); arrays.push(pv);
  }
  // câbles et caisses
  for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.8, 0.6, 0.6), i % 2 ? gold : white, 4.5 + (i % 3) * 0.9, 0.3, 5.2 + Math.floor(i / 3) * 0.8, 0, i * 0.3, 0);
  // projecteur près de la porte
  const lamp = new THREE.PointLight(0xffe4b5, 6, 14, 2);
  lamp.position.set(0, base + 3.8, 5.2);
  g.add(lamp);
  add(new THREE.BoxGeometry(0.3, 0.15, 0.2), glow, 0, 3.75, 4.7, 0, 0, 0, false);
  // drapeau
  add(new THREE.CylinderGeometry(0.025, 0.025, 2.6, 6), grey, -3.5, 1.3, 5.5);
  const flag = add(new THREE.PlaneGeometry(1.2, 0.8), new THREE.MeshStandardMaterial({ map: flagTexture(), side: THREE.DoubleSide, roughness: 0.8 }), -2.9, 2.2, 5.5, 0, 0, 0);
  void flag;

  // collisions (cercles au sol)
  const colliders = [
    { x: -3.5, z: 0, r: 2.4 }, { x: 0, z: 0, r: 2.4 }, { x: 3.5, z: 0, r: 2.4 }, { x: 0, z: 2.8, r: 1.4 },
    { x: -12, z: 0, r: 3.9 }, { x: -7.6, z: 0, r: 1.0 }, { x: 5.4, z: 5.6, r: 1.2 },
    ...[[10, -4], [14, -4], [10, 4], [14, 4]].map(([x, z]) => ({ x, z, r: 0.3 })),
  ];
  return { group: g, colliders, arrays, spawn: new THREE.Vector3(0, 0, 9.5), base };
}

function flagTexture() {
  const c = document.createElement('canvas'); c.width = 96; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#002395'; g.fillRect(0, 0, 32, 64);
  g.fillStyle = '#ffffff'; g.fillRect(32, 0, 32, 64);
  g.fillStyle = '#ed2939'; g.fillRect(64, 0, 32, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
