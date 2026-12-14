/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · paisaje.js
   Terraza (muros y pretil), ladera hacia la costa con pinos, mar, sierras y casa encalada.
   ========================================================================== */
import * as THREE from 'three';
import { construirVivienda } from './vivienda.js';
import { glsl } from 'aqf3d';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C, GLSL_COMUN, GLSL_NIEBLA_PARS, U_FAROLES, abollar, aleatorio, clamp, lerp, ruido2, suave } from './base.js';
import { crearFollaje, crearMatFollaje, variar } from './follaje.js';
import { copaPino, follajeLejano, materialPiedra } from './litoral.js';

export function crearPaisaje(S) {
  const { Z_BORDE, mat, scene, std } = S;
  /* Terraza: muro de contención, pretil con su albardilla (vuela 5 cm a cada lado: la raya de sombra que
     tienen todos los muros de verdad) y ladera. El muro lleva su propia cal (mat.muro: chorretones,
     mechinales y humedad al pie en la cara del mar). obra.js los dimensiona con el hueco del desbordante. */
  var muroIzq = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.muro);
  var muroCen = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.muro);
  var muroDer = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.muro);
  var pretilIzq = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.muro);
  var pretilDer = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.muro);
  /* Ronda 6: la cara de abajo de la albardilla, con las normales de las caras de los lados (un pelo hacia abajo). Desde
     «A ras de agua», el vuelo de 5 cm se ve de canto a 8 m: una tira de medio píxel, más oscura que el pretil (solo ve
     el suelo), que al rasterizarse salía a trazos bajo la albardilla, uno cada vez que la línea baja un píxel. Con la
     luz de la cara vertical, la tira se funde con el pretil; de cerca, el rincón lo oscurece la oclusión ambiental.
     Las normales van en el espacio de la caja (× 0,06 × 0,40 m en obra.js, escala no uniforme): (0; −0,1 · 0,06; ±0,40)
     sale en el mundo (0; −0,1; ±1); en el centro de la cara, que tapa el pretil, la mezcla da (0; −1; 0), nunca cero. */
  var geoAlb = new THREE.BoxGeometry(1, 1, 1), nAlb = geoAlb.attributes.normal, pAlb = geoAlb.attributes.position;
  for (var ia = 0; ia < nAlb.count; ia++) {
    if (nAlb.getY(ia) < -0.5) nAlb.setXYZ(ia, 0, -0.1 * 0.06, Math.sign(pAlb.getZ(ia)) * 0.4);
  }
  var albIzq = new THREE.Mesh(geoAlb, mat.albardilla);
  var albDer = new THREE.Mesh(geoAlb, mat.albardilla);
  [muroIzq, muroCen, muroDer, pretilIzq, pretilDer, albIzq, albDer].forEach(function (m) { m.castShadow = true; m.receiveShadow = true; scene.add(m); });
  /* Ronda 5: los mechinales (que mat.muro pinta cada 2,4 m a 2,3 m bajo la coronación, con su reguero) llevan su
     tubo de PVC, que asoma 7 cm de la cara del mar; de −36 a 36 m, lo que llega a verse */
  /* Ronda 6: el tubo con su grosor (pared por fuera, canto y hueco por dentro, que se oscurece hacia el fondo) y
     una sola cara. Antes era un cilindro abierto de doble cara: desde «Desde el mar» se veía su cara de dentro, en
     sombra y teñida del cielo, y cada mechinal salía como un cuadradito azul marino flotando junto al muro */
  (function () {
    var n = 31, RE = 0.055, RI = 0.045, LT = 0.09, SEG = 12;
    var pvc = C('#D2D1CA'), canto = C('#E2E1DA'), boca = C('#4A4843'), fondo = C('#0B0A09');
    var conColor = function (g, fn) {
      var p = g.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
      for (var i = 0; i < p.count; i++) { fn(col, p.getY(i)); c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      return g;
    };
    // (en el eje y; luego se gira para que salga hacia el mar, +z)
    var fuera = conColor(new THREE.CylinderGeometry(RE, RE, LT, SEG, 1, true), function (c) { c.copy(pvc); });
    // normales dobladas hacia el mar (el eje): el muro encalado de al lado le devuelve casi tanta luz como la que le
    // llega a él, y eso el entorno no lo pone; con la normal del cilindro, de canto salía casi negro
    var nf = fuera.attributes.normal, vn = new THREE.Vector3();
    for (var q = 0; q < nf.count; q++) { vn.set(nf.getX(q) * 0.3, 1, nf.getZ(q) * 0.3).normalize(); nf.setXYZ(q, vn.x, vn.y, vn.z); }
    var dentro = conColor(new THREE.CylinderGeometry(RI, RI, LT, SEG, 1, true), function (c, y) { c.copy(fondo).lerp(boca, Math.pow((y + LT / 2) / LT, 2)); });
    // la cara de dentro mira al eje: triángulos al revés y normales hacia dentro
    var ix = dentro.index.array;
    for (var k = 0; k < ix.length; k += 3) { var t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; }
    var nd = dentro.attributes.normal;
    for (var v = 0; v < nd.count; v++) nd.setXYZ(v, -nd.getX(v), -nd.getY(v), -nd.getZ(v));
    var aro = conColor(new THREE.RingGeometry(RI, RE, SEG, 1), function (c) { c.copy(canto); });
    aro.rotateX(-Math.PI / 2); aro.translate(0, LT / 2, 0);
    var tapa = conColor(new THREE.CircleGeometry(RI, SEG), function (c) { c.copy(fondo); });
    tapa.rotateX(-Math.PI / 2); tapa.translate(0, -LT / 2 + 0.01, 0);
    var tubo = mergeGeometries([fuera, dentro, aro, tapa].map(function (g) { return g.index ? g.toNonIndexed() : g; }));
    tubo.rotateX(Math.PI / 2);
    var mTubo = std({ vertexColors: true, roughness: 0.6 });
    var tubos = new THREE.InstancedMesh(tubo, mTubo, n), m4 = new THREE.Matrix4();
    for (var i = 0; i < n; i++) tubos.setMatrixAt(i, m4.makeTranslation((i - 15) * 2.4, -2.3, Z_BORDE + 0.3 + 0.025));
    // sin sombras: con 10 cm de diámetro, el mapa de sombras no los resuelve y se sombreaban a sí mismos (acné)
    tubos.castShadow = false; tubos.receiveShadow = false;
    S.tubosMechinal = tubos; scene.add(tubos);
  })();
  // perfil: cae deprisa junto al muro (oculto tras el pretil) y se tiende al llegar a la costa
  // Fuera de la finca (|x| > 150 m) no hay muro: el llano llega al borde y la ladera arranca a su altura, sin el
  // escalón de 3 m (ronda 3: a los lados del muro el suelo se acababa y se veía el vacío, el «fin del mundo»)
  var alturaLadera = function (x, zr) {
    // Las vaguadas se abren al mar, mientras los espolones forman pequeñas calas.
    // El primer metro queda libre para el canal del desbordante.
    var vaguada = ruido2(x * 0.025 + 21, zr * 0.013 + 3);
    var t = clamp((zr - 1.5) / (95 + 40 * vaguada), 0, 1);
    var y = -3.02 - 45 * (1 - (1 - t) * (1 - t)) + (ruido2(x * 0.018, zr * 0.03) - 0.5) * 6 * suave(4, 34, zr);
    y += suave(1.5, 6, zr) * ((ruido2(x * 0.16, zr * 0.12) - 0.5) * 1.1 + (ruido2(x * 0.43, zr * 0.4) - 0.5) * 0.48);
    y += suave(1.5, 16, zr) * (1 - suave(38, 72, zr)) * (vaguada - 0.5) * 8;
    return y + 2.97 * suave(122, 160, Math.abs(x)) * (1 - suave(0, 26, zr));
  };
  var geoLadera = new THREE.PlaneGeometry(6000, 260, S.calidad.movil ? 192 : 256, S.calidad.movil ? 68 : 96);
  geoLadera.rotateX(-Math.PI / 2);
  (function () {
    var p = geoLadera.attributes.position, cols = new Float32Array(p.count * 3), c = new THREE.Color();
    // ronda 5: el monte en verano, pajizo con manchas de pinar y matorral (antes, verde salvia: se leía como un
    // talud de césped junto al muro)
    var cMat = C('#A89D72'), cPino = C('#5E7452'), cSeco = C('#C9BC90'), cArena = C('#E4D8B4');
    for (var i = 0; i < p.count; i++) {
      // Concentrar las muestras cerca del muro y de los pies de los pinos.
      var u = p.getX(i) / 3000, x = u * (94 + 2906 * Math.pow(Math.abs(u), 3.8));
      var zr = 260 * Math.pow((p.getZ(i) + 130) / 260, 1.85);
      var y = alturaLadera(x, zr);
      p.setXYZ(i, x, y, zr + Z_BORDE + 0.28);
      var n1 = ruido2(x * 0.05 + 11, zr * 0.07), n2 = ruido2(x * 0.13 + 40, zr * 0.16 + 9);
      c.copy(cMat).lerp(cPino, suave(0.5, 0.74, n1) * 0.9).lerp(cSeco, suave(0.6, 0.84, n2) * 0.55);
      c.lerp(cArena, clamp((-39.2 - y) / 1.4, 0, 1));
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    geoLadera.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geoLadera.computeVertexNormals();
  })();
  /* Monte bajo pintado sobre la ladera (se ve desde arriba y desde el mar): matas de lentisco y coscoja
     (celdas de Worley de 1,6 m, no todas con mata) con su sombra hacia el mar, pasto seco entre ellas,
     claros y piedras sueltas. Multiplica el color por vértice (las manchas grandes de pinar y la arena de
     la orilla). De lejos, cuando una mata ocupa menos de dos píxeles, su tono medio (sin centelleo). */
  var matLadera = std({ vertexColors: true, roughness: 1 });
  // Tierra fotografiada a dos escalas sobre el relieve. El mismo mapa lo usa luego la excavación.
  const tierraLadera = { value: null }, hayTierra = { value: 0 };
  if (S.nivel >= 2) S.pbr.cargar('tierra', '512').then((m) => {
    if (!m?.map) return;
    tierraLadera.value = m.map;
    hayTierra.value = 1;
    S.despertar();
  });
  matLadera.onBeforeCompile = function (sh) {
    sh.uniforms.uSol = S.U.uSol;
    sh.uniforms.uTierraL = tierraLadera;
    sh.uniforms.uHayTierraL = hayTierra;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundoL;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundoL = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundoL; uniform vec3 uSol; uniform sampler2D uTierraL; uniform float uHayTierraL;\n' + glsl('hash', 'ruidoValor', 'celular'))
      .replace('#include <color_fragment>', ['#include <color_fragment>',
        '{ vec2 pL = vMundoL.xz; float pxL = length(fwidth(pL)) * 1.6;',
        '  float lejos = smoothstep(0.35, 1.1, pxL);',
        '  vec3 fL = vec3(0.9);',
        '  vec2 tierraUV = pL * vec2(0.18, 0.23);',
        '  vec3 terron = texture(uTierraL, tierraUV).rgb * 0.64 + texture(uTierraL, mat2(1.7,-1.2,1.2,1.7) * tierraUV).rgb * 0.36;',
        '  float limo = dot(terron,vec3(0.2126,0.7152,0.0722)) / 0.0842;',
        '  float roca = ruidoValor(vec2(pL.x / 7.0, pL.y / 2.3)) * 0.5 + ruidoValor(pL / 21.0) * 0.5;',
        '  diffuseColor.rgb *= mix(vec3(0.44,0.52,0.41),vec3(1.08,0.96,0.88),smoothstep(0.25,0.68,roca));',
        '  diffuseColor.rgb *= mix(1.0, clamp(0.27 + 0.73 * limo, 0.32, 1.65), uHayTierraL);',
        '  if (lejos < 0.999) {',
        '    float claro = smoothstep(0.3, 0.75, ruidoValor(pL / 7.0) * 0.7 + ruidoValor(pL / 2.3) * 0.3);',
        '    float borde = (ruidoValor(pL * 5.0) - 0.5) * 0.24 + (ruidoValor(pL * 13.0) - 0.5) * 0.14;',
        '    vec3 cel = celular(pL / 1.5 + (ruidoValor(pL * 0.9) - 0.5) * 0.4);',
        '    float umbral = 0.25 + 0.5 * claro, hay = step(umbral, cel.z), tam = 0.3 + 0.16 * fract(cel.z * 7.31);',
        '    float mata = (1.0 - smoothstep(tam - 0.14, tam + 0.1, cel.x + borde)) * hay;',
        // sombra de la mata en el suelo, al lado contrario del sol (ronda 3: iba siempre hacia el mar, fuera cual
        // fuese la hora, y se leía como una pegatina), más larga con el sol bajo y difusa
        '    vec2 pS = pL + uSol.xz / max(uSol.y, 0.22) * 0.32;',
        '    vec3 celS = celular(pS / 1.5 + (ruidoValor(pS * 0.9) - 0.5) * 0.4);',
        '    float tamS = 0.3 + 0.16 * fract(celS.z * 7.31);',
        '    float sombra = (1.0 - smoothstep(tamS - 0.12, tamS + 0.2, celS.x)) * step(umbral, celS.z) * (1.0 - mata) * smoothstep(-0.05, 0.15, uSol.y);',
        '    vec3 celP = celular(pL / 0.5); float piedra = (1.0 - smoothstep(0.09, 0.17, celP.x + borde * 0.5)) * step(0.88, celP.z) * (1.0 - mata);',
        // pasto seco: manchas y una trama fina de matas de hierba
        '    float seco = ruidoValor(pL * 0.8) * 0.5 + ruidoValor(pL * 3.1) * 0.3 + ruidoValor(pL * vec2(9.0, 23.0)) * 0.2;',
        '    vec3 d = mix(vec3(1.02, 0.98, 0.8), vec3(1.26, 1.17, 0.86), seco);',
        // ronda 5: de cerca (junto al muro, desde el mar), el grano de la hierba seca y la tierra entre las matas
        '    float grano = ruidoValor(pL * 37.0) * 0.55 + ruidoValor(pL * vec2(83.0, 131.0)) * 0.45;',
        '    d *= 1.0 + (grano - 0.5) * 0.32 * (1.0 - smoothstep(0.04, 0.3, pxL));',
        // la mata: más clara arriba (copa al sol) y oscura en el borde
        '    float copa = smoothstep(tam, 0.0, cel.x + borde * 0.5);',
        // hojas: grano fino de luz y sombra dentro de la copa, y tonos de lentisco (verde oscuro), coscoja (más
        // claro) y retama (oliva) según la celda
        '    float hoja = ruidoValor(pL * 9.0) * 0.6 + ruidoValor(pL * 23.0) * 0.4;',
        '    vec3 verde = mix(mix(vec3(0.27, 0.36, 0.2), vec3(0.42, 0.5, 0.28), fract(cel.z * 3.7)), vec3(0.5, 0.5, 0.3), step(0.8, fract(cel.z * 5.3)) * 0.6);',
        // menos contraste con el pasto (el lentisco no es negro): copa clara al sol y el borde, sin línea oscura
        '    verde *= mix(0.86, 1.24, copa) * (0.82 + 0.36 * hoja) * 1.18;',
        '    d *= 1.0 - 0.36 * sombra;',
        '    d = mix(d, verde, mata);',
        '    d = mix(d, vec3(1.4, 1.36, 1.28) * (0.8 + 0.3 * ruidoValor(pL * 11.0)), piedra);',
        '    fL = mix(d, fL, lejos);',
        '  }',
        '  diffuseColor.rgb *= fL; }'].join('\n'));
  };
  matLadera.customProgramCacheKey = function () { return 'aqf-ladera-4'; };
  var laderaMar = new THREE.Mesh(geoLadera, matLadera);
  // con descarte por el frustum (la geometría no se desplaza en el shader): de espaldas al mar no se pinta
  laderaMar.geometry.computeBoundingSphere();
  scene.add(laderaMar);
  /* Pinares de pino piñonero ladera abajo, en rodales (como crecen en la costa, no sueltos): tronco desnudo algo
     inclinado y copa en parasol. Trece grupos de acículas nacen en las horquillas,
     separados lo justo para que entre ellos se vea el cielo. Dos
     variantes, tamaño e inclinación al azar, más azuladas a lo lejos y una sombra de contacto bajo cada copa
     (fuera del mapa de sombras del jardín, flotaban). Los pinares se pintan en cinco llamadas. */
  var kPin = S.calidad.movil || S.nivel < 2 ? 0.55 : 1;
  function geoPino(semilla) {
    var piezas = [], rr = aleatorio(semilla);
    function teñir(g, hex) {
      if (g.attributes.uv) g.deleteAttribute('uv');
      var c = C(hex), q = g.attributes.position, col = new Float32Array(q.count * 3);
      for (var i = 0; i < q.count; i++) { var k = 0.78 + 0.22 * clamp(q.getY(i) / 8, 0, 1); col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return g;
    }
    // ronda 6: corteza más clara (las placas del piñonero son pardo rojizas): a contraluz y bajo la copa salía negra
    const tronco = new THREE.CylinderGeometry(0.14, 0.30, 7.4, 9, 9, true).translate(0,3.7,0);
    const vert = tronco.attributes.position;
    for(let i=0;i<vert.count;i++) {
      const h=vert.getY(i), pie=1+0.38*(1-suave(0.33,1.7,h));
      vert.setXYZ(i,vert.getX(i)*pie+Math.sin(h*0.69)*0.22+0.088*h,h,
        vert.getZ(i)*pie+0.19*Math.sin(h*0.89));
    }
    tronco.computeVertexNormals();
    piezas.push(teñir(tronco, '#927663'));
    // La horquilla y sus dos penachos comparten los mismos extremos.
    // El pino piñonero abre las ramas a distinta altura y deja huecos al trasluz.
    const F = crearFollaje(semilla+24);
    const V = (x,y,z) => new THREE.Vector3(x,y,z), arriba = V(0,1,0);
    function rama(p, q, base, punta) {
      const d = q.clone().sub(p), largo = d.length();
      const g = new THREE.CylinderGeometry(punta,base,largo,5,1,true).translate(0,largo/2,0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(arriba,d.normalize()));
      piezas.push(teñir(g.translate(p.x,p.y,p.z),'#88715A'));
    }
    function penacho(c, radio) {
      const n = kPin<1 ? 9 : 14;
      const tono = c.y>8.22 ? '#5E7742' : '#435B32';
      for (let j=0; j<n; j++) {
        const a = j*2.4+semilla, d = (0.36+rr()*0.56)*radio;
        const eje = V(Math.cos(a),rr()*0.88-0.18,Math.sin(a)).normalize();
        const p = c.clone().addScaledVector(eje,d);
        const verde = variar(tono,rr,0.27,0.065).multiplyScalar(0.94+eje.y*0.42);
        F.brote(c,p,eje,6,0.52,kPin<1?0.188:0.147,-0.05,verde,1.48);
      }
    }
    const punto=(a,d,h)=>V(0.49+d*Math.cos(a),h,d*Math.sin(a));
    for(let i=0;i<6;i++) {
      const a=i*1.047+rr()*0.46, h=4.46+i*0.306, r=2.49+rr()*1.04;
      const pie=V(0.088*h+0.22*Math.sin(h*0.69),h,0.19*Math.sin(h*0.89));
      const codo=punto(a-0.18,r*0.53,6.51+rr()*0.35);
      const fin=punto(a,r,7.44+rr()*0.73);
      const horquilla=punto(a-0.48,r*(0.39+rr()*0.56),7.92+rr()*0.48);
      rama(pie,codo,0.118,0.084);
      rama(codo,fin,0.085,0.029);
      rama(codo,horquilla,0.066,0.019);
      penacho(fin,1.14);
      penacho(horquilla,1.19);
    }
    const cima=V(0.49,8.52,0.1);
    rama(V(0.45,7.1,0),cima,0.115,0.035);
    penacho(cima,1.48);
    return { tronco:mergeGeometries(piezas), copa:F.geometria() };
  }
  var rodales = [[-180, 19], [-140, 20], [-71, 16], [-33, 22], [-20, 66], [40, 40], [95, 74], [150, 36], [215, 60], [-49, 5]];
  var N_PINOS = 80, rPin = aleatorio(83), tonosPino = ['#EEF2E6', '#FFFFFF', '#E2EAD6'].map(function (h) { return C(h); });
  var lejosPino = C('#AFC0C8'), matTroncoL = std({ color: '#FFFFFF', roughness: 0.95, vertexColors: true });
  var matCopaL = crearMatFollaje(S, { rugosidad: 0.9, clave: 'pinoL' });
  var geoSombraL = (function () {
    var g = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), q = g.attributes.position, col = new Float32Array(q.count * 4);
    for (var i = 0; i < q.count; i++) { var r2 = Math.min(1, q.getX(i) * q.getX(i) + q.getZ(i) * q.getZ(i)); col.set([0.05, 0.07, 0.04, 0.42 * (1 - r2) * (1 - r2)], i * 4); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
    if (g.attributes.uv) g.deleteAttribute('uv');
    return g;
  })();
  var matSombraL = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  var pinos = new THREE.Group();
  (function () {
    var datos = [[], []];
    for (var i = 0; i < N_PINOS; i++) {
      var r = rodales[i % rodales.length], a = rPin() * 6.283, d = 4 + rPin() * 13;
      var x = r[0] + Math.cos(a) * d * 1.4, zr = Math.max(r[1] < 9 ? 2 : 9, r[1] + Math.sin(a) * d * 0.8), e = 0.68 + rPin() * 0.48;
      datos[i % 2].push({ x: x, zr: zr, e: e, sy: 0.76 + rPin() * 0.38, giro: rPin() * 6.283, incl: (rPin() - 0.5) * 0.27, tono: i % 3 });
    }
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), s = new THREE.Vector3(), pp = new THREE.Vector3(), nn = new THREE.Vector3();
    var ey = new THREE.Vector3(0, 1, 0), ex = new THREE.Vector3(1, 0, 0), col = new THREE.Color();
    var sombras = new THREE.InstancedMesh(geoSombraL, matSombraL, N_PINOS), k = 0;
    datos.forEach(function (lista, v) {
      const pino = geoPino(84 + v * 7);
      var troncos = new THREE.InstancedMesh(pino.tronco, matTroncoL, lista.length);
      var copas = new THREE.InstancedMesh(pino.copa, matCopaL, lista.length);
      lista.forEach(function (P, j) {
        var y = alturaLadera(P.x, P.zr), z = P.zr + Z_BORDE + 0.28;
        q.setFromAxisAngle(ey, P.giro); q2.setFromAxisAngle(ex, P.incl); q.multiply(q2);
        s.set(P.e, P.e * P.sy, P.e); pp.set(P.x, y - 0.68, z);
        m.compose(pp, q, s); troncos.setMatrixAt(j, m); copas.setMatrixAt(j, m);
        // más lejos de la finca, más azulado y gris (perspectiva aérea, antes de la niebla)
        var lej = clamp((P.zr - 30) / 60, 0, 1) * 0.28 + clamp(Math.abs(P.x) / 300, 0, 1) * 0.14;
        copas.setColorAt(j, col.copy(tonosPino[P.tono]).lerp(lejosPino, lej));
        troncos.setColorAt(j, col.copy(tonosPino[P.tono]).lerp(lejosPino, lej));
        // sombra de contacto: un disco que sigue la pendiente, del tamaño de la copa
        var dx = alturaLadera(P.x + 1, P.zr) - alturaLadera(P.x - 1, P.zr), dz = alturaLadera(P.x, P.zr + 1) - alturaLadera(P.x, P.zr - 1);
        nn.set(-dx / 2, 1, -dz / 2).normalize(); q.setFromUnitVectors(ey, nn);
        s.set(4.3 * P.e, 1, 4.0 * P.e); pp.set(P.x + 0.3 * P.e, y + 0.06, z);
        sombras.setMatrixAt(k++, m.compose(pp, q, s));
      });
      [troncos, copas].forEach(function (o) { o.computeBoundingSphere(); pinos.add(o); });
    });
    sombras.computeBoundingSphere();
    pinos.add(sombras);
  })();
  scene.add(pinos);
  // En las matas cercanas se distinguen los brotes en el contorno incluso
  // desde arriba. Las copas del horizonte usan la malla ligera de litoral.js.
  function copaCercana(arbol) {
    const F = crearFollaje(arbol ? 73 : 22), r = F.rnd;
    const pie = new THREE.Vector3(0,0.53,0), madera = C('#BE8676');
    for (let j=0; j<6; j++) {
      const az = j*2.4, d = j ? 0.39+0.29*r() : 0;
      const centro = new THREE.Vector3(Math.cos(az)*d,(arbol?0.76:0.23)+0.4*r() + (j?0:0.24),Math.sin(az)*d);
      const radio = 0.38 + 0.17*r(), radios = new THREE.Vector3(radio,radio*0.84,radio*1.1);
      if (arbol) {
        // A contraluz se leen dos horquillas cruzadas por brazo y entre
        // ellas los claros de la copa, incluso al mirar desde la linde.
        const rama = centro.clone().sub(pie), largo = rama.length();
        rama.normalize();
        for (const w of [new THREE.Vector3(1,0,0),new THREE.Vector3(0,0,1)]) {
          F.hoja(pie,rama,w,largo,0.093,0,rama,madera,null,0,0);
        }
        for (let k=0; k<(kPin<1 ? 6 : 9); k++) {
          const a = k*2.4+az, e = 1.65*r()-0.52;
          const n = new THREE.Vector3(Math.cos(a),e,Math.sin(a)).normalize();
          const fin = centro.clone().addScaledVector(n,radio*(0.67+0.38*r()));
          const verde = variar(n.y>0.15?'#FFFADE':'#AFB5A5',r,0.37,0.08);
          F.brote(centro,fin,n,5,0.269,kPin<1?0.106:0.091,0.028,verde,1.27,0.26);
        }
        continue;
      }
      F.nucleo({centro, radios:radios.clone().multiplyScalar(0.58), c:C('#989E8C'), segs:6, degradado:0.55});
      F.hojas({centro, radios, n:Math.round(75*kPin), largo:0.28, ancho:0.123,
        caida:0.04, arriba:0.51, hondo:0.49, bultos:0.41, haciaFuera:0.5,
        viento:0.51, color:(rr,R)=>variar(R.y>0.15?'#FFFADE':'#AFB5A5',rr,0.42,0.09)});
    }
    if (arbol) F.nucleo({centro:new THREE.Vector3(0,0.12,0), radios:new THREE.Vector3(0.094,0.65,0.096),
      c:madera, segs:6, degradado:0.6});
    return F.geometria();
  }
  const hojasCercanas = crearMatFollaje(S,{rugosidad:0.91, viento:true, clave:'monteCercano'});
  // Los arbustos en primer término tienen volumen al mirar hacia abajo desde
  // el jardín. Comparten la superficie y la sombra de contacto con el talud.
  (function monteBajo() {
    const r=aleatorio(964), datos=[[],[],[]], o=new THREE.Object3D();
    const {position:p,color:c}=geoLadera.attributes;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
      if(Math.abs(x)>92 || z<Z_BORDE+2.25 || y< -38 || r()>0.44) continue;
      const mata=ruido2(x/5.5,z/5.1)+0.4*r();
      const piedra=mata<0.44;
      if(piedra?r()>0.41:mata<0.79) continue;
      const e=(0.44+0.86*r())*(piedra?0.86:0.97);
      const color=C(piedra?'#F0E7D7':r()<0.45?'#667244':'#647534').multiplyScalar(0.67+0.55*r());
      const grupo = piedra ? 1 : Math.abs(x)<18 && z<19 ? 2 : 0;
      datos[grupo].push([x,y-0.11*e,z,e,r()*6.28,color]);
      c.setXYZ(i,c.getX(i)*0.32,c.getY(i)*0.32,c.getZ(i)*0.32);
    }
    const roca = abollar(new THREE.IcosahedronGeometry(1,1),0.42,439);
    const v = roca.attributes.position;
    for(let i=0;i<v.count;i++) {
      const x=v.getX(i), y=v.getY(i), z=v.getZ(i);
      v.setXYZ(i,x+0.31*y,Math.min(0.71,y)+0.13*x-0.18*z,z-0.18*x);
    }
    roca.computeVertexNormals();
    const piedra=materialPiedra(S);
    const formas=[copaPino(true).translate(0,-0.41,0),roca,copaCercana(false)];
    const materiales=[follajeLejano(),piedra,hojasCercanas];
    datos.forEach((grupo,k)=>{
      const malla=new THREE.InstancedMesh(formas[k],materiales[k],grupo.length);
      grupo.forEach(([x,y,z,e,a,t],i)=>{
        o.position.set(x,y,z);
        o.scale.set(e,e*(k===1?0.65:0.73),e*0.86);
        o.rotation.set(0.36,a,0);
        o.updateMatrix();
        malla.setMatrixAt(i,o.matrix);
        malla.setColorAt(i,t);
      });
      pinos.add(malla);
    });
  })();
  var mar = new THREE.Mesh(new THREE.PlaneGeometry(9000, 6000), mat.mar);
  mar.rotation.x = -Math.PI / 2; mar.position.set(0, -42, 3030);
  scene.add(mar);
  /* Sierras y cabos: siluetas de cresta con ruido; la niebla las aclara con la distancia */
  var matSierra = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide });
  // relieve pintado: barrancos (vetas verticales), manchas de monte y crestas más claras, con luz de verdad:
  // la cara del monte (que mira a la finca y se tumba unos 35°) lleva una normal de relieve de ruido (lomas de
  // unos 120 m y barrancos) y el sol la ilumina por laderas: con el sol bajo y de lado, unas al sol y cálidas y
  // otras en sombra y frías (antes, una silueta plana). La perspectiva aérea la pone la calima por altura.
  matSierra.onBeforeCompile = function (sh) {
    sh.uniforms.uNieblaAnillo = S.U.uNieblaAnillo; sh.uniforms.uAnilloOn = S.U.uAnilloOn; sh.uniforms.uSol = S.U.uSol;
    // aS: metros a lo largo de la sierra (las de tierra adentro van en arco: la x del mundo se repetiría)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aS; varying vec3 vMundoQ; varying float vS; varying vec3 vNorQ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundoQ = (modelMatrix * vec4(transformed, 1.0)).xyz; vS = aS; vNorQ = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSol; varying vec3 vMundoQ; varying float vS; varying vec3 vNorQ;\n' + GLSL_NIEBLA_PARS + GLSL_COMUN)
      .replace('#include <color_fragment>', ['#include <color_fragment>',
        '{ vec2 q = vec2(vS, vMundoQ.y);',
        // barrancos que serpentean y se tuercen al bajar (antes, vetas rectas de arriba abajo: se leían como los
        // pliegues de una cortina), más cortos en altura, y estratos de roca casi horizontales
        '  float meandro = (ruido(vec2(q.x / 260.0, q.y / 140.0)) - 0.5) * 80.0 + (ruido(vec2(q.x / 90.0, q.y / 55.0)) - 0.5) * 22.0;',
        '  vec2 qb = vec2(q.x + meandro + q.y * 0.92 * (ruido(vec2(q.x / 480.0, 2.0)) - 0.5), q.y);',
        '  float barranco = ruido(vec2(qb.x / 38.0, qb.y / 130.0)) * 0.55 + ruido(vec2(qb.x / 15.0, qb.y / 60.0)) * 0.45;',
        '  float estrato = ruido(vec2(q.x / 97.0, (q.y + meandro*0.49) / 18.0 + ruido(q / 51.0) * 1.65));',
        '  float monte = ruido(q / 60.0 + 3.7) * 0.6 + ruido(q / 22.0 + 1.1) * 0.4;',
        // relieve: pendiente a lo largo de la sierra (lomas de 120 m y barrancos de 38 m) y en altura
        // ronda 3: el monte tiene relieve de verdad (espolones y vaguadas en la malla, crearSierra); aquí solo se
        // le añaden los barrancos finos a la normal de la malla
        '  float bA = ruido(vec2((qb.x + 3.0) / 38.0, qb.y / 130.0)), bB = ruido(vec2((qb.x - 3.0) / 38.0, qb.y / 130.0));',
        '  vec3 nG = normalize(vNorQ), tS = normalize(cross(nG, vec3(0.0, 1.0, 0.0)) + vec3(1e-4, 0.0, 0.0));',
        '  vec3 nR = normalize(nG + tS * (bA - bB) * 2.9);',
        '  float sol = max(dot(nR, normalize(uSol)), 0.0) * smoothstep(-0.02, 0.06, uSol.y);',
        '  vec3 luz = mix(vec3(0.72, 0.90, 1.18), vec3(1.0), sol) * (0.39 + 0.24 * nR.y) + vec3(1.16, 1.02, 0.82) * 1.18 * sol;',
        // cubierta según la pendiente y la altura: pinar en las laderas medias (oscuro), roquedo calizo en lo empinado
        // y en las cumbres (gris ocre), matorral y pasto al pie
        '  float pendQ = 1.0 - nG.y, hQ = vMundoQ.y;',
        '  vec3 cub = mix(vec3(0.62, 0.6, 0.42), vec3(0.36, 0.43, 0.3), smoothstep(30.0, 140.0, hQ) * (0.55 + 0.45 * monte));',
        '  cub = mix(cub, vec3(0.74, 0.71, 0.64) * (0.9 + 0.2 * estrato), clamp(smoothstep(0.42, 0.7, pendQ) + smoothstep(380.0, 560.0, hQ) * 0.6, 0.0, 1.0));',
        // Arbolado y calizas. Proyectar también en horizontal para no estirar las vetas al pie.
        '  vec2 rocaQ = vMundoQ.xz + vec2(0.84,0.67) * hQ;',
        '  float pxQ = length(fwidth(rocaQ));',
        '  float fino = ruido(rocaQ * 0.17) * 0.6 + ruido(rocaQ * 0.59) * 0.4;',
        '  float masa = smoothstep(0.32, 0.68, monte + 0.42 * (fino - 0.5) + 0.32 * (barranco - 0.5));',
        '  cub *= mix(vec3(1.05,1.08,1.07),vec3(0.45,0.60,0.54),masa);',
        '  cub *= mix(0.38 + 1.24 * fino,1.0,smoothstep(0.9,4.0,pxQ));',
        '  cub *= mix(vec3(1.5,1.31,1.02),vec3(1.0),smoothstep(-42.0,-29.0,hQ+4.0*fino));',
        '  float sotavento = smoothstep(0.17,0.76,0.59*barranco+0.19*monte+0.22*estrato);',
        '  float gargantas = ruido(vMundoQ.xz*0.006+q.y*vec2(0.0032,0.0016));',
        '  float rocaViva = smoothstep(0.47,0.81,pendQ*0.33 + fino*0.32 + estrato*0.22 + gargantas*0.4);',
        '  cub = mix(cub,vec3(0.89,0.855,0.74),rocaViva*(1.0-masa)*0.63);',
        '  diffuseColor.rgb *= cub * (0.42 + 1.03*sotavento) * (0.78+0.42*estrato) * (0.74+0.54*gargantas) * luz; }'].join('\n'))
      // calima por altura: la niebla común (lineal de 140 a 2600 m) dejaba los cabos de 2,5 km como una silueta
      // plana; aquí pesa algo menos y es más espesa al pie que en la cresta (se lee el relieve). Sin llegar al
      // tono del cielo: con 0,95 al pie la sierra se leía como un velo pálido y translúcido, no como monte
      .replace('#include <fog_fragment>', ['#ifdef USE_FOG',
        '  float distancia = length(cameraPosition-vMundoQ);',
        '  float fogFactor = 1.0 - exp(-distancia * 0.00038);',
        '  float hRel = clamp((vMundoQ.y + 42.0) / 380.0, 0.0, 1.0);',
        '  fogFactor *= mix(0.78, 0.5, sqrt(hRel));',
        '  vec3 veloQ = nieblaRumbo(vMundoQ, fogColor) * mix(vec3(0.88,0.95,1.04), vec3(0.55,0.75,1.04), smoothstep(0.02,0.95,hRel));',
        '  gl_FragColor.rgb = mix(gl_FragColor.rgb, veloQ, fogFactor);',
        '#endif'].join('\n'));
  };
  matSierra.customProgramCacheKey = function () { return 'aqf-sierra-9'; };
  /* Sierra: tira vertical con la cresta de ruido. traza(t) da el punto (x, z) del pie a lo largo de t (0..1):
     una recta a lo largo de la costa o un arco alrededor de la finca (las de tierra adentro: así ningún
     extremo queda a la vista desde el vaso; antes acababan en un corte vertical en pleno chapuzón) */
  function crearSierra(traza, largo, base, alto, semilla, colCresta, colPie, perfil, seg, poblado = false) {
    var r = aleatorio(semilla), N = 48, v = [], i;
    for (i = 0; i <= N + 1; i++) v.push(r());
    var n1 = function (t, f, o) { var x = (t * f + o) % N, j = Math.floor(x), k = x - j; k = k * k * (3 - 2 * k); return v[j] * (1 - k) + v[j + 1] * k; };
    seg = seg || 360;
    /* Ronda 3: una banda de monte con relieve, no una tira vertical (a ras de agua se leía como un cartón): desde
       la cresta (sobre la traza) la ladera baja hacia la finca a lo largo de «ancho» metros, con espolones y
       vaguadas que bajan por ella (ruido de crestas: 1 − |2n − 1|) y una vertiente de espaldas que cierra la
       silueta. Normales de la malla: el sol ilumina unas laderas y deja otras en sombra. El ruido de crestas es el
       «ridged multifractal» de F. Kenton Musgrave (en Ebert et al., «Texturing and Modeling: A Procedural
       Approach»): técnica publicada, código propio. */
    var ancho = Math.min(alto * 1.9, 1100), FD = poblado ? 24 : 16, FT = 3, filas = FD + FT;
    var pos = [], col = [], idx = [], ss = [], cA = C(colCresta), cB = C(colPie), q = { x: 0, z: 0 }, c = new THREE.Color();
    var cresta = [], viviendas = [], urbano = aleatorio(6201);
    for (var s0 = 0; s0 <= seg; s0++) {
      var t0 = s0 / seg;
      cresta.push(alto * (0.46 * n1(t0, 4, 0) + 0.27 * n1(t0, 11, 7) + 0.17 * n1(t0, 29, 19) + 0.065 * n1(t0, 67, 31) + 0.035 * n1(t0, 151, 5)) * (perfil ? perfil(t0) : 1));
    }
    for (var s = 0; s <= seg; s++) {
      var t = s / seg, h = cresta[s];
      traza(t, q);
      var nx = -q.x, nz = -q.z, nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;   // hacia la finca
      for (var f = 0; f <= filas; f++) {
        // f < FT: vertiente de espaldas (cae deprisa); f ≥ FT: ladera de cara, de la cresta (u = 0) al pie (u = 1)
        var u, d, y;
        if (f < FT) {
          var b = (FT - f) / FT;
          d = -ancho * 0.22 * b; y = base + h * (1 - b * b) - 40 * b;
        } else {
          u = (f - FT) / FD;
          d = ancho * u;
          // espolones: crestas que bajan por la ladera (varían a lo largo de la sierra), más marcados a media ladera
          var ruta = t * largo / 90 + u * 0.9;
          var espolon = 1 - Math.abs(2 * ruido2(ruta, semilla * 3.1 + u * 0.6) - 1);
          var espolon2 = 1 - Math.abs(2 * ruido2(ruta * 2.7 + 5, semilla + u * 1.7) - 1);
          var forma = Math.pow(1 - u, 1.35);
          y = base + h * forma + h * Math.sin(Math.PI * Math.min(u * 1.15, 1)) * (0.2 * (espolon - 0.5) + 0.08 * (espolon2 - 0.5)) * suave(0, 0.08, h / alto);
          const rugosidad = (ruido2(t * largo / 31, u * 7 + semilla) - 0.5) * 10 +
            (ruido2(t * largo / 8.5, u * 17 + semilla) - 0.5) * 5;
          y += rugosidad * (1 - u) * suave(0.0, 0.08, h / alto);
        }
        // En los cabos el frente de erosión retrocede más en vaguadas que en
        // espolones. Cruzar el nivel del mar con pendiente evita una superficie
        // coplanaria y un acantilado recto en el extremo de cada ensenada.
        var lateral = 0;
        if (base <= -42 && f >= FT) {
          const valle = ruido2(t * 15 + semilla, u * 2.4) - 0.5;
          const relieve = 0.55 * valle + 0.45 * (ruido2(t*42+semilla, u*6) - 0.5);
          lateral = ancho * u * (0.082 * valle + 0.048 * Math.sin(t*21 + u*4));
          y += (h * 0.42 * Math.sin(Math.PI * u) * relieve) - 14 * u*u - 4.5;
        }
        const px = q.x + nx*d - nz*lateral, pz = q.z + nz*d + nx*lateral;
        pos.push(px, y, pz);
        // Casas encaladas solo en las terrazas del cabo intermedio. Apoyadas sobre
        // vértices reales del terreno, con zócalo enterrado, dos alturas y tejados de teja.
        const nucleo = poblado && ruido2(t*26,u*5);
        if (poblado && f > FT + 5 && y > -36 && y < 5+37*nucleo &&
          nucleo + (ruido2(t*77,u*13)-0.5)*0.27 > 0.575 && urbano() < 0.53) {
          // Desplazar cada vivienda dentro de su triángulo, apoyándola en la
          // rasante interpolada. Así se deshacen las filas del mallado regular.
          const k = pos.length - 3, izq = k - (filas + 1)*3;
          const a = urbano() * 0.31, b = urbano() * 0.64;
          const apoyo = (j) => pos[k+j]*(1-a-b) + pos[izq+j]*a + pos[k-3+j]*b;
          if (s > 0) viviendas.push({ x: apoyo(0), y: apoyo(1), z: apoyo(2), giro: urbano()*1.8,
            w: 4.1 + urbano() * 4.9, h: urbano() < 0.63 ? 3.18 : 4.65+urbano()*3.6, tono: 0.39 + urbano() * 0.61 });
        }
        var kc = clamp((y - base) / Math.max(alto * 0.8, 1), 0, 1);
        c.copy(cB).lerp(cA, kc);
        col.push(c.r, c.g, c.b);
        ss.push(t * largo);
      }
      if (s < seg) {
        var a0 = s * (filas + 1), a1 = (s + 1) * (filas + 1);
        for (var g = 0; g < filas; g++) idx.push(a0 + g, a0 + g + 1, a1 + g, a1 + g, a0 + g + 1, a1 + g + 1);
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aS', new THREE.Float32BufferAttribute(ss, 1));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // (las normales, hacia arriba: si la traza va al revés, se dan la vuelta)
    var nrm = geo.attributes.normal, arriba = 0;
    for (i = 0; i < nrm.count; i++) arriba += nrm.getY(i);
    if (arriba < 0) { for (i = 0; i < nrm.count; i++) nrm.setXYZ(i, -nrm.getX(i), -nrm.getY(i), -nrm.getZ(i)); }
    // con descarte por el frustum: cada arco cubre unos 60-100°, y la cámara reflejada y la principal pintaban
    // también los que quedan a la espalda (0,8 ms de los 4,9 desde el mar, revisión de la ronda 2)
    var m = new THREE.Mesh(geo, matSierra); geo.computeBoundingSphere();
    scene.add(m);
    if (viviendas.length) {
      // La niebla de las casas tiene la misma escala que la del terreno, también
      // a varios kilómetros, donde la niebla lineal las volvía color cielo.
      const cal = new THREE.MeshBasicMaterial({ color: '#FCF3DE' });
      const tejado = new THREE.MeshBasicMaterial({ color: '#BB8163' });
      const calima = (sh) => {
        sh.uniforms.uNieblaAnillo = S.U.uNieblaAnillo;
        sh.uniforms.uAnilloOn = S.U.uAnilloOn;
        sh.uniforms.uMonte = { value: matSierra.color };
        sh.uniforms.uLuzCasa = S.U.uSol;
        sh.uniforms.uNocheCasa = S.U.uNight;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vCosta; varying vec4 vFachada; uniform vec3 uLuzCasa;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            vCosta = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
            vec3 cara = normalize(mat3(instanceMatrix)*normal);
            float luz = max(0.0,dot(cara,normalize(uLuzCasa)));
            vFachada = vec4(uv,luz,abs(normal.y));`);
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 uMonte; uniform float uNocheCasa; varying vec3 vCosta; varying vec4 vFachada;\n' + GLSL_NIEBLA_PARS)
          .replace('#include <color_fragment>', `#include <color_fragment>
            diffuseColor.rgb *= uMonte * mix(1.05, 0.1, uNocheCasa) * (0.73+0.94*vFachada.z);
            #ifdef FACHADA_CAL
              float franja = smoothstep(0.64,0.72,vFachada.y)*(1.0-smoothstep(0.84,0.93,vFachada.y));
              float vano = 1.0-smoothstep(0.13,0.37,abs(fract(vFachada.x*2.0)-0.5));
              float ventana = (0.28+0.72*vano)*franja*(1.0-vFachada.w);
              float encendida = smoothstep(0.69,0.95,vColor.r);
              diffuseColor.rgb *= (1.0-0.55*ventana)*smoothstep(0.05,0.60,vFachada.y);
              diffuseColor.rgb += vec3(1.42,0.63,0.22)*encendida*ventana*uNocheCasa;
            #endif`)
          .replace('#include <fog_fragment>', `
          #ifdef USE_FOG
            float bruma = (1.0 - exp(-length(cameraPosition - vCosta) * 0.00038))
              * mix(0.78, 0.5, sqrt(clamp((vCosta.y + 42.0) / 380.0, 0.0, 1.0)));
            gl_FragColor.rgb = mix(gl_FragColor.rgb, nieblaRumbo(vCosta, fogColor), bruma);
          #endif`);
      };
      cal.onBeforeCompile = tejado.onBeforeCompile = calima;
      cal.defines = { FACHADA_CAL: 1 };
      cal.customProgramCacheKey = tejado.customProgramCacheKey = () => 'pueblo-costa-3';
      const casas = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1), cal, viviendas.length);
      const tejas = new THREE.InstancedMesh(new THREE.ConeGeometry(0.76, 1, 4).rotateY(Math.PI / 4),
        tejado, viviendas.length);
      const obj = new THREE.Object3D();
      // Radiancia de las ventanas por rumbo y cota. Se almacena una sola vez
      // para que el reflejo nocturno se alinee con el caserío real de la escena.
      const luces = new Uint8Array(512);
      viviendas.forEach(({x, y, z, giro, w, h, tono}, i) => {
        const k = Math.round((-x/z-0.75)*128);
        const luz = 168*suave(0.69,0.95,tono)*suave(28,-22,y);
        for(let j=k-2;j<=k+2;j++) if(j>0 && j<511) {
          luces[j]=Math.min(255,luces[j]+luz*Math.exp(-0.74*(j-k)**2));
        }
        obj.rotation.y = giro;
        obj.scale.set(w, h + 5, w * 0.8);
        obj.position.set(x, y + (h - 5) / 2, z);
        obj.updateMatrix();
        casas.setMatrixAt(i, obj.matrix);
        casas.setColorAt(i, new THREE.Color(tono, tono, tono));
        const ht = tono>0.71 ? 0.21 : 1.15;
        obj.scale.set(w, ht, w * 0.8);
        obj.position.y = y + h + ht*0.49;
        obj.updateMatrix();
        tejas.setMatrixAt(i, obj.matrix);
      });
      casas.layers.set(1); tejas.layers.set(1);
      const costa = new THREE.DataTexture(luces,512,1,THREE.RedFormat);
      costa.magFilter = costa.minFilter = THREE.LinearFilter;
      costa.needsUpdate = true;
      S.U.uPueblo.value = costa;
      scene.add(casas, tejas);
    }
    return m;
  }
  // la costa sigue hacia levante: un cabo largo que baja al mar
  function recta(x0, x1, z) { return function (t, q) { q.x = lerp(x0, x1, t); q.z = z; }; }
  function arco(R, a0, a1) { return function (t, q) { var a = lerp(a0, a1, t) * Math.PI / 180; q.x = R * Math.cos(a); q.z = R * Math.sin(a); }; }
  // los extremos lejanos bajan al mar en una ladera larga (acababan en un tajo vertical a plena vista)
  // ronda 4: los dos cabos más a los lados (empezaban a 700 y −1100 m): delante queda mar abierto hasta el horizonte
  // y la costa se ve a los lados, en vez de una sierra que cerraba el mar como un lago
  crearSierra(recta(1900, 5600, 2500), 3700, -42, 340, 5, '#7F989A', '#A9C2C6', function (t) { return suave(0, 0.3, t) * (0.5 + 0.5 * t) * suave(1, 0.8, t); });
  crearSierra(recta(-5600, -2180, 2900), 3420, -42, 620, 8, '#86A0A3', '#AFC6CA', function (t) { return suave(1, 0.62, t) * (0.55 + 0.45 * (1 - t)) * suave(0, 0.22, t); });
  // Dos promontorios a distinta distancia del jardín. La costa gira tierra adentro tras
  // el último pinar, sin prolongar el plano de la terraza hasta el horizonte.
  crearSierra(recta(-4720, -1260, 1380), 3460, -43, 334, 37, '#869184', '#999275',
    (t) => suave(0, 0.18, t) * suave(1, 0.55, t), 392, true);
  crearSierra(arco(825, 149, 208), 850, -45, 122, 58, '#929B83', '#797B62',
    (t) => suave(0, 0.53, t) * suave(1, 0.8, t), 225);
  /* Tierra adentro (se ve desde el mar): lomas que suben hacia las sierras con su mosaico de cultivos
     (secano, olivares en marco de 7 m, tierra arada, regadío) y monte bajo en las laderas empinadas;
     cortijos y casas encaladas sueltos. Antes, un plano verde liso hasta la sierra. */
  function alturaCampo(x, z) {
    var d = Math.max(0, -z - 170);
    var n = ruido2(x / 520 + 3.1, z / 520) * 0.6 + ruido2(x / 210 + 7.7, z / 210 + 1.3) * 0.3 + ruido2(x / 90, z / 90 + 5) * 0.1;
    const falda = 0.5 + 0.5 * Math.sin(x/79 + z/90 + 2.8 * n);
    const loma = 0.6 * ruido2(x/97, z/114 + n) + 0.4 * falda;
    const relieve = suave(0, 1200, d) * (18 + 148 * n) +
      suave(0, 156, d) * (6 + 43*loma + 11 * (ruido2(x/45,z/60)-0.5)) * (1-suave(350,1200,d));
    // Los bancales siguen las curvas de nivel. Las cabeceras se redondean
    // para que los taludes se pierdan gradualmente en los cauces.
    const era = relieve / 4.7, peldaño = era-Math.floor(era);
    const cultivo = suave(0.28,0.68,ruido2(x/95,z/135))*suave(0,60,d)*(1-suave(280,550,d));
    return -0.05 + relieve + cultivo*3.1*(suave(0.29,0.62,peldaño)-peldaño);
  }
  var geoCampo = new THREE.PlaneGeometry(6000, 3000, 240, 120);
  geoCampo.rotateX(-Math.PI / 2); geoCampo.translate(0, 0, -1660);
  (function () {
    var p = geoCampo.attributes.position;
    for (var i = 0; i < p.count; i++) {
      // Concentrar el detalle junto al olivar y los bancales que asoman tras la casa.
      const u = p.getX(i)/3000, v = (-160-p.getZ(i))/3000;
      const x = u * (860 + 2140*u*u), z = -160 - v * (760+2240*v*v);
      p.setXYZ(i, x, alturaCampo(x,z), z);
    }
    geoCampo.computeVertexNormals();
  })();
  // Sombra difusa bajo los olivos. Una sola máscara de 2 m por texel, limitada
  // al primer kilómetro para evitar sombras dinámicas a esa distancia.
  const sombra = new Uint8Array(768*512).fill(255);
  const sotobosque = new THREE.DataTexture(sombra,768,512,THREE.RedFormat);
  sotobosque.generateMipmaps=true;
  sotobosque.minFilter=THREE.LinearMipmapLinearFilter;
  sotobosque.magFilter=THREE.LinearFilter;
  var matCampo = std({ color: '#FFFFFF', roughness: 1 });
  matCampo.onBeforeCompile = function (sh) {
    sh.uniforms.uOlivar = { value: sotobosque };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundoK; varying vec3 vNorK;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundoK = (modelMatrix * vec4(transformed, 1.0)).xyz; vNorK = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uOlivar; varying vec3 vMundoK; varying vec3 vNorK;\n' + GLSL_COMUN)
      .replace('#include <map_fragment>', ['#include <map_fragment>',
        '{ vec2 pK = vMundoK.xz; float pxK = max(length(fwidth(pK)), 1e-3);',
        '  vec2 qK = mat2(0.93,0.368,-0.368,0.93)*pK + 53.0 * vec2(ruido(pK / 155.0), ruido(pK / 196.0 + 7.3)) - 25.0;',
        '  vec2 tamK = vec2(106.0, 85.0); ivec2 celda = ivec2(floor(qK / tamK)); float tipo = azarCelda(celda);',
        '  vec3 SECANO = vec3(0.42, 0.36, 0.17), TIERRA = vec3(0.36, 0.25, 0.14), OLIVO = vec3(0.12, 0.15, 0.08), ARADO = vec3(0.3, 0.19, 0.1), VERDE = vec3(0.13, 0.19, 0.07), MONTE = vec3(0.09, 0.12, 0.06);',
        '  vec3 cK;',
        '  if (tipo < 0.3) cK = SECANO * (0.9 + 0.2 * azarCelda(celda + ivec2(7, 3)));',
        '  else if (tipo < 0.64) {',
        // olivar: copas en marco de 7 m; a lo lejos (copas de menos de 2 píxeles), su color medio
        '    vec2 g = pK / 7.0, gi = floor(g), gf = fract(g) - 0.5 - (azar2(gi) - 0.5) * 0.3;',
        '    float copa = 1.0 - smoothstep(0.2, 0.33, length(gf)), vis = 1.0 - smoothstep(1.2, 3.0, pxK / 7.0 * 6.0);',
        '    cK = mix(mix(TIERRA, OLIVO, 0.32), mix(TIERRA, OLIVO, copa), vis*smoothstep(520.0,900.0,length(pK)));',
        '  } else if (tipo < 0.8) cK = ARADO * (0.9 + 0.2 * azarCelda(celda + ivec2(1, 9)));',
        '  else cK = VERDE;',
        // monte bajo en las pendientes, más arriba y lejos; lindes algo más oscuras
        '  float pend = 1.0 - normalize(vNorK).y;',
        '  cK = mix(cK, MONTE, clamp(smoothstep(0.08, 0.22, pend) + smoothstep(1400.0, 2600.0, -pK.y) * 0.5, 0.0, 0.85));',
        '  vec2 fq = fract(qK / tamK); float borde = min(min(fq.x, 1.0 - fq.x) * tamK.x, min(fq.y, 1.0 - fq.y) * tamK.y);',
        // menos contraste entre parcelas (de lejos se leía como un camuflaje): todas tiran al ocre del verano
        '  cK = mix(vec3(0.27, 0.22, 0.12), cK, 0.69);',
        '  cK *= mix(0.88, 1.0, smoothstep(0.0, 3.0 + pxK, borde));',
        '  cK *= 0.88 + 0.24 * ruido(pK / 33.0);',
        // junto a la finca, el prado seco en que acaba el césped (cesped.js), y el mosaico de cultivos a partir de
        // unos 150 m del borde (antes, la mezcla iba al revés: el mosaico pegado al césped y el prado lejos)
        '  cK = mix(cK, vec3(0.23, 0.2, 0.08) * (0.9 + 0.2 * ruido(pK / 9.0)), smoothstep(-320.0, -190.0, pK.y + 40.0 * (ruido(pK / 70.0) - 0.5)));',
        // Matorral en las lindes y las vaguadas. Las franjas siguen la cota
        // real de la malla, incluida la variación de pendiente de los bancales.
        '  float granoK = ruido(pK*0.68)*0.46 + ruido(pK*0.315)*0.32 + ruido(pK*1.6)*0.22;',
        '  float grupoK = ruido(pK*0.019) * 0.52 + ruido(pK*0.082)*0.21 + granoK*0.27;',
        '  float ribazo = smoothstep(0.54,0.71,grupoK+min(0.25,pend*2.7)+(1.0-smoothstep(1.0,5.5,borde))*0.13);',
        '  float surco = sin((vMundoK.y+0.12*granoK)*1.3368);',
        '  float era = smoothstep(0.04,0.16,pend)*(1.0-smoothstep(0.14,0.50,pend));',
        '  cK *= 1.0+era*surco*0.27;',
        '  cK = mix(cK, mix(vec3(0.038,0.065,0.021),vec3(0.14,0.18,0.047),granoK),ribazo);',
        '  vec2 uvK = vec2(0.5+pK.x/1536.0,(-pK.y-160.0)/1024.0);',
        '  float bajoK = texture(uOlivar,uvK).r;',
        '  float camino = abs(pK.y+277.0+23.0*sin(pK.x*0.018)+9.0*sin(pK.x*0.039));',
        '  cK = mix(cK,vec3(0.52,0.39,0.23),0.76*(1.0-smoothstep(1.12,2.4+pxK*0.25,camino)));',
        '  diffuseColor.rgb = cK * bajoK * (0.32+0.75*granoK+0.55*grupoK); }'].join('\n'));
  };
  matCampo.customProgramCacheKey = function () { return 'aqf-campo-3'; };
  var campo = new THREE.Mesh(geoCampo, matCampo);
  campo.receiveShadow = false; campo.frustumCulled = false;
  campo.layers.set(1);   // fuera del reflejo plano: a cientos de metros y a ras del horizonte, el pretil lo tapa
  scene.add(campo);
  /* A los dos lados de la finca, el mismo prado seco hasta el borde de la costa (el césped acaba en |x| = 150 y
     el campo empezaba 160 m tierra adentro: entre los dos, nada). Filas más juntas junto al borde, donde el
     terreno baja a encontrarse con la ladera (alturaLadera, sin escalón fuera de la finca). */
  var zFin = Z_BORDE + 0.28;
  [-1, 1].forEach(function (lado) {
    var g = new THREE.PlaneGeometry(1, 1, 114, 12); g.rotateX(-Math.PI / 2);
    var p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      // x y z crecen con los de la malla (si no, los triángulos quedan del revés): filas densas junto al borde
      var u = p.getX(i) + 0.5, v = p.getZ(i) + 0.5;
      var x = lado > 0 ? 150 + 2850 * u : -3000 + 2850 * u, z = -160 + (zFin + 160) * (1 - Math.pow(1 - v, 1.8));
      var y = lerp(alturaCampo(x, z), alturaLadera(x, 0), suave(zFin - 5, zFin, z));
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    var franja = new THREE.Mesh(g, matCampo);
    franja.receiveShadow = false; franja.frustumCulled = false; franja.layers.set(1);
    scene.add(franja);
  });
// Parcelas de olivar con marcos de plantación distintos, claros entre fincas
  // y alguna copa asilvestrada a lo largo del camino del cortijo.
  (function olivar() {
    const r=aleatorio(790), pies=[], ligero=S.calidad.movil || S.nivel<2;
    const arbol = (x,z,libre)=>{
      if(Math.abs(x)>710 || z>-178 || z< -880) return;
      if(Math.abs(z+277+23*Math.sin(x*0.018)+9*Math.sin(x*0.039))<4) return;
      const h=alturaCampo(x,z), tam=(1.34+1.68*r())*(libre?1.12:1);
      const esbelto=libre && r()<0.17;
      const tono=C(esbelto?'#31492D':libre?'#55602D':r()<0.5?'#636630':'#697443')
        .multiplyScalar(0.58+r()*0.79);
      pies.push([x,h-tam*0.25,z,tam*(esbelto?0.34:1),tam*(esbelto?2:0.87+r()*0.24),r()*6.28,tono]);
      const cx=(x+768)*0.5, cz=(-z-160)*0.5;
      for(let j=Math.floor(cz)-3;j<cz+4;j++) for(let i=Math.floor(cx)-4;i<cx+4;i++) {
        const d=Math.hypot((i+0.74-cx)*0.83,j+0.4-cz);
        const k=i+j*768;
        sombra[k]=Math.min(sombra[k],64+191*suave(0.08,tam*1.14,d));
      }
    };
    for(let i=-6;i<=6;i++) for(let j=0;j<5;j++) {
      const px=i*108+22*(r()-0.5), pz=-236-j*123+r()*22;
      if(r()<0.25 && Math.abs(i)+j>1) continue;
      const a=0.82*r()-0.41, n=Math.floor(3+3*r()), m=Math.floor(2+4*r());
      const paso=ligero?11.8:9.4;
      for(let u=-n;u<=n;u++) for(let v=-m;v<=m;v++) {
        const x=px+paso*(u*Math.cos(a)-v*Math.sin(a))+1.6*(r()-0.5);
        const z=pz+paso*(u*Math.sin(a)+v*Math.cos(a))+1.2*(r()-0.5);
        if(ruido2(x/43,z/32)+0.29*r()<0.50 || (ligero&&r()<0.3)) continue;
        arbol(x,z,false);
      }
    }
    for(let i=0;i<320;i++) {
      const x=r()*1060-530, z=-277-23*Math.sin(x*0.018)-9*Math.sin(x*0.039);
      if(ruido2(x/51,7.7)+r()*0.26>0.49) arbol(x,z+(r()>0.26?1:-1)*(4.2+r()*13),true);
    }
    // Los terrenos de los lados también llegan hasta el pretil. Rodales
    // escalonados de algarrobos y cipreses, con claros abiertos al mar.
    const borde = aleatorio(6246), primerPlano = [];
    for (const lado of [-1,1]) {
      for (let k=0; k<14; k++) {
        const cx = 50 + 10*k + borde()*9, cz = -5 - borde()*39;
        for (let j=0; j<(ligero ? 7 : 12); j++) {
          const x = lado * (cx + 25*(borde()-0.5));
          const z = Math.min(1,cz + 18*(borde()-0.5));
          const h = 1.8 + borde()*3.5, cipres = borde()<0.13;
          const color = C(cipres ? '#345037' : borde()<0.5 ? '#556034' : '#606F42')
            .multiplyScalar(0.6+borde()*0.8);
          (Math.abs(x)<100 ? primerPlano : pies).push([x,-0.25*h,z,h*(cipres?0.25:1.04),h*(cipres?1.46:0.73+borde()*0.19),borde()*6.28,color]);
        }
      }
    }
    for (const [lista,geo,matH] of [[pies,copaPino(true),follajeLejano()], [primerPlano,copaCercana(true),hojasCercanas]]) {
      const olivos=new THREE.InstancedMesh(geo,matH,lista.length), obj=new THREE.Object3D();
      lista.forEach(([x,y,z,ancho,alto,giro,tono],i)=>{
        obj.position.set(x,y,z);
        obj.rotation.y=giro;
        obj.scale.set(ancho,alto,ancho);
        obj.updateMatrix();
        olivos.setMatrixAt(i,obj.matrix);
        olivos.setColorAt(i,tono);
      });
      olivos.layers.set(1);
      olivos.name='Olivares';
      scene.add(olivos);
    }
    sotobosque.needsUpdate=true;
  })();

  /* Casas encaladas y cortijos sueltos por las lomas (instancias: paredes y tejados de teja) */
  (function () {
    var N = 70, r = aleatorio(97);
    var cuerpo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    var tejado = new THREE.ConeGeometry(0.74, 0.38, 4, 1).rotateY(Math.PI / 4).translate(0, 1.19, 0);
    var matP = std({ color: '#EDE8DF', roughness: 0.9 });
    // asentadas: el pie de la pared, más oscuro (sombra de contacto y salpicaduras de tierra), para que no floten
    matP.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSobreSuelo;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSobreSuelo = (instanceMatrix * vec4(transformed, 1.0)).y - (instanceMatrix[3].y + 3.3);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSobreSuelo;')
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(0.45, 1.0, smoothstep(-0.4, 1.6, vSobreSuelo));');
    };
    matP.customProgramCacheKey = function () { return 'aqf-cortijo-1'; };
    var mP = new THREE.InstancedMesh(cuerpo, matP, N);
    var mT = new THREE.InstancedMesh(tejado, std({ color: '#A85E45', roughness: 0.85 }), N);
    // arboleda de cada cortijo (algarrobos, olivos, eucaliptos): masas oscuras que lo asientan en la loma
    var NA = N * 3, mA = new THREE.InstancedMesh(abollar(new THREE.IcosahedronGeometry(1, 1), 0.25, 98), std({ color: '#FFFFFF', roughness: 1 }), NA);
    var tonosA = ['#3F5233', '#4A5C38', '#55653D'].map(function (h) { return C(h); });
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pp = new THREE.Vector3(), ey = new THREE.Vector3(0, 1, 0);
    var n = 0, na = 0;
    for (var i = 0; i < 400 && n < N; i++) {
      var x = (r() - 0.5) * 3200, z = -230 - Math.pow(r(), 1.4) * 1500;
      if (Math.abs(x) < 160 && z > -330) continue;
      var y = alturaCampo(x, z), w = 8 + r() * 7, d = 7 + r() * 5, h = r() < 0.4 ? 6 : 3.6;
      q.setFromAxisAngle(ey, r() * 6.28);
      // el tejado a su altura; las paredes bajan 3 m bajo tierra (en ladera no queda el cubo en el aire)
      sc.set(w, h, d); pp.set(x, y - 0.3, z); m.compose(pp, q, sc); mT.setMatrixAt(n, m);
      sc.set(w, h + 3, d); pp.set(x, y - 3.3, z); m.compose(pp, q, sc); mP.setMatrixAt(n, m);
      n++;
      for (var k = 0; k < 3 && na < NA; k++) {
        var a = r() * 6.28, dd = 9 + r() * 9, e = 2.6 + r() * 2.2, xa = x + Math.cos(a) * dd, za = z + Math.sin(a) * dd;
        q.setFromAxisAngle(ey, r() * 6.28); sc.set(e * 1.15, e * 0.85, e); pp.set(xa, alturaCampo(xa, za) + e * 0.6, za);
        m.compose(pp, q, sc); mA.setMatrixAt(na, m); mA.setColorAt(na, tonosA[na % 3]); na++;
      }
    }
    mP.count = mT.count = n; mA.count = na;
    [mP, mT, mA].forEach(function (o) { o.frustumCulled = false; o.layers.set(1); scene.add(o); });   // fuera del reflejo plano (a cientos de metros no se verían)
  })();
  // tierra adentro, en arco alrededor de la finca y bajando a la costa por los dos lados; el pie, del tono del
  // monte (con el pie claro, la niebla las dejaba del color del cielo, como un velo)
  var bajaA = function (t) { return suave(0, 0.13, t) * suave(1, 0.87, t); };
  crearSierra(arco(1050, -170, -10), 2930, 0, 240, 13, '#738F72', '#6D8769', bajaA, 420);
  crearSierra(arco(2050, -174, -6), 6010, -10, 640, 21, '#8DA3AE', '#8299A3', bajaA, 560);

  const casa = new THREE.Group();
  scene.add(casa);
  construirVivienda(S, casa);
  // Geranios en el balcón y junto al pórtico.
  (function () {
    const lotes = new Map(), acabado = std({ vertexColors: true, roughness: 0.84 });
    function pieza(g, m) {
      if (typeof m === 'string') {
        const c = C(m), colores = new Float32Array(g.attributes.position.count * 3);
        for (let i = 0; i < colores.length; i += 3) c.toArray(colores, i);
        g.setAttribute('color', new THREE.BufferAttribute(colores, 3));
        m = acabado;
      }
      if (!lotes.has(m)) lotes.set(m, []);
      lotes.get(m).push(g);
    }
    // Tiesto de barro con labio y tierra, mata de geranio y cabezuelas
    // agrupadas en el extremo de los tallos. La altura de cada uno rompe la hilera.
    const geranios = crearFollaje(941), rnd = geranios.rnd;
    const punto = (x, y, z) => new THREE.Vector3(x, y, z), arriba = punto(0, 1, 0);
    function maceta(x, y, z, r, color, flor) {
      function barro(sup, inf, h, alt, tono) {
        pieza(new THREE.CylinderGeometry(r * sup, r * inf, r * h, 12).translate(x, y + r * alt, z), tono);
      }
      barro(0.96, 0.64, 1.36, 0.68, color);
      barro(1.03, 1, 0.22, 1.31, '#C4734D');
      barro(0.9, 0.9, 0.05, 1.415, '#503629');
      const centro = punto(x - 0.15 * r, y + 1.78 * r, z);
      geranios.nucleo({ centro, radios: punto(r, 0.68 * r, 1.12 * r), c: C('#374B21'), segs: 6, degradado: 0.74 });
      geranios.hojas({ centro, radios: punto(0.96 * r, 0.62 * r, 1.04 * r), n: S.calidad.movil ? 64 : 135,
        largo: 0.43 * r, ancho: 0.35 * r, caida: 0.23 * r, color: rr => variar('#527232', rr, 0.34, 0.09) });
      for (let i = 0; i < 11; i++) {
        const az = i * 2.4 + z, rad = (0.6 + rnd() * 0.65) * r;
        const eje = punto(rad * Math.cos(az), r * (0.38 + rnd() * 0.72), rad * Math.sin(az));
        const extremo = centro.clone().add(eje), l = eje.length(), f = (0.125 + 0.09 * rnd()) * r;
        geranios.hoja(centro, eje.normalize(), arriba, l, 0.015, 0, arriba, C('#5F6F39'), null, 0, 0);
        geranios.hojas({ centro: extremo, radios: punto(f*0.68,f*0.52,f*0.68), n: S.calidad.movil ? 9 : 19,
          largo: f*0.67, ancho: f*0.87, caida: f*0.15, hondo: 0.46, color: rr=>variar(flor, rr, 0.38, 0.11) });
      }
    }
    maceta(10.43, 3.13, -18.85, 0.235, '#AA623D', '#F94861');
    maceta(10.41, 3.13, -18.35, 0.174, '#C4734E', '#FD7265');
    maceta(10.46, 3.13, -15.48, 0.26, '#AD5D3C', '#EF4354');
    maceta(10.47, 3.13, -9.03, 0.24, '#A35732', '#ED3653');
    maceta(7.84, 0.12, -8.13, 0.315, '#A75632', '#E73448');
    maceta(7.21, 0.12, -7.91, 0.194, '#BC6540', '#F78578');
    maceta(8.27, 0.12, -14.85, 0.268, '#A95731', '#F16766');
    const flores = new THREE.Mesh(geranios.geometria(), crearMatFollaje(S, { clave: 'arbusto', rugosidad: 0.72 }));
    flores.castShadow = flores.receiveShadow = true;
    casa.add(flores);

    for (const [material, partes] of lotes) {
      const malla = new THREE.Mesh(mergeGeometries(partes), material);
      malla.castShadow = malla.receiveShadow = true;
      casa.add(malla);
      partes.forEach(g => g.dispose());
    }
  })();
  /* La casa queda al fondo del jardín, de cara al mar: solo se ve al mirar desde el mar */
  casa.rotation.y = Math.PI / 2;
  casa.position.set(7.5, 0, -26.5);
  // de noche, la luz de los ventanales sale a la terraza y al césped (base.js, U_FAROLES[2] y [3])
  casa.updateMatrixWorld(true);
  [-12.9, -9.5].forEach(function (zl, i) {
    var v = casa.localToWorld(new THREE.Vector3(9.45, 1.5, zl));
    U_FAROLES.uFaroles.value[2 + i].set(v.x, v.y, v.z, 0);
  });
  // el camino de grava del jardín acaba en el borde de la terraza (cesped.js)
  S.finTerraza = casa.localToWorld(new THREE.Vector3(6.2, 0, -11.5));
  Object.assign(S, { muroIzq, muroCen, muroDer, pretilIzq, pretilDer, albIzq, albDer, matSierra, mar, laderaMar, pinos, casa, alturaLadera });
}
