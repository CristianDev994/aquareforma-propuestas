// Pérdida y restauración del contexto WebGL en cualquier página con el núcleo (propuestas 1, 3 y 5).
// Pierde el contexto del lienzo 3D con WEBGL_lose_context, lo restaura y compara la luminancia media del
// lienzo antes de perderlo y unos segundos después de restaurarlo. Cuenta las llamadas de dibujo y de
// requestAnimationFrame (envueltas con un script de inicio): no depende de ningún objeto propio de la página.
//
// Uso (desde la raíz del repo, con el servidor 8000 y el cerrojo de Chrome):
//   flock -w 3600 /tmp/aqf-chrome.lock timeout 900 node tools/verificacion/nucleo/contexto.mjs <url> [selector] [ancho] > salida.json
//   Sin selector, elige el lienzo visible más grande que tenga contexto WebGL. Ancho por defecto: 1440
//   (menos de 768 = móvil con táctil, alto 844). Capturas en $SAL (por defecto /tmp/aqf-bloc/nucleo/contexto),
//   con el nombre de la carpeta de la página o el de $ETIQUETA.
//   Playwright se busca en $AQF_PLAYWRIGHT (por defecto /opt/node-tools, la carpeta de la imagen de la nube).
// Ejemplos:
//   P1: "http://127.0.0.1:8000/01-bajo-el-agua/?calidad=alta&t=7.3&limpio" '#agua-lienzo-3d'
//   P3: "http://127.0.0.1:8000/03-del-plano-a-tu-casa/?calidad=alta&t=8&modo=terminado&limpio" '#maqueta'
//   P5: "http://127.0.0.1:8000/05-tu-primer-chapuzon/?calidad=alta&t=5&limpio" '[data-escenario] canvas.escenario-lienzo'
// Lectura: «despues.luma» debe parecerse a «antes.luma» (la diferencia relativa sale en «cambioLuma»); si cae
// mucho (cielo o reflejos negros) la escena no se ha rehecho bien. «restaurar.dibujos» > 0 dice que volvió a pintar.
// «errores» y «avisos» (sin «INVALID_OPERATION») deben salir vacíos. Mira además las tres capturas.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire((process.env.AQF_PLAYWRIGHT || '/opt/node-tools').replace(/\/?$/, '/'));
const { chromium } = require('playwright');
const [url, selector = '', anchoTxt = '1440'] = process.argv.slice(2);
if (!url) { console.error('Uso: node contexto.mjs <url> [selector] [ancho]'); process.exit(2); }
const ancho = Number(anchoTxt) || 1440, movil = ancho < 768;
const SAL = process.env.SAL || '/tmp/aqf-bloc/nucleo/contexto';
const etiqueta = (process.env.ETIQUETA || (new URL(url).pathname.split('/').filter(Boolean)[0] || 'pagina')) + '-' + ancho;
fs.mkdirSync(SAL, { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: ancho, height: movil ? 844 : 900 }, isMobile: movil, hasTouch: movil });
const page = await ctx.newPage();
const log = { errores: [], avisos: [], excepciones: [], fallos: [] };
page.on('console', (m) => {
  const t = m.text().slice(0, 240);
  if (m.type() === 'error') log.errores.push(t);
  // Los de WebGL («WebGL: INVALID_OPERATION: …») llegan como avisos. «GPU stall due to ReadPixels» es de la captura.
  else if (m.type() === 'warning' && !/GPU stall due to ReadPixels/.test(t) && log.avisos.length < 50) log.avisos.push(t);
});
page.on('pageerror', (e) => log.excepciones.push(String(e).slice(0, 240)));
page.on('requestfailed', (r) => log.fallos.push(r.url() + ' ' + (r.failure() && r.failure().errorText)));
await page.addInitScript(() => {
  const C = window.__aqfCtx = { dibujos: 0, raf: 0, lienzos: [] };
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (tipo, ...resto) {
    const r = getContext.call(this, tipo, ...resto);
    if (r && /webgl/i.test(String(tipo)) && !C.lienzos.includes(this)) C.lienzos.push(this);
    return r;
  };
  for (const P of [window.WebGL2RenderingContext, window.WebGLRenderingContext].filter(Boolean).map((k) => k.prototype)) {
    for (const m of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) {
      const o = P[m]; if (typeof o !== 'function') continue;
      P[m] = function (...a) { C.dibujos++; return o.apply(this, a); };
    }
  }
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => { C.raf++; cb(t); });
});

const esperarListo = (ms) => page.evaluate((ms) => (window.AQF3D && window.AQF3D.listoPromesa
  ? Promise.race([window.AQF3D.listoPromesa, new Promise((r) => setTimeout(() => r('tiempo agotado'), ms))]) : 'sin AQF3D'), ms);
const contar = (ms) => page.evaluate(async (ms) => {
  const C = window.__aqfCtx, d0 = C.dibujos, r0 = C.raf;
  await new Promise((r) => setTimeout(r, ms));
  return { ms, dibujos: C.dibujos - d0, raf: C.raf - r0 };
}, ms);
// Luminancia media (Rec. 709, 0-255) de la parte visible del lienzo, calculada en la propia página con un lienzo
// 2D. Se recorta la captura de la ventana (no locator.screenshot, que espera a que el elemento esté quieto y en la
// propuesta 1 no lo está nunca).
const luma = async (nombre) => {
  const clip = await page.evaluate(() => {
    const r = document.querySelector('[data-aqf-contexto]').getBoundingClientRect();
    const x = Math.max(0, r.left), y = Math.max(0, r.top);
    return { x, y, width: Math.max(1, Math.min(innerWidth, r.right) - x), height: Math.max(1, Math.min(innerHeight, r.bottom) - y) };
  });
  const png = await page.screenshot({ type: 'png', clip, timeout: 120000 });
  await page.screenshot({ path: path.join(SAL, `${etiqueta}-${nombre}.jpg`), type: 'jpeg', quality: 85, timeout: 120000 });
  return page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let s = 0, n = 0;
    for (let i = 0; i < d.length; i += 4 * 5) { s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n++; }
    return +(s / n).toFixed(1);
  }, png.toString('base64'));
};

const R = { url, selector: selector || '(automático)', ancho };
try {
  await page.goto(url, { waitUntil: 'load' });
  R.listo = await esperarListo(120000);
  await page.waitForTimeout(3000);
  R.lienzo = await page.evaluate((sel) => {
    const C = window.__aqfCtx;
    const visible = (c) => { const r = c.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(c).display !== 'none'; };
    const area = (c) => { const r = c.getBoundingClientRect(); return r.width * r.height; };
    const c = sel ? document.querySelector(sel) : C.lienzos.filter(visible).sort((a, b) => area(b) - area(a))[0];
    if (!c) return null;
    c.setAttribute('data-aqf-contexto', '1');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    window.__aqfGl = gl; window.__aqfExt = gl && gl.getExtension('WEBGL_lose_context');
    window.__aqfEventos = [];
    for (const ev of ['webglcontextlost', 'webglcontextrestored']) {
      // se registra después que los de la página: defaultPrevented dice si la página pidió poder restaurarlo
      c.addEventListener(ev, (e) => window.__aqfEventos.push({ tipo: e.type, defaultPrevented: e.defaultPrevented, t: Math.round(performance.now()) }));
    }
    return { id: c.id, clase: c.className, w: c.width, h: c.height, webgl2: typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext,
      extension: !!window.__aqfExt, lienzosWebGL: C.lienzos.length };
  }, selector);
  if (!R.lienzo || !R.lienzo.extension) throw new Error('No hay lienzo WebGL con WEBGL_lose_context' + (selector ? ` para «${selector}»` : ''));
  R.antes = { luma: await luma('1-antes'), ...(await contar(3000)) };
  R.perder = await page.evaluate(async () => {
    window.__aqfExt.loseContext();
    await new Promise((r) => setTimeout(r, 1500));
    return { perdido: window.__aqfGl.isContextLost(), claseHtml: document.documentElement.className };
  });
  await page.screenshot({ path: path.join(SAL, `${etiqueta}-2-perdido.jpg`), type: 'jpeg', quality: 85, timeout: 120000 });
  R.restaurar = await page.evaluate(async () => {
    const C = window.__aqfCtx, d0 = C.dibujos, t0 = performance.now();
    window.__aqfExt.restoreContext();
    while (performance.now() - t0 < 60000) {
      await new Promise((r) => setTimeout(r, 500));
      if (C.dibujos > d0 && !window.__aqfGl.isContextLost()) break;
    }
    return { perdido: window.__aqfGl.isContextLost(), dibujos: C.dibujos - d0, msHastaPintar: Math.round(performance.now() - t0), claseHtml: document.documentElement.className };
  });
  await page.waitForTimeout(3000);
  R.despues = { luma: await luma('3-despues'), ...(await contar(3000)) };
  R.eventos = await page.evaluate(() => window.__aqfEventos);
  R.cambioLuma = R.antes.luma ? +((R.despues.luma - R.antes.luma) / R.antes.luma).toFixed(3) : null;
} catch (e) {
  R.error = String(e && e.message || e).slice(0, 300);
}
R.capturas = path.join(SAL, `${etiqueta}-{1-antes,2-perdido,3-despues}.jpg`);
Object.assign(R, log);
await browser.close();
console.log(JSON.stringify(R, null, 1));
