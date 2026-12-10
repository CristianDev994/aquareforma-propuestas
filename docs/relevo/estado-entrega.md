# Estado de la entrega de la mejora 3D (tarea 5)

Este documento es para quien haga la entrega sin contexto: un agente del flujo `tools/relevo/entrega.js` o una persona a mano. La entrega comprende las capturas de antes y después, el peso, las licencias y los créditos, el índice, la imagen para compartir, el README y el PR. Antes de empezar, lee `docs/relevo-3d.md` (el punto de entrada del relevo) y `tools/relevo/LEEME.md`, que explica la preparación (rama, servidores 8000 y 8001, carpeta `/tmp/aqf-bloc`, firma de los commits) y cómo se lanzan los flujos.

**Comprobado el 7 de diciembre de 2026** sobre `0c49d99` (rama `mejora-3d`), con git, contra `v1-entregada` (`5332020`, la versión que se envió a Diego). Hay 84 commits y 402 archivos cambiados desde la v1, la mayoría en `vendor/`, `assets/3d/` y las carpetas 01, 03 y 05. **La tabla del apartado 1 está al día a 10 de diciembre de 2026**, con la rama en `0f03039` (172 commits y 560 archivos cambiados desde la v1).

Al terminar cada punto, cambia su estado en la tabla del apartado 1 y guarda este archivo con `tools/nube/guardar.sh`. Así, si la sesión se corta, quien siga sabe dónde estás.

## 1. Lista de comprobación

> **Panel privado de Diego (10 de diciembre de 2026).** El usuario pidió que Diego tenga guardados todos sus presupuestos y «un panel que solo él pueda ver», lo más seguro posible, creativo y cómodo, fácil en el móvil y en el ordenador y sin tecnicismos. En la rama `claude/brave-brown-8mrciw`, **sin publicar en `main`** (hace falta el visto bueno del usuario):
>
> - **Hecho** (`433596b` y el commit de esta nota): la herramienta de presupuestos es ahora su panel. Se entra con un PIN de 6 cifras o con la huella o la cara (WebAuthn con PRF, donde el aparato lo permite), y con una llave de emergencia de 28 letras y números si olvida el PIN; todo se guarda cifrado en el aparato (AES-GCM de 256 bits con una llave al azar de 128 bits; el PIN la envuelve con PBKDF2-SHA256 de 600 000 vueltas; tras 5 fallos seguidos hay que esperar, de 30 s a 15 min, y tras 10 el PIN deja de valer). Dentro: inicio con «Para hoy» (a quién llamar, qué caduca, qué obra empieza, qué borrador está a medias, con botones de llamar y WhatsApp), cifras del mes, presupuestos por estado, clientes con todo lo suyo, seguimiento de cada presupuesto (enviado, aceptado, rechazado), copia cifrada en un archivo y la copia en la nube, opcional y de conocimiento cero (`servidor/`: un Worker de Cloudflare con un Durable Object de SQLite que solo recibe datos cifrados; otro aparato se conecta con un código de 16 o con un QR). En el ordenador, el inicio va a dos columnas y la lista de presupuestos, en filas; en la tableta, la barra va abajo hasta 1023 px. Documentado en `presupuestos/LEEME.md` (uso, protección y límites honrados), `servidor/LEEME.md` (despliegue y API) y el §13 de `docs/contexto.md`; capturas del índice rehechas con datos de ejemplo y la tarjeta del índice al día.
> - **Comprobado:** las pruebas de `tools/verificacion/presupuestos/` (ver su `LEEME.md`): sin nube a 390 y a 1440 px, 26 bien cada una; con el servidor local, 26 bien; huella, 12 bien; cabecera de 320 a 1920 px, bien; sin errores de consola ni peticiones fallidas. `qa-shot` a 1440, 390 y 390 con movimiento reducido: sin incidencias. Miradas las vistas a 360, 390, 820, 1024, 1280 y 1440 px.
> - **Encontrado y corregido en las pruebas:** la sincronización se quedaba parada para siempre tras abrir el panel sin cobertura; al abrir asomaba la cabecera sobre la puerta y al cerrar quedaba un instante lo descifrado; un aviso decía «null»; en las pantallas táctiles los avisos no se iban; en una tableta en vertical «Cerrar» se salía de la pantalla; el inicio seguía diciendo «Activa la copia» después de activarla; recuperar una copia vieja pisaba los datos de la empresa más nuevos.
> - **Pendiente:** el visto bueno para publicar en `main`. Para la nube, el usuario despliega `servidor/` con su cuenta de Cloudflare (pasos en `servidor/LEEME.md`: el código de alta va con `wrangler secret put`, nunca en el repositorio), pone la dirección en `presupuestos/js/config.js`, publica y manda a Diego el enlace de activación. Hasta entonces el panel funciona igual en cada aparato y la nube dice «Todavía no está activada en esta web».

> **Herramienta de presupuestos y cuestionario del 6 de diciembre (10 de diciembre de 2026).** El usuario pidió publicar la ronda 6 de la 5 (hecho: `fa2fb37` en `main`), adaptar la web al cuestionario nuevo de Diego y hacerle un sistema para sus presupuestos (lo pidió por WhatsApp el 7 de diciembre: «con el logo y datos específicos»). En la rama `claude/brave-brown-8mrciw`, **sin publicar en `main`** (hace falta el visto bueno del usuario):
>
> - **Contexto** (`1651eec`): los dos cuestionarios y el WhatsApp en `docs/contexto.md`, con la tabla de conflictos (§12) y los requisitos de la herramienta (§13).
> - **Herramienta de presupuestos** (`93627a3`): `presupuestos/` (ver su `LEEME.md`), con pdf-lib 1.17.1 (MIT) en `vendor/pdf-lib/`, y su tarjeta en el índice. Hace presupuestos, no facturas: las facturas de los autónomos tendrán que salir de un programa que cumpla Verifactu desde el 1 de julio de 2027 (calendario aprobado). Probada de punta a punta (móvil y escritorio, PDF, copia de seguridad, sin red, teclado) y con `qa-shot` a 1440, 390 y movimiento reducido: sin errores.
> - **La 5 y el índice** (`b8e6c39`): solo precios «desde», la llamada como botón principal, presupuesto «gratis si hacemos la obra» (sin «sin compromiso»), respuesta «en unas horas», tarjeta, paso 2 con el diseño o los planos en 3D, formación y medios propios; en el índice, lo pendiente de Diego al día. QA de la 5 a 1440 y 390 y 390 con movimiento reducido: sin incidencias.
> - **Las propuestas 1 a 4** (`14f168e`): las mismas correcciones de honestidad (presupuesto «gratis si hacemos la obra», sin «sin compromiso», respuesta «en unas horas», tarjeta, «Pide tu presupuesto», el diseño o los planos en 3D en el paso 2, tono serio), sin cambiar su diseño ni el orden de sus botones, con el inglés de la 4. QA a 1440 y 390 y 390 con movimiento reducido: sin incidencias.
> - **Después** (`6741ade`, `f43d5cf` y el commit de esta nota): las capturas de la 5 en el índice, al día (salían con el botón «Llamar» blanco y «gratis» suelto en la promesa); en la herramienta, un aviso en la lista para guardar una copia de seguridad cuando hay cambios sin copia (nunca guardada o de hace un mes), probado de punta a punta, y en su `LEEME.md` qué pasa con los datos al cambiar de dominio; en el índice, una línea sobre ese aviso. QA de la herramienta y del índice a 1440 y 390: sin incidencias.
> - **Pendiente:** el visto bueno del usuario para publicar en `main`; la versión en neerlandés (de la propuesta que elija Diego; la revisa un nativo antes de publicarla); el vídeo de fondo de la portada (cuando Diego lo mande); en las propuestas 1 a 4, la llamada como botón principal y los precios «desde» cuando Diego elija.

> **Ronda 6 de la 5 (10 de diciembre de 2026).** Después de publicar la 5 en `main` (`0ad1d53`), el usuario pidió seguir mejorándola («máximo rendimiento y sin ningún bug visual»). Se hizo en la nube, sin GPU, en la rama `claude/brave-brown-8mrciw`, que sale de `mejora-3d` con `main` fusionada: `db17070`, `cd12e27`, una segunda tanda (`f37edd7`: póster de escritorio de 1890 × 900 y grúa que arranca en su recorte, sombrilla que ya no cambia de color al llegar su textura), una tercera (`5a7da3f`: la portada vertical con la barra del navegador a la vista, la grúa y el lanzamiento del flotador en vertical, el póster de tableta, la portada de los teléfonos bajos, donde el rótulo pisaba la promesa, y la cabecera que se quedaba escondida arriba) y el diario («Ronda 6 de corrección» en `docs/analisis-3d/progreso-05.md`; resumen en `docs/relevo/estado-p5.md`). **Publicada en `main` el 10 de diciembre (`fa2fb37`), a petición del usuario («Publica»)**: la carpeta de la 5 tal como estaba en la rama en `af34aeb` (con sus pósters nuevos: el de escritorio, de 1890 × 900 a 1× y 1,5×, sustituye a los de 1440 × 900 y 2×, y los de tableta, `poster-tableta*.webp`, son nuevos), el cambio del núcleo común que necesita (`assets/3d/nucleo3d.js`: el bloom se apaga y se enciende sin recompilar) y la captura del índice del móvil rehecha con la ronda 6 (`af34aeb`; la de escritorio no cambia). Antes de empujar se pasó el QA a una copia de `main` con esos archivos: 1440 y 390, 390 con movimiento reducido y el índice, sin incidencias. La documentación y las herramientas siguen solo en la rama. El resto de esta lista no cambia.

> **Dónde se queda (10 de diciembre de 2026, hacia las 02:15).** Parado a petición del usuario, que tenía que apagar el ordenador; se retoma solo cuando él lo diga (no queda ningún despertador). Justo antes, también a petición suya («Publica lo que tengamos por ahora»), se publicó en `main` (`0ad1d53`) la 5 tal como está en la rama, con su tarjeta del índice, sus dos capturas, la imagen para compartir, la fila del README y los créditos de código; la web publicada se comprobó (200 y sin errores de consola). Lo que queda en la rama y no en `main` son las composiciones de antes y después, los documentos y las herramientas, que irán en el PR.
>
> - **Hecho:** lo que cuenta el párrafo siguiente (licencias y créditos, composiciones de antes y después, capturas del índice e imagen para compartir, tarjeta del índice y fila del README, peso, diario general y relevo) y el borrador del PR (título y cuerpo, fuera del repositorio, en `relevo-3d-local/entrega/`).
> - **Falta:** la revisión final de la entrega (QA técnica de la 5 y del índice, y verificación adversarial del cuerpo del PR), que se paró recién empezada y sin resultados; la corrección de lo que encuentre; y abrir el PR de `mejora-3d` a `main`, **sin fusionarlo**.
> - **Para seguir:** levantar los servidores 8000 y 8001 y relanzar el flujo de la entrega desde la revisión final. Su guion y los resultados de las cuatro partes ya hechas (capturas, índice y compartir; peso, licencias y créditos; índice, README y documentos; cuerpo del PR) están en `relevo-3d-local/` (`entrega-p5.js` y `entrega/resultados-parciales.json`): en la misma sesión basta reanudarlo; en otra, con un guion de continuación que reciba esos resultados. Después, revisar el cuerpo del PR y la privacidad, crear el PR y no fusionarlo.

> **Dónde queda la entrega (10 de diciembre de 2026).** La propuesta 5 terminó sus cinco rondas de revisión y corrección (la última, guardada en `7ceeab9`) y su entrega está hecha y empujada a `mejora-3d`: licencias y créditos (`d02f49d`), composiciones de antes y después con su índice (`docs/capturas-mejora-3d/`, `8ce6d0d`), capturas del índice e imagen para compartir (`2145891`), tarjeta del índice y fila del README (`0f03039`), peso medido (para el cuerpo del PR), diario general (`docs/traspaso-3d.md` §10) y este relevo al día. **Solo falta el PR** de `mejora-3d` a `main` (paso 10), que está a punto de abrirse y **no se fusiona** sin el visto bueno del usuario: al fusionar, GitHub Pages publica `main` y Diego lo verá. `main` sigue en `d85de87`. La 1 y la 3 se publicaron el 9 de diciembre tal como estaban, por decisión del usuario, y su parte de la entrega no se hace. Los pasos del apartado 2 están escritos para la nube y para las tres propuestas: ahora valen solo para la 5 y lo común. Las tres notas siguientes son del 9 de diciembre y quedan como historia.

> **Retomado el 9 de diciembre de 2026 a las 09:37,** a petición del usuario, como dice el punto «Para seguir» de abajo: flujo nuevo de la 5 con `desde: 4`, `rondas: 5`, las dos revisiones de la ronda 1 en `previas` y la consigna en `notaRondas` desde la 1. Los argumentos, con las rutas de este PC, van dentro de un envoltorio que llama a `mejora-propuesta.js` con `workflow()` (está en `relevo-3d-local/`, fuera del repositorio), para no pegar a mano los 64 kB de las revisiones.

> **Dónde se queda (9 de diciembre de 2026, hacia las 02:30).** Parado a petición del usuario, que tenía que apagar el ordenador; se retoma solo cuando él lo diga (no queda ningún despertador). La 1, la 3 y la 5 están publicadas en `main` (`3ff4b8e` y `d85de87`) y la rama no tiene nada sin guardar.
>
> - **La 5:** ronda 1 revisada (técnica: 11 hallazgos, 1 grave y 5 medios; visual: 22, 5 graves y 13 medios), con los resultados en `tools/relevo/revision-tecnica-p5-ronda1.json` y `tools/relevo/revision-visual-p5-ronda1.json`. La corrección 1 se cortó recién empezada: lo que dejó (flotador de gajos, olas y paisaje, sin probar) está en `docs/relevo/p5-sin-guardar-al-parar.patch`, fuera de la rama.
> - **Para seguir:** levantar los servidores 8000 (la rama) y 8001 (la v1, `v1-entregada`) y lanzar de nuevo el flujo de la 5 con `desde: 4`, `rondas: 5`, `previas: { visual, tecnica }` (esos dos JSON, que sustituyen a las revisiones de la ronda 1) y `notaRondas` desde la 1 con la consigna del usuario (lo más espectacular posible y con el mejor rendimiento posible, también los leves), de modo que la corrección 1 ya la lleve. El flujo para cuando una revisión ya no encuentra graves ni medios; entonces toca la entrega de la 5 y el PR, sin fusionarlo.
> - **Pendiente de respuesta del usuario:** si cada mejora de la 5 se publica al terminar su ronda o solo al final. Hasta que conteste, nada más va a `main`.
> - Los argumentos exactos del lanzamiento, con las rutas de este PC, y el borrador del PR están fuera del repositorio, en la carpeta `relevo-3d-local/`, junto a la del repositorio.

> **9 de diciembre de 2026 · cambio de plan pedido por el usuario.** La 1 (con sus dos rondas terminadas) y la 3 (parada a mitad de su corrección 2) se han publicado en `main` tal como estaban, «incluidos los fallos», en `3ff4b8e`: sus carpetas, `vendor/` y `assets/3d/`. Su parte de la entrega (capturas y textos del índice, antes y después, peso) se queda sin hacer. Todo el esfuerzo pasa a la 5: revisión y corrección ronda a ronda hasta que no queden hallazgos graves ni medios, con el objetivo que pidió el usuario: «lo más espectacular posible y con el mejor rendimiento posible». A petición suya, la 5 también se publicó en `main` tal como estaba ese mismo día (`d85de87`, con la rama en `676f9e3`); sus mejoras posteriores se publican cuando el usuario lo aprueba. Lo que queda de esta lista vale ahora solo para la 5 y para lo común (índice, `compartir.jpg`, README y el PR con lo que queda de la rama).

| # | Entregable | Estado | Cómo se ha comprobado |
|---|---|---|---|
| 1 | Auditoría de licencias del diff completo | **Hecha** (8 de diciembre) y **repasada para la 5** (10 de diciembre, `d02f49d`). El 8: los 38 recursos son CC0 1.0 con su prueba en `recursos.json`; de los 169 archivos de `assets/3d/{atlas,hdri,modelos,texturas}` solo `hdri/soles.json` no está registrado, y es propio (sección «Recursos propios» de `CREDITOS.md`). Licencias comprobadas en su página: «WebGL Water» (MIT, cabecera de su `main.js`), hash-prospector (Unlicense), curvas de Penner (MIT y BSD-3), FidelityFX CAS (MIT) y mulberry32 (CC0). Arreglado: el aviso MIT de meshoptimizer se perdía al minificar (`tools/vendor.mjs` y los dos `meshopt_*.module.js`). `tools/recursos3d.py` ya funciona en Windows. El 10, sobre lo cambiado en la 5 desde lo publicado en `main`: ni librerías ni recursos descargados nuevos, ni hashes prohibidos; `vendor/` y el núcleo, sin cambios; los únicos binarios nuevos son los ocho pósters, renders del propio motor; las citas que faltaban junto al código van como comentarios en ocho módulos de `js/escena/` (el código no cambia). El mínimo suave de Inigo Quilez (`obra.js`) se cita como técnica: su página no declara licencia y es una fórmula de una línea escrita aquí | Patrones prohibidos y citas (pasos 1.2 y 1.3): nada, también el 10 de diciembre. Script de cruce de `recursos.json` con `git ls-files`; `texto_creditos()` regenera `CREDITOS.md` idéntico (8 de diciembre) |
| 2 | `assets/3d/CREDITOS-CODIGO.md` | **Hecho** (8 de diciembre) y **al día con la 5** (10 de diciembre, `d02f49d`): las filas de la 5 (el cielo de Preetham tal como lo escribe `Sky.js`, el tono neutro de Khronos, las luces, la triplanar, el mínimo suave, las curvas de Penner…) y los ocho pósters en «Lo generado aquí»; los pósters, también en «Recursos propios» de `CREDITOS.md`, la sección que `recursos3d.py` conserva al regenerar. Enlazado desde «Recursos propios» de `CREDITOS.md` y desde la línea de `assets/3d/` del README (línea 21) | `git diff --stat origin/main -- vendor assets/3d` solo trae `CREDITOS-CODIGO.md` y `CREDITOS.md` |
| 3 | Nota del mapa de la propuesta 4 (teselas de OpenStreetMap) para el PR | **Redactada** para el PR. Política de teselas leída el 8 de diciembre: admite el uso normal de un mapa con la atribución visible, sin ninguna garantía («We may block access, without notice, if your usage degrades the service.»), y a los servicios comerciales les recomienda un proveedor basado en OSM o teselas propias, con la URL de teselas fácil de cambiar | — |
| 4 | Peso por propuesta, v1 y ahora, escritorio y móvil | **Hecho para la 5** (10 de diciembre): en el móvil (`?calidad=media`), 1,87 MB hasta que el 3D está listo (1,82 propios) y 3,22 MB en total (2,50 propios), frente a 0,31 y 0,97 MB de la v1; en escritorio (`?calidad=alta`), 2,87 y 7,15 MB (2,79 y 6,38 propios), frente a 0,33 y 1,02 MB. La 2 y la 4, medidas para la fila del índice: 0,50 y 0,56 MB al arrancar en el móvil. La 1 y la 3 **no** se han vuelto a medir: se publicaron tal como estaban (la 1 se midió en la prueba de `peso.cjs`, apartado 4). Las cifras y el criterio de la fila «Peso en el móvil» son para el cuerpo del PR | `tools/relevo/peso.cjs`, texto con gzip, como lo sirve GitHub Pages; MB de 1000 KB de 1024 B, como en el diario de la 5 |
| 5 | Capturas del índice (`assets/capturas/05-escritorio.jpg` y `05-movil.jpg`; las de la 1 y la 3) | **Hechas las de la 5** (10 de diciembre, `2145891`): escritorio, de 126.416 a 163.522 bytes; móvil, de 47.015 a 57.146. Las de la 1 y la 3 **no se hacen** (decisión del usuario): siguen siendo las de la v1 | `git diff --stat v1-entregada -- assets/capturas`: solo las dos de la 5. Miradas |
| 6 | Textos del índice: tarjeta de la 5 y tabla «Qué trae cada una», con la fila «Peso en el móvil» | **Hecho para la 5** (10 de diciembre, `0f03039`): en la tarjeta, un punto nuevo (el agua que se mueve y refleja el cielo, el jardín con palmeras y el mar detrás) y el de la obra rehecho con lo que se ve (excavadora, ferralla, gresite y flotador; antes decía «de la excavación», y la primera fase es el replanteo); la idea y el origen, igual. La celda de la 5 en «Peso en el móvil» sigue en «Alto» (1,87 MB al arrancar y escena 3D completa con posproceso); la 2 y la 4 siguen en «Ligero». Tarjetas y celdas de la 1 y la 3, **sin tocar** (decisión del usuario) | `git diff v1-entregada -- index.html`: solo la tarjeta de la 5. QA del índice (`?limpio`, 1440 y 390, con la GPU): sin errores de consola ni peticiones fallidas; la tarjeta, mirada a las dos anchuras |
| 7 | `assets/compartir.jpg` | **Hecha** (10 de diciembre, `2145891`): de 81.654 a 83.681 bytes; cambia solo la miniatura de la 5 (las de la 1 y la 3 siguen siendo las capturas de la v1) | `git diff --stat v1-entregada -- assets/compartir.jpg`. Mirada |
| 8 | `README.md` | **Hecho para la 5** (10 de diciembre, `0f03039`): su fila dice ahora «Configurador de piscina en 3D con precio orientativo, la obra en 8 fases hasta el primer chapuzón y asistente para reformas.». El enlace a `CREDITOS-CODIGO.md` ya estaba en la línea de `assets/3d/` (línea 21), y lo de que 1, 3 y 5 necesitan servidor, desde `eb82bab` y `17943c2`. Las filas de la 1 y la 3, **sin tocar** (decisión del usuario) | `git diff v1-entregada -- README.md` |
| 9 | Composiciones de antes y después en `docs/capturas-mejora-3d/` y su `README.md` | **Hechas para la 5** (10 de diciembre): nueve composiciones (`8ce6d0d`, unos 2,1 MB en total) y su índice en `docs/capturas-mejora-3d/README.md` (título, pie y las dos URL de cada una, cómo se reproducen y lo que aún no convence). La 1 y la 3 no tienen (decisión del usuario) | Cada imagen, mirada |
| 10 | Diario general (`docs/traspaso-3d.md` §10) | **Al día** (10 de diciembre): una entrada con las cinco rondas de la 5 (una línea por ronda), la publicación del 9 de diciembre, la entrega y lo pendiente. Las etapas 1-4 ya estaban en la entrada del relevo (7 de diciembre) | Lectura |
| 11 | `tools/linkcheck.mjs` sin caerse con Node 22 | **Hecho** en el relevo (paso 1.6). Pasado el 10 de diciembre por el índice y la 5 en el 8000: 2 páginas, 29 referencias propias y 85 externas, y solo los 3 falsos positivos conocidos (las dos preconexiones a las fuentes de Google y la base de jsDelivr de `importmap.js`) | `node tools/linkcheck.mjs http://127.0.0.1:8000/ "" 05-tu-primer-chapuzon/` |
| 12 | Revisión adversarial y corrección de 1, 3 y 5 | **La 1 y la 3, publicadas tal como estaban** (9 de diciembre, `3ff4b8e`; la 1 con sus dos rondas, la 3 a mitad de su corrección 2): por decisión del usuario, no se sigue con ellas. **La 5, cinco rondas hechas** (9 y 10 de diciembre; la última, guardada en `7ceeab9`), con el detalle en `docs/analisis-3d/progreso-05.md` y el resumen en `docs/relevo/estado-p5.md`. **No hay sexta revisión:** lo corregido en la ronda 5 no lo ha mirado un revisor independiente, y los contratos y el precio no se han vuelto a pasar después de esa corrección | `git log`; diario de la 5 |
| 13 | PR | **No hay ninguno todavía** (10 de diciembre): está a punto de abrirse, de `mejora-3d` a `main` (paso 10). No se fusiona sin el visto bueno del usuario | `gh api "repos/CristianDev994/aquareforma-propuestas/pulls?state=all"` devuelve `[]` |
| 14 | Propuestas 2 y 4 sin tocar | **Bien** (comprobado de nuevo el 10 de diciembre) | `git diff --stat v1-entregada -- 02-antes-y-despues 04-costa-del-sol assets/propuesta-nav.js` no devuelve nada |
| 15 | `noindex` y la línea de `propuesta-nav.js` en 1, 3 y 5 | **Bien** (una de cada en cada `index.html`; comprobado de nuevo el 10 de diciembre) | `grep -c noindex` y `grep -c propuesta-nav.js` en cada una |

## 2. Paso a paso

Todo se hace desde la raíz del repositorio (`cd /home/user/aquareforma-propuestas`), en la rama `mejora-3d`.

**Capturas.** Se hacen con `tools/nube/captura.sh`, que admite los mismos argumentos que `tools/qa-shot.mjs` y hace cola con un cerrojo: hay 4 CPU y no hay GPU. Si en 7 minutos no consigue turno, **sale sin captura y sin avisar**, así que comprueba siempre que la imagen existe y es nueva. Si lanzas Chrome o Playwright de otra forma, envuélvelo en el mismo cerrojo con la receta de `docs/relevo-3d.md` §5: `flock -w 3600 /tmp/aqf-chrome.lock timeout 900 node …` (`timeout 1800` para tandas largas, como las de peso del paso 2).

**Guardar.** Se guarda con `tools/nube/guardar.sh "Mensaje en español" <rutas>`, que hace commit solo de esas rutas y las empuja a `mejora-3d`.

**Mirar.** Mira cada imagen antes de darla por buena.

### Paso 1. Licencias y créditos

El usuario pidió ir «con pies de plomo»: la web es de una empresa y todo lo que se sirva tiene que poder usarse comercialmente.

- **Licencias permitidas:** MIT, BSD, Apache-2.0, Zlib, ISC, CC0 o dominio público, citadas.
- **Descartados en la auditoría:** GSAP, EZ-Tree y el código de Shadertoy (CC BY-NC-SA por defecto).
- **Prohibidos:** los hashes `fract(sin(…)*43758…)` y `fract(p*vec2(…)); p += dot(p, p+…)`.

1. **Inventario de lo cambiado.** Por cada binario nuevo, averigua de dónde sale. Si se descargó, tiene que estar en `assets/3d/recursos.json` y en `assets/3d/CREDITOS.md`. Si lo genera el motor o un script (pósters de la 5, respaldos de la 1 y la 3, ruido azul), que conste con qué.

   ```bash
   git diff --name-status v1-entregada..HEAD -- . ':!vendor' ':!docs'
   ```

2. **Patrones prohibidos.** El 7 de diciembre no había ninguno en el código: el comando sale con código 1 y sin líneas. En `docs/` y en `tools/relevo/` (los encargos de los agentes, su `LEEME.md` y la revisión técnica de la P1) solo aparecen descritos, para explicar que están prohibidos o que se quitaron; por eso se excluyen. En `vendor/three/build/three.module.min.js` hay un `rand()` con 43758.5453: es código de three.js, con licencia MIT, no nuestro.

   ```bash
   git grep -nE "fract\(sin\(|43758|fract\(p ?\* ?vec2|p ?\+= ?dot\(p, ?p ?\+" -- . ':!vendor' ':!docs' ':!tools/relevo'
   ```

3. **Citas de terceros.** El 7 de diciembre este comando no devolvía nada. Además, revisa a ojo los bloques de GLSL y JS que parezcan copiados.

   ```bash
   git grep -niE "shadertoy|stackoverflow|stack overflow|adapted from|based on|port of|basado en|adaptado de|gsap|ez-?tree" -- 01-bajo-el-agua 03-del-plano-a-tu-casa 05-tu-primer-chapuzon assets ':!assets/3d/CREDITOS.md' ':!assets/3d/recursos.json'
   ```

4. **`vendor/`.**

   ```bash
   head -3 vendor/three/LICENSE vendor/postprocessing/LICENSE.md vendor/n8ao/LICENSE; cat vendor/versiones.json
   git grep -hoE "three/addons/[A-Za-z0-9_/]+\.js" -- 01-bajo-el-agua 03-del-plano-a-tu-casa 05-tu-primer-chapuzon assets/3d | sort | uniq -c
   ```

   - **Librerías:** three 0.187.0 (MIT), postprocessing 6.39.6 (Zlib) y n8ao 2.1.1 (su `LICENSE` es CC0 1.0).
   - **Complementos de three que se usan:** `BufferGeometryUtils`, `RoundedBoxGeometry`, `Reflector`, `HDRLoader`, `GLTFLoader` y `LineSegments2` con `LineSegmentsGeometry` y `LineMaterial`. `GLTFLoader` arrastra además el descompresor Meshopt y `SkeletonUtils`.
   - **Sobran:** `vendor/` trae más complementos de los que se usan (la lista está en `vendor/versiones.json`). Todos son ejemplos de three (MIT), pero compruébalo en sus cabeceras.

5. **`assets/3d/CREDITOS-CODIGO.md`** (nuevo, en español claro). Tiene tres partes:
   - **Librerías:** nombre, versión, licencia y archivo de licencia.
   - **Técnicas reimplementadas,** por propuesta y del núcleo: técnica, autoría, fuente y licencia, o «técnica publicada, implementación propia». La fuente son los apartados «Créditos de código» de los diarios: `progreso-01.md` (10 entradas), `progreso-03.md` (24 entradas en 4 apartados: los tres archivos de las etapas 1-2, lowbias32, etapa 3 y etapa 4) y `progreso-05.md` (12). El núcleo cita en sus comentarios las curvas de Robert Penner (BSD) y el hash lowbias32 de Chris Wellons (dominio público). Verifica la licencia real de cada fuente; si la red no lo permite, dilo.
   - **Generadores propios:** `tools/recursos3d.py`, `tools/ruido_azul.py`, `tools/vendor.mjs`, `01-bajo-el-agua/herramientas/respaldos.js` y `.py`, y los pósters y respaldos hechos con el propio motor.

   Para enlazarlo desde `assets/3d/CREDITOS.md`, ten en cuenta que ese archivo lo genera `tools/recursos3d.py`, que **solo conserva lo escrito a mano debajo de una sección `## Recursos propios`**. Una línea puesta arriba se perdería al regenerarlo. Pon el enlace en esa sección (créala al final si no existe, con los recursos generados por código) o en la plantilla del generador. Enlázalo también desde la línea 21 del `README.md`.

   Si a algún código le falta la cita, añade solo el comentario. Si hay código que haya que reescribir por licencia, no lo reescribas en la entrega: apúntalo como grave, con `archivo:línea`.
6. **`linkcheck` (hecho en este relevo).** `tools/linkcheck.mjs` lee ahora el cuerpo de cada respuesta. Sin eso, undici (Node 22.23) se caía con el HTTP/1.0 de `python3 -m http.server`: `AssertionError … assert(!this.paused)`, con salida 1.

   ```bash
   node tools/linkcheck.mjs http://127.0.0.1:8000/ 01-bajo-el-agua/
   ```

   Resultado del 7 de diciembre: termina con salida 0. Hay 14 referencias propias, todas bien, y 84 externas. Marca 3 como rotas, que son los falsos positivos conocidos: los `preconnect` a `fonts.googleapis.com` y `fonts.gstatic.com` (la raíz da 404) y el prefijo `https://cdn.jsdelivr.net/npm/` de `assets/3d/importmap.js`. Para la QA final, pásalo con todas las páginas:

   ```bash
   node tools/linkcheck.mjs http://127.0.0.1:8000/ "" 01-bajo-el-agua/ 02-antes-y-despues/ 03-del-plano-a-tu-casa/ 04-costa-del-sol/ 05-tu-primer-chapuzon/
   ```

   **Sale con 0 aunque haya rotos: lee las líneas `BROKEN`.** Con todas las páginas (7 de diciembre: 6 páginas, 51 referencias propias y 333 externas) marca 5, que son los falsos positivos conocidos: los `preconnect` a `fonts.googleapis.com` y `fonts.gstatic.com`, la base `cdn.jsdelivr.net/npm/` de `assets/3d/importmap.js`, el `url(#n)` de un SVG en el CSS de la propuesta 2 (sale como `02-antes-y-despues/css/%23n`) y el prefijo `images.unsplash.com/photo-` que compone en JS la propuesta 4. Cualquier otro `BROKEN` es un fallo.

7. **Mapa de la propuesta 4.** Su código no se toca; esto es solo una nota para el PR.
   - **Cómo funciona hoy:** carga Leaflet 1.9.4 (BSD-2-Clause) de jsDelivr, con SRI, y pinta en el navegador teselas de `tile.openstreetmap.org`. La atribución «© colaboradores de OpenStreetMap» enlaza a su página de copyright (`04-costa-del-sol/js/main.js`, `datos.js` e `i18n-en.js`).
   - **Recomendación:** los servidores de teselas de la OSMF tienen una política de uso (operations.osmfoundation.org/policies/tiles/) sin garantías de servicio y que no admite el uso intensivo. Para la web de una empresa conviene un proveedor de teselas comercial, con plan gratuito o de pago, o teselas propias, manteniendo la atribución de OpenStreetMap. Si la red lo permite, lee la política y cita lo que dice.
8. **Guardar:**

   ```bash
   tools/nube/guardar.sh "Créditos del código de la mejora 3D y auditoría de licencias" assets/3d/CREDITOS-CODIGO.md assets/3d/CREDITOS.md
   ```

   Añade, ruta a ruta, los archivos en los que hayas puesto una cita.

### Paso 2. Peso: v1 y ahora, escritorio y móvil

Usa `tools/relevo/peso.cjs` (Playwright, ya instalado). Mide dos momentos por página:

- **Inicial:** hasta que el 3D avisa de que está listo, o «load» + 8 s si no hay 3D común.
- **Total:** tras bajar despacio hasta el final.

Cuenta lo propio y lo externo por separado, y los archivos de texto con gzip, como los sirve GitHub Pages.

**Niveles.** En la versión actual, el nivel se fuerza en la URL: `?calidad=alta` en escritorio (lo que vería un ordenador con GPU) y `?calidad=media` en móvil (el nivel 2 de un móvil de gama media). Sin forzarlo, esta máquina, con WebGL por software y 4 núcleos, daría el nivel 1.

**Lo externo.** Google Fonts y las fotos de ejemplo de Unsplash, que entran al bajar, pesan mucho más que lo propio. En la tabla del PR, separa siempre lo propio de lo externo.

```bash
mkdir -p /tmp/aqf-bloc/entrega/peso && cd /home/user/aquareforma-propuestas
P="01-bajo-el-agua 02-antes-y-despues 03-del-plano-a-tu-casa 04-costa-del-sol 05-tu-primer-chapuzon"
for perfil in escritorio movil; do
  flock -w 3600 /tmp/aqf-chrome.lock timeout 1800 node tools/relevo/peso.cjs --perfil=$perfil --salida=/tmp/aqf-bloc/entrega/peso/v1-$perfil.json \
    "http://127.0.0.1:8001/" $(for p in $P; do echo "http://127.0.0.1:8001/$p/"; done)
done
flock -w 3600 /tmp/aqf-chrome.lock timeout 1800 node tools/relevo/peso.cjs --perfil=escritorio --salida=/tmp/aqf-bloc/entrega/peso/ahora-escritorio.json \
  "http://127.0.0.1:8000/" "http://127.0.0.1:8000/01-bajo-el-agua/?calidad=alta" "http://127.0.0.1:8000/02-antes-y-despues/" \
  "http://127.0.0.1:8000/03-del-plano-a-tu-casa/?calidad=alta" "http://127.0.0.1:8000/04-costa-del-sol/" "http://127.0.0.1:8000/05-tu-primer-chapuzon/?calidad=alta"
flock -w 3600 /tmp/aqf-chrome.lock timeout 1800 node tools/relevo/peso.cjs --perfil=movil --salida=/tmp/aqf-bloc/entrega/peso/ahora-movil.json \
  "http://127.0.0.1:8000/" "http://127.0.0.1:8000/01-bajo-el-agua/?calidad=media" "http://127.0.0.1:8000/02-antes-y-despues/" \
  "http://127.0.0.1:8000/03-del-plano-a-tu-casa/?calidad=media" "http://127.0.0.1:8000/04-costa-del-sol/" "http://127.0.0.1:8000/05-tu-primer-chapuzon/?calidad=media"
```

Cada tanda tarda varios minutos, porque las páginas con 3D van por software. La prueba del 7 de diciembre está en el apartado 4.

**Cómo leer y presentar los resultados:**

- **Tabla para el PR:**

  | Página | Escritorio inicial (v1 → ahora) | Escritorio total | Móvil inicial | Móvil total |
  |---|---|---|---|---|
  | Índice | | | | |
  | 1 · Bajo el agua | | | | |
  | 2 · Antes y después (referencia, sin cambios) | | | | |
  | 3 · Del plano a tu casa | | | | |
  | 4 · Costa del Sol (referencia, sin cambios) | | | | |
  | 5 · Tu primer chapuzón | | | | |

  Cada celda lleva lo propio + lo externo, en KB o MB, y la diferencia. Añade una línea con el criterio: gzip para el texto, binarios tal cual, nivel forzado y perfil móvil.
- **Diarios:** contrasta con «Coste y peso por nivel» de cada diario y explica las diferencias. Escritorio y móvil, al entrar:
  - Propuesta 1: unos 1,8 MB y 0,8 MB.
  - Propuesta 3: 4,6 MB en el nivel 3 y 2,6 MB en móvil.
  - Propuesta 5: 5,7 MB y 2,7 MB (7,7 MB y 3,7 MB con la obra).
- **Fila «Peso en el móvil» del índice** (hoy: Medio, Ligero, Alto, Ligero y Alto). Propón un valor para 1, 3 y 5 con un criterio explícito con el que la 2 y la 4 sigan en «Ligero». Si los datos no cuadran con ningún criterio razonable, no cambies la fila y dilo en el PR.

### Paso 3. Capturas del índice

Ancho y alto, los mismos que las de ahora: 1440 × 900 y 390 × 844. El peso, parecido: hoy van de 45 a 187 KB. Haz dos tandas por propuesta, porque la calidad cambia entre escritorio y móvil. Mira las seis antes de copiarlas.

```bash
I=/tmp/aqf-bloc/entrega/indice; mkdir -p $I
# Propuesta 1: la portada
tools/nube/captura.sh "http://127.0.0.1:8000/01-bajo-el-agua/?limpio&calidad=alta&t=7.3" $I/p1-1440 --widths=1440 --no-scroll --wait=3000 --eval-file=tools/nube/esperar-3d.js
tools/nube/captura.sh "http://127.0.0.1:8000/01-bajo-el-agua/?limpio&calidad=media&t=7.3" $I/p1-390 --widths=390 --no-scroll --wait=3000 --eval-file=tools/nube/esperar-3d.js
# Propuesta 3: la casa terminada con el olivar (el diario de la 3 lo pide así; está a un clic en la portada)
tools/nube/captura.sh "http://127.0.0.1:8000/03-del-plano-a-tu-casa/?limpio&calidad=alta&t=8&modo=terminado" $I/p3-1440 --widths=1440 --no-scroll --wait=3000 --eval-file=tools/nube/esperar-3d.js
tools/nube/captura.sh "http://127.0.0.1:8000/03-del-plano-a-tu-casa/?limpio&calidad=media&t=8&modo=terminado" $I/p3-390 --widths=390 --no-scroll --wait=3000 --eval-file=tools/nube/esperar-3d.js
# Propuesta 5: la portada
tools/nube/captura.sh "http://127.0.0.1:8000/05-tu-primer-chapuzon/?limpio&calidad=alta&t=5" $I/p5-1440 --widths=1440 --no-scroll --wait=3000 --eval-file=tools/nube/esperar-3d.js
tools/nube/captura.sh "http://127.0.0.1:8000/05-tu-primer-chapuzon/?limpio&calidad=media&t=5" $I/p5-390 --widths=390 --no-scroll --wait=3000 --eval-file=tools/nube/esperar-3d.js
ls -la $I/*/1440-00.jpg $I/*/390-00.jpg
for n in 1 3 5; do cp $I/p$n-1440/1440-00.jpg assets/capturas/0$n-escritorio.jpg; cp $I/p$n-390/390-00.jpg assets/capturas/0$n-movil.jpg; done
python3 -c "from PIL import Image; import glob; [print(f, Image.open(f).size) for f in sorted(glob.glob('assets/capturas/0[135]-*.jpg'))]"
```

- **Propuesta 3:** la portada se abre en el plano (`modo=plano`, que es lo que enseña la captura de la v1). La casa terminada es lo más vistoso, y el diario de la 3 pide rehacer el índice con ella o con una fase de obra (`etapa=0.45`, con los palés). Elige mirando las dos.
- **Las capturas tienen que ser de la etapa 4 terminada:** nada de la instantánea `902aad0`, que tenía el sombreador del agua roto (se corrigió en `9e99f0c`).
- **Peso:** si alguna pasa mucho de 190 KB, recomprímela con Pillow (calidad 80-85, progresiva).

### Paso 4. Textos del índice (`index.html`)

Las tarjetas de la 2 y la 4 no se tocan. Cambia solo lo que la mejora haya dejado viejo o corto, con el mismo tono, longitud y estructura:

- **Sin jerga:** nada de «cáusticas», «PBR», «Gerstner» ni «IBL». Habla de lo que se ve: la luz del sol en el fondo, el agua que responde al dedo, la obra fase a fase, el jardín…
- **Solo verdades:** nada que no sea cierto o que no se vea en la página.
- **Los renders son ilustrativos.**

Dónde está cada cosa (líneas del 7 de diciembre):

- **Propuesta 1** (líneas 131-148): idea en la 139 y lista en la 141-143. Comprueba que «al bajar, sales a la superficie y aparece la casa» sigue siendo verdad con las orillas nuevas. Lo nuevo que se ve, según el diario: la luz del sol y sus reflejos en el fondo, la entrada con la gota, las orillas al pasar a las secciones secas y el final de noche con luces en Contacto.
- **Propuesta 3** (líneas 170-187): idea en la 178 y lista en la 180-182. Lo nuevo: la obra fase a fase (replanteo, excavación, ferralla, gunitado, estructura…), la luz de la tarde y el olivar alrededor.
- **Propuesta 5** (líneas 209-226): idea en la 217 y lista en la 219-221. Lo nuevo: el agua de verdad, el jardín y el mar, la obra realista y el chapuzón final.
- **Tabla «Qué trae cada una»** (líneas 238-245). La fila «Peso en el móvil» está en la 245 (paso 2). Repasa también «Lo que necesitamos de ti» y «Cómo seguimos», aunque normalmente no cambian.
- **Al copiar líneas** de cerca de la 264, no copies la dirección de correo que hay allí a ningún otro archivo.

Guarda con:

```bash
tools/nube/guardar.sh "Índice: capturas y textos de las propuestas 1, 3 y 5 con la mejora 3D" index.html assets/capturas
```

### Paso 5. `assets/compartir.jpg` y README

1. **Imagen para compartir.** Haz este paso después del 3: la plantilla monta las cinco capturas de escritorio. Necesita red para Google Fonts. Tiene que quedar en 1200 × 630 y por debajo de 300 KB; hoy pesa 79 KB.

   ```bash
   flock -w 3600 /tmp/aqf-chrome.lock timeout 900 node tools/qa-shot.mjs tools/compartir.html /tmp/aqf-bloc/entrega/og --widths=1200 --height=630 --no-scroll --wait=2000
   cp /tmp/aqf-bloc/entrega/og/1200-00.jpg assets/compartir.jpg && ls -la assets/compartir.jpg
   ```

2. **`README.md`.**
   - Actualiza una línea por propuesta en la tabla de las líneas 9, 11 y 13, en el mismo estilo.
   - Enlaza `assets/3d/CREDITOS-CODIGO.md` en la línea 21.
   - La línea 19 dice «N8AO (CC0)», que es lo que pone `vendor/n8ao/LICENSE`; npm la declara ISC. Las dos se
     admiten: si la tocas, «N8AO (CC0 1.0; ISC según npm)», como en `docs/relevo-3d.md` §2.
   - No toques las filas de la 2 y la 4.
   - Guarda con:

     ```bash
     tools/nube/guardar.sh "Imagen para compartir y README al día con la mejora 3D" assets/compartir.jpg README.md
     ```

### Paso 6. Capturas de antes y después para el PR

Haz pares justos entre la v1 (8001) y la actual (8000): el mismo momento, la misma posición de la página y el mismo ancho. Como referencia (no para las composiciones), `docs/analisis-3d/capturas/` tiene 29 capturas de la v1 hechas antes de la mejora (`live-*` y `mapa-*`): sirven para comprobar cómo se veía la v1 si el 8001 no carga three de jsDelivr. Los archivos se llaman `docs/capturas-mejora-3d/pN-<momento>-1440.jpg` (composición `vertical`) y `pN-<momento>-390.jpg` (`lado`), más una tira por propuesta, `pN-animacion.jpg`.

**Cómo llega cada versión al momento:**

- **La v1** no tiene parámetros de estado. Se llega con `tools/nube/ir.js` (`?ir=<px>`, `?ir=<id>` o `?ir=<id>:-150`) o con `tools/relevo/clic-v1.js`, que pulsa botones (`?clic=data-vista=agua`, un selector CSS como `?clic=input[name=extra][value=led]` o varios separados por comas) y baja a un id o a un `[atributo=valor]` (`?ir=data-fase=7:-100`).
- **La actual** se congela con `?t=` y sus parámetros: «Cómo capturar cada estado» de cada diario.

```bash
AD=/tmp/aqf-bloc/entrega/ad; mkdir -p $AD docs/capturas-mejora-3d
# Modelo de un par a 1440 (cambia carpeta, estado y nombre; a 390, --widths=390 y calidad=media en la actual):
tools/nube/captura.sh "http://127.0.0.1:8001/<carpeta>/?limpio&<estado v1>" $AD/<id>-antes-1440 --widths=1440 --no-scroll --wait=3000 --eval-file=<tools/nube/ir.js | tools/relevo/clic-v1.js>
tools/nube/captura.sh "http://127.0.0.1:8000/<carpeta>/?limpio&calidad=alta&<estado>" $AD/<id>-despues-1440 --widths=1440 --no-scroll --wait=1500 --eval-file=<tools/nube/esperar-3d.js | tools/nube/ir.js>
ls -la $AD/<id>-*-1440/1440-00.jpg
python3 -I tools/relevo/componer.py vertical $AD/<id>-antes-1440/1440-00.jpg $AD/<id>-despues-1440/1440-00.jpg docs/capturas-mejora-3d/<id>-1440.jpg --titulo "<Título> · escritorio 1440 px"
python3 -I tools/relevo/componer.py lado $AD/<id>-antes-390/390-00.jpg $AD/<id>-despues-390/390-00.jpg docs/capturas-mejora-3d/<id>-390.jpg --titulo "<Título> · móvil 390 px"
python3 -I tools/relevo/componer.py tira F1.jpg F2.jpg … docs/capturas-mejora-3d/pN-animacion.jpg --titulo "<Qué se ve> (después)" --rotulos "…" "…"
```

**Sin parámetros de estado en la v1.** Las portadas de la v1 se capturan sin `--eval-file`, con `--wait=8000`, para que acaben sus animaciones de entrada.

**Columna «Probado» de las tablas:**

- «sí»: la captura de la v1 se ha hecho y mirado en este relevo (7 de diciembre).
- «diario»: la receta de la versión actual sale del diario de la propuesta, que la usó en su revisión.
- Lo que no está probado, pruébalo y mira el resultado antes de componer.

**Propuesta 1 · Bajo el agua** (carpeta `01-bajo-el-agua`)

| Momento | Ancho | Antes (8001) | Después (8000) | Probado |
|---|---|---|---|---|
| `portada` | 1440 y 390 | `?limpio`, `--wait=8000` | `?limpio&calidad=alta&t=7.3` (390: `calidad=media`), `esperar-3d.js` | diario |
| `orilla` (el paso a una sección seca) | 1440 | `?limpio&ir=titulo-piscinas:-550`, `ir.js` | `…&t=7.3&ir=titulo-piscinas:-550`, `ir.js` | antes: sí |
| `hondo` (tarjetas flotando con su sombra) | 390 | `?limpio&ir=metodo:-300`, `ir.js` | `?limpio&calidad=media&t=7.3&ir=metodo:-300`, `ir.js` | diario |
| `noche` (el final de la página) | 1440 | `?limpio&ir=99999`, `ir.js` | `…&t=7.3&ir=99999`, `ir.js` (o `&ir=17440`: la pared del pie al 75 % de la ventana) | diario |
| tira: la entrada (gota, corona, anillo de luz y logo) | 1440 | — | `?limpio&calidad=alta&intro=<s>` con s = 0.6, 0.95, 1.05, 1.2, 1.5 y 2.0, `esperar-3d.js` | diario |

**Propuesta 3 · Del plano a tu casa** (carpeta `03-del-plano-a-tu-casa`)

| Momento | Ancho | Antes (8001) | Después (8000) | Probado |
|---|---|---|---|---|
| `plano` | 1440 | `?limpio`, `--wait=8000` (la v1 se abre en el plano) | `?limpio&calidad=alta&t=8&modo=plano`, `esperar-3d.js` | diario |
| `obra` | 1440 | `?limpio&ir=1950`, `ir.js`: la v1 enseña «Fase: obra, estructura», con la casa casi entera y la línea amarilla a +7,47 m. Con `ir=1300` aún se ve el plano. Para una obra más baja, prueba entre 1600 y 1800. | `…&t=8&etapa=0.355` (pilares y forjados, lo más parecido). Las fases que la v1 no tenía (ferralla `0.2`, gunitado `0.27`, llenado `0.84`) van en la tira. | antes: sí |
| `terminada` | 1440 | `?limpio&clic=data-modo=terminado`, `clic-v1.js` | `…&t=8&modo=terminado` | antes: sí |
| `ficha-piscina` | 1440 | `?limpio&clic=data-modo=terminado,data-ficha=piscina`, `clic-v1.js` (se abre el panel «Ficha técnica · Piscina» a la derecha) | `…&t=8&modo=terminado&ficha=piscina` | antes: sí |
| `portada` y `obra` en móvil | 390 | lo mismo a 390 (en móvil la escena puede ir en otra posición: mira el resultado) | lo mismo con `calidad=media` (obra: `etapa=0.45`, con los palés) | — |
| tira: la casa que se levanta | 1440 | — | `…&t=8&etapa=<e>` con e = 0, 0.13, 0.27, 0.465, 0.72 y 1 (plano, excavación, gunitado, cerramientos, solado y jardín, terminada) | diario |

**Propuesta 5 · Tu primer chapuzón** (carpeta `05-tu-primer-chapuzon`)

| Momento | Ancho | Antes (8001) | Después (8000) | Probado |
|---|---|---|---|---|
| `portada` | 1440 y 390 | `?limpio`, `--wait=8000` | `?limpio&calidad=alta&t=5` (390: `calidad=media`), `esperar-3d.js` | diario |
| `agua` («A ras de agua») | 1440 | `?limpio&clic=data-vista=agua&ir=disena`, `clic-v1.js` | `…&t=5&vista=agua` | antes: sí |
| `obra` (ferralla) | 1440 | `?limpio&ir=data-fase=2:-100`, `clic-v1.js` | `…&t=5&fase=2.7` | antes: sí |
| `desbordante` | 1440 | `?limpio&clic=input[name=tipo][value=desbordante]&ir=disena`, `clic-v1.js` (la v1 pasa sola a «Desde el mar») | `…&t=5&vista=mar&tipo=desbordante` | antes: sí |
| `noche` (luces LED) | 1440 | `?limpio&clic=input[name=extra][value=led]&ir=disena&espera=12000`, `clic-v1.js` (en la v1 la noche llega al marcar el extra de luces LED; el botón `.chip-noche` es «Ver de día») | `…&t=5&vista=jardin&noche&extras=led` (con el mismo extra, el precio del panel coincide) | antes: sí |
| `chapuzon` | 1440 y 390 | `?limpio&ir=data-fase=7:-100`, `clic-v1.js` | `…&t=5&fase=7.6&chapuzon=0.45` (390: `calidad=media`) | antes: sí (1440) |
| tira: el chapuzón | 1440 | — | `…&t=5&fase=7.6&chapuzon=<s>` con s = 0.12, 0.25, 0.45, 0.9 y 2 | diario |

**La v1 de la 3 y la 5 carga three.js de jsDelivr:** sin red completa, su 3D no sale. Si una captura de la v1 sale sin 3D, no la uses: arregla la red o deja ese par fuera y dilo.

**Cuántas composiciones.** Bastan unas 4-6 por propuesta, más la tira. Cada `vertical` pesa unos 300 KB como mucho, así que el PR no pasará de unos 5 MB de imágenes.

**Índice de las composiciones.** Escribe `docs/capturas-mejora-3d/README.md`, con una entrada por composición: título, pie y las dos URL con las que se reproduce.

**Guardar:**

```bash
tools/nube/guardar.sh "Capturas de antes y después de la mejora 3D para el PR" docs/capturas-mejora-3d
```

### Paso 7. QA final

1. Pasa `tools/qa-shot.mjs` a las páginas 1, 3 y 5:

   ```bash
   tools/nube/captura.sh "http://127.0.0.1:8000/0N-…/" /tmp/aqf-bloc/entrega/qa/pN --widths=1440,390 --shots=8 --wait=6000
   ```

   - Repítelo con `--reduced-motion`.
   - Repítelo sin WebGL: `?nivel=0` en la 1 y la 3, `?sin3d` en la 5.
   - Repítelo también con el índice.
2. Comprueba los enlaces con `node tools/linkcheck.mjs` sobre todas las páginas (paso 1.6). Sale con 0 aunque haya rotos: lee las líneas `BROKEN`. Solo pueden salir los 5 falsos positivos conocidos: los `preconnect` a `fonts.googleapis.com` y `fonts.gstatic.com`, la base `cdn.jsdelivr.net/npm/`, el `url(#n)` del CSS de la propuesta 2 y el prefijo `images.unsplash.com/photo-` de la propuesta 4.
3. Comprueba que no se ha añadido ningún archivo de más de 5 MB desde la v1:

   ```bash
   git diff --diff-filter=AM --name-only v1-entregada..HEAD | while read -r f; do find "$f" -size +5M; done   # ninguna línea
   ```

4. Pasa la comprobación de privacidad del paso 8.

### Paso 8. Privacidad (antes de cada guardado y del PR)

Comprueba dos cosas en las rutas que vas a subir y en el cuerpo del PR.

**Correos, rutas de esta máquina, enlaces de sesión y la carpeta temporal del sistema.** Los corchetes del patrón evitan que esta misma línea salga como coincidencia.

```bash
grep -rniIE "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}|/tmp/clau[d]e|/roo[t]/\.claude|sessio[n]_|scratc[h]pad" <rutas que vas a subir> /tmp/aqf-bloc/entrega/pr-cuerpo.md
```

**Nombres y versiones de modelos de IA.** Pon en `MODELOS` las familias de modelos y el prefijo de sus identificadores, separados por `|`. Te los dan las instrucciones de tu sesión; no los escribas en ningún archivo.

```bash
grep -rniIE "$MODELOS" <rutas que vas a subir> /tmp/aqf-bloc/entrega/pr-cuerpo.md
```

Lo único admitido son las líneas de atribución del final del cuerpo del PR (las que indique el entorno de la sesión) y las que `guardar.sh` añade a los commits; `guardar.sh` las lee de `/tmp/aqf-firma.txt`, fuera del repositorio, así que ningún archivo del repositorio las lleva. Las propuestas tienen direcciones de correo de contacto en su HTML y su JS, que son contenido de la web y no se tocan, pero no las copies a documentos nuevos. Nada de `_brief/`. (`-I` salta los binarios: sin él salen coincidencias sin sentido en HDR, WebP y JPG de `assets/3d/`.)

Coincidencias conocidas que no son fallo (7 de diciembre, pasando los dos `grep` por `docs/` y `tools/` enteros):

- `docs/relevo/resultados/resultados-p5.json` y `docs/analisis-3d/progreso-05.md`: nombres de imagen con `@2x` (`poster-movil@2x…`, `poster-escritorio@2x…`), no son correos;
- `docs/contexto.md`: el correo de contacto de la empresa, que es contenido de la web (no lo copies a otros documentos);
- con `MODELOS`, `docs/analisis-3d/01-bajo-el-agua.md`: sale por el nombre del códec de audio de WebM, que coincide con el de una familia de modelos; no es un fallo.

Se admiten también las rutas del sistema de la imagen de la nube usadas como valor por defecto en las herramientas (`/opt/node-tools`, `/opt/pw-browsers`, `/usr/bin/google-chrome`, `/usr/local/lib/node_modules_global`, `/usr/share/fonts/…`), que se cambian con `AQF_PLAYWRIGHT`, `PLAYWRIGHT_BROWSERS_PATH` y `CHROME_PATH`: no tienen datos personales.

### Paso 9. Diario general (`docs/traspaso-3d.md` §10)

Añade una entrada fechada con:

- las etapas 2-4 (una línea por propuesta, remitiendo a su diario);
- cómo acabaron la revisión y la corrección;
- la entrega (dónde está cada cosa);
- lo que queda pendiente, con lo no verificable y lo que siga en «Pendiente» de los diarios.

Guarda junto con `docs/capturas-mejora-3d/README.md`.

### Paso 10. El PR

El cuerpo, en español claro para un diseñador web que no es experto en 3D, lleva estas secciones obligatorias (`docs/traspaso-3d.md` §7):

- **Para qué es este PR.** Incluye el aviso: no fusionar sin el visto bueno del usuario, porque al fusionar GitHub Pages publica `main` y Diego lo verá.
- **Qué cambia**, por propuesta: primero lo que se ve, en lenguaje llano, y debajo lo técnico. Después, lo común (`assets/3d/` y `vendor/`) y las herramientas.
- **Capturas de antes y después.** Cada composición va como imagen con su URL raw **fijada al SHA**: `https://raw.githubusercontent.com/CristianDev994/aquareforma-propuestas/<SHA>/docs/capturas-mejora-3d/<archivo>`, con título y pie.
- **Peso:** la tabla del paso 2 y el criterio.
- **Rendimiento:** niveles 0-3, el gobernador, el DPR y las pausas. Los fps no se han medido porque en la nube no hay GPU; explica cómo medirlos con `?debug` en un PC y en un móvil.
- **Accesibilidad y respaldos:** movimiento reducido, sin WebGL, `file://`, contraste y teclado.
- **Licencias y créditos:** resumen de la auditoría, enlaces a `assets/3d/CREDITOS.md` y `assets/3d/CREDITOS-CODIGO.md`, y la nota del mapa de la 4.
- **Lo que no se ha podido verificar:**
  - la GPU real y los fps;
  - un Android de gama media;
  - Safari e iPhone (con la revisión técnica de la 1: ningún iPhone ve el 3D nuevo si no se corrigió);
  - lo que siga en «Pendiente» de los diarios.

  Añade una lista corta de comprobación para el usuario.
- **Cómo probarlo en local:** `python3 -m http.server 8000` y los parámetros `?calidad=alta`, `?debug`, `?limpio` y `?nivel=0`.
- **Final:** las líneas de atribución de PR que indique el entorno de la sesión, y ningún otro enlace de sesión.

No repitas en el PR el mensaje incorrecto del commit `c272833`, que dice que la portada de la 5 «vuelve a su coste de antes de la finca». Lo correcto está en el diario de la 5.

Comprobaciones y creación. `gh pr` no funciona en la nube; `gh api` sí.

```bash
cd /home/user/aquareforma-propuestas
git status --short                                   # nada tuyo sin guardar
git fetch -q origin mejora-3d && test "$(git rev-parse HEAD)" = "$(git rev-parse origin/mejora-3d)" && echo "rama empujada"
SHA=$(git rev-parse HEAD)
grep -o "raw.githubusercontent.com/[^)]*" /tmp/aqf-bloc/entrega/pr-cuerpo.md | sort -u | while read u; do
  curl -s -o /dev/null -w "%{http_code} $u\n" "https://$u"; done                    # todas 200 y con el mismo SHA
grep -c "<!-- ATRIBUCION -->" /tmp/aqf-bloc/entrega/pr-cuerpo.md                    # 0: el pie ya está puesto
gh api "repos/CristianDev994/aquareforma-propuestas/pulls?state=open&head=CristianDev994:mejora-3d"   # [] (que no haya ya uno)
gh api repos/CristianDev994/aquareforma-propuestas/pulls -f title="$(cat /tmp/aqf-bloc/entrega/pr-titulo.txt)" \
  -f head=mejora-3d -f base=main -F body=@/tmp/aqf-bloc/entrega/pr-cuerpo.md --jq .html_url
```

Si la llamada da 403 o 404 (proxy o permisos), no insistas: deja título y cuerpo en `/tmp/aqf-bloc/entrega/` y crea el PR desde la tarjeta de cambios de la sesión, o pide al usuario que lo cree con ese cuerpo. Hasta el 7 de diciembre solo se había probado la lectura (`GET …/pulls`), nunca la creación.

Si ya existe un PR abierto desde `mejora-3d`, no crees otro: actualiza su cuerpo.

```bash
gh api -X PATCH repos/CristianDev994/aquareforma-propuestas/pulls/<número> -F body=@/tmp/aqf-bloc/entrega/pr-cuerpo.md
```

**No fusiones.**

### Paso 11. Qué contar al usuario

En pocas líneas y sin jerga:

- el enlace del PR;
- qué ha cambiado en cada propuesta, con dos o tres composiciones como ejemplo;
- el peso;
- lo que tiene que comprobar él: PC con GPU y móvil con `?debug`, Safari e iPhone;
- que `main` y la web publicada siguen como estaban hasta que dé el visto bueno;
- lo que haya quedado pendiente, con su motivo: revisiones sin hacer por falta de uso, hallazgos descartados…

## 3. Peticiones abiertas de los diarios al coordinador

| Propuesta | Petición | Prioridad | Cómo resolverla |
|---|---|---|---|
| 1 | Medir con GPU real: PC a 1440 con DPR 2 y un móvil de gama media, con `?debug` (fps, escalón del gobernador, modo) | No bloquea: va al PR como comprobación del usuario | Sección «Lo que no se ha podido verificar» del PR, con el comando: `node tools/qa-shot.mjs "http://localhost:8000/01-bajo-el-agua/?debug" /tmp/qa/p1gpu --widths=1440,390 --gpu --fps=4000` |
| 1 | `tools/linkcheck.mjs` se cae con Node 22 | Resuelta en este relevo | Paso 1.6 |
| 1 | Capturas del índice y `compartir.jpg` con el motor nuevo | **Bloquea la entrega** (es parte de ella) | Pasos 3 y 5 |
| 1 | El selector de propuestas sale en todas las hojas al imprimir | Opcional, no bloquea. Toca lo compartido. | Un `@media print { … { display: none } }` en `assets/propuesta-nav.js` lo quitaría en las cinco. Si se hace, comprueba que `?limpio` y el selector siguen igual y apúntalo en el PR. |
| 1 | Pasar `01-bajo-el-agua/herramientas/respaldos.js` y `.py` a `tools/` | Opcional, no bloquea | Puede quedarse para después del PR |
| 3 | La instantánea `902aad0` tenía el sombreador del agua roto, corregido en `9e99f0c` | Ya resuelta en el código | Ninguna captura de la entrega puede salir de ese commit: todas se hacen ahora, sobre la rama al día |
| 3 | Rehacer las capturas del índice de la 3 con la etapa 4 (casa terminada, y una de obra con `etapa=0.45`) | **Bloquea la entrega** (parte de ella) | Paso 3 |
| 3 | `linkcheck` con HTTP/1.0 | Resuelta | Paso 1.6. Con `python3 -m http.server --protocol HTTP/1.1` también pasaba. |
| 3 | `qa-shot.mjs` no manda teclas de verdad: Escape no cierra un `<dialog>` y el foco por código no activa `:focus-visible` | No bloquea | Mientras tanto, los trucos de los diarios: `requestClose()` para el diálogo y una clase `.qa-foco` que copia las reglas de `:focus-visible`. Una opción `--teclas=Tab,Enter,Escape` con `Input.dispatchKeyEvent` de CDP queda como mejora de herramientas. |
| 3 | `captura.sh` espera el cerrojo 7 minutos (`flock -w 420`) y sale sin decir nada | No bloquea | Comprobar siempre que la imagen existe y es nueva. Con esperas largas, usar directamente la receta de `docs/relevo-3d.md` §5: `flock -w 3600 /tmp/aqf-chrome.lock timeout 900 node tools/qa-shot.mjs …`. |
| 3 | Sistema común de vegetación en el núcleo | Obsoleta: la 3 hizo el suyo en la etapa 4 | Ninguna |
| 3 | `cargarCielo(…, { entorno: false })` | Hecha (tras la etapa 1) | Ninguna |
| 5 | `linkcheck` se cae con Node 22 | Resuelta | Paso 1.6 |
| 5 | Falsos positivos de `linkcheck`: los `preconnect` de Google Fonts y el prefijo de jsDelivr de `importmap.js` | No bloquea | Hecho en el relevo: los 5 falsos positivos de la pasada con todas las páginas están en «Falsos positivos conocidos» de `tools/README.md` y en el paso 1.6. Que `linkcheck` se los salte sigue siendo opcional (`docs/relevo-3d.md` §4 c). |
| 5 | Medir con GPU real: portada, configurador («Desde el mar» es lo más caro) y obra; el nivel que elige `detectarCalidad`; y la página publicada en un móvil | No bloquea: va al PR | Sección «Lo que no se ha podido verificar», con el comando: `node tools/qa-shot.mjs "http://localhost:8000/05-tu-primer-chapuzon/?debug" /tmp/qa/p5gpu --widths=1440,390 --gpu --fps=4000` |
| 5 | El mensaje de `c272833` es incorrecto | No bloquea | No reescribir la historia. En el PR, usar las cifras del diario. |

Hallazgos de la revisión técnica de la propuesta 1 (ronda 1) que afectan a la entrega mientras no se corrijan (detalle en `tools/relevo/revision-tecnica-p1-ronda1.json`):

- **Ningún iPhone ve el 3D nuevo** (media). WebKit da 4 núcleos y `detectarCalidad` baja a nivel 1 a los móviles con 4 núcleos o menos. Si la corrección no llega, hay que decirlo en el PR.
- **Tras perder y recuperar el contexto WebGL, el agua se queda sin el reflejo del cielo** (media).
- **Texto blanco sobre la coronación clara con scroll rápido** (media): contraste 1,27:1.
- **El logo del nivel 1 está escrito a mano en GLSL** (media), aunque la documentación dice que basta cambiar el SVG.

## 4. Pruebas de este relevo (7 de diciembre)

- **`linkcheck` contra el 8000 con la propuesta 1:** la versión anterior se cae y la arreglada termina (paso 1.6).
- **Capturas de la v1 a 1440, hechas y miradas.** Son las recetas marcadas «antes: sí» en el paso 6.
  - Propuesta 1, `ir=titulo-piscinas:-550` con `ir.js`: el paso de la sección seca al agua, con el medidor.
  - Propuesta 3:
    - `ir=1300`: la tarjeta «Fase 2 de 3», pero la maqueta sigue en plano.
    - `ir=1950`: «Fase: obra, estructura».
    - `clic=data-modo=terminado`: la casa terminada con sus puntos; la página baja sola al final del escenario (y = 2594).
    - `clic=data-modo=terminado,data-ficha=piscina`: el panel de la ficha abierto.
  - Propuesta 5:
    - `clic=data-vista=agua&ir=disena`: «A ras de agua», con el configurador.
    - `ir=data-fase=2:-100`: la tarjeta «3 Ferralla» con la excavación.
    - `ir=data-fase=7:-100`: «8 Tu primer chapuzón».
    - `clic=input[name=tipo][value=desbordante]&ir=disena`: la v1 pasa sola a «Desde el mar» y el precio cambia a 38.700-62.000 €.
    - `clic=input[name=extra][value=led]&ir=disena&espera=12000`: la noche con las luces LED; el precio pasa a 25.600-41.500 €.
    - `clic=.chip-noche` no sirve: es el botón oculto «Ver de día».
- **`tools/relevo/peso.cjs` con la propuesta 1**, propio + externo (las fotos de ejemplo entran al bajar):

  | Perfil | v1 inicial | v1 total | Ahora inicial | Ahora total |
  |---|---|---|---|---|
  | Escritorio (ahora con `?calidad=alta`) | 56,6 + 186,1 KB | 56,6 + 1573,1 KB | 1866,9 + 186,1 KB | 1866,9 + 1573,1 KB |
  | Móvil (ahora con `?calidad=media`) | 56,6 + 234,4 KB | 56,6 + 2005,8 KB | 836,7 + 190,4 KB | 836,7 + 2005,8 KB |

  Cuadra con el diario (unos 1,8 MB en escritorio y 0,8 MB en móvil). Lo propio nuevo es sobre todo el cielo HDR (1401 KB en escritorio y 371 KB en móvil) y el JavaScript (414 KB con gzip, casi todo del 3D). En la propuesta 1 todo llega en la carga inicial.
