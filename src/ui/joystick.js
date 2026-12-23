// Petit joystick (en bas à droite) pour se déplacer sur la Lune hors du casque, au doigt ou à la souris.
import { state } from '../state.js';

const dead = (v) => { const a = Math.abs(v); return a < 0.12 ? 0 : (Math.sign(v) * (a - 0.12)) / 0.88; };

export class Joystick {
  constructor(app) {
    this.app = app; this.raw = { x: 0, y: 0 };
    const el = this.el = document.createElement('div');
    el.id = 'joystick'; el.title = 'Se déplacer';
    el.innerHTML = '<i class="u">▲</i><i class="d">▼</i><i class="l">◀</i><i class="r">▶</i><b></b>';
    document.body.append(el);
    this.knob = el.querySelector('b');
    this.id = null;
    const move = (e) => {
      const r = el.getBoundingClientRect(), R = r.width / 2;
      let x = (e.clientX - r.left - R) / (R * 0.72), y = (e.clientY - r.top - R) / (R * 0.72);
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      this.set(x, y);
    };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (e.button === 2 || this.id !== null) return;
      this.id = e.pointerId; el.setPointerCapture(e.pointerId); el.classList.add('on'); move(e);
    });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === this.id) move(e); });
    const end = (e) => { if (!e || e.pointerId === this.id) this.release(); };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, end);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => end());
    this.launcher = document.getElementById('launcher');
    setInterval(() => this.layout(), 250);
  }

  // x : droite, y : avant (−1 à 1)
  get x() { return dead(this.raw.x); }
  get y() { return -dead(this.raw.y); }
  set(x, y) { this.raw = { x, y }; const R = this.el.offsetWidth / 2 * 0.62; this.knob.style.transform = `translate(${x * R}px, ${y * R}px)`; }
  release() { this.id = null; this.el.classList.remove('on'); this.set(0, 0); }

  layout() {
    const on = state.mode === 'moon' && !!this.app.moon && !state.stereo && !this.app.ship && !(this.launcher && !this.launcher.classList.contains('hidden'));
    if (on === this.shown) return;
    this.shown = on; this.el.style.display = on ? 'block' : 'none';
    if (!on) this.release();
  }
}
