// Póster: el lienzo de la portada a 2× en PNG (sin el HTML encima: velo y rótulo los pone la página)
const limite = new Promise((r) => setTimeout(() => r('tiempo'), 150000));
await Promise.race([window.AQF3D.listoPromesa, limite]);
const S = window.AQF_P5;
if (S.gobernador) S.gobernador.registrar = () => {};   // sin recortes de DPR durante la captura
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
return { w: lienzo.width, h: lienzo.height, dpr: S.dpr, png };
