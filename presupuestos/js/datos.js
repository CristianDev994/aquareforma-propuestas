// Almacén de la herramienta: los presupuestos y los ajustes de la empresa se guardan SOLO en este
// navegador (IndexedDB; si no se puede, localStorage). Nada sale del dispositivo.
import { hoyISO } from './formato.js';

const DB_NOMBRE = 'aquareforma-presupuestos';
const DB_VERSION = 1;
const LS = 'aqf-presupuestos:';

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
  pie: ''
};

let dbPromesa = null;
let sinIDB = false;

function abrir() {
  if (sinIDB) return Promise.reject(new Error('sin IndexedDB'));
  if (!dbPromesa) {
    dbPromesa = new Promise((ok, mal) => {
      if (!('indexedDB' in globalThis)) { mal(new Error('sin IndexedDB')); return; }
      let r;
      try { r = indexedDB.open(DB_NOMBRE, DB_VERSION); } catch (e) { mal(e); return; }
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('presupuestos')) db.createObjectStore('presupuestos', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('ajustes')) db.createObjectStore('ajustes');
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => mal(r.error);
      r.onblocked = () => mal(new Error('IndexedDB bloqueada por otra pestaña'));
    }).catch((e) => { sinIDB = true; dbPromesa = null; throw e; });
  }
  return dbPromesa;
}

function peticion(r) {
  return new Promise((ok, mal) => { r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
}

async function conAlmacen(nombre, modo, fn) {
  const db = await abrir();
  const t = db.transaction(nombre, modo);
  const res = await fn(t.objectStore(nombre));
  await new Promise((ok, mal) => { t.oncomplete = ok; t.onerror = () => mal(t.error); t.onabort = () => mal(t.error); });
  return res;
}

// Respaldo con localStorage (navegación privada antigua, IndexedDB rota…)
const ls = {
  listar() {
    const out = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(LS + 'p:')) { try { out.push(JSON.parse(localStorage.getItem(k))); } catch (e) { /* roto */ } }
    }
    return out;
  },
  leer(id) { try { return JSON.parse(localStorage.getItem(LS + 'p:' + id)); } catch (e) { return null; } },
  guardar(p) { localStorage.setItem(LS + 'p:' + p.id, JSON.stringify(p)); },
  borrar(id) { localStorage.removeItem(LS + 'p:' + id); },
  ajustes() { try { return JSON.parse(localStorage.getItem(LS + 'ajustes')); } catch (e) { return null; } },
  guardarAjustes(a) { localStorage.setItem(LS + 'ajustes', JSON.stringify(a)); }
};

async function intentar(fnIDB, fnLS) {
  try { return await fnIDB(); } catch (e) {
    if (!sinIDB) throw e;
    return fnLS();
  }
}

export function almacenamiento() { return sinIDB ? 'localStorage' : 'IndexedDB'; }

/** Pide al navegador que no borre los datos por falta de espacio o por no usar la web (Safari). */
export async function pedirPersistencia() {
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch (e) { /* sin más */ }
}

export async function listar() {
  const lista = await intentar(() => conAlmacen('presupuestos', 'readonly', (s) => peticion(s.getAll())), () => ls.listar());
  return lista.filter(Boolean).sort((a, b) => String(b.actualizado || '').localeCompare(String(a.actualizado || '')));
}

export async function leer(id) {
  return intentar(() => conAlmacen('presupuestos', 'readonly', (s) => peticion(s.get(id))), () => ls.leer(id));
}

export async function guardar(p, { tocar = true } = {}) {
  if (tocar) p.actualizado = new Date().toISOString();
  const copia = JSON.parse(JSON.stringify(p));
  return intentar(() => conAlmacen('presupuestos', 'readwrite', (s) => peticion(s.put(copia))), () => ls.guardar(copia));
}

export async function borrar(id) {
  return intentar(() => conAlmacen('presupuestos', 'readwrite', (s) => peticion(s.delete(id))), () => ls.borrar(id));
}

export async function leerAjustes() {
  const a = await intentar(() => conAlmacen('ajustes', 'readonly', (s) => peticion(s.get('empresa'))), () => ls.ajustes());
  return { ...AJUSTES_INICIALES, ...(a || {}), contador: { ...((a && a.contador) || {}) } };
}

export async function guardarAjustes(a) {
  const copia = JSON.parse(JSON.stringify(a));
  return intentar(() => conAlmacen('ajustes', 'readwrite', (s) => peticion(s.put(copia, 'empresa'))), () => ls.guardarAjustes(copia));
}

export function nuevoId(pref = 'p') {
  const r = globalThis.crypto?.randomUUID ? crypto.randomUUID().replace(/-/g, '').slice(0, 12) : Math.random().toString(36).slice(2, 14);
  return `${pref}_${Date.now().toString(36)}${r}`;
}

/** Número siguiente del año de la fecha («2026-004», con el prefijo de Ajustes delante). Lo apunta en los ajustes. */
export async function siguienteNumero(ajustes, fechaISO = hoyISO()) {
  const anio = String(fechaISO).slice(0, 4);
  const existentes = await listar();
  // Por si se recuperó una copia o se cambió un número a mano: nunca repite uno que ya exista ese año.
  let n = Number(ajustes.contador?.[anio] || 0);
  const usados = new Set(existentes.map((p) => p.numero));
  let numero;
  do { n += 1; numero = `${ajustes.prefijo || ''}${anio}-${String(n).padStart(3, '0')}`; } while (usados.has(numero));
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

/** Copia de seguridad: todo en un JSON (con logo, firma e imágenes). */
export async function exportarTodo() {
  return {
    formato: 'aquareforma-presupuestos',
    version: 1,
    exportado: new Date().toISOString(),
    ajustes: await leerAjustes(),
    presupuestos: await listar()
  };
}

/** Recupera una copia: añade los que faltan y, si ya existe, se queda con el más reciente. */
export async function importarTodo(datos, { ajustesTambien = true } = {}) {
  if (!datos || datos.formato !== 'aquareforma-presupuestos' || !Array.isArray(datos.presupuestos)) {
    throw new Error('Este archivo no es una copia de seguridad de los presupuestos de Aquareforma.');
  }
  let nuevos = 0, actualizados = 0;
  for (const p of datos.presupuestos) {
    if (!p || typeof p.id !== 'string') continue;
    const actual = await leer(p.id);
    if (!actual) { await guardar(p, { tocar: false }); nuevos++; }
    else if (String(p.actualizado || '') > String(actual.actualizado || '')) { await guardar(p, { tocar: false }); actualizados++; }
  }
  if (ajustesTambien && datos.ajustes) {
    const a = await leerAjustes();
    const contador = { ...a.contador };
    for (const [anio, n] of Object.entries(datos.ajustes.contador || {})) contador[anio] = Math.max(Number(contador[anio] || 0), Number(n) || 0);
    await guardarAjustes({ ...a, ...datos.ajustes, contador });
  }
  return { nuevos, actualizados };
}
