// Prueba de extremo a extremo de Ajustes → Precios de la web (servidor local de wrangler en 127.0.0.1:8787, recién
// arrancado: sin cuenta y sin precios). Sin la nube activada la pantalla manda a activarla; con ella: las 27 cifras
// con los de partida, una cifra mal (no se publica y se dice por qué), cambios con los ejemplos al momento, publicar,
// lo publicado en la lectura pública (la que usa la web), que siga al volver y «Volver a los de partida». Si la web
// local está en marcha (sitio/: npm run dev, en 127.0.0.1:8788), comprueba también que enseña los precios nuevos.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const BASE = process.env.BASE || 'http://127.0.0.1:8787/';
const NUBE = process.env.NUBE || new URL(BASE).origin;
const WEB = process.env.WEB || 'http://127.0.0.1:8788';
const OUT = process.env.OUT || '/tmp/aqf-bloc/panel/precios';
const MAESTRA_PRUEBA = Uint8Array.from({ length: 16 }, (_, i) => i + 1);   // la de pruebas/api.mjs
fs.mkdirSync(OUT, { recursive: true });
let ok = 0, mal = 0;
const comprobar = (c, txt) => { if (c) { ok++; console.log('OK  ', txt); } else { mal++; console.log('MAL ', txt); } };
const errores = [];

(async () => {
  const rescate = await import(pathToFileURL(path.join(__dirname, '../../herramientas/rescate.mjs')).href);
  const { DE_PARTIDA } = await import(pathToFileURL(path.join(__dirname, '../../web/js/precios-web.js')).href);
  const { publica: RESCATE } = await rescate.derivarMaestra(MAESTRA_PRUEBA);
  const browser = await chromium.launch();
  async function aparato(nombre, ancho) {
    const ctx = await browser.newContext({
      viewport: { width: ancho, height: ancho < 600 ? 844 : 900 }, locale: 'es-ES', timezoneId: 'Europe/Madrid',
      bypassCSP: true, serviceWorkers: 'block'
    });
    await ctx.route('**/js/config.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
      body: `export const NUBE = '${NUBE}';\nexport const RESCATE = '${RESCATE}';\nexport const WEB = '${WEB}';\n` }));
    // Sin la huella del propio ordenador (Windows Hello, Touch ID): si no, el panel la ofrece al empezar
    await ctx.addInitScript(() => { if (window.PublicKeyCredential) PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => false; });
    const page = await ctx.newPage();
    page.on('console', (m) => {
      if (m.type() !== 'error' && m.type() !== 'warning') return;
      if (/Service Worker registration blocked by Playwright/.test(m.text())) return;
      errores.push(`${nombre} ${m.type()}: ${m.text()}`);
    });
    page.on('pageerror', (e) => errores.push(`${nombre} pageerror: ${e.message}`));
    page.on('requestfailed', (r) => errores.push(`${nombre} requestfailed: ${r.url()} ${r.failure()?.errorText}`));
    page.on('response', (r) => { if (r.status() >= 400) errores.push(`${nombre} HTTP ${r.status()} ${r.url()}`); });
    return {
      ctx, page, nombre,
      foto: (n, completa = false) => page.screenshot({ path: `${OUT}/${nombre}-${n}.png`, fullPage: completa }),
      pin: (p) => page.keyboard.type(p, { delay: 30 }),
      async alDia(t = 20000) {
        await page.waitForFunction(() => { const p = document.getElementById('nube-pill'); return p && !p.hidden && /Al día/.test(p.textContent); }, null, { timeout: t });
      }
    };
  }
  async function elegirPin(a, pin) {
    await a.page.waitForSelector('h1:text-matches("Elige un PIN")');
    await a.pin(pin);
    await a.page.waitForSelector('h1:text("Repite el PIN")');
    await a.pin(pin);
  }
  async function hastaDentro(a, t = 20000) {
    await a.page.waitForFunction(() => !document.body.classList.contains('cerrado') && !document.querySelector('#principal .puerta') && document.querySelector('#principal h1'), null, { timeout: t });
  }
  async function preparar(a, enlace) {
    await a.page.goto(BASE + enlace);
    await a.page.waitForSelector('h1:text("Tu panel de presupuestos")');
    await a.page.click('text=Empezar');
    await elegirPin(a, '135792');
    await a.page.waitForSelector('h1:text("Tu llave de emergencia")', { timeout: 20000 });
    await a.page.click('text=Lo haré más tarde');
    await hastaDentro(a);
  }
  const cifra = (a, nombre) => a.page.locator('fieldset.precio-web', { has: a.page.locator('legend strong', { hasText: nombre }) }).locator('input').first();
  const publicos = async () => (await (await fetch(NUBE + '/v1/web/precios?fresco=1')).json()).precios;

  let actual;
  try {
    // ── Sin la nube activada: la pantalla manda a activarla ──
    const B = await aparato('sin-nube', 1440);
    actual = B;
    await preparar(B, '#/');
    await B.page.goto(BASE + '#/ajustes');
    await B.page.click('a:has-text("Precios de la web")');
    await B.page.waitForSelector('h1:text("Precios de la web")');
    comprobar(await B.page.isVisible('text=activa antes la copia en la nube'), 'sin la nube: pide activarla antes');
    comprobar(await B.page.isVisible('a[href="#/ajustes/nube"]:has-text("Tus aparatos y la nube")'), 'sin la nube: enlace a «Tus aparatos y la nube»');
    await B.foto('01-sin-nube');
    await B.ctx.close();

    // ── Con la nube activada ──
    const A = await aparato('movil', 390);
    actual = A;
    await preparar(A, '#activar/prueba-local');
    await A.alDia();
    comprobar(await publicos() === null, 'la nube empieza sin precios de la web');
    await A.page.goto(BASE + '#/ajustes');
    await A.page.click('a:has-text("Precios de la web")');
    await A.page.waitForSelector('form.form-precios-web', { timeout: 15000 });
    comprobar(await A.page.locator('fieldset.precio-web').count() === 27, '27 cifras');
    comprobar(await cifra(A, 'Piscina de hormigón proyectado').inputValue() === String(DE_PARTIDA.piscina.porM2Lamina[0]), 'piscina: el «desde» de partida (' + DE_PARTIDA.piscina.porM2Lamina[0] + ')');
    comprobar(await cifra(A, 'Calidad alta').inputValue() === '+35', 'calidad alta: «+35»');
    comprobar(await cifra(A, 'Calidad básica').inputValue() === '−15', 'calidad básica: «−15»');
    comprobar(await cifra(A, 'Más de 1,6 m').inputValue() === '8', 'más de 1,6 m: «8» %');
    comprobar(/Todavía no los has cambiado/.test(await A.page.textContent('.estado-precios')), 'estado: todavía sin cambiar');
    const ej0 = await A.page.locator('.ejemplos-web li').allTextContents();
    comprobar(ej0.length === 4 && /25\.000/.test(ej0[0]), 'ejemplos de partida: ' + ej0.join(' · '));
    comprobar(await A.page.getAttribute('a:has-text("Ver la web")', 'href') === WEB, '«Ver la web» lleva a la web');
    await A.foto('02-de-partida');

    // Una cifra mal: no se publica y se dice por qué
    await cifra(A, 'Detección y reparación de fugas').fill('-5');
    await A.page.click('button:has-text("Publicar en la web")');
    await A.page.waitForSelector('.tostada.visible:has-text("Revisa las cifras")');
    const fugas = cifra(A, 'Detección y reparación de fugas');
    comprobar(await fugas.getAttribute('aria-invalid') === 'true', 'cifra mal: marcada (aria-invalid)');
    comprobar(/De 0\s€ a 1\.000\.000\s€/.test(await A.page.locator('fieldset.precio-web', { has: A.page.locator('legend strong', { hasText: 'Detección y reparación de fugas' }) }).locator('.campo-error').textContent()), 'cifra mal: dice los límites');
    comprobar(await A.page.evaluate(() => document.activeElement?.closest('fieldset')?.querySelector('legend strong')?.textContent) === 'Detección y reparación de fugas', 'cifra mal: el foco va a ella');
    comprobar(await publicos() === null, 'cifra mal: no se ha publicado nada');
    await A.foto('03-cifra-mal');

    // Cambios: los ejemplos al momento
    await fugas.fill('275');
    comprobar(await fugas.getAttribute('aria-invalid') === null, 'al corregirla se quita la marca');
    await cifra(A, 'Piscina de hormigón proyectado').fill('850');
    await cifra(A, 'Calidad alta').fill('+40');
    await A.page.waitForTimeout(500);
    comprobar(/Tienes cambios sin publicar/.test(await A.page.textContent('.estado-precios')), 'estado: cambios sin publicar');
    const ej1 = await A.page.locator('.ejemplos-web li').allTextContents();
    comprobar(/27\.200/.test(ej1[0]), 'ejemplo de la piscina con 850 €/m²: ' + ej1[0]);

    // Publicar
    await A.page.click('button:has-text("Publicar en la web")');
    await A.page.waitForSelector('.tostada.visible:has-text("Precios publicados")', { timeout: 15000 });
    comprobar(/Publicados por última vez el/.test(await A.page.textContent('.estado-precios')), 'estado: publicados, con fecha y hora');
    const p = await publicos();
    comprobar(p && JSON.stringify(p.piscina.porM2Lamina) === JSON.stringify([850, DE_PARTIDA.piscina.porM2Lamina[1]]), 'lectura pública: piscina ' + JSON.stringify(p?.piscina?.porM2Lamina));
    comprobar(p && p.fugas.desde === 275 && p.calidad.alta === 1.4, `lectura pública: fugas ${p?.fugas?.desde}, calidad alta ${p?.calidad?.alta}`);
    comprobar(p && JSON.stringify(p.bano) === JSON.stringify(DE_PARTIDA.bano), 'lectura pública: lo no tocado sigue igual');

    // Sigue al volver
    await A.page.goto(BASE + '#/');
    await A.page.goto(BASE + '#/ajustes/precios');
    await A.page.waitForSelector('form.form-precios-web', { timeout: 15000 });
    comprobar(await cifra(A, 'Piscina de hormigón proyectado').inputValue() === '850', 'al volver: 850');
    comprobar(await cifra(A, 'Calidad alta').inputValue() === '+40', 'al volver: «+40»');

    // Volver a los de partida: solo rellena, no publica
    await A.page.click('button:has-text("Volver a los de partida")');
    await A.page.click('dialog[open] button:has-text("Sí, ponerlos")');
    await A.page.waitForSelector('.tostada.visible:has-text("Puestos los precios de partida")');
    comprobar(true, 'los de partida: lo dice a la vista (no solo al lector de pantalla)');
    comprobar(await cifra(A, 'Piscina de hormigón proyectado').inputValue() === String(DE_PARTIDA.piscina.porM2Lamina[0]), 'los de partida: puestos en el formulario');
    comprobar(/Tienes cambios sin publicar/.test(await A.page.textContent('.estado-precios')), 'los de partida: sin publicar todavía');
    comprobar((await publicos()).piscina.porM2Lamina[0] === 850, 'los de partida: la web sigue con los publicados');
    await A.foto('04-de-partida-sin-publicar');
    await A.page.setViewportSize({ width: 1440, height: 900 });
    await A.page.goto(BASE + '#/');
    await A.page.goto(BASE + '#/ajustes/precios');
    await A.page.waitForSelector('form.form-precios-web', { timeout: 15000 });
    await A.foto('05-ordenador', true);
    await A.page.setViewportSize({ width: 390, height: 844 });
    await A.foto('06-movil-entero', true);

    // La web local (si está en marcha) enseña lo publicado
    const enMarcha = await fetch(WEB + '/').then((r) => r.ok).catch(() => false);
    if (enMarcha) {
      const W = await aparato('web', 1440);
      actual = W;
      await W.page.goto(WEB + '/');
      await W.page.waitForFunction(() => /27\.200/.test(document.querySelector('[data-cfg-rango]')?.textContent || ''), null, { timeout: 15000 });
      comprobar(true, 'la web: la piscina de 8 × 4 sale «' + (await W.page.textContent('[data-cfg-rango]')).trim() + '»');
      comprobar(/275/.test(await W.page.textContent('[data-precio="fugas"]')), 'la web: fugas «' + (await W.page.textContent('[data-precio="fugas"]')).trim() + '»');
      await W.ctx.close();
    } else console.log('(la web local no está en marcha: no se comprueba)');
  } catch (e) {
    mal++;
    console.log('FALLO:', e.message.split('\n')[0]);
    if (actual) await actual.page.screenshot({ path: `${OUT}/fallo-${actual.nombre}.png` }).catch(() => {});
  }
  console.log('ERRORES:', errores.length ? '\n' + errores.join('\n') : 'ninguno');
  console.log(`Resultado: ${ok} bien, ${mal} mal`);
  await browser.close();
  process.exit(mal || errores.length ? 1 : 0);
})();
