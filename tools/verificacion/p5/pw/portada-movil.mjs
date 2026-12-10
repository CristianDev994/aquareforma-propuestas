// La portada del móvil en su encuadre final (?t=5), con el texto y sin él, a varios tamaños, y con encuadres de
// prueba para AJ.portadaM (sin tocar el código: se cambian en S.AJ con ?debug antes de pintar).
// Uso: node portada-movil.mjs <carpeta> <ancho>x<alto>[/visible][+query][@nombre:json] …
//   /visible: alto que se ve al cargar en un teléfono de verdad (100svh). El lienzo mide 100lvh (la ventana con las
//   barras del navegador recogidas) y, al cargar, la de Safari tapa su parte de abajo: 390x745/664 es un iPhone 12-15
//   en Safari. Se imita con una franja gris abajo y la barra de contacto y el rótulo subidos lo mismo
//   query: se añade a la URL (p. ej. +t=64: el flotador en otro punto de su deriva; por defecto t=5)
//   json: lo que se mezcla en AJ.portadaM, p. ej. 390x844@z14:'{"tgt":[0.5,-0.3,1.4]}'; con "flot": {...}, lo que se
//   mezcla en FLOT_V (el sitio del flotador en el cuadro vertical, agua.js); con "grua": {...}, en S.GRUA (con
//   "gruaM", en S.GRUA_M: el punto bajo en vertical), y con "u": 0-1, el punto de la grúa de entrada que se pinta
//   (con el encaje del póster)
// Salida: <carpeta>/<ancho>x<alto>[-nombre].png (página) y …-lienzo.png (solo la escena), y una línea por caso.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire((process.env.AQF_PLAYWRIGHT || '/opt/node-tools').replace(/\/?$/, '/'));
const { chromium } = require('playwright');
const DIR = process.argv[2];
fs.mkdirSync(DIR, { recursive: true });
const t0 = Date.now();
const L = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const porTam = new Map();
for (const caso of process.argv.slice(3)) {
  const [tam, resto = ''] = caso.split('@');
  const i = resto.indexOf(':');
  const nombre = i < 0 ? resto : resto.slice(0, i), ajuste = i < 0 ? null : JSON.parse(resto.slice(i + 1));
  if (!porTam.has(tam)) porTam.set(tam, []);
  porTam.get(tam).push({ nombre, ajuste });
}
for (const [tam, pruebas] of porTam) {
  const [medidas, query = 't=5'] = tam.split('+');
  const [medida, vis] = medidas.split('/');
  const [W, H] = medida.split('x').map(Number);
  const tapa = vis ? H - Number(vis) : 0;
  const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  await page.goto('http://127.0.0.1:8000/05-tu-primer-chapuzon/?limpio&debug&calidad=media&' + query, { waitUntil: 'load', timeout: 120000 });
  if (tapa > 0) await page.addStyleTag({ content: '.barra-movil{bottom:' + tapa + 'px!important}' +
    '.escenario-rotulo{bottom:calc(76px + ' + tapa + 'px)!important}' +
    '.rm .escenario-rotulo{bottom:auto!important;top:' + (H - tapa - 104) + 'px!important}.sonda-libre{height:' + (H - tapa - 112) + 'px!important}' +
    'body::after{content:"";position:fixed;left:0;right:0;bottom:0;height:' + tapa + 'px;z-index:99;' +
    'background:rgba(225,228,232,.94);border-top:1px solid rgba(0,0,0,.15)}' });
  await page.evaluate(async () => {
    await Promise.race([window.AQF3D.listoPromesa, new Promise((r) => setTimeout(r, 150000))]);
    const S = window.AQF_P5;
    if (S.gobernador) S.gobernador.registrar = () => {};
    if (S.cargarDiferidas) await S.cargarDiferidas();
    await new Promise((r) => setTimeout(r, 2500));
    window.__base = JSON.parse(JSON.stringify(S.AJ.portadaM));
    window.__flot = JSON.parse(JSON.stringify(S.FLOT_V || {}));
    window.__grua = JSON.parse(JSON.stringify(S.GRUA || {}));
    window.__gruaM = JSON.parse(JSON.stringify(S.GRUA_M || {}));
  });
  for (const { nombre, ajuste } of pruebas) {
    const r = await page.evaluate(async (ajuste) => {
      const S = window.AQF_P5;
      const aj = Object.assign({}, ajuste || {}), flot = aj.flot, grua = aj.grua, gruaM = aj.gruaM, u = aj.u;
      delete aj.flot; delete aj.grua; delete aj.gruaM; delete aj.u;
      Object.assign(S.AJ.portadaM, JSON.parse(JSON.stringify(window.__base)), aj);
      if (S.FLOT_V) Object.assign(S.FLOT_V, window.__flot, flot || {});
      if (S.GRUA) Object.assign(S.GRUA, window.__grua, grua || {});
      if (S.GRUA_M) Object.assign(S.GRUA_M, window.__gruaM, gruaM || {});
      S.entradaFija = u ?? 1;
      S.olasSucias = true;   // (las ondas fijas se preparan alrededor del flotador)
      const pinta = () => new Promise((res) => {
        const p = S.post, lienzo = S.renderer.domElement;
        const fin = () => res(lienzo.toDataURL('image/png'));
        if (!p) { S.renderer.render(S.scene, S.camera); fin(); return; }
        const orig = p.render;
        p.render = function (dt) { orig.call(p, dt); p.render = orig; fin(); };
        S.sucio = true; S.geoSucia = true; S.despertar();
      });
      await pinta();
      const png = await pinta();   // (dos: el rig se recalcula en el primero)
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      // (el flotador en pantalla, en píxeles del lienzo: su centro y su caja)
      let flotPx = null;
      if (S.flotador) {
        S.camera.updateMatrixWorld(); S.flotador.updateMatrixWorld(true);
        const caja = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }, v = S.flotador.position.clone();
        S.flotador.traverse((o) => {
          if (!o.isMesh || !o.geometry) return;
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          const b = o.geometry.boundingBox;
          for (let i = 0; i < 8; i++) {
            v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(o.matrixWorld).project(S.camera);
            const px = (v.x + 1) / 2 * S.hueco.W, py = (1 - v.y) / 2 * S.hueco.H;
            caja.x0 = Math.min(caja.x0, px); caja.x1 = Math.max(caja.x1, px); caja.y0 = Math.min(caja.y0, py); caja.y1 = Math.max(caja.y1, py);
          }
        });
        v.copy(S.flotador.position).project(S.camera);
        flotPx = { c: [Math.round((v.x + 1) / 2 * S.hueco.W), Math.round((1 - v.y) / 2 * S.hueco.H)], caja: [caja.x0, caja.y0, caja.x1, caja.y1].map(Math.round) };
      }
      const barra = document.querySelector('.barra-movil'), rot = document.querySelector('.escenario-rotulo');
      const rb = barra && barra.getBoundingClientRect(), rr = rot && rot.getBoundingClientRect();
      return { png, rA: { fov: S.rA.fov, sx: +S.rA.sx.toFixed(4), sy: +S.rA.sy.toFixed(4), az: +S.rA.az.toFixed(4), el: +S.rA.el.toFixed(4) },
        aj: S.AJ.portadaM, flot: S.FLOT_V, flotador: S.flotador && [+S.flotador.position.x.toFixed(2), +S.flotador.position.z.toFixed(2)],
        flotPx, textoBottom: Math.round(S.hueco.textoBottom), barraTop: rb && Math.round(rb.top),
        rotulo: rr && [rr.left, rr.top, rr.right, rr.bottom].map(Math.round), hueco: S.hueco };
    }, ajuste);
    const n = DIR + '/' + tam.replace(/\//, 'v').replace(/[^a-z0-9x]+/gi, '') + (nombre ? '-' + nombre : '');
    fs.writeFileSync(n + '-lienzo.png', Buffer.from(r.png.split(',')[1], 'base64'));
    delete r.png;
    await page.screenshot({ path: n + '.png' });
    L(tam + (nombre ? ' ' + nombre : ''), r, 'errores', errores);
  }
  await ctx.close();
}
await b.close();
console.log('FIN-PORTADAMOVIL');
