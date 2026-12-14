/* ==========================================================================
   Aquareforma · Propuesta 5 «Tu primer chapuzón» — interacciones de la página
   Script clásico con defer (funciona con doble clic, file://). Sin librerías.
   - Precios: un único objeto PRECIOS (justo debajo). Diego debe confirmarlos.
   - Configurador: su estado vive en window.AQF.config y avisa a la escena 3D
     (js/escena/, módulos ES) con el evento 'aqf:piscina'.
   ========================================================================== */
(function () {
  'use strict';

  // PRECIOS ORIENTATIVOS PROVISIONALES — Diego debe confirmarlos antes de publicar. IVA no incluido.
  const PRECIOS = {
    calidad: { basica: 0.85, media: 1, alta: 1.35 },           // multiplicador para reformas
    bano:        { nombre: 'Reforma de baño completo', base: [2500, 3500], porM2: [450, 1100], plazo: '1–2 semanas' },
    ducha:       { nombre: 'Cambio de bañera por plato de ducha', fijo: [1200, 2500] },
    cocina:      { nombre: 'Reforma de cocina', base: [3000, 5000], porM2: [400, 1250] },
    integral:    { nombre: 'Reforma integral de vivienda', porM2: [450, 850] },
    pintura:     { nombre: 'Pintura interior (m² de pared y techo)', porM2: [8, 14] },
    pladur:      { nombre: 'Tabique o trasdosado de pladur', porM2: [35, 60] },
    techo:       { nombre: 'Falso techo de pladur', porM2: [30, 50] },
    porcelanico: { nombre: 'Solado porcelánico (material medio y colocación)', porM2: [40, 75] },
    tarima:      { nombre: 'Tarima o parquet instalado', porM2: [30, 70] },
    impermeab:   { nombre: 'Impermeabilización de terraza o cubierta', porM2: [35, 70] },
    cesped:      { nombre: 'Césped artificial instalado', porM2: [25, 45] },
    clima:       { nombre: 'Aire acondicionado split instalado', fijo: [900, 1800] },
    gresite:     { nombre: 'Renovación de gresite de piscina', porM2: [60, 110] },
    fugas:       { nombre: 'Detección y reparación de fugas en piscina', desde: 250 },
    puestaPunto: { nombre: 'Puesta a punto de piscina (visita)', desde: 80 },
    piscina: {
      nombre: 'Piscina de hormigón proyectado',
      porM2Lamina: [780, 1250],                  // € por m² de lámina de agua (8 × 4 m ≈ 25.000–40.000 €)
      factorTipo: { clasica: 1, desbordante: 1.55 },
      extras: { cascada: [2500, 6000], playa: [3000, 8000], led: [600, 1500], escalera: [800, 1800], bombaCalor: [3000, 6000] },
      profundidadMas16: 0.08,                    // +8 % si la profundidad máxima supera 1,6 m
      plazo: 'unas 6 semanas, según tamaño y complejidad'
    }
  };
  // Cálculo: [min, max] = (base + m² × porM2) × calidad; piscina = largo × ancho × porM2Lamina × factorTipo (+ extras) (× 1.08 si prof. > 1,6 m).
  // Redondea a centenas. Formatea con new Intl.NumberFormat('es-ES', { useGrouping: 'always' }) → "5.800 €"

  /* Datos de contacto: los mismos en toda la página */
  const TELEFONO_WA = '34698930488';
  const TELEFONO_VER = '698 930 488';
  const EMAIL = 'dwvg2025@hotmail.com';
  const NOTA_PRECIO = 'Orientativo, IVA no incluido. El precio final, por escrito tras la visita.';
  const ZONAS = ['Málaga capital', 'Torremolinos', 'Benalmádena', 'Fuengirola', 'Mijas', 'Marbella', 'Estepona', 'Manilva', 'Benahavís',
    'Rincón de la Victoria', 'Vélez-Málaga', 'Torre del Mar', 'Nerja', 'Alhaurín de la Torre', 'Alhaurín el Grande', 'Coín', 'Cártama', 'Álora', 'Antequera'];

  const doc = document, html = doc.documentElement;
  const AQF = window.AQF = window.AQF || {};
  const $ = (s, c) => (c || doc).querySelector(s);
  const $$ = (s, c) => Array.prototype.slice.call((c || doc).querySelectorAll(s));
  const mqRM = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Si cambia con la página abierta, la clase también: la lista de fases depende de ella
  if (mqRM.addEventListener) mqRM.addEventListener('change', (e) => html.classList.toggle('rm', e.matches));
  const sinMovimiento = () => mqRM.matches;
  const comoDesplazar = () => (sinMovimiento() ? 'auto' : 'smooth');
  const ICONO = (id) => '<svg class="ico" aria-hidden="true"><use href="#' + id + '"/></svg>';

  /* ------------------------------------------------------------ formato */
  const fmt = (function () {
    try { return new Intl.NumberFormat('es-ES', { useGrouping: 'always' }); } catch (e) { return null; }
  })();
  function miles(n) {
    const s = fmt ? fmt.format(n) : String(n);
    // Navegadores antiguos no agrupan los miles de 4 cifras en español: lo hacemos a mano
    return (n >= 1000 && /^\d+$/.test(s)) ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : s;
  }
  const centenas = (v) => Math.round(v / 100) * 100;
  // Espacio de no separación (U+00A0) entre la cifra y su unidad: «5.800 €» nunca se parte en dos líneas
  const NB = '\u00A0';
  const EUR = NB + '€';
  const euros = (n) => miles(n) + EUR;
  // En la web solo van precios «desde» (Diego, 6 de diciembre): el mínimo del rango, nunca la horquilla
  const coma = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
  const enlaceWA = (texto) => 'https://wa.me/' + TELEFONO_WA + '?text=' + encodeURIComponent(texto);
  const enlaceEmail = (asunto, cuerpo) => 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(asunto) + '&body=' + encodeURIComponent(cuerpo);
  const sinTildes = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[-,.;:'"()]/g, ' ').replace(/\s+/g, ' ').trim();
  const escapar = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mayuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  /* ------------------------------------------------------------ cálculo */
  /* Reformas: (base + m² × porM2) × calidad. Precio fijo: fijo × unidades × calidad. */
  function precioTrabajo(clave, cantidad, calidad) {
    const p = PRECIOS[clave];
    if (!p) return null;
    if (p.desde) return { desde: p.desde };
    const k = PRECIOS.calidad[calidad] || 1;
    let min = 0, max = 0;
    if (p.base) { min += p.base[0]; max += p.base[1]; }
    if (p.porM2) { min += cantidad * p.porM2[0]; max += cantidad * p.porM2[1]; }
    if (p.fijo) { const u = cantidad || 1; min += p.fijo[0] * u; max += p.fijo[1] * u; }
    return { min: centenas(min * k), max: centenas(max * k) };
  }
  /* Piscina: largo × ancho × €/m² × factor del tipo + extras; × 1,08 si pasa de 1,6 m */
  function extrasPiscina(c) {
    const lista = [];
    if (c.tipo === 'playa') lista.push('playa');
    if (c.tipo === 'cascada' || c.extras.cascada) lista.push('cascada');
    ['led', 'escalera', 'bombaCalor'].forEach((k) => { if (c.extras[k]) lista.push(k); });
    return lista;
  }
  function precioPiscina(c) {
    const P = PRECIOS.piscina;
    const f = P.factorTipo[c.tipo] || P.factorTipo.clasica; // «con cascada» y «con playa» parten de la clásica
    const lamina = c.largo * c.ancho;
    let min = lamina * P.porM2Lamina[0] * f, max = lamina * P.porM2Lamina[1] * f;
    extrasPiscina(c).forEach((k) => { min += P.extras[k][0]; max += P.extras[k][1]; });
    if (Math.round(c.prof * 10) > 16) { min *= 1 + P.profundidadMas16; max *= 1 + P.profundidadMas16; }
    return [centenas(min), centenas(max)];
  }
  /* Mismo perfil de vaso que la escena 3D: zona de pie (hasta 1,1 m) y pendiente a la zona honda */
  const suaveStep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function profundidad(x, L, D, playa) {
    const s = Math.min(1.1, D), t = (x + L / 2) / L;
    let d = s + (D - s) * suaveStep(0.42, 0.74, t);
    if (playa) {
      const b = Math.min(2.4, L * 0.3), xb = x + L / 2;
      if (xb < b) d = Math.min(d, 0.42 * (xb / b));
      else if (xb < b + 0.4) d = Math.min(d, 0.42 + (s - 0.42) * suaveStep(0, 1, (xb - b) / 0.4));
    }
    return d;
  }
  function volumen(c) {
    const n = 160, playa = c.tipo === 'playa';
    let suma = 0;
    for (let i = 0; i < n; i++) suma += profundidad(-c.largo / 2 + c.largo * (i + 0.5) / n, c.largo, c.prof, playa);
    return suma / n * c.largo * c.ancho;
  }

  const URL_ESCENA = new URL('escena/escena.js', (document.currentScript && document.currentScript.src) || location.href.replace(/[^/]*$/, 'js/')).href;

  /* ------------------------------------------------- 3D: ¿se puede? */
  // (de paso, si el WebGL va por software: entonces no hay escena, salvo con ?calidad= o ?nivel=, que la cargan en el
  // nivel 1, sin posproceso)
  let webglSoftware = false;
  function hayWebGL2() {
    try {
      const c = doc.createElement('canvas');
      const gl = c.getContext('webgl2');
      if (!gl) return false;
      // el nombre de la GPU como lo lee el núcleo (leerRenderer): gl.RENDERER, que en Chrome y Safari ya es el real,
      // y la extensión solo si viene vacío o enmascarado (Firefox avisa en la consola si se pide sin más; ronda 4)
      let r = String(gl.getParameter(gl.RENDERER) || '');
      if (!r || /^webkit webgl$/i.test(r)) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) r = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || r);
      }
      webglSoftware = /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render/i.test(r);
      const ext = gl.getExtension('WEBGL_lose_context');
      if (ext) ext.loseContext();
      return true;
    } catch (e) { return false; }
  }
  /* Precarga en paralelo de todo el grafo de módulos de la escena: sin ella el navegador lo descubre por niveles
     (escena.js, después sus módulos, después three y el núcleo) y cada nivel es un viaje de ida y vuelta.
     Las direcciones de three, del núcleo y de postprocessing salen del propio mapa de importación. */
  const MODULOS = ['escena', 'contexto', 'base', 'ambiente', 'render', 'cielo', 'materiales', 'pbr', 'optica', 'cesped', 'paisaje', 'vivienda', 'tejado', 'salon', 'litoral', 'follaje',
    'vegetacion', 'jardin', 'atrezo', 'finca', 'vaso', 'obra', 'faenas', 'agua', 'chapuzon', 'olas', 'causticas', 'reflejo', 'luces',
    'camara', 'config', 'bucle', 'maquina', 'acopio', 'accesorios', 'rendimiento'];   // ronda 5: los tres últimos se descubrían por niveles
  const ADDONS = ['utils/BufferGeometryUtils.js', 'loaders/GLTFLoader.js', 'lines/LineSegmentsGeometry.js', 'lines/LineSegments2.js',
    'lines/LineMaterial.js', 'libs/meshopt_decoder.module.js', 'geometries/RoundedBoxGeometry.js'];
  function precargarModulos() {
    const urls = MODULOS.map((m) => new URL(m + '.js', URL_ESCENA).href);
    try {
      const mapa = JSON.parse(doc.querySelector('script[type="importmap"]').textContent).imports;
      urls.push(mapa.three, mapa.aqf3d);
      // ronda 4: three.module importa three.core (la build partida): sin precargarlo se descubría al llegar el primero
      if (/three\.module(\.min)?\.js$/.test(mapa.three || '')) urls.push(mapa.three.replace(/three\.module(\.min)?\.js$/, 'three.core$1.js'));
      // el posproceso (postprocessing, ~115 KB) solo en los niveles 2 y 3: ni con WebGL por software ni con
      // ?calidad=baja / ?nivel=1, que pintan directo (ronda 3: el nivel 1 se lo bajaba sin usarlo). Ronda 4: N8AO
      // (~105 KB, y su Pass.js de three) solo fuera del móvil, que no lleva AO.
      // Las mismas cuentas que detectarCalidad en el núcleo (con sinHuellas, como la pide render.js):
      // ?calidad=baja|media|alta|ultra, ?nivel=número y el móvil por puntero grueso y pantalla < 900 px. Los núcleos
      // y la memoria ya no cuentan (Brave los falsea): lo que el equipo aguanta lo mide la escena (rendimiento.js)
      const q = new URLSearchParams(location.search), pc = (q.get('calidad') || '').toLowerCase(), pn = Math.round(parseFloat(q.get('nivel')));
      const nivelUrl = Number.isFinite(pn) ? pn : ({ baja: 1, media: 2, alta: 3, ultra: 3 })[pc];
      const movil = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches) && Math.min(screen.width, screen.height) < 900;
      const nivel = nivelUrl !== undefined ? nivelUrl : webglSoftware ? 1 : movil ? 2 : 3;
      if (nivel >= 2) urls.push(mapa.postprocessing);
      if (nivel >= 2 && !movil) urls.push(mapa.n8ao, mapa['three/addons/'] + 'postprocessing/Pass.js');
      ADDONS.forEach((a) => urls.push(mapa['three/addons/'] + a));
    } catch (e) { /* sin mapa legible: solo los módulos propios */ }
    urls.filter(Boolean).forEach((u) => { const l = doc.createElement('link'); l.rel = 'modulepreload'; l.href = u; doc.head.appendChild(l); });
  }
  function preparar3D() {
    if (!$('[data-viaje]')) return;   // página sin escena 3D (obras.html): ni la escena ni su respaldo
    const A3 = window.AQF3D;
    const respaldo = (motivo) => {
      html.classList.add('sin-3d');
      if (A3 && A3.senalarListo) A3.senalarListo('p5', { respaldo: true, motivo: motivo });
    };
    if (html.classList.contains('sin-3d')) { respaldo('sin3d'); return; } // ?sin3d en la URL
    // Con doble clic (file://) el navegador no carga módulos locales: versión sin 3D, sin errores
    if (!window.AQF3D_RECURSOS) { respaldo('file'); return; }
    if (!hayWebGL2()) { respaldo('sin-webgl2'); return; }
    // ?nivel=0: sin 3D desde aquí, sin bajarse los módulos de la escena (antes se bajaban para nada)
    if (Math.round(parseFloat(new URLSearchParams(location.search).get('nivel'))) <= 0) { respaldo('nivel 0'); return; }
    // Ahorro de datos: la escena (unos 3-5 MB) ni se descarga (el núcleo la dejaría en nivel 0 tras bajarla)
    const forzado = /[?&](calidad|nivel)=/.test(location.search);
    if (!forzado && ((navigator.connection && navigator.connection.saveData) || (window.matchMedia && matchMedia('(prefers-reduced-data: reduce)').matches))) { respaldo('ahorro de datos'); return; }
    // WebGL por software (la aceleración gráfica del navegador apagada, una máquina virtual, un controlador vetado): la
    // escena iría a 2 fps y, hasta que la calibración lo viera (rendimiento.js), la página se quedaba congelada 10-15 s
    // compilando para nada (Brave sin aceleración, 14 dic). La foto fija desde el principio, sin bajarse la escena. El
    // nombre solo sirve para esto, que es seguro: si un navegador lo oculta, decide la calibración.
    if (!forzado && webglSoftware) { respaldo('webgl por software'); return; }
    // Sin primer fotograma a los 9 s (red lenta, sin conexión), la versión sin 3D, y ya para siempre: la escena
    // que llegue tarde no arranca (o se apaga en su primer fotograma) y la página no vuelve a cambiar. Si a los
    // 9 s la escena ya ha llegado y está compilando (GPU lenta), se le dan 7 s más.
    // (y se avisa una vez a las capturas: sin el aviso, esperar-3d.js y compañía esperaban hasta su propio límite)
    let avisadoSin3D = false;
    const pasarASin3D = () => {
      if (AQF.primerFotograma) return;
      AQF.respaldoPorTiempo = true; html.classList.add('sin-3d');
      if (!avisadoSin3D && A3 && A3.senalarListo) { avisadoSin3D = true; A3.senalarListo('p5', { respaldo: true, motivo: 'tiempo' }); }
    };
    // Ronda 5: el plazo solo corre mientras la escena puede pintar. Con la pestaña oculta (abierta en segundo plano
    // desde el índice, el móvil bloqueado) o con el viaje fuera de la pantalla (un salto a «Reformas» antes del
    // primer fotograma), el bucle está parado (vigilar() del núcleo) y escena.js espera sus requestAnimationFrame:
    // antes, a los 16 s la página pasaba a sin-3d y se quedaba así al volver. Ahora, si al vencer el plazo no puede
    // pintar, se espera a que pueda y se le dan 7 s desde ese momento. Sin red o sin WebGL sigue como antes.
    const viajeEl = doc.querySelector('[data-viaje]');
    let viajeEnVista = true, espera = 0, pendiente = null, terminado = false;
    const puedePintar = () => !doc.hidden && viajeEnVista;
    const plazo = (ms, fn) => { clearTimeout(espera); espera = setTimeout(() => { if (terminado) return; if (puedePintar()) fn(); else pendiente = fn; }, ms); };
    const reanudar = () => { if (!pendiente || terminado || !puedePintar()) return; const fn = pendiente; pendiente = null; plazo(7000, fn); };
    const segundoPlazo = () => { if (!AQF.primerFotograma) pasarASin3D(); };
    const primerPlazo = () => { if (AQF.primerFotograma) return; if (AQF.escena) plazo(7000, segundoPlazo); else pasarASin3D(); };
    const acabar = () => { terminado = true; pendiente = null; clearTimeout(espera); };
    if (viajeEl && 'IntersectionObserver' in window) {
      new IntersectionObserver((es) => { viajeEnVista = es[es.length - 1].isIntersecting; reanudar(); }, { rootMargin: '80px 0px' }).observe(viajeEl);
    }
    doc.addEventListener('visibilitychange', reanudar);
    plazo(9000, primerPlazo);
    doc.addEventListener('aqf:3d-listo', acabar, { once: true });
    // la escena pasó a su respaldo por su cuenta (nivel 0, sin renderer, sin escenario): ya avisó con su motivo; el
    // de los 9 s no debe volver a avisar con «tiempo» (ronda 3)
    doc.addEventListener('aqf:3d-respaldo', () => { acabar(); avisadoSin3D = true; }, { once: true });
    precargarModulos();
    if (/[?&]debug\b/.test(location.search)) {
      // ?debug: avisa si algún módulo de la escena se pidió sin estar en la precarga (se descubriría por niveles)
      doc.addEventListener('aqf:3d-listo', () => setTimeout(() => {
        const sin = performance.getEntriesByType('resource').map((e) => (e.name.match(/\/js\/escena\/([a-z0-9]+)\.js/) || [])[1])
          .filter((m) => m && !MODULOS.includes(m));
        if (sin.length) console.warn('[P5] módulos de la escena sin precargar:', sin.join(', '));
      }, 4000), { once: true });
    }
    // La escena (módulos ES: js/escena/) se carga después de la página: no retrasa el primer pintado
    import(URL_ESCENA)
      // aqf:escena-lista (contrato de la v1): el código de la escena ha llegado y arranca
      .then((m) => { doc.dispatchEvent(new Event('aqf:escena-lista')); return m.iniciar(); })
      .catch((err) => {
        acabar();
        if (window.console) console.warn('[P5] escena 3D:', err);
        AQF.escena = false; avisadoSin3D = true; pasarASin3D(); respaldo('error');
      });
  }

  /* ---------------------------------------------- portada: el título flota */
  function titulo() {
    const h1 = $('[data-titulo]');
    if (!h1) return;
    const texto = h1.textContent.trim();
    let i = 0;
    const palabras = texto.split(' ').map((p) => '<span class="palabra">' +
      Array.from(p).map((l) => '<span class="letra" style="--i:' + (i++) + '">' + escapar(l) + '</span>').join('') + '</span>').join(' ');
    h1.innerHTML = '<span class="vh">' + escapar(texto) + '</span><span aria-hidden="true">' + palabras + '</span>';
    doc.addEventListener('aqf:chapuzon', () => {
      if (sinMovimiento() || window.scrollY > window.innerHeight) return;
      h1.classList.remove('chapuzon');
      void h1.offsetWidth;
      h1.classList.add('chapuzon');
    });
  }

  /* -------------------------------------------- configurador de piscina */
  const NOMBRES = {
    tipo: { clasica: 'clásica', desbordante: 'desbordante', cascada: 'con cascada', playa: 'con playa' },
    gresite: { blanco: 'blanco', azul: 'azul', turquesa: 'turquesa', arena: 'arena', grafito: 'gris grafito' },
    coronacion: { 'piedra-clara': 'piedra clara', 'piedra-arena': 'piedra arena', madera: 'madera técnica' },
    extras: { led: 'luces LED', escalera: 'escalera de obra', cascada: 'cascada', bombaCalor: 'bomba de calor', playa: 'playa' }
  };
  const ILUSTRACION = {
    agua: { blanco: '#8FE0E6', azul: '#3C98D2', turquesa: '#3CC8D4', arena: '#7DD5C4', grafito: '#2C6E7D' },
    corona: { 'piedra-clara': '#EFE8DA', 'piedra-arena': '#D9C29C', madera: '#A57A58' },
    suelo: { 'piedra-clara': '#F2EEE4', 'piedra-arena': '#E3D3B5', madera: '#B08664' }
  };

  function configurador() {
    const panel = $('[data-config]');
    if (!panel) return;
    const cfg = AQF.config = { tipo: 'clasica', largo: 8, ancho: 4, prof: 1.6, gresite: 'turquesa', coronacion: 'piedra-clara', extras: {} };
    const radio = (name) => { const r = panel.querySelector('input[name="' + name + '"]:checked'); return r ? r.value : null; };
    const marcar = (name, value) => { const r = panel.querySelector('input[name="' + name + '"][value="' + value + '"]'); if (r) r.checked = true; };
    const casillaExtra = (v) => panel.querySelector('input[name="extra"][value="' + v + '"]');
    const rangos = $$('input[type="range"]', panel);
    const anuncio = $('[data-cfg-anuncio]', panel);
    const chipNoche = $('[data-dianoche]');
    let deDia = false, ledAntes = false, tAnuncio = 0;

    /* Pestañas: flechas, Inicio y Fin */
    const pestanas = $$('[role="tab"]', $('[data-pestanas]', panel));
    function activarPestana(t, foco) {
      pestanas.forEach((x) => {
        const sel = x === t;
        x.setAttribute('aria-selected', String(sel));
        x.tabIndex = sel ? 0 : -1;
        doc.getElementById(x.getAttribute('aria-controls')).hidden = !sel;
      });
      if (foco) t.focus();
    }
    pestanas.forEach((t, i) => {
      t.addEventListener('click', () => activarPestana(t));
      t.addEventListener('keydown', (e) => {
        let j = null;
        if (e.key === 'ArrowRight') j = (i + 1) % pestanas.length;
        else if (e.key === 'ArrowLeft') j = (i - 1 + pestanas.length) % pestanas.length;
        else if (e.key === 'Home') j = 0;
        else if (e.key === 'End') j = pestanas.length - 1;
        if (j !== null) { e.preventDefault(); activarPestana(pestanas[j], true); }
      });
    });

    function leer() {
      cfg.tipo = radio('tipo') || 'clasica';
      cfg.largo = parseFloat($('#cfg-largo').value) || 8;
      cfg.ancho = parseFloat($('#cfg-ancho').value) || 4;
      cfg.prof = parseFloat($('#cfg-prof').value) || 1.6;
      cfg.gresite = radio('gresite') || 'turquesa';
      cfg.coronacion = radio('coronacion') || 'piedra-clara';
      const ex = {};
      $$('input[name="extra"]', panel).forEach((c) => { ex[c.value] = c.checked; });
      cfg.extras = ex;
    }
    function pintarRango(r) {
      const v = parseFloat(r.value), min = parseFloat(r.min), max = parseFloat(r.max);
      r.style.setProperty('--p', ((v - min) / (max - min) * 100).toFixed(2) + '%');
      r.setAttribute('aria-valuetext', coma(v) + ' metros');
      const out = panel.querySelector('[data-salida="' + r.name + '"]');
      if (out) out.textContent = coma(v) + NB + 'm';
    }
    function textoMensaje(a, b) {
      const ex = extrasPiscina(cfg).filter((k) => k !== 'playa' && !(k === 'cascada' && cfg.tipo === 'cascada'));
      return [
        'Hola Diego, he diseñado mi piscina en la web de Aquareforma:',
        '- Tipo: piscina ' + NOMBRES.tipo[cfg.tipo] + ', de hormigón proyectado',
        '- Medidas: ' + coma(cfg.largo) + ' × ' + coma(cfg.ancho) + ' m, con ' + coma(cfg.prof) + ' m de profundidad máxima',
        '- Lámina de agua: ' + coma(cfg.largo * cfg.ancho) + ' m² (unos ' + Math.round(volumen(cfg)) + ' m³ de agua)',
        '- Gresite: ' + NOMBRES.gresite[cfg.gresite],
        '- Coronación: ' + NOMBRES.coronacion[cfg.coronacion],
        '- Extras: ' + (ex.length ? ex.map((k) => NOMBRES.extras[k]).join(', ') : 'ninguno'),
        '- Precio orientativo de la web: desde ' + euros(a) + ' (IVA no incluido)',
        '',
        '¿Cuándo podrías venir a ver el terreno? Estoy en: '
      ].join('\n');
    }
    function pintarIlustracion() {
      const svg = $('[data-ilustracion]');
      if (!svg) return;
      const k = Math.min(250 / 12, 132 / 6), w = cfg.largo * k, h = cfg.ancho * k, cx = 200, cy = 122;
      const x = cx - w / 2, y = cy - h / 2;
      const pon = (el, a) => { if (el) Object.keys(a).forEach((n) => el.setAttribute(n, typeof a[n] === 'number' ? a[n].toFixed(1) : a[n])); };
      const noche = !!cfg.extras.led;
      pon(svg.querySelector('rect'), { fill: noche ? '#14364C' : '#A9C98A' });
      pon($('[data-il-pav]', svg), { x: x - 30, y: y - 26, width: w + 60, height: h + 52, fill: ILUSTRACION.suelo[cfg.coronacion] });
      const desb = cfg.tipo === 'desbordante';
      pon($('[data-il-cor]', svg), { x: x - 8, y: y - 8, width: w + 16, height: h + (desb ? 8 : 16), fill: ILUSTRACION.corona[cfg.coronacion] });
      pon($('[data-il-agua]', svg), { x: x, y: y, width: w, height: h, fill: noche ? '#5FE3EE' : ILUSTRACION.agua[cfg.gresite] });
      let d = 'M' + (x + 14).toFixed(1) + ' ' + (cy - 4).toFixed(1);
      for (let i = 0; (i + 1) * 24 < w - 24; i++) d += ' q6 -6 12 0 q6 6 12 0';
      pon($('[data-il-ondas]', svg), { d: d });
      pon($('[data-il-flot]', svg), { cx: cx + w * 0.22, cy: cy + h * 0.18 });
      const med = $('[data-il-medidas]', svg);
      if (med) { med.textContent = coma(cfg.largo) + NB + '×' + NB + coma(cfg.ancho) + NB + 'm'; med.setAttribute('fill', noche ? '#FFFFFF' : '#05304A'); }
    }
    function anunciar(extraTxt) {
      clearTimeout(tAnuncio);
      tAnuncio = setTimeout(() => {
        const [a, b] = precioPiscina(cfg);
        anuncio.textContent = (extraTxt ? extraTxt + ' ' : '') + 'Piscina ' + NOMBRES.tipo[cfg.tipo] + ' de ' + coma(cfg.largo) + ' por ' + coma(cfg.ancho) +
          ' metros: desde ' + miles(a) + ' euros, orientativo.';
      }, 800);
    }
    // «Ver de día» solo cuando la escena de verdad puede estar de noche: con LED, con 3D y fuera de la obra (en la
    // obra la escena va de día con su time-lapse). Se repinta cuando cambian esas clases.
    function pintarChipNoche() {
      if (!chipNoche) return;
      chipNoche.hidden = !(cfg.extras.led && html.classList.contains('con-3d') && !html.classList.contains('en-obra'));
    }
    if (chipNoche && window.MutationObserver) new MutationObserver(pintarChipNoche).observe(html, { attributes: true, attributeFilter: ['class'] });
    /* El precio corre hasta la cifra nueva (0,4 s) para que se vea qué ha cambiado al tocar algo.
       Al cargar y con movimiento reducido, directo. El anuncio para lectores de pantalla va aparte. */
    const cifraPrecio = $('[data-cfg-rango]', panel);
    let precioVisto = null, precioRaf = 0, precioFin = 0;
    function fijarPrecio(a, b) {
      cancelAnimationFrame(precioRaf); clearTimeout(precioFin);
      precioVisto = [a, b];
      cifraPrecio.textContent = 'Desde ' + euros(a);
    }
    function mostrarPrecio(a, b, animar) {
      const desde = precioVisto;
      if (!animar || !desde || sinMovimiento() || desde[0] === a) { fijarPrecio(a, b); return; }
      cancelAnimationFrame(precioRaf); clearTimeout(precioFin);
      const t0 = performance.now(), dur = 420;
      const paso = (ahora) => {
        const t = Math.min(1, Math.max(0, (ahora - t0) / dur)), k = 1 - Math.pow(1 - t, 3);
        if (t >= 1) { fijarPrecio(a, b); return; }
        precioVisto = [centenas(desde[0] + (a - desde[0]) * k), centenas(desde[1] + (b - desde[1]) * k)];
        cifraPrecio.textContent = 'Desde ' + euros(precioVisto[0]);
        precioRaf = requestAnimationFrame(paso);
      };
      precioRaf = requestAnimationFrame(paso);
      // aunque el navegador vaya a pocos fotogramas (o la pestaña esté oculta), la cifra exacta llega a su hora
      precioFin = setTimeout(() => fijarPrecio(a, b), dur + 40);
    }
    function actualizar(porUsuario) {
      leer();
      rangos.forEach(pintarRango);
      const [a, b] = precioPiscina(cfg);
      mostrarPrecio(a, b, porUsuario);
      $('[data-cfg-m2]', panel).textContent = coma(cfg.largo * cfg.ancho) + NB + 'm²';
      $('[data-cfg-m3]', panel).textContent = Math.round(volumen(cfg)) + NB + 'm³';
      const texto = textoMensaje(a, b);
      $$('[data-cfg-wa]').forEach((el) => { el.href = enlaceWA(texto); });
      $$('[data-cfg-email]').forEach((el) => {
        el.href = enlaceEmail('Presupuesto de piscina ' + NOMBRES.tipo[cfg.tipo] + ' de ' + coma(cfg.largo) + ' × ' + coma(cfg.ancho) + ' m', texto);
      });
      const selG = $('[data-sel="gresite"]', panel), selC = $('[data-sel="coronacion"]', panel);
      if (selG) selG.textContent = ': ' + NOMBRES.gresite[cfg.gresite];
      if (selC) selC.textContent = ': ' + NOMBRES.coronacion[cfg.coronacion];
      pintarIlustracion();
      // La luz LED enciende la noche; «Ver de día» la apaga solo en pantalla
      const led = !!cfg.extras.led;
      if (led && !ledAntes && deDia) { deDia = false; if (chipNoche) chipNoche.setAttribute('aria-pressed', 'false'); doc.dispatchEvent(new CustomEvent('aqf:dianoche', { detail: { dia: false } })); }
      const encendida = led && !ledAntes;
      ledAntes = led;
      pintarChipNoche();
      doc.dispatchEvent(new CustomEvent('aqf:piscina', { detail: { tipo: cfg.tipo, largo: cfg.largo, ancho: cfg.ancho, prof: cfg.prof, gresite: cfg.gresite, coronacion: cfg.coronacion, extras: Object.assign({}, cfg.extras) } }));
      if (porUsuario) anunciar(encendida ? (html.classList.contains('en-obra') ? 'Luces LED encendidas.' : 'Luces LED encendidas: así se ve de noche.') : '');
    }

    panel.addEventListener('input', (e) => { if (e.target.type === 'range') actualizar(true); });
    panel.addEventListener('change', (e) => {
      const t = e.target;
      if (t.name === 'tipo') {
        const cas = casillaExtra('cascada');
        if (t.value === 'cascada') cas.checked = true;
        else if (cfg.tipo === 'cascada') cas.checked = false;
      }
      if (t.name === 'extra' && t.value === 'cascada') {
        const tipo = radio('tipo');
        if (t.checked && tipo === 'clasica') marcar('tipo', 'cascada');
        if (!t.checked && tipo === 'cascada') marcar('tipo', 'clasica');
      }
      if (t.type !== 'range') actualizar(true);
    });

    /* Vistas y día/noche */
    const vistas = $$('[data-vista]');
    function elegirVista(nombre) {
      vistas.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.vista === nombre)));
      // En vertical «Desde el mar» queda al final de la tira. Al abrir la
      // vista de la casa por enlace también debe leerse el botón seleccionado.
      const activa = vistas.find((x) => x.dataset.vista === nombre);
      const tira = activa?.closest('.config-vistas');
      if (tira && tira.scrollWidth > tira.clientWidth) {
        const boton = activa.getBoundingClientRect(), marco = tira.getBoundingClientRect();
        tira.scrollLeft += Math.min(0, boton.left - marco.left - 14) + Math.max(0, boton.right - marco.right + 14);
      }
      doc.dispatchEvent(new CustomEvent('aqf:vista', { detail: nombre }));
    }
    vistas.forEach((b) => b.addEventListener('click', () => elegirVista(b.dataset.vista)));
    // Al elegir «Desbordante», la cámara va al mar para enseñar cómo rebosa el agua
    panel.addEventListener('change', (e) => {
      if (e.target.name === 'tipo' && e.target.value === 'desbordante' && html.classList.contains('con-3d')) elegirVista('mar');
    });
    if (chipNoche) chipNoche.addEventListener('click', () => {
      deDia = !deDia;
      chipNoche.setAttribute('aria-pressed', String(deDia));
      doc.dispatchEvent(new CustomEvent('aqf:dianoche', { detail: { dia: deDia } }));
    });
    doc.addEventListener('aqf:3d-listo', pintarChipNoche);

    // Parámetros para capturas: ?tipo=desbordante&largo=10&ancho=4&prof=1.8&gresite=azul&coronacion=madera
    // &extras=led,escalera (?noche enciende también el LED)
    const q = new URLSearchParams(location.search);
    if (q.has('tipo')) marcar('tipo', q.get('tipo'));
    ['largo', 'ancho', 'prof'].forEach((k) => { const v = parseFloat(q.get(k)), r = $('#cfg-' + k); if (r && Number.isFinite(v)) r.value = String(v); });
    if (q.has('gresite')) marcar('gresite', q.get('gresite'));
    if (q.has('coronacion')) marcar('coronacion', q.get('coronacion'));
    (q.get('extras') || '').split(',').concat(q.has('noche') ? ['led'] : []).forEach((v) => { const c = v && casillaExtra(v); if (c) c.checked = true; });
    // El tipo «con cascada» y la casilla de cascada van siempre juntos (también si el navegador recuerda el formulario)
    if (radio('tipo') === 'cascada') casillaExtra('cascada').checked = true;
    actualizar(false);
    ledAntes = !!cfg.extras.led;

    /* Precio de cada extra junto a su casilla */
    const preciosExtras = () => $$('[data-precio-extra]', panel).forEach((el) => {
      const r = PRECIOS.piscina.extras[el.dataset.precioExtra];
      if (r) el.textContent = 'desde ' + euros(r[0]);
    });
    preciosExtras();
    // Si llegan los precios que pone Diego en su panel, el precio y los extras se rehacen con ellos
    doc.addEventListener('aqf:precios', () => { preciosExtras(); actualizar(false); });
  }

  /* -------------------------------------------- precios en las secciones */
  /* Cada línea es [qué, cuánto]: el qué con la letra de lectura y la cifra con la de títulos,
     que tiene el cero sin barra y se lee como una etiqueta de precio */
  function lineaPrecio(clave) {
    const p = PRECIOS[clave];
    if (!p) return null;
    if (clave === 'piscina') {
      const r = precioPiscina({ tipo: 'clasica', largo: 8, ancho: 4, prof: 1.6, extras: {} });
      return ['Piscina de 8' + NB + '×' + NB + '4' + NB + 'm', 'desde ' + euros(r[0])];
    }
    if (clave === 'bano') { const r = precioTrabajo('bano', 5, 'media'); return ['Baño completo de 5' + NB + 'm², calidades medias', 'desde ' + euros(r.min)]; }
    if (clave === 'cocina') { const r = precioTrabajo('cocina', 8, 'media'); return ['Cocina de 8' + NB + 'm², calidades medias', 'desde ' + euros(r.min)]; }
    if (p.desde) return [p.nombre, 'desde ' + euros(p.desde)];
    if (p.fijo) return [p.nombre, 'desde ' + euros(p.fijo[0])];
    if (p.porM2) return [p.nombre, 'desde ' + euros(p.porM2[0]) + '/m²'];
    return null;
  }
  function precios() {
    $$('[data-precios-lista]').forEach((el) => {
      // Los «: » ocultos hacen que un lector de pantalla (y el copiar y pegar) lea «Falso techo de pladur: 30–50 €/m²»
      el.innerHTML = el.dataset.preciosLista.split(',').map((k) => lineaPrecio(k.trim())).filter(Boolean)
        .map((l) => '<span class="precio-linea"><span>' + escapar(l[0]) + '</span><span class="vh">: </span><b>' + escapar(l[1]) + '</b></span>')
        .join('');
    });
    $$('[data-precio]').forEach((el) => {
      const k = el.dataset.precio, p = PRECIOS[k];
      if (!p) return;
      if (k === 'puestaPunto') el.textContent = 'desde ' + euros(p.desde) + ' la visita';
      else if (p.desde) el.textContent = 'desde ' + euros(p.desde);
      else if (p.porM2) el.textContent = 'desde ' + euros(p.porM2[0]) + '/m²';
    });
    $$('[data-precio-prof]').forEach((el) => { el.textContent = '+' + coma(PRECIOS.piscina.profundidadMas16 * 100) + NB + '%'; });
  }

  /* ------------------------------------------- precios que cambia Diego */
  /* En la web publicada, Diego cambia los precios desde su panel (Ajustes → Precios de la web). La página dice de
     dónde leerlos con <meta name="aqf-precios" content="URL">, que pone sitio/construir.mjs; las propuestas no la
     llevan y se quedan con los de arriba. Solo se toman cifras, y solo las que se pueden cambiar: los nombres y los
     plazos son siempre los de aquí. Si algo no cuadra, o no llegan, siguen los de arriba. Son las mismas cifras y
     los mismos límites que en panel/web/js/precios-web.js. */
  const EDITABLES = ['calidad.basica', 'calidad.alta', 'bano.base', 'bano.porM2', 'ducha.fijo', 'cocina.base', 'cocina.porM2',
    'integral.porM2', 'pintura.porM2', 'pladur.porM2', 'techo.porM2', 'porcelanico.porM2', 'tarima.porM2', 'impermeab.porM2',
    'cesped.porM2', 'clima.fijo', 'gresite.porM2', 'fugas.desde', 'puestaPunto.desde', 'piscina.porM2Lamina',
    'piscina.factorTipo.desbordante', 'piscina.profundidadMas16', 'piscina.extras.cascada', 'piscina.extras.playa',
    'piscina.extras.led', 'piscina.extras.escalera', 'piscina.extras.bombaCalor'];
  const leerRuta = (o, ruta) => ruta.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
  const cifraBuena = (v, min, max) => typeof v === 'number' && isFinite(v) && v >= min && v <= max;
  function tomarPrecios(nuevos) {
    const cambios = [];
    for (let i = 0; i < EDITABLES.length; i++) {
      const ruta = EDITABLES[i], v = leerRuta(nuevos, ruta), antes = leerRuta(PRECIOS, ruta);
      if (v === undefined) continue;                     // una cifra que aún no ha puesto: se queda la de aquí
      const bien = Array.isArray(antes)
        ? Array.isArray(v) && v.length === 2 && cifraBuena(v[0], 0, 1e6) && cifraBuena(v[1], v[0], 1e6)
        : /^(calidad|piscina\.factorTipo)\./.test(ruta) ? cifraBuena(v, 0.2, 5)
          : /profundidadMas16$/.test(ruta) ? cifraBuena(v, 0, 1) : cifraBuena(v, 0, 1e6);
      if (!bien) return false;                           // algo raro: mejor los de siempre que medio cambiados
      cambios.push([ruta, Array.isArray(v) ? [v[0], v[1]] : v]);
    }
    cambios.forEach((c) => {
      const ks = c[0].split('.'), ultima = ks.pop();
      ks.reduce((x, k) => x[k], PRECIOS)[ultima] = c[1];
    });
    return cambios.length > 0;
  }
  function preciosDeDiego() {
    const meta = $('meta[name="aqf-precios"]');
    if (!meta || !meta.content || !window.fetch) return;
    const ctrl = window.AbortController ? new AbortController() : null;
    const t = setTimeout(() => { if (ctrl) ctrl.abort(); }, 6000);
    fetch(meta.content, { credentials: 'omit', signal: ctrl ? ctrl.signal : undefined })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j && j.precios && tomarPrecios(j.precios)) doc.dispatchEvent(new CustomEvent('aqf:precios')); })
      .catch(() => {})
      .then(() => clearTimeout(t));
  }

  /* ------------------------------------------- asistente «¿Qué reformamos?» */
  const TIPOS = [
    { id: 'bano', txt: 'Baño', sub: [{ id: 'bano', txt: 'Reforma completa' }, { id: 'ducha', txt: 'Cambiar la bañera por plato de ducha' }], q: '¿Reforma completa del baño, o solo cambiar la bañera por un plato de ducha?' },
    { id: 'cocina', txt: 'Cocina' },
    { id: 'integral', txt: 'Toda la vivienda' },
    { id: 'pintura', txt: 'Pintura' },
    { id: 'suelos', txt: 'Suelos', sub: [{ id: 'porcelanico', txt: 'Porcelánico' }, { id: 'tarima', txt: 'Tarima o parquet' }], q: '¿Qué suelo te gustaría?' },
    { id: 'pladurT', txt: 'Pladur y techos', sub: [{ id: 'pladur', txt: 'Tabique o trasdosado' }, { id: 'techo', txt: 'Falso techo' }], q: '¿Qué hacemos con pladur?' },
    { id: 'exterior', txt: 'Terraza o exterior', sub: [{ id: 'impermeab', txt: 'Impermeabilizar terraza o cubierta' }, { id: 'cesped', txt: 'Césped artificial' }], q: '¿Qué hacemos fuera?' },
    { id: 'clima', txt: 'Aire acondicionado' },
    { id: 'piscinaT', txt: 'Mi piscina', sub: [{ id: 'gresite', txt: 'Renovar el gresite' }, { id: 'fugas', txt: 'Buscar y reparar una fuga' }, { id: 'puestaPunto', txt: 'Ponerla a punto' }, { id: 'nueva', txt: 'Hacer una piscina nueva' }], q: '¿Qué necesita tu piscina?' },
    { id: 'otra', txt: 'Otra cosa' }
  ];
  const MEDIDAS = {
    bano: { u: 'm²', min: 2, max: 15, paso: 0.5, def: 5, q: '¿Cuántos m² tiene el baño, más o menos?', ayuda: 'Un baño normal suele tener entre 4 y 6 m².' },
    cocina: { u: 'm²', min: 4, max: 30, paso: 1, def: 8, q: '¿Cuántos m² tiene la cocina?', ayuda: 'Si no lo sabes, deja 8 m²: lo medimos en la visita.' },
    integral: { u: 'm²', min: 30, max: 300, paso: 5, def: 80, q: '¿Cuántos m² tiene la vivienda?', ayuda: 'Valen los de la escritura o el catastro.' },
    pintura: { u: 'm²', min: 10, max: 800, paso: 10, def: 200, q: '¿Cuántos m² de pared y techo hay que pintar?', ayuda: 'Para orientarte: un piso de 80 m² tiene unos 250 m² de pared y techo.' },
    porcelanico: { u: 'm²', min: 5, max: 300, paso: 5, def: 60, q: '¿Cuántos m² de suelo?' },
    tarima: { u: 'm²', min: 5, max: 300, paso: 5, def: 60, q: '¿Cuántos m² de suelo?' },
    pladur: { u: 'm²', min: 2, max: 200, paso: 1, def: 20, q: '¿Cuántos m² de tabique o trasdosado?', ayuda: 'Largo por alto de la pared: 4 × 2,5 m son 10 m².' },
    techo: { u: 'm²', min: 2, max: 200, paso: 1, def: 20, q: '¿Cuántos m² de techo?' },
    impermeab: { u: 'm²', min: 5, max: 400, paso: 5, def: 40, q: '¿Cuántos m² tiene la terraza o la cubierta?' },
    cesped: { u: 'm²', min: 5, max: 500, paso: 5, def: 50, q: '¿Cuántos m² de césped?' },
    clima: { u: 'aparatos', min: 1, max: 6, paso: 1, def: 1, q: '¿Cuántos aparatos de aire (split) quieres?' },
    gresite: { u: 'm²', min: 10, max: 150, paso: 5, def: 60, q: '¿Cuántos m² de vaso hay que revestir?', ayuda: 'Fondo y paredes. Una piscina de 8 × 4 m tiene unos 60 m².' }
  };
  const CON_CALIDAD = ['bano', 'ducha', 'cocina', 'integral', 'porcelanico', 'tarima'];
  const CALIDADES = [{ id: 'basica', txt: 'Básicas', desc: 'Buenas y sencillas' }, { id: 'media', txt: 'Medias', desc: 'Lo más habitual' }, { id: 'alta', txt: 'Altas', desc: 'Gama alta, grandes formatos' }];
  const CUANDO = ['Lo antes posible', 'En 1 a 3 meses', 'Más adelante', 'Solo estoy mirando precios'];

  function asistente() {
    const raiz = $('[data-asistente]');
    if (!raiz) return;
    const log = $('[data-chat-log]', raiz), opc = $('[data-chat-opciones]', raiz);
    let est = {}, historial = [], turno = null, ocupado = false, nombre = '';

    const tipoDe = (id) => TIPOS.find((t) => t.id === id);
    const nombreTrabajo = () => {
      if (est.trabajo === 'otra') return 'Otra cosa';
      if (est.trabajo === 'nueva') return 'Piscina nueva';
      return (PRECIOS[est.trabajo] && PRECIOS[est.trabajo].nombre) || '';
    };
    function burbuja(texto, quien, animar) {
      const p = doc.createElement('p');
      p.className = 'burbuja burbuja-' + quien + (animar && !sinMovimiento() ? ' burbuja-entra' : '');
      p.innerHTML = '<span class="vh">' + (quien === 'diego' ? 'Diego: ' : 'Tú: ') + '</span>' + escapar(texto);
      return p;
    }
    function siguiente() {
      if (!est.tipo) return 'tipo';
      const t = tipoDe(est.tipo);
      if (t.sub && !est.trabajo) return 'sub';
      if (est.trabajo === 'nueva') return 'nueva';
      if (MEDIDAS[est.trabajo] && est.cantidad == null) return 'medida';
      if (CON_CALIDAD.indexOf(est.trabajo) >= 0 && !est.calidad) return 'calidad';
      if (!est.zona) return 'zona';
      if (!est.cuando) return 'cuando';
      return 'resumen';
    }
    function preguntas(paso) {
      switch (paso) {
        case 'tipo': return ['¿Qué quieres reformar?'];
        case 'sub': return [tipoDe(est.tipo).q];
        case 'nueva': return ['Para una piscina nueva tengo algo mejor: el configurador. La diseñas a tu gusto y ves su precio orientativo al momento.'];
        case 'medida': return [MEDIDAS[est.trabajo].q];
        case 'calidad': return ['¿Qué calidades tienes en mente? Es lo que más mueve el precio.'];
        case 'zona': return ['¿En qué zona está la obra?'];
        case 'cuando': return ['¿Para cuándo lo quieres?'];
        default: return ['Hecho. Esto es lo que me has contado, con su precio orientativo:'];
      }
    }
    function nuevoTurno(paso, animar) {
      turno = doc.createElement('div');
      turno.className = 'chat-turno';
      turno.dataset.paso = paso;
      preguntas(paso).forEach((q) => turno.appendChild(burbuja(q, 'diego', animar)));
      if (paso === 'resumen') turno.appendChild(tarjetaResumen(animar));
      log.appendChild(turno);
    }

    /* Precio y textos del resumen */
    function calculo() {
      const tr = est.trabajo;
      if (!PRECIOS[tr]) return null;
      return precioTrabajo(tr, est.cantidad, CON_CALIDAD.indexOf(tr) >= 0 ? est.calidad : 'media');
    }
    function textoPrecio(r) {
      if (!r) return 'Lo vemos en persona';
      if (r.desde) return 'Desde ' + euros(r.desde) + (est.trabajo === 'puestaPunto' ? ' la visita' : '');
      return 'Desde ' + euros(r.min);
    }
    function textoMedida() {
      const m = MEDIDAS[est.trabajo];
      if (!m || est.cantidad == null) return '';
      const v = m.u === 'aparatos' ? est.cantidad + NB + (est.cantidad === 1 ? 'aparato' : 'aparatos') : coma(est.cantidad) + NB + 'm²';
      return est.sabe ? v : v + ' (aproximado: lo medimos en la visita)';
    }
    function textoPlazo() {
      if (est.trabajo === 'bano') return 'De ' + PRECIOS.bano.plazo.replace('–', ' a ');
      return 'Según tamaño y complejidad, con calendario de fechas';
    }
    function filasResumen() {
      const f = [['Trabajo', nombreTrabajo()]];
      if (textoMedida()) f.push(['Medida', textoMedida()]);
      if (est.calidad && CON_CALIDAD.indexOf(est.trabajo) >= 0) f.push(['Calidades', CALIDADES.find((c) => c.id === est.calidad).txt]);
      f.push(['Zona', est.zona], ['Para cuándo', est.cuando], ['Plazo', textoPlazo()]);
      return f;
    }
    function tarjetaResumen(animar) {
      const r = calculo();
      const div = doc.createElement('div');
      div.className = 'resumen' + (animar && !sinMovimiento() ? ' burbuja-entra' : '');
      div.innerHTML = '<h3>Tu reforma, en resumen</h3>' +
        '<dl>' + filasResumen().map((x) => '<dt>' + escapar(x[0]) + '</dt><dd>' + escapar(x[1]) + '</dd>').join('') + '</dl>' +
        '<p class="resumen-rango">' + escapar(textoPrecio(r)) + '</p>' +
        '<p class="nota-precio">' + (r ? NOTA_PRECIO : 'Esto mejor verlo: te damos el precio por escrito tras la visita.') + '</p>' +
        '<p class="resumen-y">Y ahora:</p><ol><li>Me lo mandas por WhatsApp o por email.</li><li>Voy a ver la obra y medimos.</li>' +
        '<li>Te doy el presupuesto detallado y por escrito en 24–48&nbsp;h. Gratis si hacemos la obra.</li></ol>';
      return div;
    }
    function mensajeResumen() {
      const r = calculo();
      const lineas = [(nombre ? 'Hola Diego, soy ' + nombre + '.' : 'Hola Diego.') + ' Te escribo desde el asistente de reformas de la web:'];
      filasResumen().forEach((x) => { if (x[0] !== 'Plazo') lineas.push('- ' + x[0] + ': ' + x[1]); });
      lineas.push('- Precio orientativo: ' + textoPrecio(r) + (r && !r.desde ? ' (IVA no incluido)' : ''));
      lineas.push('', '¿Cuándo podrías venir a verlo?');
      return lineas.join('\n');
    }

    /* Botones de cada paso */
    function boton(texto, clase, accion, desc) {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = clase || 'opcion';
      b.innerHTML = escapar(texto) + (desc ? '<span class="opcion-desc">' + escapar(desc) + '</span>' : '');
      if (desc) b.classList.add('con-desc');
      b.addEventListener('click', accion);
      return b;
    }
    function grupo(clase) { const d = doc.createElement('div'); d.className = 'opciones' + (clase ? ' ' + clase : ''); return d; }
    function pintarOpciones(paso, enfocar) {
      opc.innerHTML = '';
      let primero = null;
      const elegir = (claves, etiqueta) => () => responder(paso, claves, etiqueta);
      if (paso === 'tipo' || paso === 'sub' || paso === 'calidad' || paso === 'zona' || paso === 'cuando') {
        const g = grupo(paso === 'zona' ? 'opciones-zonas' : '');
        let lista = [];
        if (paso === 'tipo') lista = TIPOS.map((t) => [t.txt, t.sub ? { tipo: t.id } : { tipo: t.id, trabajo: t.id }]);
        if (paso === 'sub') lista = tipoDe(est.tipo).sub.map((s) => [s.txt, { trabajo: s.id }]);
        if (paso === 'calidad') lista = CALIDADES.map((c) => [c.txt, { calidad: c.id }, c.desc]);
        if (paso === 'zona') lista = ZONAS.concat(['Otro pueblo de la provincia', 'Una provincia cercana']).map((z) => [z, { zona: z }]);
        if (paso === 'cuando') lista = CUANDO.map((c) => [c, { cuando: c }]);
        lista.forEach((x) => {
          const etiqueta = paso === 'calidad' ? 'Calidades ' + x[0].toLowerCase() : x[0];
          g.appendChild(boton(x[0], 'opcion', elegir(x[1], etiqueta), x[2]));
        });
        if (paso === 'zona') g.setAttribute('aria-label', 'Zonas');
        opc.appendChild(g);
        primero = g.querySelector('button');
      } else if (paso === 'medida') {
        primero = pintarMedidor();
      } else if (paso === 'nueva') {
        const g = grupo();
        const a = doc.createElement('a');
        a.className = 'btn btn-sol';
        a.href = '#disena';
        a.textContent = 'Diseñar mi piscina';
        g.appendChild(a);
        opc.appendChild(g);
        primero = a;
      } else if (paso === 'resumen') {
        primero = pintarEnvio();
      }
      // Volver atrás (desde el segundo paso) y empezar de nuevo
      if (historial.length) {
        const g = grupo('opciones-nav');
        const v = boton('', 'volver', atras);
        v.innerHTML = ICONO('i-volver') + 'Volver atrás';
        g.appendChild(v);
        if (paso === 'resumen' || paso === 'nueva') g.appendChild(boton('Empezar de nuevo', 'volver', reiniciar));
        opc.appendChild(g);
      }
      if (enfocar && primero) {
        primero.focus({ preventScroll: true });
        asegurarVisible();
      }
    }
    function asegurarVisible() {
      const r = opc.getBoundingClientRect(), vh = window.innerHeight;
      const abajo = window.innerWidth < 900 ? 84 : 16;
      if (r.bottom > vh - abajo || r.top < 80) {
        const y = window.scrollY + r.top - Math.max(90, vh - abajo - r.height - 24);
        window.scrollTo({ top: Math.max(0, y), behavior: comoDesplazar() });
      }
    }
    function pintarMedidor() {
      const m = MEDIDAS[est.trabajo];
      let v = m.def;
      const unidad = (x) => (m.u === 'aparatos' ? x + NB + (x === 1 ? 'aparato' : 'aparatos') : coma(x) + NB + 'm²');
      const caja = doc.createElement('div');
      caja.className = 'medidor';
      caja.innerHTML =
        '<div class="medidor-fila">' +
          '<button type="button" class="btn-redondo" data-menos aria-label="Menos">' + ICONO('i-menos') + '</button>' +
          '<output class="medidor-valor" aria-live="polite"></output>' +
          '<button type="button" class="btn-redondo" data-mas aria-label="Más">' + ICONO('i-mas') + '</button>' +
        '</div>' +
        '<input type="range" min="' + m.min + '" max="' + m.max + '" step="' + m.paso + '" value="' + v + '" aria-label="' + (m.u === 'aparatos' ? 'Número de aparatos' : 'Metros cuadrados') + '">' +
        (m.ayuda ? '<p class="medidor-ayuda">' + escapar(m.ayuda) + '</p>' : '') +
        '<div class="fila-botones"><button type="button" class="btn btn-oscuro" data-seguir></button><button type="button" class="opcion" data-nolose>No lo sé</button></div>';
      const out = $('output', caja), rango = $('input', caja), seguir = $('[data-seguir]', caja);
      const pintar = () => {
        out.textContent = unidad(v);
        rango.value = v;
        rango.style.setProperty('--p', ((v - m.min) / (m.max - m.min) * 100).toFixed(2) + '%');
        rango.setAttribute('aria-valuetext', m.u === 'aparatos' ? unidad(v) : coma(v) + ' metros cuadrados');
        seguir.textContent = 'Seguir con ' + unidad(v);
        $('[data-menos]', caja).setAttribute('aria-disabled', String(v <= m.min));
        $('[data-mas]', caja).setAttribute('aria-disabled', String(v >= m.max));
      };
      const cambiar = (n) => { v = Math.min(m.max, Math.max(m.min, Math.round(n / m.paso) * m.paso)); pintar(); };
      $('[data-menos]', caja).addEventListener('click', () => cambiar(v - m.paso));
      $('[data-mas]', caja).addEventListener('click', () => cambiar(v + m.paso));
      rango.addEventListener('input', () => cambiar(parseFloat(rango.value)));
      seguir.addEventListener('click', () => responder('medida', { cantidad: v, sabe: true }, unidad(v)));
      $('[data-nolose]', caja).addEventListener('click', () => responder('medida', { cantidad: m.def, sabe: false }, 'No lo sé'));
      pintar();
      opc.appendChild(caja);
      return $('[data-mas]', caja);
    }
    function pintarEnvio() {
      const caja = doc.createElement('div');
      caja.className = 'chat-envio';
      caja.innerHTML =
        '<div class="resumen-nombre"><label for="chat-nombre">Tu nombre <span class="opcional">(opcional)</span></label>' +
        '<input id="chat-nombre" type="text" autocomplete="given-name" value="' + escapar(nombre) + '"></div>' +
        '<div class="fila-botones">' +
          '<a class="btn btn-wa" data-chat-wa target="_blank" rel="noopener" href="#">' + ICONO('i-wa') + 'Enviar a Diego por WhatsApp</a>' +
          '<a class="btn btn-claro" data-chat-email href="#">' + ICONO('i-mail') + 'Enviar por email</a>' +
        '</div>';
      const input = $('input', caja), aWa = $('[data-chat-wa]', caja), aMail = $('[data-chat-email]', caja);
      const enlazar = () => {
        nombre = input.value.trim();
        const texto = mensajeResumen();
        aWa.href = enlaceWA(texto);
        aMail.href = enlaceEmail('Reforma: ' + nombreTrabajo() + ' en ' + est.zona, texto);
      };
      input.addEventListener('input', enlazar);
      enlazar();
      opc.appendChild(caja);
      return aWa;
    }

    function responder(paso, claves, etiqueta) {
      if (ocupado) return;
      ocupado = true;
      Object.keys(claves).forEach((k) => { est[k] = claves[k]; });
      historial.push({ paso: paso, claves: Object.keys(claves), turno: turno });
      turno.appendChild(burbuja(etiqueta, 'tu', true));
      opc.innerHTML = '';
      const sigue = siguiente();
      const mostrar = () => {
        if (escribiendo) escribiendo.remove();
        nuevoTurno(sigue, true);
        pintarOpciones(sigue, true);
        ocupado = false;
      };
      let escribiendo = null;
      if (sinMovimiento()) { mostrar(); return; }
      escribiendo = doc.createElement('p');
      escribiendo.className = 'escribiendo';
      escribiendo.setAttribute('aria-hidden', 'true');
      escribiendo.innerHTML = '<i></i><i></i><i></i>';
      log.appendChild(escribiendo);
      setTimeout(mostrar, 520);
    }
    function atras() {
      if (ocupado || !historial.length) return;
      if (turno) turno.remove();
      const h = historial.pop();
      h.claves.forEach((k) => { delete est[k]; });
      turno = h.turno;
      const ultima = turno.lastElementChild;
      if (ultima && ultima.classList.contains('burbuja-tu')) ultima.remove();
      pintarOpciones(h.paso, true);
    }
    function reiniciar() {
      est = {}; historial = []; log.innerHTML = '';
      empezar(true);
    }
    function empezar(enfocar) {
      turno = doc.createElement('div');
      turno.className = 'chat-turno';
      turno.appendChild(burbuja('Hola, soy Diego. Te hago unas preguntas cortas y te doy un precio orientativo, desde cuánto sale.', 'diego', false));
      turno.appendChild(burbuja('¿Qué quieres reformar?', 'diego', false));
      log.appendChild(turno);
      pintarOpciones('tipo', enfocar);
    }
    empezar(false);
  }

  /* ---------------------------------------------- galería y visor de fotos */
  // El carrusel y sus filtros son de la portada; el visor, de cualquier página con fotos [data-ampliar] (también obras.html)
  function galeria() {
    const pista = $('[data-carrusel-pista]');
    if (pista) carrusel(pista);
    visorFotos();
  }
  function carrusel(pista) {
    const btns = $$('[data-carrusel]');
    const estado = () => {
      const max = pista.scrollWidth - pista.clientWidth - 4;
      btns.forEach((b) => {
        const fin = +b.dataset.carrusel < 0 ? pista.scrollLeft <= 4 : pista.scrollLeft >= max;
        b.setAttribute('aria-disabled', String(fin));
      });
    };
    btns.forEach((b) => b.addEventListener('click', () => {
      if (b.getAttribute('aria-disabled') === 'true') return;
      pista.scrollBy({ left: +b.dataset.carrusel * pista.clientWidth * 0.8, behavior: comoDesplazar() });
    }));
    pista.addEventListener('scroll', () => window.requestAnimationFrame(estado), { passive: true });
    window.addEventListener('resize', estado);
    estado();

    // Filtros (Todo / Piscinas / Reformas): ocultan las fotos de otro tipo y vuelven al principio
    const filtros = $$('[data-filtro]');
    filtros.forEach((f) => f.addEventListener('click', () => {
      const tipo = f.dataset.filtro;
      filtros.forEach((x) => x.setAttribute('aria-pressed', String(x === f)));
      $$('.obra-item', pista).forEach((li) => { li.hidden = tipo !== 'todo' && li.dataset.tipo !== tipo; });
      pista.scrollLeft = 0;
      estado();
    }));
  }
  function visorFotos() {
    const visor = $('[data-visor]');
    if (!visor || typeof visor.showModal !== 'function') return;
    const vImg = $('[data-visor-img]', visor), vPie = $('[data-visor-pie]', visor);
    const items = $$('[data-ampliar]');
    // El visor recorre solo las fotos que deja ver el filtro
    const visibles = () => items.filter((b) => !b.closest('[hidden]'));
    let lista = items, idx = 0;
    function mostrar(i) {
      idx = (i + lista.length) % lista.length;
      const b = lista[idx], img = $('img', b);
      const textos = $$('.obra-titulo, .obra-meta', b).map((s) => s.textContent);
      vImg.setAttribute('width', img.getAttribute('width'));
      vImg.setAttribute('height', img.getAttribute('height'));
      vImg.src = img.dataset.grande || img.currentSrc || img.src;
      vImg.alt = img.alt;
      vPie.textContent = textos.join('. ') + '. Foto real de una obra de Aquareforma.';
    }
    items.forEach((b) => b.addEventListener('click', () => { lista = visibles(); mostrar(lista.indexOf(b)); visor.showModal(); }));
    $$('[data-visor-mover]', visor).forEach((b) => b.addEventListener('click', () => mostrar(idx + (+b.dataset.visorMover))));
    $('[data-visor-cerrar]', visor).addEventListener('click', () => visor.close());
    visor.addEventListener('click', (e) => { if (e.target === visor) visor.close(); });
    visor.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); mostrar(idx + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); mostrar(idx - 1); }
    });
    visor.addEventListener('close', () => {
      const b = lista[idx];
      if (b) { b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: comoDesplazar() }); }
    });
  }

  /* ------------------------------------------------- vídeos de obra (reels) */
  /* Solo se descargan al pulsar (preload="none" y póster). Se bajan enteros y se reproducen desde memoria: el
     servidor de la web definitiva no sirve trozos de archivo (Range), y Safari en el iPhone los necesita para
     reproducir un vídeo directamente desde su dirección. Si la descarga falla, se intenta con la dirección. */
  function videosObra() {
    const reels = $$('[data-reel]');
    if (!reels.length) return;
    const videos = reels.map((r) => $('video', r));
    let pedido = null;   // el último vídeo que se ha pedido: si mientras carga se pide otro, el primero ya no arranca
    reels.forEach((reel, i) => {
      const video = videos[i], boton = $('[data-reel-boton]', reel), uso = $('use', boton);
      const nombre = reel.dataset.reelNombre || '';
      let carga = null;
      const rotular = (texto) => boton.setAttribute('aria-label', texto + ' el vídeo: ' + nombre);
      const pintar = () => {
        const sonando = !video.paused && !video.ended;
        reel.classList.toggle('sonando', sonando);
        uso.setAttribute('href', sonando ? '#i-pausa' : '#i-play');
        rotular(sonando ? 'Pausar' : 'Reproducir');
      };
      const cargar = () => {
        if (carga) return carga;
        const src = video.dataset.reelSrc;
        reel.classList.add('cargando');
        boton.setAttribute('aria-busy', 'true');
        rotular('Cargando');
        carga = fetch(src)
          .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
          .then((b) => { video.src = URL.createObjectURL(b.type ? b : new Blob([b], { type: 'video/mp4' })); })
          .catch(() => { video.src = src; })
          .then(() => { reel.classList.remove('cargando'); boton.removeAttribute('aria-busy'); pintar(); });
        return carga;
      };
      boton.addEventListener('click', () => {
        if (!video.paused) { pedido = null; video.pause(); return; }
        pedido = video;
        video.loop = !sinMovimiento();   // con movimiento reducido, una sola pasada
        cargar().then(() => {
          if (pedido !== video) return;
          const p = video.play();
          if (p && p.catch) p.catch(pintar);
        });
      });
      video.addEventListener('play', () => { videos.forEach((v) => { if (v !== video) v.pause(); }); pintar(); });
      video.addEventListener('pause', pintar);
      video.addEventListener('ended', pintar);
    });
    // Fuera de la pantalla, en pausa: no gasta batería ni distrae mientras lees otra cosa
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entradas) => entradas.forEach((e) => {
        if (!e.isIntersecting || e.intersectionRatio < 0.2) { const v = $('video', e.target); if (pedido === v) pedido = null; v.pause(); }
      }), { threshold: 0.2 });
      reels.forEach((r) => io.observe(r));
    }
  }

  /* ------------------------------------------- lo que luego queda tapado */
  function tapado() {
    const chips = $$('[data-tapado]');
    if (!chips.length) return;
    const pares = $$('[data-tapado-par]');
    chips.forEach((c) => c.addEventListener('click', () => {
      chips.forEach((x) => x.setAttribute('aria-pressed', String(x === c)));
      pares.forEach((p) => { p.hidden = p.dataset.tapadoPar !== c.dataset.tapado; });
    }));
  }

  /* ---------------------------------------------- comparador antes/después */
  // Sin parejas todavía: el comparador vuelve a la página cuando Diego mande fotos del mismo sitio antes y
  // después (misma estancia y encuadre). Cada pareja, con sus fotos en img/obras/<nombre>-640/-1100/-1600.webp:
  // { antes: ['img/obras/bano-antes', 'Antes: …'], despues: ['img/obras/bano-despues', 'Después: …'] }
  const PARES = [];
  const foto = (ruta, w) => ruta + '-' + w + '.webp';
  function comparador() {
    const comp = $('[data-comparador]');
    if (!comp) return;
    const rango = $('[data-comp-rango]', comp), imgA = $('[data-comp-antes]', comp), imgD = $('[data-comp-despues]', comp);
    const poner = (v) => {
      v = Math.max(0, Math.min(100, v));
      comp.style.setProperty('--pos', v.toFixed(1) + '%');
      rango.value = Math.round(v);
      rango.setAttribute('aria-valuetext', 'Se ve un ' + Math.round(v) + ' % del antes');
    };
    rango.addEventListener('input', () => poner(+rango.value));
    let arrastre = null;
    const desdePuntero = (e) => { const r = comp.getBoundingClientRect(); poner((e.clientX - r.left) / r.width * 100); };
    comp.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button > 0) return;
      arrastre = { x: e.clientX, y: e.clientY, id: e.pointerId, decidido: e.pointerType === 'mouse' };
      if (arrastre.decidido) { try { comp.setPointerCapture(e.pointerId); } catch (err) { /* nada */ } desdePuntero(e); }
    });
    comp.addEventListener('pointermove', (e) => {
      if (!arrastre || e.pointerId !== arrastre.id) return;
      if (!arrastre.decidido) {
        const dx = Math.abs(e.clientX - arrastre.x), dy = Math.abs(e.clientY - arrastre.y);
        if (dx < 6 && dy < 6) return;
        if (dy > dx) { arrastre = null; return; }
        arrastre.decidido = true;
        try { comp.setPointerCapture(e.pointerId); } catch (err) { /* nada */ }
      }
      desdePuntero(e);
    });
    const soltar = () => { arrastre = null; };
    comp.addEventListener('pointerup', soltar);
    comp.addEventListener('pointercancel', soltar);
    const chips = $$('[data-par]');
    chips.forEach((c) => c.addEventListener('click', () => {
      const p = PARES[+c.dataset.par];
      chips.forEach((x) => x.setAttribute('aria-pressed', String(x === c)));
      [[imgA, p.antes], [imgD, p.despues]].forEach((par) => {
        const img = par[0], ruta = par[1][0];
        img.srcset = foto(ruta, 640) + ' 640w, ' + foto(ruta, 1100) + ' 1100w, ' + foto(ruta, 1600) + ' 1600w';
        img.src = foto(ruta, 1100);
        img.alt = par[1][1];
      });
      poner(50);
    }));
    poner(50);
  }

  /* -------------------------------------------------- ¿llegamos a tu casa? */
  function zonas() {
    const lista = $('#zonas-lista');
    if (lista) lista.innerHTML = ZONAS.map((z) => '<option value="' + escapar(z) + '"></option>').join('');
    const form = $('[data-zonas-form]'), input = $('#zona-buscar'), salida = $('[data-zonas-resultado]');
    if (!form || !input || !salida) return;
    const chips = $$('.chip-zona');
    chips.forEach((c) => c.setAttribute('aria-pressed', 'false')); // botones de alternar desde el principio
    function buscar(texto) {
      const t = sinTildes(texto);
      if (t.length < 3) return [];
      if (t === 'malaga' || t === 'malaga capital' || t === 'malaga ciudad') return ['Málaga capital'];
      const exacta = ZONAS.filter((z) => sinTildes(z) === t);
      if (exacta.length) return exacta;
      return ZONAS.filter((z) => { const n = sinTildes(z); return n.indexOf(t) === 0 || n.indexOf(' ' + t) >= 0 || t.indexOf(n) >= 0; });
    }
    function responder(texto) {
      const limpio = texto.trim();
      chips.forEach((c) => c.setAttribute('aria-pressed', String(c.textContent === limpio)));
      if (!limpio) {
        input.setAttribute('aria-invalid', 'true');
        salida.innerHTML = '<p class="respuesta-error">Escribe el nombre de tu pueblo o ciudad para comprobarlo.</p>';
        return;
      }
      input.removeAttribute('aria-invalid');
      const hay = buscar(limpio);
      if (hay.length) {
        const lugar = hay.length > 1 ? hay.slice(0, -1).join(', ') + ' y ' + hay[hay.length - 1] : hay[0];
        salida.innerHTML = '<div class="respuesta"><p><strong>Sí, trabajamos en ' + escapar(lugar) + '.</strong> Vamos a ver la obra y te damos el presupuesto por escrito en 24–48&nbsp;h.</p>' +
          '<a class="btn btn-wa btn-peq" target="_blank" rel="noopener" href="' + escapar(enlaceWA('Hola Diego, estoy en ' + hay[0] + ' y quería pedir una visita para ')) + '">' + ICONO('i-wa') + 'Pedir visita en ' + escapar(hay[0]) + '</a></div>';
      } else {
        salida.innerHTML = '<div class="respuesta"><p><strong>' + escapar(mayuscula(limpio)) + ' no está en nuestra lista habitual,</strong> pero trabajamos en toda la provincia de Málaga y nos desplazamos a provincias cercanas. Pregúntanos y te lo confirmamos.</p>' +
          '<a class="btn btn-wa btn-peq" target="_blank" rel="noopener" href="' + escapar(enlaceWA('Hola Diego, ¿trabajáis en ' + mayuscula(limpio) + '? Quería pedir una visita para ')) + '">' + ICONO('i-wa') + 'Preguntar por ' + escapar(mayuscula(limpio)) + '</a></div>';
      }
    }
    form.addEventListener('submit', (e) => { e.preventDefault(); responder(input.value); });
    input.addEventListener('input', () => { if (input.getAttribute('aria-invalid') === 'true' && input.value.trim()) { input.removeAttribute('aria-invalid'); salida.innerHTML = ''; } });
    chips.forEach((c) => c.addEventListener('click', () => { input.value = c.textContent; responder(c.textContent); }));
  }

  /* ------------------------------------------------------- formularios */
  const ERRORES = {
    'tr-nombre': 'Escribe tu nombre para que Diego sepa con quién habla.',
    'tr-oficio': 'Elige tu oficio.',
    'tr-exp': 'Elige tus años de experiencia.',
    'tr-zona': 'Escribe la zona o el pueblo donde vives.',
    'tr-tel': 'Escribe un teléfono para que podamos llamarte.',
    'ct-nombre': 'Escribe tu nombre para que Diego sepa con quién habla.',
    'ct-tipo': 'Elige qué necesitas.',
    'ct-zona': 'Escribe el pueblo o la zona de la obra.',
    'ct-msg': 'Cuéntanos en una frase qué necesitas.'
  };
  function formularios() {
    $$('form[data-form]').forEach((form) => {
      const tipo = form.dataset.form;
      const aviso = $('[data-form-estado]', form);
      const campos = $$('input, select, textarea', form).filter((c) => c.name);
      let via = 'wa';
      $$('[data-envio]', form).forEach((b) => b.addEventListener('click', () => { via = b.dataset.envio; }));
      const errorDe = (c) => {
        const v = c.value.trim();
        if (c.required && !v) return ERRORES[c.id] || 'Rellena este campo.';
        if (c.type === 'tel' && v) {
          const cifras = v.replace(/\D/g, '');
          if (!/^[+\d\s().-]+$/.test(v) || cifras.length < 9 || cifras.length > 15) return 'Escribe un teléfono válido, por ejemplo 600 123 456.';
        }
        return '';
      };
      const mostrar = (c, msg) => {
        const p = doc.getElementById(c.id + '-err');
        if (!p) return;
        p.textContent = msg;
        p.hidden = !msg;
        if (msg) c.setAttribute('aria-invalid', 'true'); else c.removeAttribute('aria-invalid');
      };
      campos.forEach((c) => {
        c.addEventListener('blur', () => mostrar(c, errorDe(c)));
        c.addEventListener('input', () => { if (c.getAttribute('aria-invalid') === 'true') mostrar(c, errorDe(c)); });
        if (c.tagName === 'SELECT') c.addEventListener('change', () => mostrar(c, errorDe(c)));
      });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (e.submitter && e.submitter.dataset && e.submitter.dataset.envio) via = e.submitter.dataset.envio;
        let primero = null;
        campos.forEach((c) => { const m = errorDe(c); mostrar(c, m); if (m && !primero) primero = c; });
        if (primero) {
          aviso.textContent = 'Falta algún dato: revisa los campos marcados.';
          primero.focus();
          return;
        }
        const v = (n) => { const c = form.elements[n]; return c ? c.value.trim() : ''; };
        let texto, asunto;
        if (tipo === 'trabajo') {
          texto = ['Hola Diego, me llamo ' + v('nombre') + ' y me gustaría trabajar con vosotros.',
            '- Oficio: ' + v('oficio'), '- Experiencia: ' + v('experiencia'), '- Zona: ' + v('zona'), '- Teléfono: ' + v('telefono')]
            .concat(v('mensaje') ? ['', v('mensaje')] : []).join('\n');
          asunto = 'Trabaja con nosotros: ' + v('oficio') + ', ' + v('nombre');
        } else {
          texto = ['Hola Diego, soy ' + v('nombre') + '.', '- Necesito: ' + v('tipo'), '- Zona: ' + v('zona')]
            .concat(v('telefono') ? ['- Teléfono: ' + v('telefono')] : []).concat(['', v('mensaje')]).join('\n');
          asunto = v('tipo') + ' en ' + v('zona');
        }
        if (via === 'email') {
          aviso.textContent = 'Abriendo tu correo con el mensaje listo. Si no se abre, escríbenos a ' + EMAIL + '.';
          window.location.href = enlaceEmail(asunto, texto);
        } else {
          aviso.textContent = 'Abriendo WhatsApp con tu mensaje listo. Si no se abre, llámanos al ' + TELEFONO_VER + '.';
          window.open(enlaceWA(texto), '_blank', 'noopener');
        }
      });
    });
  }

  /* --------------------------------------------- cabecera y menú del móvil */
  function navegacion() {
    const cab = $('[data-cabecera]');
    let pendiente = false;
    const alDesplazar = () => {
      pendiente = false;
      if (cab) cab.classList.toggle('solida', window.scrollY > 40);
    };
    window.addEventListener('scroll', () => { if (!pendiente) { pendiente = true; window.requestAnimationFrame(alDesplazar); } }, { passive: true });
    alDesplazar();

    const abrir = $('[data-menu-abrir]'), menu = $('[data-menu]'), cerrar = $('[data-menu-cerrar]');
    if (abrir && menu && cerrar) {
      const enfocables = () => $$('a[href], button:not([disabled])', menu);
      const cerrarMenu = (volverFoco) => {
        menu.hidden = true;
        abrir.setAttribute('aria-expanded', 'false');
        html.classList.remove('menu-abierto');
        if (volverFoco) abrir.focus();
      };
      abrir.addEventListener('click', () => {
        menu.hidden = false;
        abrir.setAttribute('aria-expanded', 'true');
        html.classList.add('menu-abierto');
        cerrar.focus();
      });
      cerrar.addEventListener('click', () => cerrarMenu(true));
      menu.addEventListener('click', (e) => { if (e.target.closest('a[href^="#"]')) cerrarMenu(false); });
      menu.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); cerrarMenu(true); return; }
        if (e.key !== 'Tab') return;
        const f = enfocables(), primero = f[0], ultimo = f[f.length - 1];
        if (e.shiftKey && doc.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
        else if (!e.shiftKey && doc.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
      });
      // el menú entero se ve desde 1320 px (styles.css)
      window.addEventListener('resize', () => { if (!menu.hidden && window.innerWidth >= 1320) cerrarMenu(false); });
    }

    if (!('IntersectionObserver' in window)) return;
    // Sección actual en el menú de escritorio
    const enlaces = $$('.nav a[href^="#"]');
    const secciones = $$('main section[id]');
    const io = new IntersectionObserver((entradas) => {
      entradas.forEach((en) => {
        if (!en.isIntersecting) return;
        const id = en.target.id;
        enlaces.forEach((a) => {
          if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', 'true');
          else a.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    secciones.forEach((s) => io.observe(s));

    // El rótulo «Recreación 3D ilustrativa» se aparta solo mientras un texto le pasa de verdad por encima: el título
    // y la entrada de la obra, la tarjeta de fase que se ve y la caja final con «Pedir presupuesto con mi diseño» (a
    // 360 × 740 le tapaba media palabra al botón, ronda 3). Ronda 4: antes lo apartaba cualquiera de ellos en todo el
    // sexto de abajo de la pantalla, también las tarjetas invisibles y las que aún iban por detrás de la barra de
    // contacto, y en el móvil se veía en un 11 % de la obra; ahora se mira el cruce con su propia caja (8 px de margen)
    const rotulo = $('.escenario-rotulo');
    if (rotulo) {
      // ronda 6: también la portada. En un teléfono bajo (iPhone SE) la promesa le quedaba debajo y el rótulo se pintaba
      // encima de su texto; ahora la portada se aprieta para caber (css) y esto queda de red si aun así no cabe
      // (letra más grande en los ajustes del teléfono, pantallas aún más bajas)
      const textos = $$('.portada-titulo, .portada-lead, .portada-ctas, .portada-promesa, .historia-intro h2, .historia-intro p, .historia-fin-caja'), tarjetas = $$('.fase-tarjeta');
      const cruza = (el, r) => { const a = el.getBoundingClientRect(); return a.width > 0 && a.bottom > r.top - 8 && a.top < r.bottom + 8 && a.right > r.left - 8 && a.left < r.right + 8; };
      let pendiente = false;
      const mirar = () => {
        pendiente = false;
        const r = rotulo.getBoundingClientRect();
        if (!r.width || r.bottom < 0 || r.top > innerHeight) return;
        // las tarjetas de fase, solo la que se ve (las demás están a opacidad 0) o todas sin 3D / con movimiento reducido
        const todas = html.classList.contains('rm') || html.classList.contains('sin-3d');
        const tapa = textos.some((el) => cruza(el, r)) ||
          tarjetas.some((el) => (todas || el.parentElement.classList.contains('activa') || el.matches(':focus-within')) && cruza(el, r));
        rotulo.classList.toggle('apartado', tapa);
      };
      const pedir = () => { if (!pendiente) { pendiente = true; requestAnimationFrame(mirar); } };
      addEventListener('scroll', pedir, { passive: true });
      addEventListener('resize', pedir);
      // la tarjeta activa cambia con el scroll (bucle.js) y entra con su transición: se vuelve a mirar al terminarla
      tarjetas.forEach((el) => el.addEventListener('transitionend', pedir));
      pedir();
      // la portada cambia de alto cuando llega su letra: se vuelve a mirar entonces
      if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(pedir);
    }

    // Mientras configuras la piscina en el móvil, la barra de contacto se aparta
    const disena = $('#disena');
    if (disena) {
      // (ronda 6: la última entrada, no la primera. Con el hilo ocupado llegan varias juntas, de la más vieja a la más
      // nueva, y tras un desplazamiento rápido de vuelta arriba se quedaba la vieja: cabecera, barra de contacto y
      // rótulo escondidos en la portada, como si se estuviera configurando)
      new IntersectionObserver((en) => {
        html.classList.toggle('cfg-activa', en[en.length - 1].intersectionRatio >= 0.6);
      }, { threshold: [0, 0.6, 1] }).observe(disena);
    }
    // ronda 6: en escritorio, el rótulo del configurador va pegado abajo mientras se ve su hueco; al bajar hacia la
    // obra, el pie del hueco sube y el rótulo se quedaba flotando a media pantalla sobre la escena: se aparta en
    // cuanto deja de ir pegado al borde (y vuelve el de la escena)
    const cfgRotulo = $('.config-rotulo'), mqAncho = matchMedia('(min-width: 900px)');
    if (cfgRotulo) {
      let pendienteR = false;
      const mirarR = () => {
        pendienteR = false;
        // (en reposo, su pie queda 30-54 px por encima del borde: el hueco mide 100vh − cabecera − 60 y la fila lo
        // centra con el panel; con 28 px contaba ya como suelto y salía el de la escena, encima de la esquina del panel)
        const suelto = mqAncho.matches && cfgRotulo.getBoundingClientRect().bottom < innerHeight - 72;
        cfgRotulo.classList.toggle('suelto', suelto);
        html.classList.toggle('cfg-rotulo-suelto', suelto);
      };
      const pedirR = () => { if (!pendienteR) { pendienteR = true; requestAnimationFrame(mirarR); } };
      addEventListener('scroll', pedirR, { passive: true });
      addEventListener('resize', pedirR);
      pedirR();
    }
  }

  /* ------------------------------------------------------------ arranque */
  preparar3D();
  titulo();
  precios();
  doc.addEventListener('aqf:precios', precios);
  configurador();
  asistente();
  galeria();
  videosObra();
  tapado();
  comparador();
  zonas();
  formularios();
  navegacion();
  preciosDeDiego();
})();
