// La «bóveda»: abre y cierra el panel. Guarda en el aparato la llave de emergencia envuelta con el PIN (y, si se
// activa, con la huella o la cara); la llave de verdad solo está en memoria mientras el panel está abierto.
// Tras 5 PIN equivocados seguidos hay que esperar (30 s, 1, 2, 5 y 15 min); tras 10, el PIN deja de valer y se
// entra con la huella o con la llave de emergencia (que pide un PIN nuevo).
import * as C from './cripto.js';
import * as D from './datos.js';

const CLAVE_BOVEDA = 'llave';
const ESPERAS = [0, 0, 0, 0, 0, 30, 60, 120, 300, 900];   // segundos tras el fallo nº n (índice = fallos)
export const MAX_FALLOS = 10;

let llave = null;        // 16 bytes, solo con el panel abierto
let claves = null;       // { datos, cuenta, acceso, verificador }
const oyentes = new Set();
let antesDeCerrar = null;
let fallosComprobar = 0;

export const abierta = () => !!llave;
export function alCambiar(fn) { oyentes.add(fn); return () => oyentes.delete(fn); }
/** Lo que hay que hacer antes de cerrar (guardar lo que se esté escribiendo). */
export function antesDeCerrarHacer(fn) { antesDeCerrar = fn; }
function avisar(estado) { for (const fn of oyentes) { try { fn(estado); } catch (e) { console.error(e); } } }

async function leerSobre() {
  return D.transaccion('boveda', 'readonly', (s, p) => p(s.boveda.get(CLAVE_BOVEDA)));
}
async function guardarSobre(sobre) {
  await D.transaccion('boveda', 'readwrite', (s) => { s.boveda.put(sobre, CLAVE_BOVEDA); });
}

/** 'nueva' (sin crear en este aparato), 'cerrada' o 'abierta'. */
export async function estado() {
  if (llave) return 'abierta';
  return (await leerSobre()) ? 'cerrada' : 'nueva';
}

export async function info() {
  const s = await leerSobre();
  if (!s) return null;
  return {
    huella: !!s.huella,
    fallos: s.fallos || 0,
    esperaHasta: s.esperaHasta || 0,
    pinBloqueado: (s.fallos || 0) >= MAX_FALLOS,
    creada: s.creada,
    cierre: s.cierre || 15,
    llaveComprobada: !!s.llaveComprobada
  };
}

/** Apunta que Diego ha comprobado que tiene la llave de emergencia (el inicio deja de recordárselo). */
export async function marcarLlaveComprobada() {
  const s = await leerSobre();
  if (s && !s.llaveComprobada) await guardarSobre({ ...s, llaveComprobada: true });
}

/** Comprueba que una llave escrita es la de este panel (antes de pedir el PIN nuevo). Devuelve sus 16 bytes. */
export async function comprobarLlave(codigo) {
  const l = C.llaveDeCodigo(codigo);
  const s = await leerSobre();
  if (s?.cuenta && (await C.derivar(l)).cuenta !== s.cuenta) {
    throw Object.assign(new Error('Esa llave es de otro panel: no abre este.'), { codigo: 'otra-llave' });
  }
  return l;
}

async function abrirCon(nuevaLlave) {
  claves = await C.derivar(nuevaLlave);
  llave = nuevaLlave;
  const r = await D.abrirAlmacen(claves.datos);
  avisar('abierta');
  return r;
}

/** Datos de la nube (cuenta y acceso) del panel abierto. */
export function credencialesNube() {
  if (!claves) throw new Error('El panel está cerrado.');
  return { cuenta: claves.cuenta, acceso: claves.acceso, verificador: claves.verificador };
}

/** La llave de emergencia en letras (solo con el panel abierto). */
export function codigoEmergencia() {
  if (!llave) throw new Error('El panel está cerrado.');
  return C.codigoDeLlave(llave);
}

/** Para la llave maestra: la llave, cerrada con su parte pública (solo la abre quien tenga la llave maestra). */
export async function sobreParaRescate(publica) {
  if (!llave) throw new Error('El panel está cerrado.');
  return C.sobreDeRescate(llave, publica);
}

/** Para conectar otro aparato: la llave, cifrada con un código de un solo uso. */
export async function sobreParaVincular(codigoBytes) {
  if (!llave) throw new Error('El panel está cerrado.');
  return C.sobreDeVinculo(codigoBytes, llave);
}

/* ───────────── Crear ───────────── */
async function crearCon(nuevaLlave, pin, { llaveComprobada = false } = {}) {
  const pinSobre = await C.envolverConPin(nuevaLlave, pin);
  const derivadas = await C.derivar(nuevaLlave);
  await guardarSobre({ version: 1, creada: new Date().toISOString(), cuenta: derivadas.cuenta, pin: pinSobre, huella: null, fallos: 0, esperaHasta: 0, cierre: 15, llaveComprobada });
  return abrirCon(nuevaLlave);
}

/** Primera vez en este aparato: llave nueva al azar. Devuelve el código de la llave de emergencia. */
export async function crear(pin) {
  const nueva = C.aleatorio(16);
  await crearCon(nueva, pin);
  return C.codigoDeLlave(nueva);
}

/** Aparato nuevo con la llave de un panel que ya existe (escrita, o recibida al conectar otro aparato). */
export async function crearConLlave(llaveBytes, pin) {
  await crearCon(llaveBytes, pin, { llaveComprobada: true });
}

/* ───────────── Abrir ───────────── */
export async function abrirConPin(pin) {
  const s = await leerSobre();
  if (!s) throw Object.assign(new Error('No hay panel en este aparato.'), { codigo: 'nueva' });
  const fallos = s.fallos || 0;
  if (fallos >= MAX_FALLOS) throw Object.assign(new Error('El PIN está bloqueado.'), { codigo: 'pin-bloqueado' });
  const espera = Math.ceil(((s.esperaHasta || 0) - Date.now()) / 1000);
  if (espera > 0) throw Object.assign(new Error(`Espera ${espera} s.`), { codigo: 'espera', segundos: espera });
  let abierta;
  try { abierta = await C.abrirConPin(s.pin, pin); } catch (e) { abierta = null; }
  if (!abierta) {
    const n = fallos + 1;
    const segundos = n >= MAX_FALLOS ? 0 : ESPERAS[n];
    await guardarSobre({ ...s, fallos: n, esperaHasta: segundos ? Date.now() + segundos * 1000 : 0 });
    if (n >= MAX_FALLOS) throw Object.assign(new Error('El PIN está bloqueado.'), { codigo: 'pin-bloqueado' });
    throw Object.assign(new Error('PIN incorrecto.'), { codigo: 'pin-mal', fallos: n, quedan: MAX_FALLOS - n, segundos });
  }
  if (fallos || s.esperaHasta) await guardarSobre({ ...s, fallos: 0, esperaHasta: 0 });
  return abrirCon(abierta);
}

export async function abrirConHuella() {
  const s = await leerSobre();
  if (!s?.huella) throw Object.assign(new Error('La huella no está activada en este aparato.'), { codigo: 'sin-huella' });
  const abierta = await C.abrirConHuella(s.huella);
  if (s.fallos || s.esperaHasta) await guardarSobre({ ...s, fallos: 0, esperaHasta: 0 });
  return abrirCon(abierta);
}

/** PIN olvidado o bloqueado: con la llave de emergencia se abre y se pone un PIN nuevo. */
export async function abrirConLlaveEmergencia(codigo, pinNuevo) {
  const s = await leerSobre();
  const l = C.llaveDeCodigo(codigo);
  if (s?.cuenta && (await C.derivar(l)).cuenta !== s.cuenta) {
    throw Object.assign(new Error('Esa llave es de otro panel: no abre este.'), { codigo: 'otra-llave' });
  }
  const pinSobre = await C.envolverConPin(l, pinNuevo);
  await guardarSobre({ ...(s || { version: 1, creada: new Date().toISOString(), huella: null, cierre: 15 }), pin: pinSobre, fallos: 0, esperaHasta: 0, cuenta: (await C.derivar(l)).cuenta, llaveComprobada: true });
  return abrirCon(l);
}

/* ───────────── Cambios con el panel abierto ───────────── */
export async function cambiarPin(pinNuevo) {
  if (!llave) throw new Error('El panel está cerrado.');
  const s = await leerSobre();
  await guardarSobre({ ...s, pin: await C.envolverConPin(llave, pinNuevo), fallos: 0, esperaHasta: 0 });
}

/** Fallos seguidos del PIN con el panel abierto (en Ajustes, antes de lo delicado) que lo cierran. */
export const MAX_FALLOS_DENTRO = 5;

/**
 * Comprueba el PIN con el panel abierto (antes de enseñar la llave de emergencia, cambiar el PIN…).
 * Devuelve { ok, quedan }; tras 5 fallos seguidos cierra el panel ({ ok: false, cerrado: true }).
 */
export async function comprobarPin(pin) {
  const s = await leerSobre();
  try { await C.abrirConPin(s.pin, pin); fallosComprobar = 0; return { ok: true }; } catch (e) {
    if (++fallosComprobar >= MAX_FALLOS_DENTRO) { fallosComprobar = 0; await cerrar('pin'); return { ok: false, cerrado: true }; }
    return { ok: false, quedan: MAX_FALLOS_DENTRO - fallosComprobar };
  }
}

/**
 * Comprueba la huella o la cara con el panel abierto: vale en lugar del PIN para lo delicado (así, quien olvida el PIN
 * pero entra con la huella puede ponerse uno nuevo o ver su llave). true si es la de este panel.
 */
export async function comprobarHuella() {
  const s = await leerSobre();
  if (!s?.huella || !llave) return false;
  const l = await C.abrirConHuella(s.huella);
  const igual = l.length === llave.length && l.every((b, i) => b === llave[i]);
  l.fill(0);
  if (igual) fallosComprobar = 0;
  return igual;
}

export async function activarHuella() {
  if (!llave) throw new Error('El panel está cerrado.');
  const sobre = await C.envolverConHuella(llave);
  const s = await leerSobre();
  await guardarSobre({ ...s, huella: sobre });
}

export async function quitarHuella() {
  const s = await leerSobre();
  if (s) await guardarSobre({ ...s, huella: null });
}

export async function ponerCierre(minutos) {
  const s = await leerSobre();
  if (s) await guardarSobre({ ...s, cierre: minutos });
  reiniciarVigilancia(minutos);
}

/* ───────────── Cerrar ───────────── */
export async function cerrar(motivo = 'manual') {
  if (!llave) return;
  try { await antesDeCerrar?.(); } catch (e) { /* lo que no se pudo guardar se dice en pantalla */ }
  if (!llave) return;
  llave.fill(0);
  llave = null;
  claves = null;
  D.cerrarAlmacen();
  avisar(motivo === 'tiempo' ? 'cerrada-tiempo' : motivo === 'pin' ? 'cerrada-pin' : 'cerrada');
}

/** Olvida el panel en este aparato: borra la bóveda y los datos de aquí (la nube no se toca). */
export async function olvidarEsteAparato() {
  await cerrar();
  await D.borrarTodoLocal();
}

/* ───────────── Cierre automático ───────────── */
// Se cierra tras `minutos` sin tocar nada, o al volver después de más de 5 minutos en otra aplicación.
const OCULTO_MAX = 5 * 60 * 1000;
let ultimoToque = Date.now();
let ocultoDesde = 0;
let minutosCierre = 15;
let reloj = 0;

export function tocar() { ultimoToque = Date.now(); }

function comprobar() {
  if (!llave) return;
  if (Date.now() - ultimoToque > minutosCierre * 60 * 1000) cerrar('tiempo');
}

function reiniciarVigilancia(minutos) {
  if (minutos) minutosCierre = minutos;
  ultimoToque = Date.now();
}

export function vigilar(minutos = 15) {
  minutosCierre = minutos;
  if (reloj) return;
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'input']) {
    window.addEventListener(ev, tocar, { passive: true, capture: true });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { ocultoDesde = Date.now(); return; }
    if (ocultoDesde && Date.now() - ocultoDesde > OCULTO_MAX) cerrar('tiempo');
    ocultoDesde = 0;
    comprobar();
  });
  reloj = setInterval(comprobar, 20000);
}
