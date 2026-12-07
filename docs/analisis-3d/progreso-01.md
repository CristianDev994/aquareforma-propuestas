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
- **Etapa 4 de 4 (niveles, respaldos y revisión): en curso.** Por subtarea:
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
  4. *Revisión completa:* en curso.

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
| Ajustes | `?debug` (panel con nivel, modo, tamaño, DPR, fps, S, H, vasos, simulación y cáusticas), `?tono=agx\|neutral\|aces`, `?expo=1.25`, `?vista=0.42`, `?grano=0.035`, `?simvista=1`, `?caushondo=0.009`, `?caushalo=0.3` |

Ejemplo: `tools/nube/captura.sh "http://127.0.0.1:8000/01-bajo-el-agua/?calidad=alta&t=7.3&limpio&gota=0.4,0.55,0.55" /tmp/…/p01 --widths=1440,390 --no-scroll --wait=1500 --eval-file=tools/nube/esperar-3d.js`.
Para una secuencia de anillos, la misma URL con edades 0.4, 1.0, 1.8 y 3.0 (con `?t=` fijo cada captura sale
igual siempre).

`Agua._nivel3.info()` da fotogramas, scroll, S, H, vasos, modo, logo (`svg` o `a mano`), simulación
(`nx, ny, dx`, pasos) y cáusticas (`rt`, `malla`, `pasadas`). Con `?debug`, `Agua._nivel3.simEstadistica()`
lee la simulación (altura mínima y máxima, pendiente máxima, rms) para comprobar que una gota se mueve.

Contraste: un `--eval-file` que espere al 3D y ponga `color: transparent` al texto de `.agua-sec` (sin tocar
los botones), y la luminancia relativa WCAG por zonas de la captura (mediana y p90 detrás de cada bloque).

## Coste y peso por nivel

- **Nivel 0** (sin WebGL): la imagen `img/agua-estatica.jpg` (229 KB). **Nivel 1:** `agua.js` en WebGL1, sin red.
- **Nivel 3, escritorio** (1440 × 900, DPR ≤ 2), por fotograma, modo físico:
  - Simulación: 2 subpasos a 60 fps (4 como mucho), cada uno un pase de 291 × 226 celdas con los impulsos
    dentro. 2 RT RGBA16F (≈ 1 MB).
  - Cáusticas: 3 pasadas (R, G, B) de una malla de 344 × 298 vértices (≈ 203 000 triángulos cada una,
    ≈ 610 000 en total) a un RT de 1104 × 944 RGBA16F con mipmaps (≈ 11 MB). Sin dispersión, 1 pasada.
  - Piscina: 1 pase a pantalla completa (1 triángulo) a DPR ≤ 2 × escala; por píxel 2 lecturas del cielo,
    2 de las cáusticas (nítida y halo), 1-2 de la simulación, el logo solo cerca del logo, ~13 senos de la
    vista, GGX de la tesela y del destello. Con escala < 1: RT HalfFloat reducido + pase de nitidez.
  - Posproceso del núcleo: RenderPass + bloom con mipmap blur (~12-15 pases a ½ resolución y menos) +
    EffectPass (tono) + SMAA. **≈ 25-30 llamadas de dibujo.** Logo: textura de 348 × 426 RGBA16F (≈ 1,2 MB),
    hecha una vez al arrancar (4 transformadas de distancia en la CPU).
- **Nivel 2, escritorio:** cáusticas 768² y malla 224² (1 pasada), sin SMAA; lo demás igual.
- **Nivel 2, móvil** (390 × 844, DPR ≤ 1,5): simulación 82 × 202 celdas (≈ 0,26 MB), cáusticas 1 pasada de
  118 × 217 vértices (≈ 50 000 triángulos) a 384 × 688 (≈ 2,8 MB con mipmaps), piscina a ≈ 0,74 Mpx, bloom,
  sin SMAA. **≈ 22 llamadas de dibujo.**
- **Etapa 3, lo que añade por fotograma (modo físico):** rayos, 12 lecturas de la textura de cáusticas + 1
  del ruido azul por píxel de la piscina en nivel 3 (8 en nivel 2 de escritorio, 6 en móvil), saltadas
  detrás del texto; primer escalón del gobernador tras la dispersión. Partículas: 1 llamada de dibujo
  instanciada, 720 instancias (1440 triángulos) en escritorio y 310 (620) en móvil, 1 lectura de textura
  por vértice en las motas y cuadrados de 2-10 px (relleno despreciable); la CPU solo sube 3 atributos
  (≈ 35 KB) en los fotogramas en que nace alguna. Sombras de lo que flota: hasta 16 rectángulos por píxel
  en la malla de cáusticas y en la vista. Ningún RT nuevo. **≈ 26-31 llamadas de dibujo** en nivel 3.
- **Sin GPU no se puede medir la fluidez:** en SwiftShader, 1-3 s por fotograma. Con GPU real hay que mirar
  `?debug` en el PC y en un móvil; el gobernador recorta si no llega a 60/30 fps.
- **Peso extra del 3D** (se descarga después de `load`, no toca el LCP), gzip: three.module.min +
  three.core.min 197 KB, postprocessing 116 KB, nucleo3d 16 KB, motor 39 KB en 6 archivos (cargador 2,4 KB,
  motor 13,9, glsl 9,8, sim 5,6, logo 4,2, cáusticas 3,5; antes 16 KB), HDRLoader 2 KB y el HDR del cielo:
  1,44 MB en escritorio (1k) y 0,38 MB en móvil (512). Ningún recurso nuevo descargado en la etapa 2.
  **Total ≈ 1,8 MB en escritorio y ≈ 0,75 MB en móvil** (lejos del tope de 8-10 MB y 3 MB).
  Etapa 3: `particulas.js` 4,2 KB, glsl 14,1 → 17,4 KB, motor 16,1 → 17,1 KB (gzip) y el ruido azul del
  núcleo (`assets/3d/ruido-azul-64.png`, 16,5 KB, solo si hay rayos): **≈ +25 KB**.

## Pendiente

- **Fluidez con GPU real:** no se puede medir en la nube. Comprobar con `?debug` en el PC (1440, DPR 2) y en un
  móvil de gama media. Si no llega: primero la dispersión y la resolución (ya en el gobernador); si hiciera
  falta, bajar la malla de cáusticas a 224² en nivel 3 o el DPR inicial.
- **30 fps en reposo** (plan §6): el bucle de main.js pinta a la velocidad del rAF mientras el agua está a la
  vista. Limitarlo cuando no hay scroll, puntero ni ondas de la simulación (etapa de acabado).
- **Gobernador hasta el nivel 1:** si con el 55 % aún no llega, hoy se queda ahí; el plan pide caer al nivel 1.
- **Fluidez de la etapa 3 con GPU real:** los rayos son lo más caro (12 lecturas por píxel); si el
  gobernador los quita enseguida en el PC, bajar a 8 en nivel 3.
- **Las motas en una captura fija apenas se ven** (decisión de arriba): juzgar en movimiento con GPU.
- **Corona de la entrada detrás del titular:** la gota cae donde emerge el H1 (es la coreografía), así que
  la mitad de la corona queda tapada por las letras; se ve entera en los toques.
- **Estrellas oscuras en las cáusticas** de una gota fuerte (cúspides de la malla plegada, 3-6 px), vistas
  en los toques a 1440: son de la malla (etapa 2), no de las partículas; mirar si la revisión las nota.
- **Más adelante:** respaldos (JPG/AVIF y versión vertical con logo) y capturas del índice regenerados con el
  motor; final de Contacto («Tu primer chapuzón»).
- **Detalles vistos en la QA:** en móvil los anillos de más de 1 s se ven poco en una captura fija (se apagan
  como deben; en movimiento se siguen); `ondaEn` (lo que flota en el DOM) no ve la estela ni el chapoteo,
  solo el oleaje y las gotas.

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
