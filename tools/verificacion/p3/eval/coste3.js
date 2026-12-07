// Coste por fotograma (con ?debug), agrupando las llamadas a renderer.render de cada fotograma (todas van
// seguidas dentro del mismo requestAnimationFrame): pasadas, llamadas de dibujo y triángulos de
// 1) un fotograma en reposo, 2) uno con el mapa de sombras rehecho y 3) tres girando la cámara (reflejo incluido)
await (window.AQF3D && window.AQF3D.listoPromesa);
await new Promise((r) => setTimeout(r, 1500));
const M = AQF.maqueta3d, r = M.renderer;
function contar(raiz) {
  let tri = 0, mallas = 0, inst = 0;
  raiz.traverseVisible((o) => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry, n = g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0);
    let k = 1;
    if (o.isInstancedMesh) k = o.count;
    else if (g.isInstancedBufferGeometry) k = g.instanceCount === Infinity ? 1 : g.instanceCount;
    tri += (n / 3) * k; mallas++; if (k > 1) inst += k;
  });
  return { tri: Math.round(tri), mallas, inst };
}
const orig = r.render.bind(r);
const G = []; let abierto = false;
r.info.autoReset = false; r.info.reset();
r.render = (s, c) => {
  if (!abierto) { abierto = true; G.push({ pasadas: 0, escena: 0, llamadas: 0, triangulos: 0, sombra: false, ms: 0 }); setTimeout(() => { abierto = false; }, 0); }
  const g = G[G.length - 1], c0 = r.info.render.calls, t0 = r.info.render.triangles, m0 = performance.now();
  if (r.shadowMap.needsUpdate) g.sombra = true;
  const out = orig(s, c);
  g.pasadas++; if (s === M.scene) g.escena++;
  g.llamadas += r.info.render.calls - c0; g.triangulos += r.info.render.triangles - t0; g.ms += Math.round(performance.now() - m0);
  return out;
};
const esperar = async (n, ms) => { const t0 = performance.now(); while (G.length < n && performance.now() - t0 < ms) await new Promise((q) => setTimeout(q, 100)); await new Promise((q) => setTimeout(q, 1500)); };
document.dispatchEvent(new CustomEvent('aqf:stage')); await esperar(1, 20000);
const reposo = G[G.length - 1];
r.shadowMap.needsUpdate = true; document.dispatchEvent(new CustomEvent('aqf:stage')); await esperar(G.length + 1, 20000);
const conSombra = G[G.length - 1];
const n0 = G.length;
document.dispatchEvent(new CustomEvent('aqf:girar', { detail: 1 })); await esperar(n0 + 3, 40000);
const girando = G.slice(n0, n0 + 3);
r.render = orig; r.info.autoReset = true;
return { reposo, conSombra, girando, fotogramas: G.length, escena: contar(M.scene), capa: contar(M.capa), programas: r.info.programs ? r.info.programs.length : null,
  memoria: { ...r.info.memory }, mapaSombra: M.sun.shadow.mapSize.toArray(), buffer: [r.getContext().drawingBufferWidth, r.getContext().drawingBufferHeight], estado: window.AQF3D && window.AQF3D.estado };
