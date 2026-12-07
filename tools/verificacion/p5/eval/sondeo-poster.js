// Relevo póster → lienzo: hasta 40 sondeos cada 0,7 s de la clase .listo del escenario, la opacidad del lienzo y el estado del póster
const log = []; const t0 = performance.now();
const esc = document.querySelector('.escenario'), img = document.querySelector('.escenario-foto');
for (let i = 0; i < 40; i++) {
  const c = esc.querySelector('canvas');
  log.push([Math.round(performance.now() - t0), esc.classList.contains('listo') ? 'L' : '-', c ? getComputedStyle(c).opacity.slice(0, 4) : 'x',
    img.complete ? 'img' : 'cargando', getComputedStyle(img).visibility[0], (img.currentSrc || '').split('/').pop(), window.AQF3D && window.AQF3D.estado ? 'S' : '']);
  if (window.AQF3D && window.AQF3D.estado && i > 4) break;
  await new Promise((r) => setTimeout(r, 700));
}
return { ini: performance.timing.loadEventEnd - performance.timing.navigationStart, log };
