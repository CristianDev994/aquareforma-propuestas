/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · materiales.js
   Texturas de lienzo (césped, losas, tarima, tierra, oleaje del mar) y materiales: los estándar de
   three (con variaciones inyectadas: cal, césped, mar) y los propios del vaso, la lámina de agua y el
   agua que cae. Todos se iluminan con el mismo cielo (IBL de cielo.js) y la misma luz direccional.
   ========================================================================== */
import * as THREE from 'three';
import { C, GLSL_COMUN, aleatorio, variarSuelo } from './base.js';

export function crearMateriales(S) {
  const { U, doc, renderer } = S;
  Object.assign(S, { crearMatCaida });
  /* ------------------------------------------------------------- texturas */
  var maxAniso = renderer.capabilities.getMaxAnisotropy();
  function lienzoTex(tam, pintar, repetir) {
    var c = doc.createElement('canvas'); c.width = c.height = tam;
    pintar(c.getContext('2d'), tam);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, maxAniso);
    if (repetir) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    return t;
  }
  var r0 = aleatorio(11);
  var texCesped = lienzoTex(256, function (x, s) {
    x.fillStyle = '#d6dccb'; x.fillRect(0, 0, s, s);
    for (var i = 0; i < 5200; i++) {
      var v = 175 + Math.floor(r0() * 80);
      x.fillStyle = 'rgba(' + (v - 22) + ',' + v + ',' + (v - 40) + ',' + (0.18 + r0() * 0.3) + ')';
      x.fillRect(r0() * s, r0() * s, 1 + r0() * 1.6, 2 + r0() * 3);
    }
  }, true);
  var texLosas = lienzoTex(512, function (x, s) {
    x.fillStyle = '#c9c3b8'; x.fillRect(0, 0, s, s);
    var r = aleatorio(5);
    for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) {
      var v = 238 + Math.floor(r() * 12 - 6);
      x.fillStyle = 'rgb(' + v + ',' + (v - 2) + ',' + (v - 6) + ')';
      x.fillRect(i * 128 + 2, j * 128 + 2, 124, 124);
      for (var k = 0; k < 120; k++) {
        x.fillStyle = 'rgba(140,128,110,' + (r() * 0.09) + ')';
        x.fillRect(i * 128 + 2 + r() * 122, j * 128 + 2 + r() * 122, 1 + r() * 3, 1 + r() * 2);
      }
    }
  }, true);
  var texTarima = lienzoTex(512, function (x, s) {
    var r = aleatorio(9);
    x.fillStyle = '#7d7468'; x.fillRect(0, 0, s, s);
    for (var j = 0; j < 8; j++) {
      var v = 222 + Math.floor(r() * 26 - 13);
      x.fillStyle = 'rgb(' + v + ',' + (v - 6) + ',' + (v - 12) + ')';
      x.fillRect(0, j * 64 + 2, s, 60);
      for (var k = 0; k < 26; k++) {
        x.strokeStyle = 'rgba(90,70,50,' + (0.05 + r() * 0.12) + ')';
        x.lineWidth = 1 + r();
        var y = j * 64 + 4 + r() * 56;
        x.beginPath(); x.moveTo(0, y);
        x.bezierCurveTo(s * 0.3, y + r() * 6 - 3, s * 0.7, y + r() * 6 - 3, s, y);
        x.stroke();
      }
      x.fillStyle = 'rgba(70,55,40,.45)';
      x.fillRect(Math.floor(r() * s), j * 64 + 2, 2, 60);
    }
  }, true);
  var texTierra = lienzoTex(256, function (x, s) {
    x.fillStyle = '#d2c2ac'; x.fillRect(0, 0, s, s);
    var r = aleatorio(3);
    for (var i = 0; i < 2600; i++) {
      var v = 150 + Math.floor(r() * 100);
      x.fillStyle = 'rgba(' + v + ',' + (v - 18) + ',' + (v - 40) + ',' + (0.2 + r() * 0.4) + ')';
      var t = 1 + r() * 3; x.fillRect(r() * s, r() * s, t, t);
    }
  }, true);
  var texPunto = lienzoTex(64, function (x, s) {
    var g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
  }, false);
  /* Oleaje del mar: la pendiente de un ruido de valor periódico (32 celdas por lado) guardada en una
     textura que se repite (R = pendiente en x, G = en z; 0,5 = agua plana). Leerla con mipmaps cuesta
     mucho menos que calcular ruido en cada píxel y, a lo lejos, se suaviza sola en vez de centellear. */
  var texOlas = (function () {
    var N = 256, R = 32, k = N / R, r = aleatorio(21), red = new Float32Array(R * R), datos = new Uint8Array(N * N * 4);
    for (var i = 0; i < R * R; i++) red[i] = r();
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var gx = x / k, gy = y / k, xi = Math.floor(gx), yi = Math.floor(gy), fx = gx - xi, fy = gy - yi;
      var x1 = (xi + 1) % R, y1 = (yi + 1) % R;
      var a = red[yi * R + xi], b = red[yi * R + x1], c = red[y1 * R + xi], d = red[y1 * R + x1];
      var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), dux = 6 * fx * (1 - fx), duy = 6 * fy * (1 - fy);
      var k1 = b - a, k2 = c - a, k4 = a - b - c + d, o = (y * N + x) * 4;
      datos[o] = Math.round(127.5 + 85 * dux * (k1 + k4 * uy));       // 85 = 127,5 / 1,5 (pendiente máxima)
      datos[o + 1] = Math.round(127.5 + 85 * duy * (k2 + k4 * ux));
      datos[o + 2] = 128; datos[o + 3] = 255;
    }
    var t = new THREE.DataTexture(datos, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.anisotropy = Math.min(4, maxAniso);
    t.needsUpdate = true;
    return t;
  })();

  /* ------------------------------------------------------------ materiales */
  var std = function (o) { return new THREE.MeshStandardMaterial(o); };
  var mat = {
    cesped: std({ color: '#9DB977', map: texCesped, roughness: 1 }),
    ladera: std({ color: '#9EA874', roughness: 1 }),
    suelo: std({ color: '#F2EEE4', map: texLosas, roughness: 0.92 }),
    coronacion: std({ color: '#EFE8DA', map: texLosas, roughness: 0.85 }),
    tierra: std({ color: '#A37E57', map: texTierra, roughness: 1 }),
    revoco: std({ color: '#F5F3EE', roughness: 0.96 }),
    revocoSombra: std({ color: '#ECE9E2', roughness: 0.96 }),
    cristal: std({ color: '#2B4A59', roughness: 0.12, metalness: 0.1, emissive: C('#FFD39A'), emissiveIntensity: 0 }),
    madera: std({ color: '#9C7556', map: texTarima, roughness: 0.82 }),
    tronco: std({ color: '#7E705E', roughness: 1, flatShading: true }),
    olivo: std({ color: '#8E9D6E', roughness: 0.95 }),
    cipres: std({ color: '#3E5C3C', roughness: 1 }),
    palmera: std({ color: '#4F7B42', roughness: 0.9, side: THREE.DoubleSide }),
    arbusto: std({ color: '#6A9156', roughness: 1 }),
    blanco: std({ color: '#F7F7F3', roughness: 0.6 }),
    cojin: std({ color: '#FBFBF7', roughness: 0.9 }),
    flotador: std({ color: '#FFC83D', roughness: 0.55 }),
    gris: std({ color: '#D8DDDF', roughness: 0.7 }),
    oscuro: std({ color: '#2F3B40', roughness: 0.6 }),
    acero: std({ color: '#C9D1D4', roughness: 0.3, metalness: 0.7 }),
    ferralla: new THREE.LineBasicMaterial({ color: C('#8A5536') }),
    estaca: std({ color: '#B58A5A', roughness: 0.9 }),
    cordel: std({ color: '#FFC83D', roughness: 0.6, emissive: C('#FFC83D'), emissiveIntensity: 0.25 }),
    pintura: std({ color: '#FFFFFF', roughness: 0.8, emissive: C('#FFFFFF'), emissiveIntensity: 0.15 }),
    farol: std({ color: '#3C4549', roughness: 0.6 }),
    faroLuz: std({ color: '#FFF4D6', emissive: C('#FFC46B'), emissiveIntensity: 0.0, roughness: 0.4 }),
    led: new THREE.MeshBasicMaterial({ color: C('#E8FFFF') }),
    mar: new THREE.MeshPhysicalMaterial({ color: '#1C5F78', roughness: 0.08, metalness: 0, ior: 1.333 }),
    monte: std({ color: '#7F9A93', roughness: 1, flatShading: true }),
    aguaCanal: std({ color: '#5CCAD6', roughness: 0.1 }),
    vertices: std({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }),
    piedraCamino: std({ color: '#E6E0D3', roughness: 0.95 }),
    lavandaHoja: std({ color: '#7E9572', roughness: 1 }),
    lavandaFlor: std({ color: '#FFFFFF', roughness: 0.9 })
  };
  /* Encalado: el blanco de la cal nunca es plano */
  mat.revoco.onBeforeCompile = function (sh) {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundoR;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundoR = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundoR;\n' + GLSL_COMUN)
      .replace('#include <map_fragment>', '#include <map_fragment>\n{ vec2 q = vec2(vMundoR.x + vMundoR.z, vMundoR.y);' +
        ' float c = ruido(q * vec2(0.9, 1.6)) * 0.6 + ruido(q * 4.3 + 2.0) * 0.4;' +
        ' diffuseColor.rgb *= 0.935 + 0.09 * c - 0.06 * (1.0 - smoothstep(-2.9, -1.2, vMundoR.y)); }');
  };
  mat.revoco.customProgramCacheKey = function () { return 'aqf-revoco'; };
  variarSuelo(mat.cesped, true, 1);
  variarSuelo(mat.ladera, false, 0.05);

  /* Mar: material físico (IOR del agua) con la normal del oleaje. Refleja el cielo real (IBL) con su
     Fresnel y el sol (o la luna) deja su camino de destellos: lejos, donde las olas ya no se ven, la
     rugosidad crece y el reflejo se ensancha como en el mar de verdad. Cerca de la costa, más turquesa. */
  mat.mar.onBeforeCompile = function (sh) {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uNight = U.uNight; sh.uniforms.uOlas = { value: texOlas }; sh.uniforms.uDetalle = U.uDetalle;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundoM;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundoM = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', [
        '#include <common>',
        'varying vec3 vMundoM; uniform float uTime, uNight, uDetalle;',
        // pendiente del oleaje en dos escalas (la misma textura, desplazada); la fina se apaga a lo lejos
        'uniform sampler2D uOlas;',
        'vec2 oleaje(vec2 q, float t, float fina){',
        '  vec2 a = texture(uOlas, (q * vec2(0.016, 0.04) + vec2(t * 0.012, t * 0.035)) / 32.0).rg * 2.0 - 1.0;',
        '  vec2 b = texture(uOlas, (q * vec2(0.05, 0.13) + vec2(-t * 0.025, t * 0.07)) / 32.0 + vec2(0.37, 0.61)).rg * 2.0 - 1.0;',
        '  return a * vec2(0.016, 0.04) * 0.9 + b * vec2(0.05, 0.13) * 0.48 * fina; }'
      ].join('\n'))
      .replace('#include <map_fragment>', [
        '#include <map_fragment>',
        // cerca de la costa (arena bajo poca agua) el azul tira a turquesa
        '{ float orilla = 1.0 - smoothstep(0.0, 320.0, vMundoM.z - 80.0);',
        '  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.85, 1.25, 1.12), orilla); }'
      ].join('\n'))
      .replace('#include <roughnessmap_fragment>', [
        '#include <roughnessmap_fragment>',
        'float distMar = length(cameraPosition - vMundoM);',
        'roughnessFactor = mix(0.07, 0.26, smoothstep(40.0, 1800.0, distMar));'
      ].join('\n'))
      .replace('#include <normal_fragment_maps>', [
        '#include <normal_fragment_maps>',
        '{ vec2 g = oleaje(vMundoM.xz, uTime, (1.0 - smoothstep(260.0, 900.0, distMar)) * (0.5 + 0.5 * uDetalle));',
        '  float amp = 1.7;',
        '  vec3 nM = normalize(vec3(-g.x * amp, 1.0, -g.y * amp));',
        '  normal = normalize((viewMatrix * vec4(nM, 0.0)).xyz); }'
      ].join('\n'));
  };
  mat.mar.customProgramCacheKey = function () { return 'aqf-mar-2'; };

  /* Vaso: material estándar de three (luz del cielo, sol y sombras) con el gresite, la obra por fases y
     el agua inyectados. Bajo el agua, la luz directa llega con las cáusticas del oleaje (GLSL_COMUN) y
     el color se funde con el del agua según la profundidad. */
  const uV = {
    uAgua: { value: 1 }, uNivel: { value: -0.14 }, uExc: { value: 1 },
    uTA: { value: C('#24B3C2') }, uTB: { value: C('#43C7D3') }, uTC: { value: C('#158DA0') }, uJunta: { value: C('#D0EBEE') }, uFondo: { value: C('#077A8E') },
    uHorm: { value: 1 }, uImp: { value: 1 }, uGres: { value: 1 }, uSpan: { value: new THREE.Vector2(-4, 4) },
    uLeds: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
    uTierra: { value: C('#8E6C4B') }, uHormigon: { value: C('#A9AAA5') }, uLamina: { value: C('#8FA9B6') }
  };
  var matVaso = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0 });
  matVaso.uniforms = uV;          // obra.js mueve estos uniformes como antes
  matVaso.userData.u = uV;
  matVaso.onBeforeCompile = function (sh) {
    Object.assign(sh.uniforms, uV, { uTime: U.uTime, uNight: U.uNight, uLed: U.uLed, uLedCol: U.uLedCol, uSol: U.uSol, uCausticas: U.uCausticas });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uExc;\nvarying vec3 vPosV; varying vec3 vNorV;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y = min(transformed.y * uExc, -0.004 * uExc);')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPosV = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvNorV = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', [
        '#include <common>',
        'uniform float uTime, uNight, uLed, uAgua, uNivel, uHorm, uImp, uGres, uCausticas;',
        'uniform vec3 uSol, uLedCol, uTA, uTB, uTC, uJunta, uFondo, uTierra, uHormigon, uLamina;',
        'uniform vec2 uSpan; uniform vec3 uLeds[4];',
        'varying vec3 vPosV; varying vec3 vNorV;',
        GLSL_COMUN
      ].join('\n'))
      .replace('#include <map_fragment>', [
        'vec3 nV = normalize(vNorV);',
        'float bajo = uAgua * step(vPosV.y, uNivel);',
        'float prof = max(uNivel - vPosV.y, 0.0) * bajo;',
        'vec2 uvV = abs(nV.y) > 0.6 ? vPosV.xz : (abs(nV.x) > 0.6 ? vPosV.zy : vPosV.xy);',
        // gresite de 2,5 cm... a escala de vista: teselas de 10 cm con juntas finas y tres tonos
        'vec2 q = uvV / 0.1; vec2 cel = floor(q); vec2 f = fract(q);',
        'float r = azarCelda(ivec2(cel));',
        'vec3 tes = r < 0.55 ? uTA : (r < 0.86 ? uTB : uTC);',
        'tes *= 0.93 + 0.14 * azarCelda(ivec2(cel) + ivec2(7, 13));',
        'vec2 fw = fwidth(q); float gw = 0.075;',
        'vec2 g = smoothstep(vec2(gw) - fw, vec2(gw) + fw, f) * smoothstep(vec2(gw) - fw, vec2(gw) + fw, 1.0 - f);',
        'float junta = 1.0 - g.x * g.y;',
        'float lejos = clamp(max(fw.x, fw.y) * 2.2 - 0.35, 0.0, 1.0);',
        'vec3 media = uTA * 0.55 + uTB * 0.31 + uTC * 0.14;',
        'vec3 gres = mix(mix(tes, uJunta, junta * 0.9), mix(media, uJunta, 0.12), lejos);',
        'float nz = ruido(vPosV.xz * 2.6 + vPosV.y * 3.0); float nz2 = ruido(vPosV.xz * 11.0 + vPosV.y * 9.0);',
        'vec3 tierra = uTierra * (0.74 + 0.4 * nz) * (0.88 + 0.24 * nz2);',
        'vec3 horm = uHormigon * (0.86 + 0.2 * nz2);',
        'vec3 lam = uLamina * (0.94 + 0.1 * nz);',
        'float sx = (vPosV.x - uSpan.x) / max(uSpan.y - uSpan.x, 0.01) + (nz - 0.5) * 0.14;',
        'float zH = step(sx, uHorm * 1.2 - 0.1), zI = step(sx, uImp * 1.2 - 0.1), zG = step(sx, uGres * 1.2 - 0.1);',
        'vec3 baseV = mix(mix(mix(tierra, horm, zH), lam, zI), gres, zG);',
        'float rugV = mix(mix(mix(1.0, 0.92, zH), 0.55, zI), mix(0.16, 0.85, junta * (1.0 - lejos)), zG);',
        // vaso vacío: más oscuro cuanto más hondo (la luz del cielo entra menos en el hueco)
        'baseV *= 1.0 - (1.0 - bajo) * 0.22 * smoothstep(0.02, 1.7, -vPosV.y);',
        'diffuseColor.rgb *= baseV;'
      ].join('\n'))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = rugV;')
      .replace('#include <opaque_fragment>', [
        'if (bajo > 0.5) {',
        // la luz del sol entra por la superficie, encima y hacia el sol del punto del fondo
        '  float sy = max(uSol.y, 0.2);',
        '  vec2 ps = vPosV.xz + uSol.xz / sy * prof;',
        '  float cau = 1.0;',
        '  if (uCausticas > 0.5) {',
        '    cau = causticaPiscina(ps, uTime, prof / sy, 2.6);',
        '    cau = mix(1.0, cau, clamp(1.0 - length(fwidth(ps)) * 5.0, 0.0, 1.0));',   // sin centelleo a lo lejos
        '  }',
        '  vec3 ab = exp(-prof * vec3(0.42, 0.1, 0.075));',
        '  vec3 luzV = reflectedLight.directDiffuse * cau * ab + reflectedLight.indirectDiffuse * mix(vec3(1.0), ab, 0.5)',
        '    + (reflectedLight.directSpecular + reflectedLight.indirectSpecular) * 0.12 + totalEmissiveRadiance;',
        '  vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);',
        '  vec3 irr = vec3(0.0);',
        '  #ifdef USE_ENVMAP',
        '  irr += getIBLIrradiance(upV);',
        '  #endif',
        '  #if NUM_DIR_LIGHTS > 0',
        '  irr += directionalLights[0].color * max(dot(directionalLights[0].direction, upV), 0.0);',
        '  #endif',
        '  vec3 fondoLuz = uFondo * irr * RECIPROCAL_PI * 0.55;',
        '  vec3 abV = exp(-prof * vec3(0.8, 0.24, 0.17));',
        '  outgoingLight = mix(fondoLuz, luzV, abV);',
        '  vec3 led = vec3(0.0);',
        // focos LED en las paredes: caen con la distancia (agua turbia) y un fondo difuso de luz esparcida
        '  for (int i = 0; i < 4; i++) { vec3 L = uLeds[i] - vPosV; float d2 = dot(L, L); led += uLedCol * (0.25 + 0.75 * max(dot(nV, normalize(L)), 0.0)) / (1.0 + d2 * 2.2); }',
        '  outgoingLight += baseV * (led * 0.85 + uLedCol * 0.06) * uLed + baseV * uLedCol * (cau - 0.6) * 0.12 * uLed * uNight;',
        '}',
        '#include <opaque_fragment>'
      ].join('\n'));
  };
  matVaso.customProgramCacheKey = function () { return 'aqf-vaso-2'; };

  /* Lámina de agua: refleja el entorno (el mismo cubo que ilumina la escena), el sol en un destello
     GGX y deja ver el vaso. La normal suma el oleaje de la brisa (el mismo de las cáusticas). */
  var matAgua = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      uTime: U.uTime, uNight: U.uNight, uLed: U.uLed, uSol: U.uSol, uSolCol: U.uSolCol, uLedCol: U.uLedCol, uEntorno: U.uEntorno,
      uDetalle: U.uDetalle, uCausticas: U.uCausticas,
      uTinte: { value: C('#3CC8D4') }, uOpac: { value: 1 },
      uOndas: { value: [new THREE.Vector4(0, 0, -99, 0), new THREE.Vector4(0, 0, -99, 0), new THREE.Vector4(0, 0, -99, 0)] },
      uFlot: { value: new THREE.Vector3(0, 0, 0) }, uCaida: { value: new THREE.Vector4(0, 0, 0, 0.6) },
      uOrilla: { value: new THREE.Vector4(0, 0, 0, 0) }, uBorde: { value: new THREE.Vector4(0, 0, 0, 0) }
    },
    vertexShader: 'varying vec3 vPos; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: [
      'uniform float uTime, uNight, uLed, uOpac, uDetalle, uCausticas;',
      'uniform vec3 uSol, uSolCol, uTinte, uLedCol, uFlot;',
      'uniform samplerCube uEntorno;',
      'uniform vec4 uOndas[3]; uniform vec4 uCaida; uniform vec4 uOrilla; uniform vec4 uBorde;',
      'varying vec3 vPos;',
      GLSL_COMUN,
      'float altura(vec2 p){',
      '  float t = uTime;',
      '  float h = sin(dot(p, vec2(0.8, 0.6)) * 3.0 + t * 1.35) * 0.010 + sin(dot(p, vec2(-0.55, 0.83)) * 4.7 + t * 1.8) * 0.007',
      '          + sin(dot(p, vec2(0.25, -0.97)) * 7.3 + t * 2.5) * 0.004 + (ruido(p * 2.2 + vec2(t * 0.35, -t * 0.25)) - 0.5) * 0.012;',
      '  for (int i = 0; i < 3; i++) { vec4 o = uOndas[i]; float e = t - o.z;',
      '    if (e > 0.0 && e < 5.0) { float d = distance(p, o.xy); float fr = e * 1.7;',
      '      h += sin(d * 13.0 - e * 10.0) * exp(-abs(d - fr) * 1.8) * exp(-e * 0.8) * o.w * 0.05; } }',
      '  float df = distance(p, uFlot.xy); h += sin(df * 20.0 - t * 4.5) * 0.003 * exp(-df * 3.0) * uFlot.z;',
      '  float dc = distance(p, uCaida.xy); h += sin(dc * 26.0 - t * 14.0) * 0.006 * exp(-dc * 2.2) * uCaida.z;',
      '  return h; }',
      // GGX (Trowbridge-Reitz) para el destello del sol
      'float ggxD(float nh, float a){ float a2 = a * a; float d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (3.14159265 * d * d); }',
      'void main(){',
      '  vec2 p = vPos.xz; float e = 0.025; float h0 = altura(p);',
      '  vec3 brisa = oleajePiscina(p, uTime, 1.0) * uDetalle;',
      '  vec3 n = normalize(vec3(-(altura(p + vec2(e, 0.0)) - h0) / e - brisa.y, 1.0, -(altura(p + vec2(0.0, e)) - h0) / e - brisa.z));',
      '  vec3 V = normalize(cameraPosition - vPos);',
      '  float F = 0.02 + 0.98 * pow(1.0 - max(dot(n, V), 0.0), 5.0);',
      '  vec3 R = reflect(-V, n); R.y = abs(R.y);',
      '  vec3 refl = textureLod(uEntorno, R, 0.45).rgb;',
      '  vec3 H = normalize(V + uSol); float nl = max(dot(n, uSol), 0.0);',
      '  vec3 esp = uSolCol * ggxD(max(dot(n, H), 0.0), 0.06) * F * nl * 0.25 / max(dot(n, V), 0.15);',
      '  vec3 irr = textureLod(uEntorno, vec3(0.0, 1.0, 0.0), 5.0).rgb * 3.14159265 + uSolCol * max(uSol.y, 0.0);',
      '  vec3 tinte = uTinte * irr * 0.3183099 * 0.42;',
      '  vec3 col = mix(tinte, refl, F) + esp;',
      '  float a = mix(0.34, 0.93, F);',
      '  float es = 0.0;',
      '  if (uCaida.z > 0.0) { float dc = distance(p, uCaida.xy); es += smoothstep(uCaida.w, 0.0, dc) * (0.45 + 0.55 * ruido(p * 18.0 + uTime * 3.0)) * uCaida.z; }',
      '  if (uOrilla.y > 0.0) { float dx = abs(p.x - uOrilla.x); es += smoothstep(0.14, 0.0, dx) * 0.7 * (0.45 + 0.55 * ruido(vec2(p.y * 9.0, uTime * 1.5))) * uOrilla.y; }',
      '  if (uBorde.y > 0.0) { float dz = abs(p.y - uBorde.x); es += smoothstep(0.06, 0.0, dz) * 0.5 * uBorde.y; }',
      '  es = clamp(es, 0.0, 1.0);',
      '  col = mix(col, irr * 0.3183099 * 0.85, es * 0.8); a = max(a, es * 0.85);',
      // de noche con LED: el agua deja ver el fondo iluminado y brilla con las cáusticas
      '  if (uLed * uNight > 0.001) {',
      '    float brillo = 0.7 + 0.3 * (uCausticas > 0.5 ? causticaPiscina(p + n.xz * 0.3, uTime, 1.2, 2.0) : 1.0);',
      '    col += uLedCol * uLed * uNight * (0.045 + 0.075 * (1.0 - F)) * brillo;',
      '    a = mix(a, 0.5, uLed * uNight * 0.55);',
      '  }',
      '  gl_FragColor = vec4(col, a * uOpac);',
      '  #include <tonemapping_fragment>',
      '  #include <colorspace_fragment>',
      '}'
    ].join('\n')
  });

  /* Agua que cae: desbordante y cascada. Hilos de agua con la luz del cielo y del sol. */
  function crearMatCaida() {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: U.uTime, uNight: U.uNight, uLed: U.uLed, uLedCol: U.uLedCol, uEntorno: U.uEntorno, uSol: U.uSol, uSolCol: U.uSolCol,
        uCol: { value: C('#7FDCE6') }, uOpac: { value: 0 }, uVel: { value: 3.2 }, uAncho: { value: 8 }, uAlto: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'uniform float uTime, uNight, uLed, uOpac, uVel, uAncho, uAlto; uniform vec3 uCol, uLedCol, uSol, uSolCol; varying vec2 vUv;',
        'uniform samplerCube uEntorno;',
        GLSL_COMUN,
        // hilos de agua: ruido muy estirado en vertical que baja a velocidad constante
        'void main(){ float s = 1.0 - vUv.y; float x = vUv.x * uAncho; float y = s * uAlto;',
        '  float h1 = ruido(vec2(x * 15.0, y * 1.1 - uTime * uVel));',
        '  float h2 = ruido(vec2(x * 41.0 + 7.0, y * 2.2 - uTime * uVel * 1.35));',
        '  float hilo = smoothstep(0.42, 0.95, h1 * 0.62 + h2 * 0.5);',
        '  float labio = smoothstep(0.06, 0.0, y);',
        '  float pie = smoothstep(uAlto - 0.16, uAlto, y);',
        '  float a = 0.16 + 0.58 * hilo + 0.5 * labio + 0.45 * pie * (0.6 + 0.4 * h2);',
        '  a *= smoothstep(0.0, 0.05, vUv.x) * smoothstep(0.0, 0.05, 1.0 - vUv.x);',
        '  vec3 irr = textureLod(uEntorno, vec3(0.0, 1.0, 0.0), 5.0).rgb * 3.14159265 + uSolCol * max(uSol.y, 0.0) * 0.6;',
        '  vec3 col = mix(uCol, vec3(1.0), 0.18 + 0.7 * hilo + 0.6 * labio + 0.5 * pie) * irr * 0.3183099 * 0.8;',
        '  col += uLedCol * uLed * uNight * (0.45 + 0.4 * hilo);',
        '  gl_FragColor = vec4(col, clamp(a, 0.0, 0.92) * uOpac);',
        '  #include <tonemapping_fragment>',
        '  #include <colorspace_fragment>',
        '}'
      ].join('\n')
    });
  }

  Object.assign(S, { texLosas, texTarima, texPunto, std, mat, matVaso, matAgua });
}
