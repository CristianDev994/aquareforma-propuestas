/* =============================================================================
   agua3d/logo.js — el logo del fondo de la piscina, como campo de distancias con signo.
   Se genera al arrancar desde los <path> del SVG del logo de la cabecera (.marca__gota): el mosaico
   del fondo SIEMPRE es el logo de la cabecera. LOGO PROVISIONAL: cuando llegue el definitivo de
   Diego, basta con cambiar ese SVG (y el del pie y assets/logo-aquareforma.svg); el mosaico se rehace
   solo en los dos niveles: el nivel 1 (js/agua.js, datosLogo) lo lee con estas mismas reglas.
   Reglas para que el SVG se lea bien: la forma (lo que va relleno y no está recortado) es la silueta
   del mosaico, con su degradado vertical o su color; los demás trazos o rellenos, agrupados por
   color y opacidad en orden de pintado, son las capas de detalle (como mucho 3; las que sobren se
   suman a la última). Se respetan clip-path, grosor, remates y uniones de los trazos. Valen <path>,
   <circle>, <ellipse>, <rect>, <polygon>, <polyline> y <line>, con transform en ellas o en sus <g>; no se
   leen <use>, <text>, <image>, máscaras, filtros ni patrones (conviértelos en trazados al exportar) y el
   degradado de la forma se toma vertical. Si no queda ninguna forma rellena sin recortar, el mosaico usa el
   logo provisional dibujado a mano (con ?debug, el motor lo dice en la consola).
   Pasos: Path2D en un lienzo 2D (con antialias) → cobertura de cada capa → transformada de distancia
   euclídea exacta con signo (Felzenszwalb y Huttenlocher, «Distance Transforms of Sampled
   Functions», 2012), sembrada con la cobertura de los píxeles del borde para afinar por debajo del
   píxel → textura RGBA de media precisión en unidades del SVG: R forma, G, B, A capas de detalle.
   Código propio.
   ============================================================================= */
import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat, ClampToEdgeWrapping } from 'three';

const INF = 1e20;

/* Transformada 1D de la distancia al cuadrado (envolvente inferior de parábolas) */
function edt1d(f, d, v, z, n) {
  let k = 0;
  v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const r = q - v[k];
    d[q] = r * r + f[v[k]];
  }
}
function edt2d(g, w, h) {
  const n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x];
    edt1d(f, d, v, z, h);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x];
    edt1d(f, d, v, z, w);
    for (let x = 0; x < w; x++) g[y * w + x] = d[x];
  }
}
/** Distancia con signo (px; negativa dentro) a partir de la cobertura 0..1 de cada píxel */
function distancias(cob, w, h) {
  const n = w * h, fuera = new Float64Array(n), dentro = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = cob[i];
    if (a >= 0.999) { fuera[i] = 0; dentro[i] = INF; }
    else if (a <= 0.001) { fuera[i] = INF; dentro[i] = 0; }
    else { const e = 0.5 - a; fuera[i] = e > 0 ? e * e : 0; dentro[i] = e < 0 ? e * e : 0; }
  }
  edt2d(fuera, w, h); edt2d(dentro, w, h);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.sqrt(fuera[i]) - Math.sqrt(dentro[i]);
  return out;
}

/* ───────────── Lectura del SVG ───────────── */
function aLineal(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
function color(css) {   // 'rgb(…)' / 'rgba(…)' / '#rrggbb' → [r, g, b] lineal, o null
  if (!css || css === 'none') return null;
  let m = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(css);
  if (m) return [aLineal(+m[1]), aLineal(+m[2]), aLineal(+m[3])];
  m = /^#([0-9a-f]{6})$/i.exec(css.trim());
  if (m) { const v = parseInt(m[1], 16); return [aLineal(v >> 16), aLineal((v >> 8) & 255), aLineal(v & 255)]; }
  return null;
}
function idUrl(css) { const m = /url\(\s*["']?#([^"')]+)["']?\s*\)/.exec(css || ''); return m ? m[1] : null; }
function opacidad(el, svg) {
  let o = 1;
  for (let e = el; e && e !== svg.parentNode; e = e.parentNode) {
    if (e.nodeType !== 1) continue;
    const v = parseFloat(getComputedStyle(e).opacity);
    if (Number.isFinite(v)) o *= v;
  }
  return o;
}
// Las formas que se leen: además de <path>, las básicas (un SVG exportado de Illustrator o Inkscape suele
// traer círculos, rectángulos o polígonos, y transform en las piezas y en sus <g>)
const FORMAS = 'path, circle, ellipse, rect, polygon, polyline, line';
/** El trazado («d») de cualquier forma del SVG, en sus propias unidades (sin su transform), o null */
export function trazado(el) {
  const t = el.tagName.toLowerCase();
  const n = (a) => { const v = el[a] && el[a].baseVal; return v && typeof v.value === 'number' ? v.value : parseFloat(el.getAttribute(a)) || 0; };
  if (t === 'path') return el.getAttribute('d') || null;
  if (t === 'circle' || t === 'ellipse') {
    const cx = n('cx'), cy = n('cy'), rx = t === 'circle' ? n('r') : n('rx'), ry = t === 'circle' ? n('r') : n('ry');
    if (!(rx > 0 && ry > 0)) return null;
    return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
  }
  if (t === 'rect') {
    const x = n('x'), y = n('y'), w = n('width'), h = n('height');
    if (!(w > 0 && h > 0)) return null;
    let rx = el.hasAttribute('rx') ? n('rx') : n('ry'), ry = el.hasAttribute('ry') ? n('ry') : rx;
    rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2);
    if (!(rx > 0 && ry > 0)) return `M${x} ${y}h${w}v${h}h${-w}Z`;
    return `M${x + rx} ${y}h${w - 2 * rx}a${rx} ${ry} 0 0 1 ${rx} ${ry}v${h - 2 * ry}a${rx} ${ry} 0 0 1 ${-rx} ${ry}` +
      `h${2 * rx - w}a${rx} ${ry} 0 0 1 ${-rx} ${-ry}v${2 * ry - h}a${rx} ${ry} 0 0 1 ${rx} ${-ry}Z`;
  }
  if (t === 'line') return `M${n('x1')} ${n('y1')}L${n('x2')} ${n('y2')}`;
  if (t === 'polygon' || t === 'polyline') {
    const p = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
    if (p.length < 4) return null;
    let d = `M${p[0]} ${p[1]}`;
    for (let i = 2; i + 1 < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`;
    return t === 'polygon' ? d + 'Z' : d;
  }
  return null;
}
/** De las unidades de la pieza a las de «hasta» (el viewBox del <svg>): su transform y los de sus grupos */
export function matriz(el, hasta) {
  let m = new DOMMatrix();
  for (let e = el; e && e !== hasta && e.nodeType === 1; e = e.parentNode) {
    const t = e.transform && e.transform.baseVal && e.transform.baseVal.consolidate();
    if (t) { const s = t.matrix; m = new DOMMatrix([s.a, s.b, s.c, s.d, s.e, s.f]).multiply(m); }
  }
  return m;
}
function recorte(el, svg) {   // [{ d, m }] del clipPath (de la propia pieza o de un grupo que la contenga)
  for (let e = el; e && e !== svg.parentNode; e = e.parentNode) {
    if (e.nodeType !== 1) continue;
    const id = idUrl(e.getAttribute('clip-path') || getComputedStyle(e).clipPath);
    if (id) {
      const cp = document.getElementById(id);
      // (en las unidades de quien lo usa: con su transform hasta el viewBox)
      const me = matriz(e, svg);
      const ds = cp ? [...cp.querySelectorAll(FORMAS)].map((p) => ({ d: trazado(p), m: me.multiply(matriz(p, cp)) })).filter((x) => x.d) : [];
      if (ds.length) return ds;
    }
  }
  return null;
}
function degradado(id, pieza, m) {   // { arriba, abajo, y0, y1 } de un linearGradient (vertical), en el viewBox
  const g = document.getElementById(id);
  if (!g) return null;
  const stops = [...g.querySelectorAll('stop')];
  if (stops.length < 1) return null;
  const col = (s) => color(getComputedStyle(s).stopColor || s.getAttribute('stop-color'));
  const a = col(stops[0]) || [0.03, 0.5, 0.6], b = col(stops[stops.length - 1]) || a;
  const num = (n, def) => { const v = g.getAttribute(n); if (v == null) return def; return v.trim().endsWith('%') ? parseFloat(v) / 100 : parseFloat(v); };
  let y0 = num('y1', 0), y1 = num('y2', 0);
  let x0 = 0;
  if (g.getAttribute('gradientUnits') !== 'userSpaceOnUse') {
    let bb = { x: 0, y: 0, width: 1, height: 1 };
    try { bb = pieza.getBBox(); } catch (e) { /* sin caja */ }
    y0 = bb.y + y0 * bb.height; y1 = bb.y + y1 * bb.height; x0 = bb.x + bb.width / 2;
  }
  if (m) { y0 = m.transformPoint({ x: x0, y: y0 }).y; y1 = m.transformPoint({ x: x0, y: y1 }).y; }
  if (Math.abs(y1 - y0) < 1e-3) y1 = y0 + 1;
  return { arriba: a, abajo: b, y0, y1 };
}

/** svg: el elemento <svg> del logo (en el DOM). Devuelve null si no hay nada que dibujar. */
export function crearCampoLogo(svg, { pxPorUnidad = 3, margen = 8, rango = 14 } = {}) {
  if (!svg) return null;
  const vbA = svg.viewBox && svg.viewBox.baseVal;
  const vb = vbA && vbA.width ? { x: vbA.x, y: vbA.y, w: vbA.width, h: vbA.height } : { x: 0, y: 0, w: 100, h: 126 };
  const piezas = [...svg.querySelectorAll(FORMAS)].filter((p) => !p.closest('defs, clipPath, mask, symbol, pattern') && trazado(p));
  if (!piezas.length) return null;

  let forma = null;
  const capas = [];
  for (const p of piezas) {
    const cs = getComputedStyle(p), op = opacidad(p, svg), clip = recorte(p, svg), m = matriz(p, svg);
    const relleno = cs.fill && cs.fill !== 'none' ? cs.fill : null;
    const trazo = cs.stroke && cs.stroke !== 'none' && parseFloat(cs.strokeWidth) > 0 ? cs.stroke : null;
    // (el grosor del trazo, escalado con el transform de la pieza)
    const dibujo = { d: trazado(p), m, clip, relleno: !!relleno, trazo: !!trazo,
      grosor: (parseFloat(cs.strokeWidth) || 1) * Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1,
      remate: cs.strokeLinecap || 'butt', union: cs.strokeLinejoin || 'miter' };
    if (relleno && !clip && !forma) {
      const id = idUrl(relleno);
      const g = id ? degradado(id, p, m) : null;
      const c = g ? null : color(relleno) || [0.03, 0.5, 0.6];
      forma = { dibujos: [dibujo], col: g || { arriba: c, abajo: c, y0: vb.y, y1: vb.y + vb.h }, opacidad: op };
      if (trazo) { const ct = color(trazo); if (ct) capas.push({ clave: trazo + '|' + op, color: ct, opacidad: op, dibujos: [Object.assign({}, dibujo, { relleno: false })] }); }
      continue;
    }
    const cssCol = trazo || relleno, col = color(cssCol) || [1, 1, 1];
    const clave = cssCol + '|' + op.toFixed(3);
    let capa = capas.find((c) => c.clave === clave);
    if (!capa) {
      if (capas.length >= 3) capa = capas[capas.length - 1];
      else { capa = { clave, color: col, opacidad: op, dibujos: [] }; capas.push(capa); }
    }
    capa.dibujos.push(dibujo);
  }
  if (!forma) return null;

  // Rasterizado de cada capa (cobertura con antialias)
  const ppu = pxPorUnidad, W = Math.ceil((vb.w + 2 * margen) * ppu), H = Math.ceil((vb.h + 2 * margen) * ppu);
  const lienzo = document.createElement('canvas');
  lienzo.width = W; lienzo.height = H;
  const ctx = lienzo.getContext('2d', { willReadFrequently: true });
  if (!ctx || typeof Path2D === 'undefined') return null;
  const cobertura = (dibujos) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.setTransform(ppu, 0, 0, ppu, (margen - vb.x) * ppu, (margen - vb.y) * ppu);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff';
    for (const dib of dibujos) {
      const camino = new Path2D();
      camino.addPath(new Path2D(dib.d), dib.m);
      ctx.save();
      if (dib.clip) { const c = new Path2D(); dib.clip.forEach((x) => c.addPath(new Path2D(x.d), x.m)); ctx.clip(c); }
      if (dib.relleno) ctx.fill(camino);
      if (dib.trazo) { ctx.lineWidth = dib.grosor; ctx.lineCap = dib.remate; ctx.lineJoin = dib.union; ctx.stroke(camino); }
      ctx.restore();
    }
    const px = ctx.getImageData(0, 0, W, H).data, cob = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) cob[i] = px[i * 4 + 3] / 255;
    return cob;
  };
  const canales = [forma.dibujos.map((d) => Object.assign({}, d, { relleno: true, trazo: false }))].concat(capas.map((c) => c.dibujos));
  const datos = new Uint16Array(W * H * 4);
  const lejos = DataUtils.toHalfFloat(rango);
  for (let i = 0; i < W * H * 4; i++) datos[i] = lejos;
  canales.forEach((dibujos, k) => {
    const sd = distancias(cobertura(dibujos), W, H);
    for (let i = 0; i < W * H; i++) datos[i * 4 + k] = DataUtils.toHalfFloat(Math.max(-rango, Math.min(rango, sd[i] / ppu)));
  });
  lienzo.width = lienzo.height = 1;

  const textura = new DataTexture(datos, W, H, RGBAFormat, HalfFloatType);
  Object.assign(textura, { minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping,
    generateMipmaps: false, flipY: false, needsUpdate: true });
  // El esmalte se ve bajo el agua: los colores del SVG (pensados para la pantalla) se aclaran un poco, pero
  // ninguna pieza pasa del albedo de un esmalte blanco (0,66; se escala el color entero, sin cambiar el tono):
  // con más, el logo parecía un rótulo retroiluminado
  const mezcla = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const esmalte = (c, k) => {
    const v = c.map((x) => x * k + 0.01), m = Math.max(...v);
    return m > 0.66 ? v.map((x) => x * 0.66 / m) : v;
  };
  return {
    textura,
    caja: [vb.x - margen, vb.y - margen, W / ppu, H / ppu],
    vb: [vb.x, vb.y, vb.w, vb.h],
    // El cuerpo, en el azul hondo del propio logo (el de abajo; luminancia ~0,06-0,08, un tercio de la del
    // gresite): bajo el agua, con su reflejo y la luz que dispersa, se lee por contraste, como un mosaico de
    // verdad, con su fila clara de contorno (glsl.js). Con el degradado tal cual, la punta salía del turquesa
    // del fondo y el logo era un fantasma
    arriba: esmalte(mezcla(forma.col.arriba, forma.col.abajo, 0.9), 0.55), abajo: esmalte(forma.col.abajo, 0.45), y0: forma.col.y0, y1: forma.col.y1,
    capas: capas.map((c) => ({ color: esmalte(c.color, 1), opacidad: c.opacidad })),
    liberar() { textura.dispose(); }
  };
}
