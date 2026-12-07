// Revisión técnica P1 (solo lectura del repo): pruebas sueltas de robustez, pausa, DPR e impresión.
// Uso: node extra.mjs <caso> > salida.json   (casos: sinwebgl2 sinwebgl sinthree contexto print dpr pausa rm iphone renderer)
// BASE (URL de la página) y SAL (carpeta de las capturas) se pueden cambiar con variables de entorno. Casi todos
// los casos leen window.Agua y solo valen para la propuesta 1; para la pérdida de contexto en la 3 y la 5, usa
// tools/verificacion/nucleo/contexto.mjs. El caso iphone solo lee AQF3D (el núcleo común): con BASE vale para las
// tres (probado en la 5 el 7 de diciembre: 4 núcleos → nivel 1; 6 u 8 → nivel 2).
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire((process.env.AQF_PLAYWRIGHT || '/opt/node-tools').replace(/\/?$/, '/'));
const { chromium } = require('playwright');
const caso = process.argv[2];
const BASE = process.env.BASE || 'http://127.0.0.1:8000/01-bajo-el-agua/';
const SAL = process.env.SAL || '/tmp/aqf-bloc/p01/revision/extra';
fs.mkdirSync(SAL, { recursive: true });
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

async function abrir({ ancho = 1440, alto = 900, dpr = 1, movil = false, reducido = false, ua = null, init = null } = {}) {
  const browser = await chromium.launch({ args: ARGS });
  const ctx = await browser.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: dpr, isMobile: movil, hasTouch: movil,
    reducedMotion: reducido ? 'reduce' : 'no-preference', ...(ua ? { userAgent: ua } : {}) });
  const page = await ctx.newPage();
  const log = { errores: [], avisos: [], excepciones: [], fallos: [], peticiones3d: [] };
  page.on('console', (m) => { if (m.type() === 'error') log.errores.push(m.text().slice(0, 240)); else if (m.type() === 'warning') log.avisos.push(m.text().slice(0, 160)); });
  page.on('pageerror', (e) => log.excepciones.push(String(e).slice(0, 240)));
  page.on('requestfailed', (r) => log.fallos.push(r.url().replace('http://127.0.0.1:8000', '') + ' ' + (r.failure() && r.failure().errorText)));
  page.on('request', (r) => { const u = r.url(); if (/vendor\/|assets\/3d\/(nucleo3d|hdri|ruido)|js\/agua3d\//.test(u)) log.peticiones3d.push(u.replace('http://127.0.0.1:8000', '')); });
  await page.addInitScript(() => {
    window.__raf = { n: 0, activo: false, fuentes: {} };
    const orig = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = function (cb) {
      if (window.__raf.activo) {
        window.__raf.n++;
        const l = (new Error().stack || '').split('\n').slice(2).find((x) => /\.m?js/.test(x)) || '?';
        const m = l.match(/\/([^/]+\.m?js):(\d+)/); const k = m ? m[1] + ':' + m[2] : '?';
        window.__raf.fuentes[k] = (window.__raf.fuentes[k] || 0) + 1;
      }
      return orig(cb);
    };
  });
  if (init) await page.addInitScript(init);
  return { browser, ctx, page, log };
}
const esperarListo = (page, ms = 120000) => page.evaluate((ms) => (window.AQF3D && window.AQF3D.listoPromesa
  ? Promise.race([window.AQF3D.listoPromesa, new Promise((r) => setTimeout(() => r('tiempo agotado'), ms))]) : 'sin AQF3D'), ms);
const estado = (page) => page.evaluate(() => ({
  clase: document.documentElement.className, ok: window.Agua && window.Agua.ok, n3: !!(window.Agua && window.Agua._nivel3),
  aqf: window.AQF3D && window.AQF3D.estado,
  lienzos: [...document.querySelectorAll('canvas')].map((c) => ({ id: c.id, w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight, display: getComputedStyle(c).display, op: getComputedStyle(c).opacity })),
  info: window.Agua && window.Agua._nivel3 && window.Agua._nivel3.info ? (({ fotogramas, dpr, escala, modo }) => ({ fotogramas, dpr, escala, modo }))(window.Agua._nivel3.info()) : null,
}));
// Fotogramas pintados y llamadas a rAF durante ms
const contar = (page, ms) => page.evaluate(async (ms) => {
  const f0 = window.Agua && window.Agua._nivel3 ? window.Agua._nivel3.info().fotogramas : null;
  window.__raf.n = 0; window.__raf.fuentes = {}; window.__raf.activo = true;
  await new Promise((r) => setTimeout(r, ms));
  window.__raf.activo = false;
  const f1 = window.Agua && window.Agua._nivel3 ? window.Agua._nivel3.info().fotogramas : null;
  return { ms, raf: window.__raf.n, fuentes: window.__raf.fuentes, fotogramas: f1 != null ? f1 - f0 : null,
    animacionesCSS: document.getAnimations().filter((a) => a.playState === 'running').length };
}, ms);
// Luminancia media del 3D (Agua.captura) en el centro de la portada
const lumaCaptura = (page) => page.evaluate(async () => {
  const url = window.Agua.captura({ t: 7.3, scrollY: scrollY, prof: 0, luz: 1, orillas: [], medir: false, ahoraMs: performance.now() }, 'image/png');
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let s = [0, 0, 0], n = 0;
  for (let i = 0; i < d.length; i += 4 * 7) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; n++; }
  return { media: s.map((v) => +(v / n).toFixed(1)), w: img.width, h: img.height };
});

const R = { caso };
const sinCtx = (tipos) => `(() => { const o = HTMLCanvasElement.prototype.getContext; const no = ${JSON.stringify(tipos)};
  HTMLCanvasElement.prototype.getContext = function (t, ...a) { if (no.includes(String(t).toLowerCase())) return null; return o.call(this, t, ...a); };
  if (typeof OffscreenCanvas !== 'undefined') { const oo = OffscreenCanvas.prototype.getContext; OffscreenCanvas.prototype.getContext = function (t, ...a) { if (no.includes(String(t).toLowerCase())) return null; return oo.call(this, t, ...a); }; } })();`;

if (caso === 'sinwebgl2' || caso === 'sinwebgl') {
  const tipos = caso === 'sinwebgl2' ? ['webgl2'] : ['webgl2', 'webgl', 'experimental-webgl'];
  for (const q of ['?limpio', '?calidad=alta&limpio']) {
    for (const [ancho, alto, movil] of [[1440, 900, false], [390, 844, true]]) {
      const { browser, page, log } = await abrir({ ancho, alto, movil, init: sinCtx(tipos) });
      await page.goto(BASE + q, { waitUntil: 'load' });
      const listo = await esperarListo(page, 60000);
      await page.waitForTimeout(1500);
      const e = await estado(page);
      const fondo = await page.evaluate(() => { const a = document.querySelector('.agua'); const cs = a && getComputedStyle(a); return a ? { bg: cs.backgroundImage.slice(0, 160), display: cs.display } : null; });
      if (q === '?limpio') await page.screenshot({ path: `${SAL}/${caso}-${ancho}.jpg`, quality: 80, type: 'jpeg' });
      R[q + ' ' + ancho] = { listo, ...e, fondo, ...log };
      await browser.close();
    }
  }
} else if (caso === 'sinthree') {
  const { browser, page, log } = await abrir();
  await page.route('**/three.module.min.js', (r) => r.abort('failed'));
  await page.goto(BASE + '?calidad=alta&limpio', { waitUntil: 'load' });
  const listo = await esperarListo(page, 60000);
  await page.waitForTimeout(3000);
  R.resultado = { listo, ...(await estado(page)), cuenta: await contar(page, 3000), ...log };
  await browser.close();
} else if (caso === 'contexto') {
  const { browser, page, log } = await abrir();
  await page.goto(BASE + '?calidad=alta&t=7.3&limpio', { waitUntil: 'load' });
  R.listo = await esperarListo(page);
  await page.waitForTimeout(3000);
  R.antes = { ...(await estado(page)), luma: await lumaCaptura(page) };
  await page.screenshot({ path: `${SAL}/contexto-antes.jpg`, quality: 85, type: 'jpeg' });
  R.perder = await page.evaluate(async () => {
    const c = document.getElementById('agua-lienzo-3d');
    const gl = c.getContext('webgl2'); const ext = gl && gl.getExtension('WEBGL_lose_context');
    window.__ext = ext; ext.loseContext();
    await new Promise((r) => setTimeout(r, 1500));
    return { perdido: gl.isContextLost(), clase: document.documentElement.className, ok: window.Agua.ok };
  });
  await page.screenshot({ path: `${SAL}/contexto-perdido.jpg`, quality: 85, type: 'jpeg' });
  R.restaurar = await page.evaluate(async () => {
    window.__ext.restoreContext();
    const f0 = window.Agua._nivel3.info().fotogramas, t0 = performance.now();
    while (performance.now() - t0 < 60000) {
      await new Promise((r) => setTimeout(r, 500));
      if (window.Agua._nivel3.info().fotogramas >= f0 + 4) break;
    }
    return { fotogramasNuevos: window.Agua._nivel3.info().fotogramas - f0, ms: Math.round(performance.now() - t0), clase: document.documentElement.className, ok: window.Agua.ok };
  });
  await page.waitForTimeout(2000);
  R.despues = { ...(await estado(page)), luma: await lumaCaptura(page) };
  await page.screenshot({ path: `${SAL}/contexto-despues.jpg`, quality: 85, type: 'jpeg' });
  Object.assign(R, log);
  await browser.close();
} else if (caso === 'print') {
  for (const q of ['?limpio', '?calidad=alta&t=7.3&limpio']) {
    const { browser, page, log } = await abrir();
    await page.goto(BASE + q, { waitUntil: 'load' });
    await esperarListo(page);
    await page.waitForTimeout(2000);
    await page.emulateMedia({ media: 'print' });
    await page.waitForTimeout(800);
    R[q] = await page.evaluate(() => {
      const d = (s) => { const el = document.querySelector(s); return el ? getComputedStyle(el).display + '/' + getComputedStyle(el).visibility : 'no hay'; };
      return { agua: d('.agua'), lienzo: d('#agua-lienzo'), lienzo3d: d('#agua-lienzo-3d'), mosaico: d('.hero__mosaico'), saltar: d('.saltar'),
        profundimetro: d('.profundimetro'), fondoBody: getComputedStyle(document.body).backgroundColor, colorH1: getComputedStyle(document.querySelector('h1')).color };
    });
    await page.screenshot({ path: `${SAL}/print${q.includes('alta') ? '-alta' : ''}.jpg`, quality: 80, type: 'jpeg' });
    const pdf = await page.pdf({ path: `${SAL}/print${q.includes('alta') ? '-alta' : ''}.pdf`, format: 'A4', printBackground: true });
    R[q].pdfKB = Math.round(pdf.length / 1024);
    R[q].log = log;
    await browser.close();
  }
} else if (caso === 'dpr') {
  for (const [nombre, o, q] of [
    ['movil-dpr3-alta', { ancho: 390, alto: 844, dpr: 3, movil: true }, '?calidad=alta&t=7.3&limpio'],
    ['movil-dpr3-media', { ancho: 390, alto: 844, dpr: 3, movil: true }, '?calidad=media&t=7.3&limpio'],
    ['escritorio-dpr2-alta', { ancho: 1440, alto: 900, dpr: 2 }, '?calidad=alta&t=7.3&limpio'],
    ['movil-dpr3-nivel1', { ancho: 390, alto: 844, dpr: 3, movil: true }, '?t=7.3&limpio'],
  ]) {
    const { browser, page, log } = await abrir(o);
    await page.goto(BASE + q, { waitUntil: 'load' });
    const listo = await esperarListo(page);
    await page.waitForTimeout(2500);
    const e = await estado(page);
    R[nombre] = { listo: listo && listo.estado, lienzos: e.lienzos, info: e.info, errores: log.errores, excepciones: log.excepciones };
    await browser.close();
  }
} else if (caso === 'pausa') {
  const { browser, page, log } = await abrir();
  await page.goto(BASE + '?calidad=alta&limpio', { waitUntil: 'load' });
  R.listo = await esperarListo(page);
  await page.waitForTimeout(3000);
  R.arriba = await contar(page, 5000);
  // una zona seca: ninguna .agua-sec a menos de 160 px de la ventana
  R.zonaSeca = await page.evaluate(() => {
    const secs = [...document.querySelectorAll('.agua-sec')].map((s) => { const r = s.getBoundingClientRect(); return [r.top + scrollY, r.bottom + scrollY]; });
    const H = innerHeight, M = 160;
    for (let y = 0; y < document.documentElement.scrollHeight - H; y += 50) {
      if (secs.every(([a, b]) => b < y - M || a > y + H + M)) return y;
    }
    return null;
  });
  if (R.zonaSeca != null) {
    await page.evaluate((y) => window.scrollTo(0, y), R.zonaSeca);
    await page.waitForTimeout(2500);
    R.seca = await contar(page, 5000);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(2500);
  }
  // pestaña oculta (simulada)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(1500);
  R.oculta = await contar(page, 5000);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(1500);
  R.vuelta = await contar(page, 4000);
  Object.assign(R, log);
  await browser.close();
} else if (caso === 'rm') {
  for (const q of ['?calidad=alta&limpio', '?limpio']) {
    const { browser, page, log } = await abrir({ reducido: true });
    await page.goto(BASE + q, { waitUntil: 'load' });
    const listo = await esperarListo(page);
    await page.waitForTimeout(4000);
    const quieto = await contar(page, 5000);
    await page.mouse.move(700, 450); await page.mouse.move(760, 480);
    await page.mouse.click(720, 600);
    const tras = await contar(page, 3000);
    await page.evaluate(() => window.scrollBy(0, 400));
    const scroll = await contar(page, 4000);
    const info = await page.evaluate(() => window.Agua && window.Agua._nivel3 ? (({ fotogramas, particulas, modo }) => ({ fotogramas, particulas, modo }))(window.Agua._nivel3.info()) : null);
    R[q] = { listo: listo && listo.estado, quieto, trasClicYPuntero: tras, scroll, info, ...log };
    await browser.close();
  }
} else if (caso === 'iphone') {
  const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
  for (const nucleos of [4, 6, 8]) {
    const init = `(() => {
      Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { configurable: true, get: () => ${nucleos} });
      try { delete Navigator.prototype.deviceMemory; } catch (e) {}
      Object.defineProperty(Navigator.prototype, 'deviceMemory', { configurable: true, get: () => undefined });
      for (const P of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
        const o = P.getParameter;
        P.getParameter = function (p) { if (p === 0x1F01 || p === 0x9246) return 'Apple GPU'; if (p === 0x1F00 || p === 0x9245) return 'Apple Inc.'; return o.call(this, p); };
      }
    })();`;
    const { browser, page, log } = await abrir({ ancho: 390, alto: 844, dpr: 3, movil: true, ua, init });
    await page.goto(BASE + '?limpio', { waitUntil: 'load' });
    const listo = await esperarListo(page, 90000);
    await page.waitForTimeout(1000);
    const e = await estado(page);
    R['nucleos ' + nucleos] = { listo: listo && listo.estado, clase: e.clase, n3: e.n3, peticiones3d: log.peticiones3d, excepciones: log.excepciones, errores: log.errores };
    await browser.close();
  }
} else if (caso === 'renderer') {
  const { browser, page } = await abrir();
  await page.goto(BASE + '?limpio', { waitUntil: 'load' });
  R.renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const e = gl.getExtension('WEBGL_debug_renderer_info');
    return { RENDERER: gl.getParameter(gl.RENDERER), UNMASKED: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : null, nucleos: navigator.hardwareConcurrency, memoria: navigator.deviceMemory };
  });
  await browser.close();
}
console.log(JSON.stringify(R, null, 1));
