/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · follaje.js
   Follaje de hojas de geometría para arbustos, buganvilla, olivo, ciprés y lavanda (antes, esferas abolladas
   que de cerca se veían facetadas).
   - Cada hoja es una cometa plegada (4 vértices o 6 en los olivos próximos) de su tamaño real o algo mayor; la forma la da
     la geometría, sin texturas recortadas por alfa (de lejos no centellean ni se deshacen en los mipmaps).
   - Las hojas se insertan en brotes o en la cáscara de un volumen con bultos de ruido, y su normal
     es la del volumen, no la de la hoja: la mata se ilumina como una masa blanda (el truco habitual del
     follaje en tiempo real) y las caras de detrás no se oscurecen (sin el giro de normal de DoubleSide).
   - Las matas densas llevan un núcleo más oscuro. Los olivos dejan pasar el cielo entre ramas.
     El envés de la hoja puede ser de otro color (el plateado del olivo).
   - Viento opcional por vértice (aViento: altura relativa y fase): la lavanda mece sus espigas.
   Todo va en una sola geometría con colores por vértice: una llamada de dibujo por especie.
   Código propio.
   ========================================================================== */
import * as THREE from 'three';
import { aleatorio, ruido2 } from './base.js';

// Las ráfagas cruzan el jardín en coordenadas de mundo. Dos ondas de distinta
// longitud evitan que todas las plantas se inclinen o vuelvan a la vez.
export const GLSL_BRISA = /* glsl */ `
  uniform float uTime, uViento;
  // El mismo poniente de las crestas marinas (vientoMar en materiales.js).
  const vec2 rumboBrisa = vec2(0.946, -0.324);
  const vec2 cruzBrisa = vec2(-rumboBrisa.y, rumboBrisa.x);
  float brisa(vec2 p) {
    float frente = dot(p, rumboBrisa);
    float amplia = sin(uTime * 0.73 - frente * 0.33);
    float corta = sin(uTime * 1.37 - frente * 0.61 + dot(p, cruzBrisa) * 0.35);
    return uViento * (0.53 + 0.32 * amplia + 0.15 * corta);
  }
`;

/* El sol traspasa las partes finas de la planta. El envés recoge algo de su luz incluso de espaldas,
   con un lóbulo más luminoso al mirar a contraluz. Se usa el color lineal del sol de la propia escena
   (también durante la obra) y el pigmento de cada hoja o bráctea. */
export function luzDeHoja(sh, S, peso) {
  sh.uniforms.uSol = S.U.uSol;
  sh.uniforms.uSolCol = S.U.uSolCol;
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uSol, uSolCol;')
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      {
        vec3 solV = mat3(viewMatrix) * uSol;
        float contra = max(0.0, dot(-geometryViewDir, solV));
        float dorso = max(0.0, -dot(normal, solV));
        float paso = (0.087 + 0.28 * dorso + 0.34 * contra * contra * contra) * smoothstep(0.0, 0.14, uSol.y);
        vec3 pigmento = material.diffuseColor;
        vec3 filtrada = mix(vec3(0.7, 0.72, 0.56), sqrt(max(pigmento, vec3(0.0))), 0.43);
        // Las brácteas delgadas dejan pasar más luz que las hojas coriáceas.
        filtrada *= 1.0 + 0.66 * smoothstep(0.16, 0.65, pigmento.r - pigmento.g);
        reflectedLight.indirectDiffuse += BRDF_Lambert(pigmento) * filtrada * uSolCol * (paso * ${peso});
      }`);
}

/* Material compartido: colores por vértice, normal del volumen en las dos caras y envés opcional */
export function crearMatFollaje(S, { enves = null, rugosidad = 0.8, viento = false, clave = 'follaje' } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rugosidad, side: THREE.DoubleSide });
  const uEnves = { value: enves ? new THREE.Color(enves) : new THREE.Color(1, 1, 1) };
  m.onBeforeCompile = function (sh) {
    sh.uniforms.uEnves = uEnves;
    if (viento) { sh.uniforms.uTime = S.U.uTime; sh.uniforms.uViento = S.uViento || (S.uViento = { value: 1 }); }
    if (viento) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aViento;\n' + GLSL_BRISA)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          if (aViento.x > 0.0) {
            #ifdef USE_INSTANCING
              mat4 mundo = modelMatrix * instanceMatrix;
            #else
              mat4 mundo = modelMatrix;
            #endif
            vec2 p = (mundo * vec4(position, 1.0)).xz;
            float r = brisa(p) * aViento.x * aViento.x;
            float vaiven = sin(uTime * 2.53 + aViento.y - dot(p, rumboBrisa));
            vec2 aire = rumboBrisa * (0.055 + 0.014 * vaiven) + cruzBrisa * vaiven * 0.012;
            // La rotación de cada ejemplar no debe cambiar la procedencia del viento.
            vec3 local = vec3(aire.x, 0.013 * vaiven, aire.y) * mat3(mundo);
            transformed += local * (r / max(length(mundo[0].xyz), 0.001));
          }`);
    }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uEnves;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <color_fragment>', `#include <color_fragment>
        // El brillo del envés varía gradualmente al girar la cámara o la ramilla.
        float haz = dot(normalize(vNormal), normalize(vViewPosition));
        diffuseColor.rgb *= mix(uEnves, vec3(1.0), smoothstep(-0.56, 0.3, haz));`);
    luzDeHoja(sh, S, '1.0');
  };
  m.customProgramCacheKey = function () { return 'aqf-' + clave + (viento ? '-v' : ''); };
  return m;
}

/* Constructor de geometría: hojas() añade hojas sobre un volumen; nucleo() un volumen liso; geometria() cierra */
export function crearFollaje(semilla, lanceolada = false) {
  const rnd = aleatorio(semilla);
  const pos = [], nor = [], col = [], vie = [], idx = [];
  const v = () => new THREE.Vector3();
  const D = v(), W = v(), Q = v(), N = v(), P = v(), R = v(), tmp = v(), nS = v(), ARRIBA = new THREE.Vector3(0, 1, 0);
  const punta = new THREE.Color(), Nhoja = v(), rama = v(), corteza = new THREE.Color('#554830');
  function vert(p, n, c, t, f) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); vie.push(t, f); return pos.length / 3 - 1; }
  /* Una hoja: base p, dirección d, normal de la hoja w (⊥ d), largo, ancho, caída de la punta (m) y
     normal de sombreado n; color c (la punta puede ser otro, cp). t: altura relativa para el viento. */
  function hoja(p, d, w, largo, ancho, caida, n, c, cp, t, f, pie = t) {
    Q.crossVectors(d, w).normalize();
    // El pie del tallo queda fijo y la flor comparte el peso de su extremo.
    const b0 = vert(p, n, c, pie, f), mitad = pie + 0.4 * (t - pie);
    // Dos planos con normales ligeramente diferentes a los lados del nervio.
    // El pliegue se conserva incluso en las matas de dos triángulos por hoja.
    const izq = Nhoja.copy(n).addScaledVector(Q, 0.23).normalize();
    tmp.copy(p).addScaledVector(d, largo * 0.4).addScaledVector(Q, ancho * 0.5).addScaledVector(ARRIBA, -caida * 0.2);
    const b1 = vert(tmp, izq, c, mitad, f);
    tmp.copy(p).addScaledVector(d, largo * 0.4).addScaledVector(Q, -ancho * 0.5).addScaledVector(ARRIBA, -caida * 0.2).addScaledVector(w, ancho * 0.25);
    const b2 = vert(tmp, Nhoja.copy(n).addScaledVector(Q, -0.23).normalize(), c, mitad, f);
    tmp.copy(p).addScaledVector(d, largo).addScaledVector(ARRIBA, -caida);
    const b3 = vert(tmp, n, cp || c, t, f);
    idx.push(b0, b1, b3, b0, b3, b2);
  }
  const eje = v(), lateral = v(), dorso = v(), base = v(), verde = new THREE.Color();
  // El olivo de primer plano necesita un limbo más alargado y redondeado.
  // Dos pares de vértices permiten curvarlo y girar la punta al trasluz.
  const medio = v(), haz = v(), centroHoja = new THREE.Color();
  function hojaOlivo(largo, ancho, caida, t, fase, pie) {
    Q.crossVectors(D, W).normalize();
    const b = vert(base, nS, verde, pie, fase);
    for (let j = 0; j < 2; j++) {
      const u = j ? 0.69 : 0.265, radio = ancho * (j ? 0.36 : 0.43);
      medio.copy(base).addScaledVector(D, u * largo).addScaledVector(ARRIBA, -caida * u * u);
      medio.addScaledVector(W, 0.16 * ancho);
      centroHoja.copy(verde).lerp(punta, u);
      for (let signo = 1; signo >= -1; signo -= 2) {
        tmp.copy(medio).addScaledVector(Q, signo * radio).addScaledVector(W, signo * (u - 0.46) * radio);
        haz.copy(nS).addScaledVector(Q, signo * 0.26).addScaledVector(D, 0.26 * u).normalize();
        vert(tmp, haz, centroHoja, pie + (t - pie) * u, fase);
      }
    }
    tmp.copy(base).addScaledVector(D, largo).addScaledVector(ARRIBA, -caida);
    vert(tmp, nS, punta, t, fase);
    idx.push(b,b+1,b+2, b+1,b+3,b+2, b+2,b+3,b+4, b+3,b+5,b+4);
  }
  // Tallo ahusado y hojas alternas. Cada inserción comparte la fase del tallo y
  // su flexión en ese punto. Los extremos de las ramas gruesas quedan fijos.
  function brote(p, extremo, n, cantidad, largo, ancho, caida, color, apertura, viento = 0) {
    eje.subVectors(extremo, p);
    const longitud = eje.length(), fase = rnd() * 6.283;
    eje.normalize();
    lateral.set(eje.z, 0, -eje.x);
    if (lateral.lengthSq() < 1e-6) lateral.set(1, 0, 0);
    lateral.normalize();
    dorso.crossVectors(lateral, eje);
    if (dorso.y < 0) dorso.negate();
    W.copy(dorso).addScaledVector(lateral, rnd() - 0.5).normalize();
    hoja(p, eje, W, longitud, Math.min(0.018, ancho * 0.28), 0, n, corteza, color, viento, fase, 0);
    for (let i = 0; i < cantidad; i++) {
      const t = 0.26 + 0.74 * (i + 0.56 + 0.42 * rnd()) / cantidad;
      const a = fase + 2.4 * i + rnd() * 0.48, abre = apertura * (1.33 - t * 0.51 + rnd() * 0.36);
      base.copy(p).lerp(extremo, t);
      D.copy(eje).addScaledVector(lateral, Math.cos(a) * abre).addScaledVector(dorso, Math.sin(a) * abre);
      D.y += 0.19;
      D.normalize();
      W.copy(dorso).addScaledVector(lateral, 1.12 * Math.sin(a));
      W.addScaledVector(D, -D.dot(W)).normalize();
      nS.copy(n).addScaledVector(W, 0.46).addScaledVector(D, 0.27).normalize();
      verde.copy(color).multiplyScalar((0.42 + 0.65 * t) * (0.77 + rnd() * 0.43));
      punta.copy(verde).multiplyScalar(1.34);
      const s = 0.8 + rnd() * 0.44;
      if (lanceolada) hojaOlivo(largo * s, ancho * s, caida * s, viento * (t + 0.14), fase, viento * t);
      else hoja(base, D, W, largo * s, ancho * s, caida * s, nS, verde, punta, viento * (t + 0.14), fase, viento * t);
    }
  }
  return {
    rnd,
    hoja,
    brote,
    /* Hojas sobre la cáscara de un elipsoide (centro c, radios r) con bultos (ruido de dirección).
       color(rnd, dir) → Color; arriba: sesgo hacia la mitad superior (0 = esfera entera) */
    hojas({ centro, radios, n, largo, ancho, caida = 0, color, colorPunta = null, arriba = 0.3, hondo = 0.25, bultos = 0.25, haciaFuera = 0.6, viento = 0, fase = 0, ramillas = false }) {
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
        // La cara de cada hoja conserva su inclinación dentro de la mata. Oscurecer el arranque
        // y el interior da volumen incluso donde las hojas ya son menores que un píxel de sombra.
        nS.copy(N).multiplyScalar(0.54).addScaledVector(W, 0.46).addScaledVector(ARRIBA, 0.18).normalize();
        const c = color(rnd, R, f);
        const expuesta = THREE.MathUtils.clamp((f - 0.42) * 1.5 + 0.08 * y, 0, 1);
        c.multiplyScalar(0.58 + 0.48 * expuesta);
        const cp = colorPunta ? colorPunta(rnd, R, c) : punta.copy(c).multiplyScalar(1.18 + 0.26 * expuesta);
        const s = 0.72 + rnd() * 0.58;
        const peso = viento ? viento * THREE.MathUtils.clamp((P.y - centro.y + radios.y) / (2 * radios.y), 0, 1) : 0;
        const desfase = fase + rnd() * 6.28;
        hoja(P, D, W, largo * s, ancho * s, caida * s, nS, c, cp, peso, desfase);
        // En copas abiertas se ven a contraluz los brotes que sobresalen de la silueta.
        if (ramillas && f > 1.08) {
          rama.copy(P).sub(centro);
          const longitud = rama.length();
          hoja(centro, rama.normalize(), ARRIBA, longitud, 0.008, 0, nS, corteza, null, peso, desfase, 0);
        }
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
