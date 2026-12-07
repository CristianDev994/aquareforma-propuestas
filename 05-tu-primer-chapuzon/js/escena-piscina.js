/* ==========================================================================
   Aquareforma · Propuesta 5 «Tu primer chapuzón»
   Escena 3D: piscina configurable + obra paso a paso (three.js r170)
   --------------------------------------------------------------------------
   Script clásico (funciona con doble clic, file://). Define window.AQF_escena3D,
   que llama el <script type="module"> inline del index.html después de importar
   three.js desde el CDN con importmap. La configuración llega desde js/main.js
   (window.AQF.config y el evento 'aqf:piscina').
   Unidades: metros. y = 0 es el nivel del jardín. El mar queda hacia +z.
   ========================================================================== */
(function () {
  'use strict';

  /* Colores del gresite: a/b/c = teselas, junta, agua (tinte) y fondo (agua profunda) */
  var GRESITES = {
    blanco:   { a: '#E8F1F2', b: '#D5E4E6', c: '#F5F9F9', junta: '#C2D2D5', agua: '#8FE0E6', fondo: '#4FBCCA' },
    azul:     { a: '#2E6EAD', b: '#3D84C3', c: '#1E5A95', junta: '#CCDAE4', agua: '#3C98D2', fondo: '#0D4B82' },
    turquesa: { a: '#24B3C2', b: '#43C7D3', c: '#158DA0', junta: '#D0EBEE', agua: '#3CC8D4', fondo: '#077A8E' },
    arena:    { a: '#D8C8A3', b: '#C9B78E', c: '#E5D9BB', junta: '#EDE5D4', agua: '#7DD5C4', fondo: '#2F958C' },
    grafito:  { a: '#4A5459', b: '#3C454A', c: '#5C666B', junta: '#89959A', agua: '#2C6E7D', fondo: '#0F3A46' }
  };
  /* Coronación (albardilla) y pavimento que la acompaña */
  var CORONACIONES = {
    'piedra-clara': { color: '#EFE8DA', suelo: '#F2EEE4', madera: false },
    'piedra-arena': { color: '#D9C29C', suelo: '#E3D3B5', madera: false },
    'madera':       { color: '#A57A58', suelo: '#B08664', madera: true }
  };

  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var suave = function (a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  var easeOutBack = function (t) { var c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  var easeInOut = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  function aleatorio(semilla) { // mulberry32: mismas formas en cada carga
    return function () {
      semilla |= 0; semilla = semilla + 0x6D2B79F5 | 0;
      var t = Math.imul(semilla ^ semilla >>> 15, 1 | semilla);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* Perfil del vaso: zona poco profunda a la izquierda, zona honda a la derecha.
     'playa' (0..1) añade una rampa desde el borde (0 m) hasta 0,42 m. */
  function profundidad(x, L, D, playa) {
    var s = Math.min(1.1, D);
    var t = (x + L / 2) / L;
    var d = s + (D - s) * suave(0.42, 0.74, t);
    if (playa > 0.001) {
      var b = Math.min(2.4, L * 0.3) * playa;
      var xb = x + L / 2;
      if (xb < b) d = Math.min(d, 0.42 * (xb / b));
      else if (xb < b + 0.4) d = Math.min(d, 0.42 + (s - 0.42) * suave(0, 1, (xb - b) / 0.4));
    }
    return d;
  }

  var GLSL_COMUN = [
    'float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
    'float ruido(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y); }',
    // Cáustica periódica (basada en «Tileable Water Caustic», de joltz0r)
    'float caustica(vec2 uv, float t){',
    '  vec2 p = mod(uv * 6.28318530718, 6.28318530718) - 250.0; vec2 i = p; float c = 1.0; float inten = 0.005;',
    '  for (int n = 0; n < 4; n++) { float tt = t * (1.0 - (3.5 / float(n + 1)));',
    '    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));',
    '    c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten))); }',
    '  c /= 4.0; c = 1.17 - pow(c, 1.4); return clamp(pow(abs(c), 8.0), 0.0, 2.0); }'
  ].join('\n');

  /* Césped vivo: manchas grandes, matas y franjas de cortacésped. Se inyecta en el material
     estándar de three.js para conservar luces y sombras. */
  function variarSuelo(material, franjas, escala) {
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

  window.AQF_escena3D = function (THREE, extras) {
    var doc = document, html = doc.documentElement;
    var AQF = window.AQF = window.AQF || {};
    if (AQF.escena) return;
    if (html.classList.contains('sin-3d') && !AQF.respaldoPorTiempo) return;
    var RBG = (extras && extras.RoundedBoxGeometry) || null;
    var escenario = doc.querySelector('[data-escenario]');
    var viaje = doc.querySelector('[data-viaje]');
    var secConfig = doc.getElementById('disena');
    var secObra = doc.getElementById('obra');
    var listaFases = doc.querySelector('[data-fases]');
    var tarjetas = Array.prototype.slice.call(doc.querySelectorAll('[data-fase]'));
    var velo = doc.querySelector('[data-velo]');
    var panelCfg = doc.querySelector('[data-config]');
    var portada = doc.getElementById('inicio'), textoPortada = doc.querySelector('.portada-promesa');
    var vistasCfg = doc.querySelector('.config-vistas');
    if (!escenario || !viaje || !secConfig || !secObra || !listaFases) return;

    var mqRM = window.matchMedia('(prefers-reduced-motion: reduce)');
    var RM = mqRM.matches;
    var esMovil = function () { return window.innerWidth < 900; };

    /* ---------------------------------------------------------------- render */
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch (err) {
      html.classList.add('sin-3d');
      return;
    }
    AQF.escena = true;
    var lienzo = renderer.domElement;
    lienzo.className = 'escenario-lienzo';
    lienzo.setAttribute('aria-hidden', 'true');
    escenario.insertBefore(lienzo, escenario.firstChild);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    var dprMax = Math.min(window.devicePixelRatio || 1, esMovil() ? 1.5 : 1.75);
    var dpr = dprMax;
    renderer.setPixelRatio(dpr);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(36, 1, 0.1, 7000);
    var C = function (hex) { return new THREE.Color(hex); };

    /* Luz y ambiente: día y noche (se mezclan con 'noche' 0..1) */
    var DIA = { cielo: C('#7CC4E2'), hor: C('#E6F5F6'), niebla: C('#DDEFF2'), hemiS: C('#D8F1FF'), hemiT: C('#A3B57F'), mar: C('#3B8DB0') };
    var NOCHE = { cielo: C('#031627'), hor: C('#0D3550'), niebla: C('#0A2B40'), hemiS: C('#1D3F66'), hemiT: C('#0B1712'), mar: C('#0A2C45') };
    var LED_COL = C('#7FF4FF');
    var SOL_DIR = new THREE.Vector3(-0.55, 0.64, -0.54).normalize();
    var SOL_COL = C('#FFF2DA');

    scene.fog = new THREE.Fog(DIA.niebla.clone(), 140, 2600);
    scene.background = DIA.hor.clone();

    var hemi = new THREE.HemisphereLight(DIA.hemiS.clone(), DIA.hemiT.clone(), 1.7);
    scene.add(hemi);
    var sol = new THREE.DirectionalLight(SOL_COL, 2.9);
    sol.position.copy(SOL_DIR).multiplyScalar(48);
    sol.castShadow = true;
    sol.shadow.mapSize.set(esMovil() ? 1024 : 2048, esMovil() ? 1024 : 2048);
    sol.shadow.camera.left = -24; sol.shadow.camera.right = 24;
    sol.shadow.camera.top = 24; sol.shadow.camera.bottom = -24;
    sol.shadow.camera.near = 4; sol.shadow.camera.far = 110;
    sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.03; sol.shadow.radius = 3;
    scene.add(sol, sol.target);
    var luna = new THREE.DirectionalLight(C('#9DB6FF'), 0);
    luna.position.set(30, 40, 20);
    scene.add(luna);
    var luzPiscina = new THREE.PointLight(LED_COL, 0, 16, 1.6);
    scene.add(luzPiscina);
    var lucesJardin = [new THREE.PointLight(C('#FFC46B'), 0, 7, 1.8), new THREE.PointLight(C('#FFC46B'), 0, 7, 1.8)];
    lucesJardin.forEach(function (l) { scene.add(l); });

    /* Uniformes compartidos por los shaders propios */
    var U = {
      uTime: { value: 0 }, uNight: { value: 0 }, uLed: { value: 0 },
      uSol: { value: SOL_DIR.clone() }, uSolCol: { value: C('#FFF0D6') }, uAmb: { value: new THREE.Vector3(0.52, 0.6, 0.64) },
      uCielo: { value: DIA.cielo.clone() }, uHor: { value: DIA.hor.clone() }, uLedCol: { value: LED_COL.clone() },
      // luna baja sobre el mar, delante del jardín: su reflejo cae en el agua que se ve desde el configurador
      uLuna: { value: new THREE.Vector3(0.62, 0.15, 0.77).normalize() }
    };

    /* ------------------------------------------------------------- texturas */
    var maxAniso = renderer.capabilities.getMaxAnisotropy();
    function lienzoTex(tam, pintar, repetir) {
      var c = doc.createElement('canvas'); c.width = c.height = tam;
      pintar(c.getContext('2d'), tam);
      var t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = Math.min(8, maxAniso);
      if (repetir) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
      return t;
    }
    var r0 = aleatorio(11);
    var texCesped = lienzoTex(256, function (x, s) {
      x.fillStyle = '#d6dccb'; x.fillRect(0, 0, s, s);
      for (var i = 0; i < 5200; i++) {
        var v = 175 + Math.floor(r0() * 80);
        x.fillStyle = 'rgba(' + (v - 22) + ',' + v + ',' + (v - 40) + ',' + (0.18 + r0() * 0.3) + ')';
        x.fillRect(r0() * s, r0() * s, 1 + r0() * 1.6, 2 + r0() * 3);
      }
    }, true);
    var texLosas = lienzoTex(512, function (x, s) {
      x.fillStyle = '#c9c3b8'; x.fillRect(0, 0, s, s);
      var r = aleatorio(5);
      for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) {
        var v = 238 + Math.floor(r() * 12 - 6);
        x.fillStyle = 'rgb(' + v + ',' + (v - 2) + ',' + (v - 6) + ')';
        x.fillRect(i * 128 + 2, j * 128 + 2, 124, 124);
        for (var k = 0; k < 120; k++) {
          x.fillStyle = 'rgba(140,128,110,' + (r() * 0.09) + ')';
          x.fillRect(i * 128 + 2 + r() * 122, j * 128 + 2 + r() * 122, 1 + r() * 3, 1 + r() * 2);
        }
      }
    }, true);
    var texTarima = lienzoTex(512, function (x, s) {
      var r = aleatorio(9);
      x.fillStyle = '#7d7468'; x.fillRect(0, 0, s, s);
      for (var j = 0; j < 8; j++) {
        var v = 222 + Math.floor(r() * 26 - 13);
        x.fillStyle = 'rgb(' + v + ',' + (v - 6) + ',' + (v - 12) + ')';
        x.fillRect(0, j * 64 + 2, s, 60);
        for (var k = 0; k < 26; k++) {
          x.strokeStyle = 'rgba(90,70,50,' + (0.05 + r() * 0.12) + ')';
          x.lineWidth = 1 + r();
          var y = j * 64 + 4 + r() * 56;
          x.beginPath(); x.moveTo(0, y);
          x.bezierCurveTo(s * 0.3, y + r() * 6 - 3, s * 0.7, y + r() * 6 - 3, s, y);
          x.stroke();
        }
        x.fillStyle = 'rgba(70,55,40,.45)';
        x.fillRect(Math.floor(r() * s), j * 64 + 2, 2, 60);
      }
    }, true);
    var texTierra = lienzoTex(256, function (x, s) {
      x.fillStyle = '#d2c2ac'; x.fillRect(0, 0, s, s);
      var r = aleatorio(3);
      for (var i = 0; i < 2600; i++) {
        var v = 150 + Math.floor(r() * 100);
        x.fillStyle = 'rgba(' + v + ',' + (v - 18) + ',' + (v - 40) + ',' + (0.2 + r() * 0.4) + ')';
        var t = 1 + r() * 3; x.fillRect(r() * s, r() * s, t, t);
      }
    }, true);
    var texPunto = lienzoTex(64, function (x, s) {
      var g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, s, s);
    }, false);
    /* Oleaje del mar: la pendiente de un ruido de valor periódico (32 celdas por lado) guardada en una
       textura que se repite (R = pendiente en x, G = en z; 0,5 = agua plana). Leerla con mipmaps cuesta
       mucho menos que calcular ruido en cada píxel y, a lo lejos, se suaviza sola en vez de centellear. */
    var texOlas = (function () {
      var N = 256, R = 32, k = N / R, r = aleatorio(21), red = new Float32Array(R * R), datos = new Uint8Array(N * N * 4);
      for (var i = 0; i < R * R; i++) red[i] = r();
      for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
        var gx = x / k, gy = y / k, xi = Math.floor(gx), yi = Math.floor(gy), fx = gx - xi, fy = gy - yi;
        var x1 = (xi + 1) % R, y1 = (yi + 1) % R;
        var a = red[yi * R + xi], b = red[yi * R + x1], c = red[y1 * R + xi], d = red[y1 * R + x1];
        var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), dux = 6 * fx * (1 - fx), duy = 6 * fy * (1 - fy);
        var k1 = b - a, k2 = c - a, k4 = a - b - c + d, o = (y * N + x) * 4;
        datos[o] = Math.round(127.5 + 85 * dux * (k1 + k4 * uy));       // 85 = 127,5 / 1,5 (pendiente máxima)
        datos[o + 1] = Math.round(127.5 + 85 * duy * (k2 + k4 * ux));
        datos[o + 2] = 128; datos[o + 3] = 255;
      }
      var t = new THREE.DataTexture(datos, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
      t.anisotropy = Math.min(4, maxAniso);
      t.needsUpdate = true;
      return t;
    })();

    /* ------------------------------------------------------------ materiales */
    var std = function (o) { return new THREE.MeshStandardMaterial(o); };
    var mat = {
      cesped: std({ color: '#9DB977', map: texCesped, roughness: 1 }),
      ladera: std({ color: '#9EA874', roughness: 1 }),
      suelo: std({ color: '#F2EEE4', map: texLosas, roughness: 0.92 }),
      coronacion: std({ color: '#EFE8DA', map: texLosas, roughness: 0.85 }),
      tierra: std({ color: '#A37E57', map: texTierra, roughness: 1 }),
      revoco: std({ color: '#F5F3EE', roughness: 0.96 }),
      revocoSombra: std({ color: '#ECE9E2', roughness: 0.96 }),
      cristal: std({ color: '#2B4A59', roughness: 0.12, metalness: 0.1, emissive: C('#FFD39A'), emissiveIntensity: 0 }),
      madera: std({ color: '#9C7556', map: texTarima, roughness: 0.82 }),
      tronco: std({ color: '#7E705E', roughness: 1, flatShading: true }),
      olivo: std({ color: '#8E9D6E', roughness: 0.95 }),
      cipres: std({ color: '#3E5C3C', roughness: 1 }),
      palmera: std({ color: '#4F7B42', roughness: 0.9, side: THREE.DoubleSide }),
      arbusto: std({ color: '#6A9156', roughness: 1 }),
      blanco: std({ color: '#F7F7F3', roughness: 0.6 }),
      cojin: std({ color: '#FBFBF7', roughness: 0.9 }),
      flotador: std({ color: '#FFC83D', roughness: 0.55 }),
      gris: std({ color: '#D8DDDF', roughness: 0.7 }),
      oscuro: std({ color: '#2F3B40', roughness: 0.6 }),
      acero: std({ color: '#C9D1D4', roughness: 0.3, metalness: 0.7 }),
      ferralla: new THREE.LineBasicMaterial({ color: C('#8A5536') }),
      estaca: std({ color: '#B58A5A', roughness: 0.9 }),
      cordel: std({ color: '#FFC83D', roughness: 0.6, emissive: C('#FFC83D'), emissiveIntensity: 0.25 }),
      pintura: std({ color: '#FFFFFF', roughness: 0.8, emissive: C('#FFFFFF'), emissiveIntensity: 0.15 }),
      farol: std({ color: '#3C4549', roughness: 0.6 }),
      faroLuz: std({ color: '#FFF4D6', emissive: C('#FFC46B'), emissiveIntensity: 0.0, roughness: 0.4 }),
      led: new THREE.MeshBasicMaterial({ color: C('#E8FFFF') }),
      mar: std({ color: DIA.mar.clone(), roughness: 0.38, metalness: 0 }),
      monte: std({ color: '#7F9A93', roughness: 1, flatShading: true }),
      aguaCanal: std({ color: '#5CCAD6', roughness: 0.1 }),
      vertices: std({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }),
      piedraCamino: std({ color: '#E6E0D3', roughness: 0.95 }),
      lavandaHoja: std({ color: '#7E9572', roughness: 1 }),
      lavandaFlor: std({ color: '#FFFFFF', roughness: 0.9 })
    };
    /* Encalado: el blanco de la cal nunca es plano */
    mat.revoco.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vMundoR;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundoR = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vMundoR;\n' + GLSL_COMUN)
        .replace('#include <map_fragment>', '#include <map_fragment>\n{ vec2 q = vec2(vMundoR.x + vMundoR.z, vMundoR.y);' +
          ' float c = ruido(q * vec2(0.9, 1.6)) * 0.6 + ruido(q * 4.3 + 2.0) * 0.4;' +
          ' diffuseColor.rgb *= 0.935 + 0.09 * c - 0.06 * (1.0 - smoothstep(-2.9, -1.2, vMundoR.y)); }');
    };
    mat.revoco.customProgramCacheKey = function () { return 'aqf-revoco'; };
    variarSuelo(mat.cesped, true, 1);
    variarSuelo(mat.ladera, false, 0.05);

    /* Mar: el agua refleja el cielo (Fresnel), más clara cuanto más lejos, con rachas de viento que la
       perspectiva estira y un azul más turquesa cerca de la costa. De noche, la luna deja un camino de
       destellos. Se inyecta en el material estándar: conserva luces, niebla y tono. */
    mat.mar.onBeforeCompile = function (sh) {
      sh.uniforms.uTime = U.uTime; sh.uniforms.uNight = U.uNight;
      sh.uniforms.uCielo = U.uCielo; sh.uniforms.uHor = U.uHor; sh.uniforms.uLuna = U.uLuna; sh.uniforms.uOlas = { value: texOlas };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vMundoM;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundoM = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', [
          '#include <common>',
          'varying vec3 vMundoM; uniform float uTime, uNight; uniform vec3 uCielo, uHor, uLuna;',
          GLSL_COMUN,
          // pendiente del oleaje en dos escalas (la misma textura, desplazada); la fina se apaga a lo lejos
          'uniform sampler2D uOlas;',
          'vec2 oleaje(vec2 q, float t, float fina){',
          '  vec2 a = texture(uOlas, (q * vec2(0.016, 0.04) + vec2(t * 0.012, t * 0.035)) / 32.0).rg * 2.0 - 1.0;',
          '  vec2 b = texture(uOlas, (q * vec2(0.05, 0.13) + vec2(-t * 0.025, t * 0.07)) / 32.0 + vec2(0.37, 0.61)).rg * 2.0 - 1.0;',
          '  return a * vec2(0.016, 0.04) * 0.9 + b * vec2(0.05, 0.13) * 0.48 * fina; }'
        ].join('\n'))
        .replace('#include <opaque_fragment>', [
          '{ vec2 p = vMundoM.xz; float t = uTime;',
          '  vec3 V = normalize(cameraPosition - vMundoM);',
          '  float dist = length(cameraPosition - vMundoM);',
          '  vec2 g = oleaje(p, t, 1.0 - smoothstep(260.0, 900.0, dist));',
          '  float amp = mix(1.5, 2.4, uNight);',
          '  vec3 n = normalize(vec3(-g.x * amp, 1.0, -g.y * amp));',
          '  float F = 0.02 + 0.98 * pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 5.0);',
          '  vec3 R = reflect(-V, n);',
          '  vec3 cielo = mix(uHor, uCielo, smoothstep(-0.04, 0.3, R.y));',
          // cerca de la costa (arena bajo poca agua) el azul tira a turquesa
          '  float orilla = 1.0 - smoothstep(0.0, 320.0, vMundoM.z - 80.0);',
          '  vec3 agua = outgoingLight * mix(vec3(1.0), vec3(0.8, 1.1, 1.04), orilla * (1.0 - uNight));',
          '  outgoingLight = mix(agua, cielo, clamp(F, 0.0, 1.0) * mix(0.6, 0.5, uNight));',
          // camino de luna: el reflejo se rompe en destellos que se mueven con el oleaje (solo de noche y solo en el camino)
          '  if (uNight > 0.0) {',
          '    float reflejo = pow(max(dot(R, uLuna), 0.0), 240.0);',
          '    if (reflejo > 0.002) {',
          '      float chispa = smoothstep(0.5, 0.92, ruido(p * vec2(0.35, 1.1) + vec2(t * 0.35, -t * 0.8)));',
          '      outgoingLight += vec3(0.82, 0.9, 1.0) * reflejo * (0.35 + 2.6 * chispa) * uNight;',
          '    }',
          '  }',
          '}',
          '#include <opaque_fragment>'
        ].join('\n'));
    };
    mat.mar.customProgramCacheKey = function () { return 'aqf-mar'; };

    /* Vaso (gresite, cáusticas, obra) */
    var matVaso = new THREE.ShaderMaterial({
      uniforms: {
        uTime: U.uTime, uNight: U.uNight, uLed: U.uLed, uSol: U.uSol, uSolCol: U.uSolCol, uAmb: U.uAmb, uLedCol: U.uLedCol,
        uAgua: { value: 1 }, uNivel: { value: -0.14 }, uExc: { value: 1 },
        uTA: { value: C('#24B3C2') }, uTB: { value: C('#43C7D3') }, uTC: { value: C('#158DA0') }, uJunta: { value: C('#D0EBEE') }, uFondo: { value: C('#077A8E') },
        uHorm: { value: 1 }, uImp: { value: 1 }, uGres: { value: 1 }, uSpan: { value: new THREE.Vector2(-4, 4) },
        uLeds: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
        uTierra: { value: C('#8E6C4B') }, uHormigon: { value: C('#A9AAA5') }, uLamina: { value: C('#8FA9B6') }
      },
      vertexShader: [
        'uniform float uExc; varying vec3 vPos; varying vec3 vNor;',
        'void main(){ vec3 p = position; p.y = min(p.y * uExc, -0.004 * uExc);',
        '  vec4 w = modelMatrix * vec4(p, 1.0); vPos = w.xyz; vNor = normalize(mat3(modelMatrix) * normal);',
        '  gl_Position = projectionMatrix * viewMatrix * w; }'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime, uNight, uLed, uAgua, uNivel, uHorm, uImp, uGres;',
        'uniform vec3 uSol, uSolCol, uAmb, uLedCol, uTA, uTB, uTC, uJunta, uFondo, uTierra, uHormigon, uLamina;',
        'uniform vec2 uSpan; uniform vec3 uLeds[4];',
        'varying vec3 vPos; varying vec3 vNor;',
        GLSL_COMUN,
        'void main(){',
        '  vec3 n = normalize(vNor);',
        '  float bajo = uAgua * step(vPos.y, uNivel);',
        '  float prof = max(uNivel - vPos.y, 0.0) * bajo;',
        '  vec2 uv = abs(n.y) > 0.6 ? vPos.xz : (abs(n.x) > 0.6 ? vPos.zy : vPos.xy);',
        '  float t = uTime;',
        '  vec2 ond = bajo * 0.014 * vec2(sin(vPos.z * 3.1 + t * 1.3) + sin(vPos.x * 2.3 - t * 1.1), cos(vPos.x * 2.7 + t * 1.2) + sin(vPos.z * 1.9 - t * 0.9));',
        '  vec2 q = (uv + ond) / 0.1; vec2 cel = floor(q); vec2 f = fract(q);',
        '  float r = h21(cel);',
        '  vec3 tes = r < 0.55 ? uTA : (r < 0.86 ? uTB : uTC);',
        '  tes *= 0.93 + 0.14 * h21(cel + 7.13);',
        '  vec2 fw = fwidth(q); float gw = 0.075;',
        '  vec2 g = smoothstep(vec2(gw) - fw, vec2(gw) + fw, f) * smoothstep(vec2(gw) - fw, vec2(gw) + fw, 1.0 - f);',
        '  float junta = 1.0 - g.x * g.y;',
        '  float lejos = clamp(max(fw.x, fw.y) * 2.2 - 0.35, 0.0, 1.0);',
        '  vec3 media = uTA * 0.55 + uTB * 0.31 + uTC * 0.14;',
        '  vec3 gres = mix(mix(tes, uJunta, junta * 0.9), mix(media, uJunta, 0.12), lejos);',
        '  float nz = ruido(vPos.xz * 2.6 + vPos.y * 3.0); float nz2 = ruido(vPos.xz * 11.0 + vPos.y * 9.0);',
        '  vec3 tierra = uTierra * (0.74 + 0.4 * nz) * (0.88 + 0.24 * nz2);',
        '  vec3 horm = uHormigon * (0.86 + 0.2 * nz2);',
        '  vec3 lam = uLamina * (0.94 + 0.1 * nz);',
        '  float sx = (vPos.x - uSpan.x) / max(uSpan.y - uSpan.x, 0.01) + (nz - 0.5) * 0.14;',
        '  vec3 base = tierra;',
        '  base = mix(base, horm, step(sx, uHorm * 1.2 - 0.1));',
        '  base = mix(base, lam, step(sx, uImp * 1.2 - 0.1));',
        '  base = mix(base, gres, step(sx, uGres * 1.2 - 0.1));',
        '  float dif = max(dot(n, uSol), 0.0);',
        '  vec3 col = base * (uAmb + uSolCol * dif * (1.0 - bajo * 0.55));',
        // vaso vacío: más oscuro cuanto más hondo (oclusión del hueco)
        '  col *= 1.0 - (1.0 - bajo) * 0.34 * smoothstep(0.02, 1.7, -vPos.y);',
        '  if (bajo > 0.5) {',
        '    float c = caustica(vPos.xz * 0.42 + ond * 4.0, t * 0.55);',
        '    col += base * uSolCol * c * 1.45 * exp(-prof * 0.5) * (1.0 - uNight);',
        '    vec3 ab = exp(-prof * vec3(0.8, 0.24, 0.17));',
        '    col = mix(uFondo, col, ab);',
        '    vec3 led = vec3(0.0);',
        '    for (int i = 0; i < 4; i++) { vec3 L = uLeds[i] - vPos; float d2 = dot(L, L); led += uLedCol * (0.35 + 0.65 * max(dot(n, normalize(L)), 0.0)) / (1.0 + d2 * 1.3); }',
        '    col += base * led * uLed * 2.4 + base * uLedCol * c * 0.55 * uLed * uNight;',
        '  }',
        '  gl_FragColor = vec4(col, 1.0);',
        '  #include <tonemapping_fragment>',
        '  #include <colorspace_fragment>',
        '}'
      ].join('\n')
    });

    /* Lámina de agua */
    var matAgua = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: {
        uTime: U.uTime, uNight: U.uNight, uLed: U.uLed, uSol: U.uSol, uSolCol: U.uSolCol, uCielo: U.uCielo, uHor: U.uHor, uLedCol: U.uLedCol,
        uTinte: { value: C('#3CC8D4') }, uOpac: { value: 1 },
        uOndas: { value: [new THREE.Vector4(0, 0, -99, 0), new THREE.Vector4(0, 0, -99, 0), new THREE.Vector4(0, 0, -99, 0)] },
        uFlot: { value: new THREE.Vector3(0, 0, 0) }, uCaida: { value: new THREE.Vector4(0, 0, 0, 0.6) },
        uOrilla: { value: new THREE.Vector4(0, 0, 0, 0) }, uBorde: { value: new THREE.Vector4(0, 0, 0, 0) }
      },
      vertexShader: 'varying vec3 vPos; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: [
        'uniform float uTime, uNight, uLed, uOpac;',
        'uniform vec3 uSol, uSolCol, uCielo, uHor, uTinte, uLedCol, uFlot;',
        'uniform vec4 uOndas[3]; uniform vec4 uCaida; uniform vec4 uOrilla; uniform vec4 uBorde;',
        'varying vec3 vPos;',
        GLSL_COMUN,
        'float altura(vec2 p){',
        '  float t = uTime;',
        '  float h = sin(dot(p, vec2(0.8, 0.6)) * 3.0 + t * 1.35) * 0.010 + sin(dot(p, vec2(-0.55, 0.83)) * 4.7 + t * 1.8) * 0.007',
        '          + sin(dot(p, vec2(0.25, -0.97)) * 7.3 + t * 2.5) * 0.004 + (ruido(p * 2.2 + vec2(t * 0.35, -t * 0.25)) - 0.5) * 0.012;',
        '  for (int i = 0; i < 3; i++) { vec4 o = uOndas[i]; float e = t - o.z;',
        '    if (e > 0.0 && e < 5.0) { float d = distance(p, o.xy); float fr = e * 1.7;',
        '      h += sin(d * 13.0 - e * 10.0) * exp(-abs(d - fr) * 1.8) * exp(-e * 0.8) * o.w * 0.05; } }',
        '  float df = distance(p, uFlot.xy); h += sin(df * 20.0 - t * 4.5) * 0.003 * exp(-df * 3.0) * uFlot.z;',
        '  float dc = distance(p, uCaida.xy); h += sin(dc * 26.0 - t * 14.0) * 0.006 * exp(-dc * 2.2) * uCaida.z;',
        '  return h; }',
        'void main(){',
        '  vec2 p = vPos.xz; float e = 0.025; float h0 = altura(p);',
        '  vec3 n = normalize(vec3(-(altura(p + vec2(e, 0.0)) - h0) / e, 1.0, -(altura(p + vec2(0.0, e)) - h0) / e));',
        '  vec3 V = normalize(cameraPosition - vPos);',
        '  float F = 0.02 + 0.98 * pow(1.0 - max(dot(n, V), 0.0), 5.0);',
        '  vec3 R = reflect(-V, n);',
        '  vec3 cielo = mix(uHor, uCielo, smoothstep(0.0, 0.55, R.y));',
        '  float esp = pow(max(dot(R, uSol), 0.0), 350.0) * 5.0 * (1.0 - uNight);',
        '  vec3 col = mix(uTinte, cielo, F) + uSolCol * esp;',
        '  float a = mix(0.34, 0.93, F);',
        '  float es = 0.0;',
        '  if (uCaida.z > 0.0) { float dc = distance(p, uCaida.xy); es += smoothstep(uCaida.w, 0.0, dc) * (0.45 + 0.55 * ruido(p * 18.0 + uTime * 3.0)) * uCaida.z; }',
        '  if (uOrilla.y > 0.0) { float dx = abs(p.x - uOrilla.x); es += smoothstep(0.14, 0.0, dx) * 0.7 * (0.45 + 0.55 * ruido(vec2(p.y * 9.0, uTime * 1.5))) * uOrilla.y; }',
        '  if (uBorde.y > 0.0) { float dz = abs(p.y - uBorde.x); es += smoothstep(0.06, 0.0, dz) * 0.5 * uBorde.y; }',
        '  es = clamp(es, 0.0, 1.0);',
        '  col = mix(col, vec3(1.0), es * 0.8); a = max(a, es * 0.85);',
        // de noche con LED: el agua deja ver el fondo iluminado y brilla con una cáustica suave
        '  if (uLed * uNight > 0.001) {',
        '    float brillo = 0.7 + 0.6 * caustica(p * 0.45 + n.xz * 0.8, uTime * 0.5);',
        '    col += uLedCol * uLed * uNight * (0.14 + 0.2 * (1.0 - F)) * brillo;',
        '    a = mix(a, 0.6, uLed * uNight * 0.55);',
        '  }',
        '  gl_FragColor = vec4(col, a * uOpac);',
        '  #include <tonemapping_fragment>',
        '  #include <colorspace_fragment>',
        '}'
      ].join('\n')
    });

    /* Agua que cae: desbordante y cascada */
    function crearMatCaida() {
      return new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uTime: U.uTime, uNight: U.uNight, uLed: U.uLed, uLedCol: U.uLedCol, uCol: { value: C('#7FDCE6') }, uOpac: { value: 0 }, uVel: { value: 3.2 }, uAncho: { value: 8 }, uAlto: { value: 1 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: [
          'uniform float uTime, uNight, uLed, uOpac, uVel, uAncho, uAlto; uniform vec3 uCol, uLedCol; varying vec2 vUv;',
          GLSL_COMUN,
          // hilos de agua: ruido muy estirado en vertical que baja a velocidad constante
          'void main(){ float s = 1.0 - vUv.y; float x = vUv.x * uAncho; float y = s * uAlto;',
          '  float h1 = ruido(vec2(x * 15.0, y * 1.1 - uTime * uVel));',
          '  float h2 = ruido(vec2(x * 41.0 + 7.0, y * 2.2 - uTime * uVel * 1.35));',
          '  float hilo = smoothstep(0.42, 0.95, h1 * 0.62 + h2 * 0.5);',
          '  float labio = smoothstep(0.06, 0.0, y);',
          '  float pie = smoothstep(uAlto - 0.16, uAlto, y);',
          '  float a = 0.16 + 0.58 * hilo + 0.5 * labio + 0.45 * pie * (0.6 + 0.4 * h2);',
          '  a *= smoothstep(0.0, 0.05, vUv.x) * smoothstep(0.0, 0.05, 1.0 - vUv.x);',
          '  vec3 col = mix(uCol, vec3(1.0), 0.18 + 0.7 * hilo + 0.6 * labio + 0.5 * pie);',
          '  col = col * (1.0 - uNight * 0.72) + uLedCol * uLed * uNight * (0.45 + 0.4 * hilo);',
          '  gl_FragColor = vec4(col, clamp(a, 0.0, 0.92) * uOpac);',
          '  #include <tonemapping_fragment>',
          '  #include <colorspace_fragment>',
          '}'
        ].join('\n')
      });
    }

    /* Cielo */
    var matCielo = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uCielo: U.uCielo, uHor: U.uHor, uSol: U.uSol, uNight: U.uNight, uTime: U.uTime, uLuna: U.uLuna },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: [
        'uniform vec3 uCielo, uHor, uSol, uLuna; uniform float uNight, uTime; varying vec3 vDir;',
        GLSL_COMUN,
        'void main(){ vec3 d = normalize(vDir);',
        '  vec3 col = mix(uHor, uCielo, pow(smoothstep(-0.03, 0.62, d.y), 0.75));',
        '  float s = max(dot(d, uSol), 0.0);',
        '  col += vec3(1.0, 0.93, 0.8) * (pow(s, 10.0) * 0.12) * (1.0 - uNight);',
        // nubes de verano: pocas, altas y lentas
        '  if (d.y > 0.0) { vec2 cp = d.xz / (d.y + 0.12) * 1.1 + vec2(uTime * 0.004, 0.0);',
        '    float cl = ruido(cp) * 0.58 + ruido(cp * 2.3 + 4.0) * 0.3 + ruido(cp * 5.7 + 9.0) * 0.12;',
        '    float nube = smoothstep(0.6, 0.84, cl) * smoothstep(0.02, 0.2, d.y);',
        '    col = mix(col, mix(vec3(1.0, 0.99, 0.97), vec3(0.16, 0.24, 0.34), uNight), nube * mix(0.72, 0.35, uNight)); }',
        '  float m = max(dot(d, uLuna), 0.0);',
        '  col += vec3(0.85, 0.9, 1.0) * (smoothstep(0.99965, 0.99985, m) * 1.4 + pow(m, 60.0) * 0.08) * uNight;',
        '  gl_FragColor = vec4(col, 1.0);',
        '  #include <tonemapping_fragment>',
        '  #include <colorspace_fragment>',
        '}'
      ].join('\n')
    });
    var cielo = new THREE.Mesh(new THREE.SphereGeometry(3500, 32, 16), matCielo);
    cielo.renderOrder = -10; cielo.frustumCulled = false;
    scene.add(cielo);

    /* ------------------------------------------------------ geometría base */
    var Z_BORDE = 4.0;           // borde de la terraza (hacia el mar)
    var NX = 56, NZ = 14;

    function geoDinamica(n, indices) {
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage));
      g.setIndex(indices);
      return g;
    }
    /* Marco: rectángulo con hueco rectangular (4 bandas), normal hacia arriba */
    function crearMarco() {
      var idx = [];
      for (var q = 0; q < 4; q++) { var o = q * 4; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
      var g = geoDinamica(16, idx);
      var n = g.attributes.normal.array;
      for (var i = 0; i < 16; i++) n[i * 3 + 1] = 1;
      return g;
    }
    function ponerQuad(pos, uv, q, x0, z0, x1, z1, y, esc) {
      var o = q * 4, pts = [x0, z0, x0, z1, x1, z0, x1, z1];
      for (var k = 0; k < 4; k++) {
        pos[(o + k) * 3] = pts[k * 2]; pos[(o + k) * 3 + 1] = y; pos[(o + k) * 3 + 2] = pts[k * 2 + 1];
        uv[(o + k) * 2] = pts[k * 2] / esc; uv[(o + k) * 2 + 1] = pts[k * 2 + 1] / esc;
      }
    }
    function actualizarMarco(g, ex, ix, y, esc) { // ex/ix = [x0, z0, x1, z1]
      var pos = g.attributes.position.array, uv = g.attributes.uv.array;
      var iz0 = Math.max(ix[1], ex[1]), iz1 = Math.min(ix[3], ex[3]);
      ponerQuad(pos, uv, 0, ex[0], ex[1], ex[2], iz0, y, esc);
      ponerQuad(pos, uv, 1, ex[0], iz1, ex[2], ex[3], y, esc);
      ponerQuad(pos, uv, 2, ex[0], iz0, Math.max(ix[0], ex[0]), iz1, y, esc);
      ponerQuad(pos, uv, 3, Math.min(ix[2], ex[2]), iz0, ex[2], iz1, y, esc);
      g.attributes.position.needsUpdate = true; g.attributes.uv.needsUpdate = true;
      g.computeBoundingSphere();
    }
    function crearRect() { // rectángulo simple (1 quad)
      var g = geoDinamica(4, [0, 1, 2, 2, 1, 3]);
      var n = g.attributes.normal.array; for (var i = 0; i < 4; i++) n[i * 3 + 1] = 1;
      return g;
    }
    function actualizarRect(g, r, y, esc) {
      ponerQuad(g.attributes.position.array, g.attributes.uv.array, 0, r[0], r[1], r[2], r[3], y, esc);
      g.attributes.position.needsUpdate = true; g.attributes.uv.needsUpdate = true; g.computeBoundingSphere();
    }

    /* Vaso: suelo en rejilla + 4 paredes, topología fija y posiciones vivas */
    var nSuelo = (NX + 1) * (NZ + 1), nParX = 2 * (NX + 1), nParZ = 2 * (NZ + 1);
    var oCerca = nSuelo, oLejos = oCerca + nParX, oIzq = oLejos + nParX, oDer = oIzq + nParZ;
    var geoVaso = (function () {
      var idx = [], i, j;
      for (i = 0; i < NX; i++) for (j = 0; j < NZ; j++) {
        var a = i * (NZ + 1) + j, b = a + 1, c = a + NZ + 1, d = c + 1;
        idx.push(a, b, c, c, b, d);
      }
      for (i = 0; i < NX; i++) { var b0 = oCerca + i, t0 = oCerca + NX + 1 + i; idx.push(b0, b0 + 1, t0, t0, b0 + 1, t0 + 1); }
      for (i = 0; i < NX; i++) { var b1 = oLejos + i, t1 = oLejos + NX + 1 + i; idx.push(b1, t1, b1 + 1, t1, t1 + 1, b1 + 1); }
      for (j = 0; j < NZ; j++) { var b2 = oIzq + j, t2 = oIzq + NZ + 1 + j; idx.push(b2, t2, b2 + 1, t2, t2 + 1, b2 + 1); }
      for (j = 0; j < NZ; j++) { var b3 = oDer + j, t3 = oDer + NZ + 1 + j; idx.push(b3, b3 + 1, t3, t3, b3 + 1, t3 + 1); }
      return geoDinamica(oDer + nParZ, idx);
    })();
    function actualizarVaso(L, W, D, playa, topeLejos) {
      var p = geoVaso.attributes.position.array, k = 0, i, j, r, x, y;
      var x0 = -L / 2, z0 = -W / 2, tope = -0.02;
      var prof = new Float32Array(NX + 1);
      for (i = 0; i <= NX; i++) prof[i] = -profundidad(x0 + L * i / NX, L, D, playa);
      for (i = 0; i <= NX; i++) {
        x = x0 + L * i / NX;
        for (j = 0; j <= NZ; j++) { p[k++] = x; p[k++] = prof[i]; p[k++] = z0 + W * j / NZ; }
      }
      for (r = 0; r < 2; r++) for (i = 0; i <= NX; i++) { y = r ? tope : Math.min(prof[i], tope); p[k++] = x0 + L * i / NX; p[k++] = y; p[k++] = z0; }
      for (r = 0; r < 2; r++) for (i = 0; i <= NX; i++) { y = r ? topeLejos : Math.min(prof[i], topeLejos); p[k++] = x0 + L * i / NX; p[k++] = y; p[k++] = -z0; }
      for (r = 0; r < 2; r++) for (j = 0; j <= NZ; j++) { p[k++] = x0; p[k++] = r ? tope : Math.min(prof[0], tope); p[k++] = z0 + W * j / NZ; }
      for (r = 0; r < 2; r++) for (j = 0; j <= NZ; j++) { p[k++] = -x0; p[k++] = r ? tope : Math.min(prof[NX], tope); p[k++] = z0 + W * j / NZ; }
      geoVaso.attributes.position.needsUpdate = true;
      geoVaso.computeVertexNormals();
      geoVaso.computeBoundingSphere();
    }
    var vaso = new THREE.Mesh(geoVaso, matVaso);
    vaso.frustumCulled = false;
    scene.add(vaso);

    /* Escalera de obra: 3 peldaños que suben desde el fondo */
    var peldanos = [0, 1, 2].map(function () {
      var m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matVaso);
      m.frustumCulled = false; scene.add(m); return m;
    });

    /* Lámina de agua */
    var geoPlano = new THREE.PlaneGeometry(1, 1); geoPlano.rotateX(-Math.PI / 2);
    var agua = new THREE.Mesh(geoPlano, matAgua);
    agua.renderOrder = 2;
    scene.add(agua);

    /* Desbordante: lámina que cae + canal */
    var matDesborde = crearMatCaida();
    var desborde = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), matDesborde);
    desborde.renderOrder = 3;
    scene.add(desborde);
    var canal = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.revoco);
    canal.receiveShadow = true; scene.add(canal);
    var aguaCanal = new THREE.Mesh(geoPlano, mat.aguaCanal);
    scene.add(aguaCanal);

    /* Cascada: muro, caño y lámina curva */
    var grupoCascada = new THREE.Group(); scene.add(grupoCascada);
    var muroCascada = new THREE.Mesh(RBG ? new RBG(0.38, 1.15, 2.3, 3, 0.05) : new THREE.BoxGeometry(0.38, 1.15, 2.3), mat.revoco);
    muroCascada.castShadow = true; muroCascada.receiveShadow = true;
    muroCascada.position.set(0.19, 0.575, 0);
    var cano = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 1.3), mat.acero);
    cano.position.set(-0.2, 0.96, 0);
    var matCascada = crearMatCaida(); matCascada.uniforms.uVel.value = 4.2; matCascada.uniforms.uAncho.value = 1.2; matCascada.uniforms.uAlto.value = 1.25;
    var geoCascada = (function () {
      var segs = 14, pos = [], uv = [], idx = [];
      for (var s = 0; s <= segs; s++) {
        var t = s / segs;
        for (var w = 0; w <= 1; w++) {
          pos.push(-0.42 - 0.5 * t, 0.95 - 1.12 * t * t, (w - 0.5) * 1.2);
          uv.push(w, 1 - t);
        }
        if (s < segs) { var a = s * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      return g;
    })();
    var laminaCascada = new THREE.Mesh(geoCascada, matCascada);
    laminaCascada.renderOrder = 3;
    grupoCascada.add(muroCascada, cano, laminaCascada);

    /* Suelo: césped con hueco, pavimento con hueco, tierra de obra y parche de césped */
    var cesped = new THREE.Mesh(crearMarco(), mat.cesped); cesped.receiveShadow = true; scene.add(cesped);
    var pavimento = new THREE.Mesh(crearMarco(), mat.suelo); pavimento.receiveShadow = true; scene.add(pavimento);
    var tierraObra = new THREE.Mesh(crearMarco(), mat.tierra); tierraObra.receiveShadow = true; scene.add(tierraObra);
    var parcheCesped = new THREE.Mesh(crearRect(), mat.cesped); parcheCesped.receiveShadow = true; scene.add(parcheCesped);
    var trazo = new THREE.Mesh(crearMarco(), mat.pintura); scene.add(trazo);

    /* Coronación (albardilla): piezas instanciadas */
    var MAX_PIEZAS = 96;
    var geoPieza = RBG ? new RBG(1, 0.05, 0.33, 2, 0.014) : new THREE.BoxGeometry(1, 0.05, 0.33);
    var piezas = new THREE.InstancedMesh(geoPieza, mat.coronacion, MAX_PIEZAS);
    piezas.castShadow = true; piezas.receiveShadow = true; piezas.frustumCulled = false;
    piezas.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(piezas);
    var listaPiezas = []; // {x, z, len, rot}

    /* Terraza: muro de contención, pretil y ladera */
    var muroIzq = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.revoco);
    var muroCen = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.revoco);
    var muroDer = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.revoco);
    var pretilIzq = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.revoco);
    var pretilDer = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.revoco);
    [muroIzq, muroCen, muroDer, pretilIzq, pretilDer].forEach(function (m) { m.castShadow = true; m.receiveShadow = true; scene.add(m); });
    /* Bajo el muro, la ladera cae hacia la costa: matorral, pinos y una franja de arena junto al mar.
       Desde el jardín queda oculta por el pretil, así el agua parece seguir hasta el horizonte. */
    var ruido2 = function (x, y) {
      var xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi;
      var h = function (a, b) { var s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
      u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
    };
    // perfil: cae deprisa junto al muro (oculto tras el pretil) y se tiende al llegar a la costa
    var alturaLadera = function (x, zr) {
      var t = clamp((zr - 1.5) / 115, 0, 1);
      return -3.02 - 45 * (1 - (1 - t) * (1 - t)) + (ruido2(x * 0.018, zr * 0.03) - 0.5) * 6 * suave(4, 34, zr);
    };
    var geoLadera = new THREE.PlaneGeometry(6000, 260, 200, 60);
    geoLadera.rotateX(-Math.PI / 2);
    (function () {
      var p = geoLadera.attributes.position, cols = new Float32Array(p.count * 3), c = new THREE.Color();
      var cMat = C('#93A170'), cPino = C('#5E7452'), cSeco = C('#C2B98F'), cArena = C('#E4D8B4');
      for (var i = 0; i < p.count; i++) {
        var x = p.getX(i), zr = p.getZ(i) + 130;
        var y = alturaLadera(x, zr);
        p.setXYZ(i, x, y, zr + Z_BORDE + 0.28);
        var n1 = ruido2(x * 0.05 + 11, zr * 0.07), n2 = ruido2(x * 0.13 + 40, zr * 0.16 + 9);
        c.copy(cMat).lerp(cPino, suave(0.5, 0.74, n1) * 0.9).lerp(cSeco, suave(0.6, 0.84, n2) * 0.55);
        c.lerp(cArena, clamp((-39.2 - y) / 1.4, 0, 1));
        cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
      }
      geoLadera.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      geoLadera.computeVertexNormals();
    })();
    var laderaMar = new THREE.Mesh(geoLadera, std({ vertexColors: true, roughness: 1 }));
    laderaMar.frustumCulled = false;
    scene.add(laderaMar);
    /* Pinos sueltos por la ladera (más abajo de lo que se ve desde el jardín) */
    var N_PINOS = 80, rPin = aleatorio(83), tonosPino = ['#4E6946', '#5C7650', '#6A7F55'].map(function (h) { return C(h); });
    var pinos = new THREE.InstancedMesh(abollar(new THREE.IcosahedronGeometry(1, 2), 0.22, 84), std({ color: '#FFFFFF', roughness: 1 }), N_PINOS);
    pinos.frustumCulled = false;
    (function () {
      var m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pp = new THREE.Vector3(), ey = new THREE.Vector3(0, 1, 0);
      for (var i = 0; i < N_PINOS; i++) {
        var x = (rPin() - 0.5) * 520, zr = 14 + rPin() * 56, e = 1.5 + rPin() * 1.3;
        q.setFromAxisAngle(ey, rPin() * 6); s.set(e * 1.3, e * 0.78, e * 1.2); pp.set(x, alturaLadera(x, zr) + e * 0.55, zr + Z_BORDE + 0.28);
        pinos.setMatrixAt(i, m.compose(pp, q, s));
        pinos.setColorAt(i, tonosPino[i % 3]);
      }
    })();
    scene.add(pinos);
    var mar = new THREE.Mesh(new THREE.PlaneGeometry(9000, 6000), mat.mar);
    mar.rotation.x = -Math.PI / 2; mar.position.set(0, -42, 3030);
    scene.add(mar);
    /* Sierras y cabos: siluetas de cresta con ruido; la niebla las aclara con la distancia */
    var matSierra = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide });
    function crearSierra(x0, x1, z, base, alto, semilla, colCresta, colPie, perfil) {
      var r = aleatorio(semilla), N = 48, v = [], i;
      for (i = 0; i <= N + 1; i++) v.push(r());
      var n1 = function (t, f, o) { var x = (t * f + o) % N, j = Math.floor(x), k = x - j; k = k * k * (3 - 2 * k); return v[j] * (1 - k) + v[j + 1] * k; };
      var seg = 180, pos = [], col = [], idx = [], cA = C(colCresta), cB = C(colPie);
      for (var s = 0; s <= seg; s++) {
        var t = s / seg, x = lerp(x0, x1, t);
        var h = alto * (0.52 * n1(t, 4, 0) + 0.3 * n1(t, 11, 7) + 0.18 * n1(t, 29, 19)) * (perfil ? perfil(t) : 1);
        pos.push(x, base + h, z, x, base - 80, z);
        col.push(cA.r, cA.g, cA.b, cB.r, cB.g, cB.b);
        if (s < seg) { var a = s * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      var m = new THREE.Mesh(g, matSierra); m.frustumCulled = false;
      scene.add(m);
      return m;
    }
    // la costa sigue hacia levante: un cabo largo que baja al mar
    crearSierra(700, 3900, 2500, -42, 340, 5, '#7F989A', '#A9C2C6', function (t) { return suave(0, 0.3, t) * (0.55 + 0.45 * t); });
    crearSierra(-3900, -1100, 2900, -42, 260, 8, '#86A0A3', '#AFC6CA', function (t) { return suave(1, 0.6, t) * (0.6 + 0.4 * (1 - t)); });
    /* Tierra adentro (se ve desde el mar): campo y dos capas de sierra */
    var campo = new THREE.Mesh(new THREE.PlaneGeometry(6000, 3000), mat.ladera);
    campo.rotation.x = -Math.PI / 2; campo.position.set(0, -0.05, -1660);
    scene.add(campo);
    crearSierra(-3200, 3200, -980, 0, 240, 13, '#738F72', '#93A889');
    crearSierra(-4200, 4200, -1950, -10, 640, 21, '#8DA3AE', '#A9BDC4');

    /* Casa encalada con pérgola */
    var casa = new THREE.Group(); scene.add(casa);
    (function () {
      var vol = new THREE.Mesh(new THREE.BoxGeometry(11, 3.4, 8.5), mat.revoco); vol.position.set(15.5, 1.7, -11.5);
      var alto = new THREE.Mesh(new THREE.BoxGeometry(6.5, 3.1, 5.5), mat.revoco); alto.position.set(17.5, 4.95, -12.5);
      var vent = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.4, 5.8), mat.cristal); vent.position.set(9.97, 1.3, -11.2);
      var vent2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.7, 3.2), mat.cristal); vent2.position.set(14.22, 5.0, -12.3);
      var cornisa = new THREE.Mesh(new THREE.BoxGeometry(11.3, 0.18, 8.8), mat.revocoSombra); cornisa.position.set(15.5, 3.45, -11.5);
      [vol, alto, cornisa].forEach(function (m) { m.castShadow = true; m.receiveShadow = true; });
      casa.add(vol, alto, vent, vent2, cornisa);
      for (var i = 0; i < 6; i++) {
        var viga = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.12), mat.madera);
        viga.position.set(8.4, 2.95, -14.6 + i * 1.25); viga.castShadow = true; casa.add(viga);
      }
      [[6.8, -14.6], [6.8, -8.35]].forEach(function (p) {
        var poste = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.95, 0.14), mat.madera);
        poste.position.set(p[0], 1.475, p[1]); poste.castShadow = true; casa.add(poste);
      });
      var largu = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 6.5), mat.madera);
      largu.position.set(6.8, 3.0, -11.5); casa.add(largu);
    })();
    /* La casa queda al fondo del jardín, de cara al mar: solo se ve al mirar desde el mar */
    casa.rotation.y = Math.PI / 2;
    casa.position.set(7.5, 0, -26.5);

    /* Vegetación mediterránea */
    var rv = aleatorio(21);
    function abollar(geo, fuerza, semilla) {
      var r = aleatorio(semilla), p = geo.attributes.position, v = new THREE.Vector3();
      var desp = {};
      for (var i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        var clave = v.x.toFixed(3) + ',' + v.y.toFixed(3) + ',' + v.z.toFixed(3);
        if (desp[clave] === undefined) desp[clave] = 1 + (r() - 0.5) * fuerza;
        v.multiplyScalar(desp[clave]);
        p.setXYZ(i, v.x, v.y, v.z);
      }
      geo.computeVertexNormals();
      return geo;
    }
    function crearPalmera(alto, curva, semilla) {
      var g = new THREE.Group();
      var tr = new THREE.CylinderGeometry(0.13, 0.21, alto, 9, 14);
      var p = tr.attributes.position;
      for (var i = 0; i < p.count; i++) {
        var y = p.getY(i) + alto / 2, t = y / alto;
        p.setXYZ(i, p.getX(i) + curva * t * t, y, p.getZ(i));
      }
      tr.computeVertexNormals();
      var tronco = new THREE.Mesh(tr, mat.tronco); tronco.castShadow = true; g.add(tronco);
      var r = aleatorio(semilla), pos = [], idx = [], base = 0;
      var cima = new THREE.Vector3(curva, alto, 0);
      for (var f = 0; f < 15; f++) {
        var ang = f / 15 * Math.PI * 2 + r() * 0.3, lv = 0.35 + r() * 0.5;
        var largo = 2.2 + r() * 0.8, caida = 1.0 + r() * 0.6;
        var dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)), lado = new THREE.Vector3(-dir.z, 0, dir.x);
        for (var s = 0; s <= 8; s++) {
          var t2 = s / 8;
          var c = cima.clone().addScaledVector(dir, t2 * largo).add(new THREE.Vector3(0, lv * t2 * 1.4 - caida * t2 * t2, 0));
          var ancho = 0.34 * Math.pow(Math.sin(Math.PI * Math.min(t2 * 1.15, 1)), 0.7);
          var a1 = c.clone().addScaledVector(lado, ancho).add(new THREE.Vector3(0, -0.07, 0));
          var a2 = c.clone().addScaledVector(lado, -ancho).add(new THREE.Vector3(0, -0.07, 0));
          pos.push(a1.x, a1.y, a1.z, c.x, c.y + 0.02, c.z, a2.x, a2.y, a2.z);
          if (s < 8) { var o = base + s * 3; idx.push(o, o + 3, o + 1, o + 1, o + 3, o + 4, o + 1, o + 4, o + 2, o + 2, o + 4, o + 5); }
        }
        base += 27;
      }
      var hg = new THREE.BufferGeometry();
      hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hg.setIndex(idx); hg.computeVertexNormals();
      var hojas = new THREE.Mesh(hg, mat.palmera); hojas.castShadow = true; g.add(hojas);
      return g;
    }
    function crearOlivo(semilla) {
      var g = new THREE.Group(), r = aleatorio(semilla);
      for (var i = 0; i < 3; i++) {
        var t = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.17, 2.2, 7), mat.tronco);
        t.position.set((r() - 0.5) * 0.3, 1.0, (r() - 0.5) * 0.3); t.rotation.set((r() - 0.5) * 0.5, r() * 3, (r() - 0.5) * 0.5);
        t.castShadow = true; g.add(t);
      }
      for (var k = 0; k < 8; k++) {
        var b = new THREE.Mesh(abollar(new THREE.IcosahedronGeometry(0.7 + r() * 0.45, 2), 0.28, semilla + k), mat.olivo);
        b.position.set((r() - 0.5) * 2.2, 2.3 + r() * 0.9, (r() - 0.5) * 2.0); b.scale.y = 0.72;
        b.castShadow = true; g.add(b);
      }
      return g;
    }
    function crearCipres(alto) {
      var pts = [];
      for (var i = 0; i <= 12; i++) { var t = i / 12; pts.push(new THREE.Vector2(0.62 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.98 + 0.02)), 0.75) * (1 - t * 0.35), t * alto)); }
      var m = new THREE.Mesh(abollar(new THREE.LatheGeometry(pts, 10), 0.08, 7), mat.cipres);
      m.castShadow = true; return m;
    }
    function crearArbusto(semilla, esc, matA) {
      var m = new THREE.Mesh(abollar(new THREE.SphereGeometry(0.6, 12, 8), 0.22, semilla), matA || mat.arbusto);
      m.scale.set(esc * 1.15, esc * 0.62, esc); m.castShadow = true; return m;
    }
    var palmera1 = crearPalmera(6.4, 0.65, 4); scene.add(palmera1);
    var palmera2 = crearPalmera(5.3, 0.45, 8); palmera2.rotation.y = 0.7; scene.add(palmera2);
    var olivo = crearOlivo(15); olivo.position.set(-14.5, 0, -3.2); scene.add(olivo);
    [-14, -10.8, -7.6].forEach(function (z, i) { var c = crearCipres(5.4 + (i % 3) * 0.7); c.position.set(-18, 0, z); scene.add(c); });
    // arbustos y buganvilla junto al pretil, solo del lado del solárium (en la portada quedan lejos del titular)
    var matFlor = std({ color: '#C64A86', roughness: 1 });
    for (var ia = 0; ia < 7; ia++) {
      var arb = crearArbusto(30 + ia, 0.8 + rv() * 0.55, (ia === 1 || ia === 4) ? matFlor : null);
      arb.position.set(-(11 + ia * 1.5 + rv() * 0.8), 0.12, Z_BORDE - 0.75 - rv() * 0.45);
      scene.add(arb);
    }

    /* Mobiliario: tumbonas, sombrilla, faroles, caseta de depuradora y bomba de calor */
    function caja(w, h, d, m, r) { return new THREE.Mesh(RBG && r ? new RBG(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d), m); }
    function crearTumbona() {
      var g = new THREE.Group();
      var marco = caja(1.95, 0.08, 0.68, mat.blanco, 0.03); marco.position.set(0, 0.3, 0);
      var cojin = caja(1.25, 0.1, 0.62, mat.cojin, 0.045); cojin.position.set(-0.3, 0.39, 0);
      var resp = caja(0.74, 0.1, 0.62, mat.cojin, 0.045); resp.position.set(0.6, 0.6, 0); resp.rotation.z = 0.6;
      var toalla = caja(0.6, 0.025, 0.5, mat.flotador, 0.01); toalla.position.set(0.58, 0.67, 0); toalla.rotation.z = 0.6;
      g.add(marco, cojin, resp, toalla);
      [[-0.85, -0.28], [-0.85, 0.28], [0.85, -0.28], [0.85, 0.28]].forEach(function (p) {
        var pata = caja(0.05, 0.28, 0.05, mat.blanco); pata.position.set(p[0], 0.14, p[1]); g.add(pata);
      });
      g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      return g;
    }
    function coloresPorSector(geo, sectores, colA, colB, eje) {
      var g = geo.toNonIndexed(), p = g.attributes.position, cols = new Float32Array(p.count * 3);
      for (var f = 0; f < p.count / 3; f++) {
        var cx = 0, cz = 0;
        for (var v = 0; v < 3; v++) { cx += p.getX(f * 3 + v); cz += eje === 'xy' ? p.getY(f * 3 + v) : p.getZ(f * 3 + v); }
        var ang = Math.atan2(cz, cx) + Math.PI;
        var c = (Math.floor(ang / (Math.PI * 2) * sectores) % 2) ? colA : colB;
        for (v = 0; v < 3; v++) cols.set([c.r, c.g, c.b], (f * 3 + v) * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      g.computeVertexNormals();
      return g;
    }
    var colSol = C('#FFC83D'), colBlanco = C('#FAFAF6');
    function crearSombrilla() {
      var g = new THREE.Group();
      var palo = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 2.4, 8), mat.blanco); palo.position.y = 1.2;
      var tela = new THREE.Mesh(coloresPorSector(new THREE.ConeGeometry(1.35, 0.42, 8, 1, true), 8, colSol, colBlanco, 'xz'), mat.vertices);
      tela.position.y = 2.28; tela.castShadow = true;
      var pie = caja(0.42, 0.08, 0.42, mat.gris, 0.02); pie.position.y = 0.04;
      g.add(palo, tela, pie); palo.castShadow = true;
      return g;
    }
    /* Solárium en el extremo de la zona de pie: no tapa la piscina desde el jardín */
    var mobiliario = new THREE.Group(); scene.add(mobiliario);
    var tumbona1 = crearTumbona(), tumbona2 = crearTumbona(), sombrilla = crearSombrilla();
    tumbona1.rotation.y = Math.PI; tumbona2.rotation.y = Math.PI - 0.08;
    mobiliario.add(tumbona1, tumbona2, sombrilla);

    var flotador = new THREE.Mesh(coloresPorSector(new THREE.TorusGeometry(0.36, 0.12, 14, 40), 8, colSol, colBlanco, 'xy'),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));
    flotador.geometry.rotateX(Math.PI / 2);
    scene.add(flotador);

    var faroles = [0, 1, 2, 3].map(function () {
      var g = new THREE.Group();
      var cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.5, 10), mat.farol); cuerpo.position.y = 0.25;
      var luz = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.09, 10), mat.faroLuz); luz.position.y = 0.43;
      g.add(cuerpo, luz); cuerpo.castShadow = true; scene.add(g); return g;
    });

    var caseta = new THREE.Group(); scene.add(caseta);
    (function () {
      var cuerpo = caja(1.7, 1.4, 1.3, mat.revoco, 0.04); cuerpo.position.y = 0.7;
      var techo = caja(1.9, 0.12, 1.5, mat.revocoSombra, 0.03); techo.position.y = 1.46;
      var puerta = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.1, 0.03), mat.oscuro); puerta.position.set(0.2, 0.6, 0.66);
      var rejilla = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.03), mat.gris); rejilla.position.set(-0.45, 1.05, 0.66);
      [cuerpo, techo].forEach(function (m) { m.castShadow = true; m.receiveShadow = true; });
      caseta.add(cuerpo, techo, puerta, rejilla);
    })();
    caseta.position.set(-12.2, 0, -7.2);
    var bombaCalor = new THREE.Group(); scene.add(bombaCalor);
    (function () {
      var cuerpo = caja(0.98, 0.74, 0.4, mat.gris, 0.03); cuerpo.position.y = 0.37; cuerpo.castShadow = true;
      var vent = new THREE.Mesh(new THREE.CircleGeometry(0.25, 28), mat.oscuro); vent.position.set(-0.17, 0.38, 0.205);
      var aro = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.02, 6, 28), mat.acero); aro.position.copy(vent.position);
      bombaCalor.add(cuerpo, vent, aro);
    })();
    bombaCalor.position.set(-10.6, 0, -6.95);

    /* Obra: estacas, cordel, montón de tierra y ferralla */
    var estacas = []; for (var ie = 0; ie < 8; ie++) { var es = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.7, 0.05), mat.estaca); es.castShadow = true; scene.add(es); estacas.push(es); }
    var cordeles = []; for (var ic = 0; ic < 4; ic++) { var co = new THREE.Mesh(new THREE.BoxGeometry(1, 0.014, 0.014), mat.cordel); scene.add(co); cordeles.push(co); }
    var monton = new THREE.Mesh(abollar(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0.18, 77), mat.tierra);
    monton.castShadow = true; monton.receiveShadow = true; scene.add(monton);
    var ferralla = new THREE.LineSegments(new THREE.BufferGeometry(), mat.ferralla);
    ferralla.frustumCulled = false; scene.add(ferralla);
    var nFerralla = 0;

    /* Jardín: pasos de piedra hacia la casa y un arriate de lavanda junto al pretil */
    var tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3(), EJE_Y = new THREE.Vector3(0, 1, 0);
    var N_PASOS = 13;
    var pasos = new THREE.InstancedMesh(abollar(new THREE.CylinderGeometry(0.3, 0.31, 0.06, 11, 1), 0.22, 41), mat.piedraCamino, N_PASOS);
    pasos.receiveShadow = true; pasos.frustumCulled = false; scene.add(pasos);
    var rPasos = aleatorio(57), formaPasos = [];
    for (var ip = 0; ip < N_PASOS; ip++) formaPasos.push({ rot: rPasos() * 3, sx: 0.92 + rPasos() * 0.3, sz: 0.74 + rPasos() * 0.24, dx: (rPasos() - 0.5) * 0.2 });
    // lavanda: mata gris verdosa y un abanico de espigas moradas
    var N_LAV = 26, N_ESP = 17;
    var lavHoja = new THREE.InstancedMesh(abollar(new THREE.SphereGeometry(0.3, 16, 10), 0.1, 61), mat.lavandaHoja, N_LAV);
    var lavFlor = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.025, 0.18, 2, 6), mat.lavandaFlor, N_LAV * N_ESP);
    [lavHoja, lavFlor].forEach(function (m) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); });
    var tonosLav = ['#8C6CCF', '#9D84DB', '#7A5FBF', '#A890E0'].map(function (h) { return C(h); });
    for (var ic2 = 0; ic2 < N_LAV * N_ESP; ic2++) lavFlor.setColorAt(ic2, tonosLav[ic2 % 4]);
    var rLav = aleatorio(71), formaLav = [];
    for (var il = 0; il < N_LAV; il++) {
      var esp = [];
      for (var ie2 = 0; ie2 < N_ESP; ie2++) {
        var fi = rLav() * Math.PI * 2, th = 0.1 + 0.55 * Math.pow(rLav(), 0.8), lg = 0.2 + rLav() * 0.12;
        var dir = new THREE.Vector3(Math.sin(th) * Math.cos(fi), Math.cos(th), Math.sin(th) * Math.sin(fi));
        esp.push({ dir: dir, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), lg: lg, s: 0.85 + rLav() * 0.3 });
      }
      formaLav.push({ e: 0.8 + rLav() * 0.4, dz: (rLav() - 0.5) * 0.2, dx: (rLav() - 0.5) * 0.24, rot: rLav() * 6, esp: esp });
    }
    function colocarJardin(pavFinal, obraRect, x1, fase) {
      var obras = fase < 5.8;
      var dentro = function (x, z) { return x > obraRect[0] - 0.35 && x < obraRect[2] + 0.35 && z > obraRect[1] - 0.35; };
      // camino: curva suave desde el borde del pavimento hacia la casa
      var ax = x1 - 1.0, az = pavFinal[1] - 0.5, bx = x1 - 1.9, bz = pavFinal[1] - 4.6, cx = x1 + 3.3, cz = pavFinal[1] - 9.2;
      var n = 0;
      for (var i = 0; i < N_PASOS; i++) {
        var t = i / (N_PASOS - 1), u = 1 - t, f = formaPasos[i];
        var px = u * u * ax + 2 * u * t * bx + t * t * cx + f.dx, pz = u * u * az + 2 * u * t * bz + t * t * cz;
        if (obras && dentro(px, pz)) continue;
        tmpQ.setFromAxisAngle(EJE_Y, f.rot); tmpS.set(f.sx, 1, f.sz); tmpP.set(px, -0.006, pz);
        pasos.setMatrixAt(n++, tmpM.compose(tmpP, tmpQ, tmpS));
      }
      pasos.count = n; pasos.instanceMatrix.needsUpdate = true;
      // lavanda: dos filas al tresbolillo junto al pretil, pasado el pavimento
      n = 0;
      var nf = 0;
      for (var k = 0; k < N_LAV; k++) {
        var fl = formaLav[k], fila = k % 2;
        var lx = pavFinal[2] + 0.75 + Math.floor(k / 2) * 0.64 + fila * 0.32 + fl.dx, lz = Z_BORDE - 0.5 - fila * 0.54 + fl.dz;
        if (obras && lx < obraRect[2] + 1.6) continue;
        tmpQ.setFromAxisAngle(EJE_Y, fl.rot);
        tmpS.set(fl.e * 1.1, fl.e * 0.62, fl.e * 1.1); tmpP.set(lx, 0.1 * fl.e, lz);
        lavHoja.setMatrixAt(n++, tmpM.compose(tmpP, tmpQ, tmpS));
        for (var j = 0; j < N_ESP; j++) {
          var sp = fl.esp[j], e = fl.e;
          tmpP.set(lx + sp.dir.x * (0.1 + sp.lg) * e, 0.17 * e + sp.dir.y * sp.lg * e, lz + sp.dir.z * (0.1 + sp.lg) * e);
          tmpS.set(e * sp.s, e * sp.s, e * sp.s);
          lavFlor.setMatrixAt(nf++, tmpM.compose(tmpP, sp.q, tmpS));
        }
      }
      lavHoja.count = n; lavFlor.count = nf;
      lavHoja.instanceMatrix.needsUpdate = lavFlor.instanceMatrix.needsUpdate = true;
    }

    /* Modo noche: halo de luz sobre el agua y el pavimento (un «bloom» barato) */
    var matHalo = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uLedCol: U.uLedCol, uFuerza: { value: 0 }, uTam: { value: new THREE.Vector2(8, 4) }, uCentro: { value: new THREE.Vector2(0, 0) } },
      vertexShader: 'uniform vec2 uCentro; varying vec2 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz - uCentro; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: [
        'uniform vec3 uLedCol; uniform float uFuerza; uniform vec2 uTam; varying vec2 vP;',
        'void main(){ vec2 q = abs(vP) - uTam * 0.5; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);',
        '  float a = d < 0.0 ? 0.3 + 0.4 * exp(d * 1.3) : 0.7 * exp(-d * 0.9) + 0.3 * exp(-d * 3.5);',
        '  gl_FragColor = vec4(uLedCol * a * uFuerza, 1.0); }'
      ].join('\n')
    });
    var halo = new THREE.Mesh(geoPlano, matHalo);
    halo.renderOrder = 5; halo.frustumCulled = false; halo.visible = false;
    scene.add(halo);

    /* Focos LED en las paredes del vaso */
    var focos = [0, 1, 2, 3].map(function () { var m = new THREE.Mesh(new THREE.CircleGeometry(0.09, 20), mat.led); scene.add(m); return m; });

    /* Salpicadura */
    var N_GOTAS = 170;
    var geoGotas = new THREE.BufferGeometry();
    var posGotas = new Float32Array(N_GOTAS * 3), velGotas = new Float32Array(N_GOTAS * 3);
    for (var ig = 0; ig < N_GOTAS; ig++) posGotas[ig * 3 + 1] = -99;
    geoGotas.setAttribute('position', new THREE.BufferAttribute(posGotas, 3).setUsage(THREE.DynamicDrawUsage));
    var gotas = new THREE.Points(geoGotas, new THREE.PointsMaterial({ size: 0.075, map: texPunto, color: C('#EFFFFF'), transparent: true, depthWrite: false, opacity: 0.95 }));
    gotas.frustumCulled = false; gotas.renderOrder = 4; scene.add(gotas);
    var salpicando = false, ondaIdx = 0;

    /* Estrellas */
    var geoEstr = new THREE.BufferGeometry(), pe = [], re = aleatorio(99);
    for (var is = 0; is < 520; is++) {
      var th = re() * Math.PI * 2, ph = Math.acos(0.06 + re() * 0.94);
      pe.push(Math.sin(ph) * Math.cos(th) * 3000, Math.cos(ph) * 3000, Math.sin(ph) * Math.sin(th) * 3000);
    }
    geoEstr.setAttribute('position', new THREE.Float32BufferAttribute(pe, 3));
    var matEstr = new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, color: C('#DDE9FF'), transparent: true, opacity: 0, fog: false, depthWrite: false });
    var estrellas = new THREE.Points(geoEstr, matEstr); estrellas.renderOrder = -9; estrellas.frustumCulled = false;
    scene.add(estrellas);

    /* ------------------------------------------------------- estado vivo */
    var cfg = (AQF.config) || { tipo: 'clasica', largo: 8, ancho: 4, prof: 1.6, gresite: 'turquesa', coronacion: 'piedra-clara', extras: {} };
    var verDeDia = false;
    var objetivo = {}, actual = {};
    function leerObjetivo() {
      var ex = cfg.extras || {};
      objetivo.L = cfg.largo; objetivo.W = cfg.ancho; objetivo.D = cfg.prof;
      objetivo.inf = cfg.tipo === 'desbordante' ? 1 : 0;
      objetivo.playa = cfg.tipo === 'playa' ? 1 : 0;
      objetivo.casc = (cfg.tipo === 'cascada' || ex.cascada) ? 1 : 0;
      objetivo.esc = ex.escalera ? 1 : 0;
      objetivo.bomba = ex.bombaCalor ? 1 : 0;
      objetivo.led = ex.led ? 1 : 0;
    }
    leerObjetivo();
    Object.keys(objetivo).forEach(function (k) { actual[k] = objetivo[k]; });
    var colGres = { a: C('#24B3C2'), b: C('#43C7D3'), c: C('#158DA0'), junta: C('#D0EBEE'), agua: C('#3CC8D4'), fondo: C('#077A8E') };
    var colGresObj = {};
    function leerColores() {
      var g = GRESITES[cfg.gresite] || GRESITES.turquesa;
      ['a', 'b', 'c', 'junta', 'agua', 'fondo'].forEach(function (k) { colGresObj[k] = C(g[k]); });
      var co = CORONACIONES[cfg.coronacion] || CORONACIONES['piedra-clara'];
      mat.coronacion.color.set(co.color); mat.coronacion.map = co.madera ? texTarima : texLosas; mat.coronacion.needsUpdate = true;
      mat.suelo.color.set(co.suelo); mat.suelo.map = co.madera ? texTarima : texLosas; mat.suelo.needsUpdate = true;
      escalaSuelo = co.madera ? 1.1 : 2.4;
      sombraSucia = true;
    }
    var escalaSuelo = 2.4, sombraSucia = true;
    leerColores();
    ['a', 'b', 'c', 'junta', 'agua', 'fondo'].forEach(function (k) { colGres[k].copy(colGresObj[k]); });

    doc.addEventListener('aqf:piscina', function (e) {
      if (e.detail) cfg = e.detail;
      leerObjetivo(); leerColores();
      if (RM) { Object.keys(objetivo).forEach(function (k) { actual[k] = objetivo[k]; }); ['a', 'b', 'c', 'junta', 'agua', 'fondo'].forEach(function (k) { colGres[k].copy(colGresObj[k]); }); }
      geoSucia = true; despertar();
    });
    doc.addEventListener('aqf:dianoche', function (e) { verDeDia = !!(e.detail && e.detail.dia); despertar(); });

    /* ------------------------------------------------- disposición (layout) */
    var geoSucia = true;
    var marco = { x0: -4, x1: 4, z0: -1.4, z1: 2.6, cz: 0.6, nivel: -0.14 };
    function disponer(fase) {
      // fase: obra 0..8 (8 = terminada)
      var L = actual.L, W = actual.W, D = actual.D, inf = actual.inf, playa = actual.playa;
      var retranqueo = 1.4 * (1 - inf);
      var zLejos = Z_BORDE - retranqueo, cz = zLejos - W / 2;
      var x0 = -L / 2, x1 = L / 2, z0 = cz - W / 2, z1 = zLejos;
      var nivel = -0.14 + 0.105 * inf;
      marco = { x0: x0, x1: x1, z0: z0, z1: z1, cz: cz, nivel: nivel, L: L, W: W, D: D };

      var topeLejos = -0.02 - 0.02 * inf;
      actualizarVaso(L, W, D, playa, topeLejos);
      vaso.position.set(0, 0, cz);
      matVaso.uniforms.uSpan.value.set(x0, x1);

      // fases de obra
      var f = function (k) { return clamp(fase - k, 0, 1); };
      var exc = suave(0.05, 0.85, f(1));
      matVaso.uniforms.uExc.value = Math.max(exc, 0.0001);
      vaso.visible = fase >= 1;
      matVaso.uniforms.uHorm.value = suave(0.1, 0.9, f(3));
      matVaso.uniforms.uImp.value = suave(0.05, 0.45, f(4));
      matVaso.uniforms.uGres.value = suave(0.45, 0.95, f(4));

      // rectángulos: solárium de 3 m en el extremo de la zona de pie (-x)
      var mN = 1.8, mO = 3.0, mE = 1.4;
      var pavFinal = [x0 - mO, z0 - mN, x1 + mE, Z_BORDE];
      var obraRect = [pavFinal[0] - 1.2, pavFinal[1] - 1.2, pavFinal[2] + 1.8, Z_BORDE];
      palmera1.position.set(pavFinal[0] - 1.3, 0, Z_BORDE - 1.2);
      palmera2.position.set(pavFinal[0] - 2.9, 0, Z_BORDE - 3.6);
      var piscinaRect = [x0, z0, x1, z1];
      var crece = suave(0.1, 0.8, f(5));
      var pavRect = [lerp(x0, pavFinal[0], crece), lerp(z0, pavFinal[1], crece), lerp(x1, pavFinal[2], crece), lerp(z1, pavFinal[3], crece)];
      var cierre = suave(0.55, 1, f(5));
      var huecoCesped = fase >= 1 ? [lerp(obraRect[0], pavFinal[0], cierre), lerp(obraRect[1], pavFinal[1], cierre), lerp(obraRect[2], pavFinal[2], cierre), Z_BORDE] : pavFinal;
      actualizarMarco(cesped.geometry, [-150, -160, 150, Z_BORDE], fase >= 1 ? huecoCesped : obraRect, -0.015, 4);
      parcheCesped.visible = fase < 1;
      if (fase < 1) actualizarRect(parcheCesped.geometry, obraRect, -0.015, 4);
      tierraObra.visible = fase >= 1 && fase < 6;
      if (tierraObra.visible) {
        var abre = suave(0, 0.6, f(1));
        var tr = [lerp(x0, obraRect[0], abre), lerp(z0, obraRect[1], abre), lerp(x1, obraRect[2], abre), lerp(z1, obraRect[3], abre)];
        actualizarMarco(tierraObra.geometry, [lerp(tr[0], huecoCesped[0], cierre), lerp(tr[1], huecoCesped[1], cierre), lerp(tr[2], huecoCesped[2], cierre), tr[3]], piscinaRect, -0.008, 3);
      }
      pavimento.visible = fase >= 5;
      if (pavimento.visible) actualizarMarco(pavimento.geometry, pavRect, piscinaRect, 0, escalaSuelo);
      colocarJardin(pavFinal, obraRect, x1, fase);

      // replanteo: estacas, cordel y trazo
      var rep = f(0), quitar = suave(0.0, 0.25, f(1));
      var esquinas = [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [0, z0], [x1, cz], [0, z1], [x0, cz]];
      estacas.forEach(function (e, i) {
        var s = suave(i * 0.05, i * 0.05 + 0.25, rep) * (1 - quitar);
        e.visible = s > 0.01;
        var dx = esquinas[i][0] === x0 ? -0.25 : esquinas[i][0] === x1 ? 0.25 : 0;
        var dz = esquinas[i][1] === z0 ? -0.25 : esquinas[i][1] === z1 ? 0.25 : 0;
        e.position.set(esquinas[i][0] + dx, 0.35 * s - 0.02, esquinas[i][1] + dz);
        e.scale.y = Math.max(s, 0.001);
      });
      var lados = [[x0, z0 - 0.25, x1, z0 - 0.25], [x1 + 0.25, z0, x1 + 0.25, z1], [x1, z1 + 0.25, x0, z1 + 0.25], [x0 - 0.25, z1, x0 - 0.25, z0]];
      cordeles.forEach(function (c, i) {
        var s = suave(0.35 + i * 0.06, 0.6 + i * 0.06, rep) * (1 - quitar);
        c.visible = s > 0.01;
        var a = lados[i], lx = a[2] - a[0], lz = a[3] - a[1], len = Math.hypot(lx, lz) + 0.5;
        c.scale.x = Math.max(len * s, 0.001);
        c.position.set(a[0] + lx * s / 2 + (lx ? Math.sign(lx) * -0.25 * (1 - s) : 0), 0.26, a[1] + lz * s / 2);
        c.rotation.y = -Math.atan2(lz, lx);
      });
      trazo.visible = fase < 1.3 && rep > 0.6;
      if (trazo.visible) {
        var g = 0.05 * suave(0.6, 0.9, rep);
        actualizarMarco(trazo.geometry, [x0 - g, z0 - g, x1 + g, z1 + g], [x0 + g, z0 + g, x1 - g, z1 - g], -0.006, 1);
      }

      // montón de tierra
      var mt = suave(0.1, 0.9, f(1)) * (1 - suave(0.2, 0.7, f(5)));
      monton.visible = mt > 0.01;
      monton.scale.set(1.6 * (0.4 + 0.6 * mt), 0.95 * mt + 0.001, 1.3 * (0.4 + 0.6 * mt));
      monton.position.set(x1 + 2.6, -0.02, Math.min(z1, Z_BORDE - 0.6) - 0.9);

      // ferralla
      var fe = f(2), tapa = suave(0.15, 0.95, f(3));
      ferralla.visible = fase >= 2 && tapa < 0.98;
      if (ferralla.visible) {
        if (geoSucia || !nFerralla) construirFerralla(L, W, D, playa, cz);
        ferralla.geometry.setDrawRange(0, Math.floor(nFerralla * suave(0, 0.85, fe) / 2) * 2);
        ferralla.material.opacity = 1;
      }

      // agua
      var lleno = suave(0.05, 0.92, f(6));
      var nivelAgua = lerp(-D - 0.02, nivel, lleno);
      agua.visible = fase >= 6 && lleno > 0.001;
      matVaso.uniforms.uAgua.value = agua.visible ? 1 : 0;
      matVaso.uniforms.uNivel.value = nivelAgua;
      agua.position.set(0, nivelAgua, cz + 0.16 * inf);
      agua.scale.set(L, 1, W + 0.32 * inf);
      marco.nivelAgua = nivelAgua;

      // coronación: piezas que caen en su sitio
      var corona = fase >= 5 ? f(5) : 0;
      colocarPiezas(L, W, cz, inf, playa, corona, fase);

      // muro de la terraza, pretil y canal del desbordante
      var gap0 = inf > 0.01 ? x0 : 0, gap1 = inf > 0.01 ? x1 : 0;
      muroIzq.scale.set(150 + gap0, 3.0, 0.3); muroIzq.position.set((-150 + gap0) / 2, -1.5, Z_BORDE + 0.15);
      muroDer.scale.set(150 - gap1, 3.0, 0.3); muroDer.position.set((150 + gap1) / 2, -1.5, Z_BORDE + 0.15);
      var hCen = 3.0 - 0.04 * inf;
      muroCen.visible = gap1 - gap0 > 0.01;
      muroCen.scale.set(Math.max(gap1 - gap0, 0.001), hCen, 0.3); muroCen.position.set((gap0 + gap1) / 2, -3.0 + hCen / 2, Z_BORDE + 0.15);
      var pretilH = 0.5;
      pretilIzq.scale.set(150 + gap0, pretilH, 0.24); pretilIzq.position.set((-150 + gap0) / 2, pretilH / 2, Z_BORDE + 0.15);
      pretilDer.scale.set(150 - gap1, pretilH, 0.24); pretilDer.position.set((150 + gap1) / 2, pretilH / 2, Z_BORDE + 0.15);
      var vd = inf * (fase >= 7 ? 1 : 0);
      desborde.visible = canal.visible = aguaCanal.visible = vd > 0.01;
      desborde.scale.set(L, 1.06, 1); desborde.position.set(0, -0.04 - 0.53, Z_BORDE + 0.31);
      matDesborde.uniforms.uOpac.value = vd; matDesborde.uniforms.uAncho.value = L; matDesborde.uniforms.uAlto.value = 1.06;
      canal.scale.set(L + 0.4, 0.4, 0.62); canal.position.set(0, -1.32, Z_BORDE + 0.62);
      aguaCanal.scale.set(L + 0.2, 1, 0.5); aguaCanal.position.set(0, -1.11, Z_BORDE + 0.6);
      matAgua.uniforms.uBorde.value.set(Z_BORDE + 0.3, inf * lleno, 0, 0);

      // cascada
      var vc = actual.casc * (fase >= 7 ? 1 : 0);
      grupoCascada.visible = actual.casc > 0.01 && fase >= 5.5;
      grupoCascada.position.set(x1 + 0.32, 0, cz);
      grupoCascada.scale.set(1, Math.max(actual.casc, 0.001), 1);
      matCascada.uniforms.uOpac.value = vc;
      matAgua.uniforms.uCaida.value.set(x1 - 0.85, cz, vc, 0.55);

      // playa
      var orilla = x0 + Math.min(2.4, L * 0.3) * playa * (0.14 / 0.42);
      matAgua.uniforms.uOrilla.value.set(orilla, playa > 0.5 ? lleno : 0, 0, 0);

      // escalera de obra (en la esquina poco profunda; con playa, en la honda)
      var enHonda = playa > 0.5;
      var sube = actual.esc * (fase >= 5 ? 1 : 0);
      peldanos.forEach(function (m, k) {
        var ancho = 1.3, huella = 0.36 * (k + 1), alto = 0.3 * (k + 1);
        var fondo = enHonda ? D : Math.min(1.1, D);
        var h = fondo - alto + 0.02;
        m.visible = sube > 0.01;
        m.scale.set(ancho, Math.max(h, 0.01), huella);
        var bx = enHonda ? x1 - ancho / 2 - 0.0 : x0 + ancho / 2 + (playa > 0.5 ? 0 : 0);
        m.position.set(bx, -fondo + h / 2 - (1 - sube) * (h + 0.05), z0 + huella / 2);
      });

      // mobiliario y faroles (alrededor del pavimento)
      var vm = fase >= 7 ? easeOutBack(suave(0.0, 0.7, f(7) * 1.0)) : 0;
      if (fase >= 8) vm = 1;
      mobiliario.visible = vm > 0.01;
      mobiliario.scale.setScalar(Math.max(vm, 0.001));
      mobiliario.position.set(0, 0, 0);
      var zSol = clamp(cz, z0 - mN + 1.5, Z_BORDE - 1.5);
      tumbona1.position.set(x0 - 1.5, 0, zSol - 0.55);
      tumbona2.position.set(x0 - 1.5, 0, zSol + 0.55);
      sombrilla.position.set(x0 - 2.5, 0, Math.min(zSol + 1.45, Z_BORDE - 0.45));
      var esqP = [[pavFinal[0] + 0.25, pavFinal[1] + 0.25], [pavFinal[2] - 0.25, pavFinal[1] + 0.25], [pavFinal[0] + 0.25, Z_BORDE - 0.35], [pavFinal[2] - 0.25, Z_BORDE - 0.35]];
      faroles.forEach(function (fa, i) { fa.position.set(esqP[i][0], 0, esqP[i][1]); fa.visible = fase >= 5.6; });
      lucesJardin[0].position.set(esqP[0][0], 0.6, esqP[0][1]);
      lucesJardin[1].position.set(esqP[1][0], 0.6, esqP[1][1]);

      // caseta, bomba de calor y focos
      var vcas = fase >= 5 ? easeOutBack(suave(0.3, 0.9, f(5))) : 0;
      if (fase >= 6) vcas = 1;
      caseta.visible = vcas > 0.01; caseta.scale.setScalar(Math.max(vcas, 0.001));
      bombaCalor.visible = actual.bomba > 0.01 && fase >= 8;
      bombaCalor.scale.setScalar(Math.max(easeOutBack(actual.bomba), 0.001));
      var yLed = nivel - 0.45;
      var pl = [[x0 + L * 0.3, z0 + 0.012, 0], [x0 + L * 0.7, z0 + 0.012, 0], [x0 + L * 0.3, z1 - 0.012, Math.PI], [x0 + L * 0.7, z1 - 0.012, Math.PI]];
      focos.forEach(function (fo, i) {
        fo.position.set(pl[i][0], yLed, pl[i][1]); fo.rotation.set(0, pl[i][2], 0);
        fo.visible = actual.led > 0.5 && fase >= 6;
        matVaso.uniforms.uLeds.value[i].set(pl[i][0], yLed, pl[i][1] + (i < 2 ? 0.25 : -0.25));
      });
      luzPiscina.position.set(0, 0.45, cz);
      halo.position.set(0, 0.045, cz); halo.scale.set(L + 10, 1, W + 10);
      matHalo.uniforms.uTam.value.set(L, W); matHalo.uniforms.uCentro.value.set(0, cz);

      // puntos que el encuadre automático mantiene a la vista: solárium, pavimento, cascada y desborde
      nPts = 0;
      ponPt(pavFinal[0], 0, pavFinal[1]); ponPt(pavFinal[2], 0, pavFinal[1]);
      ponPt(pavFinal[0], 0, Z_BORDE); ponPt(pavFinal[2], 0, Z_BORDE);
      ponPt(x0 - 2.5, 2.4, Math.min(zSol + 1.45, Z_BORDE - 0.45));
      if (actual.casc > 0.5) { ponPt(x1 + 0.5, 1.15, cz - 1.15); ponPt(x1 + 0.5, 1.15, cz + 1.15); }
      if (inf > 0.5) { ponPt(x0, -1.4, Z_BORDE + 0.6); ponPt(x1, -1.4, Z_BORDE + 0.6); }
      marco.dx = (pavFinal[0] + pavFinal[2]) / 2; marco.dz = (pavFinal[1] + Z_BORDE) / 2;
      // y los del vaso, para la obra
      ptsVaso[0].set(x0 - 0.7, 0, z0 - 0.7); ptsVaso[1].set(x1 + 0.7, 0, z0 - 0.7);
      ptsVaso[2].set(x0 - 0.7, 0, z1 + 0.5); ptsVaso[3].set(x1 + 0.7, 0, z1 + 0.5);
      sombraSucia = true;
    }
    var ptsEncuadre = [], nPts = 0, ptsVaso = [];
    for (var ipt = 0; ipt < 10; ipt++) ptsEncuadre.push(new THREE.Vector3());
    for (ipt = 0; ipt < 4; ipt++) ptsVaso.push(new THREE.Vector3());
    function ponPt(x, y, z) { ptsEncuadre[nPts++].set(x, y, z); }

    function colocarPiezas(L, W, cz, inf, playa, corona, fase) {
      listaPiezas.length = 0;
      var paso = 0.5, ext = 0.29, z0 = cz - W / 2, z1 = cz + W / 2, x0 = -L / 2, x1 = L / 2;
      function fila(xa, xb, z, rot) {
        var largo = xb - xa, n = Math.max(1, Math.round(largo / paso)), l = largo / n;
        for (var i = 0; i < n; i++) listaPiezas.push({ x: xa + l * (i + 0.5), z: z, len: l - 0.008, rot: rot });
      }
      function col(za, zb, x) {
        var largo = zb - za, n = Math.max(1, Math.round(largo / paso)), l = largo / n;
        for (var i = 0; i < n; i++) listaPiezas.push({ x: x, z: za + l * (i + 0.5), len: l - 0.008, rot: Math.PI / 2 });
      }
      var off = 0.135;
      fila(x0 - ext, x1 + ext, z0 - off, 0);
      if (inf < 0.5) fila(x0 - ext, x1 + ext, z1 + off, 0);
      if (playa < 0.5) col(z0 + 0.03, z1 + (inf < 0.5 ? -0.03 : 0), x0 - off);
      col(z0 + 0.03, z1 + (inf < 0.5 ? -0.03 : 0), x1 + off);
      var m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), ejeY = new THREE.Vector3(0, 1, 0);
      var n = Math.min(listaPiezas.length, MAX_PIEZAS), visibles = 0;
      for (var i = 0; i < n; i++) {
        var pz = listaPiezas[i];
        var orden = i / n;
        var t = fase >= 8 ? 1 : clamp((corona * 1.25 - orden * 0.75) / 0.35, 0, 1);
        if (t <= 0) continue;
        var caida = (1 - easeOutBack(t)) * 0.9;
        q.setFromAxisAngle(ejeY, pz.rot);
        s.set(pz.len, 1, 1);
        p.set(pz.x, 0.012 + caida, pz.z);
        m.compose(p, q, s);
        piezas.setMatrixAt(visibles++, m);
      }
      piezas.count = visibles;
      piezas.instanceMatrix.needsUpdate = true;
    }

    function construirFerralla(L, W, D, playa, cz) {
      var pts = [], sep = 0.25, x0 = -L / 2, z0 = -W / 2, i, x, y, z, d;
      var off = 0.06;
      var pr = function (xx) { return -profundidad(xx, L, D, playa) + off; };
      for (z = z0 + 0.12; z < -z0; z += sep) for (x = x0; x < -x0 - 0.01; x += 0.2) pts.push(x, pr(x), z + cz, Math.min(x + 0.2, -x0), pr(Math.min(x + 0.2, -x0)), z + cz);
      for (x = x0 + 0.12; x < -x0; x += sep) pts.push(x, pr(x), z0 + cz, x, pr(x), -z0 + cz);
      [z0 + off, -z0 - off].forEach(function (zw) {
        for (x = x0 + 0.1; x < -x0; x += sep) { d = pr(x); pts.push(x, d, zw + cz, x, -0.05, zw + cz); }
        for (y = -0.15; y > -D; y -= sep) for (x = x0; x < -x0 - 0.01; x += 0.2) { var xa = x, xb = Math.min(x + 0.2, -x0); if (pr(xa) < y && pr(xb) < y) pts.push(xa, y, zw + cz, xb, y, zw + cz); }
      });
      [x0 + off, -x0 - off].forEach(function (xw) {
        var dd = pr(xw);
        for (z = z0 + 0.1; z < -z0; z += sep) pts.push(xw, dd, z + cz, xw, -0.05, z + cz);
        for (y = -0.15; y > dd; y -= sep) pts.push(xw, y, z0 + cz, xw, y, -z0 + cz);
      });
      ferralla.geometry.dispose();
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      ferralla.geometry = g;
      nFerralla = pts.length / 3;
    }

    /* ----------------------------------------------------------- cámara */
    var vista = { az: 0, azp: 0, el: 0, dist: 1, ty: 0, tz: 0, agua: 0 }, vistaObj = { az: 0, azp: 0, el: 0, dist: 1, ty: 0, tz: 0, agua: 0 };
    var cam = { pos: new THREE.Vector3(-8, 4, -14), tgt: new THREE.Vector3(0, 0, 1), fov: 36, sx: 0, sy: 0 };
    var camObj = { pos: new THREE.Vector3(), tgt: new THREE.Vector3(), fov: 36, sx: 0, sy: 0 };
    var entrada = RM ? 1 : 0;

    function rig(o, az, el, dist, tx, ty, tz, fov, sx, sy) {
      o.az = az; o.el = el; o.dist = dist; o.tx = tx; o.ty = ty; o.tz = tz; o.fov = fov; o.sx = sx; o.sy = sy; return o;
    }
    function mezclarRig(a, b, t, o) {
      ['az', 'el', 'dist', 'tx', 'ty', 'tz', 'fov', 'sx', 'sy'].forEach(function (k) { o[k] = lerp(a[k], b[k], t); });
      return o;
    }
    var rA = {}, rB = {}, rM = {}, rAg = {}, rO1 = {}, rO2 = {};

    /* Encuadre automático: proyecta unos puntos clave y busca la distancia y el desplazamiento
       de lente que los meten en un rectángulo de la pantalla (coordenadas -1..1) */
    var eF = new THREE.Vector3(), eR = new THREE.Vector3(), eU = new THREE.Vector3(), eD = new THREE.Vector3(), eT = new THREE.Vector3();
    var caja = { cx: 0, cy: 0, w: 1, h: 1 };
    function medir(pts, n, az, el, fov, d) {
      var cosE = Math.cos(el);
      eF.set(-Math.sin(az) * cosE, -Math.sin(el), Math.cos(az) * cosE);
      eR.set(-eF.z, 0, eF.x).normalize();
      eU.crossVectors(eR, eF);
      var tv = Math.tan(fov * Math.PI / 360), th = tv * camera.aspect;
      var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (var i = 0; i < n; i++) {
        eD.copy(pts[i]).sub(eT);
        var z = Math.max(eD.dot(eF) + d, 0.5);
        var X = eD.dot(eR) / z / th, Y = eD.dot(eU) / z / tv;
        if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
      }
      caja.cx = (x0 + x1) / 2; caja.cy = (y0 + y1) / 2; caja.w = x1 - x0; caja.h = y1 - y0;
      return caja;
    }
    function distEncuadre(pts, n, az, el, fov, r) {
      var d = 24;
      for (var k = 0; k < 6; k++) {
        medir(pts, n, az, el, fov, d);
        d = clamp(d * Math.max(caja.w / (r.x1 - r.x0), caja.h / (r.y1 - r.y0)), 4, 400);
      }
      return d;
    }
    // pivote: centro de los puntos; azDist: giro con el que se mide la distancia (al arrastrar, la piscina no cambia de tamaño)
    function encuadrar(o, pts, n, cx, cz, az, el, fov, ty, r, azDist, distMul) {
      eT.set(cx, ty, cz);
      var d = distEncuadre(pts, n, azDist === undefined ? az : azDist, el, fov, r) * (distMul || 1);
      medir(pts, n, az, el, fov, d);
      return rig(o, az, el, d, eT.x, eT.y, eT.z, fov, (r.x0 + r.x1) / 2 - caja.cx, (r.y0 + r.y1) / 2 - caja.cy);
    }
    var ndcY = function (px) { return 1 - 2 * px / Math.max(hueco.H, 1); };
    var rP = { x0: 0, x1: 0, y0: 0, y1: 0 }, rC = { x0: 0, x1: 0, y0: 0, y1: 0 }, rO = { x0: 0, x1: 0, y0: 0, y1: 0 };

    /* Portada: en escritorio, la piscina a la derecha del titular (el solárium puede salirse por el borde);
       en móvil, debajo de los botones */
    // encuadres ajustados a ojo (giro, elevación, lente y rectángulo de pantalla que ocupa la piscina)
    var AJ = {
      portada: { az: -0.5, el: 0.34, fov: 30, ty: -0.3, x0: -0.06, x1: 1.0, y0: -0.98, y1: 0.2, dm: 1 },
      portadaM: { az: -0.52, el: 0.42, fov: 50, ty: -0.4, dm: 1 },
      obra: { x0: -0.2, x1: 1.0, y0: -0.88, y1: 0.5 }
    };
    function rigPortada(o) {
      var port = camera.aspect < 1, a;
      if (port) {
        a = AJ.portadaM;
        camObj.fov = a.fov;
        rP.x0 = -0.95; rP.x1 = 0.95;
        rP.y0 = ndcY(hueco.H - 80); rP.y1 = Math.max(ndcY(hueco.textoBottom + 12), rP.y0 + 0.5);
        return encuadrar(o, ptsEncuadre, nPts, marco.dx, marco.dz, a.az, a.el, a.fov, a.ty, rP, a.az, a.dm);
      }
      a = AJ.portada;
      camObj.fov = a.fov;
      rP.x0 = esMovil() ? Math.max(a.x0, 0.1) : a.x0; rP.x1 = a.x1; rP.y0 = a.y0; rP.y1 = a.y1;
      return encuadrar(o, ptsEncuadre, nPts, marco.dx, marco.dz, a.az, a.el, a.fov, a.ty, rP, a.az, a.dm);
    }
    /* Configurador: la piscina se encuadra en el hueco libre, encima de la hoja (móvil) o a su izquierda (escritorio) */
    var hueco = { panelTop: 0, panelLeft: 0, vistasBottom: 0, textoBottom: 0, H: 1, W: 1 };
    function rigConfig(o) {
      var port = camera.aspect < 1;
      var fov = port ? 50 : 36;
      camObj.fov = fov;
      var az0 = port ? -0.6 : -0.62, el0 = port ? 0.62 : 0.42;
      if (port) {
        var H = hueco.H, arriba = clamp(hueco.vistasBottom + 8, 0, H * 0.5), abajo = clamp(hueco.panelTop - 6, H * 0.3, H);
        if (abajo - arriba < H * 0.22) arriba = Math.max(0, abajo - H * 0.22);
        rC.x0 = -0.94; rC.x1 = 0.94; rC.y0 = ndcY(abajo); rC.y1 = ndcY(arriba);
      } else {
        // escritorio: a la izquierda del panel, algo baja, con el mar asomando arriba
        var W = hueco.W, libre = clamp(hueco.panelLeft - 16, W * 0.45, W);
        rC.x0 = -0.96; rC.x1 = 2 * libre / W - 1.04; rC.y0 = -0.92; rC.y1 = Math.min(0.44, ndcY(hueco.vistasBottom + 40));
      }
      encuadrar(o, ptsEncuadre, nPts, marco.dx, marco.dz + vista.tz, az0 + vista.az, clamp(el0 + vista.el, 0.04, 1.47), fov,
        -0.5 + vista.ty, rC, az0 + vista.azp, vista.dist);
      // «A ras de agua»: la cámara se mete en el vaso, a un palmo del agua, mirando hacia el solárium
      if (vista.agua > 0.001) {
        rig(rAg, az0 + vista.az, 0.035, Math.max(marco.L * 0.86, 3.2), marco.x0 + 0.35, marco.nivel + 0.06, marco.cz + 0.25, fov,
          (rC.x0 + rC.x1) / 2, port ? (rC.y0 + rC.y1) / 2 + 0.1 : 0.14);
        mezclarRig(o, rAg, easeInOut(vista.agua), o);
      }
      return o;
    }
    /* Obra: una cámara por fase, siempre desde el jardín (la casa queda detrás).
       Hasta la coronación se encuadra el vaso; después, el pavimento con el solárium.
       d > 1 abre el plano; d < 1 lo acerca. */
    var KF = [
      { az: -0.3, el: 1.02, d: 1.3 },
      { az: -0.78, el: 0.55, d: 1.2 },
      { az: -0.22, el: 0.66, d: 1.0 },
      { az: 0.32, el: 0.55, d: 1.0 },
      { az: 0.1, el: 0.52, d: 0.98 },
      { az: -0.95, el: 0.4, d: 1.0 },
      { az: -0.5, el: 0.34, d: 0.92 },
      { az: -0.42, el: 0.28, d: 0.92 }
    ];
    function rigObra(o, P) {
      var port = camera.aspect < 1;
      var fov = port ? 50 : 36;
      camObj.fov = fov;
      var k = Math.min(Math.floor(P), 7), fr = P - k;
      var a = KF[k], b = KF[Math.min(k + 1, 7)];
      var t = easeInOut(suave(0.55, 1, fr));
      if (k >= 7) t = 0;
      if (port) { rO.x0 = -0.94; rO.x1 = 0.94; rO.y0 = ndcY(hueco.H - 450); rO.y1 = ndcY(74); }
      else { rO.x0 = AJ.obra.x0; rO.x1 = AJ.obra.x1; rO.y0 = AJ.obra.y0; rO.y1 = AJ.obra.y1; }
      var az = lerp(a.az, b.az, t), el = lerp(a.el, b.el, t), dm = lerp(a.d, b.d, t) * (port ? 1.1 : 1);
      var mezcla = suave(4.55, 5.7, P);
      encuadrar(rO1, ptsVaso, 4, 0, marco.cz, az, el, fov, -0.6, rO, az, dm);
      if (mezcla <= 0) return mezclarRig(rO1, rO1, 0, o);
      encuadrar(rO2, ptsEncuadre, nPts, marco.dx, marco.dz, az, el, fov, -0.4, rO, az, dm);
      return mezclarRig(rO1, rO2, mezcla, o);
    }
    function aplicarRig(r) {
      var cosE = Math.cos(r.el);
      camObj.tgt.set(r.tx, r.ty, r.tz);
      camObj.pos.set(r.tx + Math.sin(r.az) * cosE * r.dist, r.ty + Math.sin(r.el) * r.dist, r.tz - Math.cos(r.az) * cosE * r.dist);
      camObj.fov = r.fov; camObj.sx = r.sx; camObj.sy = r.sy;
    }
    function actualizarCamara(dt, instantaneo) {
      var k = instantaneo ? 1 : 1 - Math.exp(-dt * 7);
      cam.pos.lerp(camObj.pos, k); cam.tgt.lerp(camObj.tgt, k);
      cam.fov = lerp(cam.fov, camObj.fov, k); cam.sx = lerp(cam.sx, camObj.sx, k); cam.sy = lerp(cam.sy, camObj.sy, k);
      if (cam.pos.y < 0.12) cam.pos.y = 0.12;
      camera.position.copy(cam.pos);
      camera.fov = cam.fov;
      camera.lookAt(cam.tgt);
      camera.updateProjectionMatrix();
      camera.projectionMatrix.elements[8] = -cam.sx;
      camera.projectionMatrix.elements[9] = -cam.sy;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      cielo.position.copy(camera.position);
      estrellas.position.copy(camera.position);
    }

    /* Vistas del configurador y giro con el ratón o el dedo */
    var VISTAS = {
      jardin: { az: 0, el: 0, dist: 1, ty: 0, tz: 0, agua: 0 },
      arriba: { az: 0.62, el: 0.92, dist: 1.05, ty: 0.3, tz: 0, agua: 0 },
      agua: { az: 1.92, el: -0.3, dist: 1, ty: 0, tz: 0, agua: 1 }, // dentro del vaso, mirando al solárium y al mar
      mar: { az: 3.3, el: -0.2, dist: 1.0, ty: -0.45, tz: 1.0, agua: 0 } // desde el mar: se ve el desborde y la casa al fondo
    };
    var DOS_PI = Math.PI * 2;
    doc.addEventListener('aqf:vista', function (e) {
      var v = VISTAS[e.detail] || VISTAS.jardin;
      // el giro más corto hasta la vista elegida
      var d = vista.az - v.az; d -= Math.round(d / DOS_PI) * DOS_PI;
      vista.az = v.az + d;
      d = vista.azp - v.az; vista.azp = v.az + d - Math.round(d / DOS_PI) * DOS_PI;
      vistaObj.az = vistaObj.azp = v.az; vistaObj.el = v.el; vistaObj.dist = v.dist; vistaObj.ty = v.ty; vistaObj.tz = v.tz; vistaObj.agua = v.agua;
      despertar();
    });
    var arrastre = null;
    lienzo.addEventListener('pointerdown', function (e) {
      if (!enConfig) return;
      arrastre = { x: e.clientX, y: e.clientY, id: e.pointerId, tipo: e.pointerType };
      try { lienzo.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ }
      escenario.classList.add('arrastrando');
    });
    lienzo.addEventListener('pointermove', function (e) {
      if (!arrastre || e.pointerId !== arrastre.id) return;
      var dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y;
      arrastre.x = e.clientX; arrastre.y = e.clientY;
      vistaObj.az += dx * 0.0065; // vuelta completa: también se puede mirar desde el mar
      if (arrastre.tipo === 'mouse') vistaObj.el = clamp(vistaObj.el + dy * 0.004, -0.46, 0.95);
      despertar();
    });
    function soltar() { arrastre = null; escenario.classList.remove('arrastrando'); }
    lienzo.addEventListener('pointerup', soltar);
    lienzo.addEventListener('pointercancel', soltar);

    /* --------------------------------------------------------- noche/día */
    var noche = 0, esNoche = false;
    var tmpC = new THREE.Color();
    function aplicarNoche(n) {
      U.uNight.value = n;
      U.uCielo.value.copy(DIA.cielo).lerp(NOCHE.cielo, n);
      U.uHor.value.copy(DIA.hor).lerp(NOCHE.hor, n);
      scene.fog.color.copy(DIA.niebla).lerp(NOCHE.niebla, n);
      scene.background.copy(U.uHor.value);
      hemi.color.copy(DIA.hemiS).lerp(NOCHE.hemiS, n);
      hemi.groundColor.copy(DIA.hemiT).lerp(NOCHE.hemiT, n);
      hemi.intensity = lerp(1.7, 0.55, n);
      sol.intensity = 2.9 * (1 - n);
      luna.intensity = 0.55 * n;
      mat.mar.color.copy(DIA.mar).lerp(NOCHE.mar, n);
      U.uSolCol.value.set('#FFF0D6').multiplyScalar(1 - n);
      U.uAmb.value.set(lerp(0.52, 0.05, n), lerp(0.6, 0.08, n), lerp(0.64, 0.13, n));
      var led = actual.led * n;
      U.uLed.value = led;
      luzPiscina.intensity = led * 9;
      matHalo.uniforms.uFuerza.value = led * 0.42;
      halo.visible = led > 0.002 && faseObra >= 6;
      matSierra.color.setRGB(lerp(1, 0.13, n), lerp(1, 0.17, n), lerp(1, 0.27, n));
      mat.cristal.emissiveIntensity = n * 1.1;
      mat.faroLuz.emissiveIntensity = n * 2.2;
      lucesJardin.forEach(function (l) { l.intensity = n * 2.6; });
      matEstr.opacity = suave(0.4, 1, n);
      renderer.toneMappingExposure = lerp(1, 1.18, n);
    }
    function aplicarColoresGres(k) {
      var u = matVaso.uniforms;
      ['a', 'b', 'c', 'junta', 'agua', 'fondo'].forEach(function (c) { colGres[c].lerp(colGresObj[c], k); });
      u.uTA.value.copy(colGres.a); u.uTB.value.copy(colGres.b); u.uTC.value.copy(colGres.c); u.uJunta.value.copy(colGres.junta);
      var n = U.uNight.value, led = U.uLed.value;
      u.uFondo.value.copy(colGres.fondo).multiplyScalar(lerp(0.85, 0.08, n)).add(tmpC.copy(LED_COL).multiplyScalar(0.32 * led));
      matAgua.uniforms.uTinte.value.copy(colGres.agua).multiplyScalar(lerp(1, 0.1, n)).add(tmpC.copy(LED_COL).multiplyScalar(0.12 * led));
    }

    /* ------------------------------------------------- salpicadura */
    function salpicar(x, z, fuerza) {
      var r = aleatorio(Math.floor(performance.now()));
      for (var i = 0; i < N_GOTAS; i++) {
        var a = r() * Math.PI * 2, v = (0.4 + r() * 1.3) * fuerza, up = (1.8 + r() * 2.8) * fuerza;
        var rad = 0.15 + r() * 0.2;
        posGotas[i * 3] = x + Math.cos(a) * rad; posGotas[i * 3 + 1] = marco.nivelAgua + 0.02; posGotas[i * 3 + 2] = z + Math.sin(a) * rad;
        velGotas[i * 3] = Math.cos(a) * v; velGotas[i * 3 + 1] = up; velGotas[i * 3 + 2] = Math.sin(a) * v;
      }
      geoGotas.attributes.position.needsUpdate = true;
      salpicando = true;
      var o = matAgua.uniforms.uOndas.value[ondaIdx++ % 3];
      o.set(x, z, U.uTime.value, fuerza);
    }
    function actualizarGotas(dt) {
      if (!salpicando) return;
      var vivas = 0;
      for (var i = 0; i < N_GOTAS; i++) {
        if (posGotas[i * 3 + 1] < -50) continue;
        velGotas[i * 3 + 1] -= 9.8 * dt;
        posGotas[i * 3] += velGotas[i * 3] * dt; posGotas[i * 3 + 1] += velGotas[i * 3 + 1] * dt; posGotas[i * 3 + 2] += velGotas[i * 3 + 2] * dt;
        if (posGotas[i * 3 + 1] < marco.nivelAgua && velGotas[i * 3 + 1] < 0) posGotas[i * 3 + 1] = -99; else vivas++;
      }
      geoGotas.attributes.position.needsUpdate = true;
      if (!vivas) salpicando = false;
    }

    /* Flotador: deriva tranquila; en la entrada y en la fase 8 cae al agua */
    var caidaFlot = { activa: false, y: 2.6, v: 0, x: 0, z: 0 };
    function lanzarFlotador() {
      caidaFlot.activa = true; caidaFlot.y = 2.8; caidaFlot.v = 0;
      caidaFlot.x = marco.x0 + marco.L * 0.62; caidaFlot.z = marco.cz - marco.W * 0.08;
    }
    function actualizarFlotador(dt, t, visible) {
      flotador.visible = visible;
      if (!visible) return;
      var m = marco, nivel = m.nivelAgua;
      var bx = m.x0 + m.L * 0.62 + Math.sin(t * 0.07) * Math.max(m.L / 2 - 1.6, 0.3) * 0.5;
      var bz = m.cz - m.W * 0.08 + Math.sin(t * 0.053 + 1.3) * Math.max(m.W / 2 - 0.8, 0.2) * 0.45;
      if (caidaFlot.activa) {
        caidaFlot.v -= 9.8 * dt; caidaFlot.y += caidaFlot.v * dt;
        if (caidaFlot.y <= nivel + 0.03) {
          caidaFlot.activa = false; salpicar(bx, bz, 1); doc.dispatchEvent(new Event('aqf:chapuzon'));
        }
      }
      var y = caidaFlot.activa ? caidaFlot.y : nivel + 0.035 + Math.sin(t * 1.3) * 0.012;
      flotador.position.set(bx, y, bz);
      flotador.rotation.set(Math.sin(t * 0.9) * 0.05, t * 0.12, Math.cos(t * 0.8) * 0.05);
      matAgua.uniforms.uFlot.value.set(bx, bz, caidaFlot.activa ? 0 : 1);
    }

    /* ------------------------------------------------- scroll y modos */
    var enConfig = false, modoObra = false, faseObra = 8, faseActiva = -1;
    function leerScroll() {
      var vh = window.innerHeight;
      var rc = secConfig.getBoundingClientRect();
      var tCfg = clamp(1 - rc.top / (vh * 0.85), 0, 1);
      var re = escenario.getBoundingClientRect();
      hueco.H = re.height || vh; hueco.W = re.width || window.innerWidth;
      if (panelCfg) { var rp = panelCfg.getBoundingClientRect(); hueco.panelTop = rp.top - re.top; hueco.panelLeft = rp.left - re.left; }
      else { hueco.panelTop = hueco.H; hueco.panelLeft = hueco.W; }
      if (vistasCfg) { var rv = vistasCfg.getBoundingClientRect(); hueco.vistasBottom = rv.height ? rv.bottom - re.top : 0; }
      if (portada && textoPortada) hueco.textoBottom = textoPortada.getBoundingClientRect().bottom - portada.getBoundingClientRect().top;
      var res = { tCfg: tCfg, obra: false, P: 8, velo: 0, u: -1 };
      if (!RM) {
        var ro = secObra.getBoundingClientRect(), rl = listaFases.getBoundingClientRect();
        var tIntro = clamp(1 - ro.top / vh, 0, 1);
        var slot = Math.max(rl.height / 8, 1);
        // En móvil la tarjeta va abajo, pegada encima de la barra de contacto. La fase cambia cuando
        // su tarjeta ya ha subido a su sitio: así nunca se enciende escondida tras las barras fijas.
        var umbral = esMovil() ? clamp((vh - tarjetaAbajo - tarjetaAlto - 10) / vh, 0.25, 0.86) : 0.5;
        var u = (vh * umbral - rl.top) / slot;
        res.u = u;
        res.velo = suave(0.18, 0.6, tIntro) * (1 - suave(-0.3, 0.1, (vh * 0.5 - rl.top) / slot));
        res.obra = tIntro > 0.6;
        if (res.obra) res.P = clamp(u, 0, 8);
      }
      return res;
    }

    /* ------------------------------------------------------- bucle */
    var activo = true, raf = 0, tAnt = performance.now(), tiempo = 0, primerFrame = true, ultimoMovimiento = 0;
    var medidas = { suma: 0, n: 0 };
    function despertar() { ultimoMovimiento = performance.now(); if (!raf && activo) raf = requestAnimationFrame(bucle); }

    /* Alto de las tarjetas de fase y su hueco inferior (móvil): marcan cuándo cambia la fase */
    var tarjetaAlto = 300, tarjetaAbajo = 130;
    function medirTarjetas() {
      var alto = 0;
      tarjetas.forEach(function (li) { var c = li.querySelector('.fase-tarjeta'); if (c) alto = Math.max(alto, c.offsetHeight); });
      if (alto) tarjetaAlto = alto;
      var c0 = tarjetas[0] && tarjetas[0].querySelector('.fase-tarjeta');
      var b = c0 ? parseFloat(getComputedStyle(c0).bottom) : NaN;
      if (b > 0) tarjetaAbajo = b;
    }
    function redimensionar() {
      var w = escenario.clientWidth || window.innerWidth, h = escenario.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      medirTarjetas();
      despertar();
    }
    window.addEventListener('resize', redimensionar);
    redimensionar();
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(medirTarjetas);

    function bucle(ahora) {
      raf = 0;
      if (!activo) return;
      var dt = Math.min((ahora - tAnt) / 1000, 0.08); tAnt = ahora;
      if (!RM) tiempo += dt;
      U.uTime.value = tiempo;

      var s = leerScroll();
      enConfig = s.tCfg > 0.55 && !s.obra;
      escenario.classList.toggle('interactivo', enConfig);
      if (velo) velo.style.opacity = s.velo.toFixed(3);

      // parámetros de la piscina hacia su objetivo
      var k = RM ? 1 : 1 - Math.exp(-dt * 6), cambia = false;
      Object.keys(objetivo).forEach(function (c) {
        var d = objetivo[c] - actual[c];
        if (Math.abs(d) > 0.0005) { actual[c] += d * k; cambia = true; } else actual[c] = objetivo[c];
      });
      aplicarColoresGres(RM ? 1 : 1 - Math.exp(-dt * 5));

      // fase de obra
      var P = s.obra ? s.P : 8;
      if (P !== faseObra || cambia || geoSucia) {
        disponer(P);
        geoSucia = false;
        if (s.obra && faseObra < 7.25 && P >= 7.25 && !RM) lanzarFlotador();
      }
      if (s.obra !== modoObra) { modoObra = s.obra; doc.documentElement.classList.toggle('en-obra', modoObra); }
      faseObra = P;
      var fa = s.obra ? Math.min(Math.floor(clamp(s.u, 0, 7.999)), 7) : -1;
      if (fa !== faseActiva) {
        faseActiva = fa;
        tarjetas.forEach(function (t, i) { t.classList.toggle('activa', i === fa); });
      }

      // noche: LED encendido (salvo «Ver de día»); en la obra, siempre de día
      var nocheObj = (!s.obra && actual.led > 0.5 && !verDeDia) ? 1 : 0;
      noche += (nocheObj - noche) * (RM ? 1 : 1 - Math.exp(-dt * 2.2));
      if (Math.abs(nocheObj - noche) < 0.002) noche = nocheObj;
      aplicarNoche(noche);
      if ((noche > 0.5) !== esNoche) { esNoche = noche > 0.5; html.classList.toggle('es-noche', esNoche); }

      // cámara
      vista.az = lerp(vista.az, vistaObj.az, RM ? 1 : 1 - Math.exp(-dt * 6));
      vista.el = lerp(vista.el, vistaObj.el, RM ? 1 : 1 - Math.exp(-dt * 6));
      vista.dist = lerp(vista.dist, vistaObj.dist, RM ? 1 : 1 - Math.exp(-dt * 6));
      vista.ty = lerp(vista.ty, vistaObj.ty, RM ? 1 : 1 - Math.exp(-dt * 6));
      vista.tz = lerp(vista.tz, vistaObj.tz, RM ? 1 : 1 - Math.exp(-dt * 6));
      vista.azp = lerp(vista.azp, vistaObj.azp, RM ? 1 : 1 - Math.exp(-dt * 6));
      vista.agua = lerp(vista.agua, vistaObj.agua, RM ? 1 : 1 - Math.exp(-dt * 4));
      if (Math.abs(vista.agua - vistaObj.agua) < 0.002) vista.agua = vistaObj.agua;
      if (s.obra) rigObra(rM, s.P);
      else {
        rigPortada(rA); rigConfig(rB);
        var tt = RM ? (s.tCfg > 0.5 ? 1 : 0) : easeInOut(s.tCfg);
        mezclarRig(rA, rB, tt, rM);
      }
      if (entrada < 1) { // grúa de entrada
        entrada = Math.min(1, entrada + dt / 2.6);
        var e = 1 - easeInOut(entrada);
        rM.el += e * 0.42; rM.dist *= 1 + e * 0.5; rM.az -= e * 0.25;
      }
      aplicarRig(rM);
      actualizarCamara(dt, primerFrame || RM || s.velo > 0.9);

      actualizarFlotador(dt, tiempo, P >= 7.3 || caidaFlot.activa);
      actualizarGotas(dt);

      if (sombraSucia) { renderer.shadowMap.needsUpdate = true; sombraSucia = false; }
      renderer.render(scene, camera);

      if (primerFrame) {
        primerFrame = false;
        escenario.classList.add('listo');
        html.classList.remove('sin-3d');
        html.classList.add('con-3d');
        doc.dispatchEvent(new Event('aqf:3d-listo'));
        if (!RM) setTimeout(function () { if (!modoObra) lanzarFlotador(); }, 900);
        else doc.dispatchEvent(new Event('aqf:chapuzon'));
      }

      // calidad adaptativa: si va lento, bajamos la resolución
      medidas.suma += dt; medidas.n++;
      if (medidas.n >= 50) {
        var media = medidas.suma / medidas.n;
        if (media > 0.034 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); renderer.setPixelRatio(dpr); redimensionar(); }
        medidas.suma = 0; medidas.n = 0;
      }

      if (!RM) raf = requestAnimationFrame(bucle);
    }

    /* Pausa fuera de pantalla y con la pestaña oculta: hacen falta las dos condiciones para pintar
       (antes, volver a la pestaña con la escena fuera de pantalla la ponía a pintar sin parar) */
    var enPantalla = true;
    function actualizarActivo() {
      var antes = activo;
      activo = enPantalla && !doc.hidden;
      if (activo && !antes) { tAnt = performance.now(); despertar(); }
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (ent) {
        enPantalla = ent[ent.length - 1].isIntersecting;
        actualizarActivo();
      }, { rootMargin: '80px 0px' }).observe(viaje);
    }
    doc.addEventListener('visibilitychange', actualizarActivo);
    window.addEventListener('scroll', function () { if (RM) despertar(); }, { passive: true });
    mqRM.addEventListener && mqRM.addEventListener('change', function (e) { RM = e.matches; despertar(); });

    disponer(8);
    despertar();
  };

  document.dispatchEvent(new Event('aqf:escena-lista'));
})();
