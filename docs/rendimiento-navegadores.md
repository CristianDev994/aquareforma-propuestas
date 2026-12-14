# Rendimiento en todos los navegadores (propuesta 5)

Rama `rendimiento-navegadores`, 14 de diciembre de 2026. Encargo del usuario: «en Brave el renderizado va fatal. Tenemos que hacer que en absolutamente todos los navegadores vaya perfecto de rendimiento».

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

**En la nube (sin GPU), la página ahora sale sin 3D.** WebGL por software no llega ni al último escalón, y eso es lo correcto para una persona con un equipo así. Para ver la escena en la QA hay que forzar la calidad: `?calidad=baja|media|alta`.

## 3. Medidas en la nube (antes y después)

Chrome sin ventana con WebGL por software (SwiftShader), 4 núcleos. Sirve para comparar decisiones y costes relativos, no los fps de un equipo de verdad. Para simular Brave, la prueba devuelve «Brave» como nombre de la GPU y 2 o 8 núcleos.

RESULTADOS_PENDIENTES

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
| Tu PC (RX 9060 XT) en Chrome, Edge y Brave | Escalón 0 (sin recortes), unos 60 fps, la calibración en menos de 0,3 s |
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
