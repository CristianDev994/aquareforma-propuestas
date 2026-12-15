/* nucleo3d.js — núcleo 3D común de las propuestas 1, 3 y 5 (módulo ES sin compilar). Código propio; cada
técnica publicada que se reimplementa lleva su cita al lado. Se importa como 'aqf3d' (lo mapea
assets/3d/importmap.js, solo por http/https: con file:// la página se queda en su respaldo). Usa three
0.187; postprocessing 6.39.6 y n8ao 2.1.1 se cargan a demanda en crearPosproceso().

  <script src="../assets/3d/importmap.js"></script>
  <script type="module">
    import * as N from 'aqf3d';
    const cal = N.detectarCalidad();   // { nivel 0-3, movil, software, forzado, ultra, dpr, dprMax, renderer, motivos }
    if (cal.nivel === 0) { mostrarImagenFija(); N.senalarListo('p5', { respaldo: true }); }   // y no seguir
    renderer.setPixelRatio(cal.dpr);
    const cielo = await N.cargarCielo(renderer, 'kloofendal_48d_partly_cloudy_puresky', { fondo: cal.movil ? '2k' : '4k' });
    scene.environment = cielo.entorno; scene.environmentRotation.copy(cielo.rotacion);
    scene.add(N.crearFondo(cielo.fondo, { rotacionY: cielo.rotacion.y }));
    N.orientarSol(luzSol, cielo.sol, { distancia: 40 });   // dirección, color e intensidad medidos en el HDR
    (await N.cargarMaterial('travertino', { repetir: [3, 1], renderer })).aplicar(albardilla);
    const post = await N.crearPosproceso(renderer, scene, camera, { nivel: cal.nivel, ao: { radio: 0.8 } });
    const reloj = new N.Reloj();                            // ?t=7.3 o ?congelar lo congelan
    const gob = new N.Gobernador({ escalones: ['bloom', 'ao', 'dpr'],
      alCambiar: (e) => (e.nombre === 'dpr' ? fijarDpr(e.recortado ? 1 : cal.dpr) : post.activar(e.nombre, !e.recortado)) });
    N.vigilar(lienzo, (visible) => (visible ? reloj.reanudar() : reloj.pausar()));
    function cuadro(ahora) { reloj.tick(ahora); gob.registrar(reloj.dtMs, ahora); …; post.render(reloj.dt); requestAnimationFrame(cuadro); }
    await N.compilar(renderer, scene, camera); gob.ignorar(); requestAnimationFrame(cuadro);
    N.senalarListo('p5', { nivel: cal.nivel });             // la captura (tools/nube/esperar-3d.js) ya puede disparar

Calidad: ?calidad=baja|media|alta|ultra (nivel 1|2|3|3 + ultra) o ?nivel=0..3 la fuerzan y bloquean el
  gobernador. Sin forzar, WebGL por software (SwiftShader, llvmpipe) da nivel 1: la QA automática ve la
  versión ligera. Nivel 0: sin WebGL2 o con ahorro de datos. En iPhone y iPad no cuentan los núcleos (WebKit
  no da los reales): un iPhone es un móvil de nivel 2. param(nombre, porDefecto) lee la URL con el
  tipo de porDefecto; congelado (?t= o ?congelar), tiempoFijo (número de ?t= o null), depurar (?debug).
Animación: curvas.* (x en 0..1, saturan; ver la lista abajo), tramo(x, a, b), mezcla(a, b, t),
  amortiguar(actual, objetivo, lambda, dt) (número o vector), MuelleCritico (sin rebote, exacto con
  cualquier dt) y Linea (línea de tiempo que solo depende de t: se rebobina sola con el scroll).
Cielos: cargarCielo() mide el sol en el propio HDR (hdri/soles.json se equivoca en kloppenheim) y, si tiene
  disco, lo quita del entorno y lo devuelve como luz (sol.intensidad = irradiancia quitada): no se cuenta
  dos veces y el PMREM no lleva píxeles de 60 000. Con sol velado (kloppenheim, dusk) sol.difuso es true e
  intensidad 0: la luz para las sombras la pone la escena (3-10 con el sol a ras de horizonte). Solo
  kloofendal, kloppenheim y qwantani_dusk_2 traen fondo JPG (2k y 4k), ya revelado: crearFondo() lo pinta
  tal cual y el posproceso no le vuelve a aplicar el tono (fondoDirecto; tampoco a lo que esté delante del
  cielo sin escribir profundidad). Para oscurecerlo con la exposición, su uniform intensidad. Quien
  prefiltra su propio entorno a partir de cielo.equirect pide { entorno: false } y se ahorra el PMREM.
Contexto WebGL: si el navegador lo pierde y lo devuelve, el núcleo rehace el PMREM de sus cielos en el mismo
  render target y después llama a los avisos de alRecuperarContexto(renderer, cb): ahí cada escena recompone
  lo que pintó una sola vez en render targets (su propio PMREM, entornos mezclados, sombras) y pide fotograma.
Posproceso: RenderPass → N8AO → [bloom + tono (AgX, Neutral o ACES de three) con exposición] → SMAA (en
  sRGB) o MSAA. renderer.toneMapping queda en NoToneMapping: el tono lo pone el composer. ao, bloom y
  smaa: un objeto configura y decide el nivel (≥ 2, como si se omite); true o false fuerzan. N8AO no
  admite MSAA: a nivel 3 sin AO se usa MSAA × 4 en vez de SMAA.
GLSL: glsl('fbm', 'celular', …) junta los fragmentos de GLSL pedidos con sus dependencias (GLSL ES 3.00).
*/
import {
  BufferGeometry, Color, DataUtils, EquirectangularReflectionMapping, Euler, Float32BufferAttribute,
  HalfFloatType, LinearFilter, Mesh, NearestFilter, NoColorSpace, NoToneMapping, PMREMGenerator,
  RepeatWrapping, SRGBColorSpace, ShaderMaterial, TextureLoader, UnsignedByteType, Vector2, Vector3
} from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

/* ───────────── URL ───────────── */
const BUSCA = new URLSearchParams(globalThis.location ? location.search : '');
export function param(nombre, porDefecto = null) {
  if (!BUSCA.has(nombre)) return porDefecto;
  const v = BUSCA.get(nombre);
  if (typeof porDefecto === 'number') { const n = parseFloat(v); return Number.isFinite(n) ? n : porDefecto; }
  if (typeof porDefecto === 'boolean') return !/^(0|false|no)$/i.test(v);
  return v;
}
const _t = parseFloat(BUSCA.get('t'));
export const tiempoFijo = Number.isFinite(_t) ? _t : null;
export const congelado = BUSCA.has('t') || BUSCA.has('congelar');
export const depurar = BUSCA.has('debug');
const forzadoUrl = BUSCA.has('calidad') || BUSCA.has('nivel');

/* ───────────── Capacidades y calidad ───────────── */
function leerRenderer(gl) {
  let r = String(gl.getParameter(gl.RENDERER) || '');
  if (!r || /^webkit webgl$/i.test(r)) {   // Chrome y Safari dan el nombre real así; Firefox avisa si se pide la extensión
    const e = gl.getExtension('WEBGL_debug_renderer_info');
    if (e) r = String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL) || r);
  }
  return r;
}
let _sonda = null;
function sonda() {   // contexto WebGL2 de usar y tirar
  if (_sonda) return _sonda;
  _sonda = { webgl2: false, renderer: '' };
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (gl) { _sonda = { webgl2: true, renderer: leerRenderer(gl) }; gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  } catch (e) { /* sin WebGL2 */ }
  return _sonda;
}
export const webgl2Disponible = () => sonda().webgl2;

const NIVELES = { baja: 1, media: 2, alta: 3, ultra: 3 };
/* Un nombre de GPU «de verdad» (marca, modelo o capa gráfica). Brave (desde la 1.93, agosto de 2026) da «Brave» en
   vez de la tarjeta, y Firefox con resistFingerprinting, «Mozilla»: con un nombre así no se sabe nada del equipo y
   no se deduce nada de él (ni integrada ni por software). Las reglas del nombre solo bajan el nivel. */
const GPU_CONOCIDA = /angle|nvidia|geforce|quadro|rtx|gtx|tesla|amd|radeon|\bati\b|intel|iris|uhd|hd graphics|apple|mali|adreno|powervr|\bimg\b|vivante|tegra|xclipse|immortalis|samsung|qualcomm|videocore|broadcom|microsoft|swiftshader|llvmpipe|softpipe|lavapipe|mesa|virgl|vmware|parallels|direct3d|d3d1\d|opengl|vulkan|metal/i;
export const gpuConocida = (renderer) => GPU_CONOCIDA.test(String(renderer || ''));
/** gl: el contexto del renderer, si ya existe (si no, se usa una sonda). sinHuellas: no usar los núcleos ni la
    memoria del equipo, que algunos navegadores falsean contra las huellas digitales (Brave da un número de núcleos
    al azar): la calidad la ajusta después la escena midiendo sus fotogramas (propuesta 5: rendimiento.js). */
export function detectarCalidad({ gl, sinHuellas = false } = {}) {
  const info = gl ? { webgl2: typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext, renderer: leerRenderer(gl) } : sonda();
  const motivos = [], nav = navigator;
  const movil = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
  const software = /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render/i.test(info.renderer);
  let nivel = movil ? 2 : 3;
  if (movil) motivos.push('móvil o tableta');
  // WebKit no da los núcleos reales (en iPhone y iPad, con cualquier navegador, los limita a 4 o menos) ni la
  // memoria: ahí esas cifras no dicen nada del equipo y no se usan (si no llega, recorta el gobernador). iPadOS se
  // presenta como un Mac: se le reconoce por la pantalla táctil.
  const ua = nav.userAgent || '', ios = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1);
  const nucleos = ios || sinHuellas ? 0 : nav.hardwareConcurrency || 0, memoria = ios || sinHuellas ? 0 : nav.deviceMemory || 0;
  if (ios) motivos.push('iPhone o iPad (WebKit no da los núcleos reales)');
  if (sinHuellas && !gpuConocida(info.renderer)) motivos.push(`GPU sin nombre reconocible («${info.renderer}»): se mide`);
  if ((nucleos && nucleos <= (movil ? 4 : 2)) || (memoria && memoria <= (movil ? 3 : 2))) { nivel--; motivos.push(`equipo justo (${nucleos} núcleos, ${memoria || '?'} GB)`); }
  if (!movil && /intel/i.test(info.renderer) && !/\barc\b/i.test(info.renderer)) { nivel = Math.min(nivel, 2); motivos.push('GPU integrada'); }
  if (software) { nivel = 1; motivos.push('WebGL por software'); }
  if (nav.connection?.saveData || matchMedia('(prefers-reduced-data: reduce)').matches) { nivel = 0; motivos.push('ahorro de datos'); }
  const pc = String(param('calidad', '')).toLowerCase(), pn = param('nivel', NaN);
  const forzado = pc in NIVELES || Number.isFinite(pn);
  if (pc in NIVELES) nivel = NIVELES[pc];
  if (Number.isFinite(pn)) nivel = Math.round(pn);
  if (forzado) motivos.push('forzado por la URL');
  if (!info.webgl2) { nivel = 0; motivos.push('sin WebGL2'); }
  nivel = Math.max(0, Math.min(3, nivel));
  const dprMax = nivel <= 1 ? 1.25 : movil ? 1.5 : 2;
  return { nivel, movil, software, forzado, ultra: forzado && pc === 'ultra', dprMax,
    dpr: Math.min(globalThis.devicePixelRatio || 1, dprMax), renderer: info.renderer, motivos };
}

/* Gobernador: baja un escalón si el percentil 90 de la duración del fotograma en una ventana pasa del
   presupuesto × margen; sube uno tras subirTrasMs dentro del presupuesto. Con vsync no se ve la holgura,
   así que subir es probar: si vuelve a bajar antes de 15 s, la siguiente espera se dobla (hasta × 8).
   escalones: del primero que se recorta al último; nombres (se atienden en alCambiar) o funciones
   (recortado) => {}. Ignora la pestaña oculta, el calentamiento y lo que sigue a un resize o a ignorar(). */
export class Gobernador {
  constructor({ escalones = [], presupuestoMs = 1000 / 60, margen = 1.2, ventanaMs = 2000, subirTrasMs = 8000,
    enfriamientoMs = 2500, alCambiar = null, bloqueado = congelado || forzadoUrl } = {}) {
    Object.assign(this, { escalones, presupuestoMs, margen, ventanaMs, subirTrasMs, enfriamientoMs, alCambiar, bloqueado });
    this.recortes = 0; this.p90 = 0; this.fps = 0;
    this._m = []; this._ini = 0; this._bien = 0; this._castigo = 1; this._subio = -1e9;
    this._fuera = performance.now() + 1500;   // calentamiento: compilaciones y subida de texturas
    this._ign = () => this.ignorar();
    addEventListener('resize', this._ign); document.addEventListener('visibilitychange', this._ign);
  }
  ignorar(ms = 700, ahora = performance.now()) { this._fuera = Math.max(this._fuera, ahora + ms); this._m.length = 0; this._ini = 0; this._bien = 0; }
  /** ms: duración del fotograma (reloj.dtMs); ahora: su marca de tiempo (la de requestAnimationFrame). */
  registrar(ms, ahora = performance.now()) {
    if (this.bloqueado || document.hidden || ahora < this._fuera || !(ms > 0) || ms > 1000) return;
    const m = this._m; m.push(ms);
    if (!this._ini) this._ini = ahora;
    if (ahora - this._ini < this.ventanaMs || m.length < 20) return;
    m.sort((a, b) => a - b);
    this.p90 = m[Math.floor(m.length * 0.9)]; this.fps = 1000 / m[m.length >> 1];
    m.length = 0; this._ini = ahora;
    if (this.p90 > this.presupuestoMs * this.margen) {
      this._bien = 0;
      if (ahora - this._subio < 15000) this._castigo = Math.min(this._castigo * 2, 8);
      this.bajar(ahora);
    } else if (!this._bien) this._bien = ahora;
    else if (ahora - this._bien >= this.subirTrasMs * this._castigo && this.subir(ahora)) this._subio = ahora;
  }
  bajar(ahora) { return this.recortes < this.escalones.length && (this._cambio(this.recortes++, true, ahora), true); }
  subir(ahora) { return this.recortes > 0 && (this._cambio(--this.recortes, false, ahora), true); }
  _cambio(i, recortado, ahora) {
    const e = this.escalones[i];
    if (typeof e === 'function') e(recortado);
    this.ignorar(this.enfriamientoMs, ahora);
    this.alCambiar?.({ indice: i, nombre: typeof e === 'function' ? e.name : e, recortado, recortes: this.recortes, p90: this.p90 });
  }
  liberar() { removeEventListener('resize', this._ign); document.removeEventListener('visibilitychange', this._ign); }
}

/* Reloj de tiempo real: dt es el tiempo de verdad (sin cámara lenta en equipos lentos; solo se corta en
   topeDt tras un atasco) y dtFisica, el mismo con tope para simulaciones. Congelado (?t= o ?congelar):
   t fijo y dt = 0; quien amortigüe hacia un objetivo debe saltar a él (reloj.congelado). */
export class Reloj {
  constructor({ tFijo = 0, topeDt = 0.5, topeFisica = 1 / 30, congelado: c = congelado } = {}) {
    Object.assign(this, { topeDt, topeFisica, congelado: c });
    this.t = c ? (tiempoFijo ?? tFijo) : 0; this.dt = this.dtMs = this.dtFisica = 0;
    this.fotograma = 0; this.pausado = false; this._prev = null;
  }
  tick(ahora = performance.now()) {
    const prev = this._prev; this._prev = ahora;
    this.dtMs = prev === null ? 0 : Math.max(0, ahora - prev);   // duración real, para el gobernador
    const dt = this.pausado || this.congelado ? 0 : Math.min(this.dtMs / 1000, this.topeDt);
    this.dt = dt; this.dtFisica = Math.min(dt, this.topeFisica); this.t += dt; this.fotograma++;
    return this;
  }
  pausar() { this.pausado = true; }
  reanudar() { if (this.pausado) { this.pausado = false; this._prev = null; } }
}

/* ───────────── Curvas y animación (las constantes de «atrás», «elástica» y «rebote» son las de las
   ecuaciones de Robert Penner, licencia BSD) ───────────── */
const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const mezcla = (a, b, t) => a + (b - a) * t;
export const tramo = (x, a, b) => (b === a ? (x < a ? 0 : 1) : sat((x - a) / (b - a)));
function rebote(x) {
  const n = 7.5625, d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
  return n * (x -= 2.625 / d) * x + 0.984375;
}
export const curvas = {
  lineal: (x) => sat(x),
  suave: (x) => (x = sat(x), x * x * (3 - 2 * x)),
  masSuave: (x) => (x = sat(x), x * x * x * (x * (6 * x - 15) + 10)),
  entradaCuad: (x) => (x = sat(x), x * x),
  salidaCuad: (x) => (x = 1 - sat(x), 1 - x * x),
  entradaSalidaCuad: (x) => (x = sat(x), x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x)),
  entradaCubica: (x) => (x = sat(x), x * x * x),
  salidaCubica: (x) => (x = 1 - sat(x), 1 - x * x * x),
  entradaSalidaCubica: (x) => (x = sat(x), x < 0.5 ? 4 * x * x * x : 1 - 4 * (1 - x) ** 3),
  salidaQuintica: (x) => 1 - (1 - sat(x)) ** 5,
  salidaExpo: (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * sat(x))),
  entradaSalidaExpo: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 2 ** (20 * x - 10) / 2 : 1 - 2 ** (10 - 20 * x) / 2),
  salidaAtras: (x) => (x = sat(x) - 1, 1 + 2.70158 * x * x * x + 1.70158 * x * x),
  salidaElastica: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 2 ** (-10 * x) * Math.sin((10 * x - 0.75) * (2 * Math.PI / 3)) + 1),
  salidaRebote: (x) => rebote(sat(x)),
  // oscilador subamortiguado que se asienta en 1: z amortiguamiento, w pulsación
  muelle: (x, z = 0.45, w = 11) => (x >= 1 ? 1 : x <= 0 ? 0 : 1 - Math.exp(-z * w * x)
    * (Math.cos(w * Math.sqrt(1 - z * z) * x) + z / Math.sqrt(1 - z * z) * Math.sin(w * Math.sqrt(1 - z * z) * x)))
};
/** Acerca actual a objetivo con un decaimiento exponencial que no depende de los fps (lambda en 1/s). */
export function amortiguar(actual, objetivo, lambda, dt) {
  const k = 1 - Math.exp(-lambda * dt);
  return typeof actual === 'number' ? actual + (objetivo - actual) * k : actual.lerp(objetivo, k);
}
/* Muelle crítico (solución exacta del oscilador críticamente amortiguado, sin rebote): para cámaras.
   tiempo ≈ lo que tarda en llegar; valor: número o Vector2/3/4 (se modifica en su sitio). */
export class MuelleCritico {
  constructor(valor = 0, { tiempo = 0.35 } = {}) {
    this.tiempo = tiempo; this.num = typeof valor === 'number';
    this.valor = this.num ? valor : valor.clone(); this.objetivo = this.num ? valor : valor.clone();
    this.vel = this.num ? 0 : valor.clone().multiplyScalar(0);
    this.ejes = this.num ? [] : ['x', 'y', 'z', 'w'].filter((k) => k in valor);
  }
  _paso(x, v, o, dt) {
    const w = 2 / this.tiempo, y = x - o, j = (v + w * y) * dt, e = Math.exp(-w * dt);
    return [o + (y + j) * e, (v - w * j) * e];
  }
  actualizar(dt, objetivo = this.objetivo) {
    if (this.num) { [this.valor, this.vel] = this._paso(this.valor, this.vel, objetivo, dt); this.objetivo = objetivo; return this.valor; }
    for (const k of this.ejes) [this.valor[k], this.vel[k]] = this._paso(this.valor[k], this.vel[k], objetivo[k], dt);
    if (objetivo !== this.objetivo) this.objetivo.copy(objetivo);
    return this.valor;
  }
  fijar(v) {
    if (this.num) { this.valor = this.objetivo = v; this.vel = 0; } else { this.valor.copy(v); this.objetivo.copy(v); this.vel.multiplyScalar(0); }
    return this.valor;
  }
}
/* Línea de tiempo determinista: valor(nombre, t) solo depende de t. Varios tramos con el mismo nombre
   encadenan valores (desde → hasta); antes del primero vale su «desde». */
export class Linea {
  constructor() { this.tramos = new Map(); this.duracion = 0; }
  tramo(nombre, inicio, fin, curva = curvas.lineal, desde = 0, hasta = 1) {
    if (!this.tramos.has(nombre)) this.tramos.set(nombre, []);
    const l = this.tramos.get(nombre);
    l.push({ inicio, fin, curva, desde, hasta }); l.sort((a, b) => a.inicio - b.inicio);
    this.duracion = Math.max(this.duracion, fin);
    return this;
  }
  valor(nombre, t) {
    const l = this.tramos.get(nombre);
    if (!l) return 0;
    let v = l[0].desde;
    for (const s of l) { if (t < s.inicio) break; v = mezcla(s.desde, s.hasta, s.curva(tramo(t, s.inicio, s.fin))); }
    return v;
  }
  valores(t, destino = {}) { for (const n of this.tramos.keys()) destino[n] = this.valor(n, t); return destino; }
}

/* ───────────── Recursos de assets/3d/ ───────────── */
export const rutaRecurso = (relativa) => new URL(relativa, import.meta.url).href;
let _soles = null;
/** hdri/soles.json (datos de tools/recursos3d.py; cargarCielo no lo usa porque mide el sol él mismo). */
export const soles = () => (_soles ??= fetch(rutaRecurso('hdri/soles.json')).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));

const _tex = new Map();
function cargarTextura(url, espacio) {   // Promise<Texture|null>: un fallo no lanza
  if (!_tex.has(url)) _tex.set(url, new Promise((ok) => new TextureLoader().load(url, (t) => { t.colorSpace = espacio; ok(t); }, undefined, () => ok(null))));
  return _tex.get(url);
}

/* Mide el sol en el HDR (half float). Dirección: centroide, ponderado por ángulo sólido, del exceso de
   luminancia sobre la mitad del pico (estable entre 512 y 1k, con disco o con sol velado). Si hay disco
   (pico > 100 y > 50 × el cielo a 4-8°) y quitar, recorta a 8 × ese cielo lo que hay a menos de 6° y
   devuelve la energía quitada como luz: intensidad = irradiancia perpendicular al sol. */
function medirSol(tex, quitar) {
  const { data, width: w, height: h } = tex.image, f = DataUtils.fromHalfFloat, PI = Math.PI, K = (2 * PI / w) * (PI / h);
  const cf = new Float32Array(w), sf = new Float32Array(w), d = new Vector3();
  for (let x = 0; x < w; x++) { const a = ((x + 0.5) / w - 0.5) * 2 * PI; cf[x] = Math.cos(a); sf[x] = Math.sin(a); }
  const lum = (o) => 0.2126 * f(data[o]) + 0.7152 * f(data[o + 1]) + 0.0722 * f(data[o + 2]);
  const recorrer = (y0, y1, cb) => {   // cb(desplazamiento, dirección, ángulo sólido) en las filas [y0, y1)
    for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) {
      const el = (0.5 - (y + 0.5) / h) * PI, ce = Math.cos(el), se = Math.sin(el);
      for (let x = 0; x < w; x++) cb((y * w + x) * 4, d.set(ce * cf[x], se, ce * sf[x]), K * ce);
    }
  };
  let im = 0;
  for (let i = 1, n = w * h; i < n; i++) if (data[i * 4 + 1] > data[im * 4 + 1]) im = i;   // half ≥ 0: los bits ordenan igual
  const pico = lum(im * 4), corte = pico / 2, umbral = DataUtils.toHalfFloat(f(data[im * 4 + 1]) / 4);
  const dir = new Vector3(), col = new Vector3(), quitado = new Vector3();
  recorrer(0, h, (o, v, dw) => {
    const e = data[o + 1] < umbral ? 0 : lum(o) - corte;
    if (e > 0) { dir.addScaledVector(v, e * dw); col.x += f(data[o]) * dw; col.y += f(data[o + 1]) * dw; col.z += f(data[o + 2]) * dw; }
  });
  dir.normalize();
  const yc = (0.5 - Math.asin(dir.y) / PI) * h, y0 = Math.floor(yc - h / 22) - 1, y1 = Math.ceil(yc + h / 22) + 1;   // ±8°
  let suma = 0, cuenta = 0, intensidad = 0;
  recorrer(y0, y1, (o, v) => { const c = v.dot(dir); if (c < 0.99756 && c > 0.99027) { suma += lum(o); cuenta++; } });
  const anillo = suma / Math.max(1, cuenta);
  if (quitar && pico > 100 && pico > 50 * anillo) {
    const tope = 8 * anillo;
    recorrer(y0, y1, (o, v, dw) => {
      const L = v.dot(dir) < 0.99452 ? 0 : lum(o);   // 0.99452 = cos 6°
      if (L <= tope) return;
      for (let c = 0, k = tope / L; c < 3; c++) { const x = f(data[o + c]); quitado.setComponent(c, quitado.getComponent(c) + x * (1 - k) * dw); data[o + c] = DataUtils.toHalfFloat(x * k); }
    });
    intensidad = Math.max(quitado.x, quitado.y, quitado.z);
    tex.needsUpdate = true;
  }
  const c = intensidad > 0 ? quitado : col;
  return { direccion: dir, color: new Color(c.x, c.y, c.z).multiplyScalar(1 / Math.max(c.x, c.y, c.z, 1e-9)), intensidad, difuso: intensidad === 0 };
}

/* Contexto WebGL perdido y recuperado (falta de memoria, fallo o cambio del controlador, móvil que suspende la
   pestaña): three vuelve a subir geometrías y texturas con datos, pero lo pintado en render targets se pierde.
   El núcleo rehace el PMREM de sus cielos en el mismo render target (materiales y scene.environment siguen
   apuntando a su textura) y después avisa a quien se apuntó con alRecuperarContexto(renderer, cb), para que
   recomponga lo suyo (entornos mezclados, mapas pintados una vez, sombras) y pida un fotograma: con el reloj
   fijo (?t=) o el render bajo demanda, nadie más lo pediría. three atiende el evento antes que el núcleo
   (escucha desde su constructor), así que su estado ya está rehecho. */
const _contextos = new WeakMap();
function contextoDe(renderer) {
  let c = _contextos.get(renderer);
  if (!c) {
    c = { cielos: new Set(), avisos: new Set() };
    _contextos.set(renderer, c);
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      for (const b of c.cielos) {
        if (!b.rt) continue;
        try { const g = new PMREMGenerator(renderer); g.fromEquirectangular(b.hdr, b.rt); g.dispose(); } catch (e) { console.error(e); }
      }
      for (const cb of [...c.avisos]) { try { cb(); } catch (e) { console.error(e); } }
    });
  }
  return c;
}
/** Llama a cb() cuando se recupera el contexto WebGL de renderer, con los cielos del núcleo ya rehechos.
    Devuelve la función que deja de avisar. */
export function alRecuperarContexto(renderer, cb) {
  const c = contextoDe(renderer);
  c.avisos.add(cb);
  return () => c.avisos.delete(cb);
}

const _cielos = new WeakMap(), _fondos = new Map();
/** Cielo de assets/3d/hdri/: entorno (PMREM), equirect (HDR lineal, ya sin el sol si se quitó), fondo
    (JPG; fondo: '2k' | '4k' | false), rotacion (Euler para environmentRotation) y sol { direccion,
    color, intensidad, difuso, elevacion, azimut } ya girado con rotacionY. liberar() suelta lo compartido.
    entorno: false no genera el PMREM (entorno: null) para quien prefiltra el suyo a partir de equirect;
    si otra llamada lo pide después para el mismo cielo, se genera entonces y se comparte. */
export async function cargarCielo(renderer, id, { resolucion = '1k', fondo = false, rotacionY = 0, quitarSol = true, entorno = true } = {}) {
  if (!_cielos.has(renderer)) _cielos.set(renderer, new Map());
  const cache = _cielos.get(renderer), clave = `${id}|${resolucion}|${+quitarSol}`;
  if (!cache.has(clave)) {
    const p = new HDRLoader().setDataType(HalfFloatType).loadAsync(rutaRecurso(`hdri/${id}_${resolucion}.hdr`)).then((hdr) => {
      hdr.mapping = EquirectangularReflectionMapping;
      return { hdr, rt: null, sol: medirSol(hdr, quitarSol), usos: 0 };
    });
    cache.set(clave, p); p.catch(() => cache.delete(clave));
  }
  const urlFondo = fondo && rutaRecurso(`hdri/${id}_fondo_${fondo}.jpg`);
  let f = null;
  if (fondo) {
    if (!_fondos.has(urlFondo)) _fondos.set(urlFondo, { usos: 0, p: cargarTextura(urlFondo, SRGBColorSpace) });
    f = _fondos.get(urlFondo); f.usos++;
  }
  const [b, tf] = await Promise.all([cache.get(clave), f?.p]);
  if (entorno && !b.rt) {
    const pmrem = new PMREMGenerator(renderer); b.rt = pmrem.fromEquirectangular(b.hdr); pmrem.dispose();
    contextoDe(renderer).cielos.add(b);   // se rehace si se pierde el contexto
  }
  b.usos++;
  const direccion = b.sol.direccion.clone().applyAxisAngle(new Vector3(0, 1, 0), rotacionY), g = 180 / Math.PI;
  let libre = false;
  return {
    id, entorno: entorno ? b.rt.texture : null, equirect: b.hdr, fondo: tf || null, rotacion: new Euler(0, rotacionY, 0),
    sol: { direccion, color: b.sol.color.clone(), intensidad: b.sol.intensidad, difuso: b.sol.difuso,
      elevacion: Math.asin(direccion.y) * g, azimut: Math.atan2(direccion.z, direccion.x) * g },
    liberar() {
      if (libre) return; libre = true;
      if (--b.usos <= 0) { b.hdr.dispose(); b.rt?.dispose(); cache.delete(clave); _contextos.get(renderer)?.cielos.delete(b); }
      if (f && --f.usos <= 0) { tf?.dispose(); _fondos.delete(urlFondo); _tex.delete(urlFondo); }
    }
  };
}

/* Fondo equirectangular con un triángulo a pantalla completa: lee la textura 2D directamente (three
   convertiría scene.background en un cubo de 6 × H², ~130 MB con el JPG de 4k), sin mipmaps (sin costura
   en u = 0/1) y sin tono. No escribe profundidad: para el posproceso es «fondo». Mismo convenio que el
   PMREM (u = atan(z, x) / 2π + 0,5); rotacionY gira igual que scene.environmentRotation.y. */
export function crearFondo(textura, { intensidad = 1, rotacionY = 0 } = {}) {
  if (textura) Object.assign(textura, { generateMipmaps: false, minFilter: LinearFilter, wrapS: RepeatWrapping, needsUpdate: true });
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const m = new Mesh(geo, new ShaderMaterial({
    name: 'fondoAQF', depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { mapa: { value: textura }, intensidad: { value: intensidad }, giro: { value: rotacionY } },
    vertexShader: `uniform float giro; varying vec3 vDir;
      void main() {
        vec4 p = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
        vec3 d = (vec4(p.xyz / p.w, 0.0) * viewMatrix).xyz;   // vista → mundo
        float c = cos(giro), s = sin(giro);
        vDir = vec3(c * d.x - s * d.z, d.y, s * d.x + c * d.z);
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }`,
    fragmentShader: `uniform sampler2D mapa; uniform float intensidad; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec2 uv = vec2(atan(d.z, d.x) * 0.1591549 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.3183099 + 0.5);
        gl_FragColor = vec4(texture2D(mapa, uv).rgb * intensidad, 1.0);
        #include <colorspace_fragment>
      }`
  }));
  return Object.assign(m, { name: 'fondo', frustumCulled: false, renderOrder: -1e6, matrixAutoUpdate: false });
}

/** Coloca una DirectionalLight (y su target) en la dirección del sol, con su color e intensidad. */
export function orientarSol(luz, sol, { centro = new Vector3(), distancia = 50, intensidad = sol.intensidad } = {}) {
  luz.position.copy(centro).addScaledVector(sol.direccion, distancia);
  luz.target.position.copy(centro); luz.target.updateMatrixWorld();
  luz.color.copy(sol.color); luz.intensity = intensidad;
  return luz;
}

/* Material PBR de assets/3d/texturas/<nombre>/: color (sRGB), normal (OpenGL, Y+, el convenio de three) y
   ARM (R oclusión, G rugosidad, B metal), lineales. Lo que falle se queda en null y aplicar() no lo pone. */
export async function cargarMaterial(nombre, { resolucion = '1k', repetir = [1, 1], renderer = null } = {}) {
  const r = rutaRecurso(`texturas/${nombre}/`), s = resolucion === '512' ? '_512' : '_1k';
  const bases = await Promise.all([cargarTextura(`${r}color${s}.webp`, SRGBColorSpace),
    cargarTextura(`${r}normal${s}.jpg`, NoColorSpace), cargarTextura(`${r}arm${s}.jpg`, NoColorSpace)]);
  const aniso = Math.min(8, renderer ? renderer.capabilities.getMaxAnisotropy() : 4);
  const [map, normalMap, armMap] = bases.map((t) => t && Object.assign(t.clone(), { wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: aniso }));
  for (const t of [map, normalMap, armMap]) t?.repeat.set(repetir[0], repetir[1]);
  return {
    map, normalMap, armMap,
    /** Pone map, normalMap, aoMap, roughnessMap y metalnessMap en un MeshStandard/PhysicalMaterial. */
    aplicar(mat, { normal = 1, ao = 1, rugosidad = 1, metal = 1 } = {}) {
      if (map) mat.map = map;
      if (normalMap) { mat.normalMap = normalMap; mat.normalScale.set(normal, normal); }
      if (armMap) Object.assign(mat, { aoMap: armMap, aoMapIntensity: ao, roughnessMap: armMap, roughness: rugosidad, metalnessMap: armMap, metalness: metal });
      mat.needsUpdate = true;
      return mat;
    }
  };
}

/** Ruido azul propio (tools/ruido_azul.py): 64 × 64, 4 canales independientes; leer con texelFetch. */
export async function cargarRuidoAzul(renderer) {
  const t = await cargarTextura(rutaRecurso('ruido-azul-64.png'), NoColorSpace);
  if (!t) return null;
  Object.assign(t, { minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false, wrapS: RepeatWrapping, wrapT: RepeatWrapping, needsUpdate: true });
  renderer?.initTexture(t);
  return t;
}

/* ───────────── Posproceso (postprocessing de pmndrs + N8AO, cargados a demanda) ─────────────
   Tono propio en vez de ToneMappingEffect: usa las funciones de three (AgX, Neutral, ACES) y
   toneMappingExposure, pero deja el fondo como está (FONDO_DIRECTO: profundidad = 1) y, si detrás va
   SMAA, entrega sRGB para que detecte los bordes en un espacio perceptivo (SALIDA_SRGB). */
const FRAG_TONO = `#include <tonemapping_pars_fragment>
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  vec3 c = inputColor.rgb;
  // un píxel con Inf o NaN no ensucia la imagen. NaN se reconoce por sus bits: con isnan(), el compilador de
  // Direct3D (ANGLE en Windows) da por hecho que no hay NaN, se salta la prueba y avisa en la consola (X3577)
  c = any(greaterThan(floatBitsToUint(c) & 0x7fffffffu, uvec3(0x7f800000u))) ? vec3(0.0) : min(c, vec3(60000.0));
#ifdef FONDO_DIRECTO
  if (depth < 1.0) c = TONO(c);
#else
  c = TONO(c);
#endif
#ifdef SALIDA_SRGB
  c = sRGBTransferOETF(vec4(clamp(c, 0.0, 1.0), 1.0)).rgb;
#endif
  outputColor = vec4(c, inputColor.a);
}`;
/* El bloom lee la escena saneada (ver crearPosproceso): se toca el sombreador de luminancia de postprocessing
   6.39 (LuminanceMaterial) justo después de leer el píxel; si una versión futura lo cambia, no se toca nada. */
function sanearBloom(fx, tope) {
  const m = fx.luminanceMaterial, leer = 'vec4 texel=texture2D(inputBuffer,vUv);';
  if (!m || typeof m.fragmentShader !== 'string' || !m.fragmentShader.includes(leer)) return false;
  m.defines.TOPE_BLOOM_AQF = Math.max(1, Number(tope) || 256).toFixed(1);
  // NaN por sus bits, no con isnan() (ver FRAG_TONO)
  m.fragmentShader = m.fragmentShader.replace(leer, `${leer}texel.rgb=any(greaterThan(floatBitsToUint(texel.rgb)&0x7fffffffu,uvec3(0x7f800000u)))?vec3(0.0):min(texel.rgb,vec3(TOPE_BLOOM_AQF));`);
  m.needsUpdate = true;
  return true;
}
const TONOS = { agx: 'AgXToneMapping(c)', neutral: 'NeutralToneMapping(c)', aces: 'ACESFilmicToneMapping(c)', lineal: 'clamp(c * toneMappingExposure, 0.0, 1.0)' };

/** Devuelve { composer, n8ao, bloom, smaa, tono, render(dt), setSize(w, h), activar(nombre, si),
    modoTono(nombre), exposicion, liberar() }. ao: { radio, caida, intensidad, mitad, calidad };
    bloom: { intensidad, umbral, radio, tope }. tope (256 por defecto, en las unidades de la escena): lo más
    brillante que entra al bloom; además, NaN → 0. Un destello por encima del máximo de HalfFloat (65 504)
    se guarda como Inf y el desenfoque del bloom lo convertía en NaN y lo extendía: pantalla negra. */
export async function crearPosproceso(renderer, escena, camara, { nivel = 3, ao, bloom, smaa, tonemapping = 'agx', exposicion = 1,
  msaa, fondoDirecto = true } = {}) {
  const usar = (op, conNivel) => op === true || (op !== false && op !== null && conNivel);
  const cfg = (op) => (op && typeof op === 'object' ? op : {});
  const conAO = usar(ao, nivel >= 2);
  msaa ??= nivel >= 3 && !conAO ? 4 : 0;
  ao = conAO && cfg(ao); bloom = usar(bloom, nivel >= 2) && cfg(bloom); smaa = usar(smaa, nivel >= 2 && !msaa);
  const PP = await import('postprocessing');
  const media = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const previo = { tm: renderer.toneMapping, ex: renderer.toneMappingExposure };
  renderer.toneMapping = NoToneMapping;   // si no, el tono saldría dos veces
  renderer.toneMappingExposure = exposicion;
  const composer = new PP.EffectComposer(renderer, { frameBufferType: media ? HalfFloatType : UnsignedByteType, multisampling: msaa });
  composer.addPass(new PP.RenderPass(escena, camara));
  const tam = renderer.getDrawingBufferSize(new Vector2());
  let n8ao = null;
  if (ao) {
    const { N8AOPostPass } = await import('n8ao');
    n8ao = new N8AOPostPass(escena, camara, tam.x, tam.y);
    Object.assign(n8ao.configuration, { aoRadius: ao.radio ?? 1, distanceFalloff: ao.caida ?? 1, intensity: ao.intensidad ?? 2.5,
      gammaCorrection: false, halfRes: ao.mitad ?? nivel < 3 });
    n8ao.setQualityMode(ao.calidad ?? (nivel >= 3 ? 'Medium' : 'Performance'));
    composer.addPass(n8ao);
  }
  const tono = new PP.Effect('TonoAQF', FRAG_TONO, { attributes: PP.EffectAttribute.DEPTH, defines: new Map([['TONO(c)', TONOS[tonemapping] || TONOS.agx]]) });
  if (fondoDirecto) tono.defines.set('FONDO_DIRECTO', '1');
  let fx = null;
  if (bloom) {
    fx = new PP.BloomEffect({ mipmapBlur: true, blendFunction: PP.BlendFunction.ADD, intensity: bloom.intensidad ?? 0.6,
      luminanceThreshold: bloom.umbral ?? 1.2, luminanceSmoothing: 0.2, radius: bloom.radio ?? 0.7 });
    fx.attributes |= PP.EffectAttribute.DEPTH;   // mismos atributos que el tono: el orden se respeta y el bloom va antes (en HDR)
    sanearBloom(fx, bloom.tope ?? 256);
  }
  const pasoEfectos = new PP.EffectPass(camara, ...(fx ? [fx, tono] : [tono]));
  composer.addPass(pasoEfectos);
  let efSMAA = null, pasoSMAA = null;
  if (smaa) {
    efSMAA = new PP.SMAAEffect({ preset: nivel >= 3 ? PP.SMAAPreset.HIGH : PP.SMAAPreset.MEDIUM });
    if (media) { efSMAA.inputColorSpace = null; efSMAA.outputColorSpace = SRGBColorSpace; }   // recibe sRGB y lo da por sRGB
    pasoSMAA = new PP.EffectPass(camara, efSMAA);
    composer.addPass(pasoSMAA);
  }
  const estado = { ao: !!n8ao, bloom: !!fx, smaa: !!efSMAA }, existe = { ao: n8ao, bloom: fx, smaa: efSMAA };
  function montar() {
    if (n8ao) n8ao.enabled = estado.ao;
    if (pasoSMAA) pasoSMAA.enabled = estado.smaa;
    const activos = composer.passes.filter((p) => p.enabled);
    activos.forEach((p, i) => { p.renderToScreen = i === activos.length - 1; if ('dithering' in p) p.dithering = p.renderToScreen; });
    const srgb = media && estado.smaa;
    if (srgb !== tono.defines.has('SALIDA_SRGB')) { srgb ? tono.defines.set('SALIDA_SRGB', '1') : tono.defines.delete('SALIDA_SRGB'); tono.setChanged(); }
  }
  montar();
  return {
    composer, n8ao, bloom: fx, smaa: efSMAA, tono,
    render: (dt) => composer.render(dt),
    setSize(w, h, estilo = true) { composer.setSize(w, h, estilo); },
    /** Enciende o apaga 'ao', 'bloom' o 'smaa' en caliente (para el gobernador); false si no se creó. */
    activar(nombre, si) {
      si = !!si;
      if (!existe[nombre]) return false;
      if (estado[nombre] === si) return true;
      estado[nombre] = si;
      // bloom sin recompilar el pase (antes, setEffects y recompile: un parón de compilación en plena animación
      // cada vez que el gobernador lo recortaba o lo reponía): apagado, sigue en el pase con intensidad 0 y sin su
      // desenfoque por mipmaps, que es lo que cuesta
      if (nombre === 'bloom') {
        if (!fx.updateAQF) { fx.updateAQF = fx.update; fx.intensidadAQF = fx.intensity; }
        if (!si) fx.intensidadAQF = fx.intensity;
        fx.update = si ? fx.updateAQF : function () {};
        fx.intensity = si ? fx.intensidadAQF : 0;
      }
      montar();
      return true;
    },
    modoTono(nombre) { tono.defines.set('TONO(c)', TONOS[nombre] || TONOS.agx); tono.setChanged(); },
    get exposicion() { return renderer.toneMappingExposure; },
    set exposicion(v) { renderer.toneMappingExposure = v; },
    liberar() { composer.dispose(); renderer.toneMapping = previo.tm; renderer.toneMappingExposure = previo.ex; }
  };
}

/* ───────────── Pausas, movimiento y aviso de «listo» ───────────── */
/** Llama a alCambiar(visible) cuando el elemento entra o sale de la vista o la pestaña se oculta. */
export function vigilar(elemento, alCambiar, { margen = '120px' } = {}) {
  let enVista = !('IntersectionObserver' in globalThis), visible = null;
  const avisar = () => { const v = enVista && !document.hidden; if (v !== visible) { visible = v; alCambiar(v); } };
  const io = enVista ? null : new IntersectionObserver((e) => { enVista = e[e.length - 1].isIntersecting; avisar(); }, { rootMargin: margen });
  io ? io.observe(elemento) : avisar();
  document.addEventListener('visibilitychange', avisar);
  return { get visible() { return visible; }, dejar() { io?.disconnect(); document.removeEventListener('visibilitychange', avisar); } };
}
const _mq = globalThis.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
export const movimientoReducido = () => !!_mq?.matches;
export function alCambiarMovimiento(cb) {
  const f = (e) => cb(e.matches);
  _mq?.addEventListener('change', f);
  return () => _mq?.removeEventListener('change', f);
}
/** Avisa a la captura de que el fotograma está listo (también desde el respaldo sin WebGL). El aviso
    (window.AQF3D.listoPromesa y el evento 'aqf3d:listo') lo crea assets/3d/importmap.js. */
export const senalarListo = (nombre, estado = {}) => globalThis.AQF3D?.senalarListo?.(nombre, estado);

/* ───────────── Utilidades ───────────── */
/** Compila los programas antes del primer fotograma (en paralelo si hay KHR_parallel_shader_compile). */
export async function compilar(renderer, escena, camara) {
  if (renderer.extensions.has('KHR_parallel_shader_compile')) {   // has() no avisa; compileAsync() sin ella, sí
    try { return await renderer.compileAsync(escena, camara); } catch (e) { /* abajo */ }
  }
  renderer.compile(escena, camara);
}
/** Libera geometrías, materiales y (si texturas) sus texturas de todo lo que cuelga de obj. */
export function liberarObjeto(obj, { texturas = true } = {}) {
  obj.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [].concat(o.material || [])) {
      if (texturas) for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
      m.dispose();
    }
  });
}

/* ───────────── GLSL propio (WebGL2 / GLSL ES 3.00) ───────────── */
export const GLSL = {
  // Hash entero «lowbias32» de Chris Wellons (hash-prospector, dominio público:
  // https://github.com/skeeto/hash-prospector). Sin senos ni fract(): igual en todas las GPU.
  hash: `
uint aqfHash(uint x) { x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; x ^= x >> 16u; return x; }
uint aqfHash(uvec2 v) { return aqfHash(v.x ^ aqfHash(v.y + 0x9e3779b9u)); }
uint aqfHash(uvec3 v) { return aqfHash(v.x ^ aqfHash(v.y ^ aqfHash(v.z + 0x9e3779b9u))); }
float aqfU01(uint h) { return float(h >> 8u) * (1.0 / 16777216.0); }
float azar(float p) { return aqfU01(aqfHash(floatBitsToUint(p))); }
float azar(vec2 p) { return aqfU01(aqfHash(floatBitsToUint(p))); }
float azar(vec3 p) { return aqfU01(aqfHash(floatBitsToUint(p))); }
vec2 azar2(vec2 p) { uint h = aqfHash(floatBitsToUint(p)); return vec2(aqfU01(h), aqfU01(aqfHash(h))); }
vec3 azar3(vec3 p) { uint h = aqfHash(floatBitsToUint(p)), g = aqfHash(h); return vec3(aqfU01(h), aqfU01(g), aqfU01(aqfHash(g))); }
float azarCelda(ivec2 c) { return aqfU01(aqfHash(uvec2(c))); }
float azarCelda(ivec3 c) { return aqfU01(aqfHash(uvec3(c))); }
vec2 aqfQuintica(vec2 f) { return f * f * f * (f * (f * 6.0 - 15.0) + 10.0); }
vec3 aqfQuintica(vec3 f) { return f * f * f * (f * (f * 6.0 - 15.0) + 10.0); }`,
  // Ruido de valor en [0, 1]: valores al azar en la retícula con interpolación quíntica.
  ruidoValor: `
float ruidoValor(vec2 p) {
  vec2 i = floor(p), u = aqfQuintica(p - i); ivec2 c = ivec2(i);
  return mix(mix(azarCelda(c), azarCelda(c + ivec2(1, 0)), u.x), mix(azarCelda(c + ivec2(0, 1)), azarCelda(c + ivec2(1, 1)), u.x), u.y);
}
float ruidoValor(vec3 p) {
  vec3 i = floor(p), u = aqfQuintica(p - i); ivec3 c = ivec3(i);
  float a = mix(azarCelda(c), azarCelda(c + ivec3(1, 0, 0)), u.x), b = mix(azarCelda(c + ivec3(0, 1, 0)), azarCelda(c + ivec3(1, 1, 0)), u.x);
  float d = mix(azarCelda(c + ivec3(0, 0, 1)), azarCelda(c + ivec3(1, 0, 1)), u.x), e = mix(azarCelda(c + ivec3(0, 1, 1)), azarCelda(c + ivec3(1, 1, 1)), u.x);
  return mix(mix(a, b, u.y), mix(d, e, u.y), u.z);
}`,
  // Ruido de gradiente (técnica de Ken Perlin, 1985 y 2002) en ≈[-1, 1]. 2D: gradiente de ángulo al azar;
  // 3D: una de las 12 aristas del cubo elegida con los bits del hash.
  ruidoGradiente: `
vec2 aqfGrad(ivec2 c) { float a = float(aqfHash(uvec2(c)) >> 8u) * (6.2831853 / 16777216.0); return vec2(cos(a), sin(a)); }
vec3 aqfGrad(ivec3 c) { uint h = aqfHash(uvec3(c)); vec3 g = vec3(uvec3(h, h >> 1u, h >> 2u) & 1u) * 2.0 - 1.0; g[int((h >> 3u) % 3u)] = 0.0; return g; }
float aqfGd(ivec3 c, vec3 f, ivec3 o) { return dot(aqfGrad(c + o), f - vec3(o)); }
float ruidoGradiente(vec2 p) {
  vec2 i = floor(p), f = p - i, u = aqfQuintica(f); ivec2 c = ivec2(i);
  float a = dot(aqfGrad(c), f), b = dot(aqfGrad(c + ivec2(1, 0)), f - vec2(1, 0));
  float d = dot(aqfGrad(c + ivec2(0, 1)), f - vec2(0, 1)), e = dot(aqfGrad(c + ivec2(1, 1)), f - vec2(1, 1));
  return 1.4142 * mix(mix(a, b, u.x), mix(d, e, u.x), u.y);
}
float ruidoGradiente(vec3 p) {
  vec3 i = floor(p), f = p - i, u = aqfQuintica(f); ivec3 c = ivec3(i);
  float a = mix(aqfGd(c, f, ivec3(0, 0, 0)), aqfGd(c, f, ivec3(1, 0, 0)), u.x), b = mix(aqfGd(c, f, ivec3(0, 1, 0)), aqfGd(c, f, ivec3(1, 1, 0)), u.x);
  float d = mix(aqfGd(c, f, ivec3(0, 0, 1)), aqfGd(c, f, ivec3(1, 0, 1)), u.x), e = mix(aqfGd(c, f, ivec3(0, 1, 1)), aqfGd(c, f, ivec3(1, 1, 1)), u.x);
  return mix(mix(a, b, u.y), mix(d, e, u.y), u.z);
}`,
  // fbm: octavas de ruido de gradiente (doble frecuencia, mitad de amplitud) giradas entre sí para que no
  // se alineen con la retícula. Resultado ≈[-1, 1]; octavas ≤ 12.
  fbm: `
float fbm(vec2 p, int octavas) {
  float s = 0.0, a = 0.5, n = 0.0;
  for (int i = 0; i < 12; i++) { if (i >= octavas) break; s += a * ruidoGradiente(p); n += a; a *= 0.5; p = mat2(1.7815, 0.9732, -0.9732, 1.7815) * p + 13.7; }
  return s / n;
}
float fbm(vec3 p, int octavas) {
  float s = 0.0, a = 0.5, n = 0.0;
  for (int i = 0; i < 12; i++) { if (i >= octavas) break; s += a * ruidoGradiente(p); n += a; a *= 0.5; p = mat3(1.4239, 1.3648, -0.4804, -1.2032, 1.4912, 0.6704, 0.8036, -0.1856, 1.8549) * p + 7.3; }
  return s / n;
}`,
  // Ruido celular (técnica de Steven Worley, 1996). 2D: (F1, F2, id de la celda más cercana); 3D: (F1, id).
  // Un punto al azar por celda; distancias en unidades de celda.
  celular: `
vec3 celular(vec2 p) {
  vec2 i = floor(p), f = p - i; ivec2 c = ivec2(i); float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 o = ivec2(x, y); uint h = aqfHash(uvec2(c + o));
    vec2 r = vec2(o) + vec2(float(h & 0xffffu), float(h >> 16u)) * (1.0 / 65536.0) - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = aqfU01(aqfHash(h)); } else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d1), sqrt(d2), id);
}
vec2 celular(vec3 p) {
  vec3 i = floor(p), f = p - i; ivec3 c = ivec3(i); float d1 = 9.0, id = 0.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec3 o = ivec3(x, y, z); uint h = aqfHash(uvec3(c + o)), g = aqfHash(h);
    vec3 r = vec3(o) + vec3(aqfU01(h), aqfU01(g), aqfU01(aqfHash(g))) - f; float d = dot(r, r);
    if (d < d1) { d1 = d; id = aqfU01(g ^ 0x5bd1e995u); }
  }
  return vec2(sqrt(d1), id);
}`,
  // Proyección triplanar: tres lecturas (planos YZ, XZ, XY) mezcladas por la normal (nitidez k ≈ 4-8).
  // triplanarNormal suma a la normal geométrica la perturbación de cada mapa de normales (OpenGL).
  triplanar: `
vec3 pesosTriplanar(vec3 n, float k) { vec3 w = pow(abs(n), vec3(k)); return w / (w.x + w.y + w.z); }
vec4 triplanar(sampler2D t, vec3 p, vec3 n, float k) {
  vec3 w = pesosTriplanar(n, k);
  return texture(t, p.zy) * w.x + texture(t, p.xz) * w.y + texture(t, p.xy) * w.z;
}
vec3 triplanarNormal(sampler2D t, vec3 p, vec3 n, float k, float escala) {
  vec3 w = pesosTriplanar(n, k);
  vec2 a = (texture(t, p.zy).xy * 2.0 - 1.0) * escala, b = (texture(t, p.xz).xy * 2.0 - 1.0) * escala, c = (texture(t, p.xy).xy * 2.0 - 1.0) * escala;
  return normalize(n + vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(c.x, c.y, 0.0) * w.z);
}`,
  // Fresnel con la aproximación de Schlick (1994). Agua: f0 = 0.02 (n = 1.333).
  fresnel: `
float fresnelSchlick(float cosT, float f0) { float m = 1.0 - clamp(cosT, 0.0, 1.0), m2 = m * m; return f0 + (1.0 - f0) * m2 * m2 * m; }
vec3 fresnelSchlick(float cosT, vec3 f0) { float m = 1.0 - clamp(cosT, 0.0, 1.0), m2 = m * m; return f0 + (1.0 - f0) * m2 * m2 * m; }`,
  // Especular GGX: distribución de Trowbridge-Reitz/GGX (Walter et al., 2007) con visibilidad de Smith
  // correlada (Heitz, 2014). Radiancia reflejada por unidad de irradiancia, ya multiplicada por NoL.
  ggx: `
float distribucionGGX(float NoH, float a) { float a2 = a * a, d = NoH * NoH * (a2 - 1.0) + 1.0; return a2 / (3.14159265 * d * d); }
float visibilidadGGX(float NoV, float NoL, float a) {
  float a2 = a * a; return 0.5 / max(NoL * sqrt(NoV * NoV * (1.0 - a2) + a2) + NoV * sqrt(NoL * NoL * (1.0 - a2) + a2), 1e-5);
}
vec3 especularGGX(vec3 n, vec3 v, vec3 l, float rugosidad, vec3 f0) {
  vec3 h = normalize(v + l); float NoL = max(dot(n, l), 0.0), NoV = max(dot(n, v), 1e-4), a = max(rugosidad * rugosidad, 0.002);
  return distribucionGGX(max(dot(n, h), 0.0), a) * visibilidadGGX(NoV, NoL, a) * fresnelSchlick(max(dot(v, h), 0.0), f0) * NoL;
}`,
  // Absorción de Beer-Lambert: fracción de luz que sobrevive tras recorrer una distancia (m) en un medio
  // con coeficientes por canal (1/m). Agua clara de piscina, para empezar: vec3(0.35, 0.06, 0.015).
  beer: `
vec3 transmitancia(vec3 absorcion, float distancia) { return exp(-absorcion * max(distancia, 0.0)); }`,
  // Ruido azul (cargarRuidoAzul): 4 canales independientes en [0, 1]. Para que cambie con el tiempo sin
  // perder su reparto se suma la razón áurea por fotograma (secuencia aditiva de baja discrepancia).
  ruidoAzul: `
vec4 ruidoAzul(sampler2D t, vec2 pixel, float fotograma) { return fract(texelFetch(t, ivec2(mod(pixel, 64.0)), 0) + 0.61803398875 * fotograma); }`
};
const DEPENDE = { ruidoValor: ['hash'], ruidoGradiente: ['hash'], fbm: ['ruidoGradiente'], celular: ['hash'], ggx: ['fresnel'] };
/** Junta fragmentos de GLSL con sus dependencias, sin repetir: glsl('fbm', 'ggx'). */
export function glsl(...nombres) {
  const vistos = new Set(), partes = [];
  const anadir = (n) => {
    if (vistos.has(n)) return;
    if (!(n in GLSL)) throw new Error(`nucleo3d: no hay GLSL «${n}»`);
    vistos.add(n); (DEPENDE[n] || []).forEach(anadir); partes.push(GLSL[n]);
  };
  nombres.forEach(anadir);
  return partes.join('\n');
}
