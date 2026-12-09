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
      for (const src of stage.querySelectorAll('.stage__fallback source[data-srcset]')) { src.srcset = src.dataset.srcset; src.removeAttribute('data-srcset'); }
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
  // Con red lenta, los módulos se piden ya y en paralelo (sin esperar a iniciar() ni, en el caso del
  // posproceso, a que el núcleo los importe tras montar la escena): modulepreload con las direcciones del
  // mapa de importación. Solo por http(s) (aquí ya lo es); con ?nivel=1 no hay posproceso.
  try {
    const mapa = JSON.parse(document.querySelector('script[type="importmap"]').textContent).imports;
    const urls = [mapa.three, mapa.aqf3d, ...['materiales', 'agua', 'obra', 'maquinas', 'fichas', 'paisaje', 'atrezo'].map((m) => new URL('maqueta-' + m + '.js', BASE).href)];
    if (nivelUrl !== 1) urls.push(mapa.postprocessing, mapa.n8ao);
    for (const href of urls) {
      if (!href) continue;
      const l = document.createElement('link');
      l.rel = 'modulepreload'; l.href = href;
      document.head.appendChild(l);
    }
  } catch (e) { /* sin mapa legible: se cargan al importarlos */ }
  const arrancar = () => iniciar().catch((e) => { console.warn('Maqueta 3D: se queda el alzado.', e); respaldo('error'); });
  if ('requestIdleCallback' in window) requestIdleCallback(arrancar, { timeout: 900 }); else setTimeout(arrancar, 120);

  async function iniciar() {
    const [THREE, N, BGU, MAT, AGUA, OBRA, FICH, PAI, ATR] = await Promise.all([
      import('three'), import('aqf3d'), import('three/addons/utils/BufferGeometryUtils.js'),
      import(new URL('maqueta-materiales.js', BASE).href), import(new URL('maqueta-agua.js', BASE).href),
      import(new URL('maqueta-obra.js', BASE).href), import(new URL('maqueta-fichas.js', BASE).href),
      import(new URL('maqueta-paisaje.js', BASE).href), import(new URL('maqueta-atrezo.js', BASE).href)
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
    /* Sombras: en escritorio (nivel ≥ 2), PCSS: penumbra que crece con la distancia entre lo que tapa y lo que
       recibe (Fernando, «Percentage-Closer Soft Shadows», NVIDIA 2005), sobre el mapa de profundidad sin
       comparar de BasicShadowMap (se cambia su getShadow del ShaderChunk, ver más abajo); en móvil y nivel 1,
       el PCF de r187 (disco de Vogel) con mapa de 1024. */
    const conPCSS = nivel >= 2 && !movil;
    renderer.shadowMap.type = conPCSS ? THREE.BasicShadowMap : THREE.PCFShadowMap;
    if (conPCSS) {
      const BASICA = `if ( frustumTest ) {
				float depth = texture2D( shadowMap, shadowCoord.xy ).r;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					shadow = step( depth, shadowCoord.z );
				#else
					shadow = step( shadowCoord.z, depth );
				#endif
			}`;
      const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
      if (chunk.split(BASICA).length === 2) {
        // shadowRadius trae K: texels de penumbra por unidad de profundidad (orientarLuz). Profundidad del
        // receptor corregida con el plano del receptor (Isidoro, «Shadow Mapping: GPU-based Tips and
        // Techniques», GDC 2006): las derivadas se toman antes de cualquier rama. Muestras en disco de Vogel
        // (espiral de ángulo áureo, Vogel 1979) giradas por píxel con el hash lowbias32 (C. Wellons, dominio
        // público), el mismo del núcleo. Código propio.
        THREE.ShaderChunk.shadowmap_pars_fragment = chunk.replace(BASICA, `vec3 aqfDx = dFdx( shadowCoord.xyz ), aqfDy = dFdy( shadowCoord.xyz );
			float aqfDet = aqfDx.x * aqfDy.y - aqfDx.y * aqfDy.x;
			vec2 aqfG = abs( aqfDet ) > 1e-14 ? vec2( aqfDy.y * aqfDx.z - aqfDx.y * aqfDy.z, aqfDx.x * aqfDy.z - aqfDy.x * aqfDx.z ) / aqfDet : vec2( 0.0 );
			vec2 aqfTx = 1.0 / shadowMapSize;
			aqfG = clamp( aqfG * aqfTx, vec2( -4e-4 ), vec2( 4e-4 ) ) / aqfTx;
			if ( frustumTest ) {
				uvec2 aqfPx = uvec2( gl_FragCoord.xy );
				uint aqfH = aqfPx.x * 0x9e3779b9u + aqfPx.y * 0x85ebca6bu;
				aqfH ^= aqfH >> 16u; aqfH *= 0x7feb352du; aqfH ^= aqfH >> 15u; aqfH *= 0x846ca68bu; aqfH ^= aqfH >> 16u;
				float aqfPhi = float( aqfH >> 8u ) * ( 6.2831853 / 16777216.0 );
				float zb = 0.0, nb = 0.0;
				for ( int i = 0; i < 16; i ++ ) {
					float a = float( i ) * 2.39996323 + aqfPhi;
					vec2 o = vec2( cos( a ), sin( a ) ) * sqrt( ( float( i ) + 0.5 ) / 16.0 ) * 10.0 * aqfTx;
					float d = texture2D( shadowMap, shadowCoord.xy + o ).r;
					if ( d < shadowCoord.z + dot( aqfG, o ) ) { zb += d; nb += 1.0; }
				}
				if ( nb > 0.0 ) {
					float pen = clamp( ( shadowCoord.z - zb / nb ) * shadowRadius, 0.9, 14.0 ), s = 0.0;
					for ( int i = 0; i < 24; i ++ ) {
						float a = float( i ) * 2.39996323 + aqfPhi + 1.3;
						vec2 o = vec2( cos( a ), sin( a ) ) * sqrt( ( float( i ) + 0.5 ) / 24.0 ) * pen * aqfTx;
						s += step( shadowCoord.z + dot( aqfG, o ), texture2D( shadowMap, shadowCoord.xy + o ).r );
					}
					shadow = s / 24.0;
				}
			}`);
      }
    }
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
    // Claves de obra: muro (ladrillo → revoco), estr (hormigón: losa, pilares, forjados, escalera), gresite
    // (vaso), base (solera del solado), coronacion, cesped, ventana, perfil, cristal, clima, muebles…
    const GEO = {}; const EDGES = []; const PROXY = []; const CAJAS = []; const VANOS = [];
    const add = (k, g) => (GEO[k] ||= []).push(g);
    function box(k, sx, sy, sz, x, y, z, o = {}) {
      const g = new THREE.BoxGeometry(sx, sy, sz);
      g.translate(x, y + sy / 2, z);
      const c = { k, min: [x - sx / 2, y, z - sz / 2], max: [x + sx / 2, y + sy, z + sz / 2], vano: o.vano, orden: o.orden || 0, solido: o.solido !== false };
      CAJAS.push(c);
      if (o.edges !== false) EDGES.push({ g: new THREE.EdgesGeometry(g, 25), k, c });
      if (o.proxy !== false) PROXY.push(g);
      return c;
    }
    // Muro con huecos. eje 'x': corre en X, en z = c. Huecos: [a0, a1, y0, y1] con y relativo a la base.
    function muro(eje, c, a0, a1, base, h, t, huecos = []) {
      let cur = a0;
      const pieza = (s0, s1, v0, v1) => {
        const len = s1 - s0, hh = v1 - v0, mid = (s0 + s1) / 2;
        if (len <= 0.001 || hh <= 0.001) return;
        if (eje === 'x') box('muro', len, hh, t, mid, v0, c); else box('muro', t, hh, len, c, v0, mid);
      };
      for (const [b0, b1, h0, h1] of huecos.slice().sort((p, q) => p[0] - q[0])) {
        pieza(cur, b0, base, base + h);
        pieza(b0, b1, base, base + h0);
        pieza(b0, b1, base + h1, base + h);
        // vidrio (con el interior trazado detrás) + montante
        const w = b1 - b0, hy = h1 - h0, mid = (b0 + b1) / 2, vano = VANOS.length;
        VANOS.push({ eje, c, a0: b0, a1: b1, y0: base + h0, y1: base + h1 });
        if (eje === 'x') box('ventana', w, hy, 0.04, mid, base + h0, c, { edges: false, vano });
        else box('ventana', 0.04, hy, w, c, base + h0, mid, { edges: false, vano });
        const parts = w > 2.4 ? 3 : w > 1.4 ? 2 : 1;
        for (let i = 1; i < parts; i++) {
          const p = b0 + (w * i) / parts;
          if (eje === 'x') box('perfil', 0.06, hy, 0.1, p, base + h0, c, { proxy: false, vano }); else box('perfil', 0.1, hy, 0.06, c, base + h0, p, { proxy: false, vano });
        }
        if (eje === 'x') box('perfil', w, 0.06, 0.1, mid, base + h1 - 0.06, c, { edges: false, proxy: false, vano });
        else box('perfil', 0.1, 0.06, w, c, base + h1 - 0.06, mid, { edges: false, proxy: false, vano });
        cur = b1;
      }
      pieza(cur, a1, base, base + h);
    }
    function barandilla(x0, z0, x1, z1, y) { // vidrio sin perfiles
      const len = Math.hypot(x1 - x0, z1 - z0);
      const orden = 0.86 + 0.025 * (CAJAS.filter((c) => c.k === 'cristal').length % 6);
      if (Math.abs(z1 - z0) < 0.01) box('cristal', len, 1.0, 0.03, (x0 + x1) / 2, y, z0, { proxy: false, orden });
      else box('cristal', 0.03, 1.0, len, x0, y, (z0 + z1) / 2, { proxy: false, orden });
    }

    const T = 0.25, H1 = 3.2, S = 0.3, L1 = H1 + S, H2 = 3.0, L2 = L1 + H2;
    // Cimentación: losa bajo la casa (lo primero de la estructura)
    box('estr', 12.3, 0.35, 7.8, -3, -0.35, -3.25, { edges: false, proxy: false });
    // Planta baja
    box('suelo', 11.5, 0.12, 7.0, -3, 0, -3.25, { edges: false, proxy: false });
    muro('x', 0.5 - T / 2, -9, 3, 0, H1, T, [[-8.4, -4.6, 0, 2.7], [-3.8, 1.8, 0, 2.7]]);
    muro('x', -7 + T / 2, -9, 3, 0, H1, T, [[-7.5, -5.5, 1.0, 2.2], [-3.2, -2.2, 0, 2.3], [0, 1.6, 1.0, 2.2]]);
    muro('z', 3 - T / 2, -7 + T, 0.5 - T, 0, H1, T, [[-5, -3.2, 0.9, 2.3]]);
    muro('z', -9 + T / 2, -7 + T, 0.5 - T, 0, H1, T, [[-4.5, -2, 0.9, 2.3]]);
    box('muro', 0.12, H1, 3.2, -4.2, 0, -5.15, { edges: false, proxy: false });
    box('estr', 12, S, 7.5, -3, H1, -3.25);                // forjado
    box('estr', 6.5, S, 2.5, -5.75, H1, 1.75);             // porche / balcón
    // Pilares: los del porche, a la vista, y los de las esquinas y entre huecos, dentro de los muros (se ven
    // con la estructura y luego los tapan las hiladas)
    const PILARES = [];
    const pilar = (x, z, y0, y1, a = 0.23, vista = false) => { box('estr', a, y1 - y0, a, x, y0, z, vista ? {} : { edges: false, proxy: false }); PILARES.push({ x, z, y0, y1 }); };
    pilar(-8.8, 2.85, 0, H1, 0.22, true); pilar(-2.7, 2.85, 0, H1, 0.22, true);
    for (const [x, z] of [[-9 + T / 2, 0.5 - T / 2], [3 - T / 2, 0.5 - T / 2], [-9 + T / 2, -7 + T / 2], [3 - T / 2, -7 + T / 2], [-4.2, 0.5 - T / 2], [-4.35, -7 + T / 2], [-1.1, -7 + T / 2]]) pilar(x, z, 0, H1);
    // Muebles de bulto: se ven por los huecos mientras no hay vidrio; después los traza el propio vidrio
    // (MUEBLES, con su color) junto con las estancias
    const MUEBLES = [];
    const mueble = (k, color, sx, sy, sz, x, y, z) => {
      box(k, sx, sy, sz, x, y, z, { edges: false, proxy: false });
      MUEBLES.push({ min: CAJAS[CAJAS.length - 1].min, max: CAJAS[CAJAS.length - 1].max, color });
    };
    mueble('lacado', '#e9e7e2', 2.6, 0.9, 0.7, -0.3, 0.12, -2.45);       // isla de cocina (vuelo de 25 cm para sentarse)
    mueble('encimera', '#4d4a46', 2.7, 0.04, 1.0, -0.3, 1.02, -2.35);
    // dos taburetes de barra: asiento de roble, patas y reposapiés de acero negro
    for (const x of [-0.85, 0.25]) {
      const z = -1.66, fino = { edges: false, proxy: false };
      box('roble', 0.36, 0.04, 0.36, x, 0.75, z, fino);
      for (const [dx, dz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) box('junta', 0.024, 0.63, 0.024, x + dx, 0.12, z + dz, fino);
      for (const d of [-0.14, 0.14]) { box('junta', 0.3, 0.016, 0.016, x, 0.4, z + d, fino); box('junta', 0.016, 0.016, 0.3, x + d, 0.4, z, fino); }
    }
    // Sofá de tres plazas: bancada, brazos, respaldo y cojines algo más claros; delante, una alfombra; al lado,
    // una lámpara de pie (pie negro y pantalla de lino)
    // dos lámparas colgantes sobre la isla, a 72 cm de la encimera: cable, pantalla negra y difusor cálido
    for (const x of [-0.85, 0.25]) {
      const fino = { edges: false, proxy: false };
      box('junta', 0.008, H1 - 1.98, 0.008, x, 1.98, -2.45, fino);
      box('junta', 0.24, 0.2, 0.24, x, 1.78, -2.45, fino);
      box('ledC', 0.2, 0.006, 0.2, x, 1.776, -2.45, fino);
    }
    mueble('interior', '#8f8678', 2.6, 0.24, 0.9, -6.8, 0.12, -2.7);
    for (const x of [-7.99, -5.61]) mueble('interior', '#8f8678', 0.22, 0.5, 0.9, x, 0.12, -2.7);
    mueble('interior', '#8f8678', 2.16, 0.56, 0.2, -6.8, 0.36, -3.05);
    for (const x of [-7.35, -6.25]) {
      mueble('interior', '#b0a696', 1.06, 0.14, 0.66, x, 0.36, -2.6);
      mueble('interior', '#b0a696', 1.0, 0.36, 0.14, x, 0.5, -2.88);
    }
    mueble('interior', '#55626a', 2.4, 0.01, 1.7, -6.8, 0.121, -1.45);
    mueble('junta', '#2a2b2c', 0.03, 1.36, 0.03, -5.15, 0.12, -3.0);
    mueble('interior', '#efe4cc', 0.36, 0.3, 0.36, -5.15, 1.44, -3.0);
    // Planta primera
    muro('x', -1.2 - T / 2, -9, -2, L1, H2, T, [[-8.3, -6.1, 0, 2.5], [-5.3, -2.8, 0.9, 2.4]]);
    muro('x', -7 + T / 2, -9, -2, L1, H2, T, [[-6, -4, 1.1, 2.3]]);
    muro('z', -2 - T / 2, -7 + T, -1.2 - T, L1, H2, T, [[-3.2, -2.2, 0, 2.3], [-6, -4.5, 0.9, 2.4]]);
    muro('z', -9 + T / 2, -7 + T, -1.2 - T, L1, H2, T, [[-5, -3, 0.9, 2.4]]);
    for (const [x, z] of [[-9 + T / 2, -1.2 - T / 2], [-2 - T / 2, -1.2 - T / 2], [-9 + T / 2, -7 + T / 2], [-2 - T / 2, -7 + T / 2]]) pilar(x, z, L1, L2);
    box('estr', 7.2, S, 6.0, -5.5, L2, -4.1);
    const PT = L2 + S;
    box('muro', 7.2, 0.3, 0.15, -5.5, PT, -1.175); box('muro', 7.2, 0.3, 0.15, -5.5, PT, -7.025);
    box('muro', 0.15, 0.3, 5.7, -9.025, PT, -4.1); box('muro', 0.15, 0.3, 5.7, -1.975, PT, -4.1);
    box('clima', 0.9, 0.62, 0.38, -4.2, PT, -5.6); box('clima', 0.9, 0.62, 0.38, -5.4, PT, -5.6); // máquinas de clima
    // Dormitorio de la planta primera (cama y cabecero)
    mueble('interior', '#dcd6cc', 1.6, 0.45, 2.0, -7.0, L1, -5.75);
    mueble('interior', '#8a735c', 1.8, 1.1, 0.08, -7.0, L1, -6.71);
    /* Estancias que enseñan los cortes de las fichas (cocina abajo; baño y tabiques de pladur arriba). Los
       muebles entran también en el trazado de los vidrios (MUEBLES). */
    /* Cocina (muro norte de la planta baja): un kit de poco detalle pero que se lee de cerca. Cuerpos oscuros
       (se ven en las juntas de 1 cm entre frentes lacados, en la gola bajo la encimera y en el zócalo),
       encimera de piedra con el fregadero bajo encimera y su grifo, placa de inducción (las zonas, dibujadas
       en su vidrio), campana integrada bajo los altos y columna de horno. */
    {
      const fino = { edges: false, proxy: false }, ZF = -6.15;   // frente de los bajos
      const frente = (x0, x1, y0, y1, z = ZF, k = 'lacado') => box(k, x1 - x0 - 0.01, y1 - y0 - 0.01, 0.02, (x0 + x1) / 2, y0 + 0.005, z - 0.01, fino);
      mueble('junta', '#e9e7e2', 4.15, 0.86, 0.58, 0.075, 0.12, -6.46);    // cuerpo de los bajos (x −2…2,15)
      for (const [x0, x1, n] of [[-2.0, -1.4, 1], [-1.4, -0.7, 3], [-0.7, 0.0, 1], [0.0, 0.45, 1], [0.45, 0.85, 1], [0.85, 1.25, 1], [1.25, 1.85, 1], [1.85, 2.15, 1]]) {
        if (n === 1) frente(x0, x1, 0.22, 0.93);
        else for (const [y0, y1] of [[0.22, 0.43], [0.43, 0.68], [0.68, 0.93]]) frente(x0, x1, y0, y1);   // cajones bajo la placa
      }
      // encimera con el hueco del fregadero (x 0,52…1,18, z −6,62…−6,26)
      box('encimera', 2.52, 0.04, 0.64, -0.74, 0.98, -6.43, fino); box('encimera', 0.97, 0.04, 0.64, 1.665, 0.98, -6.43, fino);
      box('encimera', 0.66, 0.04, 0.13, 0.85, 0.98, -6.685, fino); box('encimera', 0.66, 0.04, 0.15, 0.85, 0.98, -6.185, fino);
      // fregadero bajo encimera (18 cm de fondo), su desagüe y el grifo de caño alto
      box('acero', 0.66, 0.01, 0.36, 0.85, 0.83, -6.44, fino);
      box('acero', 0.01, 0.18, 0.36, 0.525, 0.84, -6.44, fino); box('acero', 0.01, 0.18, 0.36, 1.175, 0.84, -6.44, fino);
      box('acero', 0.66, 0.18, 0.01, 0.85, 0.84, -6.615, fino); box('acero', 0.66, 0.18, 0.01, 0.85, 0.84, -6.265, fino);
      box('junta', 0.06, 0.003, 0.06, 0.85, 0.84, -6.44, fino);
      box('acero', 0.03, 0.34, 0.03, 0.85, 1.02, -6.69, fino); box('acero', 0.026, 0.026, 0.24, 0.85, 1.335, -6.58, fino);
      box('acero', 0.026, 0.05, 0.026, 0.85, 1.29, -6.47, fino); box('acero', 0.08, 0.012, 0.012, 0.9, 1.25, -6.69, fino);
      box('vitro', 0.62, 0.008, 0.52, -1.05, 1.02, -6.43, fino);           // placa de inducción
      // altos (x −1,95…−0,15): cuerpo, tres puertas y la campana integrada sobre la placa
      mueble('junta', '#e9e7e2', 1.8, 0.7, 0.33, -1.05, 1.45, -6.585);
      for (const [x0, x1] of [[-1.95, -1.35], [-1.35, -0.75], [-0.75, -0.15]]) frente(x0, x1, 1.45, 2.15, -6.4);
      box('acero', 0.6, 0.04, 0.35, -1.05, 1.41, -6.575, fino);
      // costados y techos vistos, lacados como los frentes (desde arriba, el cuerpo oscuro parecía una caja negra)
      box('lacado', 1.8, 0.02, 0.35, -1.05, 2.15, -6.575, fino); box('lacado', 0.02, 0.7, 0.35, -1.96, 1.45, -6.575, fino); box('lacado', 0.02, 0.7, 0.35, -0.14, 1.45, -6.575, fino);
      box('lacado', 0.02, 0.86, 0.6, -2.01, 0.12, -6.45, fino);
      // columna de horno (x 2,15…2,75): cajón, horno (marco de acero, vidrio y tirador) y puerta de despensa
      mueble('junta', '#e9e7e2', 0.6, 2.08, 0.58, 2.45, 0.12, -6.46);
      frente(2.15, 2.75, 0.22, 0.6); frente(2.15, 2.75, 1.18, 2.2);
      box('acero', 0.58, 0.57, 0.025, 2.45, 0.6, -6.155, fino); box('vitro', 0.46, 0.3, 0.004, 2.45, 0.7, -6.141, fino);
      box('acero', 0.5, 0.02, 0.02, 2.45, 1.1, -6.125, fino);
      box('lacado', 0.6, 0.02, 0.6, 2.45, 2.2, -6.45, fino); box('lacado', 0.02, 1.18, 0.6, 2.14, 1.02, -6.45, fino);
    }
    box('suelo1', 6.5, 0.012, 5.3, -5.5, L1, -4.1, { edges: false, proxy: false });  // suelo de la planta primera
    // Baño (x −3,95…−2,25, z −6,75…−3,9): tabiques de pladur con su estructura metálica (montantes cada 60 cm)
    const tabique = (k, sx, sy, sz, x, y, z) => { box(k, sx, sy, sz, x, y, z, { edges: false, proxy: false }); MUEBLES.push({ min: CAJAS[CAJAS.length - 1].min, max: CAJAS[CAJAS.length - 1].max, color: '#e4e0d8' }); };
    tabique('pladur', 0.0125, H2, 2.85, -3.90875, L1, -5.325);               // placa del lado del baño…
    box('alicatado', 0.0025, H2, 2.85, -3.90125, L1, -5.325, { edges: false, proxy: false });   // …alicatada
    tabique('pladur', 0.015, H2, 1.65, -3.9925, L1, -4.725);                 // placa del dormitorio (la otra se aparta)
    for (const z of [-6.725, -6.15, -5.55, -4.95, -4.35, -3.975]) box('montante', 0.07, H2, 0.05, -3.95, L1, z, { edges: false, proxy: false });
    box('montante', 0.07, 0.04, 2.85, -3.95, L1, -5.325, { edges: false, proxy: false }); box('montante', 0.07, 0.04, 2.85, -3.95, L2 - 0.04, -5.325, { edges: false, proxy: false });
    tabique('pladur', 1.0, H2, 0.015, -3.45, L1, -3.8575); tabique('pladur', 1.0, H2, 0.0125, -3.45, L1, -3.94125);
    box('alicatado', 1.0, H2, 0.0025, -3.45, L1, -3.94875, { edges: false, proxy: false });
    // Alicatado de los muros del baño (5 mm sobre su cara de dentro; en el muro este, alrededor de la ventana)
    const alic = (sx, sy, sz, x, y, z) => box('alicatado', sx, sy, sz, x, y, z, { edges: false, proxy: false });
    alic(1.65, H2, 0.005, -3.075, L1, -6.7475);
    alic(0.005, H2, 0.745, -2.2525, L1, -6.3725); alic(0.005, H2, 0.6, -2.2525, L1, -4.2);
    alic(0.005, 0.9, 1.5, -2.2525, L1, -5.25); alic(0.005, H2 - 2.4, 1.5, -2.2525, L1 + 2.4, -5.25);
    tabique('pladur', 0.7, H2 - 2.1, 0.1, -2.6, L1 + 2.1, -3.9);                // dintel de la puerta
    for (const x of [-3.9, -3.45, -2.98]) box('montante', 0.05, H2, 0.07, x, L1, -3.9, { edges: false, proxy: false });
    const PLACA = { min: [-4.0, L1, -6.75], max: [-3.985, L2, -5.55] };      // la placa que se aparta en la ficha de pladur
    mueble('sanitario', '#f2f1ee', 1.55, 0.008, 0.9, -3.1, L1 + 0.012, -6.27);  // plato de ducha a ras de suelo
    mueble('interior', '#9aa6a8', 0.7, 0.012, 0.45, -3.0, L1 + 0.012, -5.45);   // alfombrilla de baño a la salida de la ducha
    box('mampara', 0.9, 2.0, 0.01, -3.45, L1, -5.82, { edges: false, proxy: false, orden: 0.95 });   // mampara
    {
      const fino = { edges: false, proxy: false };
      box('acero', 0.8, 0.003, 0.05, -3.1, L1 + 0.02, -6.64, fino);                 // rejilla del sumidero lineal
      box('acero', 0.02, 2.0, 0.03, -3.89, L1 + 0.02, -5.82, fino);                 // perfil de pared de la mampara…
      box('acero', 0.015, 0.015, 0.93, -3.3, L1 + 2.0, -6.285, fino);               // …y su brazo estabilizador
      box('acero', 0.02, 0.02, 0.35, -3.1, L1 + 2.18, -6.575, fino); box('acero', 0.25, 0.012, 0.25, -3.1, L1 + 2.16, -6.4, fino);   // rociador
      box('acero', 0.08, 0.12, 0.04, -3.1, L1 + 1.05, -6.73, fino);                 // mezclador
      // lavabo en el tabique oeste (de frente a la cámara de la ficha): mueble suspendido de roble, encimera,
      // lavabo sobre encimera, grifo de pared y espejo con tira de luz
      mueble('roble', '#8a735c', 0.46, 0.4, 0.8, -3.67, L1 + 0.45, -5.25);
      box('sanitario', 0.48, 0.02, 0.82, -3.66, L1 + 0.85, -5.25, fino);
      box('sanitario', 0.36, 0.012, 0.46, -3.62, L1 + 0.87, -5.25, fino);
      box('sanitario', 0.012, 0.12, 0.46, -3.794, L1 + 0.87, -5.25, fino); box('sanitario', 0.012, 0.12, 0.46, -3.446, L1 + 0.87, -5.25, fino);
      box('sanitario', 0.336, 0.12, 0.012, -3.62, L1 + 0.87, -5.474, fino); box('sanitario', 0.336, 0.12, 0.012, -3.62, L1 + 0.87, -5.026, fino);
      box('acero', 0.22, 0.022, 0.022, -3.79, L1 + 1.06, -5.25, fino); box('acero', 0.012, 0.05, 0.05, -3.893, L1 + 1.14, -5.25, fino);
      box('espejo', 0.008, 0.8, 0.7, -3.894, L1 + 1.18, -5.25, fino);
      box('led', 0.01, 0.012, 0.66, -3.886, L1 + 1.166, -5.25, fino);
      // inodoro suspendido (contra el tabique sur) y su pulsador
      mueble('sanitario', '#f2f1ee', 0.34, 0.16, 0.48, -3.56, L1 + 0.22, -4.21);
      box('sanitario', 0.37, 0.04, 0.54, -3.56, L1 + 0.38, -4.24, fino);
      box('acero', 0.24, 0.16, 0.012, -3.56, L1 + 1.0, -3.956, fino);
    }
    // Barandillas de vidrio
    barandilla(-2, 0.5, 3, 0.5, L1); barandilla(3, -5.5, 3, 0.5, L1);
    barandilla(-9, 3.0, -2.5, 3.0, L1); barandilla(-9, 0.5, -9, 3.0, L1); barandilla(-2.5, 0.5, -2.5, 3.0, L1);
    barandilla(4.3, -7, 4.3, -5.5, L1);
    // Escalera exterior de obra
    const NE = 18, rise = L1 / NE, run = 5.8 / NE;
    for (let i = 0; i < NE; i++) box('estr', 1.2, (i + 1) * rise, run, 3.7, 0, 0.3 - (i + 0.5) * run);
    box('estr', 1.2, L1, 1.5, 3.7, 0, -6.25);
    // Piscina 8 × 4 m (somera 1,20 m en x = PX0, honda 1,80 m en x = PX1)
    const PX0 = -5.5, PX1 = 2.5, PZ0 = 3.8, PZ1 = 7.8, D0 = 1.2, D1 = 1.8, PCX = (PX0 + PX1) / 2, PCZ = (PZ0 + PZ1) / 2;
    box('gresite', 8.4, D1, 0.2, PCX, -D1, PZ0 - 0.1, { proxy: false });
    box('gresite', 8.4, D1, 0.2, PCX, -D1, PZ1 + 0.1, { proxy: false });
    box('gresite', 0.2, D0, 4.0, PX0 - 0.1, -D0, PCZ, { proxy: false });
    box('gresite', 0.2, D1, 4.0, PX1 + 0.1, -D1, PCZ, { proxy: false });
    {
      const fl = new THREE.BoxGeometry(Math.hypot(8, D1 - D0), 0.2, 4.0);
      fl.rotateZ(-Math.atan2(D1 - D0, 8)); fl.translate(PCX, -(D0 + D1) / 2 - 0.1, PCZ);
      EDGES.push({ g: new THREE.EdgesGeometry(fl, 25), k: 'gresite' });
      const flN = fl.toNonIndexed(); flN.deleteAttribute('uv');
      fl.computeBoundingBox();
      add('gresite', MAT.conAtributosCaja(flN, { min: fl.boundingBox.min.toArray(), max: fl.boundingBox.max.toArray() }, 0));
    }
    const VU = 0.03;   // vuelo de la coronación sobre el vaso
    // (orden: el lado, para colocarla dando la vuelta al vaso)
    box('coronacion', 8.7, 0.06, 0.35 + VU, PCX, 0, PZ0 - 0.175 + VU / 2, { orden: 0 }); box('coronacion', 8.7, 0.06, 0.35 + VU, PCX, 0, PZ1 + 0.175 - VU / 2, { orden: 0.5 });
    box('coronacion', 0.35 + VU, 0.06, 4.0 - 2 * VU, PX0 - 0.175 + VU / 2, 0, PCZ, { orden: 0.75 }); box('coronacion', 0.35 + VU, 0.06, 4.0 - 2 * VU, PX1 + 0.175 - VU / 2, 0, PCZ, { orden: 0.25 });
    // Solado exterior alrededor de la piscina (y bajo el porche)
    const DX0 = -9, DX1 = 5.5, DZ0 = 0.5, DZ1 = 9.0, CX0 = PX0 - 0.35, CX1 = PX1 + 0.35, CZ0 = PZ0 - 0.35, CZ1 = PZ1 + 0.35;
    // (solera de hormigón; las piezas de 60 × 60 van encima, una a una: ver «Solado» más abajo)
    box('base', DX1 - DX0, 0.15, CZ0 - DZ0, (DX0 + DX1) / 2, -0.15, (DZ0 + CZ0) / 2);
    box('base', DX1 - DX0, 0.15, DZ1 - CZ1, (DX0 + DX1) / 2, -0.15, (CZ1 + DZ1) / 2);
    box('base', CX0 - DX0, 0.15, CZ1 - CZ0, (DX0 + CX0) / 2, -0.15, PCZ);
    box('base', DX1 - CX1, 0.15, CZ1 - CZ0, (CX1 + DX1) / 2, -0.15, PCZ);
    // Tumbonas y mesita: las piezas las hace maqueta-atrezo.js; aquí, solo su huella para el plano
    const TUMBONAS = [[3.62, 5.75], [4.88, 5.75]], MESITA = [4.25, 5.02];
    for (const [x, z] of TUMBONAS) box('madera', ATR.TUMBONA.ancho, ATR.TUMBONA.alto, ATR.TUMBONA.largo, x, 0.02, z, { proxy: false, solido: false });
    box('madera', ATR.MESITA.lado, ATR.MESITA.alto, ATR.MESITA.lado, MESITA[0], 0.02, MESITA[1], { proxy: false, solido: false });
    // Jardín (césped artificial) y muro de cerramiento
    const TIRAS = [
      box('cesped', 7.2, 0.04, 11, 9.4, 0, 3.5, { proxy: false, orden: 0 }), box('cesped', 8.4, 0.04, 5.4, 8.8, 0, -4.7, { proxy: false, orden: 1 / 3 }),
      box('cesped', 26, 0.04, 1.6, 0, 0, -8.2, { proxy: false, orden: 2 / 3 }), box('cesped', 3.7, 0.04, 16.4, -11.15, 0, 0.8, { proxy: false, orden: 1 })];
    box('muro', 26.4, 1.4, 0.2, 0, 0, -9.1); box('muro', 0.2, 1.4, 18, -13.1, 0, 0); box('muro', 0.2, 1.4, 18, 13.1, 0, 0);
    // Carpintería: ventana a ventana, primero la planta baja y de poniente a levante
    const ordenVano = (() => {
      const idx = VANOS.map((v, i) => i).sort((a, b) => (VANOS[a].y0 > 2.5) - (VANOS[b].y0 > 2.5) || (VANOS[a].eje === 'x' ? VANOS[a].a0 : VANOS[a].c) - (VANOS[b].eje === 'x' ? VANOS[b].a0 : VANOS[b].c));
      const o = []; idx.forEach((v, r) => { o[v] = 0.82 * r / Math.max(1, idx.length - 1); });
      return o;
    })();
    for (const c of CAJAS) if (c.vano !== undefined) c.orden = ordenVano[c.vano];

    /* ───────── Materiales PBR (js/maqueta-materiales.js) ───────── */
    // Recortes: el de las fichas (clip: corta la casa a una altura para ver dentro) y el nivel de obra de cada
    // grupo (deja lo que está por debajo): vaso, estructura, muros; los encofrados y andamios van por delante
    const plano = (c) => new THREE.Plane(new V3(0, -1, 0), c);
    const clip = plano(99), clipPisc = plano(99), clipEstr = plano(99), clipMuro = plano(99), clipEnc = plano(99), clipAnd = plano(99);
    const HILADA = 1.1 / 18;   // ladrillo-ceramico: 18 hiladas en 1,10 m
    const M = MAT.crearMateriales({
      clip, clipPisc, clipEstr, clipMuro, hilada: HILADA, pisc: { PX0, PX1, PZ0, PZ1, D0, D1 }, muebles: MUEBLES, vanos: VANOS,
      salas: [{ min: [-9 + T, 0.12, -7 + T], max: [3 - T, H1, 0.5 - T] }, { min: [-9 + T, L1, -7 + T], max: [-2 - T, L2, -1.2 - T] }],
      sombras: [{ min: [-9, H1, 0.5], max: [-2.5, L1, 3.0] }],   // el porche: tapa el sol a las ventanas de abajo
      solado: { x0: CX0, z0: CZ0 },
      pelo: movil ? 0 : nivel >= 3 ? 10 : nivel >= 2 ? 6 : 0    // pasos del pelo del césped (0: sin pelo)
    });
    const stdC = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.85, metalness: 0, clippingPlanes: [clipMuro, clip], clipShadows: true }, o));
    // Interiores (cocina y baño): piedra de la encimera (cuarzo gris cálido, satinado), cuerpos y acero negro,
    // acero inoxidable, roble, espejo y la tira de luz del espejo (sin bloom: queda por debajo del umbral)
    Object.assign(M, { encimera: stdC({ color: '#4d4a46', roughness: 0.26 }), junta: stdC({ color: '#2a2b2c', roughness: 0.6 }),
      acero: stdC({ color: '#c9cdd0', roughness: 0.3, metalness: 0.9 }), roble: stdC({ color: '#a07d5a', roughness: 0.6 }),
      espejo: stdC({ color: '#e6ecee', roughness: 0.03, metalness: 1 }),
      led: stdC({ color: '#000000', emissive: '#fff0da', emissiveIntensity: 5 }),
      ledC: stdC({ color: '#000000', emissive: '#ffc48a', emissiveIntensity: 4 }) });
    Object.assign(M, { lacado: stdC({ color: '#ecebe7', roughness: 0.35 }), sanitario: stdC({ color: '#f4f3f0', roughness: 0.18, clippingPlanes: [clip] }),
      plato: stdC({ color: '#5d6163', roughness: 0.55, clippingPlanes: [clip] }), pladur: stdC({ color: '#efeeea', roughness: 0.9 }),
      montante: stdC({ color: '#99a1a7', roughness: 0.3, metalness: 0.85 }),
      // mampara: vidrio claro sin interior trazado (el de las ventanas «ve» una sala detrás)
      mampara: stdC({ color: '#f2fafa', roughness: 0.04, transparent: true, opacity: 0.14, depthWrite: false }), suelo1: M.sueloInterior([clipEstr, clip]),
      alicatado: M.crearAlicatado([clipMuro, clip], L1), vitro: stdC({ color: '#0e1012', roughness: 0.06 }) });
    // Placa de inducción: cuatro zonas serigrafiadas en el vidrio (aros finos, solo en la cara de arriba)
    M.vitro.onBeforeCompile = (sh) => {
      MAT.conMundo(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  { vec2 q = vAqfP.xz; float aa = fwidth(q.x) * 1.5, z = 0.0;
    z = max(z, 1.0 - smoothstep(0.003, 0.003 + aa, abs(length(q - vec2(-1.2, -6.57)) - 0.085)));
    z = max(z, 1.0 - smoothstep(0.003, 0.003 + aa, abs(length(q - vec2(-0.88, -6.57)) - 0.1)));
    z = max(z, 1.0 - smoothstep(0.003, 0.003 + aa, abs(length(q - vec2(-1.2, -6.29)) - 0.1)));
    z = max(z, 1.0 - smoothstep(0.003, 0.003 + aa, abs(length(q - vec2(-0.88, -6.29)) - 0.085)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.38), z * step(0.5, vAqfN.y) * step(vAqfP.y, 1.1)); }`);
    };
    for (const k of ['ventana', 'perfil', 'cristal', 'interior']) M[k].clippingPlanes = [clipMuro, clip];

    // Biseles de 1-1,5 cm solo en las aristas exteriores (ver maqueta-materiales.js)
    const RADIO = { muro: 0.015, estr: 0.015, coronacion: 0.012, base: 0.008, interior: 0.01, clima: 0.012 };
    const bloqueadores = CAJAS.filter((c) => c.solido && !['ventana', 'cristal', 'perfil', 'encimera', 'mampara'].includes(c.k));
    const enTerreno = (p) => p[1] < 0 && !(p[0] > PX0 && p[0] < PX1 && p[2] > PZ0 && p[2] < PZ1);
    for (const c of CAJAS) {
      if (!c.solido) continue;
      const r = RADIO[c.k] || 0;
      add(c.k, MAT.conAtributosCaja(MAT.cajaBiselada(c, r, r ? MAT.aristasExteriores(c, bloqueadores, { r, suelo: enTerreno }) : null), c, c.orden));
    }

    // Capas: 0 escena · 1 proxy entero (sin recortar) · 2 lo que tapa líneas, recortado como la obra ·
    // 3 tapas de sección (también tapan líneas)
    const casa = new THREE.Group(); scene.add(casa);
    const solids = [], mallas = {};
    for (const k in GEO) {
      const m = new THREE.Mesh(BGU.mergeGeometries(GEO[k], false), M[k]);
      m.castShadow = !['ventana', 'cristal', 'mampara', 'base', 'cesped', 'suelo', 'perfil', 'coronacion'].includes(k);
      m.receiveShadow = k !== 'cristal' && k !== 'mampara';
      if (k !== 'cristal' && k !== 'ventana' && k !== 'mampara') m.layers.enable(2);
      casa.add(m); mallas[k] = m;
      if (k === 'muro' || k === 'estr') solids.push(m);
    }
    const atrezo = ATR.crearAtrezo({ material: M.madera, tumbonas: TUMBONAS, mesita: MESITA });
    atrezo.layers.enable(2); casa.add(atrezo);
    // Escalera inoxidable en la pared larga del norte, hacia el lado hondo (el agua la traza bajo la lámina)
    const ESC_X = 1.45;
    const escalera = ATR.crearEscalera({ x: ESC_X, zPared: PZ0, detalle: movil ? 8 : 12 });
    escalera.visible = false; casa.add(escalera);
    const proxy = new THREE.Mesh(BGU.mergeGeometries(PROXY, false), new THREE.MeshBasicMaterial());
    proxy.layers.set(1); casa.add(proxy);
    // Mientras no hay vidrio, por los huecos se veía el fondo azul del plano a través de la casa (un decorado
    // hueco). Una caja por planta vista por dentro (BackSide), metida 6 cm en el grueso de los muros y en el
    // forjado y recortada como ellos: detrás de cada hueco queda un interior en penumbra. Fuera de los huecos la
    // tapan los muros; con el vidrio, el propio vidrio traza la sala.
    const matHueco = new THREE.MeshBasicMaterial({ color: '#43484c', side: THREE.BackSide, clippingPlanes: [clipMuro, clip] });
    const cajaHueco = (x0, y0, z0, x1, y1, z1) => {
      const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      return g;
    };
    const huecos = new THREE.Mesh(BGU.mergeGeometries([cajaHueco(-9 + T - 0.06, 0.11, -7 + T - 0.06, 3 - T + 0.06, H1 + 0.06, 0.5 - T + 0.06),
      cajaHueco(-9 + T - 0.06, L1 - 0.01, -7 + T - 0.06, -2 - T + 0.06, L2 + 0.06, -1.2 - T + 0.06)], false), matHueco);
    huecos.visible = false; casa.add(huecos);

    /* Tapas de sección: las cajas rectas de muros, forjados y vaso con su planta (aCaja: centro y semilados
       en x, z), sus alturas (aAltura) y, por cada lado de la planta (−x, +x, −z, +z), entre qué alturas
       sigue otra pieza al otro lado (aLadoA, aLadoB): ahí el contorno no se dibuja y la sección de un muro
       hecho de varias piezas sale de una pieza. */
    const corte = (() => {
      const GRUPO = { muro: 0, estr: 1, gresite: 2, pladur: 0, montante: 0, alicatado: 0 };
      const cortables = CAJAS.filter((c) => c.k in GRUPO);
      const cubre = (p, yo0, yo1, propia) => {   // [y0, y1] de la pieza del mismo grupo que hay en p (en planta) con más solape
        let mejor = null, sol = 0;
        for (const o of cortables) {
          if (o === propia || o.k !== propia.k || p[0] <= o.min[0] || p[0] >= o.max[0] || p[2] <= o.min[2] || p[2] >= o.max[2]) continue;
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
          aLadoA: lado.map((l) => l[0]), aLadoB: lado.map((l) => l[1]), aGrupo: [GRUPO[c.k]] };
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
      uniform vec2 uRes; uniform float uAncho, uPlot, uPluma; uniform vec4 uRep;
      attribute vec3 iA; attribute vec3 iB; attribute vec2 iOrd; attribute float iGrupo;
      #ifdef SECCION
      uniform float uSeccion; attribute float iPlan; varying float vEnc;
      #endif
      varying vec3 vW; varying vec2 vD; varying vec2 vOrd; varying float vGrupo, vU, vLen, vAncho, vUw;
      void main() {
        vOrd = iOrd; vGrupo = iGrupo; vU = position.x;
        // Grosor por tipo de arista, con las plumas de un plano (0,50, 0,25 y 0,13 mm ≈ 2,2, 1,2 y 0,7 px con
        // uAncho = 1,5 px): muros (lo que se corta) gruesos, estructura y vaso medios, el resto (proyección:
        // carpintería, solado, cubierta, escalera, jardín) fino. Las capas de cotas y niveles van con el grupo 3.
        vAncho = uAncho * (iGrupo < 0.5 ? 1.47 : iGrupo < 2.5 ? 0.8 : iGrupo < 3.5 ? 1.0 : 0.47);
        #ifdef SECCION
        // Planta (sección a 1 m de cada suelo): lo que queda por debajo del corte (alféizares), pluma fina; lo de
        // encima (dinteles), fuera, para que se lean los huecos. Se va al levantarse la casa (uSeccion → 0).
        // Lo que está por encima del corte de la planta baja (planta alta, forjados, cubierta, tramo alto de la
        // escalera: iPlan 3) va a trazos y en pluma fina, como la proyección en una planta de arquitecto.
        vEnc = uSeccion > 0.5 && iPlan > 2.5 ? 1.0 : 0.0;
        if (uSeccion > 0.5 && iPlan > 1.5 && iPlan < 2.5) { vW = vec3(0.0); vD = vec2(0.0, 1.0); vUw = 0.0; vLen = 0.0; gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
        vAncho = mix(vAncho, uAncho * 0.47, uSeccion * step(0.5, iPlan));
        #endif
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
        vLen = len;
        // mientras la plumilla traza este tramo, el cuadrilátero se ensancha para su halo
        float kP = clamp((uPlot - iOrd.x) / max(iOrd.y - iOrd.x, 1e-5), 0.0, 1.0);
        float hw = 0.5 * vAncho + 1.0 + (kP > 0.0 && kP < 1.0 ? uPluma : 0.0);
        // repaso de una cota en la portada (uRep: ventana del avance, avance y brillo de la plumilla)
        if (uRep.w > 0.0 && iOrd.x >= uRep.x - 1e-4 && iOrd.y <= uRep.y + 1e-4) {
          float kR = clamp((uRep.z - iOrd.x) / max(iOrd.y - iOrd.x, 1e-5), 0.0, 1.0);
          if (kR > 0.0 && kR < 1.0) hw += uRep.w;
        }
        bool fin = position.x > 0.5;
        vec4 p = fin ? b : a;
        vW = fin ? wb.xyz : wa.xyz;
        p.xy += (nor * position.y * hw + dir * (fin ? 1.0 : -1.0)) * 2.0 / uRes * p.w;
        vD = vec2(position.y * hw * p.w, p.w);
        vUw = position.x * p.w;   // (/ vD.y en el fragmento: avance lineal en pantalla, para los trazos)
        gl_Position = p;
      }`;
    // Trazo del plotter: el tramo se dibuja de A a B en su ventana del avance; donde va la plumilla, un punto
    // brillante con halo (en píxeles). Devuelve el halo; descarta lo que aún no se ha trazado.
    const PLOTEO = `
        float kP = clamp((uPlot - vOrd.x) / max(vOrd.y - vOrd.x, 1e-5), 0.0, 1.0);
        // (kP = 0: el tramo aún no ha empezado; sin esta condición, su píxel de arranque ya se veía y antes de
        // la plumilla asomaba una vista previa punteada de todo el plano)
        if (kP <= 0.0 || vU > kP + 0.5 / max(vLen, 1.0)) discard;
        float halo = 0.0;
        if (kP > 0.0 && kP < 1.0) { float da = (vU - kP) * vLen, dc = vD.x / vD.y; halo = exp(-(da * da + dc * dc) / (2.0 * 3.2 * 3.2)); }`;
    const COBERTURA = 'float cob = clamp(0.5 * vAncho + 0.5 - abs(vD.x / vD.y), 0.0, 1.0);';
    const OCULTA = 'bool oc = gl_FragCoord.z > texelFetch(uProxyZ, ivec2(gl_FragCoord.xy), 0).r;';
    function crearLineas(segs, material, { orden = null, grupo = null, plan = null } = {}) {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3));
      g.setIndex([0, 1, 2, 2, 1, 3]);
      const buf = new THREE.InstancedInterleavedBuffer(segs instanceof Float32Array ? segs : new Float32Array(segs), 6, 1);
      g.setAttribute('iA', new THREE.InterleavedBufferAttribute(buf, 3, 0));
      g.setAttribute('iB', new THREE.InterleavedBufferAttribute(buf, 3, 3));
      g.setAttribute('iOrd', new THREE.InstancedBufferAttribute(orden || new Float32Array(buf.count * 2), 2));
      g.setAttribute('iGrupo', new THREE.InstancedBufferAttribute(grupo || new Float32Array(buf.count).fill(3), 1));
      if (plan) g.setAttribute('iPlan', new THREE.InstancedBufferAttribute(plan, 1));
      g.instanceCount = buf.count;
      const m = new THREE.Mesh(g, material);
      m.frustumCulled = false;
      return m;
    }
    const matCapa = (o) => new THREE.ShaderMaterial(Object.assign({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }, o));
    const pts2segs = (pts) => { const a = new Float32Array(pts.length * 3); pts.forEach((v, i) => { a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; }); return a; };

    // Aristas de la casa: lo que aún no se ha construido de cada grupo (por encima de su nivel de obra, uNiv)
    // es plano y brilla; lo construido, trazo fino de maqueta. Las ocultas, a trazos. Al cargar, el plano se
    // plotea en el orden de la obra (cimientos y muros, forjados, cubierta, escalera, vaso, solado, jardín),
    // a velocidad constante y con la plumilla brillante; después se levanta.
    const uPlot = { uPlot: { value: 99 }, uPluma: { value: 0 } };
    const uLin = { uBuild: { value: -10 }, uUnder: { value: 1 }, uPlanA: { value: 0 }, uPlanAOc: { value: 0 }, uBuiltA: { value: 0.3 },
      uBandA: { value: 0 }, uGrupoA: { value: 0 }, uNiv: { value: new THREE.Vector4(-9, -9, -9, -9) },
      uLine: { value: C('#e9fbfc') }, uBuilt: { value: C('#0a3550') }, uBand: { value: C('#ffd43b') } };
    const matLineas = matCapa({
      defines: { SECCION: '' },
      uniforms: Object.assign({ uAncho: { value: 1.3 }, uSeccion: { value: 0 } }, U, uLin, uPlot),
      vertexShader: VERT_LINEA,
      fragmentShader: `uniform float uAncho; uniform sampler2D uProxyZ; uniform float uPlot, uPluma;
        uniform float uBuild, uUnder, uPlanA, uPlanAOc, uBuiltA, uBandA, uGrupoA; uniform vec4 uNiv; uniform vec3 uLine, uBuilt, uBand;
        varying vec3 vW; varying vec2 vD; varying vec2 vOrd; varying float vGrupo, vU, vLen, vAncho, vUw, vEnc;
        void main() {
          ${COBERTURA}
          ${PLOTEO}
          if (cob < 0.004 && halo < 0.01) discard;
          ${OCULTA}
          // ocultas (y, en planta, lo de encima del corte) a trazos de 6 px y huecos de 4 px (CSS) a lo largo del
          // tramo: se leen igual a cualquier distancia (antes, rayas cada 0,45 m del mundo, que de lejos se
          // volvían un tramado)
          bool enc = vEnc > 0.5;
          if ((oc || enc) && mod(vUw / vD.y * vLen * 1.5 / uAncho, 10.0) > 6.0 && halo < 0.01) discard;
          float niv = vGrupo < 0.5 ? uNiv.x : vGrupo < 1.5 ? uNiv.y : vGrupo < 2.5 ? uNiv.z : uNiv.w;
          float above = step(niv, vW.y);
          vec3 c = mix(uBuilt, uLine, above);
          float a = mix(oc ? 0.0 : uBuiltA, oc ? uPlanAOc : uPlanA, above);
          if (enc) a *= 0.6;
          float band = oc ? 0.0 : (1.0 - smoothstep(0.0, 0.2, abs(vW.y - uBuild))) * uBandA * step(abs(vGrupo - uGrupoA), 0.5);
          c = mix(c, uBand, band); a = max(a, band);
          if (vW.y < -0.02) a *= uUnder;
          a *= cob;
          // plumilla: punto blanco con halo cian
          c = mix(c, mix(vec3(0.62, 0.95, 1.0), vec3(1.0), smoothstep(0.35, 0.9, halo)), smoothstep(0.0, 0.5, halo) * uPluma / 6.0);
          a = max(a, halo * uPluma / 6.0);
          if (a < 0.003) discard;
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`
    });
    const grupoLineas = new THREE.Group(); capa.add(grupoLineas);   // copia la escala de la casa (intro)
    const lineasCasa = (() => {
      const GR = { muro: 0, estr: 1, gresite: 2 };
      const pos = [], gru = [], lon = [], plan = [];
      for (const e of EDGES) {
        const a = e.g.attributes.position.array;
        // En planta (corte a 1 m de su suelo): 0, muro cortado; 1, por debajo del corte (alféizar); 2, por encima
        // (dintel: fuera); 3, por encima del corte de la planta baja (planta alta, forjados, cubierta: a trazos)
        let kp = 0;
        if (e.k === 'muro' && e.c) { const base = e.c.min[1] >= L1 - 0.05 ? L1 : 0; kp = e.c.min[1] - base > 1.0 ? 2 : e.c.max[1] - base <= 1.05 ? 1 : 0; }
        if (e.c && e.c.min[1] > 1.05 && (e.k !== 'muro' || e.c.min[1] >= L1 - 0.05)) kp = 3;
        for (let i = 0; i < a.length; i += 6) {
          pos.push(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5]);
          plan.push(kp);
          gru.push(e.k in GR ? GR[e.k] : 4);   // (4: proyección, trazo fino; ver VERT_LINEA)
          lon.push(Math.hypot(a[i + 3] - a[i], a[i + 5] - a[i + 2]) + 0.04);   // longitud en planta (lo que tarda la plumilla)
        }
      }
      const total = lon.reduce((x, y) => x + y, 0), ord = new Float32Array(lon.length * 2);
      let acc = 0;
      lon.forEach((l, i) => { ord[i * 2] = 0.8 * acc / total; acc += l; ord[i * 2 + 1] = 0.8 * acc / total; });
      return crearLineas(new Float32Array(pos), matLineas, { orden: ord, grupo: new Float32Array(gru), plan: new Float32Array(plan) });
    })();
    lineasCasa.renderOrder = 4; grupoLineas.add(lineasCasa);

    // Cotas, lindero, árboles en planta y nivel de obra: trazo liso que se oculta tras la casa
    const matSimple = (color, ancho) => matCapa({
      uniforms: Object.assign({ uAncho: { value: ancho }, uColor: { value: C(color) }, uAlpha: { value: 0 }, uRep: { value: new THREE.Vector4() } }, U, uPlot),
      vertexShader: VERT_LINEA,
      fragmentShader: `uniform float uAncho; uniform sampler2D uProxyZ; uniform vec3 uColor; uniform float uAlpha, uPlot, uPluma; uniform vec4 uRep;
        varying vec3 vW; varying vec2 vD; varying vec2 vOrd; varying float vGrupo, vU, vLen, vAncho;
        void main() {
          ${COBERTURA}
          ${PLOTEO}
          // repaso (portada): la plumilla vuelve a pasar por una cota ya dibujada
          float pluma = uPluma;
          if (uRep.w > 0.0 && vOrd.x >= uRep.x - 1e-4 && vOrd.y <= uRep.y + 1e-4) {
            float kR = clamp((uRep.z - vOrd.x) / max(vOrd.y - vOrd.x, 1e-5), 0.0, 1.0);
            if (kR > 0.0 && kR < 1.0) { float da = (vU - kR) * vLen, dc = vD.x / vD.y; halo = max(halo, exp(-(da * da + dc * dc) / (2.0 * 3.2 * 3.2))); pluma = uRep.w; }
          }
          float a = max(uAlpha * cob, halo * pluma / 6.0 * step(0.01, uAlpha));
          if (a < 0.003) discard;
          ${OCULTA}
          if (oc) discard;
          gl_FragColor = vec4(mix(uColor, vec3(1.0), smoothstep(0.3, 0.9, halo) * pluma / 6.0), a);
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
          // Banda de calima sobre el horizonte: entera hasta ≈ 0,7° y casi ida a los 5° (antes llegaba a ≈ 10° y el
          // plano final, con pocos grados de cielo, solo veía velo); por debajo, la calima entera (la niebla del terreno)
          vec3 d = normalize(vDir), dc = normalize(vec3(d.x, max(d.y, 0.014), d.z));
          vec3 cielo = uHayCielo > 0.5 ? texture2D(uCielo, uvCielo(dc, uGiro)).rgb * uIntens : cieloProc(dc);
          cielo = mix(cielo, uCalima, exp(-max(d.y - 0.012, 0.0) * 30.0));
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
    const GLSL_TERRENO = N.glsl('fbm', 'ruidoValor') + PAI.GLSL_CAMPO + `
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
        // Bancales (js/maqueta-paisaje.js): con olivar, tierra labrada más rojiza con surcos en el marco; en
        // barbecho, pasto seco más claro. El camino: tierra pisada clara con dos rodadas y hierba en medio.
        float olivar = bancalOlivar(p) * smoothstep(4.0, 9.0, dParcela);
        float surco = 0.5 + 0.5 * cos(p.x * 6.2832 / 1.75);
        vec3 labrada = vec3(0.33, 0.255, 0.19) * (0.92 + 0.14 * surco * (1.0 - smoothstep(0.08, 0.3, mpp)));
        vec3 barbecho = vec3(0.37, 0.32, 0.235) * (0.88 + 0.24 * ruidoValor(p * 0.9)) * (0.9 + 0.16 * smoothstep(-0.3, 0.4, fbm(p * 0.07 + 5.3, 2)));
        // Barbecho a media escala: los surcos del último pase de grada (cada bancal en su dirección, cada 0,9 m) y
        // piedras de caliza sueltas; los dos se apagan cuando un píxel abarca más que ellos
        float bA = aqfU01(aqfHash(uvec2(ivec2(floor(p / 28.0)) + ivec2(77, 13)))) * 3.1416;
        float surcoB = 0.5 + 0.5 * cos(dot(p, vec2(cos(bA), sin(bA))) * 6.9813 + 1.3 * ruidoValor(p * 0.35));
        barbecho *= 1.0 - 0.17 * surcoB * (1.0 - smoothstep(0.05, 0.22, mpp));
        float piedrasB = smoothstep(0.8, 0.88, ruidoValor(p * 2.9 + 13.0)) * smoothstep(0.35, 0.6, ruidoValor(p * 0.21 + 5.0));
        barbecho = mix(barbecho, vec3(0.62, 0.6, 0.55), piedrasB * 0.75 * (1.0 - smoothstep(0.03, 0.12, mpp)));
        fuera = mix(fuera, mix(barbecho, labrada, olivar), 0.75 * smoothstep(2.0, 7.0, dParcela));
        float cD = caminoD(p), camino = 1.0 - smoothstep(1.35, 1.9, cD);
        float rodada = smoothstep(0.32, 0.1, abs(cD - 0.72)) * (1.0 - smoothstep(0.1, 0.4, mpp));
        vec3 pisada = vec3(0.43, 0.385, 0.31) * (1.0 - 0.15 * rodada) * mix(1.0, 0.86, smoothstep(0.25, 0.05, cD));
        fuera = mix(fuera, pisada, camino);
        return mix(tierraObra * (0.88 + 0.24 * fino), fuera * (0.86 + 0.28 * fino), smoothstep(0.0, 2.5, dParcela));
      }`;
    const uTerr = { uRev: { value: -10 }, uRimA: { value: 0 }, uRim: { value: C('#1eb8c9').multiplyScalar(1.3 / exposicion) },
      uNubes: { value: new THREE.Vector3(0, 0, 0) } };   // sombras de nube: desplazamiento (x, z) e intensidad
    const matTerreno = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.97, metalness: 0 });
    matTerreno.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uTerr, { uTTie: M.texturas.tierra.col });
      sh.vertexShader = 'varying vec3 vAqfP;\n' + sh.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\n  vAqfP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'varying vec3 vAqfP;\nuniform float uRev, uRimA;\nuniform vec3 uRim, uNubes;\nuniform sampler2D uTTie;\n' + GLSL_TERRENO + PAI.GLSL_SD + '\n' + sh.fragmentShader
        // Sombras de nube en el campo, lejos de la parcela (la casa y el jardín nunca las reciben): manchas de unos
        // 70 m que cruzan despacio; bajo ellas, la luz directa del sol baja a algo más de un tercio
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { float aqfNb = smoothstep(-0.04, 0.22, fbm(vAqfP.xz * 0.014 + uNubes.xy, 2)) * uNubes.z * smoothstep(8.0, 24.0, aqfD);
    reflectedLight.directDiffuse *= 1.0 - 0.62 * aqfNb; reflectedLight.directSpecular *= 1.0 - 0.62 * aqfNb; }`)
        // (las derivadas, antes del discard)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  float aqfD = sdCaja(vAqfP.xz, vec2(13.0, 9.0)), aqfDR = aqfSdP(vAqfP.xz);\n'
          + '  vec2 aqfFw = vec2(max(fwidth(vAqfP.x), fwidth(vAqfP.z)), fwidth(aqfDR));\n'
          // frente del mundo con el borde irregular (se retrasa hasta ≈ 0,5 m a manchas), no un recorte limpio;
          // solo fuera de la parcela, que sigue siendo un rectángulo exacto sobre el plano durante la obra
          + '  float aqfFr = aqfDR + 1.1 * abs(fbm(vAqfP.xz * 0.3 + 5.0, 2)) * smoothstep(0.0, 1.5, aqfDR);\n  if (aqfFr > uRev) discard;')
        // Cerca de la parcela, el grano de la tierra seca de verdad (textura CC0 «tierra», la misma del jardín en
        // obra: solo su luminancia y a medias, en dos escalas giradas para que no se vea la repetición)
        .replace('#include <map_fragment>', `#include <map_fragment>
  diffuseColor.rgb *= albedoTerreno(vAqfP.xz, aqfD, aqfFw.x);
  float aqfT1 = dot(texture(uTTie, vAqfP.xz / 2.3).rgb, vec3(0.2126, 0.7152, 0.0722));
  float aqfT2 = dot(texture(uTTie, mat2(0.6, 0.8, -0.8, 0.6) * vAqfP.xz / 3.7 + 0.31).rgb, vec3(0.2126, 0.7152, 0.0722));
  float aqfDet = mix(aqfT1, aqfT2, smoothstep(-0.3, 0.3, fbm(vAqfP.xz * 0.13 + 2.0, 2))) / 0.127;
  float aqfCerca = (1.0 - smoothstep(3.0, 55.0, aqfD)) * (1.0 - smoothstep(0.03, 0.09, aqfFw.x));
  diffuseColor.rgb *= mix(1.0, clamp(1.0 + 0.5 * (aqfDet - 1.0), 0.6, 1.45), aqfCerca);
  // detrás del frente, una banda de tierra más clara (aún sin asentar) que se funde en 2,5 m
  diffuseColor.rgb *= 1.0 + 0.22 * uRimA * (1.0 - smoothstep(0.0, 2.5, uRev - aqfFr));`)
        // y en el propio frente, el trazo cian del plano que «dibuja» el terreno mientras aparece
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += uRim * uRimA * (1.0 - smoothstep(0.0, 0.12 + 1.5 * aqfFw.y, uRev - aqfFr));`);
    };
    // La parcela, llana con el hueco del vaso, y alrededor el relieve del campo (js/maqueta-paisaje.js)
    const terrGeo = PAI.geometriaTerreno([CX0, CX1, CZ0, CZ1]);
    const terreno = new THREE.Mesh(terrGeo, matTerreno);
    terreno.position.y = -0.03; terreno.receiveShadow = true; terreno.visible = false;
    scene.add(terreno);
    const tapaHueco = new THREE.Mesh(new THREE.PlaneGeometry(CX1 - CX0, CZ1 - CZ0).rotateX(-Math.PI / 2).translate((CX0 + CX1) / 2, 0, (CZ0 + CZ1) / 2), matTerreno);
    tapaHueco.position.y = -0.03; tapaHueco.receiveShadow = true; tapaHueco.visible = false;
    scene.add(tapaHueco);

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
    const lamina = AGUA.crearAgua({ pisc: { PX0, PX1, PZ0, PZ1, D0, D1 }, coronacionY: 0.06, vuelo: VU, gresite: M.texturas.gresite.col, U: M.U,
      escalera: Object.assign({ x: ESC_X, zPared: PZ0 }, ATR.ESCALERA) });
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
    const annPts = [], annOrd = []; const LABELS = []; const cotasRep = [];
    const ventana = (a, b) => { annOrd.push(a, b); };
    let nCota = 0;
    function cota(a, b, off, texto) {
      const A = a.clone().add(off), B = b.clone().add(off), M0 = A.clone().add(B).multiplyScalar(0.5), p0 = annPts.length;
      const w0 = 0.6 + nCota * 0.06, W = (x) => w0 + x * 0.14; nCota++;
      const ext = off.clone().normalize().multiplyScalar(0.25);
      annPts.push(a.clone().add(ext), A.clone().add(ext), b.clone().add(ext), B.clone().add(ext)); ventana(W(0), W(0.3)); ventana(W(0), W(0.3));
      annPts.push(M0, A, M0.clone(), B); ventana(W(0.25), W(0.75)); ventana(W(0.25), W(0.75));
      const d = B.clone().sub(A).normalize(); const tk = d.clone().add(off.clone().normalize()).normalize().multiplyScalar(0.32);
      annPts.push(A.clone().sub(tk), A.clone().add(tk), B.clone().sub(tk), B.clone().add(tk)); ventana(W(0.7), W(0.85)); ventana(W(0.7), W(0.85));
      cotasRep.push({ o0: W(0), o1: W(1), lbl: LABELS.length, p0, p1: annPts.length });
      LABELS.push({ pos: M0, texto, cls: 'lbl--cota', plot: [W(0.55), W(0.95)] });
    }
    cota(P(-13, 0, 9), P(13, 0, 9), P(0, 0, 1.6), '26,00 m');
    cota(P(13.2, 0, -9), P(13.2, 0, 9), P(1.6, 0, 0), '18,00 m');
    cota(P(PX0, 0, PZ1 + 0.35), P(PX1, 0, PZ1 + 0.35), P(0, 0, 0.7), '8,00 m');
    cota(P(PX0 - 0.35, 0, PZ0), P(PX0 - 0.35, 0, PZ1), P(-1.1, 0, 0), '4,00 m');
    cota(P(-9, L2 + S, -7), P(-2, L2 + S, -7), P(0, 0, -1.4), '7,00 m');
    LABELS.push({ pos: P(-0.6, L1 + 0.32, 0.62), texto: '▽ +3,50', cls: 'lbl--nivel', plot: [0.86, 0.96] });
    LABELS.push({ pos: P(-9.35, PT + 0.45, -1.2), texto: '▽ +6,80', cls: 'lbl--nivel', plot: [0.88, 0.98] });
    LABELS.push({ pos: P(PX1 + 0.3, -D1, PZ1), texto: '▽ −1,80', cls: 'lbl--nivel', plot: [0.9, 1] });
    LABELS.push({ pos: P(PCX, 0.05, PCZ), texto: 'Piscina 8 × 4 m', cls: 'lbl--nota', plot: [0.84, 0.96] });
    LABELS.push({ pos: P(-5.8, 0.1, 1.9), texto: 'Porche', cls: 'lbl--nota', plot: [0.86, 0.98] });
    LABELS.push({ pos: P(0.6, L1 + 0.1, -3.4), texto: 'Terraza', cls: 'lbl--nota', plot: [0.88, 1] });
    LABELS.push({ pos: P(3.7, 1.9, -2.4), texto: 'Escalera', cls: 'lbl--nota', plot: [0.88, 1] });
    // Lindero (rectángulo de parcela): se traza seguido, lado a lado
    const lind = [P(-13, 0.01, -9), P(13, 0.01, -9), P(13, 0.01, 9), P(-13, 0.01, 9)];
    for (let i = 0; i < 4; i++) { annPts.push(lind[i], lind[(i + 1) % 4]); ventana(0.5 + i * 0.03, 0.53 + i * 0.03); }
    // Árboles: símbolo en planta (círculo + cruz)
    const TREES = [[9.4, 6.2, 1.3, 'olivo'], [-11.2, 5.4, 1.2, 'olivo'], [-11.2, -3.6, 1.1, 'olivo'], [8.7, -4.8, 1.25, 'olivo'], [2.5, -8.3, 0.5, 'cipres'], [5.2, -8.3, 0.5, 'cipres'], [7.9, -8.3, 0.5, 'cipres'], [10.6, -8.3, 0.5, 'cipres']];
    TREES.forEach(([x, z, r], k) => {
      const segs = 20, o0 = 0.62 + k * 0.022;
      for (let i = 0; i < segs; i++) { const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2; annPts.push(P(x + Math.cos(a0) * r, 0.02, z + Math.sin(a0) * r), P(x + Math.cos(a1) * r, 0.02, z + Math.sin(a1) * r)); ventana(o0 + 0.05 * i / segs, o0 + 0.05 * (i + 1) / segs); }
      annPts.push(P(x - r * 0.4, 0.02, z), P(x + r * 0.4, 0.02, z), P(x, 0.02, z - r * 0.4), P(x, 0.02, z + r * 0.4)); ventana(o0 + 0.05, o0 + 0.065); ventana(o0 + 0.05, o0 + 0.065);
    });
    // (El cajetín de la lámina es el rótulo «Maqueta ilustrativa» de la esquina, en HTML: dentro de la parcela
    // pisaba la cota de 4,00 m y un olivo, y en móvil los rótulos del plano)
    const annMat = matSimple('#7fe0ea', 1);
    const ann = crearLineas(pts2segs(annPts), annMat, { orden: new Float32Array(annOrd) }); ann.renderOrder = 6; capa.add(ann);
    /* Anotaciones del final: al señalar un punto (con el puntero, con el foco o con su botón de la tarjeta) sale su
       cota del plano, sin animación, como el rótulo del punto: la piscina con sus medidas y el jardín con las de la
       parcela (líneas y rótulo), y la terraza y la fachada con sus niveles. Así la casa terminada no pierde del todo
       el plano (la revisión lo echaba en falta) sin volver a llenarla de rótulos. Una llamada más, solo al señalar. */
    const ANOTA = { piscina: { cotas: [2, 3] }, jardin: { cotas: [0, 1] }, terraza: { lbl: ['▽ +3,50', '▽ +6,80'] }, fachada: { lbl: ['▽ +6,80'] } };
    for (const id in ANOTA) {
      const A = ANOTA[id], cs = A.cotas || [];
      A.lbls = cs.map((c) => cotasRep[c].lbl).concat((A.lbl || []).map((tx) => LABELS.findIndex((L) => L.texto === tx)).filter((i) => i >= 0));
      if (!cs.length) continue;
      const pts = []; for (const c of cs) pts.push(...annPts.slice(cotasRep[c].p0, cotasRep[c].p1));
      A.mat = matSimple('#7fe0ea', 1.4);   // (algo más gruesas que en el plano: van sobre la foto)
      A.lin = crearLineas(pts2segs(pts), A.mat); A.lin.renderOrder = 6; A.lin.visible = false; capa.add(A.lin);
    }
    let anotaId = null;

    /* Planta de arquitecto (solo en el plano): cada hueco con su símbolo —puerta abatible con la hoja y el arco
       de su barrido, corredera con sus dos hojas, ventana con el vidrio entre las caras del alféizar— y el muro
       cortado de la planta baja con rayado a 45°. Van con la escala de la casa y se apagan con las cotas; el
       rayado, además, en cuanto se levantan los muros. */
    const symPts = [], symOrd = [], hatPts = [], hatOrd = [];
    VANOS.forEach((vn, i) => {
      if (vn.y0 >= L1 - 0.5) return;   // (la planta es la baja: los huecos de arriba van con la planta alta, a trazos)
      const base = 0, y = base + 0.03, w = vn.a1 - vn.a0;
      const o0 = 0.8 + 0.1 * i / VANOS.length, o1 = o0 + 0.03;
      const dentro = vn.eje === 'x' ? Math.sign(-3.25 - vn.c) || 1 : Math.sign(-3 - vn.c) || 1;   // hacia el centro de la casa
      const Pp = (sa, n) => vn.eje === 'x' ? [sa, y, vn.c + n * dentro] : [vn.c + n * dentro, y, sa];
      const seg = (a, b, oa = o0, ob = o1) => { symPts.push(...a, ...b); symOrd.push(oa, ob); };
      if (vn.y0 - base < 0.05) {
        if (w <= 1.3) {   // abatible hacia dentro: hoja abierta a 90° y el arco de su barrido
          const h = T / 2;
          seg(Pp(vn.a0, h), Pp(vn.a0, h + w));
          const NA = 14;
          for (let k = 0; k < NA; k++) {
            const a0 = (k / NA) * Math.PI / 2, a1 = ((k + 1) / NA) * Math.PI / 2;
            seg(Pp(vn.a0 + Math.sin(a0) * w, h + Math.cos(a0) * w), Pp(vn.a0 + Math.sin(a1) * w, h + Math.cos(a1) * w), o0 + 0.03 * k / NA, o0 + 0.03 * (k + 1) / NA);
          }
        } else {   // corredera: dos hojas que se solapan, cada una en su carril
          const m = (vn.a0 + vn.a1) / 2;
          for (const [s0, s1, n] of [[vn.a0, m + 0.06, -0.035], [m - 0.06, vn.a1, 0.035]]) {
            seg(Pp(s0, n - 0.018), Pp(s1, n - 0.018)); seg(Pp(s0, n + 0.018), Pp(s1, n + 0.018));
            seg(Pp(s0, n - 0.018), Pp(s0, n + 0.018)); seg(Pp(s1, n - 0.018), Pp(s1, n + 0.018));
          }
        }
      } else {   // ventana: el vidrio entre las dos caras del alféizar (las dibuja el propio muro, en fino)
        seg(Pp(vn.a0, -0.02), Pp(vn.a1, -0.02)); seg(Pp(vn.a0, 0.02), Pp(vn.a1, 0.02));
      }
    });
    const PASO_R = 0.12 * Math.SQRT2;
    for (const c of CAJAS) {
      if (c.k !== 'muro' || !c.solido || c.min[1] > 0.05 || c.max[1] < 1.05) continue;
      const [x0, , z0] = c.min, [x1, , z1] = c.max;
      for (let k = Math.ceil((x0 - z1) / PASO_R) * PASO_R; k < x1 - z0; k += PASO_R) {
        const za = Math.max(z0, x0 - k), zb = Math.min(z1, x1 - k);
        if (zb - za < 0.01) continue;
        hatPts.push(za + k, 0.02, za, zb + k, 0.02, zb);
        const o = 0.78 + 0.08 * clamp((za + k + 9) / 12, 0, 1);   // de oeste a este, como un relleno a mano
        hatOrd.push(o, o + 0.012);
      }
    }
    const symMat = matSimple('#e9fbfc', 0.75), hatMat = matSimple('#7fe0ea', 0.6);
    const simbolos = crearLineas(new Float32Array(symPts), symMat, { orden: new Float32Array(symOrd) });
    const rayado = crearLineas(new Float32Array(hatPts), hatMat, { orden: new Float32Array(hatOrd) });
    simbolos.renderOrder = 5; rayado.renderOrder = 3;
    grupoLineas.add(simbolos, rayado);

    // Nivel de obra (rectángulo amarillo que sube)
    const nivPts = []; const nv = [P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), P(0, 0, 1)];
    for (let i = 0; i < 4; i++) nivPts.push(nv[i], nv[(i + 1) % 4]);
    const nivMat = matSimple('#ffd43b', 1.8);
    const nivelObra = crearLineas(pts2segs(nivPts), nivMat); nivelObra.renderOrder = 7; capa.add(nivelObra);
    const RECT_NIVEL = { vaso: [CX0 - 0.45, CX1 + 0.45, CZ0 - 0.45, CZ1 + 0.45], casa: [-9.6, 4.6, -7.6, 3.4] };

    /* ───────── Solado: piezas de 60 × 60 (instancias) alineadas con la coronación; las del borde, cortadas.
       Bajan a su sitio en ola desde el porche (aOrdenT). ───────── */
    const solado = (() => {
      const piezas = [];
      const resta = (r, h) => {   // rectángulo r menos el rectángulo h (hasta cuatro trozos)
        if (r[1] <= h[0] || r[0] >= h[1] || r[3] <= h[2] || r[2] >= h[3]) return [r];
        const out = [];
        if (r[0] < h[0]) out.push([r[0], h[0], r[2], r[3]]);
        if (r[1] > h[1]) out.push([h[1], r[1], r[2], r[3]]);
        const a0 = Math.max(r[0], h[0]), a1 = Math.min(r[1], h[1]);
        if (r[2] < h[2]) out.push([a0, a1, r[2], h[2]]);
        if (r[3] > h[3]) out.push([a0, a1, h[3], r[3]]);
        return out;
      };
      const x0 = CX0 - Math.ceil((CX0 - DX0) / 0.6 - 1e-6) * 0.6, z0 = CZ0 - Math.ceil((CZ0 - DZ0) / 0.6 - 1e-6) * 0.6;
      for (let x = x0; x < DX1 - 1e-3; x += 0.6) for (let z = z0; z < DZ1 - 1e-3; z += 0.6) {
        const r = [Math.max(x, DX0), Math.min(x + 0.6, DX1), Math.max(z, DZ0), Math.min(z + 0.6, DZ1)];
        for (const q of resta(r, [CX0, CX1, CZ0, CZ1])) if (q[1] - q[0] > 0.02 && q[3] - q[2] > 0.02) piezas.push(q);
      }
      let sem = 3;
      const az = () => ((sem = (sem * 16807) % 2147483647) / 2147483647);
      const dMax = Math.hypot(DX1 + 6, DZ1 - 1.5);
      const ord = new Float32Array(piezas.map((q) => 0.92 * Math.hypot((q[0] + q[1]) / 2 + 6, (q[2] + q[3]) / 2 - 1.5) / dMax + 0.05 * az()));
      const g = new THREE.BoxGeometry(1, 0.02, 1).translate(0, 0.01, 0);
      g.setAttribute('aOrdenT', new THREE.InstancedBufferAttribute(ord, 1));
      const im = new THREE.InstancedMesh(g, M.solado, piezas.length);
      const mm = new THREE.Matrix4();
      piezas.forEach((q, i) => im.setMatrixAt(i, mm.makeScale(q[1] - q[0] - 0.004, 1, q[3] - q[2] - 0.004).setPosition((q[0] + q[1]) / 2, 0, (q[2] + q[3]) / 2)));
      im.receiveShadow = true; im.castShadow = false; im.visible = false;
      im.layers.enable(2);
      return im;
    })();
    casa.add(solado);

    /* ───────── La obra (js/maqueta-obra.js): replanteo, excavación, ferralla, gunita, encofrados, andamios,
       rollos de césped y llenado ───────── */
    const obra = OBRA.crearObra({
      M, U: M.U, pisc: { PX0, PX1, PZ0, PZ1, D0, D1 }, clip, clipEnc, clipAnd, movil, nivel,
      hueco: [CX0, CX1, CZ0, CZ1], casa: [-9, 3, -7, 0.5], parcela: [-13, 13, -9, 9, 2.3],
      yesoExtra: [[-9, 0.5, -9, 3, 0.05], [-9, 3, -2.5, 3, 0.05], [-2.5, 3, -2.5, 0.5, 0.05], [3.1, 0.3, 3.1, -7, 0.05], [4.3, 0.3, 4.3, -7, 0.05], [3.1, 0.3, 4.3, 0.3, 0.05]],
      pilares: PILARES,
      forjados: [{ x0: -9, x1: 3, z0: -7, z1: 0.5, y: H1, suelo: 0, retira: H1 - 0.5 }, { x0: -9, x1: -2.5, z0: 0.5, z1: 3, y: H1, suelo: 0, retira: H1 - 0.5 },
        { x0: -9.1, x1: -1.9, z0: -7.1, z1: -1.1, y: L2, suelo: L1, retira: L2 - 0.5 }],
      evitar: [[-4.45, -3.95, -6.9, -3.4]],
      andamios: [{ x0: -2.3, x1: 2.85, z: 0.5, dir: 1, eje: 'x', y0: 0, y1: H1 + 1.25, alturas: [1.6, H1 + 0.15] },
        { x0: -8.8, x1: -2.2, z: -1.2, dir: 1, eje: 'x', y0: L1, y1: L2 + 1.25, alturas: [L1 + 1.6, L2 + 0.15] }],
      tirasCesped: TIRAS, monton: { pos: [6.6, -0.03, 5.2] },
      // palés de ladrillo en la terraza (forjado de la planta baja), para los muros de arriba
      pales: [{ x: -0.55, y: L1 + 0.004, z: -1.62, giro: 0.035, gasta: [L1, L1 + 1.5] }, { x: 0.95, y: L1 + 0.004, z: -1.55, giro: -0.05, gasta: [L1 + 1.4, L2] }],
      llenado: { manguera: [[7.4, 0.03, 8.85], [5.8, 0.03, 8.55], [4.3, 0.03, 8.05], [3.2, 0.05, 7.65], [PX1 + 0.4, 0.09, PZ1 - 0.5], [PX1 + 0.12, 0.1, PZ1 - 0.6]],
        boca: [PX1 + 0.12, 0.1, PZ1 - 0.6], vel: [-1.6, 0.9, -0.35] }
    });
    scene.add(obra.grupo);
    // Las fichas (js/maqueta-fichas.js): despieces, instalaciones y rótulos
    const FI = FICH.crearFichas({ M, clip, clipMuro, L1, L2, PT, movil });
    scene.add(FI.grupo);
    const placa = new THREE.Mesh(MAT.conAtributosCaja(new THREE.BoxGeometry(PLACA.max[0] - PLACA.min[0], PLACA.max[1] - PLACA.min[1], PLACA.max[2] - PLACA.min[2])
      .translate((PLACA.min[0] + PLACA.max[0]) / 2, (PLACA.min[1] + PLACA.max[1]) / 2, (PLACA.min[2] + PLACA.max[2]) / 2).toNonIndexed(), PLACA, 0), M.pladur);
    placa.castShadow = true; placa.receiveShadow = true; placa.visible = false; casa.add(placa);
    const cordelMat = matSimple('#f7f0cf', 1);
    const cordeles = crearLineas(new Float32Array(obra.cordeles.flat()), cordelMat); cordeles.renderOrder = 5; capa.add(cordeles);

    // Etiquetas HTML (cotas)
    const lblWrap = document.getElementById('cotas');
    for (const L of LABELS) { const el = document.createElement('span'); el.className = 'lbl ' + L.cls; el.textContent = L.texto; lblWrap.appendChild(el); L.el = el; }
    const nivLbl = document.createElement('span'); nivLbl.className = 'lbl lbl--obra'; lblWrap.appendChild(nivLbl);
    for (const e of FI.etiquetas) {
      const el = document.createElement('span'); el.className = 'lbl lbl--nota lbl--ficha' + (e.capa !== undefined ? ' lbl--capa' : '');
      el.textContent = e.texto; lblWrap.appendChild(el); e.el = el;
    }
    const juntos = [];   // rótulos de ficha visibles en el fotograma (para separarlos si se pisan)

    /* ───────── Paisaje (js/maqueta-paisaje.js): olivos y cipreses de la parcela (se plantan al final, uno
       detrás de otro), lavanda y buganvilla del jardín, y fuera el olivar, las matas y las piedras ───────── */
    // (despejar: el suelo a ≈ 25 m de las cámaras del plano final, en horizontal y en vertical, sin matas)
    const PA = PAI.crearPaisaje({ U: M.U, uRev: uTerr.uRev, nivel, movil, conPost, arboles: TREES, renderer,
      despejar: [[12.4, 35.7, 25], [20.1, 38.8, 25], [19.4, 48.6, 25]] });
    const treeGroups = PA.arboles;
    treeGroups.forEach((g) => scene.add(g));
    scene.add(PA.jardin, PA.fuera);

    /* ───────── Sol, sombras e iluminación de entorno ───────── */
    const sun = new THREE.DirectionalLight('#fff3df', 9);
    sun.castShadow = true;
    let tamSombra = movil ? 1024 : nivel >= 2 ? 2048 : 1024;
    sun.shadow.mapSize.set(tamSombra, tamSombra);
    sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.025; sun.shadow.radius = nivel >= 3 ? 3 : 2;
    // PCSS: tamaño aparente del sol para la penumbra (tan ≈ 1,1°: el disco más el halo de la calima)
    const TAN_SOL = 0.02;
    const ajustarPenumbra = () => {
      if (!conPCSS) return;
      const c = sun.shadow.camera;
      sun.shadow.radius = (c.far - c.near) * TAN_SOL / ((c.right - c.left) / tamSombra);
    };
    scene.add(sun, sun.target);
    // Luz de estancia de las fichas de dentro (cocina, baño y pladur): cálida (≈ 2700 K) y sin sombras. Está
    // siempre en la escena, a 0 fuera de esas fichas, para que encenderla no cambie ningún programa.
    const luzSala = new THREE.PointLight('#ffb36b', 0, 6.5, 2);
    scene.add(luzSala);
    const SALAS_LUZ = { cocina: [-0.3, 2.35, -3.6, 12], bano: [-3.2, L1 + 2.2, -5.3, 6], pladur: [-5.9, L1 + 2.6, -4.3, 4.5] };   // (la del pladur, lejos de la placa: a 0,6 m dejaba una mancha naranja)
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
      ajustarPenumbra();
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
    /* Relleno del cielo por instante (iblK): en la obra, el de siempre (×factorIbl, calima de verano); en el plano
       final baja a ≈ ×1,1 y el sol sube a ≈ ×2,2, para que la fachada al sol y la lateral se separen (≈ 3:1) */
    const irrBase = M.U.uIrrCielo.value.clone(), extBase = M.U.uExterior.value.clone();
    let iblK = 1, iblKAct = -1;
    function aplicarIbl() {
      if (iblK === iblKAct) return;
      iblKAct = iblK;
      M.U.uIrrCielo.value.copy(irrBase).multiplyScalar(iblK); M.U.uExterior.value.copy(extBase).multiplyScalar(iblK);
    }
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
      irrBase.set(E[0], E[1], E[2]).multiplyScalar(factorIbl);
      extBase.set(Lg[0] + E[0] * 0.1, Lg[1] + E[1] * 0.1, Lg[2] + E[2] * 0.1).multiplyScalar(factorIbl);
      iblKAct = -1; aplicarIbl();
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
    function pmremDe({ nuevo, w, h }, destino = null) {   // destino: rehacerlo en ese render target
      const tex = new THREE.DataTexture(nuevo, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
      // flipY como el HDR original (HDRLoader): las filas van del cénit al nadir. Sin él, el entorno quedaba
      // del revés (el suelo arriba y el cielo abajo) y la luz de relleno salía parda.
      Object.assign(tex, { mapping: THREE.EquirectangularReflectionMapping, colorSpace: THREE.LinearSRGBColorSpace,
        minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, flipY: true, needsUpdate: true });
      const pm = new THREE.PMREMGenerator(renderer);
      const rt = pm.fromEquirectangular(tex, destino);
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
    let expoAct = exposicion;   // la exposición del momento (en el final se abre un poco: ver fijarExpo)
    function desrevelar(d) {
      const Tf = TONO_JS[tono], obj = d.map((x) => clamp(x, 0.003, 0.9));
      let L = obj.map((x) => x / expoAct);
      for (let i = 0; i < 40; i++) { const r = Tf(L, expoAct); L = L.map((x, k) => x * Math.pow(obj[k] / Math.max(r[k], 1e-6), 0.85)); }
      return L;
    }
    const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    const PLANO_LIN = [10, 61, 92].map((x) => lin(x / 255));
    // Tapas de sección con los colores del plano (fondo azul, trama cian y contorno claro), exactos tras el tono
    function tapasCorte() {
      for (const [u, hex] of [['uRelleno', '#0c4466'], ['uTrama', '#3fc3d3'], ['uBorde', '#e9fbfc'],
        ['uRellenoV', '#6e6c66'], ['uTramaV', '#86837c'], ['uBordeV', '#b3afa5']]) {   // (el vaso: hormigón cortado)
        const c = C(hex), L = desrevelar([c.r, c.g, c.b]);
        M.corte.uniforms[u].value.setRGB(L[0], L[1], L[2], THREE.LinearSRGBColorSpace);
      }
    }
    tapasCorte();
    /* Exposición: como haría un fotógrafo, se abre algo (+25 %) para el plano final, con el sol ya de tarde y la
       casa vista más de frente; con la contraluz de la ficha de la piscina se cierra un poco. El cielo (fondo
       sin tono) no cambia: la niebla y las tapas se recalculan para seguir casando con él. */
    function fijarExpo(e) {
      // (crearPosproceso vuelve a poner la exposición base: por eso se mira también la del renderer)
      if (Math.abs(e - expoAct) < 0.0005 && renderer.toneMappingExposure === expoAct) return;
      expoAct = e; renderer.toneMappingExposure = e;
      tapasCorte(); nieblaClave = '';
    }
    let horizonte = null;   // 256 colores (lineales) del horizonte del JPG, a +2..+5°
    function leerHorizonte(img) {
      try {
        const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
        const g = cv.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, 256, 128);
        const d = g.getImageData(0, 55, 256, 3).data;   // (filas 55-57 de 128: ≈ +11° a +13° sobre el horizonte)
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
      return [1, 0.965, 0.9].map((w, i) => lerp(h[i], w * k, 0.45));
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
    let hotMedido = false;
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { hotMedido = false; });
    const hotEls = [...hotWrap.querySelectorAll('.hotspot')].map((el) => {
      const izq = el.classList.contains('hotspot--izq');
      return { el, txt: el.querySelector('.hotspot__txt'), izq0: izq, izq, tw: 0, id: el.dataset.ficha, pos: new V3(...HOT[el.dataset.ficha]), behind: false };
    });
    const ray = new THREE.Raycaster();
    // (las anotaciones del final salen al señalar un punto o su botón de la tarjeta: hace falta un fotograma)
    ['pointerover', 'pointerout', 'focusin', 'focusout'].forEach((ev) => document.addEventListener(ev, (e) => {
      if (e.target instanceof Element && e.target.closest('.hotspot, .fichas-lista')) pedir();
    }, { passive: true }));

    /* ───────── Tamaño y resolución ───────── */
    let W = 1, H = 1, dprActual = cal.dpr, dLin = 1;
    let heroBajo = 0.55, heroDer = 0.46; // bordes inferior (fracción del alto) y derecho (del ancho) del texto del inicio
    const heroCopy = document.querySelector('.hero__copy');
    const tarjFin = document.querySelector('.step--fin .step__card');
    let post = null;
    function tamBuffers() {
      const b = renderer.getDrawingBufferSize(new THREE.Vector2());
      proxyRT.setSize(b.x, b.y);
      if (reflejo) { reflejo.setSize(b.x, b.y); claveReflejo = ''; }
      U.uRes.value.copy(b);
      fondoMat.uniforms.uTam.value.copy(b);
      fondoMat.uniforms.uDpr.value = b.x / W;
      const d = b.x / W;
      matLineas.uniforms.uAncho.value = 1.5 * d; annMat.uniforms.uAncho.value = 1.15 * d; symMat.uniforms.uAncho.value = 0.75 * d; hatMat.uniforms.uAncho.value = 0.6 * d; nivMat.uniforms.uAncho.value = 1.8 * d; cordelMat.uniforms.uAncho.value = 0.9 * d;
      FI.tamPunta(b.y);
      dLin = d;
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
      if (heroCopy) {
        const rh = heroCopy.getBoundingClientRect(), rs = stage.getBoundingClientRect();
        heroBajo = clamp((rh.bottom - rs.top) / H, 0.3, 0.8);
        heroDer = clamp((rh.right - rs.left) / W, 0.3, 0.6);
      }
      renderer.setPixelRatio(dprActual);
      renderer.setSize(W, H, false);
      if (post) post.setSize(W, H, false);
      tamBuffers();
      camera.aspect = W / H; camera.updateProjectionMatrix();
      for (const h of hotEls) h.tw = 0;
      for (const L of LABELS) L.w = 0;
      pedir();
    }

    /* ───────── Línea de tiempo de la obra: sale de AQF.FASES (main.js), la misma tabla del HUD ─────────
       Cada trabajo es un tramo dentro de su fase (fracciones de la fase): así, si cambian los cortes de la
       tabla, la obra entera se reparte sola. */
    const FASES = (AQF.FASES && AQF.FASES.length ? AQF.FASES : [
      { id: 'plano', t: 0 }, { id: 'replanteo', t: 0.035 }, { id: 'excavacion', t: 0.1 }, { id: 'ferralla', t: 0.165 },
      { id: 'gunitado', t: 0.235 }, { id: 'estructura', t: 0.3 }, { id: 'cerramientos', t: 0.41 }, { id: 'revoco', t: 0.52 },
      { id: 'carpinteria', t: 0.6 }, { id: 'exteriores', t: 0.66 }, { id: 'llenado', t: 0.78 }, { id: 'terminado', t: 0.9 }
    ]).map((f, i, a) => ({ id: f.id, t: f.t, hasta: i + 1 < a.length ? a[i + 1].t : 1 }));
    const F = Object.fromEntries(FASES.map((f) => [f.id, f]));
    const en = (id, a) => F[id].t + a * (F[id].hasta - F[id].t);
    const cu = N.curvas, LT = new N.Linea();
    const tr = (n, id, a, b, curva = cu.suave, desde = 0, hasta = 1) => LT.tramo(n, en(id, a), en(id, b), curva, desde, hasta);
    tr('parcela', 'replanteo', 0, 0.35, cu.salidaCubica);
    tr('yeso', 'replanteo', 0.12, 0.72, cu.lineal); tr('yesoFuera', 'exteriores', 0.1, 0.3, cu.lineal);
    tr('camillas', 'replanteo', 0.3, 0.85, cu.lineal); tr('camillas', 'estructura', 0, 0.1, cu.suave, 1, 0);
    tr('cordeles', 'replanteo', 0.62, 0.9); tr('cordeles', 'excavacion', 0, 0.2, cu.suave, 1, 0);
    tr('excav', 'excavacion', 0.06, 0.9, cu.entradaSalidaCuad);
    tr('monton', 'excavacion', 0.1, 0.95, cu.salidaCuad); tr('monton', 'exteriores', 0, 0.3, cu.suave, 1, 0);
    tr('ferralla', 'ferralla', 0.03, 0.93, cu.lineal);
    tr('gunita', 'gunitado', 0.06, 0.94, cu.lineal);
    tr('gunitaChorro', 'gunitado', 0, 0.06); tr('gunitaChorro', 'gunitado', 0.94, 1, cu.suave, 1, 0);
    tr('estr', 'estructura', 0.03, 0.97, cu.lineal);
    tr('muro', 'cerramientos', 0.03, 0.97, cu.lineal);
    tr('andamio', 'cerramientos', 0, 0.02); tr('andamio', 'revoco', 0.82, 1, cu.lineal, 1, 0);
    tr('enfoscado', 'revoco', 0, 0.6, cu.lineal); tr('revoco', 'revoco', 0.3, 0.98, cu.lineal);
    tr('carp', 'carpinteria', 0, 0.96, cu.lineal); tr('gresite', 'carpinteria', 0.1, 1, cu.lineal);
        tr('base', 'exteriores', 0, 0.05); tr('coron', 'exteriores', 0.03, 0.42, cu.lineal);
    tr('solado', 'exteriores', 0.12, 0.62, cu.lineal); tr('cesped', 'exteriores', 0.4, 0.96, cu.lineal);
    tr('arboles', 'exteriores', 0.6, 1, cu.lineal); tr('mundo', 'exteriores', 0.05, 1, cu.lineal);
    tr('llenado', 'llenado', 0.06, 0.92, cu.entradaSalidaCuad);
    tr('manguera', 'llenado', 0, 0.04); tr('manguera', 'terminado', 0, 0.25, cu.suave, 1, 0);
    tr('chorro', 'llenado', 0.03, 0.08); tr('chorro', 'llenado', 0.9, 0.97, cu.suave, 1, 0);
    LT.tramo('tarde', en('llenado', 0.15), en('terminado', 0.6), cu.suave);
    tr('tumbonas', 'terminado', 0, 0.15);
    tr('escalera', 'exteriores', 0.42, 0.54, cu.salidaCubica);   // se baja a su sitio cuando acaba la coronación
    // Acopio en la terraza: el camión grúa llega y despliega la pluma, baja los dos palés y se va; los palés
    // vacíos se retiran al empezar el revoco. La miniexcavadora entra con la excavación y sale con la ferralla.
    tr('grua', 'estructura', 0.7, 0.82); tr('grua', 'cerramientos', 0, 0.12, cu.suave, 1, 0);
    tr('pales', 'estructura', 0.84, 0.97, cu.lineal); tr('palesFuera', 'revoco', 0, 0.1, cu.lineal);
    tr('maquina', 'excavacion', 0, 0.06); tr('maquina', 'ferralla', 0, 0.12, cu.suave, 1, 0);
    const trapecio = (id, t, a = 0.06) => sm(F[id].t, en(id, a), t) * (1 - sm(en(id, 1 - a), F[id].hasta, t));
    const vT = {};

    // Interpolación cúbica monótona (Fritsch y Carlson, 1980): pasa por cada plano sin pasarse de largo
    function monotona(xs, ys) {
      const n = xs.length, d = [], m = new Array(n);
      for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / Math.max(xs[i + 1] - xs[i], 1e-9));
      m[0] = d[0]; m[n - 1] = d[n - 2];
      for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
      for (let i = 0; i < n - 1; i++) {
        if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
        const a = m[i] / d[i], b = m[i + 1] / d[i], q = a * a + b * b;
        if (q > 9) { const k = 3 / Math.sqrt(q); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
      }
      return (x) => {
        if (x <= xs[0]) return ys[0];
        if (x >= xs[n - 1]) return ys[n - 1];
        let i = 0; while (x > xs[i + 1]) i++;
        const h = xs[i + 1] - xs[i], u = (x - xs[i]) / h, u2 = u * u, u3 = u2 * u;
        return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h * m[i + 1];
      };
    }
    /* Plano de cada fase: [th, ph] (grados: giro y elevación; ph < 0, contrapicado), R (radio que se encaja en
       pantalla), objetivo (x, y, z), fov y dy (cuánto baja la maqueta en pantalla, en escritorio: deja ver el
       cielo). Cada fase tiene su plano con intención y su propio movimiento, de A (al 22 % de la fase) a B (al
       78 %), con el sol de esa hora de lado o de 3/4 (nunca de espaldas a la cara que se ve):
       replanteo casi cenital sobre yesos, camillas y cordeles; la excavación a ras, desde el borde del vaso,
       que se eleva mientras baja el fondo; la ferralla de cerca en una esquina; el gunitado girando con la
       lanza; la estructura en contrapicado, con los puntales bajo el porche; los cerramientos a la altura de
       la hilada (la cámara sube con los muros hasta los palés de la terraza); el revoco a ras de fachada con
       el andamio delante; la carpintería acercándose al gran hueco del salón; los exteriores, el mundo que
       aparece; el llenado junto al agua; y el terminado, con cielo. */
    const PLANOS = {
      plano: [[36, 42, 15.6, 0.6, 1.0, 1.0, 28, -0.04]],
      replanteo: [[28, 72, 10.6, -2.8, 0, 0.6, 30, 0], [44, 62, 9.8, -2.4, 0, 1.0, 30, 0]],
      excavacion: [[30, 22, 5.4, 0.4, -0.6, 4.3, 30, 0], [14, 28, 5.2, 0.2, -0.7, 4.3, 30, 0]],
      ferralla: [[2, 41, 2.8, 1.5, -1.0, 4.7, 32, 0], [26, 33, 2.4, 1.3, -1.1, 4.9, 32, 0]],
      gunitado: [[-6, 37, 4.8, -1.2, -0.8, 5.6, 30, 0], [-32, 32, 4.4, -1.8, -0.8, 5.6, 30, 0]],
      estructura: [[4, -2, 3.7, -5.4, 2.4, 1.0, 36, 0], [30, 6, 4.9, -4.4, 2.6, 0.0, 36, 0]],
      cerramientos: [[16, 6, 4.8, -0.8, 1.4, 0.2, 32, 0], [36, 13, 4.9, -0.8, 4.7, -1.6, 32, 0]],
      revoco: [[44, 8, 4.5, -0.4, 2.7, 0.6, 32, 0], [22, 12, 4.9, -1.8, 3.1, 0.0, 32, 0]],
      carpinteria: [[-8, 10, 5.0, -1.0, 1.6, 0.4, 30, 0], [-3, 7, 3.3, -1.0, 1.45, 0.4, 30, 0]],
      exteriores: [[36, 40, 11.6, 0.2, 0, 2.2, 28, 0], [24, 31, 11.2, -0.6, 0.6, 2.0, 30, 0.02]],
      llenado: [[14, 34, 5.0, -0.8, -0.4, 5.7, 30, 0], [30, 30, 4.6, -0.4, -0.4, 5.9, 30, 0]],
      terminado: [[30, 11, 10.2, -1.7, 2.7, 1.0, 32, 0.06], [22, 8, 9.5, -1.7, 3.0, 0.8, 34, 0.08]]
    };
    // En vertical (móvil y tableta), el final se ve más alto: la parcela, el agua y el jardín llenan la pantalla
    // en lugar de la tierra de delante, y la casa queda en el hueco libre (la tarjeta final ya ha salido).
    // En la obra, el ancho manda (el radio cabe a lo ancho): los planos de cerca del escritorio enseñaban media casa
    // cortada por los dos lados. Aquí, algo más lejos y más altos, con el trabajo entero en el hueco bajo la tarjeta.
    const PLANOS_V = {
      excavacion: [[26, 30, 6.6, 0.6, -0.6, 4.2, 30, 0], [12, 34, 6.4, 0.4, -0.7, 4.2, 30, 0]],
      ferralla: [[4, 46, 4.0, 1.0, -1.0, 4.9, 32, 0], [24, 40, 3.6, 1.0, -1.1, 5.0, 32, 0]],
      gunitado: [[-6, 40, 5.6, -1.2, -0.8, 5.5, 30, 0], [-30, 36, 5.2, -1.6, -0.8, 5.5, 30, 0]],
      estructura: [[12, 10, 6.6, -4.2, 2.6, 0.6, 36, 0], [30, 14, 7.0, -3.8, 2.8, 0.0, 36, 0]],
      cerramientos: [[18, 13, 7.4, -1.2, 2.4, 0.0, 32, 0], [34, 17, 7.6, -1.2, 3.4, -1.0, 32, 0]],
      revoco: [[40, 16, 9.0, -1.0, 2.6, 0.2, 32, 0], [24, 18, 9.2, -1.6, 2.8, 0.0, 32, 0]],
      carpinteria: [[-6, 15, 9.2, -1.0, 2.4, 0.4, 30, 0], [-2, 13, 8.4, -1.0, 2.2, 0.4, 30, 0]],
      llenado: [[14, 38, 5.6, -0.8, -0.4, 5.7, 30, 0], [28, 34, 5.4, -0.4, -0.4, 5.9, 30, 0]],
      terminado: [[30, 17, 10.0, -1.6, 1.7, 1.6, 34, 0], [24, 13, 9.8, -1.6, 2.0, 1.4, 36, 0]]
    };
    function interpolarPlanos(P) {
      const camKeys = [[], [], [], [], [], [], [], [], []];
      const clave = (t, v) => { camKeys[0].push(t); v.forEach((x, i) => camKeys[i + 1].push(x)); };
      for (const f of FASES) {
        const [A, B0] = P[f.id] || P.terminado;
        const B = B0 || A.map((x, i) => (i === 0 ? x + 2.5 : i === 2 ? x * 0.975 : x));   // sin B: deriva lenta
        if (f.id === 'plano') { clave(0, A); clave(en('plano', 0.6), B); }
        else if (f.id === 'terminado') { clave(en(f.id, 0.3), A); clave(1, B); }
        else { clave(en(f.id, 0.22), A); clave(en(f.id, 0.78), B); }
      }
      return camKeys.slice(1).map((ys) => monotona(camKeys[0], ys));
    }
    const camInterp = interpolarPlanos(PLANOS), camInterpV = interpolarPlanos({ ...PLANOS, ...PLANOS_V });
    // Plano aéreo del time-lapse de Plano/Terminado: de tres cuartos y alto, con toda la parcela
    const AEREA = [34, 44, 17.5, -0.6, 0.8, 0.9, 30, 0];

    /* ───────── Estado y actualización por fotograma ───────── */
    const reloj = new N.Reloj();
    let uTh = 0, uPh = 0, uThT = 0, fichaId = AQF.ficha || null, drag = null;
    const tgt = new V3(); const tmp = new V3(); const tmpCol = new THREE.Color();
    /* Fichas (js/maqueta-fichas.js): cada una tiene su avance kF (0..1; entra en 1,7 s y sale en 0,7 s) que
       mueve su corte, sus rayos X o su despiece, y su plano de cámara (SHOTS). Entre planos, la cámara viaja
       por coordenadas esféricas (giro por el camino corto, distancia en escala logarítmica) y a mitad de
       camino se eleva y se separa: nunca pasa por dentro de la casa. */
    const SHOTS = FICH.SHOTS, kF = {};
    for (const id in SHOTS) kF[id] = 0;
    const camAct = [0, 30, 60, 0, 0, 0, 28];   // la última cámara: giro, elevación, distancia, objetivo y fov
    let camDe = null, camK = 1, fichaCam = fichaId, kFmov = false, phSube = 0;
    const CASA_CAJA = [-9.6, 4.6, -7.6, 3.6, PT + 1.2];   // x0, x1, z0, z1, alto (casa, porche y escalera): la cámara no entra ahí
    let vx = 0.66, vy = 0.55; // centro del modelo en pantalla (fracción)
    // ¿La visual de una cámara (giro, elevación, distancia y objetivo) atraviesa la casa por debajo de techo? Cinco
    // muestras en el tramo central (los extremos son la cámara y el objetivo, que puede estar dentro: la cocina)
    const pCam = new V3();
    function cruzaCasa(th, ph, dist, ox, oy, oz, techo) {
      const thR = deg(th), phR = deg(ph), alto = Math.min(CASA_CAJA[4], techo);
      pCam.set(Math.sin(thR) * Math.cos(phR), Math.sin(phR), Math.cos(thR) * Math.cos(phR)).multiplyScalar(dist);
      for (let s = 0.2; s < 0.85; s += 0.15) {
        const x = ox + pCam.x * s, y = oy + pCam.y * s, z = oz + pCam.z * s;
        if (x > CASA_CAJA[0] && x < CASA_CAJA[1] && z > CASA_CAJA[2] && z < CASA_CAJA[3] && y > 0.1 && y < alto) return true;
      }
      return false;
    }
    // Portada viva: deriva lenta de la cámara, parallax con el ratón y repaso de una cota cada 3,6 s, mientras
    // haya alguien (30 s desde el último gesto; después, quieta y sin dibujar). Nada con movimiento reducido.
    let faseDeriva = 0, parX = 0, parY = 0, parXT = 0, parYT = 0, ultimoGesto = performance.now(), derivaViva = false, repLbl = -1;
    let tCur = AQF.stage.t || 0, primera = true, frameN = 0, tSombra = NaN, extSombra = NaN, rayosPend = true, sinIntro = false;
    const fmtNivel = (h) => (h >= 0 ? '+' : '−') + Math.abs(h).toFixed(2).replace('.', ',');
    const tIntro = () => (N.congelado && N.tiempoFijo === null ? 99 : reloj.t);
    const vis = (o, si) => { if (o.visible !== si) { o.visible = si; sombrasSucias = true; } return si; };
    const luzObra = new THREE.Color();

    /* Sol: el medido en el HDR (solBase) y, con la hora «día», la tarde que cae mientras se llena la piscina:
       más bajo (21°), girado 30° y más cálido; sombras largas que barren el solado y el destello del sol en
       el agua para la ficha de la piscina. */
    const solBase = { dir: new V3(-14, 24, 13).normalize(), color: new THREE.Color('#fff3df'), intens: 9 };
    const dirSol = new V3(), TINTE_TARDE = new THREE.Color(1, 0.76, 0.52);
    /* Durante la obra, el sol en time-lapse: un solo arco de la mañana a la tarde, sin contar días (no hay
       noches): sale por levante con el replanteo, pasa por el sur mientras sube la estructura y llega al sol
       medido en el HDR cuando aparece el cielo, con los exteriores. Clave en el centro de cada fase:
       [fase, azimut (°, convenio atan2(z, x) de three: 0 levante, 90 sur), elevación (°)]. */
    const ARCO_SOL = [['replanteo', 22, 21], ['excavacion', 38, 33], ['ferralla', 54, 44], ['gunitado', 70, 52], ['estructura', 88, 57],
      ['cerramientos', 104, 56], ['revoco', 117, 53], ['carpinteria', 128, 50]];
    let arcoAz = null, arcoEl = null, claveSol = '';
    function arcoSol() {
      const b = solBase.dir, xs = [0], az = [ARCO_SOL[0][1] - 6], el = [ARCO_SOL[0][2] - 4];
      for (const [id, a, e] of ARCO_SOL) { xs.push(en(id, 0.5)); az.push(a); el.push(e); }
      xs.push(F.exteriores.t); az.push(THREE.MathUtils.radToDeg(Math.atan2(b.z, b.x))); el.push(THREE.MathUtils.radToDeg(Math.asin(b.y)));
      arcoAz = monotona(xs, az); arcoEl = monotona(xs, el);
    }
    // Sol del instante t y de la tarde k (0..1): más bajo, más cálido y algo más débil (más aire que cruzar)
    function solDe(t, k, solK = 1) {
      const dia = horaId === 'dia';
      k = dia ? Math.round(k * 240) / 240 : 0;
      const tq = dia ? Math.round(Math.min(t, F.exteriores.t) * 1500) / 1500 : 1;
      const clave = tq + '|' + k + '|' + solK;
      if (clave === claveSol) return;
      claveSol = clave;
      if (!arcoAz) arcoSol();
      const b = solBase.dir;
      let el = Math.asin(b.y), az = Math.atan2(b.z, b.x);
      if (dia && tq < F.exteriores.t) { el = deg(arcoEl(tq)); az = deg(arcoAz(tq)); }
      el = lerp(el, deg(21), k); az += deg(30) * k;
      dirSol.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
      const bajo = dia ? (1 - sm(deg(16), deg(44), el)) * (1 - k) : 0;
      sun.color.copy(solBase.color).lerp(tmpCol.copy(solBase.color).multiply(TINTE_TARDE), Math.max(k, 0.75 * bajo));
      sun.intensity = solBase.intens * lerp(1, 0.82, k) * (1 - 0.2 * bajo) * solK;
      orientarLuz(dirSol);
    }

    function actualizar() {
      const dt = reloj.dt;
      const rm = RM();
      const salta = rm || N.congelado || primera;   // sin suavizados: se salta al objetivo
      const target = fichaId && SHOTS[fichaId] ? 1 : AQF.stage.t || 0;   // con una ficha abierta, la casa terminada
      // Si se llega a media obra (recarga a mitad de página o ?etapa), no hay intro del plano
      if (primera && target > F.replanteo.t) sinIntro = true;
      // Time-lapse de los botones Plano/Terminado (main.js): t ya va con su curva, sin suavizar aquí
      const lap = !fichaId && !rm ? AQF.stage.lapso : null;
      tCur = salta || lap ? target : tCur + (target - tCur) * Math.min(1, dt * 7);
      if (Math.abs(target - tCur) < 0.0004) tCur = target;
      const t = tCur;
      const v = LT.valores(t, vT);

      /* Intro (segundos): la plumilla plotea el plano en el orden de la obra con la cámara cenital casi
         ortográfica (fov 9°); después la cámara se inclina (dolly-zoom: el encuadre se mantiene mientras se
         abre el fov) y el dibujo se levanta en 3D. */
      const s = rm || sinIntro ? 99 : tIntro();
      if (!texturasPedidas && (s >= 4.1 || N.congelado || target > 0.01 || fichaId)) pedirTexturas();
      const plot = clamp((s - 0.25) / 2.3, 0, 1);
      const iGrid = sm(0, 0.5, s);
      const kTilt = easeIO(clamp((s - 2.15) / 1.75, 0, 1));
      const iExt = easeOut(clamp((s - 2.55) / 1.45, 0, 1));
      uPlot.uPlot.value = plot >= 1 ? 99 : plot * 1.02;
      uPlot.uPluma.value = rm ? 0 : 6 * (1 - sm(0.93, 1, plot));
      casa.scale.y = Math.max(0.002, iExt);
      grupoLineas.scale.y = casa.scale.y;

      /* Niveles de obra de cada grupo (m): vaso (gunita), estructura, muros (por hiladas) y agua. Con -9 el
         grupo no ha empezado; con 99, terminado (sin recorte). */
      const nPisc = v.gunita >= 1 ? 99 : v.gunita > 0 ? lerp(-D1 - 0.22, 0.02, v.gunita) : -9;
      const nEstr = v.estr >= 1 ? 99 : v.estr > 0 ? lerp(-0.36, PT + 0.02, v.estr) : -9;
      const nMuroC = v.muro > 0 ? lerp(0, PT + 0.32, v.muro) : -9;
      const hil = Math.max(0, nMuroC) / HILADA, hCompletas = Math.floor(hil) * HILADA;
      const nMuro = v.muro >= 1 ? 99 : v.muro > 0 ? hCompletas + HILADA : -9;
      // Fichas: avance de cada una; el corte baja desde la cubierta y los rayos X «desconstruyen» la casa
      const objF = fichaId && SHOTS[fichaId] ? fichaId : null;
      kFmov = false;
      for (const id in kF) {
        const o = id === objF ? 1 : 0, a = kF[id];
        // (o === a: quieta; sin esa rama, la ficha abierta oscilaba entre 1 y 1 − dt/0,7 y nunca había reposo)
        kF[id] = salta ? o : o > a ? Math.min(1, a + dt / 1.7) : o < a ? Math.max(0, a - dt / 0.7) : a;
        if (kF[id] !== o) kFmov = true;
      }
      let corteY = 99;
      // (el corte va por delante de la cámara: a la mitad cuando ella lleva un tercio del viaje, así entra ya por la
      // sección y nunca ve la tapa a pantalla completa)
      for (const id in kF) if (kF[id] > 0 && SHOTS[id].corte) corteY = Math.min(corteY, lerp(PT + 0.7, SHOTS[id].corte, easeIO(Math.min(1, kF[id] * 1.6))));
      const kRX = kF.instalaciones;
      const nivRX = kRX > 0 ? lerp(PT + 0.7, 0.22, easeIO(clamp(kRX / 0.6, 0, 1))) : 99;   // queda la planta (sobre el solado)
      clip.constant = corteY;
      clipPisc.constant = nPisc; clipEstr.constant = Math.min(nEstr, nivRX); clipMuro.constant = Math.min(nMuro, nivRX);
      M.U.uMuro.value.set(v.muro >= 1 ? 99 : hCompletas, HILADA, v.muro >= 1 ? 1 : hil - Math.floor(hil), 0);
      // Encofrados por delante del hormigón; andamios: suben con los muros y se desmontan de arriba abajo
      clipEnc.constant = nEstr > 50 ? 99 : nEstr + 0.9;
      const topeAnd = PT + 1.4;
      clipAnd.constant = t < F.revoco.t ? Math.min(nMuroC + 1.25, topeAnd) : lerp(-0.2, topeAnd, v.andamio);
      M.U.uAcab.value.set(v.enfoscado, v.revoco, 0, 0);
      M.U.uPisc.value.set(nPisc, v.gresite, 0, 0);
      M.U.uCarp.value = v.carp; M.U.uCoron.value = v.coron; M.U.uSolado.value = v.solado; M.U.uCesped.value = v.cesped;
      vis(mallas.gresite, v.gunita > 0); vis(mallas.estr, v.estr > 0); vis(mallas.muro, v.muro > 0);
      // Con un corte de ficha el vidrio de las ventanas sobra: «traza» una sala o un exterior y lo de verdad ya se
      // ve por el corte (quedan los perfiles, como en un plano de sección)
      let kCorte = 0; for (const id in kF) if (SHOTS[id].corte) kCorte = Math.max(kCorte, kF[id]);
      // (y los perfiles, que sin vidrio ni muro alrededor quedaban flotando en los huecos cortados)
      vis(mallas.ventana, v.carp > 0 && kCorte < 0.35); vis(mallas.perfil, v.carp > 0 && kCorte < 0.35); vis(mallas.cristal, v.carp > 0);
      // Relleno de las estancias cortadas (cocina, baño, pladur): algo más de luz de cielo, como la que rebota
      // dentro de una habitación de verdad; sin otra luz (no cambia ningún programa)
      for (const k of ['interior', 'encimera', 'lacado', 'sanitario', 'pladur', 'montante', 'alicatado', 'vitro', 'mampara', 'junta', 'acero', 'roble', 'espejo', 'led', 'ledC']) if (mallas[k]) vis(mallas[k], t >= F.carpinteria.t);
      vis(mallas.suelo, t >= F.revoco.t); vis(mallas.suelo1, t >= F.revoco.t); vis(mallas.clima, t >= F.carpinteria.t);
      vis(placa, t >= F.carpinteria.t);
      vis(huecos, t >= F.cerramientos.t && t < F.exteriores.t);
      vis(mallas.base, v.base > 0.5); vis(mallas.cesped, v.base > 0.5); vis(mallas.coronacion, v.coron > 0);
      vis(solado, v.solado > 0); vis(atrezo, v.tumbonas > 0.5);
      if (vis(escalera, v.escalera > 0.001)) escalera.position.y = 1.25 * (1 - v.escalera);
      lamina.u.uEscalera.value = v.escalera >= 1 ? 1 : 0;

      // Tapas de sección: donde el nivel de su grupo (o el corte de la ficha) atraviesa una pieza
      const cMuro = Math.min(nMuro, corteY, nivRX), cEstr = Math.min(nEstr, corteY, nivRX), cPisc = Math.min(nPisc, corteY);
      M.corte.uniforms.uCortes.value.set(cMuro, cEstr, cPisc);
      corte.visible = casa.scale.y > 0.999 && ((cMuro > -1 && cMuro < 50) || (cEstr > -1 && cEstr < 50) || (cPisc > -3 && cPisc < 50));

      // Agua: sube de 5 cm sobre lo más hondo a 12 cm bajo la coronación; donde cae el chorro, revuelta y espuma
      const nAgua = lerp(-D1 + 0.05, -0.12, v.llenado);
      vis(water, v.llenado > 0.0005);
      M.U.uPisc.value.z = v.llenado > 0.0005 ? nAgua : -9;   // el gresite, vivo bajo el agua y apagado en seco
      water.position.y = lamina.u.uNivel.value = nAgua;
      const bulle = v.chorro * (0.4 + 0.6 * Math.sin(Math.PI * Math.min(1, v.llenado * 1.1)));
      lamina.u.uTurb.value = 0.9 * bulle; lamina.u.uEspuma.value = 0.6 * bulle;
      lamina.u.uTiempo.value = rm ? 7.3 : reloj.t;

      // Árboles: se plantan uno detrás de otro; la lavanda y la buganvilla, a la vez que los últimos
      treeGroups.forEach((g) => {
        const k = easeOut(clamp((v.arboles - g.userData.i * 0.06) / 0.52, 0, 1));
        vis(g, k > 0.002); g.scale.setScalar(Math.max(0.002, k));
      });
      const kJ = easeOut(clamp((v.arboles - 0.3) / 0.7, 0, 1));
      vis(PA.jardin, kJ > 0.002); PA.jardin.scale.set(1, Math.max(0.002, kJ), 1);
      PA.actualizar({ tiempo: rm ? 7.3 : reloj.t });

      // Terreno: la parcela (tierra de obra) con el replanteo; el mundo alrededor, con los acabados
      const kParcela = v.parcela, kMundo = v.mundo;
      uTerr.uRev.value = lerp(-9.3, 0, kParcela) + (kMundo > 0 ? 13 * (Math.pow(140, kMundo) - 1) : 0);
      uTerr.uRimA.value = sm(0, 0.06, kParcela) * (1 - sm(0.85, 1, kParcela)) + sm(0, 0.06, kMundo) * (1 - sm(0.85, 1, kMundo));
      vis(terreno, kParcela > 0.001); vis(tapaHueco, kParcela > 0.001 && v.excav <= 0.0005);
      vis(lomas, kMundo > 0.97); vis(PA.fuera, kMundo > 0.001);
      const sky = AQF.cielo ? AQF.cielo(t) : sm(F.exteriores.t, F.terminado.t, t);   // el mismo --sky de main.js
      uTerr.uNubes.value.set(rm ? 3.1 : reloj.t * 0.03, rm ? 1.7 : 1.7 + reloj.t * 0.011, sky);   // (≈ 2 m/s; quietas sin movimiento)
      fondoMat.uniforms.uSky.value = sky;
      // La tarde: en el plano final, solo un poco (el sol sigue de 3/4 por delante, la fachada se lee blanca y
      // la casa tiene volumen); la puesta (21°, girado 30°) solo con la ficha de la piscina, que va a contraluz
      // Final: más sol (×2,2 en vez de ×1,9) y menos relleno de cielo (×1,1 en vez de ×1,5), salvo en las fichas de
      // dentro, que siguen con su luz de estancia
      const kInt = easeIO(Math.max(kF.cocina || 0, kF.bano || 0, kF.pladur || 0)), kFinal = Math.round(sky * 50) / 50;
      iblK = lerp(1 - 0.27 * kFinal, 1, kInt); aplicarIbl();
      // (dentro, la estancia la pone su luz cálida; el relleno de cielo ×1,35 dejaba la sala plana y sobreexpuesta)
      scene.environmentIntensity = factorIbl * iblK * (1 + 0.05 * kInt);
      let kSala = 0, sala = null;
      for (const id in SALAS_LUZ) if ((kF[id] || 0) > kSala) { kSala = kF[id]; sala = SALAS_LUZ[id]; }
      luzSala.intensity = sala ? easeIO(kSala) * sala[3] : 0;
      if (sala) luzSala.position.set(sala[0], sala[1], sala[2]);
      solDe(t, Math.max(0.35 * v.tarde, easeIO(kF.piscina || 0)), 1 + 0.16 * kFinal * (1 - kInt));
      // (la ficha de la piscina, a contraluz dorado, un poco más abierta)
      fijarExpo(exposicion * (1 + 0.14 * sm(en('llenado', 0.4), en('terminado', 0.4), t)) * (1 + 0.08 * easeIO(kF.piscina || 0)));

      /* Líneas del plano: lo que falta por construir de cada grupo (por encima de su nivel) es plano y brilla;
         lo construido, trazo fino de maqueta que se apaga al final. Las cotas se van con el replanteo. */
      const nOtros = lerp(-0.6, 8, sm(F.exteriores.t, en('exteriores', 0.8), t));
      // (con los rayos X, lo que se quita sigue dibujado como plano; con el corte de una estancia, no: estorba)
      const kRXl = sm(0.05, 0.5, kRX);
      uLin.uNiv.value.set(Math.min(nMuro > 50 ? 99 : nMuroC, nivRX), Math.min(nEstr, nivRX), nPisc, nOtros);
      uLin.uUnder.value = 1 - sm(F.exteriores.t, F.llenado.t, t);
      uLin.uPlanA.value = lerp(0.92, 0.72, sm(F.replanteo.t, F.excavacion.t, t)) * (1 - 0.25 * kRXl);
      uLin.uPlanAOc.value = Math.max(0.26 * (1 - sm(F.replanteo.t, en('excavacion', 0.5), t)), 0.3 * kRXl);
      uLin.uBuiltA.value = lerp(0.32, 0.12, sm(F.revoco.t, F.exteriores.t, t)) * (1 - 0.7 * sky);
      const annA = 1 - sm(en('replanteo', 0.25), en('replanteo', 0.85), t);   // (acaba antes de la excavación: si no, las cotas quedaban a un 10 % sobre la tierra)
      annMat.uniforms.uAlpha.value = 0.75 * annA * iGrid;
      symMat.uniforms.uAlpha.value = 0.8 * annA * iGrid;
      hatMat.uniforms.uAlpha.value = 0.4 * annA * iGrid * (1 - sm(0, 0.3, iExt));
      matLineas.uniforms.uSeccion.value = 1 - sm(0.02, 0.3, iExt);
      // Portada viva (ver faseDeriva): repaso de una cota tras otra con la plumilla, cada 3,6 s
      // (empieza en s = 3,9, antes de que acabe la intro a los 4,0 s: con un hueco entre las dos, el bucle bajo demanda
      // se paraba y la portada se quedaba quieta)
      derivaViva = !rm && !N.congelado && t < F.replanteo.t && s > 3.9 && performance.now() - ultimoGesto < 30000 && !fichaId;
      if (derivaViva) faseDeriva += dt;
      repLbl = -1;
      const uRep = annMat.uniforms.uRep.value;
      if (derivaViva && s > 5.5 && cotasRep.length) {
        const ciclo = faseDeriva / 3.6, cr = cotasRep[Math.floor(ciclo) % cotasRep.length], kR = (ciclo % 1) / 0.5;
        if (kR < 1) { uRep.set(cr.o0, cr.o1, lerp(cr.o0, cr.o1, easeIO(kR)), 6 * sm(0, 0.08, kR) * (1 - sm(0.85, 1, kR))); repLbl = cr.lbl; } else uRep.w = 0;
      } else uRep.w = 0;
      gridMat.uniforms.uA.value = iGrid * (1 - 0.35 * sm(F.replanteo.t, F.excavacion.t, t)) * (1 - sm(F.carpinteria.t, en('exteriores', 0.3), t));
      cordelMat.uniforms.uAlpha.value = 0.9 * v.cordeles;
      // Nivel de obra (rectángulo y banda amarilla): excavación, gunitado, estructura y cerramientos; en el llenado, el nivel del agua
      let band = 0, bandY = -9, bandG = 2, rect = RECT_NIVEL.vaso;
      const bE = trapecio('excavacion', t), bG = trapecio('gunitado', t), bS = trapecio('estructura', t), bM = trapecio('cerramientos', t), bL = trapecio('llenado', t);
      let nivAgua = false;
      if (bE > 0.001) { band = bE; bandY = -0.03 - Math.min(2.35 * v.excav, 2.04); }
      else if (bG > 0.001) { band = bG; bandY = nPisc; }
      else if (bS > 0.001) { band = bS; bandY = Math.max(nEstr, 0); bandG = 1; rect = RECT_NIVEL.casa; }
      else if (bM > 0.001) { band = bM; bandY = nMuroC; bandG = 0; rect = RECT_NIVEL.casa; }
      else if (bL > 0.001 && v.llenado > 0.0005) { band = bL * 0.85; bandY = nAgua; bandG = 2; nivAgua = true; }   // el nivel del agua que sube
      band *= kTilt;
      uLin.uBuild.value = bandY; uLin.uBandA.value = band; uLin.uGrupoA.value = bandG;
      nivMat.uniforms.uAlpha.value = band * 0.95;
      nivelObra.position.set(rect[0], bandY, rect[2]); nivelObra.scale.set(rect[1] - rect[0], 1, rect[3] - rect[2]);

      /* Cámara: el plano de la fase (interpolación monótona entre los de PLANOS) y, al cargar, cenital.
         Encuadre: en horizontal la maqueta va a la derecha del texto; en móvil y tableta vertical, debajo. */
      const desk = W >= 1181 || (W >= 768 && W / H >= 1.1);
      const tab = !desk && W >= 768;
      const p = AQF.stage.p || 0;
      const heroK = sm(0.06, 0.3, p);
      const cam = (desk ? camInterp : camInterpV).map((f) => f(t));
      // Durante el time-lapse de los botones, una cámara aérea fija que ve la parcela entera (la obra crece debajo);
      // se funde con el plano de la fase al empezar y al acabar
      const kAer = lap ? easeIO(sm(0, 0.16, lap.k)) * (1 - easeIO(sm(0.7, 1, lap.k))) : 0;
      // (en vertical, algo más lejos: la parcela de 18 m no cabe a lo ancho con el radio de la horizontal)
      if (kAer > 0) for (let i = 0; i < 8; i++) cam[i] = lerp(cam[i], i === 2 && W / H < 0.9 ? AEREA[2] * 1.2 : AEREA[i], kAer);
      let cx = 0.5, cy = 0.56, fx = 0.6, fy = 0.8;
      // En el inicio, el plano (con sus cotas) empieza a la derecha del texto y no pasa por debajo de él
      if (desk) { const izq = clamp(heroDer + 0.015, 0.36, 0.5); cx = lerp((izq + 0.975) / 2, 0.64, heroK); cy = 0.56 + cam[7]; fx = lerp(0.975 - izq, 0.6, heroK); fy = 0.8; }
      // Móvil y tableta en vertical: al inicio la maqueta se encaja en el hueco entre el texto y los botones de abajo
      const fondoV = tab ? 0.9 : 0.88;
      // En tableta se deja más hueco bajo los datos del inicio para que no los pise la cota de la cubierta
      // (el dibujo ocupa ±0,44 del encuadre: con ±0,39 la parcela rozaba las cifras y las cotas las tachaban)
      const fy0 = clamp((fondoV - heroBajo - (tab ? 0.06 : 0.03)) * 1.2, 0.3, 0.6), cy0 = Math.max(fondoV - fy0 * 0.44, heroBajo + 0.025 + fy0 * 0.44); // en pantallas bajas asoma por abajo en vez de tapar los botones
      if (!desk) {
        // (en el móvil la tarjeta final se va y la casa crece; en tableta se queda fija arriba)
        const fin = tab ? 0 : sm(0, 1, AQF.stage.k3 || 0);
        cx = 0.5; cy = lerp(lerp(cy0, 0.69, heroK), 0.6, fin); fx = lerp(0.98, 1.22, fin); fy = lerp(fy0, 0.5, heroK);
        // Tableta: según sube la tarjeta del final hasta quedarse fija, la casa baja al hueco de debajo (antes
        // crecía hacia arriba y la tarjeta tapaba tres puntos)
        if (tab && tarjFin) {
          const r = tarjFin.getBoundingClientRect(), tope = parseFloat(getComputedStyle(tarjFin).top) || 0;
          const kT = clamp(1 - (r.top - tope) / (H * 0.6), 0, 1), bajo = clamp(r.bottom / H, 0.3, 0.7);
          cy = lerp(cy, (bajo + fondoV) / 2 + 0.01, kT); fy = lerp(fy, (fondoV - bajo) * 1.1, kT);
        }
      }
      if (AQF.stage.estatico) { cx = desk ? 0.66 : 0.5; cy = desk ? 0.56 + cam[7] : cy0; }
      if (fichaId) {
        if (W >= 768) { const libre = Math.max(0.25, (W - Math.min(480, W)) / W); cx = libre / 2; cy = 0.56; fx = libre * 0.9; fy = 0.8; } // ficha: panel lateral de 480 px
        else { cx = 0.5; cy = 0.26; fy = 0.34; } // ficha: hoja inferior al 55 % (styles.css); la maqueta entre la cabecera y la hoja
      }
      const kk = salta ? 1 : Math.min(1, dt * 4);
      vx += (cx - vx) * kk; vy += (cy - vy) * kk;
      uTh += (uThT - uTh) * (salta ? 1 : Math.min(1, dt * 6));
      const retrato = W / H < 0.9;
      // deriva de ±3,5° en 20 s (con algo de elevación) y parallax de ±2° con el ratón; solo en la portada
      const der = rm ? 0 : (1 - sm(0, F.replanteo.t, t)) * kTilt;
      parX += (parXT - parX) * Math.min(1, dt * 2.5); parY += (parYT - parY) * Math.min(1, dt * 2.5);
      const wD = faseDeriva * Math.PI * 2 / 20;
      const sway = der * (3.5 * Math.sin(wD) + parX), swayPh = der * (1.1 * Math.sin(wD + 1.3) + parY);
      const th = lerp(retrato ? 90 : 0, cam[0], kTilt) + sway + uTh;
      const ph = clamp(lerp(88.5, cam[1], kTilt) + uPh * kTilt + swayPh, Math.min(6, cam[1]), 89);   // (arrastrando, nunca por debajo del plano)
      camera.fov = lerp(9, cam[6], kTilt);
      tgt.set(lerp(0.9, cam[3], kTilt), lerp(0, cam[4], kTilt), lerp(0.8, cam[5], kTilt));
      const tanV = Math.tan(deg(camera.fov / 2)), tanH = tanV * camera.aspect;
      // semiejes del dibujo cenital con sus cotas (girado 90° en vertical) y radio del plano de la fase
      // (con el rótulo de los 18,00 m y su margen: antes se salía por la derecha y el HUD pisaba la parcela)
      const ex = retrato ? 10.8 : 15.6, ez = retrato ? 15.2 : 11.3;
      const d0 = Math.max(ez / (tanV * fy), ex / (tanH * fx)), d1 = Math.max(cam[2] / (tanV * fy), cam[2] / (tanH * fx));
      let D = [th, ph, lerp(d0, d1, kTilt), tgt.x, tgt.y, tgt.z, camera.fov];
      const sh = fichaId && SHOTS[fichaId];
      if (sh) {
        // La piscina mira al sol: la elevación del sol y el giro opuesto (el destello cae en el agua)
        const sth = sh.sol ? THREE.MathUtils.radToDeg(Math.atan2(-dirSol.x, -dirSol.z)) + (sh.dth || 0) : sh.th;
        const sph = sh.sol ? clamp(THREE.MathUtils.radToDeg(Math.asin(dirSol.y)) + (sh.dph || 0), 10, 45) : sh.ph;
        const tv = Math.tan(deg(sh.fov / 2)), ds = Math.max(sh.R / (tv * fy), sh.R / (tv * camera.aspect * fx));
        D = [sth, sph, ds, sh.tgt[0], sh.tgt[1], sh.tgt[2], sh.fov];   // el plano exacto (con el diálogo abierto no se arrastra)
      }
      if (fichaId !== fichaCam) {
        fichaCam = fichaId; if (!salta) { camDe = camAct.slice(); camK = 0; }
        // Al abrir la piscina, un anillo de onda sale de su punto cuando la cámara ya casi ha llegado (nada con
        // movimiento reducido ni con el reloj fijo)
        if (fichaId === 'piscina' && !rm && !N.congelado && !salta) lamina.u.uAnillo.value.set(HOT.piscina[0], HOT.piscina[2], reloj.t + 1.1, 1);
      }
      if (camDe) {
        camK = Math.min(1, camK + dt / 1.6);
        const e = easeIO(camK), arco = Math.sin(Math.PI * camK);
        const dTh = ((D[0] - camDe[0]) % 360 + 540) % 360 - 180;
        const salto = Math.min(1, Math.abs(dTh) / 60 + Math.abs(D[1] - camDe[1]) / 40 + Math.abs(Math.log(D[2] / camDe[2])));
        D = [camDe[0] + dTh * e, Math.min(88, lerp(camDe[1], D[1], e) + 14 * arco * salto), Math.exp(lerp(Math.log(camDe[2]), Math.log(D[2]), e)) * (1 + 0.22 * arco * salto),
          lerp(camDe[3], D[3], e), lerp(camDe[4], D[4], e), lerp(camDe[5], D[5], e), lerp(camDe[6], D[6], e)];
        if (camK >= 1) camDe = null;
      }
      // Viaje entre planos de ficha: si la visual de la cámara al objetivo cruzaría la casa (muros, escalera; por
      // encima del corte no cuenta, ahí ya no hay nada), el arco sube lo necesario, como mucho a 62°, y baja al
      // plano exacto al llegar. Suavizado para que el paso de 3° de la búsqueda no se note.
      let phNec = 0;
      if (camDe) {
        let p2 = D[1];
        while (p2 < 62 && cruzaCasa(D[0], p2, D[2], D[3], D[4], D[5], corteY)) p2 += 3;
        phNec = Math.max(0, p2 - D[1]) * Math.min(1, 1.6 * Math.sin(Math.PI * camK));
      }
      phSube += (phNec - phSube) * (salta ? 1 : Math.min(1, dt * 7));
      if (phSube < 0.02) phSube = 0;
      D[1] = Math.min(88, D[1] + phSube);
      for (let i = 0; i < 7; i++) camAct[i] = D[i];
      camera.fov = D[6]; tgt.set(D[3], D[4], D[5]);
      const dist = D[2];
      let phC = D[1];
      for (let i = 0; i < 12; i++) {   // si la cámara cayera dentro de la casa, sube
        const thR = deg(D[0]), phR = deg(phC);
        camera.position.set(Math.sin(thR) * Math.cos(phR), Math.sin(phR), Math.cos(thR) * Math.cos(phR)).multiplyScalar(dist).add(tgt);
        const q = camera.position;
        if ((!(q.x > CASA_CAJA[0] && q.x < CASA_CAJA[1] && q.z > CASA_CAJA[2] && q.z < CASA_CAJA[3] && q.y < CASA_CAJA[4]) && q.y > 0.5) || phC >= 85) break;
        phC = Math.min(85, phC + 4);
      }
      camera.lookAt(tgt);
      camera.setViewOffset(W, H, -(vx - 0.5) * W, -(vy - 0.5) * H, W, H);
      if (VISTA) { camera.position.set(VISTA[0], VISTA[1], VISTA[2]); camera.lookAt(VISTA[3], VISTA[4], VISTA[5]); camera.setViewOffset(W, H, 0, 0, W, H); }
      camera.updateMatrixWorld();
      // La parcela queda limpia; lo lejano, en calima (a más de 300 m: el olivar se ve hasta el fondo). En las
      // fichas de fuera, algo más cerca (≈ 250 m: el campo sigue siendo campo, no un velo gris a 20 m); en las de
      // dentro (baño, pladur: SHOTS.niebla), cerca, porque por la ventana solo debe verse luz
      let kFi = 0, lejos = 250; for (const id in kF) if (kF[id] > kFi) { kFi = kF[id]; lejos = SHOTS[id].niebla || 250; }
      kFi = easeIO(kFi);
      // (con el cielo del final, la niebla empieza a 150 m y se cierra a 900 m: aire limpio de la costa)
      scene.fog.near = dist + lerp(lerp(10, 150, sky), 4, kFi); scene.fog.far = dist + lerp(lerp(320, 900, sky), lejos, kFi);
      colorNiebla(sky);

      // La obra (js/maqueta-obra.js), con la luz de la escena para sus partículas
      const Us = M.U, ls = Math.max(Us.uSolDir.value.y, 0) / Math.PI;
      luzObra.setRGB(Us.uSolCol.value.x * ls + Us.uIrrCielo.value.x / Math.PI, Us.uSolCol.value.y * ls + Us.uIrrCielo.value.y / Math.PI, Us.uSolCol.value.z * ls + Us.uIrrCielo.value.z / Math.PI);
      const ro = obra.actualizar(v, { tiempo: rm ? 7.3 : reloj.t, rm, niveles: { pisc: nPisc, estr: nEstr, muro: nMuroC, agua: nAgua }, luz: luzObra, camara: camera, alto: U.uRes.value.y, res: U.uRes.value });
      lamina.u.uChorro.value.set(ro.caida.x, ro.caida.z, 0.55, 1.5 * v.chorro);
      if (t !== tSombra || iExt !== extSombra || ro.cambio) { tSombra = t; extSombra = iExt; sombrasSucias = true; }

      // Fichas: despieces, tuberías y placa; sus rótulos
      if (FI.actualizar(kF, { placa }) || kFmov) sombrasSucias = true;
      // (con el reloj fijo, ?t=1.6, la intro está quieta aunque no haya acabado: si no, no llegaba nunca el «listo»)
      const introViva = !N.congelado && (kTilt < 1 || plot < 1 || iExt < 1);
      const moviendo = Math.abs(target - tCur) > 0.0004 || introViva || !!lap || Math.abs(uThT - uTh) > 0.01 || kFmov || !!camDe || phSube > 0
        || Math.abs(cx - vx) > 0.001 || Math.abs(cy - vy) > 0.001 || !!drag || (der > 0 && (Math.abs(parXT - parX) > 0.02 || Math.abs(parYT - parY) > 0.02));
      primera = false;
      // (con árboles, el viento: a 30 fps en reposo, como el agua)
      const animado = !rm && !N.congelado && (water.visible || v.gunitaChorro > 0.01 || derivaViva || treeGroups[0].visible || PA.fuera.visible);
      const sen = hotWrap.classList.contains('is-on') && !fichaId && kFi < 0.01
        ? hotWrap.querySelector('.hotspot:hover, .hotspot:focus-visible, .hotspot.is-resalta') : null;
      anotaId = sen && ANOTA[sen.dataset.ficha] ? sen.dataset.ficha : null;
      for (const id in ANOTA) { const A = ANOTA[id]; if (A.lin) { A.lin.visible = id === anotaId; A.mat.uniforms.uAlpha.value = id === anotaId ? 0.95 : 0; } }
      return { moviendo, animado, rm, annA: annA * iGrid, plot: uPlot.uPlot.value, band, bandY, rect, nivAgua };
    }

    // Rótulos HTML y puntos: solo en los fotogramas que se dibujan
    function actualizarDom(est) {
      const { moviendo, rm, annA, plot, band, bandY, rect, nivAgua } = est;
      // Etiquetas de cota: cada una aparece cuando la plumilla termina su cota
      lblWrap.style.opacity = '1';
      for (let i = 0; i < LABELS.length; i++) {
        const L = LABELS[i];
        const a = anotaId && ANOTA[anotaId].lbls.includes(i) ? 1 : annA * sm(L.plot[0], L.plot[1], plot);
        L.el.style.opacity = a.toFixed(3);
        L.el.classList.toggle('is-repaso', i === repLbl);
        if (a <= 0.01) continue;
        tmp.copy(L.pos); tmp.y *= casa.scale.y; tmp.project(camera);
        // La cota no se corta en el borde de la pantalla (en móvil la parcela asoma por los lados)
        if (!L.w) L.w = L.el.offsetWidth;
        const mx = Math.min(L.w / 2 + 4, W / 2), lx = clamp((tmp.x * 0.5 + 0.5) * W, mx, W - mx);
        L.el.style.transform = `translate(${lx.toFixed(1)}px, ${((-tmp.y * 0.5 + 0.5) * H).toFixed(1)}px) translate(-50%, -50%)`;
      }
      if (band > 0.01) {
        tmp.set(rect[1], bandY, rect[3]).project(camera);
        const txt = (nivAgua ? 'Nivel de agua ' : 'Nivel de obra ') + fmtNivel(bandY) + ' m';
        if (nivLbl.textContent !== txt) { nivLbl.textContent = txt; if (txt.length !== nivLbl._n) { nivLbl._n = txt.length; nivLbl._w = nivLbl.offsetWidth; } }
        nivLbl.style.opacity = band.toFixed(3);
        // a la derecha de la esquina del nivel, sin salirse de la pantalla (en móvil la esquina queda al borde)
        // y en vertical, sin meterse bajo los botones de abajo
        const nx = clamp((tmp.x * 0.5 + 0.5) * W + 10, 8, W - (nivLbl._w || 0) - 8);
        const ny = Math.min((-tmp.y * 0.5 + 0.5) * H, W < 768 ? H - 84 : H);
        nivLbl.style.transform = `translate(${nx.toFixed(1)}px, ${ny.toFixed(1)}px) translate(0, -50%)`;
      } else nivLbl.style.opacity = '0';
      // Rótulos de ficha; si dos se pisarían (en móvil, «Termo» y «Agua y desagües»), el de abajo baja lo justo
      juntos.length = 0;
      for (const e of FI.etiquetas) {
        const a = FI.alfaEtiqueta(e, kF);
        if (a <= 0.01) { if (e.vis) { e.el.style.opacity = '0'; e.vis = false; } continue; }
        tmp.copy(e.pos).project(camera);
        e.el.style.opacity = a.toFixed(3); e.vis = true;
        e.x = (tmp.x * 0.5 + 0.5) * W; e.y = (-tmp.y * 0.5 + 0.5) * H;
        if (e.capa !== undefined) { e.el.style.transform = `translate(${e.x.toFixed(1)}px, ${e.y.toFixed(1)}px) translate(8px, -50%)`; continue; }
        if (!e.w) { e.w = e.el.offsetWidth; e.h = e.el.offsetHeight; }
        juntos.push(e);
      }
      juntos.sort((p, q) => p.y - q.y);
      for (let i = 1; i < juntos.length; i++) {
        const q = juntos[i];
        for (let j = 0; j < i; j++) {
          const p = juntos[j], sep = (p.h + q.h) / 2 + 2;
          if (Math.abs(p.x - q.x) < (p.w + q.w) / 2 + 4 && q.y - p.y < sep) q.y = p.y + sep;
        }
      }
      for (const e of juntos) e.el.style.transform = `translate(${e.x.toFixed(1)}px, ${e.y.toFixed(1)}px) translate(-50%, -50%)`;

      // Puntos interactivos (posición + oclusión)
      if (hotWrap.classList.contains('is-on')) {
        frameN++;
        for (const h of hotEls) {
          tmp.copy(h.pos).project(camera);
          h.x = (tmp.x * 0.5 + 0.5) * W; h.y = (-tmp.y * 0.5 + 0.5) * H;
          h.el.style.transform = `translate(${h.x.toFixed(1)}px, ${h.y.toFixed(1)}px)`;
        }
        // Ancho de cada rótulo (ocultos a la vista salvo con el puntero o el foco): se miden una vez, todos visibles
        if (!hotMedido) {
          hotWrap.classList.add('is-medir');
          for (const h of hotEls) { h.tw = h.txt.offsetWidth; h.lado = ''; }
          hotWrap.classList.remove('is-medir');
          hotMedido = true;
        }
        // Caja de la etiqueta en cada posición, y si taparía el punto de otro (en móvil quedan muy juntos)
        const caja = (h, lado) => lado === 'arriba' ? [h.x - h.tw / 2, h.y - 46, h.x + h.tw / 2, h.y - 18]
          : lado === 'abajo' ? [h.x - h.tw / 2, h.y + 18, h.x + h.tw / 2, h.y + 46]
            : lado === 'izq' ? [h.x - 14 - h.tw, h.y - 13, h.x - 14, h.y + 13] : [h.x + 14, h.y - 13, h.x + 14 + h.tw, h.y + 13];
        const tapa = (h, lado) => { const c = caja(h, lado); return hotEls.some((o) => o !== h && o.x > c[0] - 14 && o.x < c[2] + 14 && o.y > c[1] - 14 && o.y < c[3] + 14); };
        const cabe = (h, lado) => { const c = caja(h, lado); return c[0] >= 2 && c[2] <= W - 2 && c[1] >= 70 && c[3] <= H - 4; };
        // En el móvil, un solo rótulo a la vista (css: .is-guia): el del punto visible más cercano al centro de la
        // maqueta, con un margen para que no salte entre dos casi iguales al girarla. Se mide al aparecer.
        const guiaW = W < 768;
        let guia = null;
        if (guiaW) {
          let dMin = Infinity;
          for (const h of hotEls) {
            if (h.behind) continue;
            const d = Math.hypot(h.x - vx * W, h.y - vy * H) - (h.guia ? 28 : 0);
            if (d < dMin) { dMin = d; guia = h; }
          }
        }
        for (const h of hotEls) {
          const g = h === guia;
          if (g !== !!h.guia) { h.guia = g; h.el.classList.toggle('is-guia', g); if (g) { h.tw = h.txt.offsetWidth; h.lado = ''; } }
        }
        // Oclusión por rayos cada 8 fotogramas en movimiento y una vez más al pararse
        const rayos = rm || (moviendo ? frameN % 8 === 0 : rayosPend);
        const velo = AQF.stage.estatico && W >= 768 ? (heroDer + 0.13) * W : 0;   // borde derecho del velo del inicio
        for (const h of hotEls) {
          const { x } = h;
          // Si la etiqueta se saldría de la pantalla (móvil), cambia de lado
          if (h.tw) {
            const sobraDer = W - 6 - (x + 14 + h.tw), sobraIzq = x - 14 - h.tw - 6;
            let izq = h.izq0;
            if (!izq && sobraDer < 0 && sobraIzq > sobraDer) izq = true;
            else if (izq && sobraIzq < 0 && sobraDer > sobraIzq) izq = false;
            // Con movimiento reducido el texto del inicio se queda con su velo claro encima de la maqueta (en
            // .stage__flow, por delante de los puntos): un rótulo a la izquierda que cayera en el velo se aclaraba
            // por debajo de 4,5:1. Entonces va a la derecha.
            if (izq && velo > 0 && x - 14 - h.tw < velo && sobraDer > 0) izq = false;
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
    // Texturas CC0 de los materiales (512 px, ≈ 1,1 MB) y atlas del paisaje: se piden al acabar la intro del
    // plano (s ≥ 4,1), o antes si se baja a la obra, se abre una ficha o no hay intro (?t=, movimiento reducido,
    // recarga a media página). Así su decodificación y subida a la GPU (tareas de 150 ms) no dan tirones a la
    // plumilla, y en el plano todavía no hacen falta.
    let texturasPedidas = false;
    function pedirTexturas() {
      if (texturasPedidas) return;
      texturasPedidas = true;
      Promise.all([
        MAT.cargarTexturas(M, renderer, { movil }).catch((e) => { if (N.depurar) console.info('Maqueta 3D: materiales sin texturas', e); }),
        PA.cargar().catch((e) => { if (N.depurar) console.info('Maqueta 3D: paisaje sin texturas', e); })
      ]).then(() => { texturasListas = true; claveReflejo = ''; sombrasSucias = true; pedir(); });
    }
    let nombreCielo = 'procedural';
    let mostrado = false;   // hasta mostrar el lienzo no se dibuja (ni corre el reloj de la intro)
    function pedir() {
      necesita = true;
      if (!raf && !perdido && visible && mostrado) {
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
          sun.shadow.mapSize.set(tamSombra, tamSombra); ajustarPenumbra();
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
    // Portada viva: el ratón inclina un poco la maqueta; cualquier gesto la mantiene despierta 30 s
    addEventListener('pointermove', (e) => {
      ultimoGesto = performance.now();
      if (e.pointerType !== 'mouse') return;
      parXT = (e.clientX / Math.max(1, innerWidth) - 0.5) * 4; parYT = (e.clientY / Math.max(1, innerHeight) - 0.5) * 2.4;
      if (tCur < F.replanteo.t) pedir();
    }, { passive: true });
    for (const ev of ['scroll', 'keydown', 'touchstart', 'wheel']) addEventListener(ev, () => { ultimoGesto = performance.now(); }, { passive: true });
    document.addEventListener('aqf:girar', (e) => { uThT = clamp(uThT + (e.detail || 1) * 25, -75, 75); pedir(); });
    document.addEventListener('aqf:ficha', (e) => {
      fichaId = e.detail && e.detail.id ? e.detail.id : null;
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
      // en el mismo render target: el de antes se perdió con el contexto, y liberarlo solo daba ~40 avisos
      // INVALID_OPERATION (sus objetos eran del contexto perdido)
      if (datosEntorno) { envActual = pmremDe(datosEntorno, envActual); scene.environment = envActual.texture; }
      // El mapa de sombras también era del contexto perdido. three rehace su WebGLShadowMap con el tipo por
      // defecto y, al ver el nuestro (BasicShadowMap de las PCSS), «cambia de tipo» y libera el mapa viejo:
      // eran los 3 avisos «INVALID_OPERATION: delete» que quedaban. Se suelta sin liberarlo y three hace otro.
      sun.shadow.map = null;
      sombrasSucias = true;
      stage.classList.remove('no-webgl');
      stage.classList.add('is-3d');
      resize();
    });

    /* ───────── Arranque ─────────
       El cielo HDR se pide tras crear el posproceso (el plano no lo necesita). Antes del primer fotograma se crea el
       posproceso y se compilan todos los programas (también lo que aparece más tarde: agua, árboles,
       terreno, vidrio) para su destino real, en paralelo si hay KHR_parallel_shader_compile: así no se
       compila nada dos veces ni hay tirones al bajar. Mientras, se ve el póster: el alzado dibujado sobre la
       rejilla de .stage__bg, que se funde al enseñar el lienzo. */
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
    // (el cielo, después del posproceso: con red lenta le quitaba ancho de banda a postprocessing y N8AO, que sí
    // retienen el primer fotograma; el plano del inicio no lo necesita)
    const pCielo = N.cargarCielo(renderer, hora.id, { resolucion: nivel >= 3 ? '1k' : '512', fondo: nivel >= 3 && !movil ? '4k' : '2k', entorno: false });
    pCielo.catch(() => {});
    {
      const paralelo = renderer.extensions.has('KHR_parallel_shader_compile');
      const ocultos = [];
      scene.traverse((o) => { if (!o.visible) { ocultos.push(o); o.visible = true; } });
      renderer.setRenderTarget(post ? post.composer.inputBuffer : null);   // la escena va al búfer lineal del composer
      const p1 = paralelo ? renderer.compileAsync(scene, camera) : (renderer.compile(scene, camera), null);
      renderer.setRenderTarget(null);
      ocultos.forEach((o) => { o.visible = false; });
      const p2 = paralelo ? renderer.compileAsync(capa, camera) : (renderer.compile(capa, camera), null);
      await Promise.all([p1, p2].filter(Boolean).map((p) => p.catch(() => {})));
    }
    // Calentamiento: un fotograma con todo visible (el lienzo aún no se ve) compila también lo que compile() no
    // ve: los programas de profundidad de las sombras de cada objeto, las variantes del proxy de las líneas y el
    // reflejo. Sin él, la primera pasada por la obra daba tirones de 35-70 ms al aparecer cada material nuevo
    // (medido con la GPU real; en una segunda carga, con los programas ya en la caché del navegador, no había).
    {
      const ocultos = [];
      scene.traverse((o) => { if (!o.visible) { ocultos.push(o); o.visible = true; } });
      sombrasSucias = true;
      try { dibujar(); } catch (e) { if (N.depurar) console.info('Maqueta 3D: calentamiento', e); }
      ocultos.forEach((o) => { o.visible = false; });
      sombrasSucias = true; claveReflejo = '';
    }
    // El reloj de la intro empieza al mostrar el lienzo (antes la plumilla arrancaba ya en s ≈ 0,5, con el
    // dt acumulado mientras se compilaba, y el primer fotograma visible traía el plano a medio trazar)
    if (!reloj.congelado) reloj.t = 0;
    reloj._prev = null;
    resize();
    actualizar();
    dibujar();
    stage.classList.add('is-3d');
    mostrado = true;
    pedir();

    // Cielo HDR (IBL, sol medido y fondo). Si falla, se quedan el entorno y el cielo de respaldo.
    pCielo.then((cielo) => {
      const sol = cielo.sol;
      const rotY = Math.atan2(sol.direccion.z, sol.direccion.x) - deg(hora.azimut);   // el sol queda en hora.azimut
      const dir = sol.direccion.clone().applyAxisAngle(new V3(0, 1, 0), rotY);
      const intens = sol.difuso ? hora.solVelado : Math.max(sol.intensidad, 3) * factorSol;
      sun.color.copy(sol.color); sun.intensity = intens;
      orientarLuz(dir);
      solBase.dir.copy(dir); solBase.color.copy(sol.color); solBase.intens = intens; claveSol = ''; arcoAz = null;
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
        THREE, renderer, scene, capa, camera, cal, sun, gob, M, lamina, corte, reflejo, obra, paisaje: PA, LT, vT, FASES, get post() { return post; },
        info: () => ({ llamadas: renderer.info.render.calls, triangulos: renderer.info.render.triangles,
          programas: renderer.info.programs ? renderer.info.programs.length : 0, ...renderer.info.memory, dpr: dprActual, nivel })
      };
    }
  }
})();
