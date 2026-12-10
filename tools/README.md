# Herramientas de comprobación

Sin dependencias de npm (Node 22 o superior). Funcionan en Windows, macOS y Linux, también en una sesión en la nube.

Para la mejora 3D hay además guiones de orquestación de la revisión y la entrega en `tools/relevo/`, scripts de verificación de las propuestas 1, 3 y 5 en `tools/verificacion/p1|p3|p5/` (algunos usan Playwright) y el banco y las pruebas del núcleo común en `tools/verificacion/nucleo/`. Cada una de esas carpetas tiene su `LEEME.md`; el punto de entrada es `docs/relevo-3d.md`.

## Servir las páginas

Las propuestas con 3D pueden necesitar un servidor (para cargar HDRIs, modelos o módulos locales):

```bash
python3 -m http.server 8000          # desde la raíz del repositorio → http://localhost:8000/
```

En el Claude de escritorio (local) hay además `.claude/launch.json` con un servidor en el puerto 5517 para el navegador integrado. Si varios Chrome cargan las páginas a la vez (agentes en paralelo, Playwright), `http.server` puede rechazar conexiones (`ERR_CONNECTION_REFUSED`) porque atiende de una en una; un `ThreadingHTTPServer` con `request_queue_size` alto lo evita.

## `qa-shot.mjs`: capturas y errores

Abre la página en Chrome sin ventana, recorre todo el scroll, hace capturas y avisa de excepciones de JS, errores de consola, peticiones fallidas, scroll horizontal, imágenes rotas, número de h1 y fuentes cargadas. También dice qué WebGL se ha usado.

```bash
node tools/qa-shot.mjs http://localhost:8000/05-tu-primer-chapuzon/ /tmp/qa/p5 --widths=1440,390 --shots=8 --wait=6000
node tools/qa-shot.mjs http://localhost:8000/05-tu-primer-chapuzon/ /tmp/qa/p5-rm --reduced-motion
node tools/qa-shot.mjs http://localhost:8000/01-bajo-el-agua/?limpio /tmp/qa/p1-anim --widths=1440 --no-scroll --frames=16 --frame-interval=200
```

Opciones útiles:

| Opción | Para qué |
|---|---|
| `--widths=1440,390` | Anchos a probar (menos de 768 = móvil con táctil, alto 844) |
| `--mobile-height=617` | Alto del móvil (por defecto 844): 617 es un iPhone SE con las barras de Safari recogidas. Para escritorio, `--height=900` |
| `--shots=8` | Capturas repartidas de arriba abajo |
| `--wait=6000` | Espera tras cargar (súbela con 3D pesado) |
| `--reduced-motion` | Simula "reducir movimiento" |
| `--eval-file=prueba.js` | Ejecuta JS en la página (clics, cambiar opciones, ir a una sección) y hace `<ancho>-eval.jpg` |
| `--frames=16 --frame-interval=200` | Secuencia de fotogramas `<ancho>-fNN.jpg` para juzgar una animación |
| `--fps=3000` | Mide los fotogramas por segundo arriba del todo |
| `--no-scroll` | Una sola captura `<ancho>-00.jpg`, sin recorrer la página: arriba del todo o donde la haya dejado `--eval-file` (p. ej. `tools/nube/ir.js`) |
| `--gpu` | Usa la GPU real en vez de WebGL por software |
| `--dpr=2` | Capturas a doble densidad |
| `--chrome=/ruta` | Navegador concreto (o la variable `CHROME_PATH`) |

Añade `?limpio` a la URL para ocultar el selector de propuestas en las capturas.

**Rendimiento: ojo con el modo.** Sin `--gpu`, WebGL va por software (SwiftShader) y es muy lento: la propuesta 5 da unos 2 fps así, frente a unos 75 fps con una GPU de escritorio. En la nube no hay GPU, así que allí solo valen las capturas y las secuencias de fotogramas, no los fps. La fluidez real se comprueba en local con `--gpu` o en un móvil.

Si falta Chrome: `npx @puppeteer/browsers install chrome@stable` (y exporta `CHROME_PATH` con la ruta que imprime) o `npx playwright install --with-deps chromium`. En la nube de Claude Code ya viene Chrome en `/usr/bin/google-chrome`.

## `linkcheck.mjs`: enlaces y recursos

Comprueba el estado HTTP de todo lo que enlazan las páginas (HTML, `srcset`, CSS `url()`, rutas en JS, importmap).

```bash
node tools/linkcheck.mjs https://cristiandev994.github.io/aquareforma-propuestas/ "" 01-bajo-el-agua/ 02-antes-y-despues/ 03-del-plano-a-tu-casa/ 04-costa-del-sol/ 05-tu-primer-chapuzon/
```

Sale con 0 aunque haya rotos: lee las líneas `BROKEN`. Falsos positivos conocidos (los 5 de una pasada con todas las páginas): los `preconnect` a fonts.googleapis.com y fonts.gstatic.com, la base `cdn.jsdelivr.net/npm/` de `assets/3d/importmap.js`, un `url(#n)` dentro de un SVG en el CSS de la propuesta 2 (sale como `02-antes-y-despues/css/%23n`) y el prefijo `images.unsplash.com/photo-` que la propuesta 4 compone en JS.

## `nube-comprobar.mjs`

La lanza el hook `SessionStart` de `.claude/settings.json` al abrir una sesión en la nube (en local no hace nada). Dice si la red del entorno deja llegar a los dominios que hacen falta (jsDelivr, Unsplash, Poly Haven…).

## `vendor.mjs`: librerías 3D con versión fija

Las propuestas 1, 3 y 5 cargan three.js y sus librerías desde `vendor/` (minificadas, con su licencia) a través de `assets/3d/importmap.js`, que elige `vendor/` por http(s) y jsDelivr (mismas versiones) con doble clic. Para regenerar `vendor/` o añadir un addon de three:

```bash
mkdir -p /tmp/vendor-npm && cd /tmp/vendor-npm && npm init -y
npm install three@0.187.0 postprocessing@6.39.6 n8ao@2.1.1 esbuild@0.25.10
cd - && node tools/vendor.mjs /tmp/vendor-npm/node_modules [objects/Otro.js ...]
```

Si cambias versiones, cámbialas también en `assets/3d/importmap.js`. Licencias: three (MIT), postprocessing (Zlib) y N8AO 2.1.1 (CC0 1.0 según `vendor/n8ao/LICENSE`; npm la declara ISC; las dos admitidas): todas permiten uso comercial.

## `recursos3d.py`: HDRI, texturas, atlas y modelos CC0

Descarga de Poly Haven y ambientCG (catálogos 100 % CC0) los recursos de `assets/3d/`, los prepara para la web y lleva su registro en `assets/3d/recursos.json`, del que se genera `assets/3d/CREDITOS.md`. Necesita Python 3 con numpy y Pillow; para los modelos, además, Node con npx (usa `@gltf-transform/cli` 4.5.1, licencia MIT, solo como herramienta).

```bash
python3 tools/recursos3d.py                # rehace lo que falte de lo registrado y regenera CREDITOS.md
python3 tools/recursos3d.py --lista        # qué hay: tipo, nombre, peso y uso
python3 tools/recursos3d.py --anadir <tipo> <nombre> <fuente> <id> "<uso>" [opciones]
python3 tools/recursos3d.py --quitar <nombre> [tipo]
python3 tools/recursos3d.py --ayuda
```

- **Añadir** (`--anadir`): comprueba en la ficha del recurso (o en la API) que es CC0, lo descarga y prepara solo ese recurso, y lo apunta en `recursos.json` y `CREDITOS.md`. Tipos: `textura` («Material» de ambientCG o textura de Poly Haven), `atlas` («Atlas» de ambientCG: hojas y follaje), `modelo` y `hdri` (de Poly Haven). Cualquier otra fuente se rechaza. El nombre es la carpeta en el repositorio: en español, en minúsculas y con guiones. Opciones: `--tamano=<m>` (lado real que cubre una textura, si la fuente no lo da), `--textura-max=<px>`, `--simplificar=<r>` y `--peso-max=<KB>` (modelos) y `--sin-fondo` (HDRI solo para iluminar). Ejemplo:

  ```bash
  python3 tools/recursos3d.py --anadir textura gresite-mosaico ambientcg Tiles132A "Gresite de piscina" --tamano=0.3
  ```

- **Varios agentes a la vez:** todo lo que escribe va bajo un cerrojo (`/tmp/aqf-recursos.lock`) y `recursos.json` se relee dentro de él; si otro agente lo está usando, espera su turno. No edites `recursos.json` a mano y sube los archivos nuevos junto con `recursos.json` y `CREDITOS.md`.
- **Quitar** (`--quitar`): borra los archivos que el registro apunta de ese recurso y su entrada. Antes, comprueba con `grep -r <nombre>` que ninguna propuesta lo usa.
- **Rehacer** un recurso: borra sus archivos y lanza el script sin argumentos.
- **Créditos escritos a mano:** lo que haya en `CREDITOS.md` bajo `## Recursos propios` (por ejemplo, texturas generadas por código) se conserva al regenerarlo.

Qué sale (rutas dentro de `assets/3d/`):

| Tipo | Archivos | Cómo se usan |
|---|---|---|
| HDRI | `hdri/<nombre>_1k.hdr`, `_512.hdr`, `_fondo_4k.jpg`, `_fondo_2k.jpg` | `hdri/soles.json` tiene la dirección, el color y la irradiancia del sol de cada cielo (convenio de three.js), para alinear la luz direccional y las sombras con el cielo |
| Textura | `texturas/<nombre>/color_1k.webp`, `normal_1k.jpg`, `arm_1k.jpg` (y `_512`) | color en sRGB; normal OpenGL (Y+, la de three.js); ARM: R = oclusión, G = rugosidad, B = metal, así que va en `aoMap`, `roughnessMap` y `metalnessMap` con `metalness: 1`. Objetivo: ≲ 1 MB a 1k |
| Atlas | `atlas/<nombre>/…`, como las texturas | color en WebP RGBA (la opacidad va en el alfa: `alphaTest` o `alphaHash`), extendido bajo lo transparente para que los mipmaps no dejen halos; conserva la proporción del original (p. ej. 1024 × 512) |
| Modelo | `modelos/<nombre>/<nombre>.glb` | un único .glb con Meshopt y texturas WebP (≲ 600 KB), a tamaño real en metros. En three.js: `new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)`, con `three/addons/libs/meshopt_decoder.module.js` (ya está en `vendor/`) |

`recursos.json` guarda de cada recurso la fuente, la autoría, la prueba de la licencia y su fecha, los archivos con sus bytes, los pesos, el tamaño real (`tamano_m`) y, en los modelos, los triángulos, las medidas (`caja_m`) y las mallas.

## `nube/`: ayudas para trabajar con varios agentes a la vez (sesión en la nube)

- `tools/nube/guardar.sh "mensaje" ruta…` — commit solo de esas rutas y push de la rama actual, con un cerrojo para que dos agentes no choquen. Se niega a trabajar en `main`. Firma cada commit con las líneas de atribución de la sesión, que lee de `/tmp/aqf-firma.txt` (fuera del repositorio; escríbelo al empezar). Sale con 7 si falta ese archivo y con 8 si el commit se hizo pero no se pudo empujar.
- `tools/nube/captura.sh <url> <salida> [opciones]` — `qa-shot.mjs` por turnos (un Chrome cada vez) y arranca el servidor del puerto 8000 si no está.
- `tools/nube/turno.sh <segundos> <comando…>` — cualquier otro comando que abra Chrome (Playwright, `peso.cjs`…) con el mismo cerrojo: espera su turno hasta esos segundos y sale con 75 si no lo consigue. Es la receta `flock -w … /tmp/aqf-chrome.lock` de `docs/relevo-3d.md`, que también funciona donde no hay `flock`.

En un PC con Windows (Git Bash) o macOS no hay `flock`: los tres guiones usan entonces un directorio como cerrojo (`/tmp/aqf-git.lock.d`, `/tmp/aqf-chrome.lock.d`) y toman el relevo si el proceso que lo tenía ya no existe. En Git Bash, `/tmp` es la carpeta temporal de Windows; `AQF_TMP` cambia dónde van los cerrojos, `AQF_FIRMA` el archivo de la firma y `AQF_ESPERA_CHROME` la espera de `captura.sh` (1200 s). El `.gitattributes` de la raíz mantiene los `.sh` con finales de línea LF aunque git convierta a CRLF en Windows. Con una GPU, añade `--gpu` a `captura.sh` para las capturas y los fps de verdad. Si Pillow está instalado en la carpeta del usuario (`pip install --user`, lo habitual en Windows), `python3 -I` no lo encuentra: lanza los guiones de Python con `python3 -P`, que tampoco importa nada de la carpeta del guion ni de la actual.
- `tools/nube/esperar-3d.js` — para `--eval-file`: espera a que la escena 3D avise de que está lista (`senalarListo` del núcleo), a las fuentes y a que acaben las transiciones CSS; la captura sale en `<ancho>-eval.jpg`.
- `tools/nube/ir.js` — igual, pero antes baja a una sección: añade `?ir=1200`, `?ir=piscinas` o `?ir=piscinas:-150` a la URL y usa `--wait=3000` o más. Espera dos fotogramas nuevos del 3D (o seis cuadros del navegador) antes de capturar.
