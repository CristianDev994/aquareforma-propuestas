/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · olas.js
   Ondas de la lámina: campo de alturas en la GPU (ping-pong de dos texturas) con la ecuación de onda,
   integrada con Euler semiimplícito (v += c²·∇²h·dt; h += v·dt) y paredes que reflejan (borde con
   gradiente nulo). Canales: R altura (m), G velocidad (m/s), B y A pendiente (dh/dx, dh/dz).
   Resolución por nivel: 64 × 32 (nivel 1), 128 × 64 (2) y 256 × 128 (3), estirada sobre la lámina de la
   piscina que haya (el patrón se estira con el configurador). Impulsos: el chapuzón del flotador, su
   vaivén, el chorro de la cascada y, al cambiar el vaso en el configurador, el chapoteo de las paredes que
   se mueven (cada una empuja el agua como una pala) y el rebose de la desbordante.
   Sin texturas de coma flotante en las que pintar (EXT_color_buffer_float/half_float) devuelve null y el
   agua usa los anillos analíticos de siempre.
   Con el reloj congelado (?t=) o movimiento reducido no avanza sola: se calcula una vez, de forma
   determinista, el estado de los últimos segundos (?chapuzon=s añade el chapuzón de hace s segundos).
   Código propio.
   ========================================================================== */
import * as THREE from 'three';
import { aleatorio } from './base.js';

const MAX_IMP = 24;
const C_ONDA = 0.62;            // m/s: velocidad de las ondas (ondas de gravedad de unos 20-40 cm)
const AMORT = 0.42;             // 1/s: se apagan en unos segundos

// El vaivén largo afecta a todo el diámetro del flotador. Compartimos el espectro
// entre CPU y GPU para hacerlo seguir las pendientes sin leer píxeles de la GPU.
const VAIVEN = [
  // kx, kz (rad/m), amplitud (m), fase inicial
  [2.26, 1.31, 0.0058, 0.74], [-1.22, 3.34, 0.0039, 3.42]
].map(([kx, kz, a, fase]) => ({ kx, kz, a, fase, w: Math.sqrt(9.81 * Math.hypot(kx, kz)) }));
const CRESTAS = VAIVEN.map(({ kx, kz, a, fase, w }) =>
  `k = vec2(${kx}, ${kz}); f = dot(k, p) - ${w} * t + ${fase}; ola += ${a} * vec3(sin(f), k * cos(f));`
).join('\n    ');

export function apoyoAro(v, x, z, t, detalle) {
  v.set(0, 0, 0);
  for (const o of VAIVEN) {
    // La inercia retarda el movimiento y el apoyo lo reparte entre los dos extremos.
    const f = o.kx * x + o.kz * z - o.w * (t - 0.068) + o.fase;
    const a = o.a * (0.35 + 0.65 * detalle);
    v.y += a * Math.sin(f) * 0.78;
    v.x += a * Math.cos(f) * o.kx;
    v.z += a * Math.cos(f) * o.kz;
  }
}

// Las ocho ondas de base.js atraviesan zonas de agua más o menos abrigadas del viento. La fase
// cambia despacio en dos direcciones y la racha se desplaza por el vaso. El relieve, las normales
// y la malla de cáusticas comparten estas coordenadas para que los reflejos sigan a las crestas.
export const GLSL_BRISA = /* glsl */`
  vec2 faseBrisa(vec2 p, float t) {
    return p + 0.155 * sin(vec2(1.43 * p.x + 1.75 * p.y, 1.98 * p.x - 1.12 * p.y) + vec2(-0.74, 0.51) * t)
             + 0.044 * sin(vec2(3.2 * p.x - 4.1 * p.y, 3.8 * p.x + 2.5 * p.y) + vec2(0.65, 1.26) * t);
  }
  vec3 brisa(vec2 p, float t, float fuerza) {
    float racha = 0.85 + 0.32 * sin(1.76 * p.x - 1.08 * p.y - t * 1.02)
                         * cos(0.48 * p.x + 2.34 * p.y + t * 0.55);
    vec3 ola = oleajePiscina(faseBrisa(p, t), t, 1.7 * racha);
    vec2 k; float f;
    ${CRESTAS}
    return ola * (fuerza / 1.7);
  }
`;

export function crearOlas(S) {
  const { renderer, nivel } = S;
  const ext = renderer.extensions;
  const flotante = ext.has('EXT_color_buffer_float') && ext.has('OES_texture_float_linear');
  if (!flotante && !(ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'))) return null;
  const NX = nivel >= 3 ? 256 : nivel >= 2 ? 128 : 64, NZ = NX / 2;
  const opc = {
    type: flotante ? THREE.FloatType : THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
    wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping
  };
  let rtA = new THREE.WebGLRenderTarget(NX, NZ, opc), rtB = new THREE.WebGLRenderTarget(NX, NZ, opc);
  rtA.texture.name = rtB.texture.name = 'olasAQF';

  const imp = Array.from({ length: MAX_IMP }, () => new THREE.Vector4());
  const u = {
    uEstado: { value: null }, uTexel: { value: new THREE.Vector2(1 / NX, 1 / NZ) }, uTam: { value: new THREE.Vector2(8, 4) },
    uDt: { value: 1 / 60 }, uC2: { value: C_ONDA * C_ONDA }, uAmort: { value: 1 }, uImp: { value: imp }, uNImp: { value: 0 },
    uBorrar: { value: 0 }
  };
  const material = new THREE.ShaderMaterial({
    name: 'olasAQF', uniforms: u, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D uEstado; uniform vec2 uTexel, uTam; uniform float uDt, uC2, uAmort, uBorrar;
      uniform vec4 uImp[${MAX_IMP}]; uniform int uNImp;
      varying vec2 vUv;
      void main() {
        vec4 e = texture(uEstado, vUv) * (1.0 - uBorrar);
        float hl = texture(uEstado, vUv - vec2(uTexel.x, 0.0)).r, hr = texture(uEstado, vUv + vec2(uTexel.x, 0.0)).r;
        float hd = texture(uEstado, vUv - vec2(0.0, uTexel.y)).r, hu = texture(uEstado, vUv + vec2(0.0, uTexel.y)).r;
        hl *= 1.0 - uBorrar; hr *= 1.0 - uBorrar; hd *= 1.0 - uBorrar; hu *= 1.0 - uBorrar;
        vec2 dc = uTam * uTexel;                       // tamaño de la celda (m)
        float lap = (hl + hr - 2.0 * e.r) / (dc.x * dc.x) + (hd + hu - 2.0 * e.r) / (dc.y * dc.y);
        float v = (e.g + uC2 * lap * uDt) * uAmort;
        float h = e.r + v * uDt;
        // Impulso de volumen neto nulo: lo que baja en el centro levanta un rodete alrededor.
        // Así la cascada encendida no va vaciando la lámina con cada fotograma.
        for (int i = 0; i < ${MAX_IMP}; i++) {
          if (i >= uNImp) break;
          vec4 im = uImp[i];
          vec2 d = (vUv - im.xy) * uTam;
          if (im.z < 0.0) {
            // La sección del aro desplaza agua tanto hacia el hueco como hacia fuera.
            // Perfil de integral nula a ambos lados de la circunferencia de contacto.
            float r = (length(d) - 0.36) / im.z;
            if (abs(r) < 3.0) h += im.w * (1.0 - 2.0 * r * r) * exp(-r * r)
              * (1.0 + dot(d, vec2(0.35, -0.23)));
          } else {
            float r2 = dot(d, d) / (im.z * im.z);
            if (r2 < 9.0) h += im.w * (1.0 - r2) * exp(-r2);
          }
        }
        h -= h * 0.02 * uDt;                            // sin deriva del nivel medio
        gl_FragColor = vec4(h, v, (hr - hl) / (2.0 * dc.x), (hu - hd) / (2.0 * dc.y));
      }`
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const escena = new THREE.Scene(); escena.add(quad);
  const cam = new THREE.Camera();
  let pendientes = [], nImp = 0, acumulado = 0, pasos = 0;
  const rnd = aleatorio(97);

  function marco() { const m = S.marco; return m && m.L ? m : { x0: -4, x1: 4, z0: -1.4, z1: 2.6, cz: 0.6, L: 8, W: 4 }; }
  /* Impulso en coordenadas del mundo: x, z (m), radio (m), altura (m; negativa = hoyo) */
  function impulso(x, z, radio, altura) {
    const m = marco();
    pendientes.push([(x - m.x0) / (m.x1 - m.x0), (z - m.z0) / (m.z1 - m.z0), radio, altura]);
  }
  function impactoAro(x, z, fuerza) {
    // Radio negativo para la sección anular. En la rejilla gruesa hay que cubrir al menos una celda.
    const m = marco(), ancho = Math.max(0.12, m.L / NX, m.W / NZ);
    impulso(x, z, -ancho, -0.03 * fuerza);
  }
  function paso(dt, borrar) {
    const m = marco();
    u.uTam.value.set(m.x1 - m.x0, m.z1 - m.z0);
    u.uDt.value = dt;
    u.uAmort.value = Math.exp(-AMORT * dt);
    u.uBorrar.value = borrar ? 1 : 0;
    nImp = Math.min(pendientes.length, MAX_IMP);
    for (let i = 0; i < nImp; i++) imp[i].set(...pendientes[i]);
    pendientes = pendientes.slice(nImp);
    u.uNImp.value = nImp;
    u.uEstado.value = rtA.texture;
    renderer.setRenderTarget(rtB);
    renderer.render(escena, cam);
    const t = rtA; rtA = rtB; rtB = t;
    pasos++;
  }
  /* Paso de integración estable para el vaso actual (CFL con margen) */
  function dtFijo() {
    const m = marco(), dx = (m.x1 - m.x0) / NX, dz = (m.z1 - m.z0) / NZ;
    return Math.min(1 / 60, 0.8 / (C_ONDA * Math.sqrt(1 / (dx * dx) + 1 / (dz * dz))));
  }
  /* Fuentes que no dependen de eventos: vaivén del flotador y chorro de la cascada */
  function fuentes(t, dt, R) {
    const m = marco();
    if (S.flotador && S.flotador.visible && !(S.caidaFlot && S.caidaFlot.activa)) {
      // un aro flotando en agua quieta apenas mueve el agua: el vaivén emite ondas muy suaves (a 0,00028 se
      // veían anillos concéntricos sin parar, como si lloviera)
      const p = S.flotador.position;
      impulso(p.x, p.z, 0.32, Math.sin(t * 2 * Math.PI * 1.1) * 0.00006 * dt * 60);
    }
    const vc = S.matCascada ? S.matCascada.uniforms.uOpac.value : 0;
    if (vc > 0.05) {
      // la lámina de la cascada cae a unos 0,6 m de la pared del fondo y mide 1,2 m de ancho
      for (let k = 0; k < 2; k++) impulso(m.x1 - 0.59 + (R() - 0.5) * 0.12, m.cz + (R() - 0.5) * 1.15, 0.05 + R() * 0.04, -0.0035 * vc * (0.5 + R()));
    }
    // llenado: el chorro de la manguera (faenas.js) que cae a la lámina
    const ch = S.chorroLlenado;
    if (ch && ch.fuerza > 0.05) for (let k = 0; k < 2; k++) impulso(ch.x + (R() - 0.5) * 0.05, ch.z + (R() - 0.5) * 0.05, 0.04 + R() * 0.03, -0.0028 * ch.fuerza * (0.5 + R()));
    // desbordante: el agua se acelera hacia el borde que rebosa y lo riza un poco
    const inf = S.actual ? S.actual.inf : 0;
    if (inf > 0.5) impulso(m.x0 + 0.1 + R() * (m.x1 - m.x0 - 0.2), m.z1 - 0.05, 0.06, -0.0009 * inf);
  }
  /* Chapoteo al cambiar el vaso en el configurador: las medidas van hacia su valor en unos 0,6 s y cada
     pared que se mueve empuja el agua como la pala de un canal de olas: la que avanza hacia dentro levanta
     una cresta y la que se retira deja un seno (altura proporcional a lo que se ha movido en el fotograma,
     con tope). Las ondas cruzan el vaso, rebotan y se apagan. Al cambiar la profundidad el agua «respira» en
     el centro, y al pasar a desbordante el agua que se va por el borde deja un seno a lo largo de él. */
  const K_PALA = 0.05, TOPE_PALA = 0.016;
  let previo = null, infPrevio = -1;
  function pala(d, signo, fijo, a, b, enX) {
    const h = Math.max(-TOPE_PALA, Math.min(TOPE_PALA, K_PALA * d * signo));
    if (Math.abs(h) < 0.0003) return;
    const n = Math.max(2, Math.min(5, Math.round((b - a) / 1.2)));
    for (let i = 0; i < n; i++) {
      const s = a + (b - a) * (i + 0.5) / n;
      if (enX) impulso(fijo, s, 0.5, h); else impulso(s, fijo, 0.5, h);
    }
  }
  function vaiven() {
    const m = marco(), a = S.actual || {};
    if (!S.marco || !S.marco.L) return;
    const p = previo;
    previo = { x0: m.x0, x1: m.x1, z0: m.z0, z1: m.z1, D: m.D };
    const inf = +a.inf || 0, rebosa = infPrevio >= 0 && infPrevio < 0.5 && inf >= 0.5;
    infPrevio = inf;
    if (!p) return;
    pala(m.x0 - p.x0, 1, m.x0 + 0.05, m.z0, m.z1, true);
    pala(m.x1 - p.x1, -1, m.x1 - 0.05, m.z0, m.z1, true);
    pala(m.z0 - p.z0, 1, m.z0 + 0.05, m.x0, m.x1, false);
    pala(m.z1 - p.z1, -1, m.z1 - 0.05, m.x0, m.x1, false);
    const dD = m.D - p.D;
    if (Math.abs(dD) > 0.002) impulso((m.x0 + m.x1) / 2, m.cz, Math.min(m.L, m.W) * 0.22, Math.max(-0.012, Math.min(0.012, -0.08 * dD)));
    if (rebosa) for (let i = 0; i < 5; i++) impulso(m.x0 + m.L * (i + 0.5) / 5, m.z1 - 0.08, 0.45, -0.014);
  }
  /* Avance en tiempo real (pasos fijos; como mucho 4 por fotograma) */
  function actualizar(dt, t) {
    const h = dtFijo();
    acumulado = Math.min(acumulado + dt, h * 4);
    let n = 0;
    const previo = renderer.getRenderTarget();
    vaiven();
    while (acumulado >= h) { fuentes(t, h, rnd); paso(h, false); acumulado -= h; n++; }
    renderer.setRenderTarget(previo);   // sin posproceso (nivel 1) el pintado principal va al lienzo
    return n > 0;
  }
  /* Estado determinista de los últimos segundos (reloj congelado, movimiento reducido) */
  function preparar(t, chapuzonHace) {
    const h = dtFijo(), R = aleatorio(53), n = Math.round(2.4 / h), previo = renderer.getRenderTarget();
    pendientes = [];
    let primero = true;
    const centro = chapuzonHace > 0 && S.flotador?.visible ? S.puntoChapuzon(t, new THREE.Vector3()) : null;
    const impacto = Math.max(1, Math.round(chapuzonHace / h)), rebote = Math.round((chapuzonHace - 0.68) / h);
    for (let i = 0; i < n; i++) {
      const ti = t - (n - i) * h;
      if (centro && n - i === impacto) impactoAro(centro.x, centro.z, 1);
      if (centro && n - i === rebote) impactoAro(centro.x, centro.z, 0.3);
      fuentes(ti, h, R);
      paso(h, primero); primero = false;
    }
    renderer.setRenderTarget(previo);
    acumulado = 0;
  }
  function textura() { return rtA.texture; }
  function liberar() { rtA.dispose(); rtB.dispose(); material.dispose(); quad.geometry.dispose(); }
  S.olas = { impulso, impactoAro, actualizar, preparar, textura, liberar, NX, NZ, flotante, get pasos() { return pasos; } };
  return S.olas;
}
