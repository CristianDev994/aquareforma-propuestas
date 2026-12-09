/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · luces.js
   Noche con LED (niveles 2 y 3): focos (SpotLight de three.js con «cookie», su .map) que salen de la lámina
   y proyectan sobre la tela de la sombrilla, el pretil del fondo y el tronco de la palmera las cáusticas de
   la propia piscina (causticas.js, renderFocos), como hace la luz de los focos del vaso al salir por el agua
   rizada. Cada uno va con un foco del vaso y se enciende con él (encendido secuencial: bucle.js).
   Sin sombras: desde three r150 el cookie de un SpotLight no necesita castShadow (WebGLLights calcula su
   matriz igualmente). De día (o sin LED) no se dibujan (visible = false: así los sombreadores con luz no los
   recorren); de noche se hacen visibles todos a la vez y el encendido en corro va solo en la intensidad.
   three mete el número de focos visibles en la clave de cada programa: si se hicieran visibles de uno en
   uno, cada recuento intermedio (1 y 2) compilaría otro juego entero de programas en pleno corro (ronda 4:
   dos parones de unos 5 s en escritorio al marcar «Luces LED»). Solo existen los recuentos 0 y N, y los dos
   se compilan antes (render.js, precalentar). En móvil, dos (sombrilla y pretil).
   Código propio.
   ========================================================================== */
import * as THREE from 'three';

export function crearFocosLed(S) {
  const { scene, nivel, U } = S;
  S.focosLed = null;
  if (nivel < 2 || !S.causticas) return null;
  // foco del vaso al que va ligado, intensidad (cd), apertura (rad) y penumbra
  // ronda 3 (jerarquía de noche): el cookie del pretil se leía como una banda de neón y en el tronco de la
  // palmera quedaba una raya blanca; ahora son reflejos suaves, por debajo del brillo del vaso
  const DEF = [
    { foco: 0, I: 12, ang: 0.5, pen: 1 },    // tela de la sombrilla (solárium, lado -x)
    { foco: 1, I: 8, ang: 0.8, pen: 1 },     // pretil del fondo, detrás del vaso
    { foco: 2, I: 14, ang: 0.42, pen: 1 }    // tronco de la palmera grande
  ].slice(0, S.calidad && S.calidad.movil ? 2 : 3);
  // la luz que sale del agua es más blanca que la del foco (el cian puro vuelve verde lima lo amarillo)
  const color = new THREE.Color().copy(U.uLedCol.value).lerp(new THREE.Color(1, 1, 1), 0.45);
  const luces = DEF.map(function () {
    const l = new THREE.SpotLight(color, 0, 14, 0.5, 0.7, 1.6);
    l.map = S.causticas.texturaFocos;
    l.castShadow = false;
    // apagados (de día o sin LED) no están en la escena: si no, todos los sombreadores con luz los recorren en
    // cada fotograma (0,5-0,8 ms de GPU a 1440, ronda 3). Sus variantes se compilan en reposo (render.js, precalentar)
    l.visible = false;
    scene.add(l, l.target);
    return l;
  });
  luces.forEach(function (l, j) { l.angle = DEF[j].ang; l.penumbra = DEF[j].pen; });

  /* pl: los focos del vaso [x, z de la pared, giro] (obra.js); las fuentes van sobre la lámina, medio metro
     hacia dentro de su foco */
  function colocar(pl, nivelAgua) {
    luces.forEach(function (l, j) {
      const f = pl[DEF[j].foco];
      l.position.set(f[0], nivelAgua + 0.03, f[1] + (DEF[j].foco < 2 ? 0.5 : -0.5));
    });
    const s = S.sombrilla.position;
    luces[0].target.position.set(s.x, 2.2, s.z);
    if (luces[1]) luces[1].target.position.set(pl[1][0] - 0.5, 0.25, S.Z_BORDE + 0.03);
    if (luces[2]) luces[2].target.position.copy(S.palmera1.position).y += 1.7;
    luces.forEach(function (l) { l.target.updateMatrixWorld(); });
  }
  /* Brillo de cada uno: el de su foco (U.uLedOn, que ya lleva la noche y el interruptor), con agua. Visibles
     todos o ninguno (ver la cabecera): un foco aún sin encender va a intensidad 0, que no recompila nada. Y no
     antes de tener sus variantes compiladas (render.js, S.compilarLed): con el reloj en marcha, cada encendido
     espera a que estén (el agua ya brilla; los reflejos llegan unos cientos de ms después, dentro del corro); con
     el reloj fijo o movimiento reducido, todo a la vez como siempre */
  let estado = 0;   // 0: apagados; 1: compilando sus variantes; 2: listos
  function encender(hayAgua, inst) {
    const on = U.uLedOn.value;
    let alguno = false;
    luces.forEach(function (l, j) { l.intensity = hayAgua ? DEF[j].I * on.getComponent(DEF[j].foco) : 0; if (l.intensity > 1e-3) alguno = true; });
    if (!alguno) estado = 0;
    else if (estado < 2) {
      if (inst || !S.compilarLed) estado = 2;
      else if (estado === 0) {
        estado = 1;
        S.compilarLed(true).then(function () { if (estado === 1) { estado = 2; if (S.despertar) S.despertar(); } });
      }
    }
    const ver = alguno && estado === 2;
    luces.forEach(function (l) { l.visible = ver; });
  }
  S.focosLed = { luces, colocar, encender };
  return S.focosLed;
}
