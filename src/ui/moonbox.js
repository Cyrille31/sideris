// Petit encart « état de la Lune » dans un coin de l'écran : phase, hauteur et effet sur les étoiles visibles.
import * as A from 'astronomy-engine';
import * as THREE from 'three';
import { state, setState } from '../state.js';
import { limMagAt, skyUniforms } from '../sky/common.js';

export const MOON_CORNERS = [['', 'masqué'], ['tr', 'en haut à droite'], ['tl', 'en haut à gauche'], ['br', 'en bas à droite'], ['bl', 'en bas à gauche']];
const NAMES = ['Nouvelle Lune', 'Premier croissant', 'Premier quartier', 'Gibbeuse croissante', 'Pleine Lune', 'Gibbeuse décroissante', 'Dernier quartier', 'Dernier croissant'];
const ZEN = new THREE.Vector3(0, 1, 0), nb = (x) => x.toFixed(1).replace('.', ',');

export class MoonBox {
  constructor(app) {
    this.app = app; this.key = '';
    const el = this.el = document.createElement('button');
    el.id = 'moonBox'; el.title = 'État de la Lune';
    el.innerHTML = '<canvas width="72" height="72"></canvas><span><b></b><i></i><i></i></span>';
    el.onclick = () => { this.open = !this.open; this.update(); };
    document.body.appendChild(el);
    [this.b, this.l1, this.l2] = el.querySelectorAll('b, i');
    setInterval(() => this.update(), 500);
  }

  update() {
    const app = this.app, el = this.el, M = app.sky.bodies.Moon, launcher = document.getElementById('launcher');
    const on = !!state.moonBox && !!M && state.mode === 'earth' && !state.stereo && !app.ship && !(app.tours && app.tours.tour) && !(launcher && !launcher.classList.contains('hidden'));
    el.style.display = on ? 'flex' : 'none';
    if (!on) return;
    el.dataset.c = state.moonBox;
    const ph = A.MoonPhase(new Date(app.simTime)), ill = (1 - Math.cos(ph * Math.PI / 180)) / 2;
    const alt = Math.asin(Math.max(-1, Math.min(1, app.sky.moonWorld.y))) * 180 / Math.PI, sun = Math.asin(Math.max(-1, Math.min(1, app.sky.sunWorld.y))) * 180 / Math.PI;
    // dernière magnitude visible au zénith, avec puis sans la lumière de la Lune (hors effet du zoom)
    const U = skyUniforms.uMoonLight, gain = skyUniforms.uMagGain.value, lim = limMagAt(ZEN) - gain;
    const keep = U.value; U.value = 0; const dark = limMagAt(ZEN) - gain; U.value = keep;
    this.b.textContent = `Lune ${Math.round(ill * 100)} %`;
    this.l1.textContent = alt > 0 ? `à ${Math.round(alt)}° de hauteur` : 'sous l\'horizon';
    const atmo = skyUniforms.uAtmo.value > 0.5;
    if (!this.open) this.l2.textContent = !atmo ? '' : sun > -6 ? '' : `étoiles jusqu'à mag. ${nb(lim)}`;
    else {
      this.l2.textContent = `${NAMES[Math.floor(((ph + 22.5) % 360) / 45)]}. ` + (!atmo ? 'Sans atmosphère, elle ne gêne pas les étoiles.'
        : sun > -6 ? 'C\'est le jour ou le crépuscule qui cache les étoiles.'
          : dark - lim > 0.15 ? `Elle éclaire le ciel : étoiles visibles jusqu'à la magnitude ${nb(lim)}, contre ${nb(dark)} sans elle.`
            : `Elle ne gêne pas les étoiles en ce moment (magnitude ${nb(lim)}).`);
    }
    el.classList.toggle('open', !!this.open);
    const south = state.lat < 0, key = `${Math.round(ph)}${south}`;
    if (key !== this.key) { this.key = key; this.draw(ph, south); }
  }

  // éclairée à droite quand elle croît, vue de l'hémisphère nord ; l'inverse au sud
  draw(ph, south) {
    const c = this.el.querySelector('canvas').getContext('2d'), R = 32, a = ph * Math.PI / 180, right = (ph < 180) !== south;
    c.clearRect(0, 0, 72, 72); c.save(); c.translate(36, 36);
    c.fillStyle = '#39415a'; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill();
    if (!right) c.scale(-1, 1);
    c.fillStyle = '#f4f0dc'; c.beginPath(); c.arc(0, 0, R, -Math.PI / 2, Math.PI / 2);
    const x = Math.cos(a) * R; // terminateur : demi-ellipse, vers la droite (croissant) ou la gauche (gibbeuse)
    c.ellipse(0, 0, Math.abs(x), R, 0, Math.PI / 2, -Math.PI / 2, x > 0); c.fill();
    c.restore();
  }

  static options(h) {
    return h('label', {}, '🌙 État de la Lune : ', h('select', { onchange: (e) => setState({ moonBox: e.target.value }) },
      MOON_CORNERS.map(([v, l]) => h('option', { value: v, ...(state.moonBox === v ? { selected: '' } : {}) }, l))));
  }
}
