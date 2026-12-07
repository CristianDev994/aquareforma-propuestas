# Aquareforma · Cinco propuestas de web

Cinco propuestas de diseño web para Aquareforma, empresa de reformas de viviendas y piscinas en la provincia de Málaga.

**Verlas en línea:** https://cristiandev994.github.io/aquareforma-propuestas/

| Propuesta | Idea |
|---|---|
| [1 · Bajo el agua](https://cristiandev994.github.io/aquareforma-propuestas/01-bajo-el-agua/) | Fondo de piscina animado en tiempo real (WebGL), con el logo dibujado en las teselas. |
| [2 · Antes y después](https://cristiandev994.github.io/aquareforma-propuestas/02-antes-y-despues/) | Comparador antes y después que se arrastra con la gota del logo. |
| [3 · Del plano a tu casa](https://cristiandev994.github.io/aquareforma-propuestas/03-del-plano-a-tu-casa/) | Casa en 3D que pasa del plano a la obra terminada, con simulador de presupuesto. |
| [4 · Costa del Sol](https://cristiandev994.github.io/aquareforma-propuestas/04-costa-del-sol/) | Mapa de las 19 zonas con WhatsApp por zona y versión en inglés. |
| [5 · Tu primer chapuzón](https://cristiandev994.github.io/aquareforma-propuestas/05-tu-primer-chapuzon/) | Configurador de piscina en 3D con precio orientativo y asistente para reformas. |

## Estructura

- `index.html`: índice con capturas, comparativa y lo que queda por decidir.
- `NN-nombre/`: cada propuesta, independiente (HTML, CSS y JavaScript sin compilar; las librerías se cargan desde CDN).
- `assets/`: logo provisional, capturas del índice, catálogo de fotos de ejemplo con sus créditos de Unsplash (`imagenes.json`) y `propuesta-nav.js`, el selector para pasar de una propuesta a otra.

Las páginas también se abren con doble clic en local, sin servidor.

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
