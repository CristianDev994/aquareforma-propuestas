/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · rendimiento.js
   Calidad por medición, la misma en todos los navegadores.
   Antes el nivel salía del nombre de la GPU, los núcleos y la memoria del equipo, y Brave los falsea contra
   las huellas digitales (los núcleos son un número al azar: de 4 a 10 en un PC de 12; y puede ocultar la GPU): una
   gráfica integrada pasaba por una GPU de escritorio y la portada iba a tirones mientras el gobernador recortaba
   poco a poco. (El WebGL por software, la aceleración gráfica apagada, ya ni carga la escena: main.js.) Ahora:
   1. Calibración tras el póster, antes del primer fotograma visible: se mide lo que cuesta de verdad cada
      fotograma (CPU y GPU en serie: leer 1 píxel obliga a esperar a la GPU) y se busca por bisección el primer
      escalón de la escalera de recortes que cabe en el presupuesto (60 fps en escritorio, 40 en el móvil).
      Si ni con todo recortado baja de 4 veces el presupuesto (menos de 15 fps en escritorio y de 10 en el
      móvil: WebGL por software, una GPU muy justa), la página se queda en su versión sin 3D (el póster).
   2. Gobernador con la misma escalera, siempre midiendo: si el p90 de los intervalos pasa del presupuesto, se mide
      lo que cuesta pintar y solo se recorta si no cabe (a 240 Hz un refresco perdido ya pasaba del límite, y los
      parones ajenos también: falsas alarmas); y solo sube si unos fotogramas medidos dejan holgura de verdad (con
      vsync, la duración del fotograma no la enseña).
   Escalera: AO → reflejos → bloom → SMAA → ondas → sombras (3072 → 1536) → resolución × 0,8 → × 0,66 → × 0,5.
   Sin calibración con la calidad forzada (?calidad=, ?nivel=), el reloj congelado (?t=, ?congelar) o ?poster
   (capturas deterministas). ?rendimiento: un cuadro con nivel, escalón, resolución, fps y la calibración;
   window.AQF3D.rendimiento() devuelve lo mismo (tools/medir-p5.js).
   ========================================================================== */
import * as THREE from 'three';
import * as N from 'aqf3d';

const PASOS_DPR = ['dpr', 'dpr2', 'dpr3'], ESCALA_DPR = [1, 0.8, 0.66, 0.5];
const redondo = (x) => Math.round(x * 10) / 10;
function estimar(m) {
  // la media, sin la peor si es un parón ajeno (recolector, compositor): en el móvil el reflejo va un fotograma
  // sí y otro no, y la media recoge los dos
  const s = m.slice().sort((a, b) => a - b);
  if (s.length >= 3 && s[s.length - 1] > 1.6 * s[s.length >> 1]) s.pop();
  return s.reduce((a, b) => a + b, 0) / s.length;
}

export function crearRendimiento(S) {
  const { renderer } = S;
  const q = new URLSearchParams(location.search);
  const forzado = q.has('calidad') || q.has('nivel');
  const movil = !!S.calidad.movil;
  const pedido = N.depurar ? parseFloat(q.get('presupuesto')) : NaN;   // ?debug&presupuesto=ms: probar sin GPU
  const presupuestoMs = pedido > 0 ? pedido : movil ? 1000 / 40 : 1000 / 60;
  const OBJETIVO = presupuestoMs * 1.1;   // coste en serie que cabe (en marcha, CPU y GPU se solapan algo)
  const RESPALDO = presupuestoMs * 4;     // con todo recortado y aún así: sin 3D
  const HOLGURA = presupuestoMs * 0.6;    // para reponer un escalón
  const TOPE_MS = (N.depurar && parseFloat(q.get('tope'))) || 6000;   // de fotogramas medidos en la calibración (?debug&tope=ms)

  /* --------------------------------------------------------------- escalera */
  const E = [];
  if (S.post && S.post.n8ao) E.push('ao');
  E.push('reflejo');   // el reflejo plano, el espejo de la casa y el detalle de la brisa
  if (S.post && S.post.bloom) E.push('bloom');
  if (S.post && S.post.smaa) E.push('smaa');
  E.push('ondas');     // cáusticas por malla y analíticas
  if (S.fijarTamSombra && S.tamSombraBase > 1536) E.push('sombras');
  E.push(...PASOS_DPR);
  let indice = 0;
  function aplicar(k) {
    indice = Math.max(0, Math.min(E.length, k));
    const corta = (n) => { const i = E.indexOf(n); return i >= 0 && i < indice; };
    S.aoGob = !corta('ao');            // bucle.js funde AO, reflejo y cáusticas en 0,7 s (en la calibración, de golpe)
    S.reflejoGob = !corta('reflejo');
    S.ondasGob = !corta('ondas');
    if (S.post) { S.post.activar('bloom', !corta('bloom')); S.post.activar('smaa', !corta('smaa')); }
    if (E.includes('sombras')) S.fijarTamSombra(corta('sombras') ? S.tamSombraBase / 2 : S.tamSombraBase);
    const f = ESCALA_DPR[PASOS_DPR.filter(corta).length];
    if (f !== (S.escalaDpr || 1)) { S.escalaDpr = f; S.redimensionar(); }
    S.sucio = true;
  }

  /* --------------------------------------------- medir: CPU y GPU en serie */
  // Leer un píxel de un destino de 1 × 1 obliga a terminar todo lo pedido antes a la GPU (en Chrome, Firefox y
  // Safari, con cualquier capa: D3D11, Metal, Vulkan, OpenGL). Sin extensiones de tiempos (que los navegadores
  // quitan contra las huellas): solo performance.now() alrededor del fotograma.
  const rt = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const px = new Uint8Array(4);
  let rtListo = false;
  function esperarGPU() {
    try {
      if (!rtListo) { const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.clear(true, false, false); renderer.setRenderTarget(prev); rtListo = true; }
      renderer.readRenderTargetPixels(rt, 0, 0, 1, 1, px);
    } catch (e) { /* contexto perdido */ }
  }

  /* ------------------------------------------------------------ calibración */
  // Bisección entre «malo» (el escalón más alto que no cabe; -1: ninguno) y «bueno» (el más bajo que cabe). El
  // primer salto, por la razón entre lo medido y el objetivo. Cada medida: un fotograma que no cuenta (estrena
  // destinos, sombras o programas) y tres que sí (uno, si ya pasa de 4 veces el presupuesto).
  const cal = {
    activa: !forzado && !N.congelado && !q.has('poster'),
    primero: true, inicio: true, descartar: 1, final: false, motivoFinal: null, gastado: 0, tf: 0, muestras: [],
    malo: -1, bueno: Infinity, medidas: [], ms: null, t0: 0, minimo: Infinity,
    motivo: forzado ? 'calidad forzada' : N.congelado ? 'reloj congelado' : q.has('poster') ? 'póster' : null
  };
  const t0 = performance.now();
  function saltoPorRazon(r) {
    if (r <= 1.25) return 1;
    if (r <= 1.6) return 2;
    if (r <= 2.5) return 3;
    if (r <= 4) return Math.ceil(E.length * 0.6);
    return E.length;
  }
  // final: un último fotograma con el escalón elegido (sin medir) antes de enseñar la escena
  function ir(k, final = false, motivo = null) {
    if (k !== indice) { aplicar(k); cal.minimo = Infinity; }
    cal.descartar = final ? 0 : 1;
    cal.final = final; cal.motivoFinal = motivo;
    return 'sigue';
  }
  function cerrar(motivo) {
    cal.activa = false;
    cal.motivo = motivo;
    cal.ms = Math.round(performance.now() - cal.t0);
    gob.recortes = indice;
    gob.ignorar(1500);
    if (N.depurar) console.info('[P5] calibración:', motivo, 'escalón', indice, '/', E.length, JSON.stringify(cal.medidas));
    return motivo === 'lento' ? 'respaldo' : 'listo';
  }
  // sin tiempo para más (solo en equipos lentísimos): el primero que cupo; si ninguno, sin 3D o el último escalón
  function porTope() {
    if (cal.bueno <= E.length) return indice === cal.bueno ? cerrar('tope') : ir(cal.bueno, true, 'tope');
    // sin ninguna medida limpia (todos los fotogramas compilaban algo), el más rápido de este escalón
    const ultima = cal.medidas[cal.medidas.length - 1], ref = ultima ? ultima.ms : cal.minimo;
    if (!(ref <= RESPALDO)) return cerrar('lento');
    return indice === E.length ? cerrar('tope') : ir(E.length, true, 'tope');
  }
  function pasoCalibracion(ms, programasNuevos) {
    cal.gastado += ms;
    cal.minimo = Math.min(cal.minimo, ms);
    if (N.depurar) console.info('[P5] calibración: escalón', indice, ms.toFixed(1), 'ms', programasNuevos ? '(programas nuevos)' : '', cal.descartar || programasNuevos ? '(no cuenta)' : '');
    const agotado = cal.gastado > TOPE_MS;
    if (cal.final) return !programasNuevos || agotado ? cerrar(cal.motivoFinal) : 'sigue';
    if (cal.descartar > 0 || programasNuevos) {
      if (cal.descartar > 0) cal.descartar--;
      // el primer fotograma de todos ya dice bastante si es lentísimo (WebGL por software): al último escalón
      const muyLento = cal.inicio && ms > presupuestoMs * 25 && indice < E.length;
      cal.inicio = false;
      if (muyLento) return ir(E.length);
      return agotado ? porTope() : 'sigue';
    }
    cal.muestras.push(ms);
    if (cal.muestras.length < 3 && ms <= presupuestoMs * 4 && !agotado) return 'sigue';
    const coste = estimar(cal.muestras);
    cal.muestras = [];
    cal.medidas.push({ escalon: indice, ms: redondo(coste) });
    let siguiente;
    if (coste <= OBJETIVO) {
      cal.bueno = Math.min(cal.bueno, indice);
      if (cal.bueno === 0 || cal.bueno === cal.malo + 1) return cerrar('medido');
      siguiente = Math.floor((cal.malo + cal.bueno) / 2);
    } else {
      cal.malo = Math.max(cal.malo, indice);
      // el último escalón tampoco cabe: sin 3D si va lentísimo; si no, se queda en él
      if (indice >= E.length) return cerrar(coste > RESPALDO ? 'lento' : 'al límite');
      if (cal.bueno <= E.length) {
        if (cal.bueno === cal.malo + 1) return ir(cal.bueno, true, 'medido');
        siguiente = Math.floor((cal.malo + cal.bueno) / 2);
      } else siguiente = Math.min(E.length, indice + saltoPorRazon(coste / OBJETIVO));
    }
    return agotado ? porTope() : ir(siguiente);
  }

  /* ------------------------------------ sondeo antes de recortar o reponer un escalón */
  // para: 'bajar' (el p90 pasó del presupuesto) o 'subir' (15 s holgados); falsas: falsas alarmas seguidas
  const sondeo = { pedido: false, para: null, tf: 0, medidas: [], historial: [], falsas: 0, castigoAntes: 1 };
  const falsas = [];

  /* --------------------------------------------------------------- gobernador */
  const cambios = [];
  const gob = S.gobernador = new N.Gobernador({
    escalones: E, presupuestoMs, subirTrasMs: 15000, ventanaMs: 1500, enfriamientoMs: 1500,
    alCambiar: ({ nombre, recortado, recortes, p90 }) => {
      aplicar(recortes);
      cambios.push({ s: redondo((performance.now() - t0) / 1000), escalon: recortes, [recortado ? 'recorta' : 'repone']: nombre, p90: redondo(p90) });
      if (cambios.length > 20) cambios.shift();
      if (N.depurar) console.info('[P5] gobernador:', nombre, recortado ? 'recortado' : 'repuesto', 'p90', p90.toFixed(1), 'ms');
    }
  });
  const bajarUno = gob.bajar.bind(gob), subirUno = gob.subir.bind(gob);
  // Bajar tampoco es a ciegas: antes de recortar se mide en serie lo que cuesta pintar (tres fotogramas, sin el peor
  // si es un parón). El p90 de los intervalos no basta: con pantallas de 120-240 Hz un solo refresco perdido ya pasa
  // del límite (a 240 Hz, tras el fotograma de 16,7 ms el siguiente posible dura 20,8 ms > 20), y un parón ajeno (una
  // carga, otra pestaña, el recolector) sube el p90 sin que pintar cueste más. Así, el 14 de diciembre, la escena
  // quitaba AO, reflejos y bloom en una RX 9060 XT que pinta en 7-10 ms, y cada recorte recompilaba programas: más
  // parones. Se recorta si el coste no cabe: uno, dos o tres escalones según lo que falte (ronda 3: de uno en uno
  // tardaba 22 s en llegar a su sitio en una integrada a 20 fps).
  gob.bajar = function (ahora) {
    if (sondeo.pedido && sondeo.para === 'bajar') return false;
    sondeo.pedido = true; sondeo.para = 'bajar';   // (si había un sondeo para subir, la misma medida decide bajar)
    // registrar() ya dobló el castigo si se acababa de subir: se deshace si resulta una falsa alarma
    sondeo.castigoAntes = ahora - this._subio < 15000 ? Math.max(1, this._castigo / 2) : this._castigo;
    return false;
  };
  // subir tampoco: el gobernador pide un sondeo y solo se repone el escalón si deja un 40 % de holgura; si no, se
  // vuelve a esperar. Así no se enciende y se apaga el AO cada pocos segundos en un equipo justo.
  gob.subir = function () {
    if (this.recortes > 0 && !sondeo.pedido) { sondeo.pedido = true; sondeo.para = 'subir'; }
    return false;
  };
  function alSondear(ms, ahora) {
    const para = sondeo.para; sondeo.para = null;
    sondeo.historial.push({ s: redondo((ahora - t0) / 1000), escalon: indice, ms: redondo(ms), para });
    if (sondeo.historial.length > 10) sondeo.historial.shift();
    if (para === 'bajar') {
      if (ms > OBJETIVO) {
        sondeo.falsas = 0;
        const r = ms / OBJETIVO;
        let n = r > 2 ? 3 : r > 1.4 ? 2 : 1;
        while (n-- > 0 && bajarUno(ahora)) { /* uno a uno, cada uno con su aviso */ }
      } else {
        // falsa alarma: el fotograma cabe y lo lento era otra cosa. La calidad no se toca y se deja de mirar un rato,
        // el doble cada vez que se repite seguida (2, 4, 8… hasta 30 s)
        sondeo.falsas++;
        gob._castigo = sondeo.castigoAntes;
        gob.ignorar(Math.min(30000, 1000 * 2 ** sondeo.falsas), ahora);
        falsas.push({ s: redondo((ahora - t0) / 1000), p90: redondo(gob.p90), ms: redondo(ms) });
        if (falsas.length > 10) falsas.shift();
        if (N.depurar) console.info('[P5] gobernador: falsa alarma, p90', gob.p90.toFixed(1), 'ms y el fotograma cuesta', ms.toFixed(1), 'ms');
      }
      return;
    }
    if (gob.recortes > 0 && ms <= HOLGURA) { if (subirUno(ahora)) gob._subio = ahora; }
    else gob._bien = ahora;
  }

  /* ------------------------------------------------- fps (cuadro y resumen) */
  const intervalos = new Float32Array(120);
  let nInt = 0, iInt = 0, tope = 60;
  function fotograma(dtMs, topeFps) {
    tope = topeFps;
    if (topeFps < 60 || !(dtMs > 0) || dtMs > 1000) return;
    intervalos[iInt] = dtMs; iInt = (iInt + 1) % intervalos.length; nInt = Math.min(nInt + 1, intervalos.length);
  }
  function fps() {
    if (!nInt) return null;
    const s = Array.from(intervalos.subarray(0, nInt)).sort((a, b) => a - b);
    return { fps: redondo(1000 / s[s.length >> 1]), p90ms: redondo(s[Math.floor(s.length * 0.9)]) };
  }

  /* ---------------------------------------------------------- para el bucle */
  // al empezar el fotograma: true si se mide (calibración o sondeo)
  function empezar() {
    if (cal.activa) {
      if (cal.primero) { esperarGPU(); cal.primero = false; cal.t0 = performance.now(); }
      cal.tf = performance.now();
      return true;
    }
    if (sondeo.pedido) {
      if (!sondeo.medidas.length) esperarGPU();
      sondeo.tf = performance.now();
      return true;
    }
    return false;
  }
  // al acabarlo: 'sigue' (otro fotograma de calibración, aún sin enseñar), 'respaldo' (sin 3D), o 'listo'/null
  function terminar(programasNuevos) {
    esperarGPU();
    const ahora = performance.now();
    if (cal.activa) return pasoCalibracion(ahora - cal.tf, programasNuevos);
    if (!programasNuevos) sondeo.medidas.push(ahora - sondeo.tf);
    if (sondeo.medidas.length >= (sondeo.para === 'bajar' ? 3 : 2)) {
      const m = estimar(sondeo.medidas);
      sondeo.medidas = []; sondeo.pedido = false;
      alSondear(m, ahora);
    }
    return null;
  }
  function resumen() {
    const l = renderer.domElement;
    return {
      nivel: S.nivel, gpu: S.calidad.renderer, motivos: S.calidad.motivos, movil,
      presupuestoMs: redondo(presupuestoMs), escalon: indice, de: E.length, recortes: E.slice(0, indice), escalera: E,
      dpr: +(S.dpr || 1).toFixed(3), lienzo: [l.width, l.height],
      calibracion: { estado: cal.activa ? 'midiendo' : cal.motivo || 'sin hacer', ms: cal.ms ?? null, medidas: cal.medidas },
      ...(fps() || {}), tope, sondeos: sondeo.historial, falsasAlarmas: falsas, cambios
    };
  }
  S.rend = {
    empezar, terminar, fotograma, resumen, aplicar,
    get calibrando() { return cal.activa; },
    get escalon() { return indice; },
    liberar() { rt.dispose(); gob.liberar(); }
  };
  if (window.AQF3D) window.AQF3D.rendimiento = resumen;
  if (!cal.activa) gob.recortes = indice;
  if (q.has('rendimiento')) crearCuadro(S, resumen);
  return S.rend;
}

/* ?rendimiento: un cuadro fijo, sin foco ni lectores de pantalla, que se rehace dos veces por segundo */
function crearCuadro(S, resumen) {
  const c = document.createElement('div');
  c.setAttribute('aria-hidden', 'true');
  c.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:2147483647;max-width:calc(100vw - 16px);padding:6px 8px;' +
    'border-radius:6px;background:rgba(0,0,0,.78);color:#fff;font:11px/1.4 ui-monospace,Menlo,Consolas,monospace;' +
    'white-space:pre-wrap;pointer-events:none';
  document.body.appendChild(c);
  const pintar = () => {
    const r = resumen(), h = document.documentElement;
    const estado = h.classList.contains('sin-3d') ? 'SIN 3D (' + (r.calibracion.estado || '') + ')' : r.calibracion.estado;
    c.textContent = [
      `nivel ${r.nivel}${r.movil ? ' móvil' : ''} · GPU «${r.gpu || '?'}»`,
      `escalón ${r.escalon}/${r.de}${r.recortes.length ? ' (sin ' + r.recortes.join(', ') + ')' : ''}`,
      `DPR ${r.dpr} · lienzo ${r.lienzo.join('×')} · presupuesto ${r.presupuestoMs} ms`,
      `fps ${r.fps ?? '–'} · p90 ${r.p90ms ?? '–'} ms${r.tope < 60 ? ' · en reposo (tope ' + r.tope + ')' : ''}`,
      `calibración: ${estado}${r.calibracion.ms !== null ? ' en ' + r.calibracion.ms + ' ms' : ''}`,
      r.calibracion.medidas.map((m) => `${m.escalon}:${m.ms}`).join(' ') || '',
      r.sondeos.length ? 'sondeos ' + r.sondeos.slice(-3).map((m) => `${m.escalon}:${m.ms}`).join(' ') : '',
      r.falsasAlarmas.length ? `falsas alarmas ${r.falsasAlarmas.length} (la última: p90 ${r.falsasAlarmas[r.falsasAlarmas.length - 1].p90} ms, cuesta ${r.falsasAlarmas[r.falsasAlarmas.length - 1].ms} ms)` : '',
      r.cambios.length ? 'cambios ' + r.cambios.slice(-3).map((m) => `${m.s}s→${m.escalon}`).join(' ') : ''
    ].filter(Boolean).join('\n');
  };
  pintar();
  setInterval(pintar, 500);
}
