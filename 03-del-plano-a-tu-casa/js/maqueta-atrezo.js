/* Aquareforma — Propuesta 3 · atrezo de la casa terminada (módulo ES que importa js/maqueta.js)

   Dos tumbonas de listones de madera con el respaldo levantado y una mesita auxiliar, sobre el solado
   al este de la piscina. Cada pieza es una caja con las aristas redondeadas (RoundedBoxGeometry de los
   addons de three, MIT) y todas van en una sola malla con el material de madera de la maqueta (mapeo en
   mundo con la textura CC0 madera-tecnica). En planta siguen dibujándose como rectángulos: esas líneas
   las pone maqueta.js con sus cajas. Sin sombrilla: la sombra la da el porche (y la P5 ya lleva una).
   Escalera de piscina de acero inoxidable (crearEscalera), con TubeGeometry de three (MIT) sobre un
   recorrido propio de tramos rectos y arcos.
   Código propio. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TUMBONA = { ancho: 0.66, largo: 1.96, alto: 0.34 };   // huella en planta y altura del lecho
export const MESITA = { lado: 0.42, alto: 0.44 };

const RESPALDO = 0.74, GIRO = THREE.MathUtils.degToRad(38), BISAGRA = 0.7;   // respaldo: largo, inclinación y dónde gira

/* Pieza: caja de sx × sy × sz centrada en (x, y, z), con radio r en las aristas */
function pieza(sx, sy, sz, x, y, z, r = 0.006) {
  return new RoundedBoxGeometry(sx, sy, sz, 1, Math.min(r, sx / 2 - 1e-4, sy / 2 - 1e-4, sz / 2 - 1e-4)).translate(x, y, z);
}

/* Una tumbona con la cabecera en z = 0 y los pies en z = largo (x: a lo ancho) */
function tumbona() {
  const { ancho, largo, alto } = TUMBONA, P = [];
  const xl = ancho / 2 - 0.0225;                            // eje de los largueros
  const yL = alto - 0.0425;                                 // eje de los largueros (canto de 8,5 cm)
  for (const s of [-1, 1]) {
    P.push(pieza(0.045, 0.085, largo, s * xl, yL, largo / 2, 0.012));                 // largueros
    for (const z of [0.09, largo - 0.09]) P.push(pieza(0.055, alto - 0.03, 0.055, s * xl, (alto - 0.03) / 2, z, 0.01));   // patas
  }
  for (const z of [0.78, 1.3, 1.82]) P.push(pieza(ancho - 0.07, 0.04, 0.045, 0, alto - 0.04, z, 0.008));   // travesaños
  // Lecho: 8 listones de 6 cm a lo largo, con 1,1 cm de junta, enrasados con los largueros
  const N = 8, w = 0.06, g = 0.011, x0 = -((N * w + (N - 1) * g) / 2) + w / 2;
  const lecho = largo - BISAGRA - 0.01;
  for (let i = 0; i < N; i++) P.push(pieza(w, 0.02, lecho, x0 + i * (w + g), alto - 0.01, BISAGRA + 0.01 + lecho / 2));
  // Respaldo: bastidor y listones en su propio marco (bisagra en el origen, hacia −z), girado y llevado a su sitio
  const R = [];
  for (const s of [-1, 1]) R.push(pieza(0.04, 0.05, RESPALDO - 0.02, s * (xl - 0.045), -0.045, -RESPALDO / 2, 0.008));
  R.push(pieza(ancho - 0.16, 0.035, 0.04, 0, -0.04, -RESPALDO + 0.06, 0.008));        // travesaño de cabecera
  for (let i = 0; i < N; i++) R.push(pieza(w, 0.02, RESPALDO, x0 + i * (w + g), -0.01, -RESPALDO / 2));
  const resp = mergeGeometries(R, false);
  R.forEach((q) => q.dispose());
  resp.rotateX(GIRO).translate(0, alto, BISAGRA);
  P.push(resp);
  // Puntales que sujetan el respaldo (asoman de lado)
  const zp = BISAGRA - 0.36, yp = alto + 0.36 * Math.tan(GIRO) - 0.05;
  for (const s of [-1, 1]) P.push(pieza(0.035, yp - alto + 0.04, 0.035, s * (xl - 0.045), (alto - 0.04 + yp) / 2, zp, 0.008));
  const t = mergeGeometries(P, false);
  P.forEach((q) => q.dispose());
  return t;
}

/* Mesita de 42 × 42 cm: tablero de listones y cuatro patas */
function mesita() {
  const { lado, alto } = MESITA, P = [];
  for (let i = 0; i < 6; i++) P.push(pieza(lado / 6 - 0.008, 0.022, lado, -lado / 2 + (i + 0.5) * lado / 6, alto - 0.011, 0));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) P.push(pieza(0.034, alto - 0.022, 0.034, sx * (lado / 2 - 0.035), (alto - 0.022) / 2, sz * (lado / 2 - 0.035), 0.008));
    P.push(pieza(lado - 0.1, 0.03, 0.03, 0, alto - 0.05, sx * (lado / 2 - 0.035)));   // cercos bajo el tablero
  }
  const t = mergeGeometries(P, false);
  P.forEach((q) => q.dispose());
  return t;
}

/* ───────── Escalera de piscina de acero inoxidable ─────────
   Dos pasamanos de tubo de 43 mm que salen del solado, pasan por encima de la coronación en un arco y bajan
   al agua hasta tocar la pared con el pie, tres peldaños entre las patas y un embellecedor en cada anclaje:
   las medidas de una escalera corriente de tres peldaños. Marco local: la cara de dentro de la pared es z = 0,
   el vaso queda hacia +z y el solado hacia −z; x a lo ancho. maqueta-agua.js traza las patas y los peldaños
   bajo la lámina con estas mismas medidas. */
export const ESCALERA = { ancho: 0.5, tubo: 0.0215, ancla: 0.62, dentro: 0.14, codo: 0.55, pie: -0.95, peldanos: [-0.3, -0.58, -0.86], huella: 0.075 };

// Recorrido de un pasamanos en (u, y), u hacia fuera del vaso: tramos rectos y arcos, por longitud de arco
class Pasamanos extends THREE.Curve {
  constructor(x) {
    super();
    const { ancla, dentro, codo, pie } = ESCALERA, R = (ancla + dentro) / 2, r = 0.1;
    this.x = x;
    this.tramos = [
      { a: [ancla, -0.03], b: [ancla, codo] },                                   // sube desde el anclaje
      { c: [ancla - R, codo], R, a0: 0, a1: Math.PI },                             // arco sobre la coronación
      { a: [-dentro, codo], b: [-dentro, pie] },                                   // baja por el agua
      { c: [-dentro + r, pie], R: r, a0: Math.PI, a1: Math.PI * 1.5 },            // codo hacia la pared
      { a: [-dentro + r, pie - r], b: [-0.012, pie - r] }                          // pie contra la pared
    ];
    for (const s of this.tramos) s.L = s.c ? s.R * Math.abs(s.a1 - s.a0) : Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    this.L = this.tramos.reduce((t, s) => t + s.L, 0);
  }
  getPoint(t, destino = new THREE.Vector3()) {
    let d = Math.min(Math.max(t, 0), 1) * this.L;
    for (const s of this.tramos) {
      if (d > s.L && s !== this.tramos[this.tramos.length - 1]) { d -= s.L; continue; }
      const k = Math.min(d / s.L, 1);
      let u, y;
      if (s.c) { const a = s.a0 + (s.a1 - s.a0) * k; u = s.c[0] + s.R * Math.cos(a); y = s.c[1] + s.R * Math.sin(a); }
      else { u = s.a[0] + (s.b[0] - s.a[0]) * k; y = s.a[1] + (s.b[1] - s.a[1]) * k; }
      return destino.set(this.x, y, -u);
    }
    return destino;
  }
}

/** Escalera inoxidable en la pared z = zPared del vaso (el vaso hacia +z), centrada en x. detalle: lados del tubo. */
export function crearEscalera({ x, zPared, detalle = 12 }) {
  const { ancho, tubo, ancla, dentro, peldanos, huella } = ESCALERA, P = [];
  for (const s of [-1, 1]) {
    const c = new Pasamanos(s * ancho / 2);
    P.push(new THREE.TubeGeometry(c, Math.round(c.L * 34), tubo, detalle, false));
    // embellecedor del anclaje, sobre el solado (cara de arriba a 2 cm)
    P.push(new THREE.CylinderGeometry(0.034, 0.038, 0.012, 2 * detalle, 1).translate(s * ancho / 2, 0.026, -ancla));
  }
  // peldaños: chapa de huella antideslizante entre las patas, hacia el centro del vaso
  for (const y of peldanos) P.push(pieza(ancho - 0.012, 0.018, huella, 0, y, dentro + huella / 2 - 0.012, 0.004));
  const geo = mergeGeometries(P.map((g) => (g.index ? g.toNonIndexed() : g)), false);
  P.forEach((q) => q.dispose());
  geo.translate(x, 0, zPared);
  geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#e2e6e8', metalness: 1, roughness: 0.17 }));
  m.castShadow = true; m.receiveShadow = true;
  m.name = 'escalera';
  return m;
}

/** Malla del atrezo: tumbonas en los centros dados ([x, z] de la huella) y la mesita. */
export function crearAtrezo({ material, tumbonas, mesita: posMesita }) {
  const base = tumbona(), partes = [];
  for (const [x, z] of tumbonas) partes.push(base.clone().translate(x, 0.02, z - TUMBONA.largo / 2));
  if (posMesita) partes.push(mesita().translate(posMesita[0], 0.02, posMesita[1]));
  const geo = mergeGeometries(partes, false);
  base.dispose(); partes.forEach((q) => q.dispose());
  geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, material);
  m.castShadow = true; m.receiveShadow = true;
  m.name = 'atrezo';
  return m;
}
