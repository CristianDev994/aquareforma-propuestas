/* Aquareforma — Propuesta 3 · la obra de la maqueta (módulo ES que importa js/maqueta.js)

   Lo que se monta y se desmonta durante la obra, cada cosa movida por un valor de la línea de tiempo de
   maqueta.js (v.<nombre>, 0..1, sacado de AQF.FASES):
   - Replanteo: líneas de yeso en el suelo que se trazan (con sus diagonales de comprobación) y camillas de
     madera en las esquinas; los cordeles los dibuja maqueta.js con las líneas del plano.
   - Excavación: el vaso se vacía (el fondo baja hasta su pendiente) con taludes de tierra recién cortada y
     el montón de tierra que crece al lado (y que se lleva el relleno del jardín).
   - Ferralla: ~200 barras de acero corrugado dentro del espesor del vaso (fondo, verticales y horizontales)
     que se colocan en orden; nunca más finas de ~0,7 px para que no parpadeen.
   - Gunitado: chorro de hormigón proyectado (partículas) desde una lanza con su manguera, que da la vuelta
     al vaso a la altura a la que va el gunitado.
   - Estructura: encofrado de tablas en los pilares, tableros y puntales bajo cada forjado (crecen un poco
     por delante del hormigón y se retiran cuando los muros de esa planta casi han llegado arriba).
   - Cerramientos y revoco: dos andamios tubulares que suben con los muros y se desmontan de arriba abajo.
   - Jardín: rollos de césped que ruedan y se gastan mientras se desenrolla cada tira.
   - Llenado: manguera sobre el solado, chorro curvo que entra en el agua (recortado por la lámina) y
     salpicaduras donde cae.

   Todo el código es propio; texturas CC0 de assets/3d (ver CREDITOS.md). */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { conMundo, DESPUES, VERTICE, GLSL_MARCO } from './maqueta-materiales.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sat = (x) => clamp(x, 0, 1);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new V3(), _p = new V3(), _a = new V3(), _b = new V3(), _y = new V3(0, 1, 0);
let _semilla = 7;
const azar = () => ((_semilla = (_semilla * 16807) % 2147483647) / 2147483647);

/** Matriz de una barra (cilindro unidad a lo largo de +Y, de 0 a 1) de A a B con radio r. Usa su propio
    vector temporal: quien la llama puede pasar _a y _b (con _a aquí, A se pisaba y los puntales salían de
    altura 0 en el origen). */
const _d = new V3();
function matrizBarra(m, A, B, r) {
  _d.copy(B).sub(A); const L = _d.length();
  _q.setFromUnitVectors(_y, _d.multiplyScalar(1 / Math.max(L, 1e-6)));
  return m.compose(A, _q, _s.set(r, L, r));
}
const cero = new THREE.Matrix4().makeScale(0, 0, 0);

/* datos: { pisc: { PX0, PX1, PZ0, PZ1, D0, D1 }, hueco: [x0, x1, z0, z1], casa: [x0, x1, z0, z1],
            pilares: [{ x, z, y0, y1, losa }], forjados: [{ x0, x1, z0, z1, y, suelo }],
            andamios: [{ x0, x1, z, dir, y0, y1, alturas }], tirasCesped: [{ min, max, orden }],
            M (materiales), U (uniformes), clip, nivel, movil } */
export function crearObra(d) {
  const { M, U, pisc, clip } = d;
  const { PX0, PX1, PZ0, PZ1, D0, D1 } = pisc;
  const PCX = (PX0 + PX1) / 2;
  const fondo = (x) => -(D0 + (D1 - D0) * sat((x - PX0) / (PX1 - PX0)));   // cara de arriba del fondo del vaso
  const grupo = new THREE.Group();
  const ocultos = [];
  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.9, metalness: 0, clippingPlanes: [clip], clipShadows: true }, o));
  const T = M.texturas;

  // Madera de obra (tablas de encofrado usadas): proyección por el eje de la normal, como el resto
  const madera = (planos, tinte = 1) => {
    const m = std({ color: '#ffffff', roughness: 0.85, clippingPlanes: planos });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uTab: T.tablas.col });
      conMundo(sh);
      sh.fragmentShader = 'uniform sampler2D uTab;\n' + GLSL_MARCO + sh.fragmentShader;
      DESPUES(sh, '#include <map_fragment>', `{ vec2 aqfUv; vec3 aqfT, aqfB; marcoEje(vAqfP / 2.0, normalize(vAqfN), aqfUv, aqfT, aqfB);
    diffuseColor.rgb *= texture(uTab, aqfUv).rgb * ${tinte.toFixed(2)}; }`);
    };
    return m;
  };
  // Tierra recién excavada (excavated_soil_wall, con las marcas del cazo)
  const matTalud = std({ color: '#ffffff', roughness: 0.97 });
  matTalud.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTal: T.talud.col, uTalN: T.talud.nor });
    conMundo(sh);
    sh.fragmentShader = 'uniform sampler2D uTal, uTalN;\n' + GLSL_MARCO + sh.fragmentShader;
    DESPUES(sh, '#include <map_fragment>', `vec3 aqfN = normalize(vAqfN); vec2 aqfUv; vec3 aqfT, aqfB; marcoEje(vAqfP / 2.0, aqfN, aqfUv, aqfT, aqfB);
  diffuseColor.rgb *= texture(uTal, aqfUv).rgb * vec3(1.05, 1.0, 0.95);`);
    DESPUES(sh, '#include <normal_fragment_maps>', '  normal = normalize((viewMatrix * vec4(conRelieve(texture(uTalN, aqfUv).xyz, aqfT, aqfB, aqfN, 1.0), 0.0)).xyz);');
  };

  // Montón de la excavación: tierra suelta (la del jardín, más oscura y rojiza por recién sacada), mate y sin
  // las marcas del cazo, que son del corte del talud (con ellas brillaba y se veía una estrella en la cima)
  const matMonton = std({ color: '#ffffff', roughness: 1 });
  matMonton.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTie: T.tierra.col });
    conMundo(sh);
    sh.fragmentShader = 'uniform sampler2D uTie;\n' + sh.fragmentShader;
    DESPUES(sh, '#include <map_fragment>', '  diffuseColor.rgb *= texture(uTie, vAqfP.xz / 1.3).rgb * vec3(0.8, 0.68, 0.58);');
  };

  /* ───────── Replanteo: yeso en el suelo y camillas ───────── */
  const [hx0, hx1, hz0, hz1] = d.hueco, [cx0, cx1, cz0, cz1] = d.casa;
  const rects = [[cx0, cx1, cz0, cz1], [hx0 - 0.05, hx1 + 0.05, hz0 - 0.05, hz1 + 0.05]];
  const tramosYeso = [];   // [x0, z0, x1, z1, ancho]
  for (const [x0, x1, z0, z1] of rects) tramosYeso.push([x0, z0, x1, z0, 0.05], [x1, z0, x1, z1, 0.05], [x1, z1, x0, z1, 0.05], [x0, z1, x0, z0, 0.05]);
  tramosYeso.push([cx0, cz0, cx1, cz1, 0.03], [cx1, cz0, cx0, cz1, 0.03]);   // diagonales: la casa sale a escuadra
  for (const s of d.yesoExtra || []) tramosYeso.push(s);
  const yeso = (() => {
    const pos = [], uv = [], ord = [], idx = [];
    const total = tramosYeso.reduce((a, s) => a + Math.hypot(s[2] - s[0], s[3] - s[1]), 0);
    let acc = 0;
    for (const [x0, z0, x1, z1, w] of tramosYeso) {
      const L = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / L * w / 2, nz = (x1 - x0) / L * w / 2;
      const o0 = acc / total, o1 = (acc + L) / total; acc += L;
      const b = pos.length / 3;
      pos.push(x0 + nx, 0, z0 + nz, x0 - nx, 0, z0 - nz, x1 + nx, 0, z1 + nz, x1 - nx, 0, z1 - nz);
      uv.push(0, 1, 0, -1, L, 1, L, -1);
      for (let i = 0; i < 4; i++) ord.push(o0, o1);
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aUV', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aOrd', new THREE.Float32BufferAttribute(ord, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill(0).flatMap(() => [0, 1, 0]), 3));
    g.setIndex(idx);
    const m = std({ color: '#efece4', roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const uY = { uYeso: { value: 0 } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uY);
      sh.vertexShader = 'attribute vec2 aUV, aOrd; varying vec2 vUVy; varying vec2 vOrd;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vUVy = aUV; vOrd = aOrd;');
      sh.fragmentShader = 'uniform float uYeso; varying vec2 vUVy; varying vec2 vOrd;\n' + sh.fragmentShader;
      const total = tramosYeso.reduce((a, s) => a + Math.hypot(s[2] - s[0], s[3] - s[1]), 0).toFixed(3);
      DESPUES(sh, '#include <clipping_planes_fragment>', `
  { float k = clamp((uYeso - vOrd.x) / max(vOrd.y - vOrd.x, 1e-5), 0.0, 1.0);
    float frac = vUVy.x / max(1e-3, (vOrd.y - vOrd.x) * ${total});
    if (frac > k) discard;
    if (abs(vUVy.y) > 0.72 + 0.28 * fract(vUVy.x * 7.31 + floor(vUVy.x * 23.0) * 0.618)) discard; }`);
    };
    const me = new THREE.Mesh(g, m);
    me.position.y = -0.026; me.receiveShadow = true; me.visible = false;
    me.userData.u = uY;
    return me;
  })();
  grupo.add(yeso); ocultos.push(yeso);

  // Camillas: en cada esquina de la casa y del vaso, una escuadra de dos tablas sobre tres estacas, 1 m fuera
  const camillas = (() => {
    const piezas = [];   // { m: Matrix4, orden }
    rects.forEach(([x0, x1, z0, z1], ri) => {
      [[x0, z0, -1, -1], [x1, z0, 1, -1], [x1, z1, 1, 1], [x0, z1, -1, 1]].forEach(([x, z, sx, sz], ci) => {
        const ex = x + sx * 1.0, ez = z + sz * 1.0, orden = (ri * 4 + ci) / 8;
        const poste = (px, pz) => piezas.push({ m: new THREE.Matrix4().compose(new V3(px, -0.15, pz), _q.identity(), new V3(0.05, 0.95, 0.05)), orden });
        poste(ex, ez); poste(ex - sx * 1.1, ez); poste(ex, ez - sz * 1.1);
        piezas.push({ m: new THREE.Matrix4().compose(new V3(ex - sx * 0.55, 0.55, ez + sz * 0.035), _q.identity(), new V3(1.25, 0.12, 0.022)), orden });
        piezas.push({ m: new THREE.Matrix4().compose(new V3(ex + sx * 0.035, 0.55, ez - sz * 0.55), _q.identity(), new V3(0.022, 0.12, 1.25)), orden });
      });
    });
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const im = new THREE.InstancedMesh(g, madera([clip], 1.25), piezas.length);
    piezas.forEach((p, i) => im.setMatrixAt(i, p.m));
    im.castShadow = true; im.receiveShadow = true; im.visible = false;
    im.userData.piezas = piezas;
    return im;
  })();
  grupo.add(camillas); ocultos.push(camillas);
  // Cordeles: de camilla a camilla por las líneas de cada muro (los dibuja maqueta.js como líneas finas)
  const cordeles = [];
  for (const [x0, x1, z0, z1] of rects) {
    cordeles.push([x0 - 1.2, 0.6, z0, x1 + 1.2, 0.6, z0], [x0 - 1.2, 0.6, z1, x1 + 1.2, 0.6, z1], [x0, 0.6, z0 - 1.2, x0, 0.6, z1 + 1.2], [x1, 0.6, z0 - 1.2, x1, 0.6, z1 + 1.2]);
  }

  /* ───────── Excavación: taludes y fondo que baja; montón de tierra ───────── */
  const vaso = (() => {
    const pos = [], fondoA = [], idx = [];
    const NX = 28, NZ = 8;
    const quad = (a, b, c, e) => idx.push(a, b, c, c, b, e);
    // fondo (rejilla), y = fondo final (lo baja el shader con uExcav)
    const base = pos.length / 3;
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      const x = hx0 + (hx1 - hx0) * i / NX, z = hz0 + (hz1 - hz0) * j / NZ;
      pos.push(x, fondo(x) - 0.27, z); fondoA.push(1);
    }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = base + j * (NX + 1) + i; quad(a, a + NX + 1, a + 1, a + NX + 2); }
    // taludes: cuatro paredes (arriba en y = -0.03; abajo, el fondo)
    const pared = (pts) => {
      const b = pos.length / 3;
      pts.forEach(([x, z]) => { pos.push(x, -0.03, z); fondoA.push(0); pos.push(x, fondo(x) - 0.27, z); fondoA.push(1); });
      for (let i = 0; i < pts.length - 1; i++) { const a = b + i * 2; quad(a, a + 2, a + 1, a + 3); }
    };
    const lin = (x0, z0, x1, z1, n) => Array.from({ length: n + 1 }, (_, i) => [x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n]);
    pared(lin(hx0, hz0, hx1, hz0, NX)); pared(lin(hx1, hz0, hx1, hz1, NZ)); pared(lin(hx1, hz1, hx0, hz1, NX)); pared(lin(hx0, hz1, hx0, hz0, NZ));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aFondo', new THREE.Float32BufferAttribute(fondoA, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = matTalud.clone();
    const uE = { uExcav: { value: 0 } };
    const prev = matTalud.onBeforeCompile;
    m.onBeforeCompile = (sh) => {
      prev(sh);
      Object.assign(sh.uniforms, uE, { uTie: T.tierra.col });
      sh.fragmentShader = 'uniform sampler2D uTie;\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', `
    // el fondo: tierra compactada (la del jardín, más oscura) con las rodadas de la máquina; las paredes, cortadas
    float aqfSu = smoothstep(0.55, 0.8, aqfN.y);
  { float aqfRod = smoothstep(0.16, 0.04, abs(fract(vAqfP.z / 1.15 + 0.08 * sin(vAqfP.x * 0.9)) - 0.5) - 0.18);
    diffuseColor.rgb = mix(diffuseColor.rgb, texture(uTie, vAqfP.xz / 1.7).rgb * vec3(0.82, 0.8, 0.78) * (1.0 - 0.14 * aqfRod), aqfSu); }
#include <roughnessmap_fragment>`).replace('#include <emissivemap_fragment>', `
  // en el fondo, sin el relieve del talud (sus marcas del cazo, en planta, se leían como vetas de madera)
  normal = normalize(mix(normal, normalize((viewMatrix * vec4(aqfN, 0.0)).xyz), 0.9 * aqfSu));
#include <emissivemap_fragment>`);
      sh.vertexShader = 'attribute float aFondo;\nuniform float uExcav;\n' + sh.vertexShader;
      VERTICE(sh, '  if (aFondo > 0.5) transformed.y = max(transformed.y, -0.03 - uExcav);');
    };
    const me = new THREE.Mesh(g, m);
    me.receiveShadow = true; me.visible = false; me.userData.u = uE;
    // las normales del talud miran hacia dentro del vaso (lado de la cámara): sin cara trasera
    m.side = THREE.DoubleSide;
    return me;
  })();
  grupo.add(vaso); ocultos.push(vaso);

  const monton = (() => {
    // rejilla polar: cono redondeado con el borde irregular y terrones (de forma determinista)
    const NR = 14, NA = 44, pos = [], idx = [];
    for (let j = 0; j <= NR; j++) for (let i = 0; i < NA; i++) {
      const r = j / NR, a = (i / NA) * Math.PI * 2;
      const irr = 1 + 0.08 * Math.sin(a * 5 + 1.3) + 0.05 * Math.sin(a * 11 + 0.4) + 0.03 * Math.sin(a * 23 + r * 9.0);
      const h = Math.pow(Math.max(0, 1 - Math.pow(r, 1.7)), 1.1) * (1 + 0.04 * Math.sin(a * 17 + r * 13));
      pos.push(Math.cos(a) * r * irr, h, Math.sin(a) * r * irr);
    }
    for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) {
      const a = j * NA + i, b = j * NA + (i + 1) % NA, c = a + NA, e = b + NA;
      idx.push(a, b, c, b, e, c);   // hacia arriba (el ángulo crece en sentido horario visto desde arriba)
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setIndex(idx); gg.computeVertexNormals();
    // la cima son NA vértices en el mismo punto: con la normal de cada uno salía una estrella; arriba, vertical
    const nor = gg.attributes.normal;
    for (let i = 0; i < NA; i++) nor.setXYZ(i, 0, 1, 0);
    const me = new THREE.Mesh(gg, matMonton);
    me.position.set(...d.monton.pos); me.castShadow = true; me.receiveShadow = true; me.visible = false;
    return me;
  })();
  grupo.add(monton); ocultos.push(monton);

  /* Canto de la parcela: la tierra cortada hasta 2,6 m, como el zócalo de una maqueta. Tapa lo enterrado
     (el talud del vaso, la losa) cuando se mira por fuera del borde y aún no hay mundo alrededor. */
  const falda = (() => {
    const [x0, x1, z0, z1, prof] = d.parcela || [-13, 13, -9, 9, 2.3];
    const pts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]], pos = [], nor = [], idx = [];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], b = pos.length / 3, L = Math.hypot(bx - ax, bz - az);
      pos.push(ax, -0.03, az, bx, -0.03, bz, ax, -prof, az, bx, -prof, bz);
      for (let k = 0; k < 4; k++) nor.push((bz - az) / L, 0, -(bx - ax) / L);   // hacia fuera de la parcela
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    const me = new THREE.Mesh(g, matTalud);
    me.receiveShadow = true; me.visible = false;
    return me;
  })();
  grupo.add(falda); ocultos.push(falda);

  /* ───────── Ferralla ───────── */
  const ferralla = (() => {
    const barras = [];   // [A, B, orden]
    const zA = PZ0 - 0.1, zB = PZ1 + 0.1, xA = PX0 - 0.1, xB = PX1 + 0.1;
    // fondo: barras a lo largo de z cada 25 cm (a la altura del centro de la losa) y a lo largo de x
    const nz = Math.round((xB - xA) / 0.25);
    for (let i = 0; i <= nz; i++) { const x = xA + (xB - xA) * i / nz, y = fondo(x) - 0.1; barras.push([new V3(x, y, zA - 0.05), new V3(x, y, zB + 0.05), 0.02 + 0.22 * i / nz]); }
    const nx = Math.round((zB - zA) / 0.25);
    for (let j = 0; j <= nx; j++) { const z = zA + (zB - zA) * j / nx; barras.push([new V3(xA - 0.05, fondo(xA) - 0.1, z), new V3(xB + 0.05, fondo(xB) - 0.1, z), 0.06 + 0.22 * j / nx]); }
    // verticales cada 20 cm por el perímetro (en el centro del espesor), con esperas de 10 cm
    const per = [[xA, zA, xB, zA], [xB, zA, xB, zB], [xB, zB, xA, zB], [xA, zB, xA, zA]];
    const Ltot = 2 * ((xB - xA) + (zB - zA));
    let acc = 0;
    for (const [x0, z0, x1, z1] of per) {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 0.2);
      for (let i = 0; i < n; i++) {
        const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n;
        barras.push([new V3(x, fondo(x) - 0.15, z), new V3(x, 0.02, z), 0.32 + 0.38 * (acc + L * i / n) / Ltot]);
      }
      acc += L;
    }
    // horizontales cada 25 cm de alto, solo donde hay muro (por encima del fondo)
    for (let k = 0; k < 8; k++) {
      const y = -0.12 - k * 0.25, o = 0.7 + 0.27 * k / 7;
      if (y > fondo(xA) - 0.05) barras.push([new V3(xA, y, zA - 0.02), new V3(xA, y, zB + 0.02), o]);
      if (y > fondo(xB) - 0.05) barras.push([new V3(xB, y, zA - 0.02), new V3(xB, y, zB + 0.02), o]);
      // en los lados largos, desde donde el fondo queda por debajo de y
      const xi = y > fondo(xA) - 0.05 ? xA : PX0 + (PX1 - PX0) * sat((-y - 0.05 - D0) / (D1 - D0));
      if (xi < xB - 0.2) for (const z of [zA, zB]) barras.push([new V3(xi - 0.02, y, z), new V3(xB + 0.02, y, z), o]);
    }
    const g = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0);
    const ord = new Float32Array(barras.length);
    barras.forEach((b, i) => { ord[i] = b[2]; });
    g.setAttribute('aOrdenF', new THREE.InstancedBufferAttribute(ord, 1));
    const m = std({ color: '#ffffff', roughness: 0.55, metalness: 0.45, clippingPlanes: [clip] });
    const uF = { uFerr: { value: 0 }, uPxMundo: { value: 0.001 } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uF);
      sh.vertexShader = 'uniform float uFerr, uPxMundo;\nattribute float aOrdenF;\n' + sh.vertexShader;
      VERTICE(sh, `{ float aqfK = clamp((uFerr - aOrdenF) / 0.05, 0.0, 1.0);
    transformed.y *= aqfK;
    vec4 aqfC = modelViewMatrix * instanceMatrix * vec4(0.0, transformed.y, 0.0, 1.0);
    float aqfR = length(instanceMatrix[0].xyz);
    transformed.xz *= max(1.0, 0.75 * (-aqfC.z) * uPxMundo / max(aqfR, 1e-5));
    transformed *= step(0.0001, aqfK); }`);
    };
    const im = new THREE.InstancedMesh(g, m, barras.length);
    const c = new THREE.Color();
    barras.forEach(([A, B], i) => {
      im.setMatrixAt(i, matrizBarra(_m, A, B, 0.006));
      const k = azar();
      im.setColorAt(i, c.setRGB(0.26 + 0.08 * k, 0.17 + 0.04 * k, 0.13 + 0.02 * k));   // acero corrugado con óxido
    });
    im.receiveShadow = true; im.visible = false; im.frustumCulled = false; im.userData.u = uF;
    return im;
  })();
  grupo.add(ferralla); ocultos.push(ferralla);

  /* ───────── Gunitado: lanza, manguera y chorro de partículas ───────── */
  const NG = d.movil ? 320 : 720;
  const crearChorro = (n, color) => {
    const g = new THREE.BufferGeometry();
    const sem = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) sem[i] = azar();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aSem', new THREE.BufferAttribute(sem, 3));
    const u = { uA: { value: new V3() }, uB: { value: new V3() }, uT: { value: 0 }, uOn: { value: 0 }, uTam: { value: 1 }, uLuz: { value: new THREE.Color(1, 1, 1) },
      uAbre: { value: 0.32 }, uVel: { value: 2.0 }, uCaida: { value: 0.25 }, uSalpica: { value: 0 } };
    const m = new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, fog: false,
      vertexShader: `uniform vec3 uA, uB; uniform float uT, uOn, uTam, uAbre, uVel, uCaida, uSalpica;
        attribute vec3 aSem; varying float vA;
        void main() {
          float e = fract(uT * uVel + aSem.x);
          vec3 d = uB - uA; float L = length(d); vec3 f = d / max(L, 1e-4);
          vec3 u = normalize(cross(f, vec3(0.0, 1.0, 0.0)) + vec3(1e-4)), v = cross(u, f);
          vec2 q = (aSem.yz - 0.5) * 2.0;
          vec3 p;
          if (uSalpica > 0.5) {   // salpicadura: gotas que saltan desde B y vuelven a caer
            vec3 v0 = vec3(q.x * 0.9, 1.3 + 1.1 * aSem.z, q.y * 0.9);
            float s = e * 0.55;
            p = uB + v0 * s + vec3(0.0, -4.9, 0.0) * s * s;
          } else p = uA + f * L * e + (u * q.x + v * q.y) * uAbre * L * e + vec3(0.0, -uCaida * e * e * L, 0.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vA = uOn * smoothstep(0.0, 0.12, e) * (1.0 - smoothstep(0.75, 1.0, e)) * (0.5 + 0.5 * aSem.y);
          gl_PointSize = uTam * (0.6 + aSem.z) / max(-mv.z, 0.1);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform vec3 uLuz; varying float vA;
        void main() {
          vec2 c = gl_PointCoord * 2.0 - 1.0; float r = dot(c, c);
          if (r > 1.0 || vA < 0.01) discard;
          gl_FragColor = vec4(uLuz * (1.0 - 0.25 * r), vA * (1.0 - r * r));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    m.userData.color = color;
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false; pts.visible = false; pts.userData.u = u;
    return pts;
  };
  const chorroG = crearChorro(NG, new THREE.Color('#a7a39a'));
  grupo.add(chorroG); ocultos.push(chorroG);
  // rebote: el hormigón que no se queda en la pared salta y cae al pie (como en una obra de verdad)
  const reboteG = crearChorro(d.movil ? 90 : 180, new THREE.Color('#9d998f'));
  reboteG.userData.u.uSalpica.value = 1; reboteG.userData.u.uVel.value = 2.4;
  grupo.add(reboteG); ocultos.push(reboteG);
  const matLanza = std({ color: '#3a3d40', roughness: 0.5, metalness: 0.5 });
  const matManguera = std({ color: '#22272b', roughness: 0.6 });
  const lanza = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1, 8, 1).translate(0, 0.5, 0), matLanza);
  lanza.castShadow = true; lanza.visible = false;
  grupo.add(lanza); ocultos.push(lanza);
  let mangueraG = null;
  const manguera = new THREE.Mesh(new THREE.BufferGeometry(), matManguera);
  manguera.castShadow = true; manguera.visible = false;
  grupo.add(manguera);

  /* ───────── Estructura: encofrados y puntales ───────── */
  const uEnc = d.clipEnc;
  /* Encofrado de pilar: cuatro tableros fenólicos de 21 mm (film marrón rojizo, satinado) y tres yugos de acero
     alrededor, en coordenadas de una caja unidad que la instancia escala a 0,34 × alto × 0,34 */
  const geoEncofrado = (() => {
    const e = 0.021 / 0.34, P = [], col = new THREE.Color('#7b3f2b'), acero = new THREE.Color('#5d6266');
    const b = (sx, sy, sz, x, y, z, c) => {
      const g = new THREE.BoxGeometry(sx, sy, sz).translate(x, y + sy / 2, z).toNonIndexed();
      const n = g.getAttribute('position').count, cs = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) cs.set([c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(cs, 3));
      return g;
    };
    for (const s of [-1, 1]) { P.push(b(1, 1, e, 0, 0, s * (0.5 - e / 2), col)); P.push(b(e, 1, 1 - 2 * e, s * (0.5 - e / 2), 0, 0, col)); }
    for (const y of [0.14, 0.46, 0.78]) for (const s of [-1, 1]) {
      P.push(b(1.12, 0.022, 0.05, 0, y, s * 0.535, acero)); P.push(b(0.05, 0.022, 1.12, s * 0.535, y, 0, acero));
    }
    return mergeGeometries(P);
  })();
  const encofrado = (() => {
    const n = d.pilares.length;
    const im = new THREE.InstancedMesh(geoEncofrado, std({ color: '#ffffff', vertexColors: true, roughness: 0.45, clippingPlanes: [uEnc, clip] }), n);
    im.castShadow = true; im.receiveShadow = true; im.visible = false;
    return im;
  })();
  grupo.add(encofrado); ocultos.push(encofrado);
  const tableros = (() => {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), madera([uEnc, clip], 1.0), d.forjados.length);
    im.castShadow = true; im.receiveShadow = true; im.visible = false;
    return im;
  })();
  grupo.add(tableros); ocultos.push(tableros);
  const puntalesLista = [];
  d.forjados.forEach((f, fi) => {
    const nx = Math.max(1, Math.round((f.x1 - f.x0 - 1.0) / 1.3)), nz = Math.max(1, Math.round((f.z1 - f.z0 - 1.0) / 1.3));
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const x = f.x0 + 0.5 + (f.x1 - f.x0 - 1.0) * i / nx, z = f.z0 + 0.5 + (f.z1 - f.z0 - 1.0) * j / nz;
      if ((d.evitar || []).some(([a0, a1, b0, b1]) => x > a0 && x < a1 && z > b0 && z < b1)) continue;
      puntalesLista.push({ x, z, y0: f.suelo, y1: f.y - 0.025, fi });
    }
  });
  /* Puntal metálico telescópico: tubo exterior pintado (abajo, 60 mm), tubo interior galvanizado (arriba, 48 mm)
     con su collar de regulación, y placas de 15 × 15 cm en la base y en la cabeza (bajo el tablero). */
  const matPuntal = std({ color: '#9a3b2c', roughness: 0.5, metalness: 0.4, clippingPlanes: [uEnc, clip] });
  const matGalva = std({ color: '#9ea4a8', roughness: 0.4, metalness: 0.7, clippingPlanes: [uEnc, clip] });
  const nP = Math.max(1, puntalesLista.length);
  const geoTubo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).translate(0, 0.5, 0);
  const puntales = new THREE.InstancedMesh(geoTubo, matPuntal, nP);
  const puntalesIn = new THREE.InstancedMesh(geoTubo, matGalva, nP);
  const puntalesPl = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), matPuntal, nP * 3);   // base, cabeza y collar
  for (const im of [puntales, puntalesIn, puntalesPl]) { im.castShadow = true; im.receiveShadow = true; im.visible = false; grupo.add(im); ocultos.push(im); }

  /* ───────── Andamios tubulares ───────── */
  const tubos = [], plataformas = [];   // { A, B, r, ai } / { m, ai }
  d.andamios.forEach((a, ai) => {
    const nb = Math.max(1, Math.round((a.x1 - a.x0) / 1.8));
    const xs = Array.from({ length: nb + 1 }, (_, i) => a.x0 + (a.x1 - a.x0) * i / nb);
    const filas = [a.z + a.dir * 0.32, a.z + a.dir * 1.05];
    const P = (x, y, z) => (a.eje === 'z' ? new V3(z, y, x) : new V3(x, y, z));
    for (const x of xs) for (const z of filas) tubos.push({ A: P(x, a.y0, z), B: P(x, a.y1, z), r: 0.024, ai });
    for (const h of a.alturas) {
      for (const z of filas) tubos.push({ A: P(a.x0 - 0.15, h, z), B: P(a.x1 + 0.15, h, z), r: 0.024, ai });
      tubos.push({ A: P(a.x0 - 0.15, h + 1.0, filas[1]), B: P(a.x1 + 0.15, h + 1.0, filas[1]), r: 0.022, ai });   // barandilla
      tubos.push({ A: P(a.x0 - 0.15, h + 0.5, filas[1]), B: P(a.x1 + 0.15, h + 0.5, filas[1]), r: 0.02, ai });    // listón intermedio
      for (const x of xs) tubos.push({ A: P(x, h, filas[0] - a.dir * 0.12), B: P(x, h, filas[1] + a.dir * 0.12), r: 0.022, ai });
      for (let i = 0; i < nb; i++) {
        const xc = (xs[i] + xs[i + 1]) / 2, zc = (filas[0] + filas[1]) / 2, L = xs[i + 1] - xs[i] - 0.06;
        const c = P(xc, h + 0.024, zc), s = a.eje === 'z' ? new V3(0.62, 0.04, L) : new V3(L, 0.04, 0.62);
        plataformas.push({ m: new THREE.Matrix4().compose(c, _q.identity(), s), ai });
      }
    }
    for (let i = 0; i < nb; i++) {   // arriostrado en diagonal por la cara de fuera
      const y0 = a.y0 + 0.1, y1 = Math.min(a.y1, a.y0 + 2.0);
      tubos.push(i % 2 ? { A: P(xs[i], y0, filas[1]), B: P(xs[i + 1], y1, filas[1]), r: 0.02, ai } : { A: P(xs[i + 1], y0, filas[1]), B: P(xs[i], y1, filas[1]), r: 0.02, ai });
    }
  });
  const matTubo = std({ color: '#a9aeb1', roughness: 0.35, metalness: 0.75, clippingPlanes: [d.clipAnd, clip] });
  const andamioTubos = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 7, 1, true).translate(0, 0.5, 0), matTubo, tubos.length);
  tubos.forEach((t, i) => andamioTubos.setMatrixAt(i, matrizBarra(_m, t.A, t.B, t.r)));
  const andamioPlat = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, -0.5, 0), madera([d.clipAnd, clip], 0.95), plataformas.length);
  plataformas.forEach((p, i) => andamioPlat.setMatrixAt(i, p.m));
  for (const im of [andamioTubos, andamioPlat]) { im.castShadow = true; im.receiveShadow = true; im.visible = false; grupo.add(im); ocultos.push(im); }

  /* ───────── Acopio en el forjado: palés de ladrillo para la planta de arriba ─────────
     Europalé (1,2 × 0,8 × 0,144 m: tablas, tacos y patines) con su pila de ladrillo cerámico. Bajan con la
     grúa al final de la estructura, la pila se gasta hilada a hilada mientras suben los muros de arriba y los
     palés vacíos se van al acabar los cerramientos. El ladrillo lleva la textura en coordenadas del palé (no
     del mundo), para que no resbale mientras baja. */
  const pales = d.pales || [];
  const PALE_H = 0.144, LAD_HIL = 1.1 / 18, LAD_N = 14;   // hiladas de la pila (las del muro: 18 en 1,10 m)
  const geoPale = (() => {
    const b = (sx, sy, sz, x, y, z) => new THREE.BoxGeometry(sx, sy, sz).translate(x, y + sy / 2, z).toNonIndexed();
    const P = [];
    for (const z of [-0.35, 0, 0.35]) P.push(b(1.2, 0.022, 0.1, 0, 0, z));                          // patines
    for (const x of [-0.5275, 0, 0.5275]) for (const z of [-0.35, 0, 0.35]) P.push(b(0.145, 0.078, 0.1, x, 0.022, z));   // tacos
    for (const x of [-0.5275, 0, 0.5275]) P.push(b(0.145, 0.022, 0.8, x, 0.1, 0));                  // travesaños
    for (const z of [-0.3275, -0.165, 0, 0.165, 0.3275]) P.push(b(1.2, 0.022, z === 0 || Math.abs(z) > 0.3 ? 0.145 : 0.1, 0, 0.122, z));   // tablas
    return mergeGeometries(P);
  })();
  const palesIM = new THREE.InstancedMesh(geoPale, madera([clip], 1.3), Math.max(1, pales.length));
  const matLad = std({ color: '#ffffff', roughness: 0.92 });
  matLad.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uLCol: T.ladrillo.col, uLNor: T.ladrillo.nor });
    conMundo(sh);
    sh.vertexShader = 'varying vec3 vAqfL;\n' + sh.vertexShader;
    VERTICE(sh, '  #ifdef USE_INSTANCING\n  vAqfL = mat3(instanceMatrix) * transformed;\n  #else\n  vAqfL = transformed;\n  #endif');
    sh.fragmentShader = 'uniform sampler2D uLCol, uLNor;\nvarying vec3 vAqfL;\n' + GLSL_MARCO + sh.fragmentShader;
    DESPUES(sh, '#include <map_fragment>', `vec3 aqfN = normalize(vAqfN); vec2 aqfUv; vec3 aqfT, aqfB; marcoEje(vAqfL / 1.1, aqfN, aqfUv, aqfT, aqfB);
  diffuseColor.rgb *= texture(uLCol, aqfUv).rgb * vec3(1.06, 0.97, 0.9);`);
    DESPUES(sh, '#include <normal_fragment_maps>', '  normal = normalize((viewMatrix * vec4(conRelieve(texture(uLNor, aqfUv).xyz, aqfT, aqfB, aqfN, 1.0), 0.0)).xyz);');
  };
  let clavePales = '', claveMonton = '';   // solo se tocan (y se rehace la sombra) si cambian
  const pilas = new THREE.InstancedMesh(new THREE.BoxGeometry(1.16, 1, 0.78).translate(0, 0.5, 0), matLad, Math.max(1, pales.length));
  for (const im of [palesIM, pilas]) { im.castShadow = true; im.receiveShadow = true; im.visible = false; grupo.add(im); ocultos.push(im); }

  /* ───────── Rollos de césped ───────── */
  const rollos = [];
  const matRollo = std({ color: '#ffffff', roughness: 0.95 });
  // En las bases del rollo, la espiral: vueltas de 2,5 cm de pelo verde sobre la base de látex oscura (de lejos,
  // su tono medio, sin muaré); el cilindro, en su espacio propio (radio 1, eje y) con su escala real
  matRollo.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTCol: T.cesped.col });
    conMundo(sh);
    sh.vertexShader = 'varying vec3 vRollo, vRolloN;\nvarying float vRolloR;\n' + sh.vertexShader;
    VERTICE(sh, '  vRollo = position; vRolloN = normal; vRolloR = length(modelMatrix[0].xyz);');
    sh.fragmentShader = 'uniform sampler2D uTCol;\nvarying vec3 vRollo, vRolloN;\nvarying float vRolloR;\n' + GLSL_MARCO + sh.fragmentShader;
    DESPUES(sh, '#include <map_fragment>', `{ vec2 aqfUv; vec3 aqfT, aqfB; marcoEje(vAqfP, normalize(vAqfN), aqfUv, aqfT, aqfB);
    vec3 g = texture(uTCol, aqfUv / 1.1).rgb, aqfVerde = mix(vec3(lumi(g)), g, 0.75) * vec3(0.95, 1.08, 1.25) * 1.1;
    float aqfV = length(vRollo.xz) * vRolloR / 0.025 - atan(vRollo.z, vRollo.x) / 6.2832;
    float aqfFw = fwidth(length(vRollo.xz) * vRolloR / 0.025);
    vec3 aqfLatex = vec3(0.07, 0.062, 0.05);
    vec3 aqfEsp = mix(mix(aqfLatex, aqfVerde * 0.62, smoothstep(0.2, 0.34, fract(aqfV))), mix(aqfLatex, aqfVerde * 0.62, 0.72), smoothstep(0.3, 0.8, aqfFw));
    diffuseColor.rgb *= mix(aqfVerde, aqfEsp, step(0.9, abs(vRolloN.y))); }`);
  };
  const geoRollo = new THREE.CylinderGeometry(1, 1, 1, 18, 1);
  for (const s of d.tirasCesped) {
    const dx = s.max[0] - s.min[0], dz = s.max[2] - s.min[2], largoX = dx >= dz;
    const ancho = largoX ? dz : dx, n = Math.max(1, Math.round(ancho / 1.9));
    for (let i = 0; i < n; i++) {
      const me = new THREE.Mesh(geoRollo, matRollo);
      me.castShadow = true; me.receiveShadow = true; me.visible = false;
      me.userData = { s, i, n, largoX, ancho };
      rollos.push(me); grupo.add(me);
    }
  }
  if (rollos[0]) ocultos.push(rollos[0]);

  /* ───────── Llenado: manguera, chorro curvo y salpicaduras ───────── */
  const ll = d.llenado;
  // manguera de jardín de 25 mm de diámetro exterior
  const mangueraL = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ll.manguera.map((p) => new V3(...p))), 60, 0.0125, 7), std({ color: '#2f6a3b', roughness: 0.45 }));
  mangueraL.castShadow = true; mangueraL.visible = false;
  grupo.add(mangueraL); ocultos.push(mangueraL);
  const clipAgua = new THREE.Plane(new V3(0, 1, 0), 2);   // deja lo que está por encima de la lámina
  const curvaChorro = (() => {
    const p0 = new V3(...ll.boca), v0 = new V3(...ll.vel), pts = [];
    for (let i = 0; i <= 40; i++) { const s = i / 40 * 0.75; pts.push(new V3(p0.x + v0.x * s, p0.y + v0.y * s - 4.9 * s * s, p0.z + v0.z * s)); }
    return new THREE.CatmullRomCurve3(pts);
  })();
  const uJ = { uT: { value: 0 }, uLuz: { value: new THREE.Color(1, 1, 1) }, uOn: { value: 0 } };
  const chorroL = new THREE.Mesh(new THREE.TubeGeometry(curvaChorro, 64, 0.04, 10), new THREE.ShaderMaterial({
    uniforms: uJ, transparent: true, depthWrite: false, clipping: true, clippingPlanes: [clipAgua, clip], fog: false,
    vertexShader: `#include <clipping_planes_pars_vertex>
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      // el chorro sale de 3 cm por la boca y se abre hasta 6 cm (el tubo se hizo con radio 0,04: se rehace)
      void main() { vUv = uv; vec3 p = position - normal * 0.04 + normal * mix(0.015, 0.03, uv.x);
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = -mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `#include <clipping_planes_pars_fragment>
      uniform float uT, uOn; uniform vec3 uLuz; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        #include <clipping_planes_fragment>
        // vetas que corren a lo largo del chorro y borde más opaco (Fresnel)
        float veta = 0.5 + 0.5 * sin(vUv.x * 90.0 - uT * 38.0 + sin(vUv.y * 6.2832 * 3.0) * 2.0);
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
        float a = uOn * (0.35 + 0.45 * f + 0.2 * veta) * smoothstep(0.0, 0.04, vUv.x);
        // al final se rompe: huecos que crecen y corren con el agua (ondas, sin azar)
        float rompe = 0.5 + 0.25 * sin(vUv.x * 71.0 - uT * 24.0 + vUv.y * 12.566) + 0.25 * sin(vUv.x * 37.0 - uT * 15.0 - vUv.y * 18.85);
        if (rompe < (vUv.x - 0.6) * 1.6) discard;
        gl_FragColor = vec4(uLuz * (0.75 + 0.5 * veta + 0.6 * f), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  chorroL.visible = false; chorroL.frustumCulled = false;
  grupo.add(chorroL); ocultos.push(chorroL);
  const salpica = crearChorro(d.movil ? 120 : 260, new THREE.Color('#e9f6f8'));
  salpica.userData.u.uSalpica.value = 1; salpica.userData.u.uVel.value = 1.7;
  grupo.add(salpica); ocultos.push(salpica);
  // Punto de caída del chorro a la altura y de la lámina
  function caida(y) {
    const p0 = ll.boca, v0 = ll.vel;
    const a = -4.9, b = v0[1], c = p0[1] - y, disc = b * b - 4 * a * c;
    const s = (-b - Math.sqrt(Math.max(0, disc))) / (2 * a);
    return new V3(p0[0] + v0[0] * s, y, p0[2] + v0[2] * s);
  }

  /* ───────── Actualización (cada fotograma que se dibuja) ───────── */
  const estado = { sombras: false };
  function actualizar(v, { tiempo, rm, niveles, luz, camara, alto }) {
    let cambio = false;
    const vis = (o, si) => { if (o.visible !== si) { o.visible = si; cambio = true; } return si; };
    // Replanteo
    yeso.userData.u.uYeso.value = v.yeso;
    vis(yeso, v.yeso > 0.001 && v.yesoFuera < 0.999);
    if (vis(camillas, v.camillas > 0.001)) {
      camillas.userData.piezas.forEach((p, i) => {
        const k = sat((v.camillas - p.orden * 0.6) / 0.4);
        if (k <= 0) { camillas.setMatrixAt(i, cero); return; }
        p.m.decompose(_p, _q, _s);
        const e = k - 1, sAt = 1 + 2.70158 * e * e * e + 1.70158 * e * e;
        camillas.setMatrixAt(i, _m.compose(_p, _q, _a.set(_s.x, _s.y * sAt, _s.z)));
      });
      camillas.instanceMatrix.needsUpdate = true;
    }
    // Excavación
    vis(falda, v.parcela > 0.999 && v.mundo < 0.999);
    vaso.userData.u.uExcav.value = v.excav * 2.35;
    vis(vaso, v.excav > 0.001);
    if (vis(monton, v.monton > 0.001) && v.monton.toFixed(4) !== claveMonton) {   // en reposo no rehace la sombra cada fotograma
      const k = v.monton; claveMonton = k.toFixed(4);
      monton.scale.set(2.7 * Math.sqrt(k), 1.55 * k, 2.3 * Math.sqrt(k)); cambio = true;
    }
    // Ferralla
    ferralla.userData.u.uFerr.value = v.ferralla * 1.06;
    ferralla.userData.u.uPxMundo.value = 2 * Math.tan(THREE.MathUtils.degToRad(camara.fov / 2)) / Math.max(1, alto);
    vis(ferralla, v.ferralla > 0.001 && niveles.pisc < 0.05);
    // Gunitado: la lanza da la vuelta al vaso a la altura del gunitado
    const onG = v.gunitaChorro;
    if (vis(chorroG, onG > 0.01 && !rm)) {
      const per = 2 * ((PX1 - PX0) + (PZ1 - PZ0)), s = ((tiempo * 0.55) % per + per) % per;
      const y = Math.min(niveles.pisc, -0.1) + 0.12;
      let x, z, nx = 0, nz = 0;
      if (s < PX1 - PX0) { x = PX0 + s; z = PZ0; nz = 1; } else if (s < (PX1 - PX0) + (PZ1 - PZ0)) { x = PX1; z = PZ0 + s - (PX1 - PX0); nx = -1; }
      else if (s < 2 * (PX1 - PX0) + (PZ1 - PZ0)) { x = PX1 - (s - (PX1 - PX0) - (PZ1 - PZ0)); z = PZ1; nz = -1; } else { x = PX0; z = PZ1 - (s - 2 * (PX1 - PX0) - (PZ1 - PZ0)); nx = 1; }
      const B = new V3(x, Math.max(y - 0.05, fondo(x) + 0.05), z), A = new V3(x + nx * 0.85, B.y + 0.38, z + nz * 0.85);
      const u = chorroG.userData.u;
      u.uA.value.copy(A); u.uB.value.copy(B); u.uT.value = tiempo; u.uOn.value = onG;
      u.uLuz.value.copy(luz).multiply(chorroG.material.userData.color); u.uTam.value = alto * 0.085;
      const r = reboteG.userData.u;
      r.uA.value.copy(A); r.uB.value.copy(B); r.uT.value = tiempo; r.uOn.value = onG * 0.85; r.uTam.value = alto * 0.06;
      r.uLuz.value.copy(luz).multiply(reboteG.material.userData.color); vis(reboteG, true);
      // lanza: de A hacia atrás y arriba; manguera: de la lanza al borde y por el suelo hasta fuera
      const C = new V3(A.x + nx * 0.9, A.y + 0.55, A.z + nz * 0.9);
      _a.copy(A).sub(C); lanza.position.copy(C); lanza.quaternion.setFromUnitVectors(_y, _a.clone().normalize()); lanza.scale.set(1, _a.length(), 1);
      vis(lanza, true);
      const borde = new V3(nx ? (nx > 0 ? PX0 - 0.5 : PX1 + 0.5) : x, 0.05, nz ? (nz > 0 ? PZ0 - 0.5 : PZ1 + 0.5) : z);
      const fuera = new V3(d.monton.pos[0] - 1.8, 0.04, d.monton.pos[2] + 1.2);
      const curva = new THREE.CatmullRomCurve3([C, new V3(C.x + nx * 0.3, C.y + 0.35, C.z + nz * 0.3), borde, borde.clone().lerp(fuera, 0.5).setY(0.04), fuera]);
      if (mangueraG) mangueraG.dispose();
      mangueraG = new THREE.TubeGeometry(curva, 40, 0.035, 6);
      manguera.geometry = mangueraG; vis(manguera, true);
      cambio = true;
    } else { vis(lanza, false); vis(manguera, false); vis(reboteG, false); }
    // Estructura: encofrado de pilares (con el pilar a medio hacer) y de forjados con sus puntales
    const ne = niveles.estr;
    let alguno = false;
    d.pilares.forEach((p, i) => {
      const on = ne > p.y0 + 0.02 && ne < p.y1 + 0.55;
      encofrado.setMatrixAt(i, on ? _m.compose(_p.set(p.x, p.y0, p.z), _q.identity(), _s.set(0.34, p.y1 - p.y0, 0.34)) : cero);
      alguno = alguno || on;
    });
    if (vis(encofrado, alguno)) encofrado.instanceMatrix.needsUpdate = true;
    alguno = false;
    const retirado = d.forjados.map((f) => niveles.muro > f.retira);
    d.forjados.forEach((f, i) => {
      const on = ne > f.y - 1.6 && !retirado[i];
      tableros.setMatrixAt(i, on ? _m.compose(_p.set((f.x0 + f.x1) / 2, f.y - 0.025, (f.z0 + f.z1) / 2), _q.identity(), _s.set(f.x1 - f.x0 - 0.04, 0.025, f.z1 - f.z0 - 0.04)) : cero);
      alguno = alguno || on;
    });
    if (vis(tableros, alguno)) tableros.instanceMatrix.needsUpdate = true;
    alguno = false;
    puntalesLista.forEach((p, i) => {
      const f = d.forjados[p.fi], on = ne > f.y - 1.6 && !retirado[p.fi];
      if (!on) { puntales.setMatrixAt(i, cero); puntalesIn.setMatrixAt(i, cero); for (let k = 0; k < 3; k++) puntalesPl.setMatrixAt(i * 3 + k, cero); return; }
      const y0 = p.y0 + 0.012, y1 = p.y1 - 0.012, yc = y0 + (y1 - y0) * 0.6;
      puntales.setMatrixAt(i, matrizBarra(_m, _a.set(p.x, y0, p.z), _b.set(p.x, yc, p.z), 0.03));
      puntalesIn.setMatrixAt(i, matrizBarra(_m, _a.set(p.x, yc - 0.05, p.z), _b.set(p.x, y1, p.z), 0.024));
      _q.setFromAxisAngle(_y, 0.4 * Math.sin(i * 2.3));
      puntalesPl.setMatrixAt(i * 3, _m.compose(_p.set(p.x, p.y0, p.z), _q, _s.set(0.15, 0.012, 0.15)));
      puntalesPl.setMatrixAt(i * 3 + 1, _m.compose(_p.set(p.x, y1, p.z), _q, _s.set(0.15, 0.012, 0.15)));
      puntalesPl.setMatrixAt(i * 3 + 2, _m.compose(_p.set(p.x, yc - 0.03, p.z), _q, _s.set(0.085, 0.06, 0.085)));
      alguno = true;
    });
    if (vis(puntales, alguno)) { vis(puntalesIn, true); vis(puntalesPl, true); for (const im of [puntales, puntalesIn, puntalesPl]) im.instanceMatrix.needsUpdate = true; }
    else { vis(puntalesIn, false); vis(puntalesPl, false); }
    // Andamios: suben con los muros y se desmontan de arriba abajo
    const onA = v.andamio > 0.001;
    vis(andamioTubos, onA); vis(andamioPlat, onA);
    // Acopio: los palés bajan con la grúa, cada pila se gasta hilada a hilada con los muros de arriba y los
    // palés vacíos vuelven a subir
    const onP = (v.pales || 0) > 0.001 && pales.length > 0;
    vis(pilas, onP);
    const claveP = onP ? v.pales.toFixed(4) + '|' + niveles.muro.toFixed(3) : '';
    if (vis(palesIM, onP) && claveP !== clavePales) {   // solo si han bajado o se ha gastado una hilada
      clavePales = claveP;
      const e = 1 - v.pales, sube = 2.6 * e * e;
      pales.forEach((p, i) => {
        _q.setFromAxisAngle(_y, p.giro || 0);
        palesIM.setMatrixAt(i, _m.compose(_p.set(p.x, p.y + sube, p.z), _q, _s.set(1, 1, 1)));
        const k = sat((niveles.muro - p.gasta[0]) / (p.gasta[1] - p.gasta[0]));
        const hil = Math.ceil(LAD_N * (1 - k) - 1e-6);
        pilas.setMatrixAt(i, hil > 0 ? _m.compose(_p.set(p.x, p.y + sube + PALE_H, p.z), _q, _s.set(1, hil * LAD_HIL, 1)) : cero);
      });
      palesIM.instanceMatrix.needsUpdate = true; pilas.instanceMatrix.needsUpdate = true;
      cambio = true;
    }
    // Rollos de césped
    for (const r of rollos) {
      const { s, i, n, largoX, ancho } = r.userData;
      const k = sat(v.cesped * 1.5 - s.orden * 0.5);
      if (!vis(r, k > 0.001 && k < 0.999)) continue;
      const L = largoX ? s.max[0] - s.min[0] : s.max[2] - s.min[2];
      const rad = 0.36 * Math.sqrt(1 - k) + 0.05, w = ancho / n - 0.06;
      const a = (largoX ? s.min[0] : s.min[2]) + k * L + rad * 0.9;
      const b = (largoX ? s.min[2] : s.min[0]) + (i + 0.5) * ancho / n;
      r.position.set(largoX ? a : b, s.max[1] + rad, largoX ? b : a);
      r.rotation.set(largoX ? Math.PI / 2 : 0, 0, largoX ? 0 : Math.PI / 2);
      r.rotateY(-(k * L) / rad);
      r.scale.set(rad, w, rad);
      cambio = true;
    }
    // Llenado
    const onL = v.manguera > 0.001;
    vis(mangueraL, onL);
    const onJ = v.chorro;
    clipAgua.constant = -niveles.agua;
    if (vis(chorroL, onJ > 0.01)) {
      uJ.uT.value = tiempo; uJ.uOn.value = onJ; uJ.uLuz.value.copy(luz).multiplyScalar(0.62);
    }
    const P = caida(niveles.agua);
    if (vis(salpica, onJ > 0.01 && !rm)) {
      const u = salpica.userData.u;
      u.uA.value.copy(P); u.uB.value.copy(P); u.uT.value = tiempo; u.uOn.value = onJ; u.uTam.value = alto * 0.05;
      u.uLuz.value.copy(luz).multiplyScalar(0.8);
    }
    return { cambio, caida: P };
  }

  return { grupo, ocultos, actualizar, cordeles, clipAgua, puntales, andamioTubos };
}
