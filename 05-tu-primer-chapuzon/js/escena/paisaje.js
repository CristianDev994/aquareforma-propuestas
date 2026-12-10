/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · paisaje.js
   Terraza (muros y pretil), ladera hacia la costa con pinos, mar, sierras y casa encalada.
   ========================================================================== */
import * as THREE from 'three';
import { glsl } from 'aqf3d';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C, GLSL_COMUN, GLSL_NIEBLA_PARS, U_FAROLES, abollar, aleatorio, clamp, lerp, ruido2, suave } from './base.js';
import { crearFollaje, crearMatFollaje, variar } from './follaje.js';

export function crearPaisaje(S) {
  const { Z_BORDE, mat, scene, std } = S;
  /* Terraza: muro de contención, pretil con su albardilla (vuela 5 cm a cada lado: la raya de sombra que
     tienen todos los muros de verdad) y ladera. El muro lleva su propia cal (mat.muro: chorretones,
     mechinales y humedad al pie en la cara del mar). obra.js los dimensiona con el hueco del desbordante. */
  var muroIzq = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.muro);
  var muroCen = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.muro);
  var muroDer = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.muro);
  var pretilIzq = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.muro);
  var pretilDer = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.muro);
  /* Ronda 6: la cara de abajo de la albardilla, con las normales de las caras de los lados (un pelo hacia abajo). Desde
     «A ras de agua», el vuelo de 5 cm se ve de canto a 8 m: una tira de medio píxel, más oscura que el pretil (solo ve
     el suelo), que al rasterizarse salía a trazos bajo la albardilla, uno cada vez que la línea baja un píxel. Con la
     luz de la cara vertical, la tira se funde con el pretil; de cerca, el rincón lo oscurece la oclusión ambiental.
     Las normales van en el espacio de la caja (× 0,06 × 0,40 m en obra.js, escala no uniforme): (0; −0,1 · 0,06; ±0,40)
     sale en el mundo (0; −0,1; ±1); en el centro de la cara, que tapa el pretil, la mezcla da (0; −1; 0), nunca cero. */
  var geoAlb = new THREE.BoxGeometry(1, 1, 1), nAlb = geoAlb.attributes.normal, pAlb = geoAlb.attributes.position;
  for (var ia = 0; ia < nAlb.count; ia++) {
    if (nAlb.getY(ia) < -0.5) nAlb.setXYZ(ia, 0, -0.1 * 0.06, Math.sign(pAlb.getZ(ia)) * 0.4);
  }
  var albIzq = new THREE.Mesh(geoAlb, mat.revocoSombra);
  var albDer = new THREE.Mesh(geoAlb, mat.revocoSombra);
  [muroIzq, muroCen, muroDer, pretilIzq, pretilDer, albIzq, albDer].forEach(function (m) { m.castShadow = true; m.receiveShadow = true; scene.add(m); });
  /* Ronda 5: los mechinales (que mat.muro pinta cada 2,4 m a 2,3 m bajo la coronación, con su reguero) llevan su
     tubo de PVC, que asoma 7 cm de la cara del mar; de −36 a 36 m, lo que llega a verse */
  /* Ronda 6: el tubo con su grosor (pared por fuera, canto y hueco por dentro, que se oscurece hacia el fondo) y
     una sola cara. Antes era un cilindro abierto de doble cara: desde «Desde el mar» se veía su cara de dentro, en
     sombra y teñida del cielo, y cada mechinal salía como un cuadradito azul marino flotando junto al muro */
  (function () {
    var n = 31, RE = 0.055, RI = 0.045, LT = 0.09, SEG = 12;
    var pvc = C('#D2D1CA'), canto = C('#E2E1DA'), boca = C('#4A4843'), fondo = C('#0B0A09');
    var conColor = function (g, fn) {
      var p = g.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
      for (var i = 0; i < p.count; i++) { fn(col, p.getY(i)); c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      return g;
    };
    // (en el eje y; luego se gira para que salga hacia el mar, +z)
    var fuera = conColor(new THREE.CylinderGeometry(RE, RE, LT, SEG, 1, true), function (c) { c.copy(pvc); });
    // normales dobladas hacia el mar (el eje): el muro encalado de al lado le devuelve casi tanta luz como la que le
    // llega a él, y eso el entorno no lo pone; con la normal del cilindro, de canto salía casi negro
    var nf = fuera.attributes.normal, vn = new THREE.Vector3();
    for (var q = 0; q < nf.count; q++) { vn.set(nf.getX(q) * 0.3, 1, nf.getZ(q) * 0.3).normalize(); nf.setXYZ(q, vn.x, vn.y, vn.z); }
    var dentro = conColor(new THREE.CylinderGeometry(RI, RI, LT, SEG, 1, true), function (c, y) { c.copy(fondo).lerp(boca, Math.pow((y + LT / 2) / LT, 2)); });
    // la cara de dentro mira al eje: triángulos al revés y normales hacia dentro
    var ix = dentro.index.array;
    for (var k = 0; k < ix.length; k += 3) { var t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; }
    var nd = dentro.attributes.normal;
    for (var v = 0; v < nd.count; v++) nd.setXYZ(v, -nd.getX(v), -nd.getY(v), -nd.getZ(v));
    var aro = conColor(new THREE.RingGeometry(RI, RE, SEG, 1), function (c) { c.copy(canto); });
    aro.rotateX(-Math.PI / 2); aro.translate(0, LT / 2, 0);
    var tapa = conColor(new THREE.CircleGeometry(RI, SEG), function (c) { c.copy(fondo); });
    tapa.rotateX(-Math.PI / 2); tapa.translate(0, -LT / 2 + 0.01, 0);
    var tubo = mergeGeometries([fuera, dentro, aro, tapa].map(function (g) { return g.index ? g.toNonIndexed() : g; }));
    tubo.rotateX(Math.PI / 2);
    var mTubo = std({ vertexColors: true, roughness: 0.6 });
    var tubos = new THREE.InstancedMesh(tubo, mTubo, n), m4 = new THREE.Matrix4();
    for (var i = 0; i < n; i++) tubos.setMatrixAt(i, m4.makeTranslation((i - 15) * 2.4, -2.3, Z_BORDE + 0.3 + 0.025));
    // sin sombras: con 10 cm de diámetro, el mapa de sombras no los resuelve y se sombreaban a sí mismos (acné)
    tubos.castShadow = false; tubos.receiveShadow = false;
    S.tubosMechinal = tubos; scene.add(tubos);
  })();
  // perfil: cae deprisa junto al muro (oculto tras el pretil) y se tiende al llegar a la costa
  // Fuera de la finca (|x| > 150 m) no hay muro: el llano llega al borde y la ladera arranca a su altura, sin el
  // escalón de 3 m (ronda 3: a los lados del muro el suelo se acababa y se veía el vacío, el «fin del mundo»)
  var alturaLadera = function (x, zr) {
    var t = clamp((zr - 1.5) / 115, 0, 1);
    var y = -3.02 - 45 * (1 - (1 - t) * (1 - t)) + (ruido2(x * 0.018, zr * 0.03) - 0.5) * 6 * suave(4, 34, zr);
    return y + 2.97 * suave(122, 160, Math.abs(x)) * (1 - suave(0, 26, zr));
  };
  var geoLadera = new THREE.PlaneGeometry(6000, 260, 200, 60);
  geoLadera.rotateX(-Math.PI / 2);
  (function () {
    var p = geoLadera.attributes.position, cols = new Float32Array(p.count * 3), c = new THREE.Color();
    // ronda 5: el monte en verano, pajizo con manchas de pinar y matorral (antes, verde salvia: se leía como un
    // talud de césped junto al muro)
    var cMat = C('#A89D72'), cPino = C('#5E7452'), cSeco = C('#C9BC90'), cArena = C('#E4D8B4');
    for (var i = 0; i < p.count; i++) {
      // columnas más juntas cerca de la finca (~15 m junto a los extremos del muro) y más sueltas lejos (~48 m)
      var u = p.getX(i) / 3000, x = 3000 * Math.sign(u) * Math.pow(Math.abs(u), 1.6), zr = p.getZ(i) + 130;
      var y = alturaLadera(x, zr);
      p.setXYZ(i, x, y, zr + Z_BORDE + 0.28);
      var n1 = ruido2(x * 0.05 + 11, zr * 0.07), n2 = ruido2(x * 0.13 + 40, zr * 0.16 + 9);
      c.copy(cMat).lerp(cPino, suave(0.5, 0.74, n1) * 0.9).lerp(cSeco, suave(0.6, 0.84, n2) * 0.55);
      c.lerp(cArena, clamp((-39.2 - y) / 1.4, 0, 1));
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    geoLadera.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geoLadera.computeVertexNormals();
  })();
  /* Monte bajo pintado sobre la ladera (se ve desde arriba y desde el mar): matas de lentisco y coscoja
     (celdas de Worley de 1,6 m, no todas con mata) con su sombra hacia el mar, pasto seco entre ellas,
     claros y piedras sueltas. Multiplica el color por vértice (las manchas grandes de pinar y la arena de
     la orilla). De lejos, cuando una mata ocupa menos de dos píxeles, su tono medio (sin centelleo). */
  var matLadera = std({ vertexColors: true, roughness: 1 });
  matLadera.onBeforeCompile = function (sh) {
    sh.uniforms.uSol = S.U.uSol;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundoL;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundoL = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundoL; uniform vec3 uSol;\n' + glsl('hash', 'ruidoValor', 'celular'))
      .replace('#include <color_fragment>', ['#include <color_fragment>',
        '{ vec2 pL = vMundoL.xz; float pxL = length(fwidth(pL)) * 1.6;',
        '  float lejos = smoothstep(0.35, 1.1, pxL);',
        '  vec3 fL = vec3(0.9);',
        '  if (lejos < 0.999) {',
        '    float claro = smoothstep(0.3, 0.75, ruidoValor(pL / 7.0) * 0.7 + ruidoValor(pL / 2.3) * 0.3);',
        '    float borde = (ruidoValor(pL * 5.0) - 0.5) * 0.24 + (ruidoValor(pL * 13.0) - 0.5) * 0.14;',
        '    vec3 cel = celular(pL / 1.5 + (ruidoValor(pL * 0.9) - 0.5) * 0.4);',
        '    float umbral = 0.25 + 0.5 * claro, hay = step(umbral, cel.z), tam = 0.3 + 0.16 * fract(cel.z * 7.31);',
        '    float mata = (1.0 - smoothstep(tam - 0.14, tam + 0.1, cel.x + borde)) * hay;',
        // sombra de la mata en el suelo, al lado contrario del sol (ronda 3: iba siempre hacia el mar, fuera cual
        // fuese la hora, y se leía como una pegatina), más larga con el sol bajo y difusa
        '    vec2 pS = pL + uSol.xz / max(uSol.y, 0.22) * 0.32;',
        '    vec3 celS = celular(pS / 1.5 + (ruidoValor(pS * 0.9) - 0.5) * 0.4);',
        '    float tamS = 0.3 + 0.16 * fract(celS.z * 7.31);',
        '    float sombra = (1.0 - smoothstep(tamS - 0.12, tamS + 0.2, celS.x)) * step(umbral, celS.z) * (1.0 - mata) * smoothstep(-0.05, 0.15, uSol.y);',
        '    vec3 celP = celular(pL / 0.5); float piedra = (1.0 - smoothstep(0.09, 0.17, celP.x + borde * 0.5)) * step(0.88, celP.z) * (1.0 - mata);',
        // pasto seco: manchas y una trama fina de matas de hierba
        '    float seco = ruidoValor(pL * 0.8) * 0.5 + ruidoValor(pL * 3.1) * 0.3 + ruidoValor(pL * vec2(9.0, 23.0)) * 0.2;',
        '    vec3 d = mix(vec3(1.02, 0.98, 0.8), vec3(1.26, 1.17, 0.86), seco);',
        // ronda 5: de cerca (junto al muro, desde el mar), el grano de la hierba seca y la tierra entre las matas
        '    float grano = ruidoValor(pL * 37.0) * 0.55 + ruidoValor(pL * vec2(83.0, 131.0)) * 0.45;',
        '    d *= 1.0 + (grano - 0.5) * 0.32 * (1.0 - smoothstep(0.04, 0.3, pxL));',
        // la mata: más clara arriba (copa al sol) y oscura en el borde
        '    float copa = smoothstep(tam, 0.0, cel.x + borde * 0.5);',
        // hojas: grano fino de luz y sombra dentro de la copa, y tonos de lentisco (verde oscuro), coscoja (más
        // claro) y retama (oliva) según la celda
        '    float hoja = ruidoValor(pL * 9.0) * 0.6 + ruidoValor(pL * 23.0) * 0.4;',
        '    vec3 verde = mix(mix(vec3(0.27, 0.36, 0.2), vec3(0.42, 0.5, 0.28), fract(cel.z * 3.7)), vec3(0.5, 0.5, 0.3), step(0.8, fract(cel.z * 5.3)) * 0.6);',
        // menos contraste con el pasto (el lentisco no es negro): copa clara al sol y el borde, sin línea oscura
        '    verde *= mix(0.86, 1.24, copa) * (0.82 + 0.36 * hoja) * 1.18;',
        '    d *= 1.0 - 0.36 * sombra;',
        '    d = mix(d, verde, mata);',
        '    d = mix(d, vec3(1.4, 1.36, 1.28) * (0.8 + 0.3 * ruidoValor(pL * 11.0)), piedra);',
        '    fL = mix(d, fL, lejos);',
        '  }',
        '  diffuseColor.rgb *= fL; }'].join('\n'));
  };
  matLadera.customProgramCacheKey = function () { return 'aqf-ladera-4'; };
  var laderaMar = new THREE.Mesh(geoLadera, matLadera);
  // con descarte por el frustum (la geometría no se desplaza en el shader): de espaldas al mar no se pinta
  laderaMar.geometry.computeBoundingSphere();
  scene.add(laderaMar);
  /* Pinares de pino piñonero ladera abajo, en rodales (como crecen en la costa, no sueltos): tronco desnudo algo
     inclinado, dos o tres brazos y la copa en parasol. Ronda 3: la copa eran cinco icosaedros abollados (setas
     de plastilina); ahora son 10-12 matas de acículas (las hojas de follaje.js, de 0,6-0,9 m: a 30-90 m se leen
     como penachos) sobre su núcleo oscuro, separadas lo justo para que entre ellas se vea el cielo. Dos
     variantes, tamaño e inclinación al azar, más azuladas a lo lejos y una sombra de contacto bajo cada copa
     (fuera del mapa de sombras del jardín, flotaban). Instanciados: cinco llamadas de dibujo para los 72. */
  var kPin = S.calidad.movil || S.nivel < 2 ? 0.55 : 1;
  function geoTroncoPino(semilla) {
    var piezas = [], rr = aleatorio(semilla);
    function teñir(g, hex) {
      if (g.attributes.uv) g.deleteAttribute('uv');
      var c = C(hex), q = g.attributes.position, col = new Float32Array(q.count * 3);
      for (var i = 0; i < q.count; i++) { var k = 0.78 + 0.22 * clamp(q.getY(i) / 8, 0, 1); col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return g;
    }
    // ronda 6: corteza más clara (las placas del piñonero son pardo rojizas): a contraluz y bajo la copa salía negra
    piezas.push(teñir(new THREE.CylinderGeometry(0.2, 0.34, 7.4, 6, 1, true).translate(0, 3.7, 0).rotateZ(0.07), '#927663'));
    [[0.9, 2.2, 0.3], [-0.6, 1.8, 2.4], [0.1, 1.9, 4.3]].forEach(function (b) {
      var a = b[2] + (rr() - 0.5) * 0.7;
      piezas.push(teñir(new THREE.CylinderGeometry(0.09, 0.15, b[1], 5, 1, true).translate(0, b[1] / 2, 0).rotateZ(b[0] * 0.55).rotateY(a).translate(0.26, 6.6, 0), '#927663'));
    });
    return mergeGeometries(piezas);
  }
  function geoCopaPino(semilla) {
    var F = crearFollaje(semilla), rr = F.rnd, cx = 0.35, masas = [[cx, 8.2, 0, 1.55]];
    for (var i = 0; i < 6; i++) { var a = i * 1.047 + rr() * 0.5, d = 2.1 + rr() * 0.8; masas.push([cx + Math.cos(a) * d, 7.8 + rr() * 0.45, Math.sin(a) * d, 1.2 + rr() * 0.35]); }
    for (var j = 0; j < 5; j++) {
      var a2 = j * 1.257 + 0.6 + rr() * 0.4, d2 = 3.5 + rr() * 0.8;
      if (rr() < 0.3) continue;   // huecos en el borde: la silueta no es un círculo
      masas.push([cx + Math.cos(a2) * d2, 7.45 + rr() * 0.4, Math.sin(a2) * d2, 0.95 + rr() * 0.3]);
    }
    var nucleo = C('#2B3B25');
    masas.forEach(function (m) {
      var rad = new THREE.Vector3(m[3], m[3] * (0.45 + rr() * 0.1), m[3] * (0.88 + rr() * 0.24)), c = new THREE.Vector3(m[0], m[1], m[2]);
      F.nucleo({ centro: c, radios: rad.clone().multiplyScalar(0.64), c: nucleo, segs: 7 });
      F.hojas({ centro: c, radios: rad, n: Math.round(72 * kPin * m[3]), largo: 0.8, ancho: 0.22, caida: 0.08, arriba: 0.5, hondo: 0.3, bultos: 0.45, haciaFuera: 0.55,
        color: function (r2, R) { return variar(R.y > 0.25 ? '#5E7A49' : '#45603A', r2, 0.22, 0.05); } });
    });
    return F.geometria();
  }
  var rodales = [[-210, 34], [-140, 58], [-75, 30], [-20, 66], [40, 40], [95, 74], [150, 36], [215, 60], [270, 44]];
  var N_PINOS = 72, rPin = aleatorio(83), tonosPino = ['#EEF2E6', '#FFFFFF', '#E2EAD6'].map(function (h) { return C(h); });
  var lejosPino = C('#AFC0C8'), matTroncoL = std({ color: '#FFFFFF', roughness: 0.95, vertexColors: true });
  var matCopaL = crearMatFollaje(S, { rugosidad: 0.9, clave: 'pinoL' });
  var geoSombraL = (function () {
    var g = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), q = g.attributes.position, col = new Float32Array(q.count * 4);
    for (var i = 0; i < q.count; i++) { var r2 = Math.min(1, q.getX(i) * q.getX(i) + q.getZ(i) * q.getZ(i)); col.set([0.05, 0.07, 0.04, 0.42 * (1 - r2) * (1 - r2)], i * 4); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
    if (g.attributes.uv) g.deleteAttribute('uv');
    return g;
  })();
  var matSombraL = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  var pinos = new THREE.Group();
  (function () {
    var datos = [[], []];
    for (var i = 0; i < N_PINOS; i++) {
      var r = rodales[i % rodales.length], a = rPin() * 6.283, d = 4 + rPin() * 13;
      var x = r[0] + Math.cos(a) * d * 1.4, zr = r[1] + Math.sin(a) * d * 0.8, e = 0.72 + rPin() * 0.5;
      datos[i % 2].push({ x: x, zr: zr, e: e, sy: 0.88 + rPin() * 0.24, giro: rPin() * 6.283, incl: (rPin() - 0.5) * 0.12, tono: i % 3 });
    }
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), s = new THREE.Vector3(), pp = new THREE.Vector3(), nn = new THREE.Vector3();
    var ey = new THREE.Vector3(0, 1, 0), ex = new THREE.Vector3(1, 0, 0), col = new THREE.Color();
    var sombras = new THREE.InstancedMesh(geoSombraL, matSombraL, N_PINOS), k = 0;
    datos.forEach(function (lista, v) {
      var troncos = new THREE.InstancedMesh(geoTroncoPino(84 + v), matTroncoL, lista.length);
      var copas = new THREE.InstancedMesh(geoCopaPino(84 + v * 7), matCopaL, lista.length);
      lista.forEach(function (P, j) {
        var y = alturaLadera(P.x, P.zr), z = P.zr + Z_BORDE + 0.28;
        q.setFromAxisAngle(ey, P.giro); q2.setFromAxisAngle(ex, P.incl); q.multiply(q2);
        s.set(P.e, P.e * P.sy, P.e); pp.set(P.x, y - 0.3, z);
        m.compose(pp, q, s); troncos.setMatrixAt(j, m); copas.setMatrixAt(j, m);
        // más lejos de la finca, más azulado y gris (perspectiva aérea, antes de la niebla)
        var lej = clamp((P.zr - 30) / 60, 0, 1) * 0.28 + clamp(Math.abs(P.x) / 300, 0, 1) * 0.14;
        copas.setColorAt(j, col.copy(tonosPino[P.tono]).lerp(lejosPino, lej));
        troncos.setColorAt(j, col.copy(tonosPino[P.tono]).lerp(lejosPino, lej));
        // sombra de contacto: un disco que sigue la pendiente, del tamaño de la copa
        var dx = alturaLadera(P.x + 1, P.zr) - alturaLadera(P.x - 1, P.zr), dz = alturaLadera(P.x, P.zr + 1) - alturaLadera(P.x, P.zr - 1);
        nn.set(-dx / 2, 1, -dz / 2).normalize(); q.setFromUnitVectors(ey, nn);
        s.set(4.3 * P.e, 1, 4.0 * P.e); pp.set(P.x + 0.3 * P.e, y + 0.06, z);
        sombras.setMatrixAt(k++, m.compose(pp, q, s));
      });
      [troncos, copas].forEach(function (o) { o.computeBoundingSphere(); pinos.add(o); });
    });
    sombras.computeBoundingSphere();
    pinos.add(sombras);
  })();
  scene.add(pinos);
  var mar = new THREE.Mesh(new THREE.PlaneGeometry(9000, 6000), mat.mar);
  mar.rotation.x = -Math.PI / 2; mar.position.set(0, -42, 3030);
  scene.add(mar);
  /* Sierras y cabos: siluetas de cresta con ruido; la niebla las aclara con la distancia */
  var matSierra = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide });
  // relieve pintado: barrancos (vetas verticales), manchas de monte y crestas más claras, con luz de verdad:
  // la cara del monte (que mira a la finca y se tumba unos 35°) lleva una normal de relieve de ruido (lomas de
  // unos 120 m y barrancos) y el sol la ilumina por laderas: con el sol bajo y de lado, unas al sol y cálidas y
  // otras en sombra y frías (antes, una silueta plana). La perspectiva aérea la pone la calima por altura.
  matSierra.onBeforeCompile = function (sh) {
    sh.uniforms.uNieblaAnillo = S.U.uNieblaAnillo; sh.uniforms.uAnilloOn = S.U.uAnilloOn; sh.uniforms.uSol = S.U.uSol;
    // aS: metros a lo largo de la sierra (las de tierra adentro van en arco: la x del mundo se repetiría)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aS; varying vec3 vMundoQ; varying float vS; varying vec3 vNorQ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundoQ = (modelMatrix * vec4(transformed, 1.0)).xyz; vS = aS; vNorQ = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSol; varying vec3 vMundoQ; varying float vS; varying vec3 vNorQ;\n' + GLSL_NIEBLA_PARS + GLSL_COMUN)
      .replace('#include <color_fragment>', ['#include <color_fragment>',
        '{ vec2 q = vec2(vS, vMundoQ.y);',
        // barrancos que serpentean y se tuercen al bajar (antes, vetas rectas de arriba abajo: se leían como los
        // pliegues de una cortina), más cortos en altura, y estratos de roca casi horizontales
        '  float meandro = (ruido(vec2(q.x / 260.0, q.y / 140.0)) - 0.5) * 80.0 + (ruido(vec2(q.x / 90.0, q.y / 55.0)) - 0.5) * 22.0;',
        '  vec2 qb = vec2(q.x + meandro + q.y * 0.35 * (ruido(vec2(q.x / 700.0, 2.0)) - 0.5), q.y);',
        '  float barranco = ruido(vec2(qb.x / 38.0, qb.y / 130.0)) * 0.55 + ruido(vec2(qb.x / 15.0, qb.y / 60.0)) * 0.45;',
        '  float estrato = ruido(vec2(q.x / 420.0, q.y / 16.0 + ruido(vec2(q.x / 150.0, 4.0)) * 3.0));',
        '  float monte = ruido(q / 60.0 + 3.7) * 0.6 + ruido(q / 22.0 + 1.1) * 0.4;',
        // relieve: pendiente a lo largo de la sierra (lomas de 120 m y barrancos de 38 m) y en altura
        // ronda 3: el monte tiene relieve de verdad (espolones y vaguadas en la malla, crearSierra); aquí solo se
        // le añaden los barrancos finos a la normal de la malla
        '  float bA = ruido(vec2((qb.x + 3.0) / 38.0, qb.y / 130.0)), bB = ruido(vec2((qb.x - 3.0) / 38.0, qb.y / 130.0));',
        '  vec3 nG = normalize(vNorQ), tS = normalize(cross(nG, vec3(0.0, 1.0, 0.0)) + vec3(1e-4, 0.0, 0.0));',
        '  vec3 nR = normalize(nG + tS * (bA - bB) * 2.2);',
        '  float sol = max(dot(nR, normalize(uSol)), 0.0) * smoothstep(-0.02, 0.06, uSol.y);',
        '  vec3 luz = mix(vec3(0.82, 0.9, 1.06), vec3(1.0), sol) * (0.5 + 0.12 * nR.y) + vec3(1.12, 1.0, 0.84) * 0.95 * sol;',
        // cubierta según la pendiente y la altura: pinar en las laderas medias (oscuro), roquedo calizo en lo empinado
        // y en las cumbres (gris ocre), matorral y pasto al pie
        '  float pendQ = 1.0 - nG.y, hQ = vMundoQ.y;',
        '  vec3 cub = mix(vec3(0.62, 0.6, 0.42), vec3(0.36, 0.43, 0.3), smoothstep(30.0, 140.0, hQ) * (0.55 + 0.45 * monte));',
        '  cub = mix(cub, vec3(0.74, 0.71, 0.64) * (0.9 + 0.2 * estrato), clamp(smoothstep(0.42, 0.7, pendQ) + smoothstep(380.0, 560.0, hQ) * 0.6, 0.0, 1.0));',
        '  diffuseColor.rgb *= cub * 1.35 * (0.82 + 0.26 * barranco) * (0.95 + 0.1 * estrato) * luz; }'].join('\n'))
      // calima por altura: la niebla común (lineal de 140 a 2600 m) dejaba los cabos de 2,5 km como una silueta
      // plana; aquí pesa algo menos y es más espesa al pie que en la cresta (se lee el relieve). Sin llegar al
      // tono del cielo: con 0,95 al pie la sierra se leía como un velo pálido y translúcido, no como monte
      .replace('#include <fog_fragment>', ['#ifdef USE_FOG',
        '  float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);',
        '  float hRel = clamp((vMundoQ.y + 42.0) / 380.0, 0.0, 1.0);',
        '  fogFactor *= mix(0.66, 0.44, sqrt(hRel));',
        '  gl_FragColor.rgb = mix(gl_FragColor.rgb, nieblaRumbo(vMundoQ, fogColor), fogFactor);',
        '#endif'].join('\n'));
  };
  matSierra.customProgramCacheKey = function () { return 'aqf-sierra-8'; };
  /* Sierra: tira vertical con la cresta de ruido. traza(t) da el punto (x, z) del pie a lo largo de t (0..1):
     una recta a lo largo de la costa o un arco alrededor de la finca (las de tierra adentro: así ningún
     extremo queda a la vista desde el vaso; antes acababan en un corte vertical en pleno chapuzón) */
  function crearSierra(traza, largo, base, alto, semilla, colCresta, colPie, perfil, seg) {
    var r = aleatorio(semilla), N = 48, v = [], i;
    for (i = 0; i <= N + 1; i++) v.push(r());
    var n1 = function (t, f, o) { var x = (t * f + o) % N, j = Math.floor(x), k = x - j; k = k * k * (3 - 2 * k); return v[j] * (1 - k) + v[j + 1] * k; };
    seg = seg || 360;
    /* Ronda 3: una banda de monte con relieve, no una tira vertical (a ras de agua se leía como un cartón): desde
       la cresta (sobre la traza) la ladera baja hacia la finca a lo largo de «ancho» metros, con espolones y
       vaguadas que bajan por ella (ruido de crestas: 1 − |2n − 1|) y una vertiente de espaldas que cierra la
       silueta. Normales de la malla: el sol ilumina unas laderas y deja otras en sombra. El ruido de crestas es el
       «ridged multifractal» de F. Kenton Musgrave (en Ebert et al., «Texturing and Modeling: A Procedural
       Approach»): técnica publicada, código propio. */
    var ancho = Math.min(alto * 1.9, 1100), FD = 16, FT = 3, filas = FD + FT;
    var pos = [], col = [], idx = [], ss = [], cA = C(colCresta), cB = C(colPie), q = { x: 0, z: 0 }, c = new THREE.Color();
    var cresta = [];
    for (var s0 = 0; s0 <= seg; s0++) {
      var t0 = s0 / seg;
      cresta.push(alto * (0.5 * n1(t0, 4, 0) + 0.28 * n1(t0, 11, 7) + 0.16 * n1(t0, 29, 19) + 0.04 * n1(t0, 67, 31) + 0.02 * n1(t0, 151, 5)) * (perfil ? perfil(t0) : 1));
    }
    for (var s = 0; s <= seg; s++) {
      var t = s / seg, h = cresta[s];
      traza(t, q);
      var nx = -q.x, nz = -q.z, nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;   // hacia la finca
      for (var f = 0; f <= filas; f++) {
        // f < FT: vertiente de espaldas (cae deprisa); f ≥ FT: ladera de cara, de la cresta (u = 0) al pie (u = 1)
        var u, d, y;
        if (f < FT) {
          var b = (FT - f) / FT;
          d = -ancho * 0.22 * b; y = base + h * (1 - b * b) - 40 * b;
        } else {
          u = (f - FT) / FD;
          d = ancho * u;
          // espolones: crestas que bajan por la ladera (varían a lo largo de la sierra), más marcados a media ladera
          var ruta = t * largo / 90 + u * 0.9;
          var espolon = 1 - Math.abs(2 * ruido2(ruta, semilla * 3.1 + u * 0.6) - 1);
          var espolon2 = 1 - Math.abs(2 * ruido2(ruta * 2.7 + 5, semilla + u * 1.7) - 1);
          var forma = Math.pow(1 - u, 1.35);
          y = base + h * forma + h * Math.sin(Math.PI * Math.min(u * 1.15, 1)) * (0.2 * (espolon - 0.5) + 0.08 * (espolon2 - 0.5)) * suave(0, 0.08, h / alto);
          y += (ruido2(t * largo / 31, u * 7 + semilla) - 0.5) * 10 * (1 - u);
        }
        pos.push(q.x + nx * d, y, q.z + nz * d);
        var kc = clamp((y - base) / Math.max(alto * 0.8, 1), 0, 1);
        c.copy(cB).lerp(cA, kc);
        col.push(c.r, c.g, c.b);
        ss.push(t * largo);
      }
      if (s < seg) {
        var a0 = s * (filas + 1), a1 = (s + 1) * (filas + 1);
        for (var g = 0; g < filas; g++) idx.push(a0 + g, a0 + g + 1, a1 + g, a1 + g, a0 + g + 1, a1 + g + 1);
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aS', new THREE.Float32BufferAttribute(ss, 1));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // (las normales, hacia arriba: si la traza va al revés, se dan la vuelta)
    var nrm = geo.attributes.normal, arriba = 0;
    for (i = 0; i < nrm.count; i++) arriba += nrm.getY(i);
    if (arriba < 0) { for (i = 0; i < nrm.count; i++) nrm.setXYZ(i, -nrm.getX(i), -nrm.getY(i), -nrm.getZ(i)); }
    // con descarte por el frustum: cada arco cubre unos 60-100°, y la cámara reflejada y la principal pintaban
    // también los que quedan a la espalda (0,8 ms de los 4,9 desde el mar, revisión de la ronda 2)
    var m = new THREE.Mesh(geo, matSierra); geo.computeBoundingSphere();
    scene.add(m);
    return m;
  }
  // la costa sigue hacia levante: un cabo largo que baja al mar
  function recta(x0, x1, z) { return function (t, q) { q.x = lerp(x0, x1, t); q.z = z; }; }
  function arco(R, a0, a1) { return function (t, q) { var a = lerp(a0, a1, t) * Math.PI / 180; q.x = R * Math.cos(a); q.z = R * Math.sin(a); }; }
  // los extremos lejanos bajan al mar en una ladera larga (acababan en un tajo vertical a plena vista)
  // ronda 4: los dos cabos más a los lados (empezaban a 700 y −1100 m): delante queda mar abierto hasta el horizonte
  // y la costa se ve a los lados, en vez de una sierra que cerraba el mar como un lago
  crearSierra(recta(1900, 5600, 2500), 3700, -42, 340, 5, '#7F989A', '#A9C2C6', function (t) { return suave(0, 0.3, t) * (0.5 + 0.5 * t) * suave(1, 0.8, t); });
  crearSierra(recta(-5600, -2300, 2900), 3300, -42, 260, 8, '#86A0A3', '#AFC6CA', function (t) { return suave(1, 0.62, t) * (0.55 + 0.45 * (1 - t)) * suave(0, 0.22, t); });
  /* Tierra adentro (se ve desde el mar): lomas que suben hacia las sierras con su mosaico de cultivos
     (secano, olivares en marco de 7 m, tierra arada, regadío) y monte bajo en las laderas empinadas;
     cortijos y casas encaladas sueltos. Antes, un plano verde liso hasta la sierra. */
  function alturaCampo(x, z) {
    var d = Math.max(0, -z - 170);
    var n = ruido2(x / 520 + 3.1, z / 520) * 0.6 + ruido2(x / 210 + 7.7, z / 210 + 1.3) * 0.3 + ruido2(x / 90, z / 90 + 5) * 0.1;
    return -0.05 + suave(0, 1500, d) * (20 + 170 * n) + suave(0, 400, d) * 5 * (ruido2(x / 60, z / 60) - 0.5);
  }
  var geoCampo = new THREE.PlaneGeometry(6000, 3000, 240, 120);
  geoCampo.rotateX(-Math.PI / 2); geoCampo.translate(0, 0, -1660);
  (function () {
    var p = geoCampo.attributes.position;
    for (var i = 0; i < p.count; i++) p.setY(i, alturaCampo(p.getX(i), p.getZ(i)));
    geoCampo.computeVertexNormals();
  })();
  var matCampo = std({ color: '#FFFFFF', roughness: 1 });
  matCampo.onBeforeCompile = function (sh) {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundoK; varying vec3 vNorK;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundoK = (modelMatrix * vec4(transformed, 1.0)).xyz; vNorK = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundoK; varying vec3 vNorK;\n' + GLSL_COMUN)
      .replace('#include <map_fragment>', ['#include <map_fragment>',
        '{ vec2 pK = vMundoK.xz; float pxK = max(length(fwidth(pK)), 1e-3);',
        '  vec2 qK = pK + 70.0 * vec2(ruido(pK / 420.0), ruido(pK / 420.0 + 7.3)) - 35.0;',
        '  vec2 tamK = vec2(190.0, 130.0); ivec2 celda = ivec2(floor(qK / tamK)); float tipo = azarCelda(celda);',
        '  vec3 SECANO = vec3(0.42, 0.36, 0.17), TIERRA = vec3(0.36, 0.25, 0.14), OLIVO = vec3(0.12, 0.15, 0.08), ARADO = vec3(0.3, 0.19, 0.1), VERDE = vec3(0.13, 0.19, 0.07), MONTE = vec3(0.09, 0.12, 0.06);',
        '  vec3 cK;',
        '  if (tipo < 0.3) cK = SECANO * (0.9 + 0.2 * azarCelda(celda + ivec2(7, 3)));',
        '  else if (tipo < 0.64) {',
        // olivar: copas en marco de 7 m; a lo lejos (copas de menos de 2 píxeles), su color medio
        '    vec2 g = pK / 7.0, gi = floor(g), gf = fract(g) - 0.5 - (azar2(gi) - 0.5) * 0.3;',
        '    float copa = 1.0 - smoothstep(0.2, 0.33, length(gf)), vis = 1.0 - smoothstep(1.2, 3.0, pxK / 7.0 * 6.0);',
        '    cK = mix(mix(TIERRA, OLIVO, 0.32), mix(TIERRA, OLIVO, copa), vis);',
        '  } else if (tipo < 0.8) cK = ARADO * (0.9 + 0.2 * azarCelda(celda + ivec2(1, 9)));',
        '  else cK = VERDE;',
        // monte bajo en las pendientes, más arriba y lejos; lindes algo más oscuras
        '  float pend = 1.0 - normalize(vNorK).y;',
        '  cK = mix(cK, MONTE, clamp(smoothstep(0.08, 0.22, pend) + smoothstep(1400.0, 2600.0, -pK.y) * 0.5, 0.0, 0.85));',
        '  vec2 fq = fract(qK / tamK); float borde = min(min(fq.x, 1.0 - fq.x) * tamK.x, min(fq.y, 1.0 - fq.y) * tamK.y);',
        // menos contraste entre parcelas (de lejos se leía como un camuflaje): todas tiran al ocre del verano
        '  cK = mix(vec3(0.27, 0.22, 0.12), cK, 0.6);',
        '  cK *= mix(0.88, 1.0, smoothstep(0.0, 3.0 + pxK, borde));',
        '  cK *= 0.88 + 0.24 * ruido(pK / 33.0);',
        // junto a la finca, el prado seco en que acaba el césped (cesped.js), y el mosaico de cultivos a partir de
        // unos 150 m del borde (antes, la mezcla iba al revés: el mosaico pegado al césped y el prado lejos)
        '  cK = mix(cK, vec3(0.23, 0.2, 0.08) * (0.9 + 0.2 * ruido(pK / 9.0)), smoothstep(-320.0, -190.0, pK.y + 40.0 * (ruido(pK / 70.0) - 0.5)));',
        '  diffuseColor.rgb = cK; }'].join('\n'));
  };
  matCampo.customProgramCacheKey = function () { return 'aqf-campo-2'; };
  var campo = new THREE.Mesh(geoCampo, matCampo);
  campo.receiveShadow = false; campo.frustumCulled = false;
  campo.layers.set(1);   // fuera del reflejo plano: a cientos de metros y a ras del horizonte, el pretil lo tapa
  scene.add(campo);
  /* A los dos lados de la finca, el mismo prado seco hasta el borde de la costa (el césped acaba en |x| = 150 y
     el campo empezaba 160 m tierra adentro: entre los dos, nada). Filas más juntas junto al borde, donde el
     terreno baja a encontrarse con la ladera (alturaLadera, sin escalón fuera de la finca). */
  var zFin = Z_BORDE + 0.28;
  [-1, 1].forEach(function (lado) {
    var g = new THREE.PlaneGeometry(1, 1, 114, 12); g.rotateX(-Math.PI / 2);
    var p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      // x y z crecen con los de la malla (si no, los triángulos quedan del revés): filas densas junto al borde
      var u = p.getX(i) + 0.5, v = p.getZ(i) + 0.5;
      var x = lado > 0 ? 150 + 2850 * u : -3000 + 2850 * u, z = -160 + (zFin + 160) * (1 - Math.pow(1 - v, 1.8));
      var y = lerp(alturaCampo(x, z), alturaLadera(x, 0), suave(zFin - 5, zFin, z));
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    var franja = new THREE.Mesh(g, matCampo);
    franja.receiveShadow = false; franja.frustumCulled = false; franja.layers.set(1);
    scene.add(franja);
  });
  /* Casas encaladas y cortijos sueltos por las lomas (instancias: paredes y tejados de teja) */
  (function () {
    var N = 70, r = aleatorio(97);
    var cuerpo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    var tejado = new THREE.ConeGeometry(0.74, 0.38, 4, 1).rotateY(Math.PI / 4).translate(0, 1.19, 0);
    var matP = std({ color: '#EDE8DF', roughness: 0.9 });
    // asentadas: el pie de la pared, más oscuro (sombra de contacto y salpicaduras de tierra), para que no floten
    matP.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSobreSuelo;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSobreSuelo = (instanceMatrix * vec4(transformed, 1.0)).y - (instanceMatrix[3].y + 3.3);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSobreSuelo;')
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(0.45, 1.0, smoothstep(-0.4, 1.6, vSobreSuelo));');
    };
    matP.customProgramCacheKey = function () { return 'aqf-cortijo-1'; };
    var mP = new THREE.InstancedMesh(cuerpo, matP, N);
    var mT = new THREE.InstancedMesh(tejado, std({ color: '#A85E45', roughness: 0.85 }), N);
    // arboleda de cada cortijo (algarrobos, olivos, eucaliptos): masas oscuras que lo asientan en la loma
    var NA = N * 3, mA = new THREE.InstancedMesh(abollar(new THREE.IcosahedronGeometry(1, 1), 0.25, 98), std({ color: '#FFFFFF', roughness: 1 }), NA);
    var tonosA = ['#3F5233', '#4A5C38', '#55653D'].map(function (h) { return C(h); });
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pp = new THREE.Vector3(), ey = new THREE.Vector3(0, 1, 0);
    var n = 0, na = 0;
    for (var i = 0; i < 400 && n < N; i++) {
      var x = (r() - 0.5) * 3200, z = -230 - Math.pow(r(), 1.4) * 1500;
      if (Math.abs(x) < 160 && z > -330) continue;
      var y = alturaCampo(x, z), w = 8 + r() * 7, d = 7 + r() * 5, h = r() < 0.4 ? 6 : 3.6;
      q.setFromAxisAngle(ey, r() * 6.28);
      // el tejado a su altura; las paredes bajan 3 m bajo tierra (en ladera no queda el cubo en el aire)
      sc.set(w, h, d); pp.set(x, y - 0.3, z); m.compose(pp, q, sc); mT.setMatrixAt(n, m);
      sc.set(w, h + 3, d); pp.set(x, y - 3.3, z); m.compose(pp, q, sc); mP.setMatrixAt(n, m);
      n++;
      for (var k = 0; k < 3 && na < NA; k++) {
        var a = r() * 6.28, dd = 9 + r() * 9, e = 2.6 + r() * 2.2, xa = x + Math.cos(a) * dd, za = z + Math.sin(a) * dd;
        q.setFromAxisAngle(ey, r() * 6.28); sc.set(e * 1.15, e * 0.85, e); pp.set(xa, alturaCampo(xa, za) + e * 0.6, za);
        m.compose(pp, q, sc); mA.setMatrixAt(na, m); mA.setColorAt(na, tonosA[na % 3]); na++;
      }
    }
    mP.count = mT.count = n; mA.count = na;
    [mP, mT, mA].forEach(function (o) { o.frustumCulled = false; o.layers.set(1); scene.add(o); });   // fuera del reflejo plano (a cientos de metros no se verían)
  })();
  // tierra adentro, en arco alrededor de la finca y bajando a la costa por los dos lados; el pie, del tono del
  // monte (con el pie claro, la niebla las dejaba del color del cielo, como un velo)
  var bajaA = function (t) { return suave(0, 0.13, t) * suave(1, 0.87, t); };
  crearSierra(arco(1050, -170, -10), 2930, 0, 240, 13, '#738F72', '#6D8769', bajaA, 420);
  crearSierra(arco(2050, -174, -6), 6010, -10, 640, 21, '#8DA3AE', '#8299A3', bajaA, 560);

  /* Casa encalada con pérgola. Las fachadas al mar son losas con los huecos recortados (la ventana queda
     metida 17 cm, con su sombra), vidrio oscuro que refleja el cielo y carpintería de aluminio con montantes;
     pérgola de madera de vigas finas. Coordenadas locales (la casa se gira y se coloca abajo). */
  var casa = new THREE.Group(); scene.add(casa);
  (function () {
    var matCarp = std({ color: '#3B4044', roughness: 0.45, metalness: 0.6 });
    function caja(w, h, d, m, x, y, z) { var o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; casa.add(o); return o; }
    // fachada en el plano x = x0 (mira a −x) de ancho z0..z1 y alto y0..y1 con huecos [z0, z1, y0, y1]
    function fachada(x0, z0, z1, y0, y1, huecos, grosor) {
      var sh = new THREE.Shape();
      sh.moveTo(z0, y0); sh.lineTo(z1, y0); sh.lineTo(z1, y1); sh.lineTo(z0, y1); sh.lineTo(z0, y0);
      huecos.forEach(function (h) {
        var p = new THREE.Path(); p.moveTo(h[0], h[2]); p.lineTo(h[0], h[3]); p.lineTo(h[1], h[3]); p.lineTo(h[1], h[2]); p.lineTo(h[0], h[2]);
        sh.holes.push(p);
      });
      var g = new THREE.ExtrudeGeometry(sh, { depth: grosor, bevelEnabled: false });
      g.rotateY(-Math.PI / 2); g.translate(x0 + grosor, 0, 0);
      var o = new THREE.Mesh(g, mat.revoco); o.castShadow = true; o.receiveShadow = true; casa.add(o);
      // en cada hueco: vidrio metido y carpintería (marco y montantes cada ~1,45 m)
      huecos.forEach(function (h) {
        var ancho = h[1] - h[0], alto = h[3] - h[2], xc = x0 + 0.17, zc = (h[0] + h[1]) / 2, yc = (h[2] + h[3]) / 2;
        var paneles = Math.max(1, Math.round(ancho / 1.45));
        // u de 0 al número de hojas: cada hoja tiene sus visillos (mat.cristal)
        var geoV = new THREE.PlaneGeometry(ancho, alto), uvV = geoV.attributes.uv;
        for (var iv = 0; iv < uvV.count; iv++) uvV.setX(iv, uvV.getX(iv) * paneles);
        var vid = new THREE.Mesh(geoV, mat.cristal); vid.rotation.y = -Math.PI / 2; vid.position.set(xc + 0.01, yc, zc); casa.add(vid);
        caja(0.07, 0.06, ancho, matCarp, xc, h[3] - 0.03, zc); caja(0.07, 0.06, ancho, matCarp, xc, h[2] + 0.03, zc);
        caja(0.07, alto, 0.06, matCarp, xc, yc, h[0] + 0.03); caja(0.07, alto, 0.06, matCarp, xc, yc, h[1] - 0.03);
        for (var k = 1; k < paneles; k++) caja(0.09, alto, 0.05, matCarp, xc - 0.01, yc, h[0] + ancho * k / paneles);
        caja(grosor - 0.17 + 0.05, 0.04, ancho + 0.06, mat.revocoSombra, x0 + (grosor - 0.17) / 2 - 0.02, h[2] - 0.02, zc);   // alféizar
      });
    }
    // planta baja: volumen de 11 × 3,4 × 8,5 con la fachada al mar recortada (ventanal corredizo de 5,8 m)
    caja(10.75, 3.4, 8.5, mat.revoco, 15.625, 1.7, -11.5);
    fachada(9.97, -15.75, -7.25, 0, 3.4, [[-14.1, -8.3, 0.06, 2.5]], 0.28);
    // planta alta retranqueada con su ventana apaisada
    caja(6.25, 3.1, 5.5, mat.revoco, 17.625, 4.95, -12.5);
    fachada(14.22, -15.25, -9.75, 3.4, 6.5, [[-13.9, -10.7, 4.25, 5.85]], 0.28);
    caja(11.3, 0.18, 8.8, mat.revocoSombra, 15.5, 3.45, -11.5);     // cornisa
    // tejado de teja a cuatro aguas sobre la planta alta (casa encalada de la costa, no un cubo) y azotea abajo.
    // Ronda 3: la teja árabe dibujada (canales y cobijas de 21 cm que corren por el faldón, con su relieve en la
    // normal, y las hiladas con la sombra de cada solape), un alero que vuela medio metro y una chimenea encalada
    var matTeja = std({ color: '#A4573B', roughness: 0.82 });
    matTeja.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMT; varying vec3 vNT;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMT = (modelMatrix * vec4(transformed, 1.0)).xyz; vNT = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMT; varying vec3 vNT;\n' + glsl('hash', 'ruidoValor'))
        .replace('#include <color_fragment>', ['#include <color_fragment>',
          'vec3 nT = normalize(cross(dFdx(vMT), dFdy(vMT))); nT *= sign(nT.y + 1e-4); vec3 tT = normalize(cross(vec3(0.0, 1.0, 0.0), nT) + vec3(1e-4, 0.0, 0.0));',
          'float uT = dot(vMT, tT) / 0.21, vT = vMT.y / 0.15;',
          'float canalT = 0.5 + 0.5 * cos(uT * 6.2831853);',
          'float filaT = fract(vT), solape = smoothstep(0.0, 0.16, filaT);',
          'float teselaT = ruidoValor(vec2(floor(uT), floor(vT)) * 0.73 + 0.5);',
          'diffuseColor.rgb *= (0.74 + 0.34 * canalT) * mix(0.62, 1.0, solape) * (0.84 + 0.32 * teselaT) * mix(vec3(1.0), vec3(0.86, 0.92, 0.9), smoothstep(0.55, 0.85, ruidoValor(vMT.xz * 0.9)) * 0.5);'].join('\n'))
        .replace('#include <normal_fragment_maps>', ['#include <normal_fragment_maps>',
          '{ vec3 tV = normalize((viewMatrix * vec4(tT, 0.0)).xyz); normal = normalize(normal - tV * sin(uT * 6.2831853) * 0.42); }'].join('\n'));
    };
    matTeja.customProgramCacheKey = function () { return 'aqf-teja-2'; };
    var teja = new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0), matTeja);
    teja.scale.set(7.3, 1.45, 6.55); teja.position.set(17.625, 6.5, -12.5); teja.castShadow = true; teja.receiveShadow = true; casa.add(teja);
    caja(7.2, 0.12, 6.45, mat.revocoSombra, 17.625, 6.46, -12.5);     // alero (vuela 0,5 m)
    caja(0.62, 2.0, 0.62, mat.revoco, 19.7, 7.4, -14.2);              // chimenea, con su remate de teja
    caja(0.86, 0.08, 0.86, mat.revocoSombra, 19.7, 8.44, -14.2);
    var remate = new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0), matTeja);
    remate.scale.set(0.95, 0.32, 0.95); remate.position.set(19.7, 8.48, -14.2); remate.castShadow = true; casa.add(remate);
    // zócalo gris al pie de la planta baja (menos en el hueco del ventanal) y dos ventanas con reja en los
    // costados, como las casas de campo de la costa
    var matZocalo = std({ color: '#A39C8E', roughness: 0.92 }), matVidrioL = std({ color: '#23292D', roughness: 0.12, metalness: 0.2 });
    caja(0.05, 0.5, 8.6, matZocalo, 21.03, 0.25, -11.5);
    caja(10.9, 0.5, 0.05, matZocalo, 15.6, 0.25, -15.78);
    caja(10.9, 0.5, 0.05, matZocalo, 15.6, 0.25, -7.22);
    caja(0.05, 0.5, 1.65, matZocalo, 9.94, 0.25, -14.925);
    caja(0.05, 0.5, 1.05, matZocalo, 9.94, 0.25, -7.775);
    [[-15.75, -1], [-7.25, 1]].forEach(function (c) {
      var z = c[0], s = c[1];
      [13.2, 18.4].forEach(function (x) {
        caja(1.0, 1.25, 0.03, matVidrioL, x, 1.7, z + s * 0.01);
        caja(1.2, 0.06, 0.14, mat.revocoSombra, x, 1.05, z + s * 0.07);
        for (var b = 0; b < 6; b++) caja(0.024, 1.34, 0.024, matCarp, x - 0.45 + b * 0.18, 1.7, z + s * 0.1);
        caja(1.06, 0.03, 0.03, matCarp, x, 2.27, z + s * 0.1); caja(1.06, 0.03, 0.03, matCarp, x, 1.13, z + s * 0.1);
      });
    });
    // terraza bajo la pérgola, de la misma piedra que los pasos del jardín, un escalón sobre el césped
    caja(3.7, 0.11, 7.5, mat.piedraCamino, 8.13, 0.04, -11.5);
    // pérgola de madera: dos pilares, jácena y once vigas finas sobre el ventanal
    [[6.8, -14.6], [6.8, -8.35]].forEach(function (p) { caja(0.15, 2.95, 0.15, mat.madera, p[0], 1.475, p[1]); });
    caja(0.16, 0.2, 6.6, mat.madera, 6.8, 3.02, -11.5);
    for (var i = 0; i < 11; i++) caja(3.45, 0.18, 0.08, mat.madera, 8.4, 3.12, -14.65 + i * 0.63);
  })();
  /* La casa queda al fondo del jardín, de cara al mar: solo se ve al mirar desde el mar */
  casa.rotation.y = Math.PI / 2;
  casa.position.set(7.5, 0, -26.5);
  // de noche, la luz de los ventanales sale a la terraza y al césped (base.js, U_FAROLES[2] y [3])
  casa.updateMatrixWorld(true);
  [-12.9, -9.5].forEach(function (zl, i) {
    var v = casa.localToWorld(new THREE.Vector3(9.45, 1.5, zl));
    U_FAROLES.uFaroles.value[2 + i].set(v.x, v.y, v.z, 0);
  });
  // el camino de grava del jardín acaba en el borde de la terraza (cesped.js)
  S.finTerraza = casa.localToWorld(new THREE.Vector3(6.2, 0, -11.5));
  Object.assign(S, { muroIzq, muroCen, muroDer, pretilIzq, pretilDer, albIzq, albDer, matSierra, mar, laderaMar, pinos, casa, alturaLadera });
}
