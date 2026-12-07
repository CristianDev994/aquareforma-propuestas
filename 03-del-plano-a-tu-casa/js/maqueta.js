/* Aquareforma — Propuesta 3 «Del plano a tu casa» · maqueta 3D (elemento firma)

   Script clásico (defer, después de main.js). Carga three 0.187, el núcleo común 'aqf3d' y, a demanda,
   postprocessing y N8AO con import(), que resuelve ../assets/3d/importmap.js. Lee window.AQF.stage
   { t, p, k3, estatico } y AQF.ficha (main.js) y escucha aqf:stage, aqf:ficha, aqf:modo y aqf:girar.

   Capas del dibujo, en este orden:
   1. Escena (capa 0) por el posproceso del núcleo: fondo de plano o cielo (sin tono), terreno, casa,
      agua y árboles → N8AO → bloom + tono → SMAA. En el nivel 1, render directo con el tono de three y
      el MSAA del lienzo.
   2. Profundidad del «proxy» en un render target propio: la casa entera sin recortar (capa 1) y lo que
      tapa líneas (capa 2, recortado como la obra). Con ella las líneas saben si quedan ocultas.
   3. Capa del plano encima del resultado ya revelado: líneas con antialias propio, retícula, cotas y
      nivel de obra. No reciben AO, tono ni bloom, así que los colores del plano salen tal cual.

   Parámetros de URL para capturas deterministas (más en docs/analisis-3d/progreso-03.md):
   ?etapa=0..1 o ?modo=plano|terminado y ?ficha=<id> (los atiende main.js) · ?t=<s> congela el tiempo
   (con ?t=8 la intro ya ha terminado y el agua queda quieta) · ?calidad=baja|media|alta|ultra o
   ?nivel=0..3 · ?hora=dia|tarde|anochecer · ?tono=neutral|agx · ?exposicion=<n> · ?sol=<factor> ·
   ?ibl=<factor> · ?vista=x,y,z,ox,oy,oz (cámara fija) · ?debug (expone AQF.maqueta3d).

   Materiales PBR con biseles, vidrio con interiores trazados y tapas de sección: js/maqueta-materiales.js.
   Agua de la piscina (trazado analítico del vaso, cáusticas, reflejo plano): js/maqueta-agua.js.

   Todo el código es propio. Técnicas publicadas que se reimplementan (con su cita junto al código):
   distancia con signo a un rectángulo, emulación de interpolación sin perspectiva y aproximaciones de
   tono de three.js (MIT) portadas a JavaScript. */
(function () {
  'use strict';

  const stage = document.querySelector('.stage');
  const canvas = document.getElementById('maqueta');
  const BUSCA = new URLSearchParams(location.search);
  // Los módulos de materiales y agua van junto a este script (document.currentScript solo vale ahora)
  const BASE = (document.currentScript && document.currentScript.src) || new URL('js/maqueta.js', location.href).href;
  const avisar = (estado) => { const A = window.AQF3D; if (A && A.senalarListo) A.senalarListo('p3', estado); };

  function hayWebGL2() {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      // Se libera el contexto de prueba: el navegador limita los contextos WebGL abiertos
      const lose = gl && gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return !!gl;
    } catch (e) { return false; }
  }

  // Sin WebGL2, sin servidor (file://), con ahorro de datos o con el contexto perdido: alzado dibujado y,
  // solo entonces, la foto de ejemplo de «Terminado». También avisa a las capturas.
  let avisado = false;
  function respaldo(motivo) {
    if (!stage) return;
    stage.classList.remove('is-3d');
    stage.classList.add('no-webgl');
    const fin = () => { if (!avisado) { avisado = true; avisar({ respaldo: true, motivo: motivo }); } };
    const img = stage.querySelector('.stage__photo[data-src]');
    if (img) {
      img.addEventListener('load', fin, { once: true });
      img.addEventListener('error', fin, { once: true });
      img.srcset = img.dataset.srcset; img.src = img.dataset.src; img.removeAttribute('data-src');
      setTimeout(fin, 4000);
    } else fin();
  }

  if (!stage || !canvas) return;
  const nivelUrl = parseFloat(BUSCA.get('nivel'));
  const forzado = BUSCA.has('calidad') || Number.isFinite(nivelUrl);
  const ahorro = !!(navigator.connection && navigator.connection.saveData) || matchMedia('(prefers-reduced-data: reduce)').matches;
  if (!window.AQF3D_RECURSOS) { respaldo('sin servidor (file://)'); return; }
  if (!hayWebGL2()) { respaldo('sin WebGL2'); return; }
  if (nivelUrl === 0 || (ahorro && !forzado)) { respaldo('nivel 0'); return; }
  const arrancar = () => iniciar().catch((e) => { console.warn('Maqueta 3D: se queda el alzado.', e); respaldo('error'); });
  if ('requestIdleCallback' in window) requestIdleCallback(arrancar, { timeout: 900 }); else setTimeout(arrancar, 120);

  async function iniciar() {
    const [THREE, N, BGU, MAT, AGUA] = await Promise.all([
      import('three'), import('aqf3d'), import('three/addons/utils/BufferGeometryUtils.js'),
      import(new URL('maqueta-materiales.js', BASE).href), import(new URL('maqueta-agua.js', BASE).href)
    ]);
    const cal = N.detectarCalidad();
    if (cal.nivel === 0) { respaldo('nivel 0'); return; }
    const nivel = cal.nivel, movil = cal.movil;
    const AQF = window.AQF || (window.AQF = { stage: { t: 0, p: 0 } });
    const V3 = THREE.Vector3;
    const C = (h) => new THREE.Color(h);
    const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
    const sm = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
    const lerp = (a, b, k) => a + (b - a) * k;
    const P = (x, y, z) => new V3(x, y, z);
    const easeOut = N.curvas.salidaCubica, easeIO = N.curvas.entradaSalidaCubica;
    const RM = () => N.movimientoReducido();
    const deg = THREE.MathUtils.degToRad;

    /* ───────── Parámetros de dirección de arte (también por URL) ───────── */
    // Cielos CC0 de assets/3d/hdri (Poly Haven). azimut: hacia dónde se gira el sol (grados, convenio
    // atan2(z, x) de three): 137° lo deja delante a la izquierda, como en la maqueta original.
    const HORAS = {
      dia: { id: 'kloofendal_48d_partly_cloudy_puresky', azimut: 137, exposicion: 0.46 },
      tarde: { id: 'kloppenheim_06_puresky', azimut: 140, solVelado: 7, exposicion: 0.54 },
      anochecer: { id: 'qwantani_dusk_2_puresky', azimut: 140, solVelado: 3.5, exposicion: 0.62 }
    };
    const horaId = HORAS[N.param('hora', 'dia')] ? N.param('hora', 'dia') : 'dia';
    const hora = HORAS[horaId];
    const TONOS_OK = ['neutral', 'agx'];
    const tono = TONOS_OK.includes(N.param('tono', '')) ? N.param('tono', '') : 'neutral';
    // Exposición por hora (con menos sol se abre más, como haría un fotógrafo); AgX pide algo más
    const exposicion = N.param('exposicion', hora.exposicion * (tono === 'agx' ? 1.35 : 1));
    // Sol y cielo: el HDR es un día limpio (sombra ≈ 1/5 de la luz); con calima el cielo rellena más
    // (≈ 1/3), que es como se ven las fachadas blancas de la costa en verano
    const factorSol = N.param('sol', 1.9);
    const factorIbl = N.param('ibl', 1.5);
    const conPost = nivel >= 2;
    // ?vista=x,y,z,ox,oy,oz: cámara fija en (x, y, z) mirando a (ox, oy, oz), para revisar detalles en capturas
    const VISTA = (() => { const v = (BUSCA.get('vista') || '').split(',').map(Number); return v.length === 6 && v.every(Number.isFinite) ? v : null; })();

    /* ───────── Renderer, escena, cámara ───────── */
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !conPost, alpha: false, stencil: false, powerPreference: 'high-performance' });
    renderer.setClearColor(0x0a3d5c, 1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;   // r187: PCF con disco de Vogel; shadow.radius sí cuenta
    renderer.shadowMap.autoUpdate = false;           // solo se rehace cuando cambia la obra (sombrasSucias)
    renderer.localClippingEnabled = true;
    const TONOS3 = { neutral: THREE.NeutralToneMapping, agx: THREE.AgXToneMapping };
    // Con posproceso el tono lo pone el composer (crearPosproceso deja NoToneMapping); así los programas
    // se compilan una sola vez. Sin posproceso (nivel 1), el tono de three.
    renderer.toneMapping = conPost ? THREE.NoToneMapping : TONOS3[tono];
    renderer.toneMappingExposure = exposicion;

    const scene = new THREE.Scene();
    const capa = new THREE.Scene();      // capa del plano (se dibuja encima, ver cabecera)
    const camera = new THREE.PerspectiveCamera(28, 1, 0.5, 4000);

    /* ───────── Construcción procedural de la casa (la misma de la versión entregada) ───────── */
    // Cada caja se apunta (material y extremos) y su versión recta da las aristas del plano y el proxy de
    // profundidad; la geometría que se ve se hace después, con biseles en las aristas exteriores.
    const GEO = {}; const EDGES = []; const PROXY = []; const CAJAS = []; const VANOS = [];
    const add = (k, g) => (GEO[k] ||= []).push(g);
    function box(k, sx, sy, sz, x, y, z, o = {}) {
      const g = new THREE.BoxGeometry(sx, sy, sz);
      g.translate(x, y + sy / 2, z);
      CAJAS.push({ k, min: [x - sx / 2, y, z - sz / 2], max: [x + sx / 2, y + sy, z + sz / 2] });
      if (o.edges !== false) EDGES.push(new THREE.EdgesGeometry(g, 25));
      if (o.proxy !== false) PROXY.push(g);
      return g;
    }
    // Muro con huecos. eje 'x': corre en X, en z = c. Huecos: [a0, a1, y0, y1] con y relativo a la base.
    function muro(eje, c, a0, a1, base, h, t, huecos = []) {
      let cur = a0;
      const pieza = (s0, s1, v0, v1) => {
        const len = s1 - s0, hh = v1 - v0, mid = (s0 + s1) / 2;
        if (len <= 0.001 || hh <= 0.001) return;
        if (eje === 'x') box('blanco', len, hh, t, mid, v0, c); else box('blanco', t, hh, len, c, v0, mid);
      };
      for (const [b0, b1, h0, h1] of huecos.slice().sort((p, q) => p[0] - q[0])) {
        pieza(cur, b0, base, base + h);
        pieza(b0, b1, base, base + h0);
        pieza(b0, b1, base + h1, base + h);
        // vidrio (con el interior trazado detrás) + montante
        const w = b1 - b0, hy = h1 - h0, mid = (b0 + b1) / 2;
        VANOS.push({ eje, c, a0: b0, a1: b1, y0: base + h0, y1: base + h1 });
        if (eje === 'x') box('ventana', w, hy, 0.04, mid, base + h0, c, { edges: false });
        else box('ventana', 0.04, hy, w, c, base + h0, mid, { edges: false });
        const parts = w > 2.4 ? 3 : w > 1.4 ? 2 : 1;
        for (let i = 1; i < parts; i++) {
          const p = b0 + (w * i) / parts;
          if (eje === 'x') box('perfil', 0.06, hy, 0.1, p, base + h0, c, { proxy: false }); else box('perfil', 0.1, hy, 0.06, c, base + h0, p, { proxy: false });
        }
        if (eje === 'x') box('perfil', w, 0.06, 0.1, mid, base + h1 - 0.06, c, { edges: false, proxy: false });
        else box('perfil', 0.1, 0.06, w, c, base + h1 - 0.06, mid, { edges: false, proxy: false });
        cur = b1;
      }
      pieza(cur, a1, base, base + h);
    }
    function barandilla(x0, z0, x1, z1, y) { // vidrio sin perfiles
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (Math.abs(z1 - z0) < 0.01) box('cristal', len, 1.0, 0.03, (x0 + x1) / 2, y, z0, { proxy: false });
      else box('cristal', 0.03, 1.0, len, x0, y, (z0 + z1) / 2, { proxy: false });
    }

    const T = 0.25, H1 = 3.2, S = 0.3, L1 = H1 + S, H2 = 3.0, L2 = L1 + H2;
    // Planta baja
    box('suelo', 11.5, 0.12, 7.0, -3, 0, -3.25, { edges: false, proxy: false });
    muro('x', 0.5 - T / 2, -9, 3, 0, H1, T, [[-8.4, -4.6, 0, 2.7], [-3.8, 1.8, 0, 2.7]]);
    muro('x', -7 + T / 2, -9, 3, 0, H1, T, [[-7.5, -5.5, 1.0, 2.2], [-3.2, -2.2, 0, 2.3], [0, 1.6, 1.0, 2.2]]);
    muro('z', 3 - T / 2, -7 + T, 0.5 - T, 0, H1, T, [[-5, -3.2, 0.9, 2.3]]);
    muro('z', -9 + T / 2, -7 + T, 0.5 - T, 0, H1, T, [[-4.5, -2, 0.9, 2.3]]);
    box('blanco', 0.12, H1, 3.2, -4.2, 0, -5.15, { edges: false, proxy: false });
    box('blanco', 12, S, 7.5, -3, H1, -3.25);                // forjado
    box('blanco', 6.5, S, 2.5, -5.75, H1, 1.75);             // porche / balcón
    box('blanco', 0.22, H1, 0.22, -8.8, 0, 2.85);
    box('blanco', 0.22, H1, 0.22, -2.7, 0, 2.85);
    // Muebles de bulto: se ven por los huecos mientras no hay vidrio; después los traza el propio vidrio
    // (MUEBLES, con su color) junto con las estancias
    const MUEBLES = [];
    const mueble = (k, color, sx, sy, sz, x, y, z) => {
      box(k, sx, sy, sz, x, y, z, { edges: false, proxy: false });
      MUEBLES.push({ min: CAJAS[CAJAS.length - 1].min, max: CAJAS[CAJAS.length - 1].max, color });
    };
    mueble('interior', '#cbc4b8', 2.6, 0.9, 0.9, -0.3, 0.12, -2.3);      // isla de cocina
    mueble('encimera', '#2b3034', 2.7, 0.05, 1.0, -0.3, 1.02, -2.3);
    mueble('interior', '#a89e90', 2.6, 0.42, 0.9, -6.8, 0.12, -2.7);     // sofá
    mueble('interior', '#a89e90', 2.6, 0.45, 0.2, -6.8, 0.54, -3.05);
    // Planta primera
    muro('x', -1.2 - T / 2, -9, -2, L1, H2, T, [[-8.3, -6.1, 0, 2.5], [-5.3, -2.8, 0.9, 2.4]]);
    muro('x', -7 + T / 2, -9, -2, L1, H2, T, [[-6, -4, 1.1, 2.3]]);
    muro('z', -2 - T / 2, -7 + T, -1.2 - T, L1, H2, T, [[-3.2, -2.2, 0, 2.3], [-6, -4.5, 0.9, 2.4]]);
    muro('z', -9 + T / 2, -7 + T, -1.2 - T, L1, H2, T, [[-5, -3, 0.9, 2.4]]);
    box('blanco', 7.2, S, 6.0, -5.5, L2, -4.1);
    const PT = L2 + S;
    box('blanco', 7.2, 0.3, 0.15, -5.5, PT, -1.175); box('blanco', 7.2, 0.3, 0.15, -5.5, PT, -7.025);
    box('blanco', 0.15, 0.3, 5.7, -9.025, PT, -4.1); box('blanco', 0.15, 0.3, 5.7, -1.975, PT, -4.1);
    box('blanco', 0.9, 0.62, 0.38, -4.2, PT, -5.6); box('blanco', 0.9, 0.62, 0.38, -5.4, PT, -5.6); // máquinas de clima
    // Dormitorio de la planta primera (cama y cabecero)
    mueble('interior', '#dcd6cc', 1.6, 0.45, 2.0, -7.0, L1, -5.75);
    mueble('interior', '#8a735c', 1.8, 1.1, 0.08, -7.0, L1, -6.71);
    // Barandillas de vidrio
    barandilla(-2, 0.5, 3, 0.5, L1); barandilla(3, -5.5, 3, 0.5, L1);
    barandilla(-9, 3.0, -2.5, 3.0, L1); barandilla(-9, 0.5, -9, 3.0, L1); barandilla(-2.5, 0.5, -2.5, 3.0, L1);
    barandilla(4.3, -7, 4.3, -5.5, L1);
    // Escalera exterior de obra
    const NE = 18, rise = L1 / NE, run = 5.8 / NE;
    for (let i = 0; i < NE; i++) box('blanco', 1.2, (i + 1) * rise, run, 3.7, 0, 0.3 - (i + 0.5) * run);
    box('blanco', 1.2, L1, 1.5, 3.7, 0, -6.25);
    // Piscina 8 × 4 m (somera 1,20 m en x = PX0, honda 1,80 m en x = PX1)
    const PX0 = -5.5, PX1 = 2.5, PZ0 = 3.8, PZ1 = 7.8, D0 = 1.2, D1 = 1.8, PCX = (PX0 + PX1) / 2, PCZ = (PZ0 + PZ1) / 2;
    box('gresite', 8.4, D1, 0.2, PCX, -D1, PZ0 - 0.1, { proxy: false });
    box('gresite', 8.4, D1, 0.2, PCX, -D1, PZ1 + 0.1, { proxy: false });
    box('gresite', 0.2, D0, 4.0, PX0 - 0.1, -D0, PCZ, { proxy: false });
    box('gresite', 0.2, D1, 4.0, PX1 + 0.1, -D1, PCZ, { proxy: false });
    {
      const fl = new THREE.BoxGeometry(Math.hypot(8, D1 - D0), 0.2, 4.0);
      fl.rotateZ(-Math.atan2(D1 - D0, 8)); fl.translate(PCX, -(D0 + D1) / 2 - 0.1, PCZ);
      EDGES.push(new THREE.EdgesGeometry(fl, 25));
      const flN = fl.toNonIndexed(); flN.deleteAttribute('uv'); add('gresite', flN);
    }
    const VU = 0.03;   // vuelo de la coronación sobre el vaso
    box('coronacion', 8.7, 0.06, 0.35 + VU, PCX, 0, PZ0 - 0.175 + VU / 2); box('coronacion', 8.7, 0.06, 0.35 + VU, PCX, 0, PZ1 + 0.175 - VU / 2);
    box('coronacion', 0.35 + VU, 0.06, 4.0 - 2 * VU, PX0 - 0.175 + VU / 2, 0, PCZ); box('coronacion', 0.35 + VU, 0.06, 4.0 - 2 * VU, PX1 + 0.175 - VU / 2, 0, PCZ);
    // Solado exterior alrededor de la piscina (y bajo el porche)
    const DX0 = -9, DX1 = 5.5, DZ0 = 0.5, DZ1 = 9.0, CX0 = PX0 - 0.35, CX1 = PX1 + 0.35, CZ0 = PZ0 - 0.35, CZ1 = PZ1 + 0.35;
    box('solado', DX1 - DX0, 0.17, CZ0 - DZ0, (DX0 + DX1) / 2, -0.15, (DZ0 + CZ0) / 2);
    box('solado', DX1 - DX0, 0.17, DZ1 - CZ1, (DX0 + DX1) / 2, -0.15, (CZ1 + DZ1) / 2);
    box('solado', CX0 - DX0, 0.17, CZ1 - CZ0, (DX0 + CX0) / 2, -0.15, PCZ);
    box('solado', DX1 - CX1, 0.17, CZ1 - CZ0, (CX1 + DX1) / 2, -0.15, PCZ);
    // Tumbonas
    for (const z of [4.4, 6.0]) { box('madera', 0.7, 0.32, 1.9, 4.25, 0.02, z + 0.4, { proxy: false }); }
    // Jardín (césped artificial) y muro de cerramiento
    box('cesped', 3.7, 0.04, 16.4, -11.15, 0, 0.8, { proxy: false });
    box('cesped', 26, 0.04, 1.6, 0, 0, -8.2, { proxy: false });
    box('cesped', 7.2, 0.04, 11, 9.4, 0, 3.5, { proxy: false });
    box('cesped', 8.4, 0.04, 5.4, 8.8, 0, -4.7, { proxy: false });
    box('blanco', 26.4, 1.4, 0.2, 0, 0, -9.1); box('blanco', 0.2, 1.4, 18, -13.1, 0, 0); box('blanco', 0.2, 1.4, 18, 13.1, 0, 0);

    /* ───────── Materiales PBR (js/maqueta-materiales.js) ───────── */
    const clip = new THREE.Plane(new V3(0, -1, 0), -10);   // nivel de obra: lo de encima no se dibuja
    // Colores de cada fase; el de acabado multiplica a la textura (obra gris → revoco blanco, etc.)
    const COL = { gris: C('#9aa1a3'), blanco: C('#e6e6e2'), grisSol: C('#9ea4a5'), solado: C('#d4d0c8'), coronacion: C('#e2dccf') };
    const M = MAT.crearMateriales({
      clip, pisc: { PX0, PX1, PZ0, PZ1, D0, D1 }, muebles: MUEBLES, vanos: VANOS,
      salas: [{ min: [-9 + T, 0.12, -7 + T], max: [3 - T, H1, 0.5 - T] }, { min: [-9 + T, L1, -7 + T], max: [-2 - T, L2, -1.2 - T] }],
      sombras: [{ min: [-9, H1, 0.5], max: [-2.5, L1, 3.0] }],   // el porche: tapa el sol a las ventanas de abajo
      solado: { x0: CX0, z0: CZ0 }
    });
    M.encimera = M.perfil;
    M.gresite.color.copy(COL.gris);

    // Biseles de 1-1,5 cm solo en las aristas exteriores (ver maqueta-materiales.js)
    const RADIO = { blanco: 0.015, coronacion: 0.012, solado: 0.008, madera: 0.012, interior: 0.01 };
    const bloqueadores = CAJAS.filter((c) => !['ventana', 'cristal', 'perfil', 'encimera'].includes(c.k));
    const enTerreno = (p) => p[1] < 0 && !(p[0] > PX0 && p[0] < PX1 && p[2] > PZ0 && p[2] < PZ1);
    for (const c of CAJAS) {
      const r = RADIO[c.k] || 0;
      add(c.k, MAT.cajaBiselada(c, r, r ? MAT.aristasExteriores(c, bloqueadores, { r, suelo: enTerreno }) : null));
    }

    // Capas: 0 escena · 1 proxy entero (sin recortar) · 2 lo que tapa líneas, recortado como la obra ·
    // 3 tapas de sección (también tapan líneas)
    const casa = new THREE.Group(); scene.add(casa);
    const solids = [], mallas = {};
    for (const k in GEO) {
      const m = new THREE.Mesh(BGU.mergeGeometries(GEO[k], false), M[k]);
      m.castShadow = !['ventana', 'cristal', 'solado', 'cesped', 'suelo'].includes(k);
      m.receiveShadow = k !== 'cristal';
      if (k !== 'cristal' && k !== 'ventana') m.layers.enable(2);
      casa.add(m); mallas[k] = m;
      if (k === 'blanco') solids.push(m);
    }
    const proxy = new THREE.Mesh(BGU.mergeGeometries(PROXY, false), new THREE.MeshBasicMaterial());
    proxy.layers.set(1); casa.add(proxy);

    /* Tapas de sección: las cajas rectas de muros, forjados y vaso con su planta (aCaja: centro y semilados
       en x, z), sus alturas (aAltura) y, por cada lado de la planta (−x, +x, −z, +z), entre qué alturas
       sigue otra pieza al otro lado (aLadoA, aLadoB): ahí el contorno no se dibuja y la sección de un muro
       hecho de varias piezas sale de una pieza. */
    const corte = (() => {
      const cortables = CAJAS.filter((c) => c.k === 'blanco' || c.k === 'gresite');
      const cubre = (p, yo0, yo1, propia) => {   // [y0, y1] de la pieza que hay en p (en planta) con más solape
        let mejor = null, sol = 0;
        for (const o of cortables) {
          if (o === propia || p[0] <= o.min[0] || p[0] >= o.max[0] || p[2] <= o.min[2] || p[2] >= o.max[2]) continue;
          const a = Math.max(yo0, o.min[1]), b = Math.min(yo1, o.max[1]);
          if (b - a > sol) { sol = b - a; mejor = [a, b]; }
        }
        return mejor;
      };
      const gs = cortables.map((c) => {
        const s3 = [0, 1, 2].map((i) => c.max[i] - c.min[i]), m3 = [0, 1, 2].map((i) => (c.max[i] + c.min[i]) / 2);
        const lado = [[0, -1], [0, 1], [2, -1], [2, 1]].map(([a, sg]) => {
          const b = 2 - a; let lo = -1e3, hi = 1e3;
          for (const f of [0.15, 0.5, 0.85]) {
            const p = [0, 0, 0];
            p[a] = sg > 0 ? c.max[a] + 0.01 : c.min[a] - 0.01; p[b] = c.min[b] + f * s3[b];
            const r = cubre(p, c.min[1], c.max[1], c);
            if (!r) { lo = 1e3; hi = -1e3; break; }
            lo = Math.max(lo, r[0]); hi = Math.min(hi, r[1]);
          }
          return [lo, hi];
        });
        const g = new THREE.BoxGeometry(s3[0], s3[1], s3[2]).translate(m3[0], m3[1], m3[2]);
        g.deleteAttribute('uv'); g.deleteAttribute('normal');
        const n = g.attributes.position.count;
        const at = { aCaja: [m3[0], m3[2], s3[0] / 2, s3[2] / 2], aAltura: [c.min[1], c.max[1]],
          aLadoA: lado.map((l) => l[0]), aLadoB: lado.map((l) => l[1]) };
        for (const k in at) {
          const v = at[k], arr = new Float32Array(n * v.length);
          for (let i = 0; i < n; i++) arr.set(v, i * v.length);
          g.setAttribute(k, new THREE.BufferAttribute(arr, v.length));
        }
        return g;
      });
      const m = new THREE.Mesh(BGU.mergeGeometries(gs, false), M.corte);
      m.layers.enable(3); m.visible = false;
      return m;
    })();
    casa.add(corte);

    /* ───────── Profundidad del proxy (para saber qué líneas quedan ocultas) ───────── */
    const proxyRT = new THREE.WebGLRenderTarget(1, 1, {
      format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      generateMipmaps: false, depthBuffer: true, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
    });
    const matProxyEntero = new THREE.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, fog: false });
    const matProxyObra = new THREE.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, fog: false, clippingPlanes: [clip] });

    /* ───────── Líneas con antialias propio (cuadriláteros instanciados en pantalla) ─────────
       Cada segmento es un cuadrilátero que se ensancha en píxeles alrededor de la línea proyectada; la
       cobertura se calcula con la distancia al eje (1 px de margen). Para interpolar esa distancia sin
       perspectiva (GLSL ES 3.00 no tiene noperspective) se pasa (d·w, w) y se divide en el fragmento. */
    const U = { uRes: { value: new THREE.Vector2(1, 1) }, uProxyZ: { value: proxyRT.depthTexture } };
    const VERT_LINEA = `
      uniform vec2 uRes; uniform float uAncho;
      attribute vec3 iA; attribute vec3 iB;
      varying vec3 vW; varying vec2 vD;
      void main() {
        vec4 wa = modelMatrix * vec4(iA, 1.0), wb = modelMatrix * vec4(iB, 1.0);
        mat4 vp = projectionMatrix * viewMatrix;
        vec4 a = vp * wa, b = vp * wb;
        const float CERCA = 0.01;
        if (a.w < CERCA && b.w < CERCA) { vW = wa.xyz; vD = vec2(0.0, 1.0); gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
        if (a.w < CERCA) { float k = (CERCA - a.w) / (b.w - a.w); a = mix(a, b, k); wa = mix(wa, wb, k); }
        else if (b.w < CERCA) { float k = (CERCA - b.w) / (a.w - b.w); b = mix(b, a, k); wb = mix(wb, wa, k); }
        vec2 sa = a.xy / a.w * 0.5 * uRes, sb = b.xy / b.w * 0.5 * uRes;
        vec2 dir = sb - sa; float len = length(dir);
        dir = len > 1e-4 ? dir / len : vec2(1.0, 0.0);
        vec2 nor = vec2(-dir.y, dir.x);
        float hw = 0.5 * uAncho + 1.0;
        bool fin = position.x > 0.5;
        vec4 p = fin ? b : a;
        vW = fin ? wb.xyz : wa.xyz;
        p.xy += (nor * position.y * hw + dir * (fin ? 1.0 : -1.0)) * 2.0 / uRes * p.w;
        vD = vec2(position.y * hw * p.w, p.w);
        gl_Position = p;
      }`;
    const COBERTURA = 'float cob = clamp(0.5 * uAncho + 0.5 - abs(vD.x / vD.y), 0.0, 1.0);';
    const OCULTA = 'bool oc = gl_FragCoord.z > texelFetch(uProxyZ, ivec2(gl_FragCoord.xy), 0).r;';
    function crearLineas(segs, material) {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3));
      g.setIndex([0, 1, 2, 2, 1, 3]);
      const buf = new THREE.InstancedInterleavedBuffer(segs instanceof Float32Array ? segs : new Float32Array(segs), 6, 1);
      g.setAttribute('iA', new THREE.InterleavedBufferAttribute(buf, 3, 0));
      g.setAttribute('iB', new THREE.InterleavedBufferAttribute(buf, 3, 3));
      g.instanceCount = buf.count;
      const m = new THREE.Mesh(g, material);
      m.frustumCulled = false;
      return m;
    }
    const matCapa = (o) => new THREE.ShaderMaterial(Object.assign({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }, o));
    const pts2segs = (pts) => { const a = new Float32Array(pts.length * 3); pts.forEach((v, i) => { a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; }); return a; };

    // Aristas de la casa: brillan sobre el nivel de obra; debajo, trazo fino de maqueta. Las ocultas, a
    // trazos. uSweep: al cargar, el plano se «plotea» en diagonal (frente blanco) antes de levantarse.
    const uLin = { uBuild: { value: -10 }, uUnder: { value: 1 }, uPlanA: { value: 0 }, uPlanAOc: { value: 0 }, uBuiltA: { value: 0.3 },
      uBandA: { value: 0 }, uSweep: { value: 99 }, uLine: { value: C('#e9fbfc') }, uBuilt: { value: C('#0a3550') }, uBand: { value: C('#ffd43b') } };
    const matLineas = matCapa({
      uniforms: Object.assign({ uAncho: { value: 1.3 } }, U, uLin),
      vertexShader: VERT_LINEA,
      fragmentShader: `uniform float uAncho; uniform sampler2D uProxyZ;
        uniform float uBuild, uUnder, uPlanA, uPlanAOc, uBuiltA, uBandA, uSweep; uniform vec3 uLine, uBuilt, uBand;
        varying vec3 vW; varying vec2 vD;
        void main() {
          ${COBERTURA}
          if (cob < 0.004) discard;
          float sw = vW.x * 0.94 - vW.z * 0.34;
          if (sw > uSweep) discard;
          ${OCULTA}
          if (oc && fract((vW.x + vW.y + vW.z) * 2.2) > 0.5) discard;
          float above = step(uBuild, vW.y);
          vec3 c = mix(uBuilt, uLine, above);
          float a = mix(oc ? 0.0 : uBuiltA, oc ? uPlanAOc : uPlanA, above);
          float band = oc ? 0.0 : (1.0 - smoothstep(0.0, 0.2, abs(vW.y - uBuild))) * uBandA;
          c = mix(c, uBand, band); a = max(a, band);
          float pen = (1.0 - smoothstep(0.0, 1.8, uSweep - sw)) * step(uSweep, 40.0);
          c = mix(c, vec3(1.0), pen * 0.9); a = max(a, pen * (oc ? 0.5 : 1.0));
          if (vW.y < -0.02) a *= uUnder;
          a *= cob;
          if (a < 0.003) discard;
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`
    });
    const grupoLineas = new THREE.Group(); capa.add(grupoLineas);   // copia la escala de la casa (intro)
    const lineasCasa = crearLineas(BGU.mergeGeometries(EDGES, false).attributes.position.array, matLineas);
    lineasCasa.renderOrder = 4; grupoLineas.add(lineasCasa);

    // Cotas, lindero, árboles en planta y nivel de obra: trazo liso que se oculta tras la casa
    const matSimple = (color, ancho) => matCapa({
      uniforms: Object.assign({ uAncho: { value: ancho }, uColor: { value: C(color) }, uAlpha: { value: 0 } }, U),
      vertexShader: VERT_LINEA,
      fragmentShader: `uniform float uAncho; uniform sampler2D uProxyZ; uniform vec3 uColor; uniform float uAlpha;
        varying vec3 vW; varying vec2 vD;
        void main() {
          ${COBERTURA}
          float a = uAlpha * cob;
          if (a < 0.003) discard;
          ${OCULTA}
          if (oc) discard;
          gl_FragColor = vec4(uColor, a);
          #include <colorspace_fragment>
        }`
    });

    /* ───────── Fondo: plano (réplica del CSS de .stage__bg) que se convierte en cielo ─────────
       Mismo convenio que crearFondo() del núcleo (u = atan(z, x)/2π + 0,5; giro como environmentRotation).
       No escribe profundidad: para el posproceso es «fondo» y no recibe tono ni AO. */
    const GLSL_CIELO = `
      vec2 uvCielo(vec3 d, float giro) {
        float c = cos(giro), s = sin(giro);
        vec3 r = vec3(c * d.x - s * d.z, d.y, s * d.x + c * d.z);
        return vec2(atan(r.z, r.x) * 0.1591549 + 0.5, asin(clamp(r.y, -1.0, 1.0)) * 0.3183099 + 0.5);
      }
      vec3 eotf(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
      // Cielo de respaldo (sin HDRI): el degradado CSS de .stage__bg::after, por elevación
      vec3 cieloProc(vec3 d) {
        float e = asin(clamp(d.y, 0.0, 1.0)) * 57.29578;
        vec3 c = e < 6.0 ? mix(vec3(238.0, 241.0, 236.0), vec3(230.0, 244.0, 244.0), e / 6.0)
          : e < 20.0 ? mix(vec3(230.0, 244.0, 244.0), vec3(185.0, 226.0, 236.0), (e - 6.0) / 14.0)
          : mix(vec3(185.0, 226.0, 236.0), vec3(124.0, 196.0, 223.0), clamp((e - 20.0) / 25.0, 0.0, 1.0));
        return eotf(c / 255.0);
      }
`;
    // uCalima: color (lineal, ya «revelado») de la calima del horizonte; lo pone colorNiebla() con el mismo
    // valor al que llega la niebla de la tierra lejana, así que cielo, lomas y tierra se juntan sin costura
    const uCielo = { uCielo: { value: null }, uHayCielo: { value: 0 }, uGiro: { value: 0 }, uIntens: { value: 1 }, uCalima: { value: new THREE.Vector3(0.75, 0.75, 0.72) } };
    const fondoMat = new THREE.ShaderMaterial({
      name: 'fondoP3', depthTest: false, depthWrite: false, toneMapped: false, fog: false,
      uniforms: Object.assign({ uSky: { value: 0 }, uTam: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 }, uRejilla: { value: 1 } }, uCielo),
      vertexShader: `varying vec3 vDir;
        void main() {
          vec4 p = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
          vDir = (vec4(p.xyz / p.w, 0.0) * viewMatrix).xyz;   // vista → mundo
          gl_Position = vec4(position.xy, 1.0, 1.0);
        }`,
      fragmentShader: `uniform sampler2D uCielo; uniform float uHayCielo, uGiro, uIntens, uSky, uDpr, uRejilla; uniform vec2 uTam; uniform vec3 uCalima;
        varying vec3 vDir;
        ${GLSL_CIELO}
        // Fracción del píxel [x, x + px) (en px CSS) que cubren las rayas de 1 px CSS cada «paso» px
        float cubre(float x, float paso, float px) {
          float a = mod(x, paso);
          return clamp((max(0.0, min(a + px, 1.0) - a) + max(0.0, min(a + px, paso + 1.0) - max(a, paso))) / px, 0.0, 1.0);
        }
        void main() {
          float px = 1.0 / uDpr;
          vec2 css = vec2(gl_FragCoord.x - 0.5, uTam.y - gl_FragCoord.y - 0.5) * px;
          vec2 caja = uTam * px;
          // radial-gradient(120% 90% at 70% 55%, #0e4c72 0%, #0a3d5c 55%, #082f48 100%), interpolado en sRGB
          vec2 e = (css + 0.5 * px - caja * vec2(0.70, 0.55)) / (caja * vec2(1.2, 0.9));
          float r = length(e);
          vec3 g = r < 0.55 ? mix(vec3(14.0, 76.0, 114.0), vec3(10.0, 61.0, 92.0), r / 0.55)
            : mix(vec3(10.0, 61.0, 92.0), vec3(8.0, 47.0, 72.0), clamp((r - 0.55) / 0.45, 0.0, 1.0));
          g /= 255.0;
          // --rejilla: rayas de rgba(221, 246, 247, .035) cada 24 px y de .07 cada 120 px, en los dos ejes
          vec3 L = vec3(221.0, 246.0, 247.0) / 255.0;
          g = mix(g, L, 0.035 * uRejilla * cubre(css.x, 24.0, px));
          g = mix(g, L, 0.035 * uRejilla * cubre(css.y, 24.0, px));
          g = mix(g, L, 0.07 * uRejilla * cubre(css.x, 120.0, px));
          g = mix(g, L, 0.07 * uRejilla * cubre(css.y, 120.0, px));
          vec3 plano = eotf(g);
          // Banda de calima sobre el horizonte; por debajo, la calima entera (el color de la niebla del terreno)
          vec3 d = normalize(vDir), dc = normalize(vec3(d.x, max(d.y, 0.061), d.z));
          vec3 cielo = uHayCielo > 0.5 ? texture2D(uCielo, uvCielo(dc, uGiro)).rgb * uIntens : cieloProc(dc);
          cielo = mix(cielo, uCalima, exp(-max(d.y - 0.061, 0.0) * 9.0));
          gl_FragColor = vec4(mix(plano, cielo, uSky), 1.0);
          #include <colorspace_fragment>
        }`
    });
    const triGeo = new THREE.BufferGeometry();
    triGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const fondo = new THREE.Mesh(triGeo, fondoMat);
    Object.assign(fondo, { frustumCulled: false, renderOrder: -1e6, matrixAutoUpdate: false });
    scene.add(fondo);

    /* ───────── Terreno: aparece la parcela (tierra de obra) y después el mundo alrededor ─────────
       Opaco y con su propio frente de aparición (discard por distancia a la parcela, con un borde cian):
       así recibe tono, AO, sombras y niebla sin transparencias. */
    const GLSL_TERRENO = N.glsl('fbm', 'ruidoValor') + `
      // Distancia con signo a un rectángulo centrado (fórmula clásica de distancias con signo)
      float sdCaja(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
      // Albedos de tierra seca de secano (0,2-0,35); «mpp»: metros por píxel, para apagar el grano fino
      // cuando un píxel abarca más que él (sin centelleo a lo lejos ni al girar)
      vec3 albedoTerreno(vec2 p, float dParcela, float mpp) {
        float fino = mix(0.5, 0.55 * ruidoValor(p * 2.3) + 0.45 * ruidoValor(p * 7.7), 1.0 - smoothstep(0.03, 0.2, mpp));
        float n1 = fbm(p * 0.03 + 3.1, 4), n2 = fbm(p * 0.11 + 11.7, 3);
        vec3 tierraObra = vec3(0.29, 0.225, 0.18);                                                          // tierra removida
        vec3 fuera = mix(vec3(0.36, 0.31, 0.25), vec3(0.38, 0.335, 0.24), smoothstep(-0.2, 0.35, n1));   // caliza → pasto seco
        fuera = mix(fuera, vec3(0.34, 0.255, 0.19), smoothstep(0.3, 0.65, -n1) * 0.5);                      // vetas rojizas
        fuera *= 0.9 + 0.12 * smoothstep(-0.4, 0.4, n2);                                                     // claros y sombras suaves
        return mix(tierraObra * (0.88 + 0.24 * fino), fuera * (0.86 + 0.28 * fino), smoothstep(0.0, 2.5, dParcela));
      }`;
    const uTerr = { uRev: { value: -10 }, uRimA: { value: 0 }, uRim: { value: C('#1eb8c9').multiplyScalar(1.3 / exposicion) } };
    const matTerreno = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.97, metalness: 0 });
    matTerreno.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uTerr, { uTTie: M.texturas.tierra.col });
      sh.vertexShader = 'varying vec3 vAqfP;\n' + sh.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\n  vAqfP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'varying vec3 vAqfP;\nuniform float uRev, uRimA;\nuniform vec3 uRim;\nuniform sampler2D uTTie;\n' + GLSL_TERRENO + '\n' + sh.fragmentShader
        // (las derivadas, antes del discard)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  float aqfD = sdCaja(vAqfP.xz, vec2(13.0, 9.0));\n'
          + '  vec2 aqfFw = vec2(max(fwidth(vAqfP.x), fwidth(vAqfP.z)), fwidth(aqfD));\n  if (aqfD > uRev) discard;')
        // Cerca de la parcela, el grano de la tierra seca de verdad (textura CC0 «tierra», la misma del jardín en
        // obra: solo su luminancia y a medias, en dos escalas giradas para que no se vea la repetición)
        .replace('#include <map_fragment>', `#include <map_fragment>
  diffuseColor.rgb *= albedoTerreno(vAqfP.xz, aqfD, aqfFw.x);
  float aqfT1 = dot(texture(uTTie, vAqfP.xz / 2.3).rgb, vec3(0.2126, 0.7152, 0.0722));
  float aqfT2 = dot(texture(uTTie, mat2(0.6, 0.8, -0.8, 0.6) * vAqfP.xz / 3.7 + 0.31).rgb, vec3(0.2126, 0.7152, 0.0722));
  float aqfDet = mix(aqfT1, aqfT2, smoothstep(-0.3, 0.3, fbm(vAqfP.xz * 0.13 + 2.0, 2))) / 0.127;
  float aqfCerca = (1.0 - smoothstep(3.0, 26.0, aqfD)) * (1.0 - smoothstep(0.03, 0.09, aqfFw.x));
  diffuseColor.rgb *= mix(1.0, clamp(1.0 + 0.5 * (aqfDet - 1.0), 0.6, 1.45), aqfCerca);`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += uRim * uRimA * (1.0 - smoothstep(0.0, aqfFw.y * 1.6 + 0.02, uRev - aqfD));');
    };
    const tShape = new THREE.Shape();
    tShape.moveTo(-2200, -2200); tShape.lineTo(2200, -2200); tShape.lineTo(2200, 2200); tShape.lineTo(-2200, 2200); tShape.closePath();
    const hueco = new THREE.Path(); hueco.moveTo(CX0, -CZ0); hueco.lineTo(CX0, -CZ1); hueco.lineTo(CX1, -CZ1); hueco.lineTo(CX1, -CZ0); hueco.closePath();
    tShape.holes.push(hueco);
    const terrGeo = new THREE.ShapeGeometry(tShape); terrGeo.rotateX(-Math.PI / 2);
    const terreno = new THREE.Mesh(terrGeo, matTerreno);
    terreno.position.y = -0.03; terreno.receiveShadow = true; terreno.visible = false;
    scene.add(terreno);

    // Horizonte genérico: lomas bajas a 1,6 km, ya veladas por la calima (sin tono: son «fondo»)
    const lomas = (() => {
      const n = 256, R = 1600, pos = [], idx = [];
      let s = 11; const r2 = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      const ondas = Array.from({ length: 6 }, (_, i) => ({ f: 1 + i * 2 + Math.floor(r2() * 3), a: (0.5 + r2()) / (1 + i * 0.7), p: r2() * 6.283 }));
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        let h = 0; for (const o of ondas) h += o.a * Math.sin(a * o.f + o.p);
        h = Math.max(6, 20 + 24 * h);
        pos.push(Math.cos(a) * R, -80, Math.sin(a) * R, Math.cos(a) * R, h, Math.sin(a) * R);
      }
      for (let i = 0; i < n; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        name: 'lomasP3', depthTest: false, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide,
        uniforms: Object.assign({ uTinte: { value: C('#8a989e') } }, uCielo),
        vertexShader: 'varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }',
        fragmentShader: `uniform vec3 uTinte, uCalima; varying vec3 vP;
          void main() {
            // Lomas veladas: la calima abajo y un poco del tinte (escalado con la luz de la hora) en las crestas
            vec3 t = uTinte * dot(uCalima, vec3(0.2126, 0.7152, 0.0722)) / 0.55;
            gl_FragColor = vec4(mix(uCalima, t, 0.3 * smoothstep(-20.0, 45.0, vP.y)), 1.0);
            #include <colorspace_fragment>
          }`
      }));
      Object.assign(m, { frustumCulled: false, renderOrder: -9e5, visible: false });
      return m;
    })();
    scene.add(lomas);

    // Perspectiva aérea: niebla lineal desde poco más allá de la parcela. Su color es el del horizonte
    // ya «des-revelado» (inverso del tono), para que la tierra lejana llegue al color del cielo de fondo.
    scene.fog = new THREE.Fog(0xdde8ea, 60, 220);

    /* ───────── Agua de la piscina (js/maqueta-agua.js): traza el vaso, el gresite y las cáusticas ───────── */
    const lamina = AGUA.crearAgua({ pisc: { PX0, PX1, PZ0, PZ1, D0, D1 }, coronacionY: 0.06, vuelo: VU, gresite: M.texturas.gresite.col, U: M.U });
    const water = lamina.mesh;
    water.visible = false; water.layers.enable(2);
    casa.add(water);
    // Reflejo plano de la casa en el agua: solo en escritorio de nivel alto (un render más, a media resolución)
    const reflejo = nivel >= 3 && !movil ? AGUA.crearReflejo({ escala: 0.5 }) : null;
    let reflejoOn = !!reflejo, claveReflejo = '';

    /* ───────── Retícula del plano (perspectiva), con huecos bajo la piscina ───────── */
    const gridMat = matCapa({
      uniforms: Object.assign({ uA: { value: 0 }, uC: { value: C('#bfeef3') } }, U),
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uA; uniform vec3 uC; uniform sampler2D uProxyZ; varying vec3 vW;
        float rejilla(vec2 p, float s){ vec2 g = abs(fract(p / s - 0.5) - 0.5) / fwidth(p / s); return 1.0 - min(min(g.x, g.y), 1.0); }
        void main(){
          vec2 p = vW.xz;
          if (p.x > ${CX0.toFixed(2)} && p.x < ${CX1.toFixed(2)} && p.y > ${CZ0.toFixed(2)} && p.y < ${CZ1.toFixed(2)}) discard;
          float d = length(p - vec2(-1.0, 0.0));
          float fade = 1.0 - smoothstep(14.0, 34.0, d);
          float a = max(rejilla(p, 1.0) * 0.16, rejilla(p, 5.0) * 0.38) * fade * uA;
          if (a < 0.004) discard;
          ${OCULTA}
          if (oc) discard;
          gl_FragColor = vec4(uC, a);
          #include <colorspace_fragment>
        }`
    });
    const grid = new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), gridMat);
    grid.position.y = -0.005; grid.renderOrder = 1; capa.add(grid);

    /* ───────── Cotas, lindero y símbolos de árbol (anotaciones del plano) ───────── */
    const annPts = []; const LABELS = [];
    function cota(a, b, off, texto) {
      const A = a.clone().add(off), B = b.clone().add(off);
      const ext = off.clone().normalize().multiplyScalar(0.25);
      annPts.push(a.clone().add(ext), A.clone().add(ext), b.clone().add(ext), B.clone().add(ext), A, B);
      const d = B.clone().sub(A).normalize(); const tk = d.clone().add(off.clone().normalize()).normalize().multiplyScalar(0.32);
      annPts.push(A.clone().sub(tk), A.clone().add(tk), B.clone().sub(tk), B.clone().add(tk));
      LABELS.push({ pos: A.clone().add(B).multiplyScalar(0.5), texto, cls: 'lbl--cota' });
    }
    cota(P(-13, 0, 9), P(13, 0, 9), P(0, 0, 1.6), '26,00 m');
    cota(P(13.2, 0, -9), P(13.2, 0, 9), P(1.6, 0, 0), '18,00 m');
    cota(P(PX0, 0, PZ1 + 0.35), P(PX1, 0, PZ1 + 0.35), P(0, 0, 0.7), '8,00 m');
    cota(P(PX0 - 0.35, 0, PZ0), P(PX0 - 0.35, 0, PZ1), P(-1.1, 0, 0), '4,00 m');
    cota(P(-9, L2 + S, -7), P(-2, L2 + S, -7), P(0, 0, -1.4), '7,00 m');
    LABELS.push({ pos: P(-0.6, L1 + 0.32, 0.62), texto: '▽ +3,50', cls: 'lbl--nivel' });
    LABELS.push({ pos: P(-9.35, PT + 0.45, -1.2), texto: '▽ +6,80', cls: 'lbl--nivel' });
    LABELS.push({ pos: P(PX1 + 0.3, -D1, PZ1), texto: '▽ −1,80', cls: 'lbl--nivel' });
    LABELS.push({ pos: P(PCX, 0.05, PCZ), texto: 'Piscina 8 × 4 m', cls: 'lbl--nota' });
    LABELS.push({ pos: P(-5.8, 0.1, 1.9), texto: 'Porche', cls: 'lbl--nota' });
    LABELS.push({ pos: P(0.6, L1 + 0.1, -3.4), texto: 'Terraza', cls: 'lbl--nota' });
    LABELS.push({ pos: P(3.7, 1.9, -2.4), texto: 'Escalera', cls: 'lbl--nota' });
    // Lindero (rectángulo de parcela)
    const lind = [P(-13, 0.01, -9), P(13, 0.01, -9), P(13, 0.01, 9), P(-13, 0.01, 9)];
    for (let i = 0; i < 4; i++) annPts.push(lind[i], lind[(i + 1) % 4]);
    // Árboles: símbolo en planta (círculo + cruz)
    const TREES = [[9.4, 6.2, 1.3, 'olivo'], [-11.2, 5.4, 1.2, 'olivo'], [-11.2, -3.6, 1.1, 'olivo'], [8.7, -4.8, 1.25, 'olivo'], [2.5, -8.3, 0.5, 'cipres'], [5.2, -8.3, 0.5, 'cipres'], [7.9, -8.3, 0.5, 'cipres'], [10.6, -8.3, 0.5, 'cipres']];
    for (const [x, z, r] of TREES) {
      const segs = 20;
      for (let i = 0; i < segs; i++) { const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2; annPts.push(P(x + Math.cos(a0) * r, 0.02, z + Math.sin(a0) * r), P(x + Math.cos(a1) * r, 0.02, z + Math.sin(a1) * r)); }
      annPts.push(P(x - r * 0.4, 0.02, z), P(x + r * 0.4, 0.02, z), P(x, 0.02, z - r * 0.4), P(x, 0.02, z + r * 0.4));
    }
    const annMat = matSimple('#7fe0ea', 1);
    const ann = crearLineas(pts2segs(annPts), annMat); ann.renderOrder = 6; capa.add(ann);

    // Nivel de obra (rectángulo amarillo que sube)
    const nivPts = []; const nv = [P(-9.6, 0, -7.6), P(5, 0, -7.6), P(5, 0, 8.6), P(-9.6, 0, 8.6)];
    for (let i = 0; i < 4; i++) nivPts.push(nv[i], nv[(i + 1) % 4]);
    const nivMat = matSimple('#ffd43b', 1.8);
    const nivelObra = crearLineas(pts2segs(nivPts), nivMat); nivelObra.renderOrder = 7; capa.add(nivelObra);

    // Etiquetas HTML (cotas)
    const lblWrap = document.getElementById('cotas');
    for (const L of LABELS) { const el = document.createElement('span'); el.className = 'lbl ' + L.cls; el.textContent = L.texto; lblWrap.appendChild(el); L.el = el; }
    const nivLbl = document.createElement('span'); nivLbl.className = 'lbl lbl--obra'; lblWrap.appendChild(nivLbl);

    /* ───────── Árboles (olivos y cipreses), aparecen al final (la etapa 2 los rehace) ───────── */
    const treeGroups = [];
    const matTronco = new THREE.MeshStandardMaterial({ color: '#5e5043', roughness: 1 });
    const matCopa = new THREE.MeshStandardMaterial({ color: '#7f9470', roughness: 1, flatShading: true });
    const matCipres = new THREE.MeshStandardMaterial({ color: '#4d6a4a', roughness: 1, flatShading: true });
    TREES.forEach(([x, z, r, tipo], i) => {
      const g = new THREE.Group(); g.position.set(x, 0, z);
      if (tipo === 'olivo') {
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.15, 1.5, 7).translate(0, 0.75, 0), matTronco);
        const cp = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1).scale(1, 0.72, 1).translate(0, 1.9, 0), matCopa);
        tr.castShadow = cp.castShadow = true; g.add(tr, cp);
      } else {
        const cp = new THREE.Mesh(new THREE.ConeGeometry(r, 5.2, 9).translate(0, 2.9, 0), matCipres);
        cp.castShadow = true; g.add(cp);
      }
      g.traverse((o) => o.layers.enable(2));
      g.scale.setScalar(0.001); g.visible = false; g.userData.i = i; treeGroups.push(g); scene.add(g);
    });

    /* ───────── Sol, sombras e iluminación de entorno ───────── */
    const sun = new THREE.DirectionalLight('#fff3df', 9);
    sun.castShadow = true;
    let tamSombra = nivel >= 3 ? 2048 : nivel === 2 && !movil ? 2048 : 1024;
    sun.shadow.mapSize.set(tamSombra, tamSombra);
    sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.025; sun.shadow.radius = nivel >= 3 ? 3 : 2;
    scene.add(sun, sun.target);
    const _v = new V3();
    // Sol en una dirección dada y cámara de sombras ajustada a la parcela vista desde el sol
    function orientarLuz(dir) {
      sun.position.copy(dir).normalize().multiplyScalar(70);
      M.U.uSolDir.value.copy(dir).normalize();
      M.U.uSolCol.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity);
      sun.target.position.set(0, 0, 0);
      sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
      sun.shadow.updateMatrices(sun);
      const cam = sun.shadow.camera, inv = cam.matrixWorldInverse;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const x of [-15, 15]) for (const y of [-2.5, 8.5]) for (const z of [-11, 11]) {
        _v.set(x, y, z).applyMatrix4(inv);
        x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y); z0 = Math.min(z0, _v.z); z1 = Math.max(z1, _v.z);
      }
      Object.assign(cam, { left: x0 - 0.5, right: x1 + 0.5, bottom: y0 - 0.5, top: y1 + 0.5, near: Math.max(0.5, -z1 - 2), far: -z0 + 60 });
      cam.updateProjectionMatrix();
      sombrasSucias = true;
    }
    let sombrasSucias = true;
    // Mientras llega el cielo HDR: el sol de la maqueta original (delante a la izquierda, 51°)
    orientarLuz(new V3(-14, 24, 13));

    // Entorno de respaldo: degradado de cielo y suelo cálido, en la misma escala que el HDR
    let envActual = null;
    function entornoProcedural() {
      const s = new THREE.Scene();
      const mat = new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false,
        uniforms: { top: { value: C('#5fb6db').multiplyScalar(1.3) }, hor: { value: C('#eef6f5').multiplyScalar(1.7) }, bot: { value: C('#a39a88').multiplyScalar(1.1) } },
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 top; uniform vec3 hor; uniform vec3 bot; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(hor, top, pow(h, 0.55)) : mix(hor, bot, pow(-h, 0.45)); gl_FragColor = vec4(c, 1.0); }'
      });
      s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), mat));
      const pm = new THREE.PMREMGenerator(renderer);
      const rt = pm.fromScene(s, 0.04);
      pm.dispose(); mat.dispose(); s.children[0].geometry.dispose();
      return rt;
    }
    envActual = entornoProcedural();
    scene.environment = envActual.texture;
    scene.environmentIntensity = factorIbl;

    /* IBL con suelo: el HDR «puresky» trae debajo del horizonte un reflejo azulado del cielo. Se cambia el
       hemisferio inferior por la radiancia de un suelo lambertiano iluminado por ese mismo cielo y el sol
       (L = albedo · E / π), fundido con la calima en los últimos grados. Así el rebote es cálido y los
       vidrios reflejan suelo y no cielo. */
    let datosEntorno = null;   // copia CPU para rehacer el PMREM si se pierde el contexto
    function entornoConSuelo(eq, eSol, colorSol) {
      const { width: w, height: h, data } = eq.image;
      const f = THREE.DataUtils.fromHalfFloat, toH = THREE.DataUtils.toHalfFloat, PI = Math.PI;
      const E = [0, 0, 0];
      for (let y = 0; y < h / 2; y += 2) {
        const el = (0.5 - (y + 0.5) / h) * PI, dw = (2 * PI / w) * (PI / h) * Math.cos(el) * 4, k = Math.sin(el) * dw;
        for (let x = 0; x < w; x += 2) { const o = (y * w + x) * 4; E[0] += f(data[o]) * k; E[1] += f(data[o + 1]) * k; E[2] += f(data[o + 2]) * k; }
      }
      const alb = [0.35, 0.3, 0.23], c = [colorSol.r, colorSol.g, colorSol.b];   // media de albedoTerreno()
      const Lg = alb.map((a, i) => (a * (E[i] + eSol * c[i])) / PI);
      M.U.uIrrCielo.value.set(E[0], E[1], E[2]).multiplyScalar(factorIbl);
      M.U.uExterior.value.set(Lg[0] + E[0] * 0.1, Lg[1] + E[1] * 0.1, Lg[2] + E[2] * 0.1).multiplyScalar(factorIbl);
      const nuevo = new Uint16Array(data);
      for (let y = Math.floor(h / 2); y < h; y++) {
        const el = (0.5 - (y + 0.5) / h) * 180;   // grados (negativos)
        const k = sm(0, -9, el);
        if (k <= 0) continue;
        for (let x = 0; x < w; x++) {
          const o = (y * w + x) * 4;
          for (let i = 0; i < 3; i++) nuevo[o + i] = toH(lerp(f(data[o + i]), Lg[i], k));
        }
      }
      datosEntorno = { nuevo, w, h };
      return pmremDe(datosEntorno);
    }
    function pmremDe({ nuevo, w, h }) {
      const tex = new THREE.DataTexture(nuevo, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
      // flipY como el HDR original (HDRLoader): las filas van del cénit al nadir. Sin él, el entorno quedaba
      // del revés (el suelo arriba y el cielo abajo) y la luz de relleno salía parda.
      Object.assign(tex, { mapping: THREE.EquirectangularReflectionMapping, colorSpace: THREE.LinearSRGBColorSpace,
        minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, flipY: true, needsUpdate: true });
      const pm = new THREE.PMREMGenerator(renderer);
      const rt = pm.fromEquirectangular(tex);
      pm.dispose(); tex.dispose();
      return rt;
    }

    /* ───────── Tono en JavaScript (para la niebla): Neutral y AgX de three.js r187 (MIT), portados ───────── */
    const mul = (m, v) => [0, 1, 2].map((i) => m[0][i] * v[0] + m[1][i] * v[1] + m[2][i] * v[2]);   // mat3 de GLSL (columnas)
    const SRGB_A_2020 = [[0.6274, 0.0691, 0.0164], [0.3293, 0.9195, 0.0880], [0.0433, 0.0113, 0.8956]];
    const R2020_A_SRGB = [[1.6605, -0.1246, -0.0182], [-0.5876, 1.1329, -0.1006], [-0.0728, -0.0083, 1.1187]];
    const AGX_IN = [[0.856627153315983, 0.137318972929847, 0.11189821299995], [0.0951212405381588, 0.761241990602591, 0.0767994186031903], [0.0482516061458583, 0.101439036467562, 0.811302368396859]];
    const AGX_OUT = [[1.1271005818144368, -0.1413297634984383, -0.14132976349843826], [-0.11060664309660323, 1.157823702216272, -0.11060664309660294], [-0.016493938717834573, -0.016493938717834257, 1.2519364065950405]];
    const TONO_JS = {
      neutral(c0, e) {
        let [r, g, b] = c0.map((x) => x * e);
        const x = Math.min(r, g, b), off = x < 0.08 ? x - 6.25 * x * x : 0.04;
        r -= off; g -= off; b -= off;
        const pico = Math.max(r, g, b), SC = 0.76;
        if (pico < SC) return [r, g, b];
        const d = 1 - SC, np = 1 - d * d / (pico + d - SC), s = np / pico;
        r *= s; g *= s; b *= s;
        const k = 1 - 1 / (0.15 * (pico - np) + 1);
        return [r + (np - r) * k, g + (np - g) * k, b + (np - b) * k];
      },
      agx(c0, e) {
        let v = mul(AGX_IN, mul(SRGB_A_2020, c0.map((x) => x * e)));
        v = v.map((x) => clamp((Math.log2(Math.max(x, 1e-10)) + 12.47393) / (4.026069 + 12.47393), 0, 1));
        v = v.map((x) => { const x2 = x * x, x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; });
        v = mul(R2020_A_SRGB, mul(AGX_OUT, v).map((x) => Math.pow(Math.max(0, x), 2.2)));
        return v.map((x) => clamp(x, 0, 1));
      }
    };
    // Radiancia que, con el tono y la exposición actuales, se ve como «d» (lineal). Iteración multiplicativa.
    function desrevelar(d) {
      const Tf = TONO_JS[tono], obj = d.map((x) => clamp(x, 0.003, 0.9));
      let L = obj.map((x) => x / exposicion);
      for (let i = 0; i < 40; i++) { const r = Tf(L, exposicion); L = L.map((x, k) => x * Math.pow(obj[k] / Math.max(r[k], 1e-6), 0.85)); }
      return L;
    }
    const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    const PLANO_LIN = [10, 61, 92].map((x) => lin(x / 255));
    // Tapas de sección con los colores del plano (fondo azul, trama cian y contorno claro), exactos tras el tono
    for (const [u, hex] of [['uRelleno', '#0c4466'], ['uTrama', '#3fc3d3'], ['uBorde', '#e9fbfc']]) {
      const c = C(hex), L = desrevelar([c.r, c.g, c.b]);
      M.corte.uniforms[u].value.setRGB(L[0], L[1], L[2], THREE.LinearSRGBColorSpace);
    }
    let horizonte = null;   // 256 colores (lineales) del horizonte del JPG, a +2..+5°
    function leerHorizonte(img) {
      try {
        const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
        const g = cv.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, 256, 128);
        const d = g.getImageData(0, 60, 256, 3).data;
        horizonte = [];
        for (let x = 0; x < 256; x++) {
          const c = [0, 0, 0];
          for (let y = 0; y < 3; y++) for (let i = 0; i < 3; i++) c[i] += lin(d[(y * 256 + x) * 4 + i] / 255) / 3;
          horizonte.push(c);
        }
      } catch (e) { horizonte = null; }
    }
    const HOR_PROC = [233, 243, 241].map((x) => lin(x / 255));   // cieloProc() a +3,5°
    // Calima: el horizonte del verano malagueño, aclarado hacia un blanco cálido
    function calimaDe(h) {
      const Y = 0.2126 * h[0] + 0.7152 * h[1] + 0.0722 * h[2], k = Math.min(0.88, Y * 2.8);
      return [1, 0.955, 0.88].map((w, i) => lerp(h[i], w * k, 0.75));
    }
    let nieblaClave = '';
    function colorNiebla(sky) {
      // dirección de la vista en el plano horizontal, en el convenio del JPG (mismo giro que el fondo)
      camera.getWorldDirection(_v);
      const g = uCielo.uGiro.value, c = Math.cos(g), s = Math.sin(g);
      const rx = c * _v.x - s * _v.z, rz = s * _v.x + c * _v.z;
      const u = Math.atan2(rz, rx) / (2 * Math.PI) + 0.5;
      const clave = `${sky.toFixed(3)}|${u.toFixed(2)}|${horizonte ? 1 : 0}`;
      if (clave === nieblaClave) return;
      nieblaClave = clave;
      let h = HOR_PROC;
      if (horizonte && uCielo.uHayCielo.value > 0.5) {
        h = [0, 0, 0];
        for (let k = -8; k <= 8; k++) { const p = horizonte[((Math.round(u * 256) + k) % 256 + 256) % 256]; for (let i = 0; i < 3; i++) h[i] += p[i] * uCielo.uIntens.value / 17; }
      }
      const cal = calimaDe(h);
      uCielo.uCalima.value.set(cal[0], cal[1], cal[2]);
      const L = desrevelar(PLANO_LIN.map((p, i) => lerp(p, cal[i], sky)));
      scene.fog.color.setRGB(L[0], L[1], L[2], THREE.LinearSRGBColorSpace);
    }

    /* ───────── Puntos interactivos ───────── */
    const HOT = { cocina: [-0.6, 1.5, -0.7], bano: [-1.95, 5.0, -5.25], suelos: [-6.2, 0.15, 1.9], fachada: [3.0, 2.5, -1.5], terraza: [0.6, 3.6, -3.4], instalaciones: [-4.8, 7.35, -5.6], pladur: [-7.6, 5.2, -1.15], piscina: [PCX, 0.05, PCZ], jardin: [7.2, 0.1, 4.6] };
    const hotWrap = document.getElementById('hotspots');
    const hotEls = [...hotWrap.querySelectorAll('.hotspot')].map((el) => {
      const izq = el.classList.contains('hotspot--izq');
      return { el, txt: el.querySelector('.hotspot__txt'), izq0: izq, izq, tw: 0, id: el.dataset.ficha, pos: new V3(...HOT[el.dataset.ficha]), behind: false };
    });
    const ray = new THREE.Raycaster();

    /* ───────── Tamaño y resolución ───────── */
    let W = 1, H = 1, dprActual = cal.dpr;
    let heroBajo = 0.55; // borde inferior del texto del inicio (fracción del alto)
    const heroCopy = document.querySelector('.hero__copy');
    let post = null;
    function tamBuffers() {
      const b = renderer.getDrawingBufferSize(new THREE.Vector2());
      proxyRT.setSize(b.x, b.y);
      if (reflejo) { reflejo.setSize(b.x, b.y); claveReflejo = ''; }
      U.uRes.value.copy(b);
      fondoMat.uniforms.uTam.value.copy(b);
      fondoMat.uniforms.uDpr.value = b.x / W;
      const d = b.x / W;
      matLineas.uniforms.uAncho.value = 1.3 * d; annMat.uniforms.uAncho.value = 1.05 * d; nivMat.uniforms.uAncho.value = 1.8 * d;
    }
    function fijarDpr(d) {
      dprActual = d;
      renderer.setPixelRatio(d);
      renderer.setSize(W, H, false);
      if (post) post.setSize(W, H, false);
      tamBuffers();
      pedir();
    }
    function resize() {
      const r = canvas.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
      if (heroCopy) heroBajo = clamp((heroCopy.getBoundingClientRect().bottom - stage.getBoundingClientRect().top) / H, 0.3, 0.8);
      renderer.setPixelRatio(dprActual);
      renderer.setSize(W, H, false);
      if (post) post.setSize(W, H, false);
      tamBuffers();
      camera.aspect = W / H; camera.updateProjectionMatrix();
      for (const h of hotEls) h.tw = 0;
      for (const L of LABELS) L.w = 0;
      pedir();
    }

    /* ───────── Estado y actualización por fotograma ───────── */
    const reloj = new N.Reloj();
    let uTh = 0, uPh = 0, uThT = 0, fichaId = AQF.ficha || null, focusK = fichaId ? 1 : 0, drag = null;
    const focusPos = new V3(); const tgt = new V3(); const tmp = new V3();
    if (fichaId && HOT[fichaId]) focusPos.set(...HOT[fichaId]);
    let vx = 0.66, vy = 0.55; // centro del modelo en pantalla (fracción)
    let tCur = AQF.stage.t || 0, primera = true, frameN = 0, tSombra = NaN, extSombra = NaN, rayosPend = true;
    const fmtNivel = (h) => (h >= 0 ? '+' : '−') + Math.abs(h).toFixed(2).replace('.', ',');
    const tIntro = () => (N.congelado && N.tiempoFijo === null ? 99 : reloj.t);

    function actualizar() {
      const dt = reloj.dt;
      const rm = RM();
      const salta = rm || N.congelado || primera;   // sin suavizados: se salta al objetivo
      const intro = rm ? 1 : clamp((tIntro() - 0.18) / 2.8, 0, 1);
      const target = AQF.stage.t || 0;
      tCur = salta ? target : tCur + (target - tCur) * Math.min(1, dt * 7);
      if (Math.abs(target - tCur) < 0.0004) tCur = target;
      const t = tCur;

      // Intro: se plotea el plano (barrido en diagonal) y después se extruye a 3D
      const iGrid = sm(0, 0.22, intro), iLines = sm(0.02, 0.06, intro), iExt = easeOut(sm(0.34, 0.92, intro)), iLbl = sm(0.8, 1, intro);
      uLin.uSweep.value = intro >= 1 ? 99 : lerp(-16.5, 18, sm(0.03, 0.4, intro));
      casa.scale.y = Math.max(0.002, iExt);
      grupoLineas.scale.y = casa.scale.y;

      // Nivel de obra
      const buildH = t < 0.08 ? -2.6 : t < 0.2 ? lerp(-2.6, 0.12, sm(0.08, 0.2, t)) : lerp(0.12, 7.6, sm(0.2, 0.56, t));
      clip.constant = buildH;
      const band = sm(0.07, 0.1, t) * (1 - sm(0.52, 0.57, t));
      uLin.uBuild.value = buildH;
      uLin.uUnder.value = 1 - sm(0.58, 0.74, t); // con la obra terminada, lo enterrado no se dibuja
      uLin.uPlanA.value = 0.92 * iLines;
      uLin.uBuiltA.value = lerp(0.32, 0.13, sm(0.5, 1, t));
      uLin.uBandA.value = band;
      uLin.uPlanAOc.value = 0.26 * iLines * (1 - sm(0.12, 0.4, t));
      const annA = iLbl * (1 - sm(0.02, 0.14, t));
      annMat.uniforms.uAlpha.value = 0.75 * annA * iGrid;
      gridMat.uniforms.uA.value = iGrid * (1 - 0.35 * sm(0.1, 0.4, t)) * (1 - sm(0.52, 0.8, t));
      nivMat.uniforms.uAlpha.value = band * 0.95;
      nivelObra.position.y = buildH;

      // Acabados por fases: obra gris → enfoscado y pintura → vidrio → agua → jardín
      M.blanco.color.lerpColors(COL.gris, COL.blanco, sm(0.45, 0.74, t));
      M.solado.color.lerpColors(COL.grisSol, COL.solado, sm(0.4, 0.68, t));
      M.coronacion.color.lerpColors(COL.grisSol, COL.coronacion, sm(0.4, 0.68, t));
      M.U.uObra.value = sm(0.42, 0.62, t);
      const kVidrio = sm(0.55, 0.78, t);
      M.ventana.opacity = M.cristal.opacity = kVidrio;
      M.ventana.visible = M.cristal.visible = kVidrio > 0.002;
      mallas.interior.visible = mallas.encimera.visible = t > 0.4;
      M.U.uCesped.value = sm(0.76, 0.94, t);
      // Tapas de sección mientras el nivel de obra corta algo (en coordenadas de la casa, que se estira en la intro)
      corte.visible = buildH > -1.85 && buildH < L2 + S + 0.62 && casa.scale.y > 0.999;
      M.corte.uniforms.uCorte.value = buildH;
      // Agua: sube de 5 cm sobre lo más hondo a 12 cm bajo la coronación; mientras se llena, revuelta y con espuma
      const fill = sm(0.6, 0.84, t), bulle = Math.sin(Math.PI * fill);
      water.visible = t > 0.6;
      water.position.y = lamina.u.uNivel.value = lerp(-D1 + 0.05, -0.12, fill);
      lamina.u.uTurb.value = 0.9 * bulle;
      lamina.u.uEspuma.value = 0.55 * bulle;
      lamina.u.uChorro.value.w = 1.4 * bulle;
      lamina.u.uTiempo.value = rm ? 7.3 : reloj.t;
      treeGroups.forEach((g) => {
        const k = easeOut(sm(0.78 + g.userData.i * 0.018, 0.92 + g.userData.i * 0.01, t));
        g.visible = k > 0.002; g.scale.setScalar(Math.max(0.002, k));
      });
      if (t !== tSombra || iExt !== extSombra) { tSombra = t; extSombra = iExt; sombrasSucias = true; }

      // Terreno: la parcela (tierra) aparece con la obra; el mundo, con los acabados
      const kParcela = sm(0.04, 0.14, t), kMundo = sm(0.56, 0.86, t);
      uTerr.uRev.value = lerp(-9.3, 0, kParcela) + (kMundo > 0 ? 13 * (Math.pow(140, kMundo) - 1) : 0);
      uTerr.uRimA.value = sm(0, 0.06, kParcela) * (1 - sm(0.85, 1, kParcela)) + sm(0, 0.06, kMundo) * (1 - sm(0.85, 1, kMundo));
      terreno.visible = kParcela > 0.001;
      lomas.visible = kMundo > 0.97;
      const sky = sm(0.55, 0.95, t);   // el mismo --sky que pone main.js
      fondoMat.uniforms.uSky.value = sky;

      // Cámara
      // Encuadre: en horizontal la maqueta va a la derecha del texto; en móvil y tableta vertical, debajo
      const desk = W >= 1181 || (W >= 768 && W / H >= 1.1);
      const tab = !desk && W >= 768;
      const p = AQF.stage.p || 0;
      const heroK = sm(0.06, 0.3, p);
      let cx = 0.5, cy = 0.56, fx = 0.6, fy = 0.8;
      if (desk) { cx = lerp(0.68, 0.64, heroK); cy = 0.56; fx = 0.6; fy = 0.8; }
      // Móvil y tableta en vertical: al inicio la maqueta se encaja en el hueco entre el texto y los botones de abajo
      const fondoV = tab ? 0.9 : 0.88;
      // En tableta se deja más hueco bajo los datos del inicio para que no los pise la cota de la cubierta
      const fy0 = clamp((fondoV - heroBajo - (tab ? 0.06 : 0.03)) * 1.29, 0.3, 0.6), cy0 = Math.max(fondoV - fy0 * 0.39, heroBajo + 0.02 + fy0 * 0.39); // en pantallas bajas asoma por abajo en vez de tapar los botones
      if (!desk) { const fin = sm(0, 1, AQF.stage.k3 || 0); cx = 0.5; cy = lerp(lerp(cy0, 0.69, heroK), 0.54, fin); fx = lerp(0.98, 1.22, fin); fy = lerp(fy0, 0.5, heroK); }
      if (AQF.stage.estatico) { cx = desk ? 0.66 : 0.5; cy = desk ? 0.56 : cy0; }
      if (fichaId) {
        if (W >= 768) { const libre = Math.max(0.25, (W - Math.min(480, W)) / W); cx = libre / 2; cy = 0.56; fx = libre * 0.9; fy = 0.8; } // ficha: panel lateral de 480 px
        else { cx = 0.5; cy = 0.17; fy = 0.4; } // ficha: hoja inferior
      }
      const kk = salta ? 1 : Math.min(1, dt * 4);
      vx += (cx - vx) * kk; vy += (cy - vy) * kk;
      focusK += ((fichaId ? 1 : 0) - focusK) * (salta ? 1 : Math.min(1, dt * 3));
      uTh += (uThT - uTh) * (salta ? 1 : Math.min(1, dt * 6));
      const ii = easeIO(sm(0.15, 1, intro));
      const sway = rm ? 0 : Math.sin(reloj.t / 4.2) * 3.2 * (1 - sm(0, 0.12, t));
      const th = lerp(56, lerp(36, 25, sm(0.3, 1, t)), ii) + sway + uTh;
      const ph = clamp(lerp(72, lerp(42, 22, sm(0.25, 1, t)), ii) + uPh, 8, 78);
      tgt.set(lerp(-1.4, -1.7, t), lerp(1.2, 2.0, t), lerp(0.4, 1.5, t));
      if (focusK > 0.001) tgt.lerp(focusPos, 0.55 * focusK);
      const R = 13.2;
      const tanV = Math.tan(deg(camera.fov / 2)), tanH = tanV * camera.aspect;
      let dist = Math.max(R / (tanV * fy), R / (tanH * fx));
      dist *= lerp(1.0, 0.88, sm(0.3, 1, t)) * (1 - 0.32 * focusK);
      const thR = deg(th), phR = deg(ph);
      camera.position.set(Math.sin(thR) * Math.cos(phR), Math.sin(phR), Math.cos(thR) * Math.cos(phR)).multiplyScalar(dist).add(tgt);
      camera.lookAt(tgt);
      camera.setViewOffset(W, H, -(vx - 0.5) * W, -(vy - 0.5) * H, W, H);
      if (VISTA) { camera.position.set(VISTA[0], VISTA[1], VISTA[2]); camera.lookAt(VISTA[3], VISTA[4], VISTA[5]); camera.setViewOffset(W, H, 0, 0, W, H); }
      camera.updateMatrixWorld();
      scene.fog.near = dist + 5; scene.fog.far = dist + 100;   // la parcela queda limpia; lo lejano, en calima
      colorNiebla(sky);

      const moviendo = Math.abs(target - tCur) > 0.0004 || intro < 1 || Math.abs(uThT - uTh) > 0.01 || Math.abs((fichaId ? 1 : 0) - focusK) > 0.002
        || Math.abs(cx - vx) > 0.001 || Math.abs(cy - vy) > 0.001 || !!drag;
      primera = false;
      const animado = !rm && !N.congelado && (water.visible || t < 0.12);
      return { moviendo, animado, rm, annA, band, buildH };
    }

    // Rótulos HTML y puntos: solo en los fotogramas que se dibujan
    function actualizarDom(est) {
      const { moviendo, rm, annA, band, buildH } = est;
      // Etiquetas de cota
      lblWrap.style.opacity = '1';
      for (const L of LABELS) L.el.style.opacity = annA.toFixed(3);
      if (annA > 0.01) for (const L of LABELS) {
        tmp.copy(L.pos); tmp.y *= casa.scale.y; tmp.project(camera);
        // La cota no se corta en el borde de la pantalla (en móvil la parcela asoma por los lados)
        if (!L.w) L.w = L.el.offsetWidth;
        const mx = Math.min(L.w / 2 + 4, W / 2), lx = clamp((tmp.x * 0.5 + 0.5) * W, mx, W - mx);
        L.el.style.transform = `translate(${lx.toFixed(1)}px, ${((-tmp.y * 0.5 + 0.5) * H).toFixed(1)}px) translate(-50%, -50%)`;
      }
      if (band > 0.01) {
        tmp.set(5, buildH, 8.6).project(camera);
        nivLbl.textContent = 'Nivel de obra ' + fmtNivel(buildH) + ' m';
        nivLbl.style.opacity = band.toFixed(3);
        nivLbl.style.transform = `translate(${((tmp.x * 0.5 + 0.5) * W + 10).toFixed(1)}px, ${((-tmp.y * 0.5 + 0.5) * H).toFixed(1)}px) translate(0, -50%)`;
      } else nivLbl.style.opacity = '0';

      // Puntos interactivos (posición + oclusión)
      if (hotWrap.classList.contains('is-on')) {
        frameN++;
        for (const h of hotEls) {
          tmp.copy(h.pos).project(camera);
          h.x = (tmp.x * 0.5 + 0.5) * W; h.y = (-tmp.y * 0.5 + 0.5) * H;
          h.el.style.transform = `translate(${h.x.toFixed(1)}px, ${h.y.toFixed(1)}px)`;
          if (!h.tw) h.tw = h.txt.offsetWidth;
        }
        // Caja de la etiqueta en cada posición, y si taparía el punto de otro (en móvil quedan muy juntos)
        const caja = (h, lado) => lado === 'arriba' ? [h.x - h.tw / 2, h.y - 46, h.x + h.tw / 2, h.y - 18]
          : lado === 'abajo' ? [h.x - h.tw / 2, h.y + 18, h.x + h.tw / 2, h.y + 46]
            : lado === 'izq' ? [h.x - 14 - h.tw, h.y - 13, h.x - 14, h.y + 13] : [h.x + 14, h.y - 13, h.x + 14 + h.tw, h.y + 13];
        const tapa = (h, lado) => { const c = caja(h, lado); return hotEls.some((o) => o !== h && o.x > c[0] - 14 && o.x < c[2] + 14 && o.y > c[1] - 14 && o.y < c[3] + 14); };
        const cabe = (h, lado) => { const c = caja(h, lado); return c[0] >= 2 && c[2] <= W - 2 && c[1] >= 70 && c[3] <= H - 4; };
        // Oclusión por rayos cada 8 fotogramas en movimiento y una vez más al pararse
        const rayos = rm || (moviendo ? frameN % 8 === 0 : rayosPend);
        for (const h of hotEls) {
          const { x } = h;
          // Si la etiqueta se saldría de la pantalla (móvil), cambia de lado
          if (h.tw) {
            const sobraDer = W - 6 - (x + 14 + h.tw), sobraIzq = x - 14 - h.tw - 6;
            let izq = h.izq0;
            if (!izq && sobraDer < 0 && sobraIzq > sobraDer) izq = true;
            else if (izq && sobraIzq < 0 && sobraDer > sobraIzq) izq = false;
            let lado = izq ? 'izq' : 'der';
            // Si tapa otro punto: el otro lado, debajo o encima, lo primero que quepa sin tapar nada
            if (tapa(h, lado)) lado = [izq ? 'der' : 'izq', 'abajo', 'arriba'].find((l) => cabe(h, l) && !tapa(h, l)) || lado;
            if (lado !== h.lado) {
              h.lado = lado;
              h.el.classList.toggle('hotspot--izq', lado === 'izq');
              h.el.classList.toggle('hotspot--abajo', lado === 'abajo');
              h.el.classList.toggle('hotspot--arriba', lado === 'arriba');
            }
          }
          if (rayos) {
            const d = camera.position.distanceTo(h.pos);
            ray.set(camera.position, tmp.copy(h.pos).sub(camera.position).normalize());
            ray.far = d - 0.35;
            const hit = ray.intersectObjects(solids, false).length > 0;
            if (hit !== h.behind) { h.behind = hit; h.el.classList.toggle('is-behind', hit); }
          }
          h.el.classList.toggle('is-activo', h.id === fichaId);
        }
        rayosPend = moviendo;
      }
    }

    /* ───────── Dibujo: escena → profundidad del proxy → capa del plano ───────── */
    function pasoProxy() {
      renderer.setRenderTarget(proxyRT);
      renderer.clear(true, true, false);
      renderer.autoClear = false;
      scene.overrideMaterial = matProxyEntero; camera.layers.set(1); renderer.render(scene, camera);
      scene.overrideMaterial = matProxyObra; camera.layers.set(2); renderer.render(scene, camera);
      scene.overrideMaterial = null;
      if (corte.visible) { camera.layers.set(3); renderer.render(scene, camera); }
      camera.layers.set(0);
      renderer.setRenderTarget(null);
    }
    // Reflejo plano: solo se rehace si cambian la cámara, la obra o el tamaño (las olas solo deforman la lectura)
    function pasoReflejo() {
      if (!reflejo) return;
      const on = reflejoOn && water.visible;
      lamina.u.uReflejoA.value = on ? 1 : 0;
      if (!on) return;
      const e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements;
      const clave = e.map((x) => x.toFixed(4)).join() + p[8].toFixed(4) + p[9].toFixed(4) + tCur.toFixed(4) + sun.intensity;
      if (clave === claveReflejo) return;
      claveReflejo = clave;
      const ok = reflejo.actualizar(renderer, scene, camera, lamina.u.uNivel.value, [water, fondo, lomas, corte], lamina.u.uReflejoMat.value);
      lamina.u.uReflejo.value = reflejo.textura;
      lamina.u.uReflejoA.value = ok ? 1 : 0;
    }
    function dibujar() {
      if (sombrasSucias) { renderer.shadowMap.needsUpdate = true; sombrasSucias = false; }
      renderer.autoClear = true;
      pasoReflejo();
      renderer.autoClear = true;
      if (post) post.render(reloj.dt); else renderer.render(scene, camera);
      pasoProxy();
      renderer.render(capa, camera);   // autoClear sigue en false: encima de lo ya dibujado
      renderer.autoClear = true;
    }

    /* ───────── Bucle bajo demanda y gobernador ───────── */
    let raf = 0, visible = true, perdido = false, necesita = true, ultRender = 0, prevCompleto = false, parado = true;
    let cieloListo = false, postListo = !conPost, texturasListas = false, avisadoListo = false, estables = 0;
    let nombreCielo = 'procedural';
    function pedir() {
      necesita = true;
      if (!raf && !perdido && visible) {
        if (parado) { reloj.pausar(); reloj.reanudar(); parado = false; prevCompleto = false; }
        raf = requestAnimationFrame(cuadro);
      }
    }
    function cuadro(ahora) {
      raf = 0;
      if (perdido || !visible) { parado = true; return; }
      reloj.tick(ahora);
      const est = actualizar();
      const completo = est.moviendo || necesita;
      // En reposo solo se dibuja si hay algo animado (agua, vaivén del plano), a 30 fps; para avisar de
      // «listo» hacen falta tres fotogramas seguidos ya estables, con el cielo y el posproceso cargados.
      const esperaListo = !avisadoListo && estables > 0;
      if (completo || esperaListo || (est.animado && ahora - ultRender >= 30)) {
        // El gobernador solo mide fotogramas completos seguidos (a 30 fps la duración no dice nada)
        if (completo && prevCompleto) gob.registrar(reloj.dtMs, ahora);
        prevCompleto = completo;
        necesita = false;
        dibujar();
        actualizarDom(est);
        ultRender = ahora;
        if (!avisadoListo) {
          estables = !est.moviendo && cieloListo && postListo && texturasListas ? estables + 1 : 0;
          if (estables >= 3) {
            avisadoListo = true;
            avisar({ nivel, dpr: dprActual, tono, exposicion, cielo: nombreCielo, t: +tCur.toFixed(4), ficha: fichaId, post: !!post, reflejo: !!reflejo });
          }
        }
      } else prevCompleto = false;
      if (est.moviendo || est.animado || necesita || (!avisadoListo && estables > 0)) raf = requestAnimationFrame(cuadro);
      else parado = true;
    }
    // Escalones del gobernador, del primero que se recorta al último (y se recuperan al revés)
    const gob = new N.Gobernador({
      escalones: [
        function dpr15(r) { fijarDpr(r ? Math.min(cal.dpr, 1.5) : cal.dpr); },
        function ao(r) { if (post) post.activar('ao', !r); },
        function dpr125(r) { fijarDpr(r ? Math.min(cal.dpr, 1.25) : Math.min(cal.dpr, 1.5)); },
        function sombras(r) {
          tamSombra = r ? Math.max(512, tamSombra / 2) : tamSombra * 2;
          sun.shadow.mapSize.set(tamSombra, tamSombra);
          if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
          sombrasSucias = true;
        },
        function bloom(r) { if (post) post.activar('bloom', !r); },
        function agua(r) { lamina.u.uCaus.value = r ? 0 : 1; reflejoOn = !!reflejo && !r; claveReflejo = ''; }
      ],
      alCambiar: (e) => { if (N.depurar) console.info('Maqueta 3D · gobernador', e); pedir(); }
    });

    /* ───────── Interacción ───────── */
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, th: uThT, ph: uPh, id: e.pointerId, mouse: e.pointerType === 'mouse' };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ }
      canvas.classList.add('is-drag');
      pedir();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      uThT = clamp(drag.th - (e.clientX - drag.x) * 0.22, -75, 75); uTh = uThT;
      if (drag.mouse) uPh = clamp(drag.ph + (e.clientY - drag.y) * 0.12, -16, 24);
      pedir();
    });
    const endDrag = (e) => { if (drag && e.pointerId === drag.id) { drag = null; canvas.classList.remove('is-drag'); pedir(); } };
    canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
    document.addEventListener('aqf:girar', (e) => { uThT = clamp(uThT + (e.detail || 1) * 25, -75, 75); pedir(); });
    document.addEventListener('aqf:ficha', (e) => {
      fichaId = e.detail && e.detail.id ? e.detail.id : null;
      if (fichaId && HOT[fichaId]) focusPos.set(...HOT[fichaId]);
      pedir();
    });
    document.addEventListener('aqf:stage', pedir);
    document.addEventListener('aqf:modo', () => { uThT = 0; uPh = 0; pedir(); });

    new ResizeObserver(resize).observe(canvas);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);
    N.vigilar(stage, (v) => { visible = v; if (v) pedir(); else reloj.pausar(); });
    N.alCambiarMovimiento(() => pedir());
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      perdido = true;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      respaldo('contexto perdido');
    });
    // Si el navegador recupera el contexto, three vuelve a subir la escena; el PMREM del cielo se rehace
    canvas.addEventListener('webglcontextrestored', () => {
      perdido = false;
      if (datosEntorno) { const rt = pmremDe(datosEntorno); if (envActual) envActual.dispose(); envActual = rt; scene.environment = rt.texture; }
      sombrasSucias = true;
      stage.classList.remove('no-webgl');
      stage.classList.add('is-3d');
      resize();
    });

    /* ───────── Arranque ─────────
       El cielo HDR se pide ya (el plano no lo necesita). Antes del primer fotograma se crea el
       posproceso y se compilan todos los programas (también lo que aparece más tarde: agua, árboles,
       terreno, vidrio) para su destino real, en paralelo si hay KHR_parallel_shader_compile: así no se
       compila nada dos veces ni hay tirones al bajar. Mientras, se ve el fondo CSS, idéntico al plano. */
    const pCielo = N.cargarCielo(renderer, hora.id, { resolucion: nivel >= 3 ? '1k' : '512', fondo: nivel >= 3 && !movil ? '4k' : '2k', entorno: false });
    pCielo.catch(() => {});
    resize();
    reloj.tick(performance.now());
    actualizar();
    if (conPost) {
      try {
        post = await N.crearPosproceso(renderer, scene, camera, {
          nivel, tonemapping: tono, exposicion,
          ao: { radio: 1.25, caida: 0.8, intensidad: 2.4 },
          bloom: { intensidad: 0.45, umbral: 2.2 / exposicion, radio: 0.6 }
        });
        post.setSize(W, H, false);
      } catch (e) {
        console.warn('Maqueta 3D: sin posproceso, render directo.', e);
        post = null; renderer.toneMapping = TONOS3[tono];
      }
    }
    postListo = true;
    {
      const paralelo = renderer.extensions.has('KHR_parallel_shader_compile');
      const ocultos = [water, terreno, lomas, corte, mallas.interior, mallas.encimera, ...treeGroups].filter((o) => !o.visible);
      ocultos.forEach((o) => { o.visible = true; });
      const vidrio = M.ventana.visible; M.ventana.visible = M.cristal.visible = true;
      renderer.setRenderTarget(post ? post.composer.inputBuffer : null);   // la escena va al búfer lineal del composer
      const p1 = paralelo ? renderer.compileAsync(scene, camera) : (renderer.compile(scene, camera), null);
      renderer.setRenderTarget(null);
      ocultos.forEach((o) => { o.visible = false; }); M.ventana.visible = M.cristal.visible = vidrio;
      const p2 = paralelo ? renderer.compileAsync(capa, camera) : (renderer.compile(capa, camera), null);
      await Promise.all([p1, p2].filter(Boolean).map((p) => p.catch(() => {})));
    }
    resize();
    actualizar();
    dibujar();
    stage.classList.add('is-3d');
    pedir();
    // Texturas CC0 de los materiales (512 px, ≈ 1,1 MB), ya con el primer fotograma en pantalla
    MAT.cargarTexturas(M, renderer).catch((e) => { if (N.depurar) console.info('Maqueta 3D: materiales sin texturas', e); })
      .then(() => { texturasListas = true; claveReflejo = ''; pedir(); });

    // Cielo HDR (IBL, sol medido y fondo). Si falla, se quedan el entorno y el cielo de respaldo.
    pCielo.then((cielo) => {
      const sol = cielo.sol;
      const rotY = Math.atan2(sol.direccion.z, sol.direccion.x) - deg(hora.azimut);   // el sol queda en hora.azimut
      const dir = sol.direccion.clone().applyAxisAngle(new V3(0, 1, 0), rotY);
      const intens = sol.difuso ? hora.solVelado : Math.max(sol.intensidad, 3) * factorSol;
      sun.color.copy(sol.color); sun.intensity = intens;
      orientarLuz(dir);
      const rt = entornoConSuelo(cielo.equirect, intens * Math.max(0, dir.y), sol.color);
      if (envActual) envActual.dispose();
      envActual = rt;
      scene.environment = rt.texture;
      scene.environmentRotation.set(0, rotY, 0);
      if (cielo.fondo) {
        Object.assign(cielo.fondo, { generateMipmaps: false, minFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, needsUpdate: true });
        uCielo.uCielo.value = cielo.fondo; uCielo.uHayCielo.value = 1;
        leerHorizonte(cielo.fondo.image);
      }
      uCielo.uGiro.value = rotY;
      nieblaClave = '';
      nombreCielo = hora.id;
      cieloListo = true; pedir();
    }).catch((e) => { if (N.depurar) console.info('Maqueta 3D: cielo de respaldo', e); cieloListo = true; pedir(); });

    if (N.depurar) {
      AQF.maqueta3d = {
        THREE, renderer, scene, capa, camera, cal, sun, gob, M, lamina, corte, reflejo, get post() { return post; },
        info: () => ({ llamadas: renderer.info.render.calls, triangulos: renderer.info.render.triangles,
          programas: renderer.info.programs ? renderer.info.programs.length : 0, ...renderer.info.memory, dpr: dprActual, nivel })
      };
    }
  }
})();
