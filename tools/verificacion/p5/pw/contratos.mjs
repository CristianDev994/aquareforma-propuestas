// Contratos de la v1 con el 3D encendido (SwiftShader), en Playwright: eventos aqf:*, clases del <html> y del
// escenario, configurador (arrastre, vistas, pestañas, desbordante → «mar», cascada ⇄ extra, LED y «Ver de día»)
// y las fases de la obra al bajar. Uso: node contratos.mjs <ancho> [query extra] [carpeta de salida]
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire((process.env.AQF_PLAYWRIGHT || '/opt/node-tools').replace(/\/?$/, '/'));
const { chromium } = require('playwright');
const W = Number(process.argv[2] || 1440), EXTRA = process.argv[3] || '';
const URL = 'http://127.0.0.1:8000/05-tu-primer-chapuzon/?limpio' + EXTRA;
const DIR = process.argv[4] || '/tmp/aqf-bloc/p05/revision/tecnica';
fs.mkdirSync(DIR, { recursive: true });
const OUT = DIR + '/contratos-' + W + (EXTRA ? '-' + EXTRA.replace(/[^a-z0-9]+/gi, '') : '');
const log = [];
const t0 = Date.now();
const L = (...a) => { const s = ((Date.now() - t0) / 1000).toFixed(1) + 's ' + a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); log.push(s); console.log(s); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const movil = W < 768;
  const ctx = await b.newContext({ viewport: { width: W, height: movil ? 844 : 900 }, isMobile: movil, hasTouch: movil, deviceScaleFactor: movil ? 3 : 1 });
  const page = await ctx.newPage();
  const errores = [], fallos = [], avisos = [];
  page.on('pageerror', (e) => errores.push('pageerror: ' + e.message + ' ' + String(e.stack || '').split('\n').slice(1, 3).map((l) => l.trim()).join(' | ')));
  page.on('console', (m) => { if (m.type() === 'error') errores.push('console: ' + m.text()); else if (m.type() === 'warning') avisos.push(m.text().slice(0, 160)); });
  page.on('requestfailed', (r) => fallos.push(r.url() + ' ' + r.failure()?.errorText));
  page.on('response', (r) => { if (r.status() >= 400) fallos.push(r.status() + ' ' + r.url()); });
  await page.addInitScript(() => {
    const ev = window.__ev = [];
    const T = () => Math.round(performance.now());
    ['aqf:escena-lista', 'aqf:3d-listo', 'aqf:chapuzon', 'aqf:piscina', 'aqf:vista', 'aqf:dianoche'].forEach((n) =>
      document.addEventListener(n, (e) => ev.push({ n, t: T(), d: e.detail === undefined ? null : JSON.parse(JSON.stringify(e.detail)) }), true));
    window.addEventListener('aqf3d:listo', (e) => ev.push({ n: 'aqf3d:listo', t: T(), d: JSON.parse(JSON.stringify(e.detail || null)) }));
    const vigilarHtml = () => new MutationObserver(() => ev.push({ n: 'html.class', t: T(), d: document.documentElement.className })).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    // Este guion corre antes que los de la página y puede que <html> aún no exista (según cuándo llegue el primer trozo del documento):
    // observar entonces sin más lanzaba «parameter 1 is not of type 'Node'», un error del propio guion que salía como error de la página.
    if (document.documentElement) vigilarHtml();
    else new MutationObserver((_, o) => { if (document.documentElement) { o.disconnect(); vigilarHtml(); } }).observe(document, { childList: true });
    document.addEventListener('DOMContentLoaded', () => {
      const e = document.querySelector('[data-escenario]');
      if (e) new MutationObserver(() => ev.push({ n: 'escenario.class', t: T(), d: e.className })).observe(e, { attributes: true, attributeFilter: ['class'] });
    });
  });
  await page.goto(URL, { waitUntil: 'load', timeout: 120000 });
  // esperar a aqf:3d-listo (o 60 s)
  await page.waitForFunction(() => window.__ev.some((e) => e.n === 'aqf:3d-listo') || document.documentElement.classList.contains('sin-3d'), null, { timeout: 90000 }).catch(() => L('NO llega aqf:3d-listo en 90 s'));
  const ev0 = await page.evaluate(() => window.__ev.filter((e) => !/class/.test(e.n) || true));
  L('eventos hasta 3d-listo', ev0.map((e) => e.n + '@' + e.t + (e.n.includes('class') ? '[' + e.d + ']' : '')));
  await page.waitForTimeout(3000);
  const est = await page.evaluate(() => {
    const h = document.documentElement, esc = document.querySelector('[data-escenario]'), lienzo = esc.querySelector('canvas');
    const foto = document.querySelector('.escenario-foto'), rot = document.querySelector('.escenario-rotulo');
    const cs = (el) => el ? getComputedStyle(el) : null;
    return { html: h.className, escenario: esc.className, lienzo: lienzo ? { aria: lienzo.getAttribute('aria-hidden'), opacidad: cs(lienzo).opacity, pe: cs(lienzo).pointerEvents, ta: cs(lienzo).touchAction } : null,
      foto: foto ? cs(foto).visibility : null, rotulo: rot ? { display: cs(rot).display, opacity: cs(rot).opacity, texto: rot.textContent } : null,
      respaldoPorTiempo: !!(window.AQF && window.AQF.respaldoPorTiempo), escena: window.AQF && window.AQF.escena, nivel: window.AQF3D && window.AQF3D.estado && window.AQF3D.estado.nivel };
  });
  L('portada', est);
  await page.screenshot({ path: OUT + '-portada.jpg', type: 'jpeg', quality: 80 });
  // configurador
  await page.evaluate(() => document.getElementById('disena').scrollIntoView({ behavior: 'instant', block: 'start' }));
  await page.waitForTimeout(4000);
  const cfg = await page.evaluate(() => {
    const h = document.documentElement, esc = document.querySelector('[data-escenario]'), lienzo = esc.querySelector('canvas');
    const cs = (el) => el ? getComputedStyle(el) : null;
    const r1 = document.querySelector('.escenario-rotulo'), r2 = document.querySelector('.config-rotulo');
    return { html: h.className, escenario: esc.className, lienzo: { pe: cs(lienzo).pointerEvents, ta: cs(lienzo).touchAction, cursor: cs(lienzo).cursor },
      rotuloEscenario: cs(r1).opacity, rotuloConfig: { display: cs(r2).display, opacity: cs(r2).opacity, rect: r2.getBoundingClientRect().toJSON() },
      vistas: Array.from(document.querySelectorAll('[data-vista]')).map((b) => b.dataset.vista + ':' + b.getAttribute('aria-pressed')),
      chipNoche: document.querySelector('[data-dianoche]').hidden };
  });
  L('configurador', cfg);
  await page.screenshot({ path: OUT + '-config.jpg', type: 'jpeg', quality: 80 });
  // arrastre en el hueco del 3D (escritorio: a la izquierda del panel; móvil: arriba)
  const caja = await page.evaluate(() => { const p = document.querySelector('[data-config]').getBoundingClientRect(); return { pl: p.left, pt: p.top }; });
  const x0 = movil ? W / 2 : Math.max(60, caja.pl / 2), y0 = movil ? Math.max(120, caja.pt / 2) : 450;
  const quien = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.tagName + '.' + e.className : null; }, [x0, y0]);
  L('elemento en el punto de arrastre', quien, x0, y0);
  if (!movil) {
    await page.mouse.move(x0, y0); await page.mouse.down();
    await page.mouse.move(x0 + 80, y0 + 10, { steps: 5 });
    const durante = await page.evaluate(() => document.querySelector('[data-escenario]').className);
    await page.mouse.move(x0 + 200, y0 + 20, { steps: 5 }); await page.mouse.up();
    const despues = await page.evaluate(() => document.querySelector('[data-escenario]').className);
    L('arrastre ratón', { durante, despues });
  } else {
    const cdp = await ctx.newCDPSession(page);
    const sy0 = await page.evaluate(() => scrollY);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
    for (let k = 1; k <= 6; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + k * 25, y: y0 + k * 2 }] });
    const durante = await page.evaluate(() => document.querySelector('[data-escenario]').className);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const despues = await page.evaluate(() => document.querySelector('[data-escenario]').className);
    // desplazamiento vertical con el dedo sobre el 3D (pan-y): la página debe moverse
    await cdp.send('Input.synthesizeScrollGesture', { x: Math.round(x0), y: Math.round(y0 + 60), yDistance: -250, gestureSourceType: 'touch', speed: 800 });
    await page.waitForTimeout(800);
    const sy1 = await page.evaluate(() => scrollY);
    L('arrastre táctil', { durante, despues, scrollAntes: sy0, scrollTrasGestoVertical: sy1 });
    await page.evaluate(() => document.getElementById('disena').scrollIntoView({ behavior: 'instant', block: 'start' }));
    await page.waitForTimeout(1500);
  }
  // vistas
  for (const v of ['arriba', 'agua', 'mar', 'jardin']) {
    await page.click('[data-vista="' + v + '"]');
    await page.waitForTimeout(300);
  }
  const ev1 = await page.evaluate(() => window.__ev.filter((e) => e.n === 'aqf:vista').map((e) => e.d));
  const ap = await page.evaluate(() => Array.from(document.querySelectorAll('[data-vista]')).map((b) => b.dataset.vista + ':' + b.getAttribute('aria-pressed')));
  L('vistas', { eventos: ev1, ariaPressed: ap });
  // tipo desbordante → vista mar
  const marcar = async (sel) => { await page.evaluate((s) => { const el = document.querySelector(s); el.scrollIntoView({ block: 'center' }); }, sel); await page.locator(sel).check({ force: true }); await page.waitForTimeout(400); };
  const desmarcar = async (sel) => { await page.locator(sel).uncheck({ force: true }); await page.waitForTimeout(400); };
  // pestaña de forma (el radio de tipo puede estar en otra pestaña)
  const pestanas = await page.evaluate(() => Array.from(document.querySelectorAll('[data-pestanas] [role=tab]')).map((t) => t.id + ':' + t.textContent.trim() + ':' + t.getAttribute('aria-controls')));
  L('pestañas', pestanas);
  const irPestana = async (inputSel) => { await page.evaluate((s) => { const el = document.querySelector(s); const panel = el.closest('[role=tabpanel]'); if (panel && panel.hidden) document.querySelector('[aria-controls="' + panel.id + '"]').click(); }, inputSel); await page.waitForTimeout(150); };
  await irPestana('input[name="tipo"][value="desbordante"]'); await marcar('input[name="tipo"][value="desbordante"]');
  await page.waitForTimeout(600);
  L('desbordante', await page.evaluate(() => ({ vistaEv: window.__ev.filter((e) => e.n === 'aqf:vista').slice(-1)[0], pressed: document.querySelector('[data-vista="mar"]').getAttribute('aria-pressed'), piscina: window.__ev.filter((e) => e.n === 'aqf:piscina').slice(-1)[0].d.tipo })));
  await page.screenshot({ path: OUT + '-desbordante-mar.jpg', type: 'jpeg', quality: 80 });
  // cascada ⇄ extra
  await marcar('input[name="tipo"][value="cascada"]');
  const c1 = await page.evaluate(() => document.querySelector('input[name="extra"][value="cascada"]').checked);
  await irPestana('input[name="extra"][value="cascada"]');
  await desmarcar('input[name="extra"][value="cascada"]');
  const c2 = await page.evaluate(() => document.querySelector('input[name="tipo"]:checked').value);
  await marcar('input[name="extra"][value="cascada"]');
  const c3 = await page.evaluate(() => document.querySelector('input[name="tipo"]:checked').value);
  L('cascada ⇄ extra', { tipoCascada_marcaExtra: c1, quitarExtra_tipo: c2, marcarExtraDesdeClasica_tipo: c3, config: await page.evaluate(() => window.AQF.config) });
  // LED → noche y chip
  await marcar('input[name="extra"][value="led"]');
  await page.waitForFunction(() => document.documentElement.classList.contains('es-noche'), null, { timeout: 30000 }).catch(() => L('NO llega es-noche en 30 s'));
  const n1 = await page.evaluate(() => ({ html: document.documentElement.className, chipOculto: document.querySelector('[data-dianoche]').hidden, chipTexto: document.querySelector('[data-dianoche]').textContent.trim(), anuncio: document.querySelector('[data-cfg-anuncio]').textContent }));
  await page.waitForTimeout(1200);
  const n1b = await page.evaluate(() => document.querySelector('[data-cfg-anuncio]').textContent);
  L('LED', n1, n1b);
  await page.evaluate(() => document.getElementById('disena').scrollIntoView({ behavior: 'instant', block: 'start' }));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: OUT + '-noche.jpg', type: 'jpeg', quality: 80 });
  await page.click('[data-dianoche]');
  await page.waitForFunction(() => !document.documentElement.classList.contains('es-noche'), null, { timeout: 30000 }).catch(() => L('NO vuelve el día en 30 s'));
  L('Ver de día', await page.evaluate(() => ({ html: document.documentElement.className, ev: window.__ev.filter((e) => e.n === 'aqf:dianoche'), pressed: document.querySelector('[data-dianoche]').getAttribute('aria-pressed') })));
  await desmarcar('input[name="extra"][value="led"]');
  await page.waitForTimeout(800);
  L('sin LED', await page.evaluate(() => ({ html: document.documentElement.className, chipOculto: document.querySelector('[data-dianoche]').hidden })));
  // volver a clásica 8x4
  await irPestana('input[name="tipo"][value="clasica"]');
  await marcar('input[name="tipo"][value="clasica"]');
  // obra: bajar poco a poco
  const obra = await page.evaluate(() => { const o = document.getElementById('obra'); const l = document.querySelector('[data-fases]'); return { top: o.getBoundingClientRect().top + scrollY, ltop: l.getBoundingClientRect().top + scrollY, lh: l.getBoundingClientRect().height }; });
  L('obra', obra);
  const seq = [];
  const vh = movil ? 844 : 900;
  let ultimo = null, chapuzonVisto = false;
  const nChap0 = await page.evaluate(() => window.__ev.filter((e) => e.n === 'aqf:chapuzon').length);
  for (let y = obra.top - vh; y <= obra.ltop + obra.lh; y += Math.round(obra.lh / 48)) {
    await page.evaluate((yy) => window.scrollTo({ top: yy, behavior: 'instant' }), y);
    await page.waitForTimeout(700);
    const s = await page.evaluate(() => {
      const a = document.querySelector('li[data-fase].activa');
      const barra = document.querySelector('.barra-movil, .movil-barra, [data-barra]');
      const r = a ? a.querySelector('.fase-tarjeta')?.getBoundingClientRect() : null;
      return { enObra: document.documentElement.classList.contains('en-obra'), activa: a ? a.dataset.fase : null, tarjeta: r ? [Math.round(r.top), Math.round(r.bottom)] : null };
    });
    if (s.activa !== ultimo) { seq.push({ y, ...s }); ultimo = s.activa; }
  }
  await page.waitForTimeout(3000);
  const nChap1 = await page.evaluate(() => window.__ev.filter((e) => e.n === 'aqf:chapuzon').length);
  L('fases', seq, { chapuzonesAntes: nChap0, chapuzonesDespues: nChap1 });
  await page.screenshot({ path: OUT + '-final-obra.jpg', type: 'jpeg', quality: 80 });
  const todos = await page.evaluate(() => window.__ev.filter((e) => !e.n.includes('class')).map((e) => e.n + '@' + e.t));
  L('eventos', todos.slice(0, 60));
  L('errores', errores, 'fallos', fallos, 'avisos', [...new Set(avisos)].slice(0, 8));
  await b.close();
  fs.writeFileSync(OUT + '.log', log.join('\n'));
})();
