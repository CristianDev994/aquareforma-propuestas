// Coste y peso (necesita ?debug): en la portada, el jardín, la obra (fase 3,5), «Desde el mar» y «Desde arriba»
// fuerza el repintado de sombras y pinta un fotograma con renderer.info.autoReset = false (llamadas, triángulos,
// texturas y programas de todas las pasadas), más los bytes descargados por tipo. Devuelve un JSON en texto.
const limite = new Promise((r) => setTimeout(() => r('tiempo'), 90000));
await Promise.race([window.AQF3D.listoPromesa, limite]);
const S = window.AQF_P5, R = S.renderer;
const dos = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
async function medir() {
  await dos(); await dos();
  R.info.autoReset = false; R.info.reset();
  S.sombraSucia = true; if (S.luzSol) S.luzSol.shadow.needsUpdate = true;
  S.despertar(); await dos();
  const o = { llamadas: R.info.render.calls, triangulos: R.info.render.triangles, pintados: R.info.render.frame, geometrias: R.info.memory.geometries, texturas: R.info.memory.textures, programas: R.info.programs ? R.info.programs.length : null };
  R.info.autoReset = true; R.info.reset();
  return o;
}
function recursos() {
  const g = {};
  for (const e of performance.getEntriesByType('resource')) {
    const u = e.name.replace(location.origin, '');
    let k = /\.js(\?|$)/.test(u) ? 'js' : /hdri\//.test(u) ? 'cielo' : /texturas\//.test(u) ? 'texturas' : /modelos\//.test(u) ? 'modelos' : /img\/poster/.test(u) ? 'poster' : /fonts|fontshare/.test(u) ? 'fuentes' : /unsplash/.test(u) ? 'fotos' : 'otros';
    g[k] = g[k] || { n: 0, kb: 0, lista: [] };
    g[k].n++; g[k].kb += (e.encodedBodySize || e.transferSize || 0) / 1024;
    if (k === 'js') g[k].lista.push(u.split('?')[0]);
    else if (k !== 'fuentes' && k !== 'otros') g[k].lista.push(u.split('/').slice(-2).join('/') + ':' + Math.round((e.encodedBodySize || 0) / 1024));
  }
  for (const k in g) g[k].kb = Math.round(g[k].kb);
  return g;
}
const portada = await medir();
const pesoPortada = recursos();
await window.AQF_P5_ir({ vista: 'jardin' });
const jardin = await medir();
await window.AQF_P5_ir({ fase: 3.5 });
await new Promise((r) => setTimeout(r, 4000));
await window.AQF_P5_ir({ fase: 3.5 });
const obra = await medir();
const pesoObra = recursos();
await window.AQF_P5_ir({ seccion: 'disena', vista: 'mar' });
const mar = await medir();
await window.AQF_P5_ir({ seccion: 'disena', vista: 'arriba' });
const arriba = await medir();
const img = document.querySelector('.escenario-foto');
const posterUsado = img ? img.currentSrc.split('/').pop() : null;
window.__peso = { nivel: S.nivel, dpr: S.dpr, movil: S.calidad.movil, briznas: !!S.briznas, posterUsado, portada, jardin, obra, mar, arriba, pesoPortada, pesoObra };
return JSON.stringify(window.__peso);
