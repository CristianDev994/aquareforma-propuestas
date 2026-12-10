/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · accesorios.js
   Las piezas de la depuración que se ven en un vaso de verdad (ronda 4: «sin skimmers ni boquillas, el vaso
   parece una bañera»): dos bocas de skimmer en la pared del lado del mar, justo bajo la coronación (el desbordante
   no lleva: rebosa por el borde), tres boquillas de impulsión en las otras paredes y la rejilla del sumidero en
   el fondo, en lo más hondo. Las coloca la fase 5 de la obra, que es la que las nombra («con sus skimmers,
   boquillas y sumidero»), y siguen al configurador (medidas, forma y playa). Geometría sencilla, código propio.
   ========================================================================== */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { profundidad } from './base.js';

export function crearAccesorios(scene) {
  const plastico = new THREE.MeshStandardMaterial({ color: '#E9EAE6', roughness: 0.38 });
  const hueco = new THREE.MeshStandardMaterial({ color: '#15191C', roughness: 0.6 });
  const rejilla = new THREE.MeshStandardMaterial({ color: '#C9CDCB', roughness: 0.45, metalness: 0.1 });
  const malla = (geo, mat, padre, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = true; padre.add(m); return m; };

  // boca de skimmer: marco de 26 × 17 cm y la boca oscura, mirando hacia dentro del vaso (+z local hacia el agua)
  const geoMarco = new RoundedBoxGeometry(0.26, 0.17, 0.02, 2, 0.008), geoBoca = new THREE.BoxGeometry(0.2, 0.1, 0.022);
  const skimmers = [0, 1].map(() => { const g = new THREE.Group(); malla(geoMarco, plastico, g); malla(geoBoca, hueco, g, 0, -0.01, 0.002); scene.add(g); return g; });
  // boquilla de impulsión: aro blanco y el ojo orientable
  const geoAro = new THREE.CylinderGeometry(0.045, 0.05, 0.02, 20).rotateX(Math.PI / 2), geoOjo = new THREE.SphereGeometry(0.024, 12, 8);
  const boquillas = [0, 1, 2].map(() => { const g = new THREE.Group(); malla(geoAro, plastico, g); malla(geoOjo, hueco, g, 0, 0, 0.012); scene.add(g); return g; });
  // sumidero: rejilla cuadrada de 30 cm con sus ranuras
  const sumidero = new THREE.Group();
  malla(new RoundedBoxGeometry(0.3, 0.012, 0.3, 1, 0.004), rejilla, sumidero);
  for (let i = 0; i < 6; i++) malla(new THREE.BoxGeometry(0.22, 0.013, 0.012), hueco, sumidero, 0, 0.0005, -0.1 + i * 0.04);
  scene.add(sumidero);
  const todas = [...skimmers, ...boquillas, sumidero];
  todas.forEach((g) => { g.visible = false; });

  /* fase (0..8; 8 terminada), marco del vaso, playa (0..1) y desbordante (0..1) */
  function disponer(fase, M, playa, inf) {
    const ver = fase >= 5.2;
    const lado = (g, x, y, z, ry) => { g.position.set(x, y, z); g.rotation.set(0, ry, 0); };
    // skimmers en la pared del mar (z1), a un tercio y dos tercios del largo, con la boca a media altura del agua
    skimmers.forEach((g, i) => {
      g.visible = ver && inf < 0.5;
      lado(g, M.x0 + M.L * (i ? 0.68 : 0.32), M.nivel - 0.02, M.z1 - 0.011, Math.PI);
    });
    // impulsiones a 35 cm bajo la lámina: dos en la pared de la casa (z0) y una en la cabecera de la zona de pie
    // (si es playa, esa va en la pared de la casa, más cerca de la zona honda)
    const yB = M.nivel - 0.35;
    lado(boquillas[0], M.x0 + M.L * 0.3, yB, M.z0 + 0.011, 0);
    lado(boquillas[1], M.x0 + M.L * 0.7, yB, M.z0 + 0.011, 0);
    if (playa > 0.3) lado(boquillas[2], M.x0 + M.L * 0.88, yB, M.z0 + 0.011, 0);
    else lado(boquillas[2], M.x0 + 0.011, yB, M.cz + M.W * 0.18, Math.PI / 2);
    boquillas.forEach((g) => { g.visible = ver; });
    // sumidero en lo más hondo (el fondo baja hasta el 74 % del largo: profundidad() en base.js)
    const xs = M.x0 + M.L * 0.84, d = profundidad(xs, M.L, M.D, playa);
    sumidero.visible = ver;
    sumidero.position.set(xs, -d + 0.006, M.cz);
  }
  return { disponer, grupos: todas };
}
