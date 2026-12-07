// Revisión de contratos de la propuesta 1 (traspaso §«Lo que no se puede romper»): window.Agua, ganchos, SEO
const limite = new Promise((r) => setTimeout(() => r('tiempo agotado'), 90000));
const listo = window.AQF3D && (window.AQF3D.listoPromesa || new Promise((r) => addEventListener('aqf3d:listo', (e) => r(e.detail), { once: true })));
const estado = await Promise.race([listo || Promise.resolve('sin AQF3D'), limite]);
await document.fonts.ready;
const A = window.Agua;
const r = { estado: window.AQF3D && window.AQF3D.estado };
const nombres = ['frame', 'gota', 'ondaEn', 'logo', 'captura', 'sombras', 'mundo', 'redimensionar', 'reiniciarMedida', 'estela', 'ahora', 'pedirMedida'];
r.agua = { existe: !!A, ok: A && A.ok, nivel3: !!(A && A._nivel3), metodos: nombres.filter((k) => A && typeof A[k] === 'function'),
  faltan: nombres.filter((k) => !A || typeof A[k] !== 'function') };
if (A && A.ok) {
  try {
    const url = A.captura({ t: 7.3, scrollY, scrollFondo: null, prof: 0.42, luz: 1, intro: null, orillas: [], medir: false, reposo: false, ahoraMs: performance.now() }, 'image/jpeg', 0.5);
    r.captura = String(url).slice(0, 15) + ' (' + String(url).length + ' car.)';
  } catch (e) { r.captura = 'error: ' + e.message; }
  try { r.ondaEn = A.ondaEn(400, 300); } catch (e) { r.ondaEn = 'error: ' + e.message; }
  try { A.gota(700, 400, 1); r.gota = 'ok'; } catch (e) { r.gota = 'error: ' + e.message; }
}
const q = (s) => document.querySelectorAll(s).length;
r.ganchos = { lienzo: q('#agua-lienzo'), html: document.documentElement.className, gotaCaida: q('.hero__gota-caida'), flota: q('.hero__flota'),
  pista: q('.hero__pista'), refraccion: q('[id^="refraccion"]'), aguaSec: q('.agua-sec'), secos: q('.seco[data-orillas]'),
  dataProf: q('section[data-prof]'), orillasSvg: q('.orilla svg'), profundimetro: q('.profundimetro'), mosaico: q('.hero__mosaico'), h1: q('h1') };
let ld = null;
try { ld = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@type']; } catch (e) { ld = 'error: ' + e.message; }
r.seo = { noindex: !!document.querySelector('meta[name="robots"][content*="noindex"]'), og: q('meta[property^="og:"]'), ldjson: ld,
  nav: q('script[src*="propuesta-nav.js"]'), selector: q('.propuesta-nav, [class*="propuesta-nav"], #propuesta-nav') };
r.three = window.__THREE__ || null;
const pequenos = [...document.querySelectorAll('a, button, input, select, textarea, [role="button"], summary, label[for]')].filter((el) => {
  const b = el.getBoundingClientRect(), cs = getComputedStyle(el);
  if (!b.width || !b.height || cs.visibility === 'hidden' || cs.display === 'none') return false;
  if (el.closest('p, li') && el.tagName === 'A' && !el.closest('nav, .pie')) return false;   // enlaces dentro de texto corrido (WCAG 2.5.8: excepción en línea)
  return b.width < 44 || b.height < 44;
}).map((el) => el.tagName.toLowerCase() + '.' + String(el.className).split(' ')[0] + ' ' + Math.round(el.getBoundingClientRect().width) + '×' + Math.round(el.getBoundingClientRect().height));
r.tactiles = { menosDe44: pequenos.length, ejemplos: pequenos.slice(0, 12) };
return r;
