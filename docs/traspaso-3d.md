# Traspaso: 3D y animaciones al máximo (propuestas 1, 3 y 5)

Documento para la sesión de Claude que continúa el trabajo. Léelo entero junto con `CLAUDE.md`, `docs/contexto.md` y `docs/conceptos/01-…`, `03-…` y `05-…`.

## 1. El encargo, con las palabras del usuario (7 de diciembre de 2026)

> Pulir al máximo los diseños 3D para un realismo y animaciones lo mejor posibles. Haz animaciones espectaculares y realismo máximo que podamos.

> El siguiente agente tiene permiso a utilizar o descargar todas las dependencias necesarias para hacer animaciones y 3D lo mejor y más realista posible.

El usuario quiere que trabajes de forma autónoma, sin preguntar entre pasos, y con el listón muy alto: que Diego abra la web y se quede con la boca abierta, sin que deje de ir fluida en un móvil normal.

## 2. Alcance

- **Sí:** las tres propuestas con 3D.
  - **1 · Bajo el agua:** fondo de piscina en WebGL a pantalla completa.
  - **3 · Del plano a tu casa:** casa con piscina en three.js que pasa del plano a la obra terminada.
  - **5 · Tu primer chapuzón:** configurador de piscina en three.js y obra en 8 fases con el scroll.
- **Al final, el índice** (`index.html`):
  - Capturas nuevas de 1, 3 y 5 en `assets/capturas/`.
  - Revisar la fila "Peso en el móvil" y los textos de "Qué trae cada una".
  - Regenerar `assets/compartir.jpg` si cambian las capturas.
  - Actualizar el `README.md` si ahora hace falta servidor.
- **No:**
  - Las propuestas 2 y 4 no son 3D y su gracia es ser ligeras: no las conviertas.
  - No cambies contenido, datos, precios ni textos legales (ver `docs/contexto.md`), salvo los pocos textos que describan el 3D.

## 3. Punto de partida

- Versión publicada: https://cristiandev994.github.io/aquareforma-propuestas/ (rama `main`, etiqueta `v1-entregada`).
- Las tres propuestas usan three.js 0.170.0 o WebGL directo, sin paso de compilación y con módulos desde jsDelivr mediante importmap. Hoy todo funciona también con doble clic (file://).
- QA actual: sin errores a 1440 y 390 px ni con movimiento reducido.
- Rendimiento medido en la portada a 1440 px:

| Propuesta | GPU de escritorio (AMD RX 9060 XT) | WebGL por software (como en la nube) |
|---|---|---|
| 1 | al tope (70–118 fps) | — |
| 3 | al tope (≈70 fps) | — |
| 5 | al tope (70–75 fps) | 2,1 fps, carga de 14 s |

Hay margen de sobra en escritorio. En móviles de gama media no se ha medido: hay que diseñar niveles de calidad.

## 4. Qué significa "terminado"

**Realismo**
- Luz basada en imagen (HDRI) y un sol coherente con ella (dirección, color, intensidad), con sombras suaves y oclusión ambiental.
- Mapeo de tonos y espacio de color correctos (salida sRGB; texturas de color en `SRGBColorSpace`; AgX, ACES o Neutral según lo que mejor quede).
- Materiales PBR (color, normal, rugosidad, AO) en todo lo que se ve de cerca: gresite, piedra de coronación, madera técnica, césped, enfoscado blanco, vidrio, tierra y hormigón de obra.
- **Agua creíble:**
  - Reflejo del cielo con Fresnel y refracción del fondo.
  - Absorción por profundidad (más azul cuanto más hondo).
  - Cáusticas animadas sobre el fondo y las paredes.
  - Oleaje fino animado, que responde a la interacción.
- Antialiasing sin dientes de sierra ni parpadeos.

**Animación**
- Una coreografía principal por propuesta, espectacular, con curvas de aceleración cuidadas. Va sincronizada con el scroll donde el concepto lo pide, sin saltos, sin objetos que aparecen de golpe y sin atascos.
- Respuesta a lo que hace la persona: ondas al tocar, hover en los puntos, transiciones de estado (día y noche, plano y obra).

**Rendimiento**
- 60 fps estables en escritorio con GPU media y 30 fps o más en un móvil medio, con calidad adaptativa: niveles por GPU detectada y bajada automática si caen los fps.
- La portada pinta el texto y una imagen estática antes de que arranque el 3D, que se inicia diferido. No empeorar el LCP.
- Peso orientativo en recursos 3D antes de interactuar: unos 3 MB en móvil y 8–10 MB en escritorio, con carga progresiva.
- `devicePixelRatio` limitado (unos 1,5 en móvil y 2 en escritorio).
- Render en pausa fuera de pantalla y con la pestaña oculta.

**Accesibilidad**
- Con movimiento reducido: un fotograma estático bonito (render de la escena nueva) y nada que se mueva solo. Los controles siguen funcionando.
- Sin WebGL: imagen estática digna y todo el contenido.
- Teclado y lista alternativa para los puntos interactivos.

**Honestidad**
- Los renders son ilustrativos. Si alguno pudiera confundirse con una obra real, rotúlalo ("Recreación 3D ilustrativa").
- El configurador sigue dando el precio con el modelo de `docs/contexto.md`, sin tocar cifras.

**QA**
- `tools/qa-shot.mjs` limpio a 1440 y 390 px y con `--reduced-motion`, y `tools/linkcheck.mjs` limpio.
- Revisa las capturas y las secuencias de fotogramas a ojo, comparándolas con las de `v1-entregada`.

## 5. Libertad técnica y recomendaciones

> **Nota del relevo (7 de diciembre de 2026):** GSAP y EZ-Tree se descartaron por licencia (diario del §10 y `docs/relevo-3d.md` §2): no los uses aunque este apartado o el §6 los recomienden. Las curvas, `Linea` y el reloj del núcleo (`assets/3d/nucleo3d.js`) hacen su papel.

- **Dependencias:** el usuario te da permiso para instalar y descargar lo que haga falta.
  - Puedes actualizar three.js a la última estable (revisa la guía de migración; hoy 0.170.0).
  - Recomendado: servir las librerías desde el repositorio (`vendor/`, instaladas con npm y con versión fija) en vez de desde un CDN. Así funcionan aunque la red bloquee jsDelivr y quedan congeladas.
- **Servidor:** las propuestas 1, 3 y 5 pueden pasar a necesitar http(s) para cargar HDRIs, GLB, texturas o módulos locales. GitHub Pages lo es; en local vale `python3 -m http.server`. El índice y las propuestas 2 y 4 deben seguir abriéndose con doble clic. Si das el paso, dilo en el README.
- **Compilación:** mejor sin paso de compilación, para que siga siendo HTML y JS editables. Si alguna pieza lo necesita (por ejemplo WebGPU o TSL empaquetado), deja el resultado compilado en el repositorio de forma que Pages lo sirva tal cual, y documéntalo.
- **Piezas a valorar** (comprueba versiones y licencias actuales):
  - Renderizado y postproceso:
    - `WebGLRenderer` de three.js; `WebGPURenderer` solo con alternativa WebGL probada.
    - `postprocessing` (pmndrs) o los pases de `three/examples` (SMAA, GTAO, bloom, `OutputPass`).
    - `Water`/`Water2` y `Sky` de los ejemplos como punto de partida, no como techo.
    - `three-gpu-pathtracer` para fotogramas fijos de máxima calidad (pósters, estado en reposo en escritorio).
  - Animación y ajuste: GSAP 3 con ScrollTrigger (gratis, plugins incluidos), Lenis (con cuidado con la accesibilidad), `detect-gpu` para niveles de calidad, `stats-gl` y `lil-gui` solo mientras desarrollas.
  - Recursos 3D: gltf-transform o gltfpack (Meshopt o Draco) y texturas KTX2 o WebP. Blender en modo consola es opcional, para modelar u hornear luz.
- **Recursos libres (CC0):**
  - Poly Haven: HDRIs, texturas y modelos, con API pública. Comprobado: `https://api.polyhaven.com/files/<id>` da las URLs de descarga.
  - ambientCG: texturas PBR.
  - Guárdalos en `assets/3d/` (o dentro de cada propuesta) con un `CREDITOS.md`: recurso, autor, licencia y URL.
  - Evita licencias que no permitan uso comercial: la web será de un negocio.
  - Tamaños web: HDR de 1k–2k (o un entorno prefiltrado), texturas de 1k–2k comprimidas.
- **Pósters estáticos:** renderiza la escena nueva a 1440×900 y 390×844 (WebP o JPEG). Sirven para movimiento reducido, para cuando no hay WebGL y para el primer pintado.

## 6. Propuesta por propuesta

> **Nota del relevo:** donde este apartado dice GSAP, usa las curvas y la `Linea` del núcleo: GSAP se descartó por licencia (nota del §5).

Cada sección resume el análisis del código de la versión `v1-entregada`, con archivos, líneas y un plan por prioridades. El detalle completo, en inglés y con capturas, está en `docs/analisis-3d/`.

**Antes de leerlas:**
- Los análisis se escribieron cuando el doble clic (file://) aún era obligatorio. **Ya no lo es para 1, 3 y 5** (sección 5): donde hablen de data URI o de jsDelivr para esquivar file://, se puede cargar el archivo del propio sitio por http.
- `tools/qa-shot.mjs` ya funciona en Linux, y lo esencial de `_brief/` está en `docs/contexto.md` y `docs/conceptos/`.
- «Verificar» significa comprobar la versión o la licencia al implementar. Se puede subir three.js de versión: revisa la guía de migración y usa una sola instancia.
- **Licencias:**
  - En la propuesta 1, `caustica()` parece derivar del shader de Shadertoy «Tileable Water Caustic». Ese shader tiene licencia CC BY-NC-SA, de uso no comercial, y la web será de un negocio: **hay que sustituirla sí o sí**.
  - Todo código que se porte debe ser MIT, BSD, Apache o similar (citado en `CREDITOS.md`), y los recursos, CC0.

### Propuesta 1 · Bajo el agua

#### Qué hay ahora
- **Archivos** (`01-bajo-el-agua/`): `index.html` (1133 l.), `css/styles.css` (1145 l.), `js/agua.js` (463 l., motor WebGL1), `js/main.js` (1002 l., conecta el agua con la página) e `img/agua-estatica.jpg` (1600×1000, respaldo sin WebGL, sin logo). No usa librerías.
- **Capas**:
  - Un `<canvas id="agua-lienzo">` fijo a pantalla completa (`.agua`, z-index 0, `aria-hidden`, `pointer-events:none`, `100lvh`).
  - Las `.agua-sec` son transparentes; las `.seco` (fondo `--gresite`, z-index 2) tapan el agua.
  - `main.js` dibuja las orillas en SVG (`.orilla--arriba/--abajo`, 80 px) y las pasa al shader como `uOrillas[4]`.
  - `ola()` está duplicada (main.js L339 y agua.js L78): hay que cambiar las dos a la vez.
- **Shader** (agua.js L36-260, un solo pase, vista cenital ortográfica):
  - gresite generado con hash;
  - logo provisional en teselas (SDF escrito a mano: `enGota/trazosCasa/olaLogo`);
  - la «refracción» solo desplaza la lectura del fondo con el gradiente de 3 senos + 16 gotas (`uGotas`);
  - cáusticas de ruido (`caustica()`);
  - niebla hacia `abismo` según `uProf`;
  - paralaje fijo de 0,6.
- **Conexión con la página** (main.js):
  - `data-prof` (0 → 3 m) → `profAgua()` → `uProf` y el profundímetro.
  - Un solo bucle rAF (`cuadro()`), que se pausa con `document.hidden` y con un IntersectionObserver sobre `.agua-sec`.
  - Intro: `.hero__gota-caida` (animación `caer`) → `Agua.gota(…,1.5)` + rampa de `uLuz`.
  - Ondas con el puntero fuera de `NO_AGUA`.
  - El filtro SVG `#refraccion` del H1 usa `Agua.ondaEn()`.
  - Resolución adaptativa (mínimo 0,5) y `?calidad=alta|baja`.
  - Movimiento reducido: fotograma fijo `T_FIJO=7.3`. Sin WebGL: `html.sin-webgl` + JPG.
- **Fachada** `window.Agua` (`ok, ahora, redimensionar, gota, ondaEn, logo, frame, reiniciarMedida, captura`). main.js guarda la referencia al cargar (L49).

#### Lo que más falla visualmente
1. Parece un salvapantallas 2D: sin perspectiva, paredes ni volumen.
2. Las cáusticas no salen de la superficie: las ondas al tocar casi no se ven y no crean anillos de luz.
3. La línea de agua es una banda SVG blanca: sin pared, quiebro de refracción, menisco ni espuma.
4. Logo pixelado. En móvil (teselas de 16 px, logo de 50vw ≈ 11 teselas) no se lee y lo tapan la cabecera y el H1.
5. El gresite no parece vidrio: sin brillo ni junta hundida. Sin HDR, tone mapping ni bloom; los destellos tienen aliasing y a escala 0,5 todo se emborrona.
6. Lo hondo es la portada oscurecida. No hay burbujas, partículas ni rayos de luz, y la intro no salpica.

#### Plan de mejora por prioridad
**Decisión**: `agua.js` se queda como nivel 1 (instantáneo, sin red, para móviles flojos y para el fotograma fijo). Encima va un motor nuevo, `js/agua3d.js`, con three.js WebGL2:
- Misma versión que las propuestas 3 y 5: three@0.170.0 por importmap (verificar versión actual).
- Se carga tras `load` + `requestIdleCallback`, y solo en nivel ≥2.
- Se importa con `await import('three')` desde un script clásico: el importmap también resuelve `import()`. Probar en file:// y https; si falla, pasar a módulo inline.
- Precompilar con `renderer.compileAsync` y pintar en un segundo canvas.
- **Sustituir los métodos del mismo objeto** `window.Agua` (no crear uno nuevo), con fundido y liberando el contexto viejo.

**Prioridad 1 (imprescindible)**
- **Piscina trazada por píxel** (un pase a pantalla completa):
  - Cámara vertical en perspectiva, con el plano del agua (z=0) a escala de 1 px CSS para que las orillas del DOM sigan cuadrando.
  - Nunca inclinarla: la profundidad se consigue desplazando el frustum (`setViewOffset`) y con dolly-zoom.
  - Por píxel: rayo → normal → Snell (1,333) → intersección analítica con suelo y paredes.
  - Profundidad por tramo desde `data-prof` (nueva `Agua.mundo(secciones)`, llamada desde `medir()`), con suelo en pendiente. El paralaje sale de la geometría.
- **Superficie viva**: simulación de altura en GPU (`GPUComputationRenderer`, half-float, 256² en escritorio y 128² en móvil, desplazada con el scroll) + oleaje analítico con las fases calculadas en CPU. Estela continua del puntero y chapoteo suave al acelerar el scroll. `ondaEn` se queda en CPU (sin `readPixels`).
- **Cáusticas físicas** (técnica de Evan Wallace, MIT; verificar):
  - malla de la superficie proyectada al suelo y a las paredes;
  - intensidad por razón de áreas;
  - render target de 512² en móvil y 1024² en escritorio;
  - dispersión RGB solo en el nivel alto;
  - más difusas en lo hondo.

  Sustituyen a `caustica()`.
- **Gresite de vidrio**: normal por tesela, GGX, junta hundida con AO analítica y tamaño físico de 2,5 cm.
- **Logo por SDF**, generado al iniciar desde los `path` del SVG (Path2D → distancia), con teselas cortadas en el contorno y más finas dentro del logo. En móvil, `.hero__mosaico` más grande y en agua libre (CSS L348-352).
- **Óptica**: absorción por canal (partir de ≈0,35/0,06/0,015 m⁻¹ y ajustar para que lo hondo tienda a Abismo #05304A), Fresnel con cielo `Sky` procedural + PMREM y sol HDR.
- **Posprocesado**: tone mapping Neutral (comparar con AgX), bloom, SMAA en escritorio y grano. Escala dinámica con un pase de nitidez tipo CAS. Sin TAA.
- **Intro** con GSAP 3.13 (verificar), de 2,5 s como máximo y con el H1 legible antes de 1,5 s:
  1. cae la gota;
  2. corona de gotas + anillo de espuma;
  3. anillo de cáustica real;
  4. se enciende el sol;
  5. el logo aparece tras el frente de onda.
- **Niveles**:
  - 0: imagen fija; 1: `agua.js`; 2: móvil; 3: escritorio.
  - Orden de recorte: dispersión → rayos → partículas → bloom → simulación → escala → nivel 1.
  - DPR ≤1,5 en móvil y ≤2 en escritorio; 30 fps en reposo.
  - Parámetros: `?nivel=0-3`, `?t=7.3` (tiempo congelado) y `?debug`.

**Prioridad 2**
- **Orillas espectaculares**: pared en perspectiva bajo cada línea, con cenefa, cáusticas y quiebro de refracción; menisco sincronizado con `ola()`; espuma y spray según `oleaje`; dolly-zoom «se hace más hondo» al pasar a un tramo más profundo. El borde duro sigue siendo el SVG.
- **Rayos de luz** por dispersión dentro del agua, muestreando la textura de cáusticas (6–16 muestras con blue noise).
- **Partículas**: burbujas, motas en suspensión y salpicaduras.
- **Sombras en el fondo** de lo que flota (fotos, corcheras, bloque del H1, `.plan`, `.plazos`; nueva `Agua.sombras(rects)`) y máscara de legibilidad detrás del texto.
- **Respaldos**: regenerar JPG/AVIF/WebP (y una versión vertical con logo) con el motor nuevo, y actualizar `assets/capturas/01-*.jpg`. El path tracing no compensa con cáusticas.

**Prioridad 3 (si da tiempo)**
- Final en Contacto («Tu primer chapuzón»): chapuzón + luces LED nocturnas.
- Plano opcional bajo el agua con ventana de Snell (solo escritorio).
- Lenis, DoF y audio solo si aportan. WebGPU/TSL, ahora no.

#### Recursos (assets) necesarios
Todo procedural por defecto. Si hace falta un binario, se puede servir desde el propio sitio por http (ya permitido, ver sección 5); si se quiere conservar el doble clic, data URI o jsDelivr `gh/CristianDev994/aquareforma-propuestas@<tag>/…` (CORS). Siempre con alternativa procedural.
- CDN fijado: three@0.170.0 (+ `three/addons/`), `postprocessing` de pmndrs (en el importmap, nunca `+esm`) y gsap@3.13.0. Verificar versiones.
- Opcional: HDRI CC0 de Poly Haven (cielo despejado, 1k → UltraHDR o RGBE de ≤300 KB); blue noise CC0 (Christoph Peters) 64² en data URI; audio CC0 solo bajo demanda.
- Respaldos e imágenes del índice regenerados por el propio motor.

#### Lo que no se puede romper
- **Contrato `window.Agua`**: mismo objeto, `Agua.ok`, `frame(e)` con `{t, scrollY, scrollFondo, prof, luz, orillas, medir, ahoraMs}`, `gota` en px de ventana, `logo` desde `.hero__mosaico` + `--alfa`, `ondaEn`, `captura` y `?calidad`.
- **Ganchos**: `#agua-lienzo`, `.lista`, `html.agua-lista/.sin-webgl`, `.hero__gota-caida` + `caer`, `.hero__flota`, `.hero__pista`, `#refraccion*`, `.agua-sec`, `.seco[data-orillas]`, `section[data-prof]`, orillas SVG, `NO_AGUA` y profundímetro.
- Un solo bucle y las pausas. Movimiento reducido: fotograma fijo, sin intro ni partículas. Sin WebGL: imagen.
- https (y file:// si se decide conservarlo), versiones fijadas, consola sin errores y `propuesta-nav.js`.
- Contraste AA del texto sobre el agua, objetivos táctiles de ≥44 px e impresión sin agua.
- **Honestidad**: el 3D es ilustrativo y nunca se presenta como obra de Diego; sin cifras inventadas; logo PROVISIONAL y fácil de cambiar; textos, precios y contacto intactos.

#### Riesgos
- **Nube sin GPU**: Chrome headless con SwiftShader (`--use-angle=swiftshader --enable-unsafe-swiftshader`) renderiza WebGL2, pero muy lento, y la escala adaptativa engaña (la QA en vivo bajó a 720×450). Usar `?calidad=alta&nivel=3&t=…` y grabar vídeo fotograma a fotograma (tiempo fijo + ffmpeg). Rendimiento y sensación se validan en dispositivos reales; el ajuste fino va mejor en local.
- **Fuera del repo** (resuelto en este traspaso): lo útil de `_brief/` está en `docs/contexto.md` y `docs/conceptos/`, y `tools/qa-shot.mjs` ya funciona en Linux.
- **Técnicos**: desfase DOM/WebGL con scroll rápido en móvil; compilación de shaders que congela la página; dispositivos sin half-float; calor y batería.
- **Legibilidad**: más brillo puede romper el contraste de 4,5:1; revisar capturas.
- **Mareo**: limitar dolly, desplazamiento y chapoteo; no secuestrar el scroll.
- **Licencias**: `caustica()` parece del Shadertoy «Tileable Water Caustic» (por defecto CC BY-NC-SA 3.0, no comercial): sustituirla. Citar el código MIT que se porte y usar solo assets CC0.
- **jsDelivr**: si cae, el nivel 1 cubre la caída. No cargar three dos veces.

Detalle completo (archivos y líneas, fallos con capturas, mejoras con coste y prioridad, recursos, riesgos): [analisis-3d/01-bajo-el-agua.md](analisis-3d/01-bajo-el-agua.md).

### Propuesta 3 · Del plano a tu casa

#### Qué hay ahora
- **Archivos.** `03-del-plano-a-tu-casa/index.html` (1959 l.): importmap `three@0.170.0` (L32-39), escenario `section.stage#inicio` (L157-298) y **módulo 3D inline** `initMaqueta()` (L1286-1955). `js/main.js` (1004 l., clásico): `window.AQF` (L227), `initStage()` scroll→fase (L294-391), fichas (L396-456), simulador (L568-799), Gantt (L804-853). `css/styles.css` (1094 l.): escenario L153-347, móvil L957-1076, reduced motion L1084.
- **Escena procedural, sin assets:** `box()` agrupa cajas por material y las fusiona (`mergeGeometries`); `muro()` abre huecos con vidrio; piscina 8 × 4 m (`PX0 −5.5…PX1 2.5`, `PZ0 3.8…PZ1 7.8`, fondo `D0 1.2 → D1 1.8`). Texturas canvas. `MeshStandardMaterial` con `clippingPlanes:[clip]`; IBL = PMREM de un degradado (`environmentIntensity 0.3`); sol 3.9 + hemisférica 0.3; `PCFSoftShadowMap` 2048/1024; `NeutralToneMapping`; canvas **transparente** sobre fondo CSS.
- **Plano:** `EdgesGeometry` → dos `LineSegments` con `lineShader()` (`uBuild, uUnder, uPlanA, uBuiltA, uBandA, uSweep`); ocultas a trazos con `depthFunc: GreaterDepth` contra un `proxy` de profundidad; retícula por shader; cotas en líneas + rótulos HTML (`#cotas`); rectángulo amarillo «Nivel de obra».
- **Animación:** intro de 2,8 s (barrido `uSweep` + `casa.scale.y` 0→1). Después todo cuelga de `AQF.stage.t`: `buildH` sube el recorte (L1755), colores gris→blanco, vidrio, terreno, agua que sube, césped y árboles que escalan (L1773-1789). Cámara orbital + `setViewOffset` para encajar la maqueta junto al texto (L1793-1827).
- **Conexión:** main.js convierte el scroll en `t` por tramos (`PTS`, otros en móvil) y publica `AQF.stage.{t,p,k3,estatico}`, `--t`, `--sky`, `#fase-txt`, `aria-pressed` de Plano/Terminado y `.is-on` de los puntos (t > 0.88). Eventos `aqf:stage`, `aqf:modo`, `aqf:girar`, `aqf:ficha`. Las 9 fichas abren `dialog#ficha` y la cámara se acerca a `HOT[id]`. Simulador y Gantt no tocan el 3D.

#### Lo que más falla visualmente
1. **«Terminado» parece SketchUp:** paredes sin revoco ni biseles, sin AO ni sombra de contacto, IBL plano, olivos de icosaedro y cipreses de cono (el brief decía «no juguete»), césped de color plano, tumbonas = cajas.
2. **Agua falsa:** plano casi opaco con cáusticas pintadas en la superficie; sin refracción, sin profundidad, sin reflejo de la casa.
3. **La obra no se construye:** un corte horizontal que sube y fundidos de color; los muros cortados no tienen tapa de sección (`DoubleSide` deja ver el interior de la caja); no hay excavación, ferralla, gunitado, andamio, hiladas ni llenado.
4. **Cielo y suelo:** degradado CSS que a mitad queda azul-gris sucio; el terreno se desvanece y la casa flota en un vacío beige sin horizonte.
5. **Trazo de 1 px** aliasado y barrido diagonal genérico.
6. **Fichas sin plano propio:** Cocina, Baño, Pladur e Instalaciones solo acercan la cámara a la fachada.
7. Sombras uniformes (`shadow.radius` no actúa con PCFSoft en r170, L1703) y bucle de render continuo aunque nada cambie.

#### Plan de mejora por prioridad
**Prioridad 1 (imprescindible)**
1. **Infra:** pasar el módulo a `js/maqueta.js` **clásico** con `await import('three')` (el importmap resuelve también `import()` dinámico; verificar file:// en Chrome, Firefox y Safari). `detectTier()` + gobernador de FPS (DPR 2→1,5→1,25; quita AO, sombras, reflejo) y `?q=low|mid|high` para QA. Render bajo demanda; agua a 30 fps en reposo.
2. **Canvas opaco + post:** plano y cielo dentro de WebGL; `postprocessing` (pmndrs) + **N8AO** + bloom HDR + SMAA (MSAA en desktop); comparar AgX y Neutral. `--sky` queda solo para el texto.
3. **IBL real:** HDRI CC0 «puresky» → PMREM con el sol alineado; `scene.fog` en vez del alfa del terreno; horizonte genérico. Fallback: el degradado actual.
4. **Materiales:** `RoundedBoxGeometry` (1–2 cm) para render, aristas y proxy desde la caja recta; revoco triplanar, aluminio antracita, vidrio físico + *interior mapping*, porcelánico con juntas, coronación de piedra, gresite con normal y clearcoat; **tapas de sección** con `!gl_FrontFacing` (color de corte + trama). KTX2.
5. **Agua:** raytrace analítico del vaso (refracción 1/1,333 → paredes y fondo inclinado → gresite + cáusticas en el fondo + absorción Beer–Lambert), Fresnel Schlick, normales animadas, brillo GGX → bloom, espuma en el borde; `Reflector` a 0,5× solo en desktop alto. Llenado con chorro, espuma y turbulencia.
6. **Plano ploteado:** `LineSegments2`/`LineMaterial` (≈ 1,5 px) con orden de dibujo y plumilla brillante; cotas que se dibujan; arranque cenital casi ortográfico (dolly zoom) que se inclina mientras se extruyen los muros. Tier bajo: líneas actuales.
7. **Secuencia de obra:** `gsap.timeline({paused:true})` (GSAP 3.13.0 UMD) con `tl.progress(tCur)`: replanteo → excavación → ferralla (instancias) → gunitado (partículas) → pilares y forjados con encofrado → hiladas + andamio → revoco en barrido → carpintería con destello → solado, césped que se desenrolla, riego, árboles → llenado → luz de tarde. Una sola tabla `AQF.FASES` para HUD, `aria-pressed`, puntos y 3D.

**Prioridad 2**
8. **Cámara por ficha:** tabla `SHOTS` + tween sin atravesar muros, respetando `setViewOffset`. Cortes con estancias (cocina, baño con plato a ras, pladur), rayos X para Instalaciones, despieces de capas con el vocabulario de la ficha, **sin espesores ni cifras**. DOF sutil en desktop.
9. **Paisaje:** olivos ez-tree o GLB CC0 + LOD, cipreses de tarjetas, viento en árboles (no en el césped artificial), shell texturing, lavanda y buganvilla instanciadas.
10. **Sol en time-lapse** sin contar días; frustum ajustado; PCSS o VSM en desktop, PCF 1024 en móvil; `shadow.autoUpdate = false` en reposo.
11. **Atrezo:** escalera inox, tumbonas, sombrilla, balizas, palés, valla de obra; como mucho figuras de escala blancas.
12. **Simulador y Gantt:** `calcular()` emite `aqf:sim`; botón «Ver en la maqueta» (tipo → ficha); mini-Gantt de 12 marcas en el HUD; barras con ScrollTrigger; «fotos de seguimiento» renderizadas en cada hito, rotuladas «Ilustración».

**Prioridad 3 (si da tiempo):** acumulación TAA en reposo o three-gpu-pathtracer en desktop; render Blender Cycles para el fallback sin WebGL. Modo noche y piscina con medidas del simulador **solapan con la propuesta 5**: solo si se piden. WebGPU/TSL no compensa (reescribir todos los shaders). Lenis opcional, apagado con reduced motion.

#### Recursos (assets) necesarios
- HDRI CC0 Poly Haven «puresky» de día y de tarde (verificar nombres), 1k/2k, UltraHDR o `.hdr`, ≤ 0,6 MB.
- Texturas CC0 (ambientCG, Poly Haven) 1k–2k en KTX2: revoco, hormigón, bloque, porcelánico, piedra, teca, tierra, grava. Normales de agua procedurales.
- Follaje con alfa (olivo, ciprés, buganvilla) o ez-tree; GLB CC0 Draco/Meshopt (tumbonas, sombrilla, macetas; ≤ 1 MB); atrezo de obra procedural.
- Librerías con versión exacta: postprocessing, n8ao, GSAP 3.13.0; opcionales three-gpu-pathtracer, ez-tree, lenis.
- Entorno: Node 22+, `tools/qa-shot.mjs` (ya multiplataforma), toktx, gltf-transform y Blender (opcional).
- Assets en `assets/3d/`, servidos por http desde el propio sitio (ya permitido); si se quiere conservar el doble clic, por jsDelivr GH fijado a un tag (CORS).

#### Lo que no se puede romper
- `AQF.stage {t,p,k3,estatico}`, eventos `aqf:*`, `AQF.abrirFicha`, `AQF.sim`; precios solo de `PRECIOS`/`textoPrecio` con su nota.
- `canvas#maqueta` (role img, aria-label «ilustrativa»), `#cotas`, `#hotspots` con los 9 `data-ficha` e `inert`, `.fichas-lista`, `dialog#ficha`, HUD (`data-modo`, `data-girar`, `#fase-txt`, barra `--t`).
- Clases `.is-3d/.no-webgl/.is-static/.is-terminado/.is-ficha`, `--t/--sky`, `.solo-3d/.sin-3d/.solo-anim/.sin-anim`.
- Fallbacks: sin WebGL2 o contexto perdido → alzado SVG + imagen descargada solo entonces; reduced motion → fotograma fijo, sin intro ni tweens.
- Encaje `setViewOffset` en desktop, tableta y móvil; tramos móviles de `PTS`; puntos con cambio de lado y `.is-behind`; objetivos ≥ 44 px.
- http(s) (y file:// si se decide conservarlo), versiones exactas, consola limpia, `propuesta-nav.js`.
- Cotas del modelo (26,00 m, 18,00 m, 8 × 4 m, ▽ +3,50, +6,80, −1,80) coherentes con el alzado SVG; texto de la línea amarilla (L274) solo si la línea sigue.
- Honestidad: maqueta ilustrativa (rótulo visible si se vuelve fotorrealista), ninguna cifra nueva (tampoco semanas de la casa), ninguna figura que pase por Diego o su equipo.

#### Riesgos
- Assets: por http ya no hay problema; solo si se conserva file:// hace falta CDN con CORS o degradar a procedural.
- Post con canvas transparente; AO con override material ignora el recorte por material (usar N8AO).
- Versiones frente a three 0.170.0; una sola instancia de three; no usar `+esm`.
- Móvil: follaje, partículas y sombras obligan a tiers; probar en un móvil real.
- Nube: sin GPU (SwiftShader), capturas lentas y FPS sin valor de referencia; validar en local y en móvil. Para capturar un estado: bisección del scroll hasta el `AQF.stage.t` buscado y esperar ~6 s. (Lo de `_brief/` y `qa-shot.mjs` ya está resuelto: `docs/` y `tools/`.)
- Umbrales de fase duplicados en main.js y en el 3D.
- Peso y LCP: 3D diferido y assets por fases tras el primer fotograma del plano.

Detalle completo (archivos y líneas, fallos con capturas, mejoras con coste y prioridad, recursos, riesgos): [analisis-3d/03-del-plano-a-tu-casa.md](analisis-3d/03-del-plano-a-tu-casa.md).

### Propuesta 5 · Tu primer chapuzón

#### Qué hay ahora
- **Archivos** (`05-tu-primer-chapuzon/`, sin build): `index.html` (1033 l.), `css/styles.css` (959), `js/main.js` (1006), `js/escena-piscina.js` (1826). three@0.170.0 por importmap desde jsDelivr; único addon, `RoundedBoxGeometry`. Sin assets: texturas generadas en código.
- **Arranque:** `main.js` y `escena-piscina.js` son scripts clásicos `defer`; el módulo inline (index.html l.1021-1029) importa three y llama a `window.AQF_escena3D(THREE, extras)`. `preparar3D()` (main.js l.144) pasa a `sin-3d` si a los 9 s no hay primer frame.
- **Un lienzo WebGL2 sticky** (`[data-escenario]` en `[data-viaje]`) para portada, `#disena` y `#obra`. `leerScroll()` (l.1658) da el modo y la fase `P` (0-8); `rigPortada/rigConfig/rigObra` + `encuadrar()` (l.1422-1514) encajan la piscina en el hueco libre del DOM.
- **Configurador:** `main.js` guarda `AQF.config` y emite `aqf:piscina`; la escena interpola hacia el objetivo y llama a `disponer(fase)` (l.1127). Vistas: `aqf:vista`; noche = extra LED (`aqf:dianoche` vuelve al día). Precio: `PRECIOS` + `precioPiscina()` (main.js l.12 y l.105).
- **Shaders propios:** `matVaso` (gresite, cáusticas y obra; l.375), `matAgua` (l.443), `crearMatCaida` (l.499), `matCielo` (l.527); el resto, con `onBeforeCompile`. Ninguno recibe sombras.
- **Obra:** cada fase mueve uniforms y escalas; cámara por fase con `KF` (l.1482). Final: cae el flotador (170 `Points`, 3 ondas) y se emite `aqf:chapuzon`.
- **Rendimiento:** NeutralToneMapping, MSAA, PCFSoft 2048/1024 con actualización manual, DPR ≤1,75 (1,5 en móvil) que solo baja (l.1792), pausa fuera de pantalla y con la pestaña oculta; con movimiento reducido, render solo al hacer scroll. Tope de `dt` de 0,08 s: en equipos lentos la grúa de entrada va a cámara lenta.

#### Lo que más falla visualmente
1. **Sin IBL** (solo hemisférica, sol y puntuales; l.154-171): materiales de plástico y un acero que no refleja nada.
2. **Agua:** tinte con alfa 0,34-0,93 que refleja un degradado, sin reflejos de coronación, palmeras ni sombrilla; refracción fingida (`ond`); vaso y agua sin sombras.
3. **Obra «pintada»:** excavación por escala (`uExc`), ferralla de líneas de 1 px visible sobre el gunitado, frentes de color con `step()`, caseta y muebles que aparecen escalando, llenado sin manguera.
4. **Vegetación de juguete**, césped plano, flotador facetado y albardilla de cajas.
5. **Chapuzón final flojo.**
6. **Fondo:** con cámara alta asoman la ladera low-poly, 80 «pinos» y un mar plano a media pantalla; casa de cajas en «Desde el mar».
7. **Sin postproceso:** el brillo LED es un plano aditivo (l.1046); no hay bloom, AO ni DOF.
8. **Cielo:** sol fijo y sin disco; día↔noche es un lerp entre dos paletas (l.1570), sin atardecer; el mar no centellea.
9. **Desborde y cascada:** cortinas planas con ruido.

#### Plan de mejora por prioridad
**Prioridad 1 (imprescindible)**
1. **Base:**
   - Niveles de calidad 0-3, según las capacidades, `hardwareConcurrency`, `deviceMemory`, `saveData` y la medición durante la grúa.
   - Degradación con histéresis: AO → reflejo → bloom → ondas → DPR.
   - Primer frame barato y mejora progresiva; `compileAsync()`.
   - Animación por tiempo real.
   - Parámetros `?calidad=`, `?fase=4.5`, `?vista=agua`, `?noche` y `?congelar` para capturas deterministas.
   - Partir `escena-piscina.js`.
2. **Cielo + IBL:**
   - `Sky.js` → `PMREMGenerator` → `scene.environment`, cacheado por estado.
   - Sol con disco que mueve luz y sombras.
   - Un parámetro `hora` (mediodía, dorada, azul, noche) en lugar de `aplicarNoche()`.
   - Destellos en el mar.
   - HDRI «puresky» CC0 opcional.
3. **Agua física:**
   - `MeshPhysicalMaterial` (transmission, ior 1,333) + `onBeforeCompile`: heightfield, grosor de Beer-Lambert a partir de `profundidad()`, espuma y LED.
   - Reflexión planar a ½ resolución en nivel ≥2; por debajo, solo IBL.
   - En móvil: `transmissionResolutionScale` (r187, no r170) o el sombreado analítico actual.
   - `matVaso` → `MeshStandardMaterial` + inyección (junta rehundida, rugosidad por tesela), para heredar sombras, IBL y niebla.
4. **Ondas, cáusticas y espuma:**
   - Heightfield en GPU (ping-pong 64²/128²/256²; sin `EXT_color_buffer_float`, las ondas actuales), con impulsos de flotador, cascada, desborde y medidas.
   - Cáusticas de malla refractada en nivel ≥2 (WebGL Water, de Evan Wallace; verificar licencia).
   - En nivel 1, `caustica()` proyectada por el sol refractado y enmascarada por la sombra.
   - Espuma en desborde, cascada, playa y chapuzón.
5. **Postproceso:**
   - `postprocessing` de pmndrs (o los pases de `three/examples`): bloom, SMAA, N8AO o GTAO solo en nivel 3, DOF en momentos clave.
   - AgX frente a Neutral (ojo al color del gresite).
   - La exposición nocturna (l.1594) pasa al tone mapping.
6. **PBR CC0 en KTX2:** albardilla de canto romo con variación por pieza, pavimento, madera, encalado, tierra, gunita, acero corrugado, lona y flotador con clearcoat. CanvasTexture de respaldo.
7. **Obra realista:**
   - Cordel con catenaria.
   - Excavación irregular con polvo.
   - Ferralla 3D instanciada.
   - Boquilla de gunitado con un frente húmedo→seco que tapa la ferralla.
   - Gresite en placas de 30×30 cm colocadas en ola.
   - Caseta que se levanta.
   - Llenado con manguera y turbidez que se aclara.
   - Time-lapse de nubes y sol **sin contador de días**.
   - GSAP solo para subanimaciones; `leerScroll()` sigue mandando.
8. **Chapuzón:**
   - Cámara a ras de agua con DOF y flotador con squash.
   - Corona de gotas (3k/1k/300 según nivel), anillo de espuma y pulso de cáusticas.
   - Sin personas.

**Prioridad 2**
9. **Jardín y fondo:**
   - Césped PBR con briznas instanciadas (nivel 3).
   - Palmera, olivo y ciprés GLB CC0 o EZ-Tree, con LOD.
   - Impostores, o cámaras que no enseñen la ladera.
   - Mar con oleaje Gerstner; casa con huecos.
10. **Noche:** LED como `SpotLight` con `map` de cáusticas (ya en r170) sobre sombrilla, muros y troncos; encendido secuencial.
11. **Configurador vivo:** ola de teselas, chapoteo al cambiar medidas y agua que empieza a rebosar en la desbordante. Con movimiento reducido, cambio instantáneo.
12. **Cámara:** Catmull-Rom por fase relativas al encuadre, micromovimiento en portada y «rebobinado» en vez del velo.
13. **Pósters** 1440×900 y 390×844 de la escena nueva para el primer pintado y la versión sin WebGL, rotulados.

**Prioridad 3 (si da tiempo)**
14. «Ver en calidad foto» con three-gpu-pathtracer (escritorio, rotulado). WebGPU/TSL solo si se reescribe la escena.

#### Recursos (assets) necesarios
- HDRI CC0 de cielo (Poly Haven, 1-2K, .hdr o UltraHDR): de día y de hora dorada.
- PBR CC0 (ambientCG, Poly Haven), 1K en móvil y 2K en escritorio, en KTX2: caliza o travertino, losa, tarima, encalado, césped, tierra, grava, hormigón rugoso, metal oxidado y lona.
- Normal maps de agua (ejemplos de three.js; comprobar licencia) o procedurales.
- GLB CC0 (Draco o Meshopt): palmera, olivo, ciprés, impostor de pino y matas; opcional, maquinaria sin marcas.
- Basis y Draco de `three/examples/jsm/libs`, de la misma versión que three.
- Todo en `assets/3d/` con `CREDITOS.md`. Presupuesto: unos 3 MB antes de interactuar en móvil y 8-10 MB en escritorio.

#### Lo que no se puede romper
- **Precio en vivo:**
  - `PRECIOS` y su fórmula.
  - `[data-cfg-rango]`, `[data-cfg-m]` (m² y m³), `[data-cfg-plazo]`, `[data-cfg-anuncio]`, `[data-cfg-wa]` (×2) y `[data-cfg-email]`.
  - `profundidad()` idéntica en la escena y en `main.js`.
- **Eventos y clases:**
  - Eventos `aqf:piscina|vista|dianoche|3d-listo|chapuzon|escena-lista` y `AQF.config`.
  - Clases `js rm sin-3d con-3d es-noche en-obra cfg-activa`, `.escenario.listo/.interactivo/.arrastrando`, `li[data-fase].activa` y `[data-velo]`.
- `aqf:3d-listo` en el primer frame (si no, a los 9 s se pasa a `sin-3d`).
- Cascada ⇄ extra cascada, desbordante → vista «mar», noche solo con LED.
- Encuadre adaptativo, umbral móvil de fases y arrastre solo en el configurador (`pan-y`), con botones de vista.
- Movimiento reducido: nada automático y fases en lista. Sin WebGL o con `?sin3d`: foto + SVG `[data-ilustracion]` vivo.
- Si pasa a necesitar servidor (permitido), avisar en el README; con file:// o un asset caído, escena procedural.
- Leyenda «Recreación 3D ilustrativa»; sin cifras nuevas, sin personas y sin marcas.
- Texto AA sobre el 3D, consola limpia y sin scroll horizontal; regenerar `assets/capturas/05-*.jpg`.

#### Riesgos
- **Nube:**
  - three viene de jsDelivr: con la red «Limited» la escena no arranca y a los 9 s pasa a `sin-3d`. Hace falta red «Full» o three en `vendor/` (npm funciona).
  - SwiftShader da 2-5 fps a 1440 px (medido) y la cámara sale a medio camino. Usar parámetros deterministas, una captura cada vez y validar en PC y móvil reales.
- Varias RT HalfFloat (transmisión, reflejo, heightfield): memoria y calor en iPhone.
- Doble tone mapping al meter el composer; orden de los transparentes.
- Subir three a 0.18x: build partida (`three.core.js`), chunks y addons.
- GSAP o Lenis frente a `leerScroll()`, las anclas y el asistente.
- Una compilación de shaders que supere los 9 s en móviles lentos.

Detalle completo (archivos y líneas, fallos con capturas, mejoras con coste y prioridad, recursos, riesgos): [analisis-3d/05-tu-primer-chapuzon.md](analisis-3d/05-tu-primer-chapuzon.md).

## 7. Cómo trabajar

1. **Preparar:**
   - Lee los documentos y arranca el servidor.
   - Saca las capturas de partida de 1, 3 y 5:

     ```bash
     node tools/qa-shot.mjs http://localhost:8000/0N-…/ /tmp/qa/antes-pN --widths=1440,390 --shots=8 --wait=6000
     ```

   - Saca secuencias de la portada y de las transiciones (`--frames=16 --frame-interval=200`, con `--eval-file` para ir a una sección).
2. **Planificar cada propuesta:** arquitectura (versión de three.js, `vendor/`, recursos), mejoras por prioridad (sección 6) y presupuesto de rendimiento. Apúntalo en el diario (sección 10).
3. **Construir:**
   - Las carpetas son independientes: se pueden hacer en paralelo, por ejemplo un subagente por propuesta.
   - Los archivos compartidos (`index.html`, `assets/propuesta-nav.js`, `assets/`) los toca uno solo, al final.
4. **Revisar:**
   - Capturas y secuencias; con GPU, también `--fps`.
   - Una revisión adversarial (otro agente que intente tumbar el realismo, el rendimiento, la accesibilidad y la honestidad). Itera hasta que no encuentre nada serio.
5. **Actualizar el índice:**
   - Capturas de portada:

     ```bash
     node tools/qa-shot.mjs "http://localhost:8000/0N-…/?limpio" /tmp/cap-N --widths=1440,390 --no-scroll --wait=6000
     ```

     Luego copia `1440-00.jpg` como `assets/capturas/0N-escritorio.jpg` y `390-00.jpg` como `0N-movil.jpg`.
   - La imagen para compartir: plantilla en `tools/compartir.html`; las instrucciones están dentro.
   - Repasa los textos del índice que describen cada propuesta y la tabla comparativa.
6. **Entregar:**
   - Haz la entrega en una rama (por ejemplo `mejora-3d`) con un PR que incluya:
     - qué cambia;
     - capturas de antes y después;
     - peso añadido por propuesta;
     - fps medidos, si hubo GPU;
     - créditos de los recursos;
     - lo que no se pudo verificar (móvil real, Safari o iPhone).
   - No fusiones con `main` sin el visto bueno del usuario: Diego puede estar mirando la web publicada.

## 8. Lo que no se puede romper

- El precio en vivo del configurador (5), el simulador y el Gantt (3) y el medidor de profundidad y las líneas de agua (1). Los WhatsApp con el mensaje escrito, los `tel:` y los formularios.
- `prefers-reduced-motion`, la alternativa sin WebGL, el teclado, el "Saltar al contenido" y un solo `h1`.
- El selector de propuestas (`propuesta-nav.js`, `?limpio`), el `noindex`, las etiquetas Open Graph y los datos estructurados.
- La identidad de cada propuesta: tipografías, paleta y acento propio. Una mejora de realismo no puede convertir la 3 (técnica, de plano) y la 5 (cercana, de verano) en la misma escena.

## 9. Entorno: local o nube

- **En local** (el PC del usuario: Windows 11, Ryzen 5 7600X, 31 GB de RAM, AMD Radeon RX 9060 XT):
  - `tools/qa-shot.mjs --gpu` usa la GPU real y da fps de verdad.
  - El navegador integrado del Claude de escritorio también va con GPU.
  - Puede existir `_brief/` con los briefs internos completos (no se suben).
- **En la nube (Claude Code on the web):**
  - Máquina Ubuntu 24.04 con 4 vCPU, 16 GB de RAM y sin GPU: WebGL por software, muy lento.
  - Red "Limited" por defecto, que bloquea jsDelivr, Unsplash, Poly Haven, ambientCG, Fontshare y OpenStreetMap. Hace falta "Full"; el hook de inicio te lo dice.
  - Chrome en `/usr/bin/google-chrome`.
  - `gh pr` no funciona: el PR se crea con `gh api repos/…/pulls` (paso 10 de `docs/relevo/estado-entrega.md`) y, si se rechaza, desde la tarjeta de cambios.
  - Si la sesión se queda inactiva, la máquina se recicla y los procesos en segundo plano se pierden.

## 10. Diario

Apunta aquí, con fecha, lo hecho, lo decidido y lo pendiente, para que otra sesión pueda seguir si esta se corta.

- 2026-12-07 · Traspaso preparado (CLAUDE.md, docs/, tools/). Nada del 3D tocado todavía.
- 2026-12-07 · Sesión en la nube (rama `mejora-3d`, red completa):
  - **Base hecha:** three 0.187.0, postprocessing 6.39.6 y n8ao 2.1.1 en `vendor/` (`tools/vendor.mjs`); importmap compartido `assets/3d/importmap.js` (vendor/ por http, jsDelivr con doble clic); recursos CC0 en `assets/3d/` con `CREDITOS.md` y `hdri/soles.json` (`tools/recursos3d.py`).
  - **Licencias (auditoría):** la cáustica «Tileable Water Caustic» (Shadertoy, CC BY-NC-SA, no comercial) está en las propuestas 1, 3 **y** 5, y el hash `fract(p*vec2(..)); p+=dot(p,p+..)` (tutoriales con licencia no comercial) en 1 y 5: se sustituyen por código propio. Descartados por licencia: GSAP (licencia propia no libre; se usan curvas propias) y EZ-Tree (texturas de hojas de origen no documentado). Propuestas 2 y 4: nada que prohíba el uso comercial (Google Fonts OFL, Leaflet BSD, fotos de ejemplo de Unsplash); para producción conviene un proveedor de teselas con condiciones comerciales en vez de los servidores de OpenStreetMap (P4).
  - **Plan:** cada propuesta en 4 etapas (base y luz → materiales y agua → coreografía → acabado), una revisión adversarial y una corrección. Diario de cada propuesta en `docs/analisis-3d/progreso-0N.md`.
  - Capturas de partida (`v1-entregada`) hechas para el PR.
- 2026-12-07 · **Núcleo común y recursos** (dos agentes en paralelo, revisados con capturas):
  - `assets/3d/nucleo3d.js` (especificador `aqf3d`, solo por http): niveles de calidad 0-3 y gobernador con histéresis, reloj, curvas y línea de tiempo propias (sin GSAP), cielos HDR con el sol medido en el propio HDR, materiales PBR, posproceso (N8AO, bloom, SMAA, AgX/Neutral), captura determinista (`window.AQF3D.listoPromesa`, `tools/nube/esperar-3d.js`) y fragmentos GLSL propios (hash lowbias32, ruidos, Voronoi, triplanar, GGX, Beer-Lambert, ruido azul propio en `ruido-azul-64.png`). Banco de pruebas local en `_prueba/nucleo/` (no se sube; en el relevo se copió, con las pruebas en Node, a `tools/verificacion/nucleo/`).
  - `tools/recursos3d.py` con registro `assets/3d/recursos.json` y `--anadir` con cerrojo: 7 texturas, 5 atlas de follaje y 10 modelos CC0 nuevos (descartados los que llevaban marcas o texto). Relieve de caliza y travertino regenerado desde su altura o su color; sol del atardecer corregido.
  - Siguiente: un flujo por propuesta (1, 3 y 5 en paralelo) con cuatro etapas, revisión visual y técnica, y corrección. Diario de cada una en `docs/analisis-3d/progreso-0N.md`.
- 2026-12-07 · **Etapa 1 de las tres propuestas terminada** (base, luz, cielo HDR, posproceso; ver los diarios). Revisión del coordinador con capturas y respuestas en los diarios:
  - Núcleo: `cargarCielo(…, { entorno: false })` para quien prefiltra su propio entorno (P3) y bloom y tono a prueba de Inf/NaN del búfer HalfFloat (un destello fuerte ponía la pantalla en negro en P5).
  - Capturas: `esperar-3d.js` espera también a las fuentes y a las transiciones CSS; `tools/nube/ir.js` captura una sección (`?ir=id:desplazamiento`).
  - README: las propuestas 1, 3 y 5 necesitan servidor para el 3D; librerías en `vendor/` y recursos en `assets/3d/`.
  - Siguiente: etapas 2-4 en marcha (materiales y agua, coreografía, acabado) y luego revisión y corrección por propuesta; después el índice, `compartir.jpg` y el PR.
- 7 de diciembre de 2026, ~20:00 UTC · **Relevo.** El usuario pide subirlo todo para que otra sesión, sin contexto, continúe el trabajo. Punto en el que queda:
  - **Etapas 1-4 de las propuestas 1, 3 y 5 terminadas** (cierres: P1 `68d63e8`; P3 `82508b5` y `0c49d99`; P5 `d5ca7cc` y `c79aa2d`). El detalle de cada etapa está en los diarios `docs/analisis-3d/progreso-0N.md`.
  - **Ronda 1 de revisión cortada** por el límite de uso (≈17:45 UTC): solo terminó la revisión técnica de la P1 (13 hallazgos, 4 medios y 9 leves, sin corregir); la visual de la P1 y las dos de la P3 y la P5 no llegaron a conclusiones. No se ha hecho ninguna corrección.
  - **Entrega sin empezar** (índice, capturas nuevas, `compartir.jpg`, README, antes y después, PR). No hay PR y `main` sigue sin tocar.
  - **Documento del relevo: [`docs/relevo-3d.md`](relevo-3d.md)** (dónde estamos, qué falta y cómo trabajar), con anexos en `docs/relevo/`, `tools/relevo/` y `tools/verificacion/`.
- 10 de diciembre de 2026 · **La propuesta 5, terminada tras cinco rondas, y su entrega hecha; el PR, a punto de abrirse.** El detalle de cada ronda está en [analisis-3d/progreso-05.md](analisis-3d/progreso-05.md) («Ronda N de corrección») y el relevo, en [relevo/estado-p5.md](relevo/estado-p5.md) y [relevo/estado-entrega.md](relevo/estado-entrega.md).
  - **Núcleo común (8 de diciembre, `3063877`):** los iPhone y iPad ya no bajan al nivel 1 (parten del 2) y la escena se rehace al perder y recuperar el contexto WebGL.
  - **Publicación (9 de diciembre), por decisión del usuario:** la 1 (con sus dos rondas terminadas) y la 3 (parada a mitad de su corrección 2) se publicaron en `main` tal como estaban, «incluidos los fallos» (`3ff4b8e`, con `vendor/` y `assets/3d/`); la 5, tal como estaba ese día (`d85de87`, con la rama en `676f9e3`). La parte de la 1 y la 3 en la entrega (antes y después, capturas y textos del índice, peso) se queda sin hacer. Desde entonces, todo el trabajo fue para la 5, con el encargo «mejórala al máximo… lo más espectacular posible y con el mejor rendimiento posible».
  - **Las cinco rondas de la 5**, cada una con una revisión visual y otra técnica, adversariales e independientes, y una corrección, medido todo con la GPU del PC a 1440 y 390:
    - **Ronda 1** (9 de diciembre; 33 hallazgos: 11 técnicos y 22 visuales): flotador de gajos, corona de agua clara, sierras sin corte ni raya, portada reencuadrada con cielo físico de tarde, respaldo sin 3D que con red lenta ya no salta antes de tiempo, horas, vistas, obra, césped, casa y faroles. Repartidos en 34 puntos: 32 arreglados, 1 pendiente (el póster en otras proporciones) y 1 fuera de alcance (KTX2, del núcleo). Commits `3c6663b` a `5edc936`.
    - **Ronda 2** (9 de diciembre; 29: 7 graves, 13 medios y 9 leves): chapuzón con corona de dedos y cámara lenta, luz lateral y agua turquesa con la absorción del agua limpia, «Desde el mar» (lámina, muro y monte bajo; de 6,56 a 2,36 ms por fotograma a 1440), pinos, la obra solo cuando el configurador ha salido de la pantalla, noche con haces suaves y excavación con talud. Pendientes: las conchas de hierba y bajar de 1 MB antes del primer fotograma en el móvil (pide KTX2). Commits `60c03ef` a `968a7aa`.
    - **Ronda 3** (9 de diciembre; 40: 8 graves, 21 medios y 11 leves): corona que refracta, sierras con laderas, portada que mira al mar, pinos de acículas, casa con teja árabe, contraste AA del texto sobre el 3D, miniexcavadora y doble parrilla de ferralla, y carga por partes (TBT del móvil, de 2,5-3,3 s a 1,7-1,8 s con la CPU × 4). Commits `4ff427a`, `2421a80`, `853acdb` y `cbd1251`.
    - **Ronda 4** (9 de diciembre; 28: 8 graves, 11 medios y 9 leves): encender las luces LED ya no congela la página (focos calculados en el sombreador: de 5 s a 8-9 ms), portada con el vaso entero, pósters sin salto al empezar el 3D, chapuzón con más masa, skimmers, boquillas y sumidero en el vaso, y mar abierto. A medias: obra, césped y primera bajada por la obra. Commits `235a5c0` a `09d8b58` y diario `43ba419`.
    - **Ronda 5** (9 y 10 de diciembre): portada como plano a la altura de los ojos con una grúa de entrada de 3 s; «Desde el mar» con su propio plano y la lámina del desbordante; corona y ondas del chapuzón; obra (talud, gunita, impermeabilización, sacos y miniexcavadora rehecha); mobiliario sin rebote; respaldo sin 3D con la pestaña en segundo plano; escena dormida y reposo; TBT del móvil un 20 % menos (1,25-1,4 s); pósters nuevos y «quietos» para quien pide menos movimiento. A medias: mar y costa, noche, transiciones y triángulos. Commits `dadd6bc` a `af9b680` y diario `7ceeab9`.
    - **Al cerrar:** QA con la GPU a 1440 y 390, con y sin movimiento reducido, sin errores de consola ni peticiones fallidas; contraste AA sobre el 3D; la GPU tarda por fotograma (mediana) 1,7-3,2 ms a 1440 y 0,7-1,2 ms a 390. No hay sexta revisión: lo corregido en la ronda 5 no lo ha vuelto a mirar un revisor independiente.
  - **La entrega (10 de diciembre)**, toda en `mejora-3d`:
    - **Licencias y créditos** (`d02f49d`): desde lo publicado en `main`, ni librerías ni recursos descargados nuevos, ni hashes prohibidos; `vendor/` y el núcleo no cambian; lo que sigue la cuenta de three.js (el cielo de `Sky.js`, las luces y el tono) va citado con su licencia; las citas que faltaban junto al código van como comentarios; las filas de la 5 están en `assets/3d/CREDITOS-CODIGO.md` y los ocho pósters, en «Recursos propios» de `assets/3d/CREDITOS.md`.
    - **Antes y después:** nueve composiciones de la 5 en `docs/capturas-mejora-3d/` (`8ce6d0d`), con su índice (`docs/capturas-mejora-3d/README.md`: título, pie y las dos URL de cada una, y lo que aún no convence).
    - **Índice:** capturas nuevas de la 5 (`assets/capturas/05-escritorio.jpg` y `05-movil.jpg`) y `assets/compartir.jpg` con su miniatura (`2145891`); en `index.html`, la tarjeta de la 5 al día (el agua, el jardín y el mar, y la obra con la excavadora, la ferralla, el gresite y el flotador) y la fila «Peso en el móvil», que sigue en «Alto»; en el `README.md`, la fila de la 5 (`0f03039`).
    - **Peso** (`tools/relevo/peso.cjs`, texto con gzip): la 5 en el móvil (`?calidad=media`) descarga 1,87 MB hasta que el 3D está listo (1,82 propios) y 3,22 MB al final (2,50 propios; el resto, fuentes y fotos de ejemplo); en escritorio (`?calidad=alta`), 2,87 y 7,15 MB (2,79 y 6,38 propios). La v1 descargaba 0,31 y 0,97 MB en el móvil. La 2 y la 4 siguen en «Ligero» (0,50 y 0,56 MB al arrancar en el móvil). La tabla y el criterio van en el cuerpo del PR.
    - **Relevo al día:** `docs/relevo/estado-p5.md`, `docs/relevo/estado-entrega.md` y `docs/relevo-3d.md`; borrado `docs/relevo/p5-sin-guardar-al-parar.patch`, que ya estaba aplicado.
    - **PR** de `mejora-3d` a `main`: a punto de abrirse. No se fusiona sin el visto bueno del usuario, porque al fusionar GitHub Pages publica `main` y Diego lo verá.
  - **Pendiente:**
    - **No verificable aquí:** un móvil de verdad (Android de gama media, iPhone con Safari): fluidez, memoria, la grúa de entrada, el relevo del póster al 3D, el arrastre del configurador y el TBT real (el medido es con la CPU del PC frenada × 4); el nivel que elige `detectarCalidad` en esos equipos; el escritorio dormido a los 90 s, que no se ha esperado en una captura. El precio y los contratos de la v1 los pasó la revisión técnica de la ronda 5 (72 de 72 precios iguales a los de la v1; contratos sin errores a 1440 y 390), pero no se han vuelto a pasar tras su corrección, que tocó `js/main.js` (el plazo del respaldo y la precarga, no el cálculo del precio).
    - **«Pendiente» del diario de la 5:** cielo y horas (la dorada con la banda de niebla que corta la sierra, la azul que sale rosa, ninguna con nubes), piedras del camino, textura de la sierra y cortijos, luz de noche en las palmeras, encuadres de la obra en el móvil al pasar de una tarjeta a otra, impostores para los árboles lejanos, rocas y rompiente al pie de la ladera, viajes entre vistas revisados fotograma a fotograma y los fotogramas largos de la primera entrada en la obra, poses de la excavadora y atrezo del replanteo; de rondas anteriores, el póster en otras proporciones, las conchas de hierba (descartadas por coste), árboles con hojas y casa con más detalle en «Desde el mar», la coronación por piezas, la manguera tendida en la obra y bajar de 1 MB antes del primer fotograma en el móvil (KTX2 y `defer` del mapa de módulos, del núcleo).
    - **Visto al componer las capturas** (`docs/capturas-mejora-3d/README.md`): la corona del chapuzón vidriosa, sobre todo a 390; las matas y los pinos de «Desde el mar»; la portada del móvil recargada por la palmera y la sombrilla; la noche con LED que luce poco en pequeño; la obra oscura en el paso 3, con la carretilla y el cono cortados; la sombrilla cortada en «A ras de agua»; y la caja final que tapa el plano en la fase 7,9.
- 10 de diciembre de 2026 · **Ronda 6 de la 5, en la nube y sin GPU** (rama `claude/brave-brown-8mrciw`; publicada en `main` el 10 de diciembre en `fa2fb37`, a petición del usuario). Antes, a petición del usuario («Publica lo que tengamos por ahora»), la 5 de la ronda 5 se publicó en `main` (`0ad1d53`). Encargo: «Continúa mejorando al máximo la propuesta 5. Necesitamos máximo rendimiento y sin ningún bug visual». Hecho en `db17070` y `cd12e27`, con su diario:
  - **Visual:** lo visto al componer las capturas (la corona, «Desde el mar», la portada del móvil, el LED, la obra oscura, la sombrilla a ras de agua y la caja final) y lo encontrado en un barrido propio de todos los estados a siete tamaños, con los viajes y la obra fotograma a fotograma: rendijas y rayas alrededor de la excavación y al pie del pretil, la albardilla, la cabecera a 1280 y el rótulo del configurador.
  - **Rendimiento:** nada se compila ni se sube a la GPU en plena bajada (también sin `KHR_parallel_shader_compile`), la obra no rehace el vaso ni el talud si no cambian y el gobernador recorta sin saltos ni recompilar.
  - **Segunda tanda:**
    - el póster y el primer fotograma coinciden en cualquier ventana: el de escritorio pasa a 1890 × 900, recortado por los lados en el centro óptico; el del móvil va anclado arriba; la grúa arranca en el recorte del póster;
    - la sombrilla ya no se oscurece al llegar su textura: el color liso lleva la rugosidad y la oclusión medias de la textura;
    - pósters repetibles;
    - un falso error en el guion de los contratos.
  - **Tercera tanda:**
    - la portada vertical en teléfonos de verdad, con la barra del navegador a la vista: el flotador, entero en la franja libre bajo el texto o entero detrás de la barra de contacto, nunca cortado; sin la sombrilla ni el farol cortados en el borde derecho;
    - la grúa de entrada en vertical deja caer el flotador en esa franja en cada pantalla, y el flotador entra por la izquierda, bajo y corto (antes cruzaba por detrás del titular);
    - póster propio para la tableta en vertical (antes, el del teléfono ampliado al doble) y pósters del teléfono rehechos;
    - la carretilla de la obra, con la rueda hacia el hoyo;
    - en los teléfonos bajos (iPhone SE con Safari), la portada se aprieta y el rótulo «Recreación 3D ilustrativa» ya no se pinta encima de la promesa; si aun así no cabe, se aparta mientras la tapa. Allí el flotador ya cae a la vista (antes, detrás de la barra de contacto);
    - tras un desplazamiento rápido de vuelta arriba, la portada ya no se queda sin cabecera, sin barra de contacto ni rótulo.
  - **Comprobado en la nube** (QA a 1440 y 390 con y sin movimiento reducido, contratos, precio frente a la v1, la 1 y la 3, contraste sobre el 3D y encaje del póster a seis tamaños); falta medirlo con la GPU y en un móvil, y no hay revisión independiente. Detalle en [analisis-3d/progreso-05.md](analisis-3d/progreso-05.md) («Ronda 6 de corrección») y [relevo/estado-p5.md](relevo/estado-p5.md). Publicarla pide el visto bueno del usuario.
