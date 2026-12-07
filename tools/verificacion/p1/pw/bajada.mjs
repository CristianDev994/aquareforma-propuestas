// Revisión técnica P1: el último escalón del gobernador (vuelta al nivel 1) con ?recortes=N.
// Uso: node bajada.mjs > salida.json   (captura en /tmp/aqf-bloc/p01/revision/extra/bajada-10.jpg)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire((process.env.AQF_PLAYWRIGHT || '/opt/node-tools').replace(/\/?$/, '/'));
const { chromium } = require('playwright');
const SAL = '/tmp/aqf-bloc/p01/revision/extra';
fs.mkdirSync(SAL, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const log = { excepciones: [], errores: [], avisos: [] };
page.on('pageerror', (e) => log.excepciones.push(String(e).slice(0, 240)));
page.on('console', (m) => { if (m.type() === 'error') log.errores.push(m.text().slice(0, 240)); else if (m.type() === 'warning') log.avisos.push(m.text().slice(0, 160)); });
const res = {};
for (const n of [10]) {
  await page.goto(`http://127.0.0.1:8000/01-bajo-el-agua/?calidad=alta&recortes=${n}&t=7.3&limpio`, { waitUntil: 'load' });
  const listo = await page.evaluate(() => (window.AQF3D ? Promise.race([window.AQF3D.listoPromesa, new Promise((r) => setTimeout(() => r('tiempo agotado'), 150000))]) : 'sin AQF3D'));
  await page.waitForTimeout(2500);
  const estado = await page.evaluate(() => ({ clase: document.documentElement.className, ok: window.Agua && window.Agua.ok, n3: !!(window.Agua && window.Agua._nivel3),
    bajada: window.Agua && window.Agua._bajada, lienzos: [...document.querySelectorAll('.agua canvas')].map((c) => ({ id: c.id, display: getComputedStyle(c).display, opacidad: getComputedStyle(c).opacity, w: c.width, h: c.height })) }));
  await page.screenshot({ path: `${SAL}/bajada-${n}.jpg`, type: 'jpeg', quality: 80 });
  res['recortes ' + n] = { listo, estado };
}
console.log(JSON.stringify({ ...res, ...log }, null, 1));
await browser.close();
