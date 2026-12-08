/* =============================================================================
   agua3d/particulas.js — partículas del agua (código propio): motas en suspensión, burbujas y gotas.
   Cada partícula guarda dónde y cuándo nació y con qué velocidad; el sombreador (VERT_PARTICULA en
   agua3d/glsl.js) calcula dónde está en cada instante: balística con la gravedad de verdad (gotas),
   subida con vaivén (burbujas) o deriva lenta (motas). El resultado solo depende del tiempo: con ?t= las
   capturas son deterministas y la CPU no hace nada fotograma a fotograma (solo escribe las que nacen,
   con un generador xorshift sembrado con el sitio y el momento).
   - Motas: fijas, repartidas en un mosaico de 1,6 alturas de ventana pegado a la página (y lo que se ve
     del agua más allá de los bordes), a una fracción de la profundidad del vaso; brillan cuando las cruza
     un haz (leen la textura de cáusticas).
   - Gotas: la corona y el chorro central de una gota que cae (la de la entrada, un toque) y la
     salpicadura de la pared con el chapoteo del scroll; se pintan alargadas en la dirección en que se
     mueven (1/150 s de exposición), con el cielo en el borde y el destello del sol.
   - Burbujas: el aire que mete la gota; suben a 18-30 cm/s con vaivén y revientan arriba.
   Sin movimiento reducido ni nivel 1 (allí no hay partículas).
   ============================================================================= */
import {
  AddEquation, CustomBlending, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry,
  BufferAttribute, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3, Vector4
} from 'three';
import { GLSL_PAREDES, GLSL_INTRO, VERT_PARTICULA, FRAG_PARTICULA } from './glsl.js';

const G = 9.81;   // m/s²

/** xorshift32 (Marsaglia, 2003) → [0, 1) */
function azar(semilla) {
  let s = (semilla >>> 0) || 0x9e3779b9;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
const sembrar = (t0, x, y) => Math.imul(Math.round(t0 * 1000), 0x9e3779b1) ^ Math.imul(Math.round(x), 73856093) ^ Math.imul(Math.round(y), 19349663);

/** La ola de las orillas: 4 copias iguales (js/main.js, que dibuja el SVG; el GLSL de js/agua.js; el del
    3D en agua3d/glsl.js, y esta). No cambiar una sin las demás. */
function ola(x, t, oleaje, s) {
  return 5 * Math.sin(x * 0.016535 + t * 1.1 + s) + 2.6 * Math.sin(x * 0.041888 - t * 1.7 + s * 2) + oleaje * Math.sin(x * 0.008976 + t * 2.2 + s * 3);
}

/** opciones: { movil, uniformes (compartidos con la vista: uT, uScroll, uOjo, uOjosY, uOjosZ, uTramos,
    uNumTramos, uParedes, uOleaje, uBorde, uRes, uPx, uSolDir, uSolRad, uSolAgua, uSolDesv, uAbs, uLuz, uIntro,
    uIntroOla y,
    con las cáusticas de la malla, uCausTex y uCausDom), conCausticas } */
export function crearParticulas({ movil = false, uniformes, conCausticas = false, motas = true }) {
  const NM = !motas ? 0 : movil ? 110 : 300;   // motas (sin ellas: solo gotas y burbujas)
  const ND = movil ? 200 : 420;       // gotas y burbujas (anillo: la más vieja deja sitio)
  const N = NM + ND;
  const nace = new Float32Array(N * 4), vel = new Float32Array(N * 4), tipo = new Float32Array(N * 4);

  // Motas: x en fracción del ancho (−0,3..1,3), y en fracción del mosaico, z en fracción de la profundidad
  const a = azar(0x51ed2705);
  for (let i = 0; i < NM; i++) {
    const j = i * 4;
    nace[j] = -0.3 + 1.6 * a(); nace[j + 1] = a(); nace[j + 2] = Math.pow(a(), 0.8); nace[j + 3] = -1e9;
    vel[j] = 4 + 10 * a(); vel[j + 1] = 3 + 8 * a(); vel[j + 2] = 0.12 + 0.25 * a(); vel[j + 3] = 1e12;
    tipo[j] = 2; tipo[j + 1] = 1.4 + 2.4 * a() * a(); tipo[j + 2] = a(); tipo[j + 3] = 0.4 + 1.2 * a() * a();
  }
  // Las dinámicas empiezan muertas (vida 0)
  for (let i = NM; i < N; i++) { nace[i * 4 + 3] = -1e9; vel[i * 4 + 3] = 0; }

  const geo = new InstancedBufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geo.setIndex(new BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1));
  const atNace = new InstancedBufferAttribute(nace, 4), atVel = new InstancedBufferAttribute(vel, 4), atTipo = new InstancedBufferAttribute(tipo, 4);
  [atNace, atVel, atTipo].forEach((x) => x.setUsage(DynamicDrawUsage));
  geo.setAttribute('aNace', atNace); geo.setAttribute('aVel', atVel); geo.setAttribute('aTipo', atTipo);
  geo.instanceCount = N;

  const propios = {
    uParticulas: { value: new Vector4(1, G * 1000, 1000, 0) },
    uPartVista: { value: new Vector4(1000, 1, 0, 0) },
    uPartCielo: { value: new Vector3(0.42, 0.56, 0.7) }
  };
  const material = new ShaderMaterial({
    name: 'particulasAQF', defines: conCausticas ? { CAUS_RT: 1 } : {},
    uniforms: Object.assign({}, uniformes, propios),
    vertexShader: GLSL_PAREDES + GLSL_INTRO + VERT_PARTICULA, fragmentShader: FRAG_PARTICULA,
    depthTest: false, depthWrite: false, transparent: true, toneMapped: false,
    side: DoubleSide,   // el cuadrado se construye en píxeles CSS (y hacia abajo): visto «por detrás»
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    blendEquationAlpha: AddEquation, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor
  });
  const malla = new Mesh(geo, material);
  malla.frustumCulled = false;
  malla.renderOrder = 1;

  let sig = 0, S = 1000, sucio = false, nacidas = 0;
  function poner(x, y, z, t0, vx, vy, vz, vida, t, radio, semilla, brillo) {
    const i = NM + sig, j = i * 4;
    sig = (sig + 1) % ND;
    nace[j] = x; nace[j + 1] = y; nace[j + 2] = z; nace[j + 3] = t0;
    vel[j] = vx; vel[j + 1] = vy; vel[j + 2] = vz; vel[j + 3] = vida;
    tipo[j] = t; tipo[j + 1] = radio; tipo[j + 2] = semilla; tipo[j + 3] = brillo;
    sucio = true; nacidas++;
  }
  // Una gota que sale de z0 (px) con vz (px/s) vuelve al agua (z = 0) al cabo de vida(s)
  const vuelo = (vz, z0) => (vz + Math.sqrt(vz * vz + 2 * G * S * Math.max(z0, 0))) / (G * S);

  return {
    malla,
    /** Cada fotograma: S (px por metro), tamaño de la ventana, px del dispositivo por px de la salida y si
        se ven (no con movimiento reducido) */
    actualizar({ s, cssW, cssH, pxSalida, visible }) {
      S = s;
      propios.uParticulas.value.set(1, G * S, 1.6 * cssH, visible ? 1 : 0);
      malla.visible = !!visible;   // movimiento reducido: ni se dibujan
      propios.uPartVista.value.set(cssW, pxSalida, 0, 0);
      if (sucio) { atNace.needsUpdate = true; atVel.needsUpdate = true; atTipo.needsUpdate = true; sucio = false; }
    },
    /** Una gota cae en (x, y) del agua (y de la página) en t0 (s): la corona de gotas, el chorro central
        (las fuertes) y las burbujas del aire que mete. fuerza: la de Agua.gota (0,3 un roce .. 1,5 la entrada). */
    impacto(x, y, fuerza, t0) {
      const f = Math.max(0.3, Math.min(1.6, fuerza || 0.6)), r = azar(sembrar(t0, x, y));
      const mm = S / 1000;
      // Corona: el borde de la cavidad se rompe en dedos (de 6 a 10, a ángulos irregulares), y cada dedo, en
      // gotas que salen hacia fuera y hacia arriba con la velocidad de su dedo: la de la punta, la más grande y
      // rápida; las de detrás, más pequeñas (tamaños de cola larga: muchas pequeñas y pocas grandes)
      const n = Math.round(14 + 22 * f), r0 = (0.012 + 0.012 * f) * S;
      const nd = 6 + Math.floor(r() * 5), base = 2 * Math.PI * r();
      const dedos = [];
      for (let k = 0; k < nd; k++) {
        dedos.push({ th: base + 2 * Math.PI * (k + 0.75 * (r() - 0.5)) / nd, largo: 0.55 + 0.9 * r() * r(), vz: 0.8 + 1.4 * r() });
      }
      for (let i = 0; i < n; i++) {
        const d = dedos[i % nd], orden = Math.floor(i / nd), u1 = r();
        const th = d.th + (r() - 0.5) * 0.12;
        const k = Math.pow(0.8, orden) * (0.85 + 0.3 * u1);       // la punta del dedo, la más rápida
        const vh = (0.25 + 0.8 * d.largo * k) * S * (0.45 + 0.55 * f), vz = d.vz * (0.75 + 0.35 * k) * S * (0.5 + 0.5 * f);
        const z0 = 0.006 * S, ti = t0 + 0.012 + 0.03 * orden + 0.03 * r();
        const c = Math.cos(th), sn = Math.sin(th), ra = r();
        const tam = (0.8 + 3.2 * ra * ra * ra * ra + (orden === 0 ? 1.2 * d.largo : 0)) * mm * (0.5 + 0.5 * f);
        poner(x + c * r0, y + sn * r0, z0, ti, c * vh, sn * vh, vz, vuelo(vz, z0), 0, tam, r(), 1);
      }
      // Dos o tres gotas grandes que se sueltan tarde de los dedos más largos y caen más lejos
      if (f >= 0.6) {
        const ng = f >= 1.1 ? 3 : 2;
        for (let i = 0; i < ng; i++) {
          const d = dedos.reduce((a, b) => (b.largo > a.largo && !b.usado ? b : a), dedos.find((x) => !x.usado) || dedos[0]);
          d.usado = true;
          const vh = (0.5 + 0.5 * d.largo) * S * (0.45 + 0.55 * f), vz = (1.5 + 0.5 * r()) * S * (0.5 + 0.5 * f);
          const z0 = 0.012 * S, c = Math.cos(d.th), sn = Math.sin(d.th);
          poner(x + c * r0, y + sn * r0, z0, t0 + 0.09 + 0.05 * r(), c * vh, sn * vh, vz, vuelo(vz, z0), 0, (3.6 + 1.6 * r()) * mm * (0.5 + 0.5 * f), r(), 1.15);
        }
      }
      // Chorro central (Worthington): sube cuando se cierra la cavidad
      if (f >= 0.8) {
        const nc = f >= 1.3 ? 3 : 2;
        for (let i = 0; i < nc; i++) {
          const vz = (1.7 + 0.5 * r()) * S * Math.sqrt(f) * (1 - 0.18 * i), z0 = 0.02 * S;
          poner(x + (r() - 0.5) * 0.004 * S, y + (r() - 0.5) * 0.004 * S, z0, t0 + 0.16 + 0.05 * i,
            (r() - 0.5) * 0.06 * S, (r() - 0.5) * 0.06 * S, vz, vuelo(vz, z0), 0, (2.6 + 1.4 * r()) * mm * (1 - 0.2 * i), r(), 1.2);
        }
      }
      // Burbujas
      const nb = Math.round(6 + 9 * f);
      for (let i = 0; i < nb; i++) {
        const ang = 2 * Math.PI * r(), rad = Math.sqrt(r()) * 0.035 * f * S;
        const z0 = -(0.04 + 0.22 * r()) * S * (0.6 + 0.4 * f), vz = (0.18 + 0.12 * r()) * S;
        poner(x + Math.cos(ang) * rad, y + Math.sin(ang) * rad, z0, t0 + 0.04 + 0.08 * r(),
          (r() - 0.5) * 0.05 * S, (r() - 0.5) * 0.05 * S, vz, -z0 / vz, 1, (0.8 + 1.8 * r() * r()) * mm, r(), 1);
      }
    },
    /** El agua golpea una pared (chapoteo del scroll) en t0: salpicaduras a lo largo de la orilla visible.
        yPared: y de la pared (página) en la línea de agua; semilla de su ola (< 0, recta); haciaDentro: +1 si
        el agua está por debajo (pared de arriba), −1 si está por encima (la de abajo); fuerza 0..1. */
    pared({ yPared, semilla, haciaDentro, fuerza, t0, x0, x1, oleaje = 0 }) {
      const f = Math.max(0, Math.min(1, Math.abs(fuerza)));
      if (f < 0.08) return;
      const r = azar(sembrar(t0, yPared, 977 * f)), mm = S / 1000;
      // En penachos: donde la ola llega antes a la pared salta un abanico de gotas (unos pocos por pantalla)
      const np = Math.round(4 + 9 * f);
      for (let k = 0; k < np; k++) {
        const xc = x0 + (x1 - x0) * (k + 0.2 + 0.6 * r()) / np, tk = t0 + 0.03 + 0.14 * r();
        const vk = (0.6 + 0.9 * r()) * (0.45 + 0.55 * f), m = 4 + Math.round(8 * f * r());
        for (let i = 0; i < m; i++) {
          const x = xc + (r() - 0.5) * 70;
          const yl = yPared + (semilla < 0 ? 0 : ola(x, t0, oleaje, semilla)) + haciaDentro * (2 + 6 * r());
          const vz = vk * (0.5 + 0.8 * r()) * S, z0 = 0.01 * S, ra = r();
          poner(x, yl, z0, tk + 0.05 * r(), (x - xc) * 2.2 + (r() - 0.5) * 0.12 * S, haciaDentro * (0.1 + 0.45 * r()) * S, vz,
            vuelo(vz, z0), 0, (0.9 + 3.4 * ra * ra) * mm, r(), 0.9);
        }
      }
    },
    /** px por metro (al redimensionar: las que nacen antes del primer fotograma ya salen a su escala) */
    escala(s) { S = s; },
    info() { return { motas: NM, max: ND, nacidas }; },
    liberar() { geo.dispose(); material.dispose(); }
  };
}
