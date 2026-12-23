// Petit joystick pour se déplacer sur la Lune hors du casque, au doigt ou à la souris.
// On prend le rond bleu puis on s'en éloigne : la plage utile va jusqu'à 5 fois le rayon dessiné.
// La poignée ✥ déplace le joystick sur l'écran.
import { state, setState } from '../state.js';

const REACH = 5, DEAD = 9; // plage (en rayons), zone morte (px)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Joystick {
  constructor(app) {
    this.app = app; this.x = 0; this.y = 0; // x : droite, y : avant (−1 à 1)
    const el = this.el = document.createElement('div');
    el.id = 'joystick'; el.title = 'Se déplacer : prenez le rond bleu et éloignez-vous';
    el.innerHTML = '<i class="u">▲</i><i class="d">▼</i><i class="l">◀</i><i class="r">▶</i><b></b><em title="Déplacer le joystick (double-clic : le remettre à sa place)">✥</em>';
    document.body.append(el);
    this.knob = el.querySelector('b');
    this.id = null;
    // effort sur un axe : distance au centre, rapportée à la plage (réduite si le bord de l'écran est plus
    // proche, pour que la pleine vitesse reste toujours atteignable)
    const axis = (d, neg, pos, max) => Math.sign(d) * clamp((Math.abs(d) - DEAD) / (clamp((d < 0 ? neg : pos) * 0.92, 45, max) - DEAD), 0, 1);
    const move = (e) => {
      const r = el.getBoundingClientRect(), R = r.width / 2, cx = r.left + R, cy = r.top + R, dx = e.clientX - cx, dy = e.clientY - cy;
      this.x = axis(dx, cx, window.innerWidth - cx, R * REACH);
      this.y = -axis(dy, cy, window.innerHeight - cy, R * REACH);
      const k = Math.min(1, (R * 0.62) / (Math.hypot(dx, dy) || 1)); // le rond reste dans le dessin
      this.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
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

    // poignée de déplacement ; la position est gardée en fraction de l'écran
    const grip = el.querySelector('em');
    let g = null, last = 0;
    grip.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const r = el.getBoundingClientRect();
      g = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, moved: false }; grip.setPointerCapture(e.pointerId);
    });
    grip.addEventListener('pointermove', (e) => {
      if (!g || e.pointerId !== g.id) return;
      e.stopPropagation();
      if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 5) return;
      g.moved = true; g.pos = this.place(e.clientX - g.dx, e.clientY - g.dy);
    });
    const drop = (e) => {
      if (!g || e.pointerId !== g.id) return;
      e.stopPropagation(); const d = g; g = null;
      if (d.moved) { setState({ joyPos: d.pos }); return; }
      if (e.type === 'pointerup' && e.timeStamp - last < 450) { setState({ joyPos: null }); this.restore(); }
      last = e.timeStamp;
    };
    grip.addEventListener('pointerup', drop); grip.addEventListener('pointercancel', drop);
    window.addEventListener('resize', () => this.restore());
    this.launcher = document.getElementById('launcher');
    setInterval(() => this.layout(), 250);
  }

  // pose le joystick (coin haut gauche, px) sans sortir de l'écran ; renvoie la position en fractions
  place(left, top) {
    const s = this.el.offsetWidth, w = Math.max(1, window.innerWidth - s - 24), t = Math.max(1, window.innerHeight - s - 24);
    const fx = clamp((left - 12) / w, 0, 1), fy = clamp((top - 12) / t, 0, 1), st = this.el.style;
    st.left = `${12 + fx * w}px`; st.top = `${12 + fy * t}px`; st.right = st.bottom = 'auto';
    return [+fx.toFixed(4), +fy.toFixed(4)];
  }
  restore() {
    const p = state.joyPos, st = this.el.style;
    if (!this.shown) return;
    if (!Array.isArray(p)) { st.left = st.top = st.right = st.bottom = ''; return; }
    const s = this.el.offsetWidth;
    this.place(12 + p[0] * (window.innerWidth - s - 24), 12 + p[1] * (window.innerHeight - s - 24));
  }
  release() { this.id = null; this.el.classList.remove('on'); this.x = this.y = 0; this.knob.style.transform = ''; }

  layout() {
    const on = state.mode === 'moon' && !!this.app.moon && !state.stereo && !this.app.ship && !(this.launcher && !this.launcher.classList.contains('hidden'));
    if (on === this.shown) return;
    this.shown = on; this.el.style.display = on ? 'block' : 'none';
    if (on) this.restore(); else this.release();
  }
}
