// Menu du clic droit (ou appui long du doigt) sur le ciel : zooms possibles sur ce qui se trouve à cet endroit.
import * as THREE from 'three';
import { state } from '../state.js';
import { FR_NAMES } from '../astro.js';
import { MOON_OF } from '../sky/bodies.js';

const hasSystem = (key) => Object.values(MOON_OF).includes(key);

export class CtxMenu {
  constructor(app, toolbar) {
    this.app = app; this.toolbar = toolbar;
    const el = this.el = document.createElement('div');
    el.id = 'ctxMenu'; el.setAttribute('role', 'menu'); document.body.append(el);
    const cv = document.getElementById('view');
    cv.addEventListener('contextmenu', (e) => { e.preventDefault(); this.show(e.clientX, e.clientY); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    app.head.onLongPress = (x, y) => this.show(x, y);
    window.addEventListener('pointerdown', (e) => { if (this.open && !el.contains(e.target)) this.close(); }, true);
    // (Échap ferme ce menu, sans revenir à l'écran d'accueil)
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.open) { e.stopImmediatePropagation(); this.close(); } }, true);
    window.addEventListener('resize', () => this.close());
    cv.addEventListener('wheel', () => this.close(), { passive: true });
  }

  get open() { return this.el.style.display === 'block'; }
  close() { this.el.style.display = 'none'; }

  items(x, y) {
    const app = this.app, out = [], seen = new Set();
    const nm = (o) => ({ Lune: 'la Lune', Soleil: 'le Soleil', Terre: 'la Terre' }[o.name] || (o.label || o.name).replace('\n', ' '));
    const add = (text, fn) => { if (!seen.has(text)) { seen.add(text); out.push([text, fn]); } };
    const zoom = (o, text) => add(`🔍 Zoom sur ${text || nm(o)}`, () => { if (!app.holdObject(o, true)) app.showToast(`${nm(o)} n'est pas visible en ce moment.`, 2500); });
    app.skyCam.updateMatrixWorld();
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2), app.skyCam);
    const dir = rc.ray.direction.clone().normalize();
    const held = app.heldObject();
    if (held) add(app.globe && app.globe.on ? '🌐 Quitter le globe 3D' : `🔓 Déverrouiller ${nm(held)}`, () => app.globe && app.globe.on ? app.globe.quit() : app.releaseHold());
    if (!app.ship && !app.skyHidden(dir)) {
      const all = [], lab = app.labelAt(x, y);
      app.pickHover(dir, 4, all);
      all.sort((a, b) => a.score - b.score);
      const objs = [...(lab ? [lab] : []), ...all.map((a) => a.o)].filter((o) => o.kind !== 'plane').filter((o, i, l) => l.findIndex((p) => p.name === o.name) === i).slice(0, 4);
      for (const o of objs) {
        if (o.kind !== 'body') { zoom(o); continue; }
        zoom(app.bodyTarget(o.key), { Moon: 'la Lune', Sun: 'le Soleil', Earth: 'la Terre' }[o.key] || FR_NAMES[o.key]);
        const sys = hasSystem(o.key) ? o.key : MOON_OF[o.key];
        if (sys) zoom(app.bodyTarget(sys, true), `le système ${FR_NAMES[sys]}`);
        if (o.key === 'Moon' && state.mode === 'earth') { const f = app.pointedLunarFeature(dir); if (f.t) zoom(f.t); }
      }
      if (app.globe && !app.globe.on && app.globe.can() && !app.pointedLunarFeature(dir).err) add('🌐 Tourner la Lune (globe 3D)', () => app.globe.start());
      const c = app.pointedConstellation(dir), t = c && !c.below && (app.allTargets || []).find((k) => k.kind === 'const' && k.name === c.fr);
      if (t) zoom(t, `la constellation : ${c.fr}`);
      if (objs[0] && !held) add(`🔒 Verrouiller ${nm(objs[0])}`, () => app.holdObject(objs[0], false, true));
    }
    add('➕ Agrandir ici (×2)', () => app.head.onPinch(2, x, y));
    add('➖ Réduire (÷2)', () => app.head.onPinch(0.5, x, y));
    if (!held && Math.abs(app.zoom / app.zoomUnit() - 1) > 0.02) add('↺ Zoom 100 %', () => { app.manualZoom = app.zoomTarget = app.zoomUnit(); });
    return out;
  }

  show(x, y) {
    if (state.stereo) return;
    this.toolbar.close();
    this.el.innerHTML = '';
    for (const [text, fn] of this.items(x, y)) {
      const b = document.createElement('button');
      b.textContent = text; b.setAttribute('role', 'menuitem');
      b.onclick = () => { this.close(); fn(); };
      this.el.append(b);
    }
    this.el.style.display = 'block';
    const r = this.el.getBoundingClientRect(), m = 6;
    this.el.style.left = `${Math.max(m, Math.min(x + 2, window.innerWidth - r.width - m))}px`;
    this.el.style.top = `${Math.max(m, Math.min(y + 2, window.innerHeight - r.height - m))}px`;
  }
}
