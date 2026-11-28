// Podomètre : détecte les pas grâce à l'accéléromètre du téléphone (marche sur place).
export class Pedometer {
  constructor(onStep) {
    this.onStep = onStep;
    this.avg = 9.81;
    this.last = 0;
    this.armed = true;
    this.enabled = false;
    this.handler = (e) => this.onMotion(e);
    window.addEventListener('devicemotion', this.handler);
  }
  onMotion(e) {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x === null) return;
    this.enabled = true;
    const m = Math.hypot(a.x, a.y, a.z);
    this.avg = this.avg * 0.96 + m * 0.04;
    const d = m - this.avg;
    const now = performance.now();
    // pic au-dessus du seuil puis retour sous le seuil bas (hystérésis)
    if (this.armed && d > 1.6 && now - this.last > 300) {
      this.armed = false;
      this.last = now;
      this.onStep(Math.min(1.5, d / 3));
    } else if (!this.armed && d < 0.4) {
      this.armed = true;
    }
  }
}
