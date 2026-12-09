export const meta = {
  name: 'mejora-3d-propuesta',
  description: 'Mejora 3D de una propuesta (args.id = p1, p3 o p5): cuatro etapas (ya hechas: por defecto se saltan), revisión visual y técnica adversarial, y corrección',
  whenToUse: 'Relevo de la mejora 3D: una vez por propuesta con args {id, desde: 4} (ver tools/relevo/LEEME.md)',
  phases: [
    { title: 'Etapa 1 · Base y luz' },
    { title: 'Etapa 2 · Agua y materiales' },
    { title: 'Etapa 3 · Coreografía' },
    { title: 'Etapa 4 · Escena y acabado' },
    { title: 'Revisión' },
    { title: 'Corrección' },
  ],
}

// Relevo: copia para una sesión nueva del flujo que mejoró las propuestas 1, 3 y 5 (instrucciones en
// tools/relevo/LEEME.md). Argumentos (todos opcionales salvo id):
//   id       'p1' | 'p3' | 'p5' (obligatorio)
//   desde    primera etapa que se ejecuta, 0-4. Las cuatro etapas ya están hechas en la rama mejora-3d, así
//            que en esta copia el valor por defecto es 4: no se lanza ninguna y el flujo va directo a
//            revisión y corrección. Pasa 0-3 solo si de verdad hay que rehacer etapas (horas de trabajo cada una).
//   rondas   rondas de revisión (visual y técnica en paralelo) + corrección (por defecto 2)
//   notaRondas  { desde: n, texto: '…' }: nota del coordinador al final de los encargos desde la ronda n (para
//            reanudar un flujo terminado con más rondas y otra consigna sin repetir las ya hechas)
//   previas  { visual, tecnica }: revisiones ya hechas (con el esquema ESQ_REVISION de abajo) que se usan en
//            la ronda 1 en lugar de lanzar ese revisor; p. ej. la técnica de P1 guardada en
//            tools/relevo/revision-tecnica-p1-ronda1.json
//   bloc     carpeta de trabajo para capturas y scripts (por defecto /tmp/aqf-bloc; no se sube)
//   antes    copia de trabajo de la v1 (etiqueta v1-entregada) servida en el puerto 8001 (por defecto /tmp/aqf-antes)
//   repo     ruta del clon. Por defecto /home/user/aquareforma-propuestas: si el clon está en otra ruta,
//            cambia esta constante o pasa args.repo
//   entorno  texto que se añade al final de todos los encargos cuando no se trabaja en la nube (rutas, GPU,
//            cerrojos sin flock…; ver tools/relevo/LEEME.md); manda sobre lo que digan los documentos del relevo
const REPO = (args && args.repo) || '/home/user/aquareforma-propuestas'
const SCRATCH = (args && args.bloc) || '/tmp/aqf-bloc'
const ANTES = (args && args.antes) || '/tmp/aqf-antes'
const FASES = ['Etapa 1 · Base y luz', 'Etapa 2 · Agua y materiales', 'Etapa 3 · Coreografía', 'Etapa 4 · Escena y acabado']

const PROPUESTAS = {
  p1: {
    n: '01', carpeta: '01-bajo-el-agua', nombre: 'Bajo el agua',
    analisis: '01-bajo-el-agua.md', concepto: '01-bajo-el-agua.md',
    contexto: `
TU PROPUESTA · «Bajo el agua». Elemento firma: toda la página es una piscina vista desde arriba; el contenido flota sobre el agua y las secciones «secas» la tapan con orillas. Arquitectura ya decidida (traspaso §6): js/agua.js (WebGL1, sin librerías) se queda como NIVEL 1 (instantáneo, sin red, para móviles flojos, file:// y fotograma fijo); encima va un motor nuevo js/agua3d.js con three.js WebGL2 que se carga tras load + requestIdleCallback solo en nivel ≥ 2 y SUSTITUYE LOS MÉTODOS DEL MISMO objeto window.Agua (no crea otro), con un fundido y liberando el contexto viejo; si algo falla, se queda el nivel 1 sin errores. js/main.js manda (un solo bucle rAF) y llama a Agua.frame(e) con {t, scrollY, scrollFondo, prof, luz, orillas, medir, ahoraMs}. Contratos (§6 «Lo que no se puede romper» de la propuesta 1): Agua.ok, frame, gota en px de ventana, logo desde .hero__mosaico + --alfa, ondaEn en CPU (sin readPixels), captura y ?calidad; ganchos #agua-lienzo, .lista, html.agua-lista/.sin-webgl, .hero__gota-caida + animación caer, .hero__flota, .hero__pista, #refraccion*, .agua-sec, .seco[data-orillas], section[data-prof], orillas SVG, NO_AGUA y profundímetro; ola() está duplicada en main.js y en el GLSL y deben coincidir; contraste AA del texto sobre el agua; impresión sin agua; el logo es PROVISIONAL y debe seguir siendo fácil de cambiar.`,
    etapas: [
      {
        titulo: 'Base, piscina trazada y óptica',
        encargo: `1. Licencias ya: sustituye en js/agua.js (nivel 1) la cáustica derivada de Shadertoy y los hashes no comerciales por código propio con un aspecto igual o mejor (sigue siendo WebGL1 sin librerías). Revisa también main.js por si hay hashes de ese tipo.
2. Motor js/agua3d.js con three (importmap compartido + 'aqf3d'): carga diferida, solo nivel ≥ 2 (detectarCalidad; ?nivel=0-3 y ?calidad= lo fuerzan), compileAsync, fundido desde el nivel 1 sustituyendo los métodos del mismo window.Agua, liberando el contexto viejo; con fallo, nivel 1 sin errores; con file:// (window.AQF3D_RECURSOS falso) ni lo intenta.
3. Piscina trazada por píxel en un pase a pantalla completa: cámara vertical en perspectiva con el plano del agua (z = 0) a escala de 1 px CSS, para que las orillas del DOM sigan cuadrando; nunca inclinada (la profundidad sale de desplazar el frustum con setViewOffset y de un dolly-zoom); por píxel: rayo → normal de la superficie → Snell (1/1,333) → intersección analítica con suelo y paredes. Profundidad por tramo desde data-prof (nueva Agua.mundo(secciones), llamada desde medir()), suelo en pendiente entre tramos; el paralaje sale de la geometría y respeta el contrato de scroll con main.js.
4. Óptica: absorción por canal (parte de ≈ 0,35/0,06/0,015 m⁻¹ y ajusta para que lo hondo tienda a Abismo #05304A), Fresnel de Schlick con el cielo (HDRI del núcleo en PMREM o Sky procedural) y el sol que mide cargarCielo, destello especular del sol en las ondas.
5. Gresite de vidrio procedural: normal por tesela, GGX, junta hundida con AO analítica, tesela de 2,5 cm físicos, variación por tesela con hash propio, brillo vítreo.
6. Tone mapping Neutral frente a AgX (elige con capturas), gestión de color correcta; ?t= congela el tiempo, ?debug; DPR ≤ 1,5 móvil / ≤ 2 escritorio; pausas; movimiento reducido = fotograma fijo; sin WebGL = imagen; senalarListo().`,
        hecho: 'con ?calidad=alta&t=7.3 la portada y dos secciones de distinta profundidad se ven con perspectiva y volumen reales (paredes, profundidad, refracción, gresite de vidrio, absorción y reflejo), las orillas del DOM cuadran con el agua a varias alturas de scroll, el nivel 1 está libre de código no comercial y se ve como mínimo igual que en v1, y la consola está limpia.',
      },
      {
        titulo: 'Agua viva, cáusticas, logo y posproceso',
        encargo: `1. Superficie viva: simulación de altura en GPU (GPUComputationRenderer o ping-pong propio, half-float; 256² en escritorio y 128² en móvil; desplazada con el scroll) + oleaje analítico con las fases calculadas en CPU (ola() de main.js y del shader deben coincidir); Agua.gota alimenta la simulación; estela continua del puntero y chapoteo suave al acelerar el scroll; ondaEn se queda en CPU. Sin half-float renderizable: oleaje analítico.
2. Cáusticas físicas (técnica de «WebGL Water» de Evan Wallace, MIT; cítala, impleméntala tú): malla de la superficie refractada y proyectada al suelo y a las paredes, intensidad por razón de áreas, render target de 512² en móvil y 1024² en escritorio, dispersión RGB solo en el nivel alto, más difusas en lo hondo.
3. Logo por SDF generado al iniciar desde los path del SVG (Path2D → campo de distancias), con teselas cortadas en el contorno y más finas dentro del logo; nítido a 1440 y a 390 (en móvil, .hero__mosaico más grande y en agua libre; CSS L348-352). Fácil de cambiar por el logo definitivo.
4. Posproceso: bloom de los destellos del sol y las cáusticas, SMAA en escritorio, grano fino; escala dinámica de resolución con un pase de nitidez tipo CAS escrito por ti; sin TAA.`,
        hecho: 'una secuencia de fotogramas a tiempo fijo muestra anillos de onda nítidos que se propagan y crean cáusticas reales en el fondo y las paredes, el logo se lee a 1440 y a 390, los destellos no tienen aliasing y el nivel 2 (móvil) sigue siendo razonable en coste.',
      },
      {
        titulo: 'Intro, orillas espectaculares, rayos y partículas',
        encargo: `1. Intro (≤ 2,5 s; el H1 legible antes de 1,5 s): cae la gota (.hero__gota-caida / caer) → corona de gotas + anillo de espuma → anillo de cáustica real → se enciende el sol → el logo aparece tras el frente de onda. Curvas propias del núcleo, ritmo cuidado.
2. Orillas espectaculares: pared en perspectiva bajo cada línea de agua, con cenefa, cáusticas y quiebro de refracción; menisco sincronizado con ola(); espuma y spray según el oleaje; dolly-zoom suave «se hace más hondo» al pasar a un tramo más profundo; el borde duro sigue siendo el SVG.
3. Rayos de luz por dispersión dentro del agua, muestreando la textura de cáusticas (6-16 muestras con el ruido azul del núcleo); partículas: burbujas, motas en suspensión y salpicaduras.
4. Sombras en el fondo de lo que flota (nueva Agua.sombras(rects): fotos, bloque del H1, .plan, .plazos…) y máscara de legibilidad detrás del texto para mantener el contraste AA.
5. Interacción con mesura: estela del puntero o del dedo, gotas al tocar, chapoteo con scroll rápido; sin mareo y sin secuestrar el scroll.`,
        hecho: 'secuencias de fotogramas de la intro (?t de 0 a 2,5) y del paso por una orilla son espectaculares y legibles, el texto mantiene contraste AA, y con movimiento reducido hay un fotograma fijo bonito sin intro ni partículas.',
      },
      {
        titulo: 'Niveles, respaldos y revisión completa',
        encargo: `1. Niveles y degradación automática con el Gobernador (orden: dispersión → rayos → partículas → bloom → simulación → escala → nivel 1); 30 fps en reposo; DPR; tabla de coste estimado por nivel en el diario.
2. Respaldos: regenera img/agua-estatica.jpg (y WebP/AVIF, y una versión vertical con logo si mejora el móvil) con el motor nuevo (?t= congelado, a 2×) para el respaldo sin WebGL y, si mejora el LCP, como primer pintado.
3. Final en Contacto («Tu primer chapuzón») con luces LED nocturnas sutiles solo si queda redondo y ligero; si no, nada.
4. Revisión completa: contratos uno a uno, consola limpia, node tools/linkcheck.mjs http://127.0.0.1:8000/ 01-bajo-el-agua/, QA a 1440 y 390 con --shots=8, --reduced-motion, sin WebGL (?nivel=0), impresión y teclado; peso añadido en KB por nivel; guía de capturas y lista de lo no verificable aquí (GPU real, iPhone/Safari) en el diario.`,
        hecho: 'todo lo anterior está verificado con capturas y apuntado en el diario, y no queda ningún error de consola ni petición fallida.',
      },
    ],
    focoArte: 'agua (refracción, absorción por profundidad, Fresnel y reflejo del cielo, cáusticas, ondas y espuma), gresite de vidrio, paredes y orillas en perspectiva, logo, intro, rayos y partículas, sensación de profundidad, coherencia del agua con el DOM al hacer scroll (sin desfases), legibilidad del texto encima y que no maree.',
    focoTecnico: 'contrato window.Agua (mismo objeto, métodos sustituidos, frame/gota/ondaEn/logo/captura), un solo bucle rAF, nivel 1 (agua.js) intacto y libre de código no comercial, ola() idéntica en CPU y GLSL, profundímetro y líneas de agua, NO_AGUA, fundido y liberación del contexto viejo, file:// sin errores, impresión sin agua.',
  },
  p3: {
    n: '03', carpeta: '03-del-plano-a-tu-casa', nombre: 'Del plano a tu casa',
    analisis: '03-del-plano-a-tu-casa.md', concepto: '03-del-plano-a-tu-casa.md',
    contexto: `
TU PROPUESTA · «Del plano a tu casa». Elemento firma: una maqueta 3D de una casa con piscina que pasa del plano técnico (líneas) a la casa terminada según el scroll, con 9 fichas (hotspots) de servicios. Estética técnica, de plano y de obra bien hecha: no puede acabar pareciéndose a la propuesta 5. Hoy: importmap three@0.170.0 inline (index.html L32-39) y módulo inline initMaqueta() (L1286-1955); js/main.js convierte el scroll en AQF.stage.t por tramos (PTS, otros en móvil). Contratos (§6 «Lo que no se puede romper» de la propuesta 3): AQF.stage {t,p,k3,estatico}, eventos aqf:*, AQF.abrirFicha, AQF.sim; precios solo de PRECIOS/textoPrecio con su nota; canvas#maqueta (role img, aria-label «ilustrativa»), #cotas, #hotspots con los 9 data-ficha e inert, .fichas-lista, dialog#ficha, HUD (data-modo, data-girar, #fase-txt, barra --t); clases .is-3d/.no-webgl/.is-static/.is-terminado/.is-ficha, --t/--sky, .solo-3d/.sin-3d/.solo-anim/.sin-anim; respaldo sin WebGL2 o con contexto perdido → alzado SVG + imagen descargada solo entonces; encaje con setViewOffset en escritorio, tableta y móvil; puntos con cambio de lado y .is-behind; cotas del modelo (26,00 m, 18,00 m, 8 × 4 m, ▽ +3,50, +6,80, −1,80) coherentes con el alzado SVG; simulador y Gantt intactos; rótulo visible de maqueta ilustrativa si se vuelve fotorrealista; ninguna figura que pase por Diego o su equipo.`,
    etapas: [
      {
        titulo: 'Infraestructura, cielo, IBL, sombras y posproceso',
        encargo: `1. Pasa el módulo inline initMaqueta() a js/maqueta.js clásico con await import('three') y 'aqf3d'; quita el importmap inline de three@0.170.0 y usa ../assets/3d/importmap.js; adapta a three 0.187 (build partida, cambios de API desde r170).
2. Niveles 0-3 (detectarCalidad; ?calidad= o ?nivel= lo fuerzan) y Gobernador (DPR 2 → 1,5 → 1,25; quita AO, sombras, reflejo); render bajo demanda (solo cuando cambian t, la cámara, una ficha o hay agua animada; agua a 30 fps en reposo).
3. Canvas opaco: cielo y suelo dentro de WebGL (HDRI del núcleo con fondo, o un cielo que case con la estética de plano), scene.fog en vez del alfa del terreno, horizonte genérico; --sky queda solo para el texto; respaldo: el degradado actual.
4. IBL real: HDRI «puresky» → PMREM con el sol que mide cargarCielo y sombras suaves de verdad (frustum ceñido a la casa, PCF/VSM bien ajustadas, shadow.autoUpdate = false en reposo).
5. Posproceso con crearPosproceso del núcleo: N8AO, bloom HDR, SMAA (MSAA en escritorio si compensa); AgX frente a Neutral, elegido con capturas.
6. Parámetros deterministas para capturar cualquier estado sin scroll (p. ej. ?etapa=0.62 que fije AQF.stage.t, ?ficha=<id>, ?modo=plano|terminado, ?hora=) + senalarListo().
7. Licencias: sustituye caustic() (Shadertoy, no comercial) y cualquier hash dudoso por los del núcleo o propios.`,
        hecho: 'el plano, la obra a medias y la casa terminada se capturan de forma determinista con IBL real, sombras suaves alineadas con el sol, AO y canvas opaco; todos los contratos siguen y la consola está limpia.',
      },
      {
        titulo: 'Materiales PBR, tapas de sección y agua',
        encargo: `1. Materiales: RoundedBoxGeometry (biseles de 1-2 cm) para el render, con aristas y proxy de profundidad desde la caja recta; revoco con mapeo triplanar (revoco-blanco), aluminio antracita, vidrio físico con interior mapping (estancias sugeridas), porcelánico con juntas, coronación de piedra (travertino), gresite con normal y clearcoat, madera donde toque. Variación sutil para que no parezca CAD.
2. Tapas de sección con !gl_FrontFacing en los muros cortados durante la obra: color de corte + trama, en el lenguaje gráfico de un plano técnico.
3. Agua de la piscina (8 × 4 m, fondo de 1,2 a 1,8 m): raytrace analítico del vaso (refracción 1/1,333 → paredes y fondo inclinado → gresite + cáusticas propias + absorción de Beer-Lambert), Fresnel de Schlick con el entorno, normales animadas, brillo GGX que alimente el bloom, espuma en el borde; Reflector a 0,5× solo en escritorio de nivel alto. Deja el material preparado para el llenado (nivel, turbulencia, espuma), que coreografía la etapa siguiente.`,
        hecho: 'las capturas de la casa terminada (de día y de tarde, de cerca y de lejos) parecen una visualización arquitectónica seria, el agua es creíble, y una captura de obra a medias muestra tapas de sección limpias.',
      },
      {
        titulo: 'Plano ploteado, secuencia de obra y cámaras de ficha',
        encargo: `1. Plano ploteado: LineSegments2/LineMaterial (≈ 1,5 px) con orden de dibujo y plumilla brillante; cotas que se dibujan; arranque cenital casi ortográfico (dolly-zoom) que se inclina mientras se extruyen los muros. En el nivel bajo, las líneas actuales.
2. Secuencia de obra con una línea de tiempo propia (Linea del núcleo) gobernada por tCur: replanteo → excavación → ferralla (instancias) → gunitado (partículas) → pilares y forjados con encofrado → hiladas + andamio → revoco en barrido → carpintería con destello → solado, césped que se desenrolla, riego y árboles → llenado de la piscina con chorro, espuma y turbulencia → luz de tarde. Una sola tabla AQF.FASES para el HUD, aria-pressed, los puntos y el 3D (sin duplicar umbrales con main.js). Sin contar días ni semanas.
3. Cámara por ficha: tabla SHOTS + transición que no atraviese muros y respete setViewOffset; cortes con estancias (cocina, baño con plato a ras de suelo, pladur), rayos X para Instalaciones, despieces por capas con el vocabulario de la ficha, sin espesores ni cifras nuevos.`,
        hecho: 'una secuencia de fotogramas con ?etapa de 0 a 1 cuenta la obra de forma creíble y espectacular, con buen ritmo y curvas, y cada una de las 9 fichas tiene su plano de cámara.',
      },
      {
        titulo: 'Paisaje, atrezo, respaldo y revisión completa',
        encargo: `1. Paisaje: olivos y cipreses procedurales propios (o modelos CC0 adecuados de assets/3d/modelos) con corteza y atlas de hojas CC0, LOD y viento suave (no en el césped artificial); césped con briznas o shell texturing; lavanda y buganvilla instanciadas; atrezo (escalera inoxidable, tumbonas, sombrilla, balizas, palés, valla de obra) solo si suma realismo y poco peso; sin personas (como mucho figuras de escala blancas, mejor ninguna).
2. Sol en time-lapse entre fases (sin contar días); PCSS o VSM en escritorio y PCF de 1024 en móvil.
3. Respaldo sin WebGL: regenera la imagen de respaldo con el motor nuevo (rotulada como ilustración) y mantén la carga diferida.
4. Revisión completa: contratos uno a uno (simulador y Gantt comparados con v1 en http://127.0.0.1:8001/03-del-plano-a-tu-casa/), consola limpia, node tools/linkcheck.mjs http://127.0.0.1:8000/ 03-del-plano-a-tu-casa/, QA a 1440 y 390 con --shots=8, --reduced-motion, sin WebGL, teclado y fichas; peso añadido y coste por nivel; guía de capturas y lo no verificable aquí en el diario.`,
        hecho: 'todo lo anterior está verificado con capturas y apuntado en el diario, sin errores de consola ni peticiones fallidas.',
      },
    ],
    focoArte: 'plano ploteado (líneas, cotas, plumilla), transición plano → obra → casa y su ritmo, credibilidad de cada fase de obra, materiales (revoco, vidrio, aluminio, piedra, porcelánico, gresite), tapas de sección, agua de la piscina, cielo, IBL y sombras, vegetación y atrezo, planos de cámara de las fichas, y que siga teniendo una estética técnica propia distinta de la propuesta 5.',
    focoTecnico: 'AQF.stage y eventos aqf:*, fichas (hotspots, dialog, teclado, inert, .fichas-lista), HUD y modos Plano/Terminado, encaje setViewOffset en escritorio/tableta/móvil, simulador y Gantt exactos frente a v1, cotas coherentes con el alzado SVG, respaldo sin WebGL (alzado SVG + imagen), render bajo demanda y pausas.',
  },
  p5: {
    n: '05', carpeta: '05-tu-primer-chapuzon', nombre: 'Tu primer chapuzón',
    analisis: '05-tu-primer-chapuzon.md', concepto: '05-tu-primer-chapuzon.md',
    contexto: `
TU PROPUESTA · «Tu primer chapuzón». Elemento firma: tu piscina en 3D, configurable (tipo, medidas, gresite, coronación, extras, día/noche) con precio orientativo en vivo, y su obra en 8 fases ligada al scroll hasta el primer chapuzón. Tono cercano y de verano: no puede acabar pareciéndose a la propuesta 3. Hoy: js/main.js (precio, AQF.config, eventos) y js/escena-piscina.js (escena: window.AQF_escena3D(THREE, extras)) como scripts clásicos defer; un módulo inline (index.html L1011-1029) importa three@0.170.0 de jsDelivr. Contratos (§6 «Lo que no se puede romper» de la propuesta 5): precio en vivo (PRECIOS y su fórmula, [data-cfg-rango], [data-cfg-m], [data-cfg-plazo], [data-cfg-anuncio], [data-cfg-wa] ×2, [data-cfg-email]; profundidad() idéntica en la escena y en main.js); eventos aqf:piscina|vista|dianoche|3d-listo|chapuzon|escena-lista y AQF.config; clases js rm sin-3d con-3d es-noche en-obra cfg-activa, .escenario.listo/.interactivo/.arrastrando, li[data-fase].activa, [data-velo]; aqf:3d-listo en el primer fotograma (si no, a los 9 s pasa a sin-3d); cascada ⇄ extra cascada, desbordante → vista «mar», noche solo con LED; encuadre adaptativo, umbral móvil de fases, arrastre solo en el configurador (pan-y) con botones de vista; movimiento reducido: nada automático y fases en lista; sin WebGL o con ?sin3d: foto + SVG [data-ilustracion] vivo; leyenda «Recreación 3D ilustrativa»; sin personas ni marcas.`,
    etapas: [
      {
        titulo: 'Base, cielo con horas, IBL y posproceso',
        encargo: `1. three 0.187 a través de ../assets/3d/importmap.js: quita el importmap y el módulo inline de jsDelivr; mantén o adapta el arranque (window.AQF_escena3D / aqf:escena-lista) con import() dinámico; ojo a la build partida y a los cambios de API desde r170.
2. Parte escena-piscina.js (1826 líneas) en archivos con responsabilidades claras (p. ej. js/escena/{base,cielo,vaso,agua,obra,jardin,camara}.js), sin cambiar todavía el comportamiento; profundidad() idéntica a la de main.js.
3. Niveles 0-3 con detectarCalidad + la medición durante la grúa de entrada; Gobernador (AO → reflejo → bloom → ondas → DPR) con histéresis; primer fotograma barato y mejora progresiva (aqf:3d-listo cuanto antes y siempre antes de 9 s, también con SwiftShader); compileAsync; animación por tiempo real (hoy el tope de dt de 0,08 s pone la grúa a cámara lenta en equipos lentos).
4. Parámetros deterministas: ?calidad=, ?fase=4.5, ?vista=agua, ?noche, ?hora=, ?t= / ?congelar y los de configuración que necesites + senalarListo().
5. Cielo e IBL con el núcleo: kloofendal (día), kloppenheim_06 (hora dorada), qwantani_dusk_2 (hora azul) y noche (qwantani_moon_noon oscurecido o cielo procedural) → scene.environment + fondo, cacheados por estado; sol con disco que mueve la luz y las sombras (el que mide cargarCielo); un parámetro «hora» (mediodía, dorada, azul, noche) en vez de aplicarNoche(), con transición suave; la exposición nocturna pasa al tone mapping; destellos del sol en el mar.
6. Posproceso con crearPosproceso: N8AO (nivel 3), bloom, SMAA; AgX frente a Neutral mirando el color del gresite.
7. Licencias: sustituye caustica() (Shadertoy, no comercial) y los hashes fract(sin…)/fract(p*vec2…) del GLSL y el de JS por los del núcleo o propios.`,
        hecho: 'el configurador y tres fases de obra se ven con IBL real y sombras alineadas con un sol visible, día/dorada/azul/noche funcionan, cualquier fase se captura de forma determinista, aqf:3d-listo llega antes de 9 s y la consola está limpia.',
      },
      {
        titulo: 'Agua física, ondas, cáusticas y materiales PBR',
        encargo: `1. Agua física: MeshPhysicalMaterial (transmission, ior 1,333, thickness) + onBeforeCompile (normales del heightfield, grosor de Beer-Lambert desde profundidad(), espuma, LED), o un sombreado analítico equivalente si da mejor resultado o coste; reflexión planar a ½ resolución en nivel ≥ 2 (coronación, palmeras, sombrilla, casa); por debajo, solo IBL; en móvil, transmissionResolutionScale (r187).
2. matVaso → MeshStandardMaterial/MeshPhysicalMaterial con inyección (gresite con junta rehundida, rugosidad por tesela, clearcoat suave), para heredar sombras, IBL y niebla; los colores de GRESITES no cambian.
3. Ondas, cáusticas y espuma: heightfield en GPU (ping-pong de 64²/128²/256² según el nivel; sin render a float, ondas analíticas) con impulsos del flotador, la cascada, el desborde y los cambios de medidas; cáusticas de malla refractada (técnica de Evan Wallace, MIT, citada e implementada por ti) en nivel ≥ 2, proyectadas al fondo y las paredes y enmascaradas por la sombra; en nivel 1, una cáustica procedural propia; espuma en desborde, cascada y playa.
4. PBR CC0 (assets/3d; 1k en escritorio, 512 en móvil): coronación de piedra con canto romo y variación por pieza, pavimento, tarima, encalado, tierra, gunita, acero corrugado, lona y flotador con clearcoat; si una carga falla, respaldo plano sin errores.`,
        hecho: 'capturas a ras de agua y desde arriba muestran agua creíble (reflejo del entorno con Fresnel, refracción del gresite, absorción por profundidad, cáusticas y ondas) y materiales PBR coherentes con la luz, en día y en noche con LED.',
      },
      {
        titulo: 'Obra realista, chapuzón y configurador vivo',
        encargo: `1. Obra ligada al scroll (leerScroll() sigue mandando; Linea del núcleo para las subanimaciones): replanteo con cordel en catenaria; excavación irregular con polvo; ferralla 3D instanciada; boquilla de gunitado con un frente húmedo → seco que tapa la ferralla; gresite en placas de 30 × 30 cm colocadas en ola; caseta que se monta (no que escala); llenado con manguera y turbidez que se aclara; time-lapse de nubes y sol sin contador de días.
2. Cámara: trayectorias Catmull-Rom por fase relativas al encuadre (encuadrar()), micromovimiento en la portada y «rebobinado» en vez del velo.
3. Chapuzón final: cámara a ras de agua con DOF (nivel ≥ 2), flotador con squash, corona de gotas (≈ 3000/1000/300 según nivel), anillo de espuma y pulso de cáusticas; sin personas; sigue emitiendo aqf:chapuzon.
4. Configurador vivo: ola de teselas al cambiar el gresite, chapoteo al cambiar medidas, agua que rebosa en la desbordante; noche con LED como SpotLight con mapa de cáusticas sobre sombrilla, muros y troncos, con encendido secuencial. Con movimiento reducido, cambios instantáneos.`,
        hecho: 'secuencias de fotogramas de cada fase y del chapuzón (con ?fase= y ?t=) muestran una obra creíble y un final espectacular, el configurador responde con vida y el precio en vivo sigue exacto.',
      },
      {
        titulo: 'Jardín, fondo, pósters y revisión completa',
        encargo: `1. Jardín y fondo: césped PBR con briznas instanciadas (nivel 3); palmera, olivo y ciprés procedurales propios (o modelos CC0 adecuados de assets/3d/modelos) con cortezas y atlas de hojas CC0, LOD y viento suave; impostores o cámaras que no enseñen la ladera low-poly; mar con oleaje Gerstner propio y destellos; casa con huecos y materiales dignos; atrezo ligero (tumbonas, sombrilla, macetas) si suma realismo.
2. Pósters 1440×900 y 390×844 de la escena nueva, renderizados con el propio motor (?congelar, a 2×) para el primer pintado y para la versión sin WebGL, rotulados «Recreación 3D ilustrativa».
3. Rendimiento y peso: tabla por nivel en el diario; carga por fases (lo de la obra cuando se acerca), 512 en móvil.
4. Revisión completa: contratos uno a uno (precio en vivo con varios casos comparado con v1 en http://127.0.0.1:8001/05-tu-primer-chapuzon/), consola limpia, node tools/linkcheck.mjs http://127.0.0.1:8000/ 05-tu-primer-chapuzon/, QA a 1440 y 390 con --shots=8, --reduced-motion, ?sin3d y teclado; guía de capturas y lo no verificable aquí en el diario.`,
        hecho: 'todo lo anterior está verificado con capturas y apuntado en el diario, sin errores de consola ni peticiones fallidas.',
      },
    ],
    focoArte: 'agua (Fresnel, reflejo, refracción, absorción, cáusticas, ondas, espuma), gresite y coronación, cielo y horas (día, dorada, azul, noche con LED), credibilidad de cada fase de obra, chapuzón final, configurador vivo, jardín, mar y fondo, cámara, y que conserve su tono cercano y veraniego distinto de la propuesta 3.',
    focoTecnico: 'precio en vivo exacto frente a v1 (varios casos de tipo, medidas y extras), eventos aqf:* y AQF.config, aqf:3d-listo antes de 9 s, vistas y arrastre (pan-y), fases en lista con movimiento reducido, ?sin3d con foto + SVG vivo, encuadre adaptativo en escritorio y móvil, leyenda «Recreación 3D ilustrativa».',
  },
}

const id = args && args.id
const P = PROPUESTAS[id]
if (!P) throw new Error('args.id debe ser p1, p3 o p5')
// En el relevo las cuatro etapas ya están hechas: por defecto se empieza en 4 (solo revisión y corrección).
// Un 0 explícito sí cuenta (por eso no vale «args.desde || 4»).
const desde = args && Number.isInteger(args.desde) ? args.desde : 4
if (desde < 0 || desde > 4) throw new Error('args.desde debe ser un entero de 0 a 4')
const rondas = args && Number.isInteger(args.rondas) && args.rondas > 0 ? args.rondas : 2
const previas = (args && args.previas) || {}

const contextoComun = `
Eres parte del equipo que mejora el 3D de las propuestas 1, 3 y 5 de la web de Aquareforma (reformas de viviendas y piscinas en la provincia de Málaga): varios agentes trabajan a la vez, cada uno en su carpeta. A ti te toca la PROPUESTA ${P.n} · «${P.nombre}» (carpeta ${P.carpeta}/). Repositorio ${REPO}, rama mejora-3d (ya activa). Ya tienes CLAUDE.md cargado.

Encargo del usuario, con sus palabras: «pulir al máximo el 3D y las animaciones de las propuestas 1, 3 y 5, con el máximo realismo y animaciones espectaculares», y «con pies de plomo para las licencias: esta web es de una empresa que la usará para que la encuentren los clientes y comunicarse con ellos; las licencias que prohíban ese uso, no las uses».

ANTES DE NADA, lee en este orden:
1. El diario de la propuesta, docs/analisis-3d/progreso-${P.n}.md (si no existe, créalo con estas secciones: Estado y siguiente paso · Hecho por etapa · Decisiones · Cómo capturar cada estado · Coste y peso por nivel · Pendiente · Créditos de código · Peticiones al coordinador). Es la memoria entre etapas: lo escribieron los agentes anteriores y lo leerán los siguientes. Mira también git log --oneline -15 -- ${P.carpeta} y git status --short -- ${P.carpeta}: si hay cambios sin guardar en la carpeta, son de un intento anterior de esta misma etapa que se cortó; revísalos y continúa desde ahí, no los descartes sin mirarlos.
   Lee también docs/relevo/estado-${id}.md (estado de la propuesta en el relevo entre sesiones: §3 lo que no se ha podido verificar, §4 hallazgos de la ronda 1, §5 pendiente, §7 cómo capturar cada estado).
2. docs/traspaso-3d.md: §4 («terminado»), §5, la sección de tu propuesta en §6 y §8.
3. docs/analisis-3d/${P.analisis} (análisis con archivos, líneas y «lo que no se puede romper») y docs/conceptos/${P.concepto} (idea y elemento firma); docs/contexto.md para cualquier texto.
4. La cabecera de assets/3d/nucleo3d.js (API común: calidad, Gobernador, Reloj, curvas, Linea, cielos HDR con su sol, materiales PBR, posproceso, captura determinista, GLSL propios, ruido azul), assets/3d/importmap.js, assets/3d/recursos.json y assets/3d/CREDITOS.md (recursos CC0 ya descargados: cielos, texturas, atlas de hojas, modelos) y tools/README.md.
${P.contexto}
(Lo que este resumen llama «Hoy» es la v1, antes de la mejora: el estado actual del código está en el diario de la propuesta.)

NOTAS DEL NÚCLEO Y DE LOS RECURSOS (comprobadas por el coordinador):
- cargarCielo(renderer, id, …) mide el sol en el propio HDR y lo devuelve en «sol» (direccion ya girada, color, intensidad, difuso, elevacion, azimut); por defecto lo quita del entorno para que lo ponga la luz direccional (orientarSol). Usa ese sol; hdri/soles.json es solo orientativo. En kloppenheim_06 y qwantani_dusk_2 el sol está velado (difuso = true, intensidad 0): la escena decide la intensidad de la luz (con el sol bajo, las sombras apenas se ven por debajo de 6-10). Solo kloofendal_48d_partly_cloudy_puresky, kloppenheim_06_puresky y qwantani_dusk_2_puresky traen fondo JPG (pedirlo para qwantani_moon_noon da un 404).
- crearPosproceso es async y hace él el tone mapping (deja renderer.toneMapping = NoToneMapping); con fondoDirecto (por defecto) el fondo JPG no se revela dos veces, pero lo transparente sin depthWrite delante del cielo sale sin tono. N8AO no admite MSAA: en nivel 3 con AO va SMAA. detectarCalidad con SwiftShader y sin forzar da nivel 1 (para ver la versión buena, ?calidad=alta). Gobernador.registrar(dtMs, marcaDeRAF).
- Modelos .glb: GLTFLoader con setMeshoptDecoder(MeshoptDecoder) de 'three/addons/libs/meshopt_decoder.module.js'; medidas reales en caja_m de recursos.json. Atlas: color WebP RGBA con alphaTest ≈ 0,5 (o alphaHash) y DoubleSide; hojas-olivo hay que desaturarla y teñirla a verde grisáceo; no hay atlas de fronda de palmera ni de flor de buganvilla (folíolos sobre un raquis procedural; hojas-buganvilla teñidas de fucsia). Las texturas de más de 1 MB a 1k (tierra, cesped, hormigon-proyectado, grava, corteza-olivo) van a 512 en móvil.
- Recursos nuevos: texturas gresite-mosaico (placa de 30 cm con teselas de 2,5 cm), lona-tecnica, metal-cepillado, encofrado-tablas, tierra-talud, mortero-gris, ladrillo-ceramico; atlas hojas-olivo, hojas-buganvilla, ramas-cipres, foliolos-palmera, briznas-cesped; modelos maceta-barro, maceta-suculenta, mesa-sillas-terraza, patito-goma (escálalo a ≈ 10 cm), manguera-pared, regadera-zinc, escalera-aluminio, pala-obra, pico-obra, gazanias. Todo con su ficha en assets/3d/recursos.json y en CREDITOS.md.`

// Entorno de la sesión (args.entorno, texto): lo que cambia fuera de la nube (rutas, GPU, cerrojos). Va al final de
// comoCapturar, que llevan todos los encargos (etapas, revisores y correcciones), y manda sobre lo anterior.
const ENTORNO = args && args.entorno ? `

ENTORNO DE ESTA SESIÓN (manda sobre lo que digan las instrucciones de arriba y los documentos del relevo, escritos para la nube):
${args.entorno}` : ''
const comoCapturar = `
CAPTURAS: no hay GPU (WebGL por SwiftShader, muy lento): juzga por capturas, nunca por fps. Captura con
  tools/nube/captura.sh "<url con ?calidad=alta y los parámetros que congelen el estado>" ${SCRATCH}/p${P.n}/<etapa-o-ronda>/<nombre> --widths=1440 --no-scroll --wait=1500 --eval-file=tools/nube/esperar-3d.js
y mira <ancho>-eval.jpg con Read (390 = móvil con táctil, alto 844; --reduced-motion simula reducir movimiento; --shots=8 sin --no-scroll recorre la página). Pon timeout 600000 al Bash: captura.sh hace cola con los otros agentes y, si no consigue el turno en 7 minutos, sale sin captura y sin avisar: comprueba siempre que la imagen existe y es nueva. Cualquier otro Chrome o Playwright que lances, envuélvelo en el mismo cerrojo: flock -w 3600 /tmp/aqf-chrome.lock timeout 900 node … (receta de docs/relevo-3d.md §5). Para animaciones, varias capturas a tiempos fijos (?t=) o --frames. La actual se sirve en http://127.0.0.1:8000/${P.carpeta}/ (si el 8000 no responde, captura.sh lo arranca) y la versión entregada a Diego (v1, etiqueta v1-entregada) en http://127.0.0.1:8001/${P.carpeta}/. Si el 8001 no responde, arráncalo: [ -d ${ANTES} ] || { git -C ${REPO} fetch -q origin tag v1-entregada; git -C ${REPO} worktree add --detach ${ANTES} v1-entregada; }; (cd ${ANTES} && nohup python3 -m http.server 8001 --bind 127.0.0.1 >/dev/null 2>&1 &). Las capturas de partida de la v1 no están en el repositorio: para comparar, captura la v1 del 8001 con el mismo comando, p. ej. tools/nube/captura.sh "http://127.0.0.1:8001/${P.carpeta}/?limpio" ${SCRATCH}/antes-qa/p${P.n} --widths=1440,390 --shots=8 --wait=8000 (la v1 no tiene ?calidad, ?t ni el aviso de listo: espera más y comprueba en la captura que la escena ha cargado y está quieta; en la v1 las propuestas 3 y 5 cargan three.js de cdn.jsdelivr.net, así que necesitan esa red).${ENTORNO}`

const reglas = `
REGLAS DE ESTA MEJORA
- Alcance: solo tu carpeta ${P.carpeta}/ y el diario. Lo compartido (assets/3d/, vendor/, tools/, index.html de la raíz, assets/propuesta-nav.js, assets/capturas/, docs/traspaso-3d.md, docs/relevo/) es de solo lectura, con dos excepciones: (a) recursos CC0 nuevos con python3 tools/recursos3d.py --anadir … (tiene cerrojo; luego guarda tools/recursos3d.py assets/3d/recursos.json assets/3d/CREDITOS.md y la carpeta del recurso); (b) un fallo claro de assets/3d/nucleo3d.js: corrígelo con un cambio mínimo y compatible (sin cambiar firmas ni comportamiento que usen las otras propuestas), en un commit aparte que empiece por «Núcleo:». Para ampliar el núcleo, haz una copia local en tu carpeta. Lo demás que necesites de lo compartido, apúntalo en «Peticiones al coordinador».
- Librerías: three 0.187.0 (build partida), los addons de vendor/three/examples/jsm (haz ls para ver cuáles hay), postprocessing 6.39.6, n8ao 2.1.1 y el núcleo 'aqf3d', siempre a través de <script src="../assets/3d/importmap.js"></script> en el <head>, antes de cualquier módulo o import(). Una sola instancia de three. Ni CDN directo ni librerías nuevas. Sin GSAP: curvas y Linea del núcleo o propias.
- Licencias: código propio o MIT/BSD/Apache-2.0/Zlib/ISC/CC0, citado. Nada de Shadertoy (CC BY-NC-SA por defecto), de tutoriales o blogs sin licencia explícita, ni de los hashes fract(sin(x)*43758.5453…) o fract(p*vec2(…)); p += dot(p, p+…) que vienen de ahí: usa los GLSL del núcleo o escribe los tuyos. Si reimplementas una técnica publicada (p. ej. las cáusticas por razón de áreas de «WebGL Water», de Evan Wallace, MIT), cítala en un comentario y en «Créditos de código» del diario. Recursos solo CC0 (Poly Haven, ambientCG) a través de recursos3d.py.
- Contenido y honestidad: ningún texto, cifra, precio, plazo, premio o dato que no salga de docs/contexto.md; no cambies textos legales, precios ni contacto; el 3D se rotula como recreación ilustrativa (como ya lo haga tu propuesta) y nunca se presenta como obra de Diego; sin personas ni marcas.
- Identidad: conserva tipografías, paleta y elemento firma. Más realismo no puede hacer que tu propuesta se parezca a las otras dos.
- Accesibilidad y movimiento: teclado, foco visible, contraste AA del texto sobre el 3D, prefers-reduced-motion = fotograma fijo bonito y nada automático, alternativa digna sin WebGL, objetivos táctiles ≥ 44 px, un solo h1; noindex, Open Graph, datos estructurados y la línea de propuesta-nav.js intactos (?limpio oculta el selector). Con file:// (window.AQF3D_RECURSOS falso) se degrada con dignidad y sin errores de consola: las páginas 1, 3 y 5 ya pueden exigir servidor.
- Rendimiento (objetivo con GPU real: 60 fps en escritorio y ≥ 30 en móvil): niveles 0-3 del núcleo con degradación automática con histéresis; DPR ≤ 1,5 en móvil y ≤ 2 en escritorio; 3D diferido sin empeorar el LCP; pausa fuera de pantalla y con la pestaña oculta; render bajo demanda si nada cambia; peso 3D ≈ 3 MB en móvil y 8-10 MB en escritorio (por fases; 512 en móvil y 1k en escritorio). Estima el coste (pases, resolución de cada render target, muestras por píxel, triángulos, draw calls) y apúntalo en el diario.
- Capturas deterministas: la página acepta parámetros que congelan el estado (?t= tiempo, ?calidad=alta y los propios de la propuesta) y avisa con senalarListo() del núcleo cuando el fotograma pedido está completo (también cuando acaba en el respaldo).
- Git: guarda a menudo con tools/nube/guardar.sh "Mensaje en español" ${P.carpeta} docs/analisis-3d/progreso-${P.n}.md (commit solo de esas rutas y push, con cerrojo): tras cada paso coherente y al final. Nunca git add -A general, git stash, git reset ni git checkout de archivos ajenos; nada sobre main.
- Si se te llena el contexto o algo se tuerce, pon el diario al día y guarda antes de seguir: si te cortan, otro agente continuará desde ahí.
- Fin de etapa: QA mínima (consola limpia; capturas a 1440 y 390 del estado principal y con --reduced-motion), diario al día (qué hiciste, decisiones, cómo capturar cada estado, coste y peso, pendiente y siguiente paso) y todo guardado y empujado. Tu respuesta final es un dato para el coordinador, no un mensaje para el usuario: rellena el esquema con precisión.`

const breve = (r) => {
  if (!r) return '(sin datos)'
  const t = JSON.stringify({ resumen: r.resumen, pendiente: r.pendiente, problemas: r.problemas })
  return t.length > 4000 ? t.slice(0, 4000) + '…' : t
}

const promptEtapa = (i, previo) => `${contextoComun}
${reglas}
${comoCapturar}

ETAPA ${i + 1} DE 4 · ${P.etapas[i].titulo.toUpperCase()}
${previo ? 'Lo que informó la etapa anterior (resumen): ' + breve(previo) + '\n' : ''}
Encargo de esta etapa:
${P.etapas[i].encargo}

Hecho cuando: ${P.etapas[i].hecho}

Si acabas antes, sube la calidad de lo hecho (más realismo, mejores curvas y ritmo, menos coste) antes que adelantar la etapa siguiente. Si algo resulta inviable o desaconsejable, explícalo con argumentos en el diario y en la respuesta, y haz la mejor alternativa.`

const contextoRevisor = `
Eres revisor de la PROPUESTA ${P.n} · «${P.nombre}» (carpeta ${P.carpeta}/) de la web de Aquareforma (reformas de viviendas y piscinas en Málaga), en el repositorio ${REPO}, rama mejora-3d. Ya tienes CLAUDE.md. Otros agentes acaban de mejorar su 3D con este encargo del usuario: «pulir al máximo el 3D y las animaciones, con el máximo realismo y animaciones espectaculares», con licencias aptas para el uso comercial de una empresa. NO modificas archivos del repositorio (puedes escribir scripts y capturas en ${SCRATCH}/p${P.n}/revision/). Trabajan otros agentes a la vez en las propuestas 1, 3 y 5: no toques git.
Lee primero: docs/analisis-3d/progreso-${P.n}.md (diario de la mejora, con la guía de capturas), docs/relevo/estado-${id}.md (estado en el relevo: lo que ya midió o dejó sin confirmar la ronda 1, lo pendiente y cómo capturar cada estado), docs/traspaso-3d.md §4 y la sección de la propuesta en §6 y §8, docs/analisis-3d/${P.analisis}, docs/conceptos/${P.concepto} y la cabecera de assets/3d/nucleo3d.js.
${P.contexto}
(Lo que este resumen llama «Hoy» es la v1, antes de la mejora: el estado actual del código está en el diario de la propuesta.)
${comoCapturar}`

// Nota del coordinador para las rondas tardías (args.notaRondas = { desde: n, texto: '…' }): se añade al final de
// los encargos de la ronda n y siguientes, y deja los de las anteriores igual, así que al reanudar un flujo con más
// rondas las ya hechas salen de la caché.
const notaRonda = (ronda) => {
  const n = args && args.notaRondas
  return n && Number.isInteger(n.desde) && ronda >= n.desde && n.texto ? `

NOTA DEL COORDINADOR PARA ESTA RONDA (manda sobre lo anterior):
${n.texto}` : ''
}

const promptArte = (ronda) => `${contextoRevisor}

ERES EL REVISOR VISUAL (ronda ${ronda}): un director de arte y técnico 3D muy exigente (piensa en estudios de visualización arquitectónica y en webs premiadas). Tu misión es TUMBAR la afirmación «esta propuesta ya tiene el máximo realismo y unas animaciones espectaculares».
1. Haz tus propias capturas deterministas a 1440 y a 390 de los estados clave (portada, cada sección o fase importante, interacción, horas del día si las hay, final), con ?calidad=alta y también con el nivel por defecto, y secuencias de fotogramas de las animaciones firma (intro, transiciones). Compáralas con v1.
2. Mira en especial: ${P.focoArte}
3. Por cada defecto: qué se ve mal (con la ruta de la captura), por qué rompe el realismo o el espectáculo (luz, sombras, materiales, escala, agua, aliasing, composición, color, ritmo y curvas, cámara, transiciones, legibilidad del texto encima), dónde está en el código si lo localizas (archivo y función) y una propuesta concreta de arreglo. Gravedad: «grave» (se nota a primera vista o desmerece la propuesta), «media» (lo nota un ojo entrenado) o «leve».
Sé concreto y honesto: no inventes defectos, pero no calles ninguno aunque cueste arreglarlo. En «veredicto», di en dos o tres frases cómo de lejos está del objetivo.${notaRonda(ronda)}`

const promptTecnica = (ronda) => `${contextoRevisor}

ERES EL REVISOR TÉCNICO (ronda ${ronda}): tu misión es encontrar todo lo que esté roto o en riesgo tras la mejora. Comprueba con evidencia (comando y salida, captura, archivo:línea):
- Contratos: «Lo que no se puede romper» de la propuesta (§6 y §8 del traspaso y el análisis) uno a uno. En especial: ${P.focoTecnico}
- Accesibilidad: teclado y foco visible, contraste AA del texto sobre el 3D (mídelo en capturas), lectores de pantalla (roles, aria, alternativas de los hotspots o elementos 3D), objetivos táctiles ≥ 44 px, un solo h1.
- Movimiento reducido (--reduced-motion: fotograma fijo, nada automático), sin WebGL (?nivel=0 o el parámetro propio; y simulando que WebGL2 no existe) y file:// (degradar sin errores).
- Consola y red: qa-shot a 1440 y 390 con --shots=8 sin errores ni peticiones fallidas; node tools/linkcheck.mjs http://127.0.0.1:8000/ ${P.carpeta}/ (falsos positivos conocidos: las raíces de fonts.googleapis.com y fonts.gstatic.com, que son preconnect, y el prefijo https://cdn.jsdelivr.net/npm/ que arma assets/3d/importmap.js).
- Rendimiento estimado por nivel (pases, render targets, muestras, triángulos, draw calls), DPR, pausas fuera de pantalla y pestaña oculta, render bajo demanda, Gobernador; peso descargado por nivel (mídelo sumando las transferencias de red, p. ej. con un script de Playwright: require('playwright') funciona y chromium.launch() no necesita opciones) frente al presupuesto (≈ 3 MB móvil, 8-10 MB escritorio) y que el 3D no retrase el primer pintado ni el LCP frente a v1.
- Licencias: busca en el código de la carpeta copias de Shadertoy, hashes fract(sin…)*43758, fract(p*vec2…); p += dot(…), código ajeno sin cita, librerías no autorizadas, recursos que no sean CC0 o que no estén en assets/3d/CREDITOS.md.
- Honestidad y contenido: rótulo de recreación ilustrativa visible donde toque; ningún texto, cifra, precio o plazo nuevo fuera de docs/contexto.md (compara el texto visible de la página con el de v1 en http://127.0.0.1:8001/${P.carpeta}/ con un diff), noindex, propuesta-nav.js y ?limpio intactos.
Gravedad: «grave» (roto, ilegal, inaccesible o engañoso), «media» (riesgo real o incumple el traspaso) o «leve». En «veredicto», di en dos o tres frases el estado técnico.${notaRonda(ronda)}`

const promptCorreccion = (ronda, hallazgos) => `${contextoComun}
${reglas}
${comoCapturar}

CORRECCIÓN, RONDA ${ronda}. Dos revisores (uno visual y otro técnico) han revisado la propuesta tras la mejora y han encontrado esto:
${(() => { const t = JSON.stringify(hallazgos, null, 1); return t.length > 60000 ? t.slice(0, 60000) + '\n…(recortado)' : t })()}

Si un hallazgo viene de una revisión de una sesión anterior (args.previas), las capturas que cita ya no existen: rehaz la captura con la URL que indique antes de juzgarlo.
Arregla todos los graves y medios, y los leves que sean baratos, empezando por lo que más se ve. Si crees que un hallazgo es erróneo, demuéstralo (captura, comando) y apúntalo en el diario como descartado con el motivo. Después vuelve a capturar los estados afectados (1440 y 390, y --reduced-motion si toca), repite la QA mínima, pon el diario al día y guarda.${notaRonda(ronda)}`

const ESQ_ETAPA = {
  type: 'object',
  properties: {
    resumen: { type: 'string', description: 'Qué has hecho, en 5-12 líneas' },
    hecho: { type: 'array', items: { type: 'string' } },
    pendiente: { type: 'array', items: { type: 'string' }, description: 'Lo que queda de esta etapa o pasa a la siguiente' },
    problemas: { type: 'array', items: { type: 'string' }, description: 'Fallos, riesgos, dudas y peticiones al coordinador' },
    capturas: { type: 'array', items: { type: 'string' }, description: 'Rutas absolutas de las mejores capturas (antes/después)' },
    coste: { type: 'string', description: 'Coste estimado por nivel (pases, RT, triángulos) y peso añadido' },
    commit: { type: 'string', description: 'Hash corto del último commit empujado' },
  },
  required: ['resumen', 'hecho', 'pendiente', 'problemas', 'capturas', 'coste', 'commit'],
}
const ESQ_REVISION = {
  type: 'object',
  properties: {
    veredicto: { type: 'string' },
    hallazgos: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          gravedad: { type: 'string', enum: ['grave', 'media', 'leve'] },
          area: { type: 'string' },
          descripcion: { type: 'string' },
          evidencia: { type: 'string', description: 'Captura, comando y salida o archivo:línea' },
          propuesta: { type: 'string' },
        },
        required: ['gravedad', 'area', 'descripcion', 'evidencia', 'propuesta'],
      },
    },
    capturas: { type: 'array', items: { type: 'string' } },
  },
  required: ['veredicto', 'hallazgos', 'capturas'],
}
const ESQ_CORRECCION = {
  type: 'object',
  properties: {
    resumen: { type: 'string' },
    arreglados: { type: 'array', items: { type: 'string' } },
    descartados: { type: 'array', items: { type: 'string' }, description: 'Hallazgo y motivo' },
    pendiente: { type: 'array', items: { type: 'string' } },
    capturas: { type: 'array', items: { type: 'string' } },
    commit: { type: 'string' },
  },
  required: ['resumen', 'arreglados', 'descartados', 'pendiente', 'capturas', 'commit'],
}

const resultado = { propuesta: P.n, etapas: [], revisiones: [], correcciones: [] }
if (desde >= 4) log(`P${P.n}: las cuatro etapas ya están hechas (desde: ${desde}); directo a ${rondas} ronda(s) de revisión y corrección`)
let previo = null
for (let i = desde; i < 4; i++) {
  const r = await agent(promptEtapa(i, previo), { label: `P${P.n} · ${P.etapas[i].titulo}`, phase: FASES[i], schema: ESQ_ETAPA })
  if (!r) throw new Error(`P${P.n}: la etapa ${i + 1} no terminó (reanudar con resumeFromRunId)`)
  resultado.etapas.push(r)
  previo = r
  log(`P${P.n} · etapa ${i + 1} terminada (${r.commit}): ${String(r.resumen).slice(0, 160)}`)
}

// Revisión ya hecha (args.previas.visual o .tecnica) que sustituye al revisor de la ronda 1
const previa = (ronda, k) => (ronda === 1 && previas[k] && Array.isArray(previas[k].hallazgos) ? previas[k] : null)
if (previa(1, 'visual')) log(`P${P.n} · ronda 1: se reutiliza la revisión visual ya hecha (${previas.visual.hallazgos.length} hallazgos)`)
if (previa(1, 'tecnica')) log(`P${P.n} · ronda 1: se reutiliza la revisión técnica ya hecha (${previas.tecnica.hallazgos.length} hallazgos)`)

for (let ronda = 1; ronda <= rondas; ronda++) {
  const [arte, tecnica] = await parallel([
    async () => previa(ronda, 'visual') || agent(promptArte(ronda), { label: `P${P.n} · revisión visual ${ronda}`, phase: 'Revisión', schema: ESQ_REVISION }),
    async () => previa(ronda, 'tecnica') || agent(promptTecnica(ronda), { label: `P${P.n} · revisión técnica ${ronda}`, phase: 'Revisión', schema: ESQ_REVISION }),
  ])
  if (!arte || !tecnica) throw new Error(`P${P.n}: una revisión de la ronda ${ronda} no terminó (reanudar con resumeFromRunId)`)
  const hallazgos = [
    ...arte.hallazgos.map((h) => ({ revisor: 'visual', ...h })),
    ...tecnica.hallazgos.map((h) => ({ revisor: 'técnico', ...h })),
  ]
  const serios = hallazgos.filter((h) => h.gravedad !== 'leve')
  resultado.revisiones.push({ ronda, veredictoVisual: arte.veredicto, veredictoTecnico: tecnica.veredicto, total: hallazgos.length, serios: serios.length, hallazgos })
  log(`P${P.n} · ronda ${ronda}: ${hallazgos.length} hallazgos (${serios.length} graves o medios)`)
  if (!hallazgos.length) break
  const c = await agent(promptCorreccion(ronda, hallazgos), { label: `P${P.n} · corrección ${ronda}`, phase: 'Corrección', schema: ESQ_CORRECCION })
  if (!c) throw new Error(`P${P.n}: la corrección ${ronda} no terminó (reanudar con resumeFromRunId)`)
  resultado.correcciones.push(c)
  if (!serios.length) break
}
if (resultado.revisiones.length === rondas && resultado.revisiones[rondas - 1].serios > 0) {
  log(`P${P.n}: tras ${rondas} rondas quedaban ${resultado.revisiones[rondas - 1].serios} hallazgos serios (corregidos en la última corrección, sin revisión posterior)`)
}
return resultado
