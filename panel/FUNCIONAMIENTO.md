# Panel de presupuestos de Aquareforma: cómo funciona

Lo pidió Diego el 7 de diciembre: «elaborar una factura para hacer cotizaciones», «con el logo y datos específicos», para pasar presupuestos a los clientes. Después se pidió que tuviera guardados todos sus presupuestos en un panel que **solo él pueda ver**, fácil de usar en el móvil y en el ordenador. Los requisitos están en el §13 de `docs/contexto.md`. El 10 de diciembre se añadió una llave maestra, para poder devolverle el acceso si un día lo olvida todo. Quien la guarda también podría leer los presupuestos: lo explica «Límites (dichos claro)», abajo.

Se publica en Cloudflare, en su propia dirección y con `noindex`: cómo, en [LEEME.md](LEEME.md).

## Cómo lo usa Diego

1. **La primera vez** («Empezar»): elige un PIN de 6 cifras (no deja los fáciles, como 123456 o 000000), activa si quiere la huella o la cara, y apunta o imprime su **llave de emergencia** (28 letras y números). El panel le pide escribir el último grupo para estar seguros de que la tiene bien apuntada.
2. **Al abrirlo:** el PIN o la huella. Se cierra solo tras 15 minutos sin tocarlo (se puede cambiar a 5, 30 o 60) y con el botón del candado.
3. **Inicio:** «Para hoy» le dice lo que tiene pendiente, con el botón de llamar, el de WhatsApp (con el mensaje ya escrito) y «¿Te ha respondido?» (aceptado o rechazado):
   - presupuestos enviados que caducan en 5 días o menos, y los que caducaron hace poco (con «Hacer la copia»: una copia con la fecha de hoy y un número nuevo, para revisarla y volver a enviarla);
   - enviados hace 3 días o más sin respuesta;
   - borradores a medias;
   - obras aceptadas que empiezan en las 2 próximas semanas.

   Debajo, las cifras del mes (presupuestado, aceptado y esperando respuesta, sin IVA), cuántos de los enviados este año se aceptaron, los estados y lo último. La primera vez, «Para empezar»: su nombre y NIF, su firma y el primer presupuesto.
4. **Nuevo presupuesto:** elige una plantilla (piscina nueva, reforma de piscina, mantenimiento, baño, cocina, reforma integral, impermeabilización o en blanco). Trae los trabajos y materiales típicos, sin cantidades ni precios: los pone él. Rellena el cliente, la obra (lugar, comienzo, plazo y entrega), los trabajos, los materiales con su metraje, las mejoras opcionales con su precio, el IVA y la forma de pago. La calculadora de piscina saca los metros de revestimiento, las piezas de coronación, la playa y la excavación a partir del largo, el ancho y las profundidades. Todo se guarda solo, y el número (`2026-004`) se aparta al escribir el primer dato: abrir una plantilla y salir no gasta ninguno. Al quitar una línea, un pago o una imagen (o el logo o la firma, en Ajustes), el aviso de abajo ofrece «Deshacer» unos segundos.
5. **Preparar PDF:** «Compartir» lo adjunta en WhatsApp o en el correo (en el móvil); también puede verlo, descargarlo o abrir el chat del cliente con el mensaje escrito. Al enviarlo, el presupuesto pasa a «Enviado» y el inicio le recordará si no responde.
6. **Clientes:** sus clientes con lo que les ha presupuestado, y los botones de llamar, WhatsApp, correo y «Nuevo presupuesto» para ese cliente. Los que no tienen nombre salen con su teléfono, su correo, la dirección o la población.
7. **El ordenador o un móvil nuevo:** Ajustes → Tus aparatos y la nube → «Conectar otro aparato». Sale un QR (se escanea con la cámara del otro móvil) y un código de 16 letras y números que dura 10 minutos y sirve una vez. En el otro aparato: «Ya lo uso en otro aparato».
   **Si en el otro aparato se pulsó «Empezar»,** ese aparato tiene un panel distinto (otra llave), y en la nube solo cabe uno. El panel lo reconoce: al activar la nube allí (con el enlace o con el código), al escribir el código de 16 en la casilla del de activación, o al abrir el enlace del QR, «Tus aparatos y la nube» explica qué pasa, cuántos presupuestos de ese aparato se perderían y ofrece «Quitar este panel y conectar». Pide el PIN de ese aparato y lo confirma (y avisa de que su llave de emergencia deja de servir). Luego lo vuelve a abrir directamente en «Conectar con tu otro aparato», con el código ya puesto si lo había, sin pasar por la bienvenida. Así no queda «Empezar» a mano.
8. **Si olvida el PIN:** «¿Has olvidado el PIN?» y la llave de emergencia, y elige uno nuevo. Si entra con la huella, también se lo cambia sin la llave: Ajustes → Seguridad → «Cambiar el PIN» → «Usar la huella». **Si pierde el móvil:** en el aparato nuevo, «Ya lo uso en otro aparato» → «Usa tu llave de emergencia»; con la copia en la nube, los presupuestos llegan solos. **Si lo olvida todo** (el PIN y la llave): quien mantiene el panel saca su llave de emergencia con la llave maestra (ver «Cómo está protegido») y él sigue como si la tuviera.
9. **Los precios de su web:** Ajustes → Precios de la web. Cambia el «desde» que ve la gente en aquareformaw.com (el m² de la piscina, los extras, cada servicio y las calidades), ve al momento cómo quedan unos ejemplos y pulsa «Publicar en la web»: la web los enseña en un minuto, como mucho. Hace falta conexión y la copia en la nube activada. «Volver a los de partida» escribe los de siempre, sin publicarlos.

Dos formas de dar el precio:

- **Un precio para toda la obra** (como en sus presupuestos de ahora): los trabajos y materiales salen como incluidos, sin precio cada uno.
- **Por partidas:** cantidad × precio de cada trabajo o material; el total es la suma.

En el móvil conviene abrirlo una vez con cobertura y elegir «Añadir a pantalla de inicio»: queda como una aplicación y funciona sin red. En el ordenador, Chrome y Edge lo instalan como aplicación con el botón de la barra de direcciones (Ajustes lo explica en cada aparato).

En Ajustes → Tu empresa y el PDF, «Título del documento» puede ser «Presupuesto» o «Cotización»: el PDF y los mensajes lo dicen bien en los dos casos («Esta cotización es válida hasta…», «Te envío la cotización…»).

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
- **PIN equivocado:** a partir del 5.º fallo seguido hay que esperar (30 s, 1 min, 2 min, 5 min, 15 min), también si se recarga la página. Al 10.º el PIN deja de valer en ese aparato y se entra con la huella o con la llave (y se elige uno nuevo). Dentro del panel, lo delicado (ver la llave, cambiar el PIN, conectar otro aparato, quitar el panel o borrar la nube) pide otra vez el PIN, o la huella si está activada: a los 5 fallos seguidos el panel se cierra, avisando antes, y la puerta dice por qué.
- **Al cerrar** (a mano, por tiempo o al volver tras más de 5 minutos en otra aplicación) se guarda lo pendiente y se borra de la memoria y de la pantalla todo lo descifrado.
- **La nube no puede leer nada** (ver «La nube»). Para conectar otro aparato, la llave viaja cifrada con el código de 16 de un solo uso, y el servidor solo ve el SHA-256 del código.
- **La llave maestra, para devolver el acceso.** La guarda quien mantiene el panel, fuera del panel y del repositorio. El panel solo tiene su parte pública (`RESCATE` en `web/js/config.js`, ECDH P-256). Con ella cierra una copia de la llave de emergencia (ECDH con una llave de un solo uso, HKDF y AES-GCM) y la deja en la nube la primera vez que se sincroniza. El servidor no puede abrirla. Si Diego olvida el PIN y pierde la llave, `herramientas/rescate.mjs` recoge esa copia con la llave maestra y da su llave de emergencia, y él elige un PIN nuevo en «¿Has olvidado el PIN?» ([LEEME.md](LEEME.md#si-diego-lo-olvida-todo)).
- **La página:** política de seguridad estricta (solo sus propios archivos, sin scripts de fuera ni en línea, sin enviar el origen a nadie), no se deja meter en marcos de otras webs (cabeceras de `web/_headers`), no se indexa, y los textos de Diego y de sus clientes entran siempre como texto (nunca como HTML).

### Límites (dichos claro)

- **El PIN frena a quien coge el móvil, no a quien ya ha copiado los datos.** Si alguien saca del aparato los datos guardados del navegador (con el móvil desbloqueado y herramientas de desarrollo, o con un programa malicioso), puede probar uno a uno el millón de PIN posibles fuera del panel: las 600 000 iteraciones lo hacen lento, pero con una tarjeta gráfica sería cuestión de minutos. La protección de verdad del aparato es su bloqueo de pantalla. La copia de la nube no tiene este problema: va cifrada con la llave de 128 bits, no con el PIN.
- **Va atado a su dirección.** El panel vive solo en la suya (`panel.aquareformaw.com`, en su propio Worker), sin compartir el sitio con otras páginas. Si algún día cambia de dirección, en la nueva empieza vacío: se conecta con el código de 16 desde el aparato de siempre (o con la llave), y la huella se vuelve a activar (va atada al dominio).
- **La llave maestra también abre los presupuestos.** Quien la tenga saca con ella la llave de emergencia de Diego y, con esa llave, puede leerlo todo. Así que no solo Diego puede leer sus presupuestos: también quien guarda la llave maestra. Por eso se guarda igual que la de Diego: en un gestor de contraseñas y en papel, nunca en el repositorio, en una foto ni en un mensaje. Cloudflare sigue sin poder leer nada.
- **Si se pierde la llave maestra,** se crea otra y el panel de Diego cierra una copia nueva la próxima vez que se abre con conexión. **Si alguien la ha visto,** también se crea otra, pero quien la vio pudo sacar ya la llave de Diego, y esa llave no se cambia sin empezar un panel nuevo: guardar una copia de seguridad, borrar la nube, empezar en un aparato sin datos y recuperar en él la copia.
- **Sin PIN, sin llave y sin la copia en la nube no hay vuelta atrás.** La copia para la llave maestra solo existe con la nube activada y tras la primera sincronización. Sin ella, nadie puede recuperar los presupuestos. Con la nube activada, además, otro aparato ya conectado sigue abriéndolos y puede crear un código para el aparato nuevo.
- **La huella depende del aparato y del navegador:** si no permiten PRF, el panel lo dice y se entra con el PIN.
- Si se borran los datos del navegador, lo del aparato se pierde: por eso la nube o las copias de seguridad. «Quitar el panel de este aparato» (Ajustes → Seguridad) sube antes a la nube lo pendiente y, si algo no se puede subir (sin conexión), avisa de que se perdería.

## Presupuestos, no facturas

No emite facturas a propósito. Según el calendario vigente (Real Decreto-ley 43/2026, de 24 de noviembre, que lo ha vuelto a retrasar; antes, la fecha era el 1 de julio de 2027), los autónomos que facturen con un programa tendrán que usar, antes del 6 de octubre de 2028, uno que cumpla el reglamento de Verifactu (registros de facturación encadenados, código QR en la factura y, en la modalidad Verifactu, envío a Hacienda). Eso es un programa de facturación o el gestor de Diego, no esta herramienta. Si Diego necesita facturas antes, que lo hable con su gestor.

A 15 de diciembre de 2026 ese decreto estaba en vigor, pero pendiente de convalidarse en el Congreso (votación prevista para el 22 de diciembre): si no se convalidara, hay que revisar esta fecha.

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
| `js/cripto.js` | El cifrado (WebCrypto): llave, claves derivadas, PIN, huella (WebAuthn con PRF), códigos y la copia para la llave maestra |
| `js/boveda.js` | La llave envuelta, los fallos de PIN, abrir, cerrar y el cierre automático |
| `js/datos.js` | El almacén cifrado en IndexedDB, numeración (`2026-001`…), copias de seguridad y paso desde la versión anterior |
| `js/nube.js` | La sincronización con el servidor (y la copia para la llave maestra) |
| `js/precios.js`, `js/precios-web.js` | Ajustes → Precios de la web; y las cifras que se pueden cambiar, sus límites y su comprobación (la misma en el panel, en el servidor y al construir la web) |
| `js/config.js` | La dirección de la nube: la del propio panel (vacía: nube desactivada), y la parte pública de la llave maestra (`RESCATE`; vacía: sin copia) |
| `js/ui.js`, `js/comun.js` | Piezas de pantalla (iconos, teclado del PIN, diálogos, avisos) y utilidades comunes (fechas, estados, enlaces, mensaje de seguimiento) |
| `js/qr.js` | El QR para conectar otro aparato |
| `js/calculos.js`, `js/plantillas.js`, `js/formato.js` | Importes, IVA y medidas de piscina; plantillas; euros, números y fechas en español |
| `js/pdf.js` | El PDF (A4, Helvetica) con pdf-lib, que se carga al preparar el primero |
| `sw.js`, `manifest.webmanifest`, `img/` | Para instalarlo en el móvil y abrirlo sin red (y el logo provisional, `img/logo-aquareforma.svg`) |
| `_headers` | Las cabeceras de seguridad que pone Cloudflare al servir los archivos |

pdf-lib 1.17.1 (MIT) está en [`web/vendor/pdf-lib/`](web/vendor/pdf-lib/) y qrcode-generator 2.0.4 (MIT) en [`web/vendor/qrcode-generator/`](web/vendor/qrcode-generator/), cada uno con su licencia y su `VERSION.txt`.

## La nube

La sirve el mismo Worker que el panel (`src/index.js`), en su misma dirección, bajo `/v1/`: Cloudflare manda allí solo esas rutas (`run_worker_first` en `wrangler.toml`) y sirve el resto de archivos tal cual. Todo vive en un único Durable Object con SQLite, que cabe en el plan gratuito.

**El servidor no puede leer nada.** Los presupuestos, los ajustes, el logo y la firma llegan ya cifrados (AES-GCM de 256 bits) con una llave que solo está en los aparatos de Diego. Por cada registro guarda su identificador, la fecha de su último cambio, si está borrado y los bytes cifrados. Para entrar, el panel manda un acceso que sale de la misma llave; aquí solo se guarda su SHA-256. La copia de la llave para la llave maestra tampoco la puede abrir: va cerrada con su parte pública, y la parte privada nunca pasa por el servidor. Quien entrase en la cuenta de Cloudflare vería datos ilegibles.

**La excepción, los precios de la web:** son públicos, así que van sin cifrar (en la tabla `web` del mismo almacén). Solo los cambia la cuenta del panel, y el servidor los comprueba con `web/js/precios-web.js` antes de guardarlos. No se borran al borrar la cuenta: la web sigue con ellos.

Sin la nube, el panel funciona igual en cada aparato: solo falta la sincronización (y quedan las copias de seguridad en archivo).

Todo va bajo `/v1/`, en JSON salvo los registros (bytes). Solo se aceptan peticiones desde la propia dirección del panel (y desde las webs de `ORIGENES`, si se pone alguna), salvo la lectura de los precios de la web, que vale desde cualquiera. Las que llevan cuenta van con `Authorization: Bearer <cuenta>.<acceso>`.

| Petición | Para qué |
|---|---|
| `POST /v1/alta` `{cuenta, verificador, codigo[, reactivar]}` | Da de alta la cuenta con el código. Si ya existe con el mismo verificador, la reconoce sin código (otro aparato del mismo panel). Si se borró, solo vuelve con `reactivar` («Volver a activarla»), también sin código (sin él, 409 `copia-borrada`), y si no hay otra cuenta en su sitio (409 `sin-sitio`) |
| `GET /v1/cambios?desde=N` | Lo que ha cambiado desde el número de cambio `N` (identificador, fecha, si está borrado) |
| `GET /v1/registros/:id` | Los bytes cifrados de un registro |
| `PUT /v1/registros/:id?actualizado=…[&borrado=1]` | Sube un registro. Gana el cambio más reciente: si en la nube hay uno más nuevo, responde 409 y el panel se lo baja |
| `GET /v1/estado` | Cuántos registros hay y cuánto ocupan |
| `POST /v1/vinculos` `{id, datos}` | Deja la llave cifrada con un código de un solo uso (10 minutos); el servidor solo ve el SHA-256 del código |
| `POST /v1/vinculos/recoger` `{id}` | El aparato nuevo la recoge (una vez) |
| `PUT /v1/rescate` `{sobre}` | Deja (o cambia) la copia de la llave cerrada con la llave maestra: `{v, para, epk, caja}` (`para` dice con qué llave maestra se abre) |
| `POST /v1/rescate/recoger` | Sin cuenta: con `Authorization: Bearer <código>`, el código que sale de la llave maestra (aquí solo está su SHA-256, en el secreto `RESCATE_VERIFICADOR`). Devuelve las copias |
| `DELETE /v1/cuenta` | Borra todo lo de la cuenta (registros, vínculos y su copia para la llave maestra). La cuenta queda marcada como borrada: sin acceso para nadie, sin ocupar sitio y con su contador de cambios, para que la misma llave pueda volver a activarla |
| `GET /v1/web/precios` | Sin cuenta: `{precios, actualizado}`, o `null` si Diego aún no los ha cambiado. Un minuto de caché en Cloudflare y en el navegador; `?fresco` se la salta (lo usa el panel) |
| `PUT /v1/web/precios` `{precios}` | Los cambia (400 `precios-no-validos`, con el `campo`, si alguno no vale) y vacía la caché |

Frenos: como mucho 20 accesos fallidos, 10 altas, 30 recogidas de vínculo y 10 intentos fallidos de recoger las copias por IP cada 10 minutos (luego responde 429). Cabeceras de seguridad en todas las respuestas (`no-store` salvo en la lectura de los precios de la web, `nosniff`, CSP `default-src 'none'`, `no-referrer`). Un registro puede ocupar hasta 40 MB (se guarda en trozos de 1,5 MB).

## Probarlo

En [LEEME.md](LEEME.md#probarlo-en-local) y en [`pruebas/navegador/`](pruebas/navegador/LEEME.md). El service worker solo se registra en `https` o en `localhost`. Primero va a la red y guarda lo nuevo, así que no hace falta cambiar la versión de la caché al cambiar un archivo; sí al añadir o quitar uno de su lista. Nunca guarda las respuestas de la nube (`/v1/`).
