// contratos.js — contratos de la P3 (AQF, eventos, puntos, lista, diálogo, HUD, clases), teclado de verdad
// (Tab, Intro, Escape con Playwright), foco visible y objetivos táctiles. node contratos.js
const { lanzar, vista, vigilar, esperarListo, dormir, guardar, SALIDA } = require('./comun');
const AC = 'http://127.0.0.1:8000/03-del-plano-a-tu-casa/';
const IDS = ['cocina', 'bano', 'suelos', 'fachada', 'terraza', 'instalaciones', 'pladur', 'piscina', 'jardin'];
const LEER = () => {
  const st = document.querySelector('.stage'), cv = document.getElementById('maqueta'), hot = document.getElementById('hotspots');
  const A = window.AQF || {};
  const rect = (el) => { const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
  return {
    aqf: { stageKeys: Object.keys(A.stage || {}), stage: A.stage, abrirFicha: typeof A.abrirFicha, sim: typeof A.sim, PRECIOS: !!A.PRECIOS, textoPrecio: typeof A.textoPrecio, FASES: (A.FASES || []).map((f) => f.id + '@' + f.t), ficha: A.ficha },
    canvas: cv && { role: cv.getAttribute('role'), label: cv.getAttribute('aria-label'), w: cv.width, h: cv.height, touch: getComputedStyle(cv).touchAction },
    tag3d: (() => { const t = document.querySelector('.stage__tag3d'); if (!t) return null; const cs = getComputedStyle(t); return { txt: t.textContent, display: cs.display, opacity: cs.opacity, vis: t.getBoundingClientRect().width > 0 }; })(),
    tagFoto: (() => { const t = document.querySelector('.stage__tag'); const cs = getComputedStyle(t); return { txt: t.textContent, display: cs.display, opacity: cs.opacity }; })(),
    cotas: { ariaHidden: document.getElementById('cotas')?.getAttribute('aria-hidden'), n: document.querySelectorAll('#cotas > *').length, textos: [...document.querySelectorAll('#cotas .lbl, #cotas > *')].map((e) => e.textContent.trim()).filter(Boolean).slice(0, 30) },
    hotspots: { role: hot.getAttribute('role'), label: hot.getAttribute('aria-label'), inert: hot.inert, on: hot.classList.contains('is-on'), ids: [...hot.querySelectorAll('[data-ficha]')].map((b) => b.dataset.ficha),
      cajas: [...hot.querySelectorAll('.hotspot')].map((b) => ({ id: b.dataset.ficha, tam: rect(b), clases: b.className, txt: b.textContent.trim() })) },
    lista: [...document.querySelectorAll('.fichas-lista [data-ficha]')].map((b) => ({ id: b.dataset.ficha, tam: rect(b) })),
    dialogo: (() => { const d = document.getElementById('ficha'); return { existe: !!d, tag: d && d.tagName, open: d && d.open, labelledby: d && d.getAttribute('aria-labelledby') }; })(),
    hud: { modo: [...document.querySelectorAll('[data-modo]')].map((b) => ({ m: b.dataset.modo, pressed: b.getAttribute('aria-pressed'), tam: rect(b) })),
      girar: [...document.querySelectorAll('[data-girar]')].map((b) => ({ g: b.dataset.girar, label: b.getAttribute('aria-label'), tam: rect(b) })),
      fase: document.getElementById('fase-txt')?.textContent, barra: getComputedStyle(document.querySelector('.hud__barra span')).transform },
    clases: st.className, vars: { t: st.style.getPropertyValue('--t'), sky: st.style.getPropertyValue('--sky') },
    soloSin: ['.solo-3d', '.sin-3d', '.solo-anim', '.sin-anim'].map((s) => [s, [...document.querySelectorAll(s)].map((e) => getComputedStyle(e).display).join(',')]),
    h1: document.querySelectorAll('h1').length, skip: !!document.querySelector('a.skip[href="#contenido"]'),
    noindex: document.querySelector('meta[name="robots"]')?.content, og: document.querySelectorAll('meta[property^="og:"]').length, ld: document.querySelectorAll('script[type="application/ld+json"]').length,
    propnav: { script: !!document.querySelector('script[src$="propuesta-nav.js"]'), el: (() => { const e = document.querySelector('[data-propuesta-nav]'); return e ? getComputedStyle(e).display : 'sin elemento'; })() },
    importmap: !!document.querySelector('script[type="importmap"]'),
    wa: document.querySelectorAll('a[href^="https://wa.me/"]').length, tel: document.querySelectorAll('a[href^="tel:"]').length
  };
};
async function caso(b, nombre, url, ancho, opciones = {}) {
  const ctx = await b.newContext(vista(ancho, opciones.ctx || {}));
  if (opciones.rm) await ctx.addInitScript(() => {});
  const page = await ctx.newPage();
  if (opciones.rm) await page.emulateMedia({ reducedMotion: 'reduce' });
  const reg = vigilar(page, nombre);
  await page.addInitScript(() => { window.__ev = []; for (const n of ['aqf:stage', 'aqf:modo', 'aqf:girar', 'aqf:ficha']) document.addEventListener(n, (e) => { if (n !== 'aqf:stage' || window.__ev.filter((x) => x[0] === n).length < 3) window.__ev.push([n, JSON.stringify(e.detail ?? null)]); }); });
  await page.goto(url, { waitUntil: 'load', timeout: 120000 });
  const listo = await esperarListo(page);
  await dormir(1500);
  const r = { nombre, url, ancho, listo, antes: await page.evaluate(LEER) };
  if (opciones.teclado) {
    // Tab desde el principio hasta el primer punto de la maqueta (o la lista de fichas sin 3D)
    await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0); });
    const objetivo = opciones.teclado;   // selector
    const pasos = [];
    let ok = false;
    for (let i = 0; i < 90; i++) {
      await page.keyboard.press('Tab');
      const a = await page.evaluate((sel) => { const e = document.activeElement; return { d: e ? (e.tagName + (e.dataset.ficha ? '[' + e.dataset.ficha + ']' : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '')) : null, es: !!(e && e.matches(sel)) }; }, objetivo);
      pasos.push(a.d);
      if (a.es) { ok = true; break; }
    }
    r.tab = { llega: ok, pulsaciones: pasos.length, recorrido: pasos };
    if (ok) {
      r.foco = await page.evaluate(() => { const e = document.activeElement; const t = e.querySelector('.hotspot__txt') || e; const cs = getComputedStyle(t); return { focusVisible: e.matches(':focus-visible'), outline: cs.outlineStyle + ' ' + cs.outlineWidth + ' ' + cs.outlineColor, sombra: cs.boxShadow.slice(0, 80), opacidad: getComputedStyle(e).opacity }; });
      await page.screenshot({ path: `${SALIDA}/${nombre.replace(/\W+/g, '-')}-foco.png` });
      const idFoco = await page.evaluate(() => document.activeElement.dataset.ficha);
      await page.keyboard.press('Enter');
      await dormir(1200);
      r.tras_intro = await page.evaluate(() => { const d = document.getElementById('ficha'); const a = document.activeElement; return { open: d.open, focoDentro: d.contains(a), foco: a && (a.className || a.tagName), titulo: document.getElementById('ficha-titulo').textContent, esFicha: document.querySelector('.stage').classList.contains('is-ficha'), AQFficha: window.AQF.ficha }; });
      // Tab dentro del diálogo: el foco no sale
      const dentro = [];
      for (let i = 0; i < 8; i++) { await page.keyboard.press('Tab'); dentro.push(await page.evaluate(() => { const d = document.getElementById('ficha'); return d.contains(document.activeElement) ? 'dentro:' + (document.activeElement.textContent || '').trim().slice(0, 30) : 'FUERA:' + document.activeElement.tagName; })); }
      r.tab_dialogo = dentro;
      // Siguiente ficha con el botón (foco dentro), luego Escape
      await page.evaluate(() => document.querySelector('.ficha__paso[data-dir="1"]').focus());
      await page.keyboard.press('Enter');
      await dormir(800);
      r.siguiente = await page.evaluate(() => ({ titulo: document.getElementById('ficha-titulo').textContent, focoDentro: document.getElementById('ficha').contains(document.activeElement), AQFficha: window.AQF.ficha }));
      await page.keyboard.press('Escape');
      await dormir(1200);
      r.tras_escape = await page.evaluate((id) => { const d = document.getElementById('ficha'); const a = document.activeElement; return { open: d.open, foco: a && (a.dataset.ficha ? 'data-ficha=' + a.dataset.ficha : a.tagName + '.' + a.className), mismo: a && a.dataset.ficha === id, esFicha: document.querySelector('.stage').classList.contains('is-ficha'), AQFficha: window.AQF.ficha, focoVisible: a && a.matches(':focus-visible') }; }, idFoco);
    }
  }
  if (opciones.modos) {
    // Plano/Terminado y girar: eventos
    await page.evaluate(() => { window.__ev = []; });
    await page.click('[data-girar="1"]');
    await page.click('[data-modo="plano"]');
    await dormir(2500);
    r.tras_plano = await page.evaluate(() => ({ t: window.AQF.stage.t, pressed: [...document.querySelectorAll('[data-modo]')].map((b) => b.dataset.modo + ':' + b.getAttribute('aria-pressed')), hotInert: document.getElementById('hotspots').inert, ev: window.__ev.map((e) => e.join(' ')) }));
  }
  r.eventos = await page.evaluate(() => window.__ev.map((e) => e.join(' ')));
  r.errores = reg;
  await page.screenshot({ path: `${SALIDA}/${nombre.replace(/\W+/g, '-')}.png` });
  await ctx.close();
  return r;
}
(async () => {
  const b = await lanzar();
  const res = [];
  const C = [
    ['3d-1440-terminado', AC + '?calidad=baja&t=8&modo=terminado', 1440, { teclado: '.hotspot', modos: true }],
    ['3d-390-terminado', AC + '?calidad=baja&t=8&modo=terminado', 390, { teclado: '.hotspot' }],
    ['3d-1440-plano', AC + '?calidad=baja&t=8&modo=plano', 1440, {}],
    ['3d-1440-obra', AC + '?calidad=baja&t=8&etapa=0.45', 1440, {}],
    ['rm-1440', AC, 1440, { rm: true, modos: true }],
    ['nivel0-1440', AC + '?nivel=0&modo=terminado', 1440, { teclado: '.fichas-lista [data-ficha]' }],
    ['nivel0-390', AC + '?nivel=0', 390, {}]
  ];
  for (const [n, u, w, o] of C) {
    try { const r = await caso(b, n, u, w, o); res.push(r); console.log('==', n, JSON.stringify({ tab: r.tab && { llega: r.tab.llega, n: r.tab.pulsaciones }, foco: r.foco, intro: r.tras_intro, sig: r.siguiente, esc: r.tras_escape, plano: r.tras_plano, err: [r.errores.consola.length, r.errores.excepciones.length, r.errores.fallidas.length, r.errores.http.length] })); }
    catch (e) { console.log('== FALLO', n, e.message); res.push({ nombre: n, fallo: e.message }); }
    guardar('contratos.json', res);
  }
  await b.close();
})();
