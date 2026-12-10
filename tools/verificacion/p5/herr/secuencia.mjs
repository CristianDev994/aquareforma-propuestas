#!/usr/bin/env node
// secuencia.mjs — animaciones de la propuesta 5 fotograma a fotograma con TIEMPO VIRTUAL (CDP, Chrome con SwiftShader).
// Con WebGL por software cada fotograma tarda 0,5-3 s y el reloj de la escena salta (tope de 0,5 s por fotograma):
// la grúa de entrada, un viaje entre vistas o el chapuzón salen en 4-6 fotogramas. Aquí la página no ve el tiempo
// real: performance.now, Date.now, requestAnimationFrame, setTimeout/setInterval y requestIdleCallback avanzan solo
// cuando el guion da un paso (dt ms), así que la escena se comporta como en un equipo que pinta a 1000/dt fps
// (gobernador, reposo, amortiguaciones, viajes y cámara lenta incluidos) y cada fotograma se puede capturar.
// Lo que no se virtualiza: transiciones y animaciones CSS (van con el reloj real) y los observadores del navegador.
//
// Uso: node secuencia.mjs <url> <carpeta> --width=1440 [--height=900] [--rm] --guion=guion.json [--al-revelar]
//        [--timeout=1500] [--wait-listo=120000] [--calidad-jpg=82]
//  --al-revelar  el tiempo virtual empieza en el fotograma en que el lienzo se revela (clase .listo del escenario):
//                para grabar la grúa de entrada desde su primer fotograma. Sin él, empieza cuando la escena avisa
//                de que está lista (window.AQF3D.listoPromesa).
// guion.json: [{ name, pre?: "js (await vale)", frames: n, dt?: 16.667, cada?: 1, paso?: "js por paso (k, t)" }]
//   pre   se ejecuta una vez, con el tiempo virtual parado (p. ej. un clic o un scrollTo)
//   paso  se ejecuta antes de cada paso, con k (0..frames-1) y t (ms virtuales desde el inicio del estado)
//   cada  captura uno de cada «cada» pasos (y siempre el último)
// Salida: <carpeta>/<ancho>-<name>-f<k>.jpg y report-<ancho>.json (consola, excepciones, fallidas, ms por paso).
// --medir: además, por paso, el tiempo del hilo principal (temporizadores y fotogramas: lógica de la escena y lo que
//   three.js gasta en la CPU para pintar; con WebGL por software la GPU va aparte) y las llamadas de dibujo y
//   triángulos del fotograma entero (todas las pasadas). --sin-pintar: sin pintar (solo la lógica de la escena).
//   --perfil: perfil de CPU de todo el guion (<carpeta>/perfil-<ancho>.cpuprofile) y las funciones que más tiempo
//   propio gastan. --picos=15 (con --medir y --perfil): de cada paso con más de 15 ms de JS, sus funciones más
//   caras (el perfil se reparte por pasos con una marca de 0,6 ms al empezar cada uno, fuera del tiempo medido).
//   Las capturas se pueden quitar con cada=0 en el guion.
// --visible=664 (móvil): el alto que se ve al cargar en un teléfono de verdad (100svh; el lienzo mide 100lvh, --height):
//   franja gris abajo en lugar de la barra del navegador, y la barra de contacto, el rótulo y la sonda del hueco libre
//   subidos lo mismo (como pw/portada-movil.mjs). 390 × 745 con 664 visibles es un iPhone 12-15 en Safari.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const argv = process.argv.slice(2);
const url = argv[0];
const outDir = path.resolve(argv[1] || '.');
const opt = {};
for (const a of argv.slice(2)) { const i = a.indexOf('='); if (i === -1) opt[a.replace(/^--/, '')] = true; else opt[a.slice(2, i)] = a.slice(i + 1); }
if (!url || !opt.guion) { console.error('Uso: node secuencia.mjs <url> <carpeta> --width=1440 --guion=guion.json [--al-revelar] [--rm]'); process.exit(2); }
const W = Number(opt.width || 1440), mobile = W < 768, H = Number(opt.height || (mobile ? 844 : 900));
const guion = JSON.parse(fs.readFileSync(opt.guion, 'utf8'));
fs.mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* El reloj virtual, instalado antes que cualquier script de la página. Dos modos: «sigue» (el reloj real, con los
   temporizadores en la cola propia y una bomba real que los dispara a su hora) y «manual» (solo avanza con paso()).
   Los callbacks de requestAnimationFrame pedidos en modo real que aún no han corrido al pasar a manual se pasan a
   la cola virtual, y los temporizadores pendientes siguen en la cola con su hora: nada se pierde ni se adelanta. */
const SHIM = `(() => {
  if (window.__VT) return;
  const rNow = performance.now.bind(performance), rDate = Date.now, rRAF = window.requestAnimationFrame.bind(window),
    rCAF = window.cancelAnimationFrame.bind(window), rST = window.setTimeout.bind(window), rCT = window.clearTimeout.bind(window);
  const VT = window.__VT = { manual: false, vnow: 0, dateBase: 0, nowBase: 0, pasos: 0 };
  let sig = 1;
  const timers = new Map();   // id -> { due, fn, args, every }
  const rafs = new Map();     // id -> fn (cola virtual o real envuelta)
  const ahora = () => (VT.manual ? VT.vnow : rNow());
  performance.now = ahora;
  Date.now = () => (VT.manual ? VT.dateBase + (VT.vnow - VT.nowBase) : rDate());
  function disparar(hasta) {
    for (;;) {
      let elegido = null;
      for (const [id, t] of timers) if (t.due <= hasta && (!elegido || t.due < elegido[1].due || (t.due === elegido[1].due && id < elegido[0]))) elegido = [id, t];
      if (!elegido) break;
      const [id, t] = elegido;
      if (t.every != null) t.due += Math.max(t.every, 1); else timers.delete(id);
      try { typeof t.fn === 'function' ? t.fn(...t.args) : (0, eval)(String(t.fn)); } catch (e) { setTimeoutReal(() => { throw e; }, 0); }
    }
  }
  const setTimeoutReal = rST;
  function bomba(ms) { rST(() => { if (!VT.manual) disparar(rNow()); }, Math.max(0, ms)); }
  window.setTimeout = function (fn, ms = 0, ...args) {
    const id = sig++, d = Math.max(0, Number(ms) || 0);
    timers.set(id, { due: ahora() + d, fn, args, every: null });
    if (!VT.manual) bomba(d);
    return id;
  };
  window.setInterval = function (fn, ms = 0, ...args) {
    const id = sig++, d = Math.max(1, Number(ms) || 0);
    timers.set(id, { due: ahora() + d, fn, args, every: d });
    if (!VT.manual) { const b = () => { if (!timers.has(id)) return; if (!VT.manual) { disparar(rNow()); rST(b, d); } }; rST(b, d); }
    return id;
  };
  window.clearTimeout = window.clearInterval = (id) => { timers.delete(id); };
  window.requestIdleCallback = function (fn, o) {
    return window.setTimeout(() => fn({ didTimeout: false, timeRemaining: () => 8 }), Math.min((o && o.timeout) || 50, 50));
  };
  window.cancelIdleCallback = window.clearTimeout;
  window.requestAnimationFrame = function (fn) {
    const id = sig++;
    rafs.set(id, fn);
    if (!VT.manual) rRAF((ts) => { if (VT.manual || !rafs.has(id)) return; rafs.delete(id); fn(ts); });
    return id;
  };
  window.cancelAnimationFrame = (id) => { rafs.delete(id); };
  VT.aManual = () => {
    if (VT.manual) return;
    VT.nowBase = VT.vnow = rNow(); VT.dateBase = rDate(); VT.manual = true;
  };
  // un paso: el reloj avanza dt, corren los temporizadores vencidos y luego los fotogramas pedidos
  // --picos: una marca al empezar cada paso (una función que se llama __paso_<n> y dura 0,6 ms) para repartir el
  // perfil de CPU por pasos
  const marcas = [];
  VT.marcar = false;
  VT.paso = (dt) => {
    VT.vnow += dt; VT.pasos++;
    if (VT.marcar) {
      const n = VT.pasos;
      if (!marcas[n]) marcas[n] = new Function('ahora', 'return function __paso_' + n + '() { const t = ahora(); while (ahora() - t < 0.6) {} };')(rNow);
      marcas[n]();
    }
    const m0 = rNow();
    disparar(VT.vnow);
    const lista = [...rafs]; rafs.clear();
    for (const [, fn] of lista) { try { fn(VT.vnow); } catch (e) { setTimeoutReal(() => { throw e; }, 0); } }
    VT.msJS = rNow() - m0;   // lo que tarda el hilo principal en el paso (temporizadores y fotogramas), en ms reales
    return new Promise((r) => rRAF(() => rRAF(() => r(VT.vnow))));
  };
  VT.alRevelar = (activo) => {
    if (!activo) return;
    const mirar = () => {
      const e = document.querySelector('.escenario');
      if (!e) return false;
      const ver = () => { if (e.classList.contains('listo')) { VT.aManual(); VT.revelado = true; return true; } return false; };
      if (ver()) return true;
      new MutationObserver((_, o) => { if (ver()) o.disconnect(); }).observe(e, { attributes: true, attributeFilter: ['class'] });
      return true;
    };
    if (!mirar()) document.addEventListener('DOMContentLoaded', mirar, { once: true });
  };
})();`;

const port = await new Promise((res) => { const srv = net.createServer(); srv.listen(0, '127.0.0.1', () => { const p = srv.address().port; srv.close(() => res(p)); }); });
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-sec-'));
const flags = ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, '--no-first-run', '--no-default-browser-check',
  '--hide-scrollbars', '--mute-audio', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-dev-shm-usage'];
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy;
if (proxy) flags.push(`--proxy-server=${proxy.replace(/^(https?:\/\/)[^@/]*@/, '$1')}`);
flags.push('about:blank');
const browser = spawn(process.env.CHROME_PATH || '/usr/bin/google-chrome', flags, { stdio: 'ignore' });
const hard = setTimeout(() => { console.error('timeout'); done(1); }, Number(opt.timeout || 1500) * 1000);
function done(code = 0) { try { browser.kill(); } catch {} setTimeout(() => { try { fs.rmSync(userDir, { recursive: true, force: true }); } catch {} process.exit(code); }, 400); }
let target;
for (let i = 0; i < 120 && !target; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); target = l.find((t) => t.type === 'page'); } catch {} if (!target) await sleep(250); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pend = new Map(); const lis = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(String(ev.data)); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); return; } (lis.get(m.method) || []).forEach((f) => f(m.params)); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const on = (m, f) => { if (!lis.has(m)) lis.set(m, []); lis.get(m).push(f); };
async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.result?.exceptionDetails) return { __error: r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text };
  return r.result?.result?.value;
}
const q = Number(opt['calidad-jpg'] || 82);
async function shoot(file) { const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: q }); fs.writeFileSync(file, Buffer.from(s.result.data, 'base64')); return path.basename(file); }
const report = { url, width: W, height: H, console: [], exceptions: [], failed: [], states: [] };
on('Runtime.consoleAPICalled', (p) => { if (['error', 'warning'].includes(p.type)) report.console.push(p.type + ': ' + p.args.map((a) => a.value ?? a.description ?? a.type).join(' ').slice(0, 300)); });
on('Runtime.exceptionThrown', (p) => report.exceptions.push((p.exceptionDetails.exception?.description || p.exceptionDetails.text || '').slice(0, 400)));
on('Network.loadingFailed', (p) => { if (!p.canceled) report.failed.push(p.errorText + ' ' + (p.requestId || '')); });
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
const tapa = opt.visible ? H - Number(opt.visible) : 0;
const VISIBLE = tapa > 0 ? '\n;document.addEventListener("DOMContentLoaded", function () { var e = document.createElement("style"); e.textContent = ' + JSON.stringify(
  '.barra-movil{bottom:' + tapa + 'px!important}.escenario-rotulo{bottom:calc(76px + ' + tapa + 'px)!important}' +
  '.rm .escenario-rotulo{bottom:auto!important;top:' + (H - tapa - 104) + 'px!important}.sonda-libre{height:' + (H - tapa - 112) + 'px!important}' +
  'body::after{content:"";position:fixed;left:0;right:0;bottom:0;height:' + tapa + 'px;z-index:99;background:rgba(225,228,232,.94);border-top:1px solid rgba(0,0,0,.15)}') +
  '; document.head.appendChild(e); });' : '';
await send('Page.addScriptToEvaluateOnNewDocument', { source: SHIM + (opt['al-revelar'] ? '\n;window.__VT.alRevelar(true);' : '') + VISIBLE });
if (opt.rm) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile });
await send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: mobile ? 5 : 0 });
const t0 = Date.now();
await send('Page.navigate', { url });
const espera = Number(opt['wait-listo'] || 120000);
if (opt['al-revelar']) {
  let ok = false;
  while (!ok && Date.now() - t0 < espera) { ok = await evaluate('!!(window.__VT && window.__VT.revelado)'); if (!ok) await sleep(150); }
  report.revelado = ok; report.reveladoMs = Date.now() - t0;
  console.log('revelado', ok, report.reveladoMs + 'ms');
} else {
  await sleep(1500);
  report.listo = await evaluate(`(async () => {
    const limite = new Promise((r) => setTimeout(() => r('tiempo agotado'), ${espera}));
    const listo = !window.AQF3D ? Promise.resolve('sin 3D') : (window.AQF3D.listoPromesa || new Promise((r) => addEventListener('aqf3d:listo', (e) => r(e.detail), { once: true })));
    const r = await Promise.race([listo, limite]); await document.fonts.ready;
    return String(r && r.nombre || r); })()`);
  await evaluate('window.__VT.aManual(), true');
  console.log('listo', report.listo, (Date.now() - t0) + 'ms');
}
if (opt.medir || opt['sin-pintar']) {
  await evaluate(`(() => { const S = window.AQF_P5; if (!S || !S.renderer) return 'sin AQF_P5 (falta ?debug)'; S.renderer.info.autoReset = false;
    ${opt['sin-pintar'] ? "if (S.post) S.post.render = () => {}; S.renderer.render = () => {};" : ''} return 1; })()`);
}
if (opt.perfil) { await send('Profiler.enable'); await send('Profiler.setSamplingInterval', { interval: 250 }); await send('Profiler.start'); }
if (opt.picos) await evaluate('window.__VT.marcar = true');
const pasoGlobal = [];   // por paso global (__VT.pasos): [estado, k, msJS]
const MEDIR = `(() => { const S = window.AQF_P5, i = S && S.renderer ? S.renderer.info.render : null;
  return [window.__VT.msJS, i ? i.calls : 0, i ? i.triangles : 0]; })()`;
const mediana = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
for (const st of guion) {
  const ts = Date.now();
  const r = st.pre ? await evaluate(`(async () => { ${st.pre} })()`) : null;
  const dt = Number(st.dt || 16.667), cada = st.cada === 0 ? 0 : Math.max(1, Number(st.cada || 1)), n = Number(st.frames || 1);
  const shots = [], ms = [], js = [], llamadas = [], tris = [];
  for (let k = 0; k < n; k++) {
    const tp = Date.now();
    if (st.paso) await evaluate(`(async () => { const k = ${k}, t = ${(k * dt).toFixed(3)}; ${st.paso} })()`);
    if (opt.medir) await evaluate('window.AQF_P5 && AQF_P5.renderer && AQF_P5.renderer.info.reset()');
    await evaluate(`window.__VT.paso(${dt})`);
    ms.push(Date.now() - tp);
    if (opt.medir) { const m = await evaluate(MEDIR); js.push(m[0]); llamadas.push(m[1]); tris.push(m[2]); }
    if (opt.picos) pasoGlobal[await evaluate('window.__VT.pasos')] = [st.name, k, js.length ? js[js.length - 1] : 0];
    if (cada && (k % cada === 0 || k === n - 1)) shots.push(await shoot(path.join(outDir, `${W}-${st.name}-f${String(k).padStart(3, '0')}.jpg`)));
  }
  const rec = { name: st.name, pre: r, frames: n, dt, ms: Date.now() - ts, msPorPaso: Math.round(ms.reduce((a, b) => a + b, 0) / Math.max(ms.length, 1)), shots };
  if (opt.medir) {
    // (los pasos en que el bucle no pinta, por su tope de reposo, no cuentan; con --sin-pintar cuentan todos)
    const vale = js.map((v, i) => opt['sin-pintar'] || llamadas[i] > 0), jsP = js.filter((v, i) => vale[i]);
    rec.pintados = jsP.length;
    rec.msJS = { mediana: +mediana(jsP).toFixed(2), max: +Math.max(0, ...jsP).toFixed(2), media: +(jsP.reduce((a, b) => a + b, 0) / Math.max(jsP.length, 1)).toFixed(2) };
    rec.llamadas = { mediana: mediana(llamadas.filter((v, i) => vale[i])), max: Math.max(...llamadas) };
    rec.triangulos = { mediana: mediana(tris.filter((v, i) => vale[i])), max: Math.max(...tris) };
    rec.porPaso = js.map((v, i) => [+v.toFixed(2), llamadas[i], tris[i]]);
    console.log('  msJS', JSON.stringify(rec.msJS), 'llamadas', JSON.stringify(rec.llamadas), 'triángulos', JSON.stringify(rec.triangulos));
  }
  report.states.push(rec);
  console.log(st.name, JSON.stringify(r).slice(0, 200), rec.ms + 'ms', rec.msPorPaso + ' ms/paso');
}
if (opt.perfil) {
  const { result } = await send('Profiler.stop');
  const prof = result.profile;
  fs.writeFileSync(path.join(outDir, `perfil-${W}.cpuprofile`), JSON.stringify(prof));
  // tiempo propio por función (muestras × intervalo), agrupado por nombre, archivo y línea
  const nodos = new Map(prof.nodes.map((n) => [n.id, n])), propio = new Map();
  prof.samples.forEach((idN, i) => {
    const n = nodos.get(idN), f = n.callFrame, u = (f.url || '').replace(/^https?:\/\/[^/]+\//, '');
    const clave = (f.functionName || '(anónima)') + ' ' + (u ? u + ':' + (f.lineNumber + 1) : '');
    propio.set(clave, (propio.get(clave) || 0) + (prof.timeDeltas[i] || 0) / 1000);
  });
  const total = [...propio.values()].reduce((a, b) => a + b, 0);
  report.perfil = [...propio].filter(([k]) => !/^\((idle|program|garbage collector)\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => [k, +v.toFixed(1)]);
  report.perfilTotal = { ms: +total.toFixed(0), idle: +(propio.get('(idle) ') || 0).toFixed(0), gc: +(propio.get('(garbage collector) ') || 0).toFixed(0), program: +(propio.get('(program) ') || 0).toFixed(0) };
  console.log('perfil (ms propios):', JSON.stringify(report.perfilTotal));
  report.perfil.slice(0, 25).forEach(([k, v]) => console.log(String(v).padStart(8), k));
  if (opt.picos) {
    // los pasos con más de --picos ms de JS: sus funciones con más tiempo propio y las de la escena con más tiempo
    // total (con lo que llaman), sacados de las muestras entre su marca y la siguiente
    const umbral = Number(opt.picos) || 15, padre = new Map();
    prof.nodes.forEach((n) => (n.children || []).forEach((c) => padre.set(c, n.id)));
    const clave = (n) => { const f = n.callFrame, u = (f.url || '').replace(/^https?:\/\/[^/]+\//, ''); return (f.functionName || '(anónima)') + ' ' + (u ? u + ':' + (f.lineNumber + 1) : ''); };
    const marcaDe = new Map();
    prof.nodes.forEach((n) => { const m = /^__paso_(\d+)$/.exec(n.callFrame.functionName); if (m) marcaDe.set(n.id, Number(m[1])); });
    const pasoDeNodo = (id) => { for (let c = id; c !== undefined; c = padre.get(c)) if (marcaDe.has(c)) return marcaDe.get(c); return -1; };
    const porPaso = new Map();
    let actual = -1;
    prof.samples.forEach((idN, i) => {
      const p = pasoDeNodo(idN);
      if (p >= 0) { actual = p; return; }
      const g = pasoGlobal[actual];
      if (!g || g[2] < umbral) return;
      const dt = (prof.timeDeltas[i + 1] || 0) / 1000;
      let e = porPaso.get(actual); if (!e) porPaso.set(actual, e = { propio: new Map(), total: new Map() });
      const n = nodos.get(idN), k = clave(n);
      e.propio.set(k, (e.propio.get(k) || 0) + dt);
      const vistas = new Set();
      for (let c = idN; c !== undefined; c = padre.get(c)) { const kc = clave(nodos.get(c)); if (/\/escena\/|main\.js|nucleo3d/.test(kc) && !vistas.has(kc)) { vistas.add(kc); e.total.set(kc, (e.total.get(kc) || 0) + dt); } }
    });
    report.picos = [...porPaso].sort((a, b) => a[0] - b[0]).map(([p, e]) => {
      const g = pasoGlobal[p], top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k.replace(/vendor\/three\/build\//, ''), +v.toFixed(1)]);
      return { estado: g[0], k: g[1], msJS: g[2], propio: top(e.propio, 10), escena: top(e.total, 10) };
    });
    report.picos.forEach((x) => { console.log(`pico ${x.estado} #${x.k}: ${x.msJS.toFixed(1)} ms`); x.escena.slice(0, 6).forEach(([k, v]) => console.log('   ', String(v).padStart(6), k)); x.propio.slice(0, 5).forEach(([k, v]) => console.log('   *', String(v).padStart(6), k)); });
  }
}
fs.writeFileSync(path.join(outDir, `report-${W}.json`), JSON.stringify(report, null, 2));
console.log('errores consola:', report.console.filter((c) => c.startsWith('error')).length, 'excepciones:', report.exceptions.length, 'fallidas:', report.failed.length);
clearTimeout(hard);
done(0);
