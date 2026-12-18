// « Zoom sur l'ISS » : l'écran est partagé en trois. Le ciel (l'ISS au centre de sa zone), une carte de la
// Terre avec la position de l'ISS et sa trace au sol, et la vue sous l'ISS (images satellite NASA GIBS).
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import * as sat from 'satellite.js';
import { state } from '../state.js';

const D = 180 / Math.PI;
// chaîne YouTube de la NASA (son direct en cours : souvent la vue de l'ISS)
const NASA_YT = 'UCLA_DiR1FfKNvjuUpBHmylQ';
const ymd = (d) => d.toISOString().slice(0, 10);

export class IssPanel {
  constructor(app) {
    this.app = app;
    this.el = null;
    this.on = false;
    this.t = 0;
    this.trackT = 0;
  }

  // partie du ciel restée visible, en coordonnées NDC (centre de la zone) et facteur de cadrage
  static layout() {
    const portrait = window.innerHeight >= window.innerWidth;
    return portrait ? { portrait, ndc: { x: 0, y: 0.45 }, scale: 0.55 } : { portrait, ndc: { x: -0.45, y: 0 }, scale: 1 };
  }

  create() {
    const el = document.createElement('div');
    el.id = 'issPanel';
    el.innerHTML = `
      <div class="issBox"><div class="issMap" id="issMapEarth"></div><div class="issCap">🌍 Position de l'ISS <span id="issPos"></span></div></div>
      <div class="issBox"><div class="issMap" id="issMapView"></div><div class="issCross"></div>
        <iframe id="issVideo" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
        <div class="issCap"><span id="issCapMap">🛰 Sous l'ISS <span id="issView"></span></span>
          <a id="issLiveBtn" href="#">📺 Vidéo en direct</a>
          <a id="issLiveExt" href="https://www.youtube.com/results?search_query=ISS+live+stream+NASA&sp=EgJAAQ%253D%253D" target="_blank" rel="noopener">↗ autres flux</a></div></div>
      <button id="issClose" title="Fermer">✕</button>`;
    document.body.appendChild(el);
    el.querySelector('#issClose').addEventListener('click', () => this.app.releaseHold());
    // vidéo en direct de la NASA dans le panneau (flux en cours de la chaîne NASA) ; un toucher revient à la carte
    el.querySelector('#issLiveBtn').addEventListener('click', (e) => { e.preventDefault(); this.video(!this.videoOn); });
    // les gestes sur les cartes ne doivent pas atteindre le ciel
    for (const ev of ['pointerdown', 'touchstart', 'wheel', 'mousedown', 'click', 'dblclick']) el.addEventListener(ev, (e) => e.stopPropagation());
    this.el = el;
    const osm = () => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' });
    this.mapE = L.map('issMapEarth', { worldCopyJump: true, zoomControl: false, attributionControl: false }).setView([0, 0], 1);
    osm().addTo(this.mapE);
    this.track = L.polyline([], { color: '#ffd54a', weight: 2, opacity: 0.85 }).addTo(this.mapE);
    this.mkIss = L.circleMarker([0, 0], { radius: 7, color: '#000', weight: 1.5, fillColor: '#ffe14a', fillOpacity: 1 }).addTo(this.mapE);
    this.mkMe = L.circleMarker([state.lat, state.lon], { radius: 4, color: '#fff', weight: 1, fillColor: '#ff6a3d', fillOpacity: 1 }).addTo(this.mapE);
    this.foot = L.circle([0, 0], { radius: 2200e3, color: '#ffd54a', weight: 1, fill: false, opacity: 0.5 }).addTo(this.mapE);
    // vue sous l'ISS : couleurs vraies de la veille (VIIRS) le jour, lumières de la Terre la nuit (Black Marble)
    const day = ymd(new Date(Date.now() - 86400e3));
    this.mapV = L.map('issMapView', { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, keyboard: false }).setView([0, 0], 6);
    osm().addTo(this.mapV);
    this.dayL = L.tileLayer(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/${day}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`, { maxNativeZoom: 9, maxZoom: 12 });
    this.nightL = L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png', { maxNativeZoom: 8, maxZoom: 12 });
    this.dayL.addTo(this.mapV);
    this.night = false;
  }

  video(on) {
    this.videoOn = on;
    const f = this.el.querySelector('#issVideo');
    if (on) f.src = `https://www.youtube-nocookie.com/embed/live_stream?channel=${NASA_YT}&autoplay=1&mute=1&playsinline=1`;
    else f.removeAttribute('src');
    f.style.display = on ? 'block' : 'none';
    this.el.querySelector('#issCapMap').textContent = on ? '📺 Direct NASA (si diffusé)' : '';
    if (!on) { this.el.querySelector('#issCapMap').innerHTML = `🛰 Sous l'ISS <span id="issView"></span>`; }
    this.el.querySelector('#issLiveBtn').textContent = on ? '🗺 Carte' : '📺 Vidéo en direct';
  }

  iss() {
    const s = this.app.sats && this.app.sats.list && this.app.sats.list.find((x) => x.isIss);
    return s && s.ecf ? s : null;
  }

  place() {
    const tb = this.app.toolbar && this.app.toolbar.root;
    const bottom = tb ? Math.max(0, window.innerHeight - tb.getBoundingClientRect().top) : 0;
    const lay = IssPanel.layout();
    const st = this.el.style;
    st.bottom = `${bottom}px`;
    if (lay.portrait) { st.left = '0'; st.right = '0'; st.top = '55%'; st.flexDirection = 'row'; } else { st.left = '55%'; st.right = '0'; st.top = '0'; st.flexDirection = 'column'; }
    const k = `${window.innerWidth}x${window.innerHeight}x${bottom}`;
    if (k !== this.sizeKey) { this.sizeKey = k; setTimeout(() => { this.mapE.invalidateSize(); this.mapV.invalidateSize(); }, 50); }
  }

  show(on) {
    if (on === this.on) return;
    this.on = on;
    if (on && !this.el) this.create();
    if (this.el) this.el.style.display = on ? 'flex' : 'none';
    if (!on && this.el && this.videoOn) this.video(false);
    if (on) { this.t = 1e9; this.trackT = 1e9; }
  }

  update(dt) {
    if (!this.on) return;
    this.t += dt; this.trackT += dt;
    if (this.t < 0.5) return;
    this.t = 0;
    this.place();
    const s = this.iss();
    if (!s) return;
    const r = s.ecf;
    const lat = Math.atan2(r.z, Math.hypot(r.x, r.y)) * D, lon = Math.atan2(r.y, r.x) * D;
    const h = Math.hypot(r.x, r.y, r.z) - 6371;
    this.mkIss.setLatLng([lat, lon]);
    this.foot.setLatLng([lat, lon]);
    // horizon vu de l'ISS : rayon au sol du cercle de visibilité
    this.foot.setRadius(6371e3 * Math.acos(6371 / (6371 + h)));
    this.mkMe.setLatLng([state.lat, state.lon]);
    if (!this.centered) { this.mapE.setView([lat, lon], 2); this.centered = true; } else this.mapE.panTo([lat, lon], { animate: false });
    this.mapV.setView([lat, lon], this.mapV.getZoom(), { animate: false });
    const v = Math.hypot(s.vel.x, s.vel.y, s.vel.z);
    document.getElementById('issPos').textContent = `${Math.abs(lat).toFixed(1)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(1)}° ${lon >= 0 ? 'E' : 'O'} · ${Math.round(h)} km · ${(v * 3600).toFixed(0)} km/h`;
    // jour ou nuit sous l'ISS
    const sun = this.app.sunEcef(this.app.simDate || new Date());
    const nr = Math.hypot(r.x, r.y, r.z), sn = Math.hypot(sun.x, sun.y, sun.z) || 1;
    const night = (r.x * sun.x + r.y * sun.y + r.z * sun.z) / (nr * sn) < -0.05;
    if (night !== this.night) {
      this.night = night;
      if (night) { this.mapV.removeLayer(this.dayL); this.nightL.addTo(this.mapV); } else { this.mapV.removeLayer(this.nightL); this.dayL.addTo(this.mapV); }
    }
    if (document.getElementById('issView')) document.getElementById('issView').textContent = night ? '(nuit : lumières des villes)' : '(jour : images satellite de la veille)';
    // trace au sol ±45 min
    if (this.trackT > 20 && s.rec) {
      this.trackT = 0;
      const t0 = (this.app.simDate || new Date()).getTime();
      const seg = [[]];
      let prevLon = null;
      for (let m = -45; m <= 45; m += 1) {
        const d = new Date(t0 + m * 60e3);
        const pv = sat.propagate(s.rec, d);
        if (!pv || !pv.position || typeof pv.position === 'boolean') continue;
        const g = sat.eciToGeodetic(pv.position, sat.gstime(d));
        const la = g.latitude * D, lo = g.longitude * D;
        if (prevLon !== null && Math.abs(lo - prevLon) > 180) seg.push([]);
        seg[seg.length - 1].push([la, lo]);
        prevLon = lo;
      }
      this.track.setLatLngs(seg);
    }
  }
}
