// Revisión técnica P1: contratos de window.Agua, relevo, bucle rAF único, info del motor.
// Uso: node contratos.mjs <url> <ancho> [movil]
import { createRequire } from 'node:module';
const require = createRequire((process.env.AQF_PLAYWRIGHT || '/opt/node-tools').replace(/\/?$/, '/'));
const { chromium } = require('playwright');
const [url, anchoS, movilS] = process.argv.slice(2);
const ancho = Number(anchoS || 1440), movil = movilS === 'movil';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: ancho, height: movil ? 844 : 900 }, deviceScaleFactor: movil ? 3 : 1, isMobile: movil, hasTouch: movil });
const page = await ctx.newPage();
const consola = [], excepciones = [], fallos = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) consola.push(m.type() + ': ' + m.text().slice(0, 300)); });
page.on('pageerror', (e) => excepciones.push(String(e).slice(0, 300)));
page.on('requestfailed', (r) => fallos.push(r.url() + ' ' + (r.failure() && r.failure().errorText)));
await page.addInitScript(() => {
  window.__raf = { porFuente: {}, total: 0, activo: false };
  const orig = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = function (cb) {
    if (window.__raf.activo) {
      const pila = (new Error().stack || '').split('\n').slice(2).find((l) => /\.js|\.mjs/.test(l)) || '?';
      const m = pila.match(/\/([^/]+\.m?js):(\d+)/);
      const k = m ? m[1] + ':' + m[2] : pila.trim().slice(0, 80);
      window.__raf.porFuente[k] = (window.__raf.porFuente[k] || 0) + 1;
      window.__raf.total++;
    }
    return orig(cb);
  };
  document.addEventListener('DOMContentLoaded', () => {
    window.__aguaInicial = window.Agua;
    window.__metodosIniciales = {};
    if (window.Agua) for (const k of Object.keys(window.Agua)) if (typeof window.Agua[k] === 'function') window.__metodosIniciales[k] = window.Agua[k];
  });
});
const t0 = Date.now();
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
const listo = await page.evaluate(() => Promise.race([window.AQF3D.listoPromesa.then((d) => d), new Promise((r) => setTimeout(() => r('tiempo agotado'), 150000))]));
const tListo = Date.now() - t0;
// espera al final del fundido (1,25 s) por si acaso
await page.waitForTimeout(2500);
const r = await page.evaluate(async () => {
  const A = window.Agua, ini = window.__metodosIniciales || {};
  const fns = Object.keys(A).filter((k) => typeof A[k] === 'function').sort();
  const sustituidos = Object.keys(ini).filter((k) => A[k] !== ini[k]).sort();
  const iguales = Object.keys(ini).filter((k) => A[k] === ini[k]).sort();
  const n1 = A._nivel1;
  const viejo = document.getElementById('agua-lienzo'), nuevo = document.getElementById('agua-lienzo-3d');
  const info = A._nivel3 && A._nivel3.info ? A._nivel3.info() : null;
  // gota + ondaEn
  const w = innerWidth, h = innerHeight;
  const antes = A.ondaEn(w * 0.6, h * 0.5);
  A.gota(w * 0.6, h * 0.5, 1.2);
  const despues = A.ondaEn(w * 0.6, h * 0.5);
  let cap = null;
  try { cap = A.captura({ t: 7.3, scrollY: scrollY, prof: 0, luz: 1, orillas: [], medir: false, ahoraMs: performance.now() }, 'image/jpeg', 0.5); } catch (e) { cap = 'ERROR ' + e.message; }
  // rAF: cuántos callers distintos en 3 s
  window.__raf.porFuente = {}; window.__raf.total = 0; window.__raf.activo = true;
  await new Promise((res) => setTimeout(res, 3000));
  window.__raf.activo = false;
  const canvases = [...document.querySelectorAll('canvas')].map((c) => ({ id: c.id, w: c.width, h: c.height, cssW: c.clientWidth, cssH: c.clientHeight,
    display: getComputedStyle(c).display, opacidad: getComputedStyle(c).opacity, clases: c.className, ariaOculto: !!c.closest('[aria-hidden="true"]') }));
  return {
    mismoObjeto: window.Agua === window.__aguaInicial, ok: A.ok, funciones: fns, sustituidos, iguales,
    tieneNivel3: !!A._nivel3, viejoContextoPerdido: n1 && n1.gl ? n1.gl.isContextLost() : null,
    viejoDisplay: viejo ? getComputedStyle(viejo).display : null, nuevo: !!nuevo,
    claseHtml: document.documentElement.className, three: window.__THREE__ || null,
    ondaEn: { antes, despues }, captura: typeof cap === 'string' ? cap.slice(0, 30) + '… (' + cap.length + ' car.)' : cap,
    raf: window.__raf, canvases, info, dpr: devicePixelRatio, h1: document.querySelectorAll('h1').length,
    estadoListo: window.AQF3D && window.AQF3D.estado
  };
});
console.log(JSON.stringify({ url, ancho, movil, tListoMs: tListo, listo, ...r, consola, excepciones, fallos }, null, 1));
await browser.close();
