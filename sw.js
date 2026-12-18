/* Service worker: guarda o app para funcionar offline. Troque VERSAO a cada publicação. */
const VERSAO = 'precificador-2026-12-18a';
const ARQUIVOS = ['./', 'index.html', 'calc.js', 'app.js', 'voz.js', 'pwa.js', 'servicos.json', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'icon-maskable-192.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'favicon-32.png',
  'termos.html', 'privacidade.html', 'fonts/fonts.css', 'fonts/ibm-plex-sans.woff2', 'fonts/ibm-plex-mono-400.woff2',
  'fonts/ibm-plex-mono-500.woff2', 'fonts/space-grotesk.woff2'];
// cache: 'reload' busca direto do servidor, sem a cópia de até 10 min que o GitHub Pages deixa no navegador,
// para a versão nova não sair misturada com arquivos antigos.
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('precificador-') && k !== VERSAO).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // o app não usa nada de fora; deixa o navegador cuidar
  const navegacao = req.mode === 'navigate';
  // Abrir o app (com ou sem ?parâmetros) sempre usa a tela guardada; termos.html e privacidade.html usam a sua.
  const chave = navegacao && /\/(index\.html)?$/.test(url.pathname) ? 'index.html' : req;
  // Primeiro o que está guardado (abre na hora e sem internet); o que faltar vem da rede e é guardado.
  e.respondWith(caches.open(VERSAO).then(c => c.match(chave, { ignoreSearch: navegacao }).then(hit => hit || fetch(req).then(res => {
    if (res.ok && res.type === 'basic') c.put(req, res.clone());
    return res;
  }).catch(() => (navegacao ? c.match('index.html') : Response.error())))));
});
