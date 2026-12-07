# Diario · Propuesta 3 · «Del plano a tu casa»

Memoria entre etapas de la mejora 3D (rama `mejora-3d`; 4 etapas: 1 base, cielo, IBL, sombras y posproceso · 2 materiales y agua · 3 coreografía · 4 acabado). Lo escriben los agentes de cada etapa y lo leen los siguientes. Léelo entero antes de tocar `03-del-plano-a-tu-casa/`.

## Estado y siguiente paso

- **Etapa 1 de 4 (infraestructura, cielo, IBL, sombras y posproceso): terminada.**
- **Etapa 2 de 4 (materiales PBR, tapas de sección y agua): terminada.** Casa terminada de día y de tarde, de cerca y de lejos, con revoco, porcelánico con juntas, coronación de travertino con vuelo, gresite con barniz, aluminio, vidrio con las estancias trazadas detrás y agua trazada (refracción, vaso, cáusticas, absorción, reflejo de la casa en escritorio); la obra a medias enseña tapas de sección azules con trama. Consola limpia en los niveles 1, 2 y 3, a 1440 y 390, con movimiento reducido y en `file://`.
- **Etapa 3 de 4 (coreografía): en curso.** Hecho y guardado: tabla única `AQF.FASES` (main.js) que mueve el HUD, el conmutador, los puntos y la obra 3D; plano ploteado con plumilla y cenital que se inclina; secuencia de obra completa (replanteo → excavación → ferralla → gunitado → estructura con encofrados → hiladas con andamio → enfoscado y revoco en barrido → carpintería con destello → solado en ola, coronación pieza a pieza, césped que se desenrolla y árboles → llenado con chorro y espuma → tarde); planos de cámara de las 9 fichas (`js/maqueta-fichas.js`: cortes con cocina, baño y pladur, rayos X de instalaciones, despieces de capas, destello en la piscina; commit d3020ed). Falta: ajuste fino de los planos con las capturas, QA a 390 y con movimiento reducido y el detalle de esta etapa en este diario.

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

## Pendiente

- **Etapa 3 · Coreografía:** fases en una tabla única (`AQF.FASES`) para main.js y la maqueta; secuencia constructiva por scroll; cámara por ficha con cortes y rayos X; paso de cenital a perspectiva; vegetación mediterránea (olivos, matorral, setos) en lugar de los árboles de juguete, y algo de piedra y grava suelta fuera de la parcela (nota del coordinador). El llenado de la piscina con chorro de verdad (geometría o partículas) usando los uniformes que ya tiene el agua.
- **De la etapa 2 quedan:** tumbonas y atrezo siguen siendo cajas (atrezo de la etapa 4 o GLB CC0); carpinterías sin bisel (son de 6-10 cm); por otra ventana se ve un exterior de dos tonos, no el jardín; en la tarde el sol queda detrás de la cámara y no se ve el destello del agua (se verá al orbitar o con la luz de tarde de la etapa 3).
- **Etapa 4 · Acabado:** fotograma de lujo en reposo (más muestras de sombra y AO cuando la cámara para), sol con time-lapse, atrezo y escala, profundidad de campo si se quiere el aire de «maqueta fotografiada».
- La fluidez real (60 fps escritorio, ≥ 30 móvil) solo se puede medir con GPU: aquí WebGL va por software. Que el usuario lo mire en su PC y en el móvil, o una sesión local con `--gpu`.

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

## Peticiones al coordinador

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
