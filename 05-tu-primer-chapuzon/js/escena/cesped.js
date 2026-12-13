/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · cesped.js
   Césped de jardín mediterráneo: el material del suelo (MeshStandardMaterial de three con el color, la
   textura y la luz inyectados) y, desde el nivel 2 (también en el móvil), matas de hierba de verdad en una franja junto
   al pavimento y al pie del pretil. Lo que delataba «juego barato» era un verde liso y saturado que ocupaba
   un tercio de la pantalla; ahora:
   - Textura CC0 (Grass005, ambientCG) a dos escalas giradas entre sí (0,85 y 2,4 m): no se ve la repetición.
   - Color a varias escalas: manchas de 5-14 m (zonas más secas y pajizas), matas de 1-2 m más oscuras y
     variación de 30-40 cm; lejos de la piscina, el césped cuidado se vuelve prado seco.
   - Franjas de siega que dependen de la vista: la hierba de cada franja se tumba hacia un lado; se ve clara
     cuando se tumba alejándose de la cámara y oscura cuando viene hacia ella (lo que pasa en un césped recién
     cortado). A ras de suelo, más clara y amarilla (se ven los costados de las briznas); a contraluz, el sol
     atraviesa las hojas.
   - Junto al pavimento, la sombra fina de su canto (va 1,5 cm más alto).
   - Obra: alrededor del hueco de la excavación, hierba pisada y manchas de tierra que se mezclan con el
     césped; la tierra de la obra, además, desborda el hueco con un borde irregular (mat.tierraSuelo).
   - Matas (nivel 2 y 3; en el móvil, la mitad y hasta 24 m): 6 hojas curvas por mata (tiras de 4 tramos; la forma es la geometría, sin
     texturas ni recorte por alfa), colocadas en el sombreador a partir del rectángulo del pavimento: siguen al
     configurador sin tocar la CPU. Hoja ancha, como la grama (Stenotaphrum) de los jardines de la costa.
     Toman el color del césped en su raíz, más claras en la punta, y se mecen con el viento.
   Código propio.
   ========================================================================== */
import * as THREE from 'three';
import { GLSL_COMUN, GLSL_FAROLES, GLSL_FOCOS, U_FAROLES, U_FOCOS, aleatorio } from './base.js';
import { RELLENO } from './pbr.js';
import { GLSL_BRISA } from './follaje.js';

/* Color del césped (albedo lineal) y sus variaciones: compartido por el suelo y las matas */
export const GLSL_CESPED = `
uniform vec3 uCesVerde, uCesSeco, uCesOscuro;
vec3 colorCesped(vec2 p, out float lejos) {
  float g1 = ruido(p * 0.07) * 0.62 + ruido(p * 0.21 + 3.1) * 0.38;
  float g2 = ruido(p * 0.55 + 7.7) * 0.7 + ruido(p * 1.3 + 2.9) * 0.3;
  float g3 = ruido(p * 2.6 + 1.3);
  // ronda 5: verde, regado y segado solo en el jardín de la casa (del muro del mar a la linde de detrás de la casa,
  // unos 42 × 42 m con el borde irregular); fuera, prado seco con claros de tierra, como en el verano de la costa
  // (antes, césped segado hasta 40-90 m en todas direcciones, también a los lados del muro)
  vec2 qJ = abs(p - vec2(1.0, -15.0)) - vec2(21.0, 21.0);
  lejos = smoothstep(-2.0, 12.0, length(max(qJ, 0.0)) + min(max(qJ.x, qJ.y), 0.0) + (g1 - 0.5) * 9.0);
  // El agua de riego se retiene de forma desigual. Los corros más secos se abren en manchas
  // pequeñas en vez de dibujar cada octava de ruido por separado.
  float vigor = g1 * 0.36 + g2 * 0.4 + g3 * 0.24;
  float seco = clamp(smoothstep(0.49, 0.76, vigor) * 0.61 + lejos * 0.97, 0.0, 1.0);
  vec3 c = mix(uCesVerde, uCesSeco, seco);
  c = mix(c, vec3(0.2, 0.14, 0.08), lejos * smoothstep(0.55, 0.85, g2 * 0.7 + g3 * 0.3) * 0.55);
  c = mix(c, uCesOscuro, smoothstep(0.49, 0.74, 1.0 - vigor) * 0.67 * (1.0 - lejos));
  // La grama brota más azulada en las zonas húmedas. Entre matas asoman briznas amarillentas.
  c *= mix(vec3(0.78, 0.86, 0.94), vec3(1.22, 1.14, 1.06), g3);
  // las dos parcelas de olivar de los lados (finca.js): tierra de labor con surcos de 0,9 m y algo de hierba seca
  vec2 qA = abs(p - vec2(-55.0, -33.0)) - vec2(19.0, 19.0), qB = abs(p - vec2(50.0, -37.0)) - vec2(20.0, 19.0);
  float dOl = min(max(qA.x, qA.y), max(qB.x, qB.y)) + (g1 - 0.5) * 1.2;
  if (dOl < 1.0) {
    float surco = 0.5 + 0.5 * sin(p.x * 6.98 + sin(p.y * 0.13) * 0.8);
    vec3 tierra = vec3(0.3, 0.22, 0.13) * (0.84 + 0.16 * surco) * (0.9 + 0.2 * g2);
    tierra = mix(tierra, uCesSeco * 0.95, smoothstep(0.55, 0.85, g3) * 0.55);
    c = mix(c, tierra, 1.0 - smoothstep(-0.6, 1.0, dOl));
    lejos = max(lejos, 1.0 - smoothstep(-0.6, 1.0, dOl));
  }
  return c;
}
// franjas de siega de 0,9 m (la segadora va y viene a lo largo de z): la hierba de cada franja se tumba hacia
// +z o hacia −z; vista desde el lado hacia el que se tumba se ve oscura (puntas y sombras), y desde el otro, clara
float franjaSiega(vec2 p, vec2 haciaCam, float lejos) {
  float banda = smoothstep(-0.6, 0.6, sin(p.x * 3.4907 + sin(p.y * 0.21) * 0.6 + sin(p.y * 0.73 + p.x * 0.11) * 0.25)) * 2.0 - 1.0;
  return 1.0 + 0.082 * banda * (-haciaCam.y) * (1.0 - lejos) * (0.6 + 0.4 * ruido(p * vec2(0.05, 0.11) + 9.0));
}
float distRect(vec2 p, vec4 r) {
  vec2 c = (r.xy + r.zw) * 0.5, h = abs(r.zw - r.xy) * 0.5, q = abs(p - c) - h;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
}
`;

export function crearCesped(S, mat) {
  const { U } = S;   // mat: el de materiales.js (aún no está en S)
  S.uViento = S.uViento || { value: 1 };
  const uC = S.uCesped = {
    uHuellas: { value: null },   // contacto y alturas de las copas del fondo, finca.js
    uCesVerde: { value: new THREE.Color(0.145, 0.246, 0.071) },
    uCesSeco: { value: new THREE.Color(0.25, 0.212, 0.088) },     // pajizo
    uCesOscuro: { value: new THREE.Color(0.066, 0.153, 0.057) },
    uPalmeras: { value: new THREE.Vector4(-8.3, 2.0, -9.9, 0.4) },
    uCesCol: { value: RELLENO.col }, uCesNor: { value: RELLENO.nor }, uCesArm: { value: RELLENO.arm }, uCesUsa: { value: 0 }, uCesMedia: { value: 0.2 },
    uCamA: { value: new THREE.Vector4() }, uCamC: { value: new THREE.Vector2() }, uCamOn: { value: 0 },
    // cajas (x0, z0, x1, z1) de los pasos y del camino de grava, con su margen: fuera, el césped no recorre los
    // 13 pasos ni los 10 tramos del camino (jardin.js); antes lo hacía en cada píxel de césped de la pantalla
    uPasosCaja: { value: new THREE.Vector4(1e4, 1e4, -1e4, -1e4) }, uCamCaja: { value: new THREE.Vector4(1e4, 1e4, -1e4, -1e4) },
    uTierraC: { value: RELLENO.col }, uTierraUsa: { value: 0 }, uTierraMedia: { value: 0.13 }, uTierraTono: { value: mat.tierra.color },
    uPav: { value: new THREE.Vector4(-7, -3.2, 5.4, 4) },     // rectángulo del pavimento (x0, z0, x1, z1)
    uPavT: { value: 0 },                                      // 1 si hay pavimento
    uHueco: { value: new THREE.Vector4(0, 0, 0, 0) },         // hueco de la obra en el césped (x0, z0, x1, z1)
    uHuecoT: { value: 0 },                                    // 0..1: cuánto se nota la obra alrededor
    uZBorde: { value: 4 },
    uSol: U.uSol
  };

  /* ---------------------------------------------------------- el suelo */
  const m = mat.cesped;
  const N_PASOS = S.uPasos.uPasosA.value.length;
  m.onBeforeCompile = function (sh) {
    Object.assign(sh.uniforms, uC, S.uPasos, U_FAROLES, U_FOCOS, { uNight: S.U.uNight });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundoS;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundoS = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', ['#include <common>', 'varying vec3 vMundoS;', GLSL_COMUN, GLSL_CESPED, GLSL_FAROLES, GLSL_FOCOS, 'uniform float uNight;',
        'uniform sampler2D uCesCol, uCesNor, uCesArm, uTierraC, uHuellas;',
        'uniform float uCesUsa, uCesMedia, uTierraUsa, uTierraMedia, uHuecoT, uPavT; uniform vec3 uTierraTono, uSol;',
        'uniform vec4 uPav, uHueco, uCamA, uPasosCaja, uCamCaja, uPalmeras; uniform vec2 uCamC; uniform float uCamOn;',
        'uniform vec4 uPasosA[' + N_PASOS + ']; uniform vec2 uPasosB[' + N_PASOS + '];',
        'float lumC(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }'].join('\n'))
      .replace('#include <map_fragment>', ['#include <map_fragment>',
        'vec2 pC = vMundoS.xz;',
        'float pxC = max(length(dFdx(pC)), length(dFdy(pC)));',
        'vec3 vC = normalize(cameraPosition - vMundoS);',
        // mismo convenio que marcoPlanar (base.js): u hacia +x, v hacia −z
        'vec2 pT = vec2(pC.x, -pC.y);',
        'const mat2 GIRO_C = mat2(0.796, 0.605, -0.605, 0.796);',
        // La trama se inclina con la siega. La muestra más amplia mantiene legibles las matas a
        // media distancia y los mipmaps filtran los detalles más finos durante la travesía.
        'float dCamC = distance(cameraPosition, vMundoS), wLejC = smoothstep(7.0, 22.0, dCamC);',
        'vec2 remolino = vec2(ruido(pT * 0.64 + 6.2),ruido(pT * 0.42)) - 0.5;',
        'vec2 uvA = pT / vec2(0.96, 1.24) + remolino * 0.32, uvB = GIRO_C * (pT + remolino * 0.54) / 3.25 + 0.37;',
        'vec3 tA = texture(uCesCol, uvA).rgb, tB = texture(uCesCol, uvB).rgb, aA = texture(uCesArm, uvA).rgb;',
        'float lC3 = lumC(texture(uCesCol, mat2(0.28, -0.96, 0.96, 0.28) * pT / 7.8 + remolino * 0.14).rgb);',
        'float lumDet = mix(lumC(tA) * 0.49 + lumC(tB) * 0.39 + lC3 * 0.12, lumC(tB) * 0.28 + lC3 * 0.72, wLejC);',
        'float detC = mix(1.0, clamp(1.0 + (lumDet / max(uCesMedia, 1e-3) - 1.0) * mix(1.73, 1.98, wLejC), 0.43, 1.8), uCesUsa);',
        'vec3 tAB = mix(tA, tB, 0.7);',
        'vec3 matizC = mix(vec3(1.0), clamp((tAB / max(lumC(tAB), 1e-3)) / vec3(0.677, 1.184, 0.133), vec3(0.76), vec3(1.32)), 0.55 * uCesUsa);',
        'float lejosC; vec3 colC = colorCesped(pC, lejosC) * detC * matizC;',
        // Las briznas tostadas conservan su propio matiz junto a la grama verde.
        'float puntasC = smoothstep(0.02, 0.38, lC3 / max(uCesMedia, 1e-3) - 1.0 + remolino.y * 0.27);',
        'colC *= mix(vec3(1.0), vec3(1.39, 1.075, 0.89), puntasC * uCesUsa * (1.0 - lejosC));',
        'colC *= franjaSiega(pC, normalize(vC.xz + 1e-4), lejosC);',
        // a ras de suelo se ven los costados de las briznas: más claro y amarillo
        'float rasC = pow(1.0 - clamp(vC.y, 0.0, 1.0), 3.0);',
        'colC = mix(colC, colC * vec3(1.2, 1.14, 0.8), rasC * 0.55);',
        // Alcorques: una orla de tierra con trozos de corteza, sombra de contacto junto al tronco
        // y una transición dentada a la hierba. Se desplazan con las palmeras al alargar el vaso.
        'vec2 dPa = pC - uPalmeras.xy, dPb = pC - uPalmeras.zw;',
        'float dPie = min(dot(dPa,dPa), dot(dPb,dPb));',
        'vec2 dOlivo = pC - vec2(-14.5, -3.2);',
        'dPie = min(dPie, 0.53 * dot(dOlivo, dOlivo));',
        'if (dPie < 1.35) {',
        '  float corteza = mix(ruido(pT * vec2(23.0, 41.0)), 0.5, smoothstep(0.008, 0.038, pxC)) * 0.68 + ruido(pT * 9.0) * 0.32;',
        '  float radio = sqrt(dPie) + 0.21 * (corteza - 0.5) + 0.15 * (ruido(pT * 4.0) - 0.5);',
        '  vec3 mantillo = mix(vec3(0.036, 0.021, 0.013), vec3(0.22, 0.13, 0.055), corteza * corteza);',
        '  colC = mix(mantillo, colC, smoothstep(0.53, 0.64, radio));',
        '  colC *= mix(0.24, 1.0, smoothstep(0.17, 0.83, sqrt(dPie)));',
        '}',
        // canto del pavimento: sombra fina junto a él, y la hierba pisada del paso (más corta, clara y pajiza)
        'float dPav = distRect(pC, uPav);',
        'colC *= mix(1.0, mix(0.7, 1.0, smoothstep(0.0, 0.16, dPav)), uPavT);',
        'colC *= mix(vec3(1.0), vec3(1.1, 1.04, 0.8), (1.0 - smoothstep(0.12, 0.7, dPav + (ruido(pC * 3.1) - 0.5) * 0.3)) * uPavT * 0.8);',
        // Sombra suave en la base de las flores y la lavanda, también cuando el
        // dispositivo no dibuja oclusión ambiental. Se adapta al borde del solárium.
        'if (uPavT > 0.5 && uHuecoT < 0.7) {',
        '  vec2 lado = pC - uPav.xy, pretil = pC - uPav.zw;',
        '  float orla = abs(lado.y + 0.58 + 0.22 * sin((lado.x + 0.32) * 3.45));',
        '  float flor = 1.0 - smoothstep(0.06, 0.37, max(orla, abs(lado.x - 1.34) - 1.6));',
        '  float lav = 1.0 - smoothstep(0.35, 0.91, max(abs(pretil.y + 0.77), abs(pretil.x - 5.2) - 3.44));',
        '  colC *= 1.0 - 0.66 * max(flor, lav) * (1.0 - smoothstep(0.05, 0.7, uHuecoT));',
        '}',
        // pasos de piedra encajados: sombra de contacto alrededor de cada piedra
        'if (all(greaterThan(pC, uPasosCaja.xy)) && all(lessThan(pC, uPasosCaja.zw))) { float aoP = 1.0;',
        '  for (int i = 0; i < ' + N_PASOS + '; i++) {',
        '    vec4 a = uPasosA[i]; vec2 d = pC - a.xy;',
        '    if (dot(d, d) > 0.64) continue;',
        '    vec2 l = vec2(dot(d, vec2(a.z, -a.w)), dot(d, vec2(a.w, a.z))) / uPasosB[i];',
        '    float dm = (length(l) - 1.0) * min(uPasosB[i].x, uPasosB[i].y);',
        // solo fuera de la piedra (dentro no se ve el césped: si asomaba, quedaba una mancha oscura sin piedra)
        '    aoP *= mix(1.0, mix(0.62, 1.0, smoothstep(0.0, 0.09, dm)), step(0.0, dm));',
        '  }',
        '  colC *= aoP; }',
        // camino de grava desde la última piedra hasta la terraza de la casa (bézier cuadrática en 10 tramos)
        'if (uCamOn > 0.5 && all(greaterThan(pC, uCamCaja.xy)) && all(lessThan(pC, uCamCaja.zw))) {',
        '  float dCam = 1e3; vec2 pa = uCamA.xy;',
        '  for (int k = 1; k <= 10; k++) {',
        '    float t = float(k) / 10.0; vec2 pb = mix(mix(uCamA.xy, uCamC, t), mix(uCamC, uCamA.zw, t), t);',
        '    vec2 ab = pb - pa, ap = pC - pa; float h = clamp(dot(ap, ab) / dot(ab, ab), 0.0, 1.0);',
        '    dCam = min(dCam, length(ap - ab * h)); pa = pb;',
        '  }',
        '  float guijo = mix(ruido(pC * 17.0), 0.5, smoothstep(0.016, 0.08, pxC));',
        '  float arenilla = mix(ruido(pC * 31.0), 0.5, smoothstep(0.009, 0.044, pxC));',
        '  float bordeG = dCam - 0.54 - 0.14 * (ruido(pC * 2.7) - 0.5) + 0.17 * (guijo - 0.5);',
        '  float aaCam = min(0.14, 0.38 * pxC);',
        '  float grava = 1.0 - smoothstep(-0.09 - aaCam, 0.06 + aaCam, bordeG);',
        '  vec3 cG = mix(vec3(0.27, 0.221, 0.16), vec3(0.5, 0.415, 0.305), guijo);',
        '  cG *= (0.82 + 0.38 * arenilla) * (0.84 + 0.32 * ruido(pC * 4.3 + 2.0));',
        '  cG *= 1.0 - 0.13 * smoothstep(0.12,0.44,dCam);',
        '  colC *= mix(0.84, 1.0, smoothstep(0.0, 0.3, bordeG));',   // la hierba del borde, pisada y más corta
        '  colC = mix(colC, cG, grava);',
        '}',
        // obra: hierba pisada y manchas de tierra alrededor del hueco
        'float tieC = 0.0;',
        'if (uHuecoT > 0.001) {',
        '  float dH = distRect(pC, uHueco) + (ruido(pC * 1.7) - 0.5) * 0.7;',
        '  float banda = (1.0 - smoothstep(0.0, 1.7, dH)) * uHuecoT;',
        '  colC = mix(colC, colC * vec3(1.06, 0.93, 0.68), banda * 0.75);',
        '  tieC = smoothstep(0.5, 0.8, banda * 0.85 + ruido(pC * 4.3 + 5.0) * 0.5 - 0.1);',
        '  vec3 cT = uTierraTono * mix(1.0, clamp(lumC(texture(uTierraC, pT / 1.3).rgb) / max(uTierraMedia, 1e-3), 0.55, 1.5), uTierraUsa);',
        '  colC = mix(colC, cT * 0.92, tieC);',
        '}',
        // fondo de la finca (se ve desde el mar): el césped regado pasa a prado seco antes de su borde (z = -160),
        // con una linde irregular, y el campo sigue con el mismo prado (paisaje.js): sin línea recta
        'float finC = 1.0 - smoothstep(-158.0, -112.0, pC.y + 14.0 * (ruido(pC * 0.035) - 0.5));',
        'colC = mix(colC, vec3(0.23, 0.2, 0.08) * (0.9 + 0.2 * ruido(pC / 9.0)), finC * 0.9);',
        'diffuseColor.rgb = colC;'].join('\n'))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, mix(0.74, 1.0, aA.g), uCesUsa), 0.95, tieC);')
      .replace('#include <normal_fragment_maps>', ['#include <normal_fragment_maps>',
        'if (uCesUsa > 0.0) {',
        '  vec3 nA = texture(uCesNor, uvA, 0.3).xyz * 2.0 - 1.0, nB = texture(uCesNor, uvB, 0.3).xyz * 2.0 - 1.0;',
        '  vec2 incl = (nA.xy * 0.84 + (nB.xy * GIRO_C) * 0.81) * (1.0 - 0.42 * rasC) * (1.0 - tieC * 0.5) * uCesUsa;',
        '  normal = normalize((viewMatrix * vec4(normalize(vec3(incl.x, 1.0, -incl.y)), 0.0)).xyz);',
        '}'].join('\n'))
      .replace('#include <aomap_fragment>', ['{',
        // oclusión de la textura (la hierba se tapa a sí misma) y contraluz: con el sol de frente, las hojas
        // dejan pasar luz verde amarillenta (solo donde da el sol: escala la luz directa, que ya trae su sombra)
        '  float aoC = mix(1.0, aA.r, 0.73 * uCesUsa * (1.0 - tieC));',
        '  reflectedLight.indirectDiffuse *= aoC; reflectedLight.directDiffuse *= mix(1.0, aoC, 0.5);',
        '  float contraC = pow(max(dot(normalize(-vC.xz + 1e-4), normalize(uSol.xz + 1e-4)), 0.0), 3.0) * smoothstep(0.0, 0.12, uSol.y) * (1.0 - 0.55 * uSol.y);',
        '  reflectedLight.directDiffuse *= 1.0 + contraC * (1.0 - tieC) * vec3(0.5, 0.72, 0.22);',
        // brillo de brizna: las hojas, casi verticales y algo cerosas, devuelven el sol en un lóbulo ancho alrededor
        // de su reflejo (más a ras de suelo); escala la luz directa, que ya lleva su sombra
        '  vec3 hC = normalize(vC + normalize(uSol));',
        '  float brilloC = pow(max(hC.y, 0.0), 18.0) * (0.35 + 0.65 * rasC) * smoothstep(0.0, 0.1, uSol.y) * (1.0 - tieC);',
        '  reflectedLight.directDiffuse *= 1.0 + brilloC * vec3(0.85, 0.95, 0.7);',
        // Las huellas solo afectan al fondo. La oclusión permanece junto al pie, la sombra de las
        // copas se desplaza con el sol y entra suavemente fuera de la cobertura del mapa de Three.
        '  if (pC.y < -7.0 && pC.y > -70.0 && abs(pC.x) < 84.0) {',
        '    vec2 uvH = (pC + vec2(84.0, 72.0)) / vec2(168.0, 72.0);',
        '    vec2 solH = uSol.xz / (max(0.66, uSol.y) * vec2(168.0, 72.0));',
        '    float contactoH = textureLod(uHuellas, uvH, 0.0).r;',
        '    float fueraH = 1.0;',
        '    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0',
        '      vec2 bordeH = abs(vDirectionalShadowCoord[0].xy - 0.5);',
        '      fueraH = smoothstep(0.50, 0.55, max(bordeH.x, bordeH.y));',
        '    #endif',
        '    float sueloH = 1.0 - 0.77 * contactoH;',
        '    reflectedLight.indirectDiffuse *= sueloH;',
        '    reflectedLight.directDiffuse *= sueloH;',
        '    if (fueraH > 0.0) {',
        '      float bajoH = max(textureLod(uHuellas, uvH + 0.42 * solH, 0.0).g, textureLod(uHuellas, uvH + solH, 0.0).g);',
        '      float medioH = max(textureLod(uHuellas, uvH + 1.7 * solH, 0.0).b, textureLod(uHuellas, uvH + 2.45 * solH, 0.0).b);',
        '      float altoH = max(textureLod(uHuellas, uvH + 3.2 * solH, 0.0).a, textureLod(uHuellas, uvH + 4.1 * solH, 0.0).a);',
        '      float sombraH = fueraH * max(max(bajoH, medioH), altoH) * (1.0 - uNight);',
        '      reflectedLight.directDiffuse *= 1.0 - 0.93 * sombraH;',
        '      reflectedLight.directSpecular *= 1.0 - sombraH;',
        '    }',
        '  }',
        '}',
        '#include <aomap_fragment>'].join('\n'));
    // faroles sin PointLight y, de noche, la hierba menos saturada (con luz cálida tira a oliva, no a verde vivo)
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>',
      '#include <lights_fragment_end>\n{ vec3 nLC = normalize(inverseTransformDirection(normal, viewMatrix));\n' +
      '  reflectedLight.directDiffuse += (luzFaroles(vMundoS, nLC) + luzFocos(vMundoS, nLC)) * BRDF_Lambert(material.diffuseColor); }')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), 0.35 * uNight);');
  };
  m.customProgramCacheKey = function () { return 'aqf-cesped-14'; };
  m.map = null; m.color.set('#FFFFFF'); m.roughness = 0.92;
  m.needsUpdate = true;

  /* Texturas: las del césped al entrar; la tierra, con la obra */
  S.texturasCesped = function () {
    if (!S.conTexturas) return Promise.resolve();
    return S.pbr.cargar('cesped', !S.calidad.movil && S.nivel >= 3 ? '1k' : '512').then((t) => {
      if (!t) return;
      uC.uCesCol.value = t.map || RELLENO.col; uC.uCesNor.value = t.normalMap || RELLENO.nor; uC.uCesArm.value = t.armMap || RELLENO.arm;
      uC.uCesMedia.value = t.media; uC.uCesUsa.value = t.map ? 1 : 0;
      S.despertar && S.despertar();
    });
  };
  S.texturaTierraCesped = function (t) {
    if (!t || !t.map) return;
    uC.uTierraC.value = t.map; uC.uTierraMedia.value = t.media; uC.uTierraUsa.value = 1;
  };

  /* ---------------------------------------------------------- tierra de la obra con borde irregular
     tierraObra (vaso.js) es un marco que rellena el hueco del césped; obra.js lo agranda uBordeT por fuera y
     en esa franja solo queda tierra a manchas: el borde con el césped deja de ser una línea recta. Comparte
     los uniformes de su textura con mat.tierra (el montón). */
  const uBordeT = S.bordeTierra = { value: 0 };
  mat.tierraSuelo = mat.tierra.clone();
  const previoT = mat.tierra.onBeforeCompile, claveT = mat.tierra.customProgramCacheKey;
  mat.tierraSuelo.onBeforeCompile = function (sh, r) {
    previoT.call(this, sh, r);
    sh.uniforms.uHuecoTierra = uC.uHueco; sh.uniforms.uBordeT = uBordeT;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundoT;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundoT = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', ['#include <common>', 'varying vec3 vMundoT; uniform vec4 uHuecoTierra; uniform float uBordeT;', GLSL_COMUN,
        'float distRectT(vec2 p, vec4 r) { vec2 c = (r.xy + r.zw) * 0.5, h = abs(r.zw - r.xy) * 0.5, q = abs(p - c) - h; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }'].join('\n'))
      .replace('#include <clipping_planes_fragment>', ['#include <clipping_planes_fragment>',
        '{ float dT = distRectT(vMundoT.xz, uHuecoTierra);',
        '  float nT = ruido(vMundoT.xz * 2.1) * 0.65 + ruido(vMundoT.xz * 7.3 + 3.0) * 0.35;',
        '  if (dT > 0.0 && dT > uBordeT * (0.12 + 1.0 * nT * nT)) discard; }'].join('\n'));
  };
  mat.tierraSuelo.customProgramCacheKey = function () { return claveT.call(this) + '|borde'; };

  /* ---------------------------------------------------------- matas (niveles 2 y 3) */
  // ronda 4: también en el nivel 2 y en el móvil (menos matas y hasta menos distancia: en la pantalla pequeña,
  // a más de 20 m ya no se distinguen)
  // (ronda 5: menos matas y hasta menos distancia, ~35 % menos triángulos; donde ya miden 4-6 px no se notaban)
  S.briznas = S.nivel >= 2 ? crearBriznas(S, uC, S.calidad.movil ? 0.38 : S.nivel >= 3 ? 0.8 : 0.55) : null;
  return uC;
}

/* Matas de hierba en franjas: aBanda = (lado, s a lo largo, d hacia fuera 0..1, azar). Lados: 0 el lado −z
   del pavimento, 1 el −x, 2 el +x (solo si hay pavimento), 3 el pie del pretil. La posición sale de uPav en
   el sombreador; dentro del hueco de la obra y sobre las piedras del camino no se dibujan, y junto a la obra
   quedan pisadas (más bajas) hasta que el jardín se rehace. */
function crearBriznas(S, uC, f) {
  const { U, scene } = S;
  const rnd = aleatorio(907);
  // Dos tramos por hoja bastan a esta altura de corte. El presupuesto restante se reparte en
  // más briznas con los pies separados para evitar siluetas de mechones aislados en el prado.
  const pos = [], nor = [], tb = [], idx = [];
  const NB = 6, TR = 2;
  for (let b = 0; b < NB; b++) {
    const ang = (b / NB) * Math.PI * 2 + rnd() * 0.9, incl = 0.31 + rnd() * 0.68, alto = 0.7 + rnd() * 0.48;
    const ox = (rnd() - 0.5) * 1.22, oz = (rnd() - 0.5) * 1.22, ancho = 0.041 + rnd() * 0.019;
    const dx = Math.cos(ang), dz = Math.sin(ang), lx = -dz, lz = dx;   // hacia dónde se dobla y su costado
    const v0 = pos.length / 3;
    for (let k = 0; k <= TR; k++) {
      const t = k / TR, w = ancho * (1 - t * 0.9), curva = incl * t * t;
      const x = ox + dx * curva * alto * 0.7, y = alto * t * (1 - 0.3 * incl * t), z = oz + dz * curva * alto * 0.7;
      pos.push(x - lx * w, y, z - lz * w, x + lx * w, y, z + lz * w);
      nor.push(dx * 0.31, 1, dz * 0.31, dx * 0.31, 1, dz * 0.31);
      tb.push(t, b, t, b);
      if (k < TR) { const a = v0 + k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(tb, 2));
  g.setIndex(idx);
  // instancias: franjas de 0,45 m junto al pavimento (≈ 200 matas/m²) y de 0,35 m al pie del pretil
  const banda = [];
  const add = (lado, n) => { for (let i = 0; i < n; i++) banda.push(lado, rnd(), Math.pow(rnd(), 1.4), rnd()); };
  // 4: al borde de cada piedra del camino (la hierba le muerde el canto); 5: el césped de delante del pavimento,
  // más tupido junto a él (d con potencia 1,4), para que el primer término no sea una alfombra lisa
  const n = (k) => Math.round(k * f);
  add(0, n(2200)); add(1, n(980)); add(2, n(980)); add(3, n(1800)); add(4, n(1700)); add(5, n(10000));
  const LEJ = S.calidad.movil ? ['13.0', '17.0'] : ['19.0', '25.0'];
  g.setAttribute('aBanda', new THREE.InstancedBufferAttribute(new Float32Array(banda), 4));
  g.instanceCount = banda.length / 4;

  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide });
  const NP = S.uPasos.uPasosA.value.length;
  const altoPx = { value: 1 };
  m.onBeforeCompile = function (sh) {
    sh.uniforms.uAltoPx = altoPx;
    Object.assign(sh.uniforms, uC, S.uPasos, { uTime: U.uTime, uViento: S.uViento, uSolCol: U.uSolCol });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', ['#include <common>', GLSL_COMUN, GLSL_CESPED,
        GLSL_BRISA,
        'attribute vec4 aBanda; attribute vec2 aT; uniform vec4 uPav, uHueco, uPalmeras; uniform float uHuecoT, uPavT, uZBorde;',
        'uniform vec4 uPasosA[' + NP + ']; uniform vec2 uPasosB[' + NP + '];',
        'varying vec3 vColB; varying float vTB; uniform float uAltoPx;'].join('\n'))
      .replace('#include <begin_vertex>', ['#include <begin_vertex>',
        'vec2 raiz; float lado = aBanda.x, s = aBanda.y, d = aBanda.z, vivo = 1.0;',
        'if (lado < 0.5) raiz = vec2(mix(uPav.x - 0.45, uPav.z + 0.45, s), uPav.y - 0.03 - d * 0.45);',
        'else if (lado < 1.5) raiz = vec2(uPav.x - 0.03 - d * 0.45, mix(uPav.y, uPav.w - 0.3, s));',
        'else if (lado < 2.5) raiz = vec2(uPav.z + 0.03 + d * 0.45, mix(uPav.y, uPav.w - 0.3, s));',
        'else if (lado < 3.5) { raiz = vec2(mix(-26.0, 26.0, s), uZBorde - 0.03 - d * 0.35); if (uPavT > 0.5 && raiz.x > uPav.x - 0.5 && raiz.x < uPav.z + 0.5) vivo = 0.0; }',
        'else if (lado < 4.5) {',
        '  int iP = int(min(floor(s * ' + NP + '.0), ' + (NP - 1) + '.0)); vec4 a = uPasosA[iP]; vec2 b = uPasosB[iP];',
        '  float an = fract(s * ' + NP + '.0) * 6.2831853; vec2 e = vec2(cos(an), sin(an)) * (b + 0.045 + d * 0.16);',
        '  raiz = a.xy + vec2(a.z * e.x + a.w * e.y, -a.w * e.x + a.z * e.y);',
        '  if (a.y < -900.0) vivo = 0.0;',
        '} else raiz = vec2(mix(uPav.x - 7.0, uPav.z + 2.5, s), uPav.y - 0.5 - d * 7.5);',
        'if (lado < 2.5 && uPavT < 0.5) vivo = 0.0;',
        'vec2 dPa = raiz - uPalmeras.xy, dPb = raiz - uPalmeras.zw;',
        'if (min(dot(dPa,dPa), dot(dPb,dPb)) < 0.32) vivo = 0.0;',
        // Fuera de cámara se saltan las pisadas, el cálculo de color y el viento.
        'vec4 cR = projectionMatrix * viewMatrix * vec4(raiz.x, 0.05, raiz.y, 1.0);',
        'float dCam = distance(cameraPosition.xz, raiz);',
        'if (cR.w < 0.05 || abs(cR.x) > cR.w + 0.3 || abs(cR.y) > cR.w + 0.3 || dCam > ' + LEJ[1] + ') vivo = 0.0;',
        'float pisada = 0.0, h = 0.0, nitidez = 0.0; vColB = vec3(0.0);',
        'if (vivo > 0.0) {',
        // dentro del hueco de la obra no hay hierba; junto a él, pisada
        '  if (uHuecoT > 0.001) { float dH = distRect(raiz, uHueco); if (dH < 0.05) vivo = 0.0; pisada = (1.0 - smoothstep(0.0, 1.5, dH)) * uHuecoT; }',
        '  for (int i = 0; i < ' + NP + '; i++) { vec4 a = uPasosA[i]; vec2 q = raiz - a.xy; if (dot(q, q) > 0.5) continue;',
        '    vec2 l = vec2(dot(q, vec2(a.z, -a.w)), dot(q, vec2(a.w, a.z))) / (uPasosB[i] + 0.04); if (dot(l, l) < 1.0) vivo = 0.0; }',
        '  float corte = lado > 4.5 ? 0.036 + 0.012 * (1.0 - d) : 0.074 * (1.0 - 0.53 * d);',
        '  h = corte * (0.69 + 0.56 * fract(aBanda.w * 7.31)) * (1.0 - 0.75 * pisada) * vivo * (1.0 - smoothstep(' + LEJ[0] + ', ' + LEJ[1] + ', dCam));',
        '  float giro = aBanda.w * 6.2831853, cg = cos(giro), sg = sin(giro);',
        '  transformed = vec3(cg * transformed.x - sg * transformed.z, transformed.y, sg * transformed.x + cg * transformed.z) * h;',
        // El ancho medio de la hoja junto a la raíz es 0,1 h. Si ya no
        // ocupa un píxel, la oscilación de puntas se funde con la postura media.
        '  float anchoPx = 0.05 * h * projectionMatrix[1][1] * uAltoPx / max(cR.w, 0.05);',
        '  nitidez = smoothstep(0.48, 1.55, anchoPx);',
        '  float tt = aT.x * aT.x * h * mix(0.33, brisa(raiz), nitidez);',
        '  float onda = sin(uTime * 3.15 - dot(raiz, rumboBrisa) * 2.3 + aT.y);',
        '  transformed.xz += tt * (rumboBrisa * 0.29 + (rumboBrisa * 0.11 + cruzBrisa * 0.12) * onda * nitidez);',
        '  transformed.y -= tt * 0.04;',
        '  float lejosB; vColB = colorCesped(raiz, lejosB) * (0.9 + 0.31 * fract(aBanda.w * 13.7 + aT.y * 0.37)) * mix(vec3(1.0), vec3(1.06, 0.93, 0.68), pisada);',
        '} else transformed = vec3(0.0);',
        'transformed += vec3(raiz.x, -0.015, raiz.y);',
        'vTB = mix(0.34, aT.x, 0.35 + 0.65 * nitidez);'].join('\n'))
      .replace('#include <beginnormal_vertex>', ['#include <beginnormal_vertex>',
        '{ float giroN = aBanda.w * 6.2831853, cN = cos(giroN), sN = sin(giroN);',
        '  objectNormal = normalize(vec3(cN * objectNormal.x - sN * objectNormal.z, objectNormal.y, sN * objectNormal.x + cN * objectNormal.z)); }'].join('\n'));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vColB; varying float vTB; uniform vec3 uSol, uSolCol;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        // La luz filtrada alcanza las dos caras de la hoja y decae hacia la raíz.
        reflectedLight.indirectDiffuse += BRDF_Lambert(material.diffuseColor) * uSolCol
          * (0.13 + 0.32 * vTB) * max(0.0, uSol.y);`)
      // las dos caras de la hoja con la misma normal (casi vertical): se iluminan como el césped de alrededor
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <map_fragment>', ['#include <map_fragment>',
        // la base de la mata, en su propia sombra; la punta, más clara y algo pajiza
        'diffuseColor.rgb = vColB * mix(0.77, 1.3, vTB) * mix(vec3(1.0), vec3(1.24, 1.08, 0.8), smoothstep(0.48, 1.0, vTB));'].join('\n'));
  };
  m.customProgramCacheKey = function () { return 'aqf-briznas-6'; };
  const malla = new THREE.Mesh(g, m);
  malla.onBeforeRender = (renderer) => {
    altoPx.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height;
  };
  malla.frustumCulled = false;
  malla.receiveShadow = true;
  malla.layers.set(1);   // fuera del reflejo plano (no se vería y costaría)
  scene.add(malla);
  return { malla, instancias: g.instanceCount, triangulos: g.instanceCount * idx.length / 3 };
}
