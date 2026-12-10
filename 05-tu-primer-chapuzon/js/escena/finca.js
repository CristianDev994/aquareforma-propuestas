/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · finca.js
   Lo que cierra la finca y la ata al paisaje (se ve sobre todo desde el mar y desde arriba; desde el
   jardín queda a la espalda de la cámara):
   - alineación de cipreses en la linde de atrás, tras la casa; pinos piñoneros y olivos sueltos por el
     césped;
   - monte bajo (lentisco y romero) al pie del muro y ladera abajo; más allá, las matas que pinta el
     sombreador de la ladera (paisaje.js);
   - buganvillas: dos que se asoman por fuera del muro a los lados de la piscina (con su mata dentro) y
     una que trepa por un pilar de la pérgola de la casa y la cubre en parte.
   Copas y matas con el follaje de geometría de follaje.js; lo repetido va instanciado (una llamada de
   dibujo por especie) y con la mitad de hojas en móvil y nivel 1 (kH, jardin.js). Código propio.
   ========================================================================== */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { crearFollaje, crearMatFollaje, variar } from './follaje.js';
import { aleatorio, ruido2 } from './base.js';

export function crearFinca(S) {
  const { Z_BORDE, scene } = S;
  const A = S.arboles, kH = A.kH, completo = !S.calidad.movil && S.nivel >= 2;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), sc = new THREE.Vector3(), pp = new THREE.Vector3(), EY = new THREE.Vector3(0, 1, 0), EX = new THREE.Vector3(1, 0, 0);
  const BUG = ['#C2347E', '#D4509A', '#B82A72'];
  const estaticos = [];   // lo que no se mueve nunca (escena.js le quita el recálculo de matrices)
  function instanciar(geo, material, lista, sombra) {
    const im = new THREE.InstancedMesh(geo, material, lista.length);
    lista.forEach(function (d, i) {
      q.setFromAxisAngle(EY, d.rot); sc.set(d.sx, d.sy, d.sz === undefined ? d.sx : d.sz); pp.set(d.x, d.y, d.z);
      if (d.incl) q.premultiply(q2.setFromAxisAngle(EX, d.incl));
      im.setMatrixAt(i, m4.compose(pp, q, sc));
      if (d.tono) im.setColorAt(i, d.tono);
    });
    im.castShadow = !!sombra; im.receiveShadow = true;
    im.computeBoundingSphere();
    scene.add(im); estaticos.push(im);
    return im;
  }

  /* 1. Cipreses de la linde: una geometría (algo menos densa que los del jardín: se ven a 40-70 m) */
  const cip = A.crearCipres(5.4, 91, 0.45), r = aleatorio(57), filas = [];
  // alineación con huecos (no un seto): unos más altos que otros y alguno que falta
  for (let x = -24; x <= 16; x += 2.9 + r() * 1.1) {
    if (r() < 0.12) continue;
    // ronda 3 («cipreses de catálogo»): cada uno con su inclinación, grosor y tono
    filas.push({ x: x, y: 0, z: -52 + (r() - 0.5) * 0.8, rot: r() * 6.3, sx: 0.95 + r() * 0.45, sy: 1.0 + r() * 0.85, incl: (r() - 0.5) * 0.07,
      tono: new THREE.Color().setRGB(0.86 + r() * 0.2, 0.9 + r() * 0.16, 0.86 + r() * 0.14) });
  }
  cip.children.forEach(function (m) { instanciar(m.geometry, m.material, filas, false); });

  /* 2. Pinos piñoneros: tronco largo y algo inclinado que se abre en cuatro brazos y copa en parasol, plana
     por arriba, de acículas en penachos (hojas largas y estrechas) */
  const matPino = crearMatFollaje(S, { rugosidad: 0.85, clave: 'pino' });
  const pino = (function (semilla) {
    const rp = aleatorio(semilla), F = crearFollaje(semilla), geos = [];
    const cima = V3(0.7, 6.4, 0.3);
    geos.push(A.rama([V3(0, -0.2, 0), V3(0.12, 2.6, 0.05), V3(0.45, 4.9, 0.2), cima], 0.34, 0.19, 16).geometry);
    const puntas = [];
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + rp() * 0.7, d = 2.3 + rp() * 0.9;
      const med = V3(cima.x + Math.cos(a) * d * 0.45, 7.4 + rp() * 0.4, cima.z + Math.sin(a) * d * 0.45);
      const fin = V3(cima.x + Math.cos(a) * d, 8.4 + rp() * 0.7, cima.z + Math.sin(a) * d);
      geos.push(A.rama([cima, med, fin], 0.16, 0.07, 10).geometry);
      puntas.push(fin);
    }
    // copa en cúpula (ronda 3: ocho tortas planas de 0,7 m de alto se leían como un parasol de juguete): 17 masas
    // de 1-1,5 m de semieje en dos coronas y la cima, separadas lo justo para que entre ellas se vea el cielo;
    // las de fuera, más bajas y oscuras por debajo
    const centros = puntas.map(function (p) { return V3(p.x, p.y + 0.45, p.z); });
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78 + rp() * 0.5, d = 2.6 + rp() * 0.7; centros.push(V3(cima.x + Math.cos(a) * d, 8.6 + rp() * 0.5, cima.z + Math.sin(a) * d)); }
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.4 + rp() * 0.4, d = 1.35 + rp() * 0.55; centros.push(V3(cima.x + Math.cos(a) * d, 9.4 + rp() * 0.35, cima.z + Math.sin(a) * d)); }
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + rp(), d = 0.45 * rp(); centros.push(V3(cima.x + Math.cos(a) * d, 10.0 + rp() * 0.25, cima.z + Math.sin(a) * d)); }
    centros.forEach(function (c, i) {
      const fuera = i < 8, rh = fuera ? 1.35 + rp() * 0.35 : 1.15 + rp() * 0.3;
      const rad = V3(rh, (fuera ? 0.95 : 1.05) + rp() * 0.45, rh * (0.9 + rp() * 0.2));
      F.nucleo({ centro: c, radios: rad.clone().multiplyScalar(0.62), c: new THREE.Color('#26361F'), segs: 10 });
      F.hojas({ centro: c, radios: rad, n: Math.round(520 * kH * rh / 1.35), largo: 0.26, ancho: 0.05, caida: 0.04, arriba: 0.6, hondo: 0.35, bultos: 0.4, haciaFuera: 0.5,
        color: function (rr) { return variar(fuera ? '#435D37' : '#4B663D', rr, 0.22, 0.05); } });
    });
    return { tronco: mergeGeometries(geos), copa: F.geometria() };
  })(13);
  const pinos = [
    { x: -13.5, y: 0, z: -47.5, rot: 0.4, sx: 1, sy: 1 },
    { x: -23, y: 0, z: -35, rot: 2.2, sx: 0.92, sy: 0.95 },
    { x: 11, y: 0, z: -41, rot: 4.1, sx: 1.05, sy: 1.08 }
  ];
  // uno por pino y no los tres en un InstancedMesh: con una esfera para los tres (40 m de lado a lado) no
  // se descartaban nunca; así, desde la portada (quedan detrás de la cámara y fuera del mapa de sombras)
  // no se pintan en ninguna pasada
  pinos.forEach(function (p) {
    instanciar(pino.tronco, A.matCorteza, [p], true);
    instanciar(pino.copa, matPino, [p], true);
  });

  /* 3. Dos olivos más por el césped (comparten la geometría del olivo del jardín) */
  [[-11, -25, 1.9, 0.95], [5.5, -24, 4.4, 1.05]].forEach(function (d) {
    const o = A.olivo.clone(); o.position.set(d[0], 0, d[1]); o.rotation.y = d[2]; o.scale.setScalar(d[3]); scene.add(o); estaticos.push(o);
  });

  /* 3b. Olivar a los dos lados de la finca (ronda 3: desde el mar, el prado liso hasta la linde se leía como un
     videojuego): olivos de marco de 7 m con algo de desorden, de una geometría ligera (cuatro masas de hojas y
     tronco corto), sobre tierra de labor (cesped.js, uOlivar) y cerrados por una pared de piedra seca. */
  const olivar = [];
  const PARCELAS = [[-74, -52, -36, -14], [30, -56, 70, -18]];   // x0, z0, x1, z1
  (function () {
    const r = aleatorio(61);
    PARCELAS.forEach(function (P) {
      for (let x = P[0] + 3; x < P[2] - 2; x += 7) for (let z = P[1] + 3; z < P[3] - 2; z += 7) {
        if (r() < 0.07) continue;   // alguna marra
        olivar.push({ x: x + (r() - 0.5) * 1.6, y: 0, z: z + (r() - 0.5) * 1.6, rot: r() * 6.3, sx: 0.85 + r() * 0.35, sy: 0.85 + r() * 0.3 });
      }
    });
    const F = crearFollaje(63), rr = F.rnd, geos = [];
    geos.push(A.rama([V3(0, -0.1, 0), V3(0.1, 0.6, 0.05), V3(-0.05, 1.1, 0.1)], 0.26, 0.17, 8).geometry);
    [[0.9, 0.3], [-0.8, 0.5], [0.1, -0.95]].forEach(function (d) {
      geos.push(A.rama([V3(-0.05, 1.05, 0.1), V3(d[0] * 0.5, 1.8, d[1] * 0.5), V3(d[0], 2.3, d[1])], 0.13, 0.05, 6).geometry);
    });
    [[0.9, 2.55, 0.3], [-0.8, 2.6, 0.5], [0.1, 2.5, -0.95], [0.05, 3.0, 0.05]].forEach(function (c) {
      const rad = V3(1.0 + rr() * 0.25, 0.72 + rr() * 0.15, 1.0 + rr() * 0.25), centro = V3(c[0], c[1], c[2]);
      F.nucleo({ centro: centro, radios: rad.clone().multiplyScalar(0.5), c: new THREE.Color('#56614A'), segs: 7 });
      F.hojas({ centro: centro, radios: rad, n: Math.round(260 * kH), largo: 0.16, ancho: 0.05, caida: 0.015, arriba: 0.1, hondo: 0.5, bultos: 0.35, haciaFuera: 0.3,
        color: function (r2) { return variar('#6E7C58', r2, 0.22, 0.05); } });
    });
    const copaO = A.olivo.children.find(function (m) { return m.isMesh && m.material !== A.matCorteza; });
    instanciar(mergeGeometries(geos), A.matCorteza, olivar, false);
    instanciar(F.geometria(), copaO ? copaO.material : A.matCorteza, olivar, completo);
    // piedra seca: piedras abolladas apiladas en dos hiladas a lo largo de los lados de las parcelas que dan al jardín
    const piedras = [], rp2 = aleatorio(67);
    function pared(x0, z0, x1, z1) {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / 0.42);
      for (let i = 0; i < n; i++) for (let h = 0; h < 2; h++) {
        const t = (i + 0.5 + (h ? 0.5 : 0) + (rp2() - 0.5) * 0.3) / n, e = 0.26 + rp2() * 0.14;
        if (h && rp2() < 0.12) continue;
        piedras.push({ x: x0 + (x1 - x0) * t + (rp2() - 0.5) * 0.12, y: 0.12 + h * 0.3, z: z0 + (z1 - z0) * t + (rp2() - 0.5) * 0.12, rot: rp2() * 6.3, sx: e * 1.3, sy: e * 0.75, sz: e });
      }
    }
    pared(-36, -52, -36, -14); pared(-74, -14, -36, -14);
    pared(30, -56, 30, -18); pared(30, -18, 70, -18);
    const geoPiedra = new THREE.IcosahedronGeometry(0.5, 1);
    { const pz = geoPiedra.attributes.position, rq = aleatorio(68), v = new THREE.Vector3();
      for (let i = 0; i < pz.count; i++) { v.fromBufferAttribute(pz, i); v.multiplyScalar(0.82 + 0.3 * ruido2(v.x * 3 + 5, v.z * 3 + v.y * 2)); pz.setXYZ(i, v.x, v.y, v.z); }
      void rq; geoPiedra.computeVertexNormals(); }
    const matPiedra = new THREE.MeshStandardMaterial({ color: '#B9AE98', roughness: 0.95 });
    instanciar(geoPiedra, matPiedra, piedras, completo);
  })();
  S.olivar = PARCELAS;

  /* 4. Monte bajo al pie del muro y ladera abajo: lentisco (mata densa y oscura) y romero (gris verdoso,
     más suelto); más tupido junto al muro, donde llega el agua de los mechinales */
  const matMatorral = crearMatFollaje(S, { rugosidad: 0.8, clave: 'matorral' });
  // tres masas solapadas (silueta irregular), hojas en la cáscara y un núcleo que tapa los huecos.
  // Ronda 6: ramilletes más grandes en la capa de fuera y núcleo del tono de la mata, sombreado por abajo y a
  // manchas. Antes, hojas de 10 cm repartidas también por dentro (la mitad quedaban tapadas) y un núcleo casi
  // negro y liso: desde el mar, cada mata era una patata oscura salpicada de confeti
  function mata(semilla, n, tono, nucleo, largo, ancho) {
    const F = crearFollaje(semilla), rr = F.rnd;
    [[0, 0.42, 0, 0.62, 0.46, 0.55], [0.38, 0.3, 0.2, 0.42, 0.32, 0.4], [-0.32, 0.28, -0.18, 0.45, 0.34, 0.42]].forEach(function (b) {
      const centro = V3(b[0] + (rr() - 0.5) * 0.1, b[1], b[2]), rad = V3(b[3], b[4], b[5]);
      F.nucleo({ centro: centro, radios: rad.clone().multiplyScalar(0.7), c: new THREE.Color(nucleo), segs: 9, degradado: 0.5 });
      F.hojas({ centro: centro, radios: rad, n: Math.round(n * kH * b[3] / 0.62), largo: largo, ancho: ancho, caida: 0.02, arriba: 0.35, hondo: 0.28, bultos: 0.45, haciaFuera: 0.45,
        color: function (r2) { return variar(tono, r2, 0.3, 0.07); } });
    });
    return F.geometria();
  }
  const geoLentisco = mata(41, 340, '#4D6833', '#3E5630', 0.17, 0.085), geoRomero = mata(43, 320, '#7E9070', '#65735A', 0.17, 0.05);
  const rm = aleatorio(61), lentiscos = [], romeros = [], N_MATAS = completo ? 72 : 44;
  for (let i = 0; i < N_MATAS; i++) {
    const x = (rm() - 0.5) * 84, zr = 0.35 + 8.5 * Math.pow(rm(), 1.7), e = 0.75 + rm() * 0.75;
    const d = { x: x, y: S.alturaLadera(x, zr) - 0.12 * e, z: Z_BORDE + 0.28 + zr, rot: rm() * 6.3, sx: e * (1 + rm() * 0.4), sy: e * (0.8 + rm() * 0.4), sz: e };
    (ruido2(x * 0.21 + 3, zr * 0.3) > 0.42 ? lentiscos : romeros).push(d);
  }
  // fuera del reflejo plano (capa 1, escena.js): están bajo la terraza y nunca se reflejan en la lámina
  const matorral = [instanciar(geoLentisco, matMatorral, lentiscos, false), instanciar(geoRomero, matMatorral, romeros, false)];
  matorral.forEach(function (m) { m.layers.set(1); });

  /* 5. Buganvillas que se asoman al muro. La cascada: hojas y brácteas que pasan sobre la albardilla y
     cuelgan pegadas a la cara del mar, más largas en el centro y cada tramo distinto. Coordenadas locales:
     x a lo largo del muro, z = 0 en la cara del jardín del pretil (Z_BORDE). */
  function crearCascada(semilla, ancho, caida) {
    const F = crearFollaje(semilla), rc = F.rnd, n = Math.round(2400 * kH * ancho / 2);
    const P = V3(0, 0, 0), D = V3(0, 0, 0), W = V3(0, 0, 0), Nn = V3(0, 0, 0);
    for (let i = 0; i < n; i++) {
      const u = rc() - 0.5, x = u * ancho;
      const lim = caida * (0.4 + 0.6 * ruido2(x * 1.9 + semilla, 2.7)) * (1 - 0.75 * Math.pow(Math.abs(u) * 2, 2));
      const t = Math.pow(rc(), 0.75), y = 0.62 - t * (lim + 0.12);
      // ronda 3 («alfombra magenta»): racimos que se separan del muro hasta 40 cm, con hojas entre ellos
      const grumo = ruido2(x * 2.4 + semilla * 0.37, y * 2.1 + 1.3);
      if (y > 0.54) { P.set(x, y, -0.05 + rc() * 0.42); Nn.set((rc() - 0.5) * 0.4, 1, 0.35); }
      else { P.set(x, y, 0.34 + rc() * (0.05 + 0.36 * grumo * (1 - 0.6 * t))); Nn.set((rc() - 0.5) * 0.5, -0.1, 1); }
      Nn.normalize();
      D.set((rc() - 0.5) * 0.9, -0.55 - rc() * 0.45, (rc() - 0.5) * 0.5).normalize();
      W.copy(Nn).addScaledVector(D, -Nn.dot(D)).normalize();
      const flor = rc() < 0.18 + 0.42 * grumo, c = flor ? variar(BUG[i % 3], rc, 0.24, 0.05).multiplyScalar(0.72 + 0.32 * grumo) : variar('#4C6A35', rc, 0.24, 0.06);
      F.hoja(P, D, W, (flor ? 0.075 : 0.088) * (0.8 + rc() * 0.4), flor ? 0.062 : 0.046, 0.012, Nn, c, null, 0, 0);
    }
    return F.geometria();
  }
  const geoCascada = crearCascada(71, 2.1, 1.7);
  const buganvillas = [0, 1].map(function (i) {
    const g = new THREE.Group();
    const cascada = new THREE.Mesh(geoCascada, matMatorral); cascada.castShadow = true; cascada.receiveShadow = true;
    cascada.position.z = Z_BORDE; cascada.scale.x = i ? -1 : 1;   // la segunda, en espejo
    const mataB = A.crearArbusto(33 + i * 4, 0.95, true); mataB.position.set(0, 0, Z_BORDE - 0.48); mataB.rotation.y = i * 2.4;
    g.add(cascada, mataB); g.visible = false; scene.add(g);
    return g;
  });

  /* 6. Buganvilla de la pérgola de la casa: sube por el pilar de poniente y se extiende por las vigas
     (coordenadas locales de la casa, paisaje.js) */
  (function () {
    const F = crearFollaje(77);
    const color = function (rr, R) { return rr() < (R.y > -0.3 ? 0.55 : 0.3) ? variar(BUG[Math.floor(rr() * 3)], rr, 0.16, 0.04) : variar('#4C6A35', rr, 0.24, 0.06); };
    F.hojas({ centro: V3(6.85, 1.5, -14.55), radios: V3(0.3, 1.55, 0.32), n: Math.round(700 * kH), largo: 0.085, ancho: 0.05, caida: 0.01, arriba: 0, hondo: 0.35, bultos: 0.4, color: color });
    F.hojas({ centro: V3(7.9, 3.32, -13.6), radios: V3(1.7, 0.3, 1.45), n: Math.round(1700 * kH), largo: 0.085, ancho: 0.05, caida: 0.01, arriba: 0.5, hondo: 0.3, bultos: 0.45, color: color });
    F.hojas({ centro: V3(6.75, 2.75, -13.3), radios: V3(0.25, 0.55, 1.1), n: Math.round(500 * kH), largo: 0.085, ancho: 0.05, caida: 0.01, arriba: 0, hondo: 0.3, bultos: 0.5, color: color });
    const m = new THREE.Mesh(F.geometria(), matMatorral); m.castShadow = true; m.receiveShadow = true;
    S.casa.add(m);
  })();

  S.estaticos = (S.estaticos || []).concat(estaticos);
  S.finca = {
    /* El monte bajo solo se ve con la cámara fuera de la terraza (desde el mar) o mirando muy de arriba
       (por encima del pretil, la visual baja más deprisa que la ladera): en la portada, el jardín y casi
       toda la obra queda tapado por el muro y no se pinta. Cada fotograma (bucle.js), sin recompilar. */
    mirar: function (cam) {
      const p = cam.position, dz = Z_BORDE + 0.3 - p.z;
      const ver = dz < 0.2 || (p.y - 0.56) / dz > 0.8;
      matorral[0].visible = matorral[1].visible = ver;
    },
    /* Las buganvillas del muro, a los lados del pavimento (fuera del hueco del desbordante); durante la
       obra no están (el jardín se replanta al final, como la lavanda) */
    disponer: function (fase, pav) {
      const ver = fase >= 5.8;
      buganvillas[0].visible = buganvillas[1].visible = ver;
      if (!ver) return;
      buganvillas[0].position.set(pav[0] - 0.5, 0, 0);
      buganvillas[1].position.set(pav[2] + 1.0, 0, 0);
    }
  };
}
