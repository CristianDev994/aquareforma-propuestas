# Diario · Propuesta 1 · «Bajo el agua»

Memoria entre etapas de la mejora 3D (rama `mejora-3d`). Lo escriben y lo leen los agentes que trabajan en
`01-bajo-el-agua/`. Antes de tocar nada: este diario, `docs/traspaso-3d.md` (§4, §5, §6 · Propuesta 1, §8),
`docs/analisis-3d/01-bajo-el-agua.md` y `docs/conceptos/01-bajo-el-agua.md`.

## Estado y siguiente paso

- **Etapa 1 de 4 (base, piscina trazada y óptica): terminada.**
- **Etapa 2 de 4 (superficie viva, cáusticas físicas, logo y posproceso): terminada.** En los equipos que
  pueden pintar en texturas de media precisión (casi todos con WebGL2), el motor está en **modo físico**:
  la superficie es una simulación de ondas en la GPU (gotas, estela continua del puntero y chapoteo del
  scroll) sumada al oleaje analítico; las cáusticas salen de una malla de la superficie que refracta el sol
  y se proyecta en el fondo y en las paredes (razón de áreas, técnica de «WebGL Water»); el logo del fondo es
  un campo de distancias generado desde el SVG de la cabecera, con teselas finas y cortadas en el contorno;
  el posproceso suma bloom, SMAA (escritorio) y grano, y la escala dinámica pasa por un pase de nitidez
  propio. Sin esas texturas: **modo analítico** (lo de la etapa 1, con el logo nuevo).
- **Etapa 3 de 4 (intro, orillas, rayos, partículas, sombras): terminada.** Por subtarea (un commit por
  cada una):
  1. *Orillas: hecho.* El agua está 15 cm (`?borde=`) por debajo del plano de la página, que es el de la
     coronación (el DOM). Las paredes van pegadas a la línea ondulada de cada orilla (misma `ola()`, con su
     semilla; las de la cabecera y el pie, rectas): entre la coronación y el agua asoma la pared seca en
     perspectiva (0 px en el centro de la ventana, ~25 px en los bordes) con la cenefa oscura, el canto en
     sombra, la franja mojada y, en la pared al sol, el reflejo de las cáusticas; el menisco es una línea de
     un px del dispositivo; debajo sigue la pared por el agua (el quiebro de la refracción sale solo, la
     rejilla es continua). La coronación hace sombra en el agua y en el fondo (ondulada). El chapoteo sube
     el agua en una pared y la baja en la otra (oscilador en la CPU, determinista) y deja espuma pegada a
     la pared (fbm + celular) que se deshace en ~1 s; con el scroll muy rápido, también. Dolly «se hace más
     hondo»: el vaso que entra por abajo empieza con el ojo un 60 % más alto (`?dolly=`) y baja al de serie
     cuando su pared de arriba llega al 15 % de la ventana (ligado al scroll; sin él con movimiento
     reducido). El toque y la estela caen en el agua que se ve bajo el dedo (no en la de la página).
     Las salpicaduras de la pared son partículas (4).
  2. *Intro: hecho.* main.js lee la animación
     «emerger» del titular (círculo del clip-path desde la gota, curva `--ease-agua`) y pasa a `Agua.frame`
     `e.intro = {t, x, y, r, xg, yg}`: el frente de luz tiene el mismo centro, radio y curva que el círculo
     del texto (y sigue abriéndose hasta pasar la esquina más lejana). Tras el frente sale el sol (en el 3D,
     la malla de cáusticas no deja entrar luz delante y la vista la enciende donde se mira, en el fondo; en
     el nivel 1, igual con `uFrente`); el frente es una cresta de 5 mm que viaja con él y enfoca un anillo
     de luz; las teselas del logo aparecen cuando las pasa, cada una con su retraso y un destello; en el
     impacto, un anillo de espuma que se abre y se deshace en 0,7 s. `?intro=s` congela la entrada en ese
     instante (CSS incluido) y el agua. Titular legible a 1,1-1,2 s (1440, 390 y nivel 1). La corona de
     gotas, el chorro central y las burbujas del impacto son partículas (4); si el 3D llega después del
     impacto, al relevar al nivel 1 la gota se repite desde que cayó, corona incluida. El sol se enciende en
     1,55 s (antes 1,7): la entrada acaba a 2,45 s.
  3. *Sombras: hecho.* `Agua.sombras(lista)` (motor 3D; el nivel 1 no la tiene y main.js lo comprueba)
     recibe en cada fotograma hasta 16 rectángulos redondeados en px de la ventana, `[cx, cy, semiancho,
     semialto, radio, opacidad, tipo]`: tipo 0 tapa el sol (fotos 0,85, `.plan` y `.plazos` 0,62, paneles
     claros 0,9, bloque del H1 0,32), tipo 1 es la corchera (sombra a puntos de 14 px que con la penumbra
     se vuelve una banda) y tipo 2 solo oscurece el agua detrás de un texto (máscara de legibilidad: H1
     0,22, entradilla 0,2, cabeceras de sección 0,2; borde suave de 24 a 64 px). Las tarjetas están en el
     plano de la página, 15 cm por encima del agua: la luz que cruzó ese plano por su rectángulo no entra
     (en la malla de cáusticas y en la vista, con la penumbra del disco del sol según la profundidad), así
     que la sombra cae donde cae de verdad: ~0,44 m más allá en el fondo de un vaso de 1,5 m con el sol a
     70°, que en pantalla son ~80 px por debajo de la tarjeta y algo más pequeña (está más lejos). Al
     estar a 1,5 m, el agua que hay encima la aclara: oscurece un 20 % el fondo. main.js mide los elementos
     al medir (los `sticky`, en cada fotograma) y manda los que están cerca de la ventana. Con el 3D
     (`.agua-3d` en `<html>`), las sombras CSS de las fotos y de la corchera se suavizan (la de verdad ya
     está en el fondo) y el brillo CSS de las orillas se quita (lo pinta el 3D).
  4. *Rayos y partículas: hecho.* **Rayos** (solo en modo físico): la luz que el agua dispersa hacia el
     ojo se integra a lo largo del rayo de la vista con 12 muestras (8 en nivel 2, 6 en móvil) de la textura
     de cáusticas, con el desfase del ruido azul del núcleo (cambia cada fotograma; fijo con `?t=`). Cada
     muestra lee la cáustica donde la cruza la luz del sol a esa altura (la misma indexación que el fondo),
     con su desenfoque por distancia, y se atenúa con Beer-Lambert en los dos caminos. Se suma la
     desviación respecto a la media (cero de media: los haces no aclaran el agua, la reparten), con
     σ = 0,12 m⁻¹ (`?rayos=`) y nunca por debajo del 40 % de la dispersión de fondo. Detrás del texto no
     hay rayos (tipo 2 de `Agua.sombras`, con el borde suave de la máscara). **Partículas**
     (`agua3d/particulas.js`): un solo dibujo instanciado (720 en escritorio, 310 en móvil) cuyo
     movimiento calcula el sombreador de vértices a partir de dónde, cuándo y con qué velocidad nació cada
     una, así que con `?t=` sale siempre igual y la CPU solo escribe las que nacen. Gotas balísticas con la
     g real (corona, chorro de Worthington en los toques fuertes y penachos de la pared en el chapoteo),
     pintadas como una lente clara con el cielo en el borde y el destello del sol, con estela de 1/150 s;
     burbujas que suben a 18-30 cm/s con vaivén y revientan arriba, plateadas y vistas a través del agua;
     motas en suspensión (300/110) a una fracción de la profundidad, que solo brillan con la luz que les
     llega (más dentro de un haz) y no se ven detrás del texto. Misma proyección que la vista (bajo el
     agua, profundidad aparente z/1,333). Sin partículas con movimiento reducido ni en el nivel 1; el
     gobernador las quita después de los rayos.
- **Etapa 4 de 4 (niveles, respaldos y revisión): terminada.** Por subtarea:
  1. *Niveles: hecho* (commit b91e101). Gobernador con el orden del plan: dispersión → rayos → partículas →
     bloom → **simulación** (malla de cáusticas a la mitad por eje, ¼ de triángulos, y subpasos de 1/60 s)
     → 85 % → SMAA → 70 % → 55 % → **nivel 1** (el nivel 1 recupera su contexto con `restoreContext()`, sus
     métodos vuelven al mismo `window.Agua`, el 3D se funde y se libera). **30 fps en reposo** (main.js:
     3 s sin scroll, puntero ni toques y la entrada acabada; `e.reposo` y los motores no miden esos
     fotogramas). `?recortes=n` deja n escalones recortados para capturarlos (99: nivel 1).
  2. *Respaldos: hecho.* `herramientas/respaldos.js` (un `--eval-file` de qa-shot) renderiza con el motor
     3D, con `?poster` (calidad de escritorio, sin partículas ni grano) y `?t=7.3`, un vaso abierto sin
     paredes ni texto a 1,4 m de hondo (`rfondo=0.6`, `rprof=0.42`: el contraste del texto blanco queda como
     con la imagen de la v1), y `herramientas/respaldos.py` promedia el supermuestreo y escribe AVIF, WebP y
     JPG: horizontal 1600 × 1000 desde 3200 × 2000 (95/120/192 KB) y vertical 780 × 1688 desde 1170 × 2532
     (79/103/170 KB). El CSS elige formato con `image-set()` (JPG antes, para los navegadores sin él) y el
     vertical con `(orientation: portrait)`; solo se descargan sin WebGL. El logo del respaldo no va en la
     imagen (el fondo es fijo y el logo provisional tiene que ser fácil de cambiar): lo pinta el CSS en
     `.hero__mosaico` con el mismo SVG de la cabecera, juntas de gresite encima y máscara con su silueta.
     Primer pintado: el póster no se usa (ver «Decisiones»).
  3. *Final LED en Contacto: hecho.* Cuando la pared del pie (el fondo del último vaso) sube del 98 % al 48 %
     de la ventana, anochece en ese vaso y se enciende un foco LED en el centro de esa pared, a 45 cm bajo el
     agua: luz del foco en el fondo y en las motas, halo por dispersión simple (integral cerrada) y la lente
     con su aro mientras la pared se ve de lado. Ligado al scroll (también con movimiento reducido: fotograma
     fijo de noche); sin rayos de sol ni destellos de noche, así que el final cuesta menos que un vaso de día.
     `?noche=0` lo quita, `?noche=0.8` lo fija y `?led=10` cambia la luz. El nivel 1 no lo tiene.
  4. *Revisión completa: hecho.*
     - **Contratos**, uno a uno (en nivel 3 a 1440 y 390 y en nivel 1): `window.Agua` con sus 12 métodos en
       el 3D (`frame`, `gota`, `ondaEn`, `logo`, `captura`, `sombras`, `mundo`, `redimensionar`,
       `reiniciarMedida`, `estela`, `ahora`, `pedirMedida`) y los 10 del nivel 1 (sin `sombras` ni `estela`,
       que main.js comprueba antes de llamar); `captura()` devuelve la imagen, `gota()` y `ondaEn()`
       responden; los ganchos del DOM (lienzo, gota de la entrada, `.hero__flota`, la pista, los 3 filtros de
       refracción, 6 `.agua-sec`, 5 secos con `data-orillas`, 11 `section[data-prof]`, 10 orillas SVG,
       profundímetro, mosaico y un solo `h1`); `noindex`, 10 metadatos Open Graph, el JSON-LD
       (`HomeAndConstructionBusiness`) y la línea de `propuesta-nav.js`; una sola instancia de three
       (`__THREE__` = 187; ninguna en el nivel 1).
     - **Consola limpia y ninguna petición fallida** en todas las pasadas, a 1440 y 390 con `--shots=8`: por
       defecto (en la nube, nivel 1), nivel 3, movimiento reducido, nivel 1, sin WebGL y file://. Ningún
       objetivo táctil por debajo de 24 × 24 px (WCAG 2.2 AA). Por debajo de 44 px quedan los mismos que en
       la v1, sin cambios: las marcas del profundímetro (30 × 44, solo a partir de 1200 px), las etiquetas
       de los campos del formulario (el objetivo es el campo, de 44 px o más) y la casilla «Es urgente», de
       24 × 24 dentro de su etiqueta, que también la marca.
     - En la pasada del nivel 3 a 1440, las fotos de Piscinas y Obras salen sin pintar: con WebGL por
       software la carga diferida no llega a tiempo. Bajando a Obras y esperando (un `--eval-file` que
       espera a las fotos), las 7 a la vista están completas (5,2 s en cargarse y 2 s en decodificarse) y
       pintadas: no es un fallo de la página. A 390 salen todas.
     - **Enlaces** (`linkcheck`, con la copia arreglada): los 14 del propio sitio, bien; de los 84 externos,
       81 bien y 3 falsos positivos (ver «Peticiones al coordinador»).
     - **Contenido igual que la v1** (`v1-entregada`): los mismos textos y atributos visibles; el `<head>`
       solo añade `importmap.js` y `agua3d.js`. Sin cambios en precios, textos legales ni contacto.
     - **Movimiento reducido:** fotograma fijo por vaso (el ojo en su centro), sin partículas ni nada que se
       mueva solo; el final sale de noche y fijo. **Sin WebGL** (`?nivel=0`): el respaldo nuevo con el logo
       por CSS (contraste en «Hecho por etapa»). **file://:** nivel 1, sin errores.
     - **Teclado:** 40 tabulaciones en orden (saltar al contenido, marca, menú, teléfono, presupuesto,
       profundímetro, botones de la portada…) y el anillo de foco visible en todos (3 px #0A6E9E sobre lo
       claro, turquesa sobre el agua; las fotos del mosaico, con el anillo por encima).
     - **Impresión:** sin agua, lienzos, mosaico, orillas ni profundímetro, y el texto del agua en negro.
       Arreglado en esta revisión: la hoja impresa es estrecha y cogía la regla del móvil que deja sitio al
       logo bajo la portada (≈ 620 px vacíos en la primera hoja), y salía el enlace «Saltar al contenido».

  **Siguiente paso:** nada más de código en esta propuesta. Queda lo que solo se puede ver con GPU real y en
  un iPhone («Pendiente», para el usuario) y lo compartido («Peticiones al coordinador»: capturas del índice,
  `linkcheck.mjs`, el selector al imprimir).
- **8 de diciembre de 2026 · arreglado en el núcleo común** (`assets/3d/nucleo3d.js`). (1) Los iPhone y iPad ya no bajan al nivel 1: `detectarCalidad()` no usa los núcleos ni la memoria que da WebKit (los recorta a 4 o menos) y los deja en el nivel 2 de partida; si no llegan, baja el gobernador. Probado con `tools/verificacion/p1/pw/extra.mjs iphone` en las tres: nivel 2 con 4, 6 y 8 núcleos. (2) Al restaurar el contexto WebGL, el núcleo rehace en su sitio el PMREM de cada cielo de `cargarCielo()` y avisa a quien se apunte con `alRecuperarContexto(renderer, fn)`. Con `tools/verificacion/nucleo/contexto.mjs` (SwiftShader, 1440, `?calidad=alta`): la 1, luma 104,5 → 104,5 y con el reflejo del cielo (antes −20,5 %); la 3, imagen igual y de unos 40 avisos `INVALID_OPERATION` a 3; la 5 en tiempo real, +0,4 % (antes −13,2 %), y con el reloj fijo vuelve a pintar en 1,3 s con la misma luma (antes no repintaba en 60 s: +48,7 %). (3) La guarda de NaN e Inf del tono y del bloom mira los bits del float (`floatBitsToUint`): con D3D/ANGLE (Chrome en Windows) `isnan()` se podía optimizar y no hacía nada (aviso X3577 al compilar). En la 1, `js/agua3d/motor.js` da 4 s de gracia al gobernador tras restaurar. Quedan 4 avisos `INVALID_OPERATION` al restaurar (de la simulación y del compositor), que no cambian la imagen.
- **Corrección, ronda 1 (8 de diciembre de 2026): hecha.** 25 hallazgos de dos revisores (visual y técnico):
  arreglados los 4 graves, las 6 medias y 13 de los 15 leves; descartados en parte el 23 (se queda
  `high-performance` en el nivel 3) y el criterio literal del 2 (tareas largas antes de la entrada, con la
  página quieta); pendientes el 14 (foco LED) y el 15 (rayos y dolly). Detalle, medidas y descartes en «Hecho por etapa · Corrección, ronda 1». Lo más visible: en la
  primera visita la entrada ya la hace el 3D (con caché fría, a 1440 y a 390, y sin tirones durante la
  entrada); el agua es clara y las cáusticas nítidas, con el texto a 4,5:1 o más; el nivel 1 lee el logo
  del SVG. Siguiente: lo de «Pendiente» (GPU real en el PC y el móvil del usuario).

- **Corrección, ronda 2 (8 y 9 de diciembre de 2026): hecha.** 31 hallazgos (18 del revisor visual y 13 del
  técnico; lista y evidencias en `aqf-bloc/p01/hallazgos.json` de la carpeta temporal), en ocho commits: (a)
  3de04b0 cáusticas sin neón, hondura por tramo, destellos, logo y gresite; (b) 9fc18fc máscara de legibilidad
  por renglón; (c) 95df7aa la entrada no espera al 3D y carga diferida de verdad; (d) ed80aad gobernador a
  75-144 Hz, logo del móvil en la primera pantalla, foco LED, espuma, fotograma tardío, X4000 e impresión; (e)
  9773f3f nivel 1 con las mismas reglas del SVG y contexto WebGL sin avisos; (f) 9a12c7d cada vaso con lo suyo
  (calle, rosa de los vientos, sumidero, boquillas y skimmer) y máscara sin cajas; (g) 090a74d respaldos sin
  WebGL con el aspecto final; (h) el de cierre: máscara afinada con el contraste medido otra vez (0 bloques
  por debajo en la mediana en los cuatro estados; en el p90, 1 de 150 a 1440 y 4 de 149 a 390, como la v1) y
  este diario. Descartes y medidas en «Hecho por etapa · Corrección, ronda 2». **Siguiente:** lo de
  «Pendiente» (GPU real en el PC y el móvil del usuario) y la revisión del coordinador.

## Hecho por etapa

### Etapa 1 · Base, piscina trazada y óptica

- **Licencias del nivel 1 (`js/agua.js`).** Fuera la cáustica derivada de Shadertoy («Tileable Water
  Caustic», CC BY-NC-SA) y el hash `fract(p*vec2(..)); p += dot(p, p+..)`. En su lugar, código propio:
  - Azar: tabla de 256 × 256 × 4 bytes calculada en JS con el hash entero lowbias32 (dominio público) y
    leída como textura (WebGL1 no tiene enteros). También da el tramado (`uRuido` cambia cada fotograma).
  - Cáusticas por óptica: suma de 10 senos finos (λ de 60 a 270 px, amplitud ∝ λ^1,6, fases calculadas en
    la CPU con el tiempo y el scroll, así el shader solo ve coordenadas pequeñas) + las ondas de los toques
    con su hessiana analítica. Intensidad = 1/|det(I − D'·H)| evaluada en el punto de la superficie que
    alumbra cada punto del fondo (una iteración de punto fijo x = p + D'·∇h). Mezcla de una versión nítida
    y otra difuminada (halo). Dispersión RGB en escritorio. Se comparó con la proyección «hacia delante»
    (malla de rayos) en un prototipo numpy: la red de filamentos coincide.
  - `?t=7.3` / `?congelar` congelan también el nivel 1 (y main.js congela las orillas); `Agua.gota()` acepta
    un cuarto parámetro `t0` para capturar ondas a una edad fija. `?nivel=0` enseña la alternativa sin WebGL.
  - Ganchos para el motor nuevo: `Agua._nivel1` (lienzo, `estado()` con gotas y logo, `soltar()` que pierde
    el contexto sin dar error), `Agua.mundo(secciones, extra)` (no hace nada en el nivel 1) y
    `Agua.pedirMedida()` en main.js.
- **Motor (carga, relevo y respaldo).** Script clásico `defer` (index.html carga antes
  `../assets/3d/importmap.js` en el `<head>`). Tras `load` + `requestIdleCallback` (1,2 s como mucho):
  - Precomprobación sin importar nada: nivel 1 vivo, no file://, nivel pedido ≥ 2, sin Save-Data ni
    `prefers-reduced-data`, WebGL2 y renderizador no software (salvo nivel forzado). Si no, se queda el nivel 1.
  - `import('aqf3d')` → `detectarCalidad()`; con nivel < 2 se queda el nivel 1; si no, carga el motor.
  - Segundo lienzo `#agua-lienzo-3d` en `.agua`, compilación previa, cielo con `cargarCielo`
    (HDR de 1k en escritorio y 512 en móvil) y `crearPosproceso` del núcleo.
  - Relevo: sustituye los métodos del MISMO `window.Agua` (`frame, gota, ondaEn, logo, mundo, redimensionar,
    reiniciarMedida, captura`), funde en 1,1 s (al instante con `?t=` o movimiento reducido), oculta el lienzo
    viejo y llama a `nivel1.soltar()`. Luego `senalarListo('p1', {nivel, modo, dpr, tono, cielo, logo, motivos})`.
  - Cualquier fallo (red, sombreador, contexto) antes o durante el relevo deja el nivel 1 tal cual, sin
    errores en consola (solo `console.warn` con `?debug`) y con `senalarListo` del nivel 1. Pérdida de
    contexto: se pausa y se recupera.
- **Piscina trazada por píxel** (un pase a pantalla completa, un triángulo):
  - Cámara vertical que nunca se inclina: ojo en (ancho/2, alto/2, H) sobre la ventana; cada píxel lanza un
    rayo analítico al plano del agua z = 0, que coincide con la página a 1 px CSS (las orillas del DOM cuadran
    a cualquier altura de scroll: comprobado a tres alturas con zoom). El paralaje sale de la geometría: el
    fondo se mueve más despacio que la página, las paredes asoman y las teselas menguan donde es más hondo.
  - Vasos: los tramos de agua entre orillas (`Agua.mundo` desde `medir()` de main.js). La pared de arriba de
    la portada es la albardilla de la cabecera; las demás, 9 px por debajo del borde ondulado del DOM. Fondo
    plano en pendiente por vaso, con la profundidad de `data-prof` (0 → 1,0 m; máximo → 3,0 m).
  - Snell con n = 1,333, choque analítico con el fondo y las dos paredes, cenefa oscura en las 6 primeras
    filas de la pared y AO en las esquinas.
  - Superficie: 3 olas de fondo (λ 1,7 / 0,95 / 0,58 m) + 10 ondas finas (λ 5,4-24 cm) con las fases en la
    CPU + las gotas del nivel 1 (mismo modelo, escalado a metros). El scroll rápido agita el oleaje.
- **Óptica.** Absorción por canal σ = (0,42; 0,13; 0,115) m⁻¹ en el camino de la luz y en el de la vista,
  luz dispersada hacia Abismo #05304A, Fresnel de Schlick (F0 0,02) con el cielo HDR (PMREM), sol con el
  color y la intensidad medidos en el HDR (`soles.json`) y dirección propia, cáusticas por el jacobiano
  analítico, sombra de las paredes con borde ondulado, destellos del sol en puntos redondos que centellean.
- **Gresite de vidrio** procedural: teselas de 2,5 cm, junta de 2,2 mm hundida con AO, bisel, inclinación y
  rugosidad por tesela (GGX), tres azules + alguna clara.
- **Tono y color:** Neutral (Khronos PBR Neutral) frente a AgX con capturas; exposición en el shader, bloom
  del núcleo (umbral 1,15), espacio de color de three.
- **Respaldo y movimiento:** movimiento reducido = fotograma fijo con el ojo centrado en cada vaso (sin
  paralaje); sin WebGL = la imagen de siempre; file:// = nivel 1 sin intentar el 3D; `?t=` congela.
- **QA de cierre**: consola limpia en todos los estados; contraste del texto blanco con la mediana de
  luminancia del fondo: portada 8,3:1, piscinas 7,2:1, método 8,4:1, movimiento reducido 9,2:1.

### Etapa 2 · Superficie viva, cáusticas físicas, logo por SDF y posproceso

- **Archivos.** `js/agua3d.js` queda de cargador clásico (107 líneas) y el motor pasa a módulos ES en
  `js/agua3d/`: `motor.js` (escena, relevo, gobernador, métodos de `window.Agua`), `glsl.js` (sombreadores),
  `sim.js` (superficie viva), `causticas.js` (malla de cáusticas) y `logo.js` (campo de distancias). El
  cargador importa el motor con `import(new URL('agua3d/motor.js', document.currentScript.src))`.
- **Modo físico o analítico.** Al arrancar se prueba un RT HalfFloat de 4 × 4 (`EXT_color_buffer_float` o
  `_half_float` + `FRAMEBUFFER_COMPLETE`). Si se puede pintar en él: modo físico. Si no (o con `?analitico`):
  las fórmulas de la etapa 1. Se ve en `senalarListo` (`modo`) y en `Agua._nivel3.modo`.
- **Superficie viva (`sim.js`).** Ecuación de ondas amortiguada en la GPU, ping-pong entre dos RT RGBA16F
  (altura, velocidad y pendiente del subpaso anterior):
  - Paso fijo de 1/120 s (Euler simpléctico, Courant ≈ 0,3), como mucho 4 subpasos por fotograma: no
    depende de los fps. Amortiguamiento 0,3 s⁻¹ y una viscosidad pequeña que se come el ruido de la rejilla.
  - Rejilla de 256² celdas en escritorio y 128² en móvil, repartidas con celdas cuadradas sobre la ventana y
    sus márgenes (más por arriba, por donde entra la luz que alumbra lo que se ve): 291 × 226 celdas de 5,5 px
    a 1440 × 900 y 82 × 202 de 5,8 px a 390 × 844. Se desplaza con el scroll por celdas enteras (sin volver a
    muestrear): las ondas se quedan pegadas al contenido.
  - Paredes de los vasos (las orillas del DOM): reflejan (Neumann). Bordes del dominio: capa esponja de 10 celdas.
  - Impulsos (como mucho 8 por subpaso; los demás esperan): **gota** (anillo con su número de onda),
    **estela** (segmento) y **línea** (chapoteo). `Agua.gota()` alimenta la simulación (y las gotas vivas
    del nivel 1 se repiten en ella al tomar el relevo).
  - **Estela continua del puntero:** `main.js` llama a `Agua.estela(x, y, ms)` en cada `pointermove` sobre el
    agua (y `Agua.estela(null)` al salir, soltar o cancelar); el motor emite un segmento cada ≥ 3 px con
    fuerza min(1,2; 0,15 + v/1600). El nivel 1 no tiene `estela` y sigue con sus gotas.
  - **Chapoteo del scroll:** velocidad del scroll suavizada; si cambia más de 500 px/s (y han pasado 150 ms
    desde el último), dos líneas de signo contrario junto a la pared de abajo y la de arriba de los vasos a la
    vista, con fuerza Δv/3000 (tope 1). El agua «se va» hacia un lado y rebota.
  - Con el tiempo congelado (`?t=`) la simulación se reconstruye desde el historial de impulsos: el mismo
    fotograma siempre. `?gota=`, `?estela=` y `?chapoteo=` meten impulsos con una edad fija para capturar.
  - El oleaje analítico (fases en la CPU) se queda y se suma. `ondaEn` sigue en la CPU (oleaje + gotas
    analíticas), sin `readPixels`.
- **Cáusticas físicas (`causticas.js`, técnica de «WebGL Water» de Evan Wallace, MIT, reescrita).**
  - Una malla de la superficie (320² vértices en nivel 3, 224² en nivel 2 de escritorio, 160² en móvil;
    344 × 298 a 1440 y 118 × 217 a 390) cubre la parte alumbrada de los vasos visibles. Cada vértice se mueve
    con la pendiente de la simulación + el oleaje, refracta el rayo del sol (n = 1,333) y se proyecta al
    plano de referencia del fondo (el punto de luz es P.xy + P.z · desvío del sol).
  - Intensidad = área de la celda sin ondas / área refractada (`dFdx`/`dFdy` de las posiciones), con mezcla
    aditiva en un RT RGBA16F con mipmaps: 1024² en nivel 3, 768² en nivel 2 de escritorio y 512² en móvil
    (1104 × 944 a 1440; 384 × 688 a 390), con el aspecto de la zona alumbrada.
  - La piscina lee la textura donde entra la luz de cada punto del fondo o de la pared (las paredes usan el
    mismo plano de referencia: salen las franjas de cáusticas en la pared alumbrada) con un LOD que crece con
    la profundidad (`?caushondo`) y un halo (`?caushalo`): nítidas en lo poco hondo, difusas en lo hondo.
  - Dispersión RGB solo en nivel 3 de escritorio: tres pasadas (rojo, verde y azul con n ∓ 0,006). Es el
    primer recorte del gobernador.
- **Logo por SDF (`logo.js`).** Al arrancar se lee el SVG del logo de la cabecera (`#cabecera .marca__gota`):
  la silueta (relleno sin recortar) y hasta 3 capas de detalle agrupadas por color y opacidad, con clip-path,
  grosor, remates y uniones. Cada capa se rasteriza con Path2D a 3 px por unidad del SVG (348 × 426 con el
  margen), se pasa a distancia con signo con una transformada euclídea exacta sembrada con la cobertura del
  borde, y va a una textura RGBA16F. En el sombreador:
  - Dentro del logo las teselas son la mitad (1,25 cm) y la junta sigue el contorno: las teselas del borde
    salen cortadas, como en un mosaico de verdad. Los colores salen del propio SVG.
  - **Cambiar el logo:** basta con cambiar el SVG de la cabecera (y `assets/logo-aquareforma.svg`); el
    mosaico se rehace solo. Si Path2D falla, queda el logo escrito a mano de la etapa 1.
  - Móvil: `.hero__mosaico` más grande (min(60vw, 300px)) y en agua libre, bajo los datos (antes quedaba
    detrás del titular). Para que se vea entero con el scroll arriba se sube la mitad de lo que baja de la
    mitad de la ventana (`d0`), lo mismo en el nivel 1 (`agua.js`) y en el 3D; sin paralaje con movimiento
    reducido.
- **Destellos sin aliasing.** La gaussiana del destello nunca es más estrecha que el píxel (anchura mínima
  según `uPx`) y conserva la energía: a cualquier escala salen puntos redondos y no parpadean.
  Juntas del gresite algo más finas y con menos bisel en las teselas pequeñas del logo.
- **Posproceso.** Bloom del núcleo para destellos y cáusticas (intensidad 0,55 escritorio / 0,4 móvil,
  umbral 1,15, radio 0,62), SMAA solo en escritorio de nivel 3, tono Neutral y grano fino propio dentro del
  sombreador (`?grano=0.035`; semilla fija con el tiempo congelado o movimiento reducido). Sin TAA.
- **Escala dinámica con nitidez propia.** Gobernador del núcleo con los escalones
  [dispersión] → bloom → 85 % → [SMAA] → 70 % → 55 %. En modo físico, por debajo del 100 % la piscina se pinta
  en un RT HalfFloat reducido y un pase de nitidez adaptativa al contraste (idea de AMD FidelityFX CAS,
  fórmula propia, con compresión reversible del HDR) la lleva al tamaño del lienzo. En modo analítico se
  baja el pixel ratio del lienzo. `?escala=0.7` fuerza la escala para verlo.
- **Contraste.** La franja de cáusticas junto a la pared de abajo de la portada caía detrás de los datos
  («Garantía…») en el fotograma fijo de movimiento reducido (3,1:1 en el p90 del fondo): una sombra en banda
  de bordes suaves detrás de los datos (solo ≥ 640 px; en móvil ya la cubre la sombra del titular).
- **QA de cierre** (SwiftShader forzado con `?calidad=alta`): consola limpia y sin peticiones fallidas en
  portada 1440 y 390, movimiento reducido 1440 y 390, gotas, estela y chapoteo; nivel 1, nivel 0 y file://
  revisados durante la etapa. Contraste del texto blanco con el fondo (texto quitado, luminancia WCAG):
  portada 1440 titular 11,7:1 de mediana (8,1:1 en el p90), entradilla 7,5:1 (5,0:1), datos 8,4:1 (5,9:1);
  390: todo ≥ 7,6:1 de mediana y ≥ 5,2:1 en el p90; movimiento reducido 1440, datos ≥ 7,6:1 de mediana
  (≥ 4,6:1 en el p90, sin contar el halo de la letra).

### Etapa 3 · Intro, orillas, sombras, rayos y partículas

- **Orillas** (commits de orillas y dolly): agua 15 cm bajo el plano de la página, paredes pegadas a la
  línea ondulada de cada orilla con cenefa, canto en sombra, franja mojada, cáusticas en la pared al sol,
  menisco de un px, quiebro de la refracción, sombra de la coronación, chapoteo con espuma pegada a la pared
  y dolly al entrar en un vaso (detalle en «Estado y siguiente paso»). Comprobado también a 390.
- **Intro:** frente de luz sincronizado con el círculo del titular, ola del frente con su anillo de luz,
  logo que aparece tesela a tesela tras el frente, anillo de espuma en el impacto y, con las partículas,
  la corona de gotas, el chorro y las burbujas. 2,45 s en total; titular legible a 1,1-1,2 s.
- **Sombras de lo que flota y máscara de legibilidad** (`Agua.sombras`): en la malla de cáusticas y en la
  vista (`luzFlotantes`), desplazadas como las desplaza el sol y con la penumbra del disco solar.
- **Rayos de luz** por dispersión con la textura de cáusticas y ruido azul; **partículas** (gotas, burbujas
  y motas) con un dibujo instanciado. Un fallo de esta parte, por si vuelve: el cuadrado de cada partícula
  se construye en px CSS con la y hacia abajo y, al pasarlo a la pantalla, queda «de espaldas»; con la cara
  por defecto se descartaba todo (`side: DoubleSide`).
- **QA de cierre** (SwiftShader forzado con `?calidad=alta`): consola limpia y sin peticiones fallidas en
  portada 1440 y 390, movimiento reducido 1440 y 390, entrada congelada (0,6-2,45 s), toque, chapoteo con
  salpicaduras, paso por una orilla, nivel 1 (también la entrada a 390) y file://. Contraste del texto
  blanco con el fondo (texto quitado, luminancia WCAG, mediana y p90 de la caja de cada bloque):
  portada 1440 titular 13,1:1 (10,5:1), promesa 8,6:1 (5,9:1), entradilla 9,2:1 (5,7:1), datos 11,7:1
  (9,4:1); 390 titular 13,0:1 (11,2:1), entradilla 10,1:1 (7,5:1), datos 7,7:1 (5,3:1); movimiento
  reducido 1440 datos 10,2:1 (6,6:1) y 390 datos 7,6:1 (5,3:1). Todo igual o mejor que en la etapa 2.

### Etapa 4 · Niveles, respaldos, final de Contacto y revisión

- **Gobernador completo y 30 fps en reposo** (b91e101): el orden del plan hasta devolver el agua al nivel 1;
  `?recortes=n` para capturar cada escalón (detalle en «Estado y siguiente paso»).
- **Respaldos con el motor** (6f33c12): `herramientas/respaldos.js` + `respaldos.py`; AVIF, WebP y JPG en
  horizontal y en vertical; logo del respaldo por CSS (mismo SVG, juntas y máscara). Contraste del texto
  blanco sobre el respaldo (texto quitado, mediana y p90 de cada bloque): 1440 titular 11,2:1 (8,7:1),
  promesa 11,1:1 (9,2:1), entradilla 11,0:1 (8,8:1), datos 11,9:1 (9,9:1); 390 titular 10,4:1 (7,4:1),
  promesa 12,0:1 (9,8:1), entradilla 12,5:1 (10,5:1), datos 11,1:1 (8,7:1).
- **Final de Contacto** (6f33c12 y el ajuste siguiente): noche ligada al scroll y un foco LED en la pared
  del pie (luz en el fondo y las motas, halo, lente y aro); se apaga la lente cuando la pared se ve de
  canto (las ondas la rompían en esquirlas), las burbujas casi no se ven de noche y las motas no brillan
  más que al sol. El texto de Contacto entra en la lista de lo que flota (tipo 2: sin rayos y con el halo
  a menos de la mitad detrás).
- **`info().dibujo`**: llamadas de dibujo y triángulos del último fotograma completo (el renderer ya no
  pone las cuentas a cero en cada `render()`, sino al empezar cada fotograma), para la tabla de coste.
- **Revisión completa:** ver «Coste y peso por nivel» y el cierre de «Estado y siguiente paso».

### Corrección, ronda 1 · hallazgos de la revisión visual y técnica

Medidas con `tools/nube/captura.sh … --gpu` (RX 9060 XT), `?calidad=alta&t=7.3&limpio` a 1440, luma Rec. 709
por zonas de la captura (p50), pasa-altos (desviación de la imagen menos su desenfoque de 6 px) y varianza
del laplaciano. Antes → después.

1. **Color y exposición (grave 3).** Absorción de agua de piscina limpia (0,38; 0,062; 0,024 por m; antes
   0,42; 0,13; 0,115), gresite más claro (albedo lineal 0,30-0,40 en verde y 0,56-0,66 en azul), un 5 % de
   acentos al 40 % hacia un azul medio (antes un 16 % casi azul marino) y un 2,5 % de teselas claras,
   exposición 1,4 (`?expo=`), la luz del cielo del HDR al 50 % (`?cielo=`; el de Kloofendal está medio nublado
   y daba tanta luz como el sol), uGrado con un mínimo de 0,75, viñeta del 8 % en las esquinas (antes 13 %) y
   el sol a 76° (el de mediodía en junio en Málaga) desde arriba a la derecha: la sombra de la pared de
   arriba es una franja de unos 190 px (con 70° tapaba casi media portada y era lo que la oscurecía).
   Portada: agua abierta al sol 89,5 → 123,9 (`hueco`), bajo el titular 53,7 → 93,6, la franja de sombra de
   la pared 56,6 → 79,2; Piscinas, a la derecha, 42,7 → 116; Método 37,7 → 133,6 (con el texto).
2. **Cáusticas (grave 4).** Realce no lineal c^1,8 normalizado (`?causgamma=`), borrosidad base 0,8 px más
   0,0016 px por px de profundidad (lod ≈ 1,3 en la portada y ≈ 2 en lo hondo; antes 0,0045), halo 0,05,
   uContraste de 0,88 como mínimo, y la malla de alta de 320² a 448² vértices (filamentos más finos). Pasa-altos
   del agua abierta de la portada 9,4 → 12,8; en Piscinas, 18,1 y laplaciano 470. Detrás de los bloques de
   texto (tipo 2 de main.js) las cáusticas pierden un 60 % de su contraste (`?textocaus=`): la luz media es la
   misma y la letra blanca no queda sobre un filamento casi blanco.
3. **Gresite en escorzo (medio 5) y juntas (leve 10).** Las teselas de menos de unos 4 px usan el albedo medio
   de la zona (también en la variación del vidrio) y la cenefa se filtra con el tamaño del píxel (cobertura de
   la banda oscura y de la fila clara): la banda de arriba es un azul liso con la cenefa nítida. Juntas de
   pastina gris clara (albedo 0,66, sin el 0,62) con algo menos de luz por estar hundidas.
4. **Logo (medio 7).** Ninguna pieza pasa de un albedo de 0,66 (se escala el color entero, sin cambiar el
   tono; antes hasta 0,88) y el bloom solo florece por encima de 1,8 (antes 1,15). El destello del revelado
   ya solo existía en la entrada.
5. **Dispersión (leve 12).** ±0,003 en la malla (la real; antes el doble) y ±1 % en las cáusticas analíticas.
6. **Coronación (medio 17).** Fuera de los vasos el 3D pinta agua honda y oscura; solo en una franja de 3-6 px
   junto a cada orilla queda el color claro (el borde suavizado del DOM no hace raya).
7. **Velos (leve 9) y máscaras (leve 19).** En la portada, un solo velo (el radial de la v1): fuera la banda
   oscura de los datos y la máscara del titular y la entradilla no oscurece. `.piscinas__extras` (0,15),
   `.mantenimiento` (0,15) y `.hero__pista` (0,15) entran en la máscara, y la lista que va al 3D pone
   primero los textos (en Piscinas las fotos la llenaban y la cabecera se quedaba sin máscara).
8. **La entrada en 3D desde la primera visita (grave 1) y sin congelados (grave 2).** Medido con caché fría
   (`arranque.mjs`: perfil nuevo de Chrome en cada pasada, GPU real, D3D11). Antes, el 3D llegaba a los 4-5,5 s
   con la entrada ya hecha por el nivel 1 y fundía dos piscinas delante de quien miraba.
   - `agua3d.js` es `async` y, al llegar (unos 300 ms), pide todo el 3D a la vez (`modulepreload` de three, el
     núcleo, postprocessing, el motor y sus módulos, y `preload` del HDR, con `fetchpriority=low`) salvo donde
     ya se sabe sin WebGL que no habrá 3D (file://, nivel pedido, ahorro de datos, móvil justo). El motor se
     crea en DOMContentLoaded (antes, tras `load` y el tiempo ocioso). La sonda de WebGL2 de la comprobación
     previa (lee `UNMASKED_RENDERER_WEBGL`: con `RENDERER` Chrome y Safari dicen «WebKit WebGL» y nunca se
     detectaba el WebGL por software, leve 20) se pasa a `detectarCalidad({ gl })`: un contexto menos (~150 ms).
   - La entrada espera en su primer instante (`AQF_ENTRADA` en el `<head>`, clase `entrada-espera` que pausa
     las animaciones CSS) hasta que el 3D pinta, con un tope de 1,5 s desde el primer pintado (1 s en móvil;
     3 s desde la petición si no llega el aviso). Sin espera con movimiento reducido, file://, `?t=`,
     `?intro=`, `?congelar` o sin 3D pedido. Si el 3D llega a tiempo, relevo con el agua aún a oscuras
     (fundido de 0,45 s) y suelta la entrada; si no, la hace el nivel 1 y el relevo espera a que la portada
     deje de verse (scroll, otra sección o pestaña oculta; fundido de 0,7 s). Antes de salir el sol, el
     nivel 1 apenas pinta cáusticas (como el 3D): el fundido de la espera casi no se nota.
   - Compilación: `compilarTodo()` compila con `compileAsync` cada programa en la variante en que se pinta
     (destino lineal o pantalla) y la piscina, la más cara (~0,6 s con D3D11), empieza nada más crear el
     renderer, con los defines previstos, mientras llegan el cielo y el logo (`CIELO_LODS` pasa a uniforme
     para poder preverlos). Fuera el fbm 3D de la espuma (su bucle de 12 octavas: ~0,45 s de compilación) y
     una sola llamada al ruido celular de las burbujas. El nivel 1 compila en segundo plano
     (`KHR_parallel_shader_compile`). Sin `filter: blur()` en la emergencia del titular (leve 16): saltos de
     50-150 ms en cada primera visita, también en la v1.
   - Resultado (1440, sin parámetros, dos pasadas en frío): primer pintado ~0,7 s, 3D compilado a 1,77-1,82 s,
     primer fotograma 3D a 1,80-1,86 s y la entrada sale entonces (antes del tope, ~2,2 s). Con
     `?calidad=alta`, 1,74 s; a 390 con `?calidad=media`, 1,61 s. Grabación de la entrada (CDP screencast):
     ningún salto de más de 50 ms desde que sale la gota; el único, de ~70 ms, es el primer fotograma 3D, con
     la escena quieta. Quedan tareas largas antes de la entrada, con la página quieta: crear el primer
     contexto WebGL (~360 ms, el nivel 1; en la v1, 635 ms), el PMREM del cielo en `cargarCielo` (~200 ms,
     núcleo: ver «Peticiones») y la evaluación de three (~50-70 ms). Por eso no se cumple al pie de la letra
     «ninguna tarea de más de 50 ms»: ninguna cae ya durante la animación.
   - Gobernador (leve 22): sin el corte de 3 s; el 3D se queda al mínimo hasta que el nivel 1 recupera su
     contexto (`webglcontextrestored`) y entonces le pasa el relevo (anotado con `?debug`). 90/120 Hz (leve
     23): tope de 60 fps cuando el intervalo medio de `requestAnimationFrame` baja de 12 ms, y
     `powerPreference: 'default'` en el nivel 2 (en el 3 sigue `high-performance`: ver descartes). HDR (leve
     21): el de 512 (380 KB) también en escritorio; el reflejo no cambia (el PMREM lo emborrona igual).
9. **Espuma (medio 8).** Burbujas de 6 a 12 px (celdas de Worley de 9 px) y otras de 4 px entre ellas, con
   la película entre burbujas más clara y suavizada (~2 px, sin derivadas) y un brillo junto al punto de
   cada celda: una masa blanca translúcida con grano en lugar de manchas de sal y pimienta. Cobertura con
   caída suave (smoothstep de 0,32 de ancho), opacidad de 0,6 como mucho, blanco neutro × la luz de la
   superficie, y la mancha se desplaza con la pendiente de la superficie (las ondas la empujan) además de
   derivar. El anillo de la entrada, igual, roto en jirones por un ruido que se abre con el anillo.
10. **Línea de agua y menisco (medio 6).** El choque del rayo con la pared se resuelve con 5 pasos de punto
    fijo (antes 2: la línea de agua salía en escalones donde la orilla se ondula). El brillo del menisco ya
    no es un trazo continuo: opacidad de 0,06 a 0,25, encendido a tramos donde la ola sube contra la pared,
    con el color del cielo sin desaturar.
11. **Logo del nivel 1 desde el SVG (medio 18).** `agua.js` (`datosLogo`) lee el SVG de la cabecera con las
    mismas reglas que `agua3d/logo.js` (forma con su degradado, hasta 3 capas de detalle por color y
    opacidad, clip-path, grosor, remates), lo rasteriza con Path2D a 1 px por unidad (R forma; G, B, A
    detalle) y el GLSL pinta cada tesela con el color de su centro (los trazos finos, engordados con 9
    muestras a ±0,37 teselas; el borde oscuro, con las 8 vecinas). Si no se puede leer, el dibujado a mano.
    Comparado con la v1 a 1440: el mismo mosaico. Cambiar el logo = cambiar el SVG (cabecera, pie y
    `assets/logo-aquareforma.svg`); los dos niveles se rehacen solos.
12. **Contraste AA (leve 19) con el agua clara.** Medido con `contraste-gpu.mjs` (texto transparente, la
    luminancia del fondo bajo cada línea, sin contar el halo de la letra). Tras aclarar el agua, 101 de 172
    bloques bajaban de 4,5:1 a 1440 (Piscinas, Método, Zonas, Preguntas, Contacto). Ahora detrás de cada
    bloque de texto (tipo 2) el agua pierde el 70 % de su luz con un borde suave de ~90 px, y las cáusticas
    el 80 % de su contraste (`?textocaus=0.8`); los rótulos de contacto pasan de #A8DCE5 a `--espuma`.
    Resultado: 0 bloques por debajo de 4,5:1 (mediana) a 1440 con `?calidad=alta` (172 bloques, el peor
    4,55) y a 390 con `?calidad=media` (161, el peor 4,71). Contra el 10 % más claro del fondo siguen
    bajando 36 y 60 bloques (las crestas de las cáusticas): ahí ayuda el halo de la letra.
13. **Corona (leve 13).** Las gotas salen en 6 a 10 dedos a ángulos irregulares; en cada dedo, la de la punta
    la más grande y rápida y las de detrás más pequeñas (tamaños de cola larga), y 2 o 3 gotas grandes se
    sueltan tarde de los dedos más largos.
14. **Leves baratos.** Impresión (24): titular, datos y botón claro de la portada en negro y sin el velo
    `::before`. La ola de las orillas (25): los cuatro comentarios citan las cuatro copias. Ruido de los
    rayos (12, la otra mitad): fijo, sin el punteado que parpadeaba. Logo de
    `logo.js` y del motor: documentación al día (los dos niveles leen el SVG).

Descartes y lo que queda a medias:

- **Hallazgo 23, en parte:** `powerPreference` sigue en `high-performance` en el nivel 3. El nivel 3 solo lo
  tienen equipos de escritorio con GPU dedicada (el núcleo deja en el 2 las integradas, los móviles y los
  equipos justos); en un portátil con dos GPU, la dedicada es la que da los 60 fps que pide el traspaso.
  En el nivel 2, `default`, como proponía el hallazgo.
- **Hallazgo 2, en parte:** «ninguna tarea de más de 50 ms en los primeros 6 s» no se puede cumplir con
  WebGL: crear el primer contexto cuesta ~360 ms en el hilo principal en esta máquina (en la v1, 635 ms) y
  el PMREM del núcleo ~200 ms. Las dos caen antes de la entrada, con la página quieta; durante la animación
  ya no hay ninguna (comprobado con la grabación).
- **Hallazgo 14 (foco LED de noche) y 15 (rayos y dolly):** pendientes (ver «Pendiente»).
- **Hallazgo 1, punto 5** (igualar tesela, logo y exposición entre niveles): ya no hace falta para la portada
  (el relevo es a oscuras o con la portada fuera de la vista); en un relevo tardío, al hacer scroll, el
  fundido de 0,7 s aún enseña dos rejillas un instante.

### Corrección, ronda 2 · 31 hallazgos de la segunda revisión visual y técnica

8 y 9 de diciembre. Lista y evidencias en `aqf-bloc/p01/hallazgos.json` (carpeta temporal). Medidas con
`tools/qa-shot.mjs --gpu` (RX 9060 XT, D3D11), `?calidad=alta&t=7.3&limpio` a 1440 y `?calidad=media&t=7.3&limpio`
a 390. Commits: (a) 3de04b0, (b) 9fc18fc, (c) 95df7aa, (d) ed80aad, (e) 9773f3f, (f) 9a12c7d, (g) 090a74d y (h) el
de cierre (máscara de la letra grande y de la pequeña, enlaces de Preguntas y este diario).

**Revisión visual (V1-V18):**

1. **V1 (grave) logo fantasma** → (a, d): el cuerpo de la gota en azul hondo con una fila clara de contorno,
   la casa y las olas con junta oscura y las cáusticas suavizadas encima: se lee como mosaico, no como
   calcomanía. Las teselas del logo van a la mitad solo si salen de 11 px o más (con DPR 1 son las normales).
   En el móvil, arriba a la derecha junto al titular y dentro de la primera pantalla (la gota cae sobre él).
2. **V2 (grave) cáusticas de neón** → (a): γ 1,3 con rodilla (`?causgamma`, `?rodilla`), sin dispersión por
   defecto (`?disp=1` la vuelve a poner), bloom con umbral 2,3 (solo lo pasan los destellos) y sol algo cálido.
3. **V3 (grave) 3 s hasta el titular** → (c): la entrada ya no espera al 3D; la hace el nivel 1 y el 3D releva
   después, en reposo. Titular entero a 1201 ms a 1440 y a 1148-1223 ms a 390 con 4G y CPU × 4 (antes 3,0 s;
   v1 1,54 s). Sin luz antes del impacto.
4. **V4 carrera en el móvil** → (c): ya no hay carrera; el relevo es un fundido de 1,6 s en reposo, tras la
   entrada, y no espera al primer scroll.
5. **V5 máscaras en caja** → (b, f): máscara por renglón (textura a 1/8 en px de página; R oscurece y G
   desenfoca), con un difuminado que crece con la letra (máx(10 px, 0,45 × letra): un titular de 64 px ya no
   deja una caja de bordes rectos) y sin las respuestas cerradas de Preguntas (dejaban bandas oscuras). Sin
   caja en Contacto ni en el final, sin costura en la portada. Se ve con `?vermascara`.
6. **V6 filamentos bajo la letra** → (b): bajo el texto el mosaico y las cáusticas se desenfocan y aplanan
   (`?textolod=2.4`, `?textocaus=0.9`). Medido en T3.
7. **V7 profundidad** → (a): hondura por tramo, hasta un 45 % menos de luz a 3 m, más azul y con cáusticas más
   anchas y suaves.
8. **V8 monotonía** → (f): cada vaso con lo suyo en el fondo y las paredes: skimmer en la pared de arriba de
   Piscinas, línea de calle con su T en Método, rosa de los vientos de mosaico en Zonas (las teselas se cortan
   por el dibujo), sumidero en Preguntas y boquillas de impulsión en las paredes, más la hondura de V7 y el
   final de noche. Recetas en «Cómo capturar cada estado».
9. **V9 destellos de purpurina** → (a, f): con el lóbulo de la superficie real (trazos cortos en las crestas),
   la mitad que antes y más vivos (pasan el umbral del bloom); casi ninguno detrás del texto ni en las paredes.
10. **V10 paredes lisas en escorzo** → (a, f): gresite filtrado por eje (las juntas verticales siguen en
    escorzo, en la pared de arriba y en la del pie) y boquillas que se funden de canto (sin borrón).
11. **V11 la gota, el impacto y la revelación** → (c, d): gota en perspectiva que cae sobre el logo con su
    sombra, cráter sin ojo negro, frente de luz irregular y el texto que emerge con una máscara radial de borde
    suave (sin el botón en media luna).
12. **V12 final de noche** → (a, b, d): foco LED con lente de anillos, junta y aro; la noche llega antes en el
    móvil, con el foco a la vista; el texto sin caja (máscara por renglón) y sin flecos lila y verde.
13. **V13 espuma en manchas** → (d): la espuma del chapoteo es una cinta pegada a la pared y el agua baja 2 cm;
    el fotograma tardío enseña agua y gresite a la sombra (sin banda plana) y la línea clara de la orilla es de
    1 px.
14. **V14 toque y estela tímidos** → (d): anillos y estela más marcados.
15. **V15 rayos y partículas sin efecto** → (a): apagados por defecto y su coste, a las cáusticas
    (`?rayos=0.12` y `?motas=1` para verlos).
16. **V16 gresite uniforme** → (a): cinco azules con ±13 % por pieza.
17. **V17 respaldo sin WebGL antiguo** → (g): rehechos con el motor actual: agua abierta a 3 m con gresite y
    cáusticas a exposición 0,6 (`rprof=1&rfondo=3&expo=0.6`). Blanco sobre la imagen: p50 7,4:1 y p90 4,9:1 en
    horizontal (antes 7,2 y 4,8) y 7,3 y 4,8 en vertical (antes 6,9 y 4,2). 98/133/231 KB (AVIF/WebP/JPG) y
    81/106/186 KB, casi lo mismo que antes. Con la exposición del motor (1,4) el p90 bajaba a 2,2-2,5:1.
18. **V18 grano en el borde de la sombra** → (a): era el ruido azul de los rayos sin filtrar; con los rayos
    apagados por defecto ya no está (recorte junto a la punta de la gota en `f-portada-1440`).

**Revisión técnica (T1-T12):**

- **T1 (grave) carrera de la carga** → (c): `agua3d.js` va diferido detrás de `main.js`; ya no hay carrera
  con `window.Agua`.
- **T2 la entrada espera al 3D** → (c): ver V3.
- **T3 contraste AA** → (b, f, g, h). Bloques de texto por debajo de 4,5:1 (3:1 la letra grande), medidos sin
  text-shadow (lo conservador), en todas las posiciones de las secciones de agua:

  | Estado | Mediana | p90 | Antes (p90) | v1 (p90) |
  |---|---|---|---|---|
  | 1440, nivel 3 | 0 de 150 | 1 («Cascada», 3,9:1) | 45 de 163 | 1 de 163 |
  | 390, nivel 2 | 0 de 149 | 4 (el h3 «Hormigón proyectado» de 24 px, 2,8:1; tres de 17 px entre 4,0 y 4,5) | 59 de 156 | 4 de 156 |
  | 1440, movimiento reducido | 0 de 149 | 7 (el h3, 2,4:1; seis de 15-17 px entre 3,9 y 4,3) | — | — |
  | 390, movimiento reducido | 0 de 149 | 3 (entre 3,8 y 4,5) | — | — |

  Los datos de 15 px de la portada con movimiento reducido (el caso del hallazgo) pasan en la mediana
  (6,6-7,8:1) y en el p90 «Garantía» y «Lunes a sábado»; «En obra desde 2022», 4,2:1. Lo que queda por debajo
  en el p90 son puntos de luz bajo renglones sueltos de las tarjetas de Piscinas; con el text-shadow de la
  página se leen bien. Valores de la máscara: letra pequeña al 78 %, grande al 60 % (con el 52 %, el h3 se
  quedaba en 2:1 en el p90), portada al 68 % (con el 55 %, los datos en 3,6:1) y difuminado de 10 px en la
  pequeña: con 16 px un renglón suelto se queda en el 55 % de su sombra y el p90 de las tarjetas de Piscinas
  bajaba a 2,6:1 (probado y descartado). **Nota de medida:** el guion de la ronda contaba también el texto que no
  se pinta: las respuestas cerradas de Preguntas (con `::details-content` dan cajas aunque estén ocultas;
  `checkVisibility()` es falso en las 10) y el `.solo-lector` de los precios (1 × 1 px recortado). Eran los
  «fallos» de Preguntas y los de 1,5-2,8:1 de Piscinas; ahora se quitan del recuento.
- **T4 peso y red** → (c): los módulos y el cielo se piden solo tras la sonda de WebGL2 y después de `load`;
  sin WebGL2, con WebGL por software o sin WebGL no se descarga nada del 3D.
- **T5 gobernador a 90-144 Hz** → (d): 0 recortes en 50 s a 90, 100 y 144 Hz (pinta 89,9, 100,1 y 71,9 fps:
  a 144 Hz, uno de cada dos cuadros).
- **T6 logo provisional** → (d, e): el SVG de la cabecera manda en los dos niveles. Reglas (en la cabecera de
  `agua3d/logo.js`): la forma rellena y sin recortar es la silueta del mosaico (su degradado se toma
  vertical); los demás trazos y rellenos, agrupados por color y opacidad, son hasta 3 capas de detalle (las que
  sobren van a la última); valen `<path>`, `<circle>`, `<ellipse>`, `<rect>`, `<polygon>`, `<polyline>` y
  `<line>`, con `transform` en ellas o en sus `<g>`, `clip-path` y grosor, remates y uniones de los trazos; no
  valen `<use>`, `<text>`, `<image>`, máscaras, filtros ni patrones. Si no hay forma rellena, sale el logo a mano
  y `?debug` lo dice en la consola.
- **T7 fotograma tardío** → (d): ver V13.
- **T8 cargador** → (c): sin WebGL el motivo es «sin WebGL»; el nivel 1 no abre un bucle propio; estado de
  espera del relevo.
- **T9 aviso X4000** → (d): 0 avisos de compilación (14 programas en alta y 11 en media).
- **T10 impresión** → (d).
- **T11 contexto WebGL** → (e): la simulación suelta sus RT sin borrarlos en el contexto nuevo: sin los 4
  avisos INVALID_OPERATION y la imagen vuelve igual.
- **T12 objetivos táctiles** → (g, h): los enlaces «toda la provincia de Málaga» y «provincias cercanas» y el
  «Mira las zonas» de Preguntas tienen 44 px de alto para tocar (relleno vertical, que no mueve el renglón).
  *Descartado* lo de la casilla «Es urgente»: se toca toda la etiqueta (`.casilla`, 44 px de alto), no solo
  el cuadro de 24 px. *Descartado* lo de las marcas del profundímetro: solo están a 1440 (con ratón) y sus
  30 × 44 pasan los 24 px de WCAG 2.5.8.

**Descartes de la ronda:**

- Un cambio de «hora del día» por tramo para romper la monotonía (V8): con la hondura (V7) y los elementos de
  cada vaso los tramos ya no son intercambiables, y la noche del final perdería su momento.
- `?contorno=2` (fila de contorno del logo más ancha): deja un rectángulo en el borde de la textura del logo.
- Difuminado de 16 px en la letra pequeña (ver T3).
- Que el final a 390 enseñe el agua además del pie (V12): al llegar abajo del todo solo cabe el pie; la noche
  y el foco se ven en el tramo anterior (`&ir=25417`).

**QA de cierre** (consola sin errores ni avisos, `ISSUES: none`, en todas): portada a 1440 y 390, con y sin
movimiento reducido; nivel 0 (`?nivel=0`) a 1440 y 390 con los respaldos nuevos; Zonas a 1440 y 390, Método a
390, Piscinas a 1440 y Preguntas a 390; file:// a 1440 (nivel 1). Capturas en `aqf-bloc/p01/r2f/c/` (`q-*` y
`f-*`) y hojas de contacto en `aqf-bloc/p01/r2f/`.

## Decisiones

- **Escala del mundo:** S = clamp(0,75 × ancho, 700, 1100) px por metro en el plano del agua; ojo a H = 2,2 m
  (2,2 × S px). Así una tesela mide unos 17 px en móvil y 27 px en escritorio, y la portada de escritorio es
  un trozo de piscina de 1,3 m de ancho. La intro «ahonda» la piscina con un dolly: H × (1 + 1,2 (1 − luz)²).
- **Profundidades** 1,0-3,0 m (no 0-3): lo menos hondo de una piscina ronda el metro y, con 0 m en la portada,
  no habría perspectiva ni paredes. Fondo en pendiente por vaso, no escalones.
- **Sol a 70° de altura, desde arriba y algo a la derecha** (dirección de la luz (0,34; −0,94) en pantalla).
  El destello especular cae arriba a la derecha, sobre el logo y lejos del texto alineado a la izquierda. La
  sombra de la albardilla de la cabecera cae en el fondo junto a la pared: da escala sin tapar nada.
- **Ondas finas al 42 % en la vista** (`?vista=`) y al 100 % en las cáusticas: con todas en la vista el fondo
  se revolvía demasiado (logo ilegible y ruido detrás del texto).
- **Legibilidad por profundidad:** `uGrado` (luz que llega al fondo, baja hasta un 68 % al bajar) y
  `uContraste` (contraste de las cáusticas, de 0,9 a 0,45) salen del `prof` de main.js.
- **Neutral y no AgX:** AgX lavaba los azules de la marca; Neutral conserva el turquesa y el Abismo.
  Exposición 1,25 dentro del shader para que el umbral del bloom (1,15) esté en unidades expuestas.
- **PMREM de three r187:** ya es un cubo con mipmaps: `samplerCube` + `textureLod(env, dir, LODS · r (2 − r))`.
- **Tiempo continuo para las fases:** `Agua.ahora()` da la vuelta cada hora (nivel 1); el motor acumula el
  desfase para que las ondas no salten.
- **Sin GSAP ni librerías nuevas.**
- *(Etapa 2)* **Cáusticas por malla en un RT, no analíticas por píxel** (sustituye la decisión de la etapa 1):
  con la simulación, la versión analítica necesitaría la hessiana de la textura (5-9 lecturas por píxel y
  ruido de rejilla); la malla da la razón de áreas exacta de la superficie simulada, sirve igual para el
  fondo y las paredes y su coste no depende de la resolución de pantalla. La analítica se queda para el modo
  sin texturas de media precisión.
- *(Etapa 2)* **Simulación propia y no `GPUComputationRenderer`:** hace falta el desplazamiento por celdas
  enteras con el scroll, las paredes de los vasos, la esponja, los impulsos en el mismo pase y la
  reconstrucción determinista con `?t=`; son unas 150 líneas y ningún addon nuevo.
- *(Etapa 2)* **Amplitudes:** con los valores físicos de partida los anillos apenas movían el fondo (±0,06 px
  de altura a los 1,8 s). Gota ×4 (−7,6 px por unidad de fuerza), estela ×4, línea ×2, amortiguamiento de 0,85
  a 0,3 s⁻¹ y viscosidad de 0,015 a 0,006: los anillos se ven nítidos hasta ~2 s y se apagan sin ruido.
  `?simgota`, `?simestela`, `?simlinea`, `?simamort`, `?simvisc` y `?simvel` para afinar sin tocar código.
- *(Etapa 2)* **Dispersión de las cáusticas ±0,006** (el doble de la real del agua entre rojo y azul): con la
  real no se veía el borde de color en las capturas.
- *(Etapa 2)* **SMAA sí, solo en nivel 3 de escritorio** (sustituye «sin SMAA» de la etapa 1): ahora hay
  bordes duros dentro de la imagen (juntas de las teselas pequeñas del logo y destellos); en móvil la densidad
  de píxeles ya los disimula. Se recorta en el gobernador antes de bajar del 85 %.
- *(Etapa 2)* **Nitidez solo en modo físico:** reescalar desde un RT en modo analítico obligaba a otro
  búfer HDR para nada; ahí basta con el pixel ratio.
- *(Etapa 2)* **El gobernador no apaga la simulación:** 2-4 pases de unas 66 000 celdas cuestan poco al lado
  del pase de la piscina; lo caro es la resolución (escalones de escala) y la malla con dispersión (primer
  escalón). Pasar de físico a analítico en caliente obligaría a recompilar el material.
- *(Etapa 2)* **Logo del móvil bajo los datos y en agua libre:** el titular ocupa casi toda la primera
  pantalla; detrás del texto el logo competía con él y no se leía. Abajo se ve entero al bajar un poco y,
  con `d0`, asoma ya la punta de la gota con el scroll arriba.

- *(Etapa 3)* **Rayos como desviación de media cero y no como luz añadida:** sumando la luz dispersada tal
  cual, con σ = 0,2 m⁻¹ el agua se volvía lechosa y bajaba el contraste del texto; con la desviación respecto
  a la media, los haces se ven donde la superficie enfoca la luz sin aclarar el conjunto. 0,12 m⁻¹ es lo
  que deja verlos sin que compitan con el logo ni con el texto (y detrás del texto, cero).
- *(Etapa 3)* **Partículas con el movimiento en el sombreador** y no simuladas en la CPU: cero trabajo por
  fotograma, deterministas con `?t=` y sin readback; a cambio no chocan con nada (las gotas vuelven al agua
  por su vuelo balístico y las burbujas revientan en la superficie, que es lo que se ve desde arriba).
- *(Etapa 3)* **Estela de 1/150 s** (no 1/60): con 1/60 las gotas de la corona parecían agujas o chispas;
  con la exposición corta se leen como gotas que se mueven.
- *(Etapa 3)* **Gotas de la entrada encendidas aunque el sol aún no haya salido:** brillan como la gota que
  cae (la luz del cielo); oscuras, la corona no se veía.
- *(Etapa 3)* **Motas discretas:** a 1-4 px y con la luz que les llega se notan sobre todo al moverse y
  dentro de los haces; más grandes o brillantes parecían polvo en la pantalla. Si en la revisión se quieren
  más, el factor está en `VERT_PARTICULA` (0,3) y el tamaño en `particulas.js`.
- *(Etapa 3)* **Salpicaduras de la orilla en penachos** (4-13 por pared y pantalla, 4-12 gotas cada uno) y
  no repartidas a lo largo: así salta el agua cuando la ola llega antes a un punto de la pared.

- *(Etapa 4)* **El póster no es el primer pintado.** La entrada empieza con el agua a oscuras (el sol sale
  tras el frente de la gota) y el nivel 1 (`agua.js`, 10,6 KB gzip, ya en la página) pinta el primer
  fotograma enseguida; una imagen de 95-190 KB en el camino crítico no se vería y Chrome no cuenta como LCP
  una imagen de fondo que ocupa toda la ventana (el LCP es el titular). El póster se queda para el respaldo
  sin WebGL, que solo lo descarga sin WebGL.
- *(Etapa 4)* **Respaldo:** un solo vaso abierto a 1,4 m (`rfondo=0.6`) con `prof=0.42`: a 1,0 m (`0.3`)
  el p90 del titular bajaba a 3,3:1; con 0,42 el contraste es el de la tabla de arriba. El logo no va
  horneado (el fondo es fijo y el hueco del logo se mueve con la portada; además el logo es provisional y
  se cambia con el SVG). Vertical a 780 × 1688 (2×), promediado desde 3×: a 1× se veía blando en un móvil.
  *(Ronda 2)* Rehecho con el aspecto final: un vaso a 3 m (`rfondo=3`, `rprof=1`: gresite y cáusticas
  anchas, como en lo hondo de la página) con la exposición a 0,6 (`expo=0.6`): con la del motor (1,4) el
  blanco quedaba en 2,2-2,5:1 en el p90; con 0,6, en 4,9:1, lo mismo que el anterior.
- *(Etapa 4)* **Un solo foco y en el centro:** a la escala del agua (1 m = 700-1100 px) el de al lado, a
  1,5-2 m, cae fuera de la ventana en cualquier pantalla; se ahorra el bucle. **Noche ligada al scroll** y
  no al tiempo: con movimiento reducido sale en el fotograma fijo y nada se mueve solo. Intensidad física
  (el foco da 10 a 1 m de frente; el sol, unos 4) con la dispersión del agua de una piscina limpia
  (σ = 0,035 m⁻¹) para el halo, más una extinción de 1,8 m⁻¹ solo en el halo para que quede recogido junto
  al foco (si no, aclaraba media sección). Al final de la página, a 1440, el ojo queda casi encima de la
  pared: la lente no se ve (está de espaldas) y queda el halo saliendo de debajo de la coronación; la lente
  se ve mientras la pared sube por la mitad de abajo de la ventana.
- *(Etapa 4)* **`linkcheck.mjs` con una copia arreglada** (ver «Peticiones al coordinador»).

## Cómo capturar cada estado

Servidor en la raíz (`python3 -m http.server 8000`). Todas las URL con `&limpio` para quitar el selector.

| Estado | URL / opciones |
|---|---|
| Portada, nivel 3 | `/01-bajo-el-agua/?calidad=alta&t=7.3&limpio` + `--eval-file=tools/nube/esperar-3d.js` |
| Una sección | lo mismo + `&ir=piscinas:-150` (o `metodo:-300`, `contacto:-200`) con `--eval-file=tools/nube/ir.js --wait=3000` |
| Movimiento reducido | `--reduced-motion` (fotograma fijo con el ojo en el centro de cada vaso) |
| Gota de edad fija | `&gota=1.2,0.62,0.5` (edad en s; x e y en fracción de la ventana, o en px si > 1; 4.º número: fuerza, 1,1 por defecto; varias con `;`) |
| Estela del puntero | `&estela=0.15,0.3,0.75,0.75,0.45,0.6` (edad, x0, y0, x1, y1, duración del trazo) |
| Chapoteo del scroll | `&chapoteo=0.6,0.8` (edad, fuerza; negativa = hacia el otro lado) |
| Nitidez / escala | `&escala=0.7` (o 0.55) |
| Modo analítico | `&analitico` |
| Textura de cáusticas | `&vercaus` (enseña el RT tal cual) · `&disp=0\|1` (dispersión) |
| Entrada congelada | `?intro=1.05` (s desde que carga: la gota cae desde 0,3, toca a 0,9; secuencia 0.6, 0.95, 1.05, 1.2, 1.5, 2.0, 2.45) |
| Corona de un toque | `&gota=0.16,0.75,0.42,1.1` (en agua libre, a la derecha del titular) |
| Salpicaduras de la orilla | `&ir=titulo-plan:-120&chapoteo=0.3,0.9` con `ir.js` y `--wait=3000` (salen en todas las orillas; mirar `1440-eval.jpg`) |
| Paso por una orilla | `&ir=titulo-piscinas:-950` (y −750, −550, −350) con `ir.js` |
| Rayos / partículas | `?rayos=0` (sin rayos) o `?rayos=0.2` (más) · `?particulas=0` |
| Borde y dolly | `?borde=0.15` (m del agua bajo la página) · `?dolly=0.6` (0: sin dolly) |
| Nivel 1 / sin WebGL | `?nivel=1&t=7.3` / `?nivel=0` |
| file:// | `file:///…/01-bajo-el-agua/index.html?t=7.3` (se queda en nivel 1, motivo «file://») |
| Ajustes | `?debug` (panel con nivel, modo, tamaño, DPR, fps, S, H, vasos, simulación y cáusticas), `?tono=agx\|neutral\|aces`, `?expo=1.4`, `?vista=0.42`, `?grano=0.035`, `?simvista=1`, `?caushondo=0.0016`, `?caushalo=0.05`, `?causgamma=1.8`, `?cielo=0.5`, `?solelev=76`, `?textocaus=0.8` |
| Arranque en frío | `scripts/arranque.mjs` de la carpeta temporal de la corrección (marcas `aqf1:*` con `performance.mark`: `agua3d`, `nucleo`, `modulos`, `renderer`, `piscina-compilando`, `cielo`, `logo`, `escena`, `compilar`, `compilado`, `primer-fotograma`) |
| Escalones del gobernador | `?recortes=n` (n escalones ya recortados; 99: el agua vuelve al nivel 1) |
| Final de Contacto (noche) | `&ir=99999` con `ir.js` (el final: de noche del todo, el halo saliendo de debajo de la coronación); `&ir=17440` a 1440 y `&ir=25417` a 390 (la pared del pie al 75 % de la ventana: anochece y se ve la lente); `&noche=0` (sin el final), `&noche=0.8` (fija), `&led=10` (luz del foco) |
| Respaldo sin WebGL | `?nivel=0` (imagen del motor y logo por CSS) |
| Rehacer los respaldos | `tools/nube/captura.sh "…/01-bajo-el-agua/?calidad=alta&t=7.3&poster&limpio&rprof=1&rfondo=3&expo=0.6" /tmp/r-h --widths=1600 --height=1000 --dpr=2 --no-scroll --wait=1500 --eval-file=01-bajo-el-agua/herramientas/respaldos.js` y `python3 01-bajo-el-agua/herramientas/respaldos.py /tmp/r-h/report.json /tmp/r-h/png --nombre=agua-estatica --prof=1 --destino=01-bajo-el-agua/img`; el vertical, con `--widths=390 --dpr=3` y `--ancho=780 --nombre=agua-estatica-movil` |
| Lo de cada vaso (ronda 2) | con `ir.js`: skimmer `&ir=piscinas:-150`, calle con su T `&ir=metodo:-300`, rosa de los vientos `&ir=zonas:-200` (1440), sumidero `&ir=preguntas:-200`; las boquillas, en las paredes de todos |
| Ajustes de la ronda 2 | `?vermascara` (la máscara de legibilidad), `?textolod=2.4` y `?textocaus=0.9` (desenfoque y aplanado bajo el texto), `?causgamma=1.3`, `?rodilla=0.3`, `?contorno=1` (fila clara del logo), `?rayos=0.12`, `?motas=1` y `?disp=1` (rayos, motas y dispersión, apagados por defecto) |
| Coste de un fotograma | `Agua._nivel3.info().dibujo` (llamadas de dibujo, triángulos, texturas, programas del último fotograma) |

Ejemplo: `tools/nube/captura.sh "http://127.0.0.1:8000/01-bajo-el-agua/?calidad=alta&t=7.3&limpio&gota=0.4,0.55,0.55" /tmp/…/p01 --widths=1440,390 --no-scroll --wait=1500 --eval-file=tools/nube/esperar-3d.js`.
Para una secuencia de anillos, la misma URL con edades 0.4, 1.0, 1.8 y 3.0 (con `?t=` fijo cada captura sale
igual siempre).

`Agua._nivel3.info()` da fotogramas, scroll, S, H, vasos, modo, logo (`svg` o `a mano`), simulación
(`nx, ny, dx`, pasos) y cáusticas (`rt`, `malla`, `pasadas`). Con `?debug`, `Agua._nivel3.simEstadistica()`
lee la simulación (altura mínima y máxima, pendiente máxima, rms) para comprobar que una gota se mueve.

Contraste: un `--eval-file` que espere al 3D y ponga `color: transparent` al texto de `.agua-sec` (sin tocar
los botones), y la luminancia relativa WCAG por zonas de la captura (mediana y p90 detrás de cada bloque).

**Guía rápida: las capturas que mejor enseñan la propuesta** (1440 y 390; con `?t=7.3` salen siempre
iguales): la portada (`?calidad=alta&t=7.3&limpio`, `esperar-3d.js`); la entrada (`?calidad=alta&intro=1.05&limpio`);
un toque con su corona (`&gota=0.16,0.75,0.42,1.1`); el paso por una orilla (`&ir=titulo-piscinas:-550`,
`ir.js`); un vaso hondo con rayos (`&ir=metodo:-300`); el final de noche (`&ir=17440` a 1440, `&ir=25417` a
390); sin WebGL (`?nivel=0&limpio`), y con `--reduced-motion` el final fijo (`&ir=99999`).

## Coste y peso por nivel

Medido en la nube al final de la etapa 4 con `Agua._nivel3.info()` en la portada (`?t=7.3`); las cuentas de
`dibujo` son las del último fotograma completo (llamadas y triángulos no dependen de la GPU, así que
SwiftShader cuenta lo mismo que una GPU de verdad). Por fotograma:

| | Nivel 0 | Nivel 1 | Nivel 2 y 3, móvil | Nivel 2, escritorio | Nivel 3, escritorio |
|---|---|---|---|---|---|
| Qué pinta | imagen fija y logo por CSS | `agua.js` (WebGL1 propio), analítico | motor 3D, modo físico | motor 3D, modo físico | motor 3D, modo físico |
| Píxeles de la piscina (390 × 844 / 1440 × 900) | — | DPR ≤ 1,25 / 1,5 y escala adaptativa | 0,74 Mpx (DPR ≤ 1,5) | 1,3-5,2 Mpx (DPR ≤ 2) | 1,3-5,2 Mpx (DPR ≤ 2) |
| Llamadas de dibujo | 0 | 1 | 20 | 20 | 25 |
| Triángulos | 0 | 1 | 51 182 | 100 818 | 612 687 |
| Simulación (2 RT RGBA16F, 2 subpasos a 60 fps) | — | — | 82 × 202 celdas (0,26 MB) | 291 × 226 (1,05 MB) | 291 × 226 (1,05 MB) |
| Cáusticas: malla → RT RGBA16F con mipmaps | — | por píxel (jacobiano) | 118 × 217 → 384 × 688, 1 pasada (2,8 MB) | 241 × 208 → 832 × 704, 1 pasada (6,3 MB) | 344 × 298 → 1104 × 944, 3 pasadas R, G, B (11,1 MB) |
| Rayos (lecturas de cáusticas por píxel) | — | — | 6 | 8 | 12 |
| Partículas (1 llamada instanciada) | — | — | 310 (110 motas) | 720 (300 motas) | 720 (300 motas) |
| Posproceso | — | — | bloom + tono | bloom + tono | bloom + tono + SMAA |
| Texturas / programas | 0 / 0 | 1 (azar 256², 256 KB) / 1 | 27 / 12 | 27 / 12 | 33 / 15 |
| Descarga propia del nivel, gzip | 79-95 KB (AVIF; WebP 103-120, JPG 170-192) | 0 (va en la página) | ≈ 395 KB + cielo 0,38 MB | ≈ 395 KB + cielo 1,44 MB | ≈ 395 KB + cielo 1,44 MB |

- **En móvil el nivel 3 es el 2** (mismas medidas: sin dispersión ni SMAA, DPR ≤ 1,5). El gobernador recorta,
  en este orden: dispersión (solo nivel 3 de escritorio) → rayos → partículas → bloom → simulación (malla a
  la mitad por eje, ¼ de triángulos, y subpasos de 1/60 s) → 85 % → SMAA → 70 % → 55 % → nivel 1.
- **30 fps en reposo** (3 s sin scroll, puntero ni toques y con la entrada acabada): la mitad de todo lo de
  arriba mientras nadie toca la página.
- **El final de noche** cuesta menos que un vaso de día: las mismas 25 llamadas, pero sin los 12 rayos por
  píxel (se saltan con la noche entera) y con el halo del foco en forma cerrada (dos `atan` y una `exp`).
- Memoria de vídeo aparte de los RT de la tabla: los dos búferes HDR del compositor a la resolución del
  lienzo (del núcleo), el logo (348 × 426 RGBA16F, 1,2 MB, una vez) y el cielo (PMREM).
- **Peso común de la página**, gzip, igual en todos los niveles: HTML 18,0 KB, CSS 16,1, `main.js` 16,8,
  `agua.js` 10,5, `agua3d.js` 2,3, `importmap.js` 1,4, `propuesta-nav.js` 2,0 (las fuentes de Google y las
  fotos de ejemplo, como en la v1).
- **Lo que descarga el 3D** después de `load` (no toca el LCP), gzip: three (module + core) 192,5 KB,
  postprocessing 113,1, nucleo3d 16,3, HDRLoader 1,5, el motor en 6 archivos 55,2 (motor 18,9, glsl 18,7,
  sim 5,6, logo 4,1, partículas 4,1, cáusticas 3,8) y el ruido azul 16,1 (solo con rayos): **≈ 395 KB** más
  el cielo HDR (1,44 MB a 1k en escritorio, 0,38 MB a 512 en móvil). **Total ≈ 1,8 MB en escritorio y
  ≈ 0,8 MB en móvil** (tope del plan: 8-10 MB y 3 MB).
- **Lo que añade la etapa 4**, gzip: +1,5 KB en lo común (CSS del respaldo e impresión +0,55, `main.js`
  +0,47 por el reposo y lo que flota, `agua.js` +0,51 por la vuelta del gobernador) y +4,8 KB en el 3D
  (motor +2,29, glsl +1,82, cáusticas +0,33, sim +0,19). El respaldo sin WebGL baja de 229 KB (JPG de la v1)
  a 95 KB en AVIF (79 KB en vertical).
- **Sin GPU no se mide la fluidez:** en SwiftShader, 1-3 s por fotograma. Ver «Pendiente».
- **Tras la ronda 2**, gzip: HTML 18,3 KB, CSS 17,4, `main.js` 20,7 (la máscara por renglón), `agua.js` 16,3
  (el logo del SVG en el nivel 1), `agua3d.js` 5,0 y el motor en 6 archivos 71,2 (glsl 27,0, motor 24,1, sim
  5,9, logo 5,7, partículas 4,6, cáusticas 3,9): **≈ 410 KB de 3D** más el cielo, ≈ 1,85 MB en escritorio y
  ≈ 0,8 MB en móvil. Sin rayos por defecto, el ruido azul ya no se pide. Respaldos: 98/133/231 KB y 81/106/186 KB
  (AVIF/WebP/JPG, horizontal y vertical). 14 programas de sombreado en alta y 11 en media, sin avisos.

## Pendiente

**Lo que no se puede comprobar en la nube** (sin GPU y sin dispositivos reales); para el usuario, en su PC y
en el móvil:

1. **Fluidez con GPU real:** 60 fps en el PC (1440, DPR 2) y ≥ 30 en un móvil de gama media, y en qué
   escalón se queda el gobernador: `?debug` (nivel, modo, escala, fps). `?recortes=n` enseña cada escalón y
   `?recortes=99`, la vuelta al nivel 1 (en la nube solo se ha probado así, forzada). Si el PC no llega con
   los rayos, bajarlos a 8 en nivel 3 (`RAYOS` en `motor.js`).
2. **El reposo a 30 fps:** que no se note al quedarse quieto (las ondas siguen) y que el primer scroll o
   movimiento del puntero vuelva a 60 sin tirón.
3. **iPhone y Safari:** WebGL2 con RT de media precisión (con ellos, modo físico; sin ellos, analítico, que
   también está probado aquí con `?analitico`); `image-set()` con `type()` (Safari 17 o más; antes cae al
   JPG de la línea anterior) y la máscara del logo del respaldo (con `-webkit-mask`; sin máscara sale el
   logo liso, sin juntas); el DPR 3 limitado a 1,5.
4. **Táctil de verdad:** toques, la estela del dedo y el chapoteo del scroll con la inercia de iOS y Android.
5. **El final de noche en una pantalla OLED** y con el brillo bajo: el halo del foco sobre negro de verdad.
6. **Batería y temperatura** en el móvil con la página abierta un rato (el reposo a 30 fps ayuda).
7. **Lectores de pantalla reales** (VoiceOver, TalkBack): aquí solo se ha comprobado el orden del teclado y
   que el lienzo y lo decorativo no se anuncian.

**Abierto tras la corrección, ronda 1:**

- Foco LED del modo noche (leve 14): lente con reflector facetado y aro, y un destello solo para el foco.
- Rayos de sol y dolly (leve 15): rediseñarlos para que se vean o quitarlos y dar ese presupuesto a las
  cáusticas.
- La corona no deja anillos propios donde caen las gotas grandes tardías (haría falta pasar sus puntos de
  caída a la simulación).
- Con un relevo tardío (equipo lento o red lenta), el fundido al hacer scroll enseña un instante dos
  rejillas: igualar tesela y exposición entre niveles.
- Medir el arranque en el móvil real del usuario (el tope de la espera allí es de 1 s desde el primer
  pintado: en un móvil medio la entrada la hará casi siempre el nivel 1).

**Abierto tras la corrección, ronda 2:**

- El p90 de unos pocos renglones sueltos de las tarjetas de Piscinas (3,9-4,5:1) y del h3 «Hormigón
  proyectado» (2,4-2,8:1, letra grande) con la luz de su tramo: la mediana pasa en todo; subir más la máscara
  ya se ve como sombra. Si hace falta, bajar un poco la luz del tramo de Piscinas detrás de las tarjetas.
- La rosa de los vientos está pensada para 1440 (a la derecha de la entradilla); a 390 queda fuera de la
  primera vista de Zonas.
- Los destellos salen quietos en los respaldos (puntos claros sueltos): en una foto de piscina también.
- Medir con GPU real el relevo del 3D (fundido de 1,6 s tras la entrada) en el móvil del usuario.

**Abierto de etapas anteriores** (decisiones conscientes o detalles menores):

- Las motas casi no se ven en una captura fija: se notan al moverse y dentro de los haces (`VERT_PARTICULA`).
- La corona de la entrada queda medio tapada por el titular (la gota cae donde emerge el H1); se ve entera
  en los toques.
- Estrellas oscuras de 3-6 px en las cáusticas de una gota muy fuerte (cúspides de la malla plegada).
- `ondaEn` (lo que flota en el DOM) sigue al oleaje y a las gotas, no a la estela ni al chapoteo.
- En móvil, los anillos de más de 1 s apenas se ven en una captura fija (en movimiento se siguen).

## Créditos de código

Todo el código de `agua.js`, `agua3d.js` y `agua3d/` es propio. Técnicas publicadas que se reimplementan, sin
copiar código:

- **Cáusticas por razón de áreas de una malla de la superficie refractada y proyectada** al fondo y las
  paredes: «WebGL Water», Evan Wallace (2011, licencia MIT), reescrita para esta piscina (`agua3d/causticas.js`,
  `agua3d/glsl.js`). La versión analítica (inverso del jacobiano con la hessiana de las ondas) es la misma
  idea en fórmulas.
- **Transformada de distancia euclídea exacta:** Felzenszwalb y Huttenlocher, «Distance Transforms of Sampled
  Functions» (2012) (`agua3d/logo.js`).
- **Nitidez adaptativa al contraste al reescalar:** la idea de AMD FidelityFX CAS (licencia MIT), con una
  fórmula propia (`FRAG_NITIDEZ` en `agua3d/glsl.js`).
- **Ecuación de ondas** con Euler simpléctico, paredes de Neumann y capa esponja: método numérico clásico.
- Fresnel de Schlick (1994); GGX/Trowbridge-Reitz con Smith correlado (Walter et al. 2007; Heitz 2014);
  Beer-Lambert. Los fragmentos GLSL vienen del núcleo (`assets/3d/nucleo3d.js`).
- Hash entero «lowbias32» de Chris Wellons (dominio público), en el núcleo y en JS en los dos niveles.
- *(Etapa 3)* Generador xorshift32 de George Marsaglia («Xorshift RNGs», 2003) para sembrar las partículas
  (`agua3d/particulas.js`); ruido azul y su lectura con desfase por fotograma, del núcleo. La integración
  de la luz dispersada a lo largo del rayo (dispersión simple con la textura de cáusticas como mapa de luz)
  y la balística de las gotas son propias.
- Tono Khronos PBR Neutral: `NeutralToneMapping` de three.js (MIT) en el efecto de tono del núcleo, sobre
  `postprocessing` (pmndrs, Zlib); SMAA y bloom de `postprocessing` a través del núcleo.
- Cielo: HDRI «Kloofendal 48d Partly Cloudy (Pure Sky)» de Poly Haven, CC0 (`assets/3d/CREDITOS.md`).
- *(Etapa 4)* El foco LED del final: irradiancia de una fuente con lóbulo de coseno y la dispersión simple
  de una fuente puntual en un medio homogéneo integrada en forma cerrada a lo largo del rayo
  (∫ ds/r² = (atan((t − s₀)/h) + atan(s₀/h))/h), física de manual; el código es propio. Los respaldos
  (`herramientas/respaldos.js` y `.py`) y el logo en mosaico por CSS, propios; Pillow (HPND) solo en la
  herramienta, no en la página.
- *(Ronda 2)* Propios: la máscara de legibilidad por renglón (`main.js`), la rosa de los vientos (distancia a
  rombos con una fórmula propia y teselas cortadas por el dibujo), la línea de calle, el sumidero, las
  boquillas y el skimmer (`elementos()` en `agua3d/glsl.js`), el filtrado del gresite por eje y la lectura del
  SVG con formas básicas y `transform` (`agua3d/logo.js` y `agua.js`). El tono y el bloom siguen siendo los
  del núcleo.

## Peticiones al coordinador

- Etapa 1: script de captura «ir a una sección» y espera a las transiciones CSS en `esperar-3d.js`.

**Respuesta del coordinador (tras la etapa 1, commit 33e08ff):** hechas las dos. `tools/nube/ir.js` (`?ir=1200`,
`?ir=piscinas` o `?ir=piscinas:-150`; usa `Agua._nivel3.info().fotogramas` si existe) y `esperar-3d.js` espera ahora a
las fuentes y a las transiciones y animaciones CSS finitas (tope de 4 s). Revisión de las capturas de la etapa 1: la
piscina trazada funciona (perspectiva, pared, corchera y cáusticas creíbles). Lo que más se nota ahora es el logo en
teselas grandes y deformado por la refracción en la portada: es lo primero que ve Diego, que la etapa 2 lo deje nítido y
reconocible.

- Etapa 2: **medir con GPU real** la propuesta 1 (PC a 1440 con DPR 2 y un móvil de gama media) con `?debug`:
  fps, escalón del gobernador y modo (`fisico`). Es lo único de la etapa que la nube no puede comprobar.
- Etapa 2: nada que pedir del núcleo; no se ha tocado lo compartido.

**Respuesta del coordinador (tras la etapa 2):** la medida con GPU real no se puede hacer en la nube; queda apuntada
para el PR como comprobación del usuario (PC y móvil con `?debug`).

**Nota del coordinador (revisión de las capturas de la etapa 2, para la etapa 3):** el logo por SDF ya se lee nítido a
1440 y la gota que lo deforma es preciosa: no lo toques salvo para la intro. (1) Las orillas son lo que más se ve al
recorrer la página (una por sección seca): dales prioridad sobre los rayos y las partículas, y comprueba el paso por
una orilla también a 390. (2) Rayos y partículas con mesura: donde no hay texto y sin bajar el contraste que ya mediste
(mediana y p90 de la etapa 2 como referencia). (3) Intro: el H1 legible antes de 1,5 s también a 390 y en el nivel 1.
(4) Las tarjetas que flotan (fotos, `.plan`, `.plazos`…) tienen que dejar su sombra en el fondo (`Agua.sombras`): es lo
que hace creíble que flotan. (5) Guarda por subtarea (commit y «Estado y siguiente paso» del diario): el primer intento
de la etapa 3 se cortó por el límite de uso antes de guardar nada.

- Etapa 3: nada del núcleo. Una cosa de `tools/`: con `ir.js`, el `1440-00.jpg` de `qa-shot.mjs --no-scroll`
  sale con el DOM arriba del todo y el lienzo de la sección bajada (mezcla de dos estados); el bueno es
  `1440-eval.jpg`. Convendría que el disparo final no vuelva a subir la página o que lo diga el README.
- Etapa 3: el coordinador guardó una instantánea (b6d0003) con mi código de depuración de las partículas a
  medias; el commit siguiente (6241520) ya lo quita.

**Respuesta del coordinador (etapa 4):** hecho. Con `--no-scroll`, `qa-shot.mjs` ya no vuelve arriba para la captura
final: `<ancho>-00.jpg` sale donde dejó la página `--eval-file` (`tools/nube/ir.js`), igual que `<ancho>-eval.jpg`
(comprobado: diferencia 0 entre las dos). Está en la tabla de opciones de `tools/README.md`.

- Etapa 4: **`tools/linkcheck.mjs` se cae** con Node 22.23 contra `python3 -m http.server` (HTTP/1.0):
  `AssertionError assert(!this.paused)` dentro de undici, porque no se lee el cuerpo de las respuestas de
  la propia web. Arreglo de una línea en `check()`, justo antes de `return r.status;` (línea 21):
  `try { await r.arrayBuffer(); } catch {}`. Con esa copia (en la carpeta temporal, sin tocar `tools/`;
  el arreglo entró en `0f3edcb`): 14
  referencias del propio sitio, todas bien; 84 externas, 79 de Unsplash bien; las 3 que marca como rotas son
  falsos positivos: los `preconnect` a `fonts.googleapis.com` y `fonts.gstatic.com` (la raíz da 404) y la
  base `https://cdn.jsdelivr.net/npm/` de `importmap.js` (rama sin vendor; esta propuesta no la usa:
  en file:// se queda en el nivel 1).
- Etapa 4: **capturas del índice** (`assets/capturas/01-*.jpg`) y `compartir.jpg` con el motor nuevo. Recetas
  en «Cómo capturar cada estado»: la portada (`?calidad=alta&t=7.3&limpio` con `esperar-3d.js`), un toque
  con su corona (`&gota=0.16,0.75,0.42,1.1`) y el final de noche (`&ir=17440` a 1440 con `ir.js`).
- Etapa 4: **el selector de propuestas sale en todas las hojas al imprimir** (está fijo): un
  `@media print { … { display: none } }` en `assets/propuesta-nav.js` lo quitaría en las cinco. En la
  propuesta 1 ya no se imprimen el enlace «Saltar al contenido» ni el hueco del logo del móvil.
- Etapa 4: `herramientas/respaldos.js` (evaluación en la página) y `respaldos.py` (promedio del
  supermuestreo y AVIF, WebP y JPG con Pillow) valen para cualquier propuesta con un motor que sepa
  pintar sin texto; si interesa, pasarlas a `tools/`.
- Etapa 4: sigue en pie **medir con GPU real** (PC y móvil con `?debug`) y probar en iPhone/Safari: lista en
  «Pendiente».
- Corrección, ronda 1 (núcleo, sin tocarlo): (1) **PMREM horneado o precompilado**: `cargarCielo` hace
  `pmrem.fromEquirectangular` en el hilo principal y compila sus sombreadores de golpe (~200 ms de tarea
  larga en el arranque, con D3D11); un cielo ya prefiltrado en un archivo pequeño, o compilar antes con
  `compileAsync` los materiales del PMREM, lo quitaría. (2) **`fbm(vec3, n)` del núcleo**: su bucle de 12
  octavas con `break` cuesta ~0,45 s de compilación con D3D11 aunque se pidan 2 o 3; una versión con el
  número de octavas fijo (por ejemplo `fbm2`, `fbm3`) compilaría en una fracción. (3) **`detectarCalidad` en
  un módulo sin three**, para decidir el nivel antes de descargar ~800 KB (en la propuesta 1 se repiten en
  `agua3d.js` las comprobaciones baratas). (4) El primer contexto WebGL cuesta ~360 ms síncronos en Chrome
  con D3D11: conviene crearlo una sola vez por página (la sonda de `detectarCalidad` acepta `{ gl }`).
- Corrección, ronda 2: nada del núcleo; no se ha tocado lo compartido. Para las herramientas de QA de
  contraste (si hay alguna en `tools/verificacion/`): que no midan el texto que no se pinta, las respuestas
  cerradas de un `<details>` con `::details-content` (dan cajas aunque estén ocultas; se descartan con
  `el.checkVisibility()`) ni el texto `.solo-lector`; en esta propuesta eran 13 de los «fallos» de la ronda.
