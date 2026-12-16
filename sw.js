/* Service worker: guarda o app para funcionar offline. Troque VERSAO a cada publicação. */
const VERSAO = 'precificador-2026-12-16a';
const ARQUIVOS = ['./', 'index.html', 'calc.js', 'app.js', 'servicos.json', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'termos.html', 'privacidade.html', 'fonts/fonts.css', 'fonts/ibm-plex-sans.woff2', 'fonts/ibm-plex-mono-400.woff2',
  'fonts/ibm-plex-mono-500.woff2', 'fonts/space-grotesk.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('precificador-') && k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // o app não usa nada de fora; deixa o navegador cuidar
  const navegacao = req.mode === 'navigate';
  e.respondWith(caches.match(req, { ignoreSearch: navegacao }).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const cp = res.clone(); caches.open(VERSAO).then(c => c.put(req, cp)); }
    return res;
  }).catch(() => navegacao ? caches.match('index.html') : Response.error())));
});
