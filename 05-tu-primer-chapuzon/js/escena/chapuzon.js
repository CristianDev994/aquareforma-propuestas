/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · chapuzon.js
   El chapuzón del flotador. Al caer de plano, el toro empuja un anillo de agua que sale hacia arriba como
   una corona: una lámina fina que sube a unos 60 cm en un cuarto de segundo, aguanta entera hasta k ≈ 0,4,
   se abre en tulipa y recoge su borde en 18 dedos que sueltan gotas gordas (8-20 mm); luego se rasga de arriba
   abajo y se desploma (0,6 s). A la vez, rocío fino de todo el borde, rocío rasante, el chorro central (el agua
   que el toro encierra sale por el agujero) y, cuando el flotador vuelve a hundirse tras el primer rebote
   (≈ 0,68 s), un segundo chapuzón pequeño con su corona a escala (tiempos por la semejanza de Froude: √e).
   Todo se calcula en la GPU a partir del instante del impacto (uChap.w, en el reloj de la escena): con el reloj
   congelado (?t=, ?chapuzon=) es determinista y con movimiento reducido queda quieto, como una foto. La
   cámara lenta del impacto la pone bucle.js (el reloj de la escena va a la mitad unos 0,4 s). La espuma, los
   trenes de ondas y el pulso de las cáusticas van en optica.js (mismo uniforme uChap).
   Agua clara: la lámina se pinta con alfa premultiplicado (lo que tapa del fondo es poco: el Fresnel de
   Schlick, n = 1,33, y el aire del pie, del cordón y de las venas). Las gotas, lentes llenas: núcleo casi
   opaco que refracta el mundo del revés, canto con el cielo reflejado, punto de sol y estela de exposición.
   Código propio. Balística de gotas (p = p0 + v t + ½ g t²), tamaños con distribución exponencial (muchas
   pequeñas y pocas grandes): física de manual.
   ========================================================================== */
import * as THREE from 'three';
import { GLSL_COMUN } from './base.js';

/* Luz del agua del chapuzón: cielo (entorno a baja resolución, mirando arriba y por la dirección reflejada) y sol */
const GLSL_LUZ_GOTA = /* glsl */`
uniform samplerCube uEntorno; uniform vec3 uSol, uSolCol;
vec3 cieloGota() { return textureLod(uEntorno, vec3(0.0, 1.0, 0.0), 5.0).rgb * 3.14159265; }
vec3 cieloDir(vec3 d) { return textureLod(uEntorno, d, 3.0).rgb * 3.14159265; }
float fresnelAgua(float c) { return 0.02 + 0.98 * pow(1.0 - clamp(c, 0.0, 1.0), 5.0); }
`;
/* Corona: cinemática compartida por la lámina y por las gotas que sueltan sus dedos (tau en s desde el impacto
   de esa corona; e, escala de longitudes; uR0, radio por el que el toro toca el agua) */
const VIDA = 0.6, NDEDOS = 18, REBOTE = { t: 0.68, e: 0.36 };
const GLSL_CORONA = /* glsl */`
const float C_HMAX = 0.6, C_VIDA = ${VIDA.toFixed(2)}, C_NDEDOS = ${NDEDOS.toFixed(1)}, C_PI = 3.14159265;
// altura del borde: sale a unos 4 m/s, frena (lo más alto hacia 0,23 s) y se desploma al acabar
float coronaAlto(float tau) { return C_HMAX * sin(C_PI * pow(clamp(tau / C_VIDA, 0.0, 1.0), 0.72)); }
// largo de los dedos (fracción del alto): nacen hacia 0,1 s y crecen mientras el borde se recoge en ellos
float coronaDedos(float tau) { return 0.28 * smoothstep(0.1, 0.4, tau); }
// radio a la altura relativa v (0 pie, 1 borde): el pie se abre y frena; la pared se inclina hacia fuera,
// más arriba que abajo y más con la edad (tulipa: el borde acaba en 1,6-1,8 veces el radio del pie)
float coronaRadio(float tau, float v, float alto, float e) {
  float k = clamp(tau / C_VIDA, 0.0, 1.0);
  return uR0 * 1.02 + e * (0.6 * tau - 0.3 * tau * tau) + alto * ((0.1 + 0.12 * k) * v + (0.12 + 0.3 * k) * v * v);
}
// perfil de los dedos por rumbo (cs = cos, sin): 1 en el eje de un dedo (estrecho, como un chorrito), 0 en el
// valle; cada dedo con su largo
float perfilDedo(vec2 cs, out float id) {
  float ang = atan(cs.y, cs.x); if (ang < 0.0) ang += 2.0 * C_PI;
  float f = ang / (2.0 * C_PI) * C_NDEDOS + 0.45 * (ruido(cs * 1.7 + 7.1) - 0.5);
  id = mod(floor(f), C_NDEDOS);
  float x = (fract(f) - 0.5) / 0.11;
  return exp(-x * x) * (0.55 + 0.45 * azar(id + 17.0));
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
      uTinte: { value: new THREE.Color('#8FD9E0') } },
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
      vec3 puntaDedo(float t, float ang, float largo) {
        float alto = coronaAlto(t);
        float h = alto * bordeCorona(t, largo);
        float r = coronaRadio(t, 1.0, alto, 1.0);
        return vec3(cos(ang) * r, h, sin(ang) * r);
      }
      void main() {
        float tau = uTime - uChap.w;
        float i = aSem;
        float h1 = azar(i * 1.37 + 0.11), h2 = azar(i * 2.71 + 0.23), h3 = azar(i * 4.13 + 0.37), h4 = azar(i * 5.93 + 0.41);
        float expo = -log(1.0 - 0.975 * h3);   // tamaños exponenciales
        float nDedos = 3.0 * C_NDEDOS, resto = max(uN - nDedos, 1.0), u = (i - nDedos) / resto;
        vec3 p0, v0; float t0, tam;
        if (i < nDedos) {
          // gotas gordas de los dedos: cada dedo suelta tres, una tras otra, con la velocidad de su punta y un
          // poco más hacia arriba y hacia fuera (el cuello que se estrangula las lanza)
          float dedo = mod(i, C_NDEDOS), j = floor(i / C_NDEDOS);
          float ang = (dedo + 0.5 + 0.3 * (h1 - 0.5)) / C_NDEDOS * 2.0 * C_PI;
          float largo = 0.55 + 0.45 * azar(dedo + 17.0);
          t0 = 0.13 + 0.085 * j + 0.03 * h2;
          p0 = puntaDedo(t0, ang, largo);
          v0 = (puntaDedo(t0 + 0.012, ang, largo) - puntaDedo(t0 - 0.012, ang, largo)) / 0.024;
          v0 += vec3(cos(ang) * (0.25 + 0.35 * h4), 0.7 + 0.6 * h4, sin(ang) * (0.25 + 0.35 * h4));
          tam = 0.008 + 0.012 * h3 * h3;
        } else if (u < 0.38) {
          // rocío del borde, de todo el contorno por igual: sale con la velocidad del borde y algo de dispersión
          float ang = h1 * 2.0 * C_PI;
          t0 = 0.02 + 0.3 * h2 * h2;
          float alto = coronaAlto(t0), r = coronaRadio(t0, 1.0, alto, 1.0);
          float altoB = coronaAlto(t0 + 0.01), rB = coronaRadio(t0 + 0.01, 1.0, altoB, 1.0);
          p0 = vec3(cos(ang) * r, alto, sin(ang) * r);
          float vr = (rB - r) / 0.01 + 0.2 + 1.1 * h4, vy = (altoB - alto) / 0.01 + 0.3 + 1.3 * h4 * h2;
          v0 = vec3(cos(ang) * vr, vy, sin(ang) * vr);
          tam = 0.0022 + 0.0026 * expo;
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
          float ang = h1 * 2.0 * C_PI, rr = 0.06 * sqrt(h2);
          t0 = 0.17 + 0.15 * h2;
          p0 = vec3(cos(ang) * rr, 0.0, sin(ang) * rr);
          float vr = 0.05 + 0.3 * h4, vy = 2.5 + 1.8 * h4 * (1.0 - 0.4 * h2);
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
        vec3 p = vec3(uChap.x, uChap.y + 0.02, uChap.z) + p0 + v0 * t + vec3(0.0, -4.905 * t * t, 0.0);
        vec3 vel = v0 + vec3(0.0, -9.81 * t, 0.0);
        float vive = step(0.0, t) * step(uChap.y, p.y) * step(t, 2.6);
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
        float largo = tamV + sp * 0.009;
        mv.xy += eje * position.y * largo + perp * position.x * tamV;
        vQ = position.xy * 2.0;
        vRapida = clamp(sp * 0.009 / max(largo, 1e-4), 0.0, 1.0);
        vDestello = h2;   // dónde cae el punto de sol en cada gota (varía un poco con la orientación)
        // a contraluz (mirando hacia el sol) la gota se enciende: la luz que la atraviesa sale concentrada
        vContraluz = pow(max(dot(normalize(p - cameraPosition), normalize(uSol)), 0.0), 6.0);
        vA = vive * smoothstep(0.0, 0.015, t) * (1.0 - smoothstep(1.4, 2.4, t)) * cob;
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
        vec3 refr = mix(uTinte * cielo * 0.85, cielo * 1.6, smoothstep(0.4, -0.5, vQ.y));
        vec3 col = refr + cielo * fres * 1.2;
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
  // cilindro abierto (v = 0 pie, 1 borde) que la GPU deforma: dos, el del impacto y el del rebote (a escala)
  const geoCorona = new THREE.CylinderGeometry(1, 1, 1, nivel >= 3 ? 288 : nivel >= 2 ? 216 : 144, 14, true);
  geoCorona.translate(0, 0.5, 0);
  function crearCorona(desf, esc, orden) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uChap, uTime: U.uTime, uEntorno: U.uEntorno, uSol: U.uSol, uSolCol: U.uSolCol, uR0: { value: R0 },
        uDesf: { value: desf }, uEsc: { value: esc }, uTinte: { value: new THREE.Color('#7FD3DC') } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, ...PREMULT,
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
          float alto = uEsc * coronaAlto(tau), v = position.y;
          // el borde, más bajo entre dedos (cúspides) y más alto en cada dedo
          float h = alto * v * mix(1.0, bordeCorona(tau, dedo), smoothstep(0.55, 1.0, v));
          float rad = coronaRadio(tau, v, alto, uEsc) * (1.0 + 0.05 * (ruido(cs * 2.3 + 3.0) - 0.5));
          vec3 p = vec3(uChap.x + cs.x * rad, uChap.y + h, uChap.z + cs.y * rad);
          // normal de la lámina: hacia fuera, tumbada según la pendiente de la tulipa
          float pend = (0.1 + 0.12 * k) + 2.0 * (0.12 + 0.3 * k) * v;
          vN = normalize(vec3(cs.x, -pend, cs.y));
          vP = p; vCS = cs; vV = v; vK = k; vTau = tau;
          vA = step(0.0, tau) * smoothstep(0.0, 0.02, tau) * (1.0 - smoothstep(0.75, 1.0, k));
          gl_Position = vA > 0.001 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uTinte;
        uniform float uR0;
        varying float vA, vV, vK, vTau;
        varying vec2 vCS;
        varying vec3 vN, vP;
        ${GLSL_COMUN}
        ${GLSL_CORONA}
        ${GLSL_LUZ_GOTA}
        void main() {
          if (vA < 0.003) discard;
          vec2 cs = normalize(vCS);
          float id, dedo = perfilDedo(cs, id);
          // la lámina aguanta entera hasta k ≈ 0,4; luego se rasga de arriba abajo, y entre dedos antes (el borde
          // se recoge en ellos y quedan las cúspides)
          float n = ruido(cs * 5.0 + vec2(vV * 2.7, vK * 3.0)) * 0.6 + ruido(cs * 13.0 + vec2(4.0 - vK * 4.0, vV * 6.0)) * 0.4;
          float rotura = smoothstep(0.4, 1.0, vK) * (0.35 + 0.65 * vV);
          float valle = (1.0 - dedo) * smoothstep(0.62, 1.0, vV) * smoothstep(0.16, 0.42, vTau);
          if (n < rotura + valle * 0.75) discard;
          vec3 V = normalize(cameraPosition - vP);
          // la lámina no es lisa: estrías verticales (más gruesa en unas líneas que en otras) que tuercen la normal
          // de lado y rompen el reflejo en vetas, como en las fotos de una corona
          vec3 tg = vec3(-cs.y, 0.0, cs.x);
          float est = ruido(cs * 46.0 + vec2(vV * 1.5, 0.0)) - 0.5 + 0.5 * (ruido(cs * 120.0 + vec2(0.0, vV * 3.0)) - 0.5);
          vec3 N = normalize(normalize(vN) + tg * est * 0.55);
          N = gl_FrontFacing ? N : -N;
          vec3 L = normalize(uSol);
          float fres = fresnelAgua(abs(dot(N, V)));
          vec3 sol = uSolCol * max(uSol.y, 0.0);
          vec3 R = reflect(-V, N);
          vec3 refl = cieloDir(R);
          float brillo = pow(max(dot(R, L), 0.0), 140.0) * 24.0;
          // venas: la lámina es más gruesa en las líneas que acaban en dedo (estrías verticales)
          float vena = dedo * dedo * smoothstep(0.15, 0.9, vV) * (0.7 + 0.3 * ruido(cs * 31.0 + vec2(0.0, vV * 3.0)));
          // aire: pie espumoso (donde la lámina sale del agua revuelta), cordón del borde y canto de los rotos
          float pie = (1.0 - smoothstep(0.0, 0.24, vV)) * (0.72 + 0.28 * ruido(cs * 26.0 + vec2(vV * 9.0, vTau * 4.0)));
          // cordón del borde y la cuenta de agua que se forma en la punta de cada dedo antes de soltarse
          float cordon = smoothstep(0.8, 0.97, vV) * (0.45 + 0.55 * dedo) + smoothstep(0.93, 1.0, vV) * dedo * 0.6;
          float canto = 1.0 - smoothstep(0.0, 0.07, n - rotura - valle * 0.75);
          float aire = clamp(pie * 1.05 + cordon * 0.8 + canto * 0.3, 0.0, 1.0);
          // lo blanco se ilumina por las dos caras (lámina fina); el agua clara refleja el cielo y, a contraluz,
          // deja pasar el sol (las venas, más gruesas, lo concentran)
          vec3 difusa = cieloGota() + sol * (0.35 + 0.65 * abs(dot(N, L)));
          float contraluz = pow(max(dot(-V, L), 0.0), 5.0);
          vec3 col = refl * fres * 1.15 + sol * brillo * (fres + 0.04) + uTinte * cieloGota() * 0.05 * (1.0 - aire)
            + difusa * aire * 0.92 + sol * contraluz * (0.25 + 0.75 * vena) * 0.7;
          float a = clamp(0.04 + 0.08 * vena + fres * 0.85 + aire * 0.9, 0.0, 1.0) * vA;
          gl_FragColor = vec4(col * 0.31830989 * vA, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    const m = new THREE.Mesh(geoCorona, mat);
    m.frustumCulled = false; m.renderOrder = orden; m.layers.set(1); m.visible = false;
    m.userData.cannotReceiveAO = true;
    scene.add(m);
    return m;
  }
  const corona = crearCorona(0, 1, 5);
  const coronaRebote = crearCorona(REBOTE.t, REBOTE.e, 5);
  const vidaRebote = VIDA * Math.sqrt(REBOTE.e);

  /* Cada fotograma: visible solo mientras dura (2,6 s las gotas, 0,6 s la corona y 0,36 s la del rebote); el
     tamaño del píxel a 1 m */
  function actualizar(t) {
    const tau = t - uChap.value.w;
    gotas.visible = tau > 0 && tau < 3.4;
    corona.visible = tau > 0 && tau < VIDA;
    coronaRebote.visible = tau > REBOTE.t && tau < REBOTE.t + vidaRebote;
    if (gotas.visible) {
      const cam = S.camera, alto = S.renderer.domElement.height || 900;
      uPx.value = 2 * Math.tan(cam.fov * Math.PI / 360) / alto;
    }
    return gotas.visible;
  }
  S.chapuzon = { uChap, actualizar, R0, nGotas: N_GOTAS, gotas, corona, coronaRebote, rebote: REBOTE.t, vida: VIDA };
  return S.chapuzon;
}
