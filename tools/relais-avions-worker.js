// Relais pour les avions de Sideris (Cloudflare Workers, offre gratuite).
// Les sites ADS-B ouverts (adsb.lol, adsb.fi) répondent bien, mais n'autorisent pas les pages web à lire
// leurs réponses (en-tête CORS absent). Ce relais les interroge à la place du navigateur et ajoute l'en-tête.
// Déploiement : dash.cloudflare.com ▸ Workers & Pages ▸ Créer ▸ Worker « Hello World » ▸ Modifier le code,
// coller ce fichier, Déployer ; copier l'adresse https://….workers.dev dans Sideris (Affichage ▸ Avions).
export default {
  async fetch(req) {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const u = new URL(req.url);
    const lat = Number(u.searchParams.get('lat')), lon = Number(u.searchParams.get('lon'));
    const r = Math.min(250, Math.max(1, Number(u.searchParams.get('r')) || 120));
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      return new Response('paramètres lat et lon attendus', { status: 400, headers: cors });
    }
    const la = lat.toFixed(3), lo = lon.toFixed(3);
    for (const src of [`https://api.adsb.lol/v2/point/${la}/${lo}/${r}`, `https://opendata.adsb.fi/api/v2/lat/${la}/lon/${lo}/dist/${r}`]) {
      try {
        const res = await fetch(src, { headers: { 'user-agent': 'sideris-relais' } });
        if (res.ok) return new Response(res.body, { headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'max-age=5' } });
      } catch (e) { /* source suivante */ }
    }
    return new Response('sources indisponibles', { status: 502, headers: cors });
  },
};
