/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · luces.js
   Noche con LED (niveles 2 y 3): focos con «cookie» que salen de la lámina y proyectan sobre la tela de la
   sombrilla, el pretil del fondo y el tronco de la palmera las cáusticas de la propia piscina (causticas.js,
   renderFocos), como hace la luz de los focos del vaso al salir por el agua rizada. Cada uno va con un foco del
   vaso y se enciende con él (encendido en corro: bucle.js).
   Ronda 4: ya no son SpotLight de three, sino luz analítica en uniformes (base.js, U_FOCOS y GLSL_FOCOS) en los
   materiales que alumbran: los de textura planar (pbr.js: lona, pretil, muros, suelos, coronación), el césped y
   el tronco de la palmera. three mete el número de SpotLight visibles en la clave de cada programa: encenderlos
   obligaba a compilar otro juego entero de programas (unos 55 a 1440), lo que congelaba la página varios segundos
   al marcar «Luces LED» y, precompilado en reposo, ocupaba la GPU en plena primera bajada. Así, encender y apagar
   es cambiar uniformes. Las cuentas son las de un SpotLight (cono con penumbra, caída con el alcance y la matriz
   de proyección de su sombra para el cookie: se usan los SpotLight de three, fuera de la escena, para calcularla).
   De día (o sin LED), uFocosOn = 0 y el sombreador no entra en el bucle. En móvil, dos (sombrilla y pretil).
   Código propio.
   ========================================================================== */
import * as THREE from 'three';
import { U_FOCOS } from './base.js';

export function crearFocosLed(S) {
  const { nivel, U } = S;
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
  U_FOCOS.uFocosCol.value.copy(U.uLedCol.value).lerp(new THREE.Color(1, 1, 1), 0.45);
  U_FOCOS.uFocosMapa.value = S.causticas.texturaFocos;
  // SpotLight de three solo para las cuentas (no están en la escena): su matriz de sombra es la del cookie
  const ALCANCE = 14, DECAE = 1.6;
  const luces = DEF.map(function (d, j) {
    const l = new THREE.SpotLight(0xffffff, 0, ALCANCE, d.ang, d.pen, DECAE);
    U_FOCOS.uFocosK.value[j].set(Math.cos(d.ang * (1 - d.pen)), DECAE, ALCANCE, 0);
    return l;
  });
  const dir = new THREE.Vector3();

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
    luces.forEach(function (l, j) {
      l.updateMatrixWorld(true); l.target.updateMatrixWorld(true);
      l.shadow.updateMatrices(l);
      U_FOCOS.uFocosMat.value[j].copy(l.shadow.matrix);
      dir.subVectors(l.target.position, l.position).normalize();
      U_FOCOS.uFocosDir.value[j].set(dir.x, dir.y, dir.z, Math.cos(DEF[j].ang));
      const F = U_FOCOS.uFocos.value[j];
      F.set(l.position.x, l.position.y, l.position.z, F.w);
    });
  }
  /* Brillo de cada uno: el de su foco (U.uLedOn, que ya lleva la noche y el interruptor), con agua */
  function encender(hayAgua) {
    const on = U.uLedOn.value;
    let alguno = 0;
    DEF.forEach(function (d, j) {
      const I = hayAgua ? d.I * on.getComponent(d.foco) : 0;
      U_FOCOS.uFocos.value[j].w = I;
      if (I > 1e-3) alguno = 1;
    });
    U_FOCOS.uFocosOn.value = alguno;
    U_FOCOS.uFocosOndas.value = alguno ? U.uCausticas.value : 0;
  }
  S.focosLed = { luces: [], colocar, encender };
  return S.focosLed;
}
