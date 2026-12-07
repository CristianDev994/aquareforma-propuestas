// Contratos de la v1 uno a uno, en un iframe de la propia página (el padre va con ?sin3d para no pintar dos
// escenas): eventos aqf:* desde el principio (también los que salen antes de que acabe la carga), clases del
// <html> y del escenario, vistas, cascada ⇄ extra, desbordante → «mar», noche solo con LED, fases de la obra
// y el chapuzón al final. Uso: --eval-file=contratos.js sobre «…/05-tu-primer-chapuzon/?sin3d&limpio».
const t0 = performance.now();
const ms = () => Math.round(performance.now() - t0);
const espera = (n) => new Promise((r) => setTimeout(r, n));
const hasta = (cond, tope) => new Promise((res) => { const a = performance.now(); const iv = setInterval(() => { let ok = false; try { ok = !!cond(); } catch (e) { } if (ok || performance.now() - a > tope) { clearInterval(iv); res(ok); } }, 40); });
const q = new URLSearchParams(location.search);
const ifr = document.createElement('iframe');
ifr.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;border:0;z-index:2147483647;background:#fff';
ifr.src = location.pathname + '?limpio' + (q.has('nivel') ? '&nivel=' + q.get('nivel') : '');
const log = [];
const NOMBRES = ['aqf:escena-lista', 'aqf:3d-listo', 'aqf:piscina', 'aqf:vista', 'aqf:dianoche', 'aqf:chapuzon'];
let enganchado = null;
document.body.appendChild(ifr);
await hasta(() => {
  const d = ifr.contentDocument;
  if (d && d !== enganchado && /limpio/.test(d.URL)) {
    enganchado = d;
    NOMBRES.forEach((n) => d.addEventListener(n, (e) => log.push([n, ms(), e.detail == null ? '' : JSON.stringify(e.detail).slice(0, 70)])));
    return true;
  }
  return false;
}, 20000);
const listo = await hasta(() => log.some((l) => l[0] === 'aqf:3d-listo') || (ifr.contentDocument.documentElement.classList.contains('sin-3d') && ms() > 12000), 120000);
const W = ifr.contentWindow, D = ifr.contentDocument, H = D.documentElement, E = D.querySelector('.escenario');
const r = { listo, alListo: { clases: H.className, escenario: E.className, respaldoPorTiempo: !!W.AQF.respaldoPorTiempo, escena: !!W.AQF.escena } };
// Configurador
D.getElementById('disena').scrollIntoView({ block: 'start' });
r.cfgActiva = await hasta(() => H.classList.contains('cfg-activa'), 15000);
await hasta(() => E.classList.contains('interactivo'), 15000);
r.enConfig = { escenario: E.className, touchAction: getComputedStyle(E).touchAction, configAntes: JSON.stringify(W.AQF.config) };
const marcado = (name) => { const el = D.querySelector('input[name="' + name + '"]:checked'); return el && el.value; };
const pulsar = (sel) => { const el = D.querySelector(sel); if (el) el.click(); return !!el; };
const pres = () => [...D.querySelectorAll('[data-vista]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.vista).join(',');
for (const v of ['arriba', 'agua', 'mar', 'jardin']) { pulsar('[data-vista="' + v + '"]'); await espera(300); r['vista_' + v] = pres(); }
pulsar('input[name="tipo"][value="desbordante"]'); await espera(700);
r.desbordante = { vista: pres(), tipo: W.AQF.config.tipo };
pulsar('[data-vista="jardin"]'); await espera(300);
pulsar('input[name="tipo"][value="cascada"]'); await espera(400);
r.tipoCascada = { extraCascada: D.querySelector('input[name="extra"][value="cascada"]').checked };
pulsar('input[name="extra"][value="cascada"]'); await espera(400);
r.quitarExtraCascada = { tipo: marcado('tipo'), extraCascada: D.querySelector('input[name="extra"][value="cascada"]').checked };
pulsar('input[name="extra"][value="cascada"]'); await espera(400);
r.ponerExtraCascada = { tipo: marcado('tipo') };
pulsar('input[name="tipo"][value="clasica"]'); await espera(400);
const chip = D.querySelector('[data-dianoche]');
r.chipSinLed = chip.hidden;
pulsar('input[name="extra"][value="led"]');
r.nocheConLed = await hasta(() => H.classList.contains('es-noche'), 30000);
r.chipConLed = { oculto: chip.hidden, pulsado: chip.getAttribute('aria-pressed') };
chip.click();
r.verDeDia = { esDia: await hasta(() => !H.classList.contains('es-noche'), 30000), pulsado: chip.getAttribute('aria-pressed') };
chip.click(); await hasta(() => H.classList.contains('es-noche'), 30000);
pulsar('input[name="extra"][value="led"]');
r.sinLed = { esDia: await hasta(() => !H.classList.contains('es-noche'), 30000), chipOculto: chip.hidden };
r.config = JSON.stringify(W.AQF.config);
// Obra: fases y chapuzón
const fases = [...D.querySelectorAll('li[data-fase]')];
r.fases = [];
for (const li of fases) {
  li.scrollIntoView({ block: 'center' });
  await hasta(() => li.classList.contains('activa'), 12000);
  r.fases.push(li.dataset.fase + ':' + (li.classList.contains('activa') ? 'activa' : '-') + (H.classList.contains('en-obra') ? '/en-obra' : ''));
}
const nChap = log.filter((l) => l[0] === 'aqf:chapuzon').length;
const fin = D.querySelector('li[data-fase="7"]');
W.scrollBy(0, Math.round(W.innerHeight * 0.9));
r.chapuzonAlFinal = await hasta(() => log.filter((l) => l[0] === 'aqf:chapuzon').length > nChap, 40000);
r.h1Chapuzon = D.querySelector('h1').className;
await espera(1500);
r.eventos = log.map((l) => l.join(' ')).slice(0, 60);
r.recuento = NOMBRES.map((n) => n + '×' + log.filter((l) => l[0] === n).length).join(' ');
return r;
