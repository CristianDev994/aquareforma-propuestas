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
   - Folíolos de geometría (cometa plegada por el nervio y caída en la punta: 4 triángulos), no tarjetas
     recortadas por alfa: con 3 cm de ancho, una textura recortada se deshace en los mipmaps y centellea.
   - Viento suave en el sombreador: la fronda se mece más cuanto más lejos del tronco y cada folíolo tiembla
     un poco; con movimiento reducido o capturas, quieta (uTime fijo). La sombra es la de la palmera en reposo.
   - Detalle por nivel: 26 frondas y 40 folíolos por lado en escritorio; 18 y 26 en móvil y nivel 1.
   Código propio.
   ========================================================================== */
import * as THREE from 'three';
import { GLSL_FOCOS, U_FOCOS, aleatorio } from './base.js';
import { RELLENO } from './pbr.js';

export function crearMaterialesPalmera(S) {
  const { U } = S;
  S.uViento = S.uViento || { value: 1 };
  // tronco: corteza CC0 cuando llega (hasta entonces, el mismo material con texturas de 1 × 1: no recompila)
  const tronco = new THREE.MeshStandardMaterial({ color: '#C9B79C', roughness: 1, map: RELLENO.col, normalMap: RELLENO.nor, roughnessMap: RELLENO.arm, aoMap: RELLENO.arm });
  tronco.normalScale.set(1.4, 1.4);
  // ronda 4: de noche, el foco LED que sale del vaso hacia la palmera grande (luces.js, sin SpotLight)
  tronco.onBeforeCompile = function (sh) {
    Object.assign(sh.uniforms, U_FOCOS);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPosFoco;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPosFoco = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPosFoco;\n' + GLSL_FOCOS)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse += luzFocos(vPosFoco, normalize(inverseTransformDirection(normal, viewMatrix))) * BRDF_Lambert(material.diffuseColor);');
  };
  tronco.customProgramCacheKey = function () { return 'aqf-palmera-tronco'; };
  const hoja = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
  hoja.onBeforeCompile = function (sh) {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uViento = S.uViento;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aViento; uniform float uTime, uViento;')
      .replace('#include <begin_vertex>', ['#include <begin_vertex>',
        '{ float t = aViento.x, f = aViento.y;',
        // la fronda entera se mece (más en la punta) y sube y baja; el folíolo, además, tiembla
        '  float a = uViento * (0.05 + 0.03 * sin(uTime * 0.45 + f)) * t * t;',
        '  transformed += vec3(sin(uTime * 1.05 + f) * 0.7 + 0.35, sin(uTime * 1.6 + f * 1.3) * 0.45, cos(uTime * 0.85 + f * 0.7) * 0.5) * a;',
        '  transformed += objectNormal * sin(uTime * 6.5 + f * 13.0 + t * 17.0) * 0.012 * aViento.z * uViento; }'].join('\n'));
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
export function crearPalmera(S, mats, { alto, curva, semilla, frondas = 26, foliolos = 40 }) {
  const g = new THREE.Group(), r = aleatorio(semilla);

  /* ---------- tronco: cilindro deformado (ensanche en la base, anillos) con UV a escala de la corteza */
  const SEG_R = 14, SEG_A = 30;
  const tg = new THREE.CylinderGeometry(1, 1, 1, SEG_R, SEG_A, true);
  const p = tg.attributes.position, uv = tg.attributes.uv;
  const radio = (t) => 0.2 * (1 + 0.45 * Math.exp(-t * alto / 0.45)) * (1 - 0.12 * t) * (1 + 0.035 * Math.sin(t * alto * 2 * Math.PI / 0.16));
  const eje = (t) => new THREE.Vector3(curva * t * t, t * alto, 0);
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5, rr = radio(t), c = eje(t);
    p.setXYZ(i, c.x + p.getX(i) * rr, c.y, c.z + p.getZ(i) * rr);
    uv.setXY(i, uv.getX(i) * 1.0, uv.getY(i) * alto / 1.3);
  }
  tg.computeVertexNormals();
  const tronco = new THREE.Mesh(tg, mats.tronco);
  tronco.castShadow = true; tronco.receiveShadow = true;
  g.add(tronco);
  // capitel: las bases de las hojas viejas, cortadas, forman una piña más ancha bajo la corona
  const cima = eje(1);
  const perfil = [[0.17, 0], [0.27, 0.18], [0.34, 0.42], [0.33, 0.62], [0.25, 0.8], [0.12, 0.93], [0.02, 1.0]].map(([x, y]) => new THREE.Vector2(x, y * 0.95));
  const cap = new THREE.LatheGeometry(perfil, SEG_R);
  const pc = cap.attributes.position, uc = cap.attributes.uv;
  for (let i = 0; i < pc.count; i++) uc.setXY(i, uc.getX(i), uc.getY(i) * 0.95 / 1.3 * 1.6);
  cap.translate(cima.x, cima.y - 0.08, cima.z);
  cap.computeVertexNormals();
  const capitel = new THREE.Mesh(cap, mats.tronco);
  capitel.castShadow = true; capitel.receiveShadow = true;
  g.add(capitel);

  /* ---------- corona */
  const pos = [], col = [], vie = [], idx = [];
  const cBase = new THREE.Color(), cTmp = new THREE.Color();
  const JOVEN = new THREE.Color('#4F7E31'), MEDIA = new THREE.Color('#5E8235'), VIEJA = new THREE.Color('#87894A'), RAQUIS = new THREE.Color('#A39A5E'), SECA = new THREE.Color('#9C7F4E');
  const ARRIBA = new THREE.Vector3(0, 1, 0);
  const v3 = () => new THREE.Vector3();
  const P = v3(), T = v3(), L = v3(), A = v3(), D = v3(), Q = v3(), tmp = v3();
  function vert(x, y, z, c, t, f, w) { pos.push(x, y, z); col.push(c.r, c.g, c.b); vie.push(t, f, w); return pos.length / 3 - 1; }
  const centro = new THREE.Vector3(cima.x, cima.y + 0.62, cima.z);
  for (let k = 0; k < frondas; k++) {
    const edad = k / (frondas - 1);                       // 0 la más joven (arriba), 1 la más vieja
    const az = k * 2.39996 + (r() - 0.5) * 0.25;
    const elev0 = 1.2 - 1.55 * Math.pow(edad, 0.85) + (r() - 0.5) * 0.15;
    const vence = 0.35 + 1.0 * edad + r() * 0.25;        // cuánto se curva hacia abajo hasta la punta
    const largo = (2.3 + 0.9 * Math.sin(Math.PI * (0.25 + 0.75 * edad)) + r() * 0.35) * (alto > 6 ? 1.05 : 0.95);
    const fase = r() * 6.283;
    cBase.copy(edad < 0.5 ? JOVEN : MEDIA).lerp(edad < 0.5 ? MEDIA : VIEJA, edad < 0.5 ? edad * 2 : (edad - 0.5) * 2);
    const ch = Math.cos(az), sh = Math.sin(az);
    // raquis: integra la dirección, que pasa de elev0 a elev0 − vence
    const N = 14, pts = [], tans = [];
    P.set(centro.x + ch * 0.12, centro.y - 0.25 * edad, centro.z + sh * 0.12);
    for (let i = 0; i <= N; i++) {
      const t = i / N, e = elev0 - vence * Math.pow(t, 1.5);
      T.set(Math.cos(e) * ch, Math.sin(e), Math.cos(e) * sh);
      pts.push(P.clone()); tans.push(T.clone());
      P.addScaledVector(T, largo / N);
    }
    // tubo del raquis (5 lados), se estrecha hacia la punta
    const base0 = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const t = i / N, rr = 0.032 * (1 - t) + 0.005;
      L.crossVectors(tans[i], ARRIBA).normalize(); A.crossVectors(L, tans[i]).normalize();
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
        L.crossVectors(T, ARRIBA).normalize(); A.crossVectors(L, T).normalize();
        // en la base, espinas cortas; en el centro, folíolos de 45-55 cm; en la punta, cortos
        const espina = s < 0.12;
        const lg = espina ? 0.08 + 0.12 * (s / 0.12) : (0.5 + r() * 0.08) * Math.pow(Math.sin(Math.PI * (0.12 + 0.8 * s)), 0.55) * (alto > 6 ? 1 : 0.92);
        const ancho = espina ? 0.006 : 0.017 + r() * 0.005;
        // dirección: hacia delante (40-55°) y hacia arriba en V (20-40°), con desorden de Phoenix
        const adelante = 0.75 + r() * 0.25, vee = 0.35 + r() * 0.35 + (r() < 0.3 ? 0.35 : 0);
        D.copy(T).multiplyScalar(Math.cos(adelante)).addScaledVector(L, lado * Math.sin(adelante)).addScaledVector(A, Math.tan(vee) * 0.8).normalize();
        Q.crossVectors(D, A).normalize();        // a lo ancho del folíolo
        const pliegue = A.clone().multiplyScalar(0.55).addScaledVector(D, -0.15).normalize();   // el nervio sube: pliegue en V
        const caida = lg * (0.12 + 0.1 * edad + r() * 0.06);
        cTmp.copy(cBase).multiplyScalar(0.85 + r() * 0.3);
        const tipo = seca && s > 0.75 ? SECA : cTmp;
        // 5 vértices: base, bordes al 35 %, nervio al 35 % (más alto) y la punta, que cae
        const b0 = vert(P.x, P.y, P.z, cTmp, t, fase, 0);
        tmp.copy(P).addScaledVector(D, lg * 0.35);
        const yb = -caida * 0.15;
        const b1 = vert(tmp.x + Q.x * ancho, tmp.y + Q.y * ancho + yb, tmp.z + Q.z * ancho, cTmp, t, fase, 0.4);
        const b2 = vert(tmp.x + pliegue.x * ancho * 0.6, tmp.y + pliegue.y * ancho * 0.6 + yb, tmp.z + pliegue.z * ancho * 0.6, cTmp.clone().multiplyScalar(1.12), t, fase, 0.4);
        const b3 = vert(tmp.x - Q.x * ancho, tmp.y - Q.y * ancho + yb, tmp.z - Q.z * ancho, cTmp, t, fase, 0.4);
        tmp.copy(P).addScaledVector(D, lg);
        const b4 = vert(tmp.x, tmp.y - caida, tmp.z, tipo, t, fase, 1);
        idx.push(b0, b1, b2, b0, b2, b3, b1, b4, b2, b2, b4, b3);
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
