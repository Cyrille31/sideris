// Podomètre pour la marche sur place avec le téléphone sur la tête.
//
// Principe :
//  - on estime la gravité (filtre passe-bas) et on ne garde que l'accélération VERTICALE :
//    un pas fait monter puis redescendre la tête, alors que tourner la tête ne produit
//    presque rien sur cet axe ;
//  - un pas = un pic vertical franchissant un seuil adaptatif (proportionnel au bruit mesuré),
//    séparé du précédent par 0,28 à 1,3 s, et rejeté si la tête tourne vite ;
//  - à l'arrêt (aucun pas, signal calme) on recale le biais et le niveau de bruit des capteurs ;
//  - le premier pas n'est validé que par le second (évite qu'un hochement de tête fasse avancer) ;
//  - chaque pas « doit » une longueur de foulée ; on parcourt cette distance à la cadence
//    mesurée : la distance totale est exactement (nombre de pas × foulée) et l'on s'arrête
//    dès qu'on cesse de marcher.
import * as THREE from 'three';

export const STRIDE = 0.72; // m — foulée d'un marcheur (~1,2 m/s à 1,7 pas/s)

export class Pedometer {
  // getOrientation() : { q: orientation de l'écran (repère three), screenOrient: angle de l'écran (rad) } ou null
  constructor(onStep, getOrientation = null) {
    this.onStep = onStep;
    this.getOrientation = getOrientation;
    this.g = null;            // gravité estimée (m/s²)
    this.bias = 0;            // biais de l'accélération verticale
    this.noise = 0.25;        // écart-type du bruit vertical à l'arrêt
    this.v = 0;               // accélération verticale filtrée
    this.peak = 0; this.armed = true;
    this.lastStep = 0;
    this.pending = null;      // premier pas en attente de confirmation
    this.interval = 0.6;      // intervalle moyen entre pas (s)
    this.owed = 0;            // distance restant à parcourir (m)
    this.steps = 0;
    this.enabled = false;
    this.walking = false;
    this.rot = 0;
    this.calm = 0;
    // hauteur de la tête (accroupissement) : double intégration de l'accélération verticale,
    // remise à zéro de la vitesse à chaque immobilité (ZUPT) et recalage du biais à l'arrêt
    this.height = 0;          // m (négatif = accroupi)
    this.hv = 0;              // vitesse verticale (m/s)
    this.hBias = 0;
    this.gRest = null;        // norme de la gravité mesurée à l'arrêt
    this.stillT = 0;
    this.h0 = 0;              // hauteur au début du mouvement en cours
    window.addEventListener('devicemotion', (e) => this.onMotion(e));
  }

  onMotion(e) {
    const ag = e.accelerationIncludingGravity;
    if (!ag || ag.x === null) return;
    this.enabled = true;
    const now = performance.now() / 1000;
    const dt = Math.min(0.1, Math.max(0.005, (e.interval > 1 ? e.interval / 1000 : e.interval) || 0.016));
    const a = [ag.x, ag.y, ag.z];
    if (!this.g) this.g = a.slice();
    // gravité : passe-bas ~0,6 s
    const kg = 1 - Math.exp(-dt / 0.6);
    for (let i = 0; i < 3; i++) this.g[i] += (a[i] - this.g[i]) * kg;
    const gn = Math.hypot(...this.g) || 9.81;
    // accélération verticale (vers le haut), hors gravité
    let vert = ((a[0] - this.g[0]) * this.g[0] + (a[1] - this.g[1]) * this.g[1] + (a[2] - this.g[2]) * this.g[2]) / gn - this.bias;
    // passe-bas ~5 Hz pour lisser
    this.v += (vert - this.v) * (1 - Math.exp(-dt / 0.035));
    const rr = e.rotationRate;
    this.rot = rr && rr.alpha !== null ? Math.hypot(rr.alpha, rr.beta, rr.gamma) * Math.PI / 180 : 0;

    // recalage à l'arrêt
    const still = now - this.lastStep > 1.5 && Math.abs(this.v) < Math.max(0.6, 3 * this.noise) && this.rot < 0.5;
    if (still) {
      this.calm += dt;
      if (this.calm > 0.8) {
        const k = 1 - Math.exp(-dt / 2);
        this.bias += vert * k;
        this.noise += (Math.abs(this.v) * 1.25 - this.noise) * k;
        this.noise = Math.min(0.8, Math.max(0.08, this.noise));
      }
    } else this.calm = 0;

    this.trackHeight(e, a, gn, dt);

    // détection de pic avec hystérésis
    const hi = Math.max(0.9, 4 * this.noise), lo = hi * 0.35;
    if (this.armed) {
      if (this.v > hi) { this.armed = false; this.peak = this.v; }
    } else {
      this.peak = Math.max(this.peak, this.v);
      if (this.v < lo) { this.armed = true; this.step(now); }
    }
  }

  // ---------- accroupissement ----------
  // L'accélération est ramenée dans le repère du monde grâce à l'orientation du gyroscope
  // (et non plus à une gravité filtrée, qui se trompait dès qu'on penchait la tête).
  // La hauteur ne change que par « mouvements » complets : départ immobile, arrivée immobile,
  // vitesse finale presque nulle, déplacement net d'au moins 20 cm. Tout le reste est ignoré,
  // ce qui empêche la dérive et les inversions.
  trackHeight(e, a, gn, dt) {
    const o = this.getOrientation && this.getOrientation();
    let up;
    if (o && o.q) {
      _q.copy(o.q).multiply(_qz.setFromAxisAngle(_z, o.screenOrient || 0));
      const wy = _v.set(a[0], a[1], a[2]).applyQuaternion(_q).y;
      if (this.sgn === undefined) this.sgn = wy >= 0 ? 1 : -1; // certains navigateurs inversent le signe
      if (this.gRestW === undefined) this.gRestW = Math.abs(wy);
      up = this.sgn * wy - this.gRestW;
      this.hSource = 'gyro';
    } else {
      const gx = this.g[0] / gn, gy = this.g[1] / gn, gz = this.g[2] / gn;
      const along = a[0] * gx + a[1] * gy + a[2] * gz;
      if (this.gRest === null) this.gRest = along;
      up = along - this.gRest;
      this.hSource = 'gravité';
    }
    up -= this.hBias;
    const quiet = Math.abs(up) < Math.max(0.35, 3 * this.noise);
    this.stillT = quiet ? this.stillT + dt : 0;
    // immobile = accélération faible ET vitesse estimée faible (sinon : descente lente à vitesse constante)
    const evSlow = !this.ev || Math.abs(this.ev.v) < 0.2 || this.stillT > 1.2;
    if (this.walking) { this.ev = null; }
    else if (this.stillT > 0.2 && evSlow) {
      if (this.ev) this.finishMove();
      if (this.stillT > 0.5) {
        const k = 1 - Math.exp(-dt / 1.5);
        this.hBias += up * k;
      }
    } else {
      if (!this.ev) this.ev = { v: 0, h: 0, t: 0, steps: this.steps };
      if (quiet && this.stillT > 0.2) { /* glisse à vitesse constante : on continue d'intégrer */ }
      const ev = this.ev;
      ev.v += up * dt; ev.h += ev.v * dt; ev.t += dt;
      if (ev.t > 4) this.ev = null; // trop long : ce n'est pas un accroupissement
    }
    if (this.walking && this.height < 0) this.height = Math.min(0, this.height + 0.8 * dt); // en marchant on est debout
  }

  finishMove() {
    const ev = this.ev; this.ev = null;
    const ok = ev.t > 0.35 && Math.abs(ev.h) > 0.2 && Math.abs(ev.v) < 0.35 && this.steps === ev.steps;
    this.lastMove = { h: ev.h, t: ev.t, v: ev.v, ok };
    if (!ok) return;
    let h = this.height + ev.h;
    if (ev.h > 0 && h > -0.2) h = 0; // relevé : retour exact à la position debout
    this.height = Math.max(-1.2, Math.min(0, h));
    this.pending = null; this.owed = 0; // ce n'était pas un pas
  }

  get crouching() { return !!this.ev && Math.abs(this.ev.h) > 0.15 && this.ev.t < 2.5; }

  step(now) {
    if (this.rot > 2.5) return; // la tête tourne vite : ce n'est pas un pas
    if (this.crouching) { this.pending = null; return; } // on se baisse ou on se relève
    const dt = now - this.lastStep;
    if (dt < 0.28) return;
    this.lastStep = now;
    if (dt > 1.3) {
      // reprise de la marche : on attend un second pas pour confirmer
      this.pending = now;
      this.walking = false;
      return;
    }
    this.ev = null;
    this.interval += (THREE_clamp(dt, 0.35, 1.2) - this.interval) * 0.35;
    if (this.pending !== null) { this.addStep(); this.pending = null; }
    this.addStep();
    this.walking = true;
  }

  addStep() {
    this.steps++;
    this.owed += STRIDE;
    this.onStep && this.onStep();
  }

  // à appeler à chaque image : renvoie la distance à parcourir maintenant (m)
  advance(dt) {
    const now = performance.now() / 1000;
    if (now - this.lastStep > Math.max(1.2, this.interval * 1.8)) this.walking = false;
    if (this.owed <= 0) return 0;
    // vitesse = foulée / intervalle, bornée à une marche raisonnable
    let speed = THREE_clamp(1.12 * STRIDE / this.interval, 0.6, 1.9);
    if (!this.walking) speed = Math.max(speed, 1.0); // on termine le dernier pas sans traîner
    // retard accumulé : on accélère un peu plutôt que de perdre des pas
    speed *= 1 + Math.max(0, this.owed - STRIDE) / STRIDE;
    const d = Math.min(this.owed, speed * dt);
    this.owed -= d;
    return d;
  }

  get cadence() { return this.walking ? 1 / this.interval : 0; }
}

const _q = new THREE.Quaternion(), _qz = new THREE.Quaternion(), _z = new THREE.Vector3(0, 0, 1), _v = new THREE.Vector3();
function THREE_clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
