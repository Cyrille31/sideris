// Station spatiale internationale et satellites brillants (TLE CelesTrak, propagation SGP4).
import * as THREE from 'three';
import * as sat from 'satellite.js';
import { LabelSet } from './labels.js';
import { makeStarMaterial, limMagAt, extinctionAt } from './common.js';

// magnitude « standard » (à 1 000 km, à demi éclairé) : valeurs typiques
function stdMag(s) {
  if (s.isIss) return -1.3;
  if (s.label === 'Tiangong') return -0.5;
  if (s.label === 'Hubble') return 2.2;
  if (s.extra) return 6.0;                       // Starlink
  if (/SL-16|SL-8 R\/B/.test(s.name)) return 2.2;   // grands étages de fusée
  if (/R\/B/.test(s.name)) return 3.2;
  return 3.5;                                   // satellites de la liste « brillants »
}

const GROUPS = { stations: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle',
  visual: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=tle' };
const CACHE = 'sideris.tle.v1';
const NAMED = { 25544: 'ISS', 48274: 'Tiangong', 20580: 'Hubble' };

function parseTle(txt) {
  const lines = txt.split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean);
  const out = [];
  for (let i = 0; i + 2 < lines.length + 1; i += 3) {
    const [n, l1, l2] = [lines[i], lines[i + 1], lines[i + 2]];
    if (!l1 || !l2 || !l1.startsWith('1 ') || !l2.startsWith('2 ')) continue;
    try { out.push({ name: n.trim(), rec: sat.twoline2satrec(l1, l2), id: parseInt(l1.slice(2, 7), 10) }); } catch (e) { /* ignore */ }
  }
  return out;
}

// « COSMOS 2084 » → « Cosmos 2084 », « SL-16 R/B » → « SL-16 (étage de fusée) »
function prettyName(n) {
  return n.replace(/\s+R\/B$/, ' (étage de fusée)').replace(/\s+DEB$/, ' (débris)')
    .replace(/\b([A-Z])([A-Z]{3,})\b/g, (m, a, b) => a + b.toLowerCase());
}

export class Satellites {
  constructor() {
    this.group = new THREE.Group();
    this.list = [];
    this.groups = {};
    this.status = 'chargement…';
    this.ready = false;
  }

  async load() {
    let texts = null;
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE) || 'null');
      if (cached && Date.now() - cached.t < 12 * 3600e3) texts = cached.texts;
    } catch (e) { /* ignore */ }
    if (!texts) {
      try {
        texts = await Promise.all(Object.values(GROUPS).map((u) => fetch(u).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })));
        try { localStorage.setItem(CACHE, JSON.stringify({ t: Date.now(), texts })); } catch (e) { /* ignore */ }
      } catch (e) {
        try { const cached = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (cached) texts = cached.texts; } catch (e2) { /* ignore */ }
      }
    }
    if (!texts) { this.status = 'données TLE indisponibles (hors ligne ?)'; return this; }
    const seen = new Set();
    for (const t of texts) for (const s of parseTle(t)) { if (!seen.has(s.id)) { seen.add(s.id); this.list.push(s); } }
    this.list.forEach((s) => { s.label = NAMED[s.id] || null; s.isIss = s.id === 25544; });
    this.build();
    this.status = `${this.list.length} satellites`;
    this.ready = true;
    return this;
  }

  // ajoute un satellite (TLE reçu à la demande) ; renvoie l'entrée
  add(txt) {
    const got = parseTle(txt);
    if (!got.length) return null;
    const ex = this.list.find((s) => s.id === got[0].id);
    if (ex) return ex;
    const s = got[0]; s.label = NAMED[s.id] || null; s.isIss = s.id === 25544;
    this.list.push(s);
    this.group.remove(this.points, this.labels.mesh);
    this.points.geometry.dispose(); this.points.material.dispose();
    this.build();
    return s;
  }

  build() {
    const n = this.list.length;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.mag = new Float32Array(n).fill(99);
    g.setAttribute('aMag', new THREE.BufferAttribute(this.mag, 1));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    this.geo = g;
    this.uPx = { value: 1 };
    this.points = new THREE.Points(g, makeStarMaterial());
    this.uMagCap = this.points.material.uniforms.uMagCap;
    this.points.renderOrder = 8; this.points.frustumCulled = false;
    this.group.add(this.points);
    // une étiquette par satellite : ISS, Tiangong, Hubble toujours ; les autres avec « Noms des satellites »
    this.labelIdx = this.list.map((s, i) => i).filter((i) => !this.list[i].extra);
    this.labels = new LabelSet(this.labelIdx.map((i) => this.list[i]).map((s) => ({ text: s.label || prettyName(s.name), color: s.label ? '#8cff9a' : '#9fd4ff', cat: s.isIss ? 0 : 1, pos: new THREE.Vector3(), offset: [9, 5] })), { renderOrder: 9 });
    this.group.add(this.labels.mesh);
  }

  // liste supplémentaire (Starlink…) chargée à la demande ; gardée 12 h sur l'appareil
  async loadGroup(key) {
    if (this.groups[key]) return this.groups[key];
    this.groups[key] = 'loading';
    const CK = 'sideris.tle.' + key;
    let txt = null;
    try { const c = JSON.parse(localStorage.getItem(CK) || 'null'); if (c && Date.now() - c.t < 12 * 3600e3) txt = c.txt; } catch (e) { /* ignore */ }
    if (!txt) {
      try {
        const r = await fetch(`https://celestrak.org/NORAD/elements/gp.php?GROUP=${key}&FORMAT=tle`);
        if (!r.ok) throw new Error(r.status);
        txt = await r.text();
        try { localStorage.setItem(CK, JSON.stringify({ t: Date.now(), txt })); } catch (e) { /* trop gros : pas de cache */ }
      } catch (e) {
        try { const c = JSON.parse(localStorage.getItem(CK) || 'null'); if (c) txt = c.txt; } catch (e2) { /* ignore */ }
      }
    }
    if (!txt) { this.groups[key] = 'error'; return 'error'; }
    const have = new Set(this.list.map((x) => x.id));
    let n = 0;
    for (const x of parseTle(txt)) { if (have.has(x.id)) continue; x.label = null; x.isIss = false; x.extra = key; this.list.push(x); n++; }
    this.group.remove(this.points, this.labels.mesh);
    this.points.geometry.dispose(); this.points.material.dispose();
    this.build();
    this.groups[key] = n;
    return n;
  }

  // site: {lat, lon} ; sunDirEcef : direction du Soleil (repère terrestre)
  // Beaucoup de satellites (Starlink) : chacun est recalculé (SGP4) à tour de rôle, quelques centaines par image,
  // et sa position est prolongée en ligne droite entre deux calculs (écart négligeable sur une seconde).
  update(date, site, sunDirEcef, { showIss, showAll, sunAlt, names = false, starlink = false }) {
    if (!this.ready) return;
    this.group.visible = showIss || showAll || starlink || !!this.forceName;
    if (!this.group.visible) return;
    const t = date.getTime();
    const gmst = sat.gstime(date);
    const obs = { latitude: site.lat * Math.PI / 180, longitude: site.lon * Math.PI / 180, height: 0.1 };
    const v = new THREE.Vector3();
    const siteKey = `${site.lat},${site.lon}`;
    if (siteKey !== this.siteKey) { this.siteKey = siteKey; for (const x of this.list) x.t0 = null; }
    const big = this.list.length > 400;
    let budget = big ? 350 : Infinity;
    const n = this.list.length;
    if (this.rr === undefined || this.rr >= n) this.rr = 0;
    // recalcul exact : prioritaire pour les satellites jamais calculés ou trop anciens (saut de temps)
    const refresh = (x) => {
      const pv = sat.propagate(x.rec, date);
      if (!pv || !pv.position || typeof pv.position === 'boolean') { x.t0 = t; x.bad = true; return; }
      const d2 = new Date(t + 1000), pv2 = sat.propagate(x.rec, d2);
      const e1 = sat.eciToEcf(pv.position, gmst);
      const e2 = pv2 && pv2.position && typeof pv2.position !== 'boolean' ? sat.eciToEcf(pv2.position, sat.gstime(d2)) : e1;
      x.p0 = e1; x.v0 = { x: e2.x - e1.x, y: e2.y - e1.y, z: e2.z - e1.z }; x.t0 = t; x.bad = false;
    };
    const ecf = { x: 0, y: 0, z: 0 };
    let last = -1;
    this.nUp = 0; this.nLit = 0; this.nVis = 0;
    const obsE = sat.geodeticToEcf(obs);
    for (let k = 0; k < n; k++) {
      const i = big ? (this.rr + k) % n : k;
      const s = this.list[i];
      const forced = !s.extra && !!this.forceName && (s.label || s.name) === this.forceName;
      const want = s.extra ? starlink : ((s.isIss ? showIss : showAll || (showIss && s.label === 'Tiangong')) || forced);
      let ok = false;
      if (want) {
        const stale = s.t0 == null || Math.abs(t - s.t0) > 4000;
        // satellites brillants : calcul exact à chaque image ; Starlink : à tour de rôle
        if (!big || !s.extra) refresh(s);
        else if (stale && budget > 0) { refresh(s); budget--; last = i; }
        if (s.t0 != null && !s.bad && Math.abs(t - s.t0) <= 4000) {
          const dt = (t - s.t0) / 1000;
          ecf.x = s.p0.x + s.v0.x * dt; ecf.y = s.p0.y + s.v0.y * dt; ecf.z = s.p0.z + s.v0.z * dt;
          const la = sat.ecfToLookAngles(obs, ecf);
          s.alt = la.elevation; s.az = la.azimuth; s.range = la.rangeSat;
          // position et vitesse (repère terrestre, km et km/s) : orientation de l'ISS, cartes
          (s.ecf || (s.ecf = {})).x = ecf.x; s.ecf.y = ecf.y; s.ecf.z = ecf.z;
          s.vel = s.v0;
          // satellite verrouillé ou visé : suivi même sous l'horizon (le sol est alors retiré)
          if (la.elevation > -0.02 || forced) {
            ok = true;
            const ce = Math.cos(la.elevation);
            v.set(Math.sin(la.azimuth) * ce, Math.sin(la.elevation), -Math.cos(la.azimuth) * ce);
            (s.world || (s.world = new THREE.Vector3())).copy(v);
            v.multiplyScalar(800).toArray(this.pos, i * 3);
            // ombre de la Terre (cylindrique)
            const d = ecf.x * sunDirEcef.x + ecf.y * sunDirEcef.y + ecf.z * sunDirEcef.z;
            const perp = Math.sqrt(Math.max(0, ecf.x * ecf.x + ecf.y * ecf.y + ecf.z * ecf.z - d * d));
            const lit = !(d < 0 && perp < 6371);
            s.lit = lit;
            // magnitude : distance et phase (angle Soleil–satellite–observateur, sphère diffusante)
            const ox = obsE.x - ecf.x, oy = obsE.y - ecf.y, oz = obsE.z - ecf.z, on = Math.hypot(ox, oy, oz);
            const ph = Math.acos(Math.max(-1, Math.min(1, (ox * sunDirEcef.x + oy * sunDirEcef.y + oz * sunDirEcef.z) / on)));
            const F = Math.max(1e-3, Math.sin(ph) + (Math.PI - ph) * Math.cos(ph));
            let m = lit ? stdMag(s) + 5 * Math.log10(la.rangeSat / 1000) - 2.5 * Math.log10(F) : 99;
            if (!lit && s.isIss) m = 3.5;                  // l'ISS reste discernable dans l'ombre
            if (forced) m = Math.min(m, 1.5);              // satellite visé ou verrouillé : toujours visible
            if (s.isIss && this.hideIss) m = 99;           // maquette 3D affichée à la place
            s.mag = m;
            s.lim = limMagAt(s.world) - extinctionAt(s.world);
            s.vis = m < 50 && m < s.lim && m < this.uMagCap.value;
            this.mag[i] = m;
            const c = s.isIss ? [1, 1, 0.55] : s.label ? [0.6, 1, 0.65] : s.extra ? [0.85, 0.8, 1] : [0.55, 0.85, 1];
            const kk = lit ? 1 : s.isIss ? 0.65 : 0.35;
            this.col[i * 3] = c[0] * kk; this.col[i * 3 + 1] = c[1] * kk; this.col[i * 3 + 2] = c[2] * kk;
            this.size[i] = s.isIss ? (this.hideIss ? 0 : 11) : s.label ? 8 : s.extra ? (lit ? 5 : 3) : lit ? 7 : 5;
            if (!s.isIss && la.elevation > -0.02) { this.nUp++; if (lit) this.nLit++; if (s.vis) this.nVis++; }
          }
        }
      }
      if (!ok) { this.size[i] = 0; this.mag[i] = 99; s.world = null; s.vis = false; }
    }
    // satellites recalculés à tour de rôle : on avance pour l'image suivante
    if (big && last >= 0) this.rr = (last + 1) % n;
    this.labelIdx.forEach((idx, j) => {
      const s = this.list[idx];
      const vis = this.size[idx] > 0 && ((!!s.label && s.vis) || (names && s.vis) || (this.forceName && s.name === this.forceName));
      this.labels.setVisible(j, vis);
      if (vis) this.labels.setPos(j, v.fromArray(this.pos, idx * 3));
    });
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aMag.needsUpdate = true;
  }

  // position exacte d'un satellite à cette date (satellite verrouillé : la vue le suit sans retard d'une image)
  locate(s, date, site) {
    if (!s || !s.rec) return;
    const pv = sat.propagate(s.rec, date);
    if (!pv || !pv.position || typeof pv.position === 'boolean') return;
    const e = sat.eciToEcf(pv.position, sat.gstime(date));
    const la = sat.ecfToLookAngles({ latitude: site.lat * Math.PI / 180, longitude: site.lon * Math.PI / 180, height: 0.1 }, e);
    const ce = Math.cos(la.elevation);
    (s.world || (s.world = new THREE.Vector3())).set(Math.sin(la.azimuth) * ce, Math.sin(la.elevation), -Math.cos(la.azimuth) * ce);
    s.alt = la.elevation; s.az = la.azimuth; s.range = la.rangeSat;
  }

  find(name) { return this.list.find((s) => s.label === name); }
}
