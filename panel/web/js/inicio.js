// El inicio del panel (lo pendiente para hoy, las cifras del mes y lo último) y la página de clientes.
// Todo sale de los resúmenes que ya están descifrados en memoria: no hace falta abrir cada presupuesto.
import * as D from './datos.js';
import * as N from './nube.js';
import * as B from './boveda.js';
import { h, vista, icono, avisar, textoError, uid } from './ui.js';
import {
  ESTADOS, ESTADOS_PLURAL, S, DIA, diaLocal, fechaDe, diasDesde, diasHasta, haceDias, dentroDe, plural, eurosRedondo,
  leerFechaObra, caducaEl, enviadoEl, enlaceTel, enlaceWhatsApp, enlaceCorreo, mensajeSeguimiento, cambiarEstado,
  claveCliente, nombrePila, duplicarPresupuesto
} from './comun.js';
import { euros, fechaCorta, hoyISO } from './formato.js';

const MAX_TAREAS = 6;

/* ───────────── Lo pendiente ───────────── */
/** Lo que conviene hacer hoy, de más a menos urgente. */
export function tareas(lista) {
  const out = [];
  for (const r of lista) {
    if (r.estado === 'enviado') {
      const dias = diasDesde(enviadoEl(r)) ?? 0;
      const cad = caducaEl(r);
      const quedan = cad ? diasHasta(cad) : null;
      if (quedan !== null && quedan >= 0 && quedan <= 5 && dias >= 2) out.push({ tipo: 'caduca', r, dias, quedan, orden: 100 + quedan });
      else if (quedan !== null && quedan < 0 && quedan >= -10) out.push({ tipo: 'caducado', r, dias, quedan, orden: 500 - quedan });
      else if (dias >= 3 && (quedan === null || quedan > 5)) out.push({ tipo: 'sin-respuesta', r, dias, orden: 300 - Math.min(dias, 99) });
    } else if (r.estado === 'borrador') {
      const dias = diasDesde(r.actualizado || r.creado);
      if (dias !== null && dias >= 2 && dias <= 60) out.push({ tipo: 'a-medias', r, dias, orden: 600 + dias });
    } else if (r.estado === 'aceptado') {
      const ini = leerFechaObra(r.obra?.comienzo);
      const faltan = ini ? diasHasta(ini) : null;
      if (faltan !== null && faltan >= 0 && faltan <= 14) out.push({ tipo: 'empieza', r, faltan, ini, orden: (faltan <= 3 ? 200 : 400) + faltan });
    }
  }
  return out.sort((a, b) => a.orden - b.orden);
}

const clienteDe = (r) => r.cliente?.nombre || 'Sin nombre';
const totalTexto = (r) => `${euros(r.total)}${r.modo === 'aparte' ? ' + IVA' : ''}`;

function tarjetaTarea(t, refrescar) {
  const r = t.r;
  let ico, titulo, detalle;
  const acciones = [];
  const tel = enlaceTel(r.cliente?.telefono);
  const llamar = () => (tel ? h('a', { class: 'btn btn-sec btn-peq', href: tel }, icono('telefono'), 'Llamar', h('span', { class: 'vh' }, ` a ${clienteDe(r)}`)) : null);
  const whatsapp = () => {
    const wa = enlaceWhatsApp(r.cliente?.telefono, mensajeSeguimiento(r, S.ajustes));
    return wa ? h('a', { class: 'btn btn-whatsapp btn-peq', href: wa, target: '_blank', rel: 'noopener' }, icono('mensaje'), 'WhatsApp', h('span', { class: 'vh' }, ` a ${clienteDe(r)}, con un mensaje para preguntar por el presupuesto`)) : null;
  };
  const respuesta = () => h('div', { class: 'tarea-respuesta', role: 'group', 'aria-label': `Respuesta al nº ${r.numero}` },
    h('span', { class: 'tarea-pregunta', 'aria-hidden': 'true' }, '¿Te ha respondido?'),
    h('button', { type: 'button', class: 'btn btn-ter btn-peq', onclick: () => marcar(r, 'aceptado', refrescar) }, icono('check'), 'Aceptado'),
    h('button', { type: 'button', class: 'btn btn-ter btn-peq btn-peligro', onclick: () => marcar(r, 'rechazado', refrescar) }, icono('cruz'), 'Rechazado'));

  switch (t.tipo) {
    case 'caduca':
      ico = 'reloj';
      titulo = t.quedan === 0 ? 'Caduca hoy sin respuesta' : `Caduca ${dentroDe(t.quedan)} sin respuesta`;
      detalle = `Enviado ${haceDias(t.dias)}. Vale hasta el ${fechaCorta(caducaEl(r))}.`;
      acciones.push(llamar(), whatsapp(), respuesta());
      break;
    case 'caducado':
      ico = 'reloj';
      titulo = `Caducó ${haceDias(-t.quedan)} sin respuesta`;
      detalle = `Valía hasta el ${fechaCorta(caducaEl(r))}. Si sigue interesado, haz una copia con la fecha de hoy.`;
      acciones.push(llamar(), whatsapp(),
        h('button', { type: 'button', class: 'btn btn-sec btn-peq', onclick: (e) => copiarConFechaDeHoy(r, e.currentTarget) }, icono('documento'), 'Hacer la copia',
          h('span', { class: 'vh' }, ` del nº ${r.numero}, con la fecha de hoy`)),
        respuesta());
      break;
    case 'sin-respuesta':
      ico = 'mensaje';
      titulo = `Sin respuesta desde ${haceDias(t.dias)}`;
      detalle = `Enviado el ${fechaDe(enviadoEl(r))}.`;
      acciones.push(llamar(), whatsapp(), respuesta());
      break;
    case 'a-medias':
      ico = 'lapiz';
      titulo = `A medias desde ${haceDias(t.dias)}`;
      detalle = 'Es un borrador: todavía no se lo has enviado.';
      acciones.push(h('a', { class: 'btn btn-sec btn-peq', href: `#/p/${encodeURIComponent(r.id)}` }, icono('lapiz'), 'Seguir', h('span', { class: 'vh' }, ` con el nº ${r.numero}`)));
      break;
    case 'empieza':
      ico = 'calendario';
      titulo = `La obra empieza ${dentroDe(t.faltan)}`;
      detalle = `El ${fechaCorta(t.ini)}${r.obra?.plazo ? `. Tiempo estimado: ${r.obra.plazo}` : ''}.`;
      acciones.push(llamar(), h('a', { class: 'btn btn-sec btn-peq', href: `#/p/${encodeURIComponent(r.id)}` }, 'Ver el presupuesto', h('span', { class: 'vh' }, ` nº ${r.numero}`)));
      break;
    default:
      return null;
  }
  return h('li', { class: `tarea tarea-${t.tipo}` },
    h('span', { class: 'tarea-ico' }, icono(ico)),
    h('div', { class: 'tarea-cuerpo' },
      h('p', { class: 'tarea-titulo' }, titulo),
      h('a', { class: 'tarea-quien', href: `#/p/${encodeURIComponent(r.id)}` },
        h('strong', {}, clienteDe(r)), ` · nº ${r.numero || '—'} · ${totalTexto(r)}`),
      h('p', { class: 'tarea-detalle' }, detalle),
      h('div', { class: 'tarea-acciones' }, acciones)));
}

/** Desde la tarea «Caducó…»: copia con la fecha de hoy y un número nuevo, y se abre para revisarla y enviarla. */
async function copiarConFechaDeHoy(r, boton) {
  boton.disabled = true;
  try {
    const copia = await duplicarPresupuesto(r.id);
    avisar(`Copia creada: nº ${copia.numero}, con la fecha de hoy. Revísala y envíasela.`);
    location.hash = '#/p/' + encodeURIComponent(copia.id);
  } catch (e) {
    boton.disabled = false;
    avisar(textoError(e), { error: true });
  }
}

async function marcar(r, estado, refrescar) {
  try {
    const { antes } = await cambiarEstado(r.id, estado);
    await refrescar();
    avisar(`Nº ${r.numero}: ${ESTADOS[estado].toLowerCase()}.`, {
      accion: { texto: 'Deshacer', fn: async () => { await cambiarEstado(r.id, antes); await refrescar(); avisar(`Nº ${r.numero}: vuelve a ${ESTADOS[antes].toLowerCase()}.`); } }
    });
  } catch (e) { avisar(textoError(e), { error: true }); }
}

/* ───────────── Cifras ───────────── */
function cifras(lista) {
  const hoy = hoyISO();
  const mes = hoy.slice(0, 7);
  const anio = hoy.slice(0, 4);
  const suma = (xs) => xs.reduce((a, r) => a + (Number(r.base) || 0), 0);
  const hechos = lista.filter((r) => (r.fecha || diaLocal(r.creado)).slice(0, 7) === mes);
  const aceptados = lista.filter((r) => r.estado === 'aceptado' && diaLocal(r.respuesta || r.actualizado).slice(0, 7) === mes);
  const esperando = lista.filter((r) => r.estado === 'enviado');
  const delAnio = lista.filter((r) => r.estado !== 'borrador' && (diaLocal(enviadoEl(r)) || r.fecha || '').slice(0, 4) === anio);
  const ganados = delAnio.filter((r) => r.estado === 'aceptado').length;
  return {
    mes: new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(new Date()),
    anio,
    tiles: [
      { etq: 'Presupuestado', valor: eurosRedondo(suma(hechos)), sub: plural(hechos.length, 'presupuesto', 'presupuestos') },
      { etq: 'Aceptado', valor: eurosRedondo(suma(aceptados)), sub: plural(aceptados.length, 'presupuesto', 'presupuestos') },
      { etq: 'Esperando respuesta', valor: eurosRedondo(suma(esperando)), sub: `${plural(esperando.length, 'presupuesto', 'presupuestos')}, de cualquier mes` }
    ],
    enviados: delAnio.length,
    ganados
  };
}

function seccionCifras(lista) {
  const c = cifras(lista);
  const pct = c.enviados ? Math.round((c.ganados / c.enviados) * 100) : 0;
  const relleno = h('span', { class: 'medidor-relleno' });
  relleno.style.inlineSize = `${pct}%`;
  return h('section', { class: 'cifras', 'aria-labelledby': 'cifras-t' },
    h('h2', { id: 'cifras-t' }, `Cifras de ${c.mes}`),
    h('ul', { class: 'tiles', role: 'list' }, c.tiles.map((t) => h('li', { class: 'tile' },
      h('p', { class: 'tile-etq' }, t.etq),
      h('p', { class: 'tile-valor' }, t.valor),
      h('p', { class: 'tile-sub' }, t.sub)))),
    h('div', { class: 'medidor' },
      h('p', { class: 'medidor-etq' }, h('span', {}, `Aceptados en ${c.anio}`),
        h('span', { class: 'medidor-valor' }, c.enviados ? `${c.ganados} de ${c.enviados} enviados (${pct} %)` : 'Todavía no has enviado ninguno')),
      h('span', { class: 'medidor-barra', 'aria-hidden': 'true' }, relleno)),
    h('p', { class: 'nota-cifras' }, 'Importes sin IVA.'));
}

/* ───────────── Avisos del inicio ───────────── */
const CLAVE_COPIA = 'aqf-presupuestos-ultima-copia';
const CLAVE_APLAZADA = 'aqf-presupuestos-copia-aplazada';
export const leerLS = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
export const escribirLS = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin más */ } };
export const COPIA = { CLAVE_COPIA, CLAVE_APLAZADA };

/**
 * Aviso para guardar una copia de seguridad cuando los presupuestos solo están en este aparato (sin la nube):
 * si hay cambios sin copia y, o bien nunca se ha guardado ninguna (con tres presupuestos o con el primero de
 * hace dos semanas), o bien la última es de hace un mes o más. «Ahora no» lo calla una semana.
 */
function avisoCopia(lista) {
  const ahora = Date.now();
  if (N.activada() || !lista.length || Number(leerLS(CLAVE_APLAZADA)) > ahora) return null;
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
  const aviso = h('section', { class: 'aviso aviso-copia', id: 'aviso-copia', 'aria-labelledby': 'aviso-copia-t' },
    h('h2', { id: 'aviso-copia-t' }, 'Guarda una copia de tus presupuestos'),
    h('p', {}, `Solo están en este aparato: si se pierde o se borran los datos del navegador, se pierden con él. ${cuando}`),
    h('div', { class: 'botones' },
      h('a', { class: 'btn btn-pri', href: '#/ajustes/copias' }, 'Guardar una copia'),
      h('button', { type: 'button', class: 'btn btn-ter', onclick: () => {
        escribirLS(CLAVE_APLAZADA, String(ahora + 7 * DIA));
        aviso.remove();
        document.querySelector('#principal h1')?.focus({ preventScroll: true });
      } }, 'Ahora no')));
  return aviso;
}

function aviso(id, ico, titulo, texto, enlace, textoEnlace) {
  return h('section', { class: 'aviso', 'aria-labelledby': id },
    h('span', { class: 'aviso-ico' }, icono(ico)),
    h('div', {}, h('h2', { id }, titulo), h('p', {}, texto),
      h('a', { class: 'btn btn-sec btn-peq', href: enlace }, textoEnlace)));
}

function primerosPasos(lista, a) {
  const pasos = [
    { hecho: !!(a.titular && a.documento), texto: 'Pon tu nombre y tu NIF', ayuda: 'Salen en la cabecera de cada presupuesto.', href: '#/ajustes/empresa' },
    { hecho: !!a.firma, texto: 'Guarda tu firma', ayuda: 'Con el dedo, en el móvil. Sale al pie del PDF.', href: '#/ajustes/empresa' },
    { hecho: lista.length > 0, texto: 'Haz tu primer presupuesto', ayuda: 'Eliges una plantilla y la adaptas a lo que quiere el cliente.', href: '#/nuevo' }
  ];
  if (pasos.every((p) => p.hecho) || lista.length >= 3) return null;
  return h('section', { class: 'pasos', 'aria-labelledby': 'pasos-t' },
    h('h2', { id: 'pasos-t' }, 'Para empezar'),
    h('ol', { class: 'pasos-ol' }, pasos.map((p) => h('li', { class: p.hecho ? 'hecho' : '' },
      h('span', { class: 'pasos-marca', 'aria-hidden': 'true' }, p.hecho ? icono('check') : null),
      p.hecho
        ? h('span', {}, h('strong', {}, p.texto), h('span', { class: 'vh' }, ' (hecho)'))
        : h('a', { href: p.href }, h('strong', {}, p.texto), h('span', {}, p.ayuda))))));
}

/* ───────────── Inicio ───────────── */
function saludo() {
  const hora = new Date().getHours();
  const s = hora >= 6 && hora < 14 ? 'Buenos días' : hora >= 14 && hora < 21 ? 'Buenas tardes' : 'Buenas noches';
  const n = nombrePila(S.ajustes?.titular);
  return n ? `${s}, ${n}` : s;
}

function tarjetaCorta(r) {
  return h('li', {}, h('a', { class: 'fila-p', href: `#/p/${encodeURIComponent(r.id)}` },
    h('span', { class: 'fila-p-num' }, `Nº ${r.numero || '—'}`),
    h('span', { class: 'fila-p-cliente' }, clienteDe(r), r.titulo ? h('span', {}, r.titulo) : null),
    h('span', { class: `estado estado-${r.estado}` }, ESTADOS[r.estado] || r.estado),
    h('span', { class: 'fila-p-total' }, totalTexto(r))));
}

export async function vistaInicio({ mantener = false } = {}) {
  const y = window.scrollY;
  const lista = D.listar();
  const a = S.ajustes || {};
  const inf = await B.info();
  const ts = tareas(lista);
  const refrescar = () => vistaInicio({ mantener: true });

  const buscar = h('input', { type: 'search', id: 'inicio-buscar', placeholder: 'Cliente, obra o número', autocomplete: 'off', enterkeyhint: 'search' });
  const formBuscar = h('form', { class: 'buscador', role: 'search', novalidate: true },
    h('label', { for: 'inicio-buscar', class: 'vh' }, 'Buscar presupuestos'), icono('buscar', { clase: 'ico buscador-ico' }), buscar,
    h('button', { type: 'submit', class: 'btn btn-sec btn-peq' }, 'Buscar'));
  formBuscar.addEventListener('submit', (e) => {
    e.preventDefault();
    S.busqueda = buscar.value.trim();
    location.hash = '#/presupuestos';
  });

  const listaTareas = h('ul', { class: 'tareas', role: 'list' }, ts.slice(0, MAX_TAREAS).map((t) => tarjetaTarea(t, refrescar)));
  const mas = ts.length > MAX_TAREAS ? h('button', { type: 'button', class: 'btn btn-ter', onclick: (e) => {
    listaTareas.append(...ts.slice(MAX_TAREAS).map((t) => tarjetaTarea(t, refrescar)));
    e.currentTarget.remove();
    listaTareas.children[MAX_TAREAS]?.querySelector('a')?.focus();
  } }, `Ver ${ts.length - MAX_TAREAS === 1 ? 'otro más' : `${ts.length - MAX_TAREAS} más`}`) : null;

  const cuentas = Object.keys(ESTADOS).map((k) => [k, lista.filter((r) => r.estado === k).length]);
  const fechaHoy = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

  vista('Inicio',
    h('div', { class: 'cabeza-inicio' },
      h('div', {}, h('h1', {}, saludo()), h('p', { class: 'hoy' }, fechaHoy.charAt(0).toUpperCase() + fechaHoy.slice(1))),
      h('a', { class: 'btn btn-pri btn-grande nuevo-inicio', href: '#/nuevo' }, icono('mas'), 'Nuevo presupuesto')),
    lista.length ? formBuscar : null,
    primerosPasos(lista, a),
    N.configurada() && !N.activada()
      ? (N.copiaPerdida()
        ? aviso('aviso-nube-t', 'nubeNo', 'La copia en la nube se ha borrado', 'Se borró desde otro aparato. Tus presupuestos siguen aquí, pero ya no se guardan en la nube.', '#/ajustes/nube', 'Volver a activarla')
        : aviso('aviso-nube-t', 'nube', 'Activa la copia en la nube', 'Con ella tienes tus presupuestos en el móvil y en el ordenador, y no se pierden aunque pierdas el móvil.', '#/ajustes/nube', 'Activarla'))
      : null,
    inf && !inf.llaveComprobada
      ? aviso('aviso-llave-t', 'llave', 'Comprueba tu llave de emergencia', 'Es lo que te deja entrar si olvidas el PIN o cambias de móvil. Apúntala en un papel y guárdala en casa.', '#/ajustes/seguridad', 'Verla ahora')
      : null,
    avisoCopia(lista),
    // En el ordenador, dos columnas: lo pendiente a la izquierda; las cifras, los estados y lo último a la derecha.
    lista.length ? h('div', { class: 'inicio-cuerpo' },
      h('div', { class: 'inicio-principal' },
        h('section', { class: 'para-hoy', 'aria-labelledby': 'para-hoy-t' },
          h('h2', { id: 'para-hoy-t', tabindex: '-1' }, 'Para hoy'),
          ts.length ? [listaTareas, mas] : h('p', { class: 'todo-al-dia' }, icono('check'), 'Todo al día. No tienes nada pendiente.'))),
      h('div', { class: 'inicio-lateral' },
        seccionCifras(lista),
        h('nav', { class: 'por-estado', 'aria-label': 'Presupuestos por estado' },
          h('ul', { class: 'chips', role: 'list' }, cuentas.map(([k, n]) => h('li', {},
            h('a', { class: 'chip', href: `#/presupuestos/${k}` }, h('span', { class: `chip-punto estado-${k}`, 'aria-hidden': 'true' }),
              ESTADOS_PLURAL[k], h('strong', {}, String(n))))))),
        h('section', { class: 'recientes', 'aria-labelledby': 'recientes-t' },
          h('div', { class: 'cabeza-seccion' }, h('h2', { id: 'recientes-t' }, 'Lo último'),
            h('a', { href: '#/presupuestos' }, 'Ver todos', h('span', { class: 'vh' }, ' los presupuestos'))),
          h('ul', { class: 'filas-p', role: 'list' }, lista.slice(0, 5).map(tarjetaCorta))))) : null);

  if (mantener) {
    window.scrollTo(0, y);
    document.getElementById('para-hoy-t')?.focus({ preventScroll: true });
  }
}

/* ───────────── Clientes ───────────── */
function agrupar(lista) {
  const grupos = new Map();
  for (const r of lista) {
    const k = claveCliente(r.cliente);
    if (!k) continue;
    let g = grupos.get(k);
    if (!g) { g = { clave: k, nombre: '', telefono: '', email: '', poblacion: '', direccion: '', presupuestos: [], aceptado: 0, ultimo: '' }; grupos.set(k, g); }
    g.presupuestos.push(r);
    if (r.estado === 'aceptado') g.aceptado += Number(r.base) || 0;
    if (String(r.actualizado) > g.ultimo) g.ultimo = String(r.actualizado);
  }
  for (const g of grupos.values()) {
    // Los datos más recientes que haya de cada cosa (la lista ya viene de más nuevo a más viejo).
    for (const r of g.presupuestos) {
      for (const c of ['nombre', 'telefono', 'email', 'poblacion', 'direccion']) if (!g[c] && r.cliente?.[c]) g[c] = r.cliente[c];
    }
    g.presupuestos.sort((x, y) => String(y.fecha || '').localeCompare(String(x.fecha || '')));
  }
  return [...grupos.values()].sort((x, y) => y.ultimo.localeCompare(x.ultimo));
}

function tarjetaCliente(g) {
  const tel = enlaceTel(g.telefono);
  const wa = enlaceWhatsApp(g.telefono);
  const correo = enlaceCorreo(g.email);
  const idT = uid('cli');
  const ultimo = g.presupuestos[0];
  // Sin nombre, el título es su teléfono, su correo, la dirección o la población: debajo no se repite.
  const titulo = g.nombre || g.telefono || g.email || g.direccion || g.poblacion || 'Sin nombre';
  const datos = [g.poblacion, g.telefono, g.email].filter((x) => x && x !== titulo).join(' · ');
  return h('li', { class: 'cliente', 'aria-labelledby': idT },
    h('div', { class: 'cliente-cab' },
      h('span', { class: 'cliente-inicial', 'aria-hidden': 'true' }, (g.nombre || '#').trim().charAt(0).toUpperCase()),
      h('div', {},
        h('h2', { id: idT, class: 'cliente-nombre' }, titulo),
        datos || !(g.telefono || g.email) ? h('p', { class: 'cliente-datos' }, datos || 'Sin datos de contacto') : null)),
    h('p', { class: 'cliente-resumen' },
      `${plural(g.presupuestos.length, 'presupuesto', 'presupuestos')}`,
      ultimo?.fecha ? ` · el último del ${fechaCorta(ultimo.fecha)}` : '',
      g.aceptado ? ` · ${eurosRedondo(g.aceptado)} aceptados (sin IVA)` : ''),
    h('div', { class: 'cliente-acciones' },
      tel ? h('a', { class: 'btn btn-sec btn-peq', href: tel }, icono('telefono'), 'Llamar') : null,
      wa ? h('a', { class: 'btn btn-whatsapp btn-peq', href: wa, target: '_blank', rel: 'noopener' }, icono('mensaje'), 'WhatsApp') : null,
      correo ? h('a', { class: 'btn btn-sec btn-peq', href: correo }, icono('correo'), 'Correo') : null,
      h('button', { type: 'button', class: 'btn btn-pri btn-peq', onclick: () => { S.clienteNuevo = ultimo.id; location.hash = '#/nuevo'; } },
        icono('mas'), 'Nuevo presupuesto', h('span', { class: 'vh' }, ` para ${g.nombre || 'este cliente'}`))),
    h('details', { class: 'cliente-lista' },
      h('summary', {}, g.presupuestos.length === 1 ? 'Ver su presupuesto' : `Ver sus ${g.presupuestos.length} presupuestos`),
      h('ul', { class: 'filas-p', role: 'list' }, g.presupuestos.map(tarjetaCorta))));
}

export function vistaClientes() {
  const grupos = agrupar(D.listar());
  const buscar = h('input', { type: 'search', id: 'clientes-buscar', placeholder: 'Nombre, teléfono o población', autocomplete: 'off' });
  const ul = h('ul', { class: 'clientes', role: 'list' });
  const cuenta = h('p', { class: 'cuenta', role: 'status' });
  const pintar = () => {
    const q = buscar.value.trim().toLowerCase();
    const vistos = grupos.filter((g) => !q || [g.nombre, g.telefono, g.poblacion, g.email, g.direccion].join(' ').toLowerCase().includes(q));
    ul.replaceChildren(...vistos.map(tarjetaCliente));
    cuenta.textContent = vistos.length === grupos.length ? plural(grupos.length, 'cliente', 'clientes') : `${vistos.length} de ${grupos.length}`;
  };
  buscar.addEventListener('input', pintar);
  vista('Clientes',
    h('div', { class: 'cabeza-vista' }, h('h1', {}, 'Clientes')),
    grupos.length
      ? [h('div', { class: 'filtros filtros-uno' }, h('div', { class: 'campo' }, h('label', { for: 'clientes-buscar' }, 'Buscar'), buscar)), cuenta, ul]
      : h('div', { class: 'vacio' }, h('p', {}, 'Aquí salen tus clientes, con sus datos y sus presupuestos, en cuanto hagas el primero.'),
        h('a', { class: 'btn btn-pri', href: '#/nuevo' }, 'Nuevo presupuesto')));
  if (grupos.length) pintar();
}
