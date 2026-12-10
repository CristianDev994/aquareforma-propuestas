// Presupuestos de Aquareforma: el panel privado de Diego. Rutas, lista, editor, PDF y ajustes de la empresa.
// Todo se guarda cifrado en este aparato (datos.js) y, si está activada, en la copia en la nube (nube.js). El
// panel se abre con el PIN, la huella o la llave de emergencia (entrada.js y boveda.js).
import * as D from './datos.js';
import * as B from './boveda.js';
import * as N from './nube.js';
import * as E from './entrada.js';
import { PLANTILLAS, pagosPiscina } from './plantillas.js';
import { totales, pagos as calcPagos, importe, IVA, piscina } from './calculos.js';
import { euros, numero, leerNumero, fechaCorta, hoyISO, telefonoWhatsApp, nombreArchivo, resumen } from './formato.js';
import { $, principal, h, uid, anunciar, vista, descargar, icono, avisar, cerrarDialogos, confirmar, textoError, repintarSinMover } from './ui.js';
import { ESTADOS, S, fechaDe, enviadoEl, caducaEl, diasDesde, haceDias, firma, nombrePila } from './comun.js';
import { vistaInicio, vistaClientes } from './inicio.js';
import { vistaSeguridad, vistaNube, vistaCopias, activarNube } from './seguridad.js';
import { vistaPreciosWeb } from './precios.js';

const UNIDADES = ['ud', 'm²', 'm³', 'm', 'kg', 'l', 'sacos', 'kits', 'barras', 'tubos', 'rollos', 'h', 'días', 'partida'];

let ajustes = null;
let actual = null;          // presupuesto abierto en el editor
let temporizador = 0;       // guardado diferido
let pendiente = false;
let pdf = null;             // { blob, url, nombre, version } del último PDF preparado
let version = 0;            // sube con cada cambio: el PDF se rehace si no coincide
let pdfMod = null;
let rutaActual = '';

function autoAlto(t) {
  const ajustar = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
  t.addEventListener('input', ajustar);
  requestAnimationFrame(ajustar);
  return t;
}

/* ───────────── Cabecera: navegación, nube y cerrar ───────────── */
const NAV = [
  { clave: 'inicio', href: '#/', ico: 'inicio', texto: 'Inicio' },
  { clave: 'presupuestos', href: '#/presupuestos', ico: 'documento', texto: 'Presupuestos' },
  { clave: 'nuevo', href: '#/nuevo', ico: 'mas', texto: 'Nuevo', clase: 'nav-nuevo', etiqueta: 'Nuevo presupuesto' },
  { clave: 'clientes', href: '#/clientes', ico: 'personas', texto: 'Clientes' },
  { clave: 'ajustes', href: '#/ajustes', ico: 'ajustes', texto: 'Ajustes' }
];

function pintarCabecera() {
  $('#nav').replaceChildren(...NAV.map((n) => h('a', { href: n.href, class: n.clase || null, 'data-clave': n.clave, 'aria-label': n.etiqueta || null },
    icono(n.ico), h('span', { class: 'nav-texto' }, n.texto))));
  const cerrar = $('#btn-cerrar');
  cerrar.replaceChildren(icono('candado'), h('span', { class: 'btn-cerrar-texto' }, 'Cerrar'));
  cerrar.addEventListener('click', () => B.cerrar('manual'));
}

function seccionDeRuta(ruta) {
  if (!ruta) return 'inicio';
  if (ruta.startsWith('p/') || ruta.startsWith('presupuestos')) return 'presupuestos';
  return ruta.split('/')[0];
}

function marcarNav(ruta) {
  const sec = seccionDeRuta(ruta);
  document.querySelectorAll('#nav a').forEach((a) => {
    if (a.dataset.clave === sec) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

const PILL = {
  'al-dia': ['nubeOk', 'Al día'],
  pendiente: ['nube', 'Por subir'],
  sincronizando: ['nube', 'Actualizando'],
  'sin-conexion': ['nubeNo', 'Sin conexión'],
  error: ['nubeNo', 'Error']
};
let pillReloj = 0;
function pintarPill(s) {
  const pill = $('#nube-pill');
  if (!pill) return;
  clearTimeout(pillReloj);
  const poner = () => {
    const p = PILL[s.tipo];
    pill.hidden = !p;
    if (!p) return;
    pill.className = `nube-pill nube-${s.tipo}`;
    pill.title = `Copia en la nube: ${p[1]}`;
    pill.replaceChildren(icono(p[0]), h('span', { class: 'vh' }, 'Copia en la nube: '), h('span', { class: 'nube-pill-texto' }, p[1]));
  };
  // «Actualizando» solo si tarda: la comprobación de cada minuto no tiene que hacer parpadear el aviso.
  if (s.tipo === 'sincronizando') pillReloj = setTimeout(poner, 900); else poner();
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
    estadoGuardado('Guardado');
  } catch (e) {
    pendiente = true;
    estadoGuardado('No se ha podido guardar: ' + (e?.message || e) + '. Haz una copia de seguridad.', true);
  }
}
/** Antes de cerrar el panel o de salir: lo que se esté escribiendo (presupuesto y ajustes). */
async function guardarTodo() {
  await guardarAjustesYa();
  await guardarPendiente();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') guardarTodo(); });
window.addEventListener('pagehide', () => { guardarTodo(); });

/* ───────────── Rutas ───────────── */
/** true mientras se ve el panel (no la puerta): con la puerta delante, el router no pinta nada. */
let dentro = false;

async function ir() {
  const enlace = E.recogerEnlace();
  if (!B.abierta() || !dentro) return;
  if (enlace === 'activar') { const c = E.tomarActivacion(); if (c) activarConCodigo(c); }
  if (enlace === 'vincular') { E.tomarVinculo(); avisar('Este aparato ya está conectado a tu panel.'); }
  await guardarTodo();
  const ruta = location.hash.replace(/^#\/?/, '').replace(/\/$/, '');
  rutaActual = ruta;
  marcarNav(ruta);
  document.body.classList.toggle('en-editor', ruta.startsWith('p/'));
  try {
    if (ruta.startsWith('p/')) return await vistaEditor(decodeURIComponent(ruta.slice(2)));
    actual = null;
    if (ruta === 'nuevo') return vistaNuevo();
    if (ruta === 'presupuestos' || ruta.startsWith('presupuestos/')) return vistaLista(ruta.split('/')[1] || '');
    if (ruta === 'clientes') return vistaClientes();
    if (ruta === 'ajustes') return vistaAjustes();
    if (ruta === 'ajustes/empresa') return vistaEmpresa();
    if (ruta === 'ajustes/seguridad') return await vistaSeguridad();
    if (ruta === 'ajustes/nube') return await vistaNube();
    if (ruta === 'ajustes/copias') return vistaCopias();
    if (ruta === 'ajustes/precios') return await vistaPreciosWeb();
    return await vistaInicio();
  } catch (e) {
    console.error(e);
    vista('Error', h('h1', {}, 'Algo ha fallado'), h('p', {}, textoError(e)), h('p', {}, h('a', { href: '#/' }, 'Volver al inicio')));
  }
}

async function activarConCodigo(codigo) {
  if (!N.configurada()) { avisar('La copia en la nube todavía no está activada en esta web.', { error: true }); return; }
  if (N.activada()) return;
  try { await activarNube(codigo); } catch (e) { avisar(`No se ha podido activar la copia en la nube: ${textoError(e)}`, { error: true }); }
}

/* ───────────── Cambios que llegan de fuera (la nube o una copia recuperada) ───────────── */
let refrescoReloj = 0;
function alCambiarDatos(ev) {
  if (!B.abierta() || !dentro || ev.tipo === 'presupuesto') return;
  if (ev.tipo === 'importacion' || ev.id === D.ID_AJUSTES) {
    D.leerAjustes().then((a) => {
      if (rutaActual === 'ajustes/empresa') return;     // mientras los edita, mandan los de aquí
      ajustes = a; S.ajustes = a;
    }).catch(() => {});
  }
  if (actual) {
    if (ev.id === actual.id) avisoCambioEditor();
    return;
  }
  clearTimeout(refrescoReloj);
  refrescoReloj = setTimeout(refrescarVista, 600);
}

function refrescarVista() {
  const r = rutaActual;
  const esLista = r === '' || r === 'clientes' || r === 'presupuestos' || r.startsWith('presupuestos/');
  if (!esLista || !B.abierta()) return;
  const enfocado = document.activeElement;
  if (enfocado && principal.contains(enfocado) && enfocado.tagName !== 'H1') {
    avisar('Han llegado cambios de tu otro aparato.', { accion: { texto: 'Ver', fn: () => ir() } });
    return;
  }
  repintarSinMover(() => ir());
}

function avisoCambioEditor() {
  if ($('#aviso-cambio')) return;
  const caja = h('div', { class: 'aviso aviso-cambio', id: 'aviso-cambio', role: 'status' },
    h('p', {}, h('strong', {}, 'Este presupuesto ha cambiado en tu otro aparato.'), ' Si sigues escribiendo aquí, se queda lo de aquí.'),
    h('div', { class: 'botones' }, h('button', { type: 'button', class: 'btn btn-sec btn-peq', onclick: () => { pendiente = false; clearTimeout(temporizador); vistaEditor(actual.id); } }, 'Ver la versión nueva')));
  $('#seguimiento')?.after(caja);
}

/* ───────────── Lista ───────────── */
function vistaLista(estadoInicial = '') {
  const lista = D.listar();
  const buscar = h('input', { type: 'search', id: 'buscar', placeholder: 'Cliente, obra o número', autocomplete: 'off', value: S.busqueda });
  S.busqueda = '';
  const filtro = h('select', { id: 'filtro' }, h('option', { value: '' }, 'Todos'),
    Object.entries(ESTADOS).map(([k, v]) => h('option', { value: k }, v)));
  filtro.value = ESTADOS[estadoInicial] ? estadoInicial : '';
  const ul = h('ul', { class: 'lista', role: 'list' });
  const cuenta = h('p', { class: 'cuenta', role: 'status' });

  const pintar = () => {
    const q = buscar.value.trim().toLowerCase();
    const est = filtro.value;
    const vistos = lista.filter((p) => (!est || p.estado === est) &&
      (!q || [p.numero, p.titulo, p.cliente?.nombre, p.cliente?.poblacion, p.cliente?.telefono].join(' ').toLowerCase().includes(q)));
    ul.replaceChildren(...vistos.map(tarjeta));
    cuenta.textContent = vistos.length === lista.length ? `${lista.length} ${lista.length === 1 ? 'presupuesto' : 'presupuestos'}` : `${vistos.length} de ${lista.length}`;
  };
  buscar.addEventListener('input', pintar);
  filtro.addEventListener('change', () => {
    history.replaceState(null, '', filtro.value ? `#/presupuestos/${filtro.value}` : '#/presupuestos');
    rutaActual = filtro.value ? `presupuestos/${filtro.value}` : 'presupuestos';
    pintar();
  });

  function tarjeta(p) {
    return h('li', { class: 'tarjeta' },
      h('a', { class: 'tarjeta-enlace', href: '#/p/' + encodeURIComponent(p.id) },
        h('span', { class: 'tarjeta-arriba' },
          h('span', { class: 'tarjeta-num' }, `Nº ${p.numero || '—'}`),
          h('span', { class: `estado estado-${p.estado}` }, ESTADOS[p.estado] || p.estado)),
        h('strong', { class: 'tarjeta-cliente' }, p.cliente?.nombre || 'Sin cliente'),
        h('span', { class: 'tarjeta-titulo' }, p.titulo || p.obra?.resumen || 'Sin título'),
        h('span', { class: 'tarjeta-pie' },
          h('span', { class: 'tarjeta-fecha' }, fechaCorta(p.fecha)),
          h('span', { class: 'tarjeta-sep', 'aria-hidden': 'true' }, ' · '),
          h('span', { class: 'tarjeta-total' }, `${euros(p.total)}${p.modo === 'aparte' ? ' + IVA' : ''}`))),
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
      h('a', { class: 'btn btn-pri', href: '#/nuevo' }, icono('mas'), 'Nuevo presupuesto')),
    lista.length
      ? [h('div', { class: 'filtros' },
          h('div', { class: 'campo' }, h('label', { for: 'buscar' }, 'Buscar'), buscar),
          h('div', { class: 'campo' }, h('label', { for: 'filtro' }, 'Estado'), filtro)),
        cuenta, ul]
      : vacio,
    h('p', { class: 'nota' }, N.activada()
      ? 'Se guardan cifrados en este aparato y en tu copia en la nube.'
      : 'Se guardan cifrados en este aparato. Para no perderlos, guarda de vez en cuando una copia de seguridad (en Ajustes).'));
  if (lista.length) pintar();
}

async function duplicar(r) {
  await guardarPendiente();
  const p = await D.leer(r.id);
  if (!p) { avisar('No encuentro ese presupuesto.', { error: true }); return; }
  const copia = JSON.parse(JSON.stringify(p));
  copia.id = D.nuevoId();
  copia.fecha = hoyISO();
  copia.estado = 'borrador';
  copia.historial = [];
  copia.enviado = '';
  copia.respuesta = '';
  copia.creado = new Date().toISOString();
  copia.numero = await D.siguienteNumero(ajustes, copia.fecha);
  for (const k of ['trabajos', 'materiales', 'opcionales', 'pagos', 'imagenes']) (copia[k] || []).forEach((x) => { x.id = D.nuevoId('i'); });
  await D.guardar(copia);
  avisar(`Copia creada: nº ${copia.numero}, con la fecha de hoy.`);
  location.hash = '#/p/' + encodeURIComponent(copia.id);
}

async function borrarPresupuesto(r) {
  const ok = await confirmar({
    titulo: `¿Borrar el presupuesto nº ${r.numero}?`,
    texto: `${r.cliente?.nombre ? `Es el de ${r.cliente.nombre}. ` : ''}Se borra de este aparato${N.activada() ? ', de la nube y de tus otros aparatos' : ''}.`,
    si: 'Borrar', peligro: true
  });
  if (!ok) return;
  const copia = await D.leer(r.id);
  if (actual && actual.id === r.id) { pendiente = false; clearTimeout(temporizador); actual = null; }
  await D.borrar(r.id);
  avisar(`Presupuesto nº ${r.numero} borrado.`, copia ? { accion: { texto: 'Deshacer', fn: async () => {
    await D.guardar(copia);
    avisar(`Presupuesto nº ${r.numero} recuperado.`);
    if (!rutaActual.startsWith('p/') && !rutaActual.startsWith('ajustes')) ir();
  } } } : {});
  if (rutaActual.startsWith('presupuestos')) vistaLista(rutaActual.split('/')[1] || '');
  else location.hash = '#/presupuestos';
}

/* ───────────── Nuevo ───────────── */
function vistaNuevo() {
  const base = S.clienteNuevo ? D.listar().find((r) => r.id === S.clienteNuevo) : null;
  if (!base) S.clienteNuevo = null;
  vista('Nuevo presupuesto',
    h('p', { class: 'migas' }, h('a', { href: '#/presupuestos' }, 'Presupuestos')),
    h('h1', {}, 'Nuevo presupuesto'),
    base ? h('p', { class: 'para-cliente' }, icono('personas'),
      h('span', {}, 'Para ', h('strong', {}, base.cliente?.nombre || base.cliente?.telefono || 'el cliente'), ', con sus datos ya puestos.'),
      h('button', { type: 'button', class: 'btn btn-ter btn-peq', onclick: () => { S.clienteNuevo = null; vistaNuevo(); } }, 'Empezar sin cliente')) : null,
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
  if (S.clienteNuevo) {
    const otro = await D.leer(S.clienteNuevo).catch(() => null);
    if (otro?.cliente) for (const k of Object.keys(p.cliente)) p.cliente[k] = otro.cliente[k] || '';
    S.clienteNuevo = null;
  }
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
    vista('No encontrado', h('h1', {}, 'No encuentro ese presupuesto'), h('p', {}, h('a', { href: '#/presupuestos' }, 'Volver a la lista')));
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
  estado.addEventListener('change', () => { D.ponerEstado(p, estado.value); cambiado(); pintarSeguimiento(); });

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
    h('p', { class: 'migas' }, h('a', { href: '#/presupuestos' }, 'Presupuestos')),
    h('div', { class: 'cabeza-vista' },
      h('h1', {}, `${ajustes.tituloDoc || 'Presupuesto'} nº ${p.numero || '—'}`),
      h('p', { id: 'guardado', class: 'guardado', role: 'status' }, 'Guardado')),
    h('p', { id: 'seguimiento', class: 'seguimiento' }),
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
  pintarSeguimiento();
  if (foco) { window.scrollTo(0, y); const f = document.getElementById(foco); if (f) f.focus({ preventScroll: true }); }
}

/** Una línea bajo el título: cuándo se envió, hasta cuándo vale y si ha respondido. */
function pintarSeguimiento() {
  const el = $('#seguimiento');
  if (!el || !actual) return;
  const p = actual;
  const cad = caducaEl({ validez: Number(p.validez) || 0, fecha: p.fecha });
  let texto = '';
  if (p.estado === 'enviado') {
    const d = diasDesde(enviadoEl(p));
    texto = `Enviado el ${fechaDe(enviadoEl(p))}${d !== null && d > 0 ? ` (${haceDias(d)})` : ''}, sin respuesta todavía.${cad ? ` Vale hasta el ${fechaCorta(cad)}.` : ''}`;
  } else if (p.estado === 'aceptado' || p.estado === 'rechazado') {
    texto = `${ESTADOS[p.estado]} el ${fechaDe(p.respuesta || p.actualizado)}.`;
  } else {
    texto = 'Borrador: todavía no se lo has enviado.';
  }
  el.className = `seguimiento seguimiento-${p.estado || 'borrador'}`;
  el.textContent = texto;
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
      h('button', { type: 'button', class: 'btn btn-sec', onclick: async () => {
        if (actual.pagos.length && !(await confirmar({ titulo: '¿Cambiar la forma de pago?', texto: 'Se pone la de piscina por fases: 20, 30, 30, 10 y 10 %.', si: 'Cambiarla' }))) return;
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
      catch (e) { avisar(`No he podido leer «${f.name}». Prueba con una foto en JPG o PNG.`, { error: true }); }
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
  const saludo = p.cliente?.nombre ? `Hola, ${nombrePila(p.cliente.nombre)}:` : 'Hola:';
  const que = p.titulo ? ` para ${p.titulo.charAt(0).toLowerCase() + p.titulo.slice(1)}` : '';
  const iva = t.modo === 'aparte' ? 'IVA no incluido' : t.modo === 'isp' ? 'inversión del sujeto pasivo' : 'IVA incluido';
  return `${saludo}\n\nTe envío el ${(ajustes.tituloDoc || 'presupuesto').toLowerCase()} nº ${p.numero}${que}. Importe total: ${euros(t.total).replace(' ', ' ')} (${iva}).\n\nCualquier duda, llámame${ajustes.telefono ? ' al ' + ajustes.telefono : ''}.\n\nUn saludo,\n${firma(ajustes)}`;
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
    avisar('No se ha podido preparar el PDF: ' + textoError(e), { error: true });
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
  const marcarEnviado = (texto) => {
    if (D.ponerEstado(p, 'enviado')) { cambiado(); const s = $('#estado'); if (s) s.value = 'enviado'; pintarSeguimiento(); }
    aviso.textContent = texto;
    yaEnviado.hidden = true;
  };
  const yaEnviado = h('button', { type: 'button', class: 'btn btn-ter', hidden: p.estado !== 'borrador', onclick: () => marcarEnviado('Marcado como «Enviado». En el inicio te recordaré si no responde.') }, icono('check'), 'Ya se lo he enviado');
  const dlg = h('dialog', { class: 'dialogo', 'aria-labelledby': 'pdf-t' },
    h('form', { method: 'dialog', class: 'dialogo-caja' },
      h('h2', { id: 'pdf-t' }, 'El PDF está listo'),
      h('p', { class: 'archivo' }, h('strong', {}, pdf.nombre), ` · ${kb} KB`),
      h('div', { class: 'botones botones-pdf' },
        puedeCompartir ? h('button', { type: 'button', class: 'btn btn-pri', onclick: async () => {
          try {
            await navigator.share({ files: [archivo], title: pdf.nombre, text: texto });
            if (p.estado === 'borrador') marcarEnviado('Enviado. Lo marco como «Enviado».');
            else aviso.textContent = 'Enviado.';
          } catch (e) { if (e?.name !== 'AbortError') aviso.textContent = 'No se ha podido compartir: ' + (e?.message || e); }
        } }, 'Compartir el PDF (WhatsApp, correo…)') : null,
        h('a', { class: 'btn ' + (puedeCompartir ? 'btn-sec' : 'btn-pri'), href: pdf.url, target: '_blank', rel: 'noopener' }, 'Ver el PDF'),
        h('button', { type: 'button', class: 'btn btn-sec', onclick: () => descargar(pdf.blob, pdf.nombre) }, 'Descargar'),
        h('a', { class: 'btn btn-whatsapp', href: `https://wa.me/${tel}?text=${encodeURIComponent(texto)}`, target: '_blank', rel: 'noopener' },
          tel ? 'Abrir su chat de WhatsApp' : 'Abrir WhatsApp'),
        p.cliente?.email ? h('a', { class: 'btn btn-sec', href: `mailto:${encodeURIComponent(p.cliente.email)}?subject=${encodeURIComponent(`${ajustes.tituloDoc || 'Presupuesto'} nº ${p.numero} · ${ajustes.empresa || 'Aquareforma'}`)}&body=${encodeURIComponent(texto)}` }, 'Escribirle un correo') : null),
      h('div', {}, h('p', { class: 'ayuda' }, puedeCompartir
        ? 'Con «Compartir» el PDF va adjunto. El chat de WhatsApp y el correo se abren con el mensaje escrito: adjunta tú el PDF descargado.'
        : 'Descarga el PDF y adjúntalo en WhatsApp o en el correo: el chat y el correo se abren con el mensaje escrito.'),
      aviso),
      h('div', { class: 'botones' }, yaEnviado, h('button', { type: 'button', class: 'btn btn-ter', onclick: cerrarDialogo }, 'Cerrar'))));
  // Al cerrar, el foco vuelve a «Preparar PDF» (mientras se preparaba estaba desactivado y lo perdió)
  dlg.addEventListener('close', () => { dlg.remove(); $('#btn-pdf')?.focus(); });
  soloCerrarConBoton(dlg);
  document.body.append(dlg);
  dlg.showModal();
}

/* ───────────── Ajustes ───────────── */
let ajustesPendientes = false;
let ajustesReloj = 0;
function guardarAjustesPronto() {
  estadoGuardado('Guardando…');
  ajustesPendientes = true;
  clearTimeout(ajustesReloj);
  ajustesReloj = setTimeout(guardarAjustesYa, 350);
  pdf = null;
}

async function guardarAjustesYa() {
  clearTimeout(ajustesReloj);
  if (!ajustesPendientes || !ajustes || !B.abierta()) return;
  ajustesPendientes = false;
  try { await D.guardarAjustes(ajustes); estadoGuardado('Guardado'); }
  catch (e) { ajustesPendientes = true; estadoGuardado('No se ha podido guardar: ' + textoError(e), true); }
}

function opcionAjustes(href, ico, titulo, texto) {
  return h('li', {}, h('a', { class: 'opcion-ajustes', href },
    h('span', { class: 'opcion-ajustes-ico' }, icono(ico)),
    h('span', {}, h('strong', {}, titulo), h('span', {}, texto)),
    icono('flecha', { clase: 'ico opcion-ajustes-flecha' })));
}

function vistaAjustes() {
  const nube = !N.configurada() ? 'Todavía no está activada en esta web.' : N.activada() ? 'Activada. Conecta aquí el ordenador o un móvil nuevo.' : 'Actívala para tener tus presupuestos en el móvil y en el ordenador.';
  vista('Ajustes',
    h('h1', {}, 'Ajustes'),
    h('ul', { class: 'menu-ajustes', role: 'list' },
      opcionAjustes('#/ajustes/empresa', 'documento', 'Tu empresa y el PDF', 'Tus datos, el logo, la firma, la numeración y los textos de los presupuestos.'),
      opcionAjustes('#/ajustes/precios', 'euro', 'Precios de la web', 'Los precios orientativos que ve la gente en tu web.'),
      opcionAjustes('#/ajustes/seguridad', 'escudo', 'Seguridad', 'PIN, huella, llave de emergencia y cierre automático.'),
      opcionAjustes('#/ajustes/nube', 'nube', 'Tus aparatos y la nube', nube),
      opcionAjustes('#/ajustes/copias', 'descargar', 'Copias de seguridad', 'Guardar o recuperar un archivo con todos tus presupuestos.')),
    h('section', { class: 'bloque', 'aria-labelledby': 'a-app-t' },
      h('h2', { id: 'a-app-t' }, 'En el móvil'),
      h('p', {}, 'Añade esta página a la pantalla de inicio (en el menú del navegador: «Añadir a pantalla de inicio»). Se abre como una aplicación, funciona sin cobertura y el móvil no borra lo guardado.')),
    h('div', { class: 'botones' }, h('button', { type: 'button', class: 'btn btn-sec', onclick: () => B.cerrar('manual') }, icono('candado'), 'Cerrar el panel')));
}

function vistaEmpresa() {
  const A = ajustes;
  const c = (ruta, etq, o = {}) => campo(A, ruta, etq, { ...o, alCambiar: guardarAjustesPronto });

  // Logo
  const vistaLogo = h('img', { class: 'logo-vista', alt: 'Logo que sale en el PDF', src: A.logo || 'img/logo-aquareforma.svg' });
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
    } catch (e) { avisar('No he podido leer ese logo. Prueba con un PNG o un JPG.', { error: true }); }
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

  vista('Tu empresa y el PDF',
    h('p', { class: 'migas' }, h('a', { href: '#/ajustes' }, 'Ajustes')),
    h('div', { class: 'cabeza-vista' }, h('h1', {}, 'Tu empresa y el PDF'), h('p', { id: 'guardado', class: 'guardado', role: 'status' }, 'Guardado')),
    h('p', { class: 'intro' }, 'Tus datos salen en la cabecera de cada presupuesto en PDF.'),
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
          h('button', { type: 'button', class: 'btn btn-ter', hidden: !A.logo, onclick: (e) => { A.logo = null; vistaLogo.src = 'img/logo-aquareforma.svg'; e.currentTarget.hidden = true; guardarAjustesPronto(); anunciar('Vuelve el logo provisional.'); } }, 'Volver al provisional'),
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
        c('pie', 'Al final de las condiciones', { filas: 2, ancho: 'entero', ayuda: 'Por ejemplo, la cuenta para las transferencias.' }))));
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

/* ───────────── Abrir y cerrar el panel ───────────── */
/** El panel ya está abierto (PIN, huella, llave o recién creado): se cargan los ajustes y se enseña el inicio. */
async function entrar({ mensaje = '', destino = '' } = {}) {
  ajustes = await D.leerAjustes();
  S.ajustes = ajustes;
  const inf = await B.info();
  B.vigilar(inf?.cierre || 15);
  B.tocar();
  dentro = true;
  try {
    await N.alAbrir();
    if (destino) history.replaceState(null, '', destino);
    await ir();
  } finally {
    // Se quita la puerta cuando la pantalla del panel ya está pintada: así no asoma la cabecera sobre la puerta.
    document.body.classList.remove('cerrado');
  }
  if (mensaje) avisar(mensaje);
  const codigo = E.tomarActivacion();
  if (codigo) activarConCodigo(codigo);
  D.pedirPersistencia();
}

/** Al cerrar (a mano o solo): fuera de la memoria y de la pantalla todo lo descifrado. */
function alCerrarPanel(motivo) {
  dentro = false;
  N.alCerrar();
  cerrarDialogos();
  document.getElementById('hoja-llave')?.remove();
  document.body.classList.remove('imprimiendo', 'en-editor');
  if (pdf?.url) URL.revokeObjectURL(pdf.url);
  pdf = null;
  actual = null;
  pendiente = false;
  clearTimeout(temporizador);
  ajustesPendientes = false;
  clearTimeout(ajustesReloj);
  ajustes = null;
  S.ajustes = null;
  S.busqueda = '';
  S.clienteNuevo = null;
  const tostada = document.getElementById('tostada');
  tostada?.classList.remove('visible');
  tostada?.replaceChildren();
  // Fuera de la pantalla ya, sin esperar a que se pinte la puerta: no debe quedar nada descifrado a la vista.
  document.body.classList.add('cerrado');
  principal.replaceChildren();
  $('#aviso')?.replaceChildren();
  E.mostrarEntrada({ entrar, motivo });
}

/* ───────────── Arranque ───────────── */
async function arrancar() {
  // Dentro de un marco de otra página no se abre: nadie puede poner el panel debajo de otra cosa.
  if (window.top !== window.self) {
    principal.replaceChildren(h('h1', {}, 'Abre el panel en su propia ventana'),
      h('p', {}, h('a', { href: location.href, target: '_top', rel: 'noopener' }, 'Abrir el panel')));
    return;
  }
  document.body.append(h('datalist', { id: 'unidades' }, UNIDADES.map((u) => h('option', { value: u }))));
  try {
    await D.abrirBD();
  } catch (e) {
    principal.replaceChildren(h('h1', {}, 'No se pueden guardar datos'),
      h('p', {}, 'Este navegador no deja guardar datos (¿navegación privada?). Abre el panel en una ventana normal.'));
    return;
  }
  pintarCabecera();
  B.antesDeCerrarHacer(guardarTodo);
  B.alCambiar((e) => { if (e === 'cerrada' || e === 'cerrada-tiempo') alCerrarPanel(e === 'cerrada-tiempo' ? 'tiempo' : ''); });
  D.alCambiar(alCambiarDatos);
  N.alCambiar(pintarPill);
  // Al activarse o perderse la copia en la nube, el inicio cambia (su aviso): se repinta sin mover nada.
  let nubeActiva = N.activada();
  N.alCambiar(() => {
    if (N.activada() === nubeActiva) return;
    nubeActiva = N.activada();
    if (dentro && rutaActual === '') repintarSinMover(ir);
  });
  window.addEventListener('hashchange', ir);
  E.recogerEnlace();
  await E.mostrarEntrada({ entrar });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
arrancar();
