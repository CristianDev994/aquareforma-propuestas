/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · agua.js
   Lámina de agua, desbordante y canal, cascada, halo de noche, salpicaduras y flotador.
   ========================================================================== */
import * as THREE from 'three';
import { C, aleatorio } from './base.js';

export function crearAgua(S) {
  const { RBG, U, crearMatCaida, doc, mat, matAgua, scene, texPunto } = S;
  Object.assign(S, { actualizarGotas, lanzarFlotador, actualizarFlotador });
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
  var canal = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.revoco);
  canal.receiveShadow = true; scene.add(canal);
  var aguaCanal = new THREE.Mesh(geoPlano, mat.aguaCanal);
  aguaCanal.layers.set(1);
  scene.add(aguaCanal);

  /* Cascada: muro, caño y lámina curva */
  var grupoCascada = new THREE.Group(); scene.add(grupoCascada);
  var muroCascada = new THREE.Mesh(RBG ? new RBG(0.38, 1.15, 2.3, 3, 0.05) : new THREE.BoxGeometry(0.38, 1.15, 2.3), mat.revoco);
  muroCascada.castShadow = true; muroCascada.receiveShadow = true;
  muroCascada.position.set(0.19, 0.575, 0);
  var cano = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 1.3), mat.acero);
  cano.position.set(-0.2, 0.96, 0);
  var matCascada = crearMatCaida(); matCascada.uniforms.uVel.value = 4.2; matCascada.uniforms.uAncho.value = 1.2; matCascada.uniforms.uAlto.value = 1.25;
  var geoCascada = (function () {
    var segs = 14, pos = [], uv = [], idx = [];
    for (var s = 0; s <= segs; s++) {
      var t = s / segs;
      for (var w = 0; w <= 1; w++) {
        pos.push(-0.42 - 0.5 * t, 0.95 - 1.12 * t * t, (w - 0.5) * 1.2);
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
  grupoCascada.add(muroCascada, cano, laminaCascada);

  /* Modo noche: halo de luz sobre el agua y el pavimento (un «bloom» barato) */
  var matHalo = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uLedCol: U.uLedCol, uFuerza: { value: 0 }, uTam: { value: new THREE.Vector2(8, 4) }, uCentro: { value: new THREE.Vector2(0, 0) } },
    vertexShader: 'uniform vec2 uCentro; varying vec2 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz - uCentro; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: [
      'uniform vec3 uLedCol; uniform float uFuerza; uniform vec2 uTam; varying vec2 vP;',
      'void main(){ vec2 q = abs(vP) - uTam * 0.5; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);',
      '  float a = d < 0.0 ? 0.3 + 0.4 * exp(d * 1.3) : 0.7 * exp(-d * 0.9) + 0.3 * exp(-d * 3.5);',
      '  gl_FragColor = vec4(uLedCol * a * uFuerza, 1.0);',
      '  #include <tonemapping_fragment>',
      '  #include <colorspace_fragment>',
      '}'
    ].join('\n')
  });
  var halo = new THREE.Mesh(geoPlano, matHalo);
  halo.renderOrder = 5; halo.frustumCulled = false; halo.visible = false; halo.layers.set(1);
  scene.add(halo);

  /* Salpicadura */
  var N_GOTAS = 170;
  var geoGotas = new THREE.BufferGeometry();
  var posGotas = new Float32Array(N_GOTAS * 3), velGotas = new Float32Array(N_GOTAS * 3);
  for (var ig = 0; ig < N_GOTAS; ig++) posGotas[ig * 3 + 1] = -99;
  geoGotas.setAttribute('position', new THREE.BufferAttribute(posGotas, 3).setUsage(THREE.DynamicDrawUsage));
  var gotas = new THREE.Points(geoGotas, new THREE.PointsMaterial({ size: 0.075, map: texPunto, color: C('#EFFFFF'), transparent: true, depthWrite: false, opacity: 0.95 }));
  gotas.frustumCulled = false; gotas.renderOrder = 4; gotas.layers.set(1); scene.add(gotas);
  var salpicando = false, ondaIdx = 0;

  /* ------------------------------------------------- salpicadura */
  function salpicar(x, z, fuerza) {
    var r = aleatorio(Math.floor(performance.now()));
    for (var i = 0; i < N_GOTAS; i++) {
      var a = r() * Math.PI * 2, v = (0.4 + r() * 1.3) * fuerza, up = (1.8 + r() * 2.8) * fuerza;
      var rad = 0.15 + r() * 0.2;
      posGotas[i * 3] = x + Math.cos(a) * rad; posGotas[i * 3 + 1] = S.marco.nivelAgua + 0.02; posGotas[i * 3 + 2] = z + Math.sin(a) * rad;
      velGotas[i * 3] = Math.cos(a) * v; velGotas[i * 3 + 1] = up; velGotas[i * 3 + 2] = Math.sin(a) * v;
    }
    geoGotas.attributes.position.needsUpdate = true;
    salpicando = true;
    var o = matAgua.uniforms.uOndas.value[ondaIdx++ % 3];
    o.set(x, z, U.uTime.value, fuerza);
    // en la simulación: el hoyo que deja el flotador al caer y el anillo de gotas que vuelve
    if (S.olas) { S.olas.impulso(x, z, 0.3, -0.045 * fuerza); S.olas.impulso(x + 0.25, z - 0.1, 0.12, -0.012 * fuerza); }
  }
  function actualizarGotas(dt) {
    if (!salpicando) return;
    var vivas = 0;
    for (var i = 0; i < N_GOTAS; i++) {
      if (posGotas[i * 3 + 1] < -50) continue;
      velGotas[i * 3 + 1] -= 9.8 * dt;
      posGotas[i * 3] += velGotas[i * 3] * dt; posGotas[i * 3 + 1] += velGotas[i * 3 + 1] * dt; posGotas[i * 3 + 2] += velGotas[i * 3 + 2] * dt;
      if (posGotas[i * 3 + 1] < S.marco.nivelAgua && velGotas[i * 3 + 1] < 0) posGotas[i * 3 + 1] = -99; else vivas++;
    }
    geoGotas.attributes.position.needsUpdate = true;
    if (!vivas) salpicando = false;
  }

  /* Flotador: deriva tranquila; en la entrada y en la fase 8 cae al agua */
  var caidaFlot = { activa: false, y: 2.6, v: 0, x: 0, z: 0 };
  function lanzarFlotador() {
    caidaFlot.activa = true; caidaFlot.y = 2.8; caidaFlot.v = 0;
    caidaFlot.x = S.marco.x0 + S.marco.L * 0.62; caidaFlot.z = S.marco.cz - S.marco.W * 0.08;
  }
  function actualizarFlotador(dt, t, visible) {
    S.flotador.visible = visible;
    if (!visible) { matAgua.uniforms.uFlotP.value.w = 0; return; }
    var m = S.marco, nivel = m.nivelAgua;
    var bx = m.x0 + m.L * 0.62 + Math.sin(t * 0.07) * Math.max(m.L / 2 - 1.6, 0.3) * 0.5;
    var bz = m.cz - m.W * 0.08 + Math.sin(t * 0.053 + 1.3) * Math.max(m.W / 2 - 0.8, 0.2) * 0.45;
    if (caidaFlot.activa) {
      caidaFlot.v -= 9.8 * dt; caidaFlot.y += caidaFlot.v * dt;
      if (caidaFlot.y <= nivel + 0.03) {
        caidaFlot.activa = false; salpicar(bx, bz, 1); doc.dispatchEvent(new Event('aqf:chapuzon'));
      }
    }
    var y = caidaFlot.activa ? caidaFlot.y : nivel + 0.035 + Math.sin(t * 1.3) * 0.012;
    S.flotador.position.set(bx, y, bz);
    S.flotador.rotation.set(Math.sin(t * 0.9) * 0.05, t * 0.12, Math.cos(t * 0.8) * 0.05);
    matAgua.uniforms.uFlot.value.set(bx, bz, caidaFlot.activa ? 0 : 1);
    matAgua.uniforms.uFlotP.value.set(bx, y, bz, 1);
  }
  Object.assign(S, { agua, matDesborde, desborde, canal, aguaCanal, grupoCascada, matCascada, matHalo, halo, caidaFlot });
}
