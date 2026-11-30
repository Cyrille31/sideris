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
  bortle: 3,                // 1..9 pollution lumineuse
  atmosphere: true,
  iss: true,
  satellites: false,
  dso: true,                // galaxies, nébuleuses et amas
  dsoNames: false,          // … et leurs noms
  relief: 0,                // 0..1
  timeSpeed: 1,
  paused: false,
  voice: true,              // commandes vocales
  voiceReply: false,        // réponses parlées
  cursorDist: 2,            // distance du pointeur (m), 0 = à l'infini
  hoverId: true,            // nom de l'objet sous le pointeur
  hoverDetails: false,      // … et ses caractéristiques
  crouchOn: true,           // suivre l'accroupissement (Lune)
  dwell: 1.4,               // secondes de fixation pour « cliquer »
  sunUpOnMoon: true,
};

const KEY = 'sideris.settings.v1';
const listeners = new Set();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch (e) { /* stockage indisponible */ }
  return { ...DEFAULTS };
}

export const state = load();
if (!state.v2) { state.voiceReply = false; state.v2 = true; }
if (!state.v3) { if (state.galaxies !== undefined) state.dsoNames = !!state.galaxies; state.dso = true; delete state.galaxies; delete state.nebulae; state.v3 = true; }
// valeurs non persistées
state.paused = false;
state.timeSpeed = 1;

export function setState(patch) {
  Object.assign(state, patch);
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  for (const l of listeners) l(patch);
}

export function onState(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export const STAR_NAME_MAGS = [0.5, 1.5, 2.5, 3.5, 4.8];
export const MOON_SITES = {
  tranquility: { name: 'Mer de la Tranquillité (Apollo 11)', lat: 0.674, lon: 23.473 },
  copernicus: { name: 'Près du cratère Copernic', lat: 9.6, lon: -20.1 },
  shackleton: { name: 'Pôle Sud (cratère Shackleton)', lat: -89.2, lon: 0.0 },
  imbrium: { name: 'Mer des Pluies', lat: 32.8, lon: -15.6 },
};
