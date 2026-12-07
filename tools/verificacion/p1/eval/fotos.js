// ¿Las fotos de una sección se cargan y se pintan con el nivel 3? Baja con ?ir= (como ir.js), espera a que
// las imágenes a la vista estén completas y decodificadas y devuelve su estado.
const limite = new Promise((r) => setTimeout(() => r('tiempo agotado (90 s)'), 90000));
const listo = !window.AQF3D ? Promise.resolve('sin 3D común') : (window.AQF3D.listoPromesa
  || new Promise((r) => addEventListener('aqf3d:listo', (e) => r(e.detail), { once: true })));
await Promise.race([listo, limite]);
await document.fonts.ready;
const destino = new URLSearchParams(location.search).get('ir') || '0';
let y = 0;
if (/^-?\d+(\.\d+)?$/.test(destino)) y = parseFloat(destino);
else { const [id, d] = destino.split(':'); const el = document.getElementById(id); if (el) y = el.getBoundingClientRect().top + scrollY + (parseFloat(d) || 0); }
window.scrollTo({ top: y, behavior: 'instant' });
const vista = () => [...document.images].filter((i) => { const b = i.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight && b.width > 0; });
const t0 = performance.now();
while (performance.now() - t0 < 30000 && vista().some((i) => !i.complete)) await new Promise((r) => setTimeout(r, 250));
const t1 = performance.now();
await Promise.all(vista().map((i) => i.decode().catch(() => null)));
const t2 = performance.now();
let n0 = null; try { n0 = Agua._nivel3.info().fotogramas; } catch (e) {}
const t3 = performance.now();
while (n0 !== null && Agua._nivel3.info().fotogramas < n0 + 3 && performance.now() - t3 < 30000) await new Promise((r) => setTimeout(r, 100));
await new Promise((r) => setTimeout(r, 3000));
return { y: scrollY, nivel: window.AQF3D && window.AQF3D.estado && window.AQF3D.estado.nivel, html: document.documentElement.className,
  esperaCarga: Math.round(t1 - t0), esperaDecod: Math.round(t2 - t1),
  fotos: vista().map((i) => ({ src: (i.currentSrc || i.src).replace(/^https?:\/\/[^/]+/, '').slice(0, 60), completa: i.complete, ancho: i.naturalWidth,
    caja: [Math.round(i.getBoundingClientRect().left), Math.round(i.getBoundingClientRect().top), Math.round(i.getBoundingClientRect().width), Math.round(i.getBoundingClientRect().height)],
    opacidad: getComputedStyle(i).opacity, visib: getComputedStyle(i).visibility })) };
