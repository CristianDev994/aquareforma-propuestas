// Sin WebGL (?nivel=0): quita el texto de la portada y devuelve las cajas de cada bloque (px de la ventana)
await document.fonts.ready;
const cajas = {};
for (const [k, sel] of [['titulo', '.hero__titulo'], ['promesa', '.hero__promesa'], ['entradilla', '.hero__entradilla'], ['datos', '.hero__datos']]) {
  const el = document.querySelector(sel);
  if (!el) continue;
  const r = el.getBoundingClientRect();
  cajas[k] = [r.left, r.top, r.right, r.bottom].map((v) => Math.round(v));
}
const st = document.createElement('style');
st.textContent = '.agua-sec *:not(.boton):not(.boton *){color:transparent!important;text-shadow:none!important;}.hero__datos li::before{visibility:hidden}';
document.head.appendChild(st);
await new Promise((r) => setTimeout(r, 400));
return { cajas, sinWebgl: document.documentElement.classList.contains('sin-webgl') };
