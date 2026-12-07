/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · obra.js
   Obra paso a paso: estacas, cordel, montón de tierra, ferralla y disposición de toda la
   escena para la fase de obra P (0..8, 8 = terminada), con los puntos para encuadrar.
   ========================================================================== */
import * as THREE from 'three';
import { abollar, clamp, easeOutBack, lerp, profundidad, suave } from './base.js';

export function crearObra(S) {
  const { MAX_PIEZAS, Z_BORDE, actual, actualizarMarco, actualizarRect, actualizarVaso, agua, aguaCanal, bombaCalor, canal, caseta, cesped, colocarJardin, desborde, faroles, focos, grupoCascada, halo, listaPiezas, lucesJardin, luzPiscina, mat, matAgua, matCascada, matDesborde, matHalo, matVaso, mobiliario, muroCen, muroDer, muroIzq, palmera1, palmera2, parcheCesped, pavimento, peldanos, piezas, pretilDer, pretilIzq, scene, sombrilla, tierraObra, trazo, tumbona1, tumbona2, vaso } = S;
  Object.assign(S, { disponer });
  /* Obra: estacas, cordel, montón de tierra y ferralla */
  var estacas = []; for (var ie = 0; ie < 8; ie++) { var es = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.7, 0.05), mat.estaca); es.castShadow = true; scene.add(es); estacas.push(es); }
  var cordeles = []; for (var ic = 0; ic < 4; ic++) { var co = new THREE.Mesh(new THREE.BoxGeometry(1, 0.014, 0.014), mat.cordel); scene.add(co); cordeles.push(co); }
  var monton = new THREE.Mesh(abollar(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0.18, 77), mat.tierra);
  monton.castShadow = true; monton.receiveShadow = true; scene.add(monton);
  // ferralla: barras instanciadas (caja unitaria estirada en cada tramo); se rehace si cambia el vaso
  var barra = new THREE.BoxGeometry(1, 1, 1), ferralla = null, capFerralla = 0, nFerralla = 0, claveFerralla = '';
  function mallaFerralla(n) {
    if (ferralla && n <= capFerralla) return;
    if (ferralla) { scene.remove(ferralla); ferralla.dispose(); }
    capFerralla = Math.ceil(n * 1.3 / 256) * 256;
    ferralla = new THREE.InstancedMesh(barra, mat.ferralla, capFerralla);
    ferralla.castShadow = true; ferralla.receiveShadow = true;
    ferralla.customDepthMaterial = mat.ferrallaSombra;
    ferralla.frustumCulled = false; ferralla.visible = false; ferralla.count = 0;
    scene.add(ferralla);
  }

  /* ------------------------------------------------- disposición (layout) */
  S.geoSucia = true;
  S.marco = { x0: -4, x1: 4, z0: -1.4, z1: 2.6, cz: 0.6, nivel: -0.14 };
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
    var tr = [lerp(x0, obraRect[0], abre), lerp(z0, obraRect[1], abre), lerp(x1, obraRect[2], abre), lerp(z1, obraRect[3], abre)];
    var huecoCesped = fase >= 1 ? [lerp(tr[0], pavFinal[0], cierre), lerp(tr[1], pavFinal[1], cierre), lerp(tr[2], pavFinal[2], cierre), lerp(tr[3], pavFinal[3], cierre)] : pavFinal;
    actualizarMarco(cesped.geometry, [-150, -160, 150, Z_BORDE], fase >= 1 ? huecoCesped : obraRect, -0.015, 4);
    parcheCesped.visible = fase < 1;
    if (fase < 1) actualizarRect(parcheCesped.geometry, obraRect, -0.015, 4);
    tierraObra.visible = fase >= 1 && fase < 6;
    if (tierraObra.visible) actualizarMarco(tierraObra.geometry, huecoCesped, piscinaRect, -0.008, 3);
    pavimento.visible = fase >= 5;
    if (pavimento.visible) actualizarMarco(pavimento.geometry, pavRect, piscinaRect, 0, S.escalaSuelo);
    colocarJardin(pavFinal, obraRect, x1, fase);

    // replanteo: estacas, cordel y trazo
    var rep = f(0), quitar = suave(0.0, 0.25, f(1));
    var esquinas = [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [0, z0], [x1, cz], [0, z1], [x0, cz]];
    estacas.forEach(function (e, i) {
      var s = suave(i * 0.05, i * 0.05 + 0.25, rep) * (1 - quitar);
      e.visible = s > 0.01;
      var dx = esquinas[i][0] === x0 ? -0.25 : esquinas[i][0] === x1 ? 0.25 : 0;
      var dz = esquinas[i][1] === z0 ? -0.25 : esquinas[i][1] === z1 ? 0.25 : 0;
      e.position.set(esquinas[i][0] + dx, 0.35 * s - 0.02, esquinas[i][1] + dz);
      e.scale.y = Math.max(s, 0.001);
    });
    var lados = [[x0, z0 - 0.25, x1, z0 - 0.25], [x1 + 0.25, z0, x1 + 0.25, z1], [x1, z1 + 0.25, x0, z1 + 0.25], [x0 - 0.25, z1, x0 - 0.25, z0]];
    cordeles.forEach(function (c, i) {
      var s = suave(0.35 + i * 0.06, 0.6 + i * 0.06, rep) * (1 - quitar);
      c.visible = s > 0.01;
      var a = lados[i], lx = a[2] - a[0], lz = a[3] - a[1], len = Math.hypot(lx, lz) + 0.5;
      c.scale.x = Math.max(len * s, 0.001);
      c.position.set(a[0] + lx * s / 2 + (lx ? Math.sign(lx) * -0.25 * (1 - s) : 0), 0.26, a[1] + lz * s / 2);
      c.rotation.y = -Math.atan2(lz, lx);
    });
    trazo.visible = fase < 1.3 && rep > 0.6;
    if (trazo.visible) {
      var g = 0.05 * suave(0.6, 0.9, rep);
      actualizarMarco(trazo.geometry, [x0 - g, z0 - g, x1 + g, z1 + g], [x0 + g, z0 + g, x1 - g, z1 - g], -0.006, 1);
    }

    // montón de tierra
    var mt = suave(0.1, 0.9, f(1)) * (1 - suave(0.2, 0.7, f(5)));
    monton.visible = mt > 0.01;
    monton.scale.set(1.6 * (0.4 + 0.6 * mt), 0.95 * mt + 0.001, 1.3 * (0.4 + 0.6 * mt));
    monton.position.set(x1 + 2.6, -0.02, Math.min(z1, Z_BORDE - 0.6) - 0.9);

    // ferralla
    // (se coloca barra a barra en la fase 2 y la gunita la va tapando en la 3: ver bajoGunita en materiales.js)
    var fe = f(2), verFerralla = fase >= 2 && matVaso.uniforms.uHorm.value < 0.999;
    if (verFerralla) {
      var claveF = [L, W, D, playa, cz].map(function (v) { return v.toFixed(3); }).join();
      if (claveF !== claveFerralla) { claveFerralla = claveF; construirFerralla(L, W, D, playa, cz); }
    }
    if (ferralla) {
      ferralla.visible = verFerralla;
      ferralla.count = verFerralla ? Math.floor(nFerralla * suave(0, 0.85, fe)) : 0;
    }

    // agua
    var lleno = suave(0.05, 0.92, f(6));
    var nivelAgua = lerp(-D - 0.02, nivel, lleno);
    agua.visible = fase >= 6 && lleno > 0.001;
    matVaso.uniforms.uAgua.value = agua.visible ? 1 : 0;
    matVaso.uniforms.uNivel.value = nivelAgua;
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
    var pretilH = 0.5;
    pretilIzq.scale.set(150 + gap0, pretilH, 0.24); pretilIzq.position.set((-150 + gap0) / 2, pretilH / 2, Z_BORDE + 0.15);
    pretilDer.scale.set(150 - gap1, pretilH, 0.24); pretilDer.position.set((150 + gap1) / 2, pretilH / 2, Z_BORDE + 0.15);
    var vd = inf * (fase >= 7 ? 1 : 0);
    desborde.visible = canal.visible = aguaCanal.visible = vd > 0.01;
    desborde.scale.set(L, 1.06, 1); desborde.position.set(0, -0.04 - 0.53, Z_BORDE + 0.31);
    matDesborde.uniforms.uOpac.value = vd; matDesborde.uniforms.uAncho.value = L; matDesborde.uniforms.uAlto.value = 1.06;
    canal.scale.set(L + 0.4, 0.4, 0.62); canal.position.set(0, -1.32, Z_BORDE + 0.62);
    aguaCanal.scale.set(L + 0.2, 1, 0.5); aguaCanal.position.set(0, -1.11, Z_BORDE + 0.6);
    matAgua.uniforms.uBorde.value.set(Z_BORDE + 0.3, inf * lleno, 0, 0);

    // cascada
    var vc = actual.casc * (fase >= 7 ? 1 : 0);
    grupoCascada.visible = actual.casc > 0.01 && fase >= 5.5;
    grupoCascada.position.set(x1 + 0.32, 0, cz);
    grupoCascada.scale.set(1, Math.max(actual.casc, 0.001), 1);
    matCascada.uniforms.uOpac.value = vc;
    // la lámina de la cascada llega al agua a 0,59 m de la pared y mide 1,2 m de ancho
    matAgua.uniforms.uCaida.value.set(x1 - 0.59, cz, vc, 0.55);

    // playa
    var orilla = x0 + Math.min(2.4, L * 0.3) * playa * (0.14 / 0.42);
    matAgua.uniforms.uOrilla.value.set(orilla, playa > 0.5 ? lleno : 0, 0, 0);

    // escalera de obra (en la esquina poco profunda; con playa, en la honda)
    var enHonda = playa > 0.5;
    var sube = actual.esc * (fase >= 5 ? 1 : 0);
    peldanos.forEach(function (m, k) {
      var ancho = 1.3, huella = 0.36 * (k + 1), alto = 0.3 * (k + 1);
      var fondo = enHonda ? D : Math.min(1.1, D);
      var h = fondo - alto + 0.02;
      m.visible = sube > 0.01;
      m.scale.set(ancho, Math.max(h, 0.01), huella);
      var bx = enHonda ? x1 - ancho / 2 - 0.0 : x0 + ancho / 2 + (playa > 0.5 ? 0 : 0);
      m.position.set(bx, -fondo + h / 2 - (1 - sube) * (h + 0.05), z0 + huella / 2);
      var pmin = matAgua.uniforms.uPeldMin.value[k], pmax = matAgua.uniforms.uPeldMax.value[k];
      if (m.visible) { pmin.set(bx - ancho / 2, m.position.y - h / 2, z0); pmax.set(bx + ancho / 2, m.position.y + h / 2, z0 + huella); }
      else { pmin.set(0, -99, 0); pmax.set(0, -99, 0); }
    });

    // mobiliario y faroles (alrededor del pavimento)
    var vm = fase >= 7 ? easeOutBack(suave(0.0, 0.7, f(7) * 1.0)) : 0;
    if (fase >= 8) vm = 1;
    mobiliario.visible = vm > 0.01;
    mobiliario.scale.setScalar(Math.max(vm, 0.001));
    mobiliario.position.set(0, 0, 0);
    var zSol = clamp(cz, z0 - mN + 1.5, Z_BORDE - 1.5);
    tumbona1.position.set(x0 - 1.5, 0, zSol - 0.55);
    tumbona2.position.set(x0 - 1.5, 0, zSol + 0.55);
    sombrilla.position.set(x0 - 2.5, 0, Math.min(zSol + 1.45, Z_BORDE - 0.45));
    var esqP = [[pavFinal[0] + 0.25, pavFinal[1] + 0.25], [pavFinal[2] - 0.25, pavFinal[1] + 0.25], [pavFinal[0] + 0.25, Z_BORDE - 0.35], [pavFinal[2] - 0.25, Z_BORDE - 0.35]];
    faroles.forEach(function (fa, i) { fa.position.set(esqP[i][0], 0, esqP[i][1]); fa.visible = fase >= 5.6; });
    lucesJardin[0].position.set(esqP[0][0], 0.6, esqP[0][1]);
    lucesJardin[1].position.set(esqP[1][0], 0.6, esqP[1][1]);

    // caseta, bomba de calor y focos
    var vcas = fase >= 5 ? easeOutBack(suave(0.3, 0.9, f(5))) : 0;
    if (fase >= 6) vcas = 1;
    caseta.visible = vcas > 0.01; caseta.scale.setScalar(Math.max(vcas, 0.001));
    bombaCalor.visible = actual.bomba > 0.01 && fase >= 8;
    bombaCalor.scale.setScalar(Math.max(easeOutBack(actual.bomba), 0.001));
    var yLed = nivel - 0.45;
    var pl = [[x0 + L * 0.3, z0 + 0.012, 0], [x0 + L * 0.7, z0 + 0.012, 0], [x0 + L * 0.3, z1 - 0.012, Math.PI], [x0 + L * 0.7, z1 - 0.012, Math.PI]];
    focos.forEach(function (fo, i) {
      fo.position.set(pl[i][0], yLed, pl[i][1]); fo.rotation.set(0, pl[i][2], 0);
      fo.visible = actual.led > 0.5 && fase >= 6;
      matVaso.uniforms.uLeds.value[i].set(pl[i][0], yLed, pl[i][1] + (i < 2 ? 0.25 : -0.25));
      matAgua.uniforms.uFocos.value[i].set(pl[i][0], yLed, pl[i][1] + (i < 2 ? -0.012 : 0.012));
    });
    matAgua.uniforms.uFocosOn.value = actual.led > 0.5 ? 1 : 0;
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
      var caida = (1 - easeOutBack(t)) * 0.9;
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
    for (z = z0 + 0.12; z < -z0; z += sep) for (x = x0; x < -x0 - 0.01; x += 0.2) pts.push(x, pr(x), z + cz, Math.min(x + 0.2, -x0), pr(Math.min(x + 0.2, -x0)), z + cz);
    for (x = x0 + 0.12; x < -x0; x += sep) pts.push(x, pr(x), z0 + cz, x, pr(x), -z0 + cz);
    [z0 + off, -z0 - off].forEach(function (zw) {
      for (x = x0 + 0.1; x < -x0; x += sep) { d = pr(x); pts.push(x, d, zw + cz, x, -0.05, zw + cz); }
      for (y = -0.15; y > -D; y -= sep) for (x = x0; x < -x0 - 0.01; x += 0.2) { var xa = x, xb = Math.min(x + 0.2, -x0); if (pr(xa) < y && pr(xb) < y) pts.push(xa, y, zw + cz, xb, y, zw + cz); }
    });
    [x0 + off, -x0 - off].forEach(function (xw) {
      var dd = pr(xw);
      for (z = z0 + 0.1; z < -z0; z += sep) pts.push(xw, dd, z + cz, xw, -0.05, z + cz);
      for (y = -0.15; y > dd; y -= sep) pts.push(xw, y, z0 + cz, xw, y, -z0 + cz);
    });
    // tramos seguidos en la misma dirección, una sola barra; cada barra, una caja de 16 mm de canto
    // (un redondo del 12 algo engordado para que no desaparezca a la distancia de la obra)
    var GR = 0.016, barras = [], k, dx, dy, dz, l, u;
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
    barras.forEach(function (b, i) {
      dir.set(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
      var lb = dir.length(); dir.divideScalar(lb);
      qb.setFromUnitVectors(ejeX, dir);
      pm.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2);
      sb.set(lb + GR, GR, GR);
      ferralla.setMatrixAt(i, m4.compose(pm, qb, sb));
    });
    ferralla.instanceMatrix.needsUpdate = true;
    nFerralla = barras.length;
  }
  Object.assign(S, { ptsEncuadre, ptsVaso });
}
