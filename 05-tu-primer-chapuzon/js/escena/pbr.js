/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · pbr.js
   Materiales PBR con texturas CC0 de assets/3d/texturas (Poly Haven y ambientCG; ver CREDITOS.md),
   cargadas con cargarMaterial() del núcleo: color, normal y ARM (oclusión, rugosidad, metal).
   - Proyección planar en el mundo (marcoPlanar, base.js): no dependen de las coordenadas UV de cada malla
     (piezas instanciadas, suelos con hueco que cambian con el configurador, cajas escaladas). Las piezas
     instanciadas (coronación) desplazan la textura por pieza y varían un poco el tono: cada piedra es otra.
   - Tinte: con «tinte» = 1 la textura solo aporta su variación de luminancia (dividida por su media) y el
     color es el de la paleta de la propuesta (coronación, pavimento, cal); con 0 se usa su color.
   - Hasta que llegan (o si fallan, o con file://) se pintan con el color plano de siempre, sin errores ni
     recompilar: las texturas de relleno son de 1 × 1 y uPUsa = 0.
   - Peso por fases: lo que se ve al entrar se carga al empezar; lo de la obra (tierra, gunita), al acercarse
     a la sección de la obra. Móvil y nivel 1: 512; escritorio: 1k en lo que se ve grande.
   Código propio.
   ========================================================================== */
import * as THREE from 'three';
import * as N from 'aqf3d';
import { GLSL_FAROLES, GLSL_FOCOS, GLSL_PERFIL, U_FAROLES, U_FOCOS } from './base.js';

function pixel(r, g, b, a, srgb) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, THREE.RGBAFormat);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}
export const RELLENO = { col: pixel(255, 255, 255, 255, true), nor: pixel(128, 128, 255, 255, false), arm: pixel(255, 255, 0, 255, false) };

/* Ronda 4: luminancias medias de los juegos que usa la escena, medidas una vez con luminanciaMedia (a 1440, nivel 3;
   la de 512 y la de 1k difieren en menos de 0,002): así no se calculan en el hilo principal al llegar cada textura
   (14-24 ms por textura en pleno scroll). Un juego que no esté aquí se mide como antes. */
const MEDIAS = {
  'gresite-mosaico': 0.380, 'revoco-blanco': 0.6468, cesped: 0.1887, 'corteza-palmera': 0.280, travertino: 0.6049,
  'madera-tecnica': 0.1098, 'caliza-pavimento': 0.4848, 'lona-tecnica': 0.5165, 'corteza-olivo': 0.0936,
  'hormigon-proyectado': 0.4478, 'tierra-talud': 0.0842, tierra: 0.1104, 'acero-oxidado': 0.0558
};
/* Luminancia media (lineal) de una textura de color ya cargada: para que la variación sea ±, no un oscurecido.
   Ronda 4: la imagen se descodifica antes fuera del hilo principal (HTMLImageElement.decode); drawImage la
   descodificaba en el acto: 24 ms en pleno scroll a 1440 cuando llegaban las texturas de la obra */
async function luminanciaMedia(tex) {
  try {
    const img0 = tex && tex.image;
    if (!img0 || !img0.width) return 0.5;
    if (typeof img0.decode === 'function') await img0.decode().catch(() => {});
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img0, 0, 0, 16, 16);
    const d = x.getImageData(0, 0, 16, 16).data, lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]);
    return Math.max(0.02, s / 256);
  } catch (e) { return 0.5; }
}

/* Inyección en un MeshStandard/PhysicalMaterial (encadena el onBeforeCompile que ya tuviera). */
export function inyectarPlanar(material, { clave, tam = 1, tinte = 1, contraste = 1, normal = 1, rug = [0.5, 1], ao = 1, aoLiso = 1, porPieza = 0, triplanar = false }) {
  const u = {
    uPCol: { value: RELLENO.col }, uPNor: { value: RELLENO.nor }, uPArm: { value: RELLENO.arm }, uPUsa: { value: 0 },
    uPEsc: { value: 1 / tam }, uPMedia: { value: 0.5 }, uPTinte: { value: tinte }, uPNormal: { value: normal },
    uPRug: { value: new THREE.Vector2(rug[0], rug[1]) }, uPAo: { value: ao }, uPAoLiso: { value: aoLiso }, uPPieza: { value: porPieza }, uPContraste: { value: contraste }
  };
  const previo = material.onBeforeCompile, clavePrevia = material.customProgramCacheKey;
  material.onBeforeCompile = function (sh, r) {
    if (previo && previo !== THREE.Material.prototype.onBeforeCompile) previo.call(this, sh, r);
    Object.assign(sh.uniforms, u, U_FAROLES, U_FOCOS);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPosP; varying vec3 vNorP; varying vec2 vDespP;')
      .replace('#include <worldpos_vertex>', [
        '#include <worldpos_vertex>',
        '{ vec4 wP = vec4(transformed, 1.0); vDespP = vec2(0.0);',
        '#ifdef USE_INSTANCING',
        '  wP = instanceMatrix * wP;',
        '  vDespP = fract(vec2(float(gl_InstanceID) * 0.618034, float(gl_InstanceID) * 0.381966 + 0.27)) * 9.0;',
        '#endif',
        // normal en el mundo con la matriz de normales (la inversa traspuesta, que three ya aplica en transformedNormal,
        // también a las instancias). Con mat3(modelMatrix), una escala no uniforme la torcía: el montón de tierra, que
        // crece aplastado, salía con un flanco negro (normal hacia el suelo) y el otro quemado.
        '  vPosP = (modelMatrix * wP).xyz; vNorP = normalize(inverseTransformDirection(transformedNormal, viewMatrix)); }'
      ].join('\n'));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', [
        '#include <common>',
        'varying vec3 vPosP; varying vec3 vNorP; varying vec2 vDespP;',
        'uniform sampler2D uPCol, uPNor, uPArm; uniform float uPUsa, uPEsc, uPMedia, uPTinte, uPNormal, uPAo, uPAoLiso, uPPieza, uPContraste; uniform vec2 uPRug;',
        GLSL_PERFIL, GLSL_FAROLES, GLSL_FOCOS
      ].join('\n'))
      .replace('#include <map_fragment>', [
        '#include <map_fragment>',
        'vec3 nGP = normalize(vNorP);',
        '#ifdef DOUBLE_SIDED',
        'nGP *= gl_FrontFacing ? 1.0 : -1.0;',
        '#endif',
        'vec3 tGP, bGP; marcoPlanar(nGP, tGP, bGP);',
        ...(triplanar ? [
          // (la proyección triplanar es la técnica de Ryan Geiss, «Generating Complex Procedural Terrains Using the
          // GPU», GPU Gems 3, 2007: técnica publicada, código propio)
          // triplanar (ronda 4, el talud): tres proyecciones por los ejes mezcladas por pesos. Con el relieve del
          // talud, el marco planar giraba con la normal de cada punto y la textura salía en remolinos y espigas
          // ronda 5: los pesos, con la normal de la cara (derivadas de la posición), no con la del vértice: en el
          // talud, las normales suavizadas de los anillos no seguían los cortes verticales y la proyección elegida
          // estiraba la textura en bandas (escalera); la luz sigue usando la suave
          'vec3 nCaraP = cross(dFdx(vPosP), dFdy(vPosP)); nCaraP = dot(nCaraP, nCaraP) > 1e-14 ? normalize(nCaraP) : nGP;',
          'vec3 wTP = pow(abs(nCaraP), vec3(4.0)); wTP /= max(wTP.x + wTP.y + wTP.z, 1e-4);',
          'vec2 uXP = vPosP.zy * uPEsc + vDespP * uPPieza, uYP = vPosP.xz * uPEsc + 0.37 + vDespP * uPPieza, uZP = vPosP.xy * uPEsc + 0.71 + vDespP * uPPieza;',
          'vec3 cP = texture(uPCol, uXP).rgb * wTP.x + texture(uPCol, uYP).rgb * wTP.y + texture(uPCol, uZP).rgb * wTP.z;',
          'vec3 aP = texture(uPArm, uXP).rgb * wTP.x + texture(uPArm, uYP).rgb * wTP.y + texture(uPArm, uZP).rgb * wTP.z;',
          'vec3 nXP = texture(uPNor, uXP).xyz * 2.0 - 1.0, nYP = texture(uPNor, uYP).xyz * 2.0 - 1.0, nZP = texture(uPNor, uZP).xyz * 2.0 - 1.0;',
          // el relieve de cada proyección en el mundo (sus ejes de uv son la tangente y la bitangente), con los mismos pesos
          'vec3 dNP = (vec3(0.0, nXP.y, nXP.x) * wTP.x + vec3(nYP.x, 0.0, nYP.y) * wTP.y + vec3(nZP.x, nZP.y, 0.0) * wTP.z) * uPNormal;'
        ] : [
          'vec2 uvP = vec2(dot(vPosP, tGP), dot(vPosP, bGP)) * uPEsc + vDespP * uPPieza;',
          'vec3 cP = texture(uPCol, uvP).rgb; vec3 nPm = texture(uPNor, uvP, 0.3).xyz * 2.0 - 1.0; vec3 aP = texture(uPArm, uvP).rgb;'
        ]),
        'float lumP = dot(cP, vec3(0.2126, 0.7152, 0.0722)) / max(uPMedia, 1e-3);',
        'vec3 detP = mix(cP / max(uPMedia, 1e-3), vec3(clamp(1.0 + (lumP - 1.0) * uPContraste, 0.55, 1.5)), uPTinte);',
        'diffuseColor.rgb *= mix(vec3(1.0), detP, uPUsa) * (1.0 + (fract(vDespP.x * 3.7) - 0.5) * 0.09 * uPPieza);'
      ].join('\n'))
      .replace('#include <roughnessmap_fragment>', [
        '#include <roughnessmap_fragment>',
        'roughnessFactor = mix(roughnessFactor, mix(uPRug.x, uPRug.y, aP.g), uPUsa);',
        // Al promediar pendientes, la normal del mipmap se acorta. La varianza
        // perdida ensancha el brillo de la piedra sin borrar la veta del color.
        ...(triplanar ? [] : [
          'float varP = clamp((1.0 - dot(nPm, nPm)) * uPNormal * uPNormal, 0.0, 0.25);',
          'roughnessFactor = sqrt(min(1.0, roughnessFactor * roughnessFactor + 0.32 * varP * uPUsa));'
        ])
      ].join('\n'))
      .replace('#include <normal_fragment_maps>', [
        '#include <normal_fragment_maps>',
        // ronda 6: el relieve entra con el fundido (antes, de golpe al pasar uPUsa de 0,5: un salto de sombreado a
        // mitad de los 0,8 s con que se funden la lona y la madera al llegar con la escena ya a la vista)
        'if (uPUsa > 0.0) {',
        triplanar ? '  vec3 nwP = normalize(nGP + dNP * uPUsa);' : '  vec3 nwP = normalize((tGP * nPm.x + bGP * nPm.y) * uPNormal * uPUsa + nGP * nPm.z);',
        '  normal = normalize((viewMatrix * vec4(nwP, 0.0)).xyz);',
        '}'
      ].join('\n'))
      .replace('#include <aomap_fragment>', [
        // (uPAoLiso: la oclusión media de la textura, para que el color liso de antes de que llegue no sea más claro)
        '{ float ambientOcclusion = mix(uPAoLiso, (aP.r - 1.0) * uPAo + 1.0, uPUsa);',
        '  reflectedLight.indirectDiffuse *= ambientOcclusion;',
        '  #if defined( USE_CLEARCOAT )',
        '  clearcoatSpecularIndirect *= ambientOcclusion;',
        '  #endif',
        '  #if defined( USE_ENVMAP ) && defined( STANDARD )',
        '  float dotNVP = saturate( dot( geometryNormal, geometryViewDir ) );',
        '  reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNVP, ambientOcclusion, material.roughness );',
        '  #endif',
        '}',
        '#include <aomap_fragment>'
      ].join('\n'));
    // luz de los faroles sin PointLight y de los focos LED sin SpotLight (base.js)
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>',
      '#include <lights_fragment_end>\n{ vec3 nLP = normalize(inverseTransformDirection(normal, viewMatrix));\n' +
      '  reflectedLight.directDiffuse += (luzFaroles(vPosP, nLP) + luzFocos(vPosP, nLP)) * BRDF_Lambert(material.diffuseColor); }');
  };
  material.customProgramCacheKey = function () {
    return (clavePrevia && clavePrevia !== THREE.Material.prototype.customProgramCacheKey ? clavePrevia.call(this) : '') + '|pbr2-' + clave + (triplanar ? '-tri2' : '');
  };
  material.userData.pbr = u;
  material.needsUpdate = true;
  return u;
}

/* Cargador con caché. asignar(): pone las texturas de un juego en los uniformes de un material inyectado. */
export function crearPBR(S) {
  const cache = new Map();
  const pequeno = S.calidad.movil || S.nivel < 2;
  const res = (grande) => (pequeno ? '512' : grande);
  function cargar(nombre, resolucion = '512') {
    if (!window.AQF3D_RECURSOS) return Promise.resolve(null);
    const clave = nombre + '|' + resolucion;
    if (!cache.has(clave)) {
      cache.set(clave, N.cargarMaterial(nombre, { resolucion, renderer: S.renderer }).then(async (m) => {
        if (!m || (!m.map && !m.normalMap && !m.armMap)) return null;
        m.media = !m.map ? 0.5 : MEDIAS[nombre] !== undefined ? MEDIAS[nombre] : await luminanciaMedia(m.map);
        return m;
      }).catch((err) => { console.warn('[P5] textura', nombre, err); return null; }));
    }
    return cache.get(clave);
  }
  // fundir: la textura entra fundiéndose desde el color liso (bucle.js sube uPUsa en 0,8 s): para las que
  // llegan con la escena ya a la vista
  S.fundidosPBR = S.fundidosPBR || [];
  function asignar(u, m, fundir) {
    if (!u) return;
    if (!m) { u.uPUsa.value = 0; return; }
    u.uPCol.value = m.map || RELLENO.col; u.uPNor.value = m.normalMap || RELLENO.nor; u.uPArm.value = m.armMap || RELLENO.arm;
    u.uPMedia.value = m.media;
    if (fundir && !S.RM) { u.uPUsa.value = 0.001; S.fundidosPBR.push(u); } else u.uPUsa.value = 1;
    S.sucio = true; S.despertar && S.despertar();
  }
  return { cargar, asignar, res };
}
