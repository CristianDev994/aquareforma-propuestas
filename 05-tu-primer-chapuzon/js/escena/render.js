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
  // los módulos del posproceso se piden ya (en paralelo con la construcción de la escena)
  if (S.nivel >= 2) S.promesaPost = Promise.all([import('postprocessing'), S.nivel >= 2 ? import('n8ao') : null]).catch(() => null);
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
      ao: { radio: 0.9, caida: 0.6, intensidad: 2.2, mitad: nivel < 3, calidad: nivel >= 3 ? 'Medium' : 'Performance' },
      bloom: { intensidad: 0.42, umbral: 1.15, radio: 0.62 }
    });
  } catch (err) {
    console.warn('[P5] posproceso no disponible:', err);
    S.post = null;
    renderer.toneMapping = S.tono === 'agx' ? THREE.AgXToneMapping : THREE.NeutralToneMapping;
  }
  if (S.post) {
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

/* Profundidad de campo del chapuzón (pmndrs postprocessing, Zlib): un EffectPass propio justo antes del
   tono (en HDR) que solo se enciende con la cámara a ras de agua; el resto del tiempo no cuesta nada.
   Foco y bokeh en metros (bucle.js los pone cada fotograma). */
async function crearDof(S) {
  try {
    const PP = await import('postprocessing');
    const { composer, tono } = S.post;
    const efecto = new PP.DepthOfFieldEffect(S.camera, { focusDistance: 2.5, focusRange: 1.6, bokehScale: S.nivel >= 3 ? 2.6 : 2.0, resolutionScale: S.nivel >= 3 ? 1 : 0.5 });
    // el cielo (sin profundidad: 1,0) fuera del desenfoque de fondo: con él dentro, el borde de las sierras contra el
    // cielo salía con una raya blanca (las dos zonas a desenfoque máximo, mezcladas en HDR). El cielo es un
    // degradado liso: desenfocado o no se ve igual; las sierras siguen desenfocadas y se funden con él.
    const cm = efecto.cocMaterial, MAG = 'float magnitude=smoothstep(0.0,focusRange,abs(signedDistance));';
    if (cm.fragmentShader.includes(MAG)) {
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
  escalones.push('ondas', 'dpr', 'dpr2');
  // subirTrasMs: con vsync no se ve la holgura y subir es probar; a los 8 s de serie, el AO se encendía y se
  // apagaba cada pocos segundos en un equipo justo (revisión de la ronda 2). Con 30 s (y la espera que se
  // dobla si vuelve a bajar enseguida) apenas oscila; y el AO se funde en 0,7 s en vez de saltar (bucle.js)
  S.gobernador = new N.Gobernador({
    escalones, presupuestoMs: S.calidad.movil ? 1000 / 30 : 1000 / 60, subirTrasMs: 30000,
    alCambiar: ({ nombre, recortado, p90 }) => {
      if (nombre === 'ao') S.aoGob = !recortado;   // bucle.js lo funde
      else if (nombre === 'bloom') S.post.activar('bloom', !recortado);
      else if (nombre === 'reflejo') { S.U.uDetalle.value = recortado ? 0 : 1; if (S.reflejo) S.reflejo.activo = !recortado; }
      else if (nombre === 'ondas') { S.U.uCausticas.value = recortado ? 0 : 1; if (S.causticas) S.causticas.activo = !recortado; }
      // desde el DPR de la pantalla, no desde el tope: con una pantalla 1× reponer a dprMax pintaba a 2× (4 veces
      // los píxeles); en una 1× los dos escalones no tienen nada que recortar
      else if (nombre === 'dpr') { S.dpr = recortado ? Math.max(1, S.dprBase * 0.75) : S.dprBase; S.redimensionar(); }
      else if (nombre === 'dpr2') { S.dpr = recortado ? 1 : Math.max(1, S.dprBase * 0.75); S.redimensionar(); }
      if (N.depurar) console.info('[P5] gobernador:', nombre, recortado ? 'recortado' : 'repuesto', 'p90', p90.toFixed(1), 'ms');
      S.sucio = true;
    }
  });
  return S.gobernador;
}
