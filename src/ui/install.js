// Installation de l'application (écran d'accueil du téléphone, comme une application)
let deferred = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });
window.addEventListener('appinstalled', () => { deferred = null; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

export function isStandalone() {
  return (matchMedia('(display-mode: fullscreen)').matches && !document.fullscreenElement) || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}
export async function installApp(toast) {
  if (isStandalone()) { toast('Astrolune est déjà installée'); return; }
  if (deferred) {
    deferred.prompt();
    const r = await deferred.userChoice.catch(() => null);
    deferred = null;
    if (r && r.outcome === 'accepted') toast('Astrolune est installée : icône sur l\'écran d\'accueil');
    return;
  }
  toast('Dans Chrome : menu ⋮ ▸ « Ajouter à l\'écran d\'accueil » (ou « Installer l\'application »)', 7000);
}
