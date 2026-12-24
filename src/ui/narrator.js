// Voix du conteur pour les balades.
// 1) Voix du téléphone / du PC (synthèse du navigateur) : on choisit la plus naturelle disponible et on lit
//    phrase par phrase, avec des pauses et de légères variations de ton (citations, questions, exclamations).
// 2) Option « conteur » (clé OpenAI de l'utilisateur) : voix neuronale expressive, guidée par une consigne
//    de conteur ; chaque texte n'est demandé qu'une fois puis gardé en cache sur l'appareil.
import { state } from '../state.js';

const GOOD = /natural|neural|online|premium|enhanced|wavenet|google|siri|amélie|amelie|thomas|denise|henri|vivienne|remy|eloise/i;

// volume des voix de l'application
export function appVolume() { return state.muted ? 0 : Math.max(0, Math.min(1, state.volume ?? 1)); }

export function frVoices() {
  if (!window.speechSynthesis) return [];
  const rk = (v) => (/fr[-_]FR/i.test(v.lang) ? 0 : /fr[-_]CA/i.test(v.lang) ? 2 : 1);
  return speechSynthesis.getVoices().filter((v) => /^fr/i.test(v.lang)).sort((a, b) => rk(a) - rk(b));
}

// pays de la voix, pour la liste
export function voiceRegion(v) {
  const m = /^fr[-_](\w\w)/i.exec(v.lang || '');
  const c = m ? m[1].toUpperCase() : '';
  return ({ FR: '🇫🇷 France', CA: '🇨🇦 Canada', BE: '🇧🇪 Belgique', CH: '🇨🇭 Suisse', LU: '🇱🇺 Luxembourg' })[c] || (c || 'français');
}

export function bestVoice() {
  const vs = frVoices();
  if (!vs.length) return null;
  if (state.tourVoiceName) { const v = vs.find((x) => x.name === state.tourVoiceName); if (v) return v; }
  // français de France d'abord (les voix canadiennes, belges ou suisses seulement s'il n'y en a pas)
  const score = (v) => (/fr[-_]FR/i.test(v.lang) ? 30 : /fr[-_]CA/i.test(v.lang) ? 0 : 10) + (GOOD.test(v.name) ? 10 : 0) + (v.localService ? 0 : 2);
  return vs.slice().sort((a, b) => score(b) - score(a))[0];
}

// découpe en phrases, chacune avec sa « couleur »
function phrases(text) {
  const out = [];
  const re = /[^.!?…»]+(?:[.!?…]+|»)?\s*/g;
  let m;
  while ((m = re.exec(text))) {
    const s = m[0].trim();
    if (!s) continue;
    const quote = /«|»/.test(s), q = /\?\s*$/.test(s), ex = /!\s*$/.test(s);
    out.push({ s, pitch: quote ? 1.12 : q ? 1.08 : ex ? 1.06 : 1, rate: quote ? 0.88 : 0.93, pause: /:\s*$/.test(s) ? 150 : quote ? 450 : 320 });
  }
  return out.length ? out : [{ s: text, pitch: 1, rate: 0.93, pause: 300 }];
}

const STORY = 'Tu es un conteur passionné qui raconte le ciel étoilé à la veillée, en français. Voix chaleureuse et posée, '
  + 'avec des intonations vivantes : ralentis sur les moments de mystère, marque de courtes pauses avant les révélations, '
  + 'souris dans la voix pour les anecdotes, prends un ton un peu plus grave pour les légendes anciennes. '
  + 'Prononce correctement les noms propres étrangers (chinois, nordiques, amérindiens, égyptiens).';

export class Narrator {
  constructor() { this.tok = 0; this.audio = null; this.speaking = false; this.urls = new Map(); }

  usesCloud() { return state.tourTts === 'openai' && !!state.ttsKey; }

  async cloudUrl(text) {
    const voice = state.ttsVoice || 'fable';
    const key = `${voice}|${text}`;
    if (this.urls.has(key)) return this.urls.get(key);
    const p = (async () => {
      const req = new Request('https://sideris.local/tts/' + encodeURIComponent(voice) + '/' + (await hash(text)));
      let cache = null;
      try { cache = await caches.open('sideris-tts'); const hit = await cache.match(req); if (hit) return URL.createObjectURL(await hit.blob()); } catch (e) { /* pas de cache */ }
      const r = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + state.ttsKey },
        body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice, input: text, instructions: STORY, response_format: 'mp3' }),
      });
      if (!r.ok) throw new Error(r.status === 401 ? 'clé refusée' : 'erreur ' + r.status);
      const blob = await r.blob();
      try { cache && (await cache.put(req, new Response(blob, { headers: { 'Content-Type': 'audio/mpeg' } }))); } catch (e) { /* ignore */ }
      return URL.createObjectURL(blob);
    })();
    this.urls.set(key, p);
    p.catch(() => this.urls.delete(key));
    return p;
  }

  // prépare l'audio du texte suivant pendant la lecture
  prefetch(text) { if (this.usesCloud() && text) this.cloudUrl(text).catch(() => {}); }

  // lit le texte ; onEnd(ok) à la fin ; onError(message) si la voix « conteur » échoue (on bascule alors sur le navigateur)
  speak(text, onEnd, onError) {
    this.stop();
    this.text = text; // (le micro s'en sert pour ne pas prendre le récit pour un ordre)
    const tok = ++this.tok;
    this.speaking = true;
    const done = (ok) => { if (tok !== this.tok) return; this.speaking = false; onEnd && onEnd(ok); };
    if (this.usesCloud()) {
      this.cloudUrl(text).then((url) => {
        if (tok !== this.tok) return;
        const a = (this.audio = new Audio(url));
        a.volume = appVolume();
        a.onplaying = () => { if (tok === this.tok && this.onPhrase) this.onPhrase(null, a.duration); };
        a.onended = () => done(true);
        a.onerror = () => done(false);
        a.play().catch(() => done(false));
      }).catch((e) => { if (tok !== this.tok) return; onError && onError(e.message); this.browserSpeak(text, tok, done); });
      return;
    }
    this.browserSpeak(text, tok, done);
  }

  // diagnostic affiché dans le panneau de balade (pour comprendre une lecture muette sur un téléphone)
  diag(t) { this.lastDiag = t; this.onDiag && this.onDiag(t); }

  browserSpeak(text, tok, done) {
    if (!window.speechSynthesis) { this.diag('⚠ synthèse vocale absente de ce navigateur'); done(false); return; }
    let v = bestVoice();
    const nv = speechSynthesis.getVoices().length;
    const ps = phrases(text);
    let i = 0, tries = 0, plain = false;
    const vname = () => (v && !plain ? `${v.name} (${v.lang})` : 'voix par défaut (fr-FR)');
    // Android : une phrase lancée juste après un arrêt (cancel) ou un arrêt du micro est souvent
    // interrompue aussitôt ; on la relance (2 fois au plus) au lieu de sauter tout le texte. Si la voix
    // choisie échoue, on réessaie avec la voix par défaut du téléphone.
    const say = (p) => {
      const u = new SpeechSynthesisUtterance(p.s);
      u.lang = (v && !plain && v.lang) || 'fr-FR'; if (v && !plain) u.voice = v;
      u.rate = plain ? 1 : p.rate * (state.tourRate || 1); u.pitch = plain ? 1 : p.pitch; u.volume = plain ? 1 : appVolume();
      const t0 = performance.now();
      let started = false;
      u.onstart = () => { started = true; if (tok === this.tok && this.onPhrase) this.onPhrase(p.s); this.diag(`🔊 ${vname()} · phrase ${i}/${ps.length}`); };
      const retry = (why) => {
        if (tok !== this.tok) return;
        if (tries++ < 2) { setTimeout(() => tok === this.tok && say(p), 400); return; }
        if (!plain) { plain = true; tries = 0; this.diag(`⚠ ${why} avec ${v ? v.name : 'la voix'} : essai avec la voix par défaut`); setTimeout(() => tok === this.tok && say(p), 300); return; }
        this.diag(`⚠ lecture impossible (${why}) · ${nv} voix · ${vname()}`); done(false);
      };
      u.onend = () => {
        if (tok !== this.tok) return;
        // fin immédiate sans avoir parlé : interrompue
        if (!started && performance.now() - t0 < 250 && p.s.length > 12) { retry('fin immédiate'); return; }
        tries = 0; setTimeout(next, p.pause);
      };
      u.onerror = (e) => {
        if (tok !== this.tok) return;
        const er = (e && e.error) || 'erreur';
        if (er === 'not-allowed') {
          // le navigateur exige un toucher avant de parler
          this.diag('⚠ son bloqué par le navigateur : touchez l\'écran pour lancer la lecture');
          const go = () => { window.removeEventListener('pointerdown', go, true); if (tok === this.tok) { tries = 0; say(p); } };
          window.addEventListener('pointerdown', go, true);
          return;
        }
        retry(er);
      };
      try { speechSynthesis.resume(); } catch (e) { /* ignore */ }
      speechSynthesis.speak(u);
      // rien ne démarre au bout de 4 s : on signale
      setTimeout(() => { if (tok === this.tok && !started && !plain && performance.now() - t0 > 3900 && !speechSynthesis.speaking) this.diag(`⚠ la voix ne démarre pas (${nv} voix · ${vname()})`); }, 4000);
    };
    const next = () => {
      if (tok !== this.tok) return;
      if (i >= ps.length) { this.diag(`✔ lu · ${vname()}`); done(true); return; }
      say(ps[i++]);
    };
    this.diag(`… ${vname()} · ${nv} voix`);
    // petit délai après l'arrêt de la lecture précédente et du micro
    setTimeout(() => tok === this.tok && next(), 350);
  }

  stop() {
    this.tok++;
    if (this.audio) { try { this.audio.pause(); } catch (e) { /* ignore */ } this.audio = null; }
    if (window.speechSynthesis && (this.speaking || speechSynthesis.speaking)) speechSynthesis.cancel();
    this.speaking = false;
  }
}

async function hash(s) {
  try {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('');
  } catch (e) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return 'h' + (h >>> 0).toString(16); }
}
