/* =============================================================================
   agua3d.js — arranque del NIVEL 2-3 del agua de la propuesta 1 (script clásico, diferido).
   Si el equipo puede (nucleo3d.js: detectarCalidad ≥ 2), carga three y el núcleo 'aqf3d' a través de
   assets/3d/importmap.js y el motor (js/agua3d/motor.js, módulo ES), que toma el relevo del nivel 1
   (agua.js) sustituyendo los métodos del MISMO window.Agua que usa main.js, con un fundido. Si algo
   falla (red, compilación, contexto), se queda el nivel 1 sin errores. Con file:// ni lo intenta.

   Arranque: el texto no espera nunca al 3D. La entrada la hace el nivel 1 en cuanto se pinta la página (como
   en la v1: titular entero en ~1,5 s) y el 3D llega después, sin quitarle red ni CPU a la portada: este
   script es diferido y va detrás de agua.js y main.js (window.Agua ya existe); comprueba primero, sin
   descargar nada, si el equipo puede (WebGL2 de verdad, sin ahorro de datos, no un móvil justo) y solo
   entonces, tras load y un momento libre (requestIdleCallback), pide todos los módulos y el cielo a la vez
   y crea el motor, que compila en segundo plano. El relevo es un fundido largo (1,6 s) cuando la entrada ya
   ha acabado y la página está en reposo (sin scroll desde hace un rato), o uno corto si la portada deja de
   verse o la pestaña se oculta. Mientras espera, AQF3D.estado lo dice ({ esperando: 'relevo' }).

   El motor, por partes (todo código propio; técnicas publicadas citadas en cada archivo y en el diario):
   - agua3d/motor.js: la escena, el relevo, el gobernador y los métodos de window.Agua.
   - agua3d/glsl.js: los sombreadores (la piscina trazada por píxel, las cáusticas, la nitidez).
   - agua3d/sim.js: la superficie viva (ecuación de ondas en la GPU: gotas, estela, chapoteo).
   - agua3d/causticas.js: cáusticas por razón de áreas (técnica de «WebGL Water», Evan Wallace, MIT).
   - agua3d/logo.js: el logo del fondo como campo de distancias, generado desde el SVG de la cabecera.
   - agua3d/particulas.js: motas, burbujas y gotas.
   Parámetros de prueba: ?calidad=alta|media|baja o ?nivel=0-3 (fuerzan el nivel), ?t=7.3 (congela el
   tiempo), ?gota=edad[,x,y] (gotas ya caídas), ?analitico, ?escala=0.7, ?debug y los de motor.js.
   ============================================================================= */
(function () {
  'use strict';

  var Agua = window.Agua;
  var raiz = document.documentElement;
  var qs = new URLSearchParams(location.search);
  var NOMBRE = 'p1';
  var depurar = qs.has('debug');
  // El mismo cielo que CIELO en agua3d/motor.js (se pide antes para que esté cuando el motor lo cargue)
  var CIELO_HDR = 'hdri/kloofendal_48d_partly_cloudy_puresky_512.hdr';
  function marca(n) { try { performance.mark('aqf1:' + n); } catch (e) { /* nada */ } }

  function avisarListo(estado) {
    var A = window.AQF3D;
    if (A && A.senalarListo && !A.listo) A.senalarListo(NOMBRE, estado);
  }
  function nota() { if (depurar) console.info.apply(console, ['[agua3d]'].concat([].slice.call(arguments))); }

  /* El nivel 1 se queda: se avisa a las capturas cuando ha pintado su primer fotograma (la clase agua-lista
     que pone agua.js; sin bucle propio: un observador de la clase y un tope de 4 s), con el estado que se ve */
  function quedarseEnNivel1(motivo) {
    nota('se queda el nivel 1:', motivo);
    var hecho = false, mo = null;
    function avisar() {
      if (hecho) return;
      hecho = true;
      if (mo) mo.disconnect();
      var A = window.Agua;
      var sin = raiz.classList.contains('sin-webgl') || !(A && A.ok);
      avisarListo({ nivel: sin ? 0 : 1, respaldo: sin, motivo: motivo });
    }
    if (raiz.classList.contains('sin-webgl') || raiz.classList.contains('agua-lista')) { avisar(); return; }
    if ('MutationObserver' in window) {
      mo = new MutationObserver(function () {
        if (raiz.classList.contains('sin-webgl') || raiz.classList.contains('agua-lista')) avisar();
      });
      mo.observe(raiz, { attributes: true, attributeFilter: ['class'] });
    }
    setTimeout(avisar, 4000);
  }

  /* Antes de descargar nada: lo que ya sabemos sin three (forzado por la URL, ahorro de datos, sin WebGL2,
     WebGL por software o un móvil justo: lo que el núcleo, con detectarCalidad(), dejaría en el nivel 1).
     Así esos equipos no descargan ni compilan los ~800 KB del 3D para nada. */
  function nivelPedido() {
    var c = (qs.get('calidad') || '').toLowerCase();
    var mapa = { baja: 1, media: 2, alta: 3, ultra: 3 };
    if (mapa[c]) return mapa[c];
    var n = parseFloat(qs.get('nivel'));
    return isFinite(n) ? Math.round(n) : null;
  }
  // Chrome y Safari dan «WebKit WebGL» en RENDERER: el nombre real está en la extensión (como en el núcleo)
  var sonda = null;
  function soltarSonda() {
    if (!sonda) return;
    try { var perder = sonda.getExtension('WEBGL_lose_context'); if (perder) perder.loseContext(); } catch (e) { /* nada */ }
    sonda = null;
  }
  function leerRenderer(gl) {
    var r = String(gl.getParameter(gl.RENDERER) || '');
    if (!r || /^webkit webgl$/i.test(r)) {
      var e = gl.getExtension('WEBGL_debug_renderer_info');
      if (e) r = String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL) || r);
    }
    return r;
  }
  // Lo que se sabe sin el nivel 1 ni WebGL (al llegar el script: decide si se piden ya los módulos)
  function precomprobarBarato() {
    if (!window.AQF3D_RECURSOS) return 'file:// (sin módulos ni recursos)';
    var pedido = nivelPedido();
    if (pedido !== null) return pedido >= 2 ? '' : 'nivel ' + pedido + ' pedido en la URL';
    var nav = navigator, con = nav.connection;
    if ((con && con.saveData) || matchMedia('(prefers-reduced-data: reduce)').matches) return 'ahorro de datos';
    // Móvil justo (iPhone y iPad no: WebKit no da sus núcleos ni su memoria y el núcleo los deja en el nivel 2)
    var ua = nav.userAgent || '';
    var movil = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
    var ios = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1);
    if (movil && !ios && ((nav.hardwareConcurrency && nav.hardwareConcurrency <= 4) || (nav.deviceMemory && nav.deviceMemory <= 3))) {
      return 'móvil justo (' + (nav.hardwareConcurrency || '?') + ' núcleos, ' + (nav.deviceMemory || '?') + ' GB)';
    }
    return '';
  }
  function precomprobar() {
    if (!Agua) return 'sin agua.js';
    if (!Agua.ok) return 'sin WebGL';
    if (!Agua._nivel1) return 'sin nivel 1';
    var barato = precomprobarBarato();
    if (barato || nivelPedido() !== null) return barato;
    // (el contexto de la sonda se guarda para detectarCalidad(): crear cada contexto cuesta decenas de ms)
    try {
      sonda = document.createElement('canvas').getContext('webgl2');
      if (!sonda) return 'sin WebGL2';
      if (/swiftshader|llvmpipe|softpipe|lavapipe|software|basic render/i.test(leerRenderer(sonda))) return 'WebGL por software';
    } catch (e) { return 'sin WebGL2'; }
    return '';
  }

  /* ───────────── Arranque ───────────── */
  var script = document.currentScript;
  var URL_MOTOR = new URL('agua3d/motor.js', (script && script.src) || location.href).href;

  /* Todo el 3D se pide a la vez: los módulos (antes se descubrían uno tras otro: tres o cuatro viajes de ida
     y vuelta) y el cielo. */
  function precargar() {
    var mapa = {};
    try { mapa = JSON.parse(document.querySelector('script[type="importmap"]').textContent).imports || {}; } catch (e) { return; }
    var poner = function (atributos) {
      var l = document.createElement('link');
      Object.keys(atributos).forEach(function (k) { l[k] = atributos[k]; });
      l.setAttribute('fetchpriority', 'low');   // la portada (CSS, fuentes, logo) va antes
      document.head.appendChild(l);
    };
    var tres = mapa.three || '', addons = mapa['three/addons/'] || '';
    [tres, tres.replace(/three\.module\.min\.js$/, 'three.core.min.js'), addons && addons + 'loaders/HDRLoader.js',
      mapa.postprocessing, mapa.aqf3d, URL_MOTOR]
      .concat(['glsl', 'sim', 'causticas', 'logo', 'particulas'].map(function (n) { return new URL(n + '.js', URL_MOTOR).href; }))
      .forEach(function (href) { if (href) poner({ rel: 'modulepreload', href: href }); });
    if (mapa.aqf3d) poner({ rel: 'preload', as: 'fetch', crossOrigin: 'anonymous', href: new URL(CIELO_HDR, mapa.aqf3d).href });
  }

  /* El momento del relevo: con la portada a la vista, cuando la entrada ha acabado (la animación «emerger»
     del texto y la luz que la sigue) y la página lleva 0,9 s sin scroll: un fundido largo, en reposo, no en el
     primer gesto. Si la portada deja de verse o la pestaña se oculta antes, ya y con un fundido corto. Con el
     tiempo fijo (capturas) o movimiento reducido, ya. hacer(fundidoMs) */
  var inmediato = qs.has('t') || qs.has('intro') || qs.has('congelar') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  var CALMA_MS = 900, FUNDIDO_REPOSO = 1600, FUNDIDO_FUERA = 700;
  function esperarMomento(hacer) {
    var hero = document.querySelector('.hero');
    var hecho = false, io = null, ultimoScroll = 0, entradaHecha = false, temporizador = 0;
    function ir(motivo, ms) {
      if (hecho) return;
      hecho = true;
      removeEventListener('scroll', alScroll);
      document.removeEventListener('visibilitychange', alOcultar);
      if (io) io.disconnect();
      clearTimeout(temporizador);
      nota('relevo:', motivo);
      hacer(ms);
    }
    function mirarCalma() {
      clearTimeout(temporizador);
      if (hecho || !entradaHecha) return;
      var falta = ultimoScroll + CALMA_MS - performance.now();
      if (falta <= 0) ir('en reposo', FUNDIDO_REPOSO);
      else temporizador = setTimeout(mirarCalma, falta + 20);
    }
    var alScroll = function () { ultimoScroll = performance.now(); mirarCalma(); };
    var alOcultar = function () { if (document.hidden) ir('pestaña oculta', FUNDIDO_FUERA); };
    if (inmediato || !hero || !('IntersectionObserver' in window)) { ir('ya', 1250); return; }
    addEventListener('scroll', alScroll, { passive: true });
    document.addEventListener('visibilitychange', alOcultar);
    io = new IntersectionObserver(function (en) { if (!en[en.length - 1].isIntersecting) ir('portada fuera de la vista', FUNDIDO_FUERA); });
    io.observe(hero);
    // La entrada: «emerger» (el texto) más 1,2 s de la luz que la sigue; sin animación, ya
    var flota = document.querySelector('.hero__flota');
    var anim = flota && flota.getAnimations ? flota.getAnimations().filter(function (a) { return a.animationName === 'emerger'; })[0] : null;
    var fin = function () { setTimeout(function () { entradaHecha = true; mirarCalma(); }, 1200); };
    if (anim && anim.finished) anim.finished.then(fin, fin); else fin();
    var A = window.AQF3D;
    if (A && !A.listo) A.estado = { nivel: 1, esperando: 'relevo' };
    nota('el 3D espera para el relevo (la entrada la hace el nivel 1)');
  }

  async function arrancar() {
    var N = await import('aqf3d');
    marca('nucleo');
    var cal = N.detectarCalidad(sonda ? { gl: sonda } : undefined);
    soltarSonda();
    if (cal.nivel < 2) { quedarseEnNivel1('calidad ' + cal.nivel + ' (' + cal.motivos.join(', ') + ')'); return; }
    var M = await import(URL_MOTOR);
    marca('modulos');
    var motor = await M.crearMotor({
      Agua: Agua, cal: cal, avisarListo: avisarListo, quedarseEnNivel1: quedarseEnNivel1, nota: nota, depurar: depurar
    });
    marca('motor-listo');
    esperarMomento(function (ms) { motor.relevar({ fundidoMs: ms }); });
  }

  marca('agua3d');
  function empezar() {
    Agua = window.Agua;
    var motivo = precomprobar();
    if (motivo) { soltarSonda(); quedarseEnNivel1(motivo); return; }
    // Aprobado: los módulos y el cielo, tras load y un momento libre (la portada y sus fuentes, antes). Con el
    // tiempo fijo (capturas), ya
    var ir = function () {
      precargar();
      arrancar().catch(function (err) {
        soltarSonda();
        if (depurar) console.warn('[agua3d] fallo, se queda el nivel 1:', err);
        quedarseEnNivel1('fallo: ' + (err && err.message ? err.message : err));
      });
    };
    var libre = function () {
      if (inmediato) ir();
      else if ('requestIdleCallback' in window) requestIdleCallback(ir, { timeout: 600 });
      else setTimeout(ir, 60);
    };
    if (document.readyState === 'complete') libre(); else addEventListener('load', libre, { once: true });
  }
  // Diferido y detrás de agua.js y main.js: window.Agua ya existe (con async podía llegar antes y quedarse
  // para siempre en el nivel 1)
  empezar();
})();
