# Herramienta de presupuestos de Aquareforma

La pidió Diego el 7 de diciembre: «elaborar una factura para hacer cotizaciones», «con el logo y datos específicos», para pasar presupuestos a los clientes. Él rellena los datos del cliente y de la obra, y sale un PDF que manda por WhatsApp, por correo o por donde quiera. Los requisitos están en el §13 de [`docs/contexto.md`](../docs/contexto.md).

En línea: https://cristiandev994.github.io/aquareforma-propuestas/presupuestos/ (con `noindex`, como el resto).

## Cómo la usa Diego

1. **Ajustes, una sola vez:** su nombre y NIF o NIE (salen en la cabecera del PDF), la dirección, el logo (el provisional hasta que mande el suyo), su firma con el dedo, el título del documento (Presupuesto o Cotización), la validez, el IVA de siempre y sus textos de garantía y condiciones.
2. **Nuevo presupuesto:** elige una plantilla (piscina nueva, reforma de piscina, mantenimiento, baño, cocina, reforma integral, impermeabilización o en blanco). Trae los trabajos y materiales típicos, sin cantidades ni precios: los pone él.
3. **Rellena:** cliente, obra (lugar, comienzo, plazo y entrega), trabajos, materiales con su metraje, mejoras opcionales con su precio, IVA y forma de pago. La calculadora de piscina saca los metros de revestimiento, las piezas de coronación, la playa y la excavación a partir del largo, el ancho y las profundidades.
4. **Preparar PDF:** «Compartir» lo adjunta en WhatsApp o en el correo (en el móvil); también puede verlo, descargarlo o abrir el chat del cliente con el mensaje escrito.

Dos formas de dar el precio:

- **Un precio para toda la obra** (como en sus presupuestos de ahora): los trabajos y materiales salen como incluidos, sin precio cada uno.
- **Por partidas:** cantidad × precio de cada trabajo o material; el total es la suma.

En el móvil conviene abrirla una vez con cobertura y elegir «Añadir a pantalla de inicio»: queda como una aplicación y funciona sin red.

## Dónde están los datos

- En el propio dispositivo (IndexedDB, con `localStorage` de respaldo). No se envían a ningún servidor ni hay cuentas.
- Cada navegador y cada teléfono tienen los suyos. Para pasarlos a otro, o por si se borra el navegador: «Guardar copia» (un archivo `.json`) y «Recuperar una copia» en el otro. Al recuperar se mezclan: si un presupuesto está en los dos sitios, gana el más reciente.
- Si hay cambios sin copia, la lista lo recuerda: cuando nunca se ha guardado ninguna (a partir de tres presupuestos, o si el primero es de hace dos semanas) y cuando la última es de hace un mes o más. «Ahora no» lo calla una semana. Esas dos fechas se quedan en el navegador (`localStorage`) y no viajan en la copia; recuperar una copia más reciente cuenta como copia.
- La herramienta pide al navegador que no borre los datos por falta de espacio (`navigator.storage.persist`).
- Los datos van con la dirección de la página. Cuando la herramienta pase al dominio de Diego, en la dirección nueva empezará vacía: antes, «Guardar copia» en la vieja y «Recuperar una copia» en la nueva. Mientras esté en `cristiandev994.github.io`, ese almacenamiento lo comparten todas las páginas de ese dominio (las de otros repositorios de la misma cuenta también); otra razón para llevarla al dominio de Diego cuando lo tenga.

## Presupuestos, no facturas

No emite facturas a propósito. Según el calendario aprobado (Real Decreto-ley 15/2025), desde el 1 de julio de 2027 los autónomos tendrán que facturar con un programa que cumpla el reglamento de Verifactu (registros de facturación encadenados, código QR en la factura y, en la modalidad Verifactu, envío a Hacienda). Eso es un programa de facturación o el gestor de Diego, no esta herramienta. Si Diego necesita facturas antes, que lo hable con su gestor.

## IVA

- 21 % sumado, lo normal.
- 10 % sumado: reformas de vivienda que cumplen los requisitos (vivienda particular terminada hace al menos dos años y materiales que no pasen del 40 % de la base). La ayuda del formulario lo dice: si duda, su gestor.
- IVA no incluido: el total sale como «IVA no incluido».
- Inversión del sujeto pasivo: para obras subcontratadas por otra empresa o promotor; el PDF añade la nota del artículo 84.Uno.2.º f) de la Ley 37/1992.

## Archivos

| Ruta | Qué es |
|---|---|
| `index.html` | La página: cabecera, navegación y el contenedor donde se pintan las pantallas |
| `css/presupuestos.css` | Estilos (paleta de la marca y letra del sistema, sin fuentes externas) |
| `js/app.js` | Pantallas (lista, plantillas, editor, ajustes), guardado automático, diálogos del PDF y de la calculadora y firma |
| `js/datos.js` | Guardado en IndexedDB, numeración (`2026-001`…), copias de seguridad |
| `js/calculos.js` | Importes, IVA, totales, pagos y medidas de piscina |
| `js/plantillas.js` | Plantillas de trabajos y materiales, y los pagos por fases de piscina |
| `js/pdf.js` | El PDF (A4, Helvetica) con pdf-lib, que se carga al preparar el primero |
| `js/formato.js` | Euros, números y fechas en español |
| `sw.js`, `manifest.webmanifest`, `img/` | Para instalarla en el móvil y abrirla sin red |

pdf-lib 1.17.1 (MIT) está en [`../vendor/pdf-lib/`](../vendor/pdf-lib/), con su licencia y las de lo que lleva dentro en `VERSION.txt`.

## Probarla

```bash
python3 -m http.server 8000      # en la raíz del repositorio
# http://localhost:8000/presupuestos/
node tools/qa-shot.mjs http://localhost:8000/presupuestos/ /tmp/qa/pres --widths=1440,390 --shots=2 --wait=2500
```

El service worker solo se registra en `https` o en `localhost`. Si se cambia algún archivo de la lista de `sw.js`, no hace falta cambiar la versión de la caché: primero va a la red y guarda lo nuevo.
