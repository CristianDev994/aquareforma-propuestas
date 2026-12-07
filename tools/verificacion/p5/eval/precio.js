// Precio en vivo: varios diseños, se leen rango, m², m³, plazo, anuncio y enlaces (WhatsApp ×2 y email)
await new Promise((r) => setTimeout(r, 1500));
const casos = [
  { tipo: 'clasica', largo: 8, ancho: 4, prof: 1.6, gresite: 'turquesa', coronacion: 'piedra-clara', extras: [] },
  { tipo: 'desbordante', largo: 10, ancho: 4.5, prof: 1.8, gresite: 'azul', coronacion: 'piedra-arena', extras: ['led'] },
  { tipo: 'cascada', largo: 6, ancho: 3, prof: 1.4, gresite: 'arena', coronacion: 'madera', extras: ['escalera', 'cascada'] },
  { tipo: 'playa', largo: 12, ancho: 6, prof: 2.2, gresite: 'grafito', coronacion: 'piedra-clara', extras: ['led', 'escalera', 'cascada', 'bombaCalor'] },
  { tipo: 'clasica', largo: 5, ancho: 2.5, prof: 1.2, gresite: 'blanco', coronacion: 'piedra-clara', extras: ['bombaCalor'] }
];
const fijar = (sel, v) => { const el = document.querySelector(sel); if (!el) return 'falta ' + sel; el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return null; };
const marcar = (name, v) => { const el = document.querySelector(`input[name="${name}"][value="${v}"]`); if (!el) return 'falta ' + name + '=' + v; if (!el.checked) el.click(); return null; };
const out = [];
for (const c of casos) {
  const errores = [];
  errores.push(marcar('tipo', c.tipo));
  errores.push(fijar('#cfg-largo', c.largo), fijar('#cfg-ancho', c.ancho), fijar('#cfg-prof', c.prof));
  errores.push(marcar('gresite', c.gresite), marcar('coronacion', c.coronacion));
  document.querySelectorAll('input[name="extra"]').forEach((el) => { const quiero = c.extras.includes(el.value); if (el.checked !== quiero) el.click(); });
  await new Promise((r) => setTimeout(r, 900));   // la cifra corre 0,42 s hasta el precio final
  const t = (s) => { const el = document.querySelector(s); return el ? el.textContent.replace(/\s+/g, ' ').trim() : null; };
  const wa = [...document.querySelectorAll('[data-cfg-wa]')].map((a) => decodeURIComponent(a.getAttribute('href')));
  const em = document.querySelector('[data-cfg-email]');
  const extrasPrecio = [...document.querySelectorAll('[data-precio-extra]')].map((e) => e.getAttribute('data-precio-extra') + ':' + e.textContent.trim());
  const marcado = c.extras.length ? [...document.querySelectorAll('input[name="extra"]:checked')].map((e) => e.value) : [];
  out.push({ caso: c, errores: errores.filter(Boolean), rango: t('[data-cfg-rango]'), m2: t('[data-cfg-m2]'), m3: t('[data-cfg-m3]'), plazo: t('[data-cfg-plazo]'), anuncio: t('[data-cfg-anuncio]'), wa, email: em ? decodeURIComponent(em.getAttribute('href')) : null, extrasPrecio, marcado, config: JSON.stringify(window.AQF && window.AQF.config) });
}
return out;
