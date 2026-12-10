#!/usr/bin/env node
// qa-shot.mjs — headless QA + screenshots of a web page through the Chrome DevTools Protocol.
// Works on Windows, macOS and Linux (cloud sandboxes included). No npm dependencies on Node 22+
// (global fetch + WebSocket); on Node 18–21 run `npm i ws` and it is picked up automatically.
//
// Usage:
//   node tools/qa-shot.mjs <index.html path | file:// | http(s) URL> <outDir> [options]
// Options:
//   --widths=1440,390     viewport widths (width < 768 => mobile emulation + touch, height 844)
//   --height=900          desktop viewport height
//   --mobile-height=844   mobile viewport height (e.g. 617: an iPhone SE in Safari with its bars collapsed)
//   --dpr=1               device pixel ratio to emulate (2 = retina screenshots)
//   --shots=8             screenshots per width, spread from top to bottom of the page
//   --wait=2500           ms to wait after load before measuring (raise it for heavy 3D: 6000+)
//   --settle=800          ms to wait after each scroll before a screenshot
//   --reduced-motion      emulate prefers-reduced-motion: reduce
//   --eval-file=path.js   JS run in the page after load (top-level await OK). Its return value is
//                         printed, then "<w>-eval.jpg" is saved (before the scroll series).
//   --frames=12           capture N frames "<w>-fNN.jpg" at the current scroll position (after load
//   --frame-interval=250  and after --eval-file), one every N ms: use it to judge an animation.
//   --fps=2000            measure the requestAnimationFrame rate for N ms at the top of the page
//   --no-scroll           one screenshot where the page is (top, or where --eval-file left it), plus eval/frames
//   --gpu                 use the real GPU instead of forcing SwiftShader (software WebGL).
//                         The summary prints the WebGL renderer actually used.
//   --chrome=/path        browser executable (or env CHROME_PATH)
//   --timeout=240         hard timeout in seconds
//   --no-proxy            ignore HTTPS_PROXY/HTTP_PROXY (by default Chrome is pointed at them)
//   --insecure            ignore TLS certificate errors (only if a sandbox proxy breaks HTTPS)
//
// Output: <outDir>/<width>-NN.jpg screenshots + <outDir>/report.json, and a summary on stdout.
// Exit code 0 always (read the summary); "ISSUES: none" means no errors were detected.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
if (argv.length < 2) {
  console.error('Usage: node tools/qa-shot.mjs <page> <outDir> [--widths=1440,390] [--shots=8] [--wait=2500] [--reduced-motion] [--eval-file=x.js] [--frames=12] [--fps=2000] [--gpu] [--no-scroll]');
  process.exit(1);
}
const target = argv[0];
const outDir = path.resolve(argv[1]);
const opt = {};
for (const a of argv.slice(2)) {
  if (!a.startsWith('--')) continue;
  const i = a.indexOf('=');
  if (i === -1) opt[a.slice(2)] = true; else opt[a.slice(2, i)] = a.slice(i + 1);
}
const widths = String(opt.widths || '1440,390').split(',').map(Number).filter(Boolean);
const deskH = Number(opt.height || 900);
const dpr = Number(opt.dpr || 1);
const shotsPer = Math.max(1, Number(opt.shots || 8));
const waitMs = Number(opt.wait || 2500);
const settleMs = Number(opt.settle || 800);
const url = /^(https?|file):/i.test(target) ? target : pathToFileURL(path.resolve(target)).href;
fs.mkdirSync(outDir, { recursive: true });

let WS = globalThis.WebSocket;
if (!WS) {
  try { WS = (await import('ws')).WebSocket; }
  catch { console.error('This Node has no global WebSocket: use Node 22+ or run `npm i ws`.'); process.exit(1); }
}

// ---------- find a Chrome / Chromium / Edge ----------
function walk(dir, depth, out = []) {
  if (!dir || depth < 0 || out.length > 4000) return out;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!/^(locales|resources|swiftshader|MEIPreload|default_apps)$/i.test(e.name)) walk(p, depth - 1, out); }
    else out.push(p);
  }
  return out;
}
function findBrowser() {
  const c = [opt.chrome, process.env.CHROME_PATH].filter(Boolean);
  const home = os.homedir();
  if (process.platform === 'win32') {
    c.push('C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
      path.join(process.env.LOCALAPPDATA || 'C:/', 'Google/Chrome/Application/chrome.exe'),
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      'C:/Program Files/Microsoft/Edge/Application/msedge.exe');
  } else if (process.platform === 'darwin') {
    c.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium');
  } else {
    c.push('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
      '/snap/bin/chromium', '/opt/google/chrome/chrome');
  }
  // Browsers downloaded by Playwright, Puppeteer or `npx @puppeteer/browsers install chrome@stable`
  const caches = [process.env.PLAYWRIGHT_BROWSERS_PATH, path.join(home, '.cache/ms-playwright'), path.join(home, 'AppData/Local/ms-playwright'),
    path.join(home, 'Library/Caches/ms-playwright'), path.join(home, '.cache/puppeteer'), path.resolve('chrome'), path.resolve('.browsers')];
  const re = /[\\/](chrome|chrome\.exe|chrome-headless-shell|chrome-headless-shell\.exe|headless_shell|Chromium)$/;
  const found = caches.flatMap((d) => walk(d, 4)).filter((f) => re.test(f));
  found.sort((a, b) => Number(/headless/.test(a)) - Number(/headless/.test(b))); // prefer full Chrome
  c.push(...found);
  return c.find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } });
}
const exe = findBrowser();
if (!exe) {
  console.error('No Chrome/Chromium/Edge found. Install one, e.g.:\n' +
    '  npx @puppeteer/browsers install chrome@stable   (then CHROME_PATH=<printed path>)\n' +
    '  npx playwright install --with-deps chromium\n' +
    'or pass --chrome=/path/to/chrome');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = await new Promise((res) => { const srv = net.createServer(); srv.listen(0, '127.0.0.1', () => { const p = srv.address().port; srv.close(() => res(p)); }); });
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-shot-'));
const flags = ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`,
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', '--ignore-gpu-blocklist',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'];
if (opt.gpu) {
  flags.push('--enable-gpu', '--enable-gpu-rasterization');
  if (process.platform === 'win32') flags.push('--use-angle=d3d11');
} else {
  flags.push('--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader');
}
if (process.platform === 'linux') flags.push('--no-sandbox', '--disable-dev-shm-usage');
// Sandboxes that route traffic through an HTTP(S) proxy (e.g. cloud sessions): make Chrome use it too.
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy;
if (proxy && !opt['no-proxy']) flags.push(`--proxy-server=${proxy.replace(/^(https?:\/\/)[^@/]*@/, '$1')}`);
if (opt.insecure) flags.push('--ignore-certificate-errors');
flags.push('about:blank');
const browser = spawn(exe, flags, { stdio: 'ignore' });

const hardTimeout = setTimeout(() => { console.error(`qa-shot: hard timeout (${opt.timeout || 240}s)`); cleanup(1); }, Number(opt.timeout || 240) * 1000);
function cleanup(code = 0) {
  try { browser.kill(); } catch {}
  setTimeout(() => { try { fs.rmSync(userDir, { recursive: true, force: true }); } catch {} process.exit(code); }, 400);
}

async function getJSON(u) { const r = await fetch(u); return r.json(); }
let pageTarget;
for (let i = 0; i < 120 && !pageTarget; i++) {
  try {
    const list = await getJSON(`http://127.0.0.1:${port}/json/list`);
    pageTarget = list.find((t) => t.type === 'page');
  } catch {}
  if (!pageTarget) await sleep(250);
}
if (!pageTarget) { console.error(`Could not connect to the headless browser (${exe})`); cleanup(1); }

const ws = new WS(pageTarget.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let msgId = 0;
const pending = new Map();
const listeners = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data));
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
  const fns = listeners.get(msg.method);
  if (fns) fns.forEach((fn) => fn(msg.params));
};
function send(method, params = {}) {
  return new Promise((resolve) => { const id = ++msgId; pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
}
function on(method, fn) { if (!listeners.has(method)) listeners.set(method, []); listeners.get(method).push(fn); }
async function evaluate(expression, awaitPromise = true) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true, userGesture: true });
  if (r.result?.exceptionDetails) return { __error: r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text };
  return r.result?.result?.value;
}
async function shoot(file) {
  const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 72 });
  fs.writeFileSync(file, Buffer.from(shot.result.data, 'base64'));
  return file;
}

const report = { url, browser: exe, mode: opt.gpu ? 'gpu' : 'swiftshader', webgl: null, viewports: {}, console: [], exceptions: [], failedRequests: [], httpErrors: [], logErrors: [] };
let currentVp = 'init';
const reqUrls = new Map();
on('Network.requestWillBeSent', (p) => reqUrls.set(p.requestId, p.request.url));
on('Network.loadingFailed', (p) => {
  if (p.canceled) return;
  report.failedRequests.push({ vp: currentVp, url: (reqUrls.get(p.requestId) || '?').slice(0, 220), error: p.errorText, blocked: p.blockedReason || p.corsErrorStatus?.corsError });
});
on('Network.responseReceived', (p) => {
  if (p.response.status >= 400) report.httpErrors.push({ vp: currentVp, url: p.response.url.slice(0, 220), status: p.response.status });
});
on('Runtime.consoleAPICalled', (p) => {
  if (!['error', 'warning', 'assert'].includes(p.type)) return;
  const text = p.args.map((a) => (a.value !== undefined ? String(a.value) : a.description || a.type)).join(' ');
  report.console.push({ vp: currentVp, type: p.type, text: text.slice(0, 400) });
});
on('Runtime.exceptionThrown', (p) => {
  const d = p.exceptionDetails;
  report.exceptions.push({ vp: currentVp, text: (d.exception?.description || d.text || '').slice(0, 500), at: `${d.url || ''}:${d.lineNumber ?? ''}:${d.columnNumber ?? ''}` });
});
on('Log.entryAdded', (p) => {
  const e = p.entry;
  if (e.level === 'error' || e.level === 'warning') report.logErrors.push({ vp: currentVp, level: e.level, source: e.source, text: (e.text || '').slice(0, 300), url: (e.url || '').slice(0, 200) });
});
let loadResolve = null;
on('Page.loadEventFired', () => { if (loadResolve) { loadResolve(); loadResolve = null; } });

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: false });
if (opt['reduced-motion']) {
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
}

const GL_JS = `(() => { try { const c = document.createElement('canvas'); const gl = c.getContext('webgl2') || c.getContext('webgl');
  if (!gl) return 'no WebGL'; const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext ? 'WebGL2: ' : 'WebGL1: ') + (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
} catch (e) { return 'error: ' + e.message; } })()`;
const FPS_JS = (ms) => `new Promise((res) => { let n = 0; const t0 = performance.now();
  const f = () => { n++; const t = performance.now() - t0; if (t < ${ms}) requestAnimationFrame(f); else res(Math.round(n * 10000 / t) / 10); };
  requestAnimationFrame(f); })`;

const METRICS_JS = (W) => `(() => {
  const vw = ${W}, vh = window.innerHeight;
  const se = document.scrollingElement || document.documentElement;
  const offenders = [];
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.position === 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > vw + 1 || r.left < -1)) {
      let p = el.parentElement, clipped = false;
      while (p && p !== document.body) { const o = getComputedStyle(p); if (/(hidden|clip|auto|scroll)/.test(o.overflowX)) { clipped = true; break; } p = p.parentElement; }
      if (!clipped) offenders.push((el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\\s+/).slice(0,2).join('.') : '')) + ' [' + Math.round(r.left) + '→' + Math.round(r.right) + ']');
    }
    if (offenders.length >= 12) break;
  }
  const imgs = [...document.images];
  const broken = imgs.filter(i => i.complete && i.naturalWidth === 0 && (i.currentSrc || i.src)).map(i => (i.currentSrc || i.src).slice(0, 160));
  const noAlt = imgs.filter(i => !i.hasAttribute('alt')).length;
  const h1 = document.querySelectorAll('h1').length;
  const canvases = [...document.querySelectorAll('canvas')].map(c => { const r = c.getBoundingClientRect(); return c.width + 'x' + c.height + (r.width ? '' : ' (hidden)'); });
  const fonts = [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/["']/g, ''));
  const smallTargets = [...document.querySelectorAll('a, button, input, select, textarea, [role=button]')].filter(el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && (r.width < 24 || r.height < 24); }).length;
  return { vw, innerW: window.innerWidth, vh, scrollHeight: se.scrollHeight, docOverflowX: Math.max(se.scrollWidth, window.innerWidth) > vw + 1 ? Math.max(se.scrollWidth, window.innerWidth) : 0, offenders, broken, imgCount: imgs.length, imgsWithoutAlt: noAlt, h1Count: h1, canvases, fontsLoaded: [...new Set(fonts)], smallTapTargets: smallTargets, title: document.title, lang: document.documentElement.lang };
})()`;

const SCROLLER_JS = `(() => {
  const se = document.scrollingElement || document.documentElement;
  if (se.scrollHeight > innerHeight + 10) return { kind: 'window', h: se.scrollHeight };
  let best = null, bestH = 0;
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 10 && el.scrollHeight > bestH) { best = el; bestH = el.scrollHeight; }
  }
  if (best) { best.setAttribute('data-qa-scroller', '1'); return { kind: 'element', h: best.scrollHeight }; }
  return { kind: 'none', h: se.scrollHeight };
})()`;
const scrollTo = (y) => `(() => { const el = document.querySelector('[data-qa-scroller]'); if (el) el.scrollTo(0, ${y}); else window.scrollTo(0, ${y}); return true; })()`;

for (const w of widths) {
  const mobile = w < 768;
  const h = mobile ? Number(opt['mobile-height'] || 844) : deskH;
  currentVp = String(w);
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile });
  await send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: mobile ? 5 : 0 });
  const loaded = new Promise((r) => { loadResolve = r; });
  const t0 = Date.now();
  await send('Page.navigate', { url });
  await Promise.race([loaded, sleep(30000)]);
  const loadMs = Date.now() - t0;
  await sleep(waitMs);
  const vp = { width: w, height: h, dpr, loadMs, shots: [] };
  report.viewports[w] = vp;
  if (!report.webgl) report.webgl = await evaluate(GL_JS);
  if (opt.fps) vp.fps = await evaluate(FPS_JS(Number(opt.fps) || 2000));

  if (opt['eval-file']) {
    const code = fs.readFileSync(path.resolve(opt['eval-file']), 'utf8');
    vp.evalResult = await evaluate(`(async () => { ${code}\n })()`);
    await sleep(settleMs);
    vp.shots.push(await shoot(path.join(outDir, `${w}-eval.jpg`)));
  }
  if (opt.frames) {
    const n = Math.max(1, Number(opt.frames) || 12);
    const every = Number(opt['frame-interval'] || 250);
    for (let k = 0; k < n; k++) {
      vp.shots.push(await shoot(path.join(outDir, `${w}-f${String(k).padStart(2, '0')}.jpg`)));
      await sleep(every);
    }
  }

  const sc = await evaluate(SCROLLER_JS);
  vp.scroller = sc;
  const total = sc?.h || h;
  // Walk the whole page once so scroll-driven content, lazy images and pinned sections initialise.
  if (!opt['no-scroll']) {
    for (let y = 0; y < total; y += Math.round(h * 0.6)) { await evaluate(scrollTo(y)); await sleep(140); }
    await evaluate(scrollTo(0));
    await sleep(settleMs);
  }
  const sc2 = await evaluate(SCROLLER_JS);
  const fullH = sc2?.h || total;
  vp.metrics = await evaluate(METRICS_JS(w));
  const n = opt['no-scroll'] ? 1 : shotsPer;
  const maxY = Math.max(0, fullH - h);
  for (let k = 0; k < n; k++) {
    const y = n === 1 ? 0 : Math.round((maxY * k) / (n - 1));
    // --no-scroll: the single shot stays where the page is (e.g. where --eval-file=tools/nube/ir.js left
    // it); scrolling back to the top here would mix the DOM at y=0 with a 3D canvas still drawn lower down.
    if (!opt['no-scroll']) await evaluate(scrollTo(y));
    await sleep(settleMs);
    vp.shots.push(await shoot(path.join(outDir, `${w}-${String(k).padStart(2, '0')}.jpg`)));
  }
  // Metrics again after visiting everything (lazy images resolved by now).
  vp.metricsEnd = await evaluate(METRICS_JS(w));
}

fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));

// ---------- summary ----------
const issues = [];
const uniq = (arr, key) => { const s = new Set(); return arr.filter((x) => { const k = key(x); if (s.has(k)) return false; s.add(k); return true; }); };
for (const e of uniq(report.exceptions, (x) => x.text)) issues.push(`JS EXCEPTION [${e.vp}] ${e.text.split('\n')[0]} @ ${e.at}`);
for (const c of uniq(report.console.filter((c) => c.type !== 'warning'), (x) => x.text)) issues.push(`CONSOLE ${c.type.toUpperCase()} [${c.vp}] ${c.text}`);
for (const f of uniq(report.failedRequests, (x) => x.url)) issues.push(`REQUEST FAILED [${f.vp}] ${f.error}${f.blocked ? ' (' + f.blocked + ')' : ''} ${f.url}`);
for (const f of uniq(report.httpErrors, (x) => x.url)) issues.push(`HTTP ${f.status} [${f.vp}] ${f.url}`);
for (const l of uniq(report.logErrors.filter((l) => l.level === 'error'), (x) => x.text + x.url)) issues.push(`LOG ERROR [${l.vp}] ${l.source}: ${l.text} ${l.url}`);
for (const [w, vp] of Object.entries(report.viewports)) {
  const m = vp.metricsEnd || vp.metrics || {};
  if (m.docOverflowX) issues.push(`HORIZONTAL OVERFLOW @${w}px: document is ${m.docOverflowX}px wide`);
  if (m.offenders?.length) issues.push(`ELEMENTS PAST VIEWPORT EDGE @${w}px (unclipped): ${m.offenders.slice(0, 8).join(', ')}`);
  if (m.broken?.length) issues.push(`BROKEN IMAGES @${w}px: ${m.broken.slice(0, 6).join(' | ')}`);
  if (m.h1Count !== 1) issues.push(`H1 COUNT @${w}px = ${m.h1Count}`);
  if (m.imgsWithoutAlt) issues.push(`IMAGES WITHOUT ALT @${w}px: ${m.imgsWithoutAlt}`);
}
const warnings = uniq(report.console.filter((c) => c.type === 'warning'), (x) => x.text).map((c) => `console warning [${c.vp}] ${c.text}`);
console.log(`URL: ${url}`);
console.log(`Browser: ${path.basename(exe)} (${report.mode}) · ${report.webgl}`);
for (const [w, vp] of Object.entries(report.viewports)) {
  const m = vp.metricsEnd || vp.metrics || {};
  console.log(`@${w}px: load ${vp.loadMs}ms${vp.fps !== undefined ? `, ${vp.fps} fps at top` : ''}, page height ${m.scrollHeight}px, scroller ${vp.scroller?.kind}, images ${m.imgCount}, canvases [${(m.canvases || []).join(', ')}], small tap targets ${m.smallTapTargets}, fonts: ${(m.fontsLoaded || []).join(', ')}`);
  if (vp.evalResult !== undefined) console.log(`  eval result: ${JSON.stringify(vp.evalResult).slice(0, 1500)}`);
  console.log(`  shots: ${vp.shots.map((s) => path.basename(s)).join(', ')}`);
}
console.log(issues.length ? `ISSUES (${issues.length}):\n- ` + issues.join('\n- ') : 'ISSUES: none');
if (warnings.length) console.log(`WARNINGS (${warnings.length}):\n- ` + warnings.slice(0, 15).join('\n- '));
console.log(`Report: ${path.join(outDir, 'report.json')}  |  Screenshots in: ${outDir}`);
clearTimeout(hardTimeout);
ws.close();
cleanup(0);
