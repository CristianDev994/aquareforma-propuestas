// Almacén del panel: los presupuestos y los ajustes de la empresa se guardan cifrados (AES-GCM de 256 bits) en
// este navegador (IndexedDB). Solo se pueden leer con el panel abierto (PIN, huella o llave de emergencia).
// Cada presupuesto se guarda dos veces: entero y en un resumen pequeño (cliente, estado, importe, fechas),
// para que la lista y el inicio no tengan que descifrar las fotos de todos.
// Si la copia en la nube está activada (nube.js), estos mismos bytes cifrados son los que se suben.
import { hoyISO, resumen as recortar } from './formato.js';
import { totales } from './calculos.js';
import { cifrarJSON, descifrarJSON, cifrarBytes, descifrarBytes, derivar, aB64, deB64 } from './cripto.js';

const DB_NOMBRE = 'aquareforma-panel';
const DB_VERSION = 1;
const DB_ANTIGUA = 'aquareforma-presupuestos';   // la versión sin cifrar (se pasa al crear el panel)
const LS_ANTIGUO = 'aqf-presupuestos:';
export const ID_AJUSTES = 'ajustes';

// Valores de partida de los ajustes. Los datos de contacto son los públicos de la web (docs/contexto.md);
// el titular, el NIF o NIE y la dirección los rellena Diego en Ajustes (no van en el repositorio).
export const AJUSTES_INICIALES = {
  empresa: 'Aquareforma',
  lema: 'Reformas y piscinas',
  titular: '',
  documento: '',
  direccion: '',
  telefono: '+34 698 930 488',
  email: 'dwvg2025@hotmail.com',
  web: '',
  logo: null,          // data URL en PNG; null = logo provisional de la web
  firma: null,         // data URL en PNG
  tituloDoc: 'Presupuesto',
  prefijo: '',
  contador: {},        // { '2026': 3 } → último número usado cada año
  validez: 30,
  iva: 'sumar21',
  garantia: 'Garantía de 2 años por escrito en los trabajos realizados.',
  condiciones: 'Cualquier trabajo que no figure en este presupuesto se presupuestará aparte.\nLas fechas son estimadas. Si hay un retraso, te avisamos antes de que tengas que preguntar.',
  pie: '',
  actualizado: ''
};

/* ───────────── IndexedDB ───────────── */
let dbPromesa = null;

export function abrirBD() {
  if (!dbPromesa) {
    dbPromesa = new Promise((ok, mal) => {
      if (!('indexedDB' in globalThis)) { mal(new Error('Este navegador no deja guardar datos.')); return; }
      let r;
      try { r = indexedDB.open(DB_NOMBRE, DB_VERSION); } catch (e) { mal(e); return; }
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('boveda')) db.createObjectStore('boveda');
        if (!db.objectStoreNames.contains('registros')) db.createObjectStore('registros', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('resumenes')) db.createObjectStore('resumenes', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('nube')) db.createObjectStore('nube');
      };
      r.onsuccess = () => {
        const db = r.result;
        db.onversionchange = () => { db.close(); dbPromesa = null; };
        ok(db);
      };
      r.onerror = () => mal(r.error);
      r.onblocked = () => mal(new Error('Cierra las otras pestañas del panel y vuelve a abrirlo.'));
    }).catch((e) => { dbPromesa = null; throw e; });
  }
  return dbPromesa;
}

const peticion = (r) => new Promise((ok, mal) => { r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });

export async function transaccion(nombres, modo, fn) {
  const db = await abrirBD();
  const t = db.transaction(nombres, modo);
  const almacenes = Object.fromEntries([].concat(nombres).map((n) => [n, t.objectStore(n)]));
  const res = await fn(almacenes, peticion);
  await new Promise((ok, mal) => { t.oncomplete = ok; t.onerror = () => mal(t.error); t.onabort = () => mal(t.error || new Error('Guardado cancelado')); });
  return res;
}

/** Pide al navegador que no borre los datos por falta de espacio o por no usar la web (Safari). */
export async function pedirPersistencia() {
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch (e) { /* sin más */ }
}

/* ───────────── Estado en memoria (solo con el panel abierto) ───────────── */
let clave = null;                 // llave de los datos (CryptoKey, no exportable)
let resumenes = new Map();        // id → resumen descifrado
let ajustesCache = null;
const oyentes = new Set();
let alGuardarRegistro = null;     // lo pone nube.js para subir los cambios

export const abierto = () => !!clave;
export function alCambiar(fn) { oyentes.add(fn); return () => oyentes.delete(fn); }
function avisar(que) { for (const fn of oyentes) { try { fn(que); } catch (e) { console.error(e); } } }
export function trasGuardar(fn) { alGuardarRegistro = fn; }

const aadCuerpo = (id) => `${id === ID_AJUSTES ? 'a' : 'p'}:${id}:cuerpo`;
const aadResumen = (id) => `p:${id}:resumen`;

function sinAbrir() { if (!clave) throw new Error('El panel está cerrado.'); }

/** Al abrir el panel: descifra los resúmenes y los ajustes. Si algo no se puede descifrar, se salta y se dice. */
export async function abrirAlmacen(claveDatos) {
  clave = claveDatos;
  resumenes = new Map();
  const { regs, ajustes } = await transaccion(['resumenes', 'registros'], 'readonly', async (s, p) => ({
    regs: await p(s.resumenes.getAll()),
    ajustes: await p(s.registros.get(ID_AJUSTES))
  }));
  let rotos = 0;
  for (const r of regs) {
    if (r.borrado || !r.caja) continue;
    try { resumenes.set(r.id, await descifrarJSON(clave, r.caja, aadResumen(r.id))); } catch (e) { rotos++; }
  }
  ajustesCache = null;
  if (ajustes?.cuerpo) {
    try { ajustesCache = await descifrarJSON(clave, ajustes.cuerpo, aadCuerpo(ID_AJUSTES)); } catch (e) { rotos++; }
  }
  return { rotos };
}

export function cerrarAlmacen() {
  clave = null;
  resumenes = new Map();
  ajustesCache = null;
}

/* ───────────── Resúmenes ───────────── */
export function resumir(p) {
  const t = totales(p);
  return {
    id: p.id,
    numero: p.numero || '',
    titulo: p.titulo || '',
    estado: p.estado || 'borrador',
    fecha: p.fecha || '',
    validez: Number(p.validez) || 0,
    creado: p.creado || '',
    actualizado: p.actualizado || '',
    enviado: p.enviado || '',
    respuesta: p.respuesta || '',
    cliente: {
      nombre: p.cliente?.nombre || '',
      telefono: p.cliente?.telefono || '',
      email: p.cliente?.email || '',
      poblacion: p.cliente?.poblacion || '',
      direccion: p.cliente?.direccion || ''
    },
    obra: {
      resumen: recortar(p.obra?.descripcion || '', 90),
      comienzo: p.obra?.comienzo || '',
      plazo: p.obra?.plazo || '',
      entrega: p.obra?.entrega || ''
    },
    total: Math.round((t.total || 0) * 100) / 100,
    base: Math.round((t.base || 0) * 100) / 100,
    modo: t.modo,
    plantilla: p.plantilla || ''
  };
}

/* ───────────── Presupuestos ───────────── */
export function listar() {
  sinAbrir();
  return [...resumenes.values()].sort((a, b) => String(b.actualizado || '').localeCompare(String(a.actualizado || '')));
}

export async function leer(id) {
  sinAbrir();
  const r = await transaccion('registros', 'readonly', (s, p) => p(s.registros.get(id)));
  if (!r || r.borrado || !r.cuerpo) return null;
  return descifrarJSON(clave, r.cuerpo, aadCuerpo(id));
}

export async function guardar(p, { tocar = true, avisarCambio = false } = {}) {
  sinAbrir();
  if (tocar) p.actualizado = new Date().toISOString();
  const res = resumir(p);
  const cuerpo = await cifrarJSON(clave, p, aadCuerpo(p.id));
  const caja = await cifrarJSON(clave, res, aadResumen(p.id));
  await transaccion(['registros', 'resumenes'], 'readwrite', (s) => {
    s.registros.put({ id: p.id, tipo: 'p', actualizado: p.actualizado, borrado: false, cuerpo });
    s.resumenes.put({ id: p.id, actualizado: p.actualizado, borrado: false, caja });
  });
  resumenes.set(p.id, res);
  alGuardarRegistro?.(p.id);
  if (avisarCambio) avisar({ tipo: 'presupuesto', id: p.id });
}

export async function borrar(id) {
  sinAbrir();
  const actualizado = new Date().toISOString();
  // Queda una marca de borrado (sin datos) para que el borrado llegue también a la nube y a los otros aparatos.
  await transaccion(['registros', 'resumenes'], 'readwrite', (s) => {
    s.registros.put({ id, tipo: 'p', actualizado, borrado: true, cuerpo: null });
    s.resumenes.delete(id);
  });
  resumenes.delete(id);
  alGuardarRegistro?.(id);
}

/* ───────────── Ajustes ───────────── */
export async function leerAjustes() {
  sinAbrir();
  const a = ajustesCache;
  return { ...AJUSTES_INICIALES, ...(a || {}), contador: { ...((a && a.contador) || {}) } };
}

export async function guardarAjustes(a, { tocar = true } = {}) {
  sinAbrir();
  const copia = JSON.parse(JSON.stringify(a));
  if (tocar) copia.actualizado = new Date().toISOString();
  a.actualizado = copia.actualizado;
  const cuerpo = await cifrarJSON(clave, copia, aadCuerpo(ID_AJUSTES));
  await transaccion('registros', 'readwrite', (s) => {
    s.registros.put({ id: ID_AJUSTES, tipo: 'a', actualizado: copia.actualizado || '', borrado: false, cuerpo });
  });
  ajustesCache = copia;
  alGuardarRegistro?.(ID_AJUSTES);
}

export function nuevoId(pref = 'p') {
  const r = globalThis.crypto?.randomUUID ? crypto.randomUUID().replace(/-/g, '').slice(0, 12) : Math.random().toString(36).slice(2, 14);
  return `${pref}_${Date.now().toString(36)}${r}`;
}

function calcularNumero(ajustes, fechaISO) {
  const anio = String(fechaISO).slice(0, 4);
  // Por si se recuperó una copia, llegó uno de otro aparato o se cambió un número a mano: nunca repite uno de ese año.
  let n = Number(ajustes.contador?.[anio] || 0);
  const usados = new Set(listar().map((p) => p.numero));
  let numero;
  do { n += 1; numero = `${ajustes.prefijo || ''}${anio}-${String(n).padStart(3, '0')}`; } while (usados.has(numero));
  return { anio, n, numero };
}

/** El número que le tocaría al siguiente, sin apartarlo (para enseñarlo en uno nuevo que aún no se ha guardado). */
export function numeroPrevisto(ajustes, fechaISO = hoyISO()) {
  return calcularNumero(ajustes, fechaISO).numero;
}

/** Número siguiente del año de la fecha («2026-004», con el prefijo de Ajustes delante). Lo apunta en los ajustes. */
export async function siguienteNumero(ajustes, fechaISO = hoyISO()) {
  const { anio, n, numero } = calcularNumero(ajustes, fechaISO);
  ajustes.contador = { ...(ajustes.contador || {}), [anio]: n };
  await guardarAjustes(ajustes);
  return numero;
}

/** Presupuesto vacío con los valores por defecto de los ajustes. */
export function presupuestoVacio(ajustes) {
  return {
    id: nuevoId(),
    numero: '',
    estado: 'borrador',
    historial: [],
    creado: new Date().toISOString(),
    actualizado: new Date().toISOString(),
    fecha: hoyISO(),
    validez: Number(ajustes.validez) || 30,
    titulo: '',
    plantilla: 'blanco',
    cliente: { nombre: '', documento: '', telefono: '', email: '', direccion: '', poblacion: '' },
    obra: { descripcion: '', comienzo: '', plazo: '', entrega: '' },
    modoPrecio: 'cerrado',
    precioCerrado: null,
    trabajos: [],
    materiales: [],
    opcionales: [],
    iva: ajustes.iva || 'sumar21',
    pagos: [],
    garantia: ajustes.garantia || '',
    condiciones: ajustes.condiciones || '',
    imagenes: [],
    notas: ''
  };
}

/** Cambia el estado y apunta cuándo (para el seguimiento del inicio). */
export function ponerEstado(p, estado) {
  if (!p || p.estado === estado) return false;
  const ahora = new Date().toISOString();
  p.estado = estado;
  p.historial = [...(Array.isArray(p.historial) ? p.historial : []), { estado, fecha: ahora }].slice(-20);
  if (estado === 'enviado') { p.enviado = ahora; p.respuesta = ''; }
  else if (estado === 'aceptado' || estado === 'rechazado') { p.respuesta = ahora; if (!p.enviado) p.enviado = ahora; }
  else if (estado === 'borrador') { p.enviado = ''; p.respuesta = ''; }
  return true;
}

/* ───────────── Copias de seguridad ───────────── */
/** Todo en un objeto (con logo, firma e imágenes). El panel lo cifra antes de guardarlo en un archivo. */
export async function exportarTodo() {
  sinAbrir();
  const presupuestos = [];
  for (const r of listar()) {
    const p = await leer(r.id);
    if (p) presupuestos.push(p);
  }
  return {
    formato: 'aquareforma-presupuestos',
    version: 1,
    exportado: new Date().toISOString(),
    ajustes: await leerAjustes(),
    presupuestos
  };
}

/** Recupera una copia: añade los que faltan y, si ya existe, se queda con el más reciente. */
export async function importarTodo(datos, { ajustesTambien = true } = {}) {
  sinAbrir();
  if (!datos || datos.formato !== 'aquareforma-presupuestos' || !Array.isArray(datos.presupuestos)) {
    throw new Error('Este archivo no es una copia de seguridad de los presupuestos de Aquareforma.');
  }
  let nuevos = 0, actualizados = 0;
  for (const p of datos.presupuestos) {
    if (!p || typeof p.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(p.id)) continue;
    const actual = resumenes.get(p.id);
    if (!actual) {
      // Si se borró después de esta versión (aquí o en otro aparato), recuperarlo es volver a ponerlo: con la fecha de
      // ahora, para que gane al borrado y vuelva también a la nube y a los otros aparatos.
      const local = await fechaLocal(p.id);
      const reponer = !!local?.borrado && local.actualizado >= String(p.actualizado || '');
      await guardar(p, { tocar: reponer });
      nuevos++;
    }
    else if (String(p.actualizado || '') > String(actual.actualizado || '')) { await guardar(p, { tocar: false }); actualizados++; }
  }
  let ajustes = false;
  if (ajustesTambien && datos.ajustes && typeof datos.ajustes === 'object') {
    const a = await leerAjustes();
    const contador = { ...a.contador };
    let contadorCambia = false;
    for (const [anio, n] of Object.entries(datos.ajustes.contador || {})) {
      const mayor = Math.max(Number(contador[anio] || 0), Number(n) || 0);
      if (mayor !== Number(contador[anio] || 0)) { contador[anio] = mayor; contadorCambia = true; }
    }
    // Los datos de la empresa de la copia solo entran si son más recientes, o si aquí aún no se han rellenado:
    // recuperar una copia antigua para rescatar un presupuesto no debe devolver el logo o la firma de antes.
    ajustes = String(datos.ajustes.actualizado || '') > String(a.actualizado || '') || ajustesSinTocar(a);
    if (ajustes) await guardarAjustes({ ...a, ...datos.ajustes, contador });
    else if (contadorCambia) await guardarAjustes({ ...a, contador });
  }
  avisar({ tipo: 'importacion' });
  return { nuevos, actualizados, ajustes };
}

const ajustesSinTocar = (a) => !a.titular && !a.documento && !a.direccion && !a.logo && !a.firma && !a.pie;

/* ───────────── Copia de seguridad en un archivo, cifrada ───────────── */
// El archivo es un JSON con todo dentro, cifrado (AES-GCM) con la misma llave que los datos: sin la llave de
// emergencia del panel (o el panel abierto) no se puede leer. Si el navegador sabe, va comprimido (gzip).
export const FORMATO_CIFRADO = 'aquareforma-presupuestos-cifrado';
const AAD_COPIA = 'copia-v1';
const codif = new TextEncoder();
const decodif = new TextDecoder();

async function pasarPor(bytes, flujo) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(flujo)).arrayBuffer());
}

export async function exportarCifrado(cuenta = '') {
  sinAbrir();
  const datos = await exportarTodo();
  let bytes = codif.encode(JSON.stringify(datos));
  const comprimido = typeof globalThis.CompressionStream === 'function';
  if (comprimido) bytes = await pasarPor(bytes, new CompressionStream('gzip'));
  const caja = await cifrarBytes(clave, bytes, AAD_COPIA);
  return {
    archivo: { formato: FORMATO_CIFRADO, version: 1, exportado: datos.exportado, cuenta, comprimido, datos: aB64(caja) },
    exportado: datos.exportado,
    n: datos.presupuestos.length
  };
}

/** Recupera una copia cifrada. Si es de otro panel, hace falta la llave de emergencia de ese panel (`llave`). */
export async function importarCifrado(archivo, { cuenta = '', llave = null } = {}) {
  sinAbrir();
  if (!archivo || archivo.formato !== FORMATO_CIFRADO || typeof archivo.datos !== 'string') {
    throw new Error('Este archivo no es una copia de seguridad de los presupuestos de Aquareforma.');
  }
  let k = clave;
  if (llave) k = (await derivar(llave)).datos;
  else if (archivo.cuenta && cuenta && archivo.cuenta !== cuenta) {
    throw Object.assign(new Error('Esta copia es de otro panel.'), { codigo: 'otra-llave' });
  }
  let bytes;
  try { bytes = await descifrarBytes(k, deB64(archivo.datos), AAD_COPIA); } catch (e) {
    throw Object.assign(new Error(llave ? 'Esa llave no abre esta copia.' : 'Esta copia no se puede abrir con este panel.'), { codigo: llave ? 'llave-mal' : 'otra-llave' });
  }
  if (archivo.comprimido) {
    if (typeof globalThis.DecompressionStream !== 'function') throw new Error('Este navegador no puede abrir esta copia: prueba con uno más nuevo.');
    bytes = await pasarPor(bytes, new DecompressionStream('gzip'));
  }
  return importarTodo(JSON.parse(decodif.decode(bytes)));
}

/* ───────────── Para la nube: los registros tal cual, cifrados ───────────── */
// Contenedor: [1][largo del resumen, 4 bytes][resumen cifrado][cuerpo cifrado]
export async function registroParaSubir(id) {
  const { reg, res } = await transaccion(['registros', 'resumenes'], 'readonly', async (s, p) => ({
    reg: await p(s.registros.get(id)),
    res: await p(s.resumenes.get(id))
  }));
  if (!reg) return null;
  if (reg.borrado) return { id, actualizado: reg.actualizado, borrado: true, bytes: null };
  const caja = res?.caja ? new Uint8Array(res.caja) : new Uint8Array(0);
  const cuerpo = new Uint8Array(reg.cuerpo);
  const out = new Uint8Array(5 + caja.length + cuerpo.length);
  out[0] = 1;
  new DataView(out.buffer).setUint32(1, caja.length);
  out.set(caja, 5);
  out.set(cuerpo, 5 + caja.length);
  return { id, actualizado: reg.actualizado, borrado: false, bytes: out };
}

export async function fechaLocal(id) {
  const reg = await transaccion('registros', 'readonly', (s, p) => p(s.registros.get(id)));
  return reg ? { actualizado: reg.actualizado || '', borrado: !!reg.borrado } : null;
}

/** Guarda un registro que llega de la nube si es más reciente que el de aquí. Devuelve true si lo aplica. */
export async function aplicarDeLaNube({ id, actualizado, borrado, bytes }) {
  sinAbrir();
  const local = await fechaLocal(id);
  if (local && local.actualizado >= actualizado) return false;
  if (borrado) {
    if (id === ID_AJUSTES) return false;
    await transaccion(['registros', 'resumenes'], 'readwrite', (s) => {
      s.registros.put({ id, tipo: 'p', actualizado, borrado: true, cuerpo: null });
      s.resumenes.delete(id);
    });
    resumenes.delete(id);
    avisar({ tipo: 'nube', id });
    return true;
  }
  if (!bytes || bytes[0] !== 1) throw new Error('Formato desconocido');
  const largo = new DataView(bytes.buffer, bytes.byteOffset).getUint32(1);
  const caja = bytes.slice(5, 5 + largo);
  const cuerpo = bytes.slice(5 + largo);
  if (id === ID_AJUSTES) {
    const a = await descifrarJSON(clave, cuerpo, aadCuerpo(id));   // comprueba que es nuestro antes de guardarlo
    await transaccion('registros', 'readwrite', (s) => { s.registros.put({ id, tipo: 'a', actualizado, borrado: false, cuerpo }); });
    ajustesCache = a;
  } else {
    const res = await descifrarJSON(clave, caja, aadResumen(id));
    await transaccion(['registros', 'resumenes'], 'readwrite', (s) => {
      s.registros.put({ id, tipo: 'p', actualizado, borrado: false, cuerpo });
      s.resumenes.put({ id, actualizado, borrado: false, caja });
    });
    resumenes.set(id, res);
  }
  avisar({ tipo: 'nube', id });
  return true;
}

export async function todosLosIds() {
  return transaccion('registros', 'readonly', (s, p) => p(s.registros.getAllKeys()));
}

/* ───────────── La versión anterior, sin cifrar ───────────── */
/** Lee los presupuestos y ajustes de la versión sin cifrar, si los hay (para pasarlos al panel nuevo). */
export async function leerVersionAntigua() {
  const out = { presupuestos: [], ajustes: null };
  try {
    if (indexedDB.databases) {
      const dbs = await indexedDB.databases();
      if (!dbs.some((d) => d.name === DB_ANTIGUA)) throw new Error('no hay');
    }
    const db = await new Promise((ok, mal) => {
      const r = indexedDB.open(DB_ANTIGUA);
      r.onupgradeneeded = () => { r.transaction.abort(); };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => mal(r.error);
    });
    if (db.objectStoreNames.contains('presupuestos')) {
      const t = db.transaction(['presupuestos', 'ajustes'], 'readonly');
      out.presupuestos = await peticion(t.objectStore('presupuestos').getAll());
      out.ajustes = await peticion(t.objectStore('ajustes').get('empresa'));
    }
    db.close();
  } catch (e) { /* no hay versión antigua */ }
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(LS_ANTIGUO + 'p:')) out.presupuestos.push(JSON.parse(localStorage.getItem(k)));
      if (k === LS_ANTIGUO + 'ajustes' && !out.ajustes) out.ajustes = JSON.parse(localStorage.getItem(k));
    }
  } catch (e) { /* sin más */ }
  out.presupuestos = out.presupuestos.filter((p) => p && typeof p.id === 'string');
  return out;
}

/** Borra la versión sin cifrar una vez pasada al panel. */
export async function borrarVersionAntigua() {
  try { await new Promise((ok) => { const r = indexedDB.deleteDatabase(DB_ANTIGUA); r.onsuccess = r.onerror = r.onblocked = () => ok(); }); } catch (e) { /* sin más */ }
  try {
    const claves = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k?.startsWith(LS_ANTIGUO)) claves.push(k); }
    claves.forEach((k) => localStorage.removeItem(k));
  } catch (e) { /* sin más */ }
}

/** Borra todo lo de este aparato (el panel, cifrado). La nube no se toca. */
export async function borrarTodoLocal() {
  cerrarAlmacen();
  const db = await dbPromesa?.catch(() => null);
  db?.close();
  dbPromesa = null;
  await new Promise((ok) => { const r = indexedDB.deleteDatabase(DB_NOMBRE); r.onsuccess = r.onerror = r.onblocked = () => ok(); });
}
