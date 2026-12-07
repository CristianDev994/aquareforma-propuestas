/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · paisaje.js
   Terraza (muros y pretil), ladera hacia la costa con pinos, mar, sierras y casa encalada.
   ========================================================================== */
import * as THREE from 'three';
import { C, abollar, aleatorio, clamp, lerp, ruido2, suave } from './base.js';

export function crearPaisaje(S) {
  const { Z_BORDE, mat, scene, std } = S;
  /* Terraza: muro de contención, pretil y ladera */
  var muroIzq = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.revoco);
  var muroCen = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.revoco);
  var muroDer = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.revoco);
  var pretilIzq = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.revoco);
  var pretilDer = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.revoco);
  [muroIzq, muroCen, muroDer, pretilIzq, pretilDer].forEach(function (m) { m.castShadow = true; m.receiveShadow = true; scene.add(m); });
  // perfil: cae deprisa junto al muro (oculto tras el pretil) y se tiende al llegar a la costa
  var alturaLadera = function (x, zr) {
    var t = clamp((zr - 1.5) / 115, 0, 1);
    return -3.02 - 45 * (1 - (1 - t) * (1 - t)) + (ruido2(x * 0.018, zr * 0.03) - 0.5) * 6 * suave(4, 34, zr);
  };
  var geoLadera = new THREE.PlaneGeometry(6000, 260, 200, 60);
  geoLadera.rotateX(-Math.PI / 2);
  (function () {
    var p = geoLadera.attributes.position, cols = new Float32Array(p.count * 3), c = new THREE.Color();
    var cMat = C('#93A170'), cPino = C('#5E7452'), cSeco = C('#C2B98F'), cArena = C('#E4D8B4');
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), zr = p.getZ(i) + 130;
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
  var laderaMar = new THREE.Mesh(geoLadera, std({ vertexColors: true, roughness: 1 }));
  laderaMar.frustumCulled = false;
  scene.add(laderaMar);
  /* Pinos sueltos por la ladera (más abajo de lo que se ve desde el jardín) */
  var N_PINOS = 80, rPin = aleatorio(83), tonosPino = ['#4E6946', '#5C7650', '#6A7F55'].map(function (h) { return C(h); });
  var pinos = new THREE.InstancedMesh(abollar(new THREE.IcosahedronGeometry(1, 2), 0.22, 84), std({ color: '#FFFFFF', roughness: 1 }), N_PINOS);
  pinos.frustumCulled = false;
  (function () {
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pp = new THREE.Vector3(), ey = new THREE.Vector3(0, 1, 0);
    for (var i = 0; i < N_PINOS; i++) {
      var x = (rPin() - 0.5) * 520, zr = 14 + rPin() * 56, e = 1.5 + rPin() * 1.3;
      q.setFromAxisAngle(ey, rPin() * 6); s.set(e * 1.3, e * 0.78, e * 1.2); pp.set(x, alturaLadera(x, zr) + e * 0.55, zr + Z_BORDE + 0.28);
      pinos.setMatrixAt(i, m.compose(pp, q, s));
      pinos.setColorAt(i, tonosPino[i % 3]);
    }
  })();
  scene.add(pinos);
  var mar = new THREE.Mesh(new THREE.PlaneGeometry(9000, 6000), mat.mar);
  mar.rotation.x = -Math.PI / 2; mar.position.set(0, -42, 3030);
  scene.add(mar);
  /* Sierras y cabos: siluetas de cresta con ruido; la niebla las aclara con la distancia */
  var matSierra = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide });
  function crearSierra(x0, x1, z, base, alto, semilla, colCresta, colPie, perfil) {
    var r = aleatorio(semilla), N = 48, v = [], i;
    for (i = 0; i <= N + 1; i++) v.push(r());
    var n1 = function (t, f, o) { var x = (t * f + o) % N, j = Math.floor(x), k = x - j; k = k * k * (3 - 2 * k); return v[j] * (1 - k) + v[j + 1] * k; };
    var seg = 180, pos = [], col = [], idx = [], cA = C(colCresta), cB = C(colPie);
    for (var s = 0; s <= seg; s++) {
      var t = s / seg, x = lerp(x0, x1, t);
      var h = alto * (0.52 * n1(t, 4, 0) + 0.3 * n1(t, 11, 7) + 0.18 * n1(t, 29, 19)) * (perfil ? perfil(t) : 1);
      pos.push(x, base + h, z, x, base - 80, z);
      col.push(cA.r, cA.g, cA.b, cB.r, cB.g, cB.b);
      if (s < seg) { var a = s * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    var m = new THREE.Mesh(g, matSierra); m.frustumCulled = false;
    scene.add(m);
    return m;
  }
  // la costa sigue hacia levante: un cabo largo que baja al mar
  crearSierra(700, 3900, 2500, -42, 340, 5, '#7F989A', '#A9C2C6', function (t) { return suave(0, 0.3, t) * (0.55 + 0.45 * t); });
  crearSierra(-3900, -1100, 2900, -42, 260, 8, '#86A0A3', '#AFC6CA', function (t) { return suave(1, 0.6, t) * (0.6 + 0.4 * (1 - t)); });
  /* Tierra adentro (se ve desde el mar): campo y dos capas de sierra */
  var campo = new THREE.Mesh(new THREE.PlaneGeometry(6000, 3000), mat.ladera);
  campo.rotation.x = -Math.PI / 2; campo.position.set(0, -0.05, -1660);
  scene.add(campo);
  crearSierra(-3200, 3200, -980, 0, 240, 13, '#738F72', '#93A889');
  crearSierra(-4200, 4200, -1950, -10, 640, 21, '#8DA3AE', '#A9BDC4');

  /* Casa encalada con pérgola */
  var casa = new THREE.Group(); scene.add(casa);
  (function () {
    var vol = new THREE.Mesh(new THREE.BoxGeometry(11, 3.4, 8.5), mat.revoco); vol.position.set(15.5, 1.7, -11.5);
    var alto = new THREE.Mesh(new THREE.BoxGeometry(6.5, 3.1, 5.5), mat.revoco); alto.position.set(17.5, 4.95, -12.5);
    var vent = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.4, 5.8), mat.cristal); vent.position.set(9.97, 1.3, -11.2);
    var vent2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.7, 3.2), mat.cristal); vent2.position.set(14.22, 5.0, -12.3);
    var cornisa = new THREE.Mesh(new THREE.BoxGeometry(11.3, 0.18, 8.8), mat.revocoSombra); cornisa.position.set(15.5, 3.45, -11.5);
    [vol, alto, cornisa].forEach(function (m) { m.castShadow = true; m.receiveShadow = true; });
    casa.add(vol, alto, vent, vent2, cornisa);
    for (var i = 0; i < 6; i++) {
      var viga = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.12), mat.madera);
      viga.position.set(8.4, 2.95, -14.6 + i * 1.25); viga.castShadow = true; casa.add(viga);
    }
    [[6.8, -14.6], [6.8, -8.35]].forEach(function (p) {
      var poste = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.95, 0.14), mat.madera);
      poste.position.set(p[0], 1.475, p[1]); poste.castShadow = true; casa.add(poste);
    });
    var largu = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 6.5), mat.madera);
    largu.position.set(6.8, 3.0, -11.5); casa.add(largu);
  })();
  /* La casa queda al fondo del jardín, de cara al mar: solo se ve al mirar desde el mar */
  casa.rotation.y = Math.PI / 2;
  casa.position.set(7.5, 0, -26.5);
  Object.assign(S, { muroIzq, muroCen, muroDer, pretilIzq, pretilDer, matSierra, mar, laderaMar, pinos });
}
