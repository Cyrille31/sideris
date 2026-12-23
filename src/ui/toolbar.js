// Barre d'outils du mode 2D (en bas à gauche) : menus déroulants Temps, Lieu, Lune, Affichage et
// Recherche ; le bouton ☰ (en haut à gauche) ouvre le menu général.
import { MoonBox } from './moonbox.js';
import { CtxMenu } from './ctxmenu.js';
import L from 'leaflet';
import { listScenarios, saveScenario, deleteScenario, applyScenario, exportScenario, importScenarios } from './scenarios.js';
import { installApp, isStandalone } from './install.js';
import { TOURS } from './tours.js';
import { frVoices, bestVoice, voiceRegion } from './narrator.js';
import 'leaflet/dist/leaflet.css';
import { loadRoom, clearRoom } from '../vr/roomscan.js';
import { state, setState, onState, STAR_NAME_MAGS, MOON_SITES, MAX_STARS_STEPS } from '../state.js';
import { CITIES, TOGGLES } from './lists.js';
import { SPEEDS, fmtSpeed } from '../vr/menu.js';
import { Cursors, cursorParams, SIDES } from './cursors.js';

const $ = (sel, root = document) => root.querySelector(sel);
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
};
const pad = (n) => String(n).padStart(2, '0');
// date au format 25/12/2026
export const fmtDate = (d) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;

// champ de la clé API Claude (dialogue avec l'équipage lunaire) ; la clé reste sur cet appareil
export function claudeKeyField(h, toast) {
  const inp = h('input', { type: 'password', placeholder: 'sk-ant-…', autocomplete: 'off', value: state.claudeKey || '' });
  const save = () => { setState({ claudeKey: inp.value.trim() }); toast(inp.value.trim() ? 'Clé API Claude enregistrée sur cet appareil.' : 'Clé API Claude effacée.'); };
  inp.addEventListener('change', save);
  return h('div', {}, h('label', {}, '🧑‍🚀 Clé API Claude (dialogue avec l\'équipage sur la Lune)'),
    h('div', { class: 'row' }, inp, h('button', { onclick: () => { inp.value = ''; save(); } }, 'Effacer')),
    h('p', { class: 'hint' }, 'Créez une clé sur console.anthropic.com (usage facturé par Anthropic). Elle est gardée seulement sur cet appareil et envoyée uniquement à api.anthropic.com.'));
}
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

export class Toolbar {
  constructor(app, toast) {
    this.app = app;
    this.toast = toast;
    this.open = null;
    this.root = h('div', { id: 'toolbar', class: 'hidden' });
    this.panel = h('div', { id: 'tbPanel', class: 'hidden' });
    // ligne d'état : toucher la date, l'heure, la vitesse ou le lieu ouvre le menu correspondant
    const part = (title, fn) => h('button', { title, onclick: fn });
    this.clockParts = [part('Modifier la date', () => this.openTime('date')), part('Modifier l\'heure', () => this.openTime('hour')),
      part('Vitesse du temps', () => this.openTime('speed')), part('Changer de lieu', () => { const id = state.mode === 'moon' ? 'moon' : 'place'; if (this.open !== id) this.toggle(id); })];
    this.clock = h('div', { id: 'tbClock' }, this.clockParts);
    // clavier ouvert (saisie d'une recherche) : le menu remonte en haut de l'écran, au-dessus du clavier,
    // pour que les résultats et les boutons restent visibles
    const vv = window.visualViewport;
    if (vv) {
      const fit = () => {
        const inPanel = document.activeElement && this.panel.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
        const on = !!(this.open && inPanel && window.innerHeight - vv.height > 120);
        this.panel.classList.toggle('kbd', on);
        this.panel.style.top = on ? `${Math.round(vv.offsetTop + 8)}px` : '';
        this.panel.style.maxHeight = on ? `${Math.round(vv.height - 16)}px` : '';
      };
      vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
      this.panel.addEventListener('focusin', () => setTimeout(fit, 350));
      this.panel.addEventListener('focusout', () => setTimeout(fit, 350));
    }
    const bar = h('div', { class: 'tbButtons' });
    for (const [id, icon, label] of [['time', '🕒', 'Temps'], ['place', '📍', 'Lieu'], ['sens', '✋', 'Manuel'], ['view', '👁', 'Affichage'], ['search', '🔍', 'Chercher'], ['cursors', '🎚', 'Curseurs']]) {
      if (id === 'sens') {
        // bascule manuel (doigts / souris) ⇄ capteurs (la vue suit les mouvements du téléphone)
        const b = h('button', { 'data-p': id, title: 'Manuel ou capteurs', onclick: () => setState({ sensors2d: !state.sensors2d }) }, h('b', {}, icon), h('span', {}, label));
        const upd = () => { b.firstChild.textContent = state.sensors2d ? '📱' : '✋'; b.lastChild.textContent = state.sensors2d ? 'Capteurs' : 'Manuel'; };
        upd(); onState(upd);
        bar.append(b);
        continue;
      }
      bar.append(h('button', { 'data-p': id, title: label, onclick: () => this.toggle(id) }, h('b', {}, icon), h('span', {}, label)));
      // petit bouton pause / lecture juste à côté du bouton Temps
      if (id === 'time') {
        this.pauseBtn = h('button', { class: 'tbPause', title: 'Pause / lecture', onclick: () => { this.app.timeAnim = null; setState({ paused: !state.paused }); } }, '⏸');
        bar.append(this.pauseBtn);
      }
    }
    this.root.append(this.panel, bar, this.clock);
    document.body.append(this.root);
    this.cursors = new Cursors(app, this);
    this.moonBox = new MoonBox(app);
    this.ctx = new CtxMenu(app, this);
    guardSliders();
    window.addEventListener('popstate', (e) => { if (this.skipPop || this.bigMap) { e.stopImmediatePropagation(); if (this.skipPop) this.skipPop = false; else this.bigMap(true); return; } if (this.hist) this.close(true); }, true);
    // les clics dans la barre ne doivent pas faire tourner le ciel
    for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'wheel']) this.root.addEventListener(ev, (e) => e.stopPropagation());
    // toucher le ciel à côté du menu le ferme
    document.getElementById('view').addEventListener('pointerdown', () => { if (this.open) this.close(); });
    onState(() => { if (this.pauseBtn) this.pauseBtn.textContent = state.paused ? '▶' : '⏸'; });
    // un réglage changé ailleurs (voix, curseur…) met le menu ouvert à jour, à la même position de défilement ;
    // pas pendant qu'un doigt touche le menu (la jauge en cours de glissement serait remplacée)
    this.touching = false;
    this.panel.addEventListener('pointerdown', () => { this.touching = true; }, true);
    const up = () => { if (!this.touching) return; this.touching = false; if (this.pending) { this.pending = false; this.refresh(); } };
    document.addEventListener('pointerup', up, true); document.addEventListener('pointercancel', up, true);
    onState(() => {
      if (!this.open || this.open === 'place' || this.open === 'search' || this.panel.contains(document.activeElement)) return;
      if (this.touching) { this.pending = true; return; }
      this.refresh();
    });
    setInterval(() => this.tick(), 250);
  }

  show(on) { this.root.classList.toggle('hidden', !on); if (!on) this.close(); }
  // bouton « retour » du téléphone : il ferme le menu ouvert au lieu de quitter l'application
  // (une entrée d'historique est ajoutée à l'ouverture d'un menu, retirée à sa fermeture)
  pushHist() { if (!this.hist) { this.hist = true; history.pushState({ sideris: 'menu' }, ''); } }
  close(fromBack = false) {
    if (this.hist && !fromBack) { this.hist = false; history.back(); }
    if (fromBack) this.hist = false;
    this.open = null; this.panel.classList.add('hidden'); if (this.cursors) this.cursors.layout(); this.root.querySelectorAll('.tbButtons button').forEach((b) => b.classList.remove('on')); document.getElementById('exitBtn')?.classList.remove('on'); }
  // bouton ☰ : menu général (mode, voix, clé Claude, écran d'accueil)
  toggleMenu() { this.toggle('mode'); document.getElementById('exitBtn')?.classList.toggle('on', this.open === 'mode'); }
  // menu Temps ouvert directement sur la date, l'heure ou la vitesse
  openTime(focus) {
    if (this.open !== 'time') this.toggle('time');
    this.timeFocus = focus; this.dateEdit = focus !== 'speed';
    this.render(); if (this.cursors) this.cursors.layout();
  }
  toggle(id) {
    if (this.open === id) return this.close();
    this.open = id; this.dateEdit = false; this.timeFocus = null;
    this.pushHist();
    this.root.querySelectorAll('.tbButtons button').forEach((b) => b.classList.toggle('on', b.dataset.p === id));
    this.panel.classList.remove('hidden');
    this.panel.classList.toggle('atBottom', id === 'time');
    this.render();
    this.panel.scrollTop = 0; this.panel.scrollLeft = 0; // chaque menu s'ouvre en haut
    if (this.cursors) this.cursors.layout();
  }

  tick() {
    const d = this.app.simDate;
    const moon = state.mode === 'moon';
    const T = [fmtDate(d), `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`, state.paused ? '⏸' : fmtSpeed(state.timeSpeed), moon ? this.app.siteName() : state.placeName || 'Lieu'];
    this.clockParts.forEach((b, i) => { if (b.textContent !== T[i]) b.textContent = T[i]; });
    const txt = `${T[0]} · ${T[1]}`;
    document.querySelectorAll('.tbTimeNow').forEach((t) => { t.textContent = txt; });
    document.querySelectorAll('.tbWheel').forEach((w) => w._draw && w._draw());
    document.querySelectorAll('.tbDateBox').forEach((w) => w._sync && w._sync());
  }

  // nouveau rendu du menu ouvert en gardant la position de défilement
  refresh() { const st = this.panel.scrollTop; this.render(); this.panel.scrollTop = st; }
  render() {
    const p = this.panel;
    p.innerHTML = '';
    p.append(h('button', { class: 'tbClose', title: 'Fermer', onclick: () => this.close() }, '✕'));
    this['render_' + this.open](p);
  }

  // même contenu qu'un menu, dans un autre conteneur (blocs de l'écran d'accueil)
  renderInto(id, el) { el.innerHTML = ''; this['render_' + id](el); }

  // ---------------- Temps ----------------
  // panneau compact posé en bas de l'écran (il recouvre les boutons) : le ciel reste dégagé
  // pour voir le temps passer
  render_time(p) {
    const app = this.app, focus = p === this.panel ? this.timeFocus : null;
    if (focus === 'speed') {
      p.append(h('h3', {}, 'Vitesse du temps'));
      p.append(h('div', { class: 'row wrap' }, h('button', { class: state.paused ? 'on' : '', onclick: () => { app.timeAnim = null; setState({ paused: !state.paused }); } }, state.paused ? '▶ Reprendre' : '⏸ Pause'),
        SPEEDS.map((v) => h('button', { class: !state.paused && Math.abs(v - state.timeSpeed) < 1e-6 ? 'on' : '', onclick: () => { app.timeAnim = null; setState({ timeSpeed: v, paused: false }); } }, fmtSpeed(v)))));
      p.append(h('div', { class: 'row' }, h('button', { onclick: () => { this.timeFocus = null; this.refresh(); if (this.cursors) this.cursors.layout(); } }, '🕒 Date et heure')));
      return;
    }
    // une molette par unité : on fait glisser (ou rouler) chaque colonne, un toucher en haut ou en bas = un pas
    const COLS = [['d', 'Jour', 'Date', 1], ['mo', 'Mois', 'Month', 1], ['y', 'Année', 'FullYear', 1], ['h', 'Heure', 'Hours', 1], ['mi', 'Min', 'Minutes', 1]];
    const MO = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
    const at = (u, n) => {
      const d = new Date(app.simTime);
      if (u === 'y' || u === 'mo') {
        // même jour du mois, ramené au dernier jour si le mois est plus court (31 → 30)
        const day = d.getDate(); d.setDate(1);
        if (u === 'y') d.setFullYear(d.getFullYear() + n); else d.setMonth(d.getMonth() + n);
        const last = new Date(d); last.setMonth(last.getMonth() + 1, 0); d.setDate(Math.min(day, last.getDate()));
      } else if (u === 'd') d.setDate(d.getDate() + n);
      else d.setTime(d.getTime() + n * (u === 'h' ? 3600e3 : 60e3));
      return d;
    };
    const show = (u, d) => (u === 'd' ? pad(d.getDate()) : u === 'mo' ? MO[d.getMonth()] : u === 'y' ? String(d.getFullYear()) : u === 'h' ? `${pad(d.getHours())} h` : pad(d.getMinutes()));
    const ROW = 26;
    const wheels = h('div', { class: 'tbWheels' }, COLS.map(([u, label]) => {
      const rows = [-2, -1, 0, 1, 2].map((k) => h('div', { class: k ? '' : 'cur' }));
      const strip = h('div', { class: 'strip' }, rows), box = h('div', { class: 'tbWheel', 'data-u': u, title: label }, strip);
      let off = 0, drag = null, raf = 0;
      const draw = () => { rows.forEach((r, i) => { const d = at(u, i - 2); r.textContent = isNaN(d.getTime()) ? '' : show(u, d); }); strip.style.transform = `translateY(${off - ROW}px)`; };
      const turn = (n) => { const d = at(u, n); if (isNaN(d.getTime())) return; app.timeAnim = null; app.simTime = d.getTime(); this.tick(); };
      const move = (dy) => { off += dy; const n = -Math.round(off / ROW); if (n) { off += n * ROW; turn(n); } draw(); };
      const settle = () => { cancelAnimationFrame(raf); const f = () => { off *= 0.7; if (Math.abs(off) < 0.5) { off = 0; draw(); return; } draw(); raf = requestAnimationFrame(f); }; f(); };
      box.addEventListener('pointerdown', (e) => { e.preventDefault(); cancelAnimationFrame(raf); box.setPointerCapture(e.pointerId); drag = { y: e.clientY, y0: e.clientY, t: e.timeStamp, v: 0, moved: false }; });
      box.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const dy = e.clientY - drag.y, dt = Math.max(1, e.timeStamp - drag.t);
        drag.v = 0.6 * drag.v + 0.4 * (dy / dt); drag.y = e.clientY; drag.t = e.timeStamp;
        if (Math.abs(e.clientY - drag.y0) > 5) drag.moved = true;
        if (drag.moved) move(dy);
      });
      const end = (e) => {
        if (!drag) return;
        const g = drag; drag = null;
        if (!g.moved) { const r = box.getBoundingClientRect(), k = Math.round((e.clientY - r.top - r.height / 2) / ROW); if (k && e.type === 'pointerup') turn(k); return; }
        // élan : la molette continue en ralentissant
        let v = e.timeStamp - g.t > 80 ? 0 : g.v, t = performance.now();
        const f = (now) => { const dt = Math.min(50, now - t); t = now; v *= Math.exp(-dt / 350); if (Math.abs(v) < 0.03) { settle(); return; } move(v * dt); raf = requestAnimationFrame(f); };
        raf = requestAnimationFrame(f);
      };
      box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
      box.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); turn(Math.sign(e.deltaY)); }, { passive: false });
      box._draw = () => { if (!drag) draw(); }; draw();
      return h('div', { class: 'tbWheelCol' }, h('small', {}, label), box);
    }));
    // les molettes et la saisie au clavier n'apparaissent que lorsqu'on veut modifier la date
    // (champs jour / mois / année / heure : les années peuvent être négatives, bouton ±)
    const fld = (w, len, label) => h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: len, 'aria-label': label, style: `width:${w}` });
    const fd = fld('2.4em', 2, 'jour'), fm = fld('2.4em', 2, 'mois'), fy = fld('3.9em', 6, 'année'), fh = fld('2.4em', 2, 'heure'), fmin = fld('2.4em', 2, 'minute');
    const F = [fd, fm, fy, fh, fmin];
    const fill = () => { const d = new Date(app.simTime); fd.value = pad(d.getDate()); fm.value = pad(d.getMonth() + 1); fy.value = d.getFullYear(); fh.value = pad(d.getHours()); fmin.value = pad(d.getMinutes()); F.forEach((f) => f.classList.remove('bad')); };
    let typed = false;
    const apply = () => {
      const v = F.map((f) => (/^\s*-?\d+\s*$/.test(f.value) ? parseInt(f.value, 10) : NaN));
      const last = new Date(0); last.setFullYear(v[2], v[1], 0);
      const ok = [v[0] >= 1 && v[0] <= (last.getDate() || 31), v[1] >= 1 && v[1] <= 12, Math.abs(v[2]) <= 99999, v[3] >= 0 && v[3] <= 23, v[4] >= 0 && v[4] <= 59];
      F.forEach((f, k) => f.classList.toggle('bad', !ok[k]));
      if (!ok.every(Boolean)) return false;
      const d = new Date(0);
      d.setFullYear(v[2], v[1] - 1, v[0]); // setFullYear : les années 0 à 99 et négatives sont prises telles quelles
      d.setHours(v[3], v[4], 0, 0);
      app.timeAnim = null; app.simTime = d.getTime(); typed = false; this.tick();
      return true;
    };
    F.forEach((f, k) => {
      f.addEventListener('click', () => f.select());
      f.addEventListener('input', () => {
        typed = true; f.classList.remove('bad');
        // champ rempli : on passe au suivant
        const s = f.value.replace(/[^\d-]/g, ''); if (s !== f.value) f.value = s;
        // (sauf l'année, qui peut avoir de 1 à 5 chiffres : espace ou « suivant »)
        if (k < 4 && k !== 2 && /^\d\d$/.test(s)) { F[k + 1].focus(); F[k + 1].select(); }
      });
      f.addEventListener('keydown', (e) => { e.stopPropagation(); if (k < 4 && / |\/|:/.test(e.key) && e.key.length === 1) { e.preventDefault(); if (f.value) { F[k + 1].focus(); F[k + 1].select(); } } if (e.key === 'Enter') { e.preventDefault(); if (apply()) f.blur(); } });
    });
    const ed = h('div', { class: 'row tbDateEd' }, fd, h('span', {}, '/'), fm, h('span', {}, '/'), fy,
      h('button', { title: 'Changer le signe de l\'année (années négatives : avant notre ère, l\'an 0 = 1 av. J.-C.)', onclick: () => { fy.value = -(parseInt(fy.value, 10) || 0); typed = true; } }, '±'),
      fh, h('span', {}, ':'), fmin, h('button', { class: 'ok', title: 'Aller à cette date', onclick: () => apply() }, 'OK'));
    const box = h('div', { class: 'tbDateBox' }, ed, wheels);
    // les champs suivent les molettes et le temps qui passe, sauf pendant la saisie
    box._sync = () => { if (this.dateEdit && !typed && !F.includes(document.activeElement)) fill(); };
    const btn = h('button', { class: 'tbDateBtn' });
    const upd = () => { box.classList.toggle('hidden', !this.dateEdit); btn.textContent = this.dateEdit ? '▴ Fermer' : '✏ Modifier'; if (this.dateEdit) { typed = false; fill(); } if (this.cursors) this.cursors.layout(); };
    const flip = () => { this.dateEdit = !this.dateEdit; upd(); };
    btn.onclick = flip;
    const now = h('div', { class: 'big tbTimeNow', title: 'Modifier la date et l\'heure', onclick: flip });
    p.append(h('div', { class: 'tbDateRow' }, now, btn), box); upd();
    // ouvert en touchant la date ou l'heure : les molettes concernées sont mises en avant
    if (focus) wheels.classList.add(focus === 'hour' ? 'fHour' : 'fDate');
    p.append(h('div', { class: 'row tbGo' },
      h('button', { onclick: () => this.goTime('now') }, '⏱ Maintenant'),
      h('button', { onclick: () => this.goTime('set') }, '🌇 Coucher'),
      h('button', { onclick: () => this.goTime('night') }, '🌙 Nuit'),
      h('button', { onclick: () => this.goTime('rise') }, '🌅 Lever')));
    const sel = h('select', { onchange: (e) => setState({ timeSpeed: +e.target.value, paused: false }) },
      SPEEDS.map((v) => h('option', { value: v, selected: Math.abs(v - state.timeSpeed) < 1e-6 }, fmtSpeed(v))));
    if (!SPEEDS.some((v) => Math.abs(v - state.timeSpeed) < 1e-6)) sel.prepend(h('option', { value: state.timeSpeed, selected: true }, fmtSpeed(state.timeSpeed)));
    p.append(h('div', { class: 'row' },
      h('button', { title: 'Plus lent / à rebours', onclick: () => app.menu.shiftSpeed(-1) }, '⏪'),
      h('button', { title: 'Pause / lecture', onclick: () => { app.timeAnim = null; setState({ paused: !state.paused }); } }, state.paused ? '▶' : '⏸'),
      h('button', { title: 'Plus rapide', onclick: () => app.menu.shiftSpeed(1) }, '⏩'), sel));
    this.tick();
  }

  // le menu s'efface et l'on va progressivement à la date demandée
  goTime(kind) {
    const msg = this.app.goTime(kind);
    this.close();
    if (msg && !/…$/.test(msg)) this.toast(msg);
  }

  // ---------------- Lieu ----------------
  render_place(p) {
    p.append(h('h3', {}, 'Lieu d\'observation'));
    const cur = h('div', { class: 'big' }, `${state.placeName || 'Lieu'} — ${state.lat.toFixed(3)}°, ${state.lon.toFixed(3)}°`);
    p.append(cur);
    const setLoc = (lat, lon, name) => {
      setState({ lat: +(+lat).toFixed(4), lon: +(+lon).toFixed(4), placeName: name, mode: 'earth' });
      if (this.app.sky.mode === 'moon') this.app.enterMode('earth');
      cur.textContent = `${name} — ${state.lat.toFixed(3)}°, ${state.lon.toFixed(3)}°`;
      if (this.marker) { this.marker.setLatLng([state.lat, state.lon]); this.map.panTo([state.lat, state.lon]); }
    };
    p.append(h('div', { class: 'row' }, h('button', { onclick: () => {
      if (!navigator.geolocation) return this.toast('Géolocalisation indisponible');
      navigator.geolocation.getCurrentPosition((pos) => setLoc(pos.coords.latitude, pos.coords.longitude, 'Ma position'), () => this.toast('Position refusée ou indisponible'));
    } }, '📍 Ici (ma position)')));
    const { q, res, search } = this.placeSearch((lat, lon, name) => { setLoc(lat, lon, name); this.toast(`Lieu : ${name}`); });
    p.append(h('label', {}, 'Entrez le lieu désiré :'), h('div', { class: 'row' }, q, h('button', { onclick: () => search(true) }, 'Chercher')), res);
    // … ou une ville de la liste
    p.append(h('label', {}, '… ou une ville de la liste :', h('select', { onchange: (e) => { const c = CITIES[+e.target.value]; if (c) { setLoc(c[1], c[2], c[0]); this.toast(`Lieu : ${c[0]}`); } } },
      h('option', { value: '' }, '— choisir —'), CITIES.map(([cn], i) => h('option', { value: i, selected: cn === state.placeName }, cn)))));
    // horizon réel et hauteur d'observation
    p.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!state.realHorizon, onchange: (e) => setState({ realHorizon: e.target.checked }) }),
      ' Montrer le vrai relief et les bâtiments autour (montagnes, maisons qui bouchent l\'horizon)'));
    const eyeOut = h('b', {}, `${state.eyeHeight ?? 1.7} m`);
    p.append(h('label', {}, 'Hauteur des yeux au-dessus du sol : ', eyeOut,
      h('input', { type: 'range', min: 0.5, max: 100, step: 0.5, value: state.eyeHeight ?? 1.7, oninput: (e) => { eyeOut.textContent = `${e.target.value} m`; }, onchange: (e) => setState({ eyeHeight: +e.target.value }) }),
      h('span', { class: 'hint' }, 'Ex. : 1,7 m debout, 10 m sur un balcon au 3e étage, 30 m en haut d\'une tour.')));
    const mapDiv = h('div', { id: 'tbMap', title: 'Ouvrir la grande carte', onclick: () => this.openMap(setLoc) });
    p.append(h('button', { onclick: () => this.openMap(setLoc) }, '🗺 Choisir sur la grande carte'), mapDiv);
    // aperçu : la carte, elle, s'ouvre en grand
    requestAnimationFrame(() => {
      this.map = L.map(mapDiv, { zoomControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, boxZoom: false, keyboard: false }).setView([state.lat, state.lon], 5);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(this.map);
      this.marker = L.circleMarker([state.lat, state.lon], { radius: 8, color: '#ffd166', weight: 3 }).addTo(this.map);
    });
  }

  // champ de recherche d'un lieu et liste des résultats (menu Lieu et grande carte)
  placeSearch(onPick) {
    const q = h('input', { type: 'search', placeholder: 'Ville, adresse, lieu-dit… ou « 43.6, 1.44 »', enterkeyhint: 'search' });
    const res = h('div', { class: 'tbResults' });
    let seq = 0, timer = 0;
    const search = async (online = true) => {
      const text = q.value.trim();
      const my = ++seq;
      res.innerHTML = '';
      if (!text) return;
      // coordonnées tapées directement : « 43.6, 1.44 » ou « 43,6 1,44 »
      const c = text.replace(/[°NnEe]/g, ' ').match(/^\s*(-?\d+(?:[.,]\d+)?)\s*[;, ]\s*(-?\d+(?:[.,]\d+)?)\s*$/);
      const show = (list) => { res.innerHTML = ''; list.slice(0, 8).forEach((r) => res.append(h('button', { onclick: () => { res.innerHTML = ''; seq++; q.value = r.name.split(',')[0]; q.blur(); onPick(r.lat, r.lon, r.name.split(',')[0]); } }, r.name))); };
      if (c) {
        const la = +c[1].replace(',', '.'), lo = +c[2].replace(',', '.');
        if (Math.abs(la) <= 90 && Math.abs(lo) <= 180) return show([{ name: `Coordonnées ${la}°, ${lo}°`, lat: la, lon: lo }]);
      }
      const n = text.toLowerCase();
      const local = CITIES.filter(([cn]) => cn.toLowerCase().includes(n)).map(([cn, la, lo]) => ({ name: cn, lat: la, lon: lo }));
      show(local);
      if (!online || text.length < 3) return;
      try {
        const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=6&accept-language=fr&q=${encodeURIComponent(text)}`);
        const js = await r.json();
        if (my !== seq) return; // une recherche plus récente est en cours
        const all = [...local, ...js.map((x) => ({ name: x.display_name, lat: +x.lat, lon: +x.lon }))];
        if (!all.length) res.append(h('p', { class: 'hint' }, 'Aucun lieu trouvé.')); else show(all);
      } catch (e) { if (!local.length && my === seq) res.append(h('p', { class: 'hint' }, 'Recherche en ligne indisponible.')); }
    };
    // recherche pendant la frappe (en ligne après une courte pause)
    q.addEventListener('input', () => { search(false); clearTimeout(timer); timer = setTimeout(() => search(true), 600); });
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(timer); search(true); } });
    return { q, res, search };
  }

  // carte du monde sur presque tout l'écran : toucher pour placer le point, puis valider
  openMap(setLoc) {
    if (this.bigMap) return;
    const div = h('div', { class: 'map' }), info = h('span', {}, 'Touchez la carte pour choisir le lieu');
    let pick = null;
    const ok = h('button', { class: 'ok', disabled: true, onclick: () => { const q = pick; this.bigMap(); setLoc(q.lat, q.lon, q.name); this.toast(`Lieu : ${q.name}`); } }, '✔ Choisir ce lieu');
    const S = this.placeSearch((lat, lon, name) => { map.setView([lat, lon], 11); choose(lat, lon, name, [lat, lon]); });
    const box = h('div', { id: 'bigMap' }, h('div', { class: 'find' }, S.q, h('button', { title: 'Chercher ce lieu', onclick: () => S.search(true) }, '🔍'), S.res), div, h('div', { class: 'bar' }, info, ok, h('button', { onclick: () => this.bigMap() }, '✕ Fermer')));
    document.body.append(box);
    for (const ev of ['pointerdown', 'touchstart', 'wheel', 'click']) box.addEventListener(ev, (e) => e.stopPropagation());
    history.pushState({ sideris: 'map' }, '');
    const map = L.map(div, { worldCopyJump: true, minZoom: 1 }).setView([state.lat, state.lon], 4);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map);
    const mk = L.circleMarker([state.lat, state.lon], { radius: 9, color: '#e8590c', weight: 4 }).addTo(map);
    this.bigMap = (fromBack) => { map.remove(); box.remove(); this.bigMap = null; if (!fromBack) { this.skipPop = true; history.back(); } };
    const choose = (lat, lon, name, at) => {
      mk.setLatLng(at); pick = { lat, lon, name };
      info.textContent = `${name} — ${lat.toFixed(2)}°, ${lon.toFixed(2)}°`; ok.disabled = false;
    };
    map.on('click', (e) => {
      const lat = e.latlng.lat, lon = ((e.latlng.lng + 540) % 360 + 360) % 360 - 180;
      // nom : la ville de la liste si elle est toute proche, sinon « Point choisi »
      const near = CITIES.find(([, la, lo]) => Math.hypot(la - lat, (lo - lon) * Math.cos(la * Math.PI / 180)) < 0.12);
      S.res.innerHTML = '';
      choose(lat, lon, near ? near[0] : 'Point choisi sur la carte', e.latlng);
    });
  }

  // ---------------- Lune ----------------
  render_moon(p) {
    const app = this.app, moon = state.mode === 'moon';
    p.append(h('h3', {}, 'Sur la Lune'));
    p.append(h('p', { class: 'hint' }, 'Choisissez un site d\'alunissage :'));
    const list = h('div', { class: 'tbList' });
    for (const [k, s] of Object.entries(MOON_SITES)) {
      list.append(h('button', { class: moon && state.moonSite === k ? 'on' : '', onclick: () => { setState({ moonSite: k }); if (moon) app.enterMode('moon'); else app.switchMode('moon'); this.refresh(); } }, s.name));
    }
    p.append(list);
    // ma pièce : la pièce réelle mesurée par la caméra devient un module de la station
    p.append(h('h3', {}, 'Ma pièce dans la station'));
    p.append(h('p', { class: 'hint' }, 'La caméra mesure votre pièce et ses meubles ; un module de la station est construit aux mêmes dimensions, accolé au bâtiment principal. Dans le casque, avec le suivi par la caméra, vous vous y déplacez sans vous cogner.'));
    p.append(h('div', { class: 'row wrap' }, h('button', { onclick: () => app.scanRoom() }, loadRoom() ? '📏 Refaire le relevé de ma pièce' : '📏 Mesurer ma pièce (caméra)')));
    const sunUp = h('input', { type: 'checkbox', checked: state.sunUpOnMoon, onchange: (e) => setState({ sunUpOnMoon: e.target.checked }) });
    p.append(h('label', { class: 'chk' }, sunUp, ' Arriver pendant le jour lunaire'));
    if (moon) {
      p.append(h('div', { class: 'row wrap' },
        h('button', { onclick: () => { app.moon.inRover ? app.moon.exitRover() : (app.moon.walkToRover(), app.moon.enterRover()); this.refresh(); } }, app.moon && app.moon.inRover ? 'Descendre de la jeep' : '🚙 Monter dans la jeep'),
        h('button', { onclick: () => app.moon.enterStation() }, '🏠 Entrer dans la station'),
        h('button', { onclick: () => app.moon.respawn() }, 'Devant la station'),
        h('button', { onclick: () => { app.switchMode('earth'); this.refresh(); } }, '🌍 Revenir sur Terre')));
      // vitesse du temps : un jour lunaire dure 29,5 jours terrestres
      p.append(h('label', {}, 'Temps sur la Lune (ombres qui s\'allongent, nuit lunaire) :'));
      const sp = h('div', { class: 'row wrap' });
      for (const [v, label] of [[1, 'Réel'], [600, '10 min/s'], [3600, '1 h/s'], [6 * 3600, '6 h/s'], [86400, '1 j/s']]) {
        sp.append(h('button', { class: Math.abs(state.timeSpeed - v) < 1e-6 && !state.paused ? 'on' : '', onclick: () => { app.timeAnim = null; setState({ timeSpeed: v, paused: false, moonTimeSpeed: v }); this.refresh(); } }, label));
      }
      sp.append(h('button', { onclick: () => this.goTime('night') }, '🌑 Nuit lunaire'));
      p.append(sp);
      p.append(h('p', { class: 'hint' }, 'Sur ordinateur, à pied : molette de la souris ou flèches ↑ ↓ (ou Z/S) pour avancer et reculer, ← → pour tourner, Q/D pour un pas de côté, Maj pour courir, C pour s\'accroupir, Ctrl + molette pour zoomer. En jeep : la position de la souris (ou du doigt) sur l\'écran conduit : vers le haut pour avancer, vers le bas pour reculer, à gauche ou à droite pour tourner.'));
      if (app.moon && app.moon.myRoom) {
        p.append(h('div', { class: 'row wrap' },
          h('button', { onclick: () => { app.enterMyRoom(); this.close(); } }, '🛋 Entrer dans ma pièce'),
          h('button', { onclick: () => { if (confirm('Effacer la pièce enregistrée ?')) { clearRoom(); app.moon.loadMyRoom(); this.refresh(); } } }, 'Effacer ma pièce')));
      }
      this.renderCrewChat(p);
    }
  }

  // dialogue avec l'équipage (Claude)
  renderCrewChat(p) {
    const app = this.app, chat = app.crewChat;
    p.append(h('h3', { style: 'margin-top:14px' }, '🧑‍🚀 Parler à l\'équipage'));
    if (!chat.ready) {
      if (state.crewChatOn) p.append(h('p', { class: 'hint' }, 'Malik (ingénieur) et Léa (géologue) peuvent vous répondre grâce à Claude : ajoutez votre clé API dans le menu ☰.'));
      return;
    }
    const near = app.moon && app.moon.nearestCrew(6);
    const who = h('select', {}, ['Malik', 'Léa'].map((n) => h('option', { value: n, selected: near ? near.name === n : n === 'Malik' }, n)));
    const q = h('input', { type: 'search', placeholder: 'Votre question…', enterkeyhint: 'send' });
    const out = h('div', { class: 'chatOut' }, this.lastChat || '');
    const send = async () => {
      const text = q.value.trim(); if (!text || chat.busy) return;
      q.value = '';
      out.textContent = `${who.value} réfléchit…`;
      const reply = await chat.talk(who.value, text, (t, ms) => app.showToast(t, ms));
      this.lastChat = reply ? `${who.value} : « ${reply} »` : 'Pas de réponse (voir le message à l\'écran).';
      out.textContent = this.lastChat;
    };
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
    p.append(h('div', { class: 'row' }, who, q, h('button', { onclick: send }, 'Envoyer')), out,
      h('p', { class: 'hint' }, 'Dans le casque : approchez-vous d\'eux et parlez (ou commencez par « Malik, … » / « Léa, … »).'));
  }

  // ---------------- Affichage ----------------
  render_view(p) {
    p.append(h('h3', {}, 'Affichage'));
    const g = h('div', { class: 'tbChecks' });
    for (const [k, label] of [...TOGGLES, ['hoverId', "Nom de l'objet sous le pointeur"], ['hoverDetails', '… avec ses caractéristiques']]) {
      g.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!state[k], onchange: (e) => setState({ [k]: e.target.checked }) }), ' ' + label));
      // état des données en direct (satellites, avions), sous la case
      const st = k === 'satellites' ? this.app.satsNote() : k === 'aircraft' ? this.app.planesNote() : null;
      if (st && state[k]) g.append(h('div', { class: 'tbNote' }, st));
      // les sites de suivi des vols refusent les pages web : relais personnel ou clé airplanes.live
      if (k === 'aircraft' && state[k]) {
        const field = (key, ph, type) => h('input', { type, placeholder: ph, autocomplete: 'off', value: state[key] || '', style: 'width:100%;margin:2px 0',
          onchange: (e) => { setState({ [key]: e.target.value.trim() }); this.app.planes.lastPoll = 0; this.app.planes.polls = 0; this.app._planeMsg = null; } });
        g.append(h('div', { class: 'tbNote' }, 'Adresse de votre relais (voir le README) :', field('planeProxy', 'https://….workers.dev', 'url'),
          'ou clé airplanes.live :', field('planeKey', 'clé API', 'password')));
      }
    }
    p.append(g);
    p.append(MoonBox.options(h));
    p.append(h('label', {}, "Noms d'étoiles jusqu'à la magnitude ",
      h('select', { onchange: (e) => setState({ starNameLevel: +e.target.value, starNames: true, starNameMag: null }) },
        STAR_NAME_MAGS.map((m, i) => h('option', { value: i, selected: i === state.starNameLevel }, String(m).replace('.', ','))))));
    const range = (label, key, min, max, step, fmt) => {
      const out = h('b', {}, fmt(state[key]));
      p.append(h('label', {}, label, ' ', out, h('input', { type: 'range', min, max, step, value: state[key], oninput: (e) => { out.textContent = fmt(+e.target.value); setState({ [key]: +e.target.value }); } })));
    };
    range('Pollution lumineuse (Bortle)', 'bortle', 1, 9, 1, (v) => `${v}`);
    range('Luminosité des photos (nébuleuses, amas, galaxies)', 'photoBright', 0.05, 2, 0.05, (v) => `×${v.toFixed(2).replace('.', ',')}`);
    range('Cran du zoom (petit arrêt en zoomant)', 'zoomStop', 20, 150, 5, (v) => `${Math.round(v)} %`);
    range('Pas du zoom (« zoom » / « dézoome » à la voix)', 'zoomStep', 1.2, 10, 0.1, (v) => `×${v.toFixed(1).replace('.', ',')} (${Math.round(v * 100)} %)`);
    range('Diamètre des étoiles et planètes', 'starSize', 0.3, 2, 0.05, (v) => `×${v.toFixed(2).replace('.', ',')}`);
    range('Taille des noms des astres', 'labelSize', 0.5, 2, 0.05, (v) => `×${v.toFixed(2).replace('.', ',')}`);
    range('Opacité du sol et du relief (0 % : transparent)', 'groundAlpha', 0, 1, 0.05, (v) => `${Math.round(v * 100)} %`);
    p.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: state.relief > 0, onchange: (e) => setState({ relief: e.target.checked ? 1 : 0 }) }), ' Relief : les étoiles proches se détachent du fond (stéréo)'));
    range('Champ de vision', 'fov', 40, 110, 1, (v) => `${v}°`);
    {
      // nombre d'étoiles : de 1 à toutes, en continu (échelle logarithmique, comme le curseur de bord)
      const q = cursorParams(this.app).stars;
      const out = h('b', {}, q.text());
      p.append(h('label', {}, "Étoiles à l'écran : ", out, h('input', { type: 'range', min: 0, max: 1000, step: 1, value: Math.round(q.get() * 1000),
        oninput: (e) => { q.set(+e.target.value / 1000); out.textContent = q.text(); },
        onchange: () => setState({ maxStars: state.maxStars }) })));
    }
  }

  // ---------------- Recherche ----------------
  render_search(p) {
    const app = this.app;
    // case « Zoom sur » dans la ligne du titre : l'objet trouvé est verrouillé puis zoomé (comme « zoom sur… » à la voix)
    p.append(h('h3', { class: 'tbSearchHead' }, 'Rechercher un objet',
      h('label', { class: 'chk tbZoomChk' }, h('input', { type: 'checkbox', checked: !!state.searchZoom, onchange: (e) => setState({ searchZoom: e.target.checked }) }), ' 🔍 Zoom sur')));
    const q = h('input', { type: 'search', placeholder: 'Jupiter, Véga, M31, Orion…' });
    const res = h('div', { class: 'tbResults' });
    // (les satellites arrivent après le lancement : on les ajoute s'ils manquent à la liste)
    const base = app.allTargets || [];
    const all = base.some((t) => t.kind === 'sat') ? base : [...base, ...app.searchList('planets').filter((t) => t.kind === 'sat')];
    // le menu s'efface et la vue tourne jusqu'à l'objet
    const go = (t) => {
      const nm0 = (t.label || t.name).replace('\n', ' ');
      if (t.kind === 'crater') { const ok = app.holdObject(t, true); this.close(); this.toast(ok ? `Zoom sur ${nm0}.` : app.craterWhy(t)); return; }
      if (state.searchZoom) { const ok = app.holdObject(t, true); this.close(); this.toast(ok ? `Zoom sur ${nm0}.` : `${nm0} n'est pas visible en ce moment.`); return; }
      const r = app.search(t); this.close(); const nm = (t.label || t.name).replace('\n', ' '); this.toast(r === 'arrow' ? `${nm} : suivez la flèche.` : `${nm} verrouillé au centre.`); };
    const filter = () => {
      const n = q.value.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      res.innerHTML = '';
      const norm = (x) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      // tous les mots tapés doivent s'y trouver ; un mot entier (« ISS ») passe avant un bout de mot (« Poissons »)
      const words = n.split(/\s+/).filter(Boolean);
      const txt = (t) => `${norm(t.name)} ${t.label ? norm(t.label) : ''} ${t.alias ? norm(t.alias) : ''}`.replace(/\n/g, ' ');
      const score = (x) => words.reduce((k, w) => k + (new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(x) ? 2 : new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(x) ? 1 : 0), 0);
      const list = n ? all.map((t) => [t, txt(t)]).filter(([, x]) => words.every((w) => x.includes(w))).map(([t, x], i) => [t, score(x), i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(([t]) => t) : app.searchList('best');
      // formations lunaires (cratères, mers…) : à partir de 3 lettres, après les objets du ciel ;
      // si un genre est tapé (« cratère », « mer »…), la liste est bien plus longue
      let max = 16, more = 0;
      if (n.length >= 3 && app.moonFeat && state.mode === 'earth') {
        if (app.moonFeat.ready) {
          const kind = app.moonFeat.isKind(n), room = kind ? 100 : Math.max(3, 16 - list.length);
          const r = app.moonFeat.search(n, room);
          if (kind) { max = 116; list.length = Math.min(list.length, 16); more = r.total - r.items.length; }
          else if (list.length > 16 - r.items.length) list.length = 16 - r.items.length;
          list.push(...r.items);
        } else app.moonFeat.load().then(() => q.value.trim().length >= 3 && filter());
      }
      list.slice(0, max).forEach((t) => res.append(h('button', { class: app.target && app.target.name === t.name ? 'on' : '', onclick: () => go(t) }, (t.label || t.name).replace('\n', ' '))));
      if (more > 0) res.append(h('div', { class: 'hint' }, `… et ${more.toLocaleString('fr-FR')} autres : ajoutez les premières lettres du nom.`));
    };
    q.addEventListener('input', filter);
    // en haut : annuler la recherche en cours
    const cancel = h('button', { disabled: !app.target && !app.lockFromSearch, onclick: () => { app.stopSearch(); cancel.disabled = true; filter(); } }, '✖ Annuler la recherche');
    p.append(h('div', { class: 'row' }, cancel), q, res);
    filter();
    setTimeout(() => q.focus(), 50);
  }
  // ---------------- Curseurs ----------------
  render_cursors(p) {
    const params = cursorParams(this.app);
    p.append(h('h3', {}, 'Curseurs'));
    p.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!state.cursorsOn, onchange: (e) => setState({ cursorsOn: e.target.checked }) }),
      ' Afficher les curseurs sur les bords de l\'écran'));
    const g = h('div', { class: 'tbSteps2' });
    for (const [side, label] of SIDES) {
      const sel = h('select', { onchange: (e) => setState({ cursors: { ...state.cursors, [side]: e.target.value }, cursorsOn: true }) },
        h('option', { value: '' }, '— aucun —'),
        Object.entries(params).map(([k, q]) => h('option', { value: k, selected: state.cursors && state.cursors[side] === k }, q.label)));
      g.append(h('span', {}, label), sel);
    }
    p.append(g);
    const yr = (key) => h('input', { type: 'number', value: state[key], min: -99999, max: 99999, step: 1, style: 'width:6em',
      onchange: (e) => { const v = Math.round(+e.target.value); if (Number.isFinite(v)) setState({ [key]: v }); } });
    p.append(h('div', { class: 'row' }, h('span', {}, 'Curseur « Année » : de'), yr('yearMin'), h('span', {}, 'à'), yr('yearMax')));
    p.append(h('p', { class: 'hint' }, 'Faites glisser la petite poignée le long du bord : pendant le geste, seuls le ciel, la date et la valeur réglée restent affichés.'));
  }

  // ---------------- Mode ----------------
  // ---------------- Balades sidérales ----------------
  render_tours(p) {
    const app = this.app;
    p.append(h('h3', {}, '✨ Balades sidérales'));
    p.append(h('div', { class: 'tbNote', style: 'margin-left:0' }, 'Visites racontées du ciel : la vue va d\'étape en étape, le texte s\'affiche et peut être lu à voix haute. ◀ ⏸ ▶ pour naviguer, ✕ pour arrêter.'));
    p.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: state.tourText !== false, onchange: (e) => (app.tours ? app.tours.showText(e.target.checked) : setState({ tourText: e.target.checked })) }), ' 💬 Afficher la fenêtre de texte (sinon, une petite barre de boutons)'));
    // voix du conteur
    const nar = app.tours && app.tours.narrator;
    const vs = frVoices(), bv = bestVoice();
    const sel = h('select', { onchange: (e) => { setState({ tourTts: e.target.value === 'openai' ? 'openai' : 'browser', tourVoiceName: e.target.value === 'openai' ? state.tourVoiceName : e.target.value }); this.refresh(); } },
      ...vs.map((v) => h('option', { value: v.name, ...(state.tourTts !== 'openai' && bv && v.name === bv.name ? { selected: '' } : {}) }, `${voiceRegion(v)} · ${v.name}${v.localService ? '' : ' (en ligne)'}`)),
      h('option', { value: 'openai', ...(state.tourTts === 'openai' ? { selected: '' } : {}) }, '✨ Conteur expressif (OpenAI, clé personnelle)'));
    const test = h('button', { onclick: () => nar && nar.speak('Il était une fois, dans le ciel d\'hiver, un chasseur nommé Orion… Écoutez bien : chaque étoile a son histoire !', null, (m) => this.toast('Conteur indisponible : ' + m)) }, '▶ Écouter');
    p.append(h('div', { class: 'row' }, h('span', {}, '🎙 Voix'), sel, test));
    if (state.tourTts === 'openai') {
      const key = h('input', { type: 'password', placeholder: 'Clé API OpenAI (sk-…)', value: state.ttsKey || '', onchange: (e) => setState({ ttsKey: e.target.value.trim() }) });
      const voice = h('select', { onchange: (e) => setState({ ttsVoice: e.target.value }) }, ...[['fable', 'Fable (conteur)'], ['ballad', 'Ballad (douce)'], ['sage', 'Sage (posée)'], ['coral', 'Coral (chaleureuse)'], ['onyx', 'Onyx (grave)'], ['nova', 'Nova (vive)']]
        .map(([v, l]) => h('option', { value: v, ...((state.ttsVoice || 'fable') === v ? { selected: '' } : {}) }, l)));
      p.append(h('div', { class: 'row' }, key), h('div', { class: 'row' }, h('span', {}, 'Timbre'), voice));
      p.append(h('div', { class: 'tbNote', style: 'margin-left:0' }, 'Voix neuronale qui raconte avec des intonations de conteur. Chaque texte n\'est demandé qu\'une fois (quelques centimes pour toutes les balades) puis gardé sur l\'appareil. La clé reste sur cet appareil et n\'est jamais enregistrée dans les scénarios.'));
    } else p.append(h('div', { class: 'tbNote', style: 'margin-left:0' }, 'Voix de l\'appareil, lue phrase par phrase avec des pauses et des changements de ton. Les voix marquées « en ligne », « Natural » ou « Google » sont les plus naturelles.'));
    p.append(h('div', { class: 'row' }, h('span', {}, 'Débit'), h('input', { type: 'range', min: 0.7, max: 1.2, step: 0.05, value: state.tourRate || 1, oninput: (e) => setState({ tourRate: +e.target.value }) })));
    let grp = null;
    for (const t of TOURS) {
      if (t.group === 'monde' && grp !== 'monde') { grp = 'monde'; p.append(h('h3', { style: 'margin-top:14px' }, '🌍 Le ciel des autres peuples'), h('div', { class: 'tbNote', style: 'margin-left:0' }, 'Les constellations de chaque culture sont tracées en doré, avec leurs noms et, quand ils existent, leurs dessins.')); }
      p.append(h('button', { class: 'tourItem', onclick: () => { this.close(); app.tours && app.tours.start(t.id); } }, h('b', {}, `${t.icon} ${t.title}`), h('small', {}, t.sub)));
    }
  }

  // ---------------- Scénarios ----------------
  render_scen(p) {
    const app = this.app;
    p.append(h('h3', {}, '📁 Scénarios'));
    const name = h('input', { type: 'search', placeholder: 'Nom du scénario (ex. Saturne au télescope)' });
    p.append(h('div', { class: 'row' }, name, h('button', { onclick: () => {
      const n = name.value.trim();
      if (!n) { this.toast('Donnez un nom au scénario'); return; }
      this.toast(saveScenario(app, n) ? `Scénario « ${n} » enregistré` : 'Enregistrement impossible (mémoire pleine ?)');
      this.refresh();
    } }, '💾 Sauver')));
    const all = listScenarios();
    const names = Object.keys(all).sort((a, b) => a.localeCompare(b, 'fr'));
    if (!names.length) p.append(h('div', { class: 'tbNote' }, 'Aucun scénario. Le scénario garde les réglages, la date, la vitesse du temps, la direction de la vue et le zoom.'));
    for (const n of names) {
      const sc = all[n];
      const d = new Date(sc.simTime);
      p.append(h('div', { class: 'row scenRow' },
        h('button', { class: 'scenName', onclick: () => { applyScenario(app, sc); this.close(); this.toast(`Scénario « ${n} »`); } }, `▶ ${n}`, h('small', {}, ` ${fmtDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`)),
        h('button', { title: 'Exporter en fichier', onclick: async () => { const r = await exportScenario(sc); if (r === 'download') this.toast('Fichier enregistré dans Téléchargements : déplacez-le dans Documents/sideris si vous voulez l\'y ranger', 6000); else if (r === 'saved') this.toast('Fichier enregistré'); } }, '📤'),
        h('button', { title: 'Supprimer', onclick: () => { if (confirm(`Supprimer le scénario « ${n} » ?`)) { deleteScenario(n); this.refresh(); } } }, '🗑')));
    }
    const file = h('input', { type: 'file', accept: '.json,application/json', multiple: true, style: 'display:none', onchange: async (e) => {
      const k = await importScenarios([...e.target.files]);
      this.toast(k ? `${k} scénario(s) importé(s)` : 'Aucun scénario Sideris dans ce fichier');
      this.refresh();
    } });
    p.append(file, h('div', { class: 'row wrap' }, h('button', { onclick: () => file.click() }, '📥 Importer un fichier (ex. Documents/sideris)')));
  }

  render_mode(p) {
    const app = this.app;
    p.append(h('h3', {}, 'Menu'));
    p.append(h('div', { class: 'row wrap' }, h('button', { onclick: () => { const had = this.hist; this.close(true); this.onHome && this.onHome(had); } }, '🏠 Écran d\'accueil (tous les réglages)'),
      h('button', { onclick: () => this.toggle('moon') }, '🌙 Lune (sites, station, jeep)'),
      h('button', { onclick: () => this.toggle('scen') }, '📁 Scénarios'),
      h('button', { onclick: () => this.toggle('tours') }, '✨ Balades sidérales'),
      ...(isStandalone() ? [] : [h('button', { onclick: () => installApp((m) => this.toast(m)) }, '📲 Installer l\'application')]),
      h('button', { onclick: () => { this.close(true); this.onQuit && this.onQuit(); } }, '⏻ Quitter Sideris')));
    const radio = (val, label) => h('label', { class: 'chk' }, h('input', { type: 'radio', name: 'tbSens', checked: state.sensors2d === val, onchange: () => setState({ sensors2d: val }) }), ' ' + label);
    p.append(radio(false, 'Manuel : souris ou doigts (glisser, molette / pincer pour zoomer)'), radio(true, 'Capteurs : la vue suit les mouvements du téléphone'));
    p.append(h('div', { class: 'row wrap' },
      h('button', { onclick: async () => {
        setState({ stereo: true });
        try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { /* ignore */ }
        try { await screen.orientation.lock('landscape'); } catch (e) { /* ignore */ }
      } }, '👓 Passer en mode casque VR'),
      h('button', { onclick: () => { app.head.trueNorth(); this.toast('Le nord est au nord'); } }, '🧭 Mets le nord au nord'),
      h('button', { title: 'Si la boussole se trompe : regardez vers le vrai nord, puis touchez', onclick: () => app.head.alignYawTo(0) }, 'Caler le nord devant moi')));
    p.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!state.fullscreen2d || !!document.fullscreenElement, onchange: async (e) => {
      setState({ fullscreen2d: e.target.checked });
      try { if (e.target.checked) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); else if (document.fullscreenElement) await document.exitFullscreen(); } catch (err) { this.toast('Plein écran refusé par le navigateur'); }
    } }), ' ⛶ Plein écran (sans la barre du navigateur)'));
    p.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!state.eco, onchange: (e) => setState({ eco: e.target.checked }) }), ' 🔋 Économie d\'énergie (image moins fine, ciel redessiné moins souvent quand rien ne bouge)'));
    const crew = state.crewChatOn ? [['crewVoice', '🔈 Réponses de l\'équipage lues à voix haute']] : [];
    for (const [k, label] of [['voice', '🎤 Commandes vocales'], ['wakeWord', '🗣 Commencer chaque commande vocale par « Sideris »'], ['voiceReply', '🔊 Réponses parlées'], ['crewChatOn', '🧑‍🚀 Dialogue avec l\'équipage lunaire (Claude)'], ...crew]) {
      p.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!state[k], disabled: k === 'voice' && !app.voice.supported, onchange: (e) => { setState({ [k]: e.target.checked }); if (k === 'voice') e.target.checked ? app.voice.start() : app.voice.stop(); } }), ' ' + label));
    }
    if (state.crewChatOn) p.append(claudeKeyField(h, (m) => this.toast(m)));
  }
}

// jauges des menus au doigt : la valeur ne change que si le doigt glisse le long de la jauge.
// Un doigt qui passe dessus pour faire défiler le menu (geste vertical), ou un simple toucher, ne la modifie pas.
function guardSliders() {
  if (guardSliders.done) return; guardSliders.done = true;
  let g = null;
  const isRange = (el) => el && el.tagName === 'INPUT' && el.type === 'range' && !el.closest('#cursors');
  document.addEventListener('pointerdown', (e) => {
    g = e.pointerType !== 'mouse' && isRange(e.target) ? { el: e.target, v0: e.target.value, x: e.clientX, y: e.clientY, mode: null } : null;
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (!g || g.mode) return;
    const dx = Math.abs(e.clientX - g.x), dy = Math.abs(e.clientY - g.y);
    if (dy > 8 && dy >= dx) { g.mode = 'scroll'; g.el.value = g.v0; }
    else if (dx > 8) g.mode = 'slide';
  }, true);
  const end = () => { if (g && g.mode !== 'slide') g.el.value = g.v0; setTimeout(() => { g = null; }, 0); };
  document.addEventListener('pointerup', end, true);
  document.addEventListener('pointercancel', end, true);
  for (const ev of ['input', 'change']) document.addEventListener(ev, (e) => {
    if (g && e.target === g.el && g.mode !== 'slide') { g.el.value = g.v0; e.stopImmediatePropagation(); }
  }, true);
}
