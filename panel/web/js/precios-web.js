// Precios de la web (aquareformaw.com): las cifras orientativas que la gente ve en la web de Aquareforma y que
// Diego cambia desde el panel (Ajustes → Precios de la web). Las guarda la nube del panel sin cifrar, porque son
// públicas, y la web las lee de ahí (GET /v1/web/precios). Si nunca se han cambiado, o no llegan, la web usa las
// suyas de partida, que son las de DE_PARTIDA: las mismas que PRECIOS en 05-tu-primer-chapuzon/js/main.js
// (sitio/construir.mjs se niega a publicar la web si se separan).
//
// Lo usan el panel (precios.js, la pantalla) y el servidor (../../src/index.js), que con validar() comprueba lo
// que llega antes de guardarlo. Solo cifras: los nombres, los plazos y los textos de la web no se tocan desde aquí.

/* Tipos de cifra:
   - rango:  [mínimo, máximo] en euros (la web enseña «desde» el mínimo y calcula con los dos).
   - desde:  un importe en euros.
   - factor: un multiplicador (1,35) que en el panel se escribe como diferencia en % (+35).
   - pct:    una fracción (0,08) que en el panel se escribe en % (8). */
export const GRUPOS = [
  {
    id: 'piscinas', titulo: 'Piscinas',
    campos: [
      { ruta: 'piscina.porM2Lamina', nombre: 'Piscina de hormigón proyectado', detalle: 'Por m² de lámina de agua (la clásica)', tipo: 'rango', unidad: '€/m²' },
      { ruta: 'piscina.factorTipo.desbordante', nombre: 'Desbordante', detalle: 'Sobre el precio de la clásica', tipo: 'factor' },
      { ruta: 'piscina.profundidadMas16', nombre: 'Más de 1,6 m de profundidad', detalle: 'Más excavación y hormigón', tipo: 'pct' },
      { ruta: 'piscina.extras.playa', nombre: 'Playa', detalle: 'La entrada en pendiente de la piscina «con playa»', tipo: 'rango', unidad: '€' },
      { ruta: 'piscina.extras.cascada', nombre: 'Cascada', tipo: 'rango', unidad: '€' },
      { ruta: 'piscina.extras.led', nombre: 'Luces LED', tipo: 'rango', unidad: '€' },
      { ruta: 'piscina.extras.escalera', nombre: 'Escalera de obra', tipo: 'rango', unidad: '€' },
      { ruta: 'piscina.extras.bombaCalor', nombre: 'Bomba de calor', tipo: 'rango', unidad: '€' },
      { ruta: 'gresite.porM2', nombre: 'Renovación de gresite', tipo: 'rango', unidad: '€/m²' },
      { ruta: 'fugas.desde', nombre: 'Detección y reparación de fugas', tipo: 'desde', unidad: '€' },
      { ruta: 'puestaPunto.desde', nombre: 'Puesta a punto', detalle: 'La visita', tipo: 'desde', unidad: '€' }
    ]
  },
  {
    id: 'reformas', titulo: 'Reformas',
    campos: [
      { ruta: 'bano.base', nombre: 'Baño completo', detalle: 'Parte fija', tipo: 'rango', unidad: '€' },
      { ruta: 'bano.porM2', nombre: 'Baño completo', detalle: 'Por m² de baño', tipo: 'rango', unidad: '€/m²' },
      { ruta: 'ducha.fijo', nombre: 'Cambiar la bañera por plato de ducha', tipo: 'rango', unidad: '€' },
      { ruta: 'cocina.base', nombre: 'Cocina', detalle: 'Parte fija', tipo: 'rango', unidad: '€' },
      { ruta: 'cocina.porM2', nombre: 'Cocina', detalle: 'Por m² de cocina', tipo: 'rango', unidad: '€/m²' },
      { ruta: 'integral.porM2', nombre: 'Reforma integral de vivienda', detalle: 'Por m² de vivienda', tipo: 'rango', unidad: '€/m²' },
      { ruta: 'pintura.porM2', nombre: 'Pintura interior', detalle: 'Por m² de pared y techo', tipo: 'rango', unidad: '€/m²' },
      { ruta: 'pladur.porM2', nombre: 'Tabique o trasdosado de pladur', tipo: 'rango', unidad: '€/m²' },
      { ruta: 'techo.porM2', nombre: 'Falso techo de pladur', tipo: 'rango', unidad: '€/m²' },
      { ruta: 'porcelanico.porM2', nombre: 'Solado porcelánico', detalle: 'Material medio y colocación', tipo: 'rango', unidad: '€/m²' },
      { ruta: 'tarima.porM2', nombre: 'Tarima o parquet instalado', tipo: 'rango', unidad: '€/m²' },
      { ruta: 'impermeab.porM2', nombre: 'Impermeabilización de terraza o cubierta', tipo: 'rango', unidad: '€/m²' },
      { ruta: 'cesped.porM2', nombre: 'Césped artificial instalado', tipo: 'rango', unidad: '€/m²' },
      { ruta: 'clima.fijo', nombre: 'Aire acondicionado split instalado', detalle: 'Por aparato', tipo: 'rango', unidad: '€' }
    ]
  },
  {
    id: 'calidades', titulo: 'Calidades de las reformas',
    campos: [
      { ruta: 'calidad.basica', nombre: 'Calidad básica', detalle: 'Sobre las calidades medias', tipo: 'factor' },
      { ruta: 'calidad.alta', nombre: 'Calidad alta', detalle: 'Sobre las calidades medias', tipo: 'factor' }
    ]
  }
];

export const CAMPOS = GRUPOS.flatMap((g) => g.campos);

/** Los de partida: los que la web trae de serie (IVA no incluido). */
export const DE_PARTIDA = {
  calidad: { basica: 0.85, alta: 1.35 },
  bano: { base: [2500, 3500], porM2: [450, 1100] },
  ducha: { fijo: [1200, 2500] },
  cocina: { base: [3000, 5000], porM2: [400, 1250] },
  integral: { porM2: [450, 850] },
  pintura: { porM2: [8, 14] },
  pladur: { porM2: [35, 60] },
  techo: { porM2: [30, 50] },
  porcelanico: { porM2: [40, 75] },
  tarima: { porM2: [30, 70] },
  impermeab: { porM2: [35, 70] },
  cesped: { porM2: [25, 45] },
  clima: { fijo: [900, 1800] },
  gresite: { porM2: [60, 110] },
  fugas: { desde: 250 },
  puestaPunto: { desde: 80 },
  piscina: {
    porM2Lamina: [780, 1250],
    factorTipo: { desbordante: 1.55 },
    profundidadMas16: 0.08,
    extras: { cascada: [2500, 6000], playa: [3000, 8000], led: [600, 1500], escalera: [800, 1800], bombaCalor: [3000, 6000] }
  }
};

/** Lo más que se admite: importes hasta un millón; multiplicadores entre ×0,2 y ×5; porcentajes de 0 a 100. */
export const LIMITES = { euros: [0, 1_000_000], factor: [0.2, 5], pct: [0, 1] };

export const leerRuta = (o, ruta) => ruta.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
export function ponerRuta(o, ruta, v) {
  const ks = ruta.split('.');
  const ultima = ks.pop();
  let x = o;
  for (const k of ks) {
    if (x[k] == null || typeof x[k] !== 'object') x[k] = {};
    x = x[k];
  }
  x[ultima] = v;
}
const redondear = (v, dec) => Math.round(v * 10 ** dec) / 10 ** dec;
const cifra = (v, [min, max]) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

/**
 * Comprueba una tabla entera y la devuelve limpia (solo las cifras conocidas, redondeadas).
 * → { precios } si está bien; { error, campo } con la ruta de la primera cifra que falla si no.
 */
export function validar(precios) {
  if (!precios || typeof precios !== 'object' || Array.isArray(precios)) return { error: 'sin-precios', campo: null };
  const limpio = {};
  for (const c of CAMPOS) {
    const v = leerRuta(precios, c.ruta);
    if (c.tipo === 'rango') {
      const ok = Array.isArray(v) && v.length === 2 && v.every((x) => cifra(x, LIMITES.euros)) && v[0] <= v[1];
      if (!ok) return { error: 'no-valido', campo: c.ruta };
      ponerRuta(limpio, c.ruta, [redondear(v[0], 2), redondear(v[1], 2)]);
    } else {
      const [limite, dec] = c.tipo === 'factor' ? [LIMITES.factor, 4] : c.tipo === 'pct' ? [LIMITES.pct, 4] : [LIMITES.euros, 2];
      if (!cifra(v, limite)) return { error: 'no-valido', campo: c.ruta };
      ponerRuta(limpio, c.ruta, redondear(v, dec));
    }
  }
  return { precios: limpio };
}

/* Los mismos cálculos que la web, para que el panel enseñe cómo quedan sus precios de ejemplo
   (05-tu-primer-chapuzon/js/main.js: lineaPrecio, precioTrabajo y precioPiscina). */
const centenas = (v) => Math.round(v / 100) * 100;
export function ejemplos(p) {
  const lamina = 8 * 4;
  return [
    ['Piscina clásica de 8 × 4 m', centenas(lamina * p.piscina.porM2Lamina[0])],
    ['Piscina desbordante de 8 × 4 m', centenas(lamina * p.piscina.porM2Lamina[0] * p.piscina.factorTipo.desbordante)],
    ['Baño completo de 5 m², calidades medias', centenas(p.bano.base[0] + 5 * p.bano.porM2[0])],
    ['Cocina de 8 m², calidades medias', centenas(p.cocina.base[0] + 8 * p.cocina.porM2[0])]
  ];
}
