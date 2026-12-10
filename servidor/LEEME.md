# Copia en la nube del panel de presupuestos

Servidor pequeño en Cloudflare Workers (un Worker con un Durable Object de SQLite) para que Diego tenga los mismos presupuestos en el móvil y en el ordenador, y no los pierda aunque pierda el móvil. El panel está en [`../presupuestos/`](../presupuestos/LEEME.md).

**El servidor no puede leer nada.** Los presupuestos, los ajustes, el logo y la firma llegan ya cifrados (AES-GCM de 256 bits) con una llave que solo está en los aparatos de Diego. Por cada registro guarda su identificador, la fecha de su último cambio, si está borrado y los bytes cifrados. Para entrar, el panel manda un acceso que sale de la misma llave; aquí solo se guarda su SHA-256. Quien entrase en la cuenta de Cloudflare vería datos ilegibles.

Sin el servidor, el panel funciona igual en cada aparato: solo falta la sincronización (y quedan las copias de seguridad en archivo).

## Ponerlo en marcha (una vez, unos 10 minutos)

Hace falta una cuenta gratuita de Cloudflare y Node 20 o superior. Funciona en el plan gratuito de Workers, en el que entran los Durable Objects con SQLite; el uso de Diego (una consulta por minuto con el panel abierto) queda muy por debajo de sus límites.

```bash
cd servidor
npm install                          # instala wrangler (versión fijada en package.json)
npx wrangler login                   # abre el navegador para entrar en Cloudflare
node -e "console.log(require('crypto').randomBytes(9).toString('base64url'))"   # inventa un código de activación
npx wrangler secret put CODIGO_ALTA  # pega ahí ese código
npx wrangler deploy                  # dice la dirección: https://aquareforma-panel.<tu-subdominio>.workers.dev
```

Después:

1. Pon esa dirección en [`../presupuestos/js/config.js`](../presupuestos/js/config.js): `export const NUBE = 'https://aquareforma-panel.<tu-subdominio>.workers.dev';`. La política de seguridad de la página (`connect-src` en `presupuestos/index.html`) ya deja hablar con `https://*.workers.dev`; si usas otra dirección (un dominio propio), añádela allí.
2. Publica la web con ese cambio (rama, PR y fusión en `main`, como siempre).
3. Manda a Diego el enlace de activación: `https://cristiandev994.github.io/aquareforma-propuestas/presupuestos/#activar/CODIGO`. Al abrirlo y preparar su panel, la copia en la nube se activa sola. También puede escribir el código en Ajustes → Tus aparatos y la nube. El código sale de la barra de direcciones en cuanto se abre la página.
4. Para el ordenador o un móvil nuevo no hace falta el código: en el aparato que ya tiene el panel, Ajustes → Tus aparatos y la nube → «Conectar otro aparato» enseña un QR y un código de 16 letras y números de un solo uso.

El código de activación solo sirve para dar de alta la cuenta, y solo cabe una (`MAX_CUENTAS = "1"`): una vez activada, no le sirve a nadie más. Si algún día Diego borra la copia de la nube y quiere volver a tenerla, el aparato que la active pedirá el código otra vez (los demás aparatos del mismo panel se unen sin código). Cámbialo con `npx wrangler secret put CODIGO_ALTA` si crees que lo ha visto alguien más.

## Cuando la web cambie de dirección

`ORIGENES` en [`wrangler.toml`](wrangler.toml) dice desde qué webs se acepta hablar con el servidor (separadas por comas, sin barra final). Cuando el panel pase al dominio de Diego, añade allí la dirección nueva (por ejemplo `https://www.aquareforma.es`) y vuelve a hacer `npx wrangler deploy`. En el dominio nuevo el panel empieza vacío: Diego entra con «Ya lo uso en otro aparato» y el código de 16 de su aparato de siempre, y los presupuestos llegan de la nube. La huella o la cara se vuelven a activar allí (van atadas al dominio).

## Qué hay

| Ruta | Qué es |
|---|---|
| `src/index.js` | El Worker y el Durable Object `Almacen`: alta, cambios, registros, vínculos y borrado de la cuenta |
| `wrangler.toml` | Nombre, orígenes permitidos, cuentas que caben y la migración del Durable Object |
| `pruebas/api.mjs` | Prueba de la API contra el servidor local (`npm run prueba`) |
| `package.json`, `package-lock.json` | wrangler, fijado |

Se ignoran `node_modules/`, `.wrangler/` (el estado local) y `.dev.vars` (los secretos de prueba).

### La API

Todo va bajo `/v1/`, en JSON salvo los registros (bytes). Solo se aceptan peticiones desde los `ORIGENES`. Las que llevan cuenta van con `Authorization: Bearer <cuenta>.<acceso>`.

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

## Probarlo en local

```bash
cd servidor
npm install
printf 'CODIGO_ALTA=PRUEBA-LOCAL\nORIGENES=http://127.0.0.1:8000,http://localhost:8000\n' > .dev.vars
npm run dev                          # http://127.0.0.1:8787, con el estado en .wrangler/state
npm run prueba                       # en otra terminal; con --limites prueba también los frenos
```

Para probar el panel contra este servidor hay que apuntar `presupuestos/js/config.js` a `http://127.0.0.1:8787` y saltarse la política de seguridad de la página (que solo deja `https://*.workers.dev`): las pruebas de extremo a extremo de [`../tools/verificacion/presupuestos/`](../tools/verificacion/presupuestos/LEEME.md) lo hacen solas, sin tocar los archivos. Para empezar de cero: para `npm run dev`, borra `.wrangler/state` y vuelve a arrancarlo.
