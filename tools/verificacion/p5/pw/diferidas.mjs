// Portada al revelarse y después de las texturas y modelos diferidos (lona, madera, corteza, gazanias, mesa),
// y el sy de la cámara de portada (para el encaje del póster). Uso: node diferidas.mjs <carpeta> <ancho>x<alto>[:query] …
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire((process.env.AQF_PLAYWRIGHT || '/opt/node-tools').replace(/\/?$/, '/'));
const { chromium } = require('playwright');
const DIR = process.argv[2];
fs.mkdirSync(DIR, { recursive: true });
const casos = process.argv.slice(3);
const t0 = Date.now();
const L = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const caso of casos) {
  const [tam, q = ''] = caso.split(':');
  const [W, H] = tam.split('x').map(Number);
  const movil = W < 768;
  const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: movil, hasTouch: movil, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  await page.goto('http://127.0.0.1:8000/05-tu-primer-chapuzon/?limpio&debug&t=5' + q, { waitUntil: 'load', timeout: 120000 });
  const r = await page.evaluate(async () => {
    await Promise.race([window.AQF3D.listoPromesa, new Promise((r) => setTimeout(r, 150000))]);
    const S = window.AQF_P5;
    if (S.gobernador) S.gobernador.registrar = () => {};
    const foto = () => new Promise((res) => {
      const p = S.post, lienzo = S.renderer.domElement;
      if (!p) { S.renderer.render(S.scene, S.camera); res(lienzo.toDataURL('image/png')); return; }
      const orig = p.render;
      p.render = function (dt) { orig.call(p, dt); p.render = orig; res(lienzo.toDataURL('image/png')); };
      S.sucio = true; S.geoSucia = true; S.despertar();
    });
    const u = S.pbrU;
    const estado = () => ({ lona: u.lona && +u.lona.uPUsa.value.toFixed(3), madera: u.madera && +u.madera.uPUsa.value.toFixed(3),
      gazanias: !!(S.atrezo && S.atrezo.gazanias.children.length), diferidas: S.marcas && S.marcas.diferidas });
    const antes = estado();
    const a = await foto();
    const tras = estado();
    if (S.cargarDiferidas) await S.cargarDiferidas();
    await new Promise((r) => setTimeout(r, 2500));
    const b2 = await foto();
    const h = S.hueco;
    return { antes, tras, despues: estado(), a, b: b2, nivel: S.nivel, dpr: S.dpr, rA: { fov: S.rA.fov, sx: S.rA.sx, sy: S.rA.sy },
      hueco: { textoBottom: h.textoBottom, H: h.H, W: h.W }, aspect: S.camera.aspect };
  });
  const n = W + 'x' + H + (q ? '-' + q.replace(/[^a-z0-9]+/gi, '') : '');
  fs.writeFileSync(DIR + '/' + n + '-a.png', Buffer.from(r.a.split(',')[1], 'base64'));
  fs.writeFileSync(DIR + '/' + n + '-b.png', Buffer.from(r.b.split(',')[1], 'base64'));
  delete r.a; delete r.b;
  L(n, r, 'errores', errores);
  await ctx.close();
}
await b.close();
console.log('FIN-DIFERIDAS');
