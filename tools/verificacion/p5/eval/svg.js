// Sin 3D (?sin3d): la ilustración SVG del configurador está a la vista y sigue al diseño
await new Promise((r) => setTimeout(r, 1200));
const html = document.documentElement;
const svg = document.querySelector('[data-ilustracion]');
const fig = svg && svg.closest('figure');
const caja = fig ? fig.getBoundingClientRect() : null;
const foto = () => svg ? [...svg.querySelectorAll('rect, path, circle, text')].map((e) => e.outerHTML).join('') : '';
const antes = foto();
const marcar = (name, v) => { const el = document.querySelector(`input[name="${name}"][value="${v}"]`); if (el && !el.checked) el.click(); };
marcar('tipo', 'desbordante');
const largo = document.querySelector('#cfg-largo');
if (largo) { largo.value = 11; largo.dispatchEvent(new Event('input', { bubbles: true })); largo.dispatchEvent(new Event('change', { bubbles: true })); }
const led = document.querySelector('input[name="extra"][value="led"]');
if (led && !led.checked) led.click();
await new Promise((r) => setTimeout(r, 900));
const despues = foto();
document.querySelector('#disena').scrollIntoView({ block: 'start' });
await new Promise((r) => setTimeout(r, 800));
const r2 = fig.getBoundingClientRect();
return {
  ancho: innerWidth, clases: html.className, lienzo: !!document.querySelector('.escenario canvas, canvas'),
  figuraVisible: !!caja && caja.width > 0 && getComputedStyle(fig).display !== 'none' && getComputedStyle(fig).visibility !== 'hidden',
  caja: [Math.round(r2.x), Math.round(r2.y), Math.round(r2.width), Math.round(r2.height)],
  cambia: antes !== despues, medidas: svg.querySelector('[data-il-medidas]').textContent,
  fondo: svg.querySelector('rect').getAttribute('fill'), agua: svg.querySelector('[data-il-agua]').getAttribute('fill'),
  chipNoche: (() => { const c = document.querySelector('[data-cfg-noche], .chip-noche'); return c ? c.hidden : 'no hay'; })(),
  rotulo: (() => { const r = [...document.querySelectorAll('*')].find((e) => e.children.length === 0 && /Recreación 3D ilustrativa/.test(e.textContent)); return r ? getComputedStyle(r).display + '/' + getComputedStyle(r).visibility : 'no'; })()
};
