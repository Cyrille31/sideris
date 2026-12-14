// Point d'entrée : menu de lancement puis vision VR.
import { App } from './app.js';
import { state, setState, onState, MOON_SITES, MAX_STARS_STEPS } from './state.js';
import { HeadTracker } from './vr/head.js';
import { ARTracker } from './vr/artrack.js';

import { CITIES, TOGGLES } from './ui/lists.js';
import { Toolbar, claudeKeyField } from './ui/toolbar.js';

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
  // lieu tapé librement : coordonnées ou recherche OpenStreetMap (Nominatim)
  const placeRes = $('placeRes');
  const pickPlace = (lat, lon, name) => {
    setState({ lat: +(+lat).toFixed(4), lon: +(+lon).toFixed(4), placeName: name });
    $('lat').value = state.lat; $('lon').value = state.lon; city.value = '';
    placeRes.innerHTML = ''; $('placeQ').value = name;
  };
  const placeSearch = async () => {
    const text = $('placeQ').value.trim();
    placeRes.innerHTML = '';
    if (!text) return;
    const c = text.replace(/[°NnEe]/g, ' ').match(/^\s*(-?\d+(?:[.,]\d+)?)\s*[;, ]\s*(-?\d+(?:[.,]\d+)?)\s*$/);
    if (c) { const la = +c[1].replace(',', '.'), lo = +c[2].replace(',', '.'); if (Math.abs(la) <= 90 && Math.abs(lo) <= 180) return pickPlace(la, lo, `${la}°, ${lo}°`); }
    placeRes.textContent = 'Recherche…';
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=6&accept-language=fr&q=${encodeURIComponent(text)}`);
      const js = await r.json();
      placeRes.innerHTML = '';
      if (!js.length) { placeRes.textContent = 'Aucun lieu trouvé.'; return; }
      for (const x of js) {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = x.display_name;
        b.onclick = () => pickPlace(x.lat, x.lon, x.display_name.split(',')[0]);
        placeRes.append(b);
      }
    } catch (e) { placeRes.textContent = 'Recherche en ligne indisponible.'; }
  };
  $('placeGo').onclick = placeSearch;
  $('placeQ').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); placeSearch(); } });
  if (state.placeName && ci < 0) $('placeQ').value = state.placeName;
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
  $('relief').checked = state.relief > 0;
  $('relief').onchange = () => setState({ relief: $('relief').checked ? 1 : 0 });
  range('fov', 'fov');
  {
    const el = $('maxStars'), show = () => { const n = MAX_STARS_STEPS[+el.value]; $('maxStarsV').textContent = n ? `${n} au plus` : 'toutes'; };
    el.value = Math.max(0, MAX_STARS_STEPS.indexOf(state.maxStars || 0));
    el.oninput = () => { setState({ maxStars: MAX_STARS_STEPS[+el.value] }); show(); };
    show();
  }
  range('ipd', 'ipd', (v) => v, 0.001);
  range('screenDiag', 'screenDiag', (v) => v.toFixed(1));
  range('dwell', 'dwell', (v) => v.toFixed(1));
  $('cursorDist').value = String(state.cursorDist);
  $('cursorDist').onchange = () => setState({ cursorDist: +$('cursorDist').value });
  for (const k of ['voice', 'voiceReply', 'hoverId', 'hoverDetails', 'crouchOn', 'crewChatOn']) { $(k).checked = !!state[k]; $(k).onchange = () => { setState({ [k]: $(k).checked }); $('claudeKeyBox').style.display = state.crewChatOn ? '' : 'none'; }; }
  const dbtn = [...$('displaySeg').querySelectorAll('button')];
  const drefresh = () => { dbtn.forEach((b) => b.classList.toggle('on', (b.dataset.v === 'vr') === state.stereo)); $('sensors2dRow').style.display = state.stereo ? 'none' : ''; };
  dbtn.forEach((b) => { b.onclick = () => { setState({ stereo: b.dataset.v === 'vr' }); drefresh(); }; });
  drefresh();
  ARTracker.supported().then((ok) => {
    arSupported = ok;
    $('arRow').style.display = ok ? '' : 'none';
  });
  $('arTracking').checked = state.arTracking;
  $('arTracking').onchange = () => setState({ arTracking: $('arTracking').checked });
  $('claudeKeyBox').append(claudeKeyField((tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v); }
    for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
    if (tag === 'button') e.type = 'button';
    return e;
  }, (m) => toast(m)));
  $('claudeKeyBox').style.display = state.crewChatOn ? '' : 'none';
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
  // le suivi par la caméra doit démarrer pendant le geste de l'utilisateur (avant toute attente)
  let arStarted = false;
  if (state.stereo && state.arTracking && arSupported) {
    try { app.arTracker = app.arTracker || new ARTracker(app); await app.arTracker.start(); arStarted = true; }
    catch (e) { console.warn(e); toast('Suivi par la caméra indisponible : ' + (e.message || e), 6000); }
  }
  // plein écran et paysage tout de suite, tant que le toucher sur « Lancer » compte comme geste de l'utilisateur
  // (pas pour l'application installée, déjà en plein écran : le navigateur afficherait « pour quitter le plein écran… »)
  const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
  if (!state.stereo && state.fullscreen2d && !installed && !document.fullscreenElement) {
    try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { /* ignore */ }
  }
  // plein écran perdu (écran éteint, touche Échap…) : redemandé au prochain toucher
  window.addEventListener('pointerup', () => {
    if (state.fullscreen2d && !state.stereo && !installed && !document.fullscreenElement && document.fullscreenEnabled) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  });
  if (state.stereo) {
    try { if (!installed && !document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { /* non supporté */ }
    try { await screen.orientation.lock('landscape'); } catch (e) { /* refusé : l'image sera tournée (voir app.resize) */ }
  }
  keepAwake();
  await HeadTracker.requestPermission();
  if (state.voice) app.voice.start();
  // date
  if (state.dateMode === 'custom' && state.customDate) app.simTime = new Date(state.customDate).getTime();
  else app.setNow();
  setState({ paused: false, timeSpeed: 1 });
  const q = $('search').value.trim().toLowerCase();
  if (q) {
    const t = app.allTargets.find((x) => x.name.toLowerCase() === q) || app.allTargets.find((x) => x.name.toLowerCase().includes(q));
    if (t) setTimeout(() => app.search(t), 300);
    if (!t) toast('Objet introuvable : ' + q);
  }
  $('launcher').classList.add('hidden');
  toolbar && toolbar.show(!state.stereo);
  $('exitBtn').style.display = 'block';
  await app.enterMode(state.mode);
  app.resize();
  if (!running) { if (!arStarted) app.start(); running = true; }
  if (arStarted) toast('Suivi par la caméra actif : déplacez-vous et accroupissez-vous réellement.', 5000);
}

let toolbar = null;
let arSupported = false;
onState((patch) => {
  if ('stereo' in patch && toolbar && running) toolbar.show(!state.stereo && $('launcher').classList.contains('hidden'));
  if ('stereo' in patch && app.renderer) app.resize();
});

function showLauncher() {
  toolbar && toolbar.show(false);
  syncTogglesFromState();
  $('launcher').classList.remove('hidden');
  $('exitBtn').style.display = 'none';
}

// ☰ : en 2D, menu général (mode, voix, clé Claude, accès à l'écran d'accueil) ; en casque, écran d'accueil
$('exitBtn').onclick = () => {
  if (toolbar && !state.stereo && !toolbar.root.classList.contains('hidden')) return toolbar.toggleMenu();
  if (document.fullscreenElement) document.exitFullscreen();
  showLauncher();
};
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && running && matchMedia('(pointer: coarse)').matches) showLauncher(); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('launcher').classList.contains('hidden')) showLauncher(); });

$('version').textContent = $('version2').textContent = __APP_VERSION__;
setupForm();
app.init((msg) => { $('go').textContent = msg ? `Chargement : ${msg}` : 'Lancer'; }).then(() => {
  fillSearch();
  toolbar = new Toolbar(app, (m) => app.showToast ? (toast(m, 4000)) : toast(m));
  toolbar.onHome = () => { if (document.fullscreenElement) document.exitFullscreen(); showLauncher(); };
  $('go').disabled = false;
  $('go').textContent = 'Lancer';
  $('go').onclick = launch;
  // rendu de fond derrière le menu
  if (new URLSearchParams(location.search).has('autostart')) launch();
}).catch((e) => { console.error(e); $('go').textContent = 'Erreur de chargement'; toast(String(e), 10000); });

window.sideris = app; // pour le débogage
