// Cuenta las llamadas a Agua.frame (vacío) y los cuadros del navegador en reposo y con actividad
await new Promise((r) => setTimeout(r, 300));
let n = 0, reposos = 0, raf = 0, vivo = true;
const original = Agua.frame;
Agua.frame = (e) => { n++; if (e.reposo) reposos++; };
(function c() { raf++; if (vivo) requestAnimationFrame(c); })();
const medir = async (ms) => { n = 0; reposos = 0; raf = 0; await new Promise((r) => setTimeout(r, ms)); return { pintados: n, reposo: reposos, cuadros: raf }; };
await new Promise((r) => setTimeout(r, 4500));   // la entrada ya acabó y no hay actividad: reposo
const enReposo = await medir(2000);
// Actividad: scroll cada 100 ms durante 2 s
const t = setInterval(() => window.scrollBy(0, 3), 100);
const conScroll = await medir(2000);
clearInterval(t);
await new Promise((r) => setTimeout(r, 3500));
const otraVez = await medir(2000);
vivo = false; Agua.frame = original;
return { enReposo, conScroll, otraVez };
