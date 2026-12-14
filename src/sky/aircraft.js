// Avions en vol autour du lieu d'observation (données ADS-B ouvertes, comme les sites de suivi des vols).
// Sources essayées dans l'ordre : OpenSky Network, puis adsb.lol et adsb.fi (format « readsb »).
// (Vérifié en décembre 2026 : adsb.lol et adsb.fi répondent mais n'autorisent pas les pages web — en-tête CORS
// absent —, airplanes.live exige désormais une clé : seul OpenSky peut répondre directement au navigateur.)
// Entre deux relevés (toutes les 15 s), la position est extrapolée avec la vitesse et le cap : les avions
// glissent régulièrement dans le ciel.
import * as THREE from 'three';
import { state } from '../state.js';

const NM = 1852;
const RADIUS_NM = 120;         // rayon de la zone demandée (≈ 220 km : au-delà, un avion est sous l'horizon ou invisible)
const POLL_MS = 15000;          // OpenSky sans compte : 400 requêtes par jour (≈ 1 h 40 de suivi)
const R_EARTH = 6371000;
const D2R = Math.PI / 180;
const SKY = 760;               // distance de dessin (dans la sphère du ciel, devant les étoiles)

const readsb = (host, path) => ({
  name: host,
  url: (lat, lon) => `https://${host}${path(lat.toFixed(4), lon.toFixed(4), RADIUS_NM)}`,
  parse: (j) => (j.ac || j.aircraft || []).map((a) => ({
    id: a.hex, call: (a.flight || '').trim(), reg: a.r || '', type: a.t || '', desc: a.desc || '',
    lat: a.lat, lon: a.lon, alt: typeof a.alt_geom === 'number' ? a.alt_geom * 0.3048 : typeof a.alt_baro === 'number' ? a.alt_baro * 0.3048 : null,
    ground: a.alt_baro === 'ground', gs: (a.gs || 0) * 0.514444, trk: a.track ?? a.true_heading ?? null, vr: (a.baro_rate || a.geom_rate || 0) * 0.00508,
  })),
});
// sources réglées par l'utilisateur : son propre relais (voir tools/relais-avions-worker.js) et/ou une clé
// airplanes.live (ce service autorise les pages web quand une clé est fournie)
function userSources() {
  const out = [];
  const px = (state.planeProxy || '').trim().replace(/\/+$/, '');
  if (/^https:\/\//.test(px)) out.push({ ...readsb('relais', () => ''), name: 'relais', url: (lat, lon) => `${px}/?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&r=${RADIUS_NM}` });
  const key = (state.planeKey || '').trim();
  if (key) out.push({ ...readsb('api.airplanes.live', (la, lo, r) => `/v2/point/${la}/${lo}/${r}`), headers: { 'X-API-Key': key } });
  return out;
}

const SOURCES = [
  {
    name: 'OpenSky Network',
    url: (lat, lon) => {
      const dLat = (RADIUS_NM * NM) / 111320, dLon = dLat / Math.max(0.2, Math.cos(lat * D2R));
      return `https://opensky-network.org/api/states/all?lamin=${(lat - dLat).toFixed(3)}&lomin=${(lon - dLon).toFixed(3)}&lamax=${(lat + dLat).toFixed(3)}&lomax=${(lon + dLon).toFixed(3)}`;
    },
    parse: (j) => (j.states || []).map((s) => ({
      id: s[0], call: (s[1] || '').trim(), reg: '', type: '', desc: s[2] ? `Pays : ${s[2]}` : '',
      lat: s[6], lon: s[5], alt: s[13] ?? s[7], ground: !!s[8], gs: s[9] || 0, trk: s[10], vr: s[11] || 0,
    })),
  },
  readsb('api.adsb.lol', (la, lo, r) => `/v2/point/${la}/${lo}/${r}`),
  readsb('opendata.adsb.fi', (la, lo, r) => `/api/v2/lat/${la}/lon/${lo}/dist/${r}`),
];

// position (est, nord, haut) en mètres d'un point par rapport à l'observateur (sphère terrestre)
function enu(o, lat, lon, h) {
  const ecef = (la, lo, hh) => { const r = R_EARTH + hh, c = Math.cos(la * D2R); return [r * c * Math.cos(lo * D2R), r * c * Math.sin(lo * D2R), r * Math.sin(la * D2R)]; };
  const p = ecef(lat, lon, h), q = ecef(o.lat, o.lon, o.h || 0);
  const dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2];
  const sla = Math.sin(o.lat * D2R), cla = Math.cos(o.lat * D2R), slo = Math.sin(o.lon * D2R), clo = Math.cos(o.lon * D2R);
  return [-slo * dx + clo * dy, -sla * clo * dx - sla * slo * dy + cla * dz, cla * clo * dx + cla * slo * dy + sla * dz];
}

function labelSprite() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false }));
  sp.center.set(-0.04, 0.5); sp.renderOrder = 9; sp.userData = { c, tex, key: '' };
  return sp;
}
function drawLabel(sp, l1, l2) {
  const key = l1 + '|' + l2;
  if (sp.userData.key === key) return;
  sp.userData.key = key;
  const g = sp.userData.c.getContext('2d');
  g.clearRect(0, 0, 512, 96);
  g.font = '600 38px system-ui, sans-serif'; g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.fillStyle = '#ffe28a';
  g.strokeText(l1, 4, 34); g.fillText(l1, 4, 34);
  g.font = '500 30px system-ui, sans-serif'; g.fillStyle = '#ffd9a0';
  g.strokeText(l2, 4, 76); g.fillText(l2, 4, 76);
  sp.userData.tex.needsUpdate = true;
}

export class Aircraft {
  constructor() {
    this.group = new THREE.Group();
    this.planes = new Map();
    this.src = 0;
    this.status = '';
    this.lastPoll = 0;
    this.max = 400;
    this.pos = new Float32Array(this.max * 3);
    this.col = new Float32Array(this.max * 3);
    this.size = new Float32Array(this.max);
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
        float a = 1.0 - smoothstep(0.55, 1.0, r); if (a < 0.01) discard; gl_FragColor = vec4(vC, a); }`,
      transparent: true, depthTest: false, depthWrite: false,
    }));
    this.points.renderOrder = 8; this.points.frustumCulled = false;
    this.group.add(this.points);
    this.sprites = [];
  }

  async poll(site) {
    if (this.busy) return;
    this.busy = true;
    const errs = [];
    const list0 = [...userSources(), ...SOURCES];
    const key0 = list0.map((s) => s.name).join(',');
    if (key0 !== this.srcKey) { this.srcKey = key0; this.src = 0; }
    for (let k = 0; k < list0.length; k++) {
      const s = list0[(this.src + k) % list0.length];
      try {
        const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 8000);
        const r = await fetch(s.url(site.lat, site.lon), { signal: ctl.signal, ...(s.headers ? { headers: s.headers } : {}) });
        clearTimeout(to);
        if (!r.ok) throw new Error(r.status);
        const list = s.parse(await r.json());
        const now = Date.now();
        for (const a of list) {
          if (a.ground || a.lat == null || a.lon == null || a.alt == null) continue;
          const p = this.planes.get(a.id) || {};
          Object.assign(p, a, { t: now });
          this.planes.set(a.id, p);
        }
        for (const [id, p] of this.planes) if (now - p.t > 60000) this.planes.delete(id);
        this.src = (this.src + k) % list0.length;
        this.status = `${this.planes.size} avions en vol (${s.name})`; this.errors = null;
        this.source = s.name;
        this.polls = (this.polls || 0) + 1;
        this.busy = false;
        return;
      } catch (e) { errs.push(`${s.name} : ${e.name === 'AbortError' ? 'pas de réponse' : e instanceof TypeError ? 'refusé par le navigateur ou réseau' : 'erreur ' + e.message}`); }
    }
    this.status = 'aucune source joignable';
    this.errors = errs;
    this.polls = (this.polls || 0) + 1;
    this.busy = false;
  }

  // simNow : heure simulée (ms) ; les avions ne sont montrés qu'en temps réel (à 5 min près)
  update(simNow, site, show, hideBelow, tanV, H) {
    const live = Math.abs(simNow - Date.now()) < 5 * 60e3;
    this.group.visible = show && live;
    this.live = live;
    if (!this.group.visible) { for (const sp of this.sprites) sp.visible = false; return; }
    const now = Date.now();
    if (now - this.lastPoll > POLL_MS && !document.hidden) { this.lastPoll = now; this.poll(site); }
    const o = { lat: site.lat, lon: site.lon, h: 0 };
    let i = 0;
    const vis = [];
    for (const p of this.planes.values()) {
      if (i >= this.max) break;
      // extrapolation depuis le dernier relevé
      const dt = Math.min(60, (now - p.t) / 1000), d = p.gs * dt;
      const tr = (p.trk ?? 0) * D2R;
      const lat = p.lat + (d * Math.cos(tr)) / 111320;
      const lon = p.lon + (d * Math.sin(tr)) / (111320 * Math.max(0.05, Math.cos(p.lat * D2R)));
      const alt = Math.max(0, p.alt + p.vr * dt);
      const [e, n, u] = enu(o, lat, lon, alt);
      const dist = Math.hypot(e, n, u);
      const elev = Math.asin(u / dist);
      p.world = null;
      if (hideBelow && elev < -0.005) { this.size[i] = 0; i++; continue; }
      const v = new THREE.Vector3(e, u, -n).normalize();
      p.world = v; p.dist = dist; p.elev = elev; p.curAlt = alt;
      v.clone().multiplyScalar(SKY).toArray(this.pos, i * 3);
      const c = [1, 0.82, 0.35]; // point fixe (pas de clignotement)
      this.col.set(c, i * 3);
      this.size[i] = dist < 30000 ? 9 : dist < 80000 ? 7 : 5;
      vis.push(p);
      i++;
    }
    for (; i < this.max; i++) this.size[i] = 0;
    this.geo.setDrawRange(0, this.max);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    // étiquettes : les 25 avions les plus proches
    vis.sort((a, b) => a.dist - b.dist);
    if (this.hideId) { const k = vis.findIndex((p) => p.id === this.hideId); if (k >= 0) vis.splice(k, 1); }
    const nL = Math.min(25, vis.length);
    while (this.sprites.length < nL) { const sp = labelSprite(); this.sprites.push(sp); this.group.add(sp); }
    this.sprites.forEach((sp, k) => {
      const p = vis[k];
      sp.visible = !!p;
      if (!p) return;
      sp.position.copy(p.world).multiplyScalar(SKY);
      drawLabel(sp, p.call || p.reg || p.id.toUpperCase(), `${Math.round(p.curAlt / 100) * 100} m · ${Math.round(p.dist / 1000)} km`);
      // taille constante à l'écran (≈ 30 px de haut), quel que soit le zoom
      const hh = (30 / Math.max(1, H / 2)) * tanV;
      sp.scale.set(hh * 512 / 96, hh, 1);
    });
  }

  list() { return [...this.planes.values()].filter((p) => p.world); }
}
