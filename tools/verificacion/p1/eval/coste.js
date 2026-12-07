// Espera al 3D (y, con ?pie=f, baja hasta la pared del pie como pie.js) y devuelve Agua._nivel3.info() con las
// cuentas de dibujo del último fotograma (llamadas, triángulos)
const limite = new Promise((r) => setTimeout(() => r('tiempo agotado'), 90000));
const listo = window.AQF3D && (window.AQF3D.listoPromesa || new Promise((r) => addEventListener('aqf3d:listo', (e) => r(e.detail), { once: true })));
const estado = await Promise.race([listo, limite]);
const q = new URLSearchParams(location.search);
const A = window.Agua;
if (!A || !A._nivel3) return { estado, error: 'sin 3D' };
if (q.has('pie')) {
  const v = A._nivel3.info().vasos, u = v[v.length - 1];
  scrollTo({ top: u.yB - parseFloat(q.get('pie')) * innerHeight, behavior: 'instant' });
}
const n0 = A._nivel3.info().fotogramas;
const t0 = performance.now();
while (A._nivel3.info().fotogramas < n0 + 3 && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 100));
const i = A._nivel3.info();
delete i.vasos;
return { nivel: A._nivel3.nivel, estado: window.AQF3D.estado, w: innerWidth, h: innerHeight, dpr: devicePixelRatio, info: i };
