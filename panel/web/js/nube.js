// Copia en la nube: sube y baja los presupuestos ya cifrados (el servidor no puede leerlos) para tenerlos en el
// móvil y en el ordenador. Gana el cambio más reciente. Sin cobertura, todo sigue funcionando en el aparato y
// se sube al volver la conexión. Si config.js no tiene servidor, la nube está desactivada y no se nota.
// Si config.js tiene la parte pública de la llave maestra (RESCATE), deja también en la nube una copia de la llave
// cerrada con ella, para poder devolverle el acceso a Diego si un día lo olvida todo.
import * as D from './datos.js';
import * as B from './boveda.js';
import * as C from './cripto.js';
import { NUBE, RESCATE } from './config.js';

const CLAVE = 'estado';
// rescate: con qué llave maestra (su parte pública) se dejó la copia de la llave en la nube; '' si aún no se ha dejado.
// perdida: la nube se borró desde otro aparato; borrada: se borró desde este. En los dos casos se puede volver a activar
// con la misma llave, sin el código de activación.
const VACIO = { activada: false, cursor: 0, pendientes: [], ultima: '', perdida: false, borrada: false, rescate: '' };
let estado = { ...VACIO };
let enCurso = null;
let temporizador = 0;
let reloj = 0;
let situacion = { tipo: NUBE ? 'sin-activar' : 'desactivada' };
const oyentes = new Set();

export const configurada = () => !!NUBE;
export const activada = () => !!NUBE && estado.activada;
/** Hay llave maestra: con la copia en la nube activada, se puede devolver el acceso aunque se olvide todo. */
export const conRescate = () => !!NUBE && !!RESCATE;
/** La nube dejó de reconocer este panel (se borró la copia desde otro aparato): hay que volver a activarla. */
export const copiaPerdida = () => !!estado.perdida;
/** La copia de la nube se borró desde este aparato. */
export const copiaBorrada = () => !!estado.borrada;
/** Cuántos registros de este aparato faltan por subir a la nube. */
export const pendientes = () => estado.pendientes.length;
export const situacionActual = () => situacion;
export function alCambiar(fn) { oyentes.add(fn); return () => oyentes.delete(fn); }
function emitir(s) {
  situacion = { ...s, pendientes: estado.pendientes.length, ultima: estado.ultima };
  for (const fn of oyentes) { try { fn(situacion); } catch (e) { console.error(e); } }
}

const MENSAJES = {
  'codigo-no-valido': 'El código de activación no es correcto.',
  'sin-sitio': 'La copia en la nube ya la usa otro panel.',
  'cuenta-ocupada': 'La copia en la nube ya la usa otro panel.',
  'alta-sin-configurar': 'Falta terminar de preparar el servidor (el código de activación).',
  'demasiados-intentos': 'Demasiados intentos seguidos. Prueba dentro de 10 minutos.',
  'sin-acceso': 'La copia en la nube no reconoce este panel.',
  'origen-no-permitido': 'El servidor no acepta esta dirección de la web.',
  'codigo-caducado-o-usado': 'Ese código ya se usó o ha caducado (dura 10 minutos). Pide uno nuevo en tu otro aparato.',
  'demasiado-grande': 'Este presupuesto es demasiado grande para la nube (quita alguna foto).',
  'precios-no-validos': 'Algún precio no es válido.',
  'copia-borrada': 'La copia en la nube está borrada. Para volver a tenerla, pulsa «Volver a activarla» en «Tus aparatos y la nube».'
};
async function errorDe(r) {
  let codigo = 'http-' + r.status;
  try { codigo = (await r.json()).error || codigo; } catch (e) { /* sin cuerpo */ }
  return Object.assign(new Error(MENSAJES[codigo] || `El servidor ha respondido con un error (${r.status}).`), { codigo });
}

async function leerEstado() {
  return { ...VACIO, ...((await D.transaccion('nube', 'readonly', (s, p) => p(s.nube.get(CLAVE)))) || {}) };
}
async function guardarEstado() {
  await D.transaccion('nube', 'readwrite', (s) => { s.nube.put(estado, CLAVE); });
}

async function pedir(ruta, { sinCredenciales = false, tiempo = 20000, headers = {}, ...resto } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), tiempo);
  try {
    const cred = sinCredenciales ? null : B.credencialesNube();
    return await fetch(NUBE.replace(/\/+$/, '') + ruta, {
      ...resto,
      headers: { ...headers, ...(cred ? { Authorization: `Bearer ${cred.cuenta}.${cred.acceso}` } : {}) },
      signal: ctrl.signal,
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer'
    });
  } catch (e) {
    throw Object.assign(new Error('Sin conexión con la nube.'), { codigo: 'sin-conexion' });
  } finally { clearTimeout(t); }
}
const pedirJSON = (ruta, cuerpo, o = {}) => pedir(ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), ...o });
/** Lee y descarta una respuesta que no hace falta: así la petición termina del todo (si no, sigue abierta hasta salir de la página). */
const soltar = (r) => r.arrayBuffer().catch(() => {});

/* ───────────── Al abrir y al cerrar el panel ───────────── */
function marcarPendiente(id) {
  if (!estado.pendientes.includes(id)) estado.pendientes.push(id);
  guardarEstado().catch(() => {});
  if (activada()) { emitir({ tipo: 'pendiente' }); sincronizarPronto(2500); }
}

function arrancarReloj() {
  if (!reloj) reloj = setInterval(() => { if (document.visibilityState === 'visible') sincronizarPronto(0); }, 60000);
}

export async function alAbrir() {
  D.trasGuardar(marcarPendiente);
  estado = await leerEstado();
  if (!configurada()) { emitir({ tipo: 'desactivada' }); return; }
  if (!estado.activada) { emitir({ tipo: 'sin-activar' }); return; }
  arrancarReloj();
  emitir({ tipo: estado.pendientes.length ? 'pendiente' : 'al-dia' });
  sincronizarPronto(0);
}

export function alCerrar() {
  clearInterval(reloj); reloj = 0;
  clearTimeout(temporizador);
  D.trasGuardar(null);
}

window.addEventListener('online', () => sincronizarPronto(300));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizarPronto(300); });

export function sincronizarPronto(ms = 0) {
  if (!activada()) return;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => { sincronizar().catch(() => {}); }, ms);
}

/* ───────────── Sincronizar ───────────── */
export async function sincronizar() {
  if (!activada() || !B.abierta()) return;
  if (enCurso) return enCurso;
  // La tarea se guarda antes de esperarla: sin conexión termina sin ningún await, y si se limpiase dentro de ella
  // quedaría guardada ya resuelta y nunca se volvería a sincronizar.
  const tarea = sincronizarAhora();
  enCurso = tarea;
  try { await tarea; } finally { if (enCurso === tarea) enCurso = null; }
}

async function sincronizarAhora() {
  emitir({ tipo: 'sincronizando' });
  try {
    if (navigator.onLine === false) throw Object.assign(new Error('Sin conexión.'), { codigo: 'sin-conexion' });
    await bajar();
    await subir();
    await subirRescate();
    estado.ultima = new Date().toISOString();
    await guardarEstado();
    emitir({ tipo: estado.pendientes.length ? 'pendiente' : 'al-dia' });
  } catch (e) {
    if (!B.abierta()) return;
    if (e.codigo === 'sin-acceso') {
      // La cuenta ya no está en la nube (se borró desde otro aparato): se deja de insistir y se ofrece activarla otra vez.
      estado = { ...VACIO, perdida: true };
      await guardarEstado();
      clearInterval(reloj); reloj = 0;
      emitir({ tipo: 'sin-activar' });
      return;
    }
    emitir({ tipo: e.codigo === 'sin-conexion' ? 'sin-conexion' : 'error', mensaje: e.message, codigo: e.codigo });
  }
}

function quitarPendiente(id) { estado.pendientes = estado.pendientes.filter((x) => x !== id); }

/** Baja un registro de la nube. Devuelve 'borrado' si allí ya no está (se ha borrado). */
async function bajarUno(id, actualizado) {
  const r = await pedir(`/v1/registros/${encodeURIComponent(id)}`, { tiempo: 120000 });
  if (r.status === 404) return 'borrado';
  if (!r.ok) throw await errorDe(r);
  const bytes = new Uint8Array(await r.arrayBuffer());
  try {
    await D.aplicarDeLaNube({ id, actualizado: actualizado || r.headers.get('X-Actualizado') || '', borrado: false, bytes });
  } catch (e) { console.warn('No se ha podido descifrar un registro de la nube:', id); }
}

async function bajar() {
  for (let vueltas = 0; vueltas < 100; vueltas++) {
    if (!B.abierta()) return;
    const r = await pedir(`/v1/cambios?desde=${estado.cursor || 0}`);
    if (!r.ok) throw await errorDe(r);
    const c = await r.json();
    for (const reg of c.registros) {
      const local = await D.fechaLocal(reg.id);
      if (local && local.actualizado >= reg.actualizado) {
        // Lo de aquí es igual o más nuevo: si es más nuevo, se sube.
        if (local.actualizado > reg.actualizado && !estado.pendientes.includes(reg.id)) estado.pendientes.push(reg.id);
        continue;
      }
      if (reg.borrado) await D.aplicarDeLaNube({ id: reg.id, actualizado: reg.actualizado, borrado: true });
      else await bajarUno(reg.id, reg.actualizado);
      quitarPendiente(reg.id);
    }
    estado.cursor = c.ultimo;
    await guardarEstado();
    if (!c.mas) return;
  }
}

async function subir() {
  for (const id of [...estado.pendientes]) {
    if (!B.abierta()) return;
    const reg = await D.registroParaSubir(id);
    if (!reg) { quitarPendiente(id); continue; }
    const q = `?actualizado=${encodeURIComponent(reg.actualizado)}${reg.borrado ? '&borrado=1' : ''}`;
    const r = await pedir(`/v1/registros/${encodeURIComponent(id)}${q}`, {
      method: 'PUT', body: reg.bytes || null, headers: { 'Content-Type': 'application/octet-stream' }, tiempo: 180000
    });
    if (r.status === 409) {
      // En la nube hay un cambio más reciente (de otro aparato): ese gana y se baja. Si es un borrado, se borra aquí
      // también, para que este aparato no se quede con uno que ya no está en ningún otro sitio.
      const j = await r.json().catch(() => ({}));
      const bajado = await bajarUno(id, j.actualizado);
      if (bajado === 'borrado' && j.actualizado) await D.aplicarDeLaNube({ id, actualizado: j.actualizado, borrado: true });
      quitarPendiente(id);
    } else if (!r.ok) {
      throw await errorDe(r);
    } else {
      await soltar(r);
      const ahora = await D.fechaLocal(id);
      if (!ahora || ahora.actualizado === reg.actualizado) quitarPendiente(id);
    }
    await guardarEstado();
  }
}

/**
 * La copia de la llave para la llave maestra: se deja una vez (y otra si cambia la llave maestra de config.js).
 * Si el servidor no la acepta, se vuelve a probar en la próxima sincronización sin dar la nube por estropeada.
 */
async function subirRescate() {
  if (!RESCATE || estado.rescate === RESCATE || !B.abierta()) return;
  try {
    const sobre = await B.sobreParaRescate(RESCATE);
    const r = await pedir('/v1/rescate', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sobre }) });
    if (!r.ok) throw await errorDe(r);
    await soltar(r);
    estado.rescate = RESCATE;
    await guardarEstado();
  } catch (e) {
    if (e.codigo === 'sin-conexion' || e.codigo === 'sin-acceso') throw e;
    console.warn('No se ha podido dejar en la nube la copia para la llave maestra:', e.message);
  }
}

/* ───────────── Activar, conectar aparatos y borrar ───────────── */
/**
 * Da de alta la cuenta (con el código de activación) o la reconoce si ya existía (otro aparato del mismo panel).
 * Con `reactivar`, vuelve a activar una copia que se borró (con la misma llave no hace falta el código).
 */
export async function activar(codigo = '', { esperar = true, reactivar = false } = {}) {
  if (!configurada()) throw new Error('La copia en la nube no está preparada en esta web.');
  const c = B.credencialesNube();
  const r = await pedirJSON('/v1/alta', { cuenta: c.cuenta, verificador: c.verificador, codigo, ...(reactivar ? { reactivar: true } : {}) }, { sinCredenciales: true });
  if (!r.ok) throw await errorDe(r);
  await soltar(r);
  estado.activada = true;
  estado.perdida = false;
  estado.borrada = false;
  estado.cursor = 0;
  estado.rescate = '';   // la cuenta puede ser nueva: la copia para la llave maestra se vuelve a dejar
  estado.pendientes = await D.todosLosIds();   // la primera vez se sube todo lo de este aparato
  await guardarEstado();
  arrancarReloj();
  if (esperar) await sincronizar(); else sincronizarPronto(0);
  return situacion;
}

/**
 * En un aparato recién conectado: si la cuenta ya existe, se activa sola (sin código). Si la copia se había borrado,
 * no se vuelve a activar por su cuenta: queda a un botón («Volver a activarla»).
 */
export async function activarSiYaExiste() {
  if (!configurada()) return false;
  try { await activar('', { esperar: false }); return true; } catch (e) {
    if (e.codigo === 'copia-borrada') { estado.perdida = true; await guardarEstado().catch(() => {}); }
    emitir({ tipo: 'sin-activar' });
    return false;
  }
}

/** Código de un solo uso (10 minutos) para conectar otro aparato. */
export async function crearVinculo() {
  if (!activada()) throw new Error('Primero activa la copia en la nube.');
  const v = C.nuevoCodigoVinculo();
  const sobre = await B.sobreParaVincular(v.bytes);
  const r = await pedirJSON('/v1/vinculos', sobre);
  if (!r.ok) throw await errorDe(r);
  const j = await r.json();
  return { codigo: v.texto, caduca: j.caduca };
}

/** En el aparato nuevo: con el código, trae la llave del panel. */
export async function recogerVinculo(texto) {
  if (!configurada()) throw new Error('La copia en la nube no está preparada en esta web.');
  const bytes = C.bytesDeCodigoVinculo(texto);
  const r = await pedirJSON('/v1/vinculos/recoger', { id: await C.idDeVinculo(bytes) }, { sinCredenciales: true });
  if (!r.ok) throw await errorDe(r);
  const { datos } = await r.json();
  try { return await C.llaveDeVinculo(bytes, datos); } catch (e) { throw new Error('El código no coincide. Pide uno nuevo en tu otro aparato.'); }
}

/** Borra la copia de la nube (los aparatos conservan la suya). */
export async function borrarNube() {
  const r = await pedir('/v1/cuenta', { method: 'DELETE' });
  if (!r.ok && r.status !== 401) throw await errorDe(r);
  await soltar(r);
  estado = { ...VACIO, borrada: true };
  await guardarEstado();
  alCerrar();
  D.trasGuardar(marcarPendiente);
  emitir({ tipo: 'sin-activar' });
}

/* ───────────── Precios de la web ───────────── */
/** Los precios que enseña ahora la web: { precios, actualizado } (precios null si nunca se han cambiado). */
export async function leerPreciosWeb() {
  if (!configurada()) throw new Error('La copia en la nube no está preparada en esta web.');
  const r = await pedir('/v1/web/precios?fresco=1', { sinCredenciales: true });
  if (!r.ok) throw await errorDe(r);
  return r.json();
}

/** Publica los precios de la web (los comprueba también el servidor). Hace falta la nube activada: es la cuenta. */
export async function guardarPreciosWeb(precios) {
  if (!activada()) throw new Error('Primero activa la copia en la nube.');
  const r = await pedir('/v1/web/precios', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ precios }) });
  if (!r.ok) throw await errorDe(r);
  return r.json();
}

/** Datos de la nube para Ajustes: cuántos presupuestos y cuánto ocupan. */
export async function resumenNube() {
  const r = await pedir('/v1/estado');
  if (!r.ok) throw await errorDe(r);
  return r.json();
}
