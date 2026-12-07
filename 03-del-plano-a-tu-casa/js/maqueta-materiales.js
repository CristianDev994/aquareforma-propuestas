/* Aquareforma — Propuesta 3 · materiales de la maqueta (módulo ES que importa js/maqueta.js)

   - Cajas con biseles solo en las aristas exteriores (las que no tocan otra caja), para que las juntas
     entre piezas coplanarias (peldaños, machones junto a una ventana, esquinas de muros) no salgan como
     ranuras. Las aristas del plano y el proxy de profundidad siguen saliendo de la caja recta.
   - Materiales PBR con las texturas CC0 de assets/3d/texturas, proyectadas en coordenadas de mundo por
     el eje dominante de la normal (las caras son de cajas alineadas con los ejes): revoco, porcelánico con
     juntas, coronación de travertino, gresite con capa de barniz (clearcoat), madera, césped.
   - Vidrio de ventana con interiores trazados («interior mapping»): las estancias reales de la casa (cajas
     de cada planta, tabique y muebles) con su luz, rincones y manchas de sol que entran por los vanos.
   - Tapas de sección: donde el plano de obra corta un muro, la cara de corte en el lenguaje del plano
     (relleno azul, trama a 45° y contorno), a la profundidad real del corte.

   Todo el código es propio. Técnicas publicadas que se reimplementan (citadas junto al código): interior
   mapping (Joost van Dongen, 2008), tapas de sección por caras traseras (técnica clásica de recorte con
   planos), intersección rayo-caja por franjas («slab method», Kay y Kajiya, 1986). */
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

// Inyección común en MeshStandard/PhysicalMaterial: posición y normal de mundo para el fragmento
function conMundo(sh) {
  sh.vertexShader = 'varying vec3 vAqfP;\nvarying vec3 vAqfN;\n' + sh.vertexShader.replace('#include <project_vertex>',
    '#include <project_vertex>\n  vAqfP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vAqfN = normalize(mat3(modelMatrix) * objectNormal);');
}
const ANTES = (sh, trozo, codigo) => { sh.fragmentShader = sh.fragmentShader.replace(trozo, codigo + '\n' + trozo); };
const DESPUES = (sh, trozo, codigo) => { sh.fragmentShader = sh.fragmentShader.replace(trozo, trozo + '\n' + codigo); };

/* ───────────────────────── Texturas (se cargan por fases; mientras, neutras) ───────────────────────── */
function neutra(r, g, b, a = 255) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, needsUpdate: true });
  return t;
}
/** Uniformes de textura de un material CC0 (col, nor, arm), neutros hasta que carguen. */
function ranuras(lumColor = 200) {
  const col = neutra(lumColor, lumColor, lumColor); col.colorSpace = THREE.SRGBColorSpace;
  return { col: { value: col }, nor: { value: neutra(128, 128, 255) }, arm: { value: neutra(255, 200, 0) } };
}

/* ───────────────────────── Fábrica de materiales ─────────────────────────
   datos: { clip, pisc: { PX0, PX1, PZ0, PZ1, D0, D1 }, salas: [{ min, max }], muebles: [{ min, max, color }],
            vanos: [{ eje, c, a0, a1, y0, y1 }], solado: { x0, z0 } } */
export function crearMateriales(datos) {
  const { clip, pisc } = datos;
  const ruido = N.glsl('fbm', 'ruidoValor');
  const RUIDO_OK = '\n' + ruido + '\n';
  // Uniformes compartidos (sol y cielo los pone maqueta.js cuando llega el HDR)
  const U = {
    uSolDir: { value: new THREE.Vector3(-0.45, 0.72, 0.53).normalize() },
    uSolCol: { value: new THREE.Vector3(9, 8.6, 8) },
    uIrrCielo: { value: new THREE.Vector3(2.6, 2.9, 3.2) },     // irradiancia del cielo sobre un plano horizontal
    uExterior: { value: new THREE.Vector3(0.9, 0.9, 0.86) },    // radiancia del exterior visto por otra ventana
    uObra: { value: 1 },                                         // 0 obra gris · 1 acabado
    uCesped: { value: 1 }                                        // 0 tierra · 1 césped
  };
  const T = {
    revoco: ranuras(215), travertino: ranuras(220), gresite: ranuras(180), madera: ranuras(120),
    cesped: ranuras(110), tierra: ranuras(100)   // 100: la luminancia media de la textura de tierra (0,127 lineal)
  };
  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.9, metalness: 0, clippingPlanes: [clip], clipShadows: true }, o));
  const phy = (o) => new THREE.MeshPhysicalMaterial(Object.assign({ roughness: 0.9, metalness: 0, clippingPlanes: [clip], clipShadows: true }, o));
  const mats = {};

  /* Revoco blanco (Plaster001): moteado de la textura al 55 % (pintura sobre revoco), manchas grandes muy
     suaves y el zócalo un poco más sucio. El color del material (gris de obra → blanco) lo mueve maqueta.js. */
  mats.blanco = std({ color: '#9aa1a3', roughness: 0.9 });
  mats.blanco.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTCol: T.revoco.col, uTNor: T.revoco.nor, uTArm: T.revoco.arm });
    conMundo(sh);
    sh.fragmentShader = 'varying vec3 vAqfP;\nvarying vec3 vAqfN;\nuniform sampler2D uTCol, uTNor, uTArm;\n' + RUIDO_OK + GLSL_MARCO + sh.fragmentShader;
    DESPUES(sh, '#include <map_fragment>', `
  vec3 aqfN = normalize(vAqfN); vec2 aqfUv; vec3 aqfT, aqfB;
  marcoEje(vAqfP / 1.4, aqfN, aqfUv, aqfT, aqfB);
  vec4 aqfArm = texture(uTArm, aqfUv);
  float aqfVar = 1.0 + 0.55 * (lumi(texture(uTCol, aqfUv).rgb) / 0.658 - 1.0);
  aqfVar *= 1.0 + 0.05 * (ruidoValor(vAqfP * 0.45) - 0.5);
  aqfVar *= 1.0 - 0.07 * (1.0 - smoothstep(0.03, 0.5, vAqfP.y)) * (1.0 - abs(aqfN.y));
  diffuseColor.rgb *= aqfVar;`);
    DESPUES(sh, '#include <roughnessmap_fragment>', '  roughnessFactor = mix(0.8, 0.97, smoothstep(0.67, 0.9, aqfArm.g));');
    DESPUES(sh, '#include <normal_fragment_maps>', '  normal = normalize((viewMatrix * vec4(conRelieve(texture(uTNor, aqfUv).xyz, aqfT, aqfB, aqfN, 0.7), 0.0)).xyz);');
  };

  /* Porcelánico de exterior 60 × 60 con juntas de 4 mm, alineado con la casa: cada pieza toma un trozo del
     travertino con poco contraste (porcelánico imitación piedra), un tono algo distinto y su rugosidad. */
  const SX = datos.solado.x0.toFixed(3), SZ = datos.solado.z0.toFixed(3);
  mats.solado = std({ color: '#9ea4a5', roughness: 0.55 });
  mats.solado.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTCol: T.travertino.col, uTNor: T.travertino.nor });
    conMundo(sh);
    sh.fragmentShader = 'varying vec3 vAqfP;\nvarying vec3 vAqfN;\nuniform sampler2D uTCol, uTNor;\n' + RUIDO_OK + GLSL_MARCO + sh.fragmentShader;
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
     la pieza, juntas finas y la arista del vaso redondeada (bisel de la caja). */
  const { PX0, PX1, PZ0, PZ1 } = pisc;
  mats.coronacion = std({ color: '#9ea4a5', roughness: 0.6 });
  mats.coronacion.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTCol: T.travertino.col, uTNor: T.travertino.nor });
    conMundo(sh);
    sh.fragmentShader = 'varying vec3 vAqfP;\nvarying vec3 vAqfN;\nuniform sampler2D uTCol, uTNor;\n' + RUIDO_OK + GLSL_MARCO + sh.fragmentShader;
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

  /* Gresite (Tiles132A: placa de 30 cm con teselas de 2,5 cm), proyectado igual que en el trazado del agua
     (maqueta-agua.js) para que las paredes casen en la línea de agua. Capa de barniz: tesela de vidrio. */
  mats.gresite = phy({ color: '#ffffff', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 });
  mats.gresite.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTCol: T.gresite.col, uTNor: T.gresite.nor, uTArm: T.gresite.arm, uObra: U.uObra });
    conMundo(sh);
    sh.fragmentShader = 'varying vec3 vAqfP;\nvarying vec3 vAqfN;\nuniform sampler2D uTCol, uTNor, uTArm;\nuniform float uObra;\n' + GLSL_MARCO + sh.fragmentShader;
    DESPUES(sh, '#include <map_fragment>', `
  vec3 aqfN = normalize(vAqfN); vec2 aqfUv; vec3 aqfT, aqfB;
  marcoEje(vAqfP / 0.3, aqfN, aqfUv, aqfT, aqfB);
  vec4 aqfArm = texture(uTArm, aqfUv);
  diffuseColor.rgb = mix(diffuse, texture(uTCol, aqfUv).rgb, uObra);`);
    DESPUES(sh, '#include <roughnessmap_fragment>', '  roughnessFactor = mix(0.85, mix(0.12, 0.8, aqfArm.g), uObra);');
    DESPUES(sh, '#include <normal_fragment_maps>', '  normal = normalize((viewMatrix * vec4(conRelieve(texture(uTNor, aqfUv).xyz, aqfT, aqfB, aqfN, uObra), 0.0)).xyz);');
    DESPUES(sh, '#include <lights_physical_fragment>', '  material.clearcoat *= uObra;');
  };

  /* Madera de las tumbonas (listones a lo largo de la pieza) */
  mats.madera = std({ color: '#ffffff', roughness: 0.75 });
  mats.madera.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTCol: T.madera.col, uTNor: T.madera.nor });
    conMundo(sh);
    sh.fragmentShader = 'varying vec3 vAqfP;\nvarying vec3 vAqfN;\nuniform sampler2D uTCol, uTNor;\n' + GLSL_MARCO + sh.fragmentShader;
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
     repetición, color más uniforme que el natural; durante la obra, tierra (brown_mud_dry). */
  mats.cesped = std({ color: '#ffffff', roughness: 0.95 });
  mats.cesped.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTCol: T.cesped.col, uTNor: T.cesped.nor, uTTie: T.tierra.col, uCesped: U.uCesped });
    conMundo(sh);
    sh.fragmentShader = 'varying vec3 vAqfP;\nvarying vec3 vAqfN;\nuniform sampler2D uTCol, uTNor, uTTie;\nuniform float uCesped;\n' + RUIDO_OK + GLSL_MARCO + sh.fragmentShader;
    DESPUES(sh, '#include <map_fragment>', `
  vec3 aqfN = normalize(vAqfN); vec2 aqfUv; vec3 aqfT, aqfB;
  marcoEje(vAqfP, aqfN, aqfUv, aqfT, aqfB);
  float aqfM = smoothstep(-0.35, 0.35, fbm(vAqfP.xz * 0.22, 2));
  vec3 aqfG = mix(texture(uTCol, aqfUv / 1.1).rgb, texture(uTCol, mat2(0.8, 0.6, -0.6, 0.8) * aqfUv / 2.7 + 0.37).rgb, aqfM);
  aqfG = mix(vec3(lumi(aqfG)), aqfG, 0.75) * vec3(0.95, 1.08, 1.25) * (0.93 + 0.12 * fbm(vAqfP.xz * 0.07 + 5.0, 2));
  vec3 aqfTi = texture(uTTie, aqfUv / 1.3).rgb;
  aqfTi = mix(vec3(lumi(aqfTi)), aqfTi, 0.55) * 1.45;           // tierra de obra, menos rojiza que la del recurso
  diffuseColor.rgb = mix(aqfTi, aqfG * 1.12, uCesped);`);
    DESPUES(sh, '#include <normal_fragment_maps>', '  normal = normalize((viewMatrix * vec4(conRelieve(texture(uTNor, aqfUv / 1.1).xyz, aqfT, aqfB, aqfN, 0.6), 0.0)).xyz);');
  };

  /* Aluminio lacado antracita (dieléctrico con algo de metal: brillo de carpintería) */
  mats.perfil = std({ color: '#2b3034', roughness: 0.38, metalness: 0.35 });
  mats.interior = std({ color: '#cbc4b8', roughness: 0.8 });
  mats.mueble = std({ color: '#d8d3ca', roughness: 0.5 });
  mats.suelo = std({ color: '#b9ad9c', roughness: 0.45 });

  /* Barandillas de vidrio: el reflejo entero y lo de detrás un poco atenuado (mezcla premultiplicada) */
  mats.cristal = std({ color: '#cfe0dc', roughness: 0.04, transparent: true, opacity: 0, depthWrite: false, premultipliedAlpha: true, envMapIntensity: 1 });
  mats.cristal.onBeforeCompile = (sh) => {
    ANTES(sh, '#include <opaque_fragment>', `
  float aqfF = pow(1.0 - saturate(dot(normal, geometryViewDir)), 5.0);
  diffuseColor.a = opacity * (0.1 + 0.9 * aqfF) + opacity * 0.05;
  outgoingLight = totalDiffuse * diffuseColor.a + totalSpecular * opacity;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <premultiplied_alpha_fragment>', '');
  };

  mats.ventana = crearVentana(datos, U, clip);
  mats.corte = crearCorte(clip);
  mats.texturas = T;
  mats.U = U;
  return mats;
}

/* ───────────────────────── Vidrio con interiores trazados ─────────────────────────
   Interior mapping (Joost van Dongen, «Interior Mapping: A new technique for rendering realistic
   buildings», 2008), implementación propia: en vez de estancias falsas de tamaño fijo se traza la caja
   real de cada planta (con el tabique y los muebles de la maqueta) desde el punto del vidrio. Luz: la del
   cielo que entra, más débil hacia el fondo y en los rincones, y el sol que entra por los vanos (se mira por
   qué vano sale hacia el sol el rayo desde cada punto). Intersección rayo-caja por franjas (Kay y Kajiya). */
function crearVentana(datos, U, clip) {
  const v3 = (a) => `vec3(${a.map((x) => x.toFixed(3)).join(', ')})`;
  const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };   // Color ya en lineal
  const S = datos.salas, M = datos.muebles, V = datos.vanos, SO = datos.sombras || [];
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
  ${glslSombras}
  const vec3 SA0 = ${v3(S[0].min)}, SA1 = ${v3(S[0].max)}, SB0 = ${v3(S[1].min)}, SB1 = ${v3(S[1].max)};
  const vec3 ALB_SUELO = ${v3(lin('#b9ad9c'))}, ALB_PARED = ${v3(lin('#e4e0d8'))}, ALB_TECHO = ${v3(lin('#eeeeec'))};
  ${glslMuebles}
  ${glslVanos}
  // Salida de una caja desde dentro (o desde su pared): t y normal hacia dentro de la cara
  float salidaCaja(vec3 o, vec3 inv, vec3 b0, vec3 b1, out vec3 n) {
    vec3 tA = (b0 - o) * inv, tB = (b1 - o) * inv, tF = max(tA, tB);
    float t = min(min(tF.x, tF.y), tF.z);
    n = t == tF.x ? vec3(-sign(inv.x), 0.0, 0.0) : t == tF.y ? vec3(0.0, -sign(inv.y), 0.0) : vec3(0.0, 0.0, -sign(inv.z));
    return t;
  }
  // Entrada en una caja desde fuera (slab method); -1 si no la toca
  float entradaCaja(vec3 o, vec3 inv, vec3 b0, vec3 b1, out vec3 n) {
    vec3 tA = (b0 - o) * inv, tB = (b1 - o) * inv, tN = min(tA, tB), tF = max(tA, tB);
    float t0 = max(max(tN.x, tN.y), tN.z), t1 = min(min(tF.x, tF.y), tF.z);
    if (t0 > t1 || t1 < 0.0) return -1.0;
    n = t0 == tN.x ? vec3(-sign(inv.x), 0.0, 0.0) : t0 == tN.y ? vec3(0.0, -sign(inv.y), 0.0) : vec3(0.0, 0.0, -sign(inv.z));
    return t0;
  }
  // ¿El punto p de la cara de la sala con normal n cae en un vano? (los vanos atraviesan el muro)
  bool enVano(vec3 p, vec3 n) {
    for (int i = 0; i < NVA; i++) {
      vec4 v = VA[i];
      bool ejeX = v.x < 0.5;                                  // muro que corre en x (normal z)
      if (ejeX ? abs(n.z) < 0.5 : abs(n.x) < 0.5) continue;
      float c = ejeX ? p.z : p.x, a = ejeX ? p.x : p.z;
      if (abs(c - v.y) < 0.2 && a > v.z && a < v.w && p.y > VY[i].x && p.y < VY[i].y) return true;
    }
    return false;
  }
  vec3 interiorVentana(vec3 o, vec3 d, vec3 nVid) {
    vec3 inv = 1.0 / (sign(d) * max(abs(d), vec3(1e-5)));
    bool alta = o.y > ${(S[1].min[1] - 0.15).toFixed(3)};
    vec3 b0 = alta ? SB0 : SA0, b1 = alta ? SB1 : SA1, n;
    float t = salidaCaja(o, inv, b0, b1, n);
    vec3 h = o + d * t;
    // Por otra ventana se ve el exterior: suelo y jardín hacia abajo, cielo hacia arriba
    if (enVano(h, n)) return mix(uExterior, uIrrCielo * 0.42, smoothstep(-0.05, 0.35, d.y));
    vec3 alb = n.y > 0.5 ? ALB_SUELO : n.y < -0.5 ? ALB_TECHO : ALB_PARED;
    ${M.length ? `for (int i = 0; i < NMU; i++) {
      vec3 nm; float tm = entradaCaja(o, inv, MU0[i], MU1[i], nm);
      if (tm > 0.0 && tm < t && (MU0[i].y > ${S[1].min[1].toFixed(3)} - 0.1) == alta) { t = tm; n = nm; alb = MUC[i]; }
    }
    h = o + d * t;` : ''}
    // Luz del cielo que entra (cae hacia el fondo; el techo y las caras que miran a la ventana, menos) y el
    // rebote del sol que entra por los vanos en suelo y paredes claras (≈ 4 % de su irradiancia)
    float prof = abs(dot(h - o, nVid));
    float cara = n.y > 0.5 ? 1.0 : n.y < -0.5 ? 0.6 : 0.75 + 0.25 * max(dot(n, nVid), 0.0);
    vec3 cieloDentro = mix(vec3(dot(uIrrCielo, vec3(0.2126, 0.7152, 0.0722))), uIrrCielo, 0.45) * vec3(1.05, 1.0, 0.93);   // rebota en suelo y paredes cálidos
    vec3 E = (cieloDentro * 0.35 * (0.35 + 0.65 * exp(-prof / 3.0)) + uSolCol * max(uSolDir.y, 0.0) * 0.05) * cara;
    // Rincones: más oscuros junto a las aristas de la sala
    vec3 dd = min(h - b0, b1 - h) + abs(n) * 9.0;
    float r1 = min(min(dd.x, dd.y), dd.z);
    E *= 0.55 + 0.45 * smoothstep(0.0, 0.7, r1);
    // Sol que entra por los vanos: el rayo hacia el sol sale de la sala por un vano
    float NoL = dot(n, uSolDir);
    if (NoL > 0.0) {
      vec3 ns; vec3 invS = 1.0 / (sign(uSolDir) * max(abs(uSolDir), vec3(1e-5)));
      float ts = salidaCaja(h + n * 0.01, invS, b0, b1, ns);
      vec3 hs = h + n * 0.01 + uSolDir * ts;
      if (enVano(hs, ns)) {
        float luz = 0.8;   // transmisión del vidrio; fuera, lo que tape el sol (porche)
        ${SO.length ? 'for (int i = 0; i < NSO; i++) { vec3 nn; if (entradaCaja(hs, invS, SO0[i], SO1[i], nn) > 0.0) luz = 0.0; }' : ''}
        E += uSolCol * NoL * luz;
      }
    }
    return alb / 3.14159265 * E;
  }`;
  const m = new THREE.MeshStandardMaterial({ color: '#000000', roughness: 0.035, metalness: 0, transparent: true, opacity: 0,
    depthWrite: true, clippingPlanes: [clip], clipShadows: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSolDir: U.uSolDir, uSolCol: U.uSolCol, uIrrCielo: U.uIrrCielo, uExterior: U.uExterior });
    conMundo(sh);
    sh.fragmentShader = 'varying vec3 vAqfP;\nvarying vec3 vAqfN;\n' + GLSL + '\n' + sh.fragmentShader;
    // El interior entra por el vidrio (transmisión ≈ 0,88 con un tinte verdoso muy leve) y lo que se
    // refleja (Fresnel, f0 = 0,04) lo pone la luz de three con el reflejo del cielo y el brillo del sol
    DESPUES(sh, '#include <emissivemap_fragment>', `
  { vec3 aqfV = normalize(vAqfP - cameraPosition), aqfNv = normalize(vAqfN);
    vec3 aqfNVid = dot(aqfNv, aqfV) < 0.0 ? aqfNv : -aqfNv;           // normal del vidrio hacia fuera
    float aqfF = 0.04 + 0.96 * pow(1.0 - saturate(dot(-aqfV, aqfNVid)), 5.0);
    totalEmissiveRadiance += interiorVentana(vAqfP, aqfV, aqfNVid) * vec3(0.86, 0.9, 0.88) * (1.0 - aqfF); }`);
  };
  return m;
}

/* ───────────────────────── Tapas de sección ─────────────────────────
   Técnica clásica: con el recorte activo se dibujan las caras traseras de las cajas cortadas; lo que se ve
   de ellas a través del corte es justo la sección. Aquí cada fragmento busca su punto en el plano de corte
   (el de su visual), comprueba que cae dentro de la planta de su caja (aCaja) y que la caja está cortada
   (aAltura) y escribe la profundidad de ese punto: así tapa bien, recibe AO plano y la trama queda pegada
   al plano. Relleno azul de plano, trama a 45° y contorno, en colores «des-revelados» por maqueta.js para
   que salgan exactos después del tono. */
function crearCorte(clip) {
  return new THREE.ShaderMaterial({
    name: 'corteP3', side: THREE.BackSide, clipping: true, clippingPlanes: [clip], fog: false,
    uniforms: {
      uCorte: { value: 0 }, uRelleno: { value: new THREE.Color(0.02, 0.1, 0.18) },
      uTrama: { value: new THREE.Color(0.1, 0.6, 0.7) }, uBorde: { value: new THREE.Color(0.8, 0.95, 0.95) }
    },
    vertexShader: `
      #include <common>
      #include <clipping_planes_pars_vertex>
      attribute vec4 aCaja, aLadoA, aLadoB; attribute vec2 aAltura;
      varying vec4 vCaja, vLadoA, vLadoB; varying vec2 vAltura; varying vec3 vP;
      void main() {
        vCaja = aCaja; vAltura = aAltura; vLadoA = aLadoA; vLadoB = aLadoB;
        vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <clipping_planes_pars_fragment>
      uniform mat4 projectionMatrix;
      uniform float uCorte; uniform vec3 uRelleno, uTrama, uBorde;
      varying vec4 vCaja, vLadoA, vLadoB; varying vec2 vAltura; varying vec3 vP;
      void main() {
        #include <clipping_planes_fragment>
        if (uCorte <= vAltura.x + 0.002 || uCorte >= vAltura.y - 0.002) discard;   // caja sin cortar
        if (cameraPosition.y <= uCorte) discard;                                     // desde abajo no se ve
        vec3 d = vP - cameraPosition;
        if (abs(d.y) < 1e-5) discard;
        vec3 c = cameraPosition + d * ((uCorte - cameraPosition.y) / d.y);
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
        vec3 col = mix(uRelleno, uTrama, trama * 0.75);
        col = mix(col, uBorde, borde);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

/* ───────────────────────── Carga de texturas por fases ─────────────────────────
   512 px en todos los niveles: a la distancia de la maqueta (≈ 1,7 cm por píxel) y en los planos de las
   fichas (≈ 1 cm) ya sobra; 1k no se distingue y pesa cuatro veces más. */
export async function cargarTexturas(mats, renderer) {
  const T = mats.texturas;
  const lista = [['revoco-blanco', T.revoco], ['travertino', T.travertino], ['gresite-mosaico', T.gresite],
    ['madera-tecnica', T.madera], ['cesped', T.cesped], ['tierra', T.tierra]];
  await Promise.all(lista.map(async ([nombre, ranura]) => {
    const m = await N.cargarMaterial(nombre, { resolucion: '512', renderer });
    if (m.map) ranura.col.value = m.map;
    if (m.normalMap) ranura.nor.value = m.normalMap;
    if (m.armMap) ranura.arm.value = m.armMap;
    for (const t of [m.map, m.normalMap, m.armMap]) if (t) renderer.initTexture(t);
  }));
  return true;
}
