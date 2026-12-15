// Station spatiale internationale et satellites brillants (TLE CelesTrak, propagation SGP4).
import * as THREE from 'three';
import * as sat from 'satellite.js';
import { LabelSet } from './labels.js';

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
    this.geo = g;
    this.uPx = { value: 1 };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uPx: this.uPx },
      vertexShader: `attribute float aSize; attribute vec3 color; varying vec3 vC; uniform float uPx;
        void main(){ vC = color; gl_PointSize = aSize * uPx; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); if (aSize <= 0.0) gl_Position = vec4(2.0,2.0,2.0,1.0); }`,
      fragmentShader: `varying vec3 vC; void main(){ vec2 p = gl_PointCoord*2.0-1.0; float r = length(p);
        float a = (1.0 - smoothstep(0.75,1.0,r)) * (0.35 + 0.65*step(r,0.45)); if (a < 0.01) discard; gl_FragColor = vec4(vC, a); }`,
      transparent: true, depthTest: false, depthWrite: false,
    }));
    this.points.renderOrder = 8; this.points.frustumCulled = false;
    this.group.add(this.points);
    // une étiquette par satellite : ISS, Tiangong, Hubble toujours ; les autres avec « Noms des satellites »
    this.labelIdx = this.list.map((s, i) => i);
    this.labels = new LabelSet(this.list.map((s) => ({ text: s.label || prettyName(s.name), color: s.label ? '#8cff9a' : '#9fd4ff', cat: s.isIss ? 0 : 1, pos: new THREE.Vector3(), offset: [9, 5] })), { renderOrder: 9 });
    this.group.add(this.labels.mesh);
  }

  // site: {lat, lon} ; sunEqj: vecteur unitaire Soleil (approx. TEME) ; showIss / showAll
  update(date, site, sunDirEcef, { showIss, showAll, sunAlt, names = false }) {
    if (!this.ready) return;
    this.group.visible = showIss || showAll || !!this.forceName;
    if (!this.group.visible) return;
    const gmst = sat.gstime(date);
    const obs = { latitude: site.lat * Math.PI / 180, longitude: site.lon * Math.PI / 180, height: 0.1 };
    const v = new THREE.Vector3();
    this.nUp = 0; this.nLit = 0;
    this.list.forEach((s, i) => {
      const want = (s.isIss ? showIss : showAll || (showIss && s.label === 'Tiangong')) || (this.forceName && (s.label || s.name) === this.forceName);
      let ok = false;
      if (want) {
        const pv = sat.propagate(s.rec, date);
        if (pv && pv.position && typeof pv.position !== 'boolean') {
          const ecf = sat.eciToEcf(pv.position, gmst);
          const la = sat.ecfToLookAngles(obs, ecf);
          s.alt = la.elevation; s.az = la.azimuth; s.range = la.rangeSat;
          if (la.elevation > -0.02) {
            ok = true;
            const ce = Math.cos(la.elevation);
            v.set(Math.sin(la.azimuth) * ce, Math.sin(la.elevation), -Math.cos(la.azimuth) * ce).multiplyScalar(800);
            v.toArray(this.pos, i * 3);
            s.world = v.clone().normalize();
            // ombre de la Terre (cylindrique)
            const r = ecf; const d = r.x * sunDirEcef.x + r.y * sunDirEcef.y + r.z * sunDirEcef.z;
            const perp = Math.sqrt(Math.max(0, r.x * r.x + r.y * r.y + r.z * r.z - d * d));
            const lit = !(d < 0 && perp < 6371);
            s.lit = lit;
            const c = s.isIss ? [1, 1, 0.55] : s.label ? [0.6, 1, 0.65] : [0.55, 0.85, 1];
            const k = lit ? 1 : 0.35;
            this.col.set([c[0] * k, c[1] * k, c[2] * k], i * 3);
            this.size[i] = s.isIss ? 11 : s.label ? 8 : lit ? 7 : 5;
            if (!s.isIss) { this.nUp++; if (lit) this.nLit++; }
          }
        }
      }
      if (!ok) { this.size[i] = 0; s.world = null; }
    });
    this.labelIdx.forEach((idx, j) => {
      const s = this.list[idx];
      const vis = this.size[idx] > 0 && (!!s.label || (names && s.lit) || (this.forceName && s.name === this.forceName));
      this.labels.setVisible(j, vis);
      if (vis) this.labels.setPos(j, v.fromArray(this.pos, idx * 3));
    });
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
  }

  find(name) { return this.list.find((s) => s.label === name); }
}
