/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · jardin.js
   Vegetación mediterránea (palmeras, olivo, cipreses, arbustos), mobiliario (tumbonas,
   sombrilla, faroles, caseta, bomba de calor), pasos de piedra, lavanda y su colocación por fase.
   ========================================================================== */
import * as THREE from 'three';
import { C, abollar, aleatorio } from './base.js';
import { crearMaterialesPalmera, crearPalmera } from './vegetacion.js';
import { crearFollaje, crearMatFollaje, variar } from './follaje.js';
import { RELLENO } from './pbr.js';

export function crearJardin(S) {
  const { RBG, Z_BORDE, mat, scene, std } = S;
  Object.assign(S, { colocarJardin });
  /* Vegetación mediterránea */
  var rv = aleatorio(21);
  /* Árboles y matas de hojas de geometría (follaje.js); en móvil y nivel 1, la mitad de hojas */
  var ligeraV = S.calidad.movil || S.nivel < 2, kH = ligeraV ? 0.5 : 1;
  var matArbusto = crearMatFollaje(S, { rugosidad: 0.72, clave: 'arbusto' });
  var matOlivoH = crearMatFollaje(S, { rugosidad: 0.6, enves: new THREE.Color(1.55, 1.62, 1.45), clave: 'olivo' });
  var matCipres = crearMatFollaje(S, { rugosidad: 0.85, clave: 'cipres' });
  var matLavanda = crearMatFollaje(S, { rugosidad: 0.85, viento: true, clave: 'lavanda' });
  // corteza CC0 del olivo (bark_brown_02, Poly Haven) cuando llega; hasta entonces, texturas de 1 × 1
  var matCorteza = new THREE.MeshStandardMaterial({ color: '#9C9488', roughness: 1, map: RELLENO.col, normalMap: RELLENO.nor, roughnessMap: RELLENO.arm, aoMap: RELLENO.arm });
  matCorteza.normalScale.set(1.5, 1.5);
  S.texturasArboles = function () {
    if (!S.conTexturas) return Promise.resolve();
    return S.pbr.cargar('corteza-olivo', '512').then(function (t) {
      if (!t) return;
      matCorteza.map = t.map || RELLENO.col; matCorteza.normalMap = t.normalMap || RELLENO.nor;
      matCorteza.roughnessMap = matCorteza.aoMap = t.armMap || RELLENO.arm; matCorteza.color.set('#D8D2C8');
      S.sombraSucia = true; S.despertar && S.despertar();
    });
  };
  /* Rama o tronco: tubo por una curva con el radio de cada anillo y UV a escala de la corteza (1 m) */
  function rama(puntos, r0, r1, segs) {
    var curva = new THREE.CatmullRomCurve3(puntos), largo = curva.getLength();
    var g = new THREE.TubeGeometry(curva, segs, 1, 7, false), p = g.attributes.position, uv = g.attributes.uv, c = new THREE.Vector3();
    for (var i = 0; i <= segs; i++) {
      var t = i / segs, rr = r0 + (r1 - r0) * Math.pow(t, 0.8);
      curva.getPointAt(t, c);
      for (var j = 0; j <= 7; j++) {
        var k = i * 8 + j, nudo = 1 + 0.12 * Math.sin(t * largo * 9 + j * 1.7) * Math.sin(j * 2.3 + t * 5);
        p.setXYZ(k, c.x + (p.getX(k) - c.x) * rr * nudo, c.y + (p.getY(k) - c.y) * rr * nudo, c.z + (p.getZ(k) - c.z) * rr * nudo);
        uv.setXY(k, uv.getX(k) * largo, uv.getY(k) * Math.max(0.25, 2 * Math.PI * rr));
      }
    }
    g.computeVertexNormals();
    var m = new THREE.Mesh(g, matCorteza); m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  var V3 = function (x, y, z) { return new THREE.Vector3(x, y, z); };
  /* Olivo centenario: tronco retorcido y hueco que se abre en tres brazos; copa rala de hojas estrechas,
     verde grisáceo por el haz y plateadas por el envés, en 7 grupos al final de las ramas */
  function crearOlivo(semilla) {
    var g = new THREE.Group(), r = aleatorio(semilla), F = crearFollaje(semilla);
    g.add(rama([V3(0, -0.1, 0), V3(0.08, 0.5, 0.05), V3(-0.06, 1.0, 0.1), V3(0.05, 1.35, 0)], 0.3, 0.2, 14));
    var puntas = [];
    [[1.1, 0.2], [-1.0, 0.5], [0.2, -1.1]].forEach(function (d, i) {
      var a = V3(0.05, 1.3, 0), b = V3(d[0] * 0.55, 2.0 + r() * 0.2, d[1] * 0.55), c = V3(d[0] * 1.05, 2.6 + r() * 0.3, d[1] * 1.05);
      g.add(rama([a, b, c], 0.17, 0.06, 10));
      puntas.push(c);
      var s1 = V3(d[0] * 0.5 + (r() - 0.5) * 0.8, 2.9 + r() * 0.3, d[1] * 0.5 + (r() - 0.5) * 0.8);
      g.add(rama([b, s1], 0.08, 0.03, 6)); puntas.push(s1);
    });
    puntas.push(V3(0, 3.15, 0));
    puntas.forEach(function (c, i) {
      var rad = V3(0.85 + r() * 0.3, 0.6 + r() * 0.2, 0.85 + r() * 0.3), centro = V3(c.x, c.y + 0.15, c.z);
      // copa rala: hojas por todo el volumen (no solo en la cáscara) y un núcleo pequeño que no se ve
      F.nucleo({ centro: centro, radios: rad.clone().multiplyScalar(0.32), c: new THREE.Color('#5B664C'), segs: 8 });
      F.hojas({ centro: centro, radios: rad, n: Math.round(1500 * kH), largo: 0.11, ancho: 0.03, caida: 0.015, arriba: 0.1, hondo: 0.65, bultos: 0.35, haciaFuera: 0.3,
        color: function (rr) { return variar('#6E7C58', rr, 0.22, 0.05); } });
    });
    var copa = new THREE.Mesh(F.geometria(), matOlivoH); copa.castShadow = true; copa.receiveShadow = true;
    g.add(copa);
    return g;
  }
  /* Ciprés mediterráneo: columna densa de ramillas escamosas verde oscuro sobre un núcleo liso */
  function crearCipres(alto, semilla) {
    var F = crearFollaje(semilla), r = F.rnd;
    var radio = function (t) { return 0.62 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.98 + 0.02)), 0.75) * (1 - t * 0.35); };
    var perfil = [];
    for (var i = 0; i <= 14; i++) { var t = i / 14; perfil.push(new THREE.Vector2(radio(t) * 0.84, t * alto * 0.985)); }
    // núcleo: el torno de siempre, más oscuro, con normales de columna
    var nucleo = new THREE.LatheGeometry(perfil, 12), np = nucleo.attributes.position, nn = nucleo.attributes.normal;
    var tmp = new THREE.Vector3();
    var n = Math.round(2300 * kH);
    for (var k = 0; k < n; k++) {
      var t = Math.pow(r(), 0.9), a = r() * Math.PI * 2, rr = radio(t);
      var b = 1 + 0.25 * (Math.sin(a * 3 + t * 17 + semilla) * 0.5 + Math.sin(t * 31 - a * 2) * 0.5);
      var P = V3(Math.cos(a) * rr * (0.85 + 0.2 * r()) * b, t * alto, Math.sin(a) * rr * (0.85 + 0.2 * r()) * b);
      var Nn = V3(Math.cos(a), 0.25 + (t > 0.85 ? 1.2 : 0), Math.sin(a)).normalize();
      var D = V3(Nn.x * 0.4 + (r() - 0.5) * 0.5, 0.9, Nn.z * 0.4 + (r() - 0.5) * 0.5).normalize();
      var W = Nn.clone().addScaledVector(D, -Nn.dot(D)).normalize();
      F.hoja(P, D, W, 0.16 * (0.8 + r() * 0.4), 0.08, 0.0, Nn, variar('#2E4A2C', r, 0.25, 0.05), variar('#3F6038', r, 0.2, 0.05), 0, 0);
    }
    var geoH = F.geometria();
    var gm = new THREE.Group();
    var mN = new THREE.Mesh(nucleo, new THREE.MeshStandardMaterial({ color: '#1D3020', roughness: 1 }));
    var mH = new THREE.Mesh(geoH, matCipres);
    [mN, mH].forEach(function (m) { m.castShadow = true; m.receiveShadow = true; gm.add(m); });
    return gm;
  }
  /* Arbusto (pitósporo o mirto) y buganvilla: mata densa de hojas sobre un núcleo oscuro; la buganvilla
     lleva brácteas fucsias por fuera y arriba */
  function crearArbusto(semilla, esc, buganvilla) {
    var F = crearFollaje(semilla), rad = V3(0.68 * esc, 0.5 * esc, 0.62 * esc), centro = V3(0, 0.44 * esc, 0);
    F.nucleo({ centro: centro, radios: rad.clone().multiplyScalar(0.8), c: new THREE.Color('#33492A') });
    F.hojas({ centro: centro, radios: rad, n: Math.round(1800 * kH * esc), largo: 0.088, ancho: 0.046, caida: 0.012, arriba: 0.35, hondo: 0.25,
      color: function (rr, R) {
        if (buganvilla && R.y > -0.2 && rr() < 0.5) return variar(rr() < 0.5 ? '#C2347E' : '#D4509A', rr, 0.18, 0.04);
        return variar('#4C6A35', rr, 0.24, 0.06);
      } });
    var m = new THREE.Mesh(F.geometria(), matArbusto); m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  // palmeras canarias procedurales (vegetacion.js); menos frondas y folíolos en móvil y nivel 1
  var matsPalmera = crearMaterialesPalmera(S), ligera = S.calidad.movil || S.nivel < 2;
  var detallePalmera = { frondas: ligera ? 18 : 26, foliolos: ligera ? 26 : 40 };
  var palmera1 = crearPalmera(S, matsPalmera, Object.assign({ alto: 6.4, curva: 0.65, semilla: 4 }, detallePalmera)); scene.add(palmera1);
  var palmera2 = crearPalmera(S, matsPalmera, Object.assign({ alto: 5.3, curva: 0.45, semilla: 8 }, detallePalmera)); palmera2.rotation.y = 0.7; scene.add(palmera2);
  var olivo = crearOlivo(15); olivo.position.set(-14.5, 0, -3.2); scene.add(olivo);
  [-14, -10.8, -7.6].forEach(function (z, i) { var c = crearCipres(5.4 + (i % 3) * 0.7, 80 + i); c.position.set(-18, 0, z); c.rotation.y = i * 2.1; scene.add(c); });
  // arbustos y buganvilla junto al pretil, solo del lado del solárium (en la portada quedan lejos del titular)
  for (var ia = 0; ia < 7; ia++) {
    var arb = crearArbusto(30 + ia, 0.8 + rv() * 0.55, ia === 1 || ia === 4);
    arb.position.set(-(11 + ia * 1.5 + rv() * 0.8), 0, Z_BORDE - 0.75 - rv() * 0.45); arb.rotation.y = rv() * 6.28;
    scene.add(arb);
  }

  /* Mobiliario: tumbonas, sombrilla, faroles, caseta de depuradora y bomba de calor */
  function caja(w, h, d, m, r) { return new THREE.Mesh(RBG && r ? new RBG(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d), m); }
  function crearTumbona() {
    var g = new THREE.Group();
    var marco = caja(1.95, 0.08, 0.68, mat.blanco, 0.03); marco.position.set(0, 0.3, 0);
    var cojin = caja(1.25, 0.1, 0.62, mat.cojin, 0.045); cojin.position.set(-0.3, 0.39, 0);
    var resp = caja(0.74, 0.1, 0.62, mat.cojin, 0.045); resp.position.set(0.6, 0.6, 0); resp.rotation.z = 0.6;
    var toalla = caja(0.6, 0.025, 0.5, mat.flotador, 0.01); toalla.position.set(0.58, 0.67, 0); toalla.rotation.z = 0.6;
    g.add(marco, cojin, resp, toalla);
    [[-0.85, -0.28], [-0.85, 0.28], [0.85, -0.28], [0.85, 0.28]].forEach(function (p) {
      var pata = caja(0.05, 0.28, 0.05, mat.blanco); pata.position.set(p[0], 0.14, p[1]); g.add(pata);
    });
    g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  function coloresPorSector(geo, sectores, colA, colB, eje) {
    var g = geo.toNonIndexed(), p = g.attributes.position, cols = new Float32Array(p.count * 3);
    for (var f = 0; f < p.count / 3; f++) {
      var cx = 0, cz = 0;
      for (var v = 0; v < 3; v++) { cx += p.getX(f * 3 + v); cz += eje === 'xy' ? p.getY(f * 3 + v) : p.getZ(f * 3 + v); }
      var ang = Math.atan2(cz, cx) + Math.PI;
      var c = (Math.floor(ang / (Math.PI * 2) * sectores) % 2) ? colA : colB;
      for (v = 0; v < 3; v++) cols.set([c.r, c.g, c.b], (f * 3 + v) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    g.computeVertexNormals();
    return g;
  }
  var colSol = C('#FFC83D'), colBlanco = C('#FAFAF6');
  function crearSombrilla() {
    var g = new THREE.Group();
    var palo = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 2.4, 8), mat.blanco); palo.position.y = 1.2;
    var tela = new THREE.Mesh(coloresPorSector(new THREE.ConeGeometry(1.35, 0.42, 8, 1, true), 8, colSol, colBlanco, 'xz'), mat.vertices);
    tela.position.y = 2.28; tela.castShadow = true;
    var pie = caja(0.42, 0.08, 0.42, mat.gris, 0.02); pie.position.y = 0.04;
    g.add(palo, tela, pie); palo.castShadow = true;
    return g;
  }
  /* Solárium en el extremo de la zona de pie: no tapa la piscina desde el jardín */
  var mobiliario = new THREE.Group(); scene.add(mobiliario);
  var tumbona1 = crearTumbona(), tumbona2 = crearTumbona(), sombrilla = crearSombrilla();
  tumbona1.rotation.y = Math.PI; tumbona2.rotation.y = Math.PI - 0.08;
  mobiliario.add(tumbona1, tumbona2, sombrilla);

  /* Flotador: vinilo hinchable, con una capa de barniz (clearcoat) que da el brillo de plástico mojado */
  var flotador = new THREE.Mesh(coloresPorSector(new THREE.TorusGeometry(0.36, 0.12, 24, 72), 8, colSol, colBlanco, 'xy'),
    new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06 }));
  flotador.geometry.rotateX(Math.PI / 2);
  scene.add(flotador);

  var faroles = [0, 1, 2, 3].map(function () {
    var g = new THREE.Group();
    var cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.5, 10), mat.farol); cuerpo.position.y = 0.25;
    var luz = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.09, 10), mat.faroLuz); luz.position.y = 0.43;
    g.add(cuerpo, luz); cuerpo.castShadow = true; scene.add(g); return g;
  });

  /* Caseta de la depuradora: cuatro paneles que se levantan girando sobre su arista de abajo (como un muro
     prefabricado), el techo que baja a su sitio y la puerta y la rejilla al final. Se monta, no se escala:
     montarCaseta(k) con k de 0 a 1 (obra.js, fase 5). */
  var caseta = new THREE.Group(); scene.add(caseta);
  var panelesCaseta = [], techoCaseta, puertaCaseta, rejillaCaseta;
  (function () {
    var A = 1.7, F = 1.3, H = 1.4, G = 0.1;
    // [ancho, x, z, giro y]: el panel se levanta hacia fuera desde su arista exterior
    [[A, 0, F / 2 - G / 2, 0], [A, 0, -F / 2 + G / 2, Math.PI], [F - 2 * G, A / 2 - G / 2, 0, Math.PI / 2], [F - 2 * G, -A / 2 + G / 2, 0, -Math.PI / 2]].forEach(function (d) {
      var bisagra = new THREE.Group();
      bisagra.position.set(d[1], 0, d[2]); bisagra.rotation.y = d[3];
      var pared = caja(d[0], H, G, mat.revoco, 0.02); pared.position.set(0, H / 2, 0);
      pared.castShadow = true; pared.receiveShadow = true;
      var giro = new THREE.Group(); giro.position.z = G / 2;   // la arista exterior de abajo
      pared.position.z = -G / 2;
      giro.add(pared); bisagra.add(giro); caseta.add(bisagra); panelesCaseta.push(giro);
    });
    techoCaseta = caja(1.9, 0.12, 1.5, mat.revocoSombra, 0.03); techoCaseta.position.y = 1.46;
    techoCaseta.castShadow = true; techoCaseta.receiveShadow = true;
    puertaCaseta = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.1, 0.03), mat.oscuro); puertaCaseta.position.set(0.2, 0.6, 0.66);
    rejillaCaseta = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.03), mat.gris); rejillaCaseta.position.set(-0.45, 1.05, 0.66);
    caseta.add(techoCaseta, puertaCaseta, rejillaCaseta);
  })();
  var curvaCaseta = { panel: function (x) { x = Math.min(Math.max(x, 0), 1); var c = 1.70158; x -= 1; return 1 + (c + 1) * x * x * x + c * x * x; } };
  S.montarCaseta = function (k) {
    caseta.visible = k > 0.001;
    panelesCaseta.forEach(function (g, i) {
      var u = curvaCaseta.panel((k - 0.04 - i * 0.13) / 0.2);
      g.visible = k > 0.04 + i * 0.13;
      g.rotation.x = (1 - u) * Math.PI / 2;   // tumbado hacia fuera → de pie
    });
    var t = Math.min(Math.max((k - 0.62) / 0.2, 0), 1);
    techoCaseta.visible = t > 0;
    techoCaseta.position.y = 1.46 + (1 - t) * (1 - t) * 1.6;
    puertaCaseta.visible = k > 0.86; puertaCaseta.position.z = 0.66 + (1 - Math.min(1, (k - 0.86) / 0.07)) * 0.5;
    rejillaCaseta.visible = k > 0.93;
  };
  caseta.position.set(-12.2, 0, -7.2);
  var bombaCalor = new THREE.Group(); scene.add(bombaCalor);
  (function () {
    var cuerpo = caja(0.98, 0.74, 0.4, mat.gris, 0.03); cuerpo.position.y = 0.37; cuerpo.castShadow = true;
    var vent = new THREE.Mesh(new THREE.CircleGeometry(0.25, 28), mat.oscuro); vent.position.set(-0.17, 0.38, 0.205);
    var aro = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.02, 6, 28), mat.acero); aro.position.copy(vent.position);
    bombaCalor.add(cuerpo, vent, aro);
  })();
  bombaCalor.position.set(-10.6, 0, -6.95);

  /* Jardín: pasos de piedra hacia la casa y un arriate de lavanda junto al pretil */
  var tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3(), EJE_Y = new THREE.Vector3(0, 1, 0);
  var N_PASOS = 13;
  var pasos = new THREE.InstancedMesh(abollar(new THREE.CylinderGeometry(0.3, 0.31, 0.06, 11, 1), 0.22, 41), mat.piedraCamino, N_PASOS);
  pasos.castShadow = true; pasos.receiveShadow = true; pasos.frustumCulled = false; scene.add(pasos);
  var rPasos = aleatorio(57), formaPasos = [];
  for (var ip = 0; ip < N_PASOS; ip++) formaPasos.push({ rot: rPasos() * 3, sx: 0.92 + rPasos() * 0.3, sz: 0.74 + rPasos() * 0.24, dx: (rPasos() - 0.5) * 0.2 });
  // lavanda: mata de hojas estrechas gris verdosas y un abanico de espigas moradas que se mecen (follaje.js);
  // una sola geometría instanciada (26 matas)
  var N_LAV = 26;
  var geoLav = (function () {
    var F = crearFollaje(61), r = F.rnd, centro = V3(0, 0.08, 0);
    F.nucleo({ centro: centro, radios: V3(0.27, 0.2, 0.27), c: new THREE.Color('#56644B'), segs: 10 });
    F.hojas({ centro: centro, radios: V3(0.33, 0.25, 0.33), n: Math.round(340 * (ligeraV ? 0.6 : 1)), largo: 0.065, ancho: 0.02, caida: 0.008, arriba: 0.5, hondo: 0.3,
      color: function (rr) { return variar('#8A9B7D', rr, 0.2, 0.05); } });
    var ARR = V3(0, 1, 0);
    for (var k = 0; k < 34; k++) {
      var fi = r() * Math.PI * 2, th = 0.12 + 0.55 * Math.pow(r(), 0.8), lg = 0.3 + r() * 0.14;
      var d = V3(Math.sin(th) * Math.cos(fi), Math.cos(th), Math.sin(th) * Math.sin(fi));
      var w = V3(-Math.sin(fi), 0, Math.cos(fi));
      var base = V3(d.x * 0.05, 0.1, d.z * 0.05), punta = base.clone().addScaledVector(d, lg);
      F.hoja(base, d, w, lg, 0.007, 0.0, ARR, variar('#7C8C62', r, 0.15, 0.03), null, 0.4, fi);
      var tono = ['#7A5BB8', '#8A6CC6', '#6C4FA6', '#9479CF'][k % 4];
      for (var e = 0; e < 2; e++) {
        var we = e ? w : V3(d.y * Math.cos(fi), -Math.sin(th), d.y * Math.sin(fi)).normalize();
        F.hoja(punta.clone().addScaledVector(d, -0.03), d, we, 0.1, 0.028, 0.0, ARR, variar(tono, r, 0.15, 0.03), variar('#5A3F92', r, 0.1, 0.02), 1, fi);
      }
    }
    return F.geometria();
  })();
  var lavanda = new THREE.InstancedMesh(geoLav, matLavanda, N_LAV);
  lavanda.castShadow = true; lavanda.receiveShadow = true; lavanda.frustumCulled = false; scene.add(lavanda);
  var rLav = aleatorio(71), formaLav = [];
  for (var il = 0; il < N_LAV; il++) formaLav.push({ e: 0.8 + rLav() * 0.4, dz: (rLav() - 0.5) * 0.2, dx: (rLav() - 0.5) * 0.24, rot: rLav() * 6 });
  function colocarJardin(pavFinal, obraRect, x1, fase) {
    var obras = fase < 5.8;
    var dentro = function (x, z) { return x > obraRect[0] - 0.35 && x < obraRect[2] + 0.35 && z > obraRect[1] - 0.35; };
    // camino: curva suave desde el borde del pavimento hacia la casa
    var ax = x1 - 1.0, az = pavFinal[1] - 0.5, bx = x1 - 1.9, bz = pavFinal[1] - 4.6, cx = x1 + 3.3, cz = pavFinal[1] - 9.2;
    var n = 0;
    for (var i = 0; i < N_PASOS; i++) {
      var t = i / (N_PASOS - 1), u = 1 - t, f = formaPasos[i];
      var px = u * u * ax + 2 * u * t * bx + t * t * cx + f.dx, pz = u * u * az + 2 * u * t * bz + t * t * cz;
      if (obras && dentro(px, pz)) continue;
      // encajada en el césped (asoma 2-3 cm) y con su sombra de contacto en el césped (materiales.js)
      tmpQ.setFromAxisAngle(EJE_Y, f.rot); tmpS.set(f.sx, 1, f.sz); tmpP.set(px, -0.02, pz);
      if (S.uPasos) { S.uPasos.uPasosA.value[n].set(px, pz, Math.cos(f.rot), Math.sin(f.rot)); S.uPasos.uPasosB.value[n].set(0.31 * f.sx, 0.31 * f.sz); }
      pasos.setMatrixAt(n++, tmpM.compose(tmpP, tmpQ, tmpS));
    }
    pasos.count = n; pasos.instanceMatrix.needsUpdate = true;
    if (S.uPasos) for (var iq = n; iq < N_PASOS; iq++) S.uPasos.uPasosA.value[iq].set(0, -999, 1, 0);
    // lavanda: dos filas al tresbolillo junto al pretil, pasado el pavimento
    n = 0;
    for (var k = 0; k < N_LAV; k++) {
      var fl = formaLav[k], fila = k % 2;
      var lx = pavFinal[2] + 0.75 + Math.floor(k / 2) * 0.64 + fila * 0.32 + fl.dx, lz = Z_BORDE - 0.5 - fila * 0.54 + fl.dz;
      if (obras && lx < obraRect[2] + 1.6) continue;
      tmpQ.setFromAxisAngle(EJE_Y, fl.rot);
      tmpS.set(fl.e, fl.e, fl.e); tmpP.set(lx, -0.01, lz);
      lavanda.setMatrixAt(n++, tmpM.compose(tmpP, tmpQ, tmpS));
    }
    lavanda.count = n; lavanda.instanceMatrix.needsUpdate = true;
  }
  Object.assign(S, { palmera1, palmera2, mobiliario, tumbona1, tumbona2, sombrilla, flotador, faroles, caseta, bombaCalor });
}
