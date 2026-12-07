# Diario de la mejora 3D · Propuesta 5 «Tu primer chapuzón»

Memoria entre etapas (4 etapas: 1 base, cielo, IBL y posproceso · 2 materiales y agua · 3 coreografía · 4 acabado). Léelo entero antes de tocar `05-tu-primer-chapuzon/`. Lo escribe cada agente al terminar su etapa (o al cortarse).

## Estado y siguiente paso

- **Etapa 1 en curso** (base, cielo con horas, IBL y posproceso). Hecho y guardado: módulos ES con three 0.187, arranque diferido, cielo HDR por horas con mezclador de entorno, sol medido con sombras, materiales del vaso, agua y mar con la luz nueva, posproceso del núcleo y parámetros deterministas.
- Siguiente paso: ajustar la hora dorada y el LED de noche, comparar AgX y neutro, capturas a 390 y con movimiento reducido, medir el nivel 1 (SwiftShader sin forzar) y cerrar el diario.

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

## Decisiones

- Azimut del sol (grados de `atan2(z, x)`; +z es el mar y la cámara de portada mira hacia 61°): mediodía 115° (contraluz de tres cuartos por la derecha, sobre el mar, como en la Costa del Sol: las sombras vienen hacia la cámara y se ven), dorada 80° y azul 75° (delante, sobre el mar), luna 51° y 8,6° de altura (su camino en el mar se ve desde el configurador). Con el sol detrás de la cámara (lo que había) las sombras se escondían detrás de los objetos y la casa quedaba a contraluz en «Desde el mar».
- La hora dorada y la azul tienen el sol velado (el núcleo no encuentra disco que quitar): luz direccional mínima (`solMin`) para conservar sombras largas.
- La noche sigue la lógica de antes (LED encendido, fuera de la obra, salvo «Ver de día»); `?hora=` la fija para capturas. La coreografía de horas por fase es de la etapa 3.
- Tono: neutro de Khronos por defecto (respeta el color del gresite); `?tono=agx` para comparar.

## Cómo capturar cada estado

Siempre con `?calidad=alta` y el reloj fijo (`?t=5`), y `--eval-file=tools/nube/esperar-3d.js` (espera a `senalarListo`):

- Portada: `?calidad=alta&t=5`
- Configurador: `&vista=jardin|arriba|agua|mar` (desplaza la página a «Diseña tu piscina» y pulsa la vista). Diseño: `&tipo=clasica|desbordante|cascada|playa&largo=8&ancho=4&prof=1.6&gresite=blanco|azul|turquesa|arena|grafito&coronacion=piedra-clara|piedra-arena|madera&extras=led,escalera,cascada,bombaCalor`
- Obra: `&fase=0..8` (decimales: `&fase=4.5`; desplaza la página a esa fase)
- Hora: `&hora=mediodia|dorada|azul|noche`; `&noche` = noche con el LED encendido
- Otros: `&tono=agx`, `&debug` (deja el contexto en `window.AQF_P5`), `&seccion=disena|obra`

## Coste y peso por nivel

(se completa al cerrar la etapa)

## Pendiente

- Etapa 1: hora dorada (más sol), LED de noche (sobreexpuesto), AgX frente a neutro, QA a 390 y con movimiento reducido, nivel 1 sin forzar.

## Créditos de código

- Hash entero «lowbias32» de Chris Wellons (hash-prospector, dominio público): GLSL del núcleo y `base.js` (JS).
- mulberry32 (Tommy Ettinger, dominio público): `aleatorio()` en `base.js`.
- Cáusticas por razón de áreas (intensidad = 1/|det J| del mapa de refracción), el principio de «WebGL Water» de Evan Wallace (MIT); aquí analíticas con el hessiano del oleaje (`base.js`, implementación propia).
- GGX / Trowbridge-Reitz para el destello del sol en la lámina (fórmula pública). Tono neutro de Khronos (el de three, MIT) y su inversa numérica propia.
- Convenio equirectangular, giro del fondo y PMREM: los de three.js (MIT) y del núcleo; el mezclador imita los niveles de `PMREMGenerator` (r187).

## Peticiones al coordinador

- Ninguna por ahora.
