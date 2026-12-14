/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · vegetacion.js
   Palmera canaria (Phoenix) procedural: es lo que más se ve del jardín en la portada (las frondas arriba a
   la derecha y su sombra en el césped), y las cintas de antes la delataban.
   - Tronco curvo con el ensanche de la base y anillos de las hojas cortadas; corteza CC0 (palm_tree_bark,
     Poly Haven) con su relieve; en lo alto, el capitel de bases de hoja, más ancho.
   - Corona de frondas en espiral (ángulo áureo): las jóvenes, arriba y casi verticales; las viejas, abiertas y
     vencidas, más amarillentas. Cada fronda es un raquis que se curva por su peso con los folíolos a los dos
     lados en V, más largos en el centro y cortos (espinas) en la base. La espiral de ángulo áureo es la
     filotaxis de Vogel («A better way to construct the sunflower head», 1979): fórmula publicada, código propio.
   - Folíolos de geometría (pliegue en el nervio y caída en la punta: 4 u 8 triángulos), no tarjetas
     recortadas por alfa: con 3 cm de ancho, una textura recortada se deshace en los mipmaps y centellea.
   - Viento suave en el sombreador: la fronda se mece más cuanto más lejos del tronco y cada folíolo tiembla
     un poco; con movimiento reducido o capturas, quieta (uTime fijo). La sombra es la de la palmera en reposo.
   - Detalle por nivel: 32 frondas y 40 folíolos por lado en escritorio; 22 y 26 en móvil y nivel 1.
   Código propio.
   ========================================================================== */
import * as THREE from 'three';
import { GLSL_FOCOS, U_FOCOS, aleatorio } from './base.js';
import { RELLENO } from './pbr.js';
import { GLSL_BRISA, luzDeHoja } from './follaje.js';

export function crearMaterialesPalmera(S) {
  const { U } = S;
  S.uViento = S.uViento || { value: 1 };
  // tronco: corteza CC0 cuando llega (hasta entonces, el mismo material con texturas de 1 × 1: no recompila)
  const tronco = new THREE.MeshStandardMaterial({ color: '#C9B79C', vertexColors: true, roughness: 1, map: RELLENO.col, normalMap: RELLENO.nor, roughnessMap: RELLENO.arm, aoMap: RELLENO.arm });
  tronco.normalScale.set(1.29, 1.29);
  // ronda 4: de noche, el foco LED que sale del vaso hacia la palmera grande (luces.js, sin SpotLight)
  tronco.onBeforeCompile = function (sh) {
    Object.assign(sh.uniforms, U_FOCOS, { uSol: U.uSol, uSolCol: U.uSolCol });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPosFoco;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPosFoco = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPosFoco; uniform vec3 uSol, uSolCol;\n' + GLSL_FOCOS)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          vec3 nT = normalize(inverseTransformDirection(normal, viewMatrix));
          // Rebote cálido del pavimento que alcanza la parte baja del tronco junto al solárium.
          vec3 rebote = uSolCol * max(uSol.y, 0.0) * vec3(0.29, 0.25, 0.2) / (1.0 + 0.22 * vPosFoco.y);
          reflectedLight.directDiffuse += (luzFocos(vPosFoco, nT) + rebote) * BRDF_Lambert(material.diffuseColor);
        }`);
  };
  tronco.customProgramCacheKey = function () { return 'aqf-palmera-tronco'; };
  const hoja = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76, side: THREE.DoubleSide });
  hoja.onBeforeCompile = function (sh) {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uViento = S.uViento;
    luzDeHoja(sh, S, '1.35');
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aViento;\n' + GLSL_BRISA)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          float t = aViento.x, f = aViento.y;
          float r = brisa(modelMatrix[3].xz);
          // La fronda se comba desde el arranque. Solo vibran los extremos libres de los folíolos.
          float flexion = sin(uTime * 1.65 + f - t * 1.24);
          float alzada = sin(uTime * 1.82 + f * 1.3 - t * 1.52);
          vec2 horizontal = rumboBrisa * (0.076 + 0.025 * flexion) + cruzBrisa * 0.022 * alzada;
          vec3 aire = vec3(horizontal.x, 0.039 * alzada, horizontal.y);
          transformed += (aire * mat3(modelMatrix)) * (r * t * t / max(length(modelMatrix[0].xyz), 0.001));
          float temblor = sin(uTime * 6.5 + f * 13.0 + t * 17.0);
          transformed += objectNormal * (0.005 * temblor * r * aViento.z * aViento.z);
        }`);
  };
  hoja.customProgramCacheKey = function () { return 'aqf-palmera-hoja'; };
  S.texturasPalmera = function () {
    if (!S.conTexturas) return Promise.resolve();
    return S.pbr.cargar('corteza-palmera', S.pbr.res('1k')).then((t) => {
      if (!t) return;
      tronco.map = t.map || RELLENO.col; tronco.normalMap = t.normalMap || RELLENO.nor;
      tronco.roughnessMap = tronco.aoMap = t.armMap || RELLENO.arm;
      tronco.color.set('#FFFFFF');
      S.sombraSucia = true; S.despertar && S.despertar();
    });
  };
  return { tronco, hoja };
}

/* alto: del suelo al capitel (m); curva: desplome de la cabeza (m); semilla: forma de la corona */
export function crearPalmera(S, mats, { alto, curva, semilla, frondas = 32, foliolos = 40 }) {
  const g = new THREE.Group(), r = aleatorio(semilla);

  // Las inserciones de los pecíolos en Phoenix quedan a tresbolillo. Cada losange
  // pasa de la hendidura oscura en el arranque a una superficie de poda oblicua.
  // La geometría da también un contorno irregular al tronco y a su sombra.
  const SEG_R = 16, filas = Math.round(alto / 0.093), porFila = S.calidad.movil || S.nivel < 2 ? 7 : 9;
  const tg = new THREE.BufferGeometry(), posiciones = [], uv = [], colores = [], caras = [];
  const radio = (t) => (alto > 5 ? 0.19 : 0.171) * (1 + 0.51 * Math.exp(-t * alto / 0.32)) *
    (1 - 0.08 * t + 0.036 * Math.sin(t * 13 + semilla) + 0.12 * Math.pow(t, 6));
  const eje = (t) => new THREE.Vector3(curva * t * (1.53 - 0.53 * t), t * alto,
    Math.sin(t * 3.14) * (alto > 5 ? -0.17 : 0.09));
  const rc = aleatorio(semilla + 537);
  function vertice(h, meridiano, saliente, tono) {
    const t = h / filas, fase = (meridiano + h * 0.037) * 2 * Math.PI / porFila;
    // Los nudos de dos cortes colindantes comparten la misma deformación, sin abrir grietas.
    const a = fase + 0.049 * Math.sin(fase * 4 + h * 1.13) + 0.028 * Math.cos(fase * 7 - h * 0.47);
    const rr = radio(t) * (1 + 0.036 * Math.sin(a * 5 + t * 9) + 0.024 * Math.cos(a * 2 + t * 26)) + saliente;
    const c = eje(t);
    const y = c.y + 0.018 * Math.sin(a * 3 + h * 0.4) + 0.021 * Math.sin(a - h * 0.73) + 0.008 * Math.cos(a * 5 + h * 2.71);
    posiciones.push(c.x + Math.sin(a) * rr, y, c.z + Math.cos(a) * rr);
    uv.push(a / (2 * Math.PI) + 0.04 * Math.sin(y * 4.1 + semilla), y / 1.15 + 0.026 * Math.sin(3 * a));
    const fibra = 0.92 + 0.23 * Math.sin(a * 4 - 1.5 * y + semilla);
    colores.push(tono * 1.08 * fibra, tono * (0.32 + 0.68 * fibra), tono * 0.85);
  }
  for (let i = -1; i <= filas + 1; i++) {
    for (let j = 0; j < porFila; j++) {
      const m = j + (i & 1) * 0.5, b = posiciones.length / 3;
      const sal = 0.007 + rc() * 0.019 + Math.max(0, i / filas - 0.63) * 0.047;
      const tono = (0.69 + rc() * 0.62) * Math.min(1, 0.53 + Math.max(0, i) * 0.115);
      vertice(i - 1, m, 0, 0.57 * tono);
      vertice(i, m + 0.5, 0, 0.87 * tono);
      vertice(i + 1, m, 0, 0.52 * tono);
      vertice(i, m - 0.5, 0, 0.8 * tono);
      vertice(i + 0.11 + 0.31 * rc(), m + 0.18 + 0.11 * rc(), sal, 1.37 * tono);
      vertice(i + 0.11 + 0.31 * rc(), m - 0.18 - 0.11 * rc(), sal, 1.24 * tono);
      caras.push(b,b+1,b+4, b,b+4,b+5, b,b+5,b+3, b+1,b+2,b+4, b+2,b+5,b+4, b+2,b+3,b+5);
    }
  }
  // Bajo las frondas quedan los arranques pardos de los pecíolos podados. Se
  // incorporan al tronco para que la silueta de la corona reciba y proyecte sombra.
  const cima = eje(1);
  for (let k = 0; k < 69; k++) {
    const a = k * 2.39996 + semilla, t = k / 69, b = posiciones.length / 3;
    const e = 0.83 + rc() * 0.36, l = (0.23 + Math.sin(t * 2.83) * 0.135) * e;
    const insercion = cima.y + 0.64 * t - 0.08;
    const baseP = (d, lateral, alto, c) => {
      posiciones.push(cima.x + d * Math.cos(a) - lateral * Math.sin(a),
        insercion + alto, cima.z + d * Math.sin(a) + lateral * Math.cos(a));
      uv.push(0.34 + 1.4 * lateral + 0.1 * (k % 4), (insercion + alto) * 1.5);
      colores.push(c * 1.23, c, c * 0.68);
    };
    baseP(0.135, -0.052, -0.078, 0.36);
    baseP(0.135, 0.052, -0.078, 0.36);
    baseP(l, -0.079 * e, 0.082, 1.1);
    baseP(l, 0.079 * e, 0.068, 0.88);
    baseP(l + 0.039, 0, 0.112, 1.91);
    baseP(0.152, 0, 0.17, 0.69);
    caras.push(b,b+2,b+1, b+1,b+2,b+3, b+2,b+4,b+3, b+2,b+5,b+4, b+3,b+4,b+5, b,b+5,b+2, b+1,b+3,b+5);
  }
  tg.setAttribute('position', new THREE.Float32BufferAttribute(posiciones, 3));
  tg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  tg.setAttribute('color', new THREE.Float32BufferAttribute(colores, 3));
  tg.setIndex(caras);
  tg.computeVertexNormals();
  const tronco = new THREE.Mesh(tg, mats.tronco);
  tronco.castShadow = true; tronco.receiveShadow = true;
  g.add(tronco);
  // capitel: las bases de las hojas viejas, cortadas, forman una piña más ancha bajo la corona
  const perfil = [[0.17, 0], [0.27, 0.18], [0.34, 0.42], [0.33, 0.62], [0.25, 0.8], [0.12, 0.93], [0.02, 1.0]].map(([x, y]) => new THREE.Vector2(x, y * 0.95));
  const cap = new THREE.LatheGeometry(perfil, SEG_R);
  const pc = cap.attributes.position, uc = cap.attributes.uv;
  cap.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pc.count * 3).fill(0.87), 3));
  for (let i = 0; i < pc.count; i++) uc.setXY(i, uc.getX(i), uc.getY(i) * 0.95 / 1.3 * 1.6);
  cap.translate(cima.x, cima.y - 0.08, cima.z);
  cap.computeVertexNormals();
  const capitel = new THREE.Mesh(cap, mats.tronco);
  capitel.castShadow = true; capitel.receiveShadow = true;
  g.add(capitel);

  /* ---------- corona */
  const pos = [], col = [], vie = [], idx = [];
  const cBase = new THREE.Color(), cTmp = new THREE.Color();
  const JOVEN = new THREE.Color('#81A54E'), MEDIA = new THREE.Color('#47764C'), VIEJA = new THREE.Color('#607446'), RAQUIS = new THREE.Color('#8F7B48'), SECA = new THREE.Color('#AE8B50');
  const v3 = () => new THREE.Vector3();
  const P = v3(), T = v3(), L = v3(), A = v3(), D = v3(), Q = v3(), tmp = v3();
  function vert(x, y, z, c, t, f, w) { pos.push(x, y, z); col.push(c.r, c.g, c.b); vie.push(t, f, w); return pos.length / 3 - 1; }
  const centro = new THREE.Vector3(cima.x, cima.y + 0.62, cima.z);
  for (let k = 0; k < frondas; k++) {
    const edad = k / (frondas - 1);                       // 0 la más joven (arriba), 1 la más vieja
    const az = k * 2.39996 + (r() - 0.5) * 0.25;
    const elev0 = 1.34 - 1.67 * Math.pow(edad, 0.85) + (r() - 0.5) * 0.32;
    const vence = 0.47 + 1.15 * edad + r() * 0.39;
    const largo = (2.3 + 0.9 * Math.sin(Math.PI * (0.25 + 0.75 * edad)) + r() * 0.35) * (alto > 6 ? 1.05 : 0.95);
    const fase = r() * 6.283;
    cBase.copy(edad < 0.5 ? JOVEN : MEDIA).lerp(edad < 0.5 ? MEDIA : VIEJA, edad < 0.5 ? edad * 2 : (edad - 0.5) * 2);
    cBase.multiplyScalar(0.97 + 0.14 * Math.cos(fase) - 0.13 * edad);
    const ch = Math.cos(az), sh = Math.sin(az);
    // raquis: integra la dirección, que pasa de elev0 a elev0 − vence
    const N = 14, pts = [], tans = [];
    P.set(centro.x + ch * 0.12, centro.y - 0.25 * edad, centro.z + sh * 0.12);
    for (let i = 0; i <= N; i++) {
      const t = i / N, e = elev0 - vence * Math.pow(t, 1.5);
      const gira = 0.14 * t * Math.sin(fase + 2.7 * t);
      T.set(Math.cos(e) * Math.cos(az + gira), Math.sin(e), Math.cos(e) * Math.sin(az + gira));
      pts.push(P.clone()); tans.push(T.clone());
      P.addScaledVector(T, largo / N);
    }
    // tubo del raquis (5 lados), se estrecha hacia la punta
    const base0 = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const t = i / N, rr = 0.032 * (1 - t) + 0.005;
      // El eje lateral de cada hoja es fijo incluso cuando la punta de la fronda pasa de la vertical.
      L.set(-sh, 0, ch); A.crossVectors(L, tans[i]).normalize();
      cTmp.copy(RAQUIS).lerp(cBase, 0.3 + 0.5 * t);
      for (let j = 0; j < 5; j++) {
        const an = (j / 5) * Math.PI * 2;
        tmp.copy(pts[i]).addScaledVector(L, Math.cos(an) * rr).addScaledVector(A, Math.sin(an) * rr);
        vert(tmp.x, tmp.y, tmp.z, cTmp, t, fase, 0);
      }
      if (i < N) for (let j = 0; j < 5; j++) {
        const a0 = base0 + i * 5 + j, a1 = base0 + i * 5 + (j + 1) % 5;
        idx.push(a0, a0 + 5, a1, a1, a0 + 5, a1 + 5);
      }
    }
    // folíolos a los dos lados, de t = 0,12 a la punta
    const seca = r() < 0.25 + 0.5 * edad;   // algunas frondas con puntas secas
    for (let lado = -1; lado <= 1; lado += 2) {
      for (let j = 0; j < foliolos; j++) {
        const s = (j + 0.5 * (lado > 0 ? 1 : 0) + r() * 0.3) / foliolos, t = 0.12 + 0.88 * s;
        const i0 = Math.min(N - 1, Math.floor(t * N)), fr = t * N - i0;
        P.copy(pts[i0]).lerp(pts[i0 + 1], fr); T.copy(tans[i0]).lerp(tans[i0 + 1], fr).normalize();
        const torsion = t * (0.29 * Math.sin(fase * 2 + 5.3 * t) + 0.14 * Math.cos(6.6 * t - fase));
        A.crossVectors(L, T).normalize().applyAxisAngle(T, torsion);
        // Las espinas basales se ensanchan gradualmente al entrar en la parte verde de la fronda.
        const espina = s < 0.1, desarrollo = THREE.MathUtils.smoothstep(s, 0.025, 0.18);
        const lg = (0.1 + (0.46 + r() * 0.2) * desarrollo) * Math.pow(Math.sin(Math.PI * (0.16 + 0.79 * s)), 0.53) * (alto > 5 ? 1 : 0.93);
        const ancho = (0.006 + (0.017 + r() * 0.008) * desarrollo) * (foliolos < 30 ? 1.17 : 1);
        // dirección: hacia delante (40-55°) y hacia arriba en V (20-40°), con desorden de Phoenix
        const adelante = 0.65 + r() * 0.39 + 0.07 * Math.cos(j * 2.2), vee = 0.2 + r() * 0.45 + (r() < 0.3 ? 0.37 : 0);
        D.copy(T).multiplyScalar(Math.cos(adelante)).addScaledVector(L, lado * Math.sin(adelante)).addScaledVector(A, Math.tan(vee) * 0.8).normalize();
        Q.crossVectors(D, A).normalize();        // a lo ancho del folíolo
        const pliegue = A.clone().multiplyScalar(0.55).addScaledVector(D, -0.15).normalize();   // el nervio sube: pliegue en V
        const caida = lg * (0.16 + 0.32 * edad + r() * 0.24);
        cTmp.copy(cBase).multiplyScalar(0.54 + r() * 0.47 + s * 0.53);
        const tipo = seca && s > 0.8 + 0.17 * Math.sin(j * 4.1 + fase) ? SECA : cTmp;
        // 5 vértices: base, bordes al 35 %, nervio al 35 % (más alto) y la punta, que cae
        const b0 = vert(P.x, P.y, P.z, cTmp, t, fase, 0);
        tmp.copy(P).addScaledVector(D, lg * 0.35);
        const yb = -caida * 0.15;
        const b1 = vert(tmp.x + Q.x * ancho, tmp.y + Q.y * ancho + yb, tmp.z + Q.z * ancho, cTmp, t, fase, 0.4);
        const b2 = vert(tmp.x + pliegue.x * ancho * 0.6, tmp.y + pliegue.y * ancho * 0.6 + yb, tmp.z + pliegue.z * ancho * 0.6, cTmp.clone().multiplyScalar(1.12), t, fase, 0.4);
        const b3 = vert(tmp.x - Q.x * ancho, tmp.y - Q.y * ancho + yb, tmp.z - Q.z * ancho, cTmp, t, fase, 0.4);
        tmp.copy(P).addScaledVector(D, lg);
        const b4 = vert(tmp.x, tmp.y - caida, tmp.z, tipo, t, fase, 1);
        idx.push(b0, b1, b2, b0, b2, b3);
        if (foliolos < 30 || espina || lg < 0.35) {
          idx.push(b1, b4, b2, b2, b4, b3);
        } else {
          // La mitad exterior se aplana y se vence bajo su peso. La punta siena
          // de las hojas viejas comienza después de esta articulación.
          const w = ancho * 0.62;
          tmp.copy(P).addScaledVector(D, lg * 0.73).addScaledVector(Q, lado * w * Math.sin(fase + j));
          tmp.y -= caida * 0.46;
          const b5 = vert(tmp.x + Q.x * w, tmp.y + Q.y * w, tmp.z + Q.z * w, cTmp, t, fase, 0.73);
          const b6 = vert(tmp.x + pliegue.x * w * 0.36, tmp.y + pliegue.y * w * 0.36, tmp.z + pliegue.z * w * 0.36, cTmp, t, fase, 0.73);
          const b7 = vert(tmp.x - Q.x * w, tmp.y - Q.y * w, tmp.z - Q.z * w, cTmp, t, fase, 0.73);
          idx.push(b1,b5,b2, b2,b5,b6, b2,b6,b3, b3,b6,b7, b5,b4,b6, b6,b4,b7);
        }
      }
    }
  }
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  hg.setAttribute('aViento', new THREE.Float32BufferAttribute(vie, 3));
  hg.setIndex(idx);
  hg.computeVertexNormals();
  hg.computeBoundingSphere();
  const corona = new THREE.Mesh(hg, mats.hoja);
  corona.castShadow = true; corona.receiveShadow = true;
  g.add(corona);
  g.userData.triangulos = idx.length / 3 + tg.index.count / 3 + cap.index.count / 3;
  return g;
}
