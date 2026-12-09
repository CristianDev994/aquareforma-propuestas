/* Aquareforma — Propuesta 3 · materiales de la maqueta (módulo ES que importa js/maqueta.js)

   - Cajas con biseles solo en las aristas exteriores (las que no tocan otra caja), para que las juntas
     entre piezas coplanarias (peldaños, machones junto a una ventana, esquinas de muros) no salgan como
     ranuras. Las aristas del plano y el proxy de profundidad siguen saliendo de la caja recta.
   - Materiales PBR con las texturas CC0 de assets/3d/texturas, proyectadas en coordenadas de mundo por
     el eje dominante de la normal (las caras son de cajas alineadas con los ejes): revoco, ladrillo,
     hormigón, gunita, porcelánico con juntas, coronación de travertino, gresite con barniz, madera, césped.
   - La obra está en los propios materiales (uniformes de U que mueve la línea de tiempo de maqueta.js):
     muros de ladrillo que suben por hiladas (la de arriba, a medias) → enfoscado → revoco, con la banda
     húmeda del mortero fresco; hormigón de forjados y pilares; vaso de gunita que se alicata de gresite;
     coronación pieza a pieza; carpinterías que se colocan ventana a ventana con un destello en el vidrio;
     césped que se desenrolla tira a tira.
   - Vidrio de ventana con interiores trazados («interior mapping»): las estancias reales de la casa (cajas
     de cada planta, tabique y muebles) con su luz, rincones y manchas de sol que entran por los vanos; por
     otra ventana se ve el exterior trazado (suelo, césped, la tapia de la parcela, setos y cielo).
   - Tapas de sección: donde el nivel de obra (o el corte de una ficha) corta un muro, la cara de corte en el
     lenguaje del plano (relleno azul, trama a 45° y contorno), a la profundidad real del corte.

   Cada caja lleva sus extremos (aMin, aMax) y su orden (aOrden) como atributos: con ellos se sabe dónde va
   la hilada a medias, qué ventana se coloca antes o por dónde se desenrolla cada tira de césped.

   Todo el código es propio. Técnicas publicadas que se reimplementan (citadas junto al código): interior
   mapping (Joost van Dongen, 2008), tapas de sección por caras traseras (técnica clásica de recorte con
   planos), intersección rayo-caja por franjas («slab method», Kay y Kajiya, 1986) y curva «back» de Robert
   Penner (salida con retroceso, BSD). */
import * as THREE from 'three';
import * as N from 'aqf3d';

const PI = Math.PI;

/* ───────────────────────── Cajas con biseles selectivos ─────────────────────────
   caja = { min: [x, y, z], max: [x, y, z] }. Una arista separa dos caras (eje a con signo sa y eje b con
   signo sb) y corre a lo largo del tercer eje. Es exterior si el aire la rodea: se prueban puntos justo
   fuera de cada cara, junto a la arista, en cinco sitios a lo largo de ella; si alguno cae dentro de otra
   caja (o bajo el suelo, fuera del vaso de la piscina), la arista no se redondea. */
const clave = (a, sa, b, sb) => (a < b ? `${a}${sa}${b}${sb}` : `${b}${sb}${a}${sa}`);

/** Aristas exteriores de cajas[i] frente al resto (bloqueadores). suelo(p) dice si un punto es terreno. */
export function aristasExteriores(caja, bloqueadores, { r = 0.015, suelo = null } = {}) {
  const res = new Set(), h = [0, 1, 2].map((k) => (caja.max[k] - caja.min[k]) / 2);
  const dentro = (p) => {
    if (suelo && suelo(p)) return true;
    for (const o of bloqueadores) {
      if (o === caja) continue;
      if (p[0] > o.min[0] - 1e-5 && p[0] < o.max[0] + 1e-5 && p[1] > o.min[1] - 1e-5 && p[1] < o.max[1] + 1e-5
        && p[2] > o.min[2] - 1e-5 && p[2] < o.max[2] + 1e-5) return true;
    }
    return false;
  };
  const EPS = 0.003, DEL = 0.012;
  for (let c = 0; c < 3; c++) {
    const a = (c + 1) % 3, b = (c + 2) % 3;
    if (2 * h[c] < 4 * r) continue;                       // aristas muy cortas: rectas
    for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
      let libre = true;
      for (const f of [0.04, 0.25, 0.5, 0.75, 0.96]) {
        const p = [0, 0, 0];
        p[c] = caja.min[c] + f * (caja.max[c] - caja.min[c]);
        const pa = sa > 0 ? caja.max[a] : caja.min[a], pb = sb > 0 ? caja.max[b] : caja.min[b];
        const prueba = [[pa + sa * EPS, pb - sb * DEL], [pa - sa * DEL, pb + sb * EPS], [pa + sa * EPS, pb + sb * EPS]];
        for (const [va, vb] of prueba) { p[a] = va; p[b] = vb; if (dentro(p)) { libre = false; break; } }
        if (!libre) break;
      }
      if (libre) res.add(clave(a, sa, b, sb));
    }
  }
  return res;
}

/** Caja (no indexada: posición y normal) con las aristas de «redondas» biseladas con radio r: cada arista
    redonda es un cuarto de círculo de dos segmentos con normales suaves; las demás quedan vivas. Cada
    vértice se calcula solo con su posición en la caja recta, así que las caras no dejan grietas. */
export function cajaBiselada(caja, r = 0, redondas = null) {
  const h = [0, 1, 2].map((k) => (caja.max[k] - caja.min[k]) / 2);
  const ctr = [0, 1, 2].map((k) => (caja.max[k] + caja.min[k]) / 2);
  const conBisel = r > 0 && redondas && redondas.size > 0;
  if (conBisel) r = Math.min(r, 0.45 * Math.min(...h));
  const pos = [], nor = [];
  const vertice = (p, f) => {   // p: punto de la caja recta (local); f: eje de la cara
    const q = p.slice(), n = [0, 0, 0];
    n[f] = Math.sign(p[f]);
    if (!conBisel) return [q, n];
    const K = [0, 1, 2].filter((k) => Math.abs(Math.abs(p[k]) - h[k]) < 1e-7);
    const R = new Set();
    for (let i = 0; i < K.length; i++) for (let j = i + 1; j < K.length; j++) {
      const a = K[i], b = K[j];
      if (redondas.has(clave(a, Math.sign(p[a]), b, Math.sign(p[b])))) { R.add(a); R.add(b); }
    }
    if (!R.size) return [q, n];
    const w = 1 / Math.sqrt(R.size);
    for (const k of R) q[k] = Math.sign(p[k]) * (h[k] - r + r * w);
    if (R.has(f)) { n[0] = n[1] = n[2] = 0; for (const k of R) n[k] = Math.sign(p[k]) * w; }
    return [q, n];
  };
  for (let f = 0; f < 3; f++) for (const s of [-1, 1]) {
    const u = (f + 1) % 3, v = (f + 2) % 3;
    const rejilla = (k) => (conBisel ? [-h[k], -h[k] + r, h[k] - r, h[k]] : [-h[k], h[k]]);
    const U = rejilla(u), V = rejilla(v);
    const P = (i, j) => { const p = [0, 0, 0]; p[f] = s * h[f]; p[u] = U[i]; p[v] = V[j]; return vertice(p, f); };
    for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < V.length - 1; j++) {
      const v00 = P(i, j), v10 = P(i + 1, j), v11 = P(i + 1, j + 1), v01 = P(i, j + 1);
      const tri = s > 0 ? [v00, v10, v11, v00, v11, v01] : [v00, v11, v10, v00, v01, v11];
      for (const [q, n] of tri) { pos.push(q[0] + ctr[0], q[1] + ctr[1], q[2] + ctr[2]); nor.push(n[0], n[1], n[2]); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/** Atributos de caja en todos los vértices: extremos (aMin, aMax) y orden (aOrden, 0..1). */
export function conAtributosCaja(g, caja, orden = 0) {
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3), b = new Float32Array(n * 3), o = new Float32Array(n).fill(orden);
  for (let i = 0; i < n; i++) { a.set(caja.min, i * 3); b.set(caja.max, i * 3); }
  g.setAttribute('aMin', new THREE.BufferAttribute(a, 3));
  g.setAttribute('aMax', new THREE.BufferAttribute(b, 3));
  g.setAttribute('aOrden', new THREE.BufferAttribute(o, 1));
  return g;
}

/* ───────────────────────── GLSL común ───────────────────────── */
// Proyección por el eje dominante de la normal, con un marco tangente diestro (T × B = N) en cada cara,
// para que el relieve de los mapas de normales (OpenGL, Y+) salga del lado correcto en todas.
export const GLSL_MARCO = `
void marcoEje(vec3 p, vec3 n, out vec2 uv, out vec3 T, out vec3 B) {
  vec3 a = abs(n);
  if (a.x >= a.y && a.x >= a.z) { float s = n.x < 0.0 ? -1.0 : 1.0; uv = vec2(-s * p.z, p.y); T = vec3(0.0, 0.0, -s); B = vec3(0.0, 1.0, 0.0); }
  else if (a.y >= a.z) { float s = n.y < 0.0 ? -1.0 : 1.0; uv = vec2(p.x, -s * p.z); T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 0.0, -s); }
  else { float s = n.z < 0.0 ? -1.0 : 1.0; uv = vec2(s * p.x, p.y); T = vec3(s, 0.0, 0.0); B = vec3(0.0, 1.0, 0.0); }
}
// Normal de mundo con un mapa de normales (tn en [0, 1]) en el marco (T, B, N)
vec3 conRelieve(vec3 tn, vec3 T, vec3 B, vec3 n, float k) { tn = tn * 2.0 - 1.0; tn.xy *= k; return normalize(T * tn.x + B * tn.y + n * tn.z); }
float lumi(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;
// Salida con retroceso (curva «back» de Robert Penner, BSD): la pieza se pasa un poco y se asienta
export const GLSL_ATRAS = `
float salidaAtras(float x) { x = clamp(x, 0.0, 1.0) - 1.0; return 1.0 + 2.70158 * x * x * x + 1.70158 * x * x; }
`;

/** Inyección común en MeshStandard/PhysicalMaterial: posición y normal de mundo (también con instancias)
    y, con caja, los extremos y el orden de la caja de cada vértice. */
export function conMundo(sh, { caja = false } = {}) {
  const decl = 'varying vec3 vAqfP;\nvarying vec3 vAqfN;\n' + (caja ? 'varying vec3 vAqfMin, vAqfMax;\nvarying float vAqfOrd;\n' : '');
  sh.vertexShader = decl + (caja ? 'attribute vec3 aMin, aMax;\nattribute float aOrden;\n' : '') + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  #ifdef USE_INSTANCING
    vAqfP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
    vAqfN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
  #else
    vAqfP = (modelMatrix * vec4(transformed, 1.0)).xyz;
    vAqfN = normalize(mat3(modelMatrix) * objectNormal);
  #endif
  ${caja ? 'vAqfMin = aMin; vAqfMax = aMax; vAqfOrd = aOrden;' : ''}`);
  sh.fragmentShader = decl + sh.fragmentShader;
}
export const ANTES = (sh, trozo, codigo) => { sh.fragmentShader = sh.fragmentShader.replace(trozo, codigo + '\n' + trozo); };
export const DESPUES = (sh, trozo, codigo) => { sh.fragmentShader = sh.fragmentShader.replace(trozo, trozo + '\n' + codigo); };
export const VERTICE = (sh, codigo) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + codigo); };

/* ───────────────────────── Texturas (se cargan por fases; mientras, neutras) ───────────────────────── */
function neutra(r, g, b, a = 255) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, needsUpdate: true });
  return t;
}
/** Uniformes de textura de un material CC0 (col, nor, arm), neutros hasta que carguen. */
function ranuras(r = 200, g = r, b = r) {
  const col = neutra(r, g, b); col.colorSpace = THREE.SRGBColorSpace;
  return { col: { value: col }, nor: { value: neutra(128, 128, 255) }, arm: { value: neutra(255, 200, 0) } };
}

/* ───────────────────────── Fábrica de materiales ─────────────────────────
   datos: { clip, pisc: { PX0, PX1, PZ0, PZ1, D0, D1 }, salas: [{ min, max }], muebles: [{ min, max, color }],
            vanos: [{ eje, c, a0, a1, y0, y1 }], solado: { x0, z0 }, hilada } */
export function crearMateriales(datos) {
  const { clip, pisc, pelo = 0 } = datos;
  const ruido = N.glsl('fbm', 'ruidoValor');
  const RUIDO_OK = '\n' + ruido + '\n';
  // Uniformes compartidos: luz (los pone maqueta.js cuando llega el HDR) y avance de cada trabajo (la línea
  // de tiempo de la obra)
  const U = {
    uSolDir: { value: new THREE.Vector3(-0.45, 0.72, 0.53).normalize() },
    uSolCol: { value: new THREE.Vector3(9, 8.6, 8) },
    uIrrCielo: { value: new THREE.Vector3(2.6, 2.9, 3.2) },     // irradiancia del cielo sobre un plano horizontal
    uExterior: { value: new THREE.Vector3(0.9, 0.9, 0.86) },    // radiancia del suelo de fuera
    uCesped: { value: 1 },                                       // 0 tierra · 1 césped (desenrollado)
    uMuro: { value: new THREE.Vector4(99, 0.0611, 1, 0) },       // (hiladas completas hasta, alto de hilada, avance de la de arriba, -)
    uAcab: { value: new THREE.Vector4(1, 1, 0, 0) },             // (enfoscado, revoco): frente de la cuadrilla, 0..1
    uPisc: { value: new THREE.Vector4(99, 1, -9, 0) },           // (nivel del gunitado, avance del gresite, nivel del agua, -)
    uImpacto: { value: new THREE.Vector4(0, -9, 0, 0) },         // gunitado: punto de impacto del chorro (x, y, z) y si proyecta
    uCarp: { value: 1 },                                         // carpintería: 0..1, ventana a ventana
    uCoron: { value: 1 },                                        // coronación: 0..1, pieza a pieza
    uSolado: { value: 1 }                                        // solado: 0..1, en ola desde el porche
  };
  const T = {
    revoco: ranuras(215), travertino: ranuras(220), gresite: ranuras(180), madera: ranuras(120),
    cesped: ranuras(110), tierra: ranuras(100),   // 100: la luminancia media de la textura de tierra (0,127 lineal)
    ladrillo: ranuras(168, 96, 70), hormigon: ranuras(150), proyectado: ranuras(140), talud: ranuras(110, 92, 76),
    tablas: ranuras(150, 128, 100)
  };
  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.9, metalness: 0, clippingPlanes: [clip], clipShadows: true }, o));
  const phy = (o) => new THREE.MeshPhysicalMaterial(Object.assign({ roughness: 0.9, metalness: 0, clippingPlanes: [clip], clipShadows: true }, o));
  const mats = {};
  const hc = datos.hilada || 0.0611;

  /* Obra que acaba en revoco blanco: ladrillo (muros) u hormigón (forjados, pilares, escalera) → enfoscado
     gris → revoco (Plaster001: moteado al 55 %, manchas grandes muy suaves y el zócalo algo más sucio). La
     cuadrilla avanza de arriba abajo y a lo largo de la casa (frente con el borde irregular de la llana) y
     deja detrás una banda de mortero húmedo, más oscura y brillante. Los muros suben por hiladas: la de
     arriba, a medias, a lo largo de cada paño. */
  function obraBlanca(base, escala, esMuro, planos) {
    const m = std({ color: '#e6e6e2', roughness: 0.9, clippingPlanes: planos });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uTCol: T.revoco.col, uTNor: T.revoco.nor, uTArm: T.revoco.arm, uBCol: base.col, uBNor: base.nor, uMuro: U.uMuro, uAcab: U.uAcab });
      conMundo(sh, { caja: true });
      sh.fragmentShader = 'uniform sampler2D uTCol, uTNor, uTArm, uBCol, uBNor;\nuniform vec4 uMuro, uAcab;\n' + RUIDO_OK + GLSL_MARCO + sh.fragmentShader;
      if (esMuro) DESPUES(sh, '#include <clipping_planes_fragment>', `
  if (vAqfP.y > uMuro.x && uMuro.z < 1.0) {   // hilada a medias: hasta dónde ha llegado en este paño
    vec3 aqfDm = vAqfMax - vAqfMin;
    float aqfS = aqfDm.x >= aqfDm.z ? (vAqfP.x - vAqfMin.x) / max(aqfDm.x, 1e-3) : (vAqfP.z - vAqfMin.z) / max(aqfDm.z, 1e-3);
    if (aqfS > uMuro.z) discard;
  }`);
      DESPUES(sh, '#include <map_fragment>', `
  vec3 aqfN = normalize(vAqfN); vec2 aqfUv, aqfUvB; vec3 aqfT, aqfB, aqfTB, aqfBB;
  marcoEje(vAqfP / 1.4, aqfN, aqfUv, aqfT, aqfB);
  marcoEje(vAqfP / ${escala.toFixed(3)}, aqfN, aqfUvB, aqfTB, aqfBB);
  vec4 aqfArm = texture(uTArm, aqfUv);
  float aqfVar = 1.0 + 0.55 * (lumi(texture(uTCol, aqfUv).rgb) / 0.658 - 1.0);
  aqfVar *= 1.0 + 0.05 * (ruidoValor(vAqfP * 0.45) - 0.5);
  aqfVar *= 1.0 - 0.07 * (1.0 - smoothstep(0.03, 0.5, vAqfP.y)) * (1.0 - abs(aqfN.y));
  // (tope 0,97: el pie de la tapia de levante pasaba de 1 y se quedaba en ladrillo con la obra terminada)
  float aqfF = min(0.6 * (1.0 - clamp(vAqfP.y / 7.2, 0.0, 1.0)) + 0.4 * clamp((vAqfP.x - 0.45 * vAqfP.z + 12.0) / 19.0, 0.0, 1.0)
    + 0.035 * fbm(vAqfP * 1.7, 3), 0.97);
  float aqfE = smoothstep(aqfF - 0.006, aqfF + 0.006, uAcab.x);
  float aqfR = smoothstep(aqfF - 0.006, aqfF + 0.006, uAcab.y);
  float aqfHum = clamp(aqfE * (1.0 - smoothstep(0.0, 0.08, uAcab.x - aqfF)) * (1.0 - aqfR)
    + aqfR * (1.0 - smoothstep(0.0, 0.08, uAcab.y - aqfF)), 0.0, 1.0);
  // (el hormigón, gris de obra casi neutro, ≈ #9b9a96: la textura CC0 tira a amarillo; se desatura al 25 %)
  vec3 aqfBase = texture(uBCol, aqfUvB).rgb;
  aqfBase = ${esMuro ? 'aqfBase * vec3(1.06, 0.97, 0.9)' : 'mix(vec3(lumi(aqfBase)), aqfBase, 0.25) * 1.36 * vec3(1.0, 0.995, 0.975)'};
  vec3 aqfEnf = vec3(0.37, 0.36, 0.34) * (0.8 + 0.4 * lumi(texture(uTCol, aqfUv * 1.9).rgb));
  vec3 aqfCol = mix(mix(aqfBase, aqfEnf, aqfE), diffuseColor.rgb * aqfVar, aqfR);
  diffuseColor.rgb = aqfCol * (1.0 - 0.3 * aqfHum);`);
      DESPUES(sh, '#include <roughnessmap_fragment>', `  roughnessFactor = mix(mix(0.9, 0.97, aqfE), mix(0.8, 0.97, smoothstep(0.67, 0.9, aqfArm.g)), aqfR);
  roughnessFactor = mix(roughnessFactor, 0.4, aqfHum);`);
      DESPUES(sh, '#include <normal_fragment_maps>', `
  vec3 aqfNb = conRelieve(texture(uBNor, aqfUvB).xyz, aqfTB, aqfBB, aqfN, ${esMuro ? '1.0' : '0.8'});
  vec3 aqfNr = conRelieve(texture(uTNor, aqfUv).xyz, aqfT, aqfB, aqfN, mix(1.4, 0.7, aqfR));
  normal = normalize((viewMatrix * vec4(normalize(mix(aqfNb, aqfNr, aqfE)), 0.0)).xyz);`);
    };
    return m;
  }
  mats.muro = obraBlanca(T.ladrillo, 1.1, true, [datos.clipMuro, clip]);
  mats.estr = obraBlanca(T.hormigon, 2.71, false, [datos.clipEstr, clip]);
  mats.blanco = mats.muro;   // compatibilidad (fichas, depuración)

  /* Solera bajo el solado: hormigón gris (se ve mientras se colocan las piezas) */
  mats.base = std({ color: '#8d8c88', roughness: 0.95 });
  mats.base.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uBCol: T.hormigon.col });
    conMundo(sh);
    sh.fragmentShader = 'uniform sampler2D uBCol;\n' + GLSL_MARCO + sh.fragmentShader;
    DESPUES(sh, '#include <map_fragment>', `
  { vec2 aqfUv; vec3 aqfT, aqfB; marcoEje(vAqfP / 2.71, normalize(vAqfN), aqfUv, aqfT, aqfB);
    diffuseColor.rgb *= 0.55 + 0.9 * lumi(texture(uBCol, aqfUv).rgb); }`);
  };

  /* Porcelánico de exterior 60 × 60 con juntas de 4 mm, alineado con la casa: cada pieza toma un trozo del
     travertino con poco contraste (porcelánico imitación piedra), un tono algo distinto y su rugosidad.
     Son instancias (una por pieza): cada una baja a su sitio cuando le llega la ola (aOrdenT). */
  const SX = datos.solado.x0.toFixed(3), SZ = datos.solado.z0.toFixed(3);
  mats.solado = std({ color: '#d4d0c8', roughness: 0.55 });
  mats.solado.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTCol: T.travertino.col, uTNor: T.travertino.nor, uSolado: U.uSolado });
    conMundo(sh);
    sh.vertexShader = 'uniform float uSolado;\n#ifdef USE_INSTANCING\nattribute float aOrdenT;\n#endif\n' + sh.vertexShader;
    VERTICE(sh, `#ifdef USE_INSTANCING
  { float aqfK = clamp((uSolado - aOrdenT) * 14.0, 0.0, 1.0);
    transformed.y += 0.07 * (1.0 - aqfK) * (1.0 - aqfK);
    transformed *= step(0.001, aqfK); }
  #endif`);
    sh.fragmentShader = 'uniform sampler2D uTCol, uTNor;\n' + RUIDO_OK + GLSL_MARCO + sh.fragmentShader;
    DESPUES(sh, '#include <map_fragment>', `
  vec3 aqfN = normalize(vAqfN);
  vec2 aqfQ = (vAqfP.xz - vec2(${SX}, ${SZ})) / 0.6;
  if (abs(aqfN.y) < 0.5) aqfQ = vec2(dot(vAqfP.xz, abs(aqfN.zx)), vAqfP.y) / 0.6;   // cantos: sin despiece
  vec2 aqfCel = floor(aqfQ), aqfF = aqfQ - aqfCel;
  vec2 aqfAz = azar2(aqfCel + 31.0);
  vec2 aqfUvT = (aqfF * 0.6 + aqfAz * 4.0) / 1.2;
  vec3 aqfPie = texture(uTCol, aqfUvT).rgb;
  float aqfL = lumi(aqfPie);
  vec3 aqfTono = mix(vec3(0.62), mix(vec3(aqfL), aqfPie, 0.18), 0.45) / 0.62;   // porcelánico: veta y color suaves
  aqfTono *= 0.97 + 0.06 * aqfAz.x;                                      // cada pieza, su tono
  vec2 aqfDJ = min(aqfF, 1.0 - aqfF) * 0.6;                              // distancia a la junta (m)
  vec2 aqfW = fwidth(aqfQ) * 0.6;
  vec2 aqfJ2 = 1.0 - smoothstep(vec2(0.002) - aqfW * 0.5, vec2(0.002) + aqfW * 0.5, aqfDJ);
  float aqfJ = abs(aqfN.y) > 0.5 ? max(aqfJ2.x, aqfJ2.y) : 0.0;
  diffuseColor.rgb *= mix(aqfTono, vec3(0.55), aqfJ);`);
    DESPUES(sh, '#include <roughnessmap_fragment>', '  roughnessFactor = mix(0.5 + 0.12 * aqfAz.y, 0.9, aqfJ);');
    DESPUES(sh, '#include <normal_fragment_maps>', `
  if (aqfN.y > 0.5) normal = normalize((viewMatrix * vec4(conRelieve(texture(uTNor, aqfUvT).xyz, vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), aqfN, 0.35), 0.0)).xyz);`);
  };

  /* Coronación de travertino apomazado: piezas de 50 cm a lo largo de cada lado, con la veta a lo largo de
     la pieza, juntas finas y la arista del vaso redondeada (bisel de la caja). Se coloca lado a lado y pieza
     a pieza: la caja se acorta hasta la última pieza puesta (aOrden: el lado, 0..3 / 4). */
  const { PX0, PX1, PZ0, PZ1 } = pisc;
  mats.coronacion = std({ color: '#e2dccf', roughness: 0.6 });
  mats.coronacion.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTCol: T.travertino.col, uTNor: T.travertino.nor, uCoron: U.uCoron });
    conMundo(sh, { caja: true });
    sh.vertexShader = 'uniform float uCoron;\n' + sh.vertexShader;
    VERTICE(sh, `{ vec3 aqfDm = aMax - aMin; bool aqfX = aqfDm.x >= aqfDm.z;
    float aqfLen = aqfX ? aqfDm.x : aqfDm.z;
    float aqfK = clamp(uCoron * 4.0 - aOrden * 4.0, 0.0, 1.0);
    float aqfFin = min(aqfLen, ceil(aqfK * aqfLen / 0.5 - 0.001) * 0.5);
    if (aqfX) transformed.x = min(transformed.x, aMin.x + aqfFin); else transformed.z = min(transformed.z, aMin.z + aqfFin);
    transformed *= step(0.001, aqfFin); }`);
    sh.fragmentShader = 'uniform sampler2D uTCol, uTNor;\n' + RUIDO_OK + GLSL_MARCO + sh.fragmentShader;
    DESPUES(sh, '#include <map_fragment>', `
  vec3 aqfN = normalize(vAqfN);
  // ¿lado largo (corre en x) o corto (corre en z)?
  bool aqfLargo = vAqfP.z < ${(PZ0 + 0.001).toFixed(3)} || vAqfP.z > ${(PZ1 - 0.001).toFixed(3)};
  float aqfS = aqfLargo ? vAqfP.x : vAqfP.z, aqfT2 = aqfLargo ? vAqfP.z : vAqfP.x;
  float aqfPieza = floor((aqfS - ${(PX0 - 0.35).toFixed(3)}) / 0.5);
  vec2 aqfUvT = vec2(aqfS + azar(aqfPieza + (aqfLargo ? 3.0 : 9.0)) * 5.0, aqfT2 + vAqfP.y * 0.7) / 1.2;
  vec3 aqfPie = texture(uTCol, aqfUvT).rgb;
  vec3 aqfTono = mix(vec3(lumi(aqfPie)), aqfPie, 0.45) / 0.62 * (0.96 + 0.06 * azar(aqfPieza + 1.7));
  float aqfDJ = abs(fract((aqfS - ${(PX0 - 0.35).toFixed(3)}) / 0.5 + 0.5) - 0.5) * 0.5;
  float aqfJ = 1.0 - smoothstep(0.0015 - fwidth(aqfS) * 0.5, 0.0015 + fwidth(aqfS) * 0.5, aqfDJ);
  diffuseColor.rgb *= mix(aqfTono, vec3(0.5), aqfJ);`);
    DESPUES(sh, '#include <roughnessmap_fragment>', '  roughnessFactor = mix(0.58, 0.9, aqfJ);');
    DESPUES(sh, '#include <normal_fragment_maps>', `
  if (aqfN.y > 0.5) normal = normalize((viewMatrix * vec4(conRelieve(texture(uTNor, aqfUvT).xyz,
    aqfLargo ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0), aqfLargo ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), aqfN, 0.5), 0.0)).xyz);`);
  };

  /* Vaso: gunita (hormigón proyectado, rough_concrete) que sube con el nivel del gunitado, con la banda
     recién proyectada más oscura y húmeda; después el gresite (Tiles132A: placa de 30 cm con teselas de
     2,5 cm, proyectado igual que en el trazado del agua para que casen en la línea de agua) se coloca en
     barrido de la parte somera a la honda. Capa de barniz: tesela de vidrio. */
  mats.gresite = phy({ color: '#ffffff', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06, clippingPlanes: [datos.clipPisc, clip] });
  mats.gresite.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTCol: T.gresite.col, uTNor: T.gresite.nor, uTArm: T.gresite.arm, uGCol: T.proyectado.col, uGNor: T.proyectado.nor, uPisc: U.uPisc, uImpacto: U.uImpacto });
    conMundo(sh);
    sh.fragmentShader = 'uniform sampler2D uTCol, uTNor, uTArm, uGCol, uGNor;\nuniform vec4 uPisc, uImpacto;\n' + RUIDO_OK + GLSL_MARCO + sh.fragmentShader;
    DESPUES(sh, '#include <map_fragment>', `
  vec3 aqfN = normalize(vAqfN); vec2 aqfUv, aqfUvG; vec3 aqfT, aqfB, aqfTG, aqfBG;
  marcoEje(vAqfP / 0.3, aqfN, aqfUv, aqfT, aqfB);
  marcoEje(vAqfP / 1.23, aqfN, aqfUvG, aqfTG, aqfBG);
  vec4 aqfArm = texture(uTArm, aqfUv);
  float aqfF = clamp((vAqfP.x - ${(PX0 - 0.2).toFixed(3)}) / 8.4, 0.0, 1.0) * 0.92 + 0.04 + 0.04 * fbm(vAqfP.xz * 1.6 + vAqfP.y, 2);
  float aqfK = smoothstep(aqfF - 0.006, aqfF + 0.006, uPisc.y);
  float aqfHum = (1.0 - smoothstep(0.0, 0.4, uPisc.x - vAqfP.y)) * (1.0 - aqfK);
  // donde pega el chorro, la gunita recién proyectada: una mancha más húmeda (oscura y brillante) que lo sigue
  { vec3 aqfDi = vAqfP - uImpacto.xyz; aqfHum = max(aqfHum, uImpacto.w * exp(-dot(aqfDi, aqfDi) / 0.22) * (1.0 - aqfK)); }
  vec3 aqfGun = texture(uGCol, aqfUvG).rgb * 1.05 * (1.0 - 0.35 * aqfHum);
  // En seco, el gresite es un gris azulado claro y mate, con la llaga a la vista (sin agua encima el vidrio no
  // satura); el turquesa vivo es el del agua (uPisc.z: su nivel, que lo traza bajo la lámina) y justo por encima
  // de ella queda una banda mojada de unos 6 cm, más oscura y brillante: la línea de agua mientras se llena
  vec3 aqfTes = texture(uTCol, aqfUv).rgb;
  float aqfSeco = smoothstep(uPisc.z + 0.015, uPisc.z + 0.07, vAqfP.y);
  aqfTes = mix(aqfTes * 0.62, mix(vec3(dot(aqfTes, vec3(0.2126, 0.7152, 0.0722))), aqfTes, 0.34) * 1.24, aqfSeco);
  diffuseColor.rgb = mix(aqfGun, aqfTes, aqfK);`);
    DESPUES(sh, '#include <roughnessmap_fragment>', '  roughnessFactor = mix(mix(0.93, 0.38, aqfHum), mix(0.12, 0.8, aqfArm.g) + 0.22 * aqfSeco, aqfK);');
    DESPUES(sh, '#include <normal_fragment_maps>', `
  normal = normalize((viewMatrix * vec4(normalize(mix(conRelieve(texture(uGNor, aqfUvG).xyz, aqfTG, aqfBG, aqfN, 1.0),
    conRelieve(texture(uTNor, aqfUv).xyz, aqfT, aqfB, aqfN, 1.0), aqfK)), 0.0)).xyz);`);
    DESPUES(sh, '#include <lights_physical_fragment>', '  material.clearcoat *= aqfK * mix(1.0, 0.4, aqfSeco);');
  };

  /* Madera de las tumbonas (listones a lo largo de la pieza) */
  mats.madera = std({ color: '#ffffff', roughness: 0.75 });
  mats.madera.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTCol: T.madera.col, uTNor: T.madera.nor });
    conMundo(sh);
    sh.fragmentShader = 'uniform sampler2D uTCol, uTNor;\n' + GLSL_MARCO + sh.fragmentShader;
    DESPUES(sh, '#include <map_fragment>', `
  vec3 aqfN = normalize(vAqfN), aqfA = abs(aqfN); vec2 aqfUv; vec3 aqfT, aqfB;
  if (aqfA.y >= aqfA.x && aqfA.y >= aqfA.z) { aqfUv = vAqfP.zx; aqfT = vec3(0.0, 0.0, 1.0); aqfB = vec3(1.0, 0.0, 0.0); }
  else if (aqfA.x >= aqfA.z) { aqfUv = vAqfP.zy; aqfT = vec3(0.0, 0.0, 1.0); aqfB = vec3(0.0, 1.0, 0.0); }
  else { aqfUv = vAqfP.xy; aqfT = vec3(1.0, 0.0, 0.0); aqfB = vec3(0.0, 1.0, 0.0); }
  aqfUv /= 1.5;
  diffuseColor.rgb *= texture(uTCol, aqfUv).rgb * 1.6;`);
    DESPUES(sh, '#include <normal_fragment_maps>', '  normal = normalize((viewMatrix * vec4(conRelieve(texture(uTNor, aqfUv).xyz, aqfT, aqfB, aqfN, 0.8), 0.0)).xyz);');
  };

  /* Césped artificial (Grass005 regradado): dos escalas mezcladas con ruido para que no se vea la
     repetición, color más uniforme que el natural. Antes, tierra (brown_mud_dry). Cada tira (caja) se
     desenrolla a lo largo de su lado largo; aOrden escalona las tiras.
     De cerca (escritorio, nivel 2 o más), el pelo: el rayo de vista baja por la capa de fibras (2,6 cm) en
     «pelo» pasos y se queda con la primera fibra que toca. Cada celda de 8 mm es una fibra con su altura,
     su caída y su tono (hash lowbias32 del núcleo); se afina hacia la punta. Abajo, el fieltro pardo del
     césped artificial y la sombra entre fibras; la normal sale del lado de la fibra que se ve. Es un
     relieve por paralaje en un solo pase (idea de Kaneko et al. 2001 y Tatarchuk 2006, aplicada a un
     volumen de fibras); código propio. Solo donde cada fibra ocupa 2 o 3 píxeles o más (si no, la rejilla
     de celdas hace moaré): de lejos se queda la textura. */
  mats.cesped = std({ color: '#ffffff', roughness: 0.95 });
  if (pelo) mats.cesped.defines = Object.assign(mats.cesped.defines || {}, { AQF_PELO: pelo });
  mats.cesped.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTCol: T.cesped.col, uTNor: T.cesped.nor, uTTie: T.tierra.col, uCesped: U.uCesped });
    conMundo(sh, { caja: true });
    sh.fragmentShader = 'uniform sampler2D uTCol, uTNor, uTTie;\nuniform float uCesped;\n' + RUIDO_OK + GLSL_MARCO + sh.fragmentShader;
    DESPUES(sh, '#include <map_fragment>', `
  vec3 aqfN = normalize(vAqfN); vec2 aqfUv; vec3 aqfT, aqfB;
  marcoEje(vAqfP, aqfN, aqfUv, aqfT, aqfB);
  float aqfM = smoothstep(-0.35, 0.35, fbm(vAqfP.xz * 0.22, 2));
  vec3 aqfG = mix(texture(uTCol, aqfUv / 1.1).rgb, texture(uTCol, mat2(0.8, 0.6, -0.6, 0.8) * aqfUv / 2.7 + 0.37).rgb, aqfM);
  // (variación de tono de baja frecuencia de ±8 %: el artificial es uniforme, pero el sol y el cepillado lo manchan)
  aqfG = mix(vec3(lumi(aqfG)), aqfG, 0.75) * vec3(0.95, 1.08, 1.25) * (0.92 + 0.16 * fbm(vAqfP.xz * 0.07 + 5.0, 2));
  vec3 aqfTi = texture(uTTie, aqfUv / 1.3).rgb;
  aqfTi = mix(vec3(lumi(aqfTi)), aqfTi, 0.55) * 1.45;           // tierra de obra, menos rojiza que la del recurso
  vec3 aqfDm = vAqfMax - vAqfMin;
  float aqfS = aqfDm.x >= aqfDm.z ? (vAqfP.x - vAqfMin.x) / aqfDm.x : (vAqfP.z - vAqfMin.z) / aqfDm.z;
  float aqfK = clamp(uCesped * 1.5 - vAqfOrd * 0.5, 0.0, 1.0);
  float aqfC = 1.0 - smoothstep(aqfK - 0.002, aqfK + 0.002, aqfS);
  vec3 aqfNP = vec3(0.0, 1.0, 0.0); float aqfKP = 0.0;
  #ifdef AQF_PELO
  float aqfPx = length(fwidth(vAqfP.xz)) / 0.008;   // celdas por píxel: el pelo solo donde la fibra ocupa 2-3 px o más (sin moaré)
  if (aqfN.y > 0.9 && aqfC > 0.5) {
    aqfKP = 1.0 - smoothstep(0.3, 0.5, aqfPx);
    if (aqfKP > 0.0) {
      vec3 aqfV = normalize(vAqfP - cameraPosition);
      vec2 aqfPaso = aqfV.xz / max(-aqfV.y, 0.25) * (0.026 / float(AQF_PELO)) / 0.008;   // en celdas de 8 mm
      vec2 aqfQ0 = vAqfP.xz / 0.008;
      float aqfH = -1.0; uint aqfHc = 0u; vec2 aqfF = vec2(0.0);
      for (int i = 0; i < AQF_PELO; i++) {
        float h = 1.0 - (float(i) + 0.5) / float(AQF_PELO);
        vec2 q = aqfQ0 + aqfPaso * (float(i) + 0.5);
        uint c = aqfHash(uvec2(ivec2(floor(q))));
        float alt = 0.55 + 0.45 * aqfU01(c);
        vec2 caida = vec2(aqfU01(aqfHash(c ^ 0x68e31da4u)), aqfU01(aqfHash(c ^ 0xb5297a4du))) - 0.5;
        vec2 f = fract(q) - 0.5 - caida * (0.5 + 0.3 * h * h);   // pie desplazado en la celda (sin rejilla a la vista) y caída
        float r = 0.4 * (1.0 - 0.8 * h / alt);
        if (h < alt && dot(f, f) < r * r) { aqfH = h; aqfHc = c; aqfF = f / r; break; }
      }
      vec3 aqfFieltro = vec3(0.16, 0.13, 0.07);
      vec3 aqfPC;
      if (aqfH < 0.0) aqfPC = mix(aqfG * 0.3, aqfFieltro, 0.5);
      else {
        float t = aqfU01(aqfHash(aqfHc ^ 0x2c1b3c6du));
        vec3 aqfFib = aqfG * mix(vec3(0.9, 1.0, 0.82), vec3(1.12, 1.04, 0.86), t);   // dos verdes de fibra
        aqfPC = mix(aqfFieltro, aqfFib, smoothstep(0.08, 0.3, aqfH)) * mix(0.5, 1.34, aqfH);
        aqfNP = normalize(vec3(aqfF.x, 0.75, aqfF.y));
      }
      aqfG = mix(aqfG, aqfPC, aqfKP);
    }
  }
  #endif
  diffuseColor.rgb = mix(aqfTi, aqfG * 1.12, aqfC);`);
    DESPUES(sh, '#include <normal_fragment_maps>', `  normal = normalize((viewMatrix * vec4(normalize(mix(conRelieve(texture(uTNor, aqfUv / 1.1).xyz, aqfT, aqfB, aqfN, 0.6 * aqfC), aqfNP, aqfKP)), 0.0)).xyz);`);
  };

  /* Aluminio lacado antracita (dieléctrico con algo de metal: brillo de carpintería). Cada perfil se coloca
     con su ventana: crece desde su centro con un pequeño rebote. */
  mats.perfil = std({ color: '#2b3034', roughness: 0.38, metalness: 0.35 });
  mats.perfil.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uCarp: U.uCarp });
    conMundo(sh, { caja: true });
    sh.vertexShader = 'uniform float uCarp;\n' + GLSL_ATRAS + sh.vertexShader;
    VERTICE(sh, `{ float aqfK = clamp((uCarp - aOrden * 0.7) / 0.1, 0.0, 1.0);
    vec3 aqfC = 0.5 * (aMin + aMax);
    transformed = aqfC + (transformed - aqfC) * (aqfK <= 0.0 ? 0.0 : salidaAtras(aqfK)); }`);
  };
  mats.interior = std({ color: '#cbc4b8', roughness: 0.8 });
  mats.mueble = std({ color: '#d8d3ca', roughness: 0.5 });
  /* Porcelánico de interior 60 × 60 (las dos plantas): el despiece y las juntas del de fuera, más cálido y
     satinado; se ve de cerca en los cortes de las fichas. planos: recortes (la planta primera va con la
     estructura, que es lo que quitan los rayos X). */
  const sueloInterior = (planos) => {
    const m = std({ color: '#d2c4b0', roughness: 0.35, clippingPlanes: planos });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uTCol: T.travertino.col });
      conMundo(sh);
      sh.fragmentShader = 'uniform sampler2D uTCol;\n' + RUIDO_OK + GLSL_MARCO + sh.fragmentShader;
      DESPUES(sh, '#include <map_fragment>', `
  vec3 aqfN = normalize(vAqfN);
  vec2 aqfQ = (vAqfP.xz - vec2(-9.0, -7.0)) / 0.6;
  vec2 aqfCel = floor(aqfQ), aqfF = aqfQ - aqfCel;
  vec2 aqfAz = azar2(aqfCel + 57.0);
  float aqfL = lumi(texture(uTCol, (aqfF * 0.6 + aqfAz * 4.0) / 1.2).rgb);
  vec3 aqfTono = mix(vec3(1.0), vec3(aqfL / 0.62), 0.3) * (0.96 + 0.08 * aqfAz.x);   // veta suave y cada pieza, su tono
  vec2 aqfW = fwidth(aqfQ) * 0.6;
  vec2 aqfJ2 = 1.0 - smoothstep(vec2(0.002) - aqfW * 0.5, vec2(0.002) + aqfW * 0.5, min(aqfF, 1.0 - aqfF) * 0.6);
  float aqfJ = aqfN.y > 0.5 ? max(aqfJ2.x, aqfJ2.y) : 0.0;
  diffuseColor.rgb *= mix(aqfTono, vec3(0.62), aqfJ);`);
      DESPUES(sh, '#include <roughnessmap_fragment>', '  roughnessFactor = mix(0.28 + 0.1 * aqfAz.y, 0.85, aqfJ);');
    };
    return m;
  };
  mats.suelo = sueloInterior([clip]);
  mats.sueloInterior = sueloInterior;
  /* Alicatado del baño: azulejo blanco brillante de 60 × 30 colocado a junta corrida desde el suelo (y0), con
     juntas de 2 mm y cada pieza con su tono; en las caras verticales (los cantos van lisos) */
  mats.crearAlicatado = (planos, y0) => {
    const m = std({ color: '#f3f2ee', roughness: 0.12, clippingPlanes: planos });
    m.onBeforeCompile = (sh) => {
      conMundo(sh);
      sh.fragmentShader = RUIDO_OK + GLSL_MARCO + sh.fragmentShader;
      DESPUES(sh, '#include <map_fragment>', `
  vec3 aqfN = normalize(vAqfN);
  vec2 aqfQ = vec2(abs(aqfN.x) > 0.5 ? vAqfP.z : vAqfP.x, vAqfP.y - ${y0.toFixed(3)}) / vec2(0.6, 0.3);
  vec2 aqfCel = floor(aqfQ), aqfF = aqfQ - aqfCel;
  vec2 aqfAz = azar2(aqfCel + 91.0);
  vec2 aqfW = fwidth(aqfQ) * vec2(0.6, 0.3);
  vec2 aqfJ2 = 1.0 - smoothstep(vec2(0.001) - aqfW * 0.5, vec2(0.001) + aqfW * 0.5, min(aqfF, 1.0 - aqfF) * vec2(0.6, 0.3));
  float aqfJ = abs(aqfN.y) < 0.5 ? max(aqfJ2.x, aqfJ2.y) : 0.0;
  diffuseColor.rgb *= mix(vec3(0.975 + 0.04 * aqfAz.x), vec3(0.74), aqfJ);`);
      DESPUES(sh, '#include <roughnessmap_fragment>', '  roughnessFactor = mix(0.08 + 0.08 * aqfAz.y, 0.8, aqfJ);');
    };
    return m;
  };
  mats.clima = std({ color: '#dcddd9', roughness: 0.42, metalness: 0.1 });

  // Colocación ventana a ventana: aparece el vidrio y lo cruza en diagonal un reflejo estrecho, como el del
  // cielo que resbala por el paño al moverlo, con otro más fino detrás (≈ 25 % de un muro al sol: antes era una
  // mancha blanca ancha, ×1,4-1,8, que tapaba el vidrio)
  const GLSL_CARP = `
  float aqfDestello(vec3 p) {
    float g = (uCarp - (vAqfOrd * 0.7 + 0.1)) / 0.22;
    if (g <= 0.0 || g >= 1.0) return 0.0;
    vec3 c = 0.5 * (vAqfMin + vAqfMax), h = max(0.5 * (vAqfMax - vAqfMin), vec3(0.02));
    float a = h.x >= h.z ? (p.x - c.x) / h.x : (p.z - c.z) / h.z;
    float s = 0.5 * (a + (p.y - c.y) / h.y);
    float e = (s - mix(-1.6, 1.6, g)) / 0.07, e2 = (s - mix(-1.6, 1.6, g) + 0.26) / 0.03;
    return (exp(-e * e) + 0.45 * exp(-e2 * e2)) * sin(3.14159 * g);
  }`;

  /* Barandillas de vidrio: el reflejo entero y lo de detrás un poco atenuado (mezcla premultiplicada) */
  mats.cristal = std({ color: '#cfe0dc', roughness: 0.04, transparent: true, opacity: 1, depthWrite: false, premultipliedAlpha: true, envMapIntensity: 1 });
  mats.cristal.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uCarp: U.uCarp });
    conMundo(sh, { caja: true });
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uCarp;\n' + GLSL_CARP + '\nvoid main() {');
    DESPUES(sh, '#include <clipping_planes_fragment>', '  float aqfKv = smoothstep(vAqfOrd * 0.7 + 0.08, vAqfOrd * 0.7 + 0.2, uCarp);\n  if (aqfKv < 0.01) discard;');
    ANTES(sh, '#include <opaque_fragment>', `
  float aqfF = pow(1.0 - saturate(dot(normal, geometryViewDir)), 5.0);
  diffuseColor.a = aqfKv * (opacity * (0.1 + 0.9 * aqfF) + opacity * 0.05);
  outgoingLight = totalDiffuse * diffuseColor.a + totalSpecular * opacity * aqfKv + vec3(1.0, 0.97, 0.9) * 0.5 * aqfDestello(vAqfP);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <premultiplied_alpha_fragment>', '');
  };

  mats.ventana = crearVentana(datos, U, clip, GLSL_CARP);
  mats.corte = crearCorte(clip, U);
  mats.texturas = T;
  mats.U = U;
  return mats;
}

/* ───────────────────────── Vidrio con interiores trazados ─────────────────────────
   Interior mapping (Joost van Dongen, «Interior Mapping: A new technique for rendering realistic
   buildings», 2008), implementación propia: en vez de estancias falsas de tamaño fijo se traza la caja
   real de cada planta (con el tabique y los muebles de la maqueta) desde el punto del vidrio. Luz: la del
   cielo que entra, más débil hacia el fondo y en los rincones, y el sol que entra por los vanos (se mira por
   qué vano sale hacia el sol el rayo desde cada punto). Intersección rayo-caja por franjas (Kay y Kajiya).
   Por otra ventana se ve el exterior trazado: la tapia de la parcela, el césped junto a ella, el suelo, una
   banda de setos y árboles y el cielo (del horizonte al cénit), con la luz de la escena. */
function crearVentana(datos, U, clip, GLSL_CARP) {
  const v3 = (a) => `vec3(${a.map((x) => x.toFixed(3)).join(', ')})`;
  const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };   // Color ya en lineal
  const S = datos.salas, M = datos.muebles, V = datos.vanos, SO = datos.sombras || [];
  const P = datos.parcela || { x: 13.1, z0: -9.1, z1: 9.1, alto: 1.4 };
  const glslMuebles = M.length ? `
  const int NMU = ${M.length};
  const vec3 MU0[NMU] = vec3[NMU](${M.map((m) => v3(m.min)).join(', ')});
  const vec3 MU1[NMU] = vec3[NMU](${M.map((m) => v3(m.max)).join(', ')});
  const vec3 MUC[NMU] = vec3[NMU](${M.map((m) => v3(lin(m.color))).join(', ')});` : '';
  // vanos: (eje 0 = muro que corre en x, plano z = c; 1 = muro que corre en z, plano x = c), c, a0, a1 · (y0, y1)
  const glslVanos = `
  const int NVA = ${V.length};
  const vec4 VA[NVA] = vec4[NVA](${V.map((v) => `vec4(${v.eje === 'x' ? 0 : 1}.0, ${v.c.toFixed(3)}, ${v.a0.toFixed(3)}, ${v.a1.toFixed(3)})`).join(', ')});
  const vec2 VY[NVA] = vec2[NVA](${V.map((v) => `vec2(${v.y0.toFixed(3)}, ${v.y1.toFixed(3)})`).join(', ')});`;
  const glslSombras = SO.length ? `
  const int NSO = ${SO.length};
  const vec3 SO0[NSO] = vec3[NSO](${SO.map((m) => v3(m.min)).join(', ')});
  const vec3 SO1[NSO] = vec3[NSO](${SO.map((m) => v3(m.max)).join(', ')});` : '';
  const GLSL = `
  uniform vec3 uSolDir, uSolCol, uIrrCielo, uExterior;
  uniform float uCarp;
  ${glslSombras}
  const vec3 SA0 = ${v3(S[0].min)}, SA1 = ${v3(S[0].max)}, SB0 = ${v3(S[1].min)}, SB1 = ${v3(S[1].max)};
  const vec3 ALB_SUELO = ${v3(lin('#b9ad9c'))}, ALB_PARED = ${v3(lin('#e4e0d8'))}, ALB_TECHO = ${v3(lin('#eeeeec'))};
  ${glslMuebles}
  ${glslVanos}
  // Salida de una caja desde dentro (o desde su pared): t y normal hacia dentro de la cara
  float salidaCaja(vec3 o, vec3 inv, vec3 b0, vec3 b1, out vec3 n) {
    n = vec3(0.0);
    vec3 tA = (b0 - o) * inv, tB = (b1 - o) * inv, tF = max(tA, tB);
    float t = min(min(tF.x, tF.y), tF.z);
    n = t == tF.x ? vec3(-sign(inv.x), 0.0, 0.0) : t == tF.y ? vec3(0.0, -sign(inv.y), 0.0) : vec3(0.0, 0.0, -sign(inv.z));
    return t;
  }
  // Entrada en una caja desde fuera (slab method); -1 si no la toca
  // (n inicializada y un solo return, también en enVano y cortina: con returns dentro de bucles el compilador
  // de D3D avisaba de variable sin inicializar, X4000)
  float entradaCaja(vec3 o, vec3 inv, vec3 b0, vec3 b1, out vec3 n) {
    n = vec3(0.0);
    vec3 tA = (b0 - o) * inv, tB = (b1 - o) * inv, tN = min(tA, tB), tF = max(tA, tB);
    float t0 = max(max(tN.x, tN.y), tN.z), t1 = min(min(tF.x, tF.y), tF.z), r = -1.0;
    if (t0 <= t1 && t1 >= 0.0) {
      n = t0 == tN.x ? vec3(-sign(inv.x), 0.0, 0.0) : t0 == tN.y ? vec3(0.0, -sign(inv.y), 0.0) : vec3(0.0, 0.0, -sign(inv.z));
      r = t0;
    }
    return r;
  }
  // ¿El punto p de la cara de la sala con normal n cae en un vano? (los vanos atraviesan el muro)
  bool enVano(vec3 p, vec3 n) {
    bool r = false;
    for (int i = 0; i < NVA; i++) {
      vec4 v = VA[i];
      bool ejeX = v.x < 0.5;                                  // muro que corre en x (normal z)
      if (ejeX ? abs(n.z) < 0.5 : abs(n.x) < 0.5) continue;
      float c = ejeX ? p.z : p.x, a = ejeX ? p.x : p.z;
      if (abs(c - v.y) < 0.2 && a > v.z && a < v.w && p.y > VY[i].x && p.y < VY[i].y) { r = true; break; }
    }
    return r;
  }
  // Exterior visto por otra ventana: tapia de la parcela (blanca, con el sol que le dé), césped junto a ella,
  // suelo, una banda de setos y copas por encima de la tapia y el cielo, del horizonte con calima al cénit
  vec3 exteriorVentana(vec3 h, vec3 d) {
    vec3 E = uIrrCielo, Ls = uSolCol * max(uSolDir.y, 0.0);
    vec3 cielo = mix(E * vec3(0.36, 0.35, 0.33), E * vec3(0.17, 0.22, 0.31), smoothstep(0.0, 0.6, d.y));
    // tapia: planos x = ±${P.x.toFixed(2)} y z = ${P.z0.toFixed(2)} / ${P.z1.toFixed(2)} (la que se cruce antes)
    float tx = d.x > 0.0 ? (${P.x.toFixed(2)} - h.x) / d.x : (-${P.x.toFixed(2)} - h.x) / min(d.x, -1e-4);
    float tz = d.z > 0.0 ? (${P.z1.toFixed(2)} - h.z) / d.z : (${P.z0.toFixed(2)} - h.z) / min(d.z, -1e-4);
    float tw = min(tx, tz);
    vec3 nw = tx < tz ? vec3(-sign(d.x), 0.0, 0.0) : vec3(0.0, 0.0, -sign(d.z));
    float yw = h.y + d.y * tw;
    float tg = d.y < -1e-4 ? -h.y / d.y : 1e9;
    vec3 res = vec3(0.0);   // (un solo return por función: con varios, D3D avisaba de variable sin inicializar)
    if (tg < tw) {   // suelo antes que la tapia: césped cerca de ella, tierra y solado en el resto
      vec3 g = h + d * tg;
      float junto = 1.0 - smoothstep(1.4, 1.8, min(${P.x.toFixed(2)} - abs(g.x), min(g.z - ${P.z0.toFixed(2)}, ${P.z1.toFixed(2)} - g.z)));
      res = mix(uExterior, uExterior * vec3(0.55, 0.85, 0.5), junto);
    } else if (yw < ${P.alto.toFixed(2)}) {
      // tapia: algo más oscura abajo (la sombra del césped y el zócalo) y con su albardilla arriba
      float zoc = smoothstep(0.0, 0.6, yw), alb = step(${(P.alto - 0.06).toFixed(2)}, yw);
      res = vec3(0.7 / 3.14159) * (E * (0.45 + 0.2 * zoc) + uSolCol * max(dot(nw, uSolDir), 0.0) * (0.75 + 0.25 * zoc)) * (1.0 - 0.18 * alb);
    } else {
    // por encima de la tapia, el cielo de la escena desenfocado (el mismo HDRI que la ilumina, con su horizonte);
    // sin él, setos y copas (verde oscuro, a manchas) hasta unos metros y luego cielo
    #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
    res = textureLod(envMap, envMapRotation * d, roughnessToMip(0.22)).rgb * envMapIntensity;
    #else
    float copa = 1.0 - smoothstep(2.4, 4.2 + 1.6 * sin(dot(h + d * tw, vec3(1.7, 0.0, 1.3))), yw);
    res = mix(cielo, E * vec3(0.03, 0.045, 0.025) + Ls * vec3(0.012, 0.018, 0.009), copa);
    #endif
    }
    return res;
  }
  vec3 interiorVentana(vec3 o, vec3 d, vec3 nVid) {
    vec3 inv = 1.0 / (sign(d) * max(abs(d), vec3(1e-5)));
    bool alta = o.y > ${(S[1].min[1] - 0.15).toFixed(3)};
    vec3 b0 = alta ? SB0 : SA0, b1 = alta ? SB1 : SA1, n = vec3(0.0);
    float t = salidaCaja(o, inv, b0, b1, n);
    vec3 h = o + d * t;
    vec3 res = vec3(0.0);
    if (enVano(h, n)) res = exteriorVentana(h, d);
    else {
    // (con if y no con ?: anidado: el compilador de D3D avisaba de variable sin inicializar, X4000)
    vec3 alb = ALB_PARED;
    if (n.y > 0.5) alb = ALB_SUELO;
    else if (n.y < -0.5) alb = ALB_TECHO;
    float mu = 0.0;   // 1: el rayo da en un mueble
    ${M.length ? `for (int i = 0; i < NMU; i++) {
      vec3 nm = vec3(0.0); float tm = entradaCaja(o, inv, MU0[i], MU1[i], nm);
      if (tm > 0.0 && tm < t && (MU0[i].y > ${S[1].min[1].toFixed(3)} - 0.1) == alta) { t = tm; n = nm; alb = MUC[i]; mu = 1.0; }
    }
    h = o + d * t;` : ''}
    // Suelo de gres de 60 × 60 (como el de la casa) con junta fina y un poco de variación por pieza; en las
    // paredes, a veces un cuadro (marco oscuro, lienzo de color apagado con su «horizonte»). Variación por
    // secuencia de Weyl (número áureo), sin hashes trigonométricos. Las juntas se apagan de lejos (sin muaré).
    float lejosV = smoothstep(9.0, 16.0, length(o - cameraPosition));
    if (mu < 0.5 && n.y > 0.5) {
      vec2 tq = h.xz / 0.6, tc = floor(tq), tf = abs(fract(tq) - 0.5);
      float jun = smoothstep(0.484, 0.496, max(tf.x, tf.y)) * (1.0 - lejosV);
      alb *= (0.93 + 0.12 * fract(tc.x * 0.618034 + tc.y * 0.414214)) * (1.0 - 0.3 * jun);
    } else if (mu < 0.5 && abs(n.y) < 0.5) {
      float a = abs(n.z) > 0.5 ? h.x : h.z, yc = h.y - b0.y - 1.55;
      float ca = floor(a / 3.3 + 0.5);
      float hh = fract(ca * 0.618034 + (abs(n.z) > 0.5 ? 0.31 : 0.73) + b0.y * 0.414214);
      vec2 q = vec2(abs(a - ca * 3.3), abs(yc)), med = vec2(0.34 + 0.2 * hh, 0.31);
      if (hh > 0.38 && q.x < med.x && q.y < med.y) {
        vec3 lienzo = hh < 0.6 ? vec3(0.32, 0.17, 0.09) : hh < 0.82 ? vec3(0.1, 0.17, 0.26) : vec3(0.18, 0.21, 0.1);
        lienzo *= yc > 0.06 * sin(a * 3.1 + hh * 6.0) ? 1.45 : 0.85;
        alb = (q.x > med.x - 0.035 || q.y > med.y - 0.035) ? vec3(0.035, 0.03, 0.028) : lienzo;
      }
    }
    // Luz del cielo que entra (cae hacia el fondo; el techo y las caras que miran a la ventana, menos) y el
    // rebote del sol que entra por los vanos en suelo y paredes claras (≈ 4 % de su irradiancia)
    float prof = abs(dot(h - o, nVid));
    float cara = n.y > 0.5 ? 1.0 : n.y < -0.5 ? 0.45 : 0.75 + 0.25 * max(dot(n, nVid), 0.0);
    vec3 cieloDentro = mix(vec3(dot(uIrrCielo, vec3(0.2126, 0.7152, 0.0722))), uIrrCielo, 0.45) * vec3(1.05, 1.0, 0.93);   // rebota en suelo y paredes cálidos
    vec3 E = (cieloDentro * 0.35 * (0.35 + 0.65 * exp(-prof / 3.0)) + uSolCol * max(uSolDir.y, 0.0) * 0.05) * cara;
    E *= mix(vec3(1.0), vec3(1.12, 1.0, 0.82), smoothstep(1.0, 5.0, prof));   // hacia el fondo, luz más cálida
    // En las paredes, la luz baja hacia el techo y abajo calienta el rebote del suelo (antes, un plano uniforme)
    if (abs(n.y) < 0.5) {
      float hy = (h.y - b0.y) / max(b1.y - b0.y, 0.1);
      E *= mix(1.0, 0.68, smoothstep(0.35, 1.0, hy)) * mix(vec3(1.1, 1.0, 0.86), vec3(1.0), smoothstep(0.0, 0.4, hy));
    }
    // Rincones: más oscuros junto a las aristas de la sala
    vec3 dd = min(h - b0, b1 - h) + abs(n) * 9.0;
    float r1 = min(min(dd.x, dd.y), dd.z);
    E *= 0.55 + 0.45 * smoothstep(0.0, 0.7, r1);
    // Sombra de contacto en el suelo alrededor de cada mueble apoyado en él
    ${M.length ? `if (mu < 0.5 && n.y > 0.5) for (int i = 0; i < NMU; i++) {
      if (abs(MU0[i].y - h.y) > 0.15) continue;
      vec2 qm = max(max(MU0[i].xz - h.xz, h.xz - MU1[i].xz), 0.0);
      E *= mix(0.45, 1.0, smoothstep(0.0, 0.35, length(qm)));
    }` : ''}
    // Sol que entra por los vanos: el rayo hacia el sol sale de la sala por un vano
    float NoL = dot(n, uSolDir);
    if (NoL > 0.0) {
      vec3 ns = vec3(0.0); vec3 invS = 1.0 / (sign(uSolDir) * max(abs(uSolDir), vec3(1e-5)));
      float ts = salidaCaja(h + n * 0.01, invS, b0, b1, ns);
      vec3 hs = h + n * 0.01 + uSolDir * ts;
      if (enVano(hs, ns)) {
        float luz = 0.8;   // transmisión del vidrio; fuera, lo que tape el sol (porche)
        ${SO.length ? 'for (int i = 0; i < NSO; i++) { vec3 nn = vec3(0.0); if (entradaCaja(hs, invS, SO0[i], SO1[i], nn) > 0.0) luz = 0.0; }' : ''}
        E += uSolCol * NoL * luz;
      }
    }
    res = alb / 3.14159265 * E;
    }
    return res;
  }
  // Visillo: en unas ventanas sí y en otras no, corrido a un lado entre un 22 y un 52 % del vano, con pliegues
  // de unos 11 cm; devuelve su opacidad (0: sin tela) en ese punto del vidrio
  float cortina(vec3 p, vec3 nV) {
    float r = 0.0;
    for (int i = 0; i < NVA; i++) {
      vec4 v = VA[i];
      bool ejeX = v.x < 0.5;
      if (ejeX ? abs(nV.z) < 0.5 : abs(nV.x) < 0.5) continue;
      float c = ejeX ? p.z : p.x, a = ejeX ? p.x : p.z;
      if (abs(c - v.y) > 0.3 || a < v.z || a > v.w || p.y < VY[i].x || p.y > VY[i].y) continue;
      float hh = fract(float(i) * 0.618034 + 0.17);
      float u = (a - v.z) / max(v.w - v.z, 0.01), cub = 0.22 + 0.3 * fract(hh * 7.31);
      float m = 1.0 - smoothstep(cub - 0.02, cub + 0.01, hh < 0.65 ? u : 1.0 - u);
      r = hh < 0.3 ? 0.0 : m * (0.5 + 0.12 * sin(a * 57.1));
      break;
    }
    return r;
  }`;
  const m = new THREE.MeshStandardMaterial({ color: '#000000', roughness: 0.035, metalness: 0, transparent: true, opacity: 1,
    depthWrite: true, clippingPlanes: [clip], clipShadows: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSolDir: U.uSolDir, uSolCol: U.uSolCol, uIrrCielo: U.uIrrCielo, uExterior: U.uExterior, uCarp: U.uCarp });
    conMundo(sh, { caja: true });
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', GLSL + '\n' + GLSL_CARP + '\nvoid main() {');
    DESPUES(sh, '#include <clipping_planes_fragment>', '  float aqfKv = smoothstep(vAqfOrd * 0.7 + 0.08, vAqfOrd * 0.7 + 0.2, uCarp);\n  if (aqfKv < 0.01) discard;');
    DESPUES(sh, '#include <map_fragment>', '  diffuseColor.a *= aqfKv;');
    // El interior entra por el vidrio (transmisión ≈ 0,88 con un tinte verdoso muy leve) y lo que se
    // refleja lo pone la luz de three con el reflejo del cielo y el brillo del sol. Es doble acristalamiento:
    // cuatro caras, cada una con su Fresnel (Schlick, f0 = 0,04); sumadas sin coherencia (relaciones de
    // Stokes), R = 4F / (1 + 3F): ≈ 14 % de frente, ≈ 23 % a 60° y ≈ 55 % a 75°. Así la fachada lee vidrio.
    DESPUES(sh, '#include <emissivemap_fragment>', `
  { vec3 aqfV = normalize(vAqfP - cameraPosition), aqfNv = normalize(vAqfN);
    vec3 aqfNVid = dot(aqfNv, aqfV) < 0.0 ? aqfNv : -aqfNv;           // normal del vidrio hacia fuera
    float aqfF = 0.04 + 0.96 * pow(1.0 - saturate(dot(-aqfV, aqfNVid)), 5.0);
    float aqfR = 4.0 * aqfF / (1.0 + 3.0 * aqfF);
    vec3 aqfIn = interiorVentana(vAqfP, aqfV, aqfNVid);
    // el visillo, con la luz que le llega a través del vidrio (cielo y, si le da, el sol)
    vec3 aqfTela = vec3(0.85, 0.83, 0.79) / 3.14159265 * (uIrrCielo * 0.45 + uSolCol * max(dot(aqfNVid, uSolDir), 0.0) * 0.7);
    aqfIn = mix(aqfIn, aqfTela, cortina(vAqfP, aqfNVid));
    totalEmissiveRadiance += aqfIn * vec3(0.86, 0.9, 0.88) * (1.0 - aqfR);
    totalEmissiveRadiance += vec3(1.0, 0.97, 0.9) * 0.6 * aqfDestello(vAqfP); }`);
    // reflejo del entorno con las cuatro caras (ver arriba): three ya lo pesa con el Fresnel de una
    DESPUES(sh, '#include <lights_fragment_end>', `
  { float aqfC = abs(dot(normalize(vAqfP - cameraPosition), normalize(vAqfN)));
    float aqfF1 = 0.04 + 0.96 * pow(1.0 - aqfC, 5.0);
    reflectedLight.indirectSpecular *= 4.0 / (1.0 + 3.0 * aqfF1); }`);
  };
  return m;
}

/* ───────────────────────── Tapas de sección ─────────────────────────
   Técnica clásica: con el recorte activo se dibujan las caras traseras de las cajas cortadas; lo que se ve
   de ellas a través del corte es justo la sección. Aquí cada fragmento busca su punto en el plano de corte
   (el de su visual), comprueba que cae dentro de la planta de su caja (aCaja) y que la caja está cortada
   (aAltura) y escribe la profundidad de ese punto: así tapa bien, recibe AO plano y la trama queda pegada
   al plano. Relleno azul de plano, trama a 45° y contorno, en colores «des-revelados» por maqueta.js para
   que salgan exactos después del tono. Cada grupo (aGrupo: muros, estructura, vaso) tiene su nivel
   (uCortes); en los muros, la hilada de arriba va a medias (uMuro) y la tapa baja una hilada donde aún no
   ha llegado. */
function crearCorte(clip, U) {
  return new THREE.ShaderMaterial({
    name: 'corteP3', side: THREE.BackSide, clipping: true, clippingPlanes: [clip], fog: false,
    uniforms: {
      uCortes: { value: new THREE.Vector3(99, 99, 99) }, uMuro: U.uMuro, uRelleno: { value: new THREE.Color(0.02, 0.1, 0.18) },
      uTrama: { value: new THREE.Color(0.1, 0.6, 0.7) }, uBorde: { value: new THREE.Color(0.8, 0.95, 0.95) },
      // el vaso (grupo 2) se corta solo mientras se gunita y se ve de cerca: su tapa es del hormigón de la
      // gunita, más oscuro y con la trama suave (en azul se leía como una franja de gresite)
      uRellenoV: { value: new THREE.Color(0.2, 0.2, 0.19) }, uTramaV: { value: new THREE.Color(0.27, 0.26, 0.25) },
      uBordeV: { value: new THREE.Color(0.45, 0.44, 0.41) }
    },
    vertexShader: `
      #include <common>
      #include <clipping_planes_pars_vertex>
      attribute vec4 aCaja, aLadoA, aLadoB; attribute vec2 aAltura; attribute float aGrupo;
      varying vec4 vCaja, vLadoA, vLadoB; varying vec2 vAltura; varying vec3 vP; varying float vGrupo;
      void main() {
        vCaja = aCaja; vAltura = aAltura; vLadoA = aLadoA; vLadoB = aLadoB; vGrupo = aGrupo;
        vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <clipping_planes_pars_fragment>
      uniform mat4 projectionMatrix;
      uniform vec3 uCortes, uRelleno, uTrama, uBorde, uRellenoV, uTramaV, uBordeV; uniform vec4 uMuro;
      varying vec4 vCaja, vLadoA, vLadoB; varying vec2 vAltura; varying vec3 vP; varying float vGrupo;
      void main() {
        #include <clipping_planes_fragment>
        float uCorte = vGrupo < 0.5 ? uCortes.x : vGrupo < 1.5 ? uCortes.y : uCortes.z;
        if (vP.y > uCorte + 0.001) discard;                                          // recorte del grupo
        if (uCorte <= vAltura.x + 0.002 || uCorte >= vAltura.y - 0.002) discard;   // caja sin cortar
        if (cameraPosition.y <= uCorte) discard;                                     // desde abajo no se ve
        vec3 d = vP - cameraPosition;
        if (abs(d.y) < 1e-5) discard;
        vec3 c = cameraPosition + d * ((uCorte - cameraPosition.y) / d.y);
        // Hilada a medias: donde el paño aún no ha llegado, la tapa es la de la hilada de abajo
        if (vGrupo < 0.5 && uMuro.z < 1.0 && abs(uCorte - (uMuro.x + uMuro.y)) < 0.002) {
          float s = vCaja.z >= vCaja.w ? (c.x - vCaja.x + vCaja.z) / (2.0 * vCaja.z) : (c.z - vCaja.y + vCaja.w) / (2.0 * vCaja.w);
          if (s > uMuro.z) { uCorte = uMuro.x; c = cameraPosition + d * ((uCorte - cameraPosition.y) / d.y); }
        }
        // Metros por píxel de c.x y c.z en pantalla (el plano se ve en escorzo: cada eje, el suyo)
        float mx = length(vec2(dFdx(c.x), dFdy(c.x))), mz = length(vec2(dFdx(c.z), dFdy(c.z)));
        vec2 e = vCaja.zw - abs(c.xz - vCaja.xy);                 // distancia a los lados de la planta
        if (min(e.x / mx, e.y / mz) < -0.5) discard;               // la visual no corta esta caja en el plano
        vec4 q = projectionMatrix * viewMatrix * vec4(c, 1.0);
        gl_FragDepth = clamp(q.z / q.w * 0.5 + 0.5, 0.0, 1.0);
        // Trama a 45° de 1 px, cada 12 cm de cerca; de lejos se queda una raya de cada dos (fundido entre
        // niveles, como un mipmap) para que entre rayas haya siempre al menos 7 px
        float s0 = (c.x + c.z) / 0.12, g0 = max(length(vec2(dFdx(s0), dFdy(s0))), 1e-5);   // rayas por píxel
        float niv = max(0.0, log2(g0 * 7.0)), n0 = floor(niv);
        float s1 = s0 * exp2(-n0), w1 = g0 * exp2(-n0);
        float t1 = clamp(1.0 - (0.5 - abs(fract(s1) - 0.5)) / w1, 0.0, 1.0);
        float t2 = clamp(1.0 - (0.5 - abs(fract(s1 * 0.5) - 0.5)) / (w1 * 0.5), 0.0, 1.0);
        float trama = mix(t1, t2, niv - n0);
        // Contorno de 1 px solo en los lados que dan al aire: donde sigue otra pieza cortada a esta altura
        // (vLadoA < corte < vLadoB), no hay contorno y el muro hecho de varias piezas sale de una pieza
        vec4 dL = vec4(c.x - (vCaja.x - vCaja.z), (vCaja.x + vCaja.z) - c.x, c.z - (vCaja.y - vCaja.w), (vCaja.y + vCaja.w) - c.z);
        dL /= vec4(mx, mx, mz, mz);                                // en píxeles
        vec4 sigue = step(vLadoA, vec4(uCorte)) * step(vec4(uCorte), vLadoB);
        dL += sigue * 1e4;
        float borde = clamp(1.5 - min(min(dL.x, dL.y), min(dL.z, dL.w)), 0.0, 1.0);
        bool vaso = vGrupo > 1.5;
        vec3 col = vaso ? mix(uRellenoV, uTramaV, trama * 0.5) : mix(uRelleno, uTrama, trama * 0.75);
        col = mix(col, vaso ? uBordeV : uBorde, borde);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

/* ───────────────────────── Carga de texturas por fases ─────────────────────────
   512 px en todos los niveles: a la distancia de la maqueta (≈ 1,7 cm por píxel) y en los planos de las
   fichas (≈ 1 cm) ya sobra; 1k no se distingue y pesa cuatro veces más. En móvil, las de la obra sin
   mapa de normales ni ARM (solo el color): ≈ 0,2 MB en vez de 0,9 MB. */
const _cargador = new THREE.TextureLoader();
function cargarImagen(ruta, espacio, aniso) {
  return new Promise((ok) => _cargador.load(N.rutaRecurso(ruta), (t) => {
    Object.assign(t, { colorSpace: espacio, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: aniso });
    ok(t);
  }, undefined, () => ok(null)));
}
export async function cargarMapas(nombre, { carpeta = 'texturas', soloColor = false, renderer = null } = {}) {
  const aniso = Math.min(8, renderer ? renderer.capabilities.getMaxAnisotropy() : 4), r = `${carpeta}/${nombre}/`;
  const [map, normalMap, armMap] = await Promise.all([cargarImagen(r + 'color_512.webp', THREE.SRGBColorSpace, aniso),
    soloColor ? null : cargarImagen(r + 'normal_512.jpg', THREE.NoColorSpace, aniso), soloColor ? null : cargarImagen(r + 'arm_512.jpg', THREE.NoColorSpace, aniso)]);
  return { map, normalMap, armMap };
}
export async function cargarTexturas(mats, renderer, { movil = false } = {}) {
  const T = mats.texturas;
  const lista = [['revoco-blanco', T.revoco], ['travertino', T.travertino], ['gresite-mosaico', T.gresite],
    ['madera-tecnica', T.madera], ['cesped', T.cesped], ['tierra', T.tierra],
    ['ladrillo-ceramico', T.ladrillo, movil], ['hormigon-encofrado', T.hormigon, movil], ['hormigon-proyectado', T.proyectado, movil],
    ['tierra-talud', T.talud, movil], ['encofrado-tablas', T.tablas, true]];
  await Promise.all(lista.map(async ([nombre, ranura, soloColor]) => {
    const m = await cargarMapas(nombre, { soloColor, renderer });
    if (m.map) ranura.col.value = m.map;
    if (m.normalMap) ranura.nor.value = m.normalMap;
    if (m.armMap) ranura.arm.value = m.armMap;
    for (const t of [m.map, m.normalMap, m.armMap]) if (t) renderer.initTexture(t);
  }));
  return true;
}
