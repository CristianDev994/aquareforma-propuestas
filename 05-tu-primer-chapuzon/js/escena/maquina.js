/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · maquina.js
   Miniexcavadora de cadenas para la excavación (ronda 3: «la excavación se hace sola, sin máquina»). Genérica,
   sin marca ni rótulos y sin nadie en la cabina (la escena no lleva personas): cadenas con sus rodillos, hoja
   empujadora, chasis giratorio con contrapeso, cabina de cristal tintado, pluma, balancín y cazo con dientes y
   sus cilindros hidráulicos. Llega por el lado del montón al empezar la excavación, hace sus ciclos (cava, sube,
   gira hacia el montón, vacía y vuelve) y se va al acabar. Todo va con la fase del scroll (nada con el reloj):
   con movimiento reducido o el reloj congelado queda quieta en su postura. Código propio.
   ========================================================================== */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLSL_COMUN, abollar, aleatorio, clamp, lerp, suave } from './base.js';
import { unirPiezas } from './acopio.js';

export function crearMaquina(S) {
  const { scene } = S;
  // ronda 4: amarillo de obra algo apagado (el '#E0A21E' brillante parecía de juguete), con roces, polvo y barro
  const pintura = new THREE.MeshStandardMaterial({ color: '#CF9A2C', roughness: 0.55, metalness: 0.12 });
  const negro = new THREE.MeshStandardMaterial({ color: '#25282A', roughness: 0.82, metalness: 0.1 });
  const acero = new THREE.MeshStandardMaterial({ color: '#A3A9AC', roughness: 0.3, metalness: 0.85 });
  // (ronda 5: cristal tintado que deja ver el asiento y los marcos: opaco y negro, la cabina era una caja negra)
  const vidrio = new THREE.MeshStandardMaterial({ color: '#40525C', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.45, depthWrite: false });
  const gastado = new THREE.MeshStandardMaterial({ color: '#6E6A62', roughness: 0.7, metalness: 0.5 });
  /* Desgaste sin texturas, en las coordenadas de cada pieza (no se desliza al moverse la máquina): pintura saltada
     en los cantos y rozaduras (metal oscuro), polvo de obra y manchas de barro seco */
  function ensuciar(m, barro, roces, polvo) {
    m.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLocS;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocS = transformed;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLocS;\n' + GLSL_COMUN)
        .replace('#include <map_fragment>', ['#include <map_fragment>',
          'vec3 qS = vLocS * 13.0;',
          'float n1S = ruido(qS.xz + qS.y * 0.7), n2S = ruido(qS.zy * 1.9 + 4.1), n3S = ruido(qS.xy * 3.3 + 7.7);',
          'float roceS = smoothstep(0.7, 0.86, n2S * 0.6 + n3S * 0.4) * ' + roces.toFixed(2) + ';',
          'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.12, 0.11), roceS);',
          'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.36, 0.28), (0.55 + 0.45 * n1S) * ' + (polvo * 0.35).toFixed(3) + ');',
          'float barroS = smoothstep(0.38, 0.66, n1S * 0.7 + n3S * 0.3) * ' + barro.toFixed(2) + ';',
          'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.23, 0.18, 0.12), barroS);'].join('\n'))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, max(barroS, roceS * 0.5));');
    };
    m.customProgramCacheKey = function () { return 'aqf-maq-' + barro + '-' + roces + '-' + polvo; };
  }
  // (ronda 5: roces y barro más finos y escasos en la pintura: de cerca, las manchas grandes parecían camuflaje)
  ensuciar(pintura, 0.08, 0.45, 0.5);
  ensuciar(negro, 0.14, 0, 0.42);
  ensuciar(gastado, 0.55, 0.4, 0.4);
  function pieza(geo, mat, x, y, z, padre) {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; padre.add(m); return m;
  }
  const caja = (w, h, d, r) => (r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d));

  const maquina = new THREE.Group(); maquina.visible = false; scene.add(maquina);
  // tren de rodaje (ronda 5): cada cadena es un lazo de 40 zapatas con su garra (instanciadas: una malla para las
  // dos), que rodea la rueda motriz dentada de atrás, la guía de delante y tres rodillos abajo, con el bastidor
  // dentro (antes, una caja redondeada con nueve listones encima)
  const R_C = 0.16, X_C = 0.62, Y_C = 0.2, N_Z = 40, LARGO_C = 4 * X_C + 2 * Math.PI * R_C;
  const geoZapata = (function () {
    const a = new THREE.BoxGeometry(0.074, 0.03, 0.3), b = new THREE.BoxGeometry(0.018, 0.022, 0.3);
    b.translate(0.0, 0.024, 0);
    const pa = a.attributes.position.array, pb = b.attributes.position.array;
    const g = new THREE.BufferGeometry(), pos = new Float32Array(pa.length + pb.length), nor = new Float32Array(pa.length + pb.length);
    pos.set(pa, 0); pos.set(pb, pa.length); nor.set(a.attributes.normal.array, 0); nor.set(b.attributes.normal.array, pa.length);
    const ia = a.index.array, ib = b.index.array, idx = new Uint16Array(ia.length + ib.length), off = pa.length / 3;
    idx.set(ia, 0); for (let i = 0; i < ib.length; i++) idx[ia.length + i] = ib[i] + off;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
  })();
  const zapatas = new THREE.InstancedMesh(geoZapata, negro, N_Z * 2);
  zapatas.castShadow = true; zapatas.receiveShadow = true; maquina.add(zapatas);
  const mZ = new THREE.Matrix4(), qZ = new THREE.Quaternion(), eZ = new THREE.Euler(), pZ = new THREE.Vector3(), uno = new THREE.Vector3(1, 1, 1);
  function puntoCadena(s, out) {   // s: distancia a lo largo del lazo; devuelve el ángulo de la normal hacia fuera
    const tramo = 2 * X_C, arco = Math.PI * R_C;
    if (s < tramo) { out.set(X_C - s, Y_C + R_C, 0); return Math.PI / 2; }                       // arriba, hacia atrás
    s -= tramo;
    if (s < arco) { const a = Math.PI / 2 + s / R_C; out.set(-X_C + Math.cos(a) * R_C, Y_C + Math.sin(a) * R_C, 0); return a; }
    s -= arco;
    if (s < tramo) { out.set(-X_C + s, Y_C - R_C, 0); return -Math.PI / 2; }                      // abajo, hacia delante
    s -= tramo;
    const a = -Math.PI / 2 + s / R_C; out.set(X_C + Math.cos(a) * R_C, Y_C + Math.sin(a) * R_C, 0); return a;
  }
  zapatas.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  function rodar(x) {
    // Las zapatas del tramo inferior tienen velocidad nula respecto al terreno.
    for (let i = 0; i < N_Z; i++) {
      const s = ((i + 0.5) / N_Z * LARGO_C + x) % LARGO_C;
      const ang = puntoCadena(s < 0 ? s + LARGO_C : s, pZ);
      eZ.set(0, 0, ang - Math.PI / 2); qZ.setFromEuler(eZ);
      pZ.z = -0.52;
      zapatas.setMatrixAt(i, mZ.compose(pZ, qZ, uno));
      pZ.z = 0.52;
      zapatas.setMatrixAt(N_Z + i, mZ.compose(pZ, qZ, uno));
    }
    zapatas.instanceMatrix.needsUpdate = true;
  }
  rodar(0);
  [-0.52, 0.52].forEach(function (z) {
    pieza(caja(1.3, 0.2, 0.16, 0.04), negro, 0, Y_C, z, maquina);                                   // bastidor
    const motriz = pieza(new THREE.CylinderGeometry(R_C - 0.02, R_C - 0.02, 0.2, 12).rotateX(Math.PI / 2), gastado, -X_C, Y_C, z, maquina);
    for (let k = 0; k < 10; k++) {   // dientes de la rueda motriz, entre las zapatas
      const d = pieza(caja(0.05, 0.05, 0.08), gastado, -X_C + Math.cos(k * 0.628) * (R_C - 0.02), Y_C + Math.sin(k * 0.628) * (R_C - 0.02), z, maquina);
      d.rotation.z = k * 0.628;
    }
    pieza(new THREE.CylinderGeometry(0.07, 0.07, 0.22, 10).rotateX(Math.PI / 2), acero, -X_C, Y_C, z * 1.02, maquina);   // cubo
    pieza(new THREE.CylinderGeometry(R_C - 0.025, R_C - 0.025, 0.2, 16).rotateX(Math.PI / 2), gastado, X_C, Y_C, z, maquina); // guía
    [-0.32, 0, 0.32].forEach(function (x) { pieza(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 10).rotateX(Math.PI / 2), gastado, x, Y_C - R_C + 0.075, z, maquina); });
    motriz.userData.motriz = true;
  });
  pieza(caja(0.9, 0.16, 0.7, 0.03), negro, 0, 0.42, 0, maquina);
  // hoja empujadora de chapa curva (vertedera) con su cuchilla y los dos brazos al bastidor
  const perfilHoja = new THREE.Shape();
  perfilHoja.moveTo(0, -0.15); perfilHoja.lineTo(0.035, -0.15); perfilHoja.quadraticCurveTo(-0.05, 0.0, 0.03, 0.15);
  perfilHoja.lineTo(-0.005, 0.15); perfilHoja.quadraticCurveTo(-0.085, 0.0, 0, -0.15);
  const geoHoja = new THREE.ExtrudeGeometry(perfilHoja, { depth: 1.36, bevelEnabled: false, curveSegments: 8 });
  geoHoja.translate(0, 0, -0.68);
  const hoja = pieza(geoHoja, pintura, 1.02, 0.2, 0, maquina);
  pieza(caja(0.05, 0.03, 1.36), gastado, 1.03, 0.05, 0, maquina);   // cuchilla
  [-0.36, 0.36].forEach(function (z) { const b = pieza(caja(0.42, 0.07, 0.08, 0.02), pintura, 0.8, 0.22, z, maquina); b.rotation.z = 0.12; });

  // chasis giratorio: cuerpo, contrapeso redondeado, capó y cabina con sus montantes y cristales
  const casa = new THREE.Group(); casa.position.y = 0.52; maquina.add(casa);
  pieza(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 24), negro, 0, 0.02, 0, casa);
  pieza(caja(1.2, 0.42, 1.1, 0.06), pintura, -0.08, 0.28, 0, casa);
  pieza(caja(0.4, 0.5, 1.12, 0.16), pintura, -0.62, 0.3, 0, casa);   // contrapeso
  pieza(caja(0.55, 0.24, 0.5, 0.06), pintura, -0.32, 0.6, 0.27, casa);   // capó
  const cab = new THREE.Group(); cab.position.set(0.1, 0.48, -0.2); casa.add(cab);
  [[0.38, 0.4], [0.38, -0.4], [-0.38, 0.4], [-0.38, -0.4]].forEach(function (p) { pieza(caja(0.05, 1.0, 0.05), negro, p[0], 0.5, p[1], cab); });
  pieza(caja(0.86, 0.06, 0.9, 0.02), pintura, 0, 1.02, 0, cab);
  pieza(caja(0.02, 0.88, 0.76), vidrio, 0.39, 0.5, 0, cab);
  pieza(caja(0.72, 0.88, 0.02), vidrio, 0, 0.5, 0.41, cab);
  pieza(caja(0.72, 0.88, 0.02), vidrio, 0, 0.5, -0.41, cab);
  pieza(caja(0.02, 0.5, 0.76), vidrio, -0.39, 0.72, 0, cab);
  pieza(caja(0.5, 0.1, 0.5), negro, -0.05, 0.12, 0, cab);   // asiento vacío
  // ronda 5: marcos de los cristales (travesaño del parabrisas y montante de la puerta), techo que vuela con su
  // canto, faros de trabajo, retrovisor, asidero, escape y rejilla del capó
  pieza(caja(0.04, 0.04, 0.8), negro, 0.4, 0.42, 0, cab);
  pieza(caja(0.04, 0.88, 0.04), negro, 0.02, 0.5, -0.42, cab);
  pieza(caja(0.04, 0.04, 0.8), negro, -0.4, 0.46, 0, cab);
  pieza(caja(0.96, 0.05, 1.0, 0.02), negro, 0.02, 1.07, 0, cab);
  [-0.25, 0.25].forEach(function (z) { pieza(caja(0.06, 0.06, 0.09, 0.01), acero, 0.46, 1.04, z, cab); });
  const varilla = pieza(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 6), negro, 0.42, 0.85, -0.52, cab); varilla.rotation.x = 0.9;
  pieza(caja(0.02, 0.1, 0.07), negro, 0.42, 0.95, -0.64, cab);
  pieza(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), acero, 0.2, 0.55, -0.44, cab);
  pieza(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 8), negro, -0.5, 0.86, 0.38, casa);   // escape
  for (let i = 0; i < 5; i++) pieza(caja(0.32, 0.012, 0.03), negro, -0.32, 0.725, 0.1 + i * 0.075, casa);   // rejilla
  // Cárter, rejillas laterales y bandas negras que siguen la chapa del contrapeso.
  pieza(caja(1.33, 0.085, 1.15, 0.035), negro, -0.12, 0.105, 0, casa);
  pieza(caja(0.075, 0.5, 0.47, 0.03), negro, -0.27, 0.4, 0, cab).rotation.z = 0.13;
  // Base de goma y tulipa de la baliza en la esquina del techo.
  pieza(new THREE.CylinderGeometry(0.062, 0.071, 0.04, 12), negro, -0.315, 1.11, 0.32, cab);
  const ambar = new THREE.MeshStandardMaterial({ color: '#EB710B', roughness: 0.21, emissive: '#7E3600' });
  pieza(new THREE.CylinderGeometry(0.044, 0.054, 0.081, 12), ambar, -0.315, 1.17, 0.32, cab);
  for (const signo of [-1, 1]) {
    pieza(caja(0.27, 0.25, 0.09, 0.02), negro, -0.1, 0.2, signo * 0.29, cab);
    pieza(new THREE.CylinderGeometry(0.011, 0.015, 0.16, 8), acero, 0.025, 0.39, signo * 0.29, cab).rotation.z = -0.26;
    pieza(caja(0.047, 0.078, 0.044, 0.02), negro, 0.046, 0.47, signo * 0.29, cab);
    for (let i = 0; i < 6; i++) pieza(caja(0.027, 0.19, 0.016), negro, -0.32 + i * 0.063, 0.32, signo * 0.55, casa).rotation.z = -0.2;
    for (let i = 0; i < 3; i++) pieza(caja(0.042, 0.19, 0.012), negro, -0.65 + i * 0.071, 0.32, signo * 0.562, casa).rotation.z = signo * 0.39;
  }

  // pluma, balancín y cazo, cada uno en su articulación (rotation.z: hacia arriba positivo)
  const pie = new THREE.Group(); pie.position.set(0.55, 0.42, 0.18); casa.add(pie);
  pieza(caja(0.24, 0.3, 0.22, 0.04), pintura, 0.02, 0, 0, pie);
  const j1 = new THREE.Group(); j1.position.set(0.1, 0.05, 0); pie.add(j1);
  const L1 = 1.75, L2 = 1.2;
  // Pluma acodada con sección variable y pistón en dos tramos entre las orejetas inferiores.
  const perfil = new THREE.Shape();
  perfil.moveTo(-0.02, -0.08); perfil.lineTo(0.57, 0.105); perfil.lineTo(L1, -0.063);
  perfil.lineTo(L1, 0.063); perfil.lineTo(0.56, 0.36); perfil.lineTo(-0.02, 0.085); perfil.closePath();
  pieza(new THREE.ExtrudeGeometry(perfil, { depth: 0.128, bevelSegments: 1, bevelSize: 0.012, bevelThickness: 0.012 }), pintura, 0, 0, -0.064, j1);
  pieza(caja(0.085, 0.23, 0.13, 0.01), pintura, 1.32, -0.045, 0, j1);
  pieza(caja(0.11, 0.18, 0.12, 0.02), pintura, 0.56, 0.36, 0, j1);
  // latiguillos: dos mangueras hidráulicas por encima de la pluma y del balancín
  [-0.045, 0.045].forEach(function (zL) {
    const linea = new THREE.CatmullRomCurve3([[0.18, 0.195], [0.56, 0.395], [0.88, 0.326], [1.52, 0.183], [1.71, 0.12], [1.77, 0.035]].map(([x, y]) => new THREE.Vector3(x, y, zL)));
    pieza(new THREE.TubeGeometry(linea, 18, 0.016, 6, false), negro, 0, 0, 0, j1);
  });
  // los latiguillos salen del chasis en curva hasta la pluma (ronda 5: antes, solo los tramos rectos)
  [-0.05, 0.05].forEach(function (zL) {
    const curva = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.32, -0.12, zL * 1.6), new THREE.Vector3(-0.12, 0.2, zL * 1.3),
      new THREE.Vector3(0.12, 0.2, zL), new THREE.Vector3(0.24, 0.22, zL)]);
    pieza(new THREE.TubeGeometry(curva, 14, 0.017, 6, false), negro, 0, 0, 0, j1);
  });
  const j2 = new THREE.Group(); j2.position.set(L1, 0, 0); j1.add(j2);
  pieza(caja(L2, 0.14, 0.12, 0.03), pintura, L2 / 2, 0, 0, j2);
  pieza(caja(0.29, 0.14, 0.12, 0.03), pintura, -0.115, 0, 0, j2);
  pieza(caja(0.11, 0.18, 0.105, 0.02), pintura, 0.14, 0.083, 0, j2);
  [-0.04, 0.04].forEach(function (zL) {
    pieza(new THREE.CylinderGeometry(0.014, 0.014, L2 * 0.85, 6).rotateZ(Math.PI / 2), negro, L2 * 0.45, -0.085, zL, j2);
  });
  const j3 = new THREE.Group(); j3.position.set(L2, 0, 0); j2.add(j3);
  // cazo (ronda 5): concha curva de chapa con sus dos costados, la cuchilla y cinco dientes (antes, una caja)
  const concha = new THREE.Shape();
  concha.moveTo(0.02, 0.05); concha.quadraticCurveTo(-0.12, -0.1, 0.0, -0.27); concha.quadraticCurveTo(0.14, -0.36, 0.37, -0.3);
  concha.lineTo(0.355, -0.27); concha.quadraticCurveTo(0.15, -0.32, 0.035, -0.245); concha.quadraticCurveTo(-0.075, -0.1, 0.05, 0.03);
  concha.lineTo(0.02, 0.05);
  const geoConcha = new THREE.ExtrudeGeometry(concha, { depth: 0.4, bevelEnabled: false, curveSegments: 10 });
  geoConcha.translate(0, 0, -0.2);
  pieza(geoConcha, gastado, 0, 0, 0, j3);
  const costado = new THREE.Shape();
  costado.moveTo(0.02, 0.05); costado.quadraticCurveTo(-0.12, -0.1, 0.0, -0.27); costado.quadraticCurveTo(0.14, -0.36, 0.37, -0.3);
  costado.lineTo(0.12, 0.02); costado.lineTo(0.02, 0.05);
  const geoCostado = new THREE.ExtrudeGeometry(costado, { depth: 0.014, bevelEnabled: false, curveSegments: 10 });
  [-0.207, 0.193].forEach(function (z) { pieza(geoCostado, gastado, 0, 0, z, j3); });
  pieza(caja(0.06, 0.08, 0.16, 0.01), pintura, 0.06, 0.06, 0, j3);   // orejeta del bulón
  for (let i = 0; i < 5; i++) {
    const d = pieza(new THREE.ConeGeometry(0.028, 0.1, 4).rotateZ(-Math.PI / 2), acero, 0.41, -0.305, -0.16 + i * 0.08, j3);
    d.rotation.z = -0.2; d.scale.set(1, 1, 0.7);
  }
  // La carga se amolda a la concha. Al volcar sale entre los dientes en terrones de distinto calibre.
  const sueloCazo = abollar(new THREE.IcosahedronGeometry(1, 3), 0.35, 310);
  const tierra = sueloCazo.attributes.position;
  for (let i = 0; i < tierra.count; i++) {
    const x = tierra.getX(i), y = tierra.getY(i), z = tierra.getZ(i);
    tierra.setXYZ(i, 0.175 * x, Math.max(-0.15, y * 0.177 - x * 0.065), clamp(z * 0.243, -0.188, 0.188));
  }
  sueloCazo.computeVertexNormals();
  const carga = pieza(sueloCazo, S.mat.tierra, 0.16, -0.111, 0, j3);
  for (const articulacion of [j1, j2, j3]) {
    pieza(new THREE.CylinderGeometry(0.082, 0.082, 0.175, 12).rotateX(Math.PI / 2), pintura, 0, 0, 0, articulacion);
    pieza(new THREE.CylinderGeometry(0.044, 0.044, 0.2, 12).rotateX(Math.PI / 2), acero, 0, 0, 0, articulacion);
  }
  // Cada cilindro pivota en los dos bulones. El cuerpo mantiene su longitud y solo se extiende el vástago.
  const vertical = new THREE.Vector3(0, 1, 0);
  function hidraulico(base, junta, x0, y0, x1, y1, largo, radio) {
    const a = new THREE.Vector3(x0, y0, 0), b = new THREE.Vector3(x1, y1, 0), eje = new THREE.Vector3();
    const bulon = new THREE.CylinderGeometry(0.032, 0.032, 0.166, 10).rotateX(Math.PI / 2);
    pieza(bulon, acero, x0, y0, 0, base);
    pieza(bulon, acero, x1, y1, 0, junta);
    const g = new THREE.Group(); g.position.copy(a); base.add(g);
    pieza(new THREE.CylinderGeometry(radio, radio, largo, 10), negro, 0, largo / 2, 0, g);
    const vastago = pieza(new THREE.CylinderGeometry(radio * 0.59, radio * 0.59, 1, 10), acero, 0, 0, 0, g);
    return () => {
      eje.copy(b).applyQuaternion(junta.quaternion).add(junta.position).sub(a);
      vastago.scale.y = Math.max(0.001, eje.length() - largo + 0.01);
      vastago.position.y = largo - 0.01 + vastago.scale.y / 2;
      g.quaternion.setFromUnitVectors(vertical, eje.normalize());
    };
  }
  const pluma = hidraulico(pie, j1, 0.08, -0.127, 1.32, -0.122, 0.81, 0.052);
  const brazo = hidraulico(j1, j2, 0.56, 0.414, -0.218, 0, 0.76, 0.047);
  const pala = hidraulico(j2, j3, 0.14, 0.14, 0.06, 0.082, 0.62, 0.038);
  [maquina, casa, cab, pie, j1, j2, j3].forEach(unirPiezas);

  // La tercera componente es el ángulo ABSOLUTO del cazo. Al alzar la pluma, el balancín
  // compensa el giro para mantener la carga en la concha hasta llegar a la descarga.
  const POSE = {
    reposo: [0.58, -2.22, 0.22], cava: [-0.055, -1.05, -0.58], recoge: [0.05, -1.62, 0.52],
    sube: [0.7, -1.93, 0.48], vacia: [0.75, -1.30, -0.99]
  };
  const pose = [0, 0, 0];
  function mezclarPose(a, b, t) { for (let i = 0; i < 3; i++) pose[i] = lerp(a[i], b[i], t); }
  const pM = new THREE.Vector3();
  function posicionX(m, exc) {
    const frente = clamp(m.x0 + m.L * (exc * 1.35 - 0.175), m.x0, m.x1);
    return Math.max(frente + 2.5, Math.min(m.x1, m.x0 + m.L * exc * 1.35) + 1.08);
  }
  // La caída queda ligada al scroll, incluso al retroceder. Se reconstruye la posición de salida
  // de cada terrón, para que el retorno del brazo no arrastre los que ya están en el aire.
  const azar = aleatorio(624), cantidad = S.nivel >= 3 ? 68 : 34;
  const vertido = new THREE.InstancedMesh(abollar(new THREE.IcosahedronGeometry(1, 0), 0.65, 17), S.mat.tierra, cantidad);
  vertido.visible = false; vertido.frustumCulled = false; vertido.castShadow = vertido.receiveShadow = true;
  vertido.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(vertido);
  const terrones = Array.from({ length: cantidad }, () => {
    const sale = 0.745 + azar() * 0.065, k = suave(0.68, 0.81, sale);
    const a = lerp(POSE.sube[0], POSE.vacia[0], k), b = a + lerp(POSE.sube[1], POSE.vacia[1], k);
    const d = lerp(POSE.sube[2], POSE.vacia[2], k);
    const radio = pie.position.x + j1.position.x + L1 * Math.cos(a) + L2 * Math.cos(b) + 0.38 * Math.cos(d) + 0.27 * Math.sin(d);
    const alto = casa.position.y + pie.position.y + j1.position.y + L1 * Math.sin(a) + L2 * Math.sin(b) + 0.38 * Math.sin(d) - 0.27 * Math.cos(d);
    return { sale, radio, alto, lado: pie.position.z + 0.32 * (azar() - 0.5), deriva: azar() - 0.5,
      velocidad: 0.08 + 0.42 * azar(), tam: 0.014 + 0.049 * azar() ** 2, giro: azar() * 6.28 };
  });
  const trozo = new THREE.Object3D();
  function descargar(m, monton, vuelta, c) {
    let n = 0;
    for (const p of terrones) {
      const t = (c - p.sale) / 0.17;
      if (t <= 0 || t >= 1) continue;
      const x = posicionX(m, suave(0, 7, vuelta + p.sale));
      const ang = Math.atan2(monton.z - pM.z, x - monton.x);
      const alcance = p.radio + t * p.velocidad, lado = p.lado + 0.64 * t * p.deriva;
      const y = p.alto + pM.y - 0.26 * t - (p.alto - 0.18) * t * t;
      trozo.position.set(x - alcance * Math.cos(ang) - lado * Math.sin(ang), y, pM.z + alcance * Math.sin(ang) - lado * Math.cos(ang));
      trozo.rotation.set(p.giro + 4 * t, 3 * t, p.giro * 2);
      const tam = p.tam * suave(0, 0.06, t);
      trozo.scale.set(tam, tam * 0.77, tam * 1.13);
      trozo.updateMatrix(); vertido.setMatrixAt(n++, trozo.matrix);
    }
    vertido.visible = n > 0;
    vertido.count = n;
    if (n) vertido.instanceMatrix.needsUpdate = true;
  }

  /* fase (0..8) y el marco de la obra (obra.js): llega con la excavación (fase 0,9-1,05), siete ciclos hasta
     fase 1,85 y se va (1,92-2,12) por el lado del montón */
  function disponer(fase, m, monton) {
    const llega = suave(0.88, 1.06, fase), sevA = suave(1.9, 2.12, fase);
    maquina.visible = fase > 0.88 && fase < 2.12;
    vertido.visible = false;
    if (!maquina.visible) return;
    const fuera = (m.L + 7.5) * (1 - llega) + 7.5 * sevA;
    // La zona sin excavar sostiene las orugas. Retrocede al ritmo de la rampa (misma
    // función que en el vértice de la excavación) y deja sitio para el talud de la cabecera.
    const exc = S.matVaso.uniforms.uExc.value;
    const avance = posicionX(m, exc);
    pM.set(avance + fuera, -0.013, m.cz - 0.51);
    rodar(pM.x);
    maquina.position.copy(pM);
    maquina.rotation.y = Math.PI;   // mira a −x, hacia el vaso
    // hacia el montón, en coordenadas de la máquina (girada 180°): yaw = atan2(−lz, lx)
    const lx = -(monton.x - pM.x), lz = -(monton.z - pM.z), yawM = Math.atan2(-lz, lx);
    const trabajo = fase >= 1.05 && fase <= 1.9;
    let yaw = 0, conCarga = 0, vuelco = 0;
    if (!trabajo) { for (let i = 0; i < 3; i++) pose[i] = POSE.reposo[i]; }
    else {
      const k = clamp((fase - 1.05) / 0.8, 0, 1) * 7, c = k - Math.floor(k);
      vuelco = suave(0.71, 0.815, c);
      if (c > 0.745 && c < 0.98) descargar(m, monton, Math.floor(k), c);
      if (c < 0.2) { mezclarPose(POSE.sube, POSE.cava, suave(0, 0.2, c)); }
      else if (c < 0.32) { mezclarPose(POSE.cava, POSE.recoge, suave(0.2, 0.32, c)); conCarga = suave(0.2, 0.32, c); }
      else if (c < 0.49) { mezclarPose(POSE.recoge, POSE.sube, suave(0.32, 0.49, c)); conCarga = 1; }
      else if (c < 0.68) { mezclarPose(POSE.sube, POSE.sube, 0); yaw = yawM * suave(0.49, 0.68, c); conCarga = 1; }
      else if (c < 0.81) { mezclarPose(POSE.sube, POSE.vacia, suave(0.68, 0.81, c)); yaw = yawM; conCarga = 1 - suave(0.74, 0.81, c); }
      else { mezclarPose(POSE.vacia, POSE.sube, suave(0.81, 0.96, c)); yaw = yawM * (1 - suave(0.81, 1, c)); }
      // al principio y al final del trabajo, desde y hacia la postura de reposo
      const borde = suave(1.05, 1.12, fase) * (1 - suave(1.84, 1.9, fase));
      for (let i = 0; i < 3; i++) pose[i] = lerp(POSE.reposo[i], pose[i], borde);
      yaw *= borde; conCarga *= borde;
    }
    casa.rotation.y = yaw;
    j1.rotation.z = pose[0]; j2.rotation.z = pose[1]; j3.rotation.z = pose[2] - pose[0] - pose[1];
    pluma(); brazo(); pala();
    carga.visible = conCarga > 0.02;
    carga.position.set(0.16 + vuelco * 0.21, -0.238 + conCarga * 0.127, 0);
    const ancho = Math.max(0.01, Math.sqrt(conCarga));
    carga.scale.set(ancho, Math.max(0.01, conCarga), ancho);
  }
  S.maquina = { grupo: maquina, disponer };
  return S.maquina;
}
