# Relevo de la mejora 3D (propuestas 1, 3 y 5)

Punto de entrada para quien sigue el trabajo sin contexto. Estado a **7 de diciembre de 2026, hacia las 20:00
UTC**. Se lee en 10 minutos; el detalle está en los anexos (mapa en el §7). Si algo de aquí choca con el
diario de una propuesta (`docs/analisis-3d/progreso-0N.md`), manda el diario.

> **Al día a 10 de diciembre de 2026.** El 9 de diciembre, por decisión del usuario, la 1 y la 3 se publicaron
> en `main` tal como estaban, «incluidos los fallos» (`3ff4b8e`), y la 5, tal como estaba ese día (`d85de87`).
> Desde entonces todo el trabajo fue para la 5. Terminó cinco rondas de revisión y corrección (9 y 10 de
> diciembre) y su entrega está hecha en `mejora-3d`. El 10, a petición del usuario, la 5 de la ronda 5 se
> publicó en `main` (`0ad1d53`). Falta el PR de `mejora-3d` a `main` con lo demás (documentos, herramientas y
> composiciones de antes y después), que **no se fusiona** sin el visto bueno del usuario.
>
> **Ronda 6 de la 5 (10 de diciembre):** en la nube y sin GPU, en la rama `claude/brave-brown-8mrciw`
> (`db17070`, `cd12e27` y el diario), que sale de `mejora-3d` con `main` fusionada. No está ni en `main` ni en
> `mejora-3d`. Ver [estado-p5.md](relevo/estado-p5.md).
>
> Están al día a esa fecha:
>
> - el §3 («Dónde estamos»: commits, `main`, la 5 y lo que no está hecho);
> - lo de la 5 en el §4;
> - el mapa del §7.
>
> El resto es del 7 de diciembre. Lo de la 1 y la 3 se queda como estaba, porque su revisión y su parte de la
> entrega no siguen. Dónde queda la entrega: §1 de [estado-entrega.md](relevo/estado-entrega.md). La 5:
> [estado-p5.md](relevo/estado-p5.md).

## 1. Cómo empezar

1. **Rama y etiqueta.** Se trabaja en `mejora-3d` por orden expresa del usuario. Si el entorno de tu sesión
   te pone en otra rama, cámbiate a `mejora-3d` igualmente.

   ```bash
   cd /home/user/aquareforma-propuestas                  # o donde esté el clon
   git fetch origin mejora-3d:refs/remotes/origin/mejora-3d
   git fetch origin tag v1-entregada                      # la versión que se envió a Diego (5332020)
   git switch mejora-3d && git pull --ff-only
   git status && git log --oneline -6                     # limpio; arriba, los commits del relevo
   ```

   Tras tu primer guardado, comprueba que llegó a GitHub:
   `git fetch -q origin mejora-3d && [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/mejora-3d)" ] && echo empujado`.
   Si el push se rechaza por permisos (`guardar.sh` sale con 8 y enseña un 403), no fuerces ni cambies de
   rama: avisa al usuario. La rama `ccr-…` que crea el entorno de cada sesión no tiene trabajo: ignórala (la
   de la sesión anterior, `ccr-6e77c651-w0iq6y`, es igual que `main` y ya no está en GitHub).

2. **Servidores.** El 8000 sirve el repositorio y el 8001 la v1, para comparar.

   ```bash
   mkdir -p /tmp/aqf-bloc                                 # carpeta de trabajo; no se sube
   (cd /home/user/aquareforma-propuestas && nohup python3 -m http.server 8000 --bind 127.0.0.1 >/dev/null 2>&1 &)
   git -C /home/user/aquareforma-propuestas worktree prune
   [ -d /tmp/aqf-antes ] || git -C /home/user/aquareforma-propuestas worktree add --detach /tmp/aqf-antes v1-entregada
   (cd /tmp/aqf-antes && nohup python3 -m http.server 8001 --bind 127.0.0.1 >/dev/null 2>&1 &)
   for p in 8000 8001; do curl -s -o /dev/null -w "$p %{http_code}\n" http://127.0.0.1:$p/; done   # 8000 200 y 8001 200
   readlink /proc/$(pgrep -f '[h]ttp.server 8001' | head -1)/cwd                                  # /tmp/aqf-antes
   ```

   Si el 8001 ya estaba en marcha desde otra carpeta, el `nohup` de arriba falla sin avisar (puerto ocupado) y
   el `curl` da 200 igualmente: si `readlink` no da `/tmp/aqf-antes`, páralo con `pkill -f '[h]ttp.server 8001'`
   y repite la línea del `nohup`. Los corchetes evitan que `pkill` y `pgrep` se cojan a sí mismos.

3. **Firma de los commits.** [`tools/nube/guardar.sh`](../tools/nube/guardar.sh) añade a cada commit las
   líneas de atribución que lee de `/tmp/aqf-firma.txt`, fuera del repositorio. Escribe en ese archivo las
   líneas de atribución de commit que indique el entorno de tu sesión; no se sube y hay que repetirlo en cada
   contenedor nuevo. Sin él, `guardar.sh` no guarda y sale con 7. No edites `guardar.sh` ni copies esas líneas
   a ningún archivo del repositorio.
4. **Red.** El gancho de inicio lanza `node tools/nube-comprobar.mjs`. Si algo sale BLOQUEADO, pide al usuario
   la red **Full** ([CLAUDE.md](../CLAUDE.md), «Si trabajas en la nube»): la v1 de la 3 y la 5 carga three de
   jsDelivr y las fotos de ejemplo vienen de Unsplash.
5. **Lee**, por este orden: este documento, [CLAUDE.md](../CLAUDE.md), [docs/traspaso-3d.md](traspaso-3d.md)
   §1-§9 y el anexo de lo que vayas a hacer (§7). Antes de tocar una propuesta, su diario entero.
6. **Despertador.** El usuario pidió: «Cada vez que estemos a punto de quedarnos sin uso para y luego cuando
   volvamos a tenerlo levántate para continuar el trabajo». La sesión anterior desactivó su tarea programada
   («Retomar mejora 3D si se corta por uso») al cerrar el relevo, el 7 de diciembre a las 21:43 UTC. Antes de
   crear la tuya, comprueba con `list_triggers` que no queda ninguna activa sobre la mejora 3D que despierte a
   otra sesión; si la hay, bórrala con `delete_trigger` o, si no puedes, avisa al usuario antes de seguir. Una
   tarea de otra sesión no despierta a la tuya: créala con `create_trigger`, sin indicar otra sesión de destino
   ni pedir una sesión nueva en cada disparo (así despierta a la tuya), con `cron_expression` `"0 */3 * * *"`
   (el servidor lo ancla al minuto de creación) y el texto «Sigue el relevo de la mejora 3D: lee
   docs/relevo-3d.md, mira git log y la lista del §1 de docs/relevo/estado-entrega.md y continúa donde lo
   dejaste; si no queda nada, no hagas nada». Comprueba con `list_triggers` que está `enabled`. Si tu sesión no
   tiene esas herramientas, díselo al usuario. Al entregar, bórrala con `delete_trigger`.

## 2. El encargo

Las dos peticiones del usuario, literales:

> Lee CLAUDE.md y docs/traspaso-3d.md y haz la tarea que describen: pulir al máximo el 3D y las animaciones de
> las propuestas 1, 3 y 5, con el máximo realismo y animaciones espectaculares. Tienes mi permiso para
> instalar o descargar todas las dependencias que necesites. Trabaja de forma autónoma en la rama mejora-3d y
> entrégalo como PR con capturas de antes y después; no toques main sin mi visto bueno. También encárgate de
> ir con pies de plomo para las licencias. Esta web está enfocada para una empresa que la usará para que
> encuentren los clientes a la empresa y comunicarse con la empresa y ofrecer un servicio utilizándola como
> medio de comunicación (Nuestra web) las licencias que prohiban el uso para esto no las uses. Ten en cuenta
> el uso. Cada vez que estemos a punto de quedarnos sin uso para y luego cuando volvamos a tenerlo levántate
> para continuar el trabajo

> Sube todo lo trabajado para que otro agente sin contexto continúe el trabajo. Dale todo el contexto
> necesario y deja todo subido para un relevo

(La segunda es del 7 de diciembre, hacia las 19:52 UTC.) El listón y el plan están en
[docs/traspaso-3d.md](traspaso-3d.md): §4 «Qué significa terminado», §6 por propuesta (con «Lo que no se puede
romper»), §7 «Cómo trabajar» y §8. Las reglas generales, en [CLAUDE.md](../CLAUDE.md).

**Reglas que no se negocian**

- **Rama y PR.** Todo en `mejora-3d`. En `main`, ni merge ni push sin el visto bueno del usuario: GitHub Pages
  publica `main` y Diego puede estar mirando. La entrega es un PR `mejora-3d` → `main` que no se fusiona.
- **Licencias** (la web es de una empresa y la usará para captar clientes):
  - Código: solo MIT, BSD, Apache-2.0, Zlib, ISC, CC0 o dominio público, citado. Descartados: GSAP, EZ-Tree y
    el código de Shadertoy (CC BY-NC-SA por defecto). Prohibidos los hashes `fract(sin(…)*43758…)` y
    `fract(p*vec2(…)); p += dot(p, p+…)`: el núcleo trae `lowbias32`.
  - Recursos gráficos: solo CC0 de Poly Haven y ambientCG, con su ficha en `assets/3d/recursos.json` y
    `assets/3d/CREDITOS.md` (se añaden con `tools/recursos3d.py --anadir`, ver [tools/README.md](../tools/README.md)).
  - Librerías servidas desde `vendor/`: three.js 0.187.0 (MIT), postprocessing 6.39.6 (Zlib) y N8AO 2.1.1 (CC0 1.0
    según `vendor/n8ao/LICENSE`; npm la declara ISC; las dos admitidas).
- **Privacidad** (el repositorio es público): ningún correo ni dato personal en archivos, commits, PR o
  peticiones externas (las propuestas muestran un correo de contacto: no lo copies a documentos); ningún nombre
  ni versión de modelo de IA en archivos, código, documentos o cuerpo del PR, salvo las líneas de atribución que
  `guardar.sh` añade a los commits (las lee de `/tmp/aqf-firma.txt`, fuera del repositorio) y el pie que indique
  el entorno para el PR; nada de `_brief/`. Antes de cada guardado, la comprobación del paso 8 de
  [estado-entrega.md](relevo/estado-entrega.md).
- **Contenido y honestidad.** Solo datos de [docs/contexto.md](contexto.md); precios, textos legales y contacto
  intactos. Las fotos son de ejemplo y el 3D es ilustrativo, rotulado «Recreación 3D ilustrativa» en la 5
  (`05-tu-primer-chapuzon/index.html:180` y `:223`) y «Maqueta ilustrativa» en la 3
  (`03-del-plano-a-tu-casa/index.html:206` y `:210`); nunca se presenta como obra de Diego.
- **Accesibilidad y calidad.** Teclado, foco visible, contraste AA, movimiento reducido con fotograma fijo y
  respaldo digno sin WebGL. Consola limpia, QA a 1440 y 390 y con `--reduced-motion`, y mirar las capturas.
- **Lo demás no se toca:** las propuestas 2 y 4, el `noindex`, la línea de `propuesta-nav.js` y la identidad
  de cada propuesta.

## 3. Dónde estamos

- **Commits (10 de diciembre).**
  - El 8 de diciembre se arregló el núcleo común (`3063877`).
  - Las carpetas de la 1 y la 3 no han cambiado desde que se publicaron, el 9 de diciembre.
  - El último trabajo de la 5 es su ronda 5 (`dadd6bc` a `af9b680`, diario `7ceeab9`).
  - Después solo hay commits de la entrega: `d02f49d`, `8ce6d0d`, `2145891`, `0f03039` y el de este relevo.
  - El 7 de diciembre, el último con trabajo de las propuestas era `0c49d99` (diario de la 3), seguido de los
    commits del relevo `4196fd5`, `0f3edcb` (que además arregla `tools/linkcheck.mjs` con Node 22), `226c83f`,
    `1001a56` y los de este documento.
- **`main` y la web (10 de diciembre).**
  - `main` está en `fa2fb37`: el 10 de diciembre, a petición del usuario, se publicó primero la 5 de la ronda 5
    con su tarjeta del índice, sus capturas, la imagen para compartir, la fila del README y los créditos de código
    (`0ad1d53`), y después su ronda 6 (`fa2fb37`, desde la rama `claude/brave-brown-8mrciw` en `af34aeb`, con el
    núcleo común y la captura del móvil del índice).
  - Antes, `main` estaba en `d85de87`. El 9 de diciembre, por decisión del usuario, se publicaron la 1 y la 3 tal como
    estaban (`3ff4b8e`, con `vendor/` y `assets/3d/`) y la 5 tal como estaba ese día (`d85de87`, con la rama en
    `676f9e3`, sin ninguna de sus cinco rondas). Eso es lo que enseña la web.
  - No hay ningún PR todavía (`gh api "repos/CristianDev994/aquareforma-propuestas/pulls?state=all"` devuelve
    `[]`).
  - El 7 de diciembre, `main` estaba en `eb82bab`: la v1 más los documentos del traspaso.
- **Base común, hecha** ([traspaso-3d.md](traspaso-3d.md) §10): librerías en `vendor/`, importmap común
  `assets/3d/importmap.js`, núcleo `assets/3d/nucleo3d.js` (niveles de calidad 0-3 con gobernador, reloj y
  curvas propios, cielos HDR, posproceso, captura determinista) y recursos CC0 en `assets/3d/`. La auditoría
  inicial quitó la cáustica de Shadertoy y los hashes prohibidos de las tres propuestas.
- **Cómo se trabajó.** Un flujo de la herramienta Workflow por propuesta: 4 etapas, luego hasta 2 rondas de
  revisión adversarial (visual y técnica en paralelo) con una corrección tras cada ronda. Las 4 etapas de las
  tres propuestas terminaron. La ronda 1 se cortó por el límite de uso hacia las 17:45-17:50 UTC y no hubo
  ninguna corrección. El flujo de la entrega no se llegó a lanzar. Después, ya en local con la GPU del PC, la
  5 se relanzó con hasta cinco rondas («mejórala al máximo»), y la entrega de la 5 se hizo el 10 de diciembre
  con agentes, cada uno en su parte.

**Propuesta 1 · Bajo el agua** ([estado-p1.md](relevo/estado-p1.md) · [diario](analisis-3d/progreso-01.md))

- Hecho (4 etapas; cierre `68d63e8`): piscina 3D trazada por píxel con perspectiva, paredes, Snell, absorción
  y Fresnel con cielo HDRI; superficie simulada en la GPU (gotas, estela del puntero, chapoteo del scroll);
  cáusticas por malla; logo por SDF desde el SVG de la cabecera; entrada de 2,45 s; orillas con dolly; rayos,
  partículas, sombras con máscara de legibilidad; final LED en Contacto; niveles 0-3 con gobernador y
  respaldos AVIF pintados por el motor. Peso: unos 1,8 MB en escritorio y 0,8 MB en móvil.
- Ronda 1: la **técnica terminó** (13 hallazgos: 4 medios y 9 leves; ninguno corregido). La **visual se
  cortó** sin conclusiones; sus medidas están en el anexo marcadas «sin confirmar».

**Propuesta 3 · Del plano a tu casa** ([estado-p3.md](relevo/estado-p3.md) · [diario](analisis-3d/progreso-03.md))

- Hecho (4 etapas; último código `82508b5`, diario `0c49d99`): plano ploteado con plumilla que pasa de cenital
  a perspectiva; obra en 12 fases ligada al scroll con tapas de sección; casa con materiales PBR CC0, vidrio
  con interiores y agua trazada; olivar, cipreses, lavanda y buganvilla procedurales; sol en time-lapse;
  9 fichas con cámara propia; respaldo pintado por el motor. Su revisión de cierre: consola limpia en 60
  cargas, contratos, y simulador y Gantt idénticos a la v1. Peso: unos 4,6 MB en escritorio y 2,6 MB en móvil.
- Ronda 1: **las dos revisiones se cortaron** sin hallazgos escritos. El anexo añade cuatro observaciones del
  relevo (tramo de obra más largo sin documentar, iPhone, contexto WebGL, agua que no responde al toque); la
  del contexto WebGL ya se ha probado y sale bien.

**Propuesta 5 · Tu primer chapuzón** ([estado-p5.md](relevo/estado-p5.md) · [diario](analisis-3d/progreso-05.md))

- **Las 4 etapas** (7 de diciembre; último código `d5ca7cc`, diario `c79aa2d`) y **cinco rondas de revisión
  adversarial y corrección** (9 y 10 de diciembre; la última, `dadd6bc` a `af9b680`, diario `7ceeab9`).
- **Lo que hay ahora:**
  - 30 módulos ES y cielo físico de verano.
  - Agua física sobre gresite en placas.
  - Portada a la altura de los ojos con una grúa de entrada de 3 s.
  - Obra en 8 fases ligada al scroll, con miniexcavadora, doble parrilla de ferralla, gunita e
    impermeabilización.
  - Chapuzón final con corona, gotas y cámara lenta.
  - Configurador vivo con focos LED analíticos (encenderlos ya no congela la página) y «Desde el mar» con la
    lámina del desbordante.
  - Casa con teja árabe, pinares, sierras con laderas y mar abierto.
  - Pósters con movimiento y «quietos».
  - Reposo y escena dormida.
- **Al cerrar la ronda 5,** con la GPU del PC:
  - QA a 1440 y 390, con y sin movimiento reducido, sin errores;
  - contraste AA sobre el 3D;
  - 1,7-3,2 ms por fotograma (mediana) a 1440 y 0,7-1,2 ms a 390.
- **Peso** (`peso.cjs`, 10 de diciembre): en el móvil, 1,87 MB hasta que el 3D está listo y 3,22 MB al final
  (2,50 propios); en escritorio, 2,87 y 7,15 MB.
- **La entrega de la 5, hecha** (10 de diciembre): licencias y créditos, antes y después, índice,
  `compartir.jpg`, README, diario general y relevo.
- **No hay sexta revisión:** lo corregido en la ronda 5 no lo ha mirado un revisor independiente, y el precio
  y los contratos de la v1 no se han vuelto a pasar después de esa corrección. La revisión técnica de la ronda
  5 los dio por buenos: 72 de 72 precios iguales.
- Las rondas una a una, lo verificado y lo pendiente están en el anexo.

**Lo que no está hecho** (10 de diciembre)

- **La 1 y la 3:** se publicaron tal como estaban el 9 de diciembre, por decisión del usuario. Su revisión y
  su parte de la entrega (capturas y textos del índice, antes y después, peso) no siguen.
- **La 5:**
  - la sexta revisión;
  - probarla en un móvil de verdad (Android, e iPhone con Safari), porque solo se ha medido con la GPU del PC;
  - lo que sigue en «Pendiente» de su diario y en el §5 de [estado-p5.md](relevo/estado-p5.md);
  - lo que no convence en las composiciones de antes y después: la corona del chapuzón, las matas y los pinos
    de «Desde el mar», la portada del móvil, la noche con LED y la obra en el paso 3, entre otras.
- **El PR** de `mejora-3d` a `main`, a punto de abrirse. Lo demás de la entrega está en el §1 de
  [estado-entrega.md](relevo/estado-entrega.md).

## 4. Qué falta, en orden

### a) Revisión final y corrección de 1, 3 y 5

Hasta dos rondas por propuesta: revisión visual y técnica adversarial en paralelo (buscan lo que falla), y
después una corrección. Con `tools/relevo/mejora-propuesta.js` o a mano (§5).

1. **El núcleo común, primero y una sola vez** (afecta a las tres; que lo toque solo un agente). **Hecho el 8
   de diciembre** (`3063877`): los iPhone y iPad parten del nivel 2 y el núcleo rehace el PMREM al recuperar el
   contexto WebGL; lo que sigue es cómo estaba el 7 de diciembre.
   - **iPhone en el nivel 1.** `detectarCalidad()` baja un nivel a los móviles con `hardwareConcurrency` ≤ 4 y
     WebKit da 4 (`assets/3d/nucleo3d.js:95-100`). Prueba: el caso `iphone` de
     `tools/verificacion/p1/pw/extra.mjs` (con 4 núcleos y agente de iOS tiene que dar el nivel 2). Solo lee el
     núcleo, así que con `BASE=<URL de la página>` vale para las tres; hoy da el nivel 1 en la 1 y en la 5.
   - **Contexto WebGL perdido y restaurado.** El PMREM del cielo no se rehace (`nucleo3d.js:338`). Probado en
     este relevo con `tools/verificacion/nucleo/contexto.mjs` (SwiftShader, 1440, `?calidad=alta`; el caso
     `contexto` de `extra.mjs` solo vale para la 1):
     - **la 1** vuelve a pintar, pero la parte de arriba de la portada queda casi negra (luma −20,8 %;
       `01-bajo-el-agua/js/agua3d/motor.js:747-760`);
     - **la 5**, en tiempo real, pierde el reflejo del cielo en el mar y el pretil del fondo sale negro
       (−12,7 %); con el reloj fijo (`?t=5`) no vuelve a pintar en 60 s. Nada atiende el evento
       (`05-tu-primer-chapuzon/js/escena/cielo.js:101-135`);
     - **la 3** sale igual que antes: rehace su PMREM (`03-del-plano-a-tu-casa/js/maqueta.js:1727-1741`),
       aunque deja unos 40 avisos `INVALID_OPERATION` en la consola (la 1 deja 4).

     Después del arreglo, repite la prueba en las tres (comandos y lectura del resultado en
     `tools/verificacion/nucleo/LEEME.md`).
   - **Pruebas del núcleo:** el banco de pruebas y 10 pruebas en Node (curvas, `MuelleCritico`, `Linea`,
     `Reloj`, `Gobernador`, `glsl()`, `param()`) están en `tools/verificacion/nucleo/`. Pásalas antes y después
     de tocar `nucleo3d.js`.

   Hazlo tú antes de lanzar las revisiones y apúntalo en los tres diarios y en los tres `estado-pN.md`: los
   agentes de los flujos los leen antes de empezar, y si dos flujos a la vez tocaran el núcleo (sus reglas se
   lo permiten para un fallo claro) chocarían.
2. **Propuesta 1 y propuesta 3 a la vez; la 5 cuando acabe una.** Nunca más de dos flujos a la vez. (La 1 y
   la 3 se publicaron el 9 de diciembre tal como estaban, por decisión del usuario, y no siguen: sus puntos
   quedan como estaban el 7 de diciembre.)
   - **P1:** reutiliza la revisión técnica (`previas.tecnica`, §5). Empieza por los medios 3 (texto blanco sobre
     la coronación clara con scroll rápido, 1,27:1; `01-bajo-el-agua/js/agua3d/glsl.js:832`) y 4 (logo del
     nivel 1 escrito a mano en `01-bajo-el-agua/js/agua.js:136-210`, o corregir la documentación que dice lo
     contrario), sigue con los 9 leves y repite la revisión visual (¿más oscuro que la v1?, banda oscura arriba
     de la portada, salto del nivel 1 al 3D, gresite, lente del LED). Detalle: §4-§5 del anexo.
   - **P3:** decide el tramo de obra largo (`.step--obra` a 280svh y 320svh: `css/styles.css:320` y `:1032`,
     `tramos()` en `js/main.js:345-364`) y si el agua debe responder al toque; anota la decisión en el diario.
     Enganchar el simulador y el Gantt a la maqueta es prioridad media: solo si da tiempo.
   - **P5: hecha** (9 y 10 de diciembre). Cinco rondas de revisión y corrección: el flujo se relanzó con un
     máximo de cinco. Lo que el 7 de diciembre quedaba por hacer se hizo así:
     - los contratos y el precio se pasaron varias veces (la última, en la revisión técnica de la ronda 5);
     - C1-C5 se arreglaron en las rondas 1 y 2;
     - el tope de radiancia se queda, por decisión;
     - el móvil con la obra bajó de ~3,7 MB a ~2,76 MB en la ronda 2. Hoy, con `peso.cjs`, son 2,50 MB
       propios al final.

     Queda:
     - una sexta revisión de lo corregido en la ronda 5, con el precio y los contratos otra vez;
     - un móvil de verdad;
     - lo de «Pendiente» del diario.

     Todo en [estado-p5.md](relevo/estado-p5.md) §3 y §5.

   Al acabar cada flujo, pon tú al día §4-§5 de su `estado-pN.md` con el resultado (commits, qué se corrigió,
   qué se descartó y por qué, qué queda) y guárdalo con `tools/nube/guardar.sh "…" docs/relevo/estado-pN.md`:
   para los agentes de los flujos, `docs/relevo/` es de solo lectura.

**Terminado cuando**, para cada propuesta:

- la última ronda (visual y técnica) no deja hallazgos graves ni medios abiertos, o se han hecho las dos
  rondas y lo que queda está explicado en el diario y lo estará en el PR; los leves, corregidos o apuntados en
  «Pendiente» del diario con su motivo;
- cada corrección está guardada con su commit y anotada en el diario («Decisiones» y «Pendiente»), y el §4-§5
  de su `estado-pN.md` está al día;
- sigue en pie lo que no se puede romper: QA limpia a 1440 y 390, con `--reduced-motion` y sin WebGL
  (`?nivel=0` en la 1 y la 3, `?sin3d` en la 5); contratos de la v1 (P1: `window.Agua` y ganchos; P3:
  simulador y Gantt idénticos a la v1 con `tools/verificacion/p3/qa/comparar-sim.py`; P5: precio idéntico con
  `tools/verificacion/p5/pw/precio.mjs` y `profundidad()` igual con
  `tools/verificacion/p5/herr/profundidad.mjs`); ningún hash prohibido; capturas miradas a ojo.

### b) La entrega

> **10 de diciembre de 2026:** hecha para la 5 y lo común, salvo el PR, que está a punto de abrirse. Estado
> punto por punto en el §1 de [estado-entrega.md](relevo/estado-entrega.md). La parte de la 1 y la 3 no se
> hace: se publicaron tal como estaban.

Sigue los pasos 1-11 de [estado-entrega.md](relevo/estado-entrega.md) (o lanza `tools/relevo/entrega.js`):

1. **Licencias:** auditoría final del diff; crear `assets/3d/CREDITOS-CODIGO.md` y enlazarlo desde el README
   y desde `assets/3d/CREDITOS.md`, bajo una sección `## Recursos propios` que hay que crear al final: es lo
   único escrito a mano que conserva `tools/recursos3d.py` al regenerar ese archivo.
2. **Peso:** `tools/relevo/peso.cjs`, v1 y ahora, escritorio y móvil, en el índice y las cinco propuestas; con
   eso, la fila «Peso en el móvil» de `index.html`.
3. **Capturas y textos del índice** de la 1, la 3 y la 5; después `assets/compartir.jpg` (con
   `tools/compartir.html`) y las filas del README.
4. **Antes y después** en `docs/capturas-mejora-3d/` con `tools/relevo/componer.py` y su `README.md`. Las
   recetas de la v1 marcadas «antes: sí» ya se probaron y se miraron.
5. **QA final y privacidad** (pasos 7 y 8) y **diario general** de las etapas 2-4, la revisión y la entrega en
   [traspaso-3d.md](traspaso-3d.md) §10 (paso 9).
6. **PR** (paso 10), con `gh api` porque en la nube `gh pr` no funciona, una sola vez y después de comprobar que
   no hay ya uno abierto desde `mejora-3d`:

   ```bash
   gh api repos/CristianDev994/aquareforma-propuestas/pulls -f title='…' -f head=mejora-3d -f base=main -F body=@cuerpo.md
   ```

   Si la llamada se rechaza (403 o 404 del proxy o de permisos), no insistas: deja título y cuerpo en
   `/tmp/aqf-bloc/entrega/` y créalo desde la tarjeta de cambios de la sesión, o pide al usuario que lo cree con
   ese cuerpo. Hasta hoy solo se ha probado la lectura (`GET …/pulls`), nunca la creación.

   El cuerpo lleva, en español claro: qué cambia; capturas de antes y después (URL raw fijadas al SHA); peso
   añadido por propuesta; fps (en la nube no hay GPU: dilo y da lo medible, como llamadas de dibujo,
   triángulos y peso por nivel); créditos; lo que no se ha podido verificar (móvil real, Safari e iPhone, fps
   con GPU); y las notas de licencias, con la recomendación de un proveedor comercial de teselas para el mapa
   de OpenStreetMap de la propuesta 4, manteniendo la atribución. Si el iPhone sigue en el nivel 1, dilo. No
   repitas el mensaje equivocado del commit `c272833`. Termina con las líneas de atribución de PR que indique
   el entorno de tu sesión. **No fusiones.**
7. **Cuéntaselo al usuario** (paso 11): el enlace, qué cambia, el peso y lo que tiene que comprobar él en su
   PC con GPU y en el móvil (`?debug`), Safari e iPhone incluidos.

**Terminado cuando** las 15 filas del §1 de `estado-entrega.md` están hechas, el PR está abierto con todo lo
anterior y sus imágenes dan 200, `main` sigue igual y el usuario tiene el enlace.

### c) Opcional: peticiones de herramientas

- `@media print` en `assets/propuesta-nav.js` (el selector sale en todas las hojas al imprimir).
- `tools/linkcheck.mjs`: saltar `preconnect` y `dns-prefetch` y las bases de CDN acabadas en `/`, y salir con 1
  si hay rotos (hoy sale con 0). Los 5 falsos positivos ya están en «Falsos positivos conocidos» de
  `tools/README.md`.
- `tools/qa-shot.mjs --teclas=Tab,Enter,Escape` con teclas de verdad (CDP).
- `tools/nube/captura.sh`: avisar, y esperar más, si no consigue el cerrojo.
- Pasar `01-bajo-el-agua/herramientas/respaldos.js` y `.py` a `tools/`.

## 5. Cómo trabajar en la nube

- **Máquina:** 4 vCPU y sin GPU. Chrome pinta WebGL con SwiftShader, a 1-2 s por fotograma: los fps no valen
  y el aspecto se juzga con capturas. Sin parámetros el detector da el nivel 1 («WebGL por software»): usa
  `?calidad=alta` (nivel 3) a 1440 y `?calidad=media` (nivel 2) a 390.
- **Captura determinista:**

  ```bash
  tools/nube/captura.sh "http://127.0.0.1:8000/05-tu-primer-chapuzon/?calidad=alta&t=5&limpio" /tmp/aqf-bloc/p05/portada \
    --widths=1440 --no-scroll --wait=1500 --eval-file=tools/nube/esperar-3d.js     # mira /tmp/aqf-bloc/p05/portada/1440-eval.jpg
  ```

  Reloj fijo: `t=7.3` en la 1, `t=8` en la 3 y `t=5` en la 5. Para bajar a una sección,
  `&ir=<id>:<desplazamiento>` con `--eval-file=tools/nube/ir.js --wait=3000`. Los estados de cada propuesta,
  en el §7 de su anexo; la v1 no tiene parámetros y se lleva a cada momento con `tools/relevo/clic-v1.js`.
- **Cerrojos:** `/tmp/aqf-chrome.lock`, un Chrome cada vez. `captura.sh` espera 420 s y, si no consigue
  turno, sale sin captura y sin avisar: comprueba siempre que exista el `report.json` y la imagen nueva. Para
  Playwright u otro Chrome, esta es la receta de referencia: `flock -w 3600 /tmp/aqf-chrome.lock timeout 900
  node …` (`timeout 1800` para tandas largas, como `peso.cjs` con seis páginas; los lotes de más de una hora,
  como `tools/verificacion/p1/pw/lote2.sh`, ya toman el cerrojo en cada paso). Los LEEME de
  `tools/verificacion/` traen las esperas que usó cada agente (de 420 a 3600 s): si dudas, usa esta.
  `/tmp/aqf-git.lock` es de `guardar.sh`.
- **Guardar:** `tools/nube/guardar.sh "Mensaje en español" <rutas>` hace commit solo de esas rutas, empuja la
  rama actual con reintentos y se niega en `main`. Antes, `node --check` de lo que hayas tocado y el
  `git grep` de hashes prohibidos (paso 1.2 de `estado-entrega.md`). Nunca `git add -A`, `git stash` ni
  `git reset` sobre trabajo ajeno.
- **Gancho de parada:** al acabar cada turno, el entorno pide confirmar y empujar lo que haya sin commit.
  Hazlo con `guardar.sh` y rutas concretas, después de esas dos comprobaciones.
- **`/tmp/aqf-bloc`:** salidas y capturas. Se pierde al cerrar el contenedor: lo que valga, al repositorio;
  las salidas, nunca dentro del repositorio.
- **Límite de uso:** ventana de 5 horas. Tres flujos a la vez la agotaron en unas 3 horas, y el trabajo se
  cortó dos veces (hacia las 07:51 y las 17:45 UTC). Lanza como mucho dos flujos, guarda por subtarea y,
  antes del corte, para en un punto seguro y apunta dónde te has quedado en el §1 de
  `docs/relevo/estado-entrega.md` (o en el PR, si ya existe).
- **GitHub:** `gh pr` y GraphQL no pasan el proxy; `gh api` (REST) sí. El PR se crea con `gh api` (§4 b, punto 6).

**Orquestación** (detalle en [tools/relevo/LEEME.md](../tools/relevo/LEEME.md)):

- **Con la herramienta Workflow:** `tools/relevo/mejora-propuesta.js` con `{id:'p1', desde:4, previas:{tecnica:
  <el contenido de tools/relevo/revision-tecnica-p1-ronda1.json>}}` y, a la vez, `{id:'p3', desde:4}`; la 5,
  `{id:'p5', desde:4}`, cuando termine una. Al final, `tools/relevo/entrega.js` con `{resultados:{p1,p3,p5},
  atribucionPR}`. **Nunca `desde:0`**: rehace las cuatro etapas, que son horas. Ensayo en seco, sin lanzar
  agentes: `node tools/relevo/ensayo.mjs tools/relevo/mejora-propuesta.js '{"id":"p1","desde":4}'`. Si se
  corta en la misma sesión, `resumeFromRunId`; en otra, relanza con `desde:4` y pasa en `previas` las
  revisiones que hubieran terminado.
- **Sin Workflow:** `node tools/relevo/ensayo.mjs <guion> '<args>' --prompts=/tmp/aqf-bloc/encargos.json`
  saca los encargos en orden y con las variables puestas. Lánzalos con subagentes o hazlos tú, con los
  scripts de `tools/verificacion/pN/` y las recetas de cada anexo.
- **Para gastar menos:** `rondas: 1`, la revisión técnica de la 1 reutilizada y la entrega en cuanto acaben
  las propuestas. Que cada revisor vaya escribiendo sus hallazgos en un archivo: así no se pierden si se corta
  (la visual de la 1 se perdió entera tras más de 104 minutos).

## 6. Trampas conocidas

- **Dos Chrome a la vez** se estorban, y las capturas que esperan el cerrojo se cansan sin avisar. En la
  ronda 1 un revisor además sobrescribió el lote de otro: cada uno en su carpeta de `/tmp/aqf-bloc`.
- **Juzgar el nivel equivocado:** sin `?calidad=` la nube enseña el nivel 1.
- **`?t` y `?congelar`** congelan también el agua, el gobernador y las transiciones, que pasan de golpe. El
  reposo, el chapoteo y la ola de teselas solo se ven en tiempo real; `?chapuzon` (5) solo con el reloj fijo;
  `?etapa` por encima de 0,035 (3) salta la entrada.
- **Instantáneas del coordinador con código a medias:** `7d2eb9c`, `b6d0003`, `902aad0` y `6408ded`; en la 5,
  `e0d1ed5` deja el nivel 1 en blanco hasta `44f314e`. No captures ni compares sobre ellas.
- **Esperas de captura:** con SwiftShader las fotos diferidas de la 1 no llegan a pintarse
  (`tools/verificacion/p1/eval/fotos.js`); la primera captura de la 5 a 1440 sale con la obra a medias
  (`--settle=5000`); el precio de la 5 se lee a los 900 ms (la cifra corre 420 ms).
- **Foco y teclado en Chrome sin pantalla:** el foco por código no activa `:focus-visible` (copia sus reglas a
  una clase `.qa-foco`), un `KeyboardEvent` sintético no cierra un `<dialog>` (usa `requestClose()`) y
  `qa-shot` no manda teclas de verdad.
- **Maqueta de la 3:** un `resize` no pide fotograma (usa `aqf:stage`); `AQF.maqueta3d`, igual que `AQF_P5` en
  la 5, solo existe con `?debug`. Un PMREM hecho a mano con `DataTexture` necesita `flipY: true`.
- **Partículas de la 1:** sin `DoubleSide` no salen (el fallo que arregló `6241520`).
- **`linkcheck`** sale con 0 aunque haya rotos: lee las líneas `BROKEN`. Sobre todas las páginas marca 5 falsos
  positivos conocidos: los `preconnect` a `fonts.googleapis.com` y `fonts.gstatic.com`, la base
  `cdn.jsdelivr.net/npm/` de `assets/3d/importmap.js`, el `url(#n)` del CSS de la propuesta 2 y el prefijo
  `images.unsplash.com/photo-` que compone la propuesta 4. Con una sola propuesta salen menos.
- **Recursos ya mirados y descartados** (no volver a añadirlos con `recursos3d.py --anadir`): `cement_bag` y
  `compost_bag_02` (marca), `garden_sprinkler_01` (posible logotipo), `lifebuoy` (texto), `Bricks088` (parece
  una celosía; se usa `Bricks092`), y `wooden_bucket_01`, `mid_century_lounge_chair` y `trowel_01` (no encajan).
  Detalle en [`docs/relevo/resultados/resultados-base.json`](relevo/resultados/resultados-base.json).
- **GSAP en el traspaso:** `docs/traspaso-3d.md` §5 y §6 aún lo recomiendan, pero se descartó por licencia
  (§2): usa las curvas, `Linea` y el reloj del núcleo.
- **La v1 de la 3 y la 5** carga three de jsDelivr: sin red completa su 3D no sale y esa captura no vale.
- **Datos de contacto en las salidas** de `tools/verificacion/p3/eval/sim.js` y `eval/pequenos.js`: no los
  copies a documentos ni al PR.
- **El mensaje del commit `c272833` está mal** (la portada de la 5 no volvió a su coste anterior): la cifra
  buena está en el diario de la 5.

## 7. Mapa de los archivos del relevo

| Ruta | Qué es |
|---|---|
| `docs/relevo-3d.md` | Este documento: el punto de entrada |
| [docs/relevo/estado-p1.md](relevo/estado-p1.md) | P1: hecho, verificado, los 13 hallazgos de la técnica 1, la visual sin confirmar, pendiente, recetas de captura, coste y peso, trampas |
| [docs/relevo/estado-p3.md](relevo/estado-p3.md) | P3: lo mismo, con las observaciones del relevo (la del contexto WebGL, ya probada) |
| [docs/relevo/estado-p5.md](relevo/estado-p5.md) | P5, estado final (10 de diciembre): hecho por etapa y por ronda (cinco), lo verificado y lo que no, pendiente, peticiones, recetas de captura, coste con la GPU del PC, peso, archivos y trampas |
| [docs/relevo/estado-entrega.md](relevo/estado-entrega.md) | La entrega: lista comprobada con git (al día a 10 de diciembre) y pasos 1-11 con comandos, recetas de antes y después y peticiones abiertas de los diarios |
| [docs/capturas-mejora-3d/](capturas-mejora-3d/README.md) | Antes y después de la 5 para el PR: nueve composiciones y su índice (título, pie, las dos URL de cada una y lo que aún no convence) |
| [docs/relevo/resultados/](relevo/resultados/LEEME.md) | Informes finales de los agentes en JSON: la base (núcleo y recursos), cada etapa de 1, 3 y 5 y la revisión técnica 1 de la P1 |
| [tools/relevo/](../tools/relevo/LEEME.md) | Guiones de orquestación (`mejora-propuesta.js`, `entrega.js`, `ensayo.mjs`), `peso.cjs`, `componer.py`, `clic-v1.js` y `revision-tecnica-p1-ronda1.json` |
| [tools/verificacion/p1/](../tools/verificacion/p1/LEEME.md), [p3/](../tools/verificacion/p3/LEEME.md), [p5/](../tools/verificacion/p5/LEEME.md) | Scripts de verificación de cada propuesta, con su `LEEME.md`; `comprobar.sh` revisa la sintaxis sin Chrome |
| [tools/verificacion/nucleo/](../tools/verificacion/nucleo/LEEME.md) | El núcleo común: banco de pruebas en el navegador, 10 pruebas en Node (`unidad.mjs`), traza del gobernador y prueba de pérdida y restauración del contexto WebGL para la 1, la 3 y la 5 (`contexto.mjs`) |
| [docs/analisis-3d/](analisis-3d/progreso-01.md) | Diarios `progreso-01.md`, `progreso-03.md` y `progreso-05.md` (la memoria completa de cada propuesta) y los análisis de la v1 (`01-…`, `03-…` y `05-….md`) |
| [docs/traspaso-3d.md](traspaso-3d.md) | El encargo, «terminado», el plan por propuesta, el entorno y el diario general (§10) |
| [tools/README.md](../tools/README.md) y `tools/nube/` | `qa-shot.mjs`, `linkcheck.mjs`, `recursos3d.py`, `vendor.mjs`; `guardar.sh`, `captura.sh`, `esperar-3d.js` e `ir.js` |
| `assets/3d/` | Núcleo, importmap, recursos CC0, `recursos.json` y `CREDITOS.md` (compartido por las tres propuestas) |

La carpeta temporal de la sesión anterior y las transcripciones de sus flujos se pierden con su contenedor: lo
que servía está en `tools/relevo/`, `tools/verificacion/` y `docs/relevo/resultados/`.
