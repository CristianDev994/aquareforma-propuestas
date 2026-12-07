// Banco de pruebas de assets/3d/nucleo3d.js: http://127.0.0.1:8000/tools/verificacion/nucleo/?calidad=alta&debug (ver LEEME.md)
// Parámetros: ?calidad=alta (nivel 3) · ?cielo=kloofendal|kloppenheim|dusk|noon|<id> · ?tm=agx|neutral|aces|lineal
//   ?rot=<grados> (giro del cielo) · ?ao=0 ?bloom=0 ?smaa=0 · ?aomodo=1 (solo AO) · ?fondo=2k|4k|0
//   ?prueba=color (cuadros sin luz: el color debe salir igual que el archivo) · ?prueba=glsl (fragmentos GLSL)
//   ?prueba=relieve (mapas de normales con luz rasante) · ?soldifuso=3 (luz para cielos de sol velado) · ?vista=cerca
//   ?debug (datos en pantalla) · ?anim (bucle continuo) · ?marca=0 (sin el círculo del sol)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as N from 'aqf3d';

const $info = document.getElementById('info');
const lineas = [];
const anotar = (t) => { lineas.push(t); console.info('[banco] ' + t); if (N.depurar) $info.textContent = lineas.join('\n'); };

const CIELOS = { kloofendal: 'kloofendal_48d_partly_cloudy_puresky', kloppenheim: 'kloppenheim_06_puresky', dusk: 'qwantani_dusk_2_puresky', noon: 'qwantani_moon_noon_puresky' };
const CON_FONDO = [CIELOS.kloofendal, CIELOS.kloppenheim, CIELOS.dusk];
const pc = N.param('cielo', 'kloofendal');
const idCielo = CIELOS[pc] || pc;
const prueba = N.param('prueba', '');
const tm = N.param('tm', prueba === 'color' ? 'lineal' : 'agx');
const rot = THREE.MathUtils.degToRad(N.param('rot', 0));
const cal = N.detectarCalidad();
anotar(`nivel ${cal.nivel}${cal.ultra ? ' ultra' : ''} · dpr ${cal.dpr} · ${cal.motivos.join(', ')} · ${cal.renderer}`);

const lienzo = document.getElementById('lienzo');
const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(cal.dpr);
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const escena = new THREE.Scene();
const camara = new THREE.PerspectiveCamera(80, innerWidth / innerHeight, 0.1, 300);
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const cuadro = () => new Promise((r) => requestAnimationFrame(r));

/* ---------- Escena principal: cielo, sol, sombras, materiales y posproceso ---------- */
async function escenaPrincipal() {
  const fondo = N.param('fondo', CON_FONDO.includes(idCielo) ? '4k' : '0');   // solo 3 cielos traen fondo JPG
  const t0 = performance.now();
  const cielo = await N.cargarCielo(renderer, idCielo, { fondo: fondo === '0' ? false : fondo, rotacionY: rot });
  anotar(`cielo cargado en ${Math.round(performance.now() - t0)} ms`);
  escena.environment = cielo.entorno;
  escena.environmentRotation.copy(cielo.rotacion);
  if (cielo.fondo) escena.add(N.crearFondo(cielo.fondo, { rotacionY: rot }));
  const s = cielo.sol;
  anotar(`sol medido: elev ${s.elevacion.toFixed(1)}° az ${s.azimut.toFixed(1)}° · intensidad ${s.intensidad.toFixed(2)} · color #${s.color.getHexString()} · difuso ${s.difuso}`);
  s.datos = (await N.soles())[idCielo] || null;
  if (s.datos) anotar(`soles.json: elev ${s.datos.elevacion_grados}° az ${s.datos.azimut_grados}° · irradiancia ${s.datos.irradiancia_sol}`);

  const luz = new THREE.DirectionalLight();
  N.orientarSol(luz, s, { distancia: 30, intensidad: s.difuso ? N.param('soldifuso', 3) : s.intensidad });
  luz.castShadow = true;
  const sc = luz.shadow.camera;
  sc.left = sc.bottom = -9; sc.right = sc.top = 9; sc.near = 1; sc.far = 70;
  luz.shadow.mapSize.setScalar(cal.ultra ? 4096 : 2048);
  luz.shadow.radius = 3; luz.shadow.bias = -0.0003; luz.shadow.normalBias = 0.02;
  escena.add(luz, luz.target);

  const pedir = async (nombre, repetir, extra = {}) => {
    const m = new THREE.MeshStandardMaterial(extra);
    (await N.cargarMaterial(nombre, { repetir, renderer })).aplicar(m);
    return m;
  };
  const [suelo, revoco, travertino, madera, cesped, caliza] = await Promise.all([
    pedir('caliza-pavimento', [12, 12]), pedir('revoco-blanco', [1, 1]), pedir('travertino', [1, 1]),
    pedir('madera-tecnica', [1, 1]), pedir('cesped', [1, 1]), pedir('caliza-pavimento', [1, 1])
  ]);
  const metal = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.05 });
  const brillo = new THREE.MeshStandardMaterial({ color: 0xf0f0f0, metalness: 0, roughness: 0.3 });

  const plano = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), suelo);
  plano.rotation.x = -Math.PI / 2;
  plano.receiveShadow = true;
  escena.add(plano);

  // Grupo orientado hacia la cámara: la cámara mira hacia el sol, así que las sombras vienen hacia ella.
  const hor = new THREE.Vector3(s.direccion.x, 0, s.direccion.z).normalize();
  const grupo = new THREE.Group();
  grupo.rotation.y = Math.atan2(-hor.x, -hor.z);
  escena.add(grupo);
  const pon = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; grupo.add(m); return m; };
  const esfera = new THREE.SphereGeometry(0.55, 64, 32);
  [revoco, travertino, madera, cesped, metal, brillo].forEach((m, i) => pon(esfera, m, -3 + i * 1.2, 0.55, 1.1));
  const caja = new RoundedBoxGeometry(1, 1, 1, 4, 0.04);
  [travertino, madera, revoco, caliza].forEach((m, i) => pon(caja, m, -2.4 + i * 1.6, 0.5, -1.2));
  pon(new THREE.BoxGeometry(1.4, 0.12, 1.4), cesped, 3.6, 0.06, -1.2);
  pon(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 16), brillo, 0, 1.1, 2.6);   // poste: su sombra marca la dirección

  // Cámara: detrás del grupo, mirando hacia el sol con 12° de desvío y elevada para que el sol entre en cuadro
  const elev = THREE.MathUtils.degToRad(s.elevacion);
  const az = Math.atan2(hor.z, hor.x) + THREE.MathUtils.degToRad(N.param('desvio', 12));
  const cabeceo = THREE.MathUtils.clamp(elev - THREE.MathUtils.degToRad(30), THREE.MathUtils.degToRad(2), THREE.MathUtils.degToRad(18));
  if (N.param('vista', '') === 'cerca') {   // de cerca, para juzgar texturas, relieve y AO (el sol queda detrás)
    camara.fov = 40; camara.updateProjectionMatrix();
    grupo.updateMatrixWorld();
    camara.position.copy(grupo.localToWorld(new THREE.Vector3(0.9, 2.1, 6.2)));
    camara.lookAt(grupo.localToWorld(new THREE.Vector3(0.2, 0.45, 0)));
  } else {
    camara.position.copy(hor).multiplyScalar(-9).setY(2.0);
    const mirar = new THREE.Vector3(Math.cos(az) * Math.cos(cabeceo), Math.sin(cabeceo), Math.sin(az) * Math.cos(cabeceo));
    camara.lookAt(camara.position.clone().add(mirar));
  }

  const ao = N.param('ao', true) && { radio: 0.9, intensidad: 2.2 };
  const post = await N.crearPosproceso(renderer, escena, camara, {
    nivel: cal.nivel, tonemapping: tm, exposicion: N.param('exp', 1), ao, bloom: N.param('bloom', true) && { intensidad: 0.5, umbral: 2 }, smaa: N.param('smaa', true) ? undefined : false
  });
  if (post.n8ao && N.param('aomodo', 0)) post.n8ao.configuration.renderMode = N.param('aomodo', 0);
  post.setSize(innerWidth, innerHeight, false);
  anotar(`posproceso: ${post.composer.passes.filter((p) => p.enabled).map((p) => p.name || p.constructor.name).join(' → ')}`);

  // Marcas: círculo magenta = sol medido (debe caer sobre el sol del fondo); cian = soles.json
  const marcas = [];
  if (N.param('marca', true)) {
    const poner = (dir, color, texto, lado, dy) => {
      const d = document.createElement('div'); d.className = 'marca'; d.style.borderColor = color;
      d.style.width = d.style.height = lado + 'px'; d.style.margin = (-lado / 2) + 'px 0 0 ' + (-lado / 2) + 'px';
      const e = document.createElement('div'); e.className = 'etiqueta'; e.textContent = texto; e.style.color = color;
      document.body.append(d, e); marcas.push({ dir, d, e, dy });
    };
    poner(s.direccion, '#ff2bd6', 'sol medido', 54, 32);
    if (s.datos) poner(new THREE.Vector3(...s.datos.sol_dir).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot), '#22e0ff', 'soles.json', 84, -66);
  }
  const colocarMarcas = () => {
    for (const { dir, d, e, dy } of marcas) {
      const p = camara.position.clone().addScaledVector(dir, 100).project(camara);
      const fuera = p.z > 1 || Math.abs(p.x) > 1.2 || Math.abs(p.y) > 1.2;
      const x = (p.x + 1) / 2 * innerWidth, y = (1 - p.y) / 2 * innerHeight;
      d.style.display = e.style.display = fuera ? 'none' : '';
      d.style.left = x + 'px'; d.style.top = y + 'px'; e.style.left = x + 'px'; e.style.top = (y + dy) + 'px';
    }
  };

  await N.compilar(renderer, escena, camara);
  const reloj = new N.Reloj();
  const pintar = () => { reloj.tick(); post.render(reloj.dt); colocarMarcas(); };
  for (let i = 0; i < 2; i++) { pintar(); await cuadro(); }
  await esperar(250);   // imágenes internas de SMAA
  for (let i = 0; i < 2; i++) { pintar(); await cuadro(); }
  if (N.param('alternar', false)) {   // lo que hará el gobernador: apagar y encender efectos en caliente
    const pasos = [];
    const paso = async (texto, f) => { pasos.push(`${texto}: ${f()}`); pintar(); await cuadro(); };
    await paso('sin bloom', () => post.activar('bloom', false));
    await paso('sin AO', () => post.activar('ao', false));
    await paso('sin SMAA', () => post.activar('smaa', false));
    await paso('neutral', () => post.modoTono('neutral'));
    await paso('exposición 1,3', () => (post.exposicion = 1.3));
    await paso('todo de vuelta', () => [post.activar('bloom', true), post.activar('ao', true), post.activar('smaa', true), post.modoTono(tm), (post.exposicion = 1)].join(' '));
    await esperar(250); pintar(); await cuadro();
    anotar('alternar: ' + pasos.join(' · '));
  }
  addEventListener('resize', () => { camara.aspect = innerWidth / innerHeight; camara.updateProjectionMatrix(); post.setSize(innerWidth, innerHeight, false); pintar(); });
  if (N.param('anim', false)) renderer.setAnimationLoop(pintar);
  const conGl = N.detectarCalidad({ gl: renderer.getContext() });
  const quitarAviso = N.alCambiarMovimiento(() => {}); quitarAviso();
  const extra = { movimientoReducido: N.movimientoReducido(), visible: await new Promise((r) => N.vigilar(lienzo, r)),
    calidadConGl: { nivel: conGl.nivel, renderer: conGl.renderer.slice(0, 30), motivos: conGl.motivos } };
  if (N.param('liberar', false)) {   // liberar todo: la memoria de la GPU debe bajar y no debe haber errores
    const antes = { ...renderer.info.memory };
    post.liberar(); cielo.liberar(); N.liberarObjeto(escena);
    renderer.renderLists.dispose(); renderer.render(new THREE.Scene(), camara);
    extra.memoria = { antes, despues: { ...renderer.info.memory } };
  }
  return { ...extra, cielo: idCielo, sol: { elev: +s.elevacion.toFixed(1), az: +s.azimut.toFixed(1), intensidad: +s.intensidad.toFixed(2), difuso: s.difuso }, tm, nivel: cal.nivel };
}

/* ---------- Cuadros de color sin luz: comprueban el espacio de color de las texturas ---------- */
async function pruebaColor() {
  const nombres = ['revoco-blanco', 'travertino', 'caliza-pavimento', 'madera-tecnica', 'cesped', 'tierra', 'hormigon-encofrado', 'acero-oxidado'];
  const orto = new THREE.OrthographicCamera(-2.2, 2.2, 1.25, -1.25, 0.1, 10);
  orto.position.z = 5;
  orto.left = -1.25 * innerWidth / innerHeight; orto.right = -orto.left; orto.updateProjectionMatrix();
  const mats = await Promise.all(nombres.map((n) => N.cargarMaterial(n, { renderer })));
  const geo = new THREE.PlaneGeometry(0.9, 0.9);
  const centros = [];
  mats.forEach((m, i) => {
    const q = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: m.map }));
    q.position.set(-1.5 + (i % 4), i < 4 ? 0.5 : -0.5, 0);
    escena.add(q); centros.push([nombres[i], q.position.clone()]);
  });
  const gris = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ color: '#808080' }));
  gris.position.set(0, 1.08, 0); escena.add(gris); centros.push(['#808080', gris.position.clone()]);
  const post = await N.crearPosproceso(renderer, escena, orto, { nivel: cal.nivel, tonemapping: tm, ao: false, bloom: false, smaa: false });
  post.setSize(innerWidth, innerHeight, false);
  post.render(0);
  // posiciones en pantalla (px CSS) para medir en la captura
  const px = centros.map(([n, p]) => { const v = p.clone().project(orto); return [n, Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight)]; });
  const lado = Math.round(0.9 / (orto.top - orto.bottom) * innerHeight);
  for (const [n, x, y] of px) { const e = document.createElement('div'); e.className = 'etiqueta'; e.textContent = n; e.style.left = x + 'px'; e.style.top = (y + lado / 2 + 4) + 'px'; document.body.append(e); }
  await cuadro(); post.render(0);
  return { prueba: 'color', tm, lado, cuadros: px };
}

/* ---------- Relieve: solo mapa de normales, luz rasante desde arriba a la izquierda ---------- */
async function pruebaRelieve() {
  const nombres = N.param('mats', 'gresite-mosaico,caliza-pavimento,ladrillo-ceramico,madera-tecnica').split(',');
  const alto = 1.6, ancho = alto * innerWidth / innerHeight;
  const orto = new THREE.OrthographicCamera(-ancho, ancho, alto, -alto, 0.1, 10);
  orto.position.z = 5;
  const mats = await Promise.all(nombres.map((n) => N.cargarMaterial(n, { renderer })));
  const geo = new THREE.PlaneGeometry(1.15, 1.15);
  const luz = new THREE.DirectionalLight(0xffffff, 3);
  luz.position.set(-1, 1, 0.3);   // rasante: arriba a la izquierda y casi en el plano
  escena.add(luz, new THREE.AmbientLight(0xffffff, 0.25));
  mats.forEach((m, i) => {
    const q = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xc8c8c8, roughness: 1, normalMap: m.normalMap }));
    q.position.set((i - 1.5) * 1.3, 0.1, 0);
    escena.add(q);
    const v = q.position.clone().setY(-0.55).project(orto);
    const e = document.createElement('div'); e.className = 'etiqueta'; e.textContent = nombres[i];
    e.style.left = (v.x + 1) / 2 * innerWidth + 'px'; e.style.top = (1 - v.y) / 2 * innerHeight + 'px'; document.body.append(e);
  });
  const nota = document.createElement('div'); nota.className = 'etiqueta';
  nota.textContent = 'Luz rasante desde arriba a la izquierda: lo que sobresale tiene claros los bordes de arriba y de la izquierda';
  nota.style.left = '50%'; nota.style.top = '40px'; document.body.append(nota);
  const post = await N.crearPosproceso(renderer, escena, orto, { nivel: cal.nivel, tonemapping: 'agx', ao: false, bloom: false, smaa: false });
  post.setSize(innerWidth, innerHeight, false);
  post.render(0); await cuadro(); post.render(0);
  return { prueba: 'relieve' };
}

/* ---------- Fragmentos GLSL y ruido azul ---------- */
async function pruebaGLSL() {
  const [azul, ladrillo] = await Promise.all([N.cargarRuidoAzul(renderer), N.cargarMaterial('ladrillo-ceramico', { renderer })]);
  // 1) Suma de control del ruido azul leído en la GPU (debe coincidir con tools/ruido_azul.py)
  const rt = new THREE.WebGLRenderTarget(64, 64, { type: THREE.UnsignedByteType });
  const copia = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { t: { value: azul } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D t; void main() { gl_FragColor = texelFetch(t, ivec2(gl_FragCoord.xy), 0); }'
  }));
  const e1 = new THREE.Scene(); e1.add(copia);
  renderer.setRenderTarget(rt); renderer.render(e1, camara); renderer.setRenderTarget(null);
  const px = new Uint8Array(64 * 64 * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, 64, 64, px);
  // readPixels empieza por abajo y la textura se subió con flipY: la fila y de la lectura es la fila 63 - y del PNG
  // («volteado» es la que debe coincidir con tools/ruido_azul.py)
  const control = [0, 0, 0, 0];
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) for (let c = 0; c < 4; c++) {
    const i = y * 64 + x; control[c] += px[i * 4 + c] * ((i * 7919) % 1000);
  }
  const controlVolteado = [0, 0, 0, 0];
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) for (let c = 0; c < 4; c++) {
    const i = (63 - y) * 64 + x; controlVolteado[c] += px[(y * 64 + x) * 4 + c] * ((i * 7919) % 1000);
  }
  anotar(`ruido azul (GPU): control ${control.join(', ')} · volteado ${controlVolteado.join(', ')}`);

  // 2) Mosaico de fragmentos: cada celda muestra uno
  const celdas = ['ruidoValor 2D', 'ruidoValor 3D', 'ruidoGradiente 2D', 'ruidoGradiente 3D', 'fbm 2D (6)', 'fbm 3D (5)',
    'celular F1', 'celular F2-F1', 'celular id', 'celular 3D', 'azar(vec2)', 'ruido azul R',
    'ruido azul < 10 %', 'triplanarNormal', 'GGX + Fresnel', 'transmitancia (Beer)'];
  const mat = new THREE.ShaderMaterial({
    uniforms: { azul: { value: azul }, mapaN: { value: ladrillo.normalMap }, res: { value: new THREE.Vector2() } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: N.glsl('hash', 'ruidoValor', 'ruidoGradiente', 'fbm', 'celular', 'triplanar', 'ggx', 'beer', 'ruidoAzul') + `
      uniform sampler2D azul; uniform sampler2D mapaN; uniform vec2 res;
      void main() {
        vec2 celda = res / vec2(4.0, 4.0);
        ivec2 k = ivec2(gl_FragCoord.xy / celda); int i = (3 - k.y) * 4 + k.x;
        vec2 uv = fract(gl_FragCoord.xy / celda); vec2 p = uv * 8.0;
        vec3 col = vec3(0.0);
        if (i == 0) col = vec3(ruidoValor(p));
        else if (i == 1) col = vec3(ruidoValor(vec3(p, 3.7)));
        else if (i == 2) col = vec3(ruidoGradiente(p) * 0.5 + 0.5);
        else if (i == 3) col = vec3(ruidoGradiente(vec3(p, 3.7)) * 0.5 + 0.5);
        else if (i == 4) col = vec3(fbm(p * 0.5, 6) * 0.5 + 0.5);
        else if (i == 5) col = vec3(fbm(vec3(p * 0.5, 1.3), 5) * 0.5 + 0.5);
        else if (i == 6) col = vec3(celular(p).x);
        else if (i == 7) { vec3 c = celular(p); col = vec3(smoothstep(0.0, 0.12, c.y - c.x)); }
        else if (i == 8) { vec3 c = celular(p); col = vec3(c.z, fract(c.z * 7.31), fract(c.z * 3.17)); }
        else if (i == 9) col = vec3(celular(vec3(p, 2.5)).x);
        else if (i == 10) col = vec3(azar(floor(p * 8.0)));
        else if (i == 11) col = vec3(ruidoAzul(azul, gl_FragCoord.xy, 0.0).r);
        else if (i == 12) col = vec3(step(ruidoAzul(azul, gl_FragCoord.xy, 0.0).g, 0.1));
        else {
          vec2 q = uv * 2.0 - 1.0; float r2 = dot(q, q);
          if (i == 15) col = transmitancia(vec3(0.35, 0.06, 0.015), uv.x * 8.0) * vec3(0.9, 0.95, 1.0);
          else if (r2 < 0.81) {
            vec3 n = vec3(q, sqrt(0.81 - r2)) / 0.9, L = normalize(vec3(-0.6, 0.6, 0.55)), V = vec3(0.0, 0.0, 1.0);
            if (i == 13) { vec3 nn = triplanarNormal(mapaN, n * 1.5, n, 4.0, 1.0); col = vec3(0.05 + 0.9 * max(dot(nn, L), 0.0)); }
            else { col = vec3(0.6, 0.1, 0.08) * max(dot(n, L), 0.0) * 0.8 + especularGGX(n, V, L, 0.25 + 0.5 * step(0.0, q.x), vec3(0.04)) * 2.0; }
            col = pow(col, vec3(1.0 / 2.2));
          } else col = vec3(0.12);
        }
        if (any(lessThan(uv, vec2(0.004))) ) col = vec3(1.0, 0.8, 0.0);
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  renderer.getDrawingBufferSize(mat.uniforms.res.value);
  const e2 = new THREE.Scene(); e2.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.render(e2, camara);
  celdas.forEach((n, i) => { const e = document.createElement('div'); e.className = 'etiqueta'; e.textContent = n; e.style.left = ((i % 4) + 0.5) * innerWidth / 4 + 'px'; e.style.top = (Math.floor(i / 4) * innerHeight / 4 + 4) + 'px'; document.body.append(e); });
  await cuadro(); renderer.render(e2, camara);
  return { prueba: 'glsl', control, controlVolteado };
}

/* ---------- Arranque ---------- */
async function arrancar() {
  if (!N.webgl2Disponible() || cal.nivel === 0) { N.senalarListo('banco', { respaldo: true }); return; }
  try {
    const pruebas = { glsl: pruebaGLSL, color: pruebaColor, relieve: pruebaRelieve };
    const estado = await (pruebas[prueba] || escenaPrincipal)();
    estado.lineas = lineas;
    N.senalarListo('banco', estado);
  } catch (e) {
    console.error(e);
    N.senalarListo('banco', { error: String(e && e.message || e) });
  }
}
arrancar();
