# Aquareforma · cinco propuestas de web

Instrucciones para Claude. Léelas antes de tocar nada.

## Qué es esto

Cinco propuestas de web estáticas (HTML, CSS y JavaScript sin compilar) para Aquareforma, la empresa de reformas de viviendas y piscinas de Diego en la provincia de Málaga. Las prepara un diseñador web (el usuario de este repositorio) para que Diego elija una o una mezcla. Están publicadas con GitHub Pages desde la rama `main`: https://cristiandev994.github.io/aquareforma-propuestas/ (con `noindex`). La etiqueta `v1-entregada` marca la versión que se le envió a Diego.

**Desde el 13 de diciembre de 2026 la oficial es la propuesta 5**, la que se publica en https://aquareformaw.com: las otras cuatro quedan como archivo y no se tocan.

## Tarea actual

**[docs/traspaso-3d.md](docs/traspaso-3d.md): llevar el 3D y las animaciones de las propuestas 1, 3 y 5 al máximo realismo posible.** Empieza por ahí: tiene el encargo del usuario con sus palabras, el estado del código, el plan por propuesta y cómo entregar.

## Dónde está cada cosa

| Ruta | Qué es |
|---|---|
| `index.html` | Índice para Diego: capturas, comparativa y lo que falta por decidir |
| `01-bajo-el-agua/` … `05-tu-primer-chapuzon/` | Una propuesta por carpeta (`index.html`, `css/`, `js/`). La 5 tiene además `obras.html`, la página con todas las fotos y vídeos de Diego (`/obras` en la web definitiva) |
| `assets/` | Logo provisional, capturas del índice (`capturas/`), imagen para compartir (`compartir.jpg`), catálogo de fotos de ejemplo con créditos (`imagenes.json`) y `propuesta-nav.js` (selector entre propuestas) |
| `docs/contexto.md` | Datos reales, tono, reglas de honestidad, precios y requisitos técnicos. **Única fuente de verdad del contenido** |
| `docs/conceptos/` | La idea y el elemento firma de cada propuesta |
| `tools/` | QA: capturas y errores (`qa-shot.mjs`), enlaces (`linkcheck.mjs`), comprobación de red en la nube. Ver `tools/README.md` |
| `panel/` | El panel privado de presupuestos de Diego, listo para Cloudflare Workers (web + copia cifrada en la nube). Ver `panel/LEEME.md`. **No va a `main`** |
| `sitio/` | La web definitiva (https://aquareformaw.com): la propuesta 5 construida con `sitio/construir.mjs` y publicada en Cloudflare, con las páginas legales y los precios que Diego cambia en su panel. Ver `sitio/LEEME.md`. **No va a `main`** |

En local puede existir `_brief/` (ignorada por git) con los briefs internos completos: léelos si están, pero no los subas nunca (el repositorio es público).

## Reglas

- **Contenido:** solo los datos de `docs/contexto.md`. No inventes opiniones, cifras, premios, certificaciones ni clientes. En las propuestas 1 a 4 las fotos son de ejemplo, y los renders 3D son siempre ilustrativos: nunca se presentan como obras de Diego. La propuesta 5 solo lleva fotos y vídeos reales de obras de Diego (`05-tu-primer-chapuzon/img/obras/`): no les pongas la etiqueta de ejemplo ni le vuelvas a meter fotos de banco de imágenes (ver `docs/contexto.md`, reglas de honestidad).
- **Textos** en español de España, con el tono de Diego (cercano y técnico).
- **Cada propuesta conserva su identidad** (tipografía, paleta, elemento firma). No las hagas parecidas entre sí.
- **Accesibilidad y movimiento:** teclado, foco visible, contraste AA, `prefers-reduced-motion` (fotograma estático, sin movimiento automático) y alternativa digna sin WebGL.
- **Fase de propuestas:** no quites el `noindex` ni la línea de `propuesta-nav.js`. Con `?limpio` en la URL se oculta el selector para hacer capturas. La web definitiva los quita al construirse (`sitio/`), sin tocar la propuesta.
- **Calidad:** sin errores de consola ni peticiones fallidas; QA a 1440 y 390 px y con `--reduced-motion` antes de dar algo por terminado. Mira las capturas tú mismo: los números no ven si algo es feo.
- **El panel de presupuestos (`panel/`) y la web definitiva (`sitio/`) no se publican en GitHub Pages:** al pasar cambios a `main`, déjalos fuera. Se despliegan en Cloudflare (`panel/LEEME.md`, `sitio/LEEME.md`). La web definitiva sale de la propuesta 5: un cambio en ella llega a aquareformaw.com al volver a publicar (`cd sitio && npm run desplegar`).
- **Publicar:** GitHub Pages sirve `main` y Diego puede estar mirándola. Trabaja en una rama y abre un PR; no fusiones ni empujes a `main` sin el visto bueno del usuario. Mensajes de commit en español.
- **Autonomía:** el usuario quiere que trabajes solo, sin preguntar entre pasos. Vigila el uso del plan: si está a punto de agotarse, para en un punto seguro, deja escrito en el PR o en `docs/traspaso-3d.md` dónde te has quedado y sigue tras el reinicio.

## Ver y probar

```bash
python3 -m http.server 8000      # en la raíz del repositorio → http://localhost:8000/
node tools/qa-shot.mjs http://localhost:8000/05-tu-primer-chapuzon/ /tmp/qa/p5 --widths=1440,390 --shots=8 --wait=6000
```

Secuencias de fotogramas, fps, GPU real y demás opciones en `tools/README.md`.

## Si trabajas en la nube (Claude Code on the web)

- Al empezar, el hook `SessionStart` ejecuta `tools/nube-comprobar.mjs` y te dice si la red deja llegar a jsDelivr, Unsplash, Poly Haven, etc. Si algo sale BLOQUEADO, pide al usuario que ponga el acceso a red del entorno en **Full** (claude.ai/code → entorno → engranaje). Mientras tanto, npm sí funciona.
- No hay GPU: WebGL va por software (unos 2 fps en la propuesta 5, frente a unos 75 fps con la GPU del PC del usuario). Juzga el aspecto con capturas y secuencias de fotogramas, no con fps; la fluidez real la comprueba el usuario en su PC o en el móvil, o una sesión local con `--gpu`.
- La propuesta 5 mide lo que aguanta el equipo antes de enseñar la escena (`js/escena/rendimiento.js`, ver `docs/rendimiento-navegadores.md`). Con WebGL por software no llega, así que en la nube **sale sin 3D (el póster)**. Para ver la escena, fuerza la calidad con `?calidad=baja|media|alta`, que no calibra. `?rendimiento` enseña un cuadro con el nivel, el escalón y los fps.
- `gh pr …` no funciona allí (el proxy bloquea GraphQL); `gh api repos/…` sí. El PR se crea desde la tarjeta de cambios de la sesión.
- Chrome ya viene instalado (`CHROME_PATH`). ffmpeg y Blender no: `sudo apt-get install -y ffmpeg blender` (o sin `sudo` si eres root) si los necesitas.
