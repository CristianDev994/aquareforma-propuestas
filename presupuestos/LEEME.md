# Panel de presupuestos de Aquareforma

Lo pidió Diego el 7 de diciembre: «elaborar una factura para hacer cotizaciones», «con el logo y datos específicos», para pasar presupuestos a los clientes. Después se pidió que tuviera guardados todos sus presupuestos en un panel que **solo él pueda ver**, fácil de usar en el móvil y en el ordenador. Los requisitos están en el §13 de [`docs/contexto.md`](../docs/contexto.md).

En línea: https://cristiandev994.github.io/aquareforma-propuestas/presupuestos/ (con `noindex`, como el resto).

## Cómo lo usa Diego

1. **La primera vez** («Empezar»): elige un PIN de 6 cifras (no deja los fáciles, como 123456 o 000000), activa si quiere la huella o la cara, y apunta o imprime su **llave de emergencia** (28 letras y números). El panel le pide escribir el último grupo para estar seguros de que la tiene bien apuntada.
2. **Al abrirlo:** el PIN o la huella. Se cierra solo tras 15 minutos sin tocarlo (se puede cambiar a 5, 30 o 60) y con el botón del candado.
3. **Inicio:** «Para hoy» le dice lo que tiene pendiente, con el botón de llamar, el de WhatsApp (con el mensaje ya escrito) y «¿Te ha respondido?» (aceptado o rechazado):
   - presupuestos enviados que caducan en 5 días o menos, y los que caducaron hace poco;
   - enviados hace 3 días o más sin respuesta;
   - borradores a medias;
   - obras aceptadas que empiezan en las 2 próximas semanas.

   Debajo, las cifras del mes (presupuestado, aceptado y esperando respuesta, sin IVA), cuántos de los enviados este año se aceptaron, los estados y lo último. La primera vez, «Para empezar»: su nombre y NIF, su firma y el primer presupuesto.
4. **Nuevo presupuesto:** elige una plantilla (piscina nueva, reforma de piscina, mantenimiento, baño, cocina, reforma integral, impermeabilización o en blanco). Trae los trabajos y materiales típicos, sin cantidades ni precios: los pone él. Rellena el cliente, la obra (lugar, comienzo, plazo y entrega), los trabajos, los materiales con su metraje, las mejoras opcionales con su precio, el IVA y la forma de pago. La calculadora de piscina saca los metros de revestimiento, las piezas de coronación, la playa y la excavación a partir del largo, el ancho y las profundidades. Todo se guarda solo.
5. **Preparar PDF:** «Compartir» lo adjunta en WhatsApp o en el correo (en el móvil); también puede verlo, descargarlo o abrir el chat del cliente con el mensaje escrito. Al enviarlo, el presupuesto pasa a «Enviado» y el inicio le recordará si no responde.
6. **Clientes:** sus clientes con lo que les ha presupuestado, y los botones de llamar, WhatsApp, correo y «Nuevo presupuesto» para ese cliente.
7. **El ordenador o un móvil nuevo:** Ajustes → Tus aparatos y la nube → «Conectar otro aparato». Sale un QR (se escanea con la cámara del otro móvil) y un código de 16 letras y números que dura 10 minutos y sirve una vez. En el otro aparato: «Ya lo uso en otro aparato».
8. **Si olvida el PIN:** «¿Has olvidado el PIN?» y la llave de emergencia, y elige uno nuevo. **Si pierde el móvil:** en el aparato nuevo, «Ya lo uso en otro aparato» → «Usa tu llave de emergencia»; con la copia en la nube, los presupuestos llegan solos.

Dos formas de dar el precio:

- **Un precio para toda la obra** (como en sus presupuestos de ahora): los trabajos y materiales salen como incluidos, sin precio cada uno.
- **Por partidas:** cantidad × precio de cada trabajo o material; el total es la suma.

En el móvil conviene abrirlo una vez con cobertura y elegir «Añadir a pantalla de inicio»: queda como una aplicación y funciona sin red.

## Dónde están los datos

- **En cada aparato, cifrados** (IndexedDB). Sin el PIN, la huella o la llave de emergencia no se pueden leer.
- **En la nube, si está activada:** una copia cifrada en un servidor pequeño de Cloudflare ([`../servidor/`](../servidor/LEEME.md)) que solo guarda bytes ilegibles. Sincroniza al abrir el panel, al cambiar algo (a los pocos segundos), cada minuto con el panel a la vista y al volver la cobertura. Sin cobertura todo sigue funcionando y se sube después. Si dos aparatos cambian el mismo presupuesto, gana el cambio más reciente; si el que está abierto en el editor cambia en otro aparato, el panel lo avisa y deja elegir.
- Mientras `js/config.js` no tenga la dirección del servidor, la nube está desactivada y el panel lo dice con calma («todavía no está activada en esta web»): todo funciona en el aparato.
- **Copias de seguridad en archivo** (Ajustes → Copias de seguridad): un `.json` cifrado con la llave del panel. Se recupera en el mismo panel, o en otro con la llave de emergencia. Al recuperar se mezclan: si un presupuesto está en los dos sitios, gana el más reciente, y los datos de la empresa solo entran si son más recientes (o si aquí aún no se habían rellenado). Sin la nube, el inicio recuerda guardar una copia de vez en cuando. Se pueden recuperar también las copias sin cifrar de la versión anterior de la herramienta.
- La primera vez que se abre el panel en un navegador que tenía la versión anterior (sin cifrar), se pasan sus presupuestos y ajustes al almacén cifrado y se borra lo viejo.
- El panel pide al navegador que no borre los datos por falta de espacio (`navigator.storage.persist`).

## Cómo está protegido

- **Una llave al azar de 128 bits** por panel: es la llave de emergencia (28 caracteres en base32 de Crockford, con 2 de control para avisar si se apunta mal). De ella salen, con HKDF, la clave que cifra los datos (AES-GCM de 256 bits, no exportable) y la cuenta y el acceso de la nube.
- **Todo va cifrado con AES-GCM:** cada presupuesto, su resumen para las listas, los ajustes, el logo y la firma, atado a su identificador (para que no se puedan cambiar de sitio). En claro solo quedan el identificador, la fecha del último cambio y si está borrado.
- **La llave se guarda envuelta:** con el PIN (PBKDF2-SHA-256, 600 000 iteraciones) y, si se activa, con la huella o la cara (llave de acceso de WebAuthn con la extensión PRF: el secreto no sale del aparato y el panel nunca ve la huella).
- **PIN equivocado:** a partir del 5.º fallo seguido hay que esperar (30 s, 1 min, 2 min, 5 min, 15 min), también si se recarga la página. Al 10.º el PIN deja de valer en ese aparato y se entra con la huella o con la llave (y se elige uno nuevo).
- **Al cerrar** (a mano, por tiempo o al volver tras más de 5 minutos en otra aplicación) se guarda lo pendiente y se borra de la memoria y de la pantalla todo lo descifrado.
- **La nube no puede leer nada** (ver [`../servidor/LEEME.md`](../servidor/LEEME.md)). Para conectar otro aparato, la llave viaja cifrada con el código de 16 de un solo uso, y el servidor solo ve el SHA-256 del código.
- **La página:** política de seguridad estricta (solo sus propios archivos, sin scripts de fuera ni en línea, sin enviar el origen a nadie), no se deja meter en marcos de otras webs, y los textos de Diego y de sus clientes entran siempre como texto (nunca como HTML).

### Límites (dichos claro)

- **El PIN frena a quien coge el móvil, no a quien ya ha copiado los datos.** Si alguien saca del aparato los datos guardados del navegador (con el móvil desbloqueado y herramientas de desarrollo, o con un programa malicioso), puede probar uno a uno el millón de PIN posibles fuera del panel: las 600 000 iteraciones lo hacen lento, pero con una tarjeta gráfica sería cuestión de minutos. La protección de verdad del aparato es su bloqueo de pantalla. La copia de la nube no tiene este problema: va cifrada con la llave de 128 bits, no con el PIN.
- **Mientras esté en `cristiandev994.github.io`,** ese «sitio» lo comparten todas las páginas de la misma cuenta de GitHub: otra página de allí podría leer los datos cifrados del panel (y probar PIN como en el punto anterior) o cambiar los archivos que el panel guarda para funcionar sin red. Hoy no hay ninguna página así, pero conviene llevar el panel a un dominio de Diego (mejor uno solo para él, como `panel.` y su dominio). En la dirección nueva empieza vacío: se conecta con el código de 16 desde el aparato de siempre (o con la llave), y la huella se vuelve a activar (va atada al dominio).
- **Sin PIN y sin llave no hay vuelta atrás**: nadie puede recuperar los presupuestos (es lo que los hace privados). Con la nube activada, otro aparato ya conectado sigue abriéndolos y puede crear un código para el aparato nuevo.
- **La huella depende del aparato y del navegador:** si no permiten PRF, el panel lo dice y se entra con el PIN.
- Si se borran los datos del navegador, lo del aparato se pierde: por eso la nube o las copias de seguridad.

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
| `index.html` | La página: cabecera, navegación, el contenedor de las pantallas y la política de seguridad |
| `css/presupuestos.css` | Estilos (paleta de la marca y letra del sistema, sin fuentes externas). Barra de navegación abajo hasta 1023 px y arriba desde 1024 |
| `js/app.js` | Arranque, rutas, lista, plantillas, editor, ajustes de la empresa, guardado automático, PDF, calculadora y firma |
| `js/entrada.js` | La puerta: bienvenida, PIN, huella, llave de emergencia, olvido del PIN y conectar otro aparato |
| `js/inicio.js` | Inicio («Para hoy», cifras, estados, lo último) y clientes |
| `js/seguridad.js` | Ajustes de seguridad, nube y aparatos, y copias de seguridad |
| `js/cripto.js` | El cifrado (WebCrypto): llave, claves derivadas, PIN, huella (WebAuthn con PRF) y códigos |
| `js/boveda.js` | La llave envuelta, los fallos de PIN, abrir, cerrar y el cierre automático |
| `js/datos.js` | El almacén cifrado en IndexedDB, numeración (`2026-001`…), copias de seguridad y paso desde la versión anterior |
| `js/nube.js` | La sincronización con el servidor |
| `js/config.js` | La dirección del servidor de la nube (vacía: nube desactivada) |
| `js/ui.js`, `js/comun.js` | Piezas de pantalla (iconos, teclado del PIN, diálogos, avisos) y utilidades comunes (fechas, estados, enlaces, mensaje de seguimiento) |
| `js/qr.js` | El QR para conectar otro aparato |
| `js/calculos.js`, `js/plantillas.js`, `js/formato.js` | Importes, IVA y medidas de piscina; plantillas; euros, números y fechas en español |
| `js/pdf.js` | El PDF (A4, Helvetica) con pdf-lib, que se carga al preparar el primero |
| `sw.js`, `manifest.webmanifest`, `img/` | Para instalarlo en el móvil y abrirlo sin red |

pdf-lib 1.17.1 (MIT) está en [`../vendor/pdf-lib/`](../vendor/pdf-lib/) y qrcode-generator 2.0.4 (MIT) en [`../vendor/qrcode-generator/`](../vendor/qrcode-generator/), cada uno con su licencia y su `VERSION.txt`.

## Probarlo

```bash
python3 -m http.server 8000 --bind 127.0.0.1     # en la raíz del repositorio → http://localhost:8000/presupuestos/
node tools/qa-shot.mjs http://localhost:8000/presupuestos/ /tmp/qa/pres --widths=1440,390 --shots=2 --wait=2500
```

`qa-shot` solo ve la bienvenida. Las pruebas de extremo a extremo (sin nube, con la nube en local, la huella con un autenticador virtual y la cabecera a todos los anchos) están en [`../tools/verificacion/presupuestos/`](../tools/verificacion/presupuestos/LEEME.md).

El service worker solo se registra en `https` o en `localhost`. Primero va a la red y guarda lo nuevo, así que no hace falta cambiar la versión de la caché al cambiar un archivo; sí al añadir o quitar uno de su lista.
