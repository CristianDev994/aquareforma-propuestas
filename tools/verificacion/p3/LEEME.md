# Verificación de la propuesta 3 · «Del plano a tu casa»

Copias de los scripts con los que se revisó `03-del-plano-a-tu-casa/` en las etapas 1, 3 y 4 y de los que
dejaron a medias las dos revisiones de la ronda 1 (7 de diciembre de 2026). Ninguno toca el código de la web,
salvo `herr/convertir.py` (y `herr/respaldo.sh --escribir`), que reescribe las imágenes del respaldo a
propósito. El estado, los hallazgos y lo que falta están en
[docs/relevo/estado-p3.md](../../../docs/relevo/estado-p3.md).

Cambios respecto a los originales: rutas de trabajo en `/tmp/aqf-bloc/p03/…`; los tres lotes de la revisión
final de la etapa 4 van juntos en `qa/revision-final.sh`, con las versiones de las evaluaciones que valieron
(`teclado2.js`, `coste3.js`, `foco2.js`) y una cola que no pierde capturas (`qa/comun.sh`); los lotes de
`capturas/` avisan si falta el `report.json`; `pw/comun.js` lee `CHROME_PATH`, `SALIDA` y `AQF_PLAYWRIGHT`, y
`visual/run.sh` genera los planes si faltan y apunta bien el código de salida.

## Antes de empezar

- **Carpeta de trabajo:** lanza todo desde la raíz del repo (`cd /home/user/aquareforma-propuestas`). Los
  `.sh` ya hacen ese `cd`.
- **Dónde va la salida:** en `/tmp/aqf-bloc/p03/…`. Los scripts crean su carpeta; la redirección `>` de los
  comandos no, así que antes: `mkdir -p /tmp/aqf-bloc/p03/pw`. Se pierde al cerrar el contenedor. No
  escribas nunca la salida dentro del repo.
- **Servidor 8000, el repo:** `tools/nube/captura.sh` y `qa/comun.sh` lo arrancan si no responde. A mano:
  `cd /home/user/aquareforma-propuestas && nohup python3 -m http.server 8000 --bind 127.0.0.1 >/dev/null 2>&1 &`
- **Servidor 8001, la v1 entregada:** solo para comparar (`qa/revision-final.sh`, que compara el simulador
  y el Gantt, y `pw/red.js`).
  `git fetch origin tag v1-entregada; git worktree add --detach /tmp/aqf-antes v1-entregada; cd /tmp/aqf-antes && nohup python3 -m http.server 8001 --bind 127.0.0.1 >/dev/null 2>&1 &`
- **Un Chrome cada vez:** con WebGL por software (SwiftShader) cada fotograma tarda 1-2 s y dos Chrome a la
  vez se estorban. Todos esperan turno con el cerrojo `/tmp/aqf-chrome.lock`:
  - `tools/nube/captura.sh` espera solo 420 s y, si no lo consigue, **sale sin avisar**. Los lotes de
    `capturas/` lo usan y ahora dicen `FALTA …` cuando no queda `report.json`.
  - `qa/comun.sh` (lo usan `qa/revision-final.sh` y `qa/rapido.sh`) espera hasta 50 min, reintenta tres
    veces y se salta lo que ya tiene `report.json`: si el lote se corta, relánzalo y sigue. Para repetirlo
    todo, pásale otra carpeta: `B=/tmp/aqf-bloc/p03/otra tools/verificacion/p3/qa/rapido.sh`.
  - Los de Playwright (`pw/`) y `visual/multi3.mjs` abren su propio Chrome: envuélvelos en el cerrojo
    (abreviatura `L`, abajo). `visual/run.sh` ya lo hace.
  - Receta común del cerrojo de Chrome para cualquier Playwright o Chrome suelto: `flock -w 3600 /tmp/aqf-chrome.lock timeout 900 node …` (`docs/relevo-3d.md` §5). Las esperas y topes de este LEEME son los que usó el agente de esta propuesta y valen para sus lotes.
- **`qa-shot.mjs`:** cada carga tiene un tope de 240 s (`--timeout=`). `?calidad=alta` fuerza el nivel 3; sin
  él, SwiftShader se queda en el nivel 1 («WebGL por software»). Con `--no-scroll` la captura buena es
  `<ancho>-eval.jpg`, y lo que devuelve la evaluación sale en la línea `eval result` y en `report.json` →
  `viewports["<ancho>"].evalResult`.
- **Playwright (solo `pw/`):** `pw/comun.js` usa el `playwright` que resuelva Node (`NODE_PATH`; en la nube,
  `/usr/local/lib/node_modules_global` → `/opt/node-tools`, Playwright 1.63) o, si no, el de la carpeta
  `$AQF_PLAYWRIGHT` (debe tener `node_modules/playwright`; por defecto `/opt/node-tools`). Chrome:
  `$CHROME_PATH` (por defecto `/usr/bin/google-chrome`). En otra máquina: `npm i playwright` en una carpeta y
  `export AQF_PLAYWRIGHT=<esa carpeta>`.
- **Python:** Python 3 con Pillow (y numpy para `herr/contraste.py`).
- **Prueba de sintaxis:** `tools/verificacion/p3/comprobar.sh` revisa todos los scripts sin servidor ni
  Chrome (los `.js` de `eval/`, envueltos en una función `async`, como los corre qa-shot).
- **Datos de contacto en las salidas:** `eval/sim.js` y `eval/pequenos.js` devuelven los enlaces de contacto
  de la página (correo y teléfono). No los copies en documentos, commits ni PR.
- **Abreviaturas de los comandos:**
  - `U=http://127.0.0.1:8000/03-del-plano-a-tu-casa/`
  - `L="flock -w 3000 /tmp/aqf-chrome.lock timeout 3600"`
  - `S=/tmp/aqf-bloc/p03`
  - `E="--no-scroll --wait=1500"`

## `qa/` · Lotes (probados en la etapa 4; el orden y la cola, con un ensayo sin Chrome)

| Script | Qué comprueba | Comando | Necesita | Salida |
|---|---|---|---|---|
| `revision-final.sh` | La revisión de cierre de la etapa 4 entera: enlaces; la página con 8 capturas a 1440 y 390, normal y con movimiento reducido (consola, peticiones, objetivos táctiles); estático terminado; sin WebGL; contratos en 3D, con movimiento reducido y sin WebGL; teclado; objetivos táctiles; anillo de foco; las 9 fichas a 1440 y baño y piscina a 390; 6 momentos de la obra a 1440 y uno a 390; terminado en los niveles 1, 2 y 3; coste por fotograma en 4 casos; `file://`; y el simulador y el Gantt frente a la v1 | `mkdir -p $S && tools/verificacion/p3/qa/revision-final.sh > $S/revision-final.log 2>&1` (más de 1 h) | 8000, 8001, Chrome, Python | `$S/final4/<caso>/` (capturas y `report.json`), el registro y, al final, el resultado de `comparar-sim.py` |
| `rapido.sh` | Prueba de humo tras un cambio (era el lote de QA de la etapa 1): plano, obra (`etapa=0.35`), terminado, ficha Piscina, movimiento reducido al inicio y terminado, sin WebGL, niveles 1 y 2, tarde y anochecer | `tools/verificacion/p3/qa/rapido.sh` (20-30 min) | 8000, Chrome | `$S/rapido/<caso>/` |
| `comun.sh` | No se lanza: lo cargan los dos lotes. Define `uno <nombre> <consulta> [opciones]` y `unoUrl <nombre> <url> [opciones]` (cola de 50 min, 3 intentos, se salta lo hecho) | `B=$S/x; . tools/verificacion/p3/qa/comun.sh; uno prueba "&calidad=alta&t=8&modo=terminado" --widths=1440 $E` | 8000, Chrome | `$B/<nombre>/` |
| `comparar-sim.py` | Compara la salida de `eval/sim.js` en la actual y en la v1 (cada valor de cada estado). Lo esperado: «0 distintos» (en la etapa 4, 621 valores iguales) | `python3 -I tools/verificacion/p3/qa/comparar-sim.py $S/final4/sim-8000/report.json $S/final4/sim-8001/report.json [1440]` | Python | texto; código 1 si hay diferencias |

## `capturas/` · Capturas sueltas de la maqueta (con `tools/nube/captura.sh`, en cola)

| Script | Qué comprueba | Comando | Necesita | Salida |
|---|---|---|---|---|
| `cap.sh` | Un estado cualquiera: lo que va detrás de `?limpio&` | `tools/verificacion/p3/capturas/cap.sh tarde "calidad=alta&t=8&modo=terminado&hora=tarde" 1440,390` (más opciones de qa-shot al final, p. ej. `--reduced-motion`) | 8000, Chrome | `$S/cap/<nombre>/<ancho>-eval.jpg` y `$S/cap/<nombre>.txt` |
| `lote.sh` | Varios estados con `?limpio&calidad=alta&` delante; `RM=--reduced-motion` en el entorno para movimiento reducido | `tools/verificacion/p3/capturas/lote.sh $S/horas 1440 "tarde=t=8&etapa=1&hora=tarde" "agx=t=8&etapa=1&tono=agx"` | 8000, Chrome | `<carpeta>/<nombre>/` y la copia `<nombre>-<ancho>.jpg` |
| `lote-n.sh` | Lo mismo sin forzar la calidad (niveles con `nivel=`, o lo que elige el detector) | `tools/verificacion/p3/capturas/lote-n.sh $S/niveles 1440 "n1=nivel=1&t=8&modo=terminado" "n2=nivel=2&t=8&modo=terminado"` | 8000, Chrome | ídem |
| `fichas.sh` | La casa terminada con cada ficha abierta (`etapa=1&ficha=<id>`); `EXTRA="&hora=tarde"` añade parámetros | `tools/verificacion/p3/capturas/fichas.sh $S/fichas 1440 cocina bano suelos fachada terraza instalaciones pladur piscina jardin` | 8000, Chrome | `<carpeta>/<id>/` y `<id>.jpg` |
| `serie.sh` | La obra en varios momentos (`etapa=`; cortes de fase en `AQF.FASES`) | `tools/verificacion/p3/capturas/serie.sh $S/obra 1440 0.07 0.13 0.2 0.27 0.355 0.465 0.56 0.63 0.72 0.84 1` | 8000, Chrome | `<carpeta>/e<etapa>/` y `e<etapa>.jpg` |

`lote.sh`, `lote-n.sh`, `fichas.sh` y `serie.sh` cortan cada captura con `timeout` (400 o 300 s), que cuenta
también la espera del cerrojo: con otro agente capturando, salen `FALTA`. Repítelas cuando quede libre.

## `eval/` · Para `--eval-file` de qa-shot (código que corre en la página; puede usar `await` y `return`)

Uso general: `tools/nube/captura.sh "${U}?limpio&<consulta>" $S/x --widths=1440,390 $E --eval-file=tools/verificacion/p3/eval/<archivo>.js`.

| Script | Qué comprueba | Consulta / opciones | Necesita | Salida |
|---|---|---|---|---|
| `contratos.js` | «Lo que no se puede romper» uno a uno: claves de `AQF.stage`, `AQF.abrirFicha`, `AQF.sim`, precios, lienzo (`role`, etiqueta «ilustrativa»), `#cotas`, los 9 puntos (`inert`, tamaño mínimo), lista de fichas, diálogo, HUD, clases, `--t`/`--sky`, `.solo-3d`…, cifras del modelo, rótulo, `h1`, saltar al contenido, `noindex`, OG, JSON-LD, `propuesta-nav.js`, WhatsApp, teléfono e importmap; abre y cierra la ficha Piscina y cuenta los eventos `aqf:*` | `calidad=alta&t=8&modo=terminado`; `modo=terminado` con `--reduced-motion`; `nivel=0&modo=terminado` | 8000 | `eval result` |
| `sim.js` | Recorre el simulador (cada tipo con medidas, calidades y extras) y los modos del Gantt y devuelve todos los textos (rango, qué incluye, plazo, desglose, pie, enlace) y las zonas | `nivel=0`, a 1440, **en el 8000 y en el 8001**; después `qa/comparar-sim.py` | 8000, 8001 | `eval result` (lleva los enlaces de contacto: no lo copies en documentos) |
| `teclado2.js` | Teclado del punto «Piscina»: lo abre (como Intro), cierra con `dlg.requestClose()` (lo mismo que Escape; un `KeyboardEvent` sintético no cierra un `<dialog>`), con el botón «Cerrar» y con «Siguiente»; a dónde vuelve el foco y si se va `is-ficha` | `calidad=alta&t=8&modo=terminado` (1440 y 390) y `nivel=0&modo=terminado` (1440) | 8000 | `eval result` |
| `foco2.js` | El anillo de foco de los puntos, a la vista: copia las reglas `.hotspot:focus-visible` a la clase `.qa-foco` (piscina e instalaciones) porque el foco por código no activa `:focus-visible`; jardín y baño llevan la variante `.qa-doble` con la banda azul, que ya es la regla final (82508b5), así que los cuatro deben verse casi iguales | `calidad=alta&t=8&modo=terminado` (1440 y 390) | 8000 | `<ancho>-eval.jpg` y las cajas de los cuatro puntos |
| `pequenos.js` | Objetivos táctiles visibles de menos de 24 px y de 24 a 44 px, con su texto | `calidad=alta&t=8`, `--widths=390,1440` | 8000 | `eval result` (lleva el teléfono y el correo del contacto) |
| `coste3.js` | Coste por fotograma: pasadas, llamadas de dibujo y triángulos de un fotograma en reposo, de uno con el mapa de sombras rehecho y de tres girando; recuento de la escena y de la capa del plano, programas, memoria, tamaño del mapa de sombras y del búfer | Necesita `&debug`: `calidad=alta&t=8&modo=terminado&debug`, `calidad=alta&t=8&etapa=0.45&debug`, `nivel=2&t=8&modo=terminado&debug` (390), `nivel=1&t=8&modo=terminado&debug` | 8000 | `eval result` (en SwiftShader valen los recuentos, no los milisegundos) |
| `solo-lienzo.js` | Espera al 3D como `tools/nube/esperar-3d.js`, deja solo `#maqueta` a toda la ventana y espera 9 s: es la imagen del respaldo sin WebGL | `calidad=alta&t=8&modo=terminado`, `--widths=1600` y `--widths=390 --dpr=2`; lo usa `herr/respaldo.sh` | 8000 | `<ancho>-eval.jpg` |

## `herr/` · Herramientas sueltas

| Script | Qué hace | Comando | Necesita | Salida |
|---|---|---|---|---|
| `hoja.py` | Hoja de contactos: cada imagen reducida a un ancho, en columnas, rotulada con su carpeta | `python3 -I tools/verificacion/p3/herr/hoja.py $S/hoja-fichas.jpg 480 3 $S/final4/ficha-*/1440-eval.jpg` | Pillow | JPG |
| `contraste.py` | Contraste WCAG del texto sobre la maqueta: en cada caja, el trazo son los píxeles más oscuros y el fondo un anillo a 2-4 px; da la mediana y los percentiles 5 y 1 contra el color CSS del texto (`--tinta`) y contra el trazo medido | `python3 -I tools/verificacion/p3/herr/contraste.py $S/final4/rm-terminado/1440-eval.jpg titulo:x0,y0,x1,y1 entradilla:x0,y0,x1,y1` (cajas en px de la captura; se sacan con `getBoundingClientRect()` en la misma carga) | Pillow, numpy | texto, una línea por caja |
| `respaldo.sh` | Regenera las imágenes sin WebGL: captura solo el lienzo a 1600 × 900 y a 390 × 844 con DPR 2. Sin argumentos, solo captura; con `--escribir`, además llama a `convertir.py` | `tools/verificacion/p3/herr/respaldo.sh` y, tras mirar las dos capturas, `tools/verificacion/p3/herr/respaldo.sh --escribir` | 8000, Chrome, Pillow | `$S/final4/resp/esc/1600-eval.jpg` y `mov/390-eval.jpg`; con `--escribir`, los seis `03-del-plano-a-tu-casa/img/respaldo-*` |
| `convertir.py` | **Escribe en el repo** (`03-del-plano-a-tu-casa/img/`): JPG y WebP a 1600, 800 y 780 × 1688, cada uno con la calidad más alta que no pase de su peso objetivo + 5 % | `python3 -I tools/verificacion/p3/herr/convertir.py` | Pillow; las capturas de `respaldo.sh` | los seis `respaldo-*` y una línea por archivo |

## `pw/` · Playwright (revisión técnica de la ronda 1) · **sin probar**

Los escribió la revisión técnica justo antes de que el límite de uso la cortara: no llegaron a ejecutarse.
`node --check` pasa y `comun.js` carga Playwright, pero nada más. Para el peso, la herramienta probada es
`tools/relevo/peso.cjs`.

| Script | Qué comprueba | Comando | Necesita | Salida |
|---|---|---|---|---|
| `comun.js` | No se lanza: lanzar Chrome con SwiftShader y el proxy, vista de escritorio o móvil, registro de consola y red, esperar al «listo» del 3D | — | Playwright | — |
| `contratos.js` | Contratos con teclas de verdad (Tab desde arriba hasta el primer punto, Intro, Tab dentro del diálogo, «Siguiente», Escape y a dónde vuelve el foco; `:focus-visible` real), Plano/Terminado y girar con sus eventos, en 7 cargas (nivel 1 a 1440 y 390, plano, obra, movimiento reducido y nivel 0 a 1440 y 390) | `mkdir -p $S/pw && $L node tools/verificacion/p3/pw/contratos.js > $S/pw/contratos.txt 2>&1` | 8000, Playwright | `$S/pw/contratos.json` y una captura PNG por caso (y del foco) en `$S/pw/` |
| `red.js` | Peso descargado por la red (CDP), FCP, LCP y cuándo entra `is-3d`, v1 frente a la actual en los niveles 0 a 3, a 1440 y 390 | `mkdir -p $S/pw && $L node tools/verificacion/p3/pw/red.js > $S/pw/red.txt 2>&1` | 8000, 8001, Playwright | `$S/pw/red.json` y el resumen por pantalla |

`SALIDA=<carpeta>` cambia la carpeta de salida de los dos.

## `visual/` · Revisión visual de la ronda 1 · **sin probar con Chrome**

El lote de la revisión visual esperó el cerrojo de Chrome y se cortó sin sacar ninguna captura.
`genplan.mjs` sí está probado (genera los 9 planes); `multi3.mjs` y `run.sh`, no.

| Script | Qué comprueba | Comando | Necesita | Salida |
|---|---|---|---|---|
| `run.sh` | Lanza planes, uno tras otro, con el cerrojo (espera hasta 7000 s). Si faltan los planes, los genera. `D=` cambia la carpeta y `TOUT=` el tope por plan (3000 s) | `tools/verificacion/p3/visual/run.sh C F` (los más cortos); todos: `… A B C D E F G H I` (horas) | 8000, Chrome | `$S/revision/visual-r1/out-<plan>/` (JPG e `informe.json`), `log-<plan>.txt` y `progreso.log` |
| `genplan.mjs` | Escribe `plan-A.json` … `plan-I.json` en la carpeta actual. A: 1440 en nivel 3, 38 momentos del recorrido y las 9 fichas (48 estados) · B: 390 en nivel 2 (20 estados) y en nivel 3 (6) · C: calidad por defecto, 1440 (8) y 390 (4) · D: 10 vistas fijas (`vista=`) · E: tarde, anochecer y AgX · F: movimiento reducido a 1440 y 390 y nivel 0 · G: 45 fotogramas de la entrada · H: abrir, siguiente y cerrar una ficha · I: el botón Terminado. Su `irT()` copia `tramos()` de `js/main.js:345-364`: si cambian los tramos, cámbialo | `mkdir -p $S/revision/visual-r1 && cd $S/revision/visual-r1 && node /home/user/aquareforma-propuestas/tools/verificacion/p3/visual/genplan.mjs` | Node | los 9 JSON |
| `multi3.mjs` | Varias cargas y varios estados por carga en un solo Chrome por CDP: ejecuta el JS de cada estado, espera a que la maqueta deje de dibujar (con `?debug` cuenta los `render()`) y a las transiciones CSS, y captura uno o N fotogramas; anota consola, excepciones y peticiones fallidas | `$L node tools/verificacion/p3/visual/multi3.mjs $S/revision/visual-r1/plan-C.json $S/revision/visual-r1/out-C --timeout=3000` | 8000, Chrome (`CHROME_PATH`) | JPG por estado e `informe.json` |
| `recorte.py` | Recorta (y escala) una zona de una captura para mirarla de cerca | `python3 -I tools/verificacion/p3/visual/recorte.py entrada.jpg salida.jpg 600 300 1100 650 2` | Pillow | JPG |

## Lo que no se ha copiado

Evaluaciones superadas o de un solo uso (`teclado.js`, que no cierra el `<dialog>`; `foco.js`; `coste.js` y
`coste2.js`; `horizonte.js`, `niebla*.js`, `sin-ao.js`, `eval-tri.js`, `eval-sol.js`; `v1-terminado.js`, que
ya hace `tools/relevo/clic-v1.js` con `?clic=data-modo=terminado&espera=9000`), parches y ensayos de las
etapas 2 a 4, copias del código de la maqueta, los scripts que escribían el diario y los lotes de la revisión
cortada (`revision/cap.sh`, `tcap.sh`, `tlote1.sh`), que ya cubren `qa/` y `capturas/`.
