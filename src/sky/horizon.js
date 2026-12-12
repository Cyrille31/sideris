// Horizon réel : relief (modèle numérique de terrain Copernicus 90 m, via l'API d'altitude
// d'Open-Meteo) et bâtiments proches (OpenStreetMap, via Overpass), pour voir si une montagne ou
// une maison bouche une partie du ciel. La hauteur des yeux au-dessus du sol est réglable.
import * as THREE from 'three';
import { uGroundA } from './ground.js';

const R_EARTH = 6371000, K_REFR = 0.13;
const N_AZ = 90;                                                      // tous les 4°
const DISTS = Array.from({ length: 36 }, (_, i) => 60 * Math.pow(1.25, i)); // 60 m → ~150 km

function destination(lat, lon, az, d) { // point à distance d (m) dans l'azimut az (rad)
  const la = lat * Math.PI / 180, lo = lon * Math.PI / 180, dr = d / R_EARTH;
  const la2 = Math.asin(Math.sin(la) * Math.cos(dr) + Math.cos(la) * Math.sin(dr) * Math.cos(az));
  const lo2 = lo + Math.atan2(Math.sin(az) * Math.sin(dr) * Math.cos(la), Math.cos(dr) - Math.sin(la) * Math.sin(la2));
  return [la2 * 180 / Math.PI, ((lo2 * 180 / Math.PI + 540) % 360) - 180];
}

export class RealHorizon {
  constructor(onStatus) {
    this.onStatus = onStatus || (() => {});
    this.group = new THREE.Group();
    this.uLight = { value: 0.03 };
    this.key = null;
    this.elev = null;   // altitudes [az][dist] + altitude au point d'observation
    this.buildings = [];
    this.silMat = new THREE.ShaderMaterial({
      uniforms: { uLight: this.uLight, uA: uGroundA }, transparent: true,
      vertexShader: 'varying float vH; void main(){ vH = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uLight; uniform float uA; varying float vH; void main(){ vec3 c = vec3(0.10, 0.12, 0.09) * (0.25 + uLight); gl_FragColor = vec4(c, uA); }',
      side: THREE.DoubleSide,
    });
    this.bMat = new THREE.MeshBasicMaterial({ color: 0x1a1a1c, transparent: true });
  }

  async load(lat, lon, eye) {
    const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
    if (key !== this.key) {
      this.key = key;
      this.elev = null; this.buildings = [];
      this.clear();
      this.fetchElevations(lat, lon, key);
      this.fetchBuildings(lat, lon, key);
    } else this.rebuild(eye);
    this.eye = eye;
  }

  clear() { while (this.group.children.length) { const c = this.group.children.pop(); c.geometry && c.geometry.dispose(); } }

  async fetchElevations(lat, lon, key) {
    const cacheKey = 'sideris.elev.' + key;
    try { const c = JSON.parse(localStorage.getItem(cacheKey) || 'null'); if (c) { this.elev = c; this.rebuild(this.eye); return; } } catch (e) { /* ignore */ }
    const pts = [[lat, lon]];
    for (let a = 0; a < N_AZ; a++) for (const d of DISTS) pts.push(destination(lat, lon, (a / N_AZ) * Math.PI * 2, d));
    const out = new Array(pts.length);
    let done = 0;
    const batches = [];
    for (let i = 0; i < pts.length; i += 100) batches.push(i);
    const worker = async () => {
      while (batches.length) {
        const i = batches.shift();
        const sl = pts.slice(i, i + 100);
        const url = `https://api.open-meteo.com/v1/elevation?latitude=${sl.map((p) => p[0].toFixed(5)).join(',')}&longitude=${sl.map((p) => p[1].toFixed(5)).join(',')}`;
        for (let tries = 0; tries < 3; tries++) {
          try { const r = await fetch(url); const js = await r.json(); js.elevation.forEach((e, k) => { out[i + k] = e; }); break; } catch (e) { await new Promise((ok) => setTimeout(ok, 1000)); }
        }
        done += sl.length;
        if (this.key === key) this.onStatus(`Relief : ${Math.round((done / pts.length) * 100)} %`);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (this.key !== key) return;
    this.elev = { h0: out[0] ?? 0, grid: out.slice(1).map((v) => v ?? 0) };
    try { localStorage.setItem(cacheKey, JSON.stringify(this.elev)); } catch (e) { /* ignore */ }
    this.onStatus('Relief réel chargé');
    this.rebuild(this.eye);
  }

  async fetchBuildings(lat, lon, key) {
    const q = `[out:json][timeout:25];(way["building"](around:350,${lat},${lon}););out tags geom;`;
    try {
      const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
      const js = await r.json();
      if (this.key !== key) return;
      const mPerLat = 111320, mPerLon = 111320 * Math.cos(lat * Math.PI / 180);
      this.buildings = js.elements.filter((e) => e.geometry && e.geometry.length > 2).map((e) => {
        const t = e.tags || {};
        let h = parseFloat(t.height || t['building:height']);
        if (!(h > 0)) h = t['building:levels'] ? parseFloat(t['building:levels']) * 3 + 1 : t.building === 'church' || t.building === 'cathedral' ? 20 : 7;
        const minH = parseFloat(t.min_height) || 0;
        return { h, minH, pts: e.geometry.map((g) => [(g.lon - lon) * mPerLon, -(g.lat - lat) * mPerLat]) };
      });
      this.onStatus(`${this.buildings.length} bâtiments chargés`);
      this.rebuild(this.eye);
    } catch (e) { this.onStatus('Bâtiments indisponibles (OpenStreetMap)'); }
  }

  // angle de l'horizon (radians) pour chaque azimut, vu à « eye » mètres au-dessus du sol
  horizonAngles(eye) {
    const { h0, grid } = this.elev;
    const z0 = h0 + eye;
    return Array.from({ length: N_AZ }, (_, a) => {
      let best = -0.05;
      DISTS.forEach((d, k) => {
        const drop = (d * d) / (2 * R_EARTH) * (1 - K_REFR);
        best = Math.max(best, Math.atan2(grid[a * DISTS.length + k] - z0 - drop, d));
      });
      return best;
    });
  }

  rebuild(eye = 1.7) {
    this.clear();
    if (this.elev) {
      const ang = this.horizonAngles(eye);
      const R = 900, pos = [], idx = [];
      for (let i = 0; i <= N_AZ; i++) {
        const a = ((i % N_AZ) / N_AZ) * Math.PI * 2;
        const x = Math.sin(a) * R, z = -Math.cos(a) * R;
        pos.push(x, -400, z, x, Math.tan(ang[i % N_AZ]) * R, z);
        if (i < N_AZ) { const b = i * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      this.group.add(new THREE.Mesh(g, this.silMat));
    }
    for (const b of this.buildings) {
      // on ignore le bâtiment dans lequel on se trouve
      if (inside(b.pts, 0, 0)) continue;
      const shape = new THREE.Shape(b.pts.map(([x, z]) => new THREE.Vector2(x, -z)));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: b.h - b.minH, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, -eye + b.minH, 0);
      this.group.add(new THREE.Mesh(geo, this.bMat));
    }
  }

  setLight(l) { this.uLight.value = l; this.bMat.color.setRGB(0.05 + l * 0.35, 0.05 + l * 0.33, 0.055 + l * 0.3); }
}

function inside(poly, x, z) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
