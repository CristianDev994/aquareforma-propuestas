// ensayo.mjs — ensayo en seco de un guion de Workflow (mejora-propuesta.js o entrega.js) sin lanzar agentes.
// Comprueba que el guion se puede ejecutar (meta como literal puro, sin Date.now ni Math.random), dice qué
// agentes lanzaría y en qué orden, y puede guardar los encargos (prompts) con todas las variables ya puestas:
// es lo que hay que seguir a mano si la sesión no tiene la herramienta Workflow.
//
// Uso:
//   node tools/relevo/ensayo.mjs <guion.js> ['<args en JSON>'] [serios|limpio] [--prompts=/tmp/aqf-bloc/prompts.json]
// Ejemplos:
//   node tools/relevo/ensayo.mjs tools/relevo/mejora-propuesta.js '{"id":"p1","desde":4}'
//   node tools/relevo/ensayo.mjs tools/relevo/entrega.js 'null' limpio --prompts=/tmp/aqf-bloc/prompts-entrega.json
// Los agentes se simulan: «serios» (por defecto) hace que cada revisión devuelva un hallazgo medio y uno leve
// (así se ve el camino largo, con correcciones); «limpio», ningún hallazgo (el camino corto).
import fs from 'node:fs';

const opciones = process.argv.slice(2).filter((a) => a.startsWith('--'));
const [ruta, argsJson = 'null', modo = 'serios'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!ruta) { console.error('Uso: node tools/relevo/ensayo.mjs <guion.js> [\'<args JSON>\'] [serios|limpio] [--prompts=archivo.json]'); process.exit(2); }
const salidaPrompts = (opciones.find((o) => o.startsWith('--prompts=')) || '').slice('--prompts='.length);

let src = fs.readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n'); // en Windows git deja los .js con CRLF
if (!src.startsWith('export const meta = {')) throw new Error('el guion tiene que empezar por «export const meta = {»');
// meta tiene que ser un literal puro: se evalúa sin ningún identificador a mano
const finMeta = src.indexOf('\n}\n');
const meta = new Function(`"use strict"; return (${src.slice('export const meta = '.length, finMeta + 2)})`)();
if (/Date\.now|Math\.random|new Date\(\s*\)/.test(src)) throw new Error('el guion usa Date.now, Math.random o new Date(): Workflow no lo permite');
src = src.replace(/^export const meta/, 'const meta');

const llamadas = [];
const hallazgo = (gravedad) => ({ gravedad, area: 'ensayo', descripcion: 'hallazgo simulado', evidencia: '-', propuesta: '-' });
const agent = async (prompt, opts = {}) => {
  llamadas.push({ n: llamadas.length + 1, label: opts.label, phase: opts.phase, prompt });
  const props = Object.keys((opts.schema || {}).properties || {});
  if (props.includes('veredicto')) return { veredicto: 'ensayo', hallazgos: modo === 'limpio' ? [] : [hallazgo('media'), hallazgo('leve')], capturas: [] };
  if (props.includes('arreglados')) return { resumen: 'ensayo', arreglados: [], descartados: [], pendiente: [], capturas: [], commit: '0000000' };
  const o = {};
  for (const k of props) {
    const t = opts.schema.properties[k];
    o[k] = t.type === 'array' ? [] : t.type === 'number' ? 1 : t.type === 'object' ? {} : 'ensayo';
  }
  if (props.includes('composiciones')) o.composiciones = [{ archivo: 'docs/capturas-mejora-3d/ensayo.jpg', titulo: '-', pie: '-', urlAntes: '-', urlDespues: '-', kb: 1 }];
  return o;
};
const parallel = async (thunks) => Promise.all(thunks.map(async (t) => { try { return await t(); } catch (e) { console.log('  (una tarea en paralelo falla:', e.message + ')'); return null; } }));
const pipeline = async () => { throw new Error('pipeline() no está simulado en este ensayo'); };
const log = (m) => console.log('  log:', m);
const phase = (t) => console.log('  fase:', t);
const budget = { total: null, spent: () => 0, remaining: () => Infinity };
const args = JSON.parse(argsJson);

const cuerpo = new Function('args', 'agent', 'parallel', 'pipeline', 'log', 'phase', 'budget', 'workflow', `return (async () => {\n${src}\n})()`);
const resultado = await cuerpo(args, agent, parallel, pipeline, log, phase, budget, async () => null);

console.log(`\n${meta.name}: ${meta.description}`);
console.log(`Agentes que lanzaría: ${llamadas.length}`);
for (const c of llamadas) console.log(`  ${c.n}. [${c.phase}] ${c.label} (${c.prompt.length} caracteres de encargo)`);
console.log('Devuelve:', JSON.stringify(resultado, (k, v) => (k === 'hallazgos' && Array.isArray(v) ? `[${v.length} hallazgos]` : v)).slice(0, 600));
if (salidaPrompts) {
  fs.writeFileSync(salidaPrompts, JSON.stringify(llamadas.map(({ n, label, phase: fase, prompt }) => ({ n, label, fase, prompt })), null, 1));
  console.log(`Encargos guardados en ${salidaPrompts}`);
}
