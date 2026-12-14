// Ajustes del panel: la seguridad (PIN, huella, llave de emergencia, cierre automático), la nube y los aparatos,
// y las copias de seguridad en un archivo. Lo delicado pide antes el PIN.
import * as B from './boveda.js';
import * as D from './datos.js';
import * as N from './nube.js';
import * as C from './cripto.js';
import { h, vista, icono, tecladoPin, dialogo, confirmar, avisar, textoError, uid, descargar } from './ui.js';
import { fechaDe, horaDe, diasDesde } from './comun.js';
import { tarjetaLlave, imprimirLlave, CONSEJOS_LLAVE, pinFacil } from './entrada.js';
import { qrSVG } from './qr.js';
import { hoyISO, numero } from './formato.js';
import { leerLS, escribirLS, COPIA } from './inicio.js';

const migas = () => h('p', { class: 'migas' }, h('a', { href: '#/ajustes' }, 'Ajustes'));
const seccion = (id, titulo, ...contenido) => h('section', { class: 'bloque', id, 'aria-labelledby': `${id}-t` }, h('h2', { id: `${id}-t` }, titulo), ...contenido);

/* ───────────── Pedir el PIN antes de lo delicado ───────────── */
/** Pide el PIN (o la huella, si entra con ella en este aparato). Devuelve true si es correcto. */
export async function pedirPin({ titulo = 'Escribe tu PIN', texto = '' } = {}) {
  const conHuella = !!(await B.info())?.huella;
  return new Promise((ok) => {
    let bien = false;
    const pad = tecladoPin({ etiqueta: 'PIN', alCompletar: async (pin) => {
      const r = await B.comprobarPin(pin);
      if (r.ok) { bien = true; dlg.close(); return; }
      // Tras 5 fallos seguidos el panel se cierra solo (y el diálogo con él); la puerta dice por qué.
      if (r.cerrado || !B.abierta()) return;
      throw new Error(r.quedan === 1 ? 'PIN incorrecto. Si vuelves a fallar, el panel se cerrará.'
        : r.quedan === 2 ? 'PIN incorrecto. Te quedan 2 intentos antes de que el panel se cierre.' : 'PIN incorrecto.');
    } });
    const btnHuella = conHuella ? h('button', { type: 'button', class: 'btn btn-sec', onclick: async () => {
      btnHuella.disabled = true;
      try {
        if (await B.comprobarHuella()) { bien = true; dlg.close(); return; }
        pad.decir('Esa huella no abre este panel. Escribe el PIN.');
      } catch (e) {
        pad.decir(e?.name === 'NotAllowedError' ? 'No se ha comprobado la huella. Vuelve a probar o escribe el PIN.' : textoError(e));
      }
      btnHuella.disabled = false;
    } }, icono('huella'), 'Usar la huella') : null;
    const dlg = dialogo({
      titulo, clase: 'dialogo-pin',
      cuerpo: [texto ? h('p', { class: 'dialogo-texto' }, texto) : null, pad],
      botones: [btnHuella, h('button', { type: 'button', class: 'btn btn-ter', onclick: () => dlg.close() }, 'Cancelar')].filter(Boolean),
      alCerrar: () => ok(bien)
    });
  });
}

/** Elegir un PIN nuevo dos veces, en un diálogo. Devuelve el PIN o null. */
function elegirPinNuevo() {
  return new Promise((ok) => {
    let elegido = null;
    const dlg = dialogo({ titulo: 'Elige el PIN nuevo', clase: 'dialogo-pin', cuerpo: h('div', { class: 'dialogo-pin-cuerpo' }),
      botones: [h('button', { type: 'button', class: 'btn btn-ter', onclick: () => dlg.close() }, 'Cancelar')],
      alCerrar: () => ok(elegido) });
    const cuerpo = dlg.querySelector('.dialogo-pin-cuerpo');
    const primero = (aviso = '') => {
      dlg.titulo.textContent = 'Elige el PIN nuevo';
      const pad = tecladoPin({ etiqueta: 'PIN nuevo', alCompletar: async (pin) => {
        if (pinFacil(pin)) throw new Error('Ese PIN es muy fácil de adivinar. Elige otro.');
        segundo(pin);
      } });
      cuerpo.replaceChildren(h('p', { class: 'dialogo-texto' }, 'Seis cifras que recuerdes bien.'), pad);
      if (aviso) pad.decir(aviso);
      pad.querySelector('.tecla')?.focus();
    };
    const segundo = (pin1) => {
      dlg.titulo.textContent = 'Repite el PIN nuevo';
      const pad = tecladoPin({ etiqueta: 'PIN repetido', alCompletar: async (pin) => {
        if (pin !== pin1) { primero('Los dos PIN no coinciden. Elige uno otra vez.'); return; }
        elegido = pin;
        dlg.close();
      } });
      cuerpo.replaceChildren(h('p', { class: 'dialogo-texto' }, 'Para comprobar que lo has escrito bien.'), pad);
      pad.querySelector('.tecla')?.focus();
    };
    primero();
  });
}

/* ───────────── Seguridad ───────────── */
async function cambiarPin() {
  if (!(await pedirPin({ titulo: 'Escribe tu PIN de ahora', texto: 'Para cambiarlo por otro.' }))) return;
  const nuevo = await elegirPinNuevo();
  if (!nuevo) return;
  try { await B.cambiarPin(nuevo); avisar('PIN cambiado. A partir de ahora, entra con el nuevo.'); } catch (e) { avisar(textoError(e), { error: true }); }
}

async function activarHuella() {
  if (!(await pedirPin({ titulo: 'Escribe tu PIN', texto: 'Para activar la entrada con la huella o la cara.' }))) return;
  try {
    await B.activarHuella();
    avisar('Huella activada: ya puedes entrar con ella.');
  } catch (e) {
    avisar(e?.codigo === 'sin-prf'
      ? 'Este aparato no deja usar la huella para abrir el panel. Sigue entrando con el PIN.'
      : e?.name === 'NotAllowedError' ? 'No se ha activado la huella.' : `No se ha podido activar: ${textoError(e)}`, { error: true });
  }
  await vistaSeguridad({ foco: 'a-entrar-t' });
}

async function quitarHuella() {
  if (!(await confirmar({ titulo: '¿Dejar de entrar con la huella?', texto: 'Entrarás solo con el PIN. Puedes volver a activarla cuando quieras.', si: 'Quitar la huella' }))) return;
  await B.quitarHuella();
  avisar('Huella quitada. Entras con el PIN.');
  await vistaSeguridad({ foco: 'a-entrar-t' });
}

export async function verLlave() {
  if (!(await pedirPin({ titulo: 'Escribe tu PIN', texto: 'Para ver tu llave de emergencia.' }))) return;
  const codigo = B.codigoEmergencia();
  const ultimo = codigo.split('-').pop();
  const zona = h('div', { class: 'llave-zona' });
  let dlg = null;
  const verla = () => {
    if (dlg) dlg.titulo.textContent = 'Tu llave de emergencia';
    zona.replaceChildren(
      h('p', { class: 'dialogo-texto' }, 'Con ella recuperas el panel si olvidas el PIN, o si cambias de móvil o lo pierdes. Apúntala en un papel y guárdala en casa, lejos del móvil.'),
      tarjetaLlave(codigo),
      h('ul', { class: 'consejos' }, CONSEJOS_LLAVE.map((c) => h('li', {}, c))),
      h('div', { class: 'botones' },
        h('button', { type: 'button', class: 'btn btn-pri', onclick: comprobarla }, 'Ya la tengo apuntada'),
        h('button', { type: 'button', class: 'btn btn-sec', onclick: () => imprimirLlave(codigo) }, 'Imprimir'),
        h('button', { type: 'button', class: 'btn btn-ter', onclick: () => dlg.close() }, 'Cerrar')));
    if (dlg) zona.querySelector('.btn-pri')?.focus();
  };
  // Como la primera vez: para dar la llave por apuntada, se escribe su último grupo leyéndolo del papel.
  const comprobarla = () => {
    dlg.titulo.textContent = 'Comprueba tu llave';
    const id = uid('ll');
    const entrada = h('input', { id, type: 'text', class: 'campo-llave', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: '8', 'aria-describedby': `${id}-a` });
    const msg = h('p', { class: 'campo-error', role: 'alert' });
    const form = h('form', { novalidate: true },
      h('p', { class: 'dialogo-texto' }, 'Para estar seguros de que la tienes bien apuntada: escribe el último grupo de la llave (el 7), leyéndolo del papel.'),
      h('div', { class: 'campo' }, h('label', { for: id }, 'Grupo 7 de la llave'), entrada,
        h('p', { id: `${id}-a`, class: 'ayuda' }, 'El último, de 4 letras y números.')),
      msg,
      h('div', { class: 'botones' },
        h('button', { type: 'submit', class: 'btn btn-pri' }, 'Comprobar'),
        h('button', { type: 'button', class: 'btn btn-sec', onclick: verla }, 'Volver a verla')));
    entrada.addEventListener('input', () => { msg.textContent = ''; });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (C.normalizarCodigo(entrada.value) === ultimo) {
        await B.marcarLlaveComprobada();
        dlg.close();
        avisar('Perfecto: la tienes bien apuntada. Guárdala en casa, lejos del móvil.');
        if (location.hash === '#/ajustes/seguridad') await vistaSeguridad({ foco: 'a-llave-t' });
      } else {
        msg.textContent = 'No coincide. Míralo bien en el papel, o vuelve a ver la llave.';
        entrada.select();
      }
    });
    zona.replaceChildren(form);
    entrada.focus();
  };
  verla();
  dlg = dialogo({ titulo: 'Tu llave de emergencia', clase: 'dialogo-llave', cuerpo: zona });
}

async function olvidarAparato() {
  if (!(await pedirPin({ titulo: 'Escribe tu PIN', texto: 'Para quitar el panel de este aparato.' }))) return;
  const enNube = N.activada();
  let sinSubir = false;
  if (enNube) {
    // Antes de borrar nada, lo último que se haya cambiado aquí se sube a la nube.
    if (N.pendientes() && navigator.onLine !== false) avisar('Subiendo a la nube los últimos cambios…');
    await N.sincronizar();
    sinSubir = N.activada() && N.pendientes() > 0;
  }
  const s = N.situacionActual();
  const porque = s.tipo === 'sin-conexion' ? ' (ahora no hay conexión)' : s.tipo === 'error' ? ' (la nube ha dado un error)' : '';
  const ok = await confirmar({
    titulo: '¿Quitar el panel de este aparato?',
    texto: !enNube
      ? ['Se borran de este aparato el panel y todos los presupuestos. Sin la copia en la nube, solo los recuperas con una copia de seguridad y tu llave de emergencia.', 'Si no tienes copia, guárdala antes.']
      : sinSubir
        ? [`Hay cambios de este aparato que todavía no se han subido a la nube${porque}. Si quitas el panel ahora, esos cambios se pierden.`, 'Mejor espera a tener conexión y a que en «Tus aparatos y la nube» salga «Todo guardado en la nube».']
        : ['Se borran de este aparato el panel y los presupuestos. Está todo guardado en la nube: allí y en tus otros aparatos siguen todos.', 'Para volver a usarlo aquí, conecta este aparato o entra con tu llave de emergencia.'],
    si: sinSubir ? 'Quitarlo de todas formas' : 'Quitar el panel de este aparato', peligro: true
  });
  if (!ok) return;
  await B.olvidarEsteAparato();
  location.replace(location.pathname + location.search);
}

export async function vistaSeguridad({ foco = '' } = {}) {
  const inf = await B.info();
  const puedeHuella = await C.huellaPosible();
  const cierre = h('select', { id: 'cierre' }, [5, 15, 30, 60].map((m) => h('option', { value: String(m) }, `${m} minutos`)));
  cierre.value = String(inf?.cierre || 15);
  cierre.addEventListener('change', async () => { await B.ponerCierre(Number(cierre.value)); avisar(`El panel se cerrará solo tras ${cierre.value} minutos sin usarlo.`); });

  vista('Seguridad',
    migas(),
    h('h1', {}, 'Seguridad'),
    h('p', { class: 'intro' }, 'Tus presupuestos se guardan cifrados y se abren con tu PIN, tu huella o tu llave de emergencia.' + (N.conRescate() ? ' Con la copia en la nube activada, quien te preparó el panel también podría abrirlos con su llave maestra: es la que usa para devolverte el acceso si un día lo olvidas todo.' : '')),
    seccion('a-entrar', 'Cómo entras',
      h('p', {}, inf?.huella ? 'Con tu PIN de 6 cifras, o con la huella o la cara de este aparato.' : 'Con tu PIN de 6 cifras.'),
      h('div', { class: 'botones' },
        h('button', { type: 'button', class: 'btn btn-sec', onclick: cambiarPin }, 'Cambiar el PIN'),
        puedeHuella
          ? (inf?.huella
            ? h('button', { type: 'button', class: 'btn btn-ter', onclick: quitarHuella }, 'Dejar de entrar con la huella')
            : h('button', { type: 'button', class: 'btn btn-sec', onclick: activarHuella }, icono('huella'), 'Entrar también con la huella'))
          : null),
      puedeHuella ? null : h('p', { class: 'ayuda' }, 'En este aparato no se puede entrar con la huella o la cara (no tiene, o el navegador no lo permite).'),
      h('p', { class: 'ayuda' }, 'Si te equivocas de PIN 5 veces seguidas, hay que esperar un poco para volver a probar; a las 10, el PIN deja de valer y se entra con la huella o con la llave de emergencia.'),
      inf?.huella ? h('p', { class: 'ayuda' }, 'Si olvidas el PIN pero entras con la huella, aquí puedes ponerte uno nuevo: en «Cambiar el PIN», pulsa «Usar la huella».') : null),
    seccion('a-llave', 'Llave de emergencia',
      h('p', {}, 'Abre el panel si olvidas el PIN, o si cambias de móvil o lo pierdes. Es de 28 letras y números.'),
      inf && !inf.llaveComprobada ? h('p', { class: 'aviso-linea' }, icono('reloj'), 'Todavía no has confirmado que la tienes apuntada.') : null,
      h('div', { class: 'botones' }, h('button', { type: 'button', class: 'btn btn-sec', onclick: verLlave }, icono('llave'), 'Ver la llave'))),
    seccion('a-cierre', 'Cierre automático',
      h('div', { class: 'campo campo-medio' }, h('label', { for: 'cierre' }, 'Se cierra solo tras'), cierre),
      h('p', { class: 'ayuda' }, 'Sin tocarlo durante ese tiempo, o al volver después de más de 5 minutos en otra aplicación. Para abrirlo, el PIN o la huella.'),
      h('div', { class: 'botones' }, h('button', { type: 'button', class: 'btn btn-sec', onclick: () => B.cerrar('manual') }, icono('candado'), 'Cerrar el panel ahora'))),
    seccion('a-olvidar', 'Quitar el panel de este aparato',
      h('p', {}, 'Por si vas a vender o regalar el aparato, o ya no lo usas.'),
      h('div', { class: 'botones' }, h('button', { type: 'button', class: 'btn btn-ter btn-peligro', onclick: olvidarAparato }, 'Quitar el panel de este aparato'))));
  if (foco) { const t = document.getElementById(foco); if (t) { t.setAttribute('tabindex', '-1'); t.focus(); } }
}

/* ───────────── La nube y los aparatos ───────────── */
const SITUACIONES = {
  'al-dia': { ico: 'nubeOk', clase: 'ok', titulo: 'Todo guardado en la nube' },
  pendiente: { ico: 'nube', clase: 'espera', titulo: 'Hay cambios por subir', texto: 'Se suben solos en unos segundos.' },
  sincronizando: { ico: 'nube', clase: 'espera', titulo: 'Actualizando…' },
  'sin-conexion': { ico: 'nubeNo', clase: 'mal', titulo: 'Sin conexión', texto: 'Tus cambios se guardan en este aparato y se suben al volver la conexión.' },
  error: { ico: 'nubeNo', clase: 'mal', titulo: 'La nube ha dado un error' }
};

export function textoUltima(iso) {
  if (!iso) return '';
  const d = diasDesde(iso);
  return `Última vez: ${d === 0 ? 'hoy' : d === 1 ? 'ayer' : `el ${fechaDe(iso)}`} a las ${horaDe(iso)}.`;
}

function pintarSituacion(caja) {
  const s = N.situacionActual();
  const t = SITUACIONES[s.tipo] || SITUACIONES.pendiente;
  caja.className = `situacion situacion-${t.clase}`;
  caja.replaceChildren(icono(t.ico),
    h('div', {}, h('p', { class: 'situacion-titulo' }, t.titulo),
      s.tipo === 'error' && s.mensaje ? h('p', {}, s.mensaje) : t.texto ? h('p', {}, t.texto) : null,
      s.ultima ? h('p', { class: 'situacion-ultima' }, textoUltima(s.ultima)) : null));
}

async function conectarAparato() {
  if (!(await pedirPin({ titulo: 'Escribe tu PIN', texto: 'Para conectar otro aparato a tu panel.' }))) return;
  let v;
  try { v = await N.crearVinculo(); } catch (e) { avisar(textoError(e), { error: true }); return; }
  const url = `${location.origin}${location.pathname}#vincular/${C.normalizarCodigo(v.codigo)}`;
  const reloj = h('p', { class: 'vinculo-reloj', 'aria-hidden': 'true' });
  const cuerpo = h('div', { class: 'vinculo-cuerpo' },
    h('p', { class: 'dialogo-texto' }, 'En el otro aparato, abre la página del panel y pulsa «Ya lo uso en otro aparato». Después:'),
    h('div', { class: 'vinculo' },
      h('figure', { class: 'vinculo-qr' }, qrSVG(url, { etiqueta: 'Código QR para conectar el otro aparato' }),
        h('figcaption', {}, 'Escanéalo con la cámara del otro móvil.')),
      h('div', { class: 'vinculo-texto' }, h('p', {}, 'O escribe allí este código:'),
        h('p', { class: 'vinculo-codigo', 'aria-label': `Código: ${v.codigo.replace(/-/g, '').split('').join(' ')}` }, v.codigo),
        reloj)),
    h('p', { class: 'ayuda' }, 'Sirve una sola vez y caduca a los 10 minutos. No se lo pases a nadie: quien lo use entra en tu panel.'));
  const dlg = dialogo({ titulo: 'Conectar otro aparato', clase: 'dialogo-vinculo', cuerpo,
    botones: [h('button', { type: 'button', class: 'btn btn-sec', onclick: () => dlg.close() }, 'Cerrar')] });
  const tic = () => {
    if (!dlg.isConnected) return;
    const s = Math.ceil((v.caduca - Date.now()) / 1000);
    if (s <= 0) {
      cuerpo.replaceChildren(h('p', { role: 'alert' }, 'El código ha caducado.'),
        h('div', { class: 'botones' }, h('button', { type: 'button', class: 'btn btn-pri', onclick: () => { dlg.close(); conectarAparato(); } }, 'Pedir otro')));
      return;
    }
    reloj.textContent = `Caduca en ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    setTimeout(tic, 1000);
  };
  tic();
}

async function borrarNube() {
  if (!(await pedirPin({ titulo: 'Escribe tu PIN', texto: 'Para borrar la copia de la nube.' }))) return;
  const ok = await confirmar({
    titulo: '¿Borrar la copia de la nube?',
    texto: ['Se borran de la nube todos tus presupuestos. En este aparato se quedan.', 'Tus otros aparatos conservan los suyos, pero dejan de estar al día entre ellos.',
      'Mientras esté borrada no podrás cambiar los precios de tu web (los que salen ahora se quedan). Puedes volver a activarla cuando quieras, sin el código de activación.'],
    si: 'Borrar la copia de la nube', peligro: true
  });
  if (!ok) return;
  try { await N.borrarNube(); avisar('Copia de la nube borrada.'); } catch (e) { avisar(textoError(e), { error: true }); }
  await vistaNube();
}

export async function activarNube(codigo) {
  await N.activar(codigo, { esperar: false });
  avisar('Copia en la nube activada. Tus presupuestos se están subiendo.');
}

/* ───────────── Este aparato tiene otro panel ───────────── */
// En la nube solo cabe un panel. Si este aparato tiene uno distinto (se preparó con «Empezar» en vez de conectarlo),
// aquí no sirven ni el código de activación ni el de conectar: hay que quitar este panel y conectar el aparato al otro.
let otroPanel = null;
/** Pide que «Tus aparatos y la nube» explique, la próxima vez que se pinte, que este aparato tiene otro panel. */
export function avisarOtroPanel({ codigo = '', motivo = '' } = {}) { otroPanel = { codigo, motivo }; }

const CROCKFORD = '[0-9A-HJKMNP-TV-Z]';
const pareceCodigoVinculo = (texto) => new RegExp(`^${CROCKFORD}{16}$`).test(C.normalizarCodigo(texto));
const pareceLlave = (texto) => new RegExp(`^${CROCKFORD}{28}$`).test(C.normalizarCodigo(texto));

function textoPresupuestosAqui(n) {
  if (!n) return 'En este aparato no hay ningún presupuesto: no pierdes nada.';
  return n === 1
    ? 'Ojo: el presupuesto que hay en este aparato se borra al quitarlo (no está en tu otro aparato). Si lo quieres conservar, guarda antes una copia de seguridad en Ajustes, en «Copias de seguridad».'
    : `Ojo: los ${n} presupuestos que hay en este aparato se borran al quitarlo (no están en tu otro aparato). Si los quieres conservar, guarda antes una copia de seguridad en Ajustes, en «Copias de seguridad».`;
}

/** Quita el panel de este aparato y lo vuelve a abrir en «Conectar con tu otro aparato» (con el código, si lo hay). */
async function quitarYConectar(codigo = '') {
  if (!(await pedirPin({ titulo: 'Escribe tu PIN', texto: 'El de este aparato, para quitar su panel.' }))) return;
  const n = D.listar().length;
  const ok = await confirmar({
    titulo: '¿Quitar este panel y conectar el aparato?',
    texto: [
      !n ? 'En este aparato no hay ningún presupuesto: no pierdes nada.'
        : n === 1 ? 'Se borra el presupuesto que hay en este aparato, que no está en tu otro aparato. Si lo quieres conservar, cancela y guarda antes una copia de seguridad.'
          : `Se borran los ${n} presupuestos que hay en este aparato, que no están en tu otro aparato. Si los quieres conservar, cancela y guarda antes una copia de seguridad.`,
      'La llave de emergencia de este panel dejará de servir. La que vale es la de tu otro aparato.',
      codigo ? 'Después se conectará con el código y elegirás un PIN para este aparato.' : 'Después escribe el código de tu otro aparato y elige un PIN para este.'
    ],
    si: 'Quitar este panel y conectar', peligro: true
  });
  if (!ok) return;
  await B.olvidarEsteAparato();
  // Al volver a abrirse va derecho a conectar el aparato, sin pasar por la bienvenida (donde está «Empezar»).
  const destino = /^[A-Za-z0-9-]{4,80}$/.test(codigo) ? `#vincular/${codigo}` : '#conectar';
  history.replaceState(null, '', location.pathname + location.search + destino);
  location.reload();
}

/** Explica que este aparato tiene otro panel y lleva a conectarlo. `motivo`: 'activacion' (la nube ya está ocupada),
 * 'codigo' (escribió el código para conectar en la casilla del de activación) o 'enlace' (abrió el enlace del QR). */
function bloqueOtroPanel({ codigo = '', motivo = '' }) {
  const titulo = motivo === 'codigo' ? 'Ese es el código para conectar otro aparato'
    : motivo === 'enlace' ? 'Este aparato tiene otro panel'
      : 'La nube ya la usa tu otro aparato';
  const explica = motivo === 'codigo'
    ? 'No va en esta casilla: la copia en la nube ya está activada desde tu otro aparato. Este aparato tiene su propio panel, distinto de aquel, y para conectarlo hay que quitar este panel primero.'
    : motivo === 'enlace'
      ? 'El enlace sirve para conectar este aparato a tu panel, pero aquí ya hay otro panel, distinto. Para conectarlo hay que quitar este panel primero.'
      : 'Este aparato tiene su propio panel, distinto del de tu otro aparato, y en la nube solo cabe uno. Para tener aquí los mismos presupuestos, conecta este aparato a aquel panel:';
  const pasos = codigo
    ? h('p', {}, `Pulsa «Quitar este panel y conectar»: se conectará con ${motivo === 'enlace' ? 'el código del enlace' : 'ese código'} y elegirás un PIN para este aparato. El código dura 10 minutos; si ha caducado, pide otro en tu otro aparato.`)
    : h('ol', { class: 'aviso-pasos' },
      h('li', {}, 'En tu otro aparato, entra en ', h('strong', {}, 'Ajustes'), ', luego en ', h('strong', {}, 'Tus aparatos y la nube'), ', y pulsa ', h('strong', {}, 'Conectar otro aparato'), '. Te saldrá un código de 16 letras y números.'),
      h('li', {}, 'Aquí, pulsa ', h('strong', {}, 'Quitar este panel y conectar'), ' y escribe ese código. Nunca pulses «Empezar».'));
  return h('div', { class: 'aviso aviso-otro-panel' },
    h('span', { class: 'aviso-ico' }, icono('aparato')),
    h('div', {}, h('h2', { tabindex: '-1' }, titulo), h('p', {}, explica), pasos,
      h('p', { class: 'ayuda' }, textoPresupuestosAqui(D.listar().length)),
      h('div', { class: 'botones' }, h('button', { type: 'button', class: 'btn btn-pri', onclick: () => quitarYConectar(codigo) }, 'Quitar este panel y conectar'))));
}

export async function vistaNube() {
  if (!N.configurada()) {
    vista('Tus aparatos y la nube', migas(), h('h1', {}, 'Tus aparatos y la nube'),
      seccion('n-no', 'Copia en la nube',
        h('p', {}, 'La copia en la nube todavía no está activada en esta web. Mientras tanto, tus presupuestos se guardan, cifrados, solo en este aparato.'),
        h('p', {}, 'Para no perderlos, guarda una copia de seguridad de vez en cuando.'),
        h('div', { class: 'botones' }, h('a', { class: 'btn btn-sec', href: '#/ajustes/copias' }, 'Copias de seguridad'))));
    return;
  }
  if (!N.activada()) {
    // Si ya la tuvo (la borró él, o se borró desde otro aparato), se vuelve a activar con su llave, sin el código.
    const volver = N.copiaBorrada() || N.copiaPerdida();
    const id = uid('act');
    const entrada = h('input', { id, type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-describedby': `${id}-a` });
    const msg = h('p', { class: 'campo-error', role: 'alert' });
    const boton = h('button', { type: 'submit', class: volver ? 'btn btn-sec' : 'btn btn-pri' }, 'Activar');
    const form = h('form', { class: 'form-activar', novalidate: true, hidden: volver },
      h('div', { class: 'campo campo-medio' }, h('label', { for: id }, 'Código de activación'), entrada,
        h('p', { class: 'ayuda', id: `${id}-a` }, 'El que te dieron junto con el enlace del panel.')),
      msg, h('div', { class: 'botones' }, boton));
    // Si la nube la usa otro panel, en su lugar se explica qué hacer (y ya no se ofrece activarla aquí).
    const zonaOtro = h('div', {});
    let avisoVolver = null;
    let seccionActivar = null;
    const ponerOtroPanel = (o) => {
      zonaOtro.replaceChildren(bloqueOtroPanel(o));
      if (avisoVolver) avisoVolver.hidden = true;
      if (seccionActivar) seccionActivar.hidden = true;
      zonaOtro.querySelector('h2').focus();
    };
    const esOtroPanel = (err) => err.codigo === 'sin-sitio' || err.codigo === 'cuenta-ocupada';
    const msgVolver = h('p', { class: 'campo-error', role: 'alert' });
    const btnVolver = volver ? h('button', { type: 'button', class: 'btn btn-pri', onclick: async () => {
      msgVolver.textContent = '';
      btnVolver.disabled = true;
      btnVolver.textContent = 'Activando…';
      try {
        await N.activar('', { esperar: false, reactivar: true });
        avisar('Copia en la nube activada otra vez. Tus presupuestos se están subiendo.');
        await vistaNube();
      } catch (err) {
        btnVolver.disabled = false;
        btnVolver.textContent = 'Volver a activarla';
        if (esOtroPanel(err)) ponerOtroPanel({ motivo: 'activacion' });
        else if (err.codigo === 'codigo-no-valido') {
          // La nube ya no la conoce (se borró antes de poder reactivarla así): hace falta el código.
          msgVolver.textContent = 'Esta vez hace falta el código de activación: escríbelo aquí debajo.';
          form.hidden = false;
          entrada.focus();
        } else msgVolver.textContent = textoError(err);
      }
    } }, 'Volver a activarla') : null;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.textContent = '';
      boton.disabled = true;
      boton.textContent = 'Activando…';
      try { await activarNube(entrada.value.trim()); await vistaNube(); } catch (err) {
        boton.disabled = false;
        boton.textContent = 'Activar';
        if (esOtroPanel(err)) { ponerOtroPanel({ motivo: 'activacion' }); return; }
        // El servidor no lo da por bueno, y tiene la forma del código para conectar: es eso lo que ha escrito.
        if (err.codigo === 'codigo-no-valido' && pareceCodigoVinculo(entrada.value)) {
          ponerOtroPanel({ motivo: 'codigo', codigo: C.normalizarCodigo(entrada.value) });
          return;
        }
        msg.textContent = err.codigo === 'codigo-no-valido' && pareceLlave(entrada.value)
          ? 'Esa es la llave de emergencia, no el código de activación. El código de activación es el que te dieron junto con el enlace del panel.'
          : textoError(err);
        entrada.focus();
      }
    });
    avisoVolver = volver ? h('div', { class: 'aviso' }, h('span', { class: 'aviso-ico' }, icono('nubeNo')),
      h('p', {}, N.copiaBorrada()
        ? 'Borraste la copia de la nube. Tus presupuestos siguen en este aparato. Si quieres volver a tenerla, pulsa «Volver a activarla»: no hace falta el código.'
        : 'La copia en la nube se ha borrado desde otro aparato y ya no reconoce este panel. Tus presupuestos siguen aquí. Si quieres volver a tenerla, pulsa «Volver a activarla»: no hace falta el código.')) : null;
    seccionActivar = seccion('n-activar', volver ? 'Vuelve a activar la copia en la nube' : 'Activa la copia en la nube',
      h('p', {}, 'Con ella tienes los mismos presupuestos en el móvil y en el ordenador, y no se pierden aunque pierdas el móvil.'),
      h('p', {}, N.conRescate()
        ? 'Se suben cifrados con tu llave: Cloudflare, donde se guardan, no puede leerlos. También se guarda una copia de tu llave cerrada con la llave maestra de quien te preparó el panel: si un día olvidas el PIN y pierdes la llave, con ella te devuelve el acceso (y por eso también podría abrir tus presupuestos).'
        : 'Se suben cifrados con tu llave: en la nube nadie puede leerlos, solo tus aparatos.'),
      volver ? [h('div', { class: 'botones' }, btnVolver), msgVolver] : null,
      form);
    vista('Tus aparatos y la nube', migas(), h('h1', {}, 'Tus aparatos y la nube'), zonaOtro, avisoVolver, seccionActivar);
    if (otroPanel) { const o = otroPanel; otroPanel = null; ponerOtroPanel(o); }
    return;
  }
  otroPanel = null;
  const situacion = h('div', { class: 'situacion', role: 'status' });
  pintarSituacion(situacion);
  const quitar = N.alCambiar(() => { if (!situacion.isConnected) { quitar(); return; } pintarSituacion(situacion); });
  const ocupa = h('p', { class: 'ayuda' });
  N.resumenNube().then((r) => {
    if (ocupa.isConnected) ocupa.textContent = `Ocupa ${numero(Math.max(0.01, r.bytes / 1048576), 2)} MB en la nube.`;
  }).catch(() => {});
  vista('Tus aparatos y la nube', migas(), h('h1', {}, 'Tus aparatos y la nube'),
    seccion('n-estado', 'Copia en la nube',
      situacion,
      ocupa,
      h('div', { class: 'botones' }, h('button', { type: 'button', class: 'btn btn-sec', onclick: () => N.sincronizar() }, 'Actualizar ahora'))),
    seccion('n-aparatos', 'Conectar otro aparato',
      h('p', {}, 'Para tener el panel también en el ordenador, en la tableta o en un móvil nuevo, con los mismos presupuestos.'),
      h('div', { class: 'botones' }, h('button', { type: 'button', class: 'btn btn-pri', onclick: conectarAparato }, icono('aparato'), 'Conectar otro aparato'))),
    seccion('n-borrar', 'Borrar la copia de la nube',
      h('p', {}, 'Los presupuestos se quedan en tus aparatos, pero dejan de estar al día entre ellos.'),
      h('div', { class: 'botones' }, h('button', { type: 'button', class: 'btn btn-ter btn-peligro', onclick: borrarNube }, 'Borrar la copia de la nube'))));
}

/* ───────────── Copias de seguridad en archivo ───────────── */
export async function guardarCopia() {
  const { archivo, exportado, n } = await D.exportarCifrado(B.credencialesNube().cuenta);
  const nombre = `copia-presupuestos-aquareforma-${hoyISO()}.json`;
  descargar(new Blob([JSON.stringify(archivo)], { type: 'application/json' }), nombre);
  escribirLS(COPIA.CLAVE_COPIA, exportado);
  avisar(`Copia guardada (${n === 1 ? '1 presupuesto' : `${n} presupuestos`}): ${nombre}. Está en tus descargas.`);
}

/** Pide la llave de emergencia de otro panel (para abrir una copia suya). Devuelve sus bytes o null. */
function pedirOtraLlave() {
  return new Promise((ok) => {
    let llave = null;
    const id = uid('otra');
    const entrada = h('textarea', { id, class: 'campo-llave campo-llave-larga', rows: 2, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
    const msg = h('p', { class: 'campo-error', role: 'alert' });
    const dlg = dialogo({
      titulo: 'Esta copia es de otro panel',
      cuerpo: [h('p', { class: 'dialogo-texto' }, 'Se guardó con otra llave de emergencia (la de un panel anterior). Para abrirla, escribe esa llave.'),
        h('div', { class: 'campo' }, h('label', { for: id }, 'Llave de emergencia de esa copia'), entrada), msg],
      botones: [
        h('button', { type: 'button', class: 'btn btn-pri', onclick: () => {
          try { llave = C.llaveDeCodigo(entrada.value); dlg.close(); } catch (e) { msg.textContent = textoError(e); entrada.focus(); }
        } }, 'Abrir la copia'),
        h('button', { type: 'button', class: 'btn btn-ter', onclick: () => dlg.close() }, 'Cancelar')
      ],
      alCerrar: () => ok(llave)
    });
    entrada.focus();
  });
}

export async function recuperarCopia(archivo) {
  let datos;
  try { datos = JSON.parse(await archivo.text()); } catch (e) { throw new Error('Este archivo no es una copia de seguridad de los presupuestos de Aquareforma.'); }
  // Con la nube al día se sabe qué presupuestos se han borrado después de la copia: esos vuelven a ponerse.
  if (N.activada()) await N.sincronizar();
  let r;
  if (datos?.formato === D.FORMATO_CIFRADO) {
    try {
      r = await D.importarCifrado(datos, { cuenta: B.credencialesNube().cuenta });
    } catch (e) {
      if (e.codigo !== 'otra-llave') throw e;
      let intentos = 0;
      for (;;) {
        const llave = await pedirOtraLlave();
        if (!llave) return null;
        try { r = await D.importarCifrado(datos, { llave }); break; } catch (e2) {
          if (e2.codigo !== 'llave-mal' || ++intentos >= 3) throw e2;
          avisar('Esa llave no abre esta copia. Revísala.', { error: true });
        }
      }
    }
  } else {
    r = await D.importarTodo(datos);
  }
  // Lo recuperado ya está en ese archivo: cuenta como copia si es más reciente que la última de aquí.
  if (typeof datos.exportado === 'string' && datos.exportado > leerLS(COPIA.CLAVE_COPIA)) escribirLS(COPIA.CLAVE_COPIA, datos.exportado);
  return r;
}

function textoRecuperada({ nuevos, actualizados, ajustes }) {
  const partes = [];
  if (nuevos) partes.push(nuevos === 1 ? '1 presupuesto que no tenías' : `${nuevos} presupuestos que no tenías`);
  if (actualizados) partes.push(actualizados === 1 ? '1 más reciente que el tuyo' : `${actualizados} más recientes que los tuyos`);
  if (ajustes) partes.push('los datos de tu empresa');
  if (!partes.length) return 'Copia recuperada. Ya tenías todo lo que había en ella.';
  const ultimo = partes.pop();
  return `Copia recuperada: ${partes.length ? `${partes.join(', ')} y ${ultimo}` : ultimo}.`;
}

export function vistaCopias() {
  const ultima = leerLS(COPIA.CLAVE_COPIA);
  const entrada = h('input', { type: 'file', accept: 'application/json,.json', class: 'vh', id: 'copia-archivo', tabindex: '-1' });
  entrada.addEventListener('change', async () => {
    const f = entrada.files?.[0];
    entrada.value = '';
    if (!f) return;
    try {
      const r = await recuperarCopia(f);
      if (r) { avisar(textoRecuperada(r)); vistaCopias(); }
    } catch (e) { avisar(`No se ha podido recuperar la copia: ${textoError(e)}`, { error: true }); }
  });
  vista('Copias de seguridad', migas(), h('h1', {}, 'Copias de seguridad'),
    seccion('c-guardar', 'Guardar una copia',
      h('p', {}, 'Un archivo con todos tus presupuestos y los ajustes (logo y firma incluidos). Va cifrado: se abre en tu panel, o con tu llave de emergencia.'),
      N.activada() ? h('p', { class: 'ayuda' }, 'Con la copia en la nube activada no hace falta, pero tener una en el ordenador o en un pendrive nunca sobra.') : null,
      h('p', { class: 'ayuda' }, ultima ? `La última la guardaste el ${fechaDe(ultima)}.` : 'Todavía no has guardado ninguna en este aparato.'),
      h('div', { class: 'botones' }, h('button', { type: 'button', class: 'btn btn-pri', onclick: async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        try { await guardarCopia(); } catch (err) { avisar(`No se ha podido guardar la copia: ${textoError(err)}`, { error: true }); } finally { b.disabled = false; }
      } }, 'Guardar copia'))),
    seccion('c-recuperar', 'Recuperar una copia',
      h('p', {}, 'Añade los presupuestos que falten y, de los que ya están, se queda con la versión más reciente. No borra nada.'),
      h('div', { class: 'botones' }, h('button', { type: 'button', class: 'btn btn-sec', onclick: () => entrada.click() }, 'Elegir el archivo'), entrada)));
}
