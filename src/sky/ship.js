// Apollo 8 vu du vaisseau : position (trajectoire calculée par tools/apollo8-traj.mjs) et orientation de la vue.
// Devant soi (−z, le « nord » du décor) : là où va la fusée ; derrière : d'où elle vient.
import * as THREE from 'three';
import * as A from 'astronomy-engine';

const AU_KM = 149597870.7, GE = 398600.4418;
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const moonAt = (t) => { const g = A.GeoMoon(A.MakeTime(new Date(t * 1000))); return new THREE.Vector3(g.x, g.y, g.z).multiplyScalar(AU_KM); };

export class Apollo8 {
  async load(base) {
    const d = await fetch(base + 'data/apollo8.json').then((r) => { if (!r.ok) throw new Error('trajectoire indisponible'); return r.json(); });
    this.d = d; this.n = V(d.n);
    // orbite d'attente autour de la Terre : cercle raccordé au point d'injection
    const p = d.go[0];
    this.pr = V(p.slice(2, 5)).normalize();
    this.pt = new THREE.Vector3().crossVectors(this.n, this.pr).normalize();
    this.pw = Math.sqrt(GE / d.rPark ** 3);
    return this;
  }

  // position et vitesse (km, km/s, équatorial J2000, centre de la Terre) à l'instant t (s)
  posAt(t) {
    const d = this.d;
    if (t < d.TLI) {
      const a = (t - d.TLI) * this.pw, c = Math.cos(a), s = Math.sin(a);
      return this.pr.clone().multiplyScalar(c * d.rPark).addScaledVector(this.pt, s * d.rPark);
    }
    if (t > d.LOI && t < d.TEI) {
      const a = d.orb.th0 - ((t - d.LOI) / (d.TEI - d.LOI)) * d.orb.turns * 2 * Math.PI;
      return V(d.orb.a).multiplyScalar(Math.cos(a) * d.rLlo).addScaledVector(V(d.orb.b), Math.sin(a) * d.rLlo).add(moonAt(t));
    }
    const L = t <= d.LOI ? d.go : d.back, x = Math.min(t - d.TLI, L[L.length - 1][0]);
    let i = 0, j = L.length - 1;
    while (j - i > 1) { const m = (i + j) >> 1; if (L[m][0] <= x) i = m; else j = m; }
    const p = L[i], q = L[j], h = q[0] - p[0], u = Math.min(1, Math.max(0, (x - p[0]) / h));
    // points rapportés à la Terre (0) ou à la Lune (1) : même référence pour les deux bouts
    const ref = q[1];
    const conv = (r) => {
      const P = V(r.slice(2, 5)), W = V(r.slice(5, 8));
      if (r[1] === ref) return [P, W];
      const T = d.TLI + r[0], k = r[1] ? 1 : -1;
      return [P.addScaledVector(moonAt(T), k), W.addScaledVector(moonAt(T + 30).sub(moonAt(T - 30)), k / 60)];
    };
    const [p0, v0] = conv(p), [p1, v1] = conv(q), u2 = u * u, u3 = u2 * u;
    const o = p0.multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(v0, (u3 - 2 * u2 + u) * h).addScaledVector(p1, -2 * u3 + 3 * u2).addScaledVector(v1, (u3 - u2) * h);
    return ref ? o.add(moonAt(d.TLI + x)) : o;
  }

  // observateur (UA, géocentrique) et repère de la cabine, pour Sky.update
  at(date) {
    const d = this.d, t = Math.min(date.getTime() / 1000, d.ENT);
    const P = this.posAt(t), M = moonAt(t);
    const back = t > (d.LOI + d.TEI) / 2, nearMoon = t > (d.TLI + d.LOI) / 2;
    const basis = (f, up) => {
      f = f.clone().normalize();
      const r = new THREE.Vector3().crossVectors(f, up).normalize(), u = new THREE.Vector3().crossVectors(r, f);
      return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, u, f.negate()));
    };
    // en orbite : devant = la vitesse, l'astre sous les pieds
    const w = back ? 1 - smooth(t, d.TEI + 600, d.TEI + 3600)
      : nearMoon ? smooth(t, d.LOI - 4200, d.LOI - 900) : 1 - smooth(t, d.TLI + 300, d.TLI + 2400);
    // en route : devant = la Lune à l'aller, la Terre au retour
    let q = null;
    if (w < 1) {
      const f = (back ? P.clone().negate() : M.clone().sub(P)).normalize();
      const side = new THREE.Vector3().crossVectors(f, this.n).normalize();
      const roll = back ? Math.PI : Math.PI * smooth(t, d.TLI + 3 * 3600, d.LOI - 8 * 3600);
      q = basis(f, side.applyAxisAngle(f, roll));
    }
    if (w > 0) {
      const c = nearMoon ? M : new THREE.Vector3(), dt = 5;
      const rel = (x) => this.posAt(x).sub(nearMoon ? moonAt(x) : new THREE.Vector3());
      const v = rel(t + dt).sub(rel(t - dt)), qo = basis(v, P.clone().sub(c));
      q = q ? q.slerp(qo, w) : qo;
    }
    const inv = q.clone().invert();
    this.info = { earth: P.length() - 6371, moon: P.distanceTo(M) - 1737.4 };
    return { observerEqj: { x: P.x / AU_KM, y: P.y / AU_KM, z: P.z / AU_KM }, toWorld: (v) => new THREE.Vector3(v.x, v.y, v.z).applyQuaternion(inv) };
  }
}
