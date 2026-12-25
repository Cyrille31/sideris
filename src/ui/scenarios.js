// Scénarios : l'environnement (réglages, date, vitesse du temps, direction de la vue, zoom) enregistré
// sous un nom, pour y revenir plus tard. Ils sont gardés dans l'appareil, et peuvent être exportés en
// fichier (.json) puis réimportés, par exemple depuis Documents/Astrolune.
import { state, setState } from '../state.js';

const KEY = 'sideris.scenarios';
// réglages jamais enregistrés dans un scénario (clés personnelles)
const SECRET = /key|token|relay|secret/i;

export function listScenarios() {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; }
}
function store(all) { try { localStorage.setItem(KEY, JSON.stringify(all)); return true; } catch (e) { return false; } }

export function captureScenario(app, name) {
  const st = {};
  for (const [k, v] of Object.entries(state)) if (!SECRET.test(k) && typeof v !== 'function') st[k] = v;
  const m = app.head && app.head.mouse;
  return {
    app: 'astrolune', v: 1, name, saved: new Date().toISOString(),
    state: st, simTime: app.simTime,
    view: { yaw: m ? m.yaw : 0, pitch: m ? m.pitch : 0, zoom: app.manualZoom },
  };
}

export function saveScenario(app, name) {
  const all = listScenarios();
  all[name] = captureScenario(app, name);
  return store(all);
}
export function deleteScenario(name) { const all = listScenarios(); delete all[name]; store(all); }

export function applyScenario(app, sc) {
  if (!sc || !sc.state) return false;
  app.releaseHold && app.releaseHold(true);
  app.setTarget && app.setTarget(null);
  const st = { ...sc.state };
  for (const k of Object.keys(st)) if (SECRET.test(k)) delete st[k];
  setState(st);
  if (st.mode && app.sky && app.sky.mode !== st.mode && app.enterMode) app.enterMode(st.mode);
  if (Number.isFinite(sc.simTime)) { app.timeAnim = null; app.simTime = sc.simTime; }
  // la vue ne doit pas « suivre le ciel » pendant ce saut de date (elle garde la direction enregistrée)
  app.prevCelQ = null; app._bodyDirs = null;
  const v = sc.view || {};
  if (app.head && app.head.mouse && Number.isFinite(v.yaw)) { app.head.mouse.yaw = v.yaw; app.head.mouse.pitch = v.pitch || 0; }
  if (Number.isFinite(v.zoom)) app.manualZoom = app.zoomTarget = v.zoom;
  return true;
}

// export : fichier téléchargé (Android : dossier Téléchargements) ; sur ordinateur, choix du dossier
export async function exportScenario(sc) {
  const txt = JSON.stringify(sc, null, 1);
  const fname = `astrolune-${sc.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().replace(/\s+/g, '_') || 'scenario'}.json`;
  if (window.showSaveFilePicker) {
    try {
      const h = await window.showSaveFilePicker({ suggestedName: fname, startIn: 'documents', types: [{ description: 'Scénario Astrolune', accept: { 'application/json': ['.json'] } }] });
      const w = await h.createWritable(); await w.write(txt); await w.close();
      return 'saved';
    } catch (e) { if (e && e.name === 'AbortError') return 'abort'; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' }));
  a.download = fname;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return 'download';
}

// import : un ou plusieurs fichiers choisis (par exemple dans Documents/Astrolune)
export async function importScenarios(files) {
  const all = listScenarios();
  let n = 0;
  for (const f of files) {
    try {
      const sc = JSON.parse(await f.text());
      if (!sc || !['astrolune', 'sideris'].includes(sc.app) || !sc.state) continue;
      const name = sc.name || f.name.replace(/\.json$/i, '');
      all[name] = { ...sc, name };
      n++;
    } catch (e) { /* fichier ignoré */ }
  }
  store(all);
  return n;
}
