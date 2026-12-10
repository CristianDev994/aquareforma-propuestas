// El póster tal como lo pinta la página (?sin3d: sin escena encima) a varios tamaños de ventana, con y sin texto.
// Uso: node poster-tam.mjs <carpeta> <ancho>x<alto>[r] …   (r: movimiento reducido)
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire((process.env.AQF_PLAYWRIGHT || '/opt/node-tools').replace(/\/?$/, '/'));
const { chromium } = require('playwright');
const DIR = process.argv[2];
fs.mkdirSync(DIR, { recursive: true });
const b = await chromium.launch();
for (const caso of process.argv.slice(3)) {
  const rm = caso.endsWith('r');
  const [W, H] = caso.replace(/r$/, '').split('x').map(Number);
  const movil = W < 768;
  const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: movil, hasTouch: movil, deviceScaleFactor: 1, reducedMotion: rm ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  await page.goto('http://127.0.0.1:8000/05-tu-primer-chapuzon/?limpio&sin3d', { waitUntil: 'load', timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  const info = await page.evaluate(() => {
    const f = document.querySelector('.escenario-foto'), e = document.querySelector('[data-escenario]');
    const t = document.querySelector('.portada-texto, .portada h1');
    const r = e.getBoundingClientRect(), cs = getComputedStyle(f);
    return { src: f.currentSrc.split('/').pop(), nat: [f.naturalWidth, f.naturalHeight], escenario: [r.width, r.height], pos: cs.objectPosition,
      html: document.documentElement.className };
  });
  const n = W + 'x' + H + (rm ? 'r' : '');
  await page.screenshot({ path: DIR + '/' + n + '.png' });
  await page.addStyleTag({ content: '.portada *, .cabecera, .barra-movil, .escenario-rotulo { visibility: hidden !important; }' });
  await page.waitForTimeout(100);
  await page.screenshot({ path: DIR + '/' + n + '-sin.png' });
  console.log(n, JSON.stringify(info), 'errores', JSON.stringify(errores));
  await ctx.close();
}
await b.close();
console.log('FIN-POSTERTAM');
