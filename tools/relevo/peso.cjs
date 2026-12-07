// peso.cjs — lo que descarga una página, como lo serviría GitHub Pages, en dos momentos:
//   inicial: hasta que el 3D avisa de que está listo (window.AQF3D.listoPromesa; sin 3D común —la v1, las
//            propuestas 2 y 4, el índice—, «load» + 8 s) y la red se queda quieta;
//   total:   tras bajar despacio hasta el final de la página (las propuestas cargan recursos por fases).
// Los archivos de texto (html, css, js, json, svg…) se cuentan comprimidos con gzip nivel 6, porque el servidor
// local no comprime y GitHub Pages sí; los binarios (imágenes, HDR, modelos, fuentes), tal cual. Lo propio
// (mismo origen) y lo externo (Google Fonts, Unsplash, jsDelivr…) se cuentan aparte.
//
// Uso (Chrome por turnos con el cerrojo común; WebGL por software, así que tarda):
//   flock -w 3600 /tmp/aqf-chrome.lock timeout 1800 node tools/relevo/peso.cjs --perfil=escritorio --salida=/tmp/aqf-bloc/peso/ahora-escritorio.json \
//     "http://127.0.0.1:8000/01-bajo-el-agua/?calidad=alta" "http://127.0.0.1:8001/01-bajo-el-agua/"
// Perfiles: escritorio (1440 × 900) y movil (390 × 844, táctil, DPR 2 y agente de usuario de Android).
// Para la versión actual pon tú el nivel en la URL: ?calidad=alta en escritorio (un ordenador con GPU) y
// ?calidad=media en móvil (el nivel 2 de un móvil de gama media). Sin forzarlo, esta máquina (WebGL por
// software y 4 núcleos) daría el nivel 1. La v1 no tiene niveles.
const zlib = require('node:zlib');
const fs = require('node:fs');
let playwright;
try { playwright = require('playwright'); } catch {
  const raiz = require('node:child_process').execSync('npm root -g').toString().trim();
  playwright = require(require('node:path').join(raiz, 'playwright'));
}

const opciones = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const urls = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const perfil = opciones.perfil || 'escritorio';
if (!urls.length || !['escritorio', 'movil'].includes(perfil)) {
  console.error('Uso: node tools/relevo/peso.cjs --perfil=escritorio|movil [--salida=archivo.json] <url> [<url>...]');
  process.exit(2);
}
const CONTEXTO = perfil === 'movil'
  ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' }
  : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const TEXTO = /\.(html?|css|m?js|json|svg|txt|xml|map)$/i;
const esTexto = (url, tipo) => TEXTO.test(new URL(url).pathname) || /text|javascript|json|svg|xml/i.test(tipo || '');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const kb = (b) => Math.round(b / 102.4) / 10;

async function medir(navegador, url) {
  const contexto = await navegador.newContext(CONTEXTO);
  const pagina = await contexto.newPage();
  const origen = new URL(url).origin;
  const vistas = new Map(); // url → { bytes, propio, tipo }
  const pendientes = new Set();
  pagina.on('response', (r) => {
    const u = r.url();
    if (!/^https?:/.test(u) || r.status() >= 300) return;
    const p = r.body().then((cuerpo) => {
      const tipo = r.headers()['content-type'] || '';
      const bytes = esTexto(u, tipo) ? zlib.gzipSync(cuerpo, { level: 6 }).length : cuerpo.length;
      vistas.set(u, { bytes, propio: u.startsWith(origen), tipo: tipo.split(';')[0] });
    }).catch(() => {}).finally(() => pendientes.delete(p));
    pendientes.add(p);
  });
  // Red quieta: ninguna petición en vuelo durante 1,5 s (tope de 60 s). waitForLoadState('networkidle') no
  // sirve para el segundo momento: si la página ya estuvo quieta una vez, resuelve al instante.
  let enVuelo = 0, ultimoCambio = Date.now();
  const cambio = (d) => { enVuelo += d; ultimoCambio = Date.now(); };
  pagina.on('request', () => cambio(1));
  pagina.on('requestfinished', () => cambio(-1));
  pagina.on('requestfailed', () => cambio(-1));
  const quieto = async () => {
    const tope = Date.now() + 60000;
    while (Date.now() < tope && (enVuelo > 0 || Date.now() - ultimoCambio < 1500)) await espera(250);
    await Promise.all([...pendientes]);
  };
  const foto = () => {
    const s = { propio: 0, externo: 0, archivos: vistas.size, porTipo: {} };
    for (const v of vistas.values()) {
      s[v.propio ? 'propio' : 'externo'] += v.bytes;
      const t = v.tipo || 'otro';
      s.porTipo[t] = (s.porTipo[t] || 0) + v.bytes;
    }
    return s;
  };
  await pagina.goto(url, { waitUntil: 'load', timeout: 120000 });
  const listo = await pagina.evaluate(async () => {
    if (!window.AQF3D) { await new Promise((r) => setTimeout(r, 8000)); return 'sin 3D común: load + 8 s'; }
    const p = window.AQF3D.listoPromesa || new Promise((r) => addEventListener('aqf3d:listo', r, { once: true }));
    return Promise.race([p.then(() => '3D listo'), new Promise((r) => setTimeout(() => r('3D: tiempo agotado (120 s)'), 120000))]);
  });
  await quieto();
  const inicial = foto();
  // Bajar despacio hasta el final (las propuestas cargan recursos al acercarse a cada sección)
  for (let i = 0; i < 200; i++) {
    const fin = await pagina.evaluate(() => { scrollBy(0, Math.round(innerHeight * 0.8)); return innerHeight + scrollY >= document.documentElement.scrollHeight - 2; });
    await espera(700);
    if (fin) break;
  }
  await espera(3000);
  await quieto();
  const total = foto();
  await contexto.close();
  return { url, perfil, listo, inicial, total };
}

(async () => {
  const navegador = await playwright.chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio'],
  });
  const resultados = [];
  for (const url of urls) {
    try {
      const r = await medir(navegador, url);
      resultados.push(r);
      console.log(`${url} [${perfil}] (${r.listo})\n  inicial: propio ${kb(r.inicial.propio)} KB + externo ${kb(r.inicial.externo)} KB (${r.inicial.archivos} archivos)\n  total:   propio ${kb(r.total.propio)} KB + externo ${kb(r.total.externo)} KB (${r.total.archivos} archivos)`);
    } catch (e) {
      resultados.push({ url, perfil, error: String(e.message || e) });
      console.log(`${url} [${perfil}] ERROR: ${e.message || e}`);
    }
  }
  await navegador.close();
  if (opciones.salida) { fs.writeFileSync(opciones.salida, JSON.stringify(resultados, null, 1)); console.log(`Detalle (por tipo) en ${opciones.salida}`); }
})();
