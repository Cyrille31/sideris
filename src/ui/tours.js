// Balades sidérales : visites guidées et racontées du ciel. À chaque étape, la vue va sur une
// constellation, une étoile ou un objet, le cadre, et le texte s'affiche (et peut être lu à voix haute).
import { state, setState } from '../state.js';

// step : { t: nom de l'objet, k: 'const' | 'star' | 'dso' | 'body', z: zoom en % (sinon cadrage auto), text }
export const TOURS = [
  {
    id: 'andromede', title: 'Andromède, Persée et le monstre marin', icon: '⛓',
    sub: 'Le grand mythe du ciel d\'automne : Cassiopée, Céphée, Andromède, Persée, Pégase…',
    steps: [
      { t: 'Cassiopée', k: 'const', text: 'Voici Cassiopée, reconnaissable à son grand W. Dans la légende grecque, c\'est la reine d\'Éthiopie. Elle se vantait d\'être plus belle que les Néréides, les nymphes de la mer. Offensé, Poséidon envoya un monstre marin ravager les côtes du royaume.' },
      { t: 'Céphée', k: 'const', text: 'Juste à côté, Céphée, le roi, son époux : ses étoiles dessinent une petite maison au toit pointu. Pour sauver son peuple, un oracle lui ordonna de livrer sa fille, Andromède, au monstre.' },
      { t: 'Andromède', k: 'const', text: 'Andromède fut enchaînée à un rocher face à la mer. Dans le ciel, elle forme deux longues chaînes d\'étoiles qui partent d\'un coin du grand carré de Pégase.' },
      { t: 'M31', k: 'dso', text: 'Dans Andromède se cache la galaxie d\'Andromède, M31 : une immense spirale de plusieurs centaines de milliards d\'étoiles, à 2,5 millions d\'années-lumière. C\'est l\'objet le plus lointain visible à l\'œil nu, une petite tache floue par une nuit bien noire.' },
      { t: 'Baleine', k: 'const', text: 'Le monstre marin, Cétus, c\'est la Baleine : une grande constellation peu brillante, plus bas dans le ciel. Elle abrite Mira, « la merveilleuse », une étoile géante dont l\'éclat varie beaucoup en une dizaine de mois.' },
      { t: 'Persée', k: 'const', text: 'Le héros Persée revenait de son combat contre la Gorgone Méduse, dont le regard changeait les êtres en pierre. Il aperçut Andromède, brandit la tête de Méduse vers le monstre et le pétrifia. Puis il épousa Andromède.' },
      { t: 'Algol', k: 'star', z: 300, text: 'L\'étoile Algol, « la tête du démon » en arabe, représente l\'œil de Méduse. Tous les 2 jours et 21 heures, elle faiblit pendant quelques heures : une étoile compagne passe devant elle. Les anciens la disaient « clignante ».' },
      { t: 'Pégase', k: 'const', text: 'Pégase, le cheval ailé né du sang de Méduse, complète le tableau ; son grand carré est le repère du ciel d\'automne. Quant à Cassiopée, Poséidon la plaça près du pôle pour la punir : elle passe une partie de la nuit la tête en bas.' },
    ],
  },
  {
    id: 'ourses', title: 'Les deux Ourses et l\'étoile Polaire', icon: '🐻',
    sub: 'Callisto et Arcas, la Polaire, Mizar et Alcor, le Dragon, Arcturus',
    steps: [
      { t: 'Grande Ourse', k: 'const', text: 'La Grande Ourse, avec sa célèbre casserole de sept étoiles. Pour les Grecs, c\'était Callisto, une nymphe chasseresse, compagne d\'Artémis, aimée de Zeus. Héra, jalouse, la changea en ourse.' },
      { t: 'Petite Ourse', k: 'const', text: 'Des années plus tard, son fils Arcas, devenu chasseur, rencontra l\'ourse sans la reconnaître et faillit la tuer. Zeus arrêta son geste et les plaça tous deux dans le ciel : l\'ourse et son petit, la Petite Ourse.' },
      { t: 'Polaris', k: 'star', z: 150, text: 'Au bout de la queue de la Petite Ourse brille l\'étoile Polaire, presque exactement au-dessus du pôle Nord : tout le ciel semble tourner autour d\'elle. Pour la trouver, prolongez environ cinq fois l\'écart entre les deux étoiles du bord de la casserole.' },
      { t: 'Mizar', k: 'star', z: 800, text: 'Au milieu du manche de la casserole, Mizar a une petite voisine, Alcor. On raconte que les Arabes s\'en servaient pour éprouver la vue des guerriers : une bonne vue sépare les deux étoiles.' },
      { t: 'Dragon', k: 'const', text: 'Entre les deux Ourses serpente le Dragon : Ladon, le gardien des pommes d\'or du jardin des Hespérides, vaincu par Héraclès. Il y a 4 700 ans, son étoile Thuban était l\'étoile polaire, à l\'époque des pyramides d\'Égypte.' },
      { t: 'Bouvier', k: 'const', text: 'En suivant la courbe du manche, on arrive à Arcturus, l\'étoile orangée du Bouvier : son nom veut dire « le gardien de l\'ourse ». Héra obtint que les deux Ourses ne se baignent jamais dans l\'océan : vues de France, elles ne se couchent jamais.' },
    ],
  },
  {
    id: 'orion', title: 'Orion le chasseur et le ciel d\'hiver', icon: '🏹',
    sub: 'Orion, sa nébuleuse, Sirius, le Taureau, les Pléiades et le Scorpion',
    steps: [
      { t: 'Orion', k: 'const', text: 'Voici Orion, le géant chasseur, fils de Poséidon, avec ses trois étoiles alignées : la ceinture. Il se vantait de pouvoir tuer tous les animaux de la Terre.' },
      { t: 'Betelgeuse', k: 'star', z: 300, text: 'À son épaule, Bételgeuse, une supergéante rouge : placée à la place du Soleil, elle engloutirait la Terre et Mars. En fin de vie, elle explosera un jour en supernova. À l\'opposé, à son pied, Rigel est une supergéante bleue.' },
      { t: 'M42', k: 'dso', text: 'Sous la ceinture pend l\'épée d\'Orion, avec la grande nébuleuse d\'Orion : un nuage de gaz à 1 350 années-lumière où naissent des étoiles. Une simple paire de jumelles la montre.' },
      { t: 'Grand Chien', k: 'const', text: 'Le chasseur est suivi de ses chiens. Dans le Grand Chien brille Sirius, l\'étoile la plus brillante de la nuit, à 8,6 années-lumière seulement. Chez les Égyptiens, son retour à l\'aube annonçait la crue du Nil.' },
      { t: 'Taureau', k: 'const', text: 'Face à Orion charge le Taureau : Zeus lui-même, changé en taureau blanc pour enlever la princesse Europe. Son œil rouge est l\'étoile Aldébaran.' },
      { t: 'M45', k: 'dso', text: 'Sur le dos du Taureau, les Pléiades : les sept filles d\'Atlas, poursuivies par Orion, que Zeus changea en colombes puis en étoiles. C\'est un amas de jeunes étoiles bleues ; à l\'œil nu, on en compte six ou sept.' },
      { t: 'Scorpion', k: 'const', text: 'Pour punir l\'orgueil d\'Orion, la déesse de la Terre envoya un scorpion qui le piqua au talon. Zeus les plaça aux deux bouts du ciel : quand le Scorpion se lève à l\'est, Orion se couche à l\'ouest. On ne les voit jamais ensemble.' },
    ],
  },
  {
    id: 'ete', title: 'Le triangle d\'été et la rivière d\'argent', icon: '🌌',
    sub: 'Véga, Deneb, Altaïr : Orphée, le cygne de Zeus, et la Tisserande et le Bouvier',
    steps: [
      { t: 'Lyre', k: 'const', text: 'Voici la Lyre, l\'instrument d\'Orphée, dont la musique charmait les bêtes et même les pierres. Il descendit aux Enfers chercher son épouse Eurydice, mais se retourna trop tôt et la perdit pour toujours.' },
      { t: 'Vega', k: 'star', z: 300, text: 'Véga, l\'étoile de la Lyre, est à 25 années-lumière. Avec Deneb et Altaïr, elle forme le grand triangle d\'été. Dans 12 000 ans, à cause de la lente oscillation de l\'axe de la Terre, ce sera elle l\'étoile polaire.' },
      { t: 'M57', k: 'dso', text: 'Entre deux étoiles de la Lyre se cache l\'anneau de la Lyre, M57 : la bulle de gaz soufflée par une étoile en fin de vie. Notre Soleil finira ainsi, dans cinq milliards d\'années.' },
      { t: 'Cygne', k: 'const', text: 'Le Cygne vole le long de la Voie lactée, ses ailes en croix : c\'est la Croix du Nord. Pour certains Grecs, c\'est Zeus déguisé en cygne. Sa queue, Deneb, est une supergéante si lumineuse qu\'on la voit à plus de 2 000 années-lumière.' },
      { t: 'Albireo', k: 'star', z: 2500, text: 'À la tête du Cygne, Albireo : dans une petite lunette, elle se dédouble en une étoile dorée et une étoile bleue, l\'un des plus beaux contrastes de couleurs du ciel.' },
      { t: 'Aigle', k: 'const', text: 'L\'Aigle est l\'oiseau de Zeus, qui enleva le jeune Ganymède pour en faire l\'échanson des dieux. Son étoile Altaïr, à 17 années-lumière, tourne sur elle-même en neuf heures à peine, au point d\'en être aplatie.' },
      { t: 'Altair', k: 'star', z: 60, text: 'En Chine et au Japon, Véga est la Tisserande et Altaïr le Bouvier, deux amoureux séparés par la rivière d\'argent, la Voie lactée. Une seule nuit par an, le septième jour du septième mois, des pies forment un pont pour qu\'ils se retrouvent : c\'est la fête de Qixi, ou Tanabata.' },
    ],
  },
];

const DSO_ID = (n) => n.split(' ')[0];

export class Tours {
  constructor(app) {
    this.app = app;
    this.tour = null;
    this.i = 0;
    this.playing = false;
    this.timer = null;
    this.el = null;
  }

  find(step) {
    const app = this.app, all = app.allTargets || [];
    if (step.k === 'dso') return all.find((x) => x.kind === 'dso' && DSO_ID(x.name) === step.t) || null;
    const t = all.find((x) => x.kind === step.k && x.name === step.t);
    if (t) return t;
    if (step.k === 'star' && app.stars && app.stars.names) {
      const e = app.stars.names.find((n) => n[1] === step.t);
      if (e) { const i = e[0]; return { name: e[1], kind: 'star', dir: () => app.sky.localToWorldDir(app.stars.dir(i)), fit: () => null, size: () => 0.004 }; }
    }
    return null;
  }

  ui() {
    if (this.el) return this.el;
    const el = document.createElement('div');
    el.id = 'tourBox';
    el.innerHTML = `<div class="tourHead"><b id="tourTitle"></b><span id="tourStep"></span><button id="tourX" title="Arrêter la balade">✕</button></div>
      <div id="tourText"></div>
      <div class="tourBtns"><button id="tourPrev">◀</button><button id="tourPlay">⏸</button><button id="tourNext">▶</button>
        <label><input type="checkbox" id="tourVoice"> 🔊 Lire</label></div>`;
    document.body.appendChild(el);
    for (const ev of ['pointerdown', 'touchstart', 'click', 'dblclick', 'wheel']) el.addEventListener(ev, (e) => e.stopPropagation());
    el.querySelector('#tourX').onclick = () => this.stop();
    el.querySelector('#tourPrev').onclick = () => this.go(this.i - 1);
    el.querySelector('#tourNext').onclick = () => this.next();
    el.querySelector('#tourPlay').onclick = () => this.setPlaying(!this.playing);
    const v = el.querySelector('#tourVoice');
    v.checked = state.tourVoice !== false;
    v.onchange = () => { setState({ tourVoice: v.checked }); if (!v.checked) this.hush(); else this.speak(this.tour.steps[this.i].text); };
    this.el = el;
    return el;
  }

  start(id) {
    const tour = TOURS.find((x) => x.id === id);
    if (!tour) return false;
    if (this.tour) this.stop(true);
    const app = this.app;
    this.tour = tour;
    // tracés, noms et dessins des constellations pendant la balade (rétablis à la fin)
    this.saved = { constLines: state.constLines, constNames: state.constNames, constArt: state.constArt, ground: state.ground };
    setState({ constLines: true, constNames: true, constArt: true });
    app.lockZoom0 = null;
    this.zoom0 = app.manualZoom;
    this.ui().style.display = 'block';
    this.el.querySelector('#tourTitle').textContent = `${tour.icon} ${tour.title}`;
    this.setPlaying(true, true);
    this.go(0);
    return true;
  }

  go(i) {
    const tour = this.tour;
    if (!tour) return;
    i = Math.max(0, Math.min(tour.steps.length - 1, i));
    this.i = i;
    const step = tour.steps[i];
    const app = this.app;
    const t = this.find(step);
    clearTimeout(this.timer);
    let note = '';
    if (t) {
      app.setTarget && app.setTarget(null);
      const z0 = app.lockZoom0;
      app.holdObject(t, !step.z);
      if (step.z) app.manualZoom = app.zoomTarget = app.zoomUnit() * step.z / 100;
      // zoom à retrouver en fin de balade : celui d'avant la première étape
      app.lockZoom0 = z0 ?? this.zoom0;
      const d = t.dir && t.dir();
      if (d && d.y < 0 && state.mode === 'earth') note = ' (sous l\'horizon en ce moment : le sol est retiré pour la voir)';
    }
    this.el.querySelector('#tourStep').textContent = ` · ${i + 1}/${tour.steps.length}`;
    this.el.querySelector('#tourText').textContent = step.text + note;
    this.el.querySelector('#tourPrev').disabled = i === 0;
    this.el.querySelector('#tourNext').textContent = i === tour.steps.length - 1 ? '✔' : '▶';
    this.speak(step.text);
    this.schedule();
  }

  next() {
    if (!this.tour) return;
    if (this.i >= this.tour.steps.length - 1) { this.stop(); return; }
    this.go(this.i + 1);
  }

  setPlaying(on, quiet) {
    this.playing = on;
    if (this.el) this.el.querySelector('#tourPlay').textContent = on ? '⏸' : '⏯';
    if (!quiet) { if (on) this.schedule(); else clearTimeout(this.timer); }
  }

  // étape suivante : à la fin de la lecture (+ 3 s), ou après un temps de lecture du texte
  schedule(afterSpeech) {
    clearTimeout(this.timer);
    if (!this.playing || !this.tour) return;
    if (this.speaking && !afterSpeech) return;
    const text = this.tour.steps[this.i].text;
    const ms = afterSpeech ? 3000 : (this.voiceOn() && window.speechSynthesis ? 9000 + text.length * 70 : 5000 + text.length * 55);
    this.timer = setTimeout(() => this.next(), ms);
  }

  voiceOn() { return state.tourVoice !== false; }

  speak(text) {
    this.hush();
    if (!this.voiceOn() || !window.speechSynthesis) return;
    try {
      const v = this.app.voice;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'fr-FR'; u.rate = 0.98;
      const fr = speechSynthesis.getVoices().find((x) => /^fr/i.test(x.lang));
      if (fr) u.voice = fr;
      this.speaking = true;
      // micro coupé pendant la lecture (pour ne pas s'entendre soi-même)
      if (v) { v.speaking = true; try { v.rec && v.rec.abort(); } catch (e) { /* ignore */ } }
      const tok = (this.tok = (this.tok || 0) + 1);
      u.onend = u.onerror = () => {
        if (tok !== this.tok) return;
        this.speaking = false;
        if (v) { v.speaking = false; setTimeout(() => v.restart && v.restart(), 200); }
        this.schedule(true);
      };
      speechSynthesis.speak(u);
    } catch (e) { this.speaking = false; }
  }

  hush() {
    this.tok = (this.tok || 0) + 1;
    if (this.speaking && window.speechSynthesis) speechSynthesis.cancel();
    if (this.speaking && this.app.voice) { this.app.voice.speaking = false; }
    this.speaking = false;
  }

  stop(silent) {
    if (!this.tour) return;
    clearTimeout(this.timer);
    this.hush();
    this.tour = null;
    if (this.el) this.el.style.display = 'none';
    if (this.saved) { setState(this.saved); this.saved = null; }
    this.app.releaseHold();
    if (!silent && this.app.showToast) this.app.showToast('Fin de la balade', 2000);
  }
}
