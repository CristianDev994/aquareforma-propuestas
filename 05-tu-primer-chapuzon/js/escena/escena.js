/* ==========================================================================
   Aquareforma · Propuesta 5 «Tu primer chapuzón» · escena 3D · escena.js (entrada)
   Piscina configurable + obra paso a paso, con three.js 0.187 (vendor/, por assets/3d/importmap.js) y
   el núcleo común aqf3d. js/main.js la carga con import() cuando la página ya está pintada.
   Módulos (todos comparten el contexto S):
     contexto  página y preferencias          render    renderer, nivel de partida, posproceso
     rendimiento  calibración medida (tras el póster), escalera de recortes y gobernador
     cielo     horas, IBL, sol, niebla        materiales texturas y materiales
     vaso      vaso, suelos, coronación       agua      lámina, desborde, cascada, halo, flotador
     chapuzon  corona, gotas y chorro del chapuzón (GPU, función del instante del impacto)
     jardin    vegetación y mobiliario        paisaje   terraza, ladera, mar, sierras, casa
     finca     cipreses de la linde, pinos, olivos, monte bajo de la ladera y buganvillas (muro y pérgola)
     atrezo    modelos CC0: macetones, gazanias, mesa y sillas; pala, pico y escalera de la obra
     config    estado del configurador        obra      disposición por fases (obra 0..8)
     faenas    lo que se mueve en cada fase de la obra (estacas, cordel, polvo, boquilla, mangueras)
     camara    encuadres, vistas y arrastre   bucle     scroll, hora, luces de noche y pintado
     optica    lámina de agua (refracción)    olas      ondas en la GPU
     causticas cáusticas por malla            reflejo   reflejo plano de la lámina
     luces     focos LED con cookie de cáusticas (noche)
     pbr       texturas CC0 y su proyección
   Parámetros (para capturas deterministas; ver docs/analisis-3d/progreso-05.md):
     ?calidad=baja|media|alta|ultra (núcleo) · ?hora=mediodia|tarde|dorada|azul|noche · ?elevacion=grados · ?noche (= hora
     noche + LED) · ?fase=0..8 (obra; admite decimales) · ?vista=jardin|arriba|agua|mar (configurador)
     · ?seccion=disena|obra · ?t=segundos o ?congelar (reloj fijo) · ?tono=agx · ?debug
     · ?chapuzon=s (con el reloj congelado: el chapuzón de hace s segundos: flotador, corona, gotas,
       espuma, ondas y pulso de cáusticas)
     y los del configurador (js/main.js): ?tipo= ?largo= ?ancho= ?prof= ?gresite= ?coronacion= ?extras=
   Las medidas son las de una recreación ilustrativa: no es una obra real de Aquareforma.
   ========================================================================== */
import * as N from 'aqf3d';
import { crearContexto } from './contexto.js';
import { crearRender, crearPost, crearPrecalentar, compilarPorPartes, subirPorPartes, vigilarContexto } from './render.js';
import { crearRendimiento } from './rendimiento.js';
import { crearCielo, HORAS } from './cielo.js';
import { crearMateriales } from './materiales.js';
import { crearVaso } from './vaso.js';
import { crearAgua } from './agua.js';
import { crearJardin } from './jardin.js';
import { crearPaisaje } from './paisaje.js';
import { crearLitoral } from './litoral.js';
import { crearFinca } from './finca.js';
import { crearAtrezo } from './atrezo.js';
import { crearConfig } from './config.js';
import { crearObra } from './obra.js';
import { crearFaenas } from './faenas.js';
import { crearMaquina } from './maquina.js';
import { crearChapuzon } from './chapuzon.js';
import { crearCamara } from './camara.js';
import { crearBucle } from './bucle.js';
import { crearOlas } from './olas.js';
import { crearCausticas } from './causticas.js';
import { crearReflejo } from './reflejo.js';
import { crearFocosLed } from './luces.js';

/* Horas con cielo HDR a las que la página llega sola (sin ?hora=). Ronda 3: ninguna. La hora azul ya no se cruza
   al encender los LED (su HDR ilumina rosa y lila: un filtro de un segundo), así que su HDR de 1k (1,17 MB) no se
   descarga; la tarde, la dorada de la obra y la noche se calculan aquí. Con ?hora=azul sigue estando */
const HORAS_EN_USO = [];

function leerParametros() {
  const q = new URLSearchParams(location.search);
  const num = (n) => { const v = parseFloat(q.get(n)); return Number.isFinite(v) ? v : null; };
  let hora = (q.get('hora') || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (q.has('noche')) hora = 'noche';
  if (!HORAS[hora]) hora = null;
  const vista = q.get('vista');
  return {
    hora, fase: num('fase'), vista: ['jardin', 'arriba', 'agua', 'mar'].includes(vista) ? vista : null,
    seccion: q.get('seccion') || (num('fase') !== null ? 'obra' : vista ? 'disena' : null)
  };
}

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
const dosFotogramas = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
// ronda 3 (TBT): un respiro entre bloques de trabajo largo (scheduler.yield si el navegador lo tiene)
const ceder = () => (globalThis.scheduler && typeof globalThis.scheduler.yield === 'function' ? globalThis.scheduler.yield() : esperar(0));

export async function iniciar() {
  const S = { t0: performance.now(), marcas: {} };
  // también como marcas de User Timing (aqf:…): se ven en el perfil de DevTools junto a las tareas largas
  S.marca = (n) => {
    S.marcas[n] = Math.round(performance.now() - S.t0);
    try { performance.mark('aqf:' + n); } catch (e) { /* sin User Timing */ }
    if (N.depurar && S.renderer) (S.programasEn ||= {})[n] = S.renderer.info.programs.map((p) => p.name);   // programas compilados en cada hito
  };
  // sin contexto: o ya hay respaldo (?sin3d, o el de los 9 s, que ya avisó a las capturas), o la escena ya está en
  // marcha, o falta el HTML de la escena; en este último caso, se avisa aquí (si no, AQF3D.listoPromesa no se
  // resolvería nunca y las capturas esperarían hasta su propio límite)
  if (crearContexto(S) === false) {
    const h = document.documentElement;
    if (!h.classList.contains('sin-3d') && !(window.AQF && window.AQF.escena)) {
      h.classList.add('sin-3d'); document.dispatchEvent(new Event('aqf:3d-respaldo')); N.senalarListo('p5', { respaldo: true, motivo: 'sin escenario' });
    }
    return;
  }
  if (!crearRender(S)) {
    S.html.classList.add('sin-3d');
    // (main.js cancela su respaldo de los 9 s: no vuelve a avisar con «tiempo»)
    document.dispatchEvent(new Event('aqf:3d-respaldo'));
    N.senalarListo('p5', { respaldo: true, motivo: S.nivel === 0 ? 'nivel 0' : 'sin renderer', calidad: S.calidad?.motivos });
    return;
  }
  S.marca('renderer');
  // hasta que exista el bucle (bucle.js la sustituye): la construcción cede el hilo entre bloques y un cambio del
  // configurador en ese rato (config.js) no debe dar error
  S.despertar = () => {};
  S.fijo = leerParametros();
  if (N.depurar) {
    window.AQF_P5 = S;
    /* Capturas de varios estados en una sola carga (solo con ?debug): desplaza a la fase o sección pedida,
       fija el reloj, la edad del chapuzón y la vista, y espera a que el fotograma esté completo */
    window.AQF_P5_ir = async ({ fase, seccion, t, chapuzon, vista, intro, led, rebose } = {}) => {
      if (t !== undefined) S.reloj.t = t;
      if (chapuzon !== undefined) S.chapuzonFijo = chapuzon;
      if (led !== undefined) S.ledFijo = led;          // s desde que se encendieron los LED (uno tras otro)
      if (rebose !== undefined) S.reboseFijo = rebose; // s desde que se eligió la desbordante
      let y = null;
      if (fase !== undefined) y = S.scrollDeFase(fase);
      else if (seccion === 'disena') y = S.secConfig.getBoundingClientRect().top + window.scrollY + 2;
      else if (seccion === 'portada') y = 0;
      else if (seccion === 'intro') y = S.secObra.getBoundingClientRect().top + window.scrollY - innerHeight * (1 - (intro ?? 0.5));
      if (y !== null) window.scrollTo({ top: y, left: 0, behavior: 'instant' });
      if (vista) S.doc.querySelector('[data-vista="' + vista + '"]')?.click();
      S.geoSucia = true; S.olasSucias = true; S.despertar();
      const f0 = S.reloj.fotograma;
      while (S.reloj.fotograma < f0 + 3 || !S.listoFinal()) { await esperar(60); S.despertar(); }
      await dosFotogramas();
      return { fase: S.faseObra, fotograma: S.reloj.fotograma };
    };
  }

  // ronda 3 (TBT): la construcción, en cinco tareas en vez de una (era 1,1 s seguida en un móvil con la CPU × 4);
  // ronda 5: en doce (con la CPU × 4 quedaban tareas de 260-330 ms: cada módulo grande, en la suya)
  crearCielo(S);
  S.marca('c-cielo');
  await ceder();
  crearMateriales(S);
  S.marca('c-materiales');
  await ceder();
  crearVaso(S);
  crearAgua(S);
  S.marca('c-agua');
  await ceder();
  await crearJardin(S);
  S.marca('c-jardin');
  await ceder();
  crearPaisaje(S);
  S.marca('c-paisaje');
  await ceder();
  crearLitoral(S);
  S.marca('c-litoral');
  await ceder();
  crearFinca(S);
  S.marca('c-finca');
  await ceder();
  crearAtrezo(S);
  crearConfig(S);
  S.marca('c-config');
  await ceder();
  crearObra(S);
  S.marca('c-obra');
  await ceder();
  crearFaenas(S);
  crearMaquina(S);   // miniexcavadora de la excavación (ronda 3)
  S.marca('c-maquina');
  await ceder();
  crearChapuzon(S);
  // agua física: ondas en la GPU, cáusticas por malla y reflejo plano (estos dos, niveles 2 y 3)
  crearOlas(S);
  S.marca('c-olas');
  await ceder();
  crearCausticas(S);
  crearFocosLed(S);   // focos LED con el cookie de cáusticas (necesita causticas)
  crearReflejo(S);
  // capa 1: lo que la cámara principal ve pero el reflejo plano no (el cielo lo pone el entorno; lo demás
  // queda bajo el plano del agua)
  [S.fondoCielo, S.mar, S.laderaMar, S.pinos].forEach((o) => o && o.traverse((c) => c.layers.set(1)));
  // ronda 3 (CPU: updateMatrixWorld se llevaba 1,1-1,4 ms por fotograma con la CPU × 4): lo que no se mueve nunca
  // (la casa, los pinares, la ladera, el mar y los árboles de la finca) deja de recalcular sus matrices
  [S.casa, S.pinos, S.laderaMar, S.mar, ...(S.estaticos || [])].forEach((o) => {
    if (!o) return;
    o.updateMatrixWorld(true);
    o.traverse((c) => { c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false; });
  });
  S.camera.layers.enable(1);
  // texturas PBR de lo que se ve al entrar (la obra, al acercarse a su sección o si la URL la pide)
  S.texturasListas = false;
  const promesaTexturas = Promise.all([
    Promise.race([S.cargarTexturas(), esperar(9000)]),
    S.nubesListas && Promise.race([S.nubesListas, esperar(4000)])
  ]).then(() => { S.texturasListas = true; S.despertar && S.despertar(); });
  if (S.fijo.seccion === 'obra') S.cargarObra();
  crearCamara(S);
  S.cielo.fijarHora(S.fijo.hora || 'tarde', { instantaneo: true });
  S.marca('escena');

  await crearPost(S);
  S.marca('posproceso');
  const bucle = crearBucle(S);
  crearRendimiento(S);   // escalera de recortes, calibración en los primeros fotogramas (con el póster encima) y gobernador
  crearPrecalentar(S);
  vigilarContexto(S);   // contexto WebGL perdido y recuperado: póster mientras falta, y se recompone al volver

  // estado pedido por la URL: sección, fase de obra y vista del configurador
  if (S.fijo.seccion) {
    if (S.doc.fonts && S.doc.fonts.ready) await Promise.race([S.doc.fonts.ready, esperar(1500)]);
    S.medirTarjetas();
    let y = null;
    if (S.fijo.seccion === 'obra') y = S.scrollDeFase(S.fijo.fase ?? 0);
    else if (S.fijo.seccion === 'disena') y = S.secConfig.getBoundingClientRect().top + window.scrollY + 2;
    if (y !== null) window.scrollTo({ top: y, left: 0, behavior: 'instant' });
    if (S.fijo.vista) S.doc.querySelector('[data-vista="' + S.fijo.vista + '"]')?.click();
  }

  // primer fotograma: con los programas ya compilados (en paralelo si el navegador sabe)
  const rt = S.post ? S.post.composer.inputBuffer : null;
  S.renderer.setRenderTarget(rt);
  S.camera.aspect = (S.escenario.clientWidth || innerWidth) / (S.escenario.clientHeight || innerHeight);
  S.camera.updateProjectionMatrix();
  await compilarPorPartes(S);
  S.marca('compilado');
  await subirPorPartes(S);
  S.renderer.setRenderTarget(null);
  S.marca('subido');

  // aviso final para capturas: la hora con su HDR, sin transiciones, y la cámara en su sitio
  let cieloListo = false;
  S.cielo.listo().then(() => { cieloListo = true; S.marca('cielo'); S.despertar(); });
  let obraLista = S.fijo.seccion !== 'obra';
  if (!obraLista) Promise.race([S.cargarObra(), esperar(9000)]).then(() => { obraLista = true; S.despertar(); });
  void promesaTexturas;
  // Una captura de la entrada puede fijar cualquier punto del recorrido, incluido el impacto.
  S.listoFinal = () => cieloListo && S.texturasListas && obraLista && (S.entrada >= 1 || Number.isFinite(S.entradaFija)) && S.cielo.transicion >= 1;
  // Con el póster a la vista, el lienzo no se funde encima hasta tener el cielo HDR y las texturas: el primer
  // fotograma (cielo provisional, colores planos) se vería distinto del póster. Tope de 8 s.
  let tPrimero = 0;
  S.revelar = () => {
    if (!S.conPoster) return true;
    tPrimero = tPrimero || performance.now();
    return (cieloListo && S.texturasListas && S.cielo.transicion >= 1) || performance.now() - tPrimero > 8000;
  };
  S.senalar = () => {
    S.marca('listo');
    const f = S.cielo.fuente;
    N.senalarListo('p5', {
      nivel: S.nivel, calidad: S.calidad.motivos, software: S.calidad.software, dpr: S.dpr, post: !!S.post,
      hora: S.cielo.hora, hdri: !!f.entorno, exposicion: +S.renderer.toneMappingExposure.toFixed(3), fase: S.faseObra,
      tiempos: S.marcas, medidas: S.cielo.medidas(), rendimiento: S.rend ? S.rend.resumen() : null
    });
    // después, sin prisa, solo las horas a las que se llega sin tocar la URL (hoy mediodía y noche, que es
    // procedural); la coreografía de horas de la etapa 3 ampliará esta lista
    if (window.AQF3D_RECURSOS && !S.fijo.hora) S.cielo.precargar(HORAS_EN_USO.filter((h) => h !== S.cielo.hora && HORAS[h].hdri));
    // lo que apenas se ve al entrar (materiales.js): ya con la escena a la vista
    if (S.cargarDiferidas) setTimeout(S.cargarDiferidas, 200);
    // en reposo: variantes de LED, DoF y corona (render.js); en escritorio, también las texturas de la obra
    // (ronda 3: se pedían al asomar la intro y su llegada daba tirones en pleno scroll)
    S.precalentar();
    // ronda 6: y las texturas de lo que llegó antes del «listo» sin verse al entrar (atrezo.js: las macetas)
    if (S.subirTrasListo && S.subirTexturas) { S.subirTexturas(S.subirTrasListo); S.subirTrasListo = null; }
    if (!S.calidad.movil && !S.texturasObra) setTimeout(() => { if (!S.texturasObra) { S.texturasObra = true; S.cargarObra(); } }, 1500);
  };
  // red de seguridad: aunque algo no llegue, la captura no se queda esperando
  setTimeout(() => { if (!S.marcas.listo) { S.listoFinal = () => true; S.despertar(); } }, 25000);
  bucle.arrancar();
  await dosFotogramas();
}
