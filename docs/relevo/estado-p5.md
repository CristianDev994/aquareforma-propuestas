# Relevo · Propuesta 5 «Tu primer chapuzón» (`05-tu-primer-chapuzon/`)

> **10 de diciembre de 2026 · ronda 6.** Tras las cinco rondas, a petición del usuario («Publica lo que tengamos por ahora»), la 5 se publicó en `main` (`0ad1d53`): eso es lo que enseña la web. Después, también a petición suya («Continúa mejorando al máximo la propuesta 5. Necesitamos máximo rendimiento y sin ningún bug visual»), se hizo una sexta ronda de corrección, en la nube y sin GPU, en la rama `claude/brave-brown-8mrciw` (sale de `mejora-3d` con `main` fusionada): `db17070`, `cd12e27` y el diario (`67a2137`), una segunda tanda (`f37edd7`) y una tercera (`5a7da3f`). **La ronda 6 se publicó en `main` el 10 de diciembre (`fa2fb37`)**, a petición del usuario, con el núcleo común y la captura del móvil del índice; no está en `mejora-3d`. No la ha mirado un revisor independiente ni se ha medido con la GPU. Qué se hizo, en el §2 y en el diario («Ronda 6 de corrección»); cómo se comprobó, en el §3. La nota siguiente es la del cierre de la ronda 5 y queda como historia (lo de `d85de87` ya no vale: `main` está en `0ad1d53`).
>
> **10 de diciembre de 2026 · estado final.** La propuesta 5 ha terminado sus cinco rondas de revisión adversarial (visual y técnica) y corrección, del 9 al 10 de diciembre (la última se guardó en `7ceeab9`). Su entrega está hecha en `mejora-3d`: licencias y créditos, antes y después, índice, README, peso y este relevo. Solo falta el PR de `mejora-3d` a `main`, que está a punto de abrirse y no se fusiona sin el visto bueno del usuario. En `main`, y por tanto en la web, sigue la 5 del 9 de diciembre (`d85de87`, con la rama en `676f9e3`), sin ninguna de las cinco rondas. **No hay sexta revisión:** lo corregido en la ronda 5 no lo ha mirado un revisor independiente. Lo que queda está en el §5 y lo que no se ha podido verificar, en el §3.

Para un agente que llega sin contexto. Rama `mejora-3d`. Lee antes `CLAUDE.md`, `docs/traspaso-3d.md` (§6 «Propuesta 5» y la entrada del 10 de diciembre en el §10) y el diario `docs/analisis-3d/progreso-05.md`, que tiene el detalle de todo lo que aquí se resume; si algo choca, manda el diario. Los scripts de verificación están en `tools/verificacion/p5/` (ver su `LEEME.md`). La versión anterior de este anexo, la de la ronda 1 cortada (7 al 9 de diciembre), se ve con `git show 573d7e7:docs/relevo/estado-p5.md`.

## 1. Resumen

- **Antes (v1):** three r170 por CDN en un solo script, luz hemisférica sin reflejos, agua como un tinte con
  alfa, obra «pintada» que aparecía escalando, vegetación de juguete, chapuzón final flojo y sin posproceso.
- **Ahora:** 30 módulos ES con three 0.187 local.
  - **Cielo y agua:** cielo físico de verano (Preetham) en las horas de sol y noche procedural, con el sol
    medido y su mezclador de entorno. Agua física (refracción contra el vaso, Fresnel, reflejo plano, absorción
    del agua limpia, ondas en la GPU y cáusticas por malla) sobre gresite PBR en placas de 30 × 30.
  - **Portada:** plano a la altura de los ojos, con una grúa de entrada de 3 s y el flotador que cae al agua.
  - **Obra:** 8 fases ligadas al scroll, con rebobinado: replanteo con estacas y cordel, miniexcavadora con su
    talud y su montón, doble parrilla de ferralla, gunita, impermeabilización, gresite en ola, coronación,
    caseta y llenado.
  - **Chapuzón final:** a ras de agua, con corona, gotas y cámara lenta.
  - **Configurador vivo:** vistas con viajes en arco, ola de teselas, chapoteo, desbordante con su lámina y
    noche con focos LED calculados en el sombreador.
  - **Entorno:** jardín, finca, casa con teja árabe, pinares, sierras con laderas y mar abierto.
  - **Pósters y niveles:** pósters pintados por el propio motor, con movimiento y «quietos» para quien pide
    menos movimiento. Niveles 0-3 con gobernador, reposo a 30 fps y escena dormida sin actividad.
- **Estado:**
  - Las 4 etapas del plan se cerraron el 7 de diciembre (`c79aa2d`) y las cinco rondas, el 9 y el 10 (§2).
  - Medido con la GPU del PC (§8): 1,7-3,2 ms por fotograma (mediana) a 1440 y 0,7-1,2 ms a 390.
  - Nada probado en un teléfono de verdad.
  - Entrega hecha el 10 de diciembre (`docs/relevo/estado-entrega.md` §1).
  - Ronda 6 (10 de diciembre), en la nube y sin GPU, en la rama `claude/brave-brown-8mrciw`; publicada en `main` el 10 de diciembre (`fa2fb37`) (§2 y §3).

## 2. Hecho por etapa y por ronda

Detalle, decisiones y créditos de código en `progreso-05.md` («Hecho por etapa», «Ronda N de corrección»,
«Decisiones», «Créditos de código»). `git log --oneline v1-entregada..mejora-3d -- 05-tu-primer-chapuzon` da
los 60 commits de la carpeta.

| Etapa | Qué | Commits |
|---|---|---|
| 1 · Base | Módulos ES, three 0.187 por el mapa común, arranque diferido, niveles 0-3 y gobernador, cielo HDR por horas con mezclador de IBL, sol con azimut medido (`?azimut`), posproceso del núcleo, parámetros deterministas y rótulo «Recreación 3D ilustrativa» | 9aa9e24, 26baa16, b5b45ed, aca44c9, d2f1d2f |
| 2 · Agua y materiales | Lámina con óptica trazada, ondas en la GPU con impulsos, cáusticas de malla en suelo y paredes, gresite PBR con junta y texturas CC0 | e0d1ed5, 44f314e (**e0d1ed5 solo deja el nivel 1 en blanco**: lo arregla 44f314e) |
| 3 · Coreografía | Obra realista ligada al scroll con rebobinado, cámara por fase (Hermite/Catmull-Rom), chapuzón en la GPU, configurador vivo y noche con 3 `SpotLight` con cookie de cáusticas | 17aea16, 2c30d8b, 4e279ec, bf34055 (diario) |
| 4 · Acabado | Primer intento: césped con briznas, palmera, follaje de geometría, tumbonas, sombrilla, mar de Gerstner, campo tierra adentro, casa y pósters. Segundo: atrezo CC0 (GLB con Meshopt), la finca (cipreses, pinos, olivos, monte bajo, buganvillas), gotas como lentes, coste recortado, `aqf:escena-lista` restaurado, pósters regenerados, un `InstancedMesh` por pino y foco visible en los botones sobre el 3D | 7ab27b5, 4662887, c2ceaff, eb9fbcb · 567b722 (diario), 929d524, 1a7ef91, 7fc6dc2, c272833, 8de1655, d5ca7cc, c79aa2d (diario) |

Cada ronda tuvo una revisión visual y otra técnica, adversariales e independientes, y una corrección, con el encargo del usuario de «mejórala al máximo… lo más espectacular posible y con el mejor rendimiento posible», también en los leves. Todo se midió con la GPU del PC a 1440 (`?calidad=alta`) y a 390 (`?calidad=media`).

| Ronda | Hallazgos | Lo principal | Commits |
|---|---|---|---|
| 1 (9 dic.) | 33: técnica 11 (1 grave, 5 medios y 5 leves) y visual 22 (5 graves, 13 medios y 4 leves) | Flotador de ocho gajos, corona de agua clara, sierras sin corte ni raya, portada reencuadrada con cielo físico de tarde, respaldo sin 3D que con red lenta espera al primer fotograma, horas, viajes entre vistas, montón y excavación, césped, casa encalada con teja y faroles. De 34 puntos, 32 arreglados, 1 pendiente (el póster en otras proporciones) y 1 fuera de alcance (KTX2) | `3c6663b` a `5edc936`; diario `a20323a` |
| 2 (9 dic.) | 29: 7 graves, 13 medios y 9 leves | Chapuzón con corona de dedos y cámara lenta, luz lateral y agua turquesa, «Desde el mar» (de 6,56 a 2,36 ms por fotograma a 1440), pinos, la obra solo con el configurador fuera de la pantalla, noche con haces suaves y excavación con talud. A medias: las conchas de hierba y bajar de 1 MB antes del primer fotograma en el móvil | `60c03ef` a `968a7aa`; diario `80d6c54` |
| 3 (9 dic.) | 40: 8 graves, 21 medios y 11 leves | Corona que refracta, sierras con laderas, portada que mira al mar, pinos de acículas, casa con teja árabe, contraste AA del texto sobre el 3D, miniexcavadora, doble parrilla de ferralla y carga por partes (TBT del móvil de 2,5-3,3 s a 1,7-1,8 s con la CPU × 4) | `4ff427a`, `2421a80`, `853acdb` y `cbd1251`; diario `60100f5` |
| 4 (9 dic.) | 28: 8 graves, 11 medios y 9 leves | Encender los LED ya no congela la página (focos analíticos: de 5 s a 8-9 ms), portada con el vaso entero, pósters sin salto al empezar el 3D, chapuzón con más masa, skimmers, boquillas y sumidero, mar abierto y reposo por tramos. A medias: obra, césped y primera bajada por la obra | `235a5c0` a `09d8b58`; diario `43ba419` |
| 5 (9-10 dic.) | El diario no da la cifra | Portada como plano a la altura de los ojos con grúa de entrada de 3 s; «Desde el mar» con plano propio y la lámina del desbordante; corona y ondas del chapuzón; obra (talud, gunita, impermeabilización, sacos y miniexcavadora rehecha); mobiliario sin rebote; respaldo con la pestaña oculta; escena dormida y reposo de escritorio; TBT del móvil un 20 % menos; pósters nuevos y «quietos». A medias: mar y costa, noche, transiciones y triángulos | `dadd6bc` a `af9b680`; diario `7ceeab9` |
| 6 (10 dic.) | Sin revisión independiente: barrido propio de todos los estados a siete tamaños de pantalla y de los viajes y la obra fotograma a fotograma, con tiempo virtual | «Desde el mar» que enseña el agua; ladera, mechinales y pinos; viaje en arco entre el agua y el mar; LED que llenan el vaso; corona clara; obra sin rendija alrededor de la excavación ni raya clara al pie del pretil; pretil enrasado y albardilla sin trazos; cabecera a 1280; rótulo del configurador; caja final que no tapa el chapuzón; portada del móvil con el mar tras el titular. Rendimiento: nada se compila ni se sube a la GPU en plena bajada (también sin `KHR_parallel_shader_compile`), la obra no rehace el vaso ni el talud si no cambian, y el gobernador recorta reflejo, cáusticas y bloom sin saltos ni recompilar. Segunda tanda: póster y primer fotograma que coinciden en cualquier ventana y sombrilla que no cambia de color al llegar su textura. Tercera: portada vertical con la barra del navegador a la vista (el flotador, entero en la franja libre o entero detrás de la barra), grúa y lanzamiento del flotador en vertical, póster de tableta, carretilla, portada de los teléfonos bajos (el rótulo pisaba la promesa y el flotador caía detrás de la barra) y cabecera, barra y rótulo que se quedaban escondidos arriba | `db17070` y `cd12e27` (diario `67a2137`); segunda tanda `f37edd7`; tercera `5a7da3f`. Todo en la rama `claude/brave-brown-8mrciw` |

**La entrega** (10 de diciembre): licencias y créditos en `d02f49d`; antes y después en `8ce6d0d`; índice e imagen para compartir en `2145891`; tarjeta del índice y fila del README en `0f03039`; diario general y relevo en el commit que trae este anexo. Detalle en el §1 de `docs/relevo/estado-entrega.md`.

Del plan de `traspaso-3d.md` §6 faltan dos cosas:

- el punto 14, «Ver en calidad foto» con three-gpu-pathtracer;
- las texturas en KTX2 del punto 6. Las texturas son WebP (color) y JPG (normal y ARM) a 1k y 512, según el cargador del núcleo (`assets/3d/nucleo3d.js`); los modelos sí van en GLB con Meshopt.

Commits comunes que usa la 5:

- e3104e7: three 0.187 en `vendor/` e importmap.
- 338f018: núcleo `aqf3d`.
- 33e08ff y 4eb8d70: cielo sin PMREM para quien prefiltra el suyo; bloom y tono que aguantan Inf/NaN.
- ebab020, 29872ed y adcf8ad: capturas por turnos, `esperar-3d.js` y `--no-scroll`.
- 0f3edcb: `linkcheck` con Node 22.
- 3063877 (8 de diciembre): iPhone y iPad en el nivel 2 y recuperación del contexto WebGL.

## 3. Verificación al cerrar la ronda 5, y lo que no se ha podido verificar

Hecha con Chrome y la GPU del PC (`--gpu` en `tools/nube/captura.sh`), a 1440 (`?calidad=alta`) y a 390
(`?calidad=media`, DPR 1,5). Detalle en `progreso-05.md`, «Ronda 5 de corrección» y «Coste y peso (ronda 5)».

| Qué | Resultado |
|---|---|
| QA de 8 capturas a 1440 y 390, con y sin `--reduced-motion` | «ISSUES: none»: sin errores de consola, excepciones ni peticiones fallidas. La portada sale con la grúa acabada y el flotador en el agua; con movimiento reducido, el fotograma fijo del chapuzón, el mismo de su póster «quieto» |
| Contraste del texto sobre el 3D (letra a letra, percentil 2) | A 1440, las letras del titular ≥ 4,52:1 y la entradilla ≥ 4,94:1; a 390, todo ≥ 5,01:1 |
| Consola con `?debug` | Solo el aviso X3595, que viene de N8AO (una librería), no es un error y no se toca |
| Respaldo sin 3D con la pestaña oculta | Al volver a la pestaña, 3D en todos los casos |
| Escena dormida en el móvil | 136 fotogramas en 3 s tras 42 s dormida |
| Pósters | Una sola descarga en cada caso, con movimiento y «quietos» |
| Coste con la GPU y peso | §8 |
| Precio y contratos de la v1 | Los pasó la **revisión técnica de la ronda 5**, el 9 de diciembre, antes de su corrección. Precio: igual que en la v1 en 72 de 72 casos (36 diseños a 1440 y a 390, `pw/precio.mjs`). Contratos: sin errores a 1440 y 390 (`pw/contratos.mjs`: eventos `aqf:*`, vistas, LED y día o noche, fases 0-7 de la obra y el chapuzón al final). **No se han vuelto a pasar después de la corrección 5**, que tocó `js/main.js` (el plazo del respaldo y la lista de precarga; no el cálculo del precio) |
| Entrega (10 de diciembre) | QA del índice a 1440 y 390 con la GPU: sin errores ni peticiones fallidas. `linkcheck` del índice y de la 5: solo los 3 falsos positivos conocidos. Licencias de lo cambiado desde `main` (`d02f49d`): ni librerías ni recursos descargados nuevos |

**Ronda 6** (10 de diciembre, en la nube y sin GPU, sobre `cd12e27`; Chrome con SwiftShader):

| Qué | Resultado |
|---|---|
| QA de 8 capturas a 1440 y 390, con y sin `--reduced-motion` (`tools/nube/captura.sh … --shots=8 --wait=6000`) | «ISSUES: none» las dos veces. Con movimiento reducido, la portada sale con el fotograma fijo del chapuzón y la obra en tarjetas con fotos |
| Contratos (`pw/contratos.mjs`) a 1440 y 390 | Sin errores. En la primera pasada a 1440 salió «Failed to execute 'observe' on 'MutationObserver'»: era del propio guion, que vigilaba el `<html>` antes de que existiera (no registró ni un cambio de clase), no de la página. Corregido el guion, 0 errores a 1440 y 390, con los cambios de clase del `<html>` registrados |
| Precio frente a la v1 (`pw/precio.mjs`) | Igual que en la v1 en 72 de 72 casos |
| Contraste del texto de la portada sobre el 3D (`herr/contraste.py`, sin el halo) | A 1440, titular ≥ 4,95:1 y entradilla ≥ 4,64:1; a 390, titular ≥ 7,87:1 y entradilla ≥ 5,33:1 |
| Programas y subidas a la GPU en la bajada (`herr/estrenos.py`, 1024 × 640) | 104 programas al empezar y ninguno nuevo hasta el final del chapuzón; en la bajada, solo texturas de 512, una por respiro (antes: 12 programas, tres texturas de 1k juntas y los 8 destinos de la profundidad de campo) |
| Capturas de verificación (`herr/multi.mjs`) | 1280 × 720, 1366 × 768, 1536 × 864, 1440 × 900 y 390 × 844 (portada, configurador, «A ras de agua» y fase 4,8), y el pretil a 1280 y 1440 («Desde el mar», «Desde arriba», «A ras de agua» y fases 3,6 y 4,8): sin errores de consola ni peticiones fallidas; cabecera, rótulos y pretil, bien, y las caras del muro al sol, sin manchas de la sombra nueva |
| Pósters | Los de `cd12e27` se hicieron antes del cambio de la sombra del muro. Recapturados: el de escritorio sale igual y el del móvil tenía la raya al pie del pretil. El «quieto» del móvil cambiaba además en la sombrilla, según hubiera llegado o no su textura al hacer la captura. Rehechos todos en la segunda tanda (abajo) |
| La 1 y la 3 (el núcleo común cambió en `db17070`) | «ISSUES: none» las dos, a 1440 y 390 |
| **Segunda tanda:** póster frente al primer fotograma (`pw/encaje.mjs`) | La grúa arranca en el recorte del póster: correlación de bordes 0,98-0,99 (diferencia media de 1,5 a 2,3 niveles de 255) a 1366 × 657, 2560 × 1080, 1280 × 1024, 390 × 750 y 360 × 640, y 0,85 a 768 × 1024 (el póster del móvil, ampliado ×2, sale borroso). En escritorio, hasta la proporción 2,1, el póster ya es el encuadre de la escena (campo de visión 37° y lente 0,22 sin tocar) |
| **Segunda tanda:** recortes del póster (`pw/poster-tam.mjs`, `?sin3d`) | 1440 × 900, 1366 × 657, 1920 × 960, 1536 × 730, 1280 × 1024 y 2560 × 1080: titular sobre el mar, sombrilla y palmera a la derecha y piscina abajo. 390 × 844, 390 × 750 y 360 × 640: titular sobre el mar y agua bajo la tarjeta. 768 × 1024: casi todo mar (pendiente: póster de tableta) |
| **Segunda tanda:** sombrilla al llegar su textura (`pw/diferidas.mjs`) | En la portada, al llegar la textura cambiaban más de 24 niveles 10 660 píxeles a 1440 y 2647 a 390, y la sombrilla se oscurecía un 23 % (gajos blancos) y un 41 % (amarillos). Ahora cambian 6 píxeles a 1440 y ninguno a 390, y la sombrilla, un 1 % |
| **Segunda tanda:** QA, contratos y póster descargado | QA a 1440 y 390 con movimiento, con movimiento reducido y sin 3D: «ISSUES: none». Contratos a 1440 y 390: sin errores. Póster que baja en una carga limpia: a 390, solo `poster-movil.webp` (32 KB); a 1440, solo `poster-escritorio.webp` (181 KB) |
| **Tercera tanda:** encuadre final de la portada vertical (`pw/portada-movil.mjs`, con la barra del navegador imitada) | A 390 × 844, en un Pixel 7 (412 × 875, 819 a la vista), en un Pro Max (430 × 833, 752), a 768 × 1024 y a 820 × 1180, el aro entero en la franja libre entre el texto y la barra de contacto, por encima del rótulo. En un iPhone 12-15 con Safari (390 × 745, 664), en un Galaxy S (360 × 740, 684) y en un iPhone SE (375 × 617, 553), entero detrás de la barra, porque no cabe. Sin errores |
| **Tercera tanda:** grúa y lanzamiento grabados con tiempo virtual (`herr/secuencia.mjs`, la cámara fotograma a fotograma) | El flotador cae en la franja libre: (140, 653) a 390 × 844, (139, 563) en el iPhone 12-15 con Safari, (130, 583) en el Galaxy, (155, 609) en el Pro Max, (366, 762) a 768 × 1024, (135, 468) en el iPhone SE (antes, en y 523, detrás de la barra de contacto) y (128, 482) en un Android de 360 × 640 (antes, en 504). En escritorio, como antes. En vertical entra por la izquierda y no cruza el titular; con la franja estrecha o en los teléfonos bajos pasa un momento por detrás del pie de la tarjeta, que es translúcida. Sin errores de consola, excepciones ni peticiones fallidas |
| **Tercera tanda:** póster y primer fotograma (`pw/encaje.mjs`) y póster que baja | Correlación de bordes entre el póster y el arranque de la grúa de 0,87 a 0,91 a 390 × 844, 390 × 745, 768 × 1024 y 820 × 1180 (0,05-0,09 con el encuadre propio). Baja uno solo: `poster-movil.webp` a 390, `poster-tableta.webp` a 768 × 1024, `poster-tableta@2x.webp` a 820 × 1180, `poster-escritorio.webp` a 1440 y `poster-tableta-quieto.webp` a 768 × 1024 con movimiento reducido |
| **Tercera tanda:** rótulo sobre la portada en los teléfonos bajos (medido con Playwright) | iPhone SE (375 × 617, 553 a la vista): la promesa acaba en 431 y el rótulo, en 449-476, se ve. Android de 360 × 640 (360 × 616, 560 a la vista): la promesa acaba en 452 y el rótulo, que empieza en 456, se aparta; en un SE de primera generación (320 × 529, 460) también. A 390 × 745 y a 360 × 740, la portada no cambia |
| **Tercera tanda:** QA, contratos y contraste | QA a 1440 y 390, con movimiento, con movimiento reducido y sin 3D, y a 768 × 1024: «ISSUES: none». Tras los arreglos del rótulo y del punto bajo, otra vez a 1440 y 390 y a 375 × 617 con y sin movimiento reducido (iPhone SE: `--mobile-height`, nuevo en `qa-shot.mjs`): «ISSUES: none». Las capturas a 375 × 617 enseñaron la portada sin cabecera, sin barra de contacto ni rótulo, tras recorrer la página deprisa: el observador de `#disena` leía la entrada más vieja. Corregido y vuelto a pasar a 375 × 617 y a 390: «ISSUES: none», con cabecera, barra y rótulo. Contratos a 1440 y 390, y a 390 dos veces más tras los arreglos: sin errores ni fallos (solo los avisos de SwiftShader). Contraste a 390: titular ≥ 11,0:1 y entradilla ≥ 11,8:1 |

**No se ha podido verificar:**

- **Un teléfono de verdad** (Android de gama media, iPhone con Safari):
  - fluidez y memoria (el HDR y las texturas; WebGL2 en WebKit);
  - el nivel que elige `detectarCalidad`: los iPhone y iPad parten del 2 desde `3063877`, pero solo se ha probado simulando el agente y los núcleos;
  - la grúa de entrada, el relevo póster → lienzo y el arrastre del configurador;
  - el TBT real: el medido es con la CPU del PC frenada × 4.
- **El escritorio dormido a los 90 s:** no se ha esperado en una captura.
- **Los fotogramas largos de la primera entrada en la obra con scroll continuo:** en la ronda 4 eran 2-3 fotogramas de 58-75 ms y no se han vuelto a medir así.
- **Los viajes entre vistas, fotograma a fotograma:** no se han revisado todas las parejas.
- **Red lenta de verdad:** el diario no recoge ninguna medida con la red limitada.
- **Pérdida del contexto WebGL en un equipo real:** se probó con SwiftShader el 8 de diciembre (`tools/verificacion/nucleo/contexto.mjs`), no en un teléfono.
- **El precio y los contratos después de la corrección 5** (ver la tabla).
- **Una sexta revisión independiente.**

## 4. De dónde viene este anexo

Hasta el 9 de diciembre, este anexo describía la ronda 1 del 7 de diciembre, cortada por el límite de uso. Recogía lo que llegó a medir (A), tres riesgos vistos en el código (B1-B3) y cinco lecturas visuales sin confirmar (C1-C5). Todo eso está resuelto:

- **B1 y B2,** el iPhone en el nivel 1 y el contexto WebGL perdido: arreglados en el núcleo el 8 de diciembre (`3063877`).
- **B3,** el tope de radiancia de 64 en `opaque_fragment` (`js/escena/render.js`): se queda por decisión («Decisiones» del diario).
- **C1-C5,** arreglados en las rondas 1 y 2: los pinos de icosaedro, la sierra con corte vertical, el montón en media esfera, los dos rótulos a la vez en el rebobinado y la excavación como una caja lisa.

Las revisiones de la ronda 1 del 9 de diciembre siguen en `tools/relevo/revision-tecnica-p5-ronda1.json` y `tools/relevo/revision-visual-p5-ronda1.json`. El parche `docs/relevo/p5-sin-guardar-al-parar.patch`, con lo que dejó la corrección 1 cortada esa madrugada, ya estaba en el código (`git apply --check` fallaba por eso) y se borró el 10 de diciembre.

## 5. Pendiente, por prioridad

| # | Qué | Dónde | Cómo comprobarlo |
|---|---|---|---|
| 1 | **Probar en un móvil de verdad** (Android de gama media e iPhone con Safari): fluidez, memoria, el nivel elegido, la grúa de entrada, el relevo póster → lienzo y el arrastre del configurador; y **medir la ronda 6 con la GPU del PC** (la bajada por la obra y la entrada del chapuzón) | El PC sirviendo en la red local (`python3 -m http.server 8000 --bind 0.0.0.0`) o la página publicada cuando se fusione el PR | Con `?debug`, en la consola: `AQF_P5.calidad` (nivel y `motivos`) y `AQF_P5.gobernador`; a ojo, la entrada y el arrastre |
| 2 | **Revisión independiente** (visual y técnica) de lo corregido en las rondas 5 y 6 (el precio y los contratos ya se volvieron a pasar en la ronda 6, §3) | `tools/relevo/mejora-propuesta.js` o a mano | `pw/precio.mjs` (72 de 72 iguales a la v1) y `pw/contratos.mjs` a 1440 y 390 (ver `tools/verificacion/p5/LEEME.md`) |
| 3 | **Lo que se vio al componer el antes y después** (ronda 6, `db17070` y `cd12e27`: hechos (a), (d), (f) y (g); (b), (c) y (e), en parte, como cuenta «Ronda 6 de corrección» en el diario; de (c) queda el borde de la tela de la sombrilla, que asoma detrás de «Reforma tu casa» en el borde derecho): (a) la corona del chapuzón parece un cuenco de vidrio con poco blanco de espuma y, a 390, tapa casi todo el flotador; (b) en «Desde el mar» con desbordante, las matas de la ladera parecen manchas con hojas recortadas, alguna hoja parece flotar junto al muro y los pinos de la costa son troncos negros con copas planas; (c) en la portada del móvil, el tronco de una palmera cae detrás del titular y la sombrilla asoma cortada detrás de «Reforma tu casa»; (d) de noche con LED, el vaso queda en penumbra salvo dos focos muy brillantes y en pequeño luce poco; (e) en la obra, paso 3 (fase 2,7), casi todo es tierra en sombra, el hoyo queda muy oscuro y la carretilla y el cono salen cortados; (f) en «A ras de agua», la cabecera corta la sombrilla; (g) en la fase 7,9, la caja «¿Y si esta es la tuya?» tapa abajo a la izquierda el plano del chapuzón | `js/escena/`; la caja final, en `index.html` y `css/styles.css` | Las URL de cada composición, en `docs/capturas-mejora-3d/README.md` («Lo que aún no convence, visto al componer») |
| 4 | **Ronda 5, sin hacer:** (1) cielo y horas: la dorada con la banda de niebla que corta la sierra, la azul que sale rosa y ninguna con nubes ni bruma; (2) más variedad en las piedras del camino; (3) textura de la sierra y cortijos; (4) bañadores de noche en las palmeras (un cuarto foco analítico suma su cuenta en todos los materiales PBR); (5) encuadres de la obra en el móvil al pasar de una tarjeta a otra (la tarjeta cruza el centro); (6) impostores para los árboles lejanos, con un árbol CC0 de calidad; (7) rocas y rompiente al pie de la ladera, si algún plano llega a enseñarlas; (8) ~~revisar fotograma a fotograma los viajes entre vistas~~ (hecho en la ronda 6) y medir con la GPU los fotogramas largos de la primera entrada en la obra (en la nube, desde la ronda 6, ya no se compila ni se sube nada a la GPU en la bajada); (9) poses de la excavadora cavando y atrezo del replanteo (nivel con trípode, estacas con cinta) | Ver «Pendiente» del diario | Estados de «Cómo capturar cada estado» del diario |
| 5 | **De rondas anteriores**, según «Pendiente» del diario: árboles con hojas e impostores, casa con más detalle y muro con juntas en «Desde el mar» (ronda 4, #5); coronación por piezas (#12); en la obra, la manguera tendida y restos de gunita sobre la ferralla, y la excavación oscura de cerca en el móvil; leves de la ronda 4 (cámara que esquive la palmera, cirros o calima por la tarde, luna y halo de noche, pasos de piedra irregulares y balizas con cabeza, ladera sin rayas verticales, fundir mallas del jardín por material); de la ronda 3, palés junto al vaso, la cámara que atraviesa las copas de las palmeras, la coronación a ras de agua y tumbonas y sombrilla; la luz de los ventanales que no llega a la fachada; la caseta, que sigue siendo un volumen sencillo | Ver «Pendiente» del diario (alguno puede haberlo resuelto una ronda posterior: compruébalo antes) | Estados del diario |
| 6 | **Peso del móvil:** bajar de 1 MB antes del primer fotograma (hoy ~1,8 MB propios hasta el «listo») | Texturas KTX2 y `defer` del mapa de módulos: del núcleo y del registro común (§6) | `tools/relevo/peso.cjs` |
| 7 | ~~**El póster frente al 3D en otras proporciones**~~ **Hecho en la ronda 6** (segunda tanda): póster de escritorio de 1890 × 900 recortado en el centro óptico y grúa que arranca en el recorte del póster (`encajePoster`), comprobado con `pw/encaje.mjs`. Queda la tableta en vertical (768 × 1024), que coincide al fundirse pero con el póster del móvil ampliado ×2 (borroso y casi todo mar); y en apaisado de móvil (844 × 390) va el de escritorio, que encaja | `index.html` (`<picture>`), `js/escena/camara.js` | `eval/medir-poster.js` y `eval/sondeo-poster.js` (ver el `LEEME.md` de `tools/verificacion/p5/`) |
| 8 | **Ideas y detalles del diario:** una hora dorada para el chapuzón o la portada; la sombrilla vista desde arriba (una tela algo translúcida dejaría intuir las cáusticas del foco); el rebose del desbordante, que apenas se ve desde el jardín de noche; la finca sin versión de noche propia; el campo tierra adentro, que se pinta en todas las pasadas (partirlo en teselas, después de medir); la corteza de la palmera a 1k en escritorio (se ha dejado: se ve de cerca); el agua de la portada, más azulada que el cian de la v1 | `cielo.js`, `jardin.js`, `agua.js`, `finca.js`, `paisaje.js`, `vegetacion.js` | `progreso-05.md`, «Pendiente» |
| 9 | Opcional del plan: «Ver en calidad foto» (three-gpu-pathtracer, rotulado) | `traspaso-3d.md` §6, punto 14 | Solo si sobra tiempo |

## 6. Peticiones al coordinador abiertas

- **`defer` del mapa de módulos y texturas KTX2** (núcleo y registro común): lo que queda del TBT del móvil es
  sobre todo la evaluación de los módulos (~0,9-1,4 s con la CPU × 4), y bajar de 1 MB antes del primer
  fotograma en el móvil pide las dos cosas.
- **Modelos de atrezo a 512²** (`pala-obra`, `pico-obra` y `escalera-aluminio` en `recursos.json`): se ven
  pequeños y pesarían menos en la obra.
- **Receta de pósters** (`tools/verificacion/p5/qa/posters.sh`): sigue sin `&poster` y sin los «quietos» (la
  misma captura sin `&poster` y con `--reduced-motion`, convertida y renombrada a `poster-*-quieto*.webp`). Los
  de ahora se hicieron a mano (§7).
- **Falsos positivos de `linkcheck`**: da por rotos los `preconnect` a `https://fonts.googleapis.com/` y
  `https://fonts.gstatic.com/` y la base `https://cdn.jsdelivr.net/npm/` que arma `assets/3d/importmap.js`.
  Siguen el 10 de diciembre.
- **Alojamiento:** GitHub Pages ya sirve con gzip y HTTP/2; si la web se muda, que sea con gzip o brotli y
  HTTP/2 (las cifras de peso cuentan el texto comprimido).
- **Medir en un móvil de verdad** (§5, punto 1): solo puede hacerlo el usuario.
- **Mensaje de c272833 equivocado:** dice que la portada «vuelve a su coste de antes de la finca» y no es así.
  La cifra buena está en el diario. Solo informativa.
- **Cerradas:**
  - `CREDITOS-CODIGO.md` con las filas de la 5 (`d02f49d`).
  - Los documentos del relevo al día y el parche borrado (10 de diciembre, con este anexo).
  - El núcleo con el iPhone y el contexto WebGL (`3063877`).
  - `linkcheck` con Node 22 (`0f3edcb`).

## 7. Cómo capturar cada estado

La lista completa y al día está en `progreso-05.md`, «Cómo capturar cada estado». Lo esencial:

| Parámetro | Qué hace | Dónde se lee |
|---|---|---|
| `t=5` | Reloj fijo en 5 s (estado reproducible) | `assets/3d/nucleo3d.js` |
| `congelar` | Reloj fijo sin elegir el instante | `nucleo3d.js` |
| `debug` | Deja `window.AQF_P5` (el contexto `S`) y `window.AQF_P5_ir({...})`, y avisa si un módulo de la escena no está en la precarga | `nucleo3d.js`; `js/escena/escena.js`; `js/main.js` |
| `calidad=baja\|media\|alta`, `nivel=0\|1\|2\|3` | Fuerza el nivel (sin ellos, SwiftShader da el 1; `nivel=0`, el respaldo) | `nucleo3d.js`; `js/main.js` |
| `hora=mediodia\|tarde\|dorada\|azul\|noche` | Hora del cielo (y no precarga las demás) | `escena.js` (`leerParametros`) |
| `noche` | Noche con el LED encendido | `escena.js`; `js/main.js` |
| `vista=jardin\|arriba\|agua\|mar` | Va al configurador y pulsa esa vista | `escena.js` |
| `seccion=disena\|obra` | Sección a la que se desplaza (con `AQF_P5_ir`, también `portada` e `intro`) | `escena.js` |
| `fase=0…8` (con decimales) | Obra en esa fase | `escena.js` |
| `chapuzon=s` | Chapuzón de hace `s` segundos (solo con el reloj fijo) | `js/escena/bucle.js` |
| `poster` | Fotograma de los pósters: el arranque de la grúa, sin flotador | `bucle.js` |
| `tipo`, `largo`, `ancho`, `prof`, `gresite`, `coronacion`, `extras=led,escalera,cascada,bombaCalor` | Diseño del configurador | `js/main.js` |
| `azimut=grados`, `elevacion=grados` | Rumbo y altura del sol | `js/escena/cielo.js` |
| `camara=px,py,pz,tx,ty,tz[,fov]` | Cámara a mano | `js/escena/camara.js` |
| `tono=agx` | Tono AgX en vez de neutro (comparación, descartado) | `js/escena/render.js` |
| `sin3d` | Respaldo sin 3D (póster y SVG) | `index.html` (script del `<head>`); `js/main.js` |
| `limpio` | Oculta el selector de propuestas | `assets/propuesta-nav.js` |

Comandos, desde la raíz del repositorio. Lanza uno cada vez: `captura.sh` hace cola. Sin GPU, quita `--gpu`; el aspecto se juzga mejor con ella.

```bash
U="http://127.0.0.1:8000/05-tu-primer-chapuzon/"
E="--no-scroll --wait=3000 --eval-file=tools/nube/esperar-3d.js --gpu"
# Portada a 1440 (nivel 3) y a 390 (nivel 2): mira <carpeta>/<ancho>-eval.jpg
tools/nube/captura.sh "${U}?limpio&calidad=alta&t=5" /tmp/aqf-bloc/p05/portada --widths=1440 $E
tools/nube/captura.sh "${U}?limpio&calidad=media&t=5" /tmp/aqf-bloc/p05/portada390 --widths=390 $E
# Configurador: desbordante desde el mar y noche con LED
tools/nube/captura.sh "${U}?limpio&calidad=alta&t=5&vista=mar&tipo=desbordante" /tmp/aqf-bloc/p05/mar --widths=1440 $E
tools/nube/captura.sh "${U}?limpio&calidad=alta&t=5&vista=jardin&noche&extras=led" /tmp/aqf-bloc/p05/noche --widths=1440 $E
# Obra (ferralla) y chapuzón
tools/nube/captura.sh "${U}?limpio&calidad=alta&t=5&fase=2.7" /tmp/aqf-bloc/p05/ferralla --widths=1440 $E
tools/nube/captura.sh "${U}?limpio&calidad=alta&t=5&fase=7.6&chapuzon=0.18" /tmp/aqf-bloc/p05/chapuzon --widths=1440 $E
# Sin 3D, QA completa y movimiento reducido
tools/nube/captura.sh "${U}?sin3d&limpio" /tmp/aqf-bloc/p05/sin3d --widths=1440,390 --shots=8 --wait=2500
tools/nube/captura.sh "${U}?limpio" /tmp/aqf-bloc/p05/qa --widths=1440,390 --shots=8 --wait=6000 --gpu
tools/nube/captura.sh "${U}?limpio" /tmp/aqf-bloc/p05/qa-rm --widths=1440,390 --shots=8 --wait=6000 --gpu --reduced-motion
```

- **Muchos estados en una carga** (más rápido que recargar): `tools/verificacion/p5/qa/visual.sh`
  o `herr/multi.mjs` con una lista de `estados/`. `AQF_P5_ir` admite `{ fase }`, `{ seccion: 'portada' |
  'disena' | 'intro', intro }`, `{ vista }`, `{ t }`, `{ chapuzon: s }`, `{ led: s }` (0,2: un LED; 0,55:
  dos; 3: todos) y `{ rebose: s }`.
- **Estados con nombre, uno por carga:** `tools/verificacion/p5/qa/estados.sh <carpeta> <ancho> nombre "params" …`.
- **Ola de teselas a medio camino** (con el reloj fijo el cambio es de golpe) y **chapoteo** (solo en tiempo
  real, sin `?t`): recetas en el diario.
- **Pósters:** con la GPU, `?debug&calidad=alta&t=5&limpio&poster` y `tools/verificacion/p5/eval/poster.js`
  (escritorio a 1440 y móvil a 390), y luego a WebP con `tools/verificacion/p5/herr/convertir-poster.py`. Los
  «quietos» son la misma escena sin `&poster` y con `--reduced-motion`. `qa/posters.sh` todavía no lo hace
  así (§6).
- **Antes y después:** las URL y las opciones de las nueve composiciones están en
  `docs/capturas-mejora-3d/README.md`; el guion de la v1 para el chapuzón, también.

## 8. Coste y peso

**Coste por fotograma con la GPU del PC** (AMD Radeon RX 9060 XT, ANGLE D3D11; ronda 5): mediana (p90) en ms,
4 s por estado tras 4 s quieto, con el reloj real.

| Estado | 1440 (nivel 3, DPR 1) | 390 (nivel 2, DPR 1,5) |
|---|---|---|
| Portada | 2,34 (2,42) | 0,73 (0,78) |
| Configurador «Jardín» | 2,58 (2,64) | 1,16 (1,55) |
| Configurador «Desde el mar» | 1,81 (1,82) | 1,03 (1,03) |
| Obra, fase 1,5 (excavadora) | 1,70 (1,71) | 0,89 (0,89) |
| Obra, fase 3,75 (gunita) | 1,76 (1,76) | 1,00 (1,01) |
| Chapuzón (0,3 s; máximo 4,91 a 1440) | 3,18 (3,58) | 1,12 (1,23) |
| Reposo (portada, 9 s quieta) | 2,53 (2,77) | 0,77 (1,04) |

- **Programas:** 105 a 1440 y 98 a 390. Ronda 6 (nube, 1024 × 640, `?calidad=alta`): 104 antes del primer paso
  y ninguno nuevo hasta el final del chapuzón (`herr/estrenos.py`).
- **Reposo:** 30 fps (en escritorio a los 4 s sin actividad, en el móvil a los 1,5 s). La escena se duerme a
  los 90 s en escritorio y a los 40 s en el móvil, y despierta con cualquier movimiento, tecla o scroll.
- **TBT del móvil** (CPU × 4 y GPU del PC): de 1543 y 2040 ms a 1251-1409 ms. Lo que queda es sobre todo la
  evaluación de los módulos (§6).

**Peso descargado** (`tools/relevo/peso.cjs`, 10 de diciembre; texto con gzip, como lo sirve GitHub Pages;
MB de 1000 KB de 1024 B):

| | Móvil (`?calidad=media`) | Escritorio (`?calidad=alta`) |
|---|---|---|
| Hasta que el 3D está listo | 1,87 MB (1,82 propios) | 2,87 MB (2,79 propios) |
| Al final, tras bajar hasta abajo | 3,22 MB (2,50 propios) | 7,15 MB (6,38 propios) |
| La v1 (al arrancar / al final) | 0,31 / 0,97 MB | 0,33 / 1,02 MB |

- Lo externo son las fuentes y las fotos de ejemplo. La v1 cargaba además three r170 de jsDelivr; ahora no
  se pide nada a jsDelivr.
- En escritorio, los cinco modelos del atrezo entran al bajar: unos 1,97 MB (gazanias 518 KB, mesa 407,
  escalera 350, pala 349 y pico 344).
- Pósters (KB de 1000 B; ronda 6, `cd12e27`): escritorio 144 y 437 KB (1× y 2×), móvil 32 y 89 KB; los
  «quietos», 100 y 303 KB y 26 y 75 KB (en la ronda 5: 146 y 436, 35 y 101; 100 y 305, 33 y 98). Solo se
  descarga uno por pantalla.

**Niveles** (tabla de la etapa 4, con lo que han cambiado las rondas):

| Nivel | Quién | Qué pinta |
|---|---|---|
| 0 | Sin WebGL2, `file://`, `?sin3d`, `?nivel=0`, ahorro de datos | Póster y SVG |
| 1 | WebGL por software, equipos justos | Pintado directo con tono, sin reflejo plano, cáusticas analíticas, menos ondas y gotas |
| 2 | Móvil, GPU integrada (los iPhone y iPad parten de aquí; las integradas de AMD, con DPR ≤ 1,25) | Posproceso con bloom y SMAA, reflejo a ½; N8AO a media resolución fuera del móvil y **sin AO en el móvil** (ronda 4) |
| 3 | Escritorio con GPU | Como el 2, con SMAA alto, sombras y fondo a más resolución y más ondas y gotas; la resolución de N8AO depende del tamaño del búfer y del DPR (`render.js`) |

Los focos LED ya no son `SpotLight`: son luz analítica en uniformes (ronda 4), y encenderlos no compila nada.
El gobernador baja escalones cuando no llega al presupuesto (dos o tres a la vez si el p90 lo dobla, ronda 3)
y no cuenta el segundo de rehacer geometrías al entrar o salir de la obra (ronda 5). Detalle en
`js/escena/render.js` y en el diario.

## 9. Archivos clave y trampas conocidas

| Archivo | Qué es |
|---|---|
| `05-tu-primer-chapuzon/index.html` | La página (1031 líneas): el póster en `<picture>` (con movimiento o «quieto» según `prefers-reduced-motion`) y los dos rótulos «Recreación 3D ilustrativa» (`.config-rotulo` y `.escenario-rotulo`) |
| `05-tu-primer-chapuzon/js/main.js` | La página sin 3D: configurador, precio, obra en lista, contratos `aqf:*`, parámetros del diseño, plazo del respaldo (9 s y 7 s, solo mientras se puede pintar) y precarga de los módulos de la escena (`MODULOS`) |
| `05-tu-primer-chapuzon/css/styles.css` | Estilos |
| `js/escena/escena.js` | Entrada del 3D: parámetros (`leerParametros`), construcción por partes, `AQF_P5_ir` y señales de listo |
| `js/escena/render.js` | Renderer, niveles, posproceso, gobernador, reposo y tope de radiancia |
| `js/escena/cielo.js` | Cielo físico (Preetham, según `Sky.js`), horas, mezclador de entorno, sol y niebla |
| `js/escena/bucle.js` | Bucle, modos por scroll, espera de la grúa tras el póster, chapuzón por URL, `?poster`, LED y rebose |
| `js/escena/camara.js` | Planos (portada, «Desde el mar»), grúa de entrada (`grua()`), vistas, viajes, arrastre y `?camara` |
| `js/escena/agua.js`, `optica.js`, `olas.js`, `causticas.js`, `reflejo.js` | Lámina, desbordante, cascada y flotador; óptica trazada; ondas en la GPU; cáusticas de malla; reflejo plano |
| `js/escena/vaso.js`, `materiales.js`, `pbr.js`, `accesorios.js` | Vaso, suelos con hueco y coronación; materiales (también la lámina del desbordante); texturas CC0 y triplanar; skimmers, boquillas y sumidero |
| `js/escena/obra.js`, `faenas.js`, `maquina.js`, `acopio.js` | Obra por fase (P de 0 a 8); lo que pasa en cada una; la miniexcavadora; los sacos de cemento |
| `js/escena/chapuzon.js`, `luces.js`, `config.js` | Chapuzón en la GPU; focos LED analíticos; estado del configurador |
| `js/escena/jardin.js`, `cesped.js`, `vegetacion.js`, `follaje.js`, `finca.js`, `paisaje.js`, `atrezo.js` | Jardín y flotador; césped y matas; palmera; hojas; finca; terraza, ladera, mar, sierras, campo y casa; modelos CC0 |
| `js/escena/base.js`, `contexto.js` | Utilidades, `profundidad()`, ruidos con cita, luces analíticas; elementos de la página |
| `05-tu-primer-chapuzon/img/poster-*.webp` | Los ocho pósters, hechos con el motor (§8) |
| `assets/3d/nucleo3d.js` | Núcleo común (`aqf3d`): niveles, gobernador, reloj, cielo, posproceso. **Tocarlo afecta a la 1 y la 3**, que ya están publicadas |
| `docs/analisis-3d/progreso-05.md` | El diario: estado, hecho por etapa y por ronda, decisiones, cómo capturar, coste, pendiente, créditos y peticiones |
| `docs/capturas-mejora-3d/` | Las nueve composiciones de antes y después, con su `README.md` |
| `tools/verificacion/p5/` | Scripts de verificación (ver `LEEME.md`) |

Trampas:

- **No te quedes con e0d1ed5 sola**: deja el nivel 1 en blanco (lo arregla 44f314e).
- `AQF_P5` y `AQF_P5_ir` solo existen con `?debug`.
- **Sin `?calidad` ni `?nivel`, SwiftShader da el nivel 1**: para juzgar el aspecto, `--gpu`, `calidad=alta` a
  1440 y `calidad=media` a 390.
- `?hora=` desactiva la precarga de las demás horas; `?t` y `?congelar` hacen de golpe las transiciones (ola de
  teselas, cambio de hora); `?chapuzon` solo funciona con el reloj fijo; el chapoteo solo se ve en tiempo real.
- **El precio se lee a los 900 ms o más**: la cifra corre 420 ms y, leída antes, sale a medio camino.
- **Foco en Chrome sin pantalla**: ni `:focus` ni `:focus-visible` se cumplen. Para ver el anillo, copia las
  reglas a una clase (`eval/foco.js`).
- **Medidas de GPU**: con la GPU ocupada por otra cosa salen picos de 10-25 ms en todos los estados a la vez;
  compara el p10 o repite con el PC libre.
- **Un Chrome cada vez**: `tools/nube/captura.sh` hace cola con el cerrojo de Chrome; para otros guiones con
  Chrome, `tools/nube/turno.sh <segundos> <comando>` (el mismo cerrojo, con o sin `flock`).
- **`/tmp/aqf-bloc` es temporal**: no dejes nada importante solo ahí.
- **Guarda con `tools/nube/guardar.sh "mensaje" <tus rutas>`**: solo añade las rutas que le das (otros
  agentes trabajan a la vez) y se niega a trabajar en `main`.
- El mensaje de c272833 está mal (§6); el diario tiene la cifra buena.
- La v1 de la 5 carga three.js de jsDelivr: sin red completa, su 3D no sale (el precio con `?sin3d`, sí).
- Las fotos son de ejemplo y el 3D es ilustrativo: nunca se presentan como obras de Diego.
