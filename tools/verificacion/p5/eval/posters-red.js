// ¿Qué póster se ha descargado? currentSrc de img.escenario-foto, si la pantalla cuenta como vertical y las peticiones de poster-* (inicio, bytes)
await new Promise((r) => setTimeout(r, 1500));
const img = document.querySelector('.escenario-foto');
return {
  ancho: innerWidth, alto: innerHeight, mqVertical: matchMedia('(max-aspect-ratio: 1/1)').matches, currentSrc: img && img.currentSrc.split('/').pop(),
  entradas: performance.getEntriesByType('resource').filter((e) => /poster/.test(e.name)).map((e) => [e.name.split('/').pop(), Math.round(e.startTime), e.initiatorType, e.transferSize, e.encodedBodySize, e.renderBlockingStatus || ''])
};
