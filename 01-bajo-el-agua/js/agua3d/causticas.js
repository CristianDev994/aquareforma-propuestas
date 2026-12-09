/* =============================================================================
   agua3d/causticas.js — cáusticas físicas: la técnica de «WebGL Water» de Evan Wallace (2011,
   licencia MIT), reescrita desde cero para esta piscina. Una malla de la superficie del agua se
   refracta con la luz del sol, se proyecta sobre el fondo en pendiente y las paredes de cada vaso y
   se dibuja con mezcla aditiva en una textura; la intensidad de cada triángulo es la razón entre su
   área en la superficie y su área proyectada (sombreadores en agua3d/glsl.js: VERT_CAUSTICA y
   FRAG_CAUSTICA). Así cada onda (oleaje, ondas finas, gotas, estela) enfoca la luz de verdad: los
   toques crean anillos de luz que viajan por el fondo y suben por las paredes.
   - Textura de media precisión con mipmaps: 1024² en escritorio y 512² en móvil (en número de
     texels; la forma sigue la del dominio). La vista la lee más borrosa cuanto más hondo (el disco
     del sol y la turbidez) y le suma un halo.
   - Dispersión (solo nivel 3): tres pasadas con el índice del rojo, el verde y el azul, cada una en
     su canal (±0,006: el doble de la real, para que se vea el filo de color de las cúspides).
   - El dominio (en px de la ventana) se recalcula en cada fotograma para cubrir lo que se ve del
     fondo de los vasos visibles; su origen va pegado a la página y su tamaño cambia a saltos, así
     los vértices no «nadan» sobre las ondas al hacer scroll.
   ============================================================================= */
import {
  BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, HalfFloatType, LinearFilter,
  LinearMipmapLinearFilter, Mesh, OneFactor, AddEquation, OrthographicCamera, RGBAFormat, Scene,
  ShaderMaterial, Vector4, WebGLRenderTarget, Color
} from 'three';
import { GLSL_ONDAS, GLSL_SIM, GLSL_PAREDES, GLSL_INTRO, VERT_CAUSTICA, FRAG_CAUSTICA } from './glsl.js';

const IOR = 1.333;
const DISP = 0.003;   // ±: la dispersión real del agua entre el rojo y el azul (con el doble salían tintes lila)

/** opciones: { texels (1024² o 512²), vertices (de la malla), aspecto (ancho / alto típico del dominio),
    dispersion, sim (bool), uniformes: objeto con los uniformes compartidos con la vista
    (uOlas, uOndas, uTramos, uNumTramos, uSolDir, uSolDesv, uSimTex, uSimDom, uSimPeso; las paredes
    onduladas: uT, uOleaje, uParedes; la coronación y lo que flota: uSolHz, uBorde, uSombras, uSombrasF,
    uNumSombras; la entrada: uIntro, uIntroOla) } */
export function crearCausticas(renderer, { texels, vertices, aspecto = 1, dispersion = false, sim = false, uniformes }) {
  let rtW = Math.max(64, Math.round(Math.sqrt(texels * aspecto) / 16) * 16);
  let rtH = Math.max(64, Math.round(texels / rtW / 16) * 16);
  const rt = new WebGLRenderTarget(rtW, rtH, {
    type: HalfFloatType, format: RGBAFormat, depthBuffer: false, stencilBuffer: false,
    minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true
  });

  // Malla: rejilla de mx × my vértices en [0, 1]²
  const mx = Math.max(16, Math.round(Math.sqrt(vertices * aspecto)));
  const my = Math.max(16, Math.round(vertices / mx));
  const pos = new Float32Array(mx * my * 3);
  for (let j = 0, k = 0; j < my; j++) for (let i = 0; i < mx; i++, k += 3) { pos[k] = i / (mx - 1); pos[k + 1] = j / (my - 1); }
  const n = (mx - 1) * (my - 1) * 6;
  const idx = mx * my > 65535 ? new Uint32Array(n) : new Uint16Array(n);
  for (let j = 0, k = 0; j < my - 1; j++) for (let i = 0; i < mx - 1; i++) {
    const a = j * mx + i, b = a + 1, c = a + mx, d = c + 1;
    idx[k++] = a; idx[k++] = b; idx[k++] = d; idx[k++] = a; idx[k++] = d; idx[k++] = c;
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setIndex(new BufferAttribute(idx, 1));
  // Malla ligera (escalón «simulación» del gobernador): la misma rejilla saltando un vértice de cada dos
  // en cada eje, con los mismos vértices (¼ de triángulos y de vértices que se transforman). La luz de cada
  // triángulo es su razón de áreas, así que la red de cáusticas sale igual, solo más gruesa.
  const lx = Math.floor((mx - 1) / 2), ly = Math.floor((my - 1) / 2);
  const idxL = mx * my > 65535 ? new Uint32Array(lx * ly * 6) : new Uint16Array(lx * ly * 6);
  for (let j = 0, k = 0; j < ly; j++) for (let i = 0; i < lx; i++) {
    const a = 2 * j * mx + 2 * i, b = a + 2, c = a + 2 * mx, d = c + 2;
    idxL[k++] = a; idxL[k++] = b; idxL[k++] = d; idxL[k++] = a; idxL[k++] = d; idxL[k++] = c;
  }
  const geoL = new BufferGeometry();
  geoL.setAttribute('position', geo.getAttribute('position'));
  geoL.setIndex(new BufferAttribute(idxL, 1));
  let ligera = false;

  const propios = { uDomC: { value: new Vector4(0, 0, 1, 1) }, uAreaTexel: { value: 1 } };
  const defines = sim ? { SIM: 1 } : {};
  // Una pasada blanca y, con dispersión, otras tres (rojo, verde y azul) que la sustituyen; el
  // gobernador puede volver a la blanca en caliente (ponerDispersion)
  const canales = [[IOR, [1, 1, 1, 0]]].concat(dispersion
    ? [[IOR - DISP, [1, 0, 0, 0]], [IOR, [0, 1, 0, 0]], [IOR + DISP, [0, 0, 1, 0]]] : []);
  const escena = new Scene();
  const mallas = [];
  const materiales = canales.map(([ior, canal]) => {
    const m = new ShaderMaterial({
      name: 'causticaAQF', defines,
      uniforms: Object.assign({}, uniformes, propios, { uIor: { value: ior }, uCanal: { value: new Vector4(...canal) } }),
      vertexShader: GLSL_ONDAS + GLSL_SIM + GLSL_PAREDES + GLSL_INTRO + VERT_CAUSTICA, fragmentShader: FRAG_CAUSTICA,
      depthTest: false, depthWrite: false, side: DoubleSide, toneMapped: false,
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
      blendEquationAlpha: AddEquation, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor
    });
    const malla = new Mesh(geo, m);
    malla.frustumCulled = false;
    escena.add(malla);
    mallas.push(malla);
    return m;
  });
  let conDispersion = false;
  function ponerDispersion(si) {
    conDispersion = !!si && mallas.length > 1;
    mallas.forEach((m, i) => { m.visible = conDispersion ? i > 0 : i === 0; });
  }
  ponerDispersion(dispersion);
  function ponerLigera(si) {
    ligera = !!si;
    mallas.forEach((m) => { m.geometry = ligera ? geoL : geo; });
  }
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const negro = new Color(0, 0, 0), guardado = new Color();
  let dom = [0, 0, 1, 1], paso = 1;

  /** Dominio que cubre lo que se ve del fondo de los vasos visibles. vasos: [{ yT, yB, dMax }] (px de
      la ventana y profundidad máxima visible en px); tv: tangente del rayo de vista refractado más
      abierto; desv: [dx, dy] de la luz media por px de profundidad; abre: cuánto más se abre lo que se ve
      del agua por estar por debajo de la página (uBorde / Hef). Devuelve [x0, y0, ancho, alto]. */
  function ajustar(vasos, { cssW, cssH, sy, tv, desv, abre = 0 }) {
    if (!vasos.length) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const v of vasos) {
      // Lo que se ve del fondo: la parte visible del vaso abierta por la refracción de la vista (tv) y
      // llevada al plano de referencia (ref = P − d·desv, d de 0 a D), sin salirse del vaso
      const D = v.dMax, m = 18 + 0.03 * D, ax = abre * cssW / 2, ay = abre * cssH / 2;
      const lx = -D * desv[0], ly = -D * desv[1];
      x0 = Math.min(x0, -D * tv + Math.min(0, lx) - m - ax);
      x1 = Math.max(x1, cssW + D * tv + Math.max(0, lx) + m + ax);
      const a = Math.max(Math.max(v.yT, 0) - D * tv - ay, v.yT - 12), b = Math.min(Math.min(v.yB, cssH) + D * tv + ay, v.yB + 12);
      y0 = Math.min(y0, a + Math.min(0, ly) - m);
      y1 = Math.max(y1, b + Math.max(0, ly) + m);
    }
    // Paso de la malla a saltos (2^(1/8)) y origen pegado a la página: los vértices no se mueven sobre
    // las ondas al hacer scroll (la red de cáusticas no parpadea)
    paso = Math.pow(2, Math.ceil(8 * Math.log2(Math.max((x1 - x0) / (mx - 2), (y1 - y0) / (my - 2), 0.5))) / 8);
    const ox = Math.floor(x0 / paso) * paso, oy = Math.floor((y0 + sy) / paso) * paso - sy;
    dom = [ox, oy, paso * (mx - 1), paso * (my - 1)];
    return dom;
  }

  function render() {
    propios.uDomC.value.set(dom[0], dom[1], dom[2], dom[3]);
    propios.uAreaTexel.value = (dom[2] / rtW) * (dom[3] / rtH);
    const previo = renderer.getRenderTarget(), a = renderer.getClearAlpha(), auto = renderer.autoClear;
    renderer.getClearColor(guardado);
    renderer.setClearColor(negro, 0);
    renderer.setRenderTarget(rt);
    renderer.autoClear = false;
    renderer.clear(true, false, false);
    renderer.render(escena, cam);   // los mipmaps se rehacen al terminar (generateMipmaps)
    renderer.autoClear = auto;
    renderer.setClearColor(guardado, a);
    renderer.setRenderTarget(previo);
  }

  return {
    ajustar, render,
    get textura() { return rt.texture; },
    get dominio() { return dom; },
    /** px de fondo por texel (media de los dos ejes) */
    get pxTexel() { return Math.sqrt((dom[2] / rtW) * (dom[3] / rtH)); },
    ponerDispersion, ponerLigera,
    /** Compila los programas antes del primer fotograma. */
    /** Sus materiales (la pasada blanca y, con dispersión, las tres de color), para compilarlos antes del
        primer fotograma (agua3d/motor.js, en paralelo). */
    materiales() { return materiales.slice(); },
    info() {
      return { rt: rtW + '×' + rtH, malla: ligera ? (lx + 1) + '×' + (ly + 1) + ' (ligera)' : mx + '×' + my, paso: +paso.toFixed(2),
        pasadas: conDispersion ? 3 : 1 };
    },
    liberar() { rt.dispose(); geo.dispose(); geoL.dispose(); materiales.forEach((m) => m.dispose()); }
  };
}
