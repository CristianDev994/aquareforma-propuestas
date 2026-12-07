// profundidad() del vaso: la de js/main.js (la que usa el precio), la de js/escena/base.js (la que usa el 3D) y
// la de la v1 entregada (js/escena-piscina.js en la etiqueta v1-entregada, leída con git show) deben dar lo mismo
// en todas las medidas. No abre Chrome ni servidores.
// Uso: node tools/verificacion/p5/herr/profundidad.mjs   (lo esperado: las dos diferencias máximas a 0)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const RAIZ = fileURLToPath(new URL('../../../../', import.meta.url));
const R = RAIZ + '05-tu-primer-chapuzon/js/';
const ext = (src, name) => { const i = src.indexOf('function ' + name); let d = 0, j = src.indexOf('{', i); for (let k = j; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}') { d--; if (!d) return src.slice(i, k + 1); } } };
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const main = fs.readFileSync(R + 'main.js', 'utf8');
const pMain = new Function('suaveStep', ext(main, 'profundidad') + '; return profundidad;')(sm);
// base.js importa three: se saca la función a mano con sus dos ayudas
const base = fs.readFileSync(R + 'escena/base.js', 'utf8');
const pBase = new Function('suave', 'clamp', ext(base.replace('export function profundidad', 'function profundidad'), 'profundidad') + '; return profundidad;')(sm, clamp);
const v1src = execFileSync('git', ['-C', RAIZ, 'show', 'v1-entregada:05-tu-primer-chapuzon/js/escena-piscina.js'], { encoding: 'utf8', maxBuffer: 1 << 24 });
const pV1 = new Function('suaveStep', 'smoothstep', 'suave', ext(v1src, 'profundidad') + '; return profundidad;')(sm, sm, sm);
let maxD = 0, maxV1 = 0, n = 0;
for (const L of [5, 6, 7.5, 8, 10, 12]) for (const D of [1.2, 1.4, 1.6, 1.8, 2.0, 2.2]) for (const playa of [false, true]) for (let i = 0; i <= 400; i++) {
  const x = -L / 2 + L * i / 400;
  const a = pMain(x, L, D, playa), b = pBase(x, L, D, playa ? 1 : 0), c = pV1(x, L, D, playa ? 1 : 0);
  maxD = Math.max(maxD, Math.abs(a - b)); maxV1 = Math.max(maxV1, Math.abs(a - c)); n++;
}
console.log({ puntos: n, maxDif_main_vs_base: maxD, maxDif_main_vs_v1: maxV1 });
process.exit(maxD === 0 && maxV1 === 0 ? 0 : 1);
