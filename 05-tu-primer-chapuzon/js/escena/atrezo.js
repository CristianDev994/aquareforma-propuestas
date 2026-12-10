/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · atrezo.js
   Atrezo con modelos CC0 del registro (assets/3d/modelos: escaneos de Poly Haven, fichas y autoría en
   assets/3d/CREDITOS.md), para que el jardín y la obra parezcan vividos y no una maqueta:
   - Jardín terminado: macetones de barro (Planter Pot Clay, ×2,2: 58 cm) con gitanillas (geranios de
     geometría propia, follaje.js) en tres esquinas del pavimento; una fila de gazanias en flor junto al
     solárium; mesa y sillas plegables de madera bajo la pérgola de la casa (se ven desde el mar).
   - Obra: la pala clavada y el pico tumbado en la tierra junto al hoyo mientras se excava, y una escalera
     de aluminio apoyada en el borde del hoyo desde la excavación hasta la coronación (se baja y se saca).
   Nada aparece de golpe: lo del jardín entra con el mobiliario (misma escala con rebote), las herramientas
   salen de la tierra y la escalera se desliza por su eje. Todo depende solo de la fase (se rebobina).
   Peso por nivel: macetones (199 KB) en todos; gazanias, mesa y herramientas (1,7 MB) solo en escritorio
   con nivel ≥ 2. Lo de la obra se carga con sus texturas, al acercarse a la sección. Con file:// o si un
   modelo no llega, la escena sigue igual sin él (sin errores).
   Código propio; GLTFLoader y el descompresor Meshopt son de three.js (MIT, vendor/).
   ========================================================================== */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { profundidad, suave } from './base.js';
import { crearFollaje, crearMatFollaje, variar } from './follaje.js';
import { crearAcopio } from './acopio.js';

const BASE = new URL('../../../assets/3d/modelos/', import.meta.url).href;

export function crearAtrezo(S) {
  const { scene, Z_BORDE } = S;
  const completo = S.conTexturas && !S.calidad.movil && S.nivel >= 2;
  let cargador = null;
  const caja = new THREE.Box3();
  /* Carga un modelo y lo deja con la base en y = 0 y centrado en x y z (cada escaneo trae su origen) */
  function cargar(nombre, ajustar, calma) {
    if (!S.conTexturas) return Promise.resolve(null);
    cargador = cargador || new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    return cargador.loadAsync(BASE + nombre + '/' + nombre + '.glb').then(function (g) {
      g.scene.traverse(function (o) {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        if (ajustar && o.material && !o.material.userData.ajustado) { ajustar(o.material); o.material.userData.ajustado = true; }
      });
      caja.setFromObject(g.scene);
      const c = new THREE.Group();
      g.scene.position.set(-(caja.min.x + caja.max.x) / 2, -caja.min.y, -(caja.min.z + caja.max.z) / 2);
      c.add(g.scene);
      // ronda 3 (TBT): sus programas se compilan en paralelo antes de entrar en la escena (antes, en el primer
      // fotograma que los veía: una tarea larga de 0,6 s tras el revelado en escritorio). Ronda 4: y antes, sus
      // texturas se suben a la GPU en reposo, de una en una (antes, en el primer fotograma que las pintaba)
      const r = S.renderer, mats = [];
      c.traverse(function (o) { if (o.isMesh && o.material && mats.indexOf(o.material) < 0) mats.push(o.material); });
      const subidas = S.subirTexturas && S.marcas && S.marcas.listo ? S.subirTexturas(mats, calma) : Promise.resolve();
      // ronda 6: lo que llega antes del «listo» y no se ve al entrar (las macetas, que asoman al llegar al
      // configurador) no lo sube subirPorPartes, que solo sube lo que ve la cámara del primer fotograma: sus tres
      // texturas de 1k subían juntas en el fotograma en que asomaban, en plena bajada. Se suben tras el «listo», de
      // una en una y en reposo (escena.js)
      if (!(S.marcas && S.marcas.listo)) (S.subirTrasListo ||= []).push(...mats);
      // lo que no corre prisa (gazanias, mesa, herramientas) se compila con el usuario quieto (render.js, enCalma)
      const quieto = calma && S.enCalma ? function () { return new Promise(function (ok) { S.enCalma(ok); }); } : function () {};
      return subidas.then(quieto).then(function () {
        // (ronda 6: también sin KHR_parallel_shader_compile, que entonces compila en el acto: antes no se compilaban y
        // la maceta de barro, las herramientas y sus sombras se estrenaban al asomar, en pleno scroll)
        if (!r || !S.camera || r.getContext().isContextLost()) return c;
        const prev = r.getRenderTarget();
        r.setRenderTarget(S.post ? S.post.composer.inputBuffer : null);
        const listo = r.compileAsync(c, S.camera, S.scene).catch(function () {});
        r.setRenderTarget(prev);
        // y los de su sombra (render.js), que antes se compilaban al proyectarla por primera vez
        const sombra = S.compilarSombras ? S.compilarSombras(c) : null;
        return Promise.all([listo, sombra]).then(function () { return c; });
      });
    }).catch(function () { return null; });
  }

  /* Gitanilla (geranio de hiedra) en macetón: mata de hojas redondeadas y ramilletes rojos y rosas */
  const matGeranio = crearMatFollaje(S, { rugosidad: 0.62, clave: 'geranio' });
  function crearGeranio(semilla) {
    const F = crearFollaje(semilla), r = F.rnd, V = THREE.Vector3;
    const centro = new V(0, 0.2, 0), rad = new V(0.36, 0.24, 0.36);
    F.nucleo({ centro: centro, radios: rad.clone().multiplyScalar(0.78), c: new THREE.Color('#2F4A25'), segs: 10 });
    F.hojas({ centro: centro, radios: rad, n: 620, largo: 0.06, ancho: 0.055, caida: 0.01, arriba: 0.35, hondo: 0.3, bultos: 0.3,
      color: function (rr) { return variar('#4D7A33', rr, 0.22, 0.06); } });
    // ramilletes por encima de la mata, unos rojos y otros rosas, de pétalos pequeños
    const tonos = [['#C8102E', '#E0303C'], ['#D81B60', '#EC407A'], ['#C8102E', '#B0122A']][semilla % 3];
    for (let k = 0; k < 11; k++) {
      const a = r() * Math.PI * 2, y = 0.35 + r() * 0.6, rh = Math.sqrt(1 - y * y) * (0.75 + r() * 0.25);
      const c = new V(Math.cos(a) * rh * rad.x, centro.y + y * rad.y + 0.03, Math.sin(a) * rh * rad.z);
      F.hojas({ centro: c, radios: new V(0.05, 0.035, 0.05), n: 26, largo: 0.024, ancho: 0.02, caida: 0, arriba: 0.6, hondo: 0.2, bultos: 0.2, haciaFuera: 0.8,
        color: function (rr) { return variar(tonos[rr() < 0.5 ? 0 : 1], rr, 0.15, 0.03); } });
    }
    const m = new THREE.Mesh(F.geometria(), matGeranio); m.castShadow = true; m.receiveShadow = true;
    return m;
  }

  /* Grupos: existen desde el principio (vacíos) y se rellenan cuando llegan los modelos */
  const macetas = [0, 1, 2].map(function (i) {
    const g = new THREE.Group(), planta = crearGeranio(3 + i);
    planta.position.y = 0.38; g.add(planta); g.visible = false; scene.add(g);
    return g;
  });
  const gazanias = new THREE.Group(); gazanias.visible = false; scene.add(gazanias);
  const pala = new THREE.Group(), pico = new THREE.Group(), escalera = new THREE.Group();
  const acopio = crearAcopio(scene);   // carretilla, sacos, palé de gresite y conos (ronda 4)
  [pala, pico, escalera].forEach(function (g) { g.visible = false; scene.add(g); });
  let hayMacetas = false, hayGazanias = false, hayObra = false;

  /* Lo del jardín, con las texturas de la entrada (S.cargarTexturas): el lienzo no se revela sin ellos */
  S.cargarAtrezo = function () {
    if (!S.conTexturas) return Promise.resolve();
    const pedidos = [cargar('maceta-barro').then(function (m) {
      if (!m) return;
      macetas.forEach(function (g, i) {
        const c = i ? m.clone(true) : m; c.scale.setScalar(2.2); c.rotation.y = i * 2.1; g.add(c);
      });
      hayMacetas = true;
    })];
    return Promise.all(pedidos).then(function () { S.geoSucia = true; S.sombraSucia = true; S.despertar && S.despertar(); });
  };
  /* Escritorio: las gazanias y la mesa de la terraza, después del primer fotograma completo (materiales.js,
     S.cargarDiferidas): apenas se ven al entrar y eran 1,4 MB antes de él */
  S.cargarAtrezoExtra = function () {
    if (!S.conTexturas || !completo) return Promise.resolve();
    return Promise.all([
      cargar('gazanias', null, true).then(function (m) {
        if (!m) return;
        m.scale.setScalar(1.15); gazanias.add(m); hayGazanias = true;
      }),
      cargar('mesa-sillas-terraza', null, true).then(function (m) {
        if (!m || !S.casa) return;
        // bajo la pérgola, delante del ventanal (coordenadas locales de la casa, paisaje.js)
        m.position.set(8.25, 0, -11.6); m.rotation.y = 0.12; S.casa.add(m);
      })
    ]).then(function () { S.geoSucia = true; S.sombraSucia = true; S.sucio = true; S.despertar && S.despertar(); });
  };
  /* Herramientas de la obra (escritorio): con las texturas de la obra, al acercarse a su sección */
  let promesaObra = null;
  S.cargarAtrezoObra = function () {
    if (!completo) return Promise.resolve();
    // aluminio mate: casi sin metal (el IBL no sabe que está dentro de un hoyo y la teñía del azul del cielo)
    const alu = function (m) { m.metalness = 0.05; m.roughness = Math.max(m.roughness, 0.5); m.color.multiplyScalar(1.15); };
    return (promesaObra ||= Promise.all([cargar('pala-obra', null, true), cargar('pico-obra', null, true), cargar('escalera-aluminio', alu, true)]).then(function (ms) {
      if (ms[0]) pala.add(ms[0]);
      if (ms[1]) pico.add(ms[1]);
      if (ms[2]) escalera.add(ms[2]);
      hayObra = true; S.geoSucia = true; S.sombraSucia = true; S.despertar && S.despertar();
    }));
  };

  const eje = new THREE.Vector3();
  /* disposición: fase (0..8), marco del vaso, pavimento final [x0, z0, x1, z1] y escala del mobiliario */
  function disponer(fase, M, pav, vm) {
    // macetones en tres esquinas del pavimento (fuera de faroles, tumbonas, sombrilla y cascada)
    const esq = [[pav[2] - 0.62, Z_BORDE - 0.62], [pav[2] - 0.62, pav[1] + 0.62], [pav[0] + 0.62, pav[1] + 0.62]];
    macetas.forEach(function (g, i) {
      // (ronda 5: se posan como el mobiliario, sin crecer desde cero)
      g.position.set(esq[i][0], S.posar(g, vm, 3 + i * 0.5), esq[i][1]);
      g.visible = hayMacetas && g.visible;
    });
    // gazanias: fila de 1,7 m junto al solárium, en el césped, del lado de la casa
    gazanias.visible = hayGazanias && vm > 0.01;
    gazanias.position.set(pav[0] + 1.3, 0, pav[1] - 0.42);
    gazanias.scale.set(1, Math.max(vm, 0.001), 1);

    // herramientas, en la tierra del lado de la casa (donde mira la cámara de la obra): la pala clavada y el
    // pico tumbado; salen de la tierra al empezar a excavar y se van cuando llega la ferralla
    acopio.disponer(fase, M, hayObra);
    const kH = hayObra ? suave(1.1, 1.4, fase) * (1 - suave(2.55, 2.85, fase)) : 0;
    pala.visible = pico.visible = kH > 0.001;
    if (kH > 0.001) {
      pala.position.set(M.x0 + M.L * 0.56, -0.16 - (1 - kH) * 1.15, M.z0 - 0.8);
      pala.rotation.set(0.16, 0.7, -0.2);
      pico.rotation.order = 'YXZ';
      pico.rotation.set(-Math.PI / 2 + 0.05, 2.2, 0);
      pico.position.set(M.x0 + M.L * 0.63, -0.012 - (1 - kH) * 0.12, M.z0 - 1.25);
    }
    // escalera: se baja al vaso cuando la gunita ya ha hecho la pared en la que se apoya (antes, con el talud,
    // se apoyaba en una pared que aún no existía) y se saca antes de la coronación; apoyada en el borde del lado
    // del mar (de cara a la cámara de la obra), con el pie a 45 cm de la pared (unos 70°)
    const kE = hayObra ? suave(3.5, 3.75, fase) * (1 - suave(5.05, 5.3, fase)) : 0;
    escalera.visible = kE > 0.001;
    if (kE > 0.001) {
      const lejos = !(S.actual && S.actual.inf > 0.5), sg = lejos ? 1 : -1;
      const x = M.x0 + M.L * 0.3, d = Math.max(0.5, profundidad(x, M.L, M.D, S.actual ? S.actual.playa : 0)), a = 0.45;
      const ang = Math.atan2(a, d);
      eje.set(0, Math.cos(ang), sg * Math.sin(ang));
      escalera.rotation.set(sg * ang, 0, 0);
      escalera.position.set(x, -d, (lejos ? M.z1 : M.z0) - sg * a).addScaledVector(eje, (1 - kE) * 2.6);
    }
  }
  Object.assign(S, { atrezo: { disponer: disponer, macetas: macetas, gazanias: gazanias, pala: pala, pico: pico, escalera: escalera } });
}
