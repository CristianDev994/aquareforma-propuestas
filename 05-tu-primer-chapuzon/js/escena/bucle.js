/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · bucle.js
   Scroll y modos (portada, configurador, obra), hora del día, colores, luces de noche y bucle de
   pintado con reloj de tiempo real (sin cámara lenta en equipos lentos), gobernador y pausa fuera de
   pantalla o con la pestaña oculta. Con movimiento reducido o el reloj congelado (?t=, ?congelar),
   todo salta a su sitio y solo se pinta cuando algo cambia.
   ========================================================================== */
import * as THREE from 'three';
import * as N from 'aqf3d';
import { U_FAROLES, clamp, easeInOut, lerp, suave } from './base.js';
import { HORAS } from './cielo.js';
import { crearAmbiente } from './ambiente.js';

export function crearBucle(S) {
  const { U, actual, objetivo, colGres, colGresObj, camera, disponer, doc, esMovil, escenario, html, hueco, lanzarFlotador,
    listaFases, matAgua, matVaso, mqRM, panelCfg, portada, renderer, secConfig, secObra, tarjetas, textoPortada, velo, viaje,
    vistasCfg, luzPiscina, lucesJardin, mat } = S;
  const reloj = S.reloj = new N.Reloj({ tFijo: 5 });
  S.ambiente = crearAmbiente(S);

  /* --------------------------------------------------------- colores y luces de noche */
  /* Colores del gresite. Al cambiarlo en el configurador, las teselas cambian una a una en una ola que
     recorre el vaso de la zona de pie a la honda (base.js, GLSL_GRESITE); el tinte del agua y el color del
     fondo se funden. Con movimiento reducido, de golpe. */
  const TESELAS = ['a', 'b', 'c', 'junta'], OLA_G = 1.4;
  function aplicarColoresGres(k, t) {
    const u = matVaso.userData.u;
    const cambia = TESELAS.some(function (c) { return !colGres[c].equals(colGresObj[c]); });
    if (cambia) {
      if (S.RM || reloj.congelado) u.uOlaG.value.w = 0;
      else {
        // la paleta que se ve pasa a ser la «anterior» y la nueva entra por la ola
        u.uTA0.value.copy(colGres.a); u.uTB0.value.copy(colGres.b); u.uTC0.value.copy(colGres.c); u.uJunta0.value.copy(colGres.junta);
        u.uOlaG.value.set(t, S.marco.x0, S.marco.L, 1);
      }
      TESELAS.forEach(function (c) { colGres[c].copy(colGresObj[c]); });
    }
    // (con movimiento reducido config.js ya ha copiado la paleta: aquí solo se pasa a los uniformes)
    u.uTA.value.copy(colGres.a); u.uTB.value.copy(colGres.b); u.uTC.value.copy(colGres.c); u.uJunta.value.copy(colGres.junta);
    if (u.uOlaG.value.w > 0.5 && t - u.uOlaG.value.x > OLA_G) u.uOlaG.value.w = 0;
    ['agua', 'fondo'].forEach(function (c) {
      const a = colGres[c], b = colGresObj[c];
      // al llegar (menos de medio nivel de 8 bits), en su sitio: así «animando» se apaga y la escena puede dormir
      if (Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < 0.002) a.copy(b); else a.lerp(b, k);
    });
    u.uFondo.value.copy(colGres.fondo);
    matAgua.uniforms.uTinte.value.copy(colGres.agua);
  }
  /* Luces de noche. Los cuatro LED del vaso se encienden uno tras otro, en corro (cerca y fondo del lado del
     solárium, luego fondo y cerca del otro), con un pequeño destello al prender; cada uno lleva su foco de
     cáusticas (luces.js) sobre la sombrilla, el pretil o la palmera. Los faroles del jardín, con la noche.
     Con movimiento reducido o el reloj congelado, todo a la vez. */
  const ORDEN_LED = [0, 2, 3, 1], PASO_LED = 0.34;
  let esNoche = false, ledEncendido = false, tLed = -100;
  function aplicarLucesNoche(t, inst) {
    // ya al empezar la hora azul (ronda 3: antes, a noche 0,16-0,48, la piscina pasaba por un gris)
    const n = U.uNight.value;
    // Si se vuelve a las fases de obra, el rebote del agua desaparece con el llenado.
    const fuerza = actual.led * suave(0.04, 0.3, n) * suave(6.6, 6.92, S.faseObra);
    // Si se activa el movimiento reducido en plena secuencia, completar los cuatro antes de parar el reloj.
    if (fuerza > 0.01 && (!ledEncendido || inst)) { ledEncendido = true; tLed = inst ? -100 : t; }
    else if (fuerza <= 0.01) ledEncendido = false;
    if (S.ledFijo != null && ledEncendido) tLed = t - S.ledFijo;   // capturas: encendido de hace S.ledFijo s
    const on = U.uLedOn.value;
    let suma = 0;
    for (let k = 0; k < 4; k++) {
      const ti = tLed + k * PASO_LED, dt = t - ti - 0.18;
      const e = tLed < -50 ? 1 : suave(ti, ti + 0.18, t) * (1 + 0.11 * Math.exp(-dt * dt / 0.011));
      on.setComponent(ORDEN_LED[k], fuerza * e);
      suma += fuerza * e;
    }
    const led = suma / 4;
    U.uLed.value = led;
    luzPiscina.intensity = led * (S.focosLed ? 2.45 : 3.2);
    if (S.focosLed) S.focosLed.encender(S.agua.visible);
    const farol = suave(0.25, 0.9, n);
    mat.faroLuz.emissiveIntensity = farol * 3.0;
    // ronda 3: por debajo del vaso (la piscina manda), charcos pequeños
    lucesJardin.forEach(function (l) { l.intensity = farol * 2.3; });
    U_FAROLES.uFaroles.value.forEach(function (f, i) { f.w = i < 2 ? (S.faroles[0].visible ? farol * 2.3 : 0) : farol * 3.6; });   // faroles sin PointLight y ventanales
    if ((n > 0.5) !== esNoche) { esNoche = n > 0.5; html.classList.toggle('es-noche', esNoche); }
  }

  /* Sol del time-lapse de la obra (azimut y altura en grados) según la fase: un día comprimido, de la mañana
     (sol por la derecha, desde tierra) al mediodía sobre el mar y al final de la tarde, con el agua ya dentro.
     El día acaba con el sol a 14° y de lado respecto a la cámara del chapuzón (que mira hacia unos 340°): luz
     lateral y cálida, agua turquesa, el flotador encendido y sombras largas. Antes acababa en la hora dorada a
     contraluz (7°, rumbo 8°) y el cierre salía lavado: agua casi blanca, sierras planas y el flotador caqui. */
  const AZ_TARDE = HORAS.tarde.azimut, EL_TARDE = HORAS.tarde.fisico.elev;
  const SOL_OBRA = [[0, 210, 13], [1.4, 182, 34], [3.0, 140, 60], [4.6, 104, 48], [5.9, 74, 28], [6.9, 56, 14]];
  const solDia = { az: AZ_TARDE, el: EL_TARDE };
  function solObra(P) {
    const K = SOL_OBRA, n = K.length;
    if (P <= K[0][0]) { solDia.az = K[0][1]; solDia.el = K[0][2]; return solDia; }
    if (P >= K[n - 1][0]) { solDia.az = K[n - 1][1]; solDia.el = K[n - 1][2]; return solDia; }
    let i = 0;
    while (P > K[i + 1][0]) i++;
    const u = (P - K[i][0]) / (K[i + 1][0] - K[i][0]), e = u * u * (3 - 2 * u);
    // azimut lineal (velocidad constante en el cielo) y altura suavizada en cada tramo
    solDia.az = lerp(K[i][1], K[i + 1][1], u); solDia.el = lerp(K[i][2], K[i + 1][2], lerp(u, e, 0.6));
    return solDia;
  }

  /* ------------------------------------------------- scroll y modos */
  S.enConfig = false; S.faseObra = 8; let modoObra = false, faseActiva = -1;
  function leerScroll() {
    const vh = window.innerHeight;
    const rc = secConfig.getBoundingClientRect();
    const tCfg = clamp(1 - rc.top / (vh * 0.85), 0, 1);
    const re = escenario.getBoundingClientRect();
    hueco.H = re.height || vh; hueco.W = re.width || window.innerWidth;
    const rp = panelCfg && panelCfg.getBoundingClientRect();
    if (rp && rp.height) { hueco.panelTop = rp.top - re.top; hueco.panelLeft = rp.left - re.left; hueco.panelBottom = rp.bottom - re.top; }
    else { hueco.panelTop = hueco.H; hueco.panelLeft = hueco.W; hueco.panelBottom = hueco.H; }
    // la tarjeta de título de la obra (con su caja, unos 32 px por encima del h2): en móvil, la piscina se encuadra
    // entre el borde de abajo de la hoja y ella cuando la hoja se va (camara.js)
    hueco.introTop = S.introObra ? S.introObra.getBoundingClientRect().top - re.top - 32 : hueco.H;
    if (vistasCfg) { const rv = vistasCfg.getBoundingClientRect(); hueco.vistasBottom = rv.height ? rv.bottom - re.top : 0; }
    if (portada && textoPortada) hueco.textoBottom = textoPortada.getBoundingClientRect().bottom - portada.getBoundingClientRect().top;
    if (S.sondaLibre) hueco.libre = S.sondaLibre.getBoundingClientRect().height;
    const res = { tCfg: tCfg, obra: false, P: 8, velo: 0, u: -1, reb: 1, tIntro: 0 };
    if (!S.RM) {
      const ro = secObra.getBoundingClientRect(), rl = listaFases.getBoundingClientRect();
      const tIntro = res.tIntro = clamp(1 - ro.top / vh, 0, 1);
      const slot = Math.max(rl.height / 8, 1);
      const u = (vh * umbralFase() - rl.top) / slot;
      res.u = u;
      // La obra empieza cuando el panel del configurador ha salido de la pantalla (su borde de abajo pasa por la
      // franja de la cabecera): mientras se ve el panel, con su precio y «Pedir presupuesto», la escena enseña el
      // diseño elegido, y de noche si lleva LED. Antes empezaba con el panel aún a la vista (tIntro > 0,1).
      // Rebobinado (en vez del velo de la v1): de ahí hasta que la primera fase llega a su umbral, la piscina
      // terminada se deshace hacia atrás, de la fase 8 a la 0, mientras la cámara sube a ver el jardín.
      if (rp && rp.height) {
        const y0 = vh * 0.12, fin = vh * umbralFase() - 0.25 * slot;   // rl.top al acabar el rebobinado
        const recorrido = Math.max(y0 - (fin - (rl.top - rp.bottom)), vh * 0.3);
        res.obra = rp.bottom < y0;
        if (res.obra) res.reb = u >= 0 ? 1 : clamp((y0 - rp.bottom) / recorrido, 0, 1);
      } else {
        res.obra = tIntro > 0.6;
        if (res.obra) res.reb = u >= 0 ? 1 : clamp((tIntro - 0.6) / 0.38, 0, 1);
      }
      if (res.obra) res.P = u >= 0 ? clamp(u, 0, 8) : 8 * (1 - suave(0.3, 0.8, res.reb));
    }
    return res;
  }
  /* En móvil la tarjeta va abajo, pegada encima de la barra de contacto. La fase cambia cuando su
     tarjeta ya ha subido a su sitio: así nunca se enciende escondida tras las barras fijas. */
  function umbralFase() {
    const vh = window.innerHeight;
    return esMovil() ? clamp((vh - tarjetaAbajo - tarjetaAlto - 10) / vh, 0.25, 0.86) : 0.5;
  }
  /* Scroll que deja la obra en la fase P (para ?fase=): la inversa de leerScroll */
  S.scrollDeFase = function (P) {
    const vh = window.innerHeight, rl = listaFases.getBoundingClientRect();
    const slot = Math.max(rl.height / 8, 1), arriba = rl.top + window.scrollY;
    return Math.max(0, arriba - (vh * umbralFase() - clamp(P, 0, 8) * slot));
  };

  const ENTRADA_S = 3.0;   // s de la grúa de entrada
  let esperaGrua = 0;      // s que la grúa espera quieta tras el revelado (el fundido del póster)
  /* ------------------------------------------------------- bucle */
  let lento = 0;   // segundos de escena que se ha comido la cámara lenta del chapuzón
  let veloVisto = null;
  let activo = true, raf = 0, tiempo = reloj.t, primerFrame = true, revelado = false, listoSenalado = false, olasPreparadas = false;
  // respaldo de los 9 s antes del primer fotograma (motivo «tiempo»: main.js ya puso sin-3d) o de la calibración
  // («lento», rendimiento.js: ni con todo recortado llega): fuera el lienzo y el contexto WebGL, la página sigue
  // sin 3D (el póster) como si no hubiera WebGL
  let apagada = false;
  function apagar(motivo = 'tiempo') {
    if (apagada) return; apagada = true;   // una sola vez: perder un contexto ya perdido avisa en consola
    activo = false; if (raf) cancelAnimationFrame(raf); raf = 0;
    window.removeEventListener('resize', redimensionar);
    const resumen = S.rend ? S.rend.resumen() : undefined;
    try {
      if (S.rend) S.rend.liberar(); S.renderer.dispose();
      const gl = S.renderer.getContext(); if (gl && !gl.isContextLost()) S.renderer.forceContextLoss();
    } catch (e) { /* ya perdido */ }
    const l = S.renderer && S.renderer.domElement; if (l && l.parentNode) l.parentNode.removeChild(l);
    if (motivo !== 'tiempo') { html.classList.add('sin-3d'); doc.dispatchEvent(new Event('aqf:3d-respaldo')); }
    N.senalarListo('p5', { respaldo: true, motivo, rendimiento: resumen });
  }
  // ?poster (capturas del póster): el encuadre de arranque de la entrada y sin flotador, que entra lanzado
  if (new URLSearchParams(location.search).has('poster')) { S.conPoster = true; S.entradaFija = 0; }
  if (S.caidaFlot && (S.entradaFija === 0 || (!S.RM && !reloj.congelado))) S.caidaFlot.esperando = true;
  const chapuzonHace = Math.max(0, parseFloat(new URLSearchParams(location.search).get('chapuzon')) || 0);
  const CHAPUZON_RM = 0.14;   // s tras el impacto: la corona en lo alto, gotas soltándose y el flotador aplastado
  let haceVisto = -1, infAntes = actual.inf, tRebose = -100;
  // Hasta arrancar() no se pinta: con GPU y caché, texturas, atrezo y jardín llegan (y llaman a despertar) antes
  // de que escena.js acabe de compilar y defina S.revelar; el primer fotograma tiene que ser el compilado.
  let arrancado = false;
  // pedido: alguien de fuera (una textura que llega, el configurador, el contexto recuperado, un redimensionado)
  // necesita un fotograma aunque la escena esté dormida en reposo (ronda 4)
  let pedido = true;
  function despertar() { pedido = true; if (!raf && activo && arrancado) raf = requestAnimationFrame(bucle); }

  /* Alto de las tarjetas de fase y su hueco inferior (móvil): marcan cuándo cambia la fase */
  let tarjetaAlto = 300, tarjetaAbajo = 130;
  function medirTarjetas() {
    let alto = 0;
    tarjetas.forEach(function (li) { const c = li.querySelector('.fase-tarjeta'); if (c) alto = Math.max(alto, c.offsetHeight); });
    if (alto) tarjetaAlto = alto;
    const c0 = tarjetas[0] && tarjetas[0].querySelector('.fase-tarjeta');
    const b = c0 ? parseFloat(getComputedStyle(c0).bottom) : NaN;
    if (b > 0) tarjetaAbajo = b;
  }
  S.medirTarjetas = medirTarjetas;
  // DPR: en escritorio con 1440 px CSS o más, tope de 1,5 (a 2× el fotograma pinta 1,8 veces los píxeles de 1,5×
  // y a esa distancia de la pantalla no se nota). El AO va a media resolución si el búfer de la pantalla pasa de
  // 4 MP o su DPR de 1,5 (se decide con el DPR de la pantalla, no con el que deja el gobernador: al bajar el DPR
  // no debe subir la resolución del AO, y cambiarla recompila sus pases).
  /* Lo que la cámara atraviesa (macetas, palmeras, sombrilla, tumbonas, faroles, mobiliario): si la cámara entra
     en la esfera de una de sus mallas con 30 cm de margen, la malla sale de las capas de la cámara (no se pinta)
     hasta que la cámara sale; su «visible» no se toca (lo lleva la escena). Antes, en los viajes entre vistas y al
     arrastrar, la cámara pasaba por dentro de la maceta o de la copa de una palmera. */
  const apartados = new Set(), esfera = new THREE.Sphere(), raicesCerca = [];
  function apartarCercanos(enObra) {
    if (!raicesCerca.length) {
      [S.palmera1, S.palmera2, S.sombrilla, S.tumbona1, S.tumbona2, S.mobiliario].forEach((o) => o && raicesCerca.push(o));
      (S.faroles || []).forEach((o) => raicesCerca.push(o));
      if (S.atrezo) S.atrezo.macetas.forEach((o) => raicesCerca.push(o));
    }
    const c = camera.position;
    for (const r of raicesCerca) r.traverse((m) => {
      if (!m.isMesh || !m.geometry) return;
      let cerca = false;
      if (!enObra) {
        // las instanciadas (hojas de la palmera), con la esfera de todas sus instancias
        if (m.isInstancedMesh) { if (!m.boundingSphere) m.computeBoundingSphere(); esfera.copy(m.boundingSphere); }
        else { if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); esfera.copy(m.geometry.boundingSphere); }
        esfera.applyMatrix4(m.matrixWorld);
        cerca = esfera.distanceToPoint(c) < 0.3;
      }
      if (cerca && !apartados.has(m)) { m.userData.capasAQF = m.layers.mask; m.layers.set(3); apartados.add(m); }
      else if (!cerca && apartados.has(m)) { m.layers.mask = m.userData.capasAQF; apartados.delete(m); }
    });
  }
  let aoMitad = null, aoLejos = false, aoNivel = 1, reflNivel = 1, ondasNivel = 1;
  const AO_INTENSIDAD = S.post?.n8ao?.configuration.intensity ?? 0;
  function ponerAOMitad(w, h) {
    const n8 = S.post && S.post.n8ao;
    if (!n8) return;
    // ronda 3: el AO a resolución completa era el 42-45 % del fotograma con 2160 × 1350 y casi no se ve
    const mitad = S.nivel < 3 || w * h * S.dprBase * S.dprBase > 1.6e6 || S.dprBase > 1.25;
    if (mitad !== aoMitad) { aoMitad = mitad; n8.configuration.halfRes = mitad; }
  }
  function redimensionar() {
    const w = escenario.clientWidth || window.innerWidth, h = escenario.clientHeight || window.innerHeight;
    const tope = !S.calidad.movil && w >= 1440 ? Math.min(S.dprMax, 1.5) : S.dprMax;
    // la escala de los escalones de resolución (rendimiento.js) se aplica siempre sobre el DPR de la pantalla: antes,
    // al cambiar de pantalla, el recorte se perdía si quedaba por debajo de 1
    S.dprBase = Math.min(window.devicePixelRatio || 1, tope);
    S.dpr = S.dprBase * (S.escalaDpr || 1);
    renderer.setPixelRatio(S.dpr);
    renderer.setSize(w, h, false);
    if (S.post) S.post.setSize(w, h, false);
    ponerAOMitad(w, h);
    camera.aspect = w / h;
    medirTarjetas();
    if (S.prepararDof) S.prepararDof();   // ronda 6: los destinos de la profundidad de campo, con el tamaño nuevo
    despertar();
  }
  S.redimensionar = redimensionar;
  window.addEventListener('resize', redimensionar);
  redimensionar();
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(medirTarjetas);

  // Tope de fotogramas: 60 por segundo (las pantallas de 120-240 Hz pintaban el doble o el cuádruple sin ganar
  // nada) y menos cuando nada se mueve (ni scroll ni dedo, sin chapuzón, entrada, viaje de vista ni cambio de
  // cielo). Ronda 4 (batería): en el móvil, 30 fps a los 1,5 s, 20 a los 12 s y, a los 40 s, la escena se queda
  // en su último fotograma hasta el siguiente scroll, toque o tecla (como con movimiento reducido); en escritorio,
  // 30 a los 4 s y 20 al minuto. Con tope, el gobernador no cuenta esos fotogramas (su duración es la del tope).
  // El chapuzón entero va a 60 (ronda 4: en el móvil bajaba a 30 a mitad de la corona): mientras viven sus gotas.
  // Ronda 5: también en escritorio se queda en su último fotograma a los 90 s sin actividad (antes pintaba a 20
  // fps para siempre con la pestaña abierta y el ratón quieto); cualquier movimiento, tecla o scroll la despierta.
  const REPOSO = S.calidad.movil ? [[1500, 30], [12000, 20], [40000, 0]] : [[4000, 30], [60000, 20], [90000, 0]];
  let ultimoPintado = -1e9, actividad = 0, aTreinta = false;
  const marcarActividad = () => { actividad = S.ultimaActividad = performance.now(); if (!raf && activo && arrancado) raf = requestAnimationFrame(bucle); };
  ['scroll', 'pointerdown', 'pointermove', 'keydown', 'touchstart'].forEach((ev) => window.addEventListener(ev, marcarActividad, { passive: true }));
  // ronda 5: un cambio del configurador cuenta como actividad aunque no llegue con esos eventos (lector de
  // pantalla, acceso por voz o por botón, AQF.config): config.js y camara.js la marcan con sus avisos
  S.marcarActividad = marcarActividad;
  // y mientras la piscina va hacia su diseño (medidas, tipo, ola del gresite, tinte del agua) no hay tope:
  // dormida a medias, el vaso se quedaba al 95 % y con el color anterior mientras el panel ya anunciaba el nuevo
  let animando = false;
  function topeReposo(ahora) {
    const quieto = ahora - actividad;
    if (animando || S.caidaFlot.activa || S.entrada < 1 || S.cielo.transicion < 1 || S.viajeVista || (S.fundidosPBR && S.fundidosPBR.length)) return 60;
    if (S.caidaFlot.t0 > -50 && reloj.t - lento - S.caidaFlot.t0 < 3.4) return 60;   // gotas y anillos (chapuzon.js)
    let fps = 60;
    for (const [ms, f] of REPOSO) if (quieto > ms) fps = f;
    return fps;
  }
  // los fotogramas que compilan programas nuevos (la primera vez que se ve algo) no cuentan para el gobernador:
  // un parón de compilación no dice nada de lo que cuesta pintar (ronda 4: tras encender los LED recortaba el AO)
  let programasVistos = -1;
  // un solo fotograma pedido a la vez: si algo pidió otro durante este (redimensionar() desde un escalón de resolución
  // llama a despertar()), no se abre una segunda cadena que pintaría dos veces por refresco
  function seguir() { if (!raf) raf = requestAnimationFrame(bucle); }
  function bucle(ahora) {
    raf = 0;
    if (!activo) return;
    if (!primerFrame && !reloj.congelado && !S.RM) {
      const fps = topeReposo(ahora);
      aTreinta = fps < 60;
      if (fps === 0) { if (!pedido) return; }   // dormida: quieta en su último fotograma hasta la siguiente actividad
      else if (ahora - ultimoPintado < 1000 / fps - 4) { seguir(); return; }
    }
    ultimoPintado = ahora; pedido = false;
    // calibración (antes del primer fotograma visible) o sondeo del gobernador: este fotograma se mide (rendimiento.js)
    const midiendo = S.rend ? S.rend.empezar() : false;
    reloj.tick(ahora);
    const inst = S.RM || reloj.congelado || primerFrame;
    // cámara lenta del chapuzón final (en tiempo real): el reloj de la escena va a la mitad desde un poco antes
    // del impacto hasta 0,4 s después, con rampas suaves de entrada y salida. Lo que se pierde se acumula en
    // «lento» y el reloj de la escena nunca va hacia atrás. Con el reloj congelado no hace nada (las capturas
    // de ?chapuzon= siguen en segundos de escena).
    let escalaT = 1;
    if (!reloj.congelado && !S.RM && S.caidaFlot && !S.caidaFlot.lateral && S.caidaFlot.t0 > -50) {
      const ti = reloj.t - lento - S.caidaFlot.t0;
      escalaT = 1 - 0.5 * suave(-0.12, -0.02, ti) * (1 - suave(0.32, 0.46, ti));
    }
    const dt = reloj.dt * escalaT;
    lento += reloj.dt - dt;
    if (!S.RM || reloj.congelado) tiempo = reloj.t - lento;
    U.uTime.value = tiempo;
    S.brisaCasa.value = S.RM ? 0 : 1;
    S.animarLitoral(tiempo);
    const am = (lambda) => (inst ? 1 : 1 - Math.exp(-dt * lambda));   // amortiguación exponencial

    const s = leerScroll();
    const enConfig = s.tCfg > 0.55 && !s.obra;
    if (enConfig !== S.enConfig) { S.enConfig = enConfig; escenario.classList.toggle('interactivo', enConfig); }
    // (el velo de la v1 ya no se usa: s.velo es 0; antes se escribía su estilo en cada fotograma)
    const opVelo = s.velo.toFixed(3);
    if (velo && opVelo !== veloVisto) { veloVisto = opVelo; velo.style.opacity = opVelo; }

    // parámetros de la piscina hacia su objetivo
    const k = am(6);
    let cambia = false;
    Object.keys(objetivo).forEach(function (c) {
      const d = objetivo[c] - actual[c];
      if (Math.abs(d) > 0.0005) { actual[c] += d * k; cambia = true; } else actual[c] = objetivo[c];
    });
    aplicarColoresGres(am(5), tiempo);
    animando = cambia || matVaso.userData.u.uOlaG.value.w > 0.5 || !colGres.agua.equals(colGresObj.agua) || !colGres.fondo.equals(colGresObj.fondo);
    // desbordante: al elegirla, el agua sube hasta el borde y rebosa con fuerza un par de segundos (lámina
    // más gruesa y espuma en el borde; el seno que deja junto al borde lo pone olas.js)
    if (!inst && infAntes < 0.5 && actual.inf >= 0.5) tRebose = tiempo;
    infAntes = actual.inf;
    if (S.reboseFijo != null) tRebose = tiempo - S.reboseFijo;   // capturas: rebose de hace S.reboseFijo s
    const tr = tiempo - tRebose, chorro = tr > 0 && tr < 6 ? suave(0, 0.3, tr) * Math.exp(-tr / 1.4) : 0;
    matAgua.uniforms.uBorde.value.z = chorro;
    S.matDesborde.uniforms.uChorro.value = chorro;

    // fase de obra
    const P = s.obra ? s.P : 8;
    // P también atraviesa 7,12 al deshacer el rebobinado de la introducción.
    // Solo el recorrido final por las tarjetas es un nuevo lanzamiento.
    const finalObra = s.obra && s.u >= 7.12;
    const vuelo = S.caidaFlot;
    if (vuelo && (vuelo.activa || vuelo.rebote === false) &&
        (S.RM || (vuelo.lateral ? s.obra : !finalObra))) {
      S.ambiente?.cancelarCaida();
      S.fijarChapuzon(tiempo, 0);
    }
    if (P !== S.faseObra || cambia || S.geoSucia) {
      disponer(P);
      S.geoSucia = false;
      if (finalObra && S.faseObra < 7.12 && !inst) lanzarFlotador();
    }
    // ronda 5: al entrar o salir de la obra y al cambiar de fase se rehacen geometrías (CPU, no GPU): el
    // gobernador no cuenta ese segundo, que no dice nada del coste de pintar y le hacía bajar escalones al bajar
    if (s.obra !== modoObra) { modoObra = s.obra; html.classList.toggle('en-obra', modoObra); if (S.gobernador) S.gobernador.ignorar(1200); }
    S.faseObra = P;
    const fa = s.obra ? Math.min(Math.floor(clamp(s.u, 0, 7.999)), 7) : -1;
    if (fa !== faseActiva) {
      faseActiva = fa;
      if (S.gobernador) S.gobernador.ignorar(1000);
      tarjetas.forEach(function (t, i) { t.classList.toggle('activa', i === fa); });
    }

    // hora: la fijada por la URL o la tarde de verano; la noche cuando hay LED (salvo «Ver de día») fuera de la
    // obra. Ronda 3: de la tarde a la noche en un fundido de 1,8 s con los focos ya encendidos al empezar, sin
    // pasar por la hora azul (su cielo HDR teñía el mar de rosa, el pavimento de lila y dejaba el vaso gris)
    const hora = S.fijo.hora || ((!s.obra && actual.led > 0.5 && !S.verDeDia) ? 'noche' : 'tarde');
    if (hora !== S.cielo.hora) S.cielo.fijarHora(hora, { instantaneo: inst, duracion: hora === 'azul' || S.cielo.hora === 'azul' ? 0.75 : 1.8 });
    // time-lapse de la obra (función de la fase, sin contador de días): un día de sol en el cielo físico. Sale por
    // levante con el replanteo, cruza alto sobre el mar con la obra (las sombras barren el solar) y al llenar la
    // piscina baja hasta la hora dorada del primer baño. Con el rebobinado corre hacia atrás.
    if (s.obra && !S.fijo.hora) {
      const w = s.reb < 1 ? suave(0, 0.5, s.reb) : 1;
      solObra(P);
      S.cielo.fijarLapso(lerp(0, solDia.az - AZ_TARDE, w), 1, lerp(EL_TARDE, solDia.el, w));
    } else S.cielo.fijarLapso(S.solPrueba ? S.solPrueba.az : 0, 1, S.solPrueba ? S.solPrueba.el : null);   // (solPrueba: ?debug)
    const cielo = S.cielo.actualizar(dt, inst);
    aplicarLucesNoche(tiempo, inst);

    // cámara
    const { vista, vistaObj, rA, rB, rM } = S;
    const vv = S.viajeVista;
    if (vv && !inst) {
      // La cámara interpola el encuadre. Los controles conservan la misma
      // fracción por si se inicia un arrastre antes de llegar al destino.
      const u = clamp((performance.now() - vv.t0) / vv.dur, 0, 1), e = u * u * (3 - 2 * u);
      vv.fraccion = e;
      for (const c in vv.desde) vista[c] = lerp(vv.desde[c], vv.hasta[c], e);
      // En los giros largos sube sobre las palmeras. Al salir del agua
      // hacia el mar necesita salvar tanto la lavanda como el pretil.
      const giroAz = Math.abs(vv.hasta.az - vv.desde.az), alAgua = Math.max(vv.desde.agua, vv.hasta.agua);
      // La altura arranca y termina con velocidad nula igual que el giro.
      // Alcanzar la cota de seguridad un poco antes de la media vuelta.
      const arco = 16 * u * u * (1 - u) * (1 - u);
      const cota = Math.min(0.46, giroAz * 0.16) * (1.16 - 0.32*u);
      vv.arco = arco * lerp(cota, 0.16 + 0.26 * Math.max(vv.desde.mar, vv.hasta.mar), alAgua);
      if (u >= 1) S.viajeVista = null;
    } else {
      if (vv) S.viajeVista = null;
      const kv = am(6);
      vista.az = lerp(vista.az, vistaObj.az, kv);
      vista.el = lerp(vista.el, vistaObj.el, kv);
      vista.dist = lerp(vista.dist, vistaObj.dist, kv);
      vista.ty = lerp(vista.ty, vistaObj.ty, kv);
      vista.tz = lerp(vista.tz, vistaObj.tz, kv);
      vista.azp = lerp(vista.azp, vistaObj.azp, kv);
      vista.agua = lerp(vista.agua, vistaObj.agua, am(4));
      if (Math.abs(vista.agua - vistaObj.agua) < 0.002) vista.agua = vistaObj.agua;
      vista.mar = lerp(vista.mar, vistaObj.mar, am(4));
      if (Math.abs(vista.mar - vistaObj.mar) < 0.002) vista.mar = vistaObj.mar;
    }
    // Entrada de 3 s desde la terraza hasta el agua y de vuelta al encuadre
    // de lectura (camara.js, grua); en tiempo real, dura lo mismo en cualquier equipo y empieza al revelarse el
    // lienzo (el póster es su primer fotograma). S.entradaFija: capturas (póster, ?poster). Con movimiento
    // reducido, el último fotograma (el lienzo se funde sobre el póster sin moverse)
    if (reloj.congelado) S.entrada = S.entradaFija ?? 1;
    else if (S.RM) S.entrada = 1;
    else if (S.entrada < 1 && revelado) {
      // con póster, la grúa espera quieta a que el lienzo termine de fundirse encima (0,9 s de CSS): si arrancara
      // ya, durante el fundido se verían dos encuadres a la vez
      if (esperaGrua > 0) esperaGrua -= dt;
      else S.entrada = Math.min(1, S.entrada + dt / ENTRADA_S);
    }
    if (s.obra) S.rigObra(rM, s.P, s.reb);
    else {
      S.rigPortada(rA); S.rigConfig(rB);
      if (S.entrada < 1) {
        S.grua(rA, S.entrada);
        // El pulso de la cámara se extingue junto al movimiento de la grúa.
        // En reposo una deriva subpíxel hacía vibrar las juntas y las hojas.
        if (!S.RM && !reloj.congelado) S.micro(rA, tiempo, 0.3 * Math.sin(Math.PI * S.entrada) ** 2);
      }
      const tt = S.RM ? (s.tCfg > 0.5 ? 1 : 0) : easeInOut(s.tCfg);
      S.mezclarRig(rA, rB, tt, rM);
      rM.agua = 0;
    }
    S.aplicarRig(rM);
    // a ras de agua (chapuzón de la obra y vista «A ras de agua») la cámara puede bajar hasta la lámina
    const ras = Math.max(rM.agua || 0, S.vista.agua);
    S.camMinY = ras > 0.01 ? Math.min(0.12, S.marco.nivelAgua + 0.05) : 0.12;
    S.actualizarCamara(dt, inst);
    apartarCercanos(s.obra);

    // chapuzón: con el reloj congelado o movimiento reducido, uno fijo de hace «hace» segundos (?chapuzon=
    // o AQF_P5_ir); con movimiento reducido, en la portada, la foto del flotador entrando en el agua
    const fijo = S.RM || reloj.congelado;
    const hace = fijo ? (S.chapuzonFijo ?? (chapuzonHace || (S.RM && !s.obra && s.tCfg < 0.5 ? CHAPUZON_RM : 0))) : 0;
    if (fijo && !S.caidaFlot.activa) S.fijarChapuzon(tiempo, hace);
    S.actualizarFlotador(reloj.dtFisica, tiempo, (P >= 7.12 && !S.caidaFlot.esperando) || S.caidaFlot.activa);
    if (S.chapuzon) S.chapuzon.actualizar(tiempo);
    if (hace !== haceVisto) { haceVisto = hace; S.olasSucias = true; }
    // texturas y modelos de la obra: en cuanto asoma su sección (el rebobinado empieza algo después)
    if (!S.texturasObra && (s.tIntro > 0.05 || s.obra)) { S.texturasObra = true; S.cargarObra(); }

    if (S.faenas) S.faenas.actualizar(dt);
    if (S.sombraSucia) { renderer.shadowMap.needsUpdate = true; S.sombraSucia = false; }
    // agua: ondas (pasos fijos en tiempo real; congeladas, una vez y deterministas), cáusticas y reflejo,
    // antes del pintado principal (el reflejo ya deja hecho el mapa de sombras si tocaba)
    const ua = matAgua.uniforms;
    // ronda 3 (CPU): las matrices de la escena se recalculan una vez por fotograma; antes, en cada
    // renderer.render de la escena (el reflejo y el pase principal), dos recorridos de unos 450 objetos
    S.scene.updateMatrixWorld();
    S.scene.matrixWorldAutoUpdate = false;
    if (S.agua.visible) {
      if (S.olas) {
        if (S.RM || reloj.congelado) { if (!olasPreparadas || cambia || S.olasSucias) { S.olas.preparar(tiempo, hace); olasPreparadas = true; S.olasSucias = false; } }
        else S.olas.actualizar(Math.min(dt, reloj.dtFisica), tiempo);
        ua.uOlas.value = S.olas.textura(); ua.uHayOlas.value = 1;
      }
      // ronda 6: el reflejo plano y las cáusticas se funden en 0,7 s al recortarlos o reponerlos el gobernador,
      // como el AO; antes saltaban (los reflejos de la palmera y la sombrilla, o la red de luz del fondo, de golpe)
      const objR = S.reflejoGob === false ? 0 : 1, objO = S.ondasGob === false ? 0 : 1;
      if (objR !== reflNivel || objO !== ondasNivel) {
        const paso = reloj.dt / 0.7, ir = (v, o) => (inst ? o : o > v ? Math.min(o, v + paso) : Math.max(o, v - paso));
        reflNivel = ir(reflNivel, objR); ondasNivel = ir(ondasNivel, objO);
        U.uDetalle.value = reflNivel; U.uCausticas.value = ondasNivel;
        if (S.reflejo) S.reflejo.activo = reflNivel > 0;
        if (S.causticas) S.causticas.activo = ondasNivel > 0;
        S.sucio = true;
      }
      const hayCaus = S.causticas ? S.causticas.render() : false;
      if (S.focosLed && U.uLed.value > 0.001) S.causticas.renderFocos();   // cookie de los focos LED
      ua.uHayCaus.value = hayCaus ? ondasNivel : 0;
      if (hayCaus) { ua.uCaus.value = S.causticas.textura; ua.uCausDom.value.copy(S.causticas.dominio); }
      const hayRefl = S.reflejo ? S.reflejo.render() : false;
      ua.uHayReflejo.value = hayRefl ? reflNivel : 0;
      if (hayRefl) { ua.uReflejo.value = S.reflejo.textura; ua.uReflejoMat.value.copy(S.reflejo.matriz); }
      // con la lámina pequeña en pantalla (desde el mar) el AO no aporta (contactos de centímetros a 20 m) y
      // costaba 1,2 ms en 1440 y 3,5 en el móvil: fuera, con histéresis
      if (S.reflejo) { const f = S.reflejo.fraccion; aoLejos = aoLejos ? f < 0.12 : f < 0.07; }
    }
    if (S.espejoCasa) S.espejoCasa.render();
    // texturas que llegan con la escena ya a la vista: se funden desde el color liso (pbr.js)
    if (S.fundidosPBR && S.fundidosPBR.length) {
      for (let i = S.fundidosPBR.length - 1; i >= 0; i--) {
        const u = S.fundidosPBR[i];
        u.uPUsa.value = inst ? 1 : Math.min(1, u.uPUsa.value + reloj.dt / 0.8);
        if (u.uPUsa.value >= 1) S.fundidosPBR.splice(i, 1);
      }
      S.sucio = true;
    }
    // AO que se funde (0,7 s) en vez de saltar, al recortarlo o reponerlo el gobernador o al alejarse: con la
    // intensidad a 0 el pase se apaga (encender y apagar el AO no recompila nada)
    if (S.post && S.post.n8ao) {
      const obj = S.aoGob !== false && !aoLejos ? 1 : 0;
      if (obj !== aoNivel) {
        if (obj > 0 && aoNivel <= 0) S.post.activar('ao', true);
        aoNivel = inst ? obj : obj > aoNivel ? Math.min(obj, aoNivel + reloj.dt / 0.7) : Math.max(obj, aoNivel - reloj.dt / 0.7);
        S.post.n8ao.configuration.intensity = AO_INTENSIDAD * aoNivel;
        if (aoNivel <= 0) S.post.activar('ao', false);
        S.sucio = true;
      }
    }
    // profundidad de campo a ras de agua (chapuzón de la obra): foco en el flotador
    if (S.dof) {
      const dof = s.obra ? clamp((rM.agua || 0) * 2 - 0.6, 0, 1) : 0;
      S.dof.paso.enabled = dof > 0;
      if (dof > 0) {
        const c = S.dof.efecto.cocMaterial;
        c.focusDistance = camera.position.distanceTo(S.flotador.position);
        c.focusRange = 2.6 + 6 * (1 - dof);
        S.dof.efecto.bokehScale = (S.nivel >= 3 ? 2.2 : 1.7) * dof;
      }
    }
    if (S.finca) S.finca.mirar(camera);
    if (S.post) {
      S.medirObjetivo?.(S.distanciaFoco);
      S.post.render(dt);
      S.U.uEVFoco.value = 0; // El reflejo planar siguiente usa el fondo con su tono propio.
    } else renderer.render(S.scene, camera);
    S.scene.matrixWorldAutoUpdate = true;   // fuera del fotograma (compilar, capturas), como siempre
    const nProg = renderer.info.programs ? renderer.info.programs.length : 0;
    const programasNuevos = nProg !== programasVistos;
    if (programasNuevos) { if (programasVistos >= 0 && S.gobernador) S.gobernador.ignorar(1500); programasVistos = nProg; }
    if (midiendo) {
      // calibración: hasta dar con el escalón, otro fotograma (el lienzo sigue sin verse, con el póster encima); y si
      // ni el último llega, sin 3D. Si entretanto saltó el respaldo de los 9 s, se apaga como siempre (abajo)
      const r = S.rend.terminar(programasNuevos);
      if (r === 'respaldo' && !html.classList.contains('sin-3d')) { apagar('lento'); return; }
      if (r === 'sigue' && !html.classList.contains('sin-3d')) { seguir(); return; }
    }
    // con movimiento reducido solo se pinta cuando algo cambia: el intervalo entre fotogramas no dice nada del coste
    // (antes, con scroll lento, el gobernador lo tomaba por fotogramas lentos y recortaba)
    if (!primerFrame && !S.RM) {
      if (S.rend) S.rend.fotograma(reloj.dtMs, aTreinta ? topeReposo(ahora) : 60);
      if (S.gobernador && !aTreinta) S.gobernador.registrar(reloj.dtMs, ahora);
    }

    // primer fotograma compilado: la página pasa a su versión 3D y se avisa (aqf:3d-listo) aunque el póster siga
    // encima hasta revelar(); si entretanto saltó el respaldo de los 9 s, la escena se apaga y no cambia nada
    if (primerFrame) {
      primerFrame = false;
      if (html.classList.contains('sin-3d')) { apagar(); return; }
      S.AQF.primerFotograma = true;
      html.classList.add('con-3d');
      S.marca('primerFotograma');
      doc.dispatchEvent(new Event('aqf:3d-listo'));
    }
    if (!revelado && S.revelar()) {
      revelado = true;
      escenario.classList.add('listo');
      S.marca('revelado');
      // el flotador entra lanzado desde fuera del cuadro (el póster sale sin él); si ya estamos en la obra,
      // espera a su chapuzón del final
      // (ronda 5: a los 0,65 s de empezar la grúa, para que caiga al agua cuando la cámara pasa rozando la lámina)
      esperaGrua = S.conPoster && !modoObra ? 0.7 : 0;
      if (!S.RM && !reloj.congelado) setTimeout(function () {
        S.caidaFlot.esperando = false;
        if (!modoObra && !S.RM && !reloj.congelado) lanzarFlotador(true);
      }, 650 + esperaGrua * 1000);
      else doc.dispatchEvent(new Event('aqf:chapuzon'));
    }
    if (!listoSenalado && S.listoFinal && S.listoFinal()) { listoSenalado = true; S.senalar(); }

    // con movimiento normal se pinta sin parar mientras se ve; si no, solo mientras algo cambie
    if (!S.RM && !reloj.congelado) seguir();
    else if (cielo || cambia || S.geoSucia || !listoSenalado) seguir();
  }

  /* Pausa fuera de pantalla y con la pestaña oculta: hacen falta las dos condiciones para pintar */
  N.vigilar(viaje, function (visible) {
    const antes = activo;
    activo = visible;
    if (activo && !antes) { reloj.reanudar(); despertar(); }
    if (!activo) reloj.pausar();
  }, { margen: '80px 0px' });
  window.addEventListener('scroll', function () { if (S.RM || reloj.congelado) despertar(); }, { passive: true });
  mqRM.addEventListener && mqRM.addEventListener('change', function (e) { S.RM = e.matches; despertar(); });

  Object.assign(S, { despertar, aplicarColoresGres });
  disponer(8);
  return { arrancar() { arrancado = true; despertar(); } };
}
