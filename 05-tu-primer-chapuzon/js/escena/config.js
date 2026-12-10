/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · config.js
   Estado del configurador: objetivo y valores actuales de la piscina, colores del gresite y
   de la coronación, y los avisos de js/main.js (aqf:piscina, aqf:dianoche).
   ========================================================================== */
import { C, CORONACIONES, GRESITES } from './base.js';

export function crearConfig(S) {
  const { AQF, doc, mat, texLosas, texTarima } = S;
  /* ------------------------------------------------------- estado vivo */
  var cfg = (AQF.config) || { tipo: 'clasica', largo: 8, ancho: 4, prof: 1.6, gresite: 'turquesa', coronacion: 'piedra-clara', extras: {} };
  S.verDeDia = false;
  var objetivo = {}, actual = {};
  function leerObjetivo() {
    var ex = cfg.extras || {};
    objetivo.L = cfg.largo; objetivo.W = cfg.ancho; objetivo.D = cfg.prof;
    objetivo.inf = cfg.tipo === 'desbordante' ? 1 : 0;
    objetivo.playa = cfg.tipo === 'playa' ? 1 : 0;
    objetivo.casc = (cfg.tipo === 'cascada' || ex.cascada) ? 1 : 0;
    objetivo.esc = ex.escalera ? 1 : 0;
    objetivo.bomba = ex.bombaCalor ? 1 : 0;
    objetivo.led = ex.led ? 1 : 0;
  }
  leerObjetivo();
  Object.keys(objetivo).forEach(function (k) { actual[k] = objetivo[k]; });
  var colGres = { a: C('#24B3C2'), b: C('#43C7D3'), c: C('#158DA0'), junta: C('#D0EBEE'), agua: C('#3CC8D4'), fondo: C('#077A8E') };
  var colGresObj = {};
  function leerColores() {
    var g = GRESITES[cfg.gresite] || GRESITES.turquesa;
    ['a', 'b', 'c', 'junta', 'agua', 'fondo'].forEach(function (k) { colGresObj[k] = C(g[k]); });
    var co = CORONACIONES[cfg.coronacion] || CORONACIONES['piedra-clara'];
    mat.coronacion.color.set(co.color); mat.suelo.color.set(co.suelo);
    S.coronacionMadera = co.madera;
    if (S.conTexturas) S.texturasCoronacion(co.madera);   // PBR (travertino y caliza, o tarima): sin recompilar
    else {   // respaldo sin recursos (file://): las texturas de lienzo de la v1
      mat.coronacion.map = co.madera ? texTarima : texLosas; mat.coronacion.needsUpdate = true;
      mat.suelo.map = co.madera ? texTarima : texLosas; mat.suelo.needsUpdate = true;
    }
    S.escalaSuelo = co.madera ? 1.1 : 2.4;
    S.sombraSucia = true;
  }
  S.escalaSuelo = 2.4; S.sombraSucia = true;
  leerColores();
  ['a', 'b', 'c', 'junta', 'agua', 'fondo'].forEach(function (k) { colGres[k].copy(colGresObj[k]); });

  doc.addEventListener('aqf:piscina', function (e) {
    if (e.detail) cfg = e.detail;
    leerObjetivo(); leerColores();
    if (S.RM) { Object.keys(objetivo).forEach(function (k) { actual[k] = objetivo[k]; }); ['a', 'b', 'c', 'junta', 'agua', 'fondo'].forEach(function (k) { colGres[k].copy(colGresObj[k]); }); }
    S.geoSucia = true; S.despertar();
    if (S.marcarActividad) S.marcarActividad();   // ronda 5: también sin toque ni tecla (lector de pantalla, AQF.config)
  });
  doc.addEventListener('aqf:dianoche', function (e) {
    S.verDeDia = !!(e.detail && e.detail.dia); S.despertar();
    if (S.marcarActividad) S.marcarActividad();
  });
  Object.assign(S, { objetivo, actual, colGres, colGresObj });
}
