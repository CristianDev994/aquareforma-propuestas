// Espera al 3D, quita el texto (deja fondos, sombras y botones) y devuelve el estado: para medir el
// contraste del fondo detrás del texto
const limite = new Promise((r) => setTimeout(() => r('tiempo agotado'), 90000));
const listo = window.AQF3D.listoPromesa || new Promise((r) => addEventListener('aqf3d:listo', (e) => r(e.detail), { once: true }));
await Promise.race([listo, limite]);
const ir = new URLSearchParams(location.search).get('ir');
if (ir) { scrollTo({ top: parseFloat(ir), behavior: 'instant' }); }
const st = document.createElement('style');
st.textContent = '.agua-sec *:not(.boton):not(.boton *){color:transparent!important;text-shadow:none!important;}.hero__datos li::before{visibility:hidden}';
document.head.appendChild(st);
const n0 = window.Agua && Agua._nivel3 ? Agua._nivel3.info().fotogramas : 0;
for (let i = 0; i < 200; i++) {
  await new Promise((r) => requestAnimationFrame(r));
  if (!window.Agua || !Agua._nivel3 || Agua._nivel3.info().fotogramas >= n0 + 2) break;
}
await new Promise((r) => setTimeout(r, 300));
return { ok: true };
