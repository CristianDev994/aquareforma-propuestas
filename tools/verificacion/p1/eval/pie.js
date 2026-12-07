// Como tools/nube/ir.js, pero baja hasta que la pared del pie (el fondo del último vaso) quede en la
// fracción ?pie=0.75 de la altura de la ventana (1 = abajo del todo). Solo para capturas de la etapa 4.
const limite = new Promise((r) => setTimeout(() => r('tiempo agotado (90 s)'), 90000));
const listo = !window.AQF3D ? Promise.resolve('sin 3D común') : (window.AQF3D.listoPromesa
  || new Promise((r) => addEventListener('aqf3d:listo', (e) => r(e.detail), { once: true })));
const resultado = await Promise.race([listo, limite]);
await document.fonts.ready;
const f = parseFloat(new URLSearchParams(location.search).get('pie') || '0.75');
const info = window.Agua && Agua._nivel3 && Agua._nivel3.info ? Agua._nivel3.info() : null;
const vasos = info ? info.vasos : [];
const ult = vasos[vasos.length - 1];
const yB = ult ? ult.yB : document.querySelector('.pie').getBoundingClientRect().top + scrollY;
window.scrollTo({ top: yB - f * innerHeight, behavior: 'instant' });
const cuadro = () => new Promise((r) => requestAnimationFrame(r));
const contador = () => { try { return Agua._nivel3.info().fotogramas; } catch (e) { return null; } };
const t0 = performance.now(), n0 = contador();
if (n0 === null) for (let i = 0; i < 6; i++) await cuadro();
else while ((contador() ?? Infinity) < n0 + 3 && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 100));
await cuadro(); await cuadro();
return { resultado: String(resultado && resultado.nombre || resultado), y: Math.round(scrollY), yB, f,
  pie: document.querySelector('.pie').getBoundingClientRect().top, alto: document.documentElement.scrollHeight,
  fotogramas: contador(), estado: window.AQF3D && window.AQF3D.estado };
