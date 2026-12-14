/* Propuesta 5 · Obras reales · La maqueta 3D «fase a fase».
   Un bloque de terreno en el que se construye una piscina siguiendo las fases que manda Diego: replanteo y hueco,
   cerramiento de ladrillo, ferralla, plomería, gunitado, banco de aire, gresite y depuradora; y al final, el agua.
   Es una maqueta ILUSTRATIVA (lo dice la página): las fotos reales van al lado, en cada fase.
   - Todo es función del progreso p (0 a 9, lo marca el desplazamiento): se puede ir y volver sin estados raros.
   - Se dibuja solo cuando algo cambia (desplazamiento, ratón, agua); quieta, no gasta.
   - Calidad por lo medido: resolución dinámica, y fuera sombras si no llega. Si ni así llega, se retira y quedan
     los textos y las fotos. Con WebGL por software ni arranca (failIfMajorPerformanceCaveat; ?maqueta=forzar).
   - Texturas CC0 compartidas con la portada (assets/3d/texturas, con sus créditos): tierra, hormigón proyectado,
     gresite y piedra. three.js es el mismo de la portada (vendor/, mapa de importación). */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { esSoftware } from './agua.js';

/* ------------------------------------------------------------------ medidas (metros) */
const L = 7, W = 3.6, H = 1.5;              // vaso acabado: largo (x), ancho (z) y hondo
const G = 0.15, LAD = 0.24;                 // gunitado y muro de ladrillo
const XI = L / 2, ZI = W / 2;               // cara interior acabada
const XL = XI + G, ZL = ZI + G;             // cara interior del ladrillo
const XE = XL + LAD, ZE = ZL + LAD;         // cara exterior del ladrillo
const XH = XE + 0.14, ZH = ZE + 0.14;       // borde de la excavación
const FONDO = -H - G, HUECO = FONDO - 0.1;  // base del gunitado y de la excavación
const BX = 5.8, BZ = 3.8, BY = -2.6;        // el bloque de la maqueta
const BANCO_R = 1.15;                       // banco curvo, en la esquina del fondo a la izquierda
const PAD = { x: 4.85, z: -2.35 };          // la depuradora, a la derecha

/* ------------------------------------------------------------------ utilidades */
const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const tramo = (p, a, b) => sat((p - a) / (b - a));
const suave = (x) => x * x * (3 - 2 * x);
const rebote = (x) => { if (x <= 0) return 0; if (x >= 1) return 1; const c = 1.6; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler();
const EJE_X = V3(1, 0, 0), EJE_Y = V3(0, 1, 0), EJE_Z = V3(0, 0, 1);

// Ruido barato para los sombreadores (revelado del hormigón, del gresite del banco…)
const RUIDO = `
float hashR(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float ruidoR(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hashR(i), hashR(i + vec2(1., 0.)), u.x), mix(hashR(i + vec2(0., 1.)), hashR(i + vec2(1., 1.)), u.x), u.y); }`;

// Posición en el mundo para los sombreadores, también con instancias
function conMundo(sh) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vMundoR;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 mR = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        mR = instanceMatrix * mR;
      #endif
      vMundoR = (modelMatrix * mR).xyz;`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundoR;\n' + RUIDO);
}

// Material que aparece como si se proyectara: barrido a lo largo de un eje con borde irregular y más oscuro (mojado)
function revelable(mat, eje, min, max, clave, extra) {
  const u = { uRev: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    conMundo(sh);
    if (extra) extra(sh);
    sh.uniforms.uRev = u.uRev;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRev;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float kR = (vMundoR.${eje} - (${min.toFixed(3)})) / ${(max - min).toFixed(3)} + (ruidoR(vMundoR.xz * 2.6 + vMundoR.y * 1.9) - .5) * .24;
        float frenteR = uRev * 1.3 - .15;
        if (kR > frenteR) discard;
        float mojadoR = smoothstep(0., .12, frenteR - kR);`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= mix(.6, 1., mojadoR);');
  };
  mat.customProgramCacheKey = () => 'rev-' + clave;
  return u.uRev;
}

/* ------------------------------------------------------------------ texturas propias (lienzo) */
function lienzo(w, h, pintar) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  pintar(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// Los estratos del corte del terreno: tierra vegetal, tierra parda y arcilla con piedras
function texturaEstratos() {
  return lienzo(256, 512, (g, w, h) => {
    const capas = [[0, '#4a3523'], [0.05, '#6b4a30'], [0.2, '#7d5a3a'], [0.45, '#9a7047'], [0.75, '#a9804f'], [1, '#b38a58']];
    const gr = g.createLinearGradient(0, 0, 0, h);
    capas.forEach(([o, c]) => gr.addColorStop(o, c));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    let s = 7;
    const azar = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2600; i++) {   // grano
      const y = azar() * h, x = azar() * w, k = azar();
      g.fillStyle = `rgba(${k > .5 ? '255,235,200' : '40,25,15'},${0.05 + azar() * 0.08})`;
      g.fillRect(x, y, 1 + azar() * 2, 1 + azar() * 2);
    }
    for (let i = 0; i < 70; i++) {     // piedras, más abajo
      const y = h * (0.3 + azar() * 0.7), x = azar() * w, r = 2 + azar() * 5;
      g.fillStyle = `rgba(${150 + azar() * 60},${130 + azar() * 50},${100 + azar() * 40},.75)`;
      g.beginPath(); g.ellipse(x, y, r * 1.3, r, azar() * 3, 0, 7); g.fill();
    }
    g.fillStyle = 'rgba(30,20,10,.25)'; g.fillRect(0, h * 0.045, w, 2);
  });
}
// La sombra de contacto bajo la maqueta
function texturaSombra() {
  return lienzo(256, 256, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(5,48,74,.55)'); gr.addColorStop(0.55, 'rgba(5,48,74,.22)'); gr.addColorStop(1, 'rgba(5,48,74,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}
// Mapa de normales del agua, en bucle sin costuras (suma de ondas de frecuencia entera)
function normalesAgua() {
  const n = 128, d = new Uint8Array(n * n * 4);
  const ondas = [[3, 1, .9], [-2, 3, .7], [5, -2, .45], [1, -5, .4], [-6, -1, .3], [7, 4, .22]];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let gx = 0, gy = 0;
      ondas.forEach(([kx, ky, a], i) => {
        const c = Math.cos(2 * Math.PI * (kx * x + ky * y) / n + i * 1.7) * a;
        gx += c * kx; gy += c * ky;
      });
      const v = V3(-gx * 0.06, -gy * 0.06, 1).normalize(), j = (y * n + x) * 4;
      d[j] = (v.x * 0.5 + 0.5) * 255; d[j + 1] = (v.y * 0.5 + 0.5) * 255; d[j + 2] = (v.z * 0.5 + 0.5) * 255; d[j + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/* ------------------------------------------------------------------ geometrías */
// Caja con las coordenadas de textura en metros (cada cara repite la textura según su tamaño)
function caja(w, h, d, metros = 1) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const tam = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];   // px, nx, py, ny, pz, nz
  for (let cara = 0; cara < 6; cara++) {
    for (let k = 0; k < 4; k++) {
      const i = cara * 4 + k;
      uv.setXY(i, uv.getX(i) * tam[cara][0] / metros, uv.getY(i) * tam[cara][1] / metros);
    }
  }
  return g;
}
// Tubería por una polilínea con codos redondeados
function tubo(puntos, radio, lados = 8) {
  const camino = new THREE.CurvePath();
  for (let i = 0; i < puntos.length - 1; i++) camino.add(new THREE.LineCurve3(puntos[i], puntos[i + 1]));
  const largo = camino.getLength();
  return new THREE.TubeGeometry(camino, Math.max(8, Math.round(largo * 10)), radio, lados, false);
}

/* ================================================================== la maqueta */
export async function crearMaqueta(contenedor, { reducido = false, alRendirse = () => {} } = {}) {
  const forzar = /(^|[?&])maqueta=forzar(&|$)/.test(location.search);
  const movil = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
  const lienzoEl = document.createElement('canvas');
  lienzoEl.className = 'maqueta-lienzo';
  lienzoEl.setAttribute('aria-hidden', 'true');
  const dpr = Math.min(window.devicePixelRatio || 1, movil ? 1.6 : 2);
  // El contexto lo pide la maqueta: sin WebGL 2, o con WebGL por software, se retira sin errores en la consola
  const atributos = {
    alpha: true, antialias: dpr < 1.6, depth: true, stencil: false, premultipliedAlpha: true,
    preserveDrawingBuffer: false, powerPreference: 'default', failIfMajorPerformanceCaveat: !forzar,
  };
  let gl = null;
  try { gl = lienzoEl.getContext('webgl2', atributos); } catch (e) { gl = null; }
  if (!gl) return null;
  if (!forzar && esSoftware(gl)) { gl.getExtension('WEBGL_lose_context')?.loseContext(); return null; }
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: lienzoEl, context: gl, antialias: atributos.antialias, alpha: true });
  } catch (e) { return null; }
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(30, 1, 0.5, 120);
  const pmrem = new THREE.PMREMGenerator(renderer);
  escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  escena.environmentIntensity = 0.55;
  pmrem.dispose();

  /* -------------------------------------------------------------- luz */
  escena.add(new THREE.HemisphereLight(0xe4f4ff, 0x8a6a4a, 0.9));
  const sol = new THREE.DirectionalLight(0xfff1dc, 2.6);
  sol.position.set(-5, 11, 6);
  sol.castShadow = true;
  sol.shadow.mapSize.set(movil ? 1024 : 2048, movil ? 1024 : 2048);
  Object.assign(sol.shadow.camera, { left: -8, right: 8, top: 7, bottom: -7, near: 1, far: 30 });
  sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02; sol.shadow.radius = 2.5;
  escena.add(sol);

  /* -------------------------------------------------------------- texturas */
  const base3d = rutaRecursos();
  const cargador = new THREE.TextureLoader();
  const anis = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  // Si una textura no llega, un color liso parecido en su lugar (sin ella la pieza saldría negra)
  function tex(nombre, archivo, color = true, liso = color ? '#9a7a5c' : '#8080ff') {
    const t = cargador.load(new URL(`texturas/${nombre}/${archivo}`, base3d).href, () => { renderer.initTexture(t); pedirDibujo(); }, undefined, () => {
      const c = document.createElement('canvas'); c.width = c.height = 2;
      const g = c.getContext('2d'); g.fillStyle = liso; g.fillRect(0, 0, 2, 2);
      t.image = c; t.needsUpdate = true; pedirDibujo();
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = anis;
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const tierraC = tex('tierra', 'color_512.webp', true, '#86644a'), tierraN = tex('tierra', 'normal_512.jpg', false);
  const taludC = tex('tierra-talud', 'color_512.webp', true, '#9b7a58');
  const cespedC = tex('cesped', 'color_512.webp', true, '#6e9a3e');
  const gunitaC = tex('hormigon-proyectado', 'color_512.webp', true, '#bdb9b0'), gunitaN = tex('hormigon-proyectado', 'normal_512.jpg', false);
  const gresC = tex('gresite-mosaico', 'color_512.webp', true, '#3bb5d3'), gresN = tex('gresite-mosaico', 'normal_512.jpg', false);
  const piedraC = tex('caliza-pavimento', 'color_512.webp', true, '#d8ccb3');
  const luzAgua = cargador.load(new URL('../../img/obras/causticas.webp', import.meta.url).href, () => pedirDibujo());
  luzAgua.wrapS = luzAgua.wrapT = THREE.RepeatWrapping;

  /* -------------------------------------------------------------- materiales */
  const mEstratos = new THREE.MeshStandardMaterial({ map: texturaEstratos(), roughness: 0.95 });
  mEstratos.map.wrapS = THREE.RepeatWrapping;
  const mTalud = new THREE.MeshStandardMaterial({ map: taludC, normalMap: tierraN, roughness: 1 });
  const mTierra = new THREE.MeshStandardMaterial({ map: tierraC, normalMap: tierraN, roughness: 1 });
  const mCesped = new THREE.MeshStandardMaterial({ map: cespedC, color: 0xd8e8c8, roughness: 0.95 });
  const mLadrillo = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
  const mAcero = new THREE.MeshStandardMaterial({ color: 0x6a3a22, roughness: 0.55, metalness: 0.55 });
  const mPVC = new THREE.MeshStandardMaterial({ color: 0xd9dfe2, roughness: 0.35 });
  const mPVCgris = new THREE.MeshStandardMaterial({ color: 0x8d989f, roughness: 0.4 });
  const mAire = new THREE.MeshStandardMaterial({ color: 0x4f86b8, roughness: 0.4 });
  const mGunita = new THREE.MeshStandardMaterial({ map: gunitaC, normalMap: gunitaN, color: 0xd8d6d0, roughness: 0.92 });
  const revGunita = revelable(mGunita, 'x', -XL, XL, 'gunita');
  // teñido hacia el azul oscuro del gresite de las fotos de Diego (la textura compartida es turquesa claro)
  const mGresite = new THREE.MeshStandardMaterial({ map: gresC, normalMap: gresN, color: new THREE.Color().setRGB(0.24, 0.1, 0.5, THREE.LinearSRGBColorSpace), roughness: 0.22, metalness: 0.02 });
  const uAgua = { uNivel: { value: -10 }, uT: { value: 0 }, uLuz: { value: luzAgua } };
  // las cáusticas bailan en el gresite que queda bajo el agua
  const conCausticas = (sh) => {
    Object.assign(sh.uniforms, uAgua);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNivel, uT;\nuniform sampler2D uLuz;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (vMundoR.y < uNivel) {
          vec2 cl = vMundoR.xz * .42 + vMundoR.y * .2;
          float c = min(texture2D(uLuz, cl + uT * vec2(.021, .013)).r, texture2D(uLuz, cl * 1.31 + vec2(.4, .1) - uT * vec2(.016, .011)).r);
          totalEmissiveRadiance += c * vec3(.55, .85, .9) * .55 * smoothstep(0., .25, uNivel - vMundoR.y);
        }`);
  };
  mGresite.onBeforeCompile = (sh) => { conMundo(sh); conCausticas(sh); };
  mGresite.customProgramCacheKey = () => 'gresite-agua';
  const mGresBanco = mGresite.clone();
  const revBanco = revelable(mGresBanco, 'z', -ZI, -ZI + BANCO_R + 0.1, 'banco', conCausticas);
  const mPiedra = new THREE.MeshStandardMaterial({ map: piedraC, color: 0xf3ede2, roughness: 0.7 });
  const mMadera = new THREE.MeshStandardMaterial({ color: 0xb98a55, roughness: 0.8 });
  const mHormigon = new THREE.MeshStandardMaterial({ color: 0xb9b6ae, roughness: 0.9 });
  const mFiltro = new THREE.MeshStandardMaterial({ color: 0x2f5878, roughness: 0.35, metalness: 0.15 });
  const mMetal = new THREE.MeshStandardMaterial({ color: 0xa9b2b8, roughness: 0.3, metalness: 0.75 });
  const mBomba = new THREE.MeshStandardMaterial({ color: 0x2164a3, roughness: 0.35 });
  const mRojo = new THREE.MeshStandardMaterial({ color: 0xd63b2a, roughness: 0.45 });
  const mCuadro = new THREE.MeshStandardMaterial({ color: 0xf1f3f2, roughness: 0.5 });
  const mLed = new THREE.MeshStandardMaterial({ color: 0x0c3, emissive: 0x00ff55, emissiveIntensity: 0 });
  const nAgua = normalesAgua();
  nAgua.repeat.set(2.2, 1.2);
  const mAgua = new THREE.MeshStandardMaterial({
    color: 0x22b2d4, transparent: true, opacity: 0.56, roughness: 0.05, metalness: 0,
    normalMap: nAgua, normalScale: new THREE.Vector2(0.32, 0.32), envMapIntensity: 1.3, depthWrite: false,
  });

  const raiz = new THREE.Group();
  escena.add(raiz);
  const add = (malla, padre = raiz, sombra = true, recibe = true) => { malla.castShadow = sombra; malla.receiveShadow = recibe; padre.add(malla); return malla; };

  /* -------------------------------------------------------------- 1. terreno y hueco */
  const terreno = new THREE.Group(); raiz.add(terreno);
  // Bloques alrededor del hueco: [x0, x1, z0, z1, cara hacia el hueco]
  const bloques = [
    [-BX, BX, -BZ, -ZH, 'pz'], [-BX, BX, ZH, BZ, 'nz'],
    [-BX, -XH, -ZH, ZH, 'px'], [XH, BX, -ZH, ZH, 'nx'],
  ];
  const caras = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];
  bloques.forEach(([x0, x1, z0, z1, hacia]) => {
    const w = x1 - x0, d = z1 - z0, h = -BY;
    const mats = caras.map((c) => (c === 'py' ? mCesped : c === hacia ? mTalud : mEstratos));
    const m = add(new THREE.Mesh(caja(w, h, d, 1.6), mats), terreno, false, true);
    m.position.set((x0 + x1) / 2, BY / 2, (z0 + z1) / 2);
    // los cortes muestran los estratos de arriba abajo: una sola vez en vertical
    const uv = m.geometry.attributes.uv;
    [0, 1, 4, 5].filter((cara) => caras[cara] !== hacia).forEach((cara) => { for (let k = 0; k < 4; k++) { const i = cara * 4 + k; uv.setY(i, (uv.getY(i) * 1.6) / h); } });
  });
  const fondoHueco = add(new THREE.Mesh(caja(XH * 2, HUECO - BY, ZH * 2, 1.6), caras.map((c) => (c === 'py' ? mTierra : mEstratos))), terreno, false, true);
  fondoHueco.position.set(0, (HUECO + BY) / 2, 0);
  // El tapón de tierra que se va excavando (pivote abajo)
  const tapon = add(new THREE.Mesh(caja(XH * 2 - 0.004, 1, ZH * 2 - 0.004, 1.6), caras.map((c) => (c === 'py' ? mTierra : mTalud))), terreno, false, true);
  tapon.geometry.translate(0, 0.5, 0);
  tapon.position.y = HUECO;
  // El montón de tierra
  const monton = add(new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.62, 10, 3), mTierra), terreno, true, true);
  monton.geometry.translate(0, 0.31, 0);
  monton.position.set(-4.95, 0, 3.05);
  // Tierra volando del hueco al montón
  const NT = 48;
  const terrones = add(new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.08, 0.1), mTierra, NT), terreno, true, false);
  // Relleno: la franja entre el muro y el terreno, que se rellena al final (tapa los tubos)
  const relleno = new THREE.Group(); terreno.add(relleno);
  [[-XH, XH, -ZH, -ZE], [-XH, XH, ZE, ZH], [-XH, -XE, -ZE, ZE], [XE, XH, -ZE, ZE]].forEach(([x0, x1, z0, z1]) => {
    const m = add(new THREE.Mesh(caja(x1 - x0, -HUECO, z1 - z0, 1.6), caras.map((c) => (c === 'py' ? mTierra : mTalud))), relleno, false, true);
    m.geometry.translate(0, -HUECO / 2, 0);
    m.position.set((x0 + x1) / 2, HUECO, (z0 + z1) / 2);
    m.visible = false;
  });
  // Replanteo: estacas y cordel
  const estacas = [];
  const puntosCordel = [];
  [[-XH, -ZH], [0, -ZH], [XH, -ZH], [XH, 0], [XH, ZH], [0, ZH], [-XH, ZH], [-XH, 0]].forEach(([x, z]) => {
    const e = add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.05), mMadera), terreno, true, false);
    e.geometry.translate(0, 0.25, 0);
    e.position.set(x * 1.035, 0, z * 1.05);
    estacas.push(e);
    puntosCordel.push(V3(x * 1.035, 0.36, z * 1.05));
  });
  puntosCordel.push(puntosCordel[0].clone());
  const cordelGeo = new THREE.BufferGeometry().setFromPoints(new THREE.CatmullRomCurve3(puntosCordel, false, 'catmullrom', 0).getSpacedPoints(160));
  const cordel = new THREE.Line(cordelGeo, new THREE.LineBasicMaterial({ color: 0xff7a1a }));
  terreno.add(cordel);

  /* -------------------------------------------------------------- 2. cerramiento de ladrillo */
  const piezas = [];   // [x, y, z, largo, giradaEnY]
  const CURSOS = 8, ALTO_L = (0 - FONDO) / CURSOS;
  for (let c = 0; c < CURSOS; c++) {
    const y = FONDO + ALTO_L * (c + 0.5);
    const tirada = (largoTotal, n, colocar) => {
      const l = largoTotal / n;
      if (c % 2 === 0) for (let i = 0; i < n; i++) colocar(-largoTotal / 2 + l * (i + 0.5), l);
      else {
        colocar(-largoTotal / 2 + l * 0.25, l / 2);
        for (let i = 0; i < n - 1; i++) colocar(-largoTotal / 2 + l * (i + 1), l);
        colocar(largoTotal / 2 - l * 0.25, l / 2);
      }
    };
    tirada(XE * 2, 16, (x, l) => piezas.push([x, y, -(ZL + LAD / 2), l, false]));
    tirada(ZL * 2, 8, (z, l) => piezas.push([XL + LAD / 2, y, z, l, true]));
    tirada(XE * 2, 16, (x, l) => piezas.push([-x, y, ZL + LAD / 2, l, false]));
    tirada(ZL * 2, 8, (z, l) => piezas.push([-(XL + LAD / 2), y, -z, l, true]));
  }
  const ladrillos = add(new THREE.InstancedMesh(new THREE.BoxGeometry(1, ALTO_L * 0.93, LAD * 0.97), mLadrillo, piezas.length));
  {
    const col = new THREE.Color();
    piezas.forEach((_, i) => { col.setHSL(0.045 + Math.random() * 0.02, 0.55 + Math.random() * 0.12, 0.42 + Math.random() * 0.08); ladrillos.setColorAt(i, col); });
  }

  /* -------------------------------------------------------------- 3. ferralla */
  const barras = [];   // [x, y, z, eje, largo]
  const paso = 0.25;
  for (let z = -ZL + 0.12; z <= ZL - 0.1; z += paso) barras.push([0, FONDO + 0.07, z, 'x', XL * 2 - 0.1]);
  for (let x = -XL + 0.12; x <= XL - 0.1; x += paso) barras.push([x, FONDO + 0.06, 0, 'z', ZL * 2 - 0.1]);
  const zMuro = ZL - 0.07, xMuro = XL - 0.07, altoMuro = -FONDO - 0.08;
  [-1, 1].forEach((s) => {
    for (let x = -XL + 0.1; x <= XL - 0.1; x += paso) barras.push([x, FONDO / 2, s * zMuro, 'y', altoMuro]);
    for (let y = FONDO + 0.15; y < -0.05; y += paso) barras.push([0, y, s * zMuro, 'x', XL * 2 - 0.1]);
    for (let z = -ZL + 0.1; z <= ZL - 0.1; z += paso) barras.push([s * xMuro, FONDO / 2, z, 'y', altoMuro]);
    for (let y = FONDO + 0.15; y < -0.05; y += paso) barras.push([s * xMuro, y, 0, 'z', ZL * 2 - 0.1]);
  });
  const ferralla = add(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.013, 0.013, 1, 5, 1, true), mAcero, barras.length), raiz, true, false);

  /* -------------------------------------------------------------- 3-4. plomería */
  const yZanja = -0.08, zAtras = -(ZE + 0.07), zDelante = ZE + 0.07, xDcha = XE + 0.07;
  const llegada = (z) => [V3(xDcha, yZanja, z), V3(xDcha, 0.12, z), V3(PAD.x - 0.45, 0.12, z)];
  const tubos = [
    // fase 3: el sumidero, por el fondo hasta el muro de la derecha y fuera
    { fase: 3, ini: 2.68, fin: 2.97, mat: mPVCgris, r: 0.04, puntos: [V3(0, FONDO + 0.1, 0), V3(XL - 0.1, FONDO + 0.1, 0), V3(XL - 0.1, yZanja, 0), V3(xDcha, yZanja, 0), V3(xDcha, yZanja, -ZE + 0.05)] },
    // fase 4: skimmers por detrás, retornos por delante, todo hasta la depuradora
    { fase: 4, ini: 3.05, fin: 3.55, mat: mPVC, r: 0.042, puntos: [V3(-XL + 0.6, -0.08, -ZL + 0.02), V3(-XL + 0.6, yZanja, zAtras), V3(xDcha, yZanja, zAtras), ...llegada(-2.62).slice(1)] },
    { fase: 4, ini: 3.25, fin: 3.8, mat: mPVC, r: 0.038, puntos: [V3(-XL + 1, yZanja, zDelante), V3(xDcha, yZanja, zDelante), V3(xDcha, yZanja, -ZE + 0.25), ...llegada(-2.2).slice(1)] },
    { fase: 4, ini: 3.5, fin: 3.85, mat: mPVCgris, r: 0.042, puntos: [V3(xDcha, yZanja, -ZE + 0.05), V3(xDcha, yZanja, -2.42), ...llegada(-2.42).slice(1)] },
    // fase 6: el aire del banco
    { fase: 6, ini: 5.45, fin: 5.92, mat: mAire, r: 0.02, puntos: [V3(-XI + 0.5, -0.75, -ZI + 0.45), V3(-XI + 0.5, -0.02, -ZI + 0.05), V3(-XI + 0.5, yZanja + 0.04, zAtras + 0.04), V3(xDcha - 0.05, yZanja + 0.04, zAtras + 0.04), V3(xDcha - 0.05, 0.1, zAtras + 0.04), V3(PAD.x - 0.4, 0.1, -2.95)] },
  ].map((t) => { const m = add(new THREE.Mesh(tubo(t.puntos, t.r), t.mat), raiz, true, true); t.malla = m; t.total = m.geometry.index.count; return t; });
  // Retornos: tres bocas en la pared de delante
  const bocas = [-2, 0, 2].map((x) => {
    const m = add(new THREE.Mesh(tubo([V3(x, -0.45, ZI - 0.02), V3(x, -0.45, zDelante), V3(x, yZanja, zDelante)], 0.026), mPVC));
    m.userData.total = m.geometry.index.count;
    return m;
  });

  /* -------------------------------------------------------------- 5. gunitado (y escalera) */
  const gunita = new THREE.Group(); raiz.add(gunita);
  const losas = [
    [-XL, XL, FONDO, -H, -ZL, ZL], [-XL, XL, -H, 0, -ZL, -ZI], [-XL, XL, -H, 0, ZI, ZL],
    [-XL, -XI, -H, 0, -ZI, ZI], [XI, XL, -H, 0, -ZI, ZI],
    // escalera de obra en la esquina de delante a la derecha
    [XI - 0.9, XI, -H, -1.1, ZI - 1, ZI], [XI - 0.6, XI, -1.1, -0.75, ZI - 1, ZI], [XI - 0.3, XI, -0.75, -0.4, ZI - 1, ZI],
  ];
  losas.forEach(([x0, x1, y0, y1, z0, z1]) => {
    const m = add(new THREE.Mesh(caja(x1 - x0, y1 - y0, z1 - z0, 1.4), mGunita), gunita, false, true);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  });
  const sumidero = add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.01, 20), new THREE.MeshStandardMaterial({ color: 0x9aa5ab, roughness: 0.4, metalness: 0.4 })), raiz, false, true);
  sumidero.position.set(0, -H + 0.006, 0);
  // La lanza de gunitar y su chorro
  const lanza = add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.6, 10), mMetal), raiz, true, false);
  const NCH = 90;
  const chorro = new THREE.InstancedMesh(new THREE.SphereGeometry(0.025, 6, 4), new THREE.MeshStandardMaterial({ color: 0xbdb8ae, roughness: 1 }), NCH);
  raiz.add(chorro);

  /* -------------------------------------------------------------- 6. banco curvo de ladrillo */
  const banco = new THREE.Group(); raiz.add(banco);
  banco.position.set(-XI, 0, -ZI);   // la esquina del fondo a la izquierda
  const piezasBanco = [];
  const CB = 5, altoB = (-0.6 - -H) / CB, nB = 6;
  for (let c = 0; c < CB; c++) {
    for (let i = 0; i < nB; i++) {
      const a = (i + 0.5 + (c % 2) * 0.5) / (nB + 0.5) * Math.PI / 2;
      piezasBanco.push([a, -H + altoB * (c + 0.5)]);
    }
  }
  const ladrillosBanco = add(new THREE.InstancedMesh(new THREE.BoxGeometry(0.29, altoB * 0.92, 0.12), mLadrillo, piezasBanco.length), banco);
  {
    const col = new THREE.Color();
    piezasBanco.forEach((_, i) => { col.setHSL(0.045 + Math.random() * 0.02, 0.55, 0.44 + Math.random() * 0.06); ladrillosBanco.setColorAt(i, col); });
  }
  const asiento = add(new THREE.Mesh(new THREE.CylinderGeometry(BANCO_R + 0.07, BANCO_R + 0.07, 0.08, 24, 1, false, 0, Math.PI / 2), mGunita), banco);
  asiento.position.y = -0.56;
  const gresAsiento = add(new THREE.Mesh(new THREE.CylinderGeometry(BANCO_R + 0.08, BANCO_R + 0.08, 0.012, 24, 1, false, 0, Math.PI / 2), mGresBanco), banco, false, true);
  gresAsiento.position.y = -0.513;
  const gresFrente = add(new THREE.Mesh(new THREE.CylinderGeometry(BANCO_R + 0.08, BANCO_R + 0.08, H - 0.56, 24, 1, true, 0, Math.PI / 2), mGresBanco), banco, false, true);
  gresFrente.position.y = (-H - 0.56) / 2;
  [[gresAsiento, 4, 4], [gresFrente, 6, 3]].forEach(([m, su, sv]) => { const uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); });
  const chorros = [0.2, 0.42, 0.64, 0.86].map((k) => {
    const j = add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 12), mPVCgris), banco, false, true);
    const a = k * Math.PI / 2;
    j.position.set(Math.sin(a) * BANCO_R * 0.62, -0.5, Math.cos(a) * BANCO_R * 0.62);
    return j;
  });

  /* -------------------------------------------------------------- 7. gresite y coronación */
  const teselas = [];   // [x, y, z, rotX, rotY, ancho, alto]
  const cubrir = (n1, l1, n2, l2, colocar) => { for (let i = 0; i < n1; i++) for (let j = 0; j < n2; j++) colocar(-l1 / 2 + l1 / n1 * (i + 0.5), -l2 / 2 + l2 / n2 * (j + 0.5), l1 / n1, l2 / n2); };
  cubrir(24, L, 12, W, (x, z, a, b) => teselas.push([x, -H + 0.004, z, -Math.PI / 2, 0, a, b]));
  cubrir(24, L, 5, H, (x, y, a, b) => {
    teselas.push([x, y - H / 2, -ZI + 0.004, 0, 0, a, b]);
    teselas.push([-x, y - H / 2, ZI - 0.004, 0, Math.PI, a, b]);
  });
  cubrir(12, W, 5, H, (z, y, a, b) => {
    teselas.push([-XI + 0.004, y - H / 2, -z, 0, Math.PI / 2, a, b]);
    teselas.push([XI - 0.004, y - H / 2, z, 0, -Math.PI / 2, a, b]);
  });
  [[XI - 0.9, -1.1, XI - 0.6], [XI - 0.6, -0.75, XI - 0.3], [XI - 0.3, -0.4, XI]].forEach(([x0, y, x1], k) => {
    for (let j = 0; j < 3; j++) {
      const z = ZI - 1 + (j + 0.5) / 3;
      teselas.push([(x0 + x1) / 2, y + 0.004, z, -Math.PI / 2, 0, x1 - x0, 1 / 3]);
      const y0 = k === 0 ? -H : [-1.1, -0.75][k - 1];
      teselas.push([x0 - 0.004, (y0 + y) / 2, z, 0, -Math.PI / 2, 1 / 3, y - y0]);
    }
  });
  const gresite = add(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mGresite, teselas.length), raiz, false, true);
  const losasCor = [];
  const anchoCor = 0.34, vuelo = 0.03;
  cubrir(16, XI * 2 + anchoCor * 2 - vuelo * 2, 1, 1, (x, _, a) => { losasCor.push([x, -(ZI + anchoCor / 2 - vuelo), a, false]); losasCor.push([-x, ZI + anchoCor / 2 - vuelo, a, false]); });
  cubrir(8, W, 1, 1, (z, _, a) => { losasCor.push([XI + anchoCor / 2 - vuelo, z, a, true]); losasCor.push([-(XI + anchoCor / 2 - vuelo), -z, a, true]); });
  const coronacion = add(new THREE.InstancedMesh(caja(1, 0.05, anchoCor, 0.5), mPiedra, losasCor.length));

  /* -------------------------------------------------------------- 8. depuradora */
  const depu = new THREE.Group(); raiz.add(depu);
  const piezaDepu = (malla, x, y, z, orden) => { malla.position.set(x, y, z); malla.userData.orden = orden; malla.userData.y = y; add(malla, depu); return malla; };
  piezaDepu(new THREE.Mesh(caja(1.25, 0.08, 1.35, 0.6), mHormigon), PAD.x, 0.04, PAD.z, 0);
  const filtro = new THREE.Group();
  [[new THREE.CylinderGeometry(0.25, 0.25, 0.62, 28), 0.39], [new THREE.SphereGeometry(0.25, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0.7], [new THREE.CylinderGeometry(0.2, 0.26, 0.08, 28), 0.12]]
    .forEach(([g, y]) => { const m = add(new THREE.Mesh(g, mFiltro), filtro); m.position.y = y; });
  const valvula = add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.09, 20), mPVCgris), filtro); valvula.position.y = 0.97;
  const maneta = add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.04), mRojo), filtro); maneta.position.y = 1.03;
  piezaDepu(filtro, PAD.x + 0.25, 0, PAD.z - 0.3, 1);
  const bomba = new THREE.Group();
  const motor = add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 20), mMetal), bomba); motor.rotation.z = Math.PI / 2; motor.position.set(0.17, 0.2, 0);
  const cuerpo = add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.16, 20), mBomba), bomba); cuerpo.rotation.z = Math.PI / 2; cuerpo.position.set(-0.08, 0.2, 0);
  const prefiltro = add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.22, 20), mBomba), bomba); prefiltro.position.set(-0.26, 0.2, 0);
  const pie = add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.22), mMetal), bomba); pie.position.y = 0.04;
  piezaDepu(bomba, PAD.x - 0.15, 0.08, PAD.z + 0.32, 2);
  const conexion = add(new THREE.Mesh(tubo([V3(PAD.x - 0.41, 0.28, PAD.z + 0.32), V3(PAD.x - 0.41, 0.5, PAD.z + 0.32), V3(PAD.x + 0.25, 0.5, PAD.z + 0.32), V3(PAD.x + 0.25, 0.5, PAD.z - 0.05)], 0.03), mPVCgris), depu);
  conexion.userData.orden = 3; conexion.userData.y = 0;
  const llaves = [[PAD.x - 0.45, 0.1, -2.62], [PAD.x - 0.45, 0.1, -2.2], [PAD.x - 0.45, 0.1, -2.42]].map((p, i) => {
    const g = new THREE.Group();
    add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), mPVCgris), g);
    const asa = add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.16), mRojo), g); asa.position.y = 0.06;
    return piezaDepu(g, p[0], p[1], p[2], 4 + i * 0.4);
  });
  const cuadro = new THREE.Group();
  add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.14), mCuadro), cuadro).position.y = 0.72;
  add(new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.005, 0.145), mPVCgris), cuadro).position.y = 0.7;
  [-0.16, 0.16].forEach((x) => { add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.05), mMetal), cuadro).position.set(x, 0.25, 0); });
  const led = add(new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), mLed), cuadro, false, false); led.position.set(0.14, 0.9, 0.075);
  piezaDepu(cuadro, PAD.x + 0.42, 0, PAD.z + 0.5, 5.5);

  /* -------------------------------------------------------------- 9. el agua, el flotador */
  const agua = add(new THREE.Mesh(new THREE.PlaneGeometry(L, W), mAgua), raiz, false, false);
  agua.rotation.x = -Math.PI / 2;
  agua.renderOrder = 2;
  const flotador = new THREE.Group();
  {
    const g = new THREE.TorusGeometry(0.4, 0.13, 18, 48);
    const col = new Float32Array(g.attributes.position.count * 3);
    const amarillo = new THREE.Color(0xffc83d), blanco = new THREE.Color(0xffffff);
    for (let i = 0; i < g.attributes.position.count; i++) {
      const a = Math.atan2(g.attributes.position.getY(i), g.attributes.position.getX(i));
      const c = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 8) % 2 ? amarillo : blanco;
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const aro = add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32 })), flotador, true, false);
    aro.rotation.x = -Math.PI / 2;
  }
  raiz.add(flotador);
  const sombraBase = new THREE.Mesh(new THREE.PlaneGeometry(BX * 2.9, BZ * 3.2), new THREE.MeshBasicMaterial({ map: texturaSombra(), transparent: true, depthWrite: false }));
  sombraBase.rotation.x = -Math.PI / 2; sombraBase.position.y = BY - 0.02;
  raiz.add(sombraBase);

  /* ============================================================== estado según el progreso */
  const ultimo = {};
  const cambio = (clave, v) => { if (ultimo[clave] === v) return false; ultimo[clave] = v; return true; };

  function ponerTerreno(p) {
    const qE = tramo(p, 0.02, 0.2), qC = tramo(p, 0.12, 0.32), qX = suave(tramo(p, 0.28, 0.95));
    if (cambio('estacas', qE + qC * 2 + tramo(p, 1.05, 1.3) * 4)) {
      const fuera = tramo(p, 1.05, 1.3);
      estacas.forEach((e, i) => { const k = rebote(tramo(qE, i / 10, i / 10 + 0.3)) * (1 - fuera); e.scale.set(1, Math.max(0.001, k), 1); e.visible = k > 0.002; });
      cordel.visible = qC > 0 && fuera < 1;
      cordelGeo.setDrawRange(0, Math.round(161 * qC));
    }
    const qG = tramo(p, 6.66, 6.95);
    if (cambio('hueco', qX + qG * 2)) {
      const alto = (0 - HUECO) * (1 - qX);
      tapon.scale.y = Math.max(0.001, alto); tapon.visible = alto > 0.002;
      monton.scale.setScalar(Math.max(0.001, (0.2 + qX * 0.8) * (1 - suave(qG)))); monton.visible = qX > 0.01 && qG < 1;
    }
    const qT = tramo(p, 0.28, 0.98);
    if (cambio('terrones', qT)) {
      for (let i = 0; i < NT; i++) {
        const f = (qT * 9 + i / NT) % 1, vivo = qT > 0 && qT < 1;
        const ox = (((i * 37) % 17) / 17 - 0.5) * 5, oz = (((i * 53) % 13) / 13 - 0.5) * 2.4;
        const yo = -(0 - HUECO) * suave(qT) * 0.9;
        P.set(ox + (monton.position.x - ox) * f, yo + (0.9 - yo) * f + 2.2 * f * (1 - f) + 0.3, oz + (monton.position.z - oz) * f);
        E.set(f * 7 + i, f * 5, i); Q.setFromEuler(E);
        S.setScalar(vivo ? 1 - f * 0.4 : 0.0001);
        terrones.setMatrixAt(i, M.compose(P, Q, S));
      }
      terrones.instanceMatrix.needsUpdate = true;
      terrones.visible = qT > 0 && qT < 1;
    }
    const qR = tramo(p, 6.7, 6.95);
    if (cambio('relleno', qR)) relleno.children.forEach((m) => { m.scale.y = Math.max(0.001, suave(qR) * 0.99); m.visible = qR > 0; });
  }

  function ponerLadrillos(p) {
    const q = tramo(p, 1.04, 1.92);
    if (!cambio('ladrillos', q)) return;
    const n = piezas.length;
    piezas.forEach(([x, y, z, l, gira], i) => {
      const k = rebote(tramo(q, (i / n) * 0.93, (i / n) * 0.93 + 0.07));
      P.set(x, y + (1 - k) * 0.7, z);
      Q.setFromAxisAngle(EJE_Y, gira ? Math.PI / 2 : 0);
      S.set(l * 0.97, 1, 1).multiplyScalar(Math.max(0.0001, Math.min(1, k * 1.2)));
      ladrillos.setMatrixAt(i, M.compose(P, Q, S));
    });
    ladrillos.instanceMatrix.needsUpdate = true;
    ladrillos.visible = q > 0;
  }

  function ponerFerralla(p) {
    const q = tramo(p, 2.04, 2.7);
    if (!cambio('ferralla', q)) return;
    const n = barras.length;
    barras.forEach(([x, y, z, eje, largo], i) => {
      const k = suave(tramo(q, (i / n) * 0.85, (i / n) * 0.85 + 0.15));
      const l = Math.max(0.0001, largo * k);
      const d = eje === 'x' ? EJE_X : eje === 'y' ? EJE_Y : EJE_Z;
      // crecen desde un extremo
      P.set(x, y, z).addScaledVector(d, -largo / 2 + l / 2);
      Q.setFromUnitVectors(EJE_Y, d);
      S.set(1, l, 1);
      ferralla.setMatrixAt(i, M.compose(P, Q, S));
    });
    ferralla.instanceMatrix.needsUpdate = true;
    ferralla.visible = q > 0;
  }

  function ponerTubos(p) {
    tubos.forEach((t, i) => {
      const q = suave(tramo(p, t.ini, t.fin));
      if (!cambio('tubo' + i, q + (t.fase === 6 ? tramo(p, 6.0, 6.12) * 2 : 0))) return;
      const ini = t.fase === 6 ? Math.floor((t.total * 0.14 * tramo(p, 6.0, 6.12)) / 6) * 6 : 0;
      t.malla.visible = q > 0;
      t.malla.geometry.setDrawRange(ini, Math.max(0, Math.floor((t.total * q) / 6) * 6 - ini));
    });
    bocas.forEach((b, i) => {
      const q = suave(tramo(p, 3.6 + i * 0.08, 3.85 + i * 0.08));
      if (!cambio('boca' + i, q)) return;
      b.visible = q > 0;
      b.geometry.setDrawRange(0, Math.floor((b.userData.total * q) / 6) * 6);
    });
  }

  let chorroVivo = 0;
  function ponerGunita(p, t) {
    const q = tramo(p, 4.04, 4.92);
    if (cambio('gunita', q)) {
      revGunita.value = q;
      gunita.visible = q > 0;
      sumidero.visible = p > 4.5;
    }
    // la lanza va por delante del frente de hormigón, y escupe mientras se avanza
    const activa = q > 0 && q < 1;
    lanza.visible = activa;
    chorro.visible = activa && chorroVivo > 0.01;
    if (!activa) return;
    const x = -XL + (q * 1.3 - 0.1) * XL * 2, z = Math.sin(t * 1.7) * (ZI - 0.4);
    lanza.position.set(Math.min(XI - 0.3, x + 0.6), -0.2, z);
    lanza.rotation.set(0, 0, 0.9);
    for (let i = 0; i < NCH; i++) {
      const f = ((t * 1.4 + i / NCH) % 1);
      const ang = (i * 2.399) % (Math.PI * 2), ab = 0.35 * f;
      P.set(lanza.position.x - 0.25 - f * 0.9, lanza.position.y - 0.2 - f * 0.9, z + Math.cos(ang) * ab);
      P.x += Math.sin(ang) * ab * 0.6;
      S.setScalar(Math.max(0.0001, chorroVivo * (1 - f * 0.5)));
      chorro.setMatrixAt(i, M.compose(P, Q.identity(), S));
    }
    chorro.instanceMatrix.needsUpdate = true;
  }

  function ponerBanco(p) {
    const q = tramo(p, 5.04, 5.5);
    if (cambio('banco', q)) {
      const n = piezasBanco.length;
      piezasBanco.forEach(([a, y], i) => {
        const k = rebote(tramo(q, (i / n) * 0.9, (i / n) * 0.9 + 0.1));
        P.set(Math.sin(a) * BANCO_R, y + (1 - k) * 0.6, Math.cos(a) * BANCO_R);
        Q.setFromAxisAngle(EJE_Y, a);
        S.setScalar(Math.max(0.0001, Math.min(1, k * 1.2)));
        ladrillosBanco.setMatrixAt(i, M.compose(P, Q, S));
      });
      ladrillosBanco.instanceMatrix.needsUpdate = true;
      ladrillosBanco.visible = q > 0;
    }
    const qa = tramo(p, 5.88, 5.98);
    if (cambio('asiento', qa)) { asiento.visible = qa > 0; asiento.scale.setScalar(Math.max(0.001, rebote(qa))); }
    const qc = tramo(p, 5.9, 6.0);
    if (cambio('chorros', qc)) chorros.forEach((j) => { j.visible = qc > 0; j.scale.setScalar(Math.max(0.001, rebote(qc))); });
    const qg = tramo(p, 6.2, 6.62);
    if (cambio('gresBanco', qg)) { revBanco.value = qg; gresAsiento.visible = gresFrente.visible = qg > 0; }
  }

  function ponerGresite(p) {
    const q = tramo(p, 6.04, 6.7);
    if (cambio('gresite', q)) {
      const n = teselas.length;
      teselas.forEach(([x, y, z, rx, ry, a, b], i) => {
        const orden = (Math.hypot(x + XI, z + ZI) / (L + 1)) * 0.82 + (y + H) * 0.04;
        const k = rebote(tramo(q, orden * 0.86, orden * 0.86 + 0.14));
        E.set(rx + (1 - k) * 1.4, ry, 0, 'YXZ');
        Q.setFromEuler(E);
        P.set(x, y, z);
        S.set(a * 0.985, b * 0.985, 1).multiplyScalar(Math.max(0.0001, Math.min(1, k * 1.3)));
        gresite.setMatrixAt(i, M.compose(P, Q, S));
        if (!n) return;
      });
      gresite.instanceMatrix.needsUpdate = true;
      gresite.visible = q > 0;
    }
    const qc = tramo(p, 6.72, 6.98);
    if (cambio('coronacion', qc)) {
      const n = losasCor.length;
      losasCor.forEach(([u, v, l, gira], i) => {
        const k = rebote(tramo(qc, (i / n) * 0.85, (i / n) * 0.85 + 0.15));
        if (gira) P.set(u, 0.025 + (1 - k) * 0.6, v); else P.set(u, 0.025 + (1 - k) * 0.6, v);
        Q.setFromAxisAngle(EJE_Y, gira ? Math.PI / 2 : 0);
        S.set(l * 0.985, 1, 1).multiplyScalar(Math.max(0.0001, Math.min(1, k * 1.2)));
        coronacion.setMatrixAt(i, M.compose(P, Q, S));
      });
      coronacion.instanceMatrix.needsUpdate = true;
      coronacion.visible = qc > 0;
    }
  }

  function ponerDepuradora(p) {
    const q = tramo(p, 7.04, 7.9);
    if (!cambio('depu', q)) return;
    depu.children.forEach((m) => {
      const o = m.userData.orden || 0;
      const k = rebote(tramo(q, o / 7, o / 7 + 0.2));
      m.visible = k > 0;
      m.scale.setScalar(Math.max(0.001, Math.min(1, k)));
      m.position.y = (m.userData.y || 0) + (1 - Math.min(1, k)) * 0.5;
    });
    mLed.emissiveIntensity = tramo(p, 7.85, 7.95) * 2.2;
  }

  function ponerAgua(p, t) {
    const q = suave(tramo(p, 8.04, 8.8));
    const nivel = -H + (H - 0.09) * q;
    agua.visible = q > 0.002;
    agua.position.y = nivel;
    uAgua.uNivel.value = q > 0.002 ? nivel : -10;
    uAgua.uT.value = t % 600;
    nAgua.offset.set((t * 0.018) % 1, (t * 0.011) % 1);
    const qf = tramo(p, 8.6, 8.95);
    flotador.visible = qf > 0;
    if (qf > 0) {
      const caida = 1 - rebote(qf);
      flotador.position.set(-1.1, nivel + 0.04 + caida * 1.4 + (reducido ? 0 : Math.sin(t * 1.6) * 0.025), 0.55);
      flotador.rotation.set(reducido ? 0 : Math.sin(t * 1.1) * 0.06, t * 0.12 * (reducido ? 0 : 1), reducido ? 0 : Math.cos(t * 1.3) * 0.05);
    }
    return q > 0.002;
  }

  /* -------------------------------------------------------------- cámara */
  // Un encuadre por fase (el de la fase 1 es CAM[0]): punto al que mira, radio de lo que tiene que caber, acimut
  // (grados, 0 = de frente, positivo = desde la derecha) y elevación. La distancia sale del radio y del ángulo de
  // visión más estrecho, así cabe igual en un lienzo apaisado que en uno vertical. Pasa de un encuadre al siguiente
  // al cambiar de fase, antes de que empiece a construirse lo nuevo.
  const CAM = [
    [0, -1.2, 0.2, 6.8, -28, 38],      // 1 replanteo y hueco: el bloque entero
    [0, -1.0, 0, 5.4, -24, 48],        // 2 cerramiento
    [0, -1.1, 0, 5.0, -36, 54],        // 3 ferralla
    [2.3, -0.5, -0.7, 4.6, -22, 50],   // 4 plomería: del vaso a la depuradora
    [0, -1.0, 0, 5.4, -38, 42],        // 5 gunitado
    [-2.5, -0.9, -1.1, 2.9, 38, 40],   // 6 banco de aire, en la esquina del fondo
    [0, -1.0, 0, 5.0, -30, 50],        // 7 gresite
    [4.8, -0.2, -2.3, 2.5, 24, 30],    // 8 depuradora
    [0.4, -1.0, 0.1, 5.6, -32, 32],    // el primer chapuzón
  ];
  const ULT = CAM.length - 1;
  const objetivo = V3(0, 0, 0);
  let raton = { x: 0, y: 0, vx: 0, vy: 0 };
  function ponerCamara(p, t) {
    const s = Math.min(ULT + 0.4, p + 0.1), i = Math.min(ULT, Math.floor(s)), f = suave((s - i) / 0.4);
    const a = CAM[Math.max(0, i - 1)], b = CAM[i], c = a.map((v, k) => v + (b[k] - v) * f);
    const medio = THREE.MathUtils.degToRad(camara.fov / 2), tv = Math.tan(medio);
    const estrecho = Math.min(medio, Math.atan(tv * camara.aspect));
    const giro = reducido ? 0 : Math.sin(t * 0.12) * (p > 8.6 ? 7 : 1.2);
    const az = THREE.MathUtils.degToRad(c[4] + raton.vx * 5 + giro), el = THREE.MathUtils.degToRad(c[5] - raton.vy * 3);
    objetivo.set(c[0], c[1], c[2]);
    const d = (c[3] * 1.1) / Math.sin(estrecho);
    camara.position.set(objetivo.x + d * Math.cos(el) * Math.sin(az), objetivo.y + d * Math.sin(el), objetivo.z + d * Math.cos(el) * Math.cos(az));
    camara.lookAt(objetivo);
  }

  /* -------------------------------------------------------------- tamaño, rendimiento y bucle */
  let escala = 1, ancho = 1, alto = 1;
  function medir() {
    const r = contenedor.getBoundingClientRect();
    ancho = Math.max(1, Math.round(r.width)); alto = Math.max(1, Math.round(r.height));
    renderer.setPixelRatio(dpr * escala);
    renderer.setSize(ancho, alto, false);
    camara.aspect = ancho / alto;
    camara.updateProjectionMatrix();
    pedirDibujo();
  }

  let pObj = 0, pVis = 0, visible = false, raf = 0, previo = 0, t0 = performance.now(), forzarUno = true;
  let media = 16.7, calentando = 0, lento = 0, retirada = false, sombras = true;
  function fotograma(ahora) {
    raf = 0;
    if (!visible || document.hidden || retirada) return;
    const dt = previo ? Math.min(100, ahora - previo) : 16.7;
    previo = ahora;
    const t = (ahora - t0) / 1000;
    const antes = pVis;
    if (reducido) pVis = pObj;
    else {
      pVis += (pObj - pVis) * (1 - Math.exp(-dt / 1000 * 4.2));
      if (Math.abs(pObj - pVis) < 0.0006) pVis = pObj;
    }
    const mueve = pVis !== antes;
    chorroVivo += ((mueve ? 1 : 0) - chorroVivo) * (1 - Math.exp(-dt / 1000 * 6));
    raton.vx += (raton.x - raton.vx) * (1 - Math.exp(-dt / 1000 * 5));
    raton.vy += (raton.y - raton.vy) * (1 - Math.exp(-dt / 1000 * 5));
    const ratonVivo = Math.abs(raton.x - raton.vx) + Math.abs(raton.y - raton.vy) > 0.002;
    ponerTerreno(pVis); ponerLadrillos(pVis); ponerFerralla(pVis); ponerTubos(pVis);
    ponerGunita(pVis, t); ponerBanco(pVis); ponerGresite(pVis); ponerDepuradora(pVis);
    const conAgua = ponerAgua(pVis, t);
    ponerCamara(pVis, t);
    const ini = performance.now();
    renderer.render(escena, camara);
    const vivo = !reducido && (conAgua || chorroVivo > 0.01 || (pVis > 4.04 && pVis < 4.92 && mueve));
    if (mueve || vivo || ratonVivo) vigilar(dt, performance.now() - ini);
    if (mueve || vivo || ratonVivo || forzarUno) { forzarUno = false; raf = requestAnimationFrame(fotograma); }
    else previo = 0;
  }
  function vigilar(dt, cpu) {
    calentando += dt;
    if (calentando < 1200) return;
    media += (Math.max(dt, cpu) - media) * 0.08;
    if (media > 26) lento += dt; else lento = Math.max(0, lento - dt * 0.5);
    if (lento < 800) return;
    lento = 0; media = 20;
    if (sombras && escala <= 0.8) { sombras = false; sol.castShadow = false; renderer.shadowMap.enabled = false; escena.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); }); }
    else if (escala > 0.55) { escala = Math.max(0.55, escala * 0.8); medir(); }
    else retirarse();
  }
  function retirarse() {
    retirada = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    lienzoEl.classList.remove('lista');
    alRendirse();
  }
  function pedirDibujo() {
    if (!raf && visible && !document.hidden && !retirada) { forzarUno = true; raf = requestAnimationFrame(fotograma); }
  }

  /* -------------------------------------------------------------- montaje */
  contenedor.prepend(lienzoEl);
  medir();
  ponerCamara(0, 0);
  const io = new IntersectionObserver((ent) => {
    visible = ent[ent.length - 1].isIntersecting;
    if (visible) pedirDibujo();
  }, { rootMargin: '120px 0px' });
  io.observe(contenedor);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pedirDibujo(); });
  let espera = 0;
  new ResizeObserver(() => { clearTimeout(espera); espera = setTimeout(medir, 100); }).observe(contenedor);
  lienzoEl.addEventListener('webglcontextlost', (e) => { e.preventDefault(); retirarse(); });
  if (!reducido && !movil) {
    contenedor.addEventListener('pointermove', (e) => {
      const r = contenedor.getBoundingClientRect();
      raton.x = ((e.clientX - r.left) / r.width - 0.5) * 2; raton.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
      pedirDibujo();
    }, { passive: true });
    contenedor.addEventListener('pointerleave', () => { raton.x = 0; raton.y = 0; pedirDibujo(); }, { passive: true });
  }
  // Todo visible un instante para compilar los sombreadores de una vez (sin tirones al llegar a cada fase)
  const fin = 9;
  [ponerTerreno, ponerLadrillos, ponerFerralla, ponerTubos, ponerBanco, ponerGresite, ponerDepuradora].forEach((f) => f(fin));
  ponerGunita(4.5, 0); ponerAgua(fin, 0); lanza.visible = true; chorro.visible = true;
  try { if (renderer.compileAsync) await renderer.compileAsync(escena, camara); else renderer.compile(escena, camara); } catch (e) { /* se compilará al dibujar */ }
  Object.keys(ultimo).forEach((k) => { delete ultimo[k]; });
  [ponerTerreno, ponerLadrillos, ponerFerralla, ponerTubos, ponerBanco, ponerGresite, ponerDepuradora].forEach((f) => f(0));
  ponerGunita(0, 0); ponerAgua(0, 0);
  requestAnimationFrame(() => lienzoEl.classList.add('lista'));
  pedirDibujo();

  return {
    // p de 0 (terreno) a 9 (agua); las fases de Diego son los tramos 0-1 … 7-8
    progreso(p) { pObj = Math.max(0, Math.min(9, p)); pedirDibujo(); },
    get retirada() { return retirada; },
  };
}

// Dónde está assets/3d: junto al núcleo 3D del mapa de importación (sirve en la propuesta y en la web definitiva)
function rutaRecursos() {
  try {
    const mapa = JSON.parse(document.querySelector('script[type="importmap"]').textContent).imports;
    if (mapa.aqf3d) return new URL('./', mapa.aqf3d).href;
  } catch (e) { /* sin mapa legible */ }
  return new URL('../../../assets/3d/', import.meta.url).href;
}
