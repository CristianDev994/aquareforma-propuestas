// Comprobaciones de la etapa 4 que qa-shot no hace: impresión (PDF real con Page.printToPDF) y teclado
// (Tab por la página: qué se enfoca, si el anillo de foco se ve y capturas de algunos pasos).
// node imprimir-teclado.mjs <url> <carpeta> [--width=1440] [--tabs=40]
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import net from 'node:net'; import os from 'node:os'; import path from 'node:path';
const args = process.argv.slice(2);
const [url, out] = args.filter((a) => !a.startsWith('--'));
const opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const width = +(opt.width || 1440), height = width < 768 ? 844 : 900, movil = width < 768, tabs = +(opt.tabs || 40);
fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'imp-'));
const exe = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const br = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', '--hide-scrollbars',
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-dev-shm-usage', 'about:blank'], { stdio: 'ignore' });
let tgt;
for (let i = 0; i < 120 && !tgt; i++) { try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); } catch {} if (!tgt) await sleep(250); }
const ws = new WebSocket(tgt.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let id = 0; const pend = new Map(); const errores = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') errores.push('excepción: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errores.push(m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
  if (m.method === 'Network.loadingFailed' && !m.params.canceled) errores.push('red: ' + m.params.errorText);
};
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: movil });
if (movil) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await send('Page.navigate', { url });
await sleep(+(opt.wait || 5000));
const informe = { url, width, foco: [], errores };
// Teclado
const desc = `(() => { const a = document.activeElement; if (!a || a === document.body) return null;
  const r = a.getBoundingClientRect(), cs = getComputedStyle(a);
  return { tag: a.tagName.toLowerCase(), texto: (a.getAttribute('aria-label') || a.textContent || a.value || '').trim().replace(/\\s+/g, ' ').slice(0, 50),
    clase: String(a.className).slice(0, 40), href: a.getAttribute('href'), x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height),
    contorno: cs.outlineStyle !== 'none' ? cs.outlineWidth + ' ' + cs.outlineStyle + ' ' + cs.outlineColor : 'sin outline', sombra: cs.boxShadow !== 'none' ? cs.boxShadow.slice(0, 60) : '',
    visible: r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' }; })()`;
for (let i = 1; i <= tabs; i++) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  await sleep(350);
  informe.foco.push(await ev(desc));
  if ([1, 2, 3, 6, 12, 20, 30].includes(i)) {
    await sleep(900);
    const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
    fs.writeFileSync(path.join(out, `${width}-tab${String(i).padStart(2, '0')}.jpg`), Buffer.from(s.result.data, 'base64'));
  }
}
// Impresión
await ev('scrollTo(0, 0)');
const pdf = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true });
if (pdf.result?.data) fs.writeFileSync(path.join(out, `${width}-impresion.pdf`), Buffer.from(pdf.result.data, 'base64'));
await send('Emulation.setEmulatedMedia', { media: 'print' });
await sleep(400);
informe.impresion = await ev(`(() => { const q = (s) => [...document.querySelectorAll(s)].filter((e) => getComputedStyle(e).display !== 'none').length;
  return { agua: q('.agua'), lienzos: [...document.querySelectorAll('canvas')].filter((c) => c.offsetParent !== null).length, mosaico: q('.hero__mosaico'), orillas: q('.orilla'), profundimetro: q('.profundimetro'), alto: document.documentElement.scrollHeight }; })()`);
fs.writeFileSync(path.join(out, `${width}-informe.json`), JSON.stringify(informe, null, 1));
console.log(JSON.stringify({ impresion: informe.impresion, errores, focos: informe.foco.filter(Boolean).length }, null, 0));
br.kill(); setTimeout(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} process.exit(0); }, 300);
