// Revisión técnica P1: texto visible, atributos accesibles, orden de tabulación con foco visible y
// objetivos táctiles pequeños. Uso: node texto.mjs <url> <ancho> [movil] > salida.json
import { createRequire } from 'node:module';
const require = createRequire((process.env.AQF_PLAYWRIGHT || '/opt/node-tools').replace(/\/?$/, '/'));
const { chromium } = require('playwright');
const [url, anchoS, movilS] = process.argv.slice(2);
const ancho = Number(anchoS || 1440), movil = movilS === 'movil';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: ancho, height: movil ? 844 : 900 }, deviceScaleFactor: 1, isMobile: movil, hasTouch: movil, reducedMotion: 'reduce' });
const page = await ctx.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 200)));
page.on('console', (m) => { if (m.type() === 'error') errores.push('console: ' + m.text().slice(0, 200)); });
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
await page.waitForTimeout(2500);
const datos = await page.evaluate(() => {
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const texto = norm(document.body.innerText);
  const attrs = [];
  document.querySelectorAll('[alt],[aria-label],[title],[placeholder],[aria-description],[aria-roledescription]').forEach((el) => {
    for (const a of ['alt', 'aria-label', 'title', 'placeholder', 'aria-description', 'aria-roledescription']) if (el.hasAttribute(a)) attrs.push(el.tagName.toLowerCase() + '[' + a + ']=' + norm(el.getAttribute(a)));
  });
  const enlaces = [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'));
  const roles = [...document.querySelectorAll('[role]')].map((el) => el.tagName.toLowerCase() + ':' + el.getAttribute('role'));
  const ocultos = [...document.querySelectorAll('[aria-hidden="true"]')].map((el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''));
  const lienzos = [...document.querySelectorAll('canvas')].map((c) => ({ id: c.id, tabindex: c.getAttribute('tabindex'), oculto: !!c.closest('[aria-hidden="true"]'), role: c.getAttribute('role') }));
  const pequenos = [...document.querySelectorAll('a, button, input, select, textarea, summary, [role=button], [tabindex]:not([tabindex="-1"])')].map((el) => {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none') return null;
    if (r.width >= 44 && r.height >= 44) return null;
    return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + '.' + String(el.className).split(' ')[0] + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' «' + norm(el.innerText || el.getAttribute('aria-label') || '').slice(0, 30) + '»';
  }).filter(Boolean);
  return { texto, attrs, enlaces, roles, ocultos, lienzos, pequenos, h1: document.querySelectorAll('h1').length, titulo: document.title,
    robots: document.querySelector('meta[name=robots]')?.content, og: document.querySelectorAll('meta[property^="og:"]').length,
    ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => { try { return JSON.parse(s.textContent)['@type']; } catch { return 'error'; } }),
    nav: !!document.querySelector('script[src*="propuesta-nav.js"]') };
});
// Tabulación: hasta 120 pasos o hasta repetir el primero
const tab = [];
await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0); });
let primero = null;
for (let i = 0; i < 120; i++) {
  await page.keyboard.press('Tab');
  const f = await page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return null;
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    const id = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ')[0] : '') + ' «' + (el.innerText || el.getAttribute('aria-label') || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 28) + '»';
    const anillo = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) ? cs.outlineWidth + ' ' + cs.outlineStyle + ' ' + cs.outlineColor : (cs.boxShadow && cs.boxShadow !== 'none' ? 'sombra ' + cs.boxShadow.slice(0, 50) : 'NINGUNO');
    const visible = r.bottom > 0 && r.top < innerHeight && r.width > 0;
    return { id, anillo, visible };
  });
  if (!f) { tab.push({ id: '(body)' }); continue; }
  if (primero && f.id === primero && i > 3) break;
  if (!primero) primero = f.id;
  tab.push(f);
}
console.log(JSON.stringify({ url, ancho, movil, errores, ...datos, tabulacion: tab }, null, 1));
await browser.close();
