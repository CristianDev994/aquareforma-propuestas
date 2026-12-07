#!/usr/bin/env node
// multi.mjs — varias capturas de estados de la propuesta 5 en una sola carga (CDP, Chrome con SwiftShader).
// Uso: node multi.mjs <url> <outDir> --width=1440 [--rm] --states=estados.json [--timeout=560] [--wait-listo=90000]
// estados.json: [{ name, pre?: "js", ir?: {...AQF_P5_ir}, post?: "js", settle?: ms, frames?: n, every?: ms }]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const argv = process.argv.slice(2);
const url = argv[0];
const outDir = path.resolve(argv[1]);
const opt = {};
for (const a of argv.slice(2)) { const i = a.indexOf('='); if (i === -1) opt[a.replace(/^--/, '')] = true; else opt[a.slice(2, i)] = a.slice(i + 1); }
const W = Number(opt.width || 1440), mobile = W < 768, H = mobile ? 844 : Number(opt.height || 900);
const states = JSON.parse(fs.readFileSync(opt.states, 'utf8'));
fs.mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = await new Promise((res) => { const srv = net.createServer(); srv.listen(0, '127.0.0.1', () => { const p = srv.address().port; srv.close(() => res(p)); }); });
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-multi-'));
const flags = ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, '--no-first-run', '--no-default-browser-check',
  '--hide-scrollbars', '--mute-audio', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-dev-shm-usage'];
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy;
if (proxy) flags.push(`--proxy-server=${proxy.replace(/^(https?:\/\/)[^@/]*@/, '$1')}`);
flags.push('about:blank');
const browser = spawn(process.env.CHROME_PATH || '/usr/bin/google-chrome', flags, { stdio: 'ignore' });
const hard = setTimeout(() => { console.error('timeout'); done(1); }, Number(opt.timeout || 560) * 1000);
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
async function shoot(file) { const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 }); fs.writeFileSync(file, Buffer.from(s.result.data, 'base64')); return path.basename(file); }
const report = { url, width: W, console: [], exceptions: [], failed: [], states: [] };
on('Runtime.consoleAPICalled', (p) => { if (['error', 'warning'].includes(p.type)) report.console.push(p.type + ': ' + p.args.map((a) => a.value ?? a.description ?? a.type).join(' ').slice(0, 300)); });
on('Runtime.exceptionThrown', (p) => report.exceptions.push((p.exceptionDetails.exception?.description || p.exceptionDetails.text || '').slice(0, 400)));
on('Network.loadingFailed', (p) => { if (!p.canceled) report.failed.push(p.errorText); });
let loadRes = null; on('Page.loadEventFired', () => { if (loadRes) { loadRes(); loadRes = null; } });
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
if (opt.rm) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile });
await send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: mobile ? 5 : 0 });
const loaded = new Promise((r) => { loadRes = r; });
const t0 = Date.now();
await send('Page.navigate', { url });
await Promise.race([loaded, sleep(30000)]);
await sleep(Number(opt.wait || 1500));
const ESPERA = `(async () => {
  const limite = new Promise((r) => setTimeout(() => r('tiempo agotado'), ${Number(opt['wait-listo'] || 90000)}));
  const listo = !window.AQF3D ? Promise.resolve('sin 3D') : (window.AQF3D.listoPromesa || new Promise((r) => addEventListener('aqf3d:listo', (e) => r(e.detail), { once: true })));
  const r = await Promise.race([listo, limite]);
  await document.fonts.ready;
  return { r: String(r && r.nombre || r), estado: window.AQF3D && window.AQF3D.estado };
})()`;
report.listo = await evaluate(ESPERA);
report.listoMs = Date.now() - t0;
console.log('listo', JSON.stringify(report.listo).slice(0, 600), report.listoMs + 'ms');
const CSS = `(async () => { const dos = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); await dos();
  const t0 = performance.now(); for (;;) { const v = document.getAnimations().filter((a) => a.playState === 'running' && a.effect && Number.isFinite(a.effect.getComputedTiming().endTime));
  if (!v.length || performance.now() - t0 > 4000) break; await Promise.race([Promise.all(v.map((a) => a.finished.catch(() => null))), new Promise((r) => setTimeout(r, 4000))]); await dos(); } return true; })()`;
for (const st of states) {
  const ts = Date.now();
  const code = `(async () => { let r = null; ${st.pre || ''}
    ${st.ir ? `if (window.AQF_P5_ir) r = await window.AQF_P5_ir(${JSON.stringify(st.ir)});` : ''}
    ${st.post || ''}
    return r; })()`;
  const r = await evaluate(code);
  await evaluate(CSS);
  await sleep(st.settle ?? 400);
  const shots = [];
  if (st.frames) { for (let k = 0; k < st.frames; k++) { shots.push(await shoot(path.join(outDir, `${W}-${st.name}-f${String(k).padStart(2, '0')}.jpg`))); await sleep(st.every || 250); } }
  else shots.push(await shoot(path.join(outDir, `${W}-${st.name}.jpg`)));
  const rec = { name: st.name, r, ms: Date.now() - ts, shots };
  report.states.push(rec);
  console.log(st.name, JSON.stringify(r).slice(0, 300), rec.ms + 'ms');
}
fs.writeFileSync(path.join(outDir, `report-${W}.json`), JSON.stringify(report, null, 2));
console.log('errores consola:', report.console.filter((c) => c.startsWith('error')).length, 'excepciones:', report.exceptions.length, 'fallidas:', report.failed.length);
clearTimeout(hard);
done(0);
