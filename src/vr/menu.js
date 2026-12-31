// Menu VR situé sous l'horizon.
import { Panel } from './panel.js';
import { TOURS } from '../ui/tours.js';
import { state, setState, STAR_NAME_MAGS, MAX_STARS_STEPS } from '../state.js';

const W = 1280, H = 960;
const DAY = 86400, MONTH = 30.44 * DAY, YEAR = 365.25 * DAY;
export const SPEEDS = [-1000 * YEAR, -100 * YEAR, -10 * YEAR, -YEAR, -MONTH, -DAY, -3600, -600, -60, -10, -1, 1, 10, 60, 600, 3600, DAY, MONTH, YEAR, 10 * YEAR, 100 * YEAR, 1000 * YEAR];

export function fmtSpeed(s) {
  const a = Math.abs(s), sign = s < 0 ? '−' : '';
  const n = (x) => (Math.round(x * 10) / 10).toLocaleString('fr-FR');
  if (a === 1) return sign + 'Temps réel';
  if (a < 60) return `${sign}×${n(a)}`;
  if (a < 3600) return `${sign}${n(a / 60)} min/s`;
  if (a < DAY * 0.99) return `${sign}${n(a / 3600)} h/s`;
  if (a < MONTH * 0.99) return `${sign}${n(a / DAY)} j/s`;
  if (a < YEAR * 0.99) return `${sign}${n(a / MONTH)} mois/s`;
  return `${sign}${n(a / YEAR)} an${a >= 1.99 * YEAR ? 's' : ''}/s`;
}

export class VRMenu {
  constructor(app) {
    this.app = app;
    this.panel = new Panel(W, H, 1.5);
    this.page = 'main';
    this.searchCat = 'best';
    this.searchPage = 0;
    this.build();
  }

  fmtSpeed(s) {
    if (state.paused) return 'Pause';
    return fmtSpeed(s);
  }

  build() {
    const items = [];
    const app = this.app;
    const moon = state.mode === 'moon';
    const d = app.simDate;
    const pad = (n) => String(n).padStart(2, '0');
    const when = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    items.push({ kind: 'text', x: 40, y: 22, h: 50, label: moon ? `Lune — ${app.siteName()}` : `${state.placeName || 'Lieu'} (${state.lat.toFixed(2)}°, ${state.lon.toFixed(2)}°)`, size: 32, bold: true });
    items.push({ kind: 'text', x: W - 40, y: 22, h: 50, label: when, size: 32, align: 'right', bold: true, color: '#ffd166' });
    if (app.target) items.push({ kind: 'text', x: 40, y: 70, h: 36, label: `Cible : ${app.target.name}`, size: 26, color: '#8cff9a' });

    const grid = (defs, y0, cols = 4, bh = 86, gap = 14) => {
      const bw = (W - 80 - gap * (cols - 1)) / cols;
      defs.forEach((def, i) => {
        if (!def) return;
        const c = i % cols, r = Math.floor(i / cols);
        items.push({ id: def.id || def.label, x: 40 + c * (bw + gap), y: y0 + r * (bh + gap), w: bw * (def.span || 1) + gap * ((def.span || 1) - 1), h: bh, size: 27, ...def });
      });
    };
    const toggle = (key, label, extra = {}) => ({ id: key, label, active: !!state[key], onClick: () => { setState({ [key]: !state[key] }); this.build(); }, ...extra });

    if (this.page === 'main') {
      grid([
        toggle('constLines', 'Lignes des\nconstellations'),
        toggle('constArt', 'Dessins des\nconstellations'),
        toggle('constNames', 'Noms des\nconstellations'),
        { id: 'starNames', label: state.starNames ? `Noms d'étoiles\nmag ≤ ${STAR_NAME_MAGS[state.starNameLevel]}` : "Noms d'étoiles\n(non)", active: state.starNames,
          onClick: () => { if (!state.starNames) setState({ starNames: true, starNameLevel: 0 }); else if (state.starNameLevel < 4) setState({ starNameLevel: state.starNameLevel + 1 }); else setState({ starNames: false }); this.build(); } },
        toggle('gridEq', 'Grille\néquatoriale'),
        toggle('gridAz', 'Grille\nazimutale'),
        toggle('ecliptic', 'Écliptique'),
        toggle('milkyWay', 'Voie lactée'),
        toggle('planets', 'Planètes'),
        moon ? (() => { const ins = app.moon && app.moon.station.isInside(app.moon.player.x, app.moon.player.z);
          return { id: 'station', label: ins ? 'Sortir de\nla station' : 'Entrer dans\nla station', onClick: () => { if (!app.moon) return; ins ? app.moon.respawn() : app.moon.enterStation(); this.build(); } }; })() : toggle('ground', 'Sol (Terre)'),
        moon ? { id: 'jeep', label: app.moon && app.moon.inRover ? 'Descendre\nde la jeep' : 'Aller à\nla jeep', onClick: () => { app.moon && (app.moon.inRover ? app.moon.exitRover() : app.moon.walkToRover()); this.build(); } } : toggle('atmosphere', 'Atmosphère'),
        toggle('dso', 'Galaxies &\nnébuleuses'),
        toggle('dsoNames', 'Noms galaxies\n& nébuleuses'),
        toggle('iss', 'Station spatiale\n(ISS)', { disabled: moon }),
        toggle('satellites', 'Satellites', { disabled: moon }),
        { id: 'north', label: 'Caler le nord\ndevant moi', onClick: () => app.head.alignYawTo(0) },
      ], 120);
      const y = 120 + 4 * 100 + 10;
      const lbl = (x, label) => items.push({ kind: 'text', x, y, h: 80, label, size: 28, color: '#9fb8e8' });
      const btn = (id, x, w, label, onClick, extra = {}) => items.push({ id, x, y, w, h: 80, label, onClick: () => { onClick(); this.build(); }, size: 32, repeat: true, ...extra });
      lbl(40, 'Pollution');
      btn('bm', 190, 80, '−', () => setState({ bortle: Math.max(1, state.bortle - 1) }), { disabled: moon });
      items.push({ kind: 'text', x: 315, y, h: 80, label: moon ? '—' : `${state.bortle}`, size: 34, align: 'center', bold: true });
      btn('bp', 350, 80, '+', () => setState({ bortle: Math.min(9, state.bortle + 1) }), { disabled: moon });
      lbl(470, 'Relief');
      items.push({ id: 'relief', x: 580, y, w: 250, h: 80, label: state.relief > 0 ? 'Oui' : 'Non', size: 30, active: state.relief > 0,
        onClick: () => { setState({ relief: state.relief > 0 ? 0 : 1 }); this.build(); } });
      lbl(870, 'Zoom');
      btn('zm', 960, 80, '−', () => app.zoomBy(1 / 1.6));
      items.push({ kind: 'text', x: 1095, y, h: 80, label: `×${app.zoomTarget < 10 ? app.zoomTarget.toFixed(1) : Math.round(app.zoomTarget)}`, size: 30, align: 'center', bold: true });
      btn('zp', 1140, 100, '+', () => app.zoomBy(1.6));

      const y2 = y + 100;
      const tb = (id, x, w, label, onClick, extra) => items.push({ id, x, y: y2, w, h: 84, label, onClick: () => { onClick(); this.build(); }, size: 30, ...extra });
      tb('rew', 40, 120, '⏪', () => this.shiftSpeed(-1), { repeat: true });
      tb('play', 175, 120, state.paused ? '▶' : '⏸', () => setState({ paused: !state.paused }), { active: state.paused });
      tb('fwd', 310, 120, '⏩', () => this.shiftSpeed(1), { repeat: true });
      items.push({ kind: 'text', x: 445, y: y2, h: 84, label: this.fmtSpeed(state.timeSpeed), size: 30, bold: true, color: '#ffd166' });
      // le menu s'efface et l'on va progressivement à la date demandée
      const goT = (kind) => { const m = app.goTime(kind); app.closeMenu(); if (m && !/…$/.test(m)) app.showToast(m, 4000); };
      tb('now', 640, 95, 'Main-\ntenant', () => goT('now'), { size: 22 });
      tb('night', 740, 95, '🌙\nNuit', () => goT('night'), { size: 24 });
      tb('hour', 845, 120, '+1 h', () => app.shiftTime(3600e3), { repeat: true });
      tb('day', 980, 120, '+1 j', () => app.shiftTime(86400e3), { repeat: true });
      tb('hourm', 1115, 125, '−1 h', () => app.shiftTime(-3600e3), { repeat: true });

      const y3 = y2 + 104;
      const nb = (id, x, w, label, onClick, extra) => items.push({ id, x, y: y3, w, h: 90, label, onClick: () => { onClick(); this.build(); }, size: 30, ...extra });
      nb('search', 40, 125, '🔍\nChercher', () => { this.page = 'search'; this.searchPage = 0; }, { size: 24 });
      nb('tours', 175, 115, '✨\nBalades', () => { this.page = 'tours'; }, { size: 24, active: !!(app.tours && app.tours.tour) });
      nb('untarget', 300, 220, 'Annuler\nla recherche', () => app.setTarget(null), { disabled: !app.target, size: 26 });
      nb('headset', 530, 190, '👓 Réglages\ncasque', () => { this.page = 'headset'; }, { size: 26 });
      // quitter le casque : retour à l'affichage normal sur l'écran du téléphone
      nb('screen2d', 730, 220, '📱 Quitter\nle casque', () => { if (app.xr && app.xr.active) app.xr.stop(); setState({ stereo: false }); }, { size: 26 });
      nb('mode', 960, 280, moon ? '🌍 Revenir\nsur Terre' : '🌙 Aller\nsur la Lune', () => app.switchMode(moon ? 'earth' : 'moon'), { size: 27 });
    } else if (this.page === 'headset') {
      const DISTS = [0.6, 1, 2, 5, 20, 0];
      const di = Math.max(0, DISTS.indexOf(state.cursorDist));
      const MAXS = MAX_STARS_STEPS, mi = Math.max(0, MAXS.indexOf(state.maxStars));
      const rows = [
        ['ipd', 'Écart des yeux', `${Math.round(state.ipd * 1000)} mm`, () => setState({ ipd: Math.max(0.045, +(state.ipd - 0.001).toFixed(3)) }), () => setState({ ipd: Math.min(0.08, +(state.ipd + 0.001).toFixed(3)) })],
        ['diag', "Diagonale de l'écran", `${state.screenDiag.toFixed(1)} "`, () => setState({ screenDiag: Math.max(4, +(state.screenDiag - 0.1).toFixed(1)) }), () => setState({ screenDiag: Math.min(8, +(state.screenDiag + 0.1).toFixed(1)) })],
        ['fov', 'Champ de vision', `${state.fov}°`, () => setState({ fov: Math.max(50, state.fov - 2) }), () => setState({ fov: Math.min(110, state.fov + 2) })],
        ['dwell', 'Temps de fixation', `${state.dwell.toFixed(1)} s`, () => setState({ dwell: Math.max(0.6, +(state.dwell - 0.2).toFixed(1)) }), () => setState({ dwell: Math.min(3, +(state.dwell + 0.2).toFixed(1)) })],
        ['maxst', 'Étoiles max. à l\'écran', state.maxStars > 0 ? `${state.maxStars}` : 'toutes', () => setState({ maxStars: MAXS[Math.max(0, mi - 1)] }), () => setState({ maxStars: MAXS[Math.min(MAXS.length - 1, mi + 1)] })],
        ['cdist', 'Distance du pointeur', state.cursorDist > 0 ? `${state.cursorDist} m` : '∞', () => setState({ cursorDist: DISTS[Math.max(0, di - 1)] }), () => setState({ cursorDist: DISTS[Math.min(DISTS.length - 1, di + 1)] })],
      ];
      items.push({ kind: 'text', x: 40, y: 100, h: 60, label: "Réglez l'écart pour que les deux pointeurs se superposent en un seul.", size: 26, color: '#9fb8e8' });
      rows.forEach(([id, label, val, minus, plus], i) => {
        const y = 160 + i * 82;
        items.push({ kind: 'text', x: 60, y, h: 74, label, size: 32 });
        items.push({ id: id + 'm', x: 620, y, w: 140, h: 74, label: '−', size: 44, repeat: true, onClick: () => { minus(); this.build(); } });
        items.push({ kind: 'text', x: 860, y, h: 74, label: val, size: 34, align: 'center', bold: true, color: '#ffd166' });
        items.push({ id: id + 'p', x: 960, y, w: 140, h: 74, label: '+', size: 44, repeat: true, onClick: () => { plus(); this.build(); } });
      });
      const tg = (id, x, label, key, extra = {}) => items.push({ id, x, y: 665, w: 228, h: 84, label, size: 23, active: !!state[key], onClick: () => { setState({ [key]: !state[key] }); if (key === 'voice') state.voice ? app.voice.start() : app.voice.stop(); this.build(); }, ...extra });
      tg('voice', 40, app.voice.supported ? '🎤 Commandes\nvocales' : '🎤 (non\ndisponible)', 'voice', { disabled: !app.voice.supported });
      tg('voiceReply', 280, '🔊 Réponses\nparlées', 'voiceReply');
      tg('hoverId', 520, '🏷 Nom sous\nle pointeur', 'hoverId');
      tg('hoverDetails', 760, 'ℹ️ Détails\nde l\'objet', 'hoverDetails');
      tg('crouchOn', 1000, '🧎 Suivre\nl\'accroupi', 'crouchOn');
      const tg2 = (id, x, label, key) => items.push({ id, x, y: 760, w: 228, h: 72, label, size: 23, active: !!state[key], onClick: () => { setState({ [key]: !state[key] }); this.build(); } });
      // suivi par la caméra (ARCore) : à couper quand la caméra se perd (pièce encombrée, peu de lumière)
      items.push({ id: 'arTracking', x: 40, y: 760, w: 228, h: 72, size: 21, active: !!(app.xr && app.xr.active), disabled: !app.arSupported,
        label: app.xr && app.xr.active ? '📷 Caméra ARCore\n(active)' : '📷 Caméra ARCore\n(coupée)',
        onClick: async () => {
          if (app.xr && app.xr.active) { setState({ arTracking: false }); app.xr.stop(); app.showToast('Suivi par la caméra coupé : capteurs du téléphone seulement.', 4000); }
          else {
            setState({ arTracking: true });
            try { app.arTracker = app.arTracker || new app.ARTrackerClass(app); await app.arTracker.start(); app.showToast('Suivi par la caméra actif.', 3000); }
            catch (e) { app.showToast('Caméra ARCore : sera activée au prochain lancement (☰ ▸ Lancer).', 5000); }
          }
          this.build();
        } });
      tg2('crewVoice', 280, '🧑‍🚀 Voix de\nl\'équipage', 'crewVoice');
      tg2('redMode', 520, '🔴 Mode\nrouge (nuit)', 'redMode');
      const ped = app.moon && app.moon.pedometer;
      items.push({ kind: 'text', x: 40, y: 845, h: 40, label: `Orientation : ${app.head.source}`, size: 24, color: '#9fb8e8' });
      if (ped) items.push({ kind: 'text', x: 40, y: 885, h: 36, label: ped.enabled ? `Pas : ${ped.steps} (${ped.cadence.toFixed(1)}/s) — hauteur ${ped.height.toFixed(2)} m${ped.lastMove ? ` — dernier mouvement ${ped.lastMove.h > 0 ? '+' : ''}${ped.lastMove.h.toFixed(2)} m ${ped.lastMove.ok ? '✔' : '✘'}` : ''}` : 'Podomètre : accéléromètre non disponible', size: 22, color: '#9fb8e8' });
      items.push({ id: 'back', x: W - 360, y: 860, w: 320, h: 80, label: 'Retour', size: 32, onClick: () => { this.page = 'main'; this.build(); } });
    } else if (this.page === 'tours') {
      const tr = app.tours, cur = tr && tr.tour;
      items.push({ kind: 'text', x: 40, y: 100, h: 60, label: cur ? `En cours : ${cur.icon} ${cur.title} (${tr.i + 1}/${cur.steps.length})` : 'Balades sidérales : choisissez une visite racontée', size: 28, color: '#ffd166', bold: true });
      const list = TOURS.filter((t) => !t.moon);
      const cols = 3, bw = (W - 80 - 2 * 14) / cols, bh = 62;
      list.forEach((t, i) => {
        const c = i % cols, r = Math.floor(i / cols);
        items.push({ id: 'tour_' + t.id, x: 40 + c * (bw + 14), y: 170 + r * (bh + 10), w: bw, h: bh, label: `${t.icon} ${t.title.length > 32 ? t.title.slice(0, 31) + '…' : t.title}`, size: 21, active: !!cur && cur.id === t.id,
          onClick: () => { tr.start(t.id); app.closeMenu && app.closeMenu(); this.page = 'main'; this.build(); } });
      });
      const yb = 170 + Math.ceil(list.length / cols) * (bh + 10) + 10;
      const cb = (id, x, w, label, fn, extra = {}) => items.push({ id, x, y: yb, w, h: 80, label, size: 28, disabled: !cur, onClick: () => { fn(); this.build(); }, ...extra });
      cb('tprev', 40, 150, '◀◀', () => tr.go(Math.max(0, tr.i - 1)));
      cb('tplay', 200, 150, tr && tr.playing ? '⏸' : '▶', () => (tr.playing ? tr.pause() : tr.resume()));
      cb('tnext', 360, 150, '▶▶', () => tr.next());
      cb('tstop', 520, 300, '✖ Arrêter', () => tr.stop());
      items.push({ id: 'tvoice', x: 840, y: yb, w: 400, h: 80, label: state.tourVoice !== false ? '🔊 Lecture à voix haute' : '🔇 Sans lecture', size: 26, active: state.tourVoice !== false,
        onClick: () => { setState({ tourVoice: state.tourVoice === false }); if (state.tourVoice === false) tr && tr.hush(); this.build(); } });
      items.push({ id: 'ttext', x: 40, y: 860, w: 460, h: 80, label: state.tourText !== false ? '💬 Texte affiché' : '💬 Texte masqué', size: 26, active: state.tourText !== false,
        onClick: () => { if (tr) tr.showText(state.tourText === false); this.build(); } });
      items.push({ id: 'back', x: W - 360, y: 860, w: 320, h: 80, label: 'Retour', size: 32, onClick: () => { this.page = 'main'; this.build(); } });
    } else if (this.page === 'search') {
      // en haut : annuler la recherche en cours, retour
      items.push({ id: 'untarget2', x: 40, y: 100, w: 520, h: 80, label: app.target ? `✖ Annuler la recherche (${(app.target.label || app.target.name).replace('\n', ' ')})` : '✖ Aucune recherche en cours', size: 26, disabled: !app.target,
        onClick: () => { app.setTarget(null); app.manualZoom = 1; this.build(); } });
      items.push({ id: 'back', x: W - 360, y: 100, w: 320, h: 80, label: 'Retour', size: 32, onClick: () => { this.page = 'main'; this.build(); } });
      const cats = [['best', 'À voir'], ['planets', 'Système solaire'], ['stars', 'Étoiles'], ['dso', 'Ciel profond'], ['const', 'Constellations']];
      cats.forEach(([id, label], i) => items.push({ id: 'cat' + id, x: 40 + i * 242, y: 200, w: 232, h: 72, label, size: 26, active: this.searchCat === id,
        onClick: () => { this.searchCat = id; this.searchPage = 0; this.build(); } }));
      const list = app.searchList(this.searchCat);
      const per = 15;
      const pages = Math.max(1, Math.ceil(list.length / per));
      this.searchPage = Math.min(this.searchPage, pages - 1);
      const slice = list.slice(this.searchPage * per, this.searchPage * per + per);
      grid(slice.map((t, i) => ({ id: 'res' + i + t.name, label: t.label || t.name, size: 25, active: app.target && app.target.name === t.name, activeColor: 'rgba(40,170,90,0.95)',
        onClick: () => { app.setTarget({ ...t, found: false }); app.closeMenu(); this.page = 'main'; this.build(); } })), 290, 3, 74, 12);
      const yb = 290 + 5 * 86 + 14;
      items.push({ id: 'prev', x: 40, y: yb, w: 150, h: 80, label: '◀', size: 36, disabled: this.searchPage === 0, onClick: () => { this.searchPage--; this.build(); } });
      items.push({ kind: 'text', x: 280, y: yb, h: 80, label: `${this.searchPage + 1} / ${pages}`, size: 30, align: 'center' });
      items.push({ id: 'next', x: 370, y: yb, w: 150, h: 80, label: '▶', size: 36, disabled: this.searchPage >= pages - 1, onClick: () => { this.searchPage++; this.build(); } });
    }
    this.panel.setItems(items);
  }

  shiftSpeed(dir) {
    let i = SPEEDS.findIndex((x) => x >= state.timeSpeed - 1e-6);
    if (i < 0) i = SPEEDS.length - 1;
    if (SPEEDS[i] !== state.timeSpeed && dir > 0) i--;
    i = Math.max(0, Math.min(SPEEDS.length - 1, i + dir));
    setState({ timeSpeed: SPEEDS[i], paused: false });
  }
}
