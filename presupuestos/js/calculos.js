// Cuentas del presupuesto (base, IVA, total y pagos) y calculadora de medidas de piscina.
// Todo en euros con dos decimales; se redondea al céntimo en cada importe, como en una hoja de cálculo.

export const IVA = {
  sumar21: { tipo: 21, etiqueta: 'IVA del 21 % sumado al precio', corto: 'IVA incluido (21 %)' },
  sumar10: { tipo: 10, etiqueta: 'IVA del 10 % sumado (reforma de vivienda que cumple los requisitos)', corto: 'IVA incluido (10 %)' },
  aparte: { tipo: null, etiqueta: 'IVA no incluido (el precio va sin IVA)', corto: 'IVA no incluido' },
  isp: { tipo: 0, etiqueta: 'Sin IVA: inversión del sujeto pasivo (obra para una constructora o promotora)', corto: 'Inversión del sujeto pasivo' }
};

export const NOTA_ISP = 'Operación con inversión del sujeto pasivo (art. 84.Uno.2.º f) de la Ley 37/1992 del IVA): el IVA lo declara el destinatario.';

const cent = (x) => Math.round((Number(x) || 0) * 100) / 100;

/** Importe de una partida: cantidad × precio (cantidad 1 si está vacía). null si no tiene precio. */
export function importe(it) {
  if (it.precio === null || it.precio === undefined || it.precio === '') return null;
  const c = it.cant === null || it.cant === undefined || it.cant === '' ? 1 : Number(it.cant);
  return cent(c * Number(it.precio));
}

/** Base, IVA y total. En «precio cerrado» la base es el precio de la obra; en «por partidas», la suma. */
export function totales(p) {
  let base;
  if (p.modoPrecio === 'cerrado') base = cent(p.precioCerrado);
  else base = cent([...(p.trabajos || []), ...(p.materiales || [])].reduce((s, it) => s + (importe(it) || 0), 0));
  const modo = IVA[p.iva] ? p.iva : 'sumar21';
  const tipo = IVA[modo].tipo;
  const cuota = tipo === null ? null : cent(base * tipo / 100);
  const total = cent(base + (cuota || 0));
  const opcionales = cent((p.opcionales || []).reduce((s, it) => s + (importe(it) || 0), 0));
  return { base, modo, tipo, cuota, total, opcionales };
}

/** Pagos con su importe sobre el total (o sobre la base si el IVA va aparte). El último absorbe los céntimos. */
export function pagos(p, t = totales(p)) {
  const lista = (p.pagos || []).filter((x) => x.desc || x.pct);
  const suma = lista.reduce((s, x) => s + (Number(x.pct) || 0), 0);
  let acumulado = 0;
  const filas = lista.map((x, i) => {
    let imp = cent(t.total * (Number(x.pct) || 0) / 100);
    if (Math.abs(suma - 100) < 1e-9 && i === lista.length - 1) imp = cent(t.total - acumulado);
    acumulado = cent(acumulado + imp);
    return { ...x, importe: imp };
  });
  return { filas, suma: Math.round(suma * 100) / 100, cuadra: lista.length === 0 || Math.abs(suma - 100) < 1e-9 };
}

/* ───────────── Calculadora de medidas de piscina (solo geometría) ─────────────
   Vaso rectangular de largo L y ancho A, con el fondo en pendiente de la profundidad mínima a la máxima
   a lo largo del largo. No calcula materiales por proporciones: eso lo pone Diego. */
export function piscina({ largo, ancho, pmin, pmax, playa = 0, pieza = 1, margen = 0, sobreLado = 0, sobreFondo = 0 }) {
  const L = Number(largo) || 0, A = Number(ancho) || 0;
  let p1 = Number(pmin) || 0, p2 = Number(pmax) || 0;
  if (!p2) p2 = p1;
  if (!p1) p1 = p2;
  if (!(L > 0 && A > 0 && p2 > 0)) return null;
  if (p1 > p2) [p1, p2] = [p2, p1];
  const pm = (p1 + p2) / 2;
  const lamina = L * A;
  const perimetro = 2 * (L + A);
  const suelo = L * A * Math.sqrt(1 + ((p2 - p1) / L) ** 2);
  const paredes = 2 * L * pm + A * (p1 + p2);
  const vaso = suelo + paredes;
  const volumen = lamina * pm;
  const w = Math.max(0, Number(playa) || 0);
  const playaM2 = w > 0 ? (L + 2 * w) * (A + 2 * w) - lamina : 0;
  const s = Math.max(0, Number(sobreLado) || 0), e = Math.max(0, Number(sobreFondo) || 0);
  const excavacion = (L + 2 * s) * (A + 2 * s) * (pm + e);
  const m = Math.max(0, Number(margen) || 0) / 100;
  const largoPieza = Number(pieza) > 0 ? Number(pieza) : 1;
  const piezas = Math.ceil((perimetro / largoPieza) * (1 + m) - 1e-9);
  const conMargen = (x) => x * (1 + m);
  return { L, A, p1, p2, pm, lamina, perimetro, suelo, paredes, vaso, volumen, litros: volumen * 1000,
    playa: playaM2, excavacion, piezas, largoPieza, margen: m * 100,
    vasoConMargen: conMargen(vaso), playaConMargen: conMargen(playaM2) };
}
