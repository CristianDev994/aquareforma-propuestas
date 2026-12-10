// Presupuestos de Aquareforma: lista, editor, ajustes y PDF. Todo se guarda en este navegador: nada sale
// del dispositivo salvo el PDF que Diego decida compartir.
import * as D from './datos.js';
import { PLANTILLAS, pagosPiscina } from './plantillas.js';
import { totales, pagos as calcPagos, importe, IVA, piscina } from './calculos.js';
import { euros, numero, leerNumero, fechaCorta, sumarDias, hoyISO, telefonoWhatsApp, nombreArchivo, resumen } from './formato.js';

const $ = (s, r = document) => r.querySelector(s);
const principal = $('#principal');
const ESTADOS = { borrador: 'Borrador', enviado: 'Enviado', aceptado: 'Aceptado', rechazado: 'Rechazado' };
const UNIDADES = ['ud', 'm²', 'm³', 'm', 'kg', 'l', 'sacos', 'kits', 'barras', 'tubos', 'rollos', 'h', 'días', 'partida'];

let ajustes = null;
let actual = null;          // presupuesto abierto en el editor
let temporizador = 0;       // guardado diferido
let pendiente = false;
let pdf = null;             // { blob, url, nombre, version } del último PDF preparado
let version = 0;            // sube con cada cambio: el PDF se rehace si no coincide
let pdfMod = null;

/* ───────────── Utilidades de DOM ───────────── */
function h(tag, attrs, ...hijos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of hijos.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
let contadorIds = 0;
const uid = (pref) => `${pref}-${++contadorIds}`;

function autoAlto(t) {
  const ajustar = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
  t.addEventListener('input', ajustar);
  requestAnimationFrame(ajustar);
  return t;
}

function anunciar(msg) {
  const r = $('#aviso');
  r.textContent = '';
  setTimeout(() => { r.textContent = msg; }, 30);
}

function marcarNav(ruta) {
  document.querySelectorAll('.nav a').forEach((a) => {
    const activa = (ruta === 'ajustes') === (a.getAttribute('href') === '#/ajustes');
    if (activa) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

let primeraVista = true;
function vista(tituloPagina, ...contenido) {
  document.title = `${tituloPagina} · Presupuestos · Aquareforma`;
  principal.replaceChildren(...contenido.flat());
  const h1 = principal.querySelector('h1');
  // Al cambiar de pantalla, el foco va al título (el lector de pantalla la anuncia);
  // al abrir la página no se mueve, para que el tabulador empiece por «Saltar al contenido».
  if (h1) { h1.setAttribute('tabindex', '-1'); if (!primeraVista) h1.focus({ preventScroll: true }); }
  primeraVista = false;
  window.scrollTo(0, 0);
}

function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: nombre });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ───────────── Guardado ───────────── */
function estadoGuardado(txt, error = false) {
  const e = $('#guardado');
  if (!e) return;
  e.textContent = txt;
  e.classList.toggle('es-error', error);
}

function cambiado() {
  if (!actual) return;
  pendiente = true;
  version++;
  estadoGuardado('Guardando…');
  clearTimeout(temporizador);
  temporizador = setTimeout(guardarPendiente, 450);
  actualizarTotales();
}

async function guardarPendiente() {
  clearTimeout(temporizador);
  if (!pendiente || !actual) return;
  pendiente = false;
  try {
    await D.guardar(actual);
    estadoGuardado('Guardado en este dispositivo');
  } catch (e) {
    pendiente = true;
    estadoGuardado('No se ha podido guardar: ' + (e?.message || e) + '. Haz una copia de seguridad.', true);
  }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') guardarPendiente(); });
window.addEventListener('pagehide', () => { guardarPendiente(); });

/* ───────────── Rutas ───────────── */
async function ir() {
  await guardarPendiente();
  const ruta = location.hash.replace(/^#\/?/, '');
  marcarNav(ruta);
  try {
    if (ruta.startsWith('p/')) return await vistaEditor(decodeURIComponent(ruta.slice(2)));
    if (ruta === 'nuevo') return vistaNuevo();
    if (ruta === 'ajustes') return vistaAjustes();
    return await vistaLista();
  } catch (e) {
    console.error(e);
    vista('Error', h('h1', {}, 'Algo ha fallado'), h('p', {}, String(e?.message || e)), h('p', {}, h('a', { href: '#/' }, 'Volver a la lista')));
  }
}

/* ───────────── Lista ───────────── */
async function vistaLista() {
  actual = null;
  const lista = await D.listar();
  const buscar = h('input', { type: 'search', id: 'buscar', placeholder: 'Cliente, obra o número', autocomplete: 'off' });
  const filtro = h('select', { id: 'filtro' }, h('option', { value: '' }, 'Todos'),
    Object.entries(ESTADOS).map(([k, v]) => h('option', { value: k }, v)));
  const ul = h('ul', { class: 'lista', role: 'list' });
  const cuenta = h('p', { class: 'cuenta', role: 'status' });

  const pintar = () => {
    const q = buscar.value.trim().toLowerCase();
    const est = filtro.value;
    const vistos = lista.filter((p) => (!est || p.estado === est) &&
      (!q || [p.numero, p.titulo, p.cliente?.nombre, p.cliente?.poblacion].join(' ').toLowerCase().includes(q)));
    ul.replaceChildren(...vistos.map(tarjeta));
    cuenta.textContent = vistos.length === lista.length ? `${lista.length} ${lista.length === 1 ? 'presupuesto' : 'presupuestos'}` : `${vistos.length} de ${lista.length}`;
  };
  buscar.addEventListener('input', pintar);
  filtro.addEventListener('change', pintar);

  function tarjeta(p) {
    const t = totales(p);
    return h('li', { class: 'tarjeta' },
      h('a', { class: 'tarjeta-enlace', href: '#/p/' + encodeURIComponent(p.id) },
        h('span', { class: 'tarjeta-arriba' },
          h('span', { class: 'tarjeta-num' }, `Nº ${p.numero || '—'}`),
          h('span', { class: `estado estado-${p.estado}` }, ESTADOS[p.estado] || p.estado)),
        h('strong', { class: 'tarjeta-cliente' }, p.cliente?.nombre || 'Sin cliente'),
        h('span', { class: 'tarjeta-titulo' }, p.titulo || resumen(p.obra?.descripcion) || 'Sin título'),
        h('span', { class: 'tarjeta-pie' }, `${fechaCorta(p.fecha)} · ${euros(t.total)}${t.modo === 'aparte' ? ' + IVA' : ''}`)),
      h('div', { class: 'tarjeta-acciones' },
        h('button', { type: 'button', class: 'btn btn-ter', onclick: () => duplicar(p) }, 'Duplicar', h('span', { class: 'vh' }, ` el nº ${p.numero}`)),
        h('button', { type: 'button', class: 'btn btn-ter btn-peligro', onclick: () => borrarPresupuesto(p) }, 'Borrar', h('span', { class: 'vh' }, ` el nº ${p.numero}`))));
  }

  const vacio = h('div', { class: 'vacio' },
    h('p', {}, 'Todavía no hay presupuestos.'),
    h('p', {}, 'Empieza con «Nuevo presupuesto»: eliges una plantilla (piscina nueva, reforma de baño…) y la adaptas a lo que quiere el cliente.'));

  vista('Presupuestos',
    h('div', { class: 'cabeza-vista' },
      h('h1', {}, 'Presupuestos'),
      h('a', { class: 'btn btn-pri', href: '#/nuevo' }, 'Nuevo presupuesto')),
    avisoCopia(lista),
    lista.length
      ? [h('div', { class: 'filtros' },
          h('div', { class: 'campo' }, h('label', { for: 'buscar' }, 'Buscar'), buscar),
          h('div', { class: 'campo' }, h('label', { for: 'filtro' }, 'Estado'), filtro)),
        cuenta, ul]
      : vacio,
    seccionCopia(),
    h('p', { class: 'nota' }, 'Los presupuestos se guardan solo en este dispositivo y en este navegador: no se envían a ningún sitio. Para pasarlos a otro móvil u ordenador, o por si acaso, guarda una copia de seguridad de vez en cuando.'));
  if (lista.length) pintar();
}

/* ───────────── Copia de seguridad ───────────── */
// La fecha de la última copia y la del «Ahora no» se quedan en este navegador: no viajan en la copia.
const CLAVE_COPIA = 'aqf-presupuestos-ultima-copia';
const CLAVE_APLAZADA = 'aqf-presupuestos-copia-aplazada';
const DIA = 86400000;
const leerLS = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
const escribirLS = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin más */ } };

/** «2026-12-10T08:15:00.000Z» → «10/12/2026», con la fecha de aquí. */
function fechaDe(isoCompleta) {
  const d = new Date(isoCompleta);
  if (Number.isNaN(d.getTime())) return '';
  return fechaCorta(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
}

async function guardarCopia() {
  const datos = await D.exportarTodo();
  const nombre = `presupuestos-aquareforma-${hoyISO()}.json`;
  descargar(new Blob([JSON.stringify(datos)], { type: 'application/json' }), nombre);
  escribirLS(CLAVE_COPIA, datos.exportado);
  anunciar(`Copia de seguridad guardada: ${nombre}.`);
}

/**
 * Aviso para guardar una copia: los presupuestos solo están en este dispositivo. Sale si hay cambios sin copia
 * y, o bien nunca se ha guardado ninguna (con tres presupuestos o con el primero de hace dos semanas),
 * o bien la última es de hace un mes o más. «Ahora no» lo calla una semana.
 */
function avisoCopia(lista) {
  const ahora = Date.now();
  if (!lista.length || Number(leerLS(CLAVE_APLAZADA)) > ahora) return null;
  const ultima = leerLS(CLAVE_COPIA);
  const cambiados = lista.filter((p) => !ultima || String(p.actualizado || '') > ultima).length;
  if (!cambiados) return null;
  if (ultima) {
    if (ahora - (Date.parse(ultima) || 0) < 30 * DIA) return null;
  } else {
    const primero = Math.min(...lista.map((p) => Date.parse(p.creado || p.actualizado || '') || ahora));
    if (lista.length < 3 && ahora - primero < 14 * DIA) return null;
  }
  const cuando = ultima
    ? `La última copia es del ${fechaDe(ultima)} y desde entonces ${cambiados === 1 ? 'ha cambiado 1 presupuesto' : `han cambiado ${cambiados} presupuestos`}.`
    : 'Todavía no has guardado ninguna.';
  const cerrar = () => { aviso.remove(); $('#principal h1')?.focus({ preventScroll: true }); };
  const aviso = h('section', { class: 'aviso-copia', id: 'aviso-copia', 'aria-labelledby': 'aviso-copia-t' },
    h('h2', { id: 'aviso-copia-t' }, 'Guarda una copia de tus presupuestos'),
    h('p', {}, `Solo están en este dispositivo: si se pierde o se borran los datos del navegador, se pierden con él. ${cuando}`),
    h('div', { class: 'botones' },
      h('button', { type: 'button', class: 'btn btn-pri', onclick: async () => { await guardarCopia(); cerrar(); } }, 'Guardar copia ahora'),
      h('button', { type: 'button', class: 'btn btn-ter', onclick: () => { escribirLS(CLAVE_APLAZADA, String(ahora + 7 * DIA)); cerrar(); } }, 'Ahora no')));
  return aviso;
}

function seccionCopia() {
  const entrada = h('input', { type: 'file', accept: 'application/json,.json', class: 'vh', id: 'copia-archivo', tabindex: '-1' });
  entrada.addEventListener('change', async () => {
    const f = entrada.files?.[0];
    if (!f) return;
    try {
      const datos = JSON.parse(await f.text());
      const r = await D.importarTodo(datos);
      // Lo recuperado ya está en ese archivo: cuenta como copia si es más reciente que la última de aquí.
      if (typeof datos.exportado === 'string' && datos.exportado > leerLS(CLAVE_COPIA)) escribirLS(CLAVE_COPIA, datos.exportado);
      ajustes = await D.leerAjustes();
      anunciar(`Copia recuperada: ${r.nuevos} nuevos y ${r.actualizados} actualizados.`);
      await vistaLista();
    } catch (e) {
      alert('No se ha podido recuperar la copia: ' + (e?.message || e));
    } finally { entrada.value = ''; }
  });
  return h('section', { class: 'copia', 'aria-labelledby': 'copia-t' },
    h('h2', { id: 'copia-t' }, 'Copia de seguridad'),
    h('p', {}, 'Un archivo con todos los presupuestos y los ajustes (logo y firma incluidos).'),
    h('div', { class: 'botones' },
      h('button', { type: 'button', class: 'btn btn-sec', onclick: async () => {
        await guardarCopia();
        $('#aviso-copia')?.remove();
      } }, 'Guardar copia'),
      h('button', { type: 'button', class: 'btn btn-sec', onclick: () => entrada.click() }, 'Recuperar una copia'),
      entrada));
}

async function duplicar(p) {
  await guardarPendiente();
  const copia = JSON.parse(JSON.stringify(p));
  copia.id = D.nuevoId();
  copia.fecha = hoyISO();
  copia.estado = 'borrador';
  copia.creado = new Date().toISOString();
  copia.numero = await D.siguienteNumero(ajustes, copia.fecha);
  for (const k of ['trabajos', 'materiales', 'opcionales', 'pagos', 'imagenes']) (copia[k] || []).forEach((x) => { x.id = D.nuevoId('i'); });
  await D.guardar(copia);
  anunciar(`Copia creada: nº ${copia.numero}.`);
  location.hash = '#/p/' + encodeURIComponent(copia.id);
}

async function borrarPresupuesto(p) {
  if (!confirm(`¿Borrar el presupuesto nº ${p.numero}${p.cliente?.nombre ? ' de ' + p.cliente.nombre : ''}? No se puede deshacer.`)) return;
  if (actual && actual.id === p.id) { pendiente = false; clearTimeout(temporizador); actual = null; }
  await D.borrar(p.id);
  anunciar(`Presupuesto nº ${p.numero} borrado.`);
  if (location.hash === '#/' || location.hash === '' || location.hash === '#') await vistaLista();
  else location.hash = '#/';
}

/* ───────────── Nuevo ───────────── */
function vistaNuevo() {
  actual = null;
  vista('Nuevo presupuesto',
    h('p', { class: 'migas' }, h('a', { href: '#/' }, 'Presupuestos')),
    h('h1', {}, 'Nuevo presupuesto'),
    h('p', { class: 'intro' }, 'Elige una plantilla. Trae los trabajos y materiales de siempre, sin cantidades ni precios: los ajustas a lo que quiere el cliente.'),
    h('ul', { class: 'plantillas', role: 'list' },
      PLANTILLAS.map((pl) => h('li', {},
        h('button', { type: 'button', class: 'plantilla', onclick: () => crear(pl) },
          h('strong', {}, pl.nombre), h('span', {}, pl.resumen))))));
}

async function crear(pl) {
  const p = D.presupuestoVacio(ajustes);
  const datos = pl.crear();
  p.plantilla = pl.id;
  p.titulo = datos.titulo || '';
  p.obra = { ...p.obra, ...(datos.obra || {}) };
  p.trabajos = datos.trabajos || [];
  p.materiales = datos.materiales || [];
  p.pagos = datos.pagos || [];
  p.numero = await D.siguienteNumero(ajustes, p.fecha);
  await D.guardar(p);
  D.pedirPersistencia();
  location.hash = '#/p/' + encodeURIComponent(p.id);
}

/* ───────────── Editor ───────────── */
const leerRuta = (o, ruta) => ruta.split('.').reduce((x, k) => (x == null ? x : x[k]), o);
function ponerRuta(o, ruta, v) {
  const ks = ruta.split('.');
  let x = o;
  ks.slice(0, -1).forEach((k) => { if (x[k] == null || typeof x[k] !== 'object') x[k] = {}; x = x[k]; });
  x[ks[ks.length - 1]] = v;
}

/** Campo de texto ligado a una ruta del objeto (presupuesto o ajustes). */
function campo(obj, ruta, etiqueta, { tipo = 'text', ayuda = '', filas = 0, auto = '', ancho = '', alCambiar = cambiado, ...extra } = {}) {
  const id = uid('c');
  const idA = ayuda ? id + '-a' : null;
  const el = filas
    ? autoAlto(h('textarea', { id, rows: filas, 'aria-describedby': idA, ...extra }))
    : h('input', { id, type: tipo, autocomplete: auto || 'off', 'aria-describedby': idA, ...extra });
  el.value = leerRuta(obj, ruta) ?? '';
  el.addEventListener('input', () => { ponerRuta(obj, ruta, el.value); alCambiar(); });
  return h('div', { class: 'campo' + (ancho ? ' campo-' + ancho : '') }, h('label', { for: id }, etiqueta), el,
    ayuda && h('p', { class: 'ayuda', id: idA }, ayuda));
}

/** Campo numérico a la española («1.250,5»). Guarda un número o null. */
function campoNum(obj, ruta, etiqueta, { ayuda = '', sufijo = '', dec = 2, ancho = '', alCambiar = cambiado, min = null } = {}) {
  const id = uid('n');
  const idA = ayuda ? id + '-a' : null;
  const el = h('input', { id, type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-describedby': idA, class: 'num' });
  el.value = numero(leerRuta(obj, ruta), dec);
  el.addEventListener('input', () => {
    let v = leerNumero(el.value);
    if (v !== null && min !== null && v < min) v = min;
    ponerRuta(obj, ruta, v);
    el.toggleAttribute('aria-invalid', el.value.trim() !== '' && leerNumero(el.value) === null);
    alCambiar();
  });
  el.addEventListener('blur', () => { if (leerNumero(el.value) !== null) el.value = numero(leerNumero(el.value), dec); });
  return h('div', { class: 'campo' + (ancho ? ' campo-' + ancho : '') },
    h('label', { for: id }, etiqueta),
    sufijo ? h('span', { class: 'con-sufijo' }, el, h('span', { class: 'sufijo', 'aria-hidden': 'true' }, sufijo)) : el,
    ayuda && h('p', { class: 'ayuda', id: idA }, ayuda));
}

function seccion(id, titulo, ...contenido) {
  return h('section', { class: 'bloque', id, 'aria-labelledby': id + '-t' }, h('h2', { id: id + '-t' }, titulo), ...contenido);
}

async function vistaEditor(id) {
  const p = await D.leer(id);
  if (!p) {
    vista('No encontrado', h('h1', {}, 'No encuentro ese presupuesto'), h('p', {}, h('a', { href: '#/' }, 'Volver a la lista')));
    return;
  }
  actual = p;
  version++;
  for (const k of ['trabajos', 'materiales', 'opcionales', 'pagos', 'imagenes']) if (!Array.isArray(actual[k])) actual[k] = [];
  actual.cliente = actual.cliente || {};
  actual.obra = actual.obra || {};
  pintarEditor();
  cargarPdfMod().catch(() => {});
}

function pintarEditor({ foco = null } = {}) {
  const p = actual;
  const y = window.scrollY;
  const estado = h('select', { id: 'estado' }, Object.entries(ESTADOS).map(([k, v]) => h('option', { value: k }, v)));
  estado.value = p.estado || 'borrador';
  estado.addEventListener('change', () => { p.estado = estado.value; cambiado(); });

  const cerrado = p.modoPrecio === 'cerrado';
  const radioModo = (valor, texto, ayuda) => {
    const idr = 'modo-' + valor;
    const r = h('input', { type: 'radio', name: 'modo', id: idr, value: valor, checked: p.modoPrecio === valor });
    r.addEventListener('change', () => { if (r.checked) { p.modoPrecio = valor; cambiado(); pintarEditor({ foco: idr }); } });
    return h('div', { class: 'opcion' }, r, h('label', { for: idr }, h('strong', {}, texto), h('span', {}, ayuda)));
  };

  const ivaSel = h('select', { id: 'iva' }, Object.entries(IVA).map(([k, v]) => h('option', { value: k }, v.etiqueta)));
  ivaSel.value = IVA[p.iva] ? p.iva : 'sumar21';
  ivaSel.addEventListener('change', () => { p.iva = ivaSel.value; cambiado(); });

  vista(`Nº ${p.numero || ''}`,
    h('p', { class: 'migas' }, h('a', { href: '#/' }, 'Presupuestos')),
    h('div', { class: 'cabeza-vista' },
      h('h1', {}, `${ajustes.tituloDoc || 'Presupuesto'} nº ${p.numero || '—'}`),
      h('p', { id: 'guardado', class: 'guardado', role: 'status' }, 'Guardado en este dispositivo')),
    h('div', { class: 'rejilla rejilla-4 datos-doc' },
      campo(p, 'numero', 'Número', { alCambiar: () => { cambiado(); const t = principal.querySelector('h1'); if (t) t.textContent = `${ajustes.tituloDoc || 'Presupuesto'} nº ${p.numero || '—'}`; } }),
      h('div', { class: 'campo' }, h('label', { for: 'estado' }, 'Estado'), estado),
      campo(p, 'fecha', 'Fecha', { tipo: 'date' }),
      campoNum(p, 'validez', 'Válido (días)', { dec: 0, min: 0 })),

    seccion('s-cliente', 'Cliente',
      h('div', { class: 'rejilla' },
        campo(p, 'cliente.nombre', 'Nombre y apellidos (o empresa)', { auto: 'off', ancho: 'doble' }),
        campo(p, 'cliente.documento', 'DNI, NIE o CIF'),
        campo(p, 'cliente.telefono', 'Teléfono', { tipo: 'tel', inputmode: 'tel' }),
        campo(p, 'cliente.email', 'Correo', { tipo: 'email', inputmode: 'email' }),
        campo(p, 'cliente.direccion', 'Dirección de la obra', { ancho: 'doble' }),
        campo(p, 'cliente.poblacion', 'Población'))),

    seccion('s-obra', 'Obra',
      h('div', { class: 'rejilla' },
        campo(p, 'titulo', 'Título', { ancho: 'entero', ayuda: 'Una línea: «Construcción de piscina de 6 × 3 m», «Reforma de baño».' }),
        campo(p, 'obra.descripcion', 'Descripción', { filas: 3, ancho: 'entero' }),
        campo(p, 'obra.comienzo', 'Comienzo previsto', { placeholder: '11/01/2027 o enero de 2027' }),
        campo(p, 'obra.plazo', 'Tiempo estimado', { placeholder: 'Un mes, 6 semanas…' }),
        campo(p, 'obra.entrega', 'Entrega estimada', { placeholder: '15/02/2027' })),
      h('button', { type: 'button', class: 'btn btn-sec', id: 'btn-calc', onclick: abrirCalculadora }, 'Calculadora de medidas de piscina')),

    seccion('s-trabajos', 'Precio y trabajos incluidos',
      h('fieldset', { class: 'modos' }, h('legend', {}, 'Cómo das el precio'),
        radioModo('cerrado', 'Un precio para toda la obra', 'Los trabajos y materiales salen como incluidos, sin precio cada uno.'),
        radioModo('partidas', 'Precio por partidas', 'Cantidad × precio de cada trabajo o material; el total es la suma.')),
      cerrado ? campoNum(p, 'precioCerrado', 'Precio de la obra, sin IVA', { sufijo: '€', ancho: 'medio' }) : null,
      listaPartidas('trabajos', { nombre: 'Trabajo', anadir: 'Añadir trabajo', conPrecio: !cerrado, cantPlegable: cerrado })),

    seccion('s-materiales', 'Materiales y metraje',
      h('p', { class: 'ayuda' }, 'Con su cantidad y unidad. Si das un precio para toda la obra, van incluidos.'),
      listaPartidas('materiales', { nombre: 'Material', anadir: 'Añadir material', conPrecio: !cerrado })),

    seccion('s-opcionales', 'Mejoras opcionales que propones',
      h('p', { class: 'ayuda' }, 'Sugerencias para el cliente con su precio, aparte del total: una bomba de calor, una cascada, focos LED… Si las acepta, pásalas al presupuesto.'),
      listaPartidas('opcionales', { nombre: 'Mejora', anadir: 'Añadir mejora', conPrecio: true, sinCantidad: true, pasar: true })),

    seccion('s-total', 'IVA y total',
      h('div', { class: 'campo campo-entero' }, h('label', { for: 'iva' }, 'IVA'), ivaSel,
        h('p', { class: 'ayuda' }, 'A un particular, mejor con el IVA sumado: es lo que va a pagar. El 10 % solo vale en reformas de vivienda que cumplen los requisitos; si dudas, pregunta a tu gestor.')),
      h('dl', { class: 'totales', id: 'totales' })),

    seccion('s-pagos', 'Forma de pago',
      listaPagos()),

    seccion('s-condiciones', 'Garantía y condiciones',
      h('div', { class: 'rejilla' },
        campo(p, 'garantia', 'Garantía', { filas: 2, ancho: 'entero' }),
        campo(p, 'condiciones', 'Condiciones (una por línea)', { filas: 4, ancho: 'entero', ayuda: 'La validez del presupuesto se añade sola al final.' }))),

    seccion('s-imagenes', 'Planos y fotos',
      h('p', { class: 'ayuda' }, 'Salen al final del PDF, en un anexo: el plano a mano de la instalación, una foto del estado actual…'),
      listaImagenes()),

    seccion('s-notas', 'Notas para ti',
      campo(p, 'notas', 'No salen en el PDF', { filas: 3 })),

    h('div', { class: 'acciones-pie' },
      h('button', { type: 'button', class: 'btn btn-sec', onclick: () => duplicar(p) }, 'Duplicar este presupuesto'),
      h('button', { type: 'button', class: 'btn btn-ter btn-peligro', onclick: () => borrarPresupuesto(p) }, 'Borrar este presupuesto')),

    h('div', { class: 'barra-pdf' },
      h('p', { class: 'barra-total' }, h('span', {}, 'Total'), h('strong', { id: 'barra-total' }, '')),
      h('button', { type: 'button', class: 'btn btn-pri', id: 'btn-pdf', onclick: prepararPDF }, 'Preparar PDF')));

  actualizarTotales();
  if (foco) { window.scrollTo(0, y); const f = document.getElementById(foco); if (f) f.focus({ preventScroll: true }); }
}

function actualizarTotales() {
  if (!actual) return;
  const t = totales(actual);
  const dl = $('#totales');
  if (dl) {
    const filas = [];
    if (t.modo === 'aparte') filas.push(['Precio (sin IVA)', euros(t.base)]);
    else {
      filas.push(['Base imponible', euros(t.base)]);
      filas.push([t.modo === 'isp' ? 'IVA (inversión del sujeto pasivo)' : `IVA (${t.tipo} %)`, euros(t.cuota || 0)]);
    }
    const iTotal = filas.push([t.modo === 'aparte' ? 'Total (IVA no incluido)' : 'Total', euros(t.total)]) - 1;
    if (t.opcionales) filas.push(['Mejoras opcionales (aparte, sin IVA)', euros(t.opcionales)]);
    dl.replaceChildren(...filas.map(([k, v], i) => h('div', { class: 'fila' + (i === iTotal ? ' es-total' : '') }, h('dt', {}, k), h('dd', {}, v))));
  }
  const bt = $('#barra-total');
  if (bt) bt.textContent = euros(t.total) + (t.modo === 'aparte' ? ' + IVA' : '');
  pintarSumaPagos();
  document.querySelectorAll('[data-importe]').forEach((o) => {
    const lista = actual[o.dataset.lista] || [];
    const it = lista.find((x) => x.id === o.dataset.importe);
    if (it) { const v = importe(it); o.textContent = v === null ? (o.dataset.lista === 'opcionales' ? 'A consultar' : 'Incluido') : euros(v); }
  });
  document.querySelectorAll('[data-pago]').forEach((o) => {
    const f = calcPagos(actual).filas.find((x) => x.id === o.dataset.pago);
    o.textContent = f ? euros(f.importe) : '';
  });
}

/* Lista de trabajos, materiales u opcionales */
function listaPartidas(clave, { nombre, anadir, conPrecio, sinCantidad = false, pasar = false, cantPlegable = false }) {
  const caja = h('div', { class: 'partidas' });
  /* Con precio cerrado, los trabajos casi nunca llevan cantidad: sus campos se
     esconden mientras estén vacíos y se abren con «Añadir cantidad». */
  const abiertas = new Set();
  const pintar = (focoId = null) => {
    const lista = actual[clave];
    caja.replaceChildren(...lista.map((it, i) => fila(it, i, lista.length)));
    if (!lista.length) caja.append(h('p', { class: 'ayuda vacia' }, `Sin ${nombre.toLowerCase()}s todavía.`));
    if (focoId) document.getElementById(focoId)?.focus();
  };
  const fila = (it, i, n) => {
    const idD = uid('d');
    const desc = autoAlto(h('textarea', { id: idD, rows: 1, class: 'partida-desc' }));
    desc.value = it.desc || '';
    desc.addEventListener('input', () => { it.desc = desc.value; cambiado(); });
    const nums = [];
    const vacia = (it.cant === null || it.cant === undefined || it.cant === '') && !String(it.ud || '').trim();
    const plegada = cantPlegable && vacia && !abiertas.has(it.id);
    if (!sinCantidad && !plegada) {
      nums.push(campoNum(it, 'cant', 'Cantidad', { dec: 3, ancho: 'num' }));
      const idU = uid('u');
      const ud = h('input', { id: idU, type: 'text', list: 'unidades', autocomplete: 'off', class: 'ud' });
      ud.value = it.ud || '';
      ud.addEventListener('input', () => { it.ud = ud.value; cambiado(); });
      ud.addEventListener('blur', () => {
        const v = ud.value.replace(/\bm2\b/g, 'm²').replace(/\bm3\b/g, 'm³');
        if (v !== ud.value) { ud.value = v; it.ud = v; cambiado(); }
      });
      nums.push(h('div', { class: 'campo campo-ud' }, h('label', { for: idU }, 'Unidad'), ud));
    }
    if (conPrecio) {
      nums.push(campoNum(it, 'precio', sinCantidad ? 'Precio sin IVA' : 'Precio por unidad', { sufijo: '€', ancho: 'precio' }));
      const v = importe(it);
      nums.push(h('p', { class: 'importe' }, h('span', {}, sinCantidad ? '' : 'Importe'),
        h('output', { 'data-importe': it.id, 'data-lista': clave }, v === null ? (clave === 'opcionales' ? 'A consultar' : 'Incluido') : euros(v))));
    }
    const mover = (d) => {
      const lista = actual[clave];
      const j = i + d;
      if (j < 0 || j >= lista.length) return;
      [lista[i], lista[j]] = [lista[j], lista[i]];
      cambiado();
      pintar();
      caja.querySelectorAll('.partida')[j]?.querySelector(d < 0 ? '.subir' : '.bajar')?.focus();
    };
    const etiqueta = `${nombre} ${i + 1}`;
    const idL = uid('l');
    return h('div', { class: 'partida' + (nums.length ? '' : ' sin-nums'), role: 'group', 'aria-labelledby': idL },
      h('div', { class: 'partida-cab' },
        h('label', { for: idD, id: idL }, etiqueta),
        h('div', { class: 'partida-acciones' },
        h('button', { type: 'button', class: 'btn-icono subir', disabled: i === 0, 'aria-label': `Subir ${etiqueta.toLowerCase()}`, title: 'Subir', onclick: () => mover(-1) }, '↑'),
        h('button', { type: 'button', class: 'btn-icono bajar', disabled: i === n - 1, 'aria-label': `Bajar ${etiqueta.toLowerCase()}`, title: 'Bajar', onclick: () => mover(1) }, '↓'),
        h('button', { type: 'button', class: 'btn-icono quitar', 'aria-label': `Quitar ${etiqueta.toLowerCase()}`, title: 'Quitar', onclick: () => {
          actual[clave].splice(i, 1);
          cambiado();
          pintar();
          anunciar(`${etiqueta} quitado.`);
          const filas = caja.querySelectorAll('.partida');
          (filas[Math.min(i, filas.length - 1)]?.querySelector('textarea') || caja.parentElement.querySelector('.btn-anadir'))?.focus();
        } }, '✕'))),
      desc,
      nums.length ? h('div', { class: 'partida-nums' }, nums) : null,
      plegada ? h('button', { type: 'button', class: 'btn btn-ter btn-cant', 'aria-label': `Añadir cantidad a ${etiqueta.toLowerCase()}`, onclick: () => {
        abiertas.add(it.id);
        pintar();
        caja.querySelectorAll('.partida')[i]?.querySelector('.partida-nums input')?.focus();
      } }, 'Añadir cantidad') : null,
      pasar ? h('button', { type: 'button', class: 'btn btn-ter btn-pasar', onclick: () => pasarAlPresupuesto(it, pintar) }, 'Pasar al presupuesto') : null);
  };
  pintar();
  const boton = h('button', { type: 'button', class: 'btn btn-sec btn-anadir', onclick: () => {
    actual[clave].push({ id: D.nuevoId('i'), desc: '', cant: null, ud: '', precio: null });
    cambiado();
    pintar();
    const ultimas = caja.querySelectorAll('.partida-desc');
    ultimas[ultimas.length - 1]?.focus();
  } }, anadir);
  return h('div', {}, caja, boton);
}

function pasarAlPresupuesto(it, repintarOpcionales) {
  const p = actual;
  p.opcionales = p.opcionales.filter((x) => x !== it);
  const nuevo = { id: D.nuevoId('i'), desc: it.desc, cant: null, ud: '', precio: it.precio ?? null };
  p.trabajos.push(nuevo);
  let msg = `«${resumen(it.desc, 40)}» pasa a los trabajos incluidos.`;
  if (p.modoPrecio === 'cerrado' && it.precio) {
    p.precioCerrado = Math.round(((Number(p.precioCerrado) || 0) + Number(it.precio)) * 100) / 100;
    msg += ` Su precio se suma al de la obra: ${euros(p.precioCerrado)} sin IVA.`;
  }
  cambiado();
  pintarEditor();
  anunciar(msg);
  document.getElementById('s-opcionales')?.scrollIntoView({ block: 'start' });
}

/* Forma de pago */
let pintarSumaPagos = () => {};
function listaPagos() {
  const caja = h('div', { class: 'pagos' });
  const suma = h('p', { class: 'suma-pagos', role: 'status' });
  pintarSumaPagos = () => {
    if (!actual) return;
    const r = calcPagos(actual);
    if (!r.filas.length) { suma.textContent = ''; suma.className = 'suma-pagos'; return; }
    suma.textContent = r.cuadra ? 'Los pagos suman el 100 %.' : `Los pagos suman el ${numero(r.suma)} %: tienen que sumar el 100 %.`;
    suma.className = 'suma-pagos' + (r.cuadra ? '' : ' es-error');
  };
  const pintar = () => {
    caja.replaceChildren(...actual.pagos.map((x, i) => {
      const etiqueta = `Pago ${i + 1}`;
      const idL = uid('l');
      return h('div', { class: 'pago', role: 'group', 'aria-labelledby': idL },
        h('div', { class: 'partida-cab' },
          h('span', { class: 'etq', id: idL }, etiqueta),
          h('div', { class: 'partida-acciones' },
            h('button', { type: 'button', class: 'btn-icono quitar', 'aria-label': `Quitar ${etiqueta.toLowerCase()}`, title: 'Quitar', onclick: () => {
              actual.pagos.splice(i, 1); cambiado(); pintar();
            } }, '✕'))),
        h('div', { class: 'pago-cuerpo' },
          h('div', { class: 'partida-nums' },
            campoNum(x, 'pct', 'Porcentaje', { sufijo: '%', ancho: 'pct' }),
            h('p', { class: 'importe' }, h('span', {}, 'Importe'), h('output', { 'data-pago': x.id }, ''))),
          campo(x, 'desc', 'Cuándo se paga', { filas: 1, ancho: 'cuando' })));
    }));
    if (!actual.pagos.length) caja.append(h('p', { class: 'ayuda vacia' }, 'Sin forma de pago. Añade los pagos o usa la de piscina por fases.'));
    actualizarTotales();
  };
  pintar();
  return h('div', {}, caja, suma,
    h('div', { class: 'botones' },
      h('button', { type: 'button', class: 'btn btn-sec', onclick: () => { actual.pagos.push({ id: D.nuevoId('f'), pct: null, desc: '' }); cambiado(); pintar(); [...caja.querySelectorAll('.pago input.num')].pop()?.focus(); } }, 'Añadir pago'),
      h('button', { type: 'button', class: 'btn btn-sec', onclick: () => {
        if (actual.pagos.length && !confirm('¿Cambiar la forma de pago por la de piscina por fases (20, 30, 30, 10 y 10 %)?')) return;
        actual.pagos = pagosPiscina(); cambiado(); pintar();
      } }, 'Pagos por fases de piscina')));
}

/* Planos y fotos */
function listaImagenes() {
  const caja = h('div', { class: 'imagenes' });
  const entrada = h('input', { type: 'file', accept: 'image/*', multiple: true, id: 'imagenes-archivo', class: 'vh', tabindex: '-1' });
  const pintar = () => {
    caja.replaceChildren(...actual.imagenes.map((im, i) => h('figure', { class: 'imagen' },
      h('img', { src: im.src, alt: im.pie ? im.pie : `Imagen ${i + 1} del anexo`, loading: 'lazy' }),
      h('figcaption', {},
        campo(im, 'pie', `Pie de la imagen ${i + 1}`, { placeholder: 'Plano de la instalación…' }),
        h('button', { type: 'button', class: 'btn btn-ter btn-peligro', onclick: () => { actual.imagenes.splice(i, 1); cambiado(); pintar(); } }, 'Quitar imagen')))));
  };
  entrada.addEventListener('change', async () => {
    const archivos = [...(entrada.files || [])];
    entrada.value = '';
    for (const f of archivos) {
      try { actual.imagenes.push({ id: D.nuevoId('m'), src: await leerImagen(f, { max: 1600, formato: 'image/jpeg', calidad: 0.82, fondo: '#ffffff' }), pie: '' }); }
      catch (e) { alert(`No he podido leer «${f.name}». Prueba con una foto en JPG o PNG.`); }
    }
    cambiado();
    pintar();
  });
  pintar();
  return h('div', {}, caja, entrada, h('button', { type: 'button', class: 'btn btn-sec', onclick: () => entrada.click() }, 'Añadir planos o fotos'));
}

async function leerImagen(file, { max = 1600, formato = 'image/jpeg', calidad = 0.82, fondo = null } = {}) {
  const { svgAPng, cargarImagen } = await cargarPdfMod();
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) return svgAPng(await file.text(), Math.min(max, 800));
  const url = URL.createObjectURL(file);
  try {
    const img = await cargarImagen(url);
    let w = img.naturalWidth || 800, alto = img.naturalHeight || 800;
    const k = Math.min(1, max / Math.max(w, alto));
    w = Math.max(1, Math.round(w * k)); alto = Math.max(1, Math.round(alto * k));
    const c = h('canvas', { width: w, height: alto });
    const ctx = c.getContext('2d');
    if (fondo) { ctx.fillStyle = fondo; ctx.fillRect(0, 0, w, alto); }
    ctx.drawImage(img, 0, 0, w, alto);
    return c.toDataURL(formato, calidad);
  } finally { URL.revokeObjectURL(url); }
}

/** Intro en un campo enviaría el formulario (y el envío implícito «pulsa» el primer botón de envío): ningún envío
    cierra el diálogo; se cierra con su botón «Cerrar» o con Escape. */
function soloCerrarConBoton(dlg) {
  dlg.querySelector('form')?.addEventListener('submit', (e) => e.preventDefault());
}
const cerrarDialogo = (e) => e.currentTarget.closest('dialog')?.close();

/* Calculadora de piscina */
function abrirCalculadora() {
  const m = { largo: null, ancho: null, pmin: null, pmax: null, playa: null, pieza: 1, margen: 10, sobreLado: null, sobreFondo: null };
  const salida = h('div', { class: 'calc-resultado', 'aria-live': 'polite' });
  const r2 = (x, d = 1) => numero(Math.round(x * 10 ** d) / 10 ** d, d);
  const pintar = () => {
    const r = piscina(m);
    if (!r) { salida.replaceChildren(h('p', { class: 'ayuda' }, 'Pon el largo, el ancho y la profundidad.')); return; }
    salida.replaceChildren(h('dl', { class: 'totales' }, [
      ['Lámina de agua', `${r2(r.lamina, 2)} m²`],
      ['Perímetro', `${r2(r.perimetro, 2)} m`],
      ['Profundidad media', `${r2(r.pm, 2)} m`],
      ['Vaso: suelo y paredes', `${r2(r.vaso, 2)} m²`],
      ['Vaso con el margen', `${r2(r.vasoConMargen)} m²`],
      ['Volumen de agua (lleno)', `${r2(r.volumen, 2)} m³ (${numero(Math.round(r.litros))} litros)`],
      [`Piezas de coronación de ${numero(r.largoPieza)} m`, `${r.piezas}`],
      ...(r.playa ? [['Playa alrededor, con el margen', `${r2(r.playaConMargen)} m²`]] : []),
      ['Excavación (aproximada)', `${r2(r.excavacion)} m³`]
    ].map(([k, v]) => h('div', { class: 'fila' }, h('dt', {}, k), h('dd', {}, v)))));
  };
  const c = (ruta, etq, o = {}) => campoNum(m, ruta, etq, { ...o, alCambiar: pintar });
  const dlg = h('dialog', { class: 'dialogo', 'aria-labelledby': 'calc-t' },
    h('form', { method: 'dialog', class: 'dialogo-caja' },
      h('h2', { id: 'calc-t' }, 'Medidas de la piscina'),
      h('p', { class: 'ayuda' }, 'Solo geometría: superficies, perímetro y volumen de un vaso rectangular con el fondo en pendiente. Las cantidades de material las pones tú.'),
      h('div', { class: 'rejilla rejilla-calc' },
        c('largo', 'Largo', { sufijo: 'm' }), c('ancho', 'Ancho', { sufijo: 'm' }),
        c('pmin', 'Profundidad mínima', { sufijo: 'm' }), c('pmax', 'Profundidad máxima', { sufijo: 'm' }),
        c('playa', 'Ancho de la playa alrededor', { sufijo: 'm', ayuda: 'Con la coronación. Vacío si no lleva.' }),
        c('pieza', 'Largo de la pieza de coronación', { sufijo: 'm' }),
        c('margen', 'Margen de material', { sufijo: '%', dec: 0, ayuda: 'Para cortes y roturas.' }),
        c('sobreLado', 'Excavación de más por cada lado', { sufijo: 'm' }),
        c('sobreFondo', 'Excavación de más en el fondo', { sufijo: 'm' })),
      salida,
      h('div', { class: 'botones' },
        h('button', { type: 'button', class: 'btn btn-pri', onclick: () => {
          const r = piscina(m);
          if (!r) { anunciar('Faltan medidas: largo, ancho y profundidad.'); return; }
          aplicarCalculo(r);
          aplicado = true;
          dlg.close();
        } }, 'Añadir al presupuesto'),
        h('button', { type: 'button', class: 'btn btn-sec', onclick: cerrarDialogo }, 'Cerrar'))));
  // El editor se ha repintado: el foco va a los materiales (si se añadió) o al botón de la calculadora
  let aplicado = false;
  dlg.addEventListener('close', () => {
    dlg.remove();
    const t = aplicado ? document.querySelector('#s-materiales h2') : document.getElementById('btn-calc');
    if (t) { if (aplicado) t.setAttribute('tabindex', '-1'); t.focus({ preventScroll: aplicado }); }
  });
  soloCerrarConBoton(dlg);
  document.body.append(dlg);
  pintar();
  dlg.showModal();
}

function aplicarCalculo(r) {
  const p = actual;
  const r1 = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
  const lineas = [
    { re: /^Revestimiento del vaso/i, desc: 'Revestimiento del vaso (gresite o baldosa)', cant: r1(r.vasoConMargen), ud: 'm²' },
    { re: /^Piezas de coronación/i, desc: `Piezas de coronación${r.largoPieza !== 1 ? ` de ${numero(r.largoPieza)} m` : ''}`, cant: r.piezas, ud: 'ud' },
    r.playa ? { re: /^Solería de la playa/i, desc: 'Solería de la playa', cant: r1(r.playaConMargen), ud: 'm²' } : null,
    { re: /^Excavación/i, desc: 'Excavación (volumen aproximado)', cant: r1(r.excavacion), ud: 'm³' }
  ].filter(Boolean);
  for (const l of lineas) {
    const it = p.materiales.find((x) => l.re.test(x.desc || ''));
    if (it) { it.cant = l.cant; it.ud = l.ud; }
    else p.materiales.push({ id: D.nuevoId('i'), desc: l.desc, cant: l.cant, ud: l.ud, precio: null });
  }
  const medidas = `Medidas: ${numero(r.L)} × ${numero(r.A)} m, con profundidad ${r.p1 === r.p2 ? `de ${numero(r.p1)} m` : `de ${numero(r.p1)} a ${numero(r.p2)} m`}. Lámina de agua de ${numero(r1(r.lamina, 2))} m² y unos ${numero(Math.round(r.volumen))} m³ de agua.`;
  const d = String(p.obra.descripcion || '');
  p.obra.descripcion = /(^|\n)Medidas: [^\n]*/.test(d) ? d.replace(/(^|\n)Medidas: [^\n]*/, `$1${medidas}`) : (d ? d.replace(/\s*$/, '') + '\n' : '') + medidas;
  if (!p.titulo || /^Construcción de piscina/i.test(p.titulo)) p.titulo = `Construcción de piscina de ${numero(r.L)} × ${numero(r.A)} m`;
  cambiado();
  pintarEditor();
  anunciar('Medidas añadidas a la descripción y a los materiales.');
  document.getElementById('s-materiales')?.scrollIntoView({ block: 'start' });
}

/* ───────────── PDF y envío ───────────── */
function cargarPdfMod() {
  if (!pdfMod) pdfMod = import('./pdf.js').then((m) => { m.precargar(); return m; }).catch((e) => { pdfMod = null; throw e; });
  return pdfMod;
}

async function logoParaPdf(mod) {
  if (ajustes.logo) return ajustes.logo;
  try { return await mod.logoProvisional(); } catch (e) { return null; }
}

function nombrePdf(p) {
  return nombreArchivo(`${ajustes.tituloDoc || 'Presupuesto'} ${p.numero || ''}${p.cliente?.nombre ? ' - ' + p.cliente.nombre : ''}`) + '.pdf';
}

function mensajeCliente(p) {
  const t = totales(p);
  const saludo = p.cliente?.nombre ? `Hola, ${p.cliente.nombre.split(' ')[0]}:` : 'Hola:';
  const que = p.titulo ? ` para ${p.titulo.charAt(0).toLowerCase() + p.titulo.slice(1)}` : '';
  const iva = t.modo === 'aparte' ? 'IVA no incluido' : t.modo === 'isp' ? 'inversión del sujeto pasivo' : 'IVA incluido';
  return `${saludo}\n\nTe envío el ${(ajustes.tituloDoc || 'presupuesto').toLowerCase()} nº ${p.numero}${que}. Importe total: ${euros(t.total).replace(' ', ' ')} (${iva}).\n\nCualquier duda, llámame${ajustes.telefono ? ' al ' + ajustes.telefono : ''}.\n\nUn saludo,\n${ajustes.titular ? ajustes.titular.split(' ')[0] : 'Diego'} · ${ajustes.empresa || 'Aquareforma'}`;
}

async function prepararPDF() {
  const btn = $('#btn-pdf');
  await guardarPendiente();
  const p = actual;
  if (!p) return;
  btn.disabled = true;
  const antes = btn.textContent;
  btn.textContent = 'Preparando…';
  try {
    if (!pdf || pdf.version !== version || pdf.id !== p.id) {
      const mod = await cargarPdfMod();
      const bytes = await mod.crearPDF(p, ajustes, { logo: await logoParaPdf(mod) });
      if (pdf?.url) URL.revokeObjectURL(pdf.url);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      pdf = { id: p.id, version, blob, url: URL.createObjectURL(blob), nombre: nombrePdf(p) };
    }
    abrirAcciones(p);
  } catch (e) {
    console.error(e);
    alert('No se ha podido preparar el PDF: ' + (e?.message || e));
  } finally {
    btn.disabled = false;
    btn.textContent = antes;
  }
}

function abrirAcciones(p) {
  const archivo = new File([pdf.blob], pdf.nombre, { type: 'application/pdf' });
  const puedeCompartir = !!(navigator.canShare && navigator.canShare({ files: [archivo] }));
  const tel = telefonoWhatsApp(p.cliente?.telefono);
  const texto = mensajeCliente(p);
  const kb = Math.max(1, Math.round(pdf.blob.size / 1024));
  const aviso = h('p', { class: 'ayuda', role: 'status' });
  const dlg = h('dialog', { class: 'dialogo', 'aria-labelledby': 'pdf-t' },
    h('form', { method: 'dialog', class: 'dialogo-caja' },
      h('h2', { id: 'pdf-t' }, 'El PDF está listo'),
      h('p', { class: 'archivo' }, h('strong', {}, pdf.nombre), ` · ${kb} KB`),
      h('div', { class: 'botones botones-pdf' },
        puedeCompartir ? h('button', { type: 'button', class: 'btn btn-pri', onclick: async () => {
          try {
            await navigator.share({ files: [archivo], title: pdf.nombre, text: texto });
            if (p.estado === 'borrador') { p.estado = 'enviado'; cambiado(); const s = $('#estado'); if (s) s.value = 'enviado'; }
            aviso.textContent = 'Enviado. Lo marco como «Enviado».';
          } catch (e) { if (e?.name !== 'AbortError') aviso.textContent = 'No se ha podido compartir: ' + (e?.message || e); }
        } }, 'Compartir el PDF (WhatsApp, correo…)') : null,
        h('a', { class: 'btn ' + (puedeCompartir ? 'btn-sec' : 'btn-pri'), href: pdf.url, target: '_blank', rel: 'noopener' }, 'Ver el PDF'),
        h('button', { type: 'button', class: 'btn btn-sec', onclick: () => descargar(pdf.blob, pdf.nombre) }, 'Descargar'),
        h('a', { class: 'btn btn-whatsapp', href: `https://wa.me/${tel}?text=${encodeURIComponent(texto)}`, target: '_blank', rel: 'noopener' },
          tel ? 'Abrir su chat de WhatsApp' : 'Abrir WhatsApp'),
        p.cliente?.email ? h('a', { class: 'btn btn-sec', href: `mailto:${encodeURIComponent(p.cliente.email)}?subject=${encodeURIComponent(`${ajustes.tituloDoc || 'Presupuesto'} nº ${p.numero} · ${ajustes.empresa || 'Aquareforma'}`)}&body=${encodeURIComponent(texto)}` }, 'Escribirle un correo') : null),
      h('p', { class: 'ayuda' }, puedeCompartir
        ? 'Con «Compartir» el PDF va adjunto. El chat de WhatsApp y el correo se abren con el mensaje escrito: adjunta tú el PDF descargado.'
        : 'Descarga el PDF y adjúntalo en WhatsApp o en el correo: el chat y el correo se abren con el mensaje escrito.'),
      aviso,
      h('div', { class: 'botones' }, h('button', { type: 'button', class: 'btn btn-ter', onclick: cerrarDialogo }, 'Cerrar'))));
  // Al cerrar, el foco vuelve a «Preparar PDF» (mientras se preparaba estaba desactivado y lo perdió)
  dlg.addEventListener('close', () => { dlg.remove(); $('#btn-pdf')?.focus(); });
  soloCerrarConBoton(dlg);
  document.body.append(dlg);
  dlg.showModal();
}

/* ───────────── Ajustes ───────────── */
function guardarAjustesPronto() {
  estadoGuardado('Guardando…');
  clearTimeout(guardarAjustesPronto.t);
  guardarAjustesPronto.t = setTimeout(async () => {
    try { await D.guardarAjustes(ajustes); estadoGuardado('Guardado en este dispositivo'); }
    catch (e) { estadoGuardado('No se ha podido guardar: ' + (e?.message || e), true); }
  }, 350);
  pdf = null;
}

function vistaAjustes() {
  actual = null;
  const A = ajustes;
  const c = (ruta, etq, o = {}) => campo(A, ruta, etq, { ...o, alCambiar: guardarAjustesPronto });

  // Logo
  const vistaLogo = h('img', { class: 'logo-vista', alt: 'Logo que sale en el PDF', src: A.logo || '../assets/logo-aquareforma.svg' });
  const entradaLogo = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/svg+xml', class: 'vh', tabindex: '-1' });
  entradaLogo.addEventListener('change', async () => {
    const f = entradaLogo.files?.[0];
    entradaLogo.value = '';
    if (!f) return;
    try {
      A.logo = await leerImagen(f, { max: 800, formato: 'image/png' });
      vistaLogo.src = A.logo;
      guardarAjustesPronto();
      anunciar('Logo cambiado.');
    } catch (e) { alert('No he podido leer ese logo. Prueba con un PNG o un JPG.'); }
  });

  // Firma
  const firma = padFirma();
  const vistaFirma = h('img', { class: 'firma-vista', alt: 'Tu firma guardada', src: A.firma || null, hidden: !A.firma });

  const tituloSel = h('select', { id: 'titulo-doc' }, ['Presupuesto', 'Cotización'].map((t) => h('option', { value: t }, t)));
  tituloSel.value = A.tituloDoc || 'Presupuesto';
  tituloSel.addEventListener('change', () => { A.tituloDoc = tituloSel.value; guardarAjustesPronto(); });
  const ivaSel = h('select', { id: 'iva-def' }, Object.entries(IVA).map(([k, v]) => h('option', { value: k }, v.etiqueta)));
  ivaSel.value = A.iva || 'sumar21';
  ivaSel.addEventListener('change', () => { A.iva = ivaSel.value; guardarAjustesPronto(); });
  const anio = hoyISO().slice(0, 4);
  const cont = { n: Number(A.contador?.[anio] || 0) + 1 };

  vista('Ajustes',
    h('p', { class: 'migas' }, h('a', { href: '#/' }, 'Presupuestos')),
    h('div', { class: 'cabeza-vista' }, h('h1', {}, 'Ajustes'), h('p', { id: 'guardado', class: 'guardado', role: 'status' }, 'Guardado en este dispositivo')),
    h('p', { class: 'intro' }, 'Tus datos salen en la cabecera de cada PDF. Se guardan solo en este dispositivo.'),
    seccion('a-empresa', 'Tu empresa',
      h('div', { class: 'rejilla' },
        c('empresa', 'Nombre comercial', { auto: 'organization' }),
        c('lema', 'Debajo del nombre'),
        c('titular', 'Tu nombre y apellidos', { auto: 'name', ayuda: 'Sale junto a tu firma.' }),
        c('documento', 'NIF o NIE'),
        c('direccion', 'Dirección (si quieres que salga)', { ancho: 'doble', auto: 'street-address' }),
        c('telefono', 'Teléfono', { tipo: 'tel', auto: 'tel' }),
        c('email', 'Correo', { tipo: 'email', auto: 'email' }),
        c('web', 'Web', { tipo: 'url', placeholder: 'www.tudominio.es' }))),
    seccion('a-logo', 'Logo',
      h('div', { class: 'logo-fila' }, vistaLogo,
        h('div', { class: 'botones' },
          h('button', { type: 'button', class: 'btn btn-sec', onclick: () => entradaLogo.click() }, 'Cambiar el logo'),
          h('button', { type: 'button', class: 'btn btn-ter', hidden: !A.logo, onclick: (e) => { A.logo = null; vistaLogo.src = '../assets/logo-aquareforma.svg'; e.currentTarget.hidden = true; guardarAjustesPronto(); anunciar('Vuelve el logo provisional.'); } }, 'Volver al provisional'),
          entradaLogo)),
      h('p', { class: 'ayuda' }, 'Hasta que tengamos el archivo original, sale el provisional de la web. Sirve un PNG con fondo transparente, un JPG o un SVG.')),
    seccion('a-firma', 'Tu firma',
      h('p', { class: 'ayuda' }, 'Firma con el dedo o con el ratón. Sale en el PDF, encima de tu nombre.'),
      firma.lienzo,
      h('div', { class: 'botones' },
        h('button', { type: 'button', class: 'btn btn-pri', onclick: () => {
          const png = firma.exportar();
          if (!png) { anunciar('El recuadro está vacío: firma primero.'); return; }
          A.firma = png; vistaFirma.src = png; vistaFirma.hidden = false; firma.borrar(); guardarAjustesPronto(); anunciar('Firma guardada.');
        } }, 'Guardar la firma'),
        h('button', { type: 'button', class: 'btn btn-sec', onclick: () => firma.borrar() }, 'Borrar el recuadro'),
        h('button', { type: 'button', class: 'btn btn-ter btn-peligro', onclick: () => { A.firma = null; vistaFirma.hidden = true; vistaFirma.removeAttribute('src'); guardarAjustesPronto(); anunciar('Firma quitada.'); } }, 'Quitar la firma guardada')),
      vistaFirma),
    seccion('a-doc', 'Presupuestos',
      h('div', { class: 'rejilla' },
        h('div', { class: 'campo' }, h('label', { for: 'titulo-doc' }, 'Título del documento'), tituloSel),
        c('prefijo', 'Delante del número', { ayuda: `Opcional. Así sale el siguiente: ${A.prefijo || ''}${anio}-${String(cont.n).padStart(3, '0')}.` }),
        campoNum(A, 'validez', 'Validez (días)', { dec: 0, min: 0, alCambiar: guardarAjustesPronto }),
        h('div', { class: 'campo campo-doble' }, h('label', { for: 'iva-def' }, 'IVA de los presupuestos nuevos'), ivaSel))),
    seccion('a-textos', 'Textos de los presupuestos nuevos',
      h('div', { class: 'rejilla' },
        c('garantia', 'Garantía', { filas: 2, ancho: 'entero' }),
        c('condiciones', 'Condiciones (una por línea)', { filas: 4, ancho: 'entero' }),
        c('pie', 'Al final de las condiciones', { filas: 2, ancho: 'entero', ayuda: 'Por ejemplo, la cuenta para las transferencias.' }))),
    seccion('a-app', 'En el móvil',
      h('p', {}, 'Añade esta página a la pantalla de inicio (en el menú del navegador: «Añadir a pantalla de inicio»). Se abre como una aplicación, funciona sin cobertura y el móvil no borra los presupuestos guardados.'),
      h('p', { class: 'ayuda' }, `Se guardan con ${D.almacenamiento()}.`)));
}

function padFirma() {
  const lienzo = h('canvas', { class: 'firma-lienzo', width: 900, height: 300, role: 'img', 'aria-label': 'Recuadro para firmar con el dedo o con el ratón' });
  const ctx = lienzo.getContext('2d');
  let dibujando = false, ultimo = null, vacio = true;
  const pos = (e) => {
    const r = lienzo.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (lienzo.width / r.width), y: (e.clientY - r.top) * (lienzo.height / r.height) };
  };
  const pincel = () => { ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0b2436'; ctx.fillStyle = '#0b2436'; };
  lienzo.addEventListener('pointerdown', (e) => {
    dibujando = true; vacio = false; pincel();
    lienzo.setPointerCapture(e.pointerId);
    ultimo = pos(e);
    ctx.beginPath(); ctx.arc(ultimo.x, ultimo.y, 2.5, 0, Math.PI * 2); ctx.fill();
    e.preventDefault();
  });
  lienzo.addEventListener('pointermove', (e) => {
    if (!dibujando) return;
    const q = pos(e);
    ctx.beginPath(); ctx.moveTo(ultimo.x, ultimo.y);
    const m = { x: (ultimo.x + q.x) / 2, y: (ultimo.y + q.y) / 2 };
    ctx.quadraticCurveTo(ultimo.x, ultimo.y, m.x, m.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    ultimo = q;
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => lienzo.addEventListener(t, () => { dibujando = false; }));
  return {
    lienzo,
    borrar() { ctx.clearRect(0, 0, lienzo.width, lienzo.height); vacio = true; },
    exportar() {
      if (vacio) return null;
      const { data, width, height } = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
      let x0 = width, y0 = height, x1 = -1, y1 = -1;
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      if (x1 < 0) return null;
      const m = 10; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(width - 1, x1 + m); y1 = Math.min(height - 1, y1 + m);
      const c = h('canvas', { width: x1 - x0 + 1, height: y1 - y0 + 1 });
      c.getContext('2d').drawImage(lienzo, x0, y0, x1 - x0 + 1, y1 - y0 + 1, 0, 0, x1 - x0 + 1, y1 - y0 + 1);
      return c.toDataURL('image/png');
    }
  };
}

/* ───────────── Arranque ───────────── */
async function arrancar() {
  document.body.append(h('datalist', { id: 'unidades' }, UNIDADES.map((u) => h('option', { value: u }))));
  try {
    ajustes = await D.leerAjustes();
  } catch (e) {
    principal.replaceChildren(h('h1', {}, 'No se pueden guardar datos'), h('p', {}, 'Este navegador no deja guardar datos (¿navegación privada?). Ábrela en una ventana normal.'));
    return;
  }
  window.addEventListener('hashchange', ir);
  await ir();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
arrancar();
