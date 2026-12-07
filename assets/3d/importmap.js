/* importmap.js — mapa de módulos 3D compartido por las propuestas 1, 3 y 5.
   Se carga como script clásico en <head>, ANTES de cualquier módulo o import():
     <script src="../assets/3d/importmap.js"></script>
   - Por http(s) (GitHub Pages o `python3 -m http.server`): librerías del propio sitio (vendor/),
     con versión fija y sin depender de un CDN.
   - Con doble clic (file://) Chrome no deja cargar módulos locales: se usan las mismas versiones
     desde jsDelivr. Los recursos (HDRI, texturas, modelos) no cargan en file://, así que cada
     escena debe tener su alternativa procedural.
   Versiones y licencias: vendor/versiones.json · three 0.187.0 (MIT) · postprocessing 6.39.6 (Zlib)
   · n8ao 2.1.1 (ISC/CC0). Para actualizarlas: tools/vendor.mjs. */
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
      'n8ao': base + 'n8ao/N8AO.min.js'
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
})();
