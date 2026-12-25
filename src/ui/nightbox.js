// Fenêtre « Planètes de la nuit » : planètes visibles cette nuit depuis le lieu choisi, levers, couchers et planning.
import * as A from 'astronomy-engine';
import { state, setState, onState } from '../state.js';

const LIST = [['Moon', 'Lune', '🌙', '#d8d8e8'], ['Mercury', 'Mercure', '', '#c9b29a'], ['Venus', 'Vénus', '', '#fff0c0'], ['Mars', 'Mars', '', '#ff9468'], ['Jupiter', 'Jupiter', '', '#ffd2a0'], ['Saturn', 'Saturne', '', '#f2dc9a'], ['Uranus', 'Uranus', '', '#a8ecf0'], ['Neptune', 'Neptune', '', '#8fa8ff']];
const DIR = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];
const p2 = (n) => String(n).padStart(2, '0'), H = 3600e3, STEP = 5 * 60e3;
const hm = (t) => { const d = new Date(Math.round(t / 60e3) * 60e3); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const day = (t) => { const d = new Date(t); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`; };
export const compass = (az) => DIR[Math.round((((az % 360) + 360) % 360) / 45) % 8];
const toward = (az) => { const d = compass(az); return /^[eo]/.test(d) ? `à l'${d}` : `au ${d}`; };

// calcul de la nuit qui contient l'instant t (ou qui le suit), de midi à midi
export function nightPlan(t, lat, lon, elev = 0) {
  const obs = new A.Observer(lat, lon, elev), off = 12 * H - (lon / 15) * H; // de midi à midi, au soleil du lieu (et non à l'heure de l'appareil)
  const n0 = Math.floor((t - off) / 864e5) * 864e5 + off, noon = new Date(n0), end = new Date(n0 + 864e5), span = 1;
  const rs = (b, dir) => { const r = A.SearchRiseSet(b, obs, dir, noon, span); return r ? +r.date : null; };
  const alt = (b, dir, h, from) => { const r = A.SearchAltitude(b, obs, dir, new Date(from), 1, h); return r ? +r.date : null; };
  const pos = (b, at) => { const T = A.MakeTime(new Date(at)), e = A.Equator(b, T, obs, true, true); return A.Horizon(T, obs, e.ra, e.dec, 'normal'); };
  const set = rs('Sun', -1), rise = set ? (() => { const r = A.SearchRiseSet('Sun', obs, 1, new Date(set), 1); return r ? +r.date : null; })() : null;
  const N = Math.round((+end - n0) / STEP), sun = []; for (let i = 0; i <= N; i++) sun.push(pos('Sun', n0 + i * STEP).altitude);
  const out = { n0, end: +end, set, rise, sun, step: STEP, dusk: null, dawn: null, bodies: [] };
  if (set && rise) {
    out.dusk = alt('Sun', -1, -18, set); if (out.dusk > rise) out.dusk = null;
    out.dawn = out.dusk ? alt('Sun', 1, -18, out.dusk) : null;
  }
  for (const [b, name, icon, color] of LIST) {
    const mid = new Date(set && rise ? (set + rise) / 2 : n0 + 12 * H), il = A.Illumination(b, mid), hs = []; for (let i = 0; i <= N; i++) hs.push(pos(b, n0 + i * STEP));
    const mag = il.mag, tele = b === 'Uranus' ? 1 : b === 'Neptune' ? 2 : 0;
    // hauteur du Soleil sous laquelle l'astre se voit, selon son éclat
    const lim = b === 'Moon' ? 0 : mag < -3 ? -3 : mag < 0 ? -6 : mag < 2 ? -8 : -14, seen = []; let best = -1, from = null;
    hs.forEach((p, i) => {
      const ok = p.altitude > (b === 'Moon' ? 0 : 4) && sun[i] < lim;
      if (ok && best < 0) best = i; if (ok && p.altitude > hs[best].altitude) best = i;
      if (ok && from === null) from = i; if ((!ok || i === N) && from !== null) { if (i - from >= 3) seen.push([n0 + from * STEP, n0 + (ok ? i : i - 1) * STEP]); from = null; }
    });
    if (!seen.length) best = -1;
    out.bodies.push({ b, name, icon, color, mag, tele, phase: b === 'Moon' ? il.phase_fraction : null, rise: rs(b, 1), set: rs(b, -1), hs: hs.map((p) => p.altitude), seen, best: best < 0 ? null : { t: n0 + best * STEP, alt: hs[best].altitude, az: hs[best].azimuth }, up: hs[0].altitude > 0,
      az: (at) => pos(b, at).azimuth });
  }
  // planning, dans l'ordre des heures
  const E = [];
  if (set && rise) {
    E.push([set, 'Coucher du Soleil']); if (out.dusk && out.dawn) E.push([out.dusk, 'Nuit noire'], [out.dawn, 'Fin de la nuit noire, l\'aube commence']); E.push([rise, 'Lever du Soleil']);
    for (const o of out.bodies) {
      if (!o.seen.length) continue;
      const nm = o.b === 'Moon' ? 'La Lune' : o.name;
      const w = o.tele ? ` (${o.tele === 1 ? 'jumelles' : 'télescope'})` : '', a = o.seen[0][0], z = o.seen[o.seen.length - 1][1];
      const near = (x, y) => x && y && Math.abs(x - y) < 40 * 60e3;
      if (o.rise && o.rise > set && o.rise < rise) E.push([o.rise, `${nm} se lève ${toward(o.az(o.rise))}`, o.b]);
      if (!near(o.rise, a)) E.push([a, `${nm} devient visible ${toward(o.az(a))}${w}`, o.b]);
      if (o.best.t - a > 20 * 60e3 && z - o.best.t > 20 * 60e3) E.push([o.best.t, `${nm} au plus haut, ${toward(o.best.az)}, à ${Math.round(o.best.alt)}°`, o.b]);
      if (o.set && o.set > set && o.set < rise) E.push([o.set, `${nm} se couche ${toward(o.az(o.set))}`, o.b]);
      else if (o.b !== 'Moon') E.push([z, `${nm} s'efface dans l'aube`, o.b]);
    }
  }
  out.events = E.sort((x, y) => x[0] - y[0]);
  return out;
}

// phrase courte (voix, casque)
export function nightText(P) {
  if (!P.set || !P.rise) return P.sun.every((h) => h > -6) ? 'Pas de vraie nuit ici à cette date.' : 'Le Soleil ne se lève pas ici à cette date.';
  const v = P.bodies.filter((o) => o.b !== 'Moon' && o.seen.length && !o.tele);
  return v.length ? `Cette nuit, à l'œil nu : ${v.map((o) => `${o.name} de ${hm(o.seen[0][0]).replace(':', ' h ')} à ${hm(o.seen[o.seen.length - 1][1]).replace(':', ' h ')}`).join(', ')}.` : 'Aucune planète visible à l\'œil nu cette nuit.';
}

export class NightBox {
  constructor(app, bar) {
    this.app = app; this.bar = bar; this.key = '';
    const el = this.el = document.createElement('div'); el.id = 'nightBox'; document.body.appendChild(el);
    for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'wheel']) el.addEventListener(ev, (e) => e.stopPropagation());
    el.addEventListener('click', (e) => this.click(e));
    // bouton « retour » du téléphone : il ferme la fenêtre
    window.addEventListener('popstate', () => { if (this.mine && !(history.state && history.state.sideris === 'night')) { this.mine = false; if (this.on) setState({ nightPlan: false }); } });
    onState(() => this.update()); setInterval(() => this.update(), 1000); this.update();
  }

  close() { setState({ nightPlan: false }); if (this.mine) { this.mine = false; if (history.state && history.state.sideris === 'night') history.back(); } }

  plan() {
    const t = this.app.simTime, k = `${state.lat.toFixed(2)}|${state.lon.toFixed(2)}`;
    if (!this.P || this.pk !== k || t < this.P.n0 || t >= this.P.end) { this.P = nightPlan(t, state.lat, state.lon); this.pk = k; this.key = ''; }
    return this.P;
  }

  update() {
    const app = this.app, L = document.getElementById('launcher'), fast = Math.abs(state.timeSpeed) > 7200 && !state.paused;
    const on = this.on = !!state.nightPlan && state.mode === 'earth' && !state.stereo && !app.ship && !(app.tours && app.tours.tour) && !(L && !L.classList.contains('hidden')) && !this.bar.open;
    this.el.style.display = on ? 'block' : 'none';
    if (!on) return;
    if (!this.mine && !this.bar.hist && !(history.state && history.state.sideris)) { this.mine = true; history.pushState({ sideris: 'night' }, ''); }
    // temps très accéléré : on ne recalcule pas toute la nuit à chaque seconde
    if (fast && this.P && performance.now() - (this.calcT || 0) < 2500) return;
    this.calcT = performance.now();
    let P; try { P = this.plan(); } catch (e) { this.el.innerHTML = '<button class="nbX" data-x="1">✕</button><h3>🪐 Planètes de la nuit</h3><p>Calcul impossible à cette date.</p>'; return; }
    if (this.key !== this.pk + P.n0) { this.key = this.pk + P.n0; this.draw(P); }
    // heure affichée
    const now = this.el.querySelector('#nbNow'), x = this.x(app.simTime);
    if (now) { now.style.display = x >= this.x0 && x <= this.x1 ? '' : 'none'; now.setAttribute('transform', `translate(${x.toFixed(1)} 0)`); }
    this.el.querySelectorAll('.nbPlan button').forEach((b) => b.classList.toggle('past', +b.dataset.t < app.simTime));
  }

  x(t) { return this.x0 + ((t - this.t0) / (this.t1 - this.t0)) * (this.x1 - this.x0); }

  draw(P) {
    const night = P.set && P.rise, dark = P.sun.some((h) => h < -6);
    this.t0 = night ? P.set - 0.7 * H : P.n0; this.t1 = night ? P.rise + 0.7 * H : P.end; this.x0 = 62; this.x1 = 512;
    const rows = P.bodies, rh = 19, top = 20, hgt = top + rows.length * rh + 4, X = (t) => this.x(Math.max(this.t0, Math.min(this.t1, t))).toFixed(1), idx = (t) => Math.max(0, Math.min(P.sun.length - 1, Math.round((t - P.n0) / P.step)));
    let g = '';
    let c0 = null, s0 = this.t0; const band = (t) => { if (c0) g += `<rect x="${X(s0)}" y="${top}" width="${(+X(t) - +X(s0)).toFixed(1)}" height="${hgt - top - 4}" fill="${c0}" shape-rendering="crispEdges"/>`; s0 = t; };
    for (let t = this.t0; t < this.t1; t += P.step) { const h = P.sun[idx(t)], c = h > 0 ? '#4d6fae' : h > -6 ? '#33497f' : h > -12 ? '#1d2c56' : h > -18 ? '#111b3a' : '#060a18'; if (c !== c0) { band(t); c0 = c; } } band(this.t1);
    const h0 = new Date(this.t0); h0.setMinutes(0, 0, 0);
    for (let t = +h0 + H; t < this.t1; t += H) { const h = new Date(t).getHours(), lab = (this.t1 - this.t0) / H < 13 || h % 2 === 0; g += `<line x1="${X(t)}" x2="${X(t)}" y1="${top}" y2="${hgt - 4}" stroke="#7f95cc" stroke-opacity="0.22"/>` + (lab ? `<text x="${X(t)}" y="13" text-anchor="middle" fill="#9fb0d8" font-size="11">${h} h</text>` : ''); }
    rows.forEach((o, i) => {
      const y = top + i * rh, mid = y + rh / 2; g += `<text x="0" y="${mid + 4}" font-size="12" fill="${o.seen.length ? '#e4ecff' : '#71809f'}">${o.name}</text>`;
      let a = null; for (let t = this.t0; t <= this.t1 + P.step; t += P.step) { const up = t <= this.t1 && o.hs[idx(t)] > 0; if (up && a === null) a = t; if (!up && a !== null) { g += `<rect x="${X(a)}" y="${mid - 2}" width="${Math.max(1, +X(t) - +X(a)).toFixed(1)}" height="4" rx="2" fill="${o.color}" fill-opacity="0.28"/>`; a = null; } }
      for (const [s, e] of o.seen) if (e > this.t0 && s < this.t1) g += `<rect x="${X(s)}" y="${mid - 5}" width="${Math.max(2, +X(e) - +X(s)).toFixed(1)}" height="10" rx="4" fill="${o.color}" fill-opacity="${o.tele ? 0.5 : 0.92}"/>`;
      if (o.best && o.seen.length) g += `<path d="M${X(o.best.t)} ${mid - 8} l-3.5 -4 h7 z" fill="#ffd166"/>`;
    });
    g += `<g id="nbNow"><line x1="0" x2="0" y1="${top - 3}" y2="${hgt - 2}" stroke="#ff5a4a" stroke-width="2"/></g>`;
    const T = (t) => (t ? hm(t) : '—'), nb = (m) => m.toFixed(1).replace('-0.0', '0.0').replace('.', ',').replace('-', '−');
    const line = (o) => {
      let s;
      if (o.seen.length) {
        const how = o.b === 'Moon' ? `éclairée à ${Math.round(o.phase * 100)} %` : o.tele === 1 ? 'aux jumelles' : o.tele === 2 ? 'au télescope' : `à l'œil nu, magnitude ${nb(o.mag)}`;
        s = `${o.seen.map(([a, b]) => `${hm(a)} – ${hm(b)}`).join(' et ')}<br><small>${how} · au mieux à ${hm(o.best.t)}, ${Math.round(o.best.alt)}° ${toward(o.best.az)}</small>`;
      } else s = `<small>${!night && !dark ? 'pas de nuit' : !o.rise && !o.up ? 'reste sous l\'horizon' : 'levée seulement de jour, ou trop près du Soleil'}</small>`;
      if (!o.seen.length && o.b === 'Moon') s = '<small>levée seulement de jour</small>';
      return `<tr class="${o.seen.length ? '' : 'off'}"><td><button class="nbGo" data-go="${o.b}">${o.name}</button></td><td>${T(o.rise)}</td><td>${T(o.set)}</td><td>${s}</td></tr>`;
    };
    const sorted = [...rows].sort((a, b) => (b.seen.length > 0) - (a.seen.length > 0));
    this.el.innerHTML = `<button class="nbX" data-x="1" title="Fermer">✕</button><button class="nbX nbF" data-f="1" title="Réduire ou déplier">${this.fold ? '▾' : '▴'}</button><h3>🪐 Planètes de la nuit</h3>
      <div class="nbSub">Nuit du ${day(P.n0)} au ${day(P.end)}${night ? ` · Soleil : coucher ${hm(P.set)}, lever ${hm(P.rise)}` : ''}${Math.abs(state.lon / 15 + new Date(P.n0).getTimezoneOffset() / 60) > 3.5 ? ' · heures de votre appareil, pas du lieu' : ''}</div>
      <svg id="nbSvg" viewBox="0 0 516 ${hgt}">${g}</svg>
      <div class="nbMore"><div class="nbSub" style="margin-top:3px">Barre épaisse : visible · barre fine : levée, mais ciel trop clair ou trop basse · ▼ au plus haut · trait rouge : heure affichée</div>
      <table><tr><th>Astre</th><th>Lever</th><th>Coucher</th><th>Visible</th></tr>${sorted.map(line).join('')}</table>
      <h4>Planning de la nuit</h4><div class="nbPlan">${P.events.map(([t, s, b]) => `<button data-t="${t}" data-b="${b || ''}"><b>${hm(t)}</b><span>${s}</span></button>`).join('') || `<p>${nightText(P)}</p>`}</div>
      <div class="nbSub" style="margin-top:6px">Touchez un nom pour voir l'astre au meilleur moment, une ligne du planning ou le graphique pour y aller. Horizon supposé dégagé.</div></div>`;
  }

  // réduite au graphique : le ciel reste visible
  setFold(on) { this.fold = on; this.el.classList.toggle('fold', on); const b = this.el.querySelector('.nbF'); if (b) b.textContent = on ? '▾' : '▴'; }

  // aller à une heure de la nuit, et tourner la vue vers l'astre
  goto(t, b) {
    const app = this.app; app.timeAnim = null; app.simTime = t; setState({ timeSpeed: 1, paused: false });
    if (b) this.setFold(true); // (sinon la fenêtre cacherait l'astre)
    if (b) setTimeout(() => { const o = (app.allTargets || []).find((x) => x.key === b || x.name === LIST.find((l) => l[0] === b)[1]); if (o) app.setTarget(o); }, 150);
    this.update();
  }

  click(e) {
    const q = (s) => e.target.closest(s), P = this.P;
    if (q('[data-x]')) { this.close(); return; }
    if (q('[data-f]')) { this.setFold(!this.fold); return; }
    const go = q('[data-go]'), ln = q('[data-t]');
    if (go) { const o = P.bodies.find((x) => x.b === go.dataset.go); if (o.best) this.goto(o.best.t, o.b); else this.app.showToast(`${o.name} n'est pas visible cette nuit.`, 2500); return; }
    if (ln) { this.goto(+ln.dataset.t, ln.dataset.b); return; }
    const sv = q('#nbSvg');
    if (sv) { const r = sv.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 516; if (x >= this.x0 - 4) this.goto(this.t0 + Math.max(0, Math.min(1, (x - this.x0) / (this.x1 - this.x0))) * (this.t1 - this.t0)); }
  }
}
