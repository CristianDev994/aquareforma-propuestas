// Prueba del servidor contra `npm run dev` (http://127.0.0.1:8787, con CODIGO_ALTA=PRUEBA-LOCAL y el
// RESCATE_VERIFICADOR de prueba en .dev.vars: copia .dev.vars.ejemplo) y con el estado vacío.
// Uso: node pruebas/api.mjs [base] [--limites]
// Con --limites prueba también el freno de intentos fallidos, que deja la IP local bloqueada 10 minutos:
// luego reinicia el servidor con el estado limpio (rm -rf .wrangler/state).
// Nunca contra el servidor de verdad: da de alta una cuenta de prueba y ocuparía el sitio de la de Diego.
import * as C from '../web/js/cripto.js';
import { derivarMaestra, recuperar } from '../herramientas/rescate.mjs';
import { DE_PARTIDA } from '../web/js/precios-web.js';

const BASE = (process.argv.find((a) => a.startsWith('http')) || 'http://127.0.0.1:8787').replace(/\/+$/, '');
const LIMITES = process.argv.includes('--limites');
const ORIGEN = new URL(BASE).origin;   // el panel habla con la nube desde su misma dirección
const MAESTRA_PRUEBA = Uint8Array.from({ length: 16 }, (_, i) => i + 1);   // su verificador está en .dev.vars.ejemplo
const fallos = [];
let n = 0;
const ok = (cond, msg) => { n++; if (!cond) fallos.push(msg); console.log(`${cond ? 'OK ' : 'MAL'} ${msg}`); };

const aB64 = (b) => Buffer.from(b).toString('base64url');
const azar = (k) => {
  const b = new Uint8Array(k);
  for (let i = 0; i < k; i += 65536) crypto.getRandomValues(b.subarray(i, Math.min(k, i + 65536)));
  return b;
};
const iguales = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
/** Como en el panel: la cuenta y el acceso salen de una llave de emergencia. */
async function credenciales() {
  const llave = azar(16);
  const d = await C.derivar(llave);
  return { llave, cuenta: d.cuenta, acceso: d.acceso, verificador: d.verificador };
}
const pedir = (ruta, { metodo = 'GET', cred, auth, cuerpo, tipo, origen = ORIGEN } = {}) => fetch(BASE + ruta, {
  method: metodo,
  headers: {
    ...(origen ? { Origin: origen } : {}),
    ...(auth ? { Authorization: auth } : cred ? { Authorization: `Bearer ${cred.cuenta}.${cred.acceso}` } : {}),
    ...(tipo ? { 'Content-Type': tipo } : {})
  },
  body: cuerpo
});
const pedirJSON = (ruta, obj, o = {}) => pedir(ruta, { metodo: 'POST', cuerpo: JSON.stringify(obj), tipo: 'application/json', ...o });

(async () => {
  // El panel, en la misma dirección que la nube
  let r = await fetch(BASE + '/');
  ok(r.status === 200 && /text\/html/.test(r.headers.get('content-type')) && /frame-ancestors 'none'/.test(r.headers.get('content-security-policy') || '') && r.headers.get('x-robots-tag') === 'noindex, nofollow',
    `El panel: ${r.status}, con sus cabeceras de seguridad`);
  r = await fetch(BASE + '/js/config.js');
  ok(r.status === 200 && /javascript/.test(r.headers.get('content-type')), `Sus archivos: ${r.status}`);
  r = await fetch(BASE + '/_headers');
  ok(r.status === 404, `El archivo de cabeceras no se sirve: ${r.status}`);

  // Desde qué webs
  r = await pedir('/v1/estado', { metodo: 'OPTIONS' });
  ok(r.status === 204, `OPTIONS desde el propio panel: ${r.status}`);
  r = await pedir('/v1/estado', { metodo: 'OPTIONS', origen: 'https://otra-web.example' });
  ok(r.status === 403, `OPTIONS desde otra web: ${r.status}`);
  r = await pedir('/v1/estado', { origen: 'https://otra-web.example' });
  ok(r.status === 403, `GET desde otra web: ${r.status}`);
  r = await pedir('/v1/estado');
  ok(r.status === 401 && r.headers.get('cache-control') === 'no-store', `Sin credenciales: ${r.status}, no-store`);

  // Alta
  const A = await credenciales();
  r = await pedirJSON('/v1/alta', { cuenta: A.cuenta, verificador: A.verificador, codigo: 'MAL' });
  ok(r.status === 403, `Alta con código malo: ${r.status}`);
  r = await pedirJSON('/v1/alta', { cuenta: A.cuenta, verificador: A.verificador, codigo: 'prueba-local' });
  const alta = await r.json();
  if (alta.error === 'sin-sitio') { console.log('La cuenta de una prueba anterior ocupa el sitio: borra .wrangler/state y reinicia el servidor.'); process.exit(2); }
  ok(r.status === 200 && alta.ok, `Alta con el código (sin distinguir mayúsculas): ${r.status}`);
  r = await pedirJSON('/v1/alta', { cuenta: A.cuenta, verificador: A.verificador, codigo: '' });
  ok(r.status === 200 && (await r.json()).yaExistia, 'Alta repetida desde otro aparato con la misma llave: ya existía');
  const B = await credenciales();
  r = await pedirJSON('/v1/alta', { cuenta: B.cuenta, verificador: B.verificador, codigo: 'PRUEBA-LOCAL' });
  ok(r.status === 409 && (await r.json()).error === 'sin-sitio', `Segunda cuenta con MAX_CUENTAS=1: ${r.status}`);
  r = await pedirJSON('/v1/alta', { cuenta: A.cuenta, verificador: B.verificador, codigo: 'PRUEBA-LOCAL' });
  ok(r.status === 409, `Alta de la misma cuenta con otro verificador: ${r.status}`);
  r = await pedir('/v1/estado', { cred: { cuenta: A.cuenta, acceso: B.acceso } });
  ok(r.status === 401, `Acceso con la llave equivocada: ${r.status}`);

  // Registros
  r = await pedir('/v1/estado', { cred: A });
  ok(r.status === 200, `Estado: ${JSON.stringify(await r.json())}`);
  const datos1 = azar(5000);
  const t1 = '2026-12-10T10:00:00.000Z';
  r = await pedir(`/v1/registros/p_prueba1?actualizado=${t1}`, { metodo: 'PUT', cred: A, cuerpo: datos1, tipo: 'application/octet-stream' });
  const s1 = (await r.json()).seq;
  ok(r.status === 200 && s1 === 1, `PUT de un registro: seq ${s1}`);
  r = await pedir('/v1/registros/p_prueba1', { cred: A });
  const vuelta = new Uint8Array(await r.arrayBuffer());
  ok(r.status === 200 && Buffer.compare(Buffer.from(vuelta), Buffer.from(datos1)) === 0 && r.headers.get('x-actualizado') === t1, 'GET devuelve los mismos bytes y la fecha');
  r = await pedir(`/v1/registros/p_prueba1?actualizado=2026-12-09T10:00:00.000Z`, { metodo: 'PUT', cred: A, cuerpo: azar(10), tipo: 'application/octet-stream' });
  ok(r.status === 409 && (await r.json()).actualizado === t1, `Un cambio más viejo no pisa al nuevo: ${r.status}`);
  r = await pedir(`/v1/registros/p_prueba1?actualizado=${t1}`, { metodo: 'PUT', cred: A, cuerpo: datos1, tipo: 'application/octet-stream' });
  ok(r.status === 200, `El mismo cambio otra vez (reintento): ${r.status}`);
  const grande = azar(4_200_000);
  const t2 = '2026-12-10T11:00:00.000Z';
  r = await pedir(`/v1/registros/p_grande?actualizado=${t2}`, { metodo: 'PUT', cred: A, cuerpo: grande, tipo: 'application/octet-stream' });
  ok(r.status === 200, `PUT de 4,2 MB (en trozos): ${r.status}`);
  r = await pedir('/v1/registros/p_grande', { cred: A });
  ok(Buffer.compare(Buffer.from(await r.arrayBuffer()), Buffer.from(grande)) === 0, 'GET del grande: los mismos bytes');
  r = await pedir('/v1/registros/p_grande?actualizado=2026-12-10T12:00:00.000Z&borrado=1', { metodo: 'PUT', cred: A });
  ok(r.status === 200, `Borrar (marca de borrado): ${r.status}`);
  r = await pedir('/v1/registros/p_grande', { cred: A });
  ok(r.status === 404, `GET de un borrado: ${r.status}`);
  r = await pedir('/v1/cambios?desde=0', { cred: A });
  let c = await r.json();
  ok(c.registros.length === 2 && c.registros.find((x) => x.id === 'p_grande')?.borrado === true && c.ultimo === Math.max(...c.registros.map((x) => x.seq)), `Cambios desde 0: ${JSON.stringify(c.registros.map((x) => [x.id, x.seq, x.borrado]))}`);
  r = await pedir(`/v1/cambios?desde=${c.ultimo}`, { cred: A });
  c = await r.json();
  ok(c.registros.length === 0, 'Cambios desde el último: ninguno');
  r = await pedir('/v1/registros/..%2Fotra?actualizado=' + t1, { metodo: 'PUT', cred: A, cuerpo: azar(5) });
  ok(r.status === 400, `Identificador no válido: ${r.status}`);
  r = await pedir('/v1/registros/p_x?actualizado=ayer', { metodo: 'PUT', cred: A, cuerpo: azar(5) });
  ok(r.status === 400, `Fecha no válida: ${r.status}`);

  // Vínculos
  const idV = aB64(azar(32));
  r = await pedirJSON('/v1/vinculos', { id: idV, datos: aB64(azar(60)) }, { cred: A });
  ok(r.status === 200, `Crear vínculo: ${r.status}`);
  r = await pedirJSON('/v1/vinculos', { id: aB64(azar(32)), datos: aB64(azar(60)) });
  ok(r.status === 401, `Crear vínculo sin credenciales: ${r.status}`);
  r = await pedirJSON('/v1/vinculos/recoger', { id: idV });
  ok(r.status === 200 && typeof (await r.json()).datos === 'string', `Recoger vínculo: ${r.status}`);
  r = await pedirJSON('/v1/vinculos/recoger', { id: idV });
  ok(r.status === 404, `Recogerlo otra vez (un solo uso): ${r.status}`);

  // La copia para la llave maestra
  const M = await derivarMaestra(MAESTRA_PRUEBA);
  const sobre = await C.sobreDeRescate(A.llave, M.publica);
  const ponerCopia = (s, o = {}) => pedir('/v1/rescate', { metodo: 'PUT', cuerpo: JSON.stringify({ sobre: s }), tipo: 'application/json', ...o });
  r = await ponerCopia(sobre);
  ok(r.status === 401, `Dejar la copia sin credenciales: ${r.status}`);
  r = await ponerCopia({ ...sobre, epk: 'corto' }, { cred: A });
  ok(r.status === 400, `Dejar una copia mal hecha: ${r.status}`);
  r = await ponerCopia(sobre, { cred: A });
  ok(r.status === 200, `Dejar la copia: ${r.status}`);
  r = await ponerCopia(await C.sobreDeRescate(A.llave, M.publica), { cred: A });
  ok(r.status === 200, `Dejarla otra vez (sustituye a la anterior): ${r.status}`);
  r = await pedir('/v1/rescate/recoger', { metodo: 'POST' });
  if ((await r.clone().json().catch(() => ({}))).error === 'rescate-sin-configurar') console.log('Falta RESCATE_VERIFICADOR en .dev.vars (cópialo de .dev.vars.ejemplo) y reinicia el servidor.');
  ok(r.status === 401, `Recoger las copias sin la llave maestra: ${r.status}`);
  r = await pedir('/v1/rescate/recoger', { metodo: 'POST', auth: `Bearer ${aB64(azar(32))}` });
  ok(r.status === 401, `Recogerlas con otro código: ${r.status}`);
  r = await pedir('/v1/rescate/recoger', { metodo: 'POST', auth: `Bearer ${M.token}`, origen: 'https://otra-web.example' });
  ok(r.status === 403, `Recogerlas desde otra web: ${r.status}`);
  let copias = await recuperar(MAESTRA_PRUEBA, { servidor: BASE });
  ok(copias.length === 1 && copias[0].cuenta === A.cuenta && copias[0].llave && iguales(copias[0].llave, A.llave),
    `La llave maestra recupera la llave de emergencia de la cuenta (${copias.length} copia)`);
  try { await recuperar(azar(16), { servidor: BASE }); ok(false, 'Otra llave maestra no recoge nada'); } catch (e) {
    ok(/no reconoce/.test(e.message), 'Otra llave maestra no recoge nada');
  }

  // Precios de la web: cualquiera los lee (la web, desde el navegador de quien la visita); solo la cuenta los cambia
  const WEB = 'https://aquareformaw.com';
  r = await pedir('/v1/web/precios', { origen: WEB });
  let j = await r.json();
  ok(r.status === 200 && j.precios === null && r.headers.get('access-control-allow-origin') === '*' && /public, max-age=60/.test(r.headers.get('cache-control') || ''),
    `La web lee sus precios antes de que se cambien: ${r.status}, sin precios, abiertos y un minuto en caché`);
  r = await pedir('/v1/web/precios', { metodo: 'HEAD', origen: null });
  ok(r.status === 200, `HEAD de los precios: ${r.status}`);
  const ponerPrecios = (p, o = {}) => pedir('/v1/web/precios', { metodo: 'PUT', cuerpo: JSON.stringify({ precios: p }), tipo: 'application/json', ...o });
  const nuevos = structuredClone(DE_PARTIDA);
  nuevos.piscina.porM2Lamina = [800, 1300];
  nuevos.fugas.desde = 300;
  r = await ponerPrecios(nuevos);
  ok(r.status === 401, `Cambiarlos sin credenciales: ${r.status}`);
  r = await ponerPrecios(nuevos, { cred: A, origen: WEB });
  ok(r.status === 403, `Cambiarlos desde otra web, aunque sea la de Aquareforma: ${r.status}`);
  r = await ponerPrecios({ ...nuevos, bano: { base: [3500, 2500], porM2: [450, 1100] } }, { cred: A });
  ok(r.status === 400 && (await r.json()).campo === 'bano.base', `Con un «desde» mayor que el «hasta»: ${r.status}`);
  r = await ponerPrecios({ ...nuevos, calidad: { basica: 9, alta: 1.35 } }, { cred: A });
  ok(r.status === 400, `Con un multiplicador fuera de lo admitido: ${r.status}`);
  r = await ponerPrecios({ ...nuevos, fugas: { desde: '300' } }, { cred: A });
  ok(r.status === 400, `Con un texto en vez de una cifra: ${r.status}`);
  const sinUna = structuredClone(nuevos);
  delete sinUna.piscina.extras.led;
  r = await ponerPrecios(sinUna, { cred: A });
  ok(r.status === 400, `Con una cifra de menos: ${r.status}`);
  r = await pedir('/v1/web/precios', { metodo: 'PUT', cuerpo: '{"precios":', tipo: 'application/json', cred: A });
  ok(r.status === 400, `Con un JSON roto: ${r.status}`);
  r = await ponerPrecios({ ...nuevos, cuela: '<script>', fugas: { desde: 300, nombre: '<b>otro</b>' } }, { cred: A });
  j = await r.json();
  ok(r.status === 200 && j.precios.fugas.desde === 300 && !('cuela' in j.precios) && !('nombre' in j.precios.fugas) && j.precios.piscina.porM2Lamina[1] === 1300,
    `Cambiarlos con la cuenta: ${r.status}, y solo se guardan las cifras conocidas`);
  await new Promise((fin) => setTimeout(fin, 300));   // la caché se vacía justo después de responder
  r = await pedir('/v1/web/precios', { origen: WEB });
  j = await r.json();
  ok(r.status === 200 && j.precios?.piscina.porM2Lamina[0] === 800 && !Number.isNaN(Date.parse(j.actualizado)),
    `La web los lee ya cambiados, sin esperar a la caché: ${r.status}`);

  // Borrar la cuenta
  r = await pedir('/v1/cuenta', { metodo: 'DELETE', cred: A });
  ok(r.status === 200, `Borrar la cuenta: ${r.status}`);
  r = await pedir('/v1/estado', { cred: A });
  ok(r.status === 401, `Después de borrarla, sin acceso: ${r.status}`);
  copias = await recuperar(MAESTRA_PRUEBA, { servidor: BASE });
  ok(copias.length === 0, 'Con la cuenta se borra también su copia para la llave maestra');
  r = await pedir('/v1/web/precios?fresco=1');
  ok((await r.json()).precios?.fugas.desde === 300, 'Los precios de la web siguen: son de la web, no de la cuenta');

  // Volver a activarla: con la misma llave y sin el código, pero solo si se pide
  r = await pedirJSON('/v1/alta', { cuenta: A.cuenta, verificador: A.verificador, codigo: '' });
  ok(r.status === 409 && (await r.json()).error === 'copia-borrada', `Un aparato que se conecta no la reactiva por su cuenta: ${r.status}`);
  r = await pedirJSON('/v1/alta', { cuenta: A.cuenta, verificador: B.verificador, codigo: '', reactivar: true });
  ok(r.status === 409 && (await r.json()).error === 'cuenta-ocupada', `Reactivarla con otra llave: ${r.status}`);
  r = await pedirJSON('/v1/alta', { cuenta: A.cuenta, verificador: A.verificador, codigo: '', reactivar: true });
  ok(r.status === 200 && (await r.json()).reactivada, `Reactivarla con su llave, sin el código: ${r.status}`);
  r = await pedir('/v1/estado', { cred: A });
  j = await r.json();
  ok(r.status === 200 && j.registros === 0 && j.bytes === 0, `Reactivada, con acceso y sin los datos de antes: ${r.status}, ${j.registros} registros`);
  r = await pedir('/v1/cambios?desde=0', { cred: A });
  ok(r.status === 200 && (await r.json()).registros.length === 0, 'No vuelve ningún registro borrado');
  r = await pedir(`/v1/registros/p_prueba1?actualizado=${encodeURIComponent(new Date().toISOString())}`, { metodo: 'PUT', cred: A, cuerpo: azar(64), tipo: 'application/octet-stream' });
  j = await r.json();
  ok(r.status === 200 && j.seq > 1, `Se puede subir otra vez, y la secuencia sigue donde iba (${j.seq}): ${r.status}`);

  // Borrada, no ocupa sitio: otra cuenta puede darse de alta (con el código), y entonces la borrada ya no cabe
  r = await pedir('/v1/cuenta', { metodo: 'DELETE', cred: A });
  ok(r.status === 200, `Borrarla otra vez: ${r.status}`);
  r = await pedirJSON('/v1/alta', { cuenta: B.cuenta, verificador: B.verificador, codigo: 'PRUEBA-LOCAL' });
  ok(r.status === 200 && (await r.json()).ok, `Otra cuenta, con la borrada sin ocupar sitio: ${r.status}`);
  r = await pedirJSON('/v1/alta', { cuenta: A.cuenta, verificador: A.verificador, codigo: '', reactivar: true });
  ok(r.status === 409 && (await r.json()).error === 'sin-sitio', `Reactivar la borrada con el sitio ocupado: ${r.status}`);

  if (LIMITES) {
    let ultimo = 0;
    const X = await credenciales();   // una cuenta que no existe
    for (let i = 0; i < 22; i++) ultimo = (await pedir('/v1/estado', { cred: X })).status;
    ok(ultimo === 429, `Freno tras 20 accesos fallidos: ${ultimo}`);
    for (let i = 0; i < 10; i++) ultimo = (await pedir('/v1/rescate/recoger', { metodo: 'POST', auth: `Bearer ${aB64(azar(32))}` })).status;
    ok(ultimo === 429, `Freno tras 10 intentos fallidos de recoger las copias: ${ultimo}`);
  }

  console.log(fallos.length ? `\n${fallos.length} de ${n} MAL` : `\nTodo bien (${n} comprobaciones)`);
  process.exit(fallos.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
