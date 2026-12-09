/* =============================================================================
   agua3d/motor.js — NIVEL 2-3 del agua de la propuesta 1: la piscina trazada píxel a píxel, con la
   superficie viva y cáusticas de verdad. Módulo ES: lo carga js/agua3d.js (script clásico) solo si el
   equipo puede, y toma el relevo del nivel 1 (agua.js) sustituyendo los métodos del MISMO
   window.Agua que usa main.js.

   Cada fotograma, en el modo físico (texturas de media precisión en las que se pueda pintar):
   1. La superficie viva (agua3d/sim.js): ecuación de ondas en la GPU con las gotas, la estela del
      puntero y el chapoteo del scroll contra las paredes; se suma al oleaje analítico (fases en la CPU).
   2. Las cáusticas (agua3d/causticas.js): una malla de la superficie refracta el sol y se proyecta al
      fondo y a las paredes; la luz de cada triángulo es la razón de áreas (técnica de «WebGL Water»,
      Evan Wallace, MIT, reescrita para esta piscina).
   3. La piscina (agua3d/glsl.js, FRAG_PISCINA): por píxel, Fresnel con el cielo HDR, refracción,
      fondo en pendiente y paredes, gresite de vidrio con el logo en mosaico (campo de distancias
      generado desde el SVG de la cabecera: agua3d/logo.js), luz del sol con las cáusticas y
      absorción. Con la resolución reducida (gobernador) se pinta en una textura y un pase de nitidez
      propio, tipo CAS, la lleva al tamaño del lienzo.
   4. Posproceso del núcleo: bloom de los destellos y las cáusticas, tono y SMAA (escritorio).
   Sin esas texturas: modo analítico (oleaje, gotas y cáusticas en fórmulas, como en la etapa 1).

   Parámetros de prueba: ?t=7.3 (congela el tiempo), ?gota=edad[,x,y[,fuerza]][;…] (gotas que ya
   cayeron; x, y en px de la ventana, o en fracción si ≤ 1), ?estela=edad,x0,y0,x1,y1[,duración] (un
   trazo del puntero), ?chapoteo=edad[,fuerza] (un frenazo del scroll), ?analitico, ?escala=0.7
   (resolución de la piscina, para ver el pase de nitidez), ?grano=0.035, ?disp=0|1 (dispersión de las
   cáusticas), ?vercaus (enseña la textura de cáusticas), ?debug, ?tono=agx|neutral|aces, ?expo=1.25,
   ?vista=0.42; ajustes finos: ?simgota, ?simestela, ?simlinea (fuerza de cada impulso, 1 = la de
   serie), ?simamort, ?simvisc, ?simvel, ?simvista, ?caushondo, ?caushalo; ?recortes=n (escalones del
   gobernador ya recortados; 99: baja al nivel 1); ?poster (para renderizar los respaldos); ?noche=0 (sin
   el final de noche de Contacto) o ?noche=0.8 (fijo), ?led=10 (luz del foco).
   Niveles: el gobernador del núcleo recorta, por este orden, la dispersión de las cáusticas, los rayos,
   las partículas, el bloom, la simulación (malla de cáusticas a la mitad por eje y subpasos de 1/60 s),
   la resolución (85 %, SMAA, 70 %, 55 %) y, al final, devuelve el agua al nivel 1 (agua.js). En reposo
   (main.js pinta a 30 fps) no mide: esos fotogramas no son lentos.
   Final de Contacto: al llegar la pared del pie (el fondo del último vaso) anochece y se enciende el
   foco LED de esa pared (su luz en el fondo y en las motas, el agua que brilla a su alrededor y la lente).
   Código propio. Créditos de las técnicas en agua3d/glsl.js y en el diario.
   ============================================================================= */
import {
  BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, HalfFloatType, LinearFilter, Mesh, OrthographicCamera,
  RGBAFormat, Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget
} from 'three';
import * as N from 'aqf3d';
import { VERT_TRI, GLSL_ONDAS, GLSL_SIM, GLSL_PAREDES, GLSL_INTRO, FRAG_PISCINA, FRAG_NITIDEZ } from './glsl.js';
import { crearSimulacion } from './sim.js';
import { crearCausticas } from './causticas.js';
import { crearCampoLogo } from './logo.js';
import { crearParticulas } from './particulas.js';

const qs = new URLSearchParams(location.search);
const num = (n, def) => { const v = parseFloat(qs.get(n)); return Number.isFinite(v) ? v : def; };
// Marcas del arranque (panel Performance y tools: aqf1:…)
const marca = (n) => { try { performance.mark('aqf1:' + n); } catch (e) { /* nada */ } };
// Ceder el hilo entre los pasos pesados del arranque (la página sigue animando mientras se prepara el 3D)
const ceder = () => (globalThis.scheduler && scheduler.yield ? scheduler.yield() : new Promise((r) => setTimeout(r, 0)));
/* Los materiales que cuelgan de un objeto (los pases del posproceso y los de dentro de cada efecto: bloom,
   SMAA…), para compilarlos antes del primer fotograma. Recorre sus propiedades sin entrar en texturas,
   geometrías, destinos ni el renderer. */
function materialesDe(raiz) {
  const out = new Set(), vistos = new Set();
  (function mirar(o, prof) {
    if (!o || typeof o !== 'object' || vistos.has(o) || prof > 7) return;
    vistos.add(o);
    if (o.isMaterial) { out.add(o); return; }
    // Las escenas, no: la de la RenderPass es la de la piscina (se compila aparte, para su destino)
    if (o.isScene || o.isTexture || o.isBufferGeometry || o.isRenderTarget || o.isWebGLRenderer || o.isCamera || ArrayBuffer.isView(o)) return;
    for (const k of Object.keys(o)) {
      let v;
      try { v = o[k]; } catch (e) { continue; }
      mirar(v, prof + 1);
    }
  })(raiz, 0);
  return [...out];
}

/* ───────────── Constantes de la piscina ───────────── */
const N_AGUA = 1.333;
const TESELA_M = 0.025;             // gresite de 2,5 cm
const JUNTA_M = 0.0022;             // junta de 2,2 mm
const PROF_MIN = 1.0, PROF_MAX_M = 3.0;   // m: la portada y el contacto (data-prof 0 → 3)
// Sol alto de mediodía de verano (76°, el de Málaga en junio), desde arriba y a la derecha: la sombra de
// cada borde cae sobre el agua bajo los titulares (más contraste), pero es una franja (unos 190 px bajo la
// cabecera; con 70° y desde el norte tapaba casi media portada y el agua parecía de noche) y la pared
// iluminada es la de abajo de cada vaso. Su reflejo queda fuera del encuadre, arriba a la derecha: solo
// asoma en destellos cuando las ondas se inclinan. ?solelev= para probar otras alturas.
const SOL_ELEV = Math.max(40, Math.min(88, num('solelev', 76))), SOL_DIR = [0.6, -0.8];
// Agua de piscina limpia (1/m): el rojo se va en pocos metros y el verde y el azul casi no se absorben, así
// que un vaso de 3 m sigue siendo turquesa (lo que oscurece lo hondo es uGrado, por legibilidad, y la
// dispersión). Con la de antes (0,42; 0,13; 0,115) el agua salía de mar hondo o de noche.
const ABSORCION = [0.38, 0.062, 0.024];
const HONDO = [0.0028, 0.036, 0.074];          // radiancia del agua muy honda, ya expuesta (≈ Abismo #05304A)
const EXPO = num('expo', 1.4);
// Luz del cielo que llega al fondo, en fracción de la del HDR: el cielo de Kloofendal está medio nublado (da
// tanta luz como el sol) y con él las cáusticas perdían la mitad del contraste. La piscina es de un día
// despejado: el sol pone la mayor parte de la luz (?cielo=0.9 deja la del HDR)
const CIELO_K = Math.max(0, num('cielo', 0.5));
// Realce de las cáusticas: c^γ·k (los filamentos ganan, las celdas oscurecen y la media casi no cambia);
// ?causgamma=1 lo quita
// (1,3: con 1,8 los cruces quemaban y la red se leía como neón o plasma) y una rodilla para los picos
// (?rodilla=0 la quita): un cruce no pasa de unas 2,5 veces la media
const CAUS_GAMMA = Math.max(0.5, Math.min(3, num('causgamma', 1.3))), CAUS_NORM = 1 / (1 + 0.42 * (CAUS_GAMMA - 1));
const CAUS_RODILLA = Math.max(0, num('rodilla', 0.3));
const DISP_URL = qs.has('disp') && qs.get('disp') !== '0';   // ?disp=1: con dispersión (ver conDisp)
const LOGO_CONTORNO_T = Math.max(0, num('contorno', 1));      // la fila clara alrededor del logo (teselas; 0: sin ella)
// Y debajo de la letra, además, desenfocadas: niveles de mipmap de más (unos ×5 de borrosidad)
const CAUS_TEXTO_LOD = Math.max(0, num('textolod', 2.4));
// Sol algo cálido (blanco de mediodía, no el blanco azulado del HDR): en lo somero la red es dorada y blanca;
// en lo hondo el agua ya se come el rojo
const SOL_TINTE = [1.06, 0.99, 0.86];
// Hondura de cada tramo (el profundímetro: portada 0, contacto 1): menos luz en el fondo (hasta un 45 %
// menos a 3 m), más azul (hacia el Abismo) y cáusticas más suaves. Sin saturar a media página
const GRADO_LUZ = 0.45, GRADO_AZUL = [0.36, 0.13, 0], GRADO_CONTRASTE = 0.5;
// Detrás de los bloques de texto (los de tipo 2 de main.js), las cáusticas pierden esta parte de su contraste:
// la luz media no cambia y el texto blanco no queda encima de un filamento casi blanco (?textocaus=0 lo quita)
const CAUS_TEXTO = Math.max(0, Math.min(1, num('textocaus', 0.9)));
const TONO = /^(agx|neutral|aces)$/.test(qs.get('tono') || '') ? qs.get('tono') : 'neutral';
const AMP_FINAS = 0.00055;          // m: amplitud de la onda fina de 11 cm (∝ λ^1,6)
const VEL_FINAS = 0.25;             // fracción de la velocidad física (calma de piscina)
const VISTA_FINAS = num('vista', 0.42);
const CIELO = 'kloofendal_48d_partly_cloudy_puresky';
const MAX_GOTAS = 16, SUAVES = 10;
// Rayos (dispersión del sol en el agua, 1/m con la fase): desde arriba, con el sol casi cenital, apenas se ven
// (quitarlos cambiaba el 2,6 % de los píxeles en más de 10 niveles) y su ruido azul dejaba un punteado en el
// borde de la sombra de la coronación: fuera por defecto; ?rayos=0.12 los pone
const RAYOS_F = Math.max(0, Math.min(2, num('rayos', 0)));
const RAYOS_BORROSO = 0.08;        // px de borrosidad de los haces por px de altura sobre el fondo
// ?poster: para renderizar los respaldos (herramientas/respaldos.js): calidad de escritorio y la densidad
// del dispositivo (hasta 3), sin partículas ni grano (una imagen fija no los necesita y comprime peor)
const POSTER = qs.has('poster');
const PARTICULAS = num('particulas', 1) > 0 && !POSTER;   // ?particulas=0: sin motas, burbujas ni gotas
// Las motas en suspensión no se veían (quitarlas cambiaba el 0,03 % de los píxeles): fuera por defecto, y su
// coste para las cáusticas y los destellos. Quedan las gotas y las burbujas de la entrada y de los toques.
// ?motas=1 las pone
const MOTAS = num('motas', 0) > 0;
const GRANO = POSTER ? 0 : num('grano', 0.035);  // grano fino: ±1,75 % de la luz, distinto en cada fotograma
const ESCALA_URL = num('escala', 0);
const SIM_VISTA = num('simvista', 1);   // peso de la simulación en la refracción de la vista
// ?recortes=n (pruebas): los n primeros escalones del gobernador ya recortados al tomar el relevo (con un
// número mayor que los escalones, baja hasta el nivel 1)
const RECORTES_URL = Math.max(0, Math.round(num('recortes', 0)));
// Borrosidad de las cáusticas en el fondo: el disco del sol (0,53°, 0,4° dentro del agua) da 0,007 px por
// px de profundidad; con algo de turbidez, 0,009. Más un halo ancho (la luz dispersada hacia delante).
// Más nítidas que el disco del sol (unos 7 px a 1 m): así se ven en las fotos de una piscina a pleno sol
// (en lo hondo, unas 3,5 veces más borrosas que antes: filamentos anchos y suaves, no celdas redondas)
const CAUS_BASE = 0.8, CAUS_HONDO = num('caushondo', 0.0055), CAUS_HALO = num('caushalo', 0.05);
// Orillas: el agua queda 15 cm por debajo de la coronación (el plano de la página, el DOM): entre las dos
// asoma la pared seca con la cenefa, el menisco y el quiebro de la refracción. ?borde=0 la quita.
const BORDE_M = Math.max(0, Math.min(0.3, num('borde', 0.15)));
// «Se hace más hondo»: al entrar un vaso por abajo, su ojo está más alto (la perspectiva se aplana) y baja
// hasta el de serie cuando su pared de arriba llega a la parte alta de la ventana (ligado al scroll)
const DOLLY = Math.max(0, num('dolly', 0.6));
// Chapoteo contra las paredes (un tirón del scroll): el nivel sube en una y baja en la otra, y oscila
// (2 cm por unidad, 3 como mucho: con 3,5 y 5 el agua dejaba al descubierto una franja de pared muy alta)
const CHAP_A = 0.02, CHAP_T = 1.0, CHAP_TAU = 1.1;   // m por unidad de fuerza, periodo y caída (s)
// El final de Contacto: cuando la pared del pie (el fondo del último vaso) sube por la ventana, anochece y se
// enciende el foco LED del centro de esa pared (?noche=0 lo quita; ?noche=0.8 lo fija, para capturas)
const NOCHE_URL = qs.has('noche') ? Math.max(0, Math.min(1, num('noche', 1))) : null;
const LED = [0.86, 0.96, 1.0], LED_I = Math.max(0, num('led', 10));   // color (blanco frío, lineal) e irradiancia a 1 m, de frente (el sol: 4)
const OJO_NOCHE = num('ojonoche', 0.25);   // cuánto sube el ojo del último vaso al anochecer (fracción de la ventana)
const suave = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

/* ───────────── Azar propio (lowbias32 de Chris Wellons, dominio público) ───────────── */
function lowbias32(x) {
  x >>>= 0;
  x ^= x >>> 16; x = Math.imul(x, 0x7feb352d) >>> 0;
  x ^= x >>> 15; x = Math.imul(x, 0x846ca68b) >>> 0;
  x ^= x >>> 16; return x >>> 0;
}
const azar01 = (i) => lowbias32(i) / 4294967296;

/** ¿Se puede pintar en una textura RGBA de media precisión? (WebGL2 con EXT_color_buffer_float o
    EXT_color_buffer_half_float, y el framebuffer completo de verdad) */
function mediaRenderizable(renderer) {
  const ext = renderer.extensions;
  if (!ext.has('EXT_color_buffer_float') && !ext.has('EXT_color_buffer_half_float')) return false;
  const rt = new WebGLRenderTarget(4, 4, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, stencilBuffer: false });
  const previo = renderer.getRenderTarget();
  try {
    renderer.setRenderTarget(rt);
    const gl = renderer.getContext();
    return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  } catch (e) {
    return false;
  } finally {
    renderer.setRenderTarget(previo);
    rt.dispose();
  }
}

/** Crea el motor y devuelve { relevar() }. Si algo falla antes del relevo, lanza y no deja nada. */
export async function crearMotor({ Agua, cal, avisarListo, quedarseEnNivel1, nota = () => {}, depurar = false }) {
  if (POSTER) cal = Object.assign({}, cal, { nivel: 3, movil: false, dpr: Math.min(devicePixelRatio || 1, 3) });
  const raiz = document.documentElement;
  const nivel1 = Agua._nivel1;
  const viejo = nivel1.lienzo;
  const congelado = N.congelado || qs.has('intro');   // ?intro= (main.js) también congela el agua
  const lienzo = document.createElement('canvas');
  lienzo.id = 'agua-lienzo-3d';
  viejo.parentNode.appendChild(lienzo);

  let renderer = null, post = null, cielo = null, material = null, matNitidez = null, geo = null, rtCompilar = null;
  let sim = null, caus = null, campo = null, rtEscena = null, pantalla = null, fisico = false, part = null;
  let errorSombreador = null, liberado = false;
  const escena = new Scene(), escenaRT = new Scene(), camara = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const limpiar = () => {
    liberado = true;   // la pérdida de contexto que provoca forceContextLoss no es un fallo
    const pasos = [() => post && post.liberar(), () => sim && sim.liberar(), () => caus && caus.liberar(), () => part && part.liberar(),
      () => campo && campo.liberar(), () => rtEscena && rtEscena.dispose(), () => material && material.dispose(),
      () => matNitidez && matNitidez.dispose(), () => geo && geo.dispose(), () => cielo && cielo.liberar(),
      () => rtCompilar && rtCompilar.dispose(),
      () => u.uRuidoAzul.value && u.uRuidoAzul.value.dispose(),
      () => u.uMascara.value && u.uMascara.value.dispose(),
      () => { if (renderer) { renderer.dispose(); renderer.forceContextLoss(); } }];
    for (const f of pasos) { try { f(); } catch (e) { /* nada */ } }
    lienzo.remove();
  };

  const V2 = (x = 0, y = 0) => new Vector2(x, y), V3 = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), V4 = () => new Vector4();
  const u = {
    uRes: { value: V2(1, 1) }, uPx: { value: 1 }, uScroll: { value: 0 }, uOjo: { value: V3(0, 0, 2000) },
    uTramos: { value: new Float32Array(16) }, uOjosY: { value: new Float32Array(4) }, uTramoId: { value: new Float32Array(4) }, uNumTramos: { value: 0 },
    uOlas: { value: new Float32Array(12) }, uOndas: { value: new Float32Array(40) },
    uGotas: { value: new Float32Array(64) }, uNumGotas: { value: 0 },
    uGotaForma: { value: V4() }, uGotaAmp: { value: V3() },
    uSolDir: { value: V3() }, uSolRad: { value: V3() }, uSolAgua: { value: V3() }, uSolDesv: { value: V2() },
    uSolA: { value: V4() }, uSolT: { value: 1 },
    uAbs: { value: V3() }, uHondo: { value: V3() }, uCaus: { value: V2(0.075, 0.2) },
    uDispersion: { value: DISP_URL ? 1 : 0 }, uLuz: { value: 1 }, uLuzK: { value: new Vector4(CIELO_K, CAUS_GAMMA, CAUS_NORM, CAUS_TEXTO) },
    uLogo: { value: V4() }, uOrillas: { value: new Float32Array(16) }, uNumOrillas: { value: 0 },
    uTesela: { value: 25 }, uJunta: { value: 2 }, uS: { value: 1000 }, uT: { value: 0 }, uExpo: { value: EXPO },
    uGiro: { value: V2(1, 0) }, uVistaFinas: { value: VISTA_FINAS }, uGrado: { value: V3(1, 1, 1) }, uContraste: { value: 1 },
    uGrano: { value: V2(GRANO, 0) }, envMap: { value: null }, uCieloLods: { value: 3 },
    uSimTex: { value: null }, uSimDom: { value: V4() }, uSimPeso: { value: SIM_VISTA },
    uCausTex: { value: null }, uCausDom: { value: V4() }, uCausLod: { value: V4() },
    uCausK: { value: new Vector4(CAUS_RODILLA, CAUS_TEXTO_LOD, 0, 0) },
    uLogoSdf: { value: null }, uLogoCaja: { value: V4() }, uLogoVB: { value: V4() },
    uLogoArriba: { value: V4() }, uLogoAbajo: { value: V4() }, uLogoCapa: { value: [V4(), V4(), V4()] }, uLogoCapas: { value: 0 },
    uLogoEsc: { value: new Vector4(1, LOGO_CONTORNO_T, 0, 0) },
    uBorde: { value: 0 }, uParedes: { value: new Float32Array(16) }, uOleaje: { value: 0 }, uSolHz: { value: V2() },
    uEspuma: { value: V4() }, uOjosZ: { value: new Float32Array(4) },
    uSombras: { value: new Float32Array(64) }, uSombrasF: { value: new Float32Array(64) }, uNumSombras: { value: 0 },
    uIntro: { value: V4() }, uIntroOla: { value: V2() }, uIntroAnillo: { value: V4() },
    uRuidoAzul: { value: null }, uRayos: { value: V4() },
    uNoche: { value: V4() }, uLed: { value: V3(LED[0] * LED_I, LED[1] * LED_I, LED[2] * LED_I) },
    uMascara: { value: null }, uMascaraDom: { value: V4() }
  };
  const un = { uEntrada: { value: null }, uTamEntrada: { value: V2(1, 1) }, uTamSalida: { value: V2(1, 1) }, uNitidez: { value: 0.65 } };
  const conSmaa = !cal.movil && cal.nivel >= 3;
  let conDisp = false;

  try {
    marca('motor');
    // En el nivel 2 (portátiles con dos GPU, móviles) la GPU que elija el sistema: 'high-performance'
    // encendía la dedicada en los portátiles
    renderer = new WebGLRenderer({ canvas: lienzo, antialias: false, alpha: false, depth: false, stencil: false,
      powerPreference: cal.nivel >= 3 ? 'high-performance' : 'default' });
    renderer.debug.onShaderError = (gl, programa, vs, fs) => {
      errorSombreador = String(gl.getShaderInfoLog(fs) || gl.getShaderInfoLog(vs) || gl.getProgramInfoLog(programa) || 'error de compilación').slice(0, 600);
    };
    if (!renderer.capabilities.isWebGL2) throw new Error('sin WebGL2');
    marca('renderer');
    renderer.info.autoReset = false;   // las cuentas de dibujo, de todo el fotograma (info().dibujo)
    fisico = !qs.has('analitico') && mediaRenderizable(renderer);
    // La dispersión (el rojo y el azul enfocan distinto) solo con ?disp: la real no se ve a esta escala y con
    // tres mallas, cada una con su aliasing, ponía puntitos rosas, verdes y lilas en cada filamento
    conDisp = fisico && DISP_URL;

    // La piscina es, con mucho, el programa más caro de compilar (~0,6 s con D3D11 en Windows): se empieza
    // ya, en segundo plano (KHR_parallel_shader_compile) mientras llegan el cielo y el logo, con los defines
    // que casi seguro tendrá. Si al final cambia alguno (sin cielo, sin logo), compilarTodo() la recompila.
    const svgLogo = document.querySelector('#cabecera .marca__gota') || document.querySelector('.marca__gota');
    const definesDe = ({ conCielo, rayos, logo }) => {
      const d = {};
      if (conCielo) d.CON_CIELO = 1;
      if (fisico) { d.SIM = 1; d.CAUS_RT = 1; if (qs.has('vercaus')) d.VER_CAUS = 1; }
      if (rayos) d.RAYOS = cal.movil ? 6 : cal.nivel >= 3 ? 12 : 8;   // muestras por píxel según el equipo
      if (logo) d.LOGO_SDF = 1;
      return d;
    };
    geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    material = new ShaderMaterial({
      name: 'piscinaAQF', defines: definesDe({ conCielo: true, rayos: fisico && RAYOS_F > 0, logo: !!svgLogo }), uniforms: u,
      vertexShader: VERT_TRI,
      fragmentShader: N.glsl('hash', 'fresnel', 'ggx', 'celular', 'ruidoValor', 'ruidoAzul') + '\n' + GLSL_ONDAS + GLSL_SIM + GLSL_PAREDES + GLSL_INTRO + FRAG_PISCINA,
      depthTest: false, depthWrite: false, toneMapped: false
    });
    rtCompilar = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false });
    compilarEn(rtCompilar, [material]).catch(() => { /* compilarTodo() lo vuelve a intentar y da el error */ });
    marca('piscina-compilando');

    // El cielo solo se ve en el reflejo del agua (2-4 % de Fresnel) y el PMREM lo emborrona: el HDR de 512
    // (380 KB) en todos los equipos; el de 1k pesaba 1,4 MB. agua3d.js lo pide antes (preload).
    try { cielo = await N.cargarCielo(renderer, CIELO, { resolucion: '512' }); } catch (e) { cielo = null; }
    marca('cielo');
    await ceder();
    // El mosaico del fondo es el logo de la cabecera (en el nivel 1 también: agua.js lo rasteriza del mismo SVG)
    try { campo = svgLogo ? crearCampoLogo(svgLogo) : null; } catch (e) { campo = null; nota('logo: SVG ilegible', e); }
    if (!campo) nota('logo: sin silueta legible en el SVG de la cabecera; el mosaico usa el provisional dibujado a mano');
    marca('logo');
    await ceder();

    if (cielo && cielo.entorno) {
      const tex = cielo.entorno, img = Array.isArray(tex.image) ? tex.image[0] : tex.image;
      u.uCieloLods.value = tex.mipmaps && tex.mipmaps.length ? tex.mipmaps.length - 1 : Math.log2((img && img.width) || 256);
      u.envMap.value = tex;
    }
    // Rayos (in-scattering con la textura de cáusticas)
    if (fisico && RAYOS_F > 0) {
      try { u.uRuidoAzul.value = await N.cargarRuidoAzul(renderer); } catch (e) { u.uRuidoAzul.value = null; }
    }
    const defines = definesDe({ conCielo: !!(cielo && cielo.entorno), rayos: !!u.uRuidoAzul.value, logo: !!campo });
    if (JSON.stringify(defines) !== JSON.stringify(material.defines)) {
      nota('piscina: defines distintos de los previstos, se recompila', defines);
      material.defines = defines;
      material.needsUpdate = true;
    }
    if (campo) {
      u.uLogoSdf.value = campo.textura;
      u.uLogoCaja.value.fromArray(campo.caja);
      u.uLogoVB.value.fromArray(campo.vb);
      u.uLogoArriba.value.set(campo.arriba[0], campo.arriba[1], campo.arriba[2], campo.y0);
      u.uLogoAbajo.value.set(campo.abajo[0], campo.abajo[1], campo.abajo[2], campo.y1);
      campo.capas.slice(0, 3).forEach((c, i) => u.uLogoCapa.value[i].set(c.color[0], c.color[1], c.color[2], c.opacidad));
      u.uLogoCapas.value = Math.min(3, campo.capas.length);
    }

    matNitidez = new ShaderMaterial({ name: 'nitidezAQF', uniforms: un, vertexShader: VERT_TRI, fragmentShader: FRAG_NITIDEZ,
      depthTest: false, depthWrite: false, toneMapped: false });
    pantalla = new Mesh(geo, material);
    pantalla.frustumCulled = false;
    escena.add(pantalla);
    const mallaRT = new Mesh(geo, material);
    mallaRT.frustumCulled = false;
    escenaRT.add(mallaRT);

    if (fisico) {
      const W0 = innerWidth, H0 = innerHeight, S0 = Math.max(700, Math.min(1100, 0.75 * W0));
      const ajustes = {};
      [['gota', 'simgota'], ['estela', 'simestela'], ['linea', 'simlinea'], ['amort', 'simamort'], ['visc', 'simvisc'], ['vel', 'simvel']]
        .forEach(([k, p]) => { const v = num(p, NaN); if (Number.isFinite(v)) ajustes[k] = v; });
      sim = crearSimulacion(renderer, { celdas: cal.movil ? 128 * 128 : 256 * 256, maxPasos: 4, congelado, ajustes });
      caus = crearCausticas(renderer, {
        texels: cal.movil ? 512 * 512 : cal.nivel >= 3 ? 1024 * 1024 : 768 * 768,
        vertices: cal.movil ? 160 * 160 : cal.nivel >= 3 ? 448 * 448 : 224 * 224,   // la malla, más densa en alta: filamentos más finos
        aspecto: (W0 + 0.5 * S0) / (H0 + 0.75 * S0),
        dispersion: conDisp, sim: true,
        uniformes: { uOlas: u.uOlas, uOndas: u.uOndas, uTramos: u.uTramos, uNumTramos: u.uNumTramos, uSolDir: u.uSolDir,
          uSolDesv: u.uSolDesv, uSimTex: u.uSimTex, uSimDom: u.uSimDom, uSimPeso: u.uSimPeso,
          uT: u.uT, uOleaje: u.uOleaje, uParedes: u.uParedes, uSolHz: u.uSolHz, uBorde: u.uBorde,
          uSombras: u.uSombras, uSombrasF: u.uSombrasF, uNumSombras: u.uNumSombras, uIntro: u.uIntro, uIntroOla: u.uIntroOla }
      });
      u.uCausTex.value = caus.textura;
    }

    // Partículas (motas, burbujas, gotas): encima de la piscina, a la resolución de la salida
    if (PARTICULAS) {
      part = crearParticulas({
        movil: cal.movil, conCausticas: !!caus, motas: MOTAS,
        uniformes: { uT: u.uT, uOleaje: u.uOleaje, uParedes: u.uParedes, uScroll: u.uScroll, uOjo: u.uOjo, uOjosY: u.uOjosY,
          uOjosZ: u.uOjosZ, uTramos: u.uTramos, uNumTramos: u.uNumTramos, uBorde: u.uBorde, uRes: u.uRes, uPx: u.uPx,
          uSolDir: u.uSolDir, uSolRad: u.uSolRad, uSolAgua: u.uSolAgua, uSolDesv: u.uSolDesv, uAbs: u.uAbs, uLuz: u.uLuz,
          uIntro: u.uIntro, uIntroOla: u.uIntroOla, uCausTex: u.uCausTex, uCausDom: u.uCausDom,
          uSombras: u.uSombras, uSombrasF: u.uSombrasF, uNumSombras: u.uNumSombras, uNoche: u.uNoche, uLed: u.uLed, uS: u.uS }
      });
      escena.add(part.malla);
    }
    marca('escena');
    await ceder();

    post = await N.crearPosproceso(renderer, escena, camara, {
      nivel: cal.nivel, ao: false, smaa: conSmaa, msaa: 0, fondoDirecto: false, tonemapping: TONO, exposicion: 1,
      // Umbral alto: florecen los destellos del sol, no el mosaico ni las cáusticas (el logo parecía un rótulo de neón)
      // (por encima del pico de las cáusticas, ya con su rodilla: solo florecen los destellos del sol)
      bloom: { intensidad: cal.nivel >= 3 ? 0.42 : 0.34, umbral: 2.3, radio: 0.62 }
    });
  } catch (err) { limpiar(); throw err; }

  /* ----- Sol (dirección propia de mediodía; color e intensidad medidos en el HDR) ----- */
  const sol = cielo && cielo.sol && cielo.sol.intensidad > 0
    ? { color: cielo.sol.color, intensidad: cielo.sol.intensidad } : { color: new Color(1, 0.98, 0.92), intensidad: 4.2 };
  (function ponerSol() {
    const el = SOL_ELEV * Math.PI / 180, hl = Math.hypot(SOL_DIR[0], SOL_DIR[1]);
    const hx = SOL_DIR[0] / hl, hy = SOL_DIR[1] / hl;
    const ce = Math.cos(el), se = Math.sin(el);
    u.uSolDir.value.set(ce * hx, ce * hy, se);
    u.uSolRad.value.set(sol.color.r * SOL_TINTE[0], sol.color.g * SOL_TINTE[1], sol.color.b * SOL_TINTE[2]).multiplyScalar(sol.intensidad);
    const st = ce / N_AGUA, ct = Math.sqrt(1 - st * st), ci = se;
    u.uSolAgua.value.set(-hx * st, -hy * st, -ct);
    u.uSolDesv.value.set(-hx * st / ct, -hy * st / ct);
    u.uSolHz.value.set(hx * ce / se, hy * ce / se);   // la luz que llega a x cruzó h px más arriba en x + h·uSolHz
    // Enfoque por px de profundidad (cáusticas analíticas): en el plano de incidencia y en el perpendicular
    const aPar = (1 - ci / (N_AGUA * ct)) / (ct * ct), aPerp = (ct - ci / N_AGUA) / ct;
    u.uSolA.value.set(aPerp + (aPar - aPerp) * hx * hx, (aPar - aPerp) * hx * hy, (aPar - aPerp) * hx * hy, aPerp + (aPar - aPerp) * hy * hy);
    const m = 1 - ci, f = 0.02 + 0.98 * m * m * m * m * m;
    u.uSolT.value = 1 - f;
  })();

  /* ----- Medidas: escala del mundo, ojo, resolución (y la de la piscina, con su pase de nitidez) ----- */
  let cssW = 1, cssH = 1, S = 1000, H = 2200, escala = 1, tamSucio = true, escalaSucia = false, bufW = 1, bufH = 1;
  let simW = 0, simH = 0, simS = 0;
  const marcar = () => { tamSucio = true; };
  if ('ResizeObserver' in window) new ResizeObserver(marcar).observe(lienzo);
  addEventListener('resize', marcar);
  const tamBuf = new Vector2();
  const escalaPedida = () => (ESCALA_URL > 0 ? Math.min(1, ESCALA_URL) : escala);
  function ponerEscala() {
    escalaSucia = false;
    // Con texturas de media precisión, la piscina se pinta reducida y el pase de nitidez la reescala (en
    // HDR); sin ellas (modo analítico) baja la resolución de todo el lienzo, como en la etapa 1
    const e = fisico ? escalaPedida() : 1;
    if (e < 0.999) {
      const w = Math.max(16, Math.round(bufW * e)), h = Math.max(16, Math.round(bufH * e));
      if (!rtEscena) {
        rtEscena = new WebGLRenderTarget(w, h, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false,
          stencilBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false });
      } else rtEscena.setSize(w, h);
      u.uRes.value.set(w, h);
      u.uPx.value = w / cssW;
      un.uEntrada.value = rtEscena.texture;
      un.uTamEntrada.value.set(w, h);
      un.uTamSalida.value.set(bufW, bufH);
      pantalla.material = matNitidez;
    } else {
      if (rtEscena) { rtEscena.dispose(); rtEscena = null; }
      u.uRes.value.set(bufW, bufH);
      u.uPx.value = bufW / cssW;
      pantalla.material = material;
    }
  }
  function redimensionar() {
    tamSucio = false;
    cssW = lienzo.clientWidth || innerWidth;
    cssH = lienzo.clientHeight || innerHeight;
    renderer.setPixelRatio(fisico ? cal.dpr : cal.dpr * escalaPedida());
    post.setSize(cssW, cssH, false);
    renderer.getDrawingBufferSize(tamBuf);
    bufW = tamBuf.x; bufH = tamBuf.y;
    S = Math.max(700, Math.min(1100, 0.75 * cssW));   // px por metro en el plano del agua
    H = 2.2 * S;                                        // el ojo, a 2,2 m del agua
    ponerEscala();
    u.uS.value = S;
    if (part) part.escala(S);
    u.uBorde.value = BORDE_M * S;
    Object.assign(ojoAgua, { x: cssW / 2, y: cssH / 2, k: (H + u.uBorde.value) / H });
    u.uTesela.value = TESELA_M * S;
    u.uJunta.value = Math.max(1.1, JUNTA_M * S);
    u.uAbs.value.set(ABSORCION[0] / S, ABSORCION[1] / S, ABSORCION[2] / S);
    u.uHondo.value.set(HONDO[0] / EXPO, HONDO[1] / EXPO, HONDO[2] / EXPO);
    // La simulación solo se rehace si cambia de verdad (la barra del navegador del móvil no la borra)
    if (sim && (cssW !== simW || S !== simS || Math.abs(cssH - simH) > 0.12 * simH)) {
      sim.medir(cssW, cssH, S);
      simW = cssW; simH = cssH; simS = S;
    }
    prepararOndas();
  }

  /* ----- Ondas (en metros, pasadas a px con S) ----- */
  let olas = [], finas = [];
  function prepararOndas() {
    olas = [[1.7, 0.0040, 0.26], [0.95, 0.0024, 1.95], [0.58, 0.0012, -0.72]].map((o) => {
      const k = 2 * Math.PI / o[0];
      return { kx: Math.cos(o[2]) * k / S, ky: Math.sin(o[2]) * k / S, a: o[1] * S, w: 0.35 * Math.sqrt(9.81 * k), f: o[2] * 3.1 };
    });
    finas = [];
    for (let i = 0; i < 10; i++) {
      const lam = Math.exp(Math.log(0.054) + Math.log(0.24 / 0.054) * ((i * 7) % 10) / 9);
      const ang = i * 2.39996 + (azar01(i * 3 + 11) - 0.5) * 0.6;
      const k = 2 * Math.PI / lam;
      finas.push({ kx: Math.cos(ang) * k / S, ky: Math.sin(ang) * k / S, a: AMP_FINAS * Math.pow(lam / 0.1125, 1.6) * S,
        w: VEL_FINAS * Math.sqrt(9.81 * k), f: azar01(i * 3 + 12) * 2 * Math.PI });
    }
    const e = S / 1120;   // el nivel 1 mide en px de su fondo (1120 px/m)
    u.uGotaForma.value.set(0.0982 / e, 190 * e, 13 * e, 22 * e);
    u.uGotaAmp.value.set(1.7 * e, 0.006 / e, 0.45);
  }

  /* ----- El mundo: vasos entre orillas, con la profundidad de data-prof ----- */
  const mundo = { secciones: [], tramos: [], profMax: 1 };
  function profEn(y) {   // data-prof interpolado como el profundímetro de main.js
    const s = mundo.secciones;
    if (!s.length) return 0;
    if (y <= s[0].top) return s[0].prof;
    for (let i = 0; i < s.length; i++) {
      if (y < s[i].bottom) {
        const sig = s[i + 1];
        const fr = Math.max(0, Math.min(1, (y - s[i].top) / Math.max(1, s[i].bottom - s[i].top)));
        return sig ? s[i].prof + (sig.prof - s[i].prof) * fr : s[i].prof;
      }
    }
    return s[s.length - 1].prof;
  }
  const metros = (y) => PROF_MIN + (PROF_MAX_M - PROF_MIN) * Math.min(1, profEn(y) / mundo.profMax);
  function ponerMundo(secciones, extra = {}) {
    mundo.secciones = (secciones || []).slice();
    mundo.profMax = extra.profMax || 1;
    const cab = document.getElementById('cabecera');
    // Las paredes van pegadas a la línea ondulada de cada orilla (el borde de la coronación, con su semilla
    // de ola()); la de la cabecera (la albardilla de la portada) y la del pie son rectas
    let yT = (cab ? cab.offsetHeight : 64) - 6, semT = -1;
    const tramos = [];
    (extra.orillas || []).slice().sort((a, b) => a.y - b.y).forEach((o) => {
      const sem = Number.isFinite(o.semilla) ? o.semilla : -1;
      if (o.arriba) { if (yT !== null && o.y > yT) tramos.push({ yT, yB: o.y, semT, semB: sem }); yT = null; }
      else { yT = o.y; semT = sem; }
    });
    if (yT !== null && isFinite(extra.pie)) tramos.push({ yT, yB: extra.pie, semT, semB: -1 });
    tramos.forEach((t) => { t.mT = metros(t.yT); t.mB = metros(t.yB); });
    mundo.tramos = tramos;
    if (sim) sim.vasos(tramos.map((t) => ({ yT: t.yT, yB: t.yB })));
  }

  /* ----- Gotas: las del nivel 1 pasan tal cual (para ondaEn y el modo analítico) ----- */
  const gotas = new Float32Array(MAX_GOTAS * 4);
  let gotaSig = 0, fuerteSig = 0, ultimoScroll = scrollY || 0;
  const estado1 = nivel1.estado();
  gotas.set(estado1.gotas); gotaSig = estado1.gotaSig; fuerteSig = estado1.fuerteSig;
  let logoDom = estado1.logo || [0, 0, 0, 0];
  // Pruebas deterministas (con ?t=): gotas, una estela y un chapoteo que ya ocurrieron
  const listaUrl = (p) => (qs.get(p) || '').split(/[;|]/).filter((s) => s.trim())
    .map((s) => s.split(',').map(Number)).filter((a) => Number.isFinite(a[0]) && a[0] >= 0);
  const gotasUrl = listaUrl('gota'), estelaUrl = listaUrl('estela'), chapoteoUrl = listaUrl('chapoteo');
  let gotasUrlPuestas = !(gotasUrl.length || estelaUrl.length || chapoteoUrl.length);

  /* ----- Gobernador: primero lo que menos se nota, luego la resolución y, al final, el nivel 1 ----- */
  const recortado = {};
  // Orden del plan: dispersión → rayos → partículas → bloom → simulación → escala (85 %, SMAA, 70 %, 55 %)
  // → nivel 1. Cada escalón solo si existe en este equipo.
  const escalones = [].concat(conDisp ? ['dispersion'] : [], u.uRuidoAzul.value ? ['rayos'] : [], part ? ['particulas'] : [],
    ['bloom'], fisico ? ['simulacion'] : [], ['res85'], conSmaa ? ['smaa'] : [], ['res70', 'res55'],
    nivel1.recuperar ? ['nivel1'] : []);
  const presupuestoMs = cal.movil ? 1000 / 30 : 1000 / 60;
  const gob = new N.Gobernador({
    escalones, presupuestoMs,
    alCambiar(ev) {
      recortado[ev.nombre] = ev.recortado;
      if (ev.nombre === 'dispersion') caus.ponerDispersion(!ev.recortado);
      else if (ev.nombre === 'bloom' || ev.nombre === 'smaa') post.activar(ev.nombre, !ev.recortado);
      else if (ev.nombre === 'rayos' || ev.nombre === 'particulas') { /* se miran en cada fotograma */ }
      else if (ev.nombre === 'simulacion') { caus.ponerLigera(ev.recortado); sim.ponerLigera(ev.recortado); }
      else if (ev.nombre === 'nivel1') { if (ev.recortado) bajarANivel1('gobernador (p90 ' + Math.round(ev.p90) + ' ms)'); }
      else {
        escala = recortado.res55 ? 0.55 : recortado.res70 ? 0.7 : recortado.res85 ? 0.85 : 1;
        if (fisico) escalaSucia = true; else tamSucio = true;
      }
      nota('gobernador', ev);
    }
  });

  /* ----- Estela del puntero y chapoteo del scroll (impulsos de la simulación) ----- */
  const puntero = { activo: false, x: 0, y: 0, ex: 0, ey: 0, ms: 0, msE: 0, pendiente: false };
  function emitirEstela(tc) {
    puntero.pendiente = false;
    const d = Math.hypot(puntero.x - puntero.ex, puntero.y - puntero.ey);
    if (d < 3) return;
    const vel = d / Math.max(0.008, (puntero.ms - puntero.msE) / 1000);   // px/s
    sim.impulso({ tipo: 'estela', x0: puntero.ex, y0: puntero.ey, x1: puntero.x, y1: puntero.y,
      fuerza: Math.min(1.2, 0.15 + vel / 1600), t0: tc });
    puntero.ex = puntero.x; puntero.ey = puntero.y; puntero.msE = puntero.ms;
  }
  // La página es el vaso: si el scroll acelera, el agua se queda atrás y se amontona contra una pared
  // (y baja en la otra). Un impulso en línea a lo largo de cada pared, con la aceleración.
  let velS = 0, velChap = 0, msChap = 0, syC = null, msC = 0;
  const tirones = [];   // { t0, f }: para el nivel del agua junto a las paredes (CPU, determinista)
  function tiron(t0, f) { tirones.push({ t0, f }); if (tirones.length > 8) tirones.shift(); }
  /** Cuánto sube el agua junto a la pared de abajo de cada vaso (px; en la de arriba, lo contrario) y la
      espuma que deja el golpe (0..1, se deshace antes que la oscilación) */
  const chap = { nivel: 0, espuma: 0 };
  function nivelChapoteo(tc) {
    let a = 0, b = 0;
    for (const c of tirones) {
      const dt = tc - c.t0;
      if (dt < 0 || dt > 6 * CHAP_TAU) continue;
      a += c.f * Math.exp(-dt / CHAP_TAU) * Math.sin(2 * Math.PI * dt / CHAP_T);
      b += Math.abs(c.f) * Math.min(1, dt / 0.12) * Math.exp(-dt / 0.9);
    }
    chap.nivel = Math.max(-1.5, Math.min(1.5, a)) * CHAP_A * S;
    chap.espuma = Math.min(1, b);
    return chap;
  }
  // El agua golpea la pared hacia la que se amontona (la de abajo si f > 0) y salpica a lo largo de la orilla
  function salpicar(f, t0, sy, todas) {
    if (!part) return;
    for (const tr of mundo.tramos) {
      const abajo = f > 0, y = abajo ? tr.yB : tr.yT;
      if (!todas && (y < sy - 40 || y > sy + cssH + 40)) continue;
      part.pared({ yPared: y, semilla: abajo ? tr.semB : tr.semT, haciaDentro: abajo ? -1 : 1, fuerza: f, t0,
        x0: -40, x1: cssW + 40, oleaje: u.uOleaje.value });
    }
  }
  function chapotear(sy, ms, tc) {
    if (syC === null || !msC || ms - msC > 250) { syC = sy; msC = ms; velS = 0; velChap = 0; return; }
    const dt = Math.max(0.004, (ms - msC) / 1000);
    const vel = (sy - syC) / dt;
    syC = sy; msC = ms;
    velS += (vel - velS) * Math.min(1, dt * 12);
    const dv = velS - velChap;
    if (Math.abs(dv) < 500 || ms - msChap < 150) return;
    const f = Math.max(-1, Math.min(1, dv / 3000));
    velChap = velS; msChap = ms;
    tiron(tc, f);
    salpicar(f, tc - tDesfase, sy);
    for (const tr of mundo.tramos) {
      if (tr.yB > sy - 80 && tr.yB < sy + cssH + 300) sim.impulso({ tipo: 'linea', x0: -80, y0: tr.yB - 12, x1: cssW + 80, y1: tr.yB - 12, fuerza: f, t0: tc });
      if (tr.yT > sy - 300 && tr.yT < sy + cssH + 80) sim.impulso({ tipo: 'linea', x0: -80, y0: tr.yT + 12, x1: cssW + 80, y1: tr.yT + 12, fuerza: -f, t0: tc });
    }
  }

  /* ----- Fotograma ----- */
  let fotogramas = 0, ultimoMs = 0, fundiendo = false, oleaje = 0, ultimoSy = null, vivo = true, eraReposo = false;
  let listoPendiente = null;   // aviso de «listo» que espera a que se vean los recortes de ?recortes=
  let tAnterior = null, tDesfase = 0, tcUltimo = null;   // Agua.ahora() da la vuelta cada hora: las ondas no deben saltar
  const frameViejo = Agua.frame;
  const TAU = 2 * Math.PI;
  const vasosC = [], ojos = [];
  // El agua está uBorde por debajo de la página: lo que se toca en (x, y) de la ventana es el agua que se ve
  // por ese píxel, E + (p − E)·(Hef + uBorde)/Hef, con el ojo E del vaso que hay debajo
  const ojoAgua = { x: 0, y: 0, k: 1 };
  function alAgua(x, y) {
    let ey = ojoAgua.y, kk = ojoAgua.k;
    for (const o of ojos) if (y >= o.yT && y < o.yB) { ey = o.ey; kk = (o.hz + u.uBorde.value) / o.hz; }
    return [ojoAgua.x + (x - ojoAgua.x) * kk, ey + (y - ey) * kk];
  }
  function frame(e) {
    if (!vivo) return;
    renderer.info.reset();
    if (tamSucio) redimensionar(); else if (escalaSucia) ponerEscala();
    const t = e.t != null ? e.t : Agua.ahora();
    if (!congelado && tAnterior !== null && t < tAnterior - 1) tDesfase += tAnterior - t;
    tAnterior = t;
    const tc = t + tDesfase;   // tiempo continuo para las fases (en doble precisión, en la CPU)
    const sy = e.scrollY || 0;
    const sinParalaje = e.scrollFondo != null;      // movimiento reducido: fotograma fijo, sin paralaje
    ultimoScroll = sy;
    // Al hacer scroll rápido, el oleaje crece un poco
    if (e.medir && !congelado && ultimoSy !== null && ultimoMs) {
      const dt = Math.max(0.001, Math.min(0.1, (e.ahoraMs - ultimoMs) / 1000));
      const obj = Math.min(1, Math.abs(sy - ultimoSy) / dt * 0.0005);
      oleaje += (obj - oleaje) * (obj > oleaje ? 0.2 : 0.03);
    } else if (!e.medir) oleaje = 0;
    ultimoSy = sy;
    tcUltimo = tc;
    if (!gotasUrlPuestas) {
      gotasUrlPuestas = true;
      const px = (v, total) => (v <= 1 ? v * total : v);
      for (const [edad, gx = 0.62, gy = 0.56, fz = 1.1] of gotasUrl) metodos.gota(px(gx, cssW), px(gy, cssH), fz, t - edad);
      if (sim) {
        // ?estela=edad,x0,y0,x1,y1[,duración]: un trazo recto del puntero que acabó hace «edad» s
        for (const [edad, x0 = 0.3, y0 = 0.7, x1 = 0.75, y1 = 0.45, dur = 0.6] of estelaUrl) {
          const n = Math.max(2, Math.round(dur * 60)), a = [px(x0, cssW), px(y0, cssH) + sy], b = [px(x1, cssW), px(y1, cssH) + sy];
          const vel = Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(dur, 0.05);
          for (let i = 0; i < n; i++) {
            const f0 = i / n, f1 = (i + 1) / n;
            sim.impulso({ tipo: 'estela', x0: a[0] + (b[0] - a[0]) * f0, y0: a[1] + (b[1] - a[1]) * f0, x1: a[0] + (b[0] - a[0]) * f1,
              y1: a[1] + (b[1] - a[1]) * f1, fuerza: Math.min(1.2, 0.15 + vel / 1600), t0: tc - edad - dur * (1 - f1) });
          }
        }
        // ?chapoteo=edad[,fuerza]: el scroll dio un tirón hace «edad» s
        for (const [edad, f = 0.6] of chapoteoUrl) {
          tiron(tc - edad, f);
          salpicar(f, t - edad, sy, true);   // en todas las orillas: ?ir= baja después del primer fotograma
          for (const tr of mundo.tramos) {
            if (tr.yB > sy && tr.yB < sy + cssH + 300) sim.impulso({ tipo: 'linea', x0: -80, y0: tr.yB - 12, x1: cssW + 80, y1: tr.yB - 12, fuerza: f, t0: tc - edad });
            if (tr.yT > sy - 300 && tr.yT < sy + cssH) sim.impulso({ tipo: 'linea', x0: -80, y0: tr.yT + 12, x1: cssW + 80, y1: tr.yT + 12, fuerza: -f, t0: tc - edad });
          }
        }
      }
    }
    if (sim && e.medir && !congelado && e.ahoraMs) chapotear(sy, e.ahoraMs, tc);
    if (sim && puntero.pendiente) emitirEstela(tc);

    u.uT.value = t;
    u.uScroll.value = sy;
    const ag = 1 + 1.6 * oleaje, ol = u.uOlas.value, fi = u.uOndas.value;
    for (let i = 0; i < 3; i++) {
      const o = olas[i], j = i * 4;
      ol[j] = o.kx; ol[j + 1] = o.ky; ol[j + 2] = o.a * ag; ol[j + 3] = (o.f - o.w * tc + o.ky * sy) % TAU;
    }
    for (let i = 0; i < 10; i++) {
      const o = finas[i], j = i * 4;
      fi[j] = o.kx; fi[j + 1] = o.ky; fi[j + 2] = o.a; fi[j + 3] = (o.f - o.w * tc + o.ky * sy) % TAU;
    }
    if (!fisico) {   // gotas analíticas, en coordenadas de la ventana y con su edad
      const ug = u.uGotas.value;
      let n = 0;
      for (let i = 0; i < MAX_GOTAS; i++) {
        const j = i * 4, edad = t - gotas[j + 2];
        if (gotas[j + 3] <= 0 || edad < 0 || edad > 6) continue;
        ug[n * 4] = gotas[j]; ug[n * 4 + 1] = gotas[j + 1] - sy; ug[n * 4 + 2] = edad; ug[n * 4 + 3] = gotas[j + 3];
        n++;
      }
      u.uNumGotas.value = n;
    }
    // Ojo y vasos visibles (y lo que necesitan las cáusticas: cuánto se abre la vista dentro del agua)
    const luz = e.luz == null ? 1 : e.luz;
    const Hef = H * (1 + 1.2 * (1 - luz) * (1 - luz)) * (sinParalaje ? 1.5 : 1);   // en la entrada, la piscina «se ahonda»
    const borde = u.uBorde.value;
    u.uOjo.value.set(cssW / 2, cssH / 2, Hef);
    const ut = u.uTramos.value, uo = u.uOjosY.value, uz = u.uOjosZ.value, upa = u.uParedes.value, uid = u.uTramoId.value;
    // Nivel del agua junto a las paredes (chapoteo) y espuma: con el oleaje de main.js y el chapoteo
    const { nivel, espuma } = nivelChapoteo(tc);
    const oleajeDom = e.orillas && e.orillas.length ? e.orillas[0][2] : 0;
    u.uOleaje.value = oleajeDom;
    u.uEspuma.value.set(Math.max(0, Math.min(1, 0.06 * oleajeDom + 0.9 * espuma)), 9, 0, 0);
    // El final de Contacto (el último vaso, el del pie): anochece mientras su pared del fondo sube por la ventana
    // y el foco está en esa pared (la vista y las motas lo comparan con su vaso). En vertical (el móvil), antes:
    // al final de la página el pie ocupa casi toda la pantalla y la noche pasaba sin verse. Al anochecer, el ojo
    // de ese vaso sube un cuarto de la ventana (la vista se inclina hacia el foco, que se ve de frente y no de
    // canto); ligado al scroll
    const ult = mundo.tramos[mundo.tramos.length - 1];
    let noche = 0, yPie = -1e5;
    if (ult && ult.semB < 0 && Number.isFinite(ult.yB) && NOCHE_URL !== 0) {
      yPie = ult.yB - sy;
      const vertical = cssH > cssW;
      noche = NOCHE_URL !== null ? NOCHE_URL : suave(((vertical ? 1.7 : 1.15) * cssH - yPie) / ((vertical ? 0.85 : 0.55) * cssH));
    }
    u.uNoche.value.set(noche, yPie, cssW / 2, 0);
    let k = 0, tv = 0;
    vasosC.length = 0;
    ojos.length = 0;
    for (let i = 0; i < mundo.tramos.length && k < 4; i++) {
      const tr = mundo.tramos[i];
      if (tr.yB < sy - 60 || tr.yT > sy + cssH + 60) continue;
      ut[k * 4] = tr.yT - sy; ut[k * 4 + 1] = tr.yB - sy; ut[k * 4 + 2] = tr.mT * S; ut[k * 4 + 3] = tr.mB * S;
      upa[k * 4] = tr.semT; upa[k * 4 + 1] = tr.semB; upa[k * 4 + 2] = -nivel; upa[k * 4 + 3] = nivel;
      const ey = (sinParalaje ? (tr.yT + tr.yB) / 2 - sy : cssH / 2) - (tr === ult ? OJO_NOCHE * noche * cssH : 0);
      uo[k] = ey;
      uid[k] = i;   // qué vaso es (cada uno tiene lo suyo en el fondo y en las paredes: glsl.js, elementos())
      // «Se hace más hondo»: el vaso que entra por abajo empieza con el ojo más alto
      const hz = Hef * (1 + (sinParalaje ? 0 : DOLLY * suave((tr.yT - sy - 0.15 * cssH) / (0.8 * cssH))));
      uz[k] = hz;
      ojos.push({ yT: tr.yT - sy, yB: tr.yB - sy, ey, hz });
      if (caus) {
        const a = Math.max(tr.yT - sy, 0), b = Math.min(tr.yB - sy, cssH);
        const r = Math.hypot(cssW / 2, Math.max(Math.abs(ey - a), Math.abs(ey - b)));
        const sr = Math.min(0.99, r / Math.hypot(r, hz) / N_AGUA);
        tv = Math.max(tv, sr / Math.sqrt(1 - sr * sr));
        // Profundidad máxima de lo que se ve del vaso (el fondo baja en línea recta de mT a mB), con margen
        const prof = (y) => (tr.mT + (tr.mB - tr.mT) * Math.max(0, Math.min(1, (y - tr.yT) / Math.max(1, tr.yB - tr.yT)))) * S;
        vasosC.push({ yT: tr.yT - sy, yB: tr.yB - sy, dMax: Math.max(prof(sy - 0.3 * cssH), prof(sy + 1.3 * cssH)) });
      }
      k++;
    }
    u.uNumTramos.value = k;
    ojoAgua.x = cssW / 2; ojoAgua.y = cssH / 2; ojoAgua.k = (Hef + borde) / Hef;
    // La entrada (main.js): el frente que enciende el sol, su ola y el anillo de espuma de la gota
    const it = e.intro;
    if (it && Number.isFinite(it.r)) {
      const c = alAgua(it.x, it.y), R = Math.max(0, it.r * ojoAgua.k);
      u.uIntro.value.set(c[0], c[1], R, 1);
      // Una cresta de 2,8 mm y 4,5 cm de ancho que se aplana al abrirse (la energía se reparte)
      u.uIntroOla.value.set(R > 1 ? 0.0055 * S * Math.sqrt(250 / (R + 250)) : 0, 0.03 * S);
      const tg = it.t;
      if (tg >= 0 && tg < 0.75 && Number.isFinite(it.xg)) {
        const g = alAgua(it.xg, it.yg);
        u.uIntroAnillo.value.set(g[0], g[1], (0.025 + 0.07 * tg) * S, 0.8 * suave(tg / 0.05) * (1 - suave((tg - 0.15) / 0.55)));
      } else u.uIntroAnillo.value.w = 0;
    } else { u.uIntro.value.w = 0; u.uIntroAnillo.value.w = 0; }
    // Logo en el fondo de la portada: con el scroll arriba del todo se ve en su hueco del DOM (subido d0,
    // igual que en el nivel 1, si el hueco está por debajo de la mitad de la ventana: en el móvil);
    // con movimiento reducido no hay paralaje y se ve en el hueco con cualquier scroll
    if (logoDom[2] > 0 && logoDom[3] > 0 && mundo.tramos.length) {
      const lx = logoDom[0], ly = logoDom[1];
      const dl = metros(ly) * S / N_AGUA, fz = (Hef + borde + dl) / Hef;
      const t0 = mundo.tramos[0];
      const oy = sinParalaje ? (t0.yT + t0.yB) / 2 : cssH / 2;
      const d0 = sinParalaje ? 0 : 0.2 * Math.max(0, ly - cssH / 2);
      u.uLogo.value.set(cssW / 2 + (lx - cssW / 2) * fz, oy + (ly - d0 - oy) * fz, logoDom[2] * fz, logoDom[3]);
      // Teselas del logo: la mitad de las normales solo si así miden al menos 11 px del búfer en el fondo (a 1 m
      // se ven a un 70 %); si no, las normales: con DPR 1 las finas se fundían en su media y el logo parecía
      // pintura translúcida, no mosaico
      u.uLogoEsc.value.x = 0.35 * u.uTesela.value * u.uPx.value >= 11 ? 2 : 1;
    } else u.uLogo.value.set(0, 0, 0, 0);
    // Líneas de agua del DOM
    const lista = e.orillas || [], uor = u.uOrillas.value, no = Math.min(4, lista.length);
    for (let i = 0; i < no; i++) { uor[i * 4] = lista[i][0]; uor[i * 4 + 1] = lista[i][1]; uor[i * 4 + 2] = lista[i][2]; uor[i * 4 + 3] = lista[i][3]; }
    u.uNumOrillas.value = no;
    u.uLuz.value = luz;
    // Al bajar por la página llega menos luz al fondo (el agua honda la ponen la absorción y uHondo).
    // Como en el nivel 1: la portada, clara; en cuanto se baja, el agua deja el texto en contraste AA
    // Cada tramo cuenta su hondura: lo somero, vivo y cálido; lo hondo, más oscuro, más azul y en calma (antes
    // se saturaba en Piscinas, con un 25 % menos, y de 1,2 a 3 m el agua casi no cambiaba)
    const pr = Math.max(0, Math.min(1, e.prof || 0));
    const kG = 1 - GRADO_LUZ * Math.pow(pr, 1.1);
    u.uGrado.value.set(kG * (1 - GRADO_AZUL[0] * pr), kG * (1 - GRADO_AZUL[1] * pr), kG * (1 - GRADO_AZUL[2] * pr));
    u.uContraste.value = 1 - GRADO_CONTRASTE * pr;

    // Superficie viva y cáusticas (antes que la vista: la vista las lee)
    if (sim) {
      sim.avanzar(tc, sy);
      const d = sim.dominio(sy);
      u.uSimTex.value = sim.textura;
      u.uSimDom.value.set(d[0], d[1], 1 / d[2], 1 / d[3]);
    }
    if (caus && vasosC.length) {
      const dom = caus.ajustar(vasosC, { cssW, cssH, sy, tv, desv: [u.uSolDesv.value.x, u.uSolDesv.value.y], abre: borde / Hef });
      if (dom) {
        caus.render();
        u.uCausDom.value.set(dom[0], dom[1], 1 / dom[2], 1 / dom[3]);
        u.uCausLod.value.set(caus.pxTexel, CAUS_BASE, CAUS_HONDO, CAUS_HALO);
      }
    }
    if (part) part.actualizar({ s: S, cssW, cssH, pxSalida: bufW / cssW, visible: !sinParalaje && !recortado.particulas });
    // Grano: otro en cada fotograma; fijo en las capturas y con movimiento reducido
    u.uGrano.value.set(GRANO, congelado || !e.medir ? 7 : fotogramas % 509);
    // El ruido azul de los rayos, fijo (antes, otro en cada fotograma: un punteado que parpadeaba)
    u.uRayos.value.set(recortado.rayos ? 0 : RAYOS_F, 3, RAYOS_BORROSO, 0);

    if (rtEscena) {   // resolución reducida: la piscina en su textura y el pase de nitidez al lienzo
      const previo = renderer.getRenderTarget();
      renderer.setRenderTarget(rtEscena);
      renderer.render(escenaRT, camara);
      renderer.setRenderTarget(previo);
    }
    post.render(1 / 60);
    fotogramas++;
    if (fundiendo) frameViejo(e);
    // El gobernador mide la duración de los fotogramas en marcha; los de reposo (30 fps a propósito) y el
    // primero tras ellos no cuentan
    // En pantallas de 75 a 100 Hz se pinta en cada cuadro (main.js) y un fotograma de 12-20 ms sale a los dos
    // cuadros (20-27 ms): a 60 Hz habría llegado a tiempo, así que cuenta como dentro del presupuesto (si no,
    // el gobernador recortaba hasta el nivel 1 un equipo que va a 60 fps de sobra)
    if (e.medir && e.ahoraMs) {
      if (ultimoMs && !e.reposo && !eraReposo) {
        let ms = e.ahoraMs - ultimoMs;
        const v = e.vsync || 0;
        if (e.cadencia === 1 && v > 9.5 && v < 14 && ms <= 2 * v + 1.5) ms = Math.min(ms, presupuestoMs);
        gob.registrar(ms, e.ahoraMs);
      }
      ultimoMs = e.ahoraMs;
    }
    eraReposo = !!e.reposo;
    if (fotogramas === 1) primerFotograma();
    if (listoPendiente && fotogramas >= listoPendiente.en) { avisarListo(listoPendiente.estado); listoPendiente = null; }
    if (panel) panel.cuadro(e);
  }

  /* ----- Relevo: el 3D aparece encima del nivel 1 y después se libera el contexto viejo ----- */
  const alInstante = congelado || N.movimientoReducido();
  let relevo = { fundidoMs: 1250, alPrimerFotograma: null };
  function primerFotograma() {
    if (errorSombreador) { falloEnMarcha('sombreador: ' + errorSombreador); return; }
    marca('primer-fotograma');
    if (relevo.alPrimerFotograma) { try { relevo.alPrimerFotograma(); } catch (e) { /* nada */ } }
    const estadoListo = { nivel: cal.nivel, modo: fisico ? 'fisico' : 'analitico', dpr: cal.dpr, tono: TONO, cielo: !!cielo,
      logo: campo ? 'svg' : 'a mano', motivos: cal.motivos };
    const terminar = () => {
      fundiendo = false;
      viejo.style.display = 'none';
      nivel1.soltar();
      if (!RECORTES_URL) { avisarListo(estadoListo); return; }
      // Pruebas: los escalones pedidos, y el aviso cuando ya se ven (o cuando el nivel 1 ha vuelto)
      for (let i = 0; i < RECORTES_URL; i++) gob.bajar(performance.now());
      estadoListo.recortes = escalones.slice(0, gob.recortes);
      if (!bajando) listoPendiente = { estado: estadoListo, en: fotogramas + 2 };
    };
    if (alInstante) { lienzo.classList.add('al-instante', 'lista'); terminar(); return; }
    fundiendo = true;
    lienzo.style.transitionDuration = (relevo.fundidoMs / 1000).toFixed(2) + 's';
    lienzo.classList.add('lista');
    setTimeout(terminar, relevo.fundidoMs + 50);
  }
  function falloEnMarcha(motivo) {
    // Un sombreador no compiló: se devuelve todo al nivel 1, que sigue intacto
    vivo = false;
    raiz.classList.remove('agua-3d');
    Object.keys(previos).forEach((k) => { Agua[k] = previos[k]; });
    delete Agua.estela;
    limpiar();
    if (depurar) console.warn('[agua3d]', motivo);
    quedarseEnNivel1(motivo);
    if (Agua.pedirMedida) Agua.pedirMedida();
  }

  lienzo.addEventListener('webglcontextlost', (ev) => {
    ev.preventDefault();
    if (liberado || !vivo) return;   // la que provoca el propio motor al liberarse (fallo o vuelta al nivel 1)
    Agua.ok = false;
    raiz.classList.add('sin-webgl');
  });
  lienzo.addEventListener('webglcontextrestored', () => {
    if (liberado || !vivo) return;
    Agua.ok = true;
    raiz.classList.remove('sin-webgl');
    gob.ignorar(4000);   // la recarga (texturas y programas otra vez) no es el equipo que no llega
    tamSucio = true;
    if (sim && sim.olvidar) sim.olvidar();
    simW = 0;
    if (Agua.pedirMedida) Agua.pedirMedida();
  });

  /* ----- Último escalón: el agua vuelve al nivel 1 (el equipo no llega ni con lo mínimo) -----
     El nivel 1 recupera su contexto (lo había soltado con la extensión WEBGL_lose_context) y rehace su
     programa; cuando está, sus métodos vuelven a window.Agua (el mismo objeto), el 3D se funde encima de
     él con su último fotograma y se libera. Mientras el contexto no vuelve, el 3D sigue con lo mínimo, sin
     tope: el caso real (una GPU saturada) es justo el que más tarda en devolverlo (con ?debug, una nota). */
  let bajando = false;
  function bajarANivel1(motivo) {
    if (bajando || !vivo) return;
    if (fundiendo) { setTimeout(() => bajarANivel1(motivo), 400); return; }   // primero, que acabe el relevo
    bajando = true;
    nota('vuelta al nivel 1:', motivo);
    const e1 = nivel1.estado();
    if (e1.gotas && e1.gotas.length === gotas.length) e1.gotas.set(gotas);   // las ondas vivas siguen
    viejo.style.display = '';
    const aviso = setTimeout(() => {
      nota('el nivel 1 aún no ha vuelto: sigue el 3D con lo mínimo hasta que llegue su contexto');
      if (RECORTES_URL) avisarListo({ nivel: cal.nivel, bajada: 'esperando el contexto del nivel 1' });
    }, 3000);
    nivel1.recuperar((ok) => {
      clearTimeout(aviso);
      if (!ok || !vivo) {
        viejo.style.display = 'none';
        nota('el nivel 1 no ha vuelto: sigue el 3D con lo mínimo');
        if (RECORTES_URL) avisarListo({ nivel: cal.nivel, bajada: 'sin contexto' });
        return;
      }
      vivo = false;
      Object.keys(previos).forEach((k) => { Agua[k] = previos[k]; });
      delete Agua.estela;
      raiz.classList.remove('agua-3d');
      Agua._nivel3 = null;
      Agua._bajada = { motivo, recortes: escalones.slice(0, gob.recortes) };
      gob.liberar();
      removeEventListener('resize', marcar);
      const soltar3d = () => limpiar();
      if (alInstante) { lienzo.style.display = 'none'; soltar3d(); }
      else { lienzo.classList.remove('lista'); setTimeout(soltar3d, 1250); }   // se funde con su último fotograma
      if (Agua.pedirMedida) Agua.pedirMedida();
      if (RECORTES_URL) requestAnimationFrame(() => requestAnimationFrame(() => avisarListo({ nivel: 1, bajada: Agua._bajada })));
    });
  }

  /* ----- Panel de depuración (?debug) ----- */
  let panel = null;
  if (depurar) {
    const caja = document.createElement('pre');
    caja.setAttribute('aria-hidden', 'true');
    caja.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;margin:0;padding:6px 8px;font:11px/1.35 ui-monospace,monospace;background:rgba(0,0,0,.7);color:#bff;pointer-events:none;white-space:pre';
    document.body.appendChild(caja);
    let ultimo = 0;
    panel = {
      cuadro(e) {
        const ahora = performance.now();
        if (ahora - ultimo < 500) return;
        ultimo = ahora;
        const si = sim ? sim.info() : null, ci = caus ? caus.info() : null;
        caja.textContent = 'agua3d · nivel ' + cal.nivel + ' · ' + (fisico ? 'físico' : 'analítico') + ' · ' + TONO + ' · expo ' + EXPO +
          '\n' + Math.round(cssW) + '×' + Math.round(cssH) + ' · dpr ' + cal.dpr.toFixed(2) + ' · escala ' + (rtEscena ? (u.uRes.value.x / bufW).toFixed(2) : '1') +
          ' · ' + (gob.fps ? gob.fps.toFixed(0) + ' fps' : '…') + (e.reposo ? ' (reposo: 30)' : '') +
          '\nrecortes ' + gob.recortes + '/' + escalones.length + (gob.recortes ? ' (' + escalones.slice(0, gob.recortes).join(', ') + ')' : '') +
          '\nS ' + S.toFixed(0) + ' px/m · ojo ' + H.toFixed(0) + ' px · vasos ' + u.uNumTramos.value +
          (si ? '\nsim ' + si.nx + '×' + si.ny + ' (' + si.dx + ' px) · pasos ' + si.ultimoPasos + ' · cola ' + si.pendientes : '') +
          (ci ? '\ncáusticas ' + ci.rt + ' · malla ' + ci.malla + ' · paso ' + ci.paso + ' px · ' + ci.pasadas + ' pasada(s)' : '') +
          '\nprof ' + (e.prof || 0).toFixed(2) + ' · scroll ' + Math.round(e.scrollY || 0) + ' · ' + (cielo ? 'HDR' : 'cielo propio') + ' · logo ' + (campo ? 'SVG' : 'a mano');
      }
    };
  }

  /* ----- Métodos que sustituyen a los del nivel 1 en el mismo window.Agua ----- */
  const previos = {};
  ['frame', 'gota', 'ondaEn', 'logo', 'sombras', 'mundo', 'redimensionar', 'reiniciarMedida', 'captura'].forEach((k) => { previos[k] = Agua[k]; });
  const metodos = {
    frame,
    /** Una gota en (x, y) de la ventana. t0 (s, reloj de Agua.ahora): cuándo cayó (para gotas del pasado). */
    gota(x, y, fuerza, t0) {
      fuerza = fuerza || 0.6;
      [x, y] = alAgua(x, y);
      const tg = t0 != null ? t0 : Agua.ahora();
      let ranura;
      if (fuerza >= 0.6) { ranura = SUAVES + fuerteSig; fuerteSig = (fuerteSig + 1) % (MAX_GOTAS - SUAVES); }
      else { ranura = gotaSig; gotaSig = (gotaSig + 1) % SUAVES; }
      const i = ranura * 4, yp = y + ultimoScroll;
      gotas[i] = x; gotas[i + 1] = yp; gotas[i + 2] = tg; gotas[i + 3] = fuerza;
      if (part && fuerza >= 0.5) part.impacto(x, yp, fuerza, tg);   // corona, chorro y burbujas (no los roces)
      if (sim) {
        const tcg = tg + tDesfase;
        sim.impulso({ tipo: 'gota', x0: x, y0: yp, x1: x, y1: yp, fuerza, t0: tcg });
        if (t0 != null && tcUltimo !== null && tcg < tcUltimo - 0.02) sim.rebobinar(tcg);
      }
    },
    /** Estela continua del puntero (x, y de la ventana; ms: marca de tiempo del evento). Sin x: se acaba. */
    estela(x, y, ms) {
      if (x == null || !sim) { puntero.activo = false; return; }
      [x, y] = alAgua(x, y);
      const yp = y + ultimoScroll;
      ms = ms || performance.now();
      if (!puntero.activo || ms - puntero.ms > 250) {
        Object.assign(puntero, { activo: true, x, y: yp, ex: x, ey: yp, ms, msE: ms, pendiente: false });
        return;
      }
      puntero.x = x; puntero.y = yp; puntero.ms = ms; puntero.pendiente = true;
    },
    ondaEn(x, y) {   // el mismo modelo que el nivel 1 (para la refracción del titular)
      const t = Agua.ahora();
      [x, y] = alAgua(x, y);
      let total = 0;
      for (let k = 0; k < MAX_GOTAS; k++) {
        const j = k * 4;
        if (gotas[j + 3] <= 0) continue;
        const edad = t - gotas[j + 2];
        if (edad < 0 || edad > 4) continue;
        const frente = Math.hypot(x - gotas[j], (y + ultimoScroll) - gotas[j + 1]) - edad * 190;
        total += gotas[j + 3] * Math.exp(-edad * 1.05) * Math.exp(-(frente * frente) / (2 * 90 * 90));
      }
      return total;
    },
    logo(cx, cyPagina, alto, opacidad) { logoDom = [cx, cyPagina, alto, opacidad]; },
    /** Lo que flota (main.js, en cada fotograma): [[cx, cy, semiancho, semialto, radio, opacidad, tipo], …] en
        px de la ventana (el plano de la página). Tipo 0: tapa el sol (sombra en el fondo); 1: corchera (a
        puntos); 2: hay texto (oscurece un poco el agua detrás, la máscara de legibilidad, y no deja rayos). */
    sombras(lista) {
      const a = u.uSombras.value, b = u.uSombrasF.value, n = Math.min(16, (lista || []).length);
      for (let i = 0; i < n; i++) {
        const r = lista[i], j = i * 4;
        a[j] = r[0]; a[j + 1] = r[1]; a[j + 2] = r[2]; a[j + 3] = r[3];
        b[j] = r[4]; b[j + 1] = r[5]; b[j + 2] = r[6]; b[j + 3] = 0;
      }
      u.uNumSombras.value = n;
    },
    /** La máscara de legibilidad por renglón (main.js): un lienzo en px de página × k (R: oscurecido detrás
        de la letra; G: dónde hay texto). Se sube una vez por medida, no en cada fotograma */
    mascaraTexto(c, k) {
      if (!c || !c.width || !c.height) return;
      let tx = u.uMascara.value;
      if (!tx || tx.image !== c || tx.image.width !== tx.userData.w || tx.image.height !== tx.userData.h) {
        if (tx) tx.dispose();
        tx = new CanvasTexture(c);
        Object.assign(tx, { flipY: false, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter });
        tx.userData.w = c.width; tx.userData.h = c.height;
        u.uMascara.value = tx;
      }
      tx.needsUpdate = true;
      u.uMascaraDom.value.set(k / c.width, k / c.height, qs.has('vermascara') ? 1 : 0, 1);
    },
    mundo: ponerMundo,
    redimensionar() { tamSucio = true; return true; },
    reiniciarMedida() { ultimoMs = 0; syC = null; eraReposo = false; gob.ignorar(); },
    captura(e, tipo, calidad) { frame(e); return lienzo.toDataURL(tipo || 'image/jpeg', calidad || 0.86); }
  };

  /* ----- Compilación de todos los programas sin parar la página -----
     Con KHR_parallel_shader_compile, N.compilar (compileAsync) los compila en paralelo fuera del hilo
     principal y espera sin bloquear. Cada uno en la variante con que se va a pintar: la piscina, la nitidez,
     las partículas, la simulación y las cáusticas pintan en texturas (salida lineal); los pases del
     posproceso, en textura y el último en pantalla (se compilan las dos). Antes solo se compilaba la escena
     principal, y para la pantalla, que no se usa: el primer fotograma lo compilaba todo (~1,1 s parado). */
  /* Compila (sin esperar: devuelve la promesa) los materiales dados para pintar en rt (salida lineal) o, con
     null, en pantalla. compileAsync compila al llamarlo, con el destino de ese momento, y luego solo espera. */
  function compilarEn(rt, lista) {
    const s = new Scene();
    lista.forEach((m) => { const x = new Mesh(geo, m); x.frustumCulled = false; s.add(x); });
    renderer.setRenderTarget(rt);
    try { return N.compilar(renderer, s, camara); } finally { renderer.setRenderTarget(null); }
  }
  async function compilarTodo() {
    const mats = new Set([material, matNitidez]);
    if (part) mats.add(part.malla.material);
    if (sim) sim.materiales().forEach((m) => mats.add(m));
    if (caus) caus.materiales().forEach((m) => mats.add(m));
    const matsPost = materialesDe(post.composer.passes).filter((m) => !mats.has(m));
    try {
      await compilarEn(rtCompilar, [...mats, ...matsPost]);   // la piscina ya iba (si no cambió: el mismo programa)
      await compilarEn(null, matsPost);
    } finally { rtCompilar.dispose(); rtCompilar = null; }
    // Las texturas de datos, subidas ya (si no, en el primer fotograma)
    [campo && campo.textura, u.uRuidoAzul.value].forEach((t) => { if (t) renderer.initTexture(t); });
  }
  redimensionar();
  try {
    marca('compilar');
    await compilarTodo();
    marca('compilado');
  } catch (err) { limpiar(); throw err; }
  if (errorSombreador) { limpiar(); throw new Error('sombreador: ' + errorSombreador); }

  return {
    /** Toma el relevo del nivel 1. fundidoMs: lo que dura el fundido (1250 por defecto; corto si el agua aún
        está a oscuras, antes de la entrada); alPrimerFotograma: aviso cuando el 3D ya pinta (agua3d.js suelta
        entonces la entrada en espera). */
    relevar({ fundidoMs = 1250, alPrimerFotograma = null } = {}) {
      relevo = { fundidoMs, alPrimerFotograma };
      // Las gotas vivas del nivel 1 se reproducen en la simulación desde que cayeron
      if (sim) {
        const t = Agua.ahora();
        let tMin = Infinity;
        for (let i = 0; i < MAX_GOTAS; i++) {
          const j = i * 4, edad = t - gotas[j + 2];
          if (gotas[j + 3] <= 0 || edad < 0 || edad > 4) continue;
          const w = alAgua(gotas[j], gotas[j + 1] - ultimoScroll);
          gotas[j] = w[0]; gotas[j + 1] = w[1] + ultimoScroll;
          sim.impulso({ tipo: 'gota', x0: gotas[j], y0: gotas[j + 1], x1: gotas[j], y1: gotas[j + 1], fuerza: gotas[j + 3], t0: gotas[j + 2] });
          if (part && gotas[j + 3] >= 0.5) part.impacto(gotas[j], gotas[j + 1], gotas[j + 3], gotas[j + 2]);   // y su corona
          tMin = Math.min(tMin, gotas[j + 2]);
        }
        if (tMin < Infinity) sim.rebobinar(tMin);
      }
      Object.keys(metodos).forEach((k) => { Agua[k] = metodos[k]; });
      raiz.classList.add('agua-3d');
      Agua._nivel3 = {
        nivel: cal.nivel, modo: fisico ? 'fisico' : 'analitico',
        info: () => ({ fotogramas, scroll: ultimoScroll, S, H, vasos: mundo.tramos.slice(), modo: fisico ? 'fisico' : 'analitico',
          dpr: cal.dpr, escala: rtEscena ? +(u.uRes.value.x / bufW).toFixed(3) : 1, smaa: conSmaa, dispersion: conDisp,
          logo: campo ? 'svg' : 'a mano', sim: sim ? sim.info() : null, causticas: caus ? caus.info() : null,
          uLogo: u.uLogo.value.toArray().map((v) => +v.toFixed(1)), sombras: u.uNumSombras.value, particulas: part ? part.info() : null,
          gobernador: { escalones: escalones.slice(), recortes: escalones.slice(0, gob.recortes), p90: +gob.p90.toFixed(1), fps: +gob.fps.toFixed(1) },
          dibujo: { llamadas: renderer.info.render.calls, triangulos: renderer.info.render.triangles, texturas: renderer.info.memory.textures,
            geometrias: renderer.info.memory.geometries, programas: renderer.info.programs ? renderer.info.programs.length : null } }),
        simEstadistica: () => (sim && depurar ? sim.estadistica() : null)
      };
      gob.ignorar();
      // main.js vuelve a medir (mundo, logo) y pinta: el primer fotograma ya es del 3D
      if (Agua.pedirMedida) Agua.pedirMedida();
    }
  };
}
