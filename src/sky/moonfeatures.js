// Formations lunaires nommées (UAI, via CelestiaContent) : « zoom sur le cratère Cyrillus », « cherche la mer des Crises ».
// Chaque formation est placée sur le disque de la Lune affiché (mêmes coordonnées que les images LROC :
// longitude est, latitude), avec la libération et l'orientation réelles du moment.
import * as THREE from 'three';

const D2R = Math.PI / 180;
const MOON_KM = 1737.4;
const nrm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’`-]/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

export const TYPE_FR = { AA: 'Cratère', SF: 'Cratère', ME: 'Mer', MO: 'Mont', LC: 'Lac', SI: 'Golfe', VA: 'Vallée', RI: 'Rainure', DO: 'Dorsale',
  CA: 'Chaîne de cratères', PR: 'Promontoire', RU: 'Escarpement', PA: 'Marais', OC: 'Océan', LF: 'Site d\'alunissage', PL: 'Plaine', AL: 'Tache claire' };

// noms français usuels -> nom de l'UAI
const FR = {
  'mer de la tranquillite': 'Mare Tranquillitatis', 'mer de la serenite': 'Mare Serenitatis', 'mer des pluies': 'Mare Imbrium', 'mer de la fecondite': 'Mare Fecunditatis',
  'mer de l abondance': 'Mare Fecunditatis', 'mer des crises': 'Mare Crisium', 'mer du nectar': 'Mare Nectaris', 'mer des nuees': 'Mare Nubium', 'mer des humeurs': 'Mare Humorum',
  'mer des vapeurs': 'Mare Vaporum', 'mer du froid': 'Mare Frigoris', 'mer froide': 'Mare Frigoris', 'mer orientale': 'Mare Orientale', 'mer de l est': 'Mare Orientale',
  'mer connue': 'Mare Cognitum', 'mer des iles': 'Mare Insularum', 'mer de moscou': 'Mare Moscoviense', 'mer australe': 'Mare Australe', 'mer du sud': 'Mare Australe',
  'mer marginale': 'Mare Marginis', 'mer de smyth': 'Mare Smythii', 'mer des ondes': 'Mare Undarum', 'mer de l ecume': 'Mare Spumans', 'mer des serpents': 'Mare Anguis',
  'ocean des tempetes': 'Oceanus Procellarum', 'golfe des iris': 'Sinus Iridum', 'baie des iris': 'Sinus Iridum', 'golfe du centre': 'Sinus Medii', 'golfe central': 'Sinus Medii',
  'golfe de la rosee': 'Sinus Roris', 'golfe des chaleurs': 'Sinus Aestuum', 'golfe torride': 'Sinus Aestuum', 'lac des songes': 'Lacus Somniorum', 'lac de la mort': 'Lacus Mortis',
  'marais de la putrefaction': 'Palus Putredinis', 'marais des epidemies': 'Palus Epidemiarum', 'marais du sommeil': 'Palus Somni',
  copernic: 'Copernicus', platon: 'Plato', ptolemee: 'Ptolemaeus', aristarque: 'Aristarchus', archimede: 'Archimedes', eratosthene: 'Eratosthenes', theophile: 'Theophilus',
  cyrille: 'Cyrillus', catherine: 'Catharina', pline: 'Plinius', hipparque: 'Hipparchus', albategnius: 'Albategnius', alphonse: 'Alphonsus', arzachel: 'Arzachel',
  aristote: 'Aristoteles', eudoxe: 'Eudoxus', ptolemaeus: 'Ptolemaeus', petau: 'Petavius', langrenus: 'Langrenus', gassendi: 'Gassendi', schickard: 'Schickard',
  'vallee des alpes': 'Vallis Alpes', 'vallee alpine': 'Vallis Alpes', 'mont pico': 'Mons Pico', 'mont piton': 'Mons Piton', 'mont hadley': 'Mons Hadley',
  'monts apennins': 'Montes Apenninus', 'apennins': 'Montes Apenninus', 'monts caucase': 'Montes Caucasus', 'caucase': 'Montes Caucasus', 'monts alpes': 'Montes Alpes',
  'monts carpates': 'Montes Carpatus', 'carpates': 'Montes Carpatus', 'monts jura': 'Montes Jura', 'jura': 'Montes Jura', 'monts pyrenees': 'Montes Pyrenaeus',
  'mur droit': 'Rupes Recta', 'rupes recta': 'Rupes Recta', 'rainure de hadley': 'Rima Hadley',
};
// mots qui désignent une formation lunaire (à retirer pour ne garder que le nom)
export const LUNAR_WORDS = /\b(crateres?|formations?|mers?|mare|maria|monts?|montes|mons|montagnes?|vallees?|vallis|lacs?|lacus|golfes?|sinus|baies?|rainures?|rimae?|oceans?|oceanus|marais|palus|promontoires?|promontorium|chaines?|catena|escarpements?|rupes|dorsales?|dorsum|dorsa|site|lunaires?|de la lune|sur la lune|la lune)\b/;

const STOP = new Set(['le', 'la', 'les', 'du', 'de', 'des', 'au', 'aux', 'sur', 'lune', 'lunaire', 'lunaires']);

export class MoonFeatures {
  constructor(app) { this.app = app; this.list = null; this.loading = null; }

  load() {
    if (!this.loading) {
      this.loading = fetch('data/moon_features.json').then((r) => r.json()).then((j) => {
        this.list = j.f.map(([name, lon, lat, size, type]) => { name = tidy(name); return { name, lon, lat, size, type, n: nrm(name) }; });
        this.byN = new Map(this.list.map((f) => [f.n, f]));
      }).catch(() => { this.loading = null; });
    }
    return this.loading;
  }
  get ready() { return !!this.list; }

  // formation nommée dans un bout de phrase (déjà sans « zoom sur ») ; null si rien de sûr
  find(text, strict = false) {
    if (!this.list) return null;
    let q = nrm(text).replace(/^(le|la|les|l|du|de|des|d|au|aux|sur)\s+/g, '');
    if (FR[q]) return this.byN.get(nrm(FR[q])) || null;
    const bare = q.replace(new RegExp(LUNAR_WORDS.source, 'g'), ' ').replace(/\b(le|la|les|l|du|de|des|d)\b/g, ' ').replace(/\s+/g, ' ').trim();
    for (const k of [q, bare]) { if (!k) continue; if (FR[k]) return this.byN.get(nrm(FR[k])) || null; const f = this.byN.get(k); if (f) return f; }
    if (!bare || strict) return null;
    // à une faute de reconnaissance près (« cyrilus » -> Cyrillus) ; les grands cratères d'abord
    const tol = bare.length >= 9 ? 2 : bare.length >= 5 ? 1 : 0;
    if (!tol) return null;
    let best = null, bd = 99;
    for (const f of this.list) {
      if (Math.abs(f.n.length - bare.length) > tol) continue;
      const d = lev(f.n, bare);
      if (d <= tol && (d < bd || (d === bd && f.size > best.size))) { best = f; bd = d; }
    }
    return best;
  }

  // formation sous un point (lat, lon en degrés) : la plus petite qui le contient, d'au moins minKm
  // (pour ne pas nommer un minuscule cratère satellite quand on regarde la Lune entière) ; sinon la plus proche
  at(lat, lon, minKm = 0) {
    if (!this.list) return null;
    const B = lat * D2R, L = lon * D2R;
    let inBest = null, inSize = Infinity, near = null, nd = Infinity;
    for (const f of this.list) {
      if (f.size < minKm || f.type === 'LF' || f.type === 'AL') continue;
      const b = f.lat * D2R, dl = (f.lon - lon) * D2R;
      const c = Math.sin(B) * Math.sin(b) + Math.cos(B) * Math.cos(b) * Math.cos(dl);
      const dKm = Math.acos(Math.min(1, Math.max(-1, c))) * MOON_KM;
      const r = Math.max(f.size, 1) / 2;
      if (dKm <= r && f.size < inSize) { inBest = f; inSize = f.size; }
      const e = dKm - r;
      if (e < nd) { nd = e; near = f; }
    }
    return inBest ? { f: inBest, inside: true } : near ? { f: near, inside: false, km: nd } : null;
  }

  // recherche tapée (menu Chercher) : chaque mot doit se trouver dans le nom, le genre (« cratère », « mer »…)
  // ou le nom français. Renvoie { items, total } : nom exact, puis face visible, puis les plus grandes.
  search(text, max = 6) {
    const none = { items: [], total: 0 };
    if (!this.list) return none;
    const words = nrm(text).split(' ').filter((w) => w.length >= 2 && !STOP.has(w)).map((w) => (w.length > 4 ? w.replace(/s$/, '') : w));
    if (!words.length) return none;
    if (!this.indexed) {
      this.indexed = true;
      const al = {};
      for (const [fr, n] of Object.entries(FR)) (al[nrm(n)] = al[nrm(n)] || []).push(fr);
      for (const f of this.list) { f.kinds = nrm(TYPE_FR[f.type] || 'Formation').split(' '); f.fr = al[f.n] || []; f.extra = [...f.kinds, ...f.fr.join(' ').split(' ')]; }
    }
    const hits = this.list.filter((f) => words.every((w) => f.n.includes(w) || f.extra.some((x) => x.startsWith(w))));
    const front = this.frontTest(), full = nrm(text);
    const rank = (f) => {
      const own = words.filter((w) => !f.kinds.some((k) => k.startsWith(w))).join(' ');
      const exact = f.n === full || f.fr.includes(full) || (own && (f.n === own || f.n.replace(/s$/, '') === own || f.fr.includes(own)));
      const start = !own || f.n.startsWith(own) || f.fr.some((x) => x.startsWith(own)); // « mar » : Marius avant Lamarck
      return (exact ? 0 : start ? 4 : 8) + (front(f) ? 0 : 2) + (f.type === 'SF' ? 1 : 0); // SF : petits cratères « satellites » (Marius A, B…)
    };
    const ranked = hits.map((f) => [rank(f), f]).sort((a, b) => a[0] - b[0] || b[1].size - a[1].size);
    return { items: ranked.slice(0, max).map(([, f]) => this.target(f)), total: hits.length };
  }
  // la recherche porte-t-elle sur un genre de formation (« cratère », « mer »…) ?
  isKind(text) { return LUNAR_WORDS.test(nrm(text)); }
  // formation tournée vers la Terre en ce moment ? (calcul unique pour toute la liste)
  frontTest() {
    const M = this.app.bodies && this.app.bodies.meshes.Moon;
    if (!M || !this.app.sky.bodies.Moon) return () => true;
    const e = new THREE.Vector3().setFromMatrixPosition(M.matrix).negate().normalize()
      .applyMatrix4(new THREE.Matrix4().extractRotation(M.matrix).invert());
    return (f) => { const L = f.lon * D2R, B = f.lat * D2R; return Math.cos(B) * Math.cos(L) * e.x + Math.sin(B) * e.y - Math.cos(B) * Math.sin(L) * e.z > 0.02; };
  }

  target(f) {
    const app = this.app;
    const L = f.lon * D2R, B = f.lat * D2R;
    const p = new THREE.Vector3(Math.cos(B) * Math.cos(L), Math.sin(B), -Math.cos(B) * Math.sin(L));
    const mesh = () => app.bodies && app.bodies.meshes.Moon;
    // point de surface dans le repère céleste local (le maillage y est placé par Bodies), puis vers le monde
    const local = () => { const m = mesh(); return m && app.sky.bodies.Moon ? p.clone().applyMatrix4(m.matrix) : null; };
    const centre = () => new THREE.Vector3().setFromMatrixPosition(mesh().matrix);
    const world = () => { const l = local(); return l ? l.applyMatrix4(new THREE.Matrix4().extractRotation(app.sky.celestialMatrix)) : null; };
    const angR = () => (app.sky.bodies.Moon ? app.sky.bodies.Moon.angRadius : 0.0045);
    const typ = TYPE_FR[f.type] || 'Formation';
    // « Mare Tranquillitatis » porte déjà son type ; « Cyrillus » devient « Cratère Cyrillus »
    const label = LATIN.test(f.name) ? f.name : `${typ} ${f.name}`;
    const t = {
      name: label, label: `${label} (Lune)`, kind: 'crater', feature: f,
      dir: () => { const w = world(); return w ? w.normalize() : null; },
      // le zoom cadre la formation (au moins 3 km) avec ses abords
      fit: () => (Math.max(f.size, 3) / MOON_KM) * angR() * 2.4,
      size: () => (Math.max(f.size, 1) / MOON_KM) * angR() / 2,
      radius: () => (Math.max(f.size, 1) / MOON_KM) * angR() / 2,
      // face tournée vers la Terre ? éclairée par le Soleil ?
      facing: () => {
        const l = local(); if (!l) return false;
        const c = centre();
        return l.clone().sub(c).normalize().dot(c.clone().normalize().negate()) > 0.02;
      },
      lit: () => {
        const l = local(); const sl = app.sky.bodies.Moon && app.sky.bodies.Moon.sunLocal; if (!l || !sl) return true;
        return l.clone().sub(centre()).normalize().dot(sl.clone().normalize()) > 0;
      },
      details: () => [`${typ} lunaire${f.size ? ` · ${Math.round(f.size).toLocaleString('fr-FR')} km` : ''}`,
        `${Math.abs(f.lat).toLocaleString('fr-FR', { maximumFractionDigits: 1 })}° ${f.lat >= 0 ? 'N' : 'S'}, ${Math.abs(f.lon).toLocaleString('fr-FR', { maximumFractionDigits: 1 })}° ${f.lon >= 0 ? 'E' : 'O'}`],
    };
    return t;
  }
}

const LATIN = /^(mare|mons|montes|lacus|sinus|vallis|valles|rima|rimae|rupes|oceanus|palus|promontorium|catena|dorsum|dorsa|statio|planitia|terra)\b/i;
// « MARE TRANQUILLITATIS » -> « Mare Tranquillitatis »
function tidy(n) { return n === n.toUpperCase() && /[A-Z]{3}/.test(n) ? n.toLowerCase().replace(/(^|[\s(-])([a-z])/g, (m, a, b) => a + b.toUpperCase()) : n; }

function lev(a, b) {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
