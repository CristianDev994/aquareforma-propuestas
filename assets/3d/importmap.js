/* importmap.js — mapa de módulos 3D compartido por las propuestas 1, 3 y 5.
   Se carga como script clásico en <head>, ANTES de cualquier módulo o import():
     <script src="../assets/3d/importmap.js"></script>
   - Por http(s) (GitHub Pages o `python3 -m http.server`): librerías del propio sitio (vendor/),
     con versión fija y sin depender de un CDN.
   - Con doble clic (file://) Chrome no deja cargar módulos locales: se usan las mismas versiones
     desde jsDelivr. Los recursos (HDRI, texturas, modelos) no cargan en file://, así que cada
     escena debe tener su alternativa procedural.
   Versiones y licencias: vendor/versiones.json · three 0.187.0 (MIT) · postprocessing 6.39.6 (Zlib)
   · n8ao 2.1.1 (ISC/CC0). Para actualizarlas: tools/vendor.mjs.
   - 'aqf3d' es el núcleo común (assets/3d/nucleo3d.js). Solo se mapea por http(s): con file:// la
     página mira window.AQF3D_RECURSOS y se queda en su respaldo.
   - window.AQF3D (con cualquier protocolo): aviso de «fotograma listo» para las capturas
     (tools/nube/esperar-3d.js). La escena llama a AQF3D.senalarListo(nombre, estado) (o a
     senalarListo() del núcleo), también cuando termina en su respaldo sin WebGL. */
(function () {
  var V = { three: '0.187.0', postprocessing: '6.39.6', n8ao: '2.1.1' };
  var actual = document.currentScript;
  var local = location.protocol === 'http:' || location.protocol === 'https:';
  var imports;
  if (local) {
    var base = new URL('../../vendor/', actual.src).href;
    imports = {
      'three': base + 'three/build/three.module.min.js',
      'three/addons/': base + 'three/examples/jsm/',
      'three/examples/jsm/': base + 'three/examples/jsm/',
      'postprocessing': base + 'postprocessing/postprocessing.min.js',
      'n8ao': base + 'n8ao/N8AO.min.js',
      'aqf3d': new URL('nucleo3d.js', actual.src).href
    };
  } else {
    var cdn = 'https://cdn.jsdelivr.net/npm/';
    imports = {
      'three': cdn + 'three@' + V.three + '/build/three.module.min.js',
      'three/addons/': cdn + 'three@' + V.three + '/examples/jsm/',
      'three/examples/jsm/': cdn + 'three@' + V.three + '/examples/jsm/',
      'postprocessing': cdn + 'postprocessing@' + V.postprocessing + '/build/index.js',
      'n8ao': cdn + 'n8ao@' + V.n8ao + '/dist/N8AO.js'
    };
  }
  var s = document.createElement('script');
  s.type = 'importmap';
  s.textContent = JSON.stringify({ imports: imports });
  actual.parentNode.insertBefore(s, actual.nextSibling);
  // Para las escenas: ¿se pueden cargar recursos del propio sitio (HDRI, texturas, GLB)?
  window.AQF3D_RECURSOS = local;
  window.AQF3D_VERSIONES = V;
  // Aviso de «listo»: listoPromesa se resuelve una sola vez con { nombre, estado } y además se emite
  // el evento 'aqf3d:listo' en window. Así la captura no espera en vano aunque llegue tarde.
  var A = window.AQF3D = window.AQF3D || {};
  if (!A.listoPromesa) {
    A.listoPromesa = new Promise(function (resolver) { A._resolverListo = resolver; });
    A.senalarListo = function (nombre, estado) {
      var detalle = { nombre: nombre, estado: estado };
      A.listo = true;
      A.nombre = nombre;
      A.estado = estado;
      A._resolverListo(detalle);
      window.dispatchEvent(new CustomEvent('aqf3d:listo', { detail: detalle }));
    };
  }
})();
