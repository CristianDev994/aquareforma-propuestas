/* Propuesta 5 · Visor de fotos y vídeos (portada y obras)

   Se abre al pulsar una foto ([data-ampliar]) o un vídeo ([data-video]) y recorre los de su grupo ([data-visor-grupo];
   sin grupo, los de la página) en el orden de la página, solo los que se ven (un filtro puede ocultar algunos).

   Fotos: primero se ve la foto pequeña que ya estaba cargada y, en cuanto llega, la grande (data-grande o la mayor
   del srcset), que es la que aguanta el zoom. Se acercan y se alejan con los dedos (pellizco), la rueda del ratón,
   un clic (ratón) o doble toque (dedo), los botones + y − o las teclas + y −. Ampliadas, se arrastran para moverse
   por ellas. También se giran (R) y se ven a pantalla completa (F) donde el navegador lo deja.

   Vídeos: Diego a veces empieza a grabar con el móvil en vertical y lo gira mientras graba, así que una parte del
   vídeo sale de lado. Cada vídeo lleva su «pista de giro» (data-giros: [[segundo, grados], …], hecha con
   tools/videos): el visor gira la imagen al revés y a la vez que giró el móvil, así que se ve siempre derecha, y el
   marco pasa de vertical a apaisado y crece para llenar la pantalla. Con «reducir movimiento», el cambio es de golpe.
   Cómo llegan: el servidor de la web no sirve trozos de archivo (Range). Donde hay MediaSource (Chrome, Edge, Firefox,
   Android, Safari de ordenador y iPad) se reproduce el archivo troceado (data-flujo) mientras se descarga; en el iPhone
   se descarga el archivo entero (data-video), con el porcentaje a la vista, y se reproduce desde memoria.

   El mando del vídeo: el vídeo ocupa toda la ventana y el mando va encima; se esconde solo al rato de no tocar nada y
   vuelve al mover el ratón, tocar la pantalla o pulsar una tecla. Tiene una barra de tiempo propia (lo ya descargado
   y, al pasar por encima o arrastrar, la hora y una miniatura de ese momento: data-tira, una imagen con un fotograma
   por segundo que hace tools/videos/miniaturas.py), reproducir, 5 segundos atrás y adelante, volumen y silencio,
   velocidad y pantalla completa. Con el dedo, un toque enseña o esconde el mando y dos toques a un lado saltan 5 s.
   Teclas: espacio o K, J y L (10 s), Mayús + flechas (5 s), flechas arriba y abajo (volumen), M (silencio),
   < y > (velocidad) y F. Los vídeos llevan el sonido de la obra; el que no lo lleva se marca con data-sonido="no".
   La web no guarda nada en el navegador (lo dice su página de cookies): el volumen elegido dura lo que la página
   siga abierta.
*/
(function () {
  'use strict';
  const doc = document, raiz = doc.documentElement;
  const $ = (s, c) => (c || doc).querySelector(s);
  const $$ = (s, c) => Array.from((c || doc).querySelectorAll(s));
  const mqRM = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sinMovimiento = () => mqRM.matches;
  const ahorroDatos = () => !!(navigator.connection && navigator.connection.saveData);
  const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

  const abridores = $$('[data-ampliar], [data-video]');
  const dialogo = doc.createElement('dialog');
  if (!abridores.length || typeof dialogo.showModal !== 'function') return;

  /* ------------------------------------------------------------------ iconos (propios: no dependen de la página) */
  const SVG = (d, extra) => '<svg class="visor-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"' + (extra || '') + '>' + d + '</svg>';
  const ALTAVOZ = '<path d="M4 9.6h3.3L12 5.6v12.8l-4.7-4H4z"/>';
  const ICO = {
    cerrar: SVG('<path d="M6 6l12 12M18 6L6 18"/>'),
    ant: SVG('<path d="M15 5l-7 7 7 7"/>'),
    sig: SVG('<path d="M9 5l7 7-7 7"/>'),
    acercar: SVG('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.6-4.6M10.5 7.5v6M7.5 10.5h6"/>'),
    alejar: SVG('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.6-4.6M7.5 10.5h6"/>'),
    ajustar: SVG('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><rect x="8" y="8" width="8" height="8" rx="1.5"/>'),
    girar: SVG('<path d="M19.4 13.5A7.5 7.5 0 1 1 17 6.6"/><path d="M19 3.5v4.4h-4.4"/>'),
    pantalla: SVG('<path d="M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5"/>'),
    salir: SVG('<path d="M19.5 4.5L14 10M14 5v5h5M4.5 19.5L10 14M10 19v-5H5"/>'),
    play: SVG('<path d="M8 5.2v13.6L19 12z"/>', ' data-relleno'),
    pausa: SVG('<path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z"/>', ' data-relleno'),
    otra: SVG('<path d="M4.6 13.5A7.5 7.5 0 1 0 7 6.6"/><path d="M5 3.5v4.4h4.4"/>'),
    atras: SVG('<path d="M12 6a7 7 0 1 1-6.7 5"/><path d="M14.8 3l-3 3 3 3"/><text x="12" y="15.9" text-anchor="middle">5</text>'),
    adelante: SVG('<path d="M12 6a7 7 0 1 0 6.7 5"/><path d="M9.2 3l3 3-3 3"/><text x="12" y="15.9" text-anchor="middle">5</text>'),
    rebobina: SVG('<path d="M12 6l-6 6 6 6M19 6l-6 6 6 6"/>'),
    avanza: SVG('<path d="M12 6l6 6-6 6M5 6l6 6-6 6"/>'),
    vol0: SVG(ALTAVOZ + '<path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
    vol1: SVG(ALTAVOZ + '<path d="M15.6 9.3a4 4 0 0 1 0 5.4"/>'),
    vol2: SVG(ALTAVOZ + '<path d="M15.6 9.3a4 4 0 0 1 0 5.4M18.4 6.6a8 8 0 0 1 0 10.8"/>'),
    velocidad: SVG('<path d="M5.2 17.5a8.5 8.5 0 1 1 13.6 0"/><path d="M12 13.5l3.6-4.6"/><circle cx="12" cy="13.5" r="1.2"/>'),
  };

  /* ------------------------------------------------------------------ el visor */
  // Todo va dentro de .visor-caja: es lo que se pone a pantalla completa (un <dialog> no puede)
  const VELOCIDADES = [0.5, 0.75, 1, 1.25, 1.5, 2];
  const velTexto = (v) => String(v).replace('.', ',') + 'x';
  const boton = (accion, clase, etiqueta, titulo, ico, extra) => '<button type="button" class="' + clase + '" data-v-accion="' + accion +
    '" aria-label="' + etiqueta + '"' + (titulo ? ' title="' + titulo + '"' : '') + (extra || '') + '>' + ico + '</button>';
  dialogo.className = 'visor';
  dialogo.setAttribute('aria-label', 'Visor de fotos y vídeos');
  dialogo.innerHTML =
    '<div class="visor-caja" data-v-caja>' +
      '<div class="visor-escena" data-v-escena>' +
        '<img class="visor-medio" data-v-foto alt="" draggable="false">' +
        '<video class="visor-medio" data-v-video playsinline disablepictureinpicture disableremoteplayback preload="auto" hidden></video>' +
        '<div class="visor-carga" data-v-carga hidden><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20"/><circle class="visor-carga-lleno" cx="24" cy="24" r="20" pathLength="100"/></svg><span data-v-carga-txt></span></div>' +
        '<div class="visor-centro" data-v-centro hidden>' +
          boton('atras', 'visor-salto', 'Retroceder 5 segundos', '', ICO.atras) +
          boton('play', 'visor-gran-play', 'Reproducir', '', ICO.play) +
          boton('adelante', 'visor-salto', 'Avanzar 5 segundos', '', ICO.adelante) +
        '</div>' +
        '<div class="visor-fallo" data-v-fallo hidden><p>No se ha podido cargar el vídeo.</p><button type="button" data-v-accion="reintentar">Reintentar</button></div>' +
        '<div class="visor-aviso" data-v-aviso aria-hidden="true"></div>' +
      '</div>' +
      '<div class="visor-sup">' +
        '<p class="visor-cuenta" data-v-cuenta></p>' +
        '<div class="visor-herr">' +
          boton('alejar', 'visor-boton', 'Alejar', 'Alejar (−)', ICO.alejar) +
          boton('acercar', 'visor-boton', 'Acercar', 'Acercar (+)', ICO.acercar) +
          boton('ajustar', 'visor-boton', 'Ajustar a la pantalla', 'Ajustar a la pantalla (0)', ICO.ajustar) +
          boton('girar', 'visor-boton', 'Girar', 'Girar (R)', ICO.girar) +
          boton('pantalla', 'visor-boton visor-pc-arriba', 'Pantalla completa', 'Pantalla completa (F)', ICO.pantalla, ' hidden') +
          boton('cerrar', 'visor-boton visor-cerrar', 'Cerrar', 'Cerrar (Esc)', ICO.cerrar) +
        '</div>' +
      '</div>' +
      '<button type="button" class="visor-sonar" data-v-accion="sonar" hidden>' + ICO.vol0 + '<span>Activar el sonido</span></button>' +
      boton('anterior', 'visor-flecha visor-ant', 'Anterior', '', ICO.ant) +
      boton('siguiente', 'visor-flecha visor-sig', 'Siguiente', '', ICO.sig) +
      '<div class="visor-inf">' +
        '<p class="visor-pie" data-v-pie></p>' +
        '<div class="visor-mando" data-v-mando role="group" aria-label="Controles del vídeo" hidden>' +
          '<div class="visor-barra" data-v-barra role="slider" tabindex="0" aria-label="Momento del vídeo" aria-orientation="horizontal" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0">' +
            '<div class="visor-barra-pista"><i class="visor-barra-carga" data-v-b-carga></i><i class="visor-barra-mira"></i><i class="visor-barra-hecho"></i></div>' +
            '<i class="visor-barra-pomo"></i>' +
            '<div class="visor-globo" data-v-globo aria-hidden="true" hidden><i class="visor-globo-mini" data-v-globo-mini hidden></i><b data-v-globo-hora>0:00</b></div>' +
          '</div>' +
          '<div class="visor-fila">' +
            boton('play', 'visor-boton visor-play', 'Reproducir', 'Reproducir (espacio)', ICO.play) +
            boton('atras', 'visor-boton visor-b-salto', 'Retroceder 5 segundos', 'Retroceder 5 segundos (J: 10)', ICO.atras) +
            boton('adelante', 'visor-boton visor-b-salto', 'Avanzar 5 segundos', 'Avanzar 5 segundos (L: 10)', ICO.adelante) +
            '<div class="visor-vol" data-v-vol>' +
              boton('silencio', 'visor-boton', 'Silenciar', 'Silenciar (M)', ICO.vol2, ' aria-pressed="false"') +
              '<input type="range" class="visor-vol-nivel" data-v-vol-nivel min="0" max="100" step="5" value="100" aria-label="Volumen">' +
            '</div>' +
            '<p class="visor-reloj"><b data-v-ahora>0:00</b><span aria-hidden="true"> / </span><span class="visor-oculto"> de </span><span data-v-total>0:00</span></p>' +
            '<span class="visor-hueco"></span>' +
            '<div class="visor-vel" data-v-vel>' +
              '<button type="button" class="visor-boton visor-vel-boton" data-v-accion="velocidad" aria-haspopup="menu" aria-expanded="false" aria-label="Velocidad: normal" title="Velocidad (&lt; y &gt;)">' + ICO.velocidad + '<span data-v-vel-txt>1x</span></button>' +
              '<div class="visor-vel-menu" data-v-vel-menu role="menu" aria-label="Velocidad" hidden>' +
                VELOCIDADES.map((v) => '<button type="button" role="menuitemradio" aria-checked="' + (v === 1) + '" data-v-vel-op="' + v + '">' + (v === 1 ? 'Normal' : velTexto(v)) + '</button>').join('') +
              '</div>' +
            '</div>' +
            boton('pantalla', 'visor-boton visor-pc-abajo', 'Pantalla completa', 'Pantalla completa (F)', ICO.pantalla, ' hidden') +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="visor-hilo" data-v-hilo aria-hidden="true"><i></i></div>' +
      '<p class="visor-ayuda" data-v-ayuda hidden></p>' +
      '<p class="visor-oculto" aria-live="polite" data-v-anuncio></p>' +
    '</div>';
  doc.body.appendChild(dialogo);

  const caja = $('[data-v-caja]', dialogo), escena = $('[data-v-escena]', dialogo);
  const foto = $('[data-v-foto]', dialogo), video = $('[data-v-video]', dialogo);
  const carga = $('[data-v-carga]', dialogo), cargaTxt = $('[data-v-carga-txt]', dialogo), centro = $('[data-v-centro]', dialogo);
  const fallo = $('[data-v-fallo]', dialogo), aviso = $('[data-v-aviso]', dialogo), sonar = $('.visor-sonar', dialogo);
  const cuenta = $('[data-v-cuenta]', dialogo), pie = $('[data-v-pie]', dialogo), anuncio = $('[data-v-anuncio]', dialogo), ayuda = $('[data-v-ayuda]', dialogo);
  const mando = $('[data-v-mando]', dialogo), barra = $('[data-v-barra]', dialogo), capaCarga = $('[data-v-b-carga]', dialogo), hilo = $('[data-v-hilo]', dialogo);
  const globo = $('[data-v-globo]', dialogo), globoMini = $('[data-v-globo-mini]', dialogo), globoHora = $('[data-v-globo-hora]', dialogo);
  const relojAhora = $('[data-v-ahora]', dialogo), relojTotal = $('[data-v-total]', dialogo);
  const volCaja = $('[data-v-vol]', dialogo), volNivel = $('[data-v-vol-nivel]', dialogo);
  const playMando = $('.visor-play', dialogo);
  const velCaja = $('[data-v-vel]', dialogo), velMenu = $('[data-v-vel-menu]', dialogo), velTxt = $('[data-v-vel-txt]', dialogo);
  const B = {}, BB = {};   // B: el primer botón de cada acción; BB: todos (reproducir, saltar y pantalla completa están dos veces)
  $$('[data-v-accion]', dialogo).forEach((b) => { const a = b.dataset.vAccion; (BB[a] = BB[a] || []).push(b); if (!B[a]) B[a] = b; });
  video.disableRemotePlayback = true;   // también lo pide MediaSource en Safari

  /* ------------------------------------------------------------------ estado */
  const E = {
    lista: [], i: 0, item: null, abridor: null,
    s: 1, tx: 0, ty: 0, rot: 0,      // zoom (1 = entera), desplazamiento (px) y giro elegido con el botón (grados)
    giroAuto: 0,                     // giro de la pista del vídeo en este momento (grados)
    w: 4, h: 3, resolucion: 0,       // tamaño del medio (sus píxeles) y ancho real de la foto grande (zoom máximo)
    SW: 1, SH: 1, mx: 0, mt: 56, mb: 64,
    historia: false, enVideo: false, pedirPlay: false, carga: null, etapa: '', malFlujo: null,
  };
  let cambio = 0;   // cada foto o vídeo que se muestra (y cada cierre) lo sube: lo que llegue tarde de otro, se descarta
  const tFormato = (t) => { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  const clase = (nombre, si) => dialogo.classList.toggle(nombre, !!si);
  const esVideo = () => !!(E.item && E.item.tipo === 'video');
  // El botón que tiene el foco puede desaparecer al usarlo (el grande del centro, «activar el sonido», «reintentar»):
  // el foco pasa a «reproducir», para que el teclado siga donde estaba
  const seVe = (el) => !!el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  function cuidarFoco() {
    if (!dialogo.open) return;
    const a = doc.activeElement;   // el navegador puede haberlo soltado ya (queda en la página) o no todavía
    if (a === dialogo || (a && dialogo.contains(a) && seVe(a))) return;
    (seVe(playMando) ? playMando : B.cerrar).focus({ preventScroll: true });
  }

  /* ---------------------------------------------------- qué se abre: las fotos y vídeos del grupo, en orden */
  function grupoDe(el) { return el.closest('[data-visor-grupo]') || doc.body; }
  function visibles(grupo) {
    return $$('[data-ampliar], [data-video]', grupo).filter((b) => !b.closest('[hidden]') && grupoDe(b) === grupo);
  }
  function grandeDeSrcset(img) {
    const c = (img.getAttribute('srcset') || '').split(',').map((s) => s.trim().split(/\s+/)).filter((p) => p[0]);
    c.sort((a, b) => parseInt(b[1], 10) - parseInt(a[1], 10));
    return c.length ? c[0][0] : img.currentSrc || img.src;
  }
  function datos(b) {
    if (b._visor) return b._visor;
    const img = $('img', b);
    const conVideo = b.hasAttribute('data-video'), sonido = conVideo && b.dataset.sonido !== 'no';
    const textos = $$('.obra-titulo, .obra-meta', b).map((s) => s.textContent.trim()).filter(Boolean);
    const texto = (b.dataset.pie || (textos.length ? textos.join('. ') : (img && img.alt) || '')).replace(/\.\s*$/, '');
    let giros = null;
    if (conVideo && b.dataset.giros) { try { giros = JSON.parse(b.dataset.giros); } catch (e) { giros = null; } }
    const d = {
      tipo: conVideo ? 'video' : 'foto', img: img, titulo: texto,
      w: +(b.dataset.ancho || (img && img.getAttribute('width')) || 4),
      h: +(b.dataset.alto || (img && img.getAttribute('height')) || 3),
      grande: !conVideo && img ? (b.dataset.grande || img.dataset.grande || grandeDeSrcset(img)) : '',
      video: b.dataset.video, flujo: b.dataset.flujo, codec: b.dataset.codec, duracion: +b.dataset.duracion || 0, giros: giros, sonido: sonido,
      // La tira de miniaturas: un fotograma cada «paso» segundos, en celdas cuadradas de «celda» píxeles, «col» por fila
      tira: b.dataset.tira || '', tiraN: +b.dataset.tiraN || 0, tiraPaso: +b.dataset.tiraPaso || 1, tiraCelda: +b.dataset.tiraCelda || 160, tiraCol: +b.dataset.tiraCol || 10,
      pie: (texto ? texto + '. ' : '') + (!conVideo ? 'Foto real de una obra en la que ha trabajado Diego.' : sonido ? 'Vídeo real de una obra en la que ha trabajado Diego.' : 'Vídeo real de una obra en la que ha trabajado Diego, sin sonido.'),
    };
    b._visor = d;
    return d;
  }

  /* ------------------------------------------------------------------ geometría */
  // El medio se coloca en el centro del hueco que le toca, con su tamaño de verdad (así se ve nítido a cualquier
  // zoom), desplazado (tx, ty) y girado (pista del vídeo + botón Girar). La foto deja sitio a las barras; el vídeo
  // ocupa toda la ventana y el mando va encima (se esconde solo).
  function medir() {
    const r = escena.getBoundingClientRect();
    E.SW = r.width || window.innerWidth; E.SH = r.height || window.innerHeight;
    const ancha = E.SW >= 760 && E.SH >= 480;   // lo mismo que dice la hoja de estilos
    E.mx = ancha ? 76 : 0;
    if (esVideo()) { E.mt = 0; E.mb = 0; }
    else { E.mt = ancha ? 64 : 56; E.mb = ancha ? 74 : 64; }
  }
  const anguloTotal = () => E.giroAuto + E.rot;
  function cajaGirada(phi) {
    const r = phi * Math.PI / 180, c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
    return [E.w * c + E.h * s, E.w * s + E.h * c];
  }
  function ajusteBase(phi) {   // escala a la que el medio, girado, cabe entero en su hueco
    const [bw, bh] = cajaGirada(phi);
    return Math.max(0.01, Math.min((E.SW - 2 * E.mx) / bw, (E.SH - E.mt - E.mb) / bh));
  }
  const centroY = () => (E.mt - E.mb) / 2;
  const maxZoom = () => Math.min(8, Math.max(3, E.resolucion ? 2 * E.resolucion / (E.w * ajusteBase(anguloTotal())) : 4));
  function limites(s) {
    const phi = anguloTotal(), f = ajusteBase(phi) * s, [bw, bh] = cajaGirada(phi);
    return { x: Math.max(0, (bw * f - (E.SW - 2 * E.mx)) / 2), y: Math.max(0, (bh * f - (E.SH - E.mt - E.mb)) / 2) };
  }
  function encajar() {
    const L = limites(E.s);
    E.tx = Math.max(-L.x, Math.min(L.x, E.tx));
    E.ty = Math.max(-L.y, Math.min(L.y, E.ty));
  }
  function pintar() {
    const m = E.enVideo ? video : foto, phi = anguloTotal(), f = ajusteBase(phi) * E.s;
    m.style.width = (E.w * f).toFixed(2) + 'px';
    m.style.height = (E.h * f).toFixed(2) + 'px';
    m.style.transform = 'translate(-50%, -50%) translate(' + E.tx.toFixed(2) + 'px, ' + (E.ty + centroY()).toFixed(2) + 'px) rotate(' + phi.toFixed(2) + 'deg)';
    const ampliada = E.s > 1.01;
    escena.classList.toggle('ampliada', ampliada);
    B.alejar.disabled = !ampliada;
    B.ajustar.disabled = !ampliada && Math.round(E.rot) % 360 === 0;
    B.acercar.disabled = E.s >= maxZoom() - 0.01;
  }

  /* -------------------------------------------------------- zoom hacia un punto (px desde el centro de la escena) */
  function zoomA(s, px, py) {
    s = Math.max(1, Math.min(maxZoom(), s));
    const k = s / E.s, cy = E.ty + centroY();
    E.tx = px + (E.tx - px) * k;
    E.ty = py + (cy - py) * k - centroY();
    E.s = s;
    encajar();
    pintar();
  }
  let anim = 0;
  function animar(hacia, ms) {   // {s, tx, ty, rot}: al terminar, dentro de los límites
    cancelAnimationFrame(anim);
    const desde = { s: E.s, tx: E.tx, ty: E.ty, rot: E.rot };
    const fin = Object.assign({}, desde, hacia);
    if (sinMovimiento() || !ms) { Object.assign(E, fin); encajar(); pintar(); return; }
    const t0 = performance.now();
    const paso = (ahora) => {
      const x = Math.min(1, (ahora - t0) / ms), e = 1 - Math.pow(1 - x, 3);
      E.s = desde.s + (fin.s - desde.s) * e; E.tx = desde.tx + (fin.tx - desde.tx) * e;
      E.ty = desde.ty + (fin.ty - desde.ty) * e; E.rot = desde.rot + (fin.rot - desde.rot) * e;
      pintar();
      if (x < 1) anim = requestAnimationFrame(paso); else { anim = 0; encajar(); pintar(); }
    };
    anim = requestAnimationFrame(paso);
  }
  function destino(cambiar) {   // el estado final de un cambio (ya encajado), sin aplicarlo
    const guarda = { s: E.s, tx: E.tx, ty: E.ty };
    cambiar();
    const fin = { s: E.s, tx: E.tx, ty: E.ty };
    Object.assign(E, guarda);
    return fin;
  }
  const zoomAnimado = (s, px, py) => animar(destino(() => zoomA(s, px, py)), 240);
  const ajustar = (ms) => animar({ s: 1, tx: 0, ty: 0 }, ms === undefined ? 260 : ms);
  function asentar(ms) {   // al soltar: el zoom, entre «entera» y el máximo; la foto, dentro de sus límites
    if (E.s < 1.02) { ajustar(ms); return; }
    const max = maxZoom();
    animar(destino(() => { E.s = Math.min(E.s, max); encajar(); }), ms);
  }

  /* ------------------------------------------------------------------ gestos */
  const punteros = new Map();
  let gesto = null, ultimoToque = null, toqueSimple = 0, inercia = 0, ultimoClic = 0;
  const punto = (x, y) => { const r = escena.getBoundingClientRect(); return [x - r.left - r.width / 2, y - r.top - r.height / 2]; };
  const pararInercia = () => { cancelAnimationFrame(inercia); inercia = 0; };

  escena.addEventListener('pointerdown', (e) => {
    if ((e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('button')) return;
    pararInercia(); cancelAnimationFrame(anim);
    try { escena.setPointerCapture(e.pointerId); } catch (err) { /* nada */ }
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const ahora = performance.now();
    if (punteros.size === 1) {
      gesto = { tipo: E.s > 1.01 ? 'mover' : 'deslizar', x0: e.clientX, y0: e.clientY, tx0: E.tx, ty0: E.ty, rastro: [{ x: e.clientX, y: e.clientY, t: ahora }], lejos: false, raton: e.pointerType === 'mouse' };
    } else if (punteros.size === 2) {
      const [a, b] = Array.from(punteros.values());
      dialogo.style.removeProperty('--fondo');
      gesto = { tipo: 'pellizco', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, m0: punto((a.x + b.x) / 2, (a.y + b.y) / 2), s0: E.s, tx0: E.tx, ty0: E.ty, lejos: true };
    }
  });
  escena.addEventListener('pointermove', (e) => {
    if (!punteros.has(e.pointerId) || !gesto) return;
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesto.tipo === 'pellizco') {
      if (punteros.size < 2) return;
      const [a, b] = Array.from(punteros.values());
      const d = Math.hypot(a.x - b.x, a.y - b.y), m = punto((a.x + b.x) / 2, (a.y + b.y) / 2), max = maxZoom();
      let s = gesto.s0 * d / gesto.d0;
      if (s < 1) s = 1 - (1 - s) * 0.4;            // un poco de goma por debajo de «entera» y por encima del máximo
      if (s > max) s = max + (s - max) * 0.3;
      const k = s / gesto.s0;
      E.s = s;
      E.tx = m[0] + (gesto.tx0 - gesto.m0[0]) * k;
      E.ty = m[1] + (gesto.ty0 + centroY() - gesto.m0[1]) * k - centroY();
      pintar();
      return;
    }
    const dx = e.clientX - gesto.x0, dy = e.clientY - gesto.y0;
    if (!gesto.lejos && Math.hypot(dx, dy) > 8) gesto.lejos = true;
    gesto.rastro.push({ x: e.clientX, y: e.clientY, t: performance.now() });
    if (gesto.rastro.length > 6) gesto.rastro.shift();
    if (gesto.tipo === 'mover') {
      const L = limites(E.s);
      const goma = (v, l) => (v > l ? l + (v - l) * 0.35 : v < -l ? -l + (v + l) * 0.35 : v);
      E.tx = goma(gesto.tx0 + dx, L.x); E.ty = goma(gesto.ty0 + dy, L.y);
      pintar();
    } else if (gesto.lejos) {   // deslizar sin zoom: a un lado pasa de foto, hacia abajo cierra
      if (!gesto.eje) gesto.eje = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (gesto.eje === 'x' && E.lista.length > 1) { E.tx = dx; pintar(); }
      else if (gesto.eje === 'y' && !gesto.raton) {
        E.ty = Math.max(0, dy); pintar();
        dialogo.style.setProperty('--fondo', String(Math.max(0.3, 1 - E.ty / 500)));
      }
    }
  });
  function velocidad(g) {
    const r = g.rastro;
    if (!r || r.length < 2) return [0, 0];
    const a = r[0], b = r[r.length - 1], dt = Math.max(16, b.t - a.t);
    if (performance.now() - b.t > 90) return [0, 0];
    return [(b.x - a.x) / dt, (b.y - a.y) / dt];
  }
  function finGesto(e) {
    if (!punteros.has(e.pointerId)) return;
    punteros.delete(e.pointerId);
    if (!gesto) return;
    if (gesto.tipo === 'pellizco') {
      if (punteros.size === 1) {   // queda un dedo: sigue moviendo la foto
        const p = Array.from(punteros.values())[0];
        gesto = { tipo: 'mover', x0: p.x, y0: p.y, tx0: E.tx, ty0: E.ty, rastro: [], lejos: true };
        return;
      }
      asentar(200);
      gesto = null;
      return;
    }
    if (punteros.size) return;
    const g = gesto; gesto = null;
    if (!g.lejos) {
      if (e.type === 'pointerup') { if (g.tipo === 'deslizar') { E.tx = 0; E.ty = 0; } toque(e, g.raton); }
      return;
    }
    const [vx, vy] = velocidad(g);
    if (g.tipo === 'mover') {
      if (sinMovimiento() || Math.hypot(vx, vy) < 0.08 || E.s < 1 || E.s > maxZoom()) { asentar(180); return; }
      let ux = vx * 16, uy = vy * 16;   // inercia: sigue un poco y frena
      const paso = () => {
        E.tx += ux; E.ty += uy; ux *= 0.92; uy *= 0.92;
        const L = limites(E.s);
        if (Math.abs(E.tx) > L.x) { E.tx = Math.sign(E.tx) * L.x; ux = 0; }
        if (Math.abs(E.ty) > L.y) { E.ty = Math.sign(E.ty) * L.y; uy = 0; }
        pintar();
        inercia = Math.hypot(ux, uy) > 0.3 ? requestAnimationFrame(paso) : 0;
      };
      inercia = requestAnimationFrame(paso);
      return;
    }
    dialogo.style.removeProperty('--fondo');
    if (g.eje === 'x' && E.lista.length > 1 && (Math.abs(E.tx) > Math.min(110, E.SW * 0.18) || Math.abs(vx) > 0.5)) {
      const dir = (Math.abs(vx) > 0.5 ? -Math.sign(vx) : -Math.sign(E.tx)) || 1;
      salirYMostrar(dir);
      return;
    }
    if (g.eje === 'y' && (E.ty > 110 || vy > 0.7)) { cerrar(); return; }
    animar({ tx: 0, ty: 0 }, 220);
  }
  escena.addEventListener('pointerup', finGesto);
  escena.addEventListener('pointercancel', finGesto);
  escena.addEventListener('lostpointercapture', finGesto);
  // Safari: que el pellizco no amplíe la página entera
  ['gesturestart', 'gesturechange'].forEach((t) => dialogo.addEventListener(t, (e) => e.preventDefault()));

  // Foto: un clic con el ratón acerca (o vuelve a verla entera); con el dedo, un toque quita o pone las barras y dos
  // toques seguidos acercan o alejan.
  // Vídeo: con el ratón, un clic lo pone en marcha o lo para y dos lo llevan a pantalla completa; con el dedo, un toque
  // enseña o esconde el mando, y dos toques seguidos en un lado saltan 5 segundos (en el centro, acercan).
  function toque(e, raton) {
    if (tragarToque) { tragarToque = false; return; }   // esta pulsación solo ha cerrado el menú de velocidad
    const ahora = performance.now(), p = punto(e.clientX, e.clientY);
    if (raton) {
      const doble = ahora - ultimoClic < 320;
      ultimoClic = doble ? 0 : ahora;
      if (esVideo()) {
        alternarPlay(!doble);   // el segundo clic deshace lo que hizo el primero
        if (doble && hayPC) pantallaCompleta();
        return;
      }
      if (doble) return;   // el segundo clic de un doble clic ya está hecho
      if (E.s > 1.01) ajustar(); else zoomAnimado(2.5, p[0], p[1]);
      return;
    }
    const lado = esVideo() && E.enVideo && E.s <= 1.01 ? (p[0] < -E.SW / 6 ? -1 : p[0] > E.SW / 6 ? 1 : 0) : 0;
    if (ultimoToque && ahora - ultimoToque.t < (ultimoToque.racha ? 520 : 320) && Math.hypot(p[0] - ultimoToque.p[0], p[1] - ultimoToque.p[1]) < 48) {
      clearTimeout(toqueSimple);
      if (lado) { ultimoToque = { t: ahora, p: p, racha: true }; saltar(lado * 5, true); return; }   // cada toque más, otros 5 s
      ultimoToque = null;
      if (E.s > 1.01) ajustar(); else zoomAnimado(2.5, p[0], p[1]);
      return;
    }
    ultimoToque = { t: ahora, p: p };
    clearTimeout(toqueSimple);
    const escondido = dialogo.classList.contains('visor-limpio');
    // El mando de un vídeo vuelve al momento; para esconderlo (o con una foto) se espera por si llega el segundo toque
    if (escondido && esVideo()) { actividad(); return; }
    toqueSimple = setTimeout(() => {
      ultimoToque = null;
      if (escondido) actividad();
      else { clearTimeout(ocio); ocio = 0; dialogo.classList.add('visor-limpio'); }
    }, 330);
  }

  escena.addEventListener('wheel', (e) => {
    e.preventDefault();
    pararInercia(); cancelAnimationFrame(anim);
    let dy = e.deltaY, dx = e.deltaX;
    if (e.deltaMode === 1) { dy *= 33; dx *= 33; } else if (e.deltaMode === 2) { dy *= 400; dx *= 400; }
    if (!e.ctrlKey && E.s > 1.01 && Math.abs(dx) > Math.abs(dy)) { E.tx -= dx; encajar(); pintar(); return; }   // panel táctil
    const p = punto(e.clientX, e.clientY);
    zoomA(E.s * Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0018)), p[0], p[1]);
  }, { passive: false });

  /* ------------------------------------------------------------------ mostrar una foto o un vídeo */
  function entrar(el) {
    el.classList.remove('entra');
    if (sinMovimiento()) return;
    void el.offsetWidth;
    el.classList.add('entra');
  }
  function mostrar(i, alAbrir) {
    const n = E.lista.length;
    E.i = ((i % n) + n) % n;
    const b = E.lista[E.i], d = datos(b), conVideo = d.tipo === 'video';
    // Si se estaba viendo un vídeo en marcha, el vídeo al que se pasa arranca solo; si no, espera con su botón
    const seguia = E.enVideo && !video.paused && !video.ended;
    cambio++;
    pararVideo();
    pararInercia(); cancelAnimationFrame(anim); clearTimeout(toqueSimple);
    E.item = d; E.abridor = b;
    E.s = 1; E.tx = 0; E.ty = 0; E.rot = 0; E.giroAuto = 0; E.resolucion = 0;
    E.w = d.w; E.h = d.h;
    E.enVideo = false;
    clase('es-video', conVideo);
    mando.hidden = centro.hidden = !conVideo;
    if (conVideo) dialogo.classList.remove('visor-limpio');   // el mando, a la vista
    medir();
    foto.hidden = false;
    const pequena = d.img ? (d.img.currentSrc || d.img.src) : '';
    if (pequena) foto.src = pequena; else foto.removeAttribute('src');
    foto.alt = !conVideo && d.img ? d.img.alt : '';
    foto.classList.toggle('es-cartel', conVideo);
    pie.textContent = d.pie;
    cuenta.textContent = n > 1 ? (E.i + 1) + ' / ' + n : '';
    anuncio.textContent = (conVideo ? 'Vídeo' : 'Foto') + (n > 1 ? ' ' + (E.i + 1) + ' de ' + n : '') + '. ' + d.pie;
    B.anterior.hidden = B.siguiente.hidden = n < 2;
    B.girar.hidden = conVideo;   // el vídeo ya se endereza solo
    dialogo.style.removeProperty('--fondo');
    entrar(foto);
    pintar();
    if (conVideo) prepararVideo(d, alAbrir || (seguia && !ahorroDatos())); else cargarGrande(d, cambio);
    cuidarFoco();
    mostrarAyuda(d.tipo);
  }
  function cargarGrande(d, mio) {
    if (!d.grande) return;
    const g = new Image();
    g.decoding = 'async';
    g.src = d.grande;
    const listo = () => {
      if (mio !== cambio || !g.naturalWidth) return;
      // Las medidas de verdad de la foto grande (la de un servicio es un recorte de ella: se ve entera)
      E.w = g.naturalWidth; E.h = g.naturalHeight; E.resolucion = g.naturalWidth;
      foto.src = g.src;
      encajar(); pintar();
      if (!ahorroDatos()) precargarVecinas();
    };
    (g.decode ? g.decode() : Promise.reject(new Error('sin decode'))).then(listo, () => {
      if (g.complete) listo(); else g.addEventListener('load', listo, { once: true });
    });
  }
  function precargarVecinas() {
    if (E.lista.length < 2) return;
    [1, -1].forEach((k) => {
      const d = datos(E.lista[(E.i + k + E.lista.length) % E.lista.length]);
      if (d.tipo === 'foto' && d.grande && !d.precargada) { d.precargada = true; const g = new Image(); g.decoding = 'async'; g.src = d.grande; }
    });
  }
  function salirYMostrar(dir) {
    if (sinMovimiento()) { mostrar(E.i + dir); return; }
    const mio = cambio;
    animar({ tx: -dir * E.SW * 0.6 }, 160);
    setTimeout(() => { if (mio === cambio && dialogo.open) mostrar(E.i + dir); }, 150);
  }

  /* ------------------------------------------------------------------ vídeos: cargarlos */
  const descargados = new Map();   // dirección -> objectURL del vídeo entero (mientras la página siga abierta)
  // Lo que el usuario ha elegido; dura mientras la página siga abierta (la web no guarda nada en el navegador)
  const SON = { vel: 1, forzado: false, previo: 1 };
  // En el iPhone el volumen solo se cambia con los botones del teléfono: la página puede silenciar y nada más
  const volAjustable = (() => { const v = doc.createElement('video'); try { v.volume = 0.5; } catch (e) { return false; } return v.volume === 0.5; })();

  function giroCrudo(g, t) {
    if (!g || !g.length) return 0;
    if (t <= g[0][0]) return g[0][1];
    for (let k = 1; k < g.length; k++) {
      if (t < g[k][0]) { const a = g[k - 1], b = g[k]; return a[1] + (b[1] - a[1]) * (t - a[0]) / Math.max(1e-6, b[0] - a[0]); }
    }
    return g[g.length - 1][1];
  }
  // Sin animación: de golpe, a mitad del giro
  const giroEn = (g, t) => { const v = giroCrudo(g, t); return sinMovimiento() ? Math.round(v / 90) * 90 : v; };
  const duracion = () => (isFinite(video.duration) && video.duration) || (E.item && E.item.duracion) || 1;

  function prepararVideo(d, alAbrir) {
    relojSeg = -1;
    ponerPos(0);
    ponerReloj(0, d.duracion || 0);
    pintarCargado(0);
    ponerIconos();
    const sin = !d.sonido;
    volCaja.classList.toggle('sin-sonido', sin);
    B.silencio.disabled = volNivel.disabled = sin;
    pintarVolumen();
    if (alAbrir) cargarVideo(d);
  }
  let relojEspera = 0;
  function mostrarCarga(fraccion, texto) {
    clearTimeout(relojEspera);
    clase('v-espera', true);
    carga.hidden = false;
    carga.style.setProperty('--carga', String(Math.round((fraccion || 0) * 100)));
    cargaTxt.textContent = texto || '';
    cuidarFoco();
  }
  function quitarCarga() {
    clearTimeout(relojEspera);
    clase('v-espera', false);
    carga.hidden = true;
    carga.classList.remove('esperando');
  }
  function esperar() {   // se ha quedado sin datos: si dura un momento, el círculo dando vueltas
    clearTimeout(relojEspera);
    relojEspera = setTimeout(() => { if (E.enVideo) { mostrarCarga(0, ''); carga.classList.add('esperando'); } }, 220);
  }
  function cargarVideo(d) {
    const mio = cambio;
    // Safari solo deja sonar un vídeo si se le ha tocado durante un clic o una tecla de la persona: este es ese momento
    if (!video.getAttribute('src')) { try { video.load(); } catch (err) { /* nada */ } }
    if (SON.forzado) { SON.forzado = false; video.muted = false; }
    clase('v-fallo', false);
    fallo.hidden = true;
    E.pedirPlay = true;
    mostrarCarga(0, 'Cargando el vídeo…');
    carga.classList.add('esperando');
    const ctl = window.AbortController ? new AbortController() : null;
    E.carga = ctl || {};
    ponerIconos();
    const MS = window.MediaSource;
    const puedeFlujo = d.flujo && d.codec && !d.sinFlujo && MS && typeof MS.isTypeSupported === 'function' && MS.isTypeSupported(d.codec)
      && window.ReadableStream && !descargados.has(d.video);
    if (puedeFlujo) flujo(d, mio, ctl).catch(() => { if (mio === cambio) entero(d, mio, ctl); });
    else entero(d, mio, ctl);
  }
  // El archivo troceado, con MediaSource: se ve mientras se descarga
  function flujo(d, mio, ctl) {
    return new Promise((resolver, fallar) => {
      const ms = new window.MediaSource();
      const url = URL.createObjectURL(ms);
      let empezado = false;
      const mal = (err) => { if (!empezado && mio === cambio) { empezado = true; E.malFlujo = null; fallar(err); } };
      E.etapa = 'flujo';
      E.malFlujo = mal;
      ms.addEventListener('sourceopen', () => {
        URL.revokeObjectURL(url);
        if (mio !== cambio) return;
        let sb;
        try { sb = ms.addSourceBuffer(d.codec); } catch (err) { mal(err); return; }
        const cola = []; let fin = false, puesta = false;
        const bombear = () => {
          if (mio !== cambio || ms.readyState !== 'open' || sb.updating) return;
          if (cola.length) {
            const n = cola.reduce((s, c) => s + c.length, 0), junto = new Uint8Array(n);
            let o = 0;
            cola.splice(0).forEach((c) => { junto.set(c, o); o += c.length; });
            try { sb.appendBuffer(junto); } catch (err) { mal(err); }
            return;
          }
          if (fin) { try { ms.endOfStream(); } catch (err) { /* ya cerrado */ } }
        };
        sb.addEventListener('updateend', () => {
          if (!puesta && d.duracion && ms.readyState === 'open' && !sb.updating) { try { ms.duration = d.duracion; puesta = true; } catch (err) { /* la pone el final */ } }
          if (mio === cambio) pintarCargado();
          bombear();
        });
        sb.addEventListener('error', () => mal(new Error('SourceBuffer')));
        fetch(d.flujo, ctl ? { signal: ctl.signal } : {}).then((r) => {
          if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
          const lector = r.body.getReader();
          const leer = () => lector.read().then((res) => {
            if (mio !== cambio) { lector.cancel().catch(() => {}); return; }
            if (res.done) { fin = true; bombear(); return; }
            cola.push(res.value);
            bombear();
            return leer();
          });
          return leer();
        }).catch(mal);
      }, { once: true });
      const listo = () => { video.removeEventListener('canplay', listo); if (!empezado) { empezado = true; E.malFlujo = null; resolver(); } };
      video.addEventListener('canplay', listo);
      ponerFuente(url, d, mio);
    });
  }
  // El archivo entero, descargado con su porcentaje y reproducido desde memoria
  function entero(d, mio, ctl) {
    E.etapa = 'entero';
    const ya = descargados.get(d.video);
    if (ya) { ponerFuente(ya, d, mio); return; }
    carga.classList.remove('esperando');
    fetch(d.video, ctl ? { signal: ctl.signal } : {}).then((r) => {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const total = +r.headers.get('Content-Length') || 0;
      if (!r.body || !total) return r.blob();
      const lector = r.body.getReader(), trozos = [];
      let leido = 0;
      const leer = () => lector.read().then((res) => {
        if (res.done) return new Blob(trozos, { type: 'video/mp4' });
        trozos.push(res.value); leido += res.value.length;
        if (mio === cambio) {
          const f = Math.min(1, leido / total);
          mostrarCarga(f, 'Cargando el vídeo… ' + Math.round(f * 100) + ' %');
          pintarCargado(f);
        }
        return leer();
      });
      return leer();
    }).then((blob) => {
      const url = URL.createObjectURL(blob.type ? blob : new Blob([blob], { type: 'video/mp4' }));
      descargados.set(d.video, url);
      if (mio === cambio) ponerFuente(url, d, mio);
    }).catch((err) => {
      if (mio !== cambio || (err && err.name === 'AbortError')) return;
      E.etapa = 'directo';
      ponerFuente(d.video, d, mio);   // último recurso: la dirección tal cual
    });
  }
  let alListo = null;
  function soltarListo() {
    if (!alListo) return;
    video.removeEventListener('loadeddata', alListo);
    video.removeEventListener('playing', alListo);
    alListo = null;
  }
  function ponerFuente(url, d, mio) {
    if (mio !== cambio) return;
    soltarListo();
    alListo = () => {   // ya hay imagen: el vídeo ocupa el sitio del cartel
      soltarListo();
      if (mio !== cambio) return;
      quitarCarga();
      if (video.videoWidth) { E.w = video.videoWidth; E.h = video.videoHeight; }
      E.enVideo = true;
      clase('v-cargado', true);
      foto.hidden = true; video.hidden = false;
      entrar(video);
      // Si lo primero que llega no empieza justo en el segundo 0, se salta hasta donde empieza
      const b = video.buffered;
      if (b.length && b.start(0) > 0.001 && video.currentTime < b.start(0)) { try { video.currentTime = b.start(0); } catch (err) { /* nada */ } }
      E.giroAuto = giroEn(d.giros, video.currentTime || 0);
      medir(); encajar(); pintar();
      pintarCargado();
      actualizarMando(video.currentTime || 0);
      ponerIconos();
      if (!video.paused) programar();
      cargarTira(d);
      sesionPoner(d);
      actividad();
    };
    video.addEventListener('loadeddata', alListo);
    video.addEventListener('playing', alListo);   // algún móvil no avisa de «loadeddata» hasta que empieza
    video.defaultPlaybackRate = SON.vel;
    video.src = url;
    video.playbackRate = SON.vel;
    if (E.pedirPlay) reproducir();
  }
  function reproducir() {
    const mio = cambio;
    let p;
    try { p = video.play(); } catch (err) { return; }
    if (!p || !p.catch) return;
    p.catch((err) => {
      // AbortError: se ha pasado a otro o se ha pausado antes de empezar. NotAllowedError: el navegador no deja
      if (mio !== cambio || !err || err.name !== 'NotAllowedError') return;
      if (video.muted) { ponerIconos(); return; }   // ni en silencio: se queda parado, con el botón de reproducir
      // No deja empezar con sonido sin un toque: empieza en silencio y se ofrece activarlo
      SON.forzado = true;
      video.muted = true;
      sonar.hidden = false;
      const q = video.play();
      if (q && q.catch) q.catch(() => ponerIconos());
    });
  }
  function fallar() {
    E.pedirPlay = false;
    quitarCarga();
    clase('v-fallo', true);
    fallo.hidden = false;
    anuncio.textContent = 'No se ha podido cargar el vídeo.';
    cuidarFoco();
    actividad();
  }
  function pararVideo() {
    if (E.carga) { try { E.carga.abort(); } catch (err) { /* nada */ } E.carga = null; }
    E.pedirPlay = false; E.etapa = ''; E.malFlujo = null;
    soltarListo();
    if (bucle && vfc && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(bucle); else cancelAnimationFrame(bucle);
    bucle = 0;
    clearTimeout(ocio); ocio = 0;
    clearTimeout(relojBusca); relojBusca = 0; pendiente = null;
    if (arrastre) { arrastre = null; barra.classList.remove('arrastrando'); }
    cerrarMenu(false);
    ocultarGlobo();
    quitarCarga();
    sonar.hidden = true; fallo.hidden = true;
    clearTimeout(avisoReloj); aviso.classList.remove('ver');
    if (video.getAttribute('src')) {
      video.pause();
      video.removeAttribute('src');
      try { video.load(); } catch (err) { /* nada */ }
    }
    video.hidden = true;
    E.enVideo = false;
    ['v-cargado', 'v-sonando', 'v-fin', 'v-fallo'].forEach((c) => dialogo.classList.remove(c));
    sesionQuitar();
  }
  function alternarPlay(conAviso) {
    if (!esVideo()) return;
    if (!E.enVideo) {
      if (dialogo.classList.contains('v-fallo')) mostrar(E.i, true);
      else if (!E.carga) cargarVideo(E.item);
      else {   // aún está cargando: se cambia de idea (que no arranque solo al llegar) o se vuelve a pedir
        E.pedirPlay = !E.pedirPlay;
        if (!E.pedirPlay) video.pause(); else if (video.getAttribute('src')) reproducir();
        ponerIconos();
      }
      return;
    }
    const parado = video.paused || video.ended;
    if (parado) reproducir(); else video.pause();
    if (conAviso && !tactil) avisar(parado ? ICO.play : ICO.pausa, '', 'en-centro');
  }
  function ponerIconos() {
    const fin = E.enVideo && video.ended && !arrastre;
    // En marcha, o a punto: mientras carga para arrancar, el botón ya es «pausar» (y pulsarlo evita que arranque)
    const sonando = E.enVideo ? ((!video.paused && !video.ended) || !!(arrastre && arrastre.seguia)) : !!(E.carga && E.pedirPlay);
    const ico = sonando ? ICO.pausa : fin ? ICO.otra : ICO.play, texto = sonando ? 'Pausar' : fin ? 'Ver otra vez' : 'Reproducir';
    BB.play.forEach((b) => {
      if (b._ico !== ico) { b.innerHTML = ico; b._ico = ico; }
      b.setAttribute('aria-label', texto);
      if (b.hasAttribute('title')) b.title = texto + ' (espacio)';
    });
    clase('v-sonando', sonando);
    clase('v-fin', fin);
    cuidarFoco();
  }

  /* ------------------------------------------------------------------ vídeos: en cada fotograma */
  // El giro de la pista en ese instante, el tamaño que cabe y el mando
  let bucle = 0, vfc = false;
  function cuadro(tMedia) {
    bucle = 0;
    if (!E.enVideo || !E.item) return;
    const t = typeof tMedia === 'number' ? tMedia : video.currentTime;
    E.giroAuto = giroEn(E.item.giros, t);
    encajar();
    pintar();
    actualizarMando(video.currentTime);
    if (!video.paused && !video.ended) programar();
  }
  function programar() {
    if (bucle) return;
    vfc = !!video.requestVideoFrameCallback;
    bucle = vfc ? video.requestVideoFrameCallback((ahora, meta) => cuadro(meta.mediaTime)) : requestAnimationFrame(() => cuadro());
  }
  let relojSeg = -1, relojDur = -1;
  function ponerPos(p) {
    const s = limitar(p || 0, 0, 1).toFixed(4);
    barra.style.setProperty('--p', s);
    hilo.style.setProperty('--p', s);
  }
  function ponerReloj(t, dur) {   // solo toca la página cuando cambia el segundo
    const s = Math.max(0, Math.floor(t || 0)), sd = Math.max(0, Math.floor(dur || 0));
    if (s === relojSeg && sd === relojDur) return;
    relojSeg = s; relojDur = sd;
    relojAhora.textContent = tFormato(s);
    relojTotal.textContent = tFormato(sd);
    barra.setAttribute('aria-valuemax', String(sd));
    barra.setAttribute('aria-valuenow', String(Math.min(s, sd)));
    barra.setAttribute('aria-valuetext', tFormato(s) + ' de ' + tFormato(sd));
  }
  function actualizarMando(t) {
    const dur = duracion();
    if (arrastre) return;   // mientras se arrastra, la barra sigue al dedo
    ponerPos(t / dur);
    ponerReloj(t, dur);
  }
  // Lo ya descargado, más claro en la barra: los trozos que tiene el vídeo o, mientras baja entero, la parte bajada
  function pintarCargado(fraccion) {
    const tramos = [];
    if (typeof fraccion === 'number') { if (fraccion > 0) tramos.push([0, fraccion]); }
    else if (video.getAttribute('src')) {
      const dur = duracion(), b = video.buffered;
      for (let k = 0; k < b.length; k++) tramos.push([b.start(k) / dur, b.end(k) / dur]);
    }
    if (!tramos.length) { capaCarga.style.background = 'none'; return; }
    const c = 'rgba(255, 255, 255, .3)', pct = (v) => (100 * limitar(v, 0, 1)).toFixed(2) + '%';
    capaCarga.style.background = 'linear-gradient(90deg, ' + tramos.map((x) => 'transparent ' + pct(x[0]) + ', ' + c + ' ' + pct(x[0]) + ', ' + c + ' ' + pct(x[1]) + ', transparent ' + pct(x[1])).join(', ') + ')';
  }

  /* ------------------------------------------------------------------ vídeos: la barra de tiempo */
  // Ir a un momento. Al arrastrar se piden muchos seguidos: no se pide otro hasta que el anterior ha llegado (o tarda)
  let pendiente = null, tBusca = 0, relojBusca = 0;
  function buscar(t) {
    t = limitar(t, 0, Math.max(0, duracion() - 0.05));   // nunca el final exacto: «reproducir» volvería a empezar
    const ahora = performance.now();
    if (video.seeking && ahora - tBusca < 240) {
      pendiente = t;
      if (!relojBusca) relojBusca = setTimeout(() => { relojBusca = 0; if (pendiente !== null) { const x = pendiente; pendiente = null; tBusca = 0; buscar(x); } }, 250);
      return;
    }
    pendiente = null; tBusca = ahora;
    try { video.currentTime = t; } catch (err) { /* aún no se puede */ }
  }
  function irA(t) {
    if (!E.enVideo) return;
    const dur = duracion();
    t = limitar(t, 0, Math.max(0, dur - 0.05));
    buscar(t);
    ponerPos(t / dur);
    ponerReloj(t, dur);
    actividad();
  }
  function saltar(d, conAviso) {
    if (!E.enVideo) return;
    irA((pendiente !== null ? pendiente : video.currentTime) + d);
    if (conAviso) avisar(d < 0 ? ICO.rebobina : ICO.avanza, (d < 0 ? '−' : '+') + Math.abs(d) + ' s', d < 0 ? 'en-izq' : 'en-der');
  }
  const fraccionEn = (x) => { const r = barra.getBoundingClientRect(); return r.width ? limitar((x - r.left) / r.width, 0, 1) : 0; };
  // El globo: la hora de ese punto de la barra y, si ya ha llegado la tira, su miniatura (derecha, como se verá)
  function verGlobo(x, t) {
    const d = E.item;
    if (!d) return;
    globoHora.textContent = tFormato(t);
    const conMini = !!(d.tira && d.tiraLista && d.tiraN);
    globoMini.hidden = !conMini;
    if (conMini) {
      const z = 0.9, c = d.tiraCelda, k = c / Math.max(d.w, d.h);
      const i = limitar(Math.round(t / d.tiraPaso), 0, d.tiraN - 1), filas = Math.ceil(d.tiraN / d.tiraCol);
      let fw = Math.max(2, Math.round(d.w * k)), fh = Math.max(2, Math.round(d.h * k));
      if (Math.abs(Math.round(giroCrudo(d.giros, i * d.tiraPaso) / 90)) % 2) { const x2 = fw; fw = fh; fh = x2; }   // en ese segundo está de lado
      if (globoMini._de !== d.tira) { globoMini._de = d.tira; globoMini.style.backgroundImage = 'url("' + d.tira + '")'; }
      globoMini.style.width = (fw * z).toFixed(1) + 'px';
      globoMini.style.height = (fh * z).toFixed(1) + 'px';
      globoMini.style.backgroundSize = (Math.min(d.tiraN, d.tiraCol) * c * z).toFixed(1) + 'px ' + (filas * c * z).toFixed(1) + 'px';
      globoMini.style.backgroundPosition = (-((i % d.tiraCol) * c + Math.floor((c - fw) / 2)) * z).toFixed(1) + 'px ' + (-(Math.floor(i / d.tiraCol) * c + Math.floor((c - fh) / 2)) * z).toFixed(1) + 'px';
    }
    globo.hidden = false;
    clase('v-mirando', true);
    const r = barra.getBoundingClientRect(), w = globo.offsetWidth;
    globo.style.transform = 'translateX(' + (limitar(x - r.left, Math.min(w / 2, r.width / 2), Math.max(r.width / 2, r.width - w / 2)) - w / 2).toFixed(1) + 'px)';
  }
  function ocultarGlobo() { globo.hidden = true; barra.classList.remove('mirando'); clase('v-mirando', false); }
  function cargarTira(d) {
    if (!d.tira || d.tiraPedida || ahorroDatos()) return;
    d.tiraPedida = true;
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => { d.tiraLista = true; };
    im.src = d.tira;
  }

  let arrastre = null;   // {id, x0, t, movido, seguia, dedo}
  barra.addEventListener('pointerdown', (e) => {
    if (!E.enVideo || (e.pointerType === 'mouse' && e.button !== 0)) return;
    try { barra.setPointerCapture(e.pointerId); } catch (err) { /* nada */ }
    const f = fraccionEn(e.clientX), dur = duracion();
    arrastre = { id: e.pointerId, x0: e.clientX, t: f * dur, movido: false, seguia: false, dedo: e.pointerType !== 'mouse' };
    barra.classList.add('arrastrando');
    ponerPos(f); ponerReloj(arrastre.t, dur);
    buscar(arrastre.t);
    verGlobo(e.clientX, arrastre.t);
    actividad();
  });
  barra.addEventListener('pointermove', (e) => {
    if (arrastre && e.pointerId === arrastre.id) {
      const f = fraccionEn(e.clientX), dur = duracion();
      if (!arrastre.movido && Math.abs(e.clientX - arrastre.x0) > 3) {
        arrastre.movido = true;   // arrastrando de verdad: se para mientras tanto, para que el sonido no vaya a trompicones
        if (!video.paused && !video.ended) { arrastre.seguia = true; video.pause(); }
      }
      arrastre.t = f * dur;
      ponerPos(f); ponerReloj(arrastre.t, dur);
      buscar(arrastre.t);
      verGlobo(e.clientX, arrastre.t);
      return;
    }
    if (e.pointerType !== 'mouse' || !E.enVideo) return;
    const f = fraccionEn(e.clientX);
    barra.style.setProperty('--m', f.toFixed(4));
    barra.classList.add('mirando');
    verGlobo(e.clientX, f * duracion());
  });
  function finArrastre(e) {
    if (!arrastre || e.pointerId !== arrastre.id) return;
    const a = arrastre;
    arrastre = null;
    barra.classList.remove('arrastrando');
    buscar(a.t);
    if (a.seguia) reproducir();
    if (a.dedo || e.type !== 'pointerup') ocultarGlobo();
    ponerIconos();
    actividad();
  }
  barra.addEventListener('pointerup', finArrastre);
  barra.addEventListener('pointercancel', finArrastre);
  barra.addEventListener('lostpointercapture', finArrastre);
  barra.addEventListener('pointerleave', () => { if (!arrastre) ocultarGlobo(); });
  barra.addEventListener('keydown', (e) => {
    if (!E.enVideo || e.altKey || e.ctrlKey || e.metaKey) return;
    const ahora = pendiente !== null ? pendiente : video.currentTime;
    const t = { ArrowLeft: ahora - 5, ArrowDown: ahora - 5, ArrowRight: ahora + 5, ArrowUp: ahora + 5, PageDown: ahora - 10, PageUp: ahora + 10, Home: 0, End: duracion() }[e.key];
    if (t === undefined) return;
    e.preventDefault(); e.stopPropagation();   // aquí las flechas mueven el vídeo, no pasan de foto ni cambian el volumen
    irA(t);
  });

  /* ------------------------------------------------------------------ vídeos: volumen y velocidad */
  const volActual = () => (video.muted ? 0 : video.volume);
  function pintarVolumen() {
    const sin = !!(E.item && E.item.tipo === 'video' && !E.item.sonido);
    const mudo = sin || video.muted || video.volume === 0, v = mudo ? 0 : video.volume, pct = Math.round(v * 100);
    const ico = mudo ? ICO.vol0 : v < 0.5 ? ICO.vol1 : ICO.vol2;
    if (B.silencio._ico !== ico) { B.silencio.innerHTML = ico; B.silencio._ico = ico; }
    B.silencio.setAttribute('aria-pressed', String(mudo));
    B.silencio.title = sin ? 'Este vídeo no tiene sonido' : (mudo ? 'Activar el sonido' : 'Silenciar') + ' (M)';
    volNivel.value = String(pct);
    volNivel.style.setProperty('--v', pct + '%');
    volNivel.setAttribute('aria-valuetext', sin ? 'Este vídeo no tiene sonido' : mudo ? 'Silenciado' : pct + ' %');
  }
  function avisarVolumen() {
    const mudo = video.muted || video.volume === 0, pct = Math.round(video.volume * 100);
    const texto = mudo ? 'Silenciado' : volAjustable ? pct + ' %' : 'Con sonido';
    avisar(mudo ? ICO.vol0 : video.volume < 0.5 ? ICO.vol1 : ICO.vol2, texto, 'en-alto');
    anuncio.textContent = mudo ? 'Silenciado' : volAjustable ? 'Volumen ' + pct + ' %' : 'Con sonido';
  }
  function sinSonido() {   // el vídeo no lleva sonido: se dice y no se toca nada
    if (!esVideo() || E.item.sonido) return false;
    avisar(ICO.vol0, 'Este vídeo no tiene sonido', 'en-alto');
    anuncio.textContent = 'Este vídeo no tiene sonido';
    return true;
  }
  // SON.previo es el volumen que vuelve al quitar el silencio. Mientras se arrastra la raya no cambia (se decide al soltar)
  let volAntes = 0;   // el volumen que había al empezar a arrastrar la raya
  const volAudible = () => Math.max(SON.previo || 1, 0.25);
  function ponerVolumen(v, conAviso, deLaRaya) {   // de 0 a 1
    if (sinSonido()) return;
    v = limitar(Math.round(v * 20) / 20, 0, 1);
    SON.forzado = false; sonar.hidden = true;
    if (volAjustable) { video.volume = v; if (v > 0 && !(deLaRaya && volAntes > 0)) SON.previo = v; }
    video.muted = v === 0;
    pintarVolumen();
    if (conAviso) avisarVolumen();
  }
  function alternarSilencio(conAviso) {
    if (sinSonido()) return;
    SON.forzado = false; sonar.hidden = true;
    if (video.muted || video.volume === 0) {
      if (volAjustable && video.volume === 0) video.volume = volAudible();
      video.muted = false;
    } else video.muted = true;
    pintarVolumen();
    if (conAviso) avisarVolumen();
  }
  function activarSonido() {   // el botón «Activar el sonido» que sale cuando el navegador ha obligado a empezar en silencio
    SON.forzado = false; sonar.hidden = true;
    if (volAjustable && video.volume === 0) video.volume = volAudible();
    video.muted = false;
    pintarVolumen();
    cuidarFoco();
    if (E.enVideo && video.paused && !video.ended) reproducir();
  }
  volNivel.addEventListener('pointerdown', () => { volAntes = volActual(); });
  volNivel.addEventListener('input', () => ponerVolumen(volNivel.value / 100, false, true));
  // Al soltar: el volumen que queda es el elegido; si se ha dejado en cero, vuelve el de antes de arrastrar
  volNivel.addEventListener('change', () => { const v = volActual(); if (v > 0) SON.previo = v; else if (volAntes > 0) SON.previo = volAntes; volAntes = 0; });
  volCaja.addEventListener('wheel', (e) => {   // la rueda del ratón sobre el volumen lo sube y lo baja
    if (volNivel.disabled || !volAjustable) return;
    e.preventDefault();
    ponerVolumen(volActual() + (e.deltaY < 0 ? 0.05 : -0.05), false);
    actividad();
  }, { passive: false });

  let menuAbierto = false;
  function pintarVelocidad() {
    velTxt.textContent = velTexto(SON.vel);
    B.velocidad.setAttribute('aria-label', 'Velocidad: ' + (SON.vel === 1 ? 'normal' : velTexto(SON.vel)));
    B.velocidad.classList.toggle('activa', SON.vel !== 1);
    $$('[data-v-vel-op]', velMenu).forEach((b) => b.setAttribute('aria-checked', String(+b.dataset.vVelOp === SON.vel)));
  }
  function ponerVelocidad(v, conAviso) {
    SON.vel = v;
    video.defaultPlaybackRate = v;
    video.playbackRate = v;
    pintarVelocidad();
    sesionPos();
    if (conAviso) { avisar(ICO.velocidad, v === 1 ? 'Velocidad normal' : velTexto(v), 'en-alto'); anuncio.textContent = 'Velocidad ' + (v === 1 ? 'normal' : velTexto(v)); }
  }
  function pasoVelocidad(dir) {
    const i = limitar(VELOCIDADES.indexOf(SON.vel) + dir, 0, VELOCIDADES.length - 1);
    ponerVelocidad(VELOCIDADES[i < 0 ? 2 : i], true);
  }
  function abrirMenu() {
    if (menuAbierto) return;
    menuAbierto = true;
    velMenu.hidden = false;
    dialogo.classList.add('v-menu');   // el pie de foto se aparta mientras tanto
    B.velocidad.setAttribute('aria-expanded', 'true');
    ($('[aria-checked="true"]', velMenu) || velMenu.firstElementChild).focus({ preventScroll: true });
    actividad();
  }
  function cerrarMenu(devolverFoco) {
    if (!menuAbierto) return;
    menuAbierto = false;
    velMenu.hidden = true;
    dialogo.classList.remove('v-menu');
    B.velocidad.setAttribute('aria-expanded', 'false');
    if (devolverFoco || velMenu.contains(doc.activeElement)) B.velocidad.focus({ preventScroll: true });
    actividad();
  }
  velMenu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v-vel-op]');
    if (!b) return;
    ponerVelocidad(+b.dataset.vVelOp, false);
    cerrarMenu(true);
  });
  velMenu.addEventListener('keydown', (e) => {
    const ops = $$('[data-v-vel-op]', velMenu), i = ops.indexOf(doc.activeElement), n = ops.length;
    const j = { ArrowDown: (i + 1) % n, ArrowUp: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (e.key === 'Tab') { e.preventDefault(); cerrarMenu(true); return; }
    if (j === undefined) return;
    e.preventDefault(); e.stopPropagation();
    ops[j].focus({ preventScroll: true });
  });
  // Safari no da el foco a un botón al pulsarlo: si lo que se está pulsando es el propio menú, no se cierra por eso
  let velPulsado = 0;
  velCaja.addEventListener('focusout', (e) => { if (menuAbierto && !velCaja.contains(e.relatedTarget) && performance.now() - velPulsado > 400) cerrarMenu(false); });

  /* ------------------------------------------------------------------ vídeos: avisos, mando que se esconde */
  // Un aviso corto encima del vídeo: lo que se acaba de hacer (pausa, salto, volumen…)
  let avisoReloj = 0;
  function avisar(ico, texto, sitio) {
    aviso.className = 'visor-aviso ' + (sitio || 'en-centro');
    aviso.innerHTML = ico + (texto ? '<span>' + texto + '</span>' : '');
    void aviso.offsetWidth;
    aviso.classList.add('ver');
    clearTimeout(avisoReloj);
    avisoReloj = setTimeout(() => aviso.classList.remove('ver'), sitio === 'en-alto' ? 1200 : 620);
  }
  // Con el dedo o con el ratón: lo dice lo último que se ha usado (un portátil puede tener las dos cosas)
  let tactil = window.matchMedia('(pointer: coarse)').matches;
  function ponTactil(si) { if (si !== tactil) { tactil = si; clase('tactil', si); } if (si) sobre = false; }
  clase('tactil', tactil);
  // El mando se esconde solo: con el vídeo en marcha, a los pocos segundos de no tocar nada; parado (con ratón o
  // teclado), algo más tarde, para poder mirar la imagen entera. Vuelve con cualquier movimiento, toque o tecla.
  const MANDOS = '.visor-mando, .visor-herr, .visor-flecha, .visor-sonar, .visor-centro, .visor-fallo';
  let ocio = 0, sobre = false, ratonX = -1, ratonY = -1;
  function conTeclado() {
    const a = doc.activeElement;
    try { return !!(a && caja.contains(a) && a.matches(':focus-visible')); } catch (err) { return false; }
  }
  function puedeEsconderse() {
    return dialogo.open && esVideo() && E.enVideo && !arrastre && !menuAbierto && !sobre && !video.ended
      && fallo.hidden && carga.hidden && !(tactil && video.paused);
  }
  function actividad() {
    dialogo.classList.remove('visor-limpio');
    clearTimeout(ocio); ocio = 0;
    if (!dialogo.open || !esVideo() || !E.enVideo) return;
    const parado = video.paused || video.ended;
    if (parado && tactil) return;
    ocio = setTimeout(() => { ocio = 0; if (puedeEsconderse()) dialogo.classList.add('visor-limpio'); },
      parado ? 4500 : conTeclado() ? 6000 : tactil ? 3200 : 2600);
  }
  caja.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (e.clientX === ratonX && e.clientY === ratonY) return;   // el navegador también avisa cuando lo que se mueve es la página
    ratonX = e.clientX; ratonY = e.clientY;
    ponTactil(false);
    sobre = !!(e.target.closest && e.target.closest(MANDOS));
    actividad();
  }, true);
  caja.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { sobre = false; actividad(); } });
  let tragarToque = false;
  caja.addEventListener('pointerdown', (e) => {
    const dedo = e.pointerType !== 'mouse';
    ponTactil(dedo);
    tragarToque = false;
    if (velCaja.contains(e.target)) velPulsado = performance.now();
    else if (menuAbierto) { cerrarMenu(false); tragarToque = escena.contains(e.target); }
    // Con el dedo sobre el vídeo decide el toque (enseña o esconde); en lo demás, cualquier pulsación enseña el mando
    if (!dedo || !escena.contains(e.target) || e.target.closest('button')) actividad();
  }, true);
  doc.addEventListener('keydown', () => { if (dialogo.open) actividad(); }, true);
  caja.addEventListener('focusin', () => actividad());

  video.addEventListener('play', () => { ponerIconos(); programar(); actividad(); sesionPos(); });
  video.addEventListener('pause', () => { ponerIconos(); cuadro(); if (!arrastre) actividad(); sesionPos(); });
  video.addEventListener('ended', () => { ponerIconos(); cuadro(); quitarCarga(); actividad(); });
  video.addEventListener('seeking', () => { ponerIconos(); if (E.enVideo && video.readyState < 3) esperar(); });
  video.addEventListener('seeked', () => {
    if (pendiente !== null) { const t = pendiente; pendiente = null; tBusca = 0; buscar(t); }
    if (E.enVideo && (video.paused || video.readyState >= 3)) quitarCarga();
    ponerIconos();
    cuadro();
    sesionPos();
  });
  video.addEventListener('timeupdate', () => { if (video.paused) cuadro(); });
  video.addEventListener('waiting', () => { if (E.enVideo) esperar(); });
  video.addEventListener('playing', () => { if (E.enVideo) quitarCarga(); actividad(); });
  video.addEventListener('canplay', () => { if (E.enVideo) quitarCarga(); });
  video.addEventListener('progress', () => pintarCargado());
  video.addEventListener('durationchange', () => { if (E.enVideo) { pintarCargado(); actualizarMando(video.currentTime); } });
  video.addEventListener('volumechange', pintarVolumen);
  video.addEventListener('ratechange', sesionPos);
  video.addEventListener('error', () => {
    if (!esVideo() || !video.getAttribute('src')) return;
    if (E.etapa === 'flujo') {
      E.item.sinFlujo = true;   // la próxima vez, el archivo entero
      if (E.malFlujo) { E.malFlujo(new Error('vídeo')); return; }   // aún no había empezado: se prueba ya con el entero
    }
    fallar();
  });

  // Los controles del sistema (pantalla de bloqueo del móvil, teclas multimedia): título, cartel y lo básico
  const sesionMedia = 'mediaSession' in navigator ? navigator.mediaSession : null;
  const ACCIONES_SESION = ['play', 'pause', 'seekbackward', 'seekforward', 'seekto'];
  function sesionPoner(d) {
    if (!sesionMedia || !window.MediaMetadata) return;
    try {
      const cartel = d.img ? (d.img.currentSrc || d.img.src) : '';
      sesionMedia.metadata = new window.MediaMetadata({ title: d.titulo || 'Vídeo de obra', artist: 'Aquareforma', artwork: cartel ? [{ src: cartel }] : [] });
    } catch (err) { /* nada */ }
    const hacer = {
      play: () => { if (E.enVideo) reproducir(); },
      pause: () => video.pause(),
      seekbackward: (x) => saltar(-((x && x.seekOffset) || 10), false),
      seekforward: (x) => saltar((x && x.seekOffset) || 10, false),
      seekto: (x) => { if (x && typeof x.seekTime === 'number') irA(x.seekTime); },
    };
    ACCIONES_SESION.forEach((a) => { try { sesionMedia.setActionHandler(a, hacer[a]); } catch (err) { /* no la conoce */ } });
    sesionPos();
  }
  function sesionPos() {
    if (!sesionMedia || !sesionMedia.setPositionState || !E.enVideo) return;
    const dur = duracion();
    try { sesionMedia.setPositionState({ duration: dur, playbackRate: video.playbackRate || 1, position: limitar(video.currentTime || 0, 0, dur) }); } catch (err) { /* nada */ }
  }
  function sesionQuitar() {
    if (!sesionMedia || !sesionMedia.metadata) return;
    try { sesionMedia.metadata = null; } catch (err) { /* nada */ }
    ACCIONES_SESION.forEach((a) => { try { sesionMedia.setActionHandler(a, null); } catch (err) { /* nada */ } });
  }

  /* ------------------------------------------------------------------ pantalla completa, botones y teclado */
  const pcElemento = () => doc.fullscreenElement || doc.webkitFullscreenElement || null;
  const pcPedir = caja.requestFullscreen || caja.webkitRequestFullscreen;
  const hayPC = !!(pcPedir && (doc.fullscreenEnabled || doc.webkitFullscreenEnabled));
  function pantallaCompleta() {
    if (pcElemento()) { (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc); return; }
    const p = pcPedir && pcPedir.call(caja);
    if (p && p.catch) p.catch(() => {});
  }
  if (hayPC) BB.pantalla.forEach((b) => { b.hidden = false; });
  ['fullscreenchange', 'webkitfullscreenchange'].forEach((t) => doc.addEventListener(t, () => {
    const dentro = pcElemento() === caja, texto = dentro ? 'Salir de pantalla completa' : 'Pantalla completa';
    BB.pantalla.forEach((b) => { b.innerHTML = dentro ? ICO.salir : ICO.pantalla; b.setAttribute('aria-label', texto); b.title = texto + ' (F)'; });
    requestAnimationFrame(alCambiarTamano);
  }));
  const acciones = {
    cerrar: () => cerrar(),
    anterior: () => mostrar(E.i - 1),
    siguiente: () => mostrar(E.i + 1),
    acercar: () => zoomAnimado(E.s * 1.6, 0, centroY()),
    alejar: () => (E.s / 1.6 <= 1.02 ? ajustar() : zoomAnimado(E.s / 1.6, 0, centroY())),
    ajustar: () => animar({ rot: Math.round(E.rot / 360) * 360, s: 1, tx: 0, ty: 0 }, 300),
    girar: () => animar({ rot: E.rot + 90, s: 1, tx: 0, ty: 0 }, 300),
    pantalla: pantallaCompleta,
    play: () => alternarPlay(false),
    atras: () => saltar(-5, true),
    adelante: () => saltar(5, true),
    silencio: () => alternarSilencio(false),
    sonar: activarSonido,
    velocidad: () => (menuAbierto ? cerrarMenu(false) : abrirMenu()),
    reintentar: () => mostrar(E.i, true),
  };
  dialogo.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v-accion]');
    if (b && !b.disabled && acciones[b.dataset.vAccion]) acciones[b.dataset.vAccion]();
  });
  // Las teclas se escuchan en el documento: si el foco se queda fuera del visor (hay navegadores que lo dejan en la
  // página al pulsar con el ratón donde no hay nada), siguen funcionando. Con el visor abierto, lo demás está inerte.
  doc.addEventListener('keydown', (e) => {
    if (!dialogo.open || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key, o = e.target, conVideo = esVideo();
    const enBoton = !!(o.matches && o.matches('button, input'));
    if (k === '+' || k === '=') { e.preventDefault(); acciones.acercar(); }
    else if (k === '-' || k === '_') { e.preventDefault(); if (!B.alejar.disabled) acciones.alejar(); }
    else if (k === '0') { e.preventDefault(); acciones.ajustar(); }
    else if ((k === 'r' || k === 'R') && !B.girar.hidden) { e.preventDefault(); acciones.girar(); }
    else if ((k === 'f' || k === 'F') && hayPC) { e.preventDefault(); pantallaCompleta(); }
    else if (conVideo && (k === 'k' || k === 'K' || (k === ' ' && !enBoton))) { e.preventDefault(); alternarPlay(true); }
    else if (conVideo && (k === 'm' || k === 'M')) { e.preventDefault(); alternarSilencio(true); }
    else if (conVideo && (k === 'j' || k === 'J')) { e.preventDefault(); saltar(-10, true); }
    else if (conVideo && (k === 'l' || k === 'L')) { e.preventDefault(); saltar(10, true); }
    else if (conVideo && (k === '<' || k === '>')) { e.preventDefault(); pasoVelocidad(k === '>' ? 1 : -1); }
    else if (k.indexOf('Arrow') === 0 && o !== volNivel) {
      const horizontal = k === 'ArrowLeft' || k === 'ArrowRight';
      if (E.s > 1.01) {   // ampliada: las flechas la mueven
        e.preventDefault();
        const m = { ArrowLeft: [90, 0], ArrowRight: [-90, 0], ArrowUp: [0, 90], ArrowDown: [0, -90] }[k];
        animar(destino(() => { E.tx += m[0]; E.ty += m[1]; encajar(); }), 140);
      } else if (conVideo && horizontal && e.shiftKey) {
        e.preventDefault();
        saltar(k === 'ArrowRight' ? 5 : -5, true);
      } else if (conVideo && !horizontal) {
        e.preventDefault();
        ponerVolumen(volActual() + (k === 'ArrowUp' ? 0.1 : -0.1), true);
      } else if (horizontal && E.lista.length > 1) {
        e.preventDefault();
        mostrar(E.i + (k === 'ArrowRight' ? 1 : -1));
      }
    }
  });

  /* ------------------------------------------------------------------ abrir y cerrar */
  function abrir(b) {
    const grupo = grupoDe(b);
    E.lista = visibles(grupo);
    if (E.lista.indexOf(b) < 0) E.lista = [b];
    dialogo.classList.remove('visor-limpio');
    const nuevo = !dialogo.open;
    if (nuevo) {
      raiz.classList.add('visor-abierto');
      dialogo.showModal();
      B.cerrar.focus({ preventScroll: true });
      // El botón «atrás» del móvil cierra el visor en vez de salir de la página
      if (!E.historia && window.history && history.pushState) {
        try { history.pushState({ aqfVisor: true }, ''); E.historia = true; } catch (err) { E.historia = false; }
      }
    }
    mostrar(E.lista.indexOf(b), true);
    // En un vídeo el foco empieza en «reproducir» (donde está a la vista): así la barra espaciadora lo para y lo pone
    // en marcha desde el primer momento, en vez de pulsar «cerrar»
    if (nuevo && esVideo() && playMando.getClientRects().length) playMando.focus({ preventScroll: true });
  }
  function cerrar() { if (dialogo.open) dialogo.close(); alCerrar(); }
  // Esc: lo cierra el propio visor, para recoger al momento (con el menú de velocidad abierto, cierra solo el menú)
  dialogo.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (menuAbierto) cerrarMenu(true); else cerrar();
  });
  dialogo.addEventListener('close', alCerrar);
  function alCerrar() {
    if (!raiz.classList.contains('visor-abierto')) return;   // ya recogido
    cambio++;
    pararVideo();
    pararInercia(); cancelAnimationFrame(anim); clearTimeout(toqueSimple);
    punteros.clear(); gesto = null;
    raiz.classList.remove('visor-abierto');
    dialogo.classList.remove('visor-limpio');
    dialogo.style.removeProperty('--fondo');
    if (pcElemento()) (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc);
    foto.removeAttribute('src');
    clearTimeout(ayudaReloj); ayuda.hidden = true;
    const b = E.abridor;
    E.item = null;
    // El foco vuelve a la foto o el vídeo que se estaba viendo; la página se desplaza hasta él cuando el navegador ha
    // terminado de volver atrás en el historial (si no, lo deshace al recolocar la página donde estaba)
    if (b) b.focus({ preventScroll: true });
    const llevar = () => { if (b && !dialogo.open) b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: sinMovimiento() ? 'auto' : 'smooth' }); };
    if (E.historia) {
      E.historia = false;
      trasVolver = llevar;
      history.back();
      setTimeout(() => { if (trasVolver === llevar) { trasVolver = null; llevar(); } }, 500);
    } else setTimeout(llevar, 0);
  }
  let trasVolver = null;
  window.addEventListener('popstate', () => {
    if (dialogo.open) { E.historia = false; cerrar(); return; }
    if (trasVolver) { const f = trasVolver; trasVolver = null; setTimeout(f, 0); }
  });

  // Cómo se usa: una vez para las fotos y otra para los vídeos, mientras la página siga abierta
  const ayudaVista = { foto: false, video: false };
  let ayudaReloj = 0;
  function mostrarAyuda(tipo) {
    if (ayudaVista[tipo]) return;
    ayudaVista[tipo] = true;
    ayuda.textContent = tipo === 'video'
      ? (tactil ? 'Toca el vídeo para ver u ocultar los controles. Dos toques a un lado: 5 segundos atrás o adelante.'
        : 'Espacio: reproducir o pausar. Flechas arriba y abajo: volumen. M: silenciar.' + (hayPC ? ' F: pantalla completa.' : ''))
      : (tactil ? 'Pellizca o toca dos veces para acercar. Desliza para pasar; hacia abajo, para cerrar.'
        : 'Clic o rueda para acercar, arrastra para moverte. Flechas para pasar, Esc para cerrar.');
    ayuda.hidden = true;
    void ayuda.offsetWidth;
    ayuda.hidden = false;
    clearTimeout(ayudaReloj);
    ayudaReloj = setTimeout(() => { ayuda.hidden = true; }, 5200);
  }

  function alCambiarTamano() {
    if (!dialogo.open) return;
    medir(); encajar(); pintar();
  }
  if ('ResizeObserver' in window) new ResizeObserver(alCambiarTamano).observe(escena);
  else window.addEventListener('resize', alCambiarTamano);

  volCaja.classList.toggle('sin-nivel', !volAjustable);
  pintarVolumen();
  pintarVelocidad();
  abridores.forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); abrir(b); }));
  window.AQFVisor = { abrir: abrir };
})();
