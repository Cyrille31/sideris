// Trajectoire d'Apollo 8, calculée hors ligne -> public/data/apollo8.json   (node tools/apollo8-traj.mjs)
// Gravité de la Terre et de la Lune (positions : astronomy-engine), dans le plan de l'orbite de la Lune.
// Horaires historiques : injection vers la Lune, mise en orbite lunaire, départ, retour.
import * as A from 'astronomy-engine';
import fs from 'fs';
const AU = 149597870.7, GE = 398600.4418, GM = 4902.8;
const T = (s) => Date.parse(s) / 1000;
const TLI = T('1968-12-21T15:47:00Z'), LOI = T('1968-12-24T10:01:30Z'), TEI = T('1968-12-25T06:12:00Z'), ENT = T('1968-12-27T15:40:00Z');
const RPARK = 6371 + 185, RLLO = 1737.4 + 111, RENT = 6371 + 40;
const moonC = new Map();
const moonAt = (t) => { const g = A.GeoMoon(A.MakeTime(new Date(t * 1000))); return [g.x * AU, g.y * AU, g.z * AU]; };
// Lune : interpolation cubique (pas de 10 min) pour aller vite
const node = (k) => { let m = moonC.get(k); if (!m) moonC.set(k, m = moonAt(k * 600)); return m; };
const moon = (t) => { const k = Math.floor(t / 600), f = t / 600 - k; const a = node(k - 1), b = node(k), c = node(k + 1), d = node(k + 2);
  return [0, 1, 2].map((i) => b[i] + 0.5 * f * (c[i] - a[i] + f * (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i] + f * (3 * (b[i] - c[i]) + d[i] - a[i])))); };
const moonV = (t) => { const a = moonAt(t - 60), b = moonAt(t + 60); return a.map((x, i) => (b[i] - x) / 120); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mul = (a, k) => a.map((x) => x * k), add = (a, b) => a.map((x, i) => x + b[i]), sub = (a, b) => a.map((x, i) => x - b[i]), unit = (a) => mul(a, 1 / len(a));
const deriv = (t, s) => { const p = s.slice(0, 3), m = moon(t), d = sub(p, m), r3 = len(p) ** 3, d3 = len(d) ** 3, m3 = len(m) ** 3;
  return [s[3], s[4], s[5], ...[0, 1, 2].map((i) => -GE * p[i] / r3 - GM * d[i] / d3 - GM * m[i] / m3)]; };
const step = (t, s, h) => { const f = (a, k, c) => a.map((x, i) => x + k[i] * c); const k1 = deriv(t, s), k2 = deriv(t + h / 2, f(s, k1, h / 2)), k3 = deriv(t + h / 2, f(s, k2, h / 2)), k4 = deriv(t + h, f(s, k3, h));
  return s.map((x, i) => x + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])); };
const hFor = (t, s) => { const p = s.slice(0, 3), re = len(p), rm = len(sub(p, moon(t))); return Math.max(2, Math.min(600, 0.012 * Math.min(Math.sqrt(re ** 3 / GE), Math.sqrt(rm ** 3 / GM)))); };
const n0 = unit(cross(moonAt(LOI), moonV(LOI)));
const llo = (t, th) => { const a = mul(unit(moonAt(t)), -1), b = cross(n0, a), bb = unit(b), aa = unit(cross(bb, n0)); const r = add(mul(aa, Math.cos(th)), mul(bb, Math.sin(th))); return { r, v: mul(cross(n0, r), -1) }; };
// du périlune vers la Terre (sens : -1 = en remontant le temps) jusqu'au périgée
function run(t0, th, v, sens, rec) {
  const o = llo(t0, th), m = moonAt(t0), mv = moonV(t0);
  let s = [...add(m, mul(o.r, RLLO)), ...add(mv, mul(o.v, v))], t = t0;
  rec && rec(t, s);
  let prev = null;
  for (let k = 0; k < 60000; k++) {
    const h = hFor(t, s) * sens, s2 = step(t, s, h), t2 = t + h;
    const rv = dot(s2.slice(0, 3), s2.slice(3)) * sens, R = len(s2);
    void R;
    if (prev !== null && prev < 0 && rv >= 0 && Math.abs(t2 - t0) > 20 * 3600) {
      const f = -prev / (rv - prev), sp = step(t, s, h * f), tp = t + h * f; rec && rec(tp, sp);
      return { r: len(sp.slice(0, 3)), t: tp, s: sp, pro: dot(cross(sp.slice(0, 3), sp.slice(3)), n0) > 0 };
    }
    prev = rv; s = s2; t = t2; rec && rec(t, s);
    if (Math.abs(t - t0) > 130 * 3600) break;
  }
  return null;
}
function solve(t0, tEnd, rp, sens) {
  // recherche grossière, puis Newton
  const cand = [];
  for (let d = 100; d <= 260; d += 4) for (let v = 2.42; v <= 2.8; v += 0.02) { const R = run(t0, d * Math.PI / 180, v, sens); if (R && R.pro) cand.push({ d, v, c: Math.abs(R.r - rp) / 20000 + Math.abs(R.t - tEnd) / 36000 }); }
  cand.sort((a, b) => a.c - b.c);
  for (const c of cand.slice(0, 12)) {
    let x = [c.d * Math.PI / 180, c.v];
    const F = (y) => { const R = run(t0, y[0], y[1], sens); return R ? [(R.pro ? 1 : -1) * Math.sqrt(R.r) - Math.sqrt(rp), (R.t - tEnd) / 3600] : null; };
    for (let it = 0; it < 40; it++) {
      const f = F(x); if (!f) break;
      if (Math.abs(f[0]) < 1e-3 && Math.abs(f[1]) < 1e-3) return x;
      const e = [1e-5, 1e-6], g = F([x[0] + e[0], x[1]]), h = F([x[0], x[1] + e[1]]); if (!g || !h) break;
      const a = (g[0] - f[0]) / e[0], b = (h[0] - f[0]) / e[1], q = (g[1] - f[1]) / e[0], w = (h[1] - f[1]) / e[1], D = a * w - b * q;
      let dx = [-(f[0] * w - b * f[1]) / D, -(a * f[1] - q * f[0]) / D]; const m = Math.max(Math.abs(dx[0]) / 0.05, Math.abs(dx[1]) / 0.02, 1); dx = dx.map((z) => z / m);
      x = [x[0] + dx[0], x[1] + dx[1]];
    }
  }
  return null;
}
const out = { note: 'Calculé par tools/apollo8-traj.mjs ; km et km/s, équatorial J2000 ; ref 0 = centre de la Terre, 1 = centre de la Lune', TLI, LOI, TEI, ENT, n: n0, rPark: RPARK, rLlo: RLLO };
const rows = (t0, x, sens) => { const all = []; run(t0, x[0], x[1], sens, (t, s) => all.push([t, ...s])); all.sort((a, b) => a[0] - b[0]);
  // un point sur 6 (les pas suivent déjà la courbure), position par rapport à l'astre le plus influent
  return all.filter((r, i) => i % 6 === 0 || i === all.length - 1).map((r) => { const m = moonAt(r[0]), p = r.slice(1, 4), near = len(sub(p, m)) < 66000 ? 1 : 0; const q = near ? [...sub(p, m), ...sub(r.slice(4), moonV(r[0]))] : r.slice(1);
    return [+(r[0] - TLI).toFixed(2), near, ...q.map((z, i) => +z.toFixed(i < 3 ? 2 : 6))]; }); };
const go = solve(LOI, TLI, RPARK, -1); console.log('aller', go && [go[0] * 180 / Math.PI, go[1]]);
const back = solve(TEI, ENT, RENT, 1); console.log('retour', back && [back[0] * 180 / Math.PI, back[1]]);
if (go && back) {
  out.go = rows(LOI, go, -1); out.back = rows(TEI, back, 1);
  // orbite lunaire : angle au départ et à l'arrivée, nombre de tours le plus proche de la période réelle
  const P = 2 * Math.PI * Math.sqrt(RLLO ** 3 / GM), n = (TEI - LOI) / P;
  const th = (t, r) => { const a = llo(LOI, 0).r, b = llo(LOI, Math.PI / 2).r; void t; return Math.atan2(dot(r, b), dot(r, a)); };
  const a0 = th(LOI, llo(LOI, go[0]).r), a1 = th(TEI, llo(TEI, back[0]).r);
  let d = (a0 - a1) / (2 * Math.PI); d += Math.round(n - d); out.orb = { a: llo(LOI, 0).r, b: llo(LOI, Math.PI / 2).r, th0: a0, turns: d };
  console.log('tours', n.toFixed(2), '->', d.toFixed(2), 'points', out.go.length, out.back.length);
  fs.writeFileSync(new URL('../public/data/apollo8.json', import.meta.url), JSON.stringify(out));
}
