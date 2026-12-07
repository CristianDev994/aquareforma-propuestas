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
uniform float uIor;          // índice de refracción de este canal
varying vec2 vViejo;
varying float vLuz;
void main() {
  vec2 x = uDomC.xy + position.xy * uDomC.zw;
  vec4 tr = vec4(0.0);
  float agua = 0.0;
  for (int i = 0; i < 4; i++) {
    if (i >= uNumTramos) break;
    vec4 q = uTramos[i];
    if (x.y >= q.x && x.y < q.y) { tr = q; agua = 1.0; }
  }
  vec2 ref = x;
  if (agua > 0.5) {
    vec2 g = gradOlas(x) + gradFinas(x);
#ifdef SIM
    g += gradSim(x);
#endif
    vec3 N = normalize(vec3(-g, 1.0));
    vec3 L = refract(-uSolDir, N, 1.0 / uIor);
    float pend = (tr.w - tr.z) / max(tr.y - tr.x, 1.0);
    float a0 = tr.z - pend * tr.x;
    float tS = (a0 + pend * x.y) / max(-(L.z + pend * L.y), 1e-4);
    float tP = 1e9;
    if (L.y < -1e-6) tP = (tr.x - x.y) / L.y;
    else if (L.y > 1e-6) tP = (tr.y - x.y) / L.y;
    vec3 P = vec3(x, 0.0) + max(min(tS, tP), 0.0) * L;
    ref = P.xy + P.z * uSolDesv;      // P.z = −d
  }
  vViejo = x;
  vLuz = agua;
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
uniform float uTesela;       // px
uniform float uJunta;        // px
uniform float uS;            // px por metro
uniform float uT;            // s
uniform float uExpo;
uniform vec2  uGiro;         // giro del cielo (cos, sin)
uniform float uVistaFinas;   // peso de las ondas finas en la refracción de la vista
uniform float uGrado;        // luz que llega al fondo según el profundímetro (bajar = menos luz)
uniform float uContraste;    // contraste de las cáusticas (más hondo, más suaves: el texto se lee mejor)
uniform vec2  uGrano;        // grano fino: amplitud y semilla del fotograma
#ifdef CON_CIELO
uniform samplerCube envMap;  // PMREM del HDR (three 0.187: cubo con mipmaps)
#endif
#ifdef CAUS_RT
uniform sampler2D uCausTex;  // cáusticas de la malla (agua3d/causticas.js)
uniform vec4  uCausDom;      // origen (px de la ventana) e inversa del tamaño del dominio
uniform vec4  uCausLod;      // px por texel, borrosidad base (px), por px de profundidad, peso del halo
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
  return textureLod(envMap, aCielo(d), CIELO_LODS * r * (2.0 - r)).rgb;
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

// Misma ola que dibuja main.js en las orillas (SVG): no cambiar una sin la otra
float ola(float x, float t, float oleaje, float s) {
  return 5.0 * sin(x * 0.016535 + t * 1.1 + s) + 2.6 * sin(x * 0.041888 - t * 1.7 + s * 2.0) + oleaje * sin(x * 0.008976 + t * 2.2 + s * 3.0);
}

#ifdef CAUS_RT
// ----- Luz del sol bajo el agua: cáusticas de la malla. x0: por dónde entraría la luz sin ondas -----
vec3 causticaRT(vec2 x0, float d, float sombraP) {
  vec2 uv = (x0 - uCausDom.xy) * uCausDom.zw;
  float borde = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y));
  float lod = log2(max((uCausLod.y + uCausLod.z * d) / uCausLod.x, 1.0));
  vec3 c = textureLod(uCausTex, uv, lod).rgb;
  vec3 halo = textureLod(uCausTex, uv, lod + 2.2).rgb;
  c = mix(c, halo, uCausLod.w);
  return mix(vec3(sombraP), c, smoothstep(0.0, 0.012, borde));   // fuera de la textura: agua quieta
}
#else
// ----- Cáusticas analíticas: F(x) = x + d·o + A·∇h(x); intensidad = 1/|det(I + A·H)| -----
vec3 causticaSol(vec2 p, float d, vec4 tr, out float sombra) {
  vec2 x0 = p - d * uSolDesv;
  mat2 A = d * mat2(uSolA.xy, uSolA.zw);
  vec3 hD;
  vec2 g0 = gradFinas(x0) + uGotaAmp.z * gotas(x0, hD);
  vec2 x1 = x0 - A * g0;
  float pen = 3.0 + 0.014 * d;
  sombra = smoothstep(tr.x - pen, tr.x + pen, x1.y) * (1.0 - smoothstep(tr.y - pen, tr.y + pen, x1.y));
  vec3 h = hessFinas(x1) + uGotaAmp.z * hD;
  mat2 AH = A * mat2(h.x, h.y, h.y, h.z);
  vec3 kc = vec3(1.0) + uDispersion * vec3(-0.045, 0.0, 0.045);
  vec3 det;
  for (int c = 0; c < 3; c++) det[c] = determinant(mat2(1.0) + kc[c] * AH);
  float hondura = max(d - 0.9 * uS, 0.0) / uS;
  float eps = uCaus.x + uCaus.y * hondura;
  vec3 nitida = inversesqrt(det * det + eps * eps);
  vec3 halo = inversesqrt(det * det + 0.49);
  vec3 m = mix(nitida, halo, min(0.85, 0.5 + 0.2 * hondura)) * 1.12;
  return 5.0 * m / (5.0 + m);
}
#endif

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
struct Gres { vec3 alb; vec2 incl; float rug; float junta; };
Gres gresite(vec2 q, vec2 fw, float pared, float cenefa) {
  Gres r;
  float esc = 1.0;           // teselas por tesela normal (2 dentro del logo: más finas)
  float region = 0.0;        // 0 gresite; 1 forma del logo; 2-4 capas de detalle
  float dCorte = 1e3;        // distancia (en teselas normales) a la línea de corte del logo más cercana
  vec2 dirCorte = vec2(0.0); // hacia esa línea (para el bisel de la pieza cortada)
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
      float gt = clamp((ql.y - uLogoArriba.w) / max(uLogoAbajo.w - uLogoArriba.w, 1e-3), 0.0, 1.0);
      colLogo = mix(uLogoArriba.rgb, uLogoAbajo.rgb, gt * gt * (3.0 - 2.0 * gt));
      dCorte = abs(dForma);
      dirCorte = -sign(dForma) * vec2(gx.r, gy.r);
      for (int i = 0; i < 3; i++) {
        if (i >= uLogoCapas) break;
        float di = sd[i + 1] * k;
        if (dentro > 0.5) {
          if (di < 0.0) { colLogo = mix(colLogo, uLogoCapa[i].rgb, uLogoCapa[i].a); region = float(i + 2); }
          if (abs(di) < dCorte) { dCorte = abs(di); dirCorte = -sign(di) * vec2(gx[i + 1], gy[i + 1]); }
        }
      }
      if (dentro > 0.5) { esc = 2.0; region = max(region, 1.0); alfaLogo = uLogo.w; }
      dirCorte /= max(length(dirCorte), 1e-5);
    }
  }
#endif
  vec2 qq = q * esc;
  vec2 c = floor(qq), f = qq - c;
  uint h = aqfHash(uvec3(uvec2(ivec2(c)), uint(pared) + 4u * uint(region) + (esc > 1.5 ? 32u : 0u)));
  uint h2 = aqfHash(h), h3 = aqfHash(h2), h4 = aqfHash(h3);
  float a1 = aqfU01(h), a2 = aqfU01(h2), a3 = aqfU01(h3), a4 = aqfU01(h4);
  // Tres azules de la marca y, muy de vez en cuando, una tesela clara (albedo lineal)
  vec3 alb = mix(vec3(0.010, 0.205, 0.420), vec3(0.016, 0.300, 0.540), a1 * a1);
  alb = mix(alb, vec3(0.005, 0.120, 0.300), step(0.84, a2) * 0.85);
  alb = mix(alb, vec3(0.110, 0.560, 0.700), step(0.972, a1) * 0.75);
  alb = mix(alb, vec3(0.006, 0.060, 0.160) * (0.8 + 0.4 * a1), cenefa);   // franja de la línea de agua

#ifdef LOGO_SDF
  // Logo: cada pieza del mosaico (cortada por el contorno) con su esmalte; la variación, por pieza
  alb = mix(alb, colLogo * (0.92 + 0.14 * a1), alfaLogo);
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
      alb = mix(alb, cL * (0.93 + 0.12 * a1), uLogo.w);
    }
  }
#endif
  alb *= (0.9 + 0.2 * a3) * (1.0 + 0.10 * (1.0 - smoothstep(0.0, 0.55, length(f - 0.5))));   // el vidrio: centro algo más vivo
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
  float lejos = smoothstep(0.10, 0.32, max(fw.x, fw.y) * esc);   // teselas de menos de ~4 px: su media
  r.junta = mix(max(max(jm.x, jm.y), jc), min(1.0, 4.0 * gw * esc), lejos);
  vec2 bisel = (1.0 - smoothstep(vec2(gw), vec2(gw + bw), e)) * sign(f - 0.5);
  float bc = 1.0 - smoothstep(gw, gw + bw, dCorte);
  if (bc > max(abs(bisel.x), abs(bisel.y))) bisel = bc * dirCorte;
  r.incl = (bisel * 0.38 + (vec2(a3, a4) - 0.5) * 0.06) * (1.0 - lejos);
  r.rug = 0.14 + 0.16 * a4;
  return r;
}

void main() {
  vec2 res = uRes / uPx;
  vec2 pv = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;   // px CSS de la ventana, origen arriba a la izquierda
#if defined(VER_CAUS) && defined(CAUS_RT)
  gl_FragColor = vec4(0.35 * textureLod(uCausTex, (pv - uCausDom.xy) * uCausDom.zw, 0.0).rgb, 1.0);   // prueba: la textura tal cual
  return;
#endif

  // 1. Vaso bajo este píxel (fuera de los vasos: la albardilla mojada, que tapa el DOM)
  vec4 tr = vec4(pv.y - 2000.0, pv.y + 2000.0, 1000.0, 1000.0);
  float ojoY = uOjo.y, dentro = 0.0;
  for (int i = 0; i < 4; i++) {
    if (i >= uNumTramos) break;
    vec4 q = uTramos[i];
    if (pv.y >= q.x && pv.y < q.y) { tr = q; ojoY = uOjosY[i]; dentro = 1.0; }
  }

  // 2. Superficie: oleaje y ondas finas (atenuadas en la vista: con todas, el fondo se desordena más
  // de lo que se ve en una piscina tranquila) y la simulación (o las gotas analíticas)
  vec2 g = gradOlas(pv) + uVistaFinas * gradFinas(pv);
#ifdef SIM
  g += uSimPeso * gradSim(pv);
#else
  vec3 hD;
  g += gotas(pv, hD);
#endif
  vec3 N = normalize(vec3(-g, 1.0));
  vec3 W = vec3(pv, 0.0);
  vec3 v = normalize(W - vec3(uOjo.x, ojoY, uOjo.z));
  float F = fresnelSchlick(max(-dot(v, N), 1e-3), 0.02);
  vec3 R = reflect(v, N);
  R = normalize(vec3(R.xy, max(R.z, 0.03)));
  vec3 T = refract(v, N, 1.0 / N_AGUA);

  // 3. Trazado: fondo inclinado del vaso, D(y) = a0 + pend·y, y las paredes de arriba y de abajo
  float pend = (tr.w - tr.z) / max(tr.y - tr.x, 1.0);
  float a0 = tr.z - pend * tr.x;
  float tS = (a0 + pend * W.y) / max(-(T.z + pend * T.y), 1e-4);
  float tP = 1e9, lado = 0.0;
  if (T.y < -1e-6) { tP = (tr.x - W.y) / T.y; lado = -1.0; }
  else if (T.y > 1e-6) { tP = (tr.y - W.y) / T.y; lado = 1.0; }
  float pared = step(tP, tS);
  float tH = min(tS, tP);
  vec3 P = W + tH * T;
  float d = max(-P.z, 0.0);
  float dFondo = a0 + pend * P.y;                    // profundidad del fondo bajo P

  // 4. Gresite (coordenadas en teselas: el fondo en px de página; las paredes, a lo largo y hacia abajo)
  vec2 q = mix(vec2(P.x, P.y + uScroll), vec2(P.x, d), pared) / uTesela;
  vec2 fw = fwidth(q);
  float cenefa = pared * (1.0 - step(6.0, q.y));      // 6 filas (15 cm) oscuras bajo la albardilla
  Gres gr = gresite(q, fw, pared, cenefa);

  // 5. Luz en P: sol (con cáusticas y la sombra de los bordes) y cielo
  vec3 nGeo = pared > 0.5 ? vec3(0.0, -lado, 0.0) : normalize(vec3(0.0, pend, 1.0));
  vec3 tY = pared > 0.5 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);
  vec3 n = normalize(nGeo + gr.incl.x * vec3(1.0, 0.0, 0.0) + gr.incl.y * tY);
  vec3 Ls = -uSolAgua;
  vec2 x0 = P.xy - d * uSolDesv;                      // por dónde entra la luz que llega a P (agua quieta)
  float pen = 3.0 + 0.014 * d;
  float sombraP = smoothstep(tr.x - pen, tr.x + pen, x0.y) * (1.0 - smoothstep(tr.y - pen, tr.y + pen, x0.y));
#ifdef CAUS_RT
  vec3 caus = mix(vec3(sombraP), causticaRT(x0, d, sombraP), uContraste);
  float alSol = smoothstep(0.0, 0.08, dot(nGeo, Ls));
#else
  float sombra;
  vec3 caus = mix(vec3(1.0), causticaSol(P.xy, d, tr, sombra), uContraste);
  float alSol = smoothstep(0.0, 0.08, dot(nGeo, Ls)) * sombra;
#endif
  vec3 Esol = uSolRad * uSolT * exp(-uAbs * d / max(Ls.z, 0.2)) * caus * alSol * uLuz * uGrado;
  vec3 Ecielo = PI * cielo(vec3(0.0, 0.0, 1.0), 1.0) * 0.9 * exp(-uAbs * d * 1.15) * mix(0.32, 1.0, uLuz) * uGrado;
  float r0 = 0.07 * uS;                               // oclusión en las esquinas (7 cm)
  float ao = pared > 0.5
    ? 1.0 - 0.55 * exp(-max(dFondo - d, 0.0) / r0)
    : (1.0 - 0.5 * exp(-max(P.y - tr.x, 0.0) / r0)) * (1.0 - 0.5 * exp(-max(tr.y - P.y, 0.0) / r0));
  Ecielo *= mix(1.0, 0.55, pared) * ao;
  Ecielo += pared * 0.10 * uSolRad * exp(-uAbs * dFondo * 1.1) * uLuz;   // rebote del fondo en las paredes
  vec3 V = -T;
  vec3 colT = gr.alb / PI * (Esol * max(dot(n, Ls), 0.0) + Ecielo) + especularGGX(n, V, Ls, gr.rug, vec3(0.016)) * Esol;
  vec3 colJ = vec3(0.40, 0.52, 0.57) / PI * (Esol * max(dot(nGeo, Ls), 0.0) * 0.8 + Ecielo) * 0.62;
  vec3 colP = mix(colT, colJ, gr.junta);

  // 6. Camino de vuelta por el agua: absorción por canal y luz dispersada
  vec3 tv = exp(-uAbs * tH);
  vec3 bajo = colP * tv + uHondo * mix(0.32, 1.0, uLuz) * (1.0 - tv);

  // 7. Superficie: reflejo del cielo (Fresnel) y destellos del sol. Las ondas capilares (de 1-2 cm) no
  // se resuelven: cada celda de 5 px de agua es una faceta con su inclinación, que gira con el tiempo
  // (centelleo); el destello es un punto redondo (gaussiana de 0,8 px) en un sitio al azar de la celda.
  vec2 qf = vec2(pv.x, pv.y + uScroll) * 0.2;
  vec2 cf = floor(qf);
  uint hf = aqfHash(uvec2(ivec2(cf) + ivec2(40000)));
  vec2 pf = (fract(qf) - 0.35 - 0.3 * vec2(aqfU01(aqfHash(hf ^ 0x2c1b3c6du)), aqfU01(aqfHash(hf ^ 0x297a2d39u)))) * 5.0;
  // Un destello no es más fino que el píxel (tampoco con la resolución reducida): se ensancha y se
  // atenúa conservando su energía, sin el parpadeo del aliasing
  float s2 = max(0.64, 0.36 / (uPx * uPx));
  float punto = exp(-0.5 * dot(pf, pf) / s2) * (0.64 / s2);
  float giro = 6.2831853 * (aqfU01(hf) + uT * (0.4 + 0.5 * aqfU01(aqfHash(hf))));
  vec3 Nf = normalize(N + vec3(0.05 * vec2(cos(giro), sin(giro)) * aqfU01(aqfHash(hf ^ 0x68e31da4u)), 0.0));
  vec3 brillo = punto > 0.01 ? min(especularGGX(Nf, -v, uSolDir, 0.035, vec3(0.02)) * uSolRad, vec3(7.0)) * 3.0 * punto : vec3(0.0);
  vec3 col = mix(bajo, cielo(R, 0.05), F) + brillo * uLuz;

  // 8. Línea de agua del DOM: brillo del menisco bajo la superficie
  for (int i = 0; i < 4; i++) {
    if (i >= uNumOrillas) break;
    vec4 o = uOrillas[i];
    float dy = (pv.y - o.x - ola(pv.x, uT, o.z, o.w)) * o.y;
    if (dy > -3.0) {
      float dd = max(dy, 0.0);
      float rizo = 0.55 + 0.45 * sin(pv.x * 0.043 + uT * 2.1 + o.w) * sin(pv.x * 0.011 - uT * 1.3);
      col += vec3(0.30, 0.62, 0.70) * exp(-dd / 24.0) * rizo * 0.45 * uLuz;
      col *= 1.0 - 0.3 * exp(-dd / 3.0);
    }
  }

  col *= uExpo;
  vec2 vq = (pv / res - 0.5) * vec2(0.85, 1.15);
  col *= 1.0 - 0.26 * dot(vq, vq);
  col = mix(vec3(0.74, 0.86, 0.88), col, dentro);   // albardilla mojada (la tapa el DOM)
  // Grano fino (de película): ruido blanco por píxel y fotograma, multiplicativo y muy suave
  float gn = aqfU01(aqfHash(uvec3(uvec2(gl_FragCoord.xy), uint(uGrano.y))));
  col *= 1.0 + uGrano.x * (gn - 0.5);
  gl_FragColor = vec4(col, 1.0);
}`;
