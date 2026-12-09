# Relevo · Propuesta 5 «Tu primer chapuzón» (`05-tu-primer-chapuzon/`)

> **9 de diciembre de 2026, hacia las 02:30 · trabajo parado a petición del usuario, que lo retomará cuando lo diga.** Esta v2 (rama en `676f9e3`) está publicada en `main` tal como estaba (`d85de87`), también a petición suya, y su encargo para lo que queda es «hazla lo más espectacular posible y con el mejor rendimiento posible». La ronda 1 de la revisión terminó: técnica, 11 hallazgos (1 grave, 5 medios y 5 leves), y visual, 22 (5 graves, 13 medios y 4 leves); están en `tools/relevo/revision-tecnica-p5-ronda1.json` y `tools/relevo/revision-visual-p5-ronda1.json` para no repetirlas. La corrección 1 se cortó recién empezada y no guardó nada en la rama: lo que dejó a medias (flotador de gajos, olas y paisaje, sin probar) está en `docs/relevo/p5-sin-guardar-al-parar.patch`; el corrector puede aplicarlo con `git apply` y terminarlo, o descartarlo. Cómo seguir: `docs/relevo/estado-entrega.md` §1.

Estado a 7 de diciembre de 2026, hacia las 20:00 UTC, para un agente que llega sin contexto. Rama `mejora-3d`
(nada fusionado en `main`: GitHub Pages sigue sirviendo la v1, etiqueta `v1-entregada`). Lee antes
`CLAUDE.md`, `docs/traspaso-3d.md` §6 «Propuesta 5» y el diario `docs/analisis-3d/progreso-05.md`, que tiene
el detalle de todo lo que aquí se resume. Los scripts de verificación están en `tools/verificacion/p5/`
(ver su `LEEME.md`).

## 1. Resumen

- **Antes (v1):** three r170 por CDN en un solo script, luz hemisférica sin reflejos, agua como un tinte con
  alfa, obra «pintada» que aparecía escalando, vegetación de juguete, chapuzón final flojo y sin posproceso.
- **Ahora:** 27 módulos ES con three 0.187 local; cielo HDR por horas con mezclador de entorno y sol medido;
  agua física (refracción contra el vaso real, Fresnel, reflejo plano, Beer-Lambert, ondas en la GPU y
  cáusticas por malla) sobre gresite PBR; la obra ligada al scroll, con sus fases realistas y un rebobinado;
  chapuzón final a ras de agua (profundidad de campo, corona, hasta 3000 gotas); configurador vivo (ola de
  teselas, chapoteo, rebose, noche con focos LED); jardín, finca, mar de Gerstner y casa con huecos de verdad;
  pósters hechos con el propio motor; niveles 0-3 con gobernador.
- **Estado:** las 4 etapas del plan están hechas y cerradas con su propia revisión (c79aa2d). La ronda 1 de
  revisión adversarial (técnica y visual) **se cortó por el límite de uso sin veredicto**. No se ha medido
  nada con GPU real ni en un teléfono. Las capturas del índice (`assets/capturas/05-*.jpg`) siguen siendo
  las de la v1.

## 2. Hecho por etapa

Detalle, decisiones y créditos de código en `progreso-05.md` («Hecho por etapa», «Decisiones», «Créditos de
código»). `git log --oneline v1-entregada..mejora-3d -- 05-tu-primer-chapuzon` da los 20 commits de la carpeta.

| Etapa | Qué | Commits |
|---|---|---|
| 1 · Base | Módulos ES, three 0.187 por el mapa común, arranque diferido, niveles 0-3 y gobernador, cielo HDR por horas con mezclador de IBL, sol con azimut medido (`?azimut`), posproceso del núcleo, parámetros deterministas y rótulo «Recreación 3D ilustrativa» | 9aa9e24, 26baa16, b5b45ed, aca44c9, d2f1d2f |
| 2 · Agua y materiales | Lámina con óptica trazada, ondas en la GPU con impulsos, cáusticas de malla en suelo y paredes, gresite PBR con junta y texturas CC0 | e0d1ed5, 44f314e (**e0d1ed5 solo deja el nivel 1 en blanco**: lo arregla 44f314e) |
| 3 · Coreografía | Obra realista ligada al scroll con rebobinado, cámara por fase (Hermite/Catmull-Rom), chapuzón en la GPU, configurador vivo y noche con 3 `SpotLight` con cookie de cáusticas | 17aea16, 2c30d8b, 4e279ec, bf34055 (diario) |
| 4 · Acabado | Primer intento: césped con briznas, palmera, follaje de geometría, tumbonas, sombrilla, mar de Gerstner, campo tierra adentro, casa y pósters. Segundo: atrezo CC0 (GLB con Meshopt), la finca (cipreses, pinos, olivos, monte bajo, buganvillas), gotas como lentes, coste recortado, `aqf:escena-lista` restaurado, pósters regenerados, un `InstancedMesh` por pino y foco visible en los botones sobre el 3D | 7ab27b5, 4662887, c2ceaff, eb9fbcb · 567b722 (diario), 929d524, 1a7ef91, 7fc6dc2, c272833, 8de1655, d5ca7cc, c79aa2d (diario) |

Del plan de `traspaso-3d.md` §6 faltan: el punto 14, «Ver en calidad foto» con three-gpu-pathtracer, y las
texturas en KTX2 del punto 6. Las texturas son WebP (color) y JPG (normal y ARM) a 1k y 512
(`assets/3d/nucleo3d.js:395-397`); los modelos sí van en GLB con Meshopt.

Commits comunes que usa la 5: e3104e7 (three 0.187 en `vendor/` e importmap), 338f018 (núcleo `aqf3d`),
33e08ff y 4eb8d70 (cielo sin PMREM para quien prefiltra el suyo; bloom y tono que aguantan Inf/NaN), ebab020,
29872ed y adcf8ad (capturas por turnos, `esperar-3d.js`, `--no-scroll`) y 0f3edcb (`linkcheck` con Node 22).

## 3. Verificación al cerrar la etapa 4, y lo que no se ha podido verificar

Hecha con Chrome sin GPU (WebGL por SwiftShader) y la v1 servida en el 8001 (`progreso-05.md`, «Revisión de
la etapa 4»). Los scripts están en `tools/verificacion/p5/` (`qa/revision.sh` y `qa/coste.sh` lo repiten).

| Qué | Resultado |
|---|---|
| Contratos de la v1, uno a uno, a 1440 y 390 (página en un iframe, `eval/contratos.js`) | `aqf:escena-lista` a 0,16-0,19 s → `aqf:3d-listo` a 3,8 s (1440) y 4,0 s (390), antes del paso a `sin-3d` a los 9 s; `AQF.respaldoPorTiempo` falso. Clases `js con-3d`, `.escenario.listo`, `cfg-activa`, `.escenario.interactivo` con `touch-action: pan-y`; cuatro vistas con `aria-pressed` y `aqf:vista`; desbordante → «mar»; cascada ⇄ extra en los dos sentidos; sin LED no hay botón de noche; con LED, `es-noche` y «Ver de día» (`aqf:dianoche`); `aqf:piscina` y `AQF.config`; `en-obra` y `li[data-fase].activa` de 0 a 7; `aqf:chapuzon` al final |
| `profundidad()` | `js/main.js` y `js/escena/base.js` iguales en 24 060 puntos. Repetido en la ronda 1 y en este relevo con `herr/profundidad.mjs`: 28 872 puntos, diferencia 0 también con la v1 |
| Precio frente a la v1 (`eval/precio.js`, `?sin3d&limpio`) | Cinco diseños idénticos (de 12.800 – 21.600 € a 71.300 – 122.400 €): rango, m², m³, plazo, anuncio, WhatsApp ×2, correo, extras, casillas y `AQF.config`. Hay que leer a los 900 ms: la cifra corre 420 ms |
| Consola y red | 0 errores, 0 excepciones, 0 peticiones fallidas y 0 HTTP de error en todas las pasadas. Solo el aviso de SwiftShader «GPU stall due to ReadPixels», que viene de la captura |
| Enlaces (`tools/linkcheck.mjs`) | 10 propios bien; 82 externos con 3 falsos positivos (ver §6). Se pasó con una copia arreglada; el arreglo ya está en la herramienta (0f3edcb), pero no se ha vuelto a pasar |
| QA a 1440 y 390 con 8 capturas | Sin desbordes, un `h1`, imágenes con `alt`. La primera captura a 1440 necesita `--settle=5000` (si no, sale la obra a medias) |
| Movimiento reducido | Portada en un fotograma fijo, la obra en lista con fotos y nada se mueve solo |
| Sin WebGL (`?sin3d` y `file://`) | Póster con rótulo, obra en lista, ilustración SVG que sigue al diseño, sin botón de noche ni lienzo |
| Póster en el móvil | A 390 solo baja `poster-movil.webp` (21 KB; 57 KB el de 2×) |
| Teclado (`eval/teclado.js` y `eval/foco.js`) | Un `h1`; 127 paradas a 1440 y 118 a 390, todas con indicador de foco; a 390 ningún objetivo de menos de 44 px salvo enlaces en un párrafo. Arreglado el anillo de los botones de vista sobre el 3D (era 1,1-1,3:1; d5ca7cc) |

**No se ha podido verificar** (aquí no hay GPU ni teléfono):

- **Fluidez real**: fps por nivel (60 en escritorio, 30 o más en móvil), el coste real del reflejo, las
  cáusticas y las hojas de la finca, y si el gobernador baja escalones sin motivo. Con SwiftShader va a 1-2 fps.
- **Qué nivel elige `detectarCalidad`** en equipos reales (los iPhone, en particular: ver §4, hallazgo B1).
- **iPhone y Safari**: memoria con el HDR y las texturas, WebGL2 en WebKit, el relevo póster → lienzo sin salto
  y el tacto del arrastre del configurador. Tampoco un Android real.
- **Pérdida y restauración del contexto WebGL en un equipo real.** Con SwiftShader se probó en este relevo y
  falla (§4, B2).
- **Red lenta**: el orden de carga por fases y el primer pintado con 3G no se han medido en la 5.
- **Transiciones a medio camino**: los cambios de hora, el chapoteo y el encendido de los LED solo se han visto
  a 1-2 fps; con el reloj fijo los cambios son de golpe.
- **Luces a través de objetos**: los `SpotLight` de los LED no tienen sombras, así que su luz atraviesa la tela
  de la sombrilla y llega al mástil (anotado en la etapa 3; sin medir cuánto se nota).
- **`linkcheck`** con la herramienta ya arreglada.

## 4. Hallazgos de la ronda 1

> **8 de diciembre de 2026 · arreglado en el núcleo común** (`assets/3d/nucleo3d.js`). (1) Los iPhone y iPad ya no bajan al nivel 1: `detectarCalidad()` no usa los núcleos ni la memoria que da WebKit (los recorta a 4 o menos) y los deja en el nivel 2 de partida; si no llegan, baja el gobernador. Probado con `tools/verificacion/p1/pw/extra.mjs iphone` en las tres: nivel 2 con 4, 6 y 8 núcleos. (2) Al restaurar el contexto WebGL, el núcleo rehace en su sitio el PMREM de cada cielo de `cargarCielo()` y avisa a quien se apunte con `alRecuperarContexto(renderer, fn)`. Con `tools/verificacion/nucleo/contexto.mjs` (SwiftShader, 1440, `?calidad=alta`): la 1, luma 104,5 → 104,5 y con el reflejo del cielo (antes −20,5 %); la 3, imagen igual y de unos 40 avisos `INVALID_OPERATION` a 3; la 5 en tiempo real, +0,4 % (antes −13,2 %), y con el reloj fijo vuelve a pintar en 1,3 s con la misma luma (antes no repintaba en 60 s: +48,7 %). (3) La guarda de NaN e Inf del tono y del bloom mira los bits del float (`floatBitsToUint`): con D3D/ANGLE (Chrome en Windows) `isnan()` se podía optimizar y no hacía nada (aviso X3577 al compilar). En la 5, `js/escena/render.js` (`vigilarContexto`) quita `listo` mientras falta el contexto y, al volver, recompone el mezclador de entorno (`S.cielo.recomponer()`) y marca para rehacer sombras, ondas y geometría; y `js/escena/bucle.js` ya no arranca el bucle antes de `arrancar()` (con GPU, una textura que llegaba antes de compilar lanzaba `S.revelar is not a function`). B1 y B2 están, pues, hechos.

**La ronda 1 no terminó.** Las dos revisiones (técnica y visual) arrancaron a las 17:28 UTC; la técnica se
cortó a las 17:46 y la visual a las 17:48, por el límite de uso, sin escribir conclusiones. Lo que sigue es lo que llegaron a medir y lo que se
ve en sus capturas. Nada de esto se ha corregido.

### A. Medido por la revisión técnica antes del corte (confirmado)

- `profundidad()`: 28 872 puntos, diferencia 0 entre `main.js`, `base.js` y la v1.
- Licencias: ninguno de los hashes prohibidos en la 5 (el único parecido es una variable `iq` en
  `jardin.js:348`, falso positivo); `mulberry32` citado en `js/escena/base.js:18` y `lowbias32` en `:28-29`; la
  técnica de cáusticas de Evan Wallace citada en `causticas.js:10` como MIT. El archivo LICENSE de
  `evanw/webgl-water` da 404, pero sus fuentes dicen «Released under the MIT license».
- Precio con Playwright (`pw/precio.mjs`): 36 diseños × 2 anchos = 72 casos, 72 iguales, sin errores.
- Contratos con Playwright a 1440, nivel 1 por defecto con SwiftShader (`pw/contratos.mjs`): `aqf:piscina` a
  463 ms, `aqf:escena-lista` a 605 ms y `aqf:3d-listo` a 2926 ms; lienzo con `aria-hidden`, póster oculto y
  rótulo visible; en el configurador, `pan-y`, cursor de arrastre, la clase `arrastrando` al arrastrar con el
  ratón, rótulo del escenario a opacidad 0 y el del configurador visible; vistas, 4 pestañas, desbordante →
  «mar», cascada ⇄ extra, LED → `es-noche`, «Ver de día» → `aqf:dianoche {dia: true}` y, sin LED, el botón
  oculto. **Se cortó al llegar a la obra** (la sesión se cerró a los 223 s del script): la obra a 1440 y todo a
  390 están sin correr con este script.
- En el JS de la 5 no hay `setInterval`, `fillText` ni `readPixels`.

### B. Riesgos vistos en el código (B2 ya se ha probado en este relevo)

| # | Qué | Dónde | Gravedad |
|---|---|---|---|
| B1 | **Hecho el 8 de diciembre.** **Los iPhone se quedarían en el nivel 1** (sin posproceso, sin reflejo plano, cáusticas analíticas). `detectarCalidad()` baja un nivel a cualquier móvil con `hardwareConcurrency` ≤ 4, y según la revisión de la 1 WebKit devuelve 4 en los iPhone (6 núcleos). Es del núcleo común: lo encontró la revisión de la 1 (`docs/relevo/estado-p1.md`, hallazgo 1). **Simulado en la 5 en este relevo** (caso `iphone` de `tools/verificacion/p1/pw/extra.mjs` con `BASE` en la 5, a 390 con UA de iOS): con 4 núcleos, nivel 1 («móvil o tableta», «equipo justo (4 núcleos, ? GB)»); con 6 u 8, nivel 2 con posproceso y DPR 1,5; sin errores | `assets/3d/nucleo3d.js:95` (móvil), `:97` (nivel 2 de partida), `:100` (`nivel--`) | media (del núcleo, como en la 1 y la 3; sin confirmar en un iPhone) |
| B2 | **Hecho el 8 de diciembre.** **Nada atiende la pérdida del contexto WebGL**: ni la 5 ni el núcleo escuchan `webglcontextlost`/`restored`. three rehace el contexto, pero el contenido de los render targets se pierde: el PMREM del HDR (`nucleo3d.js:338`, se genera una vez), el cubo del mezclador de entorno (`cielo.js:104`, solo se rellena en los cambios de hora) y los RT de ondas, cáusticas y reflejo. En la 1 el cielo quedó casi negro tras restaurar (`estado-p1.md`, hallazgo 2). **Probado en este relevo** con `tools/verificacion/nucleo/contexto.mjs` (SwiftShader, 1440, `?calidad=alta`): en tiempo real vuelve a pintar a los 10 s, más o menos, pero el mar pierde el reflejo del cielo (queda verde azulado liso), el pretil del fondo de la terraza sale negro y el vaso, más oscuro (luma −12,7 %); con el reloj fijo (`?t=5`) no vuelve a pintar en 60 s y el lienzo se queda vacío, con el degradado CSS de detrás (luma +49 %). Con movimiento reducido (fotograma fijo) puede pasar lo mismo: sin probar. Sin errores ni avisos en la consola | `05-tu-primer-chapuzon/js/escena/cielo.js:101-135`, `render.js`, `assets/3d/nucleo3d.js:338` | media (confirmado con SwiftShader) |
| B3 | Tope de radiancia a 64 en `opaque_fragment`: el núcleo ya sanea Inf/NaN (4eb8d70) y el coordinador dejó en manos de la 5 quitarlo; a 64 también recorta los destellos del sol en el agua | `js/escena/render.js:48` | baja |

### C. Revisión visual: capturas sin veredicto (lecturas sin confirmar)

La revisión visual sacó 29 estados a 1440 en nivel 3 forzado (`?debug&calidad=alta&t=5&limpio`, listas
`estados/cfg.json`, `obra.json` y `chap.json`), con 0 errores de consola, 0 excepciones y 0 peticiones
fallidas, y no escribió nada. A 390 no llegó a capturar. Mirando esas capturas en este relevo (una sola captura
por estado y con SwiftShader: **todo sin confirmar**):

| # | Qué se ve | Dónde mirar | Gravedad |
|---|---|---|---|
| C1 | Los 80 «pinos» sueltos de la ladera siguen siendo esferas abolladas (icosaedro de detalle 2): manchas oscuras y facetadas en lo alto del cuadro en el rebobinado y el replanteo (estados `intro-030`, `intro-085`, `fase-0.9`). El traspaso las nombraba entre lo que más falla de la v1 | `js/escena/paisaje.js:88-96` (`N_PINOS = 80`) | media |
| C2 | En la fase 7,0 (y más tenue en 7,3 y en el chapuzón), a la izquierda del horizonte, una franja pálida y translúcida con la cresta irregular que acaba en un corte vertical. Parece una de las sierras, que son tiras verticales de `x0` a `x1` | `js/escena/paisaje.js:133-155` (`crearSierra`) | media |
| C3 | El montón de tierra es una media esfera lisa (no parece tierra suelta) y sigue en la fase 5,4 | `js/escena/obra.js:17` y `:100-102` | baja |
| C4 | En el rebobinado (`intro-085`) se ven a la vez los dos rótulos «Recreación 3D ilustrativa»: el del configurador arriba y el del escenario abajo | `index.html:180` (`.escenario-rotulo`) y `:223` (`.config-rotulo`) | baja |
| C5 | La excavación (fase 1,5) se ve como una caja de paredes lisas y color uniforme; en esa captura no se distingue el polvo | `js/escena/obra.js` y `faenas.js` (polvo) | baja |

## 5. Pendiente, por prioridad

| # | Qué | Dónde | Cómo comprobarlo |
|---|---|---|---|
| 1 | **Terminar la ronda 1**: la revisión técnica (la obra a 1440 y todo a 390 con Playwright) y la visual (leer cada captura de 1440 y sacar las de 390), y decidir qué de §4 se arregla | `tools/verificacion/p5/pw/contratos.mjs`, `qa/visual.sh`, `qa/revision.sh` | `$L node tools/verificacion/p5/pw/contratos.mjs 390` y `… 1440` (ver `LEEME.md`): sin errores y la secuencia de fases 0-7 con el chapuzón al final; `tools/verificacion/p5/qa/visual.sh` y mirar cada JPG |
| 2 | **Medir con GPU real y en teléfonos**: fps por nivel, nivel que elige `detectarCalidad` y escalones del gobernador, sobre todo en «Desde el mar» (lo más caro) y la obra | PC del usuario; un iPhone y un Android | En el PC: `node tools/qa-shot.mjs "http://localhost:8000/05-tu-primer-chapuzon/?debug" /tmp/qa/p5gpu --widths=1440,390 --gpu --fps=4000`, y a mano el configurador y la obra con el medidor de fotogramas de Chrome; en la consola, `AQF_P5.calidad` y `AQF_P5.gobernador`. En el móvil: el PC sirviendo en la red local (`python3 -m http.server 8000 --bind 0.0.0.0`) o la página publicada cuando se fusione |
| 3 | **Hecho el 8 de diciembre** (§4). **iPhone en el nivel 1** (B1). Cambia el núcleo común: coordínalo con quien lleve la 1 y la 3 | `assets/3d/nucleo3d.js:100` | Simulación (hecha en este relevo; repítela tras el arreglo): `BASE=http://127.0.0.1:8000/05-tu-primer-chapuzon/ SAL=/tmp/aqf-bloc/p05/extra flock -w 3600 /tmp/aqf-chrome.lock timeout 900 node tools/verificacion/p1/pw/extra.mjs iphone > iphone.json`. Hoy: 4 núcleos → nivel 1; 6 u 8 → nivel 2. Después, en un iPhone real con `?debug`: `AQF_P5.calidad.nivel` y `AQF_P5.calidad.motivos` |
| 4 | **Hecho el 8 de diciembre** (§4). **Contexto WebGL perdido** (B2): al restaurar, rehacer PMREM, mezclador y RT, o volver al póster | `cielo.js:101-135`, `render.js`, `nucleo3d.js:338` | `flock -w 3600 /tmp/aqf-chrome.lock timeout 900 node tools/verificacion/nucleo/contexto.mjs "http://127.0.0.1:8000/05-tu-primer-chapuzon/?calidad=alta&limpio" "[data-escenario] canvas.escenario-lienzo" > p5.json`, y otra vez con `&t=5` (reloj fijo): `cambioLuma` cerca de 0, `restaurar.dibujos` > 0, `errores` vacío y las tres capturas iguales a ojo (ver `tools/verificacion/nucleo/LEEME.md`) |
| 5 | **Lecturas visuales C1-C5**: confirmar en captura y arreglar las que se vean (C1 y C2, las primeras) | ver §4 C | `tools/verificacion/p5/qa/estados.sh /tmp/aqf-bloc/p05/c 1440 f70 "fase=7&chapuzon=0" ladera "fase=0.9"`; con `?debug`, ocultar piezas en la consola (`AQF_P5.scene.children.filter((o) => o.material?.customProgramCacheKey?.() === 'aqf-sierra-3').forEach((o) => o.visible = false); await AQF_P5_ir({})`) para saber cuál es |
| 6 | **Entrega** (común a las tres): capturas del índice `assets/capturas/05-escritorio.jpg` y `05-movil.jpg` (siguen siendo de la v1), fila «Peso en el móvil» del índice, composiciones antes/después y PR | `index.html`, `assets/capturas/`, `docs/relevo/estado-entrega.md` | Lo que dice `estado-entrega.md` (tabla de la propuesta 5 y comandos) |
| 7 | **Móvil con la obra: ~3,7 MB** (el encargo: ~3 MB). Las cuatro texturas de la obra ya van a 512; quedaría cargarlas más tarde o quitar alguna | `js/escena/pbr.js`, `obra.js` | `qa/coste.sh` → `tabla-peso.py`: «pesoObra» a 390 |
| 8 | **Campo tierra adentro en todas las pasadas**: 58 k triángulos en una malla con `frustumCulled = false`, en la escena y en el reflejo aunque quede detrás (115 k de ~0,7 M en la portada en reposo). Partirlo en teselas, después de medir con GPU | `js/escena/paisaje.js:203-206` | `eval/desglose.js` antes y después (la línea `aqf-campo` de `top`) |
| 9 | Canal del desbordante: `MeshStandardMaterial` turquesa plano; mejor con la óptica de la lámina | `js/escena/agua.js` | `qa/estados.sh … mar "seccion=disena&vista=mar&tipo=desbordante"` |
| 10 | Sombrilla desde arriba: las cáusticas de su foco caen bajo la tela; una tela algo translúcida las dejaría intuir. Y la luz de los `SpotLight` atraviesa la tela hasta el mástil | `js/escena/luces.js`, `jardin.js` | `…&vista=jardin&noche` y `…&vista=arriba&noche` |
| 11 | Coreografía de horas: la obra es de día y el configurador pasa a la noche; queda la idea de una hora dorada para el chapuzón o la portada (los pósters son de mediodía) | `js/escena/bucle.js:196`, `cielo.js` | `…&fase=7.6&chapuzon=0.45&hora=dorada` |
| 12 | Detalles menores: rebose de la desbordante que apenas se ve desde el jardín de noche; cáusticas de la rampa de la playa casi sin enfocar; la finca sin versión de noche propia; corteza de la palmera a 1k en escritorio (0,7 MB; a 512 se ahorran ~0,5 MB, pero se ve de cerca) | `agua.js`, `olas.js`, `finca.js`, `vegetacion.js` | `progreso-05.md`, «Pendiente» |
| 13 | Tope de radiancia 64 (B3): decidir si se quita | `js/escena/render.js:48` | Capturas de `…&vista=agua` y `…&seccion=disena&vista=mar` con y sin el tope: sin pantalla negra ni píxeles blancos sueltos |
| 14 | Opcional del plan: «Ver en calidad foto» (three-gpu-pathtracer, rotulado) y texturas KTX2 | `traspaso-3d.md` §6, punto 14 y punto 6 | Solo si sobra tiempo; antes, lo de arriba |

## 6. Peticiones al coordinador abiertas

- **Falsos positivos de `linkcheck`**: da por rotos los `preconnect` a `https://fonts.googleapis.com/` y
  `https://fonts.gstatic.com/` y el prefijo `https://cdn.jsdelivr.net/npm/` que arma `assets/3d/importmap.js`.
  Propuesta: ignorar `rel="preconnect"`/`dns-prefetch` y las URL de `importmap.js` que acaban en `/`. Abierta.
- **Medir la 5 con GPU real y en un móvil** (§5, punto 2): solo se puede en el PC del usuario o en un
  teléfono. Abierta.
- **Mensaje de c272833 equivocado**: dice que la portada «vuelve a su coste de antes de la finca»; en
  realidad quedó en 1,05 M triángulos frente a 0,74 M, y hoy está en 0,91 M (+23 %). Corregido en el diario,
  sin reescribir la historia. Solo informativa.
- Cerrada: `linkcheck` se caía con Node 22 (arreglado en 0f3edcb).

## 7. Cómo capturar cada estado

Parámetros de URL (comprobados con `grep` en el código):

| Parámetro | Qué hace | Dónde se lee |
|---|---|---|
| `t=5` | Reloj fijo en 5 s (estado reproducible) | `assets/3d/nucleo3d.js:63` |
| `congelar` | Reloj fijo sin elegir el instante | `nucleo3d.js:65` |
| `debug` | Deja `window.AQF_P5` (el contexto `S`) y `window.AQF_P5_ir({...})` | `nucleo3d.js:66`; `js/escena/escena.js:81-101` |
| `calidad=baja\|media\|alta`, `nivel=1\|2\|3` | Fuerza el nivel (sin ellos, SwiftShader da el 1) | `nucleo3d.js:67`, `:90` y `:104-107` |
| `hora=mediodia\|dorada\|azul\|noche` | Hora del cielo (y no precarga las demás) | `escena.js:57` |
| `noche` | Noche con el LED encendido | `escena.js:58`; `js/main.js:391` |
| `vista=jardin\|arriba\|agua\|mar` | Va al configurador y pulsa esa vista | `escena.js:60-63` |
| `seccion=disena\|obra` | Sección a la que se desplaza (con `AQF_P5_ir`, también `portada` e `intro`) | `escena.js:63` y `:144-145` |
| `fase=0…8` (con decimales) | Obra en esa fase | `escena.js:62-63` |
| `chapuzon=s` | Chapuzón de hace `s` segundos (solo con el reloj fijo) | `js/escena/bucle.js:118` |
| `tipo`, `largo`, `ancho`, `prof`, `gresite`, `coronacion`, `extras=led,escalera,cascada,bombaCalor` | Diseño del configurador | `js/main.js:386-391` |
| `azimut=grados` | Gira el sol (encuadres y sombras) | `js/escena/cielo.js:58` |
| `camara=px,py,pz,tx,ty,tz[,fov]` | Cámara a mano (no está en el diario) | `js/escena/camara.js:250-253` |
| `tono=agx` | Tono AgX en vez de neutro (comparación, descartado) | `js/escena/render.js:33` |
| `sin3d` | Respaldo sin 3D (póster y SVG) | `index.html:43`; `js/main.js:152` |
| `limpio` | Oculta el selector de propuestas | `assets/propuesta-nav.js:15` |

Comandos (desde la raíz del repo; uno cada vez, `captura.sh` hace cola):

```bash
U="http://127.0.0.1:8000/05-tu-primer-chapuzon/"
E="--no-scroll --wait=1500 --eval-file=tools/nube/esperar-3d.js"
# Portada a 1440 (nivel 3) y a 390 (nivel 2): mira <carpeta>/<ancho>-eval.jpg
tools/nube/captura.sh "${U}?calidad=alta&t=5&limpio" /tmp/aqf-bloc/p05/portada --widths=1440 $E
tools/nube/captura.sh "${U}?calidad=media&t=5&limpio" /tmp/aqf-bloc/p05/portada390 --widths=390 $E
# Configurador: vistas, diseño y noche
tools/nube/captura.sh "${U}?calidad=alta&t=5&limpio&vista=mar&tipo=desbordante" /tmp/aqf-bloc/p05/mar --widths=1440 $E
tools/nube/captura.sh "${U}?calidad=alta&t=5&limpio&vista=jardin&noche" /tmp/aqf-bloc/p05/noche --widths=1440 $E
# Obra (ferralla) y chapuzón
tools/nube/captura.sh "${U}?calidad=alta&t=5&limpio&fase=2.7" /tmp/aqf-bloc/p05/ferralla --widths=1440 $E
tools/nube/captura.sh "${U}?calidad=alta&t=5&limpio&fase=7.6&chapuzon=0.45" /tmp/aqf-bloc/p05/chapuzon --widths=1440 $E
# Sin 3D, QA completa y movimiento reducido
tools/nube/captura.sh "${U}?sin3d&limpio" /tmp/aqf-bloc/p05/sin3d --widths=1440,390 --shots=8 --wait=2500
tools/nube/captura.sh "${U}" /tmp/aqf-bloc/p05/qa --widths=1440,390 --shots=8 --wait=6000 --settle=5000
tools/nube/captura.sh "${U}" /tmp/aqf-bloc/p05/qa-rm --widths=1440,390 --shots=8 --wait=4000 --reduced-motion
```

- **Muchos estados en una carga** (más rápido: 6-9 s por estado en vez de recargar): `tools/verificacion/p5/qa/visual.sh`
  o `herr/multi.mjs` con una lista de `estados/`. `AQF_P5_ir` admite `{ fase }`, `{ seccion: 'portada' |
  'disena' | 'intro', intro }`, `{ vista }`, `{ t }`, `{ chapuzon: s }`, `{ led: s }` (0,2: un LED; 0,55:
  dos; 3: todos) y `{ rebose: s }`.
- **Estados con nombre, uno por carga:** `tools/verificacion/p5/qa/estados.sh <carpeta> <ancho> nombre "params" …`.
- **Ola de teselas a medio camino** (con el reloj fijo el cambio es de golpe) y **chapoteo** (solo en tiempo
  real, sin `?t`): recetas en `progreso-05.md`, «Cómo capturar cada estado».
- **Pósters:** `tools/verificacion/p5/qa/posters.sh`. Los actuales son de 8de1655: `herr/convertir-poster.py`
  sobre las capturas de entonces da los mismos bytes (volver a renderizar no se ha probado).
- **Antes y después para la entrega:** URL y comandos en `docs/relevo/estado-entrega.md` (tabla de la 5).
- Tiempos con SwiftShader: nivel 3 a 1440, listo en 5,4-10 s y cada estado de `AQF_P5_ir` en 6-9 s; nivel 2 a
  390, listo en ~6 s y 1,5-2,5 s por estado.

## 8. Coste y peso por nivel

Medido con SwiftShader (`progreso-05.md`, «Coste y peso por nivel»; se repite con `tools/verificacion/p5/qa/coste.sh`).

| Nivel | Quién | Qué pinta |
|---|---|---|
| 0 | sin WebGL2, `file://`, `?sin3d` | póster y SVG |
| 1 | WebGL por software, equipos justos (y los iPhone: B1) | pintado directo con tono, sombras 1024, sin reflejo plano, cáusticas analíticas, ondas 64 × 32, 300 gotas |
| 2 | móvil, GPU integrada | RT HalfFloat, N8AO a media resolución, bloom, SMAA, sombras 1536, reflejo a ½, ondas 128 × 64, 1000 gotas, 3 LED (2 en móvil) |
| 3 | escritorio con GPU | como el 2 con N8AO completa, SMAA alto, sombras 2048, fondo 4k, briznas de césped, ondas 256 × 128, 3000 gotas |

Un fotograma entero (llamadas / triángulos, con el mapa de sombras repintado a la fuerza; `?debug&limpio&t=5&nivel=N`):

| Nivel · ancho | Portada | Obra (fase 3,5) | Desde el mar | Desde arriba | Texturas | Programas |
|---|---|---|---|---|---|---|
| 3 · 1440 | 341 / 911 k | 120 / 587 k | 515 / 1,39 M | 370 / 1,13 M | 76 → 102 | 68 → 70 |
| 2 · 1440 | 341 / 626 k | 120 / 322 k | 515 / 1,11 M | 370 / 844 k | 78 → 104 | 68 → 70 |
| 1 · 1440 | 200 / 312 k | 81 / 222 k | 285 / 449 k | 212 / 378 k | 37 → 53 | 52 → 54 |
| 2 · 390 | 326 / 468 k | 111 / 222 k | 446 / 635 k | 322 / 523 k | 75 → 92 | 67 → 69 |
| 1 · 390 | 204 / 313 k | 80 / 222 k | 261 / 412 k | 202 / 358 k | 37 → 53 | 52 → 54 |

Peso descargado (KB; JS con gzip, como lo sirve GitHub Pages):

| Qué | Escritorio nivel 3 | Escritorio nivel 2 | Nivel 1 | Móvil (nivel 2) |
|---|---|---|---|---|
| JS 3D | 612 | 612 | 395 | 612 |
| Cielo | 1748 | 1521 | 491 | 491 |
| Texturas al entrar | 2309 | 2309 | 1484 | 1484 |
| Modelos al entrar | 1120 | 1120 | 195 | 195 |
| **Total al entrar** | **~5,7 MB** | **~5,4 MB** | **~2,5 MB** | **~2,7 MB** |
| **Con la obra** (+1037 texturas; +1043 modelos en escritorio) | **~7,7 MB** | **~7,5 MB** | **~3,5 MB** | **~3,7 MB** |
| Póster | 72 (236 a 2×) | igual | según pantalla | 21 (57 a 2×) |

Avisos de rendimiento:

- **Nada medido con GPU**: todo lo de arriba son llamadas, triángulos y bytes. Las cifras en milisegundos del
  diario son estimaciones.
- «Desde el mar» es lo más caro (515 llamadas y 1,39 M triángulos en el nivel 3 con sombras; 391 y 1,19 M en
  reposo).
- El gobernador quita, por este orden, AO → reflejo → bloom → ondas y cáusticas → DPR ×0,75 → DPR 1, con un
  presupuesto de 16,7 ms en escritorio y 33,3 ms en móvil (`js/escena/render.js:98-106`). Los tres
  `SpotLight` de los LED cuestan siempre en los materiales de three (de día, con intensidad 0) y el gobernador
  no los quita.
- El móvil con la obra pasa del presupuesto (~3,7 MB frente a ~3 MB); el escritorio cabe en los 8-10 MB.
- Unidades de textura: el programa del vaso usa 13 (12 en móvil), por debajo de las 16 de WebGL2
  (`estados/texturas.json` lo mide).

## 9. Archivos clave y trampas conocidas

| Archivo | Qué es |
|---|---|
| `05-tu-primer-chapuzon/index.html` | La página (1023 líneas); el póster en `<picture>` y los dos rótulos (`:180`, `:223`) |
| `05-tu-primer-chapuzon/js/main.js` | La página sin 3D: configurador, precio, obra en lista, contratos `aqf:*`, parámetros del diseño (`:384-391`) |
| `05-tu-primer-chapuzon/css/styles.css` | Estilos (anillo de foco de los botones de vista: d5ca7cc) |
| `js/escena/escena.js` | Entrada del 3D: parámetros (`leerParametros`, `:54-64`), arranque, `AQF_P5_ir` (`:81-101`) y señales de listo |
| `js/escena/render.js` | Renderer, niveles, posproceso, gobernador (`:98-106`) y tope de radiancia (`:48`) |
| `js/escena/cielo.js` | Horas del cielo, mezclador de IBL (`:101-135`), sol, niebla y `?azimut` (`:58`) |
| `js/escena/bucle.js` | Bucle, modos por scroll, hora (`:196`), chapuzón por URL (`:118`), LED y rebose |
| `js/escena/agua.js`, `optica.js`, `olas.js`, `causticas.js`, `reflejo.js` | Lámina, desbordante, cascada y flotador; óptica trazada; ondas en la GPU; cáusticas de malla; reflejo plano |
| `js/escena/vaso.js`, `materiales.js`, `pbr.js` | Vaso, suelos con hueco y coronación; materiales (también el mar de Gerstner); texturas CC0 |
| `js/escena/obra.js`, `faenas.js` | Obra por fase (P de 0 a 8) y lo que pasa en cada una (polvo, gunita, manguera…) |
| `js/escena/chapuzon.js`, `luces.js`, `config.js`, `camara.js` | Chapuzón en la GPU; focos LED; estado del configurador; cámara, vistas, arrastre y `?camara` |
| `js/escena/jardin.js`, `cesped.js`, `vegetacion.js`, `follaje.js`, `finca.js`, `paisaje.js`, `atrezo.js` | Jardín y flotador (`jardin.js:239`); césped y briznas; palmera; hojas; finca; terraza, ladera, mar, sierras, campo y casa; modelos CC0 |
| `js/escena/base.js`, `contexto.js` | Utilidades, `profundidad()`, ruidos con cita; elementos de la página |
| `05-tu-primer-chapuzon/img/poster-*.webp` | Pósters (72, 236, 21 y 57 KB) hechos con el motor |
| `assets/3d/nucleo3d.js` | Núcleo común (`aqf3d`): niveles, gobernador, reloj, cielo, posproceso. **Tocarlo afecta a la 1 y la 3** |
| `docs/analisis-3d/progreso-05.md` | El diario: estado, hecho por etapa, decisiones, cómo capturar, coste, pendiente, créditos |
| `tools/verificacion/p5/` | Scripts de verificación de este relevo (ver `LEEME.md`) |

Trampas:

- **No te quedes con e0d1ed5 sola**: deja el nivel 1 en blanco (lo arregla 44f314e).
- `AQF_P5` y `AQF_P5_ir` solo existen con `?debug`.
- **Sin `?calidad` ni `?nivel`, SwiftShader da el nivel 1**: para juzgar el aspecto, `calidad=alta` a 1440 y
  `calidad=media` a 390.
- `?hora=` desactiva la precarga de las demás horas; `?t` y `?congelar` hacen de golpe las transiciones (ola de
  teselas, cambio de hora); `?chapuzon` solo funciona con el reloj fijo; el chapoteo solo se ve en tiempo real.
- **El precio se lee a los 900 ms o más**: la cifra corre 420 ms y leída antes sale a medio camino.
- **Foco en Chrome sin pantalla**: ni `:focus` ni `:focus-visible` se cumplen. Para ver el anillo, copia las
  reglas a una clase (`eval/foco.js`).
- **La primera captura de `qa-shot` a 1440 sale con la obra a medias**: usa `--settle=5000`.
- **Un Chrome cada vez**: `captura.sh` y los scripts envueltos en `flock /tmp/aqf-chrome.lock`. Dos a la vez
  se estorban y las capturas se cansan de esperar a los 420 s.
- **`/tmp/aqf-bloc` se pierde** al cerrar el contenedor: no dejes nada importante solo ahí.
- **Guarda con `tools/nube/guardar.sh "mensaje" <tus rutas>`**: solo añade las rutas que le das (otros
  agentes trabajan a la vez) y se niega a trabajar en `main`.
- El mensaje de c272833 está mal (§6); el diario tiene la cifra buena.
- La v1 de la 5 carga three.js de jsDelivr: sin red completa, su 3D no sale (el precio con `?sin3d`, sí).
- Las fotos son de ejemplo y el 3D es ilustrativo: nunca se presentan como obras de Diego.
