/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · materiales.js
   Texturas de lienzo (césped, losas, tarima, tierra, oleaje del mar) y materiales: los estándar de
   three (con variaciones inyectadas: cal, césped, mar) y los propios del vaso, la lámina de agua y el
   agua que cae. Todos se iluminan con el mismo cielo (IBL de cielo.js) y la misma luz direccional.
   ========================================================================== */
import * as THREE from 'three';
import { C, GLSL_COMUN, GLSL_GRESITE, GLSL_NIEBLA_PARS, GLSL_PERFIL, aleatorio, variarSuelo } from './base.js';
import { crearMatAgua } from './optica.js';
import { RELLENO, crearPBR, inyectarPlanar } from './pbr.js';
import { crearCesped } from './cesped.js';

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
     textura que se repite (R = pendiente en x, G = en z; 0,5 = agua plana; B = el propio ruido, para las
     manchas de viento). Leerla con mipmaps cuesta mucho menos que calcular ruido en cada píxel y, a lo lejos,
     se suaviza sola en vez de centellear. */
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
      datos[o + 2] = Math.round(255 * (a + k1 * ux + k2 * uy + k4 * ux * uy)); datos[o + 3] = 255;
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
    cesped: std({ color: '#FFFFFF', roughness: 0.92 }),   // lo pinta cesped.js
    ladera: std({ color: '#9EA874', roughness: 1 }),
    suelo: std({ color: '#F2EEE4', map: texLosas, roughness: 0.92 }),
    coronacion: std({ color: '#EFE8DA', map: texLosas, roughness: 0.85 }),
    tierra: std({ color: '#917C64', map: texTierra, roughness: 1 }),
    revoco: std({ color: '#F5F3EE', roughness: 0.96 }),
    revocoSombra: std({ color: '#ECE9E2', roughness: 0.96 }),
    muro: std({ color: '#E9E4D8', roughness: 0.96 }),   // revoco de cal con años de sol (antes, #F3F0E9: sobreexpuesto)
    cristal: std({ color: '#12211F', roughness: 0.075, transparent: true, depthWrite: false }),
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
    ferralla: std({ color: '#5E4537', roughness: 0.85, metalness: 0.2 }),
    estaca: std({ color: '#B58A5A', roughness: 0.9 }),
    cordel: std({ color: '#FFC83D', roughness: 0.6, emissive: C('#FFC83D'), emissiveIntensity: 0.25 }),
    pintura: std({ color: '#FFFFFF', roughness: 0.8, emissive: C('#FFFFFF'), emissiveIntensity: 0.15 }),
    farol: std({ color: '#3C4549', roughness: 0.6 }),
    faroLuz: std({ color: '#FFF4D6', emissive: C('#FFC46B'), emissiveIntensity: 0.0, roughness: 0.4 }),
    led: new THREE.MeshBasicMaterial({ color: C('#E8FFFF') }),
    mar: new THREE.MeshPhysicalMaterial({ color: '#26718E', roughness: 0.08, metalness: 0, ior: 1.333 }),
    monte: std({ color: '#7F9A93', roughness: 1, flatShading: true }),
    aguaCanal: new THREE.MeshPhysicalMaterial({ color: '#2E8F99', roughness: 0.05, metalness: 0, ior: 1.333 }),
    // (la lona de la sombrilla, de colores por gajo. Ronda 6: rugosidad 0,91, la media de su textura (0,72-0,95 con
    // el canal de rugosidad a 0,825): con 0,6 brillaba como plástico y se veía clara hasta que llegaba la textura,
    // ya con la escena a la vista; entonces se oscurecía un 23 % en los gajos blancos y un 41 % en los amarillos)
    vertices: std({ vertexColors: true, roughness: 0.91, side: THREE.DoubleSide }),
    piedraCamino: std({ color: '#C6B69C', roughness: 0.95 }),   // arenisca, no galleta clara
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
        ' diffuseColor.rgb *= 0.935 + 0.09 * c - 0.06 * (1.0 - smoothstep(-2.9, -1.2, vMundoR.y));' +
        // al pie (casa y caseta, en y = 0): tierra salpicada y humedad, con el borde irregular
        ' float pieR = (1.0 - smoothstep(0.03, 0.32 + 0.22 * ruido(vec2(q.x * 1.7, 3.0)), vMundoR.y)) * step(-0.05, vMundoR.y);' +
        ' diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.77, 0.7), pieR);' +
        // manchas de intemperie, de metro y medio, apenas marcadas
        ' diffuseColor.rgb *= 1.0 - 0.07 * smoothstep(0.45, 0.85, ruido(q * vec2(0.35, 0.6) + 3.0)); }');
  };
  mat.revoco.customProgramCacheKey = function () { return 'aqf-revoco-2'; };
  /* Muro de contención (se ve desde el mar): la misma cal con lo que deja el tiempo en la cara que da al
     mar; la del jardín queda limpia. Chorretones grises que nacen bajo la albardilla (vetas finas, unas
     largas y otras cortas), mechinales de drenaje cada 2,4 m con su reguero de cal y óxido, y la franja de
     humedad y salpicaduras al pie, donde empieza la ladera. */
  mat.muro.onBeforeCompile = function (sh) {
    sh.uniforms.uNight = U.uNight;
    Object.assign(sh.uniforms, { uTardeM: U.uTime, uLlenoM: uV.uAgua, uNivelM: uV.uNivel, uVasoM: uV.uMitad });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundoM; varying vec3 vNorM; varying float vAltoM;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundoM = (modelMatrix * vec4(transformed, 1.0)).xyz; vNorM = normalize(inverseTransformDirection(transformedNormal, viewMatrix)); vAltoM = modelMatrix[1].y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vMundoM, vNorM; varying float vAltoM;
        uniform float uNight, uTardeM, uLlenoM, uNivelM;
        uniform vec3 uVasoM;
        ${GLSL_COMUN}`)
      .replace('#include <map_fragment>', ['#include <map_fragment>',
        '{ vec3 pM = vMundoM; float mar = step(0.5, vNorM.z), bajo = step(pM.y, -0.05);',
        '  vec2 q = vec2(pM.x + pM.z, pM.y);',
        '  float c = ruido(q * vec2(0.9, 1.6)) * 0.6 + ruido(q * 4.3 + 2.0) * 0.4;',
        '  vec3 col = diffuseColor.rgb * (0.935 + 0.09 * c);',
        // chorretones
        '  float vet = ruido(vec2(pM.x * 5.0, 0.5)) * 0.6 + ruido(vec2(pM.x * 19.0, 4.5)) * 0.4;',
        '  float largo = 0.25 + 2.6 * ruido(vec2(pM.x * 0.8, 9.5)) * ruido(vec2(pM.x * 2.9, 2.5));',
        '  float d = max(0.0, 0.47 - pM.y);',
        '  float chorro = smoothstep(0.5, 0.78, vet + 0.08 * ruido(vec2(pM.x * 40.0, pM.y * 3.0))) * exp(-d / largo) + 0.3 * exp(-d / 0.1);',
        // mechinales
        '  float xm = (fract(pM.x / 2.4 + 0.5) - 0.5) * 2.4, ym = pM.y + 2.3, rm = length(vec2(xm, ym));',
        '  float hueco = 1.0 - smoothstep(0.044, 0.052, rm), aro = 1.0 - smoothstep(0.058, 0.066, rm) - hueco;',
        '  float reguero = (1.0 - smoothstep(0.02, 0.06 + 0.05 * clamp(-ym, 0.0, 1.0), abs(xm + 0.015 * sin(ym * 7.0)))) * step(ym, -0.04) * exp(ym / 0.75);',
        // humedad al pie
        '  float pie = 1.0 - smoothstep(-3.05, -2.35, pM.y + (ruido(vec2(pM.x * 1.4, 1.5)) - 0.5) * 0.4);',
        // suciedad de gran escala (manchas de lluvia y salitre) y sombra bajo el goterón de la albardilla
        '  float sucio = smoothstep(0.35, 0.85, ruido(q * vec2(0.2, 0.45) + 5.0) * 0.7 + ruido(q * vec2(0.7, 1.3) + 9.0) * 0.3);',
        '  col *= 1.0 - 0.13 * sucio * mar;',
        // Sombra de la albardilla y contacto del enfoscado con el pavimento.
        // La altura del pretil cambia al elegir el desbordante.
        '  float interior = step(0.0,pM.y) * (1.0-mar);',
        '  float baseM = 1.0 - smoothstep(0.0,0.12,pM.y + 0.03*(c-0.5));',
        '  col *= 1.0 - 0.38 * exp(-max(vAltoM-pM.y,0.0)*29.0) * step(0.0,pM.y);',
        '  col *= 1.0 - interior * (baseM*vec3(0.21,0.24,0.27)+0.085*chorro);',
        '  col = mix(col, col * vec3(0.66, 0.65, 0.62), clamp(chorro, 0.0, 1.0) * 0.72 * mar);',
        '  col = mix(col, vec3(0.5, 0.42, 0.32), reguero * 0.42 * mar * bajo);',
        '  col = mix(col, col * vec3(0.62, 0.64, 0.56), pie * 0.8);',
        '  col = mix(col, vec3(0.8, 0.8, 0.78), max(aro, 0.0) * mar * bajo);',
        '  col = mix(col, vec3(0.03), hueco * mar * bajo);',
        // ronda 5 (noche plana desde el mar): de noche, la cara del mar se apaga hacia el pie (la luz del jardín no
        // baja y la ladera la tapa), con una franja algo más viva bajo la albardilla
        '  col *= mix(1.0, (0.28 + 0.72 * smoothstep(-3.1, 0.2, pM.y + 0.35 * (ruido(vec2(pM.x * 0.35, 7.0)) - 0.5))) * (1.0 + 0.25 * smoothstep(-0.45, -0.05, pM.y)), uNight * mar);',
        '  diffuseColor.rgb = col; }'].join('\n'))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        // Luz indirecta de la caliza soleada y del agua en la cara del jardín.
        // Las oscilaciones llegan atenuadas por la distancia al borde.
        if (vNorM.z < -0.5 && vMundoM.y > 0.0) {
          float dM = length(max(abs(vMundoM.xz-vec2(0.0,uVasoM.z))-uVasoM.xy,vec2(0.0)));
          float lleno = uLlenoM * smoothstep(-0.45,-0.13,uNivelM);
          float ondas = ruido(vMundoM.xy*vec2(2.9,5.6)+vec2(0.38,-0.59)*uTardeM);
          vec3 rebote = vec3(0.35,0.24,0.12) * (1.0-vMundoM.y);
          rebote += vec3(0.0,0.21,0.19) * (0.25 + 0.75*ondas) * lleno * exp(-0.59*dM);
          reflectedLight.indirectDiffuse *= 1.0 + rebote * (1.0-uNight);
        }`);
  };
  mat.muro.customProgramCacheKey = function () { return 'aqf-muro-2'; };
  /* Ronda 6: en el mapa de sombras, las caras de delante (three pinta las de detrás de los materiales de una cara). Con
     las de detrás, el pretil y el muro guardaban su cara del jardín, la que pisa la tierra: a menos de unos 4 cm de ella
     (el bias de la luz) la tierra no se veía tapada y al pie del pretil quedaba, en plena sombra, una raya clara de un
     píxel. Con las de delante, lo que tapa es la cara del mar, 30 cm más allá: la sombra nace en el mismo pie. */
  mat.muro.shadowSide = THREE.FrontSide;
  // Doble vidrio claro. El reflejo se desplaza sobre las cortinas y el
  // mobiliario reales. De perfil domina el reflejo, de frente se ve el salón.
  const vidrio = S.vidrioCasa = {
    imagen: { value: null }, matriz: { value: new THREE.Matrix4() }, intensidad: { value: 0 }
  };
  mat.cristal.onBeforeCompile = function (sh) {
    sh.uniforms.uEntorno = U.uEntorno;
    sh.uniforms.uEspejoV = vidrio.imagen;
    sh.uniforms.uMatrizV = vidrio.matriz;
    sh.uniforms.uDetalleV = vidrio.intensidad;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPosV;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPosV = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPosV; uniform samplerCube uEntorno; uniform sampler2D uEspejoV; uniform mat4 uMatrizV; uniform float uDetalleV;\n' + GLSL_COMUN)
      .replace('#include <opaque_fragment>', `
        vec3 ojoV = normalize(vViewPosition);
        vec3 dirV = inverseTransformDirection(reflect(-ojoV, normal), viewMatrix);
        vec3 cieloV = min(textureLod(uEntorno, normalize(vec3(dirV.x, abs(dirV.y)+0.04, dirV.z)), 1.5).rgb, vec3(3.));
        vec2 jardinV = vPosV.xz + dirV.xz * (vPosV.y / max(0.085, -dirV.y));
        float pxV = length(fwidth(jardinV));
        float copaV = mix(ruido(jardinV * 0.47), 0.5, smoothstep(0.7,2.1,pxV)) * 0.72
                    + mix(ruido(jardinV * 1.9), 0.5, smoothstep(0.17,0.53,pxV)) * 0.28;
        float horizonteV = smoothstep(-0.025,0.041,dirV.y+0.12*(copaV-0.58));
        vec3 reflejoV = cieloV * mix(vec3(0.085,0.145,0.052) * (0.25 + 1.3*copaV), vec3(.73,.88,.92), horizonteV);
        if (uDetalleV>0.) {
          vec4 proy = uMatrizV*vec4(vPosV,1.);
          vec2 uvV = proy.xy/max(proy.w,0.001) * .5 + .5;
          // El jardín abarca varios texeles por píxel al alejarse del porche.
          // Obtener la huella antes del recorte de las hojas de vidrio.
          vec2 dxV = dFdx(uvV), dyV = dFdy(uvV);
          if (abs(vPosV.z+36.68)<0.1 && vPosV.x>-6.75 && vPosV.x<-.65) {
            vec4 foto = textureGrad(uEspejoV,uvV,dxV,dyV);
            vec3 entornoV = min(vec3(4.),foto.rgb) + cieloV * (1.-foto.a);
            reflejoV = mix(reflejoV,entornoV*vec3(.77,.89,.92),uDetalleV);
          }
        }
        float fresnelV = 0.145 + 0.84 * pow(1.-saturate(dot(normal, ojoV)), 5.);
        diffuseColor.a = min(fresnelV + 0.12,1.);
        outgoingLight = (reflejoV * fresnelV + 0.34 * outgoingLight) / diffuseColor.a;
        #include <opaque_fragment>`);
  };
  mat.cristal.customProgramCacheKey = () => 'aqf-vidrio-villa-1';
  variarSuelo(mat.ladera, false, 0.05);
  /* Pasos de piedra encajados en el césped: sombra de contacto (oclusión) alrededor de cada piedra
     (cesped.js). jardin.js pone su sitio: centro, giro y radios de la elipse que pisa cada una. */
  const N_PASOS = 13;
  const uPasos = S.uPasos = {
    uPasosA: { value: Array.from({ length: N_PASOS }, () => new THREE.Vector4(0, -999, 1, 0)) },
    uPasosB: { value: Array.from({ length: N_PASOS }, () => new THREE.Vector2(0.3, 0.3)) }
  };
  /* Ferralla: barras de acero corrugado con óxido (textura CC0 por pbr.js) que desaparecen bajo la gunita
     a medida que se proyecta: la misma frontera (uHorm, uSpan y el mismo ruido) con la que el vaso pinta
     el hormigón. También en su sombra (customDepthMaterial). */
  /* Y se coloca barra a barra: cada barra (instancia) tiene su turno (aRev, obra.js) y crece desde un extremo
     cuando le llega (uFer, de 0 a 1 en la fase 2). */
  const uFer = S.uFer = { value: 1 };
  function bajoGunita(material) {
    material.onBeforeCompile = function (sh) {
      sh.uniforms.uHorm = uV.uHorm; sh.uniforms.uSpan = uV.uSpan; sh.uniforms.uFer = uFer;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPosF;\n#ifdef USE_INSTANCING\nattribute float aRev; uniform float uFer;\n#endif')
        .replace('#include <begin_vertex>', ['#include <begin_vertex>',
          '#ifdef USE_INSTANCING',
          '{ float lr = clamp((uFer * 1.25 - aRev) / 0.2, 0.0, 1.0); lr = lr * lr * (3.0 - 2.0 * lr);',
          '  transformed.x = (transformed.x + 0.5) * lr - 0.5; transformed *= step(0.0005, lr); }',
          '#endif',
          '{ vec4 wF = vec4(transformed, 1.0);',
          '#ifdef USE_INSTANCING', '  wF = instanceMatrix * wF;', '#endif', '  vPosF = (modelMatrix * wF).xyz; }'].join('\n'));
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPosF; uniform float uHorm; uniform vec2 uSpan;\n' + GLSL_COMUN)
        .replace('#include <clipping_planes_fragment>', ['#include <clipping_planes_fragment>',
          '{ float nzF = ruido(vPosF.xz * 2.6 + vPosF.y * 3.0);',
          '  float sxF = (vPosF.x - uSpan.x + (nzF - 0.5) * 0.19) / max(uSpan.y - uSpan.x, 0.01);',
          '  if (sxF < uHorm * 1.2 - 0.1) discard; }'].join('\n'));
    };
  }
  bajoGunita(mat.ferralla);
  mat.ferrallaSombra = new THREE.MeshDepthMaterial();
  bajoGunita(mat.ferrallaSombra);
  mat.ferrallaSombra.customProgramCacheKey = function () { return 'aqf-ferralla-sombra'; };

  /* PBR con texturas CC0 (pbr.js). Hasta que llegan, el color plano de siempre; con texturas, el lienzo
     de losas y tarima sobra (solo queda como respaldo con file://). */
  const pbr = S.pbr = crearPBR(S);
  const pbrU = S.pbrU = {
    coronacion: inyectarPlanar(mat.coronacion, { clave: 'coronacion', tam: 1.2, contraste: 1.18, rug: [0.38, 0.8], normal: 1.2, porPieza: 1 }),
    suelo: inyectarPlanar(mat.suelo, { clave: 'suelo', tam: 2.4, contraste: 0.85, rug: [0.4, 0.85], normal: 1.1 }),
    revoco: inyectarPlanar(mat.revoco, { clave: 'revoco', tam: 2.2, contraste: 0.6, rug: [0.86, 1.0], normal: 0.7 }),
    revocoSombra: inyectarPlanar(mat.revocoSombra, { clave: 'revocoSombra', tam: 2.2, contraste: 0.6, rug: [0.86, 1.0], normal: 0.7 }),
    muro: inyectarPlanar(mat.muro, { clave: 'muro', tam: 2.2, contraste: 0.7, rug: [0.86, 1.0], normal: 0.8 }),
    madera: inyectarPlanar(mat.madera, { clave: 'madera', tam: 1.5, rug: [0.55, 0.9], normal: 1.0 }),
    // (ronda 5: triplanar, como el talud: en los flancos del montón la proyección planar giraba y hacía remolinos)
    tierra: inyectarPlanar(mat.tierra, { clave: 'tierra', tam: 1.3, rug: [0.85, 1.0], normal: 1.2, triplanar: true }),
    lona: inyectarPlanar(mat.vertices, { clave: 'lona', tam: 0.4, rug: [0.72, 0.95], normal: 0.8, aoLiso: 0.79 }),
    ferralla: inyectarPlanar(mat.ferralla, { clave: 'ferralla', tam: 0.5, contraste: 0.9, rug: [0.55, 1.0], normal: 0.6 }),
    piedra: inyectarPlanar(mat.piedraCamino, { clave: 'piedra', tam: 0.9, contraste: 1.3, rug: [0.55, 0.95], normal: 1.2, porPieza: 1 })
  };
  // Piezas de albardilla de 80 cm, con juntas de mortero de 6 mm. Comparten
  // los mapas de cal y las luces del revoco sin dibujar juntas en la fachada.
  mat.albardilla = mat.revocoSombra.clone();
  mat.albardilla.onBeforeCompile = function (sh, r) {
    mat.revocoSombra.onBeforeCompile.call(this, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `
      float piezaAlb = vPosP.x / 0.8 + 0.5;
      float juntaAlb = abs(fract(piezaAlb + 0.5) - 0.5)*0.8;
      float pxAlb = max(fwidth(vPosP.x),0.0005);
      float lineaAlb = (1.0-smoothstep(0.002,0.004+pxAlb*0.53,juntaAlb)) * min(1.0,0.009/pxAlb);
      float granoAlb = fract(0.617 * floor(piezaAlb));
      diffuseColor.rgb *= mix(vec3(0.87,0.84,0.79),vec3(1.0,0.98,0.94),granoAlb)*(1.0-0.52*lineaAlb);
      #include <roughnessmap_fragment>`);
  };
  mat.albardilla.customProgramCacheKey = () => 'aqf-albardilla';
  // talud de la excavación (obra.js): la misma tierra, más oscura y húmeda cuanto más hondo (color de vértice)
  mat.talud = std({ color: '#917C64', map: texTierra, roughness: 1, vertexColors: true });
  pbrU.talud = inyectarPlanar(mat.talud, { clave: 'talud', tam: 1.3, rug: [0.85, 1.0], normal: 1.2, triplanar: true });
  S.conTexturas = !!window.AQF3D_RECURSOS;
  if (S.conTexturas) {
    mat.coronacion.map = null; mat.suelo.map = null; mat.madera.map = null; mat.tierra.map = null; mat.talud.map = null;
  }
  /* Césped (cesped.js): después de inyectar la tierra, que clona para el borde irregular de la obra */
  crearCesped(S, mat);
  /* Coronación y pavimento según el acabado elegido: piedra (travertino y caliza) o madera (tarima) */
  let juegoCoronacion = null;
  S.texturasCoronacion = function (madera) {
    const clave = madera ? 'madera' : 'piedra';
    if (!S.conTexturas || clave === juegoCoronacion) return S.promesaCoronacion || Promise.resolve();
    juegoCoronacion = clave;
    const res = pbr.res('1k');
    const a = pbr.cargar(madera ? 'madera-tecnica' : 'travertino', res), b = pbr.cargar(madera ? 'madera-tecnica' : 'caliza-pavimento', res);
    // ronda 4: al cambiarla en el configurador, las texturas nuevas se suben en reposo antes de asignarse (al
    // entrar, las sube subirPorPartes antes del primer fotograma)
    const subir = (ms) => (S.marcas && S.marcas.listo && S.subirTexturas ? S.subirTexturas(ms) : Promise.resolve()).then(() => ms);
    return (S.promesaCoronacion = Promise.all([a, b]).then(subir).then(([mc, ms]) => {
      if (juegoCoronacion !== clave) return;
      pbrU.coronacion.uPEsc.value = 1 / (madera ? 1.5 : 1.2);
      pbrU.suelo.uPEsc.value = 1 / (madera ? 1.5 : 2.4);
      pbr.asignar(pbrU.coronacion, mc); pbr.asignar(pbrU.suelo, ms);
    }));
  };
  /* Lo que se ve al entrar. Gresite, piedra y tarima a 1k en escritorio y 512 en móviles. */
  S.cargarTexturas = function () {
    if (!S.conTexturas) return Promise.resolve();
    return Promise.all([
      pbr.cargar('gresite-mosaico', pbr.res('1k')).then((m) => {
        if (!m) return;
        uV.uGresCol.value = m.map || RELLENO.col; uV.uGresNor.value = m.normalMap || RELLENO.nor; uV.uGresArm.value = m.armMap || RELLENO.arm;
        uV.uGresMedia.value = m.media; uV.uGresUsa.value = m.map && m.armMap ? 1 : 0;
        S.despertar && S.despertar();
      }),
      pbr.cargar('revoco-blanco', '512').then((m) => { pbr.asignar(pbrU.revoco, m); pbr.asignar(pbrU.revocoSombra, m); pbr.asignar(pbrU.muro, m); }),
      S.texturasCesped(),
      S.texturasPalmera && S.texturasPalmera(),
      pbr.cargar('travertino', '512').then((m) => pbr.asignar(pbrU.piedra, m)),
      S.texturasCoronacion(S.coronacionMadera),
      S.cargarAtrezo && S.cargarAtrezo()
    ]);
  };
  /* Lo que apenas se ve al entrar (la lona de la sombrilla, la madera de las tumbonas, la corteza del olivo y, en
     escritorio, las gazanias y la mesa de la terraza): después del primer fotograma completo (aqf:3d-listo), con
     el material fundiéndose de su color liso a la textura en 0,8 s. En el móvil eran 590 kB de los 1,7 MB de
     texturas y modelos que bajaban antes del primer fotograma. */
  let promesaDiferidas = null;
  const subirYAsignar = (u) => (m) => (S.subirTexturas ? S.subirTexturas([m], true) : Promise.resolve()).then(() => pbr.asignar(u, m, true));
  S.cargarDiferidas = function () {
    if (!S.conTexturas) return Promise.resolve();
    S.marca('diferidas');
    return (promesaDiferidas ||= Promise.all([
      // ronda 3 (TBT): subidas a la GPU en reposo antes de asignarse (antes, en el primer fotograma que las usaba)
      pbr.cargar('lona-tecnica', '512').then(subirYAsignar(pbrU.lona)),
      pbr.cargar('madera-tecnica', '512').then(subirYAsignar(pbrU.madera)),
      S.texturasArboles && S.texturasArboles(),
      S.cargarAtrezoExtra && S.cargarAtrezoExtra()
    ]));
  };
  /* La obra (tierra, gunita), solo al acercarse a su sección */
  let promesaObra = null;
  S.cargarObra = function () {
    if (!S.conTexturas) return Promise.resolve();
    if (!promesaObra) S.marca('obra');
    if (S.cargarAtrezoObra) S.cargarAtrezoObra();
    // en el móvil, el hormigón y la tierra de la obra salen de su ruido de procedimiento (los 940 kB de sus
    // texturas no se notan en una pantalla pequeña y dejan el 3D del móvil por debajo de 3 MB)
    const sinObraPBR = S.calidad && S.calidad.movil;
    return (promesaObra ||= Promise.all([sinObraPBR ? null : pbr.cargar('hormigon-proyectado', '512'), sinObraPBR ? null : pbr.cargar('tierra-talud', '512'),
      sinObraPBR ? null : pbr.cargar('tierra', '512'), pbr.cargar('acero-oxidado', '512')])
      // ronda 4: primero se suben a la GPU (en reposo, de una en una) y luego se asignan; antes se asignaban al
      // llegar y la tierra del césped, que siempre está a la vista, las subía en el siguiente fotograma (40 ms de
      // texSubImage2D en pleno scroll a 1440)
      .then((ms) => (S.subirTexturas ? S.subirTexturas(ms) : Promise.resolve()).then(() => ms))
      .then(([h, t, ti, ac]) => {
        pbr.asignar(pbrU.ferralla, ac);
        if (h && t) {
          uV.uHormCol.value = h.map || RELLENO.col; uV.uHormNor.value = h.normalMap || RELLENO.nor; uV.uHormMedia.value = h.media;
          uV.uTierraCol.value = t.map || RELLENO.col; uV.uTierraNor.value = t.normalMap || RELLENO.nor; uV.uTierraMedia.value = t.media;
          uV.uObraUsa.value = 1;
        }
        pbr.asignar(pbrU.tierra, ti); pbr.asignar(pbrU.talud, ti); S.texturaTierraCesped(ti);
        S.despertar && S.despertar();
      }));
  };

  /* Agua del canal del desbordante: lámina física (Fresnel del agua, reflejo del cielo) con la brisa de la
     piscina más una corriente que corre hacia los sumideros, y la línea de espuma donde cae la lámina del rebose */
  mat.aguaCanal.onBeforeCompile = function (sh) {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uZCanal = mat.aguaCanal.userData.uZCanal;
    sh.uniforms.uChorroCanal = S.matDesborde.uniforms.uChorro;
    sh.uniforms.uLedCanal = U.uLed; sh.uniforms.uColCanal = U.uLedCol;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundoC;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundoC = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', ['#include <common>', 'varying vec3 vMundoC; uniform float uTime, uZCanal, uChorroCanal, uLedCanal; uniform vec3 uColCanal;', GLSL_COMUN].join('\n'))
      .replace('#include <map_fragment>', ['#include <map_fragment>',
        // El chorro cae 8 cm dentro del canal. Al abrir el rebose tanto el
        // rocío como la espuma siguen el pie de la lámina hacia fuera.
        'float dzC = abs(vMundoC.z - uZCanal - 0.08 * (1.0 + uChorroCanal));',
        'float remC = ruido(vec2(vMundoC.x * 7.0 - uTime * 0.9, dzC * 14.0 - uTime * 3.8));',
        'float burbC = ruido(vec2(vMundoC.x * 39.0 + remC, dzC * 41.0 - uTime * 8.0));',
        'float espC = (1.0 - smoothstep(0.025, 0.085 + 0.14 * remC, dzC)) * (0.44 + 0.56 * burbC);',
        'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.95, 0.96), espC * 0.85);'].join('\n'))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += espC * uLedCanal * (uColCanal * 0.084 + vec3(0.022));')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.6, espC);')
      .replace('#include <normal_fragment_maps>', ['#include <normal_fragment_maps>',
        '{ vec2 gC = oleajePiscina(vMundoC.xz, uTime, 0.8).yz;',
        // la corriente: rizos que corren a lo largo del canal
        '  float fC = ruido(vec2(vMundoC.x * 3.0 - uTime * 0.7, vMundoC.z * 9.0)) - 0.5;',
        '  gC += vec2(0.06 * fC, 0.1 * (ruido(vec2(vMundoC.x * 5.0 - uTime * 1.1, vMundoC.z * 12.0 + 4.0)) - 0.5));',
        '  normal = normalize((viewMatrix * vec4(normalize(vec3(-gC.x, 1.0, -gC.y)), 0.0)).xyz); }'].join('\n'));
  };
  mat.aguaCanal.userData.uZCanal = { value: 0 };
  mat.aguaCanal.customProgramCacheKey = function () { return 'aqf-canal-2'; };
  // Batimetría de las calas. Se interpolan las mallas de la costa en una rejilla de
  // 2 m y se conserva la cota más alta. 160 KiB, sin pasadas de render ni lecturas de GPU.
  function mapaFondoMarino() {
    const w = 512, h = 160, datos = new Uint8Array(w * h * 2);
    for (const costa of [S.laderaMar, S.cabo, S.caboEste]) {
      if (!costa) continue;
      const { attributes, parameters } = costa.geometry;
      const p = attributes.position, nx = parameters.widthSegments, nz = parameters.heightSegments;
      const fila = nx + 1;
      const zFin = p.getZ(nz * fila);
      let a = 0;
      for (let j = 0; j < h; j++) {
        const z = 2 * j + 1;
        if (z < p.getZ(0) || z > zFin) continue;
        while (a + 1 < nz && p.getZ((a + 1) * fila) < z) a++;
        const base = a * fila;
        const v = (z - p.getZ(base)) / (p.getZ(base + fila) - p.getZ(base));
        // El lecho se pierde en profundidad al final de la malla, sin bordes rectos.
        const caida = Math.pow(Math.max(0, 1 - (zFin - z) / (costa === S.laderaMar ? 75 : 12)), 2) * 17;
        let b = base;
        for (let i = 0; i < w; i++) {
          const x = 2 * i + 1 - 640;
          if (x < p.getX(base) || x > p.getX(base + nx)) continue;
          while (b + 1 < base + nx && p.getX(b + 1) < x) b++;
          const u = (x - p.getX(b)) / (p.getX(b + 1) - p.getX(b));
          const iz = p.getY(b + fila), de = p.getY(b + 1);
          const y = u + v < 1 ? (1 - u - v) * p.getY(b) + iz * v + de * u
            : (u + v - 1) * p.getY(b + fila + 1) + iz * (1 - u) + de * (1 - v);
          const d = Math.min(x - p.getX(base), p.getX(base + nx) - x);
          const corte = Math.pow(Math.max(0, 1 - d / 24), 2) * 9;
          const k = (j * w + i) * 2;
          datos[k] = Math.max(datos[k], Math.min(255, Math.round((y - S.mar.position.y + 16 - caida - corte) * 15)));
        }
      }
    }
    // Distancia horizontal a tierra en octavos de metro, para que las franjas de espuma
    // de los acantilados no se reduzcan a un solo píxel. Barrido en ambos sentidos.
    for (let k = 1; k < datos.length; k += 2) datos[k] = datos[k-1] >= 240 ? 0 : 255;
    for (const sentido of [1,-1]) {
      const dx = sentido * 2, dz = w * dx;
      for (let j = 1; j < h - 1; j++) {
        const fila = sentido > 0 ? j : h - 1 - j;
        let k = 2 * (fila * w + (sentido > 0 ? 1 : w - 2)) + 1;
        for (let i = 1; i < w - 1; i++, k += dx) {
          datos[k] = Math.min(datos[k], datos[k-dx] + 16, datos[k-dz] + 16,
            datos[k-dz-dx] + 23, datos[k-dz+dx] + 23);
        }
      }
    }
    const tex = new THREE.DataTexture(datos, w, h, THREE.RGFormat);
    tex.generateMipmaps = true;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.needsUpdate = true;
    return tex;
  }
  // Oleaje de Gerstner, con dispersión de aguas profundas (ω = √(g·k)) y bandas de viento
  // cruzadas. El material conserva el Fresnel del agua, el reflejo del cielo y la luz directa.
  let fondoMarino;
  U.uDerrota = { value: new THREE.Vector4() };
  U.uFondeo = { value: new THREE.Vector2() };
  U.uPueblo = { value: null };
  mat.mar.onBeforeCompile = function (sh) {
    sh.uniforms.uDerrota = U.uDerrota;
    sh.uniforms.uFondeo = U.uFondeo;
    sh.uniforms.uPueblo = U.uPueblo;
    sh.uniforms.uFondoMar = { value: fondoMarino ||= mapaFondoMarino() };
    sh.uniforms.uTime = U.uTime; sh.uniforms.uNight = U.uNight; sh.uniforms.uOlas = { value: texOlas }; sh.uniforms.uDetalle = U.uDetalle;
    sh.uniforms.uNieblaAnillo = U.uNieblaAnillo; sh.uniforms.uAnilloOn = U.uAnilloOn;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundoM;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundoM = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', [
        '#include <common>',
        'varying vec3 vMundoM; uniform float uTime, uNight, uDetalle;',
        'uniform sampler2D uOlas, uFondoMar;',
        'uniform vec4 uDerrota;',
        'uniform vec2 uFondeo;',
        'uniform sampler2D uPueblo;',
        GLSL_NIEBLA_PARS,
        // Manchas de calma y ráfagas estiradas por el poniente, de 5 a 200 m.
        'float vientoMar(vec2 p, float t) {',
        '  vec2 q = mat2(0.91,0.41,-0.41,0.91) * p - vec2(t * 1.32, t * 0.13);',
        '  vec3 racha = texture(uOlas, q / vec2(5800.0,2140.0)).rgb;',
        '  q += (racha.rg - 0.5) * 27.0;',
        '  float n = racha.b * 0.50 + texture(uOlas, q / vec2(1520.0,501.0)).b * 0.33',
        '          + texture(uOlas, q / vec2(720.0,131.0)).b * 0.17;',
        '  return smoothstep(0.25, 0.76, n);',
        '}',
        // (dirección de avance en grados de atan2(z, x), longitud de onda en m, empinamiento k·A, fase): mar de
        // fondo hacia la costa y mar de viento abierto ±75° (ronda 3: con las largas casi paralelas y empinadas, el
        // mar de la portada se leía como pana). Menos empinadas las largas, fases sin orden
        'const vec4 ONDAS_MAR[12] = vec4[](vec4(-100.0, 62.0, 0.022, 0.0), vec4(-64.0, 41.0, 0.026, 4.1), vec4(-139.0, 27.0, 0.03, 2.3),',
        '  vec4(-31.0, 17.0, 0.036, 5.6), vec4(-168.0, 11.0, 0.042, 0.9), vec4(-83.0, 7.3, 0.05, 3.7), vec4(-12.0, 4.9, 0.05, 1.6),',
        '  vec4(-122.0, 3.3, 0.052, 6.0), vec4(-54.0, 2.2, 0.05, 2.8), vec4(-152.0, 9.1, 0.032, 4.9), vec4(-95.0, 5.7, 0.04, 0.3),',
        '  vec4(-36.0, 2.9, 0.045, 3.1));',
        'vec3 normalMar(vec2 p, float t, float px, float viento) {',
        '  vec3 n = vec3(0.0, 1.0, 0.0);',
        // crestas que no son rectas: el punto se desplaza con un campo suave de 10-25 m (las largas, más) y cada tren
        // va en grupos (su amplitud sube y baja a lo largo de cientos de metros), como el mar de verdad
        '  vec2 alabeo = (texture(uOlas, p / 480.0 + vec2(t * 0.0021, -t * 0.0013)).rg - 0.5) * 8.0;',
        '  vec4 grupos = texture(uOlas, p / 520.0 + vec2(-t * 0.0017, t * 0.0011) + 0.61);',
        '  for (int i = 0; i < 12; i++) {',
        '    vec4 o = ONDAS_MAR[i];',
        '    float a = radians(o.x), k = 6.2831853 / o.y, w = sqrt(9.81 * k);',
        '    vec2 D = vec2(cos(a), sin(a));',
        // las que miden menos de 4-11 píxeles se apagan: de lejos el rizado pierde contraste en vez de quedarse con
        // el mismo tamaño en pantalla de arriba abajo; las cortas crecen donde sopla
        '    float g = 0.5 + 0.5 * sin(6.2831853 * grupos.b * (1.3 + 0.41 * float(i)) + float(i) * 1.7 + grupos.r * 2.0);',
        '    float kA = o.z * smoothstep(2.4, 6.5, o.y / px) * (o.y < 6.0 ? mix(0.24, 0.96, viento) : 0.48) * mix(0.35, 1.45, g);',
        '    float f = k * dot(D, p + alabeo * min(o.y / 20.0, 1.0)) - w * t + o.w;',
        '    n.xz -= D * (kA * cos(f));',
        '    n.y -= 0.6 * kA * sin(f);',
        '  }',
        // Rizos de 20 cm a 1 m con mipmaps. Dos direcciones distintas rompen la cuadrícula.
        '  const mat2 rot = mat2(0.8,0.6,-0.6,0.8);',
        '  vec2 r1 = texture(uOlas, rot * p / vec2(36.0,14.0) + vec2(t * 0.007, t * 0.033)).rg - 0.5;',
        '  vec2 r2 = texture(uOlas, transpose(rot) * p / vec2(18.0,7.0) + vec2(-t * 0.016, t * 0.044)).rg - 0.5;',
        '  n.xz -= (transpose(rot) * r1 + rot * r2 * 0.72 * uDetalle) * mix(0.071, 0.41, viento);',
        '  return normalize(n);',
        '}'
      ].join('\n'))
      .replace('#include <map_fragment>', [
        '#include <map_fragment>',
        'float vientoM = vientoMar(vMundoM.xz, uTime);',
        'float espumaM = 0.0;',
        '{ vec2 p = vMundoM.xz;',
        '  vec2 uv = (p + vec2(640.0,0.0)) / vec2(1024.0,320.0);',
        '  vec2 mapa = texture(uFondoMar, uv).rg;',
        '  float franja = 1.0 - smoothstep(0.467,0.5, abs(uv.x - 0.5));',
        '  float rompiente = mix(31.875,mapa.g * 31.875,franja);',
        '  float fondo = max(0.0, 16.0 - mapa.r * 17.0 * franja);',
        '  fondo = min(fondo, rompiente * (0.25 + 0.30 * smoothstep(10.0,30.0,rompiente)));',
        // Crestas breves a barlovento, estiradas hacia la costa y filtradas con la distancia.
        '  vec2 cresta = mat2(0.91,0.41,-0.41,0.91) * p - vec2(uTime * 0.23,-uTime * 0.91);',
        '  vec3 escama = texture(uOlas, cresta / vec2(112.0,20.0) + 0.17).rgb;',
        '  float rizos = texture(uOlas, cresta / vec2(38.0,9.0) - 0.04 * escama.rg).b;',
        '  float blanco = smoothstep(0.715,0.98,escama.b * 0.63 + rizos * 0.37) * vientoM;',
        // Dispersión en agua profunda y luz que vuelve del lecho arenoso o de la posidonia.
        // Se absorben antes los rojos y a más profundidad también los verdes.
        '  diffuseColor.rgb *= vec3(0.34,0.56,0.83) * mix(0.86,1.13,vientoM);',
        // Tomar las derivadas antes de la bifurcación de la orilla. De lejos
        // la espuma y la arena quedaban fijadas al nivel de máximo detalle.
        '  vec2 dxMar = dFdx(p), dyMar = dFdy(p);',
        '  if (fondo < 15.9) {',
        '    vec3 arrecife = textureGrad(uOlas, p / 410.0, dxMar / 410.0, dyMar / 410.0).rgb;',
        '    vec2 rompe = p + (arrecife.rg - 0.5) * 4.0;',
        '    float grano = textureGrad(uOlas, rompe / 126.0 + 0.3, dxMar / 126.0, dyMar / 126.0).b;',
        '    float detalle = textureGrad(uOlas, rompe / 40.0 - 0.03 * arrecife.rg, dxMar / 40.0, dyMar / 40.0).b;',
        '    float arena = smoothstep(0.34,0.54,arrecife.b * 0.48 + grano * 0.32 + detalle * 0.20);',
        '    float h = fondo * (1.18 - grano * 0.36);',
        '    vec3 retorno = vec3(0.43,0.56,0.37) * exp(-vec3(0.89,0.214,0.17) * h);',
        '    retorno *= mix(vec3(0.23,0.34,0.41),vec3(1.0),arena);',
        '    retorno += vec3(0.0,0.23,0.12) * (1.0 - smoothstep(0.0,19.5,rompiente));',
        '    diffuseColor.rgb += retorno * (1.0 - smoothstep(9.0,15.9,fondo));',
        // Pequeños trenes de espuma se acercan a la playa. Las crestas se fragmentan al romper.
        '    vec2 tamRotura = vec2(55.0,22.0);',
        '    float rotura = textureGrad(uOlas, rompe / tamRotura + vec2(0.0,uTime * 0.04),dxMar / tamRotura,dyMar / tamRotura).b;',
        '    float pulso = 0.5 + 0.5 * cos(rompiente * 1.16 + uTime * 1.42 + grano * 2.4 + detalle);',
        '    float frente = smoothstep(0.62,1.1,pulso + (rotura - 0.5) * 0.68);',
        '    espumaM = max((1.0 - smoothstep(0.3,2.6,rompiente)), frente * (1.0 - smoothstep(1.2,8.0,rompiente)));',
        '    espumaM *= mix(0.36,1.0,rotura);',
        '  }',
        '  espumaM = max(espumaM, blanco * 0.66);',
        // Coordenadas locales del casco. La estela se deshace al quedar atrás y el
        // reflejo de las velas se rompe con el mismo rizado que ilumina las crestas.
        '  vec2 rel = p-uDerrota.xy;',
        '  vec2 boya = p-uFondeo;',
        '  if (dot(boya,boya)<900.0) {',
        '    vec2 h = mat2(0.90,0.44,-0.44,0.90)*boya;',
        '    diffuseColor.rgb *= 0.21+0.79*smoothstep(0.2,1.0,length(h/vec2(5.3,3.8)));',
        '    h.x += (escama.r-0.5)*3.1;',
        '    float brillo = (1.0-smoothstep(0.0,2.4,abs(h.x)))*(1.0-smoothstep(0.0,16.0,abs(h.y+2.0)));',
        '    diffuseColor.rgb += vec3(0.23)*brillo*smoothstep(0.4,0.68,rizos);',
        '  }',
        '  if (dot(rel,rel)<22500.0) {',
        '    vec2 d = uDerrota.zw;',
        '    float l = 4.3-dot(rel,d), ancho = abs(dot(rel,vec2(-d.y,d.x)));',
        '    float rastro = (1.0-smoothstep(0.1,1.8,abs(ancho-0.31*l+rizos-0.5))) * (1.0-smoothstep(4.0,38.0,l));',
        '    espumaM = max(espumaM,rastro*smoothstep(-0.2,3.8,l)*(0.16+0.38*rizos));',
        '    vec2 ojo = normalize(cameraPosition.xz-uDerrota.xy);',
        '    float pie = dot(rel,ojo);',
        '    float destello = abs(dot(rel,vec2(-ojo.y,ojo.x)) + (escama.r-0.5)*(5.0+abs(pie)*0.16));',
        '    float vela = (1.0-smoothstep(0.9,5.5,destello))*smoothstep(-2.0,9.0,pie)*(1.0-smoothstep(4.0,125.0,pie));',
        '    diffuseColor.rgb += vec3(0.39,0.44,0.47) * vela * smoothstep(0.31,0.71,rizos);',
        '    diffuseColor.rgb *= 0.31+0.69*smoothstep(0.35,1.25,length(rel/vec2(6.6,4.0)));',
        '  }',
        '  diffuseColor.rgb *= 1.0 + 0.21 * (escama.g - 0.5) + 0.29 * (rizos - 0.5);',
        '  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.91,0.97,1.0),espumaM); }'
      ].join('\n'))
      .replace('#include <roughnessmap_fragment>', [
        '#include <roughnessmap_fragment>',
        'float distMar = length(cameraPosition - vMundoM);',
        // de noche, más rugoso: los destellos de la luna se juntan en una estela ancha y tenue (ronda 3: con × 1,9
        // era lo más brillante del cuadro y competía con la piscina)
        'roughnessFactor = mix(0.073, 0.16, smoothstep(70.0, 1700.0, distMar)) * mix(0.84, 1.33, vientoM) * mix(1.0, 2.35, uNight);',
        'roughnessFactor = mix(roughnessFactor,0.76,espumaM);'
      ].join('\n'))
      // Comprimir la luz lunar manteniendo el tinte azulado y el rizado dentro de la estela.
      .replace('#include <lights_fragment_end>', [
        '#include <lights_fragment_end>',
        // En incidencia rasante las crestas se tapan entre ellas y se pierde parte
        // del reflejo especular del cielo. El sol sigue marcando su rumbo en el agua.
        'float rasanteM = smoothstep(0.04,0.47,abs(cameraPosition.y - vMundoM.y) / distMar);',
        'float sombraM = mix(0.23,0.75,rasanteM) * mix(0.74,1.15,vientoM);',
        'vec3 lunaM = vec3(0.034,0.045,0.064) * (0.50 + vientoM + 0.44 * normal.x);',
        'reflectedLight.directSpecular = min(reflectedLight.directSpecular * mix(0.84,0.3,uNight), mix(vec3(34.0),lunaM,uNight));',
        'reflectedLight.indirectSpecular = min(reflectedLight.indirectSpecular * mix(sombraM,0.43,uNight), mix(vec3(4.0),lunaM * 2.8,uNight));',
        // Los reflejos de las casas se estiran hacia la cámara. Solo se ven
        // frente a las laderas iluminadas, rotos por las crestas en primer plano.
        'if(uNight>0.001 && vMundoM.z>215.0 && vMundoM.x<0.0){',
        '  vec2 relM = vMundoM.xz-cameraPosition.xz;',
        '  vec3 rizoM = textureLod(uOlas,vec2(relM.x+1.6*relM.y,distMar)/vec2(1400.0,860.0)+vec2(0.0,0.006*uTime),2.6).rgb;',
        '  float rumboM = (-relM.x/relM.y-0.75)*0.25 + 0.012*(rizoM.r-0.5);',
        '  float ventanaM = textureLod(uPueblo,vec2(rumboM,0.5),0.0).r;',
        '  float cercaM = smoothstep(410.0,1460.0,distMar)*(1.0-smoothstep(1860.0,2950.0,distMar));',
        '  float roturaM = smoothstep(0.41,0.72,rizoM.g * 0.8 + rizoM.b * 0.2);',
        '  reflectedLight.indirectSpecular += vec3(0.042,0.018,0.005)*uNight*ventanaM*ventanaM*cercaM*roturaM;',
        '}'
      ].join('\n'))
      .replace('#include <fog_fragment>', [
        '#ifdef USE_FOG',
        '  float fogFactor = smoothstep(fogNear, fogFar, distMar);',
        // de noche, sin el halo de la luna en la bruma del mar (el anillo de niebla lo toma del cielo y pintaba una
        // columna blanca hacia la luna, lo más brillante del cuadro; ronda 3)
        '  vec3 nieblaM = nieblaRumbo(vMundoM, fogColor);',
        '  nieblaM = mix(nieblaM, min(nieblaM, fogColor * 1.8 + 0.01), uNight);',
        '  gl_FragColor.rgb = mix(gl_FragColor.rgb, nieblaM, fogFactor * mix(0.46, 0.88, uNight));',
        '#endif'
      ].join('\n'))
      .replace('#include <normal_fragment_maps>', [
        '#include <normal_fragment_maps>',
        '{ float px = max(length(fwidth(vMundoM.xz)), 1e-3);',
        '  vec3 nM = normalMar(vMundoM.xz, uTime, px, vientoM);',
        '  normal = normalize((viewMatrix * vec4(nM, 0.0)).xyz); }'
      ].join('\n'));
  };
  mat.mar.customProgramCacheKey = function () { return 'aqf-mar-9'; };

  /* Vaso: material físico de three (luz del cielo, sol, sombras y niebla de la escena) con el gresite PBR
     (base.js: paleta del configurador + textura CC0 con la junta hundida, su sombra y el esmalte) y la
     obra por fases inyectados: tierra, gunita (hormigón proyectado), lámina impermeable y gresite.
     El esmalte es una capa de barniz (clearcoat) suave que solo llevan las teselas, no la junta.
     Bajo el agua no se pinta: lo dibuja la lámina (optica.js), que traza el vaso a través del agua.
     Justo encima del agua, una franja mojada (más oscura y brillante) que sube y baja con el oleaje. */
  const uV = {
    uAgua: { value: 1 }, uNivel: { value: -0.14 }, uExc: { value: 1 }, uPolvo: { value: 0 },
    uTA: { value: C('#24B3C2') }, uTB: { value: C('#43C7D3') }, uTC: { value: C('#158DA0') }, uJunta: { value: C('#D0EBEE') }, uFondo: { value: C('#077A8E') },
    uTA0: { value: C('#24B3C2') }, uTB0: { value: C('#43C7D3') }, uTC0: { value: C('#158DA0') }, uJunta0: { value: C('#D0EBEE') }, uOlaG: { value: new THREE.Vector4(0, -4, 8, 0) },
    uHorm: { value: 1 }, uImp: { value: 1 }, uGres: { value: 1 }, uSpan: { value: new THREE.Vector2(-4, 4) },
    uLeds: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
    uTierra: { value: C('#8E7A62') }, uHormigon: { value: C('#94958F') }, uLamina: { value: C('#8FA9B6') },
    uGresCol: { value: RELLENO.col }, uGresNor: { value: RELLENO.nor }, uGresArm: { value: RELLENO.arm }, uGresUsa: { value: 0 }, uGresMedia: { value: 0.4 },
    uHormCol: { value: RELLENO.col }, uHormNor: { value: RELLENO.nor }, uTierraCol: { value: RELLENO.col }, uTierraNor: { value: RELLENO.nor },
    uObraUsa: { value: 0 }, uHormMedia: { value: 0.5 }, uTierraMedia: { value: 0.5 },
    uMitad: { value: new THREE.Vector3(4, 2, 0.6) }   // medio largo, medio ancho y centro (z) del vaso (excavación irregular)
  };
  /* Excavación (vértice): la máquina avanza de la zona de pie a la honda y deja una rampa; hasta que llega la
     gunita, las paredes salen hacia fuera y el fondo hacia abajo con un ruido de 2 a 12 cm (la tierra
     excavada no es lisa). El desplazamiento solo depende de la posición, así que el suelo y las paredes, que
     comparten aristas, se mueven igual y no se abren grietas. Lo usan el vaso y su sombra. */
  const GLSL_EXCAVAR = [
    'uniform float uExc, uHorm; uniform vec2 uSpan; uniform vec3 uMitad;',
    GLSL_COMUN,
    'vec3 excavar(vec3 p) {',
    '  float sxE = (p.x - uSpan.x) / max(uSpan.y - uSpan.x, 0.01);',
    '  float kE = clamp((uExc * 1.35 - sxE) / 0.35, 0.0, 1.0); kE = kE * kE * (3.0 - 2.0 * kE);',
    '  p.y = min(p.y * kE, -0.004 * uExc);',
    '  float gun = smoothstep(-0.06, 0.06, uHorm * 1.2 - 0.1 - sxE);',
    '  float hondo = smoothstep(0.0, 0.28, -p.y) * (1.0 - gun) * step(0.001, uExc);',
    '  float a1 = ruido(p.xz * 1.7 + p.y * 2.3), a2 = ruido(p.xz * 4.9 + p.y * 5.1 + 17.0);',
    // talud de pala: 4-20 cm de entrantes y salientes y las marcas verticales de los dientes del cazo
    '  float a = 0.04 + 0.11 * a1 + 0.045 * a2 + 0.025 * max(0.0, sin((p.x + p.z) * 7.0 + a1 * 4.0));',
    '  float ex = sign(p.x) * smoothstep(uMitad.x - 0.45, uMitad.x - 0.01, abs(p.x));',
    '  float zc = p.z - uMitad.z, ez = sign(zc) * smoothstep(uMitad.y - 0.45, uMitad.y - 0.01, abs(zc));',
    '  return p + vec3(ex * a, -(0.012 + 0.05 * a1 * a2 + 0.025 * a2), ez * a) * hondo;',
    '}',
    // en el mundo (los peldaños comparten material y van escalados): el desplazamiento vuelve a lo local
    'vec3 excavarLocal(vec3 t) { vec3 w = (modelMatrix * vec4(t, 1.0)).xyz; return t + inverse(mat3(modelMatrix)) * (excavar(w) - w); }'
  ].join('\n');
  var matVaso = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.07 });
  matVaso.uniforms = uV;          // obra.js mueve estos uniformes como antes
  // La humedad sigue el borde del vaso, también al cambiar sus medidas. Se lee el nivel real
  // para que la piedra esté seca mientras se coloca y se oscurezca solo al terminar el llenado.
  for (const superficie of [mat.coronacion, mat.suelo]) {
    const planar = superficie.onBeforeCompile;
    superficie.onBeforeCompile = function (sh, r) {
      planar.call(this, sh, r);
      Object.assign(sh.uniforms, {
        uMitad: uV.uMitad, uNivel: uV.uNivel, uAgua: uV.uAgua,
        uLeds: uV.uLeds, uLedOn: U.uLedOn, uLedCol: U.uLedCol
      });
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform vec3 uMitad;
          uniform float uNivel, uAgua;
          uniform vec3 uLeds[4], uLedCol;
          uniform vec4 uLedOn;
          // Luz que sale por la lámina junto a cada foco. Se integra en el material
          // que la recibe, con su color, sus juntas y su oclusión ambiental.
          float reboteLed(vec2 p, vec3 foco) {
            vec2 d = p - foco.xz;
            return 1.0 / (1.0 + 0.46 * dot(d, d));
          }
          ${GLSL_COMUN}`)
        .replace('#include <roughnessmap_fragment>', `
          vec2 delta = abs(vPosP.xz - vec2(0.0, uMitad.z)) - uMitad.xy;
          float borde = length(max(delta, 0.0));
          float aguaAlta = smoothstep(-0.26, -0.13, uNivel) * uAgua;
          float pxB = max(length(fwidth(vPosP.xz)),0.0001);
          float mancha = ruido(vPosP.xz * 4.5) * 0.62
            + mix(ruido(vPosP.xz * 24.0),0.5,smoothstep(0.016,0.07,pxB))*0.28
            + mix(ruido(vPosP.xz * 90.0),0.5,smoothstep(0.004,0.028,pxB))*0.1;
          float huella = smoothstep(0.43, 0.59, mancha - borde * 0.29);
          float salpica = aguaAlta * (1.0 - smoothstep(0.035, 0.19, vPosP.y));
          // Salpicaduras sobre las zonas aún porosas. Su posición se fija en
          // centímetros del mundo y su contorno se filtra al alejar la cámara.
          float gota = 0.0;
          vec2 pendiente = vec2(0.0);
          if (borde < 0.95 && pxB < 0.035 && vNorP.y > 0.75 && salpica > 0.0) {
            vec2 celB = vPosP.xz*15.0;
            ivec2 idB = ivec2(floor(celB));
            float semB = azarCelda(idB);
            vec2 centroB = 0.28 + 0.44 * vec2(azarCelda(idB+ivec2(4,17)),azarCelda(idB+ivec2(37,8)));
            vec2 qB = (fract(celB)-centroB)*vec2(1.0+0.6*semB,1.0);
            float rB = 0.047 + 0.19*semB*semB;
            float aaB = 0.015 + 5.2*pxB;
            // Una gota menor que un píxel aún humedece la piedra, pero ya
            // no produce el destello de una lente entera al mover la cámara.
            float coberturaB = min(1.0, rB / aaB);
            gota = (1.0-smoothstep(rB-aaB,rB+aaB,length(qB))) * salpica * coberturaB
              * (1.0-smoothstep(0.009,0.035,pxB)) * smoothstep(0.22,0.37,mancha-0.32*borde);
            pendiente = qB * (0.36*gota*coberturaB/rB);
          }
          float humeda = salpica * (1.0 - smoothstep(0.06, 0.84, borde))
            * (0.14 + 0.71 * huella + 0.15*(1.0-smoothstep(0.01,0.085,borde)));
          humeda = mix(humeda,1.0,gota);
          // La albardilla sobresale 5 cm. La junta exterior queda en sombra incluso sin AO en móvil.
          float junto = (1.0 - smoothstep(0.30, 0.41, borde)) * (1.0 - smoothstep(0.0, 0.01, vPosP.y));
          diffuseColor.rgb *= mix(vec3(0.84, 0.81, 0.76), vec3(0.49, 0.48, 0.44), humeda) * (1.0 - 0.3 * junto);
          #include <roughnessmap_fragment>`)
        .replace('#include <normal_fragment_begin>', `
          roughnessFactor = mix(roughnessFactor, 0.19, humeda);
          #include <normal_fragment_begin>`)
        .replace('#include <lights_physical_fragment>', `
          normal = normalize(normal + mat3(viewMatrix)*vec3(pendiente.x,0.0,pendiente.y));
          #include <lights_physical_fragment>`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          if (dot(uLedOn, vec4(1.0)) > 0.0001 && aguaAlta > 0.0) {
            vec2 pLed = vPosP.xz;
            vec4 rLed = vec4(reboteLed(pLed,uLeds[0]), reboteLed(pLed,uLeds[1]),
                             reboteLed(pLed,uLeds[2]), reboteLed(pLed,uLeds[3]));
            // La luz rebota sobre todo en la piedra mojada. Las ondas se
            // dispersan hacia fuera y pierden contraste al alejarse del borde.
            float cerca = exp(-1.6 * borde);
            float ondula = 0.0;
            if (uFocosOndas > 0.0) {
              // El mismo oleaje que se proyecta en el pretil. Filtrar la
              // huella de las ondas conserva las juntas al alejar la cámara.
              vec2 escalaLed = 0.37 / (uMitad.xy + 0.55);
              vec2 uvLed = 0.5 + (pLed - vec2(0.0, uMitad.z)) * escalaLed;
              float lodLed = log2(max(2.0, pxB * escalaLed.y * float(textureSize(uFocosMapa, 0).y)));
              float ondas = textureLod(uFocosMapa, uvLed, lodLed).r;
              ondula = pesoOndasLed(uvLed) * clamp(ondas - 1.0, -0.75, 1.35);
            }
            float intensidad = dot(rLed, uLedOn) * (0.30 + 0.16 * humeda)
                             * cerca * (1.0 + 0.28 * cerca * ondula);
            reflectedLight.indirectDiffuse += uLedCol * intensidad * aguaAlta
                                              * BRDF_Lambert(material.diffuseColor);
          }`);
    };
  }
  matVaso.userData.u = uV;
  matVaso.onBeforeCompile = function (sh) {
    Object.assign(sh.uniforms, uV, { uTime: U.uTime, uSol: U.uSol, uSolCol: U.uSolCol });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + GLSL_EXCAVAR + '\nvarying vec3 vPosV; varying vec3 vNorV; varying vec3 vNorExc;')
      // ronda 5: la normal de la tierra excavada, de la superficie ya desplazada (diferencias finitas de excavar() en
      // el vértice, interpolada): con la de dFdx salían facetas, bandas horizontales en las paredes del hoyo
      .replace('#include <begin_vertex>', ['#include <begin_vertex>',
        '{ vec3 wO = (modelMatrix * vec4(transformed, 1.0)).xyz;',
        '  vec3 nO = normalize(transpose(inverse(mat3(modelMatrix))) * objectNormal);',
        '  vec3 tE = normalize(cross(nO, abs(nO.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), bE = cross(nO, tE);',
        '  vec3 q0 = excavar(wO), q1 = excavar(wO + tE * 0.03), q2 = excavar(wO + bE * 0.03);',
        '  vec3 nE = cross(q1 - q0, q2 - q0);',
        '  vNorExc = dot(nE, nE) > 1e-12 ? normalize(nE) * sign(dot(nE, nO) + 1e-6) : nO; }',
        'transformed = excavarLocal(transformed);'].join('\n'))
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPosV = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvNorV = normalize(inverseTransformDirection(transformedNormal, viewMatrix));');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', [
        '#include <common>',
        'uniform float uTime, uAgua, uNivel, uHorm, uImp, uGres, uObraUsa, uHormMedia, uTierraMedia, uPolvo;',
        'uniform vec3 uTierra, uHormigon, uLamina, uSol, uSolCol;',
        'uniform vec2 uSpan; uniform vec3 uMitad;',
        'uniform sampler2D uHormCol, uHormNor, uTierraCol, uTierraNor;',
        'varying vec3 vPosV; varying vec3 vNorV; varying vec3 vNorExc;',
        GLSL_COMUN, GLSL_PERFIL, GLSL_GRESITE
      ].join('\n'))
      .replace('#include <map_fragment>', [
        'vec3 nV = normalize(vNorV);',
        'Gresite gV = gresite(vPosV, nV);',
        'float nz = ruido(vPosV.xz * 2.6 + vPosV.y * 3.0); float nz2 = ruido(vPosV.xz * 11.0 + vPosV.y * 9.0);',
        'float sx = (vPosV.x - uSpan.x + (nz - 0.5) * 0.19) / max(uSpan.y - uSpan.x, 0.01);',
        'float frH = uHorm * 1.2 - 0.1;',
        // en obra, las paredes no existen hasta que llega la gunita: antes, lo que se ve es el talud (obra.js)
        // El cambio de pendiente de la playa pertenece al fondo aunque sea muy inclinado.
        // Solo las paredes verticales del vaso tienen una normal horizontal.
        'if (uGres < 0.999 && abs(nV.y) < 0.01 && sx > frH) discard;',
        'float zH = step(sx, frH), zI = step(sx, uImp * 1.2 - 0.1), zG = 1.0;',
        'vec3 norW = gV.nor;',
        'vec3 baseV = gV.color;',
        'float rugV = mix(0.42, 0.9, gV.junta);',
        'if (uGres < 0.999) {',   // en obra (uniforme: todo el vaso toma el mismo camino)
        '  vec3 tO, bO; marcoPlanar(nV, tO, bO);',
        '  vec2 uvO = vec2(dot(vPosV, tO), dot(vPosV, bO));',
        // gresite en placas de 30 × 30 cm (12 × 12 teselas de 2,5 cm) que se colocan en ola: cada placa tiene su turno según
        // dónde cae su centro, con algo de azar y una ola que sube y baja por la pared
        '  vec2 qP = uvO / 0.3, cP = floor(qP);',
        '  vec3 cen = vPosV + tO * ((cP.x + 0.5 - qP.x) * 0.3) + bO * ((cP.y + 0.5 - qP.y) * 0.3);',
        '  float hP = azarCelda(ivec2(cP) + ivec2(int(nV.x * 3.0) * 101 + 91, int(nV.z * 3.0) * 57 + 37));',
        '  float ordP = (cen.x - uSpan.x) / max(uSpan.y - uSpan.x, 0.01) + 0.05 * hP + 0.035 * sin(cen.y * 6.0 + cen.z * 2.1 + cen.x * 0.8);',
        '  float edadG = uGres * 1.2 - 0.1 - ordP;',
        '  zG = step(0.0, edadG);',
        '  vec2 fP = abs(fract(qP) - 0.5);',
        '  float costura = smoothstep(0.47, 0.5, max(fP.x, fP.y)) * (1.0 - smoothstep(0.0, 0.06, edadG));',   // placa recién puesta: se ve su borde
        '  vec3 hc = texture(uHormCol, uvO / 1.23).rgb, hn = texture(uHormNor, uvO / 1.23).xyz * 2.0 - 1.0;',
        '  vec3 tc = texture(uTierraCol, uvO / 2.0).rgb, tn = texture(uTierraNor, uvO / 2.0).xyz * 2.0 - 1.0;',
        // la misma tierra que la de arriba (luminancia de la textura y el tono del solar: la foto del talud tiraba a
        // naranja), más oscura y húmeda cuanto más hondo
        '  float hondoT = smoothstep(0.05, 1.4, -vPosV.y);',
        '  vec3 tonoT = uTierra * mix(vec3(1.0), vec3(0.66, 0.62, 0.6), hondoT);',
        '  vec3 tierra = mix(tonoT * (0.74 + 0.4 * nz) * (0.88 + 0.24 * nz2), tonoT * clamp(dot(tc, vec3(0.2126, 0.7152, 0.0722)) / uTierraMedia, 0.5, 1.5) * 0.92, uObraUsa);',
        '  vec3 horm = mix(uHormigon * (0.86 + 0.2 * nz2), uHormigon * clamp(dot(hc, vec3(0.2126, 0.7152, 0.0722)) / uHormMedia, 0.6, 1.4), uObraUsa);',
        // gunita: recién proyectada está húmeda (oscura y con brillo) y se seca detrás del frente
        // ronda 4: el salpicado de la proyección (motas de 1-3 cm, más claras y más oscuras): sin él, la gunita seca
        // se leía como plástico gris liso
        '  float pxO = length(fwidth(uvO));',
        '  float granoO = mix(ruido(uvO * 37.0), 0.5, smoothstep(0.008, 0.036, pxO));',
        '  float motaO = mix(ruido(uvO * 89.0 + 3.1), 0.5, smoothstep(0.003, 0.015, pxO));',
        '  horm *= 0.88 + 0.24 * (granoO * 0.6 + motaO * 0.4);',
        '  float humedo = (1.0 - smoothstep(0.0, 0.2, frH - sx)) * step(uHorm, 0.999);',
        '  horm *= mix(1.0, 0.5, humedo);',
        // ronda 5: el rechazo de la proyección (rebote) se amontona al pie de las paredes: una franja de 15-30 cm
        // más clara y grumosa en el fondo; y el canto de arriba de la gunita, irregular y más oscuro (sobrante)
        '  float dParedR = min(uMitad.x - abs(vPosV.x), uMitad.y - abs(vPosV.z - uMitad.z));',
        '  float rebote = (1.0 - smoothstep(0.08, 0.3 + 0.12 * nz, dParedR)) * smoothstep(0.6, 0.9, nV.y) * smoothstep(0.35, 0.7, nz2 * 0.6 + nz * 0.5);',
        '  horm = mix(horm, uHormigon * (1.08 + 0.3 * nz2), rebote * 0.8);',
        '  float cantoG = smoothstep(-0.11 - 0.06 * nz, -0.03, vPosV.y) * (1.0 - smoothstep(0.6, 0.9, abs(nV.y)));',
        '  horm *= 1.0 - 0.22 * cantoG * smoothstep(0.3, 0.7, nz2);',
        // impermeabilización: mortero a brocha en dos manos (pasadas horizontales que se solapan, más oscuras
        // donde se cruzan) y recién dado, húmedo y con brillo junto al frente (antes, paneles lisos y mates)
        '  vec2 uvL = vec2(dot(vPosV, tO), dot(vPosV, bO));',
        // ronda 5: pasadas de llana (abanicos de unos 35 cm que se solapan: arcos finos alrededor del codo), mate
        '  vec2 cLl = floor(uvL / 0.32); vec2 oLl = vec2(azarCelda(ivec2(cLl) + ivec2(7, 3)), azarCelda(ivec2(cLl) + ivec2(1, 9)));',
        '  float dLl = length(uvL - (cLl + oLl) * 0.32 - vec2(0.0, -0.18));',
        '  float llana = smoothstep(0.35, 0.65, fract(dLl * 26.0 + ruido(uvL * 9.0) * 1.2)) * (1.0 - smoothstep(0.2, 0.42, dLl));',
        '  float brocha = ruido(vec2(uvL.x * 1.7, uvL.y * 19.0)) * 0.35 + ruido(vec2(uvL.x * 4.1 + 3.0, uvL.y * 41.0)) * 0.25 + llana * 0.4;',
        '  float mano = smoothstep(0.35, 0.65, ruido(uvL * vec2(0.9, 2.6) + 11.0));',
        '  float humI = (1.0 - smoothstep(0.0, 0.12, uImp * 1.2 - 0.1 - sx)) * step(uImp, 0.999);',
        '  vec3 lam = uLamina * (0.86 + 0.16 * brocha) * mix(1.0, 0.9, mano) * mix(1.0, 0.72, humI) * (0.95 + 0.08 * nz);',
        '  baseV = mix(mix(mix(tierra, horm, zH), lam, zI), gV.color * (1.0 - 0.55 * costura), zG);',
        '  rugV = mix(mix(mix(mix(1.0, 0.82, hondoT), mix(0.93, 0.26, humedo), zH), mix(0.84 - 0.08 * brocha, 0.3, humI), zI), rugV, zG);',
        // la tierra excavada es irregular (excavar() en el vértice): su normal sale de la propia superficie
        '  vec3 nD = normalize(vNorExc);',
        '  vec3 nBase = normalize(mix(nV, nD, 0.65 * (1.0 - zH)));',
        '  vec3 nT = normalize(tO * tn.x + bO * tn.y + nBase * tn.z), nH = normalize(tO * hn.x * (1.5 - 0.9 * humedo) + bO * hn.y * (1.5 - 0.9 * humedo) + nV * hn.z);',
        '  norW = normalize(mix(nBase, mix(mix(nT, nH, zH), nV, zI), uObraUsa));',
        '  norW = zG > 0.5 ? gV.nor : norW;',
        '}',
        // franja mojada sobre la lámina y vaso vacío más oscuro cuanto más hondo
        // en la rampa de la playa (casi horizontal) el agua sube y baja por ella: franja mojada más alta (unos 30 cm
        // de rampa), la orilla que va y viene, y el menisco, una línea clara justo en el borde del agua
        'float rampaV = smoothstep(0.5, 0.9, nV.y) * step(uNivel - 0.06, vPosV.y);',
        'float vaiven = 0.012 * sin(vPosV.x * 3.1 + vPosV.z * 1.7 + uTime * 1.3) + rampaV * 0.006 * sin(uTime * 1.9 + vPosV.z * 2.3);',
        'float mojado = uAgua * (1.0 - smoothstep(uNivel + 0.004 + vaiven * rampaV, uNivel + 0.03 + 0.03 * rampaV + vaiven, vPosV.y)) * step(uNivel - 0.02, vPosV.y);',
        // Integrar la línea clara bajo el tamaño del píxel conservando su luz.
        'float dMen = vPosV.y - uNivel - 0.002 - vaiven * 0.5;',
        'float anchoMen = length(vec2(0.0022, 0.41 * fwidth(dMen)));',
        'float menisco = uAgua * rampaV * (0.0022 / anchoMen) * exp(-dMen * dMen / (anchoMen * anchoMen));',
        'baseV *= (1.0 - (0.25 + 0.1 * rampaV) * mojado) * (1.0 - (1.0 - uAgua) * 0.22 * smoothstep(0.02, 1.7, -vPosV.y));',
        'baseV = mix(baseV, vec3(0.92, 0.96, 0.97), menisco * 0.55);',
        'rugV = mix(rugV, 0.12, mojado);',
        // ronda 3: durante el llenado, el gresite que aún está seco lleva el velo de la obra (polvo y lechada): más
        // claro, mate y sin el barniz del esmalte; con él, la zona poco profunda parecía un cojín de plástico
        'float secoV = uPolvo * zG * (1.0 - mojado) * step(uNivel + 0.03, vPosV.y);',
        'baseV = mix(baseV, baseV * 0.8 + vec3(0.13, 0.12, 0.1), secoV * 0.45);',
        'rugV = mix(rugV, max(rugV, 0.62), secoV);',
        'diffuseColor.rgb *= baseV;'
      ].join('\n'))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = rugV;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(norW, 0.0)).xyz);')
      .replace('#include <lights_physical_fragment>', [
        '#include <lights_physical_fragment>',
        'material.clearcoat = clamp(zG * (1.0 - gV.junta) * (0.6 - 0.3 * gV.lejos) * (1.0 - 0.8 * secoV) + 0.4 * mojado, 0.0, 1.0);'
      ].join('\n'))
      .replace('#include <aomap_fragment>', [
        '{ float ambientOcclusion = mix(1.0, gV.ao, zG);',
        '  reflectedLight.indirectDiffuse *= ambientOcclusion;',
        '  clearcoatSpecularIndirect *= ambientOcclusion;',
        '  #if defined( USE_ENVMAP )',
        '  float dotNVV = saturate( dot( geometryNormal, geometryViewDir ) );',
        '  reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNVV, ambientOcclusion, material.roughness );',
        '  #endif',
        '}',
        // vaso en obra: dentro del hoyo la luz indirecta no es la del cielo azul sino la que devuelven la
        // tierra y el hormigón (más neutra), más el rebote del fondo soleado en las paredes (sin GI real)
        'if (uGres < 0.999) {',
        '  float hueco = smoothstep(0.05, 0.9, -vPosV.y) * (1.0 - zG), pared = 1.0 - abs(nV.y);',
        '  vec3 ind = reflectedLight.indirectDiffuse;',
        '  ind = mix(ind, vec3(dot(ind, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.06, 1.0, 0.9), hueco * (0.35 + 0.4 * pared));',
        // (ronda 6: más rebote, también en el fondo: con 0,1 y solo en las paredes, la ferralla y la excavación
        // quedaban en un hoyo casi negro a contraluz)
        '  ind += uSolCol * max(uSol.y, 0.0) * 0.2 * (0.45 + 0.55 * pared) * hueco * BRDF_Lambert(diffuseColor.rgb) * vec3(1.0, 0.93, 0.85);',
        '  reflectedLight.indirectDiffuse = ind;',
        '}',
        '#include <aomap_fragment>'
      ].join('\n'));
  };
  matVaso.customProgramCacheKey = function () { return 'aqf-vaso-7'; };
  /* Sombra del vaso con el mismo desplazamiento de la excavación (vaso.js la pone como customDepthMaterial) */
  S.matVasoSombra = new THREE.MeshDepthMaterial();
  S.matVasoSombra.onBeforeCompile = function (sh) {
    Object.assign(sh.uniforms, { uExc: uV.uExc, uHorm: uV.uHorm, uSpan: uV.uSpan, uMitad: uV.uMitad });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + GLSL_EXCAVAR)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = excavarLocal(transformed);');
  };
  S.matVasoSombra.customProgramCacheKey = function () { return 'aqf-vaso-sombra'; };

  /* Lámina de agua: optica.js (comparte con el vaso los colores del gresite, sus texturas y los focos) */
  var matAgua = crearMatAgua(S, uV);

  /* Agua que cae: desbordante y cascada. Una lámina de agua clara, no una cortina: casi transparente en los
     dos tercios de arriba (deja ver el muro mojado de detrás, que oscurece un 20-30 %), con el cielo reflejado
     por Fresnel y los hilos como brillos (tuercen la normal de lado: vetas del reflejo y del sol), y blanca de
     aire solo en el labio y en el quinto de abajo, donde rompe contra el canal. De noche, los LED del canal la
     encienden desde el labio y la luz se apaga al bajar (antes, un panel de neón uniforme). Alfa premultiplicado:
     el color es lo que suma (reflejo, brillo, espuma, LED) y el alfa, lo que tapa del muro. uChorro (0-1)
     engorda la lámina un par de segundos: el agua que rebosa al elegir la desbordante. */
  const PREMULT_CAIDA = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
  function crearMatCaida(cascada = false) {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, ...PREMULT_CAIDA,
      defines: cascada ? { CASCADA: 1 } : {},
      uniforms: { uTime: U.uTime, uNight: U.uNight, uLed: U.uLed, uLedCol: U.uLedCol, uEntorno: U.uEntorno, uSol: U.uSol, uSolCol: U.uSolCol,
        uCol: { value: C('#7FDCE6') }, uOpac: { value: 0 }, uVel: { value: 3.2 }, uAncho: { value: 8 }, uAlto: { value: 1 }, uChorro: { value: 0 } },
      vertexShader: [
        'uniform float uTime, uAncho, uAlto, uChorro;',
        'varying vec2 vUv; varying vec3 vPosW, vNorW;',
        'void main(){ vUv = uv; vec3 p = position;',
        '#ifdef CASCADA',
        // Ondulación de la lámina en el tiempo de vuelo (0,48 s desde el caño al agua).
        '  float s = 1.0 - uv.y, t = uTime - 0.48 * s;',
        '  p.x += s * s * (0.014 * sin(28.0 * p.z + 11.0 * t) + 0.006 * cos(56.0 * p.z - 23.0 * t));',
        '  p.z += s * s * 0.015 * sin(p.z * 15.0 - t * 20.0);',
        '  vNorW = normalize((vec4(normalMatrix * normal, 0.0) * viewMatrix).xyz);',
        '#else',
        // El borde está 5 mm bajo el agua. Conserva la velocidad horizontal al
        // salir y acelera en vertical hasta entrar en el canal, a 1,075 m.
        '  float s = 1.0 - uv.y, t = uTime - 0.47 * s, x = p.x * uAncho;',
        '  float avance = 0.11 + 0.08 * uChorro;',
        '  float a = x * 8.7 - 5.0 * t, b = x * 17.0 + 8.0 * t;',
        '  p.y = 0.5 + (0.005 - 1.085 * s * s) / uAlto;',
        '  p.z = 0.01 + avance * s + s * s * (0.016 * sin(a) + 0.009 * sin(b));',
        '  vNorW = normalize(vec3(-s * s * (0.139 * cos(a) + 0.153 * cos(b)), avance / max(0.001, 2.17 * s), 1.0));',
        '#endif',
        '  vec4 w = modelMatrix * vec4(p, 1.0); vPosW = w.xyz;',
        '  gl_Position = projectionMatrix * viewMatrix * w; }'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime, uNight, uLed, uOpac, uVel, uAncho, uAlto, uChorro; uniform vec3 uCol, uLedCol, uSol, uSolCol;',
        'uniform samplerCube uEntorno;',
        'varying vec2 vUv; varying vec3 vPosW, vNorW;',
        GLSL_COMUN,
        'void main(){ float s = 1.0 - vUv.y; float x = vUv.x * uAncho; float y = s * uAlto;',
        // Tiempo de vuelo para estirar los reflejos con la caída. La altura
        // geométrica determina en cambio dónde rompe la espuma.
        '  float yn = s;',
        '#ifndef CASCADA',
        '  yn = s * s;',
        '#endif',
        '  float altura = yn * uAlto;',
        // ronda 5: una lámina de vidrio, no una cortina de rayas. Arriba casi lisa y transparente (deja ver el muro
        // mojado); al caer acelera, adelgaza y se texturiza (crece), y en el último tercio se rompe en cintas: huecos
        // por los que se ve el muro y cintas con aire, blancas. Espuma solo en el labio y donde golpea el canal
        '  float crece = smoothstep(0.0, 0.85, yn);',
        '  float h1 = ruido(vec2(x * 9.0, y * 0.9 - uTime * uVel));',
        '  float h1b = ruido(vec2(x * 9.0 + 0.3, y * 0.9 - uTime * uVel));',
        '  float h2 = ruido(vec2(x * 27.0 + 7.0, y * 1.8 - uTime * uVel * 1.35));',
        '  float hilo = smoothstep(0.55 - 0.2 * uChorro, 0.95, h1 * 0.6 + h2 * 0.45) * (0.3 + 0.7 * crece);',
        '  float rotura = smoothstep(0.6, 0.97, yn) * (1.0 - 0.6 * uChorro);',
        '  float cinta = smoothstep(0.3, 0.5, ruido(vec2(x * 5.0 + 3.0, y * 0.45 - uTime * uVel * 1.1)) * 0.65 + h2 * 0.35);',
        '  float hueco = rotura * (1.0 - cinta);',
        '  float labio = 1.0 - smoothstep(0.0, 0.05 + 0.08 * uChorro, altura);',
        '  float pie = smoothstep(uAlto - 0.14, uAlto, altura);',
        '  vec3 V = normalize(cameraPosition - vPosW), N = normalize(vNorW);',
        '  if (dot(N, V) < 0.0) N = -N;',
        '  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-5));',
        // ondas horizontales que bajan con el agua (el labio no la suelta lisa), más marcadas abajo
        '  float onda = sin(y * 9.0 - uTime * uVel * 3.0 + x * 0.7) * 0.5 + sin(y * 23.0 - uTime * uVel * 6.5 + x * 2.3) * 0.25;',
        '  vec3 Nn = normalize(N + T * (h1b - h1) * (2.0 + 5.0 * crece) + vec3(0.0, 0.35, 0.0) * onda * (0.35 + 0.65 * crece));',
        // Frentes cortos que se estiran al caer. La tensión superficial acumula
        // más agua en los dos cantos libres del caño y ahí tuerce el reflejo.
        '  float borde = min(vUv.x, 1.0 - vUv.x) * uAncho;',
        '  float vena = ruido(vec2(x * 65.0 + 1.7 * h1, y * 4.0 - 8.0 * uTime));',
        '  float hiloFino = smoothstep(0.47, 0.88, vena) * (0.32 + 0.68 * crece);',
        '#ifdef CASCADA',
        '  float cordon = 1.0 - smoothstep(0.0, 0.036, borde);',
        '  Nn = normalize(Nn + T * ((vena - 0.5) * 0.9 * crece + cordon * sign(vUv.x - 0.5) * 1.7));',
        '#else',
        '  Nn = normalize(Nn + T * ((vena - 0.5) * (0.25 + 0.75 * crece)) + vec3(0.0, (h2 - 0.32) * 0.34, 0.0));',
        '  pie = smoothstep(uAlto - 0.065 - 0.13 * h1 - 0.065 * vena, uAlto, altura);',
        '#endif',
        '  float F = 0.06 + 0.94 * pow(1.0 - clamp(abs(dot(Nn, V)), 0.0, 1.0), 5.0);',
        '  float aire = rotura * cinta * smoothstep(0.45, 0.85, h1 * 0.5 + h2 * 0.6);',
        '  vec3 R = reflect(-V, Nn);',
        '  vec3 env = textureLod(uEntorno, R, 1.0).rgb;',
        '  float brillo = pow(max(dot(R, normalize(uSol)), 0.0), 260.0) * 28.0 * step(0.0, uSol.y);',
        '  vec3 irr = textureLod(uEntorno, vec3(0.0, 1.0, 0.0), 5.0).rgb * 3.14159265 + uSolCol * max(uSol.y, 0.0) * 0.6;',
        '  float espuma = clamp(labio * 0.6 + pie * (0.55 + 0.45 * h2) + hilo * (0.04 + 0.3 * uChorro) + aire * 0.7, 0.0, 1.0);',
        '  float lado = max(dot(N, normalize(uSol)), 0.0) * step(0.0, uSol.y);',
        '  vec3 col = env * F * (0.9 + 0.5 * hilo) + uSolCol * brillo * (0.3 + hilo) + irr * 0.3183099 * espuma * 0.9',
        '    + uSolCol * hilo * lado * 0.04 + uCol * irr * 0.3183099 * 0.05 * (1.0 - espuma);',
        // el labio, donde el agua se curva al pasar el borde: un filo brillante (cielo y sol)
        '  col += (env * 0.5 + uSolCol * 0.12 * step(0.0, uSol.y)) * (1.0 - smoothstep(0.0, 0.035, altura));',
        // LED del canal: desde el labio hacia abajo, con algo más en los hilos (llevan la luz dentro)
        '  vec3 ledB = mix(uLedCol, vec3(dot(uLedCol, vec3(0.3333))), 0.55);',   // la espuma esparce: más blanca
        // (ronda 3: más suave; con 0,4-0,8 la lámina y el canal se veían como una barra de neón cian)
        '  col += uLed * uNight * (uLedCol * (exp(-altura * 5.0) * (0.14 + 0.22 * hilo) + 0.015 * hilo * exp(-altura * 1.5)) + ledB * espuma * (0.04 + 0.08 * pie) * exp(-altura * 0.9));',
        // lo que tapa: el agua sobre el muro lo deja mojado (oscuro, como el revoco mojado, un 35-45 %)
        '  float a = 0.26 + 0.08 * hilo + 0.5 * F + 0.8 * espuma + 0.1 * uChorro;',
        '#ifdef CASCADA',
        '  float luzHilo = 0.25 * hiloFino + 0.48 * cordon + 0.25 * rotura * vena;',
        '  col += luzHilo * (env * 1.3 + irr * 0.16 + uLed * uLedCol * yn * yn * 0.38);',
        '  a += 0.23 + 0.19 * (h2 - 0.5) + 0.14 * cordon;',
        '  hueco *= 0.52;',
        '#else',
        // Bajo la lámina el muro está en sombra. Los hilos y las burbujas
        // recogen luz del cielo y un reflejo turquesa del canal a sus pies.
        '  float luzHilo = 0.26 * hiloFino + 0.23 * hilo + 0.12 * rotura * vena;',
        '  col += luzHilo * (env * 1.35 + irr * 0.16) + uCol * irr * (0.03 + 0.055 * pie);',
        '  a += 0.27 + 0.19 * (h2 - 0.5);',
        '  hueco *= 0.65 * (1.0 - pie);',
        '#endif',
        '  float m = uOpac * smoothstep(0.0, 0.012, borde) * (1.0 - 0.9 * hueco);',
        '  gl_FragColor = vec4(col * m, clamp(a, 0.0, 0.95) * m);',
        '  #include <tonemapping_fragment>',
        '  #include <colorspace_fragment>',
        '}'
      ].join('\n')
    });
  }

  Object.assign(S, { texLosas, texTarima, texPunto, std, mat, matVaso, matAgua });
}
