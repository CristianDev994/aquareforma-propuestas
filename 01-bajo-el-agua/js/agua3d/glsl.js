/* =============================================================================
   agua3d/glsl.js — sombreadores del motor 3D del agua (propuesta 1, niveles 2-3).
   Código propio. Técnicas publicadas que se reimplementan (sin copiar código):
   - Cáusticas por razón de áreas sobre una malla de la superficie refractada y proyectada al fondo
     y a las paredes: la técnica de «WebGL Water» de Evan Wallace (2011, licencia MIT), escrita aquí
     desde cero para este vaso (fondo en pendiente y dos paredes) y esta cámara (FRAG_CAUSTICA).
   - Cáusticas analíticas (respaldo sin texturas de media precisión): inverso del jacobiano de la
     proyección de la luz refractada, con la hessiana de las ondas (óptica geométrica).
   - Nitidez adaptativa al contraste al reescalar (FRAG_NITIDEZ): la idea de AMD FidelityFX CAS
     (licencia MIT), reescrita con una fórmula propia y con compresión reversible del HDR.
   - Fresnel de Schlick, GGX con Smith correlado y el hash lowbias32: fragmentos del núcleo
     (assets/3d/nucleo3d.js, glsl('hash', 'fresnel', 'ggx')).
   Convenio: px CSS de la ventana (x a la derecha, y hacia abajo); z hacia el ojo; el agua en z = 0.
   ============================================================================= */

/* Triángulo a pantalla completa (sin cámara) */
export const VERT_TRI = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';

/* Oleaje analítico: 3 olas de fondo y 10 ondas finas; fases ya calculadas en la CPU (doble precisión).
   Lo comparten la vista (FRAG_PISCINA) y la malla de cáusticas (VERT_CAUSTICA). */
export const GLSL_ONDAS = `
uniform vec4 uOlas[3];       // kx, ky (rad/px), amplitud (px), fase
uniform vec4 uOndas[10];     // ídem
vec2 gradOlas(vec2 p) {
  vec2 g = vec2(0.0);
  for (int i = 0; i < 3; i++) { vec4 o = uOlas[i]; g += o.z * cos(dot(o.xy, p) + o.w) * o.xy; }
  return g;
}
vec2 gradFinas(vec2 p) {
  vec2 g = vec2(0.0);
  for (int i = 0; i < 10; i++) { vec4 o = uOndas[i]; g += o.z * cos(dot(o.xy, p) + o.w) * o.xy; }
  return g;
}
vec3 hessFinas(vec2 p) {     // (xx, xy, yy)
  vec3 h = vec3(0.0);
  for (int i = 0; i < 10; i++) { vec4 o = uOndas[i]; h -= o.z * sin(dot(o.xy, p) + o.w) * vec3(o.x * o.x, o.x * o.y, o.y * o.y); }
  return h;
}`;

/* Lectura de la simulación de altura (agua3d/sim.js): la pendiente va en .zw */
export const GLSL_SIM = `
#ifdef SIM
uniform sampler2D uSimTex;
uniform vec4 uSimDom;        // origen del dominio (px de la ventana) e inversa de su tamaño
uniform float uSimPeso;
vec2 gradSim(vec2 p) {
  vec2 uv = (p - uSimDom.xy) * uSimDom.zw;
  if (min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y)) < 0.0) return vec2(0.0);
  return textureLod(uSimTex, uv, 0.0).zw;
}
#endif`;

/* Las paredes de los vasos van pegadas a la línea ondulada del DOM (el borde de la coronación, que dibuja
   main.js con la misma ola()); la de la cabecera y la del pie son rectas (semilla < 0). Lo comparten la
   vista y la malla de cáusticas. */
export const GLSL_PAREDES = `
uniform float uT;            // s
uniform float uOleaje;       // amplitud de la 3.ª onda de ola() (la de main.js)
uniform vec4  uParedes[4];   // por vaso: semilla de ola() de la pared de arriba y de la de abajo (< 0: recta), nivel del agua junto a cada una (px)
// La ola de las orillas: 4 copias iguales (js/main.js, que dibuja el SVG; el GLSL del nivel 1 en js/agua.js;
// esta, y js/agua3d/particulas.js). No cambiar una sin las demás.
float ola(float x, float t, float oleaje, float s) {
  return 5.0 * sin(x * 0.016535 + t * 1.1 + s) + 2.6 * sin(x * 0.041888 - t * 1.7 + s * 2.0) + oleaje * sin(x * 0.008976 + t * 2.2 + s * 3.0);
}
float lineaPared(float x, float y0, float semilla) {
  return semilla < 0.0 ? y0 : y0 + ola(x, uT, uOleaje, semilla);
}`;

/* La entrada (main.js lleva el reloj y la sincroniza con el titular, que emerge en un círculo desde la gota):
   tras el frente ya ha salido el sol; delante, todavía no. El frente es una ola larga y rápida (una cresta
   gaussiana) que enfoca la luz en un anillo. Lo comparten la vista y la malla de cáusticas. */
export const GLSL_INTRO = `
uniform vec4 uIntro;         // centro del frente (px de la ventana, en el agua), radio (px), activa (0/1)
uniform vec2 uIntroOla;      // la ola del frente: altura y anchura (px)
// Detrás del frente de la entrada: nada antes de que empiece a abrirse (radio 0: antes había un disco de luz
// en el punto de impacto antes de que cayera la gota) y un borde irregular, como el de una ola que se abre,
// no un círculo perfecto (se leía como un ojo de buey)
float trasFrente(vec2 p) {
  if (uIntro.w < 0.5) return 1.0;
  if (uIntro.z <= 0.0) return 0.0;
  vec2 v = p - uIntro.xy;
  float a = atan(v.y, v.x);
  float r = uIntro.z * (1.0 + 0.07 * sin(5.0 * a + 1.3) + 0.045 * sin(9.0 * a - 0.7) + 0.03 * sin(14.0 * a + 2.2));
  return (1.0 - smoothstep(r - 20.0, r + 50.0, length(v))) * smoothstep(0.0, 60.0, uIntro.z);
}
vec2 gradFrente(vec2 p) {
  if (uIntro.w < 0.5 || uIntroOla.x <= 0.0) return vec2(0.0);
  vec2 v = p - uIntro.xy;
  float r = length(v) + 1e-3, x = (r - uIntro.z) / uIntroOla.y;
  return uIntroOla.x * (-2.0 * x / uIntroOla.y) * exp(-x * x) * (v / r);
}`;

/* ─────────── Cáusticas: malla de la superficie proyectada (técnica de Evan Wallace) ───────────
   Cada vértice es un punto x de la superficie. Su normal (oleaje + simulación) refracta el sol; el
   rayo baja hasta el fondo en pendiente o una de las dos paredes de su vaso (P), y P se lleva al
   plano de referencia z = 0 siguiendo la luz media sin ondas: ref = P.xy − d · uSolDesv. Con el
   agua quieta ref = x (intensidad 1); con ondas, los triángulos se encogen donde la luz se
   concentra. La intensidad es la razón de áreas: área en la superficie / área en la textura,
   con las derivadas de pantalla de x (el área en la textura de un texel es constante). Mezcla
   aditiva: donde la malla se pliega (las cúspides), los triángulos se suman. Fuera de los vasos no
   entra luz (vLuz = 0): la sombra de los bordes sale sola, ondulada por las olas junto a la pared. */
export const VERT_CAUSTICA = `
uniform vec4 uDomC;          // dominio de la malla y de la textura: origen (px de la ventana) y tamaño
uniform vec4 uTramos[4];     // vasos: y de la pared de arriba y de abajo, profundidad arriba y abajo (px)
uniform int uNumTramos;
uniform vec3 uSolDir;        // hacia el sol
uniform vec2 uSolDesv;       // desplazamiento de la luz media por px de profundidad
uniform vec2 uSolHz;         // desplazamiento hacia el sol por px de altura (sobre el agua)
uniform float uBorde;        // px: el agua, por debajo de la coronación
uniform float uIor;          // índice de refracción de este canal
uniform vec4 uSombras[16];   // lo que flota (px de la ventana): centro, semiancho, semialto
uniform vec4 uSombrasF[16];  // radio de las esquinas, opacidad, tipo (0 lleno, 1 corchera), -
uniform int uNumSombras;
varying vec2 vViejo;
varying float vLuz;
// Lo que flota tapa el sol: la luz que entra por x no llega al fondo (0 = sombra entera)
float luzTrasFlotantes(vec2 x) {
  float l = 1.0;
  for (int i = 0; i < 16; i++) {
    if (i >= uNumSombras) break;
    vec4 r = uSombras[i], f = uSombrasF[i];
    if (f.z > 1.5) continue;           // tipo 2: solo la máscara de legibilidad (en la vista)
    vec2 q = abs(x - r.xy) - r.zw + f.x;
    float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - f.x;
    float tapa = 1.0 - smoothstep(-1.5, 1.5, sd);
    if (f.z > 0.5) {   // corchera: flotadores de 14 px en fila (sombra a puntos)
      float c = mod(x.x - r.x + r.z, 14.0) - 7.0;
      tapa *= 1.0 - smoothstep(4.8, 6.4, length(vec2(c, x.y - r.y)));
    }
    l *= 1.0 - f.y * tapa;
  }
  return l;
}
void main() {
  vec2 x = uDomC.xy + position.xy * uDomC.zw;
  vec4 tr = vec4(0.0), pa = vec4(-1.0, -1.0, 0.0, 0.0);
  float agua = 0.0;
  for (int i = 0; i < 4; i++) {
    if (i >= uNumTramos) break;
    vec4 q = uTramos[i], w4 = uParedes[i];
    if (x.y >= lineaPared(x.x, q.x, w4.x) && x.y < lineaPared(x.x, q.y, w4.y)) { tr = q; pa = w4; agua = 1.0; }
  }
  // La coronación y lo que flota están en el plano de la página, uBorde por encima del agua: la luz que
  // entra por x lo cruzó en xc. Si allí hay coronación (fuera del vaso) o una tarjeta, no entra.
  vec2 xc = x + uSolHz * uBorde;
  float luz = agua * step(lineaPared(xc.x, tr.x, pa.x), xc.y) * step(xc.y, lineaPared(xc.x, tr.y, pa.y));
  if (luz > 0.5 && uNumSombras > 0) luz *= luzTrasFlotantes(xc);
  vec2 ref = x;
  if (agua > 0.5) {
    vec2 g = gradOlas(x) + gradFinas(x) + gradFrente(x);
#ifdef SIM
    g += gradSim(x);
#endif
    vec3 N = normalize(vec3(-g, 1.0));
    vec3 L = refract(-uSolDir, N, 1.0 / uIor);
    float pend = (tr.w - tr.z) / max(tr.y - tr.x, 1.0);
    float a0 = tr.z - pend * tr.x;
    float tS = (a0 + pend * x.y) / max(-(L.z + pend * L.y), 1e-4);
    float tP = 1e9;
    if (L.y < -1e-6) tP = (lineaPared(x.x, tr.x, pa.x) - x.y) / L.y;
    else if (L.y > 1e-6) tP = (lineaPared(x.x, tr.y, pa.y) - x.y) / L.y;
    vec3 P = vec3(x, 0.0) + max(min(tS, tP), 0.0) * L;
    ref = P.xy + P.z * uSolDesv;      // P.z = −d
    luz *= trasFrente(P.xy);          // la entrada: el sol sale tras el frente, donde se mira (en el fondo)
  }
  vViejo = x;
  vLuz = luz;
  gl_Position = vec4((ref - uDomC.xy) / uDomC.zw * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAG_CAUSTICA = `
uniform vec4 uCanal;         // en qué canal escribe (con dispersión, uno por pasada)
uniform float uAreaTexel;    // px² de la textura por texel
varying vec2 vViejo;
varying float vLuz;
void main() {
  vec2 a = dFdx(vViejo), b = dFdy(vViejo);
  float I = abs(a.x * b.y - a.y * b.x) / uAreaTexel;
  gl_FragColor = uCanal * (min(I, 48.0) * vLuz);
}`;

/* ─────────── Nitidez al reescalar (escala dinámica) ───────────
   Reescala la piscina (pintada a menos resolución) a la del lienzo y le devuelve el detalle de las
   juntas con un realce que se modera donde ya hay contraste (para no crear halos). El HDR se
   comprime de forma reversible (x / (1 + max)) para que un destello no decida el realce. */
export const FRAG_NITIDEZ = `
uniform sampler2D uEntrada;
uniform vec2 uTamEntrada;    // px del dispositivo de la piscina reducida
uniform vec2 uTamSalida;     // px del dispositivo del lienzo
uniform float uNitidez;      // 0..1
vec3 comprimir(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 expandir(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-3); }
void main() {
  vec2 uv = gl_FragCoord.xy / uTamSalida;
  vec2 t = 1.0 / uTamEntrada;
  vec3 c = comprimir(texture2D(uEntrada, uv).rgb);
  vec3 n = comprimir(texture2D(uEntrada, uv + vec2(0.0, t.y)).rgb);
  vec3 s = comprimir(texture2D(uEntrada, uv - vec2(0.0, t.y)).rgb);
  vec3 e = comprimir(texture2D(uEntrada, uv + vec2(t.x, 0.0)).rgb);
  vec3 o = comprimir(texture2D(uEntrada, uv - vec2(t.x, 0.0)).rgb);
  vec3 mn = min(c, min(min(n, s), min(e, o)));
  vec3 mx = max(c, max(max(n, s), max(e, o)));
  // margen hasta el negro o el blanco relativo al máximo local: poco margen, poco realce
  vec3 margen = clamp(min(mn, 1.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0);
  vec3 w = -sqrt(margen) * mix(0.0, 0.2, uNitidez);
  vec3 r = (c + w * (n + s + e + o)) / (1.0 + 4.0 * w);
  gl_FragColor = vec4(expandir(clamp(r, 0.0, 0.995)), 1.0);
}`;

/* ─────────── La piscina, trazada píxel a píxel ─────────── */
export const FRAG_PISCINA = `
#define PI 3.14159265
#define N_AGUA 1.333

uniform vec2  uRes;          // búfer de dibujo (px del dispositivo)
uniform float uPx;           // px del dispositivo por px CSS
uniform float uScroll;       // scroll de la página (px CSS)
uniform vec3  uOjo;          // ojo: x, y (px CSS de la ventana), altura sobre el agua (px)
uniform vec4  uTramos[4];    // vasos visibles: y de la pared de arriba y de abajo (ventana), profundidad arriba y abajo (px)
uniform float uOjosY[4];     // y del ojo por vaso (movimiento reducido: un ojo fijo en cada vaso, sin paralaje)
uniform float uTramoId[4];   // qué vaso de la página es (0 la portada, 1 Piscinas, 2 Método, 3 Zonas, 4 Preguntas, 5 Contacto)
uniform int   uNumTramos;
uniform vec4  uGotas[16];    // gotas activas (modo analítico): x, y (ventana), edad (s), fuerza
uniform int   uNumGotas;
uniform vec4  uGotaForma;    // número de onda, velocidad, anchura inicial, anchura por segundo
uniform vec3  uGotaAmp;      // amplitud por unidad de fuerza, caída con la distancia, peso en las cáusticas
uniform vec3  uSolDir;       // hacia el sol (mundo: x derecha, y abajo, z arriba)
uniform vec3  uSolRad;       // irradiancia del sol (perpendicular)
uniform vec3  uSolAgua;      // dirección de la luz del sol dentro del agua (hacia abajo)
uniform vec2  uSolDesv;      // desplazamiento horizontal de esa luz por px de profundidad
uniform vec4  uSolA;         // matriz de enfoque por px de profundidad (cáusticas analíticas)
uniform float uSolT;         // transmisión de Fresnel del sol al entrar
uniform vec3  uAbs;          // absorción por px
uniform vec3  uHondo;        // luz dispersada por el agua honda
uniform vec2  uCaus;         // suavidad de las cáusticas analíticas: base y por m de profundidad
uniform float uDispersion;   // 1: el rojo y el azul enfocan distinto (cáusticas analíticas)
uniform float uLuz;          // 0..1: el sol que se enciende en la entrada
uniform vec4  uLogo;         // logo en el fondo: centro (px de página), alto, opacidad
uniform vec4  uOrillas[4];   // línea de agua del DOM: y en la ventana, lado, oleaje, semilla
uniform int   uNumOrillas;
uniform float uBorde;        // px: el agua, por debajo del plano de la página (la coronación, el DOM)
uniform float uOjosZ[4];     // altura del ojo sobre la página por vaso (px; el «dolly» al entrar en un vaso más hondo)
uniform vec2  uSolHz;        // desplazamiento hacia el sol por px de altura, sobre el agua
uniform vec4  uEspuma;       // espuma junto a las paredes: cantidad (0..1), deriva (px/s), -, -
uniform vec4  uIntroAnillo;  // la gota de la entrada: centro (px de la ventana, en el agua), radio del anillo de espuma, opacidad
uniform vec4  uSombras[16];  // lo que flota y los textos (main.js): centro, semiancho, semialto (px de la ventana)
uniform vec4  uSombrasF[16]; // radio de las esquinas, opacidad, tipo (0 lleno, 1 corchera, 2 máscara de legibilidad), -
uniform int   uNumSombras;
uniform float uTesela;       // px
uniform float uJunta;        // px
uniform float uS;            // px por metro
uniform float uExpo;
uniform vec2  uGiro;         // giro del cielo (cos, sin)
uniform float uVistaFinas;   // peso de las ondas finas en la refracción de la vista
uniform vec3  uGrado;        // luz que llega al fondo según el profundímetro, por canal (bajar = menos luz y más azul)
uniform float uContraste;    // contraste de las cáusticas (más hondo, más suaves: el texto se lee mejor)
uniform vec4  uLuzK;         // luz del cielo en el fondo (factor), realce de las cáusticas (potencia y normalización), su suavizado detrás del texto
uniform vec2  uGrano;        // grano fino: amplitud y semilla del fotograma
uniform vec4  uNoche;        // final de Contacto: noche (0..1), y de la pared del fondo del último vaso (ventana) y x del foco (px)
uniform vec3  uLed;          // irradiancia de un foco LED a 1 m, de frente (lineal)
uniform sampler2D uMascara;  // máscara de legibilidad por renglón (main.js), en px de página: R oscurecido, G texto
uniform vec4  uMascaraDom;   // texel por px de página (x, y); w: 1 si la hay (si no, la de los bloques de uSombras)
#ifdef CON_CIELO
uniform samplerCube envMap;  // PMREM del HDR (three 0.187: cubo con mipmaps)
uniform float uCieloLods;    // su último nivel de mipmap (uniforme: la piscina se compila antes de tener el cielo)
#endif
#ifdef CAUS_RT
uniform sampler2D uCausTex;  // cáusticas de la malla (agua3d/causticas.js)
uniform vec4  uCausDom;      // origen (px de la ventana) e inversa del tamaño del dominio
uniform vec4  uCausLod;      // px por texel, borrosidad base (px), por px de profundidad, peso del halo
uniform vec4  uCausK;        // rodilla de los picos, desenfoque extra detrás del texto (niveles de mipmap), -, -
#endif
#ifdef LOGO_SDF
uniform sampler2D uLogoSdf;  // distancias con signo (unidades del SVG): R forma; G, B, A capas de detalle
uniform vec4  uLogoCaja;     // extensión de esa textura (unidades del SVG): origen y tamaño
uniform vec4  uLogoVB;       // viewBox del SVG
uniform vec4  uLogoArriba;   // color de la forma arriba (lineal) e y de ese color (unidades del SVG)
uniform vec4  uLogoAbajo;    // ídem abajo
uniform vec4  uLogoCapa[3];  // capas de detalle: color (lineal) y opacidad
uniform int   uLogoCapas;
#endif

// ----- Cielo -----
vec3 aCielo(vec3 d) {        // mundo (z arriba) → convenio de three (y arriba), girado
  vec3 s = vec3(d.x, d.z, -d.y);
  return vec3(uGiro.x * s.x - uGiro.y * s.z, s.y, uGiro.y * s.x + uGiro.x * s.z);
}
vec3 cielo(vec3 d, float rug) {
#ifdef CON_CIELO
  float r = clamp(rug, 0.0, 1.0);
  return textureLod(envMap, aCielo(d), uCieloLods * r * (2.0 - r)).rgb;
#else
  float z = clamp(d.z, 0.0, 1.0);   // sin el HDR: degradado de mediodía
  return mix(vec3(1.7, 1.85, 2.0), vec3(0.32, 0.58, 1.15), sqrt(z)) * mix(1.0, 0.55, rug * rug);
#endif
}

// ----- Gotas analíticas (solo sin simulación): paquetes de ondas circulares con su hessiana -----
vec2 gotas(vec2 p, out vec3 hg) {
  vec2 g = vec2(0.0);
  hg = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    if (i >= uNumGotas) break;
    vec4 d = uGotas[i];
    vec2 v = p - d.xy;
    float r = length(v) + 0.001;
    vec2 u = v / r;
    float frente = r - d.z * uGotaForma.y;
    float s = uGotaForma.z + d.z * uGotaForma.w;
    float is2 = 1.0 / (s * s);
    float env = exp(-frente * frente * 0.5 * is2);
    if (env < 1e-4) continue;
    float k = uGotaForma.x;
    float amp = d.w * uGotaAmp.x * exp(-d.z * 1.15) / (1.0 + r * uGotaAmp.y);
    float sn = sin(k * frente), cs = cos(k * frente);
    float dh = amp * env * (k * cs - frente * is2 * sn);
    float d2h = amp * env * ((frente * frente * is2 * is2 - is2 - k * k) * sn - 2.0 * frente * k * is2 * cs);
    g += dh * u;
    hg += d2h * vec3(u.x * u.x, u.x * u.y, u.y * u.y) + (dh / max(r, 8.0)) * vec3(1.0 - u.x * u.x, -u.x * u.y, 1.0 - u.y * u.y);
  }
  return g;
}

// Cenefa de la línea de agua: 8 filas oscuras desde la coronación (6 por encima del agua y 2 por debajo, si
// uBorde es de 15 cm) y una fila clara al final. dc: px por debajo de la coronación. 0 nada, 1 oscura, 2 clara
// Lo que flota (tipo 0 y 1 de main.js) tapa el sol: la luz que cruzó el plano de la página por xc no
// llega. Como en la malla de cáusticas, pero con la penumbra del disco del sol según la profundidad (pen)
float luzFlotantes(vec2 xc, float pen) {
  float l = 1.0;
  for (int i = 0; i < 16; i++) {
    if (i >= uNumSombras) break;
    vec4 r = uSombras[i], f = uSombrasF[i];
    if (f.z > 1.5) continue;
    vec2 q = abs(xc - r.xy) - r.zw + f.x;
    float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - f.x;
    float tapa = 1.0 - smoothstep(-pen, pen, sd);
    if (f.z > 0.5) {   // corchera: flotadores de 14 px; con mucha penumbra, una banda gris
      float c = mod(xc.x - r.x + r.z, 14.0) - 7.0;
      float puntos = 1.0 - smoothstep(5.6 - 0.8 - pen, 5.6 + 0.8 + pen, length(vec2(c, xc.y - r.y)));
      tapa = mix(puntos, 0.6 * (1.0 - smoothstep(5.6 - pen, 5.6 + pen, abs(xc.y - r.y))), smoothstep(2.0, 7.0, pen));
    }
    l *= 1.0 - f.y * tapa;
  }
  return l;
}

float cenefaFila(float dc) {
  float fin = uBorde + 0.075 * uS;
  return dc < fin - uTesela ? 1.0 : dc < fin ? 2.0 : 0.0;
}

#ifdef CAUS_RT
// ----- Luz del sol bajo el agua: cáusticas de la malla. x0: por dónde entraría la luz sin ondas -----
// lodExtra: más desenfoque (niveles de mipmap) detrás del texto: la letra no se apoya en filamentos nítidos
vec3 causticaRT(vec2 x0, float d, float sombraP, float lodExtra) {
  vec2 uv = (x0 - uCausDom.xy) * uCausDom.zw;
  float borde = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y));
  float lod = log2(max((uCausLod.y + uCausLod.z * d) / uCausLod.x, 1.0)) + lodExtra;
  vec3 c = textureLod(uCausTex, uv, lod).rgb;
  vec3 halo = textureLod(uCausTex, uv, lod + 2.2).rgb;
  c = mix(c, halo, uCausLod.w);
  // Realce suave: c^γ (normalizado para que la media siga cerca de 1), la red de las fotos de una piscina al
  // sol. Y una rodilla, c·(1 + k)/(1 + k·c): 1 sigue siendo 1, pero un cruce no pasa de unas 2,5 veces la
  // media (con γ 1,8 y sin rodilla los filamentos quemaban: neón con halo de bloom)
  c = pow(max(c, vec3(0.0)), vec3(uLuzK.y)) * uLuzK.z;
  c = c * (1.0 + uCausK.x) / (1.0 + uCausK.x * c);
  return mix(vec3(sombraP), c, smoothstep(0.0, 0.012, borde));   // fuera de la textura: agua quieta
}
#ifdef RAYOS
// ----- Rayos: el sol que el agua dispersa hacia el ojo a lo largo del rayo de vista (in-scattering) -----
// En un agua alumbrada por igual ya está en uHondo; aquí va la diferencia: el rayo cruza los haces que
// enfocan las ondas (suman) y la sombra de la coronación y de lo que flota (restan). RAYOS muestras entre la
// superficie (W) y el fondo (W + tH·T); cada una lee la textura de cáusticas por donde entró la luz que la
// alumbra, más borrosa cuanto más lejos del fondo (allí la luz aún no se ha enfocado), con lo que se absorbe
// a la ida y a la vuelta, y desfasadas con el ruido azul del núcleo (fijo: si cambia en cada fotograma, sin
// acumulación temporal, se ve un punteado que parpadea). Devuelve
// ∫ (luz del sol − 1)·transmitancia a lo largo del rayo (px).
uniform sampler2D uRuidoAzul;
uniform vec4 uRayos;         // dispersión (1/m, con la fase), fotograma del ruido, borrosidad por px sobre el fondo, -
vec3 rayosSol(vec3 W, vec3 T, float tH, float d) {
  float j = ruidoAzul(uRuidoAzul, gl_FragCoord.xy, uRayos.y).x;
  vec2 paso = tH * (T.xy + T.z * uSolDesv);   // de la entrada de la luz que alumbra la superficie a la del fondo
  float lod0 = log2(max(length(paso) / (float(RAYOS) * uCausLod.x), 1.0));
  float lz = max(-uSolAgua.z, 0.2);
  vec3 suma = vec3(0.0);
  for (int i = 0; i < RAYOS; i++) {
    float s = (float(i) + j) / float(RAYOS);
    float z = -s * tH * T.z;                   // profundidad de la muestra
    vec2 uv = (W.xy + s * paso - uCausDom.xy) * uCausDom.zw;
    float lod = max(lod0, log2(max((uCausLod.y + uCausLod.z * d + uRayos.z * max(d - z, 0.0)) / uCausLod.x, 1.0)));
    vec3 c = textureLod(uCausTex, uv, lod).rgb;
    float fuera = step(min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y)), 0.0);
    suma += (mix(c, vec3(1.0), fuera) - 1.0) * exp(-uAbs * (s * tH + z / lz));
  }
  return suma * (tH / float(RAYOS));
}
#endif
#else
// ----- Cáusticas analíticas: F(x) = x + d·o + A·∇h(x); intensidad = 1/|det(I + A·H)| -----
vec3 causticaSol(vec2 p, float d, vec4 tr, out float sombra) {
  vec2 x0 = p - d * uSolDesv;
  mat2 A = d * mat2(uSolA.xy, uSolA.zw);
  vec3 hD;
  vec2 g0 = gradFinas(x0) + uGotaAmp.z * gotas(x0, hD);
  vec2 x1 = x0 - A * g0;
  float pen = 3.0 + 0.014 * d;
  float yc = x1.y + uSolHz.y * uBorde;   // la luz cruzó el plano de la coronación aquí
  sombra = smoothstep(tr.x - pen, tr.x + pen, yc) * (1.0 - smoothstep(tr.y - pen, tr.y + pen, yc));
  vec3 h = hessFinas(x1) + uGotaAmp.z * hD;
  mat2 AH = A * mat2(h.x, h.y, h.y, h.z);
  vec3 kc = vec3(1.0) + uDispersion * vec3(-0.01, 0.0, 0.01);   // la real es de ±0,7 %: con más, tintes lila
  // Sin índices dinámicos sobre vectores (det[c]): ANGLE/D3D11 los convierte en una función auxiliar que da el
  // aviso X4000 de variable quizá sin iniciar
  mat2 I2 = mat2(1.0);
  vec3 det = vec3(determinant(I2 + kc.x * AH), determinant(I2 + kc.y * AH), determinant(I2 + kc.z * AH));
  float hondura = max(d - 0.9 * uS, 0.0) / uS;
  float eps = uCaus.x + uCaus.y * hondura;
  vec3 nitida = inversesqrt(det * det + eps * eps);
  vec3 halo = inversesqrt(det * det + 0.49);
  vec3 m = mix(nitida, halo, min(0.85, 0.5 + 0.2 * hondura)) * 1.12;
  return 5.0 * m / (5.0 + m);
}
#endif

// ----- El final de Contacto: anochece y se enciende el foco LED de la pared del fondo (la del pie) -----
// uNoche: cuánto es de noche (0..1), y de esa pared en la ventana y x del foco (px; en el centro: a la escala
// del agua, 1 m son 700-1100 px y el foco de al lado, a 1,5-2 m, cae fuera de la ventana). Es una lente de
// 20 cm a 45 cm bajo el agua que mira al vaso (−y), con un lóbulo de coseno; uLed, su irradiancia de frente
// a 1 m (lineal; el sol da unos 4). Óptica geométrica y dispersión simple de una fuente en un medio
// homogéneo (integral cerrada, más abajo); código propio.
#define LED_Z 0.45
#define LED_R 0.12
#define LED_SIGMA 0.035   // dispersión del agua de una piscina limpia (1/m): el halo es σ/(4π) de la luz
vec3 posLed(float yPared) { return vec3(uNoche.z, yPared, -LED_Z * uS); }
vec3 luzLed(vec3 P, vec3 n, float yPared) {
  vec3 dl = posLed(yPared) - P;
  float r = max(length(dl), LED_R * uS);
  vec3 l = dl / r;
  return max(l.y, 0.0) * max(dot(n, l), 0.0) * (uS * uS) / (r * r) * exp(-uAbs * r) * uLed;
}
// La luz del foco que el agua dispersa hacia el ojo a lo largo del rayo (de W, en la superficie, a tH):
// ∫ ds / r² = (atan((tH − s0)/h) + atan(s0/h)) / h, con h la distancia mínima al foco (suavizada con el
// radio de la lente: no es un punto) y s0 dónde se da; el lóbulo y la extinción, los del punto más
// cercano. El lóbulo se mide desde un vértice 15 cm detrás de la lente (cerca de ella, el haz ya es ancho);
// la extinción del halo, más fuerte que la del agua (1,8/m: lo deja recogido junto al foco). Por σ/(4π).
vec3 haloLed(vec3 W, vec3 T, float tH, float yPared) {
  vec3 L = posLed(yPared), w = W - L;
  float s0 = -dot(w, T);
  float h = sqrt(max(dot(w, w) - s0 * s0, 0.0) + LED_R * LED_R * uS * uS);
  float ang = atan((tH - s0) / h) + atan(s0 / h);
  float sc = clamp(s0, 0.0, tH);
  vec3 C = W + sc * T;
  float rc = length(C - L);
  vec3 Lv = L + vec3(0.0, 0.15 * uS, 0.0);
  float lob = clamp((Lv.y - C.y) / max(length(C - Lv), 1.0) + 0.15, 0.0, 1.0);
  return lob * ang * (uS / h) * exp(-uAbs * (rc + sc) - 1.8 * rc / uS) * uLed * (LED_SIGMA / (4.0 * PI));
}

#ifndef LOGO_SDF
// ----- Logo provisional dibujado a mano (respaldo si no se pudo leer el SVG de la cabecera) -----
float dSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
float enGota(vec2 q) {
  if (q.y >= 80.0) return step(length(q - vec2(50.0, 80.0)), 44.0);
  if (q.y < 3.0) return 0.0;
  return step(abs(q.x - 50.0), 44.0 * pow((q.y - 3.0) / 77.0, 0.68));
}
float trazosCasa(vec2 q) {
  float d = dSeg(q, vec2(27.0, 71.0), vec2(50.0, 51.0));
  d = min(d, dSeg(q, vec2(50.0, 51.0), vec2(73.0, 71.0)));
  d = min(d, dSeg(q, vec2(33.0, 66.0), vec2(33.0, 87.0)));
  d = min(d, dSeg(q, vec2(33.0, 87.0), vec2(67.0, 87.0)));
  d = min(d, dSeg(q, vec2(67.0, 87.0), vec2(67.0, 66.0)));
  d = min(d, dSeg(q, vec2(46.0, 87.0), vec2(46.0, 77.0)));
  d = min(d, dSeg(q, vec2(46.0, 77.0), vec2(54.0, 77.0)));
  return min(d, dSeg(q, vec2(54.0, 77.0), vec2(54.0, 87.0)));
}
float olaLogo(vec2 q, float y0) { return abs(q.y - (y0 - 4.5 * sin(3.14159 * (q.x + 4.0) / 25.0))); }
#endif

// ----- Gresite de vidrio (y el logo en mosaico) -----
// La entrada: cada tesela del logo aparece cuando el frente la pasa, con su propio retraso, y destella un
// momento (el vidriado nuevo coge la luz). c: tesela (en las teselas de esa zona), esc: teselas por normal.
float revelaTesela(vec2 c, float esc, float azar) {
  if (uIntro.w < 0.5) return 1.0;
  vec2 cw = (c + 0.5) / esc * uTesela - vec2(0.0, uScroll);
  return smoothstep(0.0, 34.0, uIntro.z - 30.0 - length(cw - uIntro.xy) - azar * 110.0);
}
// logo: cuánto es logo (con su contorno y un par de teselas alrededor: allí las cáusticas se suavizan);
// oscura: junta oscura (la de las líneas de corte de las piezas blancas del logo)
struct Gres { vec3 alb; vec2 incl; float rug; float junta; float logo; float oscura; };
// Cenefa de la línea de agua, filtrada con el tamaño del píxel (en escorzo, una fila mide menos de un píxel):
// cobertura de la banda oscura (x) y de la fila clara (y) en [dc - w/2, dc + w/2]
vec2 cenefaCob(float dc, float w) {
  float fin = uBorde + 0.075 * uS, ini = fin - uTesela;
  float h = max(w, 0.02) * 0.5;
  float a = clamp((ini - dc + h) / (2.0 * h), 0.0, 1.0);
  return vec2(a, clamp((fin - dc + h) / (2.0 * h), 0.0, 1.0) - a);
}
// Albedo lineal del gresite: cinco azules de piscina bien separados, como los de la foto de gresite de la
// página (tres de base, un 10 % de acentos hondos y un 4 % de teselas claras), y su media, para las teselas
// de menos de unos 4 px (en escorzo): así no salen estrías ni moiré
const vec3 GRES_0 = vec3(0.030, 0.250, 0.500), GRES_1 = vec3(0.055, 0.330, 0.600), GRES_2 = vec3(0.080, 0.420, 0.680);
const vec3 GRES_ACENTO = vec3(0.018, 0.180, 0.420), GRES_CLARA = vec3(0.150, 0.560, 0.720);
const vec3 GRES_MEDIO = (GRES_0 * 0.30 + GRES_1 * 0.32 + GRES_2 * 0.38) * 0.86 + GRES_ACENTO * 0.10 + GRES_CLARA * 0.04;
const vec3 CENEFA_OSC = vec3(0.010, 0.085, 0.220), CENEFA_CLARA = vec3(0.110, 0.520, 0.680);
// Contorno del logo: una fila de teselas claras (esmalte blanco algo azulado) entre el cuerpo hondo y el fondo
const vec3 LOGO_CONTORNO = vec3(0.50, 0.63, 0.66);
#ifdef LOGO_SDF
uniform vec4 uLogoEsc;       // teselas del logo por tesela normal (1 o 2, según su tamaño en píxeles), ancho del contorno (teselas), -, -
#endif
Gres gresite(vec2 q, vec2 fw, float pared, vec2 cenefa) {
  Gres r;
  r.logo = 0.0; r.oscura = 0.0;
  float esc = 1.0;           // teselas por tesela normal (dentro del logo, 2 si se ven grandes: más finas)
  float region = 0.0;        // 0 gresite; 1 forma del logo; 2-4 capas de detalle; 5 contorno
  float dCorte = 1e3;        // distancia (en teselas normales) a la línea de corte del logo más cercana
  vec2 dirCorte = vec2(0.0); // hacia esa línea (para el bisel de la pieza cortada)
  float corteCapa = 0.0;     // 1 si esa línea es la de una pieza de detalle (la casa, las olas)
  vec3 colLogo = vec3(0.0);
  float alfaLogo = 0.0;
#ifdef LOGO_SDF
  if (uLogo.w > 0.004 && pared < 0.5) {
    float pxu = uLogo.z / uLogoVB.w;                               // px de fondo por unidad del SVG
    vec2 ql = (q * uTesela - uLogo.xy) / pxu + uLogoVB.xy + 0.5 * uLogoVB.zw;
    vec2 uvl = (ql - uLogoCaja.xy) / uLogoCaja.zw;
    if (uvl.x > 0.002 && uvl.y > 0.002 && uvl.x < 0.998 && uvl.y < 0.998) {
      float k = pxu / uTesela;                                     // unidades del SVG → teselas normales
      vec2 du = vec2(0.5 / uLogoCaja.z, 0.0), dv = vec2(0.0, 0.5 / uLogoCaja.w);
      vec4 sd = textureLod(uLogoSdf, uvl, 0.0);
      vec4 gx = (textureLod(uLogoSdf, uvl + du, 0.0) - textureLod(uLogoSdf, uvl - du, 0.0));
      vec4 gy = (textureLod(uLogoSdf, uvl + dv, 0.0) - textureLod(uLogoSdf, uvl - dv, 0.0));
      float dForma = sd.r * k;
      float dentro = step(dForma, 0.0);
      float anchoC = uLogoEsc.y;
      float anillo = (1.0 - dentro) * step(dForma, anchoC);
      float gt = clamp((ql.y - uLogoArriba.w) / max(uLogoAbajo.w - uLogoArriba.w, 1e-3), 0.0, 1.0);
      colLogo = mix(uLogoArriba.rgb, uLogoAbajo.rgb, gt * gt * (3.0 - 2.0 * gt));
      // Las piezas se cortan por el contorno de la forma y por el borde de fuera de la fila clara
      dCorte = abs(dForma);
      dirCorte = -sign(dForma) * vec2(gx.r, gy.r);
      if (abs(dForma - anchoC) < dCorte) { dCorte = abs(dForma - anchoC); dirCorte = -sign(dForma - anchoC) * vec2(gx.r, gy.r); }
      // Capas de detalle en g, b y a (sin sd[i + 1]: los índices dinámicos sobre vectores dan el aviso X4000 en
      // ANGLE/D3D11)
      for (int i = 0; i < 3; i++) {
        if (i >= uLogoCapas) break;
        float di = (i == 0 ? sd.g : i == 1 ? sd.b : sd.a) * k;
        vec2 gi = i == 0 ? vec2(gx.g, gy.g) : i == 1 ? vec2(gx.b, gy.b) : vec2(gx.a, gy.a);
        if (dentro > 0.5) {
          if (di < 0.0) { colLogo = mix(colLogo, uLogoCapa[i].rgb, uLogoCapa[i].a); region = float(i + 2); }
          if (abs(di) < dCorte) { dCorte = abs(di); dirCorte = -sign(di) * gi; corteCapa = 1.0; }
        }
      }
      if (dentro > 0.5) { esc = uLogoEsc.x; region = max(region, 1.0); alfaLogo = uLogo.w; }
      else if (anillo > 0.5) { esc = uLogoEsc.x; region = 5.0; colLogo = LOGO_CONTORNO; alfaLogo = uLogo.w; }
      r.logo = uLogo.w * (1.0 - smoothstep(anchoC, anchoC + 2.0, dForma));
      dirCorte /= max(length(dirCorte), 1e-5);
    }
  }
#endif
  vec2 qq = q * esc;
  vec2 c = floor(qq), f = qq - c;
  uint h = aqfHash(uvec3(uvec2(ivec2(c)), uint(pared) + 4u * uint(region) + (esc > 1.5 ? 32u : 0u)));
  uint h2 = aqfHash(h), h3 = aqfHash(h2), h4 = aqfHash(h3);
  float a1 = aqfU01(h), a2 = aqfU01(h2), a3 = aqfU01(h3), a4 = aqfU01(h4);
  vec3 alb = a1 < 0.30 ? GRES_0 : a1 < 0.62 ? GRES_1 : GRES_2;
  alb = a2 > 0.90 ? GRES_ACENTO : a2 < 0.04 ? GRES_CLARA : alb;   // un 10 % de acentos hondos y un 4 % de claras
  // ±13 % de brillo por pieza, y el vidrio algo translúcido: el centro más vivo y el borde más oscuro
  vec2 fc = abs(f - 0.5);
  float varia = (0.87 + 0.26 * a3) * (1.0 + 0.10 * (1.0 - smoothstep(0.0, 0.5, length(f - 0.5))))
              * (1.0 - 0.10 * smoothstep(0.32, 0.5, max(fc.x, fc.y)));
  // Filtrado por eje: en una pared en escorzo las filas se funden (y), pero las columnas no (x): quedan las
  // juntas verticales y la variación por columna (con el filtrado isótropo era una lámina lisa)
  vec2 lj = smoothstep(vec2(0.10), vec2(0.32), fw * esc);
  float lejos = max(lj.x, lj.y);
  uint hcol = aqfHash(uvec3(uint(int(c.x) + 65536), uint(pared) + 7u, 101u));
  vec3 albCol = GRES_MEDIO * (0.88 + 0.24 * aqfU01(hcol));        // una columna vista de canto: su media
  alb = mix(alb * varia, albCol, lj.y);
  alb = mix(alb, GRES_MEDIO * 1.02, lj.x);
  // Cenefa de la línea de agua: teselas oscuras y, al final, una fila clara
  alb = mix(alb, CENEFA_OSC * mix(0.8 + 0.4 * a1, 1.0, lejos), cenefa.x);
  alb = mix(alb, CENEFA_CLARA * mix(0.9 + 0.2 * a1, 1.0, lejos), cenefa.y);

#ifdef LOGO_SDF
  // Logo: cada pieza del mosaico (cortada por el contorno) con su esmalte; la variación, por pieza
  float rev = alfaLogo > 0.0 ? revelaTesela(c, esc, a2) : 1.0;
  alb = mix(alb, colLogo * (0.90 + 0.18 * a3) * (1.0 + 2.2 * rev * (1.0 - rev)), alfaLogo * rev);
#else
  if (uLogo.w > 0.0 && pared < 0.5) {
    float escL = uLogo.z / 126.0;
    vec2 ql = ((c + 0.5) * uTesela - uLogo.xy) / escL + vec2(50.0, 63.0);
    if (ql.x > -8.0 && ql.x < 108.0 && ql.y > -8.0 && ql.y < 134.0 && enGota(ql) > 0.5) {
      float paso = uTesela / escL;
      vec3 cG = mix(vec3(0.090, 0.790, 0.890), vec3(0.007, 0.214, 0.448), clamp((ql.y - 3.0) / 121.0, 0.0, 1.0));
      float umbral = max(3.0, paso * 0.74);
      vec3 cT = vec3(0.85, 0.96, 0.97), cL = cG;
      if (olaLogo(ql, 111.0) < umbral) cL = mix(cG, cT, 0.6);
      if (trazosCasa(ql) < umbral || olaLogo(ql, 99.0) < umbral) cL = cT;
      float rev = revelaTesela(c, esc, a2);
      alb = mix(alb, cL * (0.93 + 0.12 * a1) * (1.0 + 2.2 * rev * (1.0 - rev)), uLogo.w * rev);
    }
  }
#endif
  r.alb = alb;

  // Junta hundida (antialias con el tamaño del píxel) y bisel redondeado del vidrio. Todo en teselas
  // normales: la junta mide lo mismo (2,2 mm) en las teselas finas del logo y en las líneas de corte.
  float gw = 0.5 * uJunta / uTesela * (esc > 1.5 ? 0.7 : 1.0);   // las teselas finas del logo, con junta más fina
  float bw = esc > 1.5 ? 0.06 : 0.09;                             // y bisel más estrecho
  vec2 e = min(f, 1.0 - f) / esc;
  vec2 aa = max(fw * 0.7, vec2(1e-4));
  float aam = max(aa.x, aa.y);
  vec2 jm = 1.0 - smoothstep(vec2(gw) - aa, vec2(gw) + aa, e);
  float jc = 1.0 - smoothstep(gw - aam, gw + aam, dCorte);
  // por eje: la junta que ya no se resuelve en un eje es su media (2·gw de cada tesela)
  vec2 jx = mix(jm, vec2(min(1.0, 2.0 * gw * esc)), lj);
  r.junta = mix(1.0 - (1.0 - jx.x) * (1.0 - jx.y), min(1.0, 4.0 * gw * esc), lj.x * lj.y);
  r.junta = max(r.junta, jc * (1.0 - lejos));
  r.oscura = corteCapa * jc * (1.0 - lejos);
  vec2 bisel = (1.0 - smoothstep(vec2(gw), vec2(gw + bw), e)) * sign(f - 0.5);
  float bc = 1.0 - smoothstep(gw, gw + bw, dCorte);
  if (bc > max(abs(bisel.x), abs(bisel.y))) bisel = bc * dirCorte;
  r.incl = (bisel * 0.38 + (vec2(a3, a4) - 0.5) * 0.06) * (1.0 - lejos);
  r.rug = 0.14 + 0.16 * a4;
  return r;
}

// ----- Lo propio de cada vaso (que no empiecen todos igual): elementos de una piscina de verdad -----
// Método (vaso 2): una línea de calle de gresite oscuro de 20 cm, con su T de 1 m a 50 cm de cada pared; Zonas
// (vaso 3): una rosa de los vientos en mosaico, con las teselas cortadas por el dibujo;
// Preguntas (vaso 4): el sumidero de fondo, una rejilla blanca de 25 cm con su marco, en lo hondo (a 30 cm de la pared
// del fondo; en el escritorio, en la columna del titular, que abajo queda libre); en las paredes, boquillas de
// impulsión cada 2,4 m a 40 cm de la coronación (con un desfase por vaso y por pared: cada vaso las tiene en
// otro sitio) y, en la pared de arriba de Piscinas (vaso 1), la boca del skimmer. En px de página (el fondo)
// o a lo largo de la pared y hacia abajo desde la coronación (las paredes), con los bordes de la línea en las
// juntas y todo filtrado con el tamaño del píxel. Propio.
float caja(vec2 p, vec2 b, vec2 fw) {   // cobertura de un rectángulo centrado de semilados b
  vec2 c = clamp((b - abs(p)) / max(fw, vec2(1e-3)) + 0.5, 0.0, 1.0);
  return c.x * c.y;
}
void pieza(inout Gres gr, vec3 col, float cob, float rug) {   // una pieza lisa encima del gresite (sin juntas)
  gr.alb = mix(gr.alb, col, cob);
  gr.junta *= 1.0 - cob;
  gr.incl *= 1.0 - cob;
  gr.rug = mix(gr.rug, rug, cob);
}
// Lo que está a d px de hondo se ve más cerca del centro de la ventana (el ojo): x en la ventana = ojo + (x - ojo)·k.
// Para poner cada cosa en un hueco libre de la maqueta, se elige su sitio en la ventana y se lleva al fondo con 1/k
float kHondo(float d) { return uOjo.z / (uOjo.z + uBorde + d / N_AGUA); }
void elementos(inout Gres gr, vec2 pp, float pared, float lado, float id, vec4 trv, vec2 fwp) {
  float te = uTesela, ancho = uOjo.x > 500.0 ? 1.0 : 0.0;
  if (pared < 0.5) {
    if (abs(id - 2.0) < 0.5) {
      // (en el escritorio, en el hueco entre los pasos y «Plazos reales», al 56 % del ancho)
      float xc = floor((uOjo.x + ancho * 0.125 * uOjo.x / kHondo(0.5 * (trv.z + trv.w))) / te + 0.5) * te;
      float y0 = floor((trv.x + uScroll + 0.5 * uS) / te + 0.5) * te, y1 = floor((trv.y + uScroll - 0.5 * uS) / te + 0.5) * te;
      float hw = 4.0 * te, tw = 20.0 * te, larga = step(y0 + 4.0 * hw, y1);
      float cob = larga * caja(vec2(pp.x - xc, pp.y - 0.5 * (y0 + y1)), vec2(hw, 0.5 * (y1 - y0)), fwp);
      cob = max(cob, larga * caja(vec2(pp.x - xc, pp.y - y0 - hw), vec2(tw, hw), fwp));
      cob = max(cob, larga * caja(vec2(pp.x - xc, pp.y - y1 + hw), vec2(tw, hw), fwp));
      // (cada tesela conserva su variación: el azul marino, escalado con el brillo de la pieza)
      float k = clamp(dot(gr.alb, vec3(0.3, 0.4, 0.3)) / dot(GRES_MEDIO, vec3(0.3, 0.4, 0.3)), 0.7, 1.3);
      gr.alb = mix(gr.alb, vec3(0.014, 0.045, 0.15) * k, cob);
    }
    if (abs(id - 3.0) < 0.5) {
      // Zonas (vaso 3): una rosa de los vientos en mosaico, como las de las piscinas mediterráneas, de 48 cm (36 en
      // el móvil): cuatro puntas largas delante, cuatro cortas detrás y un aro, cada punta mitad crema y mitad azul
      // marino (la mitad clara, la de la derecha mirando hacia la punta: gira como un molinillo). Como en el logo,
      // las teselas se cortan por las líneas del dibujo: el color va por píxel y la junta sigue el corte (con
      // teselas enteras, de 2,5 cm, la rosa era una mancha de cuadros que no se leía). En la ventana, a la derecha
      // del texto (al 77 % del ancho; en el móvil, al 75 %), a 50 cm de la pared de arriba: casi entera fuera de la
      // franja de sombra de la coronación
      float R = mix(0.18, 0.24, ancho) * uS, y = 0.5 * uS;
      float k = kHondo(trv.z + (trv.w - trv.z) * y / max(trv.y - trv.x, 1.0));
      vec2 c = vec2(uOjo.x + mix(0.5, 0.54, ancho) * uOjo.x / k, trv.x + uScroll + y);
      vec2 l = pp - c;
      float r = length(l);
      if (r < 1.06 * R) {
        float aa = max(max(fwp.x, fwp.y), 1e-3);
        // Distancia con signo (px) al borde de un rombo de semidiagonales a (a lo largo) y b (a lo ancho):
        // |u|/a + |v|/b = 1 → (|u|·b + |v|·a − a·b)/√(a² + b²)
        vec2 al = abs(l), ld = vec2(l.x + l.y, l.y - l.x) * 0.70710678, ad = abs(ld);
        float aL = R, bL = 0.19 * R, aC = 0.66 * R, bC = 0.15 * R;
        float iL = inversesqrt(aL * aL + bL * bL), iC = inversesqrt(aC * aC + bC * bC);
        float dNS = (al.y * bL + al.x * aL - aL * bL) * iL, dEO = (al.x * bL + al.y * aL - aL * bL) * iL;
        float dD1 = (ad.x * bC + ad.y * aC - aC * bC) * iC, dD2 = (ad.y * bC + ad.x * aC - aC * bC) * iC;
        float dL = min(dNS, dEO), dC = min(dD1, dD2);
        float rA = 0.70 * R, wA = 0.045 * R;
        float dA = abs(r - rA) - wA;
        // Qué mitad es la clara, con su distancia al eje de la punta (positiva en la clara)
        bool ns = al.y > al.x, d1 = ad.x > ad.y;
        float ladoL = ns ? -l.x * sign(l.y) : l.y * sign(l.x);
        float ladoC = d1 ? ld.y * sign(ld.x) : -ld.x * sign(ld.y);
        float cL = 1.0 - smoothstep(-aa, aa, dL);
        float cC = (1.0 - smoothstep(-aa, aa, dC)) * (1.0 - cL);
        float cA = (1.0 - smoothstep(-aa, aa, dA)) * (1.0 - cL) * (1.0 - cC);
        float claro = cL * smoothstep(-aa, aa, ladoL) + cC * smoothstep(-aa, aa, ladoC);
        float cob = cL + cC + cA;
        // Líneas de corte: el contorno de las puntas largas, el de las cortas por fuera de ellas, los ejes, las
        // diagonales donde se cruzan las largas y los dos bordes del aro
        float dj = abs(dL);
        if (dL > 0.0) dj = min(dj, abs(dC));
        if (dL < 0.0) dj = min(dj, min(abs(ladoL), max(dNS, dEO) < 0.0 ? abs(al.x - al.y) * 0.70710678 : 1e3));
        else if (dC < 0.0) dj = min(dj, abs(ladoC));
        else if (dC > 0.0) dj = min(dj, abs(dA));
        float kb = clamp(dot(gr.alb, vec3(0.3, 0.4, 0.3)) / dot(GRES_MEDIO, vec3(0.3, 0.4, 0.3)), 0.8, 1.2);
        gr.alb = mix(gr.alb, mix(vec3(0.012, 0.035, 0.12), vec3(0.64, 0.66, 0.62), claro) * kb, cob);
        float gw = 0.5 * uJunta;
        gr.junta = max(gr.junta, 1.0 - smoothstep(gw - aa, gw + aa, dj));
      }
    }
    if (abs(id - 4.0) < 0.5) {
      vec2 c = vec2(floor((uOjo.x - ancho * 0.56 * uOjo.x / kHondo(trv.w)) / te + 0.5), floor((trv.y + uScroll - 0.3 * uS) / te + 0.5)) * te, l = pp - c;
      float hb = 5.0 * te;
      float marco = caja(l, vec2(hb), fwp);
      if (marco > 0.0) {
        float dentro = caja(l, vec2(hb - te), fwp);                 // marco de 2,5 cm
        float per = 0.8 * te, aa = 0.5 * fwp.y / per;
        float ranura = 1.0 - smoothstep(0.11 - aa, 0.11 + aa, abs(fract(l.y / per) - 0.5));   // ranuras del 22 %
        ranura = mix(ranura, 0.22, smoothstep(0.15, 0.35, aa));      // de lejos, la media
        vec3 blanco = vec3(0.76, 0.78, 0.78);
        pieza(gr, mix(blanco * 0.62, mix(blanco, vec3(0.006, 0.012, 0.02), ranura), dentro), marco, 0.35);   // marco gris
      }
    }
  } else {
    float aa = max(max(fwp.x, fwp.y), 1e-3);
    // Boquillas: un cuerpo blanco de 9 cm con la boca gris oscura de 3,6 cm. Muy de canto se funden con la pared
    // (en el pie de la portada, aplastadas y movidas por las olas, eran una mancha con un ojo negro)
    float sp = 2.4 * uS, off = fract(0.37 * id + 0.23 * lado + 0.1);
    float u = pp.x / sp + off;
    vec2 l = vec2(pp.x - (floor(u) + 0.5 - off) * sp, pp.y - (uBorde + 0.25 * uS));
    float r = length(l), rb = 0.045 * uS;
    float vis = 1.0 - smoothstep(0.1, 0.22, aa / rb);
    float cuerpo = (1.0 - smoothstep(rb - aa, rb + aa, r)) * vis;
    float boca = 1.0 - smoothstep(0.4 * rb - aa, 0.4 * rb + aa, r);
    if (cuerpo > 0.0) pieza(gr, mix(vec3(0.62, 0.64, 0.64), vec3(0.05, 0.07, 0.08), boca), cuerpo, 0.3);
    if (abs(id - 1.0) < 0.5 && lado < 0.0) {
      vec2 ls = vec2(pp.x - uOjo.x * 0.56, pp.y - (uBorde + 0.075 * uS));
      float marco = caja(ls, vec2(0.11, 0.065) * uS, fwp) * vis;
      if (marco > 0.0) pieza(gr, mix(vec3(0.68, 0.70, 0.70), vec3(0.012, 0.02, 0.028), caja(ls, vec2(0.092, 0.047) * uS, fwp)), marco, 0.3);
    }
  }
}

// ----- Ruido para la espuma: dos octavas escritas a mano del ruido de valor del núcleo (0..1), que se
// deforman con el tiempo. Antes, fbm 3D: su bucle de 12 octavas costaba ~0,45 s de compilación con D3D11
// (Chrome en Windows) y el 3D llegaba tarde a la entrada -----
float ruido2(vec2 p, float t) {
  return 0.64 * ruidoValor(p + vec2(0.31 * t, -0.17 * t)) + 0.36 * ruidoValor(2.13 * p + vec2(-0.43 * t, 0.29 * t) + 17.0);
}
// Burbujas de espuma (celdas de Worley de 9 px, de 6 a 12 px, y otras de 4 px entre ellas): una masa
// blanca translúcida con grano, no una red. La película entre dos burbujas, más clara (refleja el cielo),
// de ~2 px y ya suavizada (F2 - F1 crece ~0,2 por px); un brillo pequeño junto al punto de cada celda.
// Sin derivadas (fwidth dentro de un if da problemas con D3D11). Devuelve la opacidad (0,4 a 1).
float burbujas(vec2 p) {
  vec3 c = celular(p / 9.0);
  float pelicula = 1.0 - smoothstep(0.02, 0.45, c.y - c.x);
  float brillo = 1.0 - smoothstep(0.06, 0.2, c.x / (0.75 + 0.5 * c.z));   // cada burbuja, de su tamaño
  vec3 c2 = celular(p / 4.0 + 17.0);
  float peq = 1.0 - smoothstep(0.02, 0.35, c2.y - c2.x);
  return min(1.0, 0.4 + 0.42 * pelicula + 0.18 * peq + 0.3 * brillo);
}

// ----- Espuma junto a una pared (en la superficie). Solo con el agua movida (oleaje del scroll, chapoteo):
// manchas irregulares pegadas a la pared que se deshacen al alejarse de ella (borde suave), hechas de
// burbujas, y que se mueven con las ondas (el gradiente de la superficie las empuja) además de derivar.
// dist: px de agua desde la pared; cantidad: 0 (calma: nada) a 1; g: pendiente de la superficie.
// Devuelve cuánto cubre (como mucho 0,6) y en q, dónde mirar las burbujas (main() llama a burbujas() una
// sola vez para esta espuma y la del anillo de la entrada: su ruido celular es lo más caro de compilar).
float espuma(vec2 p, float dist, float cantidad, vec2 g, out vec2 q) {
  q = p + vec2(uT * uEspuma.y, 0.0) - 60.0 * g;
  if (cantidad < 0.04 || dist > 26.0) return 0.0;
  // Una cinta pegada a la pared, de 2 a 10 px según la cantidad, que se rompe a tramos y engorda donde la
  // empuja la ola (antes, manchas sueltas de 20-60 px a 30-80 px de la pared: palomitas)
  float f = ruido2(q / vec2(38.0, 7.0), uT * 0.6);
  float ancho = mix(2.0, 10.0, cantidad) * (0.35 + 1.3 * f);
  float cinta = 1.0 - smoothstep(0.45 * ancho, ancho + 1.5, max(dist, 0.0));
  return 0.62 * cinta * smoothstep(0.28, 0.5, f + 0.2 * cantidad) * smoothstep(0.04, 0.3, cantidad);
}

void main() {
  vec2 res = uRes / uPx;
  vec2 pv = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;   // px CSS de la ventana, origen arriba a la izquierda
#if defined(VER_CAUS) && defined(CAUS_RT)
  gl_FragColor = vec4(0.35 * textureLod(uCausTex, (pv - uCausDom.xy) * uCausDom.zw, 0.0).rgb, 1.0);   // prueba: la textura tal cual
  return;
#endif

  // 1. Vaso bajo este píxel: entre las dos líneas del DOM en esta x (fuera, lo tapa la coronación)
  vec4 tr = vec4(pv.y - 2000.0, pv.y + 2000.0, 1000.0, 1000.0);
  vec4 pa = vec4(-1.0, -1.0, 0.0, 0.0);
  float ojoY = uOjo.y, ojoZ = uOjo.z, dentro = 0.0, vasoId = -1.0;
  for (int i = 0; i < 4; i++) {
    if (i >= uNumTramos) break;
    vec4 q = uTramos[i], w4 = uParedes[i];
    if (pv.y >= lineaPared(pv.x, q.x, w4.x) && pv.y < lineaPared(pv.x, q.y, w4.y)) { tr = q; pa = w4; ojoY = uOjosY[i]; ojoZ = uOjosZ[i]; dentro = 1.0; vasoId = uTramoId[i]; }
  }
  // El vaso del final (Contacto) se queda de noche al acabar la página (uNoche: el de la pared del pie)
  float noche = dentro > 0.5 && abs(tr.y - uNoche.y) < 1.0 ? uNoche.x : 0.0;
  // Fuera de los vasos (lo tapa el DOM): el vaso más cercano, alargado 600 px por ese lado. El lienzo es fijo y
  // el DOM se mueve en el compositor: si con el scroll rápido llega tarde un fotograma, la franja que queda al
  // descubierto enseña agua y gresite (antes, una banda azul marino plana que parecía un fallo)
  float fuera = 1.0 - dentro, sombraFuera = 1.0;
  if (dentro < 0.5 && uNumTramos > 0) {
    float mejor = 1e9, arriba = 1.0;
    for (int i = 0; i < 4; i++) {
      if (i >= uNumTramos) break;
      vec4 q = uTramos[i], w4 = uParedes[i];
      float dT = lineaPared(pv.x, q.x, w4.x) - pv.y, dB = pv.y - lineaPared(pv.x, q.y, w4.y);
      if (max(dT, dB) < mejor) { mejor = max(dT, dB); arriba = step(dB, dT); tr = q; pa = w4; ojoY = uOjosY[i]; ojoZ = uOjosZ[i]; }
    }
    float pend0 = (tr.w - tr.z) / max(tr.y - tr.x, 1.0);
    // (por encima de la pared de arriba, a la sombra de la coronación, como el agua que hay junto a esa pared:
    // el texto blanco del principio de la sección no queda sobre agua al sol en ese fotograma)
    if (arriba > 0.5) { tr.x -= 600.0; tr.z = max(tr.z - 600.0 * pend0, 0.3 * uS); sombraFuera = 0.0; }
    else { tr.y += 600.0; tr.w = max(tr.w + 600.0 * pend0, 0.3 * uS); }
    pa.xy = vec2(-1.0);
    dentro = 1.0;
  }
  // La página (y la coronación, el DOM) está en z = uBorde; el agua, en z = 0; el ojo, ojoZ sobre la página
  vec2 E = vec2(uOjo.x, ojoY);
  float Hef = ojoZ, Hw = Hef + uBorde;
  vec2 pw = E + (pv - E) * (Hw / Hef);           // donde el rayo de este píxel llega al agua

  // 2. Pared seca: entre la coronación y el agua, el rayo puede chocar antes con la pared que tiene
  // enfrente (la de abajo si el ojo está más arriba; la de arriba si está más abajo)
  float seco = 0.0, ladoS = 1.0, wlPant = -1e5;
  vec3 PS = vec3(pv, uBorde);                   // punto de la pared seca (x, y, altura sobre el agua)
  if (dentro > 0.5) {
    float dy = pv.y - E.y;
    ladoS = dy >= 0.0 ? 1.0 : -1.0;
    float yP0 = ladoS > 0.0 ? tr.y : tr.x, sem = ladoS > 0.0 ? pa.y : pa.x, nivel = ladoS > 0.0 ? pa.w : pa.z;
    float ady = max(abs(dy), 0.5) * ladoS;
    // La pared, en la x donde choca el rayo: punto fijo s = (yP(x + s·dx) − y) / dy. Con dos pasos (antes) no
    // convergía donde la orilla se ondula y la línea de agua salía en escalones; cinco bastan (la pendiente
    // de la ola por dx/dy es pequeña: cada paso divide el error por 5 o más)
    float yP = lineaPared(pv.x, yP0, sem), s = 0.0;
    for (int k = 0; k < 5; k++) {
      s = max((yP - pv.y) / ady, 0.0);
      yP = lineaPared(pv.x + s * (pv.x - E.x), yP0, sem);
    }
    s = max((yP - pv.y) / ady, 0.0);
    float z = uBorde - s * Hef;                                    // altura del choque sobre el agua
    float yWL = E.y + (yP - E.y) * Hef / (Hw - nivel);             // la línea de agua de esa pared, en la ventana
    wlPant = (pv.y - yWL) * ladoS;                                 // > 0: en la franja seca
    if (z > nivel) { seco = 1.0; PS = vec3(pv.x + s * (pv.x - E.x), yP, z); }
  }

  // 3. Superficie en pw: oleaje y ondas finas (atenuadas en la vista: con todas, el fondo se desordena
  // más de lo que se ve en una piscina tranquila) y la simulación (o las gotas analíticas)
  vec2 g = gradOlas(pw) + uVistaFinas * gradFinas(pw) + gradFrente(pw);
#ifdef SIM
  g += uSimPeso * gradSim(pw);
#else
  vec3 hD;
  g += gotas(pw, hD);
#endif
  vec3 N = normalize(vec3(-g, 1.0));
  vec3 W = vec3(pw, 0.0);
  vec3 v = normalize(vec3(pw - E, -Hw));
  float F = fresnelSchlick(max(-dot(v, N), 1e-3), 0.02);
  vec3 R = reflect(v, N);
  R = normalize(vec3(R.xy, max(R.z, 0.03)));
  vec3 T = refract(v, N, 1.0 / N_AGUA);

  // 4. Trazado bajo el agua: fondo inclinado del vaso, D(y) = a0 + pend·y, y las paredes, pegadas a las
  // líneas del DOM
  float yTw = lineaPared(pw.x, tr.x, pa.x), yBw = lineaPared(pw.x, tr.y, pa.y);
  float pend = (tr.w - tr.z) / max(tr.y - tr.x, 1.0);
  float a0 = tr.z - pend * tr.x;
  float tS = (a0 + pend * W.y) / max(-(T.z + pend * T.y), 1e-4);
  float tP = 1e9, lado = 0.0;
  if (T.y < -1e-6) { tP = (yTw - W.y) / T.y; lado = -1.0; }
  else if (T.y > 1e-6) { tP = (yBw - W.y) / T.y; lado = 1.0; }
  float pared = step(tP, tS);
  float tH = max(min(tS, tP), 0.0);
  vec3 P = W + tH * T;
  float d = max(-P.z, 0.0);
  float dFondo = a0 + pend * P.y;                    // profundidad del fondo bajo P

  // 5. Gresite: el fondo en px de página; las paredes, a lo largo y hacia abajo desde la coronación. La
  // pared seca usa la misma rejilla y no pasa por el agua: el quiebro de la refracción sale solo
  float dc = d + uBorde;
  vec2 q = mix(vec2(P.x, P.y + uScroll), vec2(P.x, dc), pared) / uTesela;
  vec2 qq = mix(q, vec2(PS.x, uBorde - PS.z) / uTesela, seco);
  vec2 fw = fwidth(qq);
  vec2 cen = seco > 0.5 ? cenefaCob(uBorde - PS.z, fw.y * uTesela) : pared * cenefaCob(dc, fw.y * uTesela);
  Gres gr = gresite(qq, fw, max(pared, seco), cen);
  if (seco < 0.5 && fuera < 0.5 && vasoId >= 0.0) elementos(gr, mix(vec2(P.x, P.y + uScroll), vec2(P.x, dc), pared), pared, lado, vasoId, tr, fw * uTesela);

  // Detrás de los textos (tipo 2 de main.js): el agua se oscurece algo (legible, al final), las cáusticas
  // pierden contraste (la misma luz media, sin los filamentos más vivos: el texto blanco se lee sin tapar el
  // agua) y no hay rayos (texto), sin bordes
  float legible = 0.0, texto = 0.0;
  if (uMascaraDom.w > 0.5) {
    // Por renglón: el agua solo se oscurece pegada a la letra (como una sombra suave) y el resto del vaso
    // conserva su luz
    vec2 mk = textureLod(uMascara, vec2(pv.x, pv.y + uScroll) * uMascaraDom.xy, 0.0).rg;
    legible = mk.r; texto = mk.g;
    if (uMascaraDom.z > 0.5) { gl_FragColor = vec4(mk, 0.0, 1.0); return; }   // ?vermascara (pruebas)
  } else for (int i = 0; i < 16; i++) {
    if (i >= uNumSombras) break;
    vec4 r = uSombras[i], f = uSombrasF[i];
    if (f.z < 1.5) continue;
    // Una mancha, no una caja: esquinas muy redondeadas (como mucho la mitad del lado corto, hasta 140 px) y
    // una caída larga (de 40 px dentro a 190 px fuera). El agua no da sombras rectangulares: con el borde de
    // 88 px y el 70 % de oscurecido se veían cajas oscuras de esquinas rectas
    float rad = min(min(r.z, r.w), 140.0);
    vec2 qm = abs(pv - r.xy) - r.zw + rad;
    float m = 1.0 - smoothstep(-40.0, 190.0, length(max(qm, 0.0)) + min(max(qm.x, qm.y), 0.0) - rad);
    legible = max(legible, f.y * m);
    texto = max(texto, m);
  }
  legible *= 1.0 - noche;   // de noche el agua ya es oscura: sin máscara
  // Bajo la letra el mosaico también se desenfoca, como fuera de foco (y las cáusticas, abajo): sin juntas
  // claras ni teselas muy distintas, el fondo de cada renglón queda cerca de su media y el texto pequeño
  // cumple el contraste también en sus zonas más claras (el p90). El logo no
  float desenfoque = 0.7 * texto * (1.0 - gr.logo);
  gr.alb = mix(gr.alb, GRES_MEDIO * 0.97, desenfoque);
  gr.junta *= 1.0 - desenfoque;
  gr.incl *= 1.0 - desenfoque;

  // 6. Luz en P: sol (con cáusticas y la sombra de los bordes) y cielo
  vec3 nGeo = pared > 0.5 ? vec3(0.0, -lado, 0.0) : normalize(vec3(0.0, pend, 1.0));
  vec3 tY = pared > 0.5 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);
  vec3 n = normalize(nGeo + gr.incl.x * vec3(1.0, 0.0, 0.0) + gr.incl.y * tY);
  vec3 Ls = -uSolAgua;
  vec2 x0 = P.xy - d * uSolDesv;                      // por dónde entra la luz que llega a P (agua quieta)
  float pen = 3.0 + 0.014 * d;
  vec2 xc0 = x0 + uSolHz * uBorde;                    // y por dónde cruzó el plano de la coronación
  float yT0 = lineaPared(xc0.x, tr.x, pa.x), yB0 = lineaPared(xc0.x, tr.y, pa.y);
  float sombraP = smoothstep(yT0 - pen, yT0 + pen, xc0.y) * (1.0 - smoothstep(yB0 - pen, yB0 + pen, xc0.y));
  float flot = uNumSombras > 0 && sombraP > 0.0 ? luzFlotantes(xc0, pen) : 1.0;   // lo que flota
  sombraP *= flot * sombraFuera;
#ifdef CAUS_RT
  // (en el logo y su contorno, la mitad de contraste y algo más desenfocadas: la red no borra el mosaico)
  vec3 caus = mix(vec3(sombraP), causticaRT(x0, d, sombraP, uCausK.y * texto + gr.logo),
                  uContraste * (1.0 - uLuzK.w * texto) * (1.0 - 0.5 * gr.logo));
  float alSol = smoothstep(0.0, 0.08, dot(nGeo, Ls));
#else
  float sombra;
  vec3 caus = mix(vec3(1.0), causticaSol(P.xy, d, tr, sombra), uContraste * (1.0 - uLuzK.w * texto) * (1.0 - 0.5 * gr.logo));
  float alSol = smoothstep(0.0, 0.08, dot(nGeo, Ls)) * sombra * flot * sombraFuera;
#endif
  // En la entrada, el sol sale tras el frente (con las cáusticas de la malla, la luz ya viene recortada)
  float luzSol = uLuz;
  if (uIntro.w > 0.5) {
    // La cresta del frente enfoca la luz en un anillo (la malla ya lo hace; aquí se refuerza un poco)
    float xF = (length(P.xy - uIntro.xy) - uIntro.z - 22.0) / 20.0;
    luzSol = max(uLuz, trasFrente(P.xy)) * (1.0 + 1.3 * exp(-xF * xF) * step(1.0, uIntroOla.x));
  }
  vec3 Esol = uSolRad * uSolT * exp(-uAbs * d / max(Ls.z, 0.2)) * caus * alSol * luzSol * uGrado;
  vec3 Ecielo = PI * cielo(vec3(0.0, 0.0, 1.0), 1.0) * uLuzK.x * exp(-uAbs * d * 1.15) * mix(0.32, 1.0, uLuz) * uGrado;
  float r0 = 0.07 * uS;                               // oclusión en las esquinas (7 cm)
  float ao = pared > 0.5
    ? 1.0 - 0.55 * exp(-max(dFondo - d, 0.0) / r0)
    : (1.0 - 0.5 * exp(-max(P.y - tr.x, 0.0) / r0)) * (1.0 - 0.5 * exp(-max(tr.y - P.y, 0.0) / r0));
  Ecielo *= mix(1.0, 0.55, pared) * ao;
  Ecielo += pared * 0.10 * uSolRad * exp(-uAbs * dFondo * 1.1) * uLuz;   // rebote del fondo en las paredes
  // De noche se va el sol (queda algo del cielo del anochecer) y alumbran los focos de la pared del fondo
  vec3 Eled = vec3(0.0);
  // El foco visto en su pared: distancia al centro de la lente, en radios
  float rLed = length(vec2(P.x - uNoche.z, P.z + LED_Z * uS)) / (LED_R * uS);
  float aaLed = fwidth(rLed) + 1e-4;
  if (noche > 0.0) {
    Esol *= 1.0 - noche;
    Ecielo *= mix(1.0, 0.16, noche);
    Eled = noche * luzLed(P, n, uNoche.y) * mix(1.0, ao, 0.6);
  }
  vec3 V = -T;
  vec3 colT = gr.alb / PI * (Esol * max(dot(n, Ls), 0.0) + Ecielo + Eled) + especularGGX(n, V, Ls, gr.rug, vec3(0.016)) * Esol;
  // Junta: pastina gris clara (albedo 0,66), hundida entre los biseles: le llega algo menos de luz
  // (alrededor de las piezas blancas del logo, oscura: la casa y las olas se recortan nítidas)
  vec3 colJ = mix(vec3(0.64, 0.66, 0.66), vec3(0.035, 0.07, 0.10), gr.oscura) / PI * (Esol * max(dot(nGeo, Ls), 0.0) * 0.8 + (Ecielo + Eled) * 0.8);
  vec3 colP = mix(colT, colJ, gr.junta);
  if (noche > 0.0 && pared > 0.5 && lado > 0.5) {
    // El foco: una lente con anillos de Fresnel y el LED detrás (el centro, muy vivo: florece con el bloom), una
    // junta oscura y un aro de acero pulido que refleja la lente en su borde de dentro; alrededor, el gresite
    // coge la luz que se escapa por el canto (sin un radio de corte: con él, el borde del círculo salía como una
    // elipse de trazos blancos). Muy de canto (el ojo casi encima de la pared), las ondas lo rompen en esquirlas:
    // se apaga; y donde el punto de la pared salta de un píxel al de al lado, sin aro, junta ni anillos
    vec3 cLed = uLed / max(uLed.b, 1e-3);
    float nit = 1.0 - smoothstep(0.15, 0.45, aaLed);
    float lente = 1.0 - smoothstep(1.0 - aaLed, 1.0 + aaLed, rLed);
    float aro = nit * smoothstep(1.06 - aaLed, 1.06 + aaLed, rLed) * (1.0 - smoothstep(1.3 - aaLed, 1.3 + aaLed, rLed));
    float junta = nit * (1.0 - lente) * (1.0 - smoothstep(1.06 - aaLed, 1.06 + aaLed, rLed));
    float vis = noche * smoothstep(0.03, 0.08, T.y);
    float r2 = rLed * rLed;
    float anillos = mix(1.0, 0.84 + 0.16 * cos(rLed * 40.0), (1.0 - smoothstep(0.04, 0.12, aaLed)) * smoothstep(0.2, 0.5, rLed));
    vec3 cLente = cLed * (0.5 + 1.4 * max(1.0 - r2, 0.0) + 7.0 * exp(-9.0 * r2)) * anillos;
    float tA = clamp((rLed - 1.06) / 0.24, 0.0, 1.0);
    vec3 cAro = vec3(0.09, 0.10, 0.11) + cLed * (1.1 * exp(-6.0 * tA) + 0.25 * exp(-30.0 * (tA - 0.55) * (tA - 0.55)));
    colP += cLed * 0.22 * exp(-2.6 * max(rLed - 1.3, 0.0)) * max(1.0 - lente - aro - junta, 0.0) * vis;
    colP = mix(colP, vec3(0.012), junta * vis);
    colP = mix(colP, cAro, aro * vis);
    colP = mix(colP, cLente, lente * vis);
  }

  // 7. Camino de vuelta por el agua: absorción por canal y luz dispersada
  vec3 tv = exp(-uAbs * tH);
  vec3 dispersa = uHondo * mix(0.32, 1.0, uLuz) * (1.0 - tv) * mix(1.0, 0.28, noche);
#if defined(CAUS_RT) && defined(RAYOS)
  if (uRayos.x > 0.0 && texto < 0.999 && noche < 0.999) {   // los haces y las sombras en el agua (más suaves al bajar: uContraste)
    vec3 haz = uSolRad * uSolT * uLuz * uGrado * uContraste * (1.0 - texto) * (1.0 - noche) * (uRayos.x / uS) * rayosSol(W, T, tH, d);
    dispersa = max(dispersa + haz, 0.4 * dispersa);
  }
#endif
  // De noche, el agua alrededor del foco brilla (la luz que dispersa hacia el ojo, más la azul: el agua dispersa
  // más las longitudes de onda cortas); detrás del texto, menos
  if (noche > 0.0) dispersa += noche * vec3(0.6, 0.86, 1.0) * (1.0 - 0.6 * texto) * haloLed(W, T, tH, uNoche.y);
  vec3 bajo = colP * tv + dispersa;

  // 8. Superficie: reflejo del cielo (Fresnel) y destellos del sol. Las ondas capilares (de 1-2 cm) no se
  // resuelven. Dónde puede haber destellos lo dice el lóbulo del sol con la normal real de la superficie y la
  // rugosidad de las capilares (GGX de Walter et al., 2007, con α = 0,05): las crestas que miran al sol, cerca
  // de su reflejo. Dentro, cada celda de 7 px es una faceta que gira y solo brilla un momento, cuando refleja
  // el sol: pocos destellos, muy brillantes (florecen con el bloom) y alargados a lo largo de la cresta
  // (3-6 × 1 px, perpendiculares a la pendiente), no puntos redondos repartidos al azar.
  vec2 qf = vec2(pw.x, pw.y + uScroll) / 7.0;
  vec2 cf = floor(qf);
  uint hf = aqfHash(uvec2(ivec2(cf) + ivec2(40000)));
  float gz1 = aqfU01(hf), gz2 = aqfU01(aqfHash(hf ^ 0x2c1b3c6du)), gz3 = aqfU01(aqfHash(hf ^ 0x297a2d39u)), gz4 = aqfU01(aqfHash(hf ^ 0x68e31da4u));
  vec2 pf = (fract(qf) - 0.3 - 0.4 * vec2(gz2, gz3)) * 7.0;       // px desde el centro del destello
  vec2 gS = N.xy / max(length(N.xy), 1e-5);                         // la pendiente; la cresta va en perpendicular
  vec2 pc = vec2(dot(pf, vec2(-gS.y, gS.x)), dot(pf, gS));
  // Un destello no es más fino que el píxel (tampoco con la resolución reducida): se ensancha y se
  // atenúa conservando su energía, sin el parpadeo del aliasing
  float s2 = max(0.36, 0.36 / (uPx * uPx)), largo = 1.4 + 1.6 * gz4;
  float punto = exp(-0.5 * (pc.x * pc.x / (largo * largo) + pc.y * pc.y / s2)) * (0.6 * inversesqrt(s2));
  vec3 hS = normalize(uSolDir - v);
  float nhS = max(dot(N, hS), 0.0), aS = 0.0025;
  float lobulo = aS / (nhS * nhS * (aS - 1.0) + 1.0);
  lobulo *= lobulo;                                                  // D de GGX relativa a su pico (0..1)
  // (la mitad que antes y el doble de vivos: florecen con el bloom; detrás de la letra, casi ninguno: sobre el
  // agua oscura de los textos se leían como purpurina)
  float enciende = step(gz1, 0.18 * lobulo * (1.0 - 0.65 * pared) * (1.0 - 0.8 * texto));   // la fracción de facetas que lo reflejan
  float centella = pow(max(sin(6.2831853 * (gz2 + uT * (0.45 + 0.6 * gz3))), 0.0), 6.0);
  // El sol no llega al agua que queda a la sombra de la coronación
  vec2 xcS = pw + uSolHz * uBorde;
  float solSup = smoothstep(-1.0, 1.0, xcS.y - lineaPared(xcS.x, tr.x, pa.x)) * smoothstep(-1.0, 1.0, lineaPared(xcS.x, tr.y, pa.y) - xcS.y);
  float luzB = uIntro.w > 0.5 ? trasFrente(pw) : uLuz;
  vec3 brillo = uSolRad * (4.0 * enciende * centella * punto * solSup);
  // (de noche, el reflejo es el del cielo del anochecer y no hay destellos del sol)
  // (un reflejo que bajaría del horizonte, en las paredes del cráter de una gota o en una cresta muy
  // inclinada, ve el borde claro de la piscina, no el suelo oscuro del HDR: el cráter se leía como un ojo negro)
  vec3 Rc = normalize(vec3(R.xy, max(R.z, 0.12)));
  vec3 col = mix(bajo, cielo(Rc, 0.05) * mix(vec3(1.0), vec3(0.05, 0.075, 0.16), noche), F) + brillo * luzB * (1.0 - noche);

  // 9. Espuma junto a las paredes, en la superficie (con el oleaje y el chapoteo)
  vec3 luzSup = (uSolRad * uSolDir.z * solSup * luzB + PI * cielo(vec3(0.0, 0.0, 1.0), 1.0) * mix(0.32, 1.0, uLuz)) / PI * mix(1.0, 0.12, noche);
  // La gota de la entrada: un anillo de espuma y burbujas que se abre desde el impacto y se deshace
  float cobEsp = 0.0;
  vec2 qEsp = vec2(0.0);
  if (uIntroAnillo.w > 0.01 && dentro > 0.5) {
    vec2 va = pw - uIntroAnillo.xy;
    float xa = (length(va) - uIntroAnillo.z) / (0.24 * uIntroAnillo.z + 2.5);
    float banda = exp(-xa * xa);
    if (banda > 0.02) {
      // Roto en jirones (ruido que se abre con el anillo) y hecho de burbujas, como la espuma de las paredes
      float roto = smoothstep(0.32, 0.6, ruido2(va / 9.0 + 31.0, uIntroAnillo.z * 0.02) + 0.22 * banda);
      cobEsp = 0.7 * banda * roto * uIntroAnillo.w;
      qEsp = va + 310.0;
    }
  }
  if (dentro > 0.5 && seco < 0.5 && uEspuma.x > 0.03) {
    float dmin = min(pw.y - yTw - max(pa.z, 0.0) * 0.4, yBw - pw.y - max(pa.w, 0.0) * 0.4);
    vec2 q;
    float m = espuma(vec2(pw.x, pw.y + uScroll), dmin, uEspuma.x, g, q);
    if (m > cobEsp) { cobEsp = m; qEsp = 2.2 * q; }   // burbujas de ~4 px en la cinta (las del anillo, de 9)
  }
  if (cobEsp > 0.004) col = mix(col, vec3(0.86, 0.9, 0.92) * luzSup, cobEsp * burbujas(qEsp));

  // 10. La pared seca (sobre el agua): vidriado al sol o a la sombra, que de canto refleja el agua
  if (seco > 0.5) {
    vec3 nS = vec3(0.0, -ladoS, 0.0);
    vec3 nT = normalize(nS + gr.incl.x * vec3(1.0, 0.0, 0.0) + gr.incl.y * vec3(0.0, 0.0, -1.0));
    vec3 vS = normalize(PS - vec3(E, Hw));
    float nivel = ladoS > 0.0 ? pa.w : pa.z;
    float mojada = 1.0 - smoothstep(0.0, 0.018 * uS, PS.z - nivel);          // 1,8 cm mojados sobre el agua
    vec3 alb = gr.alb * mix(1.0, 0.62, mojada);
    float alSolS = smoothstep(0.0, 0.05, dot(nS, uSolDir)) * uLuz;            // la pared de arriba, a la sombra
    vec3 EcS = PI * cielo(vec3(0.0, 0.0, 1.0), 1.0) * 0.5 * mix(0.32, 1.0, uLuz);
    // Bajo el canto de la coronación, una sombra fina (oclusión de 6 mm)
    float aoS = 1.0 - 0.55 * exp(-max(uBorde - PS.z, 0.0) / (0.006 * uS));
    vec3 Er = vec3(0.0);
#ifdef CAUS_RT
    // El sol que refleja el agua sube a la pared iluminada en redes que bailan (las ondas la enfocan): llega
    // del punto del agua que queda hacia el sol, Q = PS + z·uSolHz. Fresnel de 2 % (aquí, x5: que se vea)
    vec2 Q = PS.xy + PS.z * uSolHz;
    vec3 rc = causticaRT(Q, 0.25 * uS, 1.0, 0.0);
    Er = uSolRad * uLuz * 0.1 * rc * max(-ladoS * uSolDir.y, 0.0) * smoothstep(0.0, 0.03 * uS, PS.z - nivel + 0.01 * uS);
#endif
    vec3 cS = alb / PI * ((uSolRad * max(dot(nT, uSolDir), 0.0) * alSolS + EcS) * aoS + Er)
            + especularGGX(nT, -vS, uSolDir, mix(gr.rug, 0.05, mojada), vec3(0.04)) * uSolRad * alSolS;
    vec3 cJ = vec3(0.64, 0.66, 0.66) / PI * ((uSolRad * max(dot(nS, uSolDir), 0.0) * alSolS * 0.8 + EcS) * aoS + Er) * 0.8;
    cS = mix(cS, cJ, gr.junta * (1.0 - 0.5 * mojada));
    // De canto, el vidriado es un espejo: refleja el agua de delante (oscura) y algo de cielo
    float Fs = fresnelSchlick(abs(dot(vS, nT)), 0.04) * mix(0.75, 0.95, mojada);
    vec3 agua = vec3(0.010, 0.075, 0.125) * mix(0.45, 1.0, uLuz) + 0.04 * cielo(vec3(0.0, -ladoS, 0.3), 0.3);
    col = mix(cS, agua, Fs) * mix(1.0, 0.14, noche);
  }

  // 11. Menisco: donde el agua toca la pared sube y se curva; refleja el cielo en una línea fina (de un px
  // del dispositivo) y, justo delante, la curva desvía la vista hacia la pared (algo más oscuro). El brillo
  // no es un trazo continuo: se enciende a tramos donde la ola sube contra la pared y vibra con ella
  float wpx = wlPant * uPx;
  float men = exp(-(wpx + 0.35) * (wpx + 0.35) / 0.55) * dentro;
  float menO = exp(-(wpx + 2.2) * (wpx + 2.2) / 2.0) * dentro * (1.0 - seco);
  float tramos = smoothstep(0.42, 0.68, ruido2(vec2(pv.x / 23.0, 3.7 * ladoS), uT * 1.4) + 6.0 * dot(g, vec2(0.0, ladoS)));
  vec3 cMen = (cielo(vec3(0.0, 0.0, 1.0), 0.3) * 0.6 + 0.1 * luzSup) * mix(1.0, 0.2, noche);
  col *= 1.0 - 0.22 * menO;
  col = mix(col, cMen, men * (0.06 + 0.19 * tramos));

  col *= 1.0 - legible;   // máscara de legibilidad (arriba)

  col *= uExpo;
  vec2 vq = (pv / res - 0.5) * vec2(0.85, 1.15);
  col *= 1.0 - 0.16 * dot(vq, vq);   // viñeta suave (un 8 % en las esquinas)
  // Fuera de los vasos (lo tapa el DOM): junto a cada orilla, el color claro de la coronación (el borde
  // suavizado del DOM no hace raya); más allá, agua honda y oscura, como el nivel 1: si con el scroll rápido
  // llega tarde un fotograma, bajo el texto blanco del principio de una sección se ve agua, no una franja clara
  if (fuera > 0.5) {
    float dl = 1e3;
    for (int i = 0; i < 4; i++) {
      if (i >= uNumTramos) break;
      dl = min(dl, min(abs(pv.y - lineaPared(pv.x, uTramos[i].x, uParedes[i].x)), abs(pv.y - lineaPared(pv.x, uTramos[i].y, uParedes[i].y))));
    }
    // (sin vasos a la vista, agua honda; junto a la orilla, una línea fina del color de la coronación)
    if (uNumTramos == 0) col = vec3(0.006, 0.050, 0.105);
    // (solo el píxel del borde suavizado del DOM: en un fotograma tardío, una línea clara más ancha se leía
    // como una segunda orilla con espuma cruzando el titular)
    col = mix(vec3(0.74, 0.86, 0.88), col, smoothstep(0.6, 1.6, dl));
  }
  // Grano fino (de película): ruido blanco por píxel y fotograma, multiplicativo y muy suave
  float gn = aqfU01(aqfHash(uvec3(uvec2(gl_FragCoord.xy), uint(uGrano.y))));
  col *= 1.0 + uGrano.x * (gn - 0.5);
  gl_FragColor = vec4(col, 1.0);
}`;

/* ─────────── Partículas (agua3d/particulas.js): motas, burbujas y gotas ───────────
   Cada instancia es un cuadrado que el vértice coloca: la posición sale del nacimiento, la velocidad y el
   tiempo (sin estado en la CPU); la proyección es la de la vista (el ojo ojoZ px sobre la página, el agua
   uBorde por debajo, bajo el agua la profundidad aparente). Con GLSL_PAREDES y GLSL_INTRO delante. */
export const VERT_PARTICULA = `
attribute vec4 aNace;        // x, y (px; la y, de la página), z (px sobre el agua; < 0 debajo), t0 (s). Motas: x, y en fracciones, z = fracción de la profundidad
attribute vec4 aVel;         // vx, vy, vz (px/s), vida (s). Motas: amplitud de la deriva (px) en x e y, pulsación, -
attribute vec4 aTipo;        // tipo (0 gota, 1 burbuja, 2 mota), radio (px a la escala del agua), semilla (0..1), brillo
uniform float uScroll;
uniform vec3  uOjo;
uniform float uOjosY[4];
uniform float uOjosZ[4];
uniform vec4  uTramos[4];
uniform int   uNumTramos;
uniform float uBorde;
uniform vec2  uRes;
uniform float uPx;
uniform vec3  uSolDir;
uniform vec3  uSolRad;
uniform vec3  uSolAgua;
uniform vec2  uSolDesv;
uniform vec3  uAbs;
uniform float uLuz;
uniform vec4  uParticulas;   // brillo, gravedad (px/s²), alto del mosaico de las motas (px), 1: se ven
uniform vec4  uPartVista;    // ancho de la ventana (px), px del dispositivo por px (salida), -, -
uniform vec3  uPartCielo;    // lo que reflejan el borde de las gotas y las burbujas
uniform vec4  uSombras[16];  // lo que flota (main.js): las motas no se ven detrás del texto (tipo 2)
uniform vec4  uSombrasF[16];
uniform int   uNumSombras;
uniform vec4  uNoche;        // el final de Contacto (como en la vista): de noche las alumbra el foco LED
uniform vec3  uLed;
uniform float uS;
#ifdef CAUS_RT
uniform sampler2D uCausTex;
uniform vec4  uCausDom;
#endif
varying vec2 vUv;            // en radios: x a lo largo del movimiento, y de través
varying vec4 vColor;         // cuerpo (premultiplicado) y cobertura
varying vec4 vForma;         // tipo, medio largo de la estela (radios), destello (en radios, en el marco de la estela)
varying float vDestello;
varying float vRadio;        // radio en píxeles CSS (para el borde y el destello sin dientes)

void main() {
  float tipo = aTipo.x;
  vColor = vec4(0.0); vDestello = 0.0; vUv = vec2(0.0); vForma = vec4(0.0);
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // fuera (las que no se ven)
  if (uParticulas.w < 0.5) return;

  vec3 Wp, vel = vec3(0.0);
  float alfa = 1.0, tau = uT - aNace.w;
  if (tipo > 1.5) {
    // Mota: en un mosaico que cubre la ventana (y lo que se ve del agua más allá), con una deriva lenta
    float alto = uParticulas.z;
    float y = mod(aNace.y * alto - uScroll, alto) - 0.3 * alto / 1.6;
    float x = aNace.x * uPartVista.x;
    x += aVel.x * sin(uT * aVel.z + 6.2831853 * aTipo.z);
    y += aVel.y * sin(uT * aVel.z * 0.77 + 4.0 * aTipo.z);
    Wp = vec3(x, y, 0.0);
  } else {
    if (tau < 0.0 || tau > aVel.w) return;
    if (tipo < 0.5) {   // gota: balística
      Wp = aNace.xyz + aVel.xyz * tau;
      Wp.z -= 0.5 * uParticulas.y * tau * tau;
      vel = aVel.xyz - vec3(0.0, 0.0, uParticulas.y * tau);
      alfa = smoothstep(0.0, 0.025, tau) * smoothstep(-1.0, 3.0, Wp.z);
    } else {            // burbuja: sube con un vaivén y revienta arriba
      float w = 8.0 + 6.0 * aTipo.z;
      Wp = aNace.xyz + aVel.xyz * tau;
      Wp.x += 1.8 * aTipo.y * sin(w * tau + 6.2831853 * aTipo.z);
      vel = aVel.xyz + vec3(1.8 * aTipo.y * w * cos(w * tau + 6.2831853 * aTipo.z), 0.0, 0.0);
      alfa = smoothstep(0.0, 0.06, tau) * (1.0 - smoothstep(-5.0, -0.5, Wp.z));
    }
    Wp.y -= uScroll;
  }
  // El vaso bajo la partícula: su ojo; bajo el agua, fuera de los vasos no hay nada
  float ojoY = uOjo.y, ojoZ = uOjo.z, dentro = 0.0;
  vec4 tr = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    if (i >= uNumTramos) break;
    vec4 q = uTramos[i], w4 = uParedes[i];
    if (Wp.y >= lineaPared(Wp.x, q.x, w4.x) && Wp.y < lineaPared(Wp.x, q.y, w4.y)) { tr = q; ojoY = uOjosY[i]; ojoZ = uOjosZ[i]; dentro = 1.0; }
  }
  if (dentro < 0.5 && tipo > 0.5) return;
  if (tipo > 1.5) {
    float D = tr.z + (tr.w - tr.z) * (Wp.y - tr.x) / max(tr.y - tr.x, 1.0);   // profundidad del fondo
    Wp.z = -mix(0.06, 0.94, aNace.z) * D;
  }
  // Proyección (la de la vista) y velocidad en la pantalla (para la estela: 1/150 s de exposición)
  vec2 E = vec2(uOjo.x, ojoY);
  float Hw = ojoZ + uBorde;
  float bajo = step(Wp.z, 0.0);
  float zAp = Wp.z * mix(1.0, 1.0 / 1.333, bajo);
  float den = max(Hw - zAp, 0.08 * Hw);
  float k = ojoZ / den;
  vec2 pv = E + (Wp.xy - E) * k;
  vec2 vp = k * vel.xy + (Wp.xy - E) * k * (vel.z * mix(1.0, 1.0 / 1.333, bajo)) / den;
  float r = aTipo.y * k;
  float rMin = 0.7 / uPartVista.y;              // sin bajar de 0,7 px del dispositivo: lo que falta, en transparencia
  alfa *= min(1.0, (r * r) / (rMin * rMin));
  r = max(r, rMin);
  float L = length(vp) / 150.0;
  vec2 a = L > 0.05 ? vp / length(vp) : vec2(1.0, 0.0);
  vec2 b = vec2(-a.y, a.x);
  float semi = 0.5 * L / r;
  alfa /= 1.0 + semi;                           // la misma luz repartida por la estela
  vec2 c = pv - a * (0.5 * L);
  vec2 pos = c + a * (position.x * (r + 0.5 * L)) + b * (position.y * r);
  vUv = vec2(position.x * (1.0 + semi), position.y);
  vRadio = r * uPartVista.y;
  // Destello del sol en una esfera vista desde arriba: donde la normal es la bisectriz (en radios)
  vec3 hS = normalize(uSolDir + vec3(0.0, 0.0, 1.0));
  vForma = vec4(tipo, semi, dot(hS.xy, a), dot(hS.xy, b));
  float luzP = max(uLuz, trasFrente(Wp.xy));   // en la entrada, el sol sale tras el frente
  float noche = dentro > 0.5 && abs(tr.y - uNoche.y) < 1.0 ? uNoche.x : 0.0;
  float sol = max(max(uSolRad.r, uSolRad.g), uSolRad.b) * luzP * (1.0 - noche);
  if (tipo < 0.5) {          // gota en el aire: casi transparente, el cielo en el borde y el destello
    // (en la entrada, antes de que salga el sol, brillan como la gota que cae: la luz del cielo)
    float lg = mix(0.7, 1.0, luzP);
    vColor = vec4(uPartCielo * 0.35 * lg, 0.35) * alfa;
    vDestello = alfa * max(max(uSolRad.r, uSolRad.g), uSolRad.b) * lg * 0.9;
  } else if (tipo < 1.5) {   // burbuja: plateada (reflexión total en su pared), vista a través del agua
    vec3 at = exp(-uAbs * (-Wp.z) * 1.6);
    vColor = vec4(uPartCielo * 0.75 * at, 0.45) * alfa;
    vDestello = alfa * sol * 0.35 * at.g;
  } else {                   // mota: solo la luz que le llega (aditiva); brilla dentro de un haz
    float d = -Wp.z;
    float cs = 1.0;
#ifdef CAUS_RT
    vec2 uv = (Wp.xy - d * uSolDesv - uCausDom.xy) * uCausDom.zw;
    if (min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y)) > 0.0) cs = textureLod(uCausTex, uv, 1.0).g;
#endif
    vec3 luz = uSolRad * luzP * exp(-uAbs * (d / max(-uSolAgua.z, 0.2) + d)) * cs;
    if (noche > 0.0) {   // de noche, la luz del foco (y nada del sol): las motas brillan en su haz, sin pasar
      vec3 dl = vec3(uNoche.z, uNoche.y, -0.45 * uS) - Wp;   // de lo que brillan al sol
      float rl = max(length(dl), 0.1 * uS);
      vec3 led = uLed * max(dl.y / rl, 0.0) * (uS * uS) / (rl * rl) * exp(-uAbs * (rl + d));
      luz = mix(luz, min(led, vec3(0.8 * max(max(uSolRad.r, uSolRad.g), uSolRad.b))), noche);
    }
    // detrás del texto, nada (con el mismo borde suave que la máscara de legibilidad de la vista)
    float tx = 0.0;
    for (int i = 0; i < 16; i++) {
      if (i >= uNumSombras) break;
      vec4 rr = uSombras[i], ff = uSombrasF[i];
      if (ff.z < 1.5) continue;
      vec2 qm = abs(pv - rr.xy) - rr.zw;
      tx = max(tx, 1.0 - smoothstep(-24.0, 64.0, length(max(qm, 0.0)) + min(max(qm.x, qm.y), 0.0)));
    }
    vColor = vec4(luz * 0.3 * aTipo.w * alfa * (1.0 - tx), 0.0);
  }
  vColor.rgb *= uParticulas.x * (tipo < 1.5 ? mix(1.0, 0.08, noche) : 1.0);   // de noche, sin cielo que reflejar
  vDestello *= uParticulas.x * (1.0 - noche);
  vec2 css = uRes / uPx;
  gl_Position = vec4(pos.x / css.x * 2.0 - 1.0, 1.0 - pos.y / css.y * 2.0, 0.0, 1.0);
}`;

export const FRAG_PARTICULA = `
varying vec2 vUv;
varying vec4 vColor;
varying vec4 vForma;
varying float vDestello;
varying float vRadio;
void main() {
  float semi = vForma.y;
  vec2 q = vec2(vUv.x - clamp(vUv.x, -semi, semi), vUv.y);   // de la estela (cápsula) al círculo
  float r = length(q);
  if (r >= 1.0) discard;
  float px = 1.0 / max(vRadio, 1.0);                     // un píxel del dispositivo, en radios
  float disco = 1.0 - smoothstep(1.0 - 2.0 * px, 1.0, r);
  vec2 g = q - vForma.zw;
  if (vForma.x < 0.5) {
    // Gota: una lente clara (deja ver el agua de debajo), el cielo en el borde (Fresnel) y el sol en un punto
    float borde = smoothstep(0.5, 0.95, r) * disco;
    float dest = exp(-dot(g, g) / max(0.035, 1.5 * px * px));
    gl_FragColor = vec4(vColor.rgb * (0.25 * disco + 0.75 * borde) + vDestello * dest, vColor.a * (0.3 * disco + 0.7 * borde));
  } else if (vForma.x < 1.5) {
    float an = max(0.09, 1.5 * px);
    float anillo = exp(-(r - 0.74) * (r - 0.74) / (an * an * 3.7));
    float dest = exp(-dot(g, g) / max(0.03, 1.5 * px * px));
    gl_FragColor = vec4(vColor.rgb * (0.2 * disco + anillo) + vDestello * dest, vColor.a * (0.1 * disco + 0.85 * anillo));
  } else {
    gl_FragColor = vec4(vColor.rgb * exp(-3.0 * r * r), 0.0);
  }
}`;
