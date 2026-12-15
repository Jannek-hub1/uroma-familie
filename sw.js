// Hält die App-Dateien bereit, damit sie auch ohne Netz aufgeht. Daten von GitHub werden NIE gespeichert.
// Immer zuerst das Netz fragen: So kommen Änderungen sofort an.
const SPEICHER = 'uroma-familie';
const DATEIEN = ['./', 'index.html', 'stil.css', 'app.js', 'logik.js', 'github.js', 'diagramm.js', 'beispiel.js', 'assistent.js', 'hilfe.js', 'google.js',
  'manifest.webmanifest', 'symbol-180.png', 'symbol-192.png', 'symbol-512.png', 'symbol-maskable-192.png', 'symbol-maskable-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SPEICHER).then((c) => c.addAll(DATEIEN)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || /\/test(api|ki|google)\//.test(url.pathname)) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then((r) => {
      if (r.ok) { const kopie = r.clone(); caches.open(SPEICHER).then((c) => c.put(e.request, kopie)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || Response.error())),
  );
});
