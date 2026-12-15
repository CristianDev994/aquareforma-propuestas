# Herramientas de comprobación

Sin dependencias de npm (Node 22 o superior). Funcionan en Windows, macOS y Linux, también en una sesión en la nube.

## Servir las páginas

Las propuestas con 3D pueden necesitar un servidor (para cargar HDRIs, modelos o módulos locales):

```bash
python3 -m http.server 8000          # desde la raíz del repositorio → http://localhost:8000/
```

En el Claude de escritorio (local) hay además `.claude/launch.json` con un servidor en el puerto 5517 para el navegador integrado.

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
| `--shots=8` | Capturas repartidas de arriba abajo |
| `--wait=6000` | Espera tras cargar (súbela con 3D pesado) |
| `--reduced-motion` | Simula "reducir movimiento" |
| `--eval-file=prueba.js` | Ejecuta JS en la página (clics, cambiar opciones, ir a una sección) y hace `<ancho>-eval.jpg` |
| `--frames=16 --frame-interval=200` | Secuencia de fotogramas `<ancho>-fNN.jpg` para juzgar una animación |
| `--fps=3000` | Mide los fotogramas por segundo arriba del todo |
| `--gpu` | Usa la GPU real en vez de WebGL por software |
| `--dpr=2` | Capturas a doble densidad |
| `--chrome=/ruta` | Navegador concreto (o la variable `CHROME_PATH`) |

Añade `?limpio` a la URL para ocultar el selector de propuestas en las capturas.

**Rendimiento: ojo con el modo.** Sin `--gpu`, WebGL va por software (SwiftShader) y es muy lento: la propuesta 5 da unos 2 fps así, frente a unos 75 fps con una GPU de escritorio. En la nube no hay GPU, así que allí solo valen las capturas y las secuencias de fotogramas, no los fps. La fluidez real se comprueba en local con `--gpu` o en un móvil.

La propuesta 5 calibra su calidad midiendo los primeros fotogramas y, con WebGL por software, se queda sin 3D (el póster). Para capturar la escena en la nube, añade `?calidad=baja|media|alta` a la URL.

`medir-p5.js` mide su rendimiento en un navegador de verdad (Brave, Chrome, Edge). Da el escalón elegido, las medidas de la calibración y los fps en la portada, el configurador y la obra. Comandos y qué apuntar: `docs/rendimiento-navegadores.md`.

```bash
node tools/qa-shot.mjs "http://localhost:8000/05-tu-primer-chapuzon/?limpio&rendimiento" /tmp/qa/p5-brave --widths=1440 --no-scroll --gpu --wait=3000 --eval-file=tools/medir-p5.js --chrome="C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe"
```

Si falta Chrome: `npx @puppeteer/browsers install chrome@stable` (y exporta `CHROME_PATH` con la ruta que imprime) o `npx playwright install --with-deps chromium`. En la nube de Claude Code ya viene Chrome en `/usr/bin/google-chrome`.

## `linkcheck.mjs`: enlaces y recursos

Comprueba el estado HTTP de todo lo que enlazan las páginas (HTML, `srcset`, CSS `url()`, rutas en JS, importmap).

```bash
node tools/linkcheck.mjs https://cristiandev994.github.io/aquareforma-propuestas/ "" 01-bajo-el-agua/ 02-antes-y-despues/ 03-del-plano-a-tu-casa/ 04-costa-del-sol/ 05-tu-primer-chapuzon/
```

Falsos positivos conocidos: los `preconnect` a fonts.googleapis.com y fonts.gstatic.com, un `url(#n)` dentro de un SVG en el CSS de la propuesta 2 y el prefijo `images.unsplash.com/photo-` que la propuesta 4 compone en JS.

## Fotos y vídeos de obra

- `comprimir-fotos.py` rehace las variantes pequeñas de cada foto de `05-tu-primer-chapuzon/img/obras/` desde la más grande, a calidad 66. Sin `--escribir`, solo dice cuánto ahorraría.
- `videos/`: pista de giro, codificación (con sonido), cartel y tira de miniaturas de los vídeos de Diego (empieza en vertical y acaba en horizontal). Instrucciones, y cómo funciona el reproductor: `videos/README.md`.

## `nube-comprobar.mjs`

La lanza el hook `SessionStart` de `.claude/settings.json` al abrir una sesión en la nube (en local no hace nada). Dice si la red del entorno deja llegar a los dominios que hacen falta (jsDelivr, Unsplash, Poly Haven…).
