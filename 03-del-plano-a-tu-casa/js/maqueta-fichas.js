/* Aquareforma — Propuesta 3 · las fichas en la maqueta (módulo ES que importa js/maqueta.js)

   Cada ficha tiene su plano de cámara (SHOTS: giro y elevación en grados, radio que se encaja en pantalla,
   objetivo y fov) y, según el trabajo, una de estas vistas:
   - corte: la casa se corta a una altura y se ve la estancia con su sección (cocina; baño con el plato de
     ducha a ras de suelo; pladur, con la estructura metálica a la vista porque una placa se aparta);
   - rayos X (instalaciones): los muros se «desconstruyen» de arriba abajo hasta quedar en plano y dentro se
     dibujan, como con la plumilla, el agua fría y caliente, los desagües, la electricidad y el clima;
   - despiece: una muestra de las capas del trabajo que se separan, cada una con el nombre que le da la ficha
     (suelos, terraza, fachada, jardín). Sin grosores ni cifras.
   La piscina no necesita nada más: su plano mira al sol de la tarde y recoge el destello en el agua (el giro
   lo calcula maqueta.js con la dirección del sol).

   Todo el código es propio. */
import * as THREE from 'three';
import { conMundo, conAtributosCaja, DESPUES, GLSL_MARCO } from './maqueta-materiales.js';

const V3 = THREE.Vector3;
const sat = (x) => Math.min(1, Math.max(0, x));
const suave = (x) => { x = sat(x); return x * x * (3 - 2 * x); };
const salida = (x) => 1 - Math.pow(1 - sat(x), 3);

/* d: { M (materiales), clip, clipMuro, L1, L2, PT, movil } */
export function crearFichas(d) {
  const { M, L1, L2 } = d;
  const T = M.texturas;
  const grupo = new THREE.Group();
  const etiquetas = [];   // { ficha, pos: Vector3, texto, el }
  const std = (o, planos = [d.clip]) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.85, metalness: 0, clippingPlanes: planos, clipShadows: true }, o));
  // Material con una textura CC0 del juego de maqueta-materiales (proyección por el eje de la normal)
  const conTextura = (ranura, escala, o, tinte = '1.0') => {
    const m = std(o);
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uTX: ranura.col });
      conMundo(sh);
      sh.fragmentShader = 'uniform sampler2D uTX;\n' + GLSL_MARCO + sh.fragmentShader;
      DESPUES(sh, '#include <map_fragment>', `{ vec2 aqfUv; vec3 aqfT, aqfB; marcoEje(vAqfP / ${escala.toFixed(2)}, normalize(vAqfN), aqfUv, aqfT, aqfB);
    diffuseColor.rgb *= texture(uTX, aqfUv).rgb * ${tinte}; }`);
    };
    return m;
  };
  const MAT = {
    hormigon: conTextura(T.hormigon, 2.71, { color: '#ffffff', roughness: 0.92 }, '1.05'),
    mortero: conTextura(T.revoco, 1.1, { color: '#cbc5b8', roughness: 0.95 }),
    lamina: std({ color: '#26292b', roughness: 0.5 }),
    ladrillo: conTextura(T.ladrillo, 1.1, { color: '#ffffff', roughness: 0.9 }, 'vec3(1.06, 0.97, 0.9)'),
    tierra: conTextura(T.tierra, 1.3, { color: '#ffffff', roughness: 0.97 }, '1.35'),
    grava: conTextura(T.talud, 0.6, { color: '#c9c2b4', roughness: 0.95 }, '0.9')
  };
  // Capas que se separan: cada caja con los atributos de caja que piden los materiales de la casa
  const caja = (mat, min, max, orden = 0) => {
    const g = new THREE.BoxGeometry(max[0] - min[0], max[1] - min[1], max[2] - min[2]).translate((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
    const me = new THREE.Mesh(conAtributosCaja(g.toNonIndexed(), { min, max }, orden), mat);
    me.castShadow = true; me.receiveShadow = true;
    return me;
  };

  /* ───────── Despieces ─────────
     eje: hacia dónde se separan las capas (y: hacia arriba; x: hacia fuera de la fachada, con sentido −1 en la
     oeste, la que da el sol de la tarde). La primera capa es la de abajo (o la de dentro). La muestra entera se
     levanta (o sale) y las capas se abren. */
  const DESPIECES = {
    suelos: { o: [-5.6, 0, -1.4], lado: 1.2, eje: 'y', base: 0, capas: [['Solera', 'hormigon', 0.15], ['Nivelación', 'mortero', 0.05], ['Solado', 'suelo', 0.025]] },
    terraza: { o: [0.6, 0, -0.45], lado: 1.2, eje: 'y', base: L1, capas: [['Pendiente', 'mortero', 0.07, true], ['Lámina', 'lamina', 0.02], ['Solado', 'solado', 0.025]] },
    fachada: { o: [-9.0, 5.0, -5.9], lado: 1.2, eje: 'x', sentido: -1, base: -9.0, capas: [['Cerramiento', 'ladrillo', 0.12], ['Enfoscado', 'mortero', 0.025], ['Revoco', 'revoco', 0.02]] },
    jardin: { o: [7.2, 0, 4.6], lado: 1.2, eje: 'y', base: -0.16, capas: [['Nivelación', 'tierra', 0.08], ['Base', 'grava', 0.05], ['Césped artificial', 'cesped', 0.035]] }
  };
  const despieces = {};
  for (const id in DESPIECES) {
    const D = DESPIECES[id], g = new THREE.Group(), capas = [], h = D.lado / 2, sg = D.sentido || 1;
    let a = D.base;   // cara de abajo (o de dentro) de la capa siguiente
    D.capas.forEach(([nombre, mat, grosor, cuna], i) => {
      const x0 = sg > 0 ? a : a - grosor, x1 = sg > 0 ? a + grosor : a;
      const min = D.eje === 'y' ? [D.o[0] - h, a, D.o[2] - h] : [x0, D.o[1] - h, D.o[2] - h];
      const max = D.eje === 'y' ? [D.o[0] + h, a + grosor, D.o[2] + h] : [x1, D.o[1] + h, D.o[2] + h];
      const m = mat === 'solado' ? M.solado : mat === 'suelo' ? M.suelo : mat === 'revoco' ? M.muro : mat === 'cesped' ? M.cesped : MAT[mat];
      const me = caja(m, min, max, 1);
      if (cuna) {   // la pendiente: la cara de arriba baja hacia un lado (hacia el sumidero)
        const p = me.geometry.attributes.position;
        for (let k = 0; k < p.count; k++) if (p.getY(k) > a + grosor * 0.5 && p.getX(k) < D.o[0]) p.setY(k, a + grosor * 0.35);
        me.geometry.computeVertexNormals();
      }
      a += D.eje === 'y' ? grosor : sg * grosor;
      g.add(me); capas.push(me);
      // rótulo: a la derecha de la capa (suelos) o en su canto, escalonado (fachada)
      const pos = D.eje === 'y' ? new V3(D.o[0] + h + 0.08, (min[1] + max[1]) / 2, D.o[2] + h * 0.3) : new V3((min[0] + max[0]) / 2, D.o[1] + h * 0.55 - i * 0.3, D.o[2] + h + 0.03);
      etiquetas.push({ ficha: id, pos, base: pos.clone(), capa: i, texto: nombre });
    });
    g.visible = false;
    grupo.add(g);
    despieces[id] = { g, capas, D };
  }

  /* ───────── Instalaciones (rayos X): tubos que se dibujan solos a lo largo de su recorrido ───────── */
  const H = 0.12, Y1 = L1;   // suelo terminado de la planta baja y de la primera
  // Recorridos (puntos de paso); los codos se redondean con puntos a 6 cm de cada esquina
  const R = {
    fria: [[[5.2, -0.35, 0.9], [2.55, -0.35, 0.9], [2.55, 0.25, 0.9], [2.55, 0.25, -6.5], [-2.45, 0.25, -6.5], [-2.45, Y1 + 0.25, -6.5], [-3.3, Y1 + 0.25, -6.5], [-3.3, Y1 + 1.1, -6.6]],
      [[1.0, 0.25, -6.5], [1.0, 0.75, -6.6]], [[-2.45, Y1 + 0.25, -5.0], [-2.45, Y1 + 0.6, -5.0]], [[-2.45, Y1 + 0.25, -6.5], [-2.45, Y1 + 0.25, -4.25], [-3.56, Y1 + 0.25, -4.25]]],
    caliente: [[[-3.62, 1.1, -6.55], [-3.62, 0.32, -6.55], [0.9, 0.32, -6.55], [0.9, 0.75, -6.62]], [[-3.62, 0.32, -6.55], [-2.55, 0.32, -6.55], [-2.55, Y1 + 0.32, -6.55], [-3.15, Y1 + 0.32, -6.55], [-3.15, Y1 + 1.1, -6.62]],
      [[-2.55, Y1 + 0.32, -6.55], [-2.55, Y1 + 0.32, -5.1], [-2.5, Y1 + 0.6, -5.1]]],
    desague: [[[-3.1, Y1 + 0.01, -6.27], [-3.1, Y1 - 0.12, -6.27], [-2.35, Y1 - 0.12, -6.27], [-2.35, Y1 - 0.12, -6.68]], [[-3.56, Y1 + 0.05, -4.3], [-3.56, Y1 - 0.12, -4.3], [-2.35, Y1 - 0.12, -4.3], [-2.35, Y1 - 0.12, -6.68]],
      [[-2.35, Y1 + 0.3, -6.68], [-2.35, -0.45, -6.68], [-2.35, -0.45, -8.0]], [[1.0, 0.7, -6.58], [1.0, 0.05, -6.58], [-2.35, 0.05, -6.58]]],
    luz: [[[-4.2, 1.55, 0.32], [-4.2, 2.75, 0.32], [-4.2, 2.75, -6.55], [1.9, 2.75, -6.55], [1.9, 1.15, -6.62]], [[-4.2, 2.75, -2.5], [-8.6, 2.75, -2.5], [-8.6, 0.35, -2.5]],
      [[-4.2, 2.75, -6.55], [-4.2, Y1 + 2.6, -6.55], [-8.6, Y1 + 2.6, -6.55], [-8.6, Y1 + 0.35, -6.55]], [[-0.3, 2.75, -2.3], [-0.3, 3.15, -2.3]], [[-6.6, 2.75, -2.5], [-6.6, 3.15, -2.5]]],
    clima: [[[-6.6, 2.5, -6.62], [-6.6, 2.85, -6.62], [-5.55, 2.85, -6.62], [-5.55, Y1 + 2.85, -6.62], [-5.55, PTo(d), -6.62], [-5.4, PTo(d) + 0.15, -5.85]],
      [[-7.0, Y1 + 2.35, -6.62], [-7.0, Y1 + 2.7, -6.62], [-4.3, Y1 + 2.7, -6.62], [-4.3, PTo(d), -6.62], [-4.2, PTo(d) + 0.15, -5.85]]]
  };
  function PTo(dd) { return dd.PT + 0.05; }
  const COLOR = { fria: '#3d8fe0', caliente: '#e0533d', desague: '#9aa2a6', luz: '#f2c230', clima: '#c98a55' };
  const RADIO = { fria: 0.032, caliente: 0.032, desague: 0.055, luz: 0.02, clima: 0.024 };
  const uK = { uK: { value: 0 } };
  const tubos = [], curvas = [];   // curvas: { curva, color } para la punta que dibuja cada tubo
  for (const tipo in R) {
    const geos = R[tipo].map((pts) => {
      const p = [];
      pts.forEach((q, i) => {
        const v = new V3(...q);
        if (i > 0 && i < pts.length - 1) {   // codo: dos puntos cerca de la esquina
          const a = new V3(...pts[i - 1]), b = new V3(...pts[i + 1]);
          p.push(v.clone().add(a.sub(v).setLength(Math.min(0.06, a.length() / 2))), v.clone().add(b.sub(v).setLength(Math.min(0.06, b.length() / 2))));
        } else p.push(v);
      });
      const curva = new THREE.CatmullRomCurve3(p, false, 'centripetal');
      curvas.push({ curva, color: new THREE.Color(COLOR[tipo]) });
      const n = Math.max(8, Math.round(curva.getLength() * 6));
      return new THREE.TubeGeometry(curva, n, RADIO[tipo], 6, false);
    });
    const mat = std({ color: COLOR[tipo], emissive: COLOR[tipo], emissiveIntensity: 0.55, roughness: 0.45, metalness: tipo === 'clima' ? 0.6 : 0.1 }, [d.clip]);
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uK);
      sh.vertexShader = 'varying float vAqfU;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vAqfU = uv.x;');
      sh.fragmentShader = 'uniform float uK;\nvarying float vAqfU;\n' + sh.fragmentShader;
      DESPUES(sh, '#include <clipping_planes_fragment>', '  if (vAqfU > uK) discard;');
    };
    geos.forEach((g) => { const me = new THREE.Mesh(g, mat); me.castShadow = false; me.receiveShadow = true; tubos.push(me); });
  }
  // Aparatos: termo, cuadro eléctrico y los dos split interiores (blancos), con sus nombres de la ficha
  const blanco = std({ color: '#f1f1ee', roughness: 0.4 }, [d.clip]);
  const termo = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.8, 20).translate(-3.62, 1.45, -6.5), blanco);
  const cuadro = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.09).translate(-4.2, 1.6, 0.3), std({ color: '#d9dadb', roughness: 0.5 }, [d.clip]));
  const split1 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.28, 0.2).translate(-6.6, 2.4, -6.62), blanco);
  const split2 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.28, 0.2).translate(-7.0, Y1 + 2.25, -6.62), blanco);
  /* Puntas: mientras se dibujan, cada tubo lleva en su extremo un punto de luz (la plumilla del plano, del
     color de su instalación): blanco en el centro y halo; en píxeles, aditivo, sin niebla */
  const puntasPos = new Float32Array(curvas.length * 3), puntasCol = new Float32Array(curvas.length * 3);
  curvas.forEach((c, i) => c.color.toArray(puntasCol, i * 3));
  const gPuntas = new THREE.BufferGeometry();
  gPuntas.setAttribute('position', new THREE.BufferAttribute(puntasPos, 3));
  gPuntas.setAttribute('color', new THREE.BufferAttribute(puntasCol, 3));
  const uPunta = { uTam: { value: 18 }, uA: { value: 0 } };
  const puntas = new THREE.Points(gPuntas, new THREE.ShaderMaterial({
    uniforms: uPunta, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
    vertexShader: `uniform float uTam; attribute vec3 color; varying vec3 vCol;
      void main() { vCol = color; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = uTam; }`,
    fragmentShader: `uniform float uA; varying vec3 vCol;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        if (r > 1.0) discard;
        float nucleo = exp(-r * r * 40.0), halo = exp(-r * r * 6.0) * (1.0 - r);
        gl_FragColor = vec4((vec3(1.0) * nucleo * 3.0 + vCol * halo * 1.6) * uA, 1.0);
      }`
  }));
  puntas.frustumCulled = false; puntas.renderOrder = 3;
  const instal = new THREE.Group();
  for (const me of [...tubos, termo, cuadro, split1, split2]) { me.castShadow = me.castShadow !== false && !tubos.includes(me); instal.add(me); }
  instal.add(puntas);
  instal.visible = false;
  grupo.add(instal);
  etiquetas.push({ ficha: 'instalaciones', pos: new V3(-3.62, 1.95, -6.5), texto: 'Termo' });
  etiquetas.push({ ficha: 'instalaciones', pos: new V3(-4.2, 1.95, 0.3), texto: 'Cuadro eléctrico' });
  etiquetas.push({ ficha: 'instalaciones', pos: new V3(-7.0, Y1 + 2.55, -6.62), texto: 'Split' });
  etiquetas.push({ ficha: 'instalaciones', pos: new V3(-2.45, 2.55, -6.55), texto: 'Agua y desagües' });

  // Rótulos de los cortes (con las palabras de la ficha)
  etiquetas.push({ ficha: 'bano', pos: new V3(-3.1, L1 + 0.05, -6.27), texto: 'Plato extraplano' });
  etiquetas.push({ ficha: 'bano', pos: new V3(-3.88, L1 + 1.5, -6.35), texto: 'Alicatado' });   // en la ducha (el lavabo y su espejo, en el mismo tabique)
  etiquetas.push({ ficha: 'pladur', pos: new V3(-4.25, L1 + 1.2, -6.0), texto: 'Estructura metálica' });
  etiquetas.push({ ficha: 'pladur', pos: new V3(-4.13, L1 + 1.5, -6.15), texto: 'Placa de pladur', placa: true });
  for (const e of etiquetas) if (!e.base) e.base = e.pos.clone();

  /* ───────── Actualización ─────────
     k: { [id]: 0..1 } transición de cada ficha (maqueta.js la suaviza). Devuelve si algo cambió. */
  let rayosVis = false;
  function actualizar(k, { placa }) {
    let cambio = false;
    for (const id in despieces) {
      const { g, capas, D } = despieces[id], kk = k[id] || 0;
      const on = kk > 0.001;
      if (g.visible !== on) { g.visible = on; cambio = true; }
      if (!on) continue;
      const sube = salida(kk) * (D.eje === 'y' ? 0.35 : 0.3), abre = salida((kk - 0.15) / 0.85), sg = D.sentido || 1;
      capas.forEach((me, i) => {
        const off = sube + abre * i * (D.eje === 'y' ? 0.22 : 0.26);
        if (D.eje === 'y') me.position.y = off; else me.position.x = sg * off;
      });
      for (const e of etiquetas) if (e.ficha === id) {
        e.pos.copy(e.base);
        const off = sube + abre * e.capa * (D.eje === 'y' ? 0.22 : 0.26);
        if (D.eje === 'y') e.pos.y += off; else e.pos.x += sg * off;
      }
      cambio = true;
    }
    const kr = k.instalaciones || 0;
    if (rayosVis !== kr > 0.001) { rayosVis = kr > 0.001; instal.visible = rayosVis; cambio = true; }
    uK.uK.value = suave((kr - 0.35) / 0.65) * 1.001;
    const kd = uK.uK.value;
    uPunta.uA.value = kd > 0.002 && kd < 0.995 ? Math.min(1, Math.min(kd, 1 - kd) * 12) : 0;
    puntas.visible = uPunta.uA.value > 0;
    if (puntas.visible) {
      curvas.forEach((c, i) => c.curva.getPointAt(Math.min(1, kd)).toArray(puntasPos, i * 3));
      gPuntas.attributes.position.needsUpdate = true;
    }
    // la placa del dormitorio se separa del tabique y se corre a un lado: se ve la estructura metálica
    if (placa) {
      const kp = k.pladur || 0;
      placa.position.set(-0.14 * salida(kp / 0.35), 0, 1.25 * suave((kp - 0.3) / 0.7));
      for (const e of etiquetas) if (e.placa) e.pos.copy(e.base).add(placa.position);
    }
    return cambio;
  }
  const alfaEtiqueta = (e, k) => {
    const kk = k[e.ficha] || 0;
    return e.ficha === 'instalaciones' ? suave((kk - 0.75) / 0.25) : suave((kk - 0.55) / 0.35);
  };
  // tamaño de la punta en píxeles del búfer (lo da maqueta.js con el alto del lienzo)
  const tamPunta = (alto) => { uPunta.uTam.value = Math.max(10, alto * 0.022); };
  return { grupo, etiquetas, actualizar, alfaEtiqueta, tamPunta, ocultos: [instal, ...Object.values(despieces).map((x) => x.g)] };
}

/* Planos de cámara de las fichas: th (giro, grados, convenio de maqueta.js: la cámara en
   (sin th · cos ph, sin ph, cos th · cos ph) desde el objetivo), ph (elevación), R (radio encajado), objetivo,
   fov, si la hay, la altura del corte (m) y, si hace falta, dónde se cierra la calima (niebla: m más allá del
   objetivo; 62 si no se dice: con el olivar y el campo alrededor ya no hace falta cerrarla tanto). La piscina
   toma th y ph del sol en maqueta.js. */
export const SHOTS = {
  cocina: { th: -40, ph: 56, R: 4.5, tgt: [-0.3, 0.6, -4.0], fov: 30, corte: 2.4 },
  bano: { th: 62, ph: 58, R: 2.3, tgt: [-3.1, 3.9, -5.3], fov: 30, corte: 4.95, niebla: 40 },
  suelos: { th: -22, ph: 42, R: 1.9, tgt: [-5.6, 0.6, -1.4], fov: 30, corte: 1.1 },   // corte de planta (1,1 m): la estancia al sol
  fachada: { th: -40, ph: 12, R: 1.9, tgt: [-9.55, 5.0, -5.9], fov: 30 },
  terraza: { th: 30, ph: 30, R: 2.1, tgt: [0.6, 4.05, -0.45], fov: 30 },
  instalaciones: { th: 30, ph: 23, R: 6.8, tgt: [-2.6, 3.0, -3.4], fov: 30, rayos: true },
  pladur: { th: -40, ph: 36, R: 2.1, tgt: [-4.3, 4.75, -5.5], fov: 30, corte: 5.9, niebla: 40 },
  piscina: { th: 103, ph: 21, R: 3.9, tgt: [-1.9, -0.2, 4.6], fov: 30, sol: true, dth: -5, dph: 1.5 },   // con la calima de siempre (62 m): a contraluz, al oeste se ve el campo abierto
  jardin: { th: -24, ph: 26, R: 2.2, tgt: [7.2, 0.5, 4.6], fov: 30 }
};
