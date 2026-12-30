// Personnages de la base : corps, vêtements et cheveux issus de MakeHuman (CC0), assemblés par tools/people.py.
// Squelette posé par calcul (bras et jambes par cinématique inverse), regard, clignements, sourire et parole.
import * as THREE from 'three';

const BASE = import.meta.env?.BASE_URL || '/';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();

async function readBin(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url} : ${r.status}`);
  let b = await r.arrayBuffer(); const h = new Uint8Array(b, 0, 2);
  // (certains serveurs décompressent déjà le fichier)
  if (h[0] === 0x1f && h[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  return { head, b, o: 4 + n };
}

const loader = new THREE.TextureLoader();
const tex = (f, srgb = true) => { const t = loader.load(`${BASE}crew/${f}.webp`); t.flipY = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };

export async function loadPerson(name, opt = {}) {
  const { head, b, o } = await readBin(`${BASE}crew/${name}.bin`);
  const group = new THREE.Group(), bones = {}, list = [];
  for (const d of head.bones) {
    const k = new THREE.Bone(); k.name = d.n; k.userData.h = V(...d.h); k.userData.t = V(...d.t);
    if (d.p >= 0) { k.position.copy(k.userData.h).sub(list[d.p].userData.h); list[d.p].add(k); } else { k.position.copy(k.userData.h); group.add(k); }
    bones[d.n] = k; list.push(k);
  }
  group.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(list);
  const mats = opt.materials(tex, name), meshes = [];
  for (const p of head.parts) {
    const g = new THREE.BufferGeometry(), at = (T, off, n, s, norm) => new THREE.BufferAttribute(new T(b, o + off, n * s), s, norm);
    const pos = new Float32Array(p.nv * 3), q = new Int16Array(b, o + p.pos, p.nv * 3); for (let i = 0; i < pos.length; i++) pos[i] = q[i] / 15000;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', at(Int8Array, p.nor, p.nv, 4, true)); g.setAttribute('uv', at(Uint16Array, p.uv, p.nv, 2, true));
    g.setAttribute('skinIndex', at(Uint8Array, p.si, p.nv, 4, false)); g.setAttribute('skinWeight', at(Uint8Array, p.sw, p.nv, 4, true));
    g.setIndex(at(Uint16Array, p.idx, p.ni, 1, false));
    const names = Object.keys(p.mo);
    if (names.length) {
      g.morphTargetsRelative = true;
      g.morphAttributes.position = names.map((k) => { const s = new Int16Array(b, o + p.mo[k], p.nv * 3), f = new Float32Array(s.length); for (let i = 0; i < f.length; i++) f[i] = s[i] / 200000; const a = new THREE.BufferAttribute(f, 3); a.name = k; return a; });
    }
    const m = new THREE.SkinnedMesh(g, mats[p.k]);
    m.frustumCulled = false; m.receiveShadow = true; m.userData.kind = p.k;
    if (p.k === 'hair' || p.k === 'eyelashes' || p.k === 'eyebrows') m.renderOrder = 1;
    group.add(m); m.bind(skel, new THREE.Matrix4()); m.updateMorphTargets(); meshes.push(m);
  }
  return new Person(group, bones, meshes);
}

const _a = V(), _b = V(), _q = Q(), _q2 = Q();
export class Person {
  constructor(group, bones, meshes) { this.group = group; this.b = bones; this.meshes = meshes; this.w = {}; for (const k in bones) this.w[k] = Q(); }
  morph(k, v) { for (const m of this.meshes) { const i = m.morphTargetDictionary && m.morphTargetDictionary[k]; if (i !== undefined) m.morphTargetInfluences[i] = v; } }
  reset() { for (const k in this.b) this.b[k].quaternion.identity(); }
  // orientation (repère du personnage) du parent d'un os
  parentQ(k, out) { out.identity(); for (let p = this.b[k].parent; p && p.isBone; p = p.parent) out.premultiply(p.quaternion); return out; }
  // position (repère du personnage) d'un os dans la pose actuelle
  at(k, out) { const c = []; for (let p = this.b[k]; p && p.isBone; p = p.parent) c.push(p); out.set(0, 0, 0); for (const p of c) out.applyQuaternion(p.quaternion).add(p.position); return out; }
  // donne à l'os une orientation exprimée dans le repère du personnage
  setQ(k, q) { this.b[k].quaternion.copy(this.parentQ(k, _q2).invert()).multiply(q); }
  // membre à deux os : l'extrémité (end) va en T, l'articulation du milieu vers « pole »
  limb(up, low, end, T, pole, roll = 0) {
    const A = this.b[up].userData.h, B = this.b[low].userData.h, C = this.b[end].userData.h, l1 = A.distanceTo(B), l2 = B.distanceTo(C);
    const S = this.at(up, V()), d = T.clone().sub(S), L = Math.min(d.length(), (l1 + l2) * 0.999), n = d.normalize();
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const p = pole.clone().addScaledVector(n, -pole.dot(n)).normalize(), M = S.clone().addScaledVector(n, x).addScaledVector(p, y), E = S.clone().addScaledVector(n, L);
    // repère de chaque segment : direction + normale du plan du coude
    const fr = (dir, nor) => { const z = nor.clone().addScaledVector(dir, -nor.dot(dir)).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(dir, z, dir.clone().cross(z))); };
    const r0 = B.clone().sub(A).normalize(), r1 = C.clone().sub(B).normalize(); let rn = r0.clone().cross(r1); if (rn.length() < 0.02 || this.restN) rn = this.restNormal(up); rn.normalize();
    const nn = n.clone().cross(p).negate().normalize();
    const q1 = fr(M.clone().sub(S).normalize(), nn).multiply(fr(r0, rn).invert()), q2 = fr(E.clone().sub(M).normalize(), nn).multiply(fr(r1, rn).invert());
    this.setQ(up, q1); if (roll) q2.premultiply(_q.setFromAxisAngle(E.clone().sub(M).normalize(), roll)); this.setQ(low, q2);
  }
  // axe de flexion au repos : coude (plie vers l'avant), genou (plie vers l'arrière)
  restNormal(up) {
    const leg = up.startsWith('upperleg'); if (leg) return V(1, 0, 0);
    const s = up.endsWith('L') ? 1 : -1, A = this.b[up].userData.h, C = this.b['wrist.' + up.slice(-1)].userData.h;
    void s; return C.clone().sub(A).normalize().cross(V(0, 0, 1)).normalize();
  }
}

// matières : peau, yeux, cheveux, tissu (« tweak » : réglages propres à chacun)
export function personMaterials(tweak = {}) {
  return (t, n) => {
    const S = (o) => new THREE.MeshStandardMaterial(o), skin = t(n + '_skin');
    const cut = { transparent: false, alphaTest: 0.4, side: THREE.DoubleSide, alphaToCoverage: true };
    return {
      // la lumière traverse un peu la peau : léger fond rougeâtre dans les ombres
      skin: S({ map: skin, roughness: 0.52, emissive: tweak.glow ?? 0x2a120a, emissiveMap: skin, envMapIntensity: 0.7 }),
      eyes: S({ map: t(n + '_eyes'), roughness: 0.08, alphaTest: 0.3, envMapIntensity: 1.4 }),
      eyebrows: S({ map: t(n + '_brows'), color: tweak.brow ?? 0xffffff, roughness: 0.9, transparent: true, depthWrite: false }),
      eyelashes: S({ map: t(n + '_lashes'), roughness: 0.9, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
      teeth: S({ map: t('teeth'), roughness: 0.3 }),
      hair: S({ map: t(n + '_hair'), color: tweak.hair ?? 0xffffff, roughness: 0.6, envMapIntensity: 0.6, ...cut }),
      outfit: S({ map: t(n + '_outfit'), normalMap: t(n + '_outfit_n', false), roughness: 0.88, envMapIntensity: 0.6 }),
      shoes: S({ map: t(n + '_shoes'), roughness: 0.6 }),
    };
  };
}
