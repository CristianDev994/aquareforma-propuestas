# Diario de la mejora 3D · Propuesta 5 «Tu primer chapuzón»

Memoria entre etapas (4 etapas: 1 base, cielo, IBL y posproceso · 2 materiales y agua · 3 coreografía · 4 acabado). Léelo entero antes de tocar `05-tu-primer-chapuzon/`. Lo escribe cada agente al terminar su etapa (o al cortarse).

## Estado y siguiente paso

- **Etapa 1 terminada** (base, cielo con horas, IBL y posproceso). Módulos ES con three 0.187 por el mapa común, arranque diferido, niveles 0-3 con gobernador, cielo HDR por horas con mezclador de entorno, sol medido con sombras, materiales del vaso, agua y mar con la luz nueva, posproceso del núcleo, parámetros deterministas y rótulo «Recreación 3D ilustrativa». QA a 1440 y 390, con movimiento reducido y con `file://`: consola limpia.
- **Etapa 2 terminada** (agua física, ondas, cáusticas y materiales PBR). Lámina con óptica trazada (refracción contra el vaso real, Fresnel, reflejo plano, sombras, Beer-Lambert, espuma), ondas en la GPU con impulsos, cáusticas por malla en suelo y paredes, gresite PBR con junta hundida y esmalte, y texturas CC0 en coronación, pavimento, tarima, encalado, lona, césped, piedras del camino, tierra, gunita y ferralla. QA a 1440 y 390, con movimiento reducido y con `file://`: consola limpia.
- **Etapa 3 en curso** (obra realista, chapuzón y configurador vivo). Guardado 1: la obra ligada al scroll ya tiene sus faenas (`js/escena/faenas.js`: estacas que se clavan, cordel en catenaria, trazo de yeso, polvo, gunita con manguera y boquilla, manguera de llenado con chorro y turbidez que se aclara), excavación irregular con rampa de avance (desplazamiento en el vértice, también en la sombra), ferralla que crece por barras, gunita húmeda que seca, gresite en placas de 30 × 30 cm colocadas en ola, caseta que se monta por paneles, cámaras por fase con Hermite/Catmull-Rom sobre `encuadrar()`, micromovimiento en la portada y rebobinado en vez del velo. API de depuración `AQF_P5_ir(...)` con `?debug`.
- Guardado 2: planos de la obra afinados (ferralla de 22 mm que se lee, polvo terroso, agua lechosa al llenar, boquilla y frente de gunita a la vista, impermeabilización desde arriba, frente de placas de cerca), time-lapse de la obra (el sol barre el solar y pasan nubes, sin contador), rectángulo claro bajo el panel del configurador (desplazamiento en un envoltorio interior con `clip-path`) y halo del título de la obra a todo el ancho en móvil. Chapuzón nuevo (`js/escena/chapuzon.js`): corona, 300/1000/3000 gotas, rocío y chorro central en la GPU en función del instante del impacto, espuma en anillo y pulso de cáusticas (optica.js), flotador que se aplasta y rebota, cámara a 2,6 m del punto de caída y profundidad de campo (nivel ≥ 2). Tangentes de la cámara con límite de Fritsch-Carlson (sin pasarse de la clave).
- Guardado 3: configurador vivo. Ola de teselas al cambiar el gresite (cada tesela cambia entera, de la zona de pie a la honda, con un destello; uniformes `uTA0…` y `uOlaG`), chapoteo al cambiar medidas o tipo (cada pared que se mueve empuja el agua como una pala; la profundidad hace «respirar» el centro), rebose al elegir la desbordante (lámina que cae más gruesa, espuma en el borde y el seno del agua que se va) y noche con LED: los cuatro focos del vaso se encienden uno tras otro con un destello y cada uno lleva un `SpotLight` con cookie de cáusticas de la propia piscina (`js/escena/luces.js`, `renderFocos()` en `causticas.js`) sobre la sombrilla, el pretil y el tronco de la palmera. Con movimiento reducido, todo de golpe.
- **Siguiente paso:** QA a 1440/390/movimiento reducido/`file://` y diario completo (hecho, decisiones, cómo capturar, coste, pendiente, créditos).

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

## Pendiente

- Etapa 3 (coreografía): qué hora acompaña a cada momento (portada, configurador, fases de obra) y precargar solo esas; encuadre de «Desde el mar» (el muro ocupa un cuarto del cuadro); el chapuzón del flotador como momento (hoy cae al entrar, a los 0,9 s).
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
