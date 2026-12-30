// Point d'entrée : menu de lancement puis vision VR.
import { Tours } from './ui/tours.js';
import { initRedMode } from './ui/redmode.js';
import { installApp, isStandalone } from './ui/install.js';
import { App } from './app.js';
import { state, setState, onState, MOON_SITES } from './state.js';
import { HeadTracker } from './vr/head.js';
import { ARTracker } from './vr/artrack.js';

import { Toolbar, claudeKeyField } from './ui/toolbar.js';

initRedMode();

const $ = (id) => document.getElementById(id);
const app = new App($('view'));
let running = false;

function toast(msg, ms = 3000) {
  const t = $('toast'); t.textContent = msg; t.style.display = 'block';
  clearTimeout(toast.h); toast.h = setTimeout(() => { t.style.display = 'none'; }, ms);
}

function setupForm() {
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
    };
    btns.forEach((b) => { b.onclick = () => { setState({ [key]: b.dataset[attr] }); refresh(); if (key === 'mode') fillBlocks(); }; });
    refresh();
  };
  seg('modeSeg', 'mode', 'mode');
  const range = (id, key, fmt = (v) => v, scale = 1) => {
    const el = $(id); el.value = state[key] / scale;
    const show = () => { $(id + 'V').textContent = fmt(+el.value); };
    el.oninput = () => { setState({ [key]: +el.value * scale }); show(); };
    show();
  };
  range('ipd', 'ipd', (v) => v, 0.001);
  range('screenDiag', 'screenDiag', (v) => v.toFixed(1));
  range('dwell', 'dwell', (v) => v.toFixed(1));
  $('cursorDist').value = String(state.cursorDist);
  $('cursorDist').onchange = () => setState({ cursorDist: +$('cursorDist').value });
  for (const k of ['voice', 'voiceReply', 'hoverId', 'hoverDetails', 'crouchOn', 'crewChatOn', 'startNight']) { $(k).checked = !!state[k]; $(k).onchange = () => { setState({ [k]: $(k).checked }); $('claudeKeyBox').style.display = state.crewChatOn ? '' : 'none'; }; }
  const dbtn = [...$('displaySeg').querySelectorAll('button')];
  const drefresh = () => { dbtn.forEach((b) => b.classList.toggle('on', (b.dataset.v === 'vr') === state.stereo)); $('sensors2dRow').style.display = state.stereo ? 'none' : ''; };
  dbtn.forEach((b) => { b.onclick = () => { setState({ stereo: b.dataset.v === 'vr' }); drefresh(); }; });
  drefresh();
  ARTracker.supported().then((ok) => {
    arSupported = ok; app.arSupported = ok; app.ARTrackerClass = ARTracker;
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

// blocs repliables de l'écran d'accueil (Où, Quand, Afficher, Voix, Casque) : état retenu sur l'appareil
function setupBlocks() {
  let open = { ou: true, quand: true, aff: true, voix: false, casque: false };
  try { open = { ...open, ...JSON.parse(localStorage.getItem('sideris.blocks') || '{}') }; } catch (e) { /* ignore */ }
  document.querySelectorAll('details.blk').forEach((d) => {
    d.open = !!open[d.dataset.k];
    d.addEventListener('toggle', () => {
      open[d.dataset.k] = d.open;
      try { localStorage.setItem('sideris.blocks', JSON.stringify(open)); } catch (e) { /* ignore */ }
      if (d.open) window.dispatchEvent(new Event('resize')); // carte du lieu : recalcul de sa taille
    });
  });
}
// contenu des blocs Où / Quand / Afficher : les mêmes que les menus Lieu, Temps et Affichage de la barre
let timeTouched = false;
function fillBlocks() {
  if (!toolbar) return;
  if (state.mode === 'earth') toolbar.renderInto('place', $('placeBox'));
  toolbar.renderInto('time', $('timeBox'));
  toolbar.renderInto('view', $('viewBox'));
}

function fillSearch() {
  const all = [];
  for (const cat of ['planets', 'stars', 'dso', 'const']) for (const t of app.searchList(cat)) all.push(t);
  app.allTargets = all;
}

// --- écran toujours allumé dans le casque ---
// ⏻ Quitter : on arrête tout (micro, voix, capteurs, caméra, maintien de l'écran), puis on ferme la fenêtre.
// Une page web ne peut se fermer elle-même que si le navigateur l'y autorise (application installée en général) ;
// sinon un écran « Sideris est fermé » reste, à fermer avec le bouton des applications récentes ou l'onglet.
function quitApp() {
  try { app.voice && app.voice.stop(); } catch (e) { /* ignore */ }
  try { app.tours && app.tours.tour && app.tours.stop(); } catch (e) { /* ignore */ }
  try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) { /* ignore */ }
  try { app.xr && app.xr.active && app.xr.stop(); } catch (e) { /* ignore */ }
  try { wakeLock && wakeLock.release(); wakeLock = null; noSleepVideo && noSleepVideo.pause(); } catch (e) { /* ignore */ }
  try { app.renderer && app.renderer.setAnimationLoop(null); } catch (e) { /* ignore */ }
  quitting = true;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  window.close();
  setTimeout(() => {
    if (document.hidden) return;
    // Chrome refuse souvent window.close(), même pour l'application installée. On revient à la première page
    // de l'historique de Sideris : un seul appui sur « ‹ » (retour) d'Android ferme alors l'application.
    const inst = isStandalone();
    if (inst) {
      // (seulement nos propres entrées : menu ouvert, écran d'accueil)
      const unwind = () => { if (history.state && history.state.sideris) { window.addEventListener('popstate', unwind, { once: true }); history.back(); } };
      unwind();
    }
    const d = document.createElement('div');
    d.id = 'closedScreen';
    d.innerHTML = inst
      ? '<div><h2>Sideris est arrêté</h2><p style="font-size:1.3em">Appuyez sur <b>‹</b> (retour) en bas de l\'écran pour fermer l\'application.</p><p>Android ne laisse pas une application web se fermer toute seule.</p><button type="button">↺ Rouvrir Sideris</button></div>'
      : '<div><h2>Sideris est arrêté</h2><p>Le navigateur ne laisse pas une page se fermer toute seule : fermez l\'onglet, ou balayez Chrome depuis le bouton des applications récentes d\'Android.</p><button type="button">↺ Rouvrir Sideris</button></div>';
    d.querySelector('button').onclick = () => location.reload();
    document.body.append(d);
  }, 400);
}
let quitting = false;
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
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && running && !quitting) keepAwake(); });

let launchT = -1e9, nightMsg = null, nightTo = null;
async function launch() {
  launchT = performance.now();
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
  if (!state.stereo) { try { screen.orientation && screen.orientation.unlock && screen.orientation.unlock(); } catch (e) { /* ignore */ } }
  if (state.stereo) {
    try { if (!installed && !document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { /* non supporté */ }
    // la promesse peut ne jamais se résoudre sur certains téléphones : on n'attend pas plus d'1,5 s
    try { await Promise.race([screen.orientation.lock('landscape'), new Promise((r) => setTimeout(r, 1500))]); } catch (e) { /* refusé : l'image sera tournée (voir app.resize) */ }
  }
  keepAwake();
  await HeadTracker.requestPermission();
  if (state.voice) app.voice.start();
  // date : maintenant au premier lancement, sauf si elle a été réglée dans le bloc « Quand ? »
  if (!running && !timeTouched) {
    app.setNow(); setState({ paused: false, timeSpeed: 1 });
    // il fait jour (ou le crépuscule est encore clair) : on avance jusqu'à la nuit
    if (state.startNight && state.mode === 'earth' && app.sunAltAt(app.simTime) > -12) {
      const t0 = app.simTime;
      app.goTime('night');
      const to = app.timeAnim ? app.timeAnim.to : app.simTime;
      app.timeAnim = null; app.simTime = t0;
      nightTo = to;
      const d = new Date(to);
      nightMsg = `Il fait jour : on avance à la nuit, ${d.toLocaleDateString('fr-FR')} à ${String(d.getHours()).padStart(2, '0')} h ${String(d.getMinutes()).padStart(2, '0')}. Pour l'heure réelle : Temps ▸ Maintenant.`;
    }
  }
  $('launcher').classList.add('hidden');
  if (homeHist) { homeHist = false; history.back(); }
  toolbar && toolbar.show(!state.stereo);
  $('exitBtn').style.display = 'block';
  await app.enterMode(state.mode);
  setTimeout(() => app.loadMoon().catch(() => {}), 5000);
  app.resize();
  if (!running) { if (!arStarted) app.start(); running = true; }
  launchT = performance.now();
  // le ciel de maintenant, puis la nuit tombe en 2 secondes
  if (nightTo) { const to = nightTo; nightTo = null; setTimeout(() => { if (state.mode === 'earth' && !app.timeAnim && Math.abs(app.simTime - Date.now()) < 5000) app.timeAnim = { from: app.simTime, to, t: 0, dur: 2 }; }, 700); }
  if (nightMsg) { const m = nightMsg; nightMsg = null; setTimeout(() => toast(m, 5000), arStarted ? 5200 : 300); }
  if (arStarted) toast('Suivi par la caméra actif : déplacez-vous et accroupissez-vous réellement.', 5000);
}

let toolbar = null;
let arSupported = false;
// Mode casque : téléphone sorti et tenu vertical -> vue 2D avec capteurs ; remis à l'horizontale -> casque.
// (gravité dans le repère du téléphone : y = grand côté. Dans le casque, le grand côté reste horizontal,
// même en regardant le zénith ; il ne devient vertical que si l'on tient le téléphone en portrait.)
let vrAuto = false, autoSet = false, autoT = 0, autoPrevSensors = false;
const autoState = (patch) => { autoSet = true; try { setState(patch); } finally { autoSet = false; } };
setInterval(() => {
  const g = app.head && app.head.grav;
  if (!running || !g || !$('launcher').classList.contains('hidden') || (app.xr && app.xr.active)) { autoT = 0; return; }
  const ax = Math.abs(g.x), ay = Math.abs(g.y);
  const want = state.stereo ? (ay > 7.5 && ax < 4) : (vrAuto && ax > 6.5 && ay < 3.5);
  if (!want) { autoT = 0; return; }
  autoT += 100;
  if (autoT < 800) return;
  autoT = 0;
  if (state.stereo) {
    vrAuto = true; autoPrevSensors = state.sensors2d;
    autoState({ stereo: false, sensors2d: true });
// (pas de message : il masquerait les boutons du bas de l'écran)
  } else {
    vrAuto = false;
    autoState({ stereo: true, sensors2d: autoPrevSensors });
    try { const l = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); l && l.catch(() => {}); } catch (e) { /* l'image sera tournée */ }
  }
}, 100);
onState((patch) => {
  // changement de mode à la main : la bascule automatique s'arrête
  if ('stereo' in patch && !autoSet) vrAuto = false;
  if ('stereo' in patch && toolbar && running) toolbar.show(!state.stereo && $('launcher').classList.contains('hidden'));
  if ('stereo' in patch && app.renderer) app.resize();
  if ('stereo' in patch && app.tours) app.tours.syncBox();
  // sortie du mode casque : l'écran peut de nouveau tourner (portrait), et on quitte le plein écran s'il n'est pas demandé
  if ('stereo' in patch && !state.stereo) {
    try { screen.orientation && screen.orientation.unlock && screen.orientation.unlock(); } catch (e) { /* ignore */ }
    const inst = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
    if (!state.fullscreen2d && !inst && document.fullscreenElement && !vrAuto) document.exitFullscreen().catch(() => {});
  }
});

// bouton « retour » du téléphone sur l'écran d'accueil ouvert depuis le ciel : on revient au ciel
let homeHist = false;
window.addEventListener('popstate', () => {
  if (!homeHist) return;
  homeHist = false;
  if (running && !$('launcher').classList.contains('hidden')) {
    $('launcher').classList.add('hidden');
    toolbar && toolbar.show(!state.stereo);
    $('exitBtn').style.display = 'block';
  }
});
function showLauncher(reuse = false) {
  if (running && !homeHist) { homeHist = true; if (!reuse) history.pushState({ sideris: 'home' }, ''); }
  toolbar && toolbar.show(false);
  fillBlocks();
  $('launcher').classList.remove('hidden');
  $('exitBtn').style.display = 'none';
}

// ☰ : en 2D, menu général (mode, voix, clé Claude, accès à l'écran d'accueil) ; en casque, écran d'accueil
$('exitBtn').onclick = () => {
  if (toolbar && !state.stereo && !toolbar.root.classList.contains('hidden')) return toolbar.toggleMenu();
  if (app.xr && app.xr.active) app.xr.stop();
  if (document.fullscreenElement) document.exitFullscreen();
  showLauncher();
};
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && running && performance.now() - launchT > 4000 && $('launcher').classList.contains('hidden') && matchMedia('(pointer: coarse)').matches) showLauncher(); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('launcher').classList.contains('hidden')) showLauncher(); });

$('version').textContent = $('version2').textContent = __APP_VERSION__;
// bouton d'installation (si l'application n'est pas déjà installée)
$('quitBtn').classList.remove('hidden'); $('quitBtn').onclick = quitApp;
if (!isStandalone()) { $('installBtn').classList.remove('hidden'); $('installBtn').onclick = () => installApp((m) => toast(m, 7000)); }
// au lancement : nouvelle version arrivée depuis la dernière fois ?
try {
  const last = localStorage.getItem('sideris.lastVersion');
  if (last && last !== __APP_VERSION__) setTimeout(() => toast(`Nouvelle version ${__APP_VERSION__} (avant : ${last})`, 6000), 1500);
  localStorage.setItem('sideris.lastVersion', __APP_VERSION__);
} catch (e) { /* ignore */ }
// page restée en cache dans le navigateur : si une version plus récente est publiée, on recharge
// (une seule fois, avec une adresse neuve pour contourner le cache)
fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((v) => {
  if (!v || !v.version || v.version === __APP_VERSION__) return;
  const newer = v.version.split('.').map(Number).reduce((c, n, i) => c || Math.sign(n - (+__APP_VERSION__.split('.')[i] || 0)), 0) > 0;
  if (!newer) return;
  const u = new URL(location.href);
  if (u.searchParams.get('v') === v.version) { toast(`Version ${v.version} publiée, mais le navigateur affiche encore la ${__APP_VERSION__} : rechargez la page.`, 8000); return; }
  u.searchParams.set('v', v.version);
  location.replace(u.toString());
}).catch(() => {});
setupForm();
setupBlocks();
$('timeBox').addEventListener('pointerdown', () => { timeTouched = true; }, true);
$('timeBox').addEventListener('change', () => { timeTouched = true; }, true);
app.init((msg) => { $('go').textContent = msg ? `Chargement : ${msg}` : 'Lancer'; }).then(() => {
  fillSearch();
  toolbar = new Toolbar(app, (m) => app.showToast ? (toast(m, 4000)) : toast(m));
  app.toolbar = toolbar;
  app.tours = new Tours(app);
  toolbar.onQuit = quitApp;
  app.quitApp = quitApp;
  toolbar.onHome = (had) => { if (document.fullscreenElement) document.exitFullscreen(); showLauncher(had); };
  fillBlocks();
  $('go').disabled = false;
  $('go').textContent = 'Lancer';
  $('go').onclick = launch;
  // rendu de fond derrière le menu
  if (new URLSearchParams(location.search).has('autostart')) launch();
}).catch((e) => { console.error(e); $('go').textContent = 'Erreur de chargement'; toast(String(e), 10000); });

window.sideris = app; // pour le débogage
