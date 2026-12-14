// Prueba de extremo a extremo con la nube (servidor local de wrangler en 127.0.0.1:8787, código PRUEBA-LOCAL):
// el móvil (A) activa la nube con el enlace de activación, crea un presupuesto y conecta el ordenador (B) con el código;
// B recibe los datos, los cambia y A los recibe; un tercer aparato (C) se conecta con el enlace del QR;
// en el servidor no hay nada legible; B se abre sin conexión; un borrado llega a los demás; al borrar la nube desde A,
// B deja de insistir y los dos la vuelven a activar sin el código; una copia de seguridad recuperada después de un
// borrado vuelve a todos los aparatos; quitar el panel de un aparato con cambios sin subir avisa antes. La copia de la
// llave para la llave maestra (la de prueba, con su verificador en .dev.vars) llega al servidor y la llave maestra de
// prueba recupera con ella la llave de A.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const BASE = process.env.BASE || 'http://127.0.0.1:8787/';
const NUBE = process.env.NUBE || new URL(BASE).origin;
const OUT = process.env.OUT || '/tmp/aqf-bloc/panel/nube';
const ESTADO_SERVIDOR = path.join(__dirname, '../../.wrangler/state');
const MAESTRA_PRUEBA = Uint8Array.from({ length: 16 }, (_, i) => i + 1);   // la de pruebas/api.mjs
fs.mkdirSync(OUT, { recursive: true });
let ok = 0, mal = 0;
const comprobar = (c, txt) => { if (c) { ok++; console.log('OK  ', txt); } else { mal++; console.log('MAL ', txt); } };
const errores = [];

(async () => {
  const rescate = await import(pathToFileURL(path.join(__dirname, '../../herramientas/rescate.mjs')).href);
  const cripto = await import(pathToFileURL(path.join(__dirname, '../../web/js/cripto.js')).href);
  const { publica: RESCATE } = await rescate.derivarMaestra(MAESTRA_PRUEBA);
  const browser = await chromium.launch();
  async function aparato(nombre, ancho) {
    const ctx = await browser.newContext({
      viewport: { width: ancho, height: ancho < 600 ? 844 : 900 }, locale: 'es-ES', timezoneId: 'Europe/Madrid',
      bypassCSP: true, serviceWorkers: 'block', acceptDownloads: true
    });
    await ctx.route('**/js/config.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
      body: `export const NUBE = '${NUBE}';\nexport const RESCATE = '${RESCATE}';\nexport const WEB = 'https://aquareformaw.com';\n` }));
    // Sin la huella del propio ordenador (Windows Hello, Touch ID): si no, el panel la ofrece al empezar
    await ctx.addInitScript(() => { if (window.PublicKeyCredential) PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => false; });
    const page = await ctx.newPage();
    page.on('console', (m) => {
      if (m.type() !== 'error' && m.type() !== 'warning') return;
      const t = m.text();
      if (/Service Worker registration blocked by Playwright/.test(t)) return;
      const st = /responded with a status of (\d+)/.exec(t);
      if (st && codigosEsperados.has(Number(st[1]))) return;
      errores.push(`${nombre} ${m.type()}: ${t}`);
    });
    page.on('pageerror', (e) => errores.push(`${nombre} pageerror: ${e.message}`));
    page.on('requestfailed', (r) => {
      const t = r.failure()?.errorText || '';
      // Sin conexión, a propósito; o la página se recarga (al quitar el panel) y el navegador cancela lo que tenía abierto
      if (/net::ERR_INTERNET_DISCONNECTED/.test(t) || (yo.saliendo && /net::ERR_ABORTED/.test(t))) return;
      errores.push(`${nombre} requestfailed: ${r.url()} ${t}`);
    });
    page.on('response', (r) => { if (r.status() >= 400 && !esperado(r)) errores.push(`${nombre} HTTP ${r.status()} ${r.url()}`); });
    const yo = {
      ctx, page, nombre, saliendo: false,
      foto: (n) => page.screenshot({ path: `${OUT}/${nombre}-${n}.png` }),
      pin: (p) => page.keyboard.type(p, { delay: 30 }),
      campo: (etq) => page.locator(`label:text-is("${etq}")`).locator('xpath=following-sibling::*[1]'),
      pill: () => page.textContent('#nube-pill').catch(() => ''),
      async alDia(t = 20000) {
        await page.waitForFunction(() => { const p = document.getElementById('nube-pill'); return p && !p.hidden && /Al día/.test(p.textContent); }, null, { timeout: t });
      },
      async sincronizar() { await page.evaluate(() => window.dispatchEvent(new Event('online'))); }
    };
    return yo;
  }
  // Respuestas de error que la prueba provoca a propósito
  const esperados = [];
  const codigosEsperados = new Set();
  const esperado = (r) => { const si = esperados.some((f) => f(r)); if (si) codigosEsperados.add(r.status()); return si; };

  async function elegirPin(a, pin) {
    await a.page.waitForSelector('h1:text-matches("Elige un PIN")');
    await a.pin(pin);
    await a.page.waitForSelector('h1:text("Repite el PIN")');
    await a.pin(pin);
  }
  async function hastaDentro(a, t = 20000) {
    await a.page.waitForFunction(() => !document.body.classList.contains('cerrado') && !document.querySelector('#principal .puerta') && document.querySelector('#principal h1'), null, { timeout: t });
  }
  async function codigoVinculo(a, pin) {
    await a.page.goto(BASE + '#/ajustes/nube');
    await a.page.waitForSelector('button:text("Conectar otro aparato")');
    await a.page.click('button:text("Conectar otro aparato")');
    await a.page.waitForSelector('.dialogo-pin');
    await a.pin(pin);
    await a.page.waitForSelector('.vinculo-codigo', { timeout: 15000 });
    return (await a.page.textContent('.vinculo-codigo')).trim();
  }

  const A = await aparato('movil', 390);
  const B2 = await aparato('ordenador', 1440);
  let actual = A;
  try {
    // ── A: primera vez con el enlace de activación ──
    await A.page.goto(BASE + '#activar/prueba-local');
    await A.page.waitForSelector('h1:text("Tu panel de presupuestos")');
    comprobar(!/PRUEBA|prueba-local/i.test(A.page.url()), 'el código de activación sale de la barra de direcciones');
    await A.page.click('text=Empezar');
    await elegirPin(A, '135792');
    await A.page.waitForSelector('h1:text("Tu llave de emergencia")', { timeout: 20000 });
    const llaveA = await A.page.$$eval('.llave-grupo', (gs) => gs.map((g) => g.lastChild.textContent.trim()).join('-'));
    await A.page.click('text=Lo haré más tarde');
    await hastaDentro(A);
    await A.alDia();
    comprobar(true, 'A: nube activada con el enlace y al día');
    const copias = await rescate.recuperar(MAESTRA_PRUEBA, { servidor: NUBE });
    comprobar(copias.length === 1 && copias[0].llave && cripto.codigoDeLlave(copias[0].llave) === llaveA,
      `la llave maestra (de prueba) recupera la llave de emergencia de A desde la nube (${copias.length} copia)`);
    await A.foto('01-inicio');

    // ── A: un presupuesto ──
    await A.page.goto(BASE + '#/nuevo');
    await A.page.click('.plantilla >> nth=0');
    await A.page.waitForSelector('#s-cliente');
    await A.campo('Nombre y apellidos (o empresa)').fill('Cliente Nube Uno');
    await A.campo('Teléfono').fill('600 000 002');
    await A.page.waitForTimeout(900);
    const urlP = A.page.url();
    const idP = decodeURIComponent(urlP.split('#/p/')[1]);
    await A.alDia(25000);
    comprobar(true, 'A: presupuesto subido');

    // ── A: código para conectar el ordenador ──
    const codigo = await codigoVinculo(A, '135792');
    comprobar(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(codigo), 'A: código de 16 para conectar: ' + codigo);
    comprobar(await A.page.isVisible('.vinculo-qr svg'), 'A: QR a la vista');
    await A.foto('02-vinculo');
    await A.page.click('.dialogo-vinculo button:text("Cerrar")');

    // ── B: se conecta con el código ──
    actual = B2;
    await B2.page.goto(BASE);
    await B2.page.click('text=Ya lo uso en otro aparato');
    await B2.page.waitForSelector('h1:text("Conectar con tu otro aparato")');
    await B2.foto('03-conectar');
    // Primero un código mal
    esperados.push((r) => r.status() === 404 && /vinculos\/recoger/.test(r.url())); codigosEsperados.add(404);
    await B2.page.fill('.campo-llave', 'AAAA-BBBB-CCCC-DDDD');
    await B2.page.click('button:text("Conectar")');
    await B2.page.waitForSelector('.puerta-msg:text-matches("caducado|no coincide|no es")', { timeout: 10000 });
    comprobar(true, 'B: código equivocado: ' + (await B2.page.textContent('.puerta-msg')));
    await B2.page.fill('.campo-llave', codigo.toLowerCase());
    await B2.page.click('button:text("Conectar")');
    await elegirPin(B2, '864201');
    await hastaDentro(B2);
    await B2.page.goto(BASE + '#/presupuestos');
    await B2.page.waitForSelector('.tarjeta:has-text("Cliente Nube Uno")', { timeout: 25000 });
    comprobar(true, 'B: llega el presupuesto de A');
    await B2.alDia(25000);
    await B2.foto('04-lista');
    // El código ya no sirve otra vez
    const reuso = await B2.page.evaluate(async ({ NUBE, codigo }) => {
      const C = await import('./js/cripto.js');
      const bytes = C.bytesDeCodigoVinculo(codigo);
      const r = await fetch(NUBE + '/v1/vinculos/recoger', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: await C.idDeVinculo(bytes) }) });
      return r.status;
    }, { NUBE, codigo });
    comprobar(reuso === 404, 'el código sirve una sola vez (' + reuso + ')');

    // ── B cambia el presupuesto y A lo recibe ──
    await B2.page.goto(urlP);
    await B2.page.waitForSelector('#s-cliente');
    await B2.campo('Nombre y apellidos (o empresa)').fill('Cliente Nube Dos');
    await B2.page.waitForTimeout(900);
    await B2.alDia(25000);
    actual = A;
    await A.page.goto(BASE + '#/presupuestos');
    await A.sincronizar();
    await A.page.waitForSelector('.tarjeta:has-text("Cliente Nube Dos")', { timeout: 25000 });
    comprobar(true, 'A: recibe el cambio de B');

    // ── Con el editor abierto en A, otro cambio en B ──
    await A.page.goto(urlP);
    await A.page.waitForSelector('#s-cliente');
    actual = B2;
    await B2.campo('Teléfono').fill('600 000 003');
    await B2.page.waitForTimeout(900);
    await B2.alDia(25000);
    actual = A;
    await A.sincronizar();
    await A.page.waitForSelector('.aviso-cambio', { timeout: 25000 });
    comprobar(true, 'A: aviso de cambio en el editor abierto');
    await A.foto('05-aviso-cambio');
    await A.page.click('.aviso-cambio button');
    await A.page.waitForFunction(() => [...document.querySelectorAll('input')].some((i) => i.value === '600 000 003'), null, { timeout: 10000 });
    comprobar(true, 'A: «Ver la versión nueva» carga el cambio');

    // ── C: se conecta con el enlace del QR ──
    const codigo2 = await codigoVinculo(A, '135792');
    await A.page.click('.dialogo-vinculo button:text("Cerrar")');
    const C3 = await aparato('tableta', 820);
    actual = C3;
    await C3.page.goto(`${BASE}#vincular/${codigo2.replace(/-/g, '')}`);
    await elegirPin(C3, '975310');
    await hastaDentro(C3);
    comprobar(!/vincular/.test(C3.page.url()), 'C: el código sale de la barra de direcciones');
    await C3.page.goto(BASE + '#/presupuestos');
    await C3.page.waitForSelector('.tarjeta:has-text("Cliente Nube Dos")', { timeout: 25000 });
    comprobar(true, 'C: conectado con el enlace del QR y con los datos');
    await C3.foto('06-tableta');

    // ── En el servidor no hay nada legible ──
    const ficheros = [];
    const recorrer = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) recorrer(p); else ficheros.push(p); } };
    recorrer(ESTADO_SERVIDOR);
    const legible = ficheros.filter((f) => /Cliente Nube|600 000 00|135792|864201/.test(fs.readFileSync(f).toString('latin1')));
    comprobar(ficheros.length > 0 && legible.length === 0, `servidor sin datos legibles (${ficheros.length} ficheros mirados)`);

    // ── B sin conexión: entra con el PIN y trabaja ──
    actual = B2;
    await B2.page.goto(BASE + '#/');
    await B2.page.click('#btn-cerrar');
    await B2.page.waitForSelector('h1:text("Tu panel de presupuestos")');
    await B2.ctx.setOffline(true);
    await B2.pin('864201');
    await hastaDentro(B2);
    await B2.page.goto(BASE + '#/presupuestos');
    await B2.page.waitForSelector('.tarjeta:has-text("Cliente Nube Dos")');
    comprobar(true, 'B: sin conexión se abre y tiene los datos');
    // Un presupuesto nuevo sin conexión
    await B2.page.goto(BASE + '#/nuevo');
    await B2.page.click('.plantilla >> nth=1');
    await B2.page.waitForSelector('#s-cliente');
    await B2.campo('Nombre y apellidos (o empresa)').fill('Cliente Sin Cobertura');
    await B2.page.waitForTimeout(900);
    await B2.sincronizar();
    await B2.page.waitForFunction(() => /Sin conexión|Por subir/.test(document.getElementById('nube-pill')?.textContent || ''), null, { timeout: 15000 });
    comprobar(true, 'B: la píldora dice ' + (await B2.pill()).replace('Copia en la nube: ', ''));
    await B2.foto('07-sin-conexion');
    await B2.ctx.setOffline(false);
    await B2.sincronizar();
    await B2.alDia(25000);
    comprobar(true, 'B: al volver la conexión, se sube');
    actual = A;
    await A.page.goto(BASE + '#/presupuestos');
    await A.sincronizar();
    await A.page.waitForSelector('.tarjeta:has-text("Cliente Sin Cobertura")', { timeout: 25000 });
    comprobar(true, 'A: recibe lo hecho sin conexión en B');

    // ── Una copia de seguridad en A, para recuperar después lo que se borre ──
    await A.page.goto(BASE + '#/ajustes/copias');
    await A.page.waitForSelector('h1:text("Copias de seguridad")');
    const [descargaA] = await Promise.all([A.page.waitForEvent('download'), A.page.click('button:text("Guardar copia")')]);
    const copiaA = path.join(OUT, 'copia-movil.json');
    await descargaA.saveAs(copiaA);
    await A.page.goto(BASE + '#/presupuestos');
    await A.page.waitForSelector('.tarjeta:has-text("Cliente Sin Cobertura")');

    // ── Borrar en A llega a B y C ──
    await A.page.click('.tarjeta:has-text("Cliente Sin Cobertura") >> text=Borrar').catch(async () => {
      await A.page.goto(BASE + '#/presupuestos');
      await A.page.locator('.tarjeta:has-text("Cliente Sin Cobertura")').locator('button:has-text("Borrar")').click();
    });
    await A.page.waitForSelector('dialog[open] button:has-text("Borrar")');
    await A.page.click('dialog[open] .btn-peligro-lleno');
    await A.page.waitForSelector('.tostada.visible:has-text("borrado")');
    await A.alDia(25000);
    actual = B2;
    await B2.page.goto(BASE + '#/presupuestos');
    await B2.sincronizar();
    await B2.page.waitForFunction(() => !document.body.textContent.includes('Cliente Sin Cobertura'), null, { timeout: 25000 });
    comprobar(true, 'B: el borrado de A llega');

    // ── Recuperar en A la copia de antes del borrado: vuelve en A y, por la nube, en B ──
    actual = A;
    await A.page.goto(BASE + '#/ajustes/copias');
    await A.page.waitForSelector('h1:text("Copias de seguridad")');
    await A.page.setInputFiles('#copia-archivo', copiaA);
    await A.page.waitForSelector('.tostada.visible:has-text("Copia recuperada")', { timeout: 20000 });
    await A.page.goto(BASE + '#/presupuestos');
    await A.page.waitForSelector('.tarjeta:has-text("Cliente Sin Cobertura")', { timeout: 15000 });
    comprobar(true, 'A: la copia de seguridad devuelve el presupuesto borrado');
    await A.alDia(25000);
    actual = B2;
    await B2.page.goto(BASE + '#/presupuestos');
    await B2.sincronizar();
    await B2.page.waitForSelector('.tarjeta:has-text("Cliente Sin Cobertura")', { timeout: 25000 });
    comprobar(true, 'B: lo recuperado en A vuelve también aquí, por la nube');

    // ── Ajustes de la empresa: un cambio en A llega a B ──
    actual = A;
    await A.page.goto(BASE + '#/ajustes/empresa');
    await A.page.waitForSelector('h1:text("Tu empresa y el PDF")');
    await A.page.fill('label:text("Tu nombre y apellidos") >> xpath=following-sibling::input', 'Diego Nube');
    await A.page.waitForTimeout(900);
    await A.page.goto(BASE + '#/');
    await A.alDia(25000);
    actual = B2;
    await B2.page.goto(BASE + '#/');
    await B2.sincronizar();
    await B2.page.waitForFunction(() => /Diego/.test(document.querySelector('.cabeza-inicio h1')?.textContent || '') || false, null, { timeout: 25000 }).catch(() => {});
    await B2.page.goto(BASE + '#/ajustes');
    await B2.page.goto(BASE + '#/');
    await B2.page.waitForSelector('.cabeza-inicio h1:has-text("Diego")', { timeout: 15000 });
    comprobar(true, 'B: los datos de la empresa llegan (saluda a ' + (await B2.page.textContent('.cabeza-inicio h1')) + ')');

    // ── A borra la copia de la nube: B deja de insistir ──
    actual = A;
    await A.page.goto(BASE + '#/ajustes/nube');
    await A.page.click('button:text("Borrar la copia de la nube")');
    await A.page.waitForSelector('.dialogo-pin');
    await A.pin('135792');
    await A.page.waitForSelector('dialog[open] .btn-peligro-lleno');
    await A.page.click('dialog[open] .btn-peligro-lleno');
    await A.page.waitForSelector('h2:text("Vuelve a activar la copia en la nube")', { timeout: 15000 });
    comprobar(/Borraste la copia de la nube/.test(await A.page.textContent('#principal')), 'A: copia de la nube borrada; ofrece volver a activarla');
    actual = B2;
    esperados.push((r) => r.status() === 401); codigosEsperados.add(401);
    await B2.page.goto(BASE + '#/');
    await B2.sincronizar();
    await B2.page.waitForFunction(() => { const p = document.getElementById('nube-pill'); return !p || p.hidden; }, null, { timeout: 25000 });
    await B2.page.goto(BASE + '#/ajustes/nube');
    await B2.page.waitForSelector('text=se ha borrado desde otro aparato', { timeout: 10000 });
    comprobar(true, 'B: avisa de que la copia se borró y ofrece activarla');
    await B2.foto('08-nube-borrada');
    await B2.page.goto(BASE + '#/');
    await B2.page.waitForSelector('#aviso-nube-t:text("La copia en la nube se ha borrado")');
    comprobar(true, 'B: el inicio lo dice también');
    // B la vuelve a activar sin el código: con su llave basta (es la misma que la de A: la misma cuenta)
    await B2.page.goto(BASE + '#/ajustes/nube');
    await B2.page.waitForSelector('button:text("Volver a activarla")');
    comprobar(!(await B2.page.isVisible('label:text("Código de activación")')), 'B: no pide el código de activación');
    await B2.page.click('button:text("Volver a activarla")');
    await B2.alDia(25000);
    comprobar(true, 'B: activada otra vez, sin el código');
    actual = A;
    await A.page.goto(BASE + '#/ajustes/nube');
    await A.page.click('button:text("Volver a activarla")');
    await A.alDia(25000);
    comprobar(true, 'A: se une sin código (la cuenta ya existe con su llave)');
    await A.page.goto(BASE + '#/presupuestos');
    await A.page.waitForSelector('.tarjeta:has-text("Cliente Nube Dos")', { timeout: 15000 });
    comprobar(true, 'A: con sus presupuestos de siempre');

    // ── Otro panel (otra llave) no puede usar la nube ocupada, y el panel explica cómo conectar ese aparato ──
    const D4 = await aparato('ajeno', 390);
    actual = D4;
    esperados.push((r) => r.status() === 409 || r.status() === 403); codigosEsperados.add(409); codigosEsperados.add(403);
    const textoDe = async (a, sel) => ((await a.page.textContent(sel)) || '').replace(/\s+/g, ' ');
    const casillaActivar = async (a, texto) => {
      await a.page.goto(BASE + '#/');
      await a.page.goto(BASE + '#/ajustes/nube');
      await a.campo('Código de activación').fill(texto);
      await a.page.click('button:text-is("Activar")');
    };
    await D4.page.goto(BASE + '#activar/PRUEBA-LOCAL');
    await D4.page.click('text=Empezar');
    await elegirPin(D4, '159260');
    await D4.page.waitForSelector('h1:text("Tu llave de emergencia")', { timeout: 20000 });
    await D4.page.click('text=Lo haré más tarde');
    await hastaDentro(D4);
    // Con el enlace de activación: lleva a «Tus aparatos y la nube», que explica qué hacer
    await D4.page.waitForSelector('.aviso-otro-panel h2:text-is("La nube ya la usa tu otro aparato")', { timeout: 15000 });
    let otro = await textoDe(D4, '.aviso-otro-panel');
    comprobar(/#\/ajustes\/nube$/.test(D4.page.url()) && /Conectar otro aparato/.test(otro) && /no hay ningún presupuesto/.test(otro)
      && !(await D4.page.isVisible('label:text("Código de activación")')), 'otro panel, con el enlace de activación: explica los pasos, sin la casilla del código');
    await D4.foto('10-otro-panel');
    // El código de activación escrito en la casilla: lo mismo, con el foco en la explicación
    await casillaActivar(D4, 'PRUEBA-LOCAL');
    await D4.page.waitForSelector('.aviso-otro-panel h2:text-is("La nube ya la usa tu otro aparato")', { timeout: 15000 });
    comprobar(await D4.page.evaluate(() => !!document.activeElement?.matches('.aviso-otro-panel h2')), 'otro panel, con el código de activación en la casilla: lo explica y lleva allí el foco');
    // La llave de emergencia escrita en la casilla: lo dice
    await casillaActivar(D4, cripto.codigoDeLlave(new Uint8Array(16).fill(7)));
    await D4.page.waitForSelector('.campo-error:has-text("Esa es la llave de emergencia")', { timeout: 15000 });
    comprobar(true, 'la llave de emergencia en la casilla del código de activación: lo dice');
    // Un presupuesto en este aparato, para ver que avisa de que se pierde
    await D4.page.goto(BASE + '#/nuevo');
    await D4.page.click('.plantilla >> nth=2');
    await D4.page.waitForSelector('#s-cliente');
    await D4.campo('Nombre y apellidos (o empresa)').fill('Cliente Ajeno');
    await D4.page.waitForTimeout(900);
    // El código para conectar (el de 16) escrito en la casilla del de activación
    actual = A;
    const codigo4 = await codigoVinculo(A, '135792');
    await A.page.click('.dialogo-vinculo button:text("Cerrar")');
    actual = D4;
    await casillaActivar(D4, codigo4);
    await D4.page.waitForSelector('.aviso-otro-panel h2:text-is("Ese es el código para conectar otro aparato")', { timeout: 15000 });
    otro = await textoDe(D4, '.aviso-otro-panel');
    comprobar(/No va en esta casilla/.test(otro) && /el presupuesto que hay en este aparato se borra/.test(otro), 'otro panel, con el código para conectar en la casilla: lo reconoce y avisa del presupuesto de aquí');
    await D4.foto('11-otro-panel-codigo');
    // El enlace del QR, con el panel cerrado (como al escanearlo): pide el PIN y luego explica qué hacer, con el código puesto
    await D4.page.goto('about:blank');
    await D4.page.goto(`${BASE}#vincular/${codigo4.replace(/-/g, '')}`);
    await D4.page.waitForSelector('.puerta-aviso:has-text("Este aparato ya tiene un panel")', { timeout: 15000 });
    comprobar(!/vincular/.test(D4.page.url()), 'otro panel, con el enlace del QR: pide el PIN y quita el código de la dirección');
    await D4.pin('159260');
    await D4.page.waitForSelector('.aviso-otro-panel h2:text-is("Este aparato tiene otro panel")', { timeout: 20000 });
    comprobar(/el código del enlace/.test(await textoDe(D4, '.aviso-otro-panel')), 'otro panel, con el enlace del QR: al entrar explica qué hacer');
    // «Quitar este panel y conectar»: el PIN, lo que se pierde y qué llave vale, y se conecta con el código del enlace
    await D4.page.click('button:text-is("Quitar este panel y conectar")');
    await D4.page.waitForSelector('.dialogo-pin');
    await D4.pin('159260');
    await D4.page.waitForSelector('dialog[open] .btn-peligro-lleno', { timeout: 15000 });
    const confirmacion = await textoDe(D4, 'dialog[open]');
    comprobar(/Se borra el presupuesto que hay en este aparato/.test(confirmacion) && /La llave de emergencia de este panel dejará de servir/.test(confirmacion),
      'otro panel: antes de quitarlo dice lo que se pierde y qué llave vale');
    await D4.foto('12-otro-panel-confirmar');
    D4.saliendo = true;
    await D4.page.click('dialog[open] .btn-peligro-lleno');
    await elegirPin(D4, '246813');
    await hastaDentro(D4, 30000);
    D4.saliendo = false;
    await D4.alDia(25000);
    await D4.page.goto(BASE + '#/presupuestos');
    await D4.page.waitForSelector('.tarjeta:has-text("Cliente Nube Dos")', { timeout: 25000 });
    comprobar(!(await D4.page.isVisible('.tarjeta:has-text("Cliente Ajeno")')), 'otro panel: quitado y conectado, con los presupuestos del panel de siempre (sin el suyo)');
    await D4.foto('13-otro-panel-conectado');
    await D4.ctx.close();
    // Sin código, el panel vuelve a abrirse derecho en «Conectar con tu otro aparato» (sin pasar por «Empezar»)
    const E5 = await aparato('nuevo', 390);
    actual = E5;
    await E5.page.goto(BASE + '#conectar');
    await E5.page.waitForSelector('h1:text("Conectar con tu otro aparato")', { timeout: 15000 });
    comprobar(!/conectar/.test(E5.page.url()), '«#conectar»: derecho a conectar el aparato, y sale de la dirección');
    await E5.ctx.close();
    // Un aparato ya conectado que abre el enlace del QR: ya está conectado
    actual = A;
    const codigo5 = await codigoVinculo(A, '135792');
    await A.page.click('.dialogo-vinculo button:text("Cerrar")');
    await A.page.goto(`${BASE}#vincular/${codigo5.replace(/-/g, '')}`);
    await A.page.waitForSelector('.tostada.visible:has-text("Este aparato ya está conectado a tu panel")', { timeout: 15000 });
    comprobar(true, 'un aparato ya conectado que abre el enlace del QR: «ya está conectado»');
    await C3.ctx.close();

    // ── Quitar el panel de un aparato con cambios sin subir: avisa antes de perderlos ──
    actual = B2;
    await B2.page.goto(BASE + '#/');
    await B2.sincronizar();
    await B2.alDia(25000);
    await B2.ctx.setOffline(true);
    await B2.page.goto(BASE + '#/nuevo');
    await B2.page.click('.plantilla >> nth=2');
    await B2.page.waitForSelector('#s-cliente');
    await B2.campo('Nombre y apellidos (o empresa)').fill('Cliente Por Subir');
    await B2.page.waitForTimeout(900);
    await B2.page.goto(BASE + '#/ajustes/seguridad');
    await B2.page.click('button:text-is("Quitar el panel de este aparato")');
    await B2.page.waitForSelector('.dialogo-pin');
    await B2.pin('864201');
    await B2.page.waitForSelector('dialog[open] .btn-peligro-lleno', { timeout: 25000 });
    const avisoQuitar = (await B2.page.textContent('dialog[open]')).replace(/\s+/g, ' ');
    comprobar(/cambios de este aparato que todavía no se han subido a la nube \(ahora no hay conexión\)\. Si quitas el panel ahora, esos cambios se pierden/.test(avisoQuitar) &&
      (await B2.page.textContent('dialog[open] .btn-peligro-lleno')) === 'Quitarlo de todas formas', 'B: sin conexión y con cambios sin subir, avisa antes de quitar el panel');
    await B2.foto('09-quitar-sin-subir');
    await B2.page.click('dialog[open] button:text-is("Cancelar")');
    await B2.ctx.setOffline(false);
    await B2.page.click('button:text-is("Quitar el panel de este aparato")');
    await B2.page.waitForSelector('.dialogo-pin');
    await B2.pin('864201');
    await B2.page.waitForSelector('dialog[open] .btn-peligro-lleno', { timeout: 25000 });
    comprobar(/Está todo guardado en la nube/.test(await B2.page.textContent('dialog[open]')), 'B: con conexión, lo sube antes y dice que está todo en la nube');
    B2.saliendo = true;
    await B2.page.click('dialog[open] .btn-peligro-lleno');
    await B2.page.waitForSelector('text=Ya lo uso en otro aparato', { timeout: 15000 });
    comprobar(true, 'B: panel quitado de este aparato');
    actual = A;
    await A.page.goto(BASE + '#/presupuestos');
    await A.sincronizar();
    await A.page.waitForSelector('.tarjeta:has-text("Cliente Por Subir")', { timeout: 25000 });
    comprobar(true, 'A: tiene lo que B subió justo antes de quitar el panel');
  } catch (e) {
    mal++;
    console.log('FALLO:', e.message.split('\n')[0]);
    await actual.page.screenshot({ path: `${OUT}/fallo-${actual.nombre}.png` }).catch(() => {});
    console.log('H1:', await actual.page.textContent('h1').catch(() => '?'), '| PILL:', await actual.pill(), '| MSG:', await actual.page.textContent('.puerta-msg, .pin-mensaje, .tostada').catch(() => '?'));
  }
  console.log('ERRORES:', errores.length ? '\n' + errores.join('\n') : 'ninguno');
  console.log(`Resultado: ${ok} bien, ${mal} mal`);
  await browser.close();
  process.exit(mal || errores.length ? 1 : 0);
})();
