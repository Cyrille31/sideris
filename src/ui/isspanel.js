// « Zoom sur l'ISS » : l'écran est partagé en trois. Le ciel (l'ISS au centre de sa zone), une carte de la
// Terre avec la position de l'ISS et sa trace au sol, et la vue sous l'ISS (images satellite NASA GIBS).
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import * as sat from 'satellite.js';
import { state } from '../state.js';
import { A } from '../astro.js';

const D = 180 / Math.PI;
// chaîne YouTube de la NASA (son direct en cours : souvent la vue de l'ISS)
const NASA_YT = 'UCLA_DiR1FfKNvjuUpBHmylQ';
const ymd = (d) => d.toISOString().slice(0, 10);
const pad = (n) => String(n).padStart(2, '0');
const hm = (t) => { const d = new Date(t); return `${pad(d.getHours())}h${pad(d.getMinutes())}`; };

const dm = (t) => { const d = new Date(t); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${hm(t)}`; };
const CARD = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
const card = (az) => CARD[Math.round(((az * D) % 360 + 360) % 360 / 45) % 8];
// direction du Soleil dans le repère terrestre à une date donnée (pour les jours à venir)
function sunEcefAt(d) {
  const v = A.GeoVector(A.Body.Sun, d, true), g = sat.gstime(d);
  return { x: Math.cos(g) * v.x + Math.sin(g) * v.y, y: -Math.sin(g) * v.x + Math.cos(g) * v.y, z: v.z };
}

// ombre de la Terre (modèle cylindrique, comme pour les points des satellites)
function inShadow(e, sun) {
  const n = Math.hypot(sun.x, sun.y, sun.z) || 1;
  const d = (e.x * sun.x + e.y * sun.y + e.z * sun.z) / n;
  return d < 0 && Math.sqrt(Math.max(0, e.x * e.x + e.y * e.y + e.z * e.z - d * d)) < 6371;
}

// côté nuit de la Terre : polygone limité par le terminateur (Soleil au-dessous de l'horizon)
function nightPolygon(sun) {
  const n = Math.hypot(sun.x, sun.y, sun.z) || 1;
  let dec = Math.asin(sun.z / n);
  if (Math.abs(dec) < 1e-3) dec = dec < 0 ? -1e-3 : 1e-3;
  const lonS = Math.atan2(sun.y, sun.x) * D;
  const pole = dec > 0 ? -85 : 85;
  const pts = [];
  for (let lo = -540; lo <= 540; lo += 3) {
    const la = Math.atan(-Math.cos((lo - lonS) / D) / Math.tan(dec)) * D;
    pts.push([Math.max(-85, Math.min(85, la)), lo]);
  }
  pts.push([pole, 540], [pole, -540]);
  return pts;
}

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
      <div class="issBox"><div class="issMap" id="issMapEarth"></div><div class="issCap">🌍 Position de l'ISS <span id="issPos"></span><br><span id="issShadow" class="issSh"></span><br><span id="issPass" class="issSh"></span></div>
        <button id="issRecenter" title="Recentrer sur l'ISS">⌖</button></div>
      <div class="issBox"><div class="issMap" id="issMapView"></div><div class="issCross"></div>
        <div id="issSim"><div id="issSimMap"></div><div class="issSimHaze"></div></div>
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
    // la carte déplacée ou zoomée à la main reste où on l'a laissée (⌖ pour revenir sur l'ISS)
    this.mapE.on('dragstart zoomstart', () => { if (!this.auto) { this.userMoved = true; el.querySelector('#issRecenter').style.display = 'block'; } });
    el.querySelector('#issRecenter').addEventListener('click', () => { this.userMoved = false; el.querySelector('#issRecenter').style.display = 'none'; this.centered = false; this.t = 1e9; });
    // côté nuit de la Terre, plus foncé
    this.nightZone = L.polygon([], { stroke: false, fillColor: '#00061a', fillOpacity: 0.5, interactive: false }).addTo(this.mapE);
    // trace au sol : jaune quand l'ISS est au soleil, gris-bleu dans l'ombre de la Terre
    this.track = L.polyline([], { color: '#ffd54a', weight: 2, opacity: 0.9 }).addTo(this.mapE);
    this.trackSh = L.polyline([], { color: '#7f8fb8', weight: 2, opacity: 0.9, dashArray: '4 3' }).addTo(this.mapE);
    this.shMarks = L.layerGroup().addTo(this.mapE);
    this.mkIss = L.circleMarker([0, 0], { radius: 7, color: '#000', weight: 1.5, fillColor: '#ffe14a', fillOpacity: 1 }).addTo(this.mapE);
    this.mkMe = L.circleMarker([state.lat, state.lon], { radius: 4, color: '#fff', weight: 1, fillColor: '#ff6a3d', fillOpacity: 1 }).addTo(this.mapE);
    this.foot = L.circle([0, 0], { radius: 2200e3, color: '#ffd54a', weight: 1, fill: false, opacity: 0.5 }).addTo(this.mapE);
    // vue sous l'ISS : couleurs vraies de la veille (VIIRS) le jour, lumières de la Terre la nuit (Black Marble)
    const day = ymd(new Date(Date.now() - 86400e3));
    // (zoom possible avec deux doigts ou la molette, toujours centré sur l'ISS)
    this.mapV = L.map('issMapView', { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: 'center', doubleClickZoom: 'center', touchZoom: 'center', keyboard: false, minZoom: 3, maxZoom: 11 }).setView([0, 0], 6);
    osm().addTo(this.mapV);
    this.dayL = L.tileLayer(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/${day}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`, { maxNativeZoom: 9, maxZoom: 12 });
    this.nightL = L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png', { maxNativeZoom: 8, maxZoom: 12 });
    this.dayL.addTo(this.mapV);
    // noms des villes et frontières par-dessus les images satellite
    this.mapV.createPane('names').style.zIndex = 450;
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 13, maxZoom: 18, pane: 'names' }).addTo(this.mapV);
    this.night = false;
  }

  // temps réel : date affichée à moins de 2 min de l'heure actuelle, temps qui s'écoule normalement
  realTime() {
    const a = this.app;
    return Math.abs(a.simTime - Date.now()) < 120e3 && !state.paused && Math.abs(state.timeSpeed - 1) < 1e-6;
  }

  // fenêtre « vidéo » : direct NASA en temps réel ; sinon vue simulée depuis l'ISS (images satellite Esri,
  // vue inclinée vers l'avant, dans le sens de la marche)
  video(on) {
    this.videoOn = on;
    const live = on && this.realTime();
    this.videoLive = live;
    const f = this.el.querySelector('#issVideo');
    if (live) { if (!f.src) f.src = `https://www.youtube-nocookie.com/embed/live_stream?channel=${NASA_YT}&autoplay=1&mute=1&playsinline=1`; } else f.removeAttribute('src');
    f.style.display = live ? 'block' : 'none';
    const sim = this.el.querySelector('#issSim');
    sim.style.display = on && !live ? 'block' : 'none';
    if (on && !live) {
      if (!this.mapS) {
        this.mapS = L.map('issSimMap', { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, keyboard: false, zoomSnap: 0 }).setView([0, 0], 6.3);
        this.esri = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 17, maxZoom: 18 }).addTo(this.mapS);
        this.mapS.createPane('names').style.zIndex = 450;
        L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 13, maxZoom: 18, pane: 'names' }).addTo(this.mapS);
        this.esriNight = L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png', { maxNativeZoom: 8, maxZoom: 12 });
        this.simNight = false;
      }
      setTimeout(() => this.mapS && this.mapS.invalidateSize(), 50);
    }
    const cap = this.el.querySelector('#issCapMap');
    if (!on) cap.innerHTML = `🛰 Sous l'ISS <span id="issView"></span>`;
    else cap.textContent = live ? '📺 Direct NASA (si diffusé)' : '🌍 Vue simulée (Esri)';
    this.el.querySelector('#issLiveBtn').textContent = on ? '🗺 Carte' : this.realTime() ? '📺 Vidéo en direct' : '🌍 Vue depuis l\'ISS';
    this.t = 1e9;
  }

  // prochain passage visible du lieu choisi : ISS à plus de 10° de hauteur, éclairée par le Soleil,
  // pendant que le ciel est sombre ici (Soleil à plus de 6° sous l'horizon) — recherche sur 5 jours
  updatePass(s) {
    const t0 = (this.app.simDate || new Date()).getTime();
    const key = `${state.lat},${state.lon}`;
    if (this.pass && this.passKey === key && t0 >= this.passT0 && t0 < (this.pass.end || this.passT0 + 600e3) && t0 - this.passT0 < 600e3) { this.showPass(t0); return; }
    this.passKey = key; this.passT0 = t0;
    const la = state.lat / D, lo = state.lon / D;
    const obs = { latitude: la, longitude: lo, height: 0.1 };
    const up = { x: Math.cos(la) * Math.cos(lo), y: Math.cos(la) * Math.sin(lo), z: Math.sin(la) };
    const look = (t) => {
      const d = new Date(t);
      const pv = sat.propagate(s.rec, d);
      if (!pv || !pv.position || typeof pv.position === 'boolean') return null;
      const e = sat.eciToEcf(pv.position, sat.gstime(d));
      const l = sat.ecfToLookAngles(obs, e);
      return { el: l.elevation, az: l.azimuth, e };
    };
    const ok = (t, l) => {
      if (!l || l.el < 10 / D) return false;
      const sun = sunEcefAt(new Date(t)), n = Math.hypot(sun.x, sun.y, sun.z);
      return (up.x * sun.x + up.y * sun.y + up.z * sun.z) / n < Math.sin(-6 / D) && !inShadow(l.e, sun);
    };
    let pass = null;
    // (on commence un peu avant : un passage déjà commencé est montré aussi)
    for (let t = t0 - 600e3; t < t0 + 5 * 86400e3; t += 20e3) {
      const l = look(t);
      if (!l || l.el < 10 / D) continue;
      if (!ok(t, l)) continue;
      // début et fin de la partie visible, hauteur maximale
      let a = t; while (a > t - 900e3 && ok(a - 5e3, look(a - 5e3))) a -= 5e3;
      let b = t, max = l; for (;;) { const lb = look(b + 5e3); if (!ok(b + 5e3, lb)) break; b += 5e3; if (lb.el > max.el) max = lb; }
      if (b < t0) { t = b; continue; }
      pass = { start: a, end: b, max: max.el, az0: look(a).az, az1: look(b).az };
      break;
    }
    this.pass = pass;
    this.showPass(t0);
  }
  showPass(t0) {
    const el = document.getElementById('issPass');
    if (!el) return;
    const p = this.pass;
    if (!p) { el.textContent = '👁 Pas de passage visible d\'ici dans les 5 jours'; return; }
    const dur = Math.max(1, Math.round((p.end - p.start) / 60e3));
    const now = t0 >= p.start && t0 <= p.end;
    el.textContent = `👁 ${now ? 'Visible d\'ici maintenant' : 'Visible d\'ici le ' + dm(p.start)} · ${dur} min · ${card(p.az0)} → ${card(p.az1)} · max ${Math.round(p.max * D)}°`;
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
    this.auto = true;
    if (!this.userMoved) { if (!this.centered) { this.mapE.setView([lat, lon], 2); this.centered = true; } else this.mapE.panTo([lat, lon], { animate: false }); }
    this.mapV.setView([lat, lon], this.mapV.getZoom(), { animate: false });
    this.auto = false;
    this.updatePass(s);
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
    // côté nuit de la carte (toutes les 10 s)
    this.nzT = (this.nzT || 0) + 1;
    if (this.nzT > 20 || !this.nzDone) { this.nzT = 0; this.nzDone = true; this.nightZone.setLatLngs(nightPolygon(sun)); }
    // fenêtre vidéo : on bascule si on passe du temps réel à une autre date (ou l'inverse)
    if (this.videoOn && this.videoLive !== this.realTime()) this.video(true);
    if (!this.videoOn) this.el.querySelector('#issLiveBtn').textContent = this.realTime() ? '📺 Vidéo en direct' : '🌍 Vue depuis l\'ISS';
    if (this.videoOn && !this.videoLive && this.mapS) {
      // cap : direction du déplacement au sol (point sous l'ISS 20 s plus tard)
      const d2 = new Date((this.app.simDate || new Date()).getTime() + 20e3);
      const pv = s.rec && sat.propagate(s.rec, d2);
      if (pv && pv.position && typeof pv.position !== 'boolean') {
        const g = sat.eciToGeodetic(pv.position, sat.gstime(d2));
        const la2 = g.latitude, lo2 = g.longitude, la1 = lat / D, lo1 = lon / D;
        const hd = Math.atan2(Math.sin(lo2 - lo1) * Math.cos(la2), Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(lo2 - lo1));
        this.el.querySelector('#issSimMap').style.transform = `translate(-50%, -50%) perspective(500px) rotateX(48deg) rotate(${(-hd * D).toFixed(2)}deg)`;
      }
      this.mapS.setView([lat, lon], 6.3, { animate: false });
      if (night !== this.simNight) {
        this.simNight = night;
        if (night) { this.mapS.removeLayer(this.esri); this.esriNight.addTo(this.mapS); } else { this.mapS.removeLayer(this.esriNight); this.esri.addTo(this.mapS); }
      }
    }
    if (document.getElementById('issView')) document.getElementById('issView').textContent = night ? '(nuit : lumières des villes)' : '(jour : images satellite de la veille)';
    // trace au sol ±45 min, partie dans l'ombre de la Terre, heures d'entrée et de sortie de l'ombre
    if (this.trackT > 20 && s.rec) {
      this.trackT = 0;
      const t0 = (this.app.simDate || new Date()).getTime();
      const at = (t) => {
        const d = new Date(t);
        const pv = sat.propagate(s.rec, d);
        if (!pv || !pv.position || typeof pv.position === 'boolean') return null;
        const gm = sat.gstime(d);
        const g = sat.eciToGeodetic(pv.position, gm), e = sat.eciToEcf(pv.position, gm);
        return { la: g.latitude * D, lo: g.longitude * D, sh: inShadow(e, this.app.sunEcef(d)) };
      };
      const lit = [[]], dark = [[]];
      let prev = null;
      for (let k = -90; k <= 90; k++) {
        const p = at(t0 + k * 30e3);
        if (!p) continue;
        if (prev && Math.abs(p.lo - prev.lo) > 180) { lit.push([]); dark.push([]); prev = null; }
        const cur = p.sh ? dark : lit, oth = p.sh ? lit : dark;
        if (prev && prev.sh !== p.sh) { cur[cur.length - 1].push([prev.la, prev.lo]); oth.push([]); }
        cur[cur.length - 1].push([p.la, p.lo]);
        prev = p;
      }
      this.track.setLatLngs(lit.filter((x) => x.length > 1));
      this.trackSh.setLatLngs(dark.filter((x) => x.length > 1));
      // prochaines entrée et sortie de l'ombre (jusqu'à 2 h), à la seconde près
      const ev = [];
      let a = at(t0);
      for (let t = t0 + 30e3; t <= t0 + 7200e3 && ev.length < 4 && a; t += 30e3) {
        const b = at(t);
        if (!b) break;
        if (b.sh !== a.sh) {
          let lo = t - 30e3, hi = t;
          while (hi - lo > 1000) { const mid = (lo + hi) / 2, m = at(mid); if (m && m.sh === a.sh) lo = mid; else hi = mid; }
          const p = at(hi);
          ev.push({ t: hi, enter: b.sh, la: p.la, lo: p.lo });
        }
        a = b;
      }
      this.shMarks.clearLayers();
      for (const e of ev.slice(0, 2)) {
        L.circleMarker([e.la, e.lo], { radius: 5, weight: 2, color: e.enter ? '#7f8fb8' : '#ffd54a', fillColor: e.enter ? '#0b1020' : '#fff6c0', fillOpacity: 1 })
          .bindTooltip(`${e.enter ? '🌑 entrée dans l\'ombre' : '☀ sortie de l\'ombre'} ${hm(e.t)}`, { direction: 'top' }).addTo(this.shMarks);
      }
      const now = at(t0);
      const txt = ev.slice(0, 2).map((e) => `${e.enter ? '🌑' : '☀'} ${hm(e.t)}`).join(' → ');
      document.getElementById('issShadow').textContent = `${now && now.sh ? '🌑 ombre' : '☀ soleil'}${txt ? ' · ' + txt : ''}`;
    }
  }
}
