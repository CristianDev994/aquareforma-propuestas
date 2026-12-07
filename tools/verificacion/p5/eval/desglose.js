// Desglose del coste de un fotograma por objeto y por pasada (escena, reflejo, sombra, otras), en la
// portada y desde el mar: onBeforeRender / onBeforeShadow en cada malla cuentan triángulos × instancias.
const limite = new Promise((r) => setTimeout(() => r('tiempo'), 90000));
await Promise.race([window.AQF3D.listoPromesa, limite]);
const S = window.AQF_P5, R = S.renderer;
const dos = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
const cuenta = new Map();
const desc = (o) => {
  const m = Array.isArray(o.material) ? o.material[0] : o.material;
  const key = m && m.customProgramCacheKey ? String(m.customProgramCacheKey()).slice(0, 18) : '';
  const g = o.geometry, n = g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0);
  let p = o; const cadena = []; while (p && p !== S.scene && cadena.length < 3) { cadena.push(p.type + (p.name ? ':' + p.name : '')); p = p.parent; }
  const wp = o.getWorldPosition(new o.position.constructor());
  return `${o.type}${o.isInstancedMesh ? '×' + o.count : ''} ${m ? m.type.replace('Material', '') : ''} ${key} v${n} capa${o.layers.mask} @(${wp.x.toFixed(0)},${wp.y.toFixed(0)},${wp.z.toFixed(0)}) ${cadena.slice(1).join('<')}`;
};
const tris = (o) => { const g = o.geometry; const n = g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0); const dr = g.drawRange; const c = Math.min(n, dr.count === Infinity ? n : dr.count); return (o.isMesh ? c / 3 : c) * (o.isInstancedMesh ? o.count : 1); };
let pasada = 'otra';
const nombreCam = (c) => c === S.camera ? 'escena' : (c.isPerspectiveCamera && c.layers.mask === 1 ? 'reflejo' : (c.isOrthographicCamera ? 'orto' : 'otra'));
S.scene.traverse((o) => {
  if (!(o.isMesh || o.isPoints || o.isLine)) return;
  const ob = o.onBeforeRender, os = o.onBeforeShadow;
  o.onBeforeRender = function (r, s, cam, g, m, gr) { if (pasada === 'medir') { const k = desc(o); const e = cuenta.get(k) || { escena: 0, reflejo: 0, sombra: 0, orto: 0, otra: 0, llamadas: 0 }; e[nombreCam(cam)] += tris(o); e.llamadas++; cuenta.set(k, e); } return ob && ob.apply(this, arguments); };
  o.onBeforeShadow = function () { if (pasada === 'medir') { const k = desc(o); const e = cuenta.get(k) || { escena: 0, reflejo: 0, sombra: 0, orto: 0, otra: 0, llamadas: 0 }; e.sombra += tris(o); e.llamadas++; cuenta.set(k, e); } return os && os.apply(this, arguments); };
});
async function medir(sombra) {
  await dos(); await dos();
  cuenta.clear(); R.info.autoReset = false; R.info.reset();
  if (sombra) { S.sombraSucia = true; if (S.luzSol) S.luzSol.shadow.needsUpdate = true; }
  pasada = 'medir'; S.despertar(); await dos(); pasada = 'otra';
  const info = { llamadas: R.info.render.calls, triangulos: R.info.render.triangles };
  R.info.autoReset = true; R.info.reset();
  const lista = [...cuenta.entries()].map(([k, e]) => [k, e, e.escena + e.reflejo + e.sombra + e.orto + e.otra]).sort((a, b) => b[2] - a[2]);
  const suma = { escena: 0, reflejo: 0, sombra: 0, orto: 0, otra: 0, llamadas: 0 };
  lista.forEach(([, e]) => { for (const k in suma) suma[k] += e[k]; });
  return { info, suma, top: lista.slice(0, 22).map(([k, e, t]) => Math.round(t / 1000) + 'k e' + Math.round(e.escena / 1000) + ' r' + Math.round(e.reflejo / 1000) + ' s' + Math.round(e.sombra / 1000) + ' | ' + k) };
}
const out = {};
out.portadaSinSombra = await medir(false);
out.portadaConSombra = await medir(true);
await window.AQF_P5_ir({ seccion: 'disena', vista: 'mar' });
out.marSinSombra = await medir(false);
return out;
