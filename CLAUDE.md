# Aquareforma · cinco propuestas de web

Instrucciones para Claude. Léelas antes de tocar nada.

## Qué es esto

Cinco propuestas de web estáticas (HTML, CSS y JavaScript sin compilar) para Aquareforma, la empresa de reformas de viviendas y piscinas de Diego en la provincia de Málaga. Las prepara un diseñador web (el usuario de este repositorio) para que Diego elija una o una mezcla. Están publicadas con GitHub Pages desde la rama `main`: https://cristiandev994.github.io/aquareforma-propuestas/ (con `noindex`). La etiqueta `v1-entregada` marca la versión que se le envió a Diego.

## Tarea actual

**Relevo en curso de la mejora 3D (rama `mejora-3d`): falta la revisión final de las propuestas 1, 3 y 5 y la entrega.** Lee primero [docs/relevo-3d.md](docs/relevo-3d.md): dónde estamos, qué falta, cómo trabajar y el mapa de los anexos.

Desde el 10 de diciembre hay además dos frentes nuevos: la **herramienta de presupuestos** (`presupuestos/`) y la **adaptación de las cinco propuestas al cuestionario del 6 de diciembre** (§12 de `docs/contexto.md`: presupuesto gratis solo si se hace la obra, respuesta en unas horas, la llamada primero, tarjeta, solo precios «desde», tono serio, neerlandés). Su estado está en el §1 de `docs/relevo/estado-entrega.md`.

Después, **[docs/traspaso-3d.md](docs/traspaso-3d.md): llevar el 3D y las animaciones de las propuestas 1, 3 y 5 al máximo realismo posible.** Tiene el encargo del usuario con sus palabras, el plan por propuesta y cómo entregar.

## Dónde está cada cosa

| Ruta | Qué es |
|---|---|
| `index.html` | Índice para Diego: capturas, comparativa y lo que falta por decidir |
| `01-bajo-el-agua/` … `05-tu-primer-chapuzon/` | Una propuesta por carpeta (`index.html`, `css/`, `js/`) |
| `presupuestos/` | Herramienta de presupuestos en PDF y panel privado de Diego (PIN o huella, datos cifrados, sin compilar, funciona sin red). Ver su `LEEME.md` y el §13 de `docs/contexto.md` |
| `servidor/` | Copia en la nube del panel, opcional: Worker de Cloudflare que solo guarda datos cifrados. Lo despliega el usuario con su cuenta (`servidor/LEEME.md`); nunca subas secretos ni `.dev.vars` |
| `assets/` | Logo provisional, capturas del índice (`capturas/`), imagen para compartir (`compartir.jpg`), catálogo de fotos de ejemplo con créditos (`imagenes.json`) y `propuesta-nav.js` (selector entre propuestas) |
| `docs/contexto.md` | Datos reales, tono, reglas de honestidad, precios y requisitos técnicos. **Única fuente de verdad del contenido** |
| `docs/conceptos/` | La idea y el elemento firma de cada propuesta |
| `tools/` | QA: capturas y errores (`qa-shot.mjs`), enlaces (`linkcheck.mjs`), comprobación de red en la nube. Ver `tools/README.md` |
| `docs/relevo-3d.md` | Punto de entrada del relevo de la mejora 3D: estado, lo que falta y cómo trabajar |
| `docs/relevo/` | Anexos del relevo: estado de las propuestas 1, 3 y 5 y de la entrega, y resultados de los agentes (`resultados/`) |
| `tools/relevo/` | Guiones de orquestación de la revisión y la entrega, peso por página y composiciones de antes y después (`LEEME.md`) |
| `tools/verificacion/` | Scripts de verificación de las propuestas 1, 3 y 5 (`p1/`, `p3/`, `p5/`) y del panel de presupuestos (`presupuestos/`: local, nube, huella, cabecera y capturas), cada uno con su `LEEME.md` |

En local puede existir `_brief/` (ignorada por git) con los briefs internos completos: léelos si están, pero no los subas nunca (el repositorio es público).

## Reglas

- **Contenido:** solo los datos de `docs/contexto.md`. No inventes opiniones, cifras, premios, certificaciones ni clientes. Las fotos son de ejemplo y los renders 3D son ilustrativos: nunca se presentan como obras de Diego.
- **Textos** en español de España, con el tono de Diego (cercano y técnico).
- **Cada propuesta conserva su identidad** (tipografía, paleta, elemento firma). No las hagas parecidas entre sí.
- **Accesibilidad y movimiento:** teclado, foco visible, contraste AA, `prefers-reduced-motion` (fotograma estático, sin movimiento automático) y alternativa digna sin WebGL.
- **Fase de propuestas:** no quites el `noindex` ni la línea de `propuesta-nav.js`. Con `?limpio` en la URL se oculta el selector para hacer capturas.
- **Calidad:** sin errores de consola ni peticiones fallidas; QA a 1440 y 390 px y con `--reduced-motion` antes de dar algo por terminado. Mira las capturas tú mismo: los números no ven si algo es feo.
- **Publicar:** GitHub Pages sirve `main` y Diego puede estar mirándola. Trabaja en una rama y abre un PR; no fusiones ni empujes a `main` sin el visto bueno del usuario. Mensajes de commit en español.
- **Autonomía:** el usuario quiere que trabajes solo, sin preguntar entre pasos. Vigila el uso del plan: si está a punto de agotarse, para en un punto seguro, deja escrito en el §1 de `docs/relevo/estado-entrega.md` (o en el PR, si ya existe) dónde te has quedado y sigue tras el reinicio.

## Ver y probar

```bash
python3 -m http.server 8000      # en la raíz del repositorio → http://localhost:8000/
node tools/qa-shot.mjs http://localhost:8000/05-tu-primer-chapuzon/ /tmp/qa/p5 --widths=1440,390 --shots=8 --wait=6000
```

Secuencias de fotogramas, fps, GPU real y demás opciones en `tools/README.md`. En la nube, con otros agentes trabajando, usa `tools/nube/captura.sh` (los mismos argumentos, con cerrojo) en lugar de llamar a `qa-shot.mjs` directamente.

## Si trabajas en la nube (Claude Code on the web)

- Al empezar, el hook `SessionStart` ejecuta `tools/nube-comprobar.mjs` y te dice si la red deja llegar a jsDelivr, Unsplash, Poly Haven, etc. Si algo sale BLOQUEADO, pide al usuario que ponga el acceso a red del entorno en **Full** (claude.ai/code → entorno → engranaje). Mientras tanto, npm sí funciona.
- No hay GPU: WebGL va por software (unos 2 fps en la propuesta 5, frente a unos 75 fps con la GPU del PC del usuario). Juzga el aspecto con capturas y secuencias de fotogramas, no con fps; la fluidez real la comprueba el usuario en su PC o en el móvil, o una sesión local con `--gpu`.
- `gh pr …` no funciona allí (el proxy bloquea GraphQL); `gh api repos/…` (REST) sí. El PR se crea con `gh api repos/CristianDev994/aquareforma-propuestas/pulls -f title='…' -f head=mejora-3d -f base=main -F body=@cuerpo.md` (paso 10 de `docs/relevo/estado-entrega.md`), una sola vez y después de comprobar que no hay ya uno abierto desde `mejora-3d`; solo si esa llamada se rechaza, desde la tarjeta de cambios de la sesión.
- Chrome ya viene instalado (`CHROME_PATH`). ffmpeg y Blender no: `sudo apt-get install -y ffmpeg blender` (o sin `sudo` si eres root) si los necesitas.
