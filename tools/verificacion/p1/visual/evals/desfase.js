// desfase.js — simula un fotograma de retraso del lienzo respecto al DOM al hacer scroll rápido (lo que
// pasa en un móvil: el compositor mueve la página antes de que el rAF vuelva a pintar el agua).
// ?ir=<id:desp> como ir.js; ?salto=40 (px que se mueve el DOM antes del siguiente fotograma del 3D).
const listo = !window.AQF3D ? Promise.resolve('sin 3D') : (window.AQF3D.listoPromesa
  || new Promise((r) => addEventListener('aqf3d:listo', (e) => r(e.detail), { once: true })));
await Promise.race([listo, new Promise((r) => setTimeout(r, 90000))]);
await document.fonts.ready;
const qs = new URLSearchParams(location.search);
const destino = qs.get('ir') || '0';
let y = 0;
if (/^-?\d+(\.\d+)?$/.test(destino)) y = parseFloat(destino);
else { const [id, d] = destino.split(':'); const el = document.getElementById(id); if (el) y = el.getBoundingClientRect().top + scrollY + (parseFloat(d) || 0); }
window.scrollTo({ top: y, behavior: 'instant' });
const contador = () => { try { return Agua._nivel3 ? Agua._nivel3.info().fotogramas : null; } catch (e) { return null; } };
const n0 = contador(), t0 = performance.now();
while ((contador() ?? Infinity) < n0 + 3 && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 100));
const salto = parseFloat(qs.get('salto') || '40');
const n1 = contador();
window.scrollTo({ top: y + salto, behavior: 'instant' });
// sin esperar al 3D: la captura sale con el DOM movido y el agua del fotograma anterior
return { y: Math.round(scrollY), fotogramasAntes: n1, fotogramasAhora: contador() };
