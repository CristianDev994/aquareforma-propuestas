/* =============================================================================
   agua.js — El fondo de la piscina en WebGL (elemento firma de la propuesta 1).
   NIVEL 1 del agua: WebGL1 sin librerías, instantáneo y sin red (móviles flojos, file://,
   WebGL por software y fotograma fijo). En los equipos que pueden, js/agua3d.js carga
   después el motor three.js y sustituye los métodos de este mismo window.Agua.
   Gresite, juntas, cáusticas de luz, ondas al tocar y brillo en la línea de agua.
   Todo procedural: no descarga texturas. Script clásico (funciona en file://).
   Lo controla main.js a través de window.Agua.
   Código propio. El azar es el hash entero «lowbias32» de Chris Wellons (dominio público,
   https://github.com/skeeto/hash-prospector), calculado en JS y leído de una textura (WebGL1 no
   tiene enteros). Las cáusticas salen de la óptica: el inverso del jacobiano de la refracción
   de la luz por las ondas de la superficie (sin código de terceros).
   ============================================================================= */
(function () {
  'use strict';

  var Agua = { ok: false };
  window.Agua = Agua;

  var lienzo = document.getElementById('agua-lienzo');
  if (!lienzo) return;

  var raiz = document.documentElement;
  var qs = new URLSearchParams(location.search);
  // ?calidad=alta (capturas) o ?calidad=baja. Con ?nivel o ?t (capturas deterministas) tampoco se adapta.
  var calidadFija = qs.get('calidad') || (qs.has('nivel') || qs.has('t') ? 'fija' : null);
  var esMovil = matchMedia('(max-width: 767px)').matches || matchMedia('(pointer: coarse)').matches;

  // ?nivel=0: la alternativa sin WebGL (fotograma fijo), para comprobarla
  if (qs.get('nivel') === '0') { raiz.classList.add('sin-webgl'); return; }

  var gl = null;
  try {
    var opciones = {
      alpha: false, antialias: false, depth: false, stencil: false,
      premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance'
    };
    gl = lienzo.getContext('webgl', opciones) || lienzo.getContext('experimental-webgl', opciones);
  } catch (e) { gl = null; }
  if (!gl) { raiz.classList.add('sin-webgl'); return; }

  var formatoAlto = gl.getShaderPrecisionFormat && gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
  var precision = formatoAlto && formatoAlto.precision > 0 ? 'highp' : 'mediump';

  var VERT = 'attribute vec2 aPos; void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }';

  var FRAG = `
precision ${precision} float;

uniform vec2  uRes;          // tamaño del lienzo en píxeles del dispositivo
uniform float uPx;           // píxeles del dispositivo por píxel CSS
uniform float uTiempo;       // segundos
uniform float uScrollSup;    // desplazamiento de la superficie (px CSS)
uniform float uScrollFondo;  // desplazamiento del fondo (paralaje, px CSS)
uniform float uProf;         // 0 = zona poco profunda (inicio) · 1 = lo más hondo (contacto)
uniform float uLuz;          // 0..1, el sol que "se enciende" al entrar
uniform float uTesela;       // tamaño de la tesela de gresite (px CSS)
uniform float uCalidad;      // 1 = dispersión cromática en las cáusticas
uniform vec4  uGotas[16];    // x, y (coordenadas de superficie), t0, fuerza
uniform vec4  uLogo;         // cx, cy (coordenadas del fondo), alto, opacidad
uniform sampler2D uLogoTex;  // el logo de la cabecera (SVG), cobertura por capas: R forma; G, B, A detalle
uniform vec4  uLogoVB;       // su viewBox (x, y, ancho, alto); alto 0: no se pudo leer (va el dibujado a mano)
uniform vec4  uLogoCaja;     // lo que cubre esa textura (unidades del SVG): origen y tamaño
uniform vec4  uLogoArriba;   // color de la forma arriba (rgb) y su y (unidades del SVG)
uniform vec4  uLogoAbajo;    // ídem abajo
uniform vec4  uLogoCapa[3];  // color y opacidad de cada capa de detalle
uniform vec4  uOrillas[4];   // y en pantalla, lado (+1 agua debajo / -1 agua encima), oleaje, semilla
uniform float uNumOrillas;
uniform sampler2D uAzar;     // 256 × 256 × 4 bytes de azar (lowbias32, ver arriba)
uniform vec2  uRuido;        // desplazamiento del tramado en la tabla de azar (cambia en cada fotograma)
uniform vec4  uOndas[10];    // ondas finas que enfocan la luz: kx, ky (rad/px), amplitud (px), fase (con t y scroll)
uniform float uFoco;         // distancia efectiva de enfoque D' = D (1 - 1/n), en px
uniform vec4  uFrente;       // la entrada: centro (px de la ventana), radio del frente (px), activa (0/1)

#define TAU 6.28318530718

// Azar por celda: 4 valores independientes en [0, 1)
vec4 azar4(vec2 celda) { return texture2D(uAzar, (mod(celda, 256.0) + 0.5) * (1.0 / 256.0)); }

// Ondas finas de la superficie (suma de senos con fases de la CPU): gradiente y hessiana analíticos
vec2 gradFinas(vec2 p) {
  vec2 g = vec2(0.0);
  for (int i = 0; i < 10; i++) {
    vec4 o = uOndas[i];
    g += o.z * cos(dot(o.xy, p) + o.w) * o.xy;
  }
  return g;
}
vec3 hessFinas(vec2 p) {     // (xx, xy, yy)
  vec3 h = vec3(0.0);
  for (int i = 0; i < 10; i++) {
    vec4 o = uOndas[i];
    h -= o.z * sin(dot(o.xy, p) + o.w) * vec3(o.x * o.x, o.x * o.y, o.y * o.y);
  }
  return h;
}

// La ola de las orillas: 4 copias iguales (js/main.js, que dibuja el SVG; este GLSL; el del 3D en
// js/agua3d/glsl.js, y js/agua3d/particulas.js). No cambiar una sin las demás.
float ola(float x, float t, float oleaje, float s) {
  return 5.0 * sin(x * 0.016535 + t * 1.1 + s)
       + 2.6 * sin(x * 0.041888 - t * 1.7 + s * 2.0)
       + oleaje * sin(x * 0.008976 + t * 2.2 + s * 3.0);
}

// Pendiente de la superficie: olas suaves + ondas de los toques.
// gg y hg: pendiente y hessiana (xx, xy, yy) solo de las ondas de los toques (para las cáusticas).
vec2 gradSuperficie(vec2 p, float t, out float cresta, out vec2 gg, out vec3 hg) {
  vec2 g = vec2(0.0);
  cresta = 0.0; gg = vec2(0.0); hg = vec3(0.0);
  vec2 d1 = vec2(0.9435, 0.3313);
  vec2 d2 = vec2(-0.4104, 0.9119);
  vec2 d3 = vec2(0.6644, -0.7474);
  float k1 = 0.01848; float k2 = 0.02992; float k3 = 0.04833;
  g += 6.0 * k1 * cos(k1 * dot(d1, p) + t * 0.9) * d1;
  g += 4.0 * k2 * cos(k2 * dot(d2, p) - t * 1.25) * d2;
  g += 2.0 * k3 * cos(k3 * dot(d3, p) + t * 1.7) * d3;
  for (int i = 0; i < 16; i++) {
    vec4 d = uGotas[i];
    if (d.w <= 0.0) continue;
    float edad = t - d.z;
    if (edad < 0.0 || edad > 6.0) continue;
    vec2 v = p - d.xy;
    float r = length(v) + 0.001;
    vec2 u = v / r;
    float frente = r - edad * 190.0;
    float s = 13.0 + edad * 22.0;
    float is2 = 1.0 / (s * s);
    float env = exp(-frente * frente * 0.5 * is2);
    float k = 0.0982;
    float amp = d.w * 11.0 * exp(-edad * 1.15) / (1.0 + r * 0.006);
    float sn = sin(k * frente), cs = cos(k * frente);
    float dh = amp * env * (k * cs - frente * is2 * sn);                                   // dh/dr
    float d2h = amp * env * ((frente * frente * is2 * is2 - is2 - k * k) * sn - 2.0 * frente * k * is2 * cs);   // d²h/dr²
    gg += dh * u;
    // Hessiana de un campo radial: h'' u uᵀ + (h'/r)(I − u uᵀ) (el radio con tope evita el centro)
    hg += d2h * vec3(u.x * u.x, u.x * u.y, u.y * u.y) + (dh / max(r, 8.0)) * vec3(1.0 - u.x * u.x, -u.x * u.y, 1.0 - u.y * u.y);
    cresta += amp * env * max(0.0, sn) * 0.045;   // la cresta concentra la luz
  }
  return g + gg;
}

// ----- Mosaico del logo en el fondo, por teselas: el SVG de la cabecera (textura uLogoTex) o, si no se
// pudo leer, el logo provisional dibujado a mano (gota + casa + olas: enGota, trazosCasa, olaLogo) -----
vec4 logoTex(vec2 q) { return texture2D(uLogoTex, (q - uLogoCaja.xy) / uLogoCaja.zw); }
float dSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a; vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}
float enGota(vec2 q) {
  if (q.y >= 80.0) return step(length(q - vec2(50.0, 80.0)), 44.0);
  if (q.y < 3.0) return 0.0;
  float w = 44.0 * pow((q.y - 3.0) / 77.0, 0.68);
  return step(abs(q.x - 50.0), w);
}
float trazosCasa(vec2 q) {
  float d = dSeg(q, vec2(27.0, 71.0), vec2(50.0, 51.0));
  d = min(d, dSeg(q, vec2(50.0, 51.0), vec2(73.0, 71.0)));
  d = min(d, dSeg(q, vec2(33.0, 66.0), vec2(33.0, 87.0)));
  d = min(d, dSeg(q, vec2(33.0, 87.0), vec2(67.0, 87.0)));
  d = min(d, dSeg(q, vec2(67.0, 87.0), vec2(67.0, 66.0)));
  d = min(d, dSeg(q, vec2(46.0, 87.0), vec2(46.0, 77.0)));
  d = min(d, dSeg(q, vec2(46.0, 77.0), vec2(54.0, 77.0)));
  d = min(d, dSeg(q, vec2(54.0, 77.0), vec2(54.0, 87.0)));
  return d;
}
float olaLogo(vec2 q, float y0) {
  return abs(q.y - (y0 - 4.5 * sin(3.14159 * (q.x + 4.0) / 25.0)));
}

void main() {
  vec2 css = gl_FragCoord.xy / uPx;
  vec2 res = uRes / uPx;
  vec2 pv = vec2(css.x, res.y - css.y);     // píxeles CSS de la ventana, origen arriba a la izquierda
  float t = uTiempo;
  float prof = clamp(uProf, 0.0, 1.0);

  // Superficie → refracción del fondo
  vec2 ps = pv + vec2(0.0, uScrollSup);
  float cresta;
  vec2 gGotas; vec3 hGotas;
  vec2 g = gradSuperficie(ps, t, cresta, gGotas, hGotas);
  vec2 desvio = g * (30.0 + 26.0 * prof);
  vec2 pf = pv + vec2(0.0, uScrollFondo) + desvio;

  // ----- Gresite -----
  float T = uTesela;
  vec2 tp = pf / T;
  vec2 celda = floor(tp);
  vec2 f = fract(tp);
  vec4 az = azar4(celda);
  float h1 = az.r;
  float h2 = az.g;
  vec3 cA = vec3(0.075, 0.505, 0.690);
  vec3 cB = vec3(0.120, 0.610, 0.770);
  vec3 cC = vec3(0.045, 0.385, 0.580);
  vec3 tesela = mix(cA, cB, h1 * h1);
  tesela = mix(tesela, cC, step(0.84, h2) * 0.85);
  tesela = mix(tesela, vec3(0.36, 0.80, 0.87), step(0.972, h1) * 0.75);

  if (uLogo.w > 0.0) {
    vec2 centro = (celda + 0.5) * T;
    bool svg = uLogoVB.w > 0.0;                          // el logo de la cabecera (si no, el dibujado a mano)
    vec4 vb = svg ? uLogoVB : vec4(0.0, 0.0, 100.0, 126.0);
    float esc = uLogo.z / vb.w;
    vec2 q = (centro - uLogo.xy) / esc + vb.xy + 0.5 * vb.zw;
    if (q.x > vb.x - 8.0 && q.x < vb.x + vb.z + 8.0 && q.y > vb.y - 8.0 && q.y < vb.y + vb.w + 8.0) {
      float paso = T / esc;
      float dentro, vecinas;
      vec3 cL = vec3(0.0);
      vec2 dx = vec2(paso, 0.0), dy = vec2(0.0, paso);
      if (svg) {
        dentro = step(0.5, logoTex(q).r);
        vecinas = step(0.5, logoTex(q + dx).r) + step(0.5, logoTex(q - dx).r) + step(0.5, logoTex(q + dy).r)
                + step(0.5, logoTex(q - dy).r) + step(0.5, logoTex(q + dx + dy).r) + step(0.5, logoTex(q - dx - dy).r)
                + step(0.5, logoTex(q + dx - dy).r) + step(0.5, logoTex(q - dx + dy).r);
        if (dentro > 0.5) {
          // Los trazos finos (de menos de una tesela) se engordan: una tesela es de una capa si la toca cerca
          // de su centro (9 muestras a ±0,37 teselas)
          vec3 det = vec3(0.0);
          for (int i = -1; i <= 1; i++) {
            for (int j = -1; j <= 1; j++) det = max(det, logoTex(q + vec2(float(i), float(j)) * (0.37 * paso)).gba);
          }
          cL = mix(uLogoArriba.rgb, uLogoAbajo.rgb, clamp((q.y - uLogoArriba.w) / (uLogoAbajo.w - uLogoArriba.w), 0.0, 1.0));
          if (det.x > 0.5) cL = mix(cL, uLogoCapa[0].rgb, uLogoCapa[0].a);
          if (det.y > 0.5) cL = mix(cL, uLogoCapa[1].rgb, uLogoCapa[1].a);
          if (det.z > 0.5) cL = mix(cL, uLogoCapa[2].rgb, uLogoCapa[2].a);
        }
      } else {
        dentro = enGota(q);
        vecinas = enGota(q + dx) + enGota(q - dx) + enGota(q + dy) + enGota(q - dy)
                + enGota(q + dx + dy) + enGota(q - dx - dy) + enGota(q + dx - dy) + enGota(q - dx + dy);
        if (dentro > 0.5) {
          vec3 cG = mix(vec3(0.33, 0.90, 0.95), vec3(0.08, 0.50, 0.70), clamp((q.y - 3.0) / 121.0, 0.0, 1.0));
          float umbral = max(3.0, paso * 0.74);
          vec3 cT = vec3(0.93, 0.985, 0.99);
          cL = cG;
          if (olaLogo(q, 111.0) < umbral) cL = mix(cG, cT, 0.6);
          if (trazosCasa(q) < umbral || olaLogo(q, 99.0) < umbral) cL = cT;
        }
      }
      // La entrada: cada tesela aparece cuando pasa el frente (con su retraso) y destella un momento
      float rev = 1.0;
      if (uFrente.w > 0.5) rev = smoothstep(0.0, 34.0, uFrente.z - 30.0 - length(centro - vec2(0.0, uScrollFondo) - uFrente.xy) - h2 * 110.0);
      if (dentro > 0.5) {
        cL *= 0.93 + 0.12 * h1;
        tesela = mix(tesela, cL * (1.0 + 2.2 * rev * (1.0 - rev)), uLogo.w * rev);
      } else if (vecinas > 0.5) {
        // la fila de contorno, clara (esmalte blanco algo azulado), como en el 3D
        tesela = mix(tesela, vec3(0.62, 0.80, 0.84), uLogo.w * 0.92 * rev);
      }
    }
  }

  vec2 e = min(f, 1.0 - f) * T;
  float de = min(e.x, e.y);
  float aa = 0.8 / uPx;
  float junta = 1.0 - smoothstep(0.85 - aa, 0.85 + aa, de);
  float bisel = smoothstep(0.0, 3.5, de);
  tesela *= 0.86 + 0.14 * bisel;
  tesela += 0.035 * (1.0 - smoothstep(0.0, 0.7, length(f - vec2(0.3, 0.3))));
  vec3 col = mix(tesela, vec3(0.64, 0.84, 0.88), junta);

  // ----- Luz -----
  // En la entrada, el sol sale tras el frente (el mismo que el del 3D) y la cresta enfoca un anillo de luz
  float luzF = uLuz, anilloF = 0.0;
  if (uFrente.w > 0.5) {
    float dF = length(pv - uFrente.xy);
    // (nada antes de que el frente empiece a abrirse, y su borde irregular: como trasFrente() del 3D)
    vec2 vF = pv - uFrente.xy;
    float aF = atan(vF.y, vF.x);
    float rF = uFrente.z * (1.0 + 0.07 * sin(5.0 * aF + 1.3) + 0.045 * sin(9.0 * aF - 0.7) + 0.03 * sin(14.0 * aF + 2.2));
    luzF = uFrente.z <= 0.0 ? uLuz : max(uLuz, (1.0 - smoothstep(rF - 20.0, rF + 50.0, dF)) * smoothstep(0.0, 60.0, uFrente.z));
    float xF = (dF - uFrente.z - 10.0) / 22.0;
    anilloF = exp(-xF * xF) * step(1.0, uFrente.z) * 260.0 / (uFrente.z + 260.0);
  }
  float luz = mix(0.32, 1.0, luzF);
  float pend = smoothstep(-0.2, 1.15, pv.y / res.y);

  float tc = t * 0.38;

  // Cáusticas: el sol que atraviesa la superficie se enfoca en el fondo. A cada punto del fondo le llega
  // la luz que entró por x = p + D'·∇h (una iteración de punto fijo de esa proyección) y su intensidad
  // es el inverso del jacobiano de la proyección, 1/|det(I − D'·H)|, con H la hessiana de la superficie.
  // Las ondas de los toques entran con un factor pequeño: así dejan anillos de luz al pasar.
  vec2 pl = pv + desvio;                               // fondo en coordenadas locales (las fases ya llevan el scroll)
  vec2 xs = pl + uFoco * (gradFinas(pl) + 0.12 * gGotas);
  vec3 H = hessFinas(xs) + 0.12 * hGotas;
  vec3 Dc = uFoco * (uCalidad > 0.5 ? vec3(0.955, 1.0, 1.045) : vec3(1.0));   // dispersión: el rojo enfoca menos
  vec3 det = (1.0 - Dc * H.x) * (1.0 - Dc * H.z) - Dc * Dc * H.y * H.y;
  float suave = 0.07 + 0.11 * prof;                    // más hondo, cáusticas más difusas
  vec3 nitida = inversesqrt(det * det + suave * suave); // celdas ≈ 0,5; filamentos, hasta 1/suave
  vec3 halo = inversesqrt(det * det + 0.49);            // el mismo enfoque, difuminado (tamaño del sol)
  vec3 m = mix(nitida, halo, 0.6);
  vec3 caus = 0.16 * m * m;
  caus = 2.0 * caus / (2.0 + caus);                     // los filamentos saturan suave

  col *= vec3(0.56, 0.86, 0.95);                       // el agua tiñe el fondo
  // Antes de que salga el sol (la entrada en espera), casi sin cáusticas: como el 3D, que puede tomar el
  // relevo en ese momento (el fundido apenas se nota)
  float ganancia = 0.85 * pow(1.0 - prof, 1.3) * (1.0 - 0.3 * pend) * mix(0.25, 1.0, luzF);   // más hondo, menos luz
  col += caus * vec3(0.78, 0.96, 1.0) * ganancia;

  float rayos = sin(dot(pf, vec2(0.0046, 0.0019)) + tc * 0.6 + sin(pf.y * 0.0021 + tc * 0.4) * 1.8);
  rayos = smoothstep(0.35, 1.0, rayos) * (1.0 - prof);
  col += vec3(0.10, 0.20, 0.22) * rayos * 0.32;
  col += vec3(0.55, 0.85, 0.92) * min(cresta, 0.6) * (1.0 - 0.6 * prof);
  col += vec3(0.62, 0.92, 1.0) * anilloF * 0.55;
  col *= luz;

  // Destellos del sol en la superficie
  vec3 n = normalize(vec3(-g * 1.3, 1.0));
  float spec = pow(max(dot(n, normalize(vec3(-0.12, 0.18, 1.0))), 0.0), 900.0);
  col += vec3(0.9, 1.0, 1.0) * spec * 0.55 * (1.0 - 0.7 * prof) * luz;

  // Profundidad: el agua se oscurece hacia el abismo
  vec3 abismo = vec3(0.020, 0.188, 0.290);
  float niebla = 0.10 + 0.16 * pend + 0.62 * prof;
  col = mix(col, abismo, clamp(niebla, 0.0, 0.93));

  // Línea de agua: brillo bajo la superficie y menisco
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uNumOrillas) break;
    vec4 o = uOrillas[i];
    float yW = o.x + ola(pv.x, t, o.z, o.w);
    float dy = (pv.y - yW) * o.y;
    if (dy > -3.0) {
      float dd = max(dy, 0.0);
      float banda = exp(-dd / 30.0);
      float rizo = 0.55 + 0.45 * sin(pv.x * 0.043 + t * 2.1 + o.w) * sin(pv.x * 0.011 - t * 1.3);
      col += vec3(0.60, 0.90, 0.98) * banda * rizo * (0.30 - 0.12 * prof);
      col = mix(col, abismo, 0.28 * exp(-dd / 3.0));
    }
  }

  vec2 vq = (pv / res - 0.5) * vec2(0.85, 1.15);
  col *= 1.0 - 0.62 * dot(vq, vq);
  col += (texture2D(uAzar, (gl_FragCoord.xy + uRuido) * (1.0 / 256.0)).b - 0.5) / 255.0;   // tramado
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

  // Con KHR_parallel_shader_compile el programa se compila fuera del hilo principal: con D3D11 (Chrome en
  // Windows) tardaba ~0,5 s y paraba la página justo al cargar. Mientras tanto el lienzo no pinta (se ve el
  // degradado del CSS); 'agua-lista' llega con el primer fotograma. El estado se pregunta al pintar.
  var paralelo = gl.getExtension('KHR_parallel_shader_compile');
  function compilar(tipo, fuente) {
    var s = gl.createShader(tipo);
    gl.shaderSource(s, fuente);
    gl.compileShader(s);
    return s;
  }

  // ---------- Azar propio ----------
  // Hash entero «lowbias32» de Chris Wellons (hash-prospector, dominio público). Llena una tabla de
  // 256 × 256 × 4 bytes que el shader lee por celda (WebGL1 no tiene operaciones con enteros).
  function lowbias32(x) {
    x ^= x >>> 16; x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15; x = Math.imul(x, 0x846ca68b);
    x ^= x >>> 16;
    return x >>> 0;
  }
  var azar01 = function (i) { return lowbias32(i) / 4294967296; };
  var tablaAzar = new Uint8Array(256 * 256 * 4);
  for (var ia = 0; ia < tablaAzar.length; ia++) tablaAzar[ia] = lowbias32(ia + 0x9e3779b9) >>> 24;

  // ---------- Ondas finas (las que enfocan la luz en el fondo) ----------
  // Longitudes de onda de 60 a 270 px (de 7 a 32 cm con la tesela de 2,5 cm ≈ 21 px), direcciones
  // repartidas con el ángulo áureo, amplitud ∝ λ^1,6 y la velocidad de las ondas de gravedad, frenada.
  var N_ONDAS = 10, PX_M = 1120, FOCO = 187.5;
  var espectro = [];
  for (var io = 0; io < N_ONDAS; io++) {
    var lam = Math.exp(Math.log(60) + Math.log(270 / 60) * ((io * 7) % N_ONDAS) / (N_ONDAS - 1));
    var ang = io * 2.39996 + (azar01(io * 3 + 11) - 0.5) * 0.6;
    var kk = 2 * Math.PI / lam;
    espectro.push({
      kx: kk * Math.cos(ang), ky: kk * Math.sin(ang),
      a: 1.008 * Math.pow(lam / 126, 1.6),
      w: 0.2 * Math.sqrt(9.81 * kk * PX_M),
      f: azar01(io * 3 + 12) * 2 * Math.PI
    });
  }
  var ondas = new Float32Array(N_ONDAS * 4);

  var prog, u = {}, buffer, texAzar, texLogo = null, sombreadores = [], programaListo = false;

  /* ---------- El logo del fondo, leído del SVG de la cabecera (.marca__gota) ----------
     Con las mismas reglas que el 3D (agua3d/logo.js): la forma es la primera pieza rellena y sin recortar
     (con su degradado vertical o su color); el resto, agrupado por color y opacidad en orden de pintado, son
     hasta 3 capas de detalle (las que sobren, en la última). Se respetan clip-path, grosor, remates, uniones
     y opacidad. La cobertura de cada una va a un canal (R forma; G, B, A detalle) de una textura de 1 px por
     unidad del SVG, rasterizada con Path2D. Así, al cambiar el logo de la cabecera cambia también el mosaico
     del nivel 1. Si no se puede (sin Path2D, sin piezas), el provisional dibujado a mano en el GLSL. */
  var datosLogo = (function () {
    var hecho = false, res = null;
    function colorCss(css) {   // 'rgb(…)' / '#rrggbb' → [r, g, b] (0..1, espacio de la pantalla), o null
      if (!css || css === 'none') return null;
      var m = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(css);
      if (m) return [m[1] / 255, m[2] / 255, m[3] / 255];
      m = /^#([0-9a-f]{6})$/i.exec(css.trim());
      if (m) { var v = parseInt(m[1], 16); return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; }
      return null;
    }
    function idUrl(css) { var m = /url\(\s*["']?#([^"')]+)["']?\s*\)/.exec(css || ''); return m ? m[1] : null; }
    function opacidad(el, svg) {
      var o = 1;
      for (var e = el; e && e !== svg.parentNode; e = e.parentNode) {
        if (e.nodeType !== 1) continue;
        var v = parseFloat(getComputedStyle(e).opacity);
        if (isFinite(v)) o *= v;
      }
      return o;
    }
    // Las formas que se leen (las mismas reglas que agua3d/logo.js): además de <path>, las básicas, con el
    // transform de cada pieza y de sus grupos (un SVG exportado de Illustrator o Inkscape suele traerlos)
    var FORMAS = 'path, circle, ellipse, rect, polygon, polyline, line';
    function trazado(el) {   // el «d» de cualquier forma, en sus propias unidades (sin su transform), o null
      var t = el.tagName.toLowerCase();
      var n = function (a) { var v = el[a] && el[a].baseVal; return v && typeof v.value === 'number' ? v.value : parseFloat(el.getAttribute(a)) || 0; };
      if (t === 'path') return el.getAttribute('d') || null;
      if (t === 'circle' || t === 'ellipse') {
        var cx = n('cx'), cy = n('cy'), rx = t === 'circle' ? n('r') : n('rx'), ry = t === 'circle' ? n('r') : n('ry');
        if (!(rx > 0 && ry > 0)) return null;
        return 'M' + (cx - rx) + ' ' + cy + 'A' + rx + ' ' + ry + ' 0 1 0 ' + (cx + rx) + ' ' + cy +
          'A' + rx + ' ' + ry + ' 0 1 0 ' + (cx - rx) + ' ' + cy + 'Z';
      }
      if (t === 'rect') {
        var x = n('x'), y = n('y'), w = n('width'), h = n('height');
        if (!(w > 0 && h > 0)) return null;
        var qx = el.hasAttribute('rx') ? n('rx') : n('ry'), qy = el.hasAttribute('ry') ? n('ry') : qx;
        qx = Math.min(qx, w / 2); qy = Math.min(qy, h / 2);
        if (!(qx > 0 && qy > 0)) return 'M' + x + ' ' + y + 'h' + w + 'v' + h + 'h' + (-w) + 'Z';
        return 'M' + (x + qx) + ' ' + y + 'h' + (w - 2 * qx) + 'a' + qx + ' ' + qy + ' 0 0 1 ' + qx + ' ' + qy + 'v' + (h - 2 * qy) +
          'a' + qx + ' ' + qy + ' 0 0 1 ' + (-qx) + ' ' + qy + 'h' + (2 * qx - w) + 'a' + qx + ' ' + qy + ' 0 0 1 ' + (-qx) + ' ' + (-qy) +
          'v' + (2 * qy - h) + 'a' + qx + ' ' + qy + ' 0 0 1 ' + qx + ' ' + (-qy) + 'Z';
      }
      if (t === 'line') return 'M' + n('x1') + ' ' + n('y1') + 'L' + n('x2') + ' ' + n('y2');
      if (t === 'polygon' || t === 'polyline') {
        var v = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number).filter(isFinite);
        if (v.length < 4) return null;
        var d = 'M' + v[0] + ' ' + v[1];
        for (var i = 2; i + 1 < v.length; i += 2) d += 'L' + v[i] + ' ' + v[i + 1];
        return t === 'polygon' ? d + 'Z' : d;
      }
      return null;
    }
    function matriz(el, hasta) {   // de las unidades de la pieza a las de «hasta» (su transform y los de sus grupos)
      if (typeof DOMMatrix === 'undefined') return undefined;
      var m = new DOMMatrix();
      for (var e = el; e && e !== hasta && e.nodeType === 1; e = e.parentNode) {
        var t = e.transform && e.transform.baseVal && e.transform.baseVal.consolidate();
        if (t) { var q = t.matrix; m = new DOMMatrix([q.a, q.b, q.c, q.d, q.e, q.f]).multiply(m); }
      }
      return m;
    }
    function recorte(el, svg) {   // [{ d, m }] del clipPath (de la propia pieza o de un grupo que la contenga)
      for (var e = el; e && e !== svg.parentNode; e = e.parentNode) {
        if (e.nodeType !== 1) continue;
        var id = idUrl(e.getAttribute('clip-path') || getComputedStyle(e).clipPath);
        var cp = id && document.getElementById(id);
        if (!cp) continue;
        var me = matriz(e, svg);
        var ds = [].slice.call(cp.querySelectorAll(FORMAS)).map(function (p) {
          var mp = matriz(p, cp);
          return { d: trazado(p), m: me && mp ? me.multiply(mp) : undefined };
        }).filter(function (x) { return x.d; });
        if (ds.length) return ds;
      }
      return null;
    }
    function degradado(id, pieza, m) {   // { arriba, abajo, y0, y1 } de un linearGradient (vertical), en el viewBox
      var g = document.getElementById(id);
      var stops = g ? [].slice.call(g.querySelectorAll('stop')) : [];
      if (!stops.length) return null;
      var col = function (s) { return colorCss(getComputedStyle(s).stopColor || s.getAttribute('stop-color')); };
      var a = col(stops[0]) || [0.17, 0.76, 0.83], b = col(stops[stops.length - 1]) || a;
      var num = function (n, def) { var v = g.getAttribute(n); return v == null ? def : /%\s*$/.test(v) ? parseFloat(v) / 100 : parseFloat(v); };
      var y0 = num('y1', 0), y1 = num('y2', 0), x0 = 0;
      if (g.getAttribute('gradientUnits') !== 'userSpaceOnUse') {
        var bb = { x: 0, y: 0, width: 1, height: 1 };
        try { bb = pieza.getBBox(); } catch (e) { /* sin caja */ }
        y0 = bb.y + y0 * bb.height; y1 = bb.y + y1 * bb.height; x0 = bb.x + bb.width / 2;
      }
      if (m) { y0 = m.transformPoint({ x: x0, y: y0 }).y; y1 = m.transformPoint({ x: x0, y: y1 }).y; }
      if (Math.abs(y1 - y0) < 1e-3) y1 = y0 + 1;
      return { arriba: a, abajo: b, y0: y0, y1: y1 };
    }
    // Bajo el agua, el esmalte algo más claro que el color de la pantalla (como el provisional a mano)
    function esmalte(c, k) {
      var v = c.map(function (x) { return x * k + 0.02; }), m = Math.max(v[0], v[1], v[2]);
      return m > 0.95 ? v.map(function (x) { return x * 0.95 / m; }) : v;
    }
    function leer() {
      var svg = document.querySelector('#cabecera .marca__gota') || document.querySelector('.marca__gota');
      if (!svg || typeof Path2D === 'undefined') return null;
      var vbA = svg.viewBox && svg.viewBox.baseVal;
      var vb = vbA && vbA.width ? [vbA.x, vbA.y, vbA.width, vbA.height] : [0, 0, 100, 126];
      var piezas = [].slice.call(svg.querySelectorAll(FORMAS)).filter(function (p) {
        return !p.closest('defs, clipPath, mask, symbol, pattern') && trazado(p);
      });
      var forma = null, capas = [];
      piezas.forEach(function (p) {
        var cs = getComputedStyle(p), op = opacidad(p, svg), clip = recorte(p, svg), m = matriz(p, svg);
        var esc = m ? Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1 : 1;   // el grosor, con el transform
        var relleno = cs.fill && cs.fill !== 'none' ? cs.fill : null;
        var trazo = cs.stroke && cs.stroke !== 'none' && parseFloat(cs.strokeWidth) > 0 ? cs.stroke : null;
        var dib = { d: trazado(p), m: m, clip: clip, relleno: !!relleno, trazo: !!trazo, grosor: (parseFloat(cs.strokeWidth) || 1) * esc,
          remate: cs.strokeLinecap || 'butt', union: cs.strokeLinejoin || 'miter' };
        if (relleno && !clip && !forma) {
          var id = idUrl(relleno), g = id ? degradado(id, p, m) : null, c = g ? null : colorCss(relleno) || [0.04, 0.37, 0.55];
          forma = { dibujos: [{ d: dib.d, m: m, relleno: true }], col: g || { arriba: c, abajo: c, y0: vb[1], y1: vb[1] + vb[3] } };
          if (trazo && colorCss(trazo)) {
            capas.push({ clave: trazo + '|' + op.toFixed(3), color: colorCss(trazo), opacidad: op,
              dibujos: [{ d: dib.d, m: m, trazo: true, grosor: dib.grosor, remate: dib.remate, union: dib.union }] });
          }
          return;
        }
        var css = trazo || relleno, clave = css + '|' + op.toFixed(3), capa = null;
        capas.forEach(function (c) { if (c.clave === clave) capa = c; });
        if (!capa) {
          if (capas.length >= 3) capa = capas[capas.length - 1];
          else { capa = { clave: clave, color: colorCss(css) || [1, 1, 1], opacidad: op, dibujos: [] }; capas.push(capa); }
        }
        capa.dibujos.push(dib);
      });
      if (!forma) return null;
      var M = 8, W = Math.ceil(vb[2] + 2 * M), H = Math.ceil(vb[3] + 2 * M);
      var lienzo = document.createElement('canvas');
      lienzo.width = W; lienzo.height = H;
      var ctx = lienzo.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      var datos = new Uint8Array(W * H * 4);
      [forma.dibujos].concat(capas.map(function (c) { return c.dibujos; })).forEach(function (dibujos, k) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, W, H);
        ctx.setTransform(1, 0, 0, 1, M - vb[0], M - vb[1]);
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff';
        dibujos.forEach(function (d) {
          var camino = new Path2D();
          camino.addPath(new Path2D(d.d), d.m);
          ctx.save();
          if (d.clip) { var c = new Path2D(); d.clip.forEach(function (x) { c.addPath(new Path2D(x.d), x.m); }); ctx.clip(c); }
          if (d.relleno) ctx.fill(camino);
          if (d.trazo) { ctx.lineWidth = d.grosor; ctx.lineCap = d.remate; ctx.lineJoin = d.union; ctx.stroke(camino); }
          ctx.restore();
        });
        var px = ctx.getImageData(0, 0, W, H).data;
        for (var i = 0; i < W * H; i++) datos[i * 4 + k] = px[i * 4 + 3];
      });
      var capasU = new Float32Array(12);
      capas.forEach(function (c, i) { var e = esmalte(c.color, 1); capasU.set([e[0], e[1], e[2], c.opacidad], i * 4); });
      // El cuerpo, en el azul hondo del propio logo (como el 3D, agua3d/logo.js): se lee por contraste con el
      // gresite, con una fila clara de contorno (abajo); así el relevo al 3D no cambia el logo
      var mezcla = function (a, b, t) { return a.map(function (x, i) { return x + (b[i] - x) * t; }); };
      var ar = esmalte(mezcla(forma.col.arriba, forma.col.abajo, 0.9), 0.6), ab = esmalte(forma.col.abajo, 0.5);
      return { w: W, h: H, datos: datos, vb: new Float32Array(vb), caja: new Float32Array([vb[0] - M, vb[1] - M, W, H]),
        arriba: new Float32Array([ar[0], ar[1], ar[2], forma.col.y0]), abajo: new Float32Array([ab[0], ab[1], ab[2], forma.col.y1]),
        capas: capasU };
    }
    return function () {
      if (!hecho) { hecho = true; try { res = leer(); } catch (e) { res = null; } }
      return res;
    };
  })();
  /* enSegundoPlano: no espera a la compilación (programaPreparado() la remata al pintar) */
  function preparar(enSegundoPlano) {
    programaListo = false;
    prog = gl.createProgram();
    sombreadores = [compilar(gl.VERTEX_SHADER, VERT), compilar(gl.FRAGMENT_SHADER, FRAG)];
    gl.attachShader(prog, sombreadores[0]);
    gl.attachShader(prog, sombreadores[1]);
    gl.bindAttribLocation(prog, 0, 'aPos');
    gl.linkProgram(prog);
    if (!(enSegundoPlano && paralelo)) rematar();
  }
  function rematar() {
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      sombreadores.forEach(function (s) {
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(s));
      });
      throw new Error('Programa: ' + gl.getProgramInfoLog(prog));
    }
    gl.useProgram(prog);
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    ['uRes', 'uPx', 'uTiempo', 'uScrollSup', 'uScrollFondo', 'uProf', 'uLuz', 'uTesela', 'uCalidad',
      'uGotas', 'uLogo', 'uOrillas', 'uNumOrillas', 'uAzar', 'uRuido', 'uOndas', 'uFoco', 'uFrente',
      'uLogoTex', 'uLogoVB', 'uLogoCaja', 'uLogoArriba', 'uLogoAbajo', 'uLogoCapa'].forEach(function (n) {
      u[n] = gl.getUniformLocation(prog, n);
    });
    texAzar = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texAzar);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, tablaAzar);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.uniform1i(u.uAzar, 0);
    // El logo de la cabecera, en la unidad 1 (si no se pudo leer, uLogoVB.w = 0: el dibujado a mano)
    var L = datosLogo();
    // (con ?debug, avisa si el SVG de la cabecera no se pudo leer: el mosaico usa entonces el provisional a mano)
    if (!L && /[?&]debug/.test(location.search)) console.info('[agua] logo: sin silueta legible en el SVG de la cabecera; el mosaico usa el provisional dibujado a mano');
    gl.uniform4f(u.uLogoVB, 0, 0, 0, 0);
    if (L) {
      texLogo = gl.createTexture();
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, texLogo);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, L.w, L.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, L.datos);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(u.uLogoTex, 1);
      gl.uniform4fv(u.uLogoVB, L.vb);
      gl.uniform4fv(u.uLogoCaja, L.caja);
      gl.uniform4fv(u.uLogoArriba, L.arriba);
      gl.uniform4fv(u.uLogoAbajo, L.abajo);
      gl.uniform4fv(u.uLogoCapa, L.capas);
    }
    programaListo = true;
  }
  // ¿Se puede pintar ya? Al acabar la compilación en segundo plano se remata el programa y se le dan el
  // tamaño, las gotas y el logo que hayan llegado mientras
  function programaPreparado() {
    if (programaListo) return true;
    if (paralelo && !gl.getProgramParameter(prog, paralelo.COMPLETION_STATUS_KHR)) return false;
    try {
      rematar();
      redimensionar(true);
      gotasSucias = true;
      ponerLogo(logo[0], logo[1], logo[2], logo[3]);
      return true;
    } catch (err) {
      Agua.ok = false;
      raiz.classList.add('sin-webgl');
      if (window.console) console.warn('Agua: sin WebGL, se usa la imagen fija.', err && err.message);
      return false;
    }
  }

  try { preparar(true); } catch (err) {
    raiz.classList.add('sin-webgl');
    if (window.console) console.warn('Agua: sin WebGL, se usa la imagen fija.', err && err.message);
    return;
  }

  // ---------- Estado ----------
  var PARALAJE = 0.6;              // el fondo se mueve más despacio que el contenido: parece más hondo
  var MAX_GOTAS = 16;
  var SUAVES = 12;                 // 0..11: estela del puntero · 12..15: toques e impactos (no se pisan)
  var gotas = new Float32Array(MAX_GOTAS * 4);
  var gotaSig = 0, fuerteSig = 0;
  var gotasSucias = true;
  var logo = [0, 0, 0, 0];
  var orillas = new Float32Array(16);
  var ratioMax = esMovil ? 1.25 : 1.5;
  var escala = calidadFija === 'baja' ? 0.6 : 1;
  var dispersion = !esMovil && calidadFija !== 'baja';   // cáusticas con arcoíris (3 pasadas más)
  var escalaMin = 0.5;
  var cssW = 0, cssH = 0;
  var ultimoScroll = 0;
  var tiempos = [];
  var ultimoT = 0;
  var envoltura = precision === 'highp' ? 3600 : 300;

  // ?t=7.3 congela el tiempo (capturas deterministas; main.js hace lo mismo con las orillas)
  var tUrl = parseFloat(qs.get('t'));
  var tCongelado = isFinite(tUrl) ? tUrl : (qs.has('congelar') || qs.has('intro') ? 7.3 : null);   // ?intro= (main.js) también lo congela
  function ahora() { return tCongelado !== null ? tCongelado : (performance.now() / 1000) % envoltura; }
  Agua.ahora = ahora;

  function redimensionar(forzar) {
    if (!programaListo) { tamanoSucio = true; return false; }
    var w = lienzo.clientWidth || window.innerWidth;
    var h = lienzo.clientHeight || window.innerHeight;
    var ratio = Math.min(window.devicePixelRatio || 1, ratioMax) * escala;
    var W = Math.max(1, Math.round(w * ratio));
    var H = Math.max(1, Math.round(h * ratio));
    if (!forzar && W === lienzo.width && H === lienzo.height) return false;
    cssW = w; cssH = h;
    lienzo.width = W; lienzo.height = H;
    gl.viewport(0, 0, W, H);
    gl.uniform2f(u.uRes, W, H);
    gl.uniform1f(u.uPx, W / w);
    // La tesela como se ve en el 3D a 1 m (2,5 cm con su escala, px por metro = 0,75 del ancho entre 700 y
    // 1100, y un 70 % por la distancia): 19 px a 1440 y 12 px a 390, para que el relevo no cambie el mosaico
    gl.uniform1f(u.uTesela, 0.0175 * Math.max(700, Math.min(1100, 0.75 * w)));
    gl.uniform1f(u.uCalidad, dispersion ? 1 : 0);
    return true;
  }
  Agua.redimensionar = function () { return redimensionar(false); };

  /** Gota en coordenadas de la ventana (px CSS). fuerza ~0.1 (rozar) … 1.5 (impacto).
      t0 (opcional, para capturas con el tiempo congelado): instante del impacto. */
  Agua.gota = function (x, y, fuerza, t0) {
    fuerza = fuerza || 0.6;
    var ranura;
    if (fuerza >= 0.6) { ranura = SUAVES + fuerteSig; fuerteSig = (fuerteSig + 1) % (MAX_GOTAS - SUAVES); }
    else { ranura = gotaSig; gotaSig = (gotaSig + 1) % SUAVES; }
    var i = ranura * 4;
    gotas[i] = x; gotas[i + 1] = y + ultimoScroll; gotas[i + 2] = t0 != null ? t0 : ahora(); gotas[i + 3] = fuerza;
    gotasSucias = true;
  };

  /** Influencia de las ondas en un punto (para que main.js "refracte" el titular). */
  Agua.ondaEn = function (x, y) {
    var t = ahora(), total = 0;
    for (var k = 0; k < MAX_GOTAS; k++) {
      var j = k * 4; if (gotas[j + 3] <= 0) continue;
      var edad = t - gotas[j + 2]; if (edad < 0 || edad > 4) continue;
      var r = Math.hypot(x - gotas[j], (y + ultimoScroll) - gotas[j + 1]);
      var frente = r - edad * 190;
      total += gotas[j + 3] * Math.exp(-edad * 1.05) * Math.exp(-(frente * frente) / (2 * 90 * 90));
    }
    return total;
  };

  /** Mosaico del logo: centro (x en ventana, y en página), alto en px, opacidad. El fondo va más despacio
      que la página (PARALAJE): si el hueco del logo queda por debajo de la mitad de la ventana (en el
      móvil), el logo sale algo más arriba (d0) para pasar por el hueco a medio camino y no quedar
      lejos de él ni al empezar ni al centrarlo. El motor 3D usa el mismo d0 (agua3d/motor.js). */
  var reducidoLogo = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function ponerLogo(cx, cyPagina, alto, opacidad) {
    logo = [cx, cyPagina, alto, opacidad];
    if (!programaListo) return;
    var d0 = reducidoLogo.matches ? 0 : 0.2 * Math.max(0, cyPagina - window.innerHeight / 2);
    gl.uniform4f(u.uLogo, cx, cyPagina - d0, alto, opacidad);
  }
  Agua.logo = ponerLogo;

  /**
   * Pinta un fotograma.
   * e = { t, scrollY, scrollFondo?, prof, luz, intro?: { t, x, y, r } (el frente de la entrada), orillas: [[yPantalla, lado, oleaje, semilla], …] }
   * scrollFondo: si se pasa, fija el desplazamiento del fondo (movimiento reducido: sin paralaje).
   */
  // El lienzo solo se mide cuando cambia de tamaño. Leer clientWidth en cada fotograma forzaba un
  // reflow síncrono, porque main.js acaba de tocar las líneas de agua (SVG) justo antes.
  var tamanoSucio = true;
  var marcarTamano = function () { tamanoSucio = true; };
  if ('ResizeObserver' in window) new ResizeObserver(marcarTamano).observe(lienzo);
  window.addEventListener('resize', marcarTamano);

  var cuentaFotogramas = 0;
  Agua.frame = function (e) {
    if (!Agua.ok || !programaPreparado()) return;
    if (tamanoSucio) { tamanoSucio = false; redimensionar(false); }
    var t = e.t != null ? e.t : ahora();
    ultimoScroll = e.scrollY || 0;
    var sf = e.scrollFondo != null ? e.scrollFondo : ultimoScroll * PARALAJE;
    var prof = e.prof || 0;
    gl.uniform1f(u.uTiempo, t);
    gl.uniform1f(u.uScrollSup, ultimoScroll);
    gl.uniform1f(u.uScrollFondo, sf);
    gl.uniform1f(u.uProf, prof);
    // Fases de las ondas finas en la CPU (doble precisión): el shader solo ve coordenadas pequeñas
    for (var io = 0; io < N_ONDAS; io++) {
      var o = espectro[io], j = io * 4;
      ondas[j] = o.kx; ondas[j + 1] = o.ky; ondas[j + 2] = o.a;
      ondas[j + 3] = (o.f - o.w * t + o.ky * sf) % (2 * Math.PI);
    }
    gl.uniform4fv(u.uOndas, ondas);
    gl.uniform1f(u.uFoco, FOCO * (1 + 0.25 * prof));
    cuentaFotogramas++;
    gl.uniform2f(u.uRuido, (cuentaFotogramas * 97) % 256, (cuentaFotogramas * 61) % 256);
    gl.uniform1f(u.uLuz, e.luz == null ? 1 : e.luz);
    var fi = e.intro;
    if (fi && isFinite(fi.r)) gl.uniform4f(u.uFrente, fi.x, fi.y, Math.max(0, fi.r), 1);
    else gl.uniform4f(u.uFrente, 0, 0, 0, 0);
    if (gotasSucias) { gl.uniform4fv(u.uGotas, gotas); gotasSucias = false; }
    var n = Math.min(4, (e.orillas || []).length);
    for (var i = 0; i < 16; i++) orillas[i] = 0;
    for (var k = 0; k < n; k++) {
      var o = e.orillas[k];
      orillas[k * 4] = o[0]; orillas[k * 4 + 1] = o[1]; orillas[k * 4 + 2] = o[2]; orillas[k * 4 + 3] = o[3];
    }
    gl.uniform4fv(u.uOrillas, orillas);
    gl.uniform1f(u.uNumOrillas, n);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!lienzo.classList.contains('lista')) {
      lienzo.classList.add('lista');
      raiz.classList.add('agua-lista');
    }
    // Los fotogramas de reposo (main.js pinta a 30 fps cuando no pasa nada) no cuentan: no son lentos
    if (e.medir && !calidadFija) { if (e.reposo) ultimoT = 0; else adaptarResolucion(e.ahoraMs); }
  };

  // Resolución dinámica: si el equipo va justo, bajamos un poco la resolución del agua.
  // Los huecos largos (pestaña oculta, agua fuera de pantalla) ya reinician la medida desde main.js,
  // así que aquí un fotograma lento es lento de verdad y cuenta (antes se descartaban los > 250 ms
  // y un equipo que iba a 3-4 fps nunca bajaba la resolución).
  function adaptarResolucion(ms) {
    if (ultimoT) {
      var dt = ms - ultimoT;
      if (dt > 0 && dt < 1500) tiempos.push(dt);
    }
    ultimoT = ms;
    var n = tiempos.length;
    if (n < 8) return;
    var orden = tiempos.slice().sort(function (a, b) { return a - b; });
    var mediana = orden[Math.floor(n / 2)];
    if (n < 40 && mediana < 50) return;        // si va muy justo (< 20 fps) decidimos con 8 muestras
    tiempos.length = 0;
    if (mediana > 21 && dispersion) {
      dispersion = false;                      // primero quitamos el arcoíris, que es lo más caro
      gl.uniform1f(u.uCalidad, 0);
    } else if (mediana > 21 && escala > escalaMin) {
      escala = Math.max(escalaMin, escala * (mediana > 45 ? 0.7 : 0.82));
      redimensionar(true);
    } else if (mediana < 12.5 && escala < 1) {
      escala = Math.min(1, escala * 1.1);
      redimensionar(true);
    }
  }
  Agua.reiniciarMedida = function () { ultimoT = 0; tiempos.length = 0; };

  /** Captura un fotograma como imagen (para la versión fija). */
  Agua.captura = function (e, tipo, calidad) {
    Agua.frame(e);
    return lienzo.toDataURL(tipo || 'image/jpeg', calidad || 0.86);
  };

  /** El mundo de la piscina (tramos y profundidades): solo lo usa el motor 3D (agua3d.js). */
  Agua.mundo = function () {};

  /* Lo que el motor 3D necesita para tomar el relevo sin saltos: las gotas vivas, el logo y el contexto
     (para liberarlo cuando termine el fundido) y, si el gobernador del 3D llega al final (el equipo no
     puede ni con lo mínimo), recuperar este nivel: el contexto se pidió perder con la extensión, así
     que se puede pedir de vuelta (restoreContext) y se rehace el programa. */
  var perder = null, alRecuperar = null, avisada = false;   // avisada: ya llegó el aviso de la pérdida
  // El navegador solo deja pedir el contexto de vuelta después de despachar ese aviso (con preventDefault)
  function pedirVuelta() {
    setTimeout(function () {
      try { perder.restoreContext(); } catch (err) { var f = alRecuperar; alRecuperar = null; if (f) f(false); }
    }, 0);
  }
  Agua._nivel1 = {
    lienzo: lienzo, gl: gl,
    estado: function () { return { gotas: gotas, gotaSig: gotaSig, fuerteSig: fuerteSig, logo: logo.slice() }; },
    soltar: function () {       // libera el contexto WebGL1 (el 3D ya ha tomado el relevo)
      relevado = true;
      perder = perder || gl.getExtension('WEBGL_lose_context');   // con el contexto perdido ya no se puede pedir
      if (perder && !gl.isContextLost()) perder.loseContext();
    },
    /** Vuelve a pintar este nivel (el 3D se retira). listo(ok) cuando el contexto está de vuelta. */
    recuperar: function (listo) {
      if (!perder || !gl.isContextLost()) { listo(!gl.isContextLost()); return; }
      alRecuperar = listo;
      if (avisada) pedirVuelta();   // si no, en cuanto llegue el aviso de la pérdida
    }
  };
  var relevado = false;

  lienzo.addEventListener('webglcontextlost', function (ev) {
    ev.preventDefault();
    avisada = true;
    if (relevado) {             // pérdida provocada al dar el relevo al 3D: no es un fallo
      if (alRecuperar) pedirVuelta();
      return;
    }
    Agua.ok = false;
    raiz.classList.add('sin-webgl');
  });
  lienzo.addEventListener('webglcontextrestored', function () {
    avisada = false;
    relevado = false;
    var ok = false;
    try {
      preparar(false);
      redimensionar(true);
      gotasSucias = true;
      ponerLogo(logo[0], logo[1], logo[2], logo[3]);
      Agua.ok = true;
      raiz.classList.remove('sin-webgl');
      ok = true;
    } catch (err) { /* se queda la imagen fija */ }
    if (alRecuperar) { var f = alRecuperar; alRecuperar = null; f(ok); }
  });

  if (programaListo) { redimensionar(true); gl.uniform4f(u.uLogo, 0, 0, 0, 0); }
  Agua.ok = true;
})();
