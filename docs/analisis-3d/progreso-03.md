# Diario · Propuesta 3 · «Del plano a tu casa»

Memoria entre etapas de la mejora 3D (rama `mejora-3d`; 4 etapas: 1 base, cielo, IBL, sombras y posproceso · 2 materiales y agua · 3 coreografía · 4 acabado). Lo escriben los agentes de cada etapa y lo leen los siguientes. Léelo entero antes de tocar `03-del-plano-a-tu-casa/`.

## Estado y siguiente paso

- **Etapa 1 de 4 (infraestructura, cielo, IBL, sombras y posproceso): terminada.**
- **Etapa 2 de 4 (materiales PBR, tapas de sección y agua): terminada.** Casa terminada de día y de tarde, de cerca y de lejos, con revoco, porcelánico con juntas, coronación de travertino con vuelo, gresite con barniz, aluminio, vidrio con las estancias trazadas detrás y agua trazada (refracción, vaso, cáusticas, absorción, reflejo de la casa en escritorio); la obra a medias enseña tapas de sección azules con trama. Consola limpia en los niveles 1, 2 y 3, a 1440 y 390, con movimiento reducido y en `file://`.
- **Etapa 3 de 4 (coreografía): terminada.** Tabla única `AQF.FASES` (main.js) que mueve el HUD, el conmutador, los puntos y la obra 3D; plano ploteado con plumilla y cotas que se dibujan, cenital casi ortográfico que se inclina con *dolly-zoom* mientras se levantan los muros; secuencia de obra completa con la `Linea` del núcleo (replanteo con camillas y cordeles → excavación con talud → ferralla → gunitado con lanza y chorro → pilares y forjados con encofrados y puntales → hiladas con andamio → enfoscado y revoco en barrido → carpintería con destello → solado en ola, coronación, césped que se desenrolla y árboles → llenado con chorro, salpicaduras y espuma → luz de tarde), con su plano de cámara por fase; las 9 fichas con su plano (`js/maqueta-fichas.js`: cortes con cocina, baño y pladur, rayos X de instalaciones, despieces de capas, destello del sol en la piscina). Consola limpia en los niveles 1, 2 y 3: a 1440 la secuencia entera y las 9 fichas, a 390 los estados principales y las fichas de baño, instalaciones y piscina, con movimiento reducido (fotograma fijo) y en `file://` (alzado SVG). **Siguiente: etapa 4 (acabado)**, empezando por la vegetación y el alrededor (ver «Pendiente»).
- **Etapa 4 de 4 (paisaje, atrezo, respaldo y revisión): en curso.** Hecho y capturado: `js/maqueta-paisaje.js` (olivos y cipreses procedurales con corteza y atlas CC0, núcleo de copa en sombra, olivar instanciado en bancales con calcos de sombra que siguen al sol, relieve con ladera, camino, matas de pasto seco, piedras, lavanda y buganvilla, viento), sol en time-lapse durante la obra, PCSS en escritorio y PCF 1024 en móvil. Falta: atrezo, césped con briznas, respaldo, QA completa y el resto del diario.

## Hecho por etapa

### Etapa 1 · Infraestructura, cielo, IBL, sombras y posproceso

- **Módulo propio.** El módulo en línea de `index.html` (three 0.170 por jsDelivr, unas 670 líneas) vive ahora en `js/maqueta.js` (≈ 1270 líneas), script clásico con `defer` después de `js/main.js`, que hace `await import('three')`, `import('aqf3d')` y `import('three/addons/utils/BufferGeometryUtils.js')`. three 0.187 por `../assets/3d/importmap.js` en el `<head>`; fuera el importmap en línea y el `preconnect` a jsDelivr. Arranque en `requestIdleCallback` (tope 900 ms) para no tocar el LCP del titular.
- **Adaptación a r187.** `PCFSoftShadowMap` ya no existe: `PCFShadowMap` (disco de Vogel, `shadow.radius` sí cuenta). La caché de programas distingue el espacio de color de salida y el tono, así que la precompilación se hace contra el `inputBuffer` del compositor (lineal, sin tono), con los objetos ocultos visibles un momento (`compile` recorre solo lo visible), y `compileAsync` solo si hay `KHR_parallel_shader_compile`.
- **Niveles** (`N.detectarCalidad`, `?calidad=baja|media|alta|ultra` o `?nivel=0..3`):
  - 0: sin 3D (sin WebGL2, ahorro de datos, `file://` o `?nivel=0`): alzado SVG y, solo entonces, la foto de ejemplo.
  - 1: pintado directo con el tono de three y el MSAA del lienzo, sin posproceso; HDR de 512, fondo 2k, sombras 1024 (radio 2). Es lo que sale con WebGL por software.
  - 2: posproceso (N8AO a media resolución, bloom, SMAA medio); sombras 2048 en escritorio y 1024 en móvil; HDR 512 y fondo 2k. Es el nivel por defecto del móvil.
  - 3: N8AO a resolución completa («Medium»), SMAA alto, sombras 2048 con radio 3, HDR 1k y fondo 4k en escritorio.
- **Gobernador** del núcleo con histéresis; escalones, del primero al último: DPR 1,5 → sin AO → DPR 1,25 → sombras a la mitad → sin bloom → sin cáusticas. Solo mide fotogramas completos seguidos (a 30 fps en reposo la duración no dice nada) y se bloquea con `?t` o `?calidad`.
- **Render bajo demanda.** Dibuja si algo se mueve (scroll, intro, arrastre, ficha, cambio de encuadre); en reposo, solo si hay agua o el vaivén del plano, a 30 fps; si no, se para. Pausa fuera de pantalla y con la pestaña oculta (`N.vigilar`); el reloj del núcleo se reanuda sin saltos.
- **Lienzo opaco** (`alpha: false`). El fondo es un triángulo a pantalla completa que replica en GLSL el `.stage__bg` del CSS (degradado radial en sRGB y retícula de 24/120 px con su cobertura por píxel de dispositivo), así que el fundido de 0,5 s del lienzo no da salto; con `--sky` (`uSky`, el mismo `sm(0.55, 0.95, t)` que main.js) se funde con el cielo: el JPG «revelado» de Poly Haven, sin tono ni AO (el núcleo lo deja pasar con `FONDO_DIRECTO`). `--sky` queda para el contraste del texto y el degradado CSS, para la precarga y el respaldo.
- **Terreno opaco** en vez del plano con alfa: tierra de la parcela al empezar la obra y el resto del mundo con los acabados, con un frente de aparición por distancia con signo a la parcela (13 × 9 m) y un borde cian; recibe sombras, AO, tono y niebla. Albedo procedural de tierra de secano (caliza, pasto seco, vetas rojizas; 0,22-0,38) con el ruido del núcleo y el grano fino apagado según los metros por píxel (sin centelleo).
- **Calima y horizonte.** Niebla lineal desde poco más allá de la parcela (`dist + 5` a `dist + 100`) con el color del horizonte «des-revelado»: el inverso numérico del tono (Neutral/AgX de three r187 portados a JS) aplicado al color que se quiere ver. Ese color es la calima: el horizonte del HDR (media de ±11° alrededor del acimut de la vista, a +3,5°) aclarado hacia un blanco cálido (`calimaDe()`), y se pasa también a los shaders como un único uniforme (`uCalima`): el cielo lleva una banda de calima sobre el horizonte y debajo de él es la calima entera, y las lomas salen de ese mismo color, así que tierra lejana, lomas y cielo se juntan sin costura (con un color por columna del JPG salían rayas verticales en el cielo). Lomas genéricas a 1,6 km (6 senos, sin parecerse a ningún sitio), sin tono, con un poco de tinte en las crestas. El horizonte solo se ve si se arrastra la cámara hacia abajo (está comprobado así).
- **IBL real.** HDRI CC0 «puresky» por hora (`?hora=dia|tarde|anochecer`: kloofendal_48d_partly_cloudy, kloppenheim_06, qwantani_dusk_2) con `N.cargarCielo`, que mide el sol y lo quita del HDR. El cielo se gira (`environmentRotation` y el fondo con el mismo giro) para dejar el sol delante a la izquierda, como en la maqueta original (azimut 137°). El hemisferio inferior del «puresky» (un reflejo azulado del cielo) se sustituye por un suelo lambertiano iluminado por ese cielo y el sol (L = albedo · E / π, con E integrada del propio HDR), fundido en los últimos 9°: el rebote es cálido y los vidrios reflejan suelo. PMREM propio; mientras llega el HDR, un degradado procedural con la misma escala.
- **Sombras suaves alineadas con el sol.** Luz direccional con el color y la dirección medidos; frustum ortográfico ajustado en el espacio de la luz a la caja de parcela y casa (`orientarLuz`), `bias −0,00025`, `normalBias 0,025`, radio 2-3. `shadowMap.autoUpdate = false`: el mapa se rehace solo cuando cambia la obra (t), la altura de la casa o la luz.
- **Posproceso del núcleo** (`N.crearPosproceso`): RenderPass → N8AO (radio 1,25 m, caída 0,8, intensidad 2,4) → bloom HDR (umbral 2,2 / exposición) + tono → SMAA. Tono **Neutral, exposición 0,46** (ver «Decisiones»). Sol ×1,9 y cielo ×1,5 sobre lo medido (`?sol=`, `?ibl=`).
- **Capa del plano fuera del posproceso.** Las líneas ya no son `LineSegments` de 1 px: cuadriláteros instanciados en pantalla con antialias analítico, ancho en px CSS × DPR, interpolación sin perspectiva emulada. Saben si están ocultas con la profundidad de un «proxy» propio (render target R8 + profundidad: la casa entera sin recortar en la capa 1 y lo que tapa, recortado como la obra, en la capa 2) y las ocultas salen a trazos. Retícula, cotas y nivel de obra van en la misma capa: no reciben AO, tono ni bloom y salen con los colores exactos del plano.
- **Agua provisional** con la luz nueva: `MeshPhysicalMaterial` (IOR 1,333, reflejo del entorno y del sol) con olas propias, color por profundidad y cáusticas propias por bordes de celdas de Worley (F2 − F1) con el ruido celular del núcleo. La etapa 2 la sustituye por el trazado del vaso.
- **Licencias.** Fuera la `caustic()` de Shadertoy y cualquier hash con `sin`; todo el ruido sale del núcleo (lowbias32). Sin GSAP, sin CDN directo, una sola instancia de three.
- **Determinismo.** `?etapa`, `?modo`, `?ficha` (los atiende main.js: desplaza la página al punto de la etapa con `behavior: 'instant'` y `scrollRestoration = 'manual'`; `AQF.ficha` queda con la ficha abierta), `?t` (reloj fijo; con `?t=8` la intro ya ha acabado y el agua queda quieta), `?hora`, `?tono`, `?exposicion`, `?sol`, `?ibl`, `?debug` (deja `AQF.maqueta3d`). `senalarListo('p3', { nivel, dpr, tono, exposicion, cielo, t, ficha, post })` tras tres fotogramas estables con el cielo y el posproceso cargados; en el respaldo, `{ respaldo: true, motivo }` cuando ha cargado (o fallado) la foto.
- **Rótulo** «Maqueta ilustrativa» visible (`.stage__tag3d`, solo con 3D, con la opacidad de `--sky`; en móvil, abajo a la izquierda).
- **Contraste en estático + terminado** (movimiento reducido o «Terminado» sin scroll): detrás del texto del inicio ya no hay un cielo claro sino calima y tierra (luminancia 0,4-0,6), así que todo el texto pasa a `--tinta`, las cifras a `--plano` y el anillo de foco a `--tinta` (medido sobre la captura: ≥ 6:1). Se probó un velo de papel detrás del texto y se descartó: tapaba parte de la casa y uno de los puntos.
- **Contexto perdido:** respaldo; si vuelve, se rehace el PMREM desde la copia en CPU y se recupera el 3D.

### Etapa 2 · Materiales PBR, tapas de sección y agua

- **Dos módulos nuevos** que `js/maqueta.js` carga con `import()` junto a three (ruta relativa a su propio script, `document.currentScript`): `js/maqueta-materiales.js` (biseles, materiales, vidrio con interiores, tapas) y `js/maqueta-agua.js` (agua y reflejo). Todo con `onBeforeCompile` sobre `MeshStandard/PhysicalMaterial`, así que sombras, IBL, niebla, recorte de obra y el tono del núcleo siguen funcionando igual.
- **Biseles selectivos.** `box()` apunta cada caja (material y extremos); las líneas del plano y el proxy de profundidad salen como antes de la caja recta. La malla que se ve sale de `cajaBiselada()`: cuarto de círculo de dos segmentos con normales suaves (r = 1,5 cm en revoco, 1,2 en coronación y madera, 1 en muebles, 0,8 en solado) **solo en las aristas exteriores**: `aristasExteriores()` prueba puntos justo fuera de las dos caras de cada arista (cinco a lo largo) contra las demás cajas y el terreno (y < 0 fuera del vaso). Ver «Decisiones».
- **Revoco** (Plaster001, `revoco-blanco`) en proyección de mundo por el eje dominante de la normal, con marco tangente diestro en cada cara para que el relieve no se invierta: el moteado al 55 %, manchas grandes de ±2,5 % y el zócalo un 7 % más sucio. El color de fase (gris de obra → blanco) lo sigue moviendo `actualizar()`.
- **Porcelánico 60 × 60** con juntas de 4 mm con antialias (`fwidth`), alineado con la coronación: cada pieza toma un trozo distinto del travertino con poco color y la veta a medias, su tono (±3 %) y su rugosidad; relieve solo en la cara de arriba.
- **Coronación de travertino** (Travertine009) en piezas de 50 cm con la veta a lo largo de cada lado, juntas finas y **3 cm de vuelo sobre el vaso** con canto redondeado arriba y abajo (el bisel lo da la caja).
- **Gresite** (Tiles132A, placa de 30 cm con teselas de 2,5 cm) con capa de barniz (`clearcoat`, tesela de vidrio). `M.U.uObra` lo lleva de gris de obra a acabado (color, rugosidad, relieve y barniz).
- **Madera** de las tumbonas con la veta a lo largo de la pieza; **césped** artificial con dos escalas mezcladas por ruido (sin repetición visible) y color más uniforme que el natural; en obra, **tierra** (brown_mud_dry) menos rojiza que el recurso. Aluminio lacado antracita para carpinterías y la encimera.
- **Vidrio con interiores trazados** (*interior mapping*, Van Dongen 2008, implementación propia). En vez de habitaciones falsas de tamaño fijo, cada píxel del vidrio traza la caja real de su planta (las dos salas de la casa), el tabique y los muebles (isla, sofá; cama y cabecero en el dormitorio de arriba), con luz de cielo que cae hacia el fondo, rincones más oscuros, rebote cálido y las manchas del sol que entra por los vanos (con la sombra del porche). Por otro vano se ve el exterior (suelo hacia abajo, cielo hacia arriba). Encima, el reflejo y el brillo del sol de three con Fresnel (f0 0,04) y una transmisión de 0,88 un poco verdosa. Los muebles de bulto se ven por los huecos antes del vidrio; con el vidrio, los traza él.
- **Barandillas de vidrio** con mezcla premultiplicada: el reflejo entero y lo de detrás apenas atenuado según Fresnel.
- **Tapas de sección.** Malla aparte con las caras traseras de las cajas rectas de muros, forjados, escalera y vaso (visible solo mientras el nivel de obra corta algo). Cada fragmento busca el punto de su visual en el plano de corte, comprueba que cae en la planta de su caja y que la caja está cortada, y escribe esa profundidad (`gl_FragDepth`): tapa limpia, recibe AO plana y también tapa líneas (capa 3 del proxy). Relleno azul de plano, trama a 45° de 1 px que nunca baja de 7 px entre rayas (de lejos se queda una de cada dos, con fundido) y contorno de 1 px solo en los lados que dan al aire: cada lado sabe entre qué alturas sigue otra pieza (`aLadoA/B`), así que un muro hecho de varias piezas se lee como una sola sección. Colores «des-revelados» con el tono para que salgan exactos.
- **Agua trazada** (`maqueta-agua.js`): lámina opaca a la altura del agua que traza a mano lo de debajo. Normal de nueve ondas deterministas con la dispersión de ondas de gravedad y capilares (ω² = g·k + σ/ρ·k³), Snell 1/1,333 y choque analítico con las cuatro paredes y el fondo inclinado (1,20 → 1,80 m); gresite con la misma proyección que las paredes de verdad; sol refractado con la sombra de paredes y coronación, **cáusticas propias** (razón de áreas de los rayos refractados: 1/|det(I − k·H)| con el hessiano analítico de las ondas); cielo que entra; **Beer-Lambert** en los dos recorridos (0,32 / 0,055 / 0,022 por metro) y algo de dispersión turquesa; Fresnel de Schlick y factor 1/n² en lo que sale. El reflejo del cielo y el brillo GGX del sol (que alimenta el bloom) los pone la luz física de three (rugosidad 0,06). Menisco en el borde y orilla correcta sobre el fondo inclinado cuando el nivel es bajo.
- **Reflejo de la casa en el agua** con el `Reflector` de three (MIT) a 0,5× y sin MSAA, **solo en escritorio de nivel 3**: no se mete en la escena, se le pide el render a mano antes del fotograma con agua, fondo, lomas y tapas ocultos y el lienzo a (0, 0, 0, 0), y se mezcla premultiplicado (donde no hay casa sigue el cielo del IBL). Solo se rehace si cambian la cámara, la obra, el tamaño o el sol; las olas solo deforman la lectura. El escalón «agua» del gobernador quita cáusticas y reflejo.
- **Llenado preparado**: `uNivel` (sube de −1,75 a −0,12 m entre t = 0,6 y 0,84), `uTurb` (turbulencia con gradiente de ruido), `uEspuma` (manchas de espuma y borde) y `uChorro` (x, z, radio, fuerza), ya conectados con una curva provisional (`sin(π·llenado)`). La coreografía buena es de la etapa 3.
- **Corrección de la etapa 1: el entorno IBL estaba del revés.** El PMREM propio se hacía con una `DataTexture` sin `flipY` y el HDR se lee del cénit al nadir: las superficies horizontales recibían el «suelo» (cálido) y las verticales el cielo. Con `flipY: true` el relleno es el cielo y el rebote el suelo, como debía; la tarde dejó de verse parda y las sombras de día salen algo más frescas.
- **Exposición por hora** (día 0,46, tarde 0,54, anochecer 0,62; `?exposicion=` manda), como abriría un fotógrafo con menos sol.
- **Terreno cerca de la parcela** con el grano de la tierra seca de verdad (la textura «tierra», solo su luminancia y a medias, en dos escalas giradas), que se apaga a 26 m de la parcela y cuando un píxel abarca más de 9 cm. Calima algo más luminosa y menos saturada (nota del coordinador).
- **Cielo sin PMREM del núcleo** (`cargarCielo(..., { entorno: false })`, respuesta a la petición de la etapa 1).
- **Texturas por fases**: placeholders neutros de 1 × 1 (sin recompilar al llegar las de verdad) y carga de los seis materiales justo después del primer fotograma; el aviso de «listo» espera a las texturas.
- **`?vista=x,y,z,ox,oy,oz`**: cámara fija para revisar detalles en capturas.

### Etapa 3 · Coreografía: plano ploteado, secuencia de obra y cámaras de ficha

- **Una sola tabla de fases**, `AQF.FASES` en `js/main.js` (id, t de inicio, texto del HUD y marcas `terminado`, `cielo`, `puntos`). De ella salen el texto de `#fase-txt`, el `aria-pressed` de Plano/Terminado, desde cuándo hay puntos (`T_PUNTOS`), el `--sky` del CSS (`AQF.cielo(t)`) y toda la obra 3D: `js/maqueta.js` reparte cada tramo por fracciones de su fase (`en(id, f)`), así que mover una fase en la tabla mueve a la vez su HUD, sus puntos, su cámara y su obra. Sin días ni semanas.
- **Plano ploteado.** Al cargar, una plumilla dibuja el plano en el orden de la obra (cimientos y muros, forjados, cubierta, escalera, vaso, solado, jardín) a velocidad constante: cada arista tiene su ventana de avance (`iOrd`), se traza de A a B y lleva en la punta un punto blanco con halo cian (`uPluma`; el cuadrilátero se ensancha para el halo). Las cotas se dibujan solas y su rótulo aparece cuando la plumilla acaba la suya. Líneas de ≈ 1,5 px CSS con el antialias propio de la etapa 1.
- **Del cenital a la perspectiva.** La cámara empieza cenital y casi ortográfica (fov 9°; en vertical, el plano girado 90°) con el dibujo y sus cotas encajados; al acabar el ploteo se inclina con un *dolly-zoom* (la distancia se ajusta para que el encuadre se mantenga mientras el fov se abre a 28°) y, a la vez, los muros se extruyen desde el plano. Si se llega a media obra (`?etapa`, recarga a mitad de página) no hay intro; con movimiento reducido tampoco.
- **Secuencia de obra** (`js/maqueta-obra.js`, nuevo; `Linea` del núcleo gobernada por el avance suavizado `tCur`, el mismo que mueve la obra):
  - Replanteo: la parcela de tierra aparece desde el centro, líneas de yeso que se trazan solas, camillas (estacas con travesaño) en las esquinas y cordeles tensos de camilla a camilla.
  - Excavación: el hueco del vaso baja por capas con talud y tierra húmeda en el fondo; el montón de tierra crece junto a la parcela, que tiene «falda» para que no se vea el hueco desde fuera.
  - Ferralla: las barras del vaso crecen tramo a tramo (instanciadas), con el brillo del acero.
  - Gunitado: la lanza con su manguera da la vuelta al vaso proyectando un chorro de partículas (con el rebote: el hormigón que no se queda en la pared salta y cae al pie) y el hormigón sube por las paredes (recorte por nivel) con su tapa de sección azul y el nivel de obra amarillo con su cota.
  - Pilares y forjados: encofrados de tablero rojizo y puntales que van por delante del hormigón y se retiran después.
  - Cerramientos: hiladas de ladrillo una a una (en cada paño, la hilada a medio poner) y andamio que sube con los muros.
  - Enfoscado y revoco: dos barridos (mortero gris y revoco blanco) con su frente; el andamio se desmonta de arriba abajo.
  - Carpintería: ventana a ventana aparece el vidrio y lo cruza un destello; aparecen interiores y máquinas de clima.
  - Solado y jardín: coronación pieza a pieza, solado en ola (cada baldosa cae a su sitio), rollos de césped que se desenrollan, árboles que se plantan uno tras otro y el mundo alrededor; el montón de tierra se va.
  - Llenado: manguera desde la esquina de la parcela, chorro curvo con salpicaduras, agua que sube con turbulencia y espuma donde cae.
  - Terminado: luz de tarde (durante el llenado el sol baja a 21°, gira 30° y se calienta: sombras largas y destello en el agua); tumbonas.
- **Cámara por fase**: tabla `PLANOS` (giro, elevación, radio que se encaja en pantalla, objetivo y fov) con dos claves por fase (al 32 % y al 68 %, con un leve giro y acercamiento mientras dura) e interpolación cúbica monótona (Fritsch y Carlson): pasa por cada plano sin pasarse de largo. El llenado se ve desde el sur con la casa detrás y el chorro de perfil; solado y jardín, algo más cerca.
- **Exterior de las ventanas traseras** (nota 1 del coordinador): por el vano del fondo el vidrio traza ahora la tapia de la parcela con el sol que le da, el césped junto a ella, el suelo, una banda de setos y copas por encima de la tapia y el cielo con calima, con la luz de la escena; ya no hay rectángulos planos.
- **Fichas** (`js/maqueta-fichas.js`, nuevo): cada ficha tiene su plano en `SHOTS` (giro, elevación, radio que se encaja en el hueco libre, objetivo, fov y, si lo hay, la altura del corte). Con una ficha abierta la maqueta enseña la casa terminada (aunque se abra con `?ficha` arriba del todo) y:
  - **Cortes con estancias** (cocina, baño, suelos, pladur): el plano de corte baja desde la cubierta hasta su altura mientras viaja la cámara, con las tapas de sección azules. Estancias nuevas: cocina (muebles bajos con encimera, fregadero y placa, muebles altos), baño (tabiques de pladur con montantes cada 60 cm, alicatado de 60 × 30, plato de ducha extraplano a ras de suelo, mampara, lavabo con mueble e inodoro) y suelo porcelánico 60 × 60 en las dos plantas.
  - **Pladur**: una placa del tabique del baño se separa, se corre a un lado y deja ver la estructura metálica.
  - **Rayos X** (instalaciones): muros y estructura se desconstruyen de arriba abajo hasta quedar en planta (tapas de sección a 22 cm) y lo quitado sigue dibujado como plano (líneas blancas, las ocultas a trazos); dentro se dibujan las instalaciones con una punta de luz del color de cada una: agua fría y caliente, desagües, electricidad y clima, con termo, cuadro eléctrico, splits y sanitarios.
  - **Despieces** (suelos, terraza, fachada, jardín): una muestra de 1,2 m se levanta y sus capas se abren, cada una con el nombre que le da la ficha («Solera / Nivelación / Solado», «Pendiente / Lámina / Solado», «Cerramiento / Enfoscado / Revoco», «Nivelación / Base / Césped artificial»). Sin grosores ni cifras.
  - **Piscina**: el giro y la elevación salen del sol de la tarde (la cámara mira hacia él a su misma altura, +1,5°), así que el destello cae en el agua.
  - **Transición**: la cámara viaja en coordenadas esféricas (giro por el camino corto, distancia en escala logarítmica, 1,6 s) y a mitad de camino se eleva y se separa en proporción al salto; nunca queda dentro de la caja de la casa. Respeta el `setViewOffset` del panel (480 px a la derecha) y de la hoja inferior en móvil. Entre fichas (Anterior/Siguiente) viaja de un plano a otro sin volver a la vista general; al cerrar, vuelve al plano de la fase.
  - Calima más cercana en las fichas (fondo suave, como una foto con poco fondo de campo): lo de fuera de la parcela no compite con el detalle.
  - Rótulos HTML de las fichas (`.lbl--ficha`; los de capa, con su guía); si dos se pisarían (en móvil, «Termo» y «Agua y desagües»), el de abajo baja lo justo. Los puntos se apartan mientras la ficha está abierta.

## Decisiones

- **Neutral y no AgX.** Comparadas en terminado y en obra (`?tono=agx`, exposición 0,62): AgX lava el turquesa del agua (62, 162, 178 → 133, 180, 188 en sRGB), el césped y el contraste de las fachadas; el resultado es lechoso. Neutral conserva el color del gresite y de la marca. AgX queda disponible por URL.
- **Calima en vez de horizonte nítido.** Con el encuadre de la maqueta (28° de campo, cámara a 22° en terminado) el horizonte queda por encima de la pantalla y la tierra lejana llenaba la mitad superior como un felpudo marrón. Una calima clara y cálida es lo que se ve en la costa en verano, recupera el aire luminoso de la versión 1 (fondo claro) y centra la mirada en la parcela. No es «física» a 150 m; está escogida a propósito. Se probó también una calima fría (blanco azulado): en móvil, donde la calima ocupa el tercio de arriba, quedaba un gris de día nublado; la cálida casa con la tierra.
- **Sol ×1,9 y cielo ×1,5.** El HDR es un día limpio: la fachada blanca en sombra quedaba a 1/5 de la soleada (gris 100 sobre 206) y la casa parecía dura. Con más cielo queda a ≈ 1/3 (125 sobre 213), que es lo que da un día con calima y se parece a cómo se ven las fachadas blancas de la costa.
- **IBL con suelo propio** en vez del «puresky» tal cual: debajo del horizonte el HDR trae cielo reflejado, que daba un rebote azul y vidrios que reflejaban cielo hacia abajo.
- **Capa del plano después del posproceso** (no dentro): con AO, tono y bloom las líneas cambiaban de color y de grosor, y el blanco del plano dejaba de serlo. El proxy de profundidad cuesta dos dibujados de la casa con un material plano.
- **Terreno procedural en esta etapa.** Las texturas CC0 de tierra, grava y césped ya están en `assets/3d/texturas/`, pero son de la etapa de materiales; el terreno lejano no las necesita (calima) y cerca de la parcela se verán en la etapa 2.
- **Encuadre, puntos, cotas y tiempos de la v1 sin tocar** (mismas fórmulas de cámara, `setViewOffset`, umbrales y curvas: `salidaCubica` y `entradaSalidaCubica` del núcleo son las de antes). La coreografía es de la etapa 3.

Etapa 2:

- **Biseles propios en vez de `RoundedBoxGeometry`.** La casa es un mecano de cajas que se tocan (peldaños, machones, dinteles, esquinas): con todas las aristas redondeadas cada junta salía como una ranura y los muros parecían de bloques. Se redondea solo la arista que da al aire (prueba de cobertura), con el mismo resultado donde se ve y sin ranuras. Cuesta 12,4 k triángulos en la escena (antes 3,9 k).
- **512 px en todas las texturas y sin KTX2.** A la distancia de la maqueta un texel de 512 cubre 1,7-4,5 mm y en las vistas de ficha sigue sobrando; 1k no se distingue y pesa cuatro veces más. El núcleo carga WebP/JPG con mipmaps; KTX2 pediría el transcodificador Basis (≈ 250 KB) para ahorrar memoria de GPU que aquí no hace falta (≈ 24 MB de texturas).
- **Interiores trazados sobre la geometría real** y no con un cubo de habitación genérico: los vanos de un lado y del otro casan (por la ventana trasera se ve fuera), los muebles son los de bulto y la luz del sol entra por donde toca.
- **Tapas con profundidad escrita** y no con plantilla (*stencil*): el lienzo no tiene plantilla (`stencil: false`, lo pide el posproceso) y así las tapas reciben AO, tapan líneas y casan con el recorte de sombras sin pasadas extra.
- **Agua opaca y trazada** en vez de transparente sobre el gresite: un solo programa, sin ordenar transparencias, con refracción y cáusticas coherentes con la forma del vaso; el gresite de las paredes (geometría) y el del trazado usan la misma proyección y casan en la línea de agua.
- **Reflector solo en escritorio de nivel 3 y bajo demanda.** Es un render más de toda la escena; en móvil y nivel 2 el agua refleja el cielo del IBL, que desde la altura de la maqueta es casi todo lo que se ve. Sin MSAA (con DPR 2 el búfer con MSAA ×4 pasaba de 60 MB).
- **Tapas en azul de plano**, no en gris de hormigón: es la marca de la propuesta (el plano que se convierte en casa) y en la obra gris se leen al momento.

Etapa 3:

- **Líneas propias y no `LineSegments2`/`Line2` de los addons.** El sistema de la etapa 1 (cuadriláteros instanciados con antialias analítico, grosor en px CSS × DPR, ocultas a trazos con el proxy de profundidad) ya daba el trazo de 1,5 px; el ploteo solo pedía dos atributos por arista (ventana de avance y sentido) y la punta de la plumilla. `LineSegments2` habría obligado a parchear su sombreador para las ocultas, el orden de dibujo y la plumilla, y a mantener dos sistemas de líneas. Siguen siendo una llamada de dibujo para ≈ 1600 trazos.
- **El plano «fantasma» solo con rayos X.** Con los cortes (cocina, baño, pladur, suelos) dibujar en líneas lo que el corte quita llenaba el cuadro de rayas por encima de la estancia; con rayos X, en cambio, es lo que explica la casa que ya no está.
- **La casa terminada mientras hay una ficha abierta**, esté donde esté el scroll: las fichas hablan de acabados (cocina, baño, pladur, piscina…) y abrirlas desde la obra a medias enseñaba muros sin revocar o un vaso vacío. Al cerrar, vuelve a la fase del scroll. `AQF.stage` no cambia.
- **Los puntos se apartan con la ficha abierta** (antes quedaban a media opacidad): tapaban los rótulos de la ficha y no se pueden pulsar con el diálogo abierto.
- **Calima cercana en las fichas** en vez de vegetación de relleno: la explanada no puede salir vacía en ningún plano de ficha (nota 2) y la vegetación es de la etapa 4; la calima corta el fondo a pocos metros del detalle, como un teleobjetivo con poco fondo de campo (28 m más allá del objetivo; 18-20 en baño, pladur y piscina, que miran hacia fuera de la parcela: `niebla` en `SHOTS`), y los encuadres se han elegido para que lo que llene el cuadro sea casa, agua o jardín.
- **Muestras de despiece al sol.** Con la luz de tarde la terraza del porche y la fachada sur quedan en sombra: las muestras de terraza y fachada se movieron a los paños soleados (terraza al borde sur, fachada en el alzado oeste de la planta alta) y la de suelos al interior, con el corte bajo. Las capas usan materiales que ya había (hormigón encofrado, mortero, lámina, ladrillo, tierra, grava, césped) y solo los nombres de la ficha: ni grosores ni cifras.
- **Piscina con la cámara calculada desde el sol** y no con un ángulo fijo: si cambia la hora (`?hora=`) el destello sigue cayendo en el agua. Mirar al sol de la tarde es mirar al oeste-suroeste, hacia el lado abierto de la parcela: la cámara gira 5° al norte del sol (el destello queda algo a la izquierda, aún en el agua) y la calima se cierra antes.
- **Sin vidrio en las ventanas con un corte de ficha.** El vidrio «traza» una sala o un exterior inventados detrás; con el corte, lo de detrás es la casa de verdad y se ve por el hueco. Quedan los perfiles, como en un plano de sección.
- **Vegetación para la etapa 4.** Los árboles de la secuencia (se plantan uno a uno en «Solado y jardín») son grupos con `userData.i` (orden de plantado) y escala animada; la etapa 4 puede sustituir su contenido (olivos, cipreses, matorral) sin tocar la secuencia.

## Cómo capturar cada estado

Base (cola de Chrome con `flock`; mirar `<ancho>-eval.jpg`):

```bash
tools/nube/captura.sh "http://127.0.0.1:8000/03-del-plano-a-tu-casa/?limpio&calidad=alta&t=8&<estado>" <salida> \
  --widths=1440,390 --no-scroll --wait=1500 --eval-file=tools/nube/esperar-3d.js
```

- Plano: `modo=plano` (o `etapa=0`).
- Obra a medias: `etapa=0.35` (estructura y nivel de obra); cualquier `etapa=0..1`.
- Casa terminada: `modo=terminado` (o `etapa=1`).
- Ficha abierta: `modo=terminado&ficha=piscina` (ids: `cocina`, `bano`, `suelos`, `fachada`, `terraza`, `instalaciones`, `pladur`, `piscina`, `jardin`).
- Hora: `hora=tarde|anochecer`. Tono: `tono=agx` (y `exposicion=`). Luz: `sol=`, `ibl=`.
- Niveles: `nivel=1` (sin posproceso), `nivel=2` (el del móvil), `nivel=0` (respaldo: alzado + foto).
- Movimiento reducido: añadir `--reduced-motion` (sin `t`: fotograma fijo, sin intro ni vaivén).
- Depurar: `debug` deja `AQF.maqueta3d` (renderer, scene, capa, camera, sun, gob, post, info(), y desde la etapa 2 `M` —materiales y uniformes compartidos—, `lamina` —agua—, `corte` y `reflejo`).
- Cámara fija para detalles: `vista=x,y,z,ox,oy,oz`. Las de la etapa 2: piscina de cerca `modo=terminado&vista=6,2.2,13,-2,0,4`; terreno y vaso a ras `modo=terminado&vista=-14,3,16,-6,0,6`; tapas de sección de cerca `etapa=0.42&vista=9,9,12,-3,1.5,-2`.
- Llenado de la piscina a medias: `etapa=0.72` (nivel, turbulencia y espuma provisionales).
- El aviso de «listo» espera también a las texturas de los materiales.

Etapa 3 (con `t=8` y `etapa=` dentro de cada fase; las fases empiezan en la t de `AQF.FASES`):

| Fase | Empieza | Captura |
|---|---|---|
| Plano (ploteo e inclinación) | 0 | `etapa=0&t=1.4` (plumilla a medias), `etapa=0&t=3` (inclinándose), `etapa=0&t=8` (acabado) |
| Replanteo | 0,035 | `etapa=0.07` |
| Excavación | 0,1 | `etapa=0.13` |
| Ferralla | 0,165 | `etapa=0.2` |
| Gunitado | 0,235 | `etapa=0.27` (la lanza y su chorro no salen con movimiento reducido) |
| Pilares y forjados | 0,3 | `etapa=0.355` |
| Cerramientos | 0,41 | `etapa=0.465` |
| Enfoscado y revoco | 0,52 | `etapa=0.56` |
| Carpintería | 0,6 | `etapa=0.63` |
| Solado y jardín | 0,66 | `etapa=0.72` |
| Llenado | 0,78 | `etapa=0.84` |
| Terminado (tarde) | 0,9 | `etapa=1` |

- Fichas: `etapa=1&ficha=<id>` (cocina, bano, suelos, fachada, terraza, instalaciones, pladur, piscina, jardin). Con `?t` el reloj queda fijo y todo salta a su sitio: la cámara en su plano, el corte bajado y las capas abiertas.
- La intro del plano solo corre si se llega arriba del todo; `?etapa` > 0,035 la salta.

## Coste y peso por nivel

Peso descargado del 3D (gzip para JS; los HDR y JPG van tal cual). La versión 1 cargaba three 0.170 de jsDelivr (≈ 170 KB gzip) y nada más.

| Nivel | JS | Cielo | Total aprox. |
|---|---|---|---|
| 1 (software, equipos justos) | three 197 KB + núcleo 16 + maqueta 26 + utilidades 6 = 245 KB | HDR 512 (380 KB) + fondo 2k (122 KB) | ≈ 0,75 MB |
| 2 (móvil) | lo anterior + postprocessing 116 KB + N8AO 108 KB = 470 KB | HDR 512 + fondo 2k = 502 KB | ≈ 1 MB |
| 3 (escritorio) | 470 KB | HDR 1k (1,43 MB) + fondo 4k (355 KB) | ≈ 2,3 MB |

Por fotograma completo (nivel 3): mapa de sombras solo si cambia algo; escena (fondo, terreno, lomas, casa, agua y árboles); N8AO (≈ 4 pasadas); bloom con mipmaps (≈ 10 pasadas pequeñas) y tono; SMAA (3 pasadas); proxy de profundidad (2 dibujados de la casa con material plano); capa del plano (líneas instanciadas, retícula, cotas). Render targets a la resolución del lienzo: entrada y salida del compositor (RGBA16F), profundidad, los de N8AO y SMAA y el proxy (R8 + profundidad de 32 bits): con 1440 × 900 a DPR 2 son del orden de 200 MB de GPU, a DPR 1,5 la mitad y en un móvil de 390 × 844 a DPR 1,5 unos 30 MB. Además: sombra 2048² (16 MB) o 1024², PMREM del cielo (≈ 6 MB) y el JPG del fondo.

Medido con `?debug` en la casa terminada (nivel 3): escena 3943 triángulos en 27 mallas visibles (la casa va fusionada por materiales); capa del plano 3180 triángulos (1589 trazos instanciados, 4 mallas); 45 programas, 33 geometrías y 46 texturas. La geometría no es el cuello de botella: lo caro son las pasadas a pantalla completa (AO, bloom, SMAA) y el DPR, que es justo lo que recorta el gobernador.

**Etapa 2** (medido igual, nivel 3, casa terminada):

- Peso añadido en todos los niveles: texturas de 512 de seis materiales (revoco 113 KB, travertino 62, gresite 144, madera 86, césped 303, tierra 413) = **1,12 MB**, después del primer fotograma; JS `maqueta-materiales.js` 10,9 KB + `maqueta-agua.js` 5,1 KB gzip (`maqueta.js` pasa a 28,2 KB); en nivel 3, `Reflector.js` 1,6 KB. Totales aproximados: nivel 1 ≈ 1,9 MB, nivel 2 (móvil) ≈ 2,1 MB, nivel 3 ≈ 3,4 MB.
- Escena: 12,4 k triángulos en 30 mallas (biseles: 9,7 k del revoco y los demás estándar); tapas 960 (solo en obra); 52 programas. Un fotograma completo de nivel 3 con reflejo: 86 llamadas de dibujo y 24 k triángulos entre todas las pasadas.
- Por píxel: el agua (nueve ondas dos veces, trazado del vaso, una textura; turbulencia y espuma solo durante el llenado) y el vidrio (dos salas, seis muebles, doce vanos) son los sombreadores caros, pero ocupan poco de la pantalla. El reflejo cuesta un render de la escena a 0,5× (≈ 15 MB de GPU con DPR 2), solo cuando cambia la cámara o la obra. Texturas en GPU ≈ 24 MB (18 mapas de 512² con mipmaps).

**Etapa 3** (medido igual, nivel 3):

- JS (gzip): `maqueta.js` 38,9 KB (antes 28,1), `maqueta-materiales.js` 15,9 (10,9), `maqueta-obra.js` 10,9 (nuevo), `maqueta-fichas.js` 6,3 (nuevo), `main.js` 22,3 (21,5) y `maqueta-agua.js` igual: **+34 KB** en todos los niveles con 3D. CSS +0,2 KB.
- Texturas de la obra (CC0 de `assets/3d/texturas/`, 512 px, después del primer fotograma con las demás): en escritorio color, normal y ARM de ladrillo, hormigón encofrado, hormigón proyectado y talud y el color de las tablas, **≈ 0,79 MB**; en móvil solo el color, **≈ 0,19 MB**. Totales aproximados del 3D: nivel 1 ≈ 2,7 MB, nivel 2 (móvil) ≈ 2,3 MB, nivel 3 ≈ 4,2 MB (dentro de lo pedido: ≈ 3 MB móvil, 8-10 MB escritorio).
- Geometría (medida con `?debug` y el recuento de mallas visibles): casa terminada **15,6 k triángulos** en 43 mallas visibles (279 instancias; antes 12,4 k en 30) por las estancias nuevas; obra a media altura (`etapa=0.465`) 13,6 k en 15 mallas (167 instancias: andamio, puntales, encofrados, camillas); ficha de instalaciones 24,3 k en 66 mallas (los tubos son ≈ 8,7 k). Capa del plano igual que antes: 3,2 k triángulos, 1602 trazos instanciados en una llamada. Programas: 84 con la casa terminada (52 en la etapa 2), 71 en obra.
- Por fotograma: lo nuevo es poco y acotado en el tiempo. La obra son mallas instanciadas (camillas, ferralla, encofrados, puntales, andamio y baldosas del solado) que solo se dibujan en su fase, y lo demás es recorte o mezcla en el sombreador de lo que ya había (hiladas, enfoscado y revoco, coronación, vaso); el chorro de gunita (puntos aditivos) y el del llenado (un tubo y puntos) solo en su fase y sin movimiento reducido; los despieces son tres cajas por ficha y las instalaciones cinco tubos y una nube de puntas de luz, solo con su ficha. Render bajo demanda como antes: además del agua y el vaivén del plano, solo se anima en reposo el gunitado (el chorro).

## Pendiente

- **Etapa 4 · Acabado** (lo que la etapa 3 deja a propósito):
  - **Vegetación y alrededor.** Los árboles siguen siendo poliedros y fuera de la parcela sigue la explanada con calima (nota 2 del coordinador). Olivos, algarrobos o palmeras, matorral y setos con los atlas de follaje CC0 que ya hay en `assets/3d/`, sustituyendo el contenido de los grupos de árbol de `maqueta-obra.js` (cada uno con `userData.i`, su orden de plantado, y la escala que anima la secuencia); piedra y grava suelta y algo de relieve fuera de la parcela. Con eso se puede alejar la calima de las fichas.
  - Atrezo: tumbonas, sombrilla, macetas (siguen siendo cajas); carpinterías sin bisel.
  - Fotograma de lujo en reposo (más muestras de sombra y AO cuando la cámara para), sol con time-lapse, profundidad de campo para el aire de «maqueta fotografiada» (encaja con la calima de las fichas).
  - La casa terminada vista de lejos queda algo plana con la luz de tarde y la calima: probar más contraste de sol o un cielo con más luz rasante cuando esté la vegetación.
  - Detalles vistos en la QA de la etapa 3: en la ficha Piscina a 1440, en el borde izquierdo asoma una franja del terreno de fuera de la parcela (a la altura del vaso el encuadre abarca ±5,2 m y el lindero sur está a 4,5 m del objetivo) y, por encima, la calima: un seto o un murete con vegetación en el lindero sur lo taparía; el chorro del llenado y las salpicaduras se leen bien de cerca, pero desde la cámara de la fase son discretos (se pueden engordar algo cuando esté el fotograma de lujo).
- **De la etapa 2 quedan:** tumbonas y atrezo de cajas (arriba). Resueltos en la etapa 3: el exterior de las ventanas traseras y el destello del sol en el agua (ficha Piscina y llenado).
- La fluidez real (60 fps escritorio, ≥ 30 móvil) solo se puede medir con GPU: aquí WebGL va por software. Que el usuario lo mire en su PC y en el móvil, o una sesión local con `--gpu`. Lo más caro de la etapa 3 está acotado en el tiempo: el chorro de gunita (solo durante el gunitado) y el del llenado; con una ficha abierta, las transiciones y la punta de luz de los rayos X.

## Créditos de código

- Todo el código de `js/maqueta.js`, `js/maqueta-materiales.js` y `js/maqueta-agua.js` es propio. Técnicas publicadas reimplementadas, con su cita junto al código:
  - Distancia con signo a un rectángulo (fórmula clásica de campos de distancia).
  - *Interior mapping*: Joost van Dongen, «Interior Mapping: A new technique for rendering realistic buildings» (2008), sobre cajas reales.
  - Intersección rayo-caja por franjas (*slab method*): Kay y Kajiya (1986).
  - Tapas de sección con las caras traseras de los sólidos recortados (técnica clásica de recorte con planos), aquí con profundidad escrita.
  - Cáusticas por la razón de áreas de los rayos de sol refractados: la idea de «WebGL Water» de Evan Wallace (MIT), calculada de forma analítica con el jacobiano de la refracción (código propio, sin copiar nada de aquel).
  - Relación de dispersión de ondas de gravedad y capilares, ley de Snell, aproximación de Fresnel de Schlick (1994) y absorción de Beer-Lambert (fórmulas de libro).
  - Interpolación sin perspectiva emulada (variable multiplicada por w en el vértice y dividida en el fragmento) y cobertura analítica de líneas.
  - `Reflector` de three.js r187 (MIT, `vendor/three/examples/jsm/objects/Reflector.js`), usado tal cual.
  - Ya no se usan las cáusticas de Worley de la etapa 1.
  - Tono Neutral (Khronos PBR Neutral) y AgX tal como los implementa three.js r187 (MIT), portados a JavaScript para invertir el tono de la niebla.
  - Radiancia de un suelo lambertiano L = ρ · E / π (fórmula de libro).
- Hash lowbias32 de Chris Wellons (dominio público) a través del núcleo.
- Etapa 3 (código propio en `js/maqueta-obra.js`, `js/maqueta-fichas.js` y lo nuevo de `js/maqueta.js`):
  - Interpolación cúbica monótona de Fritsch y Carlson (1980) para las claves de cámara de `PLANOS`.
  - Curva «back» de Robert Penner (BSD; aquí solo la fórmula, reescrita) para las baldosas que se asientan.
  - `Linea`, curvas de suavizado y ruido del núcleo `aqf3d`; tubos de las instalaciones con `TubeGeometry` y `CatmullRomCurve3` (centrípeta) de three.js r187 (MIT).
  - Coordenadas esféricas con distancia en escala logarítmica para el viaje entre planos (técnica de libro).
  - Ningún recurso nuevo: la obra usa cinco texturas CC0 que ya estaban en `assets/3d/texturas/` (ladrillo-ceramico, hormigon-encofrado, hormigon-proyectado, tierra-talud y encofrado-tablas; autores en `assets/3d/CREDITOS.md`) y los despieces y estancias reutilizan los materiales de la etapa 2.

## Peticiones al coordinador

- Etapa 3: ninguna petición nueva (no se ha tocado nada compartido). Para la etapa 4: si el núcleo va a tener un sistema común de vegetación con los atlas de follaje CC0 (olivo, ciprés…), P3 lo usaría dentro de sus grupos de árbol (`userData.i` + escala) en vez de hacer uno propio; si no, lo hará en `js/`.
- Etapa 2: ninguna petición nueva. Ya se usa `entorno: false`. Aviso por si afecta a otras propuestas: un PMREM hecho a mano desde `cielo.equirect` con una `DataTexture` nueva necesita `flipY: true` (el HDRLoader lo pone); sin él el entorno queda del revés, que es lo que le pasaba a P3 en la etapa 1.

- `cargarCielo` del núcleo construye siempre su PMREM del HDR; P3 hace el suyo (con el suelo lambertiano) y el del núcleo se queda sin usar (≈ 6 MB de GPU y un PMREM de más al arrancar). Pido una opción `entorno: false` (o `sueloLambert: { albedo }` dentro del núcleo) para no generarlo.

**Respuesta del coordinador (tras la etapa 1, commit 33e08ff):** hecho. `N.cargarCielo(renderer, id, { entorno: false })`
no genera el PMREM (`cielo.entorno` es `null`); si otra llamada lo pide después para el mismo cielo, se genera entonces.
Nota de dirección de arte al revisar la casa terminada a 1440: el alrededor (tierra de secano + calima) ocupa media
pantalla como una superficie marrón uniforme, sin detalle ni luz; se lee más como «maqueta sobre un tablero de
cartón» o desierto que como la costa de Málaga, y apaga la casa. Al poner materiales y paisaje (etapas 2 y 3): textura
y variación cerca de la parcela (tierra, grava, pasto seco, alguna piedra), vegetación dispersa que dé escala y una
calima más luminosa y algo menos saturada cerca del borde de la pantalla, para que la casa sea lo más vivo del cuadro.

**Nota del coordinador (revisión de las capturas de la etapa 2, para la etapa 3):** la obra en modo plano (fondo de
plano, tapas de sección y línea amarilla de nivel) es lo mejor de la propuesta y su identidad: mantenla en toda la
secuencia. (1) En la casa terminada, por las ventanas traseras se ven rectángulos gris claro planos que parecen hojas
de papel colgadas (captura `tardecerca`); con las cámaras de ficha se verán de cerca: dales un exterior creíble (cielo
y suelo del equirect algo desenfocados, o un jardín sugerido) o un vidrio más oscuro. (2) El alrededor sigue siendo una
explanada beige con calima y los árboles son poliedros. La vegetación es de la etapa 4, pero si el paso «solado,
césped, riego y árboles» pone árboles, que use el sistema definitivo o sustitutos que la etapa 4 pueda cambiar sin
tocar la secuencia; y que ninguna cámara de ficha encuadre la explanada vacía. (3) Con luz de tarde, la cámara de la
ficha Piscina debe ver el destello del sol en el agua. (4) Cada fase de la obra con su «plano bonito»: replanteo,
ferralla, gunitado y llenado son los momentos espectaculares. (5) Guarda por subtarea (commit y «Estado y siguiente
paso»): el primer intento de la etapa 3 se cortó por el límite de uso antes de guardar nada.
