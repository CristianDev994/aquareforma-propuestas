// Teclado y accesibilidad básica: un h1, orden de tabulación, indicador de foco visible en cada parada,
// tamaño de los objetivos táctiles y, al final, el foco en el botón «Desde el mar» del configurador
const limite = new Promise((r) => setTimeout(() => r('tiempo'), 90000));
if (window.AQF3D && window.AQF3D.listoPromesa) await Promise.race([window.AQF3D.listoPromesa, limite]);
await document.fonts.ready;
const sel = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"])';
const visible = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('[hidden], dialog:not([open]), [inert]') && (r.width > 0 || r.height > 0); };
const todos = [...document.querySelectorAll(sel)].filter((el) => !el.closest('.propuesta-nav, [data-propuesta-nav]'));
const paradas = todos.filter(visible).filter((el) => el.tabIndex >= 0);
const nombre = (el) => (el.getAttribute('aria-label') || el.textContent || el.value || el.name || el.id || el.tagName).replace(/\s+/g, ' ').trim().slice(0, 40);
const indicador = (el) => {
  // el elemento, o la caja hermana de los radios/casillas ocultos, o el pulgar del deslizador (solo comprobable por CSS)
  const cands = [el];
  if (el.matches('input[type="radio"], input[type="checkbox"]') && el.nextElementSibling) cands.push(el.nextElementSibling);
  for (const c of cands) {
    const cs = getComputedStyle(c);
    if (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2) return 'outline ' + cs.outlineWidth + ' ' + cs.outlineColor;
    if (cs.boxShadow && cs.boxShadow !== 'none') return 'sombra ' + cs.boxShadow.slice(0, 40);
    if (c !== el && cs.borderColor && el.matches(':focus-visible')) { /* sigue */ }
  }
  if (el.matches('input[type="range"]')) return 'pulgar (CSS ::-webkit-slider-thumb)';
  return null;
};
const sinIndicador = [], pequenos = [], orden = [];
const movil = innerWidth < 768;
for (const el of paradas) {
  el.focus({ preventScroll: true });
  if (document.activeElement !== el) continue;
  const fv = el.matches(':focus-visible');
  const ind = indicador(el);
  orden.push(nombre(el));
  if (!ind) sinIndicador.push({ el: el.tagName + (el.className ? '.' + String(el.className).split(' ')[0] : ''), nombre: nombre(el), fv });
  // objetivo táctil: el elemento o su etiqueta (radios y casillas ocultos)
  let caja = el.getBoundingClientRect();
  const lab = el.closest('label');
  if (lab && (caja.width < 2 || caja.height < 2 || getComputedStyle(el).opacity === '0')) caja = lab.getBoundingClientRect();
  const enLinea = el.tagName === 'A' && el.closest('p, li') && getComputedStyle(el).display === 'inline';
  if ((caja.width < 44 || caja.height < 44) && !enLinea) pequenos.push(nombre(el) + ' ' + Math.round(caja.width) + '×' + Math.round(caja.height));
}
document.activeElement && document.activeElement.blur();
// Foco final: el botón «Desde el mar» (tras llevar el configurador a la vista)
const cfg = document.querySelector('#disena, [data-config]');
if (cfg) cfg.scrollIntoView({ block: 'start' });
await new Promise((r) => setTimeout(r, 2500));
const mar = document.querySelector('[data-vista="mar"]');
if (mar) mar.focus();
await new Promise((r) => setTimeout(r, 600));
return {
  ancho: innerWidth, h1: document.querySelectorAll('h1').length, paradas: paradas.length,
  primera: orden[0], ultimas: orden.slice(-3), sinIndicador, pequenos: movil ? pequenos : pequenos.length + ' (solo cuenta en móvil)',
  focoFinal: document.activeElement && nombre(document.activeElement), focoFinalVisible: mar ? mar.matches(':focus-visible') : null,
  outlineFinal: mar ? getComputedStyle(mar).outline : null
};
