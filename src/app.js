// Application : scènes, boucle de rendu stéréo, zoom, recherche.
import * as THREE from 'three';
import { state, setState, onState, STAR_NAME_MAGS, MOON_SITES, IPD_GAIN } from './state.js';
import { Sky, radecToLocal, FR_NAMES, PLANETS, findLunarDaylight, A } from './astro.js';
import { skyUniforms, bortleToNl } from './sky/common.js';
import { Stars, SKY_R } from './sky/stars.js';
import { DeepStars } from './sky/deepstars.js';
import { Binaries } from './sky/binaries.js';
import { Constellations } from './sky/constellations.js';
import { CultureSky } from './sky/cultures.js';
import { LabelSet } from './sky/labels.js';
import { eclipticLine } from './sky/grids.js';
import { AdaptiveGrid } from './sky/gridlines.js';
import { buildMilkyWay } from './sky/milkyway.js';
import { DSO } from './sky/dso.js';
import { Photos } from './sky/photos.js';
import { HdPhotos } from './sky/hdphotos.js';
import { EsoPhotos } from './sky/esophotos.js';
import { MoonHiRes } from './sky/lroc.js';
import { MoonGlobe } from './ui/moonglobe.js';
import { Cardinals } from './sky/cardinals.js';
import { RealHorizon } from './sky/horizon.js';
import { Bodies, JOVIAN, SATS, MOON_OF } from './sky/bodies.js';
import { Satellites } from './sky/satellites.js';
import { Aircraft } from './sky/aircraft.js';
import { buildSkyDome } from './sky/atmosphere.js';
import { EarthGround, uGroundA } from './sky/ground.js';
import { HeadTracker, headPitch, headYaw } from './vr/head.js';
import { VRMenu } from './vr/menu.js';
import { Cursor, Arrow, HoverMark, hudK } from './vr/hud.js';
import { Panel } from './vr/panel.js';
import { Voice } from './vr/voice.js';
import { CrewChat } from './moon/crewchat.js';
import { RoomScan } from './vr/roomscan.js';
import { IssModel, ISS_SPAN } from './sky/issmodel.js';
import { IssPanel } from './ui/isspanel.js';
import { MoonFeatures } from './sky/moonfeatures.js';
import { redPass } from './ui/redmode.js';
import { Aurora } from './sky/aurora.js';
const MOON_R_KM = 1737.4;

const BASE = import.meta.env.BASE_URL;
const D2R = Math.PI / 180;

export class App {
  constructor(canvas) {
    this.canvas = canvas; this.base = BASE;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    // économie d'énergie : moins de pixels calculés (l'écran du S23 a une densité de 3)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, state.eco ? 1.5 : 2));
    this.lastInput = 0; this.lastDraw = 0;
    const touched = () => { this.lastInput = performance.now(); };
    for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchmove']) window.addEventListener(ev, touched, { capture: true, passive: true });
    this.renderer.autoClear = false;
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // ombres nettes
    this.renderer.shadowMap.autoUpdate = false;
    this.skyScene = new THREE.Scene();
    this.worldScene = new THREE.Scene();
    this.hudScene = new THREE.Scene();
    this.skyCam = new THREE.PerspectiveCamera(80, 1, 0.01, 4000);
    this.worldCam = new THREE.PerspectiveCamera(80, 1, 0.1, 6000); // près = 10 cm : meilleure précision de profondeur (téléphones)
    this.hudCam = new THREE.PerspectiveCamera(80, 1, 0.01, 10000);
    this.sky = new Sky();
    this.head = new HeadTracker(canvas);
    this.qView = new THREE.Quaternion();
    this.zoom = 1; this.zoomTarget = 1; this.manualZoom = 1;
    this.locked = false;
    this.target = null;
    this.simTime = Date.now();
    this.eye = new THREE.Vector3(0, 0, 0);
    this.tap = false;
    this.lastT = performance.now();
    this.gamepad = { x: 0, y: 0, pressed: false };
    this.fps = 0;
    // redimensionnement regroupé : pendant une rotation, le navigateur envoie plusieurs tailles intermédiaires
    const later = () => { clearTimeout(this._rsT); this._rsT = setTimeout(() => this.resize(), 200); };
    window.addEventListener('resize', later);
    screen.orientation && screen.orientation.addEventListener && screen.orientation.addEventListener('change', later);
    // casque : toucher l'écran = cliquer sous le pointeur ; 2D : cliquer à l'endroit touché
    canvas.addEventListener('pointerup', (e) => { if (state.stereo && e.pointerType !== 'mouse') this.tap = true; });
    this.head.onTap = (x, y) => { if (state.stereo) this.tap = true; else if (performance.now() - (this.menuShutT || -1e9) > 450) this.tapAt = { x, y }; }; // un toucher qui ferme un menu ne déverrouille pas l'objet
    // mode 2D manuel : le pointeur est la souris (ou le dernier doigt posé)
    // dernier endroit où le pointeur s'est posé (en allant ensuite vers un menu, la souris traverse le ciel)
    const rest = (now) => { clearTimeout(this.restT); const n = this.pointerNdc.clone(); if (now) this.restNdc = n; else this.restT = setTimeout(() => { this.restNdc = n; }, 350); };
    canvas.addEventListener('pointermove', (e) => {
      this.pointerNdc = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      if (this.lockPx && Math.hypot(e.clientX - this.lockPx.x, e.clientY - this.lockPx.y) > 25) this.lockPx = null; // la souris a bougé depuis le zoom
      this.lastPx = { x: e.clientX, y: e.clientY }; rest(false);
    });
    canvas.addEventListener('pointerdown', (e) => { this.pointerNdc = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1); this.centerOn = null; rest(true); });
    canvas.addEventListener('pointerleave', () => { clearTimeout(this.restT); this.pointerNdc = null; });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.target && this.target.auto) { this.target = null; this.locked = false; }
      const z0 = this.zoom;
      this.zoomBy(Math.exp(-e.deltaY * 0.0015));
      if (!state.stereo) { this.zoom = this.zoomTarget; if (!this.zoomLockedAbout(e.clientX, e.clientY, this.zoom / z0) && this.manual2d && !(this.ship && this.ship.turn)) this.head.zoomAbout(e.clientX, e.clientY, this.zoom / z0); }
      this.fly = null;
    }, { passive: false });
    // pincement : zoom centré entre les deux doigts (le déplacement des doigts fait aussi glisser le ciel)
    this.head.onPinch = (r, mx, my) => {
      if (state.stereo) return;
      this.target = this.target && !this.target.auto ? this.target : null;
      const z0 = this.zoom;
      this.zoomBy(r); this.zoom = this.zoomTarget;
      if (!this.zoomLockedAbout(mx, my, this.zoom / z0) && this.manual2d && !(this.ship && this.ship.turn)) this.head.zoomAbout(mx, my, this.zoom / z0);
      this.fly = null;
    };
    // objet verrouillé : glisser le doigt déplace l'objet sur l'écran (au lieu de tourner la vue librement)
    this.head.panHook = (dx, dy) => {
      // sortie du système solaire : le doigt ou la souris fait tourner le point de vue autour de la Terre
      if (this.ship && this.ship.turn && !state.stereo) { this.ship.turn(-dx * Math.PI / window.innerWidth, dy * Math.PI / window.innerHeight); return true; }
      if (this.globe && this.globe.on) { this.globe.drag(dx, dy); return true; }
      const n = this.track && !state.stereo && this.trackNdc;
      if (!n) return false;
      this.trackCenter = false;
      n.x += (2 * dx) / window.innerWidth; n.y -= (2 * dy) / window.innerHeight;
      this.clampTrackNdc();
      return true;
    };
    this.head.onDragStart = () => { if (this.tours && !(this.ship && this.ship.turn)) this.tours.turn = null; this.fly = null; this.followSky = false; };
  }

  // objet verrouillé (2D) : le zoom au doigt ou à la molette se fait autour du point visé, et l'objet
  // s'écarte d'autant à l'écran — on peut ainsi grossir une partie de l'objet, son centre sortant de l'écran
  zoomLockedAbout(px, py, k) {
    if (this.globe && this.globe.on) { this.globe.zoomed(px, py, k); return true; }
    const n = this.track && !state.stereo && this.trackNdc;
    if (!n) return false;
    const ax = (2 * px) / window.innerWidth - 1, ay = 1 - (2 * py) / window.innerHeight;
    this.trackCenter = false;
    n.x = ax + (n.x - ax) * k; n.y = ay + (n.y - ay) * k;
    this.clampTrackNdc();
    return true;
  }
  // l'objet peut sortir de l'écran, mais reste à moins de 75° du centre de la vue
  clampTrackNdc() {
    const n = this.trackNdc; if (!n) return;
    const tanV = Math.min(Math.tan(75 * D2R), Math.tan((this.baseFov() * D2R) / 2) / this.zoom), asp = window.innerWidth / Math.max(1, window.innerHeight);
    const tx = n.x * tanV * asp, ty = n.y * tanV, t = Math.hypot(tx, ty), lim = Math.tan(75 * D2R);
    if (t > lim) { n.x *= lim / t; n.y *= lim / t; }
  }

  get simDate() { return new Date(this.simTime); }
  setNow() { this.timeAnim = null; this.simTime = Date.now(); }

  // passage progressif à une autre date : on voit le ciel tourner et la lumière changer
  animateTimeTo(t, dur = null) {
    const d = Math.abs(t - this.simTime);
    if (d < 1000) return;
    // au-delà de 4 heures, le ciel tournerait trop vite : on y va directement, sans animation
    if (d > 4 * 3600e3) { this.timeAnim = null; this.simTime = t; return; }
    dur = dur ?? 1 + d / (4 * 3600e3); // 1 à 2 s, rotation douce (≤ 60° par seconde)
    this.timeAnim = { from: this.simTime, to: t, t: 0, dur };
  }

  // nuit contenant (ou suivant) l'instant t : du coucher du Soleil − 30 min au lever + 30 min (curseur « Heure dans la nuit »)
  nightRange(t) {
    if (state.mode === 'moon') return [t - 14.8 * 86400e3, t + 14.8 * 86400e3]; // un jour lunaire
    const obs = new A.Observer(state.lat, state.lon, 0);
    const d = new Date(t); const noon = new Date(d); noon.setHours(12, 0, 0, 0);
    if (d < noon) noon.setDate(noon.getDate() - 1);
    const set = A.SearchRiseSet(A.Body.Sun, obs, -1, noon, 1.2);
    const rise = set && A.SearchRiseSet(A.Body.Sun, obs, 1, set.date, 1.2);
    if (!set || !rise) return [noon.getTime(), noon.getTime() + 86400e3]; // jour ou nuit polaire
    return [set.date.getTime() - 30 * 60e3, rise.date.getTime() + 30 * 60e3];
  }

  sunAltAt(t) {
    const d = new Date(t), obs = new A.Observer(state.lat, state.lon, 0), e = A.Equator(A.Body.Sun, d, obs, true, true);
    return A.Horizon(d, obs, e.ra, e.dec, 'normal').altitude;
  }

  // « ce soir », « la nuit », lever / coucher du Soleil : calcule la date visée et y va progressivement
  goTime(kind) {
    const start = new Date(this.simTime);
    const obs = new A.Observer(state.lat, state.lon, 0);
    const go = (t, msg) => { this.animateTimeTo(t); return msg; };
    if (kind === 'now') { this.animateTimeTo(Date.now()); setState({ timeSpeed: 1, paused: false }); return 'Retour à maintenant.'; }
    if (state.mode === 'moon') {
      if (kind !== 'night') return 'Sur la Lune : demandez « la nuit ».';
      const sky = new this.sky.constructor();
      const sunAlt = (d) => { sky.update(d, 'moon', this.site()); return Math.asin(sky.sunWorld.y) / D2R; };
      if (sunAlt(start) < -2) return "C'est déjà la nuit lunaire.";
      for (let k = 1; k < 31 * 8; k++) { const d = new Date(start.getTime() + k * 3 * 3600e3); if (sunAlt(d) < -3) return go(d.getTime(), 'Vers la nuit lunaire…'); }
      return 'Sur ce site, le Soleil ne se couche pas en ce moment.';
    }
    if (kind === 'rise' || kind === 'set') {
      const t = A.SearchRiseSet(A.Body.Sun, obs, kind === 'rise' ? 1 : -1, start, 2);
      if (!t) return `Pas de ${kind === 'rise' ? 'lever' : 'coucher'} du Soleil dans les 2 jours (jour ou nuit polaire).`;
      return go(t.date.getTime(), kind === 'rise' ? 'Vers le lever du Soleil…' : 'Vers le coucher du Soleil…');
    }
    // soir / nuit
    const alt = (d) => { const e = A.Equator(A.Body.Sun, d, obs, true, true); return A.Horizon(d, obs, e.ra, e.dec, 'normal').altitude; };
    if (alt(start) < -18) return "C'est déjà la nuit noire.";
    for (const a of [-18, -12, -8]) {
      const t = A.SearchAltitude(A.Body.Sun, obs, -1, start, 2, a);
      if (t) return go(t.date.getTime() + (a === -18 ? 15 * 60000 : 0), a === -18 ? 'Vers la nuit…' : `Pas de nuit complète ici à cette date : Soleil à ${a}° sous l'horizon.`);
    }
    let best = start, bestA = 99;
    for (let k = 0; k < 48 * 4; k++) { const d = new Date(start.getTime() + k * 15 * 60000); const a = alt(d); if (a < bestA) { bestA = a; best = d; } }
    return go(best.getTime(), `Soleil de minuit : au plus bas à ${bestA.toFixed(0)}°.`);
  }

  // 2D manuel : la vue tourne progressivement jusqu'à l'objet (on voit le ciel défiler)
  flyTo(t) {
    if (!this.manual2d || !t || !t.dir()) return;
    const m = this.head.mouse;
    const d = t.dir();
    const ang = new THREE.Vector3(0, 0, -1).applyQuaternion(this.qView).angleTo(d);
    this.track = null;
    this.fly = { t: 0, dur: THREE.MathUtils.clamp(0.7 + ang * 0.9, 0.8, 3), from: { yaw: m.yaw, pitch: m.pitch }, target: t, z0: this.manualZoom };
    // on dézoome pendant le trajet s'il était zoomé
    if (this.manualZoom > 1) { this.manualZoom = 1; this.zoomTarget = 1; }
  }

  stepFly(dt) {
    const f = this.fly;
    if (!f) return;
    if (!this.manual2d || !f.target.dir()) { this.fly = null; return; }
    f.t += dt;
    const k = Math.min(1, Math.max(0, f.t - (f.wide ? f.wide.pre : 0)) / f.dur), e = k * k * (3 - 2 * k);
    const d = f.target.dir();
    let yaw = Math.atan2(-d.x, -d.z), pitch = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1));
    const m = this.head.mouse;
    if (f.lockAfter && this.trackGoal) { // place voulue à l'écran (à côté d'un panneau) : on y va directement
      const tv = Math.min(Math.tan(75 * D2R), Math.tan((this.baseFov() * D2R) / 2) / this.zoom);
      this.aimAt(d, this.trackGoal.x, this.trackGoal.y, tv, window.innerWidth / Math.max(1, window.innerHeight)); yaw = m.yaw; pitch = m.pitch;
    }
    m.yaw = f.from.yaw + Math.atan2(Math.sin(yaw - f.from.yaw), Math.cos(yaw - f.from.yaw)) * e;
    m.pitch = f.from.pitch + (pitch - f.from.pitch) * e;
    if (k >= 1) {
      this.fly = null;
      // « bloque Vénus » : arrivé, l'objet reste au centre de l'écran
      if (f.lockAfter) {
        this.track = f.target; this.trackNdc = { obj: f.target, x: this.trackGoal ? this.trackGoal.x : 0, y: this.trackGoal ? this.trackGoal.y : 0 }; this.trackCenter = false;
        const zt = f.zoomTo || (f.wide && f.wide.z1);
        if (zt) this.manualZoom = this.zoomTarget = zt;
        return;
      }
      // arrivé : zoom automatique (option) sur les objets « grossissables », puis main libre
      const fit = this.target === f.target && f.target.fit && f.target.fit();
      if (fit && f.target.forceZoom) { this.manualZoom = THREE.MathUtils.clamp((this.baseFov() * D2R * 0.75) / fit, 1, this.maxZoom()); this.zoomTarget = this.manualZoom; }
    }
  }

  // « Monture motorisée » (2D manuel, zoomé à partir de ×4) : la vue compense la rotation du ciel,
  // et suit l'astre (Lune, planète) qui est au centre. Sans cela, à fort zoom, l'objet sort de l'écran
  // en quelques secondes et de nouvelles images de la Lune sont sans cesse demandées.
  siderealDrive() {
    const cur = (this._celQ || (this._celQ = new THREE.Quaternion())).setFromRotationMatrix(new THREE.Matrix4().extractRotation(this.sky.celestialMatrix));
    const bodies = this._bodyDirs || (this._bodyDirs = new Map());
    // (à partir du zoom ×4, ou dès qu'un objet recherché est atteint : il reste au centre si l'on zoome ensuite)
    // curseur de temps : le sol reste immobile (le ciel tourne autour des pôles), sauf si un objet est verrouillé
    const on = !this.ship && this.manual2d && !this.fly && !this.track && !(this.tours && this.tours.turn) && (this.cursorTime ? this.followSky : (this.zoom >= 4 || this.followSky)) && this.prevCelQ;
    if (on) {
      const m = this.head.mouse;
      const d = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(m.pitch, m.yaw, 0, 'YXZ'));
      let q = null;
      // astre au centre de la vue : on suit son propre mouvement
      for (const [key, b] of Object.entries(this.sky.bodies)) {
        const prev = bodies.get(key);
        if (!prev || key === 'Sun') continue;
        if (d.angleTo(prev) < Math.max(b.angRadius * 1.3, 2e-5)) { q = new THREE.Quaternion().setFromUnitVectors(prev, this.sky.localToWorldDir(b.local)); break; }
      }
      // sinon : les étoiles
      // (sur la Lune, sans zoom : le sol ne bouge pas, la Terre non plus)
      if (!q) q = state.mode === 'moon' && this.zoom < 4 ? new THREE.Quaternion() : cur.clone().multiply(this.prevCelQ.clone().invert());
      d.applyQuaternion(q);
      m.yaw = Math.atan2(-d.x, -d.z);
      m.pitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)), -1.55, 1.55);
    }
    this.prevCelQ = (this.prevCelQ || new THREE.Quaternion()).copy(cur);
    for (const [key, b] of Object.entries(this.sky.bodies)) bodies.set(key, (bodies.get(key) || new THREE.Vector3()).copy(this.sky.localToWorldDir(b.local)));
  }

  // vue depuis un vaisseau (balade Apollo 8), ou retour sur Terre (null)
  setShip(ship) {
    if (this.ship === ship) return;
    this.ship = ship; this.bodies.setShip(ship); this.issRange = null;
    this.fly = null; this.followSky = false; this.frameLock = null; this.prevCelQ = null; this._bodyDirs = null;
    this.applyState();
  }

  // efface le menu du casque (il ne réapparaît qu'après avoir relevé la tête)
  closeMenu() { this.menuOpen = false; this.menuHold = true; }
  shiftTime(ms) { this.simTime += ms; }
  siteName() { return (MOON_SITES[state.moonSite] || MOON_SITES.tranquility).name; }
  site() { return state.mode === 'moon' ? (MOON_SITES[state.moonSite] || MOON_SITES.tranquility) : { lat: state.lat, lon: state.lon }; }

  async init(progress = () => {}) {
    progress('Étoiles…');
    this.stars = await new Stars().load(BASE);
    progress('Constellations…');
    this.cons = await new Constellations().load(BASE, this.stars);
    progress('Ciel profond…');
    this.dso = await new DSO().load(BASE);
    this.photos = await new Photos().load(BASE).catch(() => null);
    this.hd = await new HdPhotos().load(BASE).catch(() => null);
    this.eso = await new EsoPhotos().load(BASE).catch(() => null);
    progress('Voie lactée…');
    this.milky = await buildMilkyWay(BASE);
    progress('Planètes…');
    this.bodies = new Bodies(BASE);
    this.bodies.sunR.onMsg = (m) => this.showToast && this.showToast(m, 5000);

    // --- scène du ciel ---
    this.skyRoot = new THREE.Group();
    this.skyScene.add(this.skyRoot);
    this.dome = buildSkyDome();
    this.skyRoot.add(this.dome);
    this.celestial = new THREE.Group();
    this.celestial.matrixAutoUpdate = false;
    this.skyRoot.add(this.celestial);
    // grilles graduées (heures / degrés), plus fines quand on zoome
    this.gridEqA = new AdaptiveGrid({ kind: 'eq', color: 0x3a6fb0, equatorColor: 0x5fa0ff, labelColor: '#9cc4ff' }); this.gridEq = this.gridEqA.group;
    this.ecl = eclipticLine();
    this.gridAzA = new AdaptiveGrid({ kind: 'az', color: 0x8a5a3a, equatorColor: 0xc08050, labelColor: '#f0c090' }); this.gridAz = this.gridAzA.group;
    this.skyRoot.add(this.gridAz);
    this.aurora = new Aurora();
    this.skyRoot.add(this.aurora.mesh);
    this.celestial.add(this.milky, ...(this.photos ? [this.photos.group] : []), ...(this.hd ? [this.hd.group] : []), ...(this.eso ? [this.eso.group] : []), this.dso.mesh, this.cons.art, this.gridEq, this.ecl, this.cons.lines, this.stars.points, this.bodies.group);

    // étiquettes célestes : 0 étoiles, 1 constellations, 2 galaxies, 3 nébuleuses/amas
    const items = [];
    this.starLabelIdx = [];
    for (const [i, name, mag] of this.stars.names) {
      if (mag > 5) continue;
      this.starLabelIdx.push([items.length, i]);
      this.labelOfStar = this.labelOfStar || new Map(); this.labelOfStar.set(name, items.length);
      items.push({ text: name, color: '#dde8ff', cat: 0, mag, pos: this.stars.pos(i), offset: [9, 0] });
    }
    for (const c of this.cons.data) items.push({ text: c.fr, color: '#7fb0ff', cat: 1, pos: c.local.clone().multiplyScalar(SKY_R * 0.97), offset: [-40, 0], size: 1.15 });
    for (const o of this.dso.list) (o.li = items.length), items.push({ text: o.name ? `${o.id} ${o.name}` : o.id, color: o.kind === 'galaxy' ? '#ffb0e0' : '#a0ffd8', cat: o.kind === 'galaxy' ? 2 : 3, pos: o.local.clone().multiplyScalar(SKY_R * 0.97), offset: [12, -12] });
    this.cultures = new CultureSky(this);
    this.celLabels = new LabelSet(items, { renderOrder: 9 });
    this.celestial.add(this.celLabels.mesh);
    // étoiles doubles
    this.binaries = new Binaries(this);
    this.celestial.add(this.binaries.group, this.binaries.labels.mesh);
    this.deep = new DeepStars(BASE, this.stars, this.binaries); // étoiles faibles, en zoomant
    this.celestial.add(this.deep.group);
    const prevRelief = this.stars.onRelief;
    this.stars.onRelief = () => {
      prevRelief && prevRelief();
      const p = new THREE.Vector3();
      for (const [li, si] of this.starLabelIdx) { this.stars.pos(si, p); this.celLabels.setPosRaw(li, p); }
      this.celLabels.geometry.attributes.aPos.needsUpdate = true;
    };

    // repère de l'objet verrouillé : une étoile trop faible pour être affichée reste visible
    this.spot = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)),
      new THREE.ShaderMaterial({
        uniforms: { uPx: skyUniforms.uPx },
        vertexShader: `uniform float uPx; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = 16.0 * uPx; }`,
        fragmentShader: `void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = exp(-r * r * 9.0) + 0.35 * exp(-r * r * 2.5); if (a < 0.01) discard; gl_FragColor = vec4(vec3(1.0, 0.97, 0.9) * a, 1.0); }`,
        transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
    this.spot.frustumCulled = false; this.spot.renderOrder = 9; this.spot.visible = false;
    this.skyRoot.add(this.spot);
    this.planes = new Aircraft();
    this.skyRoot.add(this.planes.group);
    this.moonFeat = new MoonFeatures(this);
    this.globe = new MoonGlobe(this);
    setTimeout(() => this.moonFeat.load(), 1500);
    this.sats = new Satellites();
    this.issModel = new IssModel();
    this.issPanel = new IssPanel(this);
    this.skyRoot.add(this.sats.group);
    this.sats.load().then(() => { this.sats.ready && this.skyRoot.add(this.sats.group); this.menu && this.menu.build(); if (this.voice) this.voice._index = null; if (this.allTargets && !this.allTargets.some((t) => t.kind === 'sat')) this.allTargets.push(...this.searchList('planets').filter((t) => t.kind === 'sat')); });

    // --- scène du monde ---
    this.earthGround = new EarthGround();
    this.realHorizon = new RealHorizon((m) => this.showToast && this.showToast(m, 2500));
    this.earthGround.group.add(this.realHorizon.group);
    this.worldScene.add(this.earthGround.group);
    this.cardinals = new Cardinals(); this.worldScene.add(this.cardinals.labels.mesh);
    this.worldScene.add(new THREE.AmbientLight(0xffffff, 0.0));

    // --- HUD ---
    this.menu = new VRMenu(this);
    this.menuRoot = new THREE.Group();
    this.menuRoot.add(this.menu.panel.mesh);
    this.hudScene.add(this.menuRoot);
    this.menuAlpha = 0; this.menuYaw = 0;
    this.menuTabPanel = new Panel(300, 120, 0.32);
    this.menuTabPanel.setItems([{ id: 'menu', x: 8, y: 8, w: 284, h: 104, label: '☰ Menu', size: 44, onClick: () => { this.menuOpen = true; } }]);
    this.menuTab = this.menuTabPanel.mesh;
    this.menuTab.visible = false;
    this.hudScene.add(this.menuTab);
    // casque, pendant une balade : petit panneau en baissant un peu la tête (arrêter, suivante, pause, son)
    this.tourPanel = new Panel(900, 300, 0.95);
    this.tourPanel.dwell = 1.0;
    this.tourPanelMesh = this.tourPanel.mesh;
    this.tourPanelMesh.visible = false;
    this.hudScene.add(this.tourPanelMesh);
    this.cursor = new Cursor();
    this.hudScene.add(this.cursor.mesh);
    this.arrow = new Arrow();
    this.hudScene.add(this.arrow.group);
    this.hover = new HoverMark();
    this.hudScene.add(this.hover.group);
    this.hoverClock = 0;
    this.raycaster = new THREE.Raycaster();

    // bandeau de messages (commandes vocales)
    this.toastCanvas = document.createElement('canvas'); this.toastCanvas.width = 1024; this.toastCanvas.height = 256;
    this.toastTex = new THREE.CanvasTexture(this.toastCanvas); this.toastTex.colorSpace = THREE.SRGBColorSpace;
    // plan de 0,9 × 0,225 m dont le haut est aligné sur l'ancien bandeau d'une ligne
    this.toast = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.225).translate(0, -0.0705, 0), new THREE.MeshBasicMaterial({ map: this.toastTex, transparent: true, depthTest: false, depthWrite: false }));
    this.toast.renderOrder = 95; this.toast.visible = false;
    this.hudScene.add(this.toast);
    this.toastUntil = 0;
    this.voice = new Voice(this, { onText: (t, ms) => this.showToast(t, ms) });
    this.crewChat = new CrewChat(this);

    onState((patch) => this.applyState(patch));
    this.applyState({});
    this.resize();
    progress('');
  }

  // décor lunaire : chargé d'avance peu après le lancement, il reste ainsi disponible même si une nouvelle
  // version est publiée entre-temps
  loadMoon() { return (this._moonMod ||= import('./moon/world.js').catch((e) => { this._moonMod = null; throw e; })); }

  async enterMode(mode) {
    if (mode === 'moon') {
      if (!this.moon) {
        let mod;
        try { mod = await this.loadMoon(); } catch (e) {
          // fichier disparu (nouvelle version publiée pendant que l'application était ouverte) ou réseau coupé
          let tried = 0; try { tried = +sessionStorage.getItem('sideris.moonReload') || 0; } catch (e2) { /* stockage indisponible */ }
          if (navigator.onLine !== false && Date.now() - tried > 60e3) {
            try { sessionStorage.setItem('sideris.moonReload', Date.now()); } catch (e2) { /* idem */ }
            this.showToast('Nouvelle version de Sideris : la page se recharge pour afficher la Lune…', 4000);
            setTimeout(() => { const u = new URL(location.href); u.searchParams.set('r', Date.now()); location.replace(u); }, 1200);
            return;
          }
          this.showToast('Le décor lunaire n’a pas pu être chargé (réseau ?). Retour sur Terre.', 6000);
          setState({ mode: 'earth' }); this.applyState({}); this.menu.build();
          return;
        }
        const { MoonWorld } = mod;
        this.moon = new MoonWorld(this);
        this.worldScene.add(this.moon.group);
        this.hudScene.add(this.moon.hud);
      }
      this.moon.group.visible = true; this.moon.hud.visible = true;
      this.moon.respawn();
      if (state.sunUpOnMoon) this.simTime = findLunarDaylight(new Date(this.simTime), this.site()).getTime();
      // un jour lunaire dure 29,5 jours : par défaut le temps y passe plus vite pour voir les ombres bouger
      if (state.moonTimeSpeed && state.moonTimeSpeed !== 1) {
        setState({ timeSpeed: state.moonTimeSpeed, paused: false });
        this.showToast(`Temps lunaire accéléré : ${state.moonTimeSpeed >= 86400 ? state.moonTimeSpeed / 86400 + ' j' : state.moonTimeSpeed / 3600 + ' h'} par seconde (menu Lune)`, 5000);
      }
    } else if (this.moon) {
      this.worldScene.environment = null;
      this.moon.group.visible = false; this.moon.hud.visible = false;
      if (this.moon.inRover) this.moon.exitRover(true);
    }
    this.applyState({});
    this.menu.build();
  }

  async switchMode(mode) {
    setState({ mode });
    if (mode === 'earth') { this.setNow(); setState({ timeSpeed: 1, paused: false }); }
    await this.enterMode(mode);
  }

  applyState() {
    const pr = Math.min(window.devicePixelRatio || 1, state.eco ? 1.5 : 2);
    if (this.renderer.getPixelRatio() !== pr) { this.renderer.setPixelRatio(pr); this.resize(); }
    const moon = state.mode === 'moon';
    // sol et relief s'affichent indépendamment (même transparence pour les deux)
    this._groundOn = !moon && !this.ship && (state.ground || state.hills !== false);
    this.earthGround.group.visible = this._groundOn && !this.groundLifted();
    this.earthGround.disk.visible = !!state.ground;
    const hills = state.hills !== false;
    // horizon réel (relief + bâtiments) et hauteur des yeux
    const eye = Math.max(0, state.eyeHeight ?? 1.7);
    this.earthGround.disk.position.y = -eye;
    this.earthGround.hills.visible = hills && !state.realHorizon;
    this.realHorizon.group.visible = hills && !!state.realHorizon;
    if (hills && state.realHorizon && !moon && this.toastCanvas) this.realHorizon.load(state.lat, state.lon, eye);
    this.applyLive();
    const lu = this.celLabels.uniforms;
    lu.uCatMag.value[2] = lu.uCatMag.value[3] = 7.6;
    // les éléments apparaissent / disparaissent en fondu (voir updateFades)
    this.fadeTarget = {
      constLines: state.constLines, constArt: state.constArt, constNames: state.constNames, starNames: state.starNames,
      gridEq: state.gridEq, gridAz: state.gridAz, ecliptic: state.ecliptic, milkyWay: state.milkyWay, dso: state.dso, dsoNames: state.dsoNames,
    };
    if (!this.fades) { this.fades = {}; for (const k in this.fadeTarget) this.fades[k] = this.fadeTarget[k] ? 1 : 0; this.updateFades(0); }
    this.syncRelief();
    skyUniforms.uSkyB.value = bortleToNl(state.bortle);
    skyUniforms.uAtmo.value = !moon && !this.ship && state.atmosphere ? 1 : 0;
    this.menu && this.menu.build();
  }

  // réglages rapides (aussi appelés pendant qu'on fait glisser un curseur, sans reconstruire les menus)
  applyLive() {
    const moon = state.mode === 'moon';
    skyUniforms.uSkyB.value = bortleToNl(state.bortle);
    skyUniforms.uStarSize.value = state.starSize ?? 0.7; skyUniforms.uStarBlur.value = state.starBlur ?? 1;
    skyUniforms.uPhotoB.value = state.photoBright ?? 1;
    uGroundA.value = state.groundAlpha ?? 1;
    if (this.realHorizon && this.realHorizon.bMat) this.realHorizon.bMat.opacity = uGroundA.value;
    // sans le sol (ou sol transparent), le ciel sous l'horizon est rendu comme au-dessus
    skyUniforms.uNoGround.value = !moon && !this.groundHides() ? 1 : 0;
    this.celLabels.uniforms.uCatMag.value[0] = state.starNameMag ?? STAR_NAME_MAGS[state.starNameLevel] ?? 2.5;
  }

  // sol retiré : objet verrouillé (sauf scène de balade avec paysage)
  groundLifted() { const o = this.heldObject(); return !!o && !o.keepGround; }

  // le sol cache-t-il ce qui est sous l'horizon ?
  // (objet verrouillé ou zoomé : le sol est retiré pendant ce temps, l'objet reste visible même sous l'horizon)
  groundHides() { return !this.ship && (state.mode === 'moon' || (state.ground && (state.groundAlpha ?? 1) >= 0.6 && !this.groundLifted())); }

  // fondu de 2 secondes pour les éléments qu'on affiche ou masque
  updateFades(dt) {
    const F = this.fades;
    // constellation demandée alors que lignes et dessins sont décochés : ses lignes seules
    if (this.cons.lineGeo && this.cons.art && !(this.tours && this.tours.tour && this.tours.tour.guide)) {
      const o = this.wanted(), want = o && o.kind === 'const' && !o.culture && !state.constLines && !state.constArt ? this.cons.data.findIndex((c) => c.fr === o.name) : -1;
      this.fadeTarget.constLines = state.constLines || want >= 0;
      if (want >= 0 && this.consOnly !== want) { this.consOnly = want; F.constLines = 0; this.cons.only(want); }
      else if (want < 0 && this.consOnly >= 0 && (state.constLines || F.constLines <= 0)) { this.consOnly = -1; this.cons.only(-1); }
    }
    for (const k in this.fadeTarget) F[k] = THREE.MathUtils.clamp(F[k] + (this.fadeTarget[k] ? 1 : -1) * dt / 2, 0, 1);
    const ease = (x) => x * x * (3 - 2 * x);
    const setGroup = (obj, f) => {
      obj.visible = f > 0;
      obj.traverse((o) => { if (o.material && o.material.opacity !== undefined) { if (o.userData.op0 === undefined) o.userData.op0 = o.material.opacity; o.material.opacity = o.userData.op0 * f; } });
    };
    // les tracés et dessins des constellations s'estompent entre les zooms ×20 et ×40
    const zc = 1 - THREE.MathUtils.smoothstep(this.zoom || 1, 20, 40);
    setGroup(this.cons.lines, ease(F.constLines) * zc);
    if (this.cultures) this.cultures.update(zc);
    this.cons.art.visible = F.constArt > 0 && zc > 0; this.cons.art.material.uniforms.uOpacity.value = ease(F.constArt) * 1.6 * zc;
    setGroup(this.gridEq, ease(F.gridEq)); setGroup(this.gridAz, ease(F.gridAz)); setGroup(this.ecl, ease(F.ecliptic));
    this.milky.visible = F.milkyWay > 0; this.milky.material.uniforms.uGain.value = ease(F.milkyWay);
    const lu = this.celLabels.uniforms.uCatOn.value;
    lu[0] = ease(F.starNames); lu[1] = ease(F.constNames) * zc; lu[2] = lu[3] = ease(F.dsoNames);
    const d = ease(F.dso);
    this.dso.uniforms.uKindOn.value = [d, d, d];
    this.dso.mesh.visible = d > 0 || this.dso.uniforms.uHi.value > 0;
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
  }

  // Zoom 100 % en 2D = taille réelle : l'écart angulaire entre les étoiles est celui du vrai ciel, pour un
  // téléphone tenu à ~30 cm de l'œil et un écran de PC ou de tablette Windows à ~50 cm.
  // Renvoie le zoom interne (relatif au champ state.fov) qui correspond à 100 %.
  // Champ vertical (degrés) au zoom interne 1. En 2D il est proportionnel à la hauteur de l'écran
  // (rapportée à son grand côté) : l'échelle (degrés par pixel) est la même en portrait et en paysage.
  baseFov() {
    if (state.stereo) return state.fov;
    const W = window.innerWidth || 1, H = window.innerHeight || 1;
    return 2 * Math.atan(Math.tan((state.fov * D2R) / 2) * (H / Math.max(W, H))) / D2R;
  }
  zoomUnit() {
    if (state.stereo) return 1;
    const ua = navigator.userAgent || '', coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    const small = Math.min(screen.width || 9999, screen.height || 9999) < 600;
    // taille physique d'un pixel CSS (mm) et distance de l'œil (mm)
    // téléphone : un pixel CSS vaut devicePixelRatio pixels physiques, à ≈ 425 pixels par pouce (S23 : 0,168 mm)
    const phoneMm = THREE.MathUtils.clamp(((window.devicePixelRatio || 2.8) * 25.4) / 425, 0.14, 0.2);
    const [mm, dist] = /Windows/.test(ua) ? [0.265, 500] : coarse && small ? [phoneMm, 300] : coarse ? [0.18, 400] : [0.265, 500];
    const halfH = (window.innerHeight * mm) / 2;
    return Math.max(0.5, Math.tan((this.baseFov() * D2R) / 2) / (halfH / dist));
  }
  // mètres sur la Lune par pixel d'écran, au centre du disque
  moonMetersPerPx() {
    const b = this.sky.bodies.Moon;
    return b ? (2 * Math.tan((this.baseFov() * D2R) / 2) / this.zoom / (window.innerHeight || 800)) * (b.distKm - 1737.4) * 1000 : Infinity;
  }
  // échelle affichée quand on regarde la Lune : barre d'une longueur ronde
  updateScale() {
    const el = this.scEl || (this.scEl = { box: document.getElementById('moonScale'), t: document.getElementById('moonScaleT'), bar: document.getElementById('moonScaleB') });
    if (!el.box) return;
    const m = this.moonMetersPerPx(), L = this.lroc;
    const on = state.mode === 'earth' && !state.stereo && !this.ship && L && L.inView && this.bodies.meshes.Moon.visible && 3474800 / m > 150;
    const d = on ? 'flex' : 'none'; if (el.box.style.display !== d) el.box.style.display = d;
    if (!on) return;
    let n = 10 ** Math.floor(Math.log10(130 * m));
    for (const k of [5, 2]) if (n * k <= 130 * m) { n *= k; break; }
    el.bar.style.width = `${(n / m).toFixed(1)}px`;
    const txt = n >= 1000 ? `${(n / 1000).toLocaleString('fr-FR')} km` : n >= 1 ? `${n} m` : `${Math.round(n * 100)} cm`;
    if (el.t.textContent !== txt) el.t.textContent = txt;
  }
  // Lune visée : jusqu'à voir les pixels des images (≈ 0,5 m) grands comme 10 pixels de l'écran, soit 5 cm par pixel d'écran
  maxZoom() {
    const z = 150000 * Math.max(1, this.zoomUnit()), b = this.sky.bodies.Moon;
    if (state.mode !== 'earth' || this.ship || !b || !this.lroc || !this.lroc.progress || !this.lroc.inView) return z;
    return Math.max(z, Math.tan((this.baseFov() * D2R) / 2) * 2 * (b.distKm - 1737) / (5e-5 * (window.innerHeight || 800)));
  }

  // zoom manuel. En 2D on peut dézoomer en dessous de 100 % (champ plus large) ; en passant 100 %,
  // le zoom marque un petit arrêt (cran) pour qu'on puisse s'y arrêter facilement.
  zoomBy(f) {
    const now = performance.now();
    const minZ = state.stereo ? 1 : 0.35;
    const old = this.target ? this.zoom : this.manualZoom;
    let z = THREE.MathUtils.clamp(old * f, minZ, this.maxZoom());
    // cran : 100 % (taille réelle) par défaut, réglable de 20 à 150 % (▸ Affichage)
    const one = this.zoomUnit() * (state.zoomStop ?? 100) / 100;
    if (this.detentUntil && now < this.detentUntil) z = one;
    else if ((old > one * 1.0001 && z < one) || (old < one * 0.9999 && z > one)) { z = one; this.detentUntil = now + 600; }
    this.manualZoom = z;
    this.zoomUser = true;
    if (this.target) this.userZoomed = true; // la cible reste suivie, mais c'est l'utilisateur qui règle le zoom
    this.zoomTarget = z;
  }

  // mode 2D : toucher un bouton du menu, ou un astre pour l'identifier
  handleTapAt({ x, y }) {
    const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    const rc = new THREE.Raycaster();
    this.hudCam.updateMatrixWorld();
    rc.setFromCamera(ndc, this.hudCam);
    const targets = [this.menu.panel.mesh, this.menuTab, ...(this.moon && state.mode === 'moon' ? this.moon.hudTargets() : [])].filter((m) => m.visible);
    const h = rc.intersectObjects(targets, false)[0];
    if (h && h.object.userData.panel) {
      const it = h.object.userData.panel.itemAt(h.uv);
      if (it) { it.onClick(); h.object.userData.panel.dirty = true; }
      return;
    }
    // un astre près de l'endroit touché ?
    this.skyCam.updateMatrixWorld();
    rc.setFromCamera(ndc, this.skyCam);
    const td = rc.ray.direction.clone().normalize();
    // voyage intergalactique : toucher une galaxie pour s'en approcher
    if (this.holeOn() && this.ship.pick) { const m = this.ship.pick(this.skyCam, x, y); if (m) this.tours.visitGalaxy(m); return; }
    let o = this.holeOn() || this.skyHidden(td) ? null : this.labelAt(x, y) || this.pickHover(td, 4);
    if (o && this.skyHidden(o.dir())) o = null;
    // clic : sélection (caractéristiques affichées) ; double-clic : verrouillage (la vue suit l'objet)
    const now = performance.now();
    const prev = this.lastTap;
    const dbl = prev && now - prev.t < 380 && Math.hypot(x - prev.x, y - prev.y) < 30;
    this.lastTap = { t: now, x, y };
    // objet verrouillé : un toucher n'importe où le libère ; sinon, toucher = sélection, double-toucher = verrouillage
    const held = this.heldObject();
    if (this.globe.on && !this.globe.hit(x, y, this.zoom) && !(this.tours && this.tours.tour)) { this.globe.quit(); return; } // à côté de la Lune : on quitte le globe
    if (this.globe.on) { // globe 3D : toucher nomme la formation, sans quitter le globe
      const f = this.pointedLunarFeature(td);
      if (f.t) this.showToast(`${f.t.name}${f.f.size ? ` · ${Math.round(f.f.size).toLocaleString('fr-FR')} km` : ''}`, 2500);
      return;
    }
    if (held) {
      this.releaseHold();
      this.showToast(`${held.name} déverrouillé`, 1500);
      this.lastTap = { t: now, x, y, released: true };
      return;
    }
    if (!dbl || prev.released) { this.selected = o; return; }
    if (o) {
      this.holdObject(o, false, true);
      this.showToast(`${o.name} verrouillé — touchez l'écran pour le libérer`, 3000);
    }
  }

  // nom (étiquette) d'une étoile, d'une galaxie ou d'une nébuleuse sous le doigt / la souris :
  // le nom est dessiné à côté de l'objet (en bas à droite pour le ciel profond), souvent plus visible que l'objet lui-même
  labelAt(x, y) {
    const L = this.celLabels; if (!L) return null;
    const on = L.uniforms.uCatOn.value, mm = L.uniforms.uCatMag.value;
    if (!this._lblCtx) { this._lblCtx = document.createElement('canvas').getContext('2d'); this._lblCtx.font = '600 23px system-ui, sans-serif'; this._lblW = new Map(); }
    const width = (t) => { let w = this._lblW.get(t); if (w === undefined) { w = (Math.ceil(this._lblCtx.measureText(t).width) + 8) * 0.62; this._lblW.set(t, w); } return w; };
    const rot = new THREE.Matrix4().extractRotation(this.celestial.matrixWorld);
    const v = new THREE.Vector3(), W = window.innerWidth, H = window.innerHeight;
    const hidden = (d) => this.groundHides() && d.y < -0.01;
    let best = null, bestD = Infinity;
    for (const o of this.hoverCandidates()) {
      let text, ox, oy, cat;
      if (o.kind === 'photo') continue;
      if (o.kind === 'dso') { if (!state.dso) continue; text = o.name.replace(' — ', ' '); ox = 12; oy = 12; cat = o.galaxy ? 2 : 3; }
      else { cat = 0; if (o.mag > mm[0]) continue; text = o.name; ox = 9; oy = 0; }
      if (on[cat] < 0.5) continue;
      v.copy(o.local).applyMatrix4(rot);
      if (hidden(v)) continue;
      v.multiplyScalar(100).project(this.skyCam);
      if (v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) continue;
      const sx = (v.x + 1) / 2 * W, sy = (1 - v.y) / 2 * H;
      const lx = sx + ox, ly = sy + oy, w = width(text), h = 34 * 0.62;
      if (x < lx - 3 || x > lx + w + 3 || y < ly - h / 2 - 3 || y > ly + h / 2 + 3) continue;
      const d = Math.abs(y - ly);
      if (d < bestD) { bestD = d; best = o; }
    }
    if (best && !best.dir) { const loc = best.local; best.dir = () => this.sky.localToWorldDir(loc); }
    return best;
  }

  // ---------- recherche ----------
  // sys : le « système » (planète et ses satellites) ; sinon la planète seule
  bodyTarget(name, sys = false) {
    return {
      name: sys ? `Système ${FR_NAMES[name]}` : FR_NAMES[name], kind: 'body', key: name, sys,
      dir: () => this.sky.bodies[name] ? this.sky.localToWorldDir(this.sky.bodies[name].local) : null,
      fit: () => {
        const b = this.sky.bodies[name]; if (!b) return null;
        if (name === 'Sun') return b.angRadius * 2 * ((this.sky.sunVis ?? 1) < 0.02 ? 2.6 : 1.35); // avec les protubérances (couronne pendant une éclipse totale)
        if (sys) {
          // planète et ses satellites : le zoom s'arrête quand ils occupent l'écran
          let m = b.angRadius * 6;
          for (const [k, pl] of Object.entries(MOON_OF)) { if (pl !== name || k === 'Iapetus') continue; const mb = this.sky.bodies[k]; if (mb) m = Math.max(m, mb.local.angleTo(b.local) * 2.3); }
          return Math.min(m, b.angRadius * 80);
        }
        if (name === 'Jupiter') return b.angRadius * 2 * 1.8;
        if (name === 'Saturn') return b.angRadius * 2 * 2.6;
        if (name === 'Moon' || name === 'Earth') return b.angRadius * 2 * 1.15;
        return b.angRadius * 2 * 1.6;
      },
      size: () => (this.sky.bodies[name] ? this.sky.bodies[name].angRadius : 0.01),
    };
  }

  starName(i, s) { const n = this.stars.names.find((x) => x[0] === i); return n && n[2] <= 3.2 ? n[1] : s.name; }
  searchList(cat) {
    const moon = state.mode === 'moon';
    if (cat === 'best') { // les incontournables
      const b = (n, label) => Object.assign(this.bodyTarget(n), label ? { label } : {});
      const dso = this.searchList('dso');
      const d = (id, label) => { const t = dso.find((x) => x.name.split(' ')[0] === id); return t && Object.assign({}, t, { label }); };
      return [b(moon ? 'Earth' : 'Moon'), Object.assign(this.bodyTarget('Jupiter', true), { label: 'Système Jupiter' }), b('Saturn', 'Saturne\net ses anneaux'), b('Mars'), b('Venus'),
        d('M31', "Galaxie\nd'Andromède"), d('M57', 'Anneau\nde la Lyre'), d('M42', "Nébuleuse\nd'Orion"), d('M45', 'Pléiades'), d('M51', 'Galaxie du\nTourbillon'),
        d('M13', "Amas d'Hercule"), d('M1', 'Nébuleuse\ndu Crabe'), d('M27', 'Nébuleuse\nde l\'Haltère'), d('M104', 'Galaxie\ndu Sombrero'), b('Sun'),
        ...(moon ? [] : this.searchList('planets').filter((t) => t.kind === 'sat' && t.isIss).map((t) => ({ ...t, label: 'Station\nspatiale ISS' })))].filter(Boolean);
    }
    if (cat === 'planets') {
      const names = ['Sun', moon ? 'Earth' : 'Moon', ...PLANETS, ...SATS];
      const l = names.map((n) => this.bodyTarget(n));
      for (const n of ['Jupiter', 'Saturn', 'Mars']) l.push(this.bodyTarget(n, true));
      if (!moon && this.sats.ready) {
        for (const nm of ['ISS', 'Tiangong', 'Hubble']) {
          const s = this.sats.find(nm);
          if (s) l.push({ ...this.satTarget(s), label: nm === 'ISS' ? 'Station spatiale ISS' : nm, alias: nm === 'ISS' ? 'Station spatiale internationale, International Space Station' : nm === 'Hubble' ? 'Télescope spatial Hubble' : 'Station spatiale chinoise' });
        }
      }
      return l;
    }
    if (cat === 'stars') {
      const bin = this.binaries, dbl = (i) => { const s = bin && bin.byIdx.get(i); return s ? { fit: () => bin.fit(i), radius: () => bin.markRadius(i), details: () => [`Étoile ${s.C ? 'triple' : 'double'} (${s.b})`, bin.info(i)], label: `${s.ia === i ? this.starName(i, s) : s.name + ' B'} (étoile ${s.C ? 'triple' : 'double'})`, alias: `${s.name}, ${s.name} B, étoile double ${s.name}` } : {}; };
      const more = bin ? bin.list.filter((s) => !this.stars.names.some((n) => n[0] === s.ia && n[2] <= 3.2)).map((s) => [s.ia, s.name, s.m[0]]) : [];
      return [...this.stars.names.filter((n) => n[2] <= 3.2), ...more].sort((a, b) => a[1].localeCompare(b[1], 'fr')).map(([i, name]) => ({
        name, kind: 'star', dir: () => this.sky.localToWorldDir(this.stars.dir(i)), fit: () => null, size: () => 0.004, ...dbl(i),
      }));
    }
    if (cat === 'dso') {
      const l = this.dso.list.map((o) => ({
        name: o.name ? `${o.id} ${o.name}` : o.id, label: o.name ? `${o.id}\n${o.name}` : o.id, kind: 'dso',
        dir: () => this.sky.localToWorldDir(o.local), fit: () => Math.max(o.angSize * 1.3, 2e-5), size: () => o.angSize / 2,
      }));
      // noms usuels absents du catalogue
      const EXTRA = { 'NGC 2244': 'Nébuleuse de la Rosette', 'IC 1805': 'Nébuleuse du Cœur', 'IC 1848': "Nébuleuse de l'Âme", 'NGC 7000': "Nébuleuse de l'Amérique du Nord", 'IC 5070': 'Nébuleuse du Pélican',
        "NGC 6357": "Nébuleuse du Homard", "NGC 3132": "Eight-Burst, Eight-Burst Nebula", "NGC 3372": "Eta Carinae", "NGC 2392": "Nébuleuse du Clown", "M17": "Nébuleuse du Cygne, Nébuleuse du Fer à cheval", "NGC 7293": "Œil de Dieu", "NGC 2264": "Sapin de Noël", "NGC 6188": "Rim Nebula", "NGC 2736": "Pencil Nebula, Rayon de Herschel", "M73": "4 Star asterism", "M77": "Cetus A", "M94": "Cat's Eye Galaxy", "M102": "Spindle", "NGC 40": "Bow-Tie nebula", "NGC 1555": "Hind's Nebula", "NGC 2174": "Monkey Head Nebula", "NGC 2261": "Hubble's Nebula", "NGC 2685": "Helix Galaxy", "NGC 3115": "Spindle Galaxy", "NGC 3532": "Wishing Well Cluster", "NGC 3561": "the Guitar", "NGC 3766": "Pearl Cluster", "NGC 3918": "Blue Planetary", "NGC 4490": "Cocoon Galaxy", "NGC 4567": "Butterfly Galaxies", "NGC 4651": "Umbrella Galaxy", "NGC 4755": "Herschel's Jewel Box", "NGC 6087": "S Nor Cluster", "NGC 6309": "Box Nebula", "NGC 6369": "Little Ghost Nebula", "NGC 6445": "Little Gem", "NGC 6537": "Red Spider Nebula", "NGC 6741": "Phantom Streak Nebula", "NGC 6818": "Little Gem Nebula", "NGC 6822": "Barnard's Galaxy", "NGC 6905": "Blue Flash Nebula", "IC 2220": "Toby Jug Nebula", "IC 2574": "Coddington's Nebula" };
      // objets connus seulement par leurs photos (IC 434 Tête de Cheval, Sharpless, Barnard…)
      if (this.photos && this.photos.tiles) {
        const byId = new Map(); this.dso.list.forEach((x, i) => { byId.set(x.id.toLowerCase(), l[i]); if (x.ngc) byId.set(x.ngc.toLowerCase(), l[i]); });
        const groups = new Map();
        for (const t of this.photos.tiles) { if (!t.n) continue; if (!groups.has(t.n)) groups.set(t.n, []); groups.get(t.n).push(t); }
        for (const [n, ts] of groups) {
          const [id, nm] = n.split(' — ');
          const ex = byId.get(id.toLowerCase());
          if (ex) {
            // déjà au catalogue : on lui donne le nom usuel de la photo s'il n'en a pas
            if (nm && !ex.name.toLowerCase().includes(nm.toLowerCase())) { if (ex.name === id) { ex.name = `${id} ${nm}`; ex.label = `${id}\n${nm}`; } else ex.alias = nm; }
            continue;
          }
          let c = ts.reduce((a, t) => a.add(t.center), new THREE.Vector3()).normalize();
          let r = Math.max(...ts.map((t) => t.center.angleTo(c) + t.radius));
          // la photo d'IC 434 couvre 2,4° : on vise la Tête de Cheval elle-même (Barnard 33)
          if (id === 'IC 434') { c = radecToLocal(85.245, -2.46); r = 0.14 * D2R; }
          l.push({ name: nm ? `${id} ${nm}` : id, label: nm ? `${id}\n${nm}` : id, kind: 'dso', photo: true,
            dir: () => this.sky.localToWorldDir(c), fit: () => Math.max(r * 2 * 1.1, 2e-5), size: () => r });
        }
      }
      // objets des photos haute définition : disques, jets, objets étranges…
      if (this.hd) for (const o of this.hd.list) {
        if (!o.name) continue;
        const ex = /^(NGC|IC|M) ?\d+$/.test(o.name) && l.find((x) => x.name === o.name || x.name.startsWith(o.name + ' '));
        if (ex) { ex.fit = () => o.r * 2.1; ex.dir = () => this.sky.localToWorldDir(o.dir); if (o.alias) ex.alias = ex.alias ? `${ex.alias}, ${o.alias}` : o.alias; continue; }
        l.push({ name: o.name, label: o.name, alias: o.alias, kind: 'dso', photo: true, details: () => [o.info],
          dir: () => this.sky.localToWorldDir(o.dir), fit: () => Math.max(o.r * 2.1, 4e-6), size: () => o.r });
      }
      // archive de l'ESO : objets qui n'étaient pas encore dans la recherche
      if (this.eso) {
        for (const p of this.eso.list) if (p.auto > 1 && p.name) { // cadrage sur la photo montrée en premier
          const x = l.find((x) => x.name === p.name || x.name.startsWith(p.name + ' ')); if (x && !(p.auto < 3 && this.hd && this.hd.list.some((h) => h.s !== 'eso' && !h.tour && h.dir.angleTo(p.dir) < h.r))) { x.fit = () => p.r * 2.1; x.dir = () => this.sky.localToWorldDir(p.dir); }
        }
        const have = new Set(l.flatMap((x) => [x.name, x.name.split(' ').slice(0, 2).join(' '), x.name.split(' ')[0]]));
        for (const p of this.eso.list) {
          if (!p.name || !p.auto || have.has(p.name)) continue; have.add(p.name);
          const best = this.eso.list.filter((q) => q.name === p.name && q.auto).sort((a, b) => b.big - a.big || b.w - a.w)[0];
          l.push({ name: p.name, label: p.name, kind: 'dso', photo: true, details: () => [best.title], dir: () => this.sky.localToWorldDir(best.dir), fit: () => best.r * 2.1, size: () => best.r });
        }
      }
      for (const x of l) { const w = x.name.split(' '), al = EXTRA[w.slice(0, 2).join(' ')] || EXTRA[w[0]]; if (al && !x.name.includes(al)) x.alias = x.alias ? `${x.alias}, ${al}` : al; }
      return l;
    }
    return [...this.cons.data].sort((a, b) => a.fr.localeCompare(b.fr, 'fr')).map((c) => ({
      name: c.fr, kind: 'const', dir: () => this.sky.localToWorldDir(this.consFit(c) ? c._cen : c.local), fit: () => this.consFit(c), size: () => 0.15,
    }));
  }

  setTarget(t) {
    if (t) this.showcase = null;
    this.target = t; this.locked = false; this.userZoomed = false; this.foundT = 0;
    if (t) this.flyTo(t); else this.fly = null;
    this.menu.build();
  }
  // ---------- élément bloqué (voix : « bloque l'élément pointé », « zoome sur l'élément bloqué », « dézoome ») ----------
  // en 2D manuel : il reste à sa place sur l'écran (this.track) ; avec les capteurs : il reste au centre (this.holdObj)
  // boutons du panneau de balade (casque) : regard fixé ou toucher
  tourPanelItems() {
    const tr = this.tours, v = this.voice;
    const cmd = (ph) => () => { v && v.handle([ph]); this.tpClock = 1; };
    const playing = tr && tr.playing && !tr.paused;
    const muted = !!state.muted;
    const vol = Math.round((state.volume ?? 1) * 100);
    return [
      { id: 'stop', x: 10, y: 10, w: 214, h: 130, label: '✖ Arrêter\nla balade', size: 34, onClick: () => { tr.stop(); this.showToast('Fin de la balade', 1500); } },
      { id: 'prev', x: 232, y: 10, w: 214, h: 130, label: '⏮ Étape\nprécédente', size: 34, repeat: false, onClick: () => tr.go(Math.max(0, tr.i - 1)) },
      { id: 'next', x: 454, y: 10, w: 214, h: 130, label: '⏭ Étape\nsuivante', size: 34, repeat: false, onClick: () => tr.next() },
      { id: 'play', x: 676, y: 10, w: 214, h: 130, label: playing ? '⏸ Pause' : '▶ Reprendre', size: 34, onClick: () => (playing ? tr.pause() : tr.resume()) },
      { id: 'mute', x: 10, y: 160, w: 214, h: 130, label: muted ? '🔊 Remettre\nle son' : '🔇 Couper\nle son', size: 34, active: muted, onClick: cmd(muted ? 'remets le son' : 'coupe le son') },
      { id: 'vdn', x: 232, y: 160, w: 214, h: 130, label: `🔉 Moins\nfort (${vol} %)`, size: 34, repeat: true, onClick: cmd('baisse le son') },
      { id: 'vup', x: 454, y: 160, w: 214, h: 130, label: '🔊 Plus\nfort', size: 34, repeat: true, onClick: cmd('monte le son') },
      { id: 'menu', x: 676, y: 160, w: 214, h: 130, label: '☰ Menu', size: 40, onClick: () => { this.fullMenu = true; this.menuAlpha = 0; this.menuYaw = this.tpYaw; } },
    ];
  }
  // direction visée : le pointeur (souris, doigt) en 2D manuel, sinon le centre de la vue
  aimDir() { return this.pointerDir() || new THREE.Vector3(0, 0, -1).applyQuaternion(this.qView); }
  // ---------------- photos de l'ESO ----------------
  updateEso(dt, V, fovRad, viewportH, minPx) {
    this.fovNow = fovRad * minPx / viewportH;
    const E = this.eso, tour = this.tours && this.tours.tour, o = this.wanted(), wd = o && (o.kind === 'dso' || o.kind === 'photo') && o.dir && o.dir();
    const inv = new THREE.Matrix4().extractRotation(this.sky.celestialMatrix).invert(), focus = wd ? wd.clone().applyMatrix4(inv).normalize() : null;
    if (E.pin && (!focus || focus.angleTo(E.pin.dir) > 1e-3)) E.pin = null; // autre objet verrouillé, ou déverrouillage
    const on = state.hdPhotos !== false && !this.ship && !(tour && tour.hd && !tour.src && !E.pin) ? (this.fades.dso || (focus ? 1 : 0)) * this.binFade : 0;
    // les photos de Hubble, James Webb, Euclid… choisies une par une restent prioritaires à leur place
    const other = !tour || !tour.src ? (this.hd ? this.hd.list.filter((h) => h.s !== 'eso' && !h.tour && h.dir.angleTo(V) < fovRad + h.r) : []) : [];
    const small = (h) => 2 * h.r / fovRad * viewportH;
    E.update(dt, { viewDirLocal: V, fovRad, viewportH, minPx, on, focus,
      busyAt: (p) => !(p.auto === 3 && 2 * p.r < this.fovNow * 2.5) && (other.some((h) => focus && h.dir.angleTo(focus) < h.r * 1.05 && E.holds(p, focus)) || other.some((h) => small(h) > 150 && h.dir.angleTo(p.dir) < (h.r + p.r) * 0.8 && (p.r < h.r * 3))) });
  }
  // photos de l'ESO du lieu regardé : liste gardée pendant qu'on les parcourt
  esoHere() {
    const E = this.eso; if (!E || state.hdPhotos === false || this.ship || state.mode === 'moon') return null;
    if (E.pin && this.esoList && this.esoList.includes(E.pin)) return this.esoList;
    const V = new THREE.Vector3(0, 0, -1).applyQuaternion(this.qView), o = this.wanted(), d = (o && o.kind === 'dso' && o.dir && o.dir()) || V;
    const L = d.clone().applyMatrix4(new THREE.Matrix4().extractRotation(this.sky.celestialMatrix).invert()).normalize();
    const f = this.fovNow || 1; // (ni les vues très larges, ni les détails invisibles à ce zoom)
    return (this.esoList = E.at(L).filter((p) => 2 * p.r < f * 8 && 2 * p.r > f / 25));
  }
  photoStep(k) {
    const l = this.esoHere(), E = this.eso; if (!l || !l.length) return null;
    const cur = E.pin || E.main, i = l.indexOf(cur), p = l[i < 0 ? 0 : (i + k + l.length) % l.length];
    this.showPhoto(p); this.esoList = l; return p;
  }
  showPhoto(p, fit = true) {
    const t = { name: p.name || p.title, label: p.name || p.title, kind: 'dso', photo: true, details: () => [p.title, `📷 ${p.credit}`],
      dir: () => this.sky.localToWorldDir(p.dir), fit: () => p.r * 2.15, size: () => p.r };
    this.holdObject(t, fit); this.eso.pin = p;
  }
  photoBar() {
    const b = this.pbEl || (this.pbEl = document.getElementById('photoBar')); if (!b) return;
    const tour = this.tours && this.tours.tour, now = performance.now(); if (now - (this.pbT || 0) < 250) return; this.pbT = now;
    const E = this.eso, l = !tour && !state.stereo && E && (E.main || this.hd && this.hd.credit) ? this.esoHere() : null, on = !!(l && l.length && (l.length > 1 || E.main));
    b.style.display = on ? 'flex' : 'none'; if (!on) return;
    const i = l.indexOf(E.pin || E.main), p = l[i], tx = p ? `${l.length > 1 ? `${i + 1}/${l.length} · ` : ''}${p.title}` : `${l.length} photo${l.length > 1 ? 's' : ''} de l'ESO ici`;
    const sp = b.querySelector('span'); if (sp.textContent !== tx) sp.textContent = tx;
    b.querySelectorAll('button').forEach((x) => { x.style.display = l.length > 1 || !p ? '' : 'none'; });
    if (!b.dataset.ok) { b.dataset.ok = 1; const [u, v] = b.querySelectorAll('button'); u.onclick = () => this.photoStep(-1); v.onclick = () => this.photoStep(1); }
  }
  // départ d'une balade « de proche en proche » : objet verrouillé, sinon dernier endroit pointé, sinon centre de la vue
  restDir() {
    const h = this.heldObject(), d = h && h.dir && h.dir(); if (d) return d.clone();
    const n = this.pointerNdc; if (this.restNdc) this.pointerNdc = this.restNdc;
    const v = this.aimDir(); this.pointerNdc = n; return v;
  }
  // constellation visée (limites officielles de l'UAI) : { fr, la }
  pointedConstellation(dir = this.aimDir()) {
    const loc = dir.clone().applyMatrix4(new THREE.Matrix4().extractRotation(this.sky.celestialMatrix).invert());
    const x = loc.x, y = -loc.z, z = loc.y; // local céleste -> équatorial J2000
    const ra = ((Math.atan2(y, x) / D2R + 360) % 360) / 15, dec = Math.asin(Math.max(-1, Math.min(1, z))) / D2R;
    const c = A.Constellation(ra, dec);
    const d = (this.cons && this.cons.data || []).find((k) => k.abbr === c.symbol);
    return { fr: d ? d.fr : c.name, la: d ? d.la : c.name, below: this.groundHides() && dir.y < -0.02 };
  }
  // formation lunaire visée : rayon de visée -> point de la Lune affichée -> latitude, longitude
  pointedLunarFeature(dir = this.aimDir()) {
    if (state.mode !== 'earth') return { err: 'Depuis la Lune, je ne peux pas nommer les cratères.' };
    const mf = this.moonFeat, mesh = this.bodies && this.bodies.meshes.Moon, b = this.sky.bodies.Moon;
    if (!mf || !mf.ready) { mf && mf.load(); return { err: 'La liste des cratères se charge, redemandez dans un instant.' }; }
    if (!mesh || !b) return { err: 'La Lune n\'est pas affichée.' };
    const d = dir.clone().applyMatrix4(new THREE.Matrix4().extractRotation(this.sky.celestialMatrix).invert()).normalize();
    const C = new THREE.Vector3().setFromMatrixPosition(mesh.matrix), R = new THREE.Vector3().setFromMatrixScale(mesh.matrix).x;
    const tc = C.dot(d), h2 = R * R - (C.lengthSq() - tc * tc);
    if (h2 < 0 || tc < 0) return { err: 'Le pointeur n\'est pas sur la Lune.' };
    const P = d.multiplyScalar(tc - Math.sqrt(h2)).applyMatrix4(mesh.matrix.clone().invert()).normalize();
    const lat = Math.asin(P.y) / D2R, lon = Math.atan2(-P.z, P.x) / D2R;
    // taille minimale selon le champ visible (km) : on nomme ce qui se voit à ce zoom
    const fieldKm = (this.baseFov() * D2R / this.zoom) / b.angRadius * MOON_R_KM;
    const hit = mf.at(lat, lon, Math.min(60, fieldKm / 25));
    return hit ? { ...hit, t: mf.target(hit.f), lat, lon } : { err: 'Je ne trouve pas de formation nommée ici.' };
  }
  pointedObject() { return this.hoverObj || this.selected || this.pickHover(null, 4); }
  // cadrage d'un objet pour « zoom sur… » : celui de la recherche ; pour un objet pointé ou verrouillé
  // (qui n'en a pas toujours), on retrouve l'objet de la recherche au même endroit du ciel
  // constellation : taille angulaire de l'ensemble de ses tracés (pour la voir en entier)
  consFit(c) {
    if (c._fit && c._fitEpoch === this.stars.epoch) return c._fit;
    c._fitEpoch = this.stars.epoch; // (mouvement propre : à refaire à une autre époque)
    const st = this.stars, ds = [];
    for (const l of c.lines || []) for (const hp of l) { const i = st.hipIndex.get(hp); if (i !== undefined) ds.push(st.dir(i).clone()); }
    if (!ds.length) return null;
    // centre : milieu des extrêmes (cercle englobant approché), puis rayon
    let cen = ds.reduce((a, d) => a.add(d), new THREE.Vector3()).normalize();
    for (let it = 0; it < 30; it++) { let far = ds[0], fa = -1; for (const d of ds) { const a = d.angleTo(cen); if (a > fa) { fa = a; far = d; } } cen.lerp(far, 0.08 / (1 + it * 0.3)).normalize(); }
    let r = 0; for (const d of ds) r = Math.max(r, d.angleTo(cen));
    c._cen = cen;
    c._fit = r * 2 * 1.08;
    return c._fit;
  }
  fitOf(o) {
    if (o.kind === 'const' && !o.fit) { const t = (this.allTargets || []).find((x) => x.kind === 'const' && x.name === o.name); if (t) return t.fit(); }
    if (o.fit) { const f = o.fit(); if (f) return f; }
    const d = o.dir && o.dir(); if (!d) return null;
    let best = null, ba = 5e-5;
    for (const t of this.allTargets || []) {
      if (!t.fit || t.kind === 'const' || t.kind === 'star') continue;
      const td = t.dir && t.dir(); if (!td) continue;
      const a = td.angleTo(d); if (a < ba) { ba = a; best = t; }
    }
    return best ? best.fit() : null;
  }
  // un objet de recherche (bodyTarget…) n'a pas toujours ce qu'il faut pour l'étiquette : on complète
  asHover(t) {
    if (t.details && t.radius) return t;
    return { ...t, details: () => [], radius: () => (t.size ? t.size() : 0) };
  }
  // « cherche X » : avec les capteurs, une flèche indique l'objet (jusqu'à « fin de recherche ») ;
  // sans capteurs, la vue va sur l'objet et le verrouille au centre
  search(t) {
    if (!t) return null;
    if (t.kind === 'sat') this.locateSat(t.name);
    t = { ...t, found: false };
    if (this.manual2d) { this.holdObject(t); this.lockFromSearch = true; return 'lock'; }
    this.releaseHold(true);
    this.setTarget(t);
    return 'arrow';
  }
  stopSearch() {
    const had = !!this.target || !!this.lockFromSearch;
    this.setTarget(null); this.showcase = null;
    if (this.lockFromSearch) this.releaseHold();
    return had;
  }
  // Verrouiller un objet : il vient au centre de l'écran et y reste (le zoom ne change pas).
  // Avec les capteurs (téléphone), on passe en mode manuel ; le mode d'avant revient au déverrouillage.
  // En casque, l'objet est tenu au centre. zoomFit : on zoome ensuite jusqu'à ce qu'il occupe l'écran
  // (« zoom sur Mars ») ; au déverrouillage, on revient au zoom d'avant.
  holdObject(o, zoomFit = false, inPlace = false) {
    if (o && o.kind === 'sat') this.locateSat(o.name);
    if (this.globe && this.globe.on) {
      if (o && o.kind === 'crater') { // globe 3D : il tourne jusqu'à la formation, face cachée comprise
        this.globe.goTo(o.feature);
        if (zoomFit) this.manualZoom = this.zoomTarget = THREE.MathUtils.clamp((this.baseFov() * D2R * 0.75) / this.fitOf(o), 1, this.maxZoom());
        return true;
      }
      if (!o || o.key !== 'Moon') this.globe.stop();
    }
    if (o && o.kind === 'crater' && (state.mode !== 'earth' || !o.facing())) return false;
    if (!o || !o.dir || !o.dir()) return false;
    this.zoomUser = false; // zoom commandé par l'application : l'objet reste la référence
    // objet venu de la recherche : on retrouve son étiquette dans le ciel (pour ne pas afficher son nom deux fois)
    if (o.li === undefined && o.kind !== 'body') {
      const loc = o.dir().clone().applyMatrix4(new THREE.Matrix4().extractRotation(this.sky.celestialMatrix).invert()).normalize();
      const c = this.hoverCandidates().find((c) => c.local && c.li !== undefined && c.li >= 0 && c.local.angleTo(loc) < 3e-5);
      if (c) o = { ...o, li: c.li, details: o.details || c.details, radius: o.radius || c.radius };
    }
    o = this.asHover(o);
    if (this.target) this.setTarget(null);
    this.showcase = null; this.lockFromSearch = false;
    let zFit = null;
    if (zoomFit) {
      const f = this.fitOf(o);
      const ang = f && f > 1e-7 ? f : 0;
      // (constellation : elle doit tenir aussi en largeur, écran en portrait)
      const asp = o.kind === 'const' ? Math.min(1, window.innerWidth / Math.max(1, window.innerHeight)) : 1;
      zFit = ang ? THREE.MathUtils.clamp((this.baseFov() * D2R * 0.75 * asp) / ang, 0.35, this.maxZoom()) : Math.min(this.maxZoom(), this.manualZoom * 8);
      if (this.lockZoom0 == null) this.lockZoom0 = this.manualZoom;
    }
    // « zoom sur l'ISS » (écran du téléphone ou du PC) : écran partagé avec deux cartes
    this.issSplit = !!(zoomFit && !state.stereo && this.isIssObj(o));
    if (this.issSplit) { const lay = IssPanel.layout(); if (zFit) zFit *= lay.scale; this.trackGoal = lay.ndc; } else this.trackGoal = null;
    // casque ou capteurs : l'objet vient devant le regard, puis la tête garde la main (voir updateZoomAndView)
    if (state.stereo || state.sensors2d) {
      // casque : champ plus étroit qu'un écran, on cadre un peu plus large
      if (zFit && state.stereo) zFit = Math.max(0.35, zFit * 0.7);
      this.holdObj = o; this.track = null; this.holdOff = null; this.fly = null;
      if (zFit) this.manualZoom = this.zoomTarget = zFit;
      return true;
    }
    this.holdObj = null; this.selected = o; this.fly = null;
    // déjà à l'écran : il glisse jusqu'au centre ; sinon la vue tourne jusqu'à lui
    this.skyCam.updateMatrixWorld();
    const v = o.dir().clone().multiplyScalar(100).project(this.skyCam);
    if (v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1) {
      this.track = o; this.trackNdc = null; this.trackCenter = !inPlace;
      if (zFit) this.manualZoom = this.zoomTarget = zFit;
    } else {
      this.track = null;
      const m = this.head.mouse, d = o.dir();
      const ang = new THREE.Vector3(0, 0, -1).applyQuaternion(this.qView).angleTo(d);
      this.fly = { t: 0, dur: THREE.MathUtils.clamp(0.7 + ang * 0.9, 0.8, 3), from: { yaw: m.yaw, pitch: m.pitch }, target: o, lockAfter: true, zoomTo: zFit };
      // objet éloigné : on dézoome d'abord (les deux régions visibles), on traverse, puis on rezoome à l'arrivée
      const zw = THREE.MathUtils.clamp((this.baseFov() * D2R * 0.9) / Math.max(ang, 0.05), 0.3, 1.2);
      if (zw < this.manualZoom * 0.7) {
        this.fly.wide = { pre: THREE.MathUtils.clamp(0.4 * Math.log(this.manualZoom / zw), 0.5, 1.6), z1: zFit || this.manualZoom };
        this.manualZoom = this.zoomTarget = zw;
      }
    }
    return true;
  }
  // pourquoi une formation lunaire ne peut pas être montrée
  craterWhy(t) {
    const nm = (t.label || t.name);
    if (state.mode !== 'earth') return `${nm} : disponible seulement depuis la Terre.`;
    if (!t.facing()) return `${nm} est sur la face cachée de la Lune : ouvrez le globe 3D (clic droit sur la Lune) pour y aller.`;
    return `${nm} n'est pas visible en ce moment.`;
  }
  releaseHold(quiet = false) {
    const had = !!(this.holdObj || this.track || (this.fly && this.fly.lockAfter));
    this.holdObj = null; this.holdOff = null; this.track = null; this.trackNdc = null; this.trackCenter = false; this.lockFromSearch = false;
    this.issSplit = false; this.trackGoal = null;
    if (had) this.returnBlend = 1.5;
    if (this.fly && this.fly.lockAfter) this.fly = null;
    // verrouillage venu d'un « zoom sur… » : retour au zoom d'avant
    if (this.lockZoom0 != null) { this.manualZoom = this.zoomTarget = this.lockZoom0; this.lockZoom0 = null; }
    if (this.prevSensors !== undefined) { const p = this.prevSensors; this.prevSensors = undefined; if (p !== state.sensors2d) setState({ sensors2d: p }); }
    if (had && !quiet) this.menu && this.menu.build();
    return had;
  }
  heldObject() { return this.holdObj || this.track || (this.fly && this.fly.lockAfter ? this.fly.target : null) || null; }
  // objet verrouillé : forcément visible (étoile trop faible, type d'objet masqué) et très lumineux (photo, dessin)
  // (objet cherché, verrouillé ou zoomé : montré même si sa catégorie est décochée dans Affichage, lui seul, et le temps de l'opération)
  wanted() { return (state.mode === 'earth' || state.mode === 'moon') && !this.holeOn() ? this.heldObject() || this.target || null : null; }
  // astre à montrer en relief dans le casque : celui qui est verrouillé ou zoomé, sinon le plus gros à l'écran
  reliefBody(fovRad) {
    const o = this.wanted(), B = this.sky.bodies, min = 0.02 / this.zoom;
    if (o && o.kind === 'body') return o.key !== 'Sun' && B[o.key] ? o.key : null;
    const V = new THREE.Vector3(0, 0, -1).applyQuaternion(this.qView);
    let best = null;
    for (const k in this.bodies.meshes) {
      const b = B[k];
      if (b && b.angRadius > min * 2 && this.bodies.meshes[k].visible && (!best || b.angRadius > B[best].angRadius) && this.sky.localToWorldDir(b.local).angleTo(V) < fovRad * 0.7 + b.angRadius) best = k;
    }
    return best;
  }
  updateSpot() {
    const o = this.wanted();
    const d = o && o.dir && o.dir();
    const ds = o && (o.kind === 'dso' || o.kind === 'photo');
    this.spot.visible = !!(d && o.kind === 'star');
    if (this.binaries && this.binaries.active && this.spot.visible && d.angleTo(this.sky.localToWorldDir(this.binaries.active.c)) < 1e-4) this.spot.visible = false; // les deux étoiles sont déjà dessinées
    if (this.spot.visible) { this.spot.position.copy(d).multiplyScalar(SKY_R * 0.97); this.spot.updateMatrixWorld(); }
    const local = d && ds ? d.clone().applyMatrix4(new THREE.Matrix4().extractRotation(this.sky.celestialMatrix).invert()).normalize() : null;
    const U = this.dso.uniforms;
    U.uHi.value = local ? 1 : 0;
    if (local) U.uHiDir.value.copy(local);
    const mine = this.wantPhoto = local ? (t) => (o.kind === 'photo' ? t.n === o.name : t.center.angleTo(local) < t.radius * 1.05 + 0.002) : null;
    this.wantHd = local ? (h) => h.dir.angleTo(local) < h.r * 1.05 + 0.002 : null;
    if (this.photos) for (const t of this.photos.tiles) {
      if (!t.mesh) continue;
      t.mesh.material.uniforms.uHi.value = mine && mine(t) ? 1 : 0;
    }
  }
  // états affichés sous les cases Satellites et Avions
  satsNote() {
    if (!this.sats.ready) return `Satellites : ${this.sats.status}`;
    if (this.satHide === 'date') return 'Masqués : seulement à moins d’un mois de la date actuelle (bouton Maintenant).';
    if (this.satHide === 'fast') return 'Masqués pendant que le temps défile vite.';
    const up = this.sats.nUp ?? 0, lit = this.sats.nLit ?? 0, vis = this.sats.nVis ?? 0;
    const sl = this.sats.groups.starlink;
    const slTxt = !state.starlink ? '' : sl === 'loading' || sl === undefined ? ' Starlink : chargement…' : sl === 'error' ? ' Starlink : données indisponibles.' : '';
    return `${this.sats.list.length - (typeof sl === 'number' ? sl : 0)} satellites brillants${typeof sl === 'number' && state.starlink ? ` + ${sl} Starlink` : ''} (CelesTrak) : ${up} au-dessus de l'horizon, ${lit} éclairés par le Soleil, ${vis} visibles à l'œil nu en ce moment (assez brillants pour la magnitude limite du ciel : pollution, Lune, crépuscule, comme les étoiles). Le soir et le matin, peu après le coucher ou avant le lever du Soleil, il y en a le plus.${slTxt}`;
  }
  planesNote() {
    if (!this.planes.live) return 'Masqués : seulement à l’heure actuelle (bouton Maintenant).';
    if (!this.planes.polls) return 'Recherche des avions…';
    return this.planes.errors ? `Aucune source ne répond — ${this.planes.errors.join(' ; ')}` : this.planes.status;
  }
  // « zoom » / « dézoome » seuls : un pas fixe (réglable dans Affichage)
  stepZoom(sign) {
    const f = Math.pow(Math.max(1.05, state.zoomStep || 2), sign);
    return this.setZoomAt(this.manualZoom * f);
  }
  // oriente la vue (2D manuel) pour que la direction d tombe au point (nx, ny) de l'écran, au zoom actuel
  aimAt(d, nx, ny, tanV, asp) {
    const m = this.head.mouse;
    // Orientation calculée exactement (pas d'itérations, donc pas d'emballement aux grands champs) :
    // direction voulue dans le repère caméra a = (x·tanV·asp, y·tanV, −1) ; vue = Ry(yaw)·Rx(pitch)
    const a = new THREE.Vector3(nx * tanV * asp, ny * tanV, -1).normalize();
    // Rx(p) : y' = a.y cos p + (−a.z)·(−sin p)… on résout y' = d.y : a.y cos p − a.z sin p = d.y
    const R = Math.hypot(a.y, a.z), phi = Math.atan2(-a.z, a.y);
    const cosv = THREE.MathUtils.clamp(d.y / Math.max(1e-9, R), -1, 1), ac = Math.acos(cosv);
    let best = null;
    for (const p0 of [phi + ac, phi - ac]) {
      const p = Math.atan2(Math.sin(p0), Math.cos(p0));
      if (Math.abs(p) > 1.55) continue;
      if (best === null || Math.abs(p - m.pitch) < Math.abs(best - m.pitch)) best = p;
    }
    if (best !== null) {
      const cp = Math.cos(best), sp = Math.sin(best);
      const x1 = a.x, z1 = a.y * sp + a.z * cp; // composantes horizontales après Rx
      m.pitch = best;
      m.yaw = Math.atan2(d.x, d.z) - Math.atan2(x1, z1);
    }
  }
  // zoom à la voix : le centre de l'écran reste en place ; sur ordinateur, c'est la zone sous la souris, même si un
  // objet est verrouillé (sans souris, l'objet verrouillé reste à sa place sur l'écran)
  setZoomAt(z) {
    z = THREE.MathUtils.clamp(z, state.stereo ? 1 : 0.35, this.maxZoom());
    const fine = window.matchMedia && matchMedia('(pointer: fine)').matches;
    this.zoomUser = true;
    if (this.track && this.trackNdc && fine && this.pointerNdc && !state.stereo) {
      const k = z / this.zoom, n = this.pointerNdc;
      this.manualZoom = this.zoomTarget = this.zoom = z;
      this.zoomLockedAbout((n.x + 1) / 2 * window.innerWidth, (1 - n.y) / 2 * window.innerHeight, k);
      return z;
    }
    if (this.manual2d && !this.track && !this.fly && fine && this.pointerNdc) {
      // direction sous la souris avant le zoom, puis vue recalculée exactement pour qu'elle y reste
      const n = this.pointerNdc.clone();
      this.skyCam.updateMatrixWorld();
      const d = new THREE.Vector3(n.x, n.y, 0.5).unproject(this.skyCam).sub(this.skyCam.position).normalize();
      this.manualZoom = this.zoomTarget = this.zoom = z;
      const tanV = Math.min(Math.tan(75 * D2R), Math.tan((this.baseFov() * D2R) / 2) / z), asp = window.innerWidth / Math.max(1, window.innerHeight);
      this.aimAt(d, n.x, n.y, tanV, asp);
    } else this.manualZoom = this.zoomTarget = z;
    return z;
  }
  satTarget(s) { return { name: s.label || s.name, kind: 'sat', isIss: !!s.isIss, dir: () => s.world, fit: () => this.satFit(s), size: () => 0.01 }; }
  // cadrage d'un satellite : l'ISS occupe l'écran (109 m à sa distance réelle) ; les autres : zoom ×8
  satFit(s) { return s && s.isIss && s.range ? (ISS_SPAN * 1.15) / (s.range * 1000) : null; }
  isIssObj(o) { return !!o && o.kind === 'sat' && (o.isIss || /^(ISS|Station spatiale ISS)/.test(o.name || '')); }
  // satellite inconnu : on demande son orbite à CelesTrak par son nom (« Spot 5 »)
  async fetchSat(q) {
    if (!this.sats.ready) return null;
    const r = await fetch(`https://celestrak.org/NORAD/elements/gp.php?NAME=${encodeURIComponent(q)}&FORMAT=tle`);
    if (!r.ok) return null;
    const txt = await r.text();
    const lines = txt.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 3 || !/^1 /.test(lines[1])) return null;
    // le nom exact d'abord, sinon le premier
    const N = (x) => x.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
    let k = 0;
    for (let i = 0; i + 2 < lines.length + 1; i += 3) if (N(lines[i]) === N(q)) { k = i; break; }
    const s = this.sats.add(lines.slice(k, k + 3).join('\n'));
    if (this.voice) this.voice._index = null;
    return s ? this.satTarget(s) : null;
  }
  // satellite visé ou verrouillé : sa position est calculée même si la case Satellites / ISS est décochée
  locateSat(name) {
    if (!this.sats.ready) return;
    this.sats.forceName = name;
    this.sats.update(this.simDate, this.site(), this.sunEcef(this.simDate), { showIss: state.iss, showAll: state.satellites, sunAlt: 0 });
  }

  // changement de lieu (sur Terre)
  setPlace(lat, lon, name) {
    setState({ lat: +(+lat).toFixed(4), lon: +(+lon).toFixed(4), placeName: name, mode: 'earth' });
    if (this.sky.mode === 'moon') this.enterMode('earth');
  }
  // le zoom automatique sur un objet recherché est une option (ou demandé explicitement : « zoom sur… »)
  targetFit() { return this.target && (this.target.forceZoom || this.target.auto) ? this.target.fit() : null; }

  // ---------- relevé de la pièce réelle (caméra + profondeur ARCore) ----------
  // à appeler directement depuis un toucher (le navigateur l'exige pour ouvrir la caméra)
  async scanRoom() {
    if (this.roomScan && this.roomScan.session) return;
    if (state.stereo) { this.showToast('Le relevé se fait téléphone en main : quittez d’abord le mode casque.', 5000); return; }
    if (this.xr && this.xr.active) this.xr.stop();
    if (!navigator.xr) { this.showToast('Relevé impossible : ce navigateur n’a pas WebXR (utilisez Chrome sur Android, avec ARCore).', 6000); return; }
    const s = new RoomScan(this);
    this.roomScan = s;
    s.onEnd = (r) => {
      this.roomScan = null;
      if (!r) return;
      const f = (v) => v.toFixed(1).replace('.', ',');
      this.showToast(`Pièce enregistrée : ${f(r.w)} × ${f(r.d)} m, ${r.furniture.length} meuble(s). Sur la Lune : menu ☰ ▸ Lune ▸ « Entrer dans ma pièce ».`, 8000);
      if (this.moon) this.moon.loadMyRoom();
    };
    try { await s.start(); } catch (e) { this.roomScan = null; this.showToast(e.message, 6000); }
  }
  enterMyRoom() {
    if (state.mode !== 'moon' || !this.moon) return 'earth';
    const r = this.moon.enterMyRoom();
    if (r === 'none') this.showToast('Aucune pièce enregistrée : menu ☰ ▸ Lune ▸ « Mesurer ma pièce ».', 5000);
    else if (r === 'ar') this.showToast('Pièce calée : vous devez être au point de départ du relevé, tourné dans la même direction.', 6000);
    else this.showToast('Vous êtes dans votre pièce. Sans le suivi par la caméra, elle n’est pas calée sur la pièce réelle.', 6000);
    return r;
  }

  // ---------- boucle ----------
  start() {
    this.renderer.setAnimationLoop(() => this.frame());
  }

  frame(xr = null) {
    const now = performance.now();
    // économie d'énergie : hors casque, quand rien ne bouge, on redessine moins souvent
    if (state.eco && !xr && !state.stereo) {
      // déplacement en cours sur la Lune (joystick tenu, jeep qui roule) : pleine cadence
      if (state.mode === 'moon' && this.moon && ((this.joystick && this.joystick.id !== null) || (this.moon.inRover && Math.abs(this.moon.rover.speed) > 0.02))) this.lastInput = now;
      // balades : trajets et zooms des étoiles doubles et du trou noir à pleine cadence
      { const T = this.tours, p = T && T.tour && T.ph; if ((p && p.k !== 'run' && !state.paused) || (this.holeOn() && this.ship.gt < this.ship.dur)) this.lastInput = now; }
      const idle = now - this.lastInput > 1500 && !this.timeAnim && !this.fly;
      const lively = (!state.paused && Math.abs(state.timeSpeed) > 1) || state.aurora || state.mode === 'moon' || (this.tours && this.tours.tour) || state.sensors2d;
      const minDt = !idle ? 0 : (lively ? 1000 / 30 : 1000 / 10);
      if (now - this.lastDraw < minDt - 3) return;
      this.lastDraw = now;
    }
    const dt = Math.min(0.1, (now - this.lastT) / 1000);
    this.lastT = now;
    this.pollGamepad();
    if (this.fades) this.updateFades(dt);
    this.fps = this.fps * 0.95 + (1 / Math.max(dt, 1e-3)) * 0.05;
    if (this.timeAnim) {
      const a = this.timeAnim; a.t += dt;
      const k = Math.min(1, a.t / a.dur), e = k * k * (3 - 2 * k);
      this.simTime = a.from + (a.to - a.from) * e;
      if (k >= 1) this.timeAnim = null;
    } else if (!state.paused) this.simTime += dt * 1000 * state.timeSpeed;
    this.stepFly(dt);
    const date = this.simDate;
    const moonMode = state.mode === 'moon';
    const site = this.site();
    // au-delà d'un jour par seconde, le ciel est figé par rapport aux étoiles lointaines :
    // seuls le Soleil, la Lune et les planètes se déplacent
    // (sauf sur la Lune : la Terre doit y rester à sa place dans le ciel, ce sont les étoiles qui tournent)
    // (balade des planètes : figé aussi à une heure par seconde)
    const fast = !this.ship && !moonMode && ((this.tours && this.tours.frozen) || (!state.paused && Math.abs(state.timeSpeed) >= 86400));
    if (fast && !this.frameLock) this.frameLock = { toWorld: this.sky.toWorldFn, mode: state.mode };
    if ((!fast || (this.frameLock && this.frameLock.mode !== state.mode)) && this.frameLock) this.frameLock = null;
    // mouvement propre des étoiles : visible sur des siècles (les dessins des constellations restent fixes)
    const years = (this.simTime - 946728000000) / (365.25 * 86400e3);
    // (balade des étoiles doubles : seules les orbites avancent, le reste du ciel ne bouge pas)
    const still = !!(this.tours && this.tours.tour && this.tours.tour.pairs);
    if (this.binaries) { this.binaries.years = years; this.binaries.posYears = still ? this.stars.epoch : years; }
    if (!still && Math.abs(years - this.stars.epoch) > 5) this.stars.setEpoch(Math.abs(years) < 5 ? 0 : years);
    if (!this.frameLock || !this.sky.toWorldFn) this.sky.update(date, state.mode, site);
    else this.sky.update(date, state.mode, site, this.frameLock);
    if (this.ship) this.sky.update(date, 'earth', site, null, this.ship);
    if (fast && !this.frameLock) this.frameLock = { toWorld: this.sky.toWorldFn, mode: state.mode };
    this.celestial.matrix.copy(this.sky.celestialMatrix);
    // grille équatoriale de la date : précession (et nutation) depuis J2000 — le pôle céleste se déplace
    // (Véga vers l'an 14 000), il n'est pas toujours près de la Polaire
    if (!(Math.abs(this.simTime - (this.precT ?? -1e18)) < 864e5)) {
      this.precT = this.simTime;
      const t = A.MakeTime(new Date(this.simTime)), R = A.Rotation_EQD_EQJ(t);
      const f = (x, y, z) => { const r = A.RotateVector(R, new A.Vector(x, y, z, t)); return new THREE.Vector3(r.x, r.z, -r.y); };
      this.gridEq.matrixAutoUpdate = false;
      this.gridEq.matrix.makeBasis(f(1, 0, 0), f(0, 0, 1), f(0, -1, 0));
      this.gridEq.matrixWorldNeedsUpdate = true;
    }
    this.celestial.matrixWorldNeedsUpdate = true;
    this.siderealDrive();
    this.skyScene.updateMatrixWorld();

    // uniformes du ciel
    const noSun = this.frameLock || still;
    skyUniforms.uSunDir.value.copy(noSun ? new THREE.Vector3(0, -1, 0) : this.sky.sunWorld);
    skyUniforms.uMoonDir.value.copy(noSun ? new THREE.Vector3(0, -1, 0) : this.sky.moonWorld);
    skyUniforms.uMoonPhase.value = this.sky.moonPhaseAngle;
    skyUniforms.uSunVis.value = this.sky.sunVis ?? 1;
    skyUniforms.uMoonLight.value = this.sky.moonLight ?? 1;
    const pr = this.renderer.getPixelRatio();
    skyUniforms.uPx.value = pr;

    // objet verrouillé à l'écran puis passage en mode capteurs : le verrouillage devient une recherche,
    // la flèche indique où se trouve l'objet (il a en général quitté l'écran)
    if (!state.stereo && state.sensors2d && (this.track || (this.fly && this.fly.lockAfter))) {
      const o = this.track || this.fly.target;
      this.prevSensors = undefined;
      this.releaseHold(true);
      this.search(o);
      this.showToast(`${(o.label || o.name).replace('\n', ' ')} : suivez la flèche.`, 2500);
    }
    // satellite verrouillé : position calculée pour cette image avant d'orienter la vue
    {
      const ho = this.heldObject();
      if (ho && ho.kind === 'sat' && this.sats.ready && !moonMode && this.sats.forceName) {
        const s = this.sats.list.find((x) => (x.label || x.name) === this.sats.forceName);
        if (s && s.world) this.sats.locate(s, date, site);
      }
    }
    // tête et regard
    // objet verrouillé (double-clic, 2D) : il reste à sa position sur l'écran (pas forcément au centre)
    // quand on zoome et quand le temps passe ; faire glisser le déplace sur l'écran.
    this.globe.pre(dt);
    if (this.track && !state.stereo) {
      const d = this.track.dir && this.track.dir();
      if (d) {
        const m = this.head.mouse;
        // même champ que le rendu (plafonné à 150°)
        const tanV = Math.min(Math.tan((75 * D2R)), Math.tan((this.baseFov() * D2R) / 2) / this.zoom), asp = window.innerWidth / Math.max(1, window.innerHeight);
        const ndc = (yaw, pitch) => {
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')).invert();
          const c = d.clone().applyQuaternion(q);
          return c.z < -1e-6 ? [c.x / -c.z / (tanV * asp), c.y / -c.z / tanV] : null;
        };
        // (le doigt déplace l'objet sur l'écran via head.panHook : la vue continue de le suivre pendant
        // le geste, même quand le temps passe vite)
        if (!this.trackNdc || this.trackNdc.obj !== this.track) {
          // position actuelle de l'objet à l'écran, au moment du verrouillage
          const n = ndc(m.yaw, m.pitch);
          this.trackNdc = { obj: this.track, x: n ? THREE.MathUtils.clamp(n[0], -0.95, 0.95) : 0, y: n ? THREE.MathUtils.clamp(n[1], -0.95, 0.95) : 0 };
        }
        // verrouillage : l'objet glisse doucement jusqu'au centre de l'écran
        // (écran partagé de l'ISS : au centre de la zone de ciel restée visible)
        if (this.trackCenter) {
          const g = this.trackGoal || { x: 0, y: 0 };
          const k = Math.exp(-dt * 5);
          this.trackNdc.x = g.x + (this.trackNdc.x - g.x) * k; this.trackNdc.y = g.y + (this.trackNdc.y - g.y) * k;
          if (Math.hypot(this.trackNdc.x - g.x, this.trackNdc.y - g.y) < 0.002) { this.trackNdc.x = g.x; this.trackNdc.y = g.y; this.trackCenter = false; }
        }
        this.aimAt(d, this.trackNdc.x, this.trackNdc.y, tanV, asp);
      }
    } else this.trackNdc = null;
    // casque avec l'écran resté en portrait (rotation automatique coupée, verrouillage refusé, ou session
    // ARCore démarrée en portrait) : l'image stéréo est dessinée tournée d'un quart de tour, du côté où le
    // téléphone est couché (détecté par la gravité) ; l'orientation de la tête est calculée en conséquence
    {
      const t0 = xr && xr.active ? xr.target : null;
      const bw = t0 ? t0.width : this.renderer.domElement.width, bh = t0 ? t0.height : this.renderer.domElement.height;
      this.rotS = state.stereo && bh > bw * 1.05 ? (this.head.landSign || 1) : 0;
      const fo = this.rotS ? this.rotS * Math.PI / 2 : null;
      if (fo !== this.head.forceOrient) { this.head.forceOrient = fo; this.head.updateOrient(); }
    }
    const rollQ = this.rotS ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), this.rotS * Math.PI / 2) : null;
    // suivi par la caméra (ARCore) : orientation et position réelles de la tête
    this.head.externalQ = xr && xr.active ? (rollQ ? xr.quat.clone().multiply(rollQ.clone().invert()) : xr.quat) : null;
    this.head.camTracking = !!(xr && xr.active && xr.tracking);
    {
      const was = this.head.useSensors;
      this.head.useSensors = state.stereo || state.sensors2d;
      // doigt -> capteurs : le nord revient au nord (dans le vaisseau : l'avant devant soi) ; capteurs -> doigt : même vue
      if (was === false && this.head.useSensors) { if (this.ship) this.head.alignYawTo(0); else this.head.trueNorth(); }
      else if (was && !this.head.useSensors) this.head.takeOver(this.qView);
    }
    this.head.touchLook = !state.stereo;
    this.head.fovRad = (this.baseFov() * D2R) / this.zoom;
    const qHead = this.head.update(dt).clone();
    const zPrev = this.zoom;
    this.updateZoomAndView(dt, qHead);
    // objet verrouillé : la vue est recalculée au zoom de cette image (sinon il flotte un peu pendant un zoom)
    if (this.track && this.trackNdc && this.manual2d && this.zoom !== zPrev) {
      const d = this.track.dir && this.track.dir(), m = this.head.mouse;
      if (d) {
        this.aimAt(d, this.trackNdc.x, this.trackNdc.y, Math.min(Math.tan(75 * D2R), Math.tan((this.baseFov() * D2R) / 2) / this.zoom), window.innerWidth / Math.max(1, window.innerHeight));
        this.qView.setFromEuler(new THREE.Euler(m.pitch, m.yaw, 0, 'YXZ'));
      }
    }
    skyUniforms.uZoom.value = this.zoom;
    skyUniforms.uFit.value = (this.baseFov() * D2R / this.zoom) * (state.stereo ? 1 : Math.min(1, window.innerWidth / Math.max(1, window.innerHeight)));
    skyUniforms.uMagGain.value = 1.6 * Math.log10(this.zoom);
    // en zoomant, le fond du ciel (de jour) s'assombrit vite, comme dans l'oculaire d'une lunette
    const scene = this.heldObject(); // scène de balade avec paysage : le ciel garde sa luminosité, même grossi
    skyUniforms.uSkyDim.value = scene && scene.keepGround ? 1 : Math.pow(Math.max(1, this.zoom / Math.max(1, this.zoomUnit())), -1.7); // (rien jusqu'à 100 % : taille réelle, ciel réel ; ×0,3 à 200 %, ×0,02 à 1 000 %)
    this.head.zoomScale = 1 / this.zoom;

    const fov0 = this.baseFov();
    const fov = Math.min(150, 2 * Math.atan(Math.tan((fov0 * D2R) / 2) / this.zoom) / D2R);
    const stereo = state.stereo;
    const xrT = xr && xr.active ? xr.target : null;
    // BW × BH : zone de dessin réelle ; W × H : image en paysage (dimensions échangées si elle est tournée)
    const BW = xrT ? xrT.width : this.renderer.domElement.width, BH = xrT ? xrT.height : this.renderer.domElement.height;
    const rotS = this.rotS || 0;
    const W = rotS ? BH : BW, H = rotS ? BW : BH;
    const vw = stereo ? W / 2 : W, vh = H;
    const xrScale = Math.max(BW, BH) / Math.max(window.innerWidth, window.innerHeight);
    if (xrT) skyUniforms.uPx.value = xrScale;

    for (const g of [this.gridEqA, this.gridAzA]) if (g.group.visible) g.update(this.qView, fov * D2R, vh, vw);
    this.syncRelief();
    this.bodies.moonQuat = this.globe.quat();
    this.bodies.update(this.sky, this.celestial, { still, depthBase: this.voyageDepth(), zoom: this.zoom, fovRad: fov * D2R, viewportH: vh, planetsOn: state.planets, planetOnly: (() => { const o = this.wanted(); return o && o.kind === 'body' ? MOON_OF[o.key] || o.key : null; })(), realSun: state.realSun, dt, viewQ: this.qView, viewportW: vw, hold: (() => { const o = this.heldObject(); return o && o.kind === 'body' ? o.key : null; })() });
    if (!moonMode && !this.ship && (this.sky.sunVis ?? 1) > 0.999) { 
      this.lroc = this.lroc || new MoonHiRes(this);
      // caméra et Lune de la même image : une image de retard décale le sol de plusieurs kilomètres aux très forts zooms
      this.skyCam.quaternion.copy(this.qView); this.skyCam.updateMatrixWorld(); this.bodies.meshes.Moon.updateWorldMatrix(true, false);
      this.bodies.updateRelief(this.sky, stereo && state.mode === 'earth' && !this.ship && !this.holeOn() ? this.reliefBody(fov * D2R) : null, this.zoom, dt);
      this.lroc.update(dt, { fovRad: fov * D2R, viewportW: vw, viewportH: vh });
      if (this.globe.on) this.globe.drawMarks();
    }
    if (this.photos && this.fades) {
      const viewDirLocal = new THREE.Vector3(0, 0, -1).applyQuaternion(this.qView)
        .applyMatrix4(new THREE.Matrix4().extractRotation(this.celestial.matrixWorld).invert());
      // étoile double vue de près : les photos du fond, éblouies par l'étoile, s'effacent
      this.binFade = Math.min(1, Math.max(0, (this.binFade ?? 1) + (this.binaries && this.binaries.active ? -1 : 1) * dt * 1.5));
      this.photos.update(dt, { viewDirLocal, fovRad: fov * D2R * Math.max(1, vw / vh), viewportH: vh, on: this.fades.dso * this.binFade, only: this.wantPhoto });
      if (this.hd) this.hd.update(dt, { viewDirLocal, fovRad: fov * D2R * Math.max(1, vw / vh), viewportH: Math.max(vw, vh), on: state.hdPhotos !== false && !this.ship ? this.fades.dso * this.binFade : 0, only: state.hdPhotos !== false && !this.ship ? this.wantHd : null, src: this.tours && this.tours.tour && this.tours.tour.src, mute: this.eso && ((h) => (h.s === 'eso' || this.eso.pin || this.eso.active.some((p) => p.auto === 3 && this.eso.holds(p, h.dir)) ? this.eso.covers(h.dir) : 0)) });
      if (this.eso) this.updateEso(dt, viewDirLocal, fov * D2R * Math.max(1, vw / vh), Math.max(vw, vh), Math.min(vw, vh));
      // objet verrouillé en haute définition : la grande photo floue qui l'entoure s'assombrit
      const hf = this.hd && this.wantHd && this.hd.list.filter((h) => h.a > 0 && h.shown > 0 && this.wantHd(h)).reduce((a, h) => (!a || h.r > a.r ? h : a), null);
      for (const t of this.photos.tiles) if (t.mesh && t.mesh.material.uniforms.uDim) t.mesh.material.uniforms.uDim.value = hf && (t.radius > hf.r * 3 || (hf.black && hf.black < 0.1)) ? 1 - 0.85 * hf.shown : this.eso ? 1 - 0.9 * this.eso.covers(t.center) : 1;
      this.photoClock = (this.photoClock || 0) + dt;
      if (this.photoClock > 0.25) {
        this.photoClock = 0;
        this.dso.list.forEach((o, i) => { this.dso.photo[i] = Math.min(1, this.photos.photoAlpha(o) * 1.3); });
        this.dso.geo.attributes.aPhoto.needsUpdate = true;
      }
    }
    if (moonMode) { this.issPanel.show(false); this.issRange = null; }
    // aurore boréale (sur Terre) : animée au rythme du temps simulé
    {
      const dtSim = (this.simTime - (this._auroraSim ?? this.simTime)) / 1000;
      this._auroraSim = this.simTime;
      this.aurora.update(!!state.aurora && !moonMode && !this.ship, dtSim, Math.asin(THREE.MathUtils.clamp(this.sky.sunWorld.y, -1, 1)) / D2R);
    }
    if (!moonMode && !this.ship) {
      const g = (new Date(date)).getTime();
      void g;
      const sunEcef = this.sunEcef(date);
      // vitesse du temps simulé : au-delà de ×10, un satellite saute d'un bout à l'autre du ciel entre deux
      // images (points qui s'allument partout « comme un sapin de Noël ») : on les masque
      const rate = Math.abs(this.simTime - (this._lastSim ?? this.simTime)) / Math.max(1, dt * 1000);
      this._lastSim = this.simTime;
      this.simRate = (this.simRate ?? 1) + (Math.min(rate, 1e5) - (this.simRate ?? 1)) * Math.min(1, dt * 4);
      // les orbites (TLE) ne valent que pour quelques semaines autour d'aujourd'hui : à une autre date,
      // les positions calculées n'ont aucun sens (points dispersés qui sautent d'une image à l'autre)
      const far = Math.abs(this.simTime - Date.now()) > 30 * 86400e3;
      const fast = this.simRate > 10 || far;
      this.satHide = far ? 'date' : this.simRate > 10 ? 'fast' : null;
      if (far && (state.iss || state.satellites) && this._fastSatMsg !== this.satHide) {
        this._fastSatMsg = this.satHide;
        this.showToast('Satellites : visibles seulement à moins d’un mois de la date actuelle (bouton Maintenant)', 4000);
      }
      if (!fast) this._fastSatMsg = null;
      const so = this.heldObject() || this.target;
      this.sats.forceName = so && so.kind === 'sat' && !fast ? so.name : null;
      if (this.sats.uMagCap) this.sats.uMagCap.value = this.stars.points.material.uniforms.uMagCap.value;
      this.sats.update(date, site, sunEcef, { showIss: state.iss && !fast, showAll: state.satellites && !fast, sunAlt: 0, names: !!state.satNames, starlink: !!state.starlink && !fast });
      if (state.starlink && this.sats.ready && !this.sats.groups.starlink) this.sats.loadGroup('starlink').then(() => { this.toolbar && this.toolbar.open === 'view' && this.toolbar.refresh(); });
      if (this.sats.uPx) this.sats.uPx.value = pr;
      // maquette 3D de l'ISS dès qu'elle dépasse quelques pixels à l'écran (le point est alors masqué)
      {
        const s = this.sats.group.visible && this.sats.list ? this.sats.list.find((x) => x.isIss) : null;
        const px = s && s.world && s.range ? (ISS_SPAN / (s.range * 1000)) / (fov * D2R) * vh : 0;
        this.issRange = px > 3 ? this.issModel.update(s, site, sunEcef) : null;
        this.sats.hideIss = px > 6;
      }
      this.issPanel.show(!!this.issSplit && !!this.heldObject() && !state.stereo);
      this.issPanel.update(dt);
      const tanV = Math.min(Math.tan(75 * D2R), Math.tan((this.baseFov() * D2R) / 2) / this.zoom);
      this.planes.update(this.simTime, site, !!state.aircraft, this.groundHides(), tanV, window.innerHeight);
      this.planes.uPx.value = pr;
      // (état des avions : ligne sous la case « Avions » dans ▸ Affichage, plus de message au lancement)
    } else {
      if (this.sats.group) this.sats.group.visible = false;
      this.planes.group.visible = false;
    }

    const sunAlt = Math.asin(this.sky.sunWorld.y) / D2R;
    const moonAlt = Math.asin(this.sky.moonWorld.y) / D2R;
    const illum = (1 + Math.cos(this.sky.moonPhaseAngle * D2R)) / 2;
    const day = THREE.MathUtils.smoothstep(sunAlt, -10, 8);
    if (!moonMode) { this.earthGround.update(sunAlt, moonAlt, illum, new THREE.Color(0.02 + day * 0.4, 0.03 + day * 0.5, 0.05 + day * 0.8)); this.realHorizon.setLight(this.earthGround.uLight.value); }

    // monde lunaire / position de l'œil
    if (moonMode && this.moon) this.moon.update(dt, qHead, this.qView);
    else this.eye.set(0, 0, 0);

    if (this.tours) this.tours.tick();
    // HUD : menu, interactions
    this.updateHud(dt, qHead);

    if (this.binaries) {
      const inv = new THREE.Matrix4().extractRotation(this.celestial.matrixWorld).invert();
      const vl = new THREE.Vector3(0, 0, -1).applyQuaternion(this.qView).applyMatrix4(inv).normalize(), ul = new THREE.Vector3(0, 1, 0).applyQuaternion(this.qView).applyMatrix4(inv);
      this.binaries.update((this.simTime - 946728000000) / (365.25 * 86400e3), vl, ul, fov * D2R * Math.max(1, vw / vh), (fov * D2R * pr) / vh, !!state.starOrbits, state.starNames);
      this.deep.update(state.deepStars !== false && !this.ship, this.zoom / Math.max(1, this.zoomUnit()), vl, Math.atan(Math.tan(fov * D2R / 2) * Math.hypot(1, vw / vh)), state.stereo);
    }
    if (this.holeOn()) this.ship.update(dt, this.simTime, { vw, vh, px: xrT ? xrScale : pr, fovRad: fov * D2R, base: 2.2, paused: state.paused, speed: Math.abs(state.timeSpeed) });
    this.cardinals.update(state.cardinals !== false && !moonMode && !this.ship && !this.holeOn(), this.qView, fov * D2R, vw / vh, state.stereo ? null : -1 + 2 * (this.toolbar && window.innerHeight > window.innerWidth ? 158 : 112) / window.innerHeight);
    // labels : viewport
    const viewFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.qView);
    for (const ls of [this.gridEqA.labels, this.gridAzA.labels, this.celLabels, this.bodies.labels, this.cardinals.labels, this.sats.labels, this.binaries && this.binaries.labels, this.holeOn() && this.ship.labels, this.moon && this.moon.labels, this.cultures && this.cultures.labels]) {
      if (ls) {
        if (rotS) ls.setViewport(vh, vw); else ls.setViewport(vw, vh);
        ls.uniforms.uScale.value = (xrT ? xrScale : pr) * (state.labelSize ?? 1);
        if (ls.uniforms.uRot) ls.uniforms.uRot.value = rotS;
        if (ls.recenter) ls.recenter(viewFwd, this.zoom > 30, fov * D2R);
      }
    }

    // rendu
    const r = this.renderer;
    // zone de dessin : écran normal (pixels CSS) ou couche WebXR (pixels réels)
    const vp = (x, y, w, h) => {
      // image tournée : rectangle de l'image en paysage -> rectangle réel de la zone de dessin
      if (rotS > 0) [x, y, w, h] = [y, BH - x - w, h, w];
      else if (rotS < 0) [x, y, w, h] = [BW - y - h, x, h, w];
      if (xrT) { xrT.viewport.set(x, y, w, h); xrT.scissor.set(x, y, w, h); xrT.scissorTest = true; r.setRenderTarget(xrT); }
      else { r.setViewport(x / pr, y / pr, w / pr, h / pr); r.setScissor(x / pr, y / pr, w / pr, h / pr); }
    };
    r.setScissorTest(true);
    vp(0, 0, W, H);
    r.clear();
    r.shadowMap.needsUpdate = state.mode === 'moon' && !!this.moon && !!this.moon.shadowDirty;
    if (this.moon) this.moon.shadowDirty = false;
    const eyes = stereo ? [-1, 1] : [0];
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(qHead);
    // centre optique de chaque œil : à ±(écart des yeux)/2 du milieu de l'écran, en millimètres réels
    const cssPerMm = Math.hypot(screen.width, screen.height) / (state.screenDiag * 25.4);
    // l'écart réglé est l'écart réel des yeux ; IPD_GAIN corrige l'écart des images mesuré sur S23
    const ipd = state.ipd * IPD_GAIN;
    const ipdPx = ipd * 1000 * cssPerMm * (xrT ? xrScale : pr);
    eyes.forEach((e, k) => {
      const x = stereo ? (k * W) / 2 : 0;
      vp(x, 0, vw, vh);
      // image tournée : caméras roulées d'un quart de tour, champ et décentrage pris sur l'autre axe
      const aspect = rotS ? vh / vw : vw / vh;
      const fovFor = (f) => (rotS ? 2 * Math.atan(Math.tan((f * D2R) / 2) * (vw / vh)) / D2R : f);
      const zoomIpd = (ipd / 2) * e / this.zoom;
      // décalage horizontal (NDC) du centre de l'image dans la moitié d'écran
      const centerPx = stereo ? (e < 0 ? W / 2 - ipdPx / 2 : W / 2 + ipdPx / 2) - (x + vw / 2) : 0;
      const shift = (2 * centerPx) / vw;
      const offAxis = (cam) => {
        if (rotS) cam.projectionMatrix.elements[9] = rotS * shift; else cam.projectionMatrix.elements[8] = -shift;
        cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
        if (rollQ) cam.quaternion.multiply(rollQ);
      };
      // ciel
      this.skyCam.fov = fovFor(fov); this.skyCam.aspect = aspect; this.skyCam.updateProjectionMatrix();
      this.skyCam.quaternion.copy(this.qView); offAxis(this.skyCam);
      { // relief des planètes : décalage (NDC) de l'image de cet œil pour un objet à 1 m
        const st = -e * (ipd / 2) / (Math.tan((fov0 * D2R) / 2) * (vw / vh));
        skyUniforms.uSt.value.set(rotS ? 0 : st, rotS ? -rotS * st : 0);
      }
      this.skyCam.position.copy(right).multiplyScalar(zoomIpd * (1 + this.stars.relief * 2));
      r.render(this.holeOn() ? this.ship.scene : this.skyScene, this.skyCam);
      if (this.issRange && state.mode !== 'moon') this.issModel.render(r, this.skyCam, this.issRange);
      r.clearDepth();
      // monde
      this.worldCam.fov = fovFor(fov); this.worldCam.aspect = aspect; this.worldCam.updateProjectionMatrix();
      this.worldCam.quaternion.copy(this.qView); offAxis(this.worldCam);
      this.worldCam.position.copy(this.eye).addScaledVector(right, zoomIpd);
      r.render(this.worldScene, this.worldCam);
      r.clearDepth();
      // HUD
      this.hudCam.fov = fovFor(fov0); this.hudCam.aspect = aspect; this.hudCam.updateProjectionMatrix();
      this.hudCam.quaternion.copy(qHead); offAxis(this.hudCam);
      this.hudCam.position.copy(this.eye).addScaledVector(right, (ipd / 2) * e);
      r.render(this.hudScene, this.hudCam);
      if (state.redMode && xrT) redPass(r);
    });
    r.setScissorTest(false);
    // vraie image du Soleil sans CORS : posée en <img> sur le disque (écran 2D seulement)
    const sunR = this.bodies.sunR;
    if (sunR.ov) {
      const S = this.sky.bodies && this.sky.bodies.Sun, sm = this.bodies.sun;
      let show = !stereo && !xrT && !rotS && state.realSun !== false && sm.visible && !!S && (this.sky.sunVis ?? 1) > 0.995;
      if (show && sm.getWorldPosition(new THREE.Vector3()).y < 0 && this.groundHides()) show = false;
      sunR.placeOverlay(this.skyCam, sm, S ? S.angRadius : 0, show);
    }
    this.tap = false;
    this.updateStarCap();
    this.updateZoomInfo();
  }

  // pourcentage de zoom et sablier de chargement des images LROC de la Lune
  updateZoomInfo() {
    const now = performance.now();
    if (now - (this.ziT || 0) < 200) return;
    this.ziT = now;
    this.updateScale();
    const el = this.ziEl || (this.ziEl = { box: document.getElementById('zoomInfo'), pct: document.getElementById('zoomPct'), load: document.getElementById('tileLoad'), txt: document.getElementById('tileTxt'), bar: document.getElementById('tileBar') });
    if (!el.box) return;
    let pr = this.lroc && this.lroc.progress;
    let loading = !!(pr && pr.total > 0 && pr.done < pr.total);
    const hp = !loading && this.hd && this.hd.progress, hdL = !!(hp && hp.done < hp.total);
    if (hdL) { pr = hp; loading = true; }
    // crédit des photos haute définition affichées
    const cr = document.getElementById('hdCredit'), cs = [this.eso && this.eso.credit, this.hd && this.hd.credit].filter(Boolean).join(' · ');
    let ct = cs && !state.stereo ? `📷 ${cs}` : '';
    this.photoBar();
    if (this.tours && this.tours.tour && ct) { // balade : le crédit va dans le panneau
      if (this.tours.tour.hd) { const ti = document.getElementById('tourInfo'); if (ti && ti.textContent !== ct) ti.textContent = ct; }
      ct = '';
    }
    if (cr && cr.textContent !== ct) { cr.textContent = ct; cr.style.display = ct ? 'block' : 'none'; }
    // images QuickMap de la Lune : crédit demandé par le site, avec un lien vers la page au même endroit
    const ql = document.getElementById('qmLink'), qe = !state.stereo && !(this.tours && this.tours.tour) && this.lroc && this.lroc.quickMapUrl();
    if (ql) {
      if (qe && ql.dataset.u !== qe) { ql.dataset.u = qe; ql.href = qe; }
      const d = qe ? 'block' : 'none'; if (ql.style.display !== d) ql.style.display = d;
    }
    const pctTxt = `${Math.round((this.zoom / this.zoomUnit()) * 100).toLocaleString('fr-FR')} %`;
    if (state.stereo) {
      el.box.style.display = 'none';
      if (loading && !hdL && this.zoom > 3 && now - (this.ziToastT || 0) > 1000) { this.ziToastT = now; this.showToast(`⏳ Images de la Lune : ${Math.round(100 * pr.done / pr.total)} % — zoom ${pctTxt}`, 1300); }
      return;
    }
    const show = Math.abs(this.zoom - 1) > 0.01 || loading;
    el.box.style.display = show && this.started !== false ? 'flex' : 'none';
    el.pct.textContent = `🔍 Zoom ${pctTxt}`;
    el.load.style.display = loading ? 'flex' : 'none';
    if (loading) {
      el.txt.textContent = `${hdL ? 'Photo HD' : 'Images LROC'} : ${pr.done}/${pr.total}`;
      el.bar.style.width = `${Math.round(100 * pr.done / pr.total)}%`;
    }
  }

  // « nombre maximum d'étoiles à l'écran » : toutes les 0,4 s, on cherche la magnitude de la N-ième étoile
  // la plus brillante dans le champ, et seules les étoiles plus brillantes sont dessinées
  // sortie du système solaire dans le casque : relief sur les planètes et leurs trajectoires (distance apparente du
  // Soleil réglée pour environ 1,7° d'écart entre les deux yeux) ; les étoiles restent au fond
  // trou noir central : la scène est centrée à 2,2 m dans le casque
  holeOn() { return !!(this.ship && this.ship.hole); }
  voyageDepth() { return state.stereo && this.ship && this.ship.voyage ? (state.ipd * IPD_GAIN) / 0.03 : 0; }
  syncRelief() { const r = this.voyageDepth() || this.holeOn() ? 0 : state.relief; if (this.stars.relief !== r) this.stars.setRelief(r); }
  updateStarCap() {
    const u = this.stars.points.material.uniforms.uMagCap;
    const N = state.maxStars || 0;
    const du = this.deep && this.deep.material.uniforms.uMagCap;
    if (!N) { u.value = 99; if (du) du.value = 99; return; }
    const now = performance.now();
    if (now - (this.capT || 0) < 400 && this.capN === N) return;
    this.capT = now; this.capN = N;
    const cam = this.skyCam;
    cam.updateMatrixWorld();
    const Mw = new THREE.Matrix4().extractRotation(this.stars.points.matrixWorld);
    const M = new THREE.Matrix4().extractRotation(cam.matrixWorldInverse).multiply(Mw);
    const P = cam.projectionMatrix.elements;
    const ground = this.groundHides();
    u.value = this.stars.capFor(N, M, 1 / P[0], 1 / P[5], Mw, ground, this.tours && this.tours.guide ? this.tours.guide.free : null);
    if (du) du.value = u.value < 99 ? 0 : this.deep.capFor(Math.floor(N - this.stars.inView), M, 1 / P[0], 1 / P[5], Mw, ground);
  }

  // bandeau de messages sous le pointeur : jusqu'à 4 lignes (réponses de l'équipage)
  showToast(text, ms = 3000) {
    const c = this.toastCanvas.getContext('2d');
    c.clearRect(0, 0, 1024, 256);
    const wrap = (fs) => {
      c.font = `600 ${fs}px system-ui, sans-serif`;
      const lines = []; let cur = '';
      for (const w of String(text).split(/\s+/)) {
        const t = cur ? cur + ' ' + w : w;
        if (c.measureText(t).width > 960 && cur) { lines.push(cur); cur = w; } else cur = t;
      }
      if (cur) lines.push(cur);
      return lines;
    };
    let fs = 50, lines = wrap(fs);
    while ((lines.length > 1 && fs > 40 && lines.length * fs * 1.2 > 80) || (lines.length * fs * 1.2 > 236 && fs > 24)) { fs -= 2; lines = wrap(fs); }
    if (lines.length * fs * 1.2 > 236) { lines = lines.slice(0, Math.floor(236 / (fs * 1.2))); lines[lines.length - 1] += '…'; }
    const lh = fs * 1.2, hBox = Math.max(80, lines.length * lh + 22);
    const w = Math.min(1010, Math.max(...lines.map((l) => c.measureText(l).width)) + 40);
    c.fillStyle = 'rgba(8,14,30,0.8)'; c.beginPath(); c.roundRect((1024 - w) / 2, 8, w, hBox, 24); c.fill();
    c.fillStyle = '#ffe9a8'; c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((l, i) => c.fillText(l, 512, 8 + hBox / 2 + (i - (lines.length - 1) / 2) * lh));
    this.toastTex.needsUpdate = true;
    this.toastUntil = performance.now() + ms;
  }

  // manette Bluetooth (souvent fournie avec les casques pour téléphone)
  pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let x = 0, y = 0, pressed = false;
    for (const p of pads) {
      if (!p) continue;
      if (Math.abs(p.axes[0] || 0) > Math.abs(x)) x = p.axes[0];
      if (Math.abs(p.axes[1] || 0) > Math.abs(y)) y = p.axes[1];
      if (p.buttons.some((b) => b.pressed)) pressed = true;
    }
    if (pressed && !this.gamepad.pressed) this.tap = true;
    this.gamepad = { x: Math.abs(x) > 0.15 ? x : 0, y: Math.abs(y) > 0.15 ? y : 0, pressed };
  }

  sunEcef(date) {
    // direction du Soleil (repère terrestre) pour l'ombre des satellites
    const b = this.sky.bodies.Sun;
    const gmst = (280.46061837 + 360.98564736629 * ((date.getTime() / 86400000 + 2440587.5) - 2451545.0)) * D2R;
    // local céleste (X, Z, -Y) -> équatorial
    const X = b.local.x, Y = -b.local.z, Z = b.local.y;
    return { x: Math.cos(gmst) * X + Math.sin(gmst) * Y, y: -Math.sin(gmst) * X + Math.cos(gmst) * Y, z: Z };
  }

  updateZoomAndView(dt, qHead) {
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(qHead);
    let tdir = this.target ? this.target.dir() : null;
    // capteurs : élément bloqué à la voix -> reste au centre, au zoom choisi
    if (this.holdObj && (this.manual2d || this.target)) { this.holdObj = null; this.holdOff = null; }
    if (this.holdObj) {
      const hd = this.holdObj.dir && this.holdObj.dir();
      if (hd) {
        this.locked = true;
        this.zoomTarget = this.manualZoom;
        const k = 1 - Math.exp(-dt * 1.6);
        this.zoom = Math.exp(Math.log(this.zoom) + (Math.log(this.zoomTarget) - Math.log(this.zoom)) * k);
        // la vue = décalage × tête : la tête garde la main (on regarde autour, le pointeur reste au centre),
        // et le décalage suit l'objet dans le ciel à chaque image (sans retard, même quand le temps passe vite)
        const qLook = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), hd, new THREE.Vector3(0, 1, 0)));
        let H = this.holdOff;
        if (!H || H.obj !== this.holdObj) {
          const inv = qHead.clone().invert();
          H = this.holdOff = { obj: this.holdObj, q: qLook.clone().multiply(inv), cur: this.qView.clone().multiply(inv), prev: hd.clone(), qs: qHead.clone(), ref: qHead.clone(), t: 0, u: new THREE.Vector3(), a: new THREE.Vector3(), rest: new THREE.Vector3(), hist: [], g: 1 };
          // balade : étape lancée en regardant le panneau, à droite : l'objet vient devant, pas à la place du panneau
          if (state.stereo && this.tours && this.tours.tour) {
            const y = headYaw(qHead), dy = Math.atan2(Math.sin(y - (this.tpRef ?? y)), Math.cos(y - (this.tpRef ?? y)));
            if (!this.tpHole || dy > -0.9 || dy < -2.1) this.tpRef = y; // (le corps s'est tourné : nouvel « avant »)
            else {
              const g = Math.min(1, 3 / Math.max(1, this.zoom));
              H.ref.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.tpRef); H.q.copy(qLook).multiply(H.ref.clone().invert()); H.g = g;
              const r = H.ref.clone().invert().multiply(qHead); if (r.w < 0) r.set(-r.x, -r.y, -r.z, -r.w);
              const t = new THREE.Quaternion(0, 0, r.z, r.w).normalize(), w = r.multiply(t.clone().invert()), n = Math.hypot(w.x, w.y, w.z);
              if (n > 1e-9) { H.u.set(w.x, w.y, w.z).multiplyScalar(2 * Math.atan2(n, w.w) / n); H.a.copy(H.u).multiplyScalar(g); }
              const al = H.a.length(), wS = new THREE.Quaternion(); if (al > 1e-9) wS.setFromAxisAngle(H.a.clone().divideScalar(al), al);
              H.cur.copy(this.qView).multiply(H.ref.clone().multiply(wS).multiply(t).invert());
            }
          }
          H.start = H.cur.clone(); H.dur = THREE.MathUtils.clamp(0.7 + H.start.angleTo(H.q) * 0.9, 0.8, 3);
        } else {
          const dq = new THREE.Quaternion().setFromUnitVectors(H.prev, hd);
          H.q.premultiply(dq); H.start.premultiply(dq); H.prev.copy(hd);
        }
        // mouvements de la tête lissés au fort zoom (tremblement des capteurs grossi)
        const tau = Math.min(0.5, 0.02 * Math.sqrt(this.zoom));
        H.qs.slerp(qHead, 1 - Math.exp(-dt / Math.max(tau, 1e-3)));
        H.t += dt; { const e = Math.min(1, H.t / H.dur); H.cur.copy(H.start).slerp(H.q, e * e * (3 - 2 * e)); } // départ et arrivée en douceur
        // mouvement de la tête depuis le verrouillage, démultiplié selon le zoom (sinon, au fort zoom, un petit
        // mouvement fait défiler des dizaines d'écrans) : on ne garde qu'environ 3× le déplacement à l'écran
        // qu'on aurait sans zoom. Seuls le lacet et le tangage sont démultipliés ; l'inclinaison reste entière.
        const gain = Math.min(1, 3 / Math.max(1, this.zoom));
        const dl = H.ref.clone().invert().multiply(H.qs);
        if (dl.w < 0) { dl.x = -dl.x; dl.y = -dl.y; dl.z = -dl.z; dl.w = -dl.w; }
        const tw = new THREE.Quaternion(0, 0, dl.z, dl.w).normalize();
        const sw = dl.clone().multiply(tw.clone().invert());
        // déplacement cumulé : zoomer ne ramène pas vers le centre de l'objet, l'endroit pointé reste sous le pointeur
        // (depuis le menu du casque, tête baissée : l'endroit pointé juste avant de baisser la tête)
        const sn = Math.hypot(sw.x, sw.y, sw.z), an = sn > 1e-9 ? 2 * Math.atan2(sn, sw.w) / sn : 2;
        const u = new THREE.Vector3(sw.x, sw.y, sw.z).multiplyScalar(an);
        const now = performance.now();
        if (this.menuOpen) { if (!H.menu) { H.menu = true; if (H.hist.length) H.rest.copy(H.hist[0].a); } }
        else { H.menu = false; H.rest.copy(H.a); H.hist.push({ t: now, a: H.a.clone() }); while (H.hist.length > 1 && now - H.hist[0].t > 1500) H.hist.shift(); }
        const kg = gain / H.g; H.g = gain;
        if (kg !== 1) {
          if (this.zoomUser) H.a.sub(H.rest).multiplyScalar(kg).add(H.rest);
          else { H.a.multiplyScalar(kg); H.rest.multiplyScalar(kg); for (const h of H.hist) h.a.multiplyScalar(kg); }
        }
        const du = u.clone().sub(H.u); H.u.copy(u);
        if (du.length() < 1) H.a.addScaledVector(du, gain);
        const al = H.a.length(), swS = new THREE.Quaternion();
        if (al > 1e-12) swS.setFromAxisAngle(H.a.clone().divideScalar(al), al);
        this.qView.copy(H.cur).multiply(H.ref).multiply(swS).multiply(tw);
        return;
      }
      this.holdObj = null;
    }
    this.holdOff = null;
    const fit = this.targetFit();
    const pitch = headPitch(qHead);
    const m2d = this.manual2d;
    // 2D manuel : la vue reste aux doigts (le trajet vers l'objet est animé par flyTo), pas de verrouillage
    if (tdir && fit && !m2d) {
      const off = fwd.angleTo(tdir) / D2R;
      if (!this.locked && off < 3) this.locked = true;
      // (pendant la présentation de l'objet trouvé, il reste verrouillé au centre malgré les capteurs)
      if (this.locked && !this.showcase && (off > 9 || (state.stereo && pitch < -0.45))) this.locked = false;
    } else this.locked = false;
    // recherche terminée : objet centré (et zoom atteint) pendant un moment -> la recherche se désactive
    if (this.target && !this.target.auto && tdir) {
      const off = fwd.angleTo(tdir) / D2R;
      const done = m2d ? !this.fly && off < 2.5 && Math.abs(Math.log(this.zoom / Math.max(1e-6, this.zoomTarget))) < 0.05
        : fit ? this.locked && Math.abs(Math.log(this.zoom / Math.max(1e-6, this.zoomTarget))) < 0.04 : off < 2.5;
      this.foundT = done ? (this.foundT || 0) + dt : 0;
      if (!this.target.found && this.foundT > (m2d ? 0.3 : 1.0)) {
        this.target.found = true;
        if (m2d) this.followSky = true;
        this.showToast(`${(this.target.label || this.target.name).replace('\n', ' ')} : trouvé !`, 2500);
        if (m2d) this.setTarget(null); // (avec les capteurs, la flèche reste jusqu'à « fin de recherche »)
        else { this.showcase = { t: 0 }; this.menu && this.menu.build(); }
      } else if (this.target && this.target.found && fit && !this.locked) { this.setTarget(null); }
    } else this.foundT = 0;
    // capteurs : l'objet trouvé reste verrouillé au centre, zoomé, pendant SHOW secondes ; puis on dézoome
    // (retour au zoom d'avant) et la vue suit de nouveau les capteurs, en douceur
    if (this.showcase) {
      this.showcase.t += dt;
      if (!this.target || this.showcase.t > 8) {
        this.showcase = null; this.returnBlend = 1.5;
        if (this.target) { this.showToast('Retour à la vue des capteurs', 1500); this.setTarget(null); }
      }
    }
    const fov0 = this.baseFov() * D2R;
    if (this.locked && this.userZoomed && !state.stereo) {
      this.zoomTarget = this.manualZoom; // cible suivie, zoom choisi à la molette / aux doigts
    } else if (this.locked) {
      this.zoomTarget = THREE.MathUtils.clamp((fov0 * 0.75) / fit, 1, this.maxZoom());
    } else {
      if (state.mode === 'moon') this.zoomTarget = this.menuOpen ? 1 : this.manualZoom * (this.crouchZoom || 1);
      else this.zoomTarget = state.stereo && pitch < -0.45 ? 1 : this.manualZoom;
    }
    // zoom exponentiel doux
    const k = 1 - Math.exp(-dt * (this.locked || this.target ? 1.6 : 3));
    this.zoom = Math.exp(Math.log(this.zoom) + (Math.log(this.zoomTarget) - Math.log(this.zoom)) * k);
    if (Math.abs(this.zoom - this.zoomTarget) / this.zoomTarget < 0.002) this.zoom = this.zoomTarget;

    // orientation de la vue
    if (this.locked) {
      const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), tdir, new THREE.Vector3(0, 1, 0));
      const q = new THREE.Quaternion().setFromRotationMatrix(m);
      this.qView.slerp(q, 1 - Math.exp(-dt * 6));
    } else if (this.returnBlend > 0 && !this.manual2d) {
      this.returnBlend -= dt;
      this.qView.slerp(qHead, 1 - Math.exp(-dt * 3));
    } else if (this.zoom > 1.05 && !this.manual2d) {
      const tau = 0.04 * Math.sqrt(this.zoom);
      this.qView.slerp(qHead, 1 - Math.exp(-dt / tau));
    } else {
      this.qView.copy(qHead);
    }
  }

  // direction « apparente » d'une direction monde, dans le repère du HUD (non zoomé)
  apparentDir(worldDir, qHead) {
    const inv = this.qView.clone().invert();
    const v = worldDir.clone().applyQuaternion(inv);
    if (v.z < 0) { v.x *= this.zoom; v.y *= this.zoom; }
    return v.normalize().applyQuaternion(qHead);
  }

  get manual2d() { return !state.stereo && !state.sensors2d; }

  // direction du pointeur dans le ciel (souris en 2D manuel, centre de la vue sinon)
  pointerDir() {
    if (this.manual2d && this.pointerNdc) {
      this.skyCam.updateMatrixWorld();
      const rc = new THREE.Raycaster();
      rc.setFromCamera(this.pointerNdc, this.skyCam);
      return rc.ray.direction.clone().normalize();
    }
    return null;
  }

  updateHud(dt, qHead) {
    const pitch = headPitch(qHead), yaw = headYaw(qHead);
    const moon = this.moon && state.mode === 'moon' ? this.moon : null;
    const inRover = moon && moon.inRover;
    // menu sous l'horizon
    let want = pitch < -0.42 && state.stereo;
    // balade en cours (casque, sur Terre) : le panneau de la balade est à droite ;
    // le menu complet ne s'ouvre que par son bouton « ☰ Menu »
    const tp = this.tourPanelMesh, trs0 = this.tours && this.tours.tour && state.stereo && !moon ? this.tours : null;
    if (!trs0) { tp.visible = false; this.fullMenu = false; this.tpHint = false; this.tpHole = false; }
    else {
      // rien ne doit cacher la vue : le panneau reste à droite, à 85° de « l'avant » (tpRef : la route du vaisseau,
      // ou là où l'on regardait quand l'objet de l'étape est venu devant, voir updateZoomAndView)
      if (this.ship) this.tpRef = 0; else if (!this.tpHole) this.tpRef = yaw;
      this.tpHole = true;
      if (!this.fullMenu) this.fmSeen = null;
      else if (this.fmSeen === null) { this.fmSeen = false; this.fmT = performance.now(); }
      if (this.fullMenu && pitch < -0.4) this.fmSeen = true;
      // (menu complet ouvert depuis le panneau de côté : on laisse le temps de baisser la tête)
      if (this.fullMenu && pitch > -0.3 && !(!this.fmSeen && performance.now() - this.fmT < 8000)) this.fullMenu = false;
      if (!this.fullMenu && !this.tpHint && pitch < -0.35 && Math.abs(Math.atan2(Math.sin(yaw - this.tpRef), Math.cos(yaw - this.tpRef))) < 0.8) { this.tpHint = true; this.showToast('Boutons de la balade : tournez la tête vers la droite.', 3500); }
      const show = !this.fullMenu;
      if (show && !tp.visible) this.tpClock = 1;
      tp.visible = show;
      want = !!this.fullMenu;
      if (show) {
        if ((this.tpClock += dt) > 0.4) { this.tpClock = 0; this.tourPanel.setItems(this.tourPanelItems()); }
        const a = 0.2, d = 1.05; this.tpYaw = this.tpRef - 1.48;
        tp.position.copy(this.eye).add(new THREE.Vector3(0, -Math.sin(a) * d, -Math.cos(a) * d).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.tpYaw));
        tp.quaternion.setFromEuler(new THREE.Euler(-a, this.tpYaw, 0, 'YXZ'));
      }
    }
    if (this.menuHold) { if (pitch > -0.3 || !state.stereo) this.menuHold = false; else want = false; }
    if (!state.stereo) { this.menuTab.visible = false; this.menuOpen = false; }
    else if (moon) {
      // sur la Lune on regarde souvent le sol : un bouton « Menu » sous l'horizon ouvre le menu
      if (this.menuOpen && pitch > -0.25) this.menuOpen = false;
      want = !!this.menuOpen;
      this.menuTab.visible = !this.menuOpen && pitch < -0.35;
      if (this.menuTab.visible) {
        const ty = inRover ? moon.roverYaw() - 0.95 : yaw;
        if (!this.tabShown) this.tabYaw = ty;
        if (inRover) this.tabYaw = ty;
        this.tabShown = true;
        this.menuTab.position.copy(this.eye).add(new THREE.Vector3(0, -0.95, -0.75).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.tabYaw));
        this.menuTab.quaternion.setFromEuler(new THREE.Euler(-0.9, this.tabYaw, 0, 'YXZ'));
      } else this.tabShown = false;
      if (want && this.menuAlpha === 0) this.menuYaw = this.tabYaw ?? yaw;
    } else {
      this.menuTab.visible = false;
      if (want && this.menuAlpha === 0) this.menuYaw = yaw;
    }
    const keep = !moon && !this.menuHold && this.menuAlpha > 0 && pitch < -0.3;
    this.menuAlpha = THREE.MathUtils.clamp(this.menuAlpha + (want || keep ? dt * 4 : -dt * 4), 0, 1);
    const mp = this.menu.panel.mesh;
    mp.visible = this.menuAlpha > 0;
    mp.material.opacity = this.menuAlpha;
    const dist = 1.35, ang = 0.92;
    this.menuRoot.position.copy(this.eye);
    this.menuRoot.rotation.set(0, this.menuYaw, 0);
    mp.position.set(0, -Math.sin(ang) * dist, -Math.cos(ang) * dist);
    mp.rotation.set(-ang, 0, 0);
    this.menuRoot.updateMatrixWorld();

    if (this.tapAt) { this.handleTapAt(this.tapAt); this.tapAt = null; }
    // rayon du regard
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(qHead);
    this.raycaster.set(this.eye, fwd);
    const targets = [];
    if (mp.visible) targets.push(mp);
    if (this.menuTab.visible) targets.push(this.menuTab);
    if (this.tourPanelMesh.visible) targets.push(this.tourPanelMesh);
    if (moon) targets.push(...moon.hudTargets());
    const hits = this.raycaster.intersectObjects(targets, false);
    // distance du pointeur réglable (0 = à l'infini)
    let D = state.cursorDist > 0 ? state.cursorDist : 3000;
    // sur la Lune, dans le casque : le pointeur se place à la distance de ce qu'il survole (sinon à l'infini)
    if (moon && state.stereo) {
      this.pickClock = (this.pickClock || 0) + 1;
      if (this.pickClock % 3 === 0) this.groundDist = moon.pickDistance(this.eye, new THREE.Vector3(0, 0, -1).applyQuaternion(qHead));
      const target = Number.isFinite(this.groundDist) ? this.groundDist : 3000;
      this.cursorD = this.cursorD ? Math.exp(Math.log(this.cursorD) + (Math.log(target) - Math.log(this.cursorD)) * 0.35) : target;
      D = this.cursorD;
    }
    // planète en relief : le pointeur se pose sur elle, sinon il paraît enfoncé dans le globe et gêne la vision
    if (!moon && state.stereo) {
      const t = this.bodies.reliefDist(this.sky, new THREE.Vector3(0, 0, -1).applyQuaternion(this.qView)) || D;
      if (t !== D || this.relD) { this.relD = Math.exp(Math.log(this.relD || D) + (Math.log(t) - Math.log(this.relD || D)) * 0.2); D = this.relD; if (t === state.cursorDist || (t >= 3000 && D > 2500)) this.relD = 0; }
    }
    let progress = 0, active = false, cdist = D;
    let menuUv = null;
    let hitObj = null;
    if (hits.length) {
      const h = hits[0];
      cdist = h.distance * 0.98;
      hitObj = h.object;
      if (h.object === mp) menuUv = h.uv;
    }
    // casque : pendant la lecture d'une balade, un toucher (écran, bouton du casque, manette) met en pause.
    // Le conteur se tait, le micro revient : on peut alors dire « reprends », « étape suivante », « arrête la balade ».
    if (this.tourPanelMesh.visible) {
      const on = hitObj === this.tourPanelMesh;
      // (un toucher juste après un choix au regard ne relance pas le même bouton)
      const it = this.tourPanel.update(dt, on ? hits[0].uv : null, this.tap && on && !this.tourPanel.flashId);
      if (it) { progress = this.tourPanel.progress; active = true; }
      if (on && this.tap) this.tap = false;
    }
    const trs = this.tours;
    if (this.tap && state.stereo && trs && trs.tour && !mp.visible && !menuUv && !(this.menuTab.visible && hitObj === this.menuTab)) {
      this.tap = false;
      if (trs.speaking) { trs.pause(); this.showToast('Balade en pause. Dites « reprends », « étape suivante » ou « arrête la balade » (ou touchez pour reprendre).', 6000); }
      else if (trs.paused) { trs.resume(); this.showToast('Reprise de la balade', 1500); }
      else this.tap = true;
    }
    if (mp.visible) {
      this.menu.panel.dwell = state.dwell;
      const it = this.menu.panel.update(dt, menuUv, this.tap && !!menuUv);
      if (it) { progress = this.menu.panel.progress; active = true; }
      if (this.menuClock === undefined || (this.menuClock += dt) > 1) { this.menuClock = 0; if (!it) this.menu.build(); }
    }
    if (this.menuTab.visible) {
      const on = hitObj === this.menuTab;
      const it = this.menuTabPanel.update(dt, on ? hits[0].uv : null, this.tap && on);
      if (it) { progress = this.menuTabPanel.progress; active = true; }
    }
    if (moon) {
      const r = moon.hudInteract(dt, hits[0] || null, this.tap && hitObj && hitObj !== mp);
      if (r) { progress = r.progress ?? progress; active = r.active || active; }
    }
    this.cursor.place(this.eye, qHead, cdist, progress, active);
    // pointeur central : en casque, ou avec de vrais capteurs (pas sur un PC sans gyroscope)
    this.cursor.mesh.visible = state.stereo || (!this.manual2d && this.head.sensor);
    this.toast.visible = performance.now() < this.toastUntil;
    // 2D : textes du HUD à taille à peu près constante en pixels (≈ celle d'un téléphone)
    // (≈ 425 pixels CSS par unité de tangente, comme un téléphone en portrait avec un champ de 85°, quel que soit
    // l'écran ou le réglage « Champ de vision »)
    hudK.v = state.stereo ? 1 : THREE.MathUtils.clamp((425 * Math.tan((this.baseFov() * D2R) / 2)) / Math.max(1, window.innerHeight / 2), 0.15, 1.5);
    if (this.toast.visible) {
      // (en 2D : au tiers de la demi-hauteur sous le centre, au-dessus de la barre de boutons même en paysage)
      const ty = state.stereo ? (this.tours && this.tours.tour && (this.tours.tour.hole || this.tours.tour.pairs || this.tours.tour.guide) ? -0.44 : -0.24) : -0.3 * Math.tan((this.baseFov() * D2R) / 2) * 1.1;
      this.toast.scale.setScalar(hudK.v);
      this.toast.position.copy(this.eye).add(new THREE.Vector3(0, ty, -1.1).applyQuaternion(qHead));
      this.toast.quaternion.copy(qHead);
    }

    // flèche vers la cible
    // pas de flèche quand le menu est ouvert ; elle reste jusqu'à « fin de recherche »
    const tdir = this.target && !this.target.auto && !this.menuOpen ? this.target.dir() : null;
    if (tdir) {
      const ad = this.apparentDir(tdir, qHead);
      const ring = this.target.size() * this.zoom;
      this.arrow.update(this.eye, qHead, ad, this.target.name, this.locked && this.zoom > 3 ? 1 : ring, D);
      // indique si la cible est sous l'horizon
      if (state.mode === 'earth' && this.groundHides() && tdir.y < 0) this.arrow.setText(`${this.target.name} (sous l'horizon)`);
    } else this.arrow.update(this.eye, qHead, null);

    // identification de l'objet sous le pointeur
    const menuOpen = mp.visible || hits.length > 0;
    if (!menuOpen) {
      this.hoverClock += dt;
      if (this.hoverClock > 0.12 || (!this.hoverObj && !moon)) {
        this.hoverClock = 0;
        { const s = !state.stereo ? (this.track || this.selected) : null; this.selHidden = !!(moon && s && this.skyHidden(s.dir())); }
        const pd = this.pointerDir();
        this.hoverObj = this.manual2d && !pd ? null : this.pickHover(pd);
      }
      this.track2d(dt);
      this.dwellZoom(dt);
      const sel = !state.stereo ? (this.track || this.selected) : null;
      const o = sel || (state.hoverId && !(this.tours && this.tours.tour) && // (pas de noms sous le pointeur pendant une balade)
         this.hoverObj && !(this.target && this.locked && this.hoverObj.name === (this.target.label || this.target.name).replace('\n', ' ')) ? this.hoverObj : null);
      // l'étiquette verte / rose de l'objet désigné ferait double emploi avec son repère : on la masque
      const li = o && o.li !== undefined ? o.li : -1;
      this.planes.hideId = o && o.kind === 'plane' ? o.pid : null;
      this.updateSpot();
      // sol retiré tant qu'un objet est verrouillé (ou zoomé)
      if (this._groundOn !== undefined) this.earthGround.group.visible = this._groundOn && !this.groundLifted(); // son propre nom ferait doublon avec l'étiquette
      if (li !== this._hidLbl) {
        if (this._hidLbl >= 0) this.celLabels.setVisible(this._hidLbl, true);
        if (li >= 0) this.celLabels.setVisible(li, false);
        this._hidLbl = li;
      }
      if (o && !o.noMark && !(sel && this.selHidden)) {
        const wd = o.dir();
        if (wd) {
          const lines = [(this.track === o ? '🔒 ' : '') + o.name, ...(sel || state.hoverDetails ? o.details().filter(Boolean) : [])];
          if (this.globe.on && o.key === 'Moon') this.hover.update(this.eye, qHead, null); // globe 3D : rien au milieu de l'image
          else this.hover.update(this.eye, qHead, this.apparentDir(wd, qHead), lines, o.kind === 'star' ? (sel && this.binaries && this.binaries.byName(o.name) ? 0.15 : 0.035) : o.radius() * this.zoom, D); // étoile : repère de taille fixe, quel que soit le zoom
        } else this.hover.update(this.eye, qHead, null);
      } else this.hover.update(this.eye, qHead, null);
    } else {
      this.hover.update(this.eye, qHead, null); this.hoverObj = null;
      if (this._hidLbl >= 0) { this.celLabels.setVisible(this._hidLbl, true); this._hidLbl = -1; }
    }
  }

  // En restant ~2 s sur une galaxie, une nébuleuse, un amas, la Lune ou une planète,
  // le zoom démarre comme pour un objet recherché ; il se défait quand on regarde ailleurs.
  // 2D manuel : la vue se centre sur l'objet zoomé ; le zoom se défait quand le pointeur s'en éloigne
  track2d(dt) {
    if (!this.manual2d || !this.target || !this.target.auto) { this.centerOn = null; this.awayT = 0; return; }
    const td = this.target.dir();
    if (!td) return;
    if (this.centerOn) {
      const yaw = Math.atan2(-td.x, -td.z), pitch = Math.asin(THREE.MathUtils.clamp(td.y, -1, 1));
      const m = this.head.mouse, k = 1 - Math.exp(-dt * 5);
      m.yaw += Math.atan2(Math.sin(yaw - m.yaw), Math.cos(yaw - m.yaw)) * k;
      m.pitch += (pitch - m.pitch) * k;
    }
    const pd = this.pointerDir();
    // on ne teste l'éloignement qu'une fois que la souris a bougé après le centrage
    if (pd && this.locked && this.zoom > 1.5 && !this.lockPx) {
      const lim = Math.max(this.target.size() * 1.5, THREE.MathUtils.degToRad(3) / this.zoom);
      this.awayT = pd.angleTo(td) > lim ? (this.awayT || 0) + dt : 0;
      if (this.awayT > 0.6) { this.target = null; this.locked = false; this.centerOn = null; this.zoomTarget = this.manualZoom; this.awayT = 0; }
    }
  }

  dwellZoom(dt) {
    if (!state.stereo) { this.dwellObj = null; this.dwellT = 0; return; } // en 2D : clic / double-clic à la place
    const o = this.hoverObj;
    if (this.target && this.target.auto && !this.locked && this.zoom < 1.2 && this.autoArmed) { this.target = null; this.autoArmed = false; }
    if (this.target && this.target.auto && this.locked) this.autoArmed = true;
    if (!state.autoZoom || this.target || !o || !(o.kind === 'dso' || (o.kind === 'body' && o.key !== 'Sun'))) { this.dwellObj = null; this.dwellT = 0; return; }
    if (this.dwellObj !== o.name) { this.dwellObj = o.name; this.dwellT = 0; return; }
    this.dwellT += dt;
    if (this.dwellT < 2.0) return;
    const r = o.radius();
    this.target = { name: o.name, kind: o.kind, auto: true, dir: o.dir, size: () => o.radius(),
      fit: () => this.bodyTarget(o.key).fit() }; // même cadrage que « zoom sur Saturne »
    void r;
    this.locked = false; this.autoArmed = false;
    this.dwellObj = null; this.dwellT = 0;
    if (this.manual2d) { this.centerOn = true; this.lockPx = this.lastPx || { x: 0, y: 0 }; }
    this.menu && this.menu.build();
  }

  // ---------- identification au pointeur ----------
  hoverCandidates() {
    if (this._hoverC) return this._hoverC;
    const c = [], st = this.stars;
    const fmt = (x, d = 1) => x.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
    const ly = (pc) => (pc > 0 ? `${fmt(pc * 3.2616, pc * 3.26 < 10 ? 1 : 0)} années-lumière` : 'distance inconnue');
    for (const [i, name, mag, bayer] of this.stars.names) {
      const ci = this.stars.ci ? this.stars.ci[i] : 0.6;
      const col = ci < 0 ? 'bleue' : ci < 0.3 ? 'blanc-bleu' : ci < 0.6 ? 'blanche' : ci < 0.9 ? 'jaune' : ci < 1.4 ? 'orangée' : 'rouge';
      c.push({ kind: 'star', name, mag, li: this.labelOfStar && this.labelOfStar.get(name), get local() { return st.dir(i); }, dir: () => this.sky.localToWorldDir(st.dir(i)), radius: () => this.binaries.markRadius(i), ...(this.binaries.byIdx.has(i) ? { fit: () => this.binaries.fit(i) } : {}), // position à l'époque affichée
        details: () => [`Étoile ${col} · magnitude ${fmt(mag)}`, this.binaries.info(i) || `${ly(this.stars.dist[i])}${bayer ? ' · ' + bayer : ''}`] });
    }
    const TYPES = { s: 'Galaxie spirale', s0: 'Galaxie lenticulaire', sd: 'Galaxie naine', e: 'Galaxie elliptique', i: 'Galaxie irrégulière', g: 'Galaxie', gg: 'Amas de galaxies',
      oc: 'Amas ouvert', gc: 'Amas globulaire', pn: 'Nébuleuse planétaire', snr: 'Rémanent de supernova', rn: 'Nébuleuse par réflexion', sfr: 'Région de formation d\'étoiles', en: 'Nébuleuse en émission', pos: 'Groupe d\'étoiles' };
    for (const o of this.dso.list) {
      c.push({ kind: 'dso', li: o.li, galaxy: o.kind === 'galaxy', name: o.name ? `${o.id} — ${o.name}` : o.id, mag: o.mag + 1.5, local: o.local, radius: () => o.angSize / 2,
        details: () => { const ph = this.photos && (this.photos.byKey.get(o.id) || (o.ngc && this.photos.byKey.get(o.ngc))); return [`${TYPES[o.type] || 'Objet du ciel profond'} · magnitude ${fmt(o.mag)}`, `Taille ${fmt(o.dim[0], 0)}′ × ${fmt(o.dim[1], 0)}′${o.ngc ? ' · ' + o.ngc : ''}`, ...(ph && ph[0].cr ? [`Photo : ${ph[0].cr.slice(0, 60)}`] : [])]; } });
    }
    // photos d'objets absents de notre catalogue (IC, Sharpless, Barnard…) : nom affiché quand on les touche
    if (this.photos) {
      const known = new Set(); for (const o of this.dso.list) { known.add(o.id); if (o.ngc) known.add(o.ngc); }
      const groups = new Map();
      for (const t of this.photos.tiles) {
        if ((t.k && known.has(t.k)) || !t.n) continue;
        if (!groups.has(t.n)) groups.set(t.n, []);
        groups.get(t.n).push(t);
      }
      for (const [name, tiles] of groups) {
        const local = tiles.reduce((a, t) => a.add(t.center), new THREE.Vector3()).normalize();
        const rad = Math.max(...tiles.map((t) => t.center.angleTo(local) + t.radius * 0.6));
        c.push({ kind: 'photo', name, mag: 8, local, radius: () => rad,
          visible: () => tiles.some((t) => t.state === 'ready' && t.alpha > 0.2),
          details: () => ['Photographie', ...(tiles[0].cr ? [`Photo : ${tiles[0].cr.slice(0, 60)}`] : [])] });
      }
    }
    this._hoverC = c;
    return c;
  }

  // sur la Lune : cette direction du ciel est-elle cachée par le sol, un rocher, la station ou la jeep ?
  skyHidden(d) { return !!(d && state.mode === 'moon' && this.moon && this.moon.hidesSky(this.eye, d)); }

  // (all : tableau où ranger tous les objets proches, avec leur score)
  pickHover(dirOverride = null, limDeg = 2.6, all = null) {
    const fwd = dirOverride || new THREE.Vector3(0, 0, -1).applyQuaternion(this.qView);
    if (this.holeOn() || this.skyHidden(fwd)) return null;
    const rot = new THREE.Matrix4().extractRotation(this.celestial.matrixWorld);
    const lim = THREE.MathUtils.degToRad(limDeg) / this.zoom; // ≈ 2,6° à l'écran
    let best = null, bestScore = Infinity;
    const w = new THREE.Vector3();
    const consider = (o, dir, mag, radius) => {
      const a = dir.angleTo(fwd);
      if (a > lim + radius) return;
      if (this.groundHides() && dir.y < -0.01) return; // caché par le sol
      let score = Math.max(0, a - radius) / lim + mag * 0.04; // les objets brillants l'emportent
      // pointeur à l'intérieur d'une galaxie ou d'une nébuleuse : elle passe avant les étoiles faibles qu'elle contient
      if (o.kind === 'dso' && a < radius * 0.9) score = Math.min(score, 0.05);
      if (o.kind === 'photo' && a < radius) score = Math.min(score, 0.3);
      if (all) all.push({ o, score });
      if (score < bestScore) { bestScore = score; best = o; }
    };
    for (const o of this.hoverCandidates()) {
      if (o.kind === 'dso' && !state.dso) continue;
      if (o.kind === 'photo' && (!state.dso || !o.visible())) continue;
      w.copy(o.local).applyMatrix4(rot);
      consider(o, w, o.mag, o.radius());
    }
    const fmt = (x, d = 1) => x.toLocaleString('fr-FR', { maximumFractionDigits: d });
    for (const [key, b] of Object.entries(this.sky.bodies)) {
      if (!state.planets && !['Sun', 'Moon', 'Earth'].includes(key)) continue;
      const dir = this.sky.localToWorldDir(b.local);
      consider({ kind: 'body', key, name: FR_NAMES[key], dir: () => this.sky.bodies[key] && this.sky.localToWorldDir(this.sky.bodies[key].local),
        radius: () => (this.sky.bodies[key] ? this.sky.bodies[key].angRadius : 0),
        details: () => {
          const bb = this.sky.bodies[key]; if (!bb) return [];
          const au = bb.distKm / 149597870.7;
          const dist = au > 0.1 ? `${fmt(au, 2)} UA (${fmt(bb.distKm / 1e6, 0)} millions de km)` : `${fmt(bb.distKm, 0)} km`;
          const diam = bb.angRadius * 2 * 206265;
          const ill = Math.round((1 + Math.cos(bb.phaseAngle * Math.PI / 180)) * 50);
          return [`Magnitude ${fmt(bb.mag)} · ${dist}`, `Diamètre apparent ${diam > 120 ? fmt(diam / 60, 1) + '′' : fmt(diam, 1) + '″'}${key !== 'Sun' ? ` · éclairée à ${ill} %` : ''}`];
        } }, dir, Math.min(b.mag, 6), b.angRadius);
    }
    if (state.mode === 'earth' && this.sats.ready && (state.iss || state.satellites || state.starlink)) {
      for (const sat of this.sats.list) {
        if (!sat.world || !(sat.isIss ? state.iss : sat.extra ? state.starlink : state.satellites)) continue;
        if (!sat.vis && !(sat.isIss && this.sats.hideIss) && sat.name !== this.sats.forceName) continue;
        consider({ kind: 'sat', isIss: !!sat.isIss, fit: () => this.satFit(sat), name: sat.label || sat.name, dir: () => sat.world, radius: () => 0.004,
          details: () => [`Satellite artificiel${sat.lit ? ' éclairé' : " dans l'ombre de la Terre"}`, sat.lit && sat.mag < 50 ? `Magnitude ${fmt(sat.mag, 1)}` : '', sat.range ? `À ${fmt(sat.range, 0)} km` : ''].filter(Boolean) }, sat.world, sat.isIss ? -2 : (sat.mag < 50 ? sat.mag : 4), 0);
      }
    }
    if (state.mode === 'earth' && state.aircraft && this.planes.group.visible) {
      for (const p of this.planes.list()) {
        const w = p.world;
        consider({ kind: 'plane', pid: p.id, name: `✈ ${p.call || p.reg || p.id.toUpperCase()}`, dir: () => p.world || w, radius: () => 0.003,
          details: () => [[p.type, p.reg, p.desc].filter(Boolean).join(' · ') || 'Avion en vol',
            `Altitude ${fmt(Math.round(p.curAlt / 10) * 10, 0)} m · ${fmt(p.gs * 3.6, 0)} km/h${p.trk != null ? ` · cap ${Math.round(p.trk)}°` : ''}`,
            `À ${fmt(p.dist / 1000, 1)} km · données ${this.planes.source || 'ADS-B'}`] }, w, 3, 0);
      }
    }
    if (all) for (const { o } of all) if (o.local && !o.dir) { const l = o.local; o.dir = () => this.sky.localToWorldDir(l); }
    if (best && best.local && !best.dir) {
      const loc = best.local;
      best.dir = () => this.sky.localToWorldDir(loc);
    }
    return best;
  }
}
