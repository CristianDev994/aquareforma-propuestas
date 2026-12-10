# Verificación del panel de presupuestos

Pruebas de extremo a extremo de [`presupuestos/`](../../../presupuestos/LEEME.md) con Playwright. Solo leen el repo: no cambian ningún archivo (la dirección del servidor de prueba y la política de seguridad se cambian dentro del navegador de la prueba). La salida va a `/tmp/aqf-bloc/presupuestos/…` (`OUT=` para otra carpeta); cada una termina con `Resultado: N bien, M mal` y la lista de errores de consola y peticiones fallidas.

| Script | Qué prueba |
|---|---|
| `local.cjs` | Sin nube: bienvenida, PIN fácil rechazado, llave de emergencia y su comprobación, inicio, editor y seguimiento, cifras, clientes, lista filtrada, que en IndexedDB no haya nada legible, cerrar, 5 PIN mal y la espera (que sigue al recargar), entrar con la llave y un PIN nuevo, copia cifrada y recuperarla, y el PDF con la política de seguridad. `ANCHO=1440` para el ordenador (390 por defecto) |
| `nube.cjs` | Con el servidor local: el móvil activa la nube con el enlace `#activar/…`, el ordenador se conecta con el código de 16 (antes, uno equivocado), los cambios van y vienen (también con el editor abierto: aviso «ha cambiado en tu otro aparato»), una tableta se conecta con el enlace del QR, en el servidor no hay nada legible, el ordenador se abre y trabaja sin conexión y lo sube al volver, un borrado llega a los demás, los datos de la empresa también, al borrar la nube desde un aparato los otros lo dicen y se puede volver a activar, y otro panel (otra llave) no puede usar la nube ocupada |
| `huella.cjs` | Huella o cara con un autenticador virtual (WebAuthn con PRF): ofrecerla al preparar el panel, entrar con ella, quitarla y volver a activarla desde Seguridad, que una huella no reconocida no abra y que el PIN siga valiendo, y el aviso en un aparato sin PRF. Con `TRAZA=1` enseña las llamadas a WebAuthn y los avisos |
| `cabecera.cjs` | La cabecera cabe en una línea, sin salirse, de 320 a 1920 px, con el aviso de la nube en su texto más largo (barra abajo hasta 1023 px, arriba desde 1024) |
| `capturas.cjs` | Las capturas del índice (`assets/capturas/presupuestos-escritorio.jpg` y `presupuestos-movil.jpg`) con datos de ejemplo: el inicio en el ordenador (1440 × 900) y la puerta con el PIN en el móvil (390 × 844). Saca PNG en `OUT`; pasarlas a JPG y copiarlas ya es un cambio de la web. Otros guiones pueden reutilizar sus datos con `require('./capturas.cjs').preparar(page)` |
| `reiniciar-nube.sh` | Arranca o reinicia el servidor local de la nube (`wrangler dev` en el 8787) con el estado vacío |

## Cómo se lanzan

Desde la raíz del repo, con el servidor de la web en el 8000 (`python3 -m http.server 8000 --bind 127.0.0.1`) y un Chrome cada vez (el cerrojo de siempre):

```bash
export NODE_PATH=/usr/local/lib/node_modules_global NO_PROXY=127.0.0.1,localhost   # en la nube; en local, donde esté playwright
flock -w 600 /tmp/aqf-chrome.lock node tools/verificacion/presupuestos/local.cjs
ANCHO=1440 flock -w 600 /tmp/aqf-chrome.lock node tools/verificacion/presupuestos/local.cjs
flock -w 600 /tmp/aqf-chrome.lock node tools/verificacion/presupuestos/cabecera.cjs

# La huella necesita «localhost» (una IP no vale como dominio para WebAuthn)
flock -w 600 /tmp/aqf-chrome.lock node tools/verificacion/presupuestos/huella.cjs

# La nube: primero el servidor local (servidor/LEEME.md: npm install y .dev.vars con CODIGO_ALTA=PRUEBA-LOCAL)
tools/verificacion/presupuestos/reiniciar-nube.sh
flock -w 600 /tmp/aqf-chrome.lock node tools/verificacion/presupuestos/nube.cjs
```

`nube.cjs` necesita el servidor recién arrancado (con el estado vacío): vuelve a lanzar `reiniciar-nube.sh` antes de repetirla. Las respuestas 401, 403, 404 y 409 que provoca a propósito no cuentan como errores.

## Lo que ya encontraron

- Tras abrir el panel sin cobertura, la sincronización se quedaba parada para siempre: la tarea terminaba sin ningún `await` y se guardaba ya resuelta (corregido en `js/nube.js`).
- En una tableta en vertical (820 px) el botón «Cerrar» se salía de la pantalla (ahora la barra va abajo hasta 1023 px).
- Al abrir el panel asomaba un momento la cabecera sobre la puerta, y al cerrarlo quedaba un instante lo descifrado (corregido en `js/app.js`).
- El autenticador virtual de Chrome deja de responder tras una verificación fallida aunque se vuelva a activar: por eso esa parte va al final de `huella.cjs`. En un aparato de verdad, el sistema deja reintentar o usar su código.
