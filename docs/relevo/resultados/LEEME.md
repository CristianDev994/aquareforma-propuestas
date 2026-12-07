# Resultados de los agentes de la mejora 3D

Informes finales que devolvió cada agente de los flujos de la sesión anterior (7 de diciembre de 2026): los dos
de la base común, uno por etapa de cada propuesta y la revisión técnica de la ronda 1 de la propuesta 1. Son la memoria en bruto de
lo hecho; el estado ordenado está en [`docs/relevo-3d.md`](../../relevo-3d.md) y en los anexos
[`estado-p1.md`](../estado-p1.md), [`estado-p3.md`](../estado-p3.md) y [`estado-p5.md`](../estado-p5.md).

| Archivo | Entradas (`etiqueta` → `commit`) |
|---|---|
| `resultados-base.json` | Base común, antes de las etapas: núcleo 3D (`nucleo3d.js`) y banco de pruebas → `338f018` · recursos CC0 ampliados (registro `recursos.json`, texturas, atlas y modelos, y los descartados) → `6103665` |
| `resultados-p1.json` | Etapa 1 → `816e838` · etapa 2 → `06d4306` · etapa 3 → `7ae9681` · etapa 4 → `68d63e8` · **revisión técnica 1** (sin commit: no hubo corrección) |
| `resultados-p3.json` | Etapa 1 → `ec24b13` · etapa 2 → `6352303` · etapa 3 → `d27845f` · etapa 4 → `0c49d99` |
| `resultados-p5.json` | Etapa 1 → `d2f1d2f` · etapa 2 → `44f314e` · etapa 3 → `bf34055` · etapa 4 → `c79aa2d` |

**Formato.** Cada archivo es una lista de `{ etiqueta, agente, resultado }`:

- `agente` es el identificador interno del agente en aquella sesión; ya no sirve para nada.
- En la base, `resultado` lleva `resumen`, `api` (la API del núcleo, explicada), `archivos`, `capturas`,
  `verificado`, `problemas` y `commit`. El banco de pruebas que cita en `_prueba/nucleo/` no se subió
  (`_prueba/` está en `.gitignore`); en el relevo se copió, con las pruebas en Node, a
  [`tools/verificacion/nucleo/`](../../../tools/verificacion/nucleo/LEEME.md).
- En las etapas, `resultado` lleva `resumen`, `hecho`, `pendiente`, `problemas` (incluidas las peticiones al
  coordinador), `capturas`, `coste` y `commit`.
- En la revisión técnica de la P1, `resultado` lleva `veredicto`, `hallazgos` (13: 4 medios y 9 leves, cada
  uno con `gravedad`, `area`, `descripcion`, `evidencia` y `propuesta`) y `capturas`. Es lo mismo que
  [`tools/relevo/revision-tecnica-p1-ronda1.json`](../../../tools/relevo/revision-tecnica-p1-ronda1.json), que
  es el que se pasa en `args.previas.tecnica` (ver [`tools/relevo/LEEME.md`](../../../tools/relevo/LEEME.md)).

**Qué se cambió al copiarlos.** La ruta de la carpeta temporal de la sesión anterior se sustituyó por
`/tmp/aqf-bloc` y, en una frase de la P1, la palabra con que se nombraba esa carpeta por «bloc de notas». Nada
más. Las capturas y los scripts que citan en `/tmp/aqf-bloc/…` **ya no existen**: se rehacen con
`tools/verificacion/p1|p3|p5/`, `tools/verificacion/nucleo/` y las recetas de cada `estado-pN.md` (§7).

**Cuidado al leerlos.** Las cifras y los «pendientes» son del momento de cada etapa; si chocan con el diario
de la propuesta (`docs/analisis-3d/progreso-0N.md`) o con su `estado-pN.md`, manda el diario. Un nombre de
archivo de la P5 (`poster-movil@2x…`) parece una dirección de correo para un `grep` de privacidad: es un falso
positivo.
