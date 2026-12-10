# Panel de presupuestos de Aquareforma · Cloudflare

El panel privado de presupuestos de Diego (la web, en `web/`) y su copia cifrada en la nube (`src/index.js`), juntos en un Worker de Cloudflare: una sola dirección, una sola cuenta y un comando para publicarlo. Cómo funciona por dentro y cómo está protegido: [FUNCIONAMIENTO.md](FUNCIONAMIENTO.md).

> **Esta carpeta no va a `main`.** GitHub Pages publica `main` y el repositorio es público: el panel no se sirve desde allí, sino desde Cloudflare, en su propia dirección.

## Qué hace falta

- Una cuenta de Cloudflare **a nombre de Diego** (gratis): así el panel y sus datos son suyos. Basta el plan gratuito de Workers.
- Node 22 o superior en el ordenador desde el que se publica.
- Unos 15 minutos.

## Ponerlo en marcha (la primera vez)

```bash
cd panel
npm install                          # instala wrangler (versión fijada en package.json)
npx wrangler login                   # abre el navegador: entra con la cuenta de Cloudflare de Diego
npm run desplegar                    # publica y dice la dirección: https://aquareforma-panel.<subdominio>.workers.dev
npm run codigo                       # inventa un código de activación: cópialo y guárdalo en un sitio seguro
npx wrangler secret put CODIGO_ALTA  # pégalo cuando lo pida
```

Si la cuenta es nueva, `npm run desplegar` pide antes elegir el subdominio de workers.dev (por ejemplo `aquareforma`, y la dirección queda `https://aquareforma-panel.aquareforma.workers.dev`). El código nunca va en un archivo del repositorio: solo en Cloudflare, como secreto.

Para comprobar que está vivo:

- La dirección abre «Tu panel de presupuestos».
- `https://…/v1/estado` responde `{"error":"sin-acceso"}`: la nube funciona y está cerrada.

`npm run comprobar` prepara el despliegue sin publicar nada (para ver que todo está en orden).

## Dárselo a Diego

1. **En su móvil**, que abra el enlace de activación: `https://aquareforma-panel.<subdominio>.workers.dev/#activar/<CÓDIGO>`. Pulsa «Empezar», elige su PIN, la huella si quiere, y apunta la llave de emergencia en papel. La copia en la nube se activa sola y el código desaparece de la barra de direcciones.
2. **En el móvil**, menú del navegador → «Añadir a pantalla de inicio»: queda como una aplicación y se abre sin cobertura.
3. **En el ordenador**: en el móvil, Ajustes → Tus aparatos y la nube → «Conectar otro aparato»; en el ordenador, abre la dirección → «Ya lo uso en otro aparato» y escribe el código de 16 letras y números que sale en el móvil (dura 10 minutos y sirve una vez).

El código de activación solo sirve para dar de alta la cuenta, y solo cabe una (`MAX_CUENTAS = "1"`): una vez activada, no le sirve a nadie más. Hará falta otra vez solo si algún día Diego borra la copia de la nube y quiere volver a tenerla. Para cambiarlo: `npx wrangler secret put CODIGO_ALTA`.

## Con el dominio de Diego (opcional)

Mejor decidirlo **antes** de que Diego empiece a usarlo: los datos de cada aparato van atados a la dirección. Si cambia, en la nueva el panel empieza vacío: Diego entra con «Ya lo uso en otro aparato» (el código de 16 desde un aparato que ya lo tenga, o la llave de emergencia), los presupuestos llegan de la nube y la huella se vuelve a activar.

Para usar `panel.` y su dominio, el dominio tiene que tener su DNS en Cloudflare (añadirlo es gratis). Luego, en el panel de Cloudflare: Workers y Pages → `aquareforma-panel` → Configuración (*Settings*) → Dominios y rutas (*Domains & Routes*) → Añadir → Dominio personalizado (*Custom domain*). O en `wrangler.toml`, y `npm run desplegar`:

```toml
routes = [{ pattern = "panel.su-dominio.es", custom_domain = true }]
```

Con el dominio propio ya funcionando, `workers_dev = false` quita la dirección de workers.dev.

## Actualizarlo

Cambios en `web/` o en `src/`: `npm run desplegar`. Los aparatos cogen la versión nueva la próxima vez que abren el panel con conexión (el service worker va primero a la red). Si se añade o se quita un archivo de la aplicación, hay que cambiar también la lista de `web/sw.js` y subir su versión (`aqf-presupuestos-v3` → `v4`).

Cuando el repositorio sea privado, Cloudflare puede publicar solo con cada cambio: Workers y Pages → `aquareforma-panel` → Configuración (*Settings*) → Compilación (*Build*) → conectar el repositorio, con `panel` como directorio raíz y `npx wrangler deploy` como comando.

## Lo que cuesta

Nada, en el plan gratuito, con el uso de una persona:

| | Gratis | Lo que usa el panel |
|---|---|---|
| Archivos del panel | Sin límite | — |
| Peticiones a la nube | 100.000 al día | Una por minuto con el panel abierto (unas 600 en un día largo) |
| Espacio en la nube | 1 GB en este almacén | Los presupuestos con las fotos reducidas: años |

Si algún día se pasara, Cloudflare no cobra nada por su cuenta: la nube da error hasta el día siguiente (o, con el espacio, hasta pasar al plan de pago, 5 $ al mes). Mientras tanto el panel sigue funcionando en cada aparato y sube lo pendiente después. Precios y límites de diciembre de 2026.

## Qué hay

| Ruta | Qué es |
|---|---|
| `web/` | El panel tal cual (HTML, CSS y JavaScript sin compilar), con pdf-lib y qrcode-generator en `web/vendor/` y las cabeceras de seguridad en `web/_headers` |
| `src/index.js` | El Worker y el Durable Object `Almacen`: la nube (alta, cambios, registros, vínculos y borrado) |
| `wrangler.toml` | Nombre, carpeta de archivos, qué rutas van al Worker (`/v1/*`), cuentas que caben y la migración del Durable Object |
| `package.json` | wrangler fijado y los atajos: `dev`, `prueba`, `codigo`, `comprobar`, `desplegar` |
| `pruebas/` | La prueba de la API (`api.mjs`) y las de extremo a extremo con el navegador ([`navegador/`](pruebas/navegador/LEEME.md)) |
| `.dev.vars.ejemplo` | El código de prueba para el servidor local |

Se ignoran `node_modules/`, `.wrangler/` (el estado local) y `.dev.vars`.

## Probarlo en local

```bash
cd panel
npm install
cp .dev.vars.ejemplo .dev.vars       # CODIGO_ALTA=PRUEBA-LOCAL, solo para local
npm run dev                          # el panel y la nube en http://127.0.0.1:8787/, con el estado en .wrangler/state
npm run prueba                       # en otra terminal: la API (con --limites, también los frenos)
```

Las pruebas con el navegador están en [`pruebas/navegador/`](pruebas/navegador/LEEME.md). **Nunca contra el servidor de verdad:** dan de alta una cuenta de prueba, y como solo cabe una, ocuparía el sitio de la de Diego.
