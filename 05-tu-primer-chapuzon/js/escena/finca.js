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
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { glsl } from 'aqf3d';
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
  const cip = A.crearCipres(5.4, 91, 0.36), r = aleatorio(57), filas = [];
  // Grupos de edades distintas al fondo de la finca. Los de poniente arrastran
  // las puntas en la dirección del viento y dejan claros hacia las lomas.
  for (const [cx, cz, n, escala] of [[-32,-43,3,1.08],[-21,-51,2,1.36],[-14,-54,3,0.93],
    [2,-51,3,1.2],[15,-52,3,1.08],[24,-39,2,1.25],[-41,-9,3,0.94],[-61,-8,2,1.18]]) {
    for (let j = 0; j < n; j++) {
      const e = escala * (j ? 0.56 + r() * 0.56 : 1.1), sx = 0.52 + e * (0.66 + 0.39 * r());
      filas.push({ x: cx + j * 2.2 + r() * 0.8, y: -0.07, z: cz + 3.8 * (r() - 0.5),
        rot: r() * 6.3, sx, sy: e, sz: sx * (0.78 + 0.32 * r()), incl: (r() - 0.5) * 0.11,
        tono: new THREE.Color().setRGB(1 + r() * 0.44, 1 + r() * 0.32, 0.95 + r() * 0.35) });
    }
  }
  cip.children.forEach(function (m) {
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = y / 5.4;
      const e = 0.94 + 0.25 * ruido2(y * 4.1 + x * 3, z * 3.2);
      p.setXYZ(i, x * e + 0.17 * t * t, y, z * e + 0.07 * Math.sin(t * 5));
    }
    m.geometry.computeBoundingSphere();
    instanciar(m.geometry, m.material, filas, false);
  });

  /* 2. Pinos piñoneros. Una horquilla baja por cada brazo y brotes más
     ascendentes al centro arman la copa, con entrantes entre las ramas. */
  const matPino = crearMatFollaje(S, { rugosidad: 0.85, clave: 'pino' });
  const pino = (function (semilla) {
    const rp = aleatorio(semilla), F = crearFollaje(semilla), geos = [];
    const cima = V3(0.7, 6.4, 0.3), madera = new THREE.Color('#67553B');
    geos.push(A.rama([V3(0, -0.27, 0), V3(-0.15, 1.8, 0.25), V3(0.45, 4.9, 0.2), cima], 0.35, 0.19, 16).geometry);
    const puntas = [];
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + rp() * 0.5;
      const d = 2.52 + rp() * 0.87, altura = 8.18 + rp() * 0.98;
      const destino = (angulo, dist, h) => V3(cima.x + Math.cos(angulo) * dist, h, cima.z + Math.sin(angulo) * dist);
      const pie = cima.clone().lerp(V3(0.45, 4.9, 0.2), (4 - i) * 0.21);
      const codo = destino(a + 0.22, d * 0.26, pie.y + 0.45 + rp() * 0.52);
      const med = destino(a - 0.11, d * 0.73, altura - 1.24);
      const fin = destino(a, d, altura);
      geos.push(A.rama([pie, codo, med, fin], 0.17, 0.043, 10).geometry);
      const segunda = destino(a - 0.55, d * (0.78 + 0.22 * rp()), altura + rp() * 0.55 - 0.38);
      const alta = destino(a + 0.15, d * (0.38 + 0.24 * rp()), 9.18 + rp() * 0.67);
      geos.push(A.rama([med, destino(a - 0.36, d * 0.9, altura - 0.89), segunda], 0.082, 0.027, 5).geometry);
      geos.push(A.rama([codo, destino(a + 0.28, d * 0.46, 8.0), alta], 0.108, 0.028, 6).geometry);
      puntas.push(fin, segunda, alta);
    }
    const apice = V3(0.96, 10, 0.11);
    geos.push(A.rama([cima, V3(0.42, 8.8, 0.76), apice], 0.15, 0.036, 8).geometry);
    puntas.push(apice);
    puntas.forEach(function (c, i) {
      const tono = c.y < 9 ? '#506838' : '#607440';
      const grupos = completo ? 9 : 6, penachos = completo ? 9 : 7;
      for (let j = 0; j < grupos; j++) {
        const a = i + j * 2.4, d = 0.48 + 0.34 * rp();
        const eje = V3(Math.cos(a), rp() * 0.97 - 0.26, Math.sin(a)).normalize();
        const fin = c.clone().addScaledVector(eje, d);
        F.hoja(c, eje, EY, d, 0.062, 0, eje, madera, null, 0, 0);
        const verde = variar(tono, rp, 0.18, 0.05);
        for (let k = 0; k < penachos; k++) {
          const n = V3(1.46 * rp() - 0.73, 1.24 * rp() - 0.29, 1.46 * rp() - 0.73).addScaledVector(eje, 0.52).normalize();
          const p = fin.clone().addScaledVector(n, 0.28 + rp() * 0.43);
          const color = verde.clone().multiplyScalar(0.92 + 0.35 * n.y);
          F.brote(fin, p, n, 8, 0.273, completo ? 0.056 : 0.086, -0.03, color, 1.36);
        }
      }
    });
    return { tronco: mergeGeometries(geos), copa: F.geometria() };
  })(13);
  const pinos = [
    { x: -13.5, y: 0, z: -47.5, rot: 0.4, sx: 1, sy: 1 },
    { x: -23, y: 0, z: -35, rot: 2.2, sx: 0.92, sy: 0.95 },
    { x: 11, y: 0, z: -41, rot: 4.1, sx: 1.05, sy: 1.08 },
    { x: -27, y: 0, z: -39, rot: 3.5, sx: 1.19, sy: 0.77 },
    { x: -45, y: 0, z: -3.2, rot: 2.4, sx: 1.09, sy: 0.83 }
  ];
  // uno por pino y no todos en un InstancedMesh: con una esfera para todos (60 m de lado a lado) no
  // se descartaban nunca; así, desde la portada (quedan detrás de la cámara y fuera del mapa de sombras)
  // no se pintan en ninguna pasada
  pinos.forEach(function (p) {
    instanciar(pino.tronco, A.matCorteza, [p], true);
    instanciar(pino.copa, matPino, [p], true);
  });

  /* 3. Dos olivos más por el césped (comparten la geometría del olivo del jardín) */
  const olivos = [{ x: -11, z: -25, rot: 1.9, sx: 0.95 }, { x: 5.5, z: -24, rot: 4.4, sx: 1.05 }];
  olivos.forEach(function (d) {
    const o = A.olivo.clone(); o.position.set(d.x, 0, d.z); o.rotation.y = d.rot; o.scale.setScalar(d.sx); scene.add(o); estaticos.push(o);
  });

  /* 3b. Olivos de secano en marco de 7 m y acebuches en las lindes. Los cuatro brazos
     reciben luz por separado y las hojas más exteriores muestran el envés plateado. */
  const olivar = [], piedras = [];
  const PARCELAS = [[-74, -52, -36, -14], [30, -56, 70, -18]];   // x0, z0, x1, z1
  (function () {
    const r = aleatorio(61);
    PARCELAS.forEach(function (P) {
      for (let x = P[0] + 3; x < P[2] - 2; x += 7) for (let z = P[1] + 3; z < P[3] - 2; z += 7) {
        if (r() < 0.07) continue;   // alguna marra
        olivar.push({ x: x + (r() - 0.5) * 1.6, y: 0, z: z + (r() - 0.5) * 1.6, rot: r() * 6.3,
          sx: 0.91 + r() * 0.54, sy: 0.79 + r() * 0.52, tono: variar('#EFF5ED', r, 0.18, 0.08) });
      }
    });
    for (const [cx, cz, n, talla] of [[-25,-28,3,1.3],[-18,-35,2,1.1],[-28,-55,5,1.3],[-11,-57,5,1.46],
      [15,-54,5,1.4],[19,-27,4,1.13],[-58,-7,7,1.4],[-39,-8,3,1],[-29,-8,2,1.2]]) {
      for (let j = 0; j < n; j++) {
        const x = cx + (j - n * 0.5) * 4.1 + r() * 1.6, z = cz - (r() - 0.5) * 8;
        const sx = (0.82 + 0.55 * r()) * talla;
        olivar.push({ x, z, y: 0, sx, sy: (0.67 + 0.48 * r()) * talla,
          rot: r() * 6.28, incl: 0.32 * (r() - 0.5), tono: variar('#D5E4BC', r, 0.2, 0.1) });
      }
    }
    const F = crearFollaje(63), rr = F.rnd, geos = [];
    geos.push(A.rama([V3(0, -0.1, 0), V3(0.1, 0.6, 0.05), V3(-0.05, 1.1, 0.1)], 0.26, 0.17, 8).geometry);
    const madera = new THREE.Color('#69573E');
    [[1.03, 2.37, 0.31], [-0.86, 2.52, 0.53], [0.11, 2.23, -1.02], [-0.21, 3.09, 0.08]].forEach(function (c, i) {
      const centro = V3(...c);
      const codo = V3(c[0] * 0.66 - c[2] * 0.2, 1.49 + 0.36 * rr(), c[2] * 0.65 + c[0] * 0.16);
      geos.push(A.rama([V3(-0.05, 1.05, 0.1), codo, centro], i === 3 ? 0.083 : 0.13, 0.024, 5).geometry);
      const ramas = completo ? 7 : 5;
      for (let j = 0; j < ramas; j++) {
        const a = i * 1.19 + j * 2.4, e = 0.21 + 0.29 * rr();
        const d = V3(Math.cos(a), -0.75 + 1.83 * rr(), Math.sin(a)).normalize();
        const rama = centro.clone().addScaledVector(d, e);
        F.hoja(centro, d, EY, e, 0.041, 0, d, madera, null, 0, 0);
        const tono = variar(i === 3 ? '#919E70' : '#829464', rr, 0.18, 0.065);
        for (let k = 0; k < (completo ? 7 : 5); k++) {
          const n = d.clone().add(V3(1.6 * rr() - 0.8, 1.64 * rr() - 0.57, 1.6 * rr() - 0.8)).normalize();
          const p = rama.clone().addScaledVector(n, 0.22 + 0.34 * rr());
          const color = tono.clone().multiplyScalar(0.94 + 0.24 * n.y);
          F.brote(rama, p, n, 6, 0.231, completo ? 0.074 : 0.095, 0.048, color, 1.15);
        }
      }
    });
    const copaO = A.olivo.children.find(function (m) { return m.isMesh && m.material !== A.matCorteza; });
    const troncoO = mergeGeometries(geos), hojasO = F.geometria();
    // Los acebuches que asoman junto a la villa se ven también a ras de suelo.
    // Una segunda ramificación compartida conserva las raíces y las hojas finas
    // de los árboles de jardín sin cambiar de geometría en mitad de un giro.
    const lindero = d => Math.abs(d.x) < 27 && d.z > -40;
    const cerca = olivar.filter(lindero).map(d => ({
      ...d, sx:d.sx*0.81, sz:d.sx*0.84, sy:d.sy*0.92, y:-0.03
    }));
    for (const pieza of A.crearOlivo(47, true).children) {
      instanciar(pieza.geometry, pieza.material, cerca, true);
    }
    const lejos = olivar.filter(d => !lindero(d));
    // Los sectores separados se pueden descartar cuando miramos hacia el mar.
    for (const lista of [lejos.filter(d => d.x < -24), lejos.filter(d => d.x >= -24)]) {
      instanciar(troncoO, A.matCorteza, lista, false);
      instanciar(hojasO, copaO ? copaO.material : A.matCorteza, lista, false);
    }
    // Mampostería seca con juntas a matajunta. Base enterrada y coronación discontinua.
    const rp2 = aleatorio(67);
    function pared(x0, z0, x1, z1, hiladas = 2) {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / 0.57);
      const ang = Math.atan2(z0-z1, x1-x0);
      for (let i = 0; i < n; i++) for (let h = 0; h < hiladas; h++) {
        const t = (i + 0.5 + (h % 2 ? 0.5 : 0) + (rp2() - 0.5) * 0.2) / n;
        if (h === hiladas-1 && rp2() < 0.12) continue;
        const k = 0.68 + 0.37 * rp2();
        piedras.push({ x: x0 + (x1-x0)*t + (rp2()-0.5)*0.1, z: z0 + (z1-z0)*t + (rp2()-0.5)*0.1,
          y: 0.09 + h*0.215, rot: ang + (rp2()-0.5)*0.3, sx: 0.71 + rp2()*0.13, sy: 0.29 + rp2()*0.07,
          sz: 0.46 + rp2()*0.09, tono: new THREE.Color(k, k, k*0.96) });
      }
    }
    pared(-36, -52, -36, -14); pared(-74, -14, -36, -14);
    pared(30, -56, 30, -18); pared(30, -18, 70, -18);
    // Separar la tapia del zócalo de la casa y dejar una entrada detrás.
    pared(-35, -44, -15.5, -47.8, 3);
    pared(-15.5, -47.8, -6.5, -47.8, 3);
    pared(-1.6, -47.8, 24.9, -42, 3);
    pared(-76, -6.8, -31, -2.2);
    const geoPiedra = new THREE.IcosahedronGeometry(0.5, 1);
    { const pz = geoPiedra.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < pz.count; i++) {
        v.fromBufferAttribute(pz, i);
        v.multiplyScalar(0.92 + 0.17 * ruido2(v.x * 3 + 5, v.z * 3 + v.y * 2));
        pz.setXYZ(i, v.x, Math.min(0.358, v.y), v.z);
      }
      geoPiedra.computeVertexNormals(); }
    const matPiedra = new THREE.MeshStandardMaterial({ color: '#BBA78B', roughness: 0.95 });
    instanciar(geoPiedra, matPiedra, piedras, false);
  })();
  S.olivar = PARCELAS;

  // Arriates alrededor de la pérgola y los olivos, sin tapar la entrada ni el camino.
  const rngMonte = aleatorio(183), arriate = [], flores = [];
  for (const [cx, cz, tam] of [[-9.3,-33.5,1.3],[1.3,-33.75,1.1],[-12,-26.1,0.68],[6.4,-25.1,0.77],[-16,-47,2],[4.5,-49,2.1],[-24,-6,1.7],
    [-11.82,-35.6,0.64],[-13.06,-37.4,0.73],[4.32,-34.17,0.63],[5.41,-37.91,0.82],[5.67,-40.42,0.78]]) {
    for (let j = 0; j < (completo ? 8 : 5); j++) {
      const x = cx + (rngMonte() - 0.5) * 2.7 * tam;
      let z = cz + (rngMonte() - 0.5) * 3 * tam;
      if (x>-0.31 && x<4.86 && z>-36.3) z=Math.max(z,-34.38);
      if (x>-12.78 && x<-8 && z>-36.8) z=Math.max(z,-36.03);
      const t = (0.63 + 0.54 * rngMonte()) * tam;
      const lista = j % 4 === 1 && tam < 1.5 ? flores : arriate;
      const porte = ruido2(x * 0.69, z * 0.46);
      lista.push({ x, z, y: -0.04, sx: t, sy: t * (0.7 + 0.7 * rngMonte()), rot: rngMonte() * 6.28,
        sz: t * (0.69 + 0.6 * porte), incl: 0.22 * (porte - 0.5),
        tono: new THREE.Color(0.72 + 0.57 * porte, 0.89 + 0.22 * porte, 1.13 - 0.44 * porte) });
    }
  }

  // Aromáticas y gramíneas en el suelo de los olivos. Cada arriate sigue una
  // curva abierta: romero gris en la parte soleada, espigas en grupos y, junto
  // al tronco, gravas calizas que cubren la tierra del alcorque.
  const macizos = [], espigas = [], canto = [], matorralLejos = [];
  const rb = aleatorio(1082);
  for (const [cx,cz,rx,rz,rot] of [[-11,-24,3.8,2.45,0.63], [-8.7,-21.5,2.65,1.62,0.29],
    [-14.9,-15.1,3.1,2.2,-0.5], [6.8,-25,2.45,1.95,-0.23], [13.7,-16,3.4,1.95,-0.62],
    [-7.8,-12.1,3.5,1.5,-0.23], [-5.9,-14.5,2.1,1.42,0.6]]) {
    const ca = Math.cos(rot), sa = Math.sin(rot);
    for (let i = 0; i < (completo ? 34 : 24); i++) {
      const a = 2.4*i + rb()*0.22, d = (0.25 + 0.8*rb()) * (1 + 0.13*Math.sin(3*a + cx));
      const u = Math.cos(a)*rx*d, v = Math.sin(a)*rz*d;
      const x = cx + ca*u - sa*v, z = cz + sa*u + ca*v;
      if (x > 0 && x < 5.3) continue;
      const e = 0.43 + 0.55*rb() + 0.27*(1-d);
      const azul = ruido2(x*0.68, z*0.63) > 0.42;
      const lista = i%4 ? espigas : macizos;
      const tono = lista === macizos ? variar('#CACFB3', rb, 0.24) : variar(azul ? '#A09CCF' : '#E5CDA4', rb, 0.2);
      lista.push({x,z, y:-0.045, sx:e, sy:e*(0.6+0.65*rb()), rot:rb()*6.28, tono});
      if (d < 0.66 || i%3) continue;
      for (let j=0; j<4; j++) {
        const k = (j ? 0.1 : 0.31) + rb()*0.24;
        const t = 0.8 + rb()*0.46;
        canto.push({x:x + (rb()-0.5)*1.02, z:z + (rb()-0.5)*0.84, y:0, sx:k, sy:k*0.69, sz:k*0.8,
          rot:rb()*6.28, tono:new THREE.Color(t,t,t)});
      }
    }
  }
  // Las lindes dejan entrever el campo. Las manchas se interrumpen en claros
  // de distinto tamaño y la capa baja es más densa en los pies de los pinos.
  for (const [ax,az,bx,bz] of [[-31,-44,23,-42],[-24,-39,-23,-15],[18,-38,24,-19],[-80,-4,-27,0.2]]) {
    const n = Math.round(Math.hypot(bx-ax,bz-az) * (completo ? 1.1 : 0.74));
    for (let i=0;i<n;i++) {
      const t = (i+rb())/n, x = ax + (bx-ax)*t + 3*(rb()-0.5), z = az + (bz-az)*t + 3.2*(rb()-0.5);
      if (x>-9 && x<1 && z < -38) continue;
      const e = 0.66 + 1.26*ruido2(x*0.15,z*0.22) + rb()*0.48;
      matorralLejos.push({x,z, y:-0.13, sx:e, sy:e*(0.45+0.55*rb()), rot:rb()*6.28, tono:variar('#D5DFC8',rb,0.24)});
    }
  }

  // Fuera del mapa del sol, el césped lee las huellas en planta de raíces, troncos y copas
  // (cuatro alturas en los canales RGBA). Se preparan una vez, sin geometría superpuesta.
  (function huellas() {
    const escala = completo ? 4 : 3, w = 168 * escala, h = 72 * escala;
    const datos = new Uint8Array(w * h * 4);
    function pintar(canal, x, z, radio, opacidad, rx = 0, rz = 0) {
      const cx = (x + 84) * escala - 0.5, cz = (z + 72) * escala - 0.5;
      const dx = (rx + radio) * escala, dz = (rz + radio) * escala;
      const r2 = (radio * escala) ** 2;
      for (let j = Math.max(0, Math.ceil(cz - dz)); j <= Math.min(h - 1, cz + dz); j++) {
        const v = Math.max(0, Math.abs(j - cz) - rz * escala);
        for (let i = Math.max(0, Math.ceil(cx - dx)); i <= Math.min(w - 1, cx + dx); i++) {
          const u = Math.max(0, Math.abs(i - cx) - rx * escala);
          const t = Math.max(0, 1 - (u * u + v * v) / r2);
          const k = (j * w + i) * 4 + canal;
          datos[k] = Math.max(datos[k], Math.round(255 * opacidad * t * t * (3 - 2 * t)));
        }
      }
    }
    function arbol(d, radio, tipo) {
      const { x, z, sx } = d, r = radio * sx;
      pintar(0, x, z, sx * 0.88, 0.93);
      pintar(0, x, z, Math.max(r, 1.55 * sx), 0.36);
      pintar(1, x, z, sx * (tipo === 'cipres' ? 0.84 : 0.63), 0.91);
      pintar(2, x, z, r, tipo === 'pino' ? 0.45 : 0.84);
      if (tipo !== 'olivo') pintar(3, x, z, r * 0.87, 0.8);
      if (tipo === 'cipres') return;
      // Volúmenes exteriores de la copa, con la orientación de cada ejemplar.
      for (let i = 0; i < 5; i++) {
        const a = i * 1.257 + d.rot, b = r * (i % 2 ? 0.62 : 0.52);
        pintar(tipo === 'pino' ? 3 : 2, x + Math.cos(a) * b, z + Math.sin(a) * b, r * 0.59, 0.68);
      }
    }
    filas.forEach(d => arbol(d, 0.95, 'cipres'));
    pinos.forEach(d => arbol(d, 4.4, 'pino'));
    olivos.forEach(d => arbol(d, 2.2, 'olivo'));
    olivar.forEach(d => arbol(d, 1.96, 'olivo'));
    for (const {x,z,sx} of [...arriate, ...flores, ...matorralLejos, ...macizos, ...espigas]) {
      pintar(0, x, z, 0.95 * sx, 0.83);
      pintar(1, x, z, 0.77 * sx, 0.82);
    }
    for (const d of [...canto, ...piedras]) pintar(0, d.x, d.z, d.sx*0.9, 0.71);
    // La casa está girada un cuarto de vuelta. El escalón de la terraza solo da oclusión.
    const baja = S.casa.localToWorld(V3(14.275, 0, -13.725)), alta = S.casa.localToWorld(V3(15.2, 0, -13.8));
    const ala = S.casa.localToWorld(V3(13.475, 0, -5.325));
    const terraza = S.casa.localToWorld(V3(8.13, 0, -11.5));
    pintar(0, terraza.x, terraza.z, 0.52, 0.55, 3.9, 1.88);
    for (const [volumen, rx, rz] of [[baja,6.175,4.275], [ala,2.225,5.075]]) {
      pintar(0, volumen.x, volumen.z, 1.18, 0.8, rx, rz);
      pintar(1, volumen.x, volumen.z, 0.5, 1, rx, rz);
      pintar(2, volumen.x, volumen.z, 0.84, 1, rx, rz);
    }
    pintar(3, alta.x, alta.z, 0.95, 0.96, 5.5, 3.35);
    const tex = new THREE.DataTexture(datos, w, h);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    S.uCesped.uHuellas.value = tex;
  })();

  /* 4. Monte bajo al pie del muro y ladera abajo: lentisco (mata densa y oscura) y romero (gris verdoso,
     más suelto); más tupido junto al muro, donde llega el agua de los mechinales */
  const matMatorral = crearMatFollaje(S, { rugosidad: 0.8, clave: 'matorral' });
  // Luz entre ramitas en el interior de las matas, filtrada a distancia. Las buganvillas
  // (sin instancias) conservan los colores de cada bráctea.
  const prepararHojas = matMatorral.onBeforeCompile;
  matMatorral.onBeforeCompile = function (sh) {
    prepararHojas(sh);
    if (!sh.instancing) return;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMonte;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMonte = (instanceMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMonte;\n' + glsl('hash', 'ruidoValor'))
      .replace('#include <color_fragment>', `#include <color_fragment>
        float cercaM = 1.0 - smoothstep(0.01, 0.065, length(fwidth(vMonte)));
        float hojaM = ruidoValor(vMonte * vec3(21.0,12.0,21.0)) * 0.46 + ruidoValor(vMonte * 54.0) * 0.54;
        diffuseColor.rgb *= mix(1.0, 0.38 + 1.24 * smoothstep(0.24, 0.76, hojaM), cercaM);`);
  };
  // Tres masas por mata. En el contorno, ramilletes con hojas cortas y brotes más claros.
  // La irregularidad la dan los ramos, así las hojas nacen juntas y se abren en abanico.
  function mata(semilla, n, tono, nucleo, largo, ancho) {
    const F = crearFollaje(semilla), rr = F.rnd;
    [[0, 0.42, 0, 0.62, 0.46, 0.55], [0.38, 0.3, 0.2, 0.42, 0.32, 0.4], [-0.32, 0.28, -0.18, 0.45, 0.34, 0.42]].forEach(function (b) {
      const centro = V3(b[0] + (rr() - 0.5) * 0.1, b[1], b[2]), rad = V3(b[3], b[4], b[5]);
      const ramos = Math.round(n * b[3] / 0.62 / 15);
      // La parte baja deja pasar luz hasta el suelo. Los brotes oscuros
      // rellenan los huecos sin que asomen esferas por debajo de las ramas.
      F.hojas({ centro, radios:rad.clone().multiplyScalar(0.58), n:Math.round((completo?58:39)*b[3]/0.62),
        largo:largo*1.52, ancho:ancho*1.46, arriba:0.14, hondo:0.58, bultos:0.27, caida:0.023,
        color:(r2,R)=>variar(nucleo,r2,0.28,0.05).multiplyScalar(0.78+0.38*R.y) });
      for (let j = 0; j < ramos; j++) {
        const az = 2.4 * j + rr() * 0.56, y = 1.33 * (j + rr()) / ramos - 0.38;
        const d = Math.sqrt(1 - y * y) * (0.63 + rr() * 0.32);
        const punta = V3(centro.x + Math.cos(az) * d * rad.x, centro.y + rad.y * y * 0.8, centro.z + Math.sin(az) * d * rad.z);
        const e = rad.x * (0.19 + 0.11 * rr()), luz = 0.84 + 0.33 * y + 0.28 * rr();
        const copa = V3(e, e * (0.84 + 0.4 * rr()), e * 0.89);
        const ramita = punta.clone().sub(centro), l = ramita.length();
        F.hoja(centro, ramita.normalize(), EY, l + e * 0.4, 0.029, 0, EY, new THREE.Color('#473B22'), new THREE.Color(nucleo), 0, 0);
        F.hojas({ centro: punta, radios: copa, n: Math.round(21 * kH), largo, ancho: ancho * (completo ? 1 : 1.21), caida: 0.012, arriba: 0.38,
          hondo: 0.72, bultos: 0.2, haciaFuera: 0.54, color: (r2) => variar(tono, r2, 0.25, 0.06).multiplyScalar(luz) });
      }
    });
    return F.geometria();
  }
  // La pendiente de la malla que realmente se pinta es lineal en cada triángulo. Cerca del muro
  // puede diferir en decenas de centímetros del perfil curvo de alturaLadera. Se interpola una
  // vez, al plantar, sin lanzar rayos sobre los miles de triángulos del monte.
  const ladera = S.laderaMar.geometry, suelo = ladera.attributes.position;
  const nx = ladera.parameters.widthSegments, nz = ladera.parameters.heightSegments, fila = nx + 1;
  function cota(x, zr) {
    const z = Z_BORDE + 0.28 + zr;
    let a = 0, b = nx;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (suelo.getX(m) <= x) a = m; else b = m;
    }
    let c = 0, d = nz;
    while (d - c > 1) {
      const m = (c + d) >> 1;
      if (suelo.getZ(m * fila) <= z) c = m; else d = m;
    }
    const i = c * fila + a;
    const u = (x - suelo.getX(i)) / (suelo.getX(i + 1) - suelo.getX(i));
    const v = (z - suelo.getZ(i)) / (suelo.getZ(i + fila) - suelo.getZ(i));
    const iz = suelo.getY(i + fila), de = suelo.getY(i + 1);
    return u + v < 1 ? (1 - u - v) * suelo.getY(i) + iz * v + de * u
      : (u + v - 1) * suelo.getY(i + fila + 1) + iz * (1 - u) + de * (1 - v);
  }
  const geoLentisco = mata(41, 330, '#668041', '#43572D', 0.112, 0.051), geoRomero = mata(43, 320, '#98A275', '#63724D', 0.124, 0.036);
  const bugan = A.crearArbusto(289, 0.85, true);
  instanciar(geoLentisco, matMatorral, arriate, false);
  instanciar(bugan.geometry, bugan.material, flores, false);
  instanciar(geoRomero, matMatorral, macizos, completo);
  const monte = mata(123, 108, '#6F8348', '#40542F', 0.146, 0.06);
  for (const grupo of [matorralLejos.filter(d=>d.z<-10), matorralLejos.filter(d=>d.z>=-10)]) {
    instanciar(monte, matMatorral, grupo, false);
  }
  const gram = crearFollaje(401), rg = gram.rnd;
  gram.hojas({centro:V3(0,0.16,0), radios:V3(0.37,0.28,0.36), n:Math.round(174*kH),
    largo:0.14, ancho:0.026, arriba:0.53, caida:0.025, viento:0.41, color:r=>variar('#829769',r,0.24)});
  for (let i=0;i<Math.round(46*kH);i++) {
    const a=2.4*i, t=rg()*0.69, ca=Math.cos(a), sa=Math.sin(a);
    const b=V3(ca*t*0.27,0.14,sa*t*0.27), d=V3(ca*t,1,sa*t).normalize(), n=V3(-sa,0,ca);
    const l=0.28+0.34*rg(), p=b.clone().addScaledVector(d,l);
    gram.hoja(b,d,n,l,0.012,0,EY,new THREE.Color('#7F9361'),null,0.8,a,0);
    const c=variar('#F4E9ED',rg,0.24);
    gram.hoja(p,d,n,0.14,0.053,0.012,EY,c,null,0.8,a);
    gram.hoja(p,d,V3(ca,-t,sa).normalize(),0.14,0.053,0.012,EY,c,null,0.8,a);
  }
  const gramGeo = gram.geometria(), matEspiga = crearMatFollaje(S, {clave:'lavanda', viento:true, rugosidad:0.85});
  instanciar(gramGeo, matEspiga, espigas, completo);
  const rm = aleatorio(61), lentiscos = [], romeros = [], N_MATAS = completo ? 74 : 42;
  const sombras = [], rocas = [], espartos = [];
  function apoyar(lista, x, zr, sx, sy, sz, tono, hundir, rot = rm() * 6.283) {
    const pend = (cota(x, zr + 0.16) - cota(x, zr - 0.16)) / 0.32;
    lista.push({ x, y: cota(x, zr) - hundir * sy, z: Z_BORDE + 0.28 + zr, rot,
      sx, sy, sz, tono, incl: Math.atan(-pend) * (lista === rocas ? 0.9 : 0.72) });
    sombras.push([x, zr, 0.87 * sx, 0.73 * sz]);
  }
  for (let i = 0; i < N_MATAS; i++) {
    const x = (rm() - 0.5) * (i % 3 ? 68 : 126), zr = 0.74 + 8.5 * Math.pow(rm(), 1.7), e = 0.58 + rm() * 0.88;
    const especie = ruido2(x * 0.21 + 3, zr * 0.3) > 0.42 ? lentiscos : romeros;
    apoyar(especie, x, zr, e * (1 + rm() * 0.4), e * (0.82 + rm() * 0.35), e,
      new THREE.Color().setRGB(0.82 + rm() * 0.48, 0.86 + rm() * 0.32, 0.79 + rm() * 0.34), 0.15);
  }
  // El talud recupera el monte bajo al salir de la finca. Las matas grandes van
  // en la misma tanda que las pequeñas y comparten el relieve y la sombra de contacto.
  const borde = aleatorio(387);
  for (let i = 0; i < (completo ? 28 : 18); i++) {
    const x = -24 - borde() * 32, zr = 0.55 + 3.7 * borde();
    const e = 0.96 + borde() * 1.26;
    const alto = 1.19 + 1.8 * ruido2(x * 0.13, zr * 0.21) + borde() * 0.35;
    apoyar(lentiscos, x, zr, e, alto, e, new THREE.Color(0.82, 0.94, 0.84), 0.11, borde() * 6.28);
  }
  // En las zonas peladas del talud germinan grupos de romero y tomillo. La banda
  // central del canal y los desagües se mantienen despejados.
  const aroma = [];
  for (let i=0; i<(completo ? 26 : 15); i++) {
    const x = (borde() - 0.5) * 32, zr = 1.53 + 4.7*borde();
    for (let j=0; j<4; j++) {
      const t = 0.49 + 0.54*borde();
      const ox = x + (borde()-0.5)*1.23, oz = zr + (borde()-0.5)*0.85;
      const e = t*(0.62 + 0.28*borde());
      const tinte = i%4 ? '#D8C088' : '#ABACC8';
      apoyar(aroma, ox, oz, e, e * 0.84, e, variar(tinte,borde,0.22), 0.09, borde()*6.28);
    }
  }
  // Rodales de esparto entre afloramientos calizos. Las hojas se arquean por el peso de las
  // espigas y cada macolla comparte la geometría, con un tamaño e inclinación distintos.
  const F = crearFollaje(291), rE = F.rnd;
  for (let i = 0; i < (completo ? 65 : 39); i++) {
    const a = i * 2.4, ca = Math.cos(a), sa = Math.sin(a), t = rE();
    const dir = V3(ca * t, 1.04 - t * 0.63, sa * t).normalize();
    const ancho = V3(-sa, 0.0, ca), nor = V3(ca, 0.7, sa).normalize();
    const largo = 0.3 + rE() * 0.35, base = V3(ca * t * 0.12, -0.02, sa * t * 0.12);
    F.hoja(base, dir, ancho, largo, 0.028, t * 0.15, nor, variar('#706F31', rE), variar('#DBBE77', rE), 0, 0);
    if (t < 0.32 && i % 2) F.hoja(base.clone().addScaledVector(dir, largo - 0.065), dir, ancho,
      0.17, 0.044, 0.03, nor, variar('#C99D53', rE), variar('#F8DF99', rE), 0, 0);
  }
  const candidatos = [];
  for (let i = 0; i < (completo ? 62 : 34); i++) {
    const x = (rm() - 0.5) * 96, z = 1.15 + 9.5 * rm(), tam = 0.35 + rm() * 1.1;
    for (let k = 0; k < 5; k++) {
      const e = tam * (k ? 0.15 + 0.55 * rm() : 1);
      const t = 0.72 + 0.43 * rm();
      const fondo = e * (0.56 + 0.47 * ruido2(x * 5 + k, z * 2));
      apoyar(rocas, x + (rm() - 0.5) * 1.9, z + (rm() - 0.5) * 1.45, e, e * (0.49 + 0.46 * rm()), fondo,
        new THREE.Color().setRGB(t, t, t), 0.03);
    }
    for (let k = 0; k < 5; k++) {
      const e = 0.54 + rm() * 0.92;
      candidatos.push([x + (rm() - 0.5) * 2.7, z + (rm() - 0.5) * 1.6, e, e * (0.62 + rm() * 0.58), rm() * 6.283]);
    }
  }
  // Plantar en las grietas libres, una vez conocidas todas las piedras del rodal.
  for (const [x, zr, e, alto, rot] of candidatos) {
    const z = Z_BORDE + 0.28 + zr;
    if (rocas.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < (0.62 * p.sx + 0.12 * e) ** 2)) continue;
    apoyar(espartos, x, zr, e, alto, e, null, 0.05, rot);
  }
  // Soldar las aristas antes de calcular normales. Las UV de la esfera tendrían una costura
  // en el meridiano, por eso el grano de la roca se pinta directamente en metros.
  const baseRoca = new THREE.IcosahedronGeometry(0.65, completo ? 2 : 1);
  baseRoca.deleteAttribute('normal');
  baseRoca.deleteAttribute('uv');
  const caliza = mergeVertices(baseRoca, 1e-5), pc = caliza.attributes.position;
  baseRoca.dispose();
  const cc = new THREE.BufferAttribute(new Float32Array(pc.count * 3), 3);
  for (let i = 0; i < pc.count; i++) {
    const x = pc.getX(i), y = pc.getY(i), z = pc.getZ(i);
    const k = 0.63 + 0.48 * ruido2(x * 1.8 + y * 2.3, z * 2.2) + 0.19 * ruido2(x * 5, y * 3.7 + z);
    pc.setXYZ(i, x * k + z * 0.08, Math.min(0.42 + x * 0.19 + z * 0.08, y * k), z * k);
    const luz = Math.max(0.18, 0.52 + 0.91 * y) * (0.71 + 0.58 * ruido2(x * 11, z * 12 + y * 8));
    cc.setXYZ(i, 0.56 * luz, 0.436 * luz, 0.31 * luz);
  }
  caliza.setAttribute('color', cc); caliza.computeVertexNormals();
  const matCaliza = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 });
  matCaliza.onBeforeCompile = function (sh) {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCaliza;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCaliza = (instanceMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCaliza;\n' + glsl('hash', 'ruidoValor'))
      .replace('#include <color_fragment>', `#include <color_fragment>
        float cerca = 1.0 - smoothstep(0.017, 0.076, length(fwidth(vCaliza)));
        float poro = ruidoValor(vCaliza * 47.0);
        float banda = ruidoValor(vec3(vCaliza.x * 5.0, vCaliza.y * 19.0 + vCaliza.z * 5.0 + poro, vCaliza.z * 4.0));
        float veta = 1.0 - smoothstep(0.015,0.07,abs(banda - 0.28));
        diffuseColor.rgb *= mix(1.0, 0.47 + 0.66 * banda + 0.45 * poro - 0.38 * veta, cerca);
        diffuseColor.rgb *= mix(vec3(0.62,0.69,0.55), vec3(1.09,1.05,0.99), smoothstep(0.14,0.56,ruidoValor(vCaliza * 5.0)));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 dxR = dFdx(-vViewPosition), dyR = dFdy(-vViewPosition);
        vec3 tR = cross(dyR, normal), bR = cross(normal, dxR);
        float detR = dot(dxR, tR);
        float hR = 0.009 * banda + 0.004 * poro - 0.002 * veta;
        normal = normalize(normal - cerca * (tR * dFdx(hR) + bR * dFdy(hR)) * sign(detR) / max(abs(detR), 1e-7));`);
  };
  matCaliza.customProgramCacheKey = () => 'caliza-ladera';
  instanciar(caliza, matCaliza, canto, completo);
  // Piedras parcialmente hundidas a ambos lados de la grava. Se actualizan con
  // la Bézier del césped únicamente si cambia el tamaño de la piscina.
  const guijarros = new THREE.InstancedMesh(caliza, matCaliza, completo ? 280 : 148);
  guijarros.receiveShadow = true;
  scene.add(guijarros);
  estaticos.push(guijarros);
  let inicioX, inicioZ;
  function orlarCamino() {
    const {x,z,y,w} = S.uCesped.uCamA.value;
    if (inicioX === x && inicioZ === y) return;
    inicioX=x; inicioZ=y;
    const control = S.uCesped.uCamC.value;
    const azar = aleatorio(312);
    for (let i=0; i<guijarros.count; i++) {
      const t=(i+azar())/guijarros.count, u=1-t;
      const dx=u*(control.x-x)+t*(z-control.x), dz=u*(control.y-y)+t*(w-control.y);
      const xC=u*u*x+2*u*t*control.x+t*t*z, zC=u*u*y+2*u*t*control.y+t*t*w;
      const k=(i%2 ? -1 : 1)*(0.49+0.07*azar())/Math.max(0.1,Math.hypot(dx,dz));
      const e=0.11+0.13*azar();
      pp.set(xC-dz*k,-0.014,zC+dx*k);
      q.setFromAxisAngle(EY, Math.atan2(-dz,dx) + 0.43*(azar()-0.5));
      sc.set(e,0.05+0.07*azar(),e*0.68);
      guijarros.setMatrixAt(i, m4.compose(pp,q,sc));
    }
    guijarros.instanceMatrix.needsUpdate = true;
    guijarros.computeBoundingSphere();
  }
  // Oclusión del suelo al pie de las plantas y piedras, ajustada a la pendiente. Un solo dibujo
  // incluso en móvil, donde no se calcula la oclusión ambiental del posproceso.
  const puntos = [], tonos = [], caras = [];
  for (const [x, z, rx, rz] of sombras) {
    const base = puntos.length / 3;
    puntos.push(x, cota(x, z) + 0.014, Z_BORDE + 0.28 + z);
    tonos.push(0.025, 0.02, 0.012, 0.68);
    for (let j = 0; j < 10; j++) {
      const a = j * Math.PI * 0.2, px = x + Math.cos(a) * rx, pz = Math.max(0, z - Math.sin(a) * rz);
      puntos.push(px, cota(px, pz) + 0.014, Z_BORDE + 0.28 + pz);
      tonos.push(0.025, 0.02, 0.012, 0);
      caras.push(base, base + 1 + j, base + 1 + ((j + 1) % 10));
    }
  }
  const manchas = new THREE.BufferGeometry();
  manchas.setAttribute('position', new THREE.Float32BufferAttribute(puntos, 3));
  manchas.setAttribute('color', new THREE.Float32BufferAttribute(tonos, 4));
  manchas.setIndex(caras);
  const contacto = new THREE.Mesh(manchas, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
  scene.add(contacto); estaticos.push(contacto);
  // fuera del reflejo plano (capa 1, escena.js): están bajo la terraza y nunca se reflejan en la lámina
  const solLadera = S.nivel >= 2 && S.renderer.shadowMap.enabled;
  const matorral = [instanciar(geoLentisco, matMatorral, lentiscos, solLadera), instanciar(geoRomero, matMatorral, romeros, solLadera),
    instanciar(caliza, matCaliza, rocas, solLadera),
    instanciar(F.geometria(), matMatorral, espartos, completo),
    instanciar(gramGeo, matEspiga, aroma, completo), contacto];
  matorral.forEach(function (m) { m.layers.set(1); m.visible = false; });
  if (solLadera) {
    // El reflejo se dibuja antes que la escena y puede renovar el mapa de sombras.
    // La cámara de la luz debe incluir también la capa que omite el espejo.
    S.luz.shadow.camera.layers.enable(1);
    // La sombra se desvanece en los últimos metros del mapa de 48 m de la terraza.
    // Fuera de él se mantiene la oclusión de contacto calculada sobre el relieve.
    S.laderaMar.receiveShadow = true;
    const sueloMat = S.laderaMar.material, prepararLadera = sueloMat.onBeforeCompile;
    sueloMat.onBeforeCompile = function (sh, renderer) {
      prepararLadera.call(this, sh, renderer);
      const luces = THREE.ShaderChunk.lights_fragment_begin.replace('directionalLightShadow.shadowIntensity,',
        `directionalLightShadow.shadowIntensity * (1.0 - smoothstep(0.42, 0.499,
          max(abs(vDirectionalShadowCoord[ i ].x - 0.5), abs(vDirectionalShadowCoord[ i ].y - 0.5)))),`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', luces);
    };
  }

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
  const buganvillas = [0, 1].map(function (i) {
    const g = new THREE.Group();
    const geoCascada = i ? crearCascada(187, 1.73, 1.25) : crearCascada(71, 2.1, 1.7);
    const cascada = new THREE.Mesh(geoCascada, matMatorral); cascada.castShadow = true; cascada.receiveShadow = true;
    cascada.position.z = Z_BORDE;
    const mataB = A.crearArbusto(i ? 38 : 33, i ? 0.86 : 1, true);
    mataB.position.set(0, 0, Z_BORDE - 0.59); mataB.rotation.y = i * 2.4;
    g.add(cascada, mataB); g.visible = false; scene.add(g);
    return g;
  });

  /* 6. Buganvilla. El tronco nace en el arriate y se apoya en el pilar de
     poniente. Los brotes se anclan en la curva de la rama que los sostiene. */
  (function () {
    const F = crearFollaje(77), rr = F.rnd, ramas = [], tallo = new THREE.Color('#746237');
    function brote(p, eje, flor) {
      const fase = rr() * 6.28, fuerza = 0.31 + 0.26 * rr(), largo = eje.length();
      const d = eje.normalize(), u = V3(0,0,0).crossVectors(d, EY).normalize(), v = V3(0,0,0).crossVectors(u, d);
      F.hoja(p, d, v, largo, 0.011, 0, v, tallo, null, fuerza, fase, 0);
      // Hojas alternas a lo largo del tallo y dos ternas de brácteas en la punta.
      const n = 6 + Math.floor(rr() * 4);
      for (let j = 0; j < n + (flor ? 6 : 0); j++) {
        const bractea = j >= n;
        const t = bractea ? (j < n + 3 ? 0.87 : 1) : 0.10 + 0.86 * j/n;
        const a = fase + (bractea ? (j-n)*2.094 + t*8 : j*2.52 + rr()*0.5);
        const origen = p.clone().addScaledVector(d, largo*t);
        const radial = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
        const dir = radial.clone().addScaledVector(d, 0.38 + rr()).normalize();
        const cara = d.clone().addScaledVector(dir, -d.dot(dir)).normalize();
        const normal = radial.addScaledVector(d, 0.74).addScaledVector(EY, 0.54).normalize();
        const tam = (0.78 + rr()*0.49) * (completo ? 1 : 1.16);
        const c = variar(bractea ? flor : '#47672E', rr, 0.31, 0.08).multiplyScalar(0.64 + t*0.48);
        const punta = c.clone().multiplyScalar(1.36);
        F.hoja(origen, dir, cara, (bractea ? 0.057 : 0.093)*tam, (bractea ? 0.048 : 0.054)*tam,
          bractea ? 0.004 : 0.018, normal, c, punta, fuerza*t, fase);
      }
    }
    function guia(puntos, radio, cantidad, inicio, flores) {
      const pts = puntos.map(p => V3(...p)), curva = new THREE.CatmullRomCurve3(pts);
      ramas.push(A.rama(pts, radio, 0.005, puntos.length * (completo ? 3 : 2)).geometry);
      const n = Math.round(cantidad*kH);
      for (let j = 0; j < n; j++) {
        const t = inicio + (1-inicio) * (j+rr())/n, p = curva.getPointAt(t);
        const a = 2.40*j + rr()*0.8, r = 0.11 + 0.20*rr();
        const eje = V3(Math.cos(a), p.y > 3.02 ? 0.9*rr() : rr()-0.40, Math.sin(a)).normalize();
        const grupo = ruido2(p.z*2.8 + p.x, p.y*3.2 + p.x*1.9);
        const flor = rr() < flores*(0.29 + grupo) ? BUG[Math.floor(rr()*3)] : null;
        brote(p, eje.multiplyScalar(r*(0.64 + grupo*0.68)), flor);
      }
    }
    const cuello = [6.65, 1.43, -14.60], cruz = [6.61, 2.56, -14.69], alto = [6.51, 3.14, -14.56];
    guia([[6.72,-0.05,-15.43],[6.76,0.38,-15.30],[6.68,0.69,-14.78],
      [6.62,1.08,-14.64],cuello,[6.68,1.95,-14.76],cruz,[6.45,2.96,-14.72],alto],
      0.043, 46, 0.26, 0.31);
    guia([cuello,[6.66,1.88,-14.40],[6.60,2.35,-14.27],[6.59,2.74,-14.04],
      [6.48,2.82,-13.66],[6.42,2.62,-13.37]], 0.019, 37, 0.06, 0.62);
    guia([cruz,[6.85,2.84,-14.97],[7.28,3.15,-14.85],[8.02,3.21,-14.44],
      [8.52,3.19,-14.53],[9.15,3.16,-14.35]], 0.022, 46, 0.10, 0.54);
    guia([alto,[6.69,3.17,-14.02],[6.52,3.15,-13.51],[6.62,3.22,-12.99],
      [6.41,3.07,-12.69],[6.36,2.73,-12.56]], 0.025, 66, 0, 0.92);
    guia([alto,[7.06,3.24,-14.12],[7.51,3.19,-13.51],[7.91,3.23,-13.34],
      [8.44,3.15,-12.89]], 0.021, 54, 0.04, 0.82);
    const madera = new THREE.Mesh(mergeGeometries(ramas), A.matCorteza);
    const hojas = new THREE.Mesh(F.geometria(), matEspiga);
    madera.castShadow = madera.receiveShadow = hojas.castShadow = hojas.receiveShadow = true;
    S.casa.add(madera, hojas);
  })();

  S.estaticos = (S.estaticos || []).concat(estaticos);
  S.finca = {
    /* El monte bajo solo se ve con la cámara fuera de la terraza (desde el mar) o mirando muy de arriba
       (por encima del pretil, la visual baja más deprisa que la ladera): en la portada, el jardín y casi
       toda la obra queda tapado por el muro y no se pinta. Cada fotograma (bucle.js), sin recompilar. */
    mirar: function (cam) {
      const p = cam.position, dz = Z_BORDE + 0.3 - p.z;
      const ver = dz < 0.2 || (p.y - 0.56) / dz > 0.8;
      if (solLadera && matorral[0].visible !== ver) S.renderer.shadowMap.needsUpdate = true;
      for (const m of matorral) m.visible = ver;
    },
    /* Las buganvillas del muro, a los lados del pavimento (fuera del hueco del desbordante); durante la
       obra no están (el jardín se replanta al final, como la lavanda) */
    disponer: function (fase, pav) {
      orlarCamino();
      const ver = fase >= 5.8;
      buganvillas[0].visible = buganvillas[1].visible = ver;
      if (!ver) return;
      buganvillas[0].position.set(pav[0] - 0.5, 0, 0);
      buganvillas[1].position.set(pav[2] + 1.0, 0, 0);
    }
  };
}
