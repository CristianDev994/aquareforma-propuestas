# Relevo de la mejora 3D: guiones de orquestación

Para quien coja el trabajo sin contexto (otra sesión u otra persona). Empieza por `docs/relevo-3d.md`, el punto de entrada (orden de lectura en su §1, punto 5): después `CLAUDE.md`, `docs/traspaso-3d.md` §1-§9, `docs/relevo/estado-entrega.md` y el estado de cada propuesta en `docs/relevo/estado-p1.md`, `estado-p3.md` y `estado-p5.md`.

## Dónde estamos (7 de diciembre de 2026)

- **Rama `mejora-3d`.** Las cuatro etapas de las propuestas 1, 3 y 5 están terminadas y guardadas: base y luz, agua y materiales, coreografía, y escena y acabado. Cada propuesta tiene su diario.
- **Revisión adversarial y corrección:** se lanzaron, pero el límite de uso las cortó. Solo terminó la revisión técnica de la propuesta 1 (ronda 1), que está guardada aquí: `revision-tecnica-p1-ronda1.json`. Las revisiones visuales de 1, 3 y 5 y las técnicas de 3 y 5 no llegaron a terminar.
- **Entrega (tarea 5):** sin empezar. Comprende las capturas de antes y después, el peso, las licencias y créditos, el índice, `compartir.jpg`, el README y el PR. El estado comprobado y el paso a paso están en `docs/relevo/estado-entrega.md`.
- **PR y `main`:** no hay ningún PR abierto y `main` está sin tocar. No se fusiona ni se empuja a `main` sin el visto bueno del usuario.

## Qué es cada archivo

| Archivo | Qué es |
|---|---|
| `mejora-propuesta.js` | Flujo de Workflow por propuesta: cuatro etapas, luego rondas de revisión (visual y técnica en paralelo) y corrección. En esta copia las etapas se saltan por defecto (`desde: 4`). |
| `entrega.js` | Flujo de Workflow de la entrega, en cuatro fases. **Material** (en paralelo): peso, licencias y créditos, antes y después de cada propuesta, e índice, `compartir.jpg` y README. **Revisión final**: QA técnica y revisión visual. **Corrección**. **PR**: redactar, verificar y corregir el cuerpo. No crea el PR: deja el título y el cuerpo en `/tmp/aqf-bloc/entrega/pr-titulo.txt` y `pr-cuerpo.md`. |
| `componer.py` | Monta las composiciones de antes y después para el PR, todas con el mismo estilo. `vertical` apila escritorio (1200 × 750 cada una, ≤ 300 KB); `lado` pone dos móviles lado a lado (390 × 844, ≤ 160 KB); `tira` hace una tira de 2-6 fotogramas (≤ 260 KB). La ayuda sale con `python3 -I tools/relevo/componer.py --help`. Necesita Pillow. |
| `revision-tecnica-p1-ronda1.json` | Resultado de la revisión técnica de la propuesta 1 (ronda 1): 13 hallazgos, 4 medios y 9 leves. Se hizo sobre el commit `68d63e8`; el código de la propuesta 1 y el núcleo no han cambiado después. Se pasa en `previas` para no repetirla (85 minutos y ~0,5 M tokens). Las capturas que cita ya no existen: el corrector las rehace con la URL que indica cada hallazgo. |
| `revision-tecnica-p5-ronda1.json` | Revisión técnica de la propuesta 5 (ronda 1, 9 de diciembre, sobre `676f9e3`): 11 hallazgos, 1 grave, 5 medios y 5 leves. Se pasa en `previas.tecnica` para no repetirla. |
| `revision-visual-p5-ronda1.json` | Revisión visual de la propuesta 5 (ronda 1, 9 de diciembre, sobre `676f9e3`): 22 hallazgos, 5 graves, 13 medios y 4 leves. Se pasa en `previas.visual`. |
| `peso.cjs` | Mide lo que descarga cada página (inicial y total; propio y externo; texto con gzip, como GitHub Pages) con Playwright. Lo usa el paso 2 de `docs/relevo/estado-entrega.md`. |
| `clic-v1.js` | Para `qa-shot.mjs --eval-file`: lleva la v1, que no tiene parámetros de estado, a un momento concreto pulsando botones y bajando a un elemento. Sirve para las capturas de «antes» (paso 6 de `estado-entrega.md`). |
| `ensayo.mjs` | Ensayo en seco de los dos guiones, sin lanzar agentes. Dice qué agentes lanzaría y en qué orden, comprueba que el guion es válido para Workflow y guarda los encargos con las variables ya puestas (`--prompts=`). |
| `LEEME.md` | Esto. |

Los guiones trabajan en `/tmp/aqf-bloc` (capturas, scripts, cuerpo del PR; no se sube) y usan la v1 servida en el puerto 8001 desde una copia de trabajo en `/tmp/aqf-antes`. Las dos rutas se pueden cambiar con `args.bloc` y `args.antes`. Si el clon no está en `/home/user/aquareforma-propuestas`, pasa `args.repo` o cambia la constante `REPO` de cada guion.

**Fuera de la nube** (un PC con Windows y Git Bash, por ejemplo), `mejora-propuesta.js` acepta además `args.entorno`: un texto que se añade al final de todos los encargos y manda sobre lo que digan los documentos del relevo. Sirve para decir a los agentes dónde están de verdad `/tmp/aqf-bloc` y `/tmp/aqf-antes`, que los servidores ya están en marcha, que hay GPU (`--gpu` en `captura.sh`, con los fps medidos solo así y sin otro Chrome abierto) y que los comandos que abren Chrome se lanzan con `tools/nube/turno.sh` en lugar de `flock` (ver «`nube/`» en `tools/README.md`).

**Más rondas con otra consigna.** `args.notaRondas = { desde: n, texto: '…' }` añade una nota del coordinador al final de los encargos de la ronda `n` y siguientes, sin cambiar los de las anteriores. Así, un flujo ya terminado se puede reanudar (`resumeFromRunId`) con `rondas` mayor y la nota: las rondas hechas salen de la caché y solo se ejecutan las nuevas. El resto de `args`, `entorno` incluido, tiene que ser idéntico al del lanzamiento anterior. El flujo para antes si una revisión no encuentra nada, o tras una corrección si la revisión de esa ronda no tenía graves ni medios.

## Preparación (unos 10 minutos)

1. **Rama.** Trabaja en la rama `mejora-3d`, nunca en `main`:

   ```bash
   cd /home/user/aquareforma-propuestas
   git fetch origin
   git checkout mejora-3d        # si la sesión ha clonado otra rama
   git pull --ff-only
   git status                    # limpio
   ```

2. **Firma de los commits.** Escribe en `/tmp/aqf-firma.txt` las líneas de atribución de commit que indique el entorno de tu sesión: `tools/nube/guardar.sh` las lee de ahí y las añade a cada commit. Ese archivo no se sube y hay que repetirlo si el contenedor es nuevo; sin él, `guardar.sh` sale con 7 sin guardar. No edites `guardar.sh` ni escribas en ningún archivo del repositorio nombres ni versiones de modelos de IA.
3. **Red.** Ejecuta `node tools/nube-comprobar.mjs` (el hook de inicio ya lo hace). Si algo sale BLOQUEADO, pide al usuario que ponga la red del entorno en **Full**. La v1 de las propuestas 3 y 5 carga three.js de jsDelivr, y las fotos de ejemplo vienen de Unsplash.
4. **Carpeta de trabajo y servidores:**

   ```bash
   mkdir -p /tmp/aqf-bloc
   # La versión actual, en el 8000 (tools/nube/captura.sh también lo arranca si no responde)
   (cd /home/user/aquareforma-propuestas && nohup python3 -m http.server 8000 --bind 127.0.0.1 >/dev/null 2>&1 &)
   # La v1 entregada a Diego, en el 8001
   [ -d /tmp/aqf-antes ] || { git -C /home/user/aquareforma-propuestas fetch -q origin tag v1-entregada; \
     git -C /home/user/aquareforma-propuestas worktree add --detach /tmp/aqf-antes v1-entregada; }
   (cd /tmp/aqf-antes && nohup python3 -m http.server 8001 --bind 127.0.0.1 >/dev/null 2>&1 &)
   for p in 8000 8001; do curl -s -o /dev/null -w "$p %{http_code}\n" http://127.0.0.1:$p/; done   # 8000 200 y 8001 200
   readlink /proc/$(pgrep -f '[h]ttp.server 8001' | head -1)/cwd   # /tmp/aqf-antes; si no, pkill -f '[h]ttp.server 8001' y repite el nohup
   ```

5. **Herramientas.** Chrome ya viene instalado (`CHROME_PATH`). Comprueba Pillow con `python3 -c "import PIL"`; si falta, instálalo con `pip install pillow`. Los guiones usan Playwright solo para medir el peso. Si `require('playwright')` falla, el agente de peso puede usar `tools/qa-shot.mjs` con un `--eval-file` que lea `performance.getEntriesByType('resource')`.
6. **Ensayo en seco.** Antes de gastar nada, comprueba que los guiones dicen lo que esperas:

   ```bash
   node tools/relevo/ensayo.mjs tools/relevo/mejora-propuesta.js '{"id":"p1","desde":4}'
   node tools/relevo/ensayo.mjs tools/relevo/entrega.js 'null' limpio
   ```

## Orden de lanzamiento

**No lances más de dos flujos a la vez.** Cada flujo puede tener dos agentes trabajando a la vez y la máquina solo tiene 4 CPU sin GPU. Chrome hace cola con un cerrojo (`/tmp/aqf-chrome.lock`), y `tools/nube/captura.sh` sale sin captura y sin avisar si no consigue el turno en 7 minutos.

0. **El núcleo común, antes de lanzar nada** (`docs/relevo-3d.md` §4 a, punto 1): el nivel de los iPhone (`assets/3d/nucleo3d.js:95-100`) y la restauración del contexto WebGL (`:338`), a mano y por un solo agente, en un commit «Núcleo: …», anotado en los tres diarios y en los tres `estado-pN.md`. Pruebas en `tools/verificacion/nucleo/` (`unidad.mjs` y `contexto.mjs`). Si dos flujos a la vez corrigieran el núcleo (sus reglas se lo permiten para un fallo claro), chocarían.
1. **Propuesta 1: revisión y corrección.** Reutiliza la revisión técnica ya hecha. Workflow no lee archivos, así que lee `tools/relevo/revision-tecnica-p1-ronda1.json` y pega su contenido como valor de `previas.tecnica` (un objeto JSON, no un texto):

   ```js
   Workflow({ scriptPath: '/home/user/aquareforma-propuestas/tools/relevo/mejora-propuesta.js',
              args: { id: 'p1', desde: 4, previas: { tecnica: /* contenido del JSON */ } } })
   ```

   Sin `previas` también funciona: entonces repite la revisión técnica.
2. **Propuesta 3, a la vez que la 1:**

   ```js
   Workflow({ scriptPath: '/home/user/aquareforma-propuestas/tools/relevo/mejora-propuesta.js', args: { id: 'p3', desde: 4 } })
   ```

3. **Propuesta 5,** cuando termine una de las dos anteriores: lo mismo con `{ id: 'p5', desde: 4 }`.

   Al acabar cada flujo, pon tú al día §4-§5 de su `docs/relevo/estado-pN.md` con el resultado (commits, qué se corrigió, qué se descartó y por qué, qué queda) y guárdalo con `tools/nube/guardar.sh "…" docs/relevo/estado-pN.md`: los agentes de los flujos tienen `docs/relevo/` como solo lectura y la entrega parte de esos archivos.
4. **Entrega,** cuando hayan terminado las tres (ver más abajo cómo se construye `resultados`):

   ```js
   Workflow({ scriptPath: '/home/user/aquareforma-propuestas/tools/relevo/entrega.js',
              args: { resultados: { p1: '…', p3: '…', p5: '…' },
                      atribucionPR: '<las líneas de atribución de PR que indique el entorno de tu sesión>' } })
   ```

   Si no pasas `atribucionPR`, el cuerpo del PR termina con el marcador `<!-- ATRIBUCION -->`. Antes de crear el PR, sustitúyelo por esas líneas: el flujo te lo recuerda en el registro y devuelve `pieConMarcador: true`.
5. **Crear el PR** a partir de los archivos que deja la entrega, una sola vez y después de comprobar que no hay ya uno abierto desde `mejora-3d`. `gh pr` no funciona en la nube y `gh api` sí. El comando exacto y las comprobaciones previas están en `docs/relevo/estado-entrega.md` (paso 10). Si `gh api` rechaza la creación, deja título y cuerpo en `/tmp/aqf-bloc/entrega/` y crea el PR desde la tarjeta de cambios de la sesión (o pide al usuario que lo cree con ese cuerpo).
6. **Contar al usuario** lo hecho, el enlace del PR y lo que tiene que comprobar él: GPU real, móvil, Safari e iPhone. **No fusiones.**

### Qué hace `desde` (comprobado con el ensayo en seco)

Las etapas se recorren con `for (let i = desde; i < 4; i++)`. Con `desde: 4` ese bucle no ejecuta nada y el flujo va directo a las rondas de revisión. En esta copia, `desde` vale 4 si no se pasa; un 0 explícito sí cuenta, y fuera de 0-4 da error. `id` es obligatorio. Resultados del ensayo, con cada revisión devolviendo un hallazgo medio y uno leve:

| Argumentos | Agentes | Qué lanza |
|---|---|---|
| `{id:'p1', desde:4}` (o `{id:'p1'}`) | 6 | visual 1 y técnica 1 → corrección 1 → visual 2 y técnica 2 → corrección 2 |
| `{id:'p1', desde:4, previas:{tecnica: …}}` | 5 | visual 1 → corrección 1 (con los 13 hallazgos guardados más los de la visual) → visual 2 y técnica 2 → corrección 2 |
| `{id:'p3', desde:4, rondas:1}` | 3 | visual 1 y técnica 1 → corrección 1 |
| `{id:'p1'}` sin hallazgos en la ronda 1 | 2 | visual 1 y técnica 1, y para |
| `{id:'p5', desde:0}` | 10 | las cuatro etapas otra vez y luego las 6 de revisión. **No lo hagas:** son horas por etapa. |
| sin `id`, o `{id:'p2'}` | — | error: «args.id debe ser p1, p3 o p5» |

Una ronda sin hallazgos corta el flujo. Una ronda sin hallazgos graves ni medios se corrige y también lo corta.

### Cómo construir `args.resultados` para la entrega

Sirve para que el PR cuente cómo acabaron la revisión y la corrección de cada propuesta. Cada flujo de propuesta devuelve:

```
{ propuesta, etapas: [], revisiones: [{ ronda, veredictoVisual, veredictoTecnico, total, serios, hallazgos }],
  correcciones: [{ resumen, arreglados, descartados, pendiente, capturas, commit }] }
```

Por propuesta, escribe un texto corto (unos 1000-3000 caracteres; el guion recorta todo el material del PR a 30 000) con:

- los veredictos de la última ronda;
- cuántos hallazgos serios quedaban;
- qué se corrigió, con el `resumen` y el `commit` de cada corrección;
- lo descartado y su motivo;
- el `pendiente`.

Completa con el estado que dejen `docs/relevo/estado-p1.md`, `estado-p3.md` y `estado-p5.md`. Si una propuesta se quedó sin revisar (falta de uso, por ejemplo), dilo tal cual: el PR no puede afirmar una revisión que no se hizo. Ejemplo de forma (no de contenido):

```js
resultados: {
  p1: 'Ronda 2: visual «…», técnica «…»; 0 hallazgos serios. Corrección 1 (abc1234): … Corrección 2 (def5678): … Descartado: … (motivo). Pendiente: medir con GPU real.',
  p3: '…',
  p5: 'Revisión no hecha (límite de uso); estado según docs/relevo/estado-p5.md: …',
}
```

## Sin la herramienta Workflow

Si la sesión no tiene Workflow, los guiones sirven igual como **listas de comprobación**. Saca los encargos con las variables ya puestas y en el orden en que se lanzarían:

```bash
node tools/relevo/ensayo.mjs tools/relevo/mejora-propuesta.js '{"id":"p1","desde":4}' --prompts=/tmp/aqf-bloc/encargos-p1.json
node tools/relevo/ensayo.mjs tools/relevo/entrega.js 'null' --prompts=/tmp/aqf-bloc/encargos-entrega.json
```

Después, en el mismo orden:

- Si tienes una herramienta de subagentes, lanza cada encargo con ella y pásale el resultado del anterior donde el guion lo hace. Por ejemplo, la corrección recibe los hallazgos de las dos revisiones y el índice recibe el peso.
- Si no la tienes, hazlo tú, punto por punto.

En los dos casos:

- Las revisiones tienen que ser adversariales: busca lo que falla, no lo que funciona.
- No pases de fase hasta que la anterior esté guardada con `tools/nube/guardar.sh`.
- Los esquemas de respuesta (`ESQ_…` en cada guion) dicen qué hay que apuntar de cada paso.

## Cuánto consume (medido en la sesión anterior)

| Trabajo | Tiempo | Tokens de salida |
|---|---|---|
| Una etapa de una propuesta (ya hechas todas) | 70-183 min | 0,5-1,5 M |
| Revisión técnica de la propuesta 1 | 85 min | ~0,53 M |
| Revisión visual de la propuesta 1 | más de 104 min, sin terminar | — |
| Tres flujos de propuesta a la vez | agotaron la ventana de uso de 5 h en unas 3 h | — |

Estimación, no medida:

- Cada ronda de una propuesta tarda unas 3 h, con las dos revisiones en paralelo y luego la corrección. Con dos rondas, unas 6 h y del orden de 3-4 M tokens por propuesta.
- La entrega tiene 15 agentes en el camino largo y 10 si la revisión sale limpia.
- Con dos flujos a la vez, cuenta con que la ventana de uso se agote en unas 2,5-3,5 h.

Para gastar menos:

- `rondas: 1` en las tres propuestas (la mitad).
- Reutilizar la técnica de la 1 con `previas`.
- Lanzar la entrega en cuanto acaben las propuestas, sin esperar a otra ronda.

## Si se corta (límite de uso, máquina reciclada)

- **En la misma sesión:** `Workflow({ scriptPath, resumeFromRunId: '<runId>' })` con los mismos `args`. Los agentes que terminaron devuelven su resultado guardado al instante. El que se cortó empieza de nuevo, pero su trabajo parcial suele estar ya en la rama, porque los agentes guardan por subtarea.
- **En otra sesión** (el `runId` no sirve):
  1. Mira `git log --oneline -20` y los diarios para saber qué se guardó.
  2. Relanza cada propuesta con `desde: 4`.
  3. Pasa en `previas` las revisiones de la ronda 1 que hubieran terminado.
  4. La entrega se puede relanzar entera: cada agente mira antes lo que ya está en la rama y no rehace lo que esté bien.
- **Para no perder revisiones terminadas:** si ves que se acaba el uso, lee el `journal.jsonl` del flujo, que guarda el resultado de cada agente (su carpeta sale en el resultado de la herramienta Workflow). Guarda cada revisión terminada como JSON en `tools/relevo/`, con el mismo formato que `revision-tecnica-p1-ronda1.json`, rutas de la máquina sustituidas por `/tmp/aqf-bloc` y nada personal, y súbela con `tools/nube/guardar.sh`.
- **Despertar tras el límite.** El usuario pidió esto: «Cada vez que estemos a punto de quedarnos sin uso para y luego cuando volvamos a tenerlo levántate para continuar el trabajo». Para en un punto seguro: diario al día, todo guardado y dónde te has quedado apuntado en el §1 de `docs/relevo/estado-entrega.md` (o en el PR, si ya existe). Para retomar cuando vuelva el uso, ten creada tu tarea programada (`create_trigger` sin otra sesión de destino, cada 3 horas; cómo, en `docs/relevo-3d.md` §1, punto 6). Una tarea programada de otra sesión no despierta a la tuya, y la de la sesión anterior está desactivada.

## Reglas que no se negocian

- `main`: ni fusionar ni empujar sin el visto bueno del usuario. GitHub Pages publica `main` y Diego puede estar mirando.
- Licencias: solo MIT, BSD, Apache-2.0, Zlib, ISC, CC0 o dominio público, citadas. Fuera GSAP, EZ-Tree, código de Shadertoy (CC BY-NC-SA por defecto) y los hashes `fract(sin(…)*43758…)` y `fract(p*vec2(…)); p += dot(p, p+…)`.
- Nada de correos ni datos personales en archivos, commits o peticiones externas. Ningún nombre ni versión de modelo de IA en archivos, código, documentos o el cuerpo del PR: solo las líneas de atribución estándar de los commits y el pie que indique el entorno para el PR. Nada de `_brief/`: el repositorio es público.
- Las propuestas 2 y 4 no se tocan. Se mantienen el `noindex` y la línea de `propuesta-nav.js`. `?limpio` oculta el selector en las capturas.
- Guardar siempre con `tools/nube/guardar.sh "Mensaje en español" <rutas>`: commit solo de esas rutas y push con cerrojo. Nunca `git add -A`, `git stash` ni `git reset` sobre trabajo ajeno: hay otros agentes trabajando a la vez.
