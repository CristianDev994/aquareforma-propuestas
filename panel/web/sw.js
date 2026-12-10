// Service worker de la herramienta de presupuestos: guarda la aplicación para abrirla sin cobertura.
// Primero la red, para estar siempre al día; sin red, o si tarda más de 4 s, la copia guardada.
// Solo guarda los archivos de la aplicación: los presupuestos están cifrados en IndexedDB y no pasan por aquí, y
// las llamadas a la copia en la nube (/v1/, en esta misma dirección) tampoco.
const CACHE = 'aqf-presupuestos-v5';
const BASE = [
  './', 'manifest.webmanifest', 'css/presupuestos.css',
  'js/app.js', 'js/datos.js', 'js/cripto.js', 'js/boveda.js', 'js/nube.js', 'js/config.js', 'js/entrada.js',
  'js/inicio.js', 'js/seguridad.js', 'js/comun.js', 'js/ui.js', 'js/qr.js', 'js/precios.js', 'js/precios-web.js',
  'js/formato.js', 'js/calculos.js', 'js/plantillas.js', 'js/pdf.js',
  'img/icono-180.png', 'img/icono-192.png',
  'vendor/pdf-lib/pdf-lib.esm.min.js', 'vendor/qrcode-generator/qrcode.mjs', 'img/logo-aquareforma.svg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('aqf-presupuestos-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function responder(r) {
  const cache = await caches.open(CACHE);
  const opciones = { ignoreSearch: r.mode === 'navigate' };
  const red = fetch(r).then((res) => {
    if (res && res.ok && res.type === 'basic') cache.put(r, res.clone()).catch(() => {});
    return res;
  });
  red.catch(() => {});
  const lenta = new Promise((ok) => setTimeout(() => ok(cache.match(r, opciones)), 4000));
  try {
    return await Promise.race([red, lenta.then((c) => c || red)]);
  } catch (err) {
    const c = (await cache.match(r, opciones)) || (r.mode === 'navigate' ? await cache.match('./') : null);
    if (c) return c;
    throw err;
  }
}

self.addEventListener('fetch', (e) => {
  const r = e.request;
  const url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/v1/')) return;
  e.respondWith(responder(r));
});
