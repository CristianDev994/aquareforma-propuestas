// Construye en dist/ la web definitiva de Aquareforma (aquareformaw.com) a partir de la propuesta 5:
//   - la propuesta tal cual (index.html, css/, js/, img/) y lo compartido que usa: assets/3d/ (todo CC0, con sus
//     créditos), vendor/ (con sus licencias) y el logo;
//   - sin lo de la fase de propuestas: el noindex y el selector entre propuestas;
//   - con su dirección en la canónica, Open Graph y los datos estructurados; con los enlaces legales del pie; y con
//     <meta name="aqf-precios">, de donde la web lee los precios que Diego cambia en su panel;
//   - y con las páginas de paginas/: aviso legal, privacidad, cookies y error (sobre paginas/plantilla.html, con los
//     datos del titular de titular.json, que es privado), robots.txt, sitemap.xml y las cabeceras (_headers).
// Cada cambio en la propuesta se busca tal cual: si la propuesta cambia y un texto ya no está, se para con un error
// en vez de publicar algo a medias. Comprueba también que los precios de partida de la web y los del panel coinciden.
//
// Uso: node construir.mjs [--precios=URL]
//   --precios: de dónde lee la web los precios (por defecto, la nube del panel en Cloudflare). Para probar en local
//   con el panel en http://127.0.0.1:8787: --precios=http://127.0.0.1:8787/v1/web/precios (npm run dev lo pone solo).
import { readFile, writeFile, rm, mkdir, cp, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import { DE_PARTIDA, CAMPOS, leerRuta } from '../panel/web/js/precios-web.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..');
const P5 = path.join(RAIZ, '05-tu-primer-chapuzon');
const PAGINAS = path.join(AQUI, 'paginas');
const DIST = path.join(AQUI, 'dist');
const WEB = 'https://aquareformaw.com';
const PRECIOS = (process.argv.find((a) => a.startsWith('--precios=')) || '').slice('--precios='.length)
  || 'https://panel.aquareformaw.com/v1/web/precios';

const leer = async (ruta) => (await readFile(ruta, 'utf8')).replace(/\r\n/g, '\n');
const escapar = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Cambia un texto que tiene que estar exactamente `veces` veces. */
function cambiar(texto, viejo, nuevo, veces = 1) {
  const n = texto.split(viejo).length - 1;
  if (n !== veces) {
    throw new Error(`index.html: «${viejo.slice(0, 80).replace(/\n/g, '⏎')}» aparece ${n} veces (se esperaban ${veces}). ¿Ha cambiado la propuesta 5?`);
  }
  return texto.split(viejo).join(nuevo);
}

/* 1. Los precios de partida de la web (PRECIOS en js/main.js) tienen que ser los del panel (precios-web.js) */
async function comprobarPrecios() {
  const js = await leer(path.join(P5, 'js/main.js'));
  const m = /const PRECIOS = (\{[\s\S]*?\n {2}\});/.exec(js);
  if (!m) throw new Error('No encuentro «const PRECIOS = {…};» en js/main.js de la propuesta 5.');
  const web = vm.runInNewContext(`(${m[1]})`);
  const distintas = CAMPOS.filter((c) => JSON.stringify(leerRuta(web, c.ruta)) !== JSON.stringify(leerRuta(DE_PARTIDA, c.ruta)));
  if (distintas.length) {
    throw new Error('Los precios de partida de la web y los del panel no coinciden en: '
      + distintas.map((c) => `${c.ruta} (web ${JSON.stringify(leerRuta(web, c.ruta))}, panel ${JSON.stringify(leerRuta(DE_PARTIDA, c.ruta))})`).join(', ')
      + '. Cambia los dos a la vez: 05-tu-primer-chapuzon/js/main.js y panel/web/js/precios-web.js.');
  }
}

/* 2. La portada: la propuesta 5 sin lo de la fase de propuestas */
async function portada() {
  let html = await leer(path.join(P5, 'index.html'));
  html = cambiar(html,
    '  <!-- Previsualización (GitHub Pages): quitar esta línea al publicar la web definitiva -->\n  <meta name="robots" content="noindex, nofollow">\n', '');
  html = cambiar(html,
    '<!-- Navegador entre propuestas: solo para la presentación, se quita en producción -->\n<script src="../assets/propuesta-nav.js" defer></script>\n', '');
  html = cambiar(html, 'https://www.aquareforma.es/', `${WEB}/`, 3);   // canónica, og:url y datos estructurados
  html = cambiar(html, '"../assets/', '"assets/', 2);                   // el icono y el mapa de módulos 3D
  html = cambiar(html, `<link rel="canonical" href="${WEB}/">\n`,
    `<link rel="canonical" href="${WEB}/">\n`
    + '<!-- Los precios que Diego cambia desde su panel (js/main.js: preciosDeDiego) -->\n'
    + `<meta name="aqf-precios" content="${escapar(PRECIOS)}">\n`
    + `<link rel="preconnect" href="${escapar(new URL(PRECIOS).origin)}" crossorigin>\n`);
  html = cambiar(html,
    '      <!-- ENLACES LEGALES PROVISIONALES: enlazar las páginas de aviso legal, privacidad y cookies cuando existan -->\n'
    + '      <ul>\n        <li><a href="#">Aviso legal</a></li>\n        <li><a href="#">Privacidad</a></li>\n        <li><a href="#">Cookies</a></li>\n      </ul>\n'
    + '      <p class="pie-nota">Propuesta de diseño. Imágenes de ejemplo: se sustituirán por fotos reales de obras de Aquareforma.</p>',
    '      <ul>\n        <li><a href="/aviso-legal">Aviso legal</a></li>\n        <li><a href="/privacidad">Privacidad</a></li>\n        <li><a href="/cookies">Cookies</a></li>\n      </ul>\n'
    + '      <p class="pie-nota">Imágenes de ejemplo: se sustituirán por fotos reales de obras de Aquareforma.</p>');
  for (const resto of ['noindex', 'propuesta-nav', 'aquareforma.es', '../assets/', 'href="#">Aviso']) {
    if (html.includes(resto)) throw new Error(`index.html: queda «${resto}» después de prepararla.`);
  }
  await writeFile(path.join(DIST, 'index.html'), html);
}

/* 3. Las páginas legales y la de error, sobre la plantilla y con los datos del titular */
async function datosTitular() {
  const archivo = path.join(AQUI, 'titular.json');
  if (!existsSync(archivo)) throw new Error('Falta sitio/titular.json, con los datos del aviso legal: copia titular.ejemplo.json y rellénalo.');
  const t = JSON.parse(await readFile(archivo, 'utf8'));
  if (!t.nombre || /EJEMPLO|APELLIDOS/i.test(t.nombre)) throw new Error('sitio/titular.json: falta el nombre del titular.');
  const faltan = ['nif', 'domicilio'].filter((k) => !String(t[k] || '').trim());
  if (faltan.length) console.warn(`Aviso: en titular.json falta ${faltan.join(' y ')}: el aviso legal sale sin ${faltan.length > 1 ? 'ellos' : 'él'}, y la ley lo pide.`);
  return { nombre: t.nombre.trim(), nif: String(t.nif || '').trim(), domicilio: String(t.domicilio || '').trim() };
}

function rellenar(texto, datos, donde) {
  // <!--si nif-->…<!--fin-->: solo si hay ese dato
  const con = texto.replace(/<!--si (\w+)-->([\s\S]*?)<!--fin-->/g, (_, k, dentro) => (datos[k] ? dentro : ''));
  return con.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in datos)) throw new Error(`${donde}: no sé rellenar {{${k}}}.`);
    return datos[k];
  });
}

async function paginas() {
  const titular = await datosTitular();
  const plantilla = await leer(path.join(PAGINAS, 'plantilla.html'));
  const datosEscapados = Object.fromEntries(Object.entries(titular).map(([k, v]) => [k, escapar(v)]));
  for (const nombre of ['aviso-legal', 'privacidad', 'cookies', '404']) {
    const fuente = await leer(path.join(PAGINAS, `${nombre}.html`));
    const m = /^<!--(\{[\s\S]*?\})-->\n/.exec(fuente);
    if (!m) throw new Error(`paginas/${nombre}.html: falta la primera línea con su título y su descripción.`);
    const meta = JSON.parse(m[1]);
    const contenido = rellenar(fuente.slice(m[0].length), datosEscapados, `paginas/${nombre}.html`).trim();
    // Fuera de Google: no aportan nada en una búsqueda (y así el nombre completo del titular no sale en ella)
    const cabeza = '<meta name="robots" content="noindex, follow">';
    const html = rellenar(plantilla, { titulo: escapar(meta.titulo), descripcion: escapar(meta.descripcion), cabeza, contenido }, 'paginas/plantilla.html');
    if (/\{\{|<!--si /.test(html)) throw new Error(`paginas/${nombre}.html: queda algo sin rellenar.`);
    await writeFile(path.join(DIST, `${nombre}.html`), html);
  }
  for (const archivo of ['legal.css', 'robots.txt', 'sitemap.xml', '_headers']) {
    await writeFile(path.join(DIST, archivo), await leer(path.join(PAGINAS, archivo)));
  }
}

async function contar(dir) {
  let archivos = 0, bytes = 0;
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { const r = await contar(p); archivos += r.archivos; bytes += r.bytes; } else { archivos++; bytes += (await stat(p)).size; }
  }
  return { archivos, bytes };
}

await comprobarPrecios();
await rm(DIST, { recursive: true, force: true });
await mkdir(path.join(DIST, 'assets'), { recursive: true });
for (const d of ['css', 'js', 'img']) await cp(path.join(P5, d), path.join(DIST, d), { recursive: true });
await cp(path.join(RAIZ, 'assets', '3d'), path.join(DIST, 'assets', '3d'), { recursive: true });
await cp(path.join(RAIZ, 'assets', 'logo-aquareforma.svg'), path.join(DIST, 'assets', 'logo-aquareforma.svg'));
await cp(path.join(RAIZ, 'vendor'), path.join(DIST, 'vendor'), { recursive: true });
await portada();
await paginas();
const { archivos, bytes } = await contar(DIST);
console.log(`Web construida en sitio/dist: ${archivos} archivos, ${(bytes / 1048576).toFixed(1)} MB. Precios de: ${PRECIOS}`);
