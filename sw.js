// Permite abrir el programa sin internet después de la primera vez. Al publicar cambios, subir el número.
const V = 'argos-estudio-24';
const FIJOS = ['pdf.min.mjs', 'pdf.worker.min.mjs', 'fflate.js', 'tesseract.min.js', 'worker.min.js', 'tesseract-core-simd-lstm.wasm.js', 'spa.traineddata'].map((x) => 'lib/' + x);
const PROPIOS = ['./', 'app.js', 'datos.js', 'lector.js', 'nube.js', 'examenes.js', 'estudio.js', 'grupos.js', 'origen.js', 'normas.js', 'resol.mjs', 'juris.mjs', 'fallos.js', 'libros.mjs', 'fichas.js', 'config.js', 'accesos.js', 'privacidad.html', 'app.css', 'ojo.png', 'logo.png', 'icono-192.png', 'manifest.webmanifest', 'concursos.json', ...['ubuntu-latin-300-normal', 'ubuntu-latin-400-normal', 'ubuntu-latin-500-normal', 'source-serif-4-latin-400-normal', 'source-serif-4-latin-400-italic', 'source-serif-4-latin-600-normal'].map((x) => `fuentes/${x}.woff2`)];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(V).then((c) => c.addAll([...PROPIOS, ...FIJOS]))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('argos-estudio-') && x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const guarda = (r) => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(V).then((k) => k.put(e.request, c))); } return r; };
  if (u.pathname.includes('/lib/')) e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then(guarda)));
  else e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(guarda).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./'))));
});
