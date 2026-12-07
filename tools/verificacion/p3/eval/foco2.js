// El foco por código no casa :focus-visible en esta captura: copia las reglas :focus-visible de los puntos a la
// clase .qa-foco (tal cual) y prueba al lado una variante con banda azul fuera del anillo (.qa-doble)
await (window.AQF3D && window.AQF3D.listoPromesa);
await new Promise((r) => setTimeout(r, 1200));
const css = [];
for (const sh of document.styleSheets) {
  let reglas; try { reglas = sh.cssRules; } catch (e) { continue; }
  for (const r of reglas) if (r.selectorText && r.selectorText.includes('.hotspot:focus-visible')) {
    css.push(r.cssText.split('.hotspot:focus-visible').join('.hotspot.qa-foco'));
    css.push(r.cssText.split('.hotspot:focus-visible').join('.hotspot.qa-doble'));
  }
}
css.push('.hotspot.qa-doble .hotspot__txt { outline-offset: 0 !important; box-shadow: 0 0 0 6px var(--abismo) !important; }');
css.push('.hotspot.qa-doble .hotspot__dot { box-shadow: inset 0 0 0 2px var(--abismo); }');
const st = document.createElement('style'); st.textContent = css.join('\n'); document.head.appendChild(st);
const p = (id) => document.querySelector('button.hotspot[data-ficha="' + id + '"]');
for (const id of ['piscina', 'instalaciones']) p(id) && p(id).classList.add('qa-foco');
for (const id of ['jardin', 'bano']) p(id) && p(id).classList.add('qa-doble');
await new Promise((r) => setTimeout(r, 900));
const caja = (id) => { const b = p(id); if (!b) return null; const r = b.getBoundingClientRect(); return [id, Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; };
return { reglas: css.length, cajas: ['piscina', 'instalaciones', 'jardin', 'bano'].map(caja) };
