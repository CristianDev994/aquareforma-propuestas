# Rendimiento en todos los navegadores (propuesta 5)

Rama `rendimiento-navegadores`, 14 de diciembre de 2026. Lo medido después con GPU, la causa real en el Brave del usuario y dos arreglos: apartado 6. Encargo del usuario: «en Brave el renderizado va fatal. Tenemos que hacer que en absolutamente todos los navegadores vaya perfecto de rendimiento».

## 1. Qué pasaba en Brave

La escena elegía su calidad con datos del equipo que Brave falsea contra las huellas digitales:

- **Nombre de la GPU.** Desde Brave 1.93 (agosto de 2026), `UNMASKED_RENDERER_WEBGL` da «Brave» en vez de la tarjeta real ([anuncio de Brave](https://brave.com/privacy-updates/38-webgl-webgpu-fingerprinting-protections/), [brave-browser#55443](https://github.com/brave/brave-browser/issues/55443), [#55858](https://github.com/brave/brave-browser/issues/55858), [brave-core#36605](https://github.com/brave/brave-core/pull/36605)). La escena ya no podía reconocer una gráfica integrada (Intel, «AMD Radeon(TM) Graphics») ni el WebGL por software: todo parecía una GPU de escritorio y arrancaba en el nivel 3.
- **Núcleos y memoria.** Brave da un número de núcleos al azar en cada sitio. Según tocara, la escena salía en nivel 2 o 3: cada visita, distinta.

Con el nivel 3 en un equipo que no lo aguanta, el gobernador recortaba de uno en uno y nunca llegaba a lo que se decide al construir la escena. Si Brave pinta con la gráfica integrada del procesador, o con WebGL por software (aceleración gráfica desactivada o GPU en lista negra), la portada iba a tirones o a 1-2 fps.

## 2. Qué cambia

1. **Calidad por medición** (`05-tu-primer-chapuzon/js/escena/rendimiento.js`, nuevo):
   - **Calibración.** Se hace con el póster encima, antes de enseñar la escena. Cada fotograma se mide en serie, CPU y GPU juntas: al acabar se lee un píxel, y eso obliga a esperar a la GPU. No usa extensiones de tiempos ni nombres.
   - **Bisección.** Busca el primer escalón de la escalera que cabe en el presupuesto: 16,7 ms (60 fps) en escritorio y 25 ms (40 fps) en el móvil. Suele tardar de 0,1 a 1 s con GPU.
   - **Sin 3D si no llega.** Si ni con todo recortado baja de 4 veces el presupuesto (menos de 15 fps en escritorio y de 10 en el móvil), la página se queda en su versión sin 3D: el póster, la obra en tarjetas y la ilustración del configurador, igual que sin WebGL.
   - **Escalera:** AO → reflejos → bloom → SMAA → ondas → sombras (3072 → 1536) → resolución × 0,8 → × 0,66 → × 0,5.
2. **Gobernador con la misma escalera.** Baja si el p90 de los fotogramas pasa del presupuesto, como antes. Al subir ya no prueba a ciegas: mide dos fotogramas y solo repone un escalón si dejan un 40 % de holgura. Así el AO no se enciende y se apaga en un equipo justo.
3. **Sin huellas falseables.** El nivel de partida ya no usa núcleos ni memoria (`detectarCalidad({ sinHuellas: true })`, opción nueva del núcleo; las propuestas 1 y 3 no cambian). El nombre de la GPU solo baja el nivel si es reconocible (Intel, AMD integrada, software). Con «Brave» se parte del nivel 3 en escritorio y del 2 en el móvil, y decide la medida.
4. **Movimiento reducido.** El gobernador ya no cuenta el tiempo entre fotogramas sueltos: antes, un scroll lento parecía un fotograma lento y le hacía recortar.
5. **Consola limpia.** Sin `KHR_parallel_shader_compile`, three avisaba en la consola («extension not supported»): ahora se compila igual, sin el aviso.
6. **Pósters sin «@».** Cloudflare respondía 307 a `poster-*@2x.webp` (redirige a `%402x`): un viaje de ida y vuelta de más en la imagen más importante de la portada. Ahora son `poster-*-2x.webp` y `-1.5x.webp`.
7. **Menos trabajo por fotograma.** Ni la clase `interactivo` ni la opacidad del velo se escriben en cada fotograma, solo cuando cambian.

### Parámetros nuevos

| Parámetro | Para qué |
|---|---|
| `?rendimiento` | Cuadro abajo a la izquierda: nivel, GPU que ve la página, escalón, DPR, fps, p90 y medidas de la calibración |
| `?debug&presupuesto=ms&tope=ms` | Solo para probar la calibración sin GPU (en la nube): otro presupuesto y otro tope de tiempo |

`window.AQF3D.rendimiento()` devuelve lo mismo que el cuadro, y el aviso de «listo» lo incluye. La calibración no se hace con `?calidad=`, `?nivel=`, `?t=`, `?congelar` ni `?poster`: así las capturas siguen siendo deterministas.

**En la nube (sin GPU), la página ahora sale sin 3D**, y desde el principio: `main.js` ve «SwiftShader» en el nombre de la GPU y ni carga la escena (apartado 6). Para ver la escena en la QA hay que forzar la calidad: `?calidad=baja|media|alta`.

## 3. Medidas en la nube (antes y después)

Chrome sin ventana con WebGL por software (SwiftShader), 4 núcleos. Sirve para comparar decisiones y costes relativos, no los fps de un equipo de verdad. Para simular Brave, la prueba devuelve «Brave» como nombre de la GPU y 8 núcleos.

### Qué decide la página

| Caso | Antes | Después |
|---|---|---|
| Brave simulado, 1440 px | Nivel 3 (8 núcleos y una GPU sin nombre parecían un escritorio potente). 3D a 0,4 fps (2,5 s por fotograma); la carga no acaba hasta los 34,5 s | Calibra con el póster encima: primer fotograma de 5,9 s, salto al último escalón (0,7 s) y sin 3D. Lista a los 16,5 s y ya sin tirones |
| Brave simulado, 390 px | Nivel 2. 3D a 2,9 fps (350 ms por fotograma) | Último escalón a 164 ms (más de 4 × 25 ms): sin 3D. Lista a los 13,9 s |
| Chrome, 1440 px (reconoce SwiftShader) | Nivel 1. 3D a 1,3 fps (767 ms) | Último escalón a 320-340 ms: sin 3D. Lista a los 16-18 s |
| Chrome, 390 px | Nivel 1. 3D a 5,5 fps (183 ms) | Último escalón a 137 ms: sin 3D. Lista a los 15,9 s |

Con un presupuesto de prueba más holgado (`?debug&presupuesto=200`, 390 px) la bisección hace lo que debe: escalón 0 (330 ms) → 2 (296) → 4 (277) → 6 (191) → 5 (218) y se queda en el 5 de 7, el primero que cabe.

### Coste por fotograma con la calidad forzada

Con la misma calidad, la escena cuesta lo mismo: este trabajo no la abarata, decide cuánta escena se pinta. Las diferencias en ms son ruido, porque aquí la GPU emulada comparte la CPU (el 99,6 % del tiempo de CPU es la emulación; el JavaScript de la escena se queda en 2-7 ms por fotograma).

| | Antes | Después |
|---|---|---|
| Alta, 1440 px: draw calls y triángulos (portada) | 204 · 4,45 M | 204 · 4,45 M |
| Alta, 1440 px: pases de posproceso activos | 4 (escena, AO, bloom con tono, SMAA) | 4 |
| Alta, 1440 px: sombra, texturas y destinos de render | 3072 px · 201 MB · 237 MB | igual |
| Alta, 1440 px: JavaScript y render por fotograma (mediana) | 5,8 ms y 4,8 ms | 6,8 ms y 5,8 ms |
| Media, 390 px: draw calls y triángulos | 140 · 1,83 M | 140 · 1,83 M |
| Media, 390 px: pases, sombra, texturas y destinos | 3 · 1536 px · 59 MB · 48 MB | igual |
| Media, 390 px: JavaScript por fotograma (mediana) | 3,6 ms | 3,8 ms |

Lo que ahorra cada escalón, medido a 390 px con WebGL por software (solo para orientarse): sin reflejo ni bloom, −10 %; además sin SMAA ni ondas, −16 %; resolución × 0,8, −34 %; × 0,66, −42 %. En escritorio la escalera empieza por el AO y tiene un escalón más, el de las sombras (3072 → 1536 px, un cuarto de memoria y de trabajo cada vez que se repintan). Cada paso de resolución quita del 36 % al 75 % de los píxeles de todos los pases.

### Consola, red y QA

| | Antes | Después |
|---|---|---|
| Mensajes de la página en la consola | 1 aviso de three por carga (`KHR_parallel_shader_compile`) | 0 |
| Avisos del driver «GPU stall due to ReadPixels» | 4 | 2-4. Salen con WebGL por software y ya salían antes: el driver avisa de que leer un píxel espera a la GPU, que es justo lo que hace la medida |
| Pósters de la portada | `@2x` y `@1.5x`: 307 en Cloudflare | `-2x` y `-1.5x`, sin redirección |
| Peticiones fallidas y errores | 0 | 0 |

QA con `tools/qa-shot.mjs` a 1440 y 390 px: sin 3D (respaldo por lentitud), movimiento reducido, `?sin3d`, `?calidad=alta` y `?calidad=media`. Las cinco salen sin errores ni peticiones fallidas, y las capturas están bien: el póster con su etiqueta «Recreación 3D ilustrativa», el póster quieto con el flotador en movimiento reducido y la escena completa con la calidad forzada.

## 4. Qué tienes que medir tú (PC con GPU y móvil)

En el PC, desde la raíz del repositorio y con el servidor en marcha (`python3 -m http.server 8000`).

**Brave** (lo importante). Los dos primeros comandos son iguales, salvo por la carpeta: si sale distinto entre ellos, apúntalo.

```bash
node tools/qa-shot.mjs "http://localhost:8000/05-tu-primer-chapuzon/?limpio&rendimiento" /tmp/qa/p5-brave --widths=1440 --no-scroll --gpu --wait=3000 --eval-file=tools/medir-p5.js --chrome="C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe"
```

```bash
node tools/qa-shot.mjs "http://localhost:8000/05-tu-primer-chapuzon/?limpio&rendimiento" /tmp/qa/p5-brave2 --widths=1440 --no-scroll --gpu --wait=3000 --eval-file=tools/medir-p5.js --chrome="C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe"
```

**Chrome** (referencia):

```bash
node tools/qa-shot.mjs "http://localhost:8000/05-tu-primer-chapuzon/?limpio&rendimiento" /tmp/qa/p5-chrome --widths=1440 --no-scroll --gpu --wait=3000 --eval-file=tools/medir-p5.js
```

**Edge:**

```bash
node tools/qa-shot.mjs "http://localhost:8000/05-tu-primer-chapuzon/?limpio&rendimiento" /tmp/qa/p5-edge --widths=1440 --no-scroll --gpu --wait=3000 --eval-file=tools/medir-p5.js --chrome="C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
```

**La QA de siempre con GPU** (capturas, errores de consola, movimiento reducido):

```bash
node tools/qa-shot.mjs "http://localhost:8000/05-tu-primer-chapuzon/?limpio" /tmp/qa/p5-gpu --widths=1440,390 --shots=6 --wait=8000 --gpu
```

```bash
node tools/qa-shot.mjs "http://localhost:8000/05-tu-primer-chapuzon/?limpio" /tmp/qa/p5-gpu-rm --widths=1440,390 --shots=3 --wait=8000 --gpu --reduced-motion
```

Cada medida imprime una línea `eval result` con el escalón elegido, las medidas de la calibración (ms por escalón) y los fps y el p90 en la portada, el configurador y la obra.

**Firefox y a mano en cualquier navegador.** Abre `http://localhost:8000/05-tu-primer-chapuzon/?rendimiento` (o la web publicada con `?rendimiento`) y mira el cuadro de abajo a la izquierda. Mueve el ratón: sin actividad, la escena baja a 30 fps a los 4 s a propósito, para ahorrar.

**Móvil.** Abre la web con `?rendimiento` en Chrome de Android y en Safari de iPhone. Desde el PC, en la red local: `http://<IP-del-PC>:8000/05-tu-primer-chapuzon/?rendimiento`. Haz una captura del cuadro en la portada y otra a mitad de la obra.

### Qué esperar y qué apuntar

| Equipo | Lo esperable |
|---|---|
| Tu PC (RX 9060 XT) en Chrome, Edge y Brave | Escalón 0 (sin recortes), 60-80 fps según los Hz de la pantalla (el tope es de unos 60 por refresco), la calibración en menos de 0,3 s |
| Portátil con gráfica integrada | Algunos recortes (AO, reflejos, quizá resolución × 0,8); 50-60 fps |
| Móvil de gama media | Escalón 0-4; 40-60 fps |
| WebGL por software o GPU muy justa | Sin 3D, con el póster, sin tirones |

Si Brave sale con un escalón alto o sin 3D en tu PC y Chrome no, Brave no está usando la RX 9060 XT. Compruébalo así:

1. Abre `brave://gpu` y mira «WebGL» y «GL_RENDERER». Si pone «Software only» o SwiftShader, activa «Usar aceleración gráfica cuando esté disponible» en `brave://settings/system` y reinicia Brave.
2. Si nombra la gráfica integrada del procesador («AMD Radeon(TM) Graphics»), ve a Windows → Configuración → Sistema → Pantalla → Gráficos, añade Brave y elige «Alto rendimiento».

La página no puede saberlo por el nombre: Brave lo oculta. Por eso ahora mide.

Apunta para cada navegador:

- el escalón y los ms de la calibración;
- los fps y el p90 de cada tramo;
- si hubo cambios del gobernador;
- si la página se quedó sin 3D.

## 5. Archivos tocados

- Nuevos: `05-tu-primer-chapuzon/js/escena/rendimiento.js`, `tools/medir-p5.js`, este documento.
- Propuesta 5: `js/escena/bucle.js`, `render.js`, `escena.js`, `cielo.js` (tamaño de sombras en caliente: `S.fijarTamSombra`), `js/main.js` (precarga sin núcleos ni memoria) e `index.html` (pósters sin «@», renombrados en `img/`).
- Núcleo común: `assets/3d/nucleo3d.js`. La opción `sinHuellas` de `detectarCalidad` y `gpuConocida()` son opcionales: las propuestas 1 y 3 siguen igual.
- **Ninguno** de los que está tocando el otro agente (`finca.js`, `jardin.js`, `materiales.js`, `optica.js`, `pbr.js`, `vegetacion.js`), ni `obras.html`, `css/obras.css` o `js/obras/*`.

## 6. Medido con GPU y dos arreglos (14 de diciembre, en el PC del usuario)

Chrome 158 y Brave 1.101 sin ventana, con la RX 9060 XT y la pantalla de 240 Hz, servidos con una cola de peticiones grande (el `http.server` de Python en Windows rechaza las ráfagas).

- **La causa en el Brave del usuario:** tenía la aceleración gráfica desactivada (`hardware_acceleration_mode` en el `Local State` de Brave), así que pintaba con SwiftShader. Con la aceleración activa, Brave va igual que Chrome. En este Brave, sin ventana y con un perfil nuevo, el nombre de la GPU que ve la página es el real; los núcleos sí salen al azar (de 4 a 10 de 12).
- **Calibración:** escalón 0 (sin recortes) en 0,3-0,4 s en los dos navegadores, con 7-13 ms por fotograma medido en serie. 60 fps, el tope de la escena.

**Arreglo 1: con WebGL por software, ni se carga la escena.** Con la rama de la nube, sin aceleración la página enseñaba el póster, pero se quedaba congelada unos 13 s (con un fotograma de 9 s) compilando una escena que la calibración tiraba después. Antes de la rama, más de 20 s congelada y luego 3D a 2 fps. Ahora `main.js` ve el nombre («SwiftShader», «llvmpipe»…) y no carga la escena: póster desde el primer segundo y la página a 60-75 fps. Con `?calidad=` o `?nivel=` se carga igual (QA en la nube).

**Arreglo 2: el gobernador mide antes de recortar.** Recortaba por el p90 de los intervalos entre fotogramas, que no distingue lo que cuesta pintar de lo que pasa alrededor:

- A 240 Hz, un refresco perdido ya da 20,8 ms, y el límite es 20.
- Cualquier trabajo ajeno a la escena sube el p90: otra pestaña, una extensión, otro programa que use la GPU.
- Cada recorte recompila programas o rehace destinos. Esos eran los parones de 100-300 ms al bajar al configurador o a la obra.

Ahora, cuando el p90 pasa del límite, se miden tres fotogramas en serie (sin el peor, si es un parón) y solo se recorta si no caben en `OBJETIVO`. Si caben, es una falsa alarma: la calidad no se toca y se deja de mirar 2, 4, 8… hasta 30 s. Las falsas alarmas salen en `?rendimiento` y en `AQF3D.rendimiento().falsasAlarmas`.

| Caso (1440 px, RX 9060 XT, Chrome y Brave) | Rama de la nube | Con el arreglo |
|---|---|---|
| Sin nada más en marcha | Sin recortes. En las primeras medidas de la mañana, con más fotogramas lentos, quitó de 1 a 6 escalones por visita | Sin recortes y sin fotogramas de más de 20 ms |
| 22 ms de trabajo ajeno cada 90 ms | Los 9 escalones fuera en 27-32 s (hasta media resolución), y seguía a 56 fps | Ningún recorte: 4 falsas alarmas (el fotograma cuesta 6-13 ms), 56 fps |
| La escena cuesta 4 veces más | — | Quita AO y reflejos de golpe a los 6 s y vuelve a 60 fps |

En ninguna de las visitas con el arreglo hubo un fotograma de más de 33 ms al bajar por la página. Medido con `?debug`, que deja enganchar el gobernador (`window.AQF_P5`), y sin él con `tools/medir-p5.js`.

**Lo que queda:** los fotogramas largos de la carga, con el póster encima: `main.js` (unos 600 ms en un navegador recién abierto), la construcción de la escena en trozos de 70-180 ms y el primer fotograma (unos 300 ms). No se ven, pero en los primeros 4 s la página tarda en responder si se toca.
