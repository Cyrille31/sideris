// Commandes vocales (API Web Speech, en français) + petit « interprète » local.
//
// La reconnaissance vocale transcrit bien les phrases, mais on ne dit pas toujours les choses
// de la même façon. L'interprète :
//  1. repère dans la phrase l'objet céleste (« la galaxie du Tourbillon »), l'élément d'affichage
//     (« les constellations »), les nombres et les unités de temps, et les remplace par des
//     jetons (OBJ, FEAT, NUM, UNIT) ;
//  2. compare la phrase obtenue à quelques centaines d'exemples d'ordres (similarité cosinus
//     sur des mots, paires de mots et trigrammes de lettres pondérés TF-IDF) ;
//  3. exécute l'intention la plus proche dont les éléments requis sont présents.
// Tout fonctionne dans le téléphone, sans service externe (hormis la transcription elle-même).
import { nightPlan, nightText } from '../ui/nightbox.js';
import { bestVoice, appVolume } from '../ui/narrator.js';
import { state, setState } from '../state.js';
import { MOON_OF } from '../sky/bodies.js';
import { CREW_NAMES } from '../moon/crewchat.js';
import { CITIES } from '../ui/lists.js';
import { LUNAR_WORDS } from '../sky/moonfeatures.js';

export const norm = (s) => s.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[''’`]/g, ' ').replace(/[^a-z0-9]+/g, ' ')
  .replace(/\b(de ?)?zoum/g, (m, d) => (d ? 'dezoom' : 'zoom')).replace(/\bzoo m\b/g, 'zoom') // « zoum » : souvent entendu pour « zoom »
  .replace(/\bmessier\s*(\d+)/g, 'm$1').replace(/\bm\s+(\d+)\b/g, 'm$1')
  .replace(/\s+/g, ' ').trim();

const THREE_clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const NUMW = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, quinze: 15, vingt: 20, trente: 30, cent: 100, mille: 1000 };
const UNITS = { minute: 60e3, minutes: 60e3, heure: 3600e3, heures: 3600e3, jour: 86400e3, jours: 86400e3, semaine: 7 * 86400e3, semaines: 7 * 86400e3,
  mois: 30.44 * 86400e3, an: 365.25 * 86400e3, ans: 365.25 * 86400e3, annee: 365.25 * 86400e3, annees: 365.25 * 86400e3, siecle: 36525 * 86400e3, siecles: 36525 * 86400e3 };
const FILLERS = /\b(s il te plait|s il vous plait|stp|svp|merci|est ce que tu peux|est ce que vous pouvez|pourrais tu|pourriez vous|peux tu|pouvez vous|tu peux|vous pouvez|veuillez|est ce que|sideris|astrolune|astro lune|ok|alors|euh|bon|dis moi|dites moi)\b/g;

// mots ignorés et mots génériques pour la recherche d'un objet mot à mot
const STOPW = new Set(['la', 'le', 'les', 'l', 'de', 'du', 'des', 'd', 'et', 'en', 'a', 'au', 'aux', 'sur', 'un', 'une',
  // mots de commande : jamais pris pour un nom d'objet (« cache le sol » ≠ Galaxie cachée, « coucher » ≠ Cocher)
  'cache', 'caches', 'masque', 'mode', 'menu', 'ecran', 'plein', 'coucher', 'lever', 'heure', 'heures', 'quoi', 'passe', 'mets', 'affiche', 'enleve', 'retire', 'montre', 'active', 'desactive', 'temps', 'casque', 'manuel', 'capteurs', 'capteur', 'est', 'c']);
const GENERICW = new Set(['nebuleuse', 'nebuleuses', 'galaxie', 'amas', 'etoile', 'constellation', 'systeme', 'nuage', 'stellaire', 'planetaire', 'satellite', 'globulaire', 'ouvert', 'region', 'zoom', 'cherche', 'montre', 'va', 'verrouille', 'bloque']);
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}

// éléments affichables : expression -> clé d'état (du plus précis au plus général)
const FEATURES = [
  [/photos? (en )?(haute definition|hd|haute resolution)/, 'hdPhotos', 'les photos haute définition, en zoomant'],
  [/etoiles? (faibles?|telescopiques?)/, 'deepStars', 'les étoiles faibles, en zoomant'],
  [/orbites? (des |d )?(etoiles?( doubles?)?|doubles?)/, 'starOrbits', 'les orbites des étoiles doubles'],
  [/noms? des etoiles|noms? d etoiles|etiquettes des etoiles/, 'starNames', "les noms d'étoiles"],
  [/noms? des constellations/, 'constNames', 'les noms des constellations'],
  [/dessins?( des constellations)?|illustrations?|figures?( des constellations)?|personnages/, 'constArt', 'les dessins des constellations'],
  [/lignes?( des constellations)?|traits?( des constellations)?|constellations/, 'constLines', 'les lignes des constellations'],
  [/grille (equatoriale|des poles|polaire)/, 'gridEq', 'la grille équatoriale'],
  [/grille (azimutale|du zenith|horizontale|alt azimutale)/, 'gridAz', 'la grille azimutale'],
  [/\bgrilles?\b|coordonnees/, 'gridEq', 'la grille équatoriale'],
  [/(plan de l )?ecliptique|zodiaque/, 'ecliptic', "l'écliptique"],
  [/voie lactee|notre galaxie/, 'milkyWay', 'la Voie lactée'],
  [/planetes/, 'planets', 'les planètes'],
  [/points? cardina|\bboussole\b/, 'cardinals', 'les points cardinaux'],
  [/\bsol\b|\bhorizon\b|\bpaysage\b/, 'ground', 'le sol'],
  [/atmosphere|ciel bleu/, 'atmosphere', "l'atmosphère"],
  [/noms? des satellites/, 'satNames', 'les noms des satellites'],
  [/aurores?( boreales?| polaires?)?/, 'aurora', 'les aurores boréales'],
  [/(vraies? )?images? (reelles? )?du soleil|vrai soleil|soleil reel/, 'realSun', 'les vraies images du Soleil'],
  [/starlink|star link/, 'starlink', 'les satellites Starlink'],
  [/satellites/, 'satellites', 'les satellites'],
  [/\bavions?\b|\btrafic aerien\b|\bvols?\b/, 'aircraft', 'les avions'],
  [/noms? des (galaxies|nebuleuses|objets)/, 'dsoNames', 'les noms des galaxies et nébuleuses'],
  [/galaxies|nebuleuses|\bamas\b|ciel profond/, 'dso', 'les galaxies et nébuleuses'],
  [/details|caracteristiques|informations|infos/, 'hoverDetails', 'les détails des objets'],
  [/noms? sous le pointeur|identification/, 'hoverId', 'les noms sous le pointeur'],
];

// intentions : exemples (avec jetons) ; besoin : 'obj' | 'feat' | null
const INTENTS = {
  target: { need: 'obj', ex: ['ou est obj', 'ou se trouve obj', 'indique moi obj', 'indique moi la direction de obj', 'indique la direction de obj', 'montre moi obj', 'montre obj',
    'cherche obj', 'trouve obj', 'trouve moi obj', 'je veux voir obj', 'je cherche obj', 'guide moi vers obj', 'dans quelle direction est obj', 'c est ou obj', 'obj',
    'regarde obj', 'vise obj', 'pointe obj', 'localise obj', 'emmene moi vers obj', 'ou puis je voir obj', 'ou je peux voir obj', 'direction obj', 'aller vers obj', 'va vers obj',
    'je voudrais voir obj', 'j aimerais voir obj', 'guide moi vers obj', 'emmene moi voir obj', 'tu peux me montrer obj', 'fais moi voir obj', 'ou est situe obj', 'ou est situee obj', 'montre moi ou est obj', 'quelle est la position de obj'] },
  zoomObj: { need: 'obj', ex: ['zoom sur obj', 'zoome sur obj', 'fais un zoom sur obj', 'grossis obj', 'agrandis obj', 'je veux voir obj de pres', 'montre obj de pres', 'montre moi obj en gros',
    'obj en gros plan', 'gros plan sur obj', 'rapproche obj', 'zoom obj', 'zoome obj', 'grossis moi obj', 'zoom sur obj et ses lunes', 'zoom sur obj et ses satellites', 'montre moi obj et ses lunes',
    'je veux voir les lunes de obj', 'montre les satellites de obj', 'je veux voir obj en detail', 'agrandis moi obj', 'je veux voir obj de tout pres', 'obj de pres', 'regarde obj de pres', 'zoom avant sur obj'] },
  zoomIn: { need: null, ex: ['zoom', 'zoome', 'zoom avant', 'grossis', 'agrandis', 'plus pres', 'rapproche', 'zoom plus', 'zoom fois num', 'grossissement num', 'zoom num', 'grossis encore', 'encore plus pres', 'zoom x num', 'zoom plus fort'] },
  zoomOut: { need: null, ex: ['dezoome', 'dezoom', 'zoom arriere', 'eloigne', 'moins de zoom', 'vue normale', 'plus de zoom', 'reviens a la vue normale', 'zoom moins', 'enleve le zoom', 'annule le zoom', 'retire le zoom', 'vision normale', 'zoom normal'] },
  cancel: { need: null, ex: ['annule', 'annule la cible', 'oublie', 'efface la cible', 'laisse tomber', 'plus de fleche', 'enleve la fleche', 'arrete de me guider', 'stop la cible', 'supprime la cible', 'cache la fleche'] },
  show: { need: 'feat', ex: ['affiche feat', 'montre feat', 'montre moi feat', 'active feat', 'mets feat', 'remets feat', 'je veux voir feat', 'allume feat', 'fais apparaitre feat', 'ajoute feat', 'avec feat', 'feat oui', 'affiche moi feat'] },
  hide: { need: 'feat', ex: ['cache feat', 'masque feat', 'enleve feat', 'retire feat', 'desactive feat', 'eteins feat', 'supprime feat', 'sans feat', 'je ne veux plus voir feat', 'je veux plus voir feat', 'pas de feat', 'fais disparaitre feat', 'efface feat', 'feat non', 'arrete feat', 'coupe feat'] },
  pause: { need: null, ex: ['pause', 'arrete le temps', 'bloque le temps', 'fige le ciel', 'stop le temps', 'arrete le mouvement', 'bloque le mouvement', 'arrete tout', 'mets en pause', 'fige le temps', 'stop', 'arrete', 'immobilise le ciel'] },
  play: { need: null, ex: ['reprends', 'relance le temps', 'continue', 'lecture', 'remets le temps en marche', 'debloque', 'relance', 'reprends le mouvement', 'fais tourner le ciel', 'play', 'repart'] },
  faster: { need: null, ex: ['accelere', 'accelere le temps', 'plus vite', 'va plus vite', 'accelere le mouvement', 'encore plus vite', 'fais tourner plus vite', 'temps plus rapide'] },
  slower: { need: null, ex: ['ralentis', 'moins vite', 'ralentis le temps', 'plus lentement', 'va moins vite', 'temps plus lent'] },
  speed: { need: null, ex: ['num unit par seconde', 'un unit par seconde', 'une unit par seconde', 'vitesse num unit par seconde', 'vitesse de num unit par seconde', 'mets le temps a num unit par seconde', 'avance de num unit par seconde', 'unit par seconde', 'fais defiler num unit par seconde', 'num unit a la seconde', 'vitesse un unit par seconde', 'temps a num unit par seconde'] },
  realtime: { need: null, ex: ['temps reel', 'vitesse normale', 'vitesse reelle', 'remets la vitesse normale'] },
  night: { need: null, ex: ['la nuit', 'montre moi la nuit', 'passe a la nuit', 'va a la nuit', 'ce soir', 'le ciel de ce soir', 'montre moi le ciel ce soir', 'quand il fera nuit', 'la nuit tombee', 'cette nuit', 'le soir', 'montre le soir', 'fais la nuit', 'prochaine nuit', 'nuit noire', 'la nuit lunaire', 'attends la nuit'] },
  sunset: { need: null, ex: ['coucher du soleil', 'le coucher de soleil', 'montre le coucher du soleil', 'va au coucher du soleil', 'crepuscule'] },
  sunrise: { need: null, ex: ['lever du soleil', 'le lever de soleil', 'montre le lever du soleil', 'va au lever du soleil', 'l aube', 'demain matin', 'aurore'] },
  now: { need: null, ex: ['maintenant', 'reviens a maintenant', 'heure actuelle', 'aujourd hui', 'remets l heure', 'retour au present', 'le ciel de maintenant', 'date actuelle', 'retour a l heure actuelle'] },
  timeFwd: { need: null, ex: ['avance de num unit', 'avance d une unit', 'avance d un unit', 'dans num unit', 'plus num unit', 'avance le temps de num unit', 'va num unit plus tard', 'num unit plus tard', 'avance de unit', 'avance le temps d une unit', 'demain', 'la nuit prochaine'] },
  timeBack: { need: null, ex: ['recule de num unit', 'recule d une unit', 'recule d un unit', 'reviens num unit en arriere', 'il y a num unit', 'moins num unit', 'retourne en arriere de num unit', 'num unit plus tot', 'recule le temps de num unit', 'hier', 'recule de unit', 'retour en arriere d une unit'] },
  pollution: { need: null, ex: ['pollution num', 'pollution lumineuse num', 'pollution lumineuse a num', 'mets la pollution a num', 'bortle num', 'plus de pollution', 'moins de pollution', 'ciel de ville', 'ciel pur', 'ciel de campagne', 'ciel noir', 'pollution', 'augmente la pollution', 'diminue la pollution', 'enleve la pollution'] },
  reliefUp: { need: null, ex: ['plus de relief', 'augmente le relief', 'relief', 'active le relief', 'mets du relief', 'relief maximum', 'trois dimensions', 'en 3d'] },
  starsFewer: { need: null, ex: ['moins d etoiles', 'pas trop d etoiles', 'limite les etoiles', 'reduis le nombre d etoiles', 'seulement les etoiles brillantes', 'juste les etoiles brillantes', 'enleve des etoiles', 'affiche seulement num etoiles', 'limite a num etoiles', 'num etoiles maximum', 'pas plus de num etoiles', 'au plus num etoiles', 'montre num etoiles', 'num etoiles a l ecran', 'maximum num etoiles'] },
  starsMore: { need: null, ex: ['plus d etoiles', 'toutes les etoiles', 'davantage d etoiles', 'remets toutes les etoiles', 'augmente le nombre d etoiles', 'pas de limite d etoiles'] },
  reliefDown: { need: null, ex: ['moins de relief', 'diminue le relief', 'enleve le relief', 'sans relief', 'pas de relief', 'coupe le relief'] },
  moreNames: { need: null, ex: ['plus de noms', 'plus de noms d etoiles', 'davantage de noms', 'tous les noms', 'plus d etoiles nommees'] },
  fewerNames: { need: null, ex: ['moins de noms', 'moins de noms d etoiles', 'que les etoiles brillantes', 'seulement les etoiles brillantes'] },
  moon: { need: null, ex: ['va sur la lune', 'allons sur la lune', 'emmene moi sur la lune', 'je veux aller sur la lune', 'decolle', 'aller sur la lune', 'direction la lune', 'on va sur la lune', 'part sur la lune', 'mode lune', 'deplace moi sur la lune'] },
  earth: { need: null, ex: ['retourne sur terre', 'rentre sur terre', 'ramene moi sur terre', 'retour sur la terre', 'reviens sur terre', 'retour sur terre', 'mode terre', 'rentrer a la maison', 'je veux rentrer sur terre'] },
  roverIn: { need: null, ex: ['monte dans la jeep', 'en voiture', 'je veux conduire', 'prends la jeep', 'monte dans le rover', 'conduis la jeep', 'je monte', 'monter dans la jeep', 'on prend la jeep', 'installe moi dans la jeep'] },
  roverOut: { need: null, ex: ['descends de la jeep', 'sors de la jeep', 'je descends', 'descendre', 'sortir de la jeep', 'quitte la jeep', 'descends du rover', 'je veux marcher'] },
  enterBase: { need: null, ex: ['entre dans la station', 'rentre dans la station', 'va dans la station', 'a l interieur', 'entre dans la base', 'va a l interieur', 'je veux entrer', 'visite la station', 'montre l interieur de la station', 'va dans le laboratoire', 'va dans la cuisine'] },
  station: { need: null, ex: ['retour a la station', 'retourne a la base', 'ramene moi a la station', 'rentre a la station', 'va a la station', 'retour a la base', 'retourne a la station'] },
  toRover: { need: null, ex: ['va a la jeep', 'rejoins la jeep', 'amene moi a la jeep', 'ou est la jeep', 'emmene moi a la jeep', 'va au rover'] },
  north: { need: null, ex: ['cale le nord', 'le nord est devant moi', 'recale le nord', 'recentre', 'le nord est ici', 'regle le nord', 'calibre la boussole', 'je regarde le nord'] },
  silence: { need: null, ex: ['tais toi', 'silence', 'ne parle plus', 'arrete de parler', 'coupe la voix', 'chut', 'arrete de repeter', 'ne repete pas', 'pas de voix', 'sans la voix'] },
  speak: { need: null, ex: ['parle', 'reponds moi a voix haute', 'active la voix', 'parle moi', 'remets la voix', 'reponses parlees'] },
  what: { need: null, ex: ['qu est ce que c est', 'c est quoi', 'qu est ce que je regarde', 'quel est cet objet', 'quelle est cette etoile', 'comment s appelle cette etoile', 'c est quelle etoile', 'qu est ce que je vois', 'quel est ce point', 'identifie', 'c est quelle planete', 'quel est son nom'] },
  help: { need: null, ex: ['aide', 'que puis je dire', 'quelles sont les commandes', 'qu est ce que je peux dire', 'aide moi', 'comment ca marche', 'que sais tu faire'] },
};

// formes canoniques : infinitifs, vouvoiement, synonymes -> une seule forme
const CANON = [
  [/\bqu est ce que c est\b/g, 'c est quoi'], [/\bqu est ce que\b/g, 'quoi'], [/\bqu est ce qu\b/g, 'quoi'],
  [/\b(montrer|montrez|montres|fais voir|faites voir|fait voir)\b/g, 'montre'], [/\b(afficher|affichez|affiches)\b/g, 'affiche'],
  [/\b(indiquer|indiquez|indiques)\b/g, 'indique'], [/\b(chercher|cherchez|recherche|rechercher)\b/g, 'cherche'],
  [/\b(trouver|trouvez|localiser|localisez)\b/g, 'trouve'], [/\b(zoomer|zoomez|zoomes)\b/g, 'zoome'], [/\b(grossir|grossissez)\b/g, 'grossis'],
  [/\b(agrandir|agrandissez)\b/g, 'agrandis'], [/\b(cacher|cachez)\b/g, 'cache'], [/\b(masquer|masquez)\b/g, 'masque'],
  [/\b(enlever|enlevez|oter|otez|ote)\b/g, 'enleve'], [/\b(retirer|retirez)\b/g, 'retire'], [/\b(activer|activez)\b/g, 'active'],
  [/\b(desactiver|desactivez)\b/g, 'desactive'], [/\b(accelerer|accelerez)\b/g, 'accelere'], [/\b(ralentir|ralentissez)\b/g, 'ralentis'],
  [/\b(arreter|arretez|stopper|stoppez)\b/g, 'arrete'], [/\b(reprendre|reprenez)\b/g, 'reprends'], [/\b(avancer|avancez)\b/g, 'avance'],
  [/\b(reculer|reculez)\b/g, 'recule'], [/\b(guider|guidez|diriger|dirige|dirigez)\b/g, 'guide'], [/\b(emmener|emmenez|amener|amenez|amene)\b/g, 'emmene'],
  [/\b(voudrais|aimerais|souhaite|souhaiterais|veut|voudrait|aimerait|desire)\b/g, 'veux'], [/\b(aller|allez)\b/g, 'va'],
  [/\b(monter|montez)\b/g, 'monte'], [/\b(descendre|descendez)\b/g, 'descends'], [/\b(mettre|mettez)\b/g, 'mets'],
  [/\b(regarder|regardez)\b/g, 'regarde'], [/\b(voyons|voir)\b/g, 'voir'], [/\b(ou se situe|ou se place)\b/g, 'ou se trouve'],
  [/\b(me|moi|nous|m)\b/g, ' '],
];
function canon(t) { for (const [re, r] of CANON) t = t.replace(re, r); return t.replace(/\s+/g, ' ').trim(); }

// --- vectorisation TF-IDF (mots, paires de mots, trigrammes de lettres) ---
function feats(t) {
  const f = new Map();
  const w = t.split(' ').filter(Boolean);
  const add = (k, v) => f.set(k, (f.get(k) || 0) + v);
  w.forEach((x, i) => { add('w:' + x, 1); if (i) add('b:' + w[i - 1] + '_' + x, 1.2); });
  const s = ' ' + t + ' ';
  for (let i = 0; i + 3 <= s.length; i++) add('c:' + s.slice(i, i + 3), 0.35);
  return f;
}
class Classifier {
  constructor() {
    this.docs = [];
    for (const [name, it] of Object.entries(INTENTS)) for (const e of it.ex) this.docs.push({ name, f: feats(canon(e)) });
    const df = new Map();
    for (const d of this.docs) for (const k of d.f.keys()) df.set(k, (df.get(k) || 0) + 1);
    const N = this.docs.length;
    this.idf = (k) => Math.log((N + 1) / ((df.get(k) || 0) + 1)) + 1;
    for (const d of this.docs) d.v = this.weigh(d.f);
  }
  weigh(f) {
    const v = new Map(); let n = 0;
    for (const [k, x] of f) { const y = x * this.idf(k); v.set(k, y); n += y * y; }
    n = Math.sqrt(n) || 1;
    for (const [k, y] of v) v.set(k, y / n);
    return v;
  }
  // renvoie les intentions triées par similarité
  rank(t) {
    const v = this.weigh(feats(canon(t)));
    const best = new Map();
    for (const d of this.docs) {
      let s = 0;
      for (const [k, y] of v) { const z = d.v.get(k); if (z) s += y * z; }
      if (!best.has(d.name) || s > best.get(d.name)) best.set(d.name, s);
    }
    return [...best.entries()].sort((a, b) => b[1] - a[1]);
  }
}

// « Sideris » en tête de phrase (et ses transcriptions approchées : « Sidéris », « si Deris », « c'est d'iris »…) :
// renvoie la suite de la phrase (chaîne vide si « Sideris » seul), ou null s'il n'y est pas
// (« Astrolune », nom porté par la version 1.40, est compris aussi)
const WAKE = /^\s*(?:(?:ok|okay|dis|hey|he|eh|alors)[\s,]+)?(?:s[iy]d[eé]?ri[sx]{1,2}e?|s[iy]d[eé]?rice|s[iy]d[eé]?ri|si d[eé]ri[sx]e?|s[iy]d? [eé]ri[sx]e?|[cs]id[eé]ri[sx]e?|c(?:'| )?est d(?:'| )?iris|c(?:'| )?est des? ris|si d(?:'| )?iris|s[iy]d iris|syd[eé]ris|(?:l'|d')?[cg]?[ao]u?s?tr[oa]u?s?[\s-]*(?:l(?:'| )?une?s?|loune?s?)|as trop (?:de )?lunes?|astres? (?:de |aux? |et )?(?:la )?lunes?|astrale? ?une)\b[\s,.!?:;-]*/;
function stripWake(raw) {
  // même longueur que l'original (accents retirés lettre par lettre) pour couper la phrase d'origine au bon endroit
  const low = Array.from(String(raw)).map((ch) => ch.normalize('NFD')[0].toLowerCase()).join('');
  const m = low.match(WAKE);
  if (!m) return null;
  return Array.from(String(raw)).slice(Array.from(m[0]).length).join('').trim();
}

// « commence par Sideris » / « ne commence plus par Sideris » : compris avec ou sans le mot d'activation devant
// (true : mot obligatoire, false : plus de mot, null : autre phrase)
export function wakeOrder(raw) {
  const n = norm(raw), m = n.match(/^(.*?)\b(?:commenc\w*|debut\w*)\b(.*?)\bpar (?:le mot |dire )?(?:s[iy]d|si d|[cs]id|c est d|ce mot|ton nom|l? ?[cg]?[ao]u?s?tr[oa]|as trop|astre)/);
  if (!m || n.split(' ').length > 14) return null;
  return !/\b(ne|n|plus|pas|jamais|sans|arret\w*|inutile|cesse\w*)\b/.test(m[1] + ' ' + m[2]);
}

// ordres acceptés pendant que le téléphone parle : courts, prononcés seuls
const ECHO_OK = /^(stop|stoppe|stopper|arrete|arretez|arreter|arrete tout|arrete ca|arrete (la|cette) balade|arrete de parler|fin|fin de (la )?balade|termine|c est fini|ca suffit|quitte la balade|pause|mets en pause|mets pause|reprends|reprend|continue|suivant|suivante|etape suivante|passe|precedent|precedente|etape precedente|reviens|silence|tais toi|chut|coupe le son|mute|moins fort|plus fort|baisse le son|monte le son|baisse le volume|monte le volume)$/;

export class Voice {
  constructor(app, { onText }) {
    this.app = app;
    this.onText = onText;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.supported = !!SR;
    this.clf = new Classifier();
    this.listening = false;
    this.enabled = false;
    if (!SR) return;
    const r = new SR();
    r.lang = 'fr-FR';
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 3;
    r.onresult = (e) => {
      this.lastEv = performance.now();
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        // Le téléphone parle (conteur, réponse) : le micro l'entend aussi (pas d'annulation d'écho possible entre
        // la synthèse vocale et la reconnaissance d'Android). Pendant ce temps et juste après, on n'affiche rien de
        // ce qui est entendu et on ne garde qu'un ordre court prononcé seul (« stop », « étape suivante »…),
        // et jamais un morceau du texte en cours de lecture.
        const echo = this.talkBusy() || performance.now() - (this.talkEnd || 0) < 1500;
        // Mot d'activation : seules les phrases qui commencent par « Sideris » sont des ordres
        // (« Sideris, mets la date au 12 août 2026 »). « Sideris » seul : la phrase suivante (dans les 8 s) est prise.
        const wake = state.wakeWord !== false;
        const armed = performance.now() < (this.armedUntil || 0);
        if (!res.isFinal) {
          const w = wake ? stripWake(res[0].transcript) : null;
          if (!echo && (!wake || armed || (w !== null && w))) this.onText('🎤 ' + (w || res[0].transcript) + '…', 1500, true);
          continue;
        }
        let alts = Array.from(res).map((a) => a.transcript);
        if (wake) {
          const ws = alts.map(stripWake);
          const k = ws.findIndex((w) => w !== null);
          if (k >= 0) {
            const rest = ws.filter((w) => w).map((w) => w.trim());
            if (!rest.length) { this.armedUntil = performance.now() + 8000; this.onText('🎤 Oui ?', 3000); continue; }
            this.armedUntil = 0;
            // (le mot d'activation suffit à distinguer un ordre de la voix du conteur)
            this.handle(rest);
            continue;
          }
          if (!armed && (echo || !alts.some((a) => wakeOrder(a) !== null))) continue;
          this.armedUntil = 0;
        }
        if (echo) {
          const said = this.saidText();
          const cmd = alts.map((a) => norm(a).replace(/^(ok|okay|sideris|astrolune|astro lune|dis|alors|euh)\s+/, '').trim()).find((n0) => ECHO_OK.test(n0) && !(n0.includes(' ') && said.includes(n0)));
          if (!cmd) continue;
          this.handle([cmd]);
          continue;
        }
        this.handle(alts);
      }
    };
    r.onstart = () => { this.listening = true; this.lastEv = performance.now(); };
    r.onaudiostart = r.onsoundstart = r.onspeechstart = () => { this.lastEv = performance.now(); };
    r.onend = () => {
      this.listening = false;
      if (!this.enabled || this.speaking) return;
      // relance automatique, avec un délai si les sessions s'enchaînent trop vite
      const now = performance.now();
      this.fast = now - (this.lastStart || 0) < 3000 ? (this.fast || 0) + 1 : 0;
      setTimeout(() => this.restart(), this.fast > 3 ? 4000 : 250);
    };
    r.onerror = (e) => {
      // écran éteint / page cachée : le navigateur coupe le micro, on relancera au retour (pas une vraie interdiction)
      if ((e.error === 'not-allowed' || e.error === 'service-not-allowed') && (document.hidden || performance.now() - (this.shownT || 0) < 3000)) return;
      // Android : pendant que le téléphone parle (conteur, réponse), le micro peut être refusé un instant.
      // Ce n'est pas une vraie interdiction : on ne coupe jamais la voix, on réessaiera (voir la veille ci-dessous).
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        const busy = this.talkBusy() || performance.now() - (this.talkEnd || 0) < 5000;
        if (!busy && !this.deniedShown) { this.deniedShown = true; this.onText('🎤 Micro indisponible : nouvel essai automatique', 3000); }
        this.backoff = performance.now() + (busy ? 1500 : 8000);
      }
    };
    this.rec = r;
    // retour sur la page (écran rallumé, onglet revenu) : on relance l'écoute si la case est cochée
    const back = () => {
      if (document.hidden) return;
      this.shownT = performance.now();
      if (state.voice && this.supported) { this.enabled = true; this.listening = false; setTimeout(() => this.restart(), 400); }
    };
    document.addEventListener('visibilitychange', back);
    // veille : si l'écoute s'est arrêtée sans être relancée (micro pris par la synthèse vocale, session
    // bloquée…), on la relance ; une session « en écoute » restée muette trop longtemps est réinitialisée
    setInterval(() => {
      if (!state.voice || !this.supported || document.hidden) return;
      this.enabled = true;
      const now = performance.now(), busy = this.talkBusy();
      if (busy) this.talkEnd = now;
      const trN = this.app.tours && this.app.tours.narrator;
      if (this.speaking && !this.holdMic && !(window.speechSynthesis && speechSynthesis.speaking) && !(trN && trN.speaking)) this.speaking = false;
      if (now < (this.backoff || 0)) return;
      if (this.listening && now - (this.lastEv || now) > 30000) { this.listening = false; try { this.rec.abort(); } catch (e) { /* ignore */ } return; }
      if (!this.listening) this.restart();
    }, 2000);
    window.addEventListener('pageshow', back);
    window.addEventListener('focus', back);
  }

  // texte que le téléphone est en train de lire (normalisé), pour reconnaître l'écho
  saidText() { const tr = this.app.tours, nar = tr && tr.narrator; return ' ' + norm(((nar && nar.speaking && nar.text) || '') + ' ' + (this.sayText || '')) + ' '; }
  // le téléphone parle-t-il (conteur d'une balade, réponse) ?
  talkBusy() { const tr = this.app.tours; const b = !!((tr && tr.narrator && tr.narrator.speaking) || this.speaking || (window.speechSynthesis && speechSynthesis.speaking)); if (b) this.talkEnd = performance.now(); return b; }
  // Android : la reconnaissance vocale et la synthèse vocale passent par les mêmes services Google ; si le
  // micro écoute (ou redémarre) au moment où le téléphone doit parler, la voix échoue (« synthesis-failed »).
  // pauseMic arrête complètement le micro, attend qu'il soit vraiment coupé, puis appelle cb.
  pauseMic(cb) {
    this.holdMic = true; this.speaking = true;
    const was = this.listening;
    try { this.rec && this.rec.abort(); } catch (e) { /* ignore */ }
    if (!was) { setTimeout(cb, 250); return; }
    let done = false;
    const go = () => { if (done) return; done = true; cb(); };
    const t = setInterval(() => { if (!this.listening) { clearInterval(t); setTimeout(go, 200); } }, 50);
    setTimeout(() => { clearInterval(t); go(); }, 900);
  }
  resumeMic() { this.holdMic = false; this.speaking = false; setTimeout(() => this.restart(), 300); }

  restart() {
    if (!this.enabled || this.listening || this.speaking || this.holdMic) return;
    // (pas pendant la lecture d'une balade : sur Android, relancer le micro couperait la voix du conteur)
    const tr = this.app.tours; if (tr && tr.narrator && tr.narrator.speaking) return;
    try { this.lastStart = performance.now(); this.lastEv = this.lastStart; this.rec.start(); } catch (e) { /* déjà démarrée */ }
  }
  start() { if (!this.supported) return false; this.enabled = true; this.restart(); return true; }
  stop() { this.enabled = false; try { this.rec && this.rec.abort(); } catch (e) { /* ignore */ } }

  say(text) {
    this.onText(text, 3500);
    if (!state.voiceReply || !window.speechSynthesis) return;
    try {
      this.sayText = text;
      const u = new SpeechSynthesisUtterance(text.replace(/[🎤🔭✔️]/g, ''));
      u.lang = 'fr-FR'; u.rate = 1.05; u.volume = appVolume();
      const bv = bestVoice(); if (bv) { u.voice = bv; u.lang = bv.lang; }
      // on coupe l'écoute pendant la réponse pour ne pas s'entendre soi-même
      u.onend = u.onerror = () => this.resumeMic();
      speechSynthesis.cancel();
      this.pauseMic(() => speechSynthesis.speak(u));
    } catch (e) { this.speaking = false; }
  }

  // ---------- index des objets ----------
  index() {
    if (this._index && this._indexFull) return this._index;
    this._indexFull = !!(this.app.photos && this.app.photos.tiles);
    const app = this.app, out = [];
    const add = (t, keys, pr = 1) => { for (const k of keys) { const n = norm(k); if (n.length >= 2) out.push({ t, k: n, pr }); } };
    // tous les satellites chargés (« Spot 5 », « Starlink 1234 »…) ; priorité basse
    if (app.sats && app.sats.ready) for (const s of app.sats.list) if (!s.label && !s.extra) add(app.satTarget(s), [s.name, `satellite ${s.name}`], 0);
    for (const t of app.searchList('planets')) {
      const extra = { Soleil: ['le soleil'], Lune: ['la lune'], Terre: ['la terre'], 'Station spatiale ISS': ['station spatiale', 'i s s', 'station spatiale internationale', 'station internationale', 'la station'] }[t.label || t.name] || [];
      add(t, [t.name, t.label || t.name, ...extra]);
    }
    const ALIAS = { Polaris: ['etoile polaire', 'polaire', 'la polaire'], Vega: ['vega'], Sirius: ['sirius'], Betelgeuse: ['betelgeuse'], Arcturus: ['arcturus'] };
    const STAR2 = { 'Rigil Kentaurus': ['alpha centauri', 'alpha du centaure', 'alpha centaure'], '61 du Cygne': ['61 cygni', 'soixante et un du cygne', '61 cygne'], '70 d’Ophiuchus': ['70 ophiuchi', 'soixante dix ophiuchus', '70 ophiuchus'] };
    for (const t of app.searchList('stars')) add(t, [t.name, 'etoile ' + t.name, ...(ALIAS[t.name] || []), ...(t.alias ? [...t.alias.split(', '), ...(STAR2[t.name] || [])] : [])]);
    const venus = app.searchList('planets').find((x) => x.key === 'Venus');
    if (venus) add(venus, ['etoile du berger']);
    // noms usuels supplémentaires
    const DSO_ALIAS = { M57: ['nebuleuse de la lyre', 'nebuleuse annulaire', 'nebuleuse annulaire de la lyre', 'nebuleuse de l anneau', 'anneau de la lyre'],
      M27: ['nebuleuse dumbbell'], M97: ['nebuleuse du hibou'], M1: ['crabe'], M42: ['nebuleuse d orion', 'grande nebuleuse d orion'] };
    for (const t of app.searchList('dso')) {
      let [id, ...rest] = t.name.split(' ');
      // objet connu seulement par sa photo (« Nébuleuse de la Calebasse ») : pas d'identifiant de catalogue en tête
      if (!/\d/.test(id) && !/^(m|ngc|ic|sh2?|b|cr|mel|abell|ugc|pgc|lbn|ldn|vdb|ced|rcw|gum|lbn)$/i.test(id)) { rest = [id, ...rest]; id = ''; }
      // « Sh2-129 — Nébuleuse du Calmar volant (Sh2-129) » : sans le tiret ni la parenthèse
      let nm = rest.join(' ').replace(/^[—–-]\s*/, '').replace(/\s*\([^)]*\)\s*$/, '');
      if (DSO_ALIAS[id]) add(t, DSO_ALIAS[id]);
      if (t.alias) { add(t, t.alias.split(', ')); }
      if (/^\d/.test(nm)) nm = nm.replace(/^\d+\s*/, ''); // « IC 434 … » : le numéro fait partie de l'identifiant
      if (/^\d/.test(rest[0] || '')) add(t, [`${id} ${rest[0]}`]);
      add(t, [t.name, id, nm, id && nm ? `${id} ${nm}` : ''].filter(Boolean));
      // forme courte (« Tourbillon », « Orion »…) : priorité plus faible que les constellations/étoiles
      const short = nm.replace(/^(galaxie|nebuleuse|nébuleuse|amas|nuage stellaire) (du |de la |de l'|des |d'|de )?/i, '');
      if (short && short !== nm) {
        add(t, [short], 0);
        // « nébuleuse tête de cheval » (sans l'article) et formes sans articles
        const kind = nm.split(' ')[0];
        const noArt = (x) => x.replace(/\b(du|de la|de l'|des|d'|de|la|le|les|l')\s*/gi, '').replace(/\s+/g, ' ').trim();
        add(t, [`${kind} ${short}`, noArt(nm), noArt(short)], 0);
      }
    }
    const cons = app.cons.data;
    for (const t of app.searchList('const')) {
      const c = cons.find((x) => x.fr === t.name);
      const n0 = t.name;
      add(t, [n0, c ? c.la : '', ...['', 'de ', 'du ', 'des ', 'd ', 'de la ', 'de l '].map((a) => `constellation ${a}${n0}`)], 2);
    }
    // les noms les plus longs d'abord
    out.sort((a, b) => b.k.length - a.k.length || b.pr - a.pr);
    for (const e of out) e.toks = e.k.split(' ').filter((w) => w && !STOPW.has(w));
    this._index = out;
    return out;
  }

  // ---------- objets ----------
  findTarget(p) {
    const P = ' ' + p + ' ';
    for (const e of this.index()) if (P.includes(' ' + e.k + ' ')) return { ...e, span: e.k };
    // Sinon, mot à mot, dans l'ordre : chaque mot du nom est cherché dans la phrase (à une faute de
    // reconnaissance près pour les mots longs). Les mots génériques (« nébuleuse », « galaxie »…) comptent
    // peu : « nébuleuse du calmar » ne doit pas donner la nébuleuse du Collier.
    const words = p.split(' ');
    const pw = words.map((w, i) => [w, i]).filter(([w]) => w && !STOPW.has(w));
    if (!pw.length) return null;
    const memo = new Map();
    const hits = (tok) => {
      let r = memo.get(tok);
      if (r) return r;
      r = [];
      for (const [w, i] of pw) {
        if (w === tok) r.push(i);
        else if (tok.length >= 5 && w.length >= 5 && Math.abs(w.length - tok.length) <= 2 && 1 - lev(w, tok) / Math.max(w.length, tok.length) >= 0.8) r.push(i);
      }
      memo.set(tok, r);
      return r;
    };
    const wt = (tok) => (GENERICW.has(tok) ? 0.3 : /^\d+$/.test(tok) ? 0.7 : 1);
    let best = null, bs = null;
    for (const e of this.index()) {
      const toks = e.toks;
      if (!toks || !toks.length) continue;
      let last = -1, mw = 0, mn = 0, tw = 0, i0 = -1, i1 = -1;
      for (const tok of toks) {
        const w = wt(tok); tw += w;
        const h = hits(tok).find((i) => i > last);
        if (h === undefined) continue;
        last = h; mw += w; if (w >= 0.7) mn += w;
        if (i0 < 0) i0 = h; i1 = h;
      }
      if (mn < 1 || mw / tw < 0.5) continue;
      const sc = [mw, mw / tw, e.pr];
      if (!bs || sc[0] > bs[0] + 1e-9 || (Math.abs(sc[0] - bs[0]) < 1e-9 && (sc[1] > bs[1] + 1e-9 || (Math.abs(sc[1] - bs[1]) < 1e-9 && sc[2] > bs[2])))) {
        bs = sc; best = { ...e, span: words.slice(i0, i1 + 1).join(' ') };
      }
    }
    return best;
  }

  // ---------- analyse d'une phrase ----------
  parse(raw) {
    let p = norm(raw).replace(/\bqu est ce (que|qu)\b/g, 'quoi').replace(FILLERS, ' ').replace(/\s+/g, ' ').trim();
    p = p.replace(/\b(\d{1,2})\s*h\s*(\d{2})\b/g, '$1 heures $2').replace(/\b(\d+)\s*h\b/g, '$1 heures').replace(/\b(\d+)\s*(min|mn)\b/g, '$1 minutes').replace(/\b(\d+)\s*j\b/g, '$1 jours')
      .replace(/\bpar (s|sec)\b/g, 'par seconde').replace(/\/\s*s\b/g, ' par seconde');
    const slots = { raw, p };
    // nombres
    const m = p.match(/\b(\d+(?:[.,]\d+)?)\b/);
    if (m) slots.num = parseFloat(m[1].replace(',', '.'));
    else for (const [w, v] of Object.entries(NUMW)) if (new RegExp(`\\b${w}\\b`).test(p) && !/\b(un|une) (peu|fois)\b/.test(p)) { slots.num = v; break; }
    // unité de temps
    const u = p.match(/\b(minutes?|heures?|jours?|semaines?|mois|ans|an|annees?|siecles?)\b/);
    if (u) slots.unit = u[1];
    // élément affichable et objet céleste (le plus long l'emporte en cas de chevauchement)
    const fm = FEATURES.find(([re]) => re.test(p));
    const ft = this.findTarget(p);
    let t = p;
    if (fm) { const span = p.match(fm[0])[0]; slots.feat = { key: fm[1], label: fm[2], span }; }
    if (ft) slots.obj = ft;
    if (slots.feat && slots.obj) {
      if (slots.feat.span.length >= slots.obj.span.length || /\b(les|des)\b/.test(p.split(slots.feat.span)[0].slice(-5))) delete slots.obj; else delete slots.feat;
    }
    // « va sur la Lune » / « retourne sur Terre » : un voyage, pas un objet à viser
    if (slots.obj && /\b(va|vas|aller|allons|emmene|emmener|part|pars|partir|decolle|rentre|rentrer|retourne|retourner|reviens|revenir|ramene|retour|direction|deplace)\b.*\bsur (la )?(lune|terre)\b/.test(p)) delete slots.obj;
    if (slots.obj) t = t.replace(slots.obj.span, ' obj ');
    if (slots.feat) t = t.replace(slots.feat.span, ' feat ');
    t = t.replace(/\b(minutes?|heures?|jours?|semaines?|mois|ans|an|annees?|siecles?)\b/g, ' unit ');
    t = t.replace(/\b\d+(?:[.,]\d+)?\b/g, ' num ');
    t = t.replace(/\b(deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|quinze|vingt|trente|cent|mille)\b/g, ' num ');
    slots.template = t.replace(/\s+/g, ' ').trim();
    return slots;
  }

  // ---------- ordres « directs » (lieu, heure précise, transparence, zoom en %) : reconnus par motifs ----------
  direct(raw) {
    const app = this.app;
    const n = norm(String(raw).replace(/%/g, ' pourcent ')).replace(/\bpour cent\b/g, 'pourcent').replace(FILLERS, ' ')
      .replace(/\b(\d{1,2})\s*h\s*(\d{2})\b/g, '$1 h $2').replace(/\b(\d{1,2})h\b/g, '$1 h').replace(/\s+/g, ' ').trim();
    const num = (s) => { const m = s.match(/\b(\d+)(?: (?:virgule|point) (\d+))?\b/); if (m) return parseFloat(m[1] + (m[2] ? '.' + m[2] : ''));
      for (const [w, v] of Object.entries(NUMW)) if (new RegExp(`\\b${w}\\b`).test(s)) return v; return null; };
    // relief à l'horizon (« relief » tout court désigne le relief stéréo des étoiles)
    if (/\brelief\b/.test(n) && !/\b(transparence|opacite)\b/.test(n)) {
      const sol = /\b(sol|horizon|montagnes?|collines?|terrain|paysage|terrestre|terre)\b/.test(n) && !/\b(etoiles?|stereo|3d|profondeur)\b/.test(n);
      const off = /\b(des activ\w*|desactiv\w*|arret\w*|stop\w*|supprim\w*|ferme\w*|enleve\w*|cache\w*|masque\w*|retire\w*|coupe\w*|sans|pas de|moins de|diminue\w*|eteins)\b/.test(n) || (sol && /\bplus de\b/.test(n));
      const on = /\b(activ\w*|affiche\w*|montre\w*|remets?|mets|ajoute\w*|avec|allume\w*|plus de|augmente\w*)\b/.test(n) || n === 'relief' || /^relief (des )?etoiles$/.test(n);
      if (off || on) {
        setState(sol ? { hills: !off } : { relief: off ? 0 : 1 }); app.applyState && app.applyState();
        this.say(`Relief ${sol ? 'à l\'horizon' : 'des étoiles'} ${off ? (sol ? 'masqué' : 'désactivé') : (sol ? 'affiché' : 'activé')}.`); return true;
      }
    }
    // ---- commandes de base (avant toute recherche d'objet) ----
    // son : volume des voix de l'application (le volume du téléphone, lui, se règle avec ses boutons)
    if (/\b(son|volume|sons)\b|\bplus fort\b|\bmoins fort\b|\bmute\b/.test(n) && n.split(' ').length <= 7) {
      const pct = () => `${Math.round((state.volume ?? 1) * 100)} %`;
      const nb = num(n);
      if (/\b(coup\w*|enleve\w*|arret\w*|desactiv\w*|sans|mute|eteins|supprim\w*)\b/.test(n)) {
        setState({ muted: true }); if (app.tours && app.tours.narrator) app.tours.narrator.stop(); if (window.speechSynthesis) speechSynthesis.cancel();
        this.onText('🔇 Son coupé', 2500); return true;
      }
      if (/\b(mont\w*|augment\w*|plus fort|monter|hausse|plus de son|plus de volume|fort)\b/.test(n) && !/\bmoins\b/.test(n)) {
        const v = Math.min(1, (state.muted ? 0 : (state.volume ?? 1)) + 0.25);
        setState({ muted: false, volume: v }); this.say(v >= 1 ? 'Volume au maximum. Pour plus fort, utilisez les boutons du téléphone.' : `Volume ${pct()}.`); return true;
      }
      if (/\b(baiss\w*|diminu\w*|moins fort|reduis|reduire|moins de son|moins de volume|doucement|bas)\b/.test(n)) {
        const v = Math.max(0.1, (state.volume ?? 1) - 0.25);
        setState({ muted: false, volume: v }); this.say(`Volume ${pct()}.`); return true;
      }
      if (nb != null && /\b(volume|son)\b/.test(n)) { const v = Math.max(0, Math.min(1, nb > 1 ? nb / 100 : nb)); setState({ muted: v === 0, volume: v || state.volume }); this.say(`Volume ${pct()}.`); return true; }
      if (/\b(met\w*|remet\w*|activ\w*|allum\w*|rallum\w*|rend\w*|avec|remettre|retabli\w*)\b/.test(n) || /^(le )?son$/.test(n)) {
        setState({ muted: false, voiceReply: true }); this.say(`Son remis : volume ${pct()}.`); return true;
      }
    }
    const fmtHM = (d) => `${String(d.getHours()).padStart(2, '0')} h ${String(d.getMinutes()).padStart(2, '0')}`;
    // casque VR
    // « quelle est la constellation pointée ? », « dans quelle constellation suis-je ? »
    const askW = /\b(quel|quelle|quels|quelles|lequel|laquelle|c est quoi|comment s appelle|nom|dans quoi|dis moi|identifie)\b/;
    if (/\bconstellations?\b/.test(n) && askW.test(n) && !/\b(zoom\w*|cherch\w*|trouv\w*|verrouill\w*|bloqu\w*|affich\w*|cache\w*|masqu\w*)\b/.test(n)) {
      const c = app.pointedConstellation();
      this.say(`${c.below ? 'Sous l\'horizon, ' : ''}${c.below ? 'vous' : 'Vous'} visez ${c.fr === c.la ? c.fr : `${c.fr} (${c.la})`}.`); return true;
    }
    // « quel est le cratère pointé ? » (sur la Lune vue depuis la Terre)
    if (/\b(crateres?|formation|mers?|monts?|montagne|vallee|rainure|lac|golfe)\b/.test(n) && askW.test(n) && !/\b(zoom\w*|cherch\w*|trouv\w*|verrouill\w*|bloqu\w*)\b/.test(n)) {
      const r = app.pointedLunarFeature();
      if (r.err) { this.say(r.err); return true; }
      const nm0 = r.t.name, sz = r.f.size ? ` (${Math.round(r.f.size).toLocaleString('fr-FR')} km)` : '';
      this.say(r.inside ? `Vous visez ${nm0}${sz}.` : `Près de ${nm0}${sz}, à ${Math.max(1, Math.round(r.km)).toLocaleString('fr-FR')} km de son bord.`); return true;
    }
    // quitter l'application
    if (/\b(quitt\w*|ferm\w*|sors|sortir|eteins|arrete)\b/.test(n) && /\b(application|appli|sideris|astrolune|astro lune|logiciel|programme|planetarium)\b/.test(n) && n.split(' ').length <= 6) {
      this.say('Au revoir !'); setTimeout(() => app.quitApp && app.quitApp(), 900); return true;
    }
    const VRW = /\b(mode casque|casque( vr)?|vr|realite virtuelle|mode stereo|stereo|lunettes)\b/;
    if (VRW.test(n) && !/\bthor\b|\b(zoom\w*|cherch\w*|trouv\w*|ou est)\b/.test(n) && n.split(' ').length <= 6) {
      if (/\b(quitt\w*|sors|sort|sortir|enleve\w*|desactiv\w*|arret\w*|coupe\w*|sans|fin)\b/.test(n)) {
        if (!state.stereo) { this.say('Le mode casque n\'est pas actif.'); return true; }
        if (app.xr && app.xr.active) app.xr.stop();
        setState({ stereo: false }); this.say('Mode casque quitté.'); return true;
      }
      if (state.stereo) { this.say('Le mode casque est déjà actif.'); return true; }
      setState({ stereo: true });
      try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* l'image sera tournée */ }
      this.say('Mode casque : placez le téléphone dans le casque.'); return true;
    }
    if (/\b(mode (2d|ecran|normal|telephone)|ecran normal|affichage normal)\b/.test(n) && state.stereo) {
      if (app.xr && app.xr.active) app.xr.stop();
      setState({ stereo: false }); this.say('Mode casque quitté.'); return true;
    }
    // plein écran (le navigateur ne l'accorde qu'après un toucher : il est demandé au prochain)
    // mot d'activation obligatoire ou non
    const wo = wakeOrder(raw);
    if (wo !== null) {
      setState({ wakeWord: wo });
      this.say(wo ? 'D\'accord. Commencez chaque commande par Sideris.' : 'D\'accord. Plus besoin de commencer par Sideris.'); return true;
    }
    // globe 3D : la Lune tourne sous le doigt
    if (/\bglobe\b/.test(n) || /^(fais |faire )?(tourner?|tourne) la lune$/.test(n)) {
      if (/\b(quitt\w*|sors|sort|sortir|enleve\w*|desactiv\w*|arret\w*|stop\w*|ferme\w*|sans|fin)\b/.test(n)) { this.say(app.globe.quit() ? 'Je quitte le globe.' : 'Le globe 3D n\'est pas ouvert.'); return true; }
      this.say(app.globe.start() ? 'Globe 3D : faites glisser la Lune pour la tourner.' : state.stereo ? 'Le globe 3D ne marche pas dans le casque.' : 'Le globe 3D est disponible depuis la Terre, hors balade.'); return true;
    }
    // mode rouge (vision de nuit)
    if (/\b(mode|ecran|affichage|vision|lumiere|filtre) (en |de )?(rouge|nuit|nocturne)\b|\btout en rouge\b/.test(n)) {
      const off = /\b(quitt\w*|sors|sort|sortir|enleve\w*|desactiv\w*|des activ\w*|arret\w*|coupe\w*|stop\w*|sans|fin|supprime\w*|retire\w*)\b/.test(n);
      setState({ redMode: !off }); this.say(off ? 'Mode rouge désactivé.' : 'Mode rouge.'); return true;
    }
    // planètes de la nuit : fenêtre (écran) et réponse parlée
    if (/\bplanetes?\b.*\b(cette nuit|ce soir|de la nuit|visibles?)\b|\b(planning|programme|calendrier) (de la nuit|de cette nuit|de ce soir|du soir)\b/.test(n) && !/\bbalade\b/.test(n)) {
      if (/\b(ferm\w*|cach\w*|enleve\w*|masque\w*|retire\w*|desactiv\w*|arret\w*)\b/.test(n)) { setState({ nightPlan: false }); this.say('Fenêtre des planètes fermée.'); return true; }
      if (state.mode === 'moon') { this.say('Le planning de la nuit est calculé depuis la Terre.'); return true; }
      if (!state.stereo) setState({ nightPlan: true });
      try { this.say(nightText(nightPlan(app.simTime, state.lat, state.lon))); } catch (e) { this.say('Calcul impossible à cette date.'); }
      return true;
    }
    if (/\bplein ecran\b/.test(n)) {
      if (/\b(quitt\w*|sors|sort|sortir|enleve\w*|desactiv\w*|arret\w*|coupe\w*|sans|fin|pas)\b/.test(n)) {
        setState({ fullscreen2d: false }); if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        this.say('Plein écran quitté.'); return true;
      }
      setState({ fullscreen2d: true });
      document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => this.say('Plein écran.')).catch(() => this.say('Plein écran : touchez l\'écran pour l\'activer.'));
      return true;
    }
    // menu
    if (/^(ouvr\w*|affiche\w*|montr\w*|ferm\w*|cach\w*|enleve\w*)? ?(le )?menu( principal| general)?$/.test(n)) {
      const close = /^(ferm|cach|enleve)/.test(n);
      if (state.stereo) { if (close) app.closeMenu && app.closeMenu(); else app.menuOpen = true; }
      else if (app.toolbar) { if (close) app.toolbar.close && app.toolbar.close(); else if (app.toolbar.open !== 'mode') app.toolbar.toggleMenu(); }
      this.say(close ? 'Menu fermé.' : 'Menu ouvert.'); return true;
    }
    // heure, date, lieu
    if (/\b(quelle heure|il est quelle heure|l heure qu il est|donne moi l heure)\b/.test(n)) { const d = new Date(app.simTime); this.say(`Il est ${fmtHM(d)}, le ${d.toLocaleDateString('fr-FR')}.`); return true; }
    if (/^(quelle date|quel jour( sommes nous| on est| est on)?|on est quel jour|la date)$/.test(n)) { const d = new Date(app.simTime); this.say(`Nous sommes le ${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.`); return true; }
    if (/^(ou suis je|ou je suis|ou sommes nous|ou est ce que je suis|quel (est le )?lieu|c est ou ici|on est ou)$/.test(n)) {
      this.say(state.mode === 'moon' ? `Vous êtes sur la Lune : ${app.siteName()}.` : `Vous êtes à ${state.placeName || 'cet endroit'} (${state.lat.toFixed(2)}°, ${state.lon.toFixed(2)}°).`); return true;
    }
    // « c'est quoi », « qu'est-ce que c'est » : l'objet sous le pointeur
    if (/^(c est quoi|qu est ce que c est|qu est ce que c est que ca|c est quoi ca|quoi|quel est cet (objet|astre)|qu est ce|identifie|identifie (ca|le)|c est qui)$/.test(n)) { this.run('what', this.parse(raw)); return true; }
    // lever / coucher du Soleil, nuit, dits seuls
    if (/^(le |au |va au |passe au )?(coucher|couche)( du soleil)?$/.test(n)) { this.say(app.goTime('set')); return true; }
    if (/^(le |au |va au |passe au )?(lever|leve)( du soleil)?$/.test(n)) { this.say(app.goTime('rise')); return true; }
    // le nord seul
    if (app.tours && /\b(texte|fenetre)\b/.test(n) && /\b(cache|masque|enleve|ferme|supprime|retire|affiche|montre|remets?|ouvre)\b/.test(n)) {
      const on = /\b(affiche|montre|remets?|ouvre)\b/.test(n); app.tours.showText(on); this.say(on ? 'Texte des balades affiché.' : 'Texte des balades masqué.'); return true;
    }
    if (/\bnord (est |soit )?(au|a sa place au) nord\b|\b(remets?|mets?) (moi )?(bien )?(le )?nord( a sa place)?$/.test(n)) { app.head.trueNorth(); this.say('Le nord est au nord.'); return true; }
    if (/^(le )?nord$|^ou est le nord$/.test(n)) { app.head.alignYawTo(0); this.say('Le nord est maintenant devant vous.'); return true; }
    // ISS affichée ou masquée
    {
      const m = n.match(/^(affiche\w*|montr\w*|activ\w*|mets|met|remets|cach\w*|masqu\w*|enleve\w*|retir\w*|desactiv\w*|supprim\w*)( moi)? (l |la )?(iss|station spatiale( internationale)?)$/);
      if (m) { const on = /^(affich|montr|activ|met|remet)/.test(m[1]); setState({ iss: on }); this.say(on ? 'J\'affiche la station spatiale.' : 'Je masque la station spatiale.'); return true; }
    }
    // élément pointé / bloqué
    const objW = /\b(element|objet|astre|etoile|planete|galaxie|nebuleuse|truc|ca|cela|ceci|cet|cette)\b/;
    const nm = (t) => (t.label || t.name).replace('\n', ' ');
    // objet nommé dans la phrase ; « système Saturne », « Saturne avec ses satellites » : la planète et ses lunes
    const objOf = (rest) => {
      // formation lunaire : « cratère Cyrillus », « mer de la Tranquillité », « mont Pico »
      const mf = app.moonFeat;
      if (mf && mf.ready && LUNAR_WORDS.test(rest)) { const f = mf.find(rest); if (f) return mf.target(f); }
      const sys = /\b(systeme|satellites|lunes)\b/.test(rest);
      const r2 = rest.replace(/\b(le |du |au )?systeme( de| d)?\b|\b(avec|et) (ses|les) (satellites|lunes)\b|\b(ses|les) (satellites|lunes)\b/g, ' ')
        .replace(/^(sur|vers|a|de|du|des|la|le|les|l)\b/g, ' ').replace(/\s+/g, ' ').trim();
      const f = r2 ? this.findTarget(r2) : null;
      if (!f) { const g = mf && mf.ready && r2 ? mf.find(r2, true) : null; return g ? mf.target(g) : null; }
      let t = f.t;
      if (sys && t.kind === 'body' && t.key && Object.values(MOON_OF).includes(t.key)) t = app.bodyTarget(t.key, true);
      return t;
    };
    // satellite absent des listes chargées : on demande son orbite à CelesTrak par son nom
    const satLookup = (rest, act) => {
      let q = rest.replace(/^(sur|vers|a|au|de|du|le|la|l)\b ?/g, '').replace(/\b(le |du |au )?satellite\b/g, ' ');
      for (const [w, v] of Object.entries(NUMW)) q = q.replace(new RegExp(`\\b${w}\\b`, 'g'), String(v));
      q = q.replace(/\s+/g, ' ').trim();
      if (!q || state.mode !== 'earth') return false;
      this.say(`Je cherche le satellite « ${q.toUpperCase()} »…`);
      app.fetchSat(q).then((t) => { if (t) act(t); else this.say(`Je ne trouve pas « ${q} », ni parmi les objets du ciel, ni parmi les satellites.`); })
        .catch(() => this.say('Catalogue des satellites injoignable.'));
      return true;
    };
    const zoomSat = (t) => this.say(app.holdObject(t, true) ? `Zoom sur ${nm(t)}.` : `${nm(t)} n'est pas visible en ce moment (sous l'horizon).`);
    // ma pièce (module construit aux dimensions de la pièce réelle)
    if (/\b(ma|mon) (piece|chambre|salon|bureau|module)\b/.test(n)) {
      if (/\b(mesur\w*|relev\w*|scann?\w*)\b/.test(n)) { this.say('Le relevé doit être lancé d\'un toucher : menu ☰ ▸ Lune ▸ « Mesurer ma pièce ».'); return true; }
      if (/\b(sor[st]\w*|quitt\w*)\b/.test(n)) { if (state.mode === 'moon' && app.moon) { app.moon.exitMyRoom(); this.say('Retour dans la station.'); } return true; }
      if (/\b(entr\w*|va|vas|aller|allons|emmene|recal\w*|cal\w*)\b/.test(n)) {
        const r = app.enterMyRoom();
        if (r === 'earth') this.say('Votre pièce est un module de la station lunaire : allez d\'abord sur la Lune.');
        return true;
      }
    }
    if (/\b(je suis au point de depart|point de depart)\b/.test(n) && state.mode === 'moon') { app.enterMyRoom(); return true; }
    // temps réel (vitesse normale), y compris les transcriptions approchées (« tant réel », « temps réels »…)
    if (/^(en |le |au |mets? (le )?|remets? (le )?|passe (en |au )?|retour (en |au )?|reviens (en |au )?)?(temps|tant|tan|tps) reel(le)?s?( s il te plait)?$/.test(n)
      || /\b(vitesse (normale|reelle)|temps normal|vitesse du temps normale)\b/.test(n)) {
      setState({ timeSpeed: 1, paused: false }); app.timeAnim = null; this.say('Temps réel : le temps passe à vitesse normale.'); return true;
    }
    // mode capteurs / mode manuel (2D)
    const SENS = /\bcapteurs?\b|\bgyro(scope)?\b|\bsuis (le|mon) (telephone|portable)\b|\bmode (mouvement|orientation)\b/;
    const OFF = /\b(desactiv\w*|coupe\w*|sans|arret\w*|eteins|quitt\w*|sors|sort|enleve\w*)\b/;
    if (!state.stereo && (/\b(mode|passe|passer|active|utilise|avec|mets|met)\b/.test(n) && SENS.test(n) || /^(les )?(capteurs?|gyroscope)$/.test(n) || /\bsuis (le|mon) (telephone|portable)\b/.test(n)) && !OFF.test(n)) {
      app.releaseHold(true); app.prevSensors = undefined;
      setState({ sensors2d: true }); this.say('Mode capteurs : la vue suit le téléphone.'); return true;
    }
    if (!state.stereo && (/\bmanuel(le)?\b|\bmode (doigts?|tactile)\b|\bau doigt\b|\ba la main\b/.test(n) || OFF.test(n) && SENS.test(n))) {
      app.prevSensors = undefined;
      setState({ sensors2d: false }); this.say('Mode manuel : faites glisser le ciel avec le doigt.'); return true;
    }
    // balades sidérales : « balade des constellations », « balade des ourses », « étape suivante », « arrête la balade »
    // balade en cours : « stop », « arrête », « fin », « ça suffit »… arrêtent la balade
    if (app.tours && app.tours.tour && /^(stop|stoppe|arrete|arretez|arrete tout|arrete ca|fin|termine|c est fini|ca suffit|quitte|sors|annule)$/.test(n)) { app.tours.stop(); this.say('Fin de la balade.'); return true; }
    if (/\b(balade|ballade|promenade|visite guidee)s?\b/.test(n) || (app.tours && app.tours.tour && /\b(etape|suivant|suivante|precedent|precedente|pause|reprends|continue)\b/.test(n))) {
      const tr = app.tours;
      if (tr) {
        if (tr.tour && /\b(arret\w*|stop\w*|fin|finis|termine\w*|quitte\w*|sors|annule\w*)\b/.test(n)) { tr.stop(); this.say('Fin de la balade.'); return true; }
        if (tr.tour && /\b(suivant|suivante|apres)\b/.test(n)) { tr.next(); return true; }
        if (tr.tour && /\b(precedent|precedente|avant|retour)\b/.test(n)) { tr.go(tr.i - 1); return true; }
        if (tr.tour && /\bpause\b/.test(n)) { tr.pause(); this.say('Balade en pause.'); return true; }
        if (tr.tour && /\b(reprends|continue|reprendre)\b/.test(n)) { tr.resume(); return true; }
        const sea = /\bhiver\b/.test(n) ? 'hiver' : /\bprintemps\b/.test(n) ? 'printemps' : /\bautomne\b/.test(n) ? 'automne' : /\bete\b/.test(n) && !/triangle/.test(n) ? 'etenu'
          : /oeil nu|saison|decouverte|decouvrir/.test(n) ? ['hiver', 'printemps', 'etenu', 'automne'][Math.floor(((new Date(app.simTime).getMonth() + 1) % 12) / 3)] : null;
        const pick = /\bapollo\b(?! (8|huit))/.test(n) ? 'sitesapollo' : /\b(lune|lunaires?|crateres?)\b/.test(n) ? 'merveilleslune' : /bestiaire|formes?|etrange|insolite/.test(n) ? 'bestiaire' : /nebuleuses?\b/.test(n) ? 'nebuleuses' : /\b(vie|naissance|mort) (des|d une|de l) ?etoiles?/.test(n) ? 'vie' : /(belles?|photos?).*galaxies|balade des galaxies/.test(n) ? 'galaxies' : /inter ?galacti|galaxies|(amas|groupe) local/.test(n) ? 'amaslocal' : sea ? sea : /trou noir|sagittarius|centre (de )?(la |notre )?galaxie/.test(n) ? 'trounoir' : /doubles?\b|binaire/.test(n) ? 'doubles' : /systeme solaire|voyage|neptune|interstellaire/.test(n) ? 'voyage' : /eclipse|saragosse/.test(n) ? 'eclipse' : /apol+o|fusee|vaisseau|lune/.test(n) ? 'apollo8' : /planete/.test(n) ? 'planetes' : /zodiaque|signes/.test(n) ? 'zodiaque' : /chin/.test(n) ? 'chine' : /viking|nordique|scandinav|odin|thor/.test(n) ? 'vikings'
          : /amerindien|indien|navajo|pieds? noirs?/.test(n) ? 'ameriques' : /egypt/.test(n) ? 'egypte' : /inuit|esquimau|arctique/.test(n) ? 'inuit' : /azteque|mexi/.test(n) ? 'azteques'
          : /aborigene|australi|boorong/.test(n) ? 'boorong'
          : /ourse|polaire/.test(n) ? 'ourses' : /orion|chasseur|hiver/.test(n) ? 'orion' : /ete|triangle|lyre|cygne|aigle|tisserande/.test(n) ? 'ete' : /andromede|persee|cassiopee|monstre|automne|constellation/.test(n) ? 'andromede' : null;
        if (pick) { tr.start(pick); return true; }
        if (!tr.tour) { this.say('Balades : les sites Apollo, les merveilles de la Lune, la vie des étoiles, les plus belles galaxies, le bestiaire du ciel, les nébuleuses, le ciel à l\'œil nu en hiver, au printemps, en été et en automne, Andromède et Persée, les deux Ourses, Orion, le triangle d\'été, l\'éclipse de 2026, Apollo 8, la sortie du système solaire, les étoiles doubles, le trou noir central, le voyage intergalactique, les planètes, le zodiaque, et les ciels chinois, viking, amérindien, égyptien, inuit, aztèque et aborigène.'); app.toolbar && app.toolbar.toggle('tours'); return true; }
      }
    }
    // fin de recherche (« fin cherche », « arrête de rechercher »…)
    if (/\b(arret\w*|stop\w*|fin|finis|termine\w*|annule\w*|abandonne\w*)\b.*\b(recherch\w*|cherch\w*)\b/.test(n) || /\b(plus|pas) (de recherche|chercher)\b/.test(n)) {
      this.say(app.stopSearch() ? 'Recherche arrêtée.' : 'Aucune recherche en cours.'); return true;
    }
    // déverrouillage (« déverrouille », « arrête le verrouillage », « libère »… et ce que la reconnaissance en fait parfois)
    if (/\b(debloqu\w*|deverrouill\w*|des? (bloqu|verrouill)\w*|liber\w*|lache\w*|relache\w*|unlock)\b/.test(n) || /\b(arret\w*|stop\w*|fin|annule\w*|enleve\w*|supprime\w*)\b.*\b(blocage|verrouillage)\b/.test(n)) {
      this.say(app.releaseHold() ? 'Déverrouillé.' : "Aucun objet n'est verrouillé."); return true;
    }
    // photos de l'ESO du même endroit
    if (/\b(autre|suivante?|prochaine|change (de )?)\b.*\b(photo|image)\b|\b(photo|image) (suivante|d apres)\b/.test(n) || /\b(photo|image) (precedente|d avant)\b|\bprecedente (photo|image)\b/.test(n)) {
      const p = app.photoStep(/preced|avant/.test(n) ? -1 : 1); this.say(p ? p.title : 'Pas d\'autre photo de l\'ESO à cet endroit.'); return true;
    }
    const zoomW = /^(zoom\w*|grossi\w*|agrandi\w*)\b/;
    // zoom sur l'objet verrouillé / pointé : verrouillage, puis zoom jusqu'à ce qu'il occupe l'écran
    if (zoomW.test(n) && /\b(bloque|verrouille)\b/.test(n)) {
      const o = app.heldObject();
      if (!o) { this.say("Aucun objet n'est verrouillé."); return true; }
      app.holdObject(o, true); this.say(`Zoom sur ${nm(o)}.`); return true;
    }
    if (zoomW.test(n) && (/\b(pointe|vise|regarde|au centre|devant)\b/.test(n) || /^\w+ (sur )?(ca|cela|ceci)$/.test(n))) {
      const o = app.pointedObject();
      if (!o) { this.say('Je ne vois aucun objet connu sous le pointeur.'); return true; }
      app.holdObject(o, true); this.say(`Zoom sur ${nm(o)}.`); return true;
    }
    // verrouille l'objet pointé / verrouille Saturne
    const lockW = /^(bloqu\w*|verrouill\w*|fixe|accroche|garde)\b/;
    if (lockW.test(n) || /\b(bloqu\w*|verrouill\w*)\b/.test(n)) {
      if (/\b(pointe|vise|regarde|au centre|devant)\b/.test(n) || /^\w+ (l |le |la |cet |cette |ce )?(element|objet|astre|truc|ca|cela|ceci)$/.test(n)) {
        const o = app.pointedObject();
        if (!o) { this.say('Je ne vois aucun objet connu sous le pointeur.'); return true; }
        app.holdObject(o); this.say(`${nm(o)} verrouillé.`); return true;
      }
      const rest = n.replace(/\b(bloqu\w*|verrouill\w*|fixe|accroche|garde)\b/g, ' ').replace(/\s+/g, ' ').trim();
      const t = rest ? objOf(rest) : null;
      if (t) { this.say(app.holdObject(t, t.kind === 'crater') ? `${nm(t)} verrouillé.` : t.kind === 'crater' ? app.craterWhy(t) : `${nm(t)} n'est pas visible en ce moment (sous l'horizon).`); return true; }
      if (rest && satLookup(rest, (u) => this.say(app.holdObject(u) ? `${nm(u)} verrouillé.` : `${nm(u)} n'est pas visible en ce moment (sous l'horizon).`))) return true;
    }
    // zoom sur Mars : verrouillage puis zoom
    // (où que soit le mot dans la phrase : « fais un zoom sur… », « peux-tu zoomer sur… »)
    let zm = n.match(/\b(?:zoom\w*|grossi\w*|agrandi\w*)(?: (?:sur|vers|a|au|de|du))? (.+)$/);
    if (zm && !/^(\d|(un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|vingt|cent|mille)\b)/.test(zm[1]) && !/\b(pourcent|fois)\b/.test(zm[1]) && !/^(avant|arriere|plus|moins|normal|initial|de base|x)\b/.test(zm[1]) && !FEATURES.some(([re]) => re.test(zm[1]))) {
      const t = objOf(zm[1]);
      if (!t && /^(sur|vers)\b/.test(n.slice(zm.index).replace(/^\S+ /, ''))) {
        if (satLookup(zm[1], zoomSat)) return true;
        this.say(`Je ne trouve pas « ${zm[1].replace(/^(sur|vers) /, '')} ».`); return true;
      }
      if (t) {
        if (!app.holdObject(t, true)) { this.say(t.kind === 'crater' ? app.craterWhy(t) : `${nm(t)} n'est pas visible en ce moment (sous l'horizon).`); return true; }
        const d = t.dir();
        this.say(`Zoom sur ${nm(t)}.${d && state.mode === 'earth' && app.groundHides() && d.y < 0 ? " Attention : sous l'horizon." : ''}`); return true;
      }
    }
    // cherche la Lune : flèche avec les capteurs ; sans capteurs, on y va et on le verrouille
    zm = n.match(/\b(?:cherche\w*|recherche\w*|trouve\w*|ou est|ou se trouve|ou sont|localise\w*|montre(?: moi)?|indique(?: moi)?)(?: moi)? (.+)$/);
    if (zm && !FEATURES.some(([re]) => re.test(zm[1])) && !/\b(jeep|rover|station|base)\b/.test(zm[1])) {
      const t = objOf(zm[1]);
      if (!t && /^(cherche|recherche|trouve)/.test(n.slice(zm.index))) {
        if (satLookup(zm[1], (u) => { const r = app.search(u); this.say(!u.dir() ? `${nm(u)} n'est pas visible en ce moment (sous l'horizon).` : r === 'arrow' ? `${nm(u)} : suivez la flèche.` : `${nm(u)} verrouillé au centre.`); })) return true;
        this.say(`Je ne trouve pas « ${zm[1]} ».`); return true;
      }
      if (t) {
        app.closeMenu && app.closeMenu();
        // formation lunaire : on zoome directement dessus
        if (t.kind === 'crater') { this.say(app.holdObject(t, true) ? `Zoom sur ${nm(t)}.` : app.craterWhy(t)); return true; }
        const r = app.search(t);
        const d = t.dir();
        const below = d && state.mode === 'earth' && app.groundHides() && d.y < 0 ? " Attention : sous l'horizon." : '';
        this.say(r === 'arrow' ? `${nm(t)} : suivez la flèche.${below}` : `${nm(t)} verrouillé au centre.${below}`); return true;
      }
    }
    // « zoom » / « dézoome » seuls : pas fixe (réglable)
    if (/^(zoom|zoome|zoomer|zoom avant|zoome plus|plus de zoom|grossis|agrandis|rapproche)$/.test(n)) { const z = app.stepZoom(1); this.say(`Zoom ${Math.round((z / app.zoomUnit()) * 100).toLocaleString('fr-FR')} %.`); return true; }
    if (/^(dezoom\w*|de zoom\w*|zoom arriere|moins de zoom|eloigne)$/.test(n)) { const z = app.stepZoom(-1); this.say(`Zoom ${Math.round((z / app.zoomUnit()) * 100).toLocaleString('fr-FR')} %.`); return true; }
    // zoom en pourcentage (100 % = taille réelle) ou « zoom fois 10 »
    if (/\b(zoom|zoome|zoomer|grossissement|grossis)\b/.test(n) && !/\b(sur|de)\b/.test(n.replace(/\b(zoom|zoome|zoomer) (de|a)\b/, '')) && num(n) !== null) {
      const v = num(n), one = app.zoomUnit();
      const pct = /\bpourcent/.test(n) || !/\b(fois|x)\b/.test(n);
      const z = THREE_clamp(pct ? (v / 100) * one : v * one, 0.35, app.maxZoom());
      app.setZoomAt(z);
      this.say(`Zoom ${Math.round((z / one) * 100).toLocaleString('fr-FR')} %.`); return true;
    }
    // transparence / opacité du sol (et du relief)
    let m = n.match(/\b(transparence|opacite)\b/);
    if (m && /\b(sol|relief|terre|horizon|paysage)\b/.test(n) && num(n) !== null) {
      const v = Math.min(100, Math.max(0, num(n))) / 100;
      setState({ groundAlpha: Math.round((m[1] === 'opacite' ? v : 1 - v) * 100) / 100, ...(state.ground || state.hills !== false ? {} : { ground: true }) });
      app.applyLive && app.applyLive();
      this.say(`Sol transparent à ${Math.round((1 - state.groundAlpha) * 100)} %.`); return true;
    }
    // date : « mets la date au 12 août 2026 », « va au 1er janvier », « date du 14 juillet 1789 », « 12/08/2026 »
    {
      const MO = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
      const dayW = '(\\d{1,2}|1er|premier|' + Object.keys(NUMW).join('|') + ')';
      let dm = n.match(new RegExp(`\\b${dayW} (${MO.join('|')})(?: (?:de l an |an )?(-?\\d{1,5}))?(?: (avant|apres) (?:jesus christ|j c|notre ere))?\\b`));
      let day, mon, yr, bc = false;
      if (dm) { day = /^\d/.test(dm[1]) ? parseInt(dm[1], 10) : /^(1er|premier)$/.test(dm[1]) ? 1 : NUMW[dm[1]]; mon = MO.indexOf(dm[2]); yr = dm[3] ? parseInt(dm[3], 10) : null; bc = dm[4] === 'avant'; }
      else if ((dm = n.match(/\b(\d{1,2}) (\d{1,2}) (-?\d{3,5})\b/)) && /\bdate\b|^(mets|va|passe|regle)\b/.test(n)) { day = +dm[1]; mon = +dm[2] - 1; yr = +dm[3]; }
      else if ((dm = n.match(new RegExp(`\\b(?:date|mois)\\b.*\\b(${MO.join('|')})(?: (-?\\d{1,5}))?\\b`)))) { day = 1; mon = MO.indexOf(dm[1]); yr = dm[2] ? +dm[2] : null; }
      if (dm && mon >= 0 && mon < 12 && day >= 1 && day <= 31 && !/\b(zoom\w*|cherch\w*|verrouill\w*|bloqu\w*|curseur)\b/.test(n) && (dm[0].split(' ').length >= 2)) {
        const d = new Date(app.simTime);
        if (yr !== null && yr !== undefined && Number.isFinite(yr)) d.setFullYear(bc ? 1 - yr : yr);
        d.setMonth(mon, day);
        // heure dans la même phrase (« le 12 août à 22 h »)
        const hm = n.match(/\b(\d{1,2}) (?:h|heures?)(?: (\d{1,2}))?\b/);
        if (hm && +hm[1] < 24) d.setHours(+hm[1], hm[2] ? +hm[2] : 0, 0, 0);
        app.timeAnim = null; app.simTime = d.getTime(); app.closeMenu && app.closeMenu();
        const y = d.getFullYear();
        this.say(`Date : ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${y <= 0 ? `${y} (${1 - y} av. J.-C.)` : y}, ${String(d.getHours()).padStart(2, '0')} h ${String(d.getMinutes()).padStart(2, '0')}.`); return true;
      }
    }
    // heure précise : « va à 2 heures du matin », « mets 22 h 30 », « à minuit »
    // (« avance de 2 heures » est relatif ; « avance à 21 h », « avance jusqu'à 21 h » ne le sont pas)
    const notRel = !(/\b(dans|plus tard|plus tot|il y a|par seconde|pendant|de plus|de moins)\b/.test(n) || /\b(avance|recule)\w*( de| d)\b/.test(n));
    m = n.match(/\b(\d{1,2}|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze) (?:h|heures?)(?: (\d{1,2}))?\b/);
    const special = n.match(/\b(minuit|midi)\b/);
    if (notRel && (m || special) && /\b(va|vas|aller|mets|met|passe|regle|reglez|montre|a|vers|heure|avance\w*|recule\w*|jusqu|toi)\b/.test(n)) {
      let h = special ? (special[1] === 'midi' ? 12 : 0) : (/^\d/.test(m[1]) ? +m[1] : NUMW[m[1]]), mi = m && m[2] ? +m[2] : 0;
      if (/\bet demie\b/.test(n)) mi = 30; else if (/\bet quart\b/.test(n)) mi = 15; else if (/\bmoins le quart\b/.test(n)) { h -= 1; mi = 45; }
      if (/\b(du soir|de l apres midi|apres midi)\b/.test(n) && h < 12) h += 12;
      if (h <= 24 && mi < 60) {
        const d = new Date(app.simTime), cur = d.getHours();
        d.setHours(h % 24, mi, 0, 0);
        // heure de la nuit à venir (« 2 heures du matin » le soir = le lendemain)
        if ((h < 12 && cur >= 12 && (/\bmatin\b/.test(n) || h < 7 || special)) && !/\bhier\b/.test(n)) d.setDate(d.getDate() + 1);
        if (/\bdemain\b/.test(n)) d.setDate(d.getDate() + 1); else if (/\bhier\b/.test(n)) d.setDate(d.getDate() - 1);
        // « avance à 21 h » : toujours vers l'avant ; « recule à 20 h » : vers l'arrière
        if (/\bavance\w*\b/.test(n) && d.getTime() <= app.simTime) d.setDate(d.getDate() + 1);
        if (/\brecule\w*\b/.test(n) && d.getTime() >= app.simTime) d.setDate(d.getDate() - 1);
        app.timeAnim = null; app.simTime = d.getTime(); app.closeMenu && app.closeMenu();
        this.say(`Il est ${String(d.getHours()).padStart(2, '0')} h ${String(d.getMinutes()).padStart(2, '0')}, le ${d.toLocaleDateString('fr-FR')}.`); return true;
      }
    }
    // lieu : « place-toi où je suis », « va à Toulouse », « change de lieu pour Lyon »
    if (/\b(ou je suis|ma position|position actuelle|ou je me trouve|ma localisation)\b/.test(n) && !/\b(lune|planete|etoile)\b/.test(n)) {
      if (!navigator.geolocation) { this.say('Géolocalisation indisponible.'); return true; }
      this.say('Je cherche votre position…');
      navigator.geolocation.getCurrentPosition((pos) => { app.setPlace(pos.coords.latitude, pos.coords.longitude, 'Ma position'); this.say('Vous êtes à votre position actuelle.'); },
        () => this.say('Position refusée ou indisponible.'), { enableHighAccuracy: false, timeout: 15000 });
      return true;
    }
    const pm = n.match(/\b(?:change(?:r|z)? de lieu (?:pour|a|en)|change(?:r|z)? de ville (?:pour|a)|lieu|ville|deplace (?:toi |vous |moi |nous )?(?:a|en|vers)|place (?:toi|vous|moi) (?:a|en)|transporte (?:moi |nous )?(?:a|en)|teleporte (?:moi |nous )?(?:a|en)|emmene (?:moi |nous )?(?:a|en)|va a|vas a|aller a|allons a|on va a|observe depuis)\s+(.+)$/);
    if (pm) {
      const explicit = /\b(lieu|ville|deplace|place|transporte|teleporte|observe depuis)\b/.test(n);
      const name = pm[1].replace(/^(la ville de|la ville d|la commune de|le village de|l |la |le )/, '').trim();
      const bad = /\b(lune|terre|station|base|jeep|rover|nuit|soir|matin|coucher|lever|aube|maintenant|heures?|minuit|midi|jour|demain|hier|interieur|cuisine|laboratoire|direction)\b|\d/.test(name);
      const city = CITIES.find(([c]) => norm(c) === name);
      if (city) { app.setPlace(city[1], city[2], city[0]); this.say(`Lieu : ${city[0]}.`); return true; }
      if (name && !bad && (explicit || !this.findTarget(name)) && (explicit || /[A-ZÀ-Ý]/.test(String(raw).replace(/^\s*\S/, '')))) {
        this.say(`Je cherche ${name}…`);
        fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=fr&q=${encodeURIComponent(name)}`)
          .then((r) => r.json()).then((j) => {
            if (!j || !j[0]) return this.say(`Je n'ai pas trouvé le lieu « ${name} ».`);
            const nm = j[0].display_name.split(',')[0];
            app.setPlace(+j[0].lat, +j[0].lon, nm); this.say(`Lieu : ${nm}.`);
          }).catch(() => this.say('Recherche du lieu impossible (réseau).'));
        return true;
      }
    }
    return false;
  }

  // bref « Non compris » ; l'aide n'est proposée que si la même demande est répétée
  notUnderstood(txt) {
    const w = (x) => new Set(norm(x || '').split(' ').filter((y) => y.length > 1)), a = w(txt), b = this._bad ? w(this._bad.txt) : new Set();
    let c = 0; for (const x of a) if (b.has(x)) c++;
    const again = this._bad && performance.now() - this._bad.t < 60000 && c >= 0.6 * Math.max(a.size, b.size, 1);
    this._bad = { txt, t: performance.now() };
    this.onText(again ? 'Non compris. Dites « Sideris, aide » pour des exemples.' : 'Non compris', again ? 4000 : 1200);
  }

  handle(alts) {
    // nom de l'application en tête, même s'il n'est pas obligatoire : retiré (sinon « Astrolune » ferait chercher la Lune)
    alts = alts.map((a) => { const w = stripWake(a); return w === null ? a : w; }).filter((a) => a);
    if (!alts.length) { this.armedUntil = performance.now() + 8000; this.onText('🎤 Oui ?', 3000); return; }
    if (state.mode !== 'moon' || !/\b(dis|demande|he|eh|hey|bonjour|salut)\b/.test(norm(alts[0] || ''))) for (const a of alts.slice(0, 1)) if (this.direct(a)) return;
    let best = null;
    for (const a of alts) {
      const sl = this.parse(a);
      if (!sl.p) continue;
      const ranked = this.clf.rank(sl.template).map(([name, score]) => {
        const need = INTENTS[name].need;
        if ((need === 'obj' && !sl.obj) || (need === 'feat' && !sl.feat)) return [name, -1];
        // l'élément trouvé dans la phrase oriente vers les ordres qui l'utilisent
        return [name, score + ((need === 'obj' && sl.obj) || (need === 'feat' && sl.feat) ? 0.22 : 0)];
      }).sort((a, b) => b[1] - a[1]);
      let [name, score] = ranked[0];
      // « plus de noms d'étoiles » = davantage de noms
      if (sl.feat && sl.feat.key === 'starNames' && /\b(plus|davantage|tous)\b/.test(sl.p) && !/\b(cache|masque|enleve|retire|sans|desactive|ne)\b/.test(sl.p)) { name = 'moreNames'; score = 1; }
      if (sl.feat && sl.feat.key === 'starNames' && /\bmoins\b/.test(sl.p)) { name = 'fewerNames'; score = 1; }
      if (!best || score > best.score) best = { name, score, sl };
    }
    // sur la Lune : une phrase adressée à un membre d'équipage (nommé, ou tout proche) part vers Claude
    const crew = this.crewTarget(alts[0], best);
    if (crew) { this.app.crewChat.talk(crew, alts[0].trim(), (t, ms) => this.onText(t, ms)); return; }
    // jeep / station : seulement si la phrase en parle vraiment
    if (best && /^(roverIn|roverOut|toRover)$/.test(best.name) && !/\b(jeep|rover|voiture|conduir\w*|mont\w*|descend\w*|march\w*|sor\w*|quitt\w*)\b/.test(best.sl.p)) best = null;
    // « … par seconde » / « … à la seconde » : c'est une vitesse du temps, pas un saut (« avance d'une heure par seconde »)
    if (best && /^(timeFwd|timeBack)$/.test(best.name) && /\b(par seconde|a la seconde|chaque seconde)\b/.test(best.sl.p)) { best.name = 'speed'; best.score = Math.max(best.score, 0.5); }
    if (!best || best.score < 0.33) { this.notUnderstood(alts[0]); return; }
    this.run(best.name, best.sl);
  }

  crewTarget(raw, best) {
    const app = this.app;
    if (state.mode !== 'moon' || !app.moon || !app.crewChat || !state.crewChatOn) return null;
    const n = norm(raw);
    const named = CREW_NAMES.find((c) => new RegExp(`^((dis|demande|explique|raconte) (a|moi) |(he|eh|hey|bonjour|salut|coucou|bonsoir|dis) )?${norm(c)}\\b`).test(n));
    if (named) return named;
    const near = app.moon.nearestCrew(4);
    if (near && (!best || best.score < 0.6)) return near.name;
    return null;
  }

  // ---------- exécution ----------
  run(name, sl) {
    const app = this.app, moon = state.mode === 'moon';
    const ok = (msg) => { this.say(msg); app.menu && app.menu.build(); };
    const p = sl.p;
    switch (name) {
      case 'help': return ok(`${state.wakeWord !== false ? 'Commencez chaque ordre par « Sideris ». ' : ''}Dites par exemple : mets la date au 12 août 2026, où est Jupiter, zoom sur Saturne, verrouille Vénus, affiche les constellations, cache le sol, c\'est quoi, la nuit, temps réel, accélère, mode manuel, mode capteurs, mode casque, plein écran, ouvre le menu, quelle heure est-il, balade d\'Orion, va sur la Lune.`);
      case 'silence': setState({ voiceReply: false }); if (app.tours && app.tours.tour) { app.tours.hush(); setState({ tourVoice: false }); } return ok('Réponses parlées coupées.');
      case 'speak': setState({ voiceReply: true }); return ok('Réponses parlées activées.');
      case 'moon': if (moon) return ok('Vous êtes déjà sur la Lune.'); app.switchMode('moon'); return ok('Direction la Lune.');
      case 'earth': if (!moon) return ok('Vous êtes déjà sur Terre.'); app.switchMode('earth'); return ok('Retour sur Terre.');
      case 'roverIn': if (!moon || !app.moon) return ok('La jeep est sur la Lune.'); if (!app.moon.inRover) { app.moon.walkToRover(); app.moon.enterRover(); } return ok('Vous êtes dans la jeep. Le pavé devant vous sert à conduire.');
      case 'roverOut': if (moon && app.moon && app.moon.inRover) { app.moon.exitRover(); return ok('Vous êtes descendu de la jeep.'); } return ok("Vous n'êtes pas dans la jeep.");
      case 'enterBase': if (!moon || !app.moon) return ok('La station est sur la Lune : dites « va sur la Lune ».'); app.moon.enterStation(); return ok('Vous êtes dans la station. Le laboratoire est à droite, les chambres à gauche.');
      case 'station': if (!moon || !app.moon) return ok('La station est sur la Lune.'); app.moon.respawn(); return ok('Retour à la station.');
      case 'toRover': if (!moon || !app.moon) return ok('La jeep est sur la Lune.'); app.moon.walkToRover(); return ok('Vous êtes à côté de la jeep.');
      case 'north': app.head.alignYawTo(0); return ok('Le nord est maintenant devant vous.');
      case 'pause': setState({ paused: true }); return ok('Temps en pause.');
      case 'play': setState({ paused: false }); return ok('Le temps reprend.');
      case 'faster': app.menu.shiftSpeed(1); return ok(`Le temps accélère : ${app.menu.fmtSpeed(state.timeSpeed)}.`);
      case 'slower': app.menu.shiftSpeed(-1); return ok(`Le temps ralentit : ${app.menu.fmtSpeed(state.timeSpeed)}.`);
      case 'speed': {
        const unit = sl.unit || 'heure';
        const n = sl.num || 1;
        const back = /\b(arriere|recule|passe|envers|inverse)\b/.test(p) ? -1 : 1;
        setState({ timeSpeed: back * n * UNITS[unit] / 1000, paused: false });
        return ok(`Vitesse : ${app.menu.fmtSpeed(state.timeSpeed)}${Math.abs(state.timeSpeed) >= 86400 ? '. Les étoiles restent fixes, les planètes se déplacent.' : '.'}`);
      }
      case 'realtime': setState({ timeSpeed: 1, paused: false }); return ok('Temps réel.');
      case 'now': app.closeMenu(); return ok(app.goTime('now'));
      case 'night': app.closeMenu(); return ok(app.goTime('night'));
      case 'sunset': app.closeMenu(); return ok(app.goTime('set'));
      case 'sunrise': app.closeMenu(); return ok(app.goTime('rise'));
      case 'timeFwd': case 'timeBack': {
        let unit = sl.unit || (/\b(demain|hier)\b/.test(p) ? 'jour' : /nuit/.test(p) ? 'jour' : 'heure');
        const n = sl.num || 1;
        const sign = name === 'timeFwd' ? 1 : -1;
        app.shiftTime(sign * n * UNITS[unit]);
        const u = unit.replace(/s$/, '');
        return ok(`${sign > 0 ? 'Avance' : 'Retour en arrière'} de ${n} ${u}${n > 1 && u !== 'mois' ? 's' : ''}.`);
      }
      case 'pollution': {
        let b = state.bortle;
        if (sl.num) b = Math.round(sl.num);
        else if (/ville/.test(p)) b = 8; else if (/pur|noir/.test(p) || /enleve/.test(p)) b = 1; else if (/campagne/.test(p)) b = 3;
        else if (/moins|diminue/.test(p)) b--; else b++;
        setState({ bortle: Math.max(1, Math.min(9, b)) });
        return ok(`Pollution lumineuse : ${state.bortle} sur 9.`);
      }
      case 'reliefUp': setState({ relief: 1 }); return ok('Relief activé.');
      case 'starsFewer': case 'starsMore': {
        const S = [0, 50, 100, 200, 500, 1000, 2000, 5000];
        const cur = state.maxStars || 0;
        let n = sl.num > 0 ? Math.round(sl.num) : null;
        if (n === null) {
          if (name === 'starsMore') n = cur === 0 || cur >= 5000 ? 0 : S[S.indexOf(cur) + 1] || 0;
          else n = cur === 0 ? 500 : S[Math.max(1, S.indexOf(cur) - 1)];
        }
        setState({ maxStars: n });
        return ok(n ? `Au plus ${n} étoiles à l'écran.` : 'Toutes les étoiles visibles sont affichées.');
      }
      case 'reliefDown': setState({ relief: 0 }); return ok('Relief désactivé.');
      case 'moreNames': setState({ starNames: true, starNameLevel: Math.min(4, state.starNames ? state.starNameLevel + 1 : 1) }); return ok("Plus de noms d'étoiles.");
      case 'fewerNames': setState({ starNameLevel: Math.max(0, state.starNameLevel - 1) }); return ok("Moins de noms d'étoiles.");
      case 'show': case 'hide': {
        const on = name === 'show';
        setState({ [sl.feat.key]: on });
        return ok(`${on ? "J'affiche" : 'Je masque'} ${sl.feat.label}.`);
      }
      case 'cancel': { const a = app.stopSearch(), b = app.releaseHold(); return ok(a || b ? 'Annulé.' : 'Rien à annuler.'); }
      case 'zoomOut':
        if (/\b(normal|initial|de base|origine|depart)\b/.test(p)) { app.manualZoom = app.zoomTarget = 1; return ok('Zoom normal.'); }
        app.stepZoom(-1); return ok(`Zoom ${Math.round((app.manualZoom / app.zoomUnit()) * 100).toLocaleString('fr-FR')} %.`);
      case 'zoomIn':
        app.stepZoom(1); return ok(`Zoom ${Math.round((app.manualZoom / app.zoomUnit()) * 100).toLocaleString('fr-FR')} %.`);
      case 'what': {
        const o = app.hoverObj || app.pickHover();
        if (!o) return ok('Je ne vois aucun objet connu sous le pointeur.');
        return ok([o.name, ...o.details()].filter(Boolean).join('. ') + '.');
      }
      case 'target': case 'zoomObj': {
        let t = sl.obj.t;
        if (/\b(lunes|satellites|systeme)\b/.test(p) && t.kind === 'body' && t.key && Object.values(MOON_OF).includes(t.key)) t = app.bodyTarget(t.key, true);
        app.closeMenu();
        const d = t.dir();
        const below = d && state.mode === 'earth' && app.groundHides() && d.y < 0 ? " Attention : sous l'horizon." : '';
        const nm = (t.label || t.name).replace('\n', ' ');
        if (name === 'zoomObj') return ok(app.holdObject(t, true) ? `Zoom sur ${nm}.${below}` : `${nm} n'est pas visible en ce moment (sous l'horizon).`);
        const r = app.search(t);
        return ok(r === 'arrow' ? `${nm} : suivez la flèche.${below}` : `${nm} verrouillé au centre.${below}`);
      }
    }
    return this.notUnderstood(p);
  }
}
