// Lo que se arregló al repasar el panel para el vídeo y la guía (diciembre de 2026), sin la nube: plurales y erratas,
// «Cotización» en femenino (editor, mensaje y PDF), el comienzo con día exacto, «Deshacer» al quitar una línea, un
// pago, una imagen, el logo o la firma, los avisos que antes solo oía un lector de pantalla, el PIN mal dentro del
// panel (avisa y, a los 5, se cierra diciendo por qué), la llave en Seguridad con la comprobación del grupo 7, la hoja
// impresa, el número que no se gasta al tocar una plantilla, los clientes sin nombre, la copia de lo caducado y
// «En el ordenador» / «En el móvil». Lo de la nube está en nube.cjs y lo de la huella en huella.cjs.
// Necesita el servidor local (no da de alta ninguna cuenta) y pdftotext (poppler) para leer el PDF.
const { chromium } = require('playwright');
const fs = require('fs');
const { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'http://127.0.0.1:8787/';
const OUT = process.env.OUT || '/tmp/aqf-bloc/panel/arreglos';
fs.mkdirSync(OUT, { recursive: true });
let ok = 0, mal = 0;
const comprobar = (c, txt) => { if (c) { ok++; console.log('OK  ', txt); } else { mal++; console.log('MAL ', txt); } };
const errores = [];

(async () => {
  const browser = await chromium.launch();
  async function aparato(nombre, ancho, tactil) {
    const ctx = await browser.newContext({
      viewport: { width: ancho, height: ancho < 600 ? 844 : 900 }, locale: 'es-ES', timezoneId: 'Europe/Madrid',
      hasTouch: tactil, acceptDownloads: true, serviceWorkers: tactil ? 'block' : 'allow'
    });
    await ctx.addInitScript(() => {
      // Imprimir no abre nada: la hoja se queda en la página para leerla
      window.print = () => { window.__impresiones = (window.__impresiones || 0) + 1; };
      // Sin la huella del propio ordenador (Windows Hello, Touch ID): si no, el panel la ofrece al empezar
      if (window.PublicKeyCredential) PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => false;
    });
    const page = await ctx.newPage();
    page.on('console', (m) => {
      if (m.type() !== 'error' && m.type() !== 'warning') return;
      if (/Service Worker registration blocked by Playwright/.test(m.text())) return;
      errores.push(`${nombre} ${m.type()}: ${m.text()}`);
    });
    page.on('pageerror', (e) => errores.push(`${nombre} pageerror: ${e.message}`));
    page.on('requestfailed', (r) => errores.push(`${nombre} requestfailed: ${r.url()} ${r.failure()?.errorText}`));
    page.on('response', (r) => { if (r.status() >= 400) errores.push(`${nombre} HTTP ${r.status()} ${r.url()}`); });
    return { ctx, page, nombre };
  }

  const M = await aparato('movil', 390, true);
  const page = M.page;
  const foto = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
  const pin = (p) => page.keyboard.type(p, { delay: 40 });
  const campo = (etq) => page.locator(`#principal label:text-is("${etq}")`).locator('xpath=following-sibling::*[1]');
  const dentro = (t = 20000) => page.waitForFunction(() => !document.body.classList.contains('cerrado') && !document.querySelector('#principal .puerta') && document.querySelector('#principal h1'), null, { timeout: t });
  const tostada = async (re, t = 8000) => {
    await page.waitForFunction((src) => { const el = document.getElementById('tostada'); return !!el && el.classList.contains('visible') && new RegExp(src).test(el.textContent); }, re.source, { timeout: t });
    return (await page.textContent('#tostada')).trim();
  };
  const conDeshacer = () => page.isVisible('#tostada.visible button.tostada-btn:text-is("Deshacer")');
  const deshacer = () => page.click('#tostada.visible button.tostada-btn');
  const guardado = () => page.waitForFunction(() => document.getElementById('guardado')?.textContent === 'Guardado', null, { timeout: 8000 });
  // El PIN de un diálogo: espera a que termine de comprobarlo y devuelve lo que dice
  const pinEnDialogo = async (p) => {
    await pin(p);
    await page.waitForFunction(() => { const c = document.querySelector('dialog[open] .pin'); return !c || (!c.classList.contains('ocupado') && c.querySelector('.pin-mensaje').textContent.trim()); }, null, { timeout: 20000 });
    return (await page.textContent('dialog[open] .pin-mensaje').catch(() => '')).trim();
  };
  const sobre = (cambio) => page.evaluate((cambio) => new Promise((bien, mal) => {
    const r = indexedDB.open('aquareforma-panel');
    r.onerror = () => mal(r.error);
    r.onsuccess = () => {
      const db = r.result;
      const t = db.transaction('boveda', 'readwrite');
      const s = t.objectStore('boveda');
      const g = s.get('llave');
      g.onsuccess = () => s.put({ ...g.result, ...cambio }, 'llave');
      t.oncomplete = () => { db.close(); bien(); };
      t.onerror = () => mal(t.error);
    };
  }), cambio);
  const imagenPNG = async (ancho, alto, trazo) => Buffer.from(await page.evaluate(({ ancho, alto, trazo }) => {
    const c = document.createElement('canvas');
    c.width = ancho; c.height = alto;
    const x = c.getContext('2d');
    x.fillStyle = '#EAF4F7'; x.fillRect(0, 0, ancho, alto);
    x.strokeStyle = trazo; x.lineWidth = 6; x.strokeRect(ancho * 0.12, alto * 0.18, ancho * 0.76, alto * 0.64);
    return c.toDataURL('image/png').split(',')[1];
  }, { ancho, alto, trazo }), 'base64');

  let actual = M;
  try {
    // ── Panel nuevo, sin confirmar la llave ──
    await page.goto(BASE);
    await page.click('text=Empezar');
    await page.waitForSelector('h1:text("Elige un PIN")');
    await pin('135792');
    await page.waitForSelector('h1:text("Repite el PIN")');
    await pin('135792');
    await page.waitForSelector('h1:text("Tu llave de emergencia")', { timeout: 20000 });
    const grupos = await page.$$eval('.llave-grupo', (gs) => gs.map((g) => g.lastChild.textContent.trim()));
    await page.click('text=Lo haré más tarde');
    await dentro();
    comprobar(grupos.length === 7, 'panel preparado sin confirmar la llave');

    // ── Seguridad: ver la llave, la hoja impresa y «Ya la tengo apuntada» con el grupo 7 (arreglos 9 y 10) ──
    await page.goto(BASE + '#/ajustes/seguridad');
    await page.waitForSelector('h1:text("Seguridad")');
    comprobar(await page.isVisible('text=Todavía no has confirmado que la tienes apuntada'), 'Seguridad: «Todavía no has confirmado…»');
    await page.click('button:has-text("Ver la llave")');
    await page.waitForSelector('.dialogo-pin');
    await pinEnDialogo('135792');
    await page.waitForSelector('dialog[open] .llave-zona .llave-grupo');
    await page.click('dialog[open] button:text-is("Imprimir")');
    const hoja = (await page.textContent('#hoja-llave')).replace(/\s+/g, ' ');
    comprobar(/Si olvidas el PIN: en la pantalla del PIN, pulsa «¿Has olvidado el PIN\?»/.test(hoja), 'hoja impresa: qué hacer si olvidas el PIN');
    comprobar(hoja.includes(`Si cambias de móvil o lo pierdes: en el aparato nuevo, abre ${new URL(BASE).host}`) && /«Ya lo uso en otro aparato» y luego «Usa tu llave de emergencia»/.test(hoja),
      'hoja impresa: qué hacer con un móvil nuevo');
    await page.evaluate(() => { document.getElementById('hoja-llave')?.remove(); document.body.classList.remove('imprimiendo'); });
    await foto('01-ver-llave');
    await page.click('dialog[open] button:text-is("Ya la tengo apuntada")');
    await page.waitForSelector('dialog[open] label:text-is("Grupo 7 de la llave")');
    comprobar(await page.evaluate(() => document.activeElement?.classList.contains('campo-llave')), '«Ya la tengo apuntada» pide el grupo 7 (con el foco en él)');
    await page.fill('dialog[open] .campo-llave', 'ZZZZ');
    await page.click('dialog[open] button:text-is("Comprobar")');
    await page.waitForSelector('dialog[open] .campo-error:has-text("No coincide")');
    comprobar(true, 'grupo 7 mal: «No coincide…» dentro del diálogo');
    await foto('02-comprobar-llave');
    await page.click('dialog[open] button:text-is("Volver a verla")');
    await page.waitForSelector('dialog[open] .llave-zona .llave-grupo');
    comprobar(true, '«Volver a verla» enseña la llave otra vez');
    await page.click('dialog[open] button:text-is("Ya la tengo apuntada")');
    await page.fill('dialog[open] .campo-llave', grupos[6].toLowerCase());
    await page.click('dialog[open] button:text-is("Comprobar")');
    comprobar(/^Perfecto: la tienes bien apuntada/.test(await tostada(/Perfecto/)), 'grupo 7 bien: «Perfecto: la tienes bien apuntada…»');
    await page.waitForFunction(() => !document.querySelector('dialog[open]') && document.querySelector('h1')?.textContent === 'Seguridad' && !document.body.textContent.includes('Todavía no has confirmado'));
    comprobar(true, 'Seguridad ya no dice que falte confirmarla');
    await page.goto(BASE + '#/');
    await page.waitForSelector('.cabeza-inicio h1');
    comprobar(!(await page.isVisible('#aviso-llave-t')), 'el inicio deja de recordar la llave');

    // ── El PIN mal dentro del panel: avisa y, a los 5, lo cierra diciendo por qué (arreglo 7) ──
    await page.goto(BASE + '#/ajustes/seguridad');
    await page.waitForSelector('h1:text("Seguridad")');
    await page.click('button:has-text("Ver la llave")');
    await page.waitForSelector('.dialogo-pin');
    const m1 = await pinEnDialogo('246801');
    const m2 = await pinEnDialogo('246801');
    comprobar(m1 === 'PIN incorrecto.' && m2 === 'PIN incorrecto.', `PIN mal dentro, 1.º y 2.º: «${m2}»`);
    const m3 = await pinEnDialogo('246801');
    comprobar(m3 === 'PIN incorrecto. Te quedan 2 intentos antes de que el panel se cierre.', `3.º: «${m3}»`);
    await foto('03-pin-mal-dentro');
    const m4 = await pinEnDialogo('246801');
    comprobar(m4 === 'PIN incorrecto. Si vuelves a fallar, el panel se cerrará.', `4.º: «${m4}»`);
    await pin('246801');
    await page.waitForSelector('h1:text("Tu panel de presupuestos")', { timeout: 20000 });
    await page.waitForSelector('text=Se ha cerrado porque el PIN se escribió mal 5 veces seguidas dentro del panel');
    comprobar(true, '5.º: el panel se cierra y la puerta dice por qué');
    await foto('04-cerrado-por-pin');

    // ── En la puerta: «Te queda 1 intento.» (arreglo 1) ──
    await sobre({ fallos: 8, esperaHasta: 0 });
    await page.reload();
    await page.waitForSelector('h1:text("Tu panel de presupuestos")');
    await pin('246801');
    await page.waitForSelector('.pin-mensaje:has-text("Te queda 1 intento.")', { timeout: 20000 });
    comprobar(!/intentos\./.test(await page.textContent('.pin-mensaje')), 'puerta: «' + (await page.textContent('.pin-mensaje')).trim() + '»');
    await sobre({ fallos: 0, esperaHasta: 0 });
    await page.reload();
    await page.waitForSelector('h1:text("Tu panel de presupuestos")');

    // ── «Falta 1 letra» (arreglo 1) ──
    await page.click('button:text("¿Has olvidado el PIN?")');
    await page.waitForSelector('h1:text("Entra con tu llave de emergencia")');
    await page.fill('.campo-llave', grupos.join('').slice(0, 27));
    await page.click('form button[type=submit]');
    await page.waitForSelector('text=Falta 1 letra: la llave tiene 28.');
    comprobar(true, 'llave de 27: «Falta 1 letra: la llave tiene 28.»');
    await page.fill('.campo-llave', grupos.join('').slice(0, 25));
    await page.click('form button[type=submit]');
    await page.waitForSelector('text=Faltan 3 letras: la llave tiene 28.');
    comprobar(true, 'llave de 25: «Faltan 3 letras…»');
    await page.click('button:text-is("Volver")');
    await page.waitForSelector('h1:text("Tu panel de presupuestos")');
    await pin('135792');
    await dentro();

    // ── Tocar una plantilla no gasta un número (arreglo 11) ──
    await page.goto(BASE + '#/nuevo');
    await page.waitForSelector('.plantilla');
    await page.click('.plantilla >> nth=0');
    await page.waitForSelector('#s-cliente');
    const numA = await page.inputValue('input[name="numero"]');
    comprobar(((await page.textContent('#guardado')) || '').trim() === '', `nuevo sin tocar (nº ${numA}): no dice «Guardado»`);
    await page.goto(BASE + '#/presupuestos');
    await page.waitForSelector('#principal h1');
    await page.waitForTimeout(300);
    comprobar((await page.$$('.tarjeta')).length === 0, 'tocar una plantilla y salir no deja ningún presupuesto');
    await page.goto(BASE + '#/nuevo');
    await page.click('.plantilla >> nth=0');
    await page.waitForSelector('#s-cliente');
    const numB = await page.inputValue('input[name="numero"]');
    comprobar(numB === numA, `el número no se gasta: ${numA} y otra vez ${numB}`);
    await page.click('button:text-is("Borrar este presupuesto")');
    comprobar(/no se había guardado/.test(await tostada(/descartado/)), 'borrar uno sin guardar: «Presupuesto descartado: no se había guardado.»');
    await page.waitForFunction(() => location.hash === '#/presupuestos');
    await page.goto(BASE + '#/nuevo');
    await page.click('.plantilla >> nth=0');
    await page.waitForSelector('#s-cliente');
    await campo('Nombre y apellidos (o empresa)').fill('Cliente Arreglos');
    await guardado();
    comprobar(await page.inputValue('input[name="numero"]') === numA, `al escribir se guarda, con el nº ${numA}`);
    const urlP = page.url();

    // ── Comienzo previsto (arreglo 3) ──
    const comienzo = campo('Comienzo previsto');
    comprobar(await comienzo.getAttribute('placeholder') === '11/01/2027', 'comienzo: el ejemplo es un día exacto (11/01/2027)');
    const ayudaComienzo = await page.textContent('#' + await comienzo.getAttribute('aria-describedby'));
    comprobar(/Con el día exacto, el inicio te avisa cuando falten dos semanas/.test(ayudaComienzo) && /sin aviso/.test(ayudaComienzo), 'comienzo: explica cuándo avisa');

    // ── Quitar con «Deshacer» y los plurales de las listas vacías (arreglos 1 y 5) ──
    const vaciaMejoras = await page.textContent('#s-opcionales .vacia').catch(() => null);
    comprobar(vaciaMejoras === null || vaciaMejoras === 'Sin mejoras todavía.', 'mejoras vacías: ' + (vaciaMejoras ?? '(la plantilla trae alguna)'));
    const nMat = (await page.$$('#s-materiales .partida')).length;
    for (let i = 0; i < nMat; i++) { await page.click('#s-materiales .partida >> nth=0 >> button.quitar'); await page.waitForTimeout(120); }
    await page.waitForSelector('#s-materiales .vacia');
    comprobar(await page.textContent('#s-materiales .vacia') === 'Sin materiales todavía.', `quitados los ${nMat} materiales: «Sin materiales todavía.»`);
    if (nMat) {
      const t = await tostada(/^Has quitado/);
      comprobar(await conDeshacer(), `quitar una línea: «${t.replace('Deshacer', '').trim()}» con «Deshacer»`);
      await foto('05-quitar-linea');
      await deshacer();
      await page.waitForFunction(() => document.querySelectorAll('#s-materiales .partida').length === 1);
      comprobar(await page.evaluate(() => document.activeElement?.classList.contains('partida-desc')), '«Deshacer» devuelve la línea (con el foco en ella)');
    }
    const nTra = (await page.$$('#s-trabajos .partida')).length;
    await page.click('#s-trabajos .partida >> nth=0 >> button.quitar');
    const tTra = await tostada(/^Has quitado/);
    comprobar((await page.$$('#s-trabajos .partida')).length === nTra - 1 && await conDeshacer(), `quitar un trabajo: «${tTra.replace('Deshacer', '').trim()}»`);
    await deshacer();
    await page.waitForFunction((n) => document.querySelectorAll('#s-trabajos .partida').length === n, nTra);
    comprobar(true, '«Deshacer» devuelve el trabajo');
    const nPagos = (await page.$$('#s-pagos .pago')).length;
    if (nPagos) {
      await page.click('#s-pagos .pago >> nth=0 >> button.quitar');
      const tPago = await tostada(/^Has quitado el pago 1/);
      comprobar(await conDeshacer(), `quitar un pago: «${tPago.replace('Deshacer', '').trim()}»`);
      await deshacer();
      await page.waitForFunction((n) => document.querySelectorAll('#s-pagos .pago').length === n, nPagos);
      comprobar(/suman el 100/.test(await page.textContent('.suma-pagos')), '«Deshacer» devuelve el pago (vuelven a sumar el 100 %)');
    }
    await page.setInputFiles('#imagenes-archivo', { name: 'plano.png', mimeType: 'image/png', buffer: await imagenPNG(480, 300, '#05304A') });
    await page.waitForSelector('#s-imagenes .imagen img');
    await page.click('#s-imagenes button:text-is("Quitar imagen")');
    const tImg = await tostada(/^Has quitado la imagen/);
    comprobar((await page.$$('#s-imagenes .imagen')).length === 0 && await conDeshacer(), `quitar una imagen: «${tImg.replace('Deshacer', '').trim()}»`);
    await deshacer();
    await page.waitForSelector('#s-imagenes .imagen img');
    comprobar(true, '«Deshacer» devuelve la imagen');

    // ── «Pasar al presupuesto»: aviso visible, con el precio sumado y «Deshacer» (arreglo 8) ──
    if (!(await page.isChecked('#modo-cerrado'))) await page.check('#modo-cerrado');
    const precioObra = page.locator('#s-trabajos').getByLabel('Precio de la obra, sin IVA', { exact: true });
    await precioObra.fill('10000');
    await page.click('#s-opcionales button:text-is("Añadir mejora")');
    await page.locator('#s-opcionales .partida-desc').last().fill('Iluminación LED');
    await page.locator('#s-opcionales .partida').last().locator('input.num').first().fill('600');
    await page.waitForTimeout(200);
    await page.locator('#s-opcionales .partida').last().locator('button:text-is("Pasar al presupuesto")').click();
    const tPasar = await tostada(/pasa a los trabajos incluidos/);
    comprobar(/«Iluminación LED» pasa a los trabajos incluidos\. Su precio se suma al de la obra: ahora es de 10\.600,00\s€ sin IVA\./.test(tPasar) && await conDeshacer(),
      `«Pasar al presupuesto»: «${tPasar.replace('Deshacer', '').trim()}»`);
    comprobar((await precioObra.inputValue()).startsWith('10.600'), 'el precio de la obra sube a 10.600');
    await page.waitForTimeout(900);   // el aviso entra con una transición y la página baja hasta las mejoras
    await foto('06-pasar-al-presupuesto');
    await deshacer();
    await page.waitForFunction(() => [...document.querySelectorAll('#s-opcionales .partida-desc')].some((t) => t.value === 'Iluminación LED'));
    comprobar((await precioObra.inputValue()).startsWith('10.000') &&
      !(await page.$$eval('#s-trabajos .partida-desc', (ts) => ts.some((t) => t.value === 'Iluminación LED'))), '«Deshacer»: la mejora vuelve y el precio baja a 10.000');

    // ── Calculadora sin medidas: lo dice dentro del diálogo (arreglo 8) ──
    await page.click('#btn-calc');
    await page.waitForSelector('dialog[open] h2:text("Medidas de la piscina")');
    await page.click('dialog[open] button:text-is("Añadir al presupuesto")');
    await page.waitForSelector('dialog[open] .campo-error:text("Faltan medidas: pon el largo, el ancho y al menos una profundidad.")');
    comprobar(await page.evaluate(() => document.activeElement?.labels?.[0]?.textContent) === 'Largo', 'calculadora sin medidas: lo dice y lleva al largo');
    await foto('07-calculadora-faltan');
    const dlg = page.locator('dialog[open]');
    await dlg.getByLabel('Largo', { exact: true }).fill('8');
    await page.click('dialog[open] button:text-is("Añadir al presupuesto")');
    await page.waitForFunction(() => document.activeElement?.labels?.[0]?.textContent === 'Ancho');
    comprobar(true, 'con el largo puesto, lleva al ancho');
    await dlg.getByLabel('Ancho', { exact: true }).fill('4');
    await dlg.getByLabel('Profundidad mínima', { exact: true }).fill('1,2');
    await page.click('dialog[open] button:text-is("Añadir al presupuesto")');
    comprobar(/^Medidas añadidas a la descripción y a los materiales\.$/.test(await tostada(/Medidas añadidas/)), 'con las medidas: «Medidas añadidas…» a la vista');

    // ── Tu empresa: firma vacía, firma y logo con «Deshacer», y «Cotización» (arreglos 2, 5 y 8) ──
    await page.goto(BASE + '#/ajustes/empresa');
    await page.waitForSelector('h1:text("Tu empresa y el PDF")');
    comprobar(!(await page.isVisible('button:text-is("Quitar la firma guardada")')) && !(await page.isVisible('button:text-is("Volver al provisional")')),
      'sin firma ni logo propio: no salen «Quitar la firma» ni «Volver al provisional»');
    await page.click('button:text-is("Guardar la firma")');
    comprobar(/^El recuadro está vacío/.test(await tostada(/recuadro está vacío/)) && await page.isVisible('#tostada.visible.es-error'), 'firma vacía: aviso de error a la vista');
    const lienzo = await page.locator('canvas.firma-lienzo').boundingBox();
    await page.mouse.move(lienzo.x + 20, lienzo.y + lienzo.height * 0.65);
    await page.mouse.down();
    for (let i = 1; i <= 16; i++) await page.mouse.move(lienzo.x + 20 + i * (lienzo.width - 40) / 16, lienzo.y + lienzo.height * (0.6 - 0.28 * Math.sin(i / 1.7)), { steps: 3 });
    await page.mouse.up();
    await page.click('button:text-is("Guardar la firma")');
    comprobar(/^Firma guardada: sale en tus PDF, encima de tu nombre\.$/.test(await tostada(/Firma guardada/)), 'firma guardada: aviso a la vista');
    await page.click('button:text-is("Quitar la firma guardada")');
    comprobar(/^Firma quitada/.test(await tostada(/Firma quitada/)) && await conDeshacer() && !(await page.isVisible('img.firma-vista')), 'quitar la firma: aviso con «Deshacer»');
    await foto('08-firma-quitada');
    await deshacer();
    await tostada(/Vuelve tu firma/);
    comprobar(await page.isVisible('img.firma-vista') && await page.isVisible('button:text-is("Quitar la firma guardada")'), '«Deshacer» devuelve la firma');
    await page.setInputFiles('#principal input[type=file][accept^="image/png"]', { name: 'logo.png', mimeType: 'image/png', buffer: await imagenPNG(300, 300, '#0A7C86') });
    comprobar(/^Logo cambiado/.test(await tostada(/Logo cambiado/)) && await page.isVisible('button:text-is("Volver al provisional")'), 'logo nuevo: aviso y «Volver al provisional»');
    await page.click('button:text-is("Volver al provisional")');
    comprobar(/^Vuelve el logo provisional/.test(await tostada(/logo provisional/)) && await conDeshacer(), '«Volver al provisional»: aviso con «Deshacer»');
    await deshacer();
    await tostada(/Vuelve tu logo/);
    comprobar(/^data:image\/png/.test(await page.getAttribute('img.logo-vista', 'src')), '«Deshacer» devuelve el logo');
    await page.selectOption('#titulo-doc', 'Cotización');
    await page.waitForFunction(() => document.getElementById('guardado')?.textContent === 'Guardado', null, { timeout: 8000 });
    await page.waitForTimeout(300);

    // ── «Cotización»: editor, mensaje y PDF en femenino (arreglo 2) ──
    await page.goto(urlP);
    await page.waitForSelector('#s-cliente');
    comprobar(/^Cotización nº /.test(await page.textContent('#principal h1')), 'editor: «' + (await page.textContent('#principal h1')) + '»');
    await page.click('#btn-pdf');
    await page.waitForSelector('dialog[open] h2:text("El PDF está listo")', { timeout: 30000 });
    const mensaje = new URL(await page.getAttribute('dialog[open] a.btn-whatsapp', 'href')).searchParams.get('text');
    comprobar(/Te envío la cotización nº /.test(mensaje), 'mensaje: «' + mensaje.split('\n')[2].slice(0, 60) + '…»');
    const [descarga] = await Promise.all([page.waitForEvent('download'), page.click('dialog[open] button:text-is("Descargar")')]);
    await descarga.saveAs(`${OUT}/cotizacion.pdf`);
    let textoPdf = '';
    try { textoPdf = execFileSync('pdftotext', ['-enc', 'UTF-8', `${OUT}/cotizacion.pdf`, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' '); } catch (e) { console.log('     (sin pdftotext: no se lee el PDF)'); }
    if (textoPdf) {
      comprobar(/Esta cotización es válida hasta el \d/.test(textoPdf), 'PDF: «Esta cotización es válida hasta el…»');
      comprobar(/Válida hasta: \d/.test(textoPdf) && !/Válido hasta|Este cotización|es válido/.test(textoPdf), 'PDF: «Válida hasta:» y nada en masculino');
    }
    comprobar(/^Cotización/.test(descarga.suggestedFilename()), 'PDF: ' + descarga.suggestedFilename());
    await page.click('dialog[open] button:text-is("Cerrar")');

    // ── Clientes sin nombre (arreglo 12) ──
    await page.goto(BASE + '#/nuevo');
    await page.click('.plantilla >> nth=1');
    await page.waitForSelector('#s-cliente');
    await campo('Correo').fill('sinnombre@ejemplo.com');
    await guardado();
    await page.goto(BASE + '#/nuevo');
    await page.click('.plantilla >> nth=2');
    await page.waitForSelector('#s-cliente');
    await campo('Teléfono').fill('600 000 077');
    await guardado();
    await page.goto(BASE + '#/nuevo');
    await page.click('.plantilla >> nth=3');
    await page.waitForSelector('#s-cliente');
    await campo('Población').fill('Alhaurín el Grande');
    await guardado();
    await page.goto(BASE + '#/clientes');
    await page.waitForSelector('h1:text("Clientes")');
    const nombres = await page.$$eval('.cliente-nombre', (x) => x.map((e) => e.textContent));
    comprobar(nombres.includes('sinnombre@ejemplo.com') && nombres.includes('600 000 077') && nombres.includes('Alhaurín el Grande') && nombres.includes('Cliente Arreglos'),
      'clientes: salen también los que no tienen nombre (' + nombres.join(' · ') + ')');
    const datosSinNombre = await page.$$eval('.cliente', (cs) => cs.map((c) => [c.querySelector('.cliente-nombre').textContent, c.querySelector('.cliente-datos')?.textContent ?? '']));
    comprobar(datosSinNombre.every(([t, d]) => !d.includes(t)), 'clientes: el dato que hace de título no se repite debajo');
    await page.fill('#clientes-buscar', 'alhaurín');
    await page.waitForFunction(() => document.querySelectorAll('.cliente').length === 1);
    comprobar(true, 'clientes: la búsqueda los encuentra');
    await foto('09-clientes');

    // ── La tarea «Caducó…» con «Hacer la copia» (arreglo 13), y el seguimiento en femenino (arreglo 2) ──
    await page.evaluate(async () => {
      const D = await import('./js/datos.js');
      const a = await D.leerAjustes();
      const dia = (n) => new Date(Date.now() + n * 86400000);
      const fecha = (n) => { const d = dia(n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
      const crear = async (nombre, hace, titulo) => {
        const p = D.presupuestoVacio(a);
        p.fecha = fecha(-hace); p.creado = dia(-hace).toISOString(); p.validez = 30;
        p.numero = await D.siguienteNumero(a, p.fecha);
        p.titulo = titulo;
        p.cliente = { ...p.cliente, nombre, telefono: '600 000 0' + hace };
        p.modoPrecio = 'cerrado'; p.precioCerrado = 4800;
        p.trabajos = [{ id: D.nuevoId('i'), desc: 'Alicatado y fontanería', cant: null, ud: '', precio: null }];
        p.estado = 'enviado'; p.enviado = dia(-hace).toISOString(); p.actualizado = dia(-hace).toISOString();
        await D.guardar(p, { tocar: false });
      };
      await crear('Cliente Caducado', 36, 'Reforma de baño');
      await crear('Cliente Callado', 6, 'Reforma de cocina');
    });
    await page.reload();
    await page.waitForSelector('h1:text("Tu panel de presupuestos")');
    await pin('135792');
    await dentro();
    await page.goto(BASE + '#/');
    await page.waitForSelector('.tareas');
    const tarjetaCad = page.locator('.tarea-caducado').first();
    comprobar(/Caducó hace 6 días sin respuesta/.test(await tarjetaCad.textContent()), 'inicio: «Caducó hace 6 días sin respuesta»');
    const waSeguimiento = await page.locator('.tareas a.btn-whatsapp').evaluateAll((as) => as.map((a) => a.href));
    const textosSeg = waSeguimiento.map((u) => new URL(u).searchParams.get('text') || '');
    comprobar(textosSeg.some((t) => /Te escribo por la cotización nº .*¿Has podido verla\?/s.test(t)), 'seguimiento: «Te escribo por la cotización… ¿Has podido verla?»');
    await tarjetaCad.scrollIntoViewIfNeeded();
    await foto('10-caduco');
    await tarjetaCad.locator('button:has-text("Hacer la copia")').click();
    const tCopia = await tostada(/^Copia creada/);
    comprobar(/^Copia creada: nº .+, con la fecha de hoy\. Revísala y envíasela\.$/.test(tCopia), `«Hacer la copia»: «${tCopia}»`);
    await page.waitForSelector('#s-cliente');
    comprobar(await campo('Nombre y apellidos (o empresa)').inputValue() === 'Cliente Caducado' && /Borrador/.test(await page.textContent('#seguimiento')),
      'la copia se abre: el mismo cliente, como borrador');

    // ── «En el móvil» solo en el móvil (arreglo 15) ──
    const tactil = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
    await page.goto(BASE + '#/ajustes');
    await page.waitForSelector('h1:text("Ajustes")');
    comprobar(await page.textContent('#a-app-t') === (tactil ? 'En el móvil' : 'En el ordenador'), `móvil (pantalla táctil: ${tactil}): «${await page.textContent('#a-app-t')}»`);
    await M.ctx.close();

    const O = await aparato('ordenador', 1440, false);
    actual = O;
    await O.page.goto(BASE);
    await O.page.click('text=Empezar');
    await O.page.waitForSelector('h1:text("Elige un PIN")');
    await O.page.keyboard.type('135792', { delay: 30 });
    await O.page.waitForSelector('h1:text("Repite el PIN")');
    await O.page.keyboard.type('135792', { delay: 30 });
    await O.page.waitForSelector('h1:text("Tu llave de emergencia")', { timeout: 20000 });
    await O.page.click('text=Lo haré más tarde');
    await O.page.waitForFunction(() => !document.body.classList.contains('cerrado') && !document.querySelector('#principal .puerta'), null, { timeout: 20000 });
    await O.page.goto(BASE + '#/ajustes');
    await O.page.waitForSelector('h1:text("Ajustes")');
    const tituloO = await O.page.textContent('#a-app-t');
    comprobar(tituloO === 'En el ordenador' && /Chrome o en Edge/.test(await O.page.textContent('section[aria-labelledby="a-app-t"]')), `ordenador: «${tituloO}»`);
    await O.page.waitForFunction(() => navigator.serviceWorker?.controller || navigator.serviceWorker?.ready, null, { timeout: 10000 }).catch(() => {});
    const cdp = await O.ctx.newCDPSession(O.page);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    comprobar(installabilityErrors.length === 0, 'el navegador lo deja instalar como aplicación' + (installabilityErrors.length ? ': ' + JSON.stringify(installabilityErrors) : ''));
    await O.page.screenshot({ path: `${OUT}/11-ajustes-ordenador.png` });
    await O.ctx.close();
  } catch (e) {
    mal++;
    console.log('FALLO:', e.message.split('\n')[0]);
    await actual.page.screenshot({ path: `${OUT}/fallo-${actual.nombre}.png` }).catch(() => {});
    console.log('H1:', await actual.page.textContent('h1').catch(() => '?'), '| TOSTADA:', await actual.page.textContent('#tostada').catch(() => '?'));
  }
  console.log('ERRORES:', errores.length ? '\n' + errores.join('\n') : 'ninguno');
  console.log(`\nResultado: ${ok} bien, ${mal} mal`);
  await browser.close();
  process.exit(mal ? 1 : 0);
})();
