// clic-v1.js — estados de la v1 (que no tiene parámetros de estado) para qa-shot.mjs --eval-file, para las
// capturas de «antes» de los pares de antes y después (receta por propuesta en docs/relevo/estado-entrega.md):
//   ?clic=data-vista=agua     pulsa [data-vista="agua"]; también vale un selector CSS: ?clic=input[name=extra][value=led]
//   ?clic=data-modo=terminado,data-ficha=piscina   varios, en orden, con 1,5 s entre uno y otro
//   ?ir=disena:-40            baja al elemento con id «disena» (desplazamiento opcional en px)
//   ?ir=data-fase=7:-100      baja al primer [data-fase="7"]
//   ?espera=8000              ms de espera al final (la v1 anima la cámara; con WebGL por software va lenta)
// Primero pulsa y luego baja. Para ir a una posición en px sin pulsar nada basta tools/nube/ir.js (?ir=1200).
const q = new URLSearchParams(location.search);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const selector = (s) => (/^[\w-]+=[\w-]+$/.test(s) ? `[${s.split('=')[0]}="${s.split('=')[1]}"]` : s);
await document.fonts.ready;
const clics = (q.get('clic') || '').split(',').filter(Boolean);
let pulsados = 0;
for (const [i, c] of clics.entries()) {
  if (i) await espera(1500);
  const boton = document.querySelector(selector(c));
  if (boton) { boton.click(); pulsados++; }
}
const [objetivo, desp = '0'] = (q.get('ir') || '').split(':');
const destino = !objetivo ? null : /=/.test(objetivo) ? document.querySelector(selector(objetivo)) : document.getElementById(objetivo);
if (destino) scrollTo(0, destino.getBoundingClientRect().top + scrollY + parseFloat(desp));
await espera(+(q.get('espera') || 8000));
return { clics: clics.map(selector), pulsados, ir: q.get('ir'), encontrado: !!destino, y: Math.round(scrollY) };
