/* =============================================================================
   agua.js — El fondo de la piscina en WebGL (elemento firma de la propuesta 1).
   Gresite, juntas, cáusticas de luz, ondas al tocar y brillo en la línea de agua.
   Todo procedural: no descarga texturas. Script clásico (funciona en file://).
   Lo controla main.js a través de window.Agua.
   ============================================================================= */
(function () {
  'use strict';

  var Agua = { ok: false };
  window.Agua = Agua;

  var lienzo = document.getElementById('agua-lienzo');
  if (!lienzo) return;

  var raiz = document.documentElement;
  var qs = new URLSearchParams(location.search);
  var calidadFija = qs.get('calidad'); // ?calidad=alta (capturas) o ?calidad=baja
  var esMovil = matchMedia('(max-width: 767px)').matches || matchMedia('(pointer: coarse)').matches;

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
uniform vec4  uOrillas[4];   // y en pantalla, lado (+1 agua debajo / -1 agua encima), oleaje, semilla
uniform float uNumOrillas;

#define TAU 6.28318530718

float hash(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

// Red de cáusticas (iteración clásica de "tileable water caustic").
float caustica(vec2 uv, float t) {
  vec2 p = mod(uv * TAU, TAU) - 250.0;
  vec2 i = p;
  float c = 1.0;
  float inten = 0.005;
  for (int n = 0; n < 5; n++) {
    float tt = t * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
  }
  c /= 5.0;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 8.0);
}

// Misma ola que dibuja main.js en las orillas (SVG).
float ola(float x, float t, float oleaje, float s) {
  return 5.0 * sin(x * 0.016535 + t * 1.1 + s)
       + 2.6 * sin(x * 0.041888 - t * 1.7 + s * 2.0)
       + oleaje * sin(x * 0.008976 + t * 2.2 + s * 3.0);
}

// Pendiente de la superficie: olas suaves + ondas de los toques.
vec2 gradSuperficie(vec2 p, float t, out float cresta) {
  vec2 g = vec2(0.0);
  cresta = 0.0;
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
    float frente = r - edad * 190.0;
    float s = 13.0 + edad * 22.0;
    float env = exp(-frente * frente / (2.0 * s * s));
    float k = 0.0982;
    float amp = d.w * 11.0 * exp(-edad * 1.15) / (1.0 + r * 0.006);
    float dh = amp * env * (k * cos(k * frente) - frente / (s * s) * sin(k * frente));
    g += dh * v / r;
    cresta += amp * env * max(0.0, sin(k * frente)) * 0.045;   // la cresta concentra la luz
  }
  return g;
}

// ----- Mosaico del logo en el fondo (gota + casa + olas), por teselas -----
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
  vec2 g = gradSuperficie(ps, t, cresta);
  vec2 pf = pv + vec2(0.0, uScrollFondo) + g * (30.0 + 26.0 * prof);

  // ----- Gresite -----
  float T = uTesela;
  vec2 tp = pf / T;
  vec2 celda = floor(tp);
  vec2 f = fract(tp);
  float h1 = hash(celda);
  float h2 = hash(celda + 19.7);
  vec3 cA = vec3(0.075, 0.505, 0.690);
  vec3 cB = vec3(0.120, 0.610, 0.770);
  vec3 cC = vec3(0.045, 0.385, 0.580);
  vec3 tesela = mix(cA, cB, h1 * h1);
  tesela = mix(tesela, cC, step(0.84, h2) * 0.85);
  tesela = mix(tesela, vec3(0.36, 0.80, 0.87), step(0.972, h1) * 0.75);

  if (uLogo.w > 0.0) {
    vec2 centro = (celda + 0.5) * T;
    float esc = uLogo.z / 126.0;
    vec2 q = (centro - uLogo.xy) / esc + vec2(50.0, 63.0);
    if (q.x > -8.0 && q.x < 108.0 && q.y > -8.0 && q.y < 134.0) {
      float paso = T / esc;
      float dentro = enGota(q);
      float vecinas = enGota(q + vec2(paso, 0.0)) + enGota(q - vec2(paso, 0.0))
                    + enGota(q + vec2(0.0, paso)) + enGota(q - vec2(0.0, paso))
                    + enGota(q + vec2(paso, paso)) + enGota(q - vec2(paso, paso))
                    + enGota(q + vec2(paso, -paso)) + enGota(q - vec2(paso, -paso));
      if (dentro > 0.5) {
        vec3 cG = mix(vec3(0.33, 0.90, 0.95), vec3(0.08, 0.50, 0.70), clamp((q.y - 3.0) / 121.0, 0.0, 1.0));
        float umbral = max(3.0, paso * 0.74);
        vec3 cT = vec3(0.93, 0.985, 0.99);
        vec3 cL = cG;
        if (olaLogo(q, 111.0) < umbral) cL = mix(cG, cT, 0.6);
        if (trazosCasa(q) < umbral || olaLogo(q, 99.0) < umbral) cL = cT;
        cL *= 0.93 + 0.12 * h1;
        tesela = mix(tesela, cL, uLogo.w);
      } else if (vecinas > 0.5) {
        tesela = mix(tesela, vec3(0.025, 0.21, 0.35), uLogo.w * 0.92);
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
  float luz = mix(0.32, 1.0, uLuz);
  float pend = smoothstep(-0.2, 1.15, pv.y / res.y);

  float tc = t * 0.38;
  vec2 uv1 = pf / 440.0;
  vec3 ca;
  if (uCalidad > 0.5) {
    float o = 0.0045;
    ca = vec3(caustica(uv1 + vec2(o, o * 0.5), tc), caustica(uv1, tc), caustica(uv1 - vec2(o, o * 0.5), tc));
  } else {
    ca = vec3(caustica(uv1, tc));
  }
  vec2 uv2 = mat2(0.8, -0.6, 0.6, 0.8) * pf / 320.0 + vec2(0.31, 0.17);
  float c2 = caustica(uv2, tc * 0.83 + 5.0);
  vec3 caus = ca * 0.78 + c2 * 0.42;
  caus = min(caus * caus * 1.3 + caus * 0.32, vec3(2.0));   // realza los filamentos de luz

  col *= vec3(0.56, 0.86, 0.95);                       // el agua tiñe el fondo
  float ganancia = 0.85 * pow(1.0 - prof, 1.3) * (1.0 - 0.3 * pend);   // más hondo, menos luz
  col += caus * vec3(0.78, 0.96, 1.0) * ganancia;

  float rayos = sin(dot(pf, vec2(0.0046, 0.0019)) + tc * 0.6 + sin(pf.y * 0.0021 + tc * 0.4) * 1.8);
  rayos = smoothstep(0.35, 1.0, rayos) * (1.0 - prof);
  col += vec3(0.10, 0.20, 0.22) * rayos * 0.32;
  col += vec3(0.55, 0.85, 0.92) * min(cresta, 0.6) * (1.0 - 0.6 * prof);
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
  col += (hash(gl_FragCoord.xy + fract(t * 7.0)) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

  function compilar(tipo, fuente) {
    var s = gl.createShader(tipo);
    gl.shaderSource(s, fuente);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error('Shader: ' + log);
    }
    return s;
  }

  var prog, u = {}, buffer;
  function preparar() {
    prog = gl.createProgram();
    gl.attachShader(prog, compilar(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compilar(gl.FRAGMENT_SHADER, FRAG));
    gl.bindAttribLocation(prog, 0, 'aPos');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('Programa: ' + gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    ['uRes', 'uPx', 'uTiempo', 'uScrollSup', 'uScrollFondo', 'uProf', 'uLuz', 'uTesela', 'uCalidad',
      'uGotas', 'uLogo', 'uOrillas', 'uNumOrillas'].forEach(function (n) {
      u[n] = gl.getUniformLocation(prog, n);
    });
  }

  try { preparar(); } catch (err) {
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

  function ahora() { return (performance.now() / 1000) % envoltura; }
  Agua.ahora = ahora;

  function redimensionar(forzar) {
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
    gl.uniform1f(u.uTesela, w < 768 ? 16 : (w < 1280 ? 19 : 21));
    gl.uniform1f(u.uCalidad, dispersion ? 1 : 0);
    return true;
  }
  Agua.redimensionar = function () { return redimensionar(false); };

  /** Gota en coordenadas de la ventana (px CSS). fuerza ~0.1 (rozar) … 1.5 (impacto). */
  Agua.gota = function (x, y, fuerza) {
    fuerza = fuerza || 0.6;
    var ranura;
    if (fuerza >= 0.6) { ranura = SUAVES + fuerteSig; fuerteSig = (fuerteSig + 1) % (MAX_GOTAS - SUAVES); }
    else { ranura = gotaSig; gotaSig = (gotaSig + 1) % SUAVES; }
    var i = ranura * 4;
    gotas[i] = x; gotas[i + 1] = y + ultimoScroll; gotas[i + 2] = ahora(); gotas[i + 3] = fuerza;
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

  /** Mosaico del logo: centro (x en ventana, y en página), alto en px, opacidad. */
  Agua.logo = function (cx, cyPagina, alto, opacidad) {
    logo = [cx, cyPagina, alto, opacidad];
    gl.uniform4f(u.uLogo, logo[0], logo[1], logo[2], logo[3]);
  };

  /**
   * Pinta un fotograma.
   * e = { t, scrollY, scrollFondo?, prof, luz, orillas: [[yPantalla, lado, oleaje, semilla], …] }
   * scrollFondo: si se pasa, fija el desplazamiento del fondo (movimiento reducido: sin paralaje).
   */
  // El lienzo solo se mide cuando cambia de tamaño. Leer clientWidth en cada fotograma forzaba un
  // reflow síncrono, porque main.js acaba de tocar las líneas de agua (SVG) justo antes.
  var tamanoSucio = true;
  var marcarTamano = function () { tamanoSucio = true; };
  if ('ResizeObserver' in window) new ResizeObserver(marcarTamano).observe(lienzo);
  window.addEventListener('resize', marcarTamano);

  Agua.frame = function (e) {
    if (!Agua.ok) return;
    if (tamanoSucio) { tamanoSucio = false; redimensionar(false); }
    var t = e.t != null ? e.t : ahora();
    ultimoScroll = e.scrollY || 0;
    gl.uniform1f(u.uTiempo, t);
    gl.uniform1f(u.uScrollSup, ultimoScroll);
    gl.uniform1f(u.uScrollFondo, e.scrollFondo != null ? e.scrollFondo : ultimoScroll * PARALAJE);
    gl.uniform1f(u.uProf, e.prof || 0);
    gl.uniform1f(u.uLuz, e.luz == null ? 1 : e.luz);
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
    if (e.medir && !calidadFija) adaptarResolucion(e.ahoraMs);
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

  lienzo.addEventListener('webglcontextlost', function (ev) {
    ev.preventDefault();
    Agua.ok = false;
    raiz.classList.add('sin-webgl');
  });
  lienzo.addEventListener('webglcontextrestored', function () {
    try {
      preparar();
      redimensionar(true);
      gotasSucias = true;
      gl.uniform4f(u.uLogo, logo[0], logo[1], logo[2], logo[3]);
      Agua.ok = true;
      raiz.classList.remove('sin-webgl');
    } catch (err) { /* se queda la imagen fija */ }
  });

  redimensionar(true);
  gl.uniform4f(u.uLogo, 0, 0, 0, 0);
  Agua.ok = true;
})();
