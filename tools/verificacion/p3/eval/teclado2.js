// Teclado (2): como teclado.js, pero el cierre se pide con dlg.requestClose(), que sigue los mismos pasos que
// la tecla Escape en un <dialog> modal (un KeyboardEvent sintético no lo cierra: el navegador solo atiende teclas
// de verdad). Comprueba también Tab dentro de la ficha, el botón «Cerrar» y que el foco vuelve a quien la abrió.
await (window.AQF3D && window.AQF3D.listoPromesa);
await new Promise((r) => setTimeout(r, 1200));
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const desc = (el) => el ? (el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : '') + ' «' + (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 32) + '»') : null;
const visibles = [...document.querySelectorAll('button[data-ficha="piscina"]')].filter((b) => b.offsetParent && !b.closest('[inert]'));
const out = { candidatos: visibles.map(desc) };
const p = visibles[0];
if (!p) return out;
const dlg = document.querySelector('dialog#ficha');
out.requestClose = typeof dlg.requestClose === 'function';
// 1) Abrir con el punto (Intro = clic en un <button>) y cerrar como con Escape
p.focus({ focusVisible: true }); p.click(); await pausa(2000);
out.abierta = dlg.open; out.focoDentro = dlg.contains(document.activeElement); out.foco = desc(document.activeElement);
const enfocables = [...dlg.querySelectorAll('a[href], button:not([disabled])')].filter((e) => e.offsetParent);
out.enfocablesEnFicha = enfocables.length;
let cancelado = false; dlg.addEventListener('cancel', () => { cancelado = true; }, { once: true });
if (out.requestClose) dlg.requestClose(); else dlg.close();
await pausa(1500);
out.escape = { evento: cancelado, cerrada: !dlg.open, vuelveAlPunto: document.activeElement === p, foco: desc(document.activeElement), claseFicha: document.querySelector('.stage').classList.contains('is-ficha') };
// 2) Abrir otra vez y cerrar con el botón «Cerrar la ficha»
p.click(); await pausa(2000);
dlg.querySelector('.ficha__cerrar').click(); await pausa(1500);
out.boton = { cerrada: !dlg.open, vuelveAlPunto: document.activeElement === p };
// 3) «Siguiente» dentro de la ficha cambia de ficha sin perder el foco
p.click(); await pausa(2000);
const sig = dlg.querySelectorAll('.ficha__paso')[1]; sig.focus(); sig.click(); await pausa(1500);
out.siguiente = { ficha: window.AQF && window.AQF.ficha, foco: desc(document.activeElement) };
dlg.close(); await pausa(1200);
out.final = { cerrada: !dlg.open, foco: desc(document.activeElement) };
p.focus({ focusVisible: true });
await pausa(600);
return out;
