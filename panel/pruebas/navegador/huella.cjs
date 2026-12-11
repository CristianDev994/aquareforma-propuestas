// Huella o cara (WebAuthn con PRF) con un autenticador virtual del navegador: activarla al preparar el panel,
// entrar con ella, usarla en lugar del PIN dentro del panel (cambiar un PIN olvidado, ver la llave), que falle sin
// abrir si no se reconoce, y el aviso digno en un aparato sin PRF.
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:8787/';
const OUT = process.env.OUT || '/tmp/aqf-bloc/panel/huella';
fs.mkdirSync(OUT, { recursive: true });
let ok = 0, mal = 0;
const comprobar = (c, txt) => { if (c) { ok++; console.log('OK  ', txt); } else { mal++; console.log('MAL ', txt); } };
const errores = [];

(async () => {
  const browser = await chromium.launch();
  async function aparato(nombre, prf) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errores.push(`${nombre} ${m.type()}: ${m.text()}`); });
    page.on('pageerror', (e) => errores.push(`${nombre} pageerror: ${e.message}`));
    page.on('requestfailed', (r) => errores.push(`${nombre} requestfailed: ${r.url()} ${r.failure()?.errorText}`));
    if (process.env.TRAZA) {
      page.on('console', (m) => { if (m.type() === 'log') console.log(`  [${nombre}] ${m.text()}`); });
      await page.addInitScript(() => {
        let ultimo = '';
        setInterval(() => { const t = document.getElementById('tostada'); const x = t ? t.textContent : ''; if (x && x !== ultimo) console.log('TOSTADA: ' + x); ultimo = x; }, 50);
        const g = navigator.credentials.get.bind(navigator.credentials), c = navigator.credentials.create.bind(navigator.credentials);
        navigator.credentials.get = async (o) => { console.log('GET'); try { const r = await g(o); console.log('GET ok'); return r; } catch (e) { console.log('GET error ' + e.name + ' ' + e.message); throw e; } };
        navigator.credentials.create = async (o) => { console.log('CREATE'); try { const r = await c(o); console.log('CREATE ok'); return r; } catch (e) { console.log('CREATE error ' + e.name + ' ' + e.message); throw e; } };
      });
    }
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('WebAuthn.enable', { enableUI: false });
    const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: {
      protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true,
      hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true, hasPrf: prf
    } });
    return { ctx, page, cdp, authenticatorId, pin: (p) => page.keyboard.type(p, { delay: 30 }) };
  }
  const dentro = (page) => page.waitForFunction(() => !document.body.classList.contains('cerrado') && !document.querySelector('#principal .puerta') && document.querySelector('#principal h1'), null, { timeout: 20000 });

  const A = await aparato('con-prf', true);
  try {
    await A.page.goto(BASE);
    await A.page.click('text=Empezar');
    await A.page.waitForSelector('h1:text("Elige un PIN")');
    await A.pin('135792');
    await A.page.waitForSelector('h1:text("Repite el PIN")');
    await A.pin('135792');
    await A.page.waitForSelector('h1:text("¿Entrar con la huella?")', { timeout: 20000 });
    comprobar(true, 'ofrece la huella al preparar el panel');
    await A.page.screenshot({ path: `${OUT}/01-oferta.png` });
    await A.page.click('button:has-text("Usar la huella o la cara")');
    await A.page.waitForSelector('h1:text("Tu llave de emergencia")', { timeout: 20000 });
    const creds = (await A.cdp.send('WebAuthn.getCredentials', { authenticatorId: A.authenticatorId })).credentials;
    comprobar(creds.length === 1, 'llave de acceso creada en el aparato (' + creds.length + ')');
    await A.page.click('text=Lo haré más tarde');
    await dentro(A.page);
    comprobar(true, 'dentro tras activar la huella');

    // Entrar con la huella
    await A.page.click('#btn-cerrar');
    await A.page.waitForSelector('button:has-text("Entrar con la huella o la cara")');
    comprobar(/huella/.test(await A.page.textContent('.puerta-intro-pin')), 'la puerta dice «Escribe tu PIN o entra con la huella»');
    await A.page.screenshot({ path: `${OUT}/02-puerta.png` });
    await A.page.click('button:has-text("Entrar con la huella o la cara")');
    await dentro(A.page);
    comprobar(true, 'entra con la huella');

    // En Seguridad: dejar de entrar con la huella
    await A.page.goto(BASE + '#/ajustes/seguridad');
    await A.page.waitForSelector('button:has-text("Dejar de entrar con la huella")', { timeout: 10000 });
    await A.page.screenshot({ path: `${OUT}/04-seguridad.png`, fullPage: true });
    await A.page.click('button:has-text("Dejar de entrar con la huella")');
    await A.page.click('dialog[open] button:has-text("Quitar la huella")');
    await A.page.waitForSelector('button:has-text("Entrar también con la huella")', { timeout: 10000 });
    await A.page.click('#btn-cerrar');
    await A.page.waitForSelector('h1:text("Tu panel de presupuestos")');
    comprobar(!(await A.page.isVisible('button:has-text("Entrar con la huella o la cara")')), 'quitada: la puerta ya no la ofrece');
    // Y volver a activarla desde Seguridad (pide el PIN)
    await A.pin('135792');
    await dentro(A.page);
    await A.page.goto(BASE + '#/ajustes/seguridad');
    await A.page.click('button:has-text("Entrar también con la huella")');
    await A.page.waitForSelector('.dialogo-pin');
    await A.pin('135792');
    await A.page.waitForSelector('.tostada.visible:has-text("Huella activada")', { timeout: 15000 });
    comprobar(true, 'activada otra vez desde Seguridad');
    await A.page.click('#btn-cerrar');
    await A.page.click('button:has-text("Entrar con la huella o la cara")');
    await dentro(A.page);
    comprobar(true, 'entra con la huella nueva');

    // Con el PIN olvidado pero con la huella: «Cambiar el PIN» y «Ver la llave» dejan usarla en lugar del PIN
    await A.page.goto(BASE + '#/ajustes/seguridad');
    await A.page.waitForSelector('text=Si olvidas el PIN pero entras con la huella');
    comprobar(true, 'Seguridad explica qué hacer si olvidas el PIN y entras con la huella');
    await A.page.click('button:has-text("Cambiar el PIN")');
    await A.page.waitForSelector('.dialogo-pin button:has-text("Usar la huella")');
    await A.page.screenshot({ path: `${OUT}/06-pin-o-huella.png` });
    await A.page.click('.dialogo-pin button:has-text("Usar la huella")');
    await A.page.waitForSelector('dialog[open] h2:text("Elige el PIN nuevo")', { timeout: 15000 });
    await A.pin('975318');
    await A.page.waitForSelector('dialog[open] h2:text("Repite el PIN nuevo")');
    await A.pin('975318');
    await A.page.waitForSelector('.tostada.visible:has-text("PIN cambiado")', { timeout: 15000 });
    comprobar(true, '«Cambiar el PIN» con la huella en lugar del PIN de ahora');
    await A.page.click('button:has-text("Ver la llave")');
    await A.page.click('.dialogo-pin button:has-text("Usar la huella")');
    await A.page.waitForSelector('dialog[open] .llave-zona .llave-grupo', { timeout: 15000 });
    comprobar(true, '«Ver la llave» con la huella');
    await A.page.click('dialog[open] button:text-is("Cerrar")');
    await A.page.click('#btn-cerrar');
    await A.page.waitForSelector('h1:text("Tu panel de presupuestos")');
    await A.pin('975318');
    await dentro(A.page);
    comprobar(true, 'el PIN nuevo abre el panel');

    // Si no reconoce la huella, no entra (y el PIN sigue valiendo). Va al final: el autenticador virtual de Chrome
    // ya no responde tras un fallo de verificación (en un móvil, el sistema deja reintentar o usar su código).
    await A.page.click('#btn-cerrar');
    await A.page.waitForSelector('button:has-text("Entrar con la huella o la cara")');
    await A.cdp.send('WebAuthn.setUserVerified', { authenticatorId: A.authenticatorId, isUserVerified: false });
    await A.page.click('button:has-text("Entrar con la huella o la cara")');
    await A.page.waitForSelector('.pin-mensaje:text-matches(".+")', { timeout: 20000 });
    comprobar(await A.page.evaluate(() => document.body.classList.contains('cerrado')), 'huella no reconocida: sigue cerrado (' + (await A.page.textContent('.pin-mensaje')) + ')');
    await A.page.screenshot({ path: `${OUT}/03-no-reconoce.png` });
    await A.pin('975318');
    await dentro(A.page);
    comprobar(true, 'el PIN sigue valiendo');
  } catch (e) {
    mal++;
    console.log('FALLO:', e.message.split('\n')[0]);
    await A.page.screenshot({ path: `${OUT}/fallo-A.png` }).catch(() => {});
    console.log('H1:', await A.page.textContent('h1').catch(() => '?'), '| MSG:', await A.page.textContent('.puerta-msg, .pin-mensaje').catch(() => '?'));
  }

  // Aparato sin PRF: aviso digno y sigue con el PIN
  const S = await aparato('sin-prf', false);
  try {
    await S.page.goto(BASE);
    await S.page.click('text=Empezar');
    await S.page.waitForSelector('h1:text("Elige un PIN")');
    await S.pin('246813');
    await S.page.waitForSelector('h1:text("Repite el PIN")');
    await S.pin('246813');
    await S.page.waitForSelector('h1:text("¿Entrar con la huella?")', { timeout: 20000 });
    await S.page.click('button:has-text("Usar la huella o la cara")');
    await S.page.waitForSelector('.puerta-msg:text("no deja usar la huella")', { timeout: 20000 });
    comprobar(true, 'sin PRF: «Este aparato no deja usar la huella…»');
    await S.page.screenshot({ path: `${OUT}/05-sin-prf.png` });
    await S.page.click('button:text("Seguir")');
    await S.page.waitForSelector('h1:text("Tu llave de emergencia")', { timeout: 20000 });
    comprobar(true, 'sin PRF: sigue con la llave y el PIN');
  } catch (e) {
    mal++;
    console.log('FALLO (sin PRF):', e.message.split('\n')[0]);
    await S.page.screenshot({ path: `${OUT}/fallo-S.png` }).catch(() => {});
  }
  console.log('ERRORES:', errores.length ? '\n' + errores.join('\n') : 'ninguno');
  console.log(`Resultado: ${ok} bien, ${mal} mal`);
  await browser.close();
})();
