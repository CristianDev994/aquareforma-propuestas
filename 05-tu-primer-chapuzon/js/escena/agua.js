/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · agua.js
   Lámina de agua, desbordante y canal, cascada, halo de noche y flotador (su caída y el instante del chapuzón).
   ========================================================================== */
import * as THREE from 'three';
import { aleatorio } from './base.js';
import { apoyoAro } from './olas.js';

export function crearAgua(S) {
  const { RBG, U, crearMatCaida, doc, mat, matAgua, scene } = S;
  Object.assign(S, { lanzarFlotador, actualizarFlotador, fijarChapuzon, puntoChapuzon });
  /* Lámina de agua */
  var geoPlano = new THREE.PlaneGeometry(1, 1); geoPlano.rotateX(-Math.PI / 2);
  /* Opaca (optica.js lo calcula todo) y la primera de los opacos: tapa el vaso de debajo, que así no se
     pinta. Va en la capa 1 (fuera del reflejo plano). N8AO no la oscurece y, si la vuelve a pintar en sus
     búferes de transparencias, sale por el camino corto. */
  // Solo la lámina del vaso necesita vértices para levantar las crestas. El canal y el halo
  // siguen siendo dos triángulos. La malla forma la silueta y el sombreador añade los rizos finos.
  const nx = S.nivel >= 3 && !S.calidad.movil ? 144 : S.nivel >= 2 ? 80 : 40;
  const geoAgua = new THREE.PlaneGeometry(1, 1, nx, nx / 2).rotateX(-Math.PI / 2);
  var agua = new THREE.Mesh(geoAgua, matAgua);
  agua.renderOrder = -1;
  agua.layers.set(1);
  agua.userData.cannotReceiveAO = true;
  agua.onBeforeRender = function (r) {
    var rt = r.getRenderTarget(), n8 = S.post && S.post.n8ao;
    matAgua.uniforms.uSoloAlfa.value = n8 && rt && (rt === n8.transparencyRenderTargetDWFalse || rt === n8.transparencyRenderTargetDWTrue) ? 1 : 0;
    var luz = S.luz, sm = luz && luz.shadow && luz.shadow.map;
    matAgua.uniforms.uSombra.value = sm ? sm.depthTexture : null;
    matAgua.uniforms.uSombraP.value.set(luz.shadow.mapSize.x, luz.shadow.bias, luz.shadow.radius, sm && sm.depthTexture ? 1 : 0);
  };
  matAgua.uniforms.uSombraMat.value = S.luz.shadow.matrix;
  scene.add(agua);

  /* Desbordante: lámina que cae + canal */
  var matDesborde = crearMatCaida();
  // La lámina gira al salir del borde y se separa del muro antes de llegar al canal.
  var desborde = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, nx, 16), matDesborde);
  desborde.renderOrder = 3;
  desborde.layers.set(1);
  scene.add(desborde);
  // canal de recogida de piedra, como la coronación (ronda 3: de revoco blanco se leía como una jardinera)
  var canal = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.coronacion);
  canal.receiveShadow = true; canal.castShadow = true; scene.add(canal);
  // ronda 5: el canal se apoya en un zócalo de muro que baja hasta la ladera (antes volaba pegado a la cara del
  // muro, a media altura y sin nada debajo); la misma cal del muro, con su humedad al pie (mat.muro)
  var zocaloCanal = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.muro);
  zocaloCanal.receiveShadow = true; zocaloCanal.castShadow = true; scene.add(zocaloCanal);
  var aguaCanal = new THREE.Mesh(geoPlano, mat.aguaCanal);
  aguaCanal.layers.set(1);
  scene.add(aguaCanal);

  /* Cascada: muro chapado en la piedra de la coronación con su albardilla (antes, una caja gris de revoco),
     caño de acero y lámina curva de 1,5 m */
  var grupoCascada = new THREE.Group(); scene.add(grupoCascada);
  var muroCascada = new THREE.Mesh(RBG ? new RBG(0.38, 1.15, 2.3, 3, 0.05) : new THREE.BoxGeometry(0.38, 1.15, 2.3), mat.coronacion);
  muroCascada.castShadow = true; muroCascada.receiveShadow = true;
  muroCascada.position.set(0.19, 0.575, 0);
  var albCascada = new THREE.Mesh(RBG ? new RBG(0.5, 0.06, 2.42, 2, 0.012) : new THREE.BoxGeometry(0.5, 0.06, 2.42), mat.coronacion);
  albCascada.castShadow = true; albCascada.receiveShadow = true;
  albCascada.position.set(0.19, 1.18, 0);
  var cano = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 1.6), mat.acero);
  cano.position.set(-0.2, 0.96, 0);
  var matCascada = crearMatCaida(true); matCascada.uniforms.uVel.value = 4.2; matCascada.uniforms.uAncho.value = 1.5; matCascada.uniforms.uAlto.value = 1.25;
  var geoCascada = (function () {
    var segs = 24, hilos = S.nivel >= 2 ? 48 : 24, pos = [], uv = [], idx = [];
    for (var s = 0; s <= segs; s++) {
      var t = s / segs;
      for (var i = 0; i <= hilos; i++) {
        var w = i / hilos;
        // El chorro sale horizontal del labio y la tensión superficial recoge los cantos.
        pos.push(-0.42 - 0.5 * t, 0.95 - 1.12 * t * t, (w - 0.5) * (1.5 - 0.12 * t * t));
        uv.push(w, 1 - t);
        if (s < segs && i < hilos) {
          var a = s * (hilos + 1) + i, b = a + hilos + 1;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  })();
  var laminaCascada = new THREE.Mesh(geoCascada, matCascada);
  laminaCascada.renderOrder = 3;
  grupoCascada.add(muroCascada, albCascada, cano, laminaCascada);

  // Salpicadura al pie de las láminas. Ambas comparten las semillas de los lanzamientos
  // balísticos. Cada grupo se dibuja solo si está activa esa forma de piscina.
  const azar = aleatorio(231), nGotas = [0, 100, 210, 390][Math.min(3, S.nivel)];
  const semillas = new Float32Array(3 * nGotas * 3);
  for (let i = 0; i < semillas.length; i++) semillas[i] = azar();
  const gotas = new THREE.BufferAttribute(semillas, 3);
  const shaderRocio = {
    vertexShader: /* glsl */`
      uniform float uTime, uOpac, uAltoPx, uChorro; uniform vec4 uProf;
      varying float vAlfa;
      void main() {
        float vy = 0.45 + 1.21 * position.x * position.x;
        #ifdef CANAL
          vy *= 0.76 + 0.21 * uChorro;
        #endif
        float vida = 2.0 * vy / 9.81;
        float edad = fract(uTime / vida + position.y);
        float t = edad * vida;
        float rumbo = position.y * 6.2831853;
        #ifdef CANAL
          vec4 w = modelMatrix * vec4(position.z - 0.5, -0.5, 0.12 + 0.08 * uChorro, 1.0);
          w.y -= 0.01;
          w.xz += t * vec2(0.39 * cos(rumbo), 0.38 + 0.55 * sin(rumbo));
        #else
          vec3 p = vec3(-0.91, 0.0, 1.37 * (position.z - 0.5));
          p.xz += t * vec2(cos(rumbo) * 0.78 - 0.26, sin(rumbo) * 0.55);
          vec4 w = modelMatrix * vec4(p, 1.0);
          w.y = uProf.w;
        #endif
        w.y += t * (vy - 4.905 * t);
        vec4 clip = projectionMatrix * viewMatrix * w;
        float diam = (0.002 + 0.007 * position.y) * uAltoPx * projectionMatrix[1][1] / max(0.01, clip.w * 2.0);
        vAlfa = uOpac * min(1.0, diam) * (1.0 - smoothstep(0.7, 1.0, edad));
        gl_PointSize = clamp(diam, 1.0, 7.0);
        gl_Position = clip;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSol, uSolCol, uLedCol; uniform float uLed;
      varying float vAlfa;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        vec3 luz = uSolCol * (0.33 + 0.58 * max(uSol.y, 0.0)) + uLedCol * uLed * 0.65;
        gl_FragColor = vec4(luz, vAlfa * (1.0 - smoothstep(0.18, 0.5, r)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  };
  function anadirRocio(grupo, lamina, enCanal) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', gotas);
    geo.setDrawRange(0, enCanal ? gotas.count : nGotas);
    const mat = new THREE.ShaderMaterial({
      ...shaderRocio, defines: enCanal ? { CANAL: 1 } : {},
      name: enCanal ? 'rocioCanal' : 'rocioCascada', transparent: true, depthWrite: false,
      uniforms: { uTime: U.uTime, uOpac: lamina.uniforms.uOpac, uProf: matAgua.uniforms.uProf,
        uChorro: lamina.uniforms.uChorro, uSol: U.uSol, uSolCol: U.uSolCol, uLedCol: U.uLedCol,
        uLed: U.uLed, uAltoPx: { value: 900 } }
    });
    const rocio = new THREE.Points(geo, mat);
    rocio.frustumCulled = false; rocio.layers.set(1); rocio.renderOrder = 4;
    rocio.onBeforeRender = (r) => { mat.uniforms.uAltoPx.value = r.domElement.height; };
    grupo.add(rocio);
  }
  anadirRocio(grupoCascada, matCascada, false);
  anadirRocio(desborde, matDesborde, true);

  /* Modo noche: halo de luz sobre el agua y el pavimento (un «bloom» barato) */
  var matHalo = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uLedCol: U.uLedCol, uFuerza: { value: 0 }, uTam: { value: new THREE.Vector2(8, 4) }, uCentro: { value: new THREE.Vector2(0, 0) } },
    vertexShader: 'uniform vec2 uCentro; varying vec2 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz - uCentro; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: [
      'uniform vec3 uLedCol; uniform float uFuerza; uniform vec2 uTam; varying vec2 vP;',
      'void main(){ vec2 q = abs(vP) - uTam * 0.5; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);',
      // dentro del vaso casi nada (la luz del agua ya sale de los focos, con su caída: antes un velo cian
      // uniforme); fuera, el resplandor que el agua encendida echa sobre la coronación y el pavimento
      '  float a = d < 0.0 ? 0.05 + 0.5 * exp(d * 4.0) : 0.7 * exp(-d * 0.9) + 0.3 * exp(-d * 3.5);',
      '  gl_FragColor = vec4(uLedCol * a * uFuerza, 1.0);',
      '  #include <tonemapping_fragment>',
      '  #include <colorspace_fragment>',
      '}'
    ].join('\n')
  });
  var halo = new THREE.Mesh(geoPlano, matHalo);
  halo.renderOrder = 5; halo.frustumCulled = false; halo.visible = false; halo.layers.set(1);
  scene.add(halo);

  /* ------------------------------------------------- chapuzón del flotador */
  // Todo cuelga del instante del impacto (caidaFlot.t0, reloj de la escena): la caída es una parábola que
  // acaba en t0, la corona y las gotas (chapuzon.js) y la espuma (optica.js) leen uChap.w = t0, y el
  // flotador se aplasta y rebota con un muelle amortiguado. Con el reloj congelado o movimiento reducido,
  // bucle.js fija t0 = t − «hace» y sale el mismo fotograma siempre.
  var CAIDA = 0.75;   // s desde 2,8 m sobre la lámina (chapuzón de la obra, con la cámara a ras de agua)
  // Portada: lanzado desde la terraza, entra en el cuadro por el lado de la cámara (fuera del póster) y describe
  // una parábola de 1,15 s desde 1,6 m; mientras espera el lanzamiento no se ve (el póster sale sin él)
  var VUELO = 1.15, ALTO_LANZ = 1.6;
  // altura del centro del flotador cuando su cara de abajo toca la lámina (radio del tubo, 12 cm): el instante t0
  var CONTACTO = 0.12;
  var REPOSO = 0.076; // centro del tubo sobre la lámina tras recuperar el aire y la forma
  var caidaFlot = { activa: false, t0: -100, avisado: true, x: 0, z: 0, dur: CAIDA, lateral: false, ox: 0, oz: 0, esperando: false, vertical: false, vuelo: VUELO, alto: ALTO_LANZ };
  /* Vertical (ronda 6): en el cuadro estrecho del teléfono, todo lo que vuela por encima de la lámina sale detrás
     del texto, y el flotador lanzado desde la derecha cruzaba, enorme y velado, por detrás del titular y de la
     entradilla. Ahí entra por la izquierda, bajo y corto, por la franja libre de debajo del texto, y cae a la misma
     hora (con la grúa en su punto bajo): dur, los segundos de vuelo (antes no se ve); lado y fondo, de dónde sale
     (a la izquierda y hacia la cámara, en fracciones de la distancia de la cámara al punto de caída: sobre el agua,
     fuera del cuadro); alto, sobre la altura del contacto. Elegido con la cámara de la grúa grabada fotograma a
     fotograma a 390 × 844, 768 × 1024 y 390 × 745 con 664 visibles (iPhone con Safari: ahí la franja mide 89 px y el
     aro, en lo más alto, pasa un poco por detrás del pie de la tarjeta) */
  var LANZ_V = { dur: 0.55, lado: 0.25, fondo: -0.2, alto: 0 };
  S.LANZ_V = LANZ_V;   // (para ajustarlo con ?debug)
  var vLanz = new THREE.Vector3();
  var normalAro = new THREE.Vector3();
  var apoyo = new THREE.Vector3();
  var ondaIdx = 0;
  // ronda 5: en «A ras de agua» el flotador se aparta hacia la pared del lado de la casa y hacia el fondo del plano
  // (evita, de 0 a 1, sin saltos): con la piscina pequeña tapaba una cuarta parte del encuadre
  var evita = 0;
  /* Deriva del flotador en el instante t (x y z en v). Ronda 6: en vertical, el plano de la portada es estrecho
     (unos 24° de campo horizontal a 390 × 844) y el centro de la deriva caía en su borde derecho, a 1,3 m del eje a
     6,6 m: se veía al llegar (en un extremo de su vaivén) y a los pocos segundos salía del cuadro, más de un minuto.
     En vertical (ret, de 0 a 1, sin saltos al girar el teléfono), su sitio se fija en el cuadro de la portada
     (FLOT_V: x e y en coordenadas de pantalla, de −1 a 1, en el cuadro de 390 × 844; en uno más ancho, el mismo
     punto del vaso: camara.js, planoPortadaM. y, por debajo del punto mirado; el plano sube o baja para que el aro
     quepa entero en la franja libre bajo el texto o quede entero tapado por la barra: camara.js, syPortadaM) y la
     deriva es un vaivén pequeño alrededor (ax y ay). En el configurador se ve el vaso entero y vale igual. En
     «A ras de agua» manda evita. */
  var FLOT_V = { x: 0.44, y: -0.33, ax: 0.14, ay: 0.05 };
  S.FLOT_V = FLOT_V;   // (para ajustarlo con ?debug)
  var ret = -1, plano = {};
  function deriva(t, v) {
    var m = S.marco, f = S.flotFrac ?? 0.5;
    var ax = Math.max(m.L / 2 - 1.6, 0.3) * 0.5, az = Math.max(m.W / 2 - 0.8, 0.2) * 0.45;
    var dX = Math.sin(t * 0.07) * ax, dZ = Math.sin(t * 0.053 + 1.3) * az;
    var x = m.x0 + m.L * f + dX, z = m.cz - m.W * 0.08 + dZ;
    // (antes del primer fotograma de actualizarFlotador, ret aún no tiene valor: el de la proporción de ahora)
    var r = ret < 0 ? (S.camera.aspect < 1 ? 1 : 0) : ret;
    if (r > 0.001) {
      var p = S.planoPortadaM(plano);
      var hx = p.tx - p.cx, hz = p.tz - p.cz, hd = Math.hypot(hx, hz) || 1;
      var fx = hx / hd, fz = hz / hd;   // hacia delante, en horizontal; a la derecha, (−fz, fx)
      var el = Math.atan2(p.cy - p.ty, hd), ce = Math.cos(el), se = Math.sin(el), dy = m.nivelAgua - p.cy;
      var tanV = Math.tan(p.fov * Math.PI / 360), tanH = tanV * p.ancho;
      // el vaivén de la deriva visto desde la cámara: de lado (+ a la derecha) y de fondo (+ lejos), de −1 a 1
      var lado = (fx * dZ - fz * dX) / (ax * Math.abs(fz) + az * Math.abs(fx) || 1);
      var fondo = (fx * dX + fz * dZ) / (ax * Math.abs(fx) + az * Math.abs(fz) || 1);
      var nx = FLOT_V.x + FLOT_V.ax * lado, ny = p.sy + FLOT_V.y + FLOT_V.ay * fondo;
      // la distancia (en horizontal) a la que la lámina sale a esa altura de la pantalla, y el lado a ese ancho
      var k = (ny - p.sy) * tanV, prof = dy * (ce + k * se) / (k * ce - se);
      if (prof > 0.5) {
        var lat = (nx - p.sx) * tanH * (prof * ce - dy * se);
        var x2 = Math.min(Math.max(p.cx + fx * prof - fz * lat, m.x0 + 0.75), m.x1 - 0.75);
        var z2 = Math.min(Math.max(p.cz + fz * prof + fx * lat, m.z0 + 0.75), m.z1 - 0.75);
        x += (x2 - x) * r; z += (z2 - z) * r;
      }
    }
    // «A ras de agua»: hacia la pared del lado de la casa y hacia el fondo del plano, con poco vaivén
    v.x = x + (m.x0 + m.L * 0.3 + dX * 0.3 - x) * evita;
    v.z = z + (m.cz - m.W / 2 + 0.72 - z) * evita;
    return v;
  }
  var vD = { x: 0, z: 0 };
  // olas que deja el impacto (simulación) y anillos analíticos (sin simulación)
  function salpicar(x, z, fuerza, t) {
    var o = matAgua.uniforms.uOndas.value[ondaIdx++ % 3];
    o.set(x, z, t, fuerza);
    if (S.olas) S.olas.impactoAro(x, z, fuerza);
  }
  function lanzarFlotador(lateral) {
    var t = U.uTime.value;
    caidaFlot.activa = true; caidaFlot.avisado = false; caidaFlot.esperando = false;
    caidaFlot.lateral = !!lateral; caidaFlot.dur = lateral ? VUELO : CAIDA;
    caidaFlot.t0 = t + caidaFlot.dur;
    caidaFlot.vertical = !!lateral && S.camera.aspect < 1;
    caidaFlot.vuelo = caidaFlot.vertical ? Math.min(LANZ_V.dur, VUELO) : VUELO;
    caidaFlot.alto = caidaFlot.vertical ? LANZ_V.alto : ALTO_LANZ;
    // (en vertical, la salida se calcula al empezar el vuelo, con la cámara de entonces: actualizarFlotador)
    if (lateral && !caidaFlot.vertical) origenLanz(); else caidaFlot.ox = NaN;
  }
  // de dónde sale el flotador lanzado, respecto al punto de caída
  function origenLanz() {
    deriva(caidaFlot.t0, vD);
    var cam = S.camera.position;
    vLanz.set(vD.x - cam.x, 0, vD.z - cam.z);
    var d = vLanz.length() || 1; vLanz.multiplyScalar(1 / d);
    if (caidaFlot.vertical) {
      // a la izquierda de la cámara, (vz, −vx), y hacia ella
      caidaFlot.ox = (vLanz.z * LANZ_V.lado + vLanz.x * LANZ_V.fondo) * d;
      caidaFlot.oz = (-vLanz.x * LANZ_V.lado + vLanz.z * LANZ_V.fondo) * d;
    } else {
      // a la derecha de la cámara, a media distancia de ella al punto de caída (fuera del encuadre)
      caidaFlot.ox = -vLanz.z * d * 0.5 - vLanz.x * d * 0.08;
      caidaFlot.oz = vLanz.x * d * 0.5 - vLanz.z * d * 0.08;
    }
  }
  // chapuzón ya ocurrido hace «hace» segundos (o ninguno con hace ≤ 0): estado fijo para capturas y RM
  function fijarChapuzon(t, hace) {
    caidaFlot.activa = false; caidaFlot.avisado = true;
    caidaFlot.lateral = false; caidaFlot.rebote = true;
    caidaFlot.t0 = hace > 0 ? t - hace : -100;
  }
  function actualizarFlotador(dt, t, visible) {
    var evitaObj = S.enConfig && !caidaFlot.activa ? (S.vistaAguaK || 0) : 0;
    evita = S.RM || S.reloj.congelado ? evitaObj : evita + (evitaObj - evita) * (1 - Math.exp(-Math.min(dt, 0.1) * 1.4));
    // en vertical, el sitio en el cuadro de la portada (deriva); al girar el teléfono, nada (con la pantalla en
    // reposo) o va hacia el nuevo en unos segundos
    var retObj = S.camera.aspect < 1 ? 1 : 0;
    ret = ret < 0 || S.RM || S.reloj.congelado ? retObj : ret + (retObj - ret) * (1 - Math.exp(-Math.min(dt, 0.1) * 0.8));
    // (vertical: hasta que empieza su vuelo corto, el flotador no está)
    if (caidaFlot.activa && caidaFlot.lateral && t - caidaFlot.t0 < -caidaFlot.vuelo) visible = false;
    S.flotador.visible = visible;
    var uc = matAgua.uniforms.uChap.value;
    if (!visible) {
      matAgua.uniforms.uFlotP.value.w = 0;
      matAgua.uniforms.uFlot.value.z = 0;
      uc.w = -100;
      return;
    }
    var nivel = S.marco.nivelAgua;
    var tau = t - caidaFlot.t0;
    deriva(t, vD);
    var bx = vD.x, bz = vD.z;
    deriva(caidaFlot.t0, vD);
    var cx = vD.x, cz = vD.z;
    if (caidaFlot.activa && tau >= 0) {
      caidaFlot.activa = false;
      if (!caidaFlot.avisado) { caidaFlot.avisado = true; caidaFlot.rebote = false; salpicar(cx, cz, 1, caidaFlot.t0); doc.dispatchEvent(new Event('aqf:chapuzon')); }
    }
    // segundo chapuzón, pequeño: el flotador vuelve a hundirse tras el primer rebote (chapuzon.js, REBOTE)
    if (caidaFlot.avisado && caidaFlot.rebote === false && tau >= 0.68) { caidaFlot.rebote = true; if (tau < 1) salpicar(cx, cz, 0.3, caidaFlot.t0 + 0.68); }
    var y, sy = 1, sxz = 1, inc = 0, giro = 0, balanceo = 1;
    var inclinacion = caidaFlot.lateral ? 0.035 : 0;
    if (caidaFlot.activa && caidaFlot.lateral) {
      // lanzado: avance horizontal uniforme y parábola que toca la lámina en t0, girando como un disco
      if (caidaFlot.ox !== caidaFlot.ox) origenLanz();   // (NaN: el vuelo vertical empieza ahora)
      var V = caidaFlot.vuelo, A = caidaFlot.alto;
      var u = 1 + tau / V, sV = tau + V, vy = (4.905 * V * V - A) / V;
      y = nivel + CONTACTO + A + vy * sV - 4.905 * sV * sV;
      bx = cx + caidaFlot.ox * (1 - u); bz = cz + caidaFlot.oz * (1 - u);
      inc = 0.32 * (1 - u) + inclinacion; giro = 7 * tau - 0.875; balanceo = 0;
    } else if (caidaFlot.activa) {
      // En caída libre conserva el volumen y la forma. Empieza a comprimirse al tocar la lámina.
      var s0 = tau + CAIDA;
      y = nivel + CONTACTO + 4.905 * (CAIDA * CAIDA - s0 * s0);
      bx = cx; bz = cz; inc = 0.18 * tau; balanceo = 0;
    } else {
      // El apoyo se recupera con derivada cero para no sumar velocidad
      // vertical a la de la parábola justo en el impacto.
      var recuperacion = 4.3 * Math.max(0, tau);
      balanceo = 1 - (1 + recuperacion) * Math.exp(-recuperacion);
      y = nivel + REPOSO;
      if (tau >= 0 && tau < 4) {
        // La velocidad de entrada prolonga la parábola. El empuje frena y hace oscilar el aro.
        // Una vez hundido, recupera su sección antes de volver a tocar el agua a los 0,68 s.
        var lateral = caidaFlot.lateral;
        var entrada = lateral ? 4.905 * caidaFlot.vuelo + caidaFlot.alto / caidaFlot.vuelo : 9.81 * CAIDA;
        var energia = Math.sqrt(entrada / (9.81 * CAIDA));
        var amort = Math.exp(-2.4 * tau), rebote = 0.15 * energia;
        var prof = CONTACTO - REPOSO;
        y += prof * Math.exp(-(entrada - rebote * 9.2) * tau / prof) - rebote * amort * Math.sin(9.2 * tau);
        sy -= 0.19 * energia * Math.exp(-9 * tau) * Math.sin(22 * tau);
        sxz = 1 / Math.sqrt(sy);
        inc = amort * (inclinacion * Math.cos(10 * tau) + (lateral ? -0.095 : 0.072) * Math.sin(10 * tau));
        var k = THREE.MathUtils.smoothstep(tau, 0, 1.2);
        bx = cx + (bx - cx) * k; bz = cz + (bz - cz) * k;
        if (lateral && Number.isFinite(caidaFlot.ox)) {
          // Conserva la dirección del lanzamiento y la velocidad angular al entrar. La resistencia
          // del agua frena el deslizamiento en unos centímetros y el giro, de forma progresiva.
          var arrastre = -0.032 * (1 - Math.exp(-tau / 0.032)) * Math.exp(-1.6 * tau) / caidaFlot.vuelo;
          bx += caidaFlot.ox * arrastre; bz += caidaFlot.oz * arrastre;
          giro = -0.875 * Math.exp(-8 * tau);
        }
      }
    }
    apoyoAro(apoyo, bx, bz, t, U.uDetalle.value);
    y += (apoyo.y + 0.003 * Math.sin(t * 1.31)) * balanceo;
    S.flotador.position.set(bx, y, bz);
    S.flotador.scale.set(sxz, sy, sxz);
    // Giro libre alrededor del eje local. El cabeceo sigue al agua, independientemente del giro.
    S.flotador.rotation.set(
      (0.014 * Math.sin(t * 0.87) - apoyo.z) * balanceo + inc,
      0.055 * t + 0.21 * Math.sin(0.47 * t) + giro,
      (0.012 * Math.cos(t * 1.04) + apoyo.x) * balanceo - inc * 0.6, 'ZXY'
    );
    normalAro.set(0, 1, 0).applyQuaternion(S.flotador.quaternion);
    matAgua.uniforms.uAroX.value.set(1, 0, 0).applyQuaternion(S.flotador.quaternion);
    matAgua.uniforms.uAro.value.set(normalAro.x, normalAro.y, normalAro.z, sxz);
    matAgua.uniforms.uFlot.value.set(bx, bz, caidaFlot.activa ? 0 : 1);
    matAgua.uniforms.uFlotP.value.set(bx, y, bz, 1);
    uc.set(cx, nivel, cz, caidaFlot.t0);
  }
  /* Punto donde cae (o cayó) el flotador: lo mira la cámara a ras de agua */
  function puntoChapuzon(t, v) {
    var t0 = caidaFlot.t0 > -50 ? caidaFlot.t0 : t;
    deriva(t0, vD);
    return v.set(vD.x, S.marco.nivelAgua, vD.z);
  }
  Object.assign(S, { agua, matDesborde, desborde, canal, zocaloCanal, aguaCanal, grupoCascada, matCascada, matHalo, halo, caidaFlot });
}
