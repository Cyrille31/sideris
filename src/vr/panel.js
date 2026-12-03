// Panneau interactif dessiné sur un canvas, piloté par le pointeur du regard (fixation) ou un tap.
import * as THREE from 'three';

export class Panel {
  constructor(pxW, pxH, worldW) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = pxW; this.canvas.height = pxH;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    const worldH = worldW * pxH / pxW;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(worldW, worldH), new THREE.MeshBasicMaterial({
      map: this.texture, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, opacity: 1,
    }));
    this.mesh.renderOrder = 50;
    this.mesh.userData.panel = this;
    this.items = [];
    this.hoverId = null;
    this.dwellT = 0;
    this.dirty = true;
    this.dwell = 1.4;
  }

  setItems(items) { this.items = items; this.dirty = true; }

  // strict : seule la bande centrale (tiers de la largeur, toute la hauteur) est active,
  // pour pouvoir parcourir les boutons du regard sans les déclencher
  itemAt(uv, strict = false) {
    if (!uv) return null;
    const x = uv.x * this.canvas.width, y = (1 - uv.y) * this.canvas.height;
    for (const it of this.items) {
      if (!it.onClick || it.disabled) continue;
      const x0 = strict ? it.x + it.w / 3 : it.x, x1 = strict ? it.x + (2 * it.w) / 3 : it.x + it.w;
      if (x >= x0 && x <= x1 && y >= it.y && y <= it.y + it.h) return it;
    }
    return null;
  }

  // uv : coordonnées du regard sur le panneau (ou null) ; tap : clic immédiat
  update(dt, uv, tap) {
    // regard : bande centrale seulement ; toucher l'écran : tout le bouton sous le pointeur
    const it = this.itemAt(uv, !tap) || (tap ? this.itemAt(uv) : null);
    const id = it ? it.id : null;
    if (id !== this.hoverId) { this.hoverId = id; this.dwellT = 0; this.dirty = true; }
    let progress = 0;
    if (it) {
      this.dwellT += dt;
      progress = Math.min(1, this.dwellT / this.dwell);
      if (tap || this.dwellT >= this.dwell) {
        this.dwellT = it.repeat ? this.dwell * 0.55 : -1e9; // pas de répétition pour les bascules
        // retour visuel : le bouton activé change de couleur un instant
        this.flashId = it.id; this.flashUntil = performance.now() + 450;
        it.onClick();
        this.dirty = true;
      }
      if (this.dwellT < 0) progress = 0;
    }
    if (it && progress > 0) this.dirty = true;
    if (this.flashId && performance.now() > this.flashUntil) { this.flashId = null; this.dirty = true; }
    this.progress = progress;
    if (this.dirty) this.draw();
    return it;
  }

  draw() {
    const c = this.ctx, W = this.canvas.width, H = this.canvas.height;
    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(8,14,30,0.86)';
    roundRect(c, 4, 4, W - 8, H - 8, 28); c.fill();
    c.strokeStyle = 'rgba(120,170,255,0.6)'; c.lineWidth = 3; c.stroke();
    for (const it of this.items) {
      if (it.kind === 'text') {
        c.fillStyle = it.color || '#cfe0ff';
        c.font = `${it.bold ? '700' : '500'} ${it.size || 30}px system-ui, sans-serif`;
        c.textAlign = it.align || 'left'; c.textBaseline = 'middle';
        c.fillText(it.label, it.x, it.y + (it.h || 0) / 2);
        continue;
      }
      const hover = it.id === this.hoverId;
      const flash = it.id === this.flashId;
      c.fillStyle = it.disabled ? 'rgba(60,60,70,0.5)' : flash ? 'rgba(240,150,40,0.95)' : it.active ? (it.activeColor || 'rgba(40,120,220,0.92)') : 'rgba(35,50,85,0.92)';
      roundRect(c, it.x, it.y, it.w, it.h, 16); c.fill();
      if (hover) { c.strokeStyle = '#ffd166'; c.lineWidth = 5; c.stroke(); }
      if (!it.disabled) { c.fillStyle = hover ? 'rgba(255,209,102,0.16)' : 'rgba(255,255,255,0.06)'; c.fillRect(it.x + it.w / 3, it.y + 4, it.w / 3, it.h - 8); }
      if (hover && this.progress > 0) {
        c.fillStyle = 'rgba(255,209,102,0.35)';
        roundRect(c, it.x, it.y, it.w * this.progress, it.h, 16); c.fill();
      }
      c.fillStyle = it.disabled ? '#8890a0' : '#ffffff';
      c.font = `600 ${it.size || 30}px system-ui, sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      const lines = String(it.label).split('\n');
      lines.forEach((ln, k) => c.fillText(ln, it.x + it.w / 2, it.y + it.h / 2 + (k - (lines.length - 1) / 2) * (it.size || 30) * 1.1));
    }
    this.texture.needsUpdate = true;
    this.dirty = false;
  }
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
