/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · chapuzon.js
   El chapuzón del flotador: corona de agua (lámina que sube y se rompe en dedos), gotas de la corona,
   rocío rasante y chorro central (el agua que el toro encierra al caer sale por el agujero).
   Todo se calcula en la GPU a partir del instante del impacto (uChap.w, en el reloj de la escena): con el
   reloj congelado (?t=, ?chapuzon=) es determinista y con movimiento reducido queda quieto, como una foto.
   La espuma que se abre en anillo y el pulso de las cáusticas van en optica.js (mismo uniforme uChap).
   Código propio. Balística de gotas (p = p0 + v t + ½ g t²) y estela por exposición: física de manual.
   ========================================================================== */
import * as THREE from 'three';
import { GLSL_COMUN } from './base.js';

/* Luz de las gotas: cielo (entorno a baja resolución) y sol; el borde de la gota devuelve más cielo
   (Fresnel) y el sol deja un punto de brillo. Tono y espacio de color al final (sin posproceso, nivel 1). */
const GLSL_LUZ_GOTA = /* glsl */`
uniform samplerCube uEntorno; uniform vec3 uSol, uSolCol;
vec3 cieloGota() { return textureLod(uEntorno, vec3(0.0, 1.0, 0.0), 5.0).rgb * 3.14159265; }
`;

export function crearChapuzon(S) {
  const { scene, U, matAgua } = S;
  const nivel = S.nivel;
  // instante del impacto en w (−100: ninguno), centro en x y z, lámina en y; compartido con optica.js
  const uChap = matAgua.uniforms.uChap;
  const R0 = 0.42;   // radio por el que el toro (0,36 + 0,12 m) toca el agua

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
    uniforms: { uChap, uTime: U.uTime, uEntorno: U.uEntorno, uSol: U.uSol, uSolCol: U.uSolCol, uR0: { value: R0 }, uTinte: { value: new THREE.Color('#BFEFF2') } },
    // escriben profundidad: la profundidad de campo las ve a su distancia (si no, las emborronaría como
    // al cielo de detrás); el borde muy tenue se descarta para no recortar lo que hay detrás
    transparent: true, depthWrite: true,
    vertexShader: /* glsl */`
      attribute float aSem;
      uniform vec4 uChap; uniform float uTime, uR0;
      varying vec2 vQ; varying float vA, vRapida;
      ${GLSL_COMUN}
      void main() {
        float tau = uTime - uChap.w;
        float h1 = azar(aSem * 1.37 + 0.11), h2 = azar(aSem * 2.71 + 0.23), h3 = azar(aSem * 4.13 + 0.37);
        float h4 = azar(aSem * 5.93 + 0.41), h5 = azar(aSem * 7.77 + 0.53);
        // tres familias: corona (62 %), rocío rasante (23 %) y chorro central (15 %)
        float ang = h1 * 6.2831853;
        vec2 dir = vec2(cos(ang), sin(ang));
        float r0, vr, vy, t0, tam;
        if (h5 < 0.62) {
          // gotas que se sueltan de los dedos de la corona: más altas cuanto más tarde se sueltan
          r0 = uR0 * (0.92 + 0.22 * h2); vr = 0.35 + 1.05 * h3; vy = 1.25 + 1.85 * h4 * (0.6 + 0.4 * h3);
          t0 = 0.03 + 0.16 * h2 * h2; tam = 0.006 + 0.013 * h3 * h3;
        } else if (h5 < 0.85) {
          r0 = uR0 * (0.95 + 0.3 * h2); vr = 1.4 + 1.9 * h3; vy = 0.45 + 1.15 * h4;
          t0 = 0.01 + 0.05 * h2; tam = 0.004 + 0.005 * h3;
        } else {
          r0 = 0.07 * h2; vr = 0.04 + 0.28 * h3; vy = 2.4 + 1.7 * h4;
          t0 = 0.17 + 0.14 * h2; tam = 0.008 + 0.013 * h3;
        }
        float t = tau - t0;
        float r = r0 + vr * t;
        vec3 p = vec3(uChap.x + dir.x * r, uChap.y + 0.02 + vy * t - 4.905 * t * t, uChap.z + dir.y * r);
        vec3 vel = vec3(dir.x * vr, vy - 9.81 * t, dir.y * vr);
        float vive = step(0.0, t) * step(uChap.y, p.y) * step(t, 2.6);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        // estela de exposición (1/60 s) a lo largo de la velocidad vista en pantalla
        vec3 vv = (viewMatrix * vec4(vel, 0.0)).xyz;
        float sp = length(vv.xy);
        vec2 eje = sp > 1e-4 ? vv.xy / sp : vec2(0.0, 1.0);
        vec2 perp = vec2(eje.y, -eje.x);   // (perp, eje) con determinante +1: el quad no se da la vuelta (cara frontal)
        float largo = tam + sp * 0.017;
        mv.xy += eje * position.y * largo + perp * position.x * tam;
        vQ = position.xy * 2.0;
        vRapida = clamp(sp * 0.017 / max(largo, 1e-4), 0.0, 1.0);
        vA = vive * (1.0 - smoothstep(1.4, 2.4, t)) * (0.75 + 0.25 * h4);
        gl_Position = vive > 0.5 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTinte;
      varying vec2 vQ; varying float vA, vRapida;
      ${GLSL_LUZ_GOTA}
      void main() {
        float r = length(vQ);
        if (r > 1.0 || vA < 0.01) discard;
        vec3 cielo = cieloGota();
        vec3 sol = uSolCol * max(uSol.y, 0.0);
        // la gota es una lente llena, no una pompa: por el centro se ve el mundo invertido (arriba, el agua
        // turquesa de abajo; abajo, el cielo), el canto oscuro (refracta el suelo y la sombra) y la
        // reflexión del cielo crece hacia el borde (Fresnel de una esfera vista de frente); un punto de sol
        // y un reflejo interno pequeño en el lado opuesto. Las rápidas (estela) se aclaran y difuminan.
        float nz = sqrt(max(1.0 - r * r, 0.0));
        vec3 refr = mix(uTinte * cielo * 1.1, cielo * 1.55, smoothstep(0.35, -0.45, vQ.y));
        float canto = smoothstep(0.7, 0.98, r) * (1.0 - 0.65 * vRapida);
        vec3 col = mix(refr, uTinte * cielo * 0.42, canto * 0.85);
        col += cielo * pow(1.0 - nz, 4.0) * 0.5;
        col += sol * 2.8 * (1.0 - smoothstep(0.0, 0.26, length(vQ - vec2(-0.32, 0.38)))) * (1.0 - 0.55 * vRapida);
        col += sol * 0.45 * (1.0 - smoothstep(0.0, 0.18, length(vQ - vec2(0.3, -0.42)))) * (1.0 - vRapida);
        float a = vA * mix(0.72, 0.52, vRapida) * (1.0 - smoothstep(0.88, 1.0, r));
        if (a < 0.1) discard;
        gl_FragColor = vec4(col * 0.31830989, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const gotas = new THREE.Mesh(geo, matGotas);
  gotas.frustumCulled = false; gotas.renderOrder = 4; gotas.layers.set(1); gotas.visible = false;
  gotas.userData.cannotReceiveAO = true;
  scene.add(gotas);

  /* ------------------------------------------------- lámina de la corona */
  // cilindro abierto: sube con el impacto, se abre hacia fuera y se rompe en dedos por arriba
  const geoCorona = new THREE.CylinderGeometry(1, 1, 1, nivel >= 2 ? 96 : 48, 8, true);
  geoCorona.translate(0, 0.5, 0);
  const matCorona = new THREE.ShaderMaterial({
    uniforms: { uChap, uTime: U.uTime, uEntorno: U.uEntorno, uSol: U.uSol, uSolCol: U.uSolCol, uR0: { value: R0 }, uTinte: { value: new THREE.Color('#9FE3EA') } },
    transparent: true, depthWrite: true, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      uniform vec4 uChap; uniform float uTime, uR0;
      varying float vA, vV, vNV;
      ${GLSL_COMUN}
      void main() {
        float tau = uTime - uChap.w;
        float k = clamp(tau / 0.62, 0.0, 1.0);
        float alto = 0.3 * sin(3.14159265 * pow(k, 0.7)) * (1.0 - 0.3 * k);
        float ang = atan(position.z, position.x);
        float v = position.y;
        // dedos: el borde sube desigual (ruido por ángulo, más menudo según se rompe)
        float dedos = 1.0 + 0.4 * (ruido(vec2(ang * 4.0 + 3.0, 1.7)) - 0.5)
          + 0.3 * smoothstep(0.1, 0.45, k) * (ruido(vec2(ang * 11.0, 5.3)) - 0.5);
        float h = alto * v * mix(1.0, dedos, v * v);
        float rad = uR0 * 1.03 + 0.5 * tau + 0.55 * h * (0.4 + k);
        vec3 p = vec3(uChap.x + cos(ang) * rad, uChap.y + h, uChap.z + sin(ang) * rad);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        vec3 n = normalize(mat3(viewMatrix) * vec3(cos(ang), -0.45, sin(ang)));
        vNV = abs(dot(n, normalize(-mv.xyz)));
        vV = v;
        vA = step(0.0, tau) * (1.0 - smoothstep(0.22, 0.5, tau)) * smoothstep(0.0, 0.03, tau);
        gl_Position = vA > 0.001 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTinte;
      varying float vA, vV, vNV;
      ${GLSL_LUZ_GOTA}
      void main() {
        vec3 cielo = cieloGota();
        vec3 sol = uSolCol * max(uSol.y, 0.0);
        float fres = pow(1.0 - vNV, 3.0);
        // lámina fina: deja ver el agua de detrás y refleja el cielo en el canto; espuma en el borde roto
        float espuma = smoothstep(0.62, 0.98, vV);
        vec3 col = uTinte * cielo * 0.8 + cielo * fres * 1.3 + sol * 0.25 + (cielo * 1.2 + sol * 0.8) * espuma;
        float a = vA * (0.1 + 0.5 * fres + 0.45 * espuma) * (1.0 - smoothstep(0.9, 1.0, vV) * 0.7);
        if (a < 0.03) discard;
        gl_FragColor = vec4(col * 0.31830989, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const corona = new THREE.Mesh(geoCorona, matCorona);
  corona.frustumCulled = false; corona.renderOrder = 5; corona.layers.set(1); corona.visible = false;
  corona.userData.cannotReceiveAO = true;
  scene.add(corona);

  /* Cada fotograma: visible solo mientras dura (2,6 s las gotas, 0,6 s la corona) */
  function actualizar(t) {
    const tau = t - uChap.value.w;
    gotas.visible = tau > 0 && tau < 2.9;
    corona.visible = tau > 0 && tau < 0.62;
    return gotas.visible;
  }
  S.chapuzon = { uChap, actualizar, R0, nGotas: N_GOTAS, gotas, corona };
  return S.chapuzon;
}
