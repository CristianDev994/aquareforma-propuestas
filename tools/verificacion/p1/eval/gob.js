// Espera al aviso de «listo» y devuelve el estado del gobernador (o de la bajada al nivel 1)
const limite = new Promise((r) => setTimeout(() => r('tiempo agotado'), 120000));
const listo = window.AQF3D.listoPromesa || new Promise((r) => addEventListener('aqf3d:listo', (e) => r(e.detail), { once: true }));
const res = await Promise.race([listo, limite]);
await document.fonts.ready;
for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
await new Promise((r) => setTimeout(r, 1500));
const i3 = window.Agua && Agua._nivel3 ? Agua._nivel3.info() : null;
return {
  res: res && res.nombre ? res.nombre : String(res), estado: window.AQF3D.estado,
  agua3d: document.documentElement.classList.contains('agua-3d'), sinWebgl: document.documentElement.classList.contains('sin-webgl'),
  ok: Agua.ok, bajada: Agua._bajada || null,
  lienzos: [...document.querySelectorAll('.agua canvas')].map((c) => c.id + ' ' + c.width + 'x' + c.height + ' ' + getComputedStyle(c).display + ' op ' + getComputedStyle(c).opacity),
  gob: i3 && i3.gobernador, caus: i3 && i3.causticas, sim: i3 && i3.sim, escala: i3 && i3.escala
};
