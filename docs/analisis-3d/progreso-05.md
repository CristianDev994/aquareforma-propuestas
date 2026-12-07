# Diario de la mejora 3D · Propuesta 5 «Tu primer chapuzón»

Memoria entre etapas (4 etapas: 1 base, cielo, IBL y posproceso · 2 materiales y agua · 3 coreografía · 4 acabado). Léelo entero antes de tocar `05-tu-primer-chapuzon/`. Lo escribe cada agente al terminar su etapa (o al cortarse).

## Estado y siguiente paso

- **Etapa 1 terminada** (base, cielo con horas, IBL y posproceso). Módulos ES con three 0.187 por el mapa común, arranque diferido, niveles 0-3 con gobernador, cielo HDR por horas con mezclador de entorno, sol medido con sombras, materiales del vaso, agua y mar con la luz nueva, posproceso del núcleo, parámetros deterministas y rótulo «Recreación 3D ilustrativa». QA a 1440 y 390, con movimiento reducido y con `file://`: consola limpia.
- **Etapa 2 terminada** (agua física, ondas, cáusticas y materiales PBR). Lámina con óptica trazada (refracción contra el vaso real, Fresnel, reflejo plano, sombras, Beer-Lambert, espuma), ondas en la GPU con impulsos, cáusticas por malla en suelo y paredes, gresite PBR con junta hundida y esmalte, y texturas CC0 en coronación, pavimento, tarima, encalado, lona, césped, piedras del camino, tierra, gunita y ferralla. QA a 1440 y 390, con movimiento reducido y con `file://`: consola limpia.
- **Etapa 3 terminada** (obra realista, chapuzón y configurador vivo). La obra va ligada al scroll y se rebobina sola: estacas que se clavan, cordel en catenaria, trazo, excavación irregular con polvo, ferralla de 22 mm que crece barra a barra, boquilla de gunita con su frente húmedo que seca y tapa la ferralla, placas de gresite de 30 × 30 en ola, caseta que se monta, llenado con manguera y agua lechosa que se aclara y un time-lapse de sol y nubes sin contador. Cámara por fase (Hermite/Catmull-Rom con límite de Fritsch-Carlson sobre `encuadrar()`), micromovimiento en la portada y rebobinado en vez del velo. Chapuzón final a ras de agua con profundidad de campo, flotador que se aplasta, corona, 300/1000/3000 gotas en la GPU, espuma en anillo y pulso de cáusticas. Configurador vivo: ola de teselas, chapoteo de las paredes, rebose de la desbordante y noche con los LED encendidos uno tras otro, cada uno con un foco de cáusticas sobre la sombrilla, el pretil o la palmera. QA a 1440 y 390, con movimiento reducido y con `file://`: consola limpia. Detalle en «Hecho por etapa».
- **Etapa 4 en curso** (jardín, fondo, pósters y revisión). Un primer intento guardó cuatro commits (7ab27b5, 4662887, c2ceaff y eb9fbcb: césped, palmera, follaje, tumbonas, sombrilla, mar de Gerstner, campo tierra adentro, casa con huecos y pósters) y se cortó sin poner el diario al día; el segundo intento lo documenta abajo («Etapa 4») y sigue desde ahí.
- **Siguiente paso:** «Desde el mar» y «Desde arriba» (casa, campo y ladera), atrezo con modelos CC0 del registro, gotas del chapuzón, tabla de coste y peso por nivel y revisión completa (contratos, precio frente a la v1, QA, `?sin3d`, teclado).

## Hecho por etapa

### Etapa 1 · Base, cielo con horas, IBL y posproceso

- `js/escena-piscina.js` (1826 líneas, script clásico con three r170 por CDN) partido en módulos ES en `js/escena/` con un contexto compartido `S`: `escena.js` (entrada), `contexto`, `render`, `cielo`, `materiales`, `vaso`, `agua`, `jardin`, `paisaje`, `config`, `obra`, `camara`, `bucle` y `base` (utilidades, perfil del vaso, GLSL común). El reparto se hizo con un análisis de ámbitos (acorn + eslint-scope) para no perder ninguna referencia; `profundidad()` sigue siendo idéntica a la de `js/main.js` con playa 0 o 1.
- three 0.187 por `assets/3d/importmap.js` en `<head>`; fuera el importmap de jsDelivr, el módulo en línea y el `preconnect` al CDN. `js/main.js` carga `js/escena/escena.js` con `import()` cuando la página ya está pintada; con `file://`, `?sin3d`, sin WebGL2 o si falla la carga, versión sin 3D y `senalarListo('p5', { respaldo: true })` (las capturas no esperan en vano).
- Niveles del núcleo (`detectarCalidad`): 0 = sin 3D; 1 = pintado directo con tono neutro (SwiftShader, equipos justos); 2 = posproceso con N8AO a media resolución, bloom y SMAA; 3 = N8AO completa, SMAA alto, fondo 4k. Gobernador con escalones AO → reflejos (`uDetalle`) → bloom → cáusticas (`uCausticas`) → DPR ×0,75 → DPR 1. Reloj de tiempo real del núcleo (adiós a la cámara lenta del tope de 0,08 s): la grúa de entrada dura 2,6 s en cualquier equipo.
- Cielo por horas (`cielo.js`): mediodía (kloofendal_48d_partly_cloudy), hora dorada (kloppenheim_06), hora azul (qwantani_dusk_2) y noche procedural (degradado, resplandor de la costa, luna con mares y estrellas con parpadeo; código propio). Cada HDR se carga con `cargarCielo()`, se gira para dejar su sol en el azimut elegido y la luz direccional sale del sol medido en el propio HDR: disco visible, luz y sombras coinciden. Exposición automática a partir de la luz medida (irradiancia del cielo + sol) con una «clave» por hora.
- Mezclador de entorno propio: cubo con los mismos niveles que un PMREM de three r187 (256, 6 niveles) que mezcla dos fuentes (HDR o procedural) nivel a nivel. `scene.environment` apunta siempre a él: cambiar de hora no recompila nada y el primer fotograma ya se ilumina con un cielo procedural parecido mientras llega el HDR (mejora progresiva). Fondo propio (triángulo a pantalla completa) que mezcla igual los dos cielos visibles; transiciones suaves (1,8 s entre horas, 0,9 s del provisional al HDR; giro del sol entre soles, apagado y encendido entre sol y luna).
- Niebla calculada para que el horizonte lejano tenga el color del fondo después del tono (inversa numérica del tono neutro).
- Materiales con la luz nueva: vaso como `MeshStandardMaterial` con el gresite, la obra por fases y el agua inyectados (recibe y proyecta sombras, IBL); bajo el agua, la luz directa llega con cáusticas analíticas del oleaje y se funde con el color del agua lit por el cielo. Lámina de agua con reflejo del cubo de entorno, destello GGX del sol y la misma brisa que las cáusticas. Mar como `MeshPhysicalMaterial` (IOR 1,333) con la normal del oleaje: refleja el cielo real y el sol o la luna dejan su camino de destellos (la rugosidad crece con la distancia). Agua que cae lit por el cielo.
- Licencias: fuera la cáustica de Shadertoy («Tileable Water Caustic», no comercial), el hash `h21` (`fract(p * vec2(…)); p += dot(…)`) y el ruido con `fract(sin…)` de la ladera. Ahora: hash entero lowbias32 del núcleo (GLSL) y su gemelo en JS, ruido de valor propio y cáusticas por razón de áreas (ver créditos).
- Parámetros deterministas (ver «Cómo capturar») y `senalarListo('p5', estado)` cuando la hora pedida tiene su HDR, sin transición, con la cámara en su sitio; `aqf:3d-listo` sigue saliendo con el primer fotograma (unos 2 s con SwiftShader forzado a nivel 3).

- Ajustes de luz tras mirar las capturas: hora dorada con el sol bajo mandando (`solMin` 16 y el cielo al 72 % con `entorno`), que deja sombras largas de las palmeras y la sombrilla; LED de noche sin saturar (se ven el gresite, los focos y el degradado; el bloom hace el halo cuando hay posproceso).
- Tope de radiancia en los materiales de three (`opaque_fragment`, 64 antes de la exposición): el destello del sol bajo en el mar pasaba de 65504 (máximo de HalfFloat), el Inf se extendía con el bloom y la imagen salía **negra** en la hora dorada.
- Niebla del nivel 1: three la mezcla después del tono y de pasar a sRGB, así que en el pintado directo va el color del horizonte tal cual (con posproceso, la inversa del tono); antes salía una franja clara en el horizonte.
- Hueco en el césped al empezar la excavación (fase 1,0-1,4): el césped se abría a toda la zona de obra antes de que llegara la tierra y se veía el vacío bajo el jardín (fallo heredado). Ahora el hueco sigue a la tierra.
- Rótulo «Recreación 3D ilustrativa» (aria-hidden, blanco sobre abismo al 80 %, AA): abajo a la derecha del escenario en portada y obra (en móvil, encima de la barra de contacto) y abajo a la derecha del hueco del configurador; solo con 3D.
- Peso: en móvil y en el nivel 1 el HDR de 512 (solo ilumina; el cielo que se ve es el JPG) y se precargan solo las horas a las que llega la página (hoy mediodía; la noche es procedural).

### Etapa 2 · Agua física, ondas, cáusticas y materiales PBR

- **Lámina de agua** (`optica.js`, nuevo): `ShaderMaterial` opaco que lo calcula todo por píxel y se pinta antes que el resto de opacos (el vaso de debajo ni se sombrea). Normal = brisa analítica + simulación de ondas (o los anillos de la v1 sin ella). Reflejo: el plano de `reflejo.js` sobre el cubo HDR del entorno, con Fresnel de Schlick (F0 = 0,02, IOR 1,333) y el destello GGX del sol con su sombra (mapa de sombras de la luz en ese punto de la lámina; la del flotador, analítica porque se mueve). Refracción: el rayo refractado se traza contra el vaso de verdad (paredes, perfil del suelo con la rampa de la playa por tramos y bisección, peldaños de la escalera y rebosadero del desbordante) y en el punto que toca se sombrea el gresite con la luz del sol refractada (con su sombra en el punto de entrada y su absorción), las cáusticas, la luz del cielo que entra por la ventana de Snell, oclusión de esquinas y los focos LED. Camino por el agua con Beer-Lambert (luz y vista) y la luz que el agua esparce; espuma en la cascada, la orilla de la playa, el labio del desbordante y donde la simulación agita el agua.
- **Ondas en la GPU** (`olas.js`, nuevo): ecuación de onda (Euler semiimplícito, paredes que reflejan) en un ping-pong de 64 × 32 / 128 × 64 / 256 × 128 por nivel, estirado sobre la lámina. Impulsos: el chapuzón del flotador al caer (y su corona de gotas), su vaivén, el chorro de la cascada, el rizo del borde del desbordante y un vaivén de punta a punta al cambiar el vaso (medidas o tipo; uno por cambio, no uno por fotograma). Sin texturas flotantes en las que pintar, `null` y el agua usa los anillos analíticos. Con el reloj congelado o movimiento reducido no avanza sola: se calcula una vez, determinista, el estado de los últimos 2,4 s (`?chapuzon=s` añade el chapuzón de hace s segundos).
- **Cáusticas por malla** (`causticas.js`, nuevo; niveles 2 y 3): rejilla sobre la lámina que se deforma refractando el sol con la normal del agua (brisa + simulación) hasta el suelo del vaso (con la rampa); el fragmento escribe la razón de áreas con mezcla aditiva en un mapa HalfFloat. Las paredes leen el mismo mapa llevando su punto por el rayo de sol hasta el «suelo virtual» de detrás: la sombra de la pared del lado del sol sale sola. Nivel 1: las cáusticas analíticas de la etapa 1.
- **Reflejo plano** (`reflejo.js`, nuevo; niveles 2 y 3, media resolución): cámara espejo con plano de recorte oblicuo, solo la capa 0 (la lámina, el cielo, el mar, la ladera, los pinos, el halo, las gotas y el agua que cae van a la capa 1: el cielo sale del cubo HDR con su Fresnel, no del JPG del fondo). El gobernador lo apaga en su escalón «reflejos» y las cáusticas en el de «ondas».
- **Gresite PBR** (`base.js`, `GLSL_GRESITE`): teselas de 10 cm proyectadas en el mundo (sin UV), color por celda de la paleta del configurador (GRESITES sin tocar), matiz y normal de la textura CC0, junta hundida (de su ARM) con su sombra y rugosidad, y esmalte como capa de barniz (clearcoat) solo en las teselas. El vaso pasa a `MeshPhysicalMaterial` con todo eso inyectado (hereda sombras, IBL y niebla), la obra por fases y una franja mojada sobre la lámina que sube y baja con el oleaje.
- **Texturas CC0** (`pbr.js`, nuevo): proyección planar en el mundo (sirve para piezas instanciadas, suelos con hueco que cambian con el configurador y cajas escaladas), con «tinte» (la paleta de la propuesta manda y la textura pone la variación) y variación por pieza en lo instanciado. Coronación con canto romo (perfil propio en `vaso.js`: bullnose de 2,5 cm hacia el agua, trasera redondeada) en travertino o tarima; pavimento de caliza; encalado; lona de las tumbonas; tarima; césped (la brizna de cerca; el tono a gran escala y las franjas siguen siendo de `variarSuelo`); piedras del camino (travertino, encajadas 2-3 cm y con sombra de contacto en el césped); tierra, talud, gunita y ferralla en la obra. Flotador con barniz (clearcoat). Sin recursos (`file://`) o si falla la carga, el color plano de siempre: texturas de relleno de 1 × 1, sin errores ni recompilar.
- **Obra**: la ferralla deja de ser líneas de 1 px sin luz: barras instanciadas de acero oxidado (16 mm) que dan sombra y se colocan barra a barra; la gunita las tapa a medida que avanza (misma frontera que pinta el vaso, también en su sombra). Dentro del hoyo la luz indirecta es la que devuelven la tierra y el hormigón, más el rebote del fondo soleado en las paredes (sin esto la gunita en sombra salía azul marino).
- **Fallo encontrado y arreglado**: sin posproceso (nivel 1: el que toca por defecto con WebGL por software y en equipos justos) la simulación de ondas dejaba su textura como destino de pintado y la escena entera se pintaba ahí: se veía solo el fondo. Ahora `olas.js` deja el destino como estaba.

### Etapa 3 · Obra realista, chapuzón y configurador vivo

Tres guardados (17aea16, 2c30d8b y 4e279ec) y el cierre con QA y diario.

- **Obra ligada al scroll** (`faenas.js`, nuevo, más `obra.js`, `materiales.js` y `vaso.js`). Todo depende solo de la fase P (0-8) que da `leerScroll()`: las subanimaciones van en una `Linea` del núcleo y las partículas se mueven en la GPU con el reloj común, así que la obra se rebobina sola con el scroll y con el reloj congelado sale idéntica.
  - Replanteo: estacas que caen y se clavan a golpes de maza (curva propia `golpes(n)`), cordel que se tiende en catenaria entre ellas (`LineSegments2` de three, grosor en píxeles) y el trazo de yeso que se dibuja alrededor del vaso.
  - Excavación: el hoyo deja de ser una caja: paredes y fondo irregulares (desplazamiento en el vértice con ruido de valor, también en el pase de sombra), rampa de avance de la máquina, montón de tierra y polvo terroso que sube y se disipa en el frente y donde se vacía el cazo.
  - Ferralla: barras de acero corrugado de 22 mm instanciadas (malla de fondo y paredes, con la textura CC0 de óxido) que aparecen barra a barra y dan sombra.
  - Gunitado: boquilla con su manguera y un chorro de hormigón proyectado en partículas; el frente de gunita avanza tapando la ferralla (misma frontera en el vaso y en su sombra), húmedo y oscuro al llegar y seco y claro después.
  - Impermeabilización y gresite: la impermeabilización avanza a lo largo del vaso y el gresite se coloca en placas de 30 × 30 cm (3 × 3 teselas) en ola: cada placa tiene su turno según dónde cae su centro, con algo de azar y una ola que sube y baja por la pared, y recién puesta se le ve la costura.
  - Coronación y caseta: la albardilla y el pavimento crecen alrededor y la caseta de la depuradora se monta panel a panel.
  - Llenado: manguera de jardín con su chorro (espuma e impulsos en las ondas) mientras sube el nivel; el agua sale lechosa y se aclara (Beer-Lambert con extinción extra y luz esparcida en `optica.js`, `uTurbio`).
  - Time-lapse sin contador de días: en la obra el sol barre el solar dos veces (gira el azimut y con él las sombras) y pasan nubes que bajan la luz; se apaga antes del llenado para que el chapuzón tenga su sol de siempre.
- **Cámara** (`camara.js`): claves por fase con su caja de encuadre (cada una contiene la faena de ese momento: estacas, boquilla, frente de placas, manguera) resueltas con `encuadrar()`, interpoladas con Hermite y tangentes de Catmull-Rom limitadas con Fritsch-Carlson (la cámara no se pasa de la clave: antes el flotador salía enorme a 390 px). Micromovimiento lento en la portada (sin movimiento reducido). **Rebobinado** en vez del velo: al entrar en «Del terreno al primer chapuzón» la piscina terminada se deshace de la fase 8 a la 0 mientras la cámara sube a ver el jardín.
- **Chapuzón final** (`chapuzon.js`, nuevo; `agua.js`, `optica.js`, `olas.js`). El flotador cae en 0,75 s, toca el agua, se aplasta y rebota (amortiguado), se hunde un poco y vuelve a derivar. En el instante del impacto: corona (cilindro abierto de 96 × 8 deformado con dedos de ruido, que sube y se abre), 300/1000/3000 gotas en la GPU en tres familias (corona, rocío rasante y chorro central que sube tarde) con trayectoria balística y estela de 1/60 s, espuma en anillo que se abre y se deshace en jirones, pulso de cáusticas en el fondo y las ondas de la simulación. Todo es función del instante del impacto (`uChap`): con `?chapuzon=s` o `AQF_P5_ir({chapuzon})` la foto es exacta. Cámara a ras de agua a 2,3-2,6 m del punto de caída y profundidad de campo (`DepthOfFieldEffect` de postprocessing, nivel ≥ 2, media resolución) con el foco en el flotador; las gotas y la corona escriben profundidad para no emborronarse. Sin personas; sigue saliendo `aqf:chapuzon`. Con movimiento reducido, la portada se queda en la foto del flotador entrando en el agua (0,2 s tras el impacto).
- **Configurador vivo**:
  - Ola de teselas al cambiar el gresite (`GLSL_GRESITE`): cada tesela cambia entera de la paleta anterior (`uTA0…`) a la nueva, de la zona de pie a la honda, con algo de azar y un destello; el color medio de las teselas lejanas, el tinte del agua y el fondo se funden a la vez (`uOlaG`, 1,4 s).
  - Chapoteo al cambiar medidas o tipo (`olas.js`): cada pared que se mueve empuja el agua como la pala de un canal de olas (la que avanza levanta una cresta y la que se retira deja un seno, proporcional a lo que se mueve en el fotograma y con tope); al cambiar la profundidad el centro «respira». Al arrastrar un deslizador el agua chapotea mientras dura el gesto.
  - Rebose de la desbordante: al elegirla, la lámina que cae se engorda un par de segundos (`uChorro`), el borde hace espuma en jirones (`uBorde.z`) y el agua que se va deja un seno a lo largo del borde.
  - Noche con LED: los cuatro focos del vaso se encienden uno tras otro, en corro, con un pequeño destello (`U.uLedOn`, brillo por foco en la lámina); cada uno de los tres primeros lleva un `SpotLight` (`luces.js`, nuevo) con cookie de cáusticas: la malla de `causticas.js` pinta con luz casi vertical un cuadrado del centro del vaso en otra textura (`renderFocos()`) y los focos la proyectan sobre la tela de la sombrilla, el pretil del fondo y el tronco de la palmera. Color del foco mezclado con blanco al 45 % (el cian puro volvía verde lima lo amarillo).
  - Con movimiento reducido o el reloj congelado, todo de golpe (sin ola, sin chapoteo, LED encendidos a la vez).
- **Página**: rectángulo claro bajo el panel del configurador al rebobinar (artefacto de composición de Chrome con un contenedor redondeado que desplaza): el desplazamiento pasa a un envoltorio interior (`.config-desliza`) con `clip-path: inset(0)`. Halo del título de la obra a todo el ancho en móvil (se cortaba con la caja de `.envoltura`).
- **Fallos encontrados y arreglados**: gotas invisibles (la base del cuadrado tenía determinante −1 y three descartaba la cara trasera); la profundidad de campo emborronaba gotas y corona (transparentes, sin profundidad: veían la del cielo); la cámara se pasaba de la clave con Catmull-Rom (Fritsch-Carlson); el flotador desaparecía con el chapuzón fijo en P 7,2 (visible desde 7,12); con movimiento reducido el gresite elegido no llegaba a los uniformes (config.js copiaba la paleta antes y la ola no veía cambio: ahora los uniformes se copian siempre).

### Etapa 4 · Jardín, fondo, pósters y revisión (en curso)

Primer intento (cuatro guardados; se cortó antes de escribir aquí):

- **Césped** (`cesped.js`, nuevo; 7ab27b5): `MeshStandardMaterial` con el color y la luz inyectados. Textura CC0 (Grass005) a dos escalas giradas (0,85 y 2,4 m), manchas secas de 5-14 m, matas oscuras de 1-2 m, prado seco lejos de la piscina, franjas de siega de 0,9 m que dependen de la vista (claras si la hierba se tumba alejándose de la cámara), más claro a ras de suelo y contraluz. Sombra fina del canto del pavimento. Alrededor de la obra, hierba pisada y manchas de tierra; la tierra desborda el hueco con borde irregular. Nivel 3 de escritorio: matas de hierba de geometría (6 hojas curvas de 4 tramos por mata, hoja ancha de grama) en una franja junto al pavimento y al pie del pretil, colocadas en el sombreador desde el rectángulo del pavimento (siguen al configurador sin CPU) y mecidas por el viento.
- **Palmera canaria procedural** (`vegetacion.js`, nuevo): tronco curvo con ensanche y anillos, corteza CC0 (palm_tree_bark), capitel; corona en espiral áurea de frondas (raquis curvado por el peso, folíolos en V de geometría: cometa plegada de 4 triángulos), viejas abiertas y amarillentas, jóvenes erguidas; viento en el sombreador. 26 frondas × 40 folíolos por lado en escritorio, 18 × 26 en móvil y nivel 1.
- **Follaje de hojas de geometría** (`follaje.js`, nuevo) para arbustos, buganvilla (brácteas fucsias), olivo (haz verde grisáceo y envés plateado, tronco retorcido con corteza CC0 bark_brown_02), ciprés (ramillas sobre núcleo de torno) y lavanda (26 matas instanciadas con espigas que se mecen). Normal del volumen (la mata se ilumina como masa), una llamada por especie, mitad de hojas en móvil y nivel 1. **Decisión:** hojas de geometría y no tarjetas del atlas recortadas por alfa: con 3-10 cm en pantalla a 8-15 m, el recorte se deshace en los mipmaps y centellea; los atlas del registro quedan sin usar en esta propuesta.
- **Tumbonas y sombrilla** (`jardin.js`; 4662887): tumbona de tubo de aluminio (largueros que siguen el perfil, patas), colchoneta redondeada en dos piezas y toalla amarilla doblada con su caída; sombrilla de 8 gajos amarillos y blancos que se comban entre varillas, faldón festoneado, chimenea con tejadillo, varillas, tirantes, cursor y base de granito.
- **Mar de Gerstner propio** (`materiales.js`): normal de nueve trenes de ondas de 2 a 62 m (ω = √(g·k), empinamiento Q), cada uno se apaga cuando cabe en pocos píxeles (sin centelleo a lo lejos) más el rizado fino de la textura de oleaje; rugosidad que crece con la distancia.
- **Fondo tierra adentro** (`paisaje.js`; c2ceaff y eb9fbcb): lomas con mosaico de cultivos en el sombreador (secano, olivar en marco de 7 m, arado, regadío), monte bajo en pendientes, lindes; 70 cortijos encalados instanciados con tejado; sierras con relieve pintado (barrancos, monte, laderas al sol), cresta irregular y calima por altura. **Casa** con fachadas de losa con los huecos recortados (ventana metida 17 cm), vidrio que refleja el cielo, carpintería de aluminio con montantes, alféizares, cornisas y pérgola de vigas. Encuadre «Desde el mar» más alto.
- **Pósters** (eb9fbcb): `img/poster-escritorio.webp` (1440 × 900 y @2x) y `img/poster-movil.webp` (390 × 844 y @2x), de 23 a 209 KB, renderizados con el propio motor (`?calidad=alta&t=5&limpio`, `--dpr=2`) en `<picture>` con `fetchpriority="high"`: primer pintado y versión sin WebGL, con el rótulo «Recreación 3D ilustrativa» (ahora visible también sin 3D) y el mismo velo de la portada. El lienzo se funde encima cuando ya tiene el cielo HDR y las texturas (`S.revelar()`, tope de 8 s) y sin grúa de entrada (`S.conPoster`): el póster «cobra vida» sin salto de encuadre. `aqf:3d-listo` sale con ese primer fotograma visible; el paso a `sin-3d` a los 9 s no se dispara porque `AQF.escena` ya es verdadero desde que hay renderer (el póster cubre la espera).

Segundo intento: ver los puntos siguientes y «Coste y peso por nivel».

## Decisiones

- Azimut del sol (grados de `atan2(z, x)`; +z es el mar y la cámara de portada mira hacia 61°): mediodía **150°** (sol de tarde por la derecha y algo sobre el mar, el del suroeste en la Costa del Sol), dorada 80° y azul 75° (delante, sobre el mar), luna 51° y 8,6° de altura (su camino en el mar se ve desde el configurador). Probados con `?azimut=` en portada, jardín y «Desde el mar»: con el sol detrás de la cámara (lo que había, 241°) las sombras se esconden detrás de los objetos; a 115° (contraluz) el fondo del vaso queda en sombra y el agua se ve oscura y el muro encalado de «Desde el mar» satura; a 200° vuelve a no haber sombras. A 150° el agua se ve turquesa con cáusticas, la sombra de la palmera, las tumbonas y la sombrilla se leen y el muro no quema.
- La hora dorada y la azul tienen el sol velado (el núcleo no encuentra disco que quitar): luz direccional mínima (`solMin`) para conservar sombras largas.
- La noche sigue la lógica de antes (LED encendido, fuera de la obra, salvo «Ver de día»); `?hora=` la fija para capturas. La coreografía de horas por fase es de la etapa 3.
- Tono: neutro de Khronos por defecto (respeta el color del gresite); `?tono=agx` para comparar.

- Tono: **neutro**. Comparado con AgX en la vista cenital (`?vista=arriba&tono=agx`): AgX apaga el turquesa del gresite y el amarillo de la sombrilla y el flotador (paleta de la marca); el neutro los respeta y comprime igual las luces altas.
- Hora dorada: el HDR (kloppenheim_06) es un atardecer nublado con el sol velado; se mantiene su cielo y su color de sol medido (naranja), pero el sol se refuerza (`solMin` 16) y el IBL baja al 72 %: licencia artística para que se lea «hora dorada» (sombras largas, mar dorado).
- El HDR de 512 en móvil da la misma exposición que el de 1k (0,618 frente a 0,617): el sol medido se conserva.

- **Agua por sombreado analítico, no por `transmission`** (lo que el encargo permite como «sombreado analítico equivalente si da mejor resultado o coste»): la transmisión de three refracta lo que hay en pantalla detrás de la lámina, así que no ve lo que la refracción trae de fuera del encuadre, y la profundidad que atraviesa es la de un `thickness` fijo. Trazando contra la geometría real del vaso, la refracción y el camino por el agua (Beer-Lambert) son exactos en cualquier vista, el fondo de 1,1 a 2,2 m y la rampa de la playa se ven con su profundidad, y cuesta una sola pasada (la transmisión pinta la escena otra vez en un RT).
- Absorción (1/m): luz (0,36; 0,075; 0,05) y vista (0,46; 0,11; 0,075), del orden del agua limpia con algo más de verde y azul. Con los de la v1 el agua salía demasiado oscura con las cáusticas por malla (que, a diferencia de las analíticas, conservan la energía: media 1).
- Reflejo del cielo desde el cubo HDR (lineal, con su Fresnel) y no desde el JPG del fondo (ya con tono): el RT del reflejo se limpia con alfa 0 y se compone sobre el entorno.
- Ondas: C = 0,62 m/s (ondas de gravedad de 20-40 cm), amortiguación 0,42/s; paso fijo con margen CFL (máximo 4 por fotograma). FloatType con `EXT_color_buffer_float` + `OES_texture_float_linear`; si no, HalfFloat.
- Peso: gresite a 1k en escritorio (es lo que se mira de cerca) y todo lo demás a 512 (con la cámara a 8-15 m la densidad sobra); la obra (tierra, talud, gunita, ferralla) se carga al acercarse a su sección.
- Tope de radiancia de `opaque_fragment` (64): se deja aunque el núcleo ya sanea el bloom; tras la exposición los destellos ya salen blancos y así el bloom no recibe picos de 65504.

Etapa 3:

- **Rebobinado en vez de velo**: el velo blanco tapaba justo el momento en que la piscina terminada se convierte en solar; deshacerla hacia atrás cuenta lo mismo («así se llega hasta aquí») y no corta la escena.
- **La obra depende solo de P**: nada de tiempos acumulados ni estados que dependan del camino; el scroll hacia arriba la deshace exactamente y las capturas con `?fase=` son deterministas. Las partículas (polvo, gunita, chorro) solo usan el reloj para moverse, no para existir.
- **Time-lapse sin recomponer el entorno**: gira el fondo y la luz directa y baja la intensidad con las nubes; el IBL (cubo del mezclador) no gira porque recomponerlo cada fotograma cuesta 36 pasadas. La luz directa manda en las sombras, que es lo que se lee.
- **Chapuzón en la GPU y función del instante del impacto** (no partículas con estado en la CPU): cuesta una llamada de dibujo y la foto con el reloj congelado es exacta en cualquier nivel. Recuento por nivel: 300/300/1000/3000 gotas.
- **Profundidad de campo solo a ras de agua** (chapuzón de la obra), a media resolución y con el rango de foco abierto mientras la cámara baja: en el resto de planos no aporta y emborronaría el texto del pavimento y el jardín.
- **Tumbonas**: de las dos salidas que proponía el coordinador se ha elegido encuadrar el chapuzón para que no dominen (cámara a ras de agua junto al flotador: las tumbonas quedan fuera o desenfocadas). Cambiar las tumbonas de cajas por un modelo queda para la etapa 4.
- **Focos de noche sin sombras**: tres mapas de sombra más (uno por foco) no compensan; la luz atraviesa algún objeto pero los receptores (sombrilla, pretil, palmera) están a la vista del agua. Siempre en la escena con intensidad 0 de día para no recompilar al hacerse de noche; en móvil, dos. La luz de ambiente del LED (`luzPiscina`) baja de 9 a 6 cuando hay focos.
- **Cookie de cáusticas de la propia piscina** y no una textura fija: se mueve con la brisa, el flotador y el chapoteo, como la luz de verdad. Tope de 7 (frente a 40 en el fondo) para que no queden puntos que deslumbren.
- **Orden del encendido**: en corro (cerca y fondo del lado del solárium, fondo y cerca del otro lado), 0,34 s entre focos; el último es el que ilumina el pretil, que queda como remate.
- **Chapoteo por paredes y no un vaivén fijo**: la v1 lanzaba siempre el mismo vaivén de punta a punta; ahora la onda sale de la pared que se mueve, en su sentido y con su fuerza (0,05 m por metro de desplazamiento, tope 1,6 cm por impulso; hasta 24 impulsos por paso).
- El turquesa del agua aprobado por el coordinador no se toca: la ola de teselas y la turbidez del llenado vuelven siempre al mismo color.

## Cómo capturar cada estado

Siempre con `?calidad=alta` y el reloj fijo (`?t=5`), y `--eval-file=tools/nube/esperar-3d.js` (espera a `senalarListo`):

- Portada: `?calidad=alta&t=5`
- Configurador: `&vista=jardin|arriba|agua|mar` (desplaza la página a «Diseña tu piscina» y pulsa la vista). Diseño: `&tipo=clasica|desbordante|cascada|playa&largo=8&ancho=4&prof=1.6&gresite=blanco|azul|turquesa|arena|grafito&coronacion=piedra-clara|piedra-arena|madera&extras=led,escalera,cascada,bombaCalor`
- Obra: `&fase=0..8` (decimales: `&fase=4.5`; desplaza la página a esa fase)
- Hora: `&hora=mediodia|dorada|azul|noche`; `&noche` = noche con el LED encendido
- Sol: `&azimut=grados` (todas las horas de día; para probar encuadres y sombras)
- Nivel: `&calidad=baja|media|alta` o `&nivel=1|2|3` (sin el parámetro, el que detecta el núcleo: con SwiftShader, 1)
- Otros: `&tono=agx` (comparación; se descartó), `&debug` (deja el contexto en `window.AQF_P5`), `&seccion=disena|obra`, `&sin3d` (respaldo)
- Con `?hora=` no se precarga ninguna otra hora. Estados de referencia de esta etapa: portada; `&vista=jardin` con cada `&hora=`; `&vista=jardin&noche`; `&vista=arriba`; `&vista=mar`; `&fase=1`, `&fase=1.3`, `&fase=4.5` y `&fase=7`.
- Agua: `&chapuzon=s` (con el reloj fijo: las ondas del chapuzón del flotador de hace s segundos; sin él, solo brisa, vaivén y cascada de los últimos 2,4 s).
- Estados de referencia de la etapa 2 (en `?calidad=alta&t=5&limpio`): `&vista=jardin`; `&vista=jardin&noche&extras=led`; `&vista=agua` (refracción, reflejo plano y cáusticas de cerca); `&vista=arriba`; `&vista=mar&tipo=desbordante`; `&vista=jardin&tipo=cascada&chapuzon=1.2`; `&vista=jardin&tipo=playa`; `&vista=agua&coronacion=madera&gresite=blanco`; `&vista=arriba&gresite=grafito&tipo=playa`; obra `&fase=1.8` (excavación), `&fase=2.7` (ferralla), `&fase=3.5` (gunita tapando la ferralla) y `&fase=6.5` (llenado); nivel 1: `&calidad=baja&vista=jardin` y `&vista=agua`.

Etapa 3 (obra, chapuzón y configurador vivo). Con `?debug` la página deja en `window` dos ayudas: `AQF_P5` (el contexto `S`) y `AQF_P5_ir({...})`, que coloca la página y espera a que el fotograma esté completo (sirve en la consola y en capturas de varios estados en una sola carga):

- `AQF_P5_ir({ fase })`: obra en la fase P (0-8, con decimales); `{ seccion: 'portada' | 'disena' | 'intro', intro }`: portada, configurador o la entrada a la obra (con `intro` de 0 a 1, el rebobinado); `{ vista }`: vista del configurador; `{ t }`: reloj; `{ chapuzon: s }`: chapuzón de hace s segundos; `{ led: s }`: LED encendidos hace s segundos (con 0,2 solo el primero, con 0,55 dos, con 3 todos); `{ rebose: s }`: desbordante elegida hace s segundos.
- Por URL: `?calidad=alta&t=5&limpio&fase=P` y `&chapuzon=s` (el chapuzón con el reloj fijo), `&noche` (noche con LED) y los del configurador.
- Estados de referencia de la etapa 3 (`?debug&limpio&t=5&nivel=3`, 1440; y `nivel=2` a 390): fases 0,5 (estacas y cordel), 0,9 (trazo), 1,5 (excavación con polvo), 2,4 y 2,8 (ferralla), 3,3 y 3,75 (gunita y boquilla), 4,3 y 4,8 (impermeabilización y placas), 5,4 (coronación y caseta), 6,3 (llenado lechoso con manguera) y 6,8 (agua clara); chapuzón `{ fase: 7.6, chapuzon: 0.12 | 0.25 | 0.45 | 0.9 | 2 }`; rebobinado `{ seccion: 'intro', intro: 0.55 }`; configurador de noche `&noche` con `{ led: 0.2 | 0.55 | 3 }` y vistas `jardin`, `agua` y `mar`; desbordante (pulsar `input[name="tipo"][value="desbordante"]`) con `{ vista: 'mar', rebose: 0.6 }`.
- Ola de teselas a medio camino (con el reloj fijo el cambio es de golpe; se monta a mano):
  `const S = AQF_P5, u = S.matVaso.userData.u; ['TA','TB','TC','Junta'].forEach(k => u['u'+k+'0'].value.copy(u['u'+k].value)); document.querySelector('input[name="gresite"][value="arena"]').click(); await AQF_P5_ir({}); u.uOlaG.value.set(S.reloj.t - 0.55, S.marco.x0, S.marco.L, 1); await AQF_P5_ir({});`
- Chapoteo: solo en tiempo real (sin `?t`): cambiar un deslizador (`#cfg-largo`, evento `input`) y capturar a los 0,5-1,5 s desde `vista=agua`.

## Coste y peso por nivel

Pasadas por fotograma (además del pintado de la escena, unas 150 mallas, y la lámina de agua transparente):

| Nivel | Quién | Pasadas | Sombras | Cielo (descarga) | JS 3D (gzip) | Total 3D aprox. |
|---|---|---|---|---|---|---|
| 0 | sin WebGL2, `file://`, `?sin3d` | ninguna (foto + SVG) | — | — | — | 0 |
| 1 | WebGL por software, equipos justos | pintado directo con tono (sin RT; MSAA del lienzo salvo software) | 1024, PCF radio 2-6 | HDR 512 (0,30-0,37 MB) + fondo 2k (44-120 KB) | three 197 KB + núcleo 16 + escena 52 = ~265 KB | ~0,7 MB |
| 2 | móvil, GPU integrada | escena a RT HalfFloat + N8AO a media resolución + bloom (cadena de mips) + tono + SMAA | 1536 | móvil: HDR 512 + fondo 2k; escritorio: HDR 1k (1,1-1,4 MB) + fondo 2k | + postprocessing 115 KB + n8ao 107 KB = ~490 KB | móvil ~1 MB; escritorio ~2 MB |
| 3 | escritorio con GPU | como el 2 con N8AO completa (calidad media) y SMAA alto | 2048 | HDR 1k + fondo 4k (150-347 KB) | ~490 KB | ~2,2 MB |

- Sombras: un mapa (luz direccional del sol o la luna), solo se repinta cuando algo cambia (`autoUpdate` apagado).
- Cambio de hora: el mezclador repinta 6 caras × 6 niveles de un cubo de 256 cada fotograma de la transición (1,8 s); quieto, nada. El fondo es un triángulo a pantalla completa.
- Gobernador (con histéresis del núcleo): quita AO → reflejos (`uDetalle`) → bloom → ondas/cáusticas → DPR ×0,75 → DPR 1. Presupuesto 16,7 ms (escritorio) o 33,3 ms (móvil).
- Tiempos medidos con SwiftShader (sin GPU, 4 CPU): nivel 3 forzado a 1440, primer fotograma 2,0-2,1 s (`aqf:3d-listo`) y listo para captura 5,4-5,6 s con el HDR; nivel 1 sin forzar a 390, primer fotograma 1,5 s y listo 4,2 s; noche (procedural) 1,8 s. La fluidez real hay que mirarla en el PC del usuario (`--gpu`) y en un móvil.
- Antes: three r170 por CDN (~170 KB gzip) y un solo script; sin HDR ni posproceso.

Agua (etapa 2), además de lo anterior:

| Nivel | Ondas (ping-pong) | Cáusticas | Reflejo plano | Lámina (trazado por píxel de agua) |
|---|---|---|---|---|
| 1 | 64 × 32 (si hay RT flotante) | analíticas en la lámina (sin pasada) | no (solo el cubo HDR) | 6 tramos + 6 bisecciones |
| 2 | 128 × 64 | rejilla 128 × 64 → mapa 512 × 256 HalfFloat | ½ resolución, capa 0 | 10 tramos + 6 bisecciones |
| 3 | 256 × 128 | rejilla 192 × 96 → 1024 × 512 (móvil: como el 2) | ½ resolución, capa 0 | 10 tramos + 6 bisecciones |

- Estimación en GPU de escritorio media (sin medir: aquí no hay GPU): ondas < 0,05 ms (un paso de 32 768 píxeles por fotograma a 60 fps); cáusticas 0,2-0,4 ms (37 000 triángulos aditivos); reflejo 1-2 ms (la escena de la capa 0, ~60 llamadas, a ½); lámina 0,5-1 ms a 1440 (solo los píxeles de agua). En total, unos 2-4 ms en el nivel 3; el gobernador quita primero el reflejo y luego cáusticas y ondas.
- Memoria de GPU: RT de ondas 2 × 0,5 MB (256 × 128 × 16 B), cáusticas 4 MB, reflejo ~2,6 MB a 1440; texturas ~16 MB el gresite 1k (con mipmaps) y ~1,3 MB cada mapa de 512.
- Texturas CC0 descargadas: al entrar, escritorio ~1,26 MB (gresite 1k + encalado, lona, tarima, travertino, caliza y césped a 512) y móvil o nivel 1 ~0,98 MB (gresite a 512); al llegar a la obra, +1,04 MB (gunita, talud, tierra, acero). Total 3D al entrar: escritorio ~3,4 MB (JS ~490 KB + HDR 1k + fondo 4k + texturas) y ~4,4 MB con la obra; móvil ~1,9 MB y ~2,9 MB con la obra.
- Con SwiftShader (sin GPU, 4 CPU): nivel 3 forzado a 1440, primer fotograma 2,6-2,7 s y listo para captura 7-8 s (las texturas, el HDR y la preparación determinista de las ondas); nivel 1 sin forzar, listo 6-7,5 s.

Etapa 3, además de lo anterior (estimaciones en GPU de escritorio media; aquí no hay GPU):

| Pieza | Nivel 1 | Nivel 2 | Nivel 3 | Cuándo cuesta |
|---|---|---|---|---|
| Gotas del chapuzón (cuadrados instanciados, 1 llamada) | 300 | 1000 | 3000 | 2,9 s tras cada chapuzón |
| Corona (cilindro abierto, 1 llamada) | 48 × 8 | 96 × 8 | 96 × 8 | 0,6 s tras el impacto |
| Profundidad de campo (CoC + desenfoque a ½) | — | sí | sí | solo con la cámara a ras de agua en la obra, ~0,5-1 ms |
| Polvo de la excavación / niebla | — | 44 / 27 | 64 / 39 | fases 1-2 |
| Gunita (partículas del chorro) | — | 180 | 280 | fase 3-4 |
| Ferralla (barras instanciadas, 1 llamada) | sí | sí | sí | fases 2-4 |
| Cookie de los focos LED (la malla de cáusticas otra vez) | — | 256² | 512² (móvil 256²) | de noche con LED, ~0,1-0,2 ms |
| Focos LED (`SpotLight` con cookie) | — | 3 (móvil 2) | 3 | siempre en los materiales de three; de día con intensidad 0 |

- Ola de teselas, chapoteo, rebose y encendido secuencial: unos uniformes; nada de pasadas nuevas. Impulsos de las ondas: hasta 24 por paso (antes 12), un bucle por píxel de una textura de 256 × 128 como mucho.
- Los tres focos añaden a cada píxel de los materiales de three tres luces con su lectura de textura (≈ 0,3-0,6 ms a 1440 en escritorio); el gobernador no los quita (si hiciera falta, sería el primer escalón de la etapa 4). Unidades de textura: el programa que más usa es el del vaso, con 13 (sus 7 mapas de gresite y obra, entorno, sombra y los 3 cookies), por debajo de las 16 que garantiza cualquier móvil con WebGL2 (en móvil, 12).
- Time-lapse de la obra: girar el fondo y la luz (sin recomponer el entorno); el mapa de sombras se repinta mientras gira el sol.
- Peso: JS de la escena 100,8 KB gzip (76,2 KB al final de la etapa 2: +24,5 KB, sobre todo `faenas.js` 8,4 KB, `chapuzon.js` 3,5 KB y `luces.js` 1,4 KB) más las líneas gruesas de three (`LineSegments2`, `LineSegmentsGeometry`, `LineMaterial`: 6 KB gzip); la profundidad de campo va en el paquete de postprocessing que ya se cargaba. Ninguna textura nueva: total 3D al entrar, escritorio ~3,4 MB y móvil ~1,9 MB (con la obra, ~4,4 y ~2,9 MB), dentro de los 8-10 MB y ~3 MB del encargo.
- Con SwiftShader (sin GPU), nivel 3 forzado a 1440: listo para captura en 8-10 s; cada estado de `AQF_P5_ir` en 6-9 s. Nivel 2 a 390: listo en ~6 s y 1,5-2,5 s por estado.

## Pendiente

- Encuadre de «Desde el mar» (el muro ocupa un cuarto del cuadro).
- Coreografía de horas: hoy la obra es de día (con su time-lapse) y el configurador pasa a la noche con el LED; una hora dorada para el chapuzón final o la portada sería una decisión de la etapa 4.
- Sombrilla vista desde arriba (vista «Jardín»): las cáusticas de su foco caen bajo la tela y desde arriba no se ven; una tela algo translúcida (luz que pasa) las dejaría intuir.
- El rebose de la desbordante se ve sobre todo en «Desde el mar» (lámina que cae); desde el jardín, de noche, la espuma del borde apenas se distingue.
- La ola de teselas no tiene versión para el respaldo sin texturas del nivel 1 en `file://` (allí no hay 3D: no aplica).
- De la nota del coordinador, aún sin hacer: lavanda de esferas (atlas de follaje del registro), tumbonas de cajas, brizna de cerca en el césped (atlas `briznas-cesped`) y transición del césped a la tierra.
- Agua del canal del desbordante: un `MeshStandardMaterial` turquesa plano; mejor con la óptica de la lámina (es pequeño en cuadro).
- Las cáusticas de la rampa de la playa (20-40 cm de agua) casi no se enfocan con la brisa de 0,2-0,6 m: es lo físico, pero un rizo más corto daría más vida a la zona poco honda.
- Medir en GPU real (PC del usuario y móvil): fps por nivel, coste del reflejo y de las cáusticas y si el gobernador baja escalones sin motivo.

## Créditos de código

- Hash entero «lowbias32» de Chris Wellons (hash-prospector, dominio público): GLSL del núcleo y `base.js` (JS).
- mulberry32 (Tommy Ettinger, dominio público): `aleatorio()` en `base.js`.
- Cáusticas por razón de áreas (intensidad = 1/|det J| del mapa de refracción), el principio de «WebGL Water» de Evan Wallace (MIT); aquí analíticas con el hessiano del oleaje (`base.js`, implementación propia).
- GGX / Trowbridge-Reitz para el destello del sol en la lámina (fórmula pública). Tono neutro de Khronos (el de three, MIT) y su inversa numérica propia.
- Convenio equirectangular, giro del fondo y PMREM: los de three.js (MIT) y del núcleo; el mezclador imita los niveles de `PMREMGenerator` (r187).
- «WebGL Water» de Evan Wallace (2011, MIT, https://github.com/evanw/webgl-water): cáusticas por malla proyectada con razón de áreas por derivadas de pantalla (`causticas.js`) y trazado del rayo refractado contra la caja de la piscina (`optica.js`). Implementación propia: perfil variable del vaso con la rampa, peldaños, rebosadero, paredes con el «suelo virtual», mezcla con la brisa analítica.
- Plano de recorte oblicuo de Eric Lengyel («Oblique View Frustum Depth Projection and Clipping», 2005) como en `Reflector.js` de three.js (MIT): `reflejo.js`, código propio.
- Fresnel de Schlick (1994), Beer-Lambert y ecuación de onda con Euler semiimplícito: fórmulas públicas, código propio (`optica.js`, `olas.js`).
- Texturas CC0 (fichas y autores en `assets/3d/CREDITOS.md`): ambientCG Tiles132A (gresite), Travertine009 (coronación y piedras del camino), Tiles143 (pavimento), Plaster001 (encalado), Fabric062 (lona), Grass005 (césped), de Lennart Demes; Poly Haven wood_planks (tarima) y excavated_soil_wall (talud) de Amal Kumar, rough_concrete (gunita) de Dimitrios Savva, brown_mud_dry (tierra) de Rob Tuytel y rust_coarse_01 (ferralla) de Dimitrios Savva y Rico Cilliers.

- Etapa 3: interpolación de Hermite con tangentes de Catmull-Rom y limitador monótono de Fritsch y Carlson («Monotone Piecewise Cubic Interpolation», SIAM J. Numer. Anal., 1980): fórmulas públicas, código propio (`camara.js`). `Linea` y curvas del núcleo `aqf3d` (código del proyecto). Líneas gruesas `LineSegments2`/`LineMaterial` de three.js (MIT, en `vendor/`). Profundidad de campo: `DepthOfFieldEffect` de pmndrs/postprocessing (Zlib, en `vendor/`). Cookie de `SpotLight` (`.map`) de three.js. Trayectorias balísticas, corona, espuma, chapoteo por paredes, ola de teselas y encendido secuencial: código propio. Catenaria del cordel: coseno hiperbólico, fórmula pública.

## Peticiones al coordinador

- Ninguna por ahora.

**Nota del coordinador (revisión de las capturas de la etapa 1):** el cielo, el mar y la luz ya se leen reales (el
mar con el reflejo del HDR es lo mejor del cuadro). Lo que más delata «juego de bajo coste» ahora, por orden de cuánto
se ve en portada y configurador: el césped verde liso (ocupa un tercio de la pantalla: brizna o textura CC0 con
variación de tono, algo de rugosidad y transición a la tierra), las piedras del camino como discos blancos planos
(piedra con textura, encajadas en el césped y con su sombra de contacto), el seto de lavanda hecho de esferas y
las tumbonas de cajas. Hay recursos CC0 en el registro para casi todo (atlas de briznas y follaje, gazanias,
macetas, mesa y sillas): úsalos en las etapas 2-4 antes de inventar geometría.

**Respuesta del coordinador (petición del Inf en HalfFloat):** hecho en el núcleo. `crearPosproceso` sanea lo que entra
al bloom (NaN → 0 y tope de 256 en las unidades de la escena; se cambia con `bloom: { tope }`) y el paso del tono
convierte un píxel con Inf en blanco y uno con NaN en negro en vez de extenderlo. El tope de `opaque_fragment` de
`render.js` ya no hace falta para evitar la pantalla negra; quitarlo o dejarlo es decisión de P5 (a 64 también
recorta los destellos del sol en la imagen, no solo en el bloom).

**Nota del coordinador (revisión de las capturas de la etapa 2, para la etapa 3):** el agua ya es de verdad
(cáusticas, refracción y ondas a ras de agua) y el turquesa encaja con la marca: déjalo así y no lo oscurezcas más. La
noche con LED y el reflejo de la luna también funcionan. (1) La vista «A ras de agua» y el chapuzón ponen las tumbonas
en el centro del cuadro y siguen siendo cajas con cojines amarillos: haz ya unas tumbonas dignas (estructura de
aluminio con tubo redondeado, cojín con bisel y tela CC0) o encuadra el chapuzón para que no manden. El resto del
jardín (lavanda de esferas, piedras, mar con estrías) es de la etapa 4. (2) El chapuzón es el momento estrella: que sea
espectacular también a 390 y que con movimiento reducido quede un fotograma fijo bonito. (3) En la obra, cada fase con
su «plano bonito» (cordel, excavación con polvo, ferralla, gunita húmeda, gresite en ola, llenado). (4) Guarda por
subtarea (commit y «Estado y siguiente paso»): el primer intento de la etapa 3 se cortó por el límite de uso antes de
guardar nada.
