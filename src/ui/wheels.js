// Molettes : une colonne que l'on fait glisser ou rouler ; un toucher en haut ou en bas = un pas.
import { fmtSpeed, SPEEDS } from '../vr/menu.js';
import { CITIES } from './lists.js';
import { state, setState, MOON_SITES } from '../state.js';

const pad = (n) => String(n).padStart(2, '0');
const ROW = 26;
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v); }
  e.append(...kids.flat());
  return e;
};

// text(k) : libellé à k pas de la valeur actuelle (vide s'il n'y en a pas) ; turn(n) : avance de n pas
export function wheel(label, text, turn, cls = '') {
  const rows = [-2, -1, 0, 1, 2].map((k) => h('div', { class: k ? '' : 'cur' }));
  const strip = h('div', { class: 'strip' }, rows), box = h('div', { class: 'tbWheel', title: label }, strip);
  let off = 0, drag = null, raf = 0;
  const draw = () => { rows.forEach((r, i) => { r.textContent = text(i - 2) ?? ''; }); strip.style.transform = `translateY(${off - ROW}px)`; };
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
  return h('div', { class: 'tbWheelCol ' + cls }, h('small', {}, label), box);
}

const MO = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const UNITS = {
  d: ['Jour', (d) => pad(d.getDate())], mo: ['Mois', (d) => MO[d.getMonth()]], y: ['Année', (d) => String(d.getFullYear()), 'wide'],
  h: ['Heure', (d) => `${pad(d.getHours())} h`], mi: ['Min', (d) => pad(d.getMinutes())], s: ['Sec', (d) => pad(d.getSeconds())],
};
export function timeWheel(tb, u) {
  const app = tb.app, [label, show, cls] = UNITS[u];
  const at = (n) => {
    const d = new Date(app.simTime);
    if (u === 'y' || u === 'mo') {
      // même jour du mois, ramené au dernier jour si le mois est plus court (31 → 30)
      const day = d.getDate(); d.setDate(1);
      if (u === 'y') d.setFullYear(d.getFullYear() + n); else d.setMonth(d.getMonth() + n);
      const last = new Date(d); last.setMonth(last.getMonth() + 1, 0); d.setDate(Math.min(day, last.getDate()));
    } else if (u === 'd') d.setDate(d.getDate() + n);
    else d.setTime(d.getTime() + n * { h: 3600e3, mi: 60e3, s: 1e3 }[u]);
    return d;
  };
  return wheel(label, (k) => { const d = at(k); return isNaN(d.getTime()) ? '' : show(d); },
    (n) => { const d = at(n); if (isNaN(d.getTime())) return; app.timeAnim = null; app.simTime = d.getTime(); tb.tick(); }, cls);
}

// molette d'une liste ; la valeur est appliquée quand la molette s'arrête (delay, ms)
function listWheel(label, items, start, pick, delay, cls) {
  let i = start, timer = 0;
  return wheel(label, (k) => (items[i + k] ? items[i + k][0] : ''), (n) => {
    const v = Math.max(0, Math.min(items.length - 1, i + n)); if (v === i) return;
    i = v; clearTimeout(timer); timer = setTimeout(() => pick(items[i]), delay);
  }, cls);
}

// Petite fenêtre de molettes posée à l'endroit touché de la ligne d'état : date, heure, vitesse ou lieu
export function quickWheels(tb, kind, anchor) {
  const app = tb.app, moon = state.mode === 'moon';
  const btn = (text, title, onclick) => h('button', { title, onclick }, text);
  let cols, tools;
  if (kind === 'date' || kind === 'hour') {
    cols = (kind === 'date' ? ['d', 'mo', 'y'] : ['h', 'mi', 's']).map((u) => timeWheel(tb, u));
    tools = [btn('⏱ Maintenant', 'Revenir à maintenant', () => tb.goTime('now')), btn('⌨', 'Saisir la date et l\'heure au clavier', () => tb.openTime())];
  } else if (kind === 'speed') {
    const items = SPEEDS.map((v) => [fmtSpeed(v), v]);
    let at = items.findIndex((x) => Math.abs(x[1] - state.timeSpeed) < 1e-6);
    if (at < 0) { at = items.findIndex((x) => x[1] > state.timeSpeed); if (at < 0) at = items.length; items.splice(at, 0, [fmtSpeed(state.timeSpeed), state.timeSpeed]); }
    const set = (v) => { app.timeAnim = null; setState({ timeSpeed: v, paused: false }); };
    cols = [listWheel('Vitesse', items, at, (x) => set(x[1]), 120, 'w120')];
    tools = [btn('⏸ / ▶', 'Pause / lecture', () => { app.timeAnim = null; setState({ paused: !state.paused }); }), btn('Temps réel', 'Vitesse réelle', () => { set(1); tb.close(); })];
  } else if (moon) {
    const items = Object.entries(MOON_SITES).map(([k, s]) => [s.name, k]);
    cols = [listWheel('Site lunaire', items, Math.max(0, items.findIndex((x) => x[1] === state.moonSite)), (x) => { setState({ moonSite: x[1] }); app.enterMode('moon'); }, 500, 'w230')];
    tools = [btn('🌙 Menu Lune', 'Tous les réglages de la Lune', () => tb.toggle('moon')), btn('🌍 Terre', 'Revenir sur Terre', () => { tb.close(); app.switchMode('earth'); })];
  } else {
    const items = CITIES.map((c) => [c[0], c[1], c[2]]);
    let at = items.findIndex((x) => x[0] === state.placeName);
    if (at < 0) { items.unshift([state.placeName || 'Lieu', state.lat, state.lon]); at = 0; }
    cols = [listWheel('Lieu', items, at, (x) => setState({ lat: x[1], lon: x[2], placeName: x[0] }), 400, 'w200')];
    tools = [btn('📍 Ici', 'Aller à ma position', () => tb.goHere()), btn('🌙 Lune', 'Aller sur la Lune', () => { tb.close(); app.switchMode('moon'); }), btn('🔍 Autre…', 'Recherche, carte, relief', () => tb.toggle('place'))];
  }
  const el = h('div', { id: 'tbQuick' }, h('div', { class: 'row' }, tools), h('div', { class: 'tbWheels' }, cols));
  tb.root.append(el);
  // juste au-dessus du texte touché : la ligne d'état reste visible, on passe d'un élément à l'autre
  const a = anchor.getBoundingClientRect(), c = tb.clock.getBoundingClientRect(), r = el.getBoundingClientRect(), m = 4;
  const vw = document.documentElement.clientWidth, vh = window.innerHeight, dy = c.top - r.height - 4;
  el.style.left = `${Math.max(m, Math.min(a.left + a.width / 2 - r.width / 2, vw - r.width - m))}px`;
  el.style.top = `${Math.max(m, Math.min(dy, vh - r.height - m))}px`;
  return el;
}
