// Lo que comparten las pantallas del panel: los estados, las fechas del seguimiento y los mensajes al cliente.
import * as D from './datos.js';
import { fechaCorta, sumarDias, hoyISO, telefonoWhatsApp, numero } from './formato.js';

export const ESTADOS = { borrador: 'Borrador', enviado: 'Enviado', aceptado: 'Aceptado', rechazado: 'Rechazado' };
export const ESTADOS_PLURAL = { borrador: 'Borradores', enviado: 'Enviados', aceptado: 'Aceptados', rechazado: 'Rechazados' };
export const DIA = 86400000;

/** Lo que se comparte con el panel abierto: los ajustes de la empresa y la búsqueda que viene del inicio. */
export const S = { ajustes: null, busqueda: '', clienteNuevo: null };

const dos = (n) => String(n).padStart(2, '0');
const isoDe = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;

/** Fecha y hora ISO («2026-12-10T08:15:00.000Z») → día local «AAAA-MM-DD» ('' si no es una fecha). */
export function diaLocal(isoCompleta) {
  const d = new Date(isoCompleta || '');
  return Number.isNaN(d.getTime()) ? '' : isoDe(d);
}

/** Fecha y hora ISO → «10/12/2026», con la fecha de aquí. */
export const fechaDe = (isoCompleta) => fechaCorta(diaLocal(isoCompleta));

/** Fecha y hora ISO → «10:42». */
export function horaDe(isoCompleta) {
  const d = new Date(isoCompleta || '');
  return Number.isNaN(d.getTime()) ? '' : `${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

const mediodia = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12).getTime() : NaN;
};

/** Días enteros desde un día «AAAA-MM-DD» hasta hoy (0 = hoy, 1 = ayer). null si no es una fecha. */
export function diasDesdeDia(iso) {
  const t = mediodia(iso);
  return Number.isNaN(t) ? null : Math.round((mediodia(hoyISO()) - t) / DIA);
}
/** Lo mismo con una fecha y hora ISO completa. */
export const diasDesde = (isoCompleta) => diasDesdeDia(diaLocal(isoCompleta));
/** Días que faltan hasta un día «AAAA-MM-DD» (negativo si ya pasó). */
export const diasHasta = (iso) => { const d = diasDesdeDia(iso); return d === null ? null : -d; };

export const haceDias = (n) => (n <= 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`);
export const dentroDe = (n) => (n <= 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`);
export const plural = (n, uno, varios) => `${numero(n, 0) || '0'} ${n === 1 ? uno : varios}`;

/** Importe redondeado para las cifras del inicio: «24.300 €». */
export const eurosRedondo = (n) => `${numero(Math.round(Number(n) || 0), 0) || '0'} €`;

/**
 * La fecha de comienzo se escribe a mano («11/01/2027», «11-1-27», «enero de 2027»). Devuelve «AAAA-MM-DD» si
 * trae un día concreto, o '' si no.
 */
export function leerFechaObra(texto) {
  const s = String(texto || '');
  let m = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(s);
  let a, mes, d;
  if (m) { a = Number(m[1]); mes = Number(m[2]); d = Number(m[3]); }
  else {
    m = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\b/.exec(s);
    if (!m) return '';
    d = Number(m[1]); mes = Number(m[2]); a = Number(m[3]);
    if (a < 100) a += 2000;
  }
  const f = new Date(a, mes - 1, d, 12);
  if (f.getFullYear() !== a || f.getMonth() !== mes - 1 || f.getDate() !== d) return '';
  return isoDe(f);
}

/** Último día en que vale el presupuesto («AAAA-MM-DD»), o '' si no lleva validez. */
export const caducaEl = (r) => (r.validez > 0 && r.fecha ? sumarDias(r.fecha, r.validez) : '');

/** Cuándo se envió (los de antes del seguimiento no lo tienen apuntado: vale la última modificación). */
export const enviadoEl = (r) => r.enviado || r.actualizado || r.creado || '';

/* ───────────── Contacto ───────────── */
export function enlaceTel(tel) {
  const t = String(tel || '').replace(/[^\d+]/g, '');
  return t.replace(/\D/g, '').length >= 6 ? `tel:${t}` : '';
}
export function enlaceWhatsApp(tel, texto = '') {
  const t = telefonoWhatsApp(tel);
  return t ? `https://wa.me/${t}${texto ? `?text=${encodeURIComponent(texto)}` : ''}` : '';
}
export function enlaceCorreo(email, asunto = '', cuerpo = '') {
  const e = String(email || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return '';
  const q = [asunto && `subject=${encodeURIComponent(asunto)}`, cuerpo && `body=${encodeURIComponent(cuerpo)}`].filter(Boolean).join('&');
  return `mailto:${encodeURIComponent(e)}${q ? `?${q}` : ''}`;
}

export const nombrePila = (n) => String(n || '').trim().split(/\s+/)[0] || '';
const minuscula = (t) => t.charAt(0).toLowerCase() + t.slice(1);
export const firma = (a) => `${nombrePila(a?.titular) || 'Diego'} · ${a?.empresa || 'Aquareforma'}`;

/**
 * El nombre del documento (Ajustes → «Título del documento») con su género, para que las frases concuerden:
 * «el presupuesto … es válido», «la cotización … es válida».
 */
export function nombreDoc(a) {
  const titulo = a?.tituloDoc || 'Presupuesto';
  const f = /ción$/i.test(titulo);
  return { titulo, nombre: titulo.toLowerCase(), el: f ? 'la' : 'el', este: f ? 'Esta' : 'Este', lo: f ? 'la' : 'lo', valido: f ? 'válida' : 'válido' };
}

/** Mensaje para preguntar por un presupuesto enviado que no ha tenido respuesta. Serio y de tú. */
export function mensajeSeguimiento(r, a) {
  const saludo = r.cliente?.nombre ? `Hola, ${nombrePila(r.cliente.nombre)}:` : 'Hola:';
  const d = nombreDoc(a);
  const que = r.titulo ? ` para ${minuscula(r.titulo)}` : '';
  const cuando = enviadoEl(r) ? ` que te envié el ${fechaDe(enviadoEl(r))}` : '';
  const cad = caducaEl(r);
  const validez = cad && diasHasta(cad) >= 0 ? ` Es ${d.valido} hasta el ${fechaCorta(cad)}.` : '';
  return `${saludo}\n\nTe escribo por ${d.el} ${d.nombre} nº ${r.numero}${que}${cuando}. ¿Has podido ver${d.lo}?${validez} Si tienes cualquier duda o quieres cambiar algo, dímelo y lo ajustamos.\n\nUn saludo,\n${firma(a)}`;
}

/** Cambia el estado sin abrir el presupuesto (desde el inicio o los clientes). Devuelve el estado que tenía. */
export async function cambiarEstado(id, estado) {
  const p = await D.leer(id);
  if (!p) throw new Error('No encuentro ese presupuesto.');
  const antes = p.estado || 'borrador';
  if (D.ponerEstado(p, estado)) await D.guardar(p, { avisarCambio: true });
  return { p, antes };
}

/**
 * Clave para juntar los presupuestos de un mismo cliente: el nombre sin tildes ni mayúsculas; si no tiene, el
 * teléfono, el correo o la dirección de la obra. Sin ningún dato del cliente no hay cliente que enseñar.
 */
export function claveCliente(c) {
  const limpio = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const nombre = limpio(c?.nombre);
  if (nombre) return 'n:' + nombre;
  const tel = telefonoWhatsApp(c?.telefono) || String(c?.telefono || '').replace(/\D/g, '');
  if (tel) return 't:' + tel;
  const email = limpio(c?.email);
  if (email) return 'e:' + email;
  const sitio = limpio([c?.direccion, c?.poblacion].filter(Boolean).join(', '));
  return sitio ? 'd:' + sitio : '';
}

/** Copia de un presupuesto con la fecha de hoy, un número nuevo y como borrador. Devuelve la copia, ya guardada. */
export async function duplicarPresupuesto(id) {
  const p = await D.leer(id);
  if (!p) throw new Error('No encuentro ese presupuesto.');
  const copia = JSON.parse(JSON.stringify(p));
  copia.id = D.nuevoId();
  copia.fecha = hoyISO();
  copia.estado = 'borrador';
  copia.historial = [];
  copia.enviado = '';
  copia.respuesta = '';
  copia.creado = new Date().toISOString();
  copia.numero = await D.siguienteNumero(S.ajustes, copia.fecha);
  for (const k of ['trabajos', 'materiales', 'opcionales', 'pagos', 'imagenes']) (copia[k] || []).forEach((x) => { x.id = D.nuevoId('i'); });
  await D.guardar(copia);
  return copia;
}
