// esperar-3d.js — para `qa-shot.mjs --eval-file=tools/nube/esperar-3d.js`: espera a que la escena 3D
// avise de que su fotograma está listo (window.AQF3D.listoPromesa, que crea assets/3d/importmap.js
// y resuelve nucleo3d.js con senalarListo()) y devuelve su estado. Tope de 90 s.
const limite = new Promise((r) => setTimeout(() => r('tiempo agotado (90 s)'), 90000));
const listo = (window.AQF3D && window.AQF3D.listoPromesa)
  || new Promise((r) => addEventListener('aqf3d:listo', (e) => r(e.detail), { once: true }));
const resultado = await Promise.race([listo, limite]);
await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
return { resultado: String(resultado && resultado.nombre || resultado), estado: window.AQF3D && window.AQF3D.estado };
