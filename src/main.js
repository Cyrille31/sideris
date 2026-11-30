// Point d'entrée : menu de lancement puis vision VR.
import { App } from './app.js';
import { state, setState, MOON_SITES } from './state.js';
import { HeadTracker } from './vr/head.js';

const CITIES = [
  ['Toulouse', 43.6047, 1.4442], ['Paris', 48.8566, 2.3522], ['Lyon', 45.764, 4.8357], ['Marseille', 43.2965, 5.3698],
  ['Bordeaux', 44.8378, -0.5792], ['Lille', 50.6292, 3.0573], ['Strasbourg', 48.5734, 7.7521], ['Nantes', 47.2184, -1.5536],
  ['Brest', 48.3904, -4.4861], ['Pic du Midi', 42.9364, 0.1425], ['Bruxelles', 50.8503, 4.3517], ['Genève', 46.2044, 6.1432],
  ['Montréal', 45.5017, -73.5673], ['Dakar', 14.7167, -17.4677], ['La Réunion', -21.1151, 55.5364], ['Nouméa', -22.2758, 166.458],
  ['Pôle Nord', 89.99, 0], ['Équateur (Quito)', -0.1807, -78.4678], ['Désert d\'Atacama', -24.6272, -70.4042], ['Sydney', -33.8688, 151.2093],
];
const TOGGLES = [
  ['constLines', 'Lignes des constellations'], ['constArt', 'Dessins des constellations'], ['constNames', 'Noms des constellations'],
  ['starNames', "Noms des étoiles"], ['gridEq', 'Grille équatoriale (pôles)'], ['gridAz', 'Grille azimutale (zénith)'],
  ['ecliptic', "Plan de l'écliptique"], ['milkyWay', 'Voie lactée'], ['planets', 'Planètes'], ['ground', 'Sol (la Terre)'],
  ['atmosphere', 'Atmosphère'], ['iss', 'Station spatiale (ISS)'], ['satellites', 'Satellites'], ['dso', 'Galaxies, nébuleuses et amas'], ['dsoNames', 'Noms des galaxies et nébuleuses'],
];

const $ = (id) => document.getElementById(id);
const app = new App($('view'));
let running = false;

function toast(msg, ms = 3000) {
  const t = $('toast'); t.textContent = msg; t.style.display = 'block';
  clearTimeout(toast.h); toast.h = setTimeout(() => { t.style.display = 'none'; }, ms);
}

function setupForm() {
  const city = $('city');
  city.innerHTML = '<option value="">— personnalisé —</option>' + CITIES.map(([n], i) => `<option value="${i}">${n}</option>`).join('');
  const ci = CITIES.findIndex(([n]) => n === state.placeName);
  city.value = ci >= 0 ? String(ci) : '';
  city.onchange = () => { const c = CITIES[+city.value]; if (c) { setState({ placeName: c[0], lat: c[1], lon: c[2] }); $('lat').value = c[1]; $('lon').value = c[2]; } };
  $('lat').value = state.lat; $('lon').value = state.lon;
  $('lat').onchange = $('lon').onchange = () => { setState({ lat: +$('lat').value, lon: +$('lon').value, placeName: 'Position personnalisée' }); city.value = ''; };
  $('geoloc').onclick = () => navigator.geolocation && navigator.geolocation.getCurrentPosition((p) => {
    setState({ lat: +p.coords.latitude.toFixed(4), lon: +p.coords.longitude.toFixed(4), placeName: 'Ma position' });
    $('lat').value = state.lat; $('lon').value = state.lon; city.value = '';
  }, () => toast('Position indisponible'));
  $('moonSite').innerHTML = Object.entries(MOON_SITES).map(([k, s]) => `<option value="${k}">${s.name}</option>`).join('');
  $('moonSite').value = state.moonSite;
  $('moonSite').onchange = () => setState({ moonSite: $('moonSite').value });
  $('sunUpOnMoon').checked = state.sunUpOnMoon;
  $('sunUpOnMoon').onchange = () => setState({ sunUpOnMoon: $('sunUpOnMoon').checked });

  const seg = (id, key, attr) => {
    const btns = [...$(id).querySelectorAll('button')];
    const refresh = () => {
      btns.forEach((b) => b.classList.toggle('on', b.dataset[attr] === state[key]));
      $('earthPlace').style.display = state.mode === 'earth' ? '' : 'none';
      $('moonPlace').style.display = state.mode === 'moon' ? '' : 'none';
      $('customDate').style.display = state.dateMode === 'custom' ? '' : 'none';
    };
    btns.forEach((b) => { b.onclick = () => { setState({ [key]: b.dataset[attr] }); refresh(); }; });
    refresh();
  };
  seg('modeSeg', 'mode', 'mode');
  seg('dateSeg', 'dateMode', 'date');
  const now = new Date(); now.setSeconds(0, 0);
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  $('customDate').value = state.customDate || local;
  $('customDate').onchange = () => setState({ customDate: $('customDate').value });

  $('toggles').innerHTML = TOGGLES.map(([k, l]) => `<label><input type="checkbox" data-k="${k}" ${state[k] ? 'checked' : ''}/> ${l}</label>`).join('');
  $('toggles').querySelectorAll('input').forEach((el) => { el.onchange = () => setState({ [el.dataset.k]: el.checked }); });
  $('starNameLevel').value = state.starNameLevel;
  $('starNameLevel').onchange = () => setState({ starNameLevel: +$('starNameLevel').value });
  const range = (id, key, fmt = (v) => v, scale = 1) => {
    const el = $(id); el.value = state[key] / scale;
    const show = () => { $(id + 'V').textContent = fmt(+el.value); };
    el.oninput = () => { setState({ [key]: +el.value * scale }); show(); };
    show();
  };
  range('bortle', 'bortle');
  range('relief', 'relief', (v) => `${Math.round(v * 100)} %`);
  range('fov', 'fov');
  range('ipd', 'ipd', (v) => v, 0.001);
  range('screenDiag', 'screenDiag', (v) => v.toFixed(1));
  range('dwell', 'dwell', (v) => v.toFixed(1));
  $('cursorDist').value = String(state.cursorDist);
  $('cursorDist').onchange = () => setState({ cursorDist: +$('cursorDist').value });
  for (const k of ['voice', 'voiceReply', 'hoverId', 'hoverDetails', 'crouchOn']) { $(k).checked = state[k]; $(k).onchange = () => setState({ [k]: $(k).checked }); }
  const dbtn = [...$('displaySeg').querySelectorAll('button')];
  const drefresh = () => { dbtn.forEach((b) => b.classList.toggle('on', (b.dataset.v === 'vr') === state.stereo)); $('sensors2dRow').style.display = state.stereo ? 'none' : ''; };
  dbtn.forEach((b) => { b.onclick = () => { setState({ stereo: b.dataset.v === 'vr' }); drefresh(); }; });
  drefresh();
  $('sensors2d').checked = state.sensors2d;
  $('sensors2d').onchange = () => setState({ sensors2d: $('sensors2d').checked });
}

function fillSearch() {
  const all = [];
  for (const cat of ['planets', 'stars', 'dso', 'const']) for (const t of app.searchList(cat)) all.push(t);
  app.allTargets = all;
  $('searchList').innerHTML = all.map((t) => `<option value="${t.name.replace(/"/g, '&quot;')}"></option>`).join('');
}

function syncTogglesFromState() {
  $('toggles').querySelectorAll('input').forEach((el) => { el.checked = !!state[el.dataset.k]; });
}

// --- écran toujours allumé dans le casque ---
let wakeLock = null, noSleepVideo = null;
async function keepAwake() {
  try {
    if ('wakeLock' in navigator) { wakeLock = await navigator.wakeLock.request('screen'); return; }
  } catch (e) { /* refusé : solution de secours */ }
  // anciens navigateurs (iOS < 16.4) : une petite vidéo muette en boucle empêche la mise en veille
  if (!noSleepVideo) {
    noSleepVideo = document.createElement('video');
    noSleepVideo.setAttribute('playsinline', ''); noSleepVideo.muted = true; noSleepVideo.loop = true;
    noSleepVideo.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none';
    const c = document.createElement('canvas'); c.width = c.height = 2;
    const ctx = c.getContext('2d');
    setInterval(() => { ctx.fillStyle = Math.random() < 0.5 ? '#000' : '#010101'; ctx.fillRect(0, 0, 2, 2); }, 1000);
    noSleepVideo.srcObject = c.captureStream(1);
    document.body.appendChild(noSleepVideo);
  }
  noSleepVideo.play().catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && running) keepAwake(); });

async function launch() {
  keepAwake();
  await HeadTracker.requestPermission();
  if (state.voice) {
    if (app.voice.start()) toast('🎤 Commandes vocales actives : « où est Jupiter », « zoom sur Saturne »…', 5000);
  }
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { /* non supporté */ }
  try { if (state.stereo) await screen.orientation.lock('landscape'); } catch (e) { /* non supporté */ }
  // date
  if (state.dateMode === 'custom' && state.customDate) app.simTime = new Date(state.customDate).getTime();
  else app.setNow();
  setState({ paused: false, timeSpeed: 1 });
  const q = $('search').value.trim().toLowerCase();
  if (q) {
    const t = app.allTargets.find((x) => x.name.toLowerCase() === q) || app.allTargets.find((x) => x.name.toLowerCase().includes(q));
    app.setTarget(t || null);
    if (!t) toast('Objet introuvable : ' + q);
  }
  $('launcher').classList.add('hidden');
  $('exitBtn').style.display = 'block';
  await app.enterMode(state.mode);
  app.resize();
  if (!running) { app.start(); running = true; }
  if (!state.stereo || !('DeviceOrientationEvent' in window) || !matchMedia('(pointer: coarse)').matches) toast(state.stereo ? 'Glissez la souris pour regarder. Baissez les yeux (flèche ↓) pour le menu.' : 'Un doigt pour déplacer, deux doigts pour zoomer, touchez un astre pour l\'identifier. Faites glisser vers le haut pour voir le menu sous l\'horizon.', 6000);
}

function showLauncher() {
  syncTogglesFromState();
  $('launcher').classList.remove('hidden');
  $('exitBtn').style.display = 'none';
}

$('exitBtn').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); showLauncher(); };
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && running && matchMedia('(pointer: coarse)').matches) showLauncher(); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('launcher').classList.contains('hidden')) showLauncher(); });

$('version').textContent = $('version2').textContent = __APP_VERSION__;
setupForm();
app.init((msg) => { $('go').textContent = msg ? `Chargement : ${msg}` : 'Lancer'; }).then(() => {
  fillSearch();
  $('go').disabled = false;
  $('go').textContent = 'Lancer';
  $('go').onclick = launch;
  // rendu de fond derrière le menu
  if (new URLSearchParams(location.search).has('autostart')) launch();
}).catch((e) => { console.error(e); $('go').textContent = 'Erreur de chargement'; toast(String(e), 10000); });

window.sideris = app; // pour le débogage
