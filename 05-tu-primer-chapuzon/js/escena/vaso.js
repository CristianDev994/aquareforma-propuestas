/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · vaso.js
   Vaso (suelo y paredes con topología fija y posiciones vivas), peldaños, suelos con hueco
   (césped, pavimento, tierra de obra, trazo), coronación instanciada y focos LED.
   ========================================================================== */
import * as THREE from 'three';
import { profundidad } from './base.js';

export function crearVaso(S) {
  const { RBG, mat, matVaso, scene } = S;
  Object.assign(S, { actualizarMarco, actualizarRect, actualizarVaso, crearMarco });
  /* ------------------------------------------------------ geometría base */
  var Z_BORDE = 4.0;           // borde de la terraza (hacia el mar)
  var NX = 56, NZ = 14;

  function geoDinamica(n, indices) {
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(indices);
    return g;
  }
  /* Marco: rectángulo con hueco rectangular (4 bandas), normal hacia arriba */
  function crearMarco() {
    var idx = [];
    for (var q = 0; q < 4; q++) { var o = q * 4; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
    var g = geoDinamica(16, idx);
    var n = g.attributes.normal.array;
    for (var i = 0; i < 16; i++) n[i * 3 + 1] = 1;
    return g;
  }
  function ponerQuad(pos, uv, q, x0, z0, x1, z1, y, esc) {
    var o = q * 4, pts = [x0, z0, x0, z1, x1, z0, x1, z1];
    for (var k = 0; k < 4; k++) {
      pos[(o + k) * 3] = pts[k * 2]; pos[(o + k) * 3 + 1] = y; pos[(o + k) * 3 + 2] = pts[k * 2 + 1];
      uv[(o + k) * 2] = pts[k * 2] / esc; uv[(o + k) * 2 + 1] = pts[k * 2 + 1] / esc;
    }
  }
  function actualizarMarco(g, ex, ix, y, esc) { // ex/ix = [x0, z0, x1, z1]
    var pos = g.attributes.position.array, uv = g.attributes.uv.array;
    var iz0 = Math.max(ix[1], ex[1]), iz1 = Math.min(ix[3], ex[3]);
    ponerQuad(pos, uv, 0, ex[0], ex[1], ex[2], iz0, y, esc);
    ponerQuad(pos, uv, 1, ex[0], iz1, ex[2], ex[3], y, esc);
    ponerQuad(pos, uv, 2, ex[0], iz0, Math.max(ix[0], ex[0]), iz1, y, esc);
    ponerQuad(pos, uv, 3, Math.min(ix[2], ex[2]), iz0, ex[2], iz1, y, esc);
    g.attributes.position.needsUpdate = true; g.attributes.uv.needsUpdate = true;
    g.computeBoundingSphere();
  }
  function crearRect() { // rectángulo simple (1 quad)
    var g = geoDinamica(4, [0, 1, 2, 2, 1, 3]);
    var n = g.attributes.normal.array; for (var i = 0; i < 4; i++) n[i * 3 + 1] = 1;
    return g;
  }
  function actualizarRect(g, r, y, esc) {
    ponerQuad(g.attributes.position.array, g.attributes.uv.array, 0, r[0], r[1], r[2], r[3], y, esc);
    g.attributes.position.needsUpdate = true; g.attributes.uv.needsUpdate = true; g.computeBoundingSphere();
  }

  /* Vaso: suelo en rejilla + 4 paredes de NR filas (las filas intermedias dejan que la excavación salga
     irregular: materiales.js desplaza los vértices hasta que llega la gunita), topología fija y posiciones vivas */
  var NR = 7;
  var nSuelo = (NX + 1) * (NZ + 1), nParX = NR * (NX + 1), nParZ = NR * (NZ + 1);
  var oCerca = nSuelo, oLejos = oCerca + nParX, oIzq = oLejos + nParX, oDer = oIzq + nParZ;
  var geoVaso = (function () {
    var idx = [], i, j, r;
    for (i = 0; i < NX; i++) for (j = 0; j < NZ; j++) {
      var a = i * (NZ + 1) + j, b = a + 1, c = a + NZ + 1, d = c + 1;
      idx.push(a, b, c, c, b, d);
    }
    for (r = 0; r < NR - 1; r++) {
      for (i = 0; i < NX; i++) { var b0 = oCerca + r * (NX + 1) + i, t0 = b0 + NX + 1; idx.push(b0, b0 + 1, t0, t0, b0 + 1, t0 + 1); }
      for (i = 0; i < NX; i++) { var b1 = oLejos + r * (NX + 1) + i, t1 = b1 + NX + 1; idx.push(b1, t1, b1 + 1, t1, t1 + 1, b1 + 1); }
      for (j = 0; j < NZ; j++) { var b2 = oIzq + r * (NZ + 1) + j, t2 = b2 + NZ + 1; idx.push(b2, t2, b2 + 1, t2, t2 + 1, b2 + 1); }
      for (j = 0; j < NZ; j++) { var b3 = oDer + r * (NZ + 1) + j, t3 = b3 + NZ + 1; idx.push(b3, b3 + 1, t3, t3, b3 + 1, t3 + 1); }
    }
    return geoDinamica(oDer + nParZ, idx);
  })();
  // ronda 6 (CPU): la forma del vaso solo depende del diseño, no de la fase: con el scroll de la obra se rehacía
  // (posiciones y normales de unos 2000 vértices) en cada fotograma sin cambiar nada
  var claveVaso = '';
  function actualizarVaso(L, W, D, playa, topeLejos) {
    var clave = L + ',' + W + ',' + D + ',' + playa + ',' + topeLejos;
    if (clave === claveVaso) return;
    claveVaso = clave;
    var p = geoVaso.attributes.position.array, k = 0, i, j, r, x, a, y0;
    var x0 = -L / 2, z0 = -W / 2, tope = -0.02;
    var prof = new Float32Array(NX + 1);
    for (i = 0; i <= NX; i++) prof[i] = -profundidad(x0 + L * i / NX, L, D, playa);
    for (i = 0; i <= NX; i++) {
      x = x0 + L * i / NX;
      for (j = 0; j <= NZ; j++) { p[k++] = x; p[k++] = prof[i]; p[k++] = z0 + W * j / NZ; }
    }
    // filas de abajo (r = 0, en el fondo) arriba (r = NR - 1, en el borde)
    for (r = 0; r < NR; r++) { a = r / (NR - 1); for (i = 0; i <= NX; i++) { y0 = Math.min(prof[i], tope); p[k++] = x0 + L * i / NX; p[k++] = y0 + (tope - y0) * a; p[k++] = z0; } }
    for (r = 0; r < NR; r++) { a = r / (NR - 1); for (i = 0; i <= NX; i++) { y0 = Math.min(prof[i], topeLejos); p[k++] = x0 + L * i / NX; p[k++] = y0 + (topeLejos - y0) * a; p[k++] = -z0; } }
    for (r = 0; r < NR; r++) { a = r / (NR - 1); for (j = 0; j <= NZ; j++) { y0 = Math.min(prof[0], tope); p[k++] = x0; p[k++] = y0 + (tope - y0) * a; p[k++] = z0 + W * j / NZ; } }
    for (r = 0; r < NR; r++) { a = r / (NR - 1); for (j = 0; j <= NZ; j++) { y0 = Math.min(prof[NX], tope); p[k++] = -x0; p[k++] = y0 + (tope - y0) * a; p[k++] = z0 + W * j / NZ; } }
    geoVaso.attributes.position.needsUpdate = true;
    geoVaso.computeVertexNormals();
    geoVaso.computeBoundingSphere();
  }
  /* Perfil (z, y) con su normal, barrido a lo largo de x (−0,5..0,5) y con tapas planas en los extremos */
  function geoAlbardilla() {
    var A = 0.165, E = 0.025, rc = 0.025, rb = 0.006, perfil = [], i, a;
    function pon(z, y, nz, ny) { perfil.push([z, y, nz, ny]); }
    pon(-A + rb, -E, 0, -1); pon(A - rc, -E, 0, -1);
    for (i = 1; i <= 12; i++) { a = -Math.PI / 2 + Math.PI * i / 12; pon(A - rc + rc * Math.cos(a), rc * Math.sin(a), Math.cos(a), Math.sin(a)); }
    pon(-A + rb, E, 0, 1);
    for (i = 1; i <= 4; i++) { a = Math.PI / 2 + Math.PI / 2 * i / 4; pon(-A + rb + rb * Math.cos(a), E - rb + rb * Math.sin(a), Math.cos(a), Math.sin(a)); }
    pon(-A, -E + rb, -1, 0);
    for (i = 1; i < 4; i++) { a = Math.PI + Math.PI / 2 * i / 4; pon(-A + rb + rb * Math.cos(a), -E + rb + rb * Math.sin(a), Math.cos(a), Math.sin(a)); }
    var n = perfil.length, pos = [], nor = [], idx = [];
    for (i = 0; i < n; i++) {
      var p = perfil[i];
      pos.push(-0.5, p[1], p[0], 0.5, p[1], p[0]); nor.push(0, p[3], p[2], 0, p[3], p[2]);
    }
    for (i = 0; i < n; i++) { var j = (i + 1) % n, a0 = i * 2, b0 = j * 2; idx.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1); }
    var contorno = perfil.map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    var tris = THREE.ShapeUtils.triangulateShape(contorno, []);
    [-0.5, 0.5].forEach(function (x) {
      var o = pos.length / 3;
      perfil.forEach(function (p) { pos.push(x, p[1], p[0]); nor.push(Math.sign(x), 0, 0); });
      tris.forEach(function (t) {
        // componente x de la normal del triángulo (y, z del perfil): que mire hacia fuera de la pieza
        var p0 = perfil[t[0]], p1 = perfil[t[1]], p2 = perfil[t[2]];
        var nx = (p1[1] - p0[1]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[1] - p0[1]);
        if (nx * x > 0) idx.push(o + t[0], o + t[1], o + t[2]); else idx.push(o + t[0], o + t[2], o + t[1]);
      });
    });
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }
  var vaso = new THREE.Mesh(geoVaso, matVaso);
  vaso.frustumCulled = false; vaso.receiveShadow = true; vaso.castShadow = true;
  vaso.customDepthMaterial = S.matVasoSombra;   // la sombra sigue a la excavación (mismo desplazamiento)
  scene.add(vaso);

  /* Escalera de obra: 3 peldaños que suben desde el fondo */
  var peldanos = [0, 1, 2].map(function () {
    var m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matVaso);
    m.frustumCulled = false; scene.add(m); return m;
  });

  /* Suelo: césped con hueco, pavimento con hueco, tierra de obra y parche de césped */
  var cesped = new THREE.Mesh(crearMarco(), mat.cesped); cesped.receiveShadow = true; scene.add(cesped);
  var pavimento = new THREE.Mesh(crearMarco(), mat.suelo); pavimento.receiveShadow = true; scene.add(pavimento);
  var tierraObra = new THREE.Mesh(crearMarco(), mat.tierra); tierraObra.receiveShadow = true; scene.add(tierraObra);
  var parcheCesped = new THREE.Mesh(crearRect(), mat.cesped); parcheCesped.receiveShadow = true; scene.add(parcheCesped);
  var trazo = new THREE.Mesh(crearMarco(), mat.pintura); scene.add(trazo);

  /* Coronación (albardilla): piezas instanciadas de 33 × 5 cm con canto romo (media caña) hacia el agua
     (+z local; obra.js gira cada pieza para que mire al vaso) y la arista de atrás apenas redondeada */
  var MAX_PIEZAS = 96;
  var geoPieza = geoAlbardilla();
  var piezas = new THREE.InstancedMesh(geoPieza, mat.coronacion, MAX_PIEZAS);
  piezas.castShadow = true; piezas.receiveShadow = true; piezas.frustumCulled = false;
  piezas.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(piezas);
  var listaPiezas = []; // {x, z, len, rot}

  /* Focos LED en las paredes del vaso */
  var focos = [0, 1, 2, 3].map(function () { var m = new THREE.Mesh(new THREE.CircleGeometry(0.09, 20), mat.led); scene.add(m); return m; });
  Object.assign(S, { Z_BORDE, vaso, peldanos, cesped, pavimento, tierraObra, parcheCesped, trazo, MAX_PIEZAS, piezas, listaPiezas, focos });
}
