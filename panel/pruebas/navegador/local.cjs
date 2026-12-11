// Prueba de extremo a extremo del panel, sin nube: primera vez, llave, inicio, presupuesto, cerrar, PIN mal,
// llave de emergencia, copia cifrada y que en IndexedDB no haya nada legible.
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:8787/';
const ANCHO = Number(process.env.ANCHO || 390);
const OUT = process.env.OUT || '/tmp/aqf-bloc/panel/local';
fs.mkdirSync(OUT, { recursive: true });
let ok = 0, mal = 0;
const comprobar = (c, txt) => { if (c) { ok++; console.log('OK  ', txt); } else { mal++; console.log('MAL ', txt); } };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: ANCHO, height: ANCHO < 600 ? 844 : 900 }, acceptDownloads: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  // Sin la huella del propio ordenador (Windows Hello, Touch ID): si no, el panel la ofrece al empezar
  await ctx.addInitScript(() => { if (window.PublicKeyCredential) PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => false; });
  const page = await ctx.newPage();
  const errores = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errores.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => errores.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => errores.push('requestfailed: ' + r.url() + ' ' + r.failure()?.errorText));
  page.on('response', (r) => { if (r.status() >= 400) errores.push(`HTTP ${r.status()} ${r.url()}`); });
  const foto = (n) => page.screenshot({ path: `${OUT}/${String(n).padStart(2, '0')}.png`, fullPage: false });
  const pin = async (p) => { await page.keyboard.type(p, { delay: 40 }); };

  try {
  await page.goto(BASE);
  await page.waitForSelector('h1');
  comprobar((await page.textContent('h1')) === 'Tu panel de presupuestos', 'bienvenida');
  await foto(1);
  await page.click('text=Empezar');
  await page.waitForSelector('h1:text("Elige un PIN")');
  await foto(2);
  await pin('123456');
  await page.waitForSelector('.pin-mensaje:text("muy fácil")');
  comprobar(true, 'PIN fácil rechazado');
  await pin('135792');
  await page.waitForSelector('h1:text("Repite el PIN")');
  await pin('135790');
  await page.waitForSelector('.pin-mensaje:text("no coinciden")');
  comprobar((await page.textContent('h1')) === 'Elige un PIN', 'PIN distinto: vuelve a elegir');
  await pin('135792');
  await page.waitForSelector('h1:text("Repite el PIN")');
  await pin('135792');
  await page.waitForSelector('h1:text("Tu llave de emergencia")', { timeout: 20000 });
  const grupos = await page.$$eval('.llave-grupo', (gs) => gs.map((g) => g.lastChild.textContent));
  const llave = grupos.join('-');
  comprobar(grupos.length === 7 && grupos.every((g) => /^[0-9A-Z]{4}$/.test(g)), 'llave de 7 grupos: ' + llave);
  await foto(3);
  await page.click('text=Ya la he apuntado');
  await page.waitForSelector('h1:text("Comprueba tu llave")');
  await page.fill('.campo-llave', 'ZZZZ');
  await page.click('button:text("Comprobar")');
  await page.waitForSelector('.puerta-msg:text("No coincide")');
  comprobar(true, 'último grupo mal: avisa');
  await page.fill('.campo-llave', grupos[6].toLowerCase());
  await page.click('button:text("Comprobar")');
  await page.waitForSelector('.cabeza-inicio h1', { timeout: 15000 });
  comprobar(/^Buen/.test(await page.textContent('.cabeza-inicio h1')), 'inicio: ' + await page.textContent('.cabeza-inicio h1'));
  comprobar(await page.isVisible('.pasos'), 'para empezar visible');
  comprobar(!(await page.isVisible('#aviso-llave-t')), 'sin aviso de llave (ya comprobada)');
  await page.waitForTimeout(400);
  await foto(4);

  // Datos de la empresa
  await page.goto(BASE + '#/ajustes/empresa');
  await page.waitForSelector('h1:text("Tu empresa y el PDF")');
  await page.fill('label:text("Tu nombre y apellidos") >> xpath=following-sibling::input', 'Diego Prueba');
  await page.waitForTimeout(700);

  // Nuevo presupuesto
  await page.goto(BASE + '#/nuevo');
  await page.waitForSelector('.plantilla');
  await page.click('.plantilla >> nth=0');
  await page.waitForSelector('#s-cliente');
  const campo = (etq) => page.locator(`label:text-is("${etq}")`).locator('xpath=following-sibling::*[1]');
  await campo('Nombre y apellidos (o empresa)').fill('Cliente Ficticio Uno');
  await campo('Teléfono').fill('600 000 001');
  await campo('Población').fill('Coín');
  await page.waitForTimeout(800);
  comprobar((await page.textContent('#guardado')) === 'Guardado', 'editor guarda');
  comprobar(/Borrador/.test(await page.textContent('#seguimiento')), 'seguimiento: borrador');
  await page.selectOption('#estado', 'enviado');
  await page.waitForTimeout(700);
  comprobar(/Enviado el/.test(await page.textContent('#seguimiento')), 'seguimiento: enviado');
  await foto(5);
  const urlP = page.url();

  // Inicio con un presupuesto
  await page.goto(BASE + '#/');
  await page.waitForSelector('.cifras');
  comprobar(await page.isVisible('.tiles'), 'cifras visibles');
  comprobar((await page.textContent('.chips')).includes('Enviados1'), 'chip enviados 1');
  await page.waitForTimeout(300);
  await foto(6);
  await page.goto(BASE + '#/clientes');
  await page.waitForSelector('.cliente');
  comprobar((await page.textContent('.cliente-nombre')) === 'Cliente Ficticio Uno', 'clientes agrupa');
  await foto(7);
  await page.goto(BASE + '#/presupuestos/enviado');
  await page.waitForSelector('.tarjeta');
  comprobar((await page.$$('.tarjeta')).length === 1, 'lista filtrada por enviado');

  // IndexedDB: nada legible
  const crudo = await page.evaluate(async () => {
    const db = await new Promise((ok, mal) => { const r = indexedDB.open('aquareforma-panel'); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
    const leer = (n) => new Promise((ok) => { const r = db.transaction(n).objectStore(n).getAll(); r.onsuccess = () => ok(r.result); });
    const todo = { registros: await leer('registros'), resumenes: await leer('resumenes'), boveda: await leer('boveda') };
    const txt = (o) => JSON.stringify(o, (k, v) => (v instanceof Uint8Array ? new TextDecoder('latin1').decode(v) : v));
    return txt(todo);
  });
  comprobar(!/Ficticio|Coín|Diego Prueba|600 000 001/.test(crudo), 'IndexedDB sin datos legibles');

  // Cerrar y PIN mal
  await page.click('#btn-cerrar');
  await page.waitForSelector('h1:text("Tu panel de presupuestos")');
  comprobar(await page.isHidden('.cab'), 'cabecera oculta al cerrar');
  for (let i = 0; i < 5; i++) { await pin('111112'); await page.waitForTimeout(450); }
  await page.waitForSelector('.pin-mensaje:text("Tienes que esperar")', { timeout: 10000 });
  comprobar(await page.isDisabled('.tecla >> nth=0'), 'tras 5 fallos, teclado bloqueado');
  await foto(8);
  await page.reload();
  await page.waitForSelector('.pin-mensaje:text("Tienes que esperar")');
  comprobar(true, 'la espera sigue tras recargar');
  // PIN olvidado: llave de emergencia
  await page.click('text=¿Has olvidado el PIN?');
  await page.waitForSelector('h1:text("Entra con tu llave de emergencia")');
  await page.fill('.campo-llave', 'ABCD');
  await page.click('button:text("Seguir")');
  await page.waitForSelector('.puerta-msg:text("Faltan")');
  comprobar(true, 'llave corta: dice cuántas faltan');
  await page.fill('.campo-llave', llave.toLowerCase().replace(/-/g, ' '));
  await foto(9);
  await page.click('button:text("Seguir")');
  await page.waitForSelector('h1:text("Elige un PIN nuevo")');
  await pin('246813');
  await page.waitForSelector('h1:text("Repite el PIN")');
  await pin('246813');
  await page.waitForFunction(() => !document.body.classList.contains('cerrado'), null, { timeout: 15000 });
  comprobar((await page.textContent('h1')) === 'Presupuestos', 'entra con la llave y PIN nuevo, donde estaba');
  await page.click('#btn-cerrar');
  await page.waitForSelector('h1:text("Tu panel de presupuestos")');
  await pin('246813');
  await page.waitForFunction(() => !document.body.classList.contains('cerrado'), null, { timeout: 15000 });
  comprobar(true, 'entra con el PIN nuevo');

  // Copia cifrada
  await page.goto(BASE + '#/ajustes/copias');
  await page.waitForSelector('h1:text("Copias de seguridad")');
  const [descarga] = await Promise.all([page.waitForEvent('download'), page.click('button:text("Guardar copia")')]);
  const ruta = `${OUT}/copia.json`;
  await descarga.saveAs(ruta);
  const copia = JSON.parse(fs.readFileSync(ruta, 'utf8'));
  comprobar(copia.formato === 'aquareforma-presupuestos-cifrado' && !/Ficticio/.test(fs.readFileSync(ruta, 'utf8')), 'copia cifrada sin datos legibles');
  // Recuperarla (no cambia nada: todo igual o más viejo)
  await page.setInputFiles('#copia-archivo', ruta);
  await page.waitForSelector('.tostada.visible:has-text("Copia recuperada")');
  comprobar(true, 'copia recuperada');

  // El presupuesto sigue
  await page.goto(urlP);
  await page.waitForSelector('#s-cliente');
  comprobar((await campo('Nombre y apellidos (o empresa)').inputValue()) === 'Cliente Ficticio Uno', 'presupuesto intacto tras todo');
  // PDF
  await page.click('#btn-pdf');
  await page.waitForSelector('#pdf-t', { timeout: 20000 });
  comprobar(true, 'PDF preparado con la CSP');
  await foto(10);

  fs.writeFileSync(`${OUT}/llave.txt`, llave);
  } catch (e) {
    mal++;
    console.log('FALLO:', e.message.split('\n')[0]);
    await page.screenshot({ path: `${OUT}/fallo.png` }).catch(() => {});
    console.log('H1:', await page.textContent('h1').catch(() => '?'), '| MSG:', await page.textContent('.puerta-msg, .pin-mensaje').catch(() => '?'));
  }
  console.log('ERRORES:', errores.length ? '\n' + errores.join('\n') : 'ninguno');
  console.log(`Resultado: ${ok} bien, ${mal} mal`);
  await browser.close();
  process.exit(mal || errores.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
