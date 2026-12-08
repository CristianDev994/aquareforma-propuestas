/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · cielo.js
   Cielo, luz e iluminación por imagen (IBL) por horas: mediodía, hora dorada, hora azul y noche.
   - Cada hora (salvo la noche) es un cielo HDR CC0 de Poly Haven (assets/3d/hdri, ver CREDITOS.md),
     cargado con cargarCielo() del núcleo: entorno prefiltrado (PMREM), fondo JPG y el sol medido en el
     propio HDR. El cielo se gira para dejar el sol donde conviene a la escena; la luz direccional sale
     de esa medida, así que sol visible, luz y sombras coinciden.
   - La noche es procedural: degradado, resplandor de la costa, luna y estrellas (código propio).
   - Mezclador de entorno: un cubo PMREM propio (mismo tamaño y niveles que los de three) que en cada
     nivel mezcla dos fuentes (HDR o procedural). scene.environment siempre apunta a él, así que cambiar
     de hora no recompila ningún material, y mientras llega el HDR la escena ya se ilumina con un cielo
     procedural parecido (primer fotograma barato).
   - Fondo propio (triángulo a pantalla completa) que mezcla igual los dos cielos visibles.
   Código propio. Convenio equirectangular y giro del fondo: los del núcleo (cargarCielo, crearFondo).
   ========================================================================== */
import * as THREE from 'three';
import * as N from 'aqf3d';
import { C, clamp, lerp } from './base.js';

const G = Math.PI / 180;
const TAM = 256, MAX_LOD = Math.log2(TAM) - 3;   // como PMREMGenerator de three r187 (MIN_SIZE 256, LOD_MIN 3)

/* Horas. azimut: hacia dónde queda el sol (o el resplandor) en la escena, en grados de atan2(z, x):
   +z es el mar y, mirando al mar desde el jardín, −x queda a la derecha. clave: brillo (antes del tono)
   que tendría un suelo blanco horizontal; con ella se calcula la exposición a partir de la luz medida.
   solMin: intensidad mínima de la luz direccional cuando el sol del HDR está velado (no hay disco que
   medir): la hora dorada necesita sus sombras largas. entorno: escala de la luz del cielo (IBL) frente al sol,
   para que el sol bajo mande y las sombras se lean. proc: cielo procedural (colores tal como se ven)
   para el primer fotograma y para la noche. sierra: tinte de las siluetas lejanas. */
export const HORAS = {
  mediodia: {
    hdri: 'kloofendal_48d_partly_cloudy_puresky', azimut: 150, clave: 0.95, solMin: 0, exposicion: 0.42, noche: 0, radio: 2,
    proc: { cenit: '#4F86C6', horizonte: '#D6E5EE', suelo: '#8FA3B3', brillo: '#FFF6E2', dir: null, ancho: 24, fuerza: 0.5 },
    sierra: '#FFFFFF', niebla: '#DCE8EE', fondoInt: 1
  },
  dorada: {
    hdri: 'kloppenheim_06_puresky', azimut: 80, clave: 0.64, solMin: 16, entorno: 0.72, exposicion: 0.9, noche: 0, radio: 3,
    proc: { cenit: '#5D7FB4', horizonte: '#EBC9A2', suelo: '#6F7C8C', brillo: '#FFC67A', dir: null, ancho: 10, fuerza: 1.2 },
    sierra: '#F2D2B5', niebla: '#D9C7B4', fondoInt: 1
  },
  azul: {
    hdri: 'qwantani_dusk_2_puresky', azimut: 75, clave: 0.45, solMin: 0.12, exposicion: 1.8, noche: 0.45, radio: 6,
    proc: { cenit: '#6C79A8', horizonte: '#C8A9B8', suelo: '#5E6378', brillo: '#F3B9A6', dir: null, ancho: 6, fuerza: 0.6 },
    sierra: '#8C8FB0', niebla: '#9C93AE', fondoInt: 1
  },
  noche: {
    hdri: null, azimut: 51, elevacion: 8.6, clave: 0.2, solMin: 0, exposicion: 2.4, noche: 1, radio: 4,
    luna: { color: '#A9BCFF', intensidad: 0.32 },
    proc: { cenit: '#03091A', horizonte: '#16243A', suelo: '#050B14', brillo: '#B9C8F0', dir: null, ancho: 60, fuerza: 0.35,
      costa: '#4A3A3A' },
    sierra: '#1C2536', niebla: '#0E1A2A', fondoInt: 1
  }
};
export const NOMBRES_HORA = Object.keys(HORAS);

const linealDe = (hex) => new THREE.Color(hex);   // three convierte los hex de sRGB a lineal
/* ?azimut=grados cambia el azimut del sol de todas las horas de día (para probar encuadres y sombras) */
const AZ_URL = parseFloat(new URLSearchParams(location.search).get('azimut'));
const azimutDe = (H) => (Number.isFinite(AZ_URL) && H.hdri ? AZ_URL : H.azimut);
const dirDe = (azimut, elevacion) => new THREE.Vector3(Math.cos(elevacion * G) * Math.cos(azimut * G), Math.sin(elevacion * G),
  Math.cos(elevacion * G) * Math.sin(azimut * G));

/* Tono neutro de Khronos (el de three) y su inversa numérica: la niebla se calcula para que, después del
   tono, el horizonte lejano tenga el mismo color que el fondo (que se pinta sin tono). */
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
      envA: { value: null }, envB: { value: null }, usaA: { value: 0 }, usaB: { value: 0 }, escA: { value: 1 }, escB: { value: 1 },
      t: { value: 0 }, lod: { value: 0 }, rug: { value: 0 }, giroA: { value: 0 }, giroB: { value: 0 }
    };
    this.material = new THREE.ShaderMaterial({
      name: 'mezclaEntornoAQF', side: THREE.BackSide, blending: THREE.NoBlending, depthTest: false, depthWrite: false,
      uniforms: this.u,
      vertexShader: THREE.ShaderChunk.cube_vert,
      fragmentShader: /* glsl */`
        uniform samplerCube envA, envB; uniform float usaA, usaB, escA, escB, t, lod, rug, giroA, giroB;
        varying vec3 vWorldDirection;
        ${GLSL_PROC}
        vec3 girar(vec3 d, float g) { float c = cos(g), s = sin(g); return vec3(c * d.x - s * d.z, d.y, s * d.x + c * d.z); }
        void main() {
          vec3 d = normalize(vWorldDirection);
          vec3 a = usaA > 0.5 ? textureLod(envA, girar(d, giroA), lod).rgb * escA : cieloProc(0, d, rug);
          vec3 b = usaB > 0.5 ? textureLod(envB, girar(d, giroB), lod).rgb * escB : cieloProc(1, d, rug);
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
    uLuna: U.uLuna, uTime: U.uTime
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
      uniform vec3 uLuna;
      varying vec3 vDir;
      ${GLSL_PROC}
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
        float b = pow(azarCelda(cel + ivec3(11, 3, 17)), 6.0) * 2.2 + 0.18;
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
      vec3 cielo(int i, float usa, sampler2D m, float giro, float inten, float noche, vec3 d) {
        vec3 c = usa > 0.5 ? equirect(m, giro, d) * inten : cieloProc(i, d, 0.0);
        if (noche > 0.0) c += (vec3(0.85, 0.9, 1.0) * estrellas(d) + luna(d)) * noche;
        return c;
      }
      void main() {
        vec3 d = normalize(vDir);
        vec3 a = t < 0.999 ? cielo(0, usaA, fondoA, giroA, intA, nocheA, d) : vec3(0.0);
        vec3 b = t > 0.001 ? cielo(1, usaB, fondoB, giroB, intB, nocheB, d) : vec3(0.0);
        gl_FragColor = vec4(mix(a, b, t), 1.0);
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
    uEntorno: { value: null }, uExposicion: { value: 1 }, uDetalle: { value: 1 }, uCausticas: { value: 1 }
  };
  S.LED_COL = LED_COL;

  /* Luz direccional: el sol o la luna, con sombras */
  const luz = new THREE.DirectionalLight(0xffffff, 3);
  luz.castShadow = true;
  const tamSombra = nivel >= 3 && !S.calidad.movil ? 2048 : nivel >= 2 ? 1536 : 1024;
  luz.shadow.mapSize.set(tamSombra, tamSombra);
  Object.assign(luz.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 4, far: 120 });
  luz.shadow.bias = -0.0004; luz.shadow.normalBias = 0.03; luz.shadow.radius = 2;
  scene.add(luz, luz.target);
  const luzPiscina = new THREE.PointLight(LED_COL, 0, 16, 1.6);
  const lucesJardin = [new THREE.PointLight(C('#FFC46B'), 0, 7, 1.8), new THREE.PointLight(C('#FFC46B'), 0, 7, 1.8)];
  scene.add(luzPiscina, ...lucesJardin);
  scene.fog = new THREE.Fog(C('#DCE8EE'), 140, 2600);

  const mezclador = new Mezclador();
  scene.environment = mezclador.textura;
  U.uEntorno.value = mezclador.textura;
  const fondo = crearFondoMezcla(U);
  scene.add(fondo);

  /* Fuentes: una por hora. Mientras no llega el HDR, la fuente es procedural (provisional). */
  const fuentes = {}, cargas = {}, fallidas = new Set();
  function fuenteProvisional(nombre) {
    const H = HORAS[nombre], noche = nombre === 'noche';
    const dir = noche ? U.uLuna.value.clone() : dirDe(azimutDe(H), nombre === 'mediodia' ? 48 : nombre === 'dorada' ? 7.6 : 2);
    const exp = H.exposicion;
    return {
      nombre, completa: noche, entorno: null, fondo: null, giro: 0, fondoInt: H.fondoInt,
      dir, solCol: noche ? linealDe(H.luna.color) : linealDe(H.proc.brillo),
      solInt: noche ? H.luna.intensidad : nombre === 'mediodia' ? 3.2 : nombre === 'dorada' ? H.solMin : H.solMin,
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
        nombre, completa: true, entorno: c0.entorno, fondo: c0.fondo, giro: giroR, fondoInt: H.fondoInt,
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
  let A = fuentes.mediodia, B = A, t = 1, objetivo = 'mediodia', duracion = 1.6, sucio = true;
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
  for (const u of [mu, pu]) Object.assign(u, {
    pCenit: { value: [] }, pHorizonte: { value: [] }, pSuelo: { value: [] }, pBrillo: { value: [] }, pDir: { value: [] },
    pCosta: { value: [] }, pAncho: { value: [0, 0] }, pEsc: { value: [1, 1] }
  });
  function ponerFuentes() {
    [A, B].forEach((f, i) => {
      ponerProc(mu, i, f); ponerProc(pu, i, f);
      const k = i ? 'B' : 'A';
      mu['env' + k].value = f.entorno; mu['usa' + k].value = f.entorno ? 1 : 0; mu['esc' + k].value = f.escEntorno; mu['giro' + k].value = f.giro;
      pu['fondo' + k].value = f.fondo; pu['usa' + k].value = f.fondo ? 1 : 0; pu['giro' + k].value = f.giro;
      pu['int' + k].value = f.fondoInt; pu['noche' + k].value = f.noche;
    });
  }
  ponerFuentes();

  /* Aplica la mezcla: luz, exposición, niebla, uniformes. */
  const estado = { exposicion: 1, noche: 0, sierra: new THREE.Color(1, 1, 1) };
  /* Time-lapse de la obra: el sol gira en azimut (las sombras barren el solar) y baja cuando pasa una nube;
     el fondo gira con él para que el disco del sol siga en su sitio. Sin recomponer el entorno (caro): el
     brillo difuso del cielo apenas cambia con unos grados de giro. */
  const lapso = { giro: 0, luz: 1 };
  let sucioLapso = false;
  const EJE_Y = new THREE.Vector3(0, 1, 0);
  function fijarLapso(giro, luzF) {
    if (Math.abs(giro - lapso.giro) < 1e-4 && Math.abs(luzF - lapso.luz) < 1e-4) return;
    lapso.giro = giro; lapso.luz = luzF; sucioLapso = true;
  }
  function aplicar(soloLapso) {
    const k = N.curvas?.suave ? N.curvas.suave(t) : t * t * (3 - 2 * t);
    mu.t.value = pu.t.value = k;
    // dirección: entre dos soles se gira; si una es la luna, la luz se apaga y vuelve a encenderse
    const cambiaAstro = (A.nombre === 'noche') !== (B.nombre === 'noche');
    let int;
    if (!cambiaAstro) { tmpV.copy(A.dir).lerp(B.dir, k).normalize(); int = lerp(A.solInt, B.solInt, k); }
    else { tmpV.copy(k < 0.5 ? A.dir : B.dir); int = k < 0.5 ? A.solInt * (1 - 2 * k) : B.solInt * (2 * k - 1); }
    if (lapso.giro) tmpV.applyAxisAngle(EJE_Y, lapso.giro);
    int *= lapso.luz;
    pu.giroA.value = A.giro + lapso.giro; pu.giroB.value = B.giro + lapso.giro;
    luz.position.copy(tmpV).multiplyScalar(60); luz.target.position.set(0, 0, 0); luz.target.updateMatrixWorld();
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
    estado.sierra.copy(A.sierra).lerp(B.sierra, k);
    if (S.matSierra) S.matSierra.color.copy(estado.sierra);
    if (!soloLapso) mezclador.componer(renderer);
    S.sombraSucia = true;
  }

  function fijarHora(nombre, { instantaneo = false } = {}) {
    if (!HORAS[nombre]) nombre = 'mediodia';
    objetivo = nombre;
    cargar(nombre);
    revisar(instantaneo);
  }
  function revisar(instantaneo) {
    const f = fuentes[objetivo];
    if (f === B) { if (instantaneo && t < 1) { t = 1; A = B; ponerFuentes(); sucio = true; } return; }
    A = t < 0.5 ? A : B;
    B = f; t = instantaneo ? 1 : 0;
    if (t >= 1) A = B;
    duracion = A.nombre === B.nombre ? 0.9 : 1.8;   // del provisional al HDR, más rápido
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
    /** Tras recuperar el contexto WebGL: el entorno mezclado se perdió con él; se compone en el próximo fotograma. */
    recomponer() { sucio = true; },
    get hora() { return objetivo; }, get fuente() { return B; }, get transicion() { return t; }, estado,
    medidas: () => Object.fromEntries(Object.entries(fuentes).filter(([, f]) => f.medida).map(([n, f]) => [n, f.medida]))
  };
  aplicar();
}
