// Espera al 3D, guarda las cajas del texto de la portada, quita el texto y espera 2 fotogramas nuevos
const limite = new Promise((r) => setTimeout(() => r('tiempo agotado'), 90000));
const listo = window.AQF3D.listoPromesa || new Promise((r) => addEventListener('aqf3d:listo', (e) => r(e.detail), { once: true }));
await Promise.race([listo, limite]);
await document.fonts.ready;
const caja = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; };
const cajas = { titulo: caja('.hero__titulo'), promesa: caja('.hero__promesa'), entradilla: caja('.hero__entradilla'), datos: caja('.hero__datos') };
const st = document.createElement('style');
st.textContent = '.agua-sec *:not(.boton):not(.boton *){color:transparent!important;text-shadow:none!important;}.hero__datos li::before{visibility:hidden}';
document.head.appendChild(st);
const n0 = window.Agua && Agua._nivel3 ? Agua._nivel3.info().fotogramas : 0;
for (let i = 0; i < 200; i++) {
  await new Promise((r) => requestAnimationFrame(r));
  if (!window.Agua || !Agua._nivel3 || Agua._nivel3.info().fotogramas >= n0 + 2) break;
}
await new Promise((r) => setTimeout(r, 300));
return { cajas, dpr: devicePixelRatio };
