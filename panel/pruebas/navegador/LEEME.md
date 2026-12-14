# Pruebas del panel con el navegador

Pruebas de extremo a extremo con Playwright contra el servidor local (`wrangler dev`: el panel y la nube en `http://127.0.0.1:8787/`, como en Cloudflare). No cambian ningún archivo. La salida va a `/tmp/aqf-bloc/panel/…` (`OUT=` para otra carpeta); cada una termina con `Resultado: N bien, M mal` y la lista de errores de consola y peticiones fallidas.

| Script | Qué prueba |
|---|---|
| `local.cjs` | Sin activar la nube: bienvenida, PIN fácil rechazado, llave de emergencia y su comprobación, inicio, editor y seguimiento, cifras, clientes, lista filtrada, que en IndexedDB no haya nada legible, cerrar, 5 PIN mal y la espera (que sigue al recargar), entrar con la llave y un PIN nuevo, copia cifrada y recuperarla, y el PDF con la política de seguridad. `ANCHO=1440` para el ordenador (390 por defecto) |
| `arreglos.cjs` | Lo que se arregló al repasar el panel para el vídeo y la guía, sin la nube: «Falta 1 letra», «Te queda 1 intento», «Sin materiales todavía»; «Cotización» en el editor, el mensaje y el PDF («Esta cotización es válida…», leído con `pdftotext`); el comienzo con día exacto; «Deshacer» al quitar una línea, un pago, una imagen, el logo o la firma; los avisos a la vista (calculadora sin medidas, firma vacía, «Pasar al presupuesto» con el precio sumado); el PIN mal dentro del panel (avisa y, a los 5, lo cierra diciendo por qué); «Ya la tengo apuntada» en Seguridad con el grupo 7; la hoja impresa de la llave; tocar una plantilla no gasta número (y «Borrar» uno sin guardar lo descarta); los clientes sin nombre; «Hacer la copia» en la tarea «Caducó…»; «En el móvil» con pantalla táctil y «En el ordenador» sin ella, y que el navegador deje instalarlo |
| `nube.cjs` | Con la nube: el móvil la activa con el enlace `#activar/…`, el ordenador se conecta con el código de 16 (antes, uno equivocado), los cambios van y vienen (también con el editor abierto: aviso «ha cambiado en tu otro aparato»), una tableta se conecta con el enlace del QR, en el servidor no hay nada legible, el ordenador se abre y trabaja sin conexión y lo sube al volver, un borrado llega a los demás, los datos de la empresa también, una copia de seguridad recuperada después de un borrado vuelve a todos los aparatos, al borrar la nube desde un aparato los otros lo dicen y los dos la vuelven a activar sin el código, otro panel (otra llave) no puede usar la nube ocupada y el panel le explica qué hacer (con el enlace de activación, con el código de activación o el de 16 en la casilla, con la llave en la casilla y con el enlace del QR con el panel cerrado), «Quitar este panel y conectar» lo deja conectado al panel de siempre (y `#conectar` abre derecho «Conectar con tu otro aparato»), un aparato ya conectado que abre el enlace del QR oye «ya está conectado», y quitar el panel de un aparato con cambios sin subir avisa antes (con conexión, lo sube y lo dice). Además, la copia de la llave para la llave maestra (la de prueba de `pruebas/api.mjs`) llega al servidor y con ella se recupera la llave de emergencia del móvil |
| `sinred.cjs` | Con el service worker (en `localhost`): guarda la aplicación pero nunca las respuestas de la nube, y sin conexión el panel se abre, se trabaja y se sube al volver |
| `huella.cjs` | Huella o cara con un autenticador virtual (WebAuthn con PRF): ofrecerla al preparar el panel, entrar con ella, quitarla y volver a activarla desde Seguridad, usarla en lugar del PIN dentro del panel («Cambiar el PIN» con el PIN olvidado, «Ver la llave»), que una huella no reconocida no abra y que el PIN siga valiendo, y el aviso en un aparato sin PRF. Con `TRAZA=1` enseña las llamadas a WebAuthn y los avisos |
| `cabecera.cjs` | La cabecera cabe en una línea, sin salirse, de 320 a 1920 px, con el aviso de la nube en su texto más largo (barra abajo hasta 1023 px, arriba desde 1024) |
| `capturas.cjs` | Capturas con datos de ejemplo: el inicio en el ordenador (1440 × 900), la puerta en el móvil (390 × 844) y el inicio entero en el móvil. Otros guiones pueden reutilizar sus datos con `require('./capturas.cjs').preparar(page)` |
| `precios.cjs` | Ajustes → Precios de la web: sin la nube pide activarla; con ella, las 27 cifras de partida, una cifra mal (no se publica, se marca y dice por qué), los ejemplos al momento, publicar, la lectura pública, que siga al volver y «Volver a los de partida» (con su aviso a la vista). Si la web local está en marcha (`sitio/`, `npm run dev`), comprueba que enseña los precios publicados |
| `reiniciar.sh` | Arranca o reinicia el servidor local con el estado vacío (solo el que arrancó él mismo) |

## Cómo se lanzan

Desde `panel/`, con `npm install` hecho y `.dev.vars` copiado de `.dev.vars.ejemplo`:

```bash
pruebas/navegador/reiniciar.sh                 # servidor local con el estado vacío
node pruebas/navegador/local.cjs
ANCHO=1440 node pruebas/navegador/local.cjs
node pruebas/navegador/cabecera.cjs
node pruebas/navegador/arreglos.cjs             # necesita pdftotext (poppler) para leer el PDF
node pruebas/navegador/huella.cjs              # usa «localhost»: una IP no vale como dominio para WebAuthn
node pruebas/navegador/nube.cjs
pruebas/navegador/reiniciar.sh && node pruebas/navegador/precios.cjs
pruebas/navegador/reiniciar.sh && node pruebas/navegador/sinred.cjs
```

`nube.cjs`, `sinred.cjs`, `precios.cjs` y `npm run prueba` dan de alta la única cuenta que cabe: cada una necesita el servidor recién arrancado (`reiniciar.sh` antes). Las respuestas 401, 403, 404 y 409 que `nube.cjs` provoca a propósito no cuentan como errores. Si hay un proxy, `NO_PROXY=127.0.0.1,localhost`.

Si el navegador ofrece la huella del propio aparato (Windows Hello o Touch ID en un ordenador), la primera vez sale «¿Entrar con la huella?». Por eso todas las pruebas menos `huella.cjs` hacen que `PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable` devuelva `false` (un `addInitScript` en cada contexto): se portan igual en cualquier ordenador. Playwright no viene en `package.json`: `npm i --no-save playwright`, con la versión del Chromium que ya tengas instalado si no quieres bajar otro.

## Lo que ya encontraron

- Tras abrir el panel sin cobertura, la sincronización se quedaba parada para siempre: la tarea terminaba sin ningún `await` y se guardaba ya resuelta (corregido en `web/js/nube.js`).
- En una tableta en vertical (820 px) el botón «Cerrar» se salía de la pantalla (ahora la barra va abajo hasta 1023 px).
- Al abrir el panel asomaba un momento la cabecera sobre la puerta, y al cerrarlo quedaba un instante lo descifrado (corregido en `web/js/app.js`).
- El panel no leía las respuestas de la nube que no necesitaba (dar de alta, subir un presupuesto, la copia para la llave maestra, borrar la nube): quedaban abiertas hasta salir de la página y salían como `net::ERR_ABORTED` al recargar (ahora se leen y se descartan, en `web/js/nube.js`).
- El autenticador virtual de Chrome deja de responder tras una verificación fallida aunque se vuelva a activar: por eso esa parte va al final de `huella.cjs`. En un aparato de verdad, el sistema deja reintentar o usar su código.
- Con el panel y la nube en la misma dirección, el service worker habría guardado también las respuestas de la nube: ahora se aparta de `/v1/` (lo comprueba `sinred.cjs`).
