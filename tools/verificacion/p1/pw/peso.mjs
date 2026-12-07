// Revisión técnica P1: peso descargado por nivel (suma de transferencias), primer pintado y LCP,
// y cuándo empieza a bajar el 3D respecto a load. Uso: node peso.mjs <url> <ancho> [movil] [lento]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import zlib from 'node:zlib';
const require = createRequire((process.env.AQF_PLAYWRIGHT || '/opt/node-tools').replace(/\/?$/, '/'));
const { chromium } = require('playwright');
const [url, anchoS, movilS, lentoS] = process.argv.slice(2);
const ancho = Number(anchoS || 1440), movil = movilS === 'movil', lento = lentoS === 'lento';
const RAIZ = '/home/user/aquareforma-propuestas';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: ancho, height: movil ? 844 : 900 }, deviceScaleFactor: movil ? 3 : 1, isMobile: movil, hasTouch: movil });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.enable');
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
if (lento) {
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 0.75e6 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
}
const reqs = new Map();
cdp.on('Network.requestWillBeSent', (p) => { reqs.set(p.requestId, { url: p.request.url, inicio: p.timestamp, tipo: p.type }); });
cdp.on('Network.responseReceived', (p) => { const r = reqs.get(p.requestId); if (r) { r.estado = p.response.status; r.mime = p.response.mimeType; } });
cdp.on('Network.loadingFinished', (p) => { const r = reqs.get(p.requestId); if (r) { r.bytes = p.encodedDataLength; r.fin = p.timestamp; } });
cdp.on('Network.loadingFailed', (p) => { const r = reqs.get(p.requestId); if (r) { r.fallo = p.errorText; } });
await page.addInitScript(() => {
  window.__lcp = []; window.__fcp = null;
  new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lcp.push({ t: Math.round(e.startTime), el: e.element ? (e.element.tagName + (e.element.id ? '#' + e.element.id : '') + '.' + String(e.element.className).slice(0, 30)) : e.url, size: e.size }))).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (e.name === 'first-contentful-paint') window.__fcp = Math.round(e.startTime); })).observe({ type: 'paint', buffered: true });
});
const t0 = Date.now();
await page.goto(url, { waitUntil: 'load', timeout: 180000 });
const listo = await page.evaluate(() => (window.AQF3D ? Promise.race([window.AQF3D.listoPromesa.then((d) => d), new Promise((r) => setTimeout(() => r('tiempo agotado'), 170000))]) : 'sin AQF3D'));
await page.waitForTimeout(4000);
const nav = await page.evaluate(() => {
  const n = performance.getEntriesByType('navigation')[0];
  const res = performance.getEntriesByType('resource').map((e) => ({ name: e.name, start: Math.round(e.startTime), fin: Math.round(e.responseEnd) }));
  return { load: Math.round(n.loadEventEnd), dcl: Math.round(n.domContentLoadedEventEnd), fcp: window.__fcp, lcp: window.__lcp, res,
    nivel: window.AQF3D && window.AQF3D.estado, n3: !!(window.Agua && window.Agua._nivel3), clase: document.documentElement.className };
});
// clasificar
const cat = (u) => {
  if (/\/vendor\//.test(u)) return '3d-vendor';
  if (/\/assets\/3d\/(hdri|texturas|modelos|atlas)\//.test(u) || /ruido-azul/.test(u)) return '3d-recursos';
  if (/\/assets\/3d\/nucleo3d|\/js\/agua3d\//.test(u)) return '3d-codigo';
  if (/fonts\.(googleapis|gstatic)/.test(u)) return 'fuentes';
  if (/unsplash/.test(u)) return 'fotos-ejemplo';
  if (/\/img\/agua-estatica/.test(u)) return 'respaldo';
  if (/^data:/.test(u)) return 'data';
  return 'pagina';
};
const porCat = {}; let total = 0; const lista = [];
const gz = (u) => {
  try {
    const p = new URL(u); if (p.hostname !== '127.0.0.1') return null;
    let f = RAIZ + decodeURIComponent(p.pathname); if (f.endsWith('/')) f += 'index.html';
    if (!fs.existsSync(f)) return null;
    const b = fs.readFileSync(f); return /\.(js|mjs|css|html|json|svg|hdr)$/.test(f) ? zlib.gzipSync(b, { level: 6 }).length : b.length;
  } catch { return null; }
};
const inicioNav = [...reqs.values()].reduce((m, r) => Math.min(m, r.inicio), Infinity);
for (const r of reqs.values()) {
  if (/^data:/.test(r.url)) continue;
  const c = cat(r.url), b = r.bytes || 0, g = gz(r.url);
  porCat[c] = porCat[c] || { n: 0, bytes: 0, gzip: 0 };
  porCat[c].n++; porCat[c].bytes += b; porCat[c].gzip += (g ?? b);
  total += b;
  lista.push({ c, url: r.url.replace('http://127.0.0.1:8000', '').replace('http://127.0.0.1:8001', '').slice(0, 110), kb: +(b / 1024).toFixed(1), gzkb: g != null ? +(g / 1024).toFixed(1) : null, ms: Math.round((r.inicio - inicioNav) * 1000), estado: r.estado, fallo: r.fallo });
}
lista.sort((a, b) => a.ms - b.ms);
const primer3d = lista.find((x) => x.c.startsWith('3d'));
const fmt = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { n: v.n, kb: +(v.bytes / 1024).toFixed(1), gzkb: +(v.gzip / 1024).toFixed(1) }]));
console.log(JSON.stringify({ url, ancho, movil, lento, listo, tTotalMs: Date.now() - t0, load: nav.load, dcl: nav.dcl, fcp: nav.fcp, lcp: nav.lcp,
  primer3dMs: primer3d ? primer3d.ms : null, primer3d: primer3d && primer3d.url, clase: nav.clase, n3: nav.n3, estado: nav.nivel,
  totalKB: +(total / 1024).toFixed(1), porCategoria: fmt(porCat), lista }, null, 1));
await browser.close();
