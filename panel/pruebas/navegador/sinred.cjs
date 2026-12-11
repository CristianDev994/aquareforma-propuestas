// Prueba del panel con su service worker, en la misma dirección que la nube (como en Cloudflare): activa la nube
// con el enlace, crea un presupuesto, comprueba que el service worker guarda la aplicación pero nunca las respuestas
// de la nube (/v1/), y que sin conexión el panel se abre desde la caché, se trabaja y se sube al volver.
// Necesita el servidor local recién arrancado (reiniciar.sh) y «localhost» (el service worker no se registra en http
// salvo en localhost o 127.0.0.1).
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:8787/';
const OUT = process.env.OUT || '/tmp/aqf-bloc/panel/sinred';
fs.mkdirSync(OUT, { recursive: true });
let ok = 0, mal = 0;
const comprobar = (c, txt) => { if (c) { ok++; console.log('OK  ', txt); } else { mal++; console.log('MAL ', txt); } };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  // Sin la huella del propio ordenador (Windows Hello, Touch ID): si no, el panel la ofrece al empezar
  await ctx.addInitScript(() => { if (window.PublicKeyCredential) PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => false; });
  const page = await ctx.newPage();
  const errores = [];
  let sinRed = false;
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errores.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => errores.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => { if (!(sinRed && /ERR_INTERNET_DISCONNECTED/.test(r.failure()?.errorText || ''))) errores.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`); });
  page.on('response', (r) => { if (r.status() >= 400) errores.push(`HTTP ${r.status()} ${r.url()}`); });
  const pin = (p) => page.keyboard.type(p, { delay: 30 });
  const campo = (etq) => page.locator(`label:text-is("${etq}")`).locator('xpath=following-sibling::*[1]');
  const pill = () => page.textContent('#nube-pill').catch(() => '');
  const alDia = (t = 25000) => page.waitForFunction(() => { const p = document.getElementById('nube-pill'); return p && !p.hidden && /Al día/.test(p.textContent); }, null, { timeout: t });
  const dentro = () => page.waitForFunction(() => !document.body.classList.contains('cerrado') && !document.querySelector('#principal .puerta') && document.querySelector('#principal h1'), null, { timeout: 20000 });

  try {
    await page.goto(BASE + '#activar/prueba-local');
    await page.waitForSelector('h1:text("Tu panel de presupuestos")');
    await page.click('text=Empezar');
    await page.waitForSelector('h1:text-matches("Elige un PIN")');
    await pin('135792');
    await page.waitForSelector('h1:text("Repite el PIN")');
    await pin('135792');
    await page.waitForSelector('h1:text("Tu llave de emergencia")', { timeout: 20000 });
    await page.click('text=Lo haré más tarde');
    await dentro();
    await alDia();
    comprobar(true, 'nube activada con el enlace, en la misma dirección');

    await page.goto(BASE + '#/nuevo');
    await page.click('.plantilla >> nth=0');
    await page.waitForSelector('#s-cliente');
    await campo('Nombre y apellidos (o empresa)').fill('Cliente Con Service Worker');
    await page.waitForTimeout(900);
    await alDia();
    comprobar(true, 'presupuesto subido');

    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
    if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) { await page.reload(); await page.waitForTimeout(1500); }
    comprobar(await page.evaluate(() => !!navigator.serviceWorker.controller), 'el service worker controla la página');
    // Un par de vueltas con la nube para que pasen por el service worker si no se apartasen
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.waitForTimeout(2500);
    const guardado = await page.evaluate(async () => {
      const urls = [];
      for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) urls.push(r.url);
      return urls;
    });
    comprobar(guardado.some((u) => /\/js\/app\.js$/.test(u)) && guardado.some((u) => /pdf-lib/.test(u)) && guardado.some((u) => /logo-aquareforma\.svg$/.test(u)),
      `la aplicación está guardada (${guardado.length} archivos)`);
    comprobar(!guardado.some((u) => /\/v1\//.test(u)), 'nada de la nube en la caché del service worker');

    // Sin conexión: cerrar, recargar y abrir con el PIN
    await page.click('#btn-cerrar');
    await page.waitForSelector('h1:text("Tu panel de presupuestos")');
    sinRed = true;
    await ctx.setOffline(true);
    await page.reload();
    await page.waitForSelector('h1:text("Tu panel de presupuestos")', { timeout: 15000 });
    comprobar(true, 'sin conexión, el panel se abre desde la caché');
    await pin('135792');
    await dentro();
    await page.goto(BASE + '#/presupuestos');
    await page.waitForSelector('.tarjeta:has-text("Cliente Con Service Worker")');
    comprobar(true, 'sin conexión, los presupuestos están');
    await page.goto(BASE + '#/nuevo');
    await page.click('.plantilla >> nth=1');
    await page.waitForSelector('#s-cliente');
    await campo('Nombre y apellidos (o empresa)').fill('Cliente Sin Red');
    await page.waitForTimeout(900);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.waitForFunction(() => /Sin conexión|Por subir/.test(document.getElementById('nube-pill')?.textContent || ''), null, { timeout: 15000 });
    comprobar(true, 'sin conexión, la píldora dice ' + (await pill()).replace('Copia en la nube: ', ''));
    await page.screenshot({ path: `${OUT}/sin-conexion.png` });
    await ctx.setOffline(false);
    sinRed = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await alDia();
    comprobar(true, 'al volver la conexión, se sube');
  } catch (e) {
    mal++;
    console.log('FALLO', e.message);
    await page.screenshot({ path: `${OUT}/fallo.png` }).catch(() => {});
  }
  console.log('ERRORES:', errores.length ? '\n  ' + errores.join('\n  ') : 'ninguno');
  console.log(`Resultado: ${ok} bien, ${mal} mal`);
  await browser.close();
  process.exit(mal || errores.length ? 1 : 0);
})();
