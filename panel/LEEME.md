# Panel de presupuestos de Aquareforma · Cloudflare

El panel privado de presupuestos de Diego (la web, en `web/`) y su copia cifrada en la nube (`src/index.js`), juntos en un Worker de Cloudflare: una sola dirección, una sola cuenta y un comando para publicarlo. Cómo funciona por dentro y cómo está protegido: [FUNCIONAMIENTO.md](FUNCIONAMIENTO.md).

> **Esta carpeta no va a `main`.** GitHub Pages publica `main` y el repositorio es público: el panel no se sirve desde allí, sino desde Cloudflare, en su propia dirección.

**Dónde está:** publicado el 10 de diciembre de 2026 en **https://panel.aquareformaw.com** (Worker `aquareforma-panel`, en la cuenta de Cloudflare que tiene el dominio `aquareformaw.com`), sin dirección de workers.dev. El código de activación está guardado como secreto en Cloudflare, nunca en el repositorio. La llave maestra (para devolverle el acceso a Diego si lo olvida todo) se creó el mismo día: su parte pública está en `web/js/config.js`, su comprobación en Cloudflare (`RESCATE_VERIFICADOR`) y la llave, fuera del repositorio.

## Qué hace falta

- La cuenta de Cloudflare que tiene el dominio `aquareformaw.com` (el dominio personalizado tiene que estar en la misma cuenta que el Worker). Basta el plan gratuito de Workers. Los datos de Diego llegan cifrados: desde la cuenta no se pueden leer.
- Node 22 o superior en el ordenador desde el que se publica.
- Unos 15 minutos.

## Ponerlo en marcha (la primera vez)

```bash
cd panel
npm install                          # instala wrangler (versión fijada en package.json)
npx wrangler login --scopes account:read user:read workers:write workers_scripts:write workers_routes:write workers_tail:read zone:read ssl_certs:write
                                     # abre el navegador: la cuenta del dominio, solo con los permisos que hacen falta
npm run desplegar                    # publica en https://panel.aquareformaw.com (la ruta está en wrangler.toml)
npm run codigo                       # inventa un código de activación: cópialo y guárdalo en un sitio seguro
npx wrangler secret put CODIGO_ALTA  # pégalo cuando lo pida
npm run rescate -- nueva --archivo=RUTA        # la llave maestra, en un archivo FUERA del repositorio
                                     # pon la parte pública que enseña en web/js/config.js (RESCATE)
npx wrangler secret put RESCATE_VERIFICADOR    # pega el otro valor que enseña
npm run desplegar                    # otra vez, para publicar config.js
```

Con `workers_dev = false` no hace falta subdominio de workers.dev: el panel solo vive en `panel.aquareformaw.com` (la primera vez, el dominio puede tardar un minuto en responder; mientras, Cloudflare da un error 500). El código nunca va en un archivo del repositorio: solo en Cloudflare, como secreto.

Para comprobar que está vivo:

- La dirección abre «Tu panel de presupuestos».
- `https://…/v1/estado` responde `{"error":"sin-acceso"}`: la nube funciona y está cerrada.

`npm run comprobar` prepara el despliegue sin publicar nada (para ver que todo está en orden).

## Dárselo a Diego

1. **En su móvil**, que abra el enlace de activación: `https://panel.aquareformaw.com/#activar/<CÓDIGO>`. Pulsa «Empezar», elige su PIN, la huella si quiere, y apunta la llave de emergencia en papel. La copia en la nube se activa sola y el código desaparece de la barra de direcciones.
2. **En el móvil**, menú del navegador → «Añadir a pantalla de inicio»: queda como una aplicación y se abre sin cobertura.
3. **En el ordenador**: en el móvil, Ajustes → Tus aparatos y la nube → «Conectar otro aparato»; en el ordenador, abre la dirección → «Ya lo uso en otro aparato» y escribe el código de 16 letras y números que sale en el móvil (dura 10 minutos y sirve una vez).
4. **Tú, después**: `npm run rescate -- comprobar` (pega la llave maestra cuando la pida). Debe decir que la copia de su llave está en la nube y que tu llave maestra la abre.

El código de activación solo sirve para dar de alta la cuenta, y solo cabe una (`MAX_CUENTAS = "1"`): una vez activada, no le sirve a nadie más. Si algún día Diego borra la copia de la nube, la vuelve a tener desde cualquiera de sus aparatos con «Volver a activarla», sin el código: la cuenta borrada se queda sin datos y sin ocupar sitio, y su llave la reconoce. El código solo haría falta otra vez para un panel nuevo (otra llave) después de borrar la nube. Para cambiarlo: `npx wrangler secret put CODIGO_ALTA`.

## Si Diego lo olvida todo

Si olvida el PIN pero tiene su llave de emergencia, no hace falta nada: «¿Has olvidado el PIN?», la escribe y elige otro. Si entra con la huella, ni eso: Ajustes → Seguridad → «Cambiar el PIN» → «Usar la huella». Si además ha perdido la llave, se la devuelves con la **llave maestra**:

```bash
cd panel
npm run rescate                      # pide la llave maestra (no se ve al escribirla) y da la llave de emergencia de Diego
```

Dásela en mano o díctasela (no por WhatsApp ni por correo). En su panel: «¿Has olvidado el PIN?», la escribe y elige un PIN nuevo. En un móvil nuevo: «Ya lo uso en otro aparato» → «Usa tu llave de emergencia»; sus presupuestos llegan de la nube.

- `npm run rescate -- comprobar` solo comprueba que su copia está en la nube y que tu llave maestra la abre, sin enseñar nada.
- `--archivo=RUTA` lee la llave maestra de un archivo en vez de pedirla. No hace falta `npm install`: basta Node 22.
- **Cómo funciona:** el panel cierra una copia de su llave con la parte pública de la llave maestra (`RESCATE` en `web/js/config.js`) y la deja en la nube la primera vez que se sincroniza. El servidor no puede abrirla. Para pedírsela hace falta un código que sale de la llave maestra, y en Cloudflare solo está su SHA-256 (`RESCATE_VERIFICADOR`). Detalles en [FUNCIONAMIENTO.md](FUNCIONAMIENTO.md#cómo-está-protegido).
- **Lo que supone:** quien tenga la llave maestra puede leer los presupuestos de Diego. Guárdala como la suya: en tu gestor de contraseñas y en papel, nunca en el repositorio, en una foto ni en un mensaje.
- **Si la pierdes:** `npm run rescate -- nueva --archivo=RUTA`, cambia `RESCATE` en `web/js/config.js`, `npx wrangler secret put RESCATE_VERIFICADOR` y `npm run desplegar`. El panel de Diego cierra una copia nueva la próxima vez que se abre con conexión; hasta entonces, `comprobar` avisa de que la copia es de la llave anterior.
- Solo hay copia si la nube está activada. Sin nube, sin PIN y sin llave no hay vuelta atrás.

## La dirección: panel.aquareformaw.com

Decidida antes de que Diego empiece a usarlo, porque los datos de cada aparato van atados a la dirección. Está en `wrangler.toml` (Cloudflare crea solo el registro DNS y el certificado al desplegar):

```toml
routes = [{ pattern = "panel.aquareformaw.com", custom_domain = true }]
workers_dev = false
```

La raíz `aquareformaw.com` y `www` son la web de Aquareforma ([`../sitio/`](../sitio/LEEME.md)), que lee de aquí los precios que Diego cambia en Ajustes → Precios de la web.

Si algún día cambiara, en la nueva dirección el panel empezaría vacío: Diego entraría con «Ya lo uso en otro aparato» (el código de 16 desde un aparato que ya lo tenga, o la llave de emergencia), los presupuestos llegarían de la nube y la huella se volvería a activar.

## Actualizarlo

Cambios en `web/` o en `src/`: `npm run desplegar`. Los aparatos cogen la versión nueva la próxima vez que abren el panel con conexión (el service worker va primero a la red). Si se añade o se quita un archivo de la aplicación, hay que cambiar también la lista de `web/sw.js` y subir su versión (ahora `aqf-presupuestos-v5`).

Cuando el repositorio sea privado, Cloudflare puede publicar solo con cada cambio: Workers y Pages → `aquareforma-panel` → Configuración (*Settings*) → Compilación (*Build*) → conectar el repositorio, con `panel` como directorio raíz y `npx wrangler deploy` como comando.

## Lo que cuesta

Nada, en el plan gratuito, con el uso de una persona:

| | Gratis | Lo que usa el panel |
|---|---|---|
| Archivos del panel | Sin límite | — |
| Peticiones a la nube | 100.000 al día | Una por minuto con el panel abierto (unas 600 en un día largo), y una por cada visita a la web, que lee de aquí los precios |
| Espacio en la nube | 1 GB en este almacén | Los presupuestos con las fotos reducidas: años |

Si algún día se pasara, Cloudflare no cobra nada por su cuenta: la nube da error hasta el día siguiente (o, con el espacio, hasta pasar al plan de pago, 5 $ al mes). Mientras tanto el panel sigue funcionando en cada aparato y sube lo pendiente después, y la web enseña sus precios de partida. Precios y límites de diciembre de 2026.

## Qué hay

| Ruta | Qué es |
|---|---|
| `web/` | El panel tal cual (HTML, CSS y JavaScript sin compilar), con pdf-lib y qrcode-generator en `web/vendor/` y las cabeceras de seguridad en `web/_headers` |
| `src/index.js` | El Worker y el Durable Object `Almacen`: la nube (alta, cambios, registros, vínculos, copia para la llave maestra, precios de la web y borrado) |
| `herramientas/rescate.mjs` | La llave maestra: crearla, comprobar que la copia de Diego está en la nube y devolverle el acceso (`npm run rescate`) |
| `wrangler.toml` | Nombre, carpeta de archivos, qué rutas van al Worker (`/v1/*`), cuentas que caben y la migración del Durable Object |
| `package.json` | wrangler fijado y los atajos: `dev`, `prueba`, `codigo`, `rescate`, `comprobar`, `desplegar` |
| `pruebas/` | La prueba de la API (`api.mjs`) y las de extremo a extremo con el navegador ([`navegador/`](pruebas/navegador/LEEME.md)) |
| `.dev.vars.ejemplo` | El código de prueba y la comprobación de la llave maestra de prueba, para el servidor local |

Se ignoran `node_modules/`, `.wrangler/` (el estado local) y `.dev.vars`.

## Probarlo en local

```bash
cd panel
npm install
cp .dev.vars.ejemplo .dev.vars       # CODIGO_ALTA=PRUEBA-LOCAL y la llave maestra de prueba, solo para local
npm run dev                          # el panel y la nube en http://127.0.0.1:8787/, con el estado en .wrangler/state
npm run prueba                       # en otra terminal: la API (con --limites, también los frenos)
```

Las pruebas con el navegador están en [`pruebas/navegador/`](pruebas/navegador/LEEME.md). **Nunca contra el servidor de verdad:** dan de alta una cuenta de prueba, y como solo cabe una, ocuparía el sitio de la de Diego.
