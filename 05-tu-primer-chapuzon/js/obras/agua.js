/* Propuesta 5 · Obras reales · El agua de la portada.
   Debajo, fotos reales de Diego en teselas, como un gresite (img/obras/mosaico-*.webp). Encima, agua que se mueve
   con el ratón o con el dedo. WebGL 1 sin librerías y barato a propósito: la onda se calcula en la CPU en una rejilla
   pequeña (unas 16 000 celdas) y la pantalla solo refracta el mosaico y le suma la luz del agua (img/obras/causticas.webp).
   - Calidad por lo que de verdad rinde el equipo: mide el tiempo de cada fotograma y baja la resolución si no llega;
     si ni así llega, se retira y deja la imagen fija que ya pinta el CSS. No mira núcleos, memoria ni el nombre de la
     GPU, que algunos navegadores (Brave) falsean a propósito.
   - failIfMajorPerformanceCaveat y el nombre del renderizador: con WebGL por software ni lo intenta (la imagen fija es
     mejor que un agua a saltos).
     Para capturas sin GPU: ?agua=forzar.
   - Movimiento reducido: un único fotograma quieto y sin respuesta al puntero.
   - Solo se dibuja mientras la portada está a la vista y la pestaña abierta. */

const VERT = 'attribute vec2 p;varying vec2 vUv;void main(){vUv=p*.5+.5;gl_Position=vec4(p,0.,1.);}';

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
uniform sampler2D uOnda, uMosaico, uLuz;
uniform vec4 uEsc;      // del lienzo al mosaico: escala y desplazamiento (encuadre «cover»)
uniform vec2 uLuzEsc;   // cuántas veces se repite la textura de las cáusticas
uniform vec2 uAsp;      // proporción del lienzo, para que la ondulación de fondo sea redonda
uniform float uT;
void main() {
  vec3 o = texture2D(uOnda, vec2(vUv.x, 1. - vUv.y)).rgb * 2. - 1.;
  vec2 pend = vec2(o.x, -o.y);
  // ondulación de fondo, muy suave, para que el agua nunca esté muerta
  vec2 q = vUv * uAsp;
  pend += .018 * vec2(sin(q.y * 9. + uT * .9) + sin(q.x * 5.3 - uT * .6), cos(q.x * 8. - uT * .75) + cos(q.y * 6.1 + uT * .5));
  // refracción: el fondo se ve desplazado según la pendiente, un poco distinto por color (dispersión)
  vec2 d = pend * .042;
  vec2 ua = vUv * uEsc.xy + uEsc.zw;
  vec3 suelo;
  suelo.r = texture2D(uMosaico, ua + d * 1.08 * uEsc.xy).r;
  suelo.g = texture2D(uMosaico, ua + d * uEsc.xy).g;
  suelo.b = texture2D(uMosaico, ua + d * .92 * uEsc.xy).b;
  // el agua se come antes el rojo, y tiñe
  suelo *= vec3(.66, .9, 1.);
  vec3 col = mix(suelo, vec3(.05, .38, .52), .24);
  // cáusticas: la red de luz, ondulada despacio y empujada por la propia onda, con un filo de color (dispersión)
  // y una segunda red más tenue y más grande detrás, para dar fondo
  vec2 lc = vUv * uLuzEsc + pend * .1;
  vec2 w = .03 * vec2(sin(lc.y * 4.3 + uT * .5) + sin(lc.x * 2.9 - uT * .37), cos(lc.x * 3.7 - uT * .43) + cos(lc.y * 3.1 + uT * .41));
  vec2 l1 = lc + w + uT * vec2(.007, .004);
  vec3 luz = vec3(texture2D(uLuz, l1 + vec2(.003, 0.)).r, texture2D(uLuz, l1).r, texture2D(uLuz, l1 - vec2(.003, 0.)).r);
  luz += texture2D(uLuz, lc * .71 - w * .8 + vec2(.37, .11) - uT * vec2(.004, .006)).r * .3;
  col += luz * vec3(.62, .9, .95) * .4;
  // la superficie: brillo del sol en las crestas y reflejo del cielo en las pendientes
  vec3 n = normalize(vec3(-pend * 3.2, 1.));
  vec3 h = normalize(normalize(vec3(-.42, .5, .76)) + vec3(0., 0., 1.));
  col += pow(max(dot(n, h), 0.), 260.) * .9;
  col += vec3(.75, .92, 1.) * clamp(length(o.xy) * .8, 0., .3);
  // más hondo en los bordes
  vec2 v = (vUv - .5) * vec2(1., 1.2);
  col *= mix(1., .8, smoothstep(.32, .95, length(v)));
  gl_FragColor = vec4(col, 1.);
}`;

// WebGL por software (sin GPU o con la GPU bloqueada): el navegador no siempre lo marca como «caveat»
export function esSoftware(gl) {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const r = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  return /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render/i.test(r);
}

export function crearAgua(seccion, { reducido = false, alListo = () => {}, alRendirse = () => {} } = {}) {
  const forzar = /(^|[?&])agua=forzar(&|$)/.test(location.search);
  const lienzo = document.createElement('canvas');
  lienzo.className = 'agua-lienzo';
  lienzo.setAttribute('aria-hidden', 'true');
  let gl = null;
  try {
    gl = lienzo.getContext('webgl', {
      alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false,
      preserveDrawingBuffer: false, powerPreference: 'default', failIfMajorPerformanceCaveat: !forzar,
    });
  } catch (e) { gl = null; }
  if (!gl) return null;
  if (!forzar && esSoftware(gl)) { gl.getExtension('WEBGL_lose_context')?.loseContext(); return null; }

  /* ---------------------------------------------------------------- programa */
  function sombreador(tipo, codigo) {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, codigo);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'sombreador');
    return s;
  }
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, sombreador(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sombreador(gl.FRAGMENT_SHADER, FRAG));
    gl.bindAttribLocation(prog, 0, 'p');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'programa');
  } catch (e) { return null; }
  gl.useProgram(prog);
  const U = {};
  ['uOnda', 'uMosaico', 'uLuz', 'uEsc', 'uLuzEsc', 'uAsp', 'uT'].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
  gl.uniform1i(U.uOnda, 0); gl.uniform1i(U.uMosaico, 1); gl.uniform1i(U.uLuz, 2);
  const tri = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, tri);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  function textura(unidad, repetir) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unidad);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const w = repetir ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
    return t;
  }
  const tOnda = textura(0, false), tMosaico = textura(1, false), tLuz = textura(2, true);

  /* ---------------------------------------------------------------- la onda (CPU) */
  let cols = 0, filas = 0, a = null, b = null, datos = null, ondaSubida = false;
  function rejilla(w, h) {
    const c = Math.round(Math.min(180, Math.max(64, w / 9)));
    const f = Math.max(40, Math.round(c * h / Math.max(1, w)));
    if (c === cols && f === filas) return;
    cols = c; filas = f;
    a = new Float32Array(cols * filas); b = new Float32Array(cols * filas);
    datos = new Uint8Array(cols * filas * 4);
    ondaSubida = false;
  }
  function paso() {
    const amort = 0.984;
    for (let y = 1; y < filas - 1; y++) {
      let i = y * cols + 1;
      for (let x = 1; x < cols - 1; x++, i++) {
        b[i] = ((a[i - 1] + a[i + 1] + a[i - cols] + a[i + cols]) * 0.5 - b[i]) * amort;
      }
    }
    const t = a; a = b; b = t;
  }
  // Una gota en coordenadas de la rejilla, con caída suave en el borde
  function gota(gx, gy, radio, fuerza) {
    const r = Math.max(1.2, radio), r2 = r * r;
    const x0 = Math.max(1, Math.floor(gx - r)), x1 = Math.min(cols - 2, Math.ceil(gx + r));
    const y0 = Math.max(1, Math.floor(gy - r)), y1 = Math.min(filas - 2, Math.ceil(gy + r));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d2 = (x - gx) * (x - gx) + (y - gy) * (y - gy);
        if (d2 < r2) { const k = Math.cos(Math.sqrt(d2 / r2) * Math.PI * 0.5); a[y * cols + x] += fuerza * k * k; }
      }
    }
  }
  function subirOnda() {
    const K = 46, KH = 22;
    for (let y = 0, i = 0, j = 0; y < filas; y++) {
      for (let x = 0; x < cols; x++, i++, j += 4) {
        const l = x > 0 ? a[i - 1] : a[i], r = x < cols - 1 ? a[i + 1] : a[i];
        const u = y > 0 ? a[i - cols] : a[i], d = y < filas - 1 ? a[i + cols] : a[i];
        let v = 128 + (l - r) * K; datos[j] = v < 0 ? 0 : v > 255 ? 255 : v;
        v = 128 + (u - d) * K; datos[j + 1] = v < 0 ? 0 : v > 255 ? 255 : v;
        v = 128 + a[i] * KH; datos[j + 2] = v < 0 ? 0 : v > 255 ? 255 : v;
        datos[j + 3] = 255;
      }
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tOnda);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    if (ondaSubida) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, filas, gl.RGBA, gl.UNSIGNED_BYTE, datos);
    else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, filas, 0, gl.RGBA, gl.UNSIGNED_BYTE, datos); ondaSubida = true; }
  }

  /* ---------------------------------------------------------------- imágenes */
  const RAIZ = new URL('../../img/obras/', import.meta.url);
  let atlas = '', atlasAsp = 1.75, cargado = false, luzLista = false;
  function cargarImagen(url) {
    return new Promise((ok, mal) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => ok(im);
      im.onerror = mal;
      im.src = url;
    });
  }
  function subirImagen(unidad, tex, im) {
    gl.activeTexture(gl.TEXTURE0 + unidad);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }
  function elegirAtlas() {
    const nombre = cssW >= cssH * 0.95 ? 'mosaico-ancho.webp' : 'mosaico-alto.webp';
    if (nombre === atlas) return Promise.resolve();
    atlas = nombre;
    return cargarImagen(new URL(nombre, RAIZ).href).then((im) => {
      if (nombre !== atlas) return;
      subirImagen(1, tMosaico, im);
      atlasAsp = im.naturalWidth / im.naturalHeight;
      encuadre();
      cargado = true;
    });
  }

  /* ---------------------------------------------------------------- tamaño y encuadre */
  let cssW = 1, cssH = 1, escala = 1;
  const tope = () => Math.min(window.devicePixelRatio || 1, 1.5);
  function encuadre() {
    // «cover» con un 6 % de margen, para que la refracción nunca asome el borde del mosaico
    const c = cssW / cssH, z = 0.94;
    let sx = z, sy = z;
    if (c > atlasAsp) sy = z * atlasAsp / c; else sx = z * c / atlasAsp;
    gl.uniform4f(U.uEsc, sx, sy, (1 - sx) / 2, (1 - sy) / 2);
    gl.uniform2f(U.uLuzEsc, cssW / 640, cssH / 640);
    gl.uniform2f(U.uAsp, c, 1);
  }
  function medir() {
    const r = seccion.getBoundingClientRect();
    cssW = Math.max(1, Math.round(r.width)); cssH = Math.max(1, Math.round(r.height));
    const k = tope() * escala;
    const w = Math.max(1, Math.round(cssW * k)), h = Math.max(1, Math.round(cssH * k));
    if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = w; lienzo.height = h; }
    gl.viewport(0, 0, w, h);
    rejilla(cssW, cssH);
    encuadre();
  }

  /* ---------------------------------------------------------------- puntero */
  let ultimo = null;
  function aRejilla(e) {
    const r = lienzo.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width * cols, (e.clientY - r.top) / r.height * filas];
  }
  function alMover(e) {
    if (!a) return;
    const [x, y] = aRejilla(e);
    if (ultimo) {
      const dx = x - ultimo[0], dy = y - ultimo[1], dist = Math.hypot(dx, dy);
      const pasos = Math.min(12, Math.ceil(dist / 1.5));
      const fuerza = Math.min(2.4, 0.35 + dist * 0.12);
      for (let k = 1; k <= pasos; k++) gota(ultimo[0] + dx * k / pasos, ultimo[1] + dy * k / pasos, 2.2, fuerza / pasos * 1.6);
    }
    ultimo = [x, y];
    despertar();
  }
  function alPulsar(e) {
    if (!a) return;
    const [x, y] = aRejilla(e);
    gota(x, y, 4.2, 7);
    ultimo = [x, y];
    despertar();
  }
  const alSalir = () => { ultimo = null; };

  /* ---------------------------------------------------------------- bucle */
  let visible = true, corriendo = false, raf = 0, previo = 0, acumulado = 0, t0 = performance.now();
  let media = 16.7, calentando = 0, lento = 0, rapido = 0, retirada = false, proximaGota = 0;
  function dibujar(ahora) {
    gl.uniform1f(U.uT, ((ahora - t0) / 1000) % 600);   // acotado: con precisión media, un tiempo enorme haría ruido
    subirOnda();
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function fotograma(ahora) {
    raf = 0;
    if (!corriendo) return;
    raf = requestAnimationFrame(fotograma);
    const dt = previo ? ahora - previo : 16.7;
    if (dt < 13) return;                       // pantallas de 120 Hz: con 60 basta y gasta la mitad
    previo = ahora;
    // gotas sueltas, para que el agua viva sola
    if (ahora > proximaGota) {
      gota(2 + Math.random() * (cols - 4), 2 + Math.random() * (filas - 4), 2 + Math.random() * 1.6, 1.4 + Math.random() * 1.6);
      proximaGota = ahora + 700 + Math.random() * 1500;
    }
    acumulado = Math.min(acumulado + dt, 50);
    while (acumulado >= 16.6) { paso(); acumulado -= 16.6; }
    const ini = performance.now();
    dibujar(ahora);
    vigilar(dt, performance.now() - ini);
  }
  // Rendimiento por lo medido: si el fotograma no llega, menos resolución; si ni así, se retira
  function vigilar(dt, cpu) {
    calentando += dt;
    if (calentando < 1500) return;
    media += (Math.max(dt, cpu) - media) * 0.08;
    if (media > 24) { lento += dt; rapido = 0; } else if (media < 15) { rapido += dt; lento = 0; } else { lento = 0; rapido = 0; }
    if (lento > 900) {
      lento = 0;
      if (escala > 0.5) { escala = Math.max(0.5, escala * 0.8); medir(); }
      else if (media > 34) retirarse();
    } else if (rapido > 4000 && escala < 1) {
      rapido = 0; escala = Math.min(1, escala * 1.15); medir();
    }
  }
  function retirarse() {
    retirada = true;
    parar();
    lienzo.classList.remove('lista');
    alRendirse();
  }
  function despertar() { if (!reducido && visible && !document.hidden && cargado && !retirada) arrancar(); }
  function arrancar() {
    if (corriendo) return;
    corriendo = true; previo = 0;
    raf = requestAnimationFrame(fotograma);
  }
  function parar() {
    corriendo = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  /* ---------------------------------------------------------------- montaje */
  seccion.prepend(lienzo);
  medir();
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((ent) => {
    visible = ent[ent.length - 1].isIntersecting;
    if (visible) despertar(); else parar();
  }, { threshold: 0 }) : null;
  if (io) io.observe(seccion);
  document.addEventListener('visibilitychange', () => { if (document.hidden) parar(); else despertar(); });
  let espera = 0;
  const ro = 'ResizeObserver' in window ? new ResizeObserver(() => {
    clearTimeout(espera);
    espera = setTimeout(() => { if (retirada) return; medir(); elegirAtlas(); if (!corriendo) dibujar(performance.now()); }, 120);
  }) : null;
  if (ro) ro.observe(seccion);
  lienzo.addEventListener('webglcontextlost', (e) => { e.preventDefault(); retirarse(); });
  if (!reducido) {
    seccion.addEventListener('pointermove', alMover, { passive: true });
    seccion.addEventListener('pointerdown', alPulsar, { passive: true });
    seccion.addEventListener('pointerleave', alSalir, { passive: true });
  }

  Promise.all([
    elegirAtlas(),
    cargarImagen(new URL('causticas.webp', RAIZ).href).then((im) => { subirImagen(2, tLuz, im); luzLista = true; }),
  ]).then(() => {
    if (!luzLista || retirada) return;
    // unas gotas de partida, para que el primer fotograma ya tenga vida
    for (let k = 0; k < 4; k++) gota(cols * (0.25 + Math.random() * 0.6), filas * (0.2 + Math.random() * 0.6), 3.4, 5);
    for (let k = 0; k < (reducido ? 46 : 8); k++) paso();
    dibujar(reducido ? 4200 : performance.now());
    requestAnimationFrame(() => { lienzo.classList.add('lista'); alListo(); });
    despertar();
  }).catch(() => { retirarse(); });

  return {
    gota: (fx, fy, fuerza = 6) => { if (a && !reducido) { gota(fx * cols, fy * filas, 4, fuerza); despertar(); } },
    parar,
  };
}
