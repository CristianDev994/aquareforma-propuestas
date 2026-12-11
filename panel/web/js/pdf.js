// PDF del presupuesto, hecho en el navegador con pdf-lib (MIT, vendor/pdf-lib). A4 y Helvetica, una de las
// fuentes estándar del PDF: el archivo pesa poco y se ve igual en cualquier visor. La Helvetica del PDF solo
// sabe escribir el juego de caracteres WinAnsi (español, neerlandés y demás lenguas de Europa occidental);
// lo demás se sustituye (flechas, símbolos) o se quita (emojis).
import { totales, pagos as calcPagos, importe, IVA, NOTA_ISP } from './calculos.js';
import { euros, numero, fechaCorta, sumarDias } from './formato.js';

const ANCHO = 595.28, ALTO = 841.89;
const M = { izq: 46, der: 46, sup: 44, inf: 60 };
const UTIL = ANCHO - M.izq - M.der;
// Paleta de Aquareforma (docs/contexto.md §5)
const C = {
  abismo: [5, 48, 74], piscina: [10, 110, 158], turquesa: [30, 184, 201], espuma: [221, 246, 247],
  gresite: [246, 251, 252], junta: [201, 214, 218], texto: [22, 36, 48], gris: [84, 101, 114], blanco: [255, 255, 255],
  zebra: [243, 249, 250]
};

const SUSTITUTOS = {
  '→': '->', '←': '<-', '↔': '<->', '⇒': '=>', '≤': '<=', '≥': '>=', '≈': '~',
  '−': '-', '‐': '-', '‑': '-', '⁃': '-', '✓': '', '✔': '', '✅': '', '☑': '',
  ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ', '​': '', '­': '', '﻿': '',
  '\t': '    ', '′': "'", '″': '"', '¹': '1', '⁰': '0', '⁴': '4'
};

let libPromesa = null;
function cargarLib() {
  if (!libPromesa) libPromesa = import('../vendor/pdf-lib/pdf-lib.esm.min.js').catch((e) => { libPromesa = null; throw e; });
  return libPromesa;
}
/** Para cargar pdf-lib de antemano (al abrir un presupuesto), y que el PDF salga al momento. */
export function precargar() { cargarLib().catch(() => {}); }

/** Logo provisional de la web (la gota con la casa y las olas) pasado a PNG. */
export async function logoProvisional() {
  const url = new URL('../img/logo-aquareforma.svg', import.meta.url);
  const svg = await (await fetch(url)).text();
  return svgAPng(svg, 480);
}

/** SVG (texto) → PNG en data URL, con el ancho dado y la proporción de su viewBox. */
export async function svgAPng(svg, ancho = 480) {
  const vb = /viewBox="\s*([\d.-]+)[\s,]+([\d.-]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(svg);
  const prop = vb ? Number(vb[4]) / Number(vb[3]) : 1;
  const alto = Math.round(ancho * prop);
  const conTam = svg.replace(/<svg\b/, `<svg width="${ancho}" height="${alto}"`);
  const url = URL.createObjectURL(new Blob([conTam], { type: 'image/svg+xml' }));
  try {
    const img = await cargarImagen(url);
    const c = document.createElement('canvas');
    c.width = ancho; c.height = alto;
    c.getContext('2d').drawImage(img, 0, 0, ancho, alto);
    return c.toDataURL('image/png');
  } finally { URL.revokeObjectURL(url); }
}

/** Carga una imagen (con onload: decode() falla con algunos SVG en Safari). */
export function cargarImagen(url) {
  return new Promise((ok, mal) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => mal(new Error('No se pudo leer la imagen'));
    img.src = url;
  });
}

function envolver(texto, f, tam, ancho) {
  const lineas = [];
  for (const parrafo of String(texto ?? '').split('\n')) {
    let linea = '';
    for (let w of parrafo.split(/ +/)) {
      while (w && f.widthOfTextAtSize(w, tam) > ancho) {          // palabra más larga que la columna: se parte
        let i = w.length - 1;
        while (i > 1 && f.widthOfTextAtSize(w.slice(0, i), tam) > ancho) i--;
        if (linea) { lineas.push(linea); linea = ''; }
        lineas.push(w.slice(0, i));
        w = w.slice(i);
      }
      const prueba = linea ? linea + ' ' + w : w;
      if (f.widthOfTextAtSize(prueba, tam) <= ancho) linea = prueba;
      else { lineas.push(linea); linea = w; }
    }
    lineas.push(linea);
  }
  return lineas;
}

/**
 * Crea el PDF. p: presupuesto; a: ajustes; logo y firma: data URL en PNG (o null).
 * Devuelve un Uint8Array.
 */
export async function crearPDF(p, a, { logo = null } = {}) {
  const { PDFDocument, StandardFonts, rgb } = await cargarLib();
  const col = (c) => rgb(c[0] / 255, c[1] / 255, c[2] / 255);
  const doc = await PDFDocument.create();
  const F = await doc.embedFont(StandardFonts.Helvetica);
  const FB = await doc.embedFont(StandardFonts.HelveticaBold);
  const FI = await doc.embedFont(StandardFonts.HelveticaOblique);

  // Caracteres que sabe escribir la fuente
  const juego = new Set(F.getCharacterSet());
  const L = (s) => {
    let out = '';
    for (const ch of String(s ?? '').normalize('NFC').replace(/\r\n?/g, '\n')) {
      if (ch === '\n') { out += ch; continue; }
      if (juego.has(ch.codePointAt(0))) { out += ch; continue; }
      if (ch in SUSTITUTOS) { out += SUSTITUTOS[ch]; continue; }
      const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
      if (base && base !== ch && [...base].every((c) => juego.has(c.codePointAt(0)))) { out += base; continue; }
      if (/\p{Extended_Pictographic}|\p{Mark}/u.test(ch) || ch.codePointAt(0) > 0xFFFF) continue;
      out += '?';
    }
    return out;
  };

  const titulo = L(a.tituloDoc || 'Presupuesto');
  const fem = /ción$/i.test(a.tituloDoc || '');   // «Cotización»: «Esta cotización es válida…»
  const num = L(p.numero || '');
  const empresa = L(a.empresa || 'Aquareforma');
  doc.setTitle(`${titulo} ${num}`.trim() + (p.cliente?.nombre ? ` · ${L(p.cliente.nombre)}` : ''));
  doc.setAuthor(empresa);
  doc.setSubject(L(p.titulo || ''));
  doc.setCreator(`${empresa} · Presupuestos`);
  doc.setProducer(`${empresa} · Presupuestos (pdf-lib)`);
  doc.setLanguage('es-ES');
  doc.setCreationDate(new Date());
  doc.setModificationDate(new Date());

  const imgLogo = logo ? await doc.embedPng(logo).catch(() => null) : null;
  const imgFirma = a.firma ? await doc.embedPng(a.firma).catch(() => null) : null;

  const paginas = [];
  let pg, y;

  const texto = (s, x, yy, { tam = 9.5, f = F, color = C.texto } = {}) => {
    const t = L(s);
    if (t) pg.drawText(t, { x, y: yy, size: tam, font: f, color: col(color) });
  };
  const derecha = (s, xDer, yy, o = {}) => {
    const t = L(s), f = o.f || F, tam = o.tam || 9.5;
    texto(t, xDer - f.widthOfTextAtSize(t, tam), yy, o);
  };
  const rect = (x, yy, w, h, color) => pg.drawRectangle({ x, y: yy, width: w, height: h, color: col(color) });
  const linea = (x1, y1, x2, y2, color = C.junta, grosor = 0.7) =>
    pg.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: grosor, color: col(color) });

  function cabeceraCorta() {
    texto(empresa, M.izq, ALTO - 30, { f: FB, tam: 9, color: C.abismo });
    derecha(`${titulo} nº ${num}`, ANCHO - M.der, ALTO - 30, { tam: 9, color: C.gris });
    linea(M.izq, ALTO - 38, ANCHO - M.der, ALTO - 38, C.turquesa, 0.8);
    y = ALTO - 58;
  }
  function nuevaPagina() {
    pg = doc.addPage([ANCHO, ALTO]);
    paginas.push(pg);
    y = ALTO - M.sup;
    if (paginas.length > 1) cabeceraCorta();
  }
  const sitio = (alto) => { if (y - alto < M.inf) { nuevaPagina(); return true; } return false; };

  // Párrafo con saltos de página línea a línea
  function parrafo(s, { tam = 9.5, f = F, color = C.texto, x = M.izq, ancho = UTIL, inter = 1.38, sangria = '' } = {}) {
    const lineas = envolver(L(s), f, tam, ancho - (sangria ? f.widthOfTextAtSize(sangria, tam) : 0));
    lineas.forEach((ln, i) => {
      sitio(tam * inter);
      // viñeta en la primera línea; las demás, alineadas con el texto
      const pre = sangria && i === 0 ? sangria : '';
      const dx = sangria && i > 0 ? f.widthOfTextAtSize(sangria, tam) : 0;
      texto(pre + ln, x + dx, y - tam * 0.8, { tam, f, color });
      y -= tam * inter;
    });
  }
  function tituloSeccion(s, { antes = 16 } = {}) {
    sitio(antes + 64);          // que el título no se quede solo al pie: con él, la cabecera de la tabla y una fila
    y -= antes;
    texto(s, M.izq, y - 11 * 0.8, { f: FB, tam: 11, color: C.abismo });
    y -= 11 * 1.25 + 5;
  }

  /* ── Cabecera de la primera página ── */
  nuevaPagina();
  const altoLogo = 54;
  let xTexto = M.izq;
  if (imgLogo) {
    const w = Math.min(150, imgLogo.width * (altoLogo / imgLogo.height));
    pg.drawImage(imgLogo, { x: M.izq, y: y - altoLogo, width: w, height: altoLogo });
    xTexto = M.izq + w + 12;
  }
  texto(empresa, xTexto, y - 22, { f: FB, tam: 17, color: C.abismo });
  if (a.lema) texto(a.lema, xTexto, y - 37, { tam: 10, color: C.piscina });
  const datosEmpresa = [
    a.titular,
    a.documento ? `NIF/NIE: ${a.documento}` : '',
    a.direccion,
    a.telefono ? `Tel. ${a.telefono}` : '',
    a.email,
    a.web
  ].filter(Boolean);
  let yd = y - 8;
  for (const d of datosEmpresa) { for (const ln of envolver(L(d), F, 8.5, 210)) { derecha(ln, ANCHO - M.der, yd, { tam: 8.5, color: C.gris }); yd -= 11; } }
  y = Math.min(y - altoLogo, yd + 4) - 12;
  linea(M.izq, y, ANCHO - M.der, y, C.turquesa, 1.4);
  y -= 24;

  /* ── Título, número y fechas ── */
  texto(titulo.toUpperCase(), M.izq, y - 16, { f: FB, tam: 21, color: C.abismo });
  derecha(`Nº ${num}`, ANCHO - M.der, y - 9, { f: FB, tam: 11.5, color: C.abismo });
  const fechas = [p.fecha ? `Fecha: ${fechaCorta(p.fecha)}` : '', p.fecha && p.validez ? `${fem ? 'Válida' : 'Válido'} hasta: ${fechaCorta(sumarDias(p.fecha, p.validez))}` : ''].filter(Boolean);
  fechas.forEach((s, i) => derecha(s, ANCHO - M.der, y - 23 - i * 11.5, { tam: 9, color: C.gris }));
  y -= Math.max(30, 23 + fechas.length * 11.5);
  if (p.titulo) {
    y -= 6;
    for (const ln of envolver(L(p.titulo), FB, 12.5, UTIL)) { texto(ln, M.izq, y - 10, { f: FB, tam: 12.5, color: C.piscina }); y -= 16; }
  }
  y -= 12;

  /* ── Cliente y obra ── */
  const cli = p.cliente || {}, ob = p.obra || {};
  const lugar = [cli.direccion, cli.poblacion].filter(Boolean).join(', ');
  const cajas = [
    { titulo: 'Cliente', filas: [['Nombre', cli.nombre], ['DNI/NIE/CIF', cli.documento], ['Teléfono', cli.telefono], ['Correo', cli.email]] },
    { titulo: 'Obra', filas: [['Lugar', lugar], ['Comienzo', ob.comienzo], ['Plazo', ob.plazo], ['Entrega', ob.entrega]] }
  ];
  const gap = 14, wCaja = (UTIL - gap) / 2, etq = 62, pad = 10;
  const prepCaja = (cj) => {
    const filas = cj.filas.filter((f) => String(f[1] || '').trim()).map(([k, v]) => ({ k, lineas: envolver(L(v), F, 9.5, wCaja - pad * 2 - etq - 4) }));
    const alto = pad + 14 + (filas.length ? filas.reduce((s, f) => s + f.lineas.length * 12.5 + 2, 0) : 13) + pad - 2;
    return { ...cj, filas, alto };
  };
  const pc = cajas.map(prepCaja).filter((cj) => cj.filas.length);   // una caja vacía no sale
  const altoCajas = pc.length ? Math.max(...pc.map((c) => c.alto)) : 0;
  if (pc.length) sitio(altoCajas);
  pc.forEach((cj, i) => {
    const x = M.izq + i * (wCaja + gap);
    rect(x, y - altoCajas, wCaja, altoCajas, C.gresite);
    rect(x, y - altoCajas, 3, altoCajas, C.turquesa);
    texto(cj.titulo.toUpperCase(), x + pad + 2, y - pad - 7, { f: FB, tam: 8, color: C.piscina });
    let yy = y - pad - 14 - 9;
    for (const f of cj.filas) {
      texto(f.k, x + pad + 2, yy, { tam: 8, color: C.gris });
      f.lineas.forEach((ln, j) => texto(ln, x + pad + 2 + etq, yy - j * 12.5, { tam: 9.5 }));
      yy -= f.lineas.length * 12.5 + 2;
    }
  });
  y -= altoCajas;

  /* ── Descripción ── */
  if (String(ob.descripcion || '').trim()) {
    tituloSeccion('Descripción de la obra');
    parrafo(ob.descripcion);
  }

  /* ── Tablas ── */
  const cerrado = p.modoPrecio === 'cerrado';
  function tabla(cols, filas, { cabecera = true } = {}) {
    const fijos = cols.reduce((s, c) => s + (c.ancho || 0), 0);
    cols.forEach((c) => { if (!c.ancho) c.w = UTIL - fijos; else c.w = c.ancho; });
    const padX = 5, padY = 4, tam = 9, inter = 12;
    const dibujarCabecera = () => {
      const h = 17;
      sitio(h + 20);
      rect(M.izq, y - h, UTIL, h, C.abismo);
      let x = M.izq;
      for (const c of cols) {
        const t = c.titulo || '';
        if (c.alinear === 'der') derecha(t, x + c.w - padX, y - 11.5, { f: FB, tam: 8, color: C.blanco });
        else texto(t, x + padX, y - 11.5, { f: FB, tam: 8, color: C.blanco });
        x += c.w;
      }
      y -= h;
    };
    if (cabecera) dibujarCabecera();
    filas.forEach((fila, i) => {
      const celdas = cols.map((c) => {
        const v = L(c.valor(fila) ?? '');
        const f = c.negrita ? FB : F;
        return { c, f, lineas: c.envolver === false ? [v] : envolver(v, f, tam, c.w - padX * 2) };
      });
      const h = Math.max(...celdas.map((x) => x.lineas.length)) * inter + padY * 2 - 3;
      if (y - h < M.inf) { nuevaPagina(); if (cabecera) dibujarCabecera(); }
      if (i % 2 === 1) rect(M.izq, y - h, UTIL, h, C.zebra);
      let x = M.izq;
      for (const { c, f, lineas } of celdas) {
        lineas.forEach((ln, j) => {
          const yy = y - padY - tam * 0.8 - j * inter;
          const color = c.color ? c.color(fila) : C.texto;
          if (c.alinear === 'der') derecha(ln, x + c.w - padX, yy, { f, tam, color });
          else texto(ln, x + padX, yy, { f, tam, color });
        });
        x += c.w;
      }
      linea(M.izq, y - h, ANCHO - M.der, y - h, C.junta, 0.5);
      y -= h;
    });
  }
  const cant = (it) => (it.cant === null || it.cant === undefined || it.cant === '' ? '' : numero(it.cant, 3));
  const conCant = (lista) => lista.some((it) => cant(it) !== '' || String(it.ud || '').trim());
  /* Solo las columnas que dicen algo: sin cantidades no hay «Cant.» ni «Ud.», y con
     precio cerrado no se repite «Incluido» en cada fila (lo dice el título). */
  const colsPartidas = (nombre, lista) => {
    const cols = [{ titulo: nombre, valor: (it) => it.desc }];
    if (conCant(lista)) {
      cols.push({ titulo: 'Cant.', ancho: 52, alinear: 'der', valor: cant });
      cols.push({ titulo: 'Ud.', ancho: 46, valor: (it) => it.ud });
    }
    if (!cerrado) {
      // sin cantidades, el precio de cada partida es su importe: no se repite
      if (conCant(lista) && lista.some((it) => importe(it) !== null)) {
        cols.push({ titulo: 'Precio', ancho: 70, alinear: 'der', valor: (it) => (importe(it) === null ? '' : euros(Number(it.precio))) });
      }
      cols.push({ titulo: 'Importe', ancho: 78, alinear: 'der', negrita: true, valor: (it) => (importe(it) === null ? 'Incluido' : euros(importe(it))),
        color: (it) => (importe(it) === null ? C.piscina : C.texto) });
    }
    return cols;
  };
  const llenas = (lista) => (lista || []).filter((it) => String(it.desc || '').trim());
  const trabajos = llenas(p.trabajos), materiales = llenas(p.materiales), opcionales = llenas(p.opcionales);
  if (trabajos.length) { tituloSeccion(cerrado ? 'Trabajos incluidos en el precio' : 'Trabajos'); tabla(colsPartidas('Trabajo', trabajos), trabajos); }
  if (materiales.length) { tituloSeccion(cerrado ? 'Materiales incluidos en el precio' : 'Materiales y metraje'); tabla(colsPartidas('Material', materiales), materiales); }

  /* ── Precio ── */
  const t = totales(p);
  const filasTotal = [];
  if (t.modo === 'aparte') {
    filasTotal.push([cerrado ? 'Precio de la obra' : 'Suma de las partidas', euros(t.base)]);
  } else {
    filasTotal.push(['Base imponible', euros(t.base)]);
    filasTotal.push([t.modo === 'isp' ? 'IVA (inversión del sujeto pasivo)' : `IVA (${t.tipo} %)`, euros(t.cuota || 0)]);
  }
  const etiquetaTotal = t.modo === 'aparte' ? 'Total (IVA no incluido)' : 'Total';
  {
    const wT = 268, xT = ANCHO - M.der - wT, hFila = 17;
    const alto = filasTotal.length * hFila + 26 + 8;
    sitio(alto + 22);
    y -= 14;
    for (const [k, v] of filasTotal) {
      texto(k, xT + 8, y - 12, { tam: 9.5, color: C.gris });
      derecha(v, ANCHO - M.der - 8, y - 12, { tam: 9.5 });
      linea(xT, y - hFila, ANCHO - M.der, y - hFila, C.junta, 0.5);
      y -= hFila;
    }
    y -= 4;
    rect(xT, y - 26, wT, 26, C.abismo);
    texto(etiquetaTotal, xT + 8, y - 17, { f: FB, tam: 10.5, color: C.blanco });
    derecha(euros(t.total), ANCHO - M.der - 8, y - 17.5, { f: FB, tam: 13, color: C.blanco });
    y -= 26;
    if (t.modo === 'isp') { y -= 8; parrafo(NOTA_ISP, { tam: 8, color: C.gris, x: xT, ancho: wT }); }
  }

  /* ── Mejoras opcionales ── */
  if (opcionales.length) {
    tituloSeccion('Mejoras opcionales (no incluidas en el precio)', { antes: 22 });
    tabla([
      { titulo: 'Mejora', valor: (it) => it.desc },
      { titulo: t.modo === 'sumar21' || t.modo === 'sumar10' ? 'Precio (sin IVA)' : 'Precio', ancho: 100, alinear: 'der', negrita: true,
        valor: (it) => (importe(it) === null ? 'A consultar' : euros(importe(it))) }
    ], opcionales);
    const nota = t.modo === 'sumar21' || t.modo === 'sumar10' ? `A estos precios se suma el IVA (${t.tipo} %).` : t.modo === 'aparte' ? 'IVA no incluido.' : '';
    if (nota) { y -= 5; parrafo(nota, { tam: 8, color: C.gris }); }
  }

  /* ── Forma de pago ── */
  const pg2 = calcPagos(p, t);
  if (pg2.filas.length) {
    tituloSeccion('Forma de pago', { antes: 22 });
    tabla([
      { titulo: '%', ancho: 44, alinear: 'der', negrita: true, valor: (x) => (x.pct || x.pct === 0 ? numero(x.pct) + ' %' : '') },
      { titulo: 'Cuándo', valor: (x) => x.desc },
      { titulo: 'Importe', ancho: 92, alinear: 'der', valor: (x) => euros(x.importe) }
    ], pg2.filas);
  }

  /* ── Garantía y condiciones ── */
  const condiciones = String(p.condiciones || '').split('\n').map((s) => s.trim()).filter(Boolean);
  const validez = p.fecha && p.validez ? `${fem ? 'Esta' : 'Este'} ${titulo.toLowerCase()} es ${fem ? 'válida' : 'válido'} hasta el ${fechaCorta(sumarDias(p.fecha, p.validez))}.` : '';
  const ALTO_FIRMAS = 118 + 26;
  // Condiciones y firmas van juntas: si no caben en lo que queda de página pero sí en una entera, pasan las
  // dos a la siguiente (así la firma nunca se queda sola en una hoja, y no sale ninguna página de más).
  {
    const ancho = UTIL - F.widthOfTextAtSize('•  ', 9.5);
    let alto = 22 + 11 * 1.25 + 5;
    if (String(p.garantia || '').trim()) alto += envolver(L(p.garantia), FB, 9.5, UTIL).length * 9.5 * 1.38 + 3;
    for (const c of [...condiciones, validez].filter(Boolean)) alto += envolver(L(c), F, 9.5, ancho).length * 9.5 * 1.38 + 1.5;
    if (String(a.pie || '').trim()) alto += 4 + envolver(L(a.pie), F, 9, UTIL).length * 9 * 1.38;
    if (y - (alto + ALTO_FIRMAS) < M.inf && alto + ALTO_FIRMAS < ALTO - 58 - M.inf) nuevaPagina();
  }
  if (String(p.garantia || '').trim() || condiciones.length || validez || a.pie) {
    tituloSeccion('Garantía y condiciones', { antes: 22 });
    if (String(p.garantia || '').trim()) { parrafo(p.garantia, { f: FB, tam: 9.5, color: C.abismo }); y -= 3; }
    for (const c of [...condiciones, validez].filter(Boolean)) { parrafo(c, { sangria: '•  ' }); y -= 1.5; }
    if (String(a.pie || '').trim()) { y -= 4; parrafo(a.pie, { tam: 9, color: C.gris }); }
  }

  /* ── Firmas ── */
  {
    const alto = ALTO_FIRMAS - 26;
    sitio(ALTO_FIRMAS);
    y -= 26;
    const wF = (UTIL - 30) / 2;
    const xA = M.izq, xB = M.izq + wF + 30;
    texto(`Por ${empresa}`, xA, y - 9, { f: FB, tam: 9.5, color: C.abismo });
    texto('Leído y conforme: el cliente', xB, y - 9, { f: FB, tam: 9.5, color: C.abismo });
    const yLinea = y - 78;
    if (imgFirma) {
      const h = 54, w = Math.min(wF - 10, imgFirma.width * (h / imgFirma.height));
      pg.drawImage(imgFirma, { x: xA, y: yLinea + 3, width: w, height: h });
    }
    linea(xA, yLinea, xA + wF, yLinea, C.gris, 0.6);
    texto(a.titular || '', xA, yLinea - 12, { tam: 9 });
    const campos = [['Nombre', cli.nombre], ['DNI/NIE', cli.documento], ['Firma', ''], ['Fecha', '']];
    campos.forEach(([k, v], i) => {
      const yy = y - 30 - i * 21;
      texto(k + ':', xB, yy, { tam: 8.5, color: C.gris });
      linea(xB + 48, yy - 2, xB + wF, yy - 2, C.junta, 0.6);
      if (v) texto(v, xB + 52, yy + 1, { tam: 9 });
    });
    y -= alto;
  }

  /* ── Anexo: planos y fotos ── */
  const imagenes = (p.imagenes || []).filter((im) => im && im.src);
  if (imagenes.length) {
    nuevaPagina();
    texto('Anexo: planos y fotos', M.izq, y - 12, { f: FB, tam: 13, color: C.abismo });
    y -= 30;
    for (const im of imagenes) {
      let img = null;
      try { img = /^data:image\/png/i.test(im.src) ? await doc.embedPng(im.src) : await doc.embedJpg(im.src); } catch (e) { img = null; }
      if (!img) continue;
      const maxAlto = ALTO - M.sup - M.inf - 90;
      let w = UTIL, h = img.height * (w / img.width);
      if (h > maxAlto) { h = maxAlto; w = img.width * (h / img.height); }
      const pie = String(im.pie || '').trim();
      sitio(h + (pie ? 26 : 10));
      pg.drawImage(img, { x: M.izq + (UTIL - w) / 2, y: y - h, width: w, height: h });
      y -= h + 6;
      if (pie) parrafo(pie, { tam: 9, color: C.gris, f: FI });
      y -= 14;
    }
  }

  /* ── Pie de cada página ── */
  const pie = [empresa, a.lema, a.telefono ? `Tel. ${a.telefono}` : '', a.email].filter(Boolean).join('  ·  ');
  paginas.forEach((hoja, i) => {
    pg = hoja;
    linea(M.izq, 40, ANCHO - M.der, 40, C.junta, 0.6);
    texto(pie, M.izq, 28, { tam: 7.5, color: C.gris });
    derecha(`${titulo} ${num}  ·  Página ${i + 1} de ${paginas.length}`, ANCHO - M.der, 28, { tam: 7.5, color: C.gris });
  });

  return doc.save();
}
