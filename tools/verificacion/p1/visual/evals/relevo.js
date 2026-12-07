// relevo.js — mide cuándo toma el relevo el 3D tras cargar (sin ?t= ni ?intro=)
const t0 = performance.now();
const marcas = [];
let antes = '';
while (performance.now() - t0 < 120000) {
  const n3 = !!(window.Agua && Agua._nivel3);
  const c = document.querySelector('#agua-lienzo-3d');
  const s = (n3 ? 'n3' : 'n1') + (c ? ' lienzo3d op=' + getComputedStyle(c).opacity : '');
  if (s !== antes) { marcas.push([Math.round(performance.now()), s]); antes = s; }
  if (n3 && c && getComputedStyle(c).opacity === '1') break;
  await new Promise((r) => setTimeout(r, 50));
}
return { marcas, navegacion: performance.getEntriesByType('navigation')[0]?.loadEventEnd };
