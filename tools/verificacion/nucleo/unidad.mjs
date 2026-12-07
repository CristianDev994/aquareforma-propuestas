// Pruebas de las partes puras de assets/3d/nucleo3d.js en Node, sin navegador: curvas, tramo y mezcla,
// amortiguar, MuelleCritico, Linea, Reloj, Gobernador, glsl() y param(). Diez pruebas; cada una imprime ✓.
// Uso (ver LEEME.md):  AQF_NPM=/tmp/aqf-bloc/npm node tools/verificacion/nucleo/unidad.mjs
// AQF_NPM es una carpeta fuera del repositorio con three 0.187.0, postprocessing 6.39.6 y n8ao 2.1.1 instalados.
// El núcleo se copia allí (nucleo3d.copia.mjs) para que sus «import … from 'three'» se resuelvan, y three se
// importa a través de un puente en la misma carpeta, para que el núcleo y las pruebas usen la misma instancia.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';

const NPM = path.resolve(process.env.AQF_NPM || '/tmp/aqf-bloc/npm');
if (!fs.existsSync(path.join(NPM, 'node_modules', 'three', 'package.json'))) {
  console.error(`Falta three en ${NPM}/node_modules. Instálalo así (ver LEEME.md):\n` +
    `  mkdir -p ${NPM} && cd ${NPM} && npm i three@0.187.0 postprocessing@6.39.6 n8ao@2.1.1`);
  process.exit(2);
}
const origen = fileURLToPath(new URL('../../../assets/3d/nucleo3d.js', import.meta.url));
fs.copyFileSync(origen, path.join(NPM, 'nucleo3d.copia.mjs'));
fs.writeFileSync(path.join(NPM, 'three-puente.mjs'), "export * from 'three';\n");
globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} };
globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
const N = await import(pathToFileURL(path.join(NPM, 'nucleo3d.copia.mjs')).href);
const { Vector3 } = await import(pathToFileURL(path.join(NPM, 'three-puente.mjs')).href);
const cerca = (a, b, e = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= e, `${msg} ${a} ≠ ${b}`);
let ok = 0; const prueba = (n, f) => { f(); ok++; console.log('✓', n); };

prueba('curvas: extremos 0 → 0 y 1 → 1, y saturan fuera de [0, 1]', () => {
  for (const [n, c] of Object.entries(N.curvas)) {
    cerca(c(0), 0, 1e-9, n + '(0)'); cerca(c(1), 1, 1e-9, n + '(1)');
    cerca(c(-0.5), 0, 1e-9, n + '(-0.5)'); cerca(c(1.5), 1, 1e-9, n + '(1.5)');
  }
});
prueba('curvas: monótonas las que no rebotan; atrás, elástica y muelle se pasan de 1', () => {
  const rebotan = ['salidaAtras', 'salidaElastica', 'muelle', 'salidaRebote'];
  for (const [n, c] of Object.entries(N.curvas)) {
    if (rebotan.includes(n)) continue;
    let prev = -1; for (let i = 0; i <= 1000; i++) { const v = c(i / 1000); assert.ok(v >= prev - 1e-12, `${n} no es monótona en ${i / 1000}`); prev = v; }
  }
  const max = (c) => Math.max(...Array.from({ length: 1001 }, (_, i) => c(i / 1000)));
  assert.ok(max(N.curvas.salidaAtras) > 1.05 && max(N.curvas.salidaElastica) > 1.05 && max(N.curvas.muelle) > 1.05);
  assert.ok(max(N.curvas.salidaRebote) <= 1 + 1e-12);
  cerca(N.curvas.suave(0.5), 0.5); cerca(N.curvas.masSuave(0.5), 0.5); cerca(N.curvas.entradaSalidaCubica(0.5), 0.5); cerca(N.curvas.entradaSalidaExpo(0.5), 0.5);
});
prueba('tramo y mezcla', () => {
  cerca(N.tramo(0.25, 0.2, 0.3), 0.5); cerca(N.tramo(0.1, 0.2, 0.3), 0); cerca(N.tramo(0.9, 0.2, 0.3), 1);
  cerca(N.tramo(0.2, 0.2, 0.2), 1); cerca(N.mezcla(2, 4, 0.25), 2.5);
});
prueba('amortiguar no depende de los fps', () => {
  const ir = (pasos) => { let x = 0; for (let i = 0; i < pasos; i++) x = N.amortiguar(x, 10, 4, 1 / pasos); return x; };
  cerca(ir(30), ir(144), 1e-9); cerca(ir(30), 10 * (1 - Math.exp(-4)), 1e-9);
  const v = N.amortiguar(new Vector3(0, 0, 0), new Vector3(2, 4, 6), 1e9, 1); cerca(v.z, 6, 1e-9);
});
prueba('MuelleCritico: exacto (igual a 30 y a 144 fps), sin pasarse y llega', () => {
  const ir = (fps) => { const m = new N.MuelleCritico(0, { tiempo: 0.4 }); let max = 0; for (let i = 0; i < fps * 2; i++) max = Math.max(max, m.actualizar(1 / fps, 1)); return [m.valor, max]; };
  const [a, ma] = ir(30), [b, mb] = ir(144);
  cerca(a, b, 1e-9); assert.ok(ma <= 1 + 1e-12 && mb <= 1 + 1e-12); cerca(a, 1, 1e-3);
  const mv = new N.MuelleCritico(new Vector3(), { tiempo: 0.3 });
  for (let i = 0; i < 120; i++) mv.actualizar(1 / 60, new Vector3(1, 2, 3));
  cerca(mv.valor.y, 2, 1e-3); mv.fijar(new Vector3(5, 5, 5)); cerca(mv.valor.x, 5); cerca(mv.vel.x, 0);
});
prueba('Linea: tramos encadenados, antes del primero y después del último', () => {
  const l = new N.Linea().tramo('a', 0.2, 0.4, N.curvas.lineal, 0, 1).tramo('a', 0.6, 0.8, N.curvas.lineal, 1, 3).tramo('b', 0, 1);
  cerca(l.valor('a', 0), 0); cerca(l.valor('a', 0.3), 0.5); cerca(l.valor('a', 0.5), 1); cerca(l.valor('a', 0.7), 2); cerca(l.valor('a', 1), 3);
  cerca(l.valor('a', 0.3), l.valor('a', 0.3)); cerca(l.duracion, 1); cerca(l.valor('nada', 0.5), 0);
  const v = l.valores(0.5); cerca(v.b, 0.5);
});
prueba('Reloj: tiempo real, pausa sin salto, tope tras atasco y congelado', () => {
  const r = new N.Reloj({ congelado: false });
  r.tick(1000); cerca(r.dt, 0); r.tick(1016); cerca(r.dt, 0.016); cerca(r.dtMs, 16);
  r.tick(1066); cerca(r.dt, 0.05); cerca(r.dtFisica, 1 / 30);
  r.pausar(); r.tick(1100); cerca(r.dt, 0); r.reanudar(); r.tick(5000); cerca(r.dt, 0); r.tick(5010); cerca(r.dt, 0.01);
  r.tick(7010); cerca(r.dt, 0.5);
  const c = new N.Reloj({ congelado: true, tFijo: 7.3 }); c.tick(0); c.tick(100); cerca(c.t, 7.3); cerca(c.dt, 0); assert.equal(c.fotograma, 2);
});
prueba('Gobernador: recorta con p90 alto, enfría, vuelve a subir y castiga si rebota', () => {
  const cambios = [];
  const g = new N.Gobernador({ bloqueado: false, escalones: ['bloom', (r) => cambios.push('f' + r), 'dpr'], alCambiar: (e) => cambios.push(`${e.recortado ? '-' : '+'}${e.nombre}`) });
  let t = performance.now() + 2000;
  // da fotogramas de ms hasta que cambie el número de recortes (o hasta tope ms); devuelve el tiempo que tardó
  const hasta = (ms, tope = 60000) => { const r0 = g.recortes, t0 = t; while (g.recortes === r0 && t - t0 < tope) { t += ms; g.registrar(ms, t); } return t - t0; };
  hasta(16.7, 10000);
  assert.equal(g.recortes, 0, 'no recorta a 60 fps');
  let d = hasta(40); assert.equal(g.recortes, 1); assert.ok(d <= 2100, 'recorta tras una ventana lenta (' + d + ' ms)');
  d = hasta(40); assert.equal(g.recortes, 2); assert.ok(d >= 2500 + 2000 - 50 && d <= 4600, 'enfría 2,5 s y mide otra ventana (' + d + ' ms)');
  assert.deepEqual(cambios.slice(0, 3), ['-bloom', 'ftrue', '-']);
  d = hasta(16.7); assert.equal(g.recortes, 1); assert.ok(d >= 12400 && d <= 12700, 'sube tras enfriar + 1 ventana + 8 s buenos (' + d + ' ms)');
  d = hasta(40); assert.equal(g.recortes, 2, 'vuelve a bajar'); assert.equal(g._castigo, 2, 'y la próxima subida espera el doble');
  d = hasta(16.7); assert.equal(g.recortes, 1); assert.ok(d >= 20400 && d <= 20700, 'sube con la espera doblada (' + d + ' ms)');
  const b = new N.Gobernador({ bloqueado: true, escalones: ['x'] }); t += 5000;
  for (let i = 0; i < 300; i++) { t += 50; b.registrar(50, t); } assert.equal(b.recortes, 0, 'bloqueado no toca nada');
  g.liberar(); b.liberar();
});
prueba('glsl(): dependencias primero, sin repetir, y error claro si no existe', () => {
  const s = N.glsl('fbm', 'ruidoValor', 'ggx');
  assert.ok(s.indexOf('uint aqfHash(uint x)') < s.indexOf('float ruidoGradiente(vec2') && s.indexOf('float ruidoGradiente(vec2') < s.indexOf('float fbm(vec2'));
  assert.equal(s.split('uint aqfHash(uint x)').length, 2); assert.ok(s.indexOf('fresnelSchlick') < s.indexOf('especularGGX'));
  assert.throws(() => N.glsl('nada'), /no hay GLSL/);
});
prueba('param() y banderas sin URL', () => { assert.equal(N.param('x', 3), 3); assert.equal(N.congelado, false); assert.equal(N.tiempoFijo, null); });
console.log(`\n${ok} pruebas superadas`);
