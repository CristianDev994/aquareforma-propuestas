/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · reflejo.js
   Reflejo plano de la lámina (niveles 2 y 3, a media resolución): la escena vista desde la cámara
   reflejada en el plano del agua, recortada por ese plano con el plano cercano oblicuo de Eric Lengyel
   («Oblique View Frustum Depth Projection and Clipping», Journal of Game Development 1(2), 2005), la misma
   cuenta que usa Reflector.js de three.js (MIT). Código propio.
   - Solo capa 0: la lámina, el fondo del cielo, el mar, el halo y las gotas van en la capa 1 (la cámara
     principal ve las dos). El fondo se queda en alfa 0 y el agua pone ahí el entorno HDR (cubo de cielo.js):
     el cielo del reflejo es luz de escena, no el JPG ya revelado del fondo.
   - La cámara principal lleva desplazamiento de lente (encuadre): en la reflejada el horizontal cambia de
     signo, porque su eje x queda invertido respecto al del espejo.
   - matriz: de mundo a coordenadas de la textura (antes del recorte oblicuo, que solo toca la fila z).
   - Solo donde hace falta: si la lámina ocupa menos del 8 % de la pantalla (desde el mar, de lejos) no se
     pinta (el agua refleja el cubo de cielo, que de lejos no se distingue) y, si se pinta, solo dentro del
     rectángulo que ocupa la lámina vista desde la cámara reflejada, con un margen para las ondas (scissor).
     Un punto de la lámina y su reflejo a lo largo de R caen en el mismo píxel de la cámara reflejada: el agua
     solo lee la textura dentro de ese rectángulo. Desde el mar costaba 1,6 ms de 4,9 (revisión de la ronda 2).
   ========================================================================== */
import * as THREE from 'three';

export function crearReflejo(S) {
  const { renderer, scene, camera, nivel } = S;
  if (nivel < 2) return null;
  const rt = new THREE.WebGLRenderTarget(2, 2, {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, generateMipmaps: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter
  });
  rt.texture.name = 'reflejoAQF';
  const cam = new THREE.PerspectiveCamera();
  cam.layers.set(0);
  const matriz = new THREE.Matrix4(), plano = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  const tam = new THREE.Vector2(), dir = new THREE.Vector3(), arriba = new THREE.Vector3(), objetivo = new THREE.Vector3();
  const N = new THREE.Vector3(0, 1, 0), P0 = new THREE.Vector3(), colorPrevio = new THREE.Color();
  const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  let activo = true, escala = 0.5;
  const esq = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], pv = new THREE.Vector4();
  // rectángulo (NDC) que ocupa la lámina vista desde la cámara c; null si alguna esquina queda detrás
  function rectLamina(c, m, h, r) {
    const z1 = Math.max(m.z1, S.matAgua ? S.matAgua.uniforms.uBordes.value.w : m.z1);
    esq[0].set(m.x0, h, m.z0); esq[1].set(m.x1, h, m.z0); esq[2].set(m.x0, h, z1); esq[3].set(m.x1, h, z1);
    r.x0 = r.y0 = 1e9; r.x1 = r.y1 = -1e9;
    for (let i = 0; i < 4; i++) {
      pv.set(esq[i].x, esq[i].y, esq[i].z, 1).applyMatrix4(c.matrixWorldInverse).applyMatrix4(c.projectionMatrix);
      if (pv.w <= 0.05) return null;
      const x = pv.x / pv.w, y = pv.y / pv.w;
      r.x0 = Math.min(r.x0, x); r.x1 = Math.max(r.x1, x); r.y0 = Math.min(r.y0, y); r.y1 = Math.max(r.y1, y);
    }
    r.x0 = Math.max(r.x0, -1); r.y0 = Math.max(r.y0, -1); r.x1 = Math.min(r.x1, 1); r.y1 = Math.min(r.y1, 1);
    return r.x1 > r.x0 && r.y1 > r.y0 ? r : { x0: 0, x1: 0, y0: 0, y1: 0 };
  }
  const rP = { x0: 0, x1: 0, y0: 0, y1: 0 }, rR = { x0: 0, x1: 0, y0: 0, y1: 0 };
  let fraccion = 1, pintando = true, saltar = false, valido = false;

  function render() {
    const m = S.marco;
    if (!activo || !m) return false;
    const h = m.nivelAgua;
    if (camera.position.y <= h + 0.01) return false;
    // ¿cuánto de la pantalla es lámina? (rectángulo envolvente de sus cuatro esquinas, en la cámara principal)
    camera.updateMatrixWorld();
    const rp = rectLamina(camera, m, h, rP);
    fraccion = rp ? (rp.x1 - rp.x0) * (rp.y1 - rp.y0) / 4 : 1;
    pintando = pintando ? fraccion >= 0.07 : fraccion >= 0.09;   // con histéresis: el agua no parpadea en el umbral
    if (!pintando) { valido = false; return false; }
    renderer.getDrawingBufferSize(tam);
    const w = Math.max(2, Math.round(tam.x * escala)), hh = Math.max(2, Math.round(tam.y * escala));
    if (rt.width !== w || rt.height !== hh) { rt.setSize(w, hh); valido = false; }
    // ronda 3 (CPU del móvil: el reflejo son 60-100 llamadas de dibujo): en el móvil se repinta un fotograma sí y
    // otro no; entre medias el agua usa el anterior con su matriz (van juntos, así que no se descuadra: solo llega
    // un fotograma tarde, y las ondas lo deforman igual). Con el reloj congelado (capturas), siempre
    if (S.calidad.movil && !(S.reloj && S.reloj.congelado)) {
      saltar = !saltar;
      if (saltar && valido) return true;
    }

    // cámara reflejada: posición, dirección y eje vertical, reflejados en el plano y = h
    camera.updateMatrixWorld();
    cam.position.copy(camera.position); cam.position.y = 2 * h - camera.position.y;
    camera.getWorldDirection(dir); dir.y = -dir.y;
    arriba.setFromMatrixColumn(camera.matrixWorld, 1); arriba.y = -arriba.y;
    cam.up.copy(arriba);
    objetivo.copy(cam.position).add(dir);
    cam.lookAt(objetivo);
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    cam.projectionMatrix.elements[8] = -cam.projectionMatrix.elements[8];
    matriz.copy(BIAS).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);

    // plano cercano oblicuo: nada de lo que queda bajo el agua entra en el reflejo
    P0.set(0, h, 0);
    plano.setFromNormalAndCoplanarPoint(N, P0).applyMatrix4(cam.matrixWorldInverse);
    clip.set(plano.normal.x, plano.normal.y, plano.normal.z, plano.constant);
    const e = cam.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - 0.003; e[14] = clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

    // recorte al rectángulo de la lámina en la cámara reflejada (con un 6 % de margen para las ondas); se borra
    // la textura entera (borrar es casi gratis): lo que las ondas lleven fuera del recorte cae en alfa 0 y el
    // agua pone ahí el cubo de cielo, nunca un reflejo viejo
    const rr = rectLamina(cam, m, h, rR);
    const rtPrevio = renderer.getRenderTarget(), alfaPrevio = renderer.getClearAlpha();
    renderer.getClearColor(colorPrevio);
    rt.scissorTest = false;
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, false);
    if (rr) {
      const mx = 0.12, x0 = Math.max(0, (rr.x0 + 1 - mx) / 2), x1 = Math.min(1, (rr.x1 + 1 + mx) / 2);
      const y0 = Math.max(0, (rr.y0 + 1 - mx) / 2), y1 = Math.min(1, (rr.y1 + 1 + mx) / 2);
      rt.scissor.set(Math.floor(x0 * w), Math.floor(y0 * hh), Math.ceil((x1 - x0) * w) + 1, Math.ceil((y1 - y0) * hh) + 1);
      rt.scissorTest = true;
      renderer.setRenderTarget(rt);   // aplica el recorte
    }
    renderer.render(scene, cam);
    valido = true;
    rt.scissorTest = false;
    renderer.setRenderTarget(rtPrevio);
    renderer.setClearColor(colorPrevio, alfaPrevio);
    return true;
  }
  S.reflejo = {
    render, textura: rt.texture, matriz,
    get activo() { return activo; }, set activo(v) { activo = !!v; },
    get fraccion() { return fraccion; },
    set escala(v) { escala = v; },
    liberar() { rt.dispose(); }
  };
  return S.reflejo;
}
