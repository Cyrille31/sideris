// Calculs astronomiques : repères (Terre / Lune), positions des astres.
import * as A from 'astronomy-engine';
import * as THREE from 'three';

export const AU_KM = 149597870.7;
export const RADII = { // km
  Sun: 695700, Mercury: 2439.7, Venus: 6051.8, Earth: 6371.0, Moon: 1737.4, Mars: 3389.5,
  Jupiter: 69911, Saturn: 58232, Uranus: 25362, Neptune: 24622,
  Io: 1821.6, Europa: 1560.8, Ganymede: 2634.1, Callisto: 2410.3,
  Mimas: 198.2, Enceladus: 252.1, Tethys: 531.1, Dione: 561.4, Rhea: 763.8, Titan: 2574.7, Iapetus: 734.5, Phobos: 11.1, Deimos: 6.2,
};
export const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
export const FR_NAMES = {
  Sun: 'Soleil', Moon: 'Lune', Earth: 'Terre', Mercury: 'Mercure', Venus: 'Vénus', Mars: 'Mars',
  Jupiter: 'Jupiter', Saturn: 'Saturne', Uranus: 'Uranus', Neptune: 'Neptune',
  Io: 'Io', Europa: 'Europe', Ganymede: 'Ganymède', Callisto: 'Callisto',
  Mimas: 'Mimas', Enceladus: 'Encelade', Tethys: 'Téthys', Dione: 'Dioné', Rhea: 'Rhéa', Titan: 'Titan', Iapetus: 'Japet', Phobos: 'Phobos', Deimos: 'Déimos',
};

// Repère « local céleste » de three.js : (x, y, z)_three = (X, Z, -Y)_équatorial
export function eqToLocal(v, out = new THREE.Vector3()) { return out.set(v.x, v.z, -v.y); }

// Horizontal astronomy-engine (x=Nord, y=Ouest, z=Zénith) -> monde three (x=Est, y=Haut, z=Sud)
function horToWorld(v) { return new THREE.Vector3(-v.y, v.z, -v.x); }

const D2R = Math.PI / 180;

// Matrice 3x3 (lignes) passive : corps <- EQJ, convention IAU
function bodyFixedFromEqj(body, time) {
  const ax = A.RotationAxis(body, time);
  const a = ax.ra * 15 * D2R, d = ax.dec * D2R, w = ax.spin * D2R;
  const rz = (t) => [[Math.cos(t), Math.sin(t), 0], [-Math.sin(t), Math.cos(t), 0], [0, 0, 1]];
  const rx = (t) => [[1, 0, 0], [0, Math.cos(t), Math.sin(t)], [0, -Math.sin(t), Math.cos(t)]];
  return mul3(rz(w), mul3(rx(Math.PI / 2 - d), rz(Math.PI / 2 + a)));
}
function mul3(a, b) {
  const r = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) r[i][j] += a[i][k] * b[k][j];
  return r;
}
function apply3(m, v) {
  return { x: m[0][0] * v.x + m[0][1] * v.y + m[0][2] * v.z, y: m[1][0] * v.x + m[1][1] * v.y + m[1][2] * v.z, z: m[2][0] * v.x + m[2][1] * v.y + m[2][2] * v.z };
}
function applyT3(m, v) {
  return { x: m[0][0] * v.x + m[1][0] * v.y + m[2][0] * v.z, y: m[0][1] * v.x + m[1][1] * v.y + m[2][1] * v.z, z: m[0][2] * v.x + m[1][2] * v.y + m[2][2] * v.z };
}

// Rotation (Matrix4) du repère local d'un corps (texture) vers le repère local céleste three
export function bodyOrientation(body, time, out = new THREE.Matrix4()) {
  const m = bodyFixedFromEqj(body, time); // bf <- eqj ; on veut eqj <- bf = transposée
  const col = (i) => { const v = applyT3(m, { x: i === 0 ? 1 : 0, y: i === 1 ? 1 : 0, z: i === 2 ? 1 : 0 }); return eqToLocal(v); };
  const X = col(0), Y = col(1), Z = col(2);
  // local three du corps : x=X_bf, y=Z_bf, z=-Y_bf
  return out.makeBasis(X, Z, Y.clone().negate());
}

// [nom, demi-grand axe (km), longitude moyenne à J2000 (°), mouvement moyen (°/jour)]
const MEAN_SATS = {
  Saturn: [['Mimas', 185539, 160.374, 381.994497], ['Enceladus', 238042, 182.269, 262.7318996], ['Tethys', 294672, 188.411, 190.6979085],
    ['Dione', 377415, 176.962, 131.5349316], ['Rhea', 527068, 52.442, 79.6900478], ['Titan', 1221865, 11.902, 22.5769768], ['Iapetus', 3560854, 194.5, 4.5379572]],
  Mars: [['Phobos', 9376, 88.9, 1128.8447569], ['Deimos', 23458, 250.583, 285.1618790]],
};

// aire commune de deux disques (rayons r1, r2, centres à la distance d)
function discOverlap(r1, r2, d) {
  if (d >= r1 + r2) return 0;
  if (d <= Math.abs(r1 - r2)) return Math.PI * Math.min(r1, r2) ** 2;
  const a1 = Math.acos(Math.max(-1, Math.min(1, (d * d + r1 * r1 - r2 * r2) / (2 * d * r1))));
  const a2 = Math.acos(Math.max(-1, Math.min(1, (d * d + r2 * r2 - r1 * r1) / (2 * d * r2))));
  return r1 * r1 * a1 + r2 * r2 * a2 - 0.5 * Math.sqrt(Math.max(0, (-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2)));
}
// lumière reçue par un point (km, géocentrique) dans l'ombre de la Terre : 1 hors de l'ombre,
// pénombre progressive, ombre très sombre (rougeâtre, voir le shader de la Lune)
export const SHADOW_K = { rE: 6378 * 1.02, ku: (696000 - 6378) / 149.6e6, kp: (696000 + 6378) / 149.6e6 };
export function earthShadow(P, axis) {
  const x = P.x * axis.x + P.y * axis.y + P.z * axis.z;
  if (x <= 0) return 1;
  const dx = P.x - x * axis.x, dy = P.y - x * axis.y, dz = P.z - x * axis.z;
  const d = Math.hypot(dx, dy, dz);
  const rU = SHADOW_K.rE - x * SHADOW_K.ku, rP = SHADOW_K.rE + x * SHADOW_K.kp;
  if (d >= rP) return 1;
  if (d >= rU) return 0.002 + (1 - 0.002) * Math.sqrt((d - rU) / (rP - rU));
  return 0.0002 + 0.0018 * (d / rU) ** 2;
}

export class Sky {
  constructor() {
    this.celestialMatrix = new THREE.Matrix4(); // local céleste -> monde
    this.bodies = {};  // nom -> { local: Vector3 unitaire, distKm, angRadius, mag, phaseAngle }
    this.sunWorld = new THREE.Vector3();
    this.moonWorld = new THREE.Vector3();
    this.moonPhaseAngle = 180;
  }

  // mode: 'earth' | 'moon' ; site: {lat, lon}
  // freeze : repère figé (toWorld et position de l'observateur) pour les vitesses ≥ 1 jour/s
  // ship : vaisseau (sky/ship.js), l'observateur est dans l'espace : la Terre et la Lune sont toutes deux visibles
  update(date, mode, site, freeze = null, ship = null) {
    const time = A.MakeTime(date);
    this.time = time;
    this.mode = mode;
    let toWorld; // fonction EQJ -> monde
    let observerEqj; // position observateur (UA, EQJ, géocentrique)
    if (ship) { ({ toWorld, observerEqj } = ship.at(date)); freeze = null; }
    else if (mode === 'earth') {
      const obs = new A.Observer(site.lat, site.lon, 0);
      this.observer = obs;
      const rot = A.Rotation_EQJ_HOR(time, obs);
      toWorld = (v) => horToWorld(A.RotateVector(rot, new A.Vector(v.x, v.y, v.z, time)));
      observerEqj = A.ObserverVector(time, obs, false);
    } else {
      const m = bodyFixedFromEqj(A.Body.Moon, time);
      const la = site.lat * D2R, lo = site.lon * D2R;
      const up = { x: Math.cos(la) * Math.cos(lo), y: Math.cos(la) * Math.sin(lo), z: Math.sin(la) };
      const east = { x: -Math.sin(lo), y: Math.cos(lo), z: 0 };
      const north = { x: -Math.sin(la) * Math.cos(lo), y: -Math.sin(la) * Math.sin(lo), z: Math.cos(la) };
      const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
      toWorld = (v) => { const b = apply3(m, v); return new THREE.Vector3(dot(b, east), dot(b, up), -dot(b, north)); };
      const gm = A.GeoMoon(time);
      const siteEqj = applyT3(m, up);
      const r = RADII.Moon / AU_KM;
      observerEqj = { x: gm.x + siteEqj.x * r, y: gm.y + siteEqj.y * r, z: gm.z + siteEqj.z * r };
    }
    if (freeze) {
      toWorld = freeze.toWorld;
      // position de l'observateur : centre de la Terre (ou de la Lune), pour éviter l'oscillation diurne
      if (mode === 'earth') observerEqj = { x: 0, y: 0, z: 0 };
      else { const gm = A.GeoMoon(time); observerEqj = { x: gm.x, y: gm.y, z: gm.z }; }
    }
    // Matrice local céleste -> monde. Base locale : x=X_eq, y=Z_eq, z=-Y_eq
    const ex = toWorld({ x: 1, y: 0, z: 0 });
    const ez = toWorld({ x: 0, y: 0, z: 1 });
    const ey = toWorld({ x: 0, y: 1, z: 0 });
    this.celestialMatrix.makeBasis(ex, ez, ey.clone().negate());
    this.toWorldFn = toWorld;

    // Astres
    const list = ['Sun', 'Moon', 'Earth', ...PLANETS];
    const vecs = {};
    for (const name of list) {
      let g;
      if (name === 'Earth') g = { x: 0, y: 0, z: 0 };
      else if (name === 'Moon') g = A.GeoMoon(time);
      else g = A.GeoVector(name, time, true);
      vecs[name] = { x: g.x - observerEqj.x, y: g.y - observerEqj.y, z: g.z - observerEqj.z };
    }
    // satellites de Saturne et de Mars : orbites moyennes (éléments JPL à J2000) dans le plan
    // équatorial de la planète — positions approximatives (quelques degrés d'orbite)
    const days = time.tt;
    for (const [planet, list] of Object.entries(MEAN_SATS)) {
      const pv = vecs[planet];
      const ax = A.RotationAxis(planet, time);
      const P = { x: ax.north.x, y: ax.north.y, z: ax.north.z };
      let N = { x: -P.y, y: P.x, z: 0 }; // nœud de l'équateur planétaire sur l'équateur terrestre
      const nl = Math.hypot(N.x, N.y); N = { x: N.x / nl, y: N.y / nl, z: 0 };
      const Mv = { x: P.y * N.z - P.z * N.y, y: P.z * N.x - P.x * N.z, z: P.x * N.y - P.y * N.x };
      for (const [name, aKm, L0, n] of list) {
        const L = ((L0 + n * days) % 360) * D2R;
        const r = aKm / AU_KM;
        vecs[name] = { x: pv.x + r * (Math.cos(L) * N.x + Math.sin(L) * Mv.x), y: pv.y + r * (Math.cos(L) * N.y + Math.sin(L) * Mv.y), z: pv.z + r * (Math.cos(L) * N.z + Math.sin(L) * Mv.z) };
      }
    }
    const jm = A.JupiterMoons(time);
    const jv = vecs.Jupiter;
    for (const [k, n] of [['io', 'Io'], ['europa', 'Europa'], ['ganymede', 'Ganymede'], ['callisto', 'Callisto']]) {
      const s = jm[k];
      vecs[n] = { x: jv.x + s.x, y: jv.y + s.y, z: jv.z + s.z };
    }
    const sunV = vecs.Sun;
    for (const [name, v] of Object.entries(vecs)) {
      if (mode === 'earth' && !ship && name === 'Earth') continue;
      if (mode === 'moon' && name === 'Moon') continue;
      const d = Math.hypot(v.x, v.y, v.z);
      const distKm = d * AU_KM;
      const local = eqToLocal({ x: v.x / d, y: v.y / d, z: v.z / d });
      // angle de phase (Soleil - astre - observateur)
      const toSun = { x: sunV.x - v.x, y: sunV.y - v.y, z: sunV.z - v.z };
      const ds = Math.hypot(toSun.x, toSun.y, toSun.z);
      const cosP = -(toSun.x * v.x + toSun.y * v.y + toSun.z * v.z) / (ds * d);
      const phaseAngle = Math.acos(Math.max(-1, Math.min(1, cosP))) / D2R;
      const sunLocal = eqToLocal({ x: toSun.x / ds, y: toSun.y / ds, z: toSun.z / ds });
      const b = this.bodies[name] || (this.bodies[name] = { name });
      b.local = local; b.distKm = distKm; b.phaseAngle = phaseAngle; b.sunLocal = sunLocal;
      b.angRadius = Math.asin(Math.min(1, RADII[name] / distKm));
      b.mag = magnitude(name, time, distKm / AU_KM, ds, phaseAngle, mode);
    }
    if (ship) { /* les deux sont visibles */ } else if (mode === 'earth') delete this.bodies.Earth; else delete this.bodies.Moon;
    // Éclipses (vues de la Terre). Soleil : fraction du disque encore visible derrière la Lune.
    // Lune : cône d'ombre de la Terre (axe opposé au Soleil, vu du centre de la Terre).
    this.sunVis = 1; this.moonLight = 1; this.eclipseOn = false;
    if (mode === 'earth' && !ship && this.bodies.Moon) {
      const S = this.bodies.Sun, M = this.bodies.Moon;
      const sep = new THREE.Vector3().copy(S.local).angleTo(M.local);
      this.sunVis = 1 - discOverlap(S.angRadius, M.angRadius, sep) / (Math.PI * S.angRadius * S.angRadius);
      const sg = { x: vecs.Sun.x + observerEqj.x, y: vecs.Sun.y + observerEqj.y, z: vecs.Sun.z + observerEqj.z };
      const sl = Math.hypot(sg.x, sg.y, sg.z);
      const gm = A.GeoMoon(time);
      this.shadowAxisLocal = eqToLocal({ x: -sg.x / sl, y: -sg.y / sl, z: -sg.z / sl });
      this.moonGeoKm = eqToLocal({ x: gm.x * AU_KM, y: gm.y * AU_KM, z: gm.z * AU_KM });
      const f = earthShadow(this.moonGeoKm, this.shadowAxisLocal);
      this.moonLight = f;
      this.eclipseOn = f < 0.999;
      if (f < 0.999) M.mag += -2.5 * Math.log10(Math.max(f, 1e-6));
      if (this.sunVis < 0.999) S.mag += -2.5 * Math.log10(Math.max(this.sunVis, 1e-6));
    }
    this.sunWorld.copy(this.bodies.Sun.local).applyMatrix4(rotOnly(this.celestialMatrix)).normalize();
    if (this.bodies.Moon) {
      this.moonWorld.copy(this.bodies.Moon.local).applyMatrix4(rotOnly(this.celestialMatrix)).normalize();
      this.moonPhaseAngle = this.bodies.Moon.phaseAngle;
    } else {
      this.moonWorld.set(0, -1, 0);
    }
    return this;
  }

  localToWorldDir(local, out = new THREE.Vector3()) {
    return out.copy(local).applyMatrix4(rotOnly(this.celestialMatrix)).normalize();
  }
  // altitude (degrés) d'une direction locale céleste
  altitudeOfLocal(local) {
    const w = this.localToWorldDir(local, _tmp);
    return Math.asin(Math.max(-1, Math.min(1, w.y))) / D2R;
  }
}
const _tmp = new THREE.Vector3();
const _rot = new THREE.Matrix4();
function rotOnly(m) { return _rot.extractRotation(m); }

function magnitude(name, time, distAU, sunDistAU, phase, mode) {
  try {
    if (name === 'Sun') return -26.74;
    if (name === 'Moon') return -12.73 + 0.026 * phase + 4e-9 * phase ** 4;
    if (name === 'Earth') return -17.7 + 0.026 * phase + 4e-9 * phase ** 4 + 1.5; // vue depuis la Lune
    const SM = { Io: 5.0, Europa: 5.3, Ganymede: 4.6, Callisto: 5.7, Mimas: 12.9, Enceladus: 11.7, Tethys: 10.2, Dione: 10.4, Rhea: 9.7, Titan: 8.4, Iapetus: 11.0, Phobos: 11.4, Deimos: 12.5 };
    if (SM[name] !== undefined) return SM[name] + (['Phobos', 'Deimos'].includes(name) ? 5 * Math.log10(distAU / 0.52) : 0);
    if (mode === 'earth') return A.Illumination(name, time).mag;
    // approximation depuis la Lune : même que depuis la Terre (différence négligeable)
    return A.Illumination(name, time).mag;
  } catch (e) { return 5; }
}

// Ascension droite (deg) / déclinaison (deg) -> vecteur local céleste unitaire
export function radecToLocal(raDeg, decDeg, out = new THREE.Vector3()) {
  const a = raDeg * D2R, d = decDeg * D2R;
  return eqToLocal({ x: Math.cos(d) * Math.cos(a), y: Math.cos(d) * Math.sin(a), z: Math.sin(d) }, out);
}

// Cherche une date proche où le Soleil est levé (~20°) sur le site lunaire
export function findLunarDaylight(date, site) {
  const sky = new Sky();
  const alt = (d) => { sky.update(d, 'moon', site); return Math.asin(sky.sunWorld.y) / D2R; };
  if (alt(date) > 8) return date;
  let best = date, bestScore = -1e9;
  for (let h = -15 * 24; h <= 15 * 24; h += 6) {
    const d = new Date(date.getTime() + h * 3600e3);
    const a = alt(d);
    const score = -Math.abs(a - 25) - Math.abs(h) / 200;
    if (score > bestScore) { bestScore = score; best = d; }
  }
  return best;
}

export { A };
