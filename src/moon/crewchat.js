// Dialogue avec l'équipage de la base lunaire, animé par Claude (API Anthropic).
// La clé API est saisie par l'utilisateur (menu ☰ / écran de lancement) et reste sur l'appareil :
// les requêtes partent directement du navigateur vers api.anthropic.com.
import { bestVoice, appVolume } from '../ui/narrator.js';
import { state } from '../state.js';

const MODEL = 'claude-opus-5-5';

const BASE = `Tu fais partie de l'équipage d'une petite base lunaire habitée, dans une application de planétarium et de visite de la Lune en réalité virtuelle.
La base : 24 m sur 8, toit couvert de régolithe contre les radiations ; un sas avec deux portes coulissantes et des scaphandres suspendus ; une pièce de vie (cuisine, table, canapé face à un écran qui montre la Terre, culture hydroponique, vélo d'exercice) ; deux chambres ; un laboratoire (paillasses, boîte à gants, microscope, plateaux d'échantillons, carottes de forage). Dehors : panneaux solaires qui suivent le Soleil, une jeep lunaire (Lunar Roving Vehicle). L'équipage compte deux personnes : Malik, ingénieur de la base, et Léa, géologue.
Le visiteur est un astronaute qui vient d'arriver et te parle à voix haute ; tes réponses sont lues par une synthèse vocale.
Règles : réponds en français, comme à l'oral, en une à trois phrases courtes ; pas de listes, pas de mise en forme, pas d'émojis. Reste dans ton personnage. Sois chaleureux, précis et scientifiquement exact sur la Lune, l'espace et la vie dans la base ; si tu ne sais pas, dis-le simplement. Tu peux t'appuyer sur la situation décrite dans les messages système (lieu, date, Soleil, Terre).`;

const PERSONAS = {
  Malik: { voice: { pitch: 0.85, rate: 1.02 }, prompt: `Tu es Malik, l'ingénieur de la base : énergie, recyclage de l'air et de l'eau, entretien de la jeep et des scaphandres. Tu es pragmatique, blagueur, et tu proposes volontiers un café.` },
  Léa: { voice: { pitch: 1.2, rate: 1.05 }, prompt: `Tu es Léa, la géologue de la base : basaltes des mers, brèches, régolithe, cratères, histoire de la Lune et échantillons des missions Apollo. Tu es passionnée et pédagogue.` },
};
export const CREW_NAMES = Object.keys(PERSONAS);

export class CrewChat {
  constructor(app) {
    this.app = app;
    this.hist = {};       // conversation de chaque membre (jamais tronquée : on recommence à zéro si elle devient longue)
    this.busy = false;
  }

  get ready() { return !!(state.crewChatOn && state.claudeKey && state.claudeKey.trim()); }

  async client() {
    const key = state.claudeKey.trim();
    if (!this._c || this._k !== key) {
      const mod = await import('@anthropic-ai/sdk');
      this.SDK = mod.default;
      this._c = new this.SDK({ apiKey: key, dangerouslyAllowBrowser: true });
      this._k = key;
    }
    return this._c;
  }

  // description de la situation, transmise à chaque question
  situation(name) {
    const app = this.app, m = app.moon;
    const d = app.simDate;
    const sunAlt = Math.asin(app.sky.sunWorld.y) * 180 / Math.PI;
    const E = app.sky.bodies.Earth;
    const earthAlt = E ? Math.asin(app.sky.localToWorldDir(E.local).y) * 180 / Math.PI : 0;
    const where = m && m.inRover ? 'dans la jeep' : m && m.station.isInside(m.player.x, m.player.z) ? 'à l\'intérieur de la base' : 'dehors, près de la base';
    const speed = state.paused ? 'temps en pause' : state.timeSpeed === 1 ? 'temps réel' : `temps accéléré ×${state.timeSpeed}`;
    return `Situation actuelle : site ${app.siteName()} ; date ${d.toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short' })} (heure de Paris) ; ${speed} ; `
      + `Soleil à ${sunAlt.toFixed(0)}° de hauteur (${sunAlt > 0 ? 'jour lunaire' : 'nuit lunaire'}) ; Terre à ${earthAlt.toFixed(0)}° de hauteur ; le visiteur est ${where}. Tu es ${name}.`;
  }

  // question au membre d'équipage « name » ; renvoie le texte de la réponse
  async ask(name, text) {
    if (!this.ready) throw new Error('Ajoutez une clé API Claude (menu ☰, ou écran de lancement).');
    const p = PERSONAS[name] || PERSONAS.Malik;
    let h = this.hist[name];
    if (!h || h.length > 60) h = this.hist[name] = [];
    h.push({ role: 'user', content: text }, { role: 'system', content: this.situation(name) });
    this.busy = true;
    try {
      const client = await this.client();
      const r = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 2000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low' },
        system: [{ type: 'text', text: `${BASE}\n\n${p.prompt}`, cache_control: { type: 'ephemeral' } }],
        messages: h,
      });
      // l'historique est rendu tel quel (blocs de réflexion compris)
      h.push({ role: 'assistant', content: r.content });
      if (r.stop_reason === 'refusal') return `(${name} préfère ne pas répondre à cela.)`;
      const out = r.content.filter((b) => b.type === 'text').map((b) => b.text).join(' ').replace(/\s+/g, ' ').trim();
      return out || '…';
    } catch (e) {
      // question non aboutie : on la retire pour garder un historique cohérent
      if (h[h.length - 1] && h[h.length - 1].role === 'system') h.splice(-2, 2);
      const S = this.SDK;
      if (S && e instanceof S.AuthenticationError) throw new Error('Clé API Claude refusée : vérifiez-la dans le menu ☰.');
      if (S && e instanceof S.PermissionDeniedError) throw new Error('Cette clé API n\'a pas accès à ce modèle.');
      if (S && e instanceof S.RateLimitError) throw new Error('Trop de questions d\'un coup : réessayez dans un instant.');
      if (S && e instanceof S.APIConnectionError) throw new Error('Pas de connexion avec Claude (Internet ?).');
      if (S && e instanceof S.APIError) throw new Error(`Erreur de l'API Claude (${e.status || '?'}).`);
      throw e;
    } finally { this.busy = false; }
  }

  // lit la réponse avec une voix propre au personnage
  speak(name, text) {
    if (!window.speechSynthesis || state.crewVoice === false) return;
    const v = (PERSONAS[name] || PERSONAS.Malik).voice;
    const voice = this.app.voice;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'fr-FR'; u.pitch = v.pitch; u.rate = v.rate; u.volume = appVolume();
      const bv = bestVoice(); if (bv) { u.voice = bv; u.lang = bv.lang; }
      if (voice) { voice.speaking = true; try { voice.rec && voice.rec.abort(); } catch (e) { /* ignore */ } }
      u.onend = u.onerror = () => { if (voice) { voice.speaking = false; setTimeout(() => voice.restart(), 200); } };
      speechSynthesis.cancel();
      const who = this.app.moon && this.app.moon.station.crew.find((c) => c.name === name);
      if (who && who.speak) who.speak(Math.min(20, 1 + text.length / 14)); // les lèvres bougent
      speechSynthesis.speak(u);
    } catch (e) { if (voice) voice.speaking = false; }
  }

  // question + affichage + lecture ; « show » affiche un message (texte, durée)
  async talk(name, text, show) {
    show(`🎙 Vous → ${name} : « ${text} »`, 4000);
    const wait = setTimeout(() => show(`${name} réfléchit…`, 8000), 700);
    try {
      const reply = await this.ask(name, text);
      clearTimeout(wait);
      show(`${name} : « ${reply} »`, Math.min(20000, 4000 + reply.length * 70));
      this.speak(name, reply);
      return reply;
    } catch (e) {
      clearTimeout(wait);
      show(`⚠ ${e.message || e}`, 6000);
      return null;
    }
  }
}
