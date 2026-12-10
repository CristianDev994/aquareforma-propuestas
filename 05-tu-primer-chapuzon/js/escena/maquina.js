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
import { GLSL_COMUN, clamp, lerp, suave } from './base.js';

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
  ensuciar(negro, 0.75, 0, 0.5);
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
  [-0.52, 0.52].forEach(function (z, lado) {
    for (let i = 0; i < N_Z; i++) {
      const ang = puntoCadena((i + 0.5) / N_Z * LARGO_C, pZ);
      pZ.z = z; eZ.set(0, 0, ang - Math.PI / 2); qZ.setFromEuler(eZ);
      zapatas.setMatrixAt(lado * N_Z + i, mZ.compose(pZ, qZ, uno));
    }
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

  // pluma, balancín y cazo, cada uno en su articulación (rotation.z: hacia arriba positivo)
  const pie = new THREE.Group(); pie.position.set(0.55, 0.42, 0.18); casa.add(pie);
  pieza(caja(0.24, 0.3, 0.22, 0.04), pintura, 0.02, 0, 0, pie);
  const j1 = new THREE.Group(); j1.position.set(0.1, 0.05, 0); pie.add(j1);
  const L1 = 1.75, L2 = 1.2;
  pieza(caja(L1, 0.18, 0.15, 0.04), pintura, L1 / 2, 0, 0, j1);
  pieza(new THREE.CylinderGeometry(0.035, 0.035, L1 * 0.7, 8).rotateZ(Math.PI / 2), acero, L1 * 0.4, -0.15, 0, j1);
  // latiguillos: dos mangueras hidráulicas por encima de la pluma y del balancín
  [-0.045, 0.045].forEach(function (zL) {
    pieza(new THREE.CylinderGeometry(0.016, 0.016, L1 * 0.92, 6).rotateZ(Math.PI / 2), negro, L1 * 0.5, 0.105, zL, j1);
  });
  // los latiguillos salen del chasis en curva hasta la pluma (ronda 5: antes, solo los tramos rectos)
  [-0.05, 0.05].forEach(function (zL) {
    const curva = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.32, -0.12, zL * 1.6), new THREE.Vector3(-0.12, 0.2, zL * 1.3),
      new THREE.Vector3(0.12, 0.2, zL), new THREE.Vector3(0.3, 0.11, zL)]);
    pieza(new THREE.TubeGeometry(curva, 14, 0.017, 6, false), negro, 0, 0, 0, j1);
  });
  const j2 = new THREE.Group(); j2.position.set(L1, 0, 0); j1.add(j2);
  pieza(caja(L2, 0.14, 0.12, 0.03), pintura, L2 / 2, 0, 0, j2);
  pieza(new THREE.CylinderGeometry(0.03, 0.03, L2 * 0.7, 8).rotateZ(Math.PI / 2), acero, L2 * 0.45, 0.12, 0, j2);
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
  // un poco de tierra en el cazo mientras carga
  const carga = pieza(new THREE.SphereGeometry(0.17, 10, 8).scale(1, 0.55, 1.2), S.mat.tierra, 0.12, -0.02, 0, j3);

  const POSE = {   // [pluma, balancín, cazo]
    reposo: [0.35, -2.25, -1.3], cava: [-0.38, -1.05, -0.4], sube: [0.5, -1.65, -1.75], vacia: [0.42, -1.0, 0.25]
  };
  const pose = [0, 0, 0];
  function mezclarPose(a, b, t) { for (let i = 0; i < 3; i++) pose[i] = lerp(a[i], b[i], t); }
  const pM = new THREE.Vector3();

  /* fase (0..8) y el marco de la obra (obra.js): llega con la excavación (fase 0,9-1,05), siete ciclos hasta
     fase 1,85 y se va (1,92-2,12) por el lado del montón */
  function disponer(fase, m, monton) {
    const llega = suave(0.88, 1.06, fase), sevA = suave(1.9, 2.12, fase);
    maquina.visible = fase > 0.88 && fase < 2.12;
    if (!maquina.visible) return;
    const fuera = 7.5 * (1 - llega) + 7.5 * sevA;
    pM.set(m.x1 + 2.3 + fuera, 0, m.cz + 0.25);
    maquina.position.copy(pM);
    maquina.rotation.y = Math.PI;   // mira a −x, hacia el vaso
    // hacia el montón, en coordenadas de la máquina (girada 180°): yaw = atan2(−lz, lx)
    const lx = -(monton.x - pM.x), lz = -(monton.z - pM.z), yawM = Math.atan2(-lz, lx);
    const trabajo = fase >= 1.05 && fase <= 1.9;
    let yaw = 0, conCarga = 0;
    if (!trabajo) { for (let i = 0; i < 3; i++) pose[i] = POSE.reposo[i]; }
    else {
      const k = clamp((fase - 1.05) / 0.8, 0, 1) * 7, c = k - Math.floor(k);
      if (c < 0.3) { mezclarPose(POSE.sube, POSE.cava, suave(0, 0.12, c)); conCarga = suave(0.18, 0.3, c); }
      else if (c < 0.45) { mezclarPose(POSE.cava, POSE.sube, suave(0.3, 0.45, c)); conCarga = 1; }
      else if (c < 0.65) { mezclarPose(POSE.sube, POSE.sube, 0); yaw = yawM * suave(0.45, 0.65, c); conCarga = 1; }
      else if (c < 0.8) { mezclarPose(POSE.sube, POSE.vacia, suave(0.65, 0.78, c)); yaw = yawM; conCarga = 1 - suave(0.7, 0.8, c); }
      else { mezclarPose(POSE.vacia, POSE.sube, suave(0.8, 1, c)); yaw = yawM * (1 - suave(0.8, 1, c)); }
      // al principio y al final del trabajo, desde y hacia la postura de reposo
      const borde = suave(1.05, 1.12, fase) * (1 - suave(1.84, 1.9, fase));
      for (let i = 0; i < 3; i++) pose[i] = lerp(POSE.reposo[i], pose[i], borde);
      yaw *= borde; conCarga *= borde;
    }
    casa.rotation.y = yaw;
    j1.rotation.z = pose[0]; j2.rotation.z = pose[1]; j3.rotation.z = pose[2];
    carga.visible = conCarga > 0.05; carga.scale.setScalar(Math.max(conCarga, 0.001));
  }
  S.maquina = { grupo: maquina, disponer };
  return S.maquina;
}
