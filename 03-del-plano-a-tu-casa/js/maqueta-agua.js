/* Aquareforma — Propuesta 3 · agua de la piscina (módulo ES que importa js/maqueta.js)

   La lámina es un plano opaco a la altura del agua. Cada píxel traza a mano lo que hay debajo:
   1. Normal de la superficie: suma de ondas con la relación de dispersión de ondas de gravedad y
      capilares (ω² = g·k + σ/ρ·k³), más la turbulencia del llenado (gradiente de ruido).
   2. Refracción de la visual (Snell, 1/1,333) y trazado analítico del vaso de 8 × 4 m: cuatro paredes y
      el fondo inclinado de 1,20 a 1,80 m. Donde choca, gresite con la misma proyección que las paredes de
      verdad (casan en la línea de agua).
   3. Luz en ese punto: el sol refractado, con la sombra de paredes y coronación y cáusticas propias; el
      cielo que entra por la lámina. Absorción de Beer-Lambert en los dos recorridos (sol → punto → lámina)
      y un poco de dispersión del propio agua.
   4. En la lámina: lo de abajo sale × (1 − Fresnel) × 1/n²; el reflejo del cielo (o de la casa, con el
      reflejo plano en escritorio de nivel alto) y el brillo del sol (GGX) los pone la luz física de three.
   5. Menisco en el borde y espuma (uEspuma, uChorro) para el llenado; uNivel, uTurb y uEspuma los mueve
      la coreografía.

   Cáusticas: razón de áreas de los rayos de sol refractados (la idea de «WebGL Water», de Evan Wallace,
   MIT), calculada aquí de forma analítica: con la lámina como suma de ondas, el jacobiano del mapa
   «punto de la lámina → punto del fondo» es I − k·H (H, el hessiano de la altura; k, el recorrido por
   (1 − 1/n)), y la luz que llega es 1/|det J|. Código propio. */
import * as THREE from 'three';
import * as N from 'aqf3d';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { GLSL_MARCO } from './maqueta-materiales.js';

const f3 = (x) => x.toFixed(4);

/** Ondas deterministas (kx, kz, ω, amplitud, fase): longitudes de 0,85 a 0,09 m alrededor de un viento. */
function ondas() {
  let s = 20261207;
  const az = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const lista = [], viento = 0.55;
  for (let i = 0; i < 9; i++) {
    const lambda = 0.85 * Math.pow(0.76, i), k = (2 * Math.PI) / lambda;
    const ang = viento + (az() - 0.5) * 2.4;
    const w = Math.sqrt(9.81 * k + 7.4e-5 * k * k * k);
    const a = (0.026 * Math.pow(0.88, i)) / k;   // pendiente a·k de 0,026 a 0,01
    lista.push([Math.cos(ang) * k, Math.sin(ang) * k, w, a, az() * 2 * Math.PI]);
  }
  return lista;
}

/** datos: { pisc: { PX0, PX1, PZ0, PZ1, D0, D1 }, coronacionY, gresite (uniforme de textura), U (uniformes
    compartidos de maqueta-materiales: uSolDir, uSolCol, uIrrCielo) } */
export function crearAgua({ pisc, coronacionY, vuelo = 0, gresite, U, escalera = null }) {
  const { PX0, PX1, PZ0, PZ1, D0, D1 } = pisc;
  const PEND = (D1 - D0) / (PX1 - PX0);
  const O = ondas();
  const u = {
    uTiempo: { value: 0 }, uNivel: { value: -0.12 }, uTurb: { value: 0 }, uEspuma: { value: 0 },
    uChorro: { value: new THREE.Vector4(PX0 + 0.4, (PZ0 + PZ1) / 2, 0.6, 0) },   // (x, z, radio, fuerza)
    uAnillo: { value: new THREE.Vector4(0, 0, -99, 0) },                        // (x, z, instante de salida, fuerza)
    uCaus: { value: 1 }, uOlaK: { value: 1 },
    uAbs: { value: new THREE.Vector3(0.32, 0.055, 0.022) },                   // absorción (1/m) del agua de piscina
    uReflejo: { value: null }, uReflejoMat: { value: new THREE.Matrix4() }, uReflejoA: { value: 0 },
    uGresite: gresite, uSolDir: U.uSolDir, uSolCol: U.uSolCol, uIrrCielo: U.uIrrCielo,
    uEscalera: { value: 0 }   // 1: la escalera inoxidable está puesta (se trazan sus patas y peldaños)
  };
  // Escalera (js/maqueta-atrezo.js, ESCALERA): patas verticales en (x ± ancho/2, zPared + dentro) desde el pie
  // hasta la lámina y peldaños entre ellas (cajas). Si no hay, el trazado no la mira.
  const E = escalera;
  const GLSL_ESC = !E ? 'float trazarEscalera(vec3 o, vec3 d, inout float t, inout vec3 n) { return 0.0; }' : `
  const vec2 ESC_PATA0 = vec2(${f3(E.x - E.ancho / 2)}, ${f3(E.zPared + E.dentro)}), ESC_PATA1 = vec2(${f3(E.x + E.ancho / 2)}, ${f3(E.zPared + E.dentro)});
  const float ESC_R = ${f3(E.tubo)}, ESC_PIE = ${f3(E.pie - 0.05)};
  const vec3 ESC_P0 = vec3(${f3(E.x - E.ancho / 2 + 0.006)}, 0.0, ${f3(E.zPared + E.dentro - 0.012)}), ESC_P1 = vec3(${f3(E.x + E.ancho / 2 - 0.006)}, 0.0, ${f3(E.zPared + E.dentro - 0.012 + E.huella)});
  const float ESC_Y[3] = float[3](${E.peldanos.map(f3).join(', ')});
  // Pata: cilindro vertical (choque por fuera); devuelve el recorrido o 1e5
  float escPata(vec3 o, vec3 d, vec2 c, out vec3 n) {
    vec2 oc = o.xz - c; float a = dot(d.xz, d.xz), b = dot(oc, d.xz), k = dot(oc, oc) - ESC_R * ESC_R, q = b * b - a * k;
    n = vec3(0.0, 1.0, 0.0);
    if (q < 0.0 || a < 1e-8) return 1e5;
    float t = (-b - sqrt(q)) / a; vec3 p = o + d * t;
    if (t <= 0.0 || p.y < ESC_PIE || p.y > uNivel) return 1e5;
    n = vec3((p.xz - c).x, 0.0, (p.xz - c).y) / ESC_R;
    return t;
  }
  // Peldaño: caja (método de las franjas, Kay y Kajiya 1986)
  float escPeldano(vec3 o, vec3 d, float y, out vec3 n) {
    vec3 lo = vec3(ESC_P0.x, y - 0.009, ESC_P0.z), hi = vec3(ESC_P1.x, y + 0.009, ESC_P1.z), id = 1.0 / d;
    vec3 t0 = (lo - o) * id, t1 = (hi - o) * id, tn = min(t0, t1), tf = max(t0, t1);
    float a = max(max(tn.x, tn.y), tn.z), b = min(min(tf.x, tf.y), tf.z);
    n = a == tn.x ? vec3(-sign(d.x), 0.0, 0.0) : a == tn.y ? vec3(0.0, -sign(d.y), 0.0) : vec3(0.0, 0.0, -sign(d.z));
    return (b >= a && a > 0.0) ? a : 1e5;
  }
  // Si la visual choca antes con la escalera, cambia t y n y devuelve 1
  float trazarEscalera(vec3 o, vec3 d, inout float t, inout vec3 n) {
    if (uEscalera < 0.5) return 0.0;
    float hit = 0.0, s; vec3 m;
    s = escPata(o, d, ESC_PATA0, m); if (s < t) { t = s; n = m; hit = 1.0; }
    s = escPata(o, d, ESC_PATA1, m); if (s < t) { t = s; n = m; hit = 1.0; }
    for (int i = 0; i < 3; i++) { if (ESC_Y[i] > uNivel) continue; s = escPeldano(o, d, ESC_Y[i], m); if (s < t) { t = s; n = m; hit = 1.0; } }
    return hit;
  }`;
  const GLSL = N.glsl('ruidoGradiente') + GLSL_MARCO + `
  uniform float uTiempo, uNivel, uTurb, uEspuma, uCaus, uOlaK, uReflejoA, uEscalera;
  uniform vec3 uSolDir, uSolCol, uIrrCielo, uAbs;
  uniform vec4 uChorro;
  uniform vec4 uAnillo;
  uniform sampler2D uGresite, uReflejo;
  uniform mat4 uReflejoMat;
  varying vec3 vAqfP;
  const float PX0 = ${f3(PX0)}, PX1 = ${f3(PX1)}, PZ0 = ${f3(PZ0)}, PZ1 = ${f3(PZ1)}, D0 = ${f3(D0)}, PEND = ${f3(PEND)};
  const int NOLAS = ${O.length};
  const vec4 OLA[NOLAS] = vec4[NOLAS](${O.map((o) => `vec4(${f3(o[0])}, ${f3(o[1])}, ${f3(o[2])}, ${o[3].toExponential(4)})`).join(', ')});
  const float FASE[NOLAS] = float[NOLAS](${O.map((o) => f3(o[4])).join(', ')});
  // Gradiente (hx, hz) y hessiano (hxx, hxz, hzz) de la altura de la lámina
  void olas(vec2 p, float t, out vec2 g, out vec3 hs) {
    g = vec2(0.0); hs = vec3(0.0);
    for (int i = 0; i < NOLAS; i++) {
      vec4 o = OLA[i];
      float f = dot(o.xy, p) - o.z * t + FASE[i], a = o.w * uOlaK;
      g += a * cos(f) * o.xy;
      hs -= a * sin(f) * vec3(o.x * o.x, o.x * o.y, o.y * o.y);
    }
  }
  // Rizos capilares (λ ≈ 11 y 5 cm): parten el reflejo del sol en muchos destellos pequeños en vez de una mancha;
  // se apagan cuando el píxel ya no los resuelve (fwidth fuera del bucle), para que de lejos no centelleen
  vec2 rizos(vec2 p, float t) {
    float w = length(fwidth(p));
    vec2 g = vec2(0.0);
    const float e = 0.03;
    for (int i = 0; i < 2; i++) {
      float f = i == 0 ? 9.0 : 21.0, a = (i == 0 ? 0.03 : 0.02) * (1.0 - smoothstep(0.12, 0.35, w * f));
      vec3 q = vec3(p * f, t * (i == 0 ? 1.3 : 2.1)) + float(i) * 17.0;
      float n0 = ruidoGradiente(q);
      g += a * vec2(ruidoGradiente(q + vec3(e, 0.0, 0.0)) - n0, ruidoGradiente(q + vec3(0.0, e, 0.0)) - n0) / e;
    }
    return g;
  }
  // Turbulencia del llenado: gradiente de dos octavas de ruido 3D (x, z, tiempo) por diferencias
  vec2 turbulencia(vec2 p, float t) {
    const float e = 0.08;
    vec3 q = vec3(p * 3.1, t * 1.7); float n0 = ruidoGradiente(q);
    vec2 g = vec2(ruidoGradiente(q + vec3(e, 0.0, 0.0)) - n0, ruidoGradiente(q + vec3(0.0, e, 0.0)) - n0) * (3.1 / e);
    q = vec3(p * 7.3, t * 2.9) + 11.0; n0 = ruidoGradiente(q);
    g += 0.5 * vec2(ruidoGradiente(q + vec3(e, 0.0, 0.0)) - n0, ruidoGradiente(q + vec3(0.0, e, 0.0)) - n0) * (7.3 / e);
    return g * 0.01;
  }
  float yFondo(float x) { return -D0 - PEND * (x - PX0); }
  // Distancia (positiva dentro) al borde del vaso en planta
  float dentroVaso(vec2 p) { return min(min(p.x - PX0, PX1 - p.x), min(p.y - PZ0, PZ1 - p.y)); }
  // Choque de un rayo que sale de la lámina con las paredes o el fondo; n: normal hacia dentro del vaso
  float trazarVaso(vec3 o, vec3 d, out vec3 n) {
    float tx = d.x > 0.0 ? (PX1 - o.x) / max(d.x, 1e-5) : (PX0 - o.x) / min(d.x, -1e-5);
    float tz = d.z > 0.0 ? (PZ1 - o.z) / max(d.z, 1e-5) : (PZ0 - o.z) / min(d.z, -1e-5);
    float den = d.y + PEND * d.x;
    float tf = den < -1e-5 ? -(o.y + D0 + PEND * (o.x - PX0)) / den : 1e5;
    float t = min(min(tx, tz), tf);
    n = t == tf ? normalize(vec3(PEND, 1.0, 0.0)) : t == tx ? vec3(-sign(d.x), 0.0, 0.0) : vec3(0.0, 0.0, -sign(d.z));
    return max(t, 0.0);
  }
  ${GLSL_ESC}
  // Radiancia (dentro del agua) que llega a la lámina por la visual refractada
  vec3 bajoAgua(vec3 P, vec3 V, vec3 nW) {
    vec3 T = refract(-V, nW, 1.0 / 1.333), nH;
    float t = trazarVaso(P, T, nH);
    float acero = trazarEscalera(P, T, t, nH);
    vec3 H = P + T * t;
    vec2 uv; vec3 Tg, Bg; marcoEje(H / 0.3, nH, uv, Tg, Bg);
    // (el acero bajo el agua: claro, con el azul del vaso que refleja)
    vec3 alb = acero > 0.5 ? vec3(0.52, 0.64, 0.68) * (0.75 + 0.5 * max(nH.y, 0.0)) : texture(uGresite, uv).rgb;
    // Sol refractado: entra por S0; las paredes (dentro) y la coronación (fuera) lo tapan junto al borde
    vec3 Ts = refract(-uSolDir, vec3(0.0, 1.0, 0.0), 1.0 / 1.333);
    float ds = (uNivel - H.y) / max(-Ts.y, 0.05);
    vec3 S0 = H - Ts * ds;
    vec3 S1 = S0 + uSolDir * ((${f3(coronacionY)} - uNivel) / max(uSolDir.y, 0.05));
    float sol = smoothstep(-0.012, 0.012, min(dentroVaso(S0.xz), dentroVaso(S1.xz) - ${f3(vuelo)}));
    // Cáusticas: 1/|det(I − k·H)| en S0 (razón de áreas de los rayos refractados)
    vec2 g; vec3 hs; olas(S0.xz, uTiempo, g, hs);
    float kf = ds * (1.0 - 1.0 / 1.333);
    float det = (1.0 - kf * hs.x) * (1.0 - kf * hs.z) - kf * kf * hs.y * hs.y;
    float caus = mix(1.0, min(1.0 / max(abs(det), 0.12), 6.0), uCaus);
    vec3 Esol = uSolCol * 0.97 * max(dot(nH, -Ts), 0.0) * exp(-uAbs * ds) * caus * sol;
    // Cielo: irradiancia de arriba, atenuada con la profundidad; las paredes y el fondo junto a ellas, menos
    float prof = uNivel - H.y;
    vec3 Ecie = uIrrCielo * exp(-uAbs * prof * 1.3) * (nH.y > 0.5 ? 0.7 + 0.3 * smoothstep(0.0, 1.0, dentroVaso(H.xz)) : 0.45);
    vec3 L = alb * (1.0 / 3.14159265) * (Esol + Ecie);
    // Recorrido de la visual: absorción y algo de dispersión (el turquesa del propio agua)
    vec3 disp = vec3(0.0035, 0.024, 0.03) * (uIrrCielo + uSolCol * max(uSolDir.y, 0.0) * 0.5) * (1.0 - exp(-t * 0.4));
    return L * exp(-uAbs * t) + disp;
  }`;
  const mat = new THREE.MeshPhysicalMaterial({ color: '#000000', roughness: 0.06, metalness: 0, ior: 1.333, specularIntensity: 1 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vAqfP;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n  vAqfP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = GLSL + '\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
  // Menisco (línea fina junto a la pared) y espuma del llenado; la orilla sobre el fondo inclinado
  float aqfOrilla = (uNivel - yFondo(vAqfP.x)) / PEND;
  float aqfBorde = min(dentroVaso(vAqfP.xz), aqfOrilla), aqfAA = fwidth(aqfBorde);
  float aqfEsp = (1.0 - smoothstep(0.0, 0.02 + aqfAA, aqfBorde)) * 0.3;
  if (uEspuma > 0.0) {
    float n = ruidoGradiente(vec3(vAqfP.xz * 2.3, uTiempo * 0.35)) * 0.6 + ruidoGradiente(vec3(vAqfP.xz * 6.1, uTiempo * 0.8) + 7.0) * 0.4;
    float chorro = uChorro.w * exp(-distance(vAqfP.xz, uChorro.xy) / uChorro.z);
    float k = n + (1.0 - smoothstep(0.0, 0.4, aqfBorde)) * 0.5 + chorro - (1.0 - uEspuma) * 0.9;
    aqfEsp = max(aqfEsp, smoothstep(0.1, 0.55, k) * uEspuma);
  }
  if (aqfOrilla < 0.0) discard;
  diffuseColor.rgb = vec3(0.78) * aqfEsp;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.6, aqfEsp);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  vec2 aqfG; vec3 aqfHs; olas(vAqfP.xz, uTiempo, aqfG, aqfHs);
  if (uTurb > 0.0) aqfG += turbulencia(vAqfP.xz, uTiempo) * uTurb;
  // Anillos de ondas que salen de donde cae el chorro del llenado (λ ≈ 12 cm; se amortiguan en ≈ 1 m)
  if (uChorro.w > 0.0) {
    vec2 aqfDc = vAqfP.xz - uChorro.xy; float aqfR = length(aqfDc) + 1e-4;
    aqfG += sin(aqfR * 52.0 - uTiempo * 9.0) * exp(-aqfR * 1.6) * smoothstep(0.04, 0.18, aqfR) * uChorro.w * 0.12 * aqfDc / aqfR;
  }
  // Un solo anillo al abrir la ficha de la piscina: sale de su punto a ≈ 0,9 m/s y se apaga en 3 s
  { float aqfTa = uTiempo - uAnillo.z;
    if (uAnillo.w > 0.0 && aqfTa > 0.0 && aqfTa < 3.0) {
      vec2 aqfDa = vAqfP.xz - uAnillo.xy; float aqfRa = length(aqfDa) + 1e-4, aqfX = aqfRa - aqfTa * 0.9;
      aqfG += sin(aqfX * 34.0) * exp(-aqfX * aqfX / 0.03) * (1.0 - aqfTa / 3.0) * smoothstep(0.0, 0.25, aqfTa) * uAnillo.w * 0.2 * aqfDa / aqfRa;
    } }
  aqfG += rizos(vAqfP.xz, uTiempo) * uOlaK;
  vec3 aqfNW = normalize(vec3(-aqfG.x, 1.0, -aqfG.y));
  normal = normalize((viewMatrix * vec4(aqfNW, 0.0)).xyz);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { vec3 aqfV = normalize(cameraPosition - vAqfP);
    float aqfF = 0.02 + 0.98 * pow(1.0 - saturate(dot(aqfV, aqfNW)), 5.0);
    totalEmissiveRadiance += bajoAgua(vec3(vAqfP.x, uNivel, vAqfP.z), aqfV, aqfNW) * (1.0 - aqfF) * 0.5625 * (1.0 - aqfEsp); }`)
      // Tope del brillo directo del sol en cada destello: brilla blanco igual, pero el bloom ya no los funde en
      // una mancha (el pico GGX con rugosidad 0,06 pasaba de 1000)
      .replace('#include <aomap_fragment>', '  reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(24.0));\n#include <aomap_fragment>')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
  if (uReflejoA > 0.0) {   // reflejo plano de la casa (escritorio, nivel alto), deformado por las olas
    vec4 aqfQ = uReflejoMat * vec4(vAqfP.x + aqfNW.x * 3.0, uNivel, vAqfP.z + aqfNW.z * 3.0, 1.0);
    vec4 aqfR = texture(uReflejo, clamp(aqfQ.xy / aqfQ.w, vec2(0.002), vec2(0.998)));
    radiance = mix(radiance, radiance * (1.0 - aqfR.a) + aqfR.rgb, uReflejoA);   // alfa premultiplicado
  }`);
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(PX1 - PX0, PZ1 - PZ0).rotateX(-Math.PI / 2), mat);
  mesh.position.set((PX0 + PX1) / 2, -0.12, (PZ0 + PZ1) / 2);
  mesh.receiveShadow = true;
  return { mesh, material: mat, u };
}

/* Reflejo plano con el Reflector de three (MIT) sin meterlo en la escena: se le pide el render a mano antes
   del fotograma, con el agua, el fondo y las lomas ocultos y el lienzo borrado con alfa 0, así que donde no
   hay casa (alfa 0) el agua sigue reflejando el cielo del entorno. Solo se rehace si la cámara o la obra
   cambian; las olas solo deforman la lectura. */
export function crearReflejo({ escala = 0.5 } = {}) {
  // Sin MSAA: las olas deforman el reflejo y esconden los dientes; con MSAA ×4 y DPR 2 el búfer pasaba de 60 MB
  const r = new Reflector(new THREE.PlaneGeometry(1, 1), { textureWidth: 2, textureHeight: 2, clipBias: 0.002, multisample: 0 });
  r.rotation.x = -Math.PI / 2;
  const sesgo = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  let ancho = 2, alto = 2;
  const colorFondo = new THREE.Color();
  return {
    textura: r.getRenderTarget().texture,
    setSize(w, h) { ancho = Math.max(2, Math.round(w * escala)); alto = Math.max(2, Math.round(h * escala)); r.getRenderTarget().setSize(ancho, alto); },
    /** Devuelve false si la cámara está por debajo del agua (no hay reflejo que pintar). */
    actualizar(renderer, escena, camara, y, ocultar, matriz) {
      if (camara.position.y <= y + 0.01) return false;
      r.position.y = y; r.updateMatrixWorld(true);
      const antes = ocultar.map((o) => o.visible);
      ocultar.forEach((o) => { o.visible = false; });
      const alfa = renderer.getClearAlpha();
      renderer.getClearColor(colorFondo);
      renderer.setClearColor(0x000000, 0);   // lo que no es casa queda a (0, 0, 0, 0): alfa premultiplicado
      r.onBeforeRender(renderer, escena, camara);
      renderer.setClearColor(colorFondo, alfa);
      ocultar.forEach((o, i) => { o.visible = antes[i]; });
      const rc = r.getReflectionCamera(camara);
      matriz.copy(sesgo).multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse);
      return true;
    },
    liberar() { r.dispose(); }
  };
}
