// Rendimiento de la escena 3D de la propuesta 5 en un navegador de verdad (para qa-shot.mjs --eval-file).
// Espera a la escena, la mantiene «despierta» (sin actividad baja a 30 fps a los 4 s) y lee
// window.AQF3D.rendimiento() en la portada, en el configurador y a mitad de la obra: nivel, GPU que ve la
// página, escalón de la calibración y sus medidas, resolución, fps y p90 de los fotogramas pintados.
// Uso (ver docs/rendimiento-navegadores.md):
//   node tools/qa-shot.mjs "http://localhost:8000/05-tu-primer-chapuzon/?limpio&rendimiento" /tmp/qa/p5-brave --widths=1440 --no-scroll --gpu --wait=3000 --eval-file=tools/medir-p5.js --chrome="C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe"
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
const A = window.AQF3D;
const t0 = performance.now();
await Promise.race([A && A.listoPromesa, esperar(45000)]);
const listoEn = Math.round(performance.now() - t0);
const vivo = setInterval(() => window.dispatchEvent(new Event('pointermove')), 400);
const leer = () => (A && A.rendimiento ? A.rendimiento() : null);
const tramo = async (nombre, y) => {
  if (y !== undefined) window.scrollTo({ top: y, left: 0, behavior: 'instant' });
  await esperar(7000);
  const r = leer();
  return r ? { tramo: nombre, fps: r.fps, p90ms: r.p90ms, escalon: r.escalon, de: r.de, recortes: r.recortes.join(' '), dpr: r.dpr, lienzo: r.lienzo.join('x') } : { tramo: nombre, sin3d: true };
};
const fuera = [];
const sin3D = document.documentElement.classList.contains('sin-3d');
if (!sin3D) {
  fuera.push(await tramo('portada'));
  const disena = document.getElementById('disena'), obra = document.getElementById('obra');
  if (disena) fuera.push(await tramo('configurador', disena.getBoundingClientRect().top + scrollY + 2));
  if (obra) fuera.push(await tramo('obra', obra.getBoundingClientRect().top + scrollY + obra.offsetHeight * 0.45));
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
}
clearInterval(vivo);
const r = leer();
return {
  navegador: navigator.userAgent.replace(/^Mozilla\/5\.0 /, '').slice(0, 140),
  listoEnMs: listoEn,
  sin3D,
  estado: A && A.estado ? { respaldo: !!A.estado.respaldo, motivo: A.estado.motivo || null } : null,
  nivel: r && r.nivel, gpu: r && r.gpu, motivos: r && r.motivos,
  calibracion: r && r.calibracion,
  tramos: fuera,
  cambiosDelGobernador: r && r.cambios,
  sondeos: r && r.sondeos
};
