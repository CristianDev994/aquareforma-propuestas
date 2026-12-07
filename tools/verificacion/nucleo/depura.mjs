// Traza del Gobernador de assets/3d/nucleo3d.js en Node: cuándo recorta y cuándo vuelve a subir.
// Uso: AQF_NPM=/tmp/aqf-bloc/npm node tools/verificacion/nucleo/depura.mjs   (antes, unidad.mjs o la preparación del LEEME.md)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const NPM = path.resolve(process.env.AQF_NPM || '/tmp/aqf-bloc/npm');
if (!fs.existsSync(path.join(NPM, 'node_modules', 'three', 'package.json'))) { console.error(`Falta three en ${NPM}/node_modules (ver LEEME.md)`); process.exit(2); }
fs.copyFileSync(fileURLToPath(new URL('../../../assets/3d/nucleo3d.js', import.meta.url)), path.join(NPM, 'nucleo3d.copia.mjs'));
globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} };
globalThis.addEventListener = () => {};
const N = await import(pathToFileURL(path.join(NPM, 'nucleo3d.copia.mjs')).href);
let t = performance.now() + 2000; const t00 = t;
const g = new N.Gobernador({ bloqueado: false, escalones: ['a', 'b', 'c'], alCambiar: (e) => console.log('cambio', e.nombre, e.recortado, 'recortes', e.recortes, 't', Math.round(t - t00)) });
const paso = (ms) => { t += ms; g.registrar(ms, t); };
for (let i = 0; i < 300; i++) paso(16.7);
while (g.recortes < 2) paso(40);
console.log('tras 2 recortes: castigo', g._castigo, 'bien', g._bien, 'fuera-t', Math.round(g._fuera - t));
let n = 0;
while (g.recortes === 2 && n < 4000) { paso(16.7); n++; if (n % 120 === 0) console.log('  t', Math.round(t - t00), 'bien', g._bien ? Math.round(g._bien - t00) : 0, 'ini', g._ini ? Math.round(g._ini - t00) : 0, 'm', g._m.length, 'p90', g.p90.toFixed(1)); }
