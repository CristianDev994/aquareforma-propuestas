# Créditos del código de la mejora 3D

Qué código de terceros usan las propuestas 1, 3 y 5 y el núcleo común (`assets/3d/nucleo3d.js`), con su licencia, y de qué técnicas publicadas sale lo que se ha programado aquí. Los cielos, texturas y modelos están en [`CREDITOS.md`](CREDITOS.md).

La web es de una empresa y la usará para que los clientes la encuentren y le escriban, así que solo se admite lo que permite ese uso: **MIT, BSD, Apache-2.0, Zlib, ISC, CC0 o dominio público**, y siempre citado. Se descartaron GSAP, EZ-Tree y el código de Shadertoy (CC BY-NC-SA por defecto, no comercial). La auditoría final se hizo el 8 de diciembre de 2026 sobre todo el cambio desde la versión entregada (`v1-entregada`): ningún hash ni fragmento de origen no comercial en el código, y las licencias de las fuentes de abajo comprobadas en su página ese mismo día.

## 1. Librerías

Están en `vendor/`, servidas desde la propia web (sin CDN), con versión fija y minificadas con `tools/vendor.mjs`. Cada una conserva su aviso de copyright en la cabecera del archivo y su licencia al lado.

| Librería | Versión | Licencia | Aviso | Para qué |
|---|---|---|---|---|
| [three.js](https://threejs.org/) | 0.187.0 | MIT | `vendor/three/LICENSE` | Motor 3D de las tres propuestas |
| Complementos de three.js (`examples/jsm`) | los de la 0.187.0 | MIT (los de three.js) | `vendor/three/LICENSE` | Se cargan `BufferGeometryUtils`, `RoundedBoxGeometry`, `Reflector`, `HDRLoader`, `GLTFLoader` y `LineSegments2` con `LineSegmentsGeometry` y `LineMaterial`. El resto de la lista de `vendor/versiones.json` está copiado pero ninguna página lo carga |
| [meshoptimizer](https://github.com/zeux/meshoptimizer), decodificador (y el simplificador, copiado pero sin usar) | el que trae three.js 0.187.0 | MIT, © 2016-2026 Arseny Kapoulkine | cabecera de `vendor/three/examples/jsm/libs/meshopt_*.module.js` | Descomprimir los modelos `.glb` de la propuesta 5 |
| [fflate](https://github.com/101arrowz/fflate) | 0.8.3 | MIT | cabecera de `vendor/three/examples/jsm/libs/fflate.module.js` | Va con los complementos; no se carga |
| [postprocessing](https://github.com/pmndrs/postprocessing) (pmndrs) | 6.39.6 | Zlib, © 2015-2026 Raoul van Rüschen | `vendor/postprocessing/LICENSE.md` | Posproceso del núcleo: SMAA, bloom, efecto de tono; profundidad de campo en la propuesta 5 |
| [N8AO](https://github.com/N8python/n8ao) | 2.1.1 | CC0 1.0 según su `LICENSE` (npm dice ISC; las dos permiten el uso comercial) | `vendor/n8ao/LICENSE` | Oclusión ambiental del núcleo |

El aviso de meshoptimizer se perdía al minificar (esbuild solo conserva los comentarios `/*! … */` y `@license`, y ese aviso era un comentario normal). Desde el 8 de diciembre, `tools/vendor.mjs` lo conserva y los dos archivos ya lo llevan.

Herramientas que no se sirven en la web: glTF Transform (MIT) para optimizar los modelos, esbuild (MIT) para minificar, Pillow (licencia HPND) y numpy (BSD) en los guiones de Python, y Playwright (Apache-2.0) para las pruebas.

## 2. Técnicas publicadas, programadas aquí

Todo lo de esta lista es código propio: se ha escrito a partir del artículo o de la descripción de la técnica, sin copiar código. Cada técnica lleva su cita junto al código. Las fórmulas de libro (Snell, Fresnel de Schlick, Beer-Lambert, ecuación de ondas, catenaria…) se nombran sin más.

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
| Cáusticas por malla proyectada y rayo refractado contra el vaso (`causticas.js`, `optica.js`) | Evan Wallace, «WebGL Water» (2011); perfil del vaso, rampa, peldaños y rebosadero propios | MIT |
| Plano de recorte oblicuo del reflejo (`reflejo.js`) | Eric Lengyel, «Oblique View Frustum Depth Projection and Clipping» (2005), como en `Reflector.js` de three.js | artículo; three.js MIT |
| Cámara por fases (`camara.js`) | Hermite con tangentes de Catmull-Rom y el limitador de Fritsch y Carlson (1980) | artículo |
| Mar | ondas de Gerstner (1802), sumadas como en Tessendorf, «Simulating Ocean Water» (2001) | artículos |
| Corona de la palmera | filotaxis de Vogel (1979) | artículo |
| Líneas gruesas y profundidad de campo | `LineSegments2`/`LineMaterial` de three.js; `DepthOfFieldEffect` de postprocessing | MIT; Zlib |
| Modelos del atrezo | `GLTFLoader` de three.js con el decodificador de meshoptimizer | MIT |

## 3. Lo generado aquí

Imágenes y datos que no se han descargado: salen de código del propio repositorio (mismo uso que el resto de la web).

- `assets/3d/ruido-azul-64.png`: `tools/ruido_azul.py` (void-and-cluster, ver arriba).
- `assets/3d/hdri/soles.json`: dirección, color e irradiancia del sol de cada cielo, medidos por `tools/recursos3d.py` en los HDRI CC0.
- Respaldos de la propuesta 1 (`01-bajo-el-agua/img/agua-estatica*`): renderizados con el propio motor y montados con `01-bajo-el-agua/herramientas/respaldos.js` y `respaldos.py`.
- Respaldo de la propuesta 3 (`03-del-plano-a-tu-casa/img/respaldo-*`): la casa terminada renderizada con el propio motor.
- Pósters de la propuesta 5 (`05-tu-primer-chapuzon/img/poster-*`): renderizados con el propio motor (`?calidad=alta&t=5&limpio`).
- `tools/recursos3d.py` (descarga y reducción de los recursos CC0) y `tools/vendor.mjs` (copia de las librerías): herramientas propias.

Las escenas 3D son **ilustrativas** («Recreación 3D ilustrativa», «Maqueta ilustrativa»): no son obras de Aquareforma.
