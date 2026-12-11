// Servidor del panel de presupuestos de Aquareforma (Cloudflare Workers). Los archivos del panel (web/) los sirve
// Cloudflare directamente; aquí solo llegan las peticiones de la copia en la nube (/v1/, ver run_worker_first en
// wrangler.toml), que van a la misma dirección que el panel.
//
// Solo guarda datos que llegan ya cifrados desde el aparato de Diego (AES-GCM de 256 bits, con una llave que
// nunca sale de sus aparatos): ni este servidor ni quien entre en él puede leer los presupuestos. Guarda, por
// cada registro, su identificador, la fecha de su último cambio, si está borrado y los bytes cifrados.
//
// Una cuenta es un par (cuenta, acceso) que el panel deriva de la llave de Diego; aquí solo se guarda el
// SHA-256 del acceso. Para dar de alta la cuenta hace falta el código de alta (secreto CODIGO_ALTA) y como
// mucho caben MAX_CUENTAS cuentas (1 por defecto: la de Diego). Los vínculos (para conectar otro aparato)
// guardan la llave cifrada con un código de un solo uso que caduca a los 10 minutos.
//
// Borrar la copia de la nube (DELETE /v1/cuenta) borra todos sus datos, pero la cuenta se queda marcada como
// borrada: sin acceso para nadie (sus otros aparatos dejan de sincronizar) y sin ocupar sitio, y la misma llave la
// puede volver a activar sin el código de alta (POST /v1/alta con reactivar: true).
//
// Copia para la llave maestra (rescates): el panel deja aquí su llave cerrada con la parte pública de la llave
// maestra (ECDH P-256, web/js/cripto.js). Este servidor no puede abrirla: la llave maestra no pasa nunca por aquí.
// Para recogerla (POST /v1/rescate/recoger) hace falta un código que sale de la llave maestra; aquí solo está su
// SHA-256 (secreto RESCATE_VERIFICADOR). Se usa si Diego olvida el PIN y pierde la llave: herramientas/rescate.mjs.
//
// Precios de la web (/v1/web/precios): las cifras orientativas de aquareformaw.com, que Diego cambia desde el
// panel. Son públicas, así que van sin cifrar: cualquiera puede leerlas (la web las pide desde el navegador de
// quien la visita, y se guardan un minuto en la caché de Cloudflare) y solo la cuenta puede cambiarlas, siempre
// dentro de lo que admite web/js/precios-web.js. No son de la cuenta sino de la web: borrar la cuenta no las borra.
//
// Todo vive en un único Durable Object con SQLite (cabe en el plan gratuito de Cloudflare).
import { DurableObject } from 'cloudflare:workers';
import { validar as validarPreciosWeb } from '../web/js/precios-web.js';

const MAX_TROZO = 1_500_000;             // bytes por fila (SQLite de Durable Objects: como mucho 2 MB por fila)
const MAX_REGISTRO = 40 * 1024 * 1024;   // un presupuesto con muchas fotos, de sobra
const MAX_JSON = 16 * 1024;
const VIDA_VINCULO = 10 * 60 * 1000;
const VENTANA = 10 * 60 * 1000;          // ventana de los contadores de intentos fallidos
const LIMITES = { acceso: 20, alta: 10, vinculo: 30, rescate: 10 };
const RE_EPK = /^[A-Za-z0-9_-]{87}$/;      // punto P-256 sin comprimir (65 bytes) en base64url
const RE_B64 = /^[A-Za-z0-9_-]+$/;
const RE_ID = /^[A-Za-z0-9_-]{1,80}$/;
const RE_CUENTA = /^[A-Za-z0-9_-]{22}$/;   // 16 bytes en base64url
const RE_CLAVE = /^[A-Za-z0-9_-]{43}$/;    // 32 bytes en base64url
const RE_FECHA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const PRECIOS_WEB = '/v1/web/precios';
const VIDA_PRECIOS = 60;                  // segundos que la caché (y el navegador) guardan los precios de la web

const SEGURIDAD = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer'
};

function respuesta(cuerpo, estado = 200, cabeceras = {}) {
  return new Response(cuerpo, { status: estado, headers: { ...SEGURIDAD, ...cabeceras } });
}
const json = (obj, estado = 200) => respuesta(JSON.stringify(obj), estado, { 'Content-Type': 'application/json; charset=utf-8' });
const error = (codigo, estado, extra = {}) => json({ error: codigo, ...extra }, estado);

function origenesPermitidos(env) {
  return String(env.ORIGENES || '').split(',').map((s) => s.trim()).filter(Boolean);
}

function cabecerasCors(origen) {
  return {
    'Access-Control-Allow-Origin': origen,
    'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin'
  };
}

/* Precios de la web para cualquiera: desde la caché de Cloudflare si están (un minuto) y, si no, del almacén.
   Con ?fresco (el panel, al abrir la pantalla de los precios) se saltan la caché. */
async function preciosPublicos(peticion, env, ctx, url) {
  const clave = new Request(url.origin + PRECIOS_WEB);
  let r = url.searchParams.has('fresco') ? undefined : await caches.default.match(clave);
  if (!r) {
    const almacen = env.ALMACEN.get(env.ALMACEN.idFromName('principal'));
    const d = await almacen.fetch(new Request(url.origin + PRECIOS_WEB));
    r = respuesta(await d.text(), d.status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': d.ok ? `public, max-age=${VIDA_PRECIOS}` : 'no-store',
      'Access-Control-Allow-Origin': '*'
    });
    if (d.ok) ctx.waitUntil(caches.default.put(clave, r.clone()).catch(() => {}));
  }
  return peticion.method === 'HEAD' ? new Response(null, { status: r.status, headers: r.headers }) : r;
}

export default {
  async fetch(peticion, env, ctx) {
    const url = new URL(peticion.url);
    // Los precios de la web los lee aquareformaw.com desde el navegador de quien la visita: abiertos a cualquier web.
    if (url.pathname === PRECIOS_WEB && (peticion.method === 'GET' || peticion.method === 'HEAD')) {
      return preciosPublicos(peticion, env, ctx, url);
    }
    const origen = peticion.headers.get('Origin');
    // El panel habla con la nube desde su misma dirección; ORIGENES solo hace falta para otras webs.
    const mismo = origen === url.origin;
    const permitido = !!origen && (mismo || origenesPermitidos(env).includes(origen));
    // Un navegador desde otra web no pasa de aquí. Sin cabecera Origin (curl, pruebas) se sigue: el acceso
    // lo decide la autenticación, no el CORS.
    if (origen && !permitido) return error('origen-no-permitido', 403);
    if (peticion.method === 'OPTIONS') return respuesta(null, 204, permitido && !mismo ? cabecerasCors(origen) : {});
    if (!url.pathname.startsWith('/v1/')) return error('no-encontrado', 404);
    const almacen = env.ALMACEN.get(env.ALMACEN.idFromName('principal'));
    const r = await almacen.fetch(peticion);
    // Precios nuevos: fuera los de la caché, para que la web los enseñe ya (en el resto del mundo, en un minuto).
    if (url.pathname === PRECIOS_WEB && peticion.method === 'PUT' && r.ok) {
      ctx.waitUntil(caches.default.delete(new Request(url.origin + PRECIOS_WEB)).catch(() => {}));
    }
    if (!permitido || mismo) return r;
    const h = new Headers(r.headers);
    for (const [k, v] of Object.entries(cabecerasCors(origen))) h.set(k, v);
    return new Response(r.body, { status: r.status, headers: h });
  }
};

/* ───────────── Utilidades ───────────── */
function deB64(s) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
function aB64(bytes) {
  let s = '';
  for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function sha256B64(bytes) {
  return aB64(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
}
/** Compara dos textos sin que el tiempo dependa de dónde difieren. */
function iguales(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function leerJSON(peticion) {
  const texto = await peticion.text();
  if (texto.length > MAX_JSON) throw new Error('demasiado-grande');
  return JSON.parse(texto || '{}');
}

/* ───────────── El almacén ───────────── */
export class Almacen extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this.sql = ctx.storage.sql;
    for (const q of [
      'CREATE TABLE IF NOT EXISTS cuentas (cuenta TEXT PRIMARY KEY, verificador TEXT NOT NULL, creada INTEGER NOT NULL, seq INTEGER NOT NULL DEFAULT 0)',
      'CREATE TABLE IF NOT EXISTS registros (cuenta TEXT NOT NULL, id TEXT NOT NULL, seq INTEGER NOT NULL, actualizado TEXT NOT NULL, borrado INTEGER NOT NULL DEFAULT 0, bytes INTEGER NOT NULL DEFAULT 0, trozos INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (cuenta, id))',
      'CREATE INDEX IF NOT EXISTS registros_seq ON registros (cuenta, seq)',
      'CREATE TABLE IF NOT EXISTS trozos (cuenta TEXT NOT NULL, id TEXT NOT NULL, n INTEGER NOT NULL, datos BLOB NOT NULL, PRIMARY KEY (cuenta, id, n))',
      'CREATE TABLE IF NOT EXISTS vinculos (id TEXT PRIMARY KEY, cuenta TEXT NOT NULL, datos TEXT NOT NULL, caduca INTEGER NOT NULL)',
      'CREATE TABLE IF NOT EXISTS rescates (cuenta TEXT PRIMARY KEY, sobre TEXT NOT NULL, guardado INTEGER NOT NULL)',
      'CREATE TABLE IF NOT EXISTS web (clave TEXT PRIMARY KEY, valor TEXT NOT NULL, actualizado TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS fallos (ip TEXT NOT NULL, tipo TEXT NOT NULL, ventana INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (ip, tipo, ventana))'
    ]) this.sql.exec(q);
    // Columna añadida después (cuentas borradas que se pueden volver a activar): en las bases de antes no está.
    let tiene = false;
    try { tiene = this.sql.exec('PRAGMA table_info(cuentas)').toArray().some((c) => c.name === 'borrada'); } catch (e) { /* se prueba a añadirla */ }
    if (!tiene) {
      try { this.sql.exec('ALTER TABLE cuentas ADD COLUMN borrada INTEGER NOT NULL DEFAULT 0'); }
      catch (e) { if (!/duplicate column/i.test(String(e?.message || e))) throw e; }
    }
  }

  /** Cuentas en uso (las borradas no ocupan sitio). */
  cuentasActivas() {
    return this.sql.exec('SELECT COUNT(*) AS n FROM cuentas WHERE borrada = 0').one().n;
  }

  /* Intentos fallidos por IP y tipo, en ventanas de 10 minutos */
  limitado(ip, tipo) {
    const v = Math.floor(Date.now() / VENTANA);
    const fila = this.sql.exec('SELECT n FROM fallos WHERE ip = ? AND tipo = ? AND ventana = ?', ip, tipo, v).toArray()[0];
    return !!fila && fila.n >= LIMITES[tipo];
  }
  fallo(ip, tipo) {
    const v = Math.floor(Date.now() / VENTANA);
    this.sql.exec('INSERT INTO fallos (ip, tipo, ventana, n) VALUES (?, ?, ?, 1) ON CONFLICT (ip, tipo, ventana) DO UPDATE SET n = n + 1', ip, tipo, v);
    this.programarLimpieza();
  }
  programarLimpieza() {
    this.ctx.storage.getAlarm().then((a) => { if (!a) this.ctx.storage.setAlarm(Date.now() + VENTANA); }).catch(() => {});
  }
  async alarm() {
    const ahora = Date.now();
    this.sql.exec('DELETE FROM vinculos WHERE caduca < ?', ahora);
    this.sql.exec('DELETE FROM fallos WHERE ventana < ?', Math.floor(ahora / VENTANA) - 1);
    const quedan = this.sql.exec('SELECT (SELECT COUNT(*) FROM vinculos) + (SELECT COUNT(*) FROM fallos) AS n').one().n;
    if (quedan) await this.ctx.storage.setAlarm(ahora + VENTANA);
  }

  async autenticar(peticion, ip) {
    if (this.limitado(ip, 'acceso')) return { error: error('demasiados-intentos', 429) };
    const m = /^Bearer ([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/.exec(peticion.headers.get('Authorization') || '');
    const fila = m && this.sql.exec('SELECT verificador FROM cuentas WHERE cuenta = ? AND borrada = 0', m[1]).toArray()[0];
    if (!fila || !iguales(await sha256B64(deB64(m[2])), fila.verificador)) {
      this.fallo(ip, 'acceso');
      return { error: error('sin-acceso', 401) };
    }
    return { cuenta: m[1] };
  }

  async fetch(peticion) {
    const url = new URL(peticion.url);
    const ruta = url.pathname;
    const ip = peticion.headers.get('CF-Connecting-IP') || 'local';
    try {
      if (ruta === '/v1/alta' && peticion.method === 'POST') return await this.alta(peticion, ip);
      if (ruta === '/v1/vinculos/recoger' && peticion.method === 'POST') return await this.recogerVinculo(peticion, ip);
      if (ruta === '/v1/rescate/recoger' && peticion.method === 'POST') return await this.recogerRescates(peticion, ip);
      if (ruta === PRECIOS_WEB && peticion.method === 'GET') return this.leerPreciosWeb();

      const a = await this.autenticar(peticion, ip);
      if (a.error) return a.error;
      const cuenta = a.cuenta;

      if (ruta === '/v1/cambios' && peticion.method === 'GET') return this.cambios(cuenta, url);
      if (ruta === '/v1/estado' && peticion.method === 'GET') return this.estado(cuenta);
      if (ruta === '/v1/vinculos' && peticion.method === 'POST') return await this.crearVinculo(cuenta, peticion);
      if (ruta === '/v1/rescate' && peticion.method === 'PUT') return await this.guardarRescate(cuenta, peticion);
      if (ruta === '/v1/cuenta' && peticion.method === 'DELETE') return this.borrarCuenta(cuenta);
      if (ruta === PRECIOS_WEB && peticion.method === 'PUT') return await this.guardarPreciosWeb(peticion);
      const m = /^\/v1\/registros\/([^/]+)$/.exec(ruta);
      if (m) {
        const id = decodeURIComponent(m[1]);
        if (!RE_ID.test(id)) return error('id-no-valido', 400);
        if (peticion.method === 'GET') return this.leerRegistro(cuenta, id);
        if (peticion.method === 'PUT') return await this.guardarRegistro(cuenta, id, url, peticion);
      }
      return error('no-encontrado', 404);
    } catch (e) {
      return error('peticion-no-valida', 400);
    }
  }

  async alta(peticion, ip) {
    if (this.limitado(ip, 'alta')) return error('demasiados-intentos', 429);
    const { cuenta, verificador, codigo, reactivar } = await leerJSON(peticion);
    if (!RE_CUENTA.test(cuenta || '') || !RE_CLAVE.test(verificador || '')) return error('datos-no-validos', 400);
    const max = Math.max(1, Number(this.env.MAX_CUENTAS || 1));
    const existe = this.sql.exec('SELECT verificador, borrada FROM cuentas WHERE cuenta = ?', cuenta).toArray()[0];
    if (existe) {
      if (!iguales(verificador, existe.verificador)) {
        this.fallo(ip, 'alta');
        return error('cuenta-ocupada', 409);
      }
      // Otro aparato de la misma persona (misma llave): la cuenta ya está dada de alta.
      if (!existe.borrada) return json({ ok: true, yaExistia: true });
      // Borró la copia de la nube y la quiere otra vez: con la misma llave no hace falta el código de alta. Solo si lo
      // pide: un aparato que se conecta no la vuelve a activar por su cuenta.
      if (!reactivar) return error('copia-borrada', 409);
      if (this.cuentasActivas() >= max) return error('sin-sitio', 409);
      this.sql.exec('UPDATE cuentas SET borrada = 0 WHERE cuenta = ?', cuenta);
      return json({ ok: true, reactivada: true });
    }
    const esperado = String(this.env.CODIGO_ALTA || '');
    if (!esperado) return error('alta-sin-configurar', 503);
    if (!iguales(String(codigo || '').trim().toUpperCase(), esperado.trim().toUpperCase())) {
      this.fallo(ip, 'alta');
      return error('codigo-no-valido', 403);
    }
    if (this.cuentasActivas() >= max) return error('sin-sitio', 409);
    this.sql.exec('INSERT INTO cuentas (cuenta, verificador, creada, seq) VALUES (?, ?, ?, 0)', cuenta, verificador, Date.now());
    return json({ ok: true });
  }

  cambios(cuenta, url) {
    const desde = Math.max(0, Number(url.searchParams.get('desde')) || 0);
    const filas = this.sql.exec(
      'SELECT id, seq, actualizado, borrado, bytes FROM registros WHERE cuenta = ? AND seq > ? ORDER BY seq LIMIT 501',
      cuenta, desde).toArray();
    const mas = filas.length > 500;
    const lista = filas.slice(0, 500).map((f) => ({ id: f.id, seq: f.seq, actualizado: f.actualizado, borrado: !!f.borrado, bytes: f.bytes }));
    const ultimo = lista.length ? lista[lista.length - 1].seq : desde;
    return json({ registros: lista, ultimo, mas });
  }

  estado(cuenta) {
    const f = this.sql.exec(
      'SELECT COUNT(*) AS registros, COALESCE(SUM(bytes), 0) AS bytes FROM registros WHERE cuenta = ? AND borrado = 0', cuenta).one();
    const c = this.sql.exec('SELECT seq FROM cuentas WHERE cuenta = ?', cuenta).one();
    return json({ registros: f.registros, bytes: f.bytes, ultimo: c.seq });
  }

  leerRegistro(cuenta, id) {
    const r = this.sql.exec('SELECT actualizado, borrado, bytes, trozos, seq FROM registros WHERE cuenta = ? AND id = ?', cuenta, id).toArray()[0];
    if (!r || r.borrado) return error('no-encontrado', 404);
    const salida = new Uint8Array(r.bytes);
    let pos = 0;
    for (const t of this.sql.exec('SELECT datos FROM trozos WHERE cuenta = ? AND id = ? ORDER BY n', cuenta, id)) {
      const b = new Uint8Array(t.datos);
      salida.set(b, pos);
      pos += b.length;
    }
    if (pos !== r.bytes) return error('registro-incompleto', 500);
    return respuesta(salida, 200, {
      'Content-Type': 'application/octet-stream',
      'X-Actualizado': r.actualizado,
      'X-Seq': String(r.seq),
      'Access-Control-Expose-Headers': 'X-Actualizado, X-Seq'
    });
  }

  async guardarRegistro(cuenta, id, url, peticion) {
    const actualizado = url.searchParams.get('actualizado') || '';
    const borrado = url.searchParams.get('borrado') === '1';
    if (!RE_FECHA.test(actualizado)) return error('fecha-no-valida', 400);
    const largo = Number(peticion.headers.get('Content-Length') || 0);
    if (largo > MAX_REGISTRO) return error('demasiado-grande', 413);
    const datos = borrado ? new Uint8Array(0) : new Uint8Array(await peticion.arrayBuffer());
    if (datos.length > MAX_REGISTRO) return error('demasiado-grande', 413);
    if (!borrado && !datos.length) return error('sin-datos', 400);

    const actual = this.sql.exec('SELECT actualizado, seq FROM registros WHERE cuenta = ? AND id = ?', cuenta, id).toArray()[0];
    // Gana el cambio más reciente: si aquí hay uno posterior, no se pisa; el aparato se lo baja.
    if (actual && actual.actualizado > actualizado) return error('hay-uno-mas-reciente', 409, { actualizado: actual.actualizado, seq: actual.seq });

    let seq = 0;
    this.ctx.storage.transactionSync(() => {
      seq = this.sql.exec('UPDATE cuentas SET seq = seq + 1 WHERE cuenta = ? RETURNING seq', cuenta).one().seq;
      this.sql.exec('DELETE FROM trozos WHERE cuenta = ? AND id = ?', cuenta, id);
      let n = 0;
      for (let i = 0; i < datos.length; i += MAX_TROZO, n++) {
        this.sql.exec('INSERT INTO trozos (cuenta, id, n, datos) VALUES (?, ?, ?, ?)', cuenta, id, n, datos.subarray(i, i + MAX_TROZO));
      }
      this.sql.exec(
        `INSERT INTO registros (cuenta, id, seq, actualizado, borrado, bytes, trozos) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (cuenta, id) DO UPDATE SET seq = excluded.seq, actualizado = excluded.actualizado,
           borrado = excluded.borrado, bytes = excluded.bytes, trozos = excluded.trozos`,
        cuenta, id, seq, actualizado, borrado ? 1 : 0, datos.length, n);
    });
    return json({ seq });
  }

  async crearVinculo(cuenta, peticion) {
    const { id, datos } = await leerJSON(peticion);
    if (!RE_CLAVE.test(id || '') || typeof datos !== 'string' || datos.length > 512 || !/^[A-Za-z0-9_-]+$/.test(datos)) {
      return error('datos-no-validos', 400);
    }
    const ahora = Date.now();
    this.sql.exec('DELETE FROM vinculos WHERE caduca < ? OR cuenta = ?', ahora, cuenta);   // uno a la vez por cuenta
    this.sql.exec('INSERT INTO vinculos (id, cuenta, datos, caduca) VALUES (?, ?, ?, ?)', id, cuenta, datos, ahora + VIDA_VINCULO);
    this.programarLimpieza();
    return json({ ok: true, caduca: ahora + VIDA_VINCULO });
  }

  async recogerVinculo(peticion, ip) {
    if (this.limitado(ip, 'vinculo')) return error('demasiados-intentos', 429);
    const { id } = await leerJSON(peticion);
    if (!RE_CLAVE.test(id || '')) return error('datos-no-validos', 400);
    const fila = this.sql.exec('SELECT datos, caduca FROM vinculos WHERE id = ?', id).toArray()[0];
    if (!fila || fila.caduca < Date.now()) {
      this.fallo(ip, 'vinculo');
      return error('codigo-caducado-o-usado', 404);
    }
    this.sql.exec('DELETE FROM vinculos WHERE id = ?', id);   // un solo uso
    return json({ datos: fila.datos });
  }

  /* La copia de la llave para la llave maestra: una por cuenta; la nueva sustituye a la anterior. */
  async guardarRescate(cuenta, peticion) {
    const { sobre } = await leerJSON(peticion);
    const valido = !!sobre && sobre.v === 1 && RE_CLAVE.test(sobre.para || '') && RE_EPK.test(sobre.epk || '')
      && typeof sobre.caja === 'string' && sobre.caja.length <= 128 && RE_B64.test(sobre.caja);
    if (!valido) return error('datos-no-validos', 400);
    this.sql.exec(
      'INSERT INTO rescates (cuenta, sobre, guardado) VALUES (?, ?, ?) ON CONFLICT (cuenta) DO UPDATE SET sobre = excluded.sobre, guardado = excluded.guardado',
      cuenta, JSON.stringify({ v: 1, para: sobre.para, epk: sobre.epk, caja: sobre.caja }), Date.now());
    return json({ ok: true });
  }

  /* Para devolver el acceso: las copias, a quien traiga el código que sale de la llave maestra. */
  async recogerRescates(peticion, ip) {
    if (this.limitado(ip, 'rescate')) return error('demasiados-intentos', 429);
    const esperado = String(this.env.RESCATE_VERIFICADOR || '').trim();
    if (!esperado) return error('rescate-sin-configurar', 503);
    const m = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(peticion.headers.get('Authorization') || '');
    if (!m || !iguales(await sha256B64(deB64(m[1])), esperado)) {
      this.fallo(ip, 'rescate');
      return error('sin-acceso', 401);
    }
    const filas = this.sql.exec('SELECT cuenta, sobre, guardado FROM rescates ORDER BY guardado').toArray();
    return json({ rescates: filas.map((f) => ({ cuenta: f.cuenta, guardado: f.guardado, sobre: JSON.parse(f.sobre) })) });
  }

  /* Precios de la web: una sola tabla, la de la web. null si nunca se han cambiado (la web usa los suyos). */
  leerPreciosWeb() {
    const f = this.sql.exec("SELECT valor, actualizado FROM web WHERE clave = 'precios'").toArray()[0];
    return json(f ? { precios: JSON.parse(f.valor), actualizado: f.actualizado } : { precios: null, actualizado: null });
  }

  async guardarPreciosWeb(peticion) {
    const { precios } = await leerJSON(peticion);
    const v = validarPreciosWeb(precios);
    if (v.error) return error('precios-no-validos', 400, { campo: v.campo });
    const actualizado = new Date().toISOString();
    this.sql.exec(
      "INSERT INTO web (clave, valor, actualizado) VALUES ('precios', ?, ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor, actualizado = excluded.actualizado",
      JSON.stringify(v.precios), actualizado);
    return json({ ok: true, precios: v.precios, actualizado });
  }

  borrarCuenta(cuenta) {
    this.ctx.storage.transactionSync(() => {
      for (const t of ['trozos', 'registros', 'vinculos', 'rescates']) this.sql.exec(`DELETE FROM ${t} WHERE cuenta = ?`, cuenta);
      // La cuenta se queda, sin ningún dato y marcada como borrada (ver arriba). Su contador sigue donde iba: así un
      // aparato que estuviera sin conexión no se salta nada de lo que se suba si se vuelve a activar.
      this.sql.exec('UPDATE cuentas SET borrada = 1 WHERE cuenta = ?', cuenta);
    });
    return json({ ok: true });
  }
}
