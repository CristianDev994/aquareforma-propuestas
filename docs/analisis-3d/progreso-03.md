# Diario · Propuesta 3 · «Del plano a tu casa»

Memoria entre etapas de la mejora 3D (rama `mejora-3d`; 4 etapas: 1 base, cielo, IBL, sombras y posproceso · 2 materiales y agua · 3 coreografía · 4 acabado). Lo escriben los agentes de cada etapa y lo leen los siguientes. Léelo entero antes de tocar `03-del-plano-a-tu-casa/`.

## Estado y siguiente paso

- **Etapa 1 de 4 (infraestructura, cielo, IBL, sombras y posproceso): terminada.** Plano, obra a medias y casa terminada se capturan de forma determinista con IBL del HDRI, sombras suaves alineadas con el sol, AO y lienzo opaco; contratos intactos y consola limpia (ver «Cómo capturar»).
- Siguiente paso (etapa 2, materiales y agua): materiales PBR con las texturas CC0 que ya hay en `assets/3d/texturas/` (revoco, hormigón, caliza, gresite, tierra, grava, césped), biseles y tapas de sección, y el agua analítica del vaso en lugar de las cáusticas provisionales. Detalle en «Pendiente».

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

## Decisiones

- **Neutral y no AgX.** Comparadas en terminado y en obra (`?tono=agx`, exposición 0,62): AgX lava el turquesa del agua (62, 162, 178 → 133, 180, 188 en sRGB), el césped y el contraste de las fachadas; el resultado es lechoso. Neutral conserva el color del gresite y de la marca. AgX queda disponible por URL.
- **Calima en vez de horizonte nítido.** Con el encuadre de la maqueta (28° de campo, cámara a 22° en terminado) el horizonte queda por encima de la pantalla y la tierra lejana llenaba la mitad superior como un felpudo marrón. Una calima clara y cálida es lo que se ve en la costa en verano, recupera el aire luminoso de la versión 1 (fondo claro) y centra la mirada en la parcela. No es «física» a 150 m; está escogida a propósito. Se probó también una calima fría (blanco azulado): en móvil, donde la calima ocupa el tercio de arriba, quedaba un gris de día nublado; la cálida casa con la tierra.
- **Sol ×1,9 y cielo ×1,5.** El HDR es un día limpio: la fachada blanca en sombra quedaba a 1/5 de la soleada (gris 100 sobre 206) y la casa parecía dura. Con más cielo queda a ≈ 1/3 (125 sobre 213), que es lo que da un día con calima y se parece a cómo se ven las fachadas blancas de la costa.
- **IBL con suelo propio** en vez del «puresky» tal cual: debajo del horizonte el HDR trae cielo reflejado, que daba un rebote azul y vidrios que reflejaban cielo hacia abajo.
- **Capa del plano después del posproceso** (no dentro): con AO, tono y bloom las líneas cambiaban de color y de grosor, y el blanco del plano dejaba de serlo. El proxy de profundidad cuesta dos dibujados de la casa con un material plano.
- **Terreno procedural en esta etapa.** Las texturas CC0 de tierra, grava y césped ya están en `assets/3d/texturas/`, pero son de la etapa de materiales; el terreno lejano no las necesita (calima) y cerca de la parcela se verán en la etapa 2.
- **Encuadre, puntos, cotas y tiempos de la v1 sin tocar** (mismas fórmulas de cámara, `setViewOffset`, umbrales y curvas: `salidaCubica` y `entradaSalidaCubica` del núcleo son las de antes). La coreografía es de la etapa 3.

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
- Depurar: `debug` deja `AQF.maqueta3d` (renderer, scene, capa, camera, sun, gob, post, info()).

## Coste y peso por nivel

Peso descargado del 3D (gzip para JS; los HDR y JPG van tal cual). La versión 1 cargaba three 0.170 de jsDelivr (≈ 170 KB gzip) y nada más.

| Nivel | JS | Cielo | Total aprox. |
|---|---|---|---|
| 1 (software, equipos justos) | three 197 KB + núcleo 16 + maqueta 26 + utilidades 6 = 245 KB | HDR 512 (380 KB) + fondo 2k (122 KB) | ≈ 0,75 MB |
| 2 (móvil) | lo anterior + postprocessing 116 KB + N8AO 108 KB = 470 KB | HDR 512 + fondo 2k = 502 KB | ≈ 1 MB |
| 3 (escritorio) | 470 KB | HDR 1k (1,43 MB) + fondo 4k (355 KB) | ≈ 2,3 MB |

Por fotograma completo (nivel 3): mapa de sombras solo si cambia algo; escena (fondo, terreno, lomas, casa, agua y árboles); N8AO (≈ 4 pasadas); bloom con mipmaps (≈ 10 pasadas pequeñas) y tono; SMAA (3 pasadas); proxy de profundidad (2 dibujados de la casa con material plano); capa del plano (líneas instanciadas, retícula, cotas). Render targets a la resolución del lienzo: entrada y salida del compositor (RGBA16F), profundidad, los de N8AO y SMAA y el proxy (R8 + profundidad de 32 bits): con 1440 × 900 a DPR 2 son del orden de 200 MB de GPU, a DPR 1,5 la mitad y en un móvil de 390 × 844 a DPR 1,5 unos 30 MB. Además: sombra 2048² (16 MB) o 1024², PMREM del cielo (≈ 6 MB) y el JPG del fondo.

Medido con `?debug` en la casa terminada (nivel 3): escena 3943 triángulos en 27 mallas visibles (la casa va fusionada por materiales); capa del plano 3180 triángulos (1589 trazos instanciados, 4 mallas); 45 programas, 33 geometrías y 46 texturas. La geometría no es el cuello de botella: lo caro son las pasadas a pantalla completa (AO, bloom, SMAA) y el DPR, que es justo lo que recorta el gobernador.

## Pendiente

- **Etapa 2 · Materiales y agua:** PBR con las texturas de `assets/3d/texturas/` (`cargarMaterial` del núcleo) y triplanar donde no haya UV; biseles y tapas de sección en los cortes de la obra; tierra y grava cerca de la parcela con transición a la calima; agua analítica del vaso (sustituye `causticas()`), gresite y coronación de caliza.
- **Etapa 3 · Coreografía:** fases en una tabla única (`AQF.FASES`) para main.js y la maqueta; secuencia constructiva por scroll; cámara por ficha con cortes y rayos X; paso de cenital a perspectiva; vegetación mediterránea (olivos, matorral, setos) en lugar de los árboles de juguete.
- **Etapa 4 · Acabado:** fotograma de lujo en reposo (más muestras de sombra y AO cuando la cámara para), sol con time-lapse, atrezo y escala, profundidad de campo si se quiere el aire de «maqueta fotografiada».
- La fluidez real (60 fps escritorio, ≥ 30 móvil) solo se puede medir con GPU: aquí WebGL va por software. Que el usuario lo mire en su PC y en el móvil, o una sesión local con `--gpu`.

## Créditos de código

- Todo el código de `js/maqueta.js` es propio. Técnicas publicadas reimplementadas, con su cita junto al código:
  - Distancia con signo a un rectángulo (fórmula clásica de campos de distancia).
  - Cáusticas por bordes de celdas de Worley (F2 − F1): ruido celular de Steven Worley (1996), con el `celular()` y el `ruidoGradiente()` del núcleo.
  - Interpolación sin perspectiva emulada (variable multiplicada por w en el vértice y dividida en el fragmento) y cobertura analítica de líneas.
  - Tono Neutral (Khronos PBR Neutral) y AgX tal como los implementa three.js r187 (MIT), portados a JavaScript para invertir el tono de la niebla.
  - Radiancia de un suelo lambertiano L = ρ · E / π (fórmula de libro).
- Hash lowbias32 de Chris Wellons (dominio público) a través del núcleo.

## Peticiones al coordinador

- `cargarCielo` del núcleo construye siempre su PMREM del HDR; P3 hace el suyo (con el suelo lambertiano) y el del núcleo se queda sin usar (≈ 6 MB de GPU y un PMREM de más al arrancar). Pido una opción `entorno: false` (o `sueloLambert: { albedo }` dentro del núcleo) para no generarlo.

**Respuesta del coordinador (tras la etapa 1, commit 33e08ff):** hecho. `N.cargarCielo(renderer, id, { entorno: false })`
no genera el PMREM (`cielo.entorno` es `null`); si otra llamada lo pide después para el mismo cielo, se genera entonces.
Nota de dirección de arte al revisar la casa terminada a 1440: el alrededor (tierra de secano + calima) ocupa media
pantalla como una superficie marrón uniforme, sin detalle ni luz; se lee más como «maqueta sobre un tablero de
cartón» o desierto que como la costa de Málaga, y apaga la casa. Al poner materiales y paisaje (etapas 2 y 3): textura
y variación cerca de la parcela (tierra, grava, pasto seco, alguna piedra), vegetación dispersa que dé escala y una
calima más luminosa y algo menos saturada cerca del borde de la pantalla, para que la casa sea lo más vivo del cuadro.
