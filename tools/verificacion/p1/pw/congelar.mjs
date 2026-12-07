// Revisión técnica P1: simula un fotograma del agua que llega tarde al scroll. Con el agua al día en y0, se
// congela el lienzo (Agua.frame no pinta), se baja «salto» px y se captura: el DOM ya se ha movido y el lienzo
// enseña el fotograma de antes, como en un scroll rápido con un cuadro de retraso. Luego se descongela.
// Uso: node congelar.mjs <ancho> [movil] <salto>
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire((process.env.AQF_PLAYWRIGHT || '/opt/node-tools').replace(/\/?$/, '/'));
const { chromium } = require('playwright');
const args = process.argv.slice(2);
const ancho = Number(args[0]), movil = args.includes('movil'), salto = Number(args[args.length - 1]) || 120;
const SAL = '/tmp/aqf-bloc/p01/revision/congelar';
fs.mkdirSync(SAL, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: ancho, height: movil ? 844 : 900 }, deviceScaleFactor: 1, isMobile: movil, hasTouch: movil });
const page = await ctx.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e)));
const out = [];
for (const [nivel, q] of [['n3', '?calidad=alta&t=7.3&limpio'], ['n1', '?nivel=1&t=7.3&limpio']]) {
  await page.goto('http://127.0.0.1:8000/01-bajo-el-agua/' + q, { waitUntil: 'load' });
  await page.evaluate(() => (window.AQF3D ? Promise.race([window.AQF3D.listoPromesa, new Promise((r) => setTimeout(r, 120000))]) : null));
  await page.waitForTimeout(2000);
  const y0 = await page.evaluate(() => { const s = document.getElementById('piscinas'); return Math.round(s.getBoundingClientRect().top + scrollY - innerHeight * 0.45); });
  const esperar = (n) => page.evaluate(async (n) => {
    const A = window.Agua, n3 = A && A._nivel3;
    if (!n3) { await new Promise((r) => setTimeout(r, 1500)); return -1; }
    const f0 = n3.info().fotogramas, t0 = performance.now();
    while (performance.now() - t0 < 40000 && n3.info().fotogramas < f0 + n) await new Promise((r) => setTimeout(r, 100));
    return n3.info().fotogramas - f0;
  }, n);
  await page.evaluate((y) => window.scrollTo(0, y), y0);
  await esperar(3);
  await page.screenshot({ path: `${SAL}/${nivel}-${ancho}-A-al-dia.jpg`, type: 'jpeg', quality: 82 });
  await page.evaluate(() => { const A = window.Agua; A.__f = A.frame; A.frame = function () {}; });
  await page.evaluate((y) => window.scrollTo(0, y), y0 + salto);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SAL}/${nivel}-${ancho}-B-${salto}px-tarde.jpg`, type: 'jpeg', quality: 82 });
  // primera línea de texto de la sección y luminancia bajo ella en la captura B
  const texto = await page.evaluate(() => { const s = document.getElementById('piscinas'); const h = s.querySelector('h2, .titulo'); const r = h.getBoundingClientRect(); const rs = s.getBoundingClientRect(); return { tituloTop: Math.round(r.top), seccionTop: Math.round(rs.top), texto: h.textContent.trim().slice(0, 40) }; });
  await page.evaluate(() => { const A = window.Agua; A.frame = A.__f; delete A.__f; });
  await esperar(3);
  await page.screenshot({ path: `${SAL}/${nivel}-${ancho}-C-al-dia.jpg`, type: 'jpeg', quality: 82 });
  out.push({ nivel, ancho, y0, salto, ...texto });
}
console.log(JSON.stringify({ out, errores }, null, 1));
await browser.close();
