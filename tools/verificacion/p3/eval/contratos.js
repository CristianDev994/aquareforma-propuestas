// Contratos de la P3 («Lo que no se puede romper», docs/traspaso-3d.md §6 y §8), uno a uno
await (window.AQF3D && window.AQF3D.listoPromesa);
await new Promise((r) => setTimeout(r, 1500));
const q = (s) => document.querySelector(s), qa = (s) => [...document.querySelectorAll(s)];
const stage = q('.stage'), cv = q('canvas#maqueta'), hot = q('#hotspots');
const ev = {}; for (const n of ['aqf:stage', 'aqf:modo', 'aqf:girar', 'aqf:ficha']) addEventListener(n, () => { ev[n] = (ev[n] || 0) + 1; });
const r = {};
r.AQF_stage = window.AQF && AQF.stage ? Object.keys(AQF.stage).join(',') : null;
r.AQF_abrirFicha = typeof (window.AQF && AQF.abrirFicha);
r.AQF_sim = !!(window.AQF && AQF.sim && typeof AQF.sim.calcular === 'function');
r.precios = !!(window.AQF && AQF.PRECIOS && typeof AQF.textoPrecio === 'function');
r.canvas = cv ? { role: cv.getAttribute('role'), ilustrativa: /ilustrativa/i.test(cv.getAttribute('aria-label') || '') } : null;
r.cotas = !!q('#cotas');
r.hotspots = hot ? { fichas: qa('#hotspots [data-ficha]').map((b) => b.dataset.ficha).join(','), inert: hot.hasAttribute('inert'),
  minimo: Math.min(...qa('#hotspots button').map((b) => { const x = b.getBoundingClientRect(); return Math.min(x.width, x.height) || 99; })) } : null;
r.fichasLista = qa('.fichas-lista button, .fichas-lista a').length;
r.dialogo = !!q('dialog#ficha');
r.hud = { modo: qa('[data-modo]').length, girar: qa('[data-girar]').length, faseTxt: (q('#fase-txt') || {}).textContent || null };
r.clases = stage ? [...stage.classList].join(' ') : null;
r.vars = { t: getComputedStyle(document.documentElement).getPropertyValue('--t') || getComputedStyle(stage).getPropertyValue('--t'), sky: getComputedStyle(stage).getPropertyValue('--sky') };
r.solo = ['.solo-3d', '.sin-3d', '.solo-anim', '.sin-anim'].map((s) => s + ':' + qa(s).length).join(' ');
const txt = document.body.innerText + ' ' + qa('svg text').map((t) => t.textContent).join(' ');
r.cifrasModelo = ['26,00 m', '18,00 m', '8 × 4 m', '+3,50', '+6,80', '1,80'].map((c) => c + ':' + (txt.includes(c) || (q('#cotas') && q('#cotas').textContent.includes(c)))).join(' ');
r.rotulo = qa('.stage__tag, .stage__tag3d').map((e) => e.textContent.trim() + (getComputedStyle(e).display !== 'none' ? '(visible)' : '')).join(' | ');
r.h1 = qa('h1').length;
r.saltar = !!q('a.skip[href="#contenido"]');
r.noindex = !!q('meta[name="robots"][content*="noindex"]');
r.og = qa('meta[property^="og:"]').length;
r.ld = qa('script[type="application/ld+json"]').length;
r.nav = !!q('script[src$="propuesta-nav.js"]');
r.selectorVisible = qa('[class*="propuesta-nav"], #propuesta-nav, .pnav').filter((e) => e.offsetParent).length;
r.whatsapp = qa('a[href*="wa.me"], a[href*="whatsapp"]').length;
r.tel = qa('a[href^="tel:"]').length;
r.importmap = qa('script[src$="importmap.js"]').length;
// Abrir y cerrar una ficha con la API y contar eventos
if (window.AQF && AQF.abrirFicha) { AQF.abrirFicha('piscina'); await new Promise((x) => setTimeout(x, 2200)); r.conFicha = [...stage.classList].includes('is-ficha'); r.dialogoAbierto = !!q('dialog#ficha[open]');
  const cerrar = q('dialog#ficha [data-cerrar], dialog#ficha .ficha__cerrar, dialog#ficha button[aria-label*="errar"]'); if (cerrar) cerrar.click(); await new Promise((x) => setTimeout(x, 2200)); r.cerrada = !q('dialog#ficha[open]'); }
r.eventos = ev;
return r;
