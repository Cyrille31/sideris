// Commandes vocales (API Web Speech, en français).
// Exemples : « indique-moi la direction de Jupiter », « zoom sur Jupiter et ses lunes »,
// « montre-moi la galaxie du Tourbillon », « affiche les constellations », « cache la grille »,
// « accélère le temps », « pause », « avance d'une heure », « va sur la Lune », « monte dans la jeep ».
import { state, setState } from '../state.js';

export const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[''’`]/g, ' ').replace(/[^a-z0-9]+/g, ' ')
  .replace(/\bmessier\s*(\d+)/g, 'm$1').replace(/\bm\s+(\d+)\b/g, 'm$1')
  .replace(/\s+/g, ' ').trim();

const NUM = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, douze: 12, vingt: 20, cent: 100, mille: 1000 };
function numberIn(p) {
  const m = p.match(/\b(\d+(?:[.,]\d+)?)\b/);
  if (m) return parseFloat(m[1].replace(',', '.'));
  for (const [w, v] of Object.entries(NUM)) if (new RegExp(`\\b${w}\\b`).test(p)) return v;
  return null;
}
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}
const has = (p, re) => re.test(p);

// éléments affichables : mots-clés -> clé d'état
const TOGGLES = [
  [/noms? des etoiles|noms? d etoiles/, 'starNames', "les noms d'étoiles"],
  [/noms? des constellations/, 'constNames', 'les noms des constellations'],
  [/dessins?|illustrations?|figures?/, 'constArt', 'les dessins des constellations'],
  [/lignes?|traits?|constellations/, 'constLines', 'les lignes des constellations'],
  [/grille (equatoriale|des poles|polaire)|grille equatoriale/, 'gridEq', 'la grille équatoriale'],
  [/grille (azimutale|du zenith|horizontale)/, 'gridAz', 'la grille azimutale'],
  [/\bgrilles?\b/, 'gridEq', 'la grille équatoriale'],
  [/ecliptique/, 'ecliptic', "l'écliptique"],
  [/voie lactee/, 'milkyWay', 'la Voie lactée'],
  [/planetes/, 'planets', 'les planètes'],
  [/\bsol\b|\bterre\b|horizon/, 'ground', 'le sol'],
  [/atmosphere/, 'atmosphere', "l'atmosphère"],
  [/satellites/, 'satellites', 'les satellites'],
  [/\biss\b|station spatiale/, 'iss', 'la station spatiale'],
  [/galaxies/, 'galaxies', 'les galaxies'],
  [/nebuleuses|amas/, 'nebulae', 'les nébuleuses et amas'],
];
const SHOW = /\b(affiche|afficher|montre|montrer|active|activer|allume|mets|remets|fais apparaitre|voir)\b/;
const HIDE = /\b(cache|cacher|masque|masquer|enleve|enlever|retire|retirer|desactive|desactiver|eteins|eteindre|supprime|fais disparaitre|plus de|sans)\b/;

export class Voice {
  constructor(app, { onText }) {
    this.app = app;
    this.onText = onText;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.supported = !!SR;
    this.listening = false;
    this.enabled = false;
    if (!SR) return;
    const r = new SR();
    r.lang = 'fr-FR';
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 3;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (!res.isFinal) { this.onText('🎤 ' + res[0].transcript + '…', 1500, true); continue; }
        const alts = Array.from(res).map((a) => a.transcript);
        this.handle(alts);
      }
    };
    r.onstart = () => { this.listening = true; };
    r.onend = () => {
      this.listening = false;
      if (!this.enabled || this.speaking) return;
      // relance automatique, avec un délai si les sessions s'enchaînent trop vite
      const now = performance.now();
      this.fast = now - (this.lastStart || 0) < 3000 ? (this.fast || 0) + 1 : 0;
      setTimeout(() => this.restart(), this.fast > 3 ? 4000 : 250);
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { this.enabled = false; this.onText('🎤 Micro refusé : commandes vocales désactivées', 4000); }
    };
    this.rec = r;
  }

  restart() {
    if (!this.enabled || this.listening || this.speaking) return;
    try { this.lastStart = performance.now(); this.rec.start(); } catch (e) { /* déjà démarrée */ }
  }
  start() { if (!this.supported) return false; this.enabled = true; this.restart(); return true; }
  stop() { this.enabled = false; try { this.rec && this.rec.abort(); } catch (e) { /* ignore */ } }

  say(text) {
    this.onText(text, 3500);
    if (!state.voiceReply || !window.speechSynthesis) return;
    try {
      const u = new SpeechSynthesisUtterance(text.replace(/[🎤🔭✔️]/g, ''));
      u.lang = 'fr-FR'; u.rate = 1.05;
      // on coupe l'écoute pendant la réponse pour ne pas s'entendre soi-même
      this.speaking = true;
      try { this.rec && this.rec.abort(); } catch (e) { /* ignore */ }
      u.onend = u.onerror = () => { this.speaking = false; setTimeout(() => this.restart(), 200); };
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch (e) { this.speaking = false; }
  }

  // ---------- index des objets ----------
  index() {
    if (this._index) return this._index;
    const app = this.app, out = [];
    const add = (t, keys, pr = 1) => { for (const k of keys) { const n = norm(k); if (n.length >= 2) out.push({ t, k: n, pr }); } };
    for (const t of app.searchList('planets')) {
      const extra = { Soleil: ['le soleil'], Lune: ['la lune'], Terre: ['la terre'], 'Station spatiale ISS': ['station spatiale', 'i s s'] }[t.label || t.name] || [];
      add(t, [t.name, t.label || t.name, ...extra]);
    }
    for (const t of app.searchList('stars')) add(t, [t.name]);
    for (const t of app.searchList('dso')) {
      const [id, ...rest] = t.name.split(' ');
      const nm = rest.join(' ');
      add(t, [t.name, id, nm].filter(Boolean));
      // forme courte (« Tourbillon », « Orion »…) : priorité plus faible que les constellations/étoiles
      const short = nm.replace(/^(galaxie|nebuleuse|nébuleuse|amas|nuage stellaire) (du |de la |de l'|des |d'|de )?/i, '');
      if (short && short !== nm) add(t, [short], 0);
    }
    const cons = app.cons.data;
    for (const t of app.searchList('const')) {
      const c = cons.find((x) => x.fr === t.name);
      const n0 = t.name;
      add(t, [n0, c ? c.la : '', ...['', 'de ', 'du ', 'des ', 'd ', 'de la ', 'de l '].map((a) => `constellation ${a}${n0}`)], 2);
    }
    // les noms les plus longs d'abord
    out.sort((a, b) => b.k.length - a.k.length || b.pr - a.pr);
    this._index = out;
    return out;
  }

  findTarget(p) {
    const P = ' ' + p + ' ';
    for (const e of this.index()) if (P.includes(' ' + e.k + ' ')) return e;
    // approximatif (erreurs de reconnaissance) : fenêtres de 1 à 4 mots
    const words = p.split(' ');
    let best = null, bestScore = 0;
    for (let n = 1; n <= 4; n++) for (let i = 0; i + n <= words.length; i++) {
      const w = words.slice(i, i + n).join(' ');
      if (w.length < 4) continue;
      for (const e of this.index()) {
        if (Math.abs(e.k.length - w.length) > 3) continue;
        const sc = 1 - lev(w, e.k) / Math.max(w.length, e.k.length);
        if (sc > bestScore) { bestScore = sc; best = e; }
      }
    }
    return bestScore >= 0.78 ? best : null;
  }

  // ---------- interprétation ----------
  handle(alts) {
    for (const a of alts) { if (this.exec(norm(a), a)) return; }
    this.say(`Je n'ai pas compris : « ${alts[0]} »`);
  }

  exec(p, raw) {
    const app = this.app, moon = state.mode === 'moon';
    if (!p) return false;
    const ok = (msg) => { this.say(msg); app.menu && app.menu.build(); return true; };

    if (has(p, /\b(aide|que (puis|peux) je dire|commandes)\b/)) {
      return ok('Dites par exemple : où est Jupiter, zoom sur Saturne, montre la galaxie du Tourbillon, affiche les constellations, accélère le temps, va sur la Lune.');
    }
    // --- Lune / Terre / jeep ---
    if (has(p, /\b(va|aller|allons|emmene|emmener|direction|partir|pars)\b.*\b(sur|vers) la lune\b/) && !moon) { app.switchMode('moon'); return ok('Direction la Lune.'); }
    if (has(p, /\b(retour|retourne|retourner|reviens|revenir|rentre|rentrer)\b.*\bterre\b/) && moon) { app.switchMode('earth'); return ok('Retour sur Terre.'); }
    if (moon && app.moon) {
      if (has(p, /\b(monte|monter|grimpe|prends|prendre|conduis|conduire)\b.*\b(jeep|rover|voiture|vehicule)\b|\ben voiture\b/)) {
        if (!app.moon.inRover) { app.moon.walkToRover(); app.moon.enterRover(); }
        return ok('Vous êtes dans la jeep. Regardez le pavé devant vous pour conduire.');
      }
      if (has(p, /\b(descends|descendre|sors|sortir|quitte|quitter)\b/) && app.moon.inRover) { app.moon.exitRover(); return ok('Vous êtes descendu de la jeep.'); }
      if (has(p, /\b(station|base)\b/) && has(p, /\b(retour|retourne|reviens|va|aller|rentre)\b/)) { app.moon.respawn(); return ok('Retour à la station.'); }
      if (has(p, /\b(va|aller|rejoins|rejoindre)\b.*\b(jeep|rover)\b/)) { app.moon.walkToRover(); return ok('Vous êtes à côté de la jeep.'); }
    }
    if (has(p, /\bnord\b/) && has(p, /\b(cale|caler|recale|recaler|recentre|recentrer|regle|regler|ici|devant)\b/)) { app.head.alignYawTo(0); return ok('Le nord est maintenant devant vous.'); }

    // --- temps ---
    if (has(p, /\b(pause|fige|figer|bloque|bloquer|stoppe)\b|arrete le temps|arreter le temps|stop le temps/)) { setState({ paused: true }); return ok('Temps en pause.'); }
    if (has(p, /\b(reprends|reprendre|relance|relancer|continue|lecture|play)\b/)) { setState({ paused: false }); return ok('Le temps reprend.'); }
    if (has(p, /temps reel/)) { setState({ timeSpeed: 1, paused: false }); return ok('Temps réel.'); }
    if (has(p, /\bmaintenant\b|\baujourd hui\b|heure actuelle/)) { app.setNow(); setState({ timeSpeed: 1, paused: false }); return ok('Retour à maintenant.'); }
    if (has(p, /\b(accelere|accelerer|plus vite)\b/)) { app.menu.shiftSpeed(1); return ok('Le temps accélère.'); }
    if (has(p, /\b(ralentis|ralentir|moins vite)\b/)) { app.menu.shiftSpeed(-1); return ok('Le temps ralentit.'); }
    const tm = p.match(/\b(avance|avancer|recule|reculer|retourne)\b.*\b(minute|heure|jour|semaine|mois|an|annee)s?\b/);
    if (tm) {
      const n = numberIn(p) || 1;
      const unit = { minute: 60e3, heure: 3600e3, jour: 86400e3, semaine: 7 * 86400e3, mois: 30.44 * 86400e3, an: 365.25 * 86400e3, annee: 365.25 * 86400e3 }[tm[2]];
      const sign = /recul|retourne/.test(tm[1]) ? -1 : 1;
      app.shiftTime(sign * n * unit);
      return ok(`${sign > 0 ? 'Avance' : 'Retour'} de ${n} ${tm[2]}${n > 1 && tm[2] !== 'mois' ? 's' : ''}.`);
    }

    // --- réglages ---
    if (has(p, /pollution/)) {
      const n = numberIn(p);
      if (n) { setState({ bortle: Math.max(1, Math.min(9, Math.round(n))) }); return ok(`Pollution lumineuse : ${state.bortle}.`); }
      if (has(p, /\b(plus|augmente)\b/)) { setState({ bortle: Math.min(9, state.bortle + 1) }); return ok(`Pollution lumineuse : ${state.bortle}.`); }
      if (has(p, /\b(moins|diminue|baisse)\b/)) { setState({ bortle: Math.max(1, state.bortle - 1) }); return ok(`Pollution lumineuse : ${state.bortle}.`); }
    }
    if (has(p, /\brelief\b/)) {
      const v = HIDE.test(p) || has(p, /\b(moins|diminue)\b/) ? Math.max(0, state.relief - 0.3) : Math.min(1, state.relief + 0.3);
      setState({ relief: +v.toFixed(1) }); return ok(`Relief : ${Math.round(state.relief * 100)} %.`);
    }
    if (has(p, /noms? des etoiles|noms? d etoiles/) && has(p, /\b(plus|davantage|tous)\b/)) { setState({ starNames: true, starNameLevel: Math.min(4, state.starNameLevel + 1) }); return ok("Plus de noms d'étoiles."); }

    // --- objet visé ---
    const found = this.findTarget(p);
    // --- afficher / masquer ---
    const tg = TOGGLES.find(([re]) => re.test(p));
    if (tg && (HIDE.test(p) || SHOW.test(p))) {
      const [re, key, label] = tg;
      const m = p.match(re)[0];
      if (HIDE.test(p) || !found || m.length >= found.k.length) {
        const on = !HIDE.test(p);
        setState({ [key]: on });
        return ok(`${on ? 'J\'affiche' : 'Je masque'} ${label}.`);
      }
    }

    // --- zoom ---
    if (has(p, /\b(annule|annuler|efface|oublie)\b|plus de cible|stop la cible/)) { app.setTarget(null); app.manualZoom = 1; app.zoomTarget = 1; return ok('Cible annulée.'); }
    if (has(p, /\b(dezoom|dezoome|dezoomer|zoom arriere|eloigne|reduis)\b|zoom (moins|plus petit)/)) {
      app.setTarget(null); app.manualZoom = 1; app.zoomTarget = 1; return ok('Zoom normal.');
    }
    const wantZoom = has(p, /\b(zoom|zoome|zoomer|grossis|grossir|agrandis|agrandir|rapproche|rapprocher|de plus pres)\b/);
    if (wantZoom && !found) {
      const n = numberIn(p);
      if (n && n > 1) { app.manualZoom = Math.min(3000, n); app.zoomTarget = app.manualZoom; return ok(`Zoom fois ${n}.`); }
      app.zoomBy(2); return ok(`Zoom fois ${Math.round(app.manualZoom * 10) / 10}.`);
    }
    if (found) {
      let t = found.t;
      // « zoom sur Jupiter » : la planète ; « … et ses lunes / satellites » : tout le système
      if (t.kind === 'body' && (t.key === 'Jupiter' || t.key === 'Saturn')) {
        const sys = has(p, /\b(lunes|satellites|systeme)\b/);
        const base = t;
        t = { ...base, fit: () => (sys ? base.fit() : (app.sky.bodies[base.key] ? app.sky.bodies[base.key].angRadius * 2 * (base.key === 'Saturn' ? 2.6 : 2.2) : null)) };
      }
      app.setTarget(t);
      const d = t.dir();
      let where = '';
      if (d) {
        const below = state.mode === 'earth' && state.ground && d.y < 0;
        if (below) where = ' Attention : sous l\'horizon.';
      }
      const name = t.label ? t.label.replace('\n', ' ') : t.name;
      if (wantZoom && t.fit()) return ok(`${name} : suivez la flèche, le zoom démarrera quand vous serez dessus.${where}`);
      return ok(`${name} : suivez la flèche.${where}`);
    }
    if (tg && !HIDE.test(p) && !SHOW.test(p)) return false;
    return false;
  }
}
