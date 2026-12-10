# Verificación de la propuesta 5 · «Tu primer chapuzón»

Copias de los scripts con los que se revisó `05-tu-primer-chapuzon/` al cerrar la etapa 4 (diario
`docs/analisis-3d/progreso-05.md`, «Revisión de la etapa 4») y en la ronda 1 de revisión, que se cortó
(7 de diciembre de 2026). Solo leen el repo y nunca tocan el código de la web: los pósters que sacan se quedan
fuera y copiarlos a `img/` ya es un cambio de la web. El estado, los hallazgos y lo que falta están en
[docs/relevo/estado-p5.md](../../../docs/relevo/estado-p5.md).

## Antes de empezar

- **Carpeta de trabajo:** lanza todo desde la raíz del repo (`cd /home/user/aquareforma-propuestas`). Los
  `.sh` ya hacen ese `cd`.
- **Dónde va la salida:** en `/tmp/aqf-bloc/p05/…` (`verif/` los lotes de `qa/`, `visual/` las listas de
  estados, `revision/` lo demás). Los scripts crean la carpeta, que no está en el repo y se pierde al cerrar
  el contenedor. No escribas nunca la salida dentro del repo.
- **Servidor 8000, el repo:** `tools/nube/captura.sh` y `qa/visual.sh` lo arrancan si no está. A mano:
  `cd /home/user/aquareforma-propuestas && nohup python3 -m http.server 8000 --bind 127.0.0.1 >/dev/null 2>&1 &`
- **Servidor 8001, la v1 entregada:** solo para el precio frente a la v1 (`qa/revision.sh`, `pw/precio.mjs`).
  `git fetch origin tag v1-entregada; git worktree add --detach /tmp/aqf-antes v1-entregada; cd /tmp/aqf-antes && nohup python3 -m http.server 8001 --bind 127.0.0.1 >/dev/null 2>&1 &`
  La v1 de la 5 carga three.js de jsDelivr: el precio va con `?sin3d` y no lo necesita.
- **Un Chrome cada vez:** con WebGL por software (SwiftShader) cada fotograma tarda 1-3 s y dos Chrome a la
  vez se estorban.
  - `tools/nube/captura.sh` espera turno con el cerrojo `/tmp/aqf-chrome.lock` hasta 420 s; `qa/cap.sh`
    lo reintenta hasta 6 veces.
  - Playwright y `herr/multi.mjs`, envueltos en el mismo cerrojo: `flock -w 3600 /tmp/aqf-chrome.lock
    timeout 900 node …` (`qa/visual.sh` ya lo hace). Es la receta común de `docs/relevo-3d.md` §5.
- **Nivel de calidad:** sin `?calidad=` ni `?nivel=`, SwiftShader cae al nivel 1. Para ver el 3D completo,
  `?calidad=alta` (nivel 3) a 1440 y `?calidad=media` (nivel 2) a 390.
- **`?debug`:** deja en `window` el contexto `AQF_P5` y `AQF_P5_ir({...})`, que colocan la página en un
  estado y esperan al fotograma completo. Lo necesitan `eval/peso.js`, `eval/desglose.js`, `eval/poster.js`
  y todas las listas de `estados/`.
- **Playwright (solo `pw/`):** el paquete se busca en `$AQF_PLAYWRIGHT/node_modules/playwright` (por
  defecto `/opt/node-tools`, la imagen de la nube, Playwright 1.63) y los navegadores en
  `PLAYWRIGHT_BROWSERS_PATH` (en la nube, `/opt/pw-browsers`). En otra máquina: `npm i playwright` en una
  carpeta, `npx playwright install chromium` y `export AQF_PLAYWRIGHT=<esa carpeta>`.
- **Chrome del sistema:** `herr/multi.mjs` usa `CHROME_PATH` (por defecto `/usr/bin/google-chrome`) y fuerza
  SwiftShader aunque haya GPU. `tools/qa-shot.mjs` usa `--chrome=` o `CHROME_PATH`.
- **Python:** Python 3 con Pillow (`herr/hoja.py`, `herr/convertir-poster.py`).
- **Prueba de sintaxis:** `tools/verificacion/p5/comprobar.sh` revisa todos los scripts y las listas de
  estados sin servidor ni Chrome.
- **Dónde sale lo que devuelve un eval:** en `<carpeta>/report.json`, en `viewports["<ancho>"].evalResult`
  (un `--eval-file` también deja `<ancho>-eval.jpg` y lo escribe en el registro como `eval result:`). Si es un
  texto con JSON dentro (`peso.js`), hay que leerlo con `json.loads` otra vez.
- **Abreviaturas de los comandos:**
  - `U=http://127.0.0.1:8000/05-tu-primer-chapuzon/`
  - `V=tools/verificacion/p5`
  - `L="flock -w 3600 /tmp/aqf-chrome.lock timeout 900"`
  - `S=/tmp/aqf-bloc/p05/revision` (créala antes con `mkdir -p $S`: la redirección `>` no crea carpetas)

## `qa/` · Lotes de `tools/nube/captura.sh` (qa-shot por turnos)

Los lotes de la etapa 4 se esperaban unos a otros con marcas `FIN` en archivos de salida. Aquí se han juntado
en cuatro y sin esas esperas: cada uno espera solo su turno de Chrome.

| Script | Qué comprueba | Comando | Necesita | Salida |
|---|---|---|---|---|
| `cap.sh` | Una captura de qa-shot con reintentos si el cerrojo de Chrome no llega a tiempo (lo usan los lotes) | `$V/qa/cap.sh "${U}?calidad=alta&t=5&limpio" portada --widths=1440 --no-scroll --wait=1500 --eval-file=tools/nube/esperar-3d.js` | 8000 | `/tmp/aqf-bloc/p05/verif/<nombre>/` y `<nombre>.log` (cambia la carpeta con `O=…`) |
| `revision.sh` | La revisión de la etapa 4: contratos en un iframe, precio frente a la v1 (y `comparar-precio.py`), teclado, foco, SVG sin 3D, qué póster baja, `?sin3d` con 8 capturas, `file://`, QA de 8 capturas a 1440 y 390 con `--settle=5000` y movimiento reducido | `$V/qa/revision.sh > /tmp/aqf-bloc/p05/revision.out 2>&1` (40-60 min) | 8000 y 8001 | `/tmp/aqf-bloc/p05/verif/<prueba>/report.json`; lo esperado, en `docs/relevo/estado-p5.md` §3 |
| `coste.sh` | Coste de un fotograma entero y peso descargado por nivel (`?nivel=3`, `2` y `1`, a 1440 y 390), el desglose por objeto y pasada, y las dos tablas del diario | `$V/qa/coste.sh > /tmp/aqf-bloc/p05/coste.out 2>&1` (unos 30 min) | 8000 | `verif/m1`…`m3`, `verif/desglose` y las tablas al final de `coste.out` |
| `posters.sh` | Los pósters con el propio motor (PNG a 2× sin el HTML) y su paso a WebP de calidad 72 | `$V/qa/posters.sh > /tmp/aqf-bloc/p05/posters.out 2>&1` (unos 10 min) | 8000, Pillow | `verif/poster/poster-*.webp` y `*-vista.jpg` para mirarlos |
| `visual.sh` | La revisión visual: cada lista de `estados/` en una sola carga con `herr/multi.mjs` (1440 en nivel 3; `movil` a 390 en nivel 2) | `$V/qa/visual.sh` (las cinco) o `$V/qa/visual.sh chap` | 8000 | `/tmp/aqf-bloc/p05/visual/<lista>/<ancho>-<estado>.jpg`, `report-<ancho>.json` y `<lista>.log` |
| `estados.sh` | Estados sueltos con nombre, una carga por estado y `tools/nube/esperar-3d.js` (antepone `t=5&limpio&calidad=alta&`; con `!` delante va la URL tal cual) | `$V/qa/estados.sh /tmp/aqf-bloc/p05/sueltos 1440 mar "seccion=disena&vista=mar" f27 "fase=2.7"` | 8000 | `<carpeta>/<nombre>/<ancho>-eval.jpg` y una línea por estado con el tiempo de `listo` |

## `eval/` · Para `--eval-file` de qa-shot (código que corre en la página; puede usar `await` y `return`)

Todas con `--no-scroll`, para que la captura y el eval vayan antes de la serie de desplazamientos.

| Script | Qué comprueba | Comando | Necesita | Salida |
|---|---|---|---|---|
| `contratos.js` | Contratos de la v1 uno a uno con la página dentro de un iframe (el padre con `?sin3d` para no pintar dos escenas): eventos `aqf:*` desde que nace el documento, clases del `<html>` y del escenario, vistas, desbordante → «mar», cascada ⇄ extra, noche solo con LED, «Ver de día», fases de la obra y el chapuzón final | `tools/nube/captura.sh "${U}?sin3d&limpio" $S/contratos --widths=1440 --no-scroll --wait=500 --timeout=1000 --eval-file=$V/eval/contratos.js` (repite con `--widths=390`) | 8000 | `evalResult` con cada contrato, los eventos y su recuento |
| `precio.js` | Precio en vivo en cinco diseños, leído a los 900 ms (la cifra corre 420 ms): rango, m², m³, plazo, anuncio, enlaces de WhatsApp y correo, precio de los extras, casillas y `AQF.config` | `tools/nube/captura.sh "${U}?sin3d&limpio" $S/precio-v2 --widths=1440 --no-scroll --wait=1000 --eval-file=$V/eval/precio.js` y lo mismo en el 8001 a `$S/precio-v1`; luego `herr/comparar-precio.py` | 8000 y 8001 | `evalResult`: una entrada por diseño |
| `teclado.js` | Un `h1`, orden de tabulación (primera y últimas paradas), objetivos táctiles de menos de 44 px a 390 y el foco final en «Desde el mar». Su columna de indicador de foco no vale en Chrome sin pantalla: para eso, `foco.js` | `tools/nube/captura.sh "${U}?limpio" $S/teclado --widths=1440,390 --no-scroll --wait=1000 --timeout=700 --eval-file=$V/eval/teclado.js` | 8000 | `evalResult` con `h1`, `paradas`, `pequenos` y `focoFinal` |
| `foco.js` | Indicador de foco en cada parada: copia las reglas `:focus-visible` de la hoja a una clase `.qa-foco` (sin pantalla ni `:focus` ni `:focus-visible` se cumplen) y mira qué cambia en cada parada; al final, «Desde el mar» y el botón pulsado con la clase puesta (captura) | `tools/nube/captura.sh "${U}?limpio" $S/foco --widths=1440,390 --no-scroll --wait=1500 --timeout=1000 --eval-file=$V/eval/foco.js` | 8000 | `evalResult` con `paradas`, `tipos` y `sinIndicador` (lo esperado: vacío); `<ancho>-eval.jpg` con el anillo de los botones de vista |
| `svg.js` | Sin 3D: la ilustración SVG del configurador a la vista y siguiendo al diseño (desbordante de 11 m con LED), sin lienzo y sin botón de noche | `tools/nube/captura.sh "${U}?sin3d&limpio" $S/svg --widths=1440,390 --no-scroll --wait=1000 --timeout=1000 --eval-file=$V/eval/svg.js` | 8000 | `evalResult` con `figuraVisible`, `cambia`, `medidas`, `chipNoche` y `rotulo` |
| `posters-red.js` | Qué póster se descarga en cada ancho | `tools/nube/captura.sh "${U}?sin3d&limpio" $S/red390 --widths=390 --no-scroll --wait=500 --eval-file=$V/eval/posters-red.js` (a 390 solo, en una carga limpia: si la pestaña viene de 1440 sale también el de escritorio) | 8000 | `evalResult` con `currentSrc` y las peticiones `poster-*` |
| `peso.js` | Coste de un fotograma entero con todas las pasadas y el mapa de sombras repintado a la fuerza (llamadas, triángulos, texturas, programas) en portada, jardín, obra 3,5, «Desde el mar» y «Desde arriba», más los bytes por tipo | `tools/nube/captura.sh "${U}?debug&limpio&t=5&nivel=3" $S/m3 --widths=1440,390 --no-scroll --wait=1500 --timeout=1000 --eval-file=$V/eval/peso.js` (y `nivel=2`, `nivel=1` a `m2`, `m1`) | 8000, `?debug` | `evalResult` (texto JSON); tablas con `herr/tabla-coste.py $S m` y `herr/tabla-peso.py $S m` |
| `desglose.js` | Triángulos por objeto y por pasada (escena, reflejo, sombra) en la portada con y sin sombras y desde el mar: qué pesa de verdad | `tools/nube/captura.sh "${U}?debug&limpio&t=5&nivel=3" $S/desglose --widths=1440 --no-scroll --wait=1500 --timeout=600 --eval-file=$V/eval/desglose.js` | 8000, `?debug` | `evalResult` con `suma` y los 22 objetos que más pesan |
| `poster.js` | El lienzo de la portada a 2× en PNG justo después del posproceso, con el gobernador apagado y `S.dpr = 2`. Ronda 6: con lo que llega después del «listo» (lona y madera) en su color liso, que es lo que enseña el primer fotograma (`evalResult.diferidasAntes` dice si llegaron antes de poder pararlas) | Escritorio, a 1890 × 900: `tools/nube/captura.sh "${U}?debug&calidad=alta&t=5&limpio&poster" $S/poster/gen1890 --widths=1890 --height=900 --no-scroll --wait=1000 --timeout=800 --eval-file=$V/eval/poster.js` (y `gen390` a 390). Los «quietos», sin `&poster` y con `--reduced-motion`, en otra carpeta. Luego `herr/convertir-poster.py` en cada una | 8000, `?debug` | `evalResult.png` (data URL) |
| `lcp.js` | FCP y entradas de LCP: si el póster es el elemento más grande y cuándo se pinta | `tools/nube/captura.sh "${U}?limpio" $S/lcp --widths=1440,390 --no-scroll --wait=500 --eval-file=$V/eval/lcp.js` | 8000 | `evalResult` con `fcp` y `lcp` |
| `medir-poster.js` | Caja del póster frente al escenario, archivo elegido y `object-position` | `tools/nube/captura.sh "${U}?limpio&calidad=alta" $S/medir --widths=1440,390 --no-scroll --wait=500 --eval-file=$V/eval/medir-poster.js` | 8000 | `evalResult` |
| `sondeo-poster.js` | Relevo póster → lienzo: cada 0,7 s, la clase `.listo` del escenario, la opacidad del lienzo y el estado del póster, hasta que el 3D está listo | `tools/nube/captura.sh "${U}?limpio&calidad=alta" $S/sondeo --widths=1440 --no-scroll --wait=100 --eval-file=$V/eval/sondeo-poster.js` | 8000 | `evalResult.log` (con SwiftShader no dice nada del salto en un móvil real) |

## `pw/` · Playwright (revisión técnica de la ronda 1)

| Script | Qué comprueba | Comando | Necesita | Salida |
|---|---|---|---|---|
| `contratos.mjs` | Contratos con el 3D encendido y eventos de usuario de verdad: eventos `aqf:*`, clases, lienzo con `aria-hidden`, rótulos, arrastre (clase `arrastrando`), vistas, pestañas, desbordante → «mar», cascada ⇄ extra, LED y «Ver de día», y las fases de la obra al bajar (a 390, con toques y `pan-y`). **En la ronda 1 se cortó en la obra a 1440**: la parte de la obra y el ancho 390 no han corrido nunca hasta el final | `$L node $V/pw/contratos.mjs 1440 > $S/contratos-1440.out 2>&1` (390: `390`; un segundo argumento añade parámetros, p. ej. `"&calidad=alta"`; el tercero cambia la carpeta) | 8000, Playwright | registro por pantalla y en `$S/tecnica/contratos-<ancho>.log`, capturas `-portada`, `-config`, `-desbordante-mar`, `-noche` y `-final-obra.jpg` en `/tmp/aqf-bloc/p05/revision/tecnica/` |
| `precio.mjs` | Precio de la v1 (8001) y de la propuesta (8000) en 36 diseños (4 tipos × 8 medidas y los acoples de la cascada) a 1440 y 390, con los mismos pasos de usuario | `$L node $V/pw/precio.mjs > $S/precio.json 2>&1` | 8000, 8001, Playwright | JSON: `casos`, `iguales`, `diferencias` (lo esperado: 72, 72 y vacío) |
| `encaje.mjs` | Ronda 6: ¿el primer fotograma de la grúa repite el recorte del póster? A cada tamaño, el póster como lo pinta la página (`?sin3d`), la escena en el arranque de la grúa (entrada 0,0001) y en su encuadre propio, sin texto | `$L node $V/pw/encaje.mjs $S/encaje 1366x657 390x750 …` | 8000, `?debug` | `<tam>-poster.png`, `-grua.png` y `-propio.png`, y el campo de visión y la lente de cada uno (compararlos con correlación de bordes) |
| `diferidas.mjs` | Ronda 6: la portada al revelarse y después de lo que llega tras el «listo» (lona, madera, corteza, gazanias y mesa), con movimiento reducido; también el `sy` de la portada (el del móvil a 390 × 844 es `SY_POSTER_M` en `camara.js`) | `$L node $V/pw/diferidas.mjs $S/dif "1440x900:&calidad=alta" "390x844:&calidad=media"` | 8000, `?debug` | `<tam>-a.png` y `-b.png` (diferenciarlos), estado de lo diferido y `rA` |
| `poster-tam.mjs` | Ronda 6: el póster tal como lo pinta la página (`?sin3d`) a varios tamaños de ventana, con y sin texto, y el archivo elegido | `$L node $V/pw/poster-tam.mjs $S/ptam 1366x657 1920x960 390x750 …` (con `r` al final del tamaño, movimiento reducido) | 8000 | `<tam>.png` y `<tam>-sin.png` |
| `portada-movil.mjs` | Ronda 6: la portada vertical (reloj fijo, movimiento reducido) a varios tamaños, con el flotador en pantalla (su centro y su caja en píxeles), el texto, la barra de contacto y el rótulo, y la lente (`rA`). Con `/visible` tras el tamaño, un teléfono de verdad: el lienzo mide 100lvh y al cargar las barras del navegador tapan su parte de abajo (`390x745/664` es un iPhone 12-15 en Safari; `360x740/684`, un Samsung pequeño en Chrome; `430x833/752`, un Pro Max), imitado con una franja gris y la barra, el rótulo y la sonda del hueco libre subidos. Con un JSON tras `@nombre:`, encuadres de prueba (`AJ.portadaM`, `"flot"` para `FLOT_V`, `"grua"`/`"gruaM"` para la grúa) y `"u"`, un punto de la grúa de entrada | `$L node $V/pw/portada-movil.mjs $S/pm 390x844 390x745/664 '390x745/664@u60:{"u":0.6}' 768x1024` (`+t=64` tras el tamaño: otro instante de la deriva) | 8000, `?debug` | `<tam>[-nombre].png` (página) y `-lienzo.png`; por caso, `rA`, `flotPx` (`c` y `caja`), `textoBottom`, `barraTop`, `rotulo` y `hueco` |

## `herr/` · Herramientas sueltas

| Script | Qué comprueba | Comando | Necesita | Salida |
|---|---|---|---|---|
| `multi.mjs` | Varias capturas de estados en una sola carga (CDP, SwiftShader): por estado, `pre` (JS), `ir` (lo que recibe `AQF_P5_ir`), `post`, `settle`, y `frames`/`every` para una secuencia | `$L node $V/herr/multi.mjs "${U}?debug&calidad=alta&t=5&limpio" /tmp/aqf-bloc/p05/visual/chap --width=1440 --states=$V/estados/chap.json` (`--rm` para movimiento reducido) | 8000, Chrome | `<ancho>-<estado>.jpg` y `report-<ancho>.json` (consola, excepciones, fallidas, tiempo de `listo` y lo que devuelve cada estado) |
| `secuencia.mjs` | Secuencias con tiempo virtual (ronda 6): `performance.now`, `Date.now`, `requestAnimationFrame` y temporizadores van por un reloj propio que solo avanza cuando el guion da un paso, así que con WebGL por software la escena se comporta como en un equipo a 1000/dt fps y cada captura es un fotograma de verdad (grúa, viajes entre vistas, obra con el scroll, chapuzón). Con `--medir`, por paso: ms del hilo principal, llamadas de dibujo y triángulos del fotograma (todas las pasadas); `--sin-pintar`, solo la lógica; `--perfil`, perfil de CPU y las funciones con más tiempo propio; `--picos=12` (con `--medir` y `--perfil`), de cada paso que pase de 12 ms de JS, sus funciones más caras (el perfil se reparte por pasos con una marca al empezar cada uno) | `$L node $V/herr/secuencia.mjs "${U}?limpio&calidad=alta&debug" /tmp/aqf-bloc/p05/sec/obra --width=1280 --height=800 --guion=guion.json` (guion: `[{ name, pre?, frames, dt?, cada?, paso? }]`, `paso` con `k` y `t`; `cada: 0` sin capturas; `--al-revelar` empieza en la revelación; `--visible=664` con `--height=745`, un iPhone en Safari como en `pw/portada-movil.mjs`) | 8000, Chrome | `<ancho>-<name>-f<k>.jpg` y `report-<ancho>.json` (con `--medir`: `msJS`, `llamadas`, `triangulos` y `porPaso`; con `--perfil`: `perfil` y `perfil-<ancho>.cpuprofile`; con `--picos`: `picos`, y en el registro, «pico estado #paso») |
| `estrenos.py` (con `guiones/estrenos.json`) | Lo que se estrena en cada paso de la portada, la bajada al configurador, la obra (fases 0,6 a 7) y el chapuzón (ronda 6): los programas que se compilan tras el primer paso, con lo que cambia su clave frente al más parecido de los que ya había (`renderer.info.programs`), y las subidas de texturas a la GPU (`texImage2D` con datos, `texSubImage2D`, mipmaps), con su imagen o su tamaño. Lo que sale en plena bajada es un tirón con la GPU de verdad. Necesita `?debug` | `$L node $V/herr/secuencia.mjs "${U}?limpio&calidad=alta&debug" /tmp/aqf-bloc/p05/estrenos --width=1024 --height=640 --guion=$V/guiones/estrenos.json` y luego `python3 $V/herr/estrenos.py /tmp/aqf-bloc/p05/estrenos/report-1024.json` | 8000, Chrome | Programas al empezar, nuevos (estado, paso, sombreador, diferencias) y subidas por estado y paso |
| `contraste.py` (con `estados/contraste.json`) | Contraste del titular (letra a letra) y de la entradilla (palabra a palabra) de la portada sobre el 3D (ronda 6): percentil 2 del fondo sin el texto ni el halo frente al color del texto, con umbral de 3:1 y 4,5:1. Necesita `?debug` | `$L node $V/herr/multi.mjs "${U}?limpio&debug&calidad=media" /tmp/aqf-bloc/p05/contraste --width=390 --states=$V/estados/contraste.json` (1440: `calidad=alta` y `--width=1440`) y luego `python3 $V/herr/contraste.py /tmp/aqf-bloc/p05/contraste 390` | 8000, Chrome, Pillow | Mínimo, mediana y las cinco cajas peores de cada uno, con «bien» o «FALLA» |
| `profundidad.mjs` | `profundidad()` del vaso igual en `js/main.js` (precio), `js/escena/base.js` (3D) y la v1 (`js/escena-piscina.js` de `v1-entregada`, con `git show`) en 28 872 puntos | `node $V/herr/profundidad.mjs` | git con la etiqueta `v1-entregada` | `{ puntos, maxDif_main_vs_base, maxDif_main_vs_v1 }`; sale con 1 si alguna no es 0 |
| `comparar-precio.py` | Caso a caso, lo que devuelve `eval/precio.js` en la v1 y en la propuesta | `python3 $V/herr/comparar-precio.py $S/precio-v1/report.json $S/precio-v2/report.json` | Python 3 | «iguales N de N» por ancho y cada diferencia; sale con 1 si hay alguna |
| `tabla-coste.py` | La tabla de coste del diario (llamadas / triángulos por estado, texturas y programas) desde `<prefijo>1..3` de `eval/peso.js` | `python3 $V/herr/tabla-coste.py $S m` | Python 3 | tabla Markdown; marca `ERRORES n` si hubo consola o peticiones fallidas |
| `tabla-peso.py` | Peso descargado por tipo, modelos, cielo, póster y JS en gzip por nivel, desde las mismas salidas | `python3 $V/herr/tabla-peso.py $S m` | Python 3 | texto |
| `convertir-poster.py` | Del PNG a 2× de `eval/poster.js` a los WebP: escritorio de 1890 × 900 a 1× y 1,5× (ronda 6; el 2× se hace pero no se usa) y móvil de 390 × 844 a 1× y 2×, con Lanczos y `method=6`, y una vista JPG de cada uno | `python3 $V/herr/convertir-poster.py $S/poster 72` | Pillow | `poster-escritorio(@1.5x).webp`, `poster-movil(@2x).webp` y `*-vista.jpg` en esa carpeta (los quietos se copian a `img/` con `-quieto` en el nombre) |
| `hoja.py` | Hoja de contactos con el nombre de la carpeta de cada captura | `python3 $V/herr/hoja.py /tmp/aqf-bloc/p05/hoja.jpg 480 3 $S/*/1440-eval.jpg` | Pillow | un JPG |

## `estados/` · Listas para `herr/multi.mjs`

Cada entrada: `{ "name": …, "ir": {…} }` o `{ "name": …, "pre": "código" }` (el código puede usar `await` y
`return`). URL: `${U}?debug&calidad=alta&t=5&limpio` (1440) o `${U}?debug&calidad=media&t=5&limpio` (390).

| Lista | Estados | Notas |
|---|---|---|
| `cfg.json` | portada y configurador desde el jardín, arriba, a ras de agua y desde el mar | de la ronda 1 (capturada a 1440) |
| `obra.json` | rebobinado (`intro` 0,30, 0,55 y 0,85) y las fases 0,5 … 6,8 | de la ronda 1 (capturada a 1440) |
| `chap.json` | fases 7,0 y 7,3, chapuzón a 0 … 2 s y fase 8 | de la ronda 1 (capturada a 1440) |
| `noche-rebose.json` | noche con los LED (todos; 0,2 s, uno; 0,55 s, dos; 3 s), a ras de agua de noche y desbordante con rebose desde el mar y el jardín | de la etapa 3; empieza pulsando el extra LED, así que la URL no debe llevar `&noche` ni `&extras=led` (lo apagaría) |
| `movil.json` | portada, fases y chapuzón a 390 | de la etapa 3 |
| `texturas.json` | unidades de textura por programa frente a `MAX_TEXTURE_IMAGE_UNITS` tras pasar por configurador, obra y chapuzón | de la etapa 3; el resultado va en `report-<ancho>.json` (`states[0].r`) |
| `contraste.json` | portada tal cual y sin el texto ni el halo (con las cajas de letras y palabras) | de la ronda 6; para `herr/contraste.py` |

## Cambios respecto a los originales

- Rutas del bloc de notas cambiadas a `/tmp/aqf-bloc/p05/…` y nombres más claros (`precio2.js` → `precio.js`,
  `teclado4.js` → `foco.js`, `tabla.py` → `tabla-peso.py`, `tabla2.py` → `tabla-coste.py`).
- `pw/`: de CommonJS a módulos (`createRequire` con `$AQF_PLAYWRIGHT`, como en la propuesta 1);
  `contratos.mjs` admite la carpeta de salida como tercer argumento.
- `herr/profundidad.mjs` lee la v1 con `git show` (no se copia código de la v1) y sale con 1 si hay diferencias.
- `herr/tabla-*.py` y `herr/convertir-poster.py` reciben la carpeta (y el prefijo o la calidad) por argumento;
  `convertir-poster.py` ya no apunta a `img/` y usa 72 por defecto, la calidad de los pósters actuales.
- `qa/`: los lotes 1-8 de la etapa 4 juntados en `revision.sh`, `coste.sh` y `posters.sh`, sin las esperas a
  marcas `FIN`; `visual.sh` es la forma en que la ronda 1 lanzaba `multi.mjs`.
- `estados/movil.json`, `noche-rebose.json` y `texturas.json` venían en el formato de un `multi.mjs` anterior
  (`{ nombre, js }`) y se han pasado a `{ name, pre }`; `noche-rebose.json` junta dos listas y empieza en el
  configurador.
- Nuevos: `comparar-precio.py` y `comprobar.sh`. Se ha añadido una línea de cabecera a los eval que no la tenían.

## Qué se ha probado de estas copias

- `comprobar.sh`: sintaxis bien en todos (34 archivos).
- Sin Chrome, contra las salidas reales de la etapa 4: `profundidad.mjs` (28 872 puntos, las dos diferencias
  a 0), `comparar-precio.py` (5 de 5 iguales, 0 errores), `tabla-coste.py` (sale la misma tabla del diario),
  `tabla-peso.py` y `convertir-poster.py` (los cuatro WebP salen byte a byte iguales a los de `img/`).
- Los eval son los mismos que corrieron en la etapa 4 (solo cambia la cabecera de algunos). Los lotes de `qa/`,
  `visual.sh`, `estados.sh`, las listas convertidas y los `pw/` en módulos **no se han vuelto a lanzar en
  esta forma**: si algo falla, mira primero la ruta o el argumento cambiado.

## Lo que no se ha copiado

- `precio.js` de la primera pasada (leía a los 400 ms y pillaba la cifra a medio camino) y `teclado2.js` y
  `teclado3.js` (los sustituye `foco.js`).
- El `multi.mjs` de la etapa 3 (formato `{ nombre, js }`) y `poster.mjs` (pósters por CDP: no es el método
  de los pósters actuales).
- Herramientas de un solo uso: la de encuadres de la etapa 4 y los diagnósticos de las etapas 1 y 2 (cielo,
  sol, rayos, IBL), escritos para el código de entonces y sin comprobar con el de ahora.
- La copia arreglada de `linkcheck`: el arreglo ya está en `tools/linkcheck.mjs` (0f3edcb).
- No había script de contraste de la 5 hasta la ronda 6 (`herr/contraste.py`, solo el texto de la portada): el
  1,1-1,3:1 del anillo de foco sobre el 3D se midió a mano en la captura. Para medirlo, `tools/verificacion/p1/herr/lum.py` (luminancia WCAG por zonas de una captura) sirve
  igual, sobre el `<ancho>-eval.jpg` de `eval/foco.js`.
- Copias del código de la v1, capturas e informes.
