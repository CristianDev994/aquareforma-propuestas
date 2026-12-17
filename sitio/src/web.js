// La web de Aquareforma (aquareformaw.com) en Cloudflare.
//
// Los archivos de la web (dist/) los sirve Cloudflare directamente, sin pasar por aquí: a este código solo llega lo
// que empieza por /api/ (run_worker_first en wrangler.toml), así que las visitas siguen sin contar en el límite
// diario de Workers.
//
// POST /api/solicitud: lo que manda un formulario de la web (el presupuesto del configurador o del asistente, una
// visita, el plan de mantenimiento, «Hablemos de tu obra» o «Trabaja con nosotros»). Se le envía a Diego por correo,
// con las fotos adjuntas, y no se guarda en ningún sitio: ni base de datos ni registros con los datos de nadie. Quien
// lo manda elige cómo quiere que le contesten (WhatsApp, llamada o email); el correo lo dice arriba, con botones para
// contestarle desde el móvil, y con «Responder» la respuesta le llega a su email si lo ha dejado.
//
// La dirección de Diego está fija en el binding CORREO (wrangler.toml): este código no puede escribir a nadie más.
// Para que el correo salga, en Cloudflare tienen que estar el dominio dado de alta en Email Service → Email Sending
// y la dirección de Diego verificada (LEEME.md, «Los formularios»).

const MAX_CUERPO = 12 * 1024 * 1024;    // fotos incluidas (el navegador las deja en unos 300-500 kB cada una)
const MAX_FOTOS = 6;
const MAX_FOTO = 4 * 1024 * 1024;
const MAX_FOTOS_TOTAL = 10 * 1024 * 1024;
const MIN_MS = 1500;                    // menos tiempo que esto con la página abierta: un programa, no una persona
const FOTOS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

const TIPOS = {
  contacto: 'Contacto',
  obras: 'Contacto',
  piscina: 'Presupuesto de piscina',
  reforma: 'Presupuesto de reforma',
  visita: 'Visita para presupuesto',
  mantenimiento: 'Plan de mantenimiento',
  trabajo: 'Trabaja con nosotros'
};
const VIAS = { whatsapp: 'WhatsApp', llamada: 'llamada', email: 'email' };
const HORARIOS = { mananas: 'por la mañana', tardes: 'por la tarde', cualquiera: 'a cualquier hora' };
const LARGOS = { nombre: 80, telefono: 30, email: 120, zona: 80, titulo: 140, necesidad: 80, oficio: 60, experiencia: 60, origen: 60, mensaje: 3000 };

const CABECERAS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer'
};
const json = (obj, estado = 200, extra = {}) => new Response(JSON.stringify(obj), { status: estado, headers: { ...CABECERAS, ...extra } });

export default {
  async fetch(peticion, env) {
    const url = new URL(peticion.url);
    if (url.pathname === '/api/solicitud') return solicitud(peticion, env, url);
    if (url.pathname.startsWith('/api/')) return json({ error: 'no-encontrado' }, 404);
    // (no debería llegar: el resto lo sirve Cloudflare sin pasar por aquí)
    return env.ASSETS.fetch(peticion);
  }
};

/* ───────────── La solicitud ───────────── */
async function solicitud(peticion, env, url) {
  if (peticion.method !== 'POST') return json({ error: 'metodo' }, 405, { Allow: 'POST' });
  // Solo desde la propia web: un navegador en otra web manda su Origin y se queda aquí
  const origen = peticion.headers.get('Origin');
  if (origen !== url.origin) return json({ error: 'origen' }, 403);
  const largo = Number(peticion.headers.get('Content-Length') || 0);
  if (largo > MAX_CUERPO) return json({ error: 'grande' }, 413);
  if (env.LIMITE) {
    const ip = peticion.headers.get('CF-Connecting-IP') || 'local';
    const { success } = await env.LIMITE.limit({ key: ip });
    if (!success) return json({ error: 'limite' }, 429, { 'Retry-After': '60' });
  }

  let form;
  try { form = await peticion.formData(); } catch { return json({ error: 'formato' }, 400); }

  const ref = referencia();
  // La trampa para programas: un campo que una persona no ve (aqf_hp) y un envío a menos de MIN_MS de abrir la página
  // (t lo mide el navegador desde que se cargó). Se les dice que sí, para que no prueben otra cosa, pero no se manda nada.
  const desdeCarga = Number(form.get('t'));
  if (texto(form.get('aqf_hp'), 200) || !(desdeCarga >= MIN_MS)) return json({ ok: true, ref });

  const { datos, campos } = leer(form);
  if (Object.keys(campos).length) return json({ error: 'datos', campos }, 400);

  const fotos = [];
  let total = 0;
  for (const f of form.getAll('fotos')) {
    if (typeof f === 'string' || !f.size) continue;
    const ext = FOTOS[f.type];
    if (!ext) return json({ error: 'datos', campos: { fotos: 'Solo se pueden mandar fotos (JPG, PNG o WebP).' } }, 400);
    if (f.size > MAX_FOTO) return json({ error: 'grande' }, 413);
    total += f.size;
    if (fotos.length >= MAX_FOTOS) return json({ error: 'datos', campos: { fotos: `Como mucho, ${MAX_FOTOS} fotos.` } }, 400);
    fotos.push({ archivo: f, ext });
  }
  if (total > MAX_FOTOS_TOTAL) return json({ error: 'grande' }, 413);

  const correo = componer(datos, ref, fotos.length, new Date());
  const adjuntos = await Promise.all(fotos.map(async ({ archivo, ext }, i) => ({
    content: await archivo.arrayBuffer(),
    filename: `foto-${i + 1}.${ext}`,
    type: archivo.type,
    disposition: 'attachment'
  })));
  const mensaje = {
    to: env.DESTINO,
    from: { email: env.REMITENTE, name: 'Web de Aquareforma' },
    subject: correo.asunto,
    text: correo.texto,
    html: correo.html
  };
  if (datos.email) mensaje.replyTo = { email: datos.email, name: datos.nombre };
  if (adjuntos.length) mensaje.attachments = adjuntos;
  try {
    await env.CORREO.send(mensaje);
  } catch (e) {
    // Sin datos de nadie en el registro: solo el código del fallo
    console.error('solicitud: no se ha podido enviar el correo', e && (e.code || e.name || e.message));
    const codigo = e && e.code;
    if (codigo === 'E_RATE_LIMIT_EXCEEDED' || codigo === 'E_DAILY_LIMIT_EXCEEDED') return json({ error: 'ocupado' }, 503, { 'Retry-After': '300' });
    if (codigo === 'E_CONTENT_TOO_LARGE') return json({ error: 'grande' }, 413);
    // Falta algo en Cloudflare (el dominio sin dar de alta, la dirección de Diego sin verificar…): volver a probar no
    // sirve, así que la web lleva directamente a WhatsApp
    if (/RECIPIENT|SENDER|DOMAIN|VERIF|NOT_ALLOWED|PLAN/i.test(String(codigo || '') + ' ' + String((e && e.message) || ''))) {
      return json({ error: 'no-disponible' }, 503);
    }
    return json({ error: 'envio' }, 502);
  }
  return json({ ok: true, ref });
}

/* ───────────── Leer y comprobar ───────────── */
/** Texto limpio: sin caracteres de control, con saltos de línea normales y recortado. */
function texto(v, max) {
  if (typeof v !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u2028\u2029]/g, '').trim().slice(0, max);
}
/** Una sola línea (nombre, zona…). */
const linea = (v, max) => texto(v, max * 2).replace(/\s+/g, ' ').slice(0, max);

const cifras = (t) => t.replace(/\D/g, '');
/** El teléfono para wa.me y tel: solo cifras, con el 34 delante si es un número español de nueve cifras. */
function telefonoInternacional(t) {
  let s = String(t || '').trim();
  if (s.startsWith('00')) s = '+' + s.slice(2);
  const d = cifras(s);
  if (s.startsWith('+')) return d;
  if (d.length === 9 && /^[6789]/.test(d)) return '34' + d;
  if (d.length === 11 && d.startsWith('34')) return d;
  return d;
}
/** El teléfono para leerlo: 698 930 488 los españoles; los demás, como los escribió. */
function telefonoBonito(t) {
  const d = telefonoInternacional(t);
  if (d.length === 11 && d.startsWith('34')) return d.slice(2).replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3');
  return String(t || '').trim();
}
const RE_EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

function leer(form) {
  const campos = {};
  const tipo = linea(form.get('tipo'), 20);
  const via = linea(form.get('contacto'), 20);
  const datos = {
    tipo: TIPOS[tipo] ? tipo : 'contacto',
    via: VIAS[via] ? via : 'whatsapp',
    horario: HORARIOS[linea(form.get('horario'), 20)] ? linea(form.get('horario'), 20) : '',
    nombre: linea(form.get('nombre'), LARGOS.nombre),
    telefono: linea(form.get('telefono'), LARGOS.telefono),
    email: linea(form.get('email'), LARGOS.email).toLowerCase(),
    zona: linea(form.get('zona'), LARGOS.zona),
    titulo: linea(form.get('titulo'), LARGOS.titulo),
    necesidad: linea(form.get('necesidad'), LARGOS.necesidad),
    oficio: linea(form.get('oficio'), LARGOS.oficio),
    experiencia: linea(form.get('experiencia'), LARGOS.experiencia),
    origen: linea(form.get('origen'), LARGOS.origen),
    mensaje: texto(form.get('mensaje'), LARGOS.mensaje),
    detalle: []
  };
  if (datos.nombre.length < 2) campos.nombre = 'Escribe tu nombre.';
  const tel = cifras(datos.telefono);
  if (datos.telefono && (!/^[+\d\s().-]+$/.test(datos.telefono) || tel.length < 9 || tel.length > 15)) campos.telefono = 'Escribe un teléfono válido.';
  else if (!datos.telefono && datos.via !== 'email') campos.telefono = 'Escribe un teléfono para contestarte.';
  if (datos.email && !RE_EMAIL.test(datos.email)) campos.email = 'Escribe un email válido.';
  else if (!datos.email && datos.via === 'email') campos.email = 'Escribe tu email para contestarte.';
  // Lo que ha elegido en el configurador o el asistente: pares [qué, valor]
  try {
    const d = JSON.parse(String(form.get('detalle') || '[]'));
    if (Array.isArray(d)) {
      datos.detalle = d.slice(0, 30)
        .filter((x) => Array.isArray(x) && x.length === 2 && typeof x[0] === 'string' && typeof x[1] === 'string')
        .map(([k, v]) => [linea(k, 40), linea(v, 300)])
        .filter(([k, v]) => k && v);
    }
  } catch { /* sin detalle */ }
  return { datos, campos };
}

/* ───────────── El correo ───────────── */
const ALFABETO = 'ACDEFGHJKMNPQRTUVWXY34679';   // sin letras ni cifras que se confundan (0/O, 1/I, 5/S…)
function referencia() {
  const b = crypto.getRandomValues(new Uint8Array(5));
  return Array.from(b, (x) => ALFABETO[x % ALFABETO.length]).join('');
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const primerNombre = (n) => n.split(' ')[0];
const mayuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Asunto, texto y HTML del correo para Diego. */
function componer(d, ref, nFotos, cuando) {
  const fecha = new Intl.DateTimeFormat('es-ES', {
    timeZone: 'Europe/Madrid', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'
  }).format(cuando);
  const tipo = TIPOS[d.tipo];
  const que = d.titulo || d.necesidad || d.oficio || '';
  const asunto = [tipo + (que ? ': ' + que : ''), d.nombre + (d.zona ? ' (' + d.zona + ')' : '')].join(' · ').slice(0, 200);

  const telInt = d.telefono ? telefonoInternacional(d.telefono) : '';
  const telVer = d.telefono ? telefonoBonito(d.telefono) : '';
  const saludo = `Hola ${primerNombre(d.nombre)}, soy Diego, de Aquareforma. Te escribo por lo que nos has pedido en la web`
    + (que ? ` (${que.charAt(0).toLowerCase() + que.slice(1)})` : '') + '.';
  const enlaces = {
    wa: telInt ? `https://wa.me/${telInt}?text=${encodeURIComponent(saludo)}` : '',
    tel: telInt ? `tel:+${telInt}` : '',
    mail: d.email ? `mailto:${d.email}?subject=${encodeURIComponent('Re: ' + asunto)}` : ''
  };

  // Cómo quiere que le contesten: lo primero del correo
  let pide, como;
  if (d.via === 'whatsapp') { pide = `${d.nombre} quiere que le contestes por WhatsApp`; como = telVer; }
  else if (d.via === 'llamada') { pide = `${d.nombre} quiere que le llames`; como = telVer + (d.horario ? ', ' + HORARIOS[d.horario] : ''); }
  else { pide = `${d.nombre} quiere que le contestes por email`; como = d.email + ' (con «Responder» le llega directamente)'; }
  const botones = d.via === 'whatsapp' ? ['wa', 'tel', 'mail'] : d.via === 'llamada' ? ['tel', 'wa', 'mail'] : ['mail', 'wa', 'tel'];
  const ETIQUETAS = { wa: 'Escribirle por WhatsApp', tel: 'Llamar', mail: 'Contestar por email' };
  const COLORES = { wa: ['#25D366', '#05304A'], tel: ['#05304A', '#FFFFFF'], mail: ['#FFFFFF', '#05304A'] };

  const filas = [['Nombre', d.nombre]];
  if (telVer) filas.push(['Teléfono', telVer]);
  if (d.email) filas.push(['Email', d.email]);
  filas.push(['Le contestas por', mayuscula(VIAS[d.via]) + (d.via === 'llamada' && d.horario ? ', ' + HORARIOS[d.horario] : '')]);
  if (d.zona) filas.push(['Zona', d.zona]);
  if (d.necesidad) filas.push(['Necesita', d.necesidad]);
  if (d.oficio) filas.push(['Oficio', d.oficio]);
  if (d.experiencia) filas.push(['Experiencia', d.experiencia]);

  const tituloDetalle = d.tipo === 'piscina' ? 'La piscina que ha diseñado' : d.tipo === 'reforma' ? 'La reforma que ha calculado' : 'Lo que ha elegido';
  const pie = `Enviado desde aquareformaw.com${d.origen ? ' (' + d.origen + ')' : ''} el ${fecha}. Referencia ${ref}.`;
  const fotosTxt = nFotos ? `${nFotos} ${nFotos === 1 ? 'foto adjunta' : 'fotos adjuntas'}` : '';

  /* Texto (para quien no vea el HTML) */
  const t = [`${tipo.toUpperCase()}${que ? ': ' + que : ''}`, fecha, '', pide.toUpperCase() + ':', como];
  if (enlaces.wa) t.push('WhatsApp: ' + enlaces.wa);
  if (enlaces.tel) t.push('Llamar: ' + enlaces.tel);
  t.push('', ...filas.map(([k, v]) => `${k}: ${v}`));
  if (d.detalle.length) t.push('', tituloDetalle.toUpperCase() + ':', ...d.detalle.map(([k, v]) => `- ${k}: ${v}`));
  if (d.mensaje) t.push('', 'MENSAJE:', d.mensaje);
  if (fotosTxt) t.push('', fotosTxt[0].toUpperCase() + fotosTxt.slice(1) + '.');
  t.push('', '--', pie, 'La web no guarda las solicitudes: solo están en este correo.');

  /* HTML: tablas y estilos en línea, que es lo que entienden Outlook y Hotmail */
  const FUENTE = "font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
  const boton = (k) => enlaces[k]
    ? `<a href="${esc(enlaces[k])}" style="display:inline-block;margin:0 8px 8px 0;padding:12px 18px;border-radius:999px;background:${COLORES[k][0]};color:${COLORES[k][1]};${k === 'mail' ? 'border:2px solid #05304A;padding:10px 16px;' : ''}font-size:15px;font-weight:700;text-decoration:none;${FUENTE}">${ETIQUETAS[k]}</a>`
    : '';
  const fila = ([k, v]) => `<tr><td style="padding:8px 12px 8px 0;border-bottom:1px solid #E3ECEF;color:#3E6275;font-size:14px;vertical-align:top;width:36%;${FUENTE}">${esc(k)}</td>`
    + `<td style="padding:8px 0;border-bottom:1px solid #E3ECEF;color:#05304A;font-size:15px;vertical-align:top;${FUENTE}">${esc(v)}</td></tr>`;
  const tabla = (lista) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${lista.map(fila).join('')}</table>`;
  const seccion = (titulo, dentro) => `<tr><td style="padding:18px 24px 4px;${FUENTE}"><p style="margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#0A6E9E;">${esc(titulo)}</p>${dentro}</td></tr>`;

  const h = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(asunto)}</title></head>
<body style="margin:0;padding:0;background:#EEF5F7;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(pide + ': ' + como)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF5F7;"><tr><td align="center" style="padding:18px 10px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border-radius:16px;overflow:hidden;border-collapse:separate;">
<tr><td style="background:#05304A;padding:16px 24px;color:#FFFFFF;font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;${FUENTE}">Aquareforma · Solicitud desde la web</td></tr>
<tr><td style="padding:22px 24px 4px;${FUENTE}">
<p style="margin:0 0 6px;font-size:13px;color:#3E6275;">${esc(tipo)} · ${esc(fecha)}</p>
<h1 style="margin:0;font-size:22px;line-height:1.25;color:#05304A;">${esc(que ? mayuscula(que) : tipo)}</h1>
</td></tr>
<tr><td style="padding:16px 24px 4px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFF4D1;border-radius:14px;border-collapse:separate;"><tr><td style="padding:16px 18px 10px;${FUENTE}">
<p style="margin:0 0 4px;font-size:17px;font-weight:700;color:#05304A;">${esc(pide)}</p>
<p style="margin:0 0 14px;font-size:15px;color:#3E6275;">${esc(como)}</p>
${botones.map(boton).join('')}
</td></tr></table>
</td></tr>
${seccion('Sus datos', tabla(filas))}
${d.detalle.length ? seccion(tituloDetalle, tabla(d.detalle)) : ''}
${d.mensaje ? seccion('Su mensaje', `<p style="margin:0;padding:14px 16px;border-radius:12px;background:#F6FBFC;font-size:15px;line-height:1.55;color:#05304A;">${esc(d.mensaje).replace(/\n/g, '<br>')}</p>`) : ''}
${fotosTxt ? seccion('Fotos', `<p style="margin:0;font-size:15px;color:#05304A;">${esc(mayuscula(fotosTxt))} a este correo.</p>`) : ''}
<tr><td style="padding:22px 24px 22px;${FUENTE}"><p style="margin:0;padding-top:14px;border-top:1px solid #E3ECEF;font-size:12.5px;line-height:1.5;color:#5B7A8A;">${esc(pie)} La web no guarda las solicitudes: solo están en este correo.</p></td></tr>
</table>
</td></tr></table>
</body></html>`;

  return { asunto, texto: t.join('\n'), html: h };
}
