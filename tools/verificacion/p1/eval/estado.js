// Espera al 3D y devuelve el estado del motor y la estadística de la simulación
const limite = new Promise((r) => setTimeout(() => r('tiempo agotado'), 90000));
const listo = window.AQF3D.listoPromesa || new Promise((r) => addEventListener('aqf3d:listo', (e) => r(e.detail), { once: true }));
await Promise.race([listo, limite]);
await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
const n3 = window.Agua && window.Agua._nivel3;
return { info: n3 && n3.info(), sim: n3 && n3.simEstadistica && n3.simEstadistica() };
