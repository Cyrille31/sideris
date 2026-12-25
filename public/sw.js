// Service worker minimal : nécessaire pour proposer l'installation de l'application.
// Il ne garde rien en cache (les mises à jour arrivent toujours directement du site).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => new Response('Astrolune : pas de connexion', { headers: { 'content-type': 'text/plain; charset=utf-8' } })));
});
