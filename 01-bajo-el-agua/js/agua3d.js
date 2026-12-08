/* =============================================================================
   agua3d.js — arranque del NIVEL 2-3 del agua de la propuesta 1 (script clásico, diferido).
   Si el equipo puede (nucleo3d.js: detectarCalidad ≥ 2), carga three y el núcleo 'aqf3d' a través de
   assets/3d/importmap.js y el motor (js/agua3d/motor.js, módulo ES), que toma el relevo del nivel 1
   (agua.js) sustituyendo los métodos del MISMO window.Agua que usa main.js, con un fundido. Si algo
   falla (red, compilación, contexto), se queda el nivel 1 sin errores. Con file:// ni lo intenta.

   Arranque (para que la entrada la haga el 3D también en la primera visita): el script es async y, en
   cuanto llega (aún sin el HTML entero), pide todos los módulos y el cielo a la vez (modulepreload y
   preload, con prioridad baja para no quitarle red a la portada) salvo donde ya se sabe que no habrá 3D.
   Con DOMContentLoaded (el nivel 1 ya está) crea el motor, que compila en segundo plano, y la entrada
   espera en su primer instante (index.html: AQF_ENTRADA, con un tope). Si el 3D llega antes del tope,
   toma el relevo con el agua aún a oscuras y suelta la entrada con su primer fotograma; si llega después,
   el nivel 1 hace la entrada y el relevo espera a que la portada deje de verse (scroll, otra sección o
   pestaña oculta): el agua nunca cambia de piel delante de quien la mira.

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
  var entrada = window.AQF_ENTRADA || { suelta: true, soltar: function () {}, alSoltar: function (f) { f(); } };
  function marca(n) { try { performance.mark('aqf1:' + n); } catch (e) { /* nada */ } }

  function avisarListo(estado) {
    var A = window.AQF3D;
    if (A && A.senalarListo && !A.listo) A.senalarListo(NOMBRE, estado);
  }
  function nota() { if (depurar) console.info.apply(console, ['[agua3d]'].concat([].slice.call(arguments))); }

  /* El nivel 1 se queda: se suelta la entrada (si esperaba) y se avisa a las capturas cuando ha pintado su
     primer fotograma. */
  function quedarseEnNivel1(motivo) {
    nota('se queda el nivel 1:', motivo);
    entrada.soltar('nivel 1');
    var t0 = performance.now();
    (function mirar() {
      var sin = raiz.classList.contains('sin-webgl');
      if (sin || raiz.classList.contains('agua-lista') || performance.now() - t0 > 4000) {
        sin = sin || !(Agua && Agua.ok);
        avisarListo({ nivel: sin ? 0 : 1, respaldo: sin, motivo: motivo });
        return;
      }
      requestAnimationFrame(mirar);
    })();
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
    if (!Agua || !Agua._nivel1) return 'sin nivel 1';
    if (!Agua.ok) return 'sin WebGL';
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

  /* El relevo con la portada a la vista se hace solo si el agua aún está a oscuras (la entrada en espera).
     Si no, espera a que deje de verse la portada: scroll, otra sección o la pestaña oculta. Con el tiempo
     fijo (capturas) o movimiento reducido, ya. */
  var inmediato = qs.has('t') || qs.has('intro') || qs.has('congelar') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  function esperarMomento(hacer) {
    var hero = document.querySelector('.hero');
    var hecho = false, io = null, y0 = window.scrollY;
    var alScroll = function () { if (Math.abs(window.scrollY - y0) > 24) ir('scroll'); };
    var alOcultar = function () { if (document.hidden) ir('pestaña oculta'); };
    function ir(motivo) {
      if (hecho) return;
      hecho = true;
      removeEventListener('scroll', alScroll);
      document.removeEventListener('visibilitychange', alOcultar);
      if (io) io.disconnect();
      nota('relevo:', motivo);
      hacer();
    }
    if (inmediato || !hero || !('IntersectionObserver' in window)) { ir('ya'); return; }
    addEventListener('scroll', alScroll, { passive: true });
    document.addEventListener('visibilitychange', alOcultar);
    io = new IntersectionObserver(function (en) { if (!en[en.length - 1].isIntersecting) ir('portada fuera de la vista'); });
    io.observe(hero);
    nota('el 3D espera para el relevo (la entrada ya la hace el nivel 1)');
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
    if (!entrada.suelta) {
      // El agua aún está a oscuras (sin sol, logo ni ondas): fundido corto y la entrada sale con el 3D
      motor.relevar({ fundidoMs: 450, alPrimerFotograma: function () { entrada.soltar('3d'); } });
    } else {
      esperarMomento(function () { motor.relevar({ fundidoMs: inmediato ? 1250 : 700 }); });
    }
  }

  marca('agua3d');
  if (!precomprobarBarato()) precargar();
  function empezar() {
    Agua = window.Agua;
    var motivo = precomprobar();
    if (motivo) { soltarSonda(); quedarseEnNivel1(motivo); return; }
    arrancar().catch(function (err) {
      soltarSonda();
      if (depurar) console.warn('[agua3d] fallo, se queda el nivel 1:', err);
      quedarseEnNivel1('fallo: ' + (err && err.message ? err.message : err));
    });
  }
  // async: puede llegar antes que agua.js y main.js (defer), que ya han corrido al llegar DOMContentLoaded
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', empezar);
  else empezar();
})();
