// genplan.mjs — escribe en la carpeta actual los planes plan-A.json … plan-I.json de la revisión visual de la P3 para
// multi3.mjs (run.sh lo llama en su carpeta de salida). A: 1440 en nivel 3, 38 momentos del recorrido (t0000 y TS) y
// las 9 fichas · B: 390 en nivel 2 (13 momentos, botón Terminado y 5 fichas) y en nivel 3 · C: calidad por defecto
// · D: 10 vistas fijas (?vista=) · E: tarde, anochecer y AgX · F: movimiento reducido y nivel 0 · G: 45 fotogramas
// de la entrada · H: abrir, siguiente y cerrar una ficha · I: el botón Terminado.
// OJO: irT() copia tramos() de 03-del-plano-a-tu-casa/js/main.js (PTS, rama de escritorio y de móvil): si cambia
// allí, cámbialo aquí, o los «t» pedidos no casarán con AQF.stage.t (cada estado devuelve el pedido y el real).
import fs from 'node:fs';
const B = 'http://127.0.0.1:8000/03-del-plano-a-tu-casa/?limpio';
const IRT = `const irT = async (T) => {
  const stage = document.querySelector('.stage'); const pasos = [...stage.querySelectorAll('.step')]; const vh = innerHeight;
  const s1 = pasos[0].offsetTop, s2 = pasos[1].offsetTop, s3 = pasos[2].offsetTop;
  const card3 = pasos[2].querySelector('.step__card'); const topFijo = card3 ? parseFloat(getComputedStyle(card3).top) || 100 : 100;
  const yTerm = s3 - topFijo; const tP = (n) => AQF.FASES.find((f) => f.paso === n).t;
  let PTS = [[0,0],[s1 - vh*0.3, 0],[s2 - vh*0.3, tP(2)],[s3 - vh*0.75, tP(3)],[yTerm,1],[yTerm+1,1]];
  if (innerWidth < 768) { const fin = s3 - vh*0.95, acab = fin - vh*0.45, sube = s2 - vh*0.4; if (acab > sube + 10) PTS = [[0,0],[s1 - vh*0.45,0],[sube,tP(2)],[acab,tP(3)],[fin,1],[fin+1,1]]; }
  let y = PTS[PTS.length-1][0];
  if (T <= 0) y = 0; else for (let i = 1; i < PTS.length; i++) { const a = PTS[i-1], b = PTS[i]; if (b[1] >= T && b[1] > a[1]) { y = a[0] + (b[0]-a[0])*((T-a[1])/(b[1]-a[1])); break; } }
  window.scrollTo({ top: stage.getBoundingClientRect().top + scrollY + y, behavior: 'instant' });
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return { pedido: T, t: AQF.stage.t };
};`;
const tState = (T) => ({ name: 't' + String(Math.round(T * 1000)).padStart(4, '0'), js: `${IRT} return await irT(${T});` });
const ficha = (id) => ({ name: 'ficha-' + id, js: `const d = document.getElementById('ficha'); if (d.open) d.close(); await new Promise(r => setTimeout(r, 300)); AQF.abrirFicha('${id}'); return AQF.ficha;` });
const cerrar = { name: 'cerrar', js: `const d = document.getElementById('ficha'); if (d.open) d.close(); return true;`, shot: false };
const FICHAS = ['piscina', 'cocina', 'bano', 'suelos', 'fachada', 'terraza', 'instalaciones', 'pladur', 'jardin'];
const TS = [0.02, 0.05, 0.07, 0.09, 0.11, 0.13, 0.15, 0.18, 0.2, 0.22, 0.25, 0.27, 0.29, 0.32, 0.355, 0.38, 0.41, 0.44, 0.465, 0.49, 0.52, 0.54, 0.56, 0.58, 0.6, 0.63, 0.66, 0.69, 0.72, 0.75, 0.78, 0.81, 0.84, 0.87, 0.9, 0.95, 1.0];
const planes = {
  A: [{ name: 'A1440alta', url: `${B}&calidad=alta&t=8&debug`, width: 1440,
    states: [{ name: 't0000', js: `scrollTo({top:0,behavior:'instant'}); return AQF.stage.t;` }, ...TS.map(tState), ...FICHAS.map(ficha), cerrar] }],
  B: [{ name: 'B390media', url: `${B}&calidad=media&t=8&debug`, width: 390,
    states: [{ name: 't0000', js: `scrollTo({top:0,behavior:'instant'}); return AQF.stage.t;` }, ...[0.07, 0.13, 0.2, 0.27, 0.355, 0.465, 0.56, 0.63, 0.72, 0.84, 0.95, 1.0].map(tState),
      { name: 'boton-terminado', js: `document.querySelector('[data-modo="terminado"]').click(); await new Promise(r => setTimeout(r, 2500)); return AQF.stage.t;` },
      ...['piscina', 'bano', 'instalaciones', 'cocina', 'jardin'].map(ficha), cerrar] },
  { name: 'B390alta', url: `${B}&calidad=alta&t=8&debug`, width: 390,
    states: [{ name: 't0000', js: `scrollTo({top:0,behavior:'instant'}); return AQF.stage.t;` }, ...[0.465, 0.84, 1.0].map(tState), ficha('piscina'), cerrar] }],
  C: [{ name: 'C1440defecto', url: `${B}&t=8&debug`, width: 1440,
    states: [{ name: 't0000', js: `scrollTo({top:0,behavior:'instant'}); return AQF.stage.t;` }, ...[0.27, 0.465, 0.72, 0.84, 1.0].map(tState), ficha('piscina'), cerrar] },
  { name: 'C390defecto', url: `${B}&t=8&debug`, width: 390,
    states: [{ name: 't0000', js: `scrollTo({top:0,behavior:'instant'}); return AQF.stage.t;` }, ...[0.465, 0.84, 1.0].map(tState)] }],
  D: [
    ['piscinacerca', 'modo=terminado&vista=6,2.2,13,-2,0,4'],
    ['terreno', 'modo=terminado&vista=-14,3,16,-6,0,6'],
    ['escalera', 'modo=terminado&vista=3.4,1.5,7.6,1.2,-0.3,3.9'],
    ['pelo', 'modo=terminado&vista=6,1.2,6,9,0,2'],
    ['tapas', 'etapa=0.42&vista=9,9,12,-3,1.5,-2'],
    ['ojo-jardin', 'modo=terminado&vista=8,1.65,10,-3,2.2,-2'],
    ['fachada-oeste', 'modo=terminado&vista=-17,3.5,2,-6,3,-3'],
    ['porche', 'modo=terminado&vista=-4,1.7,7.5,-6,1.6,0.5'],
    ['aereo', 'modo=terminado&vista=20,22,30,-2,0,0'],
    ['obra-ras', 'etapa=0.465&vista=7,1.7,9,-3,2,-2']
  ].map(([n, q]) => ({ name: 'D-' + n, url: `${B}&calidad=alta&t=8&${q}`, width: 1440, states: [{ name: 'v', wait: false, sleep: 500 }] })),
  E: [
    ['tarde', 'etapa=1&hora=tarde'], ['anochecer', 'etapa=1&hora=anochecer'], ['dia-terminado-agx', 'etapa=1&tono=agx']
  ].map(([n, q]) => ({ name: 'E-' + n, url: `${B}&calidad=alta&t=8&${q}`, width: 1440, states: [{ name: 'v', wait: false, sleep: 500 }] })),
  F: [{ name: 'F-rm1440', url: `${B}`, width: 1440, rm: true, states: [{ name: 'v', wait: false, sleep: 500 }] },
      { name: 'F-rm390', url: `${B}`, width: 390, rm: true, states: [{ name: 'v', wait: false, sleep: 500 }] },
      { name: 'F-nivel0', url: `${B}&nivel=0&modo=terminado`, width: 1440, states: [{ name: 'v', wait: false, sleep: 500 }] }],
  G: [{ name: 'G-intro1440', url: `${B}&calidad=alta`, width: 1440, listo: false, wait: 300, states: [{ name: 'seq', wait: false, sleep: 0, frames: 45, every: 1200 }] }],
  H: [{ name: 'H-ficha1440', url: `${B}&calidad=alta&modo=terminado`, width: 1440,
    states: [{ name: 'abrir', js: `AQF.abrirFicha('piscina'); return 1;`, wait: false, sleep: 0, frames: 14, every: 900 },
             { name: 'siguiente', js: `document.querySelectorAll('.ficha__paso')[1].click(); return AQF.ficha;`, wait: false, sleep: 0, frames: 12, every: 900 },
             { name: 'cerrar', js: `document.getElementById('ficha').close(); return 1;`, wait: false, sleep: 0, frames: 12, every: 900 }] }],
  I: [{ name: 'I-boton1440', url: `${B}&calidad=alta`, width: 1440, waitListoMs: 240000,
    states: [{ name: 'clic-terminado', js: `document.querySelector('[data-modo="terminado"]').click(); return 1;`, wait: false, sleep: 0, frames: 24, every: 700 }] }]
};
for (const [k, v] of Object.entries(planes)) fs.writeFileSync(`plan-${k}.json`, JSON.stringify(v, null, 1));
console.log(Object.keys(planes).join(' '));
