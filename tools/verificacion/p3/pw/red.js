// red.js — peso descargado (bytes por la red, CDP encodedDataLength) y primer pintado / LCP, v1 frente a la actual,
// por nivel. node red.js > salida/red.txt
const { lanzar, vista, vigilar, esperarListo, dormir, guardar } = require('./comun');
const fs = require('fs'), zlib = require('zlib'), path = require('path');
const RAIZ = '/home/user/aquareforma-propuestas';
const V1 = 'http://127.0.0.1:8001/03-del-plano-a-tu-casa/', AC = 'http://127.0.0.1:8000/03-del-plano-a-tu-casa/';
const CASOS = [
  ['escritorio v1', V1, 1440], ['escritorio nivel 1 (auto, software)', AC, 1440], ['escritorio nivel 2', AC + '?calidad=media', 1440],
  ['escritorio nivel 3', AC + '?calidad=alta', 1440], ['escritorio nivel 0', AC + '?nivel=0', 1440],
  ['movil v1', V1, 390], ['movil auto (software)', AC, 390], ['movil nivel 2', AC + '?calidad=media', 390], ['movil nivel 0', AC + '?nivel=0', 390]
];
const INIT = `(() => {
  window.__pin = { fcp: null, lcp: null, lcpEl: null, is3d: null };
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__pin.fcp = e.startTime; }).observe({ type: 'paint', buffered: true });
    new PerformanceObserver((l) => { const e = l.getEntries().at(-1); if (e) { window.__pin.lcp = e.startTime; const el = e.element; window.__pin.lcpEl = el ? (el.tagName + '.' + (el.className || '')).slice(0, 60) : e.url; } }).observe({ type: 'largest-contentful-paint', buffered: true });
  } catch (e) {}
  const mira = () => { const s = document.querySelector('.stage'); if (!s) return requestAnimationFrame(mira);
    new MutationObserver(() => { if (window.__pin.is3d === null && s.classList.contains('is-3d')) window.__pin.is3d = performance.now(); }).observe(s, { attributes: true, attributeFilter: ['class'] }); };
  document.addEventListener('DOMContentLoaded', mira);
})();`;
function gz(ruta) { try { return zlib.gzipSync(fs.readFileSync(ruta), { level: 6 }).length; } catch (e) { return null; } }
(async () => {
  const b = await lanzar();
  const resumen = [];
  for (const [nombre, url, ancho] of CASOS) {
    const ctx = await b.newContext(vista(ancho));
    await ctx.addInitScript(INIT);
    const page = await ctx.newPage();
    const reg = vigilar(page, nombre);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    const req = new Map();
    cdp.on('Network.responseReceived', (p) => req.set(p.requestId, { url: p.response.url, mime: p.response.mimeType, tipo: p.type, bytes: 0 }));
    cdp.on('Network.loadingFinished', (p) => { const q = req.get(p.requestId); if (q) q.bytes = p.encodedDataLength; });
    const t0 = Date.now();
    await page.goto(url, { waitUntil: 'load', timeout: 120000 });
    const listo = await esperarListo(page, 150000).catch((e) => 'error ' + e);
    if (!/^http:\/\/127.0.0.1:8000/.test(url) || listo === 'sin 3D común') await dormir(12000); else await dormir(4000);
    try { await page.waitForLoadState('networkidle', { timeout: 20000 }); } catch (e) {}
    const pin = await page.evaluate(() => window.__pin);
    const lista = [...req.values()];
    let total = 0, local = 0, localGz = 0, porTipo = {}, tresD = 0, tresDGz = 0;
    const filas = [];
    for (const q of lista) {
      total += q.bytes;
      const u = new URL(q.url);
      let gzEst = q.bytes;
      if (/^127\.0\.0\.1/.test(u.host)) {
        local += q.bytes;
        const ruta = path.join(RAIZ, decodeURIComponent(u.pathname).replace(/\/$/, '/index.html'));
        if (/\.(js|mjs|css|html|json|svg)$/.test(ruta)) gzEst = gz(ruta) ?? q.bytes;
        localGz += gzEst;
        if (/vendor\/|assets\/3d\/|maqueta|\/img\/respaldo/.test(u.pathname)) { tresD += q.bytes; tresDGz += gzEst; }
      } else if (/jsdelivr/.test(u.host)) { tresD += q.bytes; tresDGz += q.bytes; }
      const k = q.tipo || 'otro'; porTipo[k] = (porTipo[k] || 0) + q.bytes;
      filas.push([q.bytes, gzEst, q.url.replace(/^http:\/\/127\.0\.0\.1:800\d/, '')]);
    }
    filas.sort((a, b) => b[0] - a[0]);
    const r = { nombre, url, ancho, listo: typeof listo === 'object' ? listo : String(listo), segundos: (Date.now() - t0) / 1000,
      peticiones: lista.length, totalKB: Math.round(total / 1024), localKB: Math.round(local / 1024), localGzipKB: Math.round(localGz / 1024),
      tresD_KB: Math.round(tresD / 1024), tresD_GzipKB: Math.round(tresDGz / 1024), porTipoKB: Object.fromEntries(Object.entries(porTipo).map(([k, v]) => [k, Math.round(v / 1024)])),
      fcp: pin && pin.fcp, lcp: pin && pin.lcp, lcpEl: pin && pin.lcpEl, is3d: pin && pin.is3d,
      mayores: filas.slice(0, 40).map(([b, g, u]) => `${Math.round(b / 1024)} KB (gz ${Math.round(g / 1024)}) ${u.slice(0, 110)}`),
      consola: reg.consola, excepciones: reg.excepciones, fallidas: reg.fallidas, http: reg.http };
    resumen.push(r);
    console.log(`== ${nombre}: ${r.peticiones} peticiones, total ${r.totalKB} KB (local ${r.localKB} KB, con gzip ≈ ${r.localGzipKB} KB), 3D ${r.tresD_KB} KB (gzip ≈ ${r.tresD_GzipKB} KB) · FCP ${Math.round(r.fcp)} ms · LCP ${Math.round(r.lcp)} ms (${r.lcpEl}) · is-3d ${r.is3d && Math.round(r.is3d)} ms · listo ${JSON.stringify(r.listo).slice(0, 160)}`);
    console.log('   por tipo:', JSON.stringify(r.porTipoKB), '| errores:', r.consola.length, r.excepciones.length, r.fallidas.length, r.http.length);
    await ctx.close();
    guardar('red.json', resumen);
  }
  await b.close();
})().catch((e) => { console.error('FALLO', e); process.exit(1); });
