# Relevo · Propuesta 3 · «Del plano a tu casa» (`03-del-plano-a-tu-casa/`)

Estado a 7 de diciembre de 2026, hacia las 20:00 UTC, para un agente que llega sin contexto. Rama `mejora-3d`
**Actualizado el 9 de diciembre:** parada a mitad de la corrección 2 a petición del usuario y publicada tal como estaba; el resumen está al principio de §4.
(último commit de la P3: `0c49d99`, que solo toca el diario; el último con código es `82508b5`). **No toques
`main`** (ni merge ni push): el usuario no ha dado el visto bueno.

Léelo junto a:

- `CLAUDE.md`;
- `docs/traspaso-3d.md` (§4 «Qué significa terminado», §6 · Propuesta 3 y §8);
- el diario `docs/analisis-3d/progreso-03.md` (341 líneas), que es la memoria completa de las 4 etapas:
  decisiones, créditos, parámetros, coste y peso;
- el análisis `docs/analisis-3d/03-del-plano-a-tu-casa.md` («Lo que no se puede romper», líneas 136-150, y
  riesgos, 152-165);
- `docs/relevo/estado-entrega.md` para la entrega (capturas de antes y después, peso, PR), que es común a las
  tres propuestas.

Los scripts de verificación están en [`tools/verificacion/p3/`](../../tools/verificacion/p3/LEEME.md).

## 1. Resumen

- **De dónde venimos (v1, etiqueta `v1-entregada`).** Un módulo en línea con three 0.170 de jsDelivr: agua casi
  opaca con una cáustica de Shadertoy (CC BY-NC-SA), una obra que era un corte horizontal que subía, cielo de
  degradado CSS, trazo de 1 px, fichas sin plano propio y bucle de render continuo.
- **Qué ve ahora el visitante.** Una maqueta 3D con three 0.187 (en `vendor/`) y el núcleo común
  `assets/3d/nucleo3d.js`. Primero, una plumilla dibuja el plano en cenital y la cámara se inclina mientras se
  levantan los muros. Después, con el scroll, la obra en 12 fases, con tapas de sección azules, desde el
  replanteo hasta el llenado de la piscina y la luz de tarde. La casa terminada lleva materiales PBR CC0,
  vidrio con interiores trazados y agua trazada (refracción, cáusticas y absorción; en escritorio, también el
  reflejo de la casa). Alrededor, un olivar, cipreses, lavanda y buganvilla procedurales, con el sol moviéndose
  durante la obra. Hay atrezo (tumbonas, escalera inoxidable, palés) y las 9 fichas tienen cámara propia, con
  cortes, rayos X y despieces. Sin WebGL, imágenes hechas con el propio motor.
- **En qué punto está.** Las 4 etapas están terminadas y guardadas, con la revisión de cierre de la etapa 4
  hecha por el propio agente (consola limpia en 60 cargas, contratos, y simulador y Gantt idénticos a la v1).
  Las dos revisiones adversariales de la ronda 1 se cortaron sin dejar hallazgos y no hubo correcciones.
  Falta medir con GPU real y en móvil, una revisión adversarial completa y la entrega (tarea 5).
- **Diferencia con la v1:** 16 archivos, +4949 −709 líneas. Siete módulos nuevos en `js/` y seis imágenes
  `img/respaldo-*`. `index.html` pasa de 1959 a 1288 líneas (+15 −686) porque el módulo en línea
  (671 líneas) pasa a `js/maqueta.js`.

## 2. Hecho por etapa

El detalle está en «Hecho por etapa» del diario (líneas 12-126). Lo importante:

| Etapa | Lo importante | Commits |
|---|---|---|
| 1 · Base, cielo, IBL, sombras y posproceso | `js/maqueta.js` clásico con three 0.187 y el núcleo; niveles 0-3 y gobernador; render bajo demanda; lienzo opaco con plano y cielo en WebGL; IBL «puresky» con suelo lambertiano; calima única (`uCalima`); tono Neutral a 0,46; capa del plano fuera del posproceso con proxy de profundidad; parámetros deterministas y `senalarListo` | `e6e7ac4`, `26597cc`, `fe8ba13`, `ec24b13`; núcleo `entorno:false` en `33e08ff` |
| 2 · Materiales y agua | `js/maqueta-materiales.js` (biseles solo en aristas exteriores, revoco, porcelánico, travertino, gresite con barniz, vidrio con interiores trazados, tapas de sección con `gl_FragDepth`) y `js/maqueta-agua.js` (agua trazada del vaso, cáusticas analíticas, Beer-Lambert, Fresnel, `Reflector` solo en escritorio de nivel 3). Corrige el IBL, que estaba del revés (`flipY`) | `cc09360`, `34c816f`, `b3d97fe`, `6352303` (más la instantánea `7d2eb9c`) |
| 3 · Coreografía | Tabla única `AQF.FASES` (`js/main.js:234-247`); plano ploteado con plumilla y paso de cenital a perspectiva; secuencia de obra completa (`js/maqueta-obra.js`); cámara por fase (`PLANOS`); 9 fichas con `SHOTS` (`js/maqueta-fichas.js`) | `53efb80`, `d3020ed`, `7118660`, `3456a12`, `d27845f`; el rebote del gunitado (`757745c`) entró con la instantánea `b6d0003` |
| 4 · Paisaje, atrezo, respaldo y revisión | `js/maqueta-paisaje.js` (olivar en dos niveles de detalle, cipreses, matas, lavanda, buganvilla, viento); césped con pelo; sol en time-lapse; PCSS en escritorio y PCF 1024 en móvil; `js/maqueta-atrezo.js` (tumbonas, escalera trazada bajo el agua); palés de ladrillo; respaldo sin WebGL; velo y halo en el inicio estático; anillo de foco rehecho; revisión final | `f231163`, `e73bfc5`, `f8e3999`, `9e99f0c`, `7169a85`, `df0b38f`, `82508b5`, `0c49d99`; instantáneas `902aad0` (con un error de sombreador, corregido en `9e99f0c`) y `6408ded` |

Las instantáneas del coordinador (`7d2eb9c`, `b6d0003`, `902aad0`, `6408ded`) guardan trabajo a medias: no
hagas capturas ni comparaciones sobre ellas.

## 3. Verificación

### Hecha al cerrar la etapa 4 (diario, líneas 110-126; WebGL por software)

- **Enlaces:** `tools/linkcheck.mjs` da 200 en los 12 recursos del mismo origen. Las imágenes del respaldo, los
  atlas y la corteza se comprobaron aparte (200). Fuera hay 3 falsos positivos de siempre: las raíces de
  `fonts.googleapis.com` y `fonts.gstatic.com` de los `preconnect` y `cdn.jsdelivr.net/npm/`, que sale de un
  comentario del importmap.
- **Consola y red:** 0 errores, 0 excepciones, 0 peticiones fallidas y 0 respuestas HTTP de error en las 60
  cargas (46 informes).
- **Contratos uno a uno** (`eval/contratos.js`, en 3D, con movimiento reducido y sin WebGL, a 1440 y 390): todo
  lo de «Lo que no se puede romper». Sin WebGL falta «18,00 m», igual que en la v1, porque el alzado SVG solo
  acota el frente.
- **Simulador y Gantt** (`eval/sim.js` contra el 8001): idénticos a la v1. Son 106 estados; en este relevo,
  `qa/comparar-sim.py` sobre aquellos informes da 621 valores iguales y 0 distintos.
- **Teclado** (`eval/teclado2.js`): el foco entra en la ficha y vuelve al punto al cerrarla con
  `requestClose()` o con el botón; «Siguiente» no saca el foco del diálogo. Sin WebGL, el foco vuelve a la
  lista.
- **Anillo de foco de los puntos:** rehecho. Ahora es amarillo entre dos bandas azules, con 9,6:1 a cada lado y
  8:1 o más sobre fondo claro. Se comprobó con `eval/foco2.js`, porque el foco por código no activa
  `:focus-visible`.
- **Contraste del texto sobre la maqueta** (estático y terminado; color CSS del texto contra el fondo a 2-4 px;
  mediana y, entre paréntesis, percentil 5):

  | Ancho | Título | Entradilla | Cifras | Rótulos de las cifras | Pista |
  |---|---|---|---|---|---|
  | 1440 | 11,7 (10,4) | 10,8 (9,0) | 9,4 | 10,0 (8,0) | 9,3 (7,8) |
  | 390, con la franja de calima | 13,4 (12,1) | 13,4 (12,0) | 12,0 (10,7) | 11,3 (10,2) | — |

  Sin la franja, los rótulos de las cifras a 390 bajaban a 5,6 de mediana y 2,8 en el percentil 1. Con el
  color del trazo medido en la captura, la letra pequeña da 4,9 y 6,8 de mediana a 1440.
- **Sin WebGL** (`nivel=0`): la foto de la casa con su rótulo, `senalarListo` con
  `{ respaldo: true, motivo: 'nivel 0' }` y nada del 3D descargado.
- **Movimiento reducido:** fotograma fijo de la casa terminada (nivel 1, `t: 1`).
- **`file://`:** alzado SVG.
- **Fichas y obra:** las 9 fichas a 1440, y baño y piscina a 390; seis momentos de la obra; terminado en los
  niveles 1, 2 y 3.
- **Objetivos táctiles:** todo lo de la maqueta mide 44 px o más. Por debajo, igual que en la v1, quedan la
  «lista de zonas» (21 px), el teléfono y el correo del contacto (26-28 px) y 4 casillas de 24 px con su
  etiqueta.

### Comprobado en este relevo

- **Parámetros de URL:** con grep, en el código (§7).
- **Scripts de `tools/verificacion/p3/`:**
  - sintaxis, con `comprobar.sh`;
  - lotes de `qa/` y `capturas/`, en un ensayo con `node` y `flock` falsos (orden, cola, reintentos, `FALTA`,
    salto de lo hecho y comparación final);
  - `genplan.mjs`, generando los 9 planes;
  - `comparar-sim.py`, sobre los informes reales de la etapa 4;
  - `pw/comun.js`, que carga Playwright.
  - No se ha lanzado ningún Chrome.
- **La página animada es más alta que la v1.** Lo dicen los `report.json` de las capturas de página entera, y
  se ve en el diff del CSS (§4, observación 1):

  | Alto de la página | v1 | Ahora |
  |---|---|---|
  | 1440 | 20315 px | 21935 px (+1620) |
  | 390 | 29497 px | 30595 px (+1098) |
  | Con movimiento reducido (1440 / 390) | 18002 / 26406 | 18002 / 26406 |

### Lo que NO se ha podido verificar (diario, línea 126)

- **Fluidez de verdad.** SwiftShader da 1-2 fps. Hay que medir 60 fps en escritorio y 30 en móvil en el PC del
  usuario con `--gpu` y en un móvil medio, y ver al gobernador recortar con fotogramas reales.
- **Compilación y memoria en móvil.** El nivel 3 compila unos 105 programas. Falta medir cuánto tarda en un
  móvil y comprobar la memoria de GPU y la pérdida de contexto en iOS Safari.
- **Precisión `mediump`** de algunas GPU móviles: el agua trazada y las PCSS están escritas para `highp`.
- **Pantallas HDR o P3.**
- **El tacto real:** arrastrar para girar y pulsar los puntos.
- **Lectores de pantalla** (VoiceOver, NVDA) con el diálogo.
- **Teclas de verdad.** `qa-shot` no las manda; `pw/contratos.js` sí, pero está sin probar.
- **Una red móvil real:** aquí todo es localhost.
- **Un iPhone de verdad** (§4, observación 2).

## 4. Hallazgos de la ronda 1

> **9 de diciembre de 2026 · revisión parada a petición del usuario y publicada tal como está.**
>
> - **Ronda 1.** Revisión visual (20 hallazgos: 3 graves, 10 medios y 7 leves) y técnica (10: 3 medios y 7 leves). Corrección 1 (`a247406`, `c1791de`, `9b94642` y `68e6402`): 16 arreglados, 9 descartados y 9 pendientes (en el diario).
> - **Ronda 2.** Revisión visual (20: 3 graves, 10 medios y 7 leves) y técnica (11: 4 medios y 7 leves). La corrección 2 iba por la mitad cuando el usuario pidió dejar la 3 como estaba y publicarla, «incluidos los fallos», para dedicar todo el esfuerzo a la 5. Quedaron hechos los commits (a) a (i) y el diario, de `254e915` a `f99e495`: puntales, plumilla, cielo del plano final, maquinaria y figura de escala, gunita y ferralla, llenado, montón y sección del terreno, planta de arquitecto, time-lapse de los botones Plano y Terminado, móvil y tableta en vertical, interiores, detalles de obra y los avisos al restaurar el contexto.
> - **Sin hacer de la ronda 2** (ningún commit los cita): póster del inicio con red lenta, contraste de los rótulos con movimiento reducido, portada quieta a partir de unos 4 s, puntos de las fichas que tapan la casa en el final, render en reposo, gobernador cuando el cuello es la CPU, cotas fantasma al entrar en la excavación, documentación del relevo desfasada y las dos decisiones abiertas (tramo de obra largo y agua que no responde al toque).
> - **Sin guardar al parar:** tres ajustes de rendimiento sin probar (no pintar el fondo que queda debajo del lienzo opaco, el aro de los puntos sin dos `box-shadow` y el calentamiento sin recorte por encuadre). Están en `docs/relevo/p3-sin-guardar-al-parar.patch` y no entran ni en la rama ni en lo publicado.
> - **Publicada** en `main` (GitHub Pages) el 9 de diciembre, en `3ff4b8e`, con el estado de la rama en `d901570`.

> **8 de diciembre de 2026 · arreglado en el núcleo común** (`assets/3d/nucleo3d.js`). (1) Los iPhone y iPad ya no bajan al nivel 1: `detectarCalidad()` no usa los núcleos ni la memoria que da WebKit (los recorta a 4 o menos) y los deja en el nivel 2 de partida; si no llegan, baja el gobernador. Probado con `tools/verificacion/p1/pw/extra.mjs iphone` en las tres: nivel 2 con 4, 6 y 8 núcleos. (2) Al restaurar el contexto WebGL, el núcleo rehace en su sitio el PMREM de cada cielo de `cargarCielo()` y avisa a quien se apunte con `alRecuperarContexto(renderer, fn)`. Con `tools/verificacion/nucleo/contexto.mjs` (SwiftShader, 1440, `?calidad=alta`): la 1, luma 104,5 → 104,5 y con el reflejo del cielo (antes −20,5 %); la 3, imagen igual y de unos 40 avisos `INVALID_OPERATION` a 3; la 5 en tiempo real, +0,4 % (antes −13,2 %), y con el reloj fijo vuelve a pintar en 1,3 s con la misma luma (antes no repintaba en 60 s: +48,7 %). (3) La guarda de NaN e Inf del tono y del bloom mira los bits del float (`floatBitsToUint`): con D3D/ANGLE (Chrome en Windows) `isnan()` se podía optimizar y no hacía nada (aviso X3577 al compilar). En la 3, `js/maqueta.js` rehace su PMREM en el mismo render target (`pmremDe(datos, destino)`) en vez de crear otro y liberar el del contexto perdido. Las observaciones 2 y 3 están, pues, hechas.

**No terminó ninguna revisión.** La técnica y la visual de la P3 corrieron de 17:33 a 17:45 UTC y las cortó el
límite de uso de 5 horas. No dejaron hallazgos escritos y no hubo ronda de corrección. Lo que sigue es lo que
llegaron a hacer.

**Revisión técnica: lo que midió (con salida).**

- **Licencias, limpio.** El grep de Shadertoy, de los hashes prohibidos (los de seno y el de `p += dot`),
  GSAP, ez-tree, Lenis y BY-NC no da nada en el código de la P3. Los hashes son lowbias32: `aqfHash` en
  `maqueta-materiales.js:420-431`, `maqueta-paisaje.js:29-64` y `maqueta.js:143`. La cáustica de Shadertoy de la
  v1 ya no está.
- **Licencias de `vendor/`:** están las tres de `versiones.json`.
- **Recursos de la P3 en `assets/3d/recursos.json`:** todos CC0, con su prueba. La salida se cortó a mitad de
  lista. En este relevo se ha comprobado que los 19 recursos que carga la P3 están en `recursos.json` (todos
  CC0), en `CREDITOS.md` y en disco: 3 HDRI (`HORAS`, `js/maqueta.js:100`), 11 juegos de texturas
  (`cargarTexturas`, `js/maqueta-materiales.js:773`), la corteza del olivo y 4 atlas (hojas de olivo, ramas de
  ciprés, hojas de buganvilla y briznas de césped; `js/maqueta-paisaje.js:891`).
- **`linkcheck`:** con HTTP/1.0 se caía con `assert(!this.paused)` (Node 22). Ya está arreglado en `0f3edcb`.
  Con HTTP/1.1 da `rc=0`, con los 3 falsos positivos.
- **Imágenes del respaldo:** las seis dan 200. 1600 × 900: 169 KB en JPG y 119 KB en WebP. 800 × 450: 56 y
  35 KB. 780 × 1688: 97 y 51 KB.
- **QA de la página sin parámetros** (`--shots=8`): `ISSUES: none`. Carga en 614 ms a 1440 y 213 ms a 390. Hay
  un objetivo táctil de menos de 24 px en cada ancho, el mismo de la v1 («lista de zonas»).
- **Sin ejecutar:**
  - la página con movimiento reducido, que no acabó;
  - `pw/comun.js`, `pw/red.js` y `pw/contratos.js`, que están copiados en `tools/verificacion/p3/pw/`.

**Revisión visual:** no midió ni escribió nada. Su lote esperó el cerrojo de Chrome y sacó 0 capturas. Solo
miró capturas: de la v1 (dos tomas a 1440 y tres `mapa-p3-*` de `docs/analisis-3d/capturas/`), la primera
toma de la página a 1440 y 390, el respaldo, y dos hojas de contactos que montó ella misma (la página y la v1
a 1440). Abrió además, por error, una captura de la P5.

**Observaciones de este relevo.** No las ha confirmado ningún revisor; la gravedad es una estimación.

| Nº | Gravedad | Qué | Dónde | Estado |
|---|---|---|---|---|
| 1 | Media | **Tramo de obra más largo sin documentar.** `.step--obra` pasa a `280svh` en escritorio (en la v1 no tenía altura propia) y de `190svh` a `320svh` en móvil. La página animada crece 1620 px a 1440 y 1098 a 390. Es a propósito: lo dicen los comentarios del CSS y de `tramos()`, para que las 12 fases tengan su plano. Pero el diario no lo recoge y choca con «alturas .step--obra 190svh / .step--fin 150svh» de «Lo que no se puede romper» del análisis (línea 144) | `css/styles.css:319-320` y `:1031-1032`; `js/main.js:341-364` (`tramos()`); llegó en `53efb80` | Medido (alturas). Falta decidir si es aceptable: el usuario o una revisión, viendo si el scroll de la obra se hace largo |
| 2 | Media (del núcleo) | **iPhone en el nivel 1.** `detectarCalidad()` baja un nivel a los móviles con `hardwareConcurrency` ≤ 4, y WebKit da 4: en la P3 un iPhone vería el nivel 1 (sin posproceso, HDR 512) en vez del 2. Es el hallazgo 1 de la P1 | `assets/3d/nucleo3d.js:95` y `:100`; la P3 lo llama en `js/maqueta.js:83` | Sin comprobar en la P3 ni en un iPhone. El arreglo va en el núcleo y afecta a las tres. **Arreglado el 8 de diciembre:** nivel 2 con 4, 6 y 8 núcleos |
| 3 | Leve (del núcleo) | **Contexto WebGL restaurado.** En la P1 se pierde el reflejo del cielo por la caché del PMREM del núcleo (`nucleo3d.js:338`, hallazgo 2 de la P1). La P3 no usa ese PMREM (`entorno: false`) y al restaurar rehace el suyo desde la copia en CPU | `js/maqueta.js:1727-1741` | **Probado en este relevo y bien** (SwiftShader, 1440, `?calidad=alta&t=8&modo=terminado`, `tools/verificacion/nucleo/contexto.mjs`): mientras falta el contexto se ve el respaldo; al restaurar vuelve a pintar (512 llamadas en 11,5-12,2 s) y la captura sale igual que antes (luma 143,5 → 143,5), sin errores en la consola. Sí deja unos 40 avisos «WebGL: INVALID_OPERATION: delete: object does not belong to this context» (al liberar objetos del contexto perdido): no cambian la imagen, pero llenan la consola. Leve; se puede mirar junto con el arreglo del núcleo. **8 de diciembre:** rehace el PMREM en el mismo destino; quedan 3 avisos |
| 4 | Leve | **El agua no responde al toque.** §4 del traspaso pide «oleaje fino que responde a la interacción». En la P3 el puntero solo gira la cámara y la lámina son nueve ondas deterministas. El plan de la P3 (§6) no lo pide | `js/maqueta.js:1699-1714`; `js/maqueta-agua.js:29` | A decidir |
| 5 | Leve (herramientas) | Los 3 falsos positivos de `linkcheck`; `captura.sh` sale sin avisar a los 420 s; `qa-shot` no manda teclas de verdad | `tools/linkcheck.mjs`, `tools/nube/captura.sh:7`, `tools/qa-shot.mjs` | Abiertos (§6) |

El hallazgo 12 de la P1 (`ruido-azul-64.png` sin crédito) no afecta a la P3: no la carga.

## 5. Pendiente, por prioridad

Junta el «Pendiente» del diario (líneas 271-280), lo del plan del traspaso (§6 · Propuesta 3) que no se hizo y
las observaciones del §4. Las rutas cortas (`capturas/`, `qa/`, `eval/`, `visual/`, `pw/`) son de
`tools/verificacion/p3/`, y `S=/tmp/aqf-bloc/p03`, como en su `LEEME.md`.

**Prioridad alta**

1. **Medir la fluidez con GPU real** (60 fps en escritorio y 30 o más en móvil).
   - **Dónde:** si hay tirones, las palancas, de menos a más visibles, son:
     - `pelo` (pasos del césped), `js/maqueta.js:372`: 10 → 6;
     - `radioOlivar`, `js/maqueta-paisaje.js:720`: 88 → 64;
     - PCSS → PCF (`conPCSS`), `js/maqueta.js:127`.

     Las tres son constantes, no parámetros de URL. El gobernador ya baja DPR y posproceso.
   - **Cómo:** en el PC del usuario, `node tools/qa-shot.mjs "http://localhost:8000/03-del-plano-a-tu-casa/?limpio" /tmp/qa/p3gpu --widths=1440 --gpu --fps=4000`.
     Después, `?debug` y el gobernador en la consola (`Maqueta 3D · gobernador`). En el móvil, a ojo, con
     `?debug`.
2. **Revisión adversarial completa (técnica y visual).**
   - **Dónde:** `tools/relevo/mejora-propuesta.js` con `{"id":"p3","desde":4}` (ver `tools/relevo/LEEME.md`),
     o a mano.
   - **Cómo:**
     - `tools/verificacion/p3/qa/revision-final.sh` repite la revisión de la etapa 4;
     - `visual/run.sh A B …` son los planes de la revisión visual;
     - `pw/contratos.js`, el teclado de verdad.
3. **Decidir el tramo de obra largo** (§4, observación 1).
   - **Dónde:** `css/styles.css:320` y `:1032`. Si se vuelve a `190svh` en móvil, hay que revisar los tramos
     de `tramos()` (`js/main.js:345-364`) y la rama móvil de `irT()` en `tools/verificacion/p3/visual/genplan.mjs`.
   - **Cómo:** `qa-shot` sin parámetros a 1440 y 390 (`scrollHeight` en `report.json`) y recorrer la obra con
     `?debug` y el scroll. Si se queda así, anotarlo en «Decisiones» del diario.
4. **iPhone** (§4, observación 2).
   - **Dónde:** `assets/3d/nucleo3d.js:100`. Es compartido: hay que coordinarlo con la P1 y la P5.
   - **Cómo:** en un iPhone real, `?debug` y `AQF3D.estado` o el aviso de «listo» (nivel y motivos).

**Prioridad media**

5. **Simulador y Gantt enganchados a la maqueta** (plan, prioridad 2, punto 12: sin hacer, comprobado con grep).
   - **Qué:**
     - que `calcular()` emita `aqf:sim`;
     - un botón «Ver en la maqueta» que lleve del tipo de obra a su ficha;
     - un mini-Gantt de 12 marcas en el HUD;
     - las barras del Gantt movidas por el scroll (sin GSAP ni ScrollTrigger, descartados por licencia: con la
       `Linea` del núcleo o un `IntersectionObserver`);
     - «fotos de seguimiento» renderizadas en cada hito y rotuladas «Ilustración».
   - **Dónde:**
     - `js/main.js:699` (`calcular()`) y `:868` (`AQF.sim`);
     - el Gantt en `js/main.js:875-919` e `index.html:774`;
     - el HUD en `index.html:225-235`.
   - **Cómo:** tras el cambio, `eval/sim.js` en el 8000 y el 8001 y `qa/comparar-sim.py`. Los precios no
     pueden cambiar: solo `PRECIOS` y `textoPrecio`. Después, `eval/contratos.js`.
6. **Fotograma de lujo en reposo y profundidad de campo** (diario, línea 276; plan, puntos 8 y P3).
   - **Qué:** más muestras de sombra y AO cuando la cámara para, y una profundidad de campo sutil en escritorio.
   - **Dónde:** el bucle bajo demanda de `js/maqueta.js` (`pedir()` y `cuadro()`, líneas 1642-1680; `moviendo`
     y `animado` se calculan en 1503-1507) y el posproceso del núcleo.
   - **Cómo:** con GPU, comparando capturas en reposo, con y sin.
7. **Contexto perdido y restaurado** (§4, observación 3): **hecho en este relevo, sale bien.** Solo hay que
   repetirlo si se toca `js/maqueta.js:1727-1741` o el núcleo:
   `flock -w 3600 /tmp/aqf-chrome.lock timeout 900 node tools/verificacion/nucleo/contexto.mjs "http://127.0.0.1:8000/03-del-plano-a-tu-casa/?calidad=alta&t=8&modo=terminado&limpio" "#maqueta" > p3.json`
   (`cambioLuma` 0, `restaurar.dibujos` > 0, `errores` vacío; ver `tools/verificacion/nucleo/LEEME.md`). Queda
   un detalle leve: los ~40 avisos `INVALID_OPERATION` de `avisos` (observación 3).
8. **Agua que responda al toque** (§4, observación 4). Primero, decidir si se quiere. Si sí: un impulso en el
   punto de la lámina que toca el puntero, sin quitarle el giro a la cámara.

**Prioridad baja (pulido; del diario)**

9. **La casa terminada de lejos, con luz de tarde, queda algo plana.**
   - **Dónde:** `factorSol`, `js/maqueta.js:113` (también por URL: `?sol=`).
   - **Cómo:** `capturas/lote.sh $S/sol 1440 "s19=t=8&etapa=1" "s22=t=8&etapa=1&sol=2.2"`.
10. **El chorro del llenado es discreto desde la cámara de su fase.**
    - **Dónde:** `PLANOS.llenado`, `js/maqueta.js:1225`, y el chorro en `js/maqueta-obra.js:468`.
    - **Cómo:** `etapa=0.84`.
11. **Las carpinterías no tienen bisel.**
    - **Dónde:** la tabla `RADIO` de `js/maqueta.js:385` no incluye `ventana` ni `perfil` (radio 0).
    - **Cómo:** `modo=terminado&vista=-4,1.7,7.5,-6,1.6,0.5` (el porche de cerca).
12. **La ficha Piscina queda velada a contraluz.** Es buscado: manda el destello del agua.
    - **Dónde:** si se quiere más nítida, `niebla` en `SHOTS.piscina`, `js/maqueta-fichas.js:244`.
    - **Cómo:** `capturas/fichas.sh $S/fichas 1440 piscina`.
13. **Opcionales del plan no hechos.**
    - TAA o pathtracer en reposo, render con Blender para el respaldo y Lenis.
    - Figuras de escala blancas.
    - Lo que se descartó a propósito, con su motivo en «Decisiones» del diario (líneas 128-169): KTX2,
      `LineSegments2`, GSAP (por licencia), ez-tree (por licencia), sombrilla, balizas y valla de obra.

**Entrega** (tarea 5, común): capturas del índice `assets/capturas/03-escritorio.jpg` y `03-movil.jpg`, que
siguen siendo de la v1; pares de antes y después; peso, y PR. Todo está en `docs/relevo/estado-entrega.md`, que
tiene la receta de la P3.

## 6. Peticiones al coordinador que siguen abiertas

- **Capturas del índice de la P3 con la etapa 4.** Se pidieron con `?limpio`, la casa terminada y una de
  obra, p. ej. `etapa=0.45` con los palés. Están en el paso 3 de `estado-entrega.md`.
- **`qa-shot.mjs` con teclas de verdad.** Algo como `--teclas=Tab,Tab,Enter,Escape` con
  `Input.dispatchKeyEvent`, para probar Escape en el `<dialog>` y ver el anillo de `:focus-visible`.
- **`tools/nube/captura.sh`.** Con `flock -w 420` sale sin decir nada si no consigue el cerrojo: debería dar
  un mensaje de error y esperar más. Mientras tanto, usa `tools/verificacion/p3/qa/comun.sh`.
- **`tools/linkcheck.mjs`.** Debería saltarse los `preconnect` y la base de jsDelivr (3 falsos positivos).
- **El nivel de los iPhone en el núcleo** (§4, observación 2). Compartido con la P1.
- **Cerradas:**
  - `entorno:false` en `cargarCielo` (`33e08ff`).
  - `linkcheck` con HTTP/1.0 (`0f3edcb`).
  - El aviso de `902aad0`: corregido en `9e99f0c`. Las capturas del índice siguen siendo de la v1, así que
    ninguna se hizo entre esos dos commits.

## 7. Cómo capturar cada estado

**Base.** Desde la raíz del repo, en cola con el cerrojo de Chrome. La captura buena es `<ancho>-eval.jpg`.

```bash
cd /home/user/aquareforma-propuestas
tools/nube/captura.sh "http://127.0.0.1:8000/03-del-plano-a-tu-casa/?limpio&calidad=alta&t=8&<estado>" /tmp/aqf-bloc/p03/<nombre> \
  --widths=1440,390 --no-scroll --wait=1500 --eval-file=tools/nube/esperar-3d.js
```

O, más corto, `tools/verificacion/p3/capturas/cap.sh <nombre> "calidad=alta&t=8&<estado>" 1440,390`.

- Sin `calidad=alta`, SwiftShader se queda en el nivel 1, con el motivo «WebGL por software».
- `t=8` congela el reloj con la entrada ya acabada y el agua quieta; además bloquea el gobernador.
- Si `captura.sh` no consigue el cerrojo en 420 s, sale sin avisar: mira que exista `report.json`.

**Parámetros y dónde se leen** (comprobado con grep en `03-del-plano-a-tu-casa/`, `assets/3d/nucleo3d.js` y
`assets/propuesta-nav.js`):

| Parámetro | Valores | Qué hace | Dónde |
|---|---|---|---|
| `limpio` | — | Oculta el selector de propuestas | `assets/propuesta-nav.js:15` |
| `etapa` | 0..1 | Lleva el scroll al punto de esa `t` de la obra. Por encima de 0,035, sin la entrada | `js/main.js:262`, `:267` |
| `modo` | `plano`, `terminado` | Como `etapa=0` o `etapa=1`. `terminado` sin `etapa`, como el botón | `js/main.js:264`, `:267` |
| `ficha` | `cocina`, `bano`, `suelos`, `fachada`, `terraza`, `instalaciones`, `pladur`, `piscina`, `jardin` | Abre esa ficha al cargar, con la casa terminada | `js/main.js:524-525` |
| `t` | segundos | Reloj fijo (`tiempoFijo`); `congelado` bloquea el gobernador | `assets/3d/nucleo3d.js:63-65`, `:123`; `js/maqueta.js:1239`, `:1254`, `:1299`, `:1507` |
| `congelar` | — | Congela sin fijar `t` (la entrada, acabada) | `nucleo3d.js:65`; `js/maqueta.js:1254` |
| `calidad` | `baja`, `media`, `alta`, `ultra` | Fuerza el nivel 1, 2, 3 o 3 | `nucleo3d.js:67`, `:104`; `js/maqueta.js:68` |
| `nivel` | 0..3 | Fuerza el nivel; con 0, el respaldo sin WebGL | `nucleo3d.js:67`, `:104`; `js/maqueta.js:67`, `:72` |
| `hora` | `dia`, `tarde`, `anochecer` | Cielo HDRI y exposición | `js/maqueta.js:105` |
| `tono` | `neutral`, `agx` | Mapeo de tonos | `js/maqueta.js:108` |
| `exposicion` | número | Exposición (día 0,46) | `js/maqueta.js:110` |
| `sol` / `ibl` | factor | Sol (1,9) y cielo (1,5) sobre lo medido | `js/maqueta.js:113` / `:114` |
| `vista` | `x,y,z,ox,oy,oz` | Cámara fija en (x, y, z) mirando a (ox, oy, oz) | `js/maqueta.js:117` |
| `debug` | — | Deja `AQF.maqueta3d` (renderer, scene, capa, camera, sun, gob, post, info(), M, lamina, corte, reflejo, paisaje…) | `nucleo3d.js:66`; `js/maqueta.js:1814-1815`; `js/maqueta-paisaje.js:909` |

`pelo` y `radioOlivar` no son parámetros: son constantes (§5, punto 1).

**Estados** (sigue al `<estado>` de la base):

| Estado | URL |
|---|---|
| Plano: ploteo a medias, inclinándose y acabado | `etapa=0&t=1.4` · `etapa=0&t=3` · `modo=plano` |
| Replanteo · excavación · ferralla · gunitado | `etapa=0.07` · `0.13` · `0.2` · `0.27` (la lanza y su chorro no salen con movimiento reducido) |
| Pilares y forjados · cerramientos (palés) · revoco | `etapa=0.355` · `0.465` (palés llegando `0.403`, llenos `0.45`, gastándose `0.49`) · `0.56` |
| Carpintería · solado y jardín · llenado · terminado | `etapa=0.63` · `0.72` · `0.84` · `etapa=1` o `modo=terminado` |
| Fichas | `etapa=1&ficha=<id>` (con `t`, todo salta a su sitio: cámara, corte, capas) |
| Horas, tono y luz | `modo=terminado&hora=tarde` · `hora=anochecer` · `tono=agx` · `sol=2.2` |
| Niveles | `nivel=1` (sin posproceso) · `nivel=2` (el del móvil; a 390) · `nivel=0` (respaldo) |
| Movimiento reducido | `modo=terminado` sin `t`, con `--reduced-motion` |
| Vistas de detalle | piscina de cerca `modo=terminado&vista=6,2.2,13,-2,0,4` · terreno y vaso a ras `vista=-14,3,16,-6,0,6` · escalera `vista=3.4,1.5,7.6,1.2,-0.3,3.9` · pelo del césped `vista=6,1.2,6,9,0,2` · tapas de sección `etapa=0.42&vista=9,9,12,-3,1.5,-2` · porche `vista=-4,1.7,7.5,-6,1.6,0.5` |
| `file://` | `file:///home/user/aquareforma-propuestas/03-del-plano-a-tu-casa/index.html?limpio` (alzado SVG) |
| Coste de un fotograma | cualquiera con `&debug` y `--eval-file=tools/verificacion/p3/eval/coste3.js` |

**Para pedir un fotograma nuevo** desde una evaluación: `document.dispatchEvent(new CustomEvent('aqf:stage'))`.
El `resize` de la ventana no sirve, porque la maqueta mira el lienzo con un `ResizeObserver`.
`aqf:girar` (`detail: ±1`) gira la cámara.

**La v1** (8001) no tiene parámetros de estado: usa `tools/relevo/clic-v1.js`, p. ej.
`?limpio&clic=data-modo=terminado,data-ficha=piscina`. La receta de antes y después está en
`estado-entrega.md`.

## 8. Coste y peso por nivel

Cifras del diario, líneas 229-269. El peso está medido con gzip para el JS; HDR y JPG van tal cual.

**Peso descargado del 3D:**

| Nivel | Etapa 1 | Etapa 2 | Etapa 3 | **Etapa 4 (final)** | Qué cambia entre niveles |
|---|---|---|---|---|---|
| 1 (software, equipos justos) | 0,75 MB | 1,9 MB | 2,7 MB | **≈ 3,1 MB** | three, núcleo y maqueta; HDR 512 (380 KB) y fondo 2k (122 KB); texturas de escritorio |
| 2 (móvil por defecto) | ≈ 1 MB | 2,1 MB | 2,3 MB | **≈ 2,6 MB** | Más postprocessing (116 KB) y N8AO (108 KB). En móvil, de las texturas de obra solo el color y en el paisaje sin la normal de la corteza |
| 3 (escritorio) | ≈ 2,3 MB | 3,4 MB | 4,2 MB | **≈ 4,6 MB** | HDR 1k (1,43 MB) y fondo 4k (355 KB); `Reflector` (1,6 KB) |

- **Presupuesto:** unos 3 MB en móvil y 8-10 MB en escritorio. La v1 bajaba three 0.170, unos 170 KB.
- **JS propio al final** (gzip): `maqueta.js` 42,0 KB, `maqueta-paisaje.js` 19,2, `maqueta-materiales.js` 17,0,
  `maqueta-obra.js` 12,1, `maqueta-fichas.js` 6,4, `maqueta-agua.js` 6,2, `maqueta-atrezo.js` 3,3 y `main.js`
  unos 22.
- **Texturas** (CC0 de 512 px, después del primer fotograma):
  - materiales, 1,12 MB;
  - obra, 0,79 MB en escritorio y 0,19 MB en móvil;
  - paisaje, 0,41 MB en escritorio y 0,25 MB en móvil.
- **Respaldo sin WebGL** (solo sin 3D, con carga diferida): de 35 a 169 KB, una imagen.

**Por fotograma** (`eval/coste3.js`; en SwiftShader valen los recuentos, no los tiempos):

| Caso | Pasadas | Reposo: llamadas / triángulos | Con mapa de sombras | Escena |
|---|---|---|---|---|
| Nivel 3, terminado, 1440 × 900 | 34 | 143 / 270 k | 183 / 305 k | 233 k triángulos, 76 mallas, 3234 instancias, 105 programas, 108 texturas |
| Nivel 3, obra (`etapa=0.45`) | 35 | 54 / 34 k | 64 / 45 k | 22,5 k triángulos, 17 mallas, 84 programas |
| Nivel 2, móvil 390 × 844 | 35 | 140 / 139 k | 180 / 170 k | 110 k triángulos, 76 mallas, 1156 instancias, 106 programas |
| Nivel 1, 1440 × 900 | 4 | 102 / 116 k | 142 / 148 k | 88 k triángulos, 67 mallas, 60 programas |

En el nivel 3, girando la cámara con el reflejo del agua rehecho, salen 215 llamadas y 501 k triángulos.

**Memoria de GPU:**

- **Render targets.** Unos 200 MB a 1440 × 900 con DPR 2. La mitad con DPR 1,5, y unos 30 MB en un móvil de
  390 × 844 con DPR 1,5.
- **Otros:** mapa de sombras de 2048², 16 MB; PMREM, unos 6 MB; texturas, unos 24 MB.

**Avisos de rendimiento:**

- **Lo que pesa es el relleno, no los triángulos:**
  - PCSS: hasta 16 + 24 lecturas por píxel en penumbra, solo en escritorio;
  - el pelo del césped: 10 pasos, de cerca, en el nivel 3;
  - el agua y el vidrio trazados;
  - el posproceso y el DPR.

  El gobernador recorta, del primero al último: DPR 1,5 → sin AO → DPR 1,25 → sombras a la mitad → sin bloom
  → sin cáusticas ni reflejo del agua (`js/maqueta.js:1682-1697`).
- **Posible tirón al entrar por primera vez en cada fase o ficha.** `renderer.compile` no precompila las
  variantes con recorte por material.
- **El olivar no entra en el mapa de sombras:** lleva calcos que siguen al sol. El mapa solo se rehace cuando
  cambia la obra o el sol.

## 9. Archivos clave y trampas

| Ruta | Qué es |
|---|---|
| `03-del-plano-a-tu-casa/index.html` (1288 líneas) | La página. El HUD está en 225-235, el simulador en `#sim` (626) y el Gantt en `#gantt` (774). Carga `../assets/3d/importmap.js`, `js/main.js` y `js/maqueta.js` (`defer`) |
| `js/main.js` (1074) | Página y estado compartido: `AQF.FASES` (234-247), `AQF` (256-258), parámetros de URL (259-267), `tramos()` (341-364), fichas (`abrir` en 494, `?ficha` en 524-525), simulador (`calcular()` en 699, `AQF.sim` en 868) y Gantt (875-919) |
| `js/maqueta.js` (1822) | La maqueta. Niveles y arranque (66-85), parámetros de dirección de arte (97-117), PCSS (123-173), casa de cajas con biseles (186-392), `orientarLuz` (938), entorno y PMREM (962-1020), tramos de obra (1152-1188), `PLANOS` (1214-1227), fichas `SHOTS` y `kF` (1242-1252), sol en time-lapse (`arcoSol` y `solDe`, 1258-1295), `actualizar()` de cada fotograma (1296-1510), bucle bajo demanda (`pedir()` y `cuadro()`, 1642-1680), gobernador (1682-1697), interacción (1699-1721), contexto perdido (1727-1741), `?debug` (1814) |
| `js/maqueta-materiales.js` (787) | Biseles (`aristasExteriores` 40, `cajaBiselada` 74), materiales PBR, césped con pelo (378-442; usa `aqfHash`, del núcleo, en 420-431), vidrio con interiores, tapas |
| `js/maqueta-agua.js` (240) | Agua trazada del vaso: ondas (29), cáusticas, Beer-Lambert, escalera trazada bajo la lámina, `Reflector` |
| `js/maqueta-obra.js` (649) | Secuencia de obra: replanteo, excavación, ferralla, gunitado (291), encofrados, andamio, palés, llenado (468) |
| `js/maqueta-fichas.js` (246) | Cortes, rayos X, despieces y `SHOTS` (236-246) |
| `js/maqueta-paisaje.js` (917) | Olivos y cipreses procedurales, olivar instanciado, matas, lavanda, buganvilla, viento, mipmaps del follaje; densidad por nivel en 720 |
| `js/maqueta-atrezo.js` (140) | Tumbonas, mesita y escalera inoxidable |
| `css/styles.css` (1134) | Incluye `.step--obra` (320 y 1032) y el foco de los puntos (244-256) |
| `img/respaldo-*` | Respaldo sin WebGL. Se regenera con `tools/verificacion/p3/herr/respaldo.sh` |
| `assets/3d/nucleo3d.js` (704) | Compartido: `param` (56), parámetros `t`, `congelar` y `debug` (63-67), `detectarCalidad` (90-114), `Gobernador` (121; `bloqueado` en 123), `Reloj` (162), `cargarCielo` (321), `aqfHash` (579), posproceso. Cambiarlo afecta a la P1 y la P5 |
| `docs/analisis-3d/progreso-03.md` | El diario: léelo entero antes de tocar nada |

**Trampas:**

- **SwiftShader da el nivel 1:** usa `?calidad=alta`. El nivel 2 se ve a 390 con `nivel=2`.
- **`?t` hace más que fijar el reloj:** congela el agua y el viento, salta todos los suavizados y bloquea el
  gobernador. Para ver el reposo real, la entrada o el gobernador, quítalo.
- **`?etapa` mayor que 0,035 salta la entrada del plano.** Con movimiento reducido tampoco hay entrada.
- **`AQF.maqueta3d` solo existe con `?debug`.**
- **Teclado y foco:**
  - un `KeyboardEvent` sintético no cierra un `<dialog>`: usa `dlg.requestClose()`;
  - el foco por código no activa `:focus-visible`: copia sus reglas a una clase, como hace `eval/foco2.js`.
- **Para un fotograma nuevo**, `aqf:stage`, no `resize`.
- **`captura.sh`** sale sin avisar tras 420 s sin cerrojo. Comprueba `report.json` o usa `qa/comun.sh`. Una
  captura de Chrome cada vez: no lances dos lotes a la vez.
- **PMREM hecho a mano:** con una `DataTexture` necesita `flipY: true`, o el entorno sale del revés (le pasó a
  la P3 en la etapa 1).
- **Instantáneas del coordinador** (`7d2eb9c`, `b6d0003`, `902aad0`, `6408ded`): llevan código a medias. No las
  uses como referencia.
- **`file://`** enseña el alzado SVG: el 3D necesita servidor.
- **La v1 no tiene parámetros de estado:** `tools/relevo/clic-v1.js`. La v1 carga three de jsDelivr: sin red
  completa, su 3D no sale.
- **Datos de contacto:** las salidas de `eval/sim.js` y `eval/pequenos.js` llevan el correo y el teléfono de la
  página. No los copies en documentos ni en el PR.
- **El diario remite a capturas que ya no existen:** la línea 112 cita las de la revisión final en
  `/tmp/aqf-bloc/p03/final4`, una carpeta temporal que se perdió con el contenedor. Rehazlas con
  `tools/verificacion/p3/qa/revision-final.sh`, que deja la salida en esa misma carpeta.
- **Convivencia con otros agentes:** no pises archivos ajenos en carpetas compartidas de `/tmp`. En la ronda 1,
  un revisor sobrescribió el lote de otro.
- **Licencias:**
  - sin GSAP, ez-tree, Lenis ni código de Shadertoy;
  - ningún hash con `sin` (solo lowbias32, del núcleo);
  - recursos solo CC0, con su ficha en `assets/3d/recursos.json` y `CREDITOS.md`.
