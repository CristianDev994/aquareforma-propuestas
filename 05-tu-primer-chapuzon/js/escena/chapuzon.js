/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · chapuzon.js
   El chapuzón del flotador. Al caer de plano, el toro empuja un anillo de agua que sale hacia arriba como
   una corona: una lámina fina que sube a unos 16 cm (más de un lado que del otro) en 0,16 s, se rasga pronto,
   se abre en tulipa y recoge su borde en dedos desiguales que sueltan gotas (5-13 mm); luego se desploma (0,46 s).
   A la vez, rocío fino de todo el borde, rocío rasante, el chorro central (el agua que el toro encierra sale por
   el agujero) y, cuando el flotador vuelve a hundirse tras el primer rebote (≈ 0,68 s), un segundo chapuzón
   pequeño con su corona a escala (tiempos por la semejanza de Froude: √e).
   Todo se calcula en la GPU a partir del instante del impacto (uChap.w, en el reloj de la escena: el momento en
   que el flotador toca el agua, agua.js): con el reloj congelado (?t=, ?chapuzon=) es determinista y con
   movimiento reducido queda quieto, como una foto. La cámara lenta del impacto la pone bucle.js. La espuma, los
   trenes de ondas y el pulso de las cáusticas van en optica.js (mismo uniforme uChap).
   Agua clara: con posproceso, la lámina refracta la imagen de la escena (paso propio tras la profundidad de
   campo: lo de detrás se ve desplazado por la lámina curva, con el Fresnel de Schlick, n = 1,33, el reflejo del
   cielo y el blanco del aire en el pie, el cordón y los rotos); sin posproceso, alfa premultiplicado sobre la
   escena. Las gotas, lentes llenas: núcleo casi opaco que refracta el mundo del revés, canto con el cielo
   reflejado, punto de sol y estela de exposición.
   Código propio. Balística de gotas (p = p0 + v t + ½ g t²), tamaños con distribución exponencial (muchas
   pequeñas y pocas grandes): física de manual. La refracción en pantalla con la máscara por profundidad sigue
   la técnica de Tiago Sousa («Generic Refraction Simulation», GPU Gems 2, 2005) y la franja suave en
   profundidad, la de las «soft particles» de Tristan Lorach (NVIDIA, 2007): técnicas publicadas, código propio.
   ========================================================================== */
import * as THREE from 'three';
import { GLSL_COMUN } from './base.js';

/* Luz del agua del chapuzón: cielo (entorno a baja resolución, mirando arriba y por la dirección reflejada) y sol */
const GLSL_LUZ_GOTA = /* glsl */`
uniform samplerCube uEntorno; uniform vec3 uSol, uSolCol, uLedCol; uniform float uLed;
vec3 luzVaso() { return uLed * mix(uLedCol, vec3(1.0), 0.22); }
vec3 cieloGota() { return textureLod(uEntorno, vec3(0.0, 1.0, 0.0), 5.0).rgb * 3.14159265; }
vec3 cieloDir(vec3 d) { return textureLod(uEntorno, d, 3.0).rgb * 3.14159265; }
float fresnelAgua(float c) { return 0.02 + 0.98 * pow(1.0 - clamp(c, 0.0, 1.0), 5.0); }
`;
/* Corona: cinemática compartida por la lámina y por las gotas que sueltan sus dedos (tau en s desde el impacto
   de esa corona; e, escala de longitudes; uR0, radio por el que el toro toca el agua). Ronda 3: más baja
   (24 cm, no 60: la de un flotador que cae de plano, no la de una gota de leche), asimétrica (un lado sube
   más), con 44 dedos de largo, grueso y separación desiguales (algunos no llegan a formarse) y rota antes.
   Ronda 4: 38 cm y el borde más blanco (a 24 cm y translúcida apenas se veía contra la sierra). */
// Ronda 5: corona baja y abierta (16 cm: la de un flotador que cae de plano sobre una piscina, no la copa de una gota
// de leche), 28 dedos de los que casi un tercio no llega a formarse, y agua blanca de aire salvo en los rotos finos
const VIDA = 0.46, NDEDOS = 28, REBOTE = { t: 0.68, e: 0.36 };
const GLSL_CORONA = /* glsl */`
const float C_HMAX = 0.178, C_VIDA = ${VIDA.toFixed(2)}, C_NDEDOS = ${NDEDOS.toFixed(1)}, C_PI = 3.14159265;
// altura del borde: sale deprisa (lo más alto hacia 0,16 s) y se desploma al acabar
float coronaAlto(float tau) { return C_HMAX * sin(C_PI * pow(clamp(tau / C_VIDA, 0.0, 1.0), 0.6)); }
// el flotador no cae del todo plano ni el agua estaba quieta: un lado sube hasta el triple que el otro
float coronaAsim(vec2 cs) {
  return 0.7 + 0.5 * ruido(cs * 1.3 + 5.3) + 0.2 * dot(cs, vec2(0.8, -0.6))
    + 0.31 * (ruido(cs * 6.4 + 3.2) - 0.5)
    + 0.17 * (ruido(cs * 17.1 - 4.7) - 0.5);
}
// largo de los dedos (fracción del alto): nacen hacia 0,05 s y crecen mientras el borde se recoge en ellos
float coronaDedos(float tau) { return 0.34 * smoothstep(0.05, 0.28, tau); }
// radio a la altura relativa v (0 pie, 1 borde): el pie se abre y frena; la pared se inclina hacia fuera,
// más arriba que abajo y más con la edad (tulipa abierta; ronda 5: mucho más abierta, casi un plato)
float coronaPendA(float k) { return 0.55 + 0.35 * k; }
float coronaPendB(float k) { return 0.35 + 0.6 * k; }
float coronaRadio(float tau, float v, float alto, float e, vec2 cs) {
  float k = clamp(tau / C_VIDA, 0.0, 1.0);
  float r = uR0 * 1.04 + e * (1.15 * tau - 0.75 * tau * tau) + alto * (coronaPendA(k) * v + coronaPendB(k) * v * v);
  // La lámina y las gotas que se desprenden de ella comparten la misma superficie.
  return r * (1.0 + 0.10 * (ruido(cs * 2.3 + 3.0) - 0.5)
                   + 0.075 * v * (ruido(cs * 7.0 + vec2(tau * 3.0, 1.0)) - 0.5)
                   + 0.028 * v * (ruido(cs * 22.0 + vec2(v, tau * 6.0)) - 0.5));
}
// perfil de los dedos por rumbo (cs = cos, sin): 1 en el eje de un dedo, 0 en el valle. La separación se tuerce
// con ruido (no es un peine), cada dedo tiene su ancho y su largo, y uno de cada seis no llega a salir
float largoDedo(float id) { return (0.3 + 0.7 * pow(azar(id + 17.0), 1.5)) * step(0.28, azar(id + 31.0)); }
float perfilDedo(vec2 cs, out float id) {
  float ang = atan(cs.y, cs.x); if (ang < 0.0) ang += 2.0 * C_PI;
  float f = ang / (2.0 * C_PI) * C_NDEDOS + 1.1 * (ruido(cs * 2.1 + 7.1) - 0.5) + 0.5 * (ruido(cs * 6.3 + 1.7) - 0.5);
  id = mod(floor(f), C_NDEDOS);
  float x = (fract(f) - 0.5 - 0.25 * (azar(id + 9.0) - 0.5)) / (0.07 + 0.08 * azar(id + 3.0));
  return exp(-x * x) * largoDedo(id);
}
// borde (fracción del alto) a ese rumbo: dedos que salen de cúspides en U
float bordeCorona(float tau, float dedo) { return 1.0 + coronaDedos(tau) * (1.6 * dedo - 0.3); }
`;
// premultiplicado: color = lo que se suma, alfa = cuánto se tapa del fondo
const PREMULT = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };

export function crearChapuzon(S) {
  const { scene, U, matAgua } = S;
  const nivel = S.nivel;
  // instante del impacto en w (−100: ninguno), centro en x y z, lámina en y; compartido con optica.js
  const uChap = matAgua.uniforms.uChap;
  const R0 = 0.42;   // radio por el que el toro (0,36 + 0,12 m) toca el agua
  const uPx = { value: 0.002 };   // tamaño de un píxel a 1 m (para que ninguna gota baje de 1,2 px)

  /* ------------------------------------------------------------- gotas */
  // por familias según el índice (no al azar: las gotas de los dedos están siempre): 3 por dedo, rocío del
  // borde, rocío rasante, chorro central y el rocío del segundo chapuzón
  const N_GOTAS = [300, 300, 1000, 3000][nivel] || 300;
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  const sem = new Float32Array(N_GOTAS);
  for (let i = 0; i < N_GOTAS; i++) sem[i] = i;
  geo.setAttribute('aSem', new THREE.InstancedBufferAttribute(sem, 1));
  geo.instanceCount = N_GOTAS;
  const matGotas = new THREE.ShaderMaterial({
    uniforms: { uChap, uTime: U.uTime, uEntorno: U.uEntorno, uSol: U.uSol, uSolCol: U.uSolCol, uR0: { value: R0 }, uPx, uN: { value: N_GOTAS },
      uLed: U.uLed, uLedCol: U.uLedCol, uTinte: { value: new THREE.Color('#8FD9E0') } },
    // escriben profundidad: la profundidad de campo las ve a su distancia (si no, las emborronaría como
    // al cielo de detrás); el borde muy tenue se descarta para no recortar lo que hay detrás
    transparent: true, depthWrite: true, ...PREMULT,
    vertexShader: /* glsl */`
      attribute float aSem;
      uniform vec4 uChap; uniform float uTime, uR0, uPx, uN; uniform vec3 uSol;
      varying vec2 vQ; varying float vA, vRapida, vDestello, vContraluz;
      ${GLSL_COMUN}
      ${GLSL_CORONA}
      // punta de un dedo (rumbo ang, largo propio) en el instante t de la corona principal
      vec3 puntaDedo(float t, float ang, float largo, float asim) {
        float alto = coronaAlto(t) * asim;
        float h = alto * bordeCorona(t, largo);
        float r = coronaRadio(t, 1.0, alto, 1.0, vec2(cos(ang), sin(ang)));
        return vec3(cos(ang) * r, h, sin(ang) * r);
      }
      void main() {
        float tau = uTime - uChap.w;
        float i = aSem;
        float h1 = azar(i * 1.37 + 0.11), h2 = azar(i * 2.71 + 0.23), h3 = azar(i * 4.13 + 0.37), h4 = azar(i * 5.93 + 0.41);
        float expo = -log(1.0 - 0.975 * h3);   // tamaños exponenciales
        float nDedos = 3.0 * C_NDEDOS, resto = max(uN - nDedos, 1.0), u = (i - nDedos) / resto;
        vec3 p0, v0; float t0, tam, hay = 1.0;
        if (i < nDedos) {
          // gotas de los dedos: cada dedo suelta una o dos (tres los largos), una tras otra, con la velocidad de
          // su punta y un poco más hacia arriba y hacia fuera (el cuello que se estrangula las lanza)
          float dedo = mod(i, C_NDEDOS), j = floor(i / C_NDEDOS);
          float ang = (dedo + 0.5 + 0.3 * (h1 - 0.5)) / C_NDEDOS * 2.0 * C_PI;
          float largo = largoDedo(dedo), asim = coronaAsim(vec2(cos(ang), sin(ang)));
          hay = step(0.05, largo) * step(j, 1.0 + step(0.62, largo));
          t0 = 0.09 + 0.07 * j + 0.03 * h2;
          p0 = puntaDedo(t0, ang, largo, asim);
          v0 = (puntaDedo(t0 + 0.012, ang, largo, asim) - puntaDedo(t0 - 0.012, ang, largo, asim)) / 0.024;
          v0 += vec3(cos(ang) * (0.2 + 0.3 * h4), 0.45 + 0.5 * h4, sin(ang) * (0.2 + 0.3 * h4));
          tam = 0.005 + 0.008 * h3 * h3;
        } else if (u < 0.38) {
          // rocío del borde, de todo el contorno: sale con la velocidad del borde y algo de dispersión
          float ang = h1 * 2.0 * C_PI, asim = coronaAsim(vec2(cos(ang), sin(ang)));
          t0 = 0.02 + 0.26 * h2 * h2;
          vec2 cs = vec2(cos(ang), sin(ang));
          float alto = coronaAlto(t0) * asim, r = coronaRadio(t0, 1.0, alto, 1.0, cs);
          float altoB = coronaAlto(t0 + 0.01) * asim, rB = coronaRadio(t0 + 0.01, 1.0, altoB, 1.0, cs);
          p0 = vec3(cos(ang) * r, alto, sin(ang) * r);
          float vr = (rB - r) / 0.01 + 0.2 + 1.1 * h4, vy = (altoB - alto) / 0.01 + 0.3 + 1.3 * h4 * h2;
          // La lámina se fragmenta en abanicos con un pequeño impulso lateral.
          // Las gotas de la misma vena salen juntas, pero no describen un arco perfecto.
          float giro = 0.62 * (ruido(cs * 11.0) - 0.5) + 0.44 * (h3 - 0.5);
          v0 = vec3(cs.x * vr - cs.y * giro, vy + 0.73 * (h4 - 0.5), cs.y * vr + cs.x * giro);
          tam = 0.002 + 0.0028 * expo;
        } else if (u < 0.6) {
          // rocío rasante: sale casi a ras del agua en el primer instante, deprisa
          float ang = h1 * 2.0 * C_PI;
          t0 = 0.005 + 0.05 * h2;
          p0 = vec3(cos(ang), 0.0, sin(ang)) * uR0 * (0.98 + 0.25 * h2);
          float vr = 1.6 + 2.2 * h4, vy = 0.35 + 1.0 * h4 * h2;
          v0 = vec3(cos(ang) * vr, vy, sin(ang) * vr);
          tam = 0.0018 + 0.0016 * expo;
        } else if (u < 0.8) {
          // chorro central: el agua encerrada en el agujero del toro sale hacia arriba al cerrarse la cavidad
          // (ronda 4: más bajo, más ancho y más escalonado; a 2,5-4,3 m/s subía casi un metro en columna y parecía
          // una fuente)
          float ang = h1 * 2.0 * C_PI, rr = 0.09 * sqrt(h2);
          t0 = 0.17 + 0.22 * h2;
          p0 = vec3(cos(ang) * rr, 0.0, sin(ang) * rr);
          float vr = 0.12 + 0.45 * h4, vy = 1.7 + 1.5 * h4 * (1.0 - 0.4 * h2);
          v0 = vec3(cos(ang) * vr, vy, sin(ang) * vr);
          tam = 0.0035 + 0.0045 * expo;
        } else {
          // segundo chapuzón: el flotador vuelve a caer tras el primer rebote
          float ang = h1 * 2.0 * C_PI;
          t0 = ${REBOTE.t.toFixed(2)} + 0.12 * h2 * h2;
          p0 = vec3(cos(ang), 0.0, sin(ang)) * uR0 * (0.96 + 0.18 * h2);
          float vr = 0.3 + 0.7 * h4, vy = 0.55 + 1.0 * h4 * h2;
          v0 = vec3(cos(ang) * vr, vy, sin(ang) * vr);
          tam = 0.0018 + 0.0022 * expo;
        }
        float t = tau - t0;
        // Resistencia del aire linealizada: el rocío fino se frena antes que las gotas
        // grandes. Posición y estela se calculan con la misma velocidad instantánea.
        float arrastre = clamp(0.0025 / tam, 0.16, 1.6);
        float impulso = (1.0 - exp(-arrastre * max(t, 0.0))) / arrastre;
        vec3 gravedad = vec3(0.0, -9.81, 0.0);
        vec3 p = uChap.xyz + p0 + v0 * impulso + gravedad * ((t - impulso) / arrastre);
        vec3 vel = v0 + (gravedad - arrastre * v0) * impulso;
        float vive = step(0.0, t) * step(uChap.y, p.y) * step(t, 2.6) * hay;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        // nunca por debajo de 1,2 px de ancho (a 10 m, una gota de 4 mm es medio píxel y parpadea): si se agranda,
        // se aclara en proporción y la luz que aporta es la misma
        float minimo = 1.2 * uPx * max(-mv.z, 0.05);
        float tamV = max(tam, minimo), cob = tam / tamV;
        // estela de exposición (1/110 s: con la cámara lenta, las gotas se ven como cuentas, no como agujas) a lo
        // largo de la velocidad vista en pantalla
        vec3 vv = (viewMatrix * vec4(vel, 0.0)).xyz;
        float sp = length(vv.xy);
        vec2 eje = sp > 1e-4 ? vv.xy / sp : vec2(0.0, 1.0);
        vec2 perp = vec2(eje.y, -eje.x);   // (perp, eje) con determinante +1: el quad no se da la vuelta (cara frontal)
        float largo = tamV + sp * 0.0065;
        mv.xy += eje * position.y * largo + perp * position.x * tamV;
        vQ = position.xy * 2.0;
        vRapida = clamp(1.0 - tamV / max(largo, 1e-4), 0.0, 1.0);
        vDestello = h2;   // dónde cae el punto de sol en cada gota (varía un poco con la orientación)
        // a contraluz (mirando hacia el sol) la gota se enciende: la luz que la atraviesa sale concentrada
        vContraluz = pow(max(dot(normalize(p - cameraPosition), normalize(uSol)), 0.0), 6.0);
        vA = vive * smoothstep(0.0, 0.015, t) * smoothstep(0.0, tam, p.y - uChap.y) * cob;
        gl_Position = vive > 0.5 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTinte;
      varying vec2 vQ; varying float vA, vRapida, vDestello, vContraluz;
      ${GLSL_LUZ_GOTA}
      void main() {
        float r = length(vQ);
        if (r > 1.0 || vA < 0.004) discard;
        vec3 cielo = cieloGota();
        vec3 sol = uSolCol * max(uSol.y, 0.05);
        // una lente llena: por dentro el mundo del revés (arriba el agua turquesa y el suelo, abajo el cielo),
        // núcleo casi opaco (0,6-0,8: la gota se ve como una perla, no como un velo), en el canto el cielo
        // reflejado (Fresnel de una esfera vista de frente) y un punto de sol concentrado; las rápidas (estela)
        // pierden el dibujo y se quedan en un trazo claro
        float nz = sqrt(max(1.0 - r * r, 0.0));
        float fres = fresnelAgua(nz);
        // De noche la zona de la lente que mira al vaso recoge los focos.
        vec3 vaso = uTinte * cielo * 0.85 + luzVaso() * (1.3 + 0.8 * vDestello);
        vec3 refr = mix(cielo * 1.6, vaso, smoothstep(-0.5, 0.4, vQ.y));
        vec3 col = refr + (cielo + 0.52 * luzVaso()) * fres * 1.2;
        col += sol * 2.4 * vContraluz * (1.0 - smoothstep(0.1, 0.9, r)) * (1.0 - 0.4 * vRapida);
        vec2 cs = vec2(-0.3 + 0.12 * vDestello, 0.36);
        col += sol * 12.0 * (1.0 - smoothstep(0.0, 0.26 + 0.15 * vRapida, length(vQ - cs))) * (1.0 - 0.45 * vRapida);
        col += sol * 0.9 * (1.0 - smoothstep(0.0, 0.2, length(vQ - vec2(0.28, -0.42)))) * (1.0 - vRapida);
        float nucleo = mix(0.74, 0.34, vRapida);
        float borde = 1.0 - smoothstep(0.8, 1.0, r);
        float a = mix(nucleo, nucleo * 0.55 + fres * 0.35, smoothstep(0.5, 0.95, r)) * borde * vA;
        if (a < 0.015) discard;   // (escriben profundidad: lo casi transparente no debe tapar lo de detrás)
        gl_FragColor = vec4(col * 0.31830989 * a, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const gotas = new THREE.Mesh(geo, matGotas);
  gotas.frustumCulled = false; gotas.renderOrder = 4; gotas.layers.set(1); gotas.visible = false;
  gotas.userData.cannotReceiveAO = true;
  scene.add(gotas);

  /* ------------------------------------------------- lámina de la corona */
  // cilindro abierto (v = 0 pie, 1 borde) que la GPU deforma: dos, el del impacto y el del rebote (a escala).
  // Con posproceso (niveles 2 y 3) se pinta en un paso propio después de la profundidad de campo y antes del tono
  // (montarPaso, abajo): lee la imagen de la escena y la dibuja refractada a través de la lámina (ronda 3: antes
  // era un velo blanquecino que solo sumaba reflejos). En el nivel 1, sin posproceso, va en la escena como antes.
  const geoCorona = new THREE.CylinderGeometry(1, 1, 1, nivel >= 3 ? 448 : nivel >= 2 ? 240 : 144, 14, true);
  geoCorona.translate(0, 0.5, 0);
  const uFondo = { value: null }, uProf = { value: null }, uRes = { value: new THREE.Vector2(1, 1) };
  const uCerca = { value: 0.1 }, uLejos = { value: 1000 };   // planos de la cámara (profundidad lineal)
  const uExpo = { value: 1 };
  function materialCorona(desf, esc, conFondo) {
    return new THREE.ShaderMaterial({
      uniforms: { uChap, uTime: U.uTime, uEntorno: U.uEntorno, uSol: U.uSol, uSolCol: U.uSolCol, uR0: { value: R0 },
        uLed: U.uLed, uLedCol: U.uLedCol, uDesf: { value: desf }, uEsc: { value: esc },
        uTinte: { value: new THREE.Color('#7FD3DC') }, uFondo, uProf, uRes, uExpo, uCerca, uLejos },
      defines: conFondo ? { CON_FONDO: '' } : {},
      // con fondo: sin prueba de profundidad de la GPU (se hace a mano con la de la escena) y mezcla premultiplicada
      // sobre la copia de la imagen; sin fondo, como las gotas
      transparent: true, depthWrite: false, depthTest: !conFondo, side: THREE.DoubleSide, ...PREMULT,
      vertexShader: /* glsl */`
        uniform vec4 uChap; uniform float uTime, uR0, uDesf, uEsc;
        varying float vA, vV, vK, vTau;
        varying vec2 vCS;
        varying vec3 vN, vP;
        ${GLSL_COMUN}
        ${GLSL_CORONA}
        void main() {
          // semejanza de Froude: una corona e veces más pequeña dura √e veces menos
          float tau = (uTime - uChap.w - uDesf) / sqrt(uEsc);
          float k = clamp(tau / C_VIDA, 0.0, 1.0);
          vec2 cs = normalize(position.xz + vec2(1e-6, 0.0));
          float id, dedo = perfilDedo(cs, id);
          float alto = uEsc * coronaAlto(tau) * coronaAsim(cs), v = position.y;
          // el borde, más bajo entre dedos (cúspides) y más alto en cada dedo
          float h = alto * v * mix(1.0, bordeCorona(tau, dedo), smoothstep(0.5, 1.0, v));
          // ni el pie es un círculo ni la pared es lisa: el radio ondula con el rumbo y, arriba, con el tiempo
          float rad = coronaRadio(tau, v, alto, uEsc, cs);
          vec3 p = vec3(uChap.x + cs.x * rad, uChap.y + h, uChap.z + cs.y * rad);
          // normal de la lámina: hacia fuera, tumbada según la pendiente de la tulipa
          float pend = coronaPendA(k) + 2.0 * coronaPendB(k) * v;
          vN = normalize(vec3(cs.x, -pend, cs.y));
          vP = p; vCS = cs; vV = v; vK = k; vTau = tau;
          // (ronda 5: se deshace antes; al final quedaba un velo gris delante del flotador)
          vA = step(0.0, tau) * smoothstep(0.0, 0.02, tau) * (1.0 - smoothstep(0.45, 0.85, k));
          gl_Position = vA > 0.001 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uTinte;
        uniform float uR0;
        varying float vA, vV, vK, vTau;
        varying vec2 vCS;
        varying vec3 vN, vP;
        #ifdef CON_FONDO
        uniform sampler2D uFondo, uProf; uniform vec2 uRes; uniform float uExpo, uCerca, uLejos;
        float linealZ(float d) { return uCerca * uLejos / (uLejos - d * (uLejos - uCerca)); }
        #endif
        ${GLSL_COMUN}
        ${GLSL_CORONA}
        ${GLSL_LUZ_GOTA}
        void main() {
          if (vA < 0.003) discard;
          #ifdef CON_FONDO
          // prueba de profundidad a mano con la de la escena (el flotador tapa media corona)
          // (ronda 5: con una franja suave de 4 cm en profundidad lineal: la prueba dura dejaba escalones donde el
          // flotador corta la corona)
          vec2 uv = gl_FragCoord.xy / uRes;
          float dPix = texture2D(uProf, uv).r;
          float tapa = smoothstep(-0.015, 0.025, linealZ(dPix) - linealZ(gl_FragCoord.z));
          if (tapa < 0.003) discard;
          #else
          float tapa = 1.0;
          #endif
          vec2 cs = normalize(vCS);
          float id, dedo = perfilDedo(cs, id);
          // se rasga pronto (desde k ≈ 0,2), de arriba abajo, y entre dedos antes (el borde se recoge en ellos)
          float n = ruido(cs * 5.0 + vec2(vV * 2.7, vK * 3.0)) * 0.6 + ruido(cs * 13.0 + vec2(4.0 - vK * 4.0, vV * 6.0)) * 0.4;
          float rotura = smoothstep(0.085, 0.61, vK) * (0.45 + 0.55 * vV);
          float valle = (1.0 - dedo) * smoothstep(0.55, 1.0, vV) * smoothstep(0.1, 0.32, vTau);
          float margen = n - rotura - valle * 0.8;
          float anchoCorte = clamp(fwidth(margen), 0.025, 0.14);
          if (margen < 0.0) discard;
          vec3 V = normalize(cameraPosition - vP);
          // la lámina no es lisa: estrías verticales que tuercen la normal de lado y rompen reflejo y refracción
          vec3 tg = vec3(-cs.y, 0.0, cs.x);
          float est = ruido(cs * 46.0 + vec2(vV * 1.5, 0.0)) - 0.5 + 0.5 * (ruido(cs * 120.0 + vec2(0.0, vV * 3.0)) - 0.5);
          // Las nervaduras se pliegan al subir. Dan destellos cortos y desvían
          // la imagen del aro en ambos ejes, sobre todo donde se rompe la hoja.
          float pliegue = ruido(cs * 35.0 + vec2(vV * 8.0 - vK * 4.0, vV * 5.0)) - 0.5;
          vec3 N = normalize(normalize(vN) + tg * est * 0.58 + vec3(0.0, pliegue * (0.43 + vV * 0.48), 0.0));
          N = gl_FrontFacing ? N : -N;
          vec3 L = normalize(uSol);
          float fres = fresnelAgua(abs(dot(N, V)));
          vec3 sol = uSolCol * max(uSol.y, 0.0);
          vec3 R = reflect(-V, N);
          vec3 refl = cieloDir(R) + luzVaso() * max(-R.y, 0.0);
          float brillo = pow(max(dot(R, L), 0.0), 96.0) * 18.0;
          // venas: la lámina es más gruesa en las líneas que acaban en dedo
          float vena = dedo * dedo * smoothstep(0.15, 0.9, vV) * (0.7 + 0.3 * ruido(cs * 31.0 + vec2(0.0, vV * 3.0)));
          // agua con aire: el pie (sale del agua revuelta, con burbujas), el cordón del borde con la cuenta de cada
          // dedo y el canto de los rotos
          float pie = (1.0 - smoothstep(0.0, 0.32, vV)) * (0.6 + 0.4 * ruido(cs * 26.0 + vec2(vV * 9.0, vTau * 4.0)));
          // Ruido en coordenadas métricas isotrópicas para que las bolsas de aire
          // sean redondas también en planos próximos, con el borde a contraluz.
          float poro = ruido(cs * (105.0 + vV * 25.0 - vTau * 11.0));
          float burbujas = smoothstep(0.55, 0.83, poro) * (1.0 - smoothstep(0.08, 0.66, vV));
          float cordon = smoothstep(0.82, 0.97, vV) * (0.45 + 0.55 * dedo) + smoothstep(0.93, 1.0, vV) * dedo * 0.6;
          float canto = 1.0 - smoothstep(0.0, 0.07, margen);
          // ronda 5: agua blanca de aire según el grosor (el agua que levanta un flotador va revuelta): casi toda la
          // corona blanca y moteada, y transparente solo donde la lámina es fina (entre venas, junto a los rotos)
          float grosorA = 0.35 + 0.65 * vena + 0.5 * (1.0 - smoothstep(0.0, 0.3, vV));
          float moteado = ruido(cs * 38.0 + vec2(vV * 7.0, vTau * 3.0)) * 0.6 + ruido(cs * 90.0 + vec2(vV * 15.0, 0.0)) * 0.4;
          // ronda 6: blanca solo donde lleva aire de verdad (venas, pie, cordón del borde, rotos); entre venas la
          // lámina es fina y clara y deja ver el flotador refractado. Con 0,42 de base, toda la corona era un cuenco
          // de vidrio esmerilado que lo tapaba entero
          float aire = clamp(0.1 + 0.5 * grosorA * moteado * (0.4 + 0.6 * vena) + pie * 0.85 + burbujas * 0.5 + cordon * 0.8 + canto * 0.3
            - 0.3 * (1.0 - smoothstep(0.0, 0.3, margen)) * (1.0 - vena), 0.0, 1.0);
          vec3 difusa = cieloGota() + sol * (0.35 + 0.65 * abs(dot(N, L)))
            + luzVaso() * (0.42 + 0.55 * abs(N.y) + 0.2 * pie);
          float contraluz = pow(max(dot(-V, L), 0.0), 5.0);
          // borde suave en los rotos (sin dientes de sierra)
          float suaveBorde = smoothstep(0.0, anchoCorte, margen);
          #ifdef CON_FONDO
          // lo que hay detrás, visto a través de una lámina curva de 1-4 mm: desplazado según la normal en pantalla
          // (más donde es más gruesa: venas y pie) y algo teñido; si el punto desplazado cae en otra cosa (el cielo
          // sobre la escena, o algo delante de la corona), sin desplazar
          vec3 Nv = normalize((viewMatrix * vec4(N, 0.0)).xyz);
          float grosor = 0.35 + 0.65 * vena + 0.5 * (1.0 - smoothstep(0.0, 0.3, vV));
          vec2 uvR = uv - Nv.xy * (uRes.y / uRes) * (0.005 + 0.012 * grosor) * (1.0 - fres);
          float dR = texture2D(uProf, uvR).r;
          bool cieloPix = dPix >= 0.9999995;
          // (ronda 5: el desplazamiento se apaga poco a poco cerca de un salto de profundidad, en vez de pasar de
          // golpe a la imagen sin desplazar: salían bloques)
          float zR = linealZ(dR), zP = linealZ(dPix), zC = linealZ(gl_FragCoord.z);
          float valeR = (dR >= 0.9999995) == cieloPix ? smoothstep(-0.02, 0.06, zR - zC) * (1.0 - smoothstep(0.3, 1.2, abs(zR - zP))) : 0.0;
          if (cieloPix) valeR = (dR >= 0.9999995) ? 1.0 : 0.0;
          vec2 margenUV = min(uvR, 1.0 - uvR);
          valeR *= smoothstep(0.0, 0.015, min(margenUV.x, margenUV.y));
          vec3 fondo = mix(texture2D(uFondo, uv).rgb, texture2D(uFondo, uvR).rgb, valeR);
          vec3 trans = fondo * vec3(0.9, 0.98, 1.0) * (1.0 - fres);
          vec3 suma = (refl * fres * 1.15 + sol * brillo * (fres + 0.04) + sol * contraluz * (0.25 + 0.75 * vena) * 0.5) * 0.31830989;
          vec3 blanco = difusa * 0.92 * 0.31830989;
          // sobre el cielo, el tono no se aplica después (FONDO_DIRECTO): lo que suma la lámina se comprime aquí
          if (cieloPix) { suma = 1.0 - exp(-suma * uExpo); blanco = 1.0 - exp(-blanco * uExpo); }
          vec3 col = mix(trans + suma, blanco, aire);
          float a = vA * suaveBorde * tapa;
          gl_FragColor = vec4(col * a, a);
          #else
          vec3 col = refl * fres * 1.15 + sol * brillo * (fres + 0.04) + uTinte * cieloGota() * 0.05 * (1.0 - aire)
            + difusa * aire * 0.92 + sol * contraluz * (0.25 + 0.75 * vena) * 0.7;
          float a = clamp(0.04 + 0.08 * vena + fres * 0.85 + aire * 0.9, 0.0, 1.0) * vA * suaveBorde;
          gl_FragColor = vec4(col * 0.31830989 * vA * suaveBorde, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #endif
        }`
    });
  }
  function crearCorona(desf, esc, orden) {
    const m = new THREE.Mesh(geoCorona, materialCorona(desf, esc, false));
    m.frustumCulled = false; m.renderOrder = orden; m.layers.set(1); m.visible = false;
    m.userData.cannotReceiveAO = true;
    m.userData.matFondo = materialCorona(desf, esc, true);
    scene.add(m);
    return m;
  }
  const corona = crearCorona(0, 1, 5);
  const coronaRebote = crearCorona(REBOTE.t, REBOTE.e, 5);
  const vidaRebote = VIDA * Math.sqrt(REBOTE.e);

  /* Paso de la corona (posproceso de pmndrs, Zlib): copia la imagen (después de la profundidad de campo) y pinta
     encima las dos coronas con su propia escena, leyendo la copia (refracción) y la profundidad de la escena
     (prueba a mano: la textura de profundidad va unida al primer búfer del compositor, donde no se puede pintar
     mientras se lee). Solo está encendido mientras hay corona: el resto del tiempo no cuesta nada. */
  let paso = null;
  function montarPaso(PP, composer, indice) {
    const escenaC = new THREE.Scene(), escenaCopia = new THREE.Scene();
    const matCopia = new THREE.ShaderMaterial({ uniforms: { tMapa: { value: null } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tMapa; varying vec2 vUv; void main() { gl_FragColor = texture2D(tMapa, vUv); }' });
    const copia = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), matCopia);
    copia.frustumCulled = false; escenaCopia.add(copia);
    [corona, coronaRebote].forEach((m) => { m.material = m.userData.matFondo; escenaC.add(m); });   // (sale de la escena)
    class PasoCorona extends PP.Pass {
      constructor() { super('PasoCoronaAQF'); this.needsDepthTexture = true; this.enabled = false; }
      setDepthTexture(t) { uProf.value = t; }
      render(renderer, entrada, salida) {
        const D = composer.inputBuffer, ac = renderer.autoClear;
        renderer.autoClear = false;
        // copia de entrada en salida; la corona se pinta en el búfer que no lleva la profundidad y lee el otro
        matCopia.uniforms.tMapa.value = entrada.texture;
        renderer.setRenderTarget(salida); renderer.render(escenaCopia, S.camera);
        const enD = entrada === D, destino = enD ? salida : entrada;
        uFondo.value = D.texture; uRes.value.set(destino.width, destino.height); uExpo.value = renderer.toneMappingExposure;
        uCerca.value = S.camera.near; uLejos.value = S.camera.far;
        renderer.setRenderTarget(destino); renderer.render(escenaC, S.camera);
        renderer.autoClear = ac;
        this.needsSwap = enD;
      }
    }
    paso = new PasoCorona();
    composer.addPass(paso, indice);
    // programas compilados ya (con el búfer del compositor como destino, como cuando se usen)
    try {
      S.renderer.setRenderTarget(composer.outputBuffer);
      S.renderer.compile(escenaC, S.camera); S.renderer.compile(escenaCopia, S.camera);
    } finally { S.renderer.setRenderTarget(null); }
    return paso;
  }

  /* Cada fotograma: visible solo mientras dura (2,6 s las gotas, 0,52 s la corona y 0,31 s la del rebote); el
     tamaño del píxel a 1 m */
  function actualizar(t) {
    const tau = t - uChap.value.w;
    gotas.visible = tau > 0 && tau < 3.4;
    corona.visible = tau > 0 && tau < VIDA;
    coronaRebote.visible = tau > REBOTE.t && tau < REBOTE.t + vidaRebote;
    if (paso) paso.enabled = corona.visible || coronaRebote.visible;
    if (gotas.visible) {
      const cam = S.camera, alto = S.renderer.domElement.height || 900;
      uPx.value = 2 * Math.tan(cam.fov * Math.PI / 360) / alto;
    }
    return gotas.visible;
  }
  S.chapuzon = { uChap, actualizar, montarPaso, R0, nGotas: N_GOTAS, gotas, corona, coronaRebote, rebote: REBOTE.t, vida: VIDA };
  return S.chapuzon;
}
