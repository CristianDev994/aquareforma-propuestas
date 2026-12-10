// Póster: el lienzo de la portada a 2× en PNG (sin el HTML encima: velo y rótulo los pone la página)
// Ronda 6: el póster es el primer fotograma, así que sale con lo que llega después del «listo» (materiales.js,
// cargarDiferidas: la lona de la sombrilla y la madera) en su color liso. Antes dependía de si esas texturas
// habían llegado al hacer la captura: dos capturas seguidas del póster quieto del móvil salían con la sombrilla
// distinta. Con ?poster no hay «listo» y se espera al límite de 150 s, como siempre.
const limite = new Promise((r) => setTimeout(() => r('tiempo'), 150000));
const t0 = performance.now();
while (!window.AQF_P5 && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 50));
const S = window.AQF_P5;
const diferidasAntes = !!(S.marcas && S.marcas.diferidas);
S.cargarDiferidas = () => Promise.resolve();
await Promise.race([window.AQF3D.listoPromesa, limite]);
if (S.gobernador) S.gobernador.registrar = () => {};   // sin recortes de DPR durante la captura
// por si llegaron antes de poder pararlas: al color liso
['lona', 'madera'].forEach((k) => { const u = S.pbrU && S.pbrU[k]; if (u) u.uPUsa.value = 0; });
if (S.fundidosPBR) S.fundidosPBR.length = 0;
S.dpr = 2; S.redimensionar();
await window.AQF_P5_ir({ seccion: 'portada' });
await new Promise((r) => setTimeout(r, 800));
await window.AQF_P5_ir({ seccion: 'portada' });
const lienzo = S.renderer.domElement;
const png = await new Promise((res) => {
  const p = S.post, orig = p.render;
  p.render = function (dt) { orig.call(p, dt); p.render = orig; res(lienzo.toDataURL('image/png')); };
  S.geoSucia = true; S.despertar();
});
return { w: lienzo.width, h: lienzo.height, dpr: S.dpr, diferidasAntes, png };
