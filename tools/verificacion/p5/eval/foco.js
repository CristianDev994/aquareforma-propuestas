// Indicador de foco de teclado en cada parada. En Chrome sin pantalla la ventana no tiene el foco y ni
// :focus ni :focus-visible se cumplen, así que se copian las reglas de :focus-visible de la propia hoja
// con una clase (.qa-foco) en su lugar (mismo estilo, sin inventar nada), se pone la clase a cada parada
// y se mira su contorno o su sombra. Al final, «Desde el mar» con la clase, para la captura.
const limite = new Promise((r) => setTimeout(() => r('tiempo'), 90000));
if (window.AQF3D && window.AQF3D.listoPromesa) await Promise.race([window.AQF3D.listoPromesa, limite]);
await document.fonts.ready;
let copiadas = 0;
const extra = [];
const recorrer = (reglas) => {
  for (const r of reglas) {
    if (r.cssRules && !r.selectorText) { recorrer(r.cssRules); continue; }
    if (r.selectorText && r.selectorText.includes(':focus-visible')) {
      extra.push(r.selectorText.replaceAll(':focus-visible', '.qa-foco') + '{' + r.style.cssText + '}');
      copiadas++;
    }
  }
};
for (const h of document.styleSheets) { try { recorrer(h.cssRules); } catch (e) { /* hoja de otro origen */ } }
const st = document.createElement('style'); st.textContent = extra.join('\n'); document.head.appendChild(st);
const sel = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"])';
const visible = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('[hidden], dialog:not([open]), [inert]') && (r.width > 0 || r.height > 0); };
const paradas = [...document.querySelectorAll(sel)].filter((el) => !el.closest('.propuesta-nav, [data-propuesta-nav]')).filter(visible).filter((el) => el.tabIndex >= 0);
const nombre = (el) => (el.getAttribute('aria-label') || el.textContent || el.value || el.name || el.id || el.tagName).replace(/\s+/g, ' ').trim().slice(0, 40);
const marca = (c) => {
  const cs = getComputedStyle(c);
  if (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2) return 'contorno ' + cs.outlineWidth + ' ' + cs.outlineColor + ' sep ' + cs.outlineOffset;
  if (cs.boxShadow && cs.boxShadow !== 'none') return 'sombra ' + cs.boxShadow.slice(0, 50);
  return null;
};
const sinIndicador = [], tipos = {};
for (const el of paradas) {
  const antes = [el, el.nextElementSibling, el.closest('label')].filter(Boolean).map((c) => getComputedStyle(c).outline + '|' + getComputedStyle(c).boxShadow);
  el.classList.add('qa-foco');
  const cands = [el, el.nextElementSibling, el.closest('label')].filter(Boolean);
  let ind = null;
  cands.forEach((c, i) => {
    if (ind) return;
    const m = marca(c);
    const ahora = getComputedStyle(c).outline + '|' + getComputedStyle(c).boxShadow;
    if (m && (i === 0 || ahora !== antes[i])) ind = (i === 0 ? '' : 'vecino: ') + m;
  });
  if (!ind && el.matches('input[type="range"]')) ind = 'deslizador (pulgar)';
  const k = ind ? ind.split(' ')[0] + (ind.startsWith('vecino') ? ' ' + ind.split(' ')[1] : '') : 'ninguno';
  tipos[k] = (tipos[k] || 0) + 1;
  el.classList.remove('qa-foco');
  if (!ind) sinIndicador.push(el.tagName + (el.className ? '.' + String(el.className).split(' ')[0] : '') + ' «' + nombre(el) + '»');
}
const cfg = document.querySelector('#disena, [data-config]');
if (cfg) cfg.scrollIntoView({ block: 'start' });
await new Promise((r) => setTimeout(r, 2500));
const mar = document.querySelector('[data-vista="mar"]');
if (mar) { mar.focus({ preventScroll: true }); mar.classList.add('qa-foco'); }
// y el pulsado («Jardín») también, para ver los dos anillos en la misma captura
const jar = document.querySelector('[data-vista="jardin"]');
if (jar) jar.classList.add('qa-foco');
await new Promise((r) => setTimeout(r, 800));
return {
  ancho: innerWidth, reglasCopiadas: copiadas, paradas: paradas.length, tipos, sinIndicador,
  focoFinal: mar && nombre(mar), contornoFinal: mar ? getComputedStyle(mar).outline + ' | ' + getComputedStyle(mar).boxShadow : null, pulsado: jar ? getComputedStyle(jar).outline + ' | ' + getComputedStyle(jar).boxShadow : null
};
