/* =============================================================================
   agua3d.js — NIVEL 2-3 del agua de la propuesta 1: la piscina trazada píxel a píxel.
   Script clásico (diferido). Si el equipo puede (nucleo3d.js: detectarCalidad ≥ 2), carga three y
   el núcleo 'aqf3d' a través de assets/3d/importmap.js y toma el relevo del nivel 1 (agua.js)
   sustituyendo los métodos del MISMO window.Agua que usa main.js, con un fundido. Si algo falla
   (red, compilación, contexto), se queda el nivel 1 sin errores. Con file:// ni lo intenta.

   La escena: una piscina vista desde arriba con una cámara vertical que nunca se inclina. El plano
   del agua (z = 0) coincide con la página a 1 px CSS por unidad, así que las orillas del DOM siguen
   alineadas con el agua; la profundidad sale de la perspectiva (el ojo sigue al scroll y a una
   altura fija: el fondo se mueve más despacio, las paredes asoman y las teselas se ven más pequeñas
   donde es más hondo). Por píxel: rayo del ojo → normal de la superficie (oleaje, ondas finas y
   gotas) → Fresnel con el cielo HDR y brillo del sol → refracción (Snell, n = 1,333) → choque
   analítico con el fondo inclinado y las paredes de cada vaso (los tramos de agua entre orillas,
   con la profundidad de data-prof) → gresite de vidrio (teselas de 2,5 cm, juntas hundidas,
   bisel, GGX) iluminado por el sol refractado con cáusticas y sombra de las paredes → absorción
   por canal y luz dispersada a lo largo del camino.

   Código propio. Técnicas publicadas que se reimplementan (sin copiar código):
   - Cáusticas: el inverso del jacobiano de la proyección de la luz refractada por la superficie
     (óptica geométrica; misma idea que la razón de áreas de «WebGL Water», Evan Wallace, MIT),
     aquí analítica: hessiana de las ondas y una matriz de enfoque anisótropa para el sol oblicuo.
   - Fresnel de Schlick (1994), GGX/Trowbridge-Reitz con Smith correlado (Walter et al. 2007,
     Heitz 2014) y Beer-Lambert: fragmentos GLSL del núcleo (assets/3d/nucleo3d.js).
   - Azar: hash entero «lowbias32» de Chris Wellons (dominio público), en el núcleo y aquí en JS.
   Parámetros de prueba: ?calidad=alta|media|baja o ?nivel=0-3 (fuerzan el nivel), ?t=7.3 (congela
   el tiempo), ?debug (panel con el estado), ?tono=agx|neutral|aces, ?expo=1.25 (exposición) y
   ?vista=0.42 (peso de las ondas finas en la vista).
   ============================================================================= */
(function () {
  'use strict';

  var Agua = window.Agua;
  var raiz = document.documentElement;
  var qs = new URLSearchParams(location.search);
  var NOMBRE = 'p1';
  var depurar = qs.has('debug');

  function avisarListo(estado) {
    var A = window.AQF3D;
    if (A && A.senalarListo && !A.listo) A.senalarListo(NOMBRE, estado);
  }
  function nota() { if (depurar) console.info.apply(console, ['[agua3d]'].concat([].slice.call(arguments))); }

  /* El nivel 1 se queda: se avisa a las capturas cuando ha pintado su primer fotograma. */
  function quedarseEnNivel1(motivo) {
    nota('se queda el nivel 1:', motivo);
    var t0 = performance.now();
    (function mirar() {
      var sin = raiz.classList.contains('sin-webgl');
      if (sin || raiz.classList.contains('agua-lista') || performance.now() - t0 > 4000) {
        sin = sin || !(Agua && Agua.ok);
        avisarListo({ nivel: sin ? 0 : 1, respaldo: sin, motivo: motivo });
        return;
      }
      requestAnimationFrame(mirar);
    })();
  }

  /* Antes de descargar nada: lo que ya sabemos sin three (forzado por la URL, ahorro de datos, sin
     WebGL2 o WebGL por software). El núcleo decide después con detectarCalidad(). */
  function nivelPedido() {
    var c = (qs.get('calidad') || '').toLowerCase();
    var mapa = { baja: 1, media: 2, alta: 3, ultra: 3 };
    if (mapa[c]) return mapa[c];
    var n = parseFloat(qs.get('nivel'));
    return isFinite(n) ? Math.round(n) : null;
  }
  function precomprobar() {
    if (!Agua || !Agua._nivel1) return 'sin nivel 1';
    if (!Agua.ok) return 'sin WebGL';
    if (!window.AQF3D_RECURSOS) return 'file:// (sin módulos ni recursos)';
    var pedido = nivelPedido();
    if (pedido !== null) return pedido >= 2 ? '' : 'nivel ' + pedido + ' pedido en la URL';
    var con = navigator.connection;
    if ((con && con.saveData) || matchMedia('(prefers-reduced-data: reduce)').matches) return 'ahorro de datos';
    try {
      var gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return 'sin WebGL2';
      var r = String(gl.getParameter(gl.RENDERER) || '');
      var perder = gl.getExtension('WEBGL_lose_context');
      if (perder) perder.loseContext();
      if (/swiftshader|llvmpipe|softpipe|lavapipe|software|basic render/i.test(r)) return 'WebGL por software';
    } catch (e) { return 'sin WebGL2'; }
    return '';
  }

  /* ───────────── Azar propio (lowbias32 de Chris Wellons, dominio público) ───────────── */
  function lowbias32(x) {
    x = x >>> 0;
    x ^= x >>> 16; x = Math.imul(x, 0x7feb352d) >>> 0;
    x ^= x >>> 15; x = Math.imul(x, 0x846ca68b) >>> 0;
    x ^= x >>> 16; return x >>> 0;
  }
  function azar01(i) { return lowbias32(i) / 4294967296; }

  /* ───────────── Constantes de la piscina ───────────── */
  var N_AGUA = 1.333;
  var TESELA_M = 0.025;             // gresite de 2,5 cm
  var JUNTA_M = 0.0022;             // junta de 2,2 mm
  var PROF_MIN = 1.0, PROF_MAX_M = 3.0;   // m: la portada y el contacto (data-prof 0 → 3)
  // Sol alto de mediodía, desde arriba (norte) y algo a la derecha: la sombra de cada borde cae sobre el
  // agua bajo los titulares (más contraste) y la pared iluminada es la de abajo de cada vaso. Su reflejo
  // queda justo fuera del encuadre, arriba a la derecha (lejos del texto, alineado a la izquierda): solo
  // asoma en destellos cuando las ondas se inclinan.
  var SOL_ELEV = 70, SOL_DIR = [0.34, -0.94];
  var ABSORCION = [0.42, 0.13, 0.115];          // 1/m (agua de piscina con algo de turbidez)
  var HONDO = [0.0028, 0.036, 0.074];          // radiancia del agua muy honda, ya expuesta (≈ Abismo #05304A)
  var EXPO = parseFloat(qs.get('expo')) || 1.25;
  var TONO = /^(agx|neutral|aces)$/.test(qs.get('tono') || '') ? qs.get('tono') : 'neutral';
  var AMP_FINAS = 0.00055;          // m: amplitud de la onda fina de 11 cm (∝ λ^1,6)
  var VEL_FINAS = 0.25;             // fracción de la velocidad física (calma de piscina)
  var VISTA_FINAS = parseFloat(qs.get('vista')) || 0.42;
  var CIELO = 'kloofendal_48d_partly_cloudy_puresky';
  var MAX_GOTAS = 16, SUAVES = 10;

  /* ───────────── Sombreador ───────────── */
  var VERT = [
    'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }'
  ].join('\n');

  var FRAG = /* glsl */ `
#define PI 3.14159265
#define N_AGUA 1.333

uniform vec2  uRes;          // búfer de dibujo (px del dispositivo)
uniform float uPx;           // px del dispositivo por px CSS
uniform float uScroll;       // scroll de la página (px CSS)
uniform vec3  uOjo;          // ojo: x, y (px CSS de la ventana), altura sobre el agua (px)
uniform vec4  uTramos[4];    // vasos visibles: y de la pared de arriba y de abajo (ventana), profundidad arriba y abajo (px)
uniform float uOjosY[4];     // y del ojo por vaso (movimiento reducido: un ojo fijo en cada vaso, sin paralaje)
uniform int   uNumTramos;
uniform vec4  uOlas[3];      // oleaje: kx, ky (rad/px), amplitud (px), fase (con el tiempo y el scroll)
uniform vec4  uOndas[10];    // ondas finas: ídem
uniform vec4  uGotas[16];    // gotas activas: x, y (ventana), edad (s), fuerza
uniform int   uNumGotas;
uniform vec4  uGotaForma;    // número de onda, velocidad, anchura inicial, anchura por segundo
uniform vec3  uGotaAmp;      // amplitud por unidad de fuerza, caída con la distancia, peso en las cáusticas
uniform vec3  uSolDir;       // hacia el sol (mundo: x derecha, y abajo, z arriba)
uniform vec3  uSolRad;       // irradiancia del sol (perpendicular)
uniform vec3  uSolAgua;      // dirección de la luz del sol dentro del agua (hacia abajo)
uniform vec2  uSolDesv;      // desplazamiento horizontal de esa luz por px de profundidad
uniform vec4  uSolA;         // matriz de enfoque por px de profundidad (cáusticas, sol oblicuo)
uniform float uSolT;         // transmisión de Fresnel del sol al entrar
uniform vec3  uAbs;          // absorción por px
uniform vec3  uHondo;        // luz dispersada por el agua honda
uniform vec2  uCaus;         // suavidad de las cáusticas: base y por px de profundidad
uniform float uDispersion;   // 1: el rojo y el azul enfocan distinto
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
#ifdef CON_CIELO
uniform samplerCube envMap;  // PMREM del HDR (three 0.187: cubo con mipmaps, como roughnessToMip de three)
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

// ----- Superficie: oleaje + ondas finas + gotas -----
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
}
// Paquetes de ondas circulares de los toques: pendiente y hessiana analíticas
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

// Misma ola que dibuja main.js en las orillas (SVG)
float ola(float x, float t, float oleaje, float s) {
  return 5.0 * sin(x * 0.016535 + t * 1.1 + s) + 2.6 * sin(x * 0.041888 - t * 1.7 + s * 2.0) + oleaje * sin(x * 0.008976 + t * 2.2 + s * 3.0);
}

// ----- Luz del sol bajo el agua: cáustica y sombra de las paredes -----
// La luz que llega a un punto a profundidad d entró por x, con F(x) = x + d·o + A·∇h(x) (o: desvío del
// sol oblicuo, A: enfoque anisótropo por la refracción). Se busca x con una iteración de punto fijo y la
// intensidad es el inverso del jacobiano, 1/|det(I + A·H)| (H: hessiana de la superficie), suavizada por
// el tamaño del sol (más hondo, más difusa). Con dispersión, el rojo enfoca menos que el azul.
vec3 causticaSol(vec2 p, float d, vec4 tr, out float sombra) {
  vec2 x0 = p - d * uSolDesv;
  mat2 A = d * mat2(uSolA.xy, uSolA.zw);
  vec3 hD;
  vec2 g0 = gradFinas(x0) + uGotaAmp.z * gotas(x0, hD);
  vec2 x1 = x0 - A * g0;                              // por donde entró de verdad (con las ondas)
  // Sombra del borde: la luz tuvo que entrar por el agua de este vaso (el borde ondula con la superficie)
  float pen = 3.0 + 0.014 * d;
  sombra = smoothstep(tr.x - pen, tr.x + pen, x1.y) * (1.0 - smoothstep(tr.y - pen, tr.y + pen, x1.y));
  vec3 h = hessFinas(x1) + uGotaAmp.z * hD;
  mat2 AH = A * mat2(h.x, h.y, h.y, h.z);
  vec3 kc = vec3(1.0) + uDispersion * vec3(-0.045, 0.0, 0.045);
  vec3 det;
  for (int c = 0; c < 3; c++) det[c] = determinant(mat2(1.0) + kc[c] * AH);
  float hondura = max(d - 0.9 * uS, 0.0) / uS;        // m por debajo de 0,9 m
  float eps = uCaus.x + uCaus.y * hondura;
  vec3 nitida = inversesqrt(det * det + eps * eps);
  vec3 halo = inversesqrt(det * det + 0.49);
  vec3 m = mix(nitida, halo, min(0.85, 0.5 + 0.2 * hondura)) * 1.12;
  return 5.0 * m / (5.0 + m);
}

// ----- Logo provisional en teselas (gota + casa + olas), en el fondo de la portada -----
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

// ----- Gresite de vidrio -----
struct Gres { vec3 alb; vec2 incl; float rug; float junta; };
Gres gresite(vec2 q, vec2 fw, float pared, float cenefa) {
  Gres r;
  vec2 c = floor(q), f = q - c;
  uint h = aqfHash(uvec3(uvec2(ivec2(c)), uint(pared)));
  uint h2 = aqfHash(h), h3 = aqfHash(h2), h4 = aqfHash(h3);
  float a1 = aqfU01(h), a2 = aqfU01(h2), a3 = aqfU01(h3), a4 = aqfU01(h4);
  // Tres azules de la marca y, muy de vez en cuando, una tesela clara (albedo lineal)
  vec3 alb = mix(vec3(0.010, 0.205, 0.420), vec3(0.016, 0.300, 0.540), a1 * a1);
  alb = mix(alb, vec3(0.005, 0.120, 0.300), step(0.84, a2) * 0.85);
  alb = mix(alb, vec3(0.110, 0.560, 0.700), step(0.972, a1) * 0.75);
  alb = mix(alb, vec3(0.006, 0.060, 0.160) * (0.8 + 0.4 * a1), cenefa);   // franja de la línea de agua
  alb *= (0.9 + 0.2 * a3) * (1.0 + 0.10 * (1.0 - smoothstep(0.0, 0.55, length(f - 0.5))));   // el vidrio: centro algo más vivo

  // Logo (solo en el fondo): cada tesela toma el color del logo en su centro
  if (uLogo.w > 0.0 && pared < 0.5) {
    float esc = uLogo.z / 126.0;
    vec2 ql = ((c + 0.5) * uTesela - uLogo.xy) / esc + vec2(50.0, 63.0);
    if (ql.x > -8.0 && ql.x < 108.0 && ql.y > -8.0 && ql.y < 134.0) {
      float paso = uTesela / esc;
      float vecinas = enGota(ql + vec2(paso, 0.0)) + enGota(ql - vec2(paso, 0.0)) + enGota(ql + vec2(0.0, paso)) + enGota(ql - vec2(0.0, paso))
                    + enGota(ql + vec2(paso)) + enGota(ql - vec2(paso)) + enGota(ql + vec2(paso, -paso)) + enGota(ql - vec2(paso, -paso));
      if (enGota(ql) > 0.5) {
        vec3 cG = mix(vec3(0.090, 0.790, 0.890), vec3(0.007, 0.214, 0.448), clamp((ql.y - 3.0) / 121.0, 0.0, 1.0));
        float umbral = max(3.0, paso * 0.74);
        vec3 cT = vec3(0.85, 0.96, 0.97);
        vec3 cL = cG;
        if (olaLogo(ql, 111.0) < umbral) cL = mix(cG, cT, 0.6);
        if (trazosCasa(ql) < umbral || olaLogo(ql, 99.0) < umbral) cL = cT;
        alb = mix(alb, cL * (0.93 + 0.12 * a1), uLogo.w);
      } else if (vecinas > 0.5) {
        alb = mix(alb, vec3(0.002, 0.036, 0.100), uLogo.w * 0.92);
      }
    }
  }
  r.alb = alb;

  // Junta hundida (antialias con el tamaño del píxel en teselas) y bisel redondeado del vidrio
  float gw = 0.5 * uJunta / uTesela;
  vec2 e = min(f, 1.0 - f);
  vec2 aa = max(fw * 0.7, vec2(1e-4));
  vec2 jm = 1.0 - smoothstep(vec2(gw) - aa, vec2(gw) + aa, e);
  float lejos = smoothstep(0.10, 0.32, max(fw.x, fw.y));       // teselas de menos de ~4 px: su media
  r.junta = mix(max(jm.x, jm.y), min(1.0, 4.0 * gw), lejos);
  vec2 bisel = (1.0 - smoothstep(vec2(gw), vec2(gw + 0.09), e)) * sign(f - 0.5);
  r.incl = (bisel * 0.38 + (vec2(a3, a4) - 0.5) * 0.06) * (1.0 - lejos);
  r.rug = 0.14 + 0.16 * a4;
  return r;
}

void main() {
  vec2 res = uRes / uPx;
  vec2 pv = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;   // px CSS de la ventana, origen arriba a la izquierda

  // 1. Vaso bajo este píxel (fuera de los vasos: la albardilla mojada, que tapa el DOM)
  vec4 tr = vec4(pv.y - 2000.0, pv.y + 2000.0, 1000.0, 1000.0);
  float ojoY = uOjo.y, dentro = 0.0;
  for (int i = 0; i < 4; i++) {
    if (i >= uNumTramos) break;
    vec4 q = uTramos[i];
    if (pv.y >= q.x && pv.y < q.y) { tr = q; ojoY = uOjosY[i]; dentro = 1.0; }
  }

  // 2. Superficie
  vec3 hD;
  // La vista usa las ondas finas atenuadas: con todas, el fondo se desordena más de lo que se ve en
  // una piscina tranquila (las cáusticas sí las usan enteras: su enfoque depende de la curvatura).
  vec2 g = gradOlas(pv) + uVistaFinas * gradFinas(pv) + gotas(pv, hD);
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

  // 5. Luz en P
  vec3 nGeo = pared > 0.5 ? vec3(0.0, -lado, 0.0) : normalize(vec3(0.0, pend, 1.0));
  vec3 tY = pared > 0.5 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);
  vec3 n = normalize(nGeo + gr.incl.x * vec3(1.0, 0.0, 0.0) + gr.incl.y * tY);
  vec3 Ls = -uSolAgua;
  float sombra;
  vec3 caus = mix(vec3(1.0), causticaSol(P.xy, d, tr, sombra), uContraste);
  float alSol = smoothstep(0.0, 0.08, dot(nGeo, Ls)) * sombra;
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

  // 7. Superficie: reflejo del cielo (Fresnel) y destellos del sol. Las ondas capilares (de 1-2 cm) no se
  // resuelven: cada celda de 5 px de agua es una faceta con su inclinación, que gira con el tiempo
  // (centelleo). Con la rugosidad baja, solo unas pocas facetas devuelven el sol: purpurina, no manchas.
  // El destello es un punto redondo (gaussiana de 0,8 px) en un sitio al azar de la celda, no la celda
  // entera: un cuadrado se leería como un píxel roto. El bloom le pone el halo.
  vec2 qf = vec2(pv.x, pv.y + uScroll) * 0.2;
  vec2 cf = floor(qf);
  uint hf = aqfHash(uvec2(ivec2(cf) + ivec2(40000)));
  vec2 pf = (fract(qf) - 0.35 - 0.3 * vec2(aqfU01(aqfHash(hf ^ 0x2c1b3c6du)), aqfU01(aqfHash(hf ^ 0x297a2d39u)))) * 5.0;
  float punto = exp(-0.78 * dot(pf, pf));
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
  gl_FragColor = vec4(col, 1.0);
}`;

  /* ───────────── Arranque ───────────── */
  function programar() {
    var empezar = function () {
      var motivo = precomprobar();
      if (motivo) { quedarseEnNivel1(motivo); return; }
      arrancar().catch(function (err) {
        if (depurar) console.warn('[agua3d] fallo, se queda el nivel 1:', err);
        quedarseEnNivel1('fallo: ' + (err && err.message ? err.message : err));
      });
    };
    var ocioso = window.requestIdleCallback
      ? function (f) { requestIdleCallback(f, { timeout: 1200 }); }
      : function (f) { setTimeout(f, 250); };
    if (document.readyState === 'complete') ocioso(empezar);
    else window.addEventListener('load', function () { ocioso(empezar); }, { once: true });
  }

  async function arrancar() {
    var N = await import('aqf3d');
    var cal = N.detectarCalidad();
    if (cal.nivel < 2) { quedarseEnNivel1('calidad ' + cal.nivel + ' (' + cal.motivos.join(', ') + ')'); return; }
    var THREE = await import('three');
    var motor = await crearMotor(THREE, N, cal);
    motor.relevar();
  }

  async function crearMotor(THREE, N, cal) {
    var nivel1 = Agua._nivel1;
    var viejo = nivel1.lienzo;
    var congelado = N.congelado;
    var lienzo = document.createElement('canvas');
    lienzo.id = 'agua-lienzo-3d';
    viejo.parentNode.appendChild(lienzo);
    var renderer, post, cielo = null, material, malla, escena, camara;
    var limpiar = function () {
      try { if (post) post.liberar(); } catch (e) { /* nada */ }
      try { if (material) material.dispose(); if (malla) malla.geometry.dispose(); } catch (e) { /* nada */ }
      try { if (cielo) cielo.liberar(); } catch (e) { /* nada */ }
      try { if (renderer) { renderer.dispose(); renderer.forceContextLoss(); } } catch (e) { /* nada */ }
      if (lienzo.parentNode) lienzo.parentNode.removeChild(lienzo);
    };
    try {
      var errorSombreador = null;
      renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
      renderer.debug.onShaderError = function (gl, programa, vs, fs) {
        errorSombreador = String(gl.getShaderInfoLog(fs) || gl.getShaderInfoLog(vs) || gl.getProgramInfoLog(programa) || 'error de compilación').slice(0, 600);
      };
      if (!renderer.capabilities.isWebGL2) throw new Error('sin WebGL2');

      try { cielo = await N.cargarCielo(renderer, CIELO, { resolucion: cal.movil ? '512' : '1k' }); } catch (e) { cielo = null; }

      var defines = {};
      if (cielo && cielo.entorno) {
        var tex = cielo.entorno, img = Array.isArray(tex.image) ? tex.image[0] : tex.image;
        var lods = tex.mipmaps && tex.mipmaps.length ? tex.mipmaps.length - 1 : Math.log2((img && img.width) || 256);
        defines.CON_CIELO = 1;
        defines.CIELO_LODS = lods.toFixed(1);
        nota('cielo PMREM', img && img.width, 'mips', lods);
      }
      var V2 = function (x, y) { return new THREE.Vector2(x || 0, y || 0); };
      var V3 = function (x, y, z) { return new THREE.Vector3(x || 0, y || 0, z || 0); };
      var u = {
        uRes: { value: V2(1, 1) }, uPx: { value: 1 }, uScroll: { value: 0 }, uOjo: { value: V3(0, 0, 2000) },
        uTramos: { value: new Float32Array(16) }, uOjosY: { value: new Float32Array(4) }, uNumTramos: { value: 0 },
        uOlas: { value: new Float32Array(12) }, uOndas: { value: new Float32Array(40) },
        uGotas: { value: new Float32Array(64) }, uNumGotas: { value: 0 },
        uGotaForma: { value: new THREE.Vector4() }, uGotaAmp: { value: V3() },
        uSolDir: { value: V3() }, uSolRad: { value: V3() }, uSolAgua: { value: V3() }, uSolDesv: { value: V2() },
        uSolA: { value: new THREE.Vector4() }, uSolT: { value: 1 },
        uAbs: { value: V3() }, uHondo: { value: V3() }, uCaus: { value: V2(0.06, 0.00004) },
        uDispersion: { value: cal.nivel >= 3 ? 1 : 0 }, uLuz: { value: 1 },
        uLogo: { value: new THREE.Vector4() }, uOrillas: { value: new Float32Array(16) }, uNumOrillas: { value: 0 },
        uTesela: { value: 25 }, uJunta: { value: 2 }, uS: { value: 1000 }, uT: { value: 0 }, uExpo: { value: EXPO },
        uGiro: { value: V2(1, 0) }, uVistaFinas: { value: VISTA_FINAS }, uGrado: { value: 1 }, uContraste: { value: 1 }, envMap: { value: cielo ? cielo.entorno : null }
      };
      material = new THREE.ShaderMaterial({
        name: 'piscinaAQF', defines: defines, uniforms: u, vertexShader: VERT,
        fragmentShader: N.glsl('hash', 'fresnel', 'ggx') + '\n' + FRAG,
        depthTest: false, depthWrite: false, toneMapped: false
      });
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
      malla = new THREE.Mesh(geo, material);
      malla.frustumCulled = false;
      escena = new THREE.Scene();
      escena.add(malla);
      camara = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

      post = await N.crearPosproceso(renderer, escena, camara, {
        nivel: cal.nivel, ao: false, smaa: false, msaa: 0, fondoDirecto: false, tonemapping: TONO, exposicion: 1,
        bloom: { intensidad: cal.nivel >= 3 ? 0.55 : 0.4, umbral: 1.15, radio: 0.62 }
      });
    } catch (err) { limpiar(); throw err; }

    /* ----- Sol (dirección propia de mediodía; color e intensidad medidos en el HDR) ----- */
    var sol = cielo && cielo.sol && cielo.sol.intensidad > 0
      ? { color: cielo.sol.color, intensidad: cielo.sol.intensidad } : { color: new THREE.Color(1, 0.98, 0.92), intensidad: 4.2 };
    (function ponerSol() {
      var el = SOL_ELEV * Math.PI / 180, hx = SOL_DIR[0], hy = SOL_DIR[1], hl = Math.hypot(hx, hy);
      hx /= hl; hy /= hl;
      var ce = Math.cos(el), se = Math.sin(el);
      u.uSolDir.value.set(ce * hx, ce * hy, se);
      u.uSolRad.value.set(sol.color.r, sol.color.g, sol.color.b).multiplyScalar(sol.intensidad);
      var st = ce / N_AGUA, ct = Math.sqrt(1 - st * st), ci = se;
      u.uSolAgua.value.set(-hx * st, -hy * st, -ct);
      u.uSolDesv.value.set(-hx * st / ct, -hy * st / ct);
      // Enfoque por px de profundidad: en el plano de incidencia y en el perpendicular
      var aPar = (1 - ci / (N_AGUA * ct)) / (ct * ct), aPerp = (ct - ci / N_AGUA) / ct;
      u.uSolA.value.set(aPerp + (aPar - aPerp) * hx * hx, (aPar - aPerp) * hx * hy, (aPar - aPerp) * hx * hy, aPerp + (aPar - aPerp) * hy * hy);
      var m = 1 - ci, f = 0.02 + 0.98 * m * m * m * m * m;
      u.uSolT.value = 1 - f;
    })();

    /* ----- Medidas: escala del mundo, ojo, resolución ----- */
    var cssW = 1, cssH = 1, S = 1000, H = 2200, escala = 1, tamSucio = true;
    var marcar = function () { tamSucio = true; };
    if ('ResizeObserver' in window) new ResizeObserver(marcar).observe(lienzo);
    window.addEventListener('resize', marcar);
    function redimensionar() {
      tamSucio = false;
      cssW = lienzo.clientWidth || window.innerWidth;
      cssH = lienzo.clientHeight || window.innerHeight;
      renderer.setPixelRatio(cal.dpr * escala);
      post.setSize(cssW, cssH, false);
      var b = renderer.getDrawingBufferSize(new THREE.Vector2());
      u.uRes.value.copy(b);
      u.uPx.value = b.x / cssW;
      S = Math.max(700, Math.min(1100, 0.75 * cssW));   // px por metro en el plano del agua
      H = 2.2 * S;                                        // el ojo, a 2,2 m del agua
      u.uS.value = S;
      u.uTesela.value = TESELA_M * S;
      u.uJunta.value = Math.max(1.1, JUNTA_M * S);
      u.uAbs.value.set(ABSORCION[0] / S, ABSORCION[1] / S, ABSORCION[2] / S);
      u.uHondo.value.set(HONDO[0] / EXPO, HONDO[1] / EXPO, HONDO[2] / EXPO);
      u.uCaus.value.set(0.075, 0.2);
      prepararOndas();
    }

    /* ----- Ondas (en metros, pasadas a px con S) ----- */
    var olas = [], finas = [], gotaForma = {};
    function prepararOndas() {
      olas = [[1.7, 0.0040, 0.26], [0.95, 0.0024, 1.95], [0.58, 0.0012, -0.72]].map(function (o) {
        var k = 2 * Math.PI / o[0];
        return { kx: Math.cos(o[2]) * k / S, ky: Math.sin(o[2]) * k / S, a: o[1] * S, w: 0.35 * Math.sqrt(9.81 * k), f: o[2] * 3.1 };
      });
      finas = [];
      for (var i = 0; i < 10; i++) {
        var lam = Math.exp(Math.log(0.054) + Math.log(0.24 / 0.054) * ((i * 7) % 10) / 9);
        var ang = i * 2.39996 + (azar01(i * 3 + 11) - 0.5) * 0.6;
        var k = 2 * Math.PI / lam;
        finas.push({ kx: Math.cos(ang) * k / S, ky: Math.sin(ang) * k / S, a: AMP_FINAS * Math.pow(lam / 0.1125, 1.6) * S,
          w: VEL_FINAS * Math.sqrt(9.81 * k), f: azar01(i * 3 + 12) * 2 * Math.PI });
      }
      var e = S / 1120;   // el nivel 1 mide en px de su fondo (1120 px/m)
      gotaForma = { k: 0.0982 / e, v: 190 * e, s0: 13 * e, s1: 22 * e, amp: 1.7 * e, caida: 0.006 / e };
      u.uGotaForma.value.set(gotaForma.k, gotaForma.v, gotaForma.s0, gotaForma.s1);
      u.uGotaAmp.value.set(gotaForma.amp, gotaForma.caida, 0.45);
    }

    /* ----- El mundo: vasos entre orillas, con la profundidad de data-prof ----- */
    var mundo = { secciones: [], tramos: [], profMax: 1 };
    function profEn(y) {   // data-prof interpolado como el profundímetro de main.js
      var s = mundo.secciones;
      if (!s.length) return 0;
      if (y <= s[0].top) return s[0].prof;
      for (var i = 0; i < s.length; i++) {
        if (y < s[i].bottom) {
          var sig = s[i + 1];
          var fr = Math.max(0, Math.min(1, (y - s[i].top) / Math.max(1, s[i].bottom - s[i].top)));
          return sig ? s[i].prof + (sig.prof - s[i].prof) * fr : s[i].prof;
        }
      }
      return s[s.length - 1].prof;
    }
    function metros(y) { return PROF_MIN + (PROF_MAX_M - PROF_MIN) * Math.min(1, profEn(y) / mundo.profMax); }
    function ponerMundo(secciones, extra) {
      extra = extra || {};
      mundo.secciones = (secciones || []).slice();
      mundo.profMax = extra.profMax || 1;
      var cab = document.getElementById('cabecera');
      var yT = (cab ? cab.offsetHeight : 64) - 6;   // la albardilla de la cabecera: la pared de la portada
      var tramos = [];
      (extra.orillas || []).slice().sort(function (a, b) { return a.y - b.y; }).forEach(function (o) {
        if (o.arriba) { if (yT !== null && o.y > yT) tramos.push({ yT: yT, yB: o.y + 9 }); yT = null; }
        else yT = o.y - 9;   // la pared, bajo el borde ondulado del DOM (±8 px)
      });
      if (yT !== null && isFinite(extra.pie)) tramos.push({ yT: yT, yB: extra.pie });
      tramos.forEach(function (t) { t.mT = metros(t.yT); t.mB = metros(t.yB); });
      mundo.tramos = tramos;
    }

    /* ----- Gotas (las del nivel 1 pasan tal cual) ----- */
    var gotas = new Float32Array(MAX_GOTAS * 4), gotaSig = 0, fuerteSig = 0, ultimoScroll = window.scrollY || 0;
    var estado1 = nivel1.estado();
    gotas.set(estado1.gotas); gotaSig = estado1.gotaSig; fuerteSig = estado1.fuerteSig;
    var logoDom = estado1.logo || [0, 0, 0, 0];

    /* ----- Gobernador: primero el bloom, luego la resolución ----- */
    var gob = new N.Gobernador({
      escalones: ['bloom', 'res85', 'res70', 'res55'], presupuestoMs: cal.movil ? 1000 / 30 : 1000 / 60,
      alCambiar: function (ev) {
        if (ev.nombre === 'bloom') post.activar('bloom', !ev.recortado);
        else {
          var esc = { res85: 0.85, res70: 0.7, res55: 0.55 };
          escala = ev.recortado ? esc[ev.nombre] : (ev.indice > 1 ? esc[gob.escalones[ev.indice - 1]] : 1);
          tamSucio = true;
        }
        nota('gobernador', ev);
      }
    });

    /* ----- Fotograma ----- */
    var fotogramas = 0, ultimoMs = 0, fundiendo = false, oleaje = 0, ultimoSy = null, vivo = true;
    var tAnterior = null, tDesfase = 0;   // Agua.ahora() da la vuelta cada hora: las ondas no deben saltar
    var frameViejo = Agua.frame;
    var TAU = 2 * Math.PI;
    function frame(e) {
      if (!vivo) return;
      if (tamSucio) redimensionar();
      var t = e.t != null ? e.t : Agua.ahora();
      if (!congelado && tAnterior !== null && t < tAnterior - 1) tDesfase += tAnterior - t;
      tAnterior = t;
      var tc = t + tDesfase;   // tiempo continuo para las fases (en doble precisión, en la CPU)
      var sy = e.scrollY || 0;
      var sinParalaje = e.scrollFondo != null;      // movimiento reducido: fotograma fijo, sin paralaje
      ultimoScroll = sy;
      // Al hacer scroll rápido, el agua se agita un poco
      if (e.medir && !congelado && ultimoSy !== null && ultimoMs) {
        var dt = Math.max(0.001, Math.min(0.1, (e.ahoraMs - ultimoMs) / 1000));
        var obj = Math.min(1, Math.abs(sy - ultimoSy) / dt * 0.0005);
        oleaje += (obj - oleaje) * (obj > oleaje ? 0.2 : 0.03);
      } else if (!e.medir) oleaje = 0;
      ultimoSy = sy;

      u.uT.value = t;
      u.uScroll.value = sy;
      var ag = 1 + 1.6 * oleaje, ol = u.uOlas.value, fi = u.uOndas.value, i, o, j;
      for (i = 0; i < 3; i++) {
        o = olas[i]; j = i * 4;
        ol[j] = o.kx; ol[j + 1] = o.ky; ol[j + 2] = o.a * ag; ol[j + 3] = (o.f - o.w * tc + o.ky * sy) % TAU;
      }
      for (i = 0; i < 10; i++) {
        o = finas[i]; j = i * 4;
        fi[j] = o.kx; fi[j + 1] = o.ky; fi[j + 2] = o.a; fi[j + 3] = (o.f - o.w * tc + o.ky * sy) % TAU;
      }
      // Gotas vivas, en coordenadas de la ventana y con su edad
      var ug = u.uGotas.value, n = 0;
      for (i = 0; i < MAX_GOTAS; i++) {
        j = i * 4;
        var edad = t - gotas[j + 2];
        if (gotas[j + 3] <= 0 || edad < 0 || edad > 6) continue;
        ug[n * 4] = gotas[j]; ug[n * 4 + 1] = gotas[j + 1] - sy; ug[n * 4 + 2] = edad; ug[n * 4 + 3] = gotas[j + 3];
        n++;
      }
      u.uNumGotas.value = n;
      // Ojo y vasos visibles
      var luz = e.luz == null ? 1 : e.luz;
      var Hef = H * (1 + 1.2 * (1 - luz) * (1 - luz)) * (sinParalaje ? 1.5 : 1);   // en la entrada, la piscina «se ahonda»
      u.uOjo.value.set(cssW / 2, cssH / 2, Hef);
      var ut = u.uTramos.value, uo = u.uOjosY.value, k = 0;
      for (i = 0; i < mundo.tramos.length && k < 4; i++) {
        var tr = mundo.tramos[i];
        if (tr.yB < sy - 50 || tr.yT > sy + cssH + 50) continue;
        ut[k * 4] = tr.yT - sy; ut[k * 4 + 1] = tr.yB - sy; ut[k * 4 + 2] = tr.mT * S; ut[k * 4 + 3] = tr.mB * S;
        uo[k] = sinParalaje ? (tr.yT + tr.yB) / 2 - sy : cssH / 2;
        k++;
      }
      u.uNumTramos.value = k;
      // Logo: en el fondo de la portada, donde se ve su hueco del DOM con el scroll arriba del todo
      if (logoDom[2] > 0 && logoDom[3] > 0 && mundo.tramos.length) {
        var t0 = mundo.tramos[0], ojoY0 = sinParalaje ? (t0.yT + t0.yB) / 2 : cssH / 2;
        var dl = metros(logoDom[1]) * S / N_AGUA, fz = (Hef + dl) / Hef;
        u.uLogo.value.set(cssW / 2 + (logoDom[0] - cssW / 2) * fz, ojoY0 + (logoDom[1] - ojoY0) * fz, logoDom[2] * fz, logoDom[3]);
      } else u.uLogo.value.set(0, 0, 0, 0);
      // Líneas de agua del DOM
      var lista = e.orillas || [], uor = u.uOrillas.value, no = Math.min(4, lista.length);
      for (i = 0; i < no; i++) { uor[i * 4] = lista[i][0]; uor[i * 4 + 1] = lista[i][1]; uor[i * 4 + 2] = lista[i][2]; uor[i * 4 + 3] = lista[i][3]; }
      u.uNumOrillas.value = no;
      u.uLuz.value = luz;
      // Al bajar por la página llega menos luz al fondo (el agua honda la ponen la absorción y uHondo)
      var pr = Math.max(0, Math.min(1, e.prof || 0));
      var bajada = Math.min(1, pr / 0.45);
      // Como en el nivel 1: la portada, clara; en cuanto se baja, el agua deja el texto en contraste AA
      u.uGrado.value = 1 - 0.68 * bajada * bajada * (3 - 2 * bajada);
      u.uContraste.value = 0.9 - 0.45 * Math.sqrt(pr);

      post.render(1 / 60);
      fotogramas++;
      if (fundiendo) frameViejo(e);
      if (e.medir && e.ahoraMs) {
        if (ultimoMs) gob.registrar(e.ahoraMs - ultimoMs, e.ahoraMs);
        ultimoMs = e.ahoraMs;
      }
      if (fotogramas === 1) primerFotograma();
      if (panel) panel.cuadro(e);
    }

    /* ----- Relevo: el 3D aparece encima del nivel 1 y después se libera el contexto viejo ----- */
    var alInstante = congelado || N.movimientoReducido();
    function primerFotograma() {
      if (errorSombreador) { falloEnMarcha('sombreador: ' + errorSombreador); return; }
      var estadoListo = { nivel: cal.nivel, dpr: +(cal.dpr * escala).toFixed(2), tono: TONO, cielo: !!cielo, motivos: cal.motivos };
      var terminar = function () {
        fundiendo = false;
        viejo.style.display = 'none';
        nivel1.soltar();
        avisarListo(estadoListo);
      };
      if (alInstante) { lienzo.classList.add('al-instante', 'lista'); terminar(); return; }
      fundiendo = true;
      lienzo.classList.add('lista');
      setTimeout(terminar, 1250);
    }
    function falloEnMarcha(motivo) {
      // El sombreador no compiló: se devuelve todo al nivel 1, que sigue intacto
      vivo = false;
      Object.keys(previos).forEach(function (k) { Agua[k] = previos[k]; });
      limpiar();
      if (depurar) console.warn('[agua3d]', motivo);
      quedarseEnNivel1(motivo);
      if (Agua.pedirMedida) Agua.pedirMedida();
    }

    lienzo.addEventListener('webglcontextlost', function (ev) {
      ev.preventDefault();
      Agua.ok = false;
      raiz.classList.add('sin-webgl');
    });
    lienzo.addEventListener('webglcontextrestored', function () {
      Agua.ok = true;
      raiz.classList.remove('sin-webgl');
      tamSucio = true;
      if (Agua.pedirMedida) Agua.pedirMedida();
    });

    /* ----- Panel de depuración (?debug) ----- */
    var panel = null;
    if (depurar) {
      var caja = document.createElement('pre');
      caja.setAttribute('aria-hidden', 'true');
      caja.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;margin:0;padding:6px 8px;font:11px/1.35 ui-monospace,monospace;background:rgba(0,0,0,.7);color:#bff;pointer-events:none;white-space:pre';
      document.body.appendChild(caja);
      var ultimo = 0;
      panel = {
        cuadro: function (e) {
          var ahora = performance.now();
          if (ahora - ultimo < 500) return;
          ultimo = ahora;
          caja.textContent = 'agua3d · nivel ' + cal.nivel + ' · ' + TONO + ' · expo ' + EXPO +
            '\n' + Math.round(cssW) + '×' + Math.round(cssH) + ' · dpr ' + (cal.dpr * escala).toFixed(2) + ' · ' + (gob.fps ? gob.fps.toFixed(0) + ' fps' : '…') +
            '\nS ' + S.toFixed(0) + ' px/m · ojo ' + H.toFixed(0) + ' px · vasos ' + u.uNumTramos.value + ' · gotas ' + u.uNumGotas.value +
            '\nprof ' + (e.prof || 0).toFixed(2) + ' · scroll ' + Math.round(e.scrollY || 0) + ' · ' + (cielo ? 'HDR' : 'cielo propio');
        }
      };
    }

    /* ----- Métodos que sustituyen a los del nivel 1 en el mismo window.Agua ----- */
    var previos = {};
    ['frame', 'gota', 'ondaEn', 'logo', 'mundo', 'redimensionar', 'reiniciarMedida', 'captura'].forEach(function (k) { previos[k] = Agua[k]; });
    var metodos = {
      frame: frame,
      gota: function (x, y, fuerza, t0) {
        fuerza = fuerza || 0.6;
        var ranura;
        if (fuerza >= 0.6) { ranura = SUAVES + fuerteSig; fuerteSig = (fuerteSig + 1) % (MAX_GOTAS - SUAVES); }
        else { ranura = gotaSig; gotaSig = (gotaSig + 1) % SUAVES; }
        var i = ranura * 4;
        gotas[i] = x; gotas[i + 1] = y + ultimoScroll; gotas[i + 2] = t0 != null ? t0 : Agua.ahora(); gotas[i + 3] = fuerza;
      },
      ondaEn: function (x, y) {   // el mismo modelo que el nivel 1 (para la refracción del titular)
        var t = Agua.ahora(), total = 0;
        for (var k = 0; k < MAX_GOTAS; k++) {
          var j = k * 4;
          if (gotas[j + 3] <= 0) continue;
          var edad = t - gotas[j + 2];
          if (edad < 0 || edad > 4) continue;
          var frente = Math.hypot(x - gotas[j], (y + ultimoScroll) - gotas[j + 1]) - edad * 190;
          total += gotas[j + 3] * Math.exp(-edad * 1.05) * Math.exp(-(frente * frente) / (2 * 90 * 90));
        }
        return total;
      },
      logo: function (cx, cyPagina, alto, opacidad) { logoDom = [cx, cyPagina, alto, opacidad]; },
      mundo: ponerMundo,
      redimensionar: function () { tamSucio = true; return true; },
      reiniciarMedida: function () { ultimoMs = 0; gob.ignorar(); },
      captura: function (e, tipo, calidad) { frame(e); return lienzo.toDataURL(tipo || 'image/jpeg', calidad || 0.86); }
    };

    redimensionar();
    await N.compilar(renderer, escena, camara);
    if (errorSombreador) { limpiar(); throw new Error('sombreador: ' + errorSombreador); }

    return {
      relevar: function () {
        Object.keys(metodos).forEach(function (k) { Agua[k] = metodos[k]; });
        Agua._nivel3 = { nivel: cal.nivel, info: function () { return { fotogramas: fotogramas, scroll: ultimoScroll, S: S, H: H, vasos: mundo.tramos.slice() }; } };
        gob.ignorar();
        // main.js vuelve a medir (mundo, logo) y pinta: el primer fotograma ya es del 3D
        if (Agua.pedirMedida) Agua.pedirMedida();
      }
    };
  }

  programar();
})();
