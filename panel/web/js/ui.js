// Piezas de pantalla compartidas: crear elementos, avisos para el lector de pantalla, iconos y el teclado del PIN.
// Nada de innerHTML: todo el texto entra como texto (también lo que escribe Diego).

export const $ = (s, r = document) => r.querySelector(s);
export const principal = document.getElementById('principal');

export function h(tag, attrs, ...hijos) {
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
export const uid = (pref) => `${pref}-${++contadorIds}`;

export function anunciar(msg) {
  const r = $('#aviso');
  if (!r) return;
  r.textContent = '';
  setTimeout(() => { r.textContent = msg; }, 30);
}

let primeraVista = true;
let silencio = false;
/**
 * Pinta una pantalla en <main>. Al cambiar de pantalla, el foco va al título (el lector de pantalla la anuncia);
 * al abrir la página no se mueve, para que el tabulador empiece por «Saltar al contenido».
 */
export function vista(tituloPagina, ...contenido) {
  document.title = `${tituloPagina} · Presupuestos · Aquareforma`;
  principal.replaceChildren(...contenido.flat(Infinity).filter(Boolean));
  const h1 = principal.querySelector('h1');
  if (h1) h1.setAttribute('tabindex', '-1');
  if (!silencio) {
    if (h1 && !primeraVista) h1.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  primeraVista = false;
}

/** Vuelve a pintar la pantalla actual con datos nuevos sin mover el foco ni el desplazamiento. */
export async function repintarSinMover(fn) {
  const y = window.scrollY;
  silencio = true;
  try { await fn(); } finally { silencio = false; window.scrollTo(0, y); }
}

export function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: nombre });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ───────────── Iconos (SVG de trazo, 24 × 24) ───────────── */
const NS = 'http://www.w3.org/2000/svg';
const TRAZOS = {
  inicio: ['M3 10.5 12 3l9 7.5', 'M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5'],
  documento: ['M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z', 'M14 3v5h5', 'M9 13h6', 'M9 17h6'],
  personas: ['M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M2 21a7 7 0 0 1 14 0', 'M16 3.5a4 4 0 0 1 0 7.5', 'M18 14.5A7 7 0 0 1 22 21'],
  ajustes: ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z'],
  candado: ['M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Z', 'M8 11V7a4 4 0 0 1 8 0v4', 'M12 15v2'],
  escudo: ['M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3Z', 'm9 12 2 2 4-4'],
  telefono: ['M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2'],
  mensaje: ['M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-5.2A8.5 8.5 0 1 1 21 12Z'],
  correo: ['M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z', 'm3 7 9 6 9-6'],
  nube: ['M7 18a5 5 0 0 1-.5-10A6 6 0 0 1 18 9.5 4.3 4.3 0 0 1 17.5 18H7Z'],
  nubeOk: ['M7 18a5 5 0 0 1-.5-10A6 6 0 0 1 18 9.5 4.3 4.3 0 0 1 17.5 18H7Z', 'm9.5 13 2 2 3.5-3.5'],
  nubeNo: ['M7 18a5 5 0 0 1-.5-10A6 6 0 0 1 18 9.5 4.3 4.3 0 0 1 17.5 18H7Z', 'M4 4l16 16'],
  aparato: ['M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Z', 'M11 18h2'],
  huella: ['M12 11v3a6 6 0 0 1-1.5 4', 'M8.5 8.5A5 5 0 0 1 17 12v1.5', 'M7 12a5 5 0 0 1 .3-1.7', 'M15 15.5a9 9 0 0 1-1.2 4', 'M5 6.5A9 9 0 0 1 21 12', 'M3.5 10a9 9 0 0 0-.5 3', 'M9 14a8 8 0 0 1-1 4'],
  mas: ['M12 5v14', 'M5 12h14'],
  check: ['m5 12.5 4.5 4.5L19 7.5'],
  cruz: ['M6 6l12 12', 'M18 6 6 18'],
  reloj: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M12 7v5l3 2'],
  borrar: ['M9 5h11v14H9l-6-7 6-7Z', 'm13 9 4 6', 'm17 9-4 6'],
  buscar: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z', 'm20 20-4-4'],
  llave: ['M8 15a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M11.5 11H21', 'M18 11v3', 'M15 11v2'],
  flecha: ['M5 12h14', 'm13 6 6 6-6 6'],
  calendario: ['M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z', 'M4 10h16', 'M8 3v4', 'M16 3v4'],
  lapiz: ['M4 20h4L19 9l-4-4L4 16v4Z', 'm13 7 4 4'],
  descargar: ['M12 4v11', 'm7 10 5 5 5-5', 'M5 20h14'],
  euro: ['M18 6.6A7 7 0 1 0 18 17.4', 'M4 10h9', 'M4 14h9'],
  movil: ['M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Z', 'M11 18h2'],
  ojo: ['M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z']
};

export function icono(nombre, { clase = 'ico', titulo = '' } = {}) {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', clase);
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '2');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  if (titulo) { s.setAttribute('role', 'img'); s.setAttribute('aria-label', titulo); } else s.setAttribute('aria-hidden', 'true');
  for (const d of TRAZOS[nombre] || []) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    s.append(p);
  }
  return s;
}

/* ───────────── Teclado del PIN ───────────── */
/**
 * Seis puntos y un teclado grande, cómodo con el pulgar; en el ordenador también vale el teclado de verdad.
 * `alCompletar(pin)` se llama con las 6 cifras: si lanza un error, los puntos tiemblan, se dice el error y se vacían.
 */
export function tecladoPin({ etiqueta = 'PIN', alCompletar, extra = null, idMensaje = uid('pin-msg') }) {
  let pin = '';
  let ocupado = false;
  const puntos = h('div', { class: 'pin-puntos', 'aria-hidden': 'true' }, Array.from({ length: 6 }, () => h('span', { class: 'pin-punto' })));
  const estado = h('p', { class: 'pin-estado vh', 'aria-live': 'polite' });
  const mensaje = h('p', { class: 'pin-mensaje', id: idMensaje, role: 'alert' });
  const marcador = h('p', { class: 'pin-marcador', 'aria-hidden': 'true' });   // cuenta atrás: se ve, no se lee cada segundo

  const pintar = () => {
    [...puntos.children].forEach((p, i) => p.classList.toggle('lleno', i < pin.length));
    estado.textContent = pin.length ? `${pin.length} de 6 cifras` : '';
  };
  const temblar = () => {
    puntos.classList.remove('tiembla');
    void puntos.offsetWidth;
    puntos.classList.add('tiembla');
  };
  async function completar() {
    ocupado = true;
    caja.classList.add('ocupado');
    mensaje.textContent = '';
    try {
      await alCompletar(pin);
    } catch (e) {
      temblar();
      mensaje.textContent = e?.message || String(e);
    } finally {
      pin = '';
      pintar();
      ocupado = false;
      caja.classList.remove('ocupado');
    }
  }
  const pulsar = (d) => {
    if (ocupado) return;
    if (d === 'borrar') { pin = pin.slice(0, -1); pintar(); return; }
    if (pin.length >= 6) return;
    pin += d;
    pintar();
    if (pin.length === 6) completar();
  };
  const tecla = (d, contenido, etq) => h('button', {
    type: 'button', class: 'tecla' + (d === 'borrar' ? ' tecla-borrar' : ''), 'aria-label': etq || d, onclick: () => pulsar(d)
  }, contenido);
  const teclas = h('div', { class: 'teclas', role: 'group', 'aria-label': `Teclado para el ${etiqueta}` },
    ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => tecla(d, d)),
    extra || h('span', { class: 'tecla-hueco' }),
    tecla('0', '0'),
    tecla('borrar', icono('borrar'), 'Borrar la última cifra'));

  const caja = h('div', { class: 'pin' }, puntos, estado, mensaje, marcador, teclas);
  // Teclado físico (ordenador): cifras, retroceso. Solo mientras el teclado está en la pantalla.
  const alTeclear = (e) => {
    if (!caja.isConnected) { document.removeEventListener('keydown', alTeclear); return; }
    if (e.target?.closest?.('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); pulsar(e.key); }
    else if (e.key === 'Backspace') { e.preventDefault(); pulsar('borrar'); }
  };
  document.addEventListener('keydown', alTeclear);
  caja.decir = (texto) => { mensaje.textContent = texto; };
  caja.marcar = (texto) => { marcador.textContent = texto; };
  caja.bloquear = (si) => { ocupado = si; caja.classList.toggle('ocupado', si); teclas.querySelectorAll('button').forEach((b) => { b.disabled = si; }); };
  return caja;
}

/** Diálogo modal sencillo. Se cierra con Escape o con sus botones; al cerrarse devuelve el foco. */
export function dialogo({ titulo, cuerpo, botones = [], clase = '', alCerrar = null }) {
  const antes = document.activeElement;
  const idT = uid('dlg');
  const caja = h('div', { class: 'dialogo-caja' }, h('h2', { id: idT }, titulo), cuerpo,
    botones.length ? h('div', { class: 'botones' }, botones) : null);
  const dlg = h('dialog', { class: 'dialogo ' + clase, 'aria-labelledby': idT }, caja);
  dlg.addEventListener('close', () => { dlg.remove(); alCerrar?.(); if (antes?.isConnected) antes.focus({ preventScroll: true }); });
  document.body.append(dlg);
  dlg.showModal();
  dlg.caja = caja;
  dlg.titulo = caja.querySelector('h2');
  return dlg;
}

/** Pregunta antes de hacer algo que no se puede deshacer. Devuelve true si se confirma. */
export function confirmar({ titulo, texto, si = 'Sí', no = 'Cancelar', peligro = false }) {
  return new Promise((ok) => {
    let respuesta = false;
    const dlg = dialogo({
      titulo,
      cuerpo: [].concat(texto).map((t) => h('p', {}, t)),
      botones: [
        h('button', { type: 'button', class: `btn ${peligro ? 'btn-peligro-lleno' : 'btn-pri'}`, onclick: () => { respuesta = true; dlg.close(); } }, si),
        h('button', { type: 'button', class: 'btn btn-sec', autofocus: true, onclick: () => dlg.close() }, no)
      ],
      alCerrar: () => ok(respuesta)
    });
  });
}

/** Cierra todos los diálogos abiertos (al cerrar el panel). */
export function cerrarDialogos() {
  document.querySelectorAll('dialog').forEach((d) => { try { d.close(); } catch (e) { /* ya cerrado */ } d.remove(); });
}

/* ───────────── Avisos visibles (abajo, unos segundos) ───────────── */
let tostadaReloj = 0;
/**
 * Aviso breve que se ve en pantalla y lee el lector de pantalla. Con `accion` lleva un botón («Deshacer»).
 * Dura 5 s (9 s si lleva botón) y no se va mientras tiene el foco o el ratón encima.
 */
export function avisar(texto, { accion = null, error = false } = {}) {
  let t = document.getElementById('tostada');
  if (!t) {
    t = h('div', { id: 'tostada', class: 'tostada', role: 'status', 'aria-live': 'polite' });
    document.body.append(t);
  }
  clearTimeout(tostadaReloj);
  const boton = accion ? h('button', { type: 'button', class: 'tostada-btn', onclick: () => { quitar(); accion.fn(); } }, accion.texto) : null;
  t.replaceChildren(...[h('p', {}, texto), boton].filter(Boolean));
  t.classList.toggle('es-error', error);
  t.classList.add('visible');
  function quitar() { t.classList.remove('visible'); t.replaceChildren(); }
  // Se queda mientras tiene el foco o el ratón encima; en pantallas táctiles el «encima» se queda pegado tras tocar, así que allí no cuenta.
  const conRaton = matchMedia('(hover: hover)').matches;
  const programar = () => {
    clearTimeout(tostadaReloj);
    tostadaReloj = setTimeout(() => { if (t.matches(':focus-within') || (conRaton && t.matches(':hover'))) programar(); else quitar(); }, accion ? 9000 : 5000);
  };
  programar();
}

/** Mensaje de error de una operación, con las palabras de la propia aplicación. */
export const textoError = (e) => (e && e.message) || String(e || 'Error desconocido');
