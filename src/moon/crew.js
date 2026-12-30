// Équipage de la base : deux personnes (voir person.js) qui vivent leur vie, vous regardent, sourient et vous parlent.
import * as THREE from 'three';
import { loadPerson, personMaterials } from './person.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), S = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const basis = (d, n) => { const x = d.clone().normalize(), y = n.clone().addScaledVector(x, -n.dot(x)).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))); };
const ease = (a, b, dt, k) => a + (b - a) * (1 - Math.exp(-dt * k));

class Rig {
  constructor(p) {
    this.p = p; this.hands = {};
    for (const s of ['L', 'R']) {
      const h = (n) => p.b[n + '.' + s].userData.h, d = h('finger3-1').clone().sub(h('wrist')).normalize(), n = d.clone().cross(h('finger5-1').clone().sub(h('finger2-1'))).normalize();
      if (n.y > 0) n.negate();
      this.hands[s] = { d, n, q: basis(d, n), axis: d.clone().cross(n).normalize() };
    }
    this.arm = p.b['upperarm01.L'].userData.h.distanceTo(p.b['lowerarm01.L'].userData.h) + p.b['lowerarm01.L'].userData.h.distanceTo(p.b['wrist.L'].userData.h);
  }
  // main en T, doigts vers d, paume vers n, coude vers pole ; curl : 0 (ouverte) à 1 (fermée)
  hand(s, T, d, n, pole, curl = 0.3) {
    const p = this.p, H = this.hands[s];
    p.limb('upperarm01.' + s, 'lowerarm01.' + s, 'wrist.' + s, T, pole);
    const want = basis(d, n).multiply(H.q.clone().invert()), low = p.b['lowerarm01.' + s], cur = p.parentQ('wrist.' + s, Q());
    // moitié de la torsion du poignet répartie dans l'avant-bras
    const ax = p.b['wrist.' + s].userData.h.clone().sub(low.userData.h).normalize().applyQuaternion(cur), rel = want.clone().multiply(cur.clone().invert());
    const tw = 2 * Math.atan2(rel.x * ax.x + rel.y * ax.y + rel.z * ax.z, rel.w);
    p.setQ('lowerarm01.' + s, Q().setFromAxisAngle(ax, wrap(tw) * 0.5).multiply(cur)); p.setQ('wrist.' + s, want);
    for (let i = 2; i <= 5; i++) for (let k = 1; k <= 3; k++) p.b[`finger${i}-${k}.${s}`].quaternion.setFromAxisAngle(H.axis, curl * (k === 1 ? 0.9 : 1.15) * (0.85 + 0.08 * i));
    for (let k = 2; k <= 3; k++) p.b[`finger1-${k}.${s}`].quaternion.setFromAxisAngle(H.n.clone().lerp(H.axis, 0.4).normalize(), (s === 'L' ? 1 : -1) * curl * 0.35);
  }
  foot(s, T, yaw, pole, pitch = 0) {
    this.p.limb('upperleg01.' + s, 'lowerleg01.' + s, 'foot.' + s, T, pole);
    this.p.setQ('foot.' + s, Q().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')));
  }
}

export function makeCrew({ name, role, file, sit, pos: [x, z], face, hello, tweak, envMap }) {
  const group = new THREE.Group(); group.position.set(x, 0, z); group.rotation.y = face;
  let rig = null, loading = false, retry = 0, dirty = true;
  let turn = 0, hy = 0, hp = 0, ey = 0, ep = 0, blinkAt = 1 + Math.random() * 3, blink = -1, smile = 0, wave = 0, waveT = 0, talkT = 0, mouth = 0, lap = 0, steps = 0, greeted = false, glance = 0, gy = 0, ph = Math.random() * 10;
  const load = () => {
    loading = true;
    loadPerson(file, { materials: personMaterials(tweak) }).then((p) => {
      p.group.traverse((o) => { if (o.isMesh && envMap) { o.material.envMap = envMap; o.material.needsUpdate = true; } });
      rig = new Rig(p); group.add(p.group); dirty = true;
    }).catch((e) => { console.warn(name, e); loading = false; retry = 15; });
  };
  return {
    group, x, z, name, role, get loaded() { return !!rig; },
    speak(sec = 3) { talkT = Math.max(talkT, sec); },
    update(dt, t, player, eyeY, say) {
      const dx = player.x - x, dz = player.z - z, dist = Math.hypot(dx, dz);
      if (!rig) { if (!loading && dist < 45 && (retry -= dt) <= 0) load(); }
      if (dist < 3.2 && !greeted) { greeted = true; waveT = sit ? 0 : 2.4; talkT = 3.2; say && say(`${name} (${role}) : « ${hello} »`); }
      if (dist > 8) greeted = false;
      if (!rig || (dist > 26 && !dirty)) return false;
      dirty = false; dt = Math.min(dt, 0.1); ph += dt;
      const p = rig.p, near = dist < 4.5 ? 1 : 0, to = Math.atan2(dx, dz);
      // --- le corps se tourne vers le visiteur (tabouret pivotant, ou petits pas) ---
      const lim = sit ? 2.3 : Math.PI, wantTurn = near && dist < (sit ? 2.8 : 4) ? clamp(wrap(to - face), -lim, lim) : 0;
      const gap = wrap(wantTurn - turn), hold = near && Math.abs(gap) < (steps > 0.05 ? 0.12 : 0.6) && wantTurn !== 0;
      const rate = hold ? 0 : clamp(gap * 2, -1.5, 1.5) * (sit ? 1 : 0.9); turn += rate * dt; steps = ease(steps, Math.abs(rate) > 0.12 ? 1 : 0, dt, 8);
      group.rotation.y = face + turn; lap = ease(lap, sit && (Math.abs(turn) > 0.35 || wantTurn) ? 1 : 0, dt, 3);
      // --- regard ---
      if ((glance -= dt) < 0) { glance = 1.5 + Math.random() * 3.5; gy = (Math.random() - 0.5) * (sit ? 0.5 : 1.3); }
      const eyeH = sit ? 1.24 : 1.66, work = sit && !near ? 1 - lap : 0;
      const ty = near ? clamp(wrap(to - face - turn), -1.25, 1.25) : work ? 0 : gy, tp = near ? clamp(-Math.atan2(eyeY - group.parent.position.y - group.position.y - eyeH, Math.max(0.4, dist)), -0.5, 0.45) : work ? 0.42 : 0.05;
      hy = ease(hy, ty * 0.8, dt, 4); hp = ease(hp, tp, dt, 4);
      const jit = 0.02 * Math.sin(ph * 1.7) * Math.sin(ph * 0.63);
      ey = ease(ey, clamp(ty - hy, -0.5, 0.5) + (near ? jit : gy * 0.15), dt, 14); ep = ease(ep, clamp(tp - hp, -0.3, 0.3), dt, 14);
      // --- visage ---
      if ((blinkAt -= dt) < 0) { blink = 0; blinkAt = 2 + Math.random() * 4; }
      let bl = 0; if (blink >= 0) { blink += dt; bl = blink < 0.07 ? blink / 0.07 : Math.max(0, 1 - (blink - 0.07) / 0.13); if (blink > 0.2) blink = -1; }
      talkT = Math.max(0, talkT - dt); const tk = talkT > 0 ? clamp(0.45 + 0.4 * Math.sin(ph * 17) + 0.3 * Math.sin(ph * 11.3 + 1), 0, 1) : 0; mouth = ease(mouth, tk, dt, 22);
      smile = ease(smile, near ? 0.62 : 0.12, dt, 2.5);
      p.morph('blink', Math.max(bl, work * 0.18)); p.morph('smile', smile); p.morph('talk', mouth);
      // --- buste : respiration, appui d'une jambe sur l'autre ---
      const br = Math.sin(ph * 1.5), sw = Math.sin(ph * 0.31), root = p.b.root, r0 = root.userData.h, rot = (k, ax, ay, az) => p.b[k].quaternion.setFromEuler(new THREE.Euler(ax, ay, az, 'YXZ'));
      const hip = p.b['upperleg01.L'].userData.h.y, lean = sit ? 0.2 * work - 0.03 * lap : 0;
      root.position.set(r0.x + (sit ? 0 : 0.014 * sw), r0.y + (sit ? 0.735 - hip : -0.012 - 0.004 * Math.abs(sw)), r0.z + (sit ? -0.03 : 0));
      rot('root', sit ? 0.02 : 0, 0, sit ? 0 : -0.02 * sw); rot('spine03', lean * 0.5, hy * 0.1, sit ? 0 : 0.03 * sw); rot('spine01', lean * 0.5 - 0.012 * br, hy * 0.12, 0);
      rot('neck01', hp * 0.35 - lean * 0.3, hy * 0.33, 0); rot('head', hp * 0.65 - lean * 0.3 + 0.012 * Math.sin(ph * 0.9) + mouth * 0.02, hy * 0.45, 0.03 * Math.sin(ph * 0.43) + (near ? 0.03 : 0));
      for (const s of ['L', 'R']) { rot('eye.' + s, ep, ey, 0); rot('clavicle.' + s, 0, 0, (s === 'L' ? 1 : -1) * 0.008 * br); }
      // --- jambes et bras ---
      wave = ease(wave, waveT > 0 ? 1 : 0, dt, 6); waveT = Math.max(0, waveT - dt);
      for (const s of ['L', 'R']) {
        const k = s === 'L' ? 1 : -1, fy = p.b['foot.' + s].userData.h.y;
        if (sit) {
          rig.foot(s, V(k * 0.115, 0.26 + fy, 0.27), k * 0.14, V(k * 0.12, 1, 0.8), 0.12);
          // travail : une main sur la molette du microscope, l'autre sur la tablette ; sinon mains sur les cuisses
          const fine = Math.sin(ph * 0.9) * Math.max(0, Math.sin(ph * 0.21));
          const a = s === 'L' ? { T: V(0.2, 1.045, 0.5), d: V(-0.35, -0.12, 1), n: V(-1, -0.25, 0), c: 0.42 + 0.12 * fine } : { T: V(-0.235 + 0.02 * Math.sin(ph * 1.1), 1.0 + 0.006 * Math.sin(ph * 2.3), 0.44 + 0.012 * Math.sin(ph * 1.7)), d: V(0.15, -0.2, 1), n: V(0.15, -1, -0.1), c: 0.22 + 0.06 * Math.sin(ph * 2.3) };
          const b = { T: V(k * 0.12, 0.86, 0.2), d: V(-k * 0.35, -0.12, 1), n: V(0, -1, -0.1), c: 0.18 }, m = S(lap, 0, 1);
          rig.hand(s, a.T.lerp(b.T, m).add(V(0, 0.05 * Math.sin(m * Math.PI), 0)), a.d.lerp(b.d, m), a.n.lerp(b.n, m), V(k * 1, -0.9, -0.5), a.c + (b.c - a.c) * m);
        } else {
          const lift = steps * 0.045 * Math.max(0, Math.sin(ph * 7 + (k > 0 ? 0 : Math.PI)));
          rig.foot(s, V(k * 0.105, fy + lift, k > 0 ? 0.03 : -0.02), k * 0.16, V(k * 0.12, 0, 1), lift * 4);
          const m = s === 'R' ? S(wave, 0, 1) : 0, g = talkT > 0 && s === 'L' ? Math.min(1, talkT) * (0.5 + 0.5 * Math.sin(ph * 2.1)) : 0;
          const T = V(k * 0.275 + 0.012 * sw, 0.885 + 0.004 * br, 0.05 + 0.012 * Math.sin(ph * 0.5 + k)).lerp(V(k * 0.24, 1.08, 0.3), g * 0.8), d = V(-k * 0.06, -1, 0.16).lerp(V(-k * 0.2, 0.1, 1), g * 0.8), n = V(-k, -0.02, -0.25).lerp(V(-k * 0.5, 0.75, 0), g * 0.8);
          const w = Math.sin(ph * 8.5) * 0.09;
          rig.hand(s, T.lerp(V(-0.43 + w, 1.52, 0.2), m).add(V(0, 0, 0.22 * Math.sin(m * Math.PI))), d.lerp(V(w * 2.2, 1, 0.05), m), n.lerp(V(0, 0, 1), m), V(k * 0.6, -0.5 * m - 0.1, -1 + 0.6 * m), 0.34 * (1 - m) + 0.05);
        }
      }
      return false;
    },
  };
}
