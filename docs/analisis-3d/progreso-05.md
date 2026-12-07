# Diario de la mejora 3D · Propuesta 5 «Tu primer chapuzón»

Memoria entre etapas (4 etapas: 1 base, cielo, IBL y posproceso · 2 materiales y agua · 3 coreografía · 4 acabado). Léelo entero antes de tocar `05-tu-primer-chapuzon/`. Lo escribe cada agente al terminar su etapa (o al cortarse).

## Estado y siguiente paso

- **Etapa 1 terminada** (base, cielo con horas, IBL y posproceso). Módulos ES con three 0.187 por el mapa común, arranque diferido, niveles 0-3 con gobernador, cielo HDR por horas con mezclador de entorno, sol medido con sombras, materiales del vaso, agua y mar con la luz nueva, posproceso del núcleo, parámetros deterministas y rótulo «Recreación 3D ilustrativa». QA a 1440 y 390, con movimiento reducido y con `file://`: consola limpia.
- **Siguiente paso: etapa 2 (materiales y agua).** Empezar por lo anotado en «Pendiente»: lámina de agua con refracción y profundidad (hoy es una película de color sobre el fondo), relieve del encalado y del pavimento con texturas CC0 del registro, césped y agua que cae.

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

## Decisiones

- Azimut del sol (grados de `atan2(z, x)`; +z es el mar y la cámara de portada mira hacia 61°): mediodía **150°** (sol de tarde por la derecha y algo sobre el mar, el del suroeste en la Costa del Sol), dorada 80° y azul 75° (delante, sobre el mar), luna 51° y 8,6° de altura (su camino en el mar se ve desde el configurador). Probados con `?azimut=` en portada, jardín y «Desde el mar»: con el sol detrás de la cámara (lo que había, 241°) las sombras se esconden detrás de los objetos; a 115° (contraluz) el fondo del vaso queda en sombra y el agua se ve oscura y el muro encalado de «Desde el mar» satura; a 200° vuelve a no haber sombras. A 150° el agua se ve turquesa con cáusticas, la sombra de la palmera, las tumbonas y la sombrilla se leen y el muro no quema.
- La hora dorada y la azul tienen el sol velado (el núcleo no encuentra disco que quitar): luz direccional mínima (`solMin`) para conservar sombras largas.
- La noche sigue la lógica de antes (LED encendido, fuera de la obra, salvo «Ver de día»); `?hora=` la fija para capturas. La coreografía de horas por fase es de la etapa 3.
- Tono: neutro de Khronos por defecto (respeta el color del gresite); `?tono=agx` para comparar.

- Tono: **neutro**. Comparado con AgX en la vista cenital (`?vista=arriba&tono=agx`): AgX apaga el turquesa del gresite y el amarillo de la sombrilla y el flotador (paleta de la marca); el neutro los respeta y comprime igual las luces altas.
- Hora dorada: el HDR (kloppenheim_06) es un atardecer nublado con el sol velado; se mantiene su cielo y su color de sol medido (naranja), pero el sol se refuerza (`solMin` 16) y el IBL baja al 72 %: licencia artística para que se lea «hora dorada» (sombras largas, mar dorado).
- El HDR de 512 en móvil da la misma exposición que el de 1k (0,618 frente a 0,617): el sol medido se conserva.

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

## Pendiente

- Etapa 2 (materiales y agua): la lámina es una película de color (alfa 0,34-0,93) sobre el fondo: refracción, profundidad según el ángulo de vista y espuma; encalado plano (el muro de la terraza ocupa mucho cuadro en «Desde el mar») y pavimento: texturas CC0 del registro (relieve de la caliza y el travertino); césped sin brizna; agua que cae y desbordante.
- Etapa 3 (coreografía): qué hora acompaña a cada momento (portada, configurador, fases de obra) y precargar solo esas; encuadre de «Desde el mar» (el muro ocupa un cuarto del cuadro).
- Medir en GPU real (PC del usuario y móvil): fps por nivel y si el gobernador baja escalones sin motivo.

## Créditos de código

- Hash entero «lowbias32» de Chris Wellons (hash-prospector, dominio público): GLSL del núcleo y `base.js` (JS).
- mulberry32 (Tommy Ettinger, dominio público): `aleatorio()` en `base.js`.
- Cáusticas por razón de áreas (intensidad = 1/|det J| del mapa de refracción), el principio de «WebGL Water» de Evan Wallace (MIT); aquí analíticas con el hessiano del oleaje (`base.js`, implementación propia).
- GGX / Trowbridge-Reitz para el destello del sol en la lámina (fórmula pública). Tono neutro de Khronos (el de three, MIT) y su inversa numérica propia.
- Convenio equirectangular, giro del fondo y PMREM: los de three.js (MIT) y del núcleo; el mezclador imita los niveles de `PMREMGenerator` (r187).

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
