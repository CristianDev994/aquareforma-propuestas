/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · acopio.js
   Acopio de la obra (ronda 4: «apenas hay atrezo de obra: solo pala, pico y escalera»): una carretilla, sacos de
   cemento, un palé con las cajas del gresite y conos alrededor del solar. Geometría sencilla hecha aquí (sin
   modelos ni texturas, sin marcas ni rótulos), en el lado de la casa, que es hacia donde mira la cámara de la
   obra. Aparecen con el replanteo o al empezar a excavar y se retiran antes de la coronación. Código propio.
   ========================================================================== */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { suave } from './base.js';

export function crearAcopio(scene) {
  const std = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const papel = std('#C8B596', 0.92), madera = std('#9C7E58', 0.88), carton = std('#B39468', 0.9);
  const chapa = std('#5E7A63', 0.55, 0.35), goma = std('#202224', 0.9), naranja = std('#E2621C', 0.6), blanco = std('#EDEDE8', 0.5);
  const pieza = (geo, mat, x, y, z, padre, ry = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry;
    m.castShadow = true; m.receiveShadow = true; padre.add(m); return m;
  };

  // sacos de 25 kg (60 × 40 × 12 cm), dos capas cruzadas y uno suelto, algo hundidos por el medio
  const sacos = new THREE.Group();
  // ronda 5: con más vértices y la forma de un saco de papel de verdad: los extremos plegados y aplastados (más
  // finos), los costados abombados, el medio hundido y arrugas sueltas (antes, una caja redondeada lisa)
  const geoSaco = new RoundedBoxGeometry(0.6, 0.13, 0.4, 5, 0.05);
  { const p = geoSaco.attributes.position;
    const onda = (a, b) => Math.sin(a * 1.7 + b * 2.3) * Math.sin(a * 3.1 - b * 1.3 + 1.1);
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const ex = Math.min(Math.max((Math.abs(x) - 0.19) / 0.11, 0), 1), fx = 1 - (x * x) / 0.09, fz = 1 - (z * z) / 0.04;
      y *= 1 - 0.45 * ex * ex;                                       // extremos plegados, más finos
      z *= 1 + 0.07 * Math.max(fx, 0) * (1 - (y * y) / 0.0042);       // costados abombados
      if (y > 0) y -= 0.03 * Math.max(fx, 0) * Math.max(fz, 0);       // hundido por el medio
      y += 0.0045 * onda(x * 21, z * 17) * (0.4 + ex) + 0.003 * onda(z * 33 + 2, x * 9);   // arrugas
      p.setXYZ(i, x, y, z);
    }
    geoSaco.computeVertexNormals(); }
  [[-0.21, 0, 0], [0.21, 0, 0.03]].forEach((c) => pieza(geoSaco, papel, c[0], 0.065, c[2], sacos, Math.PI / 2 + c[1]));
  [[0, -0.2, 0.04], [0.02, 0.21, -0.03]].forEach((c) => pieza(geoSaco, papel, c[0], 0.19, c[1], sacos, c[2]));
  pieza(geoSaco, papel, 0.75, 0.065, 0.12, sacos, 0.5);

  // palé europeo (1,2 × 0,8 m) con seis cajas de placas de gresite
  const pale = new THREE.Group();
  const tabla = new THREE.BoxGeometry(1.2, 0.022, 0.1), taco = new THREE.BoxGeometry(0.1, 0.078, 0.1), larguero = new THREE.BoxGeometry(1.2, 0.022, 0.1);
  for (let i = 0; i < 5; i++) pieza(tabla, madera, 0, 0.133, -0.35 + i * 0.175, pale);
  [-0.35, 0, 0.35].forEach((z) => { pieza(larguero, madera, 0, 0.011, z, pale); [-0.55, 0, 0.55].forEach((x) => pieza(taco, madera, x, 0.061, z, pale)); });
  const caja = new RoundedBoxGeometry(0.37, 0.15, 0.37, 1, 0.01);
  for (let k = 0; k < 6; k++) pieza(caja, carton, -0.39 + (k % 3) * 0.39, 0.219, k < 3 ? -0.19 : 0.19, pale, ((k * 0.37) % 0.1) - 0.05);
  for (let k = 0; k < 3; k++) pieza(caja, carton, -0.37 + k * 0.38, 0.371, 0.02 * k, pale, 0.04 * (k - 1));

  // carretilla: cubeta de chapa (tronco de pirámide abierto), varas, rueda y patas
  const carretilla = new THREE.Group();
  const cubeta = new THREE.CylinderGeometry(0.42, 0.27, 0.26, 4, 1, true).rotateY(Math.PI / 4).scale(1.25, 1, 0.85);
  const c1 = pieza(cubeta, chapa, 0, 0.44, 0, carretilla); c1.material = chapa.clone(); c1.material.side = THREE.DoubleSide;
  pieza(new THREE.BoxGeometry(0.47, 0.012, 0.32), chapa, 0, 0.316, 0, carretilla);
  [-0.22, 0.22].forEach((z) => {
    const vara = pieza(new THREE.CylinderGeometry(0.018, 0.018, 1.45, 8).rotateZ(Math.PI / 2 - 0.12), chapa, -0.15, 0.36, z, carretilla);
    vara.castShadow = true;
    pieza(new THREE.CylinderGeometry(0.016, 0.016, 0.3, 6), chapa, -0.42, 0.17, z * 0.9, carretilla);
  });
  pieza(new THREE.TorusGeometry(0.15, 0.055, 10, 24), goma, 0.62, 0.2, 0, carretilla);
  pieza(new THREE.CylinderGeometry(0.06, 0.06, 0.09, 12).rotateX(Math.PI / 2), chapa, 0.62, 0.2, 0, carretilla);

  // conos de balizamiento (50 cm) con su banda reflectante
  const geoCono = new THREE.ConeGeometry(0.15, 0.5, 18, 1, true), geoBanda = new THREE.CylinderGeometry(0.059, 0.086, 0.09, 18, 1, true);
  const geoBase = new RoundedBoxGeometry(0.36, 0.035, 0.36, 1, 0.01);
  const conos = [0, 1, 2].map(() => {
    const g = new THREE.Group();
    pieza(geoBase, naranja, 0, 0.0175, 0, g);
    pieza(geoCono, naranja, 0, 0.285, 0, g);
    pieza(geoBanda, blanco, 0, 0.3, 0, g);
    scene.add(g); g.visible = false; return g;
  });

  [sacos, pale, carretilla].forEach((g) => { g.visible = false; scene.add(g); });

  /* fase (0..8) y marco del vaso (M.x0, M.x1, M.z0, M.z1, M.L) */
  function disponer(fase, M, hayObra) {
    const kC = hayObra ? suave(0.15, 0.4, fase) * (1 - suave(5.05, 5.3, fase)) : 0;     // conos: del replanteo a la coronación
    const kT = hayObra ? suave(1.05, 1.3, fase) * (1 - suave(5.05, 5.3, fase)) : 0;     // carretilla: con la excavación
    const kS = hayObra ? suave(2.6, 2.9, fase) * (1 - suave(5.05, 5.3, fase)) : 0;      // sacos: para la gunita y el mortero
    const kP = hayObra ? suave(3.9, 4.2, fase) * (1 - suave(5.05, 5.3, fase)) : 0;      // palé de gresite: con la impermeabilización
    const sube = (k) => -(1 - k) * 0.6;
    const pos = [[M.x0 - 0.75, M.z0 - 0.75], [M.x1 + 0.75, M.z0 - 0.75], [M.x0 - 0.75, M.z1 + 0.65]];
    conos.forEach((g, i) => { g.visible = kC > 0.001; g.position.set(pos[i][0], sube(kC), pos[i][1]); g.rotation.y = i * 0.7; });
    // (ronda 6: con la rueda hacia el hoyo; hacia la cámara, en las fases 2,5-2,8 de escritorio la rueda negra salía
    // cortada en el borde de abajo, una mancha oscura; ahora lo que corta el borde son las varas)
    carretilla.visible = kT > 0.001; carretilla.position.set(M.x0 + M.L * 0.86, sube(kT), M.z0 - 1.45); carretilla.rotation.y = 2.75 - Math.PI;
    sacos.visible = kS > 0.001; sacos.position.set(M.x0 + M.L * 0.3, sube(kS), M.z0 - 1.75); sacos.rotation.y = 0.18;
    pale.visible = kP > 0.001; pale.position.set(M.x0 + M.L * 0.08, sube(kP), M.z0 - 1.6); pale.rotation.y = -0.1;
  }
  return { disponer, grupos: [sacos, pale, carretilla, ...conos] };
}
