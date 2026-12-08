/* =============================================================================
   agua3d/sim.js — la superficie viva: simulación de la altura del agua en la GPU.
   Ecuación de ondas amortiguada en una rejilla de celdas cuadradas (ping-pong entre dos texturas
   RGBA de media precisión): R = altura h (px), G = velocidad ∂h/∂t (px/s), B, A = pendiente
   (∂h/∂x, ∂h/∂y) de la altura del paso anterior (un subpaso de retraso, 8 ms: no se nota). La vista
   y la malla de cáusticas solo leen la pendiente, con una lectura bilineal.
   - Paso fijo de 1/120 s (Euler simpléctico; Courant ≈ 0,3): el resultado no depende de los fps.
     Con el tiempo congelado (?t=) se reconstruye desde los impulsos guardados y sale siempre igual.
   - El dominio es la ventana con márgenes (más por arriba: por ahí entra la luz que alumbra lo que
     se ve), en px de página. Se desplaza con el scroll por celdas enteras (sin volver a muestrear,
     sin emborronar): las ondas siguen pegadas al contenido, como las gotas del nivel 1.
   - Paredes de los vasos (las orillas): reflejan (condición de Neumann). Bordes del dominio: capa
     esponja que absorbe (la piscina sigue fuera de la ventana).
   - Impulsos: gotas (un anillo de ondas), estelas del puntero (un segmento) y el chapoteo del scroll
     contra las paredes (una línea). Como mucho 8 por subpaso; los que sobran esperan al siguiente.
   Código propio; nada copiado.
   ============================================================================= */
import {
  BufferGeometry, Color, Float32BufferAttribute, HalfFloatType, LinearFilter, Mesh, NoBlending,
  OrthographicCamera, RGBAFormat, Scene, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget
} from 'three';
import { VERT_TRI } from './glsl.js';

export const DT_SIM = 1 / 120;
const MAX_IMP = 8;
const ESPONJA = 10;              // celdas

const FRAG_PASO = `
uniform sampler2D uEstado;
uniform vec2 uTam;           // celdas (nx, ny)
uniform vec2 uDesp;          // desplazamiento del dominio en este paso (celdas enteras)
uniform float uDx;           // px por celda
uniform float uDt;           // s (0: solo desplazar)
uniform float uC2;           // c² (px²/s²)
uniform float uAmort;        // amortiguamiento (1/s)
uniform float uVisc;         // viscosidad de la velocidad (px²/s): se come el ruido de la rejilla
uniform vec4 uVasos[4];      // y de arriba y de abajo de cada vaso (px desde el borde de arriba del dominio)
uniform int uNumVasos;
uniform vec4 uImp[${MAX_IMP}];         // segmento: x0, y0, x1, y1 (px desde el origen del dominio)
uniform vec4 uImpF[${MAX_IMP}];        // altura (px), velocidad (px/s), radio (px), número de onda del anillo (rad/px)
uniform int uNumImp;

vec4 leer(ivec2 c) {
  c += ivec2(uDesp);
  if (c.x < 0 || c.y < 0 || c.x >= int(uTam.x) || c.y >= int(uTam.y)) return vec4(0.0);
  return texelFetch(uEstado, c, 0);
}
bool esAgua(float y) {
  for (int i = 0; i < 4; i++) {
    if (i >= uNumVasos) break;
    if (y >= uVasos[i].x && y < uVasos[i].y) return true;
  }
  return false;
}
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec2 p = (vec2(c) + 0.5) * uDx;
  if (!esAgua(p.y)) { gl_FragColor = vec4(0.0); return; }   // seco: la albardilla
  vec4 s = leer(c);
  float h = s.x, v = s.y;
  // Vecinos; en la pared, el vecino seco vale lo mismo que la celda (la ola se refleja)
  vec4 sl = leer(c + ivec2(-1, 0)), sr = leer(c + ivec2(1, 0));
  vec4 su = esAgua(p.y - uDx) ? leer(c + ivec2(0, -1)) : s;
  vec4 sd = esAgua(p.y + uDx) ? leer(c + ivec2(0, 1)) : s;
  float idx2 = 1.0 / (uDx * uDx);
  float lap = (sl.x + sr.x + su.x + sd.x - 4.0 * h) * idx2;
  float lapV = (sl.y + sr.y + su.y + sd.y - 4.0 * v) * idx2;
  vec2 grad = vec2(sr.x - sl.x, sd.x - su.x) * (0.5 / uDx);
  v += uDt * (uC2 * lap - uAmort * v + uVisc * lapV);
  for (int i = 0; i < ${MAX_IMP}; i++) {
    if (i >= uNumImp) break;
    vec4 seg = uImp[i], f = uImpF[i];
    vec2 ab = seg.zw - seg.xy;
    float ab2 = dot(ab, ab);
    float t = dot(p - seg.xy, ab) / max(ab2, 1e-6);
    // Sin el remate del principio: lo pone el final del tramo anterior (la estela no sale en cuentas)
    if (t < 0.0 && ab2 > 1e-6) continue;
    float r = length(p - seg.xy - min(t, 1.0) * ab);
    float x = r / f.z;
    if (x > 3.2) continue;
    float env = exp(-x * x);
    // Gota: anillos (coseno con envolvente). Estela y chapoteo: perfil de media nula (ondícula de
    // Ricker en la sección): hunde el centro y levanta los lados, sin añadir ni quitar agua.
    float forma = f.w > 0.0 ? cos(f.w * r) * env : (1.0 - 2.0 * x * x) * env;
    h += f.x * forma;
    v += f.y * forma;
  }
  h += uDt * v;
  // Capa esponja en los bordes del dominio
  float b = float(min(min(c.x, int(uTam.x) - 1 - c.x), min(c.y, int(uTam.y) - 1 - c.y)));
  float e = clamp(1.0 - b / ${ESPONJA.toFixed(1)}, 0.0, 1.0);
  float k = 1.0 - 0.16 * e * e;
  gl_FragColor = vec4(h * k, v * k, grad);
}`;

/** opciones: { celdas: número de celdas (≈ 256² escritorio, 128² móvil), maxPasos: subpasos por fotograma }
    Devuelve { medir(cssW, cssH, S), vasos(lista), impulso(i), avanzar(tc, scrollY), dominio(scrollY),
    textura, info(), liberar() }. Impulsos: { tipo: 'gota' | 'estela' | 'linea', x0, y0, x1, y1 (px de
    página), fuerza, t0 (s, en el tiempo continuo del motor) }. */
export function crearSimulacion(renderer, { celdas = 65536, maxPasos = 4, congelado = false, ajustes = {} } = {}) {
  // Ajustes (para afinar desde la URL en las pruebas): fuerza de cada impulso, amortiguamiento (1/s) y
  // viscosidad (en fracción del máximo estable)
  const aj = Object.assign({ gota: 1, estela: 1, linea: 1, amort: 0.2, visc: 0.006, vel: 0.17 }, ajustes);
  const u = {
    uEstado: { value: null }, uTam: { value: new Vector2(1, 1) }, uDesp: { value: new Vector2() },
    uDx: { value: 6 }, uDt: { value: DT_SIM }, uC2: { value: 0 }, uAmort: { value: 0.9 }, uVisc: { value: 0 },
    uVasos: { value: Array.from({ length: 4 }, () => new Vector4()) }, uNumVasos: { value: 0 },
    uImp: { value: Array.from({ length: MAX_IMP }, () => new Vector4()) },
    uImpF: { value: Array.from({ length: MAX_IMP }, () => new Vector4()) }, uNumImp: { value: 0 }
  };
  const mat = new ShaderMaterial({ name: 'simAguaAQF', uniforms: u, vertexShader: VERT_TRI, fragmentShader: FRAG_PASO,
    depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false });
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const malla = new Mesh(geo, mat);
  malla.frustumCulled = false;
  const escena = new Scene();
  escena.add(malla);
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let rtA = null, rtB = null, nx = 1, ny = 1, dx = 6, ox = 0, extArriba = 0, oyIdx = null;
  let S = 1000, tSim = null, vasos = [], pasosHechos = 0, ultimoPasos = 0;
  const pendientes = [];       // impulsos por aplicar (en vivo)
  const historial = [];        // todos los impulsos (con el tiempo congelado, para reconstruir)
  let reconstruir = false, rebobinarA = null;
  // Paso en vivo: 1/120 s; el escalón «simulación» del gobernador lo dobla (Courant ≈ 0,56 < 1/√2, estable)
  let dtVivo = DT_SIM;

  function crearRT() {
    return new WebGLRenderTarget(nx, ny, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, stencilBuffer: false,
      minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false });
  }
  function limpiar() {
    const previo = renderer.getRenderTarget(), cc = renderer.getClearAlpha(), col = renderer.getClearColor(new Color());
    renderer.setClearColor(0x000000, 0);
    for (const rt of [rtA, rtB]) { renderer.setRenderTarget(rt); renderer.clear(true, false, false); }
    renderer.setClearColor(col, cc);
    renderer.setRenderTarget(previo);
  }

  /** Nuevo tamaño de ventana: rejilla de celdas cuadradas con unas `celdas` en total. */
  function medir(cssW, cssH, escalaS) {
    S = escalaS;
    const mx = Math.max(40, 0.05 * cssW);
    extArriba = 0.22 * cssH + 50;
    const extAbajo = 0.06 * cssH + 30;
    const W = cssW + 2 * mx, H = cssH + extArriba + extAbajo;
    dx = Math.sqrt((W * H) / celdas);
    nx = Math.ceil(W / dx); ny = Math.ceil(H / dx);
    ox = -mx;
    rtA?.dispose(); rtB?.dispose();
    rtA = crearRT(); rtB = crearRT();
    limpiar();
    oyIdx = null;
    // Ondas de una piscina a escala: c ≈ 0,17 m/s (calma, como el nivel 1), anillos de ~6 cm. Poco
    // amortiguamiento (0,2/s): en el agua, lo que apaga los anillos es sobre todo que se abren
    const c = aj.vel * S;
    u.uC2.value = c * c;
    u.uDx.value = dx;
    u.uTam.value.set(nx, ny);
    u.uAmort.value = aj.amort;
    u.uVisc.value = aj.visc * dx * dx / DT_SIM;   // estable si ν·dt/dx² < 1/4
    if (congelado) reconstruir = true;
  }

  function vasosEnDominio() {
    const oy = oyIdx * dx, lista = u.uVasos.value;
    let k = 0;
    for (const v of vasos) {
      const a = v.yT - oy, b = v.yB - oy;
      if (b < 0 || a > ny * dx || k >= 4) continue;
      lista[k++].set(a, b, 0, 0);
    }
    u.uNumVasos.value = k;
  }

  const e1120 = () => S / 1120;   // el nivel 1 mide sus gotas en px de su fondo (1120 px/m)
  /** Fuerza del impulso → parámetros del sombreador (altura, velocidad, radio, número de onda). */
  function parametros(imp) {
    const e = e1120(), f = imp.fuerza;
    // (el toque es el gancho de la portada: anillos de 7 cm y un 40 % más hondos que antes, que se ven hasta
    // pasados los 2 s; antes, a los 0,6 s ya se perdían en la red de cáusticas)
    if (imp.tipo === 'gota') {
      const lam = 72 * e;
      return [-10.5 * aj.gota * e * f, 0, 0.8 * lam, 2 * Math.PI / lam];          // cráter (1 cm) con dos o tres anillos
    }
    if (imp.tipo === 'linea') return [1.8 * aj.linea * e * f, 0, 26 * e, 0];      // chapoteo contra la pared
    return [-3.0 * aj.estela * e * f, 0, Math.max(8.5 * e, 2.2 * dx), 0];           // estela del puntero (≥ 2 celdas)
  }

  function paso(dt, desp, imps) {
    u.uEstado.value = rtA.texture;
    u.uDt.value = dt;
    u.uDesp.value.set(0, desp);
    const oy = oyIdx * dx;
    let k = 0;
    for (const imp of imps) {
      if (k >= MAX_IMP) break;
      const pr = parametros(imp);
      u.uImp.value[k].set(imp.x0 - ox, imp.y0 - oy, imp.x1 - ox, imp.y1 - oy);
      u.uImpF.value[k].set(pr[0], pr[1], pr[2], pr[3]);
      k++;
    }
    u.uNumImp.value = k;
    renderer.setRenderTarget(rtB);
    renderer.render(escena, cam);
    const t = rtA; rtA = rtB; rtB = t;
    pasosHechos++;
  }

  /** Avanza hasta el tiempo tc (s, continuo) con el dominio centrado en el scroll actual. */
  function avanzar(tc, sy) {
    if (!rtA) return;
    const nuevo = Math.floor((sy - extArriba) / dx);
    let desp = oyIdx === null ? 0 : nuevo - oyIdx;
    if (oyIdx === null || Math.abs(desp) >= ny) { if (oyIdx !== null) limpiar(); desp = 0; }
    oyIdx = nuevo;
    vasosEnDominio();
    const previo = renderer.getRenderTarget(), autoClear = renderer.autoClear;
    renderer.autoClear = false;
    let n = 0;
    if (congelado) {
      if (reconstruir) {
        reconstruir = false;
        limpiar();
        desp = 0;
        const t0 = historial.reduce((m, i) => Math.min(m, i.t0), tc);
        tSim = Math.max(t0, tc - 6) - DT_SIM * 0.5;
        const cola = historial.filter((i) => i.t0 >= tSim).sort((a, b) => a.t0 - b.t0);
        while (tSim + DT_SIM <= tc + 1e-6 && n < 900) {
          const lote = [];
          while (cola.length && cola[0].t0 < tSim + DT_SIM && lote.length < MAX_IMP) lote.push(cola.shift());
          paso(DT_SIM, desp, lote); desp = 0; tSim += DT_SIM; n++;
        }
      }
    } else {
      if (tSim === null) tSim = tc;
      let tope = maxPasos;
      const dt = dtVivo;
      if (rebobinarA !== null) { tSim = Math.max(rebobinarA - dt * 0.5, tc - 3); rebobinarA = null; tope = Math.round(400 * DT_SIM / dt); }
      if (tc - tSim > tope * dt + 0.05) tSim = tc - tope * dt;   // muy atrás (pestaña oculta, equipo lento): se salta
      pendientes.sort((a, b) => a.t0 - b.t0);
      while (tSim + dt <= tc + 1e-6 && n < tope) {
        const lote = [];
        while (pendientes.length && pendientes[0].t0 < tSim + dt && lote.length < MAX_IMP) lote.push(pendientes.shift());
        paso(dt, desp, lote); desp = 0; tSim += dt; n++;
      }
    }
    if (n === 0 && desp) paso(0, desp, []);   // solo desplazar (scroll sin tiempo: congelado)
    ultimoPasos = n;
    renderer.autoClear = autoClear;
    renderer.setRenderTarget(previo);
  }

  return {
    medir, avanzar,
    /** Compila el programa antes del primer fotograma. */
    /** Sus materiales, para compilarlos antes del primer fotograma (agua3d/motor.js, en paralelo). */
    materiales() { return [mat]; },
    get textura() { return rtA ? rtA.texture : null; },
    /** Dominio en px de la ventana: [x0, y0, ancho, alto]. */
    dominio(sy) { return [ox, (oyIdx ?? Math.floor((sy - extArriba) / dx)) * dx - sy, nx * dx, ny * dx]; },
    vasos(lista) { vasos = lista; },
    impulso(imp) {
      if (congelado) { historial.push(imp); if (historial.length > 400) historial.shift(); reconstruir = true; return; }
      pendientes.push(imp);
      if (pendientes.length > 64) pendientes.splice(0, pendientes.length - 64);
    },
    /** En vivo: vuelve atrás hasta t (s) para reproducir impulsos del pasado (las gotas del nivel 1). */
    rebobinar(t) { if (!congelado) rebobinarA = rebobinarA === null ? t : Math.min(rebobinarA, t); },
    /** Escalón «simulación» del gobernador: subpasos de 1/60 s en vez de 1/120 (la mitad de pases). */
    ponerLigera(si) { dtVivo = si ? 2 * DT_SIM : DT_SIM; },
    info() { return { nx, ny, dx: +dx.toFixed(2), paso: +(dtVivo * 1000).toFixed(1), pasos: pasosHechos, ultimoPasos, pendientes: pendientes.length, historial: historial.length }; },
    /** Solo para las pruebas (?debug): lee la textura (lento) y resume la altura y la pendiente. */
    estadistica() {
      if (!rtA) return null;
      const gl = renderer.getContext(), previo = renderer.getRenderTarget(), px = new Float32Array(nx * ny * 4);
      renderer.setRenderTarget(rtA);
      gl.readPixels(0, 0, nx, ny, gl.RGBA, gl.FLOAT, px);
      renderer.setRenderTarget(previo);
      let hMin = 0, hMax = 0, gMax = 0, e2 = 0;
      for (let i = 0; i < nx * ny; i++) {
        const h = px[i * 4];
        hMin = Math.min(hMin, h); hMax = Math.max(hMax, h); e2 += h * h;
        gMax = Math.max(gMax, Math.hypot(px[i * 4 + 2], px[i * 4 + 3]));
      }
      const r = (v) => +v.toFixed(4);
      return { hMin: r(hMin), hMax: r(hMax), gMax: r(gMax), rms: r(Math.sqrt(e2 / (nx * ny))) };
    },
    liberar() { rtA?.dispose(); rtB?.dispose(); mat.dispose(); geo.dispose(); },
    /** Tras restaurar el contexto WebGL: suelta los RT del contexto perdido sin dispose() (borrarlos en el nuevo
        daba «INVALID_OPERATION: delete: object does not belong to this context»); el próximo tamaño los rehace */
    olvidar() { rtA = null; rtB = null; }
  };
}
