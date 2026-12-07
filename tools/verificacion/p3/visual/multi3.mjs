#!/usr/bin/env node
// multi3.mjs — revisor visual P3: varias cargas y varios estados por carga en un solo Chrome (SwiftShader).
// Uso: node multi3.mjs <plan.json> <outDir> [--timeout=1500]
// plan: [{ name, url, width, rm?, listo?: true, waitListoMs?, states: [{ name, js?, idle?: ms, max?: ms, frames?, every?, shot?: true }] }]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const [planFile, outArg, ...rest] = process.argv.slice(2);
const opt = {}; for (const a of rest) { const i = a.indexOf('='); if (i === -1) opt[a.replace(/^--/, '')] = true; else opt[a.slice(2, i)] = a.slice(i + 1); }
const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const outDir = path.resolve(outArg); fs.mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-p3v-'));
const flags = ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, '--no-first-run', '--no-default-browser-check',
  '--hide-scrollbars', '--mute-audio', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-dev-shm-usage', 'about:blank'];
const browser = spawn(process.env.CHROME_PATH || '/usr/bin/google-chrome', flags, { stdio: 'ignore' });
const hard = setTimeout(() => { console.log('HARD TIMEOUT'); fin(1); }, Number(opt.timeout || 1500) * 1000);
function fin(code = 0) { try { browser.kill(); } catch {} setTimeout(() => { try { fs.rmSync(userDir, { recursive: true, force: true }); } catch {} process.exit(code); }, 400); }
let target;
for (let i = 0; i < 120 && !target; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); target = l.find((t) => t.type === 'page'); } catch {} if (!target) await sleep(250); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pend = new Map(); const lis = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(String(ev.data)); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); return; } (lis.get(m.method) || []).forEach((f) => f(m.params)); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const on = (m, f) => { if (!lis.has(m)) lis.set(m, []); lis.get(m).push(f); };
async function ev(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.result?.exceptionDetails) return { __error: r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text };
  return r.result?.result?.value;
}
async function shoot(file) { const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 86 }); fs.writeFileSync(file, Buffer.from(s.result.data, 'base64')); return path.basename(file); }
let cur = '';
const log = { console: [], exceptions: [], failed: [], loads: [] };
on('Runtime.consoleAPICalled', (p) => { if (['error', 'warning'].includes(p.type)) log.console.push(cur + ' ' + p.type + ': ' + p.args.map((a) => a.value ?? a.description ?? a.type).join(' ').slice(0, 300)); });
on('Runtime.exceptionThrown', (p) => log.exceptions.push(cur + ' ' + (p.exceptionDetails.exception?.description || p.exceptionDetails.text || '').slice(0, 400)));
on('Network.loadingFailed', (p) => { if (!p.canceled) log.failed.push(cur + ' ' + p.errorText); });
let loadRes = null; on('Page.loadEventFired', () => { if (loadRes) { loadRes(); loadRes = null; } });
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
const LISTO = (ms) => `(async () => {
  const limite = new Promise((r) => setTimeout(() => r('tiempo agotado'), ${ms}));
  const listo = !window.AQF3D ? Promise.resolve('sin 3D') : (window.AQF3D.listoPromesa || new Promise((r) => addEventListener('aqf3d:listo', (e) => r(e.detail), { once: true })));
  const r = await Promise.race([listo, limite]); await document.fonts.ready;
  return { r: String(r && r.nombre || r), estado: window.AQF3D && window.AQF3D.estado };
})()`;
// Gancho: cuenta los render() de la maqueta (con ?debug) para saber cuándo se ha dibujado el estado nuevo
const GANCHO = `(() => { const m = window.AQF && AQF.maqueta3d; if (!m || m.renderer.__gancho) return !!m; const r = m.renderer, o = r.render.bind(r);
  window.__nR = 0; window.__ultR = performance.now(); r.render = (...a) => { window.__nR++; window.__ultR = performance.now(); return o(...a); }; r.__gancho = true; return true; })()`;
const CSS = `(async () => { const dos = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); await dos();
  const t0 = performance.now(); for (;;) { const v = document.getAnimations().filter((a) => a.playState === 'running' && a.effect && Number.isFinite(a.effect.getComputedTiming().endTime));
  if (!v.length || performance.now() - t0 > 4000) break; await Promise.race([Promise.all(v.map((a) => a.finished.catch(() => null))), new Promise((r) => setTimeout(r, 4000))]); await dos(); } return true; })()`;
const ESTADO = `(() => ({ t: window.AQF && AQF.stage && +AQF.stage.t.toFixed(4), fase: (document.getElementById('fase-txt') || {}).textContent, ficha: window.AQF && AQF.ficha, y: Math.round(scrollY), nR: window.__nR }))()`;
for (const L of plan) {
  cur = L.name;
  const W = L.width || 1440, mobile = W < 768, H = mobile ? 844 : (L.height || 900);
  const t0 = Date.now();
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: L.rm ? 'reduce' : 'no-preference' }] });
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: L.dpr || 1, mobile });
  await send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: mobile ? 5 : 0 });
  const loaded = new Promise((r) => { loadRes = r; });
  await send('Page.navigate', { url: L.url });
  await Promise.race([loaded, sleep(30000)]);
  await sleep(L.wait ?? 1500);
  const rec = { name: L.name, url: L.url, width: W, states: [] };
  if (L.listo !== false) { rec.listo = await ev(LISTO(L.waitListoMs || 240000)); rec.listoMs = Date.now() - t0; }
  rec.gancho = await ev(GANCHO);
  console.log(`[${new Date().toISOString().slice(11, 19)}] carga ${L.name} listo=${JSON.stringify(rec.listo || null).slice(0, 260)} ${Date.now() - t0}ms`);
  for (const S of (L.states || [{ name: 'eval' }])) {
    const ts = Date.now();
    const n0 = await ev('window.__nR || 0');
    const r = S.js ? await ev(`(async () => { ${S.js}\n })()`) : null;
    // espera: que haya algún render nuevo (o 4 s) y luego «idle» ms sin render
    const idle = S.idle ?? 3000, max = S.max ?? 180000;
    if (rec.gancho === true && S.wait !== false) {
      const tw = Date.now();
      while (Date.now() - tw < max) {
        const e = await ev(`({ n: window.__nR, quieto: performance.now() - window.__ultR })`);
        if ((e.n > n0 || Date.now() - tw > 4000) && e.quieto > idle) break;
        await sleep(400);
      }
    } else await sleep(S.sleep ?? idle);
    await ev(CSS);
    await sleep(S.settle ?? 300);
    const est = await ev(ESTADO);
    const shots = [];
    if (S.frames) { for (let k = 0; k < S.frames; k++) { shots.push(await shoot(path.join(outDir, `${L.name}-${S.name}-f${String(k).padStart(2, '0')}.jpg`))); await sleep(S.every || 1000); } }
    else if (S.shot !== false) shots.push(await shoot(path.join(outDir, `${L.name}-${S.name}.jpg`)));
    rec.states.push({ name: S.name, r, est, ms: Date.now() - ts, shots });
    console.log(`  ${S.name} ${JSON.stringify(r).slice(0, 200)} ${JSON.stringify(est)} ${Date.now() - ts}ms`);
  }
  rec.ms = Date.now() - t0;
  log.loads.push(rec);
  fs.writeFileSync(path.join(outDir, 'informe.json'), JSON.stringify(log, null, 2));
}
console.log('consola:', log.console.length, 'excepciones:', log.exceptions.length, 'fallidas:', log.failed.length);
for (const c of log.console.slice(0, 20)) console.log('  ' + c);
for (const c of log.exceptions.slice(0, 10)) console.log('  EXC ' + c);
clearTimeout(hard);
fin(0);
