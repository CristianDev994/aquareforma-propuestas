/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · obra.js
   Obra paso a paso: disposición de toda la escena para la fase de obra P (0..8, 8 = terminada), con
   los puntos para encuadrar; montón de tierra y ferralla. Lo que se mueve en cada faena (estacas, cordel,
   trazo, polvo, boquilla, mangueras) está en faenas.js.
   ========================================================================== */
import * as THREE from 'three';
import { U_FAROLES, abollar, aleatorio, clamp, lerp, profundidad, ruido2, suave } from './base.js';
import { crearAccesorios } from './accesorios.js';

export function crearObra(S) {
  const { MAX_PIEZAS, Z_BORDE, actual, actualizarMarco, actualizarRect, actualizarVaso, agua, aguaCanal, bombaCalor, canal, caseta, cesped, colocarJardin, desborde, faroles, focos, grupoCascada, halo, listaPiezas, lucesJardin, luzPiscina, mat, matAgua, matCascada, matDesborde, matHalo, matVaso, mobiliario, muroCen, muroDer, muroIzq, palmera1, palmera2, parcheCesped, pavimento, peldanos, piezas, pretilDer, pretilIzq, scene, sombrilla, tierraObra, trazo, tumbona1, tumbona2, vaso } = S;
  Object.assign(S, { disponer });
  // la tierra de la obra desborda el hueco del césped con un borde irregular (cesped.js)
  tierraObra.material = mat.tierraSuelo;
  S.uCesped.uZBorde.value = Z_BORDE;
  /* Montón de tierra suelta: campo de alturas polar con el talud de reposo de la tierra (unos 35° con la escala
     de abajo), pie algo cóncavo, cresta redondeada con varios picos de las cazadas de la pala, terrones, surcos
     de los dientes y un contorno irregular. Unitario: radio 1 y alto 1 (lo escala disponer()). */
  function geoMonton() {
    var NR = 22, NS = 72, pos = [], idx = [], i, j;
    // mínimo suave polinómico de Inigo Quilez («smooth minimum», iquilezles.org/articles/smin, 2013): fórmula publicada, código propio
    var smin = function (a, b, k) { var h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
    for (i = 0; i <= NR; i++) {
      var r = i / NR;
      for (j = 0; j < NS; j++) {
        var th = j / NS * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
        var R = 1 + 0.13 * (ruido2(c * 1.7 + 4, sn * 1.7 + 1) - 0.5) + 0.05 * (ruido2(c * 5 + 2, sn * 5 + 9) - 0.5);
        var cono = Math.pow(Math.max(1 - r, 0), 1.22);
        // cresta: dos o tres cazadas (picos) en vez de un vértice
        var picos = 0.86 + 0.12 * ruido2(c * r * 3.2 + 7, sn * r * 3.2 + 3);
        var h = smin(cono, picos, 0.16);
        var terron = 0.07 * (ruido2(c * r * 9 + 11, sn * r * 9 + 5) - 0.5) + 0.03 * (ruido2(c * r * 23, sn * r * 23 + 17) - 0.5);
        var surco = -0.035 * Math.max(0, Math.sin(th * 9 + 2.4 * ruido2(r * 3, th))) * r * (1 - r) * 4;
        h = Math.max(0, h * (1 + terron) + surco * (1 - r));
        pos.push(c * r * R, i === NR ? -0.02 : h, sn * r * R);
      }
    }
    for (i = 0; i < NR; i++) for (j = 0; j < NS; j++) {
      var a = i * NS + j, b = i * NS + (j + 1) % NS, c2 = (i + 1) * NS + j, d = (i + 1) * NS + (j + 1) % NS;
      idx.push(a, b, c2, b, d, c2);   // en sentido antihorario visto desde arriba: la cara (y la normal) hacia fuera
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  /* Obra: montón de tierra y ferralla */
  S.accesorios = crearAccesorios(scene);   // skimmers, boquillas y sumidero (ronda 4)
  var monton = new THREE.Mesh(geoMonton(), mat.tierra);
  monton.castShadow = true; monton.receiveShadow = true; scene.add(monton);

  /* Talud de la excavación: un anillo alrededor del vaso con el perfil de una excavación de verdad (antes, las
     paredes del vaso en tierra, verticales y negras): 35 cm de sobreancho en el fondo para trabajar, talud de
     60-70° hasta una berma de 30 cm a media altura y otro tramo hasta arriba, a 1,25 m del vaso. Se excava con
     el vaso (el mismo frente que excavar() en materiales.js); las paredes las hace la gunita y, gunitado el
     vaso, la zanja del trasdós se rellena con la tierra del montón. Anillos concéntricos (uno por punto del
     perfil) en inglete en las esquinas; la profundidad de cada punto, la del fondo del vaso a su lado. */
  var NXT = 40, NZT = 12, NPER = 2 * (NXT + NZT), PERFIL = 5;
  var geoTalud = (function () {
    var g = new THREE.BufferGeometry(), idx = [];
    for (var pf = 0; pf < PERFIL - 1; pf++) for (var i = 0; i < NPER; i++) {
      var a = pf * NPER + i, b = pf * NPER + (i + 1) % NPER, c = a + NPER, d = b + NPER;
      idx.push(a, b, c, b, d, c);
    }
    ['position', 'normal', 'color'].forEach(function (n) { g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(PERFIL * NPER * 3), 3).setUsage(THREE.DynamicDrawUsage)); });
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(PERFIL * NPER * 2), 2).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    return g;
  })();
  var talud = new THREE.Mesh(geoTalud, mat.talud);
  talud.receiveShadow = true; talud.visible = false; scene.add(talud);
  // ronda 6 (CPU): solo si cambia algo de lo que la forma (con el scroll de la obra se llamaba en cada fotograma
  // y rehacía posiciones, colores y normales aunque la excavación ya estuviera quieta)
  var claveTalud = '';
  function ponerTalud(L, W, D, playa, x0, z0, x1, z1, sZ1, eTop, exc, relleno) {
    var clave = [L, W, D, playa, x0, z0, x1, z1, sZ1, eTop, exc, relleno].join();
    if (clave === claveTalud) return;
    claveTalud = clave;
    var p = geoTalud.attributes.position.array, uv = geoTalud.attributes.uv.array, col = geoTalud.attributes.color.array;
    var E = [-0.06, 0.35, 0.35 + 0.5 * (eTop - 0.65), 0.65 + 0.5 * (eTop - 0.65), eTop];
    for (var pf = 0; pf < PERFIL; pf++) for (var i = 0; i < NPER; i++) {
      var px, pz, nx = 0, nz = 0, j;
      if (i < NXT) { px = x0 + L * i / NXT; pz = z0; nz = -1; if (i === 0) nx = -1; }
      else if (i < NXT + NZT) { j = i - NXT; px = x1; pz = z0 + W * j / NZT; nx = 1; if (j === 0) nz = -1; }
      else if (i < 2 * NXT + NZT) { j = i - NXT - NZT; px = x1 - L * j / NXT; pz = z1; nz = sZ1; if (j === 0) nx = 1; }
      else { j = i - 2 * NXT - NZT; px = x0; pz = z1 - W * j / NZT; nx = -1; if (j === 0) nz = sZ1; }
      var yf = -profundidad(px, L, D, playa);
      var y = [yf - 0.02, yf - 0.02, 0.5 * yf, 0.5 * yf, -0.006][pf];
      // el frente de la excavación (kE de excavar(): de la zona de pie a la honda)
      var sx = (px - x0) / L, kE = clamp((exc * 1.35 - sx) / 0.35, 0, 1);
      kE = kE * kE * (3 - 2 * kE);
      y = Math.min(y * kE, -0.004 * exc);
      y = lerp(y, -0.006, relleno);
      // (ronda 6: relleno, el anillo de dentro pisa 5 cm la cabeza del muro, que acaba a 22 cm. A 23 cm quedaba
      // una rendija de 1 cm por la que se veía el hueco: puntos oscuros alrededor de la coronación. Como el anillo va
      // 6 mm por encima de la cabeza, en el lado del fondo hace falta solape para que no se abra con la cámara baja)
      var e = pf === 0 ? lerp(E[0], 0.17, relleno) : E[pf];
      var k = (pf * NPER + i) * 3, x = px + nx * e, z = pz + nz * e;
      p[k] = x; p[k + 1] = y; p[k + 2] = z;
      var hondo = 1 - 0.34 * suave(0.05, 1.4, -y);
      col[k] = hondo; col[k + 1] = hondo * 0.97; col[k + 2] = hondo * 0.95;
      uv[(pf * NPER + i) * 2] = x / 3; uv[(pf * NPER + i) * 2 + 1] = z / 3;
    }
    geoTalud.attributes.position.needsUpdate = true; geoTalud.attributes.uv.needsUpdate = true; geoTalud.attributes.color.needsUpdate = true;
    geoTalud.computeVertexNormals();
    geoTalud.computeBoundingSphere();
  }
  // trasdós: la cara de fuera de las paredes de gunita (con la zanja abierta se ve), 22 cm por fuera de la de
  // dentro, y la cabeza del muro; los dos se hacen con el frente de la gunita. Sin el suelo (iría sobre el del vaso).
  var matTrasdos = new THREE.MeshStandardMaterial({ color: '#8E8F8A', roughness: 0.95, side: THREE.DoubleSide });
  matTrasdos.onBeforeCompile = function (sh) {
    sh.uniforms.uHorm = matVaso.uniforms.uHorm; sh.uniforms.uSpan = matVaso.uniforms.uSpan;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPosT; varying vec3 vNorT;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPosT = (modelMatrix * vec4(transformed, 1.0)).xyz; vNorT = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPosT; varying vec3 vNorT; uniform float uHorm; uniform vec2 uSpan;')
      .replace('#include <clipping_planes_fragment>', ['#include <clipping_planes_fragment>',
        'float sxT = (vPosT.x - uSpan.x) / max(uSpan.y - uSpan.x, 0.01);',
        'if (sxT > uHorm * 1.2 - 0.1 || (abs(vNorT.y) > 0.5 && vPosT.y < -0.06)) discard;'].join('\n'));
  };
  matTrasdos.customProgramCacheKey = function () { return 'aqf-trasdos'; };
  var trasdos = new THREE.Mesh(vaso.geometry, matTrasdos);
  trasdos.visible = false; trasdos.receiveShadow = true; scene.add(trasdos);
  var cabeza = new THREE.Mesh(S.crearMarco(), matTrasdos);
  cabeza.visible = false; cabeza.receiveShadow = true; scene.add(cabeza);
  // ferralla: redondos instanciados (cilindro unitario a lo largo de x, estirado en cada tramo); se rehace si
  // cambia el vaso. Cada barra lleva su turno de colocación (aRev): la armadura avanza como una ola.
  var barra = new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, true).rotateZ(-Math.PI / 2), ferralla = null, capFerralla = 0, nFerralla = 0, claveFerralla = '';
  var revFerralla = null;
  function mallaFerralla(n) {
    if (ferralla && n <= capFerralla) return;
    if (ferralla) { scene.remove(ferralla); ferralla.dispose(); }
    capFerralla = Math.ceil(n * 1.3 / 256) * 256;
    var g = barra.clone();
    revFerralla = new THREE.InstancedBufferAttribute(new Float32Array(capFerralla), 1);
    g.setAttribute('aRev', revFerralla);
    ferralla = new THREE.InstancedMesh(g, mat.ferralla, capFerralla);
    ferralla.castShadow = true; ferralla.receiveShadow = true;
    ferralla.customDepthMaterial = mat.ferrallaSombra;
    ferralla.frustumCulled = false; ferralla.visible = false; ferralla.count = 0;
    scene.add(ferralla);
  }
  // ronda 4: la malla existe desde el principio (oculta y vacía) para que su programa (instanciado) y el de su
  // sombra se compilen con los demás antes del primer fotograma (render.js); antes se creaba al llegar a la
  // fase 2 y compilaba en pleno scroll (un fotograma de 210 ms a 1440)
  mallaFerralla(640);

  /* ------------------------------------------------- disposición (layout) */
  S.geoSucia = true;
  var m4Tubo = new THREE.Matrix4();
  S.marco = { x0: -4, x1: 4, z0: -1.4, z1: 2.6, cz: 0.6, nivel: -0.14 };
  // una pieza que se coloca (mobiliario y macetones): aparece en su turno i (0-4) y baja los últimos 25 cm con
  // frenada suave, sin rebote; devuelve su altura y deja puesta su visibilidad
  function posar(o, k, i) { var u = clamp((k - i * 0.1) / 0.6, 0, 1); o.visible = u > 0; return 0.25 * Math.pow(1 - u, 3); }
  S.posar = posar;
  function disponer(fase) {
    // fase: obra 0..8 (8 = terminada)
    var L = actual.L, W = actual.W, D = actual.D, inf = actual.inf, playa = actual.playa;
    var retranqueo = 1.4 * (1 - inf);
    var zLejos = Z_BORDE - retranqueo, cz = zLejos - W / 2;
    var x0 = -L / 2, x1 = L / 2, z0 = cz - W / 2, z1 = zLejos;
    var nivel = -0.14 + 0.105 * inf;
    S.marco = { x0: x0, x1: x1, z0: z0, z1: z1, cz: cz, nivel: nivel, L: L, W: W, D: D };

    var topeLejos = -0.02 - 0.02 * inf;
    actualizarVaso(L, W, D, playa, topeLejos);
    vaso.position.set(0, 0, cz);
    matVaso.uniforms.uSpan.value.set(x0, x1);
    matVaso.uniforms.uMitad.value.set(L / 2, W / 2, cz);

    // fases de obra
    var f = function (k) { return clamp(fase - k, 0, 1); };
    var exc = suave(0.05, 0.85, f(1));
    matVaso.uniforms.uExc.value = Math.max(exc, 0.0001);
    vaso.visible = fase >= 1;
    matVaso.uniforms.uHorm.value = suave(0.1, 0.9, f(3));
    matVaso.uniforms.uImp.value = suave(0.05, 0.45, f(4));
    matVaso.uniforms.uGres.value = suave(0.45, 0.95, f(4));

    // rectángulos: solárium de 3 m en el extremo de la zona de pie (-x)
    var mN = 1.8, mO = 3.0, mE = 1.4;
    var pavFinal = [x0 - mO, z0 - mN, x1 + mE, Z_BORDE];
    var obraRect = [pavFinal[0] - 1.2, pavFinal[1] - 1.2, pavFinal[2] + 1.8, Z_BORDE];
    palmera1.position.set(pavFinal[0] - 1.3, 0, Z_BORDE - 1.2);
    palmera2.position.set(pavFinal[0] - 2.9, 0, Z_BORDE - 3.6);
    var piscinaRect = [x0, z0, x1, z1];
    var crece = suave(0.1, 0.8, f(5));
    var pavRect = [lerp(x0, pavFinal[0], crece), lerp(z0, pavFinal[1], crece), lerp(x1, pavFinal[2], crece), lerp(z1, pavFinal[3], crece)];
    var cierre = suave(0.55, 1, f(5));
    // la tierra de la obra se abre desde el vaso hasta la zona de obra y el hueco del césped la sigue
    // (antes el hueco ya era toda la zona al empezar la excavación y se veía el vacío bajo el jardín)
    var abre = suave(0, 0.6, f(1));
    // talud: 1,25 m fuera del vaso por los cuatro lados (por el del mar, lo que deje el muro; con desbordante, nada)
    var eTop = 1.25, sZ1 = clamp((Z_BORDE - 0.1 - z1) / eTop, 0, 1) * (1 - inf);
    var taludRect = [x0 - eTop, z0 - eTop, x1 + eTop, z1 + eTop * sZ1];
    // al empezar a excavar se quita la capa de césped de todo el talud (y 30 cm más); luego se abre la zona de obra
    var tr0 = [taludRect[0] - 0.3, taludRect[1] - 0.3, taludRect[2] + 0.3, Math.min(taludRect[3] + 0.3, Z_BORDE)];
    var tr = [lerp(tr0[0], obraRect[0], abre), lerp(tr0[1], obraRect[1], abre), lerp(tr0[2], obraRect[2], abre), lerp(tr0[3], obraRect[3], abre)];
    var huecoCesped = fase >= 1 ? [lerp(tr[0], pavFinal[0], cierre), lerp(tr[1], pavFinal[1], cierre), lerp(tr[2], pavFinal[2], cierre), lerp(tr[3], pavFinal[3], cierre)] : pavFinal;
    actualizarMarco(cesped.geometry, [-150, -160, 150, Z_BORDE], fase >= 1 ? huecoCesped : obraRect, -0.015, 4);
    parcheCesped.visible = fase < 1;
    if (fase < 1) actualizarRect(parcheCesped.geometry, obraRect, -0.015, 4);
    tierraObra.visible = fase >= 1 && fase < 6;
    // césped (cesped.js): el pavimento para su canto y las matas; alrededor del hueco de la obra, hierba
    // pisada y manchas de tierra que se van al rehacer el jardín; la tierra desborda el hueco hasta 0,55 m
    var uC = S.uCesped;
    uC.uPavT.value = fase >= 5 ? 1 : 0;
    uC.uPav.value.set(pavRect[0], pavRect[1], pavRect[2], pavRect[3]);
    uC.uHueco.value.set(huecoCesped[0], huecoCesped[1], huecoCesped[2], huecoCesped[3]);
    uC.uHuecoT.value = fase >= 1 ? suave(0, 0.4, f(1)) * (1 - suave(0.2, 0.9, f(6))) : 0;
    var borde = S.bordeTierra.value = 0.55 * suave(0, 0.3, f(1)) * (1 - cierre);
    // el hueco de la tierra, 3 cm más pequeño que el talud (que va por encima, a −6 mm): borde con borde, a 2 mm de
    // altura, quedaba una rendija de menos de un píxel que de lejos se veía como una raya discontinua (ronda 6)
    var huecoT = [taludRect[0] + 0.03, taludRect[1] + 0.03, taludRect[2] - 0.03, taludRect[3] - 0.03 * sZ1];
    if (tierraObra.visible) actualizarMarco(tierraObra.geometry, [huecoCesped[0] - borde, huecoCesped[1] - borde, huecoCesped[2] + borde, Math.min(huecoCesped[3] + borde, Z_BORDE)], huecoT, -0.008, 3);
    // talud, zanja del trasdós (se rellena al acabar la gunita, con la tierra del montón) y cabeza del muro
    var relleno = suave(3.92, 4.4, fase);
    talud.visible = tierraObra.visible;
    if (talud.visible) ponerTalud(L, W, D, playa, x0, z0, x1, z1, sZ1, eTop, exc, relleno);
    trasdos.visible = cabeza.visible = fase >= 3 && fase < 6;
    if (trasdos.visible) {
      trasdos.position.set(0, 0, cz); trasdos.scale.set((L + 0.44) / L, 1, (W + 0.44) / W);
      actualizarMarco(cabeza.geometry, [x0 - 0.22, z0 - 0.22, x1 + 0.22, z1 + 0.22], piscinaRect, -0.012, 1);
    }
    pavimento.visible = fase >= 5;
    if (pavimento.visible) actualizarMarco(pavimento.geometry, pavRect, piscinaRect, 0, S.escalaSuelo);
    colocarJardin(pavFinal, obraRect, x1, fase);

    trazo.visible = false;   // el trazo de pintura ahora es de faenas.js (se dibuja alrededor del vaso)

    // montón de tierra
    // se usa para rellenar el trasdós al acabar la gunita y lo que sobra se lo lleva el camión: no queda nada en
    // la coronación (antes seguía allí, con su cara en sombra negra)
    var mt = suave(0.1, 0.9, f(1)) * (1 - suave(3.9, 4.45, fase));
    monton.visible = mt > 0.01;
    // crece con lo excavado y con el tamaño del vaso (lo que se queda para el relleno; el resto se lo lleva el camión)
    var escVol = Math.min(Math.max(Math.cbrt(L * W * D / 50), 0.8), 1.35);
    monton.scale.set(1.75 * escVol * (0.45 + 0.55 * mt), 1.0 * escVol * mt + 0.001, 1.4 * escVol * (0.45 + 0.55 * mt));
    monton.position.set(x1 + 1.55 + 1.75 * escVol, -0.02, Math.min(z1, Z_BORDE - 0.6) - 0.9);   // fuera del talud
    S.marco.monton = (S.marco.monton || new THREE.Vector3()).set(monton.position.x, 0.95 * mt * 0.8, monton.position.z);
    if (S.maquina) S.maquina.disponer(fase, S.marco, monton.position);

    // ferralla
    // (se coloca barra a barra en la fase 2 y la gunita la va tapando en la 3: ver bajoGunita en materiales.js)
    var fe = f(2), verFerralla = fase >= 2 && matVaso.uniforms.uHorm.value < 0.999;
    if (verFerralla) {
      var claveF = [L, W, D, playa, cz].map(function (v) { return v.toFixed(3); }).join();
      if (claveF !== claveFerralla) { claveFerralla = claveF; construirFerralla(L, W, D, playa, cz); }
    }
    if (ferralla) {
      ferralla.visible = verFerralla && fe > 0.001;
      ferralla.count = verFerralla ? nFerralla : 0;
    }
    S.uFer.value = suave(0, 0.9, fe);

    // agua
    var lleno = suave(0.05, 0.92, f(6));
    var nivelAgua = lerp(-D - 0.02, nivel, lleno);
    agua.visible = fase >= 6 && lleno > 0.001;
    matVaso.uniforms.uAgua.value = agua.visible ? 1 : 0;
    matVaso.uniforms.uNivel.value = nivelAgua;
    // el velo de obra del gresite seco: del final del gresite al final del llenado (luego, limpio)
    matVaso.uniforms.uPolvo.value = fase >= 5 && fase < 7 ? 1 - suave(0.6, 1, lleno) : 0;
    agua.position.set(0, nivelAgua, cz + 0.16 * inf);
    agua.scale.set(L, 1, W + 0.32 * inf);
    S.marco.nivelAgua = nivelAgua;
    // forma del vaso para la óptica de la lámina (optica.js)
    var ua = matAgua.uniforms;
    ua.uPisc.value.set(x0, x1, z0, z1);
    ua.uProf.value.set(L, D, playa, nivelAgua);
    ua.uBordes.value.set(-0.02, topeLejos, inf, z1 + 0.32 * inf);

    // coronación: piezas que caen en su sitio
    var corona = fase >= 5 ? f(5) : 0;
    colocarPiezas(L, W, cz, inf, playa, corona, fase);

    // muro de la terraza, pretil y canal del desbordante
    var gap0 = inf > 0.01 ? x0 : 0, gap1 = inf > 0.01 ? x1 : 0;
    muroIzq.scale.set(150 + gap0, 3.0, 0.3); muroIzq.position.set((-150 + gap0) / 2, -1.5, Z_BORDE + 0.15);
    muroDer.scale.set(150 - gap1, 3.0, 0.3); muroDer.position.set((150 + gap1) / 2, -1.5, Z_BORDE + 0.15);
    var hCen = 3.0 - 0.04 * inf;
    muroCen.visible = gap1 - gap0 > 0.01;
    muroCen.scale.set(Math.max(gap1 - gap0, 0.001), hCen, 0.3); muroCen.position.set((gap0 + gap1) / 2, -3.0 + hCen / 2, Z_BORDE + 0.15);
    // con desbordante, el pretil baja a 28 cm: a ras de agua, el de medio metro a los lados del rebosadero se
    // leía como un bloque suelto flotando junto a la lámina
    var pretilH = 0.5 - 0.22 * inf;
    // el pretil enrasado con las dos caras del muro (sin escalón a la vista) y su albardilla, que vuela 5 cm a cada
    // lado (ronda 6: antes, 24 cm de fondo y enrasado solo por el mar; por el jardín asomaba la cabeza del muro, una
    // repisa de 6 cm a 1,5 cm sobre el césped que de lejos salía como una raya blanca a trazos al pie del pretil)
    pretilIzq.scale.set(150 + gap0, pretilH, 0.3); pretilIzq.position.set((-150 + gap0) / 2, pretilH / 2, Z_BORDE + 0.15);
    pretilDer.scale.set(150 - gap1, pretilH, 0.3); pretilDer.position.set((150 + gap1) / 2, pretilH / 2, Z_BORDE + 0.15);
    S.albIzq.scale.set(150 + gap0, 0.06, 0.4); S.albIzq.position.set((-150 + gap0) / 2, pretilH + 0.03, Z_BORDE + 0.15);
    S.albDer.scale.set(150 - gap1, 0.06, 0.4); S.albDer.position.set((150 + gap1) / 2, pretilH + 0.03, Z_BORDE + 0.15);
    var vd = inf * (fase >= 7 ? 1 : 0);
    desborde.visible = canal.visible = aguaCanal.visible = vd > 0.01;
    desborde.scale.set(L, 1.06, 1); desborde.position.set(0, -0.04 - 0.53, Z_BORDE + 0.31);
    matDesborde.uniforms.uOpac.value = vd; matDesborde.uniforms.uAncho.value = L; matDesborde.uniforms.uAlto.value = 1.06;
    // más bajo y estrecho (30 × 52 cm): un canal de piedra pegado al muro, no un cajón
    canal.scale.set(L + 0.3, 0.3, 0.52); canal.position.set(0, -1.27, Z_BORDE + 0.57);
    // su zócalo, de la ladera (−3,0) al fondo del canal (−1,42), 2 cm más fino a cada lado: la raya de sombra
    S.zocaloCanal.visible = canal.visible;
    S.zocaloCanal.scale.set(L + 0.26, 1.6, 0.5); S.zocaloCanal.position.set(0, -2.22, Z_BORDE + 0.55);
    // los tubos de los mechinales que caen en el zócalo salen de su cara (paisaje.js)
    if (S.tubosMechinal) {
      var tb = S.tubosMechinal, mitadZ = (L + 0.26) / 2;
      for (var it = 0; it < tb.count; it++) {
        var xt = (it - 15) * 2.4, sobre = canal.visible && Math.abs(xt) < mitadZ;
        m4Tubo.makeTranslation(xt, -2.3, Z_BORDE + (sobre ? 0.8 : 0.3) + 0.025); tb.setMatrixAt(it, m4Tubo);
      }
      tb.instanceMatrix.needsUpdate = true;
    }
    aguaCanal.scale.set(L + 0.1, 1, 0.42); aguaCanal.position.set(0, -1.11, Z_BORDE + 0.56);
    mat.aguaCanal.userData.uZCanal.value = Z_BORDE + 0.35;
    matAgua.uniforms.uBorde.value.x = Z_BORDE + 0.3; matAgua.uniforms.uBorde.value.y = inf * lleno;   // .z: el rebose (bucle.js)

    // cascada
    var vc = actual.casc * (fase >= 7 ? 1 : 0);
    grupoCascada.visible = actual.casc > 0.01 && fase >= 5.5;
    grupoCascada.position.set(x1 + 0.32, 0, cz);
    grupoCascada.scale.set(1, Math.max(actual.casc, 0.001), 1);
    matCascada.uniforms.uOpac.value = vc;
    // la lámina de la cascada llega al agua a 0,59 m de la pared y mide 1,5 m de ancho
    matAgua.uniforms.uCaida.value.set(x1 - 0.59, cz, vc, 0.7);

    // playa
    var orilla = x0 + Math.min(2.4, L * 0.3) * playa * (0.14 / 0.42);
    matAgua.uniforms.uOrilla.value.set(orilla, playa > 0.5 ? lleno : 0, 0, 0);

    // escalera de obra (en la esquina poco profunda; con playa, en la honda)
    // los peldaños son parte del vaso: se hacen con la gunita, de abajo arriba y de uno en uno; al marcar o quitar
    // la escalera en el configurador aparecen o se van del mismo modo (antes subían del fondo como un ascensor)
    var enHonda = playa > 0.5, nPel = peldanos.length;
    var sube = actual.esc * (fase >= 8 ? 1 : suave(0.25, 0.6, f(3)));
    peldanos.forEach(function (m, k) {
      var ancho = 1.3, huella = 0.36 * (k + 1), alto = 0.3 * (k + 1);
      var fondo = enHonda ? D : Math.min(1.1, D);
      var h = fondo - alto + 0.02;
      m.visible = sube > (nPel - k - 0.5) / nPel;
      m.scale.set(ancho, Math.max(h, 0.01), huella);
      var bx = enHonda ? x1 - ancho / 2 - 0.0 : x0 + ancho / 2 + (playa > 0.5 ? 0 : 0);
      m.position.set(bx, -fondo + h / 2, z0 + huella / 2);
      var pmin = matAgua.uniforms.uPeldMin.value[k], pmax = matAgua.uniforms.uPeldMax.value[k];
      if (m.visible) { pmin.set(bx - ancho / 2, m.position.y - h / 2, z0); pmax.set(bx + ancho / 2, m.position.y + h / 2, z0 + huella); }
      else { pmin.set(0, -99, 0); pmax.set(0, -99, 0); }
    });

    // mobiliario y faroles (alrededor del pavimento)
    // ronda 5: sin crecer desde cero con rebote (parecía de dibujos animados): cada pieza se posa en su sitio,
    // una tras otra, bajando los últimos 25 cm con frenada suave, como cuando se colocan (posar(), abajo)
    var vm = fase >= 8 ? 1 : fase >= 7 ? suave(0.0, 0.7, f(7)) : 0;
    mobiliario.visible = vm > 0.01;
    mobiliario.scale.setScalar(1);
    mobiliario.position.set(0, 0, 0);
    var zSol = clamp(cz, z0 - mN + 1.5, Z_BORDE - 1.5);
    tumbona1.position.set(x0 - 1.5, posar(tumbona1, vm, 0), zSol - 0.55);
    tumbona2.position.set(x0 - 1.5, posar(tumbona2, vm, 1), zSol + 0.55);
    sombrilla.position.set(x0 - 2.5, posar(sombrilla, vm, 2), Math.min(zSol + 1.45, Z_BORDE - 0.45));
    var esqP = [[pavFinal[0] + 0.25, pavFinal[1] + 0.25], [pavFinal[2] - 0.25, pavFinal[1] + 0.25], [pavFinal[0] + 0.25, Z_BORDE - 0.35], [pavFinal[2] - 0.25, Z_BORDE - 0.35]];
    faroles.forEach(function (fa, i) { fa.position.set(esqP[i][0], 0, esqP[i][1]); fa.visible = fase >= 5.6; });
    lucesJardin[0].position.set(esqP[0][0], 0.6, esqP[0][1]);
    lucesJardin[1].position.set(esqP[1][0], 0.6, esqP[1][1]);
    U_FAROLES.uFaroles.value[0].set(esqP[2][0], 0.6, esqP[2][1], U_FAROLES.uFaroles.value[0].w);
    U_FAROLES.uFaroles.value[1].set(esqP[3][0], 0.6, esqP[3][1], U_FAROLES.uFaroles.value[1].w);
    if (S.atrezo) S.atrezo.disponer(fase, S.marco, pavFinal, vm);   // macetones, gazanias y herramientas (atrezo.js)
    if (S.accesorios) S.accesorios.disponer(fase, S.marco, playa, inf);   // skimmers, boquillas y sumidero (accesorios.js)
    if (S.finca) S.finca.disponer(fase, pavFinal);                   // buganvillas que se asoman al muro (finca.js)

    // caseta, bomba de calor y focos
    S.montarCaseta(fase >= 6 ? 1 : fase >= 5 ? suave(0.2, 0.95, f(5)) : 0);
    bombaCalor.visible = actual.bomba > 0.01 && fase >= 8;
    bombaCalor.scale.setScalar(Math.max(1 - Math.pow(1 - actual.bomba, 3), 0.001));   // (ronda 5: sin rebote)
    var yLed = nivel - 0.45;
    var pl = [[x0 + L * 0.3, z0 + 0.012, 0], [x0 + L * 0.7, z0 + 0.012, 0], [x0 + L * 0.3, z1 - 0.012, Math.PI], [x0 + L * 0.7, z1 - 0.012, Math.PI]];
    focos.forEach(function (fo, i) {
      fo.position.set(pl[i][0], yLed, pl[i][1]); fo.rotation.set(0, pl[i][2], 0);
      fo.visible = actual.led > 0.5 && fase >= 6;
      matVaso.uniforms.uLeds.value[i].set(pl[i][0], yLed, pl[i][1] + (i < 2 ? 0.25 : -0.25));
      matAgua.uniforms.uFocos.value[i].set(pl[i][0], yLed, pl[i][1] + (i < 2 ? -0.012 : 0.012));
    });
    matAgua.uniforms.uFocosOn.value = actual.led > 0.5 ? 1 : 0;
    if (S.focosLed) S.focosLed.colocar(pl, nivel);   // focos con cáusticas sobre sombrilla, pretil y palmera
    luzPiscina.position.set(0, 0.45, cz);
    halo.position.set(0, 0.045, cz); halo.scale.set(L + 10, 1, W + 10);
    matHalo.uniforms.uTam.value.set(L, W); matHalo.uniforms.uCentro.value.set(0, cz);

    // puntos que el encuadre automático mantiene a la vista: solárium, pavimento, cascada y desborde
    S.nPts = 0;
    ponPt(pavFinal[0], 0, pavFinal[1]); ponPt(pavFinal[2], 0, pavFinal[1]);
    ponPt(pavFinal[0], 0, Z_BORDE); ponPt(pavFinal[2], 0, Z_BORDE);
    ponPt(x0 - 2.5, 2.4, Math.min(zSol + 1.45, Z_BORDE - 0.45));
    if (actual.casc > 0.5) { ponPt(x1 + 0.5, 1.15, cz - 1.15); ponPt(x1 + 0.5, 1.15, cz + 1.15); }
    if (inf > 0.5) { ponPt(x0, -1.4, Z_BORDE + 0.6); ponPt(x1, -1.4, Z_BORDE + 0.6); }
    S.marco.dx = (pavFinal[0] + pavFinal[2]) / 2; S.marco.dz = (pavFinal[1] + Z_BORDE) / 2;
    // y los del vaso, para la obra
    ptsVaso[0].set(x0 - 0.7, 0, z0 - 0.7); ptsVaso[1].set(x1 + 0.7, 0, z0 - 0.7);
    ptsVaso[2].set(x0 - 0.7, 0, z1 + 0.5); ptsVaso[3].set(x1 + 0.7, 0, z1 + 0.5);
    // faenas de cada fase (replanteo, polvo, boquilla, mangueras) y turbidez del agua al llenar
    S.marco.nivelAgua = nivelAgua;
    if (S.faenas) S.faenas.disponer(fase, S.marco);
    matAgua.uniforms.uTurbio.value = fase < 7 ? (S.turbidez || 0) : 0;
    var ch = S.chorroLlenado;
    if (ch && ch.fuerza > 0.01 && !(actual.casc > 0.01 && fase >= 7)) matAgua.uniforms.uCaida.value.set(ch.x, ch.z, ch.fuerza * 0.7, 0.0);
    S.sombraSucia = true;
  }
  var ptsEncuadre = []; S.nPts = 0; var ptsVaso = [];
  for (var ipt = 0; ipt < 10; ipt++) ptsEncuadre.push(new THREE.Vector3());
  for (ipt = 0; ipt < 4; ipt++) ptsVaso.push(new THREE.Vector3());
  function ponPt(x, y, z) { ptsEncuadre[S.nPts++].set(x, y, z); }

  function colocarPiezas(L, W, cz, inf, playa, corona, fase) {
    listaPiezas.length = 0;
    var paso = 0.5, ext = 0.29, z0 = cz - W / 2, z1 = cz + W / 2, x0 = -L / 2, x1 = L / 2;
    function fila(xa, xb, z, rot) {
      var largo = xb - xa, n = Math.max(1, Math.round(largo / paso)), l = largo / n;
      for (var i = 0; i < n; i++) listaPiezas.push({ x: xa + l * (i + 0.5), z: z, len: l - 0.008, rot: rot });
    }
    function col(za, zb, x, rot) {
      var largo = zb - za, n = Math.max(1, Math.round(largo / paso)), l = largo / n;
      for (var i = 0; i < n; i++) listaPiezas.push({ x: x, z: za + l * (i + 0.5), len: l - 0.008, rot: rot });
    }
    var off = 0.135;
    // cada pieza gira para que su canto romo (+z local) mire al agua
    fila(x0 - ext, x1 + ext, z0 - off, 0);
    if (inf < 0.5) fila(x0 - ext, x1 + ext, z1 + off, Math.PI);
    if (playa < 0.5) col(z0 + 0.03, z1 + (inf < 0.5 ? -0.03 : 0), x0 - off, Math.PI / 2);
    col(z0 + 0.03, z1 + (inf < 0.5 ? -0.03 : 0), x1 + off, -Math.PI / 2);
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), ejeY = new THREE.Vector3(0, 1, 0);
    var n = Math.min(listaPiezas.length, MAX_PIEZAS), visibles = 0;
    for (var i = 0; i < n; i++) {
      var pz = listaPiezas[i];
      var orden = i / n;
      var t = fase >= 8 ? 1 : clamp((corona * 1.25 - orden * 0.75) / 0.35, 0, 1);
      if (t <= 0) continue;
      var caida = Math.pow(1 - t, 3) * 0.9;   // (ronda 5: sin rebote; con él, cada pieza se hundía 9 cm en el muro)
      q.setFromAxisAngle(ejeY, pz.rot);
      s.set(pz.len, 1, 1);
      p.set(pz.x, 0.012 + caida, pz.z);
      m.compose(p, q, s);
      piezas.setMatrixAt(visibles++, m);
    }
    piezas.count = visibles;
    piezas.instanceMatrix.needsUpdate = true;
  }

  function construirFerralla(L, W, D, playa, cz) {
    var pts = [], sep = 0.25, x0 = -L / 2, z0 = -W / 2, i, x, y, z, d;
    var off = 0.06;
    var pr = function (xx) { return -profundidad(xx, L, D, playa) + off; };
    // ronda 3 («una rejilla de una sola capa, como una valla»): doble parrilla (a 6 y a 17 cm del terreno, la de
    // dentro desplazada media cuadrícula) y las esperas que asoman 30 cm sobre la coronación para atar la viga
    function capa(offC, des) {
      var prC = function (xx) { return -profundidad(xx, L, D, playa) + offC; };
      for (z = z0 + 0.12 + des; z < -z0; z += sep) for (x = x0; x < -x0 - 0.01; x += 0.2) pts.push(x, prC(x), z + cz, Math.min(x + 0.2, -x0), prC(Math.min(x + 0.2, -x0)), z + cz);
      for (x = x0 + 0.12 + des; x < -x0; x += sep) pts.push(x, prC(x), z0 + cz, x, prC(x), -z0 + cz);
      [z0 + offC, -z0 - offC].forEach(function (zw) {
        for (x = x0 + 0.1 + des; x < -x0; x += sep) { d = prC(x); pts.push(x, d, zw + cz, x, -0.05, zw + cz); }
        for (y = -0.15 - des; y > -D; y -= sep) for (x = x0; x < -x0 - 0.01; x += 0.2) { var xa = x, xb = Math.min(x + 0.2, -x0); if (prC(xa) < y && prC(xb) < y) pts.push(xa, y, zw + cz, xb, y, zw + cz); }
      });
      [x0 + offC, -x0 - offC].forEach(function (xw) {
        var dd = prC(xw);
        for (z = z0 + 0.1 + des; z < -z0; z += sep) pts.push(xw, dd, z + cz, xw, -0.05, z + cz);
        for (y = -0.15 - des; y > dd; y -= sep) pts.push(xw, y, z0 + cz, xw, y, -z0 + cz);
      });
    }
    capa(off, 0); capa(off + 0.11, sep / 2);
    for (x = x0 + 0.1; x < -x0; x += sep * 2) [z0 + off, -z0 - off].forEach(function (zw) { pts.push(x, -0.05, zw + cz, x, 0.25, zw + cz); });
    for (z = z0 + 0.1; z < -z0; z += sep * 2) [x0 + off, -x0 - off].forEach(function (xw) { pts.push(xw, -0.05, z + cz, xw, 0.25, z + cz); });
    // tramos seguidos en la misma dirección, una sola barra; cada barra, un prisma de 22 mm
    // (un redondo del 12 engordado para que se lea a la distancia de la obra)
    var GR = 0.022, barras = [], k, dx, dy, dz, l, u;
    for (k = 0; k < pts.length; k += 6) {
      dx = pts[k + 3] - pts[k]; dy = pts[k + 4] - pts[k + 1]; dz = pts[k + 5] - pts[k + 2];
      l = Math.hypot(dx, dy, dz); if (l < 1e-4) continue;
      u = barras[barras.length - 1];
      if (u && Math.abs(u[3] - pts[k]) + Math.abs(u[4] - pts[k + 1]) + Math.abs(u[5] - pts[k + 2]) < 1e-5) {
        var ux = u[3] - u[0], uy = u[4] - u[1], uz = u[5] - u[2], ul = Math.hypot(ux, uy, uz);
        if ((ux * dx + uy * dy + uz * dz) / (ul * l) > 0.99995) { u[3] = pts[k + 3]; u[4] = pts[k + 4]; u[5] = pts[k + 5]; continue; }
      }
      barras.push(pts.slice(k, k + 6));
    }
    mallaFerralla(barras.length);
    var m4 = new THREE.Matrix4(), pm = new THREE.Vector3(), dir = new THREE.Vector3(), qb = new THREE.Quaternion(), sb = new THREE.Vector3(), ejeX = new THREE.Vector3(1, 0, 0);
    var rnd = aleatorio(29);
    barras.forEach(function (b, i) {
      // turno: avanza de la zona de pie a la honda, primero el fondo y luego las paredes, con algo de azar
      var cx = (b[0] + b[3]) / 2, cy = (b[1] + b[4]) / 2, enPared = cy > pr(cx) + 0.05;
      revFerralla.array[i] = clamp((cx - x0) / L * 0.76 + (enPared ? 0.13 : 0) + rnd() * 0.08, 0, 1);
      dir.set(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
      var lb = dir.length(); dir.divideScalar(lb);
      qb.setFromUnitVectors(ejeX, dir);
      pm.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2);
      sb.set(lb + GR, GR, GR);
      ferralla.setMatrixAt(i, m4.compose(pm, qb, sb));
    });
    ferralla.instanceMatrix.needsUpdate = true;
    revFerralla.needsUpdate = true;
    nFerralla = barras.length;
  }
  Object.assign(S, { ptsEncuadre, ptsVaso });
}
