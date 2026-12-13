/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · render.js
   Renderer, niveles de calidad (0-3, del núcleo), posproceso y gobernador.
   Nivel 0: sin 3D (respaldo de la página). Nivel 1 (WebGL por software, equipos justos): pintado
   directo con tono neutro, sin pasadas extra. Nivel 2 (móvil, GPU integrada): posproceso con oclusión
   ambiental N8AO a media resolución, bloom y SMAA. Nivel 3 (escritorio con GPU): N8AO completa,
   SMAA alto, fondo 4k y sombras de 2048.
   El gobernador recorta en este orden si el fotograma no llega: AO → reflejos (el plano y el detalle de la
   brisa) → bloom → ondas (cáusticas por malla y analíticas) → DPR.
   ========================================================================== */
import * as THREE from 'three';
import * as N from 'aqf3d';

export function crearRender(S) {
  const { escenario, AQF } = S;
  const calidad = S.calidad = N.detectarCalidad();
  // ronda 3: las gráficas integradas de AMD («Radeon(TM) Graphics», «Radeon 780M Graphics», «Vega 8 Graphics»)
  // salían con nivel 3 (el núcleo solo baja las Intel sin Arc) y la portada iba a 20 fps: empiezan en el 2 y
  // con DPR ≤ 1,25. Las dedicadas («Radeon RX …») no casan con el patrón
  if (!calidad.forzado && calidad.nivel >= 3 && /Radeon(\(TM\))?\s*(\d{3,4}M\s*)?Graphics|Vega\s*\d*\s*Graphics/i.test(calidad.renderer || '')) {
    calidad.nivel = 2;
    calidad.dprMax = Math.min(calidad.dprMax, 1.25); calidad.dpr = Math.min(calidad.dpr, calidad.dprMax);
    calidad.motivos.push('GPU integrada AMD');
  }
  S.nivel = calidad.nivel;
  if (calidad.nivel <= 0) return false;
  let renderer;
  try {
    // con posproceso el antialiasing lo hace SMAA; en el nivel 1 directo, el MSAA del lienzo (salvo por software).
    // El contexto se pide aquí: si la sonda pasó pero el navegador no lo da (GPU en lista negra, demasiados
    // contextos), three escribía tres console.error antes del respaldo; así se va al respaldo en silencio
    const atributos = { alpha: false, antialias: calidad.nivel <= 1 && !calidad.software, powerPreference: 'high-performance',
      stencil: false, depth: true, premultipliedAlpha: true, preserveDrawingBuffer: false };
    const lienzo0 = document.createElement('canvas');
    const ctx = lienzo0.getContext('webgl2', atributos);
    if (!ctx) return false;
    renderer = new THREE.WebGLRenderer({ canvas: lienzo0, context: ctx, ...atributos });
  } catch (err) {
    return false;
  }
  // sin ?debug, three no consulta el estado de cada programa al compilar (getProgramParameter síncrono: bloquea
  // el hilo hasta que el controlador acaba; ronda 3, tareas largas del primer fotograma)
  renderer.debug.checkShaderErrors = N.depurar;
  AQF.escena = true;
  const lienzo = renderer.domElement;
  lienzo.className = 'escenario-lienzo';
  lienzo.setAttribute('aria-hidden', 'true');
  escenario.insertBefore(lienzo, escenario.firstChild);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  S.tono = String(N.param('tono', 'neutral')).toLowerCase() === 'agx' ? 'agx' : 'neutral';
  renderer.toneMapping = S.tono === 'agx' ? THREE.AgXToneMapping : THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;   // r187: suavizado con shadow.radius (PCFSoftShadowMap ya no existe)
  renderer.shadowMap.autoUpdate = false;
  S.dprMax = calidad.dprMax;
  S.dpr = S.dprBase = calidad.dpr;   // dprBase: el de la pantalla (con su tope); los escalones bajan desde él
  renderer.setPixelRatio(S.dpr);

  /* Tope de radiancia de los materiales de three: el destello del sol en el mar (rugosidad mínima de three,
     sol bajo de la hora dorada) puede pasar de 65504, el máximo de los búferes HalfFloat del posproceso;
     ese Inf se extiende con el bloom y deja la imagen en negro. 64 (antes de la exposición) sigue dando un
     destello que satura y brilla. */
  const chunk = THREE.ShaderChunk.opaque_fragment, sin = 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );';
  if (chunk.includes(sin)) THREE.ShaderChunk.opaque_fragment = chunk.replace(sin, 'gl_FragColor = vec4( min( outgoingLight, vec3( 64.0 ) ), diffuseColor.a );');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 7000);
  Object.assign(S, { renderer, lienzo, scene, camera });
  // los módulos del posproceso se piden ya (en paralelo con la construcción de la escena). Ronda 4: N8AO solo
  // fuera del móvil, que no lleva AO (crearPost): se bajaba y se evaluaba para nada (105 KB) y, con su Pass.js
  // descubierto tarde, retrasaba el primer fotograma del móvil con red lenta
  if (S.nivel >= 2) S.promesaPost = Promise.all([import('postprocessing'), S.calidad.movil ? null : import('n8ao')]).catch(() => null);
  return true;
}

/* Contexto WebGL perdido (el navegador lo quita por falta de memoria, un fallo del controlador o al suspender
   la pestaña en el móvil) y recuperado. Mientras falta se ve el póster en vez de un lienzo vacío; al volver,
   three sube otra vez geometrías y texturas, el núcleo rehace el PMREM de los cielos y aquí se recompone lo
   que se pinta una sola vez (el entorno mezclado de cielo.js, el mapa de sombras y las ondas congeladas) y se
   pide un fotograma, que con el reloj fijo o con movimiento reducido nadie más pediría. El gobernador no
   cuenta los fotogramas de la recarga: se vuelven a compilar todos los programas. */
export function vigilarContexto(S) {
  const { lienzo, escenario } = S;
  let perdido = false, estabaListo = false;
  lienzo.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();   // three ya lo hace; sin él, el navegador no devuelve el contexto
    if (perdido) return;
    perdido = true;
    estabaListo = escenario.classList.contains('listo');
    escenario.classList.remove('listo');
  });
  N.alRecuperarContexto(S.renderer, () => {
    if (!perdido) return;
    perdido = false;
    if (S.cielo && S.cielo.recomponer) S.cielo.recomponer();
    S.sombraSucia = true; S.geoSucia = true; S.olasSucias = true;
    if (S.gobernador) S.gobernador.ignorar(4000);
    if (S.despertar) S.despertar();
    // el lienzo vuelve a fundirse sobre el póster cuando ya tiene el primer fotograma
    if (estabaListo) requestAnimationFrame(() => requestAnimationFrame(() => escenario.classList.add('listo')));
  });
}

/* Posproceso (niveles 2 y 3). AO con radio de escala de jardín; bloom solo para lo que pasa de 1,2
   (destellos del sol en el agua, LED de noche): el cielo no brilla de más. */
export async function crearPost(S) {
  const { renderer, scene, camera, nivel } = S;
  if (nivel < 2) return null;
  await S.promesaPost;
  try {
    S.post = await N.crearPosproceso(renderer, scene, camera, {
      nivel, tonemapping: S.tono, exposicion: renderer.toneMappingExposure,
      // ronda 3: sin AO en el móvil (el 26-52 % de su fotograma de GPU, casi invisible a 390)
      ao: S.calidad.movil ? false : { radio: 0.62, caida: 0.52, intensidad: 2.7, mitad: nivel < 3, calidad: nivel >= 3 ? 'High' : 'Performance' },
      bloom: { intensidad: 0.28, umbral: 1.42, radio: 0.5 }
    });
  } catch (err) {
    console.warn('[P5] posproceso no disponible:', err);
    S.post = null;
    renderer.toneMapping = S.tono === 'agx' ? THREE.AgXToneMapping : THREE.NeutralToneMapping;
  }
  // los transparentes (halo, lámina, salpicadura) en el AO costaban 0,3 ms de GPU y otro tanto de CPU sin diferencia
  if (S.post && S.post.n8ao) S.post.n8ao.configuration.transparencyAware = false;
  if (S.post) {
    crearObjetivo(S);
    // la profundidad de campo y, después, la corona del chapuzón (que se pinta ya enfocada), justo antes del tono
    await crearDof(S);
    try {
      const PP = await import('postprocessing');
      const { composer, tono } = S.post, i = composer.passes.findIndex((p) => p.effects && p.effects.includes(tono));
      if (S.chapuzon && S.chapuzon.montarPaso) S.chapuzon.montarPaso(PP, composer, i < 0 ? undefined : i);
    } catch (err) {
      if (N.depurar) console.info('[P5] corona sin paso propio:', err);
    }
  }
  return S.post;
}

/* La cámara virtual comparte el paso de tono. El previo de bloom permanece en HDR y la
   interfaz HTML no pasa por la óptica. Al reconstruir el paso (p. ej. al quitar SMAA)
   se conservan las variantes de salida y la conversión de color del núcleo. */
function crearObjetivo(S) {
  const { tono } = S.post, src = tono.getFragmentShader?.();
  if (!src?.includes('#ifdef FONDO_DIRECTO') || !src.includes('#ifdef SALIDA_SRGB')) return;
  const alta = S.nivel >= 3 && !S.calidad.movil;
  const lente = new THREE.Vector4(), foco = new THREE.Vector2();
  tono.uniforms.set('lente', new THREE.Uniform(lente));
  tono.uniforms.set('nocheFoto', S.U.uNight);
  tono.uniforms.set('evFoco', S.U.uEVFoco);
  if (alta) tono.uniforms.set('focoFoto', new THREE.Uniform(foco));
  S.medirObjetivo = (distancia) => {
    const m = S.camera.projectionMatrix.elements;
    lente.set(1 / m[0], 1 / m[5], m[8], m[9]);
    S.U.uEVFoco.value = S.dof?.paso.enabled && S.tono === 'neutral' ? S.renderer.toneMappingExposure : 0;
    if (!alta) return;
    // Radio en píxeles para una lente delgada a f/4.5, con sensor de 36 mm en su
    // lado largo. El factor restante, |1 - distancia / z|, depende de cada píxel.
    const sensor = 36 / Math.max(1, S.camera.aspect), f = sensor * m[5] / 2;
    const radio = S.lienzo.height / sensor * f * f / (9 * Math.max(100, distancia * 1000 - f));
    foco.set(distancia, S.dof?.paso.enabled ? 0 : radio);
  };
  const optica = alta ? `
    float zFoto = cameraNear * cameraFar / (cameraNear + (1.0-depth)*(cameraFar-cameraNear));
    float coc = min(1.6, focoFoto.y * abs(1.0-focoFoto.x / zFoto));
    // Filtro óptico de paso bajo y disco de desenfoque. Muestreamos el HDR
    // antes del bloom y sumamos solo la diferencia para conservar los destellos.
    vec2 a = vec2(0.91,0.41) * sqrt(0.19 + coc*coc);
    vec2 b = vec2(-a.y,a.x) * texelSize;
    a *= texelSize;
    vec3 nucleo = texture2D(inputBuffer,uv).rgb;
    vec3 borde = texture2D(inputBuffer,uv+a).rgb + texture2D(inputBuffer,uv-a).rgb
               + texture2D(inputBuffer,uv+b).rgb + texture2D(inputBuffer,uv-b).rgb;
    c += (borde*0.25 - nucleo) * mix(0.53,0.78,smoothstep(0.2,1.35,coc));` : '';
  tono.setFragmentShader(src
    .replace('void mainImage', `uniform vec4 lente;
      uniform float nocheFoto;
      uniform float evFoco;
      ${alta ? 'uniform vec2 focoFoto;' : ''}
      void mainImage`)
    .replace('vec3 c = inputColor.rgb;', 'vec3 c = inputColor.rgb;' + optica)
    .replace('#ifdef FONDO_DIRECTO', `
    // Conservar detalle en la cal y la piedra iluminadas. El cielo lleva
    // su propia curva y las luces de noche conservan su color e intensidad.
    if (depth < 1.0 || evFoco > 0.0) {
      float y = dot(c,vec3(0.2126,0.7152,0.0722));
      float l = y * toneMappingExposure;
      vec3 dia = mix(c,vec3(y),0.065);
      dia *= mix(vec3(1.058,1.016,0.973),vec3(1.023,1.0,0.977),smoothstep(0.05,0.6,l));
      dia *= 1.07 / (1.0 + 0.26 * min(l,2.4));
      c = mix(dia,c,nocheFoto);
    }
#ifdef FONDO_DIRECTO`)
    .replace('if (depth < 1.0) c = TONO(c);', 'if (depth < 1.0 || evFoco > 0.0) c = TONO(c);')
    .replace('#ifdef SALIDA_SRGB', `
    // Caída radial suave alrededor del eje de la lente descentrada.
    vec2 r = (uv*2.0 - 1.0 + lente.zw)*lente.xy;
    c *= mix(0.78,1.0,1.0 / pow(1.0 + dot(r,r),2.0));
#ifdef SALIDA_SRGB`));
}

/* Profundidad de campo del chapuzón (pmndrs postprocessing, Zlib): un EffectPass propio justo antes del
   tono (en HDR) que solo se enciende con la cámara a ras de agua; el resto del tiempo no cuesta nada.
   Foco y bokeh en metros (bucle.js los pone cada fotograma). */
async function crearDof(S) {
  try {
    const PP = await import('postprocessing');
    const { composer, tono } = S.post;
    const efecto = new PP.DepthOfFieldEffect(S.camera, { focusDistance: 2.5, focusRange: 1.6, bokehScale: S.nivel >= 3 ? 2.6 : 2.0, resolutionScale: S.nivel >= 3 ? 1 : 0.5 });
    // Con el tono neutro, cielo.js devuelve el fondo a radiancia de escena
    // para incluirlo en el desenfoque. Los demás tonos mantienen su fondo directo.
    const cm = efecto.cocMaterial, MAG = 'float magnitude=smoothstep(0.0,focusRange,abs(signedDistance));';
    if ((S.tono !== 'neutral' || !S.medirObjetivo) && cm.fragmentShader.includes(MAG)) {
      cm.fragmentShader = cm.fragmentShader.replace(MAG, MAG + 'magnitude*=step(depth,0.9999995);');
      cm.needsUpdate = true;
    }
    const paso = new PP.EffectPass(S.camera, efecto);
    paso.enabled = false;
    const i = composer.passes.findIndex((p) => p.effects && p.effects.includes(tono));
    composer.addPass(paso, i < 0 ? undefined : i);
    S.dof = { efecto, paso };
  } catch (err) {
    S.dof = null;
    if (N.depurar) console.info('[P5] sin profundidad de campo:', err);
  }
}

/* Gobernador: escalones de recorte, del primero al último */
export function crearGobernador(S) {
  const escalones = [];
  if (S.post?.n8ao) escalones.push('ao');
  escalones.push('reflejo');
  if (S.post?.bloom) escalones.push('bloom');
  if (S.post?.smaa) escalones.push('smaa');   // 0,6-0,8 ms a 1440
  escalones.push('ondas', 'dpr', 'dpr2');
  // subirTrasMs: con vsync no se ve la holgura y subir es probar; a los 8 s de serie, el AO se encendía y se
  // apagaba cada pocos segundos en un equipo justo (revisión de la ronda 2). Con 30 s (y la espera que se
  // dobla si vuelve a bajar enseguida) apenas oscila; y el AO se funde en 0,7 s en vez de saltar (bucle.js)
  S.gobernador = new N.Gobernador({
    escalones, presupuestoMs: S.calidad.movil ? 1000 / 40 : 1000 / 60, subirTrasMs: 30000, ventanaMs: 1500, enfriamientoMs: 1500,
    alCambiar: ({ nombre, recortado, p90 }) => {
      if (nombre === 'ao') S.aoGob = !recortado;   // bucle.js lo funde
      else if (nombre === 'bloom') S.post.activar('bloom', !recortado);
      else if (nombre === 'smaa') S.post.activar('smaa', !recortado);
      // reflejo y cáusticas: bucle.js los funde (ronda 6: antes saltaban de golpe)
      else if (nombre === 'reflejo') S.reflejoGob = !recortado;
      else if (nombre === 'ondas') S.ondasGob = !recortado;
      // escala de render desde el DPR de la pantalla (no desde el tope: con una pantalla 1× reponer a dprMax pintaba
      // a 2×). Ronda 3: también por debajo de 1 (el lienzo se amplía con el CSS): en una pantalla 1× los dos
      // escalones no recortaban nada
      else if (nombre === 'dpr') { S.dpr = recortado ? S.dprBase * 0.8 : S.dprBase; S.redimensionar(); }
      else if (nombre === 'dpr2') { S.dpr = recortado ? S.dprBase * 0.66 : S.dprBase * 0.8; S.redimensionar(); }
      if (N.depurar) console.info('[P5] gobernador:', nombre, recortado ? 'recortado' : 'repuesto', 'p90', p90.toFixed(1), 'ms');
      S.sucio = true;
    }
  });
  // ronda 3: con el p90 muy por encima del presupuesto (una integrada a 20 fps) baja dos o tres escalones de golpe;
  // de uno en uno y con 2,5 s de espera tardaba 22 s en llegar a su sitio
  const bajarUno = S.gobernador.bajar.bind(S.gobernador);
  S.gobernador.bajar = function (ahora) {
    const x = this.p90 / (this.presupuestoMs * this.margen);
    let n = x > 2 ? 3 : x > 1.4 ? 2 : 1, hecho = false;
    while (n-- > 0 && bajarUno(ahora)) hecho = true;
    return hecho;
  };
  return S.gobernador;
}

/* Ronda 3 (TBT): la compilación inicial, por partes y con un respiro entre ellas: compileAsync de la escena entera
   preparaba ~75 programas en una sola tarea (450 ms en un móvil con la CPU × 4). Cada parte es un puñado de
   objetos de primer nivel con las luces de la escena (todas cuelgan directamente de ella: ninguna se cuenta dos
   veces). También los materiales de pantalla completa del posproceso (AO, bloom, SMAA, el pase de efectos), que
   antes se compilaban de golpe en el primer fotograma: el último pase pinta en pantalla y se compila así. */
const cederR = () => (globalThis.scheduler && typeof globalThis.scheduler.yield === 'function' ? globalThis.scheduler.yield() : new Promise((ok) => setTimeout(ok, 0)));
function materialesDePases(S) {
  const lista = [], visto = new Set(), recorridos = new Set();
  const coger = (m, pantalla) => { if (m && m.isMaterial && !visto.has(m)) { visto.add(m); lista.push([m, pantalla]); } };
  const util = (v) => v && typeof v === 'object' && !v.isTexture && !v.isObject3D && !v.isWebGLRenderer && !v.isRenderTarget && !v.isWebGLRenderTarget &&
    !v.isBufferGeometry && !(v instanceof Map) && !(v instanceof Set) && !ArrayBuffer.isView(v);
  // efectos y pases internos (N8AO, bloom, SMAA, DoF): materiales, pases con material y cuádriceps con .material
  const recorrer = (v, nivel) => {
    if (!util(v) || recorridos.has(v)) return;
    recorridos.add(v);
    if (v.isMaterial) { coger(v, false); return; }
    if (v.fullscreenMaterial) coger(v.fullscreenMaterial, false);
    if (v.material && v.material.isMaterial) coger(v.material, false);
    if (nivel > 0) (Array.isArray(v) ? v : Object.values(v)).forEach((w) => recorrer(w, nivel - 1));
  };
  S.post.composer.passes.forEach((p) => {
    if (p.effects && typeof p.recompile === 'function') { try { p.recompile(); } catch (e) { /* sin recompile */ } }
    coger(p.fullscreenMaterial, !!p.renderToScreen);
    recorridos.add(p);
    [].concat(p.effects || [], Object.values(p)).forEach((v) => recorrer(v, 3));
  });
  return lista;
}
// el triángulo de pantalla completa de postprocessing (posición y uv, sin normales): con un plano de three (que
// lleva normales) la clave del programa no coincidía y el pase se volvía a compilar al pintarse
function geoPantalla(S) {
  const p = S.post && S.post.composer.passes.find((x) => x.screen && x.screen.geometry);
  return p ? p.screen.geometry : new THREE.PlaneGeometry(2, 2);
}
/* Ronda 4: los programas del mapa de sombras se compilan como los pinta él (WebGLShadowMap, getDepthMaterial): con
   el material de sombra propio del objeto (customDepthMaterial, como el de la ferralla bajo la gunita) o con uno de
   profundidad como el de serie de three (los programas se comparten por su clave), con la cara, los mapas y el
   recorte que three copia del material del objeto, sin niebla (pinta sin escena) y en un objetivo (sin tono ni
   sRGB). Antes se compilaban la primera vez que el objeto proyectaba sombra, en pleno scroll. Uno por variante. */
const CARA_SOMBRA = [THREE.BackSide, THREE.FrontSide, THREE.DoubleSide];
function escenaSombras(raiz) {
  const esc = new THREE.Scene(), vistas = new Set();
  raiz.traverse((o) => {
    const m = o.material;
    if (!o.isMesh || !o.castShadow || !m || Array.isArray(m)) return;
    // three copia el mapa (y el de alfa y el de desplazamiento) aunque no haya alphaTest: cambian la clave
    const propio = o.customDepthMaterial, cara = m.shadowSide !== null && m.shadowSide !== undefined ? m.shadowSide : CARA_SOMBRA[m.side];
    const firma = [propio ? propio.uuid : '-', o.isInstancedMesh ? 1 : 0, o.instanceColor ? 1 : 0, cara, !!m.map, !!m.alphaMap, m.alphaTest > 0,
      !!m.displacementMap, m.alphaToCoverage ? 1 : 0, o.geometry.morphAttributes.position ? 1 : 0, o.geometry.attributes.uv1 ? 1 : 0].join();
    if (vistas.has(firma)) return;
    vistas.add(firma);
    const d = propio || new THREE.MeshDepthMaterial();
    d.side = cara; d.alphaMap = m.alphaMap; d.alphaTest = m.alphaToCoverage ? 0.5 : m.alphaTest; d.map = m.map;
    d.clipShadows = m.clipShadows; d.clippingPlanes = m.clippingPlanes; d.clipIntersection = m.clipIntersection;
    d.displacementMap = m.displacementMap; d.displacementScale = m.displacementScale; d.displacementBias = m.displacementBias;
    const q = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, d, 1) : new THREE.Mesh(o.geometry, d);
    if (o.isInstancedMesh && o.instanceColor) q.instanceColor = o.instanceColor;
    q.castShadow = true; q.receiveShadow = o.receiveShadow; q.frustumCulled = false;
    esc.add(q);
  });
  return esc;
}
/* Compila en paralelo los programas de sombra de un objeto (o de la escena); la promesa se cumple al estar listos */
function compilarSombras(S, raiz) {
  const { renderer, scene, camera } = S, esc = escenaSombras(raiz || scene);
  if (!esc.children.length || !renderer.shadowMap.enabled) return Promise.resolve();
  const prev = renderer.getRenderTarget(), rt = new THREE.WebGLRenderTarget(1, 1), niebla = scene.fog;
  let p;
  try {
    renderer.setRenderTarget(rt);
    scene.fog = null;
    p = renderer.compileAsync(esc, camera, scene).catch(() => {});
  } finally {
    scene.fog = niebla;
    renderer.setRenderTarget(prev);
  }
  return p.then(() => rt.dispose());
}
export async function compilarPorPartes(S) {
  const { renderer, scene, camera } = S;
  S.compilarSombras = (raiz) => compilarSombras(S, raiz);
  /* Ronda 6: también sin KHR_parallel_shader_compile (SwiftShader y algunos navegadores), por el mismo camino:
     compileAsync compila entonces en el acto, pero por partes y con las sombras y los pases. Antes se hacía
     renderer.compile de la escena y nada más: la sombra de lo que aún no se ve (la ferralla, con su material de
     sombra propio) se compilaba la primera vez que la proyectaba, en plena bajada por la obra. */
  const destino = renderer.getRenderTarget(), promesas = [];
  try {
    const hijos = scene.children.filter((o) => !o.isLight);
    for (let i = 0; i < hijos.length; i += 12) {
      renderer.setRenderTarget(destino);
      for (let k = i; k < Math.min(i + 12, hijos.length); k++) promesas.push(renderer.compileAsync(hijos[k], camera, scene).catch(() => {}));
      await cederR();
    }
    promesas.push(compilarSombras(S));
    if (S.post) {
      const geo = geoPantalla(S), aPantalla = new THREE.Scene(), aTextura = new THREE.Scene();
      materialesDePases(S).forEach(([m, pantalla]) => { const q = new THREE.Mesh(geo, m); q.frustumCulled = false; (pantalla ? aPantalla : aTextura).add(q); });
      renderer.setRenderTarget(null);
      promesas.push(renderer.compileAsync(aPantalla, camera).catch(() => {}));
      renderer.setRenderTarget(S.post.composer.inputBuffer);
      promesas.push(renderer.compileAsync(aTextura, camera).catch(() => {}));
    }
  } catch (e) {
    if (N.depurar) console.info('[P5] compilar por partes:', e);
  } finally {
    renderer.setRenderTarget(destino);
  }
  await Promise.all(promesas);
}

/* Ronda 3 (TBT): geometrías y texturas a la GPU por partes antes del primer fotograma (antes, todas en él: unos
   0,6 s seguidos en un móvil con la CPU × 4). Cada parte pinta en un objetivo de 1 × 1 un puñado de objetos de
   primer nivel con la cámara del primer fotograma (lo que no ve no se sube, como antes) y sin tocar el mapa de
   sombras (los programas son los mismos: ya están compilados) */
export async function subirPorPartes(S) {
  const { renderer, scene, camera } = S;
  if (renderer.getContext().isContextLost()) return;
  const destino = renderer.getRenderTarget(), rt = new THREE.WebGLRenderTarget(1, 1);
  const hijos = scene.children.filter((o) => !o.isLight), vis = hijos.map((o) => o.visible);
  const sombra = renderer.shadowMap.needsUpdate;
  try {
    for (let i = 0; i < hijos.length; i += 12) {
      hijos.forEach((o, k) => { o.visible = vis[k] && k >= i && k < i + 12; });
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      hijos.forEach((o, k) => { o.visible = vis[k]; });
      await cederR();
      if (renderer.getContext().isContextLost()) break;
    }
  } catch (e) {
    if (N.depurar) console.info('[P5] subir por partes:', e);
  } finally {
    hijos.forEach((o, k) => { o.visible = vis[k]; });
    renderer.shadowMap.needsUpdate = sombra;
    renderer.setRenderTarget(destino);
    rt.dispose();
  }
}

/* Ronda 3: lo que se estrena más tarde se compila en reposo tras el revelado, en paralelo y sin pintar
   (compileAsync con KHR_parallel_shader_compile): la profundidad de campo del chapuzón. Así el primer chapuzón
   no compila en el fotograma del impacto (antes, unos 9 programas al tocar el agua). Las texturas nuevas se
   suben a la GPU de una en una, también en reposo. Ronda 4: los focos LED ya no son SpotLight (luces.js) y no
   tienen variantes que compilar. */
/* Reserva en la GPU los destinos de un efecto apagado y los limpia (con una limpieza basta: el navegador ya no tiene
   que hacerlo en su primer uso). Si cambia el tamaño del lienzo, three los vuelve a reservar al usarlos. */
function prepararDestinos(S, raiz) {
  const { renderer } = S;
  if (!raiz || renderer.getContext().isContextLost()) return;
  const rts = new Set();
  const buscar = (v, n) => {
    if (!v || typeof v !== 'object' || n < 0) return;
    if (v.isRenderTarget || v.isWebGLRenderTarget) { rts.add(v); return; }
    if (v.isTexture || v.isMaterial || v.isCamera || v.isObject3D || v.isWebGLRenderer || v instanceof Map || v instanceof Set || ArrayBuffer.isView(v)) return;
    (Array.isArray(v) ? v : Object.values(v)).forEach((w) => buscar(w, n - 1));
  };
  buscar(raiz, 2);
  const prev = renderer.getRenderTarget();
  try {
    rts.forEach((rt) => { renderer.setRenderTarget(rt); renderer.clear(); });
  } catch (e) {
    if (N.depurar) console.info('[P5] preparar destinos:', e);
  } finally {
    renderer.setRenderTarget(prev);
  }
  return rts.size;
}
export function crearPrecalentar(S) {
  const enReposo = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 2500 }) : (f) => setTimeout(f, 250);
  /* Ronda 4: lo que no corre prisa (atrezo extra, texturas que no hacen falta ya) espera a
     que el usuario lleve 0,7 s sin desplazarse ni tocar: compilar y subir a la GPU con KHR_parallel_shader_compile
     no ocupa el hilo principal, pero sí la GPU, y en pleno scroll daba fotogramas de 60-75 ms (primera bajada a
     1440). Tope de 12 s: después se hace igual. */
  const enCalma = (f) => {
    const t0 = performance.now();
    const g = () => { if (performance.now() - (S.ultimaActividad || 0) < 700 && performance.now() - t0 < 12000) setTimeout(() => enReposo(g), 250); else f(); };
    enReposo(g);
  };
  S.enCalma = enCalma;
  let pendiente = false;
  let compilado = false;
  /* Si cambia el tamaño del lienzo (girar el móvil, el gobernador con la resolución), postprocessing redimensiona los
     destinos de la profundidad de campo y three los suelta: se vuelven a preparar, en calma y con el efecto apagado
     (lo llama redimensionar(), en bucle.js) */
  let dofPendiente = false;
  S.prepararDof = () => {
    if (!compilado || !S.dof || dofPendiente) return;
    dofPendiente = true;
    enCalma(() => { dofPendiente = false; if (S.dof && !S.dof.paso.enabled) prepararDestinos(S, S.dof.efecto); });
  };
  function compilar() {
    pendiente = false;
    const { renderer, camera } = S;
    // una sola vez (ronda 4: la segunda pasada, al llegar la obra, volvía a montar el pase de efectos y la GPU
    // recompilaba su programa en plena bajada: un fotograma de 75 ms)
    if (compilado || renderer.getContext().isContextLost()) return;
    compilado = true;
    S.marca('precalentar');
    const prev = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(S.post ? S.post.composer.inputBuffer : null);
      if (S.dof) {
        const mats = new Set(), coger = (o) => { if (o && o.isMaterial) mats.add(o); else if (o && o.fullscreenMaterial) mats.add(o.fullscreenMaterial); };
        try { S.dof.paso.recompile(); } catch (e) { /* sin recompile en esta versión */ }
        coger(S.dof.paso);
        Object.values(S.dof.efecto).forEach((v) => {
          coger(v);
          if (v && typeof v === 'object' && !v.isMaterial && !v.isTexture && !v.isCamera && !(v instanceof Map)) Object.values(v).forEach(coger);
        });
        const esc = new THREE.Scene(), geo = geoPantalla(S);
        mats.forEach((m) => { const q = new THREE.Mesh(geo, m); q.frustumCulled = false; esc.add(q); });
        renderer.compileAsync(esc, camera).catch(() => {});
        // ronda 6: y en el siguiente respiro, sus destinos (8, del tamaño del lienzo), que three reservaba y el
        // navegador limpiaba en el fotograma en que se encendía, a las puertas del chapuzón
        enReposo(() => prepararDestinos(S, S.dof.efecto));
      }
    } catch (err) {
      if (N.depurar) console.info('[P5] precalentar:', err);
    } finally {
      renderer.setRenderTarget(prev);
    }
  }
  // ronda 3 (TBT): antes de subirla, la imagen se descodifica fuera del hilo principal (HTMLImageElement.decode;
  // TextureLoader no lo hace y texImage2D la descodificaba en el acto); el lote avisa al terminar
  const cola = [], avisos = [], enCurso = new Set(), sinPrisa = new WeakSet();
  let esperando = false;
  function subirUna() {
    // si solo quedan las que no corren prisa y el usuario se está moviendo, esperan a la calma (las urgentes, no)
    if (cola.length && cola.every((x) => sinPrisa.has(x)) && performance.now() - (S.ultimaActividad || 0) < 700) {
      if (!esperando) { esperando = true; enCalma(() => { esperando = false; subirUna(); }); }
      return;
    }
    const i = cola.findIndex((x) => !sinPrisa.has(x));
    const t = i > 0 ? cola.splice(i, 1)[0] : cola.shift();
    if (t) enCurso.add(t);
    const hecho = () => {
      if (t && !S.renderer.getContext().isContextLost()) S.renderer.initTexture(t);
      if (t) enCurso.delete(t);
      for (let k = avisos.length - 1; k >= 0; k--) if (avisos[k].ts.every((x) => !cola.includes(x) && !enCurso.has(x))) { avisos[k].ok(); avisos.splice(k, 1); }
      if (cola.length) enReposo(subirUna);
    };
    const img = t && t.image;
    if (img && typeof img.decode === 'function') img.decode().then(() => enReposo(hecho), () => enReposo(hecho));
    else hecho();
  }
  S.subirTexturas = function (lotes, calma) {
    const antes = cola.length, ts = [];
    lotes.forEach((o) => { if (o) Object.values(o).forEach((t) => { if (t && t.isTexture) { ts.push(t); if (calma) sinPrisa.add(t); else sinPrisa.delete(t); if (!cola.includes(t)) cola.push(t); } }); });
    if (!enCurso.size && cola.length && (!antes || (esperando && !calma))) enReposo(subirUna);
    if (ts.every((x) => !cola.includes(x) && !enCurso.has(x))) return Promise.resolve();
    return new Promise((ok) => avisos.push({ ts, ok }));
  };
  S.precalentar = function () { if (!pendiente) { pendiente = true; enReposo(compilar); } };
  return S.precalentar;
}
