/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · contexto.js
   Elementos de la página que mueve la escena y preferencias (movimiento reducido, móvil).
   ========================================================================== */
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function crearContexto(S) {
  var doc = document, html = doc.documentElement;
  var AQF = window.AQF = window.AQF || {};
  if (AQF.escena) return false;
  if (html.classList.contains('sin-3d')) return false;   // ?sin3d, o el respaldo de los 9 s: no se vuelve atrás
  var RBG = RoundedBoxGeometry;
  var escenario = doc.querySelector('[data-escenario]');
  var viaje = doc.querySelector('[data-viaje]');
  var secConfig = doc.getElementById('disena');
  var secObra = doc.getElementById('obra');
  var listaFases = doc.querySelector('[data-fases]');
  var tarjetas = Array.prototype.slice.call(doc.querySelectorAll('[data-fase]'));
  var velo = doc.querySelector('[data-velo]');
  var panelCfg = doc.querySelector('[data-config]');
  var portada = doc.getElementById('inicio'), textoPortada = doc.querySelector('.portada-promesa');
  var vistasCfg = doc.querySelector('.config-vistas');
  S.introObra = doc.querySelector('.historia-intro h2');
  // (el hueco libre de la portada con las barras del navegador a la vista: styles.css, .sonda-libre)
  S.sondaLibre = doc.createElement('div'); S.sondaLibre.className = 'sonda-libre'; S.sondaLibre.setAttribute('aria-hidden', 'true');
  doc.body.appendChild(S.sondaLibre);
  if (!escenario || !viaje || !secConfig || !secObra || !listaFases) return false;

  var mqRM = window.matchMedia('(prefers-reduced-motion: reduce)');
  S.RM = mqRM.matches;
  var esMovil = function () { return window.innerWidth < 900; };
  Object.assign(S, { doc, html, AQF, RBG, escenario, viaje, secConfig, secObra, listaFases, tarjetas, velo, panelCfg, portada, textoPortada, vistasCfg, mqRM, esMovil });
}
