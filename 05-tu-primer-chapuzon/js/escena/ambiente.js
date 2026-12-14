/* Propuesta 5 · Ambiente de la finca. Ver fuentes y licencias en js/sonidos/CREDITOS.md.
   No se crea el contexto ni se pide audio hasta pulsar el botón. */
import { clamp, suave } from './base.js';

export function crearAmbiente(S) {
  const { doc, html, viaje, camera, U, actual, lienzo } = S;
  const panel = doc.querySelector('[data-ambiente]');
  const Motor = window.AudioContext || window.webkitAudioContext;
  if (!panel || !Motor || location.protocol === 'file:') return;
  const boton = panel.querySelector('button'), volumen = panel.querySelector('input');
  const marco = S.secConfig.querySelector('.config-hueco');
  const promesa = S.textoPortada;
  const capas = new Map(), pendientes = new Map(), golpes = new Set();
  const pistas = ['chapuzon', 'piscina', 'mar', 'jardin', 'noche', 'cascada'];
  let ctx, salida, reloj, apagado, intento, reintento, disponible = false;
  let elegido = false, enEscena = true, saliendo = false, perdido = false;
  let fallo = false, segundoPendiente = false, volumenPrevio = Number(volumen.value) || 36;
  const audible = () => elegido && Number(volumen.value) > 0 && enEscena && !doc.hidden &&
    !saliendo && !perdido && !html.classList.contains('sin-3d');

  // Solape circular de potencia constante. El final ya contiene el principio,
  // por eso la vuelta empieza después de la zona fundida, sin un hueco de silencio.
  function cerrarBucle(audio) {
    const n = Math.min(Math.round(audio.sampleRate * 0.13), Math.floor(audio.length / 4));
    for (let canal = 0; canal < audio.numberOfChannels; canal++) {
      const datos = audio.getChannelData(canal);
      for (let i = 0; i < n; i++) {
        const a = i * Math.PI / (2 * n), j = datos.length - n + i;
        datos[j] = datos[j] * Math.cos(a) + datos[i] * Math.sin(a);
      }
    }
    return n / audio.sampleRate;
  }

  async function cargar(nombre) {
    const control = new AbortController();
    const limite = setTimeout(() => control.abort(), 12000);
    try {
      const url = new URL('../sonidos/' + nombre + '.mp3', import.meta.url);
      const r = await fetch(url, { signal: control.signal });
      if (!r.ok) throw Error(nombre);
      const audio = await ctx.decodeAudioData(await r.arrayBuffer());
      if (nombre === 'chapuzon') {
        capas.set(nombre, { audio });
        return;
      }
      const nivel = ctx.createGain(), paneo = ctx.createStereoPanner?.();
      const aire = ctx.createBiquadFilter();
      aire.type = 'lowpass';
      aire.Q.value = -3;
      aire.frequency.value = 6500;
      nivel.gain.value = 0;
      nivel.connect(aire);
      if (paneo) aire.connect(paneo).connect(salida);
      else aire.connect(salida);
      const nodo = ctx.createBufferSource();
      nodo.loopStart = cerrarBucle(audio);
      nodo.buffer = audio;
      nodo.loop = true;
      nodo.connect(nivel);
      nodo.start(0, nodo.loopStart);
      capas.set(nombre, { nivel, paneo, aire });
      disponible = true;
      mezclar();
    } finally { clearTimeout(limite); }
  }

  // Una descarga por pista, también si se pulsa varias veces. Las que ya suenan
  // siguen haciéndolo mientras se recupera una respuesta lenta o fallida.
  function completar() {
    clearTimeout(reintento);
    if (!audible()) return;
    for (const nombre of pistas) {
      if (capas.has(nombre) || pendientes.has(nombre)) continue;
      const tarea = cargar(nombre).catch(() => {
        // La siguiente pasada reintenta solo los ficheros que falten.
      }).finally(() => {
        pendientes.delete(nombre);
        if (disponible) boton.removeAttribute('aria-busy');
        if (pendientes.size || !audible() || capas.size === pistas.length) return;
        if (intento < 2) {
          reintento = setTimeout(completar, ++intento * 650);
        } else if (!disponible) errorAudio();
      });
      pendientes.set(nombre, tarea);
    }
    if (!disponible) boton.setAttribute('aria-busy', 'true');
  }

  function direccion(x, z) {
    const p = camera.position, d = camera.matrixWorld.elements;
    return clamp(((x - p.x) * d[0] + (z - p.z) * d[2]) / 7, -1, 1) * 0.27;
  }

  // Dos tomas independientes en el mismo MP3. La primera empieza con el
  // contacto, la segunda a 1,4 s del archivo. Nunca se programa el rebote con
  // un temporizador, pues la caída final de la obra se filma a cámara lenta.
  function contacto(x, z, rebote, retraso) {
    const pista = capas.get('chapuzon');
    // Un móvil puede tardar varios fotogramas en dibujar la primera corona.
    // El ataque acompaña a su primera aparición, nunca a una corona ya extinta.
    const vida = (S.chapuzon?.vida ?? 0.46) * (rebote ? 0.6 : 1);
    if (!pista || !audible() || ctx.state !== 'running' || S.RM || S.reloj.congelado ||
        !S.agua.visible || S.faseObra < 7.12 || retraso >= vida || (rebote && !segundoPendiente)) return;
    segundoPendiente = !rebote;
    const c = S.caidaFlot, p = camera.position;
    // Dejar sitio al primer golpe sin elevar su volumen ni cortar la brisa.
    if (!rebote) {
      const piscina = capas.get('piscina');
      if (piscina) piscina.contacto = ctx.currentTime;
    }
    const distancia = Math.hypot(p.x - x, p.y - S.marco.nivelAgua, p.z - z);
    const fuerza = Math.sqrt(clamp(c.velocidad / 7.36, 0.15, 1));
    const cerca = 1 - suave(1.5, 14, distancia);
    const nodo = ctx.createBufferSource(), nivel = ctx.createGain(), paneo = ctx.createStereoPanner?.();
    nodo.buffer = pista.audio;
    nodo.playbackRate.value = rebote ? 1.04 : c.lateral ? (c.vertical ? 1.07 : 1) : 0.88;
    const ataque = 1 - 0.42 * suave(0.10, vida, retraso);
    nivel.gain.value = (rebote ? 0.118 : 0.4) * (0.32 + 0.68 * cerca) * (0.38 + 0.62 * fuerza) * ataque;
    nodo.connect(nivel);
    if (paneo) {
      paneo.pan.value = direccion(x, z);
      nivel.connect(paneo).connect(salida);
    } else nivel.connect(salida);
    const golpe = { nodo, nivel };
    golpes.add(golpe);
    nodo.onended = () => {
      golpes.delete(golpe);
      nodo.disconnect();
      nivel.disconnect();
      paneo?.disconnect();
    };
    nodo.start(0, rebote ? 1.4 : 0, rebote ? 0.92 : 1.32);
  }

  function cancelarCaida(inmediato = false) {
    segundoPendiente = false;
    for (const { nodo, nivel } of golpes) {
      const t = ctx.currentTime;
      if (inmediato) nivel.gain.setValueAtTime(0, t);
      else nivel.gain.setTargetAtTime(0, t, 0.009);
      nodo.stop(t + (inmediato ? 0 : 0.055));
    }
  }

  // Posición, nivel de llenado, altura y luz de la cámara en el modelo.
  function mezclar() {
    if (!disponible || !audible()) return;
    const p = camera.position, m = S.marco;
    if (!Number.isFinite(m?.nivelAgua) || !Number.isFinite(S.faseObra)) return;
    const bordeX = clamp(p.x, m.x0, m.x1), bordeZ = clamp(p.z, m.z0, m.z1);
    const distancia = Math.hypot(p.x - bordeX, p.y - m.nivelAgua, p.z - bordeZ);
    const cerca = 1 - suave(0.15, 10, distancia), agua = suave(6.05, 6.92, S.faseObra);
    const alto = suave(5, 16, p.y), costa = suave(S.Z_BORDE - 2, S.Z_BORDE + 4, p.z);
    const noche = suave(0.13, 0.84, U.uNight.value);
    const ras = 1 - suave(0.2, 1.52, p.y - m.nivelAgua);
    const jardin = (1 - costa) * (1 - ras) * (1 - alto * 0.68);
    const xCaida = m.x1 - 0.59, zRebose = S.Z_BORDE + 0.31;
    const distCaida = Math.hypot(p.x - xCaida, p.y - m.nivelAgua, p.z - m.cz);
    const distBorde = Math.hypot(p.x - bordeX, p.y + 1, p.z - zRebose);
    const salto = S.faseObra >= 7 ? actual.casc : 0;
    const rebose = agua * actual.inf * 0.66;
    const cascada = salto * (0.12 + 0.55 * (1 - suave(0, 12, distCaida))) +
      rebose * (0.12 + 0.54 * (1 - suave(0, 12, distBorde)));
    const ahora = ctx.currentTime;
    function dar(nombre, valor, lado, claridad) {
      const c = capas.get(nombre);
      if (!c) return;
      if (c.contacto !== undefined) {
        const dt = ahora - c.contacto;
        if (dt < 0.85) valor *= 0.64 + 0.36 * suave(0.08, 0.85, dt);
        else c.contacto = undefined;
      }
      // La salpicadura pierde agudos al pasar de la orilla a un plano general.
      const corte = Math.round(2200 + 8500 * clamp(claridad, 0, 1));
      if (c.corte !== corte) {
        c.aire.frequency.setTargetAtTime(corte, ahora, 0.23);
        c.corte = corte;
      }
      if (c.valor !== valor) {
        const ataque = c.contacto !== undefined && valor < c.valor;
        c.nivel.gain.setTargetAtTime(valor, ahora, ataque ? 0.035 : valor === 0 ? 0.11 : 0.32);
        c.valor = valor;
      }
      if (c.lado !== lado) {
        c.paneo?.pan.setTargetAtTime(lado, ahora, 0.24);
        c.lado = lado;
      }
    }
    const ladoCaida = (salto * direccion(xCaida, m.cz) + rebose * direccion(bordeX, zRebose)) / Math.max(0.01, salto + rebose);
    dar('piscina', agua * (0.08 + 0.49 * cerca + 0.26 * ras) * (1 - cascada * 0.50) * (1 - 0.21 * noche),
      direccion(0, m.cz), cerca);
    dar('mar', (0.27 + 0.49 * costa + 0.18 * alto) * (1 - 0.35 * ras) * (0.78 + 0.22 * agua),
      0.17 * camera.matrixWorld.elements[2], 0.13 + 0.58 * costa);
    dar('jardin', (0.12 + 0.44 * jardin) * (1 - noche) * (0.77 + 0.23 * agua), direccion(-6, -9), 0.28 + 0.56 * jardin);
    dar('noche', (0.19 + 0.29 * jardin) * noche, direccion(5, -9), 0.34 + 0.44 * jardin);
    dar('cascada', cascada, ladoCaida, 0.08 + 1.65 * cascada);
  }

  function actualizar() {
    const sonido = elegido && Number(volumen.value) > 0, activo = audible();
    volumen.style.setProperty('--p', volumen.value + '%');
    volumen.setAttribute('aria-valuetext', volumen.value + ' %');
    boton.setAttribute('aria-pressed', String(sonido));
    boton.title = fallo ? 'No se pudo iniciar el sonido. Pulsa para reintentar' :
      sonido ? 'Silenciar ambiente' : 'Activar sonido ambiental';
    boton.setAttribute('aria-label', fallo ? 'Reintentar sonido ambiental' : 'Sonido ambiental');
    boton.querySelector('span').textContent = fallo ? 'Reintentar' : 'Sonido';
    volumen.hidden = !elegido;
    panel.classList.toggle('con-volumen', elegido);
    if (!activo) boton.removeAttribute('aria-busy');
    if (!ctx) return;
    clearTimeout(apagado);
    const t = ctx.currentTime;
    if (activo) {
      // Desbloqueo durante el propio gesto, antes de esperar a la red.
      if (ctx.state !== 'running') ctx.resume().catch(() => { if (audible()) errorAudio(); });
      if (!reloj) {
        intento = 0;
        completar();
        mezclar();
        reloj = setInterval(mezclar, 90);
      }
      salida.gain.setTargetAtTime(0.48 * Number(volumen.value) / 100, t, salida.gain.value < 0.001 ? 0.16 : 0.042);
    } else {
      clearTimeout(reintento);
      clearInterval(reloj);
      reloj = null;
      const inmediato = doc.hidden || saliendo || perdido;
      cancelarCaida(inmediato);
      const parar = () => {
        if (!audible() && ctx.state !== 'closed') ctx.suspend().catch(() => {});
      };
      if (inmediato) {
        salida.gain.setValueAtTime(0, t);
        parar();
      } else {
        salida.gain.setTargetAtTime(0, t, 0.024);
        apagado = setTimeout(parar, 205);
      }
    }
  }
  function errorAudio() {
    elegido = false;
    fallo = true;
    actualizar();
  }
  boton.addEventListener('click', () => {
    if (elegido && Number(volumen.value) > 0) {
      elegido = false;
      actualizar();
      return;
    }
    elegido = true;
    fallo = false;
    if (!Number(volumen.value)) volumen.value = volumenPrevio;
    try {
      if (!ctx) {
        // Misma frecuencia que el material de origen, incluso con una salida
        // a 192 kHz. El modo interactivo minimiza el retardo del chapuzón.
        try { ctx = new Motor({latencyHint:'interactive', sampleRate:32000}); }
        catch { ctx = new Motor({latencyHint:'interactive'}); }
        salida = ctx.createGain();
        salida.gain.value = 0;
        salida.connect(ctx.destination);
      }
      actualizar();
    } catch { errorAudio(); }
  });
  volumen.addEventListener('input', () => {
    if (Number(volumen.value)) volumenPrevio = Number(volumen.value);
    actualizar();
  });
  doc.addEventListener('visibilitychange', actualizar);
  window.addEventListener('pagehide', () => { saliendo = true; actualizar(); });
  window.addEventListener('pageshow', () => { saliendo = false; actualizar(); });
  lienzo.addEventListener('webglcontextlost', () => { perdido = true; actualizar(); });
  lienzo.addEventListener('webglcontextrestored', () => { perdido = false; actualizar(); });
  doc.addEventListener('aqf:3d-respaldo', actualizar);
  window.addEventListener('online', () => { intento = 0; completar(); });

  // La botonera siempre queda en el espacio de la imagen. Se aparta de
  // la hoja del configurador al abrirse en vertical y de la barra de contacto.
  let pedido=false;
  function situar() {
    pedido=false;
    // En movimiento reducido la obra es una lista de texto sin escena.
    const fin=(S.RM ? S.secConfig : viaje).getBoundingClientRect().bottom;
    const dentro=fin>Math.min(260,innerHeight*0.4);
    if (enEscena!==dentro) { enEscena=dentro; actualizar(); }
    panel.hidden=!dentro;
    if (!dentro) return;
    const movil=innerWidth<900;
    const hueco=marco.getBoundingClientRect();
    const arranque=movil && hueco.top<innerHeight*0.62 && hueco.bottom>162;
    const margen=movil?68:12;
    const abajo=Math.max(margen,innerHeight-fin+12,arranque?innerHeight-hueco.bottom+10:0);
    const sobreTexto=!arranque && promesa.getBoundingClientRect().bottom>innerHeight-abajo-51;
    // Con poca altura, dejar libres el texto y las dos llamadas a la acción.
    // En un teléfono estrecho el control acompaña al título mientras se desplaza.
    panel.classList.toggle('junto-rotulo',sobreTexto && !movil);
    panel.classList.toggle('junto-titulo',sobreTexto && movil && innerWidth<640);
    const derecha=sobreTexto && movil && innerWidth>=640;
    panel.classList.toggle('sobre-rotulo',derecha);
    panel.style.setProperty('--posicion-sonido',Math.round(abajo+(derecha?49:0))+'px');
  }
  function pedir() { if (!pedido) { pedido=true; requestAnimationFrame(situar); } }
  window.addEventListener('scroll',pedir,{passive:true});
  window.addEventListener('resize',pedir);
  doc.addEventListener('aqf:3d-listo',pedir);
  if (window.ResizeObserver) {
    const medida=new ResizeObserver(pedir);
    medida.observe(marco);
    medida.observe(promesa);
  }
  situar();
  actualizar();
  return { contacto, cancelarCaida };
}
