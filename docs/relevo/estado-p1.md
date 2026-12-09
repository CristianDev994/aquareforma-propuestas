# Relevo · Propuesta 1 · «Bajo el agua» (`01-bajo-el-agua/`)

Estado a 7 de diciembre de 2026, hacia las 20:00 UTC, para un agente que llega sin contexto. Rama `mejora-3d`.
**Actualizado el 9 de diciembre:** la revisión y la corrección han terminado (dos rondas); el resultado está al principio de §4 y lo que queda, al principio de §5.
**No toques `main`** (ni merge ni push): el usuario no ha dado el visto bueno.

Léelo junto a:

- `CLAUDE.md`;
- `docs/traspaso-3d.md` (§4, §6 · Propuesta 1 y §8);
- el diario `docs/analisis-3d/progreso-01.md`, que es la memoria completa de las 4 etapas, con decisiones,
  créditos y parámetros;
- el análisis `docs/analisis-3d/01-bajo-el-agua.md`.

Los scripts de verificación están en [`tools/verificacion/p1/`](../../tools/verificacion/p1/LEEME.md).

## 1. Resumen

- **De dónde venimos.** La v1 era un shader 2D plano, con una cáustica de ruido con licencia CC BY-NC-SA y
  el logo pixelado.
- **Qué hay ahora.** Una piscina 3D trazada por píxel con three 0.187 (en `vendor/`) y el núcleo común
  `assets/3d/nucleo3d.js`:
  - perspectiva, paredes y de 1 a 3 m de profundidad;
  - Snell, absorción por canal y Fresnel con un cielo HDRI CC0;
  - superficie simulada en la GPU: gotas, estela del puntero y chapoteo del scroll;
  - cáusticas por malla, logo por SDF a partir del SVG de la cabecera y gresite de vidrio;
  - una entrada de 2,45 s sincronizada con el H1;
  - orillas con pared seca, cenefa y menisco, y un dolly al hacerse más hondo;
  - rayos, partículas, sombras de lo que flota con máscara de legibilidad, y un final de noche con un foco
    LED en Contacto.
- **Niveles.** Hay cuatro:
  - 0: imagen fija;
  - 1: `agua.js`, con WebGL1;
  - 2 y 3: el motor 3D.

  Un gobernador recorta calidad, y si hace falta vuelve al nivel 1. En reposo se pinta a 30 fps. Los
  respaldos sin WebGL los pinta el propio motor: AVIF de 95 y 79 KB, frente al JPG de 229 KB de la v1.
- **Estado del trabajo:**
  - Las **4 etapas están terminadas**; el último commit de P1 es 68d63e8.
  - **Revisión técnica de la ronda 1: hecha.** 13 hallazgos, ninguno grave (4 medios y 9 leves; §4).
  - **Revisión visual de la ronda 1: cortada** por el límite de uso, sin conclusiones.
  - **No se ha corregido nada** de la ronda 1.
  - **La entrega no se ha hecho:** índice, capturas, `compartir.jpg`, README, antes/después y PR.

## 2. Hecho por etapa

El detalle completo está en el diario: «Estado y siguiente paso», «Hecho por etapa» y «Decisiones».

| Etapa | Qué | Commits |
|---|---|---|
| 1 · Base y óptica | Nivel 1 sin código no comercial (cáustica por jacobiano y azar lowbias32 propios); `agua3d.js` (carga diferida, relevo en el mismo `window.Agua`, respaldo); piscina trazada con sol a mediodía, sombra de los bordes, destellos y tono Neutral | 4e0c8e0, a455d91, b56ac10, effd9d6, 816e838 |
| 2 · Superficie viva | Simulación de ondas en la GPU (`sim.js`); cáusticas por malla (`causticas.js`); logo por SDF (`logo.js`); posproceso (bloom, SMAA, grano, escala dinámica con nitidez propia); estela y chapoteo; logo del móvil en agua libre; banda detrás de los datos | 7d2eb9c (instantánea del coordinador), 1583f1b, 8d4e020, 38eb103, 06d4306 |
| 3 · Entrada, orillas, sombras, rayos y partículas | Orillas y dolly; entrada sincronizada; `Agua.sombras` y máscara de legibilidad; partículas, rayos y entrada de 2,45 s | 8171663, a021c83, 2a88c09, b6d0003 (instantánea con código a medias, quitado en 6241520), 6241520, 7ae9681 |
| 4 · Niveles, respaldos, final y revisión | Gobernador completo, 30 fps en reposo y `?recortes`; respaldos con el motor y final LED; revisión completa, `info().dibujo` e impresión | b91e101, 62224ad, 902aad0 (instantánea), 6f33c12, 68d63e8 |
| Común (coordinador) | `vendor/`, importmap, núcleo `aqf3d`, ruido azul, `guardar.sh` y `captura.sh`, `ir.js` y `esperar-3d.js`, `--no-scroll` de qa-shot, README | eb82bab, e3104e7, ebab020, 6103665, 338f018, 1fc803f, 33e08ff, 4eb8d70, 29872ed, adcf8ad, 17943c2 |

## 3. Verificación hecha y lo que no se ha podido verificar

**Al cierre de la etapa 4 (68d63e8; diario, líneas 100-132):**

- **Contratos.** Comprobados uno a uno en el nivel 3 (a 1440 y 390) y en el nivel 1:
  - `window.Agua` tiene 12 métodos en el 3D (`frame`, `gota`, `ondaEn`, `logo`, `captura`, `sombras`,
    `mundo`, `redimensionar`, `reiniciarMedida`, `estela`, `ahora`, `pedirMedida`) y 10 en el nivel 1, que
    no tiene `sombras` ni `estela`.
  - Ganchos del DOM: lienzo, gota de la entrada, `.hero__flota`, `.hero__pista`, 3 filtros de refracción,
    6 `.agua-sec`, 5 `.seco[data-orillas]`, 11 `section[data-prof]`, 10 orillas SVG, profundímetro,
    mosaico y un solo `h1`.
  - SEO: `noindex`, 10 metadatos Open Graph, JSON-LD `HomeAndConstructionBusiness` y la línea de
    `propuesta-nav.js`.
  - Una sola instancia de three (`__THREE__` = 187).
- **Consola y red.** Consola limpia y ninguna petición fallida con `--shots=8`, a 1440 y 390, en todos los
  estados: por defecto, nivel 3, movimiento reducido, nivel 1, nivel 0 y `file://`.
- **Objetivos táctiles.** Ninguno baja de 24 px. Los que no llegan a 44 px son los mismos que en la v1:
  - las marcas del profundímetro (30 × 44, solo desde 1200 px);
  - las etiquetas del formulario;
  - la casilla «Es urgente» (24 × 24, dentro de su etiqueta).
- **Fotos.** En la pasada del nivel 3 a 1440 las fotos salen sin pintar: con SwiftShader la carga diferida
  no llega a tiempo. Esperando a las fotos (`eval/fotos.js`) salen las 7 bien: 5,2 s de carga y 2 s de
  decodificación.
- **Enlaces.** Los 14 internos, bien. De los 84 externos, 81 bien y 3 falsos positivos (hallazgo 11).
- **Contenido.** Igual que la v1. El `<head>` solo añade `importmap.js` y `agua3d.js`.
- **Teclado.** 40 tabulaciones en orden. Anillo de foco de 3 px #0A6E9E sobre lo claro y turquesa sobre el
  agua.
- **Impresión.** Corregidos el hueco del logo del móvil y el enlace «Saltar al contenido».
- **Contraste** (texto quitado; mediana y p90 del fondo bajo cada bloque):

  | Medición | Titular | Promesa | Entradilla | Datos |
  |---|---|---|---|---|
  | 3D, etapa 3, 1440 | 13,1 / 10,5 | 8,6 / 5,9 | 9,2 / 5,7 | 11,7 / 9,4 |
  | 3D, etapa 3, 390 | 13,0 / 11,2 | — | 10,1 / 7,5 | 7,7 / 5,3 |
  | Respaldo sin WebGL, 1440 | 11,2 / 8,7 | 11,1 / 9,2 | 11,0 / 8,8 | 11,9 / 9,9 |
  | Respaldo sin WebGL, 390 | 10,4 / 7,4 | 12,0 / 9,8 | 12,5 / 10,5 | 11,1 / 8,7 |

  Con movimiento reducido, los datos dan 10,2 / 6,6 a 1440 y 7,6 / 5,3 a 390. A 390 no consta la promesa.

**Lo que confirmó además la revisión técnica 1:**

- **LCP.** No empeora: 1124 ms frente a 1136 ms de la v1 a 390, con red lenta (150 ms y 1,6 Mbps) y la CPU
  4 veces más lenta.
- **Pausas.** 0 rAF en una zona seca y con la pestaña oculta. Arriba del todo, 5 fotogramas en 5 s con
  SwiftShader.
- **Movimiento reducido.** 0 rAF en reposo, tras un clic o un movimiento del puntero, y al hacer scroll.
- **Frente a la v1, a 1440 y 390.** Texto, atributos, enlaces, roles, `aria-hidden` y orden de tabulación
  idénticos.
- **Peso.** Unos 0,8 MB en móvil y 1,8 MB en escritorio, frente al presupuesto de 3 y 8-10 MB.

**No se ha podido verificar en la nube (no hay GPU ni dispositivos):**

- **Rendimiento:** fps con GPU real; en qué escalón se queda el gobernador en uso real (`?debug`); si se
  nota el reposo a 30 fps; los tirones al compilar los sombreadores.
- **iPhone y Safari:**
  - WebGL2 con RT de media precisión;
  - `image-set()` con `type()`;
  - `-webkit-mask` en el logo del respaldo;
  - DPR 3 limitado a 1,5.
- **En el dispositivo:** táctil real con inercia de iOS y Android; el final de noche en OLED; batería y
  temperatura.
- **Lectores de pantalla:** VoiceOver y TalkBack.
- **El aspecto juzgado por la revisión visual,** que se cortó (§4).

**Notas sueltas:**

- `texto.mjs` marca «sin anillo» en los 5 `button.mosaico__item`, igual que en la v1. Es un falso positivo:
  el anillo doble va en `::after` (`css/styles.css:625-630`). Está comprobado leyendo el CSS, no en
  captura.
- Los avisos «GPU stall due to ReadPixels» vienen de los scripts que llaman a `Agua.captura`, no de la
  página.
- «Our service is in Spanish…» es contenido de la v1, no un fallo.

## 4. Hallazgos de la ronda 1

> **9 de diciembre de 2026 · revisión y corrección terminadas** (dos rondas, el máximo que pidió el usuario).
>
> - **Ronda 1.** La revisión visual, nueva (16 hallazgos: 4 graves, 4 medios y 8 leves), y la técnica de esta sección (9: los medios 3 y 4 y los leves de abajo; el iPhone y el contexto ya estaban arreglados en el núcleo). Corrección 1 en `cb88616` y `757e590`: 23 arreglados, 3 descartados en parte y 6 pendientes. Todos los hallazgos técnicos de esta sección quedaron arreglados ahí; del 9, `powerPreference` pasa a `'default'` solo en el nivel 2, a propósito.
> - **Ronda 2.** 30 hallazgos (4 graves, 15 medios y 11 leves), entre ellos el logo en mosaico, las cáusticas de neón, los 3 s hasta ver el titular y la carrera entre el nivel 1 y el 3D en la carga. Corrección 2 en ocho commits, de `3de04b0` a `8e344e8`: 29 arreglados y uno en parte (objetivos táctiles), y 7 descartados con su motivo.
> - Tras la corrección 2 no hubo otra revisión. El detalle de cada hallazgo, de lo arreglado y de lo descartado, con cómo medirlo, está en el diario (`docs/analisis-3d/progreso-01.md`). Lo que sigue en esta sección es la ronda 1 tal como se escribió el 7 de diciembre.

> **8 de diciembre de 2026 · arreglado en el núcleo común** (`assets/3d/nucleo3d.js`). (1) Los iPhone y iPad ya no bajan al nivel 1: `detectarCalidad()` no usa los núcleos ni la memoria que da WebKit (los recorta a 4 o menos) y los deja en el nivel 2 de partida; si no llegan, baja el gobernador. Probado con `tools/verificacion/p1/pw/extra.mjs iphone` en las tres: nivel 2 con 4, 6 y 8 núcleos. (2) Al restaurar el contexto WebGL, el núcleo rehace en su sitio el PMREM de cada cielo de `cargarCielo()` y avisa a quien se apunte con `alRecuperarContexto(renderer, fn)`. Con `tools/verificacion/nucleo/contexto.mjs` (SwiftShader, 1440, `?calidad=alta`): la 1, luma 104,5 → 104,5 y con el reflejo del cielo (antes −20,5 %); la 3, imagen igual y de unos 40 avisos `INVALID_OPERATION` a 3; la 5 en tiempo real, +0,4 % (antes −13,2 %), y con el reloj fijo vuelve a pintar en 1,3 s con la misma luma (antes no repintaba en 60 s: +48,7 %). (3) La guarda de NaN e Inf del tono y del bloom mira los bits del float (`floatBitsToUint`): con D3D/ANGLE (Chrome en Windows) `isnan()` se podía optimizar y no hacía nada (aviso X3577 al compilar). En la 1, `js/agua3d/motor.js` da 4 s de gracia al gobernador tras restaurar. Quedan 4 avisos `INVALID_OPERATION` al restaurar (de la simulación y del compositor), que no cambian la imagen. Los hallazgos medios 1 y 2 están, pues, hechos.

**Revisión técnica** (sobre 68d63e8; código sin cambios desde entonces). Las líneas citadas se han
comprobado de nuevo en este relevo.

> Veredicto: «Técnicamente P1 está sana … Ningún fallo es grave, pero el 3D se rompe fuera del caso ideal:
> todos los iPhone se quedan en el nivel 1, al restaurar el contexto WebGL el agua vuelve sin el reflejo
> del cielo, un fotograma que llega tarde al scroll deja texto blanco sobre la coronación clara (1,27:1) y
> el logo del nivel 1 sigue escrito a mano aunque la documentación diga lo contrario».

Sobre las rutas de evidencia:

- Las rutas `/tmp/aqf-bloc/p01/revision/…` eran salidas de aquella sesión y **se pierden al cerrar el
  contenedor**. Se rehacen con los scripts de `tools/verificacion/p1/` (abreviados aquí sin ese prefijo).
- El informe en bruto, en JSON, está en `tools/relevo/revision-tecnica-p1-ronda1.json` (y es la última
  entrada de `docs/relevo/resultados/resultados-p1.json`). Lo esencial está aquí.

### Medios

1. **iPhone y Safari: ningún iPhone ve el 3D.**
   - **Qué pasa.** `detectarCalidad()` baja un nivel a cualquier móvil con `hardwareConcurrency` ≤ 4.
     WebKit devuelve 4 en todo equipo con menos de 8 núcleos, así que los iPhone, que tienen 6, caen al
     nivel 1. Y aun así descargan three y el núcleo.
   - **Contradice** lo que espera `progreso-01.md:497-500` (modo físico en el iPhone).
   - **Alcance.** Es del núcleo común: afecta también a P3, a P5 y a los iPad de 6 núcleos.
   - **Evidencia.**
     - Código: `assets/3d/nucleo3d.js:95` (móvil) y `:100` (`nucleos <= (movil ? 4 : 2)` → `nivel--`).
     - Simulación de iPhone: `pw/extra.mjs iphone` → `extra/iphone.json`.
       - Con 4 núcleos: `{nivel: 1, motivo: 'equipo justo (4 núcleos, ? GB)'}`, y aun así pide
         `nucleo3d.js`, `three.module`, `three.core` y `HDRLoader`.
       - Con 6 u 8 núcleos: nivel 2, modo físico y DPR 1,5.
   - **Propuesta.** No usar `hardwareConcurrency` en WebKit, o bajar solo con menos de 4 núcleos o poca
     `deviceMemory`; el gobernador ya hace el recorte fino. Probarlo en un iPhone real con `?debug`.

2. **Al restaurar el contexto WebGL se pierde el reflejo del cielo.**
   - **Qué pasa.** El PMREM vive en un RT que se pierde con el contexto y nadie lo rehace. La mitad de
     arriba de la portada queda casi negra, con vetas, hasta recargar. Además salen 2 avisos
     «WebGL: INVALID_OPERATION: delete: object does not belong to this context». Mientras el contexto
     está perdido, el respaldo funciona.
   - **Evidencia.**
     - Código: `nucleo3d.js:338` (caché `b.rt`, se genera una sola vez); `motor.js:753-760` (al restaurar
       no toca el cielo ni `u.envMap`); `motor.js:198-203`.
     - Prueba: `pw/extra.mjs contexto`. Luma media RGB antes [44.5, 122.9, 162.9], después
       [32.7, 87.9, 105.7].
     - Reproducido en este relevo con `tools/verificacion/nucleo/contexto.mjs`, que vale para las tres
       páginas (`?calidad=alta&t=7.3`, `#agua-lienzo-3d`): luma 103,3 → 81,8 (−20,8 %) y 4 avisos
       `INVALID_OPERATION`. En la 3 sale bien y en la 5 falla (sus `estado-pN.md`, §4).
   - **Propuesta.** Invalidar `b.rt` para ese renderer y volver a asignar `u.envMap`. Más sencillo: tratar
     la restauración como fallo y volver al nivel 1. Revisar lo mismo en P3 y P5 (`cargarCielo`).

3. **Un fotograma tardío en un scroll rápido deja texto blanco sobre la coronación clara.**
   - **Qué pasa.** Fuera de los vasos el 3D pinta la coronación clara (la tapa el DOM). El lienzo es
     `fixed` y va al menos un fotograma por detrás; en móvil el gobernador acepta hasta unos 40 ms.
   - **Medidas a 390 px, con 120 px de retraso,** junto a «Piscinas: las construimos…»:

     | Caso | Contraste |
     |---|---|
     | Nivel 3, con el retraso | **1,27:1** |
     | Nivel 3, al día | 14,6:1 |
     | Nivel 1, con el mismo retraso | 6,31:1 (p90 4,32) |

     En escritorio, 100 px no llegan al texto, pero la franja clara se ve.
   - **Evidencia.**
     - Código: `glsl.js:832` (`col = mix(vec3(0.74, 0.86, 0.88), col, dentro);`); `styles.css:110-111`.
     - Prueba: `pw/congelar.mjs 390 movil 120` (y `1440 100`).
     - Capturas: `congelar/comparativa-390.jpg`, `congelar/n3-1440-B-100px-tarde.jpg` y
       `qa-alta/1440-02-vs-nivel1.jpg`. En esta última, con el retraso grande de SwiftShader, «Con playa o
       solárium» queda a 1,27:1.
   - **Propuesta.** Fuera de los vasos, pintar agua honda y oscura (como el nivel 1) en vez de la coronación
     clara.

4. **El logo provisional no es fácil de cambiar en el nivel 1.**
   - **Qué pasa.** El nivel 1 sigue dibujando el logo (gota, casa y olas) escrito a mano en GLSL. El nivel 1
     es lo que se ve en todos los iPhone (hallazgo 1), en `file://`, con WebGL por software y en el último
     escalón del gobernador.
   - **Evidencia.**
     - Código: `agua.js:136-210` (`enGota` en :142, `trazosCasa` en :148, `olaLogo` en :159).
     - Dicen lo contrario: `logo.js:4-5`, `motor.js:194` y `progreso-01.md:246-247`.
     - El requisito «logo PROVISIONAL y fácil de cambiar» está en el traspaso, P1, «Lo que no se puede
       romper».
   - **Propuesta.** Que el nivel 1 lea el SVG (rasterizado con Path2D a una textura de máscara). Como
     mínimo, corregir la documentación: «cambiar el SVG y además `agua.js:136-210`».

### Leves

5. **Contraste AA en el p90.**
   - **Qué pasa.** Con el 3D al día pasan los 333 bloques en la mediana (el peor, 5,15:1). Pero 6 fallan en
     el p90:
     - a 390: «Escalera de obra» 4,49; «Bomba de calor» 4,05; «Renovación de gresite y revestimiento»
       3,87; «Si nos pides presupuesto…» 3,83;
     - a 1440: «Toca el agua» 4,24 y «Renovación de gresite…» 4,39.
   - **Causa.** `.piscinas__extras` tiene opacidad 0 en FLOTANTES (`main.js:270-278`) y `.mantenimiento`
     no está.
   - **Evidencia.** `pw/contraste.mjs` → `contraste/n3-390.json` (161 bloques) y `n3-1440.json` (172).
   - **Propuesta.** Máscara de 0,12-0,2 en `.piscinas__extras` y añadir `.mantenimiento` y `.hero__pista`;
     volver a medir.

6. **Los equipos que acaban en el nivel 1 descargan unos 800 KB (212 KB con gzip) para nada.**
   - **Qué pasa.** `precomprobar` busca «swiftshader» en `gl.RENDERER`, que siempre vale «WebKit WebGL»,
     así que nunca detecta el software. Además, `import('aqf3d')` va antes de `detectarCalidad()`.
   - **Evidencia.**
     - Código: `agua3d.js:63-71` y `:96-98`.
     - `pw/extra.mjs renderer` (RENDERER «WebKit WebGL», UNMASKED «ANGLE (… SwiftShader …)»).
     - `pw/peso.mjs … lento` → `three.module` 367,8 KB, `three.core` 386,9, `nucleo3d` 44,1 y
       `HDRLoader` 3,5.
   - **Propuesta.** Leer `UNMASKED_RENDERER_WEBGL` y decidir el nivel sin importar three (sacar
     `detectarCalidad` a un módulo sin three, o repetir aquí las comprobaciones baratas).

7. **Peso del HDRI.**
   - **Qué pasa.** En escritorio baja el de 1k: 1.435.119 bytes, unos 0,93 MB comprimido. El de 512 pesa
     380.181. El traspaso pedía 300 KB como máximo.
   - **Evidencia.** `motor.js:193` (`cal.movil ? '512' : '1k'`).
   - **Propuesta.** Usar el de 512 también en escritorio, o UltraHDR, y comprobar a ojo que el reflejo no
     cambia.

8. **No está demostrado que el gobernador vuelva al nivel 1.**
   - **Qué pasa.** Con `?calidad=alta&recortes=10`, el nivel 1 no recuperó su contexto antes del tope de
     3 s y el agua siguió en el 3D «con lo mínimo», sin errores. Con 9 escalones se ve bien.
   - **Evidencia.** `pw/bajada.mjs` → `extra/bajada10.json` `{nivel: 3, bajada: 'sin contexto'}`; tope en
     `motor.js:776-781`.
   - **Propuesta.** No cortar a los 3 s: pasar al nivel 1 cuando llegue `webglcontextrestored` (o
     reintentar) y anotarlo en `?debug`.

9. **Pantallas de 90/120 Hz.**
   - **Qué pasa.** Con scroll o interacción se pinta en cada rAF, así que el 3D va a 90-120 fps (el doble de
     GPU). Solo hay tope de 30 fps en reposo. Además, el renderer usa `powerPreference 'high-performance'`.
   - **Evidencia.** `main.js:531-538` (el tope de `:535` solo vale en reposo); `motor.js:430` (presupuesto);
     `motor.js:184`; `01-bajo-el-agua.md:196` y `:342` (pedía `'default'` en el nivel 2).
   - **Propuesta.** Tope de 60 fps cuando el intervalo medio de rAF baje de 12 ms, y `'default'` en el
     nivel 2.

10. **Impresión (ya pasaba en la v1).**
    - **Qué pasa.** `.hero__titulo` y `.hero__datos` se imprimen en blanco: blanco sobre blanco sin fondos,
      y con fondos, la promesa y la entradilla salen en negro sobre el degradado.
    - **Evidencia.** `styles.css:1194-1196` (en la v1, 1141-1143); `pw/extra.mjs print` → h1 en
      `rgb(255, 255, 255)` y `extra/print-pag-01.jpg`.
    - **Propuesta.** Añadirlos a la regla de color negro y quitar los fondos `::before` de `.hero__contenido`
      y `.hero__datos`.

11. **`tools/linkcheck.mjs` se cae.**
    - **Qué pasa.** Node 22.23.5 contra `http.server` falla con undici (`assert(!this.paused)`), porque no
      se lee el cuerpo de las respuestas. Con el arreglo `try { await r.arrayBuffer(); } catch {}` quedan 3
      falsos positivos: las raíces de Google Fonts (`preconnect`) y `https://cdn.jsdelivr.net/npm/` de
      `importmap.js`.
    - **Estado.** Arreglado en `0f3edcb`: `tools/linkcheck.mjs` ya lee el cuerpo de cada respuesta y termina
      con salida 0, con los 3 falsos positivos. `herr/linkcheck-arreglado.mjs` ya sobra.
    - **Propuesta.** Además, saltar las URL base de CDN y los `preconnect`.

12. **Créditos.**
    - **Qué pasa.** `assets/3d/CREDITOS.md:3-6` no menciona `ruido-azul-64.png`, que es propio (lo genera
      `tools/ruido_azul.py`).
    - **Lo demás está bien.** En `01-bajo-el-agua/js` no aparece nada al buscar los patrones prohibidos
      (el hash con `sin` y su constante, `shadertoy`, `by-nc`) ni los nombres del código de «WebGL
      Water» (`oldArea`, `IOR_WATER`). Las licencias de `vendor/` están.
    - **Propuesta.** Añadir una línea en `CREDITOS.md` (es un archivo compartido).

13. **`ola()` está copiada 4 veces.**
    - **Dónde.** `agua.js:91-96`, `glsl.js:60-62`, `main.js:412-417` y `particulas.js:37-40`, todas con los
      mismos coeficientes. El comentario de `main.js` solo nombra `agua.js`.
    - **Propuesta.** Que cada comentario liste las cuatro copias.

### Revisión visual (cortada a las 17:49): todo **sin confirmar**

No dejó conclusiones. Estas son medidas y lecturas suyas, que hay que repetir mirando las capturas.
Luma Rec. 709 de 0 a 255 (salvo los contrastes locales).

- **Portada** (v1 / nivel 1 / nivel 3):

  | Zona (x0, y0, x1, y1) | v1 | Nivel 1 | Nivel 3 |
  |---|---|---|---|
  | Banda de arriba (820, 110, 1360, 190) | 109 | 113 | 68 (p90 79, máx. 105) |
  | Centro (600, 300, 880, 650) | 80 | 82 | 71 |
  | Abajo (0, 800, 1440, 860) | 91 | 79 | 84 |
  | Logo (880, 180, 1360, 760) | 113 | 114 | 117 |

  Lado derecho: 92 / 93 / 66.
- **El agua honda es mucho más oscura que en la v1:**
  - Piscinas: 78 en la v1, rgb (22, 90, 125); 40 ahora, rgb (7, 47, 76), en la captura orilla-550.
  - Método: 36, rgb (3, 43, 72).
- **Contraste local de las cáusticas** (p95 − p5 de la media en 9 px; abajo a la izquierda / centro / hueco
  del logo). Se mide con `visual/py/nitidez.py` y las zonas `izq_abajo=0,820,1440,860`,
  `centro=560,250,880,520`, `hueco=700,560,900,680` y `derecha=700,120,900,600`, sobre una captura de la v1
  a 1440 y sobre `portada-defecto` y `portada-alta`:
  - v1: 73 / 54 / 37;
  - nivel 1: 62 / 66 / 59;
  - nivel 3: 39 / 51 / 50.

  El 3D tiene las cáusticas menos marcadas que la v1.
- **Prueba `&caushalo=0.1&caushondo=0.004&expo=1.55`** (nivel 3, antes → después):

  | Zona | Contraste local | Media |
  |---|---|---|
  | Abajo a la izquierda | 39 → 45 | 89 → 100 |
  | Hueco del logo | 50 → 62 | 92 → 100 |
  | Derecha | 56 → 60 | 66 → 71 |

  En Piscinas, la media pasa de 40 a 45.
- **Gresite.**
  - Foto de ejemplo: 116, rgb (58, 127, 171).
  - Gresite 3D: 74, rgb (11, 88, 122), y 72.
  - El 3D es más oscuro y de un turquesa más uniforme.
- **Orilla a `t=7.3` y `t=8.3`:** 19.974 de 187.200 px cambian más de 30, es decir, se mueve.
- **Relevo con SwiftShader:** nivel 1 hasta unos 6,3 s y 3D desde unos 15 s, con un cambio grande de
  aspecto. En una GPU real el intervalo será otro: no medido.
- **Nivel 0 frente a 3D,** banda de arriba (560, 90, 1340, 200): 83 frente a 62.
- **Lectura de sus montajes,** hecha en este relevo:
  - la banda de arriba de la portada 3D se ve oscura y algo borrosa;
  - la silueta de la gota de la entrada se lee como un velo translúcido;
  - la lente del LED parece una elipse blanca plana;
  - el respaldo del nivel 0 se ve más claro y nítido que el 3D.
- **Sin mirar.** Se capturaron zonas, orilla-750, nivel1-portada y nivel1-intro-1.2, pero nadie llegó a
  mirarlos. No se capturaron orilla-350, estela, intro390-1.2, orilla-350-t8 ni media-portada (lista
  completa en `tools/verificacion/p1/visual/estados.txt`).

## 5. Pendiente, por prioridad

> **9 de diciembre de 2026 · lo que queda tras las dos rondas.** Sustituye a la lista de abajo, que es la del 7 de diciembre (sus puntos 1 a 5 están hechos o descartados en el diario).
>
> 1. **Medir con GPU real, en un PC y en un móvil, con `?debug`:** fps, escalón del gobernador y el relevo del nivel 1 al 3D (fundido de 1,6 s tras la entrada). En el móvil, la entrada la hace a menudo el nivel 1.
> 2. **Contraste en el p90** (en la mediana pasa todo): renglones sueltos de las tarjetas de Piscinas (3,9-4,5:1) y el h3 «Hormigón proyectado», letra grande (2,4-2,8:1). Quedan 1 de 150 bloques a 1440 y 4 de 149 a 390, los mismos que en la v1.
> 3. **Detalles:** la rosa de los vientos de Zonas está pensada para 1440 (a 390 queda fuera de la primera vista); en los respaldos fijos los destellos salen como puntos claros quietos; las gotas grandes y tardías de la corona no dejan su propio anillo.
> 4. **Peticiones al coordinador** (diario), ninguna bloquea: que las herramientas de contraste no midan el texto que no se ve (respuestas cerradas y `.solo-lector`); y del núcleo, el PMREM de `cargarCielo` horneado o precompilado (~200 ms de tarea larga), fbm de octavas fijas (compila lento con D3D11), `detectarCalidad` en un módulo sin three y un solo contexto WebGL por página.
> 5. **Sin verificar:** iPhone y Safari, táctil real, pantalla OLED y lectores de pantalla («Pendiente» del diario).
> 6. **Publicada** en `main` (GitHub Pages) el 9 de diciembre, en `3ff4b8e`, tal como estaba, a petición del usuario, que pidió dedicar todo el esfuerzo a la 5. Su parte de la entrega (capturas y textos del índice, antes y después, peso) se queda sin hacer.

Para cada punto: qué, dónde y cómo comprobarlo.

1. **Rehacer la revisión visual y corregir.**
   - **Dónde.** Revisión visual completa a 1440 y 390.
   - **Cómo.** `tools/verificacion/p1/visual/lote.sh tools/verificacion/p1/visual/estados.txt` y mirar
     cada `<ancho>-eval.jpg` (montajes con `visual/py/lado.py`, medidas con `visual/py/nitidez.py` y
     `herr/lum.py`).
   - **Qué decidir:**
     - si el 3D se lee peor que la v1 en lo claro y en las cáusticas (la v1 tenía más contraste local;
       prueba `caushalo`/`caushondo`/`expo`);
     - la banda oscura de arriba de la portada;
     - el salto de aspecto en el relevo del nivel 1 al 3D;
     - el gresite oscuro;
     - la lente del LED.
2. **Los 4 hallazgos medios** (§4, del 1 al 4).

   | Hallazgo | Dónde | Cómo comprobarlo |
   |---|---|---|
   | 1 · iPhone · **hecho el 8 de diciembre** | `nucleo3d.js:95-100` (compartido) | `pw/extra.mjs iphone`: nivel 2 con 4 núcleos y un UA de iOS |
   | 2 · Contexto · **hecho el 8 de diciembre** (quedan 4 avisos) | `nucleo3d.js:338` y `motor.js:747-760` | `pw/extra.mjs contexto`: luma después ≈ antes y sin avisos `INVALID_OPERATION` |
   | 3 · Fotograma tardío | `glsl.js:832` | `pw/congelar.mjs 390 movil 120` y `1440 100`: ≥ 4,5:1 junto al título |
   | 4 · Logo del nivel 1 | `agua.js:136-210` (y los documentos citados) | Cambiar el SVG de la cabecera en una copia y mirar `?nivel=1&t=7.3`; si no se hace, corregir los documentos |

   Lo que toque el núcleo (`assets/3d/`) es compartido con P3 y P5: pídeselo al coordinador o avisa en su
   diario.
3. **Los leves** (§4, del 5 al 13).

   | Hallazgo | Dónde | Cómo comprobarlo |
   |---|---|---|
   | 5 · Contraste p90 | `main.js:270-278` | `pw/contraste.mjs` en `n3-390` y `n3-1440`: 0 fallos en el p90 |
   | 6 · Descarga para nada | `agua3d.js:60-100` | `pw/extra.mjs renderer` y `pw/peso.mjs "${U}?limpio" 390 movil lento`: sin `three.*` si acaba en el nivel 1 |
   | 7 · HDRI | `motor.js:193` | `pw/peso.mjs` a 1440, y el reflejo a ojo |
   | 8 · Vuelta al nivel 1 | `motor.js:765-790` | `pw/bajada.mjs`: `bajada` distinta de `'sin contexto'` y `#agua-lienzo` visible |
   | 9 · 90/120 Hz | `main.js:531-538` y `motor.js:184` | Solo en un dispositivo real de 120 Hz con `?debug` (en la nube el rAF va a 60) |
   | 10 · Impresión | `styles.css:1193-1198` | `pw/extra.mjs print` y `herr/imprimir-teclado.mjs` (PDF): h1 negro |
   | 12 · Créditos | `assets/3d/CREDITOS.md` (compartido) | Leerlo |
   | 13 · `ola()` | los 4 comentarios | Leerlos |

4. **Abierto de etapas anteriores** (decisiones conscientes o detalles; diario, líneas 507-514):
   - las motas casi no se ven en una captura fija (`VERT_PARTICULA`, tamaño 0,3);
   - la corona de la entrada queda medio tapada por el titular;
   - estrellas oscuras de 3-6 px en las cáusticas de una gota muy fuerte;
   - `ondaEn` no sigue a la estela ni al chapoteo;
   - en móvil, los anillos de más de 1 s apenas se ven en una captura fija.
5. **Sin hacer del plan del traspaso:**
   - prioridad 3: el chapuzón del final de Contacto (solo está el LED), el plano bajo el agua con la
     ventana de Snell, y Lenis, profundidad de campo y audio (opcionales);
   - el HDRI de 300 KB o menos (hallazgo 7) y `powerPreference 'default'` en el nivel 2 (hallazgo 9);
   - el traspaso pide objetivos táctiles de 44 px o más: quedan los de la v1 (§3).
6. **Entrega (tarea 5, del coordinador):**
   - `assets/capturas/01-escritorio.jpg` y `01-movil.jpg`;
   - `assets/compartir.jpg`;
   - el texto del índice y el README;
   - el antes/después;
   - el PR, con `gh api` (paso 10 de `docs/relevo/estado-entrega.md`; en la nube no va `gh pr`).

   Recetas en §7.
7. **Para el usuario, en su PC y su móvil:** todo lo de «No se ha podido verificar» (§3), con `?debug`.

## 6. Peticiones al coordinador que siguen abiertas

- **`tools/linkcheck.mjs`.** Ya no se cae (arreglo de undici en `0f3edcb`, hallazgo 11); faltaría saltar los
  `preconnect` y la base de jsDelivr.
- **Capturas del índice y `compartir.jpg` con el motor nuevo.** Recetas:
  - portada: `?calidad=alta&t=7.3&limpio` con `esperar-3d.js`;
  - toque con corona: `&gota=0.16,0.75,0.42,1.1`;
  - noche: `&ir=17440` con `ir.js`.
- **`@media print` en `assets/propuesta-nav.js`.** El selector sale en todas las hojas al imprimir; su
  botón mide 40 px de alto.
- **Pasar a `tools/` las herramientas de respaldos** `01-bajo-el-agua/herramientas/respaldos.js` y `.py`.
  Opcional: valen para cualquier motor que sepa pintar sin texto.
- **Medir con GPU real y probar en iPhone.** Es para el usuario; va en el PR.
- **Cambios en archivos compartidos que piden los hallazgos:**
  - `nucleo3d.js` (hallazgos 1, 2 y quizá 6);
  - `assets/3d/CREDITOS.md` (hallazgo 12).
- **Cerradas:** `ir.js` y `esperar-3d.js` (33e08ff) y `--no-scroll` (adcf8ad).

## 7. Cómo capturar cada estado

**Base.** Todo se captura desde la raíz del repo, en cola con el cerrojo de Chrome:

```bash
cd /home/user/aquareforma-propuestas
U=http://127.0.0.1:8000/01-bajo-el-agua/
tools/nube/captura.sh "${U}?calidad=alta&t=7.3&limpio" /tmp/aqf-bloc/p01/portada --widths=1440,390 --no-scroll --wait=1500 --eval-file=tools/nube/esperar-3d.js
```

- Sin `?calidad=alta`, SwiftShader se queda en el nivel 1, con el motivo «WebGL por software».
- Con `--no-scroll` la buena es `<ancho>-eval.jpg`.
- Para bajar a una sección: `&ir=<id>:<desplazamiento>` con `--eval-file=tools/nube/ir.js --wait=3000`.
  Los id que sirven son `piscinas`, `titulo-piscinas`, `obras`, `metodo`, `zonas`, `titulo-plan`,
  `contacto`, etc.

**Estados.** Las URL se añaden a `$U`. Las que empiezan por `&` van detrás de `?calidad=alta&t=7.3&limpio`.

| Estado | URL | Opciones |
|---|---|---|
| Portada, nivel 3 | `?calidad=alta&t=7.3&limpio` | `--no-scroll --wait=1500 --eval-file=tools/nube/esperar-3d.js` |
| Portada por defecto (nivel 1 en la nube) | `?t=7.3&limpio` | ídem |
| Nivel 2 | `?calidad=media&t=7.3&limpio` | ídem |
| Entrada congelada | `?calidad=alta&intro=1.05&limpio` (0,6 · 0,95 · 1,05 · 1,2 · 1,5 · 2,0 · 2,45) | ídem |
| Toque con corona | `?calidad=alta&t=7.3&limpio&gota=0.16,0.75,0.42,1.1` | ídem |
| Gota de edad fija | `&gota=<edad>,<x>,<y>[,<fuerza>]` (x e y en fracción de la ventana, o en px si pasan de 1; varias con `;`) | ídem |
| Estela del puntero | `&estela=0.15,0.3,0.75,0.75,0.45,0.6` (edad, x0, y0, x1, y1, duración) | ídem |
| Chapoteo | `&ir=titulo-plan:-120&chapoteo=0.3,0.9` (edad, fuerza) | `--wait=3000 --eval-file=tools/nube/ir.js` |
| Paso por una orilla | `?calidad=alta&t=7.3&limpio&ir=titulo-piscinas:-550` (y −950, −750, −350) | ídem |
| Vaso hondo con rayos | `&ir=metodo:-300` · `&ir=piscinas:-150` | ídem |
| Final de noche | `&ir=17440` a 1440 · `&ir=25417` a 390 · `&ir=99999` (el final) | ídem |
| Movimiento reducido | `?calidad=alta&limpio` | `--reduced-motion --eval-file=tools/nube/esperar-3d.js` |
| Nivel 1 / sin WebGL | `?nivel=1&t=7.3&limpio` / `?nivel=0&limpio` | `--eval-file=tools/nube/esperar-3d.js` |
| `file://` | `file:///home/user/aquareforma-propuestas/01-bajo-el-agua/index.html?t=7.3&limpio` | se queda en el nivel 1 |
| Relevo nivel 1 → 3D | `?calidad=alta&limpio` | `--no-scroll --wait=300 --frames=20 --frame-interval=700` |
| Escalones del gobernador | `&recortes=n` (0-10; 99 = nivel 1) | `--eval-file=tools/verificacion/p1/eval/gob.js` |
| Coste de un fotograma | cualquiera | `--eval-file=tools/verificacion/p1/eval/coste.js` (`Agua._nivel3.info().dibujo`) |

**Cronología de la entrada** (`main.js:378-389`):

| Instante | Qué pasa |
|---|---|
| 0,3 s | cae la gota |
| 0,9 s | toca el agua |
| 1,55 s | se enciende el sol |
| 2,16 s | ha emergido el H1 |
| 2,45 s | acaba la entrada |

`?t=` congela el tiempo del agua (con `?congelar` usa `T_FIJO` = 7,3). `?intro=` congela la entrada y el
agua.

**Parámetros y dónde se leen** (comprobado con grep):

| Grupo | Parámetros | Dónde |
|---|---|---|
| Tiempo y entrada | `t` | `agua.js:26/404`, `main.js:384`, `nucleo3d.js:65` |
| | `congelar` | `agua.js:405`, `main.js:389`, `nucleo3d.js:65` |
| | `intro` | `main.js:385`, `agua.js:405`, `motor.js:133` |
| Nivel y depuración | `calidad` | `agua.js:26`, `agua3d.js:50`, `nucleo3d.js:67` |
| | `nivel` | `agua.js:26/30`, `agua3d.js:53`, `nucleo3d.js:67` |
| | `debug` | `agua3d.js:24`, `nucleo3d.js:66` |
| Solo en el 3D | `gota`, `estela`, `chapoteo` (`listaUrl`) | `motor.js:417-419`; en el nivel 1, `eval/gotas.js` con `Agua.gota(x, y, fuerza, t0)` |
| Aspecto y efectos | `expo` | `motor.js:63` |
| | `tono` | `motor.js:64` |
| | `vista` | `motor.js:67` |
| | `rayos` | `motor.js:70` |
| | `poster` | `motor.js:74` |
| | `particulas` | `motor.js:75` |
| | `grano` | `motor.js:76` |
| | `escala` | `motor.js:77` |
| | `simvista` | `motor.js:78` |
| | `recortes` | `motor.js:81` |
| | `caushondo`, `caushalo` | `motor.js:84` |
| | `borde` | `motor.js:87` |
| | `dolly` | `motor.js:90` |
| | `noche` | `motor.js:95` |
| | `led` | `motor.js:96` |
| | `analitico` | `motor.js:190` |
| | `disp` | `motor.js:191` |
| | `vercaus` | `motor.js:205` |
| Simulación | `simgota`, `simestela`, `simlinea`, `simamort`, `simvisc`, `simvel` | `motor.js:241` |
| Respaldos | `rprof`, `rfondo`, `rt` | `herramientas/respaldos.js:27-29` |
| Herramientas | `limpio` | `assets/propuesta-nav.js:15` |
| | `ir` | `tools/nube/ir.js:16` |
| | `pie` | solo en `eval/pie.js` y `eval/coste.js` |
| | `salto` | solo en `visual/evals/desfase.js` |

`rlogo` no existe.

**Rehacer los respaldos** (comando del diario, línea 423):

```bash
tools/nube/captura.sh "${U}?calidad=alta&t=7.3&poster&limpio&rprof=0.42&rfondo=0.6" /tmp/aqf-bloc/r-h --widths=1600 --height=1000 --dpr=2 --no-scroll --wait=1500 --eval-file=01-bajo-el-agua/herramientas/respaldos.js
python3 01-bajo-el-agua/herramientas/respaldos.py /tmp/aqf-bloc/r-h/report.json /tmp/aqf-bloc/r-h/png --nombre=agua-estatica --destino=01-bajo-el-agua/img
```

El vertical sale con `--widths=390 --dpr=3` y `--ancho=780 --nombre=agua-estatica-movil`.

**Servidores:**

- 8000, el repo: `cd /home/user/aquareforma-propuestas && nohup python3 -m http.server 8000 --bind 127.0.0.1 >/dev/null 2>&1 &`
- 8001, la v1:
  `git fetch origin tag v1-entregada; git worktree add --detach /tmp/aqf-antes v1-entregada; cd /tmp/aqf-antes && nohup python3 -m http.server 8001 --bind 127.0.0.1 >/dev/null 2>&1 &`

## 8. Coste y peso por nivel

Medido al final de la etapa 4 con `Agua._nivel3.info()` en la portada (`?t=7.3`). Las llamadas de dibujo
y los triángulos no dependen de la GPU.

| Por fotograma | Nivel 0 | Nivel 1 | 2 y 3 en móvil | 2 en escritorio | 3 en escritorio |
|---|---|---|---|---|---|
| Llamadas de dibujo | 0 | 1 | 20 | 20 | 25 |
| Triángulos | 0 | 1 | 51 182 | 100 818 | 612 687 |
| Simulación (2 RT RGBA16F) | — | — | 82 × 202 (0,26 MB) | 291 × 226 (1,05 MB) | 291 × 226 (1,05 MB) |
| Cáusticas (malla → RT) | — | por píxel | 118 × 217 → 384 × 688, 1 pasada (2,8 MB) | 241 × 208 → 832 × 704, 1 pasada (6,3 MB) | 344 × 298 → 1104 × 944, 3 pasadas (11,1 MB) |
| Muestras de los rayos | — | — | 6 | 8 | 12 |
| Partículas | — | — | 310 | 720 | 720 |
| Posproceso | — | — | bloom y tono | bloom y tono | bloom, tono y SMAA |
| Descarga propia, gzip | AVIF de 79-95 KB | 0 | ≈ 395 KB y cielo de 0,38 MB | ≈ 395 KB y cielo de 1,44 MB | ídem |

**Peso común, gzip:**

| Archivo | KB |
|---|---|
| HTML | 18,0 |
| CSS | 16,1 |
| `main.js` | 16,8 |
| `agua.js` | 10,5 |
| `agua3d.js` | 2,3 |
| `importmap.js` | 1,4 |
| `propuesta-nav.js` | 2,0 |

**Lo que baja el 3D después de `load`, gzip:**

| Pieza | KB |
|---|---|
| three | 192,5 |
| postprocessing | 113,1 |
| núcleo | 16,3 |
| HDRLoader | 1,5 |
| motor (6 archivos) | 55,2 |
| ruido azul | 16,1 |

El motor se reparte así: `motor` 18,9, `glsl` 18,7, `sim` 5,6, `logo` 4,1, `partículas` 4,1 y `cáusticas`
3,8. En total, unos 1,8 MB en escritorio y 0,8 MB en móvil, frente al tope de 8-10 MB y 3 MB.

**Avisos de rendimiento:**

- SwiftShader tarda 1-3 s por fotograma, así que en la nube no se juzgan los fps.
- Los rayos son lo más caro: si el PC no llega, bájalos a 8 en el nivel 3 (`RAYOS` en `motor.js`).
- Las pantallas de 90/120 Hz pintan sin tope (hallazgo 9).
- El HDRI de 1k pesa demasiado (hallazgo 7).
- Hoy el iPhone se queda en el nivel 1 (hallazgo 1).
- El reposo a 30 fps solo funciona sin `?t`, `?intro` ni `?congelar`.

## 9. Archivos clave y trampas

**Archivos de `01-bajo-el-agua/`:**

| Archivo | Líneas | Qué es |
|---|---|---|
| `index.html` | 1136 | |
| `css/styles.css` | 1199 | `.agua` fijo en 110-115; respaldo con `image-set` desde 121; impresión en 1193-1198 |
| `js/main.js` | 1174 | FLOTANTES en 270-278; constantes en 378-396; `ola` en 412-417; bucle en 525-540 |
| `js/agua.js` | 615 | Nivel 1. `ola` en 91-96; logo a mano en 136-210; `?nivel=0` → `sin-webgl` en 30 |
| `js/agua3d.js` | 107 | Cargador clásico: `precomprobar` en 60-72, `arrancar` en 94-100 |
| `js/agua3d/motor.js` | 948 | Parámetros en 49-96; renderer en 184; cielo en 193-203; `listaUrl` en 417; gobernador en 422-432; contexto en 747-760; `bajarANivel1` en 765-790 |
| `js/agua3d/glsl.js` | 1021 | `ola` en 60-62; coronación en 832 |
| `js/agua3d/sim.js` | 289 | |
| `js/agua3d/causticas.js` | 162 | |
| `js/agua3d/logo.js` | 196 | |
| `js/agua3d/particulas.js` | 171 | |
| `herramientas/respaldos.js` / `.py` | | |
| `img/agua-estatica{,-movil}.{avif,webp,jpg}` | | |

**Compartidos** (no los cambies sin el coordinador): `assets/3d/nucleo3d.js`, `assets/3d/importmap.js`,
`assets/3d/CREDITOS.md`, `vendor/` y `tools/`.

**Trampas:**

- **El objeto `Agua`.** Nunca reasignes `window.Agua`: el 3D sustituye los métodos del mismo objeto. Un
  script que envuelva `Agua.frame` antes de que llegue el 3D pierde la cuenta.
- **SwiftShader y el nivel.** Sin GPU, por defecto sale el nivel 1: usa `?calidad=alta`.
- **Parámetros que solo lee el 3D.** `gota`, `estela` y `chapoteo` no hacen nada en el nivel 1.
- **`?chapoteo=` con `?ir=`.** Salpica en todas las orillas, porque `?ir=` baja después del primer
  fotograma.
- **Esperas.** Las fotos diferidas no se pintan a tiempo con SwiftShader (usa `eval/fotos.js` o
  `qa/n3b.sh`). Para las transiciones CSS, `--wait=3000`. Con `--no-scroll`, mira `<ancho>-eval.jpg`.
- **Partículas.** El cuadrado de cada partícula se construye en píxeles CSS y se ve «por detrás»: sin
  `DoubleSide` (`particulas.js:81`) se descarta y no sale nada. Es el fallo que arregló 6241520.
- **Instantáneas del coordinador.** Pueden llevar código a medias (b6d0003, arreglado en 6241520). Revisa
  `git log` antes de fiarte.
- **Detalles del motor:**
  - `renderer.info.autoReset = false` (las cuentas se ponen a cero al empezar cada fotograma);
  - el PMREM de r187 es un cubo con mipmaps;
  - `Agua.ahora` da la vuelta cada hora;
  - `ola()` está copiada 4 veces (hallazgo 13).
- **Privacidad.** No copies en documentos ni commits el correo de contacto que muestra la página.
- **`/tmp/aqf-bloc`.** No existe en un contenedor nuevo: los scripts lo crean y lo que hay dentro se pierde
  al cerrar.
- **Otros agentes.** Trabajan a la vez en la misma copia: guarda con
  `tools/nube/guardar.sh "mensaje" <rutas>` (solo tus rutas, con cerrojo) y no hagas `git add -A` del repo
  entero.
