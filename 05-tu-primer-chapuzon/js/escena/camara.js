/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · camara.js
   Cámara: encuadre automático en el hueco libre (portada, configurador, obra), vistas del
   configurador y giro con el ratón o el dedo.
   ========================================================================== */
import * as THREE from 'three';
import { clamp, easeInOut, lerp, suave } from './base.js';

export function crearCamara(S) {
  const { camera, doc, esMovil, escenario, lienzo, ptsEncuadre, ptsVaso } = S;
  Object.assign(S, { mezclarRig, rigPortada, planoPortadaM, rigConfig, rigObra, rigAgua, aplicarRig, actualizarCamara, micro, grua });
  /* ----------------------------------------------------------- cámara */
  var vista = { az: 0, azp: 0, el: 0, dist: 1, ty: 0, tz: 0, agua: 0, mar: 0 }, vistaObj = { az: 0, azp: 0, el: 0, dist: 1, ty: 0, tz: 0, agua: 0, mar: 0 };
  var cam = { pos: new THREE.Vector3(-8, 4, -14), tgt: new THREE.Vector3(0, 0, 1), fov: 36, sx: 0, sy: 0 };
  var camObj = { pos: new THREE.Vector3(), tgt: new THREE.Vector3(), fov: 36, sx: 0, sy: 0 };
  // Entrada: con el póster a la vista (un fotograma de esta misma escena), la escena arranca en su mismo encuadre
  // y se acerca 2,8 s; sin él, la grúa larga. Con movimiento reducido, quieta en el encuadre del póster.
  var poster = escenario.querySelector('.escenario-foto');
  S.conPoster = !!(poster && poster.complete && poster.naturalWidth > 0 && poster.getBoundingClientRect().height > 0);
  S.entrada = S.RM ? 1 : 0;

  function rig(o, az, el, dist, tx, ty, tz, fov, sx, sy) {
    o.az = az; o.el = el; o.dist = dist; o.tx = tx; o.ty = ty; o.tz = tz; o.fov = fov; o.sx = sx; o.sy = sy; return o;
  }
  function mezclarRig(a, b, t, o) {
    ['az', 'el', 'dist', 'tx', 'ty', 'tz', 'fov', 'sx', 'sy'].forEach(function (k) { o[k] = lerp(a[k], b[k], t); });
    o.foco = lerp(a.foco === undefined ? a.dist : a.foco, b.foco === undefined ? b.dist : b.foco, t);
    return o;
  }
  var rA = {}, rB = {}, rM = {}, rAg = {}, rAgC = {}, rMr = {}, rO1 = {}, rO2 = {};

  /* Encuadre automático: proyecta unos puntos clave y busca la distancia y el desplazamiento
     de lente que los meten en un rectángulo de la pantalla (coordenadas -1..1) */
  var eF = new THREE.Vector3(), eR = new THREE.Vector3(), eU = new THREE.Vector3(), eD = new THREE.Vector3(), eT = new THREE.Vector3();
  var cajaE = { cx: 0, cy: 0, w: 1, h: 1 };
  function medir(pts, n, az, el, fov, d) {
    var cosE = Math.cos(el);
    eF.set(-Math.sin(az) * cosE, -Math.sin(el), Math.cos(az) * cosE);
    eR.set(-eF.z, 0, eF.x).normalize();
    eU.crossVectors(eR, eF);
    var tv = Math.tan(fov * Math.PI / 360), th = tv * camera.aspect;
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (var i = 0; i < n; i++) {
      eD.copy(pts[i]).sub(eT);
      var z = Math.max(eD.dot(eF) + d, 0.5);
      var X = eD.dot(eR) / z / th, Y = eD.dot(eU) / z / tv;
      if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
    }
    cajaE.cx = (x0 + x1) / 2; cajaE.cy = (y0 + y1) / 2; cajaE.w = x1 - x0; cajaE.h = y1 - y0;
    return cajaE;
  }
  function distEncuadre(pts, n, az, el, fov, r) {
    var d = 24;
    for (var k = 0; k < 6; k++) {
      medir(pts, n, az, el, fov, d);
      d = clamp(d * Math.max(cajaE.w / (r.x1 - r.x0), cajaE.h / (r.y1 - r.y0)), 4, 400);
    }
    return d;
  }
  // pivote: centro de los puntos; azDist: giro con el que se mide la distancia (al arrastrar, la piscina no cambia de tamaño)
  function encuadrar(o, pts, n, cx, cz, az, el, fov, ty, r, azDist, distMul) {
    eT.set(cx, ty, cz);
    var d = distEncuadre(pts, n, azDist === undefined ? az : azDist, el, fov, r) * (distMul || 1);
    medir(pts, n, az, el, fov, d);
    return rig(o, az, el, d, eT.x, eT.y, eT.z, fov, (r.x0 + r.x1) / 2 - cajaE.cx, (r.y0 + r.y1) / 2 - cajaE.cy);
  }
  var ndcY = function (px) { return 1 - 2 * px / Math.max(hueco.H, 1); };
  var rP = { x0: 0, x1: 0, y0: 0, y1: 0 }, rC = { x0: 0, x1: 0, y0: 0, y1: 0 }, rO = { x0: 0, x1: 0, y0: 0, y1: 0 };

  /* Portada (ronda 5): plano héroe a la altura de los ojos. La cámara, a unos 2 m sobre la coronación junto a la
     esquina del vaso del lado del jardín (+x), mira en diagonal hacia el solárium, la sombrilla y las palmeras, con
     el mar y la costa a la izquierda: la lámina llena la mitad de abajo del cuadro (cáusticas, reflejos de la
     palmera y de la sombrilla) y el titular cae sobre el cielo y el mar. Antes, un plano alto y lejano en el que el
     vaso era un 2 % del cuadro. Se coloca respecto al vaso (sirve para cualquier medida del configurador): la
     cámara desde la esquina (x1, z0) y el punto al que mira desde la esquina (x0, z1). El sol de la tarde queda
     delante y alto (fuera del cuadro): contraluz suave, agua brillante y sombras hacia la cámara. */
  // cam: desplazamiento de la cámara desde (x1, alto, z0); tgt: del punto mirado desde (x0, y, z1); sx: desplazamiento
  // de lente (el sujeto, a la derecha del titular); en móvil, el punto mirado queda justo bajo el texto (bajo: margen)
  var AJ = {
    portada: { cam: [2.0, 1.96, -1.3], tgt: [0.7, -0.13, 0.1], fov: 39, sx: 0.19, sy: 0.01 },
    // Cámara menos picada para ver más agua bajo el texto y las frondas en el borde derecho.
    portadaM: { cam: [2.3, 2.18, -0.45], tgt: [0.5, -0.27, 1.46], fov: 53, sx: 0.13, bajo: 0.026 },
    obra: { x0: -0.2, x1: 1.0, y0: -0.88, y1: 0.5 },
    // «Desde el mar»: cámara y punto mirado respecto a (x1, y, borde de la terraza). En escritorio, sin lente: el
    // plano ya deja el muro en diagonal a la izquierda del panel y el mar en el borde izquierdo
    mar: { cam: [7.0, 1.48, 4.25], tgt: [-5.0, -0.52, -1.05], fov: 34 },
    marM: { cam: [8.5, 1.9, 4.6], tgt: [-4.5, -0.69, -0.17], fov: 50 }
  };
  S.AJ = AJ;   // (para ajustar encuadres con ?debug)
  /* En móvil, el punto mirado justo debajo del bloque de texto (que mide distinto en cada teléfono), y el plano,
     algo más arriba o más abajo según quepa el flotador (agua.js: queda FLOT_V.y por debajo del punto mirado). Ronda 6:
     el lienzo mide 100lvh, pero al cargar las barras del navegador tapan su parte de abajo: en un iPhone con Safari
     se ven 664 de sus 745 px y la barra de contacto empieza en 600. Por debajo del texto queda una franja que va de
     unos 85 px (iPhone, Samsung pequeños) a más de 200 (Pixel, Android grandes), con el rótulo de la escena a la
     derecha. El flotador va entero en ella (con su vaivén) si cabe; si no, entero tapado por la barra de contacto
     (antes asomaba cortado por ella o por el rótulo). FLOT_MEDIO: su media altura en pantalla (de −1 a 1: el aro y su
     espuma a 6,5 m miden unos 70 px de 844; FLOT_V.ay, la de su vaivén); hueco.libre: el borde de abajo de la franja
     (styles.css, .sonda-libre); BARRA_BAJO_LIBRE: de ahí al borde de arriba de la barra de contacto */
  var FLOT_MEDIO = 0.085, MARGEN_TEXTO = 8, BARRA_BAJO_LIBRE = 48;
  function syPortadaM() {
    var H = Math.max(hueco.H, 1), sy = 1 - 2 * (hueco.textoBottom / H + AJ.portadaM.bajo), f = S.FLOT_V;
    if (f && hueco.libre > 0) {
      var yN = (1 - sy - f.y) * H / 2, med = (FLOT_MEDIO + f.ay) * H / 2;
      var arriba = hueco.textoBottom + MARGEN_TEXTO + med, abajo = hueco.libre - med;
      var yC = abajo >= arriba ? clamp(yN, arriba, abajo) : Math.max(yN, hueco.libre + BARRA_BAJO_LIBRE + med);
      sy -= 2 * (yC - yN) / H;
    }
    return clamp(sy, -0.75, 0.2);
  }
  /* (ronda 6) El cuadro vertical se ajustó a 390 × 844. En pantallas menos alargadas (el iPhone SE, una tableta y,
     sobre todo, cualquier teléfono con la barra del navegador a la vista: el lienzo mide 100lvh) el cuadro es más
     ancho y por la derecha volvían el tronco de la palmera y la sombrilla, cortados detrás de «Reforma tu casa». Con
     la lente desplazada, el borde derecho sigue en la misma dirección y lo que se gana de ancho entra por la
     izquierda, que es mar. asp: la proporción del cuadro (por defecto, la de la cámara; la de un póster, al encajarlo) */
  var A_REF_M = 390 / 844;
  function sxPortadaM(asp) { return AJ.portadaM.sx + Math.max(0, 1 - A_REF_M / (asp || camera.aspect)); }
  function rigPortada(o) {
    var port = camera.aspect < 1, a = port ? AJ.portadaM : AJ.portada, m = S.marco;
    camObj.fov = a.fov;
    var cx = m.x1 + a.cam[0], cy = a.cam[1], cz = m.z0 + a.cam[2];
    var tx = m.x0 + a.tgt[0], ty = a.tgt[1], tz = m.z1 + a.tgt[2];
    var dx = cx - tx, dy = cy - ty, dz = cz - tz, d = Math.hypot(dx, dy, dz);
    rig(o, Math.atan2(dx, -dz), Math.asin(dy / d), d, tx, ty, tz, a.fov, port ? sxPortadaM() : a.sx, port ? syPortadaM() : a.sy);
    o.foco = d;
    return o;
  }
  /* El plano de la portada en vertical, sin grúa ni respiro y sin tocar la cámara (rigPortada fija camObj.fov):
     el flotador se coloca en su cuadro (agua.js, deriva). sx y ancho, los del cuadro de referencia (con la lente
     desplazada, lo que queda a la derecha del eje no cambia: el flotador, en el mismo punto del vaso) */
  function planoPortadaM(o) {
    var a = AJ.portadaM, m = S.marco;
    o.cx = m.x1 + a.cam[0]; o.cy = a.cam[1]; o.cz = m.z0 + a.cam[2];
    o.tx = m.x0 + a.tgt[0]; o.ty = a.tgt[1]; o.tz = m.z1 + a.tgt[2];
    o.fov = a.fov; o.sx = a.sx; o.sy = syPortadaM(); o.ancho = Math.min(camera.aspect, A_REF_M);
    return o;
  }
  // Desde el borde de la terraza, descenso corto y desplazamiento lateral continuo.
  // u = 0 coincide con el póster. El impacto se ve desde aproximadamente un metro de altura.
  var GRUA = { el0: 0.296, dm0: 1.036, az0: -0.135, elBajo: 0.125, dmBajo: 0.902, uBajo: 0.56 };
  /* En vertical (ronda 6), su propio punto bajo: con el de escritorio, en el cuadro estrecho del teléfono (24° de
     campo horizontal) el flotador caía fuera, por la derecha, o cortado en el borde, y a ras de agua el horizonte
     queda justo debajo de la tarjeta del texto, así que el aro caía medio tapado por ella. Hasta el punto bajo la
     lente es la del recorte del póster, distinta en cada pantalla (en un iPhone con Safari, con la barra del
     navegador, se ven 664 px de un póster de 844; en una tableta, su tercio de arriba), así que aquí no vale un
     punto fijo: se busca el giro y la altura (Newton, unas pocas vueltas, una vez por tamaño de ventana) con los que
     el sitio donde cae el flotador sale en xCae del ancho y en medio de la franja libre que va del texto a la barra
     de contacto, a la izquierda del rótulo. Se parte de azBajo y elBajo, y la distancia es dmBajo */
  var GRUA_M = { elBajo: 0.1, dmBajo: 0.91, azBajo: -0.12, xCae: 0.34 };
  var gM = { elBajo: 0, dmBajo: 0, azBajo: 0, dsy: 0, clave: '' }, vCae = new THREE.Vector3(), nC = { x: 0, y: 0 };
  var pC = new THREE.Vector3(), pF = new THREE.Vector3(), pR = new THREE.Vector3(), pU = new THREE.Vector3(), pV = new THREE.Vector3(), ARRIBA = new THREE.Vector3(0, 1, 0);
  // dónde sale el punto p en la pantalla (de −1 a 1) con este rig y esta lente (como aplicarRig y actualizarCamara)
  function ndcDe(o, az, el, dist, fov, sx, sy, p, n) {
    var cosE = Math.cos(el);
    pC.set(o.tx + Math.sin(az) * cosE * dist, o.ty + Math.sin(el) * dist, o.tz - Math.cos(az) * cosE * dist);
    pF.set(o.tx - pC.x, o.ty - pC.y, o.tz - pC.z).normalize();
    pR.crossVectors(pF, ARRIBA).normalize(); pU.crossVectors(pR, pF);
    pV.subVectors(p, pC);
    var z = Math.max(pV.dot(pF), 0.05), tanV = Math.tan(fov * Math.PI / 360);
    n.x = pV.dot(pR) / (z * tanV * camera.aspect) + sx; n.y = pV.dot(pU) / (z * tanV) + sy;
    return n;
  }
  // Newton desde (az, el): giro y altura con los que p sale en (xO, yO) de la pantalla; deja en sol el resultado y
  // el error que queda (de −1 a 1, en x más en y)
  var sol = { az: 0, el: 0, err: 0, ey: 0 };
  function resolverBajo(o, d, az, el, fov, sx, sy, p, xO, yO) {
    var h = 1e-3, fx = 0, fy = 0;
    // (la cámara no baja de camMinY, a ras de agua: actualizarCamara la sube. Por debajo de elMin la altura ya no
    // cambia nada; antes el cálculo la bajaba hasta 0,02 y en el iPhone SE apuntaba 18 px más abajo de lo que salía)
    var elMin = Math.max(0.02, Math.asin(clamp(((S.camMinY ?? 0.12) - o.ty) / d, -1, 1)));
    el = clamp(el, elMin, 0.3);
    for (var i = 0; i < 8; i++) {
      ndcDe(o, az, el, d, fov, sx, sy, p, nC);
      fx = nC.x - xO; fy = nC.y - yO;
      if (Math.abs(fx) + Math.abs(fy) < 0.003) break;
      ndcDe(o, az + h, el, d, fov, sx, sy, p, nC); var jxa = (nC.x - xO - fx) / h, jya = (nC.y - yO - fy) / h;
      ndcDe(o, az, el + h, d, fov, sx, sy, p, nC); var jxe = (nC.x - xO - fx) / h, jye = (nC.y - yO - fy) / h;
      var det = jxa * jye - jxe * jya, dEl = Math.abs(det) < 1e-6 ? 0 : (fy * jxa - fx * jya) / det;
      // (en el suelo y queriendo bajar más: solo el giro, para la x; lo que falta en y lo pone la lente, bajoVertical)
      if (el <= elMin + 1e-4 && dEl > 0) {
        if (Math.abs(jxa) > 1e-6) az -= clamp(fx / jxa, -0.15, 0.15);
        if (Math.abs(fx) < 0.0015) break;
        continue;
      }
      if (Math.abs(det) < 1e-6) break;
      az -= clamp((fx * jye - fy * jxe) / det, -0.15, 0.15);
      el = clamp(el - clamp(dEl, -0.08, 0.08), elMin, 0.3);
    }
    ndcDe(o, az, el, d, fov, sx, sy, p, nC);
    sol.az = az; sol.el = el; sol.ey = nC.y - yO; sol.err = Math.abs(nC.x - xO) + Math.abs(sol.ey);
    return sol;
  }
  function bajoVertical(o, ep) {
    var fov = ep ? ep.fov : o.fov, sx = ep ? ep.sx : o.sx, sy = ep ? ep.sy : o.sy;
    // (el sitio de la caída, en cada fotograma: se mueve con la deriva, y en el primero de la página aún no tenía
    // su sitio en el cuadro vertical; antes se calculaba una vez y el flotador caía fuera, por la izquierda)
    S.puntoChapuzon(S.U.uTime.value, vCae);
    var clave = hueco.W + '|' + hueco.H + '|' + Math.round(hueco.textoBottom) + '|' + Math.round(hueco.libre) + '|' + fov.toFixed(2) + '|' + sx.toFixed(3) + '|' + sy.toFixed(3) +
      '|' + o.az.toFixed(3) + '|' + o.dist.toFixed(2) + '|' + vCae.x.toFixed(2) + '|' + vCae.z.toFixed(2);
    if (clave === gM.clave) return gM;
    var previa = gM.clave !== '';
    gM.clave = clave; gM.dmBajo = GRUA_M.dmBajo;
    var H = Math.max(hueco.H, 1), xO = 2 * GRUA_M.xCae - 1, yO = 1 - (hueco.textoBottom + hueco.libre + BARRA_BAJO_LIBRE) / H;
    var d = o.dist * GRUA_M.dmBajo;
    // (se parte de la solución anterior, que cambia poco de un fotograma a otro, y si no converge, de la de partida)
    var r = resolverBajo(o, d, o.az + (previa ? gM.azBajo : GRUA_M.azBajo), previa ? gM.elBajo : GRUA_M.elBajo, fov, sx, sy, vCae, xO, yO);
    if (previa && r.err > 0.01) r = resolverBajo(o, d, o.az + GRUA_M.azBajo, GRUA_M.elBajo, fov, sx, sy, vCae, xO, yO);
    gM.azBajo = clamp(r.az - o.az, -0.45, 0.25); gM.elBajo = r.el;
    // En los teléfonos bajos (iPhone SE con Safari, 553 px a la vista; Android de 360 × 640) la franja libre queda tan
    // arriba que ni a ras de agua (el en su tope) se llega a ella: el flotador caía detrás de la barra de contacto. Lo
    // que falta en vertical lo pone la lente (dsy, que grua suma a sy en la bajada y quita en la subida); sin franja
    // (un SE de primera generación: el texto llega a la barra), nada
    var banda = hueco.libre + BARRA_BAJO_LIBRE - hueco.textoBottom - MARGEN_TEXTO;
    gM.dsy = banda >= 30 && Math.abs(r.ey) > 0.01 ? clamp(-r.ey, -0.35, 0.35) : 0;
    return gM;
  }
  function grua(o, u) {
    if (u >= 1) return o;
    var g = GRUA, vertical = camera.aspect < 1, ep = encajePoster(o);
    var b = vertical ? bajoVertical(o, ep) : g;
    var baja = suave(0, g.uBajo, u), wE = suave(g.uBajo, 1, u), kB = baja - wE;
    o.el = lerp(lerp(g.el0, b.elBajo, baja), o.el, wE);
    o.dist *= lerp(lerp(g.dm0, b.dmBajo, baja), 1, wE);
    // La cámara sigue avanzando hacia un lado al terminar el descenso. En vertical
    // la corrección encuadra el punto de impacto sin mover los dos extremos del plano.
    o.az += g.az0 * (1 - suave(0, 1, u));
    if (vertical) o.az += (b.azBajo - g.az0 * (1 - suave(0, 1, g.uBajo))) * kB;
    // el recorte del póster, hasta lo más bajo; en la subida, al encuadre propio (se abre mientras la cámara se aleja)
    if (ep) { o.fov = lerp(ep.fov, o.fov, wE); o.sx = lerp(ep.sx, o.sx, wE); o.sy = lerp(ep.sy, o.sy, wE); }
    // (en los teléfonos bajos, la lente sube el punto bajo hasta la franja libre: bajoVertical)
    if (b.dsy) o.sy += b.dsy * kB;
    return o;
  }
  /* Encaje del póster (ronda 6). El póster es un fotograma de esta escena (1890 × 900 en escritorio, más ancho que
     una pantalla, y 390 × 844 en el móvil) y la página lo pinta con object-fit: cover. En una ventana de otra
     proporción sale recortado y ampliado, y la escena arrancaba en su encuadre propio: al fundirse encima se veían
     dos encuadres (con el póster de 1440 × 900, un 30 % de zoom de diferencia en 1366 × 657, y en el móvil la barra
     del navegador acorta la ventana). Aquí se calculan el campo de visión y el centro óptico (sx, sy) con los que la
     escena repite ese recorte: la grúa arranca en él y vuelve a su encuadre en la subida. Sin póster a la vista o
     con otra pose (la del móvil en una ventana apaisada), nada; tampoco al hacer los propios pósters (?poster).
     Con movimiento reducido no hay grúa: la escena aparece de golpe en su encuadre, como hasta ahora (en
     escritorio, el póster ancho ya es ese encuadre). SY_POSTER_M y SY_POSTER_T: el sy de la portada vertical a
     390 × 844 y a 768 × 1024, los tamaños de los pósters del teléfono y de la tableta (medidos con
     pw/portada-movil.mjs; el sx sale de su proporción, sxPortadaM). Si cambia el texto de la portada o su encuadre,
     medirlos otra vez y volver a hacer los pósters. */
  var SY_POSTER_M = -0.2696, SY_POSTER_T = -0.1242;
  var encaje = { clave: '', ok: false, fov: 0, sx: 0, sy: 0 };
  function encajePoster(o) {
    if (!S.conPoster || S.entradaFija === 0 || !poster || !poster.naturalWidth) return null;
    var W = hueco.W, H = hueco.H, clave = poster.currentSrc + '|' + W + '|' + H + '|' + o.fov + '|' + o.sx;
    if (clave !== encaje.clave) {
      encaje.clave = clave;
      // (la proporción, la del archivo elegido; naturalWidth/Height ya vienen corregidos por su densidad)
      // (el póster se hizo con la lente de su proporción: sxPortadaM(A0); en el del teléfono, AJ.portadaM.sx)
      var A0 = poster.naturalWidth / poster.naturalHeight, movil = A0 < 1;
      var sx0 = movil ? sxPortadaM(A0) : AJ.portada.sx, sy0 = movil ? (A0 > 0.6 ? SY_POSTER_T : SY_POSTER_M) : AJ.portada.sy;
      encaje.ok = movil === (camera.aspect < 1) && W > 0 && H > 0;
      if (encaje.ok) {
        var op = String(getComputedStyle(poster).objectPosition || '').split(/\s+/);
        var pc = function (v) { return /%$/.test(v || '') ? parseFloat(v) / 100 : 0.5; };
        var iw = W / H > A0 ? W : H * A0, ih = iw / A0;
        var ox = pc(op[0]) * (W - iw), oy = pc(op[1]) * (H - ih);
        // (en el póster, el centro óptico está en (1 + sx0, 1 − sy0) / 2 de su ancho y su alto; en pantalla, en
        // (1 + sx', 1 − sy') / 2 de la ventana: igualados, y la escala por el alto)
        encaje.fov = Math.atan(Math.tan(o.fov * Math.PI / 360) * H / ih) * 360 / Math.PI;
        encaje.sx = 2 * (ox + iw * (1 + sx0) / 2) / W - 1;
        encaje.sy = 1 - 2 * (oy + ih * (1 - sy0) / 2) / H;
      }
    }
    return encaje.ok ? encaje : null;
  }
  S.GRUA = GRUA; S.GRUA_M = GRUA_M;
  /* Configurador: la piscina se encuadra en el hueco libre, encima de la hoja (móvil) o a su izquierda (escritorio) */
  var hueco = { panelTop: 0, panelLeft: 0, panelBottom: 0, introTop: 0, vistasBottom: 0, textoBottom: 0, libre: 0, H: 1, W: 1 };
  function rigConfig(o) {
    const viaje = S.viajeVista;
    // Interpolar los encuadres resueltos una sola vez. Si se calcula el zoom
    // sobre cada ángulo intermedio hay acelerones al cambiar qué esquina
    // limita el encuadre, especialmente al entrar al agua en vertical.
    S.vistaAguaK = vista.agua;
    if (!viaje?.salida) return resolverConfig(o, vista);
    resolverConfig(o, viaje.hasta);
    o.az += Math.round((viaje.salida.az - o.az) / DOS_PI) * DOS_PI;
    mezclarRig(viaje.salida, o, viaje.fraccion, o);
    // El arco desaparece en los extremos incluso si se cambia de vista en pleno vuelo.
    o.el += Math.min(viaje.arco, Math.max(0, 1.47 - o.el));
    return o;
  }
  function resolverConfig(o, vista) {
    o.foco = undefined;
    var port = camera.aspect < 1;
    var fov = port ? 50 : 36;
    camObj.fov = fov;
    var az0 = port ? -0.6 : -0.62, el0 = port ? 0.62 : 0.42;
    if (port) {
      var H = hueco.H, arriba = clamp(hueco.vistasBottom + 8, 0, H * 0.5), abajo = clamp(hueco.panelTop - 6, H * 0.3, H);
      if (abajo - arriba < H * 0.22) arriba = Math.max(0, abajo - H * 0.22);
      // ronda 4: al bajar hacia la obra, la hoja sube y tapa la franja de arriba; entonces la piscina pasa (poco a
      // poco, según qué hueco es mayor) a la franja que queda entre el borde de abajo de la hoja y la tarjeta de
      // título de la obra (o la barra de contacto). Antes quedaban fotogramas de césped desenfocado
      var sup = hueco.panelTop - 6 - Math.max(hueco.vistasBottom + 8, 64);
      var bA = Math.max(hueco.panelBottom + 8, 64), bB = Math.min(hueco.introTop - 8, H - 84), inf = bB - bA;
      if (inf > H * 0.12) {
        var w = clamp((inf - sup) / (H * 0.16) + 0.5, 0, 1); w = w * w * (3 - 2 * w);
        arriba += (bA - arriba) * w; abajo += (Math.max(bB, bA + H * 0.22) - abajo) * w;
      }
      rC.x0 = -0.94; rC.x1 = 0.94; rC.y0 = ndcY(abajo); rC.y1 = ndcY(arriba);
    } else {
      // escritorio: a la izquierda del panel, algo baja, con el mar asomando arriba
      var W = hueco.W, libre = clamp(hueco.panelLeft - 16, W * 0.45, W);
      rC.x0 = -0.96; rC.x1 = 2 * libre / W - 1.04; rC.y0 = -0.92; rC.y1 = Math.min(0.44, ndcY(hueco.vistasBottom + 40));
    }
    encuadrar(o, ptsEncuadre, S.nPts, S.marco.dx, S.marco.dz + vista.tz, az0 + vista.az, clamp(el0 + vista.el, 0.04, 1.47), fov,
      -0.5 + vista.ty, rC, az0 + vista.azp, vista.dist);
    // «A ras de agua»: la cámara se mete en el vaso, a un palmo del agua, mirando hacia el solárium
    if (vista.agua > 0.001) {
      rig(rAg, az0 + vista.az, 0.035, Math.max(S.marco.L * 0.86, 3.2), S.marco.x0 + 0.35, S.marco.nivel + 0.06, S.marco.cz + 0.25, fov,
        // (ronda 6: en escritorio, el cuadro baja: con 0,14 la cabecera cortaba la sombrilla)
        (rC.x0 + rC.x1) / 2, port ? (rC.y0 + rC.y1) / 2 + 0.1 : -0.08);
      // ronda 5: con cascada, el plano mira hacia ella, al otro extremo del vaso (antes la dejaba a la espalda y
      // elegir «Con cascada» no cambiaba nada en esta vista); se funde con lo que tarda en aparecer
      var kCas = S.actual ? suave(0.15, 0.85, S.actual.casc || 0) : 0;
      if (kCas > 0.001) {
        rig(rAgC, az0 + vista.az + Math.PI, -0.03, Math.max(S.marco.L * 0.86, 3.2), S.marco.x0 + S.marco.L - 0.25, S.marco.nivel + 0.32, S.marco.cz, fov,
          (rC.x0 + rC.x1) / 2, port ? (rC.y0 + rC.y1) / 2 : 0.05);
        mezclarRig(rAg, rAgC, easeInOut(kCas), rAg);
      }
      dentroDelVaso(rAg, 0.3);
      mezclarRig(o, rAg, easeInOut(vista.agua), o);
    }
    // «Desde el mar» (ronda 5): su propio plano (rigMar). Arrastrando se gira en torno a su punto; pasado medio
    // radián, se funde con la órbita de siempre en ese mismo rumbo
    if (vista.mar > 0.001) {
      var daz = vista.az - VISTAS.mar.az; daz -= Math.round(daz / DOS_PI) * DOS_PI;
      var wM = easeInOut(vista.mar) * (1 - suave(0.5, 1.1, Math.abs(daz)));
      if (wM > 0.001) {
        rigMar(rMr, port, daz, vista.el - VISTAS.mar.el);
        rMr.az += Math.round((o.az - rMr.az) / DOS_PI) * DOS_PI;
        mezclarRig(o, rMr, wM, o);
      }
    }
    return o;
  }
  /* «Desde el mar» (ronda 5): de lado, desde la ladera junto al extremo del vaso que da al jardín (+x). El muro
     corre hacia el fondo con el borde del rebosadero, la lámina que cae y el canal; el agua del vaso asoma por
     encima del borde y el mar queda a la izquierda. Antes, de frente al muro desde el mar: el muro llenaba el
     cuadro y detrás asomaban la casa y la finca. Se coloca respecto al extremo del vaso y al borde de la terraza
     (vale para cualquier largo); la lente lleva el sujeto al hueco libre (a la izquierda del panel o entre las
     vistas y la hoja). daz, del: lo que se ha arrastrado desde la vista */
  function rigMar(o, port, daz, del) {
    var m = S.marco, zb = S.Z_BORDE, a = port ? AJ.marM : AJ.mar;
    var w = 1 - suave(0.15, 0.85, S.actual ? S.actual.inf || 0 : 1);
    var cx = m.x1 + a.cam[0], cy = a.cam[1], cz = zb + a.cam[2];
    var tx = m.x1 + a.tgt[0], ty = a.tgt[1], tz = zb + a.tgt[2];
    var dx = cx - tx, dy = cy - ty, dz = cz - tz, d = Math.hypot(dx, dy, dz);
    // en móvil, el sujeto en la franja libre entre las vistas y la hoja
    var sy = port ? clamp((rC.y0 + rC.y1) / 2, -0.6, 0.6) : 0;
    rig(o, Math.atan2(dx, -dz) + daz, clamp(Math.asin(dy / d) + del, -0.05, 0.7), d, tx, ty, tz, a.fov, 0, sy);
    o.foco = d * 0.75;
    // Sin rebosadero la toma lateral enseñaba principalmente el muro y medio vaso
    // quedaba bajo los controles. Subir sobre el pretil y encuadrar el agua en el hueco real.
    if (w > 0) {
      // En vertical, abrir la vista hacia la casa y el olivar por encima del
      // agua. El borde del vaso se mantiene por encima de la hoja de controles.
      const az = port ? 3.045 : 2.86, el = clamp((port ? 0.251 : 0.33) + del, 0.22, 1.24);
      const n = caja(m.x0 - (port ? 1.1 : 2.15), m.z0 - 0.35, m.x1 + 0.35, m.z1 + 0.45, 0, 0.4);
      encuadrar(rInterior, Z, n, 0, m.cz, az + daz, el, port ? 49 : 42, 0, rC, az, 1.12);
      rInterior.sy -= (port ? 0.167 : 0.12) * (1 - suave(0.35, 0.7, el));
      mezclarRig(o, rInterior, w, o);
    }
    return o;
  }
  /* La cámara de un rig, dentro del vaso con un margen (m): si se saldría (vasos largos y estrechos, p. ej. 11 × 4),
     se acerca al pivote por el mismo rumbo hasta quedar dentro; el pivote y la elevación no cambian */
  function dentroDelVaso(r, m) {
    var M = S.marco, ce = Math.cos(r.el), ox = Math.sin(r.az) * ce, oz = -Math.cos(r.az) * ce, t = r.dist;
    var xa = M.x0 + m, xb = M.x0 + M.L - m, za = M.cz - M.W / 2 + m, zb = M.cz + M.W / 2 - m;
    if (ox > 1e-4) t = Math.min(t, (xb - r.tx) / ox); else if (ox < -1e-4) t = Math.min(t, (xa - r.tx) / ox);
    if (oz > 1e-4) t = Math.min(t, (zb - r.tz) / oz); else if (oz < -1e-4) t = Math.min(t, (za - r.tz) / oz);
    r.dist = Math.max(t, 1.2);
    return r;
  }
  /* Obra: dos planos por fase (uno al empezar la faena y otro cuando ya se ve hecha) y una curva de Hermite
     con tangentes de Catmull-Rom que pasa por todos (giro, elevación, distancia, pivote, lente y desplazamiento
     de lente): la cámara no se para entre fases y nunca da saltos. Cada plano se encuadra con encuadrar(), así
     que sirve para cualquier medida del vaso y de la pantalla (en móvil, encima de la tarjeta).
     zona: qué se mantiene a la vista (caja en el mundo) · az, el: giro y elevación · dm: distancia relativa */
  var Z = [], rInterior = {};
  for (var iz = 0; iz < 12; iz++) Z.push(new THREE.Vector3());
  function caja(x0, z0, x1, z1, y0, y1) {
    var n = 0;
    [x0, x1].forEach(function (x) { [z0, z1].forEach(function (z) { [y0, y1].forEach(function (y) { Z[n++].set(x, y, z); }); }); });
    return n;
  }
  var KF = [
    // replanteo: el solar entero, luego a ras de cordel desde la esquina y al final el trazo completo
    { P: 0.04, az: -0.42, el: 0.9, dm: 1.12, zona: function (m) { return caja(m.x0 - 1.2, m.z0 - 1.2, m.x1 + 1.2, m.z1 + 1.2, 0, 0); } },
    { P: 0.5, az: -0.98, el: 0.36, dm: 1.0, zona: function (m) { return caja(m.x0 - 0.4, m.z0 - 0.4, m.x0 + m.L * 0.62, m.z1 + 0.3, 0, 0.45); } },
    { P: 0.9, az: -0.62, el: 0.72, dm: 1.0, zona: function (m) { return caja(m.x0 - 0.6, m.z0 - 0.6, m.x1 + 0.6, m.z1 + 0.6, 0, 0); } },
    // excavación: la máquina avanza de la zona de pie a la honda (rampa y polvo) y el hoyo terminado
    { P: 1.2, az: -1.02, el: 0.46, dm: 0.96, zona: function (m) { return caja(m.x0 - 0.3, m.z0 - 0.3, m.x1 + 2.8, m.z1 + 0.3, -m.D, 1.0); } },
    { P: 1.8, az: -0.55, el: 0.66, dm: 0.92, zona: function (m) { return caja(m.x0, m.z0, m.x1, m.z1, -m.D, 0); } },
    // ferralla: cerca, mirando al fondo armado y a la pared del fondo
    { P: 2.2, az: -0.3, el: 0.86, dm: 0.92, zona: function (m) { return caja(m.x0, m.z0, m.x0 + m.L * 0.6, m.z1, -m.D, 0); } },
    { P: 2.8, az: 0.18, el: 0.7, dm: 0.92, zona: function (m) { return caja(m.x0 + m.L * 0.35, m.z0, m.x1, m.z1, -m.D, 0); } },
    // gunitado: la boquilla y el frente húmedo (el frente sale de la zona de pie hacia P 3.2 y llega a la
    // honda hacia P 3.8; cada caja incluye la boquilla, que va 45 cm por detrás del frente)
    { P: 3.25, az: -0.25, el: 0.5, dm: 0.92, zona: function (m) { return caja(m.x0 - 0.9, m.z0 + m.W * 0.25, m.x0 + 2.4, m.z1 + 0.2, -m.D, 1.0); } },
    { P: 3.75, az: 0.15, el: 0.5, dm: 0.94, zona: function (m) { var xf = m.x0 + m.L * 0.8; return caja(xf - 1.6, m.z0 + m.W * 0.2, xf + 1.2, m.z1 + 0.2, -m.D, 1.0); } },
    // impermeabilización (el vaso entero, desde arriba y con el fondo al sol), el frente de las placas
    // de gresite de cerca y el vaso entero revestido
    { P: 4.22, az: -0.2, el: 0.66, dm: 0.95, zona: function (m) { return caja(m.x0 - 0.2, m.z0 - 0.2, m.x1 + 0.2, m.z1 + 0.2, -m.D, 0.2); } },
    { P: 4.6, az: -0.32, el: 0.5, dm: 0.9, zona: function (m) { return caja(m.x0 - 0.3, m.z0, m.x0 + m.L * 0.45, m.z1, -m.D * 0.8, 0.2); } },
    { P: 4.92, az: 0.3, el: 0.56, dm: 0.96, zona: function (m) { return caja(m.x0, m.z0, m.x1, m.z1, -m.D, 0); } },
    // Coronación y depuración. Abrir el plano durante el montaje para que la caseta entre
    // en cuadro y empezar el giro hacia la manguera antes de que baje el tejadillo.
    { P: 5.2, az: 0.65, el: 0.46, dm: 0.95, zona: function (m) { return caja(m.x0 - 0.6, m.z0 - 0.6, m.x1 + 0.6, m.z1 + 0.6, -0.4, 0.3); } },
    { P: 5.54, az: 0.89, el: 0.48, dm: 1.03, zona: function (m) { return caja(-13.55, Math.min(m.z0, -8.2), m.x1 + 0.4, m.z1 + 0.2, 0, 1.5); } },
    { P: 5.8, az: 0.52, el: 0.515, dm: 1.04, zona: function (m) { return caja(-13.55, Math.min(m.z0, -8.2), m.x1 + 0.4, m.z1 + 0.2, 0, 1.95); } },
    // llenado: a ras de la manguera y luego el agua ya clara
    { P: 6.3, az: -0.74, el: 0.47, dm: 0.95, zona: function (m) { var xb = m.x0 + Math.min(1.4, m.L * 0.2); return caja(xb - 1.2, m.z0 - 0.6, xb + 2.4, m.z0 + 1.8, -0.6, 0.4); } },
    { P: 6.8, az: -0.62, el: 0.42, dm: 0.95, zona: function (m) { return caja(m.x0 - 0.4, m.z0 - 0.4, m.x1 + 0.4, m.z1 + 0.4, -0.2, 0.2); } },
    // primer chapuzón: a ras de agua (plano propio, ver rigAgua)
    { P: 7.12, agua: 0 },
    { P: 7.9, agua: 1 }
  ];
  var rK = KF.map(function () { return {}; }), vChap = new THREE.Vector3();
  function rigAgua(o, m, deriva) {
    // cámara dentro del vaso, a 7,5 cm del agua, mirando a donde cae el flotador (hacia la zona honda y el
    // muro del fondo): las tumbonas del solárium quedan detrás
    var port = camera.aspect < 1;
    var pc = S.puntoChapuzon ? S.puntoChapuzon(S.U.uTime.value, vChap) : vChap.set(m.x0 + m.L * 0.62, 0, m.cz - m.W * 0.08);
    // a 2,15 m del punto de caída (2,05 m en vertical), hacia la zona de pie y algo de lado; sin salir del vaso
    // (ronda 4: más cerca, a 2,6 y 2,3 m el chapuzón ocupaba muy poco cuadro)
    var dC = (port ? 2.05 : 2.15) + 0.35 * deriva;
    var sx = Math.max(m.x0 + 0.3, pc.x - dC * 0.94), sz = clamp(pc.z + dC * (0.34 - 0.08 * deriva), m.z0 + 0.3, m.z1 - 0.3);
    var tx = pc.x, tz = pc.z, ty = m.nivelAgua + 0.2 + 0.05 * deriva;
    var py = m.nivelAgua + 0.075 + 0.02 * deriva;
    var dx = sx - tx, dz = sz - tz, dy = py - ty, d = Math.hypot(dx, dy, dz);
    var fov = port ? 62 : 44;
    rig(o, Math.atan2(dx, -dz), Math.asin(dy / d), d, tx, ty, tz, fov, (rO.x0 + rO.x1) / 2, port ? (rO.y0 + rO.y1) / 2 + 0.06 : (rO.y0 + rO.y1) / 2 + 0.1);
    o.foco = d;
    return o;
  }
  function evaluarKF(i, port, fov) {
    var k = KF[i], o = rK[i], m = S.marco;
    if (k.agua !== undefined) return rigAgua(o, m, k.agua);
    var n = k.zona(m), cx = 0, cz = 0;
    for (var j = 0; j < n; j++) { cx += Z[j].x; cz += Z[j].z; }
    encuadrar(o, Z, n, cx / n, cz / n, k.az, k.el, fov, -0.4, rO, k.az, k.dm * (port ? 1.08 : 1));
    o.foco = o.dist;
    return o;
  }
  var CLAVES = ['az', 'el', 'dist', 'tx', 'ty', 'tz', 'fov', 'sx', 'sy', 'foco'];
  /* Hermite con tangentes de Catmull-Rom para nudos no uniformes: m_i = (p[i+1] − p[i−1]) / (P[i+1] − P[i−1]),
     limitadas como en la interpolación monótona de Fritsch y Carlson (1980): sin pasarse de la clave (de un
     plano general a uno a ras de agua la distancia caía por debajo de la del plano de llegada) */
  function hermite(p0, p1, p2, p3, t0, t1, t2, t3, P) {
    var h = t2 - t1, u = (P - t1) / h, u2 = u * u, u3 = u2 * u;
    var m1 = (p2 - p0) / Math.max(t2 - t0, 1e-4) * h, m2 = (p3 - p1) / Math.max(t3 - t1, 1e-4) * h;
    var d = p2 - p1;
    if (Math.abs(d) < 1e-9) { m1 = 0; m2 = 0; } else {
      if (m1 * d <= 0) m1 = 0;
      if (m2 * d <= 0) m2 = 0;
      var a = m1 / d, b = m2 / d, q = a * a + b * b;
      if (q > 9) { var k = 3 / Math.sqrt(q); m1 = k * a * d; m2 = k * b * d; }
    }
    return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2;
  }
  function rigObra(o, P, rebobina) {
    var port = camera.aspect < 1;
    var fov = port ? 50 : 36;
    camObj.fov = fov;
    if (port) { rO.x0 = -0.94; rO.x1 = 0.94; rO.y0 = ndcY(hueco.H - 450); rO.y1 = ndcY(74); }
    else { rO.x0 = AJ.obra.x0; rO.x1 = AJ.obra.x1; rO.y0 = AJ.obra.y0; rO.y1 = AJ.obra.y1; }
    var n = KF.length, i = 0;
    if (rebobina !== undefined && rebobina < 1) return rigRebobinado(o, rebobina, port, fov);
    P = clamp(P, KF[0].P, KF[n - 1].P);
    while (i < n - 2 && P > KF[i + 1].P) i++;
    var a = Math.max(i - 1, 0), b = i, c = i + 1, d = Math.min(i + 2, n - 1);
    var A = evaluarKF(a, port, fov), B = evaluarKF(b, port, fov), Cc = evaluarKF(c, port, fov), D = evaluarKF(d, port, fov);
    var ta = KF[a].P - (a === b ? 1 : 0), tb = KF[b].P, tc = KF[c].P, td = KF[d].P + (d === c ? 1 : 0);
    CLAVES.forEach(function (k) { o[k] = hermite(A[k], B[k], Cc[k], D[k], ta, tb, tc, td, P); });
    o.agua = clamp((P - 6.85) / 0.27, 0, 1);
    return o;
  }
  /* Rebobinado: del configurador a una vista alta del jardín, donde la piscina terminada se «desconstruye»
     hacia atrás (obra.js con P de 8 a 0, bucle.js), y de ahí al primer plano del replanteo */
  var rVista = {}, rCfgReb = {};
  function rigRebobinado(o, r, port, fov) {
    var m = S.marco;
    var n = caja(m.x0 - 3.2, m.z0 - 2.2, m.x1 + 1.6, Math.min(m.z1 + 1.0, 4), 0, 0);
    encuadrar(rVista, Z, n, (m.x0 + m.x1) / 2 - 0.8, m.cz, -0.5, 0.82, fov, -0.4, rO, -0.5, port ? 1.15 : 1.05);
    rVista.foco = rVista.dist;
    rigConfig(rCfgReb); rCfgReb.foco = rCfgReb.dist;
    var p0 = evaluarKF(0, port, fov);
    if (r < 0.32) mezclarRig(rCfgReb, rVista, easeInOut(r / 0.32), o);
    else if (r < 0.78) mezclarRig(rVista, rVista, 0, o);
    else mezclarRig(rVista, p0, easeInOut((r - 0.78) / 0.22), o);
    o.foco = o.dist; o.agua = 0;
    return o;
  }
  /* Portada: un respiro de cámara (unos centímetros y décimas de grado) para que la escena no parezca una
     foto; con movimiento reducido o el reloj congelado, quieta en su fotograma */
  // respiración de la cámara de portada; k la sube desde 0 al acabar la entrada (el póster no la lleva)
  function micro(o, t, k = 1) {
    // Traslación casi paralela al sensor. El primer término desplaza cámara y
    // objetivo juntos y el segundo compensa solo parte del movimiento.
    var lateral = k * (0.067 * Math.sin(t * 0.23) + 0.013 * Math.sin(t * 0.57 + 1.7));
    o.tx += Math.cos(o.az) * lateral;
    o.tz += Math.sin(o.az) * lateral;
    o.ty += k * (0.018 * Math.sin(t * 0.29 + 0.7) + 0.005 * Math.sin(t * 0.83));
    o.az += k * 0.008 * Math.sin(t * 0.18 + 0.3);
    o.el += k * 0.0025 * Math.sin(t * 0.33 + 0.6);
    o.dist += k * 0.053 * Math.sin(t * 0.21 + 2.1);
    return o;
  }
  function aplicarRig(r) {
    var cosE = Math.cos(r.el);
    camObj.tgt.set(r.tx, r.ty, r.tz);
    camObj.pos.set(r.tx + Math.sin(r.az) * cosE * r.dist, r.ty + Math.sin(r.el) * r.dist, r.tz - Math.cos(r.az) * cosE * r.dist);
    camObj.fov = r.fov; camObj.sx = r.sx; camObj.sy = r.sy;
  }
  /* Solo para QA (capturas de detalle): ?camara=px,py,pz,tx,ty,tz[,fov] fija la cámara */
  var CAM_QA = (function () {
    var v = (new URLSearchParams(location.search).get('camara') || '').split(',').map(Number);
    return v.length >= 6 && v.every(Number.isFinite) ? v : null;
  })();
  function actualizarCamara(dt, instantaneo) {
    // en un viaje entre vistas el rig ya va suavizado por tiempo: sin el segundo filtro (cortaba en cuerda)
    var k = instantaneo || S.viajeVista ? 1 : 1 - Math.exp(-dt * 7);
    cam.pos.lerp(camObj.pos, k); cam.tgt.lerp(camObj.tgt, k);
    cam.fov = lerp(cam.fov, camObj.fov, k); cam.sx = lerp(cam.sx, camObj.sx, k); cam.sy = lerp(cam.sy, camObj.sy, k);
    if (cam.pos.y < (S.camMinY ?? 0.12)) cam.pos.y = S.camMinY ?? 0.12;
    const cq = S.camQA || CAM_QA;   // (S.camQA: lo mismo desde la consola con ?debug)
    if (cq) { cam.pos.set(cq[0], cq[1], cq[2]); cam.tgt.set(cq[3], cq[4], cq[5]); cam.fov = cq[6] || 40; cam.sx = cq[7] || 0; cam.sy = cq[8] || 0; }
    camera.position.copy(cam.pos);
    camera.fov = cam.fov;
    camera.lookAt(cam.tgt);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = -cam.sx;
    camera.projectionMatrix.elements[9] = -cam.sy;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    S.distanciaFoco = cam.pos.distanceTo(cam.tgt);
  }

  /* Vistas del configurador y giro con el ratón o el dedo */
  var VISTAS = {
    jardin: { az: 0, el: 0, dist: 1, ty: 0, tz: 0, agua: 0, mar: 0 },
    arriba: { az: 0.62, el: 0.92, dist: 1.05, ty: 0.3, tz: 0, agua: 0, mar: 0 },
    agua: { az: 1.92, el: -0.3, dist: 1, ty: 0, tz: 0, agua: 1, mar: 0 }, // dentro del vaso, mirando al solárium y al mar
    // desde el mar: la órbita llega por el lado del mar y se funde con su plano propio (rigMar)
    mar: { az: 3.3, el: -0.19, dist: 1.0, ty: 0.9, tz: 1.0, agua: 0, mar: 1 }
  };
  var DOS_PI = Math.PI * 2;
  doc.addEventListener('aqf:vista', function (e) {
    var v = VISTAS[e.detail] || VISTAS.jardin;
    // el giro más corto hasta la vista elegida
    var d = vista.az - v.az; d -= Math.round(d / DOS_PI) * DOS_PI;
    vista.az = v.az + d;
    d = vista.azp - v.az; vista.azp = v.az + d - Math.round(d / DOS_PI) * DOS_PI;
    vistaObj.az = vistaObj.azp = v.az; vistaObj.el = v.el; vistaObj.dist = v.dist; vistaObj.ty = v.ty; vistaObj.tz = v.tz; vistaObj.agua = v.agua; vistaObj.mar = v.mar;
    // con los botones, un viaje por tiempo (de 1,35 a 2,3 s según el giro) en las coordenadas del
    // rig: la cámara rodea la piscina en arco, arranca y frena suave; el arrastre sigue con su filtro
    var desde = {}, hasta = {};
    CLAVES_VISTA.forEach(function (c) { desde[c] = vista[c]; hasta[c] = vistaObj[c]; });
    var giro = Math.max(Math.abs(hasta.az - desde.az), Math.abs(hasta.el - desde.el) * 1.6, Math.abs(hasta.agua - desde.agua) * 1.2, Math.abs(hasta.mar - desde.mar) * 1.8);
    S.viajeVista = giro > 0.01 ? {
      desde, hasta, salida: rB.dist ? { ...rB } : null, fraccion: 0, arco: 0,
      t0: performance.now(), dur: clamp(1020 + 420 * giro, 1350, 2300)
    } : null;
    S.despertar();
    if (S.marcarActividad) S.marcarActividad();
  });
  var CLAVES_VISTA = ['az', 'azp', 'el', 'dist', 'ty', 'tz', 'agua', 'mar'];
  var arrastre = null;
  lienzo.addEventListener('pointerdown', function (e) {
    if (!S.enConfig) return;
    arrastre = { x: e.clientX, y: e.clientY, id: e.pointerId, tipo: e.pointerType };
    try { lienzo.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ }
    escenario.classList.add('arrastrando');
  });
  lienzo.addEventListener('pointermove', function (e) {
    if (!arrastre || e.pointerId !== arrastre.id) return;
    var dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y;
    arrastre.x = e.clientX; arrastre.y = e.clientY;
    if (S.viajeVista && (dx || dy)) { S.viajeVista = null; vistaObj.agua = vista.agua > 0.5 ? 1 : 0; vistaObj.mar = vista.mar > 0.5 ? 1 : 0; }   // el dedo manda
    vistaObj.az += dx * 0.0065; // vuelta completa: también se puede mirar desde el mar
    if (arrastre.tipo === 'mouse') vistaObj.el = clamp(vistaObj.el + dy * 0.004, -0.46, 0.95);
    S.despertar();
  });
  function soltar() { arrastre = null; escenario.classList.remove('arrastrando'); }
  lienzo.addEventListener('pointerup', soltar);
  lienzo.addEventListener('pointercancel', soltar);
  Object.assign(S, { vista, vistaObj, rA, rB, rM, hueco });
}
