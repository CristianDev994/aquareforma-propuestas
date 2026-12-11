// La cabecera del panel cabe en una línea, sin salirse, a todos los anchos (con la píldora de la nube en su texto más largo).
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:8787/';
const OUT = process.env.OUT || '/tmp/aqf-bloc/panel/cabecera';
fs.mkdirSync(OUT, { recursive: true });
const ANCHOS = [320, 360, 390, 430, 600, 768, 820, 1023, 1024, 1100, 1180, 1279, 1280, 1366, 1440, 1920];
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  // Sin la huella del propio ordenador (Windows Hello, Touch ID): si no, el panel la ofrece al empezar
  await ctx.addInitScript(() => { if (window.PublicKeyCredential) PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => false; });
  const page = await ctx.newPage();
  const errores = [];
  page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  page.on('pageerror', (e) => errores.push(e.message));
  await page.goto(BASE);
  await page.click('text=Empezar');
  await page.waitForSelector('h1:text("Elige un PIN")');
  await page.keyboard.type('135792', { delay: 20 });
  await page.waitForSelector('h1:text("Repite el PIN")');
  await page.keyboard.type('135792', { delay: 20 });
  await page.waitForSelector('h1:text("Tu llave de emergencia")', { timeout: 20000 });
  await page.click('text=Lo haré más tarde');
  await page.waitForFunction(() => !document.body.classList.contains('cerrado'));
  let mal = 0;
  for (const estado of ['Actualizando', 'Al día']) {
    for (const ancho of ANCHOS) {
      await page.setViewportSize({ width: ancho, height: ancho < 600 ? 844 : 900 });
      await page.evaluate((txt) => {
        const p = document.getElementById('nube-pill');
        p.hidden = false;
        p.className = 'nube-pill';
        p.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"></svg><span class="vh">Copia en la nube: </span><span class="nube-pill-texto"></span>';
        p.querySelector('.nube-pill-texto').textContent = txt;
      }, estado);
      await page.waitForTimeout(60);
      const r = await page.evaluate(() => {
        const cab = document.querySelector('.cab').getBoundingClientRect();
        const fuera = [...document.querySelectorAll('.cab a, .cab button, .nav a')].filter((e) => {
          const b = e.getBoundingClientRect();
          return b.width > 0 && (b.right > innerWidth + 0.5 || b.left < -0.5);
        }).map((e) => e.textContent.trim() || e.getAttribute('aria-label'));
        const nav = document.querySelector('.nav');
        const navAbajo = getComputedStyle(nav).position === 'fixed';
        const partidos = [...document.querySelectorAll('.nav a, .btn-cerrar, .nube-pill')].filter((e) => {
          const b = e.getBoundingClientRect();
          return b.width > 0 && !navAbajo && b.height > 50;
        }).map((e) => e.textContent.trim());
        return { alto: Math.round(cab.height), fuera, partidos, navAbajo, scroll: document.documentElement.scrollWidth > innerWidth };
      });
      const bien = r.alto <= 70 && !r.fuera.length && !r.partidos.length && !r.scroll;
      if (!bien) mal++;
      console.log(`${bien ? 'OK ' : 'MAL'} ${String(ancho).padStart(4)} «${estado}» alto ${r.alto} ${r.navAbajo ? 'barra abajo' : 'barra arriba'}${r.fuera.length ? ' FUERA: ' + r.fuera.join(', ') : ''}${r.partidos.length ? ' EN DOS LÍNEAS: ' + r.partidos.join(', ') : ''}${r.scroll ? ' DESPLAZAMIENTO HORIZONTAL' : ''}`);
      if ([390, 820, 1024, 1280, 1440].includes(ancho) && estado === 'Actualizando') await page.screenshot({ path: `${OUT}/${ancho}.png`, clip: { x: 0, y: 0, width: ancho, height: 90 } });
    }
  }
  await page.setViewportSize({ width: 820, height: 1000 });
  await page.screenshot({ path: `${OUT}/820-entera.png` });
  console.log('ERRORES:', errores.length ? errores.join('\n') : 'ninguno');
  console.log(mal ? `${mal} anchos mal` : 'Todos los anchos bien');
  await browser.close();
})();
