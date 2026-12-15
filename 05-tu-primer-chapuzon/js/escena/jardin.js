/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · jardin.js
   Vegetación mediterránea (palmeras, olivo, cipreses, arbustos), mobiliario (tumbonas,
   sombrilla, faroles, caseta, bomba de calor), pasos de piedra, lavanda y su colocación por fase.
   ========================================================================== */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { C, abollar, aleatorio, ruido2 } from './base.js';
import { crearMaterialesPalmera, crearPalmera } from './vegetacion.js';
import { GLSL_BRISA, crearFollaje, crearMatFollaje, variar } from './follaje.js';
import { RELLENO } from './pbr.js';

// ronda 5 (TBT del móvil): la construcción cede el hilo tras las palmeras y tras los árboles (era una tarea de
// 300 ms con la CPU × 4); escena.js la espera
const cederJ = () => (globalThis.scheduler && typeof globalThis.scheduler.yield === 'function' ? globalThis.scheduler.yield() : new Promise((r) => setTimeout(r, 0)));
export async function crearJardin(S) {
  const { RBG, Z_BORDE, mat, scene, std } = S;
  Object.assign(S, { colocarJardin });
  /* Vegetación mediterránea */
  var rv = aleatorio(21);
  /* Árboles y matas de hojas de geometría (follaje.js); en móvil y nivel 1, la mitad de hojas */
  var ligeraV = S.calidad.movil || S.nivel < 2, kH = ligeraV ? 0.5 : 1;
  var matArbusto = crearMatFollaje(S, { rugosidad: 0.72, viento: !ligeraV, clave: 'arbusto' });
  var matOlivoH = crearMatFollaje(S, { rugosidad: 0.77, viento: !ligeraV, enves: new THREE.Color(1.35, 1.44, 1.54), clave: 'olivo' });
  var matCipres = crearMatFollaje(S, { rugosidad: 0.85, clave: 'cipres' });
  var matLavanda = crearMatFollaje(S, { rugosidad: 0.85, viento: true, clave: 'lavanda' });
  // corteza CC0 del olivo (bark_brown_02, Poly Haven) cuando llega; hasta entonces, texturas de 1 × 1
  var matCorteza = new THREE.MeshStandardMaterial({ color: '#9C9488', roughness: 1, map: RELLENO.col, normalMap: RELLENO.nor, roughnessMap: RELLENO.arm, aoMap: RELLENO.arm });
  matCorteza.normalScale.set(1.22, 1.22);
  matCorteza.aoMapIntensity = 0.63;
  matCorteza.onBeforeCompile = function (sh) {
    sh.uniforms.uSol = S.U.uSol; sh.uniforms.uSolCol = S.U.uSolCol;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSol, uSolCol;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        // El reflejo de la grava aclara las fibras grises entre las grietas oscuras.
        diffuseColor.rgb = mix(diffuseColor.rgb, sqrt(max(diffuseColor.rgb, vec3(0.0))), 0.21);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse += BRDF_Lambert(material.diffuseColor) *
          uSolCol * max(uSol.y, 0.0) * vec3(0.32, 0.29, 0.19);`);
  };
  matCorteza.customProgramCacheKey = () => 'aqf-olivo-corteza';
  S.texturasArboles = function () {
    if (!S.conTexturas) return Promise.resolve();
    return S.pbr.cargar('corteza-olivo', '512').then(function (t) {
      // ronda 4: subida en reposo antes de asignarse (llega después del primer fotograma)
      return t && S.subirTexturas ? S.subirTexturas([t], true).then(function () { return t; }) : t;
    }).then(function (t) {
      if (!t) return;
      matCorteza.map = t.map || RELLENO.col; matCorteza.normalMap = t.normalMap || RELLENO.nor;
      matCorteza.roughnessMap = matCorteza.aoMap = t.armMap || RELLENO.arm; matCorteza.color.set('#FFF8EF');
      S.sombraSucia = true; S.despertar && S.despertar();
    });
  };
  /* Rama o tronco: tubo por una curva con el radio de cada anillo y UV a escala de la corteza (1 m) */
  function rama(puntos, r0, r1, segs) {
    var curva = new THREE.CatmullRomCurve3(puntos), largo = curva.getLength();
    const lados = r0 >= 0.2 ? 18 : r0 > 0.09 ? 9 : 6;
    var g = new THREE.TubeGeometry(curva, segs, 1, lados, false), p = g.attributes.position, uv = g.attributes.uv, c = new THREE.Vector3();
    for (var i = 0; i <= segs; i++) {
      var t = i / segs, rr = r0 + (r1 - r0) * Math.pow(t, 0.8);
      curva.getPointAt(t, c);
      if (r0 >= 0.2) rr *= 1 + 0.43 * Math.exp(-t * largo * 5);
      for (var j = 0; j <= lados; j++) {
        var k = i * (lados + 1) + j, a = (j % lados) * Math.PI * 2 / lados;
        var nudo = 1 + 0.12 * Math.sin(t * largo * 9 + 2 * a) * Math.sin(a * 2 + t * 5) + 0.09 * Math.cos(3 * a + t * 4);
        if (lados > 10) nudo += 0.11 * Math.sin(a * 6 - 4.3 * t + Math.cos(a * 2));
        p.setXYZ(k, c.x + (p.getX(k) - c.x) * rr * nudo, c.y + (p.getY(k) - c.y) * rr * nudo, c.z + (p.getZ(k) - c.z) * rr * nudo);
        // Las fibras siguen la rama y cierran una vuelta completa en la costura.
        uv.setXY(k, j / lados * Math.max(1, Math.round(3.14 * (r0 + r1))), t * largo);
      }
    }
    g.computeVertexNormals();
    const normal = g.attributes.normal;
    for (let k = 0; k < p.count; k += lados + 1) {
      c.fromBufferAttribute(normal, k).add(new THREE.Vector3().fromBufferAttribute(normal, k + lados)).normalize();
      normal.setXYZ(k, c.x, c.y, c.z);
      normal.setXYZ(k + lados, c.x, c.y, c.z);
    }
    var m = new THREE.Mesh(g, matCorteza); m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  var V3 = function (x, y, z) { return new THREE.Vector3(x, y, z); };
  /* Olivo centenario: tronco retorcido y hueco que se abre en tres brazos; copa rala de hojas estrechas,
     verde grisáceo por el haz y plateadas por el envés, en 7 grupos al final de las ramas */
  function crearOlivo(semilla, linde = false) {
    var g = new THREE.Group(), r = aleatorio(semilla), F = crearFollaje(semilla, !ligeraV);
    g.add(rama([V3(0, -0.23, 0), V3(0.08, 0.5, 0.05), V3(-0.06, 1.0, 0.1), V3(0.05, 1.35, 0)], 0.31, 0.2, 18));
    // Los contrafuertes del cuello de la raíz se enroscan en el tronco hasta sus horquillas.
    for (let j = 0; j < 5; j++) {
      const a = j * 1.257, B = [];
      for (let i = 0; i <= 5; i++) {
        const t = i / 5, h = t * (1.46 + 0.18 * Math.sin(a)) - 0.2;
        const rad = 0.44 * Math.exp(-t * 6) + 0.245 - 0.065 * t;
        B.push(V3(Math.sin(h * 4.7) * 0.067 + rad * Math.cos(a + t * 1.1), h, rad * Math.sin(a + t * 1.1) + 0.06));
      }
      g.add(rama(B, 0.125, 0.048, 8));
    }
    var puntas = [];
    [[1.28, 0.2], [-1.18, 0.5], [0.2, -1.31]].forEach(function (d, i) {
      var a = V3(0.05, 1.3, 0), b = V3(d[0] * 0.55, 1.8 + r() * 0.23, d[1] * 0.55), c = V3(d[0] * 1.16, 2.12 + r() * 0.42, d[1] * 1.16);
      const recodo = a.clone().lerp(b, 0.49).add(V3(-d[1] * 0.12, -0.14, d[0] * 0.12));
      g.add(rama([a, recodo, b, c], 0.17, 0.051, 11));
      puntas.push(c);
      var s1 = V3(d[0] * 0.5 + (r() - 0.5) * 0.8, 2.9 + r() * 0.3, d[1] * 0.5 + (r() - 0.5) * 0.8);
      g.add(rama([b, s1], 0.08, 0.03, 6)); puntas.push(s1);
    });
    const vertice = V3(0.13, 3.18, 0.08);
    g.add(rama([puntas[1].clone().lerp(puntas[0], 0.05), vertice], 0.052, 0.018, 5));
    puntas.push(vertice);
    // Tres o cuatro horquillas por rama: los brotes terminales crecen en abanico.
    // Las hojas plateadas se concentran al final, dejando entrever madera y cielo.
    puntas.forEach(function (c, i) {
      for (let j = 0; j < 4; j++) {
        const a = 1.57 * j + i * 2.4 + (r() - 0.5) * 0.65;
        const d = 0.32 + 0.54 * r(), y = c.y + 0.12 + 0.56 * r() - 0.49 * d;
        const centro = V3(c.x + d * Math.cos(a), y, c.z + d * Math.sin(a));
        const codo = c.clone().lerp(centro, 0.48);
        codo.y += (r() - 0.4) * 0.18;
        g.add(rama([c, codo, centro], 0.042, 0.011, 4));
        const tono = r() > 0.25 ? '#778967' : '#82906C';
        // Ramillas leñosas, cada una con varios brotes que se abren al sol.
        const ramas = linde ? (ligeraV ? 3 : 5) : (ligeraV ? 5 : 8);
        for (let k = 0; k < ramas; k++) {
          const ang = 2.4 * k + a, v = V3(Math.cos(ang), 1.7 * r() - 0.63, Math.sin(ang)).normalize();
          const nac = centro.clone().addScaledVector(v, 0.15 + r() * 0.19);
          F.hoja(centro, v, V3(0, 1, 0), nac.distanceTo(centro), 0.014, 0, v, C('#63583B'), null, 0, 0);
          for (let l = 0; l < (linde ? 3 : 5); l++) {
            const normal = v.clone().add(V3(r() - 0.5, r() - 0.32, r() - 0.5)).normalize();
            const p = nac.clone().addScaledVector(normal, 0.19 + r() * 0.3);
            const color = variar(tono, r, 0.23, 0.065).multiplyScalar(0.95 + 0.23 * normal.y);
            if (linde) F.brote(nac, p, normal, 8, 0.152, ligeraV ? 0.052 : 0.032, 0.032, color, 1.14, 0.31);
            else F.brote(nac, p, normal, ligeraV ? 8 : 10, 0.127, ligeraV ? 0.039 : 0.025, 0.029, color, 1.06, 0.52);
          }
        }
      }
    });
    const troncoO = mergeGeometries(g.children.map(h => h.geometry));
    g.clear();
    const maderaO = new THREE.Mesh(troncoO, matCorteza);
    maderaO.castShadow = maderaO.receiveShadow = true;
    g.add(maderaO);
    var copa = new THREE.Mesh(F.geometria(), matOlivoH); copa.castShadow = true; copa.receiveShadow = true;
    g.add(copa);
    return g;
  }
  // El interior de los cipreses comparte una textura de ramillas ascendentes
  // que conserva el sombreado entre los brotes y se filtra al alejar la cámara.
  const matCipresInterior = (() => {
    const lado = 128, alto = lado*2, datos = new Uint8Array(lado*alto*4);
    const azar = aleatorio(236);
    for (let y=0; y<alto; y++) for (let x=0; x<lado; x++) {
      const u = x + 3.1 * Math.sin(y*0.19+x*0.28);
      const pliegue = ruido2(u*0.13,y*0.04);
      const ramilla = ruido2(u*0.43+y*0.167,y*0.21);
      const k = Math.round(Math.min(255,24+pliegue*89+ramilla*98+azar()*47));
      const i = (y*lado+x)*4;
      datos[i] = k; datos[i+1] = k; datos[i+2] = Math.round(0.94*k); datos[i+3] = 255;
    }
    const map = new THREE.DataTexture(datos,lado,alto);
    map.wrapS = THREE.RepeatWrapping;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ vertexColors:true, roughness:1, map });
  })();
  /* Ciprés mediterráneo. El follaje sigue los pliegues del mismo perfil
     que da sombra entre ramillas. La punta se vence con la altura. */
  function crearCipres(alto, semilla, densidad = 1) {
    const F = crearFollaje(semilla), r = F.rnd;
    const sesgo = t => t * (0.11 * Math.sin(semilla * 2.1 + t * 5.3) + 0.04 * Math.sin(t * 12.7));
    function radio(t, a) {
      const perfil = Math.sin(Math.PI * (0.13 + t * 0.87));
      const pliegue = 0.1 * Math.sin(4 * a + t * 15 + semilla) + 0.067 * Math.cos(7 * a - 13 * t);
      return 0.56 * Math.pow(Math.max(0, perfil), 0.67) * (1.07 - t * 0.46)
        * (1 + pliegue + 0.063 * Math.sin(t * 32 - 3 * a) + 0.046 * Math.sin(t * 58 + a));
    }
    const perfil = [], anillos = densidad < 1 ? 21 : 37;
    for (let i = 0; i <= anillos; i++) perfil.push(new THREE.Vector2(1, i / anillos));
    const nucleo = new THREE.LatheGeometry(perfil, 16), np = nucleo.attributes.position;
    const color = new THREE.BufferAttribute(new Float32Array(3 * np.count), 3);
    const verde = C('#547349');
    for (let k = 0; k < np.count; k++) {
      const t = np.getY(k), a = Math.atan2(np.getZ(k), np.getX(k));
      const rr = radio(t, a) * 0.85;
      np.setXYZ(k, rr * Math.cos(a) + sesgo(t), t * alto, rr * Math.sin(a));
      const luz = (0.58 + 0.53 * t) * (0.63 + 0.76 * ruido2(np.getX(k) * 7 + t * 23, np.getZ(k) * 8));
      color.setXYZ(k, verde.r * luz, verde.g * luz, verde.b * luz);
    }
    nucleo.setAttribute('color', color);
    nucleo.computeVertexNormals();
    const n = Math.round(515 * kH * densidad);
    for (let k = 0; k < n; k++) {
      // Reparto espiral con pequeñas irregularidades para cubrir también
      // las caras de sombra en la linde, donde hay menos brotes por metro.
      const t = (k+0.9*r())/n * 0.983, a = k*2.39996 + r()*0.49, rr = radio(t, a);
      const nrm = V3(Math.cos(a), 0.23 + Math.pow(t, 6), Math.sin(a)).normalize();
      const p = V3(Math.cos(a) * rr * 0.78 + sesgo(t), t * alto, Math.sin(a) * rr * 0.78);
      const alzada = (0.15 + r() * 0.17) * Math.min(1, (1 - t) * 9);
      const fin = p.clone().addScaledVector(nrm, rr * (0.145 + r() * 0.18));
      fin.y += alzada;
      const tono = variar('#47643C', r, 0.24, 0.07).multiplyScalar(0.73 + 0.46 * t);
      const esc = Math.min(1, 0.3 + (1 - t) * 5);
      F.brote(p, fin, nrm, 6, 0.094 * esc, (densidad < 1 ? 0.041 : 0.025) * esc, -0.015, tono, 0.48);
    }
    const gm = new THREE.Group();
    const mN = new THREE.Mesh(nucleo, matCipresInterior);
    const mH = new THREE.Mesh(F.geometria(), matCipres);
    [mN, mH].forEach(function (m) { m.castShadow = true; m.receiveShadow = true; gm.add(m); });
    return gm;
  }
  /* Arbusto (pitósporo o mirto) y buganvilla: mata densa de hojas sobre un núcleo oscuro; la buganvilla
     lleva brácteas fucsias por fuera y arriba */
  function crearArbusto(semilla, esc, buganvilla) {
    const F = crearFollaje(semilla), r = F.rnd;
    const rad = V3(0.61 + 0.22 * r(), 0.43 + 0.17 * r(), 0.51 + 0.2 * r()).multiplyScalar(esc);
    const centro = V3(0, rad.y * 0.81, 0);
    const tonoHoja = buganvilla ? '#49703B' : ['#667941', '#526B38', '#5C7B4B'][semilla % 3];
    const tonoFlor = ['#DB326A', '#D34480', '#C92965', '#EF4C7E'][semilla % 4];
    const largoRama = 0.14 + 0.18 * r();
    F.nucleo({ centro, radios: rad.clone().multiplyScalar(0.67), c: C('#34492C'), degradado: 0.65 });
    // Brotes cortos al pie y ramificaciones laterales que nacen sobre una base leñosa común.
    F.hojas({ centro, radios: rad.clone().multiplyScalar(0.89), n: Math.round(775 * kH * esc), largo: 0.096, ancho: 0.056, caida: 0.013, arriba: 0.08, hondo: 0.32, bultos: 0.34,
      viento: 0.46, color: function (rr) { return variar(tonoHoja, rr, 0.29, 0.1); } });
    for (let j = 0; j < 8; j++) {
      const a = j * 2.4 + semilla, l = 0.15 + 0.32 * r();
      const pie = V3(Math.cos(a) * l, -0.035, Math.sin(a) * l).multiplyScalar(esc);
      const rama = centro.clone().addScaledVector(pie, 0.43).sub(pie), largo = rama.length();
      F.hoja(pie, rama.normalize(), V3(1,0,0), largo, 0.049, 0, V3(0,1,0), C('#4C3825'), C('#71623B'), 0, a);
    }
    // Las flores se reúnen al final de las ramas. Las manchas de color tienen un frente iluminado
    // y un interior oscuro, y los brotes sobresalen de la silueta de la mata.
    {
      for (var k = 0; k < 32; k++) {
        var a = k * 2.4 + semilla, y = -0.56 + 1.53 * (k + r()) / 32, rh = Math.sqrt(1 - y * y);
        var x = Math.cos(a) * rh, z = Math.sin(a) * rh;
        var b = 1.08 + 0.62 * (ruido2(x * 2.3 + y * 1.7 + semilla, z * 2.3 - y * 1.1) - 0.5);
        b *= 0.84 + largoRama * Math.sin(a * 2.12 + y) + 0.16 * r();
        var c = V3(rad.x * x * b, centro.y + rad.y * y * b, rad.z * z * b);
        var e = (0.083 + r() * 0.094) * esc;
        // Tres brácteas de papel alrededor de la flor blanca. Los racimos
        // comparten tono, con los brotes más claros en el extremo de cada tallo.
        const eje = c.clone().sub(centro).normalize();
        const peso = 0.43 + 0.17 * y + 0.08 * (b - 1);
        F.hoja(centro, eje, V3(0,1,0), c.distanceTo(centro), 0.021, 0, eje, C('#4B4820'), null, peso, a, 0);
        const ramilla = c.clone().lerp(centro, 0.1);
        F.hojas({ centro: ramilla, radios: V3(e * 1.2, e * 1.25, e), n: Math.round((buganvilla ? 22 : 32) * kH * esc),
          largo: 0.099, ancho: 0.052, caida: 0.016, arriba: 0.16, hondo: 0.63, bultos: 0.19, viento: peso,
          color: (rr) => variar(tonoHoja, rr, 0.31, 0.11).multiplyScalar(0.97 + 0.28 * y) });
        if (!buganvilla || y < -0.3 || r() < 0.095) continue;
        const tono = r() > 0.72 ? '#EC547B' : tonoFlor;
        const nFlores = Math.round((9 + 12 * r()) * kH * esc);
        for (let j = 0; j < nFlores; j++) {
          const fi = r() * Math.PI * 2, h = r() * 1.73 - 0.76, l = Math.sqrt(1 - h * h);
          const normal = V3(l * Math.cos(fi), h, l * Math.sin(fi)).addScaledVector(eje, 0.72).normalize();
          const largo = e * (0.33 + 0.65 * r());
          const base = c.clone().addScaledVector(normal, largo);
          const u = V3(normal.z,0,-normal.x).normalize(), v = normal.clone().cross(u);
          if (!ligeraV) F.hoja(c, normal, u, largo, 0.006, 0, eje, C('#774537'), null, peso, a);
          const tam = (0.042 + 0.029 * r()) * Math.sqrt(esc), col = variar(tono, r, 0.24, 0.08);
          // La rama sombrea la base del racimo y deja pasar la luz en los bordes de las brácteas.
          col.multiplyScalar(0.69 + 0.32 * largo / e + 0.12 * normal.y);
          const claro = col.clone().lerp(C('#FF92BB'), 0.25 + 0.4 * r());
          for (let p = 0; p < 3; p++) {
            const ang = fi + p * 2.094 + r() * 0.4;
            const d = u.clone().multiplyScalar(Math.cos(ang)).addScaledVector(v, Math.sin(ang)).addScaledVector(normal, 0.43 + 0.8 * r()).normalize();
            F.hoja(base, d, normal, tam, tam * 0.84, 0.006, normal, col, claro, peso, a);
          }
          F.hoja(base, normal, u, tam * 0.54, tam * 0.21, 0, normal, C('#FEBD68'), C('#FFFDDB'), peso, a);
        }
      }
    }
    var m = new THREE.Mesh(F.geometria(), matArbusto); m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  // palmeras canarias procedurales (vegetacion.js); menos frondas y folíolos en móvil y nivel 1
  var matsPalmera = crearMaterialesPalmera(S), ligera = S.calidad.movil || S.nivel < 2;
  var detallePalmera = { frondas: ligera ? 22 : 32, foliolos: ligera ? 26 : 40 };
  var palmera1 = crearPalmera(S, matsPalmera, Object.assign({ alto: 5.45, curva: -0.57, semilla: 4 }, detallePalmera)); scene.add(palmera1);
  var palmera2 = crearPalmera(S, matsPalmera, Object.assign({ alto: 3.62, curva: 0.68, semilla: 8 }, detallePalmera)); palmera2.rotation.y = 0.42; scene.add(palmera2);
  if (S.marca) S.marca('c-palmeras');
  await cederJ();
  var olivo = crearOlivo(15); olivo.position.set(-14.5, 0, -3.2); scene.add(olivo);
  // para la linde de la finca y la ladera (finca.js)
  S.arboles = { rama, crearCipres, crearArbusto, crearOlivo, olivo, matCorteza, kH };
  [-14, -10.8, -7.6].forEach(function (z, i) { var c = crearCipres(5.4 + (i % 3) * 0.7, 80 + i); c.position.set(-18, 0, z); c.rotation.y = i * 2.1; scene.add(c); });
  // arbustos y buganvilla junto al pretil, solo del lado del solárium (en la portada quedan lejos del titular)
  for (var ia = 0; ia < 7; ia++) {
    var arb = crearArbusto(30 + ia, 0.8 + rv() * 0.55, ia === 1 || ia === 4);
    arb.position.set(-(11 + ia * 1.5 + rv() * 0.8), 0, Z_BORDE - 0.75 - rv() * 0.45); arb.rotation.y = rv() * 6.28;
    scene.add(arb);
  }

  // Arriate de agaves al pie de las palmeras. La hoja es cóncava, más ancha a media altura,
  // con bordes marfil y el envés verde azulado. Se reúnen todas las rosetas en una sola malla.
  var agaves = (function () {
    const r = aleatorio(312), pos = [], col = [], idx = [], segmentos = ligeraV ? 4 : 7;
    const borde = C('#D5CB87'), centro = C('#83A89B'), haz = C('#457E70');
    function roseta(x, z, talla) {
      const n = ligeraV ? 17 : 24;
      for (let k = 0; k < n; k++) {
        const edad = k / n, a = k * 2.4 + z + 0.23 * r(), ca = Math.cos(a), sa = Math.sin(a);
        const longitud = talla * (0.66 + 0.38 * Math.sin(edad * Math.PI) + r() * 0.16);
        const incl = 0.2 + edad * 1.07 + 0.13 * r(), brillo = 0.86 + r() * 0.32;
        const color = haz.clone().lerp(centro, r()), base = pos.length / 3;
        for (let j = 0; j <= segmentos; j++) {
          const t = j / segmentos, d = longitud * t * Math.sin(incl + t * 0.21);
          const h = longitud * t * Math.cos(incl + 0.17 * t * t) + 0.038 * Math.sin(Math.PI * t);
          const ancho = longitud * (0.072 * (1 - t) + 0.085 * Math.sin(Math.PI * t));
          for (let b = -2; b <= 2; b++) {
            const u = b === 0 ? 0 : (b < 0 ? -1 : 1) * (Math.abs(b) === 2 ? 1 : 0.88);
            pos.push(x + ca * d - sa * u * ancho, h + 0.36 * u * u * ancho, z + sa * d + ca * u * ancho);
            const c = Math.abs(b) === 2 ? borde : color, luz = brillo * (0.16 + 0.92 * t);
            col.push(c.r * luz, c.g * luz, c.b * luz);
            if (j < segmentos && b < 2) {
              const v = base + j * 5 + b + 2;
              idx.push(v, v + 1, v + 5, v + 1, v + 6, v + 5);
            }
          }
        }
      }
    }
    [[-0.8, -1.46, 0.54], [-1.25, -2.58, 0.72], [-1.88, -2.84, 0.53], [-2.2, -3.58, 0.84],
      [-3.35, -3.08, 0.61], [-2.79, -4.18, 0.53], [-2.34, -4.32, 0.36], [-0.71, -2.15, 0.39]]
      .forEach((a) => roseta(...a));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const matAgave = ligeraV ? matArbusto : crearMatFollaje(S, { rugosidad: 0.72, clave: 'arbusto' });
    const m = new THREE.Mesh(geo, matAgave); m.castShadow = true; m.receiveShadow = true;
    scene.add(m); return m;
  })();

  if (S.marca) S.marca('c-arboles');
  await cederJ();

  // Gramíneas de porte bajo y agapantos bajo las palmeras. El tallo y la cabeza
  // de cada flor comparten fase y peso para que el viento no los separe.
  const macizo = (function () {
    const F = crearFollaje(130), r = F.rnd, up = V3(0, 1, 0);
    function mata(x, z, talla, azul) {
      const base = V3(x, 0, z), fase = r() * 6.28;
      const n = Math.round((azul ? 65 : 112) * kH);
      for (let i = 0; i < n; i++) {
        const a = i * 2.4 + r() * 0.23, d = V3(Math.cos(a), 0, Math.sin(a)), u = r();
        const raiz = base.clone().addScaledVector(d, 0.08 * u * talla);
        const dir = d.clone().multiplyScalar(0.13 + 0.67 * u).addScaledVector(up, 1.0 - 0.44 * u).normalize();
        const alt = talla * (0.33 + r() * 0.25),  ancho = talla * (azul ? 0.044 : 0.017);
        const tono = variar(azul ? '#416942' : '#82953E', r, 0.32, 0.12);
        F.hoja(raiz, dir, d, alt, ancho, (0.08 + 0.46 * u) * alt, d.clone().add(up).normalize(),
          tono, tono.clone().lerp(C(azul ? '#96AC6C' : '#DBC16E'), 0.16 + r() * 0.4), azul ? 0.36 : 0.54, fase, 0);
      }
      const varas = azul ? 4 : (ligeraV ? 10 : 18);
      for (let i = 0; i < varas; i++) {
        const a = i * 2.4 + fase, d = V3(Math.cos(a), 0, Math.sin(a));
        const altura = talla * (azul ? 0.61 + 0.23 * r() : 0.4 + 0.26 * r());
        const dir = d.clone().multiplyScalar(0.1 + (azul ? 0.27 : 0.55) * r()).add(up).normalize();
        const cabeza = base.clone().addScaledVector(dir, altura);
        F.hoja(base, dir, d, altura, 0.013, 0, up, C('#536230'), C('#A0AE5E'), 0.53, fase, 0);
        if (azul) {
          // Las flores del agapanto se abren en umbelas con los botones cerrados arriba.
          const flor = i === 1 ? '#F4F2DD' : (i % 2 ? '#949AF1' : '#8174CB');
          const nFlores = ligeraV ? 18 : 34;
          for (let j = 0; j < nFlores; j++) {
            const az = j * 2.4 + a, y = 1.47 * (j + 0.5) / nFlores - 0.47, h = Math.sqrt(1 - y * y);
            const tallo = V3(Math.cos(az) * h, y, Math.sin(az) * h);
            const largo = talla * (0.058 + r() * 0.035);
            F.hoja(cabeza, tallo, up, largo, 0.01, 0, up, C('#87935C'), C(flor), 0.53, fase);
            const centro = cabeza.clone().addScaledVector(tallo, largo * 0.76);
            const tono = variar(flor, r, 0.17, 0.08), punta = tono.clone().lerp(C('#F2EAF5'), 0.4);
            F.hoja(centro, tallo, up, 0.052, 0.037, 0.011, tallo, tono, punta, 0.53, fase);
            F.hoja(centro, tallo, V3(-Math.sin(az),0,Math.cos(az)), 0.05, 0.033, 0.01, tallo, tono, punta, 0.53, fase);
          }
        } else {
          const espiga = dir.clone().addScaledVector(d, 0.35).normalize();
          F.hoja(cabeza, espiga, d, 0.175 * talla, 0.029, 0.026, up,
            variar('#B08D53', r), variar('#F8D997', r), 0.53, fase);
        }
      }
    }
    [[-1.6,-1.34,0.8,true],[-2.35,-1.2,0.87,false],[-2.1,-2.44,1.12,true],[-3.14,-2.28,1.28,false],
      [-3.45,-1.69,1.02,false],[-3.65,-3.9,1.19,false],[-3.5,-4.55,0.95,true],[-3.9,-4.6,1.06,false],
      [-2.7,-4.99,0.92,true],[-2.25,-4.78,0.72,false],[-1.35,-3.76,1.04,true],[-0.74,-2.91,0.84,false],
      [-0.57,-3.37,0.61,false],[-1.61,-4.27,0.74,false],[-1.42,-3.22,0.68,false]].forEach(p => mata(...p));
    const m = new THREE.Mesh(F.geometria(), matLavanda);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  })();

  /* Mobiliario: tumbonas, sombrilla, faroles, caseta de depuradora y bomba de calor */
  function caja(w, h, d, m, r) { return new THREE.Mesh(RBG && r ? new RBG(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d), m); }
  /* Lona de la sombrilla y tela de las tumbonas: comparten el relieve y la trama de lona técnica
     (materiales.js). La luz que atraviesa la tela ilumina el envés de la sombrilla. La colchoneta
     recoge el rebote cálido del pavimento y del agua en la cara en sombra. */
  const lona = mat.vertices.onBeforeCompile, claveLona = mat.vertices.customProgramCacheKey;
  function telaExterior(material, fina) {
    material.onBeforeCompile = function (sh, r) {
      lona.call(this, sh, r);
      sh.uniforms.uViento = S.uViento; sh.uniforms.uTime = S.U.uTime;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aVuelo; varying vec2 vTejido;\n' + GLSL_BRISA)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          // La trama se fija a la tela en reposo. No se desliza por los pliegues cuando
          // cambia la normal de la lona o el viento levanta el faldón.
          vTejido = ${fina
            ? 'position.xz * (1.0 + 0.8 * clamp(2.14 - position.y, 0.0, 0.32))'
            : 'position.xz + vec2(0.47, -0.65) * position.y'};
          if (aVuelo > 0.0) {
            vec2 p = (modelMatrix * vec4(position, 1.0)).xz;
            float onda = sin(uTime * 3.56 - dot(p, rumboBrisa) * 6.0 + dot(p, cruzBrisa) * 3.2);
            float presion = brisa(p) * aVuelo;
            vec2 aire = rumboBrisa * (0.65 + 0.35 * onda) + 0.16 * cruzBrisa * onda;
            transformed += (vec3(aire.x, 0.24 + 0.23 * onda, aire.y) * mat3(modelMatrix)) * presion;
          }`);
      sh.uniforms.uSol = S.U.uSol; sh.uniforms.uSolCol = S.U.uSolCol;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uSol, uSolCol; varying vec2 vTejido;')
        .replace('vec2(dot(vPosP, tGP), dot(vPosP, bGP))', 'vTejido')
        .replace('float lumP =', 'cP = mix(cP, vec3(uPMedia), 0.56); nPm.xy *= 0.58; float lumP =')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          {
            vec3 solV = mat3(viewMatrix) * uSol;
            float dorso = max(0.0, -dot(normal, solV));
            vec3 rebote = vec3(0.3, 0.28, 0.25) * max(uSol.y, 0.0);
            ${fina ? 'rebote += 0.51 * dorso * mix(vec3(0.54), material.diffuseColor, 0.46);' : ''}
            float ras = pow(1.0 - clamp(dot(normal, geometryViewDir), 0.0, 1.0), 3.0);
            rebote += vec3(0.16, 0.14, 0.12) * ras * max(uSol.y, 0.0);
            reflectedLight.indirectDiffuse += BRDF_Lambert(material.diffuseColor) * uSolCol * rebote;
          }`);
    };
    material.customProgramCacheKey = function () { return claveLona.call(this) + (fina ? '-sombrilla' : '-tumbona'); };
  }
  const textil = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide });
  telaExterior(mat.vertices, true); telaExterior(textil, false);

  /* Tumbonas de aluminio con colchonetas de lona, reposacabezas y toallas a rayas. */
  var matAlu = new THREE.MeshStandardMaterial({ color: '#D9DCDD', roughness: 0.35, metalness: 0.8 });
  function tubo(puntos, radio, segs, m) {
    var g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(puntos, false, 'catmullrom', 0.15), segs, radio, 8, false);
    var t = new THREE.Mesh(g, m); t.castShadow = true; t.receiveShadow = true; return t;
  }
  function crearTumbona(segunda) {
    var g = new THREE.Group();
    // Los dos respaldos se han regulado a distinta altura. Larguero, colchoneta
    // y almohada giran juntos alrededor del mismo eje de la bisagra.
    const angulo = segunda ? 0.63 : 0.88, ca = Math.cos(angulo), sa = Math.sin(angulo);
    const punto = (avance, altura, z = 0) => V3(0.385 + ca * avance - sa * altura, 0.334 + sa * avance + ca * altura, z);
    [-0.31, 0.31].forEach(function (z) {
      // larguero: de los pies (−x) al asiento y sube por el respaldo (+x)
      g.add(tubo([V3(-0.98, 0.29, z), V3(-0.6, 0.3, z), V3(0.25, 0.31, z), V3(0.42, 0.33, z), punto(0.43, -0.049, z), punto(0.65, -0.049, z)], 0.017, 40, matAlu));
      g.add(tubo([V3(-0.86, 0.3, z), V3(-0.88, 0.15, z * 1.03), V3(-0.9, 0.0, z * 1.06)], 0.015, 6, matAlu));
      g.add(tubo([V3(0.4, 0.32, z), V3(0.43, 0.16, z * 1.03), V3(0.45, 0.0, z * 1.06)], 0.015, 6, matAlu));
    });
    g.add(tubo([V3(-0.98, 0.29, -0.31), V3(-0.99, 0.29, 0), V3(-0.98, 0.29, 0.31)], 0.017, 6, matAlu));
    g.add(tubo([punto(0.65, -0.049, -0.31), punto(0.655, -0.05), punto(0.65, -0.049, 0.31)], 0.016, 6, matAlu));
    // Los tubos se dibujan juntos y cada tumbona tiene una sola malla de textiles, también con los ribetes.
    const tubos = g.children.map((o) => o.geometry);
    g.clear(); g.add(new THREE.Mesh(mergeGeometries(tubos), matAlu));
    const telas = [], crudo = C('#FAF5E9'), lino = C('#CEBEA4'), vivo = C('#337678');
    const acento = C(segunda ? '#E1AA4C' : '#2D9593');
    function pieza(geo, color) {
      if (geo.index) geo = geo.toNonIndexed();
      geo.deleteAttribute('uv');
      if (!geo.hasAttribute('aVuelo')) geo.setAttribute('aVuelo', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count), 1));
      if (color) {
        const colores = new Float32Array(geo.attributes.position.count * 3);
        for (let k = 0; k < colores.length; k += 3) color.toArray(colores, k);
        geo.setAttribute('color', new THREE.BufferAttribute(colores, 3));
      }
      telas.push(geo);
    }
    // Curvatura de la espuma, común al asiento y la toalla apoyada en él.
    function bombeo(u, v, alto) {
      return alto * Math.max(0, 1 - u * u) * Math.max(0, 1 - v * v);
    }
    function cojin(largo, alto, ancho, centro, ang, funda, ribete, relleno) {
      const radio = alto * 0.41;
      const remate = centro.z, almohada = largo < 0.25;
      const fundaG = new THREE.BoxGeometry(1, 1, 1, ligeraV ? 12 : 20, 6, ligeraV ? 10 : 16);
      const p = fundaG.attributes.position, col = [], eje = V3(), radioV = V3();
      const bordeRedondo = (t, l) => 0.5 * l * Math.sin(Math.PI * t);
      for (let k = 0; k < p.count; k++) {
        const x = bordeRedondo(p.getX(k), largo), y = bordeRedondo(p.getY(k), alto), z = bordeRedondo(p.getZ(k), ancho);
        const u = x * 2 / largo, v = z * 2 / ancho, h = y * 2 / alto;
        const nucleo = (d, l) => Math.sign(d) * Math.min(Math.abs(d), l / 2 - radio);
        eje.set(nucleo(x, largo), nucleo(y, alto), nucleo(z, ancho));
        radioV.set(x, y, z).sub(eje).setLength(radio);
        eje.add(radioV);
        const tension = Math.pow(Math.max(Math.abs(u), Math.abs(v)), 5);
        const pliegue = Math.sin(39 * x + 17 * z) * Math.cos(11 * x - 38 * z + remate * 24);
        eje.y += h * (bombeo(u, v, relleno) + 0.0038 * tension * pliegue) * (h > 0 ? 1 : 0.24);
        p.setXYZ(k, eje.x, eje.y, eje.z);
        // Contacto de la almohada sobre el respaldo, sombras de la costura y del pie del respaldo.
        let luz = 0.89 + h * 0.11 + 0.042 * tension * pliegue;
        if (ang && !almohada) luz *= 1 - 0.48 * Math.exp(-Math.pow((x - 0.177) / 0.13, 4) - Math.pow(z / 0.25, 8));
        if (!ang) luz *= 1 - 0.36 * Math.exp(-Math.max(0, 0.67 - x) * 21);
        col.push(funda.r * luz, funda.g * luz, funda.b * luz);
      }
      fundaG.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      fundaG.computeVertexNormals();
      pieza(fundaG.rotateZ(ang).translate(centro.x, centro.y, remate));
      const puntos = [];
      for (let i = 0; i < 4; i++) {
        const dx = (i === 0 || i === 3 ? 1 : -1) * (largo / 2 - radio);
        const dz = (i < 2 ? 1 : -1) * (ancho / 2 - radio);
        for (let j = 0; j <= 4; j++) {
          const a = (i + j / 4) * Math.PI * 0.5;
          puntos.push(V3(dx + radio * Math.cos(a), 0.003, dz + radio * Math.sin(a)));
        }
      }
      const borde = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(puntos, true, 'catmullrom', 0.01), 84, 0.0036, 5, true);
      pieza(borde.rotateZ(ang).translate(centro.x, centro.y, remate), ribete);
    }
    cojin(1.38, 0.106, 0.6, V3(-0.3, 0.365, 0), 0, crudo, lino, 0.012);
    cojin(0.69, 0.106, 0.6, punto(0.345, 0), angulo, crudo, lino, 0.018);
    cojin(0.195, 0.09, 0.48, punto(segunda ? 0.49 : 0.53, 0.099, segunda ? 0.017 : -0.009), angulo, segunda ? crudo : acento, vivo, 0.021);

    // La toalla cae alrededor del canto y toma pliegues al quedar libre. Rayas tejidas en el
    // sentido del largo. Duplicar el borde de cada raya mantiene nítido el cambio de color.
    const perfilT = [[-0.264, 0.425], [-0.253, 0.427], [-0.235, 0.423], [-0.15, 0.423], [-0.064, 0.423],
      [0.067, 0.423], [0.16, 0.423], [0.23, 0.423], [0.265, 0.422], [0.299, 0.41], [0.318, 0.393],
      [0.332, 0.366], [0.343, 0.327], [0.349, 0.29], [0.35, 0.237], [0.35, segunda ? 0.208 : 0.158], [0.351, segunda ? 0.194 : 0.144]];
    const tP = [], tC = [], tI = [], tV = [], bandas = segunda ? 11 : 9;
    const pasos = ligeraV ? 2 : 4;
    for (let i = 0; i < bandas; i++) {
      const color = i % 2 ? crudo : acento;
      const inicio = tP.length / 3;
      perfilT.forEach(([z, y], j) => {
        for (let b = 0; b <= pasos; b++) {
          const u = (i + b / pasos) / bandas, cae = Math.max(0, 0.398 - y);
          const fase = segunda ? 1.4 : 0;
          const ond = Math.sin(u * 19 + y * 6 + fase) * 0.58 + 0.42 * Math.cos(u * 31 + z * 5 + fase);
          const arruga = Math.pow(0.5 + 0.5 * Math.sin(u * 14 + z * 4 + fase + 0.54 * ond), 5);
          const x = (segunda ? -0.61 : -0.44) + (u - 0.5) * 0.47 + z * (segunda ? 0.13 : -0.094) + 0.008 * ond;
          const h = bombeo((x + 0.3) / 0.69, z / 0.3, 0.012);
          const borde = j === 0 || j === perfilT.length - 1;
          const alto = y + h + 0.0026 * ond + (0.008 + 0.01 * Math.abs(z)) * arruga;
          const largo = z + cae * (0.16 * ond + 0.084 * arruga) + 0.009 * Math.cos(7 * u + fase);
          tP.push(x, alto + cae * (0.17 * (u - 0.5) - 0.029 * ond), (segunda ? -1 : 1) * largo);
          const luz = (borde ? 0.78 : 1) * (0.94 + 0.073 * ond + 0.074 * arruga - 0.39 * cae);
          tC.push(color.r * luz, color.g * luz, color.b * luz);
          // Solo cede el tramo que cuelga del canto de la tumbona.
          tV.push(0.014 * Math.pow(Math.max(0, 0.35 - y) / 0.212, 2));
          if (j && b) {
            const k = inicio + (pasos + 1) * j + b, a = k - pasos - 1;
            tI.push(a - 1, k - 1, a, a, k - 1, k);
          }
        }
      });
    }
    const toalla = new THREE.BufferGeometry();
    toalla.setAttribute('position', new THREE.Float32BufferAttribute(tP, 3));
    toalla.setAttribute('color', new THREE.Float32BufferAttribute(tC, 3));
    toalla.setAttribute('aVuelo', new THREE.Float32BufferAttribute(tV, 1));
    toalla.setIndex(tI); toalla.computeVertexNormals(); pieza(toalla);
    g.add(new THREE.Mesh(mergeGeometries(telas), textil));
    g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  /* Gajos de dos colores por triángulo (bordes nítidos). toNonIndexed() conserva las normales de la geometría:
     el toro del flotador sigue suave; solo lo que es de caras planas a propósito (la chimenea de gajos de la
     sombrilla) las recalcula por cara (planas = true). Antes se recalculaban siempre y el flotador salía
     facetado: se veía la rejilla de polígonos y el brillo del barniz se rompía en teselas. */
  function coloresPorSector(geo, sectores, colA, colB, eje, planas) {
    var g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, cols = new Float32Array(p.count * 3);
    for (var f = 0; f < p.count / 3; f++) {
      var cx = 0, cz = 0;
      for (var v = 0; v < 3; v++) { cx += p.getX(f * 3 + v); cz += eje === 'xy' ? p.getY(f * 3 + v) : p.getZ(f * 3 + v); }
      var ang = Math.atan2(cz, cx) + Math.PI;
      var c = (Math.floor(ang / (Math.PI * 2) * sectores) % 2) ? colA : colB;
      for (v = 0; v < 3; v++) cols.set([c.r, c.g, c.b], (f * 3 + v) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    if (planas) g.computeVertexNormals();
    return g;
  }
  var colSol = C('#FFC83D'), colBlanco = C('#FAFAF6');
  /* Sombrilla de terraza: copa octogonal de lona en gajos amarillos y blancos que se comban entre las
     varillas, faldón festoneado, chimenea de ventilación con su tejadillo, varillas y remate; mástil de
     aluminio y base de granito */
  function crearSombrilla() {
    var g = new THREE.Group(), R = 1.4, H = 0.39, Y0 = 2.18, NV = 8, NR = ligeraV ? 9 : 14, NA = ligeraV ? 16 : 28;
    var pos = [], col = [], idx = [], caida = [];
    // Paños tensados entre las varillas con dos pliegues que convergen en cada costura.
    function alturaCopa(rho, u, v = 0) {
      var t = rho / R, onda = Math.sin(Math.PI * u);
      const caida = (0.072 + 0.012 * Math.sin(v * 1.9)) * onda;
      const pliegue = Math.sin(u * 30 + 0.74 * Math.sin(v + t * 5)) * (1 - 0.86 * onda);
      return Y0 + H * (1 - Math.pow(t, 1.35)) - caida * t
        + 0.019 * pliegue * Math.sqrt(onda) * t * t + 0.004 * Math.cos(67 * u + v) * onda * t;
    }
    for (var v = 0; v < NV; v++) {
      var c = v % 2 ? colSol : colBlanco, base = pos.length / 3;
      for (var i = 0; i <= NR; i++) {
        var rho = 0.04 + (R - 0.04) * i / NR;
        for (var j = 0; j <= NA; j++) {
          var u = j / NA, a = (v + u) / NV * Math.PI * 2;
          // entre varillas la lona se mete un poco hacia dentro (el octógono no es un círculo)
          var rr = rho * (1 - 0.058 * Math.sin(Math.PI * u) * (rho / R));
          // El dobladillo sobre la varilla duplica el espesor de la lona.
          var sombra = (0.99 - 0.31 * Math.pow(1 - Math.sin(Math.PI * u), 13))
            * (0.99 + 0.029 * Math.cos(v * 1.72) - 0.31 * Math.exp(-rho * rho / 0.11));
          pos.push(Math.cos(a) * rr, alturaCopa(rho, u, v), Math.sin(a) * rr);
          caida.push(0.007 * Math.sin(Math.PI * u) * rho / R);
          col.push(c.r * sombra, c.g * sombra, c.b * sombra);
        }
      }
      for (i = 0; i < NR; i++) for (j = 0; j < NA; j++) {
        var a0 = base + i * (NA + 1) + j, a1 = a0 + NA + 1;
        idx.push(a0, a0 + 1, a1, a0 + 1, a1 + 1, a1);
      }
      // faldón: 12 cm que cuelgan del borde, festoneado
      var bf = pos.length / 3;
      for (j = 0; j <= NA; j++) {
        const uf = j / NA, af = (v + uf) / NV * Math.PI * 2;
        const onda = Math.sin(Math.PI * uf), rf = R * (1 - 0.058 * onda), yf = alturaCopa(R, uf, v);
        const fest = 0.078 + 0.063 * Math.pow(onda, 0.78);
        const pliegue = onda * (Math.sin(uf * 23 + v) + 0.57 * Math.cos(uf * 40 - 2 * v));
        const niveles = [0, 0.02, fest * 0.64, fest - 0.014, fest - 0.009, fest];
        for (let b = 0; b < niveles.length; b++) {
          const d = niveles[b] / fest;
          const vuelo = rf + 0.013 * Math.sin(2.1 * d) + 0.021 * pliegue * d * d;
          pos.push(Math.cos(af) * vuelo, yf - niveles[b] + 0.006 * pliegue * d, Math.sin(af) * vuelo);
          caida.push(0.007 * onda + (0.14 + 0.18 * onda) * fest * d * d);
          const luz = (b === 0 ? 0.68 : b === 1 ? 0.85 : 0.98) + 0.063 * d * pliegue;
          if (b === 4) col.push(0.57, 0.5, 0.38);
          else if (b === 5) col.push(0.95, 0.87, 0.67);
          else col.push(c.r * luz, c.g * luz, c.b * luz);
          if (j && b) {
            const f0 = bf + j * niveles.length + b, f1 = f0 - niveles.length;
            idx.push(f1 - 1, f1, f0 - 1, f1, f0, f0 - 1);
          }
        }
      }
    }
    var gc = new THREE.BufferGeometry();
    gc.setAttribute('aVuelo', new THREE.Float32BufferAttribute(caida, 1));
    gc.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gc.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    gc.setIndex(idx); gc.computeVertexNormals();
    var tela = new THREE.Mesh(gc, mat.vertices); tela.castShadow = tela.receiveShadow = true;
    // chimenea: tejadillo pequeño sobre la copa
    var chim = new THREE.Mesh(coloresPorSector(new THREE.ConeGeometry(0.34, 0.12, 8, 1, true), 8, colSol, colBlanco, 'xz', true), mat.vertices);
    chim.geometry.setAttribute('aVuelo', new THREE.Float32BufferAttribute(new Float32Array(chim.geometry.attributes.position.count), 1));
    chim.position.y = Y0 + H + 0.064; chim.castShadow = true;
    var remate = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), mat.blanco); remate.position.y = Y0 + H + 0.135;
    var palo = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, Y0 + H + 0.12, 12), matAlu); palo.position.y = (Y0 + H + 0.12) / 2;
    palo.castShadow = true;
    // varillas bajo la lona y tirantes al cursor del mástil
    var varillas = [];
    for (var k = 0; k < NV; k++) {
      var ak = k / NV * Math.PI * 2, ca = Math.cos(ak), sa = Math.sin(ak);
      var pts = [];
      for (var q = 0; q <= 6; q++) { var rq = 0.05 + (R - 0.06) * q / 6; pts.push(V3(ca * rq, alturaCopa(rq, 0) - 0.018, sa * rq)); }
      varillas.push(tubo(pts, 0.01, 12, mat.blanco).geometry);
      varillas.push(tubo([V3(ca * 0.03, Y0 - 0.32, sa * 0.03), V3(ca * R * 0.42, alturaCopa(R * 0.42, 0) - 0.02, sa * R * 0.42)], 0.007, 2, mat.blanco).geometry);
    }
    g.add(new THREE.Mesh(mergeGeometries(varillas), mat.blanco));
    var cursor = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.09, 12), mat.blanco); cursor.position.y = Y0 - 0.32;
    var pie = caja(0.5, 0.09, 0.5, mat.gris, 0.02); pie.position.y = 0.045;
    g.add(palo, tela, chim, remate, cursor, pie);
    // la lona no recibe sombras: en su propia curvatura, con la luz rasante, salía acné de sombra
    g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = o !== tela && o !== chim; } });
    return g;
  }
  /* Solárium en el extremo de la zona de pie: no tapa la piscina desde el jardín */
  var mobiliario = new THREE.Group(); scene.add(mobiliario);
  var tumbona1 = crearTumbona(false), tumbona2 = crearTumbona(true), sombrilla = crearSombrilla();
  tumbona1.rotation.y = Math.PI; tumbona2.rotation.y = Math.PI - 0.08;
  // Mesita de teca entre las tumbonas, con tablero de canto redondeado y tres patas abiertas.
  const piezasMesa = [new THREE.LatheGeometry([[0, 0.408], [0.159, 0.408], [0.17, 0.416],
    [0.17, 0.433], [0.163, 0.441], [0, 0.441]].map(([r, y]) => new THREE.Vector2(r, y)), 24)];
  for (let k = 0; k < 3; k++) {
    const a = k * 2.0944;
    piezasMesa.push(new THREE.CylinderGeometry(0.018, 0.013, 0.424, 8).rotateZ(0.14)
      .translate(0.109, 0.21, 0).rotateY(a));
  }
  const mesita = new THREE.Mesh(mergeGeometries(piezasMesa), mat.madera);
  mesita.position.set(0.08, 0, -0.55); mesita.castShadow = true; mesita.receiveShadow = true;
  tumbona1.add(mesita);
  mobiliario.add(tumbona1, tumbona2, sombrilla);

  /* Flotador: vinilo hinchable de ocho gajos soldados, con una capa de barniz (clearcoat) que da el brillo de
     plástico mojado. Cada gajo se hincha y el tubo se pellizca 3 mm en las costuras (el reflejo se quiebra
     ahí, como en uno de verdad); cordón de soldadura en el ecuador de fuera y en el de dentro, costura entre
     gajos y la válvula arriba. Malla de 40 × 128 con sombreado suave: unos 13 000 triángulos. Se construye en
     el plano XY (el toro de three) y se tumba después. */
  function geoFlotador() {
    var R = 0.36, r = 0.12, NS = 8, paso = Math.PI * 2 / NS, PELLIZCO = 0.003, ANCHO = 0.018;
    var toro = new THREE.TorusGeometry(R, r, 40, 128), p = toro.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
    for (var i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      var phi = Math.atan2(v.y, v.x), d = phi - Math.round(phi / paso) * paso;   // ángulo hasta la costura más cercana
      c.set(Math.cos(phi) * R, Math.sin(phi) * R, 0);
      v.sub(c);
      var rr = v.length();
      v.multiplyScalar((rr - PELLIZCO * Math.exp(-Math.pow(d * R / ANCHO, 2))) / rr).add(c);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    // la costura u = 0/2π del toro de three tiene vértices repetidos: se sueldan para que la normal sea continua
    toro.deleteAttribute('normal'); toro.deleteAttribute('uv');
    toro = mergeVertices(toro, 1e-5); toro.computeVertexNormals();
    var piezas = [toro];
    function pieza(g) { g.deleteAttribute('uv'); piezas.push(g); return g; }
    pieza(new THREE.TorusGeometry(R + r - 0.0006, 0.0032, 6, 192));   // soldadura del ecuador exterior
    pieza(new THREE.TorusGeometry(R - r + 0.0006, 0.0032, 6, 128));   // y del interior
    for (var k = 0; k < NS; k++) {                                    // costuras entre gajos, alrededor del tubo
      var a = k * paso;
      pieza(new THREE.TorusGeometry(r - PELLIZCO + 0.0012, 0.0024, 5, 56).rotateX(Math.PI / 2).rotateZ(a)
        .translate(Math.cos(a) * R, Math.sin(a) * R, 0));
    }
    // válvula en lo alto de un gajo (arriba es −z antes de tumbarlo): disco, cuello y tapón
    var av = paso * 0.5, xv = Math.cos(av) * R, yv = Math.sin(av) * R;
    pieza(new THREE.CylinderGeometry(0.017, 0.019, 0.005, 20).rotateX(-Math.PI / 2).translate(xv, yv, -r - 0.0015));
    pieza(new THREE.CylinderGeometry(0.0075, 0.0085, 0.012, 14).rotateX(-Math.PI / 2).translate(xv, yv, -r - 0.009));
    pieza(new THREE.SphereGeometry(0.0085, 14, 8).scale(1, 1, 0.55).translate(xv, yv, -r - 0.0155));
    return mergeGeometries(piezas);
  }
  /* PVC de flotador: la lona es fina y deja pasar la luz. A contraluz (mirando hacia el sol a través de él) y en
     la cara que da la espalda al sol se enciende con su propio color (luz transmitida, el color al cuadrado:
     dos veces por el pigmento), en vez de quedarse con la luz azul del cielo, que lo volvía oliva. Desde abajo,
     el rebote del agua turquesa y del pavimento claro: la cara en sombra no se ensucia. */
  var matFlotador = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.82, clearcoatRoughness: 0.14 });
  matFlotador.onBeforeCompile = function (sh) {
    sh.uniforms.uSol = S.U.uSol; sh.uniforms.uSolCol = S.U.uSolCol;
    // Coordenadas del vinilo en metros, solidarias con el aro durante el chapuzón y el balanceo.
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vVinilo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvVinilo = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uSol, uSolCol;
        varying vec3 vVinilo;
        float semillaPVC(vec2 p) {
          vec3 q = fract(vec3(p.xyx) * vec3(0.1031,0.1030,0.0973));
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        // Gotas adheridas. Cada casilla mide unos 15 mm. El filtro por huella del píxel
        // atenúa los brillos antes de que las gotas sean subpíxel en el plano general.
        float pxPVC = length(fwidth(vVinilo));
        float detallePVC = 1.0 - smoothstep(0.003, 0.012, pxPVC);
        vec2 uvPVC = vec2(atan(vVinilo.z, vVinilo.x), atan(vVinilo.y, length(vVinilo.xz)-0.36))
          * vec2(151.0,51.0) * 0.15915494;
        vec2 celdaPVC = floor(uvPVC);
        float azarPVC = semillaPVC(celdaPVC);
        vec2 centroPVC = vec2(semillaPVC(celdaPVC+7.0),semillaPVC(celdaPVC-3.0));
        vec2 radioPVC = (fract(uvPVC) - 0.2 - 0.6 * centroPVC) / (0.075 + azarPVC * 0.132);
        float gota = (1.0 - smoothstep(0.62, 1.05, length(radioPVC))) * step(0.65, azarPVC) * detallePVC;
        vec3 ejePVC = normalize((viewMatrix * vec4(0.0,1.0,0.0,0.0)).xyz);
        vec3 tPVC = normalize(cross(normal, ejePVC) + vec3(0.00001));
        vec3 pendientePVC = tPVC * radioPVC.x + cross(tPVC, normal) * radioPVC.y;
        diffuseColor.rgb *= 1.0 - gota * 0.16;
        normal = normalize(normal + pendientePVC * gota * 0.5);
        roughnessFactor = mix(roughnessFactor, 0.09, gota);`)
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
        clearcoatNormal = normalize(clearcoatNormal + pendientePVC * gota * 0.7);`)
      .replace('#include <lights_fragment_end>', [
        '#include <lights_fragment_end>',
        '{ vec3 Lv = normalize((viewMatrix * vec4(uSol, 0.0)).xyz), arribaV = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;',
        '  float atras = pow(max(dot(-geometryViewDir, Lv), 0.0), 4.0), dorso = max(dot(-normal, Lv), 0.0);',
        '  vec3 transm = diffuseColor.rgb * diffuseColor.rgb * uSolCol * (0.55 * atras + 0.32 * dorso) * step(0.0, uSol.y);',
        '  vec3 rebote = vec3(0.6, 0.86, 0.88) * uSolCol * max(uSol.y, 0.0) * 0.16 * max(dot(normal, -arribaV), 0.0);',
        '  reflectedLight.directDiffuse += BRDF_Lambert(vec3(1.0)) * transm;',
        '  reflectedLight.indirectDiffuse += BRDF_Lambert(diffuseColor.rgb) * rebote; }'
      ].join('\n'));
  };
  matFlotador.customProgramCacheKey = function () { return 'flotador-gotas'; };
  var flotador = new THREE.Mesh(coloresPorSector(geoFlotador(), 8, colSol, colBlanco, 'xy'), matFlotador);
  flotador.geometry.rotateX(Math.PI / 2);
  scene.add(flotador);

  var faroles = [0, 1, 2, 3].map(function () {
    var g = new THREE.Group();
    var cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.5, 10), mat.farol); cuerpo.position.y = 0.25;
    var luz = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.09, 10), mat.faroLuz); luz.position.y = 0.43;
    g.add(cuerpo, luz); cuerpo.castShadow = true; scene.add(g); return g;
  });

  /* Caseta de la depuradora: cuatro paneles que se levantan girando sobre su arista de abajo (como un muro
     prefabricado), el techo que baja a su sitio y la puerta y la rejilla al final. Se monta, no se escala:
     montarCaseta(k) con k de 0 a 1 (obra.js, fase 5). */
  var caseta = new THREE.Group(); scene.add(caseta);
  var panelesCaseta = [], techoCaseta, puertaCaseta, rejillaCaseta;
  var matZocaloC = new THREE.MeshStandardMaterial({ color: '#A39C8E', roughness: 0.92 }), matTejaC = new THREE.MeshStandardMaterial({ color: '#A4573B', roughness: 0.82 });
  (function () {
    var A = 1.7, F = 1.3, H = 1.4, G = 0.1;
    // [ancho, x, z, giro y]: el panel se levanta hacia fuera desde su arista exterior
    [[A, 0, F / 2 - G / 2, 0], [A, 0, -F / 2 + G / 2, Math.PI], [F - 2 * G, A / 2 - G / 2, 0, Math.PI / 2], [F - 2 * G, -A / 2 + G / 2, 0, -Math.PI / 2]].forEach(function (d) {
      var bisagra = new THREE.Group();
      bisagra.position.set(d[1], 0, d[2]); bisagra.rotation.y = d[3];
      var pared = caja(d[0], H, G, mat.revoco, 0.02); pared.position.set(0, H / 2, 0);
      pared.castShadow = true; pared.receiveShadow = true;
      // zócalo gris (ronda 3: «una caja blanca»), que sube con su panel
      var zoc = caja(d[0] + 0.012, 0.2, G + 0.016, matZocaloC); zoc.position.y = -H / 2 + 0.1; pared.add(zoc);
      var giro = new THREE.Group(); giro.position.z = G / 2;   // la arista exterior de abajo
      pared.position.z = -G / 2;
      giro.add(pared); bisagra.add(giro); caseta.add(bisagra); panelesCaseta.push(giro);
    });
    // techo: la losa con un tejadillo de teja a cuatro aguas que vuela 15 cm, como la casa (paisaje.js)
    techoCaseta = new THREE.Group(); techoCaseta.position.y = 1.46;
    var losa = caja(1.9, 0.12, 1.5, mat.revocoSombra, 0.03); losa.castShadow = true; losa.receiveShadow = true;
    var tejadillo = new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0), matTejaC);
    tejadillo.scale.set(2.2, 0.42, 1.8); tejadillo.position.y = 0.06; tejadillo.castShadow = true; tejadillo.receiveShadow = true;
    techoCaseta.add(losa, tejadillo);
    // puerta de lamas de madera con su marco y el tirador
    puertaCaseta = new THREE.Group(); puertaCaseta.position.set(0.2, 0.6, 0.66);
    var hoja = caja(0.75, 1.1, 0.03, mat.madera); hoja.castShadow = true; puertaCaseta.add(hoja);
    for (var il = 0; il < 9; il++) { var lama = caja(0.66, 0.035, 0.022, mat.madera); lama.position.set(0, -0.42 + il * 0.105, 0.022); lama.rotation.x = -0.5; puertaCaseta.add(lama); }
    [[-0.39, 0, 0.05, 1.16], [0.39, 0, 0.05, 1.16], [0, 0.56, 0.83, 0.05]].forEach(function (m) { var o = caja(m[2], m[3], 0.05, mat.revocoSombra); o.position.set(m[0], m[1], 0.0); puertaCaseta.add(o); });
    var tirador = caja(0.02, 0.12, 0.03, mat.acero); tirador.position.set(0.28, 0.02, 0.04); puertaCaseta.add(tirador);
    // rejilla de ventilación de la depuradora: lamas de aluminio
    rejillaCaseta = new THREE.Group(); rejillaCaseta.position.set(-0.45, 1.05, 0.66);
    rejillaCaseta.add(caja(0.42, 0.22, 0.02, mat.oscuro));
    for (var ir = 0; ir < 4; ir++) { var lr = caja(0.4, 0.03, 0.03, mat.gris); lr.position.set(0, -0.075 + ir * 0.05, 0.02); lr.rotation.x = -0.6; rejillaCaseta.add(lr); }
    caseta.add(techoCaseta, puertaCaseta, rejillaCaseta);
  })();
  // los paneles, con la curva «back» de Robert Penner («easing equations», 2001; MIT y BSD de 3 cláusulas), reescrita
  var curvaCaseta = { panel: function (x) { x = Math.min(Math.max(x, 0), 1); var c = 1.70158; x -= 1; return 1 + (c + 1) * x * x * x + c * x * x; } };
  S.montarCaseta = function (k) {
    caseta.visible = k > 0.001;
    panelesCaseta.forEach(function (g, i) {
      var u = curvaCaseta.panel((k - 0.04 - i * 0.13) / 0.2);
      g.visible = k > 0.04 + i * 0.13;
      g.rotation.x = (1 - u) * Math.PI / 2;   // tumbado hacia fuera → de pie
    });
    var t = Math.min(Math.max((k - 0.62) / 0.2, 0), 1);
    techoCaseta.visible = t > 0;
    techoCaseta.position.y = 1.46 + (1 - t) * (1 - t) * 1.6;
    puertaCaseta.visible = k > 0.86; puertaCaseta.position.z = 0.66 + (1 - Math.min(1, (k - 0.86) / 0.07)) * 0.5;
    rejillaCaseta.visible = k > 0.93;
  };
  caseta.position.set(-12.2, 0, -7.2);
  var bombaCalor = new THREE.Group(); scene.add(bombaCalor);
  (function () {
    var cuerpo = caja(0.98, 0.74, 0.4, mat.gris, 0.03); cuerpo.position.y = 0.37; cuerpo.castShadow = true;
    var vent = new THREE.Mesh(new THREE.CircleGeometry(0.25, 28), mat.oscuro); vent.position.set(-0.17, 0.38, 0.205);
    var aro = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.02, 6, 28), mat.acero); aro.position.copy(vent.position);
    bombaCalor.add(cuerpo, vent, aro);
  })();
  bombaCalor.position.set(-10.6, 0, -6.95);

  /* Jardín: pasos de piedra hacia la casa y un arriate de lavanda junto al pretil */
  var tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3(), EJE_Y = new THREE.Vector3(0, 1, 0);
  var N_PASOS = 13;
  // piedra con el canto redondeado y algo abombada (perfil de torno), abollada: antes, un cilindro de canto vivo
  // (ronda 3: de abajo arriba; al revés, las caras quedaban mirando hacia dentro y la cara de arriba no se pintaba:
  // desde lo alto solo se veían el canto y la sombra de contacto, como óvalos de césped)
  // (ronda 6: más plana, con el canto más bajo: abombada y asomando 3,4 cm, desde arriba parecía una galleta o un
  // huevo puesto sobre el césped, no una losa encajada)
  var perfilPaso = [[0.0, 0.024], [0.15, 0.0235], [0.23, 0.021], [0.27, 0.017], [0.293, 0.009], [0.304, -0.006], [0.31, -0.03]].reverse().map(function (p) { return new THREE.Vector2(p[0], p[1]); });
  var pasos = new THREE.InstancedMesh(abollar(new THREE.LatheGeometry(perfilPaso, 13), 0.22, 41), mat.piedraCamino, N_PASOS);
  pasos.castShadow = true; pasos.receiveShadow = true; pasos.frustumCulled = false; scene.add(pasos);
  var rPasos = aleatorio(57), formaPasos = [];
  for (var ip = 0; ip < N_PASOS; ip++) formaPasos.push({ rot: rPasos() * 3, sx: 0.92 + rPasos() * 0.3, sz: 0.74 + rPasos() * 0.24, dx: (rPasos() - 0.5) * 0.2 });
  // lavanda: mata de hojas estrechas gris verdosas y un abanico de espigas moradas que se mecen (follaje.js);
  // una sola geometría instanciada (26 matas)
  var N_LAV = 26;
  var geoLav = (function () {
    var F = crearFollaje(61), r = F.rnd, centro = V3(0, 0.08, 0);
    F.nucleo({ centro: centro, radios: V3(0.27, 0.2, 0.27), c: new THREE.Color('#56644B'), segs: 10 });
    F.hojas({ centro: centro, radios: V3(0.33, 0.25, 0.33), n: Math.round(340 * (ligeraV ? 0.6 : 1)), largo: 0.065, ancho: 0.02, caida: 0.008, arriba: 0.5, hondo: 0.3,
      viento: 0.39, color: function (rr) { return variar('#8A9B7D', rr, 0.2, 0.05); } });
    var ARR = V3(0, 1, 0);
    for (var k = 0; k < 34; k++) {
      var fi = r() * Math.PI * 2, th = 0.12 + 0.55 * Math.pow(r(), 0.8), lg = 0.3 + r() * 0.14;
      var d = V3(Math.sin(th) * Math.cos(fi), Math.cos(th), Math.sin(th) * Math.sin(fi));
      var w = V3(-Math.sin(fi), 0, Math.cos(fi));
      var base = V3(d.x * 0.05, 0.1, d.z * 0.05), punta = base.clone().addScaledVector(d, lg);
      const peso = 0.66 + (lg - 0.3) * 1.5;
      F.hoja(base, d, w, lg, 0.007, 0.0, ARR, variar('#7C8C62', r, 0.15, 0.03), null, peso, fi, 0);
      var tono = ['#7A5BB8', '#8A6CC6', '#6C4FA6', '#9479CF'][k % 4];
      for (var e = 0; e < 2; e++) {
        var we = e ? w : V3(d.y * Math.cos(fi), -Math.sin(th), d.y * Math.sin(fi)).normalize();
        F.hoja(punta, d, we, 0.072 + 0.014 * Math.cos(fi * 3), 0.027, 0, ARR, variar(tono, r, 0.15, 0.03), variar('#B498DE', r, 0.1, 0.02), peso + 0.07, fi, peso);
      }
    }
    return F.geometria();
  })();
  var lavanda = new THREE.InstancedMesh(geoLav, matLavanda, N_LAV);
  lavanda.castShadow = true; lavanda.receiveShadow = true; lavanda.frustumCulled = false; scene.add(lavanda);
  var rLav = aleatorio(71), formaLav = [];
  for (var il = 0; il < N_LAV; il++) formaLav.push({ e: 0.8 + rLav() * 0.4, dz: (rLav() - 0.5) * 0.2, dx: (rLav() - 0.5) * 0.24, rot: rLav() * 6 });
  // Tapizante de pequeñas margaritas entre las gazanias del lado de la casa.
  // Las flores se abren a distinta altura y el centro dorado queda sobre los pétalos.
  const tapizante = (function () {
    const F = crearFollaje(117), r = F.rnd, up = V3(0, 1, 0);
    for (let k = 0; k < 15; k++) {
      const x = k * 0.235 - 0.34 + 0.1 * r(), z = -0.51 - Math.sin(k * 0.81) * 0.21 - 0.13 * r();
      const t = 0.65 + r() * 0.57;
      const centro = V3(x, 0.064, z);
      F.nucleo({ centro, radios: V3(0.18 * t, 0.12 * t, 0.17 * t), c: C('#374B21'), segs: 6, degradado: 0.65 });
      F.hojas({ centro, radios: V3(0.22 * t, 0.15 * t, 0.21 * t), n: Math.round(124 * kH), largo: 0.087, ancho: 0.03,
        caida: 0.016, arriba: 0.53, hondo: 0.34, bultos: 0.33, color: rr => variar('#67833F',rr) });
      const n = Math.round(kH * (6 + 9 * r()));
      for (let i = 0; i < n; i++) {
        const az = 2.4 * i + k, d = V3(Math.cos(az),0,Math.sin(az)), h = r();
        const dir = d.clone().multiplyScalar(0.83 * h).add(up).normalize();
        const largo = t * (0.17 + 0.096 * r());
        const flor = centro.clone().addScaledVector(dir, largo);
        F.hoja(centro, dir, d, largo, 0.009, 0, up, C('#638342'), null, 0.4, az, 0);
        const c = variar(k % 3 === 0 ? '#FDCE72' : '#FFF3D4', r, 0.1, 0.05);
        const rad = 0.025 + 0.023 * r();
        for (let p = 0; p < 8; p++) {
          const a = az + p * Math.PI / 4;
          const pt = V3(Math.cos(a),0.17 + r() * 0.41,Math.sin(a)).normalize();
          F.hoja(flor, pt, up, rad, rad * 0.62, 0.012, dir, C('#FFB455'), c, 0.4, az);
        }
        F.hoja(flor, dir, d, 0.018, rad * 0.54, 0, up, C('#DA620A'), C('#FFB42F'), 0.4, az);
      }
    }
    const m = new THREE.Mesh(F.geometria(), matArbusto);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  })();
  function colocarJardin(pavFinal, obraRect, x1, fase) {
    var obras = fase < 5.8;
    agaves.position.set(pavFinal[0], -0.02, Z_BORDE);
    macizo.position.copy(agaves.position);
    macizo.visible = agaves.visible = !obras;
    tapizante.position.set(pavFinal[0], -0.015, pavFinal[1]);
    tapizante.visible = fase > 6.01;
    tapizante.scale.y = Math.max(0.001, Math.min(1, (fase - 6) * 2.4));
    S.uCesped.uPalmeras.value.set(palmera1.position.x, palmera1.position.z, palmera2.position.x, palmera2.position.z);
    var dentro = function (x, z) { return x > obraRect[0] - 0.35 && x < obraRect[2] + 0.35 && z > obraRect[1] - 0.35; };
    // camino: curva suave desde el borde del pavimento hacia la casa
    var ax = x1 - 1.0, az = pavFinal[1] - 0.5, bx = x1 - 1.9, bz = pavFinal[1] - 4.6, cx = x1 + 3.3, cz = pavFinal[1] - 9.2;
    var n = 0, cajaP = [1e4, 1e4, -1e4, -1e4];
    for (var i = 0; i < N_PASOS; i++) {
      var t = i / (N_PASOS - 1), u = 1 - t, f = formaPasos[i];
      var px = u * u * ax + 2 * u * t * bx + t * t * cx + f.dx, pz = u * u * az + 2 * u * t * bz + t * t * cz;
      if (obras && dentro(px, pz)) continue;
      cajaP = [Math.min(cajaP[0], px), Math.min(cajaP[1], pz), Math.max(cajaP[2], px), Math.max(cajaP[3], pz)];
      // encajada en el césped (asoma 2-3 cm, más las abolladuras: ronda 3, con 1 cm el césped de nivel 2 la tapaba
      // y solo se veía su sombra, como un fantasma) y con su sombra de contacto alrededor (cesped.js)
      tmpQ.setFromAxisAngle(EJE_Y, f.rot); tmpS.set(f.sx, 1, f.sz); tmpP.set(px, -0.003, pz);
      if (S.uPasos) { S.uPasos.uPasosA.value[n].set(px, pz, Math.cos(f.rot), Math.sin(f.rot)); S.uPasos.uPasosB.value[n].set(0.31 * f.sx, 0.31 * f.sz); }
      pasos.setMatrixAt(n++, tmpM.compose(tmpP, tmpQ, tmpS));
    }
    pasos.count = n; pasos.instanceMatrix.needsUpdate = true;
    // la caja de los pasos con el radio de su sombra de contacto (0,8 m: cesped.js)
    if (S.uCesped) S.uCesped.uPasosCaja.value.set(cajaP[0] - 0.85, cajaP[1] - 0.85, cajaP[2] + 0.85, cajaP[3] + 0.85);
    // y de la última piedra a la terraza de la casa, un camino de grava con una curva suave (cesped.js)
    if (S.uCesped && S.finTerraza) {
      var fx = S.finTerraza.x, fz = S.finTerraza.z, mx = (cx + fx) / 2, mz = (cz + fz) / 2, lx = -(fz - cz), lz = fx - cx, ll = Math.hypot(lx, lz) || 1;
      S.uCesped.uCamA.value.set(cx, cz, fx, fz); S.uCesped.uCamC.value.set(mx + lx / ll * 2.5, mz + lz / ll * 2.5); S.uCesped.uCamOn.value = 1;
      // la bézier cabe en el triángulo de sus tres puntos; más el ancho del camino y su borde pisado (1 m)
      var qx = mx + lx / ll * 2.5, qz = mz + lz / ll * 2.5;
      S.uCesped.uCamCaja.value.set(Math.min(cx, fx, qx) - 1, Math.min(cz, fz, qz) - 1, Math.max(cx, fx, qx) + 1, Math.max(cz, fz, qz) + 1);
    }
    if (S.uPasos) for (var iq = n; iq < N_PASOS; iq++) S.uPasos.uPasosA.value[iq].set(0, -999, 1, 0);
    // lavanda: dos filas al tresbolillo junto al pretil, pasado el pavimento
    n = 0;
    for (var k = 0; k < N_LAV; k++) {
      var fl = formaLav[k], fila = k % 2;
      var lx = pavFinal[2] + 0.75 + Math.floor(k / 2) * 0.64 + fila * 0.32 + fl.dx, lz = Z_BORDE - 0.5 - fila * 0.54 + fl.dz;
      if (obras && lx < obraRect[2] + 1.6) continue;
      if (Math.abs(lx - (pavFinal[2] + 1.0)) < 0.8) continue;   // la buganvilla que se asoma al muro (finca.js)
      tmpQ.setFromAxisAngle(EJE_Y, fl.rot);
      tmpS.set(fl.e, fl.e, fl.e); tmpP.set(lx, -0.01, lz);
      lavanda.setMatrixAt(n++, tmpM.compose(tmpP, tmpQ, tmpS));
    }
    lavanda.count = n; lavanda.instanceMatrix.needsUpdate = true;
  }
  Object.assign(S, { palmera1, palmera2, mobiliario, tumbona1, tumbona2, sombrilla, flotador, faroles, caseta, bombaCalor });
}
