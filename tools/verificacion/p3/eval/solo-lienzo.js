// esperar-3d.js — para `qa-shot.mjs --eval-file=tools/nube/esperar-3d.js`: espera a que la escena 3D
// avise de que su fotograma está listo (window.AQF3D.listoPromesa, que crea assets/3d/importmap.js
// y resuelve nucleo3d.js con senalarListo()) y devuelve su estado. Tope de 90 s. Después espera a las
// fuentes y a que acaben las transiciones y animaciones CSS finitas (tope de 4 s): con WebGL por
// software los fotogramas son lentos y una transición de 0,3 s podía salir a medias en la captura.
const limite = new Promise((r) => setTimeout(() => r('tiempo agotado (90 s)'), 90000));
// Sin window.AQF3D (páginas sin assets/3d/importmap.js: la v1, las propuestas 2 y 4) no hay nada que esperar.
const listo = !window.AQF3D ? Promise.resolve('sin 3D común') : (window.AQF3D.listoPromesa
  || new Promise((r) => addEventListener('aqf3d:listo', (e) => r(e.detail), { once: true })));
const resultado = await Promise.race([listo, limite]);
await document.fonts.ready;
const dosCuadros = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
await dosCuadros();
const t0 = performance.now(), TOPE = 4000;
let pendientes = 0;
for (;;) {
  const vivas = document.getAnimations().filter((a) => a.playState === 'running'
    && a.effect && Number.isFinite(a.effect.getComputedTiming().endTime));
  pendientes = vivas.length;
  const queda = TOPE - (performance.now() - t0);
  if (!pendientes || queda <= 0) break;
  await Promise.race([Promise.all(vivas.map((a) => a.finished.catch(() => null))), new Promise((r) => setTimeout(r, queda))]);
  await dosCuadros();   // por si al acabar una arranca otra (clases que se ponen en cadena)
}
// Solo el lienzo, a toda la ventana (para la imagen de respaldo)
const st = document.createElement('style');
st.textContent = 'html, body { background: #000 !important; } body * { visibility: hidden !important; } #maqueta { visibility: visible !important; position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; z-index: 2147483647 !important; }';
document.head.appendChild(st);
dispatchEvent(new Event('resize'));
await new Promise((r) => setTimeout(r, 9000));
await dosCuadros();
const c = document.getElementById('maqueta');
return { resultado: String(resultado && resultado.nombre || resultado), lienzo: c.width + 'x' + c.height };
