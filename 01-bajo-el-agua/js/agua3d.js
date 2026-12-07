/* =============================================================================
   agua3d.js — arranque del NIVEL 2-3 del agua de la propuesta 1 (script clásico, diferido).
   Si el equipo puede (nucleo3d.js: detectarCalidad ≥ 2), carga three y el núcleo 'aqf3d' a través de
   assets/3d/importmap.js y el motor (js/agua3d/motor.js, módulo ES), que toma el relevo del nivel 1
   (agua.js) sustituyendo los métodos del MISMO window.Agua que usa main.js, con un fundido. Si algo
   falla (red, compilación, contexto), se queda el nivel 1 sin errores. Con file:// ni lo intenta.

   El motor, por partes (todo código propio; técnicas publicadas citadas en cada archivo y en el diario):
   - agua3d/motor.js: la escena, el relevo, el gobernador y los métodos de window.Agua.
   - agua3d/glsl.js: los sombreadores (la piscina trazada por píxel, las cáusticas, la nitidez).
   - agua3d/sim.js: la superficie viva (ecuación de ondas en la GPU: gotas, estela, chapoteo).
   - agua3d/causticas.js: cáusticas por razón de áreas (técnica de «WebGL Water», Evan Wallace, MIT).
   - agua3d/logo.js: el logo del fondo como campo de distancias, generado desde el SVG de la cabecera.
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

  function avisarListo(estado) {
    var A = window.AQF3D;
    if (A && A.senalarListo && !A.listo) A.senalarListo(NOMBRE, estado);
  }
  function nota() { if (depurar) console.info.apply(console, ['[agua3d]'].concat([].slice.call(arguments))); }

  /* El nivel 1 se queda: se avisa a las capturas cuando ha pintado su primer fotograma. */
  function quedarseEnNivel1(motivo) {
    nota('se queda el nivel 1:', motivo);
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

  /* Antes de descargar nada: lo que ya sabemos sin three (forzado por la URL, ahorro de datos, sin
     WebGL2 o WebGL por software). El núcleo decide después con detectarCalidad(). */
  function nivelPedido() {
    var c = (qs.get('calidad') || '').toLowerCase();
    var mapa = { baja: 1, media: 2, alta: 3, ultra: 3 };
    if (mapa[c]) return mapa[c];
    var n = parseFloat(qs.get('nivel'));
    return isFinite(n) ? Math.round(n) : null;
  }
  function precomprobar() {
    if (!Agua || !Agua._nivel1) return 'sin nivel 1';
    if (!Agua.ok) return 'sin WebGL';
    if (!window.AQF3D_RECURSOS) return 'file:// (sin módulos ni recursos)';
    var pedido = nivelPedido();
    if (pedido !== null) return pedido >= 2 ? '' : 'nivel ' + pedido + ' pedido en la URL';
    var con = navigator.connection;
    if ((con && con.saveData) || matchMedia('(prefers-reduced-data: reduce)').matches) return 'ahorro de datos';
    try {
      var gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return 'sin WebGL2';
      var r = String(gl.getParameter(gl.RENDERER) || '');
      var perder = gl.getExtension('WEBGL_lose_context');
      if (perder) perder.loseContext();
      if (/swiftshader|llvmpipe|softpipe|lavapipe|software|basic render/i.test(r)) return 'WebGL por software';
    } catch (e) { return 'sin WebGL2'; }
    return '';
  }

  /* ───────────── Arranque ───────────── */
  var script = document.currentScript;
  var URL_MOTOR = new URL('agua3d/motor.js', (script && script.src) || location.href).href;

  function programar() {
    var empezar = function () {
      var motivo = precomprobar();
      if (motivo) { quedarseEnNivel1(motivo); return; }
      arrancar().catch(function (err) {
        if (depurar) console.warn('[agua3d] fallo, se queda el nivel 1:', err);
        quedarseEnNivel1('fallo: ' + (err && err.message ? err.message : err));
      });
    };
    var ocioso = window.requestIdleCallback
      ? function (f) { requestIdleCallback(f, { timeout: 1200 }); }
      : function (f) { setTimeout(f, 250); };
    if (document.readyState === 'complete') ocioso(empezar);
    else window.addEventListener('load', function () { ocioso(empezar); }, { once: true });
  }

  async function arrancar() {
    var N = await import('aqf3d');
    var cal = N.detectarCalidad();
    if (cal.nivel < 2) { quedarseEnNivel1('calidad ' + cal.nivel + ' (' + cal.motivos.join(', ') + ')'); return; }
    var M = await import(URL_MOTOR);
    var motor = await M.crearMotor({
      Agua: Agua, cal: cal, avisarListo: avisarListo, quedarseEnNivel1: quedarseEnNivel1, nota: nota, depurar: depurar
    });
    motor.relevar();
  }

  programar();
})();
