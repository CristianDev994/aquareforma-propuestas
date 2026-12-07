// Recorre el simulador y el Gantt y devuelve todo lo que enseñan (para comparar con la v1)
const tick = () => new Promise((r) => setTimeout(r, 60));
const txt = (s) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim();
const fire = (el) => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
const leer = () => ({ rango: txt('#sim-rango'), que: txt('#sim-que'), plazo: txt('#sim-plazo'), desglose: txt('#sim-desglose'), pie: txt('#sim-plano-pie'),
  wa: (document.querySelector('#sim-mail')?.getAttribute('href') || '').slice(0, 600) });
await new Promise((r) => setTimeout(r, 800));
const out = {};
const tipos = [...document.querySelectorAll('input[name="tipo"]')].map((i) => i.value);
for (const t of tipos) {
  const r = document.querySelector(`input[name="tipo"][value="${t}"]`); r.checked = true; fire(r); await tick();
  const o = out[t] = { base: leer() };
  for (const [id, v] of [['m2-n', 9], ['uds-n', 3], ['largo-n', 10], ['ancho-n', 5], ['prof-n', 1.8]]) {
    const el = document.getElementById(id); if (el && !el.closest('[hidden]')) { el.value = v; fire(el); }
  }
  await tick(); o.medidas = leer();
  for (const c of document.querySelectorAll('#sim-calidad input[type=radio]')) { c.checked = true; fire(c); await tick(); o['cal-' + c.value] = leer(); }
  const ex = [...document.querySelectorAll('#sim-extras input[type=checkbox]')].filter((e) => !e.closest('[hidden]'));
  for (const e of ex) { e.checked = !e.checked; fire(e); await tick(); o['extra-' + (e.value || e.id)] = leer(); }
  for (const e of ex) { if (e.checked) { e.checked = false; fire(e); } }
  for (const [id, v] of [['m2-n', 5], ['uds-n', 1], ['largo-n', 8], ['ancho-n', 4], ['prof-n', 1.5]]) { const el = document.getElementById(id); if (el) { el.value = v; fire(el); } }
  const c0 = document.querySelector('#sim-calidad input[type=radio]'); if (c0) { c0.checked = true; fire(c0); }
  await tick();
}
for (const g of document.querySelectorAll('input[name="gantt-modo"]')) { g.checked = true; fire(g); await tick(); out['gantt-' + g.value] = txt('#gantt'); }
out.zonas = [...document.querySelectorAll('#sim-zona option')].map((o) => o.textContent.trim()).join('|');
return out;
