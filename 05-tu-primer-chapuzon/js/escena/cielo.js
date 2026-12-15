/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · cielo.js
   Cielo, luz e iluminación por imagen (IBL) por horas: mediodía, tarde, hora dorada, hora azul y noche.
   - Las horas de sol (mediodía, tarde y dorada) son un cielo despejado de verano calculado aquí mismo: el
     modelo analítico de Preetham, Shirley y Smits (1999) en la forma de Sky.js de three.js (MIT). No
     depende de ninguna descarga. El sol puede ir a cualquier altura (el time-lapse de la obra lo mueve y acaba
     en la hora dorada del primer baño) y la luz del sol (color e intensidad), el entorno, el fondo, la
     niebla y la exposición salen del mismo modelo. Las nubes del panorama de Kloofendal se proyectan
     sobre el cielo y su reflejo, sin cambiar la posición del sol ni detener la carga de la escena.
   - La hora azul es un cielo HDR CC0 de Poly Haven (assets/3d/hdri, ver CREDITOS.md) cargado con
     cargarCielo() del núcleo: entorno prefiltrado (PMREM), fondo JPG y sol medido en el propio HDR. Solo
     se ve un momento, al encender los LED, de camino a la noche.
   - La noche es procedural: degradado, resplandor de la costa, luna y estrellas (código propio).
   - Mezclador de entorno: un cubo PMREM propio (mismo tamaño y niveles que los de three) que en cada
     nivel mezcla dos fuentes (físico, HDR o procedural). scene.environment siempre apunta a él, así que
     cambiar de hora no recompila ningún material.
   - Fondo propio (triángulo a pantalla completa) que mezcla igual los dos cielos visibles.
   Código propio salvo el modelo de cielo (citado). Convenio equirectangular y giro del fondo: los del
   núcleo (cargarCielo, crearFondo).
   ========================================================================== */
import * as THREE from 'three';
import * as N from 'aqf3d';
import { C, clamp, lerp } from './base.js';

const G = Math.PI / 180;
const TAM = 256, MAX_LOD = Math.log2(TAM) - 3;   // como PMREMGenerator de three r187 (MIN_SIZE 256, LOD_MIN 3)

/* Horas. azimut: hacia dónde queda el sol (o el resplandor) en la escena, en grados de atan2(z, x):
   +z es el mar y, mirando al mar desde el jardín, −x queda a la derecha. clave: brillo (antes del tono)
   que tendría un suelo blanco horizontal; con ella se calcula la exposición a partir de la luz medida.
   fisico: cielo despejado calculado (elevación del sol en grados, turbidez, Rayleigh, Mie y su asimetría
   g); su exposición es la de la hora y la escala de la luz se ajusta para llegar a la clave (como haría
   una cámara). solMin: intensidad mínima de la luz direccional cuando el sol del HDR está velado (no hay
   disco que medir). entorno: escala de la luz del cielo (IBL) frente al sol, para que el sol bajo mande y
   las sombras se lean. proc: cielo procedural (colores tal como se ven) para el primer fotograma de las
   horas HDR y para la noche. sierra: tinte de las siluetas lejanas. */
export const HORAS = {
  mediodia: {
    fisico: { elev: 58 }, azimut: 150, noche: 0,
    proc: { cenit: '#3F7CC4', horizonte: '#CFE3EF', suelo: '#8FA3B3', brillo: '#FFF6E2', dir: null, ancho: 24, fuerza: 0.5 }
  },
  // El reflejo del sol cae a la derecha del flotador. El time-lapse de la obra desplaza esta misma luz.
  tarde: {
    fisico: { elev: 32, clave: 1.03 }, azimut: 159, noche: 0,
    proc: { cenit: '#3F79C0', horizonte: '#DCE3E4', suelo: '#7F8C88', brillo: '#FFE2B8', dir: null, ancho: 18, fuerza: 0.8 }
  },
  // hora dorada (?hora=dorada): el sol a 7° sobre el mar, algo a la derecha de la portada, con su camino de oro
  dorada: {
    fisico: { elev: 7 }, azimut: 100, noche: 0,
    proc: { cenit: '#4E73B0', horizonte: '#F0C9A0', suelo: '#6F7C8C', brillo: '#FFC67A', dir: null, ancho: 10, fuerza: 1.2 }
  },
  // balance: el HDR del crepúsculo ilumina rosa-lila (césped y pavimento incluidos): su luz se corrige hacia el
  // azul (misma luminancia); el fondo sigue siendo el del HDR
  azul: {
    // ronda 3: con [0,8, 0,98, 1,38] el rosa del HDR más el azul daba lavanda (pavimento lila, mar rosa, césped
    // casi negro): ahora se quita magenta (más verde, algo de azul; la misma luminancia) y la niebla y la sierra
    // son gris azulado en vez de malva
    hdri: 'qwantani_dusk_2_puresky', azimut: 75, clave: 0.45, solMin: 0.12, exposicion: 1.7, noche: 0.45, radio: 6, balance: [0.84, 1.06, 1.12],
    proc: { cenit: '#5F74A6', horizonte: '#AEB4C6', suelo: '#5E6378', brillo: '#F0C2A8', dir: null, ancho: 6, fuerza: 0.6 },
    sierra: '#7F8AA6', niebla: '#8F99AF', fondoInt: 1
  },
  noche: {
    hdri: null, azimut: 51, elevacion: 8.6, clave: 0.2, solMin: 0, exposicion: 2.4, noche: 1, radio: 4,
    luna: { color: '#A9BCFF', intensidad: 0.32 },
    proc: { cenit: '#040B1E', horizonte: '#1E3352', suelo: '#050B14', brillo: '#B9C8F0', dir: null, ancho: 60, fuerza: 0.35,
      costa: '#4A3A3A' },
    sierra: '#1C2536', niebla: '#0E1A2A', fondoInt: 1
  }
};
export const NOMBRES_HORA = Object.keys(HORAS);

/* Un solo «día» físico: turbidez, exposición, clave, peso del cielo y tinte de las sierras siguen a la altura
   del sol (de la hora dorada, a 7°, al mediodía, a 50° o más). Así el time-lapse de la obra puede llevar el sol
   a cualquier sitio y todo cambia con él sin saltos. */
function parametrosDia(el) {
  const s = clamp((el - 7) / 43, 0, 1), k = s * s * (3 - 2 * s);
  // mediodía más limpio (salía grisáceo y velado): menos turbidez y Mie por encima de 35° (la tarde, a 30°, igual)
  const s2 = clamp((el - 35) / 23, 0, 1), k2 = s2 * s2 * (3 - 2 * s2);
  return {
    turb: lerp(2.9, 2.2, k) - 0.45 * k2, ray: lerp(1.45, 1.25, k), mie: lerp(0.0052, 0.0045, k) - 0.0008 * k2, g: lerp(0.82, 0.8, k),
    clave: lerp(0.66, 0.95, k), exposicion: lerp(0.9, 0.42, k), entorno: lerp(0.92, 1.19, k), radio: lerp(2.4, 1.65, k),
    sierra: new THREE.Color('#F2D3BA').lerp(new THREE.Color('#FFFFFF'), Math.sqrt(k))
  };
}

/* Rumbos del anillo de calima (base.js, nieblaRumbo): 32, cada 11,25° (con 16 y en lineal se veían las costuras
   en el resplandor del sol bajo, que cambia deprisa con el rumbo) */
const N_ANILLO = 32;
const linealDe = (hex) => new THREE.Color(hex);   // three convierte los hex de sRGB a lineal
/* ?azimut=grados cambia el azimut del sol de todas las horas de día (para probar encuadres y sombras) */
const AZ_URL = parseFloat(new URLSearchParams(location.search).get('azimut'));
const azimutDe = (H) => (Number.isFinite(AZ_URL) && (H.hdri || H.fisico) ? AZ_URL : H.azimut);
/* ?elevacion=grados: altura del sol de las horas de cielo físico (pruebas de luz) */
const EL_URL = parseFloat(new URLSearchParams(location.search).get('elevacion'));
const elevDe = (H) => (Number.isFinite(EL_URL) ? EL_URL : H.fisico.elev);
const dirDe = (azimut, elevacion) => new THREE.Vector3(Math.cos(elevacion * G) * Math.cos(azimut * G), Math.sin(elevacion * G),
  Math.cos(elevacion * G) * Math.sin(azimut * G));

/* Tono neutro de Khronos (el de three) y su inversa numérica: la niebla se calcula para que, después del
   tono, el horizonte lejano tenga el mismo color que el fondo (que se pinta sin tono). El tono es el «Khronos
   PBR Neutral» de Khronos Group (Apache-2.0) tal como lo escribe NeutralToneMapping de three.js (MIT); la
   inversa es propia. */
function neutro(c, exp) {
  let r = c[0] * exp, g = c[1] * exp, b = c[2] * exp;
  const x = Math.min(r, g, b), off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  r -= off; g -= off; b -= off;
  const pico = Math.max(r, g, b);
  if (pico < 0.76) return [r, g, b];
  const d = 0.24, np = 1 - d * d / (pico + d - 0.76), k = np / pico, gg = 1 - 1 / (0.15 * (pico - np) + 1);
  return [lerp(r * k, np, gg), lerp(g * k, np, gg), lerp(b * k, np, gg)];
}
function inversaTono(col, exp) {   // col: THREE.Color lineal (lo que se ve) → lineal de escena
  const y = [Math.min(col.r, 0.97), Math.min(col.g, 0.97), Math.min(col.b, 0.97)], x = y.map((v) => v / exp);
  for (let i = 0; i < 40; i++) {
    const t = neutro(x, exp);
    for (let c = 0; c < 3; c++) x[c] = Math.max(0, x[c] + (y[c] - t[c]) / exp);
  }
  return new THREE.Color(x[0], x[1], x[2]);
}

/* GLSL del cielo procedural (dos juegos de parámetros, A y B). rug: rugosidad del nivel del PMREM
   (0 en el fondo); los lóbulos se ensanchan con ella como haría el prefiltrado GGX. */
const GLSL_PROC = /* glsl */`
uniform vec3 pCenit[2], pHorizonte[2], pSuelo[2], pBrillo[2], pDir[2], pCosta[2];
uniform float pAncho[2], pEsc[2];
vec3 cieloProc(int i, vec3 d, float rug) {
  float y = d.y;
  vec3 c = mix(pHorizonte[i], pCenit[i], pow(smoothstep(-0.02 - 0.2 * rug, 0.55 + 0.3 * rug, y), 0.65));
  c = mix(c, pSuelo[i], smoothstep(0.01 + 0.25 * rug, -0.1 - 0.35 * rug, y));
  float g = max(dot(d, pDir[i]), 0.0), n = mix(pAncho[i], 2.0, sqrt(rug));
  c += pBrillo[i] * pow(g, n) * min(1.0, (n + 2.0) / (pAncho[i] + 2.0) * 4.0);
  // resplandor de la costa (de noche): luz cálida baja hacia tierra (−z)
  float costa = exp(-max(y, 0.0) * 14.0) * smoothstep(0.2, -0.9, d.z) * smoothstep(-0.25, 0.0, y);
  c += pCosta[i] * costa;
  return c * pEsc[i];
}
`;

/* Cielo físico despejado: el modelo analítico de A. J. Preetham, P. Shirley y B. Smits («A Practical Analytic
   Model for Daylight», SIGGRAPH 1999) tal como lo escribe Sky.js de three.js (MIT; Simon Wallner, Martin
   Upitis y otros: dispersión de Rayleigh y de Mie, extinción por masa de aire y el «earth shadow hack»), sin
   las nubes de ese archivo. Sus constantes y su cuenta van en este GLSL y en el JavaScript de abajo: licencia
   MIT, © 2010-2026 three.js authors, con el aviso completo en vendor/three/LICENSE. Dos juegos de parámetros
   (A y B), como el procedural. fEsc lleva la radiancia a las unidades de luz de la escena (cada hora la suya:
   ver fuenteFisica). Bajo el horizonte, fSuelo (la luz que devuelven la tierra y el mar). fCieloRug: el mismo
   cielo promediado en un cono que se abre con la rugosidad del nivel del PMREM (24 direcciones en espiral de
   Fibonacci, con más peso al centro: la espiral de ángulo áureo de Vogel, 1979). */
const GLSL_FISICO = /* glsl */`
uniform vec3 fSol[2], fSuelo[2];
uniform float fTurb[2], fRay[2], fMie[2], fG[2], fEsc[2];
uniform sampler2D uNubes;
uniform float uHayNubes, uEV[2], uBrisaAlta;
// Calima costera. Comprimir la radiancia cerca del horizonte antes de mezclar la niebla
// evita que la sierra y el mar se recorten contra una franja saturada. Igual que en horizonteFisico().
vec3 calima(vec3 c, float altura, float ct, float el, float ev) {
  float dia = smoothstep(0.08, 0.42, el);
  float cielo = 1.0 - smoothstep(0.0, 0.36, altura);
  float k = cielo * (1.0 - smoothstep(0.90, 1.0, ct));
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722)) * ev;
  return c * mix(vec3(1.0), vec3(0.66, 0.86, 1.02), k * dia) / (1.0 + k * lum * 0.58);
}
// La panorámica mira al sol a 34,3°. La deriva depende del reloj del mundo,
// independiente de la fase de obra y del azimut de la cámara.
// La fotografía aporta las formas de los cúmulos. El color de la luz sigue al sol calculado.
vec3 direccionNubes(vec3 d) {
  float viento = 0.00058 * uBrisaAlta;
  vec3 q = normalize(d * vec3(1.0, 1.7, 1.0));
  q.xz = mat2(cos(viento),-sin(viento),sin(viento),cos(viento)) * q.xz;
  return q;
}
vec2 uvNubes(vec3 q) {
  return vec2(atan(q.z,q.x)*0.15915494+0.17,asin(clamp(q.y,0.0,1.0))*0.31830989+0.5);
}
vec3 nubosidad(int i, vec3 d, vec3 base, float rug) {
  if (uHayNubes < 0.5 || d.y <= 0.0 || rug >= 0.48) return base;
  vec3 q = direccionNubes(d);
  vec3 foto = textureLod(uNubes, uvNubes(q), 12.0 * rug).rgb;
  float dia = smoothstep(0.06, 0.48, fSol[i].y);
  float cercaSol = smoothstep(0.89, 0.999, dot(d,fSol[i]));
  float mezcla = smoothstep(0.008, 0.075, d.y) * (1.0 - smoothstep(0.08, 0.48, rug));
  // Suprimir el disco solar de la fotografía. Solo el analítico emite luz.
  float focoFoto = smoothstep(0.98, 0.999, dot(q, vec3(-0.595, 0.742, 0.321)));
  vec3 tinte = mix(vec3(1.24, 0.76, 0.50), vec3(0.78, 1.04, 1.34), dia);
  foto *= mix(0.81,1.08,smoothstep(0.22,0.68,foto.r));
  vec3 capa = (foto * tinte + vec3(0.012,0.034,0.062) * dia) / uEV[i];
  return mix(base, capa, mezcla * (0.58 + 0.24 * dia) * (1.0 - cercaSol) * (1.0 - focoFoto));
}
const vec3 F_RAY = vec3(5.804542996261093E-6, 1.3562911419845635E-5, 3.0265902468824876E-5);
const vec3 F_MIE = vec3(1.8399918514433978E14, 2.7798023919660528E14, 4.0790479543861094E14);
float fSolE(float c) { return 1000.0 * max(0.0, 1.0 - exp(-((1.6110731556870734 - acos(clamp(c, -1.0, 1.0))) / 1.5))); }
vec3 fCielo(int i, vec3 d) {
  vec3 sd = fSol[i];
  float sunE = fSolE(sd.y);
  vec3 bR = F_RAY * fRay[i], bM = (0.434 * 0.2 * fTurb[i] * 1e-17 * fMie[i]) * F_MIE;
  float zen = acos(clamp(d.y, 0.0, 1.0));
  float inv = 1.0 / (cos(zen) + 0.15 * pow(max(93.885 - zen * 57.29577951, 1e-3), -1.253));
  vec3 fex = exp(-(bR * 8.4e3 + bM * 1.25e3) * inv);
  float ct = dot(d, sd);
  float rPh = 0.05968310365946075 * (1.0 + (ct * 0.5 + 0.5) * (ct * 0.5 + 0.5));
  float g = fG[i], g2 = g * g;
  float mPh = 0.07957747154594767 * (1.0 - g2) / pow(max(1.0 - 2.0 * g * ct + g2, 1e-4), 1.5);
  vec3 razon = (bR * rPh + bM * mPh) / (bR + bM);
  vec3 lin = pow(max(sunE * razon * (1.0 - fex), 0.0), vec3(1.5));
  lin *= mix(vec3(1.0), pow(max(sunE * razon * fex, 0.0), vec3(0.5)), clamp(pow(1.0 - sd.y, 5.0), 0.0, 1.0));
  vec3 rad = ((lin + 0.1 * fex) * 0.04 + vec3(0.0, 0.0003, 0.00075)) * fEsc[i];
  return calima(rad, d.y, ct, sd.y, uEV[i]);
}
vec3 fCieloSuelo(int i, vec3 d) { return mix(fCielo(i, d), fSuelo[i], smoothstep(0.0, -0.12, d.y)); }
vec3 fCieloRug(int i, vec3 d, float rug) {
  vec3 t = normalize(cross(abs(d.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), d)), b = cross(d, t);
  float ang = rug < 0.03 ? 0.0 : min(rug * (0.35 + 1.9 * rug), 1.45);
  int n = rug < 0.03 ? 1 : 24;
  vec3 suma = vec3(0.0); float w = 0.0;
  for (int k = 0; k < 24; k++) {
    if (k >= n) break;
    float fk = float(k) + 0.5, r = sqrt(fk / 24.0) * ang, ph = fk * 2.39996323;
    vec3 s = normalize(d * cos(r) + (t * cos(ph) + b * sin(ph)) * sin(r));
    float ww = cos(r * 0.8);
    suma += fCieloSuelo(i, s) * ww; w += ww;
  }
  return nubosidad(i, d, suma / max(w, 1e-4), rug);
}
`;
/* Tono neutro de Khronos en GLSL (el mismo que neutro() de abajo): el fondo físico se pinta ya revelado,
   como los JPG de los HDRI (el posproceso no le vuelve a aplicar el tono). */
const GLSL_TONO = /* glsl */`
vec3 tonoNeutro(vec3 c) {
  float x = min(c.r, min(c.g, c.b));
  c -= x < 0.08 ? x - 6.25 * x * x : 0.04;
  float pico = max(c.r, max(c.g, c.b));
  if (pico < 0.76) return c;
  float np = 1.0 - 0.0576 / (pico - 0.52);
  return mix(c * (np / pico), vec3(np), 1.0 - 1.0 / (0.15 * (pico - np) + 1.0));
}
`;

/* El mismo cielo físico en JS, para lo que se calcula una vez por hora (o por paso del time-lapse): color e
   intensidad del sol (la transmitancia del modelo hacia él), irradiancia del cielo sobre el suelo, color del
   horizonte sobre el mar (la niebla) y la luz del suelo. K_SOL fija el sol frente al cielo: con el sol a 50°
   la luz directa sobre el suelo es unas 7 veces la del cielo y a 7°, la mitad (cielo despejado). */
const F_RAY = [5.804542996261093E-6, 1.3562911419845635E-5, 3.0265902468824876E-5];
const F_MIE = [1.8399918514433978E14, 2.7798023919660528E14, 4.0790479543861094E14];
const K_SOL = 0.13;
const solE = (c) => 1000 * Math.max(0, 1 - Math.exp(-((1.6110731556870734 - Math.acos(clamp(c, -1, 1))) / 1.5)));
function radianciaFisica(F, sd, d, fex) {
  const sunE = solE(sd.y), zen = Math.acos(clamp(d.y, 0, 1));
  const inv = 1 / (Math.cos(zen) + 0.15 * Math.pow(Math.max(93.885 - zen / G, 1e-3), -1.253));
  const ct = d.x * sd.x + d.y * sd.y + d.z * sd.z;
  const rPh = 0.05968310365946075 * (1 + (ct * 0.5 + 0.5) ** 2);
  const g2 = F.g * F.g, mPh = 0.07957747154594767 * (1 - g2) / Math.pow(Math.max(1 - 2 * F.g * ct + g2, 1e-4), 1.5);
  const w = clamp(Math.pow(1 - sd.y, 5), 0, 1), out = [0, 0, 0], base = [0, 0.0003, 0.00075];
  for (let k = 0; k < 3; k++) {
    const bR = F_RAY[k] * F.ray, bM = 0.434 * 0.2 * F.turb * 1e-17 * F.mie * F_MIE[k];
    const fx = Math.exp(-(bR * 8.4e3 + bM * 1.25e3) * inv);
    if (fex) fex[k] = fx;
    const razon = (bR * rPh + bM * mPh) / (bR + bM);
    const lin = Math.pow(Math.max(sunE * razon * (1 - fx), 0), 1.5) * (1 - w + w * Math.pow(Math.max(sunE * razon * fx, 0), 0.5));
    out[k] = (lin + 0.1 * fx) * 0.04 + base[k];
  }
  return out;
}
const lumi = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
function horizonteFisico(F, sol, dir, esc) {
  const c = radianciaFisica(F, sol, dir);
  const dia = THREE.MathUtils.smoothstep(sol.y, 0.08, 0.42);
  const k = (1 - THREE.MathUtils.smoothstep(dir.y, 0, 0.36)) * (1 - THREE.MathUtils.smoothstep(dir.dot(sol), 0.90, 1));
  const factor = esc / (1 + k * lumi(c) * esc * F.exposicion * 0.58);
  return new THREE.Color(c[0] * (1 - 0.34 * k * dia), c[1] * (1 - 0.14 * k * dia),
    c[2] * (1 + 0.02 * k * dia)).multiplyScalar(factor);
}
/* Medida del cielo físico con el sol en sd (escala del modelo, sin fEsc) */
function medirFisico(F, sd) {
  const d = new THREE.Vector3(), NE = 10, NA = 20, de = Math.PI / 2 / NE, da = 2 * Math.PI / NA;
  let e = 0;
  for (let i = 0; i < NE; i++) {
    const el = (i + 0.5) * de, ce = Math.cos(el), se = Math.sin(el);
    for (let j = 0; j < NA; j++) {
      const a = (j + 0.5) * da;
      e += lumi(radianciaFisica(F, sd, d.set(ce * Math.cos(a), se, ce * Math.sin(a)))) * se * ce * de * da;
    }
  }
  const fex = [0, 0, 0];
  radianciaFisica(F, sd, sd, fex);
  const m = Math.max(fex[0], fex[1], fex[2], 1e-6);
  // color del sol: la transmitancia del modelo, algo templada (el modelo de Sky.js enrojece de más a media altura)
  const solCol = new THREE.Color(Math.pow(fex[0] / m, 0.7), Math.pow(fex[1] / m, 0.7), Math.pow(fex[2] / m, 0.7));
  return { eCielo: e, solInt: K_SOL * solE(sd.y) * lumi(fex), solCol };
}

/* Mezclador de entorno: cubo con los mismos niveles que un PMREM de three, rellenado nivel a nivel. */
class Mezclador {
  constructor() {
    const rt = this.rt = new THREE.WebGLCubeRenderTarget(TAM, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter,
      generateMipmaps: false, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false });
    for (let lod = 0; lod <= MAX_LOD; lod++) rt.texture.mipmaps.push({ width: TAM >> lod, height: TAM >> lod });
    rt.texture.name = 'PMREM'; rt.texture.isPMREMTexture = true;
    this.textura = rt.texture;
    this.camara = new THREE.CubeCamera(1, 10, rt);
    this.u = {
      envA: { value: null }, envB: { value: null }, usaA: { value: 0 }, usaB: { value: 0 }, escA: { value: new THREE.Vector3(1, 1, 1) }, escB: { value: new THREE.Vector3(1, 1, 1) },
      t: { value: 0 }, lod: { value: 0 }, rug: { value: 0 }, giroA: { value: 0 }, giroB: { value: 0 }
    };
    this.material = new THREE.ShaderMaterial({
      name: 'mezclaEntornoAQF', side: THREE.BackSide, blending: THREE.NoBlending, depthTest: false, depthWrite: false,
      uniforms: this.u,
      vertexShader: THREE.ShaderChunk.cube_vert,
      fragmentShader: /* glsl */`
        uniform samplerCube envA, envB; uniform float usaA, usaB, t, lod, rug, giroA, giroB; uniform vec3 escA, escB;
        varying vec3 vWorldDirection;
        ${GLSL_PROC}
        ${GLSL_FISICO}
        vec3 girar(vec3 d, float g) { float c = cos(g), s = sin(g); return vec3(c * d.x - s * d.z, d.y, s * d.x + c * d.z); }
        void main() {
          vec3 d = normalize(vWorldDirection);
          // usa: 0 procedural, 1 HDR, 2 cielo físico
          vec3 a = usaA > 1.5 ? fCieloRug(0, d, rug) * escA : usaA > 0.5 ? textureLod(envA, girar(d, giroA), lod).rgb * escA : cieloProc(0, d, rug);
          vec3 b = usaB > 1.5 ? fCieloRug(1, d, rug) * escB : usaB > 0.5 ? textureLod(envB, girar(d, giroB), lod).rgb * escB : cieloProc(1, d, rug);
          gl_FragColor = vec4(mix(a, b, t), 1.0);
        }`
    });
    this.malla = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), this.material);
  }
  componer(renderer) {
    const { rt, camara, u } = this;
    for (let lod = 0; lod <= MAX_LOD; lod++) {
      u.lod.value = lod; u.rug.value = THREE.PMREMGenerator.lodToRoughness ? THREE.PMREMGenerator.lodToRoughness(lod, MAX_LOD) : lod / MAX_LOD;
      const t = TAM >> lod;
      rt.viewport.set(0, 0, t, t);
      camara.activeMipmapLevel = lod;
      camara.update(renderer, this.malla);
    }
    rt.viewport.set(0, 0, TAM, TAM);
  }
}

/* Fondo: triángulo a pantalla completa que mezcla dos cielos (JPG del HDRI o procedural, con estrellas
   y luna de noche). Se pinta sin tono (como el fondo del núcleo): el JPG ya es una imagen para verse. */
function crearFondoMezcla(U) {
  const u = {
    fondoA: { value: null }, fondoB: { value: null }, usaA: { value: 0 }, usaB: { value: 0 }, giroA: { value: 0 }, giroB: { value: 0 },
    intA: { value: 1 }, intB: { value: 1 }, t: { value: 0 }, nocheA: { value: 0 }, nocheB: { value: 0 },
    uLuna: U.uLuna, uTime: U.uTime, fDisco: { value: [new THREE.Color(), new THREE.Color()] },
    uEVFoco: U.uEVFoco
  };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    name: 'fondoMezclaAQF', depthTest: false, depthWrite: false, toneMapped: false, uniforms: u,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vec4 p = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
        vDir = (vec4(p.xyz / p.w, 0.0) * viewMatrix).xyz;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D fondoA, fondoB; uniform float usaA, usaB, giroA, giroB, intA, intB, t, nocheA, nocheB, uTime;
      uniform vec3 uLuna; uniform vec3 fDisco[2]; uniform float uEVFoco;
      varying vec3 vDir;
      ${GLSL_PROC}
      ${GLSL_FISICO}
      ${GLSL_TONO}
      ${N.glsl('hash', 'ruidoValor')}
      vec3 equirect(sampler2D m, float giro, vec3 d) {
        float c = cos(giro), s = sin(giro);
        vec3 q = vec3(c * d.x - s * d.z, d.y, s * d.x + c * d.z);
        return texture(m, vec2(atan(q.z, q.x) * 0.1591549 + 0.5, asin(clamp(q.y, -1.0, 1.0)) * 0.3183099 + 0.5)).rgb;
      }
      // estrellas: una como mucho por celda de una rejilla sobre las caras de un cubo (unas 0,3° por celda)
      float estrellas(vec3 d) {
        vec3 a = abs(d); vec3 q = d / max(a.x, max(a.y, a.z)) * 190.0;
        ivec3 cel = ivec3(floor(q));
        float r = azarCelda(cel);
        if (r < 0.972) return 0.0;
        vec3 centro = vec3(cel) + 0.5 + (vec3(azarCelda(cel + ivec3(7, 1, 3)), azarCelda(cel + ivec3(2, 9, 5)), azarCelda(cel + ivec3(4, 6, 8))) - 0.5) * 0.5;
        float dd = length(q - centro);
        float b = pow(azarCelda(cel + ivec3(11, 3, 17)), 6.0) * 2.4 + 0.26;
        float parpadeo = 0.75 + 0.25 * sin(uTime * (1.3 + 3.0 * r) + r * 80.0);
        return b * parpadeo * smoothstep(0.42, 0.0, dd) * smoothstep(0.0, 0.12, d.y);
      }
      vec3 luna(vec3 d) {
        float m = dot(d, uLuna);
        float disco = smoothstep(0.99993, 0.99996, m);
        vec3 col = vec3(0.0);
        if (disco > 0.0) {
          vec3 tg = normalize(cross(uLuna, vec3(0.0, 1.0, 0.0))), bt = cross(tg, uLuna);
          vec2 p = vec2(dot(d - uLuna, tg), dot(d - uLuna, bt)) / 0.0089;   // −1..1 sobre el disco
          float mares = ruidoValor(p * 2.2 + 3.0) * 0.6 + ruidoValor(p * 5.0) * 0.4;
          float borde = sqrt(max(0.0, 1.0 - dot(p, p)));
          col = vec3(0.92, 0.94, 1.0) * (0.55 + 0.45 * borde) * (0.82 + 0.25 * smoothstep(0.35, 0.7, mares)) * disco * 1.6;
        }
        col += vec3(0.55, 0.62, 0.85) * (pow(max(m, 0.0), 900.0) * 0.35 + pow(max(m, 0.0), 40.0) * 0.05);
        return col;
      }
      // cielo físico tal como se ve: revelado con el tono de la escena y con el disco del sol (0,53°), que el
      // bloom convierte en resplandor
      vec3 fisico(int i, vec3 d) {
        vec3 c = tonoNeutro(nubosidad(i, d, fCielo(i, d), 0.0) * uEV[i]);
        float ct = dot(d, fSol[i]);
        c += fDisco[i] * smoothstep(0.999952, 0.999968, ct);
        return c;
      }
      vec3 cielo(int i, float usa, sampler2D m, float giro, float inten, float noche, vec3 d) {
        vec3 c = usa > 1.5 ? fisico(i, d) : usa > 0.5 ? equirect(m, giro, d) * inten : cieloProc(i, d, 0.0);
        if (noche > 0.0) {
          float velo = 0.0;
          if (uHayNubes > 0.5 && d.y>0.0) {
            vec3 q = direccionNubes(d);
            float luz = textureLod(uNubes,uvNubes(q),0.7).r;
            velo = smoothstep(0.19,0.69,luz)*smoothstep(0.008,0.075,d.y);
            velo *= 1.0-smoothstep(0.94,0.999,dot(q,vec3(-0.595,0.742,0.321)));
          }
          float reflejo = pow(max(0.0,dot(d,uLuna)),9.0);
          c += (vec3(0.85,0.9,1.0)*estrellas(d) + luna(d)) * noche * (1.0-0.69*velo);
          c += vec3(0.012,0.019,0.031) * velo * noche * (0.54+2.9*reflejo);
        }
        return c;
      }
      // Durante el desenfoque, el cielo y las hojas deben mezclarse en las
      // mismas unidades de radiancia. Inversa del pico y pie de tonoNeutro.
      vec3 cieloEnEscena(vec3 c, float noche) {
        float pico = max(max(c.x,c.y),c.z);
        if (pico > 0.76) {
          float p = 0.52 + 0.0576 / max(0.055, 1.0-pico);
          c = max(vec3(0.0), p+(c-pico)*(1.0+0.15*(p-pico))*p/pico);
        }
        float pie = min(c.x,min(c.y,c.z));
        c += pie < 0.04 ? 0.4*sqrt(pie)-pie : 0.04;
        // Deshacer la curva diurna de la cámara antes de mezclar con el paisaje.
        const vec3 luma = vec3(0.2126,0.7152,0.0722);
        float y = dot(c,luma);
        vec3 dia = c / mix(vec3(1.058,1.016,0.973),vec3(1.023,1.0,0.977),smoothstep(0.05,0.6,y));
        y = dot(dia,luma);
        dia = max(vec3(0.0), (dia-0.065*y)/0.935) / max(0.66,1.07-0.26*y);
        return mix(dia,c,noche) / uEVFoco;
      }
      void main() {
        vec3 d = normalize(vDir);
        vec3 a = t < 0.999 ? cielo(0, usaA, fondoA, giroA, intA, nocheA, d) : vec3(0.0);
        vec3 b = t > 0.001 ? cielo(1, usaB, fondoB, giroB, intB, nocheB, d) : vec3(0.0);
        vec3 col = mix(a,b,t);
        if (uEVFoco > 0.0) col = cieloEnEscena(col,mix(nocheA,nocheB,t));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`
  }));
  return Object.assign(m, { name: 'fondo', frustumCulled: false, renderOrder: -1e6, matrixAutoUpdate: false, u });
}

/* Luz medida de un cielo HDR: irradiancia del cielo sobre un suelo horizontal (sin el sol, que el núcleo
   ya quitó del HDR) y color del horizonte del fondo JPG en la dirección del mar. */
function irradianciaCielo(hdr) {
  const { data, width: w, height: h } = hdr.image, f = THREE.DataUtils.fromHalfFloat, K = (2 * Math.PI / w) * (Math.PI / h);
  let e = 0;
  for (let y = 0; y < h / 2; y += 2) {
    const el = (0.5 - (y + 0.5) / h) * Math.PI, sen = Math.sin(el), dw = K * Math.cos(el) * sen * 4;
    for (let x = 0; x < w; x += 2) {
      const o = (y * w + x) * 4;
      e += (0.2126 * f(data[o]) + 0.7152 * f(data[o + 1]) + 0.0722 * f(data[o + 2])) * dw;
    }
  }
  return e;
}
function horizonteFondo(tex, giro) {
  const img = tex && tex.image;
  if (!img || !img.width) return null;
  try {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0, 128, 64);
    // dirección del mar (0, 0, 1) en el convenio de la textura, con el giro del fondo
    const c = Math.cos(giro), s = Math.sin(giro), u0 = Math.atan2(c, -s) / (2 * Math.PI) + 0.5;
    const px = cx.getImageData(0, 29, 128, 3).data;   // filas justo encima del horizonte (fila 32 = 0°)
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = -16; i <= 16; i++) {
      const x = ((Math.round(u0 * 128) + i) % 128 + 128) % 128;
      for (let fila = 0; fila < 3; fila++) { const o = (fila * 128 + x) * 4; r += px[o]; g += px[o + 1]; b += px[o + 2]; n++; }
    }
    return new THREE.Color().setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace);
  } catch (e) { return null; }
}

export function crearCielo(S) {
  const { renderer, scene, nivel } = S;
  const LED_COL = C('#7FF4FF');
  const U = S.U = {
    // uLed: brillo medio de los LED de la piscina; uLedOn: el de cada foco (se encienden uno tras otro)
    uTime: { value: 0 }, uNight: { value: 0 }, uLed: { value: 0 }, uLedOn: { value: new THREE.Vector4() }, uLedCol: { value: LED_COL.clone() },
    uSol: { value: new THREE.Vector3(0, 1, 0) }, uSolCol: { value: new THREE.Color(1, 1, 1) },
    uLuna: { value: dirDe(HORAS.noche.azimut, HORAS.noche.elevacion) },
    uEntorno: { value: null }, uExposicion: { value: 1 }, uEVFoco: { value: 0 }, uDetalle: { value: 1 }, uCausticas: { value: 1 },
    // calima por dirección: el horizonte del cielo físico en 32 rumbos (la niebla de sierras y mar toma el color
    // del cielo que tienen detrás, no el de mirar al sol); uAnilloOn = 0 con otros cielos o sin posproceso
    uNieblaAnillo: { value: Array.from({ length: N_ANILLO }, () => new THREE.Color()) }, uAnilloOn: { value: 0 }
  };
  S.LED_COL = LED_COL;

  /* Luz direccional: el sol o la luna, con sombras */
  const luz = new THREE.DirectionalLight(0xffffff, 3);
  luz.castShadow = true;
  let tamSombra = nivel >= 3 && !S.calidad.movil ? Math.min(3072, renderer.capabilities.maxTextureSize) : nivel >= 2 ? 1536 : 1024;
  luz.shadow.mapSize.set(tamSombra, tamSombra);
  S.tamSombraBase = tamSombra;
  Object.assign(luz.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 4, far: 120 });
  // El sol de tarde dejaba la fachada y la pérgola fuera del mapa. Proyectar
  // su envolvente en los ejes de la luz conserva el detalle en el vaso y evita
  // otra pasada de sombras. Se mantiene la resolución original en cada eje
  // donde quepan la casa y el solárium desplazando solo el centro.
  const horizontal = new THREE.Vector3(), vertical = new THREE.Vector3(), dirSombra = new THREE.Vector3();
  let hayDirSombra = false;
  function encuadrarSombras(dir) {
    const cam = luz.shadow.camera;
    dirSombra.copy(dir); hayDirSombra = true;
    horizontal.set(dir.z, 0, -dir.x).normalize();
    vertical.crossVectors(dir, horizontal);
    function limites(eje, inicio, fin) {
      const { x, y, z } = eje;
      const centro = -4 * x + 4 * y - 39 * z;
      const radio = 9.5 * Math.abs(x) + 4.7 * Math.abs(y) + 7.5 * Math.abs(z);
      const a = Math.min(-14, centro - radio), b = Math.max(14, centro + radio);
      // Durante el viaje solar, redondear a metros cambiaba de golpe la
      // resolución sobre la terraza. Reservamos dos texeles para el ajuste
      // de la retícula, conservando el encuadre mínimo de la piscina.
      const ancho = Math.max(48, (b - a) / (1 - 2 / tamSombra)), paso = ancho / tamSombra;
      cam[inicio] = Math.floor(Math.min(a, Math.max(-24, b - ancho)) / paso) * paso;
      cam[fin] = cam[inicio] + ancho;
    }
    limites(horizontal, 'left', 'right');
    limites(vertical, 'bottom', 'top');
    cam.updateProjectionMatrix();
  }
  luz.shadow.bias = -0.00018; luz.shadow.normalBias = 0.018; luz.shadow.radius = 2;
  scene.add(luz, luz.target);
  /* Escalón «sombras» de rendimiento.js: el mapa a otro tamaño sin recompilar nada (el tamaño es un uniforme).
     three lo vuelve a crear en el siguiente pintado de sombras, que se pide aquí; agua.js lee el mapa nuevo. */
  S.fijarTamSombra = function (t) {
    t = Math.round(t);
    if (t === tamSombra) return;
    tamSombra = t;
    luz.shadow.mapSize.set(t, t);
    const m = luz.shadow.map;
    if (m) { if (m.depthTexture) m.depthTexture.dispose(); m.dispose(); luz.shadow.map = null; }
    if (hayDirSombra) encuadrarSombras(dirSombra.clone());
    S.sombraSucia = true;
  };
  // El agua ilumina el entorno con una luz más difusa y menos saturada que
  // el haz sumergido. Conservamos el color de la lona y de las bandas del aro.
  const luzPiscina = new THREE.PointLight(LED_COL.clone().lerp(new THREE.Color(1, 1, 1), 0.33), 0, 14, 1.6);
  // balizas: charco de luz de 3,8 m alrededor de cada una (con 7 m, el pavimento entero quedaba ámbar)
  // ronda 3: charco de 3 m y luz cálida menos saturada (con '#FFC46B' el césped salía amarillo verdoso)
  const lucesJardin = [new THREE.PointLight(C('#FFD3A0'), 0, 3.0, 2), new THREE.PointLight(C('#FFD3A0'), 0, 3.0, 2)];
  scene.add(luzPiscina, ...lucesJardin);
  scene.fog = new THREE.Fog(C('#DCE8EE'), 140, 2600);

  const mezclador = new Mezclador();
  scene.environment = mezclador.textura;
  U.uEntorno.value = mezclador.textura;
  const fondo = crearFondoMezcla(U);
  scene.add(fondo);

  /* Fuentes: una por hora. Las de cielo físico están completas desde el principio (no se descarga nada); las
     HDR, mientras no llega su archivo, son procedurales (provisionales). */
  const fuentes = {}, cargas = {}, fallidas = new Set();
  /* Fuente de cielo físico con el sol en (az, el) grados: luz del sol, entorno, fondo, niebla y suelo salen del
     modelo; la escala (esc) lleva su luz a la exposición de la hora con su clave, como haría una cámara */
  function fuenteFisica(nombre, az, el) {
    const H = HORAS[nombre], F = parametrosDia(el), dir = dirDe(az, el);
    const m = medirFisico(F, dir), escE = F.entorno;
    const eTotal = m.eCielo * escE + m.solInt * Math.max(dir.y, 0);
    const esc = F.clave * (H.fisico.clave || 1) * Math.PI / Math.max(eTotal * F.exposicion, 1e-6);
    const hor = horizonteFisico(F, dir, new THREE.Vector3(0, 0.026, 1).normalize(), esc);
    const visto = neutro([hor.r, hor.g, hor.b], F.exposicion);
    const anillo = [], dA = new THREE.Vector3();
    for (let j = 0; j < N_ANILLO; j++) {
      const a = j / N_ANILLO * 2 * Math.PI;
      anillo.push(horizonteFisico(F, dir, dA.set(Math.cos(a) * 0.99966, 0.026, Math.sin(a) * 0.99966), esc));
    }
    return {
      nombre, completa: true, fisico: F, entorno: null, fondo: null, giro: 0, fondoInt: 1, az, el,
      dir, solCol: m.solCol, solInt: m.solInt * esc, exposicion: F.exposicion, noche: H.noche, radio: F.radio,
      sierra: F.sierra, niebla: hor, nieblaDirecta: new THREE.Color(visto[0], visto[1], visto[2]).convertLinearToSRGB(), anillo,
      suelo: new THREE.Color(0.19, 0.184, 0.158).multiplyScalar(eTotal * esc / Math.PI), esc,
      disco: m.solCol.clone().multiplyScalar(5 * clamp(el / 8, 0.25, 1)),
      proc: H.proc, procDir: dir.clone(), escEntorno: escE,
      medida: { eCielo: +(m.eCielo * esc).toFixed(4), solInt: +(m.solInt * esc).toFixed(3), exp: +F.exposicion.toFixed(3), esc: +esc.toFixed(5), az: +az.toFixed(1), el: +el.toFixed(1) }
    };
  }
  function fuenteProvisional(nombre) {
    const H = HORAS[nombre], noche = nombre === 'noche';
    if (H.fisico) return fuenteFisica(nombre, azimutDe(H), elevDe(H));
    const dir = noche ? U.uLuna.value.clone() : dirDe(azimutDe(H), 2);
    const exp = H.exposicion;
    return {
      nombre, completa: noche, entorno: null, fondo: null, giro: 0, fondoInt: H.fondoInt,
      dir, solCol: noche ? linealDe(H.luna.color) : linealDe(H.proc.brillo),
      solInt: noche ? H.luna.intensidad : H.solMin,
      exposicion: exp, noche: H.noche, radio: H.radio, sierra: linealDe(H.sierra),
      niebla: inversaTono(linealDe(H.niebla), exp), nieblaDirecta: linealDe(H.niebla).convertLinearToSRGB(),
      proc: H.proc, procDir: dir.clone(), escEntorno: 1
    };
  }
  async function cargar(nombre) {
    const H = HORAS[nombre];
    if (!H.hdri || !window.AQF3D_RECURSOS) return fuentes[nombre];
    if (cargas[nombre]) return cargas[nombre];
    cargas[nombre] = (async () => {
      // el HDR solo ilumina (cubo de 256): en móvil y en el nivel 1 basta el de 512 (0,3 MB frente a 1,1-1,4 MB);
      // lo que se ve del cielo es el fondo JPG
      const opciones = { resolucion: nivel >= 2 && !S.calidad.movil ? '1k' : '512', fondo: nivel >= 3 && !S.calidad.movil ? '4k' : '2k' };
      // se carga sin girar: el giro (que deja el sol en su azimut) es solo un número para fondo y entorno
      const c0 = await N.cargarCielo(renderer, H.hdri, { ...opciones, rotacionY: 0 });
      const az0 = Math.atan2(c0.sol.direccion.z, c0.sol.direccion.x) / G;
      const giroR = (az0 - azimutDe(H)) * G;
      const dir = c0.sol.direccion.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), giroR);
      const eCielo = irradianciaCielo(c0.equirect);
      const solInt = Math.max(c0.sol.intensidad, H.solMin);
      const escE = H.entorno ?? 1;
      const eTotal = eCielo * escE + solInt * Math.max(dir.y, 0);
      const exp = H.clave / Math.max(eTotal / Math.PI, 1e-4);
      const hor = horizonteFondo(c0.fondo, giroR) || linealDe(H.niebla);
      const f = {
        nombre, completa: true, entorno: c0.entorno, fondo: c0.fondo, giro: giroR, fondoInt: H.fondoInt, balance: H.balance ? new THREE.Vector3(...H.balance) : null,
        dir, solCol: c0.sol.color.clone(), solInt, exposicion: exp, noche: H.noche, radio: H.radio, sierra: linealDe(H.sierra),
        niebla: inversaTono(hor, exp), nieblaDirecta: hor.clone().convertLinearToSRGB(), proc: H.proc, procDir: dir.clone(), escEntorno: escE, medida: { eCielo, solInt, exp, giro: giroR / G }
      };
      if (c0.fondo) Object.assign(c0.fondo, { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
        wrapS: THREE.RepeatWrapping, needsUpdate: true });
      fuentes[nombre] = f;
      S.despertar?.();
      return f;
    })().catch((err) => { console.warn('[P5] cielo', nombre, err); fallidas.add(nombre); return fuentes[nombre]; });
    return cargas[nombre];
  }
  for (const n of NOMBRES_HORA) fuentes[n] = fuenteProvisional(n);

  /* Transición entre dos fuentes A → B con t (0..1) */
  let A = fuentes.tarde, B = A, t = 1, objetivo = 'tarde', duracion = 1.6, sucio = true;
  const tmpV = new THREE.Vector3(), tmpC = new THREE.Color(), tmpC2 = new THREE.Color();
  const pu = fondo.u, mu = mezclador.u;
  function ponerProc(uniformes, i, f) {
    const p = f.proc, e = f.exposicion, esc = 1 / Math.max(e, 1e-4);
    const set = (nombre, hex) => { (uniformes[nombre].value[i] ||= new THREE.Color()).set(hex || '#000000'); };
    set('pCenit', p.cenit); set('pHorizonte', p.horizonte); set('pSuelo', p.suelo); set('pBrillo', p.brillo); set('pCosta', p.costa);
    uniformes.pBrillo.value[i].multiplyScalar(p.fuerza);
    (uniformes.pDir.value[i] ||= new THREE.Vector3()).copy(f.procDir);
    uniformes.pAncho.value[i] = p.ancho;
    uniformes.pEsc.value[i] = uniformes === mu ? esc : 1;   // el entorno va en luz de escena; el fondo, tal como se ve
  }
  function ponerFisico(uniformes, i, f) {
    if (!f.fisico) return;
    const F = f.fisico;
    (uniformes.fSol.value[i] ||= new THREE.Vector3()).copy(f.dir);
    (uniformes.fSuelo.value[i] ||= new THREE.Color()).copy(f.suelo);
    uniformes.fTurb.value[i] = F.turb; uniformes.fRay.value[i] = F.ray; uniformes.fMie.value[i] = F.mie; uniformes.fG.value[i] = F.g;
    uniformes.fEsc.value[i] = f.esc;
    uniformes.uEV.value[i] = f.exposicion;
    if (uniformes === pu) pu.fDisco.value[i].copy(f.disco);
  }
  const nubes = { value: null }, hayNubes = { value: 0 };
  for (const u of [mu, pu]) Object.assign(u, {
    uBrisaAlta: U.uTime,
    uNubes: nubes, uHayNubes: hayNubes, uEV: { value: [1, 1] },
    pCenit: { value: [] }, pHorizonte: { value: [] }, pSuelo: { value: [] }, pBrillo: { value: [] }, pDir: { value: [] },
    pCosta: { value: [] }, pAncho: { value: [0, 0] }, pEsc: { value: [1, 1] },
    fSol: { value: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)] }, fSuelo: { value: [new THREE.Color(), new THREE.Color()] },
    fTurb: { value: [2, 2] }, fRay: { value: [1, 1] }, fMie: { value: [0.005, 0.005] }, fG: { value: [0.8, 0.8] }, fEsc: { value: [1, 1] }
  });
  function ponerFuentes() {
    [A, B].forEach((f, i) => {
      ponerProc(mu, i, f); ponerProc(pu, i, f); ponerFisico(mu, i, f); ponerFisico(pu, i, f);
      const k = i ? 'B' : 'A', usa = f.fisico ? 2 : f.entorno ? 1 : 0;
      mu['env' + k].value = f.entorno; mu['usa' + k].value = usa; mu['giro' + k].value = f.giro;
      mu['esc' + k].value.setScalar(f.escEntorno); if (f.balance) mu['esc' + k].value.multiply(f.balance);
      pu['fondo' + k].value = f.fondo; pu['usa' + k].value = f.fisico ? 2 : f.fondo ? 1 : 0; pu['giro' + k].value = f.giro;
      pu['int' + k].value = f.fondoInt; pu['noche' + k].value = f.noche;
    });
  }
  ponerFuentes();

  /* Aplica la mezcla: luz, exposición, niebla, uniformes. */
  const estado = { exposicion: 1, noche: 0, sierra: new THREE.Color(1, 1, 1) };
  /* Time-lapse de la obra: el sol se mueve de verdad por el cielo físico (azimut y altura: las sombras barren
     el solar y la luz cambia de color) y la obra acaba en la hora dorada. az: giro en grados respecto al de la
     hora; el: altura en grados (null: la de la hora); luzF: nubes que pasan (solo en los cielos HDR). El
     entorno se recompone cuando el sol se ha movido más de un grado (36 pasadas de un cubo de 256). */
  const lapso = { az: 0, el: null, luz: 1 };
  let sucioLapso = false, dirCompuesta = null;
  const EJE_Y = new THREE.Vector3(0, 1, 0);
  function fijarLapso(az, luzF = 1, el = null) {
    if (Math.abs(az - lapso.az) < 0.05 && Math.abs(luzF - lapso.luz) < 1e-4 && (el === null ? lapso.el === null : lapso.el !== null && Math.abs(el - lapso.el) < 0.05)) return;
    lapso.az = az; lapso.luz = luzF; lapso.el = el; sucioLapso = true;
  }
  // fuente física con el sol del time-lapse (se rehace solo si el sol se ha movido algo)
  function conLapso(f) {
    if (!f.fisico) return f;
    const H = HORAS[f.nombre], az = azimutDe(H) + lapso.az, el = lapso.el ?? elevDe(H);
    if (Math.abs(az - f.az) < 0.2 && Math.abs(el - f.el) < 0.2) return f;
    const nueva = fuenteFisica(f.nombre, az, el);
    fuentes[f.nombre] = nueva;
    if (A === f) A = nueva;
    if (B === f) B = nueva;
    return nueva;
  }
  function aplicar(soloLapso) {
    const antesA = A, antesB = B;
    conLapso(A); conLapso(B);
    const fisicoMovido = A !== antesA || B !== antesB;
    if (fisicoMovido) ponerFuentes();
    const k = N.curvas?.suave ? N.curvas.suave(t) : t * t * (3 - 2 * t);
    mu.t.value = pu.t.value = k;
    // dirección: entre dos soles se gira; si una es la luna, la luz se apaga y vuelve a encenderse
    const cambiaAstro = (A.nombre === 'noche') !== (B.nombre === 'noche');
    let int;
    if (!cambiaAstro) { tmpV.copy(A.dir).lerp(B.dir, k).normalize(); int = lerp(A.solInt, B.solInt, k); }
    else { tmpV.copy(k < 0.5 ? A.dir : B.dir); int = k < 0.5 ? A.solInt * (1 - 2 * k) : B.solInt * (2 * k - 1); }
    // los cielos HDR giran con el time-lapse (el físico ya trae el sol en su sitio)
    const giroHdr = (A.fisico || B.fisico) ? 0 : lapso.az * G;
    if (giroHdr) tmpV.applyAxisAngle(EJE_Y, -giroHdr);
    if (!A.fisico && !B.fisico) int *= lapso.luz;
    pu.giroA.value = A.giro - giroHdr; pu.giroB.value = B.giro - giroHdr;   // (girar el fondo así deja el sol en az + giro)
    luz.position.copy(tmpV).multiplyScalar(60); luz.target.position.set(0, 0, 0); luz.target.updateMatrixWorld();
    encuadrarSombras(tmpV);
    tmpC.copy(A.solCol).lerp(B.solCol, k);
    luz.color.copy(tmpC); luz.intensity = int;
    luz.shadow.radius = lerp(A.radio, B.radio, k);
    U.uSol.value.copy(tmpV); U.uSolCol.value.copy(tmpC).multiplyScalar(int);
    estado.exposicion = Math.exp(lerp(Math.log(A.exposicion), Math.log(B.exposicion), k));
    renderer.toneMappingExposure = estado.exposicion; U.uExposicion.value = estado.exposicion;
    estado.noche = lerp(A.noche, B.noche, k); U.uNight.value = estado.noche;
    // con posproceso la niebla se mezcla en luz de escena (antes del tono); en el pintado directo (nivel 1)
    // three la mezcla después del tono y de pasar a sRGB, así que ahí va el color del horizonte tal cual
    const clave = S.post ? 'niebla' : 'nieblaDirecta';
    scene.fog.color.copy(A[clave]).lerp(tmpC2.copy(B[clave]), k);
    const anillo = S.post && (A.anillo || B.anillo);
    U.uAnilloOn.value = anillo ? 1 : 0;
    if (anillo) U.uNieblaAnillo.value.forEach((c, j) => c.copy(A.anillo ? A.anillo[j] : A.niebla).lerp(B.anillo ? B.anillo[j] : B.niebla, k));
    estado.sierra.copy(A.sierra).lerp(B.sierra, k);
    if (S.matSierra) S.matSierra.color.copy(estado.sierra);
    // el entorno: siempre al cambiar de hora; en el time-lapse, cuando el sol se ha movido más de un grado
    const mover = soloLapso && fisicoMovido && (!dirCompuesta || dirCompuesta.angleTo(tmpV) > 0.018);
    if (!soloLapso || mover) { mezclador.componer(renderer); (dirCompuesta ||= new THREE.Vector3()).copy(tmpV); }
    S.sombraSucia = true;
  }

  let duracionPedida = 1.8;
  function fijarHora(nombre, { instantaneo = false, duracion: dur = 1.8 } = {}) {
    if (!HORAS[nombre]) nombre = 'tarde';
    objetivo = nombre; duracionPedida = dur;
    cargar(nombre);
    revisar(instantaneo);
  }
  function revisar(instantaneo) {
    const f = fuentes[objetivo];
    if (f === B) { if (instantaneo && t < 1) { t = 1; A = B; ponerFuentes(); sucio = true; } return; }
    A = t < 0.5 ? A : B;
    B = f; t = instantaneo ? 1 : 0;
    if (t >= 1) A = B;
    duracion = A.nombre === B.nombre ? 0.9 : duracionPedida;   // del provisional al HDR, más rápido
    ponerFuentes(); sucio = true;
  }
  /* Llamar en cada fotograma. Devuelve true si ha cambiado algo (hay que volver a pintar). */
  let postVisto = S.post;
  function actualizar(dt, instantaneo) {
    if (fuentes[objetivo] !== B) revisar(instantaneo);
    if (S.post !== postVisto) { postVisto = S.post; sucio = true; }   // la niebla depende del camino de pintado
    if (t < 1) { t = instantaneo ? 1 : Math.min(1, t + dt / duracion); sucio = true; if (t >= 1) { A = B; ponerFuentes(); } }
    if (!sucio && !sucioLapso) return false;
    const soloLapso = !sucio;
    sucio = sucioLapso = false;
    aplicar(soloLapso);
    return true;
  }
  /* Promesa: la hora pedida está completa (HDR cargado) y sin transición. */
  function listo(nombre = objetivo) {
    return cargar(nombre).then(() => new Promise((ok) => {
      const mirar = () => (B === fuentes[nombre] && t >= 1 && (B.completa || fallidas.has(nombre) || !window.AQF3D_RECURSOS) ? ok(B) : setTimeout(mirar, 50));
      mirar();
    }));
  }
  /* Precarga discreta de las otras horas (cuando la página está tranquila) */
  function precargar(nombres) { nombres.forEach((n, i) => setTimeout(() => cargar(n), 1500 * (i + 1))); }

  Object.assign(S, { luz, luzPiscina, lucesJardin, mezclador, fondoCielo: fondo });
  S.cielo = {
    fijarHora, actualizar, listo, precargar, cargar, fijarLapso,
    /** ¿Está ya completa la hora (cielo físico, o su HDR descargado)? */
    completa: (n) => !!(fuentes[n] && fuentes[n].completa),
    /** Tras recuperar el contexto WebGL: el entorno mezclado se perdió con él; se compone en el próximo fotograma. */
    recomponer() { sucio = true; },
    get hora() { return objetivo; }, get fuente() { return B; }, get transicion() { return t; }, estado,
    medidas: () => Object.fromEntries(Object.entries(fuentes).filter(([, f]) => f.medida).map(([n, f]) => [n, f.medida]))
  };
  // Una sola textura para el fondo, el reflejo plano y los niveles de brillo del entorno.
  if (nivel >= 2 && window.AQF3D_RECURSOS) {
    const res = nivel >= 3 && !S.calidad.movil ? '4k' : '2k';
    const url = N.rutaRecurso('hdri/kloofendal_48d_partly_cloudy_puresky_fondo_' + res + '.jpg');
    S.nubesListas = new THREE.TextureLoader().loadAsync(url).then((tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      nubes.value = tex;
      hayNubes.value = 1;
      sucio = true;
      S.despertar();
    }, () => { /* Sin la foto se mantiene el cielo atmosférico. */ });
  }
  aplicar();
}
