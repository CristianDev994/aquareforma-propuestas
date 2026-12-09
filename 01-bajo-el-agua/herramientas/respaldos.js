/* herramientas/respaldos.js — renderiza con el motor 3D (niveles 2-3) los fotogramas de los respaldos
   sin WebGL (img/agua-estatica*.{avif,webp,jpg}). No lo usa la página: es un --eval-file de
   tools/qa-shot.mjs (o de tools/nube/captura.sh), y respaldos.py saca las imágenes del informe.

   Agua abierta, sin paredes, sin texto encima (sin sombras ni máscara de legibilidad) y sin logo: la
   imagen va fija detrás de todas las secciones de agua. El logo del respaldo lo pone el CSS con el
   SVG de la cabecera (así sigue siendo fácil de cambiar).

   Parámetros en la URL de la página (además de ?calidad=alta&t=7.3&poster&limpio):
     rprof=0.42   e.prof de cada fotograma (luz que llega al fondo y contraste de las cáusticas; varios
                  con comas: un PNG por valor)
     rfondo=0.6   data-prof del fondo (su hondura: 0 → 1 m, 3 → 3 m)
     rt=7.3       instante del agua (s)
     expo=0.6     (del motor) la exposición: los de serie van a 0,6 para que el blanco quede ≥ 4,5:1 en el p90
   Los de serie (9 de diciembre): rprof=1&rfondo=3&expo=0.6. El horizontal, 1600 × 1000 a 2×; el vertical,
   con --widths=390 --dpr=3 y respaldos.py --ancho=780 --nombre=agua-estatica-movil:
     tools/nube/captura.sh "http://127.0.0.1:8000/01-bajo-el-agua/?calidad=alta&t=7.3&poster&limpio&rprof=1&rfondo=3&expo=0.6" \
       /tmp/resp-h --widths=1600 --height=1000 --dpr=2 --no-scroll --wait=1500 \
       --eval-file=01-bajo-el-agua/herramientas/respaldos.js
     python3 01-bajo-el-agua/herramientas/respaldos.py /tmp/resp-h/report.json /tmp/resp-h/png \
       --nombre=agua-estatica --prof=1 --destino=01-bajo-el-agua/img
   Código propio. */
const limite = new Promise((r) => setTimeout(() => r('tiempo agotado'), 120000));
const listo = window.AQF3D && (window.AQF3D.listoPromesa
  || new Promise((r) => addEventListener('aqf3d:listo', (e) => r(e.detail), { once: true })));
const estado = await Promise.race([listo, limite]);
const A = window.Agua;
if (!A || !A._nivel3) return { error: 'sin motor 3D (¿falta ?calidad=alta o hay file://?)', estado };
const q = new URLSearchParams(location.search);
const profs = (q.get('rprof') || '0.42').split(',').map(Number).filter(Number.isFinite);
const fondo = Number(q.get('rfondo') || 0);
const t = Number(q.get('rt') || 7.3);

// El mundo: un solo vaso que cubre la ventana de sobra, con el fondo a la hondura pedida; main.js no
// puede cambiarlo mientras tanto (sus llamadas se ignoran)
A.mundo([{ id: 'respaldo', top: -4000, bottom: 12000, prof: fondo, seco: false }],
  { orillas: [{ y: -4000, arriba: false, semilla: -1 }], pie: 12000, profMax: 3 });
A.sombras([]);
A.logo(0, 0, 0, 0);
// Sin la máscara de legibilidad de los renglones de la página (un lienzo negro de 1 px): con ella, el agua
// salía plana y sin cáusticas detrás de donde está el texto de la portada
if (A.mascaraTexto) { const c = document.createElement('canvas'); c.width = c.height = 1; A.mascaraTexto(c, 1); }
A.mundo = () => {}; A.sombras = () => {}; A.logo = () => {}; A.mascaraTexto = () => {};
const cuadro = () => new Promise((res) => requestAnimationFrame(() => res()));
await cuadro(); await cuadro();
const e = (prof) => ({ t, scrollY: 0, scrollFondo: null, prof, luz: 1, intro: null, orillas: [], medir: false,
  reposo: false, ahoraMs: performance.now() });
const imagenes = [];
for (const p of profs) {
  A.captura(e(p), 'image/png');   // el primero asienta la simulación y las cáusticas
  imagenes.push({ prof: p, url: A.captura(e(p), 'image/png') });
  await cuadro();
}
return { estado, w: innerWidth, h: innerHeight, dpr: devicePixelRatio, fondo, t,
  info: A._nivel3.info ? A._nivel3.info() : null, imagenes };
