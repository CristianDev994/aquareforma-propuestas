/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · chapuzon.js
   El chapuzón del flotador: corona de agua (lámina fina que sube, se abre en tulipa y se rompe en ligamentos),
   gotas de la corona, rocío rasante y chorro central (el agua que el toro encierra al caer sale por el agujero).
   Todo se calcula en la GPU a partir del instante del impacto (uChap.w, en el reloj de la escena): con el
   reloj congelado (?t=, ?chapuzon=) es determinista y con movimiento reducido queda quieto, como una foto.
   La espuma que se abre en anillo y el pulso de las cáusticas van en optica.js (mismo uniforme uChap).
   Agua clara: la lámina y las gotas se pintan con alfa premultiplicado. Lo que dejan pasar del fondo es
   1 − Fresnel (Schlick, n = 1,33) y lo que suman es el cielo reflejado, el destello del sol y la espuma:
   nada de «leche» uniforme. Código propio. Balística de gotas (p = p0 + v t + ½ g t²), tamaños con
   distribución exponencial (muchas pequeñas y pocas grandes) y estela por exposición: física de manual.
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
  const N_GOTAS = [300, 300, 1000, 3000][nivel] || 300;
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  const sem = new Float32Array(N_GOTAS);
  for (let i = 0; i < N_GOTAS; i++) sem[i] = i + 1;
  geo.setAttribute('aSem', new THREE.InstancedBufferAttribute(sem, 1));
  geo.instanceCount = N_GOTAS;
  const matGotas = new THREE.ShaderMaterial({
    uniforms: { uChap, uTime: U.uTime, uEntorno: U.uEntorno, uSol: U.uSol, uSolCol: U.uSolCol, uR0: { value: R0 }, uPx, uTinte: { value: new THREE.Color('#8FD9E0') } },
    // escriben profundidad: la profundidad de campo las ve a su distancia (si no, las emborronaría como
    // al cielo de detrás); el borde muy tenue se descarta para no recortar lo que hay detrás
    transparent: true, depthWrite: true, ...PREMULT,
    vertexShader: /* glsl */`
      attribute float aSem;
      uniform vec4 uChap; uniform float uTime, uR0, uPx; uniform vec3 uSol;
      varying vec2 vQ; varying float vA, vRapida, vDestello, vContraluz;
      ${GLSL_COMUN}
      void main() {
        float tau = uTime - uChap.w;
        float h1 = azar(aSem * 1.37 + 0.11), h2 = azar(aSem * 2.71 + 0.23), h3 = azar(aSem * 4.13 + 0.37);
        float h4 = azar(aSem * 5.93 + 0.41), h5 = azar(aSem * 7.77 + 0.53);
        // tamaño con distribución exponencial (media de unos 5 mm, alguna de 1,5 cm)
        float expo = -log(1.0 - 0.975 * h3);
        // tres familias: corona (62 %), rocío rasante (23 %) y chorro central (15 %)
        float ang = h1 * 6.2831853;
        vec2 dir = vec2(cos(ang), sin(ang));
        float r0, vr, vy, t0, tam;
        if (h5 < 0.62) {
          // gotas que se sueltan de los dedos de la corona: más altas cuanto más tarde se sueltan
          r0 = uR0 * (0.95 + 0.25 * h2); vr = 0.45 + 1.1 * h4; vy = 1.3 + 1.9 * h4 * (0.55 + 0.45 * h2);
          t0 = 0.03 + 0.17 * h2 * h2; tam = 0.0032 + 0.0034 * expo;
        } else if (h5 < 0.85) {
          r0 = uR0 * (0.97 + 0.3 * h2); vr = 1.5 + 2.0 * h4; vy = 0.4 + 1.1 * h4;
          t0 = 0.01 + 0.05 * h2; tam = 0.0022 + 0.0018 * expo;
        } else {
          r0 = 0.07 * h2; vr = 0.04 + 0.28 * h4; vy = 2.4 + 1.7 * h4;
          t0 = 0.17 + 0.14 * h2; tam = 0.004 + 0.004 * expo;
        }
        float t = tau - t0;
        float r = r0 + vr * t;
        vec3 p = vec3(uChap.x + dir.x * r, uChap.y + 0.02 + vy * t - 4.905 * t * t, uChap.z + dir.y * r);
        vec3 vel = vec3(dir.x * vr, vy - 9.81 * t, dir.y * vr);
        float vive = step(0.0, t) * step(uChap.y, p.y) * step(t, 2.6);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        // nunca por debajo de 1,2 px de ancho (a 10 m, una gota de 4 mm es medio píxel y parpadea): si se agranda,
        // se aclara en proporción y la luz que aporta es la misma
        float minimo = 1.2 * uPx * max(-mv.z, 0.05);
        float tamV = max(tam, minimo), cob = tam / tamV;
        // estela de exposición (1/60 s) a lo largo de la velocidad vista en pantalla
        vec3 vv = (viewMatrix * vec4(vel, 0.0)).xyz;
        float sp = length(vv.xy);
        vec2 eje = sp > 1e-4 ? vv.xy / sp : vec2(0.0, 1.0);
        vec2 perp = vec2(eje.y, -eje.x);   // (perp, eje) con determinante +1: el quad no se da la vuelta (cara frontal)
        float largo = tamV + sp * 0.017;
        mv.xy += eje * position.y * largo + perp * position.x * tamV;
        vQ = position.xy * 2.0;
        vRapida = clamp(sp * 0.017 / max(largo, 1e-4), 0.0, 1.0);
        vDestello = h2;   // dónde cae el punto de sol en cada gota (varía un poco con la orientación)
        // a contraluz (mirando hacia el sol) la gota se enciende: la luz que la atraviesa sale concentrada
        vContraluz = pow(max(dot(normalize(p - cameraPosition), normalize(uSol)), 0.0), 6.0);
        vA = vive * (1.0 - smoothstep(1.4, 2.4, t)) * cob * (1.0 - 0.6 * vRapida);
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
        // la gota, una lente llena: por dentro el mundo invertido (arriba el agua turquesa de abajo, abajo el
        // cielo), en el canto el cielo reflejado (Fresnel de una esfera vista de frente) y un punto de sol
        // concentrado; las rápidas (estela) pierden el dibujo y se quedan en un trazo claro
        float nz = sqrt(max(1.0 - r * r, 0.0));
        float fres = fresnelAgua(nz);
        vec3 refr = mix(uTinte * cielo * 0.55, cielo * 1.25, smoothstep(0.35, -0.45, vQ.y));
        float cuerpo = mix(0.26, 0.14, vRapida);
        vec3 col = refr * cuerpo + cielo * fres * 1.3;
        col += sol * 2.6 * vContraluz * (1.0 - smoothstep(0.1, 0.9, r)) * (1.0 - 0.4 * vRapida);
        vec2 cs = vec2(-0.3 + 0.12 * vDestello, 0.36);
        col += sol * 7.0 * (1.0 - smoothstep(0.0, 0.2 + 0.15 * vRapida, length(vQ - cs))) * (1.0 - 0.5 * vRapida);
        col += sol * 0.9 * (1.0 - smoothstep(0.0, 0.2, length(vQ - vec2(0.28, -0.42)))) * (1.0 - vRapida);
        float borde = 1.0 - smoothstep(0.86, 1.0, r);
        float a = (cuerpo + fres * 0.6) * borde * vA;
        if (a < 0.015) discard;   // (escriben profundidad: lo casi transparente no debe tapar lo de detrás)
        gl_FragColor = vec4(col * 0.31830989 * borde * vA, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const gotas = new THREE.Mesh(geo, matGotas);
  gotas.frustumCulled = false; gotas.renderOrder = 4; gotas.layers.set(1); gotas.visible = false;
  gotas.userData.cannotReceiveAO = true;
  scene.add(gotas);

  /* ------------------------------------------------- lámina de la corona */
  // cilindro abierto: sube con el impacto, se abre hacia fuera en tulipa, enrolla un cordón en el borde, se
  // rompe en ligamentos (agujeros que crecen con la edad) y en 0,3 s ya se ha deshecho en gotas
  const VIDA = 0.3;
  const geoCorona = new THREE.CylinderGeometry(1, 1, 1, nivel >= 2 ? 128 : 64, 10, true);
  geoCorona.translate(0, 0.5, 0);
  const matCorona = new THREE.ShaderMaterial({
    uniforms: { uChap, uTime: U.uTime, uEntorno: U.uEntorno, uSol: U.uSol, uSolCol: U.uSolCol, uR0: { value: R0 }, uTinte: { value: new THREE.Color('#7FD3DC') } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, ...PREMULT,
    vertexShader: /* glsl */`
      uniform vec4 uChap; uniform float uTime, uR0;
      varying float vA, vV, vAng, vK;
      varying vec3 vN, vP;
      ${GLSL_COMUN}
      void main() {
        float tau = uTime - uChap.w;
        float k = clamp(tau / ${VIDA.toFixed(2)}, 0.0, 1.0);
        float alto = 0.27 * sin(3.14159265 * pow(k, 0.55)) * (1.0 - 0.2 * k);
        float ang = atan(position.z, position.x);
        float v = position.y;
        // dedos: el borde sube desigual (ruido por ángulo, más menudo según se rompe)
        float dedos = 1.0 + 0.45 * (ruido(vec2(ang * 4.0 + 3.0, 1.7)) - 0.5)
          + 0.4 * smoothstep(0.1, 0.5, k) * (ruido(vec2(ang * 13.0, 5.3)) - 0.5);
        float h = alto * v * mix(1.0, dedos, v * v);
        // tulipa: se abre más cuanto más alto (dr/dh crece con la altura y con la edad)
        float abre = 0.35 + 1.1 * k;
        float rad = uR0 * 1.02 + 0.5 * tau + h * abre * v;
        vec3 p = vec3(uChap.x + cos(ang) * rad, uChap.y + h, uChap.z + sin(ang) * rad);
        // normal de la lámina: hacia fuera, inclinada según la pendiente de la tulipa
        float pend = abre * 2.0 * v;
        vN = normalize(vec3(cos(ang), -pend, sin(ang)));
        vP = p;
        vV = v; vAng = ang; vK = k;
        vA = step(0.0, tau) * smoothstep(0.0, 0.025, tau) * (1.0 - smoothstep(0.6, 1.0, k));
        gl_Position = vA > 0.001 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTinte;
      varying float vA, vV, vAng, vK;
      varying vec3 vN, vP;
      ${GLSL_COMUN}
      ${GLSL_LUZ_GOTA}
      void main() {
        // ligamentos: agujeros de ruido que se abren con la edad, antes arriba que abajo
        float n = ruido(vec2(vAng * 7.0, vV * 2.5 + vK * 3.0)) * 0.62 + ruido(vec2(vAng * 19.0 + 4.0, vV * 6.0 - vK * 5.0)) * 0.38;
        float rotura = smoothstep(0.15, 0.95, vK) * (0.55 + 0.45 * vV);
        if (n < rotura || vA < 0.003) discard;
        vec3 V = normalize(cameraPosition - vP);
        vec3 N = normalize(gl_FrontFacing ? vN : -vN);
        float c = abs(dot(N, V));
        float fres = fresnelAgua(c);
        vec3 sol = uSolCol * max(uSol.y, 0.05);
        vec3 R = reflect(-V, N);
        vec3 refl = cieloDir(R) * fres;
        float brillo = pow(max(dot(R, normalize(uSol)), 0.0), 90.0) * 6.0;
        // cordón del borde (más grueso y con aire) y pie espumoso donde la lámina sale del agua
        float borde = smoothstep(0.8, 0.98, vV);
        float pie = 1.0 - smoothstep(0.0, 0.14, vV);
        float bordeRoto = smoothstep(rotura, rotura + 0.06, n);   // el canto de cada agujero, algo más claro
        vec3 blanco = cieloGota() * 1.05 + sol * 0.55;
        vec3 col = refl + sol * brillo * fres * 4.0 + uTinte * cieloGota() * 0.05
          + blanco * (borde * 0.75 + pie * 0.55 + (1.0 - bordeRoto) * 0.25);
        float a = clamp(0.05 + fres * 0.95 + borde * 0.7 + pie * 0.5 + (1.0 - bordeRoto) * 0.3, 0.0, 1.0) * vA;
        gl_FragColor = vec4(col * 0.31830989 * vA, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const corona = new THREE.Mesh(geoCorona, matCorona);
  corona.frustumCulled = false; corona.renderOrder = 5; corona.layers.set(1); corona.visible = false;
  corona.userData.cannotReceiveAO = true;
  scene.add(corona);

  /* Cada fotograma: visible solo mientras dura (2,6 s las gotas, 0,3 s la corona); el tamaño del píxel a 1 m */
  function actualizar(t) {
    const tau = t - uChap.value.w;
    gotas.visible = tau > 0 && tau < 2.9;
    corona.visible = tau > 0 && tau < VIDA;
    if (gotas.visible) {
      const cam = S.camera, alto = S.renderer.domElement.height || 900;
      uPx.value = 2 * Math.tan(cam.fov * Math.PI / 360) / alto;
    }
    return gotas.visible;
  }
  S.chapuzon = { uChap, actualizar, R0, nGotas: N_GOTAS, gotas, corona };
  return S.chapuzon;
}
