/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · follaje.js
   Follaje de hojas de geometría para arbustos, buganvilla, olivo, ciprés y lavanda (antes, esferas abolladas
   que de cerca se veían facetadas).
   - Cada hoja es una cometa plegada (4 vértices, 2 triángulos) de su tamaño real o algo mayor; la forma la da
     la geometría, sin texturas recortadas por alfa (de lejos no centellean ni se deshacen en los mipmaps).
   - Las hojas se reparten por la cáscara de un volumen (elipsoide o columna) con bultos de ruido, y su normal
     es la del volumen, no la de la hoja: la mata se ilumina como una masa blanda (el truco habitual del
     follaje en tiempo real) y las caras de detrás no se oscurecen (sin el giro de normal de DoubleSide).
   - Un núcleo liso más oscuro dentro tapa los huecos de las matas densas; el olivo, que es ralo, casi no lo
     lleva. El envés de la hoja puede ser de otro color (el plateado del olivo).
   - Viento opcional por vértice (aViento: altura relativa y fase): la lavanda mece sus espigas.
   Todo va en una sola geometría con colores por vértice: una llamada de dibujo por especie.
   Código propio.
   ========================================================================== */
import * as THREE from 'three';
import { aleatorio, ruido2 } from './base.js';

/* Material compartido: colores por vértice, normal del volumen en las dos caras y envés opcional */
export function crearMatFollaje(S, { enves = null, rugosidad = 0.8, viento = false, clave = 'follaje' } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rugosidad, side: THREE.DoubleSide });
  const uEnves = { value: enves ? new THREE.Color(enves) : new THREE.Color(1, 1, 1) };
  m.onBeforeCompile = function (sh) {
    sh.uniforms.uEnves = uEnves;
    if (viento) { sh.uniforms.uTime = S.U.uTime; sh.uniforms.uViento = S.uViento || (S.uViento = { value: 1 }); }
    if (viento) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aViento; uniform float uTime, uViento;')
        .replace('#include <begin_vertex>', ['#include <begin_vertex>',
          '{ float f = aViento.y;',
          '#ifdef USE_INSTANCING',
          '  f += instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3;',
          '#endif',
          '  float a = aViento.x * aViento.x * uViento;',
          '  transformed.x += a * (0.035 * sin(uTime * 1.9 + f) + 0.02);',
          '  transformed.z += a * 0.03 * sin(uTime * 1.5 + f * 1.4); }'].join('\n'));
    }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uEnves;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb *= uEnves;');
  };
  m.customProgramCacheKey = function () { return 'aqf-' + clave + (viento ? '-v' : ''); };
  return m;
}

/* Constructor de geometría: hojas() añade hojas sobre un volumen; nucleo() un volumen liso; geometria() cierra */
export function crearFollaje(semilla) {
  const rnd = aleatorio(semilla);
  const pos = [], nor = [], col = [], vie = [], idx = [];
  const v = () => new THREE.Vector3();
  const D = v(), W = v(), Q = v(), N = v(), P = v(), R = v(), tmp = v(), ARRIBA = new THREE.Vector3(0, 1, 0);
  function vert(p, n, c, t, f) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); vie.push(t, f); return pos.length / 3 - 1; }
  /* Una hoja: base p, dirección d, normal de la hoja w (⊥ d), largo, ancho, caída de la punta (m) y
     normal de sombreado n; color c (la punta puede ser otro, cp). t: altura relativa para el viento. */
  function hoja(p, d, w, largo, ancho, caida, n, c, cp, t, f) {
    Q.crossVectors(d, w).normalize();
    const b0 = vert(p, n, c, t, f);
    tmp.copy(p).addScaledVector(d, largo * 0.4).addScaledVector(Q, ancho * 0.5).addScaledVector(ARRIBA, -caida * 0.2);
    const b1 = vert(tmp, n, c, t, f);
    tmp.copy(p).addScaledVector(d, largo * 0.4).addScaledVector(Q, -ancho * 0.5).addScaledVector(ARRIBA, -caida * 0.2).addScaledVector(w, ancho * 0.25);
    const b2 = vert(tmp, n, c, t, f);
    tmp.copy(p).addScaledVector(d, largo).addScaledVector(ARRIBA, -caida);
    const b3 = vert(tmp, n, cp || c, t, f);
    idx.push(b0, b1, b3, b0, b3, b2);
  }
  return {
    rnd,
    hoja,
    /* Hojas sobre la cáscara de un elipsoide (centro c, radios r) con bultos (ruido de dirección).
       color(rnd, dir) → Color; arriba: sesgo hacia la mitad superior (0 = esfera entera) */
    hojas({ centro, radios, n, largo, ancho, caida = 0, color, colorPunta = null, arriba = 0.3, hondo = 0.25, bultos = 0.25, haciaFuera = 0.6, viento = 0, fase = 0 }) {
      for (let i = 0; i < n; i++) {
        // dirección al azar con sesgo hacia arriba
        let y = rnd() * 2 - 1; y = y + (1 - y) * arriba * rnd();
        const a = rnd() * Math.PI * 2, rh = Math.sqrt(Math.max(0, 1 - y * y));
        R.set(Math.cos(a) * rh, y, Math.sin(a) * rh);
        const b = 1 + bultos * (ruido2(R.x * 2.3 + R.y * 1.7 + semilla, R.z * 2.3 - R.y * 1.1) - 0.5) * 2;
        const f = (1 - hondo * Math.pow(rnd(), 1.5)) * b;
        P.set(centro.x + R.x * radios.x * f, centro.y + R.y * radios.y * f, centro.z + R.z * radios.z * f);
        N.set(R.x / radios.x, R.y / radios.y, R.z / radios.z).normalize();
        // la hoja apunta hacia fuera y algo hacia arriba, con desorden
        D.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(1 - haciaFuera).addScaledVector(N, haciaFuera).addScaledVector(ARRIBA, 0.2).normalize();
        W.copy(N).addScaledVector(D, -N.dot(D));
        if (W.lengthSq() < 1e-4) W.set(0, 1, 0).addScaledVector(D, -D.y);
        W.normalize();
        tmp.copy(N).multiplyScalar(0.8).addScaledVector(W, 0.2).normalize();
        const nS = tmp.clone();
        const c = color(rnd, R, f), cp = colorPunta ? colorPunta(rnd, R, c) : null;
        const s = 0.75 + rnd() * 0.5;
        hoja(P, D, W, largo * s, ancho * s, caida * s, nS, c, cp, viento ? (P.y - centro.y + radios.y) / (2 * radios.y) : 0, fase + rnd() * 6.28);
      }
    },
    /* Volumen liso (núcleo): elipsoide de color c, un poco más pequeño que la cáscara */
    nucleo({ centro, radios, c, segs = 14, degradado = 0 }) {
      const g = new THREE.SphereGeometry(1, segs, Math.round(segs * 0.7));
      const p = g.attributes.position, nn = g.attributes.normal, base = pos.length / 3, cv = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        tmp.set(p.getX(i), p.getY(i), p.getZ(i));
        const b = 1 + 0.18 * (ruido2(tmp.x * 2.3 + tmp.y * 1.7 + semilla, tmp.z * 2.3 - tmp.y * 1.1) - 0.5) * 2;
        P.set(centro.x + tmp.x * radios.x * b, centro.y + tmp.y * radios.y * b, centro.z + tmp.z * radios.z * b);
        N.set(nn.getX(i) / radios.x, nn.getY(i) / radios.y, nn.getZ(i) / radios.z).normalize();
        // con degradado: más oscuro por abajo (la propia mata se hace sombra) y a manchas, para que entre las
        // hojas se lea follaje espeso y no un volumen liso
        const k = degradado ? (1 - degradado * (0.5 - 0.5 * tmp.y)) * (0.82 + 0.36 * ruido2(tmp.x * 3.1 + semilla, tmp.z * 3.1 + tmp.y * 2.3)) : 1;
        vert(P, N, cv.copy(c).multiplyScalar(k), 0, 0);
      }
      const gi = g.index.array;
      for (let i = 0; i < gi.length; i++) idx.push(base + gi[i]);
      g.dispose();
    },
    geometria() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setAttribute('aViento', new THREE.Float32BufferAttribute(vie, 2));
      g.setIndex(idx);
      g.computeBoundingSphere();
      return g;
    }
  };
}

/* Colores: un tono base con variación de brillo y de matiz (en lineal) */
export function variar(base, rnd, brillo = 0.22, matiz = 0.06) {
  const c = new THREE.Color(base);
  const k = 1 + (rnd() - 0.5) * 2 * brillo, h = (rnd() - 0.5) * 2 * matiz;
  return c.setRGB(c.r * k * (1 + h), c.g * k, c.b * k * (1 - h));
}
