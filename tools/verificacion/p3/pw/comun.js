// comun.js — utilidades de Playwright para la revisión técnica de la P3 (mismas banderas que qa-shot.mjs)
// Playwright: el del entorno (NODE_PATH) o el de la carpeta $AQF_PLAYWRIGHT (por defecto /opt/node-tools, la de la
// imagen de la nube). Chrome: $CHROME_PATH. Salida: $SALIDA (por defecto /tmp/aqf-bloc/p03/pw).
let pw;
try { pw = require('playwright'); } catch (e) { pw = require(require('path').join(process.env.AQF_PLAYWRIGHT || '/opt/node-tools', 'node_modules', 'playwright')); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const SALIDA = process.env.SALIDA || '/tmp/aqf-bloc/p03/pw';
fs.mkdirSync(SALIDA, { recursive: true });
async function lanzar() {
  const proxy = process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
  return chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
      '--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'],
    proxy: proxy ? { server: proxy, bypass: '127.0.0.1,localhost' } : undefined
  });
}
function vista(ancho, extra = {}) {
  const movil = ancho < 768;
  return Object.assign({ viewport: { width: ancho, height: movil ? 844 : 900 }, deviceScaleFactor: 1, isMobile: movil, hasTouch: movil }, extra);
}
// Registro de consola, excepciones y red de una página
function vigilar(page, nombre) {
  const r = { nombre, consola: [], excepciones: [], fallidas: [], http: [] };
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) r.consola.push(m.type() + ': ' + m.text().slice(0, 300)); });
  page.on('pageerror', (e) => r.excepciones.push(String(e).slice(0, 300)));
  page.on('requestfailed', (q) => { const f = q.failure(); if (f && /ERR_ABORTED/.test(f.errorText)) return; r.fallidas.push(q.url().slice(0, 200) + ' · ' + (f && f.errorText)); });
  page.on('response', (s) => { if (s.status() >= 400) r.http.push(s.status() + ' ' + s.url().slice(0, 200)); });
  return r;
}
// Espera al «listo» del 3D (o al respaldo) como tools/nube/esperar-3d.js
async function esperarListo(page, tope = 150000) {
  return page.evaluate(async (tope) => {
    const lim = new Promise((r) => setTimeout(() => r('tiempo agotado'), tope));
    const listo = !window.AQF3D ? Promise.resolve('sin 3D común') : (window.AQF3D.listoPromesa || new Promise((r) => addEventListener('aqf3d:listo', (e) => r(e.detail), { once: true })));
    const res = await Promise.race([listo, lim]);
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return res;
  }, tope);
}
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
function guardar(nombre, datos) { fs.writeFileSync(path.join(SALIDA, nombre), JSON.stringify(datos, null, 2)); }
module.exports = { lanzar, vista, vigilar, esperarListo, dormir, guardar, SALIDA };
