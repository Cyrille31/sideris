// Curseurs (mode 2D) : de fines poignées sur les bords de l'écran. En faisant glisser l'une d'elles,
// on voit l'effet d'un réglage sur tout le ciel : pendant le geste, il ne reste à l'écran que la date
// et l'heure, la valeur réglée et le ciel.
import { state, setState, MAX_STARS_STEPS } from '../state.js';

const pad = (n) => String(n).padStart(2, '0');
const num = (x, d = 1) => x.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d });
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, f) => a + (b - a) * f;
const STAR_ALL = 26000; // ≈ nombre d'étoiles du catalogue
// jour de l'année (0 = 1er janvier), à heure locale constante (setFullYear : années négatives possibles)
const yearDays = (y) => { const d = new Date(0); d.setFullYear(y, 1, 29); return d.getMonth() === 1 ? 366 : 365; };
const dayIndex = (d) => { const j = new Date(d.getTime()); j.setFullYear(d.getFullYear(), 0, 1); return Math.round((d - j) / 864e5); };
const setDayIndex = (d, y, i) => { d.setFullYear(y, 0, 1 + i); };
const daysIn = (y, m) => { const d = new Date(0); d.setFullYear(y, m + 1, 0); return d.getDate(); };

// chaque réglage : get() -> position 0..1 ; set(f) ; text() -> valeur affichée
export function cursorParams(app) {
  const time = (t) => { app.timeAnim = null; app.simTime = t; };
  const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  // patch « en direct » : appliqué tout de suite, enregistré à la fin du geste
  const live = (patch) => { Object.assign(state, patch); app.applyLive(); };
  return {
    stars: { label: 'Nombre d\'étoiles à l\'écran',
      // de gauche (1 étoile) à droite (toutes), en continu (échelle logarithmique)
      get: () => (state.maxStars ? clamp01(Math.log(state.maxStars) / Math.log(STAR_ALL)) : 1),
      set: (f) => { const n = Math.max(1, Math.round(Math.exp(f * Math.log(STAR_ALL)))); live({ maxStars: f >= 0.995 ? 0 : n }); },
      text: () => (state.maxStars ? `${state.maxStars.toLocaleString('fr-FR')} étoile${state.maxStars > 1 ? 's' : ''} au plus` : 'toutes les étoiles') },
    nightHour: { label: 'Heure dans la nuit', time: true,
      begin: () => { app.curRange = app.nightRange(app.simTime); },
      get: () => { const [a, b] = app.curRange || app.nightRange(app.simTime); return clamp01((app.simTime - a) / (b - a)); },
      set: (f) => { const [a, b] = app.curRange; time(lerp(a, b, f)); },
      text: () => hm(new Date(app.simTime)) },
    day: { label: 'Jour du mois (même heure)', time: true,
      get: () => { const d = new Date(app.simTime); return (d.getDate() - 1) / (daysIn(d.getFullYear(), d.getMonth()) - 1); },
      set: (f) => { const d = new Date(app.simTime); d.setDate(1 + Math.round(f * (daysIn(d.getFullYear(), d.getMonth()) - 1))); time(d.getTime()); },
      text: () => `le ${new Date(app.simTime).getDate()}` },
    // mois : parcourt l'année jour par jour, à la même heure
    month: { label: 'Mois (même heure)', time: true,
      get: () => { const d = new Date(app.simTime), y = d.getFullYear(); return clamp01(dayIndex(d) / (yearDays(y) - 1)); },
      set: (f) => { const d = new Date(app.simTime), y = d.getFullYear(); setDayIndex(d, y, Math.round(f * (yearDays(y) - 1))); time(d.getTime()); },
      text: () => new Date(app.simTime).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) },
    // année : de l'année mini à l'année maxi, même jour, même mois, même heure
    year: { label: 'Année (même jour, même mois, même heure)', time: true,
      get: () => clamp01((new Date(app.simTime).getFullYear() - state.yearMin) / Math.max(1, state.yearMax - state.yearMin)),
      set: (f) => { const d = new Date(app.simTime), day = d.getDate(), m = d.getMonth(), y = Math.round(lerp(state.yearMin, state.yearMax, f));
        d.setFullYear(y, m, Math.min(day, daysIn(y, m))); time(d.getTime()); },
      text: () => `${new Date(app.simTime).getFullYear()}` },
    ground: { label: 'Transparence du sol et du relief',
      get: () => 1 - (state.groundAlpha ?? 1),
      set: (f) => live({ groundAlpha: Math.round((1 - f) * 100) / 100, ...(state.ground || state.hills !== false ? {} : { ground: true }) }),
      text: () => `${Math.round((1 - (state.groundAlpha ?? 1)) * 100)} %` },
    bortle: { label: 'Pollution lumineuse (Bortle)',
      get: () => (state.bortle - 1) / 8,
      set: (f) => live({ bortle: Math.round(lerp(1, 9, f) * 10) / 10 }),
      text: () => num(state.bortle) },
    photoBright: { label: 'Luminosité des photos',
      // échelle logarithmique : ×0,05 … ×2
      get: () => clamp01(Math.log((state.photoBright ?? 1) / 0.05) / Math.log(40)),
      set: (f) => live({ photoBright: Math.round(0.05 * Math.pow(40, f) * 100) / 100 }),
      text: () => `×${num(state.photoBright ?? 1, 2)}` },
    starSize: { label: 'Diamètre des étoiles et planètes',
      get: () => (state.starSize - 0.3) / 1.7,
      set: (f) => live({ starSize: Math.round(lerp(0.3, 2, f) * 100) / 100 }),
      text: () => `×${num(state.starSize, 2)}` },
    starBlur: { label: 'Flou des étoiles',
      get: () => (state.starBlur ?? 1) / 2,
      set: (f) => live({ starBlur: Math.round(f * 200) / 100 }),
      text: () => (state.starBlur < 0.03 ? 'net' : `×${num(state.starBlur ?? 1, 2)}`) },
    labelSize: { label: 'Taille des noms',
      get: () => (state.labelSize - 0.5) / 1.5,
      set: (f) => live({ labelSize: Math.round(lerp(0.5, 2, f) * 100) / 100 }),
      text: () => `×${num(state.labelSize, 2)}` },
    nameMag: { label: 'Étoiles nommées jusqu\'à la magnitude',
      get: () => ((state.starNameMag ?? 2.5) + 1) / 6,
      set: (f) => live({ starNameMag: Math.round(lerp(-1, 5, f) * 10) / 10, starNames: true }),
      text: () => num(state.starNameMag ?? 2.5) },
    zoom: { label: 'Zoom',
      get: () => clamp01(Math.log(app.zoom / 0.35) / Math.log(app.maxZoom() / 0.35)),
      set: (f) => { const z = 0.35 * Math.pow(app.maxZoom() / 0.35, f); app.manualZoom = app.zoomTarget = app.zoom = z; },
      text: () => `${Math.round((app.zoom / app.zoomUnit()) * 100).toLocaleString('fr-FR')} %` },
  };
}

export const SIDES = [['left', 'Bord gauche'], ['right', 'Bord droit'], ['top', 'Bord haut'], ['bottom', 'Bord bas']];

export class Cursors {
  constructor(app, toolbar) {
    this.app = app; this.toolbar = toolbar;
    this.params = cursorParams(app);
    this.els = {};
    this.overlay = document.createElement('div');
    this.overlay.id = 'curOverlay';
    document.body.append(this.overlay);
    for (const [side] of SIDES) {
      const track = document.createElement('div');
      track.className = `curTrack cur-${side}`;
      const knob = document.createElement('div');
      knob.className = 'curKnob';
      track.append(knob);
      document.body.append(track);
      this.els[side] = { track, knob };
      this.bind(side);
    }
    setInterval(() => this.layout(), 300);
    this.layout();
  }

  key(side) { return state.cursorsOn && state.cursors ? state.cursors[side] : ''; }

  // emplacement des poignées : on évite le bouton ☰, le zoom (en haut) et la barre de boutons (en bas)
  layout() {
    const shown = !this.toolbar.root.classList.contains('hidden');
    // hauteur occupée en bas : barre de boutons, ou menu ouvert posé en bas (Temps) qui la recouvre
    let top = this.toolbar.root.getBoundingClientRect().top;
    const pn = this.toolbar.panel;
    if (shown && pn && !pn.classList.contains('hidden')) top = Math.min(top, pn.getBoundingClientRect().top);
    const tbH = Math.max(0, window.innerHeight - top) || 120;
    for (const [side] of SIDES) {
      const { track, knob } = this.els[side];
      const p = this.params[this.key(side)];
      track.style.display = shown && p ? 'block' : 'none';
      if (!p) continue;
      if (side === 'bottom') track.style.bottom = `${tbH + 18}px`;
      if (side === 'left' || side === 'right') track.style.bottom = `${tbH + 30}px`;
      if (this.drag === side) continue;
      this.place(side, p.get());
      knob.title = p.label;
    }
  }

  vertical(side) { return side === 'left' || side === 'right'; }

  place(side, f) {
    const { knob } = this.els[side];
    // vertical : bas = minimum, haut = maximum ; horizontal : gauche = minimum
    if (this.vertical(side)) { knob.style.top = `${(1 - f) * 100}%`; knob.style.left = ''; }
    else { knob.style.left = `${f * 100}%`; knob.style.top = ''; }
  }

  bind(side) {
    const { track, knob } = this.els[side];
    const at = (e) => {
      const r = track.getBoundingClientRect();
      return clamp01(this.vertical(side) ? 1 - (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width);
    };
    knob.addEventListener('pointerdown', (e) => {
      const p = this.params[this.key(side)]; if (!p) return;
      e.preventDefault(); e.stopPropagation();
      knob.setPointerCapture(e.pointerId);
      this.drag = side;
      this.app.head.fling = null;
      p.begin && p.begin();
      this.app.cursorTime = !!p.time; // temps : le sol reste immobile, le ciel tourne
      document.body.classList.add('curDragging');
      track.classList.add('active');
      this.toolbar.close();
      this.show(p);
    });
    knob.addEventListener('pointermove', (e) => {
      if (this.drag !== side) return;
      const p = this.params[this.key(side)]; if (!p) return;
      e.stopPropagation();
      const f = at(e);
      p.set(f);
      this.place(side, f);
      this.show(p);
    });
    const end = (e) => {
      if (this.drag !== side) return;
      this.drag = null;
      this.app.cursorTime = false;
      document.body.classList.remove('curDragging');
      track.classList.remove('active');
      // enregistrement des réglages modifiés (menus, stockage)
      setState({ groundAlpha: state.groundAlpha, bortle: state.bortle, starSize: state.starSize, starBlur: state.starBlur, photoBright: state.photoBright, labelSize: state.labelSize,
        starNameMag: state.starNameMag, starNames: state.starNames, maxStars: state.maxStars, ground: state.ground });
      e && e.stopPropagation && e.stopPropagation();
    };
    knob.addEventListener('pointerup', end);
    knob.addEventListener('pointercancel', end);
    for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'wheel']) track.addEventListener(ev, (e) => e.stopPropagation());
  }

  // pendant le geste : date et heure, et la valeur réglée
  show(p) {
    const d = new Date(this.app.simTime);
    const date = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} · ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    this.overlay.innerHTML = '';
    const a = document.createElement('div'); a.className = 'curDate'; a.textContent = date;
    const b = document.createElement('div'); b.className = 'curVal'; b.textContent = p.time ? p.label : `${p.label} : ${p.text()}`;
    this.overlay.append(a, b);
  }
}
