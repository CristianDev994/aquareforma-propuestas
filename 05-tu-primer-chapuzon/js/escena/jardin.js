/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · jardin.js
   Vegetación mediterránea (palmeras, olivo, cipreses, arbustos), mobiliario (tumbonas,
   sombrilla, faroles, caseta, bomba de calor), pasos de piedra, lavanda y su colocación por fase.
   ========================================================================== */
import * as THREE from 'three';
import { C, abollar, aleatorio } from './base.js';

export function crearJardin(S) {
  const { RBG, Z_BORDE, mat, scene, std } = S;
  Object.assign(S, { colocarJardin });
  /* Vegetación mediterránea */
  var rv = aleatorio(21);
  function crearPalmera(alto, curva, semilla) {
    var g = new THREE.Group();
    var tr = new THREE.CylinderGeometry(0.13, 0.21, alto, 9, 14);
    var p = tr.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var y = p.getY(i) + alto / 2, t = y / alto;
      p.setXYZ(i, p.getX(i) + curva * t * t, y, p.getZ(i));
    }
    tr.computeVertexNormals();
    var tronco = new THREE.Mesh(tr, mat.tronco); tronco.castShadow = true; g.add(tronco);
    var r = aleatorio(semilla), pos = [], idx = [], base = 0;
    var cima = new THREE.Vector3(curva, alto, 0);
    for (var f = 0; f < 15; f++) {
      var ang = f / 15 * Math.PI * 2 + r() * 0.3, lv = 0.35 + r() * 0.5;
      var largo = 2.2 + r() * 0.8, caida = 1.0 + r() * 0.6;
      var dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)), lado = new THREE.Vector3(-dir.z, 0, dir.x);
      for (var s = 0; s <= 8; s++) {
        var t2 = s / 8;
        var c = cima.clone().addScaledVector(dir, t2 * largo).add(new THREE.Vector3(0, lv * t2 * 1.4 - caida * t2 * t2, 0));
        var ancho = 0.34 * Math.pow(Math.sin(Math.PI * Math.min(t2 * 1.15, 1)), 0.7);
        var a1 = c.clone().addScaledVector(lado, ancho).add(new THREE.Vector3(0, -0.07, 0));
        var a2 = c.clone().addScaledVector(lado, -ancho).add(new THREE.Vector3(0, -0.07, 0));
        pos.push(a1.x, a1.y, a1.z, c.x, c.y + 0.02, c.z, a2.x, a2.y, a2.z);
        if (s < 8) { var o = base + s * 3; idx.push(o, o + 3, o + 1, o + 1, o + 3, o + 4, o + 1, o + 4, o + 2, o + 2, o + 4, o + 5); }
      }
      base += 27;
    }
    var hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hg.setIndex(idx); hg.computeVertexNormals();
    var hojas = new THREE.Mesh(hg, mat.palmera); hojas.castShadow = true; g.add(hojas);
    return g;
  }
  function crearOlivo(semilla) {
    var g = new THREE.Group(), r = aleatorio(semilla);
    for (var i = 0; i < 3; i++) {
      var t = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.17, 2.2, 7), mat.tronco);
      t.position.set((r() - 0.5) * 0.3, 1.0, (r() - 0.5) * 0.3); t.rotation.set((r() - 0.5) * 0.5, r() * 3, (r() - 0.5) * 0.5);
      t.castShadow = true; g.add(t);
    }
    for (var k = 0; k < 8; k++) {
      var b = new THREE.Mesh(abollar(new THREE.IcosahedronGeometry(0.7 + r() * 0.45, 2), 0.28, semilla + k), mat.olivo);
      b.position.set((r() - 0.5) * 2.2, 2.3 + r() * 0.9, (r() - 0.5) * 2.0); b.scale.y = 0.72;
      b.castShadow = true; g.add(b);
    }
    return g;
  }
  function crearCipres(alto) {
    var pts = [];
    for (var i = 0; i <= 12; i++) { var t = i / 12; pts.push(new THREE.Vector2(0.62 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.98 + 0.02)), 0.75) * (1 - t * 0.35), t * alto)); }
    var m = new THREE.Mesh(abollar(new THREE.LatheGeometry(pts, 10), 0.08, 7), mat.cipres);
    m.castShadow = true; return m;
  }
  function crearArbusto(semilla, esc, matA) {
    var m = new THREE.Mesh(abollar(new THREE.SphereGeometry(0.6, 12, 8), 0.22, semilla), matA || mat.arbusto);
    m.scale.set(esc * 1.15, esc * 0.62, esc); m.castShadow = true; return m;
  }
  var palmera1 = crearPalmera(6.4, 0.65, 4); scene.add(palmera1);
  var palmera2 = crearPalmera(5.3, 0.45, 8); palmera2.rotation.y = 0.7; scene.add(palmera2);
  var olivo = crearOlivo(15); olivo.position.set(-14.5, 0, -3.2); scene.add(olivo);
  [-14, -10.8, -7.6].forEach(function (z, i) { var c = crearCipres(5.4 + (i % 3) * 0.7); c.position.set(-18, 0, z); scene.add(c); });
  // arbustos y buganvilla junto al pretil, solo del lado del solárium (en la portada quedan lejos del titular)
  var matFlor = std({ color: '#C64A86', roughness: 1 });
  for (var ia = 0; ia < 7; ia++) {
    var arb = crearArbusto(30 + ia, 0.8 + rv() * 0.55, (ia === 1 || ia === 4) ? matFlor : null);
    arb.position.set(-(11 + ia * 1.5 + rv() * 0.8), 0.12, Z_BORDE - 0.75 - rv() * 0.45);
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
  var flotador = new THREE.Mesh(coloresPorSector(new THREE.TorusGeometry(0.36, 0.12, 18, 48), 8, colSol, colBlanco, 'xy'),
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
  // lavanda: mata gris verdosa y un abanico de espigas moradas
  var N_LAV = 26, N_ESP = 17;
  var lavHoja = new THREE.InstancedMesh(abollar(new THREE.SphereGeometry(0.3, 16, 10), 0.1, 61), mat.lavandaHoja, N_LAV);
  var lavFlor = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.025, 0.18, 2, 6), mat.lavandaFlor, N_LAV * N_ESP);
  [lavHoja, lavFlor].forEach(function (m) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); });
  var tonosLav = ['#8C6CCF', '#9D84DB', '#7A5FBF', '#A890E0'].map(function (h) { return C(h); });
  for (var ic2 = 0; ic2 < N_LAV * N_ESP; ic2++) lavFlor.setColorAt(ic2, tonosLav[ic2 % 4]);
  var rLav = aleatorio(71), formaLav = [];
  for (var il = 0; il < N_LAV; il++) {
    var esp = [];
    for (var ie2 = 0; ie2 < N_ESP; ie2++) {
      var fi = rLav() * Math.PI * 2, th = 0.1 + 0.55 * Math.pow(rLav(), 0.8), lg = 0.2 + rLav() * 0.12;
      var dir = new THREE.Vector3(Math.sin(th) * Math.cos(fi), Math.cos(th), Math.sin(th) * Math.sin(fi));
      esp.push({ dir: dir, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), lg: lg, s: 0.85 + rLav() * 0.3 });
    }
    formaLav.push({ e: 0.8 + rLav() * 0.4, dz: (rLav() - 0.5) * 0.2, dx: (rLav() - 0.5) * 0.24, rot: rLav() * 6, esp: esp });
  }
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
    var nf = 0;
    for (var k = 0; k < N_LAV; k++) {
      var fl = formaLav[k], fila = k % 2;
      var lx = pavFinal[2] + 0.75 + Math.floor(k / 2) * 0.64 + fila * 0.32 + fl.dx, lz = Z_BORDE - 0.5 - fila * 0.54 + fl.dz;
      if (obras && lx < obraRect[2] + 1.6) continue;
      tmpQ.setFromAxisAngle(EJE_Y, fl.rot);
      tmpS.set(fl.e * 1.1, fl.e * 0.62, fl.e * 1.1); tmpP.set(lx, 0.1 * fl.e, lz);
      lavHoja.setMatrixAt(n++, tmpM.compose(tmpP, tmpQ, tmpS));
      for (var j = 0; j < N_ESP; j++) {
        var sp = fl.esp[j], e = fl.e;
        tmpP.set(lx + sp.dir.x * (0.1 + sp.lg) * e, 0.17 * e + sp.dir.y * sp.lg * e, lz + sp.dir.z * (0.1 + sp.lg) * e);
        tmpS.set(e * sp.s, e * sp.s, e * sp.s);
        lavFlor.setMatrixAt(nf++, tmpM.compose(tmpP, sp.q, tmpS));
      }
    }
    lavHoja.count = n; lavFlor.count = nf;
    lavHoja.instanceMatrix.needsUpdate = lavFlor.instanceMatrix.needsUpdate = true;
  }
  Object.assign(S, { palmera1, palmera2, mobiliario, tumbona1, tumbona2, sombrilla, flotador, faroles, caseta, bombaCalor });
}
