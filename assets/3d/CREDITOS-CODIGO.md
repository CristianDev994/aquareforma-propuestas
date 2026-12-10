# Créditos del código de la mejora 3D

Qué código de terceros usan las propuestas 1, 3 y 5 y el núcleo común (`assets/3d/nucleo3d.js`), con su licencia, y de qué técnicas publicadas sale lo que se ha programado aquí. Los cielos, texturas y modelos están en [`CREDITOS.md`](CREDITOS.md).

La web es de una empresa y la usará para que los clientes la encuentren y le escriban, así que solo se admite lo que permite ese uso: **MIT, BSD, Apache-2.0, Zlib, ISC, CC0 o dominio público**, y siempre citado. Se descartaron GSAP, EZ-Tree y el código de Shadertoy (CC BY-NC-SA por defecto, no comercial). La auditoría final se hizo el 8 de diciembre de 2026 sobre todo el cambio desde la versión entregada (`v1-entregada`): ningún hash ni fragmento de origen no comercial en el código, y las licencias de las fuentes de abajo comprobadas en su página ese mismo día. El 10 de diciembre se repasó lo que ha cambiado en la propuesta 5 desde lo publicado en `main`: con el mismo resultado (ni hashes prohibidos ni código de origen dudoso; `vendor/` y el núcleo, sin cambios; ningún recurso descargado nuevo), con las licencias de `Sky.js` de three.js y del tono neutro de Khronos comprobadas en su fuente y con las técnicas de la 5 que faltaban en esta lista, que ya llevan también su cita junto al código.

## 1. Librerías

Están en `vendor/`, servidas desde la propia web (sin CDN), con versión fija y minificadas con `tools/vendor.mjs`. Cada una conserva su aviso de copyright en la cabecera del archivo y su licencia al lado.

| Librería | Versión | Licencia | Aviso | Para qué |
|---|---|---|---|---|
| [three.js](https://threejs.org/) | 0.187.0 | MIT | `vendor/three/LICENSE` | Motor 3D de las tres propuestas |
| Complementos de three.js (`examples/jsm`) | los de la 0.187.0 | MIT (los de three.js) | `vendor/three/LICENSE` | Se cargan `BufferGeometryUtils`, `RoundedBoxGeometry`, `Reflector`, `HDRLoader`, `GLTFLoader` (con `SkeletonUtils`, que lo pide él), `postprocessing/Pass.js` (lo pide N8AO) y `LineSegments2` con `LineSegmentsGeometry` y `LineMaterial`. El resto de la lista de `vendor/versiones.json` está copiado pero ninguna página lo carga |
| [meshoptimizer](https://github.com/zeux/meshoptimizer), decodificador (y el simplificador, copiado pero sin usar) | el que trae three.js 0.187.0 | MIT, © 2016-2026 Arseny Kapoulkine | cabecera de `vendor/three/examples/jsm/libs/meshopt_*.module.js` | Descomprimir los modelos `.glb` de la propuesta 5 |
| [fflate](https://github.com/101arrowz/fflate) | 0.8.3 | MIT | cabecera de `vendor/three/examples/jsm/libs/fflate.module.js` | Va con los complementos; no se carga |
| [postprocessing](https://github.com/pmndrs/postprocessing) (pmndrs) | 6.39.6 | Zlib, © 2015-2026 Raoul van Rüschen | `vendor/postprocessing/LICENSE.md` | Posproceso del núcleo: SMAA, bloom, efecto de tono; profundidad de campo en la propuesta 5 |
| [N8AO](https://github.com/N8python/n8ao) | 2.1.1 | CC0 1.0 según su `LICENSE` (npm dice ISC; las dos permiten el uso comercial) | `vendor/n8ao/LICENSE` | Oclusión ambiental del núcleo |

El aviso de meshoptimizer se perdía al minificar (esbuild solo conserva los comentarios `/*! … */` y `@license`, y ese aviso era un comentario normal). Desde el 8 de diciembre, `tools/vendor.mjs` lo conserva y los dos archivos ya lo llevan.

Herramientas que no se sirven en la web: glTF Transform (MIT) para optimizar los modelos, esbuild (MIT) para minificar, Pillow (licencia HPND) y numpy (BSD) en los guiones de Python, y Playwright (Apache-2.0) para las pruebas.

## 2. Técnicas publicadas, programadas aquí

Todo lo de esta lista es código propio: se ha escrito a partir del artículo o de la descripción de la técnica, sin copiar código. La excepción es lo que sigue la cuenta de una librería de `vendor/` con licencia MIT (el cielo de `Sky.js` y los tonos y las luces de three.js): se dice en su fila y vale la licencia de esa librería. Cada técnica lleva su cita junto al código. Las fórmulas de libro (Snell, Fresnel de Schlick, Beer-Lambert, ecuación de ondas, catenaria…) se nombran sin más.

### Núcleo común (`assets/3d/nucleo3d.js`)

| Técnica | Autoría y fuente | Licencia de la fuente |
|---|---|---|
| Curvas de suavizado «atrás», «elástica» y «rebote» (sus constantes) | Robert Penner, [easing equations](https://robertpenner.com/easing_terms_of_use.html) (2001), reescritas | MIT y BSD de 3 cláusulas |
| Hash entero «lowbias32» (GLSL y JS) | Chris Wellons, [hash-prospector](https://github.com/skeeto/hash-prospector) | Unlicense (dominio público) |
| Ruido de gradiente y fbm; ruido celular | Ken Perlin (1985 y «Improving Noise», 2002); Steven Worley, «A Cellular Texture Basis Function» (1996) | técnicas publicadas, implementación propia |
| Especular GGX con visibilidad de Smith correlada; Fresnel | Walter et al. (2007); Heitz (2014); Schlick (1994) | fórmulas publicadas |
| Tono Khronos PBR Neutral | `NeutralToneMapping` de three.js, dentro del efecto de tono propio | MIT |
| Medida del sol en el HDR y PMREM | `PMREMGenerator` de three.js; la medida del sol es propia | MIT |
| Ruido azul (`ruido-azul-64.png`) | Robert Ulichney, «The void-and-cluster method for dither array generation» (1993), generado con `tools/ruido_azul.py` | técnica publicada, código propio |

### Propuesta 1 · «Bajo el agua» (`01-bajo-el-agua/js/agua.js`, `agua3d.js` y `agua3d/`)

| Técnica | Autoría y fuente | Licencia de la fuente |
|---|---|---|
| Cáusticas por razón de áreas de la superficie refractada, proyectadas en el fondo y las paredes | Evan Wallace, [«WebGL Water»](https://github.com/evanw/webgl-water) (2011), reescrita para esta piscina (`agua3d/causticas.js`, `agua3d/glsl.js`) | MIT (cabecera de su `main.js`) |
| Transformada de distancia euclídea exacta (logo por SDF) | Felzenszwalb y Huttenlocher, «Distance Transforms of Sampled Functions» (2012) (`agua3d/logo.js`) | artículo |
| Nitidez adaptativa al contraste al reescalar | La idea de AMD [FidelityFX CAS](https://github.com/GPUOpen-Effects/FidelityFX-CAS), con una fórmula propia (`FRAG_NITIDEZ` de `agua3d/glsl.js`) | MIT |
| Simulación de ondas (Euler simpléctico, paredes de Neumann, capa esponja) | método numérico clásico | — |
| Semillas de las partículas | George Marsaglia, «Xorshift RNGs» (2003) (`agua3d/particulas.js`) | artículo |
| Luz dispersada a lo largo del rayo y foco LED en forma cerrada | física de manual | — |

### Propuesta 3 · «Del plano a tu casa» (`03-del-plano-a-tu-casa/js/maqueta*.js`)

| Técnica | Autoría y fuente | Licencia de la fuente |
|---|---|---|
| *Interior mapping* (estancias tras los vidrios) | Joost van Dongen, «Interior Mapping» (2008) | artículo |
| Intersección rayo-caja por franjas | Kay y Kajiya (1986) | artículo |
| Cáusticas analíticas con el jacobiano de la refracción | la idea de «WebGL Water» de Evan Wallace | MIT |
| Agua: ondas de gravedad y capilares, Snell, Schlick, Beer-Lambert | fórmulas de libro | — |
| Reflejo plano | `Reflector` de three.js, tal cual | MIT |
| Inversa del tono para la niebla | tono Neutral y AgX de three.js, portados a JavaScript | MIT |
| Claves de cámara y arco del sol | Fritsch y Carlson, «Monotone Piecewise Cubic Interpolation» (1980) | artículo |
| Baldosas que se asientan | curva «back» de Robert Penner, reescrita | MIT y BSD de 3 cláusulas |
| Instalaciones y pasamanos | `TubeGeometry` y `CatmullRomCurve3` de three.js | MIT |
| Sombras suaves de penumbra variable (PCSS) | Randima Fernando, «Percentage-Closer Soft Shadows» (NVIDIA, 2005); Isidoro, «Shadow Mapping: GPU-based Tips and Techniques» (GDC 2006); disco de Vogel (1979). Sobre el `ShaderChunk` de sombras de three.js | artículos; three.js MIT |
| Mipmaps del follaje que conservan la cobertura | Ignacio Castaño, «Computing Alpha Mipmaps» (2010) | artículo |
| Césped por relieve con paralaje | Kaneko et al. (2001) y Tatarchuk (2006) | artículos |

### Propuesta 5 · «Tu primer chapuzón» (`05-tu-primer-chapuzon/js/escena/`)

| Técnica | Autoría y fuente | Licencia de la fuente |
|---|---|---|
| Números aleatorios repetibles (`aleatorio()` de `base.js`) | Tommy Ettinger, [mulberry32](https://gist.github.com/tommyettinger/46a874533244883189143505d203312c) (2017) | CC0 1.0 (dominio público) |
| Ruido de valor en JavaScript (`ruido2()` de `base.js`) | el hash «lowbias32» de Chris Wellons ([hash-prospector](https://github.com/skeeto/hash-prospector)), el mismo del núcleo | Unlicense (dominio público) |
| Cielo de las horas de sol: mediodía, tarde y hora dorada (`cielo.js`) | A. J. Preetham, P. Shirley y B. Smits, «A Practical Analytic Model for Daylight» (SIGGRAPH 1999), tal como lo escribe [`Sky.js`](https://github.com/mrdoob/three.js/blob/dev/examples/jsm/objects/Sky.js) de three.js (Simon Wallner, Martin Upitis y los autores de three.js): su cuenta y sus constantes (dispersión de Rayleigh y de Mie, masa de aire), pasadas a GLSL y a JavaScript sin las nubes de ese archivo. La escala de luz por hora, el suelo, el promedio según la rugosidad y la medida del sol son propios. Copia de la fuente en `vendor/three/examples/jsm/objects/Sky.js` (no se carga) | MIT (`vendor/three/LICENSE`; comprobada el 10 de diciembre de 2026 en el paquete de three 0.187.0 y en GitHub) |
| Tono neutro (`render.js`) y su copia en `cielo.js` (`neutro()` y `tonoNeutro()`, con una inversa numérica propia para la niebla) | Khronos PBR Neutral, de Khronos Group ([especificación y muestra `pbrNeutral.glsl`](https://github.com/KhronosGroup/ToneMapping/tree/main/PBR_Neutral)), tal como lo escribe `NeutralToneMapping` de three.js | Apache-2.0 (`LICENSE.md` del repositorio de Khronos, comprobada el 10 de diciembre de 2026); three.js MIT |
| Mezclador del entorno por horas (`cielo.js`) | los tamaños y niveles de `PMREMGenerator` de three.js r187; el convenio equirectangular y el giro del fondo, los del núcleo | MIT |
| Cáusticas por malla proyectada y rayo refractado contra el vaso (`causticas.js`, `optica.js`) | Evan Wallace, «WebGL Water» (2011); perfil del vaso, rampa, peldaños y rebosadero propios | MIT |
| Cáusticas de la brisa sin pasada propia (`base.js`) | la razón de áreas de «WebGL Water», calculada con el hessiano del oleaje | MIT; implementación propia |
| Agua: destello del sol, Fresnel, absorción y ondas (`optica.js`, `olas.js`, `chapuzon.js`) | GGX de Trowbridge y Reitz (1975) y Walter et al. (2007); Schlick (1994); Beer-Lambert con la absorción del agua pura de Pope y Fry (*Applied Optics*, 1997: datos publicados); ecuación de ondas con Euler semiimplícito; dispersión de ondas capilares y de gravedad; reflexión total interna; semejanza de Froude y balística de las gotas | fórmulas y datos publicados; código propio |
| Refracción de la corona del chapuzón (`chapuzon.js`) | refracción en espacio de pantalla con máscara por profundidad (Tiago Sousa, «Generic Refraction Simulation», *GPU Gems 2*, 2005) y fundido por profundidad como las «soft particles» (Tristan Lorach, NVIDIA, 2007) | técnicas publicadas, implementación propia |
| Plano de recorte oblicuo del reflejo (`reflejo.js`) | Eric Lengyel, «Oblique View Frustum Depth Projection and Clipping» (2005), como en `Reflector.js` de three.js | artículo; three.js MIT |
| Luces sin `PointLight` ni `SpotLight`: balizas, ventanales y focos LED (`GLSL_FAROLES` y `GLSL_FOCOS` de `base.js`) | la cuenta de `PointLight` y `SpotLight` de three.js (cono con penumbra, caída con corte suave, matriz de la sombra para la galleta), reescrita | MIT |
| Calima por rumbo (`GLSL_NIEBLA_PARS` de `base.js`) | interpolación de Catmull y Rom (1974) | artículo |
| Cámara por fases (`camara.js`) | Hermite con tangentes de Catmull-Rom y el limitador de Fritsch y Carlson (1980) | artículo |
| Curvas de suavizado «back» y cúbica de entrada y salida (`base.js`, `jardin.js`) | Robert Penner, [easing equations](https://robertpenner.com/easing_terms_of_use.html) (2001), reescritas | MIT y BSD de 3 cláusulas |
| Mar | ondas de Gerstner (1802), sumadas como en Tessendorf, «Simulating Ocean Water» (2001) | artículos |
| Relieve de las sierras: espolones y vaguadas (`paisaje.js`) | ruido con crestas (1 − \|2n − 1\|), el «ridged multifractal» de F. Kenton Musgrave (en Ebert et al., «Texturing and Modeling: A Procedural Approach») | técnica publicada, implementación propia |
| Corona de la palmera (`vegetacion.js`) y promedio del cielo según la rugosidad (`cielo.js`) | espiral de ángulo áureo: filotaxis de Vogel (1979) | artículo |
| Proyección triplanar de la tierra y el talud (`pbr.js`) | texturas por los tres ejes mezcladas por pesos (Ryan Geiss, «Generating Complex Procedural Terrains Using the GPU», *GPU Gems 3*, 2007); aquí, con pesos \|n\|⁴ y la normal de la cara | técnica publicada, implementación propia |
| Montón de tierra de la obra (`obra.js`) | mínimo suave polinómico de Inigo Quilez («smooth minimum», [iquilezles.org/articles/smin](https://iquilezles.org/articles/smin/), 2013) | la página no declara licencia: es una fórmula de una línea, escrita aquí (técnica publicada, implementación propia) |
| Normales planas de la teja (`paisaje.js`) | la normal de la cara con derivadas de pantalla (`dFdx`/`dFdy`) | técnica de dominio público |
| Líneas gruesas, profundidad de campo y paso de la corona | `LineSegments2`/`LineMaterial` de three.js; `DepthOfFieldEffect` y `Pass` de postprocessing | MIT; Zlib |
| Modelos del atrezo y geometría | `GLTFLoader` de three.js con el decodificador de meshoptimizer; `mergeGeometries` y `mergeVertices` (`BufferGeometryUtils`) y `RoundedBoxGeometry` de three.js | MIT |
| Carga por partes (`render.js`) | `compileAsync` de three.js (interfaz pública); `scheduler.yield()` y `HTMLImageElement.decode()` del navegador | MIT; interfaces del navegador |

## 3. Lo generado aquí

Imágenes y datos que no se han descargado: salen de código del propio repositorio (mismo uso que el resto de la web).

- `assets/3d/ruido-azul-64.png`: `tools/ruido_azul.py` (void-and-cluster, ver arriba).
- `assets/3d/hdri/soles.json`: dirección, color e irradiancia del sol de cada cielo, medidos por `tools/recursos3d.py` en los HDRI CC0.
- Respaldos de la propuesta 1 (`01-bajo-el-agua/img/agua-estatica*`): renderizados con el propio motor y montados con `01-bajo-el-agua/herramientas/respaldos.js` y `respaldos.py`.
- Respaldo de la propuesta 3 (`03-del-plano-a-tu-casa/img/respaldo-*`): la casa terminada renderizada con el propio motor.
- Pósters de la propuesta 5 (`05-tu-primer-chapuzon/img/poster-*.webp`, ocho: escritorio y móvil, a 1× y 2×, con movimiento y «quietos»): renderizados con el propio motor y la GPU (`?debug&calidad=alta&t=5&limpio&poster`, con `tools/verificacion/p5/eval/poster.js`) y pasados a WebP con `tools/verificacion/p5/herr/convertir-poster.py` (Pillow). Los «quietos» (`poster-*-quieto*`), los que ve quien pide menos movimiento, son la misma escena sin `&poster` y con movimiento reducido. Receta en «Cómo capturar cada estado» de `docs/analisis-3d/progreso-05.md`.
- `tools/recursos3d.py` (descarga y reducción de los recursos CC0) y `tools/vendor.mjs` (copia de las librerías): herramientas propias.

Las escenas 3D son **ilustrativas** («Recreación 3D ilustrativa», «Maqueta ilustrativa»): no son obras de Aquareforma.
