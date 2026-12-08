/* Aquareforma — Propuesta 3 · el paisaje de la maqueta (módulo ES que importa js/maqueta.js)

   - Olivos y cipreses de la parcela generados aquí: tronco acanalado y retorcido (tubos con corteza CC0),
     brazos y ramas, y tarjetas de hojas. El racimo del olivo se compone en un lienzo con hojas del atlas CC0
     LeafSet013 (teñidas de verde gris, un cuarto con el envés plateado); el ciprés usa las ramillas del atlas
     CC0 LeafSet019 sobre un huso oscuro. Normal de copa (elipsoide) mezclada con la de la tarjeta, oclusión
     por profundidad en la copa, algo de luz que atraviesa la hoja a contraluz y viento suave.
   - Fuera de la parcela: un relieve suave (la ladera sube hacia el norte), un olivar en marco real de 7 m
     repartido en bancales de 28 m con barbecho entre medias, un camino de tierra, matas de pasto seco y
     piedras de caliza. Los olivos de fuera no entran en el mapa de sombras: su sombra es un calco que sigue
     al sol. Todo crece cuando pasa el frente del mundo (uRev, el mismo del terreno).
   - Jardín: lavanda (dibujada aquí, sin atlas) y una buganvilla sobre la tapia de levante.

   Texturas de follaje con mipmaps propios: el color se extiende a los píxeles transparentes (sin halo oscuro)
   y cada nivel reescala su alfa para conservar la cobertura del recorte (alphaTest 0,5), así las copas
   lejanas no se deshojan. Idea de I. Castaño («Computing Alpha Mipmaps», 2010); implementación propia.
   Todo el código es propio; texturas y atlas CC0 de assets/3d (ver CREDITOS.md). */
import * as THREE from 'three';
import * as N from 'aqf3d';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { conMundo } from './maqueta-materiales.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const sm = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const TAU = Math.PI * 2;

/* ───────── Azar: hash «lowbias32» de Chris Wellons (dominio público), el mismo aqfHash del núcleo ───────── */
const h32 = (x) => { x >>>= 0; x ^= x >>> 16; x = Math.imul(x, 0x7feb352d); x ^= x >>> 15; x = Math.imul(x, 0x846ca68b); x ^= x >>> 16; return x >>> 0; };
const hCelda = (i, j) => h32((i >>> 0) ^ h32((j + 0x9e3779b9) >>> 0));   // = aqfHash(uvec2(ivec2(i, j)))
const u01 = (h) => (h >>> 8) / 16777216;                                    // = aqfU01
function azarDe(semilla) { const b = h32(semilla + 0x51ed27); let i = 0; return () => u01(h32(b ^ Math.imul(++i, 0x9e3779b9))); }
// Ruido de valor (retícula con ese azar, interpolación quíntica), en [0, 1]
function ruido(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), q = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const ux = q(x - ix), uz = q(z - iz);
  const a = u01(hCelda(ix, iz)), b = u01(hCelda(ix + 1, iz)), c = u01(hCelda(ix, iz + 1)), d = u01(hCelda(ix + 1, iz + 1));
  return a + (b - a) * ux + (c - a + (a - b - c + d) * ux) * uz;
}
// Distancia con signo al rectángulo de la parcela (26 × 18 m)
export const sdParcela = (x, z) => { const qx = Math.abs(x) - 13, qz = Math.abs(z) - 9; return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0); };

/* ───────── El campo: relieve, camino y bancales ───────── */
const MARCO = 7, BANCAL = 4;   // olivar en marco real de 7 × 7 m; bancales de 4 × 4 olivos (28 m)
const caminoZ = (x) => 13.6 + 1.2 * Math.sin(x * 0.045 + 0.6);
const enCamino = (x, z, m = 0) => Math.abs(z - caminoZ(x)) < 1.7 + m;
const tipoBancal = (bx, bz) => u01(hCelda(bx + 1000, bz - 1000));   // < 0,3: barbecho
/** Altura del terreno (m): 0 en la parcela; fuera, la ladera (sube hacia el norte, baja hacia el sur) y
    ondulaciones que crecen con la distancia. */
export function altura(x, z) {
  const d = sdParcela(x, z);
  if (d <= 1.5) return 0;
  const ladera = 8.5 * Math.tanh(-z / 110);
  const ond = 3.4 * (ruido(x / 46 + 3.1, z / 46 - 1.7) - 0.5) + 1.1 * (ruido(x / 17 - 7.3, z / 17 + 2.2) - 0.5);
  return sm(1.5, 16, d) * (ladera + ond * sm(3, 30, d));
}
const pendiente = (x, z) => [(altura(x + 0.25, z) - altura(x - 0.25, z)) / 0.5, (altura(x, z + 0.25) - altura(x, z - 0.25)) / 0.5];

/** GLSL del campo para el sombreado del terreno (maqueta.js): el camino y el tipo de bancal, con el mismo
    azar que el reparto de los olivos (necesita N.glsl('hash')). */
export const GLSL_CAMPO = `
  float caminoD(vec2 p) { return abs(p.y - (13.6 + 1.2 * sin(p.x * 0.045 + 0.6))); }
  float bancalOlivar(vec2 p) { return step(0.3, aqfU01(aqfHash(uvec2(ivec2(floor(p / ${(MARCO * BANCAL).toFixed(1)})) + ivec2(1000, -1000))))); }`;

/** Malla del terreno: el interior de la parcela (llano, con el hueco del vaso) y anillos alrededor que
    siguen la parcela (rectángulos con esquinas redondeadas, cada vez más separados) hasta 2,4 km. */
export function geometriaTerreno(hueco) {
  const [CX0, CX1, CZ0, CZ1] = hueco;
  const s = new THREE.Shape();
  s.moveTo(-13, -9); s.lineTo(13, -9); s.lineTo(13, 9); s.lineTo(-13, 9); s.closePath();
  const h = new THREE.Path(); h.moveTo(CX0, -CZ0); h.lineTo(CX0, -CZ1); h.lineTo(CX1, -CZ1); h.lineTo(CX1, -CZ0); h.closePath();
  s.holes.push(h);
  const dentro = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
  dentro.deleteAttribute('uv');
  const C = [], nC = 8;
  const esquina = (x, z, a0) => { for (let i = 0; i < nC; i++) { const a = a0 + (i / nC) * Math.PI / 2; C.push([x, z, Math.cos(a), Math.sin(a)]); } };
  for (let i = 0; i < 26; i++) C.push([-13 + i, -9, 0, -1]);
  esquina(13, -9, -Math.PI / 2);
  for (let i = 0; i < 18; i++) C.push([13, -9 + i, 1, 0]);
  esquina(13, 9, 0);
  for (let i = 0; i < 26; i++) C.push([13 - i, 9, 0, 1]);
  esquina(-13, 9, Math.PI / 2);
  for (let i = 0; i < 18; i++) C.push([-13, 9 - i, -1, 0]);
  esquina(-13, -9, Math.PI);
  const D = [0, 0.5, 1.1, 1.8, 2.6, 3.5, 4.6, 5.9, 7.4, 9.2, 11.3, 13.8, 16.8, 20.3, 24.5, 29.5, 35.5, 42.6, 51, 61, 73, 87, 104,
    125, 150, 180, 220, 270, 340, 430, 550, 720, 950, 1300, 1800, 2400];
  const n = C.length, pos = [], idx = [];
  for (const d of D) for (const [x, z, nx, nz] of C) { const X = x + nx * d, Z = z + nz * d; pos.push(X, altura(X, Z), Z); }
  for (let k = 0; k < D.length - 1; k++) for (let i = 0; i < n; i++) {
    const a = k * n + i, b = k * n + (i + 1) % n, c = a + n, e = b + n;
    idx.push(a, b, c, b, e, c);   // (el contorno va en el sentido de las agujas visto desde arriba: caras hacia arriba)
  }
  const anillos = new THREE.BufferGeometry();
  anillos.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  anillos.setIndex(idx);
  anillos.computeVertexNormals();
  return mergeGeometries([dentro, anillos], false);
}

/* ───────── Lienzos: hojas teñidas y texturas de follaje con mipmaps que conservan la cobertura ───────── */
// (con willReadFrequently desde el primer getContext: se leen con getImageData)
const lienzo = (w, h) => { const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }); cv.getContext('2d', { willReadFrequently: true }); return cv; };
function imagen(rel) {
  return new Promise((ok, mal) => { const im = new Image(); im.decoding = 'async'; im.onload = () => ok(im); im.onerror = () => mal(new Error(rel)); im.src = N.rutaRecurso(rel); });
}
/** Recorta del atlas cada caja [x0, y0, x1, y1] y la tiñe con cada color (sRGB 0-255) conservando el detalle
    (venas, manchas) por la luminancia relativa. Devuelve sprites[tinte][hoja]. */
function tenir(atlas, cajas, tintes, { contraste = 0.45 } = {}) {
  return tintes.map((t) => cajas.map(([x0, y0, x1, y1]) => {
    const w = x1 - x0, h = y1 - y0, cv = lienzo(w, h), c = cv.getContext('2d');
    c.drawImage(atlas, x0, y0, w, h, 0, 0, w, h);
    const im = c.getImageData(0, 0, w, h), d = im.data;
    let s = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n++; }
    const media = n ? s / n : 128;
    for (let i = 0; i < d.length; i += 4) {
      const l = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / media, k = clamp(1 - contraste + contraste * l, 0.35, 1.45);
      d[i] = clamp(t[0] * k, 0, 255); d[i + 1] = clamp(t[1] * k, 0, 255); d[i + 2] = clamp(t[2] * k, 0, 255);
    }
    c.putImageData(im, 0, 0);
    return cv;
  }));
}
// Dibuja un sprite vertical (tallo abajo, punta arriba) con el tallo en (x, y), girado hacia ang (0: arriba)
function hoja(c, spr, x, y, ang, largo, ancho = 1) {
  const w = largo * (spr.width / spr.height) * ancho;
  c.save(); c.translate(x, y); c.rotate(ang); c.drawImage(spr, -w / 2, -largo, w, largo); c.restore();
}
// Dibuja un sprite horizontal (base a la izquierda) desde (x, y) hacia ang (radianes, convenio del lienzo)
function brizna(c, spr, x, y, ang, largo, ancho = 1) {
  const h = largo * (spr.height / spr.width) * ancho;
  c.save(); c.translate(x, y); c.rotate(ang); c.drawImage(spr, 0, -h / 2, largo, h); c.restore();
}
const bezier = (b, q, p, t) => [(1 - t) * (1 - t) * b[0] + 2 * (1 - t) * t * q[0] + t * t * p[0], (1 - t) * (1 - t) * b[1] + 2 * (1 - t) * t * q[1] + t * t * p[1]];
const tangente = (b, q, p, t) => [2 * (1 - t) * (q[0] - b[0]) + 2 * t * (p[0] - q[0]), 2 * (1 - t) * (q[1] - b[1]) + 2 * t * (p[1] - q[1])];

/** Lienzo → DataTexture sRGB con mipmaps propios. Volteo vertical: la fila de abajo del lienzo es v = 0
    (las plantas se dibujan de pie). */
function texturaFollaje(cv, aniso) {
  const w = cv.width, h = cv.height, src = cv.getContext('2d').getImageData(0, 0, w, h).data;
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) d.set(src.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  extenderColor(d, w, h);
  const cubre = (a, s) => { let n = 0; for (let i = 3; i < a.length; i += 4) if (a[i] * s >= 127.5) n++; return n / (a.length / 4); };
  const c0 = cubre(d, 1), mips = [{ data: d, width: w, height: h }];
  let cur = d, cw = w, ch = h;
  while (cw > 1 || ch > 1) {
    const nw = Math.max(1, cw >> 1), nh = Math.max(1, ch >> 1), nd = new Uint8Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      let r = 0, g = 0, b = 0, a = 0, r2 = 0, g2 = 0, b2 = 0;
      for (let k = 0; k < 4; k++) {
        const i = ((Math.min(ch - 1, y * 2 + (k >> 1))) * cw + Math.min(cw - 1, x * 2 + (k & 1))) * 4, al = cur[i + 3];
        r += cur[i] * al; g += cur[i + 1] * al; b += cur[i + 2] * al; a += al; r2 += cur[i]; g2 += cur[i + 1]; b2 += cur[i + 2];
      }
      const o = (y * nw + x) * 4;
      if (a > 0) { nd[o] = r / a; nd[o + 1] = g / a; nd[o + 2] = b / a; } else { nd[o] = r2 / 4; nd[o + 1] = g2 / 4; nd[o + 2] = b2 / 4; }
      nd[o + 3] = a / 4;
    }
    // escala del alfa de este nivel que deja la misma fracción por encima del umbral (búsqueda binaria)
    let lo = 0.5, hi = 12;
    for (let it = 0; it < 14; it++) { const m = (lo + hi) / 2; if (cubre(nd, m) < c0) lo = m; else hi = m; }
    const s = (lo + hi) / 2, out = nd.slice();
    for (let i = 3; i < out.length; i += 4) out[i] = Math.min(255, out[i] * s);
    mips.push({ data: out, width: nw, height: nh });
    cur = nd; cw = nw; ch = nh;
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  Object.assign(t, { mipmaps: mips, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    colorSpace: THREE.SRGBColorSpace, anisotropy: aniso, flipY: false, needsUpdate: true });
  return t;
}
// El color de lo opaco se extiende a lo transparente (seis pasadas de vecinos; lo que quede, el color medio)
function extenderColor(d, w, h) {
  const lleno = new Uint8Array(w * h);
  let sr = 0, sg = 0, sb = 0, n = 0;
  for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] > 0) { lleno[i] = 1; sr += d[i * 4]; sg += d[i * 4 + 1]; sb += d[i * 4 + 2]; n++; }
  for (let paso = 0; paso < 6; paso++) {
    const nuevos = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (lleno[i]) continue;
      let r = 0, g = 0, b = 0, k = 0;
      const mira = (j) => { if (lleno[j]) { r += d[j * 4]; g += d[j * 4 + 1]; b += d[j * 4 + 2]; k++; } };
      if (x > 0) mira(i - 1); if (x < w - 1) mira(i + 1); if (y > 0) mira(i - w); if (y < h - 1) mira(i + w);
      if (k) nuevos.push(i, r / k, g / k, b / k);
    }
    if (!nuevos.length) break;
    for (let k = 0; k < nuevos.length; k += 4) { const i = nuevos[k] * 4; d[i] = nuevos[k + 1]; d[i + 1] = nuevos[k + 2]; d[i + 2] = nuevos[k + 3]; lleno[nuevos[k]] = 1; }
  }
  if (n) for (let i = 0; i < w * h; i++) if (!lleno[i]) { d[i * 4] = sr / n; d[i * 4 + 1] = sg / n; d[i * 4 + 2] = sb / n; }
}

// Cajas (px) de las piezas de cada atlas CC0
const HOJAS_OLIVO = [[93, 39, 137, 206], [165, 23, 215, 222], [253, 27, 303, 223], [349, 26, 398, 217]];
const HOJAS_BUG = [[53, 18, 177, 251], [188, 19, 320, 255], [327, 28, 467, 242], [61, 268, 184, 493], [209, 274, 324, 492], [342, 278, 464, 490]];
const BRIZNAS = [[21, 30, 497, 71], [27, 80, 483, 154], [49, 176, 441, 235], [17, 250, 497, 294], [33, 319, 472, 362], [11, 378, 499, 410], [52, 459, 477, 487]];
// Ramillas del ciprés (px del lienzo, base a la izquierda): [x0, y0, x1, y1]
const RAMILLAS = [[143, 30, 367, 141], [36, 157, 462, 314], [18, 325, 479, 501]];

/** Racimos de olivo: 4 celdas de 256 px (0,5 m), cada una una ramita con 40-50 hojas a pares, con la
    base abajo en el centro. Haz verde gris oscuro, algo más claro y envés plateado. */
function lienzoOlivo(atlas) {
  const S = 256, cv = lienzo(512, 512), c = cv.getContext('2d');
  const spr = tenir(atlas, HOJAS_OLIVO, [[84, 98, 62], [110, 121, 82], [170, 176, 156]], { contraste: 0.35 });
  for (let celda = 0; celda < 4; celda++) {
    const ox = (celda % 2) * S, oy = Math.floor(celda / 2) * S, r = azarDe(40 + celda);
    c.save(); c.beginPath(); c.rect(ox + 4, oy + 4, S - 8, S - 8); c.clip();
    const b = [ox + S / 2 + (r() - 0.5) * 20, oy + S - 6], p = [ox + S / 2 + (r() - 0.5) * 90, oy + 30 + r() * 26];
    const ramitas = [[b, [(b[0] + p[0]) / 2 + (r() - 0.5) * 60, (b[1] + p[1]) / 2], p, 3.4]];
    const nL = 3 + (r() < 0.6 ? 1 : 0);
    for (let k = 0; k < nL; k++) {
      const t0 = 0.18 + 0.6 * (k / nL) + 0.08 * r(), m = ramitas[0], b2 = bezier(m[0], m[1], m[2], t0);
      const lado = k % 2 ? 1 : -1, p2 = [clamp(b2[0] + lado * (55 + 45 * r()), ox + 26, ox + S - 26), Math.max(oy + 26, b2[1] - 45 - 55 * r())];
      ramitas.push([b2, [(b2[0] + p2[0]) / 2 + lado * 10, (b2[1] + p2[1]) / 2 + 12], p2, 2]);
    }
    c.lineCap = 'round';
    for (const [b0, q, p0, w] of ramitas) { c.strokeStyle = '#6d665a'; c.lineWidth = w; c.beginPath(); c.moveTo(b0[0], b0[1]); c.quadraticCurveTo(q[0], q[1], p0[0], p0[1]); c.stroke(); }
    const elige = () => { const u = r(); return spr[u < 0.56 ? 0 : u < 0.76 ? 1 : 2][Math.floor(r() * spr[0].length)]; };
    for (const [b0, q, p0] of ramitas) {
      const largo = Math.hypot(p0[0] - b0[0], p0[1] - b0[1]), n = Math.max(3, Math.round(largo / 12));
      for (let i = 1; i <= n; i++) {
        const t = (i / n) * 0.96, pt = bezier(b0, q, p0, t), tg = tangente(b0, q, p0, t), base = Math.atan2(tg[0], -tg[1]);
        for (const lado of [-1, 1]) hoja(c, elige(), pt[0], pt[1], base + lado * (0.45 + 0.7 * r()), 30 + 17 * r(), 0.62);
      }
      const tg = tangente(b0, q, p0, 1);
      hoja(c, elige(), p0[0], p0[1], Math.atan2(tg[0], -tg[1]) + (r() - 0.5) * 0.4, 32, 0.6);
    }
    c.restore();
  }
  return cv;
}
/** Ramillas de ciprés: el atlas tal cual, más oscuro y algo menos saturado (Cupressus sempervirens). */
function lienzoCipres(atlas) {
  const cv = lienzo(512, 512), c = cv.getContext('2d');
  c.drawImage(atlas, 0, 0, 512, 512);
  const im = c.getImageData(0, 0, 512, 512), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    d[i] = (d[i] * 0.75 + l * 0.25) * 0.6; d[i + 1] = (d[i + 1] * 0.75 + l * 0.25) * 0.68; d[i + 2] = (d[i + 2] * 0.75 + l * 0.25) * 0.6;
  }
  c.putImageData(im, 0, 0);
  return cv;
}
/** Buganvilla: 4 celdas de 256 px con una rama, hojas acorazonadas verdes y brácteas fucsia de tres en tres
    (las «flores»), con la florecilla crema en el centro. */
function lienzoBuganvilla(atlas) {
  const S = 256, cv = lienzo(512, 512), c = cv.getContext('2d');
  const verdes = tenir(atlas, HOJAS_BUG, [[66, 104, 44], [86, 122, 56]], { contraste: 0.4 });
  const fucsias = tenir(atlas, HOJAS_BUG, [[192, 34, 118], [212, 58, 138], [168, 28, 98]], { contraste: 0.35 });
  for (let celda = 0; celda < 4; celda++) {
    const ox = (celda % 2) * S, oy = Math.floor(celda / 2) * S, r = azarDe(70 + celda);
    c.save(); c.beginPath(); c.rect(ox + 4, oy + 4, S - 8, S - 8); c.clip();
    const ramas = [];
    for (let k = 0; k < 2; k++) {
      const b = [ox + S / 2 + (k ? 1 : -1) * (12 + 20 * r()), oy + S - 6], p = [ox + S / 2 + (k ? 1 : -1) * (30 + 60 * r()), oy + 28 + r() * 40];
      ramas.push([b, [(b[0] + p[0]) / 2 + (r() - 0.5) * 80, (b[1] + p[1]) / 2], p]);
    }
    c.strokeStyle = '#6a5a3e'; c.lineWidth = 3; c.lineCap = 'round';
    for (const [b, q, p] of ramas) { c.beginPath(); c.moveTo(b[0], b[1]); c.quadraticCurveTo(q[0], q[1], p[0], p[1]); c.stroke(); }
    for (const [b, q, p] of ramas) for (let i = 1; i <= 11; i++) {
      const t = i / 11.5, pt = bezier(b, q, p, t), tg = tangente(b, q, p, t), base = Math.atan2(tg[0], -tg[1]);
      hoja(c, verdes[i % 2][Math.floor(r() * 6)], pt[0], pt[1], base + (i % 2 ? 1 : -1) * (0.7 + 0.5 * r()), 44 + 16 * r(), 0.9);
    }
    const nF = 20 + Math.floor(r() * 6);
    for (let k = 0; k < nF; k++) {
      const [b, q, p] = ramas[k % 2], t = 0.25 + 0.75 * r(), pt = bezier(b, q, p, t);
      const x = clamp(pt[0] + (r() - 0.5) * 110, ox + 26, ox + S - 26), y = clamp(pt[1] + (r() - 0.6) * 80, oy + 26, oy + S - 20), a0 = r() * TAU;
      const spr = fucsias[Math.floor(r() * 3)];
      for (let j = 0; j < 3; j++) hoja(c, spr[Math.floor(r() * 6)], x, y, a0 + j * TAU / 3, 24 + 9 * r(), 0.95);
      c.fillStyle = '#f2e7c4'; c.beginPath(); c.arc(x, y, 1.8, 0, TAU); c.fill();
    }
    c.restore();
  }
  return cv;
}
/** Lavanda: 2 celdas de 256 × 512 px (0,75 × 0,8 m): mata de hojas gris verdosas abajo y tallos con espigas
    de florecillas violetas. Dibujada aquí (sin atlas). */
function lienzoLavanda() {
  const cv = lienzo(512, 512), c = cv.getContext('2d');
  const VIOLETAS = ['#6c5ca6', '#7a68b6', '#8a77c2', '#5c4f96', '#9785c9'];
  for (let celda = 0; celda < 2; celda++) {
    const ox = celda * 256, r = azarDe(90 + celda);
    c.save(); c.beginPath(); c.rect(ox + 4, 4, 248, 504); c.clip();
    c.lineCap = 'round';
    for (let i = 0; i < 90; i++) {   // hojas estrechas, de la base hacia fuera
      const x = ox + 128 + (r() - 0.5) * 120, y = 500 - r() * 30, a = (x - ox - 128) / 70 + (r() - 0.5) * 0.8, l = 26 + 34 * r();
      c.strokeStyle = ['#7d8f6f', '#8e9d80', '#6d7f62', '#a3ae95'][Math.floor(r() * 4)]; c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); c.stroke();
    }
    for (let i = 0; i < 38; i++) {   // tallos con espiga
      const x0 = ox + 128 + (r() - 0.5) * 70, a = (x0 - ox - 128) / 95 + (r() - 0.5) * 0.35, L = 250 + 170 * r();
      const x1 = x0 + Math.sin(a) * L, y1 = 500 - Math.cos(a) * L;
      c.strokeStyle = '#829169'; c.lineWidth = 1.7;
      c.beginPath(); c.moveTo(x0, 500); c.quadraticCurveTo(x0 + Math.sin(a) * L * 0.3, 500 - L * 0.5, x1, y1); c.stroke();
      const lE = 55 + 45 * r();
      for (let k = 0; k < 13; k++) {
        const t = k / 12, x = x1 - Math.sin(a) * lE * t * 0.9, y = y1 + Math.cos(a) * lE * t;
        c.fillStyle = VIOLETAS[Math.floor(r() * VIOLETAS.length)];
        const rad = (3.6 - 1.4 * (1 - t) * (1 - t)) * (0.8 + 0.4 * r());
        for (const lado of [-1, 1]) { c.beginPath(); c.ellipse(x + lado * rad * 0.8, y + (r() - 0.5) * 2, rad, rad * 1.35, a, 0, TAU); c.fill(); }
      }
    }
    c.restore();
  }
  return cv;
}
/** Matas de pasto seco: 2 celdas de 256 × 512 px con briznas del atlas CC0 abiertas en abanico, color paja. */
function lienzoMatas(atlas) {
  const cv = lienzo(512, 512), c = cv.getContext('2d');
  const spr = tenir(atlas, BRIZNAS, [[201, 181, 128], [216, 199, 150], [160, 140, 98], [168, 160, 104]], { contraste: 0.5 });
  for (let celda = 0; celda < 2; celda++) {
    const ox = celda * 256, r = azarDe(110 + celda);
    c.save(); c.beginPath(); c.rect(ox + 4, 4, 248, 504); c.clip();
    for (let i = 0; i < 46; i++) {
      const x = ox + 128 + (r() - 0.5) * 50, a = -Math.PI / 2 + (r() - 0.5) * 1.3, L = 170 + 300 * r() * r();
      brizna(c, spr[Math.floor(r() * 4)][Math.floor(r() * 7)], x, 506, a, Math.min(L, 470), 0.85);
    }
    c.restore();
  }
  return cv;
}

/* ───────── Geometría de los árboles ───────── */
// Tubo a lo largo de una polilínea (marco por transporte paralelo); radio por punto y lóbulos opcionales
// (el tronco acanalado del olivo, que además gira con la altura). UV: u alrededor, v a lo largo (0,6 m).
function tubo(pts, radios, { lados = 6, lobulos = 0, giro = 0, fase = 0 } = {}) {
  const n = pts.length, pos = [], nor = [], uv = [], idx = [];
  const T = pts.map((p, i) => new V3().subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize());
  const Nn = [new V3().crossVectors(T[0], Math.abs(T[0].y) < 0.9 ? new V3(0, 1, 0) : new V3(1, 0, 0)).normalize()];
  for (let i = 1; i < n; i++) {
    const eje = new V3().crossVectors(T[i - 1], T[i]), s = eje.length(), v = Nn[i - 1].clone();
    if (s > 1e-6) v.applyAxisAngle(eje.divideScalar(s), Math.asin(Math.min(1, s)) * (T[i - 1].dot(T[i]) < 0 ? -1 : 1));
    Nn.push(v.sub(T[i].clone().multiplyScalar(v.dot(T[i]))).normalize());
  }
  const vueltas = Math.max(1, Math.round(TAU * radios[0] / 0.5));
  let largo = 0;
  const dir = new V3();
  for (let i = 0; i < n; i++) {
    if (i) largo += pts[i].distanceTo(pts[i - 1]);
    const B = new V3().crossVectors(T[i], Nn[i]);
    for (let j = 0; j <= lados; j++) {
      const a = (j / lados) * TAU;
      const lob = lobulos ? 1 + lobulos * (0.6 * Math.sin(3 * a + giro * largo + fase) + 0.4 * Math.sin(5 * a - 1.7 * giro * largo + 2 * fase)) : 1;
      dir.copy(Nn[i]).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
      const r = radios[i] * lob;
      pos.push(pts[i].x + dir.x * r, pts[i].y + dir.y * r, pts[i].z + dir.z * r);
      nor.push(dir.x, dir.y, dir.z);
      uv.push((j / lados) * vueltas, largo / 0.6);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < lados; j++) { const a = i * (lados + 1) + j, b = a + lados + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  return geo({ position: [pos, 3], normal: [nor, 3], uv: [uv, 2] }, idx);
}
function geo(attrs, idx) {
  const g = new THREE.BufferGeometry();
  for (const k in attrs) g.setAttribute(k, new THREE.Float32BufferAttribute(attrs[k][0], attrs[k][1]));
  if (idx) g.setIndex(idx);
  return g;
}
// Polilínea que avanza en una dirección con desvíos al azar (y una tendencia hacia arriba)
function curva(p0, dir, largo, n, r, curv = 0.3, arriba = 0) {
  const pts = [p0.clone()], d = dir.clone();
  for (let i = 1; i <= n; i++) {
    d.x += (r() - 0.5) * curv; d.z += (r() - 0.5) * curv; d.y += (r() - 0.5) * curv * 0.5 + arriba; d.normalize();
    pts.push(pts[i - 1].clone().addScaledVector(d, largo / n));
  }
  return pts;
}
// Lleva los puntos que se salen de la copa (elipsoide C, R) a su borde, a la fracción lim
function enCopa(pts, C, R, lim) {
  const e = new V3();
  for (let i = 1; i < pts.length; i++) { e.subVectors(pts[i], C).divide(R); const l = e.length(); if (l > lim) pts[i].copy(C).add(e.multiplyScalar(lim / l).multiply(R)); }
}

/** Tarjetas (quads) de follaje. Cada una: base, dirección hacia la punta (arriba), eje lateral, largo, ancho,
    normal de luz, rectángulo UV [u0, u1, v0, v1] (u a lo ancho; v de la base a la punta, o al revés con
    alLargo: u a lo largo, para las ramillas del ciprés) y aHoja = (fase, oclusión, vaivén, tinte). */
class Tarjetas {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.hoja = []; this.idx = []; }
  add(base, arriba, lado, L, W, n, uvr, fase, ao, tinte, alLargo = false) {
    const i0 = this.pos.length / 3;
    const v = [[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 1]];
    for (const [s, t] of v) {
      this.pos.push(base.x + lado.x * W * s + arriba.x * L * t, base.y + lado.y * W * s + arriba.y * L * t, base.z + lado.z * W * s + arriba.z * L * t);
      this.nor.push(n.x, n.y, n.z);
      if (alLargo) this.uv.push(lerp(uvr[0], uvr[1], t), lerp(uvr[2], uvr[3], s + 0.5));
      else this.uv.push(lerp(uvr[0], uvr[1], s + 0.5), lerp(uvr[2], uvr[3], t));
      this.hoja.push(fase, ao, t, tinte);
    }
    this.idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
  }
  geometria() { return geo({ position: [this.pos, 3], normal: [this.nor, 3], uv: [this.uv, 2], aHoja: [this.hoja, 4] }, this.idx); }
}
// Celda c (0..3) de un lienzo de 2 × 2 (base de la celda abajo: v crece hacia arriba), con 3 px de margen
const celda4 = (c, espejo) => {
  const u0 = (c % 2) * 0.5 + 0.006, u1 = u0 + 0.488, v0 = (1 - Math.floor(c / 2)) * 0.5 + 0.006;
  return espejo ? [u1, u0, v0, v0 + 0.488] : [u0, u1, v0, v0 + 0.488];
};

/** Núcleo de copa: elipsoide abollado y oscuro dentro de la copa (fracción k del radio), más claro arriba (color
    de vértice). Entre tarjeta y tarjeta se ve follaje en sombra y no el fondo: la copa se lee llena de lejos. */
function nucleoCopa(C, R, k, detalle, semilla) {
  const ico = new THREE.IcosahedronGeometry(1, detalle);
  ico.deleteAttribute('normal'); ico.deleteAttribute('uv');
  const g = mergeVertices(ico), p = g.attributes.position, col = [];   // (vértices compartidos: normales suaves)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), b = k * (0.8 + 0.4 * ruido(x * 1.9 + semilla, y * 1.9 + z * 1.4 - semilla));
    p.setXYZ(i, C.x + x * R.x * b, C.y + y * R.y * b, C.z + z * R.z * b);
    const l = 0.5 + 0.5 * sm(-0.8, 0.9, y); col.push(l, l, l);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Olivo: tronco (1 pie, cruz a ~1 m), 3-4 brazos, 2-3 ramas por brazo; tarjetas en torno a los tramos finales
    de las ramas (60 %) y repartidas por la piel de la copa (40 %), y un núcleo oscuro. rc: radio de la copa;
    alto: altura total. */
function olivo(semilla, { cartas = 300, tam = 0.6, rc = 1.6, alto = 3.9, ramas2 = true, ladosTronco = 9, ladosBrazo = 6, detalleNucleo = 1, nucleo = 0.58 } = {}) {
  const r = azarDe(semilla), tubos = [];
  const C = new V3((r() - 0.5) * 0.5, alto - 1.2, (r() - 0.5) * 0.5);
  const R = new V3(rc * (0.92 + 0.16 * r()), 1.05 + 0.25 * r(), rc * (0.92 + 0.16 * r()));
  const hT = 0.9 + 0.45 * r(), az0 = r() * TAU, incl = 0.22 + 0.26 * r();
  const tronco = [];
  for (let i = 0; i <= 8; i++) {
    const s = i / 8, desv = Math.sin(s * Math.PI * 0.85) * incl * hT;
    tronco.push(new V3(Math.cos(az0) * desv + C.x * s * s * 0.6, s * hT - (i === 0 ? 0.12 : 0), Math.sin(az0) * desv + C.z * s * s * 0.6));
  }
  // (tronco de olivo viejo: grueso, con el pie ensanchado, acanalado y retorcido)
  const rb = 0.21 + 0.08 * r();
  tubos.push(tubo(tronco, tronco.map((p, i) => rb * lerp(1.5, 0.7, Math.pow(i / 8, 0.6))), { lados: ladosTronco, lobulos: 0.3, giro: 3.6, fase: semilla }));
  const cruz = tronco[8], puntas = [];
  const nB = 3 + (r() < 0.6 ? 1 : 0);
  for (let b = 0; b < nB; b++) {
    const az = az0 + (b / nB) * TAU + (r() - 0.5) * 0.9, el = 0.55 + 0.45 * r();
    const dir = new V3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
    const pts = curva(cruz, dir, 1.05 + 0.5 * r(), 5, r, 0.35, 0.05);
    enCopa(pts, C, R, 0.72);
    tubos.push(tubo(pts, pts.map((p, i) => rb * lerp(0.62, 0.26, i / 5)), { lados: ladosBrazo }));
    puntas.push(pts);
    if (!ramas2) continue;
    const nR = 2 + (r() < 0.5 ? 1 : 0);
    for (let k = 0; k < nR; k++) {
      const p0 = pts[Math.min(5, 2 + Math.floor(r() * 4))];
      const d2 = dir.clone().add(new V3(r() - 0.5, (r() - 0.3) * 0.6, r() - 0.5).multiplyScalar(1.7)).normalize();
      const p2 = curva(p0, d2, 0.6 + 0.5 * r(), 4, r, 0.45, 0.02);
      enCopa(p2, C, R, 0.95);
      tubos.push(tubo(p2, p2.map((p, i) => lerp(0.045, 0.014, i / 4)), { lados: 4 }));
      puntas.push(p2);
    }
  }
  const T = new Tarjetas(), e = new V3(), nE = new V3(), arriba = new V3(), lado = new V3(), cn = new V3(), n = new V3(), base = new V3(), p = new V3();
  const deRama = Math.round(cartas * 0.6);
  for (let k = 0; k < cartas; k++) {
    if (k < deRama) {
      const pts = puntas[Math.floor(r() * puntas.length)], f = (0.35 + 0.65 * Math.sqrt(r())) * (pts.length - 1), i0 = Math.floor(f);
      p.copy(pts[i0]).lerp(pts[Math.min(pts.length - 1, i0 + 1)], f - i0).add(new V3(r() - 0.5, (r() - 0.4) * 0.8, r() - 0.5).multiplyScalar(0.6));
    } else {
      // piel de la copa, con algún hueco (ruido) para que la silueta no sea una bola
      let d = new V3();
      for (let t = 0; t < 6; t++) { d.set(r() * 2 - 1, r() * 1.6 - 0.6, r() * 2 - 1); if (d.lengthSq() > 0.05 && ruido(d.x * 2.3 + semilla, d.y * 2.3 + d.z * 1.7) > 0.32) break; }
      d.normalize().multiplyScalar(0.62 + 0.42 * r());
      p.copy(C).add(d.multiply(R));
    }
    e.subVectors(p, C).divide(R);
    const eL = e.length();
    if (eL > 1.06) p.copy(C).add(e.multiplyScalar(1.06 / eL).multiply(R));
    e.subVectors(p, C).divide(R);
    nE.copy(e).divide(R).normalize();
    arriba.copy(nE).multiplyScalar(0.85).add(new V3(r() - 0.5, r() - 0.3, r() - 0.5).multiplyScalar(1.15)).normalize();
    lado.crossVectors(arriba, new V3(r() - 0.5, r() - 0.5, r() - 0.5)).normalize();
    cn.crossVectors(lado, arriba).normalize();
    if (cn.dot(nE) < 0) cn.negate();
    n.copy(cn).multiplyScalar(0.3).addScaledVector(nE, 0.7).normalize();
    const L = tam * (0.8 + 0.4 * r());
    base.copy(p).addScaledVector(arriba, -L * 0.3);
    const ao = clamp(sm(0.2, 1.0, e.length()) * 0.85 + 0.15 * clamp(0.5 + e.y * 0.5, 0, 1), 0, 1);
    T.add(base, arriba, lado, L, L, n, celda4(Math.floor(r() * 4), r() < 0.5), r(), ao, r());
  }
  return { tronco: mergeGeometries(tubos, false), hojas: T.geometria(), nucleo: nucleoCopa(C, R, nucleo, detalleNucleo, semilla % 97), copa: { C, R } };
}

/** Ciprés: huso oscuro (con bultos) y ramillas del atlas hacia arriba y hacia fuera. */
function cipres(semilla, { cartas = 240, alto = 6.4, radio = 0.55, lados = 10, pisos = 22 } = {}) {
  const r = azarDe(semilla), H = alto * (0.94 + 0.12 * r()), R = radio * (0.92 + 0.16 * r());
  const perfil = (u) => (u < 0.035 ? 0.16 : Math.sqrt(sm(0, 0.2, u)) * (1 - Math.pow(Math.max(0, (u - 0.3) / 0.7), 2.1)));
  const pos = [], nor = [], idx = [];
  for (let i = 0; i <= pisos; i++) {
    const u = i / pisos, y = u * H;
    for (let j = 0; j <= lados; j++) {
      const a = (j / lados) * TAU, bulto = 1 + 0.14 * (ruido(Math.cos(a) * 1.3 + 7, y * 1.6 + semilla) - 0.5) * 2;
      const rr = Math.max(0.03, R * 0.62 * perfil(u) * bulto);
      pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr);
      nor.push(Math.cos(a), 0.25, Math.sin(a));
    }
  }
  for (let i = 0; i < pisos; i++) for (let j = 0; j < lados; j++) { const a = i * (lados + 1) + j, b = a + lados + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const nucleo = geo({ position: [pos, 3], normal: [nor, 3] }, idx);
  nucleo.computeVertexNormals();
  const T = new Tarjetas(), radial = new V3(), tg = new V3(), arriba = new V3(), lado = new V3(), n = new V3(), base = new V3(), cn = new V3();
  for (let k = 0; k < cartas; k++) {
    let u = 0; do { u = 0.05 + 0.95 * r(); } while (r() > perfil(u));
    const a = r() * TAU, rr = R * perfil(u), y = u * H;
    radial.set(Math.cos(a), 0, Math.sin(a)); tg.set(-Math.sin(a), 0, Math.cos(a));
    const el = 0.95 + 0.4 * r() + (u > 0.85 ? 0.3 : 0);
    arriba.copy(radial).multiplyScalar(Math.cos(el)).add(new V3(0, Math.sin(el), 0)).addScaledVector(tg, (r() - 0.5) * 0.5).normalize();
    lado.copy(tg).addScaledVector(arriba, -tg.dot(arriba)).normalize().applyAxisAngle(arriba, (r() - 0.5) * 0.9);
    const ram = RAMILLAS[Math.floor(r() * 3)], asp = (ram[2] - ram[0]) / (ram[3] - ram[1]);
    const L = (0.36 + 0.26 * r()) * (0.55 + 0.45 * perfil(u)), W = L / asp;
    base.copy(radial).multiplyScalar(rr * (0.35 + 0.25 * r())).setY(y - L * 0.25);
    cn.crossVectors(lado, arriba).normalize(); if (cn.dot(radial) < 0) cn.negate();
    n.copy(radial).setY(0.35).normalize().multiplyScalar(0.7).addScaledVector(cn, 0.3).normalize();
    const uvr = [ram[0] / 512, ram[2] / 512, 1 - ram[3] / 512, 1 - ram[1] / 512];
    T.add(base, arriba, lado, L, W, n, uvr, r(), clamp(0.45 + 0.55 * u, 0, 1) * (0.75 + 0.25 * r()), r(), true);
  }
  return { nucleo, hojas: T.geometria(), alto: H };
}

/** Mata de cartas cruzadas (lavanda, pasto): k tarjetas verticales que giran alrededor del eje y, de W × H,
    con normales de mata redonda (hacia su lado y hacia arriba) y la base más oscura (centro: su oclusión). */
function mata({ k = 3, W = 0.7, H = 0.75, celdas = 2, centro = 0.3 } = {}) {
  const pos = [], nor = [], uv = [], hoja = [], idx = [];
  for (let i = 0; i < k; i++) {
    const a = (i / k) * Math.PI, lx = Math.cos(a), lz = Math.sin(a);
    const c = i % celdas, u0 = c / celdas + 0.006, u1 = (c + 1) / celdas - 0.006, i0 = pos.length / 3;
    for (const [s, t] of [[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 1]]) {
      pos.push(lx * W * s, H * t, lz * W * s);
      const nx = lx * s * 1.2, nz = lz * s * 1.2, ny = 0.35 + 0.65 * t, l = Math.hypot(nx, ny, nz);
      nor.push(nx / l, ny / l, nz / l);
      uv.push(s < 0 ? u0 : u1, t < 0.5 ? 0.004 : 0.996);
      hoja.push(i / k, t < 0.5 ? centro : 1, t, 0.5);
    }
    idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
  }
  return geo({ position: [pos, 3], normal: [nor, 3], uv: [uv, 2], aHoja: [hoja, 4] }, idx);
}

/* ───────── Materiales ───────── */
/* Frente del mundo (uRev): la distancia a la parcela, deformada fuera de ella por ondas suaves alrededor (que
   giran un poco con la distancia), para que el campo aparezca con un borde orgánico y no como un rectángulo que
   crece. Proporcional a la distancia: igual de irregular de cerca que a 1 km. maqueta.js usa la misma. */
export const GLSL_SD = `float aqfSdP(vec2 p) {
  vec2 q = abs(p) - vec2(13.0, 9.0); float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  float a = atan(p.y, p.x) + 0.004 * d;
  float w = 0.55 * sin(3.0 * a + 0.7) + 0.3 * sin(7.0 * a + 2.1) + 0.15 * sin(13.0 * a + 4.4);
  return d > 0.0 ? d * (1.0 + 0.24 * w) : d;
}
`;
function ranura(r, g, b, a, srgb = true) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
/** Follaje: tarjetas con recorte alfa, normal de copa (sin la vuelta de la cara de atrás), oclusión por
    profundidad, tinte por tarjeta, luz que atraviesa la hoja (con la sombra del sol), viento (AQF_VIENTO) y
    crecimiento con el frente del mundo (AQF_FRENTE). */
function materialFollaje(map, comun, U, { viento = true, frente = false, transluc = 0.5, aoMin = 0.38, tinte = [0.86, 1.1], rugosidad = 0.78, color = '#ffffff' } = {}) {
  const m = new THREE.MeshStandardMaterial({ map, color, alphaTest: 0.5, side: THREE.DoubleSide, roughness: rugosidad, metalness: 0 });
  if (viento) m.defines.AQF_VIENTO = '';   // (defines ya trae STANDARD)
  if (frente) m.defines.AQF_FRENTE = '';
  const uT = { value: transluc }, uAo = { value: aoMin }, uTi = { value: new THREE.Vector2(...tinte) };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uViento: comun.uViento, uRev: comun.uRev, uSolDir: U.uSolDir, uTransluc: uT, uAoMin: uAo, uTinte: uTi });
    conMundo(sh);
    sh.vertexShader = 'attribute vec4 aHoja;\nvarying vec4 vAqfHoja;\nuniform float uViento, uRev;\n' + GLSL_SD + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vAqfHoja = aHoja;
  #ifdef USE_INSTANCING
    vec3 aqfO = instanceMatrix[3].xyz;
  #else
    vec3 aqfO = modelMatrix[3].xyz;
  #endif
  #ifdef AQF_VIENTO
  {
    float aqfPh = aHoja.x * 6.2831 + dot(aqfO.xz, vec2(0.37, 0.23));
    transformed += vec3(0.8, 0.12, 0.5) * aHoja.z * (0.03 * sin(uViento * 1.9 + aqfPh) + 0.012 * sin(uViento * 4.7 + aqfPh * 1.7));
    transformed.xz += vec2(0.7, 0.4) * 0.012 * max(transformed.y - 1.0, 0.0) * sin(uViento * 0.85 + dot(aqfO.xz, vec2(0.13, 0.09)));
  }
  #endif
  #ifdef AQF_FRENTE
  {
    float aqfK = clamp((uRev - aqfSdP(aqfO.xz)) / 6.0, 0.0, 1.0);
    transformed *= 1.0 - (1.0 - aqfK) * (1.0 - aqfK) * (1.0 - aqfK);
  }
  #endif`);
    sh.fragmentShader = 'varying vec4 vAqfHoja;\nuniform vec3 uSolDir;\nuniform float uTransluc, uAoMin;\nuniform vec2 uTinte;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
  diffuseColor.rgb *= mix(uAoMin, 1.0, vAqfHoja.y) * mix(vec3(uTinte.x, uTinte.x * 1.02, uTinte.x * 0.96), vec3(uTinte.y, uTinte.y * 0.98, uTinte.y * 0.9), vAqfHoja.w);`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal); nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
  #if NUM_DIR_LIGHTS > 0
  {
    // luz que atraviesa la hoja: mucha a contraluz, algo siempre; con la sombra del sol (directLight ya la lleva)
    float aqfC = dot(normalize(vAqfP - cameraPosition), uSolDir);
    reflectedLight.directDiffuse += diffuseColor.rgb * directLight.color * RECIPROCAL_PI * uTransluc * (0.12 + 0.9 * pow(max(aqfC, 0.0), 4.0)) * vAqfHoja.y;
  }
  #endif`);
  };
  m.customProgramCacheKey = () => 'aqfFollaje';
  return m;
}
/** Corteza: el mapa CC0 (bark_brown_02) llevado al gris del olivo. */
function materialCorteza(T, comun, { frente = false, color = '#d6d0c6' } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: T.col, normalMap: T.nor, roughness: 0.95, metalness: 0, color });
  m.normalScale.set(1.2, 1.2);
  if (frente) m.defines.AQF_FRENTE = '';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uRev: comun.uRev });
    sh.vertexShader = 'uniform float uRev;\n' + GLSL_SD + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef AQF_FRENTE
  {
    float aqfK = clamp((uRev - aqfSdP(instanceMatrix[3].xz)) / 6.0, 0.0, 1.0);
    transformed *= 1.0 - (1.0 - aqfK) * (1.0 - aqfK) * (1.0 - aqfK);
  }
  #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), diffuseColor.rgb, 0.35);`);
  };
  m.customProgramCacheKey = () => 'aqfCorteza';
  return m;
}

/** Núcleo de copa (y de la buganvilla): al interior apenas le llega sol directo (lo tapan las hojas de fuera),
    así se lee como follaje en sombra y no como una bola; con AQF_FRENTE crece con el frente del mundo. */
function materialNucleo(color, uRev, frente = false, hojas = null) {
  // Con hojas (la textura de las tarjetas del olivo), el núcleo deja de ser una bola lisa: se le proyecta el
  // racimo de hojas en tres planos (dos muestras giradas por plano, la más opaca) y se recorta por el alfa,
  // así se ve como follaje espeso con huecos por los que asoma la cara de atrás.
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0, vertexColors: true, side: hojas ? THREE.DoubleSide : THREE.FrontSide });
  if (frente) m.defines.AQF_FRENTE = '';
  if (hojas) m.defines.AQF_HOJAS = '';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uRev }, hojas ? { uHojas: hojas } : {});
    sh.vertexShader = 'uniform float uRev;\nvarying vec3 vAqfO, vAqfON;\n' + GLSL_SD + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vAqfO = position / 0.55; vAqfON = normal;
  #ifdef AQF_FRENTE
  { float aqfK = clamp((uRev - aqfSdP(instanceMatrix[3].xz)) / 6.0, 0.0, 1.0); transformed *= 1.0 - (1.0 - aqfK) * (1.0 - aqfK) * (1.0 - aqfK); }
  #endif`);
    sh.fragmentShader = `varying vec3 vAqfO, vAqfON;
#ifdef AQF_HOJAS
uniform sampler2D uHojas;
vec4 aqfMuestra(vec2 u) {
  vec2 v = mat2(0.8, -0.6, 0.6, 0.8) * u * 1.31 + 0.37;
  vec4 a = textureGrad(uHojas, fract(u), dFdx(u), dFdy(u)), b = textureGrad(uHojas, fract(v), dFdx(v), dFdy(v));
  return a.a >= b.a ? a : b;
}
#endif
` + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  #ifdef AQF_HOJAS
  { vec3 aqfW = pow(abs(normalize(vAqfON)), vec3(3.0)); aqfW /= aqfW.x + aqfW.y + aqfW.z;
    vec4 aqfT = aqfW.x * aqfMuestra(vAqfO.zy) + aqfW.y * aqfMuestra(vAqfO.xz) + aqfW.z * aqfMuestra(vAqfO.xy);
    if (aqfT.a < 0.5) discard;
    diffuseColor.rgb *= aqfT.rgb; }
  #endif`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  #ifdef AQF_HOJAS
  reflectedLight.directDiffuse *= 0.42;
  #else
  reflectedLight.directDiffuse *= 0.22;
  #endif
  reflectedLight.directSpecular *= 0.0;`);
  };
  m.customProgramCacheKey = () => 'aqfNucleo';
  return m;
}

/** Sombras de los olivos de fuera: un calco por árbol sobre el terreno (multiplica lo que hay debajo), con la
    elipse de la copa proyectada según el sol (uSolDir) y la oscuridad del pie. */
function sombrasOlivar(lista, U, comun, conPost) {
  const plano = new THREE.PlaneGeometry(1, 1, 4, 4).rotateX(-Math.PI / 2).translate(0.5, 0, 0);
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(plano.index); g.setAttribute('position', plano.attributes.position);
  g.instanceCount = lista.length;
  g.setAttribute('aBase', new THREE.InstancedBufferAttribute(new Float32Array(lista.flatMap((a) => [a.x, a.y, a.z, a.s])), 4));
  g.setAttribute('aPend', new THREE.InstancedBufferAttribute(new Float32Array(lista.flatMap((a) => a.g)), 2));
  const m = new THREE.ShaderMaterial({
    name: 'sombrasOlivarP3', fog: true, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    defines: conPost ? {} : { AQF_SRGB: '' },
    uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), { uSolDir: U.uSolDir, uRev: comun.uRev, uFuerza: { value: 0.5 } }),
    vertexShader: `attribute vec4 aBase; attribute vec2 aPend;
      uniform vec3 uSolDir; uniform float uRev;
      varying vec3 vL; varying float vK;
      #include <fog_pars_vertex>
      ${GLSL_SD}
      void main() {
        float R = 1.7 * aBase.w, hc = 2.6 * aBase.w;
        float sinEl = clamp(uSolDir.y, 0.3, 1.0);
        vec2 A = normalize(-uSolDir.xz + vec2(1e-4, 0.0)), B = vec2(-A.y, A.x);
        float o = hc * sqrt(1.0 - sinEl * sinEl) / sinEl;
        float a = mix(-0.8 * R, o + R / sinEl, position.x), b = position.z * 2.3 * R;
        vec2 d = A * a + B * b;
        vec4 mvPosition = viewMatrix * vec4(aBase.x + d.x, aBase.y + dot(aPend, d) + 0.04, aBase.z + d.y, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        vL = vec3(a / R, b / R, o / R) ; vK = clamp((uRev - aqfSdP(aBase.xz)) / 6.0, 0.0, 1.0) * sinEl;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uFuerza; uniform vec3 uSolDir; varying vec3 vL; varying float vK;
      #include <fog_pars_fragment>
      void main() {
        float sinEl = clamp(uSolDir.y, 0.3, 1.0);
        vec2 q = vec2((vL.x - vL.z) * sinEl, vL.y);
        float sombra = 1.0 - smoothstep(0.5, 1.08, length(q));
        float pie = exp(-dot(vL.xy, vL.xy) * 7.0);
        float f = 1.0 - min(vK, 1.0) * (uFuerza * sombra + 0.22 * pie);
        #ifdef USE_FOG
          f = mix(f, 1.0, smoothstep(fogNear, fogFar, vFogDepth));
        #endif
        #ifdef AQF_SRGB
          f = pow(f, 0.4545);
        #endif
        gl_FragColor = vec4(vec3(f), 1.0);
      }`
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}

/* ───────── El paisaje ─────────
   datos: { U (uniformes de luz de maqueta-materiales), uRev, nivel, movil, conPost, arboles: TREES de maqueta.js
   ([x, z, r, tipo]), renderer } */
export function crearPaisaje({ U, uRev, nivel, movil, conPost, arboles, renderer, despejar = [] }) {
  const comun = { uViento: { value: 0 }, uRev };
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const alto = nivel >= 3 && !movil, medio = nivel >= 2;
  const P = {
    cartasOlivo: alto ? 460 : medio ? 360 : 260, cartasCipres: alto ? 260 : medio ? 200 : 150,
    radioOlivar: alto ? 88 : medio ? (movil ? 46 : 64) : 38, matas: alto ? 480 : medio ? (movil ? 260 : 380) : 180,
    piedras: alto ? 160 : medio ? 90 : 45, cartasBug: alto ? 520 : medio ? 400 : 260
  };
  // Texturas: ranuras transparentes hasta que se componen los lienzos (el programa no cambia)
  const TX = { olivo: ranura(0, 0, 0, 0), cipres: ranura(0, 0, 0, 0), bug: ranura(0, 0, 0, 0), lavanda: ranura(0, 0, 0, 0), matas: ranura(0, 0, 0, 0) };
  const TC = { col: ranura(150, 146, 140, 255), nor: ranura(128, 128, 255, 255, false) };
  const mats = {
    // (el olivo, gris plata al sol: algo más claro y con menos oscuridad en el interior de la copa que el resto)
    olivo: materialFollaje(TX.olivo, comun, U, { tinte: [0.9, 1.18], aoMin: 0.44 }),
    cipres: materialFollaje(TX.cipres, comun, U, { tinte: [0.8, 1.08], transluc: 0.3, aoMin: 0.3 }),
    bug: materialFollaje(TX.bug, comun, U, { tinte: [0.9, 1.08], transluc: 0.45 }),
    lavanda: materialFollaje(TX.lavanda, comun, U, { tinte: [0.9, 1.06], transluc: 0.3, aoMin: 0.45 }),
    olivar: materialFollaje(TX.olivo, comun, U, { frente: true, tinte: [0.9, 1.18], aoMin: 0.44 }),
    matas: materialFollaje(TX.matas, comun, U, { frente: true, tinte: [0.85, 1.1], transluc: 0.4, aoMin: 0.55, rugosidad: 0.9 }),
    corteza: materialCorteza(TC, comun),
    cortezaFuera: materialCorteza(TC, comun, { frente: true }),
    nucleo: new THREE.MeshStandardMaterial({ color: '#2c3d27', roughness: 1, metalness: 0 })
  };
  // Materiales lisos que crecen con el frente del mundo (instancias): piedras, núcleos de copa del olivar
  const conFrente = (m, clave) => {
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uRev });
      sh.vertexShader = 'uniform float uRev;\n' + GLSL_SD + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  { float aqfK = clamp((uRev - aqfSdP(instanceMatrix[3].xz)) / 6.0, 0.0, 1.0); transformed *= 1.0 - (1.0 - aqfK) * (1.0 - aqfK) * (1.0 - aqfK); }`);
    };
    m.customProgramCacheKey = () => clave;
    return m;
  };
  mats.piedra = conFrente(new THREE.MeshStandardMaterial({ color: '#c4bbad', roughness: 0.9, metalness: 0 }), 'aqfPiedra');
  // núcleo de copa del olivo: verde gris en sombra (más claro arriba, por el color de vértice)
  const uHojasN = { value: TX.olivo };
  mats.copa = materialNucleo('#b8bdaf', uRev, false, uHojasN);
  mats.copaFuera = materialNucleo('#bcc1b3', uRev, true, uHojasN);

  /* Árboles de la parcela (los de TREES, en su orden): uno distinto cada uno */
  const grupos = arboles.map(([x, z, r, tipo], i) => {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    if (tipo === 'olivo') {
      const a = olivo(11 + i * 7, { cartas: P.cartasOlivo, rc: r * 1.28, alto: 3.5 + r * 0.45, detalleNucleo: 2, nucleo: 0.42 });
      const tr = new THREE.Mesh(a.tronco, mats.corteza), ho = new THREE.Mesh(a.hojas, mats.olivo), nu = new THREE.Mesh(a.nucleo, mats.copa);
      tr.castShadow = ho.castShadow = nu.castShadow = true; tr.receiveShadow = ho.receiveShadow = nu.receiveShadow = true;
      tr.layers.enable(2);
      g.add(tr, nu, ho);
    } else {
      const a = cipres(31 + i * 5, { cartas: P.cartasCipres, alto: 6.3, radio: r * 1.12 });
      const nu = new THREE.Mesh(a.nucleo, mats.nucleo), ho = new THREE.Mesh(a.hojas, mats.cipres);
      nu.castShadow = ho.castShadow = true; nu.receiveShadow = ho.receiveShadow = true;
      nu.layers.enable(2);
      g.add(nu, ho);
    }
    g.rotation.y = i * 1.7;
    g.scale.setScalar(0.001); g.visible = false; g.userData.i = i;
    return g;
  });

  /* Jardín: lavanda a los dos lados del solado y buganvilla sobre la tapia de levante */
  const jardin = new THREE.Group();
  {
    const sitios = [];
    for (let z = 0.95; z <= 8.6; z += 0.56) sitios.push([6.22, z]);
    for (let z = 1.0; z <= 8.4; z += 0.6) sitios.push([-9.72, z]);
    const r = azarDe(5), mm = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new V3();
    const im = new THREE.InstancedMesh(mata({ k: 3, W: 0.72, H: 0.78, celdas: 2, centro: 0.45 }), mats.lavanda, sitios.length);
    sitios.forEach(([x, z], i) => {
      const k = 0.82 + 0.3 * r();
      im.setMatrixAt(i, mm.compose(new V3(x + (r() - 0.5) * 0.08, -0.02, z + (r() - 0.5) * 0.1), q.setFromAxisAngle(new V3(0, 1, 0), r() * TAU), s.set(k, k * (0.9 + 0.2 * r()), k)));
    });
    im.castShadow = true; im.receiveShadow = true;
    jardin.add(im);
    // buganvilla: masa de tarjetas a caballo de la tapia (x = 13,1, coronación a 1,4 m), colgando hacia dentro
    const T = new Tarjetas(), arriba = new V3(), lado = new V3(), n = new V3(), cn = new V3(), base = new V3(), rad = new V3();
    for (let k = 0; k < P.cartasBug; k++) {
      const z = -1.4 + 6.2 * r(), cuelga = r() < 0.3;
      const ang = cuelga ? Math.PI * (0.75 + 0.3 * r()) : Math.PI * (r() * 1.15 - 0.1);   // 0: fuera (+x), π/2: arriba, π: dentro
      const e = cuelga ? 1 : Math.sqrt(r()) * 0.95 + 0.1;
      const cx = 13.1, cy = 1.5 + 0.35 * Math.sin((z + 1.4) * 0.9);
      const px = cx + Math.cos(ang) * 0.55 * e - (cuelga ? 0.05 : 0), py = cuelga ? 0.35 + 1.1 * r() : cy + Math.sin(ang) * 0.62 * e;
      rad.set(Math.cos(ang), cuelga ? 0 : Math.sin(ang), 0).normalize();
      arriba.copy(rad).multiplyScalar(0.7).add(new V3((r() - 0.5) * 0.8, cuelga ? -0.9 : 0.3, (r() - 0.5) * 1.2)).normalize();
      lado.crossVectors(arriba, new V3(r() - 0.5, r() - 0.5, r() - 0.5)).normalize();
      cn.crossVectors(lado, arriba).normalize(); if (cn.dot(rad) < 0) cn.negate();
      n.copy(cn).multiplyScalar(0.3).addScaledVector(rad, 0.7).normalize();
      const L = 0.5 * (0.8 + 0.4 * r());
      base.set(px, py, z).addScaledVector(arriba, -L * 0.3);
      T.add(base, arriba, lado, L, L, n, celda4(Math.floor(r() * 4), r() < 0.5), r(), cuelga ? 0.7 : clamp(0.35 + 0.65 * e, 0, 1), r());
    }
    const bug = new THREE.Mesh(T.geometria(), mats.bug);
    bug.castShadow = true; bug.receiveShadow = true;
    // núcleo verde oscuro a lo largo de la coronación de la tapia (la mata se lee llena)
    const nb = [];
    for (let k = 0; k < 7; k++) { const z = -0.9 + k * 0.85; nb.push(nucleoCopa(new V3(13.05, 1.5 + 0.3 * Math.sin((z + 1.4) * 0.9), z), new V3(0.34, 0.34, 0.55), 1, 1, k * 13)); }
    const nbM = new THREE.Mesh(mergeGeometries(nb, false), materialNucleo('#3f5232', uRev));
    nbM.castShadow = true; nbM.receiveShadow = true;
    jardin.add(nbM, bug);
  }
  jardin.visible = false;

  /* Fuera: olivar, sus sombras, matas y piedras */
  const fuera = new THREE.Group();
  const olivar = [];
  {
    const n = Math.ceil(P.radioOlivar / MARCO) + 1;
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const cx = (i + 0.5) * MARCO, cz = (j + 0.5) * MARCO, dC = sdParcela(cx, cz);
      if (Math.hypot(cx, cz * 1.15) > P.radioOlivar || dC < 5.5) continue;
      if (tipoBancal(Math.floor(i / BANCAL), Math.floor(j / BANCAL)) < 0.3) continue;   // barbecho
      const h = hCelda(i, j);
      if (u01(h32(h ^ 0x51ed27)) < 0.1) continue;                                         // marras (uno de cada diez)
      // marco real, pero plantado a mano: hasta ±0,8 m de la cuadrícula
      const x = cx + (u01(h) - 0.5) * 1.6, z = cz + (u01(h32(h)) - 0.5) * 1.6;
      if (enCamino(x, z, 2.6)) continue;
      olivar.push({ x, z, y: altura(x, z) - 0.06, s: 0.78 + 0.42 * u01(h32(h + 7)), rot: u01(h32(h + 13)) * TAU, v: h % 3, cerca: dC < 26, g: pendiente(x, z) });
    }
    // dos niveles de detalle, tres variantes cada uno
    const variantes = [0, 1, 2].map((v) => ({
      cerca: olivo(201 + v * 17, { cartas: movil ? 150 : 210, tam: 0.72, rc: 1.65, alto: 3.9, ladosTronco: 10, ladosBrazo: 5 }),
      lejos: olivo(201 + v * 17, { cartas: movil ? 60 : 80, tam: 1.05, rc: 1.65, alto: 3.9, ramas2: false, ladosTronco: 5, ladosBrazo: 4 })
    }));
    const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new V3(), col = new THREE.Color(), r = azarDe(321);
    for (const nivelD of ['cerca', 'lejos']) for (let v = 0; v < 3; v++) {
      const lista = olivar.filter((a) => a.v === v && (nivelD === 'cerca') === a.cerca);
      if (!lista.length) continue;
      const g = variantes[v][nivelD];
      const tr = new THREE.InstancedMesh(g.tronco, mats.cortezaFuera, lista.length), ho = new THREE.InstancedMesh(g.hojas, mats.olivar, lista.length);
      const nu = new THREE.InstancedMesh(g.nucleo, mats.copaFuera, lista.length);
      lista.forEach((a, i) => {
        mm.compose(new V3(a.x, a.y, a.z), q.setFromAxisAngle(new V3(0, 1, 0), a.rot), s.setScalar(a.s));
        tr.setMatrixAt(i, mm); ho.setMatrixAt(i, mm); nu.setMatrixAt(i, mm);
        const k = 0.9 + 0.18 * r();
        ho.setColorAt(i, col.setRGB(k * (0.97 + 0.06 * r()), k, k * (0.95 + 0.08 * r())));
      });
      tr.receiveShadow = ho.receiveShadow = nu.receiveShadow = true;
      fuera.add(tr, nu, ho);
    }
    fuera.add(sombrasOlivar(olivar, U, comun, conPost));
    /* Matas de pasto seco y de esparto, por manchas y más espesas lejos de la parcela: pocas (≤ 480), apagadas
       (paja sucia y verde gris), de tres formas (mata media, rastrera ancha y espigada) y con el pie oscuro (su
       oclusión de contacto). Ninguna a menos de 25 m de la cámara del plano final (de cerca eran confeti). */
    const matas = [];
    const despejada = (x, z) => despejar.some(([cx, cz, rr]) => Math.hypot(x - cx, z - cz) < rr);
    for (let k = 0, intentos = 0; matas.length < P.matas && intentos < P.matas * 12; intentos++) {
      const a = r() * TAU, d = 14 + Math.pow(r(), 1.5) * (P.radioOlivar * 0.55);
      const x = Math.cos(a) * d * 1.15, z = Math.sin(a) * d * 0.9, dP = sdParcela(x, z);
      if (dP < 0.8 || enCamino(x, z, 0.3) || despejada(x, z)) continue;
      if (r() > sm(0.3, 0.72, ruido(x / 7 + 4.2, z / 7 - 2.6)) * (0.35 + 0.65 * sm(1, 6, dP))) continue;
      matas.push({ x, z, y: altura(x, z) - 0.04, s: 0.45 + 0.95 * r() * r(), rot: r() * TAU, f: Math.floor(r() * 3) });
      k++;
    }
    const formas = [mata({ k: 2, W: 0.55, H: 0.5, celdas: 2, centro: 0.3 }), mata({ k: 3, W: 0.85, H: 0.3, celdas: 2, centro: 0.25 }), mata({ k: 2, W: 0.38, H: 0.78, celdas: 2, centro: 0.35 })];
    for (let f = 0; f < 3; f++) {
      const lista = matas.filter((a) => a.f === f);
      if (!lista.length) continue;
      const im = new THREE.InstancedMesh(formas[f], mats.matas, lista.length);
      lista.forEach((a, i) => {
        im.setMatrixAt(i, mm.compose(new V3(a.x, a.y, a.z), q.setFromAxisAngle(new V3(0, 1, 0), a.rot), s.set(a.s, a.s * (0.8 + 0.4 * r()), a.s)));
        // paja sucia (dos de cada tres) o esparto verde gris, siempre por debajo del tono de la textura
        const k = 0.5 + 0.22 * r();
        if (r() < 0.66) im.setColorAt(i, col.setRGB(k, k * (0.95 + 0.04 * r()), k * (0.86 + 0.08 * r())));
        else im.setColorAt(i, col.setRGB(k * 0.78, k * 0.86, k * 0.74));
      });
      im.receiveShadow = true;
      fuera.add(im);
    }
    // piedras de caliza medio enterradas
    const pg = new THREE.IcosahedronGeometry(1, 1), pp = pg.attributes.position;
    for (let i = 0; i < pp.count; i++) { const k = 0.78 + 0.4 * ruido(pp.getX(i) * 1.7 + 5, pp.getY(i) * 1.7 + pp.getZ(i) * 1.3); pp.setXYZ(i, pp.getX(i) * k, pp.getY(i) * k * 0.62, pp.getZ(i) * k); }
    pg.computeVertexNormals();
    const piedras = new THREE.InstancedMesh(pg, mats.piedra, P.piedras);
    for (let i = 0; i < P.piedras; i++) {
      let x = 0, z = 0;
      for (let t = 0; t < 20; t++) { const a = r() * TAU, d = 14 + r() * P.radioOlivar * 0.45; x = Math.cos(a) * d * 1.15; z = Math.sin(a) * d * 0.9; if (sdParcela(x, z) > 1.2 && !enCamino(x, z, 0.2)) break; }
      const k = 0.08 + 0.26 * r() * r();
      piedras.setMatrixAt(i, mm.compose(new V3(x, altura(x, z) - k * 0.35, z), q.setFromEuler(new THREE.Euler(r() * 0.4, r() * TAU, r() * 0.4)), s.set(k * (1 + 0.5 * r()), k, k * (1 + 0.4 * r()))));
      const c = 0.82 + 0.22 * r(); piedras.setColorAt(i, col.setRGB(c, c * 0.97, c * 0.92));
    }
    piedras.receiveShadow = true;
    fuera.add(piedras);
  }
  fuera.visible = false;

  /* Carga de los atlas y la corteza (después del primer fotograma) */
  async function cargar() {
    const [aOl, aCi, aBu, aBr] = await Promise.all(['hojas-olivo', 'ramas-cipres', 'hojas-buganvilla', 'briznas-cesped']
      .map((n) => imagen(`atlas/${n}/color_512.webp`)));
    const pon = (ranuraTx, cv) => { const t = texturaFollaje(cv, aniso); renderer.initTexture(t); return t; };
    const nuevas = { olivo: pon(TX.olivo, lienzoOlivo(aOl)), cipres: pon(TX.cipres, lienzoCipres(aCi)), bug: pon(TX.bug, lienzoBuganvilla(aBu)),
      lavanda: pon(TX.lavanda, lienzoLavanda()), matas: pon(TX.matas, lienzoMatas(aBr)) };
    mats.olivo.map = mats.olivar.map = uHojasN.value = nuevas.olivo; mats.cipres.map = nuevas.cipres; mats.bug.map = nuevas.bug;
    mats.lavanda.map = nuevas.lavanda; mats.matas.map = nuevas.matas;
    const carga = new THREE.TextureLoader();
    const tex = (ruta, srgb) => new Promise((ok) => carga.load(N.rutaRecurso(ruta), (t) => {
      Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: aniso, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace });
      renderer.initTexture(t); ok(t);
    }, undefined, () => ok(null)));
    const [col, nor] = await Promise.all([tex('texturas/corteza-olivo/color_512.webp', true), movil ? null : tex('texturas/corteza-olivo/normal_512.jpg', false)]);
    for (const m of [mats.corteza, mats.cortezaFuera]) { if (col) m.map = col; if (nor) m.normalMap = nor; }
    return true;
  }

  function actualizar({ tiempo }) { comun.uViento.value = tiempo; }
  if (N.depurar) {   // ?debug: AQF.maqueta3d.paisaje.lienzos() devuelve los lienzos compuestos (data URL)
    crearPaisaje.lienzos = async () => {
      const [aOl, aCi, aBu, aBr] = await Promise.all(['hojas-olivo', 'ramas-cipres', 'hojas-buganvilla', 'briznas-cesped'].map((n) => imagen(`atlas/${n}/color_512.webp`)));
      return { olivo: lienzoOlivo(aOl).toDataURL(), cipres: lienzoCipres(aCi).toDataURL(), bug: lienzoBuganvilla(aBu).toDataURL(), lavanda: lienzoLavanda().toDataURL(), matas: lienzoMatas(aBr).toDataURL() };
    };
  }

  return { arboles: grupos, jardin, fuera, cargar, actualizar, materiales: mats, olivar: olivar.length, lienzos: crearPaisaje.lienzos };
}
