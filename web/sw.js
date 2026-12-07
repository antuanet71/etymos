/* étymos · service worker: la app funciona sin conexión.
   - La carcasa (HTML, JS, fuentes, iconos) se guarda al instalar y se renueva al cambiar VERSION.
   - Las palabras (datos/) se piden primero a la red y, si no hay conexión, se usan las guardadas. */
const VERSION = 'etymos-v6';
const CARCASA = ['./', 'index.html', 'app.js', 'estilos.css', 'fuentes.css', 'manifest.webmanifest', 'datos/palabras.json', 'iconos/icono-192.png', 'iconos/icono-512.png', 'iconos/apple-touch-icon.png', 'iconos/favicon-32.png',
  'fuentes/atkinson-hyperlegible-latin-400-normal.woff2', 'fuentes/atkinson-hyperlegible-latin-400-italic.woff2', 'fuentes/atkinson-hyperlegible-latin-700-normal.woff2', 'fuentes/atkinson-hyperlegible-latin-700-italic.woff2',
  'fuentes/atkinson-hyperlegible-latin-ext-400-normal.woff2', 'fuentes/atkinson-hyperlegible-latin-ext-400-italic.woff2', 'fuentes/atkinson-hyperlegible-latin-ext-700-normal.woff2', 'fuentes/atkinson-hyperlegible-latin-ext-700-italic.woff2',
  'fuentes/lexend-latin-400-normal.woff2', 'fuentes/lexend-latin-600-normal.woff2', 'fuentes/lexend-latin-ext-400-normal.woff2', 'fuentes/lexend-latin-ext-600-normal.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CARCASA.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  const esDatos = u.pathname.includes('/datos/') || (u.pathname.includes('/api/') && u.searchParams.get('a') === 'datos'); // las palabras publicadas
  if (!esDatos && (u.pathname.includes('/api/') || u.pathname.includes('/profe/') || u.pathname.includes('/admin/') || u.pathname.includes('/revisor/') || u.pathname.includes('/manual/'))) return; // el servidor y los paneles nunca se guardan
  if (esDatos) {
    e.respondWith(fetch(r).then(res => { const c = res.clone(); caches.open(VERSION).then(x => x.put(r, c)); return res; }).catch(() => caches.match(r)));
    return;
  }
  // La carcasa que cambia con las versiones (página, código, estilos): primero la red, y la copia guardada solo sin conexión
  if (r.mode === 'navigate' || /(\/|\.html|app\.js|estilos\.css|manifest\.webmanifest)$/.test(u.pathname)) {
    e.respondWith(fetch(new Request(r, { cache: 'no-cache' })).then(res => { if (res.ok) { const c = res.clone(); caches.open(VERSION).then(x => x.put(r, c)); } return res; })
      .catch(() => caches.match(r, { ignoreSearch: true }).then(h => h || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(h => h || fetch(r)));
});
