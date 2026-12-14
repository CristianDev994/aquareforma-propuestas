/* ==========================================================================
   Aquareforma · Propuesta 5 «Tu primer chapuzón» · escena 3D
   base.js — utilidades comunes: curvas, azar, colores del configurador, perfil del vaso,
   ruido en CPU y los fragmentos de GLSL propios (oleaje y cáusticas).
   Código propio. Las técnicas publicadas que se reimplementan llevan su cita al lado.
   Unidades: metros. y = 0 es el nivel del jardín; el mar queda hacia +z.
   ========================================================================== */
import * as THREE from 'three';
import { glsl } from 'aqf3d';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const suave = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// curvas «back» y cúbica de entrada y salida de Robert Penner («easing equations», 2001; MIT y BSD de 3 cláusulas), reescritas
export const easeOutBack = (t) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const C = (hex) => new THREE.Color(hex);

/* mulberry32 (Tommy Ettinger, dominio público): mismas formas en cada carga */
export function aleatorio(semilla) {
  return function () {
    semilla |= 0; semilla = semilla + 0x6D2B79F5 | 0;
    let t = Math.imul(semilla ^ semilla >>> 15, 1 | semilla);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* Hash entero «lowbias32» de Chris Wellons (hash-prospector, dominio público), el mismo que usa el GLSL
   del núcleo, y ruido de valor con interpolación suave en CPU (sustituye al hash de senos de la v1). */
function hash32(x) {
  x ^= x >>> 16; x = Math.imul(x, 0x7feb352d); x ^= x >>> 15; x = Math.imul(x, 0x846ca68b); x ^= x >>> 16;
  return x >>> 0;
}
const azarCelda = (x, y) => hash32((x | 0) ^ hash32(((y | 0) + 0x9e3779b9) | 0)) / 4294967296;
export function ruido2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let u = x - xi, v = y - yi;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return lerp(lerp(azarCelda(xi, yi), azarCelda(xi + 1, yi), u), lerp(azarCelda(xi, yi + 1), azarCelda(xi + 1, yi + 1), u), v);
}

/* Abolla una geometría: desplaza cada vértice (los que coinciden en posición, a la vez) en su dirección
   desde el origen; formas orgánicas repetibles con la semilla. */
export function abollar(geo, fuerza, semilla) {
  // los poliedros de three no van indexados (vértices propios por cara): soldados, la normal sale suave y las
  // copas dejan de verse como bolas facetadas
  if (!geo.index) { geo.deleteAttribute('normal'); geo.deleteAttribute('uv'); geo = mergeVertices(geo, 1e-4); }
  const r = aleatorio(semilla), p = geo.attributes.position, v = new THREE.Vector3(), desp = {};
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const clave = v.x.toFixed(3) + ',' + v.y.toFixed(3) + ',' + v.z.toFixed(3);
    if (desp[clave] === undefined) desp[clave] = 1 + (r() - 0.5) * fuerza;
    v.multiplyScalar(desp[clave]);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/* Colores del gresite: a/b/c = teselas, junta, agua (tinte) y fondo (agua profunda) */
export const GRESITES = {
  blanco:   { a: '#E8F1F2', b: '#D5E4E6', c: '#F5F9F9', junta: '#C2D2D5', agua: '#8FE0E6', fondo: '#4FBCCA' },
  azul:     { a: '#2E6EAD', b: '#3D84C3', c: '#1E5A95', junta: '#CCDAE4', agua: '#3C98D2', fondo: '#0D4B82' },
  turquesa: { a: '#24B3C2', b: '#43C7D3', c: '#158DA0', junta: '#D0EBEE', agua: '#3CC8D4', fondo: '#077A8E' },
  arena:    { a: '#D8C8A3', b: '#C9B78E', c: '#E5D9BB', junta: '#EDE5D4', agua: '#7DD5C4', fondo: '#2F958C' },
  grafito:  { a: '#4A5459', b: '#3C454A', c: '#5C666B', junta: '#89959A', agua: '#2C6E7D', fondo: '#0F3A46' }
};
/* Coronación (albardilla) y pavimento que la acompaña */
export const CORONACIONES = {
  'piedra-clara': { color: '#EFE8DA', suelo: '#F2EEE4', madera: false },
  'piedra-arena': { color: '#D9C29C', suelo: '#E3D3B5', madera: false },
  'madera':       { color: '#A57A58', suelo: '#B08664', madera: true }
};

/* Perfil del vaso: zona poco profunda a la izquierda, zona honda a la derecha.
   'playa' (0..1) añade una rampa desde el borde (0 m) hasta 0,42 m; con playa = 0 o 1 da exactamente
   lo mismo que profundidad() de js/main.js (el volumen en m³ del configurador sale de ahí). Aquí playa
   puede valer algo intermedio para animar el cambio de tipo. */
export function profundidad(x, L, D, playa) {
  const s = Math.min(1.1, D);
  const t = (x + L / 2) / L;
  let d = s + (D - s) * suave(0.42, 0.74, t);
  if (playa > 0.001) {
    const b = Math.min(2.4, L * 0.3) * playa;
    const xb = x + L / 2;
    if (xb < b) d = Math.min(d, 0.42 * (xb / b));
    else if (xb < b + 0.4) d = Math.min(d, 0.42 + (s - 0.42) * suave(0, 1, (xb - b) / 0.4));
  }
  return d;
}

/* ---------------------------------------------------------------- oleaje de la piscina
   Brisa sobre la lámina: trenes de ondas planas de 0,12 a 1,3 m con la dispersión de aguas profundas
   (w = √(g·k)). La misma suma da la normal del agua y, con su hessiano, las cáusticas del fondo: así lo
   que brilla abajo corresponde a lo que se mueve arriba. Ronda 3: ocho trenes en vez de seis, en rumbos
   repartidos, con la pendiente de cada uno casi igual (k·A ≈ 0,009) y la suma por debajo de 0,08 (antes 0,26:
   la lámina ondulaba como una lámpara de lava y las cáusticas eran manchas gordas, no la red fina de una
   piscina con brisa). */
const OLAS = [
  // dirección (rad), longitud de onda (m), amplitud (m), fase
  [0.35, 1.3, 0.0018, 0.0], [2.9, 0.86, 0.0012, 2.2], [1.42, 0.55, 0.00085, 1.7], [4.1, 0.39, 0.0006, 4.6],
  [5.62, 0.29, 0.00045, 0.9], [2.31, 0.21, 0.00032, 4.1], [3.52, 0.16, 0.00024, 2.6], [0.95, 0.12, 0.00018, 5.3]
];
const f4 = (v) => v.toFixed(5);
/* Las ocho ondas, desenrolladas al generar el GLSL (una línea por onda, con sus constantes): con un array
   constante indexado en un bucle, ANGLE (D3D) lo emulaba con una función de indexado dinámico (aviso X4000). */
const OLAS_K = OLAS.map(([ang, lon, amp, fase]) => {
  const k = 2 * Math.PI / lon;
  return { kv: `vec2(${f4(Math.cos(ang) * k)}, ${f4(Math.sin(ang) * k)})`, kx: Math.cos(ang) * k, kz: Math.sin(ang) * k, a: f4(amp), w: f4(Math.sqrt(9.81 * k)), fase: f4(fase) };
});
const OLAS_ALTURA = OLAS_K.map((o) => `f = dot(${o.kv}, p) - ${o.w} * t + ${o.fase}; r += ${o.a} * vec3(sin(f), ${o.kv} * cos(f));`).join('\n  ');
const OLAS_HESS = OLAS_K.map((o) => `s = ${o.a} * sin(dot(${o.kv}, p) - ${o.w} * t + ${o.fase}); hxx -= ${f4(o.kx * o.kx)} * s; hxz -= ${f4(o.kx * o.kz)} * s; hzz -= ${f4(o.kz * o.kz)} * s;`).join('\n  ');

/* GLSL comunes: hash y ruido de valor del núcleo (sin senos ni fract(p * …)), ruido() con la firma de la
   v1, el oleaje y las cáusticas.
   Cáusticas por la razón de áreas: la luz que cruza una superficie ondulada se desvía y el fondo recibe
   más luz donde el haz se concentra. La intensidad es el inverso del área en que se convierte cada trozo
   de superficie al proyectarse en el fondo, es decir 1/|det J| del mapa de refracción
   F(p) = p + λ·∇h(p), con λ ≈ (1 − 1/n)·distancia: J = I + λ·H(h). Es el principio que usa «WebGL Water»
   de Evan Wallace (MIT) con una malla proyectada y derivadas de pantalla; aquí se calcula analíticamente
   con el hessiano del oleaje, sin pasada extra ni textura. Implementación propia. */
export const GLSL_COMUN = glsl('hash', 'ruidoValor') + `
float ruido(vec2 p) { return ruidoValor(p); }
// altura y pendiente (dh/dx, dh/dz) del oleaje; fuerza escala las amplitudes
vec3 oleajePiscina(vec2 p, float t, float fuerza) {
  vec3 r = vec3(0.0); float f;
  ${OLAS_ALTURA}
  return r * fuerza;
}
// intensidad relativa de la luz en el fondo (1 = sin oleaje): p, punto de la superficie por el que entró
// la luz; dist, recorrido bajo el agua (m)
float causticaPiscina(vec2 p, float t, float dist, float fuerza) {
  float hxx = 0.0, hxz = 0.0, hzz = 0.0, s;
  ${OLAS_HESS}
  float l = 0.249 * dist * fuerza;   // 1 − 1/1,333
  float det = (1.0 + l * hxx) * (1.0 + l * hzz) - l * l * hxz * hxz;
  return min(1.0 / max(abs(det), 0.04), 9.0);
}
`;

/* Perfil del vaso y gresite en GLSL (los comparten el vaso, la lámina de agua y las cáusticas).
   profundidadG() hace la misma cuenta que profundidad() (pr = L, D, playa). marcoPlanar() da la tangente y
   la bitangente de una cara a partir de su normal en el mundo: así las texturas se proyectan sin depender
   de las coordenadas UV de la malla (el vaso cambia de forma con el configurador). */
/* Niebla por rumbo (ver uNieblaAnillo en cielo.js): el color del horizonte del cielo en la dirección del píxel,
   entre 32 rumbos con Catmull-Rom (continua en color y en pendiente: con 16 rumbos en lineal se veían costuras
   en el resplandor del sol bajo). nieblaRumbo(pMundo, fogColor) se usa dentro de fog_fragment (allí ya existe
   fogColor); sin anillo devuelve la niebla común. */
export const GLSL_NIEBLA_PARS = `
uniform vec3 uNieblaAnillo[32]; uniform float uAnilloOn;
vec3 nieblaRumbo(vec3 pM, vec3 comun) {
  if (uAnilloOn < 0.5) return comun;
  vec3 dv = pM - cameraPosition;
  float f = (atan(dv.z, dv.x) / 6.2831853 + 1.0) * 32.0, fl = floor(f), t = f - fl;
  int i1 = int(mod(fl, 32.0));
  vec3 p0 = uNieblaAnillo[(i1 + 31) % 32], p1 = uNieblaAnillo[i1], p2 = uNieblaAnillo[(i1 + 1) % 32], p3 = uNieblaAnillo[(i1 + 2) % 32];
  vec3 c = 0.5 * (2.0 * p1 + (p2 - p0) * t + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t * t + (3.0 * (p1 - p2) + p3 - p0) * t * t * t);
  return max(c, vec3(0.0));
}
`;
/* Luces sin PointLight: los dos faroles del jardín que no la tienen (los otros dos sí) y, de noche, la luz de los
   dos ventanales de la casa que sale a la terraza. Alumbran el césped y los suelos con textura planar, con la
   misma atenuación que una PointLight de three (decay 1,8, alcance 7 m). xyz: posición; w: intensidad. */
export const U_FAROLES = { uFaroles: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uFarolCol: { value: new THREE.Color('#FFD3A0') } };
export const GLSL_FAROLES = `
uniform vec4 uFaroles[4]; uniform vec3 uFarolCol;
vec3 luzFaroles(vec3 p, vec3 n) {
  vec3 E = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec4 F = uFaroles[i];
    if (F.w <= 0.0) continue;
    vec3 L = F.xyz - p; float d2 = max(dot(L, L), 1e-3);
    float cosT = max(dot(L * inversesqrt(d2), n), 0.0);
    // las balizas (0 y 1, como sus PointLight) alumbran un charco de 3 m; los ventanales (2 y 3), hasta 7 m
    float R2 = i < 2 ? 9.0 : 49.0;
    float at = pow(d2, i < 2 ? -1.0 : -0.9) * pow(clamp(1.0 - (d2 / R2) * (d2 / R2), 0.0, 1.0), 2.0);
    E += uFarolCol * F.w * at * cosT;
  }
  return E;
}
`;
/* Focos LED de noche sin SpotLight (ronda 4, luces.js): tres conos con «cookie» (las cáusticas de la piscina) que
   alumbran la sombrilla, el pretil y la palmera. Son las mismas cuentas que un SpotLight de three (cono con
   penumbra en smoothstep, caída 1/d^decay con corte suave al alcance, matriz de proyección de su sombra para el
   cookie), pero en uniformes: encender o apagar no cambia el número de luces de la escena y no recompila nada.
   xyz: posición y dirección; w: intensidad (cd) y coseno del cono; K: coseno de la penumbra, decaimiento, alcance. */
export const U_FOCOS = {
  uFocos: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
  uFocosDir: { value: [new THREE.Vector4(0, -1, 0, 1), new THREE.Vector4(0, -1, 0, 1), new THREE.Vector4(0, -1, 0, 1)] },
  uFocosK: { value: [new THREE.Vector4(1, 1.6, 14, 0), new THREE.Vector4(1, 1.6, 14, 0), new THREE.Vector4(1, 1.6, 14, 0)] },
  uFocosMat: { value: [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()] },
  uFocosMapa: { value: null }, uFocosOndas: { value: 0 }, uFocosCol: { value: new THREE.Color(1, 1, 1) }, uFocosOn: { value: 0 }
};
export const GLSL_FOCOS = `
uniform vec4 uFocos[3]; uniform vec4 uFocosDir[3]; uniform vec4 uFocosK[3]; uniform mat4 uFocosMat[3];
uniform sampler2D uFocosMapa; uniform vec3 uFocosCol; uniform float uFocosOn, uFocosOndas;
// El mapa solo modula la luz. Desvanecer su dibujo antes de agotar la
// proyección evita que el marco de la textura aparezca sobre el pretil.
float pesoOndasLed(vec2 uv) {
  vec2 margen = min(uv, 1.0 - uv);
  return uFocosOndas * smoothstep(0.0, 0.095, min(margen.x, margen.y));
}
vec3 luzFocos(vec3 p, vec3 n) {
  vec3 E = vec3(0.0);
  if (uFocosOn <= 0.0) return E;
  // La pendiente se mide antes del descarte por píxel. Solo las superficies
  // alcanzadas por el haz pagan la proyección de su huella sobre el mapa.
  vec3 dxP = dFdx(p), dyP = dFdy(p);
  for (int i = 0; i < 3; i++) {
    vec4 F = uFocos[i];
    if (F.w <= 0.0) continue;
    vec3 L = F.xyz - p; float d = max(length(L), 1e-3); vec3 l = L / d;
    float cosT = dot(l, n), cosA = dot(-l, uFocosDir[i].xyz);
    if (cosT <= 0.0 || cosA <= uFocosDir[i].w) continue;
    vec4 K = uFocosK[i];
    float cono = smoothstep(uFocosDir[i].w, K.x, cosA);
    float r = d / K.z, at = (1.0 / max(pow(d, K.y), 0.01)) * pow(clamp(1.0 - r * r * r * r, 0.0, 1.0), 2.0);
    vec4 c = uFocosMat[i] * vec4(p, 1.0); vec3 cc = c.xyz / max(c.w, 1e-4);
    vec3 galleta = vec3(1.0);
    float peso = pesoOndasLed(cc.xy) * smoothstep(0.0, 0.15, cc.z) * (1.0 - smoothstep(0.99, 1.0, cc.z));
    if (peso > 0.0) {
      vec4 dx = uFocosMat[i] * vec4(dxP, 0.0), dy = uFocosMat[i] * vec4(dyP, 0.0);
      vec3 ondas = textureGrad(uFocosMapa, cc.xy, (dx.xy - cc.xy * dx.w) / c.w, (dy.xy - cc.xy * dy.w) / c.w).rgb;
      galleta = mix(galleta, ondas, peso);
    }
    E += uFocosCol * F.w * cono * at * cosT * galleta;
  }
  return E;
}
`;
export const GLSL_PERFIL = `
float profundidadG(float x, vec3 pr) {
  float L = pr.x, D = pr.y, playa = pr.z;
  float s = min(1.1, D);
  float t = (x + L * 0.5) / L;
  float d = s + (D - s) * smoothstep(0.42, 0.74, t);
  if (playa > 0.001) {
    float b = min(2.4, L * 0.3) * playa;
    float xb = x + L * 0.5;
    if (xb < b) d = min(d, 0.42 * (xb / b));
    else if (xb < b + 0.4) d = min(d, 0.42 + (s - 0.42) * smoothstep(0.0, 1.0, (xb - b) / 0.4));
  }
  return d;
}
void marcoPlanar(vec3 n, out vec3 t, out vec3 b) {
  t = abs(n.y) > 0.6 ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 1.0, 0.0), n));
  t = normalize(t - n * dot(n, t));
  b = cross(n, t);
}
`;

/* Gresite: teselas de 2,5 cm, las de verdad (antes 10 cm: de cerca se leían como azulejo de piscina y no como
   mosaico), sobre la textura CC0 «Tiles132A» de ambientCG (assets/3d/texturas/gresite-mosaico: una placa de
   30 cm con 12 × 12 teselas por repetición, con la junta en k/12). De lejos, donde una tesela cabe en menos de
   un píxel, el color se funde en el medio de la paleta (g.lejos, por fwidth): sin centelleo. De la textura salen el relieve de la junta (normal), su sombra (AO)
   y el brillo del esmalte (rugosidad); el color de cada tesela sale de la paleta del configurador (GRESITES),
   con el matiz de la textura dentro de cada una. Sin texturas (file:// o fallo de carga) se dibuja la junta
   a mano, como en la v1. */
export const GLSL_GRESITE = `
uniform sampler2D uGresCol, uGresNor, uGresArm;
uniform float uGresUsa, uGresMedia;
uniform vec3 uTA, uTB, uTC, uJunta;
// ola de teselas al cambiar de gresite (configurador): paleta anterior (uTA0…) y frente que recorre el vaso
// tesela a tesela; uOlaG = (inicio en s, x de salida, largo, activa)
uniform vec3 uTA0, uTB0, uTC0, uJunta0;
uniform vec4 uOlaG;
struct Gresite { vec3 color; float junta; float ao; float rug; vec3 nor; float lejos; vec2 uv; };
vec3 tonoTesela(ivec2 cel, float k) {
  float r = azarCelda(cel);
  vec3 tes = r < 0.55 ? uTA : (r < 0.86 ? uTB : uTC);
  if (uOlaG.w > 0.5) {
    vec3 anterior = r < 0.55 ? uTA0 : (r < 0.86 ? uTB0 : uTC0);
    tes = mix(anterior, tes, k) * (1.0 + 0.4 * sin(3.14159265 * k));
  }
  return tes * (0.93 + 0.14 * azarCelda(cel + ivec2(7, 13)));
}
Gresite gresite(vec3 p, vec3 n) {
  Gresite g;
  vec3 t, b; marcoPlanar(n, t, b);
  const float TES = 0.025;   // lado de la tesela (m)
  vec2 q = vec2(dot(p, t), dot(p, b)) / TES;
  g.uv = q / 12.0;
  vec2 cel = floor(q), f = fract(q);
  float kO = 1.0;
  vec3 jun = uJunta, med = uTA * 0.55 + uTB * 0.31 + uTC * 0.14;
  if (uOlaG.w > 0.5) {
    // cada tesela cambia entera: su centro (en el mundo) fija su turno, con algo de azar
    vec3 cen = p + (t * (cel.x + 0.5 - q.x) + b * (cel.y + 0.5 - q.y)) * TES;
    float turno = uOlaG.x + clamp((cen.x - uOlaG.y) / max(uOlaG.z, 0.1), 0.0, 1.0) * 0.85 + 0.25 * azarCelda(ivec2(cel) + ivec2(3, 5));
    kO = smoothstep(turno, turno + 0.14, uTime);
    jun = mix(uJunta0, uJunta, kO);
    med = mix(uTA0 * 0.55 + uTB0 * 0.31 + uTC0 * 0.14, med, smoothstep(uOlaG.x, uOlaG.x + 1.1, uTime));
  }
  vec2 fw = max(fwidth(q), vec2(0.0001));
  g.lejos = smoothstep(0.15, 0.64, max(fw.x, fw.y));
  // La refracción hace que un píxel cruce una junta de un fotograma al
  // siguiente. Integramos el trozo de cada tesela vecina que cubre ese píxel.
  ivec2 id = ivec2(cel), lado = ivec2(sign(f - 0.5));
  vec2 peso = max(vec2(0.0), 0.5 - min(f, 1.0 - f) / fw);
  vec3 tes = tonoTesela(id, kO);
  if (g.lejos < 1.0 && max(peso.x, peso.y) > 0.0) {
    ivec2 dx = ivec2(lado.x, 0), dy = ivec2(0, lado.y);
    vec3 fila = mix(tes, tonoTesela(id + dx, kO), peso.x);
    vec3 otra = mix(tonoTesela(id + dy, kO), tonoTesela(id + lado, kO), peso.x);
    tes = mix(fila, otra, peso.y);
  }
  // junta dibujada (sin texturas) y la de la textura (rugosidad alta = junta de cemento)
  vec2 sj = smoothstep(vec2(0.075) - fw, vec2(0.075) + fw, f) * smoothstep(vec2(0.075) - fw, vec2(0.075) + fw, 1.0 - f);
  float juntaProc = 1.0 - sj.x * sj.y;
  vec3 tc = texture(uGresCol, g.uv).rgb;
  vec3 ta = texture(uGresArm, g.uv).rgb;
  vec3 tn = texture(uGresNor, g.uv, 0.3).xyz * 2.0 - 1.0;
  float juntaTex = smoothstep(0.42, 0.72, ta.g);
  g.junta = mix(mix(juntaProc, juntaTex, uGresUsa), 0.13, g.lejos);
  float matiz = mix(1.0, clamp(dot(tc, vec3(0.2126, 0.7152, 0.0722)) / uGresMedia, 0.78, 1.22), uGresUsa * (1.0 - g.junta));
  g.color = mix(mix(tes * matiz, jun, g.junta * 0.9), mix(med, jun, 0.12), g.lejos);
  g.ao = mix(1.0, ta.r, uGresUsa);
  g.rug = mix(mix(0.16, 0.85, g.junta * (1.0 - g.lejos)), ta.g, uGresUsa);
  g.nor = normalize(mix(n, t * tn.x + b * tn.y + n * tn.z, uGresUsa * (1.0 - g.lejos)));
  return g;
}
`;

/* Césped vivo: manchas grandes, matas y franjas de cortacésped. Se inyecta en el material
   estándar de three.js para conservar luces y sombras. */
export function variarSuelo(material, franjas, escala) {
  material.onBeforeCompile = function (sh) {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundoS;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundoS = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundoS;\n' + GLSL_COMUN)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + [
        '{ vec2 pz = vMundoS.xz * ' + (escala || 1).toFixed(4) + ';',
        '  float g1 = ruido(pz * 0.07) * 0.62 + ruido(pz * 0.21 + 3.1) * 0.38;',
        '  float g2 = ruido(pz * 1.3 + 7.7);',
        '  vec3 v = vec3(0.8 + 0.34 * g1) * (0.93 + 0.12 * g2);',
        // lejos de la piscina, el césped cuidado se vuelve prado seco
        franjas ? '  float lejos = smoothstep(14.0, 38.0, length(vMundoS.xz - vec2(0.0, -3.0)) + (g1 - 0.5) * 14.0);' : '  float lejos = 0.0;',
        franjas ? '  v *= 0.95 + 0.075 * smoothstep(0.25, 0.75, 0.5 + 0.5 * sin(pz.x * 2.0944)) * (1.0 - lejos);' : '',
        '  v = mix(v, v * vec3(1.12, 1.05, 0.72), max(smoothstep(0.6, 0.86, g1) * 0.55, lejos * 0.7));',
        '  diffuseColor.rgb *= v; }'
      ].join('\n'));
  };
  material.customProgramCacheKey = function () { return 'aqf-suelo-' + (franjas ? 1 : 0) + '-' + (escala || 1); };
}
