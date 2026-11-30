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
export const STRIDE = 0.72; // m — foulée d'un marcheur (~1,2 m/s à 1,7 pas/s)

export class Pedometer {
  constructor(onStep) {
    this.onStep = onStep;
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

  trackHeight(e, a, gn, dt) {
    const gx = this.g[0] / gn, gy = this.g[1] / gn, gz = this.g[2] / gn; // vers le haut
    const lin = e.acceleration;
    let up;
    if (lin && lin.x !== null && lin.x !== undefined) up = lin.x * gx + lin.y * gy + lin.z * gz;
    else {
      const along = a[0] * gx + a[1] * gy + a[2] * gz;
      if (this.gRest === null) this.gRest = along;
      up = along - this.gRest;
    }
    up -= this.hBias;
    const quiet = Math.abs(up) < Math.max(0.3, 3 * this.noise) && this.rot < 0.6;
    this.stillT = quiet ? this.stillT + dt : 0;
    if (this.stillT > 0.25) {
      // immobile : vitesse nulle, recalage du biais (et de la gravité)
      this.hv = 0;
      const k = 1 - Math.exp(-dt / 1.5);
      this.hBias += up * k;
      if (!(lin && lin.x !== null && lin.x !== undefined) && this.gRest !== null) this.gRest += (a[0] * gx + a[1] * gy + a[2] * gz - this.gRest) * k;
      this.h0 = this.height;
      // longue immobilité près de la position debout : on efface la petite dérive
      if (this.stillT > 8 && Math.abs(this.height) < 0.12) this.height *= Math.exp(-dt / 3);
    } else if (this.walking) {
      // en marchant on est debout : retour progressif à la hauteur normale
      this.hv = 0;
      this.height -= Math.sign(this.height) * Math.min(Math.abs(this.height), 0.6 * dt);
      this.h0 = this.height;
    } else {
      this.hv += up * dt;
      this.height += this.hv * dt;
    }
    if (this.height > 0.15) { this.height = 0.15; this.hv = Math.min(this.hv, 0); }
    if (this.height < -1.3) { this.height = -1.3; this.hv = Math.max(this.hv, 0); }
  }

  // le mouvement en cours est-il un accroupissement plutôt qu'un pas ?
  get crouching() { return Math.abs(this.height - this.h0) > 0.18; }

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

function THREE_clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
