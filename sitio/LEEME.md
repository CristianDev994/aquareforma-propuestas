# La web de Aquareforma · aquareformaw.com

La web definitiva es la **propuesta 5** («Tu primer chapuzón»), publicada en Cloudflare en **https://aquareformaw.com** (`www.aquareformaw.com` lleva a ella). Esta carpeta no tiene una copia de la web: la construye a partir de `../05-tu-primer-chapuzon/`, así que cualquier mejora se hace en la propuesta y se vuelve a publicar.

## Qué hace `construir.mjs`

Deja en `dist/` (ignorada por git) lo que se publica:

- La propuesta 5 (`index.html`, `obras.html`, `css/`, `js/`, `img/`) y lo compartido que usa: `assets/3d/` (núcleo 3D, cielos, texturas y modelos CC0 con sus créditos), `vendor/` (three.js, postprocessing y N8AO con sus licencias) y el logo.
- En `index.html`: quita el `noindex` y el selector entre propuestas, pone `https://aquareformaw.com/` en la canónica, en Open Graph y en los datos estructurados, enlaza las páginas legales del pie, quita «Propuesta de diseño» de la nota de las fotos y añade `<meta name="aqf-precios">`, la dirección de la que la web lee los precios que Diego cambia en su panel, y `<meta name="aqf-solicitudes">`, para que los formularios manden las solicitudes a la web (ver «Los formularios»). Cada cambio busca el texto exacto: si la propuesta cambia y ya no está, se para con un error en vez de publicar algo a medias.
- En `obras.html`, la página con todas las fotos y vídeos de Diego, lo mismo: sin `noindex`, con `https://aquareformaw.com/obras` en la canónica y en Open Graph, con los enlaces legales y con `<meta name="aqf-solicitudes">`. Es una galería, sin 3D. Se sirve en `/obras` (`/obras.html` y `/obras/` llevan ahí), y los enlaces de las dos páginas a ella pasan a `/obras`.
- Las páginas de `paginas/` sobre `paginas/plantilla.html`: aviso legal, privacidad, cookies y la de error (404), con los datos del titular de `titular.json`. Llevan `noindex` (no aportan nada en Google, y así tampoco sale en él el nombre completo del titular). Además, `robots.txt`, `sitemap.xml` y `_headers` (las cabeceras de seguridad, y una semana de caché para fotos, cielos, texturas y modelos).
- Antes de nada comprueba que los precios de partida de la web (`PRECIOS` en `js/main.js`) son los del panel (`../panel/web/js/precios-web.js`). Si se cambia uno, hay que cambiar los dos.

## Los precios los pone Diego

En el panel, **Ajustes → Precios de la web**: el «desde» de cada servicio, el del m² de la piscina, los extras y las calidades. Al pulsar «Publicar en la web» se guardan en la nube del panel (`PUT /v1/web/precios`, con su cuenta) y la web los lee de `https://panel.aquareformaw.com/v1/web/precios` (público, con un minuto de caché). La web solo coge cifras dentro de los mismos límites que el panel, y todas o ninguna; si no llegan (sin conexión, o el panel caído), enseña las suyas. Los textos y los plazos no se cambian desde el panel.

## Los formularios: al correo de Diego

Todo lo que se pide desde la web le llega a Diego a su correo (`dwvg2025@hotmail.com`), con las fotos adjuntas: el presupuesto del configurador de piscinas y del asistente de reformas, la visita del comprobador de zonas, el aviso del mantenimiento por cuota, «Pedir presupuesto» de la página de obras, «Hablemos de tu obra» y «Trabaja con nosotros». Quien lo manda elige cómo quiere que le contesten (WhatsApp, llamada o email), y el correo lo dice arriba, con botones para escribirle por WhatsApp, llamarle o contestarle desde el móvil.

- En la página, `js/solicitud.js` de la propuesta: los dos formularios y la ventana «Pedir presupuesto», con sus comprobaciones, las fotos (reducidas en el navegador a 1600 px, unos 300-500 kB cada una, hasta 6) y los avisos. Si el envío falla, ofrece mandarlo por WhatsApp, llamar o copiar el mensaje, sin perder lo escrito. Sin `<meta name="aqf-solicitudes">` (la propuesta en GitHub Pages) abre WhatsApp o el correo con el mensaje escrito, como antes.
- En Cloudflare, `src/web.js` (`POST /api/solicitud`): comprueba los datos y manda el correo con Cloudflare Email Service. No guarda nada: ni base de datos ni registros con los datos de nadie. Solo acepta envíos desde la propia web, como mucho 5 por minuto desde la misma conexión, y descarta en silencio los de programas (un campo oculto que una persona no rellena y un envío demasiado rápido).
- Solo puede escribir a la dirección de Diego: está fija en `wrangler.toml` (`[[send_email]]`). El remitente es `web@aquareformaw.com` y, con «Responder», la respuesta le llega a quien lo mandó si dejó su email.

**Para que funcione (una vez, en Cloudflare, con la cuenta del dominio):**

1. *Compute → Email Service → Email Sending*: dar de alta `aquareformaw.com`. Cloudflare añade solo los registros DNS que hacen falta para enviar (SPF y DKIM en un subdominio de rebotes, y DMARC si no hay).
2. *Email Routing → Destination addresses*: añadir `dwvg2025@hotmail.com`. Cloudflare le manda a Diego un correo para verificarla: tiene que pulsar el enlace. Hasta entonces los envíos fallan (y la web ofrece WhatsApp, llamar o copiar).
3. `npm run desplegar`, y mandar una solicitud de prueba desde la web. Si a Diego le llega a «Correo no deseado», que la marque como «No es correo no deseado».

## Los datos del titular: `titular.json`

No se sube al repositorio (es público): está en `.gitignore`. Para crearlo, copia `titular.ejemplo.json` y rellénalo. Lo que se deja vacío no sale en la web. **Faltan el NIF y el domicilio**, que la LSSI pide en el aviso legal: al construir sale un aviso mientras falten. Diego no quiere enseñar su dirección; que su gestor le diga qué poner. Las páginas legales están escritas para esta web tal como es (sin cookies propias, sin estadísticas, formularios que le llegan a Diego por correo y que la web no guarda): si eso cambia, hay que cambiarlas, y conviene que el gestor las revise.

## Publicar

```bash
cd sitio
npm install          # wrangler fijado, la primera vez
npm run desplegar    # construye y publica la web y la redirección de www
```

Hace falta la sesión de wrangler en la cuenta de Cloudflare del dominio (`npx wrangler login`). La primera vez Cloudflare creó los registros DNS y los certificados de `aquareformaw.com` y `www`.

- `wrangler.toml`: la web. Los archivos los sirve Cloudflare directamente, así que las visitas no cuentan en el límite diario de Workers; solo lo que empieza por `/api/` (los formularios) pasa por `src/web.js`. `/aviso-legal` sirve `aviso-legal.html` y lo que no existe, `404.html` con el código 404.
- `wrangler-www.toml` y `src/www.js`: un Worker mínimo que lleva `www.aquareformaw.com` a `aquareformaw.com` con la misma ruta (301).
- `http://` lleva siempre a `https://`: en Cloudflare está activado el dominio → SSL/TLS → Edge Certificates → *Always Use HTTPS* (desde el 10 de diciembre de 2026, para todo el dominio, también el panel). La web manda además HSTS para que el navegador no vuelva a usar `http`.

## Probar en local

```bash
cd panel && npm run dev          # el panel y su nube en http://127.0.0.1:8787/
cd sitio && npm run dev          # la web en http://127.0.0.1:8788/, leyendo los precios de ese panel
```

`npm run dev` construye con `--precios=http://127.0.0.1:8787/v1/web/precios`. Antes de publicar, `npm run desplegar` vuelve a construir con la dirección de verdad. En local los formularios no mandan correos de verdad: wrangler escribe cada mensaje (texto, HTML y fotos) en archivos temporales y enseña dónde en la consola. La prueba del panel `pruebas/navegador/precios.cjs` comprueba también que esta web enseña lo publicado, si está en marcha.

## Pendiente

- El logo original de Diego y sus opiniones de clientes. Las fotos y los vídeos ya son de sus obras (`docs/contexto.md`, reglas de honestidad).
- El NIF y el domicilio del aviso legal.
