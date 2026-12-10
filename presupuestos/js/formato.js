// Formatos comunes de la herramienta de presupuestos: importes, números, fechas y textos.
// Los importes se formatean a mano (y no con Intl) para que salgan igual en todos los navegadores:
// «14.000,00 €», con punto de millar también en los números de cuatro cifras.

const NBSP = ' ';

/** 14000 → «14.000,00 €» (con espacio duro antes del euro). */
export function euros(n) {
  const v = Number.isFinite(n) ? n : 0;
  const [ent, dec] = Math.abs(v).toFixed(2).split('.');
  return (v < 0 ? '-' : '') + ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + dec + NBSP + '€';
}

/** 1250.5 → «1.250,5»; sin decimales sobrantes (hasta dec). Vacío si no es un número. */
export function numero(n, dec = 2) {
  if (n === null || n === undefined || n === '' || !Number.isFinite(Number(n))) return '';
  const v = Number(n);
  let [ent, fr = ''] = Math.abs(v).toFixed(dec).split('.');
  fr = fr.replace(/0+$/, '');
  return (v < 0 ? '-' : '') + ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (fr ? ',' + fr : '');
}

/** Lee un número escrito a la española: «1.250,5», «1250,5», «1250.5», «14.000» o «14000 €».
    Devuelve null si está vacío o no se entiende. */
export function leerNumero(texto) {
  if (typeof texto === 'number') return Number.isFinite(texto) ? texto : null;
  let s = String(texto ?? '').replace(/[\s  €%]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');   // «14.000» es catorce mil
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
}

/** Fecha local de hoy en «AAAA-MM-DD». */
export function hoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** «2026-12-10» → «10/12/2026». */
export function fechaCorta(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** Suma días a una fecha «AAAA-MM-DD» (en hora local, sin saltos por el cambio de hora). */
export function sumarDias(iso, dias) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return '';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Number(dias || 0), 12);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Teléfono para wa.me: solo cifras, con el 34 delante si es un número español de nueve cifras. */
export function telefonoWhatsApp(tel) {
  let s = String(tel || '').replace(/[^\d+]/g, '');
  if (s.startsWith('+')) s = s.slice(1);
  else if (s.startsWith('00')) s = s.slice(2);
  else if (/^[6789]\d{8}$/.test(s)) s = '34' + s;
  return /^\d{8,15}$/.test(s) ? s : '';
}

/** Nombre de archivo sin caracteres que los sistemas no aceptan. */
export function nombreArchivo(texto) {
  return String(texto || '').replace(/[\\/:*?"<>|\u0000-\u001F]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'presupuesto';
}

/** Primera línea no vacía de un texto, recortada. */
export function resumen(texto, max = 80) {
  const l = String(texto || '').split('\n').map((x) => x.trim()).find(Boolean) || '';
  return l.length > max ? l.slice(0, max - 1).trimEnd() + '…' : l;
}
