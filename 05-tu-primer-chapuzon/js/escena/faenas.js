/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · faenas.js
   Lo que pasa en la obra, ligado al scroll (fase P de 0 a 8; obra.js llama a disponer(P)):
     replanteo   estacas que caen y se clavan a golpes, cordel que se tiende en catenaria entre ellas
                 y el trazo de pintura que se dibuja alrededor del vaso
     excavación  polvo en el frente de la máquina y donde se vacía el cazo (el vaso irregular y la rampa
                 los hace materiales.js)
     gunitado    boquilla con su manguera y el chorro de hormigón proyectado que va tapando la ferralla
     llenado     manguera de jardín con su chorro, que cae al agua (espuma y ondas) mientras el nivel sube
   Las subanimaciones van en una Linea del núcleo (solo dependen de P: se rebobinan solas con el scroll) y
   las partículas se mueven en la GPU con el reloj común (U.uTime): con el reloj congelado, deterministas.
   Código propio.
   ========================================================================== */
import * as THREE from 'three';
import * as N from 'aqf3d';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { C, GLSL_COMUN, clamp, lerp, suave } from './base.js';

const K = N.curvas;
/* n golpes de maza: cada uno baja rápido al principio de su tramo y luego descansa */
const golpes = (n) => (x) => { x = clamp(x, 0, 1); if (x >= 1) return 1; const k = Math.floor(x * n), f = x * n - k; return (k + Math.sqrt(Math.min(1, f * 3.5))) / n; };

/* Luz de las partículas: la del cielo (entorno a baja resolución) más la del sol, como una superficie
   mate vista de frente. Tono y espacio de color al final (sin posproceso, nivel 1). */
const GLSL_LUZ_PART = /* glsl */`
uniform samplerCube uEntorno; uniform vec3 uSol, uSolCol;
vec3 luzParticula(float sol) {
  vec3 irr = textureLod(uEntorno, vec3(0.0, 1.0, 0.0), 5.0).rgb * 3.14159265;
  return (irr * 0.85 + uSolCol * max(uSol.y, 0.0) * sol) * 0.31830989;
}`;

export function crearFaenas(S) {
  const { scene, mat, U, std } = S;
  const nivel = S.nivel;
  const lin = new N.Linea();
  /* ------------------------------------------------------------- replanteo */
  // 8 estacas (esquinas y centros de lado, 25 cm por fuera del vaso): caen y se clavan con tres golpes
  for (let i = 0; i < 8; i++) {
    lin.tramo('estaca' + i, 0.03 + i * 0.045, 0.085 + i * 0.045, K.entradaCuad);
    lin.tramo('clavo' + i, 0.085 + i * 0.045, 0.2 + i * 0.045, golpes(3));
  }
  // cordel: cada lado se tiende de estaca a estaca; luego el trazo de pintura da la vuelta al vaso
  for (let k = 0; k < 4; k++) lin.tramo('cordel' + k, 0.42 + k * 0.07, 0.5 + k * 0.07, K.entradaSalidaCuad);
  lin.tramo('trazo', 0.72, 0.98, K.lineal);
  lin.tramo('quitar', 1.0, 1.22, K.suave);
  // polvo: arranca con la excavación y se posa al terminarla; la gunita levanta su propia nube
  lin.tramo('polvo', 1.0, 1.1, K.suave).tramo('polvo', 1.86, 2.0, K.suave, 1, 0);
  lin.tramo('gunita', 3.04, 3.12, K.suave).tramo('gunita', 3.86, 3.95, K.suave, 1, 0);
  lin.tramo('manguera', 5.95, 6.1, K.suave).tramo('manguera', 6.9, 7.0, K.suave, 1, 0);
  lin.tramo('chorro', 6.02, 6.08, K.suave).tramo('chorro', 6.86, 6.93, K.suave, 1, 0);
  lin.tramo('turbio', 6.05, 6.25, K.suave).tramo('turbio', 6.5, 6.95, K.salidaCuad, 1, 0);
  S.lineaObra = lin;

  const geoEstaca = new THREE.BoxGeometry(0.045, 0.62, 0.045, 1, 5, 1);
  (function () {   // punta de 12 cm: la fila de abajo se cierra en un punto
    const p = geoEstaca.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.3) { p.setX(i, 0); p.setZ(i, 0); }
    p.needsUpdate = true; geoEstaca.computeVertexNormals();
  })();
  const geoCinta = new THREE.BoxGeometry(0.05, 0.05, 0.05);
  const matCinta = std({ color: '#FF5A36', roughness: 0.55 });
  const estacas = [];
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group();
    const e = new THREE.Mesh(geoEstaca, mat.estaca); e.castShadow = true; e.receiveShadow = true;
    const c = new THREE.Mesh(geoCinta, matCinta); c.position.y = 0.26; c.castShadow = true;
    g.add(e, c); g.visible = false; scene.add(g); estacas.push(g);
  }
  // cordel en catenaria (parábola, 1,5 cm de flecha por cada 4 m): líneas de grosor constante en pantalla
  // (un hilo de 3 mm a 10 m mediría medio píxel y parpadearía)
  const SEG = 24;
  const geoCordel = new LineSegmentsGeometry();
  geoCordel.setPositions(new Float32Array(4 * SEG * 6));
  const matCordel = new LineMaterial({ color: 0xffc83d, linewidth: 2, worldUnits: false });
  const cordel = new LineSegments2(geoCordel, matCordel);
  cordel.frustumCulled = false; cordel.visible = false; scene.add(cordel);
  const colCordel = new THREE.Color('#FFC83D');
  // trazo de pintura: tira de 16 cm alrededor del vaso con la línea de 5 cm, bordes de spray y motas
  const matTrazo = std({ color: '#F7F5EE', roughness: 0.85 });
  matTrazo.polygonOffset = true; matTrazo.polygonOffsetFactor = -2; matTrazo.polygonOffsetUnits = -2;
  const uTrazo = { value: 0 }, uPer = { value: 24 };
  matTrazo.onBeforeCompile = function (sh) {
    sh.uniforms.uTrazo = uTrazo; sh.uniforms.uPer = uPer;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aTrazo; varying vec2 vTrazo; varying vec3 vPosT;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTrazo = aTrazo; vPosT = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTrazo, uPer; varying vec2 vTrazo; varying vec3 vPosT;\n' + GLSL_COMUN)
      .replace('#include <clipping_planes_fragment>', ['#include <clipping_planes_fragment>',
        '{ if (vTrazo.x > uTrazo) discard;',
        '  float n = ruido(vec2(vTrazo.x * uPer * 7.0, 0.5)), a = abs(vTrazo.y);',
        '  float linea = 1.0 - smoothstep(0.24 + 0.08 * n, 0.34 + 0.1 * n, a);',
        '  float motas = step(0.78 + 0.2 * a, azar(floor(vPosT.xz / 0.009)));',
        '  if (max(linea, motas) < 0.5) discard; }'].join('\n'));
  };
  matTrazo.customProgramCacheKey = () => 'aqf-trazo';
  const geoTrazo = new THREE.BufferGeometry();
  const trazo = new THREE.Mesh(geoTrazo, matTrazo);
  trazo.receiveShadow = true; trazo.visible = false; trazo.frustumCulled = false; scene.add(trazo);
  let claveTrazo = '';
  function construirTrazo(x0, z0, x1, z1) {
    const g = 0.06, A = 0.08, pts = [[x0 - g, z0 - g], [x1 + g, z0 - g], [x1 + g, z1 + g], [x0 - g, z1 + g], [x0 - g, z0 - g]];
    const per = 2 * (x1 - x0 + z1 - z0 + 4 * g), pos = [], at = [], idx = [];
    let s = 0;
    for (let l = 0; l < 4; l++) {
      const a = pts[l], b = pts[l + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.ceil(len / 0.12));
      const tx = (b[0] - a[0]) / len, tz = (b[1] - a[1]) / len, nx = tz, nz = -tx;   // normal hacia fuera (vuelta horaria vista desde arriba)
      for (let i = 0; i <= n; i++) {
        const u = i / n, x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u, o = pos.length / 3;
        pos.push(x - nx * A, -0.011, z - nz * A, x + nx * A, -0.011, z + nz * A);
        at.push((s + len * u) / per, -1, (s + len * u) / per, 1);
        if (i < n) idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
      }
      s += len;
    }
    geoTrazo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geoTrazo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v, i) => (i % 3 === 1 ? 1 : 0)), 3));
    geoTrazo.setAttribute('aTrazo', new THREE.Float32BufferAttribute(at, 2));
    geoTrazo.setIndex(idx);
    geoTrazo.computeBoundingSphere();
    uPer.value = per;
  }

  /* ------------------------------------------------- partículas (polvo, niebla de gunita) */
  // cuadrados orientados a la cámara, instanciados; cada uno con su semilla y su vida en la GPU
  const nPolvo = [0, 22, 44, 64][nivel] || 0;
  function crearPolvo(n, color, opciones) {
    const geo = new THREE.InstancedBufferGeometry();
    const q = new THREE.PlaneGeometry(2, 2);
    geo.index = q.index; geo.attributes.position = q.attributes.position;
    const sem = new Float32Array(n); for (let i = 0; i < n; i++) sem[i] = i + 1;
    geo.setAttribute('aSem', new THREE.InstancedBufferAttribute(sem, 1));
    geo.instanceCount = n;
    const u = {
      uTime: U.uTime, uEntorno: U.uEntorno, uSol: U.uSol, uSolCol: U.uSolCol,
      uFuerza: { value: 0 }, uEmisor: { value: new THREE.Vector3() }, uMonton: { value: new THREE.Vector3() }, uAncho: { value: new THREE.Vector2(1, 1) },
      uCol: { value: C(color) }, uVida: { value: opciones.vida }, uTam: { value: opciones.tam }, uSube: { value: opciones.sube }, uAlfa: { value: opciones.alfa }
    };
    const m = new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        attribute float aSem; uniform float uTime, uFuerza, uVida, uTam, uSube, uAlfa; uniform vec3 uEmisor, uMonton; uniform vec2 uAncho;
        varying vec2 vQ; varying float vA;
        ${GLSL_COMUN}
        void main() {
          float h1 = azar(aSem * 1.37 + 0.11), h2 = azar(aSem * 2.71 + 0.23), h3 = azar(aSem * 4.13 + 0.37), h4 = azar(aSem * 5.93 + 0.41);
          float vida = uVida * (0.75 + 0.5 * h1);
          float edad = fract(uTime / vida + h2);
          bool monton = h3 < 0.3;
          vec3 base = monton ? uMonton + vec3((h4 - 0.5) * 1.0, 0.1, (h1 - 0.5) * 0.9) : uEmisor + vec3((h4 - 0.5) * uAncho.x, 0.0, (h1 - 0.5) * uAncho.y);
          vec3 c = base + vec3(0.5, 0.0, 0.22) * edad * 2.6 + vec3(0.0, edad * uSube * (0.6 + h3), 0.0);
          float tam = uTam * (0.3 + 1.2 * edad) * (0.7 + 0.6 * h2);
          vA = uFuerza * sin(3.14159 * edad) * uAlfa * (0.6 + 0.8 * h4);
          vec4 mv = viewMatrix * vec4(c, 1.0);
          float g = h1 * 6.283; mat2 rot = mat2(cos(g), sin(g), -sin(g), cos(g));
          mv.xy += rot * position.xy * tam;
          vQ = position.xy;
          gl_Position = vA > 0.002 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uCol; varying vec2 vQ; varying float vA;
        ${GLSL_COMUN}
        ${GLSL_LUZ_PART}
        void main() {
          float r = length(vQ);
          float n = ruido(vQ * 2.2 + 5.0) * 0.6 + ruido(vQ * 5.1 + 9.0) * 0.4;
          float a = (1.0 - smoothstep(0.25, 1.0, r)) * (0.55 + 0.6 * n) * vA;
          if (a < 0.004) discard;
          gl_FragColor = vec4(uCol * luzParticula(0.85), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    const malla = new THREE.Mesh(geo, m);
    malla.frustumCulled = false; malla.renderOrder = 6; malla.visible = false;
    scene.add(malla);
    return { malla, u };
  }
  // sin polvo en la excavación: sin máquina a la vista, salía de la nada (revisión de la ronda 2)
  const polvo = null;
  const niebla = nPolvo ? crearPolvo(Math.ceil(nPolvo * 0.6), '#A3A099', { vida: 3.2, tam: 0.34, sube: 0.7, alfa: 0.18 }) : null;

  /* ---------------------------------------------- cuerdas: mangueras de gunita y de jardín */
  function crearCuerda(n, radio, material) {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
    const malla = new THREE.InstancedMesh(geo, material, n);
    malla.castShadow = true; malla.receiveShadow = true; malla.frustumCulled = false; malla.count = 0; malla.visible = false;
    malla.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(malla);
    const q = new THREE.Quaternion(), s = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), M = new THREE.Matrix4(), Y = new THREE.Vector3(0, 1, 0);
    return {
      malla,
      poner(pts) {
        const k = Math.min(pts.length - 1, n);
        for (let i = 0; i < k; i++) {
          d.subVectors(pts[i + 1], pts[i]); const l = d.length();
          if (l < 1e-5) { M.makeScale(0, 0, 0); malla.setMatrixAt(i, M); continue; }
          q.setFromUnitVectors(Y, d.divideScalar(l)); c.addVectors(pts[i], pts[i + 1]).multiplyScalar(0.5);
          malla.setMatrixAt(i, M.compose(c, q, s.set(radio, l + radio * 1.2, radio)));
        }
        malla.count = k; malla.instanceMatrix.needsUpdate = true;
      }
    };
  }
  /* Curva de una manguera: de a a b con la catenaria aproximada por una parábola de flecha f */
  function curvaManguera(pts, a, b, f, n) {
    for (let i = 0; i <= n; i++) {
      const u = i / n, p = pts[pts.length] = new THREE.Vector3().lerpVectors(a, b, u);
      p.y -= 4 * f * u * (1 - u);
    }
    return pts;
  }

  /* ------------------------------------------------------------------- gunitado */
  const matGoma = std({ color: '#1E2326', roughness: 0.55 });
  const mangueraG = crearCuerda(40, 0.032, matGoma);
  const boquilla = new THREE.Group();
  (function () {
    const tubo = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.034, 0.55, 12), mat.acero);
    tubo.rotation.x = Math.PI / 2; tubo.position.z = 0.27;   // a lo largo de +z: lookAt la apunta
    const anillo = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 8, 16), matGoma); anillo.position.z = 0.42;
    const llave = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.03), S.mat.oscuro || matGoma); llave.position.set(0, 0.05, 0.12);
    [tubo, anillo, llave].forEach((m) => { m.castShadow = true; boquilla.add(m); });
  })();
  boquilla.visible = false; scene.add(boquilla);
  // soporte de la lanza (no hay personas en la escena: la boquilla no puede ir flotando): trípode de acero en el
  // fondo del vaso, a la altura a la que se gunita a mano
  const pluma = crearCuerda(5, 0.016, mat.acero);
  // chorro de hormigón: granos que vuelan de la boquilla a la pared (estelas cortas, como en una foto a 1/60 s)
  const nGunita = [0, 90, 180, 280][nivel] || 0;
  const uChorroG = { uTime: U.uTime, uEntorno: U.uEntorno, uSol: U.uSol, uSolCol: U.uSolCol, uFuerza: { value: 0 }, uDe: { value: new THREE.Vector3() }, uA: { value: new THREE.Vector3() } };
  let chorroG = null;
  if (nGunita) {
    const geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2);
    geo.index = q.index; geo.attributes.position = q.attributes.position;
    const sem = new Float32Array(nGunita); for (let i = 0; i < nGunita; i++) sem[i] = i + 1;
    geo.setAttribute('aSem', new THREE.InstancedBufferAttribute(sem, 1)); geo.instanceCount = nGunita;
    chorroG = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: uChorroG, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        attribute float aSem; uniform float uTime, uFuerza; uniform vec3 uDe, uA; varying vec2 vQ; varying float vA;
        ${GLSL_COMUN}
        void main() {
          float h1 = azar(aSem * 1.31 + 0.7), h2 = azar(aSem * 2.17 + 0.3), h3 = azar(aSem * 3.73 + 0.9), h4 = azar(aSem * 4.91 + 0.1);
          float s = fract(uTime * 2.4 + h1);
          vec3 d = uA - uDe; float L = length(d); vec3 f = d / L;
          vec3 r = normalize(cross(f, vec3(0.0, 1.0, 0.0))), u = cross(r, f);
          vec2 abre = (vec2(h2, h3) - 0.5) * (0.06 + 0.5 * s);   // cono que se abre
          vec3 c = uDe + f * (L * s) + (r * abre.x + u * abre.y) * L * 0.45 - vec3(0.0, 0.25 * s * s, 0.0);
          vec4 mv = viewMatrix * vec4(c, 1.0);
          vec3 fv = normalize((viewMatrix * vec4(f, 0.0)).xyz);
          vec2 eje = normalize(fv.xy + 1e-4), lado = vec2(-eje.y, eje.x);
          float tam = 0.012 + 0.016 * h4;
          mv.xy += lado * position.x * tam + eje * position.y * (tam + 0.07 * (1.0 - s * 0.6));
          vQ = position.xy; vA = uFuerza * smoothstep(0.0, 0.08, s) * (1.0 - smoothstep(0.9, 1.0, s));
          gl_Position = vA > 0.002 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vQ; varying float vA;
        ${GLSL_LUZ_PART}
        void main() {
          float a = (1.0 - smoothstep(0.5, 1.0, length(vQ))) * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vec3(0.42, 0.41, 0.39) * luzParticula(1.0), a * 0.9);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }));
    chorroG.frustumCulled = false; chorroG.renderOrder = 6; chorroG.visible = false;
    scene.add(chorroG);
  }

  /* -------------------------------------------------------------------- llenado */
  const matJardin = std({ color: '#3E7F45', roughness: 0.42 });
  const mangueraJ = crearCuerda(36, 0.014, matJardin);
  // chorro de la manguera: tubo cuyo eje (una parábola hasta la lámina) se calcula en el vértice
  const uChorro = {
    uTime: U.uTime, uEntorno: U.uEntorno, uSol: U.uSol, uSolCol: U.uSolCol,
    uP0: { value: new THREE.Vector3() }, uV0: { value: new THREE.Vector3() }, uYfin: { value: -1 }, uFuerza: { value: 0 }
  };
  const geoChorro = new THREE.CylinderGeometry(1, 1, 1, 8, 24, true);
  geoChorro.translate(0, 0.5, 0);   // y de 0 a 1: el parámetro a lo largo del chorro
  const chorro = new THREE.Mesh(geoChorro, new THREE.ShaderMaterial({
    uniforms: uChorro, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      uniform vec3 uP0, uV0; uniform float uYfin; varying float vS; varying vec3 vN, vPos;
      void main() {
        float s = position.y;
        // tiempo de vuelo hasta la lámina: p0.y + v.y t - g t²/2 = yfin
        float g = 9.81, tf = (uV0.y + sqrt(max(uV0.y * uV0.y + 2.0 * g * (uP0.y - uYfin), 0.0))) / g;
        float t = s * tf;
        vec3 c = uP0 + uV0 * t - vec3(0.0, 0.5 * g * t * t, 0.0);
        vec3 tg = normalize(uV0 - vec3(0.0, g * t, 0.0));
        vec3 r = normalize(cross(tg, vec3(0.0, 0.0, 1.0) + vec3(0.01, 0.0, 0.0))), b = cross(tg, r);
        float rad = 0.008 + 0.006 * s;
        vec3 n = r * position.x + b * position.z;
        vec3 w = c + n * rad;
        vS = s; vN = n; vPos = w;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uFuerza; varying float vS; varying vec3 vN, vPos;
      ${GLSL_COMUN}
      ${GLSL_LUZ_PART}
      void main() {
        vec3 V = normalize(cameraPosition - vPos);
        float fr = pow(1.0 - abs(dot(normalize(vN), V)), 2.0);
        float hilo = ruido(vec2(vS * 40.0 - uTime * 9.0, atan(vN.z, vN.x) * 2.0));
        vec3 col = mix(vec3(0.62, 0.86, 0.9), vec3(1.0), 0.35 + 0.5 * hilo) * luzParticula(0.9) * (0.7 + 0.6 * fr);
        float a = (0.45 + 0.45 * fr + 0.2 * hilo) * uFuerza * smoothstep(0.0, 0.03, vS);
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.95));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  chorro.frustumCulled = false; chorro.renderOrder = 4; chorro.visible = false; chorro.layers.set(1);
  scene.add(chorro);
  S.chorroLlenado = { x: 0, z: 0, fuerza: 0 };

  /* -------------------------------------------------------------------- disposición */
  const pts = [], tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
  function disponer(P, m) {
    const v = lin.valores(P, valores);
    const { x0, x1, z0, z1, cz, L, W, D } = m;
    /* replanteo */
    const fuera = 0.25, esq = [[x0 - fuera, z0 - fuera], [0, z0 - fuera], [x1 + fuera, z0 - fuera], [x1 + fuera, cz], [x1 + fuera, z1 + fuera], [0, z1 + fuera], [x0 - fuera, z1 + fuera], [x0 - fuera, cz]];
    const quitar = v.quitar, enReplanteo = P < 1.25;
    estacas.forEach((g, i) => {
      const cae = v['estaca' + i], clavo = v['clavo' + i];
      g.visible = enReplanteo && cae > 0.001 && quitar < 0.999;
      if (!g.visible) return;
      // la punta toca el suelo al caer (cima a 0,52 m) y tres golpes la clavan 10 cm
      const y = 0.52 - 0.31 + (1 - cae) * 0.7 - clavo * 0.1 + quitar * 0.9;
      g.position.set(esq[i][0], y, esq[i][1]);
      g.rotation.set((1 - cae) * 0.25 + quitar * 0.4, i * 0.7, (1 - cae) * -0.15);
    });
    cordel.visible = enReplanteo && v.cordel0 > 0.001 && quitar < 0.6;
    if (cordel.visible) {
      const arr = geoCordel.attributes.instanceStart.data.array;
      const y0 = 0.3 - 0.0, lados = [[0, 2], [2, 4], [4, 6], [6, 0]];
      let n = 0;
      for (let k = 0; k < 4; k++) {
        const s = v['cordel' + k] * (1 - quitar); if (s <= 0) continue;
        const a = esq[lados[k][0]], b = esq[lados[k][1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const flecha = 0.015 * (len / 4) * (len / 4) * s;   // tenso al final; la flecha crece con el vano
        const hasta = s * SEG;
        for (let i = 0; i < Math.ceil(hasta); i++) {
          const u0 = i / SEG, u1 = Math.min(i + 1, hasta) / SEG;
          const ya = y0 - 4 * flecha * u0 * (1 - u0) - (1 - s) * 0.25 * u0, yb = y0 - 4 * flecha * u1 * (1 - u1) - (1 - s) * 0.25 * u1;
          arr.set([a[0] + (b[0] - a[0]) * u0, ya, a[1] + (b[1] - a[1]) * u0, a[0] + (b[0] - a[0]) * u1, yb, a[1] + (b[1] - a[1]) * u1], n * 6);
          n++;
        }
      }
      geoCordel.attributes.instanceStart.data.needsUpdate = true;
      geoCordel.instanceCount = n;
    }
    const claveT = [x0, z0, x1, z1].map((x) => x.toFixed(3)).join();
    if (claveT !== claveTrazo) { claveTrazo = claveT; construirTrazo(x0, z0, x1, z1); }
    trazo.visible = P < 1.35 && v.trazo > 0.001;
    uTrazo.value = v.trazo;

    /* excavación: polvo en el frente (el mismo de materiales.js: kE = 0,5) y en el montón */
    const exc = S.matVaso.uniforms.uExc.value;
    if (polvo) {
      polvo.malla.visible = v.polvo > 0.003 && P > 1 && P < 2.05;
      polvo.u.uFuerza.value = v.polvo;
      const xf = clamp(x0 + L * (exc * 1.35 - 0.175), x0 + 0.4, x1 - 0.4);
      polvo.u.uEmisor.value.set(xf, -Math.min(D, 1.2) * 0.6, cz);
      polvo.u.uAncho.value.set(1.6, W * 0.9);
      polvo.u.uMonton.value.copy(m.monton);
    }

    /* gunitado: la boquilla sigue al frente (el de materiales.js), apunta a la pared del fondo y barre de arriba abajo */
    const hayG = v.gunita > 0.003 && P > 3 && P < 4;
    boquilla.visible = mangueraG.malla.visible = pluma.malla.visible = hayG;
    if (chorroG) chorroG.visible = hayG;
    if (niebla) niebla.malla.visible = hayG;
    if (hayG) {
      const frente = S.matVaso.uniforms.uHorm.value * 1.2 - 0.1;
      const xf = clamp(x0 + L * (frente - 0.04), x0 + 0.3, x1 - 0.3);
      const t = U.uTime.value, barrido = 0.5 + 0.5 * Math.sin(t * 1.7);
      const prof = Math.min(D, 2.2);
      tmpA.set(xf + 0.15 * Math.sin(t * 0.9), -0.15 - (prof - 0.3) * barrido, z1 - 0.02);   // a la pared del fondo
      tmpB.set(xf - 0.45, -prof + 1.3 - 0.25 * barrido, z1 - 1.45);                         // la boquilla, a 1,4 m y en el vaso
      boquilla.position.copy(tmpB); boquilla.lookAt(tmpA);
      const punta = tmpB.clone().add(tmpA.clone().sub(tmpB).normalize().multiplyScalar(0.55));
      uChorroG.uDe.value.copy(punta); uChorroG.uA.value.copy(tmpA); uChorroG.uFuerza.value = v.gunita;
      // trípode: tres patas desde una abrazadera bajo la lanza hasta el fondo
      const culata = tmpB.clone().add(tmpA.clone().sub(tmpB).normalize().multiplyScalar(-0.02));
      const abraz = tmpB.clone().add(tmpA.clone().sub(tmpB).normalize().multiplyScalar(0.2)).add(new THREE.Vector3(0, -0.05, 0));
      const suelo = -prof + 0.01;
      pts.length = 0;
      pts.push(new THREE.Vector3(abraz.x - 0.42, suelo, abraz.z - 0.3), abraz, new THREE.Vector3(abraz.x + 0.42, suelo, abraz.z - 0.3), abraz,
        new THREE.Vector3(abraz.x, suelo, abraz.z + 0.45), abraz);
      pluma.poner(pts);
      // manguera: de la culata por el fondo del vaso, sube por el talud cercano y por el suelo hasta la bomba
      pts.length = 0;
      curvaManguera(pts, culata, tmpA.set(xf - 0.9, suelo + 0.04, z0 + 0.6), 0.0, 8);
      pts.pop(); curvaManguera(pts, tmpA.clone(), tmpB.set(xf - 1.1, 0.12, z0 - 0.05), -0.08, 8);
      pts.pop(); curvaManguera(pts, tmpB.clone(), tmpA.set(xf - 2.6, 0.035, z0 - 1.6), 0.08, 8);
      pts.pop(); curvaManguera(pts, tmpA.clone(), tmpB.set(x1 + 4.5, 0.035, z0 - 2.6), 0.0, 10);
      mangueraG.poner(pts);
      if (niebla) {
        niebla.u.uFuerza.value = v.gunita;
        niebla.u.uEmisor.value.set(xf, -0.4 - (prof - 0.3) * barrido, z1 - 0.35);
        niebla.u.uAncho.value.set(0.7, 0.4);
        niebla.u.uMonton.value.set(xf - 0.6, -prof + 0.2, cz);
      }
    }

    /* llenado: la manguera llega por el lado del solárium, cruza la coronación y echa el agua */
    const hayM = v.manguera > 0.003 && P > 5.9 && P < 7.05;
    mangueraJ.malla.visible = hayM;
    chorro.visible = hayM && v.chorro > 0.003;
    uChorro.uFuerza.value = v.chorro;
    S.chorroLlenado.fuerza = chorro.visible ? v.chorro : 0;
    if (hayM) {
      const xb = x0 + Math.min(1.4, L * 0.2);
      const boca = tmpA.set(xb, 0.06, z0 + 0.06);
      pts.length = 0;
      curvaManguera(pts, new THREE.Vector3(x0 - 4.8, 0.016, z0 - 2.4), new THREE.Vector3(x0 - 1.2, 0.016, z0 - 0.9), 0, 10);
      pts.pop(); curvaManguera(pts, new THREE.Vector3(x0 - 1.2, 0.016, z0 - 0.9), new THREE.Vector3(xb - 0.3, 0.02, z0 - 0.45), 0, 8);
      pts.pop(); curvaManguera(pts, new THREE.Vector3(xb - 0.3, 0.02, z0 - 0.45), new THREE.Vector3(xb - 0.05, 0.07, z0 - 0.12), -0.02, 6);
      pts.pop(); curvaManguera(pts, new THREE.Vector3(xb - 0.05, 0.07, z0 - 0.12), boca.clone(), 0, 3);
      mangueraJ.poner(pts);
      uChorro.uP0.value.copy(boca);
      uChorro.uV0.value.set(0.05, 0.35, 1.25);
      uChorro.uYfin.value = m.nivelAgua;
      // dónde cae: el mismo tiro parabólico
      const g = 9.81, vy = 0.35, tf = (vy + Math.sqrt(vy * vy + 2 * g * Math.max(boca.y - m.nivelAgua, 0))) / g;
      S.chorroLlenado.x = boca.x + 0.05 * tf; S.chorroLlenado.z = boca.z + 1.25 * tf;
    }
    S.turbidez = v.turbio;
  }
  const valores = {};
  /* Cada fotograma: grosor del cordel en píxeles del lienzo y su color con la exposición de la escena */
  const tam = new THREE.Vector2();
  function actualizar() {
    if (cordel.visible) {
      S.renderer.getDrawingBufferSize(tam);
      matCordel.resolution.copy(tam);
      matCordel.linewidth = 1.7 * S.renderer.getPixelRatio();
      matCordel.color.copy(colCordel).multiplyScalar(0.8 / Math.max(S.renderer.toneMappingExposure, 0.05));
    }
  }
  S.faenas = { disponer, actualizar, linea: lin };
}
