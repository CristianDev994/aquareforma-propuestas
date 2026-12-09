/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · agua.js
   Lámina de agua, desbordante y canal, cascada, halo de noche y flotador (su caída y el instante del chapuzón).
   ========================================================================== */
import * as THREE from 'three';

export function crearAgua(S) {
  const { RBG, U, crearMatCaida, doc, mat, matAgua, scene } = S;
  Object.assign(S, { lanzarFlotador, actualizarFlotador, fijarChapuzon, puntoChapuzon });
  /* Lámina de agua */
  var geoPlano = new THREE.PlaneGeometry(1, 1); geoPlano.rotateX(-Math.PI / 2);
  /* Opaca (optica.js lo calcula todo) y la primera de los opacos: tapa el vaso de debajo, que así no se
     pinta. Va en la capa 1 (fuera del reflejo plano). N8AO no la oscurece y, si la vuelve a pintar en sus
     búferes de transparencias, sale por el camino corto. */
  var agua = new THREE.Mesh(geoPlano, matAgua);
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
  var desborde = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), matDesborde);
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
  var matCascada = crearMatCaida(); matCascada.uniforms.uVel.value = 4.2; matCascada.uniforms.uAncho.value = 1.5; matCascada.uniforms.uAlto.value = 1.25;
  var geoCascada = (function () {
    var segs = 14, pos = [], uv = [], idx = [];
    for (var s = 0; s <= segs; s++) {
      var t = s / segs;
      for (var w = 0; w <= 1; w++) {
        pos.push(-0.42 - 0.5 * t, 0.95 - 1.12 * t * t, (w - 0.5) * 1.5);
        uv.push(w, 1 - t);
      }
      if (s < segs) { var a = s * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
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
  var caidaFlot = { activa: false, t0: -100, avisado: true, x: 0, z: 0, dur: CAIDA, lateral: false, ox: 0, oz: 0, esperando: false };
  var vLanz = new THREE.Vector3();
  var ondaIdx = 0;
  // ronda 5: en «A ras de agua» el flotador se aparta hacia la pared del lado de la casa y hacia el fondo del plano
  // (evita, de 0 a 1, sin saltos): con la piscina pequeña tapaba una cuarta parte del encuadre
  var evita = 0;
  function derivaX(t) { var m = S.marco, f = S.flotFrac ?? 0.5; return m.x0 + m.L * (f + (0.3 - f) * evita) + Math.sin(t * 0.07) * Math.max(m.L / 2 - 1.6, 0.3) * 0.5 * (1 - 0.7 * evita); }
  function derivaZ(t) { var m = S.marco, z = m.cz - m.W * 0.08 + Math.sin(t * 0.053 + 1.3) * Math.max(m.W / 2 - 0.8, 0.2) * 0.45; return z + (m.cz - m.W / 2 + 0.72 - z) * evita; }
  // olas que deja el impacto (simulación) y anillos analíticos (sin simulación)
  function salpicar(x, z, fuerza, t) {
    var o = matAgua.uniforms.uOndas.value[ondaIdx++ % 3];
    o.set(x, z, t, fuerza);
    if (S.olas) { S.olas.impulso(x, z, 0.3, -0.045 * fuerza); S.olas.impulso(x + 0.25, z - 0.1, 0.12, -0.012 * fuerza); }
  }
  function lanzarFlotador(lateral) {
    var t = U.uTime.value;
    caidaFlot.activa = true; caidaFlot.avisado = false; caidaFlot.esperando = false;
    caidaFlot.lateral = !!lateral; caidaFlot.dur = lateral ? VUELO : CAIDA;
    caidaFlot.t0 = t + caidaFlot.dur;
    if (lateral) {
      // sale de la derecha de la cámara, a media distancia de ella al punto de caída (fuera del encuadre)
      var cx = derivaX(caidaFlot.t0), cz = derivaZ(caidaFlot.t0), cam = S.camera.position;
      vLanz.set(cx - cam.x, 0, cz - cam.z);
      var d = vLanz.length() || 1; vLanz.multiplyScalar(1 / d);
      caidaFlot.ox = -vLanz.z * d * 0.5 - vLanz.x * d * 0.08;
      caidaFlot.oz = vLanz.x * d * 0.5 - vLanz.z * d * 0.08;
    }
  }
  // chapuzón ya ocurrido hace «hace» segundos (o ninguno con hace ≤ 0): estado fijo para capturas y RM
  function fijarChapuzon(t, hace) {
    caidaFlot.activa = false; caidaFlot.avisado = true;
    caidaFlot.t0 = hace > 0 ? t - hace : -100;
  }
  function actualizarFlotador(dt, t, visible) {
    var evitaObj = S.enConfig && !caidaFlot.activa ? (S.vistaAguaK || 0) : 0;
    evita = S.RM || S.reloj.congelado ? evitaObj : evita + (evitaObj - evita) * (1 - Math.exp(-Math.min(dt, 0.1) * 1.4));
    S.flotador.visible = visible;
    var uc = matAgua.uniforms.uChap.value;
    if (!visible) { matAgua.uniforms.uFlotP.value.w = 0; uc.w = -100; return; }
    var nivel = S.marco.nivelAgua;
    var tau = t - caidaFlot.t0;
    var bx = derivaX(t), bz = derivaZ(t);
    var cx = derivaX(caidaFlot.t0), cz = derivaZ(caidaFlot.t0);
    if (caidaFlot.activa && tau >= 0) {
      caidaFlot.activa = false;
      if (!caidaFlot.avisado) { caidaFlot.avisado = true; caidaFlot.rebote = false; salpicar(cx, cz, 1, caidaFlot.t0); doc.dispatchEvent(new Event('aqf:chapuzon')); }
    }
    // segundo chapuzón, pequeño: el flotador vuelve a hundirse tras el primer rebote (chapuzon.js, REBOTE)
    if (caidaFlot.avisado && caidaFlot.rebote === false && tau >= 0.68) { caidaFlot.rebote = true; if (tau < 1) salpicar(cx, cz, 0.3, caidaFlot.t0 + 0.68); }
    var y, sy = 1, sxz = 1, inc = 0, giro = 0;
    if (caidaFlot.activa && caidaFlot.lateral) {
      // lanzado: avance horizontal uniforme y parábola que toca la lámina en t0, girando como un disco
      var u = 1 + tau / VUELO, sV = tau + VUELO, vy = (4.905 * VUELO * VUELO - ALTO_LANZ) / VUELO;
      y = nivel + CONTACTO + ALTO_LANZ + vy * sV - 4.905 * sV * sV;
      bx = cx + caidaFlot.ox * (1 - u); bz = cz + caidaFlot.oz * (1 - u);
      inc = 0.32 * (1 - u) + 0.08; giro = 7 * tau;
    } else if (caidaFlot.activa) {
      // cayendo desde el reposo (2,8 m): acelera y toca la lámina en t0 a 7,4 m/s, girando y estirado en la
      // dirección del movimiento como en una foto de 1/45 s (a 7 m/s recorre 16 cm). Ronda 3: la parábola iba al
      // revés (salía a 7 m/s y llegaba frenando) y el centro llegaba al nivel de flotación, así que el toro tocaba
      // el agua 0,13 s antes que la corona; ahora t0 es el contacto (el centro, a un radio del tubo del agua)
      var s0 = tau + CAIDA;
      y = nivel + CONTACTO + 4.905 * (CAIDA * CAIDA - s0 * s0);
      var vc = s0 / CAIDA;
      bx = cx; bz = cz; sy = 1 + 0.45 * vc * vc; sxz = 1 / Math.sqrt(sy); inc = 0.18 * tau;
    } else {
      y = nivel + 0.035 + Math.sin(t * 1.3) * 0.012;
      if (tau >= 0 && tau < 4) {
        // aplastado al tocar, se mete en el agua (de la altura del contacto a la de flotación en unos 50 ms),
        // rebota (sale unos 3,5 cm por encima de su línea de flotación hacia 0,5 s) y vuelve a caer a los 0,68 s:
        // el segundo chapuzón
        var e = Math.exp(-5.5 * tau), c = Math.cos(15 * tau);
        sy = 1 - 0.3 * e * c; sxz = 1 + 0.13 * e * c;
        y += (CONTACTO - 0.035) * Math.exp(-30 * tau);
        y -= 0.12 * Math.exp(-2.4 * tau) * Math.sin(9.2 * tau);
        var k = Math.min(tau / 1.2, 1);
        bx = cx + (bx - cx) * k; bz = cz + (bz - cz) * k;
      }
    }
    S.flotador.position.set(bx, y, bz);
    S.flotador.scale.set(sxz, sy, sxz);
    S.flotador.rotation.set(Math.sin(t * 0.9) * 0.05 + inc, t * 0.12 + giro, Math.cos(t * 0.8) * 0.05 - inc * 0.6);
    matAgua.uniforms.uFlot.value.set(bx, bz, caidaFlot.activa ? 0 : 1);
    matAgua.uniforms.uFlotP.value.set(bx, y, bz, 1);
    uc.set(cx, nivel, cz, caidaFlot.t0);
  }
  /* Punto donde cae (o cayó) el flotador: lo mira la cámara a ras de agua */
  function puntoChapuzon(t, v) {
    var t0 = caidaFlot.t0 > -50 ? caidaFlot.t0 : t;
    return v.set(derivaX(t0), S.marco.nivelAgua, derivaZ(t0));
  }
  Object.assign(S, { agua, matDesborde, desborde, canal, zocaloCanal, aguaCanal, grupoCascada, matCascada, matHalo, halo, caidaFlot });
}
