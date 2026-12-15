/*! coi-serviceworker v0.1.7 - Guido Zuidhof and contributors, licensed under MIT */
if (typeof window === 'undefined') {
  self.addEventListener('install', () => self.skipWaiting());
  self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

  self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (
      req.cache === 'only-if-cached' &&
      req.mode !== 'same-origin'
    ) {
      return;
    }

    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.status === 0) return res;
          const headers = new Headers(res.headers);
          headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
          headers.set('Cross-Origin-Opener-Policy', 'same-origin');
          return new Response(res.body, {
            status: res.status,
            statusText: res.statusText,
            headers
          });
        })
        .catch((err) => console.error(err))
    );
  });
} else {
  (() => {
    const script = document.currentScript;
    const reload = () => {
      window.location.reload();
    };

    if (window.crossOriginIsolated !== false) return;

    if (navigator.serviceWorker) {
      navigator.serviceWorker
        .register(script ? script.src : 'coi-serviceworker.js')
        .then((reg) => {
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            installing &&
              installing.addEventListener('statechange', () => {
                if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                  reload();
                }
              });
          });
          if (reg.active && !navigator.serviceWorker.controller) {
            reload();
          }
        })
        .catch((err) => console.error('COI ServiceWorker registration failed:', err));
    }
  })();
}
