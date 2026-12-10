// La llave maestra del panel: sirve para devolverle el acceso a Diego si un día olvida el PIN y pierde su llave de
// emergencia. Se usa en el ordenador de quien mantiene el panel, con Node 22 y sin instalar nada (desde panel/):
//
//   node herramientas/rescate.mjs                        da la llave de emergencia de Diego (pide la llave maestra)
//   node herramientas/rescate.mjs comprobar              solo comprueba que su copia está en la nube y que se abre
//   node herramientas/rescate.mjs nueva --archivo=RUTA   crea una llave maestra y la guarda en RUTA (fuera del repo)
//
// Opciones: --archivo=RUTA lee la llave maestra de ese archivo en vez de pedirla (también vale la variable de
// entorno LLAVE_MAESTRA); --servidor=URL cambia el servidor (por defecto, https://panel.aquareformaw.com).
//
// La llave maestra son 16 bytes al azar, escritos como la de emergencia (28 letras y números). De ella salen, con
// HKDF-SHA-256: una llave ECDH P-256, cuya parte pública va en web/js/config.js (RESCATE) y con la que el panel
// cierra la copia de su llave (cripto.js, sobreDeRescate); y el código para pedirle esa copia al servidor, que
// solo guarda su SHA-256 (secreto RESCATE_VERIFICADOR). La llave maestra no sale nunca de este ordenador.
import { createECDH, hkdfSync } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as C from '../web/js/cripto.js';

export const SERVIDOR = 'https://panel.aquareformaw.com';
const SAL = new TextEncoder().encode('aquareforma-panel-v1');
const ORDEN_P256 = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551n;

const hkdf = (semilla, info, n) => new Uint8Array(hkdfSync('sha256', semilla, SAL, info, n));
const sha256 = async (b) => new Uint8Array(await crypto.subtle.digest('SHA-256', b));

/** Todo lo que sale de la llave maestra (sus 16 bytes). */
export async function derivarMaestra(semilla) {
  let d = null;
  for (let i = 0; !d; i++) {
    const c = hkdf(semilla, `maestra-ecdh-${i}`, 32);
    const v = BigInt('0x' + Buffer.from(c).toString('hex'));
    if (v > 0n && v < ORDEN_P256) d = c;   // casi siempre a la primera
  }
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(d);
  const pub = new Uint8Array(ecdh.getPublicKey());   // 0x04 · x · y (65 bytes)
  const privada = await crypto.subtle.importKey('jwk',
    { kty: 'EC', crv: 'P-256', d: C.aB64(d), x: C.aB64(pub.subarray(1, 33)), y: C.aB64(pub.subarray(33, 65)) },
    { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  d.fill(0);
  const token = hkdf(semilla, 'maestra-acceso', 32);
  return {
    privada,
    publica: C.aB64(pub),                        // para web/js/config.js (RESCATE)
    para: C.aB64(await sha256(pub)),             // lo que llevan las copias cerradas con ella
    token: C.aB64(token),                        // para pedir las copias al servidor
    verificador: C.aB64(await sha256(token))     // para Cloudflare (secreto RESCATE_VERIFICADOR)
  };
}

/** Pide al servidor las copias y las abre: [{ cuenta, guardado, llave }] (o { …, error } si una no se abre). */
export async function recuperar(semilla, { servidor = SERVIDOR } = {}) {
  const m = await derivarMaestra(semilla);
  let r;
  try {
    r = await fetch(servidor.replace(/\/+$/, '') + '/v1/rescate/recoger', { method: 'POST', headers: { Authorization: `Bearer ${m.token}` } });
  } catch (e) {
    throw new Error(`No hay conexión con ${servidor}.`);
  }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Error('El servidor no reconoce esta llave maestra. ¿Es la buena? (La llave de emergencia de Diego no sirve aquí.)');
  if (r.status === 429) throw new Error('Demasiados intentos fallidos seguidos: espera 10 minutos.');
  if (j.error === 'rescate-sin-configurar') throw new Error('Al servidor le falta su parte de la llave maestra: npx wrangler secret put RESCATE_VERIFICADOR (ver LEEME.md).');
  if (!r.ok) throw new Error(`El servidor ha respondido con un error (${r.status}${j.error ? `: ${j.error}` : ''}).`);
  const copias = [];
  for (const x of j.rescates || []) {
    if (x.sobre?.para !== m.para) {
      copias.push({ cuenta: x.cuenta, guardado: x.guardado, error: 'esta copia se cerró con otra llave maestra (la de antes). Se cambiará sola por una nueva cuando Diego abra el panel con conexión.' });
      continue;
    }
    try {
      const llave = await C.abrirSobreDeRescate(x.sobre, m.privada);
      if ((await C.derivar(llave)).cuenta !== x.cuenta) throw new Error('no es la llave de esa cuenta');
      copias.push({ cuenta: x.cuenta, guardado: x.guardado, llave });
    } catch (e) {
      copias.push({ cuenta: x.cuenta, guardado: x.guardado, error: 'la copia no se ha podido abrir con esta llave maestra.' });
    }
  }
  return copias;
}

/* ───────────── Desde la línea de órdenes ───────────── */
const AYUDA = `Uso (desde la carpeta panel):
  node herramientas/rescate.mjs                        la llave de emergencia de Diego
  node herramientas/rescate.mjs comprobar              comprueba que su copia está en la nube
  node herramientas/rescate.mjs nueva --archivo=RUTA   crea una llave maestra nueva y la guarda en RUTA
Opciones: --archivo=RUTA (lee de ahí la llave maestra), --servidor=URL`;

function opcion(nombre) {
  const a = process.argv.find((x) => x.startsWith(`--${nombre}=`));
  return a ? a.slice(nombre.length + 3) : '';
}

/** Pide un texto sin que se vea en pantalla (con asteriscos). Desde una tubería, lee la primera línea. */
function preguntarOculto(texto) {
  const entrada = process.stdin;
  if (!entrada.isTTY) {
    return new Promise((ok) => {
      let datos = '';
      entrada.setEncoding('utf8');
      entrada.on('data', (d) => { datos += d; });
      entrada.on('end', () => ok(datos.split(/\r?\n/)[0] || ''));
    });
  }
  return new Promise((ok) => {
    let valor = '';
    const terminar = () => { entrada.off('data', alEscribir); entrada.setRawMode(false); entrada.pause(); process.stdout.write('\n'); };
    const alEscribir = (d) => {
      for (const ch of d) {
        if (ch === '\r' || ch === '\n') { terminar(); ok(valor); return; }
        if (ch === '\u0003') { terminar(); process.exit(130); }
        if (ch === '\u007f' || ch === '\b') { if (valor) { valor = valor.slice(0, -1); process.stdout.write('\b \b'); } continue; }
        if (ch >= ' ') { valor += ch; process.stdout.write('*'); }
      }
    };
    process.stdout.write(texto);
    entrada.setEncoding('utf8');
    entrada.setRawMode(true);
    entrada.resume();
    entrada.on('data', alEscribir);
  });
}

async function leerMaestra() {
  let texto = process.env.LLAVE_MAESTRA || '';
  const archivo = opcion('archivo');
  if (!texto && archivo) {
    const m = /[0-9A-Z]{4}(?:-[0-9A-Z]{4}){6}/.exec(readFileSync(archivo, 'utf8'));
    if (!m) throw new Error(`En ${archivo} no hay ninguna llave de 7 grupos de 4.`);
    texto = m[0];
  }
  if (!texto) texto = await preguntarOculto('Escribe o pega la llave maestra: ');
  return C.llaveDeCodigo(texto);
}

function textoArchivo(codigo, hoy) {
  return [
    'LLAVE MAESTRA · Panel de presupuestos de Aquareforma',
    '',
    `        ${codigo}`,
    '',
    `Creada el ${hoy}.`,
    '',
    'Para qué sirve: si Diego olvida el PIN y pierde su llave de emergencia, con esta llave le devuelves el acceso.',
    'En la carpeta panel del repositorio:',
    '',
    '    node herramientas/rescate.mjs',
    '',
    'Te pide esta llave y te da la llave de emergencia de Diego. Él la escribe en su panel, en «¿Has olvidado el PIN?»,',
    'y elige un PIN nuevo. En un móvil nuevo: «Ya lo uso en otro aparato» → «Usa tu llave de emergencia».',
    '',
    'Cuando Diego active la copia en la nube, comprueba que su copia ha llegado:',
    '',
    '    node herramientas/rescate.mjs comprobar',
    '',
    'Quien tenga esta llave puede abrir los presupuestos de Diego. Guárdala en tu gestor de contraseñas y en papel,',
    'en casa. Nunca en el repositorio, en una foto, por WhatsApp ni por correo.',
    ''
  ].join('\r\n');
}

async function nueva() {
  const archivo = opcion('archivo');
  if (!archivo) throw new Error('Di dónde guardarla, fuera del repositorio: --archivo=RUTA');
  const semilla = crypto.getRandomValues(new Uint8Array(16));
  const m = await derivarMaestra(semilla);
  const hoy = new Date().toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'long', year: 'numeric' });
  try {
    writeFileSync(archivo, textoArchivo(C.codigoDeLlave(semilla), hoy), { encoding: 'utf8', flag: 'wx' });
  } catch (e) {
    throw new Error(e.code === 'EEXIST' ? `${archivo} ya existe y no lo piso. Si de verdad quieres otra llave maestra, bórralo tú antes.` : e.message);
  } finally { semilla.fill(0); }
  console.log(`Llave maestra guardada en ${archivo} (aquí no se enseña).\n`);
  console.log(`1. Parte pública, para web/js/config.js (RESCATE):\n   ${m.publica}\n`);
  console.log(`2. Para Cloudflare: npx wrangler secret put RESCATE_VERIFICADOR, y pega:\n   ${m.verificador}\n`);
  console.log('3. npm run desplegar. El panel de Diego deja su copia con la llave nueva la próxima vez que se sincroniza.');
}

async function principal() {
  const orden = process.argv.slice(2).find((a) => !a.startsWith('--')) || 'recuperar';
  if (orden === 'nueva') return nueva();
  if (orden !== 'recuperar' && orden !== 'comprobar') { console.log(AYUDA); process.exitCode = 2; return; }
  const semilla = await leerMaestra();
  const copias = await recuperar(semilla, { servidor: opcion('servidor') || SERVIDOR });
  semilla.fill(0);
  if (!copias.length) {
    console.log('En la nube todavía no hay ninguna copia de la llave de Diego. Su panel la deja sola en cuanto activa la copia en la nube y se sincroniza.');
    process.exitCode = 1;
    return;
  }
  for (const c of copias) {
    const fecha = new Date(c.guardado).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'long', timeStyle: 'short' });
    if (c.error) { console.log(`✗ Copia del ${fecha}: ${c.error}`); process.exitCode = 1; continue; }
    if (orden === 'comprobar') {
      console.log(`✓ La copia de la llave de Diego está en la nube (del ${fecha}) y tu llave maestra la abre.`);
    } else {
      console.log(`Llave de emergencia de Diego (copia del ${fecha}):\n\n    ${C.codigoDeLlave(c.llave)}\n`);
      console.log('Dásela en mano o díctasela (no por WhatsApp ni por correo). En su panel, «¿Has olvidado el PIN?»: la escribe');
      console.log('y elige un PIN nuevo. En un móvil nuevo: «Ya lo uso en otro aparato» → «Usa tu llave de emergencia».');
    }
    c.llave.fill(0);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal().catch((e) => { console.error(`✗ ${e.message}`); process.exitCode = 1; });
}
