// Cifrado del panel, con el WebCrypto del propio navegador (sin librerías): AES-GCM de 256 bits para los datos,
// HKDF con SHA-256 para derivar llaves y PBKDF2 con SHA-256 para el PIN. La huella o la cara usan una llave de
// acceso (WebAuthn) con la extensión PRF, que da un secreto que no sale del teléfono.
//
// La llave de emergencia son 16 bytes al azar (128 bits). De ella salen la llave de los datos y las de la
// nube; en cada aparato se guarda envuelta (cifrada) con el PIN y, si se activa, con la huella.

const subtle = globalThis.crypto.subtle;
const codif = new TextEncoder();
const decodif = new TextDecoder();
const SAL_HKDF = codif.encode('aquareforma-panel-v1');
export const ITERACIONES_PIN = 600000;   // PBKDF2-SHA256: lo que recomienda OWASP

export const aleatorio = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

export function aB64(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function deB64(texto) {
  const s = atob(String(texto).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(texto).length + 3) % 4));
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}

/* ───────────── Llave de emergencia (base32 de Crockford con dos letras de control) ───────────── */
const ALFABETO = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function crc16(bytes) {
  let c = 0xFFFF;
  for (const b of bytes) {
    c ^= b << 8;
    for (let i = 0; i < 8; i++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF;
  }
  return c;
}

function aBase32(bytes, nCaracteres) {
  let bits = 0, valor = 0, out = '';
  for (const b of bytes) {
    valor = (valor << 8) | b; bits += 8;
    while (bits >= 5) { out += ALFABETO[(valor >>> (bits - 5)) & 31]; bits -= 5; }
    valor &= (1 << bits) - 1;
  }
  if (bits > 0) out += ALFABETO[(valor << (5 - bits)) & 31];
  return out.slice(0, nCaracteres);
}

function deBase32(texto, nBytes) {
  let bits = 0, valor = 0;
  const out = new Uint8Array(nBytes);
  let k = 0;
  for (const ch of texto) {
    const v = ALFABETO.indexOf(ch);
    if (v < 0) throw new Error('letra');
    valor = (valor << 5) | v; bits += 5;
    if (bits >= 8 && k < nBytes) { out[k++] = (valor >>> (bits - 8)) & 0xFF; bits -= 8; }
    valor &= (1 << bits) - 1;
  }
  return out;
}

/** Deja un código como lo escribiría cualquiera: sin espacios ni guiones, en mayúsculas, O → 0, I y L → 1. */
export function normalizarCodigo(texto) {
  return String(texto || '').toUpperCase().replace(/[\s\-_.·]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
}

const agrupar = (s) => s.match(/.{1,4}/g).join('-');

/** 16 bytes → «XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX» (26 letras de datos y 2 de control). */
export function codigoDeLlave(llave) {
  const control = crc16(llave) & 0x3FF;
  return agrupar(aBase32(llave, 26) + ALFABETO[control >> 5] + ALFABETO[control & 31]);
}

/** El código escrito → los 16 bytes. Si está mal, el error lo dice con palabras de andar por casa. */
export function llaveDeCodigo(texto) {
  const s = normalizarCodigo(texto);
  if (s.length < 28) throw new Error(`${28 - s.length === 1 ? 'Falta 1 letra' : `Faltan ${28 - s.length} letras`}: la llave tiene 28.`);
  if (s.length > 28) throw new Error('Sobran letras: la llave tiene 28.');
  let llave;
  try { llave = deBase32(s.slice(0, 26), 16); } catch (e) { throw new Error('Hay una letra que no existe en la llave (la U no se usa). Revísala.'); }
  const control = crc16(llave) & 0x3FF;
  if (s.slice(26) !== ALFABETO[control >> 5] + ALFABETO[control & 31]) throw new Error('Alguna letra no coincide. Revisa la llave letra por letra.');
  return llave;
}

/* ───────────── Llaves derivadas ───────────── */
async function hkdfBits(base, info, bits) {
  return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: SAL_HKDF, info: codif.encode(info) }, base, bits));
}

/**
 * De la llave de emergencia salen: la llave de los datos (no se puede exportar), y la cuenta y el acceso de la nube.
 * El servidor solo ve la cuenta y el SHA-256 del acceso: nunca la llave de los datos.
 */
export async function derivar(llave) {
  const base = await subtle.importKey('raw', llave, 'HKDF', false, ['deriveKey', 'deriveBits']);
  const datos = await subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: SAL_HKDF, info: codif.encode('datos') },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const acceso = await hkdfBits(base, 'nube-acceso', 256);
  const cuenta = await hkdfBits(base, 'nube-cuenta', 128);
  return { datos, cuenta: aB64(cuenta), acceso: aB64(acceso), verificador: aB64(new Uint8Array(await subtle.digest('SHA-256', acceso))) };
}

/* ───────────── Cifrar y descifrar ───────────── */
export async function cifrarBytes(clave, bytes, aad) {
  const iv = aleatorio(12);
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: codif.encode(aad) }, clave, bytes));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv); out.set(ct, 12);
  return out;   // iv (12) + texto cifrado con su etiqueta
}

export async function descifrarBytes(clave, caja, aad) {
  const b = caja instanceof Uint8Array ? caja : new Uint8Array(caja);
  return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: codif.encode(aad) }, clave, b.subarray(12)));
}

export const cifrarJSON = (clave, obj, aad) => cifrarBytes(clave, codif.encode(JSON.stringify(obj)), aad);
export const descifrarJSON = async (clave, caja, aad) => JSON.parse(decodif.decode(await descifrarBytes(clave, caja, aad)));

/* ───────────── PIN ───────────── */
export async function claveDePin(pin, sal, iteraciones = ITERACIONES_PIN) {
  const base = await subtle.importKey('raw', codif.encode(String(pin)), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iteraciones },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** La llave de emergencia, envuelta con el PIN. Con un PIN equivocado, AES-GCM no la abre. */
export async function envolverConPin(llave, pin) {
  const sal = aleatorio(16);
  const clave = await claveDePin(pin, sal);
  return { sal: aB64(sal), iteraciones: ITERACIONES_PIN, caja: aB64(await cifrarBytes(clave, llave, 'llave-pin')) };
}

export async function abrirConPin(sobre, pin) {
  const clave = await claveDePin(pin, deB64(sobre.sal), sobre.iteraciones || ITERACIONES_PIN);
  return descifrarBytes(clave, deB64(sobre.caja), 'llave-pin');
}

/* ───────────── Huella o cara (llave de acceso con PRF) ───────────── */
export async function huellaPosible() {
  try {
    if (!globalThis.PublicKeyCredential || !window.isSecureContext) return false;
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch (e) { return false; }
}

async function claveDeSecreto(secreto, info) {
  const base = await subtle.importKey('raw', secreto, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: SAL_HKDF, info: codif.encode(info) },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

async function evaluarHuella(credId, sal) {
  const r = await navigator.credentials.get({ publicKey: {
    challenge: aleatorio(32),
    allowCredentials: [{ type: 'public-key', id: credId }],
    userVerification: 'required',
    timeout: 90000,
    extensions: { prf: { eval: { first: sal } } }
  } });
  const salida = r?.getClientExtensionResults?.().prf?.results?.first;
  if (!salida) throw Object.assign(new Error('Este aparato no deja usar la huella para abrir el panel.'), { codigo: 'sin-prf' });
  return new Uint8Array(salida);
}

/**
 * Crea una llave de acceso en este aparato (pide la huella, la cara o el bloqueo de pantalla) y envuelve con ella
 * la llave de emergencia. Si el aparato no da el secreto PRF, falla con codigo 'sin-prf'.
 */
export async function envolverConHuella(llave, { nombre = 'Presupuestos de Aquareforma' } = {}) {
  const sal = aleatorio(32);
  const cred = await navigator.credentials.create({ publicKey: {
    rp: { name: 'Presupuestos de Aquareforma' },
    user: { id: aleatorio(16), name: 'panel-presupuestos', displayName: nombre },
    challenge: aleatorio(32),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' },
    timeout: 90000,
    extensions: { prf: { eval: { first: sal } } }
  } });
  const ext = cred?.getClientExtensionResults?.() || {};
  if (!ext.prf || (ext.prf.enabled === false && !ext.prf.results)) {
    throw Object.assign(new Error('Este aparato no deja usar la huella para abrir el panel.'), { codigo: 'sin-prf' });
  }
  const credId = new Uint8Array(cred.rawId);
  // Algunos aparatos dan el secreto al crearla; otros, solo al usarla (una segunda huella).
  const salida = ext.prf.results?.first ? new Uint8Array(ext.prf.results.first) : await evaluarHuella(credId, sal);
  const clave = await claveDeSecreto(salida, 'huella');
  return { credId: aB64(credId), sal: aB64(sal), caja: aB64(await cifrarBytes(clave, llave, 'llave-huella')) };
}

export async function abrirConHuella(sobre) {
  const salida = await evaluarHuella(deB64(sobre.credId), deB64(sobre.sal));
  const clave = await claveDeSecreto(salida, 'huella');
  return descifrarBytes(clave, deB64(sobre.caja), 'llave-huella');
}

/* ───────────── Código para conectar otro aparato (un solo uso) ───────────── */
/** 10 bytes al azar → «XXXX-XXXX-XXXX-XXXX». */
export function nuevoCodigoVinculo() {
  const b = aleatorio(10);
  return { bytes: b, texto: agrupar(aBase32(b, 16)) };
}

export function bytesDeCodigoVinculo(texto) {
  const s = normalizarCodigo(texto);
  if (s.length !== 16) throw new Error(`El código para conectar tiene 16 letras y números${s.length ? ` (has escrito ${s.length})` : ''}.`);
  try { return deBase32(s, 10); } catch (e) { throw new Error('Hay una letra que no existe en el código. Revísalo.'); }
}

/** Lo que se sube al servidor: el SHA-256 del código (para encontrarlo) y la llave cifrada con el código. */
export async function sobreDeVinculo(codigoBytes, llave) {
  const id = aB64(new Uint8Array(await subtle.digest('SHA-256', codigoBytes)));
  const clave = await claveDeSecreto(codigoBytes, 'vinculo');
  return { id, datos: aB64(await cifrarBytes(clave, llave, 'vinculo')) };
}

export async function idDeVinculo(codigoBytes) {
  return aB64(new Uint8Array(await subtle.digest('SHA-256', codigoBytes)));
}

export async function llaveDeVinculo(codigoBytes, datos) {
  const clave = await claveDeSecreto(codigoBytes, 'vinculo');
  return descifrarBytes(clave, deB64(datos), 'vinculo');
}

/* ───────────── Copia para la llave maestra ───────────── */
// La llave maestra la guarda quien mantiene el panel, fuera de él (herramientas/rescate.mjs); aquí solo llega su
// parte pública (config.js). Con ella se cierra una copia de la llave de emergencia que se deja en la nube: ECDH
// P-256 con una llave de un solo uso, HKDF y AES-GCM. El servidor no puede abrirla: solo quien tenga la maestra.
const P256 = { name: 'ECDH', namedCurve: 'P-256' };

export async function sobreDeRescate(llave, publicaB64) {
  const publicaBytes = deB64(publicaB64);
  const publica = await subtle.importKey('raw', publicaBytes, P256, false, []);
  const unUso = await subtle.generateKey(P256, false, ['deriveBits']);
  const secreto = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: publica }, unUso.privateKey, 256));
  const epk = aB64(new Uint8Array(await subtle.exportKey('raw', unUso.publicKey)));
  const clave = await claveDeSecreto(secreto, 'rescate');
  secreto.fill(0);
  return {
    v: 1,
    para: aB64(new Uint8Array(await subtle.digest('SHA-256', publicaBytes))),   // con qué llave maestra se abre
    epk,
    caja: aB64(await cifrarBytes(clave, llave, 'rescate:' + epk))
  };
}

/** Lo contrario, con la parte privada de la llave maestra (una CryptoKey ECDH P-256): da la llave de emergencia. */
export async function abrirSobreDeRescate(sobre, privada) {
  const publica = await subtle.importKey('raw', deB64(sobre.epk), P256, false, []);
  const secreto = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: publica }, privada, 256));
  const clave = await claveDeSecreto(secreto, 'rescate');
  secreto.fill(0);
  return descifrarBytes(clave, deB64(sobre.caja), 'rescate:' + sobre.epk);
}
