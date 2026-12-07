export const meta = {
  name: 'entrega-mejora-3d',
  description: 'Entrega de la mejora 3D: capturas de antes y después, peso, licencias y créditos, índice, revisión final y cuerpo del PR',
  whenToUse: 'Cuando los flujos de mejora de las propuestas 1, 3 y 5 hayan terminado',
  phases: [
    { title: 'Material', detail: 'antes y después por propuesta, peso, licencias, índice' },
    { title: 'Revisión final', detail: 'QA técnica y revisión visual de toda la entrega' },
    { title: 'Corrección' },
    { title: 'PR', detail: 'redactar, verificar y corregir el cuerpo del PR' },
  ],
}

// Relevo: copia para una sesión nueva del flujo de entrega (tarea 5), que no se llegó a lanzar. Instrucciones
// en tools/relevo/LEEME.md y estado y paso a paso en docs/relevo/estado-entrega.md. Argumentos (opcionales):
//   resultados    resumen de cómo acabaron las revisiones y correcciones de cada propuesta: { p1, p3, p5 },
//                 texto u objeto pequeño (se recorta con el resto del material a 30 000 caracteres)
//   atribucionPR  las líneas de atribución de PR que indique el entorno de la sesión que lo cree (texto); sin
//                 ellas, el cuerpo del PR acaba con el marcador <!-- ATRIBUCION --> y el coordinador lo sustituye
//   bloc          carpeta de trabajo (por defecto /tmp/aqf-bloc; no se sube)
//   antes         copia de trabajo de la v1 servida en el 8001 (por defecto /tmp/aqf-antes)
//   repo          ruta del clon. Por defecto /home/user/aquareforma-propuestas: si el clon está en otra ruta,
//                 cambia esta constante o pasa args.repo
const REPO = (args && args.repo) || '/home/user/aquareforma-propuestas'
const SCRATCH = (args && args.bloc) || '/tmp/aqf-bloc'
const ANTES = (args && args.antes) || '/tmp/aqf-antes'
const ENT = `${SCRATCH}/entrega`
const COMPONER = `${REPO}/tools/relevo/componer.py`
const resultadosMejora = (args && args.resultados) || {}
const atribucionPR = (args && typeof args.atribucionPR === 'string' && args.atribucionPR.trim()) || ''
const pieDelPR = atribucionPR
  ? `Y termina EXACTAMENTE con las líneas de atribución de PR que indique el entorno de la sesión que lo cree, que son estas (cópialas tal cual, precedidas de una línea vacía):\n${atribucionPR}`
  : 'Y termina con las líneas de atribución de PR que indique el entorno de la sesión que lo cree: como no te las han pasado, deja como última línea, sola, el marcador <!-- ATRIBUCION --> (el coordinador lo sustituirá por ellas antes de crear el PR). No escribas ningún enlace de sesión.'

const recorta = (x, n) => { const t = typeof x === 'string' ? x : JSON.stringify(x, null, 1); return t.length > n ? t.slice(0, n) + '\n…(recortado)' : t }

const comun = `
Eres parte del equipo que entrega la mejora del 3D de las propuestas 1, 3 y 5 de la web de Aquareforma (reformas de viviendas y piscinas en la provincia de Málaga). Repositorio ${REPO}, rama mejora-3d (ya activa). Ya tienes CLAUDE.md cargado. Los flujos de mejora de las tres propuestas (cuatro etapas, revisión y corrección) YA HAN TERMINADO: su trabajo está guardado en la rama y cada una tiene su diario en docs/analisis-3d/progreso-0N.md (qué se hizo, decisiones, «Cómo capturar cada estado», «Coste y peso por nivel», «Créditos de código», «Pendiente»); el estado de cada propuesta y de la entrega en el relevo entre sesiones está en docs/relevo/ (estado-p1.md, estado-p3.md, estado-p5.md y estado-entrega.md, con el paso a paso de esta entrega). Ahora toca preparar la entrega para el usuario (un diseñador web) y para Diego (el dueño de la empresa): un PR de mejora-3d a main con capturas de antes y después.

Encargo del usuario, con sus palabras: «pulir al máximo el 3D y las animaciones de las propuestas 1, 3 y 5, con el máximo realismo y animaciones espectaculares… entrégalo como PR con capturas de antes y después; no toques main sin mi visto bueno. También encárgate de ir con pies de plomo para las licencias. Esta web está enfocada para una empresa que la usará para que encuentren los clientes a la empresa y comunicarse con la empresa y ofrecer un servicio utilizándola como medio de comunicación; las licencias que prohíban el uso para esto no las uses».

Lee antes docs/traspaso-3d.md §4, §7, §8 y §10 (el diario general) y docs/relevo/estado-entrega.md.

ENTORNO
- Servidores: la versión actual en http://127.0.0.1:8000/ (raíz del repositorio) y la versión entregada a Diego (v1: etiqueta v1-entregada, commit 5332020) en http://127.0.0.1:8001/ (copia de trabajo en ${ANTES}). Si alguno no responde, arráncalo: (cd ${REPO} && nohup python3 -m http.server 8000 --bind 127.0.0.1 >/dev/null 2>&1 &) y (cd ${ANTES} && nohup python3 -m http.server 8001 --bind 127.0.0.1 >/dev/null 2>&1 &). Si ${ANTES} no existe: git -C ${REPO} fetch -q origin tag v1-entregada && git -C ${REPO} worktree add --detach ${ANTES} v1-entregada. En la v1, las propuestas 3 y 5 cargan three.js de cdn.jsdelivr.net (y la 4, Leaflet): sin esa red su 3D no arranca y el «antes» saldría mal (node tools/nube-comprobar.mjs lo dice).
- No hay GPU: WebGL va por SwiftShader, muy lento (1-2 s por fotograma). Juzga por capturas, nunca por fps. Captura siempre con tools/nube/captura.sh (mismos argumentos que tools/qa-shot.mjs; hace cola con un cerrojo porque solo hay 4 CPU) y pon timeout 600000 al Bash; si no consigue el turno en 7 minutos sale sin captura y sin avisar: comprueba siempre que la imagen existe y es nueva. Cualquier otro Chrome o Playwright que lances, envuélvelo en el mismo cerrojo: flock -w 3600 /tmp/aqf-chrome.lock timeout 900 node … (receta de docs/relevo-3d.md §5; timeout 1800 para tandas largas como peso.cjs). Trabaja en ${SCRATCH} (créala con mkdir -p; no se sube).
- Estados deterministas: las propuestas nuevas aceptan ?calidad=alta (nivel 3), ?t= (congela el tiempo) y parámetros propios (en «Cómo capturar cada estado» de su diario); --eval-file=tools/nube/esperar-3d.js espera a que el 3D avise de que está listo, y tools/nube/ir.js además baja a una sección (?ir=1200, ?ir=<id> o ?ir=<id>:-150). Con --no-scroll, <ancho>-00.jpg sale donde dejó la página el --eval-file (igual que <ancho>-eval.jpg). Sin forzar, SwiftShader da el nivel 1: para ver lo que vería un ordenador con GPU, ?calidad=alta. La v1 no tiene esos parámetros: espera más (--wait=8000 o más) y comprueba en la captura que la escena está cargada y quieta.
- Mira cada imagen que generes con Read: los números no ven si algo es feo.
- Si una sesión anterior se cortó a medias, parte de tu trabajo puede estar ya en la rama: antes de empezar mira git log --oneline -20 y lo que ya exista (docs/capturas-mejora-3d/, assets/capturas/, assets/compartir.jpg, assets/3d/CREDITOS-CODIGO.md, la casilla de tu parte en docs/relevo/estado-entrega.md). Lo que esté hecho y bien, compruébalo y no lo rehagas; complétalo.
- Git: guarda con tools/nube/guardar.sh "Mensaje en español" <rutas> (commit solo de esas rutas y push a mejora-3d, con cerrojo). Nunca git add -A, git stash, git reset, git checkout de archivos ajenos ni nada sobre main. Hay otros agentes trabajando a la vez en otras partes de la entrega: toca solo lo tuyo.
- Contenido: ningún texto, cifra, precio, plazo, premio o dato que no salga de docs/contexto.md; las fotos son de ejemplo y los renders 3D son ilustrativos, nunca obras de Diego; español de España, con el tono de Diego (cercano y técnico) en lo que lea Diego. No pongas en ningún archivo, commit ni texto el nombre ni la versión del modelo de IA, ni direcciones de correo, ni rutas de esta máquina en archivos servidos (las líneas de atribución estándar que tools/nube/guardar.sh añade a cada commit son la única excepción).
- Tu respuesta final es un dato para el coordinador: rellena el esquema con precisión.`

const PROPS = [
  {
    id: '1', n: '01', carpeta: '01-bajo-el-agua', nombre: 'Bajo el agua',
    sugerencia: 'la portada a 1440 y a 390; el paso por una orilla (una sección seca que tapa el agua); una sección honda con tarjetas flotando y su sombra en el fondo; una gota con su corona y su anillo de luz; y en móvil, además de la portada, una sección. Tira de fotogramas: la entrada (la gota que cae, la corona, el anillo y el logo).',
  },
  {
    id: '3', n: '03', carpeta: '03-del-plano-a-tu-casa', nombre: 'Del plano a tu casa',
    sugerencia: 'el plano del principio; una fase de obra espectacular (ferralla, gunitado o llenado); la casa terminada a la luz de la tarde; la cámara de una ficha (la piscina); y en móvil la portada y una fase de obra. Tira de fotogramas: la casa que se levanta (plano → obra → casa terminada).',
  },
  {
    id: '5', n: '05', carpeta: '05-tu-primer-chapuzon', nombre: 'Tu primer chapuzón',
    sugerencia: 'la portada; la vista «A ras de agua»; una fase de la obra; el configurador con otra forma o acabado; la noche con las luces LED; el chapuzón final; y en móvil la portada y el chapuzón. Tira de fotogramas: el chapuzón.',
  },
]

const promptAntesDespues = (p) => `${comun}

TU PARTE: CAPTURAS DE ANTES Y DESPUÉS DE LA PROPUESTA ${p.n} · «${p.nombre}» (carpeta ${p.carpeta}/).
Objetivo: que el usuario y Diego vean de un vistazo, en el PR, cuánto han mejorado el 3D y las animaciones, con pares justos (mismo momento, misma posición de la página y mismo ancho) entre la v1 (8001) y la actual (8000).

1. Lee docs/analisis-3d/progreso-${p.n}.md entero (sobre todo «Hecho por etapa», «Cómo capturar cada estado» y «Coste y peso por nivel») y la parte de esta propuesta en docs/relevo/estado-entrega.md (momentos propuestos y URL). Mira cómo era la v1: no hay capturas de partida guardadas, sácalas tú del 8001 con tools/nube/captura.sh "http://127.0.0.1:8001/${p.carpeta}/?limpio" ${ENT}/antes-qa/p${p.n} --widths=1440,390 --shots=8 --wait=8000 (y lo mismo con --reduced-motion en ${ENT}/antes-qa/p${p.n}-rm) y míralas.
2. Elige entre 5 y 7 pares (3-5 de escritorio y 2 de móvil). Sugerencia: ${p.sugerencia} Cada momento tiene que existir en la v1 (misma sección o posición de la página) para que el par sea justo; si un estado nuevo no tiene equivalente (p. ej. una fase que antes no existía), compáralo con lo que la v1 enseñaba en esa misma posición y dilo en el pie.
3. Después (8000): escritorio a 1440 con ?calidad=alta&limpio y los parámetros deterministas del diario, con tiempos ?t= en los que el momento luzca; móvil a 390 con el nivel que tendría un móvil de gama media según el diario (si no lo fija, fuérzalo con ?calidad= y dilo en el pie), también con ?limpio. Antes (8001): la misma página de la v1 con ?limpio (y ?ir=… con tools/nube/ir.js para la posición, o --eval-file=tools/relevo/clic-v1.js si hay que pulsar algo: vista, forma, luces LED, modo o ficha; recetas probadas en docs/relevo/estado-entrega.md, paso 6), con espera generosa. Las dos capturas de cada par, con la misma ventana y la misma posición del DOM.
4. Composiciones, todas con el mismo estilo, con el script común (no escribas otro): python3 -I ${COMPONER} --help. Escritorio: «vertical» (antes encima, después debajo, a 1200 × 750); móvil: «lado» (las dos de 390 × 844 una junto a otra); y UNA «tira» de 4 fotogramas de la animación más espectacular de la propuesta (solo después, tiempos ?t= fijos rotulados). El título de cada composición, corto y claro (p. ej. «Portada · escritorio 1440 px»).
5. Guárdalas en ${REPO}/docs/capturas-mejora-3d/ con nombres p${p.id}-<momento>-1440.jpg, p${p.id}-<momento>-390.jpg y p${p.id}-animacion.jpg (momento en minúsculas, sin tildes, con guiones). Mira cada composición con Read: si el «antes» salió en blanco, a medio cargar o en otra posición, o si el «después» enseña algo que no se vería en una visita normal (algo a medio cargar, un fotograma raro), rehazla.
6. Guarda con tools/nube/guardar.sh "Capturas de antes y después de la propuesta ${p.n} para el PR" ${REPO}/docs/capturas-mejora-3d/p${p.id}-*.jpg (solo tus archivos).
En la respuesta, por cada composición: archivo, título, pie de una o dos frases que diga qué mirar (qué ha mejorado, sin exagerar ni jerga) y las URL exactas que capturaste. Señala también cualquier defecto visual que hayas visto en la versión nueva aunque no te toque arreglarlo (la propuesta no es tuya: no la modifiques).`

const promptPeso = `${comun}

TU PARTE: EL PESO, ANTES Y DESPUÉS. NO modificas archivos del repositorio: scripts y resultados en ${ENT}/peso/.
Mide lo que descarga cada página en la v1 (8001) y en la actual (8000), para el PR y para la fila «Peso en el móvil» de la tabla del índice.
1. Usa tools/relevo/peso.cjs (comandos exactos en docs/relevo/estado-entrega.md, paso 2), que ya hace lo que sigue; si necesitas otra cosa, cópialo a ${ENT}/peso/ y cámbialo allí. Es un script de Playwright (ejecútalo con flock -w 3600 /tmp/aqf-chrome.lock timeout 1800 node …) que, por cada página, registre todas las respuestas (URL, tipo, bytes del cuerpo, origen propio o externo) en dos momentos: (a) carga inicial: hasta que el 3D avise de que está listo (window.AQF3D.listoPromesa o el evento aqf3d:listo; en la v1, en la 2, la 4 y el índice: load + 8 s) y (b) total: tras recorrer la página entera despacio hasta abajo y esperar a que la red esté quieta (las propuestas cargan recursos por fases al bajar).
2. Perfiles: escritorio 1440 × 900 (en la actual con ?calidad=alta, lo que tendría un ordenador con GPU) y móvil 390 × 844 con táctil, isMobile y userAgent de móvil (en la actual, el nivel que tendría un móvil de gama media según los diarios; dilo). Las cinco propuestas en las dos versiones (la 2 y la 4 no cambian: sirven de referencia) y el índice.
3. Bytes como los serviría GitHub Pages: los archivos de texto (html, css, js, mjs, json, svg…) van comprimidos con gzip y el servidor local no comprime: calcula su tamaño con gzip nivel 6. Los binarios (jpg, webp, avif, png, hdr, ktx2, glb, woff2…), tal cual. Separa propio y externo (Google Fonts, Unsplash…): si lo externo no carga en la nube, dilo y compara solo lo propio.
4. Contrasta con «Coste y peso por nivel» de cada diario y explica las diferencias.
5. Propón la fila «Peso en el móvil» (Ligero, Medio o Alto) para 1, 3 y 5 con un criterio explícito con el que la 2 y la 4 sigan en Ligero; si con tus datos no cuadra, no cambies nada y dilo.`

const promptLicencias = `${comun}

TU PARTE: LICENCIAS Y CRÉDITOS (auditoría con pies de plomo).
La web es de una empresa: todo lo que se sirva tiene que poder usarse comercialmente. Permitido: código propio; MIT, BSD, Apache-2.0, Zlib, ISC, CC0 o dominio público, citado. Prohibido: Shadertoy (CC BY-NC-SA por defecto), tutoriales o blogs sin licencia explícita, StackOverflow sin atribución (CC BY-SA), GSAP, EZ-Tree, cualquier licencia NC, ND o copyleft que obligue a abrir la web, los hashes fract(sin(x)*43758.5453…) y fract(p*vec2(…)); p += dot(p, p+…), y recursos que no sean CC0.
1. Inventario de lo cambiado desde v1-entregada (git diff --name-status v1-entregada..HEAD). Por cada binario nuevo o cambiado (imágenes, HDR, texturas, modelos, atlas, pósters, respaldos, fuentes): ¿de dónde sale? Si es un recurso descargado, que esté en assets/3d/recursos.json y en assets/3d/CREDITOS.md con su licencia CC0 comprobada; si lo genera el motor o un script (pósters, respaldos, ruido azul), que conste con qué.
2. Código: busca en todo lo que se sirve (no en node_modules; vendor/ aparte) los patrones prohibidos, comentarios que citen Shadertoy, blogs o StackOverflow, «adapted from», «based on», «port of», URL de terceros, y bloques de GLSL o JS que parezcan copiados (estilo o idioma distinto del resto…). Comprueba que cada técnica publicada que se reimplementa está citada en el código y en «Créditos de código» de los diarios (progreso-01, 03 y 05): cáusticas por razón de áreas («WebGL Water», Evan Wallace, MIT), SDF por la transformada de distancias de Felzenszwalb y Huttenlocher, interior mapping (Joost van Dongen, 2008), Reflector de los ejemplos de three.js (MIT), PCSS, olas de Gerstner, el hash lowbias32 y las demás que encuentres. Verifica la licencia real de cada fuente citada (si la red lo permite, en su repositorio o página; si no, dilo).
3. vendor/: que cada librería lleve su licencia y su aviso de copyright (three MIT, postprocessing Zlib, n8ao CC0), que vendor/versiones.json cuadre con lo que hay y que lo servido no incluya nada con otra licencia (revisa las cabeceras de los addons de three que se usan de verdad, p. ej. con grep de «examples/jsm» en las propuestas y el núcleo).
4. Fuentes y fotos: que no haya fuentes nuevas sin licencia OFL o similar y que las fotos de ejemplo sigan siendo las de assets/imagenes.json (Unsplash), con su crédito.
5. Crea assets/3d/CREDITOS-CODIGO.md (español, claro): librerías (nombre, versión, licencia, archivo de licencia), técnicas reimplementadas por propuesta y en el núcleo (técnica, autoría, fuente, licencia o «técnica publicada, implementación propia») y generadores propios (scripts de tools/). Enlázalo desde assets/3d/CREDITOS.md con una línea arriba. Si a un código le falta la cita, añádela como comentario (solo eso); si hay código que haya que reescribir por licencia, NO lo reescribas: descríbelo con archivo:línea como «grave».
6. Propuesta 4 (no se toca su código): mira cómo carga el mapa (librería y teselas) y si da la atribución que pide OpenStreetMap. Escribe una recomendación breve para el PR: los servidores de teselas de la OSMF tienen una política de uso (operations.osmfoundation.org/policies/tiles/; si la red lo permite, léela y cita lo que dice) sin garantías y que prohíbe el uso intensivo, así que para la web de una empresa conviene un proveedor de teselas comercial (con plan gratuito o de pago) o teselas propias, manteniendo la atribución de OpenStreetMap.
Guarda con tools/nube/guardar.sh "Créditos del código de la mejora 3D y auditoría de licencias" assets/3d/CREDITOS-CODIGO.md assets/3d/CREDITOS.md (más, ruta a ruta, los archivos en los que hayas añadido una cita). No toques README.md ni index.html (son de otro agente).`

const promptIndice = (peso) => `${comun}

TU PARTE: EL ÍNDICE PARA DIEGO (index.html de la raíz), LA IMAGEN PARA COMPARTIR Y EL README.
Peso medido por otro agente (para la fila «Peso en el móvil»): ${recorta(peso, 7000)}
1. Capturas del índice (traspaso §7.5): para 1, 3 y 5, escritorio y móvil, en dos tandas por propuesta (la calidad cambia): tools/nube/captura.sh "http://127.0.0.1:8000/0N-…/?limpio&calidad=alta&<parámetros>" ${ENT}/indice/pN-1440 --widths=1440 --no-scroll --wait=3000 --eval-file=tools/nube/esperar-3d.js y lo mismo con calidad=media, --widths=390 y ${ENT}/indice/pN-390 (calidad=alta es lo que vería un ordenador con GPU; calidad=media, el nivel 2, un móvil de gama media). Los parámetros de cada propuesta están en docs/relevo/estado-entrega.md. Que enseñen la portada como la vería Diego, con ?t= en un momento bonito (los diarios dicen cuáles; nada a medio cargar). Copia 1440-00.jpg como assets/capturas/0N-escritorio.jpg y 390-00.jpg como assets/capturas/0N-movil.jpg; los mismos píxeles que las actuales (1440 × 900 y 390 × 844; compruébalo con PIL) y un peso parecido (recomprime con PIL a calidad 80-85 si se dispara). Míralas con Read: es lo primero que verá Diego.
2. Textos: en las tarjetas de 1, 3 y 5 (p.idea y ul.feat) y en la tabla «Qué trae cada una», cambia solo lo que la mejora haya dejado viejo o corto, con el mismo tono, longitud y estructura que el resto (las tarjetas 2 y 4 no se tocan). Sin jerga (nada de «cáusticas», «PBR», «Gerstner» ni «IBL»: habla de lo que se ve: la luz del sol en el fondo, el agua que responde al dedo, la obra fase a fase, el jardín…); nada que no sea verdad o que no se vea en la página; los renders son ilustrativos. Fila «Peso en el móvil»: con los datos de peso. Repasa «Lo que necesitamos de ti» y «Cómo seguimos» por si algo ha quedado viejo (normalmente no).
3. assets/compartir.jpg: regenérala con tools/compartir.html (instrucciones dentro): flock -w 3600 /tmp/aqf-chrome.lock timeout 900 node tools/qa-shot.mjs tools/compartir.html ${ENT}/og --widths=1200 --height=630 --no-scroll --wait=2000, y copia 1200-00.jpg; ≤ 300 KB; mírala.
4. README.md: las descripciones de las propuestas 1, 3 y 5 en su tabla (una línea cada una), al día y en el mismo estilo.
5. QA del índice a 1440 y 390 (tools/nube/captura.sh "http://127.0.0.1:8000/?limpio" ${ENT}/indice/qa --widths=1440,390 --shots=4) sin errores de consola ni peticiones fallidas, y node tools/linkcheck.mjs (sintaxis en tools/README.md) sobre el índice. Mira las capturas.
Guarda con tools/nube/guardar.sh "Índice: capturas nuevas de las propuestas 1, 3 y 5, textos y peso al día, imagen para compartir y README" index.html assets/capturas/01-escritorio.jpg assets/capturas/01-movil.jpg assets/capturas/03-escritorio.jpg assets/capturas/03-movil.jpg assets/capturas/05-escritorio.jpg assets/capturas/05-movil.jpg assets/compartir.jpg README.md
En la respuesta: qué textos cambiaste (antes → después), la fila de peso con su criterio, las capturas y lo que no te convenza.`

const promptQA = (ronda) => `${comun}

TU PARTE: QA TÉCNICA FINAL DE TODA LA WEB (ronda ${ronda}). NO modificas archivos del repositorio (scripts y capturas en ${ENT}/qa${ronda}/) y no tocas git.
Comprueba con evidencia (comando y salida, captura, archivo:línea):
1. Las cinco propuestas y el índice a 1440 y 390 con tools/nube/captura.sh … --shots=8 (en 1, 3 y 5, --wait=6000): sin errores de consola ni peticiones fallidas (la línea ISSUES de qa-shot); y 1, 3 y 5 también con --reduced-motion (fotograma fijo, nada automático). Mira las capturas.
2. node tools/linkcheck.mjs sobre todas las páginas (sintaxis en tools/README.md).
3. Sin WebGL y file://: 1, 3 y 5 con ?nivel=0 (o el parámetro de su diario) y abiertas como file:// (qa-shot acepta una URL file://): respaldo digno, rotulado y sin errores.
4. Lo que no se puede romper (traspaso §8): noindex en todas las páginas; la línea de assets/propuesta-nav.js en todas y ?limpio que oculta el selector; las propuestas 2 y 4 sin cambios (git diff --stat v1-entregada..HEAD -- 02-antes-y-despues 04-costa-del-sol, vacío); ningún texto visible nuevo con cifras, precios, plazos, premios o datos que no estén en docs/contexto.md (diff del texto visible de 1, 3, 5 y del índice entre 8001 y 8000); precios, textos legales y contacto iguales que en la v1; rótulos de recreación o maqueta ilustrativa visibles donde haya 3D; un solo h1 por página; foco visible y orden de tabulación razonable (recorre con Tab las primeras 15 paradas de 1, 3, 5 y del índice).
5. Peso: nada grande que se descargue sin necesidad (los 10 archivos más grandes que pide cada propuesta nueva en móvil y en escritorio).
6. Repositorio: ningún archivo de más de 5 MB añadido desde v1-entregada; nada de _brief/, secretos, direcciones de correo ni rutas de esta máquina (/home/user, /tmp/…, /root/…) en archivos servidos; ningún nombre ni versión de modelo de IA en archivos ni en mensajes de commit desde v1-entregada (git log v1-entregada..HEAD), sin contar las líneas de atribución estándar que tools/nube/guardar.sh añade al final de cada commit (Co-Authored-By y el enlace de la sesión), que son las que pide el entorno.
Gravedad: «grave» (roto, ilegal, inaccesible o engañoso), «media» (riesgo real o incumple el traspaso) o «leve». En «veredicto», el estado en dos o tres frases.`

const promptVisual = (ronda, material) => `${comun}

TU PARTE: REVISIÓN VISUAL FINAL (ronda ${ronda}), con ojo de director de arte exigente y de cliente. NO modificas archivos del repositorio (capturas propias en ${ENT}/visual${ronda}/) y no tocas git.
Material preparado por otros agentes: ${recorta(material, 14000)}
1. Mira con Read todas las composiciones de docs/capturas-mejora-3d/, las capturas del índice (assets/capturas/0{1,3,5}-{escritorio,movil}.jpg) y assets/compartir.jpg. ¿Cada par es justo (mismo momento y posición)? ¿El «después» es claramente mejor y no tiene nada feo, roto, a medio cargar, con dientes de sierra, artefactos o texto ilegible? ¿Algún render podría tomarse por una obra real de Diego sin el rótulo de ilustrativo? ¿Los pies dicen la verdad, sin exagerar?
2. Abre tú el índice nuevo a 1440 y 390 (captura.sh con --shots=4) y léelo como lo leería Diego: ¿los textos de 1, 3 y 5 se entienden, están en su tono y son verdad?
3. Por cada defecto: qué (con la ruta de la imagen), por qué importa y cómo arreglarlo (rehacer la captura con otro ?t= o encuadre, cambiar un texto…). Si el defecto es de la propia propuesta (no de la captura), descríbelo con detalle: puede que haya que arreglarlo antes del PR.
Gravedad: «grave», «media» o «leve». En «veredicto», en dos o tres frases, si la entrega está lista para enseñársela al usuario.`

const promptCorreccion = (ronda, hallazgos) => `${comun}

TU PARTE: CORRECCIÓN DE LA ENTREGA (ronda ${ronda}). La QA técnica, la revisión visual y la auditoría de licencias han encontrado esto:
${recorta(hallazgos, 60000)}
Arregla todos los graves y medios, y los leves baratos, empezando por lo que más se ve: capturas o composiciones que rehacer (con ${COMPONER}), textos del índice, créditos y fallos de las propuestas (en ese caso, el cambio mínimo, en la carpeta de la propuesta, con su QA a 1440 y 390 y --reduced-motion, y apuntado en su diario docs/analisis-3d/progreso-0N.md). Si un hallazgo es erróneo, demuéstralo (captura, comando) y dilo en «descartados» con el motivo. Si arreglas algo que sale en una composición de docs/capturas-mejora-3d/ o en las capturas del índice, rehaz esas imágenes. Mira con Read todo lo que rehagas y guarda cada cosa con tools/nube/guardar.sh y sus rutas.`

const promptPR = (material) => `${comun}

TU PARTE: REDACTAR EL PR (no lo crees: lo crea el coordinador con la API de GitHub).
Material de la entrega: ${recorta(material, 30000)}
Lee los tres diarios (docs/analisis-3d/progreso-01, 03 y 05.md), docs/relevo/ (estado de cada propuesta y de la entrega en el relevo), assets/3d/CREDITOS.md, assets/3d/CREDITOS-CODIGO.md, docs/traspaso-3d.md §7 (qué tiene que llevar el PR), git log --oneline v1-entregada..HEAD y git diff --stat v1-entregada..HEAD.
1. docs/capturas-mejora-3d/README.md: índice de las composiciones (título, pie y cómo se reproduce cada una: las dos URL).
2. docs/traspaso-3d.md §10 (diario): una entrada con lo hecho en esta tarea, dónde está cada cosa y lo que queda pendiente (lo no verificable y lo que haya quedado en «Pendiente» de los diarios). En la línea de assets/3d/ del README.md, enlaza assets/3d/CREDITOS-CODIGO.md si no lo está.
3. Guarda esos archivos con tools/nube/guardar.sh; después apunta el SHA de HEAD ya empujado (git rev-parse HEAD; comprueba con git status que no queda nada tuyo sin guardar y con git rev-parse origin/mejora-3d que coincide).
4. Escribe el título en ${ENT}/pr-titulo.txt (una línea, español, ≤ 72 caracteres) y el cuerpo en ${ENT}/pr-cuerpo.md (Markdown de GitHub, español de España, claro para un diseñador web que no es experto en 3D, sin relleno), con estas secciones:
   - Para qué es este PR (2-3 líneas) y el aviso: no fusionar sin el visto bueno del usuario; al fusionar, GitHub Pages publica main y Diego lo verá.
   - Qué cambia: por propuesta (1, 3 y 5), primero lo que se ve, en lenguaje llano, y debajo lo técnico en una lista corta; lo común (assets/3d/: núcleo, mapa de importación, cielos, texturas y modelos CC0; vendor/: three.js, postprocessing y N8AO servidos desde la propia web) y las herramientas (tools/).
   - Capturas de antes y después: cada composición como imagen con su URL raw fijada al SHA, https://raw.githubusercontent.com/<owner>/<repo>/<SHA>/docs/capturas-mejora-3d/<archivo> (owner y repo tal cual salen de git remote get-url origin), con su título y su pie. Comprueba con curl -sI que cada URL da 200 (si la red no deja, dilo en tu respuesta, no en el PR).
   - Peso: tabla por propuesta (escritorio y móvil; carga inicial y total; v1 → ahora; diferencia) con el criterio de medida en una línea.
   - Rendimiento: cómo se adapta (niveles 0-3, gobernador, DPR, pausas fuera de pantalla); los fps no se han podido medir porque en la nube no hay GPU; cómo medirlos (?debug en cada propuesta: qué enseña y qué valores son buenos) en un PC y en un móvil.
   - Accesibilidad y respaldos: movimiento reducido, sin WebGL, file://, contraste, teclado.
   - Licencias y créditos: resumen de la auditoría (qué se permitió, qué se evitó y por qué), enlaces a assets/3d/CREDITOS.md y assets/3d/CREDITOS-CODIGO.md, y la recomendación para el mapa de la propuesta 4 (teselas).
   - Lo que no se ha podido verificar: GPU real y fps, móvil real (Android de gama media), Safari e iPhone (WebGL2, texturas de coma flotante, memoria) y lo que siga en «Pendiente» de los diarios, con una lista de comprobación corta para el usuario.
   - Cómo probarlo en local (python3 -m http.server 8000 en la raíz; parámetros útiles: ?calidad=alta, ?debug, ?limpio, ?nivel=0).
   - ${pieDelPR}
5. Relee el cuerpo entero contra el repositorio: cada cifra, archivo y afirmación tiene que ser verdad.`

const promptVerificarPR = `${comun}

TU PARTE: VERIFICAR EL PR ANTES DE CREARLO (con mirada adversarial). NO modificas archivos del repositorio ni tocas git.
Lee ${ENT}/pr-titulo.txt y ${ENT}/pr-cuerpo.md. Tu misión es encontrar todo lo falso, exagerado, incompleto o que falte:
- Cada afirmación técnica y cada cifra (pesos, tamaños, número de capturas, archivos, parámetros) contra el repositorio, los diarios y las mediciones (vuelve a medir lo que te haga dudar).
- Cada imagen y enlace: URL raw con un SHA que contenga el archivo (git cat-file -e <sha>:<ruta>), 200 con curl -sI si la red lo permite, y que la imagen enseñe lo que dice su pie (mírala con Read en docs/capturas-mejora-3d/).
- Que esté todo lo que pide docs/traspaso-3d.md §7 (qué cambia, antes y después, peso añadido por propuesta, fps si hubo GPU o por qué no, créditos, lo no verificado) y la nota de licencias con la recomendación de teselas de la propuesta 4.
- Licencias: que nada de lo citado tenga una licencia que prohíba el uso comercial y que no se afirme nada sin comprobar.
- Forma: español de España correcto y claro, sin jerga innecesaria; sin nombres ni versiones de modelos de IA, correos ni rutas de esta máquina; termina con las líneas de atribución de PR que indique el entorno de la sesión que lo cree (${atribucionPR ? 'aquí, exactamente estas:\n' + atribucionPR + '\n' : 'como no se han pasado, la última línea tiene que ser el marcador <!-- ATRIBUCION -->, que sustituirá el coordinador; '}ningún otro enlace de sesión).
Gravedad: «grave», «media» o «leve», con la corrección exacta que propones (texto nuevo). En «veredicto», si está listo para crearse.`

const promptCorregirPR = (hallazgos) => `${comun}

TU PARTE: CORREGIR EL PR. Un verificador ha encontrado esto en ${ENT}/pr-cuerpo.md y ${ENT}/pr-titulo.txt:
${recorta(hallazgos, 40000)}
Comprueba cada hallazgo y corrige lo que sea verdad directamente en esos archivos. Si hace falta cambiar algo del repositorio (p. ej. docs/capturas-mejora-3d/README.md), hazlo y guárdalo con tools/nube/guardar.sh; las URL fijadas a un SHA anterior siguen valiendo si el archivo no ha cambiado (si cambia, usa el SHA nuevo). Mantén el pie final exacto.`

const ESQ_AD = {
  type: 'object',
  properties: {
    composiciones: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          archivo: { type: 'string', description: 'Ruta relativa al repositorio' },
          titulo: { type: 'string' },
          pie: { type: 'string' },
          urlAntes: { type: 'string' },
          urlDespues: { type: 'string' },
          kb: { type: 'number' },
        },
        required: ['archivo', 'titulo', 'pie', 'urlAntes', 'urlDespues', 'kb'],
      },
    },
    defectos: { type: 'array', items: { type: 'string' }, description: 'Defectos visuales vistos en la versión nueva' },
    commit: { type: 'string' },
  },
  required: ['composiciones', 'defectos', 'commit'],
}
const ESQ_PESO = {
  type: 'object',
  properties: {
    metodo: { type: 'string' },
    filas: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          pagina: { type: 'string' },
          version: { type: 'string', enum: ['v1', 'ahora'] },
          perfil: { type: 'string', enum: ['escritorio', 'movil'] },
          nivel: { type: 'string' },
          inicialKB: { type: 'number' },
          totalKB: { type: 'number' },
          propioInicialKB: { type: 'number' },
          propioTotalKB: { type: 'number' },
          peticiones: { type: 'number' },
        },
        required: ['pagina', 'version', 'perfil', 'nivel', 'inicialKB', 'totalKB', 'propioInicialKB', 'propioTotalKB', 'peticiones'],
      },
    },
    filaIndice: {
      type: 'object',
      properties: { p1: { type: 'string' }, p3: { type: 'string' }, p5: { type: 'string' }, criterio: { type: 'string' } },
      required: ['p1', 'p3', 'p5', 'criterio'],
    },
    notas: { type: 'array', items: { type: 'string' } },
  },
  required: ['metodo', 'filas', 'filaIndice', 'notas'],
}
const HALLAZGO = {
  type: 'object',
  properties: {
    gravedad: { type: 'string', enum: ['grave', 'media', 'leve'] },
    area: { type: 'string' },
    descripcion: { type: 'string' },
    evidencia: { type: 'string', description: 'Captura, comando y salida o archivo:línea' },
    propuesta: { type: 'string' },
  },
  required: ['gravedad', 'area', 'descripcion', 'evidencia', 'propuesta'],
}
const ESQ_LIC = {
  type: 'object',
  properties: {
    resumen: { type: 'string' },
    permitido: { type: 'array', items: { type: 'string' }, description: 'Librería, técnica o recurso y su licencia' },
    problemas: { type: 'array', items: HALLAZGO },
    notaP4: { type: 'string' },
    commit: { type: 'string' },
  },
  required: ['resumen', 'permitido', 'problemas', 'notaP4', 'commit'],
}
const ESQ_INDICE = {
  type: 'object',
  properties: {
    cambiosTexto: { type: 'array', items: { type: 'string' }, description: 'Antes → después' },
    filaPeso: { type: 'string' },
    capturas: { type: 'array', items: { type: 'string' } },
    dudas: { type: 'array', items: { type: 'string' } },
    commit: { type: 'string' },
  },
  required: ['cambiosTexto', 'filaPeso', 'capturas', 'dudas', 'commit'],
}
const ESQ_REV = {
  type: 'object',
  properties: { veredicto: { type: 'string' }, hallazgos: { type: 'array', items: HALLAZGO }, capturas: { type: 'array', items: { type: 'string' } } },
  required: ['veredicto', 'hallazgos', 'capturas'],
}
const ESQ_CORR = {
  type: 'object',
  properties: {
    resumen: { type: 'string' },
    arreglados: { type: 'array', items: { type: 'string' } },
    descartados: { type: 'array', items: { type: 'string' }, description: 'Hallazgo y motivo' },
    pendiente: { type: 'array', items: { type: 'string' } },
    commit: { type: 'string' },
  },
  required: ['resumen', 'arreglados', 'descartados', 'pendiente', 'commit'],
}
const ESQ_PR = {
  type: 'object',
  properties: {
    titulo: { type: 'string' },
    cuerpoRuta: { type: 'string' },
    sha: { type: 'string', description: 'SHA completo al que apuntan las URL raw' },
    urlsComprobadas: { type: 'string', description: 'Resultado de comprobar las URL (200, o por qué no se pudo)' },
    resumen: { type: 'string' },
  },
  required: ['titulo', 'cuerpoRuta', 'sha', 'urlsComprobadas', 'resumen'],
}

// ── Material ────────────────────────────────────────────────────────────────
phase('Material')
const [pesoIndice, licencias, ...antesDespues] = await parallel([
  async () => {
    const peso = await agent(promptPeso, { label: 'Peso antes y después', phase: 'Material', schema: ESQ_PESO })
    if (!peso) return null
    const indice = await agent(promptIndice(peso), { label: 'Índice, compartir y README', phase: 'Material', schema: ESQ_INDICE })
    return { peso, indice }
  },
  () => agent(promptLicencias, { label: 'Licencias y créditos', phase: 'Material', schema: ESQ_LIC }),
  ...PROPS.map((p) => () => agent(promptAntesDespues(p), { label: `Antes y después · P${p.n}`, phase: 'Material', schema: ESQ_AD })),
])
const faltan = []
if (!pesoIndice || !pesoIndice.peso) faltan.push('peso')
if (pesoIndice && !pesoIndice.indice) faltan.push('índice')
if (!licencias) faltan.push('licencias')
antesDespues.forEach((r, i) => { if (!r) faltan.push(`antes y después P${PROPS[i].n}`) })
if (faltan.length) throw new Error(`Material incompleto (${faltan.join(', ')}): reanudar con resumeFromRunId`)
const { peso, indice } = pesoIndice
log(`Material listo: ${antesDespues.reduce((s, r) => s + r.composiciones.length, 0)} composiciones, peso medido, ${licencias.problemas.length} avisos de licencias, índice (${indice.commit})`)

const material = {
  composiciones: antesDespues.flatMap((r) => r.composiciones.map((c) => ({ archivo: c.archivo, titulo: c.titulo, pie: c.pie, kb: c.kb }))),
  defectosVistos: antesDespues.flatMap((r) => r.defectos),
  peso: { metodo: peso.metodo, filaIndice: peso.filaIndice, notas: peso.notas },
  indice: { cambiosTexto: indice.cambiosTexto, filaPeso: indice.filaPeso, dudas: indice.dudas },
  licencias: { resumen: licencias.resumen, problemas: licencias.problemas.length },
}

// ── Revisión final y corrección ─────────────────────────────────────────────
const revisiones = []
const correcciones = []
for (let ronda = 1; ronda <= 2; ronda++) {
  const [qa, visual] = await parallel([
    () => agent(promptQA(ronda), { label: `QA técnica final ${ronda}`, phase: 'Revisión final', schema: ESQ_REV }),
    () => agent(promptVisual(ronda, material), { label: `Revisión visual final ${ronda}`, phase: 'Revisión final', schema: ESQ_REV }),
  ])
  if (!qa || !visual) throw new Error(`Una revisión final de la ronda ${ronda} no terminó: reanudar con resumeFromRunId`)
  const hallazgos = [
    ...qa.hallazgos.map((h) => ({ revisor: 'técnico', ...h })),
    ...visual.hallazgos.map((h) => ({ revisor: 'visual', ...h })),
    ...(ronda === 1 ? licencias.problemas.map((h) => ({ revisor: 'licencias', ...h })) : []),
    ...(ronda === 1 ? material.defectosVistos.map((d) => ({ revisor: 'capturas', gravedad: 'media', area: 'propuesta', descripcion: d, evidencia: 'visto al hacer las composiciones de antes y después', propuesta: 'comprobar y arreglar si se confirma' })) : []),
  ]
  const serios = hallazgos.filter((h) => h.gravedad !== 'leve')
  revisiones.push({ ronda, veredictoTecnico: qa.veredicto, veredictoVisual: visual.veredicto, total: hallazgos.length, serios: serios.length, hallazgos })
  log(`Revisión final ${ronda}: ${hallazgos.length} hallazgos (${serios.length} graves o medios)`)
  if (!hallazgos.length) break
  const c = await agent(promptCorreccion(ronda, hallazgos), { label: `Corrección de la entrega ${ronda}`, phase: 'Corrección', schema: ESQ_CORR })
  if (!c) throw new Error(`La corrección ${ronda} no terminó: reanudar con resumeFromRunId`)
  correcciones.push(c)
  if (!serios.length) break
}

// ── PR ──────────────────────────────────────────────────────────────────────
const materialPR = {
  ...material,
  peso: peso,
  licencias: { resumen: licencias.resumen, permitido: licencias.permitido, notaP4: licencias.notaP4 },
  revisiones: revisiones.map((r) => ({ ronda: r.ronda, veredictoTecnico: r.veredictoTecnico, veredictoVisual: r.veredictoVisual, serios: r.serios })),
  correcciones: correcciones.map((c) => ({ resumen: c.resumen, pendiente: c.pendiente, descartados: c.descartados })),
  resultadosMejora,
}
const pr = await agent(promptPR(materialPR), { label: 'Redactar el PR', phase: 'PR', schema: ESQ_PR })
if (!pr) throw new Error('La redacción del PR no terminó: reanudar con resumeFromRunId')
const verificacion = await agent(promptVerificarPR, { label: 'Verificar el PR', phase: 'PR', schema: ESQ_REV })
if (!verificacion) throw new Error('La verificación del PR no terminó: reanudar con resumeFromRunId')
let final = pr
if (verificacion.hallazgos.length) {
  const corregido = await agent(promptCorregirPR(verificacion.hallazgos), { label: 'Corregir el PR', phase: 'PR', schema: ESQ_PR })
  if (!corregido) throw new Error('La corrección del PR no terminó: reanudar con resumeFromRunId')
  final = corregido
}
log(`PR listo para crear: ${final.titulo}`)
if (!atribucionPR) log('Falta el pie: sustituye <!-- ATRIBUCION --> del cuerpo por las líneas de atribución de PR de esta sesión antes de crear el PR')
return {
  pr: final,
  pieConMarcador: !atribucionPR,
  verificacion: { veredicto: verificacion.veredicto, hallazgos: verificacion.hallazgos.length },
  revisiones: revisiones.map((r) => ({ ronda: r.ronda, veredictoTecnico: r.veredictoTecnico, veredictoVisual: r.veredictoVisual, total: r.total, serios: r.serios })),
  correcciones: correcciones.map((c) => ({ resumen: c.resumen, pendiente: c.pendiente })),
  peso: peso.filaIndice,
  composiciones: material.composiciones.length,
}
