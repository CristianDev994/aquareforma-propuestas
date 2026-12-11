// Capturas del panel con datos de ejemplo (para enseñarlo o para una guía): el inicio en el ordenador (1440 × 900),
// la puerta con el PIN en el móvil (390 × 844) y el inicio entero en el móvil.
// Las fechas van respecto a hoy, para que «Para hoy» tenga de todo. Salida en OUT.
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:8787/';
const OUT = process.env.OUT || '/tmp/aqf-bloc/panel/capturas';
fs.mkdirSync(OUT, { recursive: true });

const EJEMPLOS = [
  // pl: plantilla · hace: días desde la fecha del presupuesto · enviado/respuesta: hace cuántos días · empieza: dentro de cuántos días
  { pl: 'piscina-nueva', pob: 'Mijas', precio: 22385, estado: 'aceptado', hace: 24, enviado: 22, respuesta: 12, empieza: 6 },
  { pl: 'bano', pob: 'Fuengirola', precio: 6480, estado: 'enviado', hace: 5, enviado: 5 },
  { pl: 'reforma-piscina', pob: 'Benalmádena', precio: 8900, estado: 'enviado', hace: 27, enviado: 27 },
  { pl: 'mantenimiento-piscina', pob: 'Marbella', precio: 1150, estado: 'borrador', hace: 3 },
  { pl: 'cocina', pob: 'Coín', precio: 9740, estado: 'rechazado', hace: 16, enviado: 15, respuesta: 9 },
  { pl: 'impermeabilizacion', pob: 'Alhaurín de la Torre', precio: 3260, estado: 'aceptado', hace: 8, enviado: 8, respuesta: 2, empieza: 40 },
  { pl: 'integral', pob: 'Málaga', precio: 38500, estado: 'enviado', hace: 1, enviado: 1 }
];

async function preparar(page) {
  await page.goto(BASE);
  await page.click('text=Empezar');
  await page.waitForSelector('h1:text("Elige un PIN")');
  await page.keyboard.type('135792', { delay: 20 });
  await page.waitForSelector('h1:text("Repite el PIN")');
  await page.keyboard.type('135792', { delay: 20 });
  await page.waitForSelector('h1:text("Tu llave de emergencia")', { timeout: 20000 });
  const g7 = await page.$$eval('.llave-grupo', (gs) => gs[6].lastChild.textContent);
  await page.click('text=Ya la he apuntado');
  await page.fill('.campo-llave', g7);
  await page.click('button:text("Comprobar")');
  await page.waitForFunction(() => !document.body.classList.contains('cerrado') && !document.querySelector('#principal .puerta'));
  await page.evaluate(async (ejemplos) => {
    const D = await import('./js/datos.js');
    const { PLANTILLAS } = await import('./js/plantillas.js');
    const lienzo = document.createElement('canvas');
    lienzo.width = 240; lienzo.height = 80;
    const c = lienzo.getContext('2d');
    c.strokeStyle = '#05304A'; c.lineWidth = 3; c.beginPath(); c.moveTo(14, 54); c.bezierCurveTo(60, 8, 90, 78, 130, 34); c.bezierCurveTo(160, 6, 190, 64, 226, 30); c.stroke();
    const a0 = await D.leerAjustes();
    await D.guardarAjustes({ ...a0, titular: 'Diego', documento: 'X0000000X', firma: lienzo.toDataURL('image/png') });
    const a = await D.leerAjustes();
    const dia = (n) => new Date(Date.now() + n * 86400000);
    const iso = (n) => dia(n).toISOString();
    const fecha = (n) => { const d = dia(n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const texto = (n) => { const d = dia(n); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; };
    for (const [i, e] of ejemplos.entries()) {
      const pl = PLANTILLAS.find((x) => x.id === e.pl);
      const datos = pl.crear();
      const p = D.presupuestoVacio(a);
      p.plantilla = pl.id;
      p.titulo = datos.titulo || '';
      p.obra = { ...p.obra, ...(datos.obra || {}) };
      p.trabajos = datos.trabajos || [];
      p.materiales = datos.materiales || [];
      p.pagos = datos.pagos || [];
      p.fecha = fecha(-e.hace);
      p.creado = iso(-e.hace);
      p.numero = await D.siguienteNumero(a, p.fecha);
      a.contador = { ...a.contador, [p.fecha.slice(0, 4)]: Number(p.numero.split('-')[1]) };
      p.cliente = { ...p.cliente, nombre: 'Cliente de ejemplo', telefono: `600 000 00${i + 1}`, poblacion: e.pob };
      p.precioCerrado = e.precio;
      p.estado = e.estado;
      p.enviado = e.enviado != null ? iso(-e.enviado) : '';
      p.respuesta = e.respuesta != null ? iso(-e.respuesta) : '';
      if (e.empieza != null) p.obra.comienzo = texto(e.empieza);
      p.actualizado = iso(-Math.min(e.hace, e.respuesta ?? e.enviado ?? e.hace));
      await D.guardar(p, { tocar: false });
    }
    await D.guardarAjustes(a);
    localStorage.setItem('aqf-presupuestos-ultima-copia', new Date().toISOString());
  }, EJEMPLOS);
}

async function principal() {
  const browser = await chromium.launch();
  const errores = [];
  // Ordenador: el inicio
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  // Sin la huella del propio ordenador (Windows Hello, Touch ID): si no, el panel la ofrece al empezar
  await ctx.addInitScript(() => { if (window.PublicKeyCredential) PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => false; });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  page.on('pageerror', (e) => errores.push(e.message));
  await preparar(page);
  // Se vuelve a abrir el panel para que lea los ajustes y los presupuestos de ejemplo
  await page.goto(BASE + '#/');
  await page.reload();
  await page.waitForSelector('h1:text("Tu panel de presupuestos")');
  await page.keyboard.type('135792', { delay: 20 });
  await page.waitForFunction(() => !document.body.classList.contains('cerrado') && !document.querySelector('#principal .puerta'));
  await page.waitForSelector('.tareas');
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.getElementById('tostada')?.classList.remove('visible'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/presupuestos-escritorio.png` });
  // Móvil: la puerta (el mismo panel, cerrado)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#btn-cerrar');
  await page.waitForSelector('h1:text("Tu panel de presupuestos")');
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.activeElement?.blur());
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/presupuestos-movil.png` });
  // Y el inicio en el móvil, para mirarlo
  await page.keyboard.type('135792', { delay: 20 });
  await page.waitForFunction(() => !document.body.classList.contains('cerrado'));
  await page.goto(BASE + '#/');
  await page.waitForSelector('.tareas');
  await page.evaluate(() => document.getElementById('tostada')?.classList.remove('visible'));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/inicio-movil.png`, fullPage: true });
  console.log('ERRORES:', errores.length ? errores.join('\n') : 'ninguno');
  await browser.close();
}

// Otros guiones pueden reutilizar los datos de ejemplo: require('./capturas.cjs').preparar(page)
module.exports = { preparar, EJEMPLOS, BASE };
if (require.main === module) principal();
