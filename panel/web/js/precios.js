// Ajustes → Precios de la web: las cifras orientativas que la gente ve en aquareformaw.com (el diseñador de
// piscinas, las calculadoras y el «desde» de cada servicio). Se cambian aquí y se publican en la nube del panel,
// sin cifrar porque son públicas; la web las enseña en un minuto, como mucho. Hace falta conexión y la copia en la
// nube activada: así el servidor sabe que quien las cambia es Diego. Qué cifras hay y lo que admite cada una está
// en precios-web.js (el servidor comprueba lo mismo antes de guardarlas).
import * as N from './nube.js';
import { GRUPOS, CAMPOS, DE_PARTIDA, LIMITES, validar, leerRuta, ponerRuta, ejemplos } from './precios-web.js';
import { WEB } from './config.js';
import { h, vista, avisar, confirmar, anunciar, textoError, uid } from './ui.js';
import { numero, leerNumero } from './formato.js';
import { fechaDe, horaDe } from './comun.js';

const RUTA = 'ajustes/precios';
const TITULO = 'Precios de la web';
const enEstaPantalla = () => location.hash.replace(/^#\/?/, '').replace(/\/$/, '') === RUTA;
const copia = (o) => JSON.parse(JSON.stringify(o));
const eurosWeb = (n) => numero(n, 0) + ' €';

const cabecera = () => [
  h('p', { class: 'migas' }, h('a', { href: '#/ajustes' }, 'Ajustes')),
  h('h1', {}, TITULO),
  h('p', { class: 'intro' }, 'Son los precios orientativos que ve la gente en tu web, sin IVA: el «desde» del diseñador de piscinas, de las calculadoras y de cada servicio. El precio de cada obra lo sigues poniendo tú en el presupuesto.')
];

/* Cómo se escribe cada cifra en el formulario y cómo se lee. Los multiplicadores se escriben como diferencia
   en % (1,35 → «+35»; 0,85 → «−15») y las fracciones en % (0,08 → «8»). */
function aTexto(c, v) {
  if (c.tipo === 'factor') {
    const d = Math.round((v - 1) * 1000) / 10;
    return (d > 0 ? '+' : d < 0 ? '−' : '') + numero(Math.abs(d), 1);
  }
  if (c.tipo === 'pct') return numero(v * 100, 1);
  return numero(v, 2);
}
function deTexto(c, texto) {
  const n = leerNumero(String(texto).replace(/[−–]/g, '-').replace(/^\s*\+/, ''));
  if (n === null) return null;
  if (c.tipo === 'factor') return Math.round((1 + n / 100) * 10000) / 10000;
  if (c.tipo === 'pct') return Math.round(n * 100) / 10000;
  return n;
}
function textoLimite(c) {
  if (c.tipo === 'factor') return `Entre −${Math.round((1 - LIMITES.factor[0]) * 100)} % y +${Math.round((LIMITES.factor[1] - 1) * 100)} %.`;
  if (c.tipo === 'pct') return 'Entre 0 y 100 %.';
  return `De ${eurosWeb(LIMITES.euros[0])} a ${eurosWeb(LIMITES.euros[1])}.`;
}

/** Lo guardado sobre los de partida, cifra a cifra (si un día se añade una cifra nueva, sale con la de partida). */
function combinar(precios) {
  const salida = copia(DE_PARTIDA);
  if (precios) {
    for (const c of CAMPOS) {
      const v = leerRuta(precios, c.ruta);
      if (v !== undefined) ponerRuta(salida, c.ruta, copia(v));
    }
  }
  return salida;
}

export async function vistaPreciosWeb() {
  if (!N.configurada()) {
    vista(TITULO, cabecera(), h('p', { class: 'vacio' }, 'La copia en la nube no está preparada en esta web, y los precios de la web se guardan en ella.'));
    return;
  }
  if (!N.activada()) {
    vista(TITULO, cabecera(), h('div', { class: 'vacio' },
      h('p', {}, 'Para cambiar los precios de la web, activa antes la copia en la nube: así se sabe que quien los cambia eres tú.'),
      h('p', {}, h('a', { href: '#/ajustes/nube' }, 'Ir a «Tus aparatos y la nube»'))));
    return;
  }
  vista(TITULO, cabecera(), h('p', { class: 'ayuda', role: 'status' }, 'Trayendo los precios de tu web…'));
  let datos;
  try {
    datos = await N.leerPreciosWeb();
  } catch (e) {
    if (!enEstaPantalla()) return;
    vista(TITULO, cabecera(),
      h('div', { class: 'vacio', role: 'alert' },
        h('p', {}, `No se han podido traer los precios: ${textoError(e)}`),
        h('p', {}, 'Para cambiarlos hace falta conexión.')),
      h('div', { class: 'botones' }, h('button', { type: 'button', class: 'btn btn-sec', onclick: () => vistaPreciosWeb() }, 'Volver a intentarlo')));
    return;
  }
  if (enEstaPantalla()) formulario(datos || {});
}

function formulario({ precios, actualizado }) {
  const valores = combinar(precios);
  const entradas = [];   // { c, els: [input…], err }
  // La web solo enseña el «desde» (el mínimo de cada rango); el máximo se guarda tal cual, y nunca por debajo del mínimo.
  const maximos = new Map(CAMPOS.filter((c) => c.tipo === 'rango').map((c) => [c.ruta, leerRuta(valores, c.ruta)[1]]));
  const estado = h('p', { class: 'ayuda estado-precios', role: 'status' });
  const listaEjemplos = h('ul', { class: 'ejemplos-web', role: 'list' });
  let reloj = 0;

  function fila(c) {
    const v = leerRuta(valores, c.ruta);
    const err = h('p', { class: 'campo-error', id: uid('pwe') });
    const entrada = (etiqueta, valor, sufijo) => {
      const id = uid('pw');
      const el = h('input', { id, type: 'text', inputmode: 'decimal', autocomplete: 'off', class: 'num', 'aria-describedby': err.id });
      el.value = aTexto(c, valor);
      el.addEventListener('input', () => { el.removeAttribute('aria-invalid'); err.textContent = ''; huboCambio(); });
      el.addEventListener('blur', () => { const n = deTexto(c, el.value); if (n !== null) el.value = aTexto(c, n); });
      const nodo = h('div', { class: 'campo' }, h('label', { for: id }, etiqueta),
        h('span', { class: 'con-sufijo' }, el, h('span', { class: 'sufijo', 'aria-hidden': 'true' }, sufijo)));
      return { el, nodo };
    };
    const partes = c.tipo === 'rango'
      ? [entrada('Desde', v[0], c.unidad)]
      : [entrada(c.tipo === 'desde' ? 'Desde' : c.tipo === 'factor' ? 'Diferencia' : 'Suma', v, c.tipo === 'desde' ? c.unidad : '%')];
    entradas.push({ c, els: partes.map((p) => p.el), err });
    return h('fieldset', { class: 'precio-web' },
      h('legend', {}, h('strong', {}, c.nombre), c.detalle ? h('span', {}, c.detalle) : null),
      h('div', { class: 'precio-web-cifras' }, partes.map((p) => p.nodo)),
      err);
  }

  /** Lee todo el formulario. → { precios } limpio, o { errores: [{ el, err, texto }] }. */
  function leer() {
    const doc = copia(DE_PARTIDA);
    const errores = [];
    for (const { c, els, err } of entradas) {
      const ns = els.map((el) => deTexto(c, el.value));
      const vacio = ns.findIndex((n) => n === null);
      if (vacio >= 0) { errores.push({ el: els[vacio], err, texto: 'Escribe una cifra.' }); continue; }
      ponerRuta(doc, c.ruta, c.tipo === 'rango' ? [ns[0], Math.max(ns[0], maximos.get(c.ruta) ?? ns[0])] : ns[0]);
    }
    if (errores.length) return { errores };
    const v = validar(doc);
    if (v.error) {
      const e = entradas.find((x) => x.c.ruta === v.campo) || entradas[0];
      return { errores: [{ el: e.els[0], err: e.err, texto: textoLimite(e.c) }] };
    }
    return { precios: v.precios, errores: [] };
  }

  function pintarEjemplos() {
    const { precios: p } = leer();
    listaEjemplos.replaceChildren(...(p
      ? ejemplos(p).map(([texto, cifra]) => h('li', {}, h('span', {}, texto), h('b', {}, 'desde ' + eurosWeb(cifra))))
      : [h('li', {}, h('span', {}, 'Revisa las cifras marcadas para ver los ejemplos.'))]));
  }
  function pintarEstado(fecha) {
    estado.textContent = fecha
      ? `Publicados por última vez el ${fechaDe(fecha)} a las ${horaDe(fecha)}.`
      : 'Todavía no los has cambiado: tu web enseña los de partida.';
  }
  function huboCambio() {
    estado.textContent = 'Tienes cambios sin publicar.';
    clearTimeout(reloj);
    reloj = setTimeout(pintarEjemplos, 250);
  }
  function limpiarErrores() {
    for (const { els, err } of entradas) { els.forEach((el) => el.removeAttribute('aria-invalid')); err.textContent = ''; }
  }

  const publicar = h('button', { type: 'submit', class: 'btn btn-pri' }, 'Publicar en la web');
  async function alPublicar(e) {
    e.preventDefault();
    limpiarErrores();
    const { precios: p, errores } = leer();
    if (errores.length) {
      for (const x of errores) { x.el.setAttribute('aria-invalid', 'true'); x.err.textContent = x.texto; }
      errores[0].el.focus();
      avisar('Revisa las cifras marcadas: así no se pueden publicar.', { error: true });
      return;
    }
    publicar.disabled = true;
    estado.textContent = 'Publicando…';
    try {
      const r = await N.guardarPreciosWeb(p);
      pintarEstado(r.actualizado);
      avisar('Precios publicados. Tu web los enseña en un minuto, como mucho.');
    } catch (err) {
      estado.textContent = `No se han publicado: ${textoError(err)}`;
      avisar(`No se han podido publicar: ${textoError(err)}`, { error: true });
    } finally {
      publicar.disabled = false;
    }
  }

  async function ponerLosDePartida() {
    const si = await confirmar({
      titulo: '¿Poner los precios de partida?',
      texto: 'Se escriben aquí los precios con los que empezó la web. No llegan a la web hasta que pulses «Publicar en la web».',
      si: 'Sí, ponerlos'
    });
    if (!si) return;
    for (const { c, els } of entradas) {
      const v = leerRuta(DE_PARTIDA, c.ruta);
      if (c.tipo === 'rango') { els[0].value = aTexto(c, v[0]); maximos.set(c.ruta, v[1]); } else els[0].value = aTexto(c, v);
    }
    limpiarErrores();
    huboCambio();
    anunciar('Puestos los precios de partida. Pulsa «Publicar en la web» para que salgan en tu web.');
  }

  const ayudaGrupo = {
    piscinas: 'El diseñador de piscinas multiplica los m² de lámina de agua por el precio del m² y suma los extras que se elijan.',
    reformas: 'Las calculadoras suman la parte fija y los m² por su precio, y aplican la calidad elegida.',
    calidades: 'Cuánto cambia el precio de una reforma si la eligen con calidades básicas o altas (las medias son la base).'
  };
  vista(TITULO, cabecera(),
    h('form', { class: 'form-precios-web', novalidate: true, onsubmit: alPublicar },
      GRUPOS.map((g) => h('section', { class: 'bloque', 'aria-labelledby': `pw-${g.id}-t` },
        h('h2', { id: `pw-${g.id}-t` }, g.titulo),
        h('p', { class: 'ayuda' }, ayudaGrupo[g.id]),
        g.campos.map(fila))),
      h('section', { class: 'bloque', 'aria-labelledby': 'pw-ej-t' },
        h('h2', { id: 'pw-ej-t' }, 'Así salen en tu web'),
        listaEjemplos,
        h('p', { class: 'ayuda' }, 'Sin IVA y redondeado a centenas, como en la web.')),
      h('div', { class: 'botones' },
        publicar,
        h('a', { class: 'btn btn-sec', href: WEB, target: '_blank', rel: 'noopener' }, 'Ver la web'),
        h('button', { type: 'button', class: 'btn btn-ter', onclick: ponerLosDePartida }, 'Volver a los de partida')),
      estado));
  pintarEstado(actualizado);
  pintarEjemplos();
}
