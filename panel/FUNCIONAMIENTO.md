# Panel de presupuestos de Aquareforma: cómo funciona

Lo pidió Diego el 7 de diciembre: «elaborar una factura para hacer cotizaciones», «con el logo y datos específicos», para pasar presupuestos a los clientes. Después se pidió que tuviera guardados todos sus presupuestos en un panel que **solo él pueda ver**, fácil de usar en el móvil y en el ordenador. Los requisitos están en el §13 de `docs/contexto.md`.

Se publica en Cloudflare, en su propia dirección y con `noindex`: cómo, en [LEEME.md](LEEME.md).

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
- **En la nube, si está activada:** una copia cifrada en el mismo Worker de Cloudflare que sirve el panel (ver «La nube», abajo), que solo guarda bytes ilegibles. Sincroniza al abrir el panel, al cambiar algo (a los pocos segundos), cada minuto con el panel a la vista y al volver la cobertura. Sin cobertura todo sigue funcionando y se sube después. Si dos aparatos cambian el mismo presupuesto, gana el cambio más reciente; si el que está abierto en el editor cambia en otro aparato, el panel lo avisa y deja elegir.
- `web/js/config.js` apunta la nube a la propia dirección del panel. Si se deja vacía (`''`), la nube queda desactivada y el panel lo dice con calma («todavía no está activada en esta web»): todo funciona en el aparato.
- **Copias de seguridad en archivo** (Ajustes → Copias de seguridad): un `.json` cifrado con la llave del panel. Se recupera en el mismo panel, o en otro con la llave de emergencia. Al recuperar se mezclan: si un presupuesto está en los dos sitios, gana el más reciente, y los datos de la empresa solo entran si son más recientes (o si aquí aún no se habían rellenado). Sin la nube, el inicio recuerda guardar una copia de vez en cuando. Se pueden recuperar también las copias sin cifrar de la versión anterior de la herramienta.
- La primera vez que se abre el panel en un navegador que tenía la versión anterior (sin cifrar), se pasan sus presupuestos y ajustes al almacén cifrado y se borra lo viejo.
- El panel pide al navegador que no borre los datos por falta de espacio (`navigator.storage.persist`).

## Cómo está protegido

- **Una llave al azar de 128 bits** por panel: es la llave de emergencia (28 caracteres en base32 de Crockford, con 2 de control para avisar si se apunta mal). De ella salen, con HKDF, la clave que cifra los datos (AES-GCM de 256 bits, no exportable) y la cuenta y el acceso de la nube.
- **Todo va cifrado con AES-GCM:** cada presupuesto, su resumen para las listas, los ajustes, el logo y la firma, atado a su identificador (para que no se puedan cambiar de sitio). En claro solo quedan el identificador, la fecha del último cambio y si está borrado.
- **La llave se guarda envuelta:** con el PIN (PBKDF2-SHA-256, 600 000 iteraciones) y, si se activa, con la huella o la cara (llave de acceso de WebAuthn con la extensión PRF: el secreto no sale del aparato y el panel nunca ve la huella).
- **PIN equivocado:** a partir del 5.º fallo seguido hay que esperar (30 s, 1 min, 2 min, 5 min, 15 min), también si se recarga la página. Al 10.º el PIN deja de valer en ese aparato y se entra con la huella o con la llave (y se elige uno nuevo).
- **Al cerrar** (a mano, por tiempo o al volver tras más de 5 minutos en otra aplicación) se guarda lo pendiente y se borra de la memoria y de la pantalla todo lo descifrado.
- **La nube no puede leer nada** (ver «La nube»). Para conectar otro aparato, la llave viaja cifrada con el código de 16 de un solo uso, y el servidor solo ve el SHA-256 del código.
- **La página:** política de seguridad estricta (solo sus propios archivos, sin scripts de fuera ni en línea, sin enviar el origen a nadie), no se deja meter en marcos de otras webs (cabeceras de `web/_headers`), no se indexa, y los textos de Diego y de sus clientes entran siempre como texto (nunca como HTML).

### Límites (dichos claro)

- **El PIN frena a quien coge el móvil, no a quien ya ha copiado los datos.** Si alguien saca del aparato los datos guardados del navegador (con el móvil desbloqueado y herramientas de desarrollo, o con un programa malicioso), puede probar uno a uno el millón de PIN posibles fuera del panel: las 600 000 iteraciones lo hacen lento, pero con una tarjeta gráfica sería cuestión de minutos. La protección de verdad del aparato es su bloqueo de pantalla. La copia de la nube no tiene este problema: va cifrada con la llave de 128 bits, no con el PIN.
- **Va atado a su dirección.** El panel vive solo en la suya (un Worker de Diego), sin compartir el sitio con otras páginas. Si cambia de dirección (por ejemplo, al pasar al dominio de Diego), en la nueva empieza vacío: se conecta con el código de 16 desde el aparato de siempre (o con la llave), y la huella se vuelve a activar (va atada al dominio).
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

Todo lo que ve Diego está en `web/`:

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
| `js/config.js` | La dirección de la nube: la del propio panel (vacía: nube desactivada) |
| `js/ui.js`, `js/comun.js` | Piezas de pantalla (iconos, teclado del PIN, diálogos, avisos) y utilidades comunes (fechas, estados, enlaces, mensaje de seguimiento) |
| `js/qr.js` | El QR para conectar otro aparato |
| `js/calculos.js`, `js/plantillas.js`, `js/formato.js` | Importes, IVA y medidas de piscina; plantillas; euros, números y fechas en español |
| `js/pdf.js` | El PDF (A4, Helvetica) con pdf-lib, que se carga al preparar el primero |
| `sw.js`, `manifest.webmanifest`, `img/` | Para instalarlo en el móvil y abrirlo sin red (y el logo provisional, `img/logo-aquareforma.svg`) |
| `_headers` | Las cabeceras de seguridad que pone Cloudflare al servir los archivos |

pdf-lib 1.17.1 (MIT) está en [`web/vendor/pdf-lib/`](web/vendor/pdf-lib/) y qrcode-generator 2.0.4 (MIT) en [`web/vendor/qrcode-generator/`](web/vendor/qrcode-generator/), cada uno con su licencia y su `VERSION.txt`.

## La nube

La sirve el mismo Worker que el panel (`src/index.js`), en su misma dirección, bajo `/v1/`: Cloudflare manda allí solo esas rutas (`run_worker_first` en `wrangler.toml`) y sirve el resto de archivos tal cual. Todo vive en un único Durable Object con SQLite, que cabe en el plan gratuito.

**El servidor no puede leer nada.** Los presupuestos, los ajustes, el logo y la firma llegan ya cifrados (AES-GCM de 256 bits) con una llave que solo está en los aparatos de Diego. Por cada registro guarda su identificador, la fecha de su último cambio, si está borrado y los bytes cifrados. Para entrar, el panel manda un acceso que sale de la misma llave; aquí solo se guarda su SHA-256. Quien entrase en la cuenta de Cloudflare vería datos ilegibles.

Sin la nube, el panel funciona igual en cada aparato: solo falta la sincronización (y quedan las copias de seguridad en archivo).

Todo va bajo `/v1/`, en JSON salvo los registros (bytes). Solo se aceptan peticiones desde la propia dirección del panel (y desde las webs de `ORIGENES`, si se pone alguna). Las que llevan cuenta van con `Authorization: Bearer <cuenta>.<acceso>`.

| Petición | Para qué |
|---|---|
| `POST /v1/alta` `{cuenta, verificador, codigo}` | Da de alta la cuenta con el código. Si ya existe con el mismo verificador, la reconoce sin código (otro aparato del mismo panel) |
| `GET /v1/cambios?desde=N` | Lo que ha cambiado desde el número de cambio `N` (identificador, fecha, si está borrado) |
| `GET /v1/registros/:id` | Los bytes cifrados de un registro |
| `PUT /v1/registros/:id?actualizado=…[&borrado=1]` | Sube un registro. Gana el cambio más reciente: si en la nube hay uno más nuevo, responde 409 y el panel se lo baja |
| `GET /v1/estado` | Cuántos registros hay y cuánto ocupan |
| `POST /v1/vinculos` `{id, datos}` | Deja la llave cifrada con un código de un solo uso (10 minutos); el servidor solo ve el SHA-256 del código |
| `POST /v1/vinculos/recoger` `{id}` | El aparato nuevo la recoge (una vez) |
| `DELETE /v1/cuenta` | Borra la cuenta y todo lo suyo |

Frenos: como mucho 20 accesos fallidos, 10 altas y 30 recogidas de vínculo por IP cada 10 minutos (luego responde 429). Cabeceras de seguridad en todas las respuestas (`no-store`, `nosniff`, CSP `default-src 'none'`, `no-referrer`). Un registro puede ocupar hasta 40 MB (se guarda en trozos de 1,5 MB).

## Probarlo

En [LEEME.md](LEEME.md#probarlo-en-local) y en [`pruebas/navegador/`](pruebas/navegador/LEEME.md). El service worker solo se registra en `https` o en `localhost`. Primero va a la red y guarda lo nuevo, así que no hace falta cambiar la versión de la caché al cambiar un archivo; sí al añadir o quitar uno de su lista. Nunca guarda las respuestas de la nube (`/v1/`).
