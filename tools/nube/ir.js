// ir.js — para `qa-shot.mjs --eval-file=tools/nube/ir.js` con `?ir=` en la URL: espera al 3D como
// esperar-3d.js, baja a una sección y espera fotogramas nuevos y a que acaben las transiciones CSS.
//   ?ir=1200            → a 1200 px desde arriba
//   ?ir=piscinas        → al principio del elemento con id «piscinas»
//   ?ir=piscinas:-150   → 150 px por encima de él
// Fotogramas: si la página da un contador (la propuesta 1: Agua._nivel3.info().fotogramas; cualquiera:
// window.AQF3D.fotogramas), espera a que avance 2; si no, 6 cuadros del navegador (tope de 60 s).
// Usar --wait=3000 o más: con WebGL por software, cada fotograma tarda 1-2 s.
const limite = new Promise((r) => setTimeout(() => r('tiempo agotado (90 s)'), 90000));
// Sin window.AQF3D (páginas sin assets/3d/importmap.js: la v1, las propuestas 2 y 4) no hay nada que esperar.
const listo = !window.AQF3D ? Promise.resolve('sin 3D común') : (window.AQF3D.listoPromesa
  || new Promise((r) => addEventListener('aqf3d:listo', (e) => r(e.detail), { once: true })));
const resultado = await Promise.race([listo, limite]);
await document.fonts.ready;

const destino = new URLSearchParams(location.search).get('ir') || '0';
let y = 0;
if (/^-?\d+(\.\d+)?$/.test(destino)) y = parseFloat(destino);
else {
  const [id, desplazamiento] = destino.split(':');
  const el = document.getElementById(id);
  if (el) y = el.getBoundingClientRect().top + scrollY + (parseFloat(desplazamiento) || 0);
}
window.scrollTo({ top: y, behavior: 'instant' });

const cuadro = () => new Promise((r) => requestAnimationFrame(r));
const contador = () => {
  try {
    if (window.Agua && Agua._nivel3 && Agua._nivel3.info) return Agua._nivel3.info().fotogramas;
    if (window.AQF3D && Number.isFinite(window.AQF3D.fotogramas)) return window.AQF3D.fotogramas;
  } catch (e) { /* sin contador */ }
  return null;
};
const t0 = performance.now(), n0 = contador();
if (n0 === null) for (let i = 0; i < 6; i++) await cuadro();
else while ((contador() ?? Infinity) < n0 + 2 && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 100));

// Transiciones y animaciones CSS finitas que haya disparado la llegada (tope de 4 s)
const t1 = performance.now(), TOPE = 4000;
let pendientes = 0;
for (;;) {
  await cuadro(); await cuadro();
  const vivas = document.getAnimations().filter((a) => a.playState === 'running'
    && a.effect && Number.isFinite(a.effect.getComputedTiming().endTime));
  pendientes = vivas.length;
  const queda = TOPE - (performance.now() - t1);
  if (!pendientes || queda <= 0) break;
  await Promise.race([Promise.all(vivas.map((a) => a.finished.catch(() => null))), new Promise((r) => setTimeout(r, queda))]);
}
await cuadro(); await cuadro();
return {
  resultado: String(resultado && resultado.nombre || resultado),
  y: Math.round(scrollY),
  fotogramas: contador(),
  animacionesSinAcabar: pendientes,
  estado: window.AQF3D && window.AQF3D.estado
};
