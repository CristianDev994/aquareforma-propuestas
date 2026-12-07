/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · camara.js
   Cámara: encuadre automático en el hueco libre (portada, configurador, obra), vistas del
   configurador y giro con el ratón o el dedo.
   ========================================================================== */
import * as THREE from 'three';
import { clamp, easeInOut, lerp, suave } from './base.js';

export function crearCamara(S) {
  const { camera, doc, esMovil, escenario, lienzo, ptsEncuadre, ptsVaso } = S;
  Object.assign(S, { mezclarRig, rigPortada, rigConfig, rigObra, aplicarRig, actualizarCamara });
  /* ----------------------------------------------------------- cámara */
  var vista = { az: 0, azp: 0, el: 0, dist: 1, ty: 0, tz: 0, agua: 0 }, vistaObj = { az: 0, azp: 0, el: 0, dist: 1, ty: 0, tz: 0, agua: 0 };
  var cam = { pos: new THREE.Vector3(-8, 4, -14), tgt: new THREE.Vector3(0, 0, 1), fov: 36, sx: 0, sy: 0 };
  var camObj = { pos: new THREE.Vector3(), tgt: new THREE.Vector3(), fov: 36, sx: 0, sy: 0 };
  S.entrada = S.RM ? 1 : 0;

  function rig(o, az, el, dist, tx, ty, tz, fov, sx, sy) {
    o.az = az; o.el = el; o.dist = dist; o.tx = tx; o.ty = ty; o.tz = tz; o.fov = fov; o.sx = sx; o.sy = sy; return o;
  }
  function mezclarRig(a, b, t, o) {
    ['az', 'el', 'dist', 'tx', 'ty', 'tz', 'fov', 'sx', 'sy'].forEach(function (k) { o[k] = lerp(a[k], b[k], t); });
    return o;
  }
  var rA = {}, rB = {}, rM = {}, rAg = {}, rO1 = {}, rO2 = {};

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

  /* Portada: en escritorio, la piscina a la derecha del titular (el solárium puede salirse por el borde);
     en móvil, debajo de los botones */
  // encuadres ajustados a ojo (giro, elevación, lente y rectángulo de pantalla que ocupa la piscina)
  var AJ = {
    portada: { az: -0.5, el: 0.34, fov: 30, ty: -0.3, x0: -0.06, x1: 1.0, y0: -0.98, y1: 0.2, dm: 1 },
    portadaM: { az: -0.52, el: 0.42, fov: 50, ty: -0.4, dm: 1 },
    obra: { x0: -0.2, x1: 1.0, y0: -0.88, y1: 0.5 }
  };
  function rigPortada(o) {
    var port = camera.aspect < 1, a;
    if (port) {
      a = AJ.portadaM;
      camObj.fov = a.fov;
      rP.x0 = -0.95; rP.x1 = 0.95;
      rP.y0 = ndcY(hueco.H - 80); rP.y1 = Math.max(ndcY(hueco.textoBottom + 12), rP.y0 + 0.5);
      return encuadrar(o, ptsEncuadre, S.nPts, S.marco.dx, S.marco.dz, a.az, a.el, a.fov, a.ty, rP, a.az, a.dm);
    }
    a = AJ.portada;
    camObj.fov = a.fov;
    rP.x0 = esMovil() ? Math.max(a.x0, 0.1) : a.x0; rP.x1 = a.x1; rP.y0 = a.y0; rP.y1 = a.y1;
    return encuadrar(o, ptsEncuadre, S.nPts, S.marco.dx, S.marco.dz, a.az, a.el, a.fov, a.ty, rP, a.az, a.dm);
  }
  /* Configurador: la piscina se encuadra en el hueco libre, encima de la hoja (móvil) o a su izquierda (escritorio) */
  var hueco = { panelTop: 0, panelLeft: 0, vistasBottom: 0, textoBottom: 0, H: 1, W: 1 };
  function rigConfig(o) {
    var port = camera.aspect < 1;
    var fov = port ? 50 : 36;
    camObj.fov = fov;
    var az0 = port ? -0.6 : -0.62, el0 = port ? 0.62 : 0.42;
    if (port) {
      var H = hueco.H, arriba = clamp(hueco.vistasBottom + 8, 0, H * 0.5), abajo = clamp(hueco.panelTop - 6, H * 0.3, H);
      if (abajo - arriba < H * 0.22) arriba = Math.max(0, abajo - H * 0.22);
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
        (rC.x0 + rC.x1) / 2, port ? (rC.y0 + rC.y1) / 2 + 0.1 : 0.14);
      mezclarRig(o, rAg, easeInOut(vista.agua), o);
    }
    return o;
  }
  /* Obra: una cámara por fase, siempre desde el jardín (la casa queda detrás).
     Hasta la coronación se encuadra el vaso; después, el pavimento con el solárium.
     d > 1 abre el plano; d < 1 lo acerca. */
  var KF = [
    { az: -0.3, el: 1.02, d: 1.3 },
    { az: -0.78, el: 0.55, d: 1.2 },
    { az: -0.22, el: 0.66, d: 1.0 },
    { az: 0.32, el: 0.55, d: 1.0 },
    { az: 0.1, el: 0.52, d: 0.98 },
    { az: -0.95, el: 0.4, d: 1.0 },
    { az: -0.5, el: 0.34, d: 0.92 },
    { az: -0.42, el: 0.28, d: 0.92 }
  ];
  function rigObra(o, P) {
    var port = camera.aspect < 1;
    var fov = port ? 50 : 36;
    camObj.fov = fov;
    var k = Math.min(Math.floor(P), 7), fr = P - k;
    var a = KF[k], b = KF[Math.min(k + 1, 7)];
    var t = easeInOut(suave(0.55, 1, fr));
    if (k >= 7) t = 0;
    if (port) { rO.x0 = -0.94; rO.x1 = 0.94; rO.y0 = ndcY(hueco.H - 450); rO.y1 = ndcY(74); }
    else { rO.x0 = AJ.obra.x0; rO.x1 = AJ.obra.x1; rO.y0 = AJ.obra.y0; rO.y1 = AJ.obra.y1; }
    var az = lerp(a.az, b.az, t), el = lerp(a.el, b.el, t), dm = lerp(a.d, b.d, t) * (port ? 1.1 : 1);
    var mezcla = suave(4.55, 5.7, P);
    encuadrar(rO1, ptsVaso, 4, 0, S.marco.cz, az, el, fov, -0.6, rO, az, dm);
    if (mezcla <= 0) return mezclarRig(rO1, rO1, 0, o);
    encuadrar(rO2, ptsEncuadre, S.nPts, S.marco.dx, S.marco.dz, az, el, fov, -0.4, rO, az, dm);
    return mezclarRig(rO1, rO2, mezcla, o);
  }
  function aplicarRig(r) {
    var cosE = Math.cos(r.el);
    camObj.tgt.set(r.tx, r.ty, r.tz);
    camObj.pos.set(r.tx + Math.sin(r.az) * cosE * r.dist, r.ty + Math.sin(r.el) * r.dist, r.tz - Math.cos(r.az) * cosE * r.dist);
    camObj.fov = r.fov; camObj.sx = r.sx; camObj.sy = r.sy;
  }
  function actualizarCamara(dt, instantaneo) {
    var k = instantaneo ? 1 : 1 - Math.exp(-dt * 7);
    cam.pos.lerp(camObj.pos, k); cam.tgt.lerp(camObj.tgt, k);
    cam.fov = lerp(cam.fov, camObj.fov, k); cam.sx = lerp(cam.sx, camObj.sx, k); cam.sy = lerp(cam.sy, camObj.sy, k);
    if (cam.pos.y < 0.12) cam.pos.y = 0.12;
    camera.position.copy(cam.pos);
    camera.fov = cam.fov;
    camera.lookAt(cam.tgt);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = -cam.sx;
    camera.projectionMatrix.elements[9] = -cam.sy;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  /* Vistas del configurador y giro con el ratón o el dedo */
  var VISTAS = {
    jardin: { az: 0, el: 0, dist: 1, ty: 0, tz: 0, agua: 0 },
    arriba: { az: 0.62, el: 0.92, dist: 1.05, ty: 0.3, tz: 0, agua: 0 },
    agua: { az: 1.92, el: -0.3, dist: 1, ty: 0, tz: 0, agua: 1 }, // dentro del vaso, mirando al solárium y al mar
    mar: { az: 3.3, el: -0.2, dist: 1.0, ty: -0.45, tz: 1.0, agua: 0 } // desde el mar: se ve el desborde y la casa al fondo
  };
  var DOS_PI = Math.PI * 2;
  doc.addEventListener('aqf:vista', function (e) {
    var v = VISTAS[e.detail] || VISTAS.jardin;
    // el giro más corto hasta la vista elegida
    var d = vista.az - v.az; d -= Math.round(d / DOS_PI) * DOS_PI;
    vista.az = v.az + d;
    d = vista.azp - v.az; vista.azp = v.az + d - Math.round(d / DOS_PI) * DOS_PI;
    vistaObj.az = vistaObj.azp = v.az; vistaObj.el = v.el; vistaObj.dist = v.dist; vistaObj.ty = v.ty; vistaObj.tz = v.tz; vistaObj.agua = v.agua;
    S.despertar();
  });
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
    vistaObj.az += dx * 0.0065; // vuelta completa: también se puede mirar desde el mar
    if (arrastre.tipo === 'mouse') vistaObj.el = clamp(vistaObj.el + dy * 0.004, -0.46, 0.95);
    S.despertar();
  });
  function soltar() { arrastre = null; escenario.classList.remove('arrastrando'); }
  lienzo.addEventListener('pointerup', soltar);
  lienzo.addEventListener('pointercancel', soltar);
  Object.assign(S, { vista, vistaObj, rA, rB, rM, hueco });
}
