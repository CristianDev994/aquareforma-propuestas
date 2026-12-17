/* ==========================================================================
   Aquareforma · Propuesta 5 «Tu primer chapuzón» — solicitudes
   Los formularios de la página («Hablemos de tu obra» y «Trabaja con nosotros») y la ventana «Pedir presupuesto»,
   que abren el configurador de la piscina, el asistente de reformas, el comprobador de zonas, el plan de
   mantenimiento y la página de las obras. Script clásico con defer, sin librerías. No guarda nada en el navegador:
   ni cookies ni almacenamiento; las fotos se preparan en memoria y se sueltan al enviarlas o quitarlas.

   Quien lo manda elige cómo quiere que le contesten (WhatsApp, llamada o email). Dos modos:
   - En aquareformaw.com (con <meta name="aqf-solicitudes">, que pone sitio/construir.mjs): la solicitud va a la web
     (POST /api/solicitud, sitio/src/web.js) y le llega a Diego a su correo, con las fotos. Si falla, se ofrece
     mandarla por WhatsApp, llamar o copiar el mensaje, sin perder lo escrito.
   - En la propuesta (GitHub Pages o abierta en local, sin servidor): se abre WhatsApp o el correo con el mensaje
     escrito, como antes.
   Para abrir la ventana desde otro script: window.AQF.solicitud.abrir({ tipo, origen, titulo, detalle, precio, zona,
   tituloVentana, disparador }). Un enlace con data-solicitud="tipo" la abre también (y sin este script, sigue su href).
   ========================================================================== */
(function () {
  'use strict';

  const doc = document, html = doc.documentElement;
  const AQF = window.AQF = window.AQF || {};
  if (AQF.solicitud) return;

  /* Datos de contacto: los mismos que en js/main.js */
  const TELEFONO_WA = '34698930488';
  const TELEFONO_VER = '698 930 488';
  const EMAIL = 'dwvg2025@hotmail.com';
  const HORARIO = 'de lunes a sábado, de 8:00 a 18:00';
  const meta = doc.querySelector('meta[name="aqf-solicitudes"]');
  const API = meta ? meta.getAttribute('content') : '';
  const MAX_FOTOS = 6, LADO_FOTO = 1600, CALIDAD_FOTO = 0.8;

  const $ = (s, c) => (c || doc).querySelector(s);
  const $$ = (s, c) => Array.prototype.slice.call((c || doc).querySelectorAll(s));
  const escapar = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mayuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const enlaceWA = (texto) => 'https://wa.me/' + TELEFONO_WA + (texto ? '?text=' + encodeURIComponent(texto) : '');
  const enlaceEmail = (asunto, cuerpo) => 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(asunto) + '&body=' + encodeURIComponent(cuerpo);

  /* Iconos propios (la página de obras no tiene todos los del sprite) */
  const TRAZO = 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
  const ICONOS = {
    wa: '<path ' + TRAZO + ' d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z"/><path fill="currentColor" d="M9 7.6c.2-.4.4-.4.7-.4h.5c.2 0 .4 0 .6.5l.8 1.8c.1.2.1.4 0 .6l-.6.8c-.1.2-.1.3 0 .5.6 1.1 1.5 2 2.6 2.6.2.1.4.1.5 0l.8-.9c.2-.2.4-.2.6-.1l1.8.9c.3.1.4.3.4.5 0 .5-.2 1.4-1 1.9-.7.4-1.6.5-2.5.2a8.6 8.6 0 0 1-3.5-2.1 8.4 8.4 0 0 1-2.4-3.5c-.4-1.2-.2-2.4.7-3.3z"/>',
    tel: '<path fill="currentColor" d="M6.6 2.8c.5-.2 1-.1 1.4.3l2.3 2.6c.4.5.5 1.1.2 1.7l-1.1 2c1 2 2.6 3.6 4.6 4.6l2-1.1c.6-.3 1.2-.2 1.7.2l2.6 2.3c.4.4.5.9.3 1.4l-.9 2.4c-.3.8-1.1 1.3-2 1.2C10.6 19.7 4.3 13.4 3.6 6.3c-.1-.9.4-1.7 1.2-2z"/>',
    mail: '<path ' + TRAZO + ' d="M3.5 6.5h17v11h-17z"/><path ' + TRAZO + ' d="m4 7 8 6 8-6"/>',
    x: '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="m6 6 12 12M18 6 6 18"/>',
    check: '<path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="m5 12.5 4.5 4.5L19 7.5"/>',
    camara: '<path ' + TRAZO + ' d="M3.5 8h4l1.6-2.5h5.8L16.5 8h4v11h-17z"/><circle cx="12" cy="13" r="3.6" ' + TRAZO + '/>',
    enviar: '<path ' + TRAZO + ' d="M20.5 3.5 3.6 10.4l6.7 3.2 3.2 6.8z"/><path ' + TRAZO + ' d="m10.3 13.6 5-5"/>',
    copiar: '<rect x="8.5" y="8.5" width="11" height="11" rx="2" ' + TRAZO + '/><path ' + TRAZO + ' d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
    aviso: '<path ' + TRAZO + ' d="M12 3.8 21 19.5H3z"/><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M12 9.8v4.4M12 17.2v.1"/>'
  };
  const ico = (n) => '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICONOS[n] + '</svg>';

  /* ------------------------------------------------------------ teléfono y email */
  const cifras = (t) => String(t).replace(/\D/g, '');
  function telefonoValido(v) {
    const n = cifras(v).length;
    return /^[+\d\s().-]+$/.test(v) && n >= 9 && n <= 15;
  }
  /** 600 123 456 si es español (con o sin +34); los demás, como los escribió. */
  function telefonoBonito(v) {
    const s = String(v || '').trim();
    let d = cifras(s);
    if (/^(\+|00)34/.test(s.replace(/\s/g, '')) && d.length === (s.startsWith('+') ? 11 : 13)) d = d.slice(s.startsWith('+') ? 2 : 4);
    if (d.length === 9 && /^[6789]/.test(d) && !/^(\+|00)(?!34)/.test(s)) return d.replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3');
    return s;
  }
  const RE_EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;
  // Faltas de dedo en los correos más usados: solo se sugiere, nunca se cambia solo
  const DOMINIOS = ['gmail.com', 'hotmail.com', 'hotmail.es', 'outlook.com', 'outlook.es', 'yahoo.com', 'yahoo.es', 'icloud.com', 'live.com', 'msn.com', 'telefonica.net', 'movistar.es'];
  const TLD_MAL = { con: 'com', cmo: 'com', cm: 'com', co: 'com', comm: 'com', om: 'com', vom: 'com', xom: 'com', ess: 'es', se: 'es', esp: 'es', nte: 'net', ner: 'net' };
  function distancia(a, b) {
    const d = [];
    for (let i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (let j = 0; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        const c = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }
  function sugerirEmail(v) {
    const m = /^([^@\s]+)@([^@\s]+)\.([a-z]+)$/i.exec(String(v).trim().toLowerCase());
    if (!m) return '';
    const usuario = m[1], nombre = m[2], tld = TLD_MAL[m[3]] || m[3], actual = m[2] + '.' + m[3];
    if (DOMINIOS.indexOf(actual) >= 0) return '';
    let mejor = '';
    DOMINIOS.forEach((dom) => {
      const p = dom.lastIndexOf('.'), dn = dom.slice(0, p), dt = dom.slice(p + 1);
      if (dt === tld && (dn === nombre || distancia(nombre, dn) <= (dn.length > 5 ? 2 : 1)) && !mejor) mejor = dom;
    });
    return mejor && mejor !== actual ? usuario + '@' + mejor : '';
  }

  /* ------------------------------------------------------------ textos de la solicitud */
  const HORARIOS = { mananas: 'por la mañana', tardes: 'por la tarde', cualquiera: 'a cualquier hora' };
  const INTRO = {
    piscina: 'He diseñado mi piscina en la web de Aquareforma y quiero pedir presupuesto.',
    reforma: 'He calculado mi reforma en la web de Aquareforma y quiero pedir presupuesto.',
    visita: 'Quería pedir una visita para un presupuesto.',
    mantenimiento: 'Me interesa el plan de mantenimiento de piscina por cuota. Avísame cuando esté.',
    trabajo: 'Me gustaría trabajar con vosotros.',
    obras: 'He visto vuestras obras en la web y quiero pedir presupuesto.',
    contacto: 'Te escribo desde la web de Aquareforma.'
  };
  const ASUNTOS = {
    piscina: 'Presupuesto de piscina', reforma: 'Presupuesto de reforma', visita: 'Visita para presupuesto',
    mantenimiento: 'Plan de mantenimiento de piscina', trabajo: 'Trabaja con nosotros', obras: 'Presupuesto', contacto: 'Presupuesto'
  };
  /** El mensaje para WhatsApp o el correo (sin servidor, o si el envío falla, o para adelantárselo por WhatsApp). */
  function textoSolicitud(d, ref) {
    const L = ['Hola Diego, soy ' + d.nombre + '. ' + (INTRO[d.tipo] || INTRO.contacto)];
    if (ref) L.push('Ya te la he mandado desde la web (referencia ' + ref + ').');
    L.push('');
    if (d.necesidad) L.push('- Necesito: ' + d.necesidad);
    if (d.oficio) L.push('- Oficio: ' + d.oficio);
    if (d.experiencia) L.push('- Experiencia: ' + d.experiencia);
    (d.detalle || []).forEach((x) => L.push('- ' + x[0] + ': ' + x[1]));
    if (d.zona) L.push('- Zona: ' + d.zona);
    if (d.telefono) L.push('- Teléfono: ' + telefonoBonito(d.telefono));
    if (d.email) L.push('- Email: ' + d.email);
    L.push('- ' + (d.contacto === 'llamada' ? 'Prefiero que me llames' + (HORARIOS[d.horario] && d.horario !== 'cualquiera' ? ' ' + HORARIOS[d.horario] : '')
      : d.contacto === 'email' ? 'Prefiero que me contestes por email' : 'Prefiero que me contestes por WhatsApp'));
    if (d.mensaje) L.push('', d.mensaje);
    return L.join('\n');
  }
  const asuntoSolicitud = (d) => (ASUNTOS[d.tipo] || 'Presupuesto') + (d.titulo || d.necesidad ? ': ' + (d.titulo || d.necesidad) : '') + (d.zona ? ' en ' + d.zona : '');

  /* ------------------------------------------------------------ fotos */
  function cargarImagen(archivo) {
    return new Promise((ok, mal) => {
      const url = URL.createObjectURL(archivo), img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); ok(img); };
      img.onerror = () => { URL.revokeObjectURL(url); mal(new Error('imagen')); };
      img.src = url;
    });
  }
  /** La foto, girada como se hizo y con 1600 px de lado como mucho, en JPG: unos 300-500 kB en vez de 3-5 MB. */
  async function reducir(archivo) {
    let fuente = null, w = 0, h = 0;
    if (window.createImageBitmap) {
      try { fuente = await createImageBitmap(archivo, { imageOrientation: 'from-image' }); w = fuente.width; h = fuente.height; } catch (e) { fuente = null; }
    }
    if (!fuente) { fuente = await cargarImagen(archivo); w = fuente.naturalWidth; h = fuente.naturalHeight; }
    if (!w || !h) throw new Error('vacía');
    const k = Math.min(1, LADO_FOTO / Math.max(w, h));
    const lienzo = doc.createElement('canvas');
    lienzo.width = Math.max(1, Math.round(w * k));
    lienzo.height = Math.max(1, Math.round(h * k));
    const ctx = lienzo.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(fuente, 0, 0, lienzo.width, lienzo.height);
    if (fuente.close) fuente.close();
    const blob = await new Promise((ok) => lienzo.toBlob(ok, 'image/jpeg', CALIDAD_FOTO));
    lienzo.width = lienzo.height = 0;
    if (!blob) throw new Error('jpg');
    return blob;
  }
  function selectorFotos(raiz) {
    const input = $('[data-fotos-input]', raiz), lista = $('[data-fotos-lista]', raiz), error = $('.error', raiz);
    const texto = $('[data-fotos-texto]', raiz), cuenta = $('[data-fotos-cuenta]', raiz);
    let fotos = [], pendientes = 0;
    const avisar = (m) => { error.textContent = m; error.hidden = !m; };
    function pintar() {
      lista.innerHTML = '';
      fotos.forEach((f, i) => {
        const li = doc.createElement('li');
        li.className = 'foto-mini';
        li.innerHTML = '<img alt="Foto ' + (i + 1) + '" src="' + f.url + '"><button type="button" class="foto-quitar">' + ico('x') + '<span class="vh">Quitar la foto ' + (i + 1) + '</span></button>';
        $('button', li).addEventListener('click', () => quitar(i));
        lista.appendChild(li);
      });
      for (let k = 0; k < pendientes; k++) {
        const li = doc.createElement('li');
        li.className = 'foto-mini foto-cargando';
        li.innerHTML = '<span class="vh">Preparando una foto…</span>';
        lista.appendChild(li);
      }
      lista.hidden = !fotos.length && !pendientes;
      texto.textContent = fotos.length ? 'Añadir más fotos' : 'Añadir fotos';
      const llenas = fotos.length + pendientes >= MAX_FOTOS;
      input.disabled = llenas;
      raiz.classList.toggle('fotos-llenas', llenas);
      cuenta.textContent = pendientes ? 'Preparando ' + (pendientes === 1 ? 'una foto' : pendientes + ' fotos') + '…'
        : fotos.length ? (fotos.length === 1 ? 'Una foto añadida.' : fotos.length + ' fotos añadidas.') : '';
    }
    function quitar(i) {
      URL.revokeObjectURL(fotos[i].url);
      fotos.splice(i, 1);
      avisar('');
      pintar();
      const siguiente = $$('.foto-quitar', lista)[Math.min(i, fotos.length - 1)];
      (siguiente || input).focus();
    }
    input.addEventListener('change', async () => {
      const archivos = Array.prototype.slice.call(input.files || []);
      input.value = '';
      avisar('');
      const caben = MAX_FOTOS - fotos.length - pendientes;
      if (archivos.length > caben) avisar('Caben ' + MAX_FOTOS + ' fotos. Si tienes más, mándaselas a Diego por WhatsApp cuando te conteste.');
      const elegidas = archivos.slice(0, Math.max(0, caben));
      pendientes += elegidas.length;
      pintar();
      for (const a of elegidas) {
        try {
          if (a.type && !/^image\//.test(a.type)) throw new Error('tipo');
          const blob = await reducir(a);
          fotos.push({ blob: blob, url: URL.createObjectURL(blob) });
        } catch (e) {
          avisar('No hemos podido abrir «' + a.name + '»' + (/\.(heic|heif)$/i.test(a.name) ? ' (es del iPhone, en formato HEIC)' : '') + '. Prueba con otra, o mándasela a Diego por WhatsApp cuando te conteste.');
        }
        pendientes--;
        pintar();
      }
    });
    return {
      lista: () => fotos.map((f) => f.blob),
      cuantas: () => fotos.length,
      ocupado: () => pendientes > 0,
      vaciar() { fotos.forEach((f) => URL.revokeObjectURL(f.url)); fotos = []; pendientes = 0; avisar(''); pintar(); }
    };
  }

  /* ------------------------------------------------------------ piezas del formulario */
  function htmlFotos(p) {
    return '<div class="campo campo-ancho fotos" data-fotos>' +
      '<span class="campo-etq"><span data-fotos-etq>Fotos de la obra</span> <span class="opcional">(opcional, hasta ' + MAX_FOTOS + ')</span></span>' +
      '<p class="ayuda" id="' + p + '-fotos-ayuda" data-fotos-ayuda>Ayudan a Diego a darte un precio más ajustado.</p>' +
      '<ul class="fotos-lista" data-fotos-lista hidden></ul>' +
      '<label class="btn btn-claro btn-peq fotos-boton">' + ico('camara') + '<span data-fotos-texto>Añadir fotos</span>' +
        '<input class="vh" type="file" accept="image/*" multiple data-fotos-input aria-describedby="' + p + '-fotos-ayuda ' + p + '-fotos-err"></label>' +
      '<p class="vh" aria-live="polite" data-fotos-cuenta></p>' +
      '<p class="error" id="' + p + '-fotos-err" hidden></p>' +
    '</div>';
  }
  function htmlVia(valor, texto, icono, marcada) {
    return '<label class="via-opcion"><input type="radio" name="contacto" value="' + valor + '"' + (marcada ? ' checked' : '') + '>' +
      '<span class="via-caja">' + ico(icono) + '<span>' + texto + '</span></span></label>';
  }
  function htmlDatos(p) {
    return '<p class="form-seccion campo-ancho">Tus datos</p>' +
      '<div class="campo campo-ancho" data-campo="nombre"><label for="' + p + '-nombre">Nombre</label>' +
        '<input id="' + p + '-nombre" name="nombre" type="text" autocomplete="name" autocapitalize="words" maxlength="80" required aria-describedby="' + p + '-nombre-err">' +
        '<p class="error" id="' + p + '-nombre-err" hidden></p></div>' +
      '<fieldset class="campo campo-ancho via" data-campo="contacto"><legend>¿Cómo prefieres que te contestemos?</legend>' +
        '<div class="via-opciones">' + htmlVia('whatsapp', 'WhatsApp', 'wa', true) + htmlVia('llamada', 'Llamada', 'tel') + htmlVia('email', 'Email', 'mail') + '</div>' +
      '</fieldset>' +
      '<div class="campo" data-campo="telefono"><label for="' + p + '-telefono"><span data-etq>Tu WhatsApp</span> <span class="opcional" data-opc hidden>(opcional)</span></label>' +
        '<input id="' + p + '-telefono" name="telefono" type="tel" autocomplete="tel" inputmode="tel" maxlength="30" placeholder="600 123 456" aria-describedby="' + p + '-telefono-ayuda ' + p + '-telefono-err">' +
        '<p class="ayuda" id="' + p + '-telefono-ayuda">Si no es español, con su prefijo (+44…).</p>' +
        '<p class="error" id="' + p + '-telefono-err" hidden></p></div>' +
      '<div class="campo" data-campo="email"><label for="' + p + '-email"><span data-etq>Email</span> <span class="opcional" data-opc>(opcional)</span></label>' +
        '<input id="' + p + '-email" name="email" type="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" maxlength="120" aria-describedby="' + p + '-email-ayuda ' + p + '-email-err">' +
        '<p class="ayuda" id="' + p + '-email-ayuda" data-email-ayuda>Para mandarte el presupuesto por escrito.</p>' +
        '<p class="sugerencia" data-sugerencia hidden></p>' +
        '<p class="error" id="' + p + '-email-err" hidden></p></div>' +
      '<div class="campo" data-campo="horario" hidden><label for="' + p + '-horario">¿Cuándo te viene mejor?</label>' +
        '<select id="' + p + '-horario" name="horario"><option value="cualquiera">A cualquier hora, de 8:00 a 18:00</option><option value="mananas">Por la mañana</option><option value="tardes">Por la tarde</option></select></div>';
  }
  function htmlEnvio(boton) {
    return '<div class="hp" aria-hidden="true"><label>No escribas aquí <input type="text" name="aqf_hp" tabindex="-1" autocomplete="off"></label></div>' +
      '<div class="form-acciones campo-ancho"><button class="btn btn-sol btn-grande btn-enviar" type="submit" data-enviar>' + ico('enviar') + '<span data-enviar-texto>' + escapar(boton) + '</span></button></div>' +
      '<p class="form-nota campo-ancho" data-form-nota></p>' +
      '<p class="form-privacidad campo-ancho" data-privacidad></p>' +
      '<div class="form-estado campo-ancho" data-form-estado role="status" aria-live="polite"></div>';
  }
  function textoNota(via) {
    if (!API) return via === 'email' ? 'Se abre tu correo con el mensaje escrito: solo tienes que enviarlo.' : 'Se abre WhatsApp con tu mensaje escrito: solo tienes que enviarlo.';
    return 'Le llega a Diego a su correo y ' + (via === 'llamada' ? 'te llama' : via === 'email' ? 'te contesta por email' : 'te contesta por WhatsApp') + ', ' + HORARIO + '.';
  }
  function textoPrivacidad(tipo) {
    if (!API) return '';
    return 'Tus datos solo los usa Aquareforma para ' + (tipo === 'trabajo' ? 'valorar tu candidatura y contestarte' : 'contestarte y preparar tu presupuesto') +
      ': le llegan a Diego por correo y no se ceden a nadie. Más información y tus derechos, en la <a href="/privacidad">política de privacidad</a>.';
  }

  /* ------------------------------------------------------------ el formulario */
  const ERRORES = {
    nombre: 'Escribe tu nombre para que Diego sepa con quién habla.',
    necesidad: 'Elige qué necesitas.',
    zona: 'Escribe el pueblo o la zona de la obra.',
    mensaje: 'Cuéntanos en una frase qué necesitas.',
    oficio: 'Elige tu oficio.',
    experiencia: 'Elige tus años de experiencia.',
    telefono: { whatsapp: 'Escribe tu número de WhatsApp para que Diego pueda contestarte.', llamada: 'Escribe tu teléfono para que Diego pueda llamarte.' },
    telefonoMal: 'Revisa el teléfono: debería ser como 600 123 456 (si no es español, con su prefijo, +44…).',
    email: 'Escribe tu email para que Diego pueda contestarte.',
    emailMal: 'Revisa el email: debería ser como nombre@gmail.com.'
  };
  const MOTIVOS = {
    'sin-red': 'No hay conexión a internet. Tus datos siguen aquí: vuelve a enviarlo cuando tengas cobertura.',
    lento: 'La conexión va muy lenta y no ha llegado a enviarse. Tus datos siguen aquí: prueba otra vez.',
    red: 'No hemos podido conectar con la web. Tus datos siguen aquí: prueba otra vez.',
    limite: 'Se han enviado varias solicitudes seguidas desde tu conexión. Espera un minuto y vuelve a probar.',
    grande: 'Las fotos pesan demasiado para enviarlas. Quita alguna y vuelve a probar.',
    ocupado: 'Ahora mismo no se puede enviar. Prueba dentro de unos minutos.',
    pausa: 'Ahora mismo la web no puede enviar solicitudes.',
    servidor: 'No se ha podido enviar ahora mismo. Tus datos siguen aquí: prueba otra vez.'
  };

  /**
   * Prepara un formulario: le pone sus piezas (fotos, tus datos y el envío, donde están los huecos data-hueco) y lo
   * hace funcionar. op: { prefijo, tipo, origen, boton, contexto() → { titulo, detalle }, dialogo, alCerrar }.
   * op se puede cambiar después (la ventana lo cambia cada vez que se abre).
   */
  function prepararFormulario(form, op) {
    const p = op.prefijo;
    const hueco = (n) => $('[data-hueco="' + n + '"]', form);
    if (hueco('fotos')) hueco('fotos').outerHTML = API ? htmlFotos(p) : '';
    if (hueco('datos')) hueco('datos').outerHTML = htmlDatos(p);
    if (hueco('envio')) hueco('envio').outerHTML = htmlEnvio(op.boton);

    const el = (n) => form.elements[n];
    const boton = $('[data-enviar]', form), botonTexto = $('[data-enviar-texto]', form);
    const nota = $('[data-form-nota]', form), privacidad = $('[data-privacidad]', form), estado = $('[data-form-estado]', form);
    const fotos = $('[data-fotos]', form) ? selectorFotos($('[data-fotos]', form)) : null;
    const oscuro = form.classList.contains('formulario-oscuro');
    let enviando = false;

    const via = () => { const r = $('input[name="contacto"]:checked', form); return r ? r.value : 'whatsapp'; };
    const visibles = () => $$('input, select, textarea', form).filter((c) => c.name && c.name !== 'aqf_hp' && c.type !== 'file' && c.type !== 'radio' && !c.closest('[hidden]'));

    function mostrar(c, msg) {
      const e = doc.getElementById(c.id + '-err');
      if (!e) return;
      e.textContent = msg;
      e.hidden = !msg;
      if (msg) c.setAttribute('aria-invalid', 'true'); else c.removeAttribute('aria-invalid');
    }
    function errorDe(c) {
      const v = c.value.trim();
      if (c.required && !v) {
        if (c.dataset.error) return c.dataset.error;   // un texto propio del campo (la zona de «Trabaja con nosotros»)
        return c.name === 'telefono' ? (ERRORES.telefono[via()] || ERRORES.telefono.llamada) : (ERRORES[c.name] || 'Rellena este campo.');
      }
      if (c.name === 'telefono' && v && !telefonoValido(v)) return ERRORES.telefonoMal;
      if (c.name === 'email' && v && !RE_EMAIL.test(v)) return ERRORES.emailMal;
      if (c.name === 'nombre' && v.length === 1) return ERRORES.nombre;
      if (c.name === 'mensaje' && c.required && v.length < 4) return ERRORES.mensaje;
      return '';
    }
    function aplicarVia() {
      const v = via(), tel = el('telefono'), mail = el('email');
      const cTel = tel.closest('.campo'), cMail = mail.closest('.campo'), cHor = $('[data-campo="horario"]', form);
      tel.required = v !== 'email';
      mail.required = v === 'email';
      $('[data-etq]', cTel).textContent = v === 'whatsapp' ? 'Tu WhatsApp' : 'Tu teléfono';
      $('[data-opc]', cTel).hidden = tel.required;
      $('[data-etq]', cMail).textContent = v === 'email' ? 'Tu email' : 'Email';
      $('[data-opc]', cMail).hidden = mail.required;
      $('[data-email-ayuda]', cMail).textContent = v === 'email' ? 'Diego te contesta aquí.'
        : op.tipo === 'trabajo' ? 'Por si Diego prefiere escribirte.' : 'Para mandarte el presupuesto por escrito.';
      if (cHor) cHor.hidden = v !== 'llamada';
      [tel, mail].forEach((c) => { if (c.getAttribute('aria-invalid') === 'true') mostrar(c, errorDe(c)); });
      nota.textContent = textoNota(v);
    }
    function ponerEstado(texto) { estado.innerHTML = texto ? '<p>' + escapar(texto) + '</p>' : ''; }
    function textos() {
      botonTexto.textContent = op.boton;
      privacidad.innerHTML = textoPrivacidad(op.tipo);
      aplicarVia();
    }

    // Cada campo: el error al salir de él si ya tiene algo escrito (vacío solo se avisa al enviar), y se quita en
    // cuanto se corrige
    form.addEventListener('focusout', (e) => {
      const c = e.target;
      if (!c.name || c.type === 'radio' || c.type === 'file' || c.name === 'aqf_hp') return;
      if (c.name === 'telefono' && c.value.trim() && telefonoValido(c.value)) c.value = telefonoBonito(c.value);
      if (c.value.trim() || c.getAttribute('aria-invalid') === 'true') mostrar(c, errorDe(c));
    });
    form.addEventListener('input', (e) => {
      const c = e.target;
      if (c.getAttribute && c.getAttribute('aria-invalid') === 'true') mostrar(c, errorDe(c));
      if (c.tagName === 'TEXTAREA') crecer(c);
      if (c.name === 'email') sugerencia();
    });
    form.addEventListener('change', (e) => {
      const c = e.target;
      if (c.name === 'contacto') { aplicarVia(); return; }
      if (c.tagName === 'SELECT') mostrar(c, errorDe(c));
    });
    function crecer(t) {
      t.style.height = 'auto';
      t.style.height = Math.min(t.scrollHeight + 4, 380) + 'px';
    }
    let tSugerencia = 0;
    function sugerencia() {
      clearTimeout(tSugerencia);
      tSugerencia = setTimeout(() => {
        const caja = $('[data-sugerencia]', form), s = sugerirEmail(el('email').value);
        if (!s) { caja.hidden = true; caja.innerHTML = ''; return; }
        caja.innerHTML = '¿Quieres decir <strong>' + escapar(s) + '</strong>? <button type="button" class="enlace-boton">Sí, cámbialo</button>';
        caja.hidden = false;
        $('button', caja).addEventListener('click', () => {
          el('email').value = s;
          caja.hidden = true;
          mostrar(el('email'), errorDe(el('email')));
          el('email').focus();
        });
      }, 500);
    }

    function recoger() {
      const v = (n) => { const c = el(n); return c && c.name && !c.closest('[hidden]') ? c.value.trim() : ''; };
      const ctx = op.contexto ? op.contexto() || {} : {};
      const d = {
        tipo: op.tipo, origen: op.origen || '', titulo: ctx.titulo || '', detalle: ctx.detalle || [],
        nombre: v('nombre'), contacto: via(), telefono: v('telefono'), email: v('email'),
        horario: via() === 'llamada' ? v('horario') : '',
        zona: v('zona'), necesidad: v('necesidad'), oficio: v('oficio'), experiencia: v('experiencia'), mensaje: v('mensaje')
      };
      if (d.telefono && telefonoValido(d.telefono)) d.telefono = telefonoBonito(d.telefono);
      return d;
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (enviando) return;
      if (fotos && fotos.ocupado()) { ponerEstado('Un momento: estamos preparando las fotos.'); return; }
      let primero = null, n = 0;
      visibles().forEach((c) => { const m = errorDe(c); mostrar(c, m); if (m) { n++; if (!primero) primero = c; } });
      if (primero) {
        ponerEstado(n === 1 ? 'Falta un dato: revisa el campo marcado.' : 'Faltan ' + n + ' datos: revisa los campos marcados.');
        primero.focus();
        return;
      }
      const d = recoger();
      if (!API) { sinServidor(d); return; }
      enviar(d);
    });

    /* Sin servidor (la propuesta): se abre WhatsApp o el correo con el mensaje escrito */
    function sinServidor(d) {
      const texto = textoSolicitud(d);
      if (d.contacto === 'email') {
        ponerEstado('Abriendo tu correo con el mensaje escrito. Si no se abre, escríbele a ' + EMAIL + '.');
        window.location.href = enlaceEmail(asuntoSolicitud(d), texto);
      } else {
        ponerEstado('Abriendo WhatsApp con tu mensaje escrito: solo tienes que enviarlo. Si no se abre, llama al ' + TELEFONO_VER + '.');
        window.open(enlaceWA(texto), '_blank', 'noopener');
      }
    }

    function ocupado(si) {
      enviando = si;
      boton.disabled = si;
      boton.classList.toggle('enviando', si);
      form.setAttribute('aria-busy', String(si));
      botonTexto.textContent = si ? (fotos && fotos.cuantas() ? 'Enviando las fotos…' : 'Enviando…') : op.boton;
      if (op.alOcupado) op.alOcupado(si);
    }
    async function enviar(d) {
      ocupado(true);
      ponerEstado('');
      const fd = new FormData();
      Object.keys(d).forEach((k) => {
        if (k === 'detalle') { if (d.detalle.length) fd.append('detalle', JSON.stringify(d.detalle)); }
        else if (d[k]) fd.append(k, d[k]);
      });
      fd.append('aqf_hp', el('aqf_hp') ? el('aqf_hp').value : '');
      fd.append('t', String(Math.round(window.performance ? performance.now() : 99999)));
      if (fotos) fotos.lista().forEach((b, i) => fd.append('fotos', b, 'foto-' + (i + 1) + '.jpg'));
      const ctrl = window.AbortController ? new AbortController() : null;
      const reloj = setTimeout(() => { if (ctrl) ctrl.abort(); }, 60000);
      let r = null, j = null, motivo = '';
      try {
        r = await fetch(API, { method: 'POST', body: fd, credentials: 'same-origin', signal: ctrl ? ctrl.signal : undefined });
        try { j = await r.json(); } catch (e2) { j = null; }
      } catch (err) {
        motivo = navigator.onLine === false ? 'sin-red' : (err && err.name === 'AbortError' ? 'lento' : 'red');
      }
      clearTimeout(reloj);
      ocupado(false);
      if (r && r.ok && j && j.ok) { exito(d, j.ref || ''); return; }
      if (!motivo) {
        const s = r ? r.status : 0;
        motivo = s === 429 ? 'limite' : s === 413 ? 'grande'
          : s === 503 ? (j && j.error === 'no-disponible' ? 'pausa' : 'ocupado')
          : (s === 400 && j && j.campos) ? 'datos' : 'servidor';
      }
      fallo(d, motivo, j && j.campos);
    }

    function fallo(d, motivo, campos) {
      if (motivo === 'datos') {
        let primero = null;
        Object.keys(campos).forEach((k) => {
          const c = el(k);
          if (c && c.id) { mostrar(c, campos[k]); if (!primero) primero = c; }
        });
        if (campos.fotos && fotos) { const e = $('[data-fotos] .error', form); e.textContent = campos.fotos; e.hidden = false; }
        ponerEstado('Revisa los campos marcados y vuelve a enviarlo.');
        if (primero) primero.focus();
        return;
      }
      const texto = textoSolicitud(d);
      estado.innerHTML = '<div class="estado-error" role="alert">' + ico('aviso') + '<div class="estado-error-texto">' +
        '<p><strong>No se ha enviado.</strong> ' + escapar(MOTIVOS[motivo] || MOTIVOS.servidor) + '</p>' +
        '<p>' + (motivo === 'pausa' ? 'Mándasela tú a Diego: por WhatsApp ya va escrita.' : 'O mándasela tú a Diego:') + '</p>' +
        '<div class="fila-botones">' +
          '<a class="btn btn-wa btn-peq" target="_blank" rel="noopener" href="' + escapar(enlaceWA(texto)) + '">' + ico('wa') + 'Por WhatsApp</a>' +
          '<a class="btn btn-claro btn-peq" href="tel:+' + TELEFONO_WA + '">' + ico('tel') + 'Llamar al ' + TELEFONO_VER + '</a>' +
          (navigator.clipboard ? '<button type="button" class="btn btn-claro btn-peq" data-copiar>' + ico('copiar') + 'Copiar el mensaje</button>' : '') +
        '</div><p class="estado-copia" data-copia aria-live="polite"></p></div></div>';
      const copiar = $('[data-copiar]', estado);
      if (copiar) {
        copiar.addEventListener('click', () => {
          const aviso = $('[data-copia]', estado);
          navigator.clipboard.writeText(texto).then(
            () => { aviso.textContent = 'Copiado. Pégalo en WhatsApp o en un email a ' + EMAIL + '.'; },
            () => { aviso.textContent = 'No se ha podido copiar. Escríbele a ' + EMAIL + '.'; });
        });
      }
      boton.focus();
    }

    let panelExito = null;
    function exito(d, ref) {
      const tel = d.telefono;
      const como = d.contacto === 'whatsapp' ? 'te contestará por WhatsApp al ' + tel
        : d.contacto === 'llamada' ? 'te llamará al ' + tel + (d.horario && d.horario !== 'cualquiera' ? ' ' + HORARIOS[d.horario] : '')
          : 'te contestará a ' + d.email;
      panelExito = doc.createElement('div');
      panelExito.className = 'form-exito' + (oscuro ? ' form-exito-oscuro' : '') + (op.dialogo ? ' form-exito-dialogo' : '');
      panelExito.setAttribute('tabindex', '-1');
      panelExito.innerHTML =
        '<span class="exito-icono">' + ico('check') + '</span>' +
        '<h3 class="exito-titulo">' + (d.tipo === 'trabajo' ? '¡Candidatura enviada!' : '¡Solicitud enviada!') + '</h3>' +
        '<p class="exito-texto">Diego ya la tiene en su correo y ' + escapar(como) + '. Suele responder en unas horas, ' + HORARIO + '.</p>' +
        (ref ? '<p class="exito-ref">Referencia <strong>' + escapar(ref) + '</strong></p>' : '') +
        (d.contacto === 'whatsapp' && d.tipo !== 'trabajo'
          ? '<div class="exito-wa"><p>¿Prefieres escribirle tú ya? Ábrelo en WhatsApp con tu solicitud escrita.</p>' +
            '<a class="btn btn-wa" target="_blank" rel="noopener" href="' + escapar(enlaceWA(textoSolicitud(d, ref))) + '">' + ico('wa') + 'Abrir WhatsApp</a></div>'
          : '') +
        // En la ventana, solo «Cerrar» (lo que se ha pedido ya está enviado); en la página, otra solicitud con los
        // mismos datos de contacto
        '<div class="fila-botones exito-acciones">' +
          (op.dialogo ? '<button type="button" class="btn btn-oscuro" data-exito-cerrar>Cerrar</button>'
            : '<button type="button" class="btn btn-claro" data-exito-otra>' + (d.tipo === 'trabajo' ? 'Enviar otra' : 'Enviar otra solicitud') + '</button>') +
        '</div>';
      form.hidden = true;
      form.parentNode.insertBefore(panelExito, form.nextSibling);
      const otra = $('[data-exito-otra]', panelExito);
      if (otra) otra.addEventListener('click', () => { reiniciar(true); enfocarPrimero(); });
      const cerrar = $('[data-exito-cerrar]', panelExito);
      if (cerrar && op.alCerrar) cerrar.addEventListener('click', op.alCerrar);
      if (op.alEnviar) op.alEnviar(true);
      panelExito.focus({ preventScroll: true });
      if (!op.dialogo) panelExito.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    function enfocarPrimero() {
      const c = visibles()[0];
      if (c) c.focus();
    }
    /** Deja el formulario como nuevo. Con conservarDatos, se quedan el nombre y la forma de contacto. */
    function reiniciar(conservarDatos) {
      const guardar = conservarDatos ? ['nombre', 'telefono', 'email', 'horario'].map((n) => [n, el(n) ? el(n).value : '']) : [];
      const v = via();
      form.reset();
      guardar.forEach(([n, x]) => { if (el(n)) el(n).value = x; });
      if (conservarDatos) { const r = $('input[name="contacto"][value="' + v + '"]', form); if (r) r.checked = true; }
      visibles().forEach((c) => { mostrar(c, ''); if (c.tagName === 'TEXTAREA') c.style.height = ''; });
      const s = $('[data-sugerencia]', form);
      if (s) s.hidden = true;
      if (fotos) fotos.vaciar();
      ponerEstado('');
      if (panelExito) { panelExito.remove(); panelExito = null; }
      form.hidden = false;
      if (op.alEnviar) op.alEnviar(false);
      aplicarVia();
    }

    textos();
    return { textos, reiniciar, enfocarPrimero, enviando: () => enviando, enviado: () => !!panelExito };
  }

  /* ------------------------------------------------------------ la ventana «Pedir presupuesto» */
  const VENTANAS = {
    piscina: {
      ante: 'Tu piscina', titulo: 'Pide el presupuesto de tu piscina',
      entradilla: 'Con tu diseño, Diego va a ver el terreno, mide y te da el presupuesto detallado y por escrito en 24–48 h. Gratis si hacemos la obra.',
      necesidad: false, zona: '¿Dónde iría la piscina?', zonaOpcional: false,
      mensaje: { etq: '¿Algo más que deba saber Diego?', requerido: false, ph: 'Por ejemplo: cómo es el acceso al jardín, si hay que quitar algo antes, para cuándo la quieres…' },
      fotos: { etq: 'Fotos del jardín o del terreno', ayuda: 'Con ellas Diego ve el sitio y el acceso antes de ir.' },
      boton: 'Pedir presupuesto'
    },
    reforma: {
      ante: 'Tu reforma', titulo: 'Pide el presupuesto de tu reforma',
      entradilla: 'Diego va a ver la obra, mide y te da el presupuesto detallado y por escrito en 24–48 h. Gratis si hacemos la obra.',
      necesidad: false, zona: 'Zona de la obra', zonaOpcional: false,
      mensaje: { etq: '¿Algo más que deba saber Diego?', requerido: false, ph: 'Por ejemplo: qué quieres cambiar, si es un piso o una casa, en qué planta está…' },
      fotos: { etq: 'Fotos de lo que quieres reformar', ayuda: 'Ayudan a Diego a darte un precio más ajustado.' },
      boton: 'Pedir presupuesto'
    },
    visita: {
      ante: 'Visita sin compromiso', titulo: 'Pide una visita',
      entradilla: 'Diego va a ver la obra, mide y te da el presupuesto detallado y por escrito en 24–48 h. Gratis si hacemos la obra.',
      necesidad: true, zona: 'Zona de la obra', zonaOpcional: false,
      mensaje: { etq: 'Cuéntanos un poco', requerido: true, ph: 'Qué quieres hacer, medidas aproximadas, para cuándo…' },
      fotos: { etq: 'Fotos de la obra', ayuda: 'Así Diego lleva una idea antes de ir.' },
      boton: 'Pedir la visita'
    },
    mantenimiento: {
      ante: 'Mantenimiento por cuota', titulo: 'Te avisamos cuando esté el plan',
      entradilla: 'Estamos preparando un plan de mantenimiento de piscina con abono. Déjanos tus datos y Diego te lo cuenta en cuanto esté.',
      necesidad: false, zona: 'Zona de la piscina', zonaOpcional: true,
      mensaje: { etq: 'Tu piscina, en una frase', requerido: false, ph: 'Por ejemplo: 8 × 4 m, con depuradora de arena y cloración salina' },
      fotos: null,
      boton: 'Avisadme'
    },
    contacto: {
      ante: 'Hablemos de tu obra', titulo: 'Cuéntanos qué quieres hacer',
      entradilla: 'Diego va a ver la obra, mide y te da el presupuesto detallado y por escrito en 24–48 h. Gratis si hacemos la obra.',
      necesidad: true, zona: 'Zona de la obra', zonaOpcional: false,
      mensaje: { etq: 'Cuéntanos un poco', requerido: true, ph: 'Qué quieres hacer, medidas aproximadas, para cuándo…' },
      fotos: { etq: 'Fotos de la obra', ayuda: 'Ayudan a Diego a darte un precio más ajustado.' },
      boton: 'Enviar solicitud'
    }
  };
  VENTANAS.obras = Object.assign({}, VENTANAS.contacto, { ante: 'Tu obra' });

  const NECESIDADES = ['Piscina nueva', 'Reparar o mantener mi piscina', 'Reforma de baño', 'Reforma de cocina', 'Reforma integral', 'Pintura, pladur o suelos', 'Exteriores o impermeabilización', 'Una urgencia', 'Otra cosa'];
  const NOTA_PRECIO = 'Orientativo, IVA no incluido. El precio final, por escrito tras la visita.';

  let ventana = null;
  function crearVentana() {
    const d = doc.createElement('dialog');
    d.className = 'solicitud';
    d.setAttribute('aria-labelledby', 'sol-titulo');
    let lista = 'zonas-lista';
    if (!doc.getElementById(lista)) {
      lista = 'sol-zonas';
      const dl = doc.createElement('datalist');
      dl.id = lista;
      dl.innerHTML = (AQF.zonas || []).map((z) => '<option value="' + escapar(z) + '"></option>').join('');
      doc.body.appendChild(dl);
    }
    d.innerHTML =
      '<div class="sol-marco">' +
        '<div class="sol-cab">' +
          '<div class="sol-cab-textos"><p class="sol-ante" data-sol-ante></p><h2 class="sol-titulo" id="sol-titulo" tabindex="-1" data-sol-titulo></h2></div>' +
          '<button type="button" class="sol-cerrar" data-sol-cerrar>' + ico('x') + '<span class="vh">Cerrar</span></button>' +
        '</div>' +
        '<div class="sol-cuerpo">' +
          '<p class="sol-entradilla" data-sol-entradilla></p>' +
          '<div class="sol-resumen" data-sol-resumen hidden></div>' +
          '<form class="formulario sol-form" novalidate>' +
            '<div class="campo" data-campo="necesidad"><label for="sol-necesidad">¿Qué necesitas?</label>' +
              '<select id="sol-necesidad" name="necesidad" aria-describedby="sol-necesidad-err"><option value="">Elige una opción</option>' +
              NECESIDADES.map((n) => '<option>' + escapar(n) + '</option>').join('') + '</select><p class="error" id="sol-necesidad-err" hidden></p></div>' +
            '<div class="campo" data-campo="zona"><label for="sol-zona"><span data-etq>Zona de la obra</span> <span class="opcional" data-opc hidden>(opcional)</span></label>' +
              '<input id="sol-zona" name="zona" type="text" list="' + lista + '" autocomplete="address-level2" maxlength="80" placeholder="Por ejemplo, Mijas" aria-describedby="sol-zona-err">' +
              '<p class="error" id="sol-zona-err" hidden></p></div>' +
            '<div class="campo campo-ancho" data-campo="mensaje"><label for="sol-mensaje"><span data-etq>Cuéntanos un poco</span> <span class="opcional" data-opc hidden>(opcional)</span></label>' +
              '<textarea id="sol-mensaje" name="mensaje" rows="3" maxlength="3000" aria-describedby="sol-mensaje-err"></textarea>' +
              '<p class="error" id="sol-mensaje-err" hidden></p></div>' +
            '<div data-hueco="fotos"></div><div data-hueco="datos"></div><div data-hueco="envio"></div>' +
          '</form>' +
        '</div>' +
      '</div>';
    doc.body.appendChild(d);

    const form = $('form', d);
    const op = { prefijo: 'sol', tipo: 'contacto', origen: '', boton: 'Enviar solicitud', dialogo: true, contexto: null };
    op.alCerrar = () => d.close();
    op.alOcupado = (si) => { $('[data-sol-cerrar]', d).disabled = si; };
    // Enviada: fuera la entradilla y el resumen, que se quede solo el «¡Solicitud enviada!»
    op.alEnviar = (si) => { d.classList.toggle('sol-enviada', si); };
    const ctl = prepararFormulario(form, op);

    $('[data-sol-cerrar]', d).addEventListener('click', () => d.close());
    // Escape cierra, salvo mientras se envía (la respuesta llegaría a una ventana cerrada)
    d.addEventListener('cancel', (e) => { if (ctl.enviando()) e.preventDefault(); });
    // Pulsar fuera de la ventana (en el fondo oscuro) también la cierra; lo escrito se queda para la próxima vez.
    // Solo si se pulsa y se suelta fuera: seleccionar texto de un campo y soltar fuera no la cierra.
    let pulsadoFuera = false;
    d.addEventListener('pointerdown', (e) => { pulsadoFuera = e.target === d; });
    d.addEventListener('click', (e) => {
      if (e.target === d && pulsadoFuera && !ctl.enviando()) d.close();
      pulsadoFuera = false;
    });
    d.addEventListener('close', () => {
      html.classList.remove('con-solicitud');
      const t = ventana.disparador;
      ventana.disparador = null;
      if (t && doc.contains(t)) t.focus({ preventScroll: true });
    });
    ventana = { d, form, op, ctl, tipo: '', disparador: null };
    return ventana;
  }

  function abrir(ctx) {
    ctx = ctx || {};
    const v = ventana || crearVentana();
    const d = v.d, form = v.form;
    const tipo = VENTANAS[ctx.tipo] ? ctx.tipo : 'contacto';
    const conf = VENTANAS[tipo];
    // Lo de la obra se empieza de cero si cambia lo que se pide o si ya se envió; los datos de contacto se quedan.
    // Si vuelve a abrirla para lo mismo (ha cambiado el diseño, por ejemplo), sigue lo que había escrito y sus fotos.
    if (v.ctl.enviado() || v.tipo !== tipo) v.ctl.reiniciar(true);
    v.tipo = tipo;
    v.disparador = ctx.disparador || doc.activeElement;

    $('[data-sol-ante]', d).textContent = ctx.ante || conf.ante;
    $('[data-sol-titulo]', d).textContent = ctx.tituloVentana || conf.titulo;
    $('[data-sol-entradilla]', d).textContent = ctx.entradilla || conf.entradilla;

    // El resumen de lo que ha diseñado o calculado
    const resumen = $('[data-sol-resumen]', d);
    const detalle = (ctx.detalle || []).slice();
    if (detalle.length) {
      resumen.innerHTML = '<p class="sol-resumen-etq">' + (tipo === 'piscina' ? 'Tu diseño' : 'Lo que nos has contado') + '</p>' +
        '<dl>' + detalle.map((x) => '<div><dt>' + escapar(x[0]) + '</dt><dd>' + escapar(x[1]) + '</dd></div>').join('') + '</dl>' +
        (ctx.precio ? '<p class="sol-resumen-precio">' + escapar(ctx.precio) + '</p><p class="sol-resumen-nota">' + NOTA_PRECIO + '</p>' : '');
      resumen.hidden = false;
    } else {
      resumen.innerHTML = '';
      resumen.hidden = true;
    }
    if (ctx.precio && !/^lo vemos/i.test(ctx.precio)) detalle.push(['Precio orientativo', ctx.precio + ' (IVA no incluido)']);
    else if (ctx.precio) detalle.push(['Precio orientativo', ctx.precio]);

    // Los campos de la obra según lo que se pide
    const campo = (n) => $('[data-campo="' + n + '"]', form);
    campo('necesidad').hidden = !conf.necesidad;
    form.elements.necesidad.required = conf.necesidad;
    if (ctx.necesidad) form.elements.necesidad.value = ctx.necesidad;
    $('[data-etq]', campo('zona')).textContent = conf.zona;
    $('[data-opc]', campo('zona')).hidden = !conf.zonaOpcional;
    form.elements.zona.required = !conf.zonaOpcional;
    if (ctx.zona) form.elements.zona.value = ctx.zona;
    $('[data-etq]', campo('mensaje')).textContent = conf.mensaje.etq;
    $('[data-opc]', campo('mensaje')).hidden = conf.mensaje.requerido;
    form.elements.mensaje.required = conf.mensaje.requerido;
    form.elements.mensaje.placeholder = conf.mensaje.ph;
    const fotos = $('[data-fotos]', form);
    if (fotos) {
      fotos.hidden = !conf.fotos;
      if (conf.fotos) {
        $('[data-fotos-etq]', fotos).textContent = conf.fotos.etq;
        $('[data-fotos-ayuda]', fotos).textContent = conf.fotos.ayuda;
      }
    }

    v.op.tipo = tipo;
    v.op.origen = ctx.origen || '';
    v.op.boton = conf.boton;
    v.op.contexto = () => ({ titulo: ctx.titulo || '', detalle: detalle });
    v.ctl.textos();

    if (!d.open) {
      html.classList.add('con-solicitud');
      if (d.showModal) d.showModal(); else d.setAttribute('open', '');
    }
    $('.sol-cuerpo', d).scrollTop = 0;
    $('[data-sol-titulo]', d).focus();
  }

  /* ------------------------------------------------------------ arranque */
  // Los formularios de la página
  $$('form[data-form]').forEach((form) => {
    const tipo = form.dataset.form;
    prepararFormulario(form, {
      prefijo: form.dataset.prefijo || tipo,
      tipo: tipo,
      origen: form.dataset.origen || '',
      boton: form.dataset.boton || 'Enviar solicitud'
    });
  });
  // Los enlaces que abren la ventana (sin este script, siguen su enlace a WhatsApp)
  doc.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('[data-solicitud]');
    if (!a || e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    abrir({ tipo: a.dataset.solicitud, origen: a.dataset.origen || '', disparador: a });
  });

  AQF.solicitud = { abrir: abrir, conServidor: !!API };
})();
