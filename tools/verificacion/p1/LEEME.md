# Verificación de la propuesta 1 · «Bajo el agua»

Copias de los scripts con los que se revisó `01-bajo-el-agua/` en las etapas 3 y 4 y en la revisión técnica de
la ronda 1 (7 de diciembre de 2026). Solo leen el repo y nunca tocan el código de la web. El estado, los
hallazgos y lo que falta están en [docs/relevo/estado-p1.md](../../../docs/relevo/estado-p1.md).

## Antes de empezar

- **Carpeta de trabajo:** lanza todo desde la raíz del repo (`cd /home/user/aquareforma-propuestas`). Los
  `.sh` ya hacen ese `cd`.
- **Dónde va la salida:** en `/tmp/aqf-bloc/p01/…`. Los scripts crean la carpeta, que no está en el repo y se
  pierde al cerrar el contenedor. No escribas nunca la salida dentro del repo.
- **Servidor 8000, el repo:** `tools/nube/captura.sh` lo arranca si no está. A mano:
  `cd /home/user/aquareforma-propuestas && nohup python3 -m http.server 8000 --bind 127.0.0.1 >/dev/null 2>&1 &`
- **Servidor 8001, la v1 entregada:** solo hace falta para comparar (`lote-texto.sh`, `lote2.sh` y `peso.mjs`
  o `texto.mjs` sobre la v1).
  `git fetch origin tag v1-entregada; git worktree add --detach /tmp/aqf-antes v1-entregada; cd /tmp/aqf-antes && nohup python3 -m http.server 8001 --bind 127.0.0.1 >/dev/null 2>&1 &`
- **Un Chrome cada vez:** con WebGL por software (SwiftShader) cada fotograma tarda 1-3 s, y dos Chrome a la
  vez se estorban.
  - `tools/nube/captura.sh` espera turno con el cerrojo `/tmp/aqf-chrome.lock` hasta 420 s.
  - Los scripts de Playwright, envuélvelos en el mismo cerrojo:
    `flock -w 3600 /tmp/aqf-chrome.lock timeout 600 node …`. Los lotes `.sh` ya lo hacen.
  - Receta común del cerrojo de Chrome para cualquier Playwright o Chrome suelto: `flock -w 3600 /tmp/aqf-chrome.lock timeout 900 node …` (`docs/relevo-3d.md` §5). Las esperas y topes de este LEEME son los que usó el agente de esta propuesta y valen para sus lotes.
  - No juntes `pw/lote2.sh`, que tarda más de una hora, con capturas sueltas: estas se cansan de esperar a
    los 420 s.
- **Playwright (solo `pw/`):**
  - El paquete se busca en la carpeta `$AQF_PLAYWRIGHT`, que debe tener `node_modules/playwright`. Por
    defecto es `/opt/node-tools`, la de la imagen de la nube (Playwright 1.63).
  - Los navegadores, en `PLAYWRIGHT_BROWSERS_PATH`; en la nube, `/opt/pw-browsers`.
  - En otra máquina: `npm i playwright` en una carpeta, `npx playwright install chromium` y
    `export AQF_PLAYWRIGHT=<esa carpeta>`.
- **Chrome del sistema:** `herr/imprimir-teclado.mjs` lo busca en `CHROME_PATH` (por defecto,
  `/usr/bin/google-chrome`). `tools/qa-shot.mjs` usa `--chrome=` o `CHROME_PATH`, y si no, las rutas
  habituales.
- **Python:** Python 3 con Pillow y numpy para los `.py`.
- **Prueba de sintaxis:** `tools/verificacion/p1/comprobar.sh` revisa todos los scripts sin servidor ni
  Chrome.
- **Abreviaturas de los comandos:**
  - `U=http://127.0.0.1:8000/01-bajo-el-agua/`
  - `L="flock -w 3600 /tmp/aqf-chrome.lock timeout 600"`
  - `S=/tmp/aqf-bloc/p01/revision`
  - Crea antes las carpetas, porque la redirección `>` no las crea:
    `mkdir -p $S/{contratos,contraste,extra,peso,texto}`.

## `pw/` · Playwright (revisión técnica)

| Script | Qué comprueba | Comando | Necesita | Salida |
|---|---|---|---|---|
| `contratos.mjs` | Contratos de `window.Agua` en una carga real: mismo objeto, métodos sustituidos e iguales, relevo (contexto viejo perdido, lienzo oculto), un solo bucle de rAF por archivo durante 3 s, `gota`/`ondaEn`, `captura`, lienzos con `aria-hidden`, `__THREE__`, consola, excepciones y peticiones fallidas | `$L node tools/verificacion/p1/pw/contratos.mjs "${U}?calidad=alta&t=7.3&limpio" 1440 > $S/contratos/n3-1440.json` (390: `390 movil`) | 8000, Playwright | JSON por la salida estándar |
| `contraste.mjs` | Contraste WCAG del texto sobre el agua (`.agua-sec`) bajando por toda la página: texto transparente, captura y luminancia (mediana y p90) bajo cada línea | `$L node tools/verificacion/p1/pw/contraste.mjs "${U}?calidad=alta&t=7.3&limpio" 390 movil n3-390 > $S/contraste/n3-390.json` (`reducido` para movimiento reducido; la última palabra es la etiqueta) | 8000, Playwright | JSON con los bloques y su contraste; capturas sin texto en `$S/contraste/<etiqueta>/` |
| `congelar.mjs` | Un fotograma del agua que llega tarde al scroll, en nivel 3 y en nivel 1: congela `Agua.frame`, baja N px junto a «Piscinas» y captura (texto blanco sobre la coronación clara, hallazgo 3) | `$L node tools/verificacion/p1/pw/congelar.mjs 390 movil 120 > $S/congelar.json` (escritorio: `1440 100`) | 8000, Playwright | JSON con la caja del título y de la sección; capturas `<nivel>-<ancho>-A-al-dia`, `-B-<px>px-tarde` y `-C-al-dia` en `$S/congelar/`. El contraste se mide en la B con `herr/lum.py` |
| `extra.mjs` | Pruebas sueltas, una por caso: `sinwebgl2`, `sinwebgl`, `sinthree` (three no carga), `contexto` (pérdida y restauración, hallazgo 2; solo vale para la 1: para la 3 y la 5, `tools/verificacion/nucleo/contexto.mjs`), `print`, `dpr`, `pausa` (rAF en zona seca y pestaña oculta), `rm` (movimiento reducido sin rAF), `iphone` (hallazgo 1), `renderer` (hallazgo 6). `BASE` y `SAL` se cambian con variables de entorno | `$L node tools/verificacion/p1/pw/extra.mjs contexto > $S/extra/contexto.json 2> $S/extra/contexto.err` | 8000, Playwright | JSON por caso; capturas en `$S/extra/` (`contexto-antes/perdido/despues.jpg`, `print*.jpg`, `<caso>-<ancho>.jpg`) |
| `bajada.mjs` | El último escalón del gobernador (`?recortes=10`): ¿vuelve el nivel 1 antes del tope de 3 s? (hallazgo 8) | `$L node tools/verificacion/p1/pw/bajada.mjs > $S/extra/bajada10.json` | 8000, Playwright | JSON con `listo` y el estado de los lienzos; `$S/extra/bajada-10.jpg` |
| `peso.mjs` | Bytes descargados por categoría (página, fuentes, fotos, código y vendor del 3D, con y sin gzip), FCP, LCP, `load` y cuándo empieza a bajar el 3D; `lento` = red de 150 ms y 1,6 Mbps con la CPU ×4 | `$L node tools/verificacion/p1/pw/peso.mjs "${U}?limpio" 390 movil lento > $S/peso/lento-a-390-1.json` (la v1: la misma URL en el 8001) | 8000 (y 8001), Playwright | JSON por la salida estándar |
| `resumen-peso.py` | Resume en una línea por archivo las salidas de `peso.mjs`: total, FCP, LCP, nivel final y lo que pesa el 3D | `python3 tools/verificacion/p1/pw/resumen-peso.py $S/peso` | Python 3 | texto |
| `texto.mjs` | Texto visible, atributos accesibles, enlaces, roles, ocultos, orden de tabulación con anillo de foco, objetivos táctiles pequeños, h1, robots, OG y JSON-LD (con movimiento reducido) | `$L node tools/verificacion/p1/pw/texto.mjs "${U}?limpio" 390 movil > $S/texto/texto-actual-390.json` | 8000 (o 8001 para la v1), Playwright | JSON por la salida estándar |
| `comparar-texto.py` | Diferencias entre la salida de `texto.mjs` de la propuesta y la de la v1; lo esperado es 0 en todo | `python3 tools/verificacion/p1/pw/comparar-texto.py $S/texto/texto-actual-390.json $S/texto/texto-v1-390.json` | Python 3 | texto |
| `lote-texto.sh` | `texto.mjs` en la propuesta (8000) y en la v1 (8001), a 1440 y 390, y `comparar-texto.py` | `tools/verificacion/p1/pw/lote-texto.sh` | 8000, 8001, Playwright | `$S/texto/` y el resumen por pantalla |
| `lote2.sh` | La batería completa de la revisión técnica 1: los 10 casos de `extra.mjs`, `contraste.mjs` en 7 estados, `peso.mjs` en 9 cargas más 5 lentas y el resumen | `tools/verificacion/p1/pw/lote2.sh > $S/lote2.out 2>&1` (más de una hora) | 8000, 8001, Playwright | `$S/extra/`, `$S/contraste/`, `$S/peso/` |

## `qa/` · Lotes de `tools/nube/captura.sh` (qa-shot por turnos)

El original encadenaba estos lotes con archivos de marca (`until [ -f …-fin.txt ]`). Aquí se han quitado:
lánzalos uno detrás de otro, porque `captura.sh` ya hace cola.

| Script | Qué comprueba | Comando | Necesita | Salida |
|---|---|---|---|---|
| `lote1.sh` | QA de la revisión técnica 1 con `--shots=8` a 1440 y 390: por defecto, nivel 3, movimiento reducido, `?nivel=0` y `file://`; muestra los ISSUES | `tools/verificacion/p1/qa/lote1.sh` | 8000, Chrome | `$S/qa-*/` (capturas y `report.json`) y `$S/qa-*.log` |
| `correr.sh` | QA de cierre de la etapa 4: por defecto, nivel 3, movimiento reducido, nivel 0, nivel 1 y `file://`; después, teclado e impresión con `herr/imprimir-teclado.mjs` | `tools/verificacion/p1/qa/correr.sh` | 8000, Chrome | `/tmp/aqf-bloc/p01/e4b/qa/{std,n3,rm,n0,n1,file,tecl}` y `.log` |
| `coste.sh` | Coste por fotograma (llamadas de dibujo, triángulos, texturas, programas, con `eval/coste.js`) en nivel 3 y 2, a 1440 y 390, y en el final de noche (`&pie=0.3`) | `tools/verificacion/p1/qa/coste.sh` | 8000, Chrome | `/tmp/aqf-bloc/p01/e4b/qa/c-*` (la línea `eval result` de cada `.log`) |
| `contratos.sh` | `eval/contratos.js` en nivel 3 (1440 y 390) y nivel 1 (1440) | `tools/verificacion/p1/qa/contratos.sh` | 8000, Chrome | `/tmp/aqf-bloc/p01/e4b/qa/k3`, `k1` y `.log` |
| `fotos.sh` | Las fotos de «Obras» se cargan y se pintan con el nivel 3 (`eval/fotos.js`) | `tools/verificacion/p1/qa/fotos.sh` | 8000, Chrome | `/tmp/aqf-bloc/p01/e4b/qa/f3` y `f3.log` |
| `n3b.sh` | El recorrido de 8 capturas en nivel 3 con más espera (`--wait=8000 --settle=6000`), para que las fotos diferidas lleguen a pintarse con SwiftShader | `tools/verificacion/p1/qa/n3b.sh` | 8000, Chrome | `/tmp/aqf-bloc/p01/e4b/qa/n3b` |

## `eval/` · Para `--eval-file` de qa-shot (código que corre en la página; puede usar `await` y `return`)

Uso general: `tools/nube/captura.sh "<url>" /tmp/aqf-bloc/p01/x --widths=1440,390 --no-scroll --wait=1500 --eval-file=tools/verificacion/p1/eval/<archivo>.js`. El resultado sale en la línea `eval result:` del registro y en `report.json`. La imagen buena es `<ancho>-eval.jpg`.

| Script | Qué comprueba | URL / opciones | Necesita | Salida |
|---|---|---|---|---|
| `contratos.js` | Los 12 métodos de `window.Agua` (10 en el nivel 1), ganchos del DOM (lienzo, gota de la entrada, filtros, `.agua-sec`, `.seco[data-orillas]`, `section[data-prof]`, orillas SVG, profundímetro, mosaico), SEO (`noindex`, OG, JSON-LD, `propuesta-nav.js`) y objetivos táctiles de menos de 44 px | `${U}?calidad=alta&t=7.3` (y `?nivel=1&t=7.3`) | 8000 | `eval result` |
| `coste.js` | `Agua._nivel3.info()` con `dibujo` (llamadas, triángulos, texturas, programas del último fotograma); con `&pie=f` baja antes hasta la pared del pie | `${U}?calidad=alta&t=7.3&limpio[&pie=0.3]`, `--no-scroll` | 8000 | `eval result` |
| `fotos.js` | Baja con `?ir=` como `tools/nube/ir.js` y espera a que las fotos a la vista estén completas y decodificadas | `${U}?calidad=alta&t=7.3&limpio&ir=obras:-60`, `--wait=3000` | 8000 | `eval result` con el estado de cada foto |
| `pie.js` | Como `ir.js`, pero deja la pared del pie en la fracción `?pie=0.75` de la ventana (el final de noche) | `${U}?calidad=alta&t=7.3&limpio&pie=0.75`, `--wait=3000` | 8000 | `<ancho>-eval.jpg` |
| `contraste-n0.js` | Sin WebGL (`?nivel=0`): cajas de los bloques de la portada y texto transparente, para medir el contraste del respaldo con `herr/lum.py` | `${U}?nivel=0&limpio` | 8000 | `eval result` con las cajas y `<ancho>-eval.jpg` sin texto |
| `contraste.js` | Lo mismo con el 3D: espera al 3D y a 2 fotogramas nuevos sin texto | `${U}?calidad=alta&t=7.3&limpio` | 8000 | ídem |
| `sin-texto.js` | Quita el texto (deja fondos, sombras y botones) en cualquier altura (`?ir=<px>`) | `${U}?calidad=alta&t=7.3&limpio&ir=1200` | 8000 | `<ancho>-eval.jpg` sin texto |
| `estado.js` | `Agua._nivel3.info()` y la estadística de la simulación (`simEstadistica`, con `?debug`) | `${U}?calidad=alta&t=7.3&limpio&debug` | 8000 | `eval result` |
| `gob.js` | Estado del gobernador o de la bajada al nivel 1 tras el aviso de «listo» (escalones, cáusticas, simulación, escala, lienzos) | `${U}?calidad=alta&t=7.3&limpio&recortes=9` (0-10, o 99) | 8000 | `eval result` |
| `reposo.js` | Cuántas veces se llama a `Agua.frame` y cuántos rAF hay en reposo, con scroll y otra vez en reposo (30 fps en reposo) | `${U}?nivel=1&limpio`, `--no-scroll --wait=500`. Sin `?t=`, `?intro=` ni `?congelar`, porque con ellos no hay reposo. Úsalo en el nivel 1 o con el 3D ya en marcha: si el 3D llega a mitad, sustituye `Agua.frame` y la cuenta no vale | 8000 | `eval result` |
| `gotas.js` | Tres gotas con edades fijas sobre `?t=7.3`; vale también en el nivel 1, que no lee `?gota=` | `${U}?nivel=1&t=7.3&limpio` | 8000 | `<ancho>-eval.jpg` |
| `ir-info-todo.js` | `tools/nube/ir.js` (baja a `?ir=`, espera 2 fotogramas y las transiciones CSS) y además devuelve `Agua._nivel3.info()` | `${U}?calidad=alta&t=7.3&limpio&ir=metodo:-300`, `--wait=3000` | 8000 | `eval result` y `<ancho>-eval.jpg` |

## `herr/` · Herramientas sueltas

| Script | Qué comprueba | Comando | Necesita | Salida |
|---|---|---|---|---|
| `imprimir-teclado.mjs` | Teclado: 40 tabulaciones con lo enfocado, el anillo y capturas de los pasos 1, 2, 3, 6, 12, 20 y 30. Impresión: PDF real con `Page.printToPDF` y qué se ve con `media print` | `flock -w 600 /tmp/aqf-chrome.lock node tools/verificacion/p1/herr/imprimir-teclado.mjs "${U}?t=7.3" /tmp/aqf-bloc/p01/tecl --width=1440` (`--tabs=40`, `--wait=5000`) | 8000, Chrome (`CHROME_PATH`) | `<ancho>-informe.json`, `<ancho>-impresion.pdf`, `<ancho>-tabNN.jpg` |
| `linkcheck-arreglado.mjs` | `tools/linkcheck.mjs` con el arreglo de undici (`try { await r.arrayBuffer(); } catch {}`); sobra cuando ese arreglo esté en `tools/` | `node tools/verificacion/p1/herr/linkcheck-arreglado.mjs http://127.0.0.1:8000/ 01-bajo-el-agua/` | 8000, red | texto: internos y externos rotos. Hay 3 falsos positivos: las dos raíces de Google Fonts y `https://cdn.jsdelivr.net/npm/` |
| `hoja.py` | Hoja de contactos con las 8 capturas de un ancho | `python3 tools/verificacion/p1/herr/hoja.py /tmp/aqf-bloc/p01/e4b/qa/n3 1440 /tmp/aqf-bloc/p01/n3-1440-hoja.jpg 0.25` | Pillow | JPG |
| `lum.py` | Luminancia WCAG (media, p10, p50, p90) y contraste del blanco por zonas de una captura | `python3 tools/verificacion/p1/herr/lum.py captura.jpg@x0,y0,x1,y1 [otra.jpg@…]` | Pillow, numpy | texto |
| `secuencia.sh` | Una gota de varias edades en la portada y un mosaico con el recorte | `tools/verificacion/p1/herr/secuencia.sh anillos "" 1440 560,250,1040,650 0.4,0.62,0.5 1.0,0.62,0.5 1.8,0.62,0.5 3.0,0.62,0.5` | 8000, Chrome, Pillow | `/tmp/aqf-bloc/p01/e2/<nombre>/mosaico.jpg` |

## `visual/` · Revisión visual (cortada en la ronda 1)

| Script | Qué comprueba | Comando | Necesita | Salida |
|---|---|---|---|---|
| `lote.sh` + `estados.txt` | Captura los 32 estados de la revisión visual (portada, entrada a 0,95-2,45 s, corona, orillas a −950, −750, −550 y −350, Método, Piscinas, Zonas, noche, relevo en 20 fotogramas, desfase, reducido, nivel 0 y 1, `calidad=media`, propuestas de cáusticas). Salta los que ya tienen `report.json` y reintenta hasta 8 veces | `tools/verificacion/p1/visual/lote.sh tools/verificacion/p1/visual/estados.txt` | 8000, Chrome | `/tmp/aqf-bloc/p01/revision/visual/<estado>/` y `.log` |
| `evals/desfase.js` | Como `congelar.mjs` pero dentro de qa-shot: baja a `?ir=`, espera 3 fotogramas y mueve el DOM `?salto=40` px sin esperar al 3D | estado `desfase-orilla` de `estados.txt` | 8000 | `<ancho>-eval.jpg` |
| `evals/relevo.js` | Cuándo toma el relevo el 3D tras cargar (marcas de tiempo nivel 1 → lienzo 3D opaco). Se escribió pero no llegó a usarse: está sin probar | `${U}?calidad=alta&limpio` (sin `?t=` ni `?intro=`), `--no-scroll --wait=300` | 8000 | `eval result` |
| `py/nitidez.py` | Nitidez de las cáusticas por zonas: media, p5, p95, varianza del laplaciano y contraste local a 9 px | `python3 tools/verificacion/p1/visual/py/nitidez.py "$S/visual/portada-alta/1440-eval.jpg;$S/visual/propuesta-causticas/1440-eval.jpg" izq_abajo=0,820,1440,860 hueco=700,560,900,680 derecha=700,120,900,600` (las zonas de la ronda 1) | Pillow, numpy | texto |
| `py/lado.py` | Pone recortes de varias capturas uno al lado de otro, con su rótulo | `python3 tools/verificacion/p1/visual/py/lado.py salida.png 820,110,1360,190 1.0 v1.jpg:v1 n1.jpg:nivel1 n3.jpg:nivel3` | Pillow | PNG |
