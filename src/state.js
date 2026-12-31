// État global partagé entre le menu de lancement (HTML) et le menu VR.
const DEFAULTS = {
  mode: 'earth',            // 'earth' (planétarium) | 'moon'
  lat: 43.6047, lon: 1.4442, // Toulouse par défaut
  placeName: 'Toulouse',
  moonSite: 'tranquility',
  dateMode: 'now',          // 'now' | 'custom'
  customDate: null,
  stereo: true,             // false = mode 2D (écran, doigts)
  sensors2d: true,          // mode 2D : suivre aussi l'orientation du téléphone
  ipd: 0.064,
  ipdCal: true,
  fov: 85,
  screenDiag: 6.5,          // diagonale de l'écran (pouces), pour placer les images sous les lentilles
  // affichage
  constLines: true,
  constArt: false,
  constNames: true,
  starNames: true,
  starNameLevel: 2,         // 0..4 -> magnitude max 0.5, 1.5, 2.5, 3.5, 4.8
  gridEq: false,
  gridAz: false,
  ecliptic: false,
  milkyWay: true,
  planets: true,
  ground: true,
  hills: true,              // relief à l'horizon (collines, ou vrai relief), indépendant du sol
  bortle: 3,                // 1..9 pollution lumineuse
  starSize: 0.7, starBlur: 1, cardinals: true, photoBright: 1, zoomStep: 2,            // diamètre apparent des étoiles et planètes (facteur)
  labelSize: 1,             // taille des noms des astres (facteur)
  starNameMag: null,        // magnitude limite des étoiles nommées (réglée au curseur ; sinon starNameLevel)
  groundAlpha: 1,           // opacité du sol (0 = transparent)
  cursors: { left: '', right: 'nightHour', top: '', bottom: '' }, // curseurs sur les bords de l'écran (2D)
  cursorsOn: false,
  yearMin: 1900, yearMax: 2100, // plage du curseur « Année »
  atmosphere: true,
  iss: true,
  satellites: false,
  satNames: false,
  aurora: false,
  realSun: true,
  hdPhotos: true,           // photos haute définition (Hubble, Euclid, ESO…) chargées en zoomant
  deepStars: true,          // étoiles faibles (magnitude 7,5 à 10,5) chargées en zoomant
  starOrbits: false,        // tracé des orbites des étoiles doubles (zoom)
  eco: true, // économie d'énergie
  zoomStop: 100,
  startNight: true,         // au lancement, avancer jusqu'à la nuit s'il fait jour
  searchZoom: false,
  tourTts: 'browser',
  tourVoiceName: '',
  tourText: true, // fenêtre de texte pendant les balades
  ttsVoice: 'fable',
  ttsKey: '',
  tourRate: 1,
  starlink: false,
  aircraft: false, planeProxy: '', planeKey: '', // relais personnel pour les avions ; clé airplanes.live          // avions en vol (ADS-B, temps réel)
  dso: true,                // galaxies, nébuleuses et amas
  dsoNames: false,          // … et leurs noms
  relief: 0,                // 0..1
  timeSpeed: 1,
  paused: false,
  fullscreen2d: false,      // plein écran en 2D (sans la barre du navigateur)
  voice: true,              // commandes vocales
  wakeWord: true,           // ne prendre que les phrases qui commencent par « Sideris »
  voiceReply: false,        // réponses parlées
  volume: 1,                // volume des voix de l'application (conteur, réponses, équipage), 0 à 1
  muted: false,             // son coupé
  maxStars: 200,            // nombre maximum d'étoiles à l'écran, 0 = pas de limite
  maxStarsV: 2,
  cursorDist: 2,            // distance du pointeur (m), 0 = à l'infini
  hoverId: true,            // nom de l'objet sous le pointeur
  hoverDetails: false,      // … et ses caractéristiques
  crouchOn: true,
  arTracking: false,        // suivi par la caméra (ARCore, Android)
  realHorizon: false,       // relief et bâtiments réels autour du lieu
  eyeHeight: 1.7,           // hauteur des yeux au-dessus du sol (m)           // suivre l'accroupissement (Lune)
  dwell: 1.4,               // secondes de fixation pour « cliquer »
  sunUpOnMoon: true,
  moonTimeSpeed: 1,         // vitesse du temps à l'arrivée sur la Lune (temps réel)
  moonTimeV: 2,
  joyPos: null,            // position du joystick (fractions de l'écran), null : en bas à droite
  redMode: false,           // tout en rouge et noir (vision de nuit)
  redLevel: 0.7,            // luminosité du mode rouge
  nightPlan: false,         // fenêtre « planètes de la nuit »
  moonBox: 'tr',            // encart « état de la Lune » : coin de l'écran, '' = masqué
  autoZoom: false,          // (option retirée : seul « zoom sur… » zoome automatiquement)
  crewChatOn: false,        // dialogue avec l'équipage lunaire (Claude, clé API)
  claudeKey: '',            // clé API Claude (dialogue avec l'équipage), stockée sur l'appareil
  crewVoice: true,          // réponses de l'équipage lues à voix haute
};

const KEY = 'sideris.settings.v1';
const listeners = new Set();

// écart réglé = écart mesuré entre les deux images d'une même étoile (vérifié sur S23 : 80 mm réglés donnaient
// 61 mm avec l'ancienne correction 46/60, qui est donc retirée)
export const IPD_GAIN = 1;

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const old = JSON.parse(raw), st = { ...DEFAULTS, ...old };
      if (!(old.moonTimeV >= 2)) st.moonTimeSpeed = 1; // (v1.32 : temps réel par défaut sur la Lune)
      // écart des yeux recalibré (v1.3.3) : une valeur réglée « trop petite » pour compenser devient la vraie
      if (!st.ipdCal) { if (st.ipd < 0.052) st.ipd = Math.min(0.08, +(st.ipd / IPD_GAIN).toFixed(3)); st.ipdCal = true; }
      return st;
    }
  } catch (e) { /* stockage indisponible */ }
  return { ...DEFAULTS };
}

export const state = load();
delete state.photoZoomB; if (state.photoBright > 2) state.photoBright = 2; // (v1.33 : luminosité des photos de ×0,05 à ×2)
if (!state.v2) { state.voiceReply = false; state.v2 = true; }
if (state.relief > 0 && state.relief < 1) state.relief = 1;
// nouvelle valeur par défaut : 200 étoiles au plus à l'écran
if (state.crewChatOn === false && state.claudeKey) state.crewChatOn = true; // ancienne installation avec une clé
state.autoZoom = false;
if (!(state.maxStarsV >= 2)) { state.maxStars = 200; state.maxStarsV = 2; }
if (!state.orbV) { state.starOrbits = false; state.orbV = 1; } // (v1.37 : trajectoires des étoiles doubles masquées par défaut)
if (!state.v3) { if (state.galaxies !== undefined) state.dsoNames = !!state.galaxies; state.dso = true; delete state.galaxies; delete state.nebulae; state.v3 = true; }
// valeurs non persistées
state.paused = false;
// page fermée pendant une balade : on retrouve les réglages d'avant
try {
  const t = JSON.parse(localStorage.getItem('sideris.tourSaved') || 'null');
  if (t) { Object.assign(state, t); localStorage.removeItem('sideris.tourSaved'); }
} catch (e) { /* ignore */ }
state.timeSpeed = 1;

export function setState(patch) {
  Object.assign(state, patch);
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  for (const l of listeners) l(patch);
}

export function onState(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export const STAR_NAME_MAGS = [0.5, 1.5, 2.5, 3.5, 4.8];
// nombre maximum d'étoiles affichées à l'écran (0 = toutes celles que l'œil verrait)
export const MAX_STARS_STEPS = [0, 50, 100, 200, 500, 1000, 2000, 5000];
export const MOON_SITES = {
  tranquility: { name: 'Apollo 11 — Mer de la Tranquillité (1969)', lat: 0.674, lon: 23.473 },
  apollo12: { name: 'Apollo 12 — Océan des Tempêtes (1969)', lat: -3.012, lon: -23.422 },
  apollo14: { name: 'Apollo 14 — Fra Mauro (1971)', lat: -3.645, lon: -17.471 },
  apollo15: { name: 'Apollo 15 — Hadley-Apennins (1971)', lat: 26.132, lon: 3.634 },
  apollo16: { name: 'Apollo 16 — Descartes (1972)', lat: -8.973, lon: 15.501 },
  apollo17: { name: 'Apollo 17 — Taurus-Littrow (1972)', lat: 20.191, lon: 30.772 },
  luna9: { name: 'Luna 9 — premier atterrissage (1966)', lat: 7.08, lon: -64.37 },
  lunokhod1: { name: 'Luna 17 / Lunokhod 1 — Mer des Pluies (1970)', lat: 38.24, lon: -35.0 },
  change3: { name: "Chang'e 3 — Mer des Pluies (2013)", lat: 44.12, lon: -19.51 },
  change4: { name: "Chang'e 4 — face cachée, cratère von Kármán (2019)", lat: -45.44, lon: 177.6 },
  change5: { name: "Chang'e 5 — Mons Rümker (2020)", lat: 43.06, lon: -51.92 },
  chandrayaan3: { name: 'Chandrayaan-3 — près du pôle Sud (2023)', lat: -69.37, lon: 32.32 },
  copernicus: { name: 'Près du cratère Copernic', lat: 9.6, lon: -20.1 },
  shackleton: { name: 'Pôle Sud — cratère Shackleton', lat: -89.2, lon: 0.0 },
  imbrium: { name: 'Mer des Pluies', lat: 32.8, lon: -15.6 },
};
