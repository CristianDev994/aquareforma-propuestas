// La puerta del panel: la primera vez (elegir el PIN, la huella y la llave de emergencia), la entrada de cada día
// (PIN o huella), el PIN olvidado (con la llave) y la conexión de un aparato nuevo (con un código o con la llave).
import * as B from './boveda.js';
import * as D from './datos.js';
import * as N from './nube.js';
import * as C from './cripto.js';
import { h, vista, icono, tecladoPin, uid, textoError } from './ui.js';
import { fechaCorta, hoyISO } from './formato.js';

let alEntrar = async () => {};
const enlace = { vincular: '', activar: '', conectar: false };

/**
 * Lee y quita de la dirección los enlaces «#vincular/…» y «#activar/…», para que no se queden en el historial, y
 * «#conectar», que pone el propio panel al quitarse de un aparato para conectarlo a otro panel.
 */
export function recogerEnlace() {
  if (/^#\/?conectar\/?$/.test(location.hash)) {
    enlace.conectar = true;
    history.replaceState(null, '', location.pathname + location.search + '#/');
    return 'conectar';
  }
  const m = /^#\/?(vincular|activar)\/([A-Za-z0-9-]{4,80})\/?$/.exec(location.hash);
  if (!m) return false;
  enlace[m[1]] = m[2];
  history.replaceState(null, '', location.pathname + location.search + '#/');
  return m[1];
}
/** El código de activación de la nube que venía en el enlace (una sola vez). */
export function tomarActivacion() { const c = enlace.activar; enlace.activar = ''; return c; }
export function tomarVinculo() { const c = enlace.vincular; enlace.vincular = ''; return c; }

/** Enseña la puerta que toque. `entrar` se llama cuando el panel queda abierto. */
export async function mostrarEntrada({ entrar, motivo = '' } = {}) {
  alEntrar = entrar;
  document.body.classList.add('cerrado');
  const est = await B.estado();
  if (est === 'abierta') return alEntrar({});
  const conectar = enlace.conectar;
  enlace.conectar = false;
  if (est === 'nueva') {
    const v = tomarVinculo();
    return v || conectar ? pantallaConectar({ codigo: v }) : pantallaBienvenida();
  }
  // El enlace del QR en un aparato que ya tiene panel: se guarda y, al entrar, el panel dice si ya está conectado o
  // qué hacer (si es otro panel).
  const aviso = enlace.vincular ? 'Este aparato ya tiene un panel. Entra con tu PIN y te diré qué hacer con el enlace.' : '';
  return pantallaPin({ motivo, aviso });
}

/* ───────────── Piezas ───────────── */
function puerta(titulo, ...contenido) {
  vista(titulo, h('section', { class: 'puerta' },
    h('div', { class: 'puerta-caja' },
      // LOGO PROVISIONAL: sustituir por el archivo original de Diego
      h('img', { class: 'puerta-logo', src: 'img/logo-aquareforma.svg', alt: '', width: 44, height: 56 }),
      ...contenido)));
}

const paso = (texto) => (texto ? h('p', { class: 'paso' }, texto) : null);
const botones = (...b) => h('div', { class: 'botones botones-puerta' }, ...b);
const mensaje = () => h('p', { class: 'puerta-msg', role: 'alert' });

function pantallaEspera(texto) {
  puerta(texto, h('h1', {}, texto), h('div', { class: 'puerta-girando', 'aria-hidden': 'true' }));
}

function pantallaError(texto, reintentar) {
  puerta('Algo ha fallado', h('h1', {}, 'Algo ha fallado'), h('p', {}, texto),
    botones(h('button', { type: 'button', class: 'btn btn-claro', onclick: reintentar }, 'Volver a probar')));
}

/** Un PIN demasiado fácil: seis cifras iguales, seguidas (123456, 654321) o repetidas a pares o a tríos. */
export function pinFacil(pin) {
  if (/^(\d)\1{5}$/.test(pin) || /^(\d\d)\1\1$/.test(pin) || /^(\d{3})\1$/.test(pin)) return true;
  const d = [...pin].map(Number);
  const saltos = d.slice(1).map((x, i) => x - d[i]);
  return saltos.every((s) => s === 1) || saltos.every((s) => s === -1);
}

/** Pide un PIN nuevo dos veces. Devuelve el PIN cuando coinciden. */
function elegirPin({ pasoTexto = '', titulo = 'Elige un PIN', texto = 'Seis cifras que recuerdes bien. Te lo pedirá cada vez que abras el panel.', volver = null } = {}) {
  return new Promise((ok) => {
    const primero = (aviso = '') => {
      const pad = tecladoPin({ etiqueta: 'PIN nuevo', alCompletar: async (pin) => {
        if (pinFacil(pin)) throw new Error('Ese PIN es muy fácil de adivinar. Elige otro.');
        segundo(pin);
      } });
      puerta(titulo, paso(pasoTexto), h('h1', {}, titulo), h('p', { class: 'puerta-intro' }, texto), pad,
        volver ? botones(h('button', { type: 'button', class: 'btn btn-ter btn-ter-claro', onclick: volver }, 'Volver')) : null);
      if (aviso) pad.decir(aviso);
    };
    const segundo = (pin1) => {
      const pad = tecladoPin({ etiqueta: 'PIN repetido', alCompletar: async (pin) => {
        if (pin !== pin1) { primero('Los dos PIN no coinciden. Elige uno otra vez.'); return; }
        ok(pin);
      } });
      puerta('Repite el PIN', paso(pasoTexto), h('h1', {}, 'Repite el PIN'), h('p', { class: 'puerta-intro' }, 'Para comprobar que lo has escrito bien.'), pad,
        botones(h('button', { type: 'button', class: 'btn btn-ter btn-ter-claro', onclick: () => primero() }, 'Elegir otro')));
    };
    primero();
  });
}

/** Si había presupuestos de la versión sin cifrar, se pasan al panel y se borran de donde estaban. */
async function migrar() {
  try {
    const v = await D.leerVersionAntigua();
    if (!v.presupuestos.length && !v.ajustes) return 0;
    await D.importarTodo({ formato: 'aquareforma-presupuestos', presupuestos: v.presupuestos, ajustes: v.ajustes || null });
    await D.borrarVersionAntigua();
    return v.presupuestos.length;
  } catch (e) {
    console.warn('No se han podido pasar los presupuestos de la versión anterior:', e);
    return 0;
  }
}

/* ───────────── La primera vez ───────────── */
function ventaja(ico, titulo, texto) {
  return h('li', { class: 'ventaja' }, h('span', { class: 'ventaja-ico' }, icono(ico)),
    h('span', {}, h('strong', {}, titulo), h('span', {}, texto)));
}

function pantallaBienvenida() {
  puerta('Tu panel de presupuestos',
    h('h1', {}, 'Tu panel de presupuestos'),
    h('p', { class: 'puerta-intro' }, 'Aquí guardas tus presupuestos y ves de un vistazo lo que tienes pendiente.'),
    h('ul', { class: 'ventajas', role: 'list' },
      ventaja('candado', 'Bajo llave', 'Se abre con tu PIN o con tu huella, se cierra solo si lo dejas y todo se guarda cifrado.'),
      N.configurada()
        ? ventaja('aparato', 'En el móvil y en el ordenador', 'Los mismos presupuestos en los dos, siempre al día.')
        : ventaja('aparato', 'Funciona sin cobertura', 'Todo se guarda en este aparato.'),
      ventaja('reloj', 'Te recuerda lo pendiente', 'Presupuestos sin respuesta, los que van a caducar y las obras que empiezan.')),
    botones(
      h('button', { type: 'button', class: 'btn btn-claro', onclick: empezar }, 'Empezar'),
      h('button', { type: 'button', class: 'btn btn-borde', onclick: () => pantallaConectar({}) }, 'Ya lo uso en otro aparato')));
}

async function empezar() {
  const conHuella = await C.huellaPosible();
  const total = conHuella ? 3 : 2;
  const pin = await elegirPin({ pasoTexto: `Paso 1 de ${total}`, volver: pantallaBienvenida });
  pantallaEspera('Preparando tu panel…');
  let codigo;
  try { codigo = await B.crear(pin); } catch (e) {
    pantallaError(`No se ha podido preparar el panel: ${textoError(e)}`, pantallaBienvenida);
    return;
  }
  const pasados = await migrar();
  if (conHuella) await pantallaHuella({ pasoTexto: `Paso 2 de ${total}` });
  const mensajeFinal = pasados
    ? `Tu panel está listo. He pasado a él ${pasados === 1 ? 'el presupuesto que tenías' : `los ${pasados} presupuestos que tenías`} en este aparato.`
    : 'Tu panel está listo.';
  pantallaLlave({ codigo, pasoTexto: `Paso ${total} de ${total}`, alTerminar: () => alEntrar({ mensaje: mensajeFinal }) });
}

/** Ofrece entrar con la huella o la cara. Devuelve true si queda activada. */
export function pantallaHuella({ pasoTexto = '' } = {}) {
  return new Promise((ok) => {
    const msg = mensaje();
    const si = h('button', { type: 'button', class: 'btn btn-claro', onclick: async () => {
      si.disabled = true;
      msg.textContent = '';
      try { await B.activarHuella(); ok(true); } catch (e) {
        si.disabled = false;
        if (e?.codigo === 'sin-prf') {
          msg.textContent = 'Este aparato no deja usar la huella para abrir el panel. Entrarás con el PIN.';
          si.hidden = true;
          no.textContent = 'Seguir';
          no.focus();
        } else {
          msg.textContent = e?.name === 'NotAllowedError'
            ? 'No se ha activado. Puedes volver a probar, o activarla más tarde en Ajustes.'
            : `No se ha podido activar: ${textoError(e)}`;
        }
      }
    } }, icono('huella'), 'Usar la huella o la cara');
    const no = h('button', { type: 'button', class: 'btn btn-borde', onclick: () => ok(false) }, 'Ahora no');
    puerta('Entrar con la huella', paso(pasoTexto), h('h1', {}, '¿Entrar con la huella?'),
      h('p', { class: 'puerta-intro' }, 'Para abrir el panel sin escribir el PIN, con la huella o la cara de este aparato. El PIN sigue valiendo.'),
      h('div', { class: 'puerta-dibujo', 'aria-hidden': 'true' }, icono('huella', { clase: 'ico ico-grande' })),
      msg, botones(si, no));
  });
}

/** La llave en grande, en grupos de cuatro. */
export function tarjetaLlave(codigo) {
  const grupos = codigo.split('-');
  return h('div', { class: 'llave' },
    h('p', { class: 'llave-etq' }, icono('llave'), 'Llave de emergencia'),
    h('p', { class: 'llave-codigo', 'aria-label': `Llave de emergencia: ${grupos.map((g) => g.split('').join(' ')).join(', ')}` },
      grupos.map((g, i) => h('span', { class: 'llave-grupo', 'aria-hidden': 'true' }, h('span', { class: 'llave-n' }, String(i + 1)), g))));
}

export const CONSEJOS_LLAVE = [
  'No le hagas una foto ni la mandes por WhatsApp o por correo.',
  'Quien la tenga puede abrir tus presupuestos.',
  N.conRescate()
    ? 'Si olvidas el PIN y pierdes la llave, quien te preparó el panel puede devolverte el acceso (con la copia en la nube activada).'
    : 'Si olvidas el PIN y pierdes la llave, nadie puede recuperar tus presupuestos por ti.'
];

function pantallaLlave({ codigo, pasoTexto = '', alTerminar }) {
  const nota = uid('mas-tarde');
  puerta('Tu llave de emergencia', paso(pasoTexto), h('h1', {}, 'Tu llave de emergencia'),
    h('p', { class: 'puerta-intro' }, 'Si olvidas el PIN, o cambias de móvil o lo pierdes, con esta llave recuperas el panel. Apúntala en un papel o imprímela, y guárdala en casa, lejos del móvil.'),
    tarjetaLlave(codigo),
    h('ul', { class: 'consejos' }, CONSEJOS_LLAVE.map((c) => h('li', {}, c))),
    botones(
      h('button', { type: 'button', class: 'btn btn-claro', onclick: () => pantallaComprobar({ codigo, pasoTexto, alTerminar }) }, 'Ya la he apuntado'),
      h('button', { type: 'button', class: 'btn btn-borde', onclick: () => imprimirLlave(codigo) }, 'Imprimir')),
    h('div', { class: 'puerta-pie puerta-pie-columna' },
      h('button', { type: 'button', class: 'btn btn-ter btn-ter-claro', onclick: alTerminar, 'aria-describedby': nota }, 'Lo haré más tarde'),
      h('p', { id: nota, class: 'puerta-nota' }, 'Te lo recordaré en el inicio.')));
}

function pantallaComprobar({ codigo, pasoTexto, alTerminar }) {
  const ultimo = codigo.split('-').pop();
  const id = uid('ll');
  const entrada = h('input', { id, type: 'text', class: 'campo-llave', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: '8', 'aria-describedby': `${id}-a` });
  const msg = mensaje();
  const form = h('form', { class: 'puerta-form', novalidate: true },
    h('label', { for: id }, 'Grupo 7 de la llave'), entrada,
    h('p', { id: `${id}-a`, class: 'puerta-ayuda' }, 'El último, de 4 letras y números.'), msg,
    botones(h('button', { type: 'submit', class: 'btn btn-claro' }, 'Comprobar'),
      h('button', { type: 'button', class: 'btn btn-borde', onclick: () => pantallaLlave({ codigo, pasoTexto, alTerminar }) }, 'Volver a verla')));
  entrada.addEventListener('input', () => { msg.textContent = ''; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (C.normalizarCodigo(entrada.value) === ultimo) {
      await B.marcarLlaveComprobada();
      await alTerminar();
    } else {
      msg.textContent = 'No coincide. Míralo bien en el papel, o vuelve a ver la llave.';
      entrada.select();
    }
  });
  puerta('Comprueba tu llave', paso(pasoTexto), h('h1', {}, 'Comprueba tu llave'),
    h('p', { class: 'puerta-intro' }, 'Para estar seguros de que la tienes bien apuntada: escribe el último grupo de la llave (el 7), leyéndolo del papel.'),
    form);
  entrada.focus();
}

/** Hoja para imprimir la llave. Solo existe mientras se imprime. */
export function imprimirLlave(codigo) {
  document.getElementById('hoja-llave')?.remove();
  const hoja = h('div', { class: 'hoja-llave', id: 'hoja-llave' },
    // LOGO PROVISIONAL: sustituir por el archivo original de Diego
    h('img', { src: 'img/logo-aquareforma.svg', alt: '', width: 54, height: 69 }),
    h('h1', {}, 'Llave de emergencia'),
    h('p', { class: 'hoja-sub' }, 'Panel de presupuestos de Aquareforma'),
    h('p', { class: 'hoja-codigo' }, codigo.split('-').map((g) => h('span', {}, g))),
    h('p', {}, `Impresa el ${fechaCorta(hoyISO())}.`),
    h('ul', {},
      h('li', {}, 'Si olvidas el PIN: en la pantalla del PIN, pulsa «¿Has olvidado el PIN?» y escríbela.'),
      h('li', {}, `Si cambias de móvil o lo pierdes: en el aparato nuevo, abre ${location.host}${location.pathname.replace(/\/$/, '')}, pulsa «Ya lo uso en otro aparato» y luego «Usa tu llave de emergencia».`),
      CONSEJOS_LLAVE.map((c) => h('li', {}, c)),
      h('li', {}, 'Guarda esta hoja en casa, en un sitio seguro y lejos del móvil.')));
  document.body.append(hoja);
  document.body.classList.add('imprimiendo');
  const quitar = () => {
    hoja.remove();
    document.body.classList.remove('imprimiendo');
    window.removeEventListener('afterprint', quitar);
  };
  window.addEventListener('afterprint', quitar);
  setTimeout(quitar, 120000);
  window.print();
}

/* ───────────── La entrada de cada día ───────────── */
const quedanIntentos = (n) => (n === 1 ? 'Te queda 1 intento.' : `Te quedan ${n} intentos.`);

async function pantallaPin({ motivo = '', aviso = '' } = {}) {
  const inf = await B.info();
  if (!inf) return pantallaBienvenida();
  if (inf.pinBloqueado) return pantallaBloqueado(inf);
  let pad;
  let enEspera = false;
  const esperar = (hasta, quedan = null, antes = '') => {
    enEspera = true;
    pad.bloquear(true);
    const segundos = Math.ceil((hasta - Date.now()) / 1000);
    const cuanto = segundos > 90 ? `${Math.ceil(segundos / 60)} minutos` : segundos >= 60 ? '1 minuto' : `${segundos} segundos`;
    pad.decir(`${antes}Tienes que esperar ${cuanto} para volver a probar.${quedan !== null ? ` ${quedanIntentos(quedan)}` : ''}`);
    const tic = () => {
      if (!pad.isConnected) return;
      const s = Math.ceil((hasta - Date.now()) / 1000);
      if (s <= 0) {
        enEspera = false;
        pad.bloquear(false);
        pad.marcar('');
        pad.decir(quedan !== null ? `Ya puedes volver a probar. ${quedanIntentos(quedan)}` : 'Ya puedes volver a probar.');
        return;
      }
      pad.marcar(s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} s`);
      setTimeout(tic, 1000);
    };
    tic();
  };
  pad = tecladoPin({ etiqueta: 'PIN', alCompletar: async (pin) => {
    try {
      await B.abrirConPin(pin);
    } catch (e) {
      if (e.codigo === 'pin-mal') {
        if (e.segundos) setTimeout(() => esperar(Date.now() + e.segundos * 1000, e.quedan, 'PIN incorrecto. '));
        throw new Error(e.quedan <= 5 ? `PIN incorrecto. ${quedanIntentos(e.quedan)}` : 'PIN incorrecto.');
      }
      if (e.codigo === 'espera') { setTimeout(() => esperar(Date.now() + e.segundos * 1000)); throw new Error(''); }
      if (e.codigo === 'pin-bloqueado') { setTimeout(() => pantallaBloqueado()); throw new Error(''); }
      throw e;
    }
    await alEntrar({});
  } });
  const btnHuella = inf.huella ? h('button', { type: 'button', class: 'btn btn-claro btn-huella', onclick: async () => {
    btnHuella.disabled = true;
    try {
      await B.abrirConHuella();
      await alEntrar({});
    } catch (e) {
      btnHuella.disabled = false;
      pad.decir(e?.name === 'NotAllowedError' ? 'No se ha podido comprobar la huella. Vuelve a probar o escribe el PIN.' : textoError(e));
    }
  } }, icono('huella'), 'Entrar con la huella o la cara') : null;
  const avisos = [
    motivo === 'tiempo' ? 'Se ha cerrado solo tras un rato sin usarlo, para proteger tus presupuestos.'
      : motivo === 'pin' ? 'Se ha cerrado porque el PIN se escribió mal 5 veces seguidas dentro del panel. Para entrar, tu PIN o tu huella.' : '',
    aviso
  ].filter(Boolean);
  puerta('Entrar', h('h1', {}, 'Tu panel de presupuestos'),
    avisos.length ? h('p', { class: 'puerta-aviso' }, icono('candado'), avisos.join(' ')) : null,
    h('p', { class: 'puerta-intro puerta-intro-pin' }, inf.huella ? 'Escribe tu PIN o entra con la huella.' : 'Escribe tu PIN.'),
    pad,
    btnHuella ? botones(btnHuella) : null,
    h('p', { class: 'puerta-pie' }, h('button', { type: 'button', class: 'btn btn-ter btn-ter-claro', onclick: () => pantallaOlvido({ volver: () => pantallaPin({}) }) }, '¿Has olvidado el PIN?')));
  if (inf.esperaHasta > Date.now() && !enEspera) esperar(inf.esperaHasta, Math.max(0, B.MAX_FALLOS - inf.fallos));
}

async function pantallaBloqueado(inf = null) {
  inf = inf || await B.info();
  const msg = mensaje();
  const btnHuella = inf?.huella ? h('button', { type: 'button', class: 'btn btn-claro', onclick: async () => {
    btnHuella.disabled = true;
    try {
      await B.abrirConHuella();
    } catch (e) {
      btnHuella.disabled = false;
      msg.textContent = e?.name === 'NotAllowedError' ? 'No se ha podido comprobar la huella. Vuelve a probar.' : textoError(e);
      return;
    }
    // Con la huella se entra, pero el PIN bloqueado hay que cambiarlo.
    const pin = await elegirPin({ titulo: 'Elige un PIN nuevo', texto: 'El de antes ya no vale. Elige otro de seis cifras.' });
    pantallaEspera('Guardando el PIN…');
    await B.cambiarPin(pin);
    await alEntrar({ mensaje: 'PIN nuevo guardado.' });
  } }, icono('huella'), 'Entrar con la huella o la cara') : null;
  puerta('PIN bloqueado', h('h1', {}, 'El PIN está bloqueado'),
    h('p', { class: 'puerta-intro' }, `Se ha escrito mal ${B.MAX_FALLOS} veces seguidas y ya no vale. ${inf?.huella ? 'Entra con la huella o con tu llave de emergencia' : 'Entra con tu llave de emergencia'} y elige un PIN nuevo.`),
    msg,
    botones(btnHuella,
      h('button', { type: 'button', class: btnHuella ? 'btn btn-borde' : 'btn btn-claro', onclick: () => pantallaOlvido({ volver: () => pantallaBloqueado() }) }, icono('llave'), 'Usar la llave de emergencia')));
}

/* ───────────── Llave de emergencia (PIN olvidado o aparato nuevo) ───────────── */
function campoLlave({ alEnviar, textoBoton = 'Seguir', volver }) {
  const id = uid('llave');
  const entrada = h('textarea', { id, class: 'campo-llave campo-llave-larga', rows: 2, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-describedby': `${id}-a` });
  const cuenta = h('span', { class: 'puerta-cuenta', 'aria-hidden': 'true' }, '0 de 28');
  const msg = mensaje();
  const boton = h('button', { type: 'submit', class: 'btn btn-claro' }, textoBoton);
  entrada.addEventListener('input', () => {
    cuenta.textContent = `${Math.min(99, C.normalizarCodigo(entrada.value).length)} de 28`;
    msg.textContent = '';
  });
  entrada.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); form.requestSubmit(); } });
  const form = h('form', { class: 'puerta-form', novalidate: true },
    h('label', { for: id }, 'Llave de emergencia'), entrada,
    h('p', { id: `${id}-a`, class: 'puerta-ayuda' }, 'Da igual mayúsculas o minúsculas, guiones o espacios. ', cuenta),
    msg,
    botones(boton, volver ? h('button', { type: 'button', class: 'btn btn-borde', onclick: volver }, 'Volver') : null));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.textContent = '';
    boton.disabled = true;
    try { await alEnviar(entrada.value); } catch (err) {
      msg.textContent = textoError(err);
      entrada.focus();
    } finally { boton.disabled = false; }
  });
  form.enfocar = () => entrada.focus();
  return form;
}

function pantallaOlvido({ volver }) {
  const form = campoLlave({
    volver,
    alEnviar: async (texto) => {
      await B.comprobarLlave(texto);
      const pin = await elegirPin({ titulo: 'Elige un PIN nuevo', texto: 'Con la llave puedes poner un PIN nuevo. El de antes deja de valer.' });
      pantallaEspera('Abriendo tu panel…');
      try {
        await B.abrirConLlaveEmergencia(texto, pin);
      } catch (e) {
        pantallaError(textoError(e), () => pantallaOlvido({ volver }));
        return;
      }
      await alEntrar({ mensaje: 'PIN nuevo guardado. Ya puedes entrar con él.' });
    }
  });
  puerta('PIN olvidado', h('h1', {}, 'Entra con tu llave de emergencia'),
    h('p', { class: 'puerta-intro' }, 'Es la de 28 letras y números que apuntaste o imprimiste al preparar el panel.'),
    form);
  form.enfocar();
}

/* ───────────── Aparato nuevo ───────────── */
function pantallaConectar({ codigo = '' }) {
  if (!N.configurada()) return pantallaLlaveNueva();
  const id = uid('vinc');
  const entrada = h('input', { id, type: 'text', class: 'campo-llave', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', value: codigo, 'aria-describedby': `${id}-a` });
  const msg = mensaje();
  const boton = h('button', { type: 'submit', class: 'btn btn-claro' }, 'Conectar');
  const form = h('form', { class: 'puerta-form', novalidate: true },
    h('label', { for: id }, 'Código para conectar'), entrada,
    h('p', { id: `${id}-a`, class: 'puerta-ayuda' }, '16 letras y números. Dura 10 minutos.'),
    msg, botones(boton));
  const conectar = async () => {
    msg.textContent = '';
    boton.disabled = true;
    boton.textContent = 'Conectando…';
    let llave;
    try { llave = await N.recogerVinculo(entrada.value); } catch (e) {
      msg.textContent = textoError(e);
      boton.disabled = false;
      boton.textContent = 'Conectar';
      entrada.focus();
      return;
    }
    await terminarConexion(llave);
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); conectar(); });
  puerta('Conectar con tu otro aparato', h('h1', {}, 'Conectar con tu otro aparato'),
    h('ol', { class: 'pasos-lista' },
      h('li', {}, 'En el aparato donde ya usas el panel, entra en ', h('strong', {}, 'Ajustes'), ', luego en ', h('strong', {}, 'Tus aparatos y la nube'), ', y pulsa ', h('strong', {}, 'Conectar otro aparato'), '.'),
      h('li', {}, 'Si este aparato es un móvil, escanea con la cámara el código QR que sale allí. Si no, escribe aquí el código de 16 letras y números.')),
    form,
    h('p', { class: 'puerta-pie' }, '¿No tienes el otro aparato a mano? ',
      h('button', { type: 'button', class: 'btn btn-ter btn-ter-claro', onclick: pantallaLlaveNueva }, 'Usa tu llave de emergencia')),
    botones(h('button', { type: 'button', class: 'btn btn-ter btn-ter-claro', onclick: pantallaBienvenida }, 'Volver')));
  if (codigo) conectar(); else entrada.focus();
}

function pantallaLlaveNueva() {
  const nube = N.configurada();
  const form = campoLlave({
    volver: pantallaBienvenida,
    alEnviar: async (texto) => {
      const llave = C.llaveDeCodigo(texto);
      await terminarConexion(llave, { conLlave: true });
    }
  });
  puerta('Entrar con tu llave', h('h1', {}, 'Entra con tu llave de emergencia'),
    h('p', { class: 'puerta-intro' }, nube
      ? 'Escribe la llave de 28 letras y números que apuntaste al preparar el panel. Tus presupuestos llegarán de la nube.'
      : 'Escribe la llave de 28 letras y números que apuntaste al preparar el panel. Después, recupera en Ajustes la copia de seguridad que guardaste.'),
    form);
  form.enfocar();
}

async function terminarConexion(llave, { conLlave = false } = {}) {
  const conHuella = await C.huellaPosible();
  const total = conHuella ? 2 : 1;
  const pin = await elegirPin({
    pasoTexto: `Paso 1 de ${total}`,
    titulo: 'Elige un PIN para este aparato',
    texto: 'Puede ser el mismo que en tu otro aparato o uno distinto. Te lo pedirá cada vez que abras aquí el panel.'
  });
  pantallaEspera('Conectando…');
  try { await B.crearConLlave(llave, pin); } catch (e) {
    pantallaError(`No se ha podido preparar el panel: ${textoError(e)}`, pantallaBienvenida);
    return;
  }
  await migrar();
  const enNube = N.configurada() ? await N.activarSiYaExiste() : false;
  if (conHuella) await pantallaHuella({ pasoTexto: `Paso 2 de ${total}` });
  let msg = 'Panel abierto en este aparato.';
  if (enNube) msg = 'Conectado. Tus presupuestos están llegando de la nube.';
  else if (conLlave) msg = 'Panel abierto. Recupera tu copia de seguridad en Ajustes, en «Copias de seguridad».';
  await alEntrar({ mensaje: msg, destino: !enNube && conLlave ? '#/ajustes/copias' : '' });
}
