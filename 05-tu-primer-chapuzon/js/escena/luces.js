/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · luces.js
   Noche con LED (niveles 2 y 3): focos (SpotLight de three.js con «cookie», su .map) que salen de la lámina
   y proyectan sobre la tela de la sombrilla, el pretil del fondo y el tronco de la palmera las cáusticas de
   la propia piscina (causticas.js, renderFocos), como hace la luz de los focos del vaso al salir por el agua
   rizada. Cada uno va con un foco del vaso y se enciende con él (encendido secuencial: bucle.js).
   Sin sombras: desde three r150 el cookie de un SpotLight no necesita castShadow (WebGLLights calcula su
   matriz igualmente). Están siempre en la escena (de día, con intensidad 0) para que los materiales no se
   recompilen al hacerse de noche. En móvil, dos (sombrilla y pretil).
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
  /* Brillo de cada uno: el de su foco (U.uLedOn, que ya lleva la noche y el interruptor), con agua */
  function encender(hayAgua) {
    const on = U.uLedOn.value;
    luces.forEach(function (l, j) { l.intensity = hayAgua ? DEF[j].I * on.getComponent(DEF[j].foco) : 0; l.visible = l.intensity > 1e-3; });
  }
  S.focosLed = { luces, colocar, encender };
  return S.focosLed;
}
