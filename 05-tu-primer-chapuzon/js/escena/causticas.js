/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · causticas.js
   Cáusticas por malla (niveles 2 y 3). Una rejilla que cubre la lámina se deforma en el sombreador de
   vértices: cada vértice refracta el rayo del sol con la normal del agua (brisa + simulación de olas.js) y
   se coloca donde ese rayo toca el suelo del vaso (el perfil real, con la rampa de playa); el de fragmentos
   escribe la razón entre el área que el triángulo tenía con el agua quieta y la que ocupa ahora, con
   mezcla aditiva. El resultado es la luz que llega al fondo relativa a la del agua en calma (1 = igual;
   las líneas brillantes son los pliegues donde se concentra), y 0 donde no llega luz por la superficie:
   la sombra de la pared del lado del sol sale sola.
   Técnica de «WebGL Water» de Evan Wallace (2011, licencia MIT: https://github.com/evanw/webgl-water):
   malla proyectada y razón de áreas con derivadas de pantalla. Implementación propia: el perfil variable
   del vaso, el dominio con margen para las paredes y la mezcla con la brisa analítica son de esta escena.
   Las paredes se iluminan con el mismo mapa: el punto de la pared se lleva por el rayo de sol (con el agua
   quieta) hasta el suelo virtual de detrás y se lee allí (ver optica.js).
   De noche, con los LED, la misma malla pinta con una luz casi vertical un cuadrado del centro del vaso en
   otra textura (renderFocos): es el «cookie» de los focos de luces.js, que proyectan sobre la sombrilla, el
   pretil y el tronco de la palmera las cáusticas que la luz de la piscina hace al salir por el agua rizada.
   ========================================================================== */
import * as THREE from 'three';
import { GLSL_COMUN, GLSL_PERFIL } from './base.js';
import { GLSL_BRISA } from './olas.js';

export function crearCausticas(S) {
  const { renderer, nivel, U } = S;
  if (nivel < 2 || !S.olas) return null;   // sin texturas flotantes tampoco hay dónde acumular
  const [RX, RZ, GX, GZ] = nivel >= 3 && !S.calidad.movil ? [1024, 512, 256, 128] : [512, 256, 128, 64];
  // La refracción hace que un píxel vea varias líneas del fondo. Al promediar
  // juntos intensidad y desvío, el centro del haz sigue la misma onda que la luz.
  const rt = new THREE.WebGLRenderTarget(RX, RZ, {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter
  });
  rt.texture.name = 'causticasAQF';
  // cookie de los focos LED (de noche): cuadrado, con tope más bajo para que no deslumbre
  const LADO = nivel >= 3 && !S.calidad.movil ? 512 : 256;
  const rtFocos = new THREE.WebGLRenderTarget(LADO, LADO, {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter
  });
  rtFocos.texture.name = 'causticasFocosAQF';
  // que exista desde el principio: los focos la llevan siempre puesta, también de día
  { const previo = renderer.getRenderTarget(); renderer.setRenderTarget(rtFocos); renderer.clear(true, false, false); renderer.setRenderTarget(previo); }
  // rejilla (u, v) en 0..1
  const pos = new Float32Array((GX + 1) * (GZ + 1) * 3), idx = [];
  for (let j = 0, k = 0; j <= GZ; j++) for (let i = 0; i <= GX; i++, k += 3) { pos[k] = i / GX; pos[k + 1] = j / GZ; }
  for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) {
    const a = j * (GX + 1) + i, b = a + 1, c = a + GX + 1, d = c + 1;
    idx.push(a, b, c, c, b, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const u = {
    uOlas: { value: null }, uHayOlas: { value: 0 }, uPisc: { value: new THREE.Vector4() }, uProf: { value: new THREE.Vector4() },
    uLuz: { value: new THREE.Vector3(0, 1, 0) }, uTime: U.uTime, uBrisa: { value: 2.6 }, uDom: { value: new THREE.Vector4() },
    uTope: { value: 40 }, uDesvio: { value: 1 }
  };
  const material = new THREE.ShaderMaterial({
    name: 'causticasAQF', uniforms: u, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: /* glsl */`
      uniform sampler2D uOlas; uniform float uHayOlas, uTime, uBrisa;
      uniform vec4 uPisc, uProf, uDom; uniform vec3 uLuz;
      varying vec3 vViejo, vNuevo;
      ${GLSL_COMUN}
      ${GLSL_BRISA}
      ${GLSL_PERFIL}
      // punto del suelo (más allá de las paredes, el suelo virtual con la profundidad del borde)
      vec3 alSuelo(vec3 P, vec3 d) {
        float sy = max(-d.y, 0.05);
        float t = (P.y + profundidadG(clamp(P.x, uPisc.x, uPisc.y), uProf.xyz)) / sy;
        for (int i = 0; i < 3; i++) {
          vec3 X = P + d * t;
          t = (P.y + profundidadG(clamp(X.x, uPisc.x, uPisc.y), uProf.xyz)) / sy;
        }
        return P + d * t;
      }
      // Rizos cortos (11-16 cm) de la brisa: con A·k ≈ 0,2 su foco cae a 30-40 cm, la profundidad de la playa
      // (las ondas largas no enfocan con tan poca agua y la rampa salía lisa). Tres trenes de ondas capilares
      // (ω² = g·k + σ/ρ·k³: unos 20 rad/s) con la amplitud modulada por ruido y la fase algo deformada, para que
      // la red no salga regular. Solo donde hay poca agua: en lo hondo desenfocarían las cáusticas de siempre.
      vec2 rizoCorto(vec2 p, float t) {
        vec2 q = p + 0.18 * vec2(ruido(p * 0.9), ruido(p * 0.9 + 5.3));
        vec2 d1 = vec2(0.94, 0.34), d2 = vec2(-0.5, 0.87), d3 = vec2(0.17, -0.98);
        vec2 g = d1 * 0.2 * cos(dot(q, d1) * 57.0 - t * 21.0) * (0.55 + 0.45 * ruido(p * 1.3 + t * 0.15));
        g += d2 * 0.17 * cos(dot(q, d2) * 45.0 - t * 18.5 + 1.7) * (0.55 + 0.45 * ruido(p * 1.1 + 3.7 - t * 0.12));
        g += d3 * 0.15 * cos(dot(q, d3) * 39.0 - t * 17.0 + 4.1) * (0.55 + 0.45 * ruido(p * 0.8 + 8.1 + t * 0.1));
        return g;
      }
      void main() {
        vec2 uv = position.xy;
        vec2 p = vec2(mix(uPisc.x, uPisc.y, uv.x), mix(uPisc.z, uPisc.w, uv.y));
        vec3 ola = brisa(p, uTime, uBrisa);
        vec2 g = ola.yz;
        if (uHayOlas > 0.5) {
          vec4 dinamica = textureLod(uOlas, uv, 0.0);
          g += dinamica.ba;
          ola.x += dinamica.r;
        }
        if (uProf.z > 0.001) {
          float dP = profundidadG(clamp(p.x, uPisc.x, uPisc.y), uProf.xyz);
          g += rizoCorto(p, uTime) * (1.0 - smoothstep(0.3, 0.8, dP)) * (0.5 + 0.5 * uBrisa / 2.6);
        }
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 P = vec3(p.x, uProf.w + ola.x, p.y);
        vNuevo = alSuelo(P, refract(-uLuz, n, 0.75));
        vViejo = alSuelo(P, refract(-uLuz, vec3(0.0, 1.0, 0.0), 0.75));
        gl_Position = vec4((vNuevo.xz - uDom.xy) * uDom.zw * 2.0 - 1.0, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uTope, uDesvio;
      varying vec3 vViejo, vNuevo;
      void main() {
        float a0 = length(cross(dFdx(vViejo), dFdy(vViejo)));
        float a1 = length(cross(dFdx(vNuevo), dFdy(vNuevo)));
        // El mapa diurno acumula también cuánto ha desviado la ola cada
        // haz, ponderado por su luz. El de los focos sigue en gris RGB.
        float intensidad = min(a0 / max(a1, 1e-12), uTope);
        vec2 desvio = mix(vec2(1.0), vViejo.xz - vNuevo.xz, uDesvio);
        gl_FragColor = vec4(vec3(1.0, desvio) * intensidad, 1.0);
      }`
  });
  const malla = new THREE.Mesh(geo, material);
  malla.frustumCulled = false;
  const escena = new THREE.Scene(); escena.add(malla);
  const cam = new THREE.Camera();
  const colorPrevio = new THREE.Color();
  const dom = new THREE.Vector4();
  let activo = true;

  function pintar(destino) {
    const m = S.marco;
    u.uDesvio.value = destino === rt ? 1 : 0;
    u.uPisc.value.set(m.x0, m.x1, m.z0, m.z1);
    u.uProf.value.set(m.L, m.D, S.actual.playa, m.nivelAgua);
    u.uOlas.value = S.olas ? S.olas.textura() : null;
    u.uHayOlas.value = S.olas ? 1 : 0;
    u.uBrisa.value = 2.35 * (0.35 + 0.65 * U.uDetalle.value);
    const rtPrevio = renderer.getRenderTarget(), alfaPrevio = renderer.getClearAlpha();
    renderer.getClearColor(colorPrevio);
    renderer.setRenderTarget(destino);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    renderer.render(escena, cam);
    renderer.setRenderTarget(rtPrevio);
    renderer.setClearColor(colorPrevio, alfaPrevio);
  }
  /* Pinta el mapa del fotograma. Devuelve false si no hay sol que refractar (noche, sol bajo). */
  function render() {
    const m = S.marco, sol = U.uSol.value;
    if (!activo || !m || !m.L || sol.y < 0.06) return false;
    // margen: lo que se desplaza el rayo refractado al bajar hasta el fondo (luz para las paredes)
    const sinT = Math.sqrt(Math.max(0, 1 - sol.y * sol.y)) * 0.75, tanT = sinT / Math.sqrt(1 - sinT * sinT);
    const margen = Math.min(2.6, m.D * tanT + 0.25);
    dom.set(m.x0 - margen, m.z0 - margen, 1 / (m.x1 - m.x0 + 2 * margen), 1 / (m.z1 - m.z0 + 2 * margen));
    u.uDom.value.copy(dom);
    u.uLuz.value.copy(sol);
    u.uTope.value = 40;
    pintar(rt);
    return true;
  }
  /* Cookie de los focos LED: luz casi vertical (algo ladeada, para que el dibujo no salga simétrico) sobre
     un cuadrado del centro del vaso; el tope bajo evita puntos que deslumbren en la sombrilla */
  const LUZ_FOCOS = new THREE.Vector3(0.1, 1, 0.06).normalize();
  function renderFocos() {
    const m = S.marco;
    if (!activo || !m || !m.L) return false;
    const lado = Math.min(m.L, m.W) * 0.9, cx = (m.x0 + m.x1) / 2;
    u.uDom.value.set(cx - lado / 2, m.cz - lado / 2, 1 / lado, 1 / lado);
    u.uLuz.value.copy(LUZ_FOCOS);
    u.uTope.value = 2.6;   // picos recortados: sobre la sombrilla y el pretil, un velo ondulante y no líneas duras
    pintar(rtFocos);
    return true;
  }
  S.causticas = {
    render, renderFocos, textura: rt.texture, texturaFocos: rtFocos.texture, dominio: dom, RX, RZ, GX, GZ,
    get activo() { return activo; }, set activo(v) { activo = !!v; },
    liberar() { rt.dispose(); rtFocos.dispose(); geo.dispose(); material.dispose(); }
  };
  return S.causticas;
}
