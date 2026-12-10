# Aquareforma · Cinco propuestas de web

Cinco propuestas de diseño web para Aquareforma, empresa de reformas de viviendas y piscinas en la provincia de Málaga.

**Verlas en línea:** https://cristiandev994.github.io/aquareforma-propuestas/

| Propuesta | Idea |
|---|---|
| [1 · Bajo el agua](https://cristiandev994.github.io/aquareforma-propuestas/01-bajo-el-agua/) | Fondo de piscina animado en tiempo real (WebGL), con el logo dibujado en las teselas. |
| [2 · Antes y después](https://cristiandev994.github.io/aquareforma-propuestas/02-antes-y-despues/) | Comparador antes y después que se arrastra con la gota del logo. |
| [3 · Del plano a tu casa](https://cristiandev994.github.io/aquareforma-propuestas/03-del-plano-a-tu-casa/) | Casa en 3D que pasa del plano a la obra terminada, con simulador de presupuesto. |
| [4 · Costa del Sol](https://cristiandev994.github.io/aquareforma-propuestas/04-costa-del-sol/) | Mapa de las 19 zonas con WhatsApp por zona y versión en inglés. |
| [5 · Tu primer chapuzón](https://cristiandev994.github.io/aquareforma-propuestas/05-tu-primer-chapuzon/) | Configurador de piscina en 3D con precio orientativo, la obra en 8 fases hasta el primer chapuzón y asistente para reformas. |

Aparte de las webs, **[la herramienta de presupuestos](https://cristiandev994.github.io/aquareforma-propuestas/presupuestos/)** que pidió Diego: rellena los datos del cliente y de la obra y sale un PDF con su logo y sus datos para mandarlo por WhatsApp o por correo. Es también su panel privado: entra con PIN o huella, guarda cifrados todos sus presupuestos, le dice lo pendiente de cada día y, si se activa la copia en la nube, tiene lo mismo en el móvil y en el ordenador. Funciona sin red. Ver [`presupuestos/LEEME.md`](presupuestos/LEEME.md) y, para la nube, [`servidor/LEEME.md`](servidor/LEEME.md).

## Estructura

- `index.html`: índice con capturas, comparativa y lo que queda por decidir.
- `NN-nombre/`: cada propuesta, independiente (HTML, CSS y JavaScript sin compilar). Las fuentes y las fotos de ejemplo se cargan de Google Fonts y Unsplash.
- `presupuestos/`: la herramienta de presupuestos en PDF y el panel privado de Diego (sin compilar, instalable en el móvil, con los datos cifrados en el aparato).
- `servidor/`: la copia en la nube del panel, opcional (un Worker de Cloudflare que solo guarda datos cifrados). Se despliega aparte con la cuenta de Cloudflare: ver [`servidor/LEEME.md`](servidor/LEEME.md).
- `vendor/`: three.js (MIT), postprocessing (Zlib) y N8AO (CC0), servidos desde la propia web; cada carpeta lleva su licencia y las versiones están en `vendor/versiones.json`. Para la herramienta de presupuestos, pdf-lib (MIT) y qrcode-generator (MIT), con su versión y licencias en `vendor/pdf-lib/VERSION.txt` y `vendor/qrcode-generator/VERSION.txt`.
- `assets/`: logo provisional, capturas del índice, catálogo de fotos de ejemplo con sus créditos de Unsplash (`imagenes.json`) y `propuesta-nav.js`, el selector para pasar de una propuesta a otra.
- `assets/3d/`: lo común del 3D de las propuestas 1, 3 y 5: el núcleo (`nucleo3d.js`), el mapa de importación y los cielos HDR, texturas y modelos CC0 con sus créditos (`CREDITOS.md`). El código de terceros y las técnicas publicadas que se han programado, con sus licencias, están en [`assets/3d/CREDITOS-CODIGO.md`](assets/3d/CREDITOS-CODIGO.md).

Las propuestas 2 y 4 se abren con doble clic en local. Las 1, 3 y 5 necesitan un servidor para el 3D: `python3 -m http.server 8000` en la raíz y abrir http://localhost:8000/. Con doble clic salen en su versión sin 3D (la 1, con el agua sencilla).

## Para seguir trabajando

- `CLAUDE.md`: instrucciones para Claude (lo lee al empezar cualquier sesión, en local o en la nube).
- `docs/traspaso-3d.md`: la tarea en curso, mejorar el 3D y las animaciones de las propuestas 1, 3 y 5.
- `docs/contexto.md` y `docs/conceptos/`: datos reales, reglas y la idea de cada propuesta.
- `tools/`: comprobaciones automáticas (capturas, errores, enlaces). Ver `tools/README.md`.
- La etiqueta `v1-entregada` marca la versión enviada a Diego.

## Antes de publicar la web definitiva

- Quitar de la propuesta elegida `<meta name="robots" content="noindex, nofollow">` y la línea de `propuesta-nav.js`.
- Cambiar el logo provisional, las fotos de ejemplo y los precios orientativos por los reales.
- Añadir aviso legal, privacidad y cookies, y poner el dominio definitivo en `canonical` y en los datos estructurados.
