// Revisión técnica P1: contraste WCAG del texto que va sobre el agua (.agua-sec), medido en la página real.
// Para cada posición: se mide dónde está cada línea de texto, se pone el texto transparente (sin tocar la
// maqueta), se hace una captura y se calcula la luminancia relativa del fondo bajo cada línea.
// Uso: node contraste.mjs <url> <ancho> [movil] [reducido] <etiqueta> > salida.json
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire((process.env.AQF_PLAYWRIGHT || '/opt/node-tools').replace(/\/?$/, '/'));
const { chromium } = require('playwright');
const [url, anchoS, ...resto] = process.argv.slice(2);
const ancho = Number(anchoS), movil = resto.includes('movil'), reducido = resto.includes('reducido');
const etiqueta = resto.filter((x) => x !== 'movil' && x !== 'reducido')[0] || 'x';
const SAL = '/tmp/aqf-bloc/p01/revision/contraste/' + etiqueta;
fs.mkdirSync(SAL, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: ancho, height: movil ? 844 : 900 }, deviceScaleFactor: 1, isMobile: movil, hasTouch: movil, reducedMotion: reducido ? 'reduce' : 'no-preference' });
const page = await ctx.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 200)));
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
const listo = await page.evaluate(() => (window.AQF3D ? Promise.race([window.AQF3D.listoPromesa, new Promise((r) => setTimeout(() => r('tiempo agotado'), 120000))]) : 'sin AQF3D'));
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(3000);
// Posiciones: cada .agua-sec desde su principio, en pasos de 0,8 de la ventana
const posiciones = await page.evaluate(() => {
  const H = innerHeight, out = [];
  document.querySelectorAll('.agua-sec').forEach((s) => {
    const r = s.getBoundingClientRect(), a = r.top + scrollY, b = r.bottom + scrollY;
    for (let y = Math.max(0, a - 60); y < b - H * 0.3; y += Math.round(H * 0.8)) out.push({ sec: s.id, y: Math.round(y) });
  });
  return out;
});
const esperarPintado = () => page.evaluate(async () => {
  const A = window.Agua, n3 = A && A._nivel3;
  if (!n3) { await new Promise((r) => setTimeout(r, 1800)); return 'n1'; }
  const f0 = n3.info().fotogramas, t0 = performance.now();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  while (performance.now() - t0 < 40000) {
    await new Promise((r) => setTimeout(r, 300));
    if (n3.info().fotogramas >= f0 + (reduce ? 1 : 3)) break;
  }
  await new Promise((r) => setTimeout(r, 400));
  return n3.info().fotogramas - f0;
});
const resultados = [];
for (const p of posiciones) {
  await page.evaluate((y) => window.scrollTo(0, y), p.y);
  const pint = await esperarPintado();
  const bloques = await page.evaluate(() => {
    const H = innerHeight, W = innerWidth;
    // Lo fijo que tapa (cabecera, botón de WhatsApp, barra de llamadas): fuera de la medida
    const fijos = [...document.querySelectorAll('body *')].filter((el) => {
      const cs = getComputedStyle(el); if (!(cs.position === 'fixed' || cs.position === 'sticky')) return false;
      if (el.closest('.agua')) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.05;
    }).map((el) => el.getBoundingClientRect());
    const choca = (r) => fijos.some((f) => r.left < f.right && r.right > f.left && r.top < f.bottom && r.bottom > f.top);
    const conFondo = (el, sec) => {
      for (let n = el; n && n !== sec; n = n.parentElement) {
        const cs = getComputedStyle(n);
        const m = cs.backgroundColor.match(/rgba?\(([^)]+)\)/); const alfa = m ? (m[1].split(',')[3] !== undefined ? parseFloat(m[1].split(',')[3]) : 1) : 0;
        if (alfa >= 0.5 || (cs.backgroundImage !== 'none' && !/gradient/.test(cs.backgroundImage))) return true;
        if (n.matches('button, .boton, .btn, input, select, textarea, .panel-claro, .seco, dialog')) return true;
      }
      return false;
    };
    const opacidad = (el) => { let o = 1; for (let n = el; n; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity); return o; };
    const out = [];
    document.querySelectorAll('.agua-sec').forEach((sec) => {
      const rs = sec.getBoundingClientRect(); if (rs.bottom < 0 || rs.top > H) return;
      const tw = document.createTreeWalker(sec, NodeFilter.SHOW_TEXT, { acceptNode: (t) => (t.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
      const porEl = new Map();
      for (let t = tw.nextNode(); t; t = tw.nextNode()) {
        const el = t.parentElement; if (!el) continue;
        const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
        if (el.closest('[aria-hidden="true"]') && !el.closest('.hero__titulo, h1')) { /* decorativo: igual se mide si se ve */ }
        if (conFondo(el, sec) || opacidad(el) < 0.3) continue;
        const rg = document.createRange(); rg.selectNodeContents(t);
        const rects = [...rg.getClientRects()].filter((r) => r.width > 2 && r.height > 4 && r.top >= 0 && r.bottom <= H && r.left >= 0 && r.right <= W && !choca(r));
        if (!rects.length) continue;
        const k = porEl.get(el) || { el, rects: [] }; k.rects.push(...rects.map((r) => [r.left, r.top, r.width, r.height])); porEl.set(el, k);
      }
      for (const { el, rects } of porEl.values()) {
        const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize), fw = parseInt(cs.fontWeight, 10) || 400;
        out.push({ sec: sec.id, que: el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : ''),
          texto: el.textContent.replace(/\s+/g, ' ').trim().slice(0, 40), color: cs.color, sombra: cs.textShadow !== 'none',
          fs, fw, grande: fs >= 24 || (fs >= 18.66 && fw >= 700), rects });
      }
    });
    return out;
  });
  if (!bloques.length) continue;
  await page.addStyleTag({ content: '.agua-sec, .agua-sec * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; text-decoration-color: transparent !important; }' }).then((h) => page.evaluate((el) => el.setAttribute('data-revision', '1'), h));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const png = await page.screenshot({ type: 'png' });
  fs.writeFileSync(`${SAL}/sin-texto-${String(p.y).padStart(5, '0')}.png`, png);
  await page.evaluate(() => document.querySelectorAll('style[data-revision]').forEach((s) => s.remove()));
  const medidas = await page.evaluate(async ({ b64, bloques }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const L = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    const cr = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    return bloques.map((bq) => {
      const m = bq.color.match(/[\d.]+/g).map(Number); const Lt = L(m[0], m[1], m[2]);
      const ls = [];
      for (const [l, t, w, h] of bq.rects) {
        const d = x.getImageData(Math.round(l), Math.round(t), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))).data;
        for (let i = 0; i < d.length; i += 4) ls.push(L(d[i], d[i + 1], d[i + 2]));
      }
      ls.sort((a, b) => a - b);
      const q = (p) => ls[Math.min(ls.length - 1, Math.floor(p * ls.length))];
      const claro = Lt > q(0.5);
      const med = cr(Lt, q(0.5)), peor = claro ? cr(Lt, q(0.9)) : cr(Lt, q(0.1));
      const min = (bq.grande ? 3 : 4.5);
      return { sec: bq.sec, que: bq.que, texto: bq.texto, fs: bq.fs, grande: bq.grande, sombra: bq.sombra, color: bq.color,
        mediana: +med.toFixed(2), p90: +peor.toFixed(2), cumpleMediana: med >= min, cumpleP90: peor >= min, px: ls.length };
    });
  }, { b64: png.toString('base64'), bloques });
  resultados.push({ y: p.y, sec: p.sec, pintado: pint, medidas });
}
const todas = resultados.flatMap((r) => r.medidas.map((m) => ({ y: r.y, ...m })));
const fallanMediana = todas.filter((m) => !m.cumpleMediana);
const fallanP90 = todas.filter((m) => !m.cumpleP90);
const peores = [...todas].sort((a, b) => a.mediana - b.mediana).slice(0, 12);
console.log(JSON.stringify({ url, ancho, movil, reducido, listo: listo && listo.estado, posiciones: posiciones.length, bloques: todas.length,
  fallanMediana, fallanP90: fallanP90.map(({ y, sec, que, texto, fs, mediana, p90, sombra }) => ({ y, sec, que, texto, fs, mediana, p90, sombra })),
  peores: peores.map(({ y, sec, que, texto, fs, mediana, p90 }) => ({ y, sec, que, texto, fs, mediana, p90 })), errores, resultados }, null, 1));
await browser.close();
