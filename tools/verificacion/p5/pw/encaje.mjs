// ¿El primer fotograma de la grúa repite el recorte del póster? A cada tamaño: el póster como lo pinta la página
// (?sin3d), la escena en el arranque de la grúa (entrada 0,0001: con encaje) y en su encuadre propio (entrada 1),
// todo sin el texto. Uso: node encaje.mjs <carpeta> <ancho>x<alto> …
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire((process.env.AQF_PLAYWRIGHT || '/opt/node-tools').replace(/\/?$/, '/'));
const { chromium } = require('playwright');
const DIR = process.argv[2];
fs.mkdirSync(DIR, { recursive: true });
const OCULTAR = '.cabecera, .portada, .barra-movil, .escenario-rotulo, .propuesta-nav, [class*="velo"] { visibility: hidden !important; } .escenario::before, .escenario::after { display: none !important; }';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const caso of process.argv.slice(3)) {
  const [W, H] = caso.split('x').map(Number);
  const movil = W < 768;
  const opc = { viewport: { width: W, height: H }, isMobile: movil, hasTouch: movil, deviceScaleFactor: 1 };
  const errores = [];
  // 1) el póster
  let ctx = await b.newContext(opc), page = await ctx.newPage();
  page.on('pageerror', (e) => errores.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  await page.goto('http://127.0.0.1:8000/05-tu-primer-chapuzon/?limpio&sin3d', { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(500);
  const info = await page.evaluate(() => { const f = document.querySelector('.escenario-foto'); return { src: f.currentSrc.split('/').pop(), nat: [f.naturalWidth, f.naturalHeight], pos: getComputedStyle(f).objectPosition }; });
  await page.addStyleTag({ content: OCULTAR });
  await page.waitForTimeout(100);
  await page.screenshot({ path: `${DIR}/${caso}-poster.png` });
  await ctx.close();
  // 2) la escena: arranque de la grúa y encuadre propio
  ctx = await b.newContext(opc); page = await ctx.newPage();
  page.on('pageerror', (e) => errores.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  await page.goto('http://127.0.0.1:8000/05-tu-primer-chapuzon/?limpio&debug&calidad=alta&t=5', { waitUntil: 'load', timeout: 60000 });
  const r = await page.evaluate(async () => {
    await Promise.race([window.AQF3D.listoPromesa, new Promise((r) => setTimeout(r, 150000))]);
    const S = window.AQF_P5;
    if (S.gobernador) S.gobernador.registrar = () => {};
    await window.AQF_P5_ir({ seccion: 'portada' });
    S.entradaFija = 0.0001; S.sucio = true; S.geoSucia = true; S.despertar();
    await new Promise((r) => setTimeout(r, 2500));
    return { conPoster: S.conPoster, fov: +S.camera.fov.toFixed(3), sx: +(-S.camera.projectionMatrix.elements[8]).toFixed(4), sy: +(-S.camera.projectionMatrix.elements[9]).toFixed(4), aspect: +S.camera.aspect.toFixed(4) };
  });
  await page.addStyleTag({ content: OCULTAR });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/${caso}-grua.png` });
  const r1 = await page.evaluate(async () => {
    const S = window.AQF_P5;
    S.entradaFija = 1; S.sucio = true; S.geoSucia = true; S.despertar();
    await new Promise((r) => setTimeout(r, 2500));
    return { fov: +S.camera.fov.toFixed(3), sx: +(-S.camera.projectionMatrix.elements[8]).toFixed(4), sy: +(-S.camera.projectionMatrix.elements[9]).toFixed(4) };
  });
  await page.screenshot({ path: `${DIR}/${caso}-propio.png` });
  console.log(caso, JSON.stringify({ info, grua: r, propio: r1 }), 'errores', JSON.stringify(errores));
  await ctx.close();
}
await b.close();
console.log('FIN-ENCAJE');
