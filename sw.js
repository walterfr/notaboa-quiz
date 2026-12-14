// Cache-first dos arquivos estáticos: funciona offline depois da 1ª visita.
// Ao mudar qualquer arquivo, incremente CACHE para forçar atualização.
const CACHE = 'nbq-v2';
const ARQUIVOS = ['./', 'index.html', 'app.js', 'leitor.js', 'style.css', 'manifest.webmanifest', 'icon.svg', 'vendor/jsQR.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
