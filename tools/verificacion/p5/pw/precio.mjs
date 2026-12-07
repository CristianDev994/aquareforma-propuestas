// Precio en vivo: v1 (8001) frente a la actual (8000), mismos pasos de usuario, ?sin3d&limpio, a 1440 y 390.
// Uso: node precio.mjs > precio.json   (JSON con casos, iguales, diferencias, errores y cuatro ejemplos)
import { createRequire } from 'node:module';
const require = createRequire((process.env.AQF_PLAYWRIGHT || '/opt/node-tools').replace(/\/?$/, '/'));
const { chromium } = require('playwright');
const V1 = 'http://127.0.0.1:8001/05-tu-primer-chapuzon/?sin3d&limpio';
const V2 = 'http://127.0.0.1:8000/05-tu-primer-chapuzon/?sin3d&limpio';
const CASOS = [];
const tipos = ['clasica', 'desbordante', 'cascada', 'playa'];
const medidas = [[5, 2.5, 1.2], [8, 4, 1.6], [8, 4, 1.7], [10, 4.5, 1.8], [12, 6, 2.2], [6.5, 3, 1.4], [11.5, 5.5, 2.0], [7, 3.5, 1.6]];
const extrasL = [[], ['led'], ['escalera', 'bombaCalor'], ['cascada'], ['led', 'escalera', 'cascada', 'bombaCalor']];
const gres = ['blanco', 'azul', 'turquesa', 'arena', 'grafito'], cor = ['piedra-clara', 'piedra-arena', 'madera'];
let i = 0;
for (const t of tipos) for (const m of medidas) { const ex = extrasL[i % extrasL.length]; CASOS.push({ tipo: t, largo: m[0], ancho: m[1], prof: m[2], extras: ex, gresite: gres[i % 5], coronacion: cor[i % 3] }); i++; }
// acoplamientos: quitar la cascada con tipo cascada, marcarla con clásica
CASOS.push({ tipo: 'cascada', largo: 8, ancho: 4, prof: 1.6, extras: [], quitarCascada: true, gresite: 'azul', coronacion: 'madera' });
CASOS.push({ tipo: 'clasica', largo: 9, ancho: 4, prof: 1.9, extras: ['cascada'], gresite: 'arena', coronacion: 'piedra-arena' });
CASOS.push({ tipo: 'desbordante', largo: 9, ancho: 4, prof: 1.9, extras: ['cascada', 'led'], gresite: 'grafito', coronacion: 'madera' });

async function aplicar(page, c) {
  await page.evaluate(async (c) => {
    const panel = document.querySelector('[data-config]');
    const fire = (el, ev) => el.dispatchEvent(new Event(ev, { bubbles: true }));
    const espera = (ms) => new Promise((r) => setTimeout(r, ms));
    // quitar extras (como un usuario: clic)
    for (const cb of panel.querySelectorAll('input[name="extra"]')) if (cb.checked) { cb.click(); await espera(20); }
    const radio = (n, v) => { const r = panel.querySelector(`input[name="${n}"][value="${v}"]`); if (!r.checked) r.click(); };
    radio('tipo', c.tipo); await espera(20);
    for (const k of ['largo', 'ancho', 'prof']) { const r = document.getElementById('cfg-' + k); r.value = String(c[k]); fire(r, 'input'); fire(r, 'change'); await espera(20); }
    radio('gresite', c.gresite); radio('coronacion', c.coronacion); await espera(20);
    for (const e of c.extras) { const cb = panel.querySelector(`input[name="extra"][value="${e}"]`); if (!cb.checked) cb.click(); await espera(20); }
    if (c.quitarCascada) { const cb = panel.querySelector('input[name="extra"][value="cascada"]'); if (cb.checked) cb.click(); }
  }, c);
  await page.waitForTimeout(1100);
  return page.evaluate(() => {
    const panel = document.querySelector('[data-config]');
    const q = (s) => document.querySelector(s);
    const svg = q('[data-ilustracion]');
    const attrs = (el) => el ? Array.from(el.attributes).filter((a) => !/^data-/.test(a.name)).map((a) => a.name + '=' + a.value).join(' ') : null;
    return {
      rango: q('[data-cfg-rango]').textContent,
      m2: q('[data-cfg-m2]').textContent, m3: q('[data-cfg-m3]').textContent, plazo: q('[data-cfg-plazo]').textContent,
      anuncio: q('[data-cfg-anuncio]').textContent,
      wa: Array.from(document.querySelectorAll('[data-cfg-wa]')).map((a) => a.href),
      email: Array.from(document.querySelectorAll('[data-cfg-email]')).map((a) => a.href),
      extrasPrecio: Array.from(document.querySelectorAll('[data-precio-extra]')).map((e) => e.textContent),
      marcados: Array.from(panel.querySelectorAll('input:checked')).map((e) => e.name + ':' + e.value),
      rangos: Array.from(panel.querySelectorAll('input[type=range]')).map((r) => r.value + '|' + r.getAttribute('aria-valuetext')),
      sel: Array.from(panel.querySelectorAll('[data-sel]')).map((e) => e.textContent),
      config: JSON.stringify(window.AQF && window.AQF.config),
      svg: svg ? ['rect', '[data-il-pav]', '[data-il-cor]', '[data-il-agua]', '[data-il-ondas]', '[data-il-flot]', '[data-il-medidas]'].map((s) => attrs(svg.querySelector(s)) + '|' + (svg.querySelector(s)?.textContent || '')) : null,
      htmlClases: document.documentElement.className
    };
  });
}
(async () => {
  const b = await chromium.launch();
  const res = { casos: 0, iguales: 0, diferencias: [], errores: { v1: [], v2: [] }, ejemplos: [] };
  for (const w of [1440, 390]) {
    const ctx = await b.newContext({ viewport: { width: w, height: w < 768 ? 844 : 900 }, isMobile: w < 768, hasTouch: w < 768 });
    const p1 = await ctx.newPage(), p2 = await ctx.newPage();
    p1.on('pageerror', (e) => res.errores.v1.push(w + ' ' + e.message)); p2.on('pageerror', (e) => res.errores.v2.push(w + ' ' + e.message));
    p1.on('console', (m) => { if (m.type() === 'error') res.errores.v1.push(w + ' console: ' + m.text()); });
    p2.on('console', (m) => { if (m.type() === 'error') res.errores.v2.push(w + ' console: ' + m.text()); });
    await Promise.all([p1.goto(V1, { waitUntil: 'load' }), p2.goto(V2, { waitUntil: 'load' })]);
    await p1.waitForTimeout(800); await p2.waitForTimeout(800);
    // estado inicial (sin tocar)
    const ini = await Promise.all([p1, p2].map((p) => p.evaluate(() => ({ rango: document.querySelector('[data-cfg-rango]').textContent, wa: document.querySelector('[data-cfg-wa]').href, config: JSON.stringify(window.AQF.config), extras: Array.from(document.querySelectorAll('[data-precio-extra]')).map((e) => e.textContent) }))));
    if (JSON.stringify(ini[0]) !== JSON.stringify(ini[1])) res.diferencias.push({ w, caso: 'inicial', v1: ini[0], v2: ini[1] }); else res.iguales++;
    res.casos++;
    for (const c of CASOS) {
      const [a, z] = await Promise.all([aplicar(p1, c), aplicar(p2, c)]);
      res.casos++;
      const ka = Object.assign({}, a), kz = Object.assign({}, z); delete ka.htmlClases; delete kz.htmlClases;
      if (JSON.stringify(ka) === JSON.stringify(kz)) res.iguales++;
      else { const d = {}; for (const k of Object.keys(ka)) if (JSON.stringify(ka[k]) !== JSON.stringify(kz[k])) d[k] = { v1: ka[k], v2: kz[k] }; res.diferencias.push({ w, caso: c, d }); }
      if (res.ejemplos.length < 4 && w === 1440) res.ejemplos.push({ caso: c, rango: z.rango, m2: z.m2, m3: z.m3, anuncio: z.anuncio, config: z.config });
    }
    await ctx.close();
  }
  await b.close();
  console.log(JSON.stringify(res, null, 1));
})();
