/* étymos · revisor: service worker mínimo, solo para que el navegador deje instalarlo como app aparte. No guarda nada: siempre va a la red. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => { if (e.request.method === 'GET') e.respondWith(fetch(e.request)); });
