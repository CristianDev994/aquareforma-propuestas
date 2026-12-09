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

  function render() {
    const m = S.marco;
    if (!activo || !m) return false;
    const h = m.nivelAgua;
    if (camera.position.y <= h + 0.01) return false;
    renderer.getDrawingBufferSize(tam);
    const w = Math.max(2, Math.round(tam.x * escala)), hh = Math.max(2, Math.round(tam.y * escala));
    if (rt.width !== w || rt.height !== hh) rt.setSize(w, hh);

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

    const rtPrevio = renderer.getRenderTarget(), alfaPrevio = renderer.getClearAlpha();
    renderer.getClearColor(colorPrevio);
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, false);
    renderer.render(scene, cam);
    renderer.setRenderTarget(rtPrevio);
    renderer.setClearColor(colorPrevio, alfaPrevio);
    return true;
  }
  S.reflejo = {
    render, textura: rt.texture, matriz,
    get activo() { return activo; }, set activo(v) { activo = !!v; },
    set escala(v) { escala = v; },
    liberar() { rt.dispose(); }
  };
  return S.reflejo;
}
